import { convertGroundTruthToSceneUpdate, createGroundTruthContext } from "@converters";
import { buildLaneBoundaryEntity, buildLaneEntity } from "@features/lanes";
import {
  Lane_Classification_Type,
  LaneBoundary_Classification_Color,
  LaneBoundary_Classification_Type,
  type GroundTruth,
} from "@lichtblick/asam-osi-types";
import { createLaneBoundaryCacheKey, createRenderedPhysicalLaneCacheKey } from "@utils/cacheKeys";
import { DeepRequired } from "ts-essentials";

jest.mock("@features/trafficlights", () => ({
  buildTrafficLightEntity: jest.fn(() => undefined),
}));

jest.mock("@features/trafficsigns", () => ({
  buildTrafficSignEntity: jest.fn(() => undefined),
}));

jest.mock("@features/lanes", () => ({
  buildLaneBoundaryEntity: jest.fn((laneBoundary) => ({
    id: `laneBoundary-${laneBoundary.id.value}`,
    triangles: [],
  })),
  buildLaneEntity: jest.fn((lane) => ({
    id: `lane-${lane.id.value}`,
    triangles: [],
  })),
}));

const mockedBuildLaneBoundaryEntity = jest.mocked(buildLaneBoundaryEntity);
const mockedBuildLaneEntity = jest.mocked(buildLaneEntity);

function createGroundTruthMessage(
  laneId: number,
  leftBoundaryId: number,
  rightBoundaryId: number,
  isHostVehicleLane = false,
): GroundTruth {
  return {
    timestamp: { seconds: 1, nanos: 0 },
    host_vehicle_id: { value: 0 },
    moving_object: [],
    stationary_object: [],
    traffic_sign: [],
    traffic_light: [],
    road_marking: [],
    reference_line: [],
    logical_lane_boundary: [],
    logical_lane: [],
    lane_boundary: [
      {
        id: { value: leftBoundaryId },
        boundary_line: [
          {
            position: { x: 0, y: 0, z: 0 },
            width: 0.2,
            height: 0,
          },
          {
            position: { x: 0, y: 1, z: 0 },
            width: 0.2,
            height: 0,
          },
        ],
        classification: {
          type: { value: LaneBoundary_Classification_Type.SOLID_LINE },
          color: LaneBoundary_Classification_Color.WHITE,
        },
      },
      {
        id: { value: rightBoundaryId },
        boundary_line: [
          {
            position: { x: 1, y: 0, z: 0 },
            width: 0.2,
            height: 0,
          },
          {
            position: { x: 1, y: 1, z: 0 },
            width: 0.2,
            height: 0,
          },
        ],
        classification: {
          type: { value: LaneBoundary_Classification_Type.SOLID_LINE },
          color: LaneBoundary_Classification_Color.WHITE,
        },
      },
    ],
    lane: [
      {
        id: { value: laneId },
        classification: {
          type: { value: Lane_Classification_Type.DRIVING },
          is_host_vehicle_lane: isHostVehicleLane,
          centerline_is_driving_direction: true,
          centerline: [],
          left_lane_boundary_id: [{ value: leftBoundaryId }],
          right_lane_boundary_id: [{ value: rightBoundaryId }],
          lane_pairing: [],
          left_adjacent_lane_id: [],
          right_adjacent_lane_id: [],
        },
      },
    ],
  } as unknown as DeepRequired<GroundTruth>;
}

describe("GroundTruth scene update caching", () => {
  const event = {
    topicConfig: {
      caching: true,
      showAxes: true,
      showPhysicalLanes: true,
      showLogicalLanes: false,
      showReferenceLines: false,
      showBoundingBox: true,
      show3dModels: false,
      defaultModelPath: "",
    },
  } as any;

  beforeEach(() => {
    mockedBuildLaneBoundaryEntity.mockClear();
    mockedBuildLaneEntity.mockClear();
  });

  it("reuses cached lanes after a lane-boundary cache hit", () => {
    const ctx = createGroundTruthContext();

    const firstFrame = createGroundTruthMessage(2, 30, 40);
    const secondFrame = createGroundTruthMessage(2, 30, 40);
    const thirdFrame = createGroundTruthMessage(2, 30, 40);

    convertGroundTruthToSceneUpdate(ctx, firstFrame, event);
    convertGroundTruthToSceneUpdate(ctx, secondFrame, event);
    convertGroundTruthToSceneUpdate(ctx, thirdFrame, event);

    expect(mockedBuildLaneBoundaryEntity).toHaveBeenCalledTimes(2);
    expect(mockedBuildLaneEntity).toHaveBeenCalledTimes(1);
  });

  it("rebuilds lanes on boundary cache miss even when lane cache key still hits", () => {
    const ctx = createGroundTruthContext();

    const firstFrame = createGroundTruthMessage(3, 50, 60);
    const secondFrame = createGroundTruthMessage(3, 51, 61);

    convertGroundTruthToSceneUpdate(ctx, firstFrame, event);
    expect(mockedBuildLaneEntity).toHaveBeenCalledTimes(1);

    const laneKey = createRenderedPhysicalLaneCacheKey(secondFrame.lane as any);
    const boundaryKey = createLaneBoundaryCacheKey(secondFrame.lane_boundary as any);
    expect(ctx.laneCache.has(laneKey)).toBe(true);
    expect(ctx.laneBoundaryCache.has(boundaryKey)).toBe(false);

    convertGroundTruthToSceneUpdate(ctx, secondFrame, event);
    expect(mockedBuildLaneEntity).toHaveBeenCalledTimes(2);
  });

  it("rebuilds lanes when host-lane flag changes with stable lane and boundary ids", () => {
    const ctx = createGroundTruthContext();

    const firstFrame = createGroundTruthMessage(4, 70, 80, false);
    const secondFrame = createGroundTruthMessage(4, 70, 80, true);

    convertGroundTruthToSceneUpdate(ctx, firstFrame, event);
    expect(mockedBuildLaneBoundaryEntity).toHaveBeenCalledTimes(2);
    expect(mockedBuildLaneEntity).toHaveBeenCalledTimes(1);

    convertGroundTruthToSceneUpdate(ctx, secondFrame, event);
    expect(mockedBuildLaneBoundaryEntity).toHaveBeenCalledTimes(2);
    expect(mockedBuildLaneEntity).toHaveBeenCalledTimes(2);
  });

  it("retains geometry caches across concurrent topics and multi-panel config differences", () => {
    const ctx = createGroundTruthContext();
    const topicAFrame1 = createGroundTruthMessage(10, 100, 101);
    const topicBFrame1 = createGroundTruthMessage(20, 200, 201);
    const topicAFrame2 = createGroundTruthMessage(10, 100, 101);
    const topicBFrame2 = createGroundTruthMessage(20, 200, 201);

    const eventTopicA = {
      topic: "/front/sensor_view",
      topicConfig: { ...event.topicConfig },
    } as any;
    const eventTopicB = {
      topic: "/rear/sensor_view",
      topicConfig: { ...event.topicConfig, showAxes: false },
    } as any;

    // First frame per topic builds boundaries (2 each = 4) and lanes (1 each = 2)
    convertGroundTruthToSceneUpdate(ctx, topicAFrame1, eventTopicA);
    convertGroundTruthToSceneUpdate(ctx, topicBFrame1, eventTopicB);
    expect(mockedBuildLaneBoundaryEntity).toHaveBeenCalledTimes(4);
    expect(mockedBuildLaneEntity).toHaveBeenCalledTimes(2);

    // Second frame per topic hits bounded caches without cross-topic/cross-panel thrashing
    convertGroundTruthToSceneUpdate(ctx, topicAFrame2, eventTopicA);
    convertGroundTruthToSceneUpdate(ctx, topicBFrame2, eventTopicB);
    expect(mockedBuildLaneBoundaryEntity).toHaveBeenCalledTimes(4);
    expect(mockedBuildLaneEntity).toHaveBeenCalledTimes(2);
  });

  it("isolates geometry caches across topics with overlapping IDs, flushes on caching=false, and evicts LRU topics", () => {
    const ctx = createGroundTruthContext();
    const frameTopicA = createGroundTruthMessage(10, 1, 2);
    const frameTopicB = createGroundTruthMessage(10, 1, 2); // identical lane/boundary IDs

    const eventTopicA = { topic: "/topic_a", topicConfig: { ...event.topicConfig } } as any;
    const eventTopicB = { topic: "/topic_b", topicConfig: { ...event.topicConfig } } as any;

    // Both topics build independently despite identical IDs (no cross-topic poisoning)
    convertGroundTruthToSceneUpdate(ctx, frameTopicA, eventTopicA);
    convertGroundTruthToSceneUpdate(ctx, frameTopicB, eventTopicB);
    expect(mockedBuildLaneBoundaryEntity).toHaveBeenCalledTimes(4);
    expect(mockedBuildLaneEntity).toHaveBeenCalledTimes(2);

    // Toggling caching=false flushes /topic_a's geometry cache so re-enabling rebuilds fresh
    convertGroundTruthToSceneUpdate(ctx, createGroundTruthMessage(10, 1, 2), {
      topic: "/topic_a",
      topicConfig: { ...event.topicConfig, caching: false },
    } as any);
    expect(mockedBuildLaneBoundaryEntity).toHaveBeenCalledTimes(6);
    convertGroundTruthToSceneUpdate(ctx, createGroundTruthMessage(10, 1, 2), eventTopicA);
    expect(mockedBuildLaneBoundaryEntity).toHaveBeenCalledTimes(8);

    // /topic_b was unaffected by /topic_a toggling caching=false
    convertGroundTruthToSceneUpdate(ctx, createGroundTruthMessage(10, 1, 2), eventTopicB);
    expect(mockedBuildLaneBoundaryEntity).toHaveBeenCalledTimes(8);

    // True LRU eviction across > 8 topics: keep topic 0 hot, evict coldest topic 1
    const lruCtx = createGroundTruthContext();
    for (let i = 0; i < 8; i++) {
      convertGroundTruthToSceneUpdate(lruCtx, createGroundTruthMessage(10, 1, 2), {
        topic: `/t${String(i)}`,
        topicConfig: event.topicConfig,
      } as any);
    }
    // Hit /t0 to promote it to MRU
    convertGroundTruthToSceneUpdate(lruCtx, createGroundTruthMessage(10, 1, 2), {
      topic: "/t0",
      topicConfig: event.topicConfig,
    } as any);
    // Insert 9th topic -> /t1 (LRU) is evicted, /t0 remains cached
    convertGroundTruthToSceneUpdate(lruCtx, createGroundTruthMessage(10, 1, 2), {
      topic: "/t8",
      topicConfig: event.topicConfig,
    } as any);
    expect(lruCtx.topicGeometryCacheKeys.has("/t0")).toBe(true);
    expect(lruCtx.topicGeometryCacheKeys.has("/t1")).toBe(false);
    expect(lruCtx.laneBoundaryCache.has("/t1\u00002|1:2")).toBe(false);
  });
});
