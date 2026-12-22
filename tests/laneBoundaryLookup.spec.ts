import { convertGroundTruthToSceneUpdate, createGroundTruthContext } from "@converters";
import { buildLaneEntity } from "@features/lanes";
import {
  Lane_Classification_Type,
  LaneBoundary_Classification_Color,
  LaneBoundary_Classification_Type,
  type GroundTruth,
} from "@lichtblick/asam-osi-types";

import { LANE_TYPE } from "@/config/constants";

jest.mock("@features/trafficlights", () => ({
  buildTrafficLightEntity: jest.fn(() => undefined),
}));

jest.mock("@features/trafficsigns", () => ({
  buildTrafficSignEntity: jest.fn(() => undefined),
}));

jest.mock("@features/lanes", () => ({
  buildLaneBoundaryEntity: jest.fn((laneBoundary: { id: { value: number } }) => ({
    id: `laneBoundary-${String(laneBoundary.id.value)}`,
    triangles: [],
  })),
  buildLaneEntity: jest.fn((lane: { id: { value: number } }) => ({
    id: `lane-${String(lane.id.value)}`,
    triangles: [],
  })),
}));

const mockedBuildLaneEntity = jest.mocked(buildLaneEntity);

function makeBoundary(id: number, xOffset: number) {
  return {
    id: { value: id },
    boundary_line: [
      { position: { x: xOffset, y: 0, z: 0 }, width: 0.2, height: 0 },
      { position: { x: xOffset, y: 1, z: 0 }, width: 0.2, height: 0 },
    ],
    classification: {
      type: LaneBoundary_Classification_Type.SOLID_LINE,
      color: LaneBoundary_Classification_Color.WHITE,
    },
  };
}

function makeLane(
  id: number,
  leftBoundaryIds: number[],
  rightBoundaryIds: number[],
  freeBoundaryIds: number[] = [],
) {
  return {
    id: { value: id },
    classification: {
      type: Lane_Classification_Type.DRIVING,
      is_host_vehicle_lane: false,
      centerline_is_driving_direction: true,
      centerline: [],
      left_lane_boundary_id: leftBoundaryIds.map((v) => ({ value: v })),
      right_lane_boundary_id: rightBoundaryIds.map((v) => ({ value: v })),
      free_lane_boundary_id: freeBoundaryIds.map((v) => ({ value: v })),
      lane_pairing: [],
      left_adjacent_lane_id: [],
      right_adjacent_lane_id: [],
    },
  };
}

function createMessage(
  lanes: ReturnType<typeof makeLane>[],
  boundaries: ReturnType<typeof makeBoundary>[],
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
    lane_boundary: boundaries,
    lane: lanes,
  };
}

const panelSettings = {
  caching: true,
  showAxes: true,
  showPhysicalLanes: true,
  showLogicalLanes: false,
  showReferenceLines: false,
  showBoundingBox: true,
  show3dModels: false,
  defaultModelPath: "",
};

const event: Parameters<typeof convertGroundTruthToSceneUpdate>[2] = {
  topic: "/ground_truth",
  schemaName: "osi3.GroundTruth",
  receiveTime: { sec: 1, nsec: 0 },
  message: createMessage([], []),
  sizeInBytes: 0,
  topicConfig: panelSettings,
};

describe("Lane boundary lookup optimization", () => {
  beforeEach(() => {
    mockedBuildLaneEntity.mockClear();
  });

  it("resolves free boundaries and skips missing references", () => {
    const b1 = makeBoundary(1, 0);
    const b2 = makeBoundary(2, 20);
    const lane = makeLane(100, [], [], [2, 999, 1]);

    convertGroundTruthToSceneUpdate(
      createGroundTruthContext(),
      createMessage([lane], [b1, b2]),
      event,
    );

    expect(mockedBuildLaneEntity.mock.calls[0]?.[5]).toEqual([b2, b1]);
  });

  it("renders all free boundaries as one lane triangle list", () => {
    const actual = jest.requireActual<typeof import("@features/lanes")>("@features/lanes");
    mockedBuildLaneEntity.mockImplementationOnce(actual.buildLaneEntity);
    const lane = makeLane(100, [], [], [1, 2]);
    lane.classification.type = Lane_Classification_Type.INTERSECTION;

    const result = convertGroundTruthToSceneUpdate(
      createGroundTruthContext(),
      createMessage([lane], [makeBoundary(1, 0), makeBoundary(2, 20)]),
      event,
    );
    const entity = result.entities?.find((e) => e?.id === "lane_100");
    const triangles = entity?.triangles?.filter((t) => (t?.points?.length ?? 0) > 0);

    expect(triangles).toHaveLength(1);
    expect(triangles?.[0]?.points?.length).toBeGreaterThan(0);
    expect(triangles?.[0]?.colors?.some((c) => c?.a === 0)).toBe(true);
    expect(triangles?.[0]?.colors?.some((c) => (c?.a ?? 0) > 0)).toBe(true);
    expect(triangles?.[0]?.color).toEqual({
      ...LANE_TYPE[Lane_Classification_Type.INTERSECTION],
      a: 0.35,
    });
    const xs = triangles?.[0]?.points?.map((p) => p?.x ?? NaN) ?? [];
    expect(Math.min(...xs)).toBeCloseTo(-0.45);
    expect(Math.max(...xs)).toBeCloseTo(20.45);
    expect(entity?.metadata).toContainEqual({ key: "free_lane_boundary_ids", value: "1, 2" });
  });

  it.each([false, true])("shows empty free boundary metadata when IDs are absent: %s", (absent) => {
    const actual = jest.requireActual<typeof import("@features/lanes")>("@features/lanes");
    mockedBuildLaneEntity.mockImplementationOnce(actual.buildLaneEntity);
    const msg = createMessage([makeLane(100, [], [])], []);
    if (absent) {
      delete msg.lane?.[0]?.classification?.free_lane_boundary_id;
    }
    const result = convertGroundTruthToSceneUpdate(createGroundTruthContext(), msg, event);
    const entity = result.entities?.find((e) => e?.id === "lane_100");
    expect(entity?.metadata).toContainEqual({ key: "free_lane_boundary_ids", value: "" });
  });

  it("resolves correct left and right boundaries for each lane", () => {
    // 3 boundaries, 2 lanes referencing different subsets
    const b10 = makeBoundary(10, 0);
    const b20 = makeBoundary(20, 1);
    const b30 = makeBoundary(30, 2);

    const lane1 = makeLane(100, [10], [20]); // left=b10, right=b20
    const lane2 = makeLane(200, [20], [30]); // left=b20, right=b30

    const msg = createMessage([lane1, lane2], [b10, b20, b30]);
    const ctx = createGroundTruthContext();

    convertGroundTruthToSceneUpdate(ctx, msg, event);

    expect(mockedBuildLaneEntity).toHaveBeenCalledTimes(2);

    // Lane 100: left=[b10], right=[b20]
    const [, , , left1, right1] = mockedBuildLaneEntity.mock.calls[0]!;
    expect(left1).toHaveLength(1);
    expect(left1[0]!.id.value).toBe(10);
    expect(right1).toHaveLength(1);
    expect(right1[0]!.id.value).toBe(20);

    // Lane 200: left=[b20], right=[b30]
    const [, , , left2, right2] = mockedBuildLaneEntity.mock.calls[1]!;
    expect(left2).toHaveLength(1);
    expect(left2[0]!.id.value).toBe(20);
    expect(right2).toHaveLength(1);
    expect(right2[0]!.id.value).toBe(30);
  });

  it("handles lanes with multiple boundaries per side", () => {
    const b1 = makeBoundary(1, 0);
    const b2 = makeBoundary(2, 1);
    const b3 = makeBoundary(3, 2);

    const lane = makeLane(100, [1, 2], [3]); // two left boundaries
    const msg = createMessage([lane], [b1, b2, b3]);
    const ctx = createGroundTruthContext();

    convertGroundTruthToSceneUpdate(ctx, msg, event);

    const [, , , left, right] = mockedBuildLaneEntity.mock.calls[0]!;
    expect(left).toHaveLength(2);
    expect(left[0]!.id.value).toBe(1);
    expect(left[1]!.id.value).toBe(2);
    expect(right).toHaveLength(1);
    expect(right[0]!.id.value).toBe(3);
  });

  it("gracefully skips boundary IDs not present in the boundary list", () => {
    const b1 = makeBoundary(1, 0);
    const lane = makeLane(100, [1], [999]); // right references non-existent boundary
    const msg = createMessage([lane], [b1]);
    const ctx = createGroundTruthContext();

    convertGroundTruthToSceneUpdate(ctx, msg, event);

    const [, , , left, right] = mockedBuildLaneEntity.mock.calls[0]!;
    expect(left).toHaveLength(1);
    expect(left[0]!.id.value).toBe(1);
    expect(right).toHaveLength(0); // missing boundary gracefully skipped
  });

  it("handles omitted lane centerline without empty triangle list and omitted logical boundary fields", () => {
    const actualLanes = jest.requireActual<typeof import("@features/lanes")>("@features/lanes");
    const actualLogicalMeta = jest.requireActual<typeof import("@features/logicallanes/metadata")>(
      "@features/logicallanes/metadata",
    );
    mockedBuildLaneEntity.mockImplementationOnce(actualLanes.buildLaneEntity);

    const b1 = makeBoundary(1, 0);
    const laneWithoutCenterline = makeLane(100, [1], []);
    delete (laneWithoutCenterline.classification as { centerline?: unknown }).centerline;
    const msg = createMessage([laneWithoutCenterline], [b1]);
    const emitAlert = jest.fn();

    const result = convertGroundTruthToSceneUpdate(
      createGroundTruthContext(),
      msg,
      event,
      undefined,
      emitAlert,
    );
    expect(emitAlert).not.toHaveBeenCalled();
    const laneEntity = result.entities?.find((e) => e?.id === "lane_100");
    expect(laneEntity).toBeDefined();
    expect(laneEntity?.triangles).toHaveLength(1);

    const logicalMeta = actualLogicalMeta.buildLogicalLaneBoundaryMetadata({
      passing_rule: 999,
    } as never);
    expect(logicalMeta).toEqual([
      { key: "reference_line_id", value: "" },
      { key: "physical_boundary_ids", value: "" },
      { key: "passing_rule", value: "UNKNOWN" },
    ]);
  });
});
