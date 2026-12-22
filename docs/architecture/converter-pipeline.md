---
sidebar_position: 2
---

# Converter Pipeline

This page describes the end-to-end conversion flow for `osi3.GroundTruth → foxglove.SceneUpdate`, the primary converter. For general information about message converters, see the [Lichtblick message converter guide](https://lichtblick-suite.github.io/docs/guides/create-message-converter).

## Pipeline stages

### 1. Configuration

The converter reads panel settings from `event.topicConfig` (typed as `GroundTruthPanelSettings`). If no config is provided, it falls back to `DEFAULT_CONFIG`.

A lightweight **config signature** string (`buildConfigSignature`) selects the matching bucket in the bounded frame cache without clearing other panels' caches. If `caching` is `false`, that topic's geometry cache entries are cleared and caches are bypassed. Deletion-tracking state is held **per `(consumer panel, topic)`** (`ctx.consumerStates`) — see [Multi-panel behavior](caching.md#multi-panel-behavior).

### 2. Host vehicle resolution

The host vehicle is identified by `message.host_vehicle_id.value`. If absent, a fallback from the SensorView wrapper is used. Warnings are emitted via `emitAlert()` for:

- Fallback to `SensorView.host_vehicle_id` when `GroundTruth.host_vehicle_id` is absent
- Divergence between GroundTruth and SensorView host vehicle IDs

Missing or unfound host vehicle IDs are reported by the `FrameTransforms` converter (see [Frame Transforms](frame-transforms.md)).

### 3. Deletion detection

For each entity type, the converter compares current-frame entity IDs against a stored `Set<number>` from the previous frame. Missing IDs generate `SceneEntityDeletion` entries with the current timestamp. These sets are held **per `(consumer panel, topic)`** (`ctx.consumerStates`), so each panel and topic tracks its own scene — see [Multi-panel behavior](caching.md#multi-panel-behavior). Toggleable categories (lanes, logical lanes, reference lines) additionally emit deletions for the current data IDs while hidden, so turning a category off clears it regardless of previous-frame tracking.

### 4. Frame cache check

If caching is enabled, the converter checks a `WeakMap<GroundTruth, entities>` keyed by config signature. If the exact same message object was already converted with the same config, the cached entities are returned immediately together with the per-consumer deletions computed in step 3.

### 5. Entity building

Entities are built by feature modules in this order:

| Step | Feature                 | Condition            | Builder                            |
| ---- | ----------------------- | -------------------- | ---------------------------------- |
| 1    | Moving objects          | Always               | `buildMovingObjectEntity()`        |
| 2    | Stationary objects      | Always               | `buildStationaryObjectEntity()`    |
| 3    | Traffic signs           | Always               | `buildTrafficSignEntity()`         |
| 4    | Traffic lights          | Always               | `buildTrafficLightEntity()`        |
| 5    | Road markings           | Always (STOP, zebra) | `buildRoadMarkingEntity()`         |
| 6    | Lane boundaries         | `showPhysicalLanes`  | `buildLaneBoundaryEntity()`        |
| 7    | Lanes                   | `showPhysicalLanes`  | `buildLaneEntity()`                |
| 8    | Logical lane boundaries | `showLogicalLanes`   | `buildLogicalLaneBoundaryEntity()` |
| 9    | Logical lanes           | `showLogicalLanes`   | `buildLogicalLaneEntity()`         |
| 10   | Reference lines         | `showReferenceLines` | `buildReferenceLineEntity()`       |

### 6. Geometry cache reuse

Lane and boundary entities are expensive to rebuild. The converter uses geometry-aware caching scoped per topic:

```
Compute topic-scoped order-preserving key for lane_boundary IDs
  → If cached, reuse lane boundary entities (skip rebuild)
  → If boundaries unchanged, check lane cache too
  → Same logic for logical lanes/boundaries
```

See [Caching](caching.md) for details.

### 7. Cache update

After building entities (when `caching` is enabled):

- Update the topic's active geometry cache entries (replacing any prior ID key for that topic)
- Store the assembled entity list in the frame cache (`WeakMap` for the current `configSignature`)

### 8. Return

```typescript
{
  deletions: SceneEntityDeletion[],  // Entities removed since last frame
  entities: SceneEntity[]            // All current-frame entities
}
```

## Error handling

The entire conversion is wrapped in `try/catch`. On failure:

- Error is logged to `console.error`
- An alert is emitted with `severity: "error"`
- An empty `SceneUpdate` (no entities) is returned — deletions are still applied
- Exceptions never propagate to the Lichtblick runtime

## Feature builder pattern

Each feature module exports:

- `build*Entity()` — Creates a `PartialSceneEntity` with Foxglove primitives (cubes, models, triangles, arrows)
- `build*Metadata()` — Creates `KeyValuePair[]` metadata for panel displays

Builders receive the OSI entity cast as `DeepRequired<T>` (from `ts-essentials`), which satisfies TypeScript but does **not** validate field presence at runtime.
