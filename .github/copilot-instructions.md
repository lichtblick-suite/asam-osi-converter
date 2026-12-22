# ASAM OSI Converter Extension for Lichtblick

A Lichtblick extension that converts ASAM Open Simulation Interface (OSI) messages into 3D visualizations.

## Related Agent Docs
| Document | Purpose | Location |
| --- | --- | --- |
| Repository Guidelines | Contributor guide with commands, testing, and PR expectations | `AGENTS.md` |

## Build, Test, and Lint Commands

```bash
# Development
yarn install              # Install dependencies
yarn build                # Build extension
yarn local-install        # Build and install into local Lichtblick app

# Package for distribution
yarn package              # Creates .foxe file

# Testing
yarn test                 # Run all tests
yarn test <filename>      # Run specific test file (e.g., yarn test trafficlights.spec.ts)

# Linting
yarn lint                 # Auto-fix lint errors
yarn lint:ci              # Lint without auto-fix (CI mode)
```

## Architecture Overview

This is a **Lichtblick extension** that registers message converters to transform OSI protocol buffer messages into Foxglove visualization schemas.

### Core Components

**Extension Entry Point** (`src/index.ts`)
- Registers message converters using `extensionContext.registerMessageConverter()`
- Converts three OSI message types:
  - `osi3.GroundTruth` → `foxglove.SceneUpdate` + `foxglove.FrameTransforms`
  - `osi3.SensorView` → `foxglove.SceneUpdate` + `foxglove.FrameTransforms`
  - `osi3.SensorData` → `foxglove.SceneUpdate` + `foxglove.FrameTransforms`

**Converters** (`src/converters/`)
- `groundTruth/`: Main converter for ground truth data, produces SceneUpdate with entities
- `sensorView/`: Converter for sensor view data
- `sensorData/`: Converter for sensor-specific data
- Each converter has: `sceneUpdateConverter.ts`, `frameTransformConverter.ts`, `panelSettings.ts`, `context.ts`

**Features** (`src/features/`)
- Each feature module builds specific OSI entity types into Foxglove scene entities:
  - `movingobjects/` - Vehicles, pedestrians, animals (with light states)
  - `stationaryobjects/` - Static scene objects
  - `lanes/` - Lane geometries and boundaries
  - `logicallanes/` - Logical lane definitions
  - `trafficlights/` - Traffic light states and positions
  - `trafficsigns/` - Traffic signs with dynamic texture loading
  - `referenceline/` - Reference line geometries
  - `roadmarkings/` - Road marking visualizations
- Each feature exports builder functions like `buildMovingObjectEntity()`, `buildTrafficLightEntity()`, etc.

**Utils** (`src/utils/`)
- `primitives/`: Converts OSI objects to Foxglove primitives (cubes, models, lines)
- `scene.ts`: Scene entity management, ID generation, entity diffing
- `math.ts`: Mathematical transformations (Euler to quaternion, etc.)
- `helper.ts`: Color codes, timestamp conversion, path utilities
- `cacheKeys.ts`: Order-preserving cache keys for lanes and lane boundaries

**Config** (`src/config/`)
- `constants.ts`: All visualization constants (colors, sizes, materials) organized by feature
- `entityPrefixes.ts`: String prefixes for entity IDs (e.g., `PREFIX_LANE`, `PREFIX_TRAFFIC_LIGHT`)
- `frameTransformNames.ts`: Coordinate frame naming constants

**Standards** (`submodule/asam-openx-standards/`)
- `standards/asam-osi/` — Authoritative ASAM OSI proto definitions and spec
- `standards/asam-opendrive/` — ASAM OpenDRIVE spec (for cross-referencing geo-referencing)
- Use these for verifying standard compliance rather than external URLs

### Message Converter Pattern

Converters follow this structure:
1. Create a context object to maintain state across conversions
2. Extract entities from the OSI message
3. Build Foxglove scene entities using feature builders
4. Track entity lifecycle (additions/deletions) for efficient updates
5. Return SceneUpdate or FrameTransforms schema

The converter function is returned as a closure that captures the `GroundTruthContext` — this context persists across frames and holds caches and per-`(panel, topic)` previous entity ID sets. It is created once per `register*Converter()` call.

**SensorView** delegates to the GroundTruth converter using `msg.global_ground_truth`. **SensorData** renders detected lane boundaries (emitting an informational `emitAlert` notice) and produces `FrameTransforms` from `mounting_position` plus embedded `sensor_view[].global_ground_truth` when present.

Panel settings flow into the converter via `event.topicConfig` (typed as `GroundTruthPanelSettings`). Converters fall back to `DEFAULT_CONFIG` when `topicConfig` is undefined.

Error handling: all converters wrap their main logic in `try/catch`, log with `console.error`, and return an empty `SceneUpdate` on failure rather than propagating exceptions.

### Feature Builder Pattern

Each feature module exports:
- `build*Entity()` - Creates a `PartialSceneEntity` with primitives
- `build*Metadata()` - Creates metadata for panel displays
- Uses utilities from `@utils/primitives` to create geometric primitives
- Returns entities with unique IDs generated via `generateSceneEntityId(prefix, id)`

## Path Aliases

TypeScript and Jest are configured with path aliases:

```typescript
@utils/*       → src/utils/*
@assets/*      → assets/*
@converters    → src/converters/index.ts
@converters/*  → src/converters/*
@features/*    → src/features/*
@/*            → src/*
```

Prefer these aliases for imports. They're configured in `tsconfig.json`, `jest.config.js`, and `config.ts`.

## Key Conventions

### Entity ID Generation
- Use `generateSceneEntityId(prefix, id)` from `@utils/scene` — produces `"${prefix}_${id}"`
- Prefixes defined in `src/config/entityPrefixes.ts` (e.g., `PREFIX_MOVING_OBJECT`)
- Entity IDs must be stable across frames; `getDeletedEntities()` uses Sets of previous-frame IDs to generate deletion messages when an entity disappears

### Caching System
The `GroundTruthContext` holds several layers of caches to avoid redundant work:
- **Frame cache** (`groundTruthFrameCache`): bounded LRU `Map<configSignature, WeakMap<GroundTruth, entities>>` (up to 16 configs) — skips full conversion if the same message object is seen again with the same config
- **Lane/boundary caches**: per-topic bounded LRU maps (up to 8 topics, 1 active key per topic) keyed by topic-scoped order-preserving ID strings (`createLaneCacheKey`, `createRenderedPhysicalLaneCacheKey`, `createLaneBoundaryCacheKey`) — reuses rendered entities across frames without cross-topic collisions, and flushes a topic's entries when `caching` is disabled
- **3D model caching**: handled by Lichtblick's `ThreeDeeRender` (`ModelCache` + `RenderableModels`) by `url`; embedded traffic sign/light glTF payloads are cached as `Uint8Array` buffers per feature module

### Color Management
- Use `ColorCode(name, opacity)` from `@utils/helper` for consistent colors
- All visualization colors defined in `src/config/constants.ts`
- Organized by feature (e.g., `MOVING_OBJECT_COLOR`, `LANE_BOUNDARY_COLOR`)

### Type Safety
- Use `DeepRequired<T>` from `ts-essentials` to cast OSI types for processing — this satisfies TypeScript but does not validate at runtime; actual field presence is not guaranteed
- Strict TypeScript settings enabled (noImplicitAny, noUncheckedIndexedAccess, etc.)

### Testing
- Tests located in `tests/` directory (separate from `src/`)
- Test files use `.spec.ts` extension
- Jest configured with ts-jest preset and jsdom environment
- Mock OSI objects using double cast: `{ id: { value: 0 }, ... } as unknown as DeepRequired<MovingObject>`
- Mock feature modules with `jest.mock("@features/trafficsigns", () => ({ preloadDynamicTextures: jest.fn() }))`
- Use `beforeEach()` for cache/mock cleanup between tests

### End-to-End Verification with Playwright (Quality Gate)
Unit and regression tests alone are not sufficient for visualization, converter, caching, or panel-settings changes. Before merging a PR that affects runtime behavior or rendering, run an end-to-end check in the real Lichtblick desktop app via Playwright (`_electron.launch`) and verify both logs and rendered visuals:

1. **Install the built extension** into local Lichtblick with `yarn local-install`.
2. **Launch Lichtblick via Playwright** passing the `.mcap` trace path as a CLI argument (add `--allow-file-access-from-files` when testing local `file://` glTF/GLB 3D models).
3. **Choose representative traces**:
   - Test existing recordings in `example-data/*.mcap` (and any real traces relevant to the change).
   - For targeted edge cases (e.g. multi-topic isolation, omitted optional fields, multiple objects sharing `model_reference`, supplementary signs), generate standard chunked MCAP v0 fixtures using the OSI `FileDescriptorSet` — place `MessageIndex` records in the **Data** section immediately after each `Chunk` and before `DataEnd`, never in the `Summary` section.
4. **Drive the 3D panel UI reliably**:
   - Open settings via the **3D panel toolbar Settings gear button** (`button[title="Settings"]`); clicking `[data-testid="panel-settings-left"]` before selecting a panel shows `"Select a panel to edit its settings."`
   - Topics start hidden: toggle visibility using a **real Playwright click** (`page.mouse.click` / `.click()`, not synthetic DOM `dispatchEvent` on an SVG) on the topic row's `span[title="Toggle visibility"]` inside the left settings sidebar.
   - Scope topic-setting edits (`Show 3D Models`, `Default 3D Model Path`, `Caching`, etc.) to controls on the same horizontal row as the setting label so panel-level fields (like `Title`) are not modified.
   - Advance playback (`[data-testid="play-button"]`) to exercise multi-frame caching, async canvas texture decoding, and `SceneEntityDeletion` lifecycles.
5. **Required quality criteria (both must pass)**:
   - **Zero unexpected alerts or errors**: inspect `[data-testid="alerts-left"]` and capture `pageerror` / console `error` events.
   - **Visual inspection of screenshots is mandatory**: capture screenshots of the 3D viewport and visually inspect them to verify that objects, poses, orientations, 3D models, traffic sign/light textures, lane shading, transform frames, and entity deletions actually render accurately. Zero console errors alone is not proof that visuals are correct.

### Error Handling
- All converters wrap main logic in `try/catch`, log with `console.error`, and return an empty `SceneUpdate` on failure — never propagate exceptions
- Math utilities (`src/utils/math.ts`) use fail-soft behavior: return identity/original values on invalid input (NaN, Infinity) instead of throwing
- Numeric precision: `clean0()` removes floating-point noise below `1e-12`

### Asset Handling
- PNG assets loaded as inline base64 via webpack config (`config.ts`)
- Traffic sign textures preloaded via `preloadDynamicTextures()` at extension activation

## Adding a New Feature

To add a new OSI entity type to the visualization:

1. **Create feature module** in `src/features/<name>/` with `build<Name>Entity()` and optionally `build<Name>Metadata()`
2. **Add entity prefix** in `src/config/entityPrefixes.ts` (e.g., `PREFIX_<NAME>`)
3. **Add color/rendering constants** in `src/config/constants.ts`
4. **Wire into GroundTruth converter** — call the builder in `src/converters/groundTruth/sceneUpdateConverter.ts` `buildSceneEntities()`, add ID tracking to `GroundTruthState` for deletion detection
5. **Add panel setting** if the feature needs a visibility toggle — update `GroundTruthPanelSettings` and `DEFAULT_CONFIG`
6. **Add tests** in `tests/<name>.spec.ts`

## Commit Guidelines

Follow Conventional Commits format:
```
<type>(<scope>): <description>

Types: feat, fix, docs, style, refactor, test, chore, ci
```

Commits are validated by commitlint via the Husky `commit-msg` hook.

**Always sign commits** with `git commit -s -S` (DCO sign-off + GPG signature).

**Never mention "Copilot"** in commit messages, PR descriptions, code comments, or any other repository content. Do not add `Co-authored-by: Copilot` trailers.

## Release Process

1. Audit dependencies: `yarn audit --summary`
2. Upgrade if needed: `yarn outdated` then `yarn upgrade`
3. Bump version in `package.json`, commit, and push to `main`
4. Trigger **Actions → release → Run workflow** (`workflow_dispatch`), select branch **`main`**, and confirm the version from `package.json`

The GitHub Actions workflow creates the `v<version>` tag, updates `CHANGELOG.md` via `git-cliff`, packages the `.foxe` extension, runs ScanCode, and creates the GitHub Release automatically.

## Lichtblick SDK

This extension uses the `@lichtblick/suite` SDK for:
- `ExtensionContext` - Extension registration API
- `Time` - Timestamp types
- `MessageEvent<T>` - Message wrapper type
- Type definitions from `@lichtblick/asam-osi-types` for OSI protocol buffers
- Schema types from `@foxglove/schemas` for visualization outputs
