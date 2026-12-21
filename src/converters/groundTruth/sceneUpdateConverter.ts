import { buildLaneBoundaryEntity, buildLaneEntity } from "@features/lanes";
import { buildLogicalLaneBoundaryEntity, buildLogicalLaneEntity } from "@features/logicallanes";
import { createModelPrimitive, buildMovingObjectEntity } from "@features/movingobjects";
import { buildReferenceLineEntity } from "@features/referenceline";
import { buildRoadMarkingEntity } from "@features/roadmarkings";
import { buildStationaryObjectEntity } from "@features/stationaryobjects";
import { buildTrafficLightEntity } from "@features/trafficlights";
import { buildTrafficLightMetadata } from "@features/trafficlights/metadata";
import { buildTrafficSignEntity } from "@features/trafficsigns";
import { ModelPrimitive, SceneUpdate } from "@foxglove/schemas";
import { GroundTruth, MovingObject, MovingObject_Type } from "@lichtblick/asam-osi-types";
import {
  Immutable,
  Time,
  MessageEvent,
  MessageConverterAlert,
  MessageConverterEmitAlert,
  MessageConverterContext,
  VariableValue,
} from "@lichtblick/suite";
import {
  createLaneBoundaryCacheKey,
  createLaneCacheKey,
  createRenderedPhysicalLaneCacheKey,
} from "@utils/cacheKeys";
import { convertPathToFileUrl, osiTimestampToTime } from "@utils/helper";
import { getCategoryDeletions, getDeletedEntities, PartialSceneEntity } from "@utils/scene";
import { DeepPartial, DeepRequired } from "ts-essentials";

import { createGroundTruthContext, getConsumerState } from "./context";
import { DEFAULT_CONFIG } from "./panelSettings";
import {
  GroundTruthPanelSettings,
  OSISceneEntities,
  OSISceneEntitiesUpdateFlags,
  GroundTruthContext,
} from "./types";

import {
  HOST_OBJECT_COLOR,
  MOVING_OBJECT_COLOR,
  STATIONARY_OBJECT_COLOR,
} from "@/config/constants";
import {
  PREFIX_LANE,
  PREFIX_LANE_BOUNDARY,
  PREFIX_LOGICAL_LANE,
  PREFIX_LOGICAL_LANE_BOUNDARY,
  PREFIX_MOVING_OBJECT,
  PREFIX_REFERENCE_LINE,
  PREFIX_ROAD_MARKING,
  PREFIX_STATIONARY_OBJECT,
  PREFIX_TRAFFIC_LIGHT,
  PREFIX_TRAFFIC_SIGN,
} from "@/config/entityPrefixes";
import { OSI_GLOBAL_FRAME } from "@/config/frameTransformNames";

/**
 * Builds all SceneEntities from OSI GroundTruth
 *
 * @param osiGroundTruth - The OSI GroundTruth object used to build scene entities.
 * @param updateFlags - Object containing flags to determine which entities need to be updated.
 * @param panelSettings - Panel settings for GroundTruth topic
 * @param modelCache
 * @param hostVehicleIdFallback - Optional fallback host vehicle ID if not set in GroundTruth but in SensorView.
 * @returns A list of OSISceneEntities object containing scene entity lists for each entity type.
 * For each entity type with its corresponding update flag set to true, the scene entity list will be updated.
 * For each entity type with its corresponding update flag set to false, the scene entity list will be empty.
 */
function buildSceneEntities(
  osiGroundTruth: DeepRequired<GroundTruth>,
  updateFlags: OSISceneEntitiesUpdateFlags,
  panelSettings: GroundTruthPanelSettings | undefined,
  modelCache: Map<string, ModelPrimitive>,
  hostVehicleIdFallback?: number,
): OSISceneEntities {
  const time: Time = osiTimestampToTime(osiGroundTruth.timestamp);
  const hostVehicleId = osiGroundTruth.host_vehicle_id?.value ?? hostVehicleIdFallback;

  // Moving objects
  const movingObjectSceneEntities = osiGroundTruth.moving_object.map((obj) => {
    let entity;

    const modelReference = (obj as MovingObject).model_reference;
    if (modelReference != undefined && modelReference.length !== 0) {
      const modelPathKey = (panelSettings?.defaultModelPath ?? "") + modelReference;
      if (!modelCache.has(modelPathKey) && convertPathToFileUrl(modelPathKey)) {
        modelCache.set(modelPathKey, createModelPrimitive(obj, modelPathKey));
      }
    }

    const rawObj = obj as MovingObject;
    const objId = rawObj.id?.value ?? 0;
    if (hostVehicleId != undefined && objId === hostVehicleId) {
      entity = buildMovingObjectEntity(
        obj,
        HOST_OBJECT_COLOR,
        PREFIX_MOVING_OBJECT,
        OSI_GLOBAL_FRAME,
        time,
        panelSettings,
        modelCache,
      );
    } else {
      const objectColor = MOVING_OBJECT_COLOR[rawObj.type ?? MovingObject_Type.UNKNOWN];
      entity = buildMovingObjectEntity(
        obj,
        objectColor,
        PREFIX_MOVING_OBJECT,
        OSI_GLOBAL_FRAME,
        time,
        panelSettings,
        modelCache,
      );
    }
    return entity;
  });

  // Stationary objects
  const stationaryObjectSceneEntities = osiGroundTruth.stationary_object.map((obj) => {
    const objectColor = STATIONARY_OBJECT_COLOR[obj.classification.color].code;
    return buildStationaryObjectEntity(
      obj,
      objectColor,
      PREFIX_STATIONARY_OBJECT,
      OSI_GLOBAL_FRAME,
      time,
      panelSettings,
      modelCache,
    );
  });

  // Traffic Sign objects
  const trafficsignObjectSceneEntities = osiGroundTruth.traffic_sign.map((obj) => {
    return buildTrafficSignEntity(obj, PREFIX_TRAFFIC_SIGN, OSI_GLOBAL_FRAME, time);
  });

  // Traffic Light objects
  const trafficlightObjectSceneEntities = osiGroundTruth.traffic_light.map((obj) => {
    const metadata = buildTrafficLightMetadata(obj);
    return buildTrafficLightEntity(
      obj,
      PREFIX_TRAFFIC_LIGHT,
      OSI_GLOBAL_FRAME,
      time,
      panelSettings,
      metadata,
    );
  });

  // Road Marking objects
  const roadMarkingObjectSceneEntities = osiGroundTruth.road_marking.flatMap((road_marking) => {
    const result = buildRoadMarkingEntity(
      road_marking,
      PREFIX_ROAD_MARKING,
      OSI_GLOBAL_FRAME,
      time,
      panelSettings,
    );

    if (result != undefined) {
      const partialEntity: PartialSceneEntity = result;
      return partialEntity;
    }

    return [];
  });

  // Lane boundaries
  let laneBoundarySceneEntities: PartialSceneEntity[] = [];
  if (updateFlags.laneBoundaries && panelSettings != undefined && panelSettings.showPhysicalLanes) {
    laneBoundarySceneEntities = osiGroundTruth.lane_boundary.map((lane_boundary) => {
      return buildLaneBoundaryEntity(lane_boundary, OSI_GLOBAL_FRAME, time);
    });
  }

  // Lanes
  let laneSceneEntities: PartialSceneEntity[] = [];
  if (updateFlags.lanes && panelSettings != undefined && panelSettings.showPhysicalLanes) {
    const boundaryById = new Map(osiGroundTruth.lane_boundary.map((b) => [b.id.value, b]));
    laneSceneEntities = osiGroundTruth.lane.map((lane) => {
      const leftLaneBoundaries = lane.classification.left_lane_boundary_id
        .map((id) => boundaryById.get(id.value))
        .filter((b): b is NonNullable<typeof b> => b != undefined);
      const rightLaneBoundaries = lane.classification.right_lane_boundary_id
        .map((id) => boundaryById.get(id.value))
        .filter((b): b is NonNullable<typeof b> => b != undefined);
      const freeLaneBoundaries = (
        Array.isArray(lane.classification.free_lane_boundary_id)
          ? lane.classification.free_lane_boundary_id
          : []
      )
        .map((id) => boundaryById.get(id.value))
        .filter((b): b is NonNullable<typeof b> => b != undefined);
      return buildLaneEntity(
        lane,
        OSI_GLOBAL_FRAME,
        time,
        leftLaneBoundaries,
        rightLaneBoundaries,
        freeLaneBoundaries,
      );
    });
  }

  // Logical lane boundaries
  let logicalLaneBoundarySceneEntities: PartialSceneEntity[] = [];
  if (
    updateFlags.logicalLaneBoundaries &&
    panelSettings != undefined &&
    panelSettings.showLogicalLanes
  ) {
    logicalLaneBoundarySceneEntities = osiGroundTruth.logical_lane_boundary.map((lane_boundary) => {
      return buildLogicalLaneBoundaryEntity(lane_boundary, OSI_GLOBAL_FRAME, time);
    });
  }

  // Logical lanes
  let logicalLaneSceneEntities: PartialSceneEntity[] = [];
  if (updateFlags.logicalLanes && panelSettings != undefined && panelSettings.showLogicalLanes) {
    const logicalBoundaryById = new Map(
      osiGroundTruth.logical_lane_boundary.map((b) => [b.id.value, b]),
    );
    logicalLaneSceneEntities = osiGroundTruth.logical_lane.map((logical_lane) => {
      const leftLaneBoundaries = logical_lane.left_boundary_id
        .map((id) => logicalBoundaryById.get(id.value))
        .filter((b): b is NonNullable<typeof b> => b != undefined);
      const rightLaneBoundaries = logical_lane.right_boundary_id
        .map((id) => logicalBoundaryById.get(id.value))
        .filter((b): b is NonNullable<typeof b> => b != undefined);

      return buildLogicalLaneEntity(
        logical_lane,
        OSI_GLOBAL_FRAME,
        time,
        leftLaneBoundaries,
        rightLaneBoundaries,
      );
    });
  }

  let referenceLineSceneEntities: PartialSceneEntity[] = [];
  if (panelSettings != undefined && panelSettings.showReferenceLines) {
    referenceLineSceneEntities = osiGroundTruth.reference_line.map((reference_line) => {
      return buildReferenceLineEntity(
        reference_line,
        PREFIX_REFERENCE_LINE,
        OSI_GLOBAL_FRAME,
        time,
      );
    });
  }

  return {
    movingObjects: movingObjectSceneEntities,
    stationaryObjects: stationaryObjectSceneEntities,
    trafficSigns: trafficsignObjectSceneEntities,
    trafficLights: trafficlightObjectSceneEntities,
    roadMarkings: roadMarkingObjectSceneEntities,
    laneBoundaries: laneBoundarySceneEntities,
    logicalLaneBoundaries: logicalLaneBoundarySceneEntities,
    lanes: laneSceneEntities,
    logicalLanes: logicalLaneSceneEntities,
    referenceLines: referenceLineSceneEntities,
  };
}

function normalizeGroundTruthArrays(osiGroundTruth: GroundTruth): GroundTruth {
  if (
    osiGroundTruth.moving_object != undefined &&
    osiGroundTruth.stationary_object != undefined &&
    osiGroundTruth.traffic_sign != undefined &&
    osiGroundTruth.traffic_light != undefined &&
    osiGroundTruth.road_marking != undefined &&
    osiGroundTruth.lane_boundary != undefined &&
    osiGroundTruth.logical_lane_boundary != undefined &&
    osiGroundTruth.lane != undefined &&
    osiGroundTruth.logical_lane != undefined &&
    osiGroundTruth.reference_line != undefined
  ) {
    return osiGroundTruth;
  }

  return {
    ...osiGroundTruth,
    moving_object: osiGroundTruth.moving_object ?? [],
    stationary_object: osiGroundTruth.stationary_object ?? [],
    traffic_sign: osiGroundTruth.traffic_sign ?? [],
    traffic_light: osiGroundTruth.traffic_light ?? [],
    road_marking: osiGroundTruth.road_marking ?? [],
    lane_boundary: osiGroundTruth.lane_boundary ?? [],
    logical_lane_boundary: osiGroundTruth.logical_lane_boundary ?? [],
    lane: osiGroundTruth.lane ?? [],
    logical_lane: osiGroundTruth.logical_lane ?? [],
    reference_line: osiGroundTruth.reference_line ?? [],
  };
}

export function convertGroundTruthToSceneUpdate(
  ctx: GroundTruthContext,
  osiGroundTruth: GroundTruth,
  event?: Immutable<MessageEvent<GroundTruth>>,
  hostVehicleIdFallback?: number,
  emitAlert?: MessageConverterEmitAlert,
): DeepPartial<SceneUpdate> {
  const { laneBoundaryCache, laneCache, logicalLaneBoundaryCache, logicalLaneCache, modelCache } =
    ctx;

  if (osiGroundTruth.timestamp == undefined) {
    const error = new TypeError("GroundTruth message is missing required timestamp.");
    console.error(
      "OsiGroundTruthVisualizer: Error during message conversion:\n%s\nSkipping message! (Input message not compatible?)",
      error,
    );
    const alert: MessageConverterAlert = {
      severity: "error",
      message: "GroundTruth conversion failed",
      error,
      tip: "Check if input messages match the expected OSI GroundTruth schema.",
    };
    emitAlert?.(alert, "groundtruth-conversion-error");
    return { deletions: [], entities: [] };
  }

  const osiGroundTruthReq = normalizeGroundTruthArrays(osiGroundTruth) as DeepRequired<GroundTruth>;
  const timestamp = osiTimestampToTime(osiGroundTruthReq.timestamp);
  const gtHostVehicleId = osiGroundTruth.host_vehicle_id?.value;
  const usingHostVehicleIdFallback =
    gtHostVehicleId == undefined && hostVehicleIdFallback != undefined;

  if (usingHostVehicleIdFallback) {
    const alert: MessageConverterAlert = {
      severity: "warn",
      message: "GroundTruth host_vehicle_id missing, using SensorView host_vehicle_id fallback",
      tip: "Set host_vehicle_id in GroundTruth to avoid fallback behavior.",
    };
    emitAlert?.(alert, "groundtruth-sceneupdate-host-vehicle-fallback-used");
  }

  if (
    gtHostVehicleId != undefined &&
    hostVehicleIdFallback != undefined &&
    gtHostVehicleId !== hostVehicleIdFallback
  ) {
    const alert: MessageConverterAlert = {
      severity: "warn",
      message:
        "GroundTruth host_vehicle_id (" +
        String(gtHostVehicleId) +
        ") differs from SensorView host_vehicle_id (" +
        String(hostVehicleIdFallback) +
        ")",
      tip: "Using GroundTruth host_vehicle_id. Ensure both sources agree.",
    };
    emitAlert?.(alert, "groundtruth-sceneupdate-host-vehicle-id-divergence");
  }

  const config = (event?.topicConfig as GroundTruthPanelSettings | undefined) ?? DEFAULT_CONFIG;

  // Deletion tracking (previous-frame entity ids + config signature) must be
  // isolated per consumer. A single converter instance is shared across every
  // panel subscribed to this schema (e.g. the 3D and Image panels both consume
  // SensorView), but each panel renders into its own scene. `config` is the
  // panel's stable `topicConfig` object (or the shared `DEFAULT_CONFIG`), so it
  // is a safe per-consumer key. Sharing one state lets the first panel to
  // convert consume a deletion, leaving the others showing a stale entity.
  const state = getConsumerState(ctx, config);

  // Cache signature ties caches to settings so data is not reused across different panel settings
  const configSignature = JSON.stringify({
    caching: config.caching,
    showAxes: config.showAxes,
    showPhysicalLanes: config.showPhysicalLanes,
    showLogicalLanes: config.showLogicalLanes,
    showReferenceLines: config.showReferenceLines,
    showBoundingBox: config.showBoundingBox,
    show3dModels: config.show3dModels,
    defaultModelPath: config.defaultModelPath,
  });

  // Reset caches if configuration changed
  if (configSignature !== state.previousConfigSignature) {
    laneBoundaryCache.clear();
    laneCache.clear();
    logicalLaneBoundaryCache.clear();
    logicalLaneCache.clear();
    modelCache.clear();
    ctx.groundTruthFrameCache.clear();
  }

  state.previousConfig = config;
  state.previousConfigSignature = configSignature;
  const caching = config.caching;

  // Deletions logic (comparing previous step's entities with current step's entities).
  //
  // TODO(lichtblick-suite/lichtblick#1195): This per-consumer, data-driven
  // deletion tracking is a workaround. SceneUpdate converters are forced to be
  // stateful (and per-consumer) to emit deletions when entities leave the data,
  // which is really protocol/visualization-state concern rather than pure
  // transformation. Remove once the framework supports self-contained scene
  // updates / framework-managed entity lifecycle.
  //
  // Computed once per message object per consumer state: when several panels
  // share one state (e.g. two panels both at default settings, both resolving to
  // `DEFAULT_CONFIG`), Lichtblick hands them the same message object. Only the
  // first call diffs the previous-frame id sets; the others reuse the result, so
  // a departed entity is deleted in every panel instead of only the first.
  let deletions: PartialSceneEntity[];
  if (
    state.previousDeletionMessage === osiGroundTruth &&
    state.previousDeletionResult != undefined
  ) {
    deletions = state.previousDeletionResult;
  } else {
    deletions = [
      ...getDeletedEntities(
        osiGroundTruthReq.moving_object,
        state.previousMovingObjectIds,
        PREFIX_MOVING_OBJECT,
        timestamp,
      ),
      ...getDeletedEntities(
        osiGroundTruthReq.stationary_object,
        state.previousStationaryObjectIds,
        PREFIX_STATIONARY_OBJECT,
        timestamp,
      ),
      ...getDeletedEntities(
        osiGroundTruthReq.traffic_sign,
        state.previousTrafficSignIds,
        PREFIX_TRAFFIC_SIGN,
        timestamp,
      ),
      ...getDeletedEntities(
        osiGroundTruthReq.traffic_light,
        state.previousTrafficLightIds,
        PREFIX_TRAFFIC_LIGHT,
        timestamp,
      ),
      ...getDeletedEntities(
        osiGroundTruthReq.road_marking,
        state.previousRoadMarkingIds,
        PREFIX_ROAD_MARKING,
        timestamp,
      ),
      ...getCategoryDeletions(
        osiGroundTruthReq.lane_boundary,
        state.previousLaneBoundaryIds,
        PREFIX_LANE_BOUNDARY,
        timestamp,
        { visible: config.showPhysicalLanes },
      ),
      ...getCategoryDeletions(
        osiGroundTruthReq.logical_lane_boundary,
        state.previousLogicalLaneBoundaryIds,
        PREFIX_LOGICAL_LANE_BOUNDARY,
        timestamp,
        { visible: config.showLogicalLanes },
      ),
      ...getCategoryDeletions(
        osiGroundTruthReq.lane,
        state.previousLaneIds,
        PREFIX_LANE,
        timestamp,
        {
          visible: config.showPhysicalLanes,
        },
      ),
      ...getCategoryDeletions(
        osiGroundTruthReq.logical_lane,
        state.previousLogicalLaneIds,
        PREFIX_LOGICAL_LANE,
        timestamp,
        { visible: config.showLogicalLanes },
      ),
      ...getCategoryDeletions(
        osiGroundTruthReq.reference_line,
        state.previousReferenceLineIds,
        PREFIX_REFERENCE_LINE,
        timestamp,
        { visible: config.showReferenceLines },
      ),
    ];
    state.previousDeletionMessage = osiGroundTruth;
    state.previousDeletionResult = deletions;
  }

  // Frame cache is partitioned by config signature to prevent cross-config reuse.
  // Respect `caching=false` by skipping frame-level cache reads/writes entirely.
  let frameCache: WeakMap<GroundTruth, PartialSceneEntity[]> | undefined;
  if (caching) {
    frameCache = ctx.groundTruthFrameCache.get(configSignature);
    if (!frameCache) {
      frameCache = new WeakMap();
      ctx.groundTruthFrameCache.set(configSignature, frameCache);
    }

    // Frame-level cache check before converting/building anything
    if (frameCache.has(osiGroundTruth)) {
      return {
        deletions,
        entities: frameCache.get(osiGroundTruth),
      };
    }
  }

  // Conversion logic
  const sceneEntities: PartialSceneEntity[] = [];

  try {
    const updateFlags: OSISceneEntitiesUpdateFlags = {
      laneBoundaries: true,
      logicalLaneBoundaries: true,
      lanes: true,
      logicalLanes: true,
    };

    // Cache reuse (lanes and lane boundaries)
    let laneBoundaryCacheKey: string | undefined;
    let laneCacheKey: string | undefined;
    let logicalLaneBoundaryCacheKey: string | undefined;
    let logicalLaneCacheKey: string | undefined;

    if (caching) {
      // Physical lane boundaries
      if (config.showPhysicalLanes) {
        laneBoundaryCacheKey = createLaneBoundaryCacheKey(osiGroundTruthReq.lane_boundary);
        if (laneBoundaryCache.has(laneBoundaryCacheKey)) {
          sceneEntities.push(...laneBoundaryCache.get(laneBoundaryCacheKey)!);
          updateFlags.laneBoundaries = false;
        }
      }

      // Physical lanes
      if (config.showPhysicalLanes) {
        laneCacheKey = createRenderedPhysicalLaneCacheKey(osiGroundTruthReq.lane);
        // Lane geometry depends on boundary geometry. Reuse lane cache only if
        // boundaries were also reused from cache in this frame.
        if (!updateFlags.laneBoundaries && laneCache.has(laneCacheKey)) {
          sceneEntities.push(...laneCache.get(laneCacheKey)!);
          updateFlags.lanes = false;
        }
      }

      // Logical lane boundaries
      if (config.showLogicalLanes) {
        logicalLaneBoundaryCacheKey = createLaneBoundaryCacheKey(
          osiGroundTruthReq.logical_lane_boundary,
        );
        if (logicalLaneBoundaryCache.has(logicalLaneBoundaryCacheKey)) {
          sceneEntities.push(...logicalLaneBoundaryCache.get(logicalLaneBoundaryCacheKey)!);
          updateFlags.logicalLaneBoundaries = false;
        }
      }

      // Logical lanes
      if (config.showLogicalLanes) {
        logicalLaneCacheKey = createLaneCacheKey(osiGroundTruthReq.logical_lane);
        // Logical lane geometry depends on logical boundary geometry. Reuse
        // logical lane cache only if logical boundaries were also reused from
        // cache in this frame.
        if (!updateFlags.logicalLaneBoundaries && logicalLaneCache.has(logicalLaneCacheKey)) {
          sceneEntities.push(...logicalLaneCache.get(logicalLaneCacheKey)!);
          updateFlags.logicalLanes = false;
        }
      }
    }

    // Build new entities
    const {
      movingObjects,
      stationaryObjects,
      trafficSigns,
      trafficLights,
      roadMarkings,
      laneBoundaries,
      logicalLaneBoundaries,
      lanes,
      logicalLanes,
      referenceLines,
    } = buildSceneEntities(
      osiGroundTruthReq,
      updateFlags,
      config,
      modelCache,
      hostVehicleIdFallback,
    );

    // Merge cached and built entities
    sceneEntities.push(
      ...movingObjects,
      ...stationaryObjects,
      ...trafficSigns,
      ...trafficLights,
      ...roadMarkings,
      ...laneBoundaries,
      ...logicalLaneBoundaries,
      ...lanes,
      ...logicalLanes,
      ...referenceLines,
    );

    // Update caches
    if (caching && updateFlags.laneBoundaries && laneBoundaryCacheKey) {
      laneBoundaryCache.clear();
      laneBoundaryCache.set(laneBoundaryCacheKey, laneBoundaries);
    }
    if (caching && updateFlags.lanes && laneCacheKey) {
      laneCache.clear();
      laneCache.set(laneCacheKey, lanes);
    }
    if (caching && updateFlags.logicalLaneBoundaries && logicalLaneBoundaryCacheKey) {
      logicalLaneBoundaryCache.clear();
      logicalLaneBoundaryCache.set(logicalLaneBoundaryCacheKey, logicalLaneBoundaries);
    }
    if (caching && updateFlags.logicalLanes && logicalLaneCacheKey) {
      logicalLaneCache.clear();
      logicalLaneCache.set(logicalLaneCacheKey, logicalLanes);
    }

    // Store GroundTruth frame cache
    if (caching && frameCache) {
      frameCache.set(osiGroundTruth, sceneEntities);
    }
  } catch (error) {
    console.error(
      "OsiGroundTruthVisualizer: Error during message conversion:\n%s\nSkipping message! (Input message not compatible?)",
      error,
    );
    const alert: MessageConverterAlert = {
      severity: "error",
      message: "GroundTruth conversion failed",
      error: error instanceof Error ? error : new Error(String(error)),
      tip: "Check if input messages match the expected OSI GroundTruth schema.",
    };
    emitAlert?.(alert, "groundtruth-conversion-error");
  }

  return {
    deletions,
    entities: sceneEntities,
  };
}

export function registerGroundTruthConverter(): (
  msg: GroundTruth,
  event: Immutable<MessageEvent<GroundTruth>>,
  _globalVariables?: Readonly<Record<string, VariableValue>>,
  context?: MessageConverterContext,
) => unknown {
  const ctx = createGroundTruthContext();

  return (
    msg: GroundTruth,
    event: Immutable<MessageEvent<GroundTruth>>,
    _globalVariables?: Readonly<Record<string, VariableValue>>,
    context?: MessageConverterContext,
  ) => convertGroundTruthToSceneUpdate(ctx, msg, event, undefined, context?.emitAlert);
}
