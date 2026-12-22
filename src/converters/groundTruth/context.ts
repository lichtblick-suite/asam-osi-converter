import { GroundTruthContext, GroundTruthState } from "./types";

export function createGroundTruthState(): GroundTruthState {
  return {
    previousMovingObjectIds: new Set(),
    previousStationaryObjectIds: new Set(),
    previousLaneBoundaryIds: new Set(),
    previousLogicalLaneBoundaryIds: new Set(),
    previousLaneIds: new Set(),
    previousLogicalLaneIds: new Set(),
    previousTrafficSignIds: new Set(),
    previousTrafficLightIds: new Set(),
    previousRoadMarkingIds: new Set(),
    previousReferenceLineIds: new Set(),
    previousDeletionMessage: undefined,
    previousDeletionResult: undefined,
  };
}

export function createGroundTruthContext(): GroundTruthContext {
  return {
    groundTruthFrameCache: new Map(),
    laneBoundaryCache: new Map(),
    laneCache: new Map(),
    logicalLaneBoundaryCache: new Map(),
    logicalLaneCache: new Map(),
    topicGeometryCacheKeys: new Map(),
    consumerStates: new WeakMap(),
  };
}

/**
 * Returns the deletion-tracking state for a single (consumer panel, topic) pair,
 * creating it on first use. `configKey` is the panel's `topicConfig` object (or
 * the shared `DEFAULT_CONFIG`), and `topic` isolates multiple topics that share
 * the same OSI schema (e.g. `/front/sensor_view` and `/rear/sensor_view`) even
 * when both use default settings.
 */
export function getConsumerState(
  ctx: GroundTruthContext,
  configKey: object,
  topic = "",
): GroundTruthState {
  let topicStates = ctx.consumerStates.get(configKey);
  if (!topicStates) {
    topicStates = new Map();
    ctx.consumerStates.set(configKey, topicStates);
  }
  let consumerState = topicStates.get(topic);
  if (!consumerState) {
    consumerState = createGroundTruthState();
    topicStates.set(topic, consumerState);
  }
  return consumerState;
}
