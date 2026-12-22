---
sidebar_position: 3
---

# Caching

The converter uses a multi-layer caching system to avoid redundant work across frames. This is critical for performance — lane geometry and 3D models rarely change between frames but are expensive to rebuild.

## Cache layers

### Frame cache

**Purpose:** Skip entire conversion if the same message object arrives again with the same config.

| Property      | Value                                                              |
| ------------- | ------------------------------------------------------------------ |
| Structure     | Bounded LRU `Map<configSignature, WeakMap<GroundTruth, PartialSceneEntity[]>>` (up to 16 configs) |
| Key           | Config signature (outer), message object reference (inner)         |
| Hit condition | Same config + same message object identity                         |
| Eviction      | Least-recently-used config bucket evicted past 16; bypassed when `caching` is disabled |

The `WeakMap` allows garbage collection of message objects no longer referenced by the runtime.

### Lane boundary cache

**Purpose:** Reuse rendered lane boundary entities when the set of boundaries hasn't changed on a topic.

| Property      | Value                                                                                   |
| ------------- | --------------------------------------------------------------------------------------- |
| Structure     | Per-topic active entry in a bounded LRU map (up to 8 topics)                            |
| Key           | Topic-scoped order-preserving `"count\|id1:id2:..."` key (`cacheKeys.ts`)               |
| Hit condition | Same topic + same ordered boundary IDs (regardless of vertex-data changes)              |
| Invalidation  | Replaced when that topic's boundary IDs change; flushed for that topic when `caching` is disabled |

### Lane cache

**Purpose:** Reuse rendered lane entities when both lanes and their referenced boundaries are unchanged on a topic.

| Property      | Value                                                                                   |
| ------------- | --------------------------------------------------------------------------------------- |
| Structure     | Per-topic active entry in a bounded LRU map (up to 8 topics)                            |
| Key           | Topic-scoped `"count\|id1@host:id2@host:..."` key including `is_host_vehicle_lane`      |
| Hit condition | Boundary cache was hit **and** same topic + ordered lane IDs / host-lane flags          |
| Invalidation  | Replaced when that topic's lane or boundary IDs change; flushed for that topic when `caching` is disabled |

:::note[Cache dependency]

The lane cache is only checked if the boundary cache was hit. This ensures coherence — if boundaries changed, lanes must be rebuilt even if their IDs are the same.

:::

### Logical lane boundary / lane caches

Same pattern as physical lane caches, keyed per topic by `"count|id1:id2:..."` for `LogicalLaneBoundary` and `LogicalLane` entities.

### 3D model caching

Loaded glTF/GLB assets referenced by `ModelPrimitive.url` are cached inside Lichtblick's `ThreeDeeRender` (`ModelCache` + `RenderableModels`), which caches parsed Three.js meshes by URL and updates each `SceneEntity`'s pose independently. Embedded traffic sign and traffic light glTF payloads (`ModelPrimitive.data`) are cached as `Uint8Array` buffers by classification key inside their respective feature modules.

## Caching toggle

When the `caching` panel setting is `false`, frame caching is bypassed and that topic's geometry cache entries are flushed so every frame rebuilds lane and boundary geometry fresh (toggling `caching` off and back on also resets stale geometry for that topic). Changing other panel settings switches the panel's `configSignature` bucket in `groundTruthFrameCache` without evicting other panels' warm caches.

## Cache flow diagram

```
New frame arrives
    │
    ├── Compute per-(panel, topic) deletions
    │
    ├── Frame cache hit (for configSignature + message ref)? → Return cached entities + deletions
    │
    ├── Topic's boundary IDs cached?
    │       ├── Yes → Reuse boundary entities
    │       │         └── Topic's lane IDs (+ host flag) cached? → Reuse lane entities
    │       └── No  → Rebuild boundaries and lanes
    │
    ├── Build remaining entities (moving objects, signs, etc.)
    │
    └── Update per-topic LRU geometry caches & frame cache
```

## Performance characteristics

- **Best case** (frame cache hit): O(1) — returns cached array directly
- **Static scene** (boundary/lane cache hits): Only moving objects, signs, and lights are rebuilt
- **Config change**: Switches `configSignature` bucket without wiping other panels' caches; toggling `caching` off flushes that topic's geometry cache
- **Typical frame**: Moving objects rebuilt (they change position), geometry reused from cache

## Multi-panel behavior

A single converter instance (one `GroundTruthContext`) is shared by **every panel** that subscribes to the topic. The 3D panel and the Image (camera) panel are separate `PanelExtensionAdapter` instances; each one invokes the converter **independently, once per render tick**, passing its own `event.topicConfig`. Lichtblick does not deduplicate conversion across panels, and the message pipeline hands each subscriber its own array of **shared message references** — so both panels call the converter with the **same `GroundTruth` object**.

### Why the frame cache is keyed by config, not just the message

The cached value is the rendered `SceneUpdate`, which is a function of **(message, config)** — not the message alone. The same `GroundTruth` yields different entities depending on the panel's settings:

- `showPhysicalLanes` / `showLogicalLanes` / `showReferenceLines` — whether those categories appear at all
- `showBoundingBox` vs `show3dModels` — cubes vs glTF models for objects
- `showAxes` — whether axis arrows are added
- `defaultModelPath` — the model URLs

So two panels with **different** settings legitimately need **different** results from the same message and cannot share a cached `SceneUpdate`. Two panels with the **same** settings share a `configSignature` and therefore reuse the frame cache **across panels** (the second panel gets a cache hit).

Even across _different_ configs on the same topic, the expensive per-feature geometry is still shared: lane and boundary caches are keyed by `(topic, entity IDs)`, so whichever panel converts first builds them and the other reuses them while separate topics never collide or poison each other. Only the cheap final assembly (which categories to concatenate, per-object cube/model primitives) is redone per config. Because switching configs no longer clears shared caches, two panels with different settings do not thrash each other.

### Why deletions are tracked per `(consumer panel, topic)`

`SceneEntityDeletion`s are a **per-scene delta** — "what to remove from _this panel's_ accumulated scene since _its_ last frame" — not a per-timestamp value. Each panel keeps its own scene per topic, and the same timestamp can require different deletions per panel (e.g. one panel just toggled a category off and must delete it; the other did not). The `previous*Ids` sets therefore live in a per-`(panel, topic)` `GroundTruthState`, stored in `ctx.consumerStates` keyed first by the panel's `topicConfig` object identity (falling back to `DEFAULT_CONFIG`) and then by `event.topic`.

A single shared set is **incorrect**, not merely slower: panel invocation order is non-deterministic, so whichever panel converts first would consume the deletion and leave the others showing a stale entity. Keying by `event.topic` additionally prevents multiple topics on the same schema (e.g. `/front/sensor_view` and `/rear/sensor_view`) from emitting spurious cross-topic deletions when both use `DEFAULT_CONFIG`.

Two panels subscribed to the **same topic** that are both at **default settings** are a special case: each has `topicConfig === undefined`, so both fall back to `(DEFAULT_CONFIG, topic)` and therefore share one state. To keep deletions correct there, the deletion computation is **idempotent per message object** — both panels receive the same `GroundTruth` object, so only the first call diffs the previous-frame id sets; the others reuse the cached result (`state.previousDeletionMessage` / `previousDeletionResult`) instead of re-diffing.

:::note[Why we can't "compute once per timestamp"]

Lichtblick invokes message converters **per subscribing panel**, not once per message. We cannot change that from inside an extension. What we _can_ do — and do — is make the heavy work message-keyed (geometry caches shared across panels) while keeping the genuinely panel-specific work (config-gated assembly and per-scene deletions) cheap and isolated.

This per-consumer, data-driven deletion tracking is a workaround for a framework limitation — SceneUpdate converters are forced to be stateful to emit deletions. Tracked upstream in [lichtblick-suite/lichtblick#1195](https://github.com/lichtblick-suite/lichtblick/issues/1195); it can be simplified once the framework supports self-contained scene updates.

:::
