import {
  convertGroundTruthToFrameTransforms,
  registerGroundTruthConverter,
  registerSensorViewConverter,
} from "@converters";
import { createModelPrimitive } from "@features/movingobjects";
import { SceneEntityDeletionType, SceneUpdate } from "@foxglove/schemas";
import {
  GroundTruth,
  MovingObject,
  MovingObject_Type,
  MovingObject_VehicleClassification_LightState_BrakeLightState,
  SensorView,
} from "@lichtblick/asam-osi-types";
import { Immutable, MessageConverterContext, MessageEvent } from "@lichtblick/suite";
import { eulerToQuaternion } from "@utils/math";
import { DeepRequired } from "ts-essentials";

import { HOST_OBJECT_COLOR, MOVING_OBJECT_COLOR } from "@/config/constants";
import { OSI_GLOBAL_FRAME } from "@/config/frameTransformNames";

jest.mock("@features/trafficsigns", () => ({
  preloadDynamicTextures: jest.fn(),
}));

jest.mock("@features/trafficlights", () => ({}));

/**
 * Minimal ASAM OSI MovingObject required for basic 3D visualization (issue #127):
 *   - id
 *   - base.{dimension, position, orientation}
 *   - type (VEHICLE / PEDESTRIAN / ANIMAL / OTHER / UNKNOWN)
 *
 * All enrichment fields (velocity, acceleration, orientation_rate, light_state,
 * vehicle_attributes, vehicle_classification, moving_object_classification,
 * model_reference, etc.) are intentionally omitted.
 */
function createMinimalMovingObject(
  id: number,
  type: MovingObject_Type,
  overrides?: Partial<MovingObject>,
): MovingObject {
  return {
    id: { value: id },
    base: {
      dimension: { length: 4.5, width: 1.8, height: 1.5 },
      position: { x: 10, y: -2, z: 0.75 },
      orientation: { roll: 0, pitch: 0, yaw: Math.PI / 4 },
    },
    type,
    ...overrides,
  };
}

function makeEvent<T>(topicConfig?: Record<string, unknown>): Immutable<MessageEvent<T>> {
  return {
    topic: "/osi3/ground_truth",
    receiveTime: { sec: 1, nsec: 0 },
    message: {} as T,
    schemaName: "osi3.GroundTruth",
    sizeInBytes: 0,
    topicConfig,
  } as unknown as Immutable<MessageEvent<T>>;
}

function mockContext(): { context: MessageConverterContext; emitAlert: jest.Mock } {
  const emitAlert = jest.fn();
  return { context: { emitAlert }, emitAlert };
}

describe("Minimal OSI set (issue #127)", () => {
  it("converts a minimal GroundTruth with VEHICLE, PEDESTRIAN, ANIMAL, OTHER, and UNKNOWN objects", () => {
    const converter = registerGroundTruthConverter();
    const { context, emitAlert } = mockContext();

    const msg: GroundTruth = {
      timestamp: { seconds: 12, nanos: 345_000_000 },
      moving_object: [
        createMinimalMovingObject(1, MovingObject_Type.VEHICLE),
        createMinimalMovingObject(2, MovingObject_Type.PEDESTRIAN, {
          base: {
            dimension: { length: 0.6, width: 0.6, height: 1.75 },
            position: { x: 20, y: 3, z: 0.875 },
            orientation: { roll: 0, pitch: 0, yaw: 0 },
          },
        }),
        createMinimalMovingObject(3, MovingObject_Type.ANIMAL),
        createMinimalMovingObject(4, MovingObject_Type.OTHER),
        createMinimalMovingObject(5, MovingObject_Type.UNKNOWN),
      ],
    };

    const result = converter(msg, makeEvent(), undefined, context) as SceneUpdate;

    expect(emitAlert).not.toHaveBeenCalled();
    expect(result.deletions).toEqual([]);
    expect(result.entities).toHaveLength(5);

    const vehicle = result.entities[0]!;
    expect(vehicle.id).toBe("moving_object_1");
    expect(vehicle.frame_id).toBe(OSI_GLOBAL_FRAME);
    expect(vehicle.timestamp).toEqual({ sec: 12, nsec: 345_000_000 });
    expect(vehicle.cubes).toHaveLength(1);
    expect(vehicle.cubes[0]).toEqual({
      pose: {
        position: { x: 10, y: -2, z: 0.75 },
        orientation: eulerToQuaternion(0, 0, Math.PI / 4),
      },
      size: { x: 4.5, y: 1.8, z: 1.5 },
      color: MOVING_OBJECT_COLOR[MovingObject_Type.VEHICLE],
    });
    expect(vehicle.metadata).toEqual([{ key: "moving_object_type", value: "VEHICLE" }]);

    expect(result.entities[1]!.cubes[0]?.color).toEqual(
      MOVING_OBJECT_COLOR[MovingObject_Type.PEDESTRIAN],
    );
    expect(result.entities[2]!.cubes[0]?.color).toEqual(
      MOVING_OBJECT_COLOR[MovingObject_Type.ANIMAL],
    );
    expect(result.entities[3]!.cubes[0]?.color).toEqual(
      MOVING_OBJECT_COLOR[MovingObject_Type.OTHER],
    );
    expect(result.entities[4]!.cubes[0]?.color).toEqual(
      MOVING_OBJECT_COLOR[MovingObject_Type.UNKNOWN],
    );
  });

  it("handles ASAM OSI omitted default scalar values without losing orientation or timestamp", () => {
    const converter = registerGroundTruthConverter();
    const { context, emitAlert } = mockContext();

    // Per ASAM OSI GroundTruth spec, zero-valued scalars may be left unset on the wire.
    const msg: GroundTruth = {
      timestamp: {},
      moving_object: [
        {
          id: { value: 7 },
          type: MovingObject_Type.VEHICLE,
          base: {
            dimension: { length: 4, width: 2, height: 1.5 },
            position: { x: 5 },
            orientation: { yaw: Math.PI / 2 },
          },
          moving_object_classification: {},
        },
      ],
    };

    const result = converter(msg, makeEvent(), undefined, context) as SceneUpdate;

    expect(emitAlert).not.toHaveBeenCalled();
    expect(result.entities).toHaveLength(1);
    const entity = result.entities[0]!;
    expect(entity.timestamp).toEqual({ sec: 0, nsec: 0 });
    expect(entity.cubes[0]?.pose.position).toEqual({ x: 5, y: 0, z: 0 });
    expect(entity.cubes[0]?.pose.orientation).toEqual(eulerToQuaternion(0, 0, Math.PI / 2));
  });

  it("supports showAxes and show3dModels settings on minimal moving objects", () => {
    const converter = registerGroundTruthConverter();
    const { context, emitAlert } = mockContext();

    const msg: GroundTruth = {
      timestamp: { seconds: 1, nanos: 0 },
      moving_object: [
        {
          id: { value: 10 },
          type: MovingObject_Type.VEHICLE,
          base: {
            dimension: { length: 4, width: 2, height: 1.5 },
            position: { x: 1, y: 2 },
            orientation: { yaw: Math.PI / 2 },
          },
        },
      ],
    };

    const event = makeEvent<GroundTruth>({
      caching: true,
      showAxes: true,
      showBoundingBox: true,
      show3dModels: true,
      defaultModelPath: "/opt/models/",
      showPhysicalLanes: true,
      showLogicalLanes: false,
      showReferenceLines: false,
    });

    const result = converter(msg, event, undefined, context) as SceneUpdate;

    expect(emitAlert).not.toHaveBeenCalled();
    expect(result.entities).toHaveLength(1);
    const entity = result.entities[0]!;
    expect(entity.arrows).toHaveLength(3);
    expect(entity.models).toEqual([]);
  });

  it("tracks trajectory updates and deletions across frames for minimal moving objects", () => {
    const converter = registerGroundTruthConverter();
    const { context, emitAlert } = mockContext();
    const event = makeEvent<GroundTruth>();

    const frame1: GroundTruth = {
      timestamp: { seconds: 1, nanos: 0 },
      moving_object: [
        createMinimalMovingObject(1, MovingObject_Type.VEHICLE),
        createMinimalMovingObject(2, MovingObject_Type.PEDESTRIAN),
      ],
    };
    const frame2: GroundTruth = {
      timestamp: { seconds: 2, nanos: 0 },
      moving_object: [
        createMinimalMovingObject(1, MovingObject_Type.VEHICLE, {
          base: {
            dimension: { length: 4.5, width: 1.8, height: 1.5 },
            position: { x: 25, y: -2, z: 0.75 },
            orientation: { roll: 0, pitch: 0, yaw: Math.PI / 4 },
          },
        }),
      ],
    };

    const res1 = converter(frame1, event, undefined, context) as SceneUpdate;
    const res2 = converter(frame2, event, undefined, context) as SceneUpdate;

    expect(emitAlert).not.toHaveBeenCalled();
    expect(res1.entities).toHaveLength(2);
    expect(res2.entities).toHaveLength(1);
    expect(res2.entities[0]!.cubes[0]?.pose.position.x).toBe(25);
    expect(res2.deletions).toEqual([
      {
        id: "moving_object_2",
        timestamp: { sec: 2, nsec: 0 },
        type: SceneEntityDeletionType.MATCHING_ID,
      },
    ]);
  });

  it("converts a minimal SensorView wrapping minimal global_ground_truth", () => {
    const converter = registerSensorViewConverter();
    const { context, emitAlert } = mockContext();

    const msg: SensorView = {
      global_ground_truth: {
        timestamp: { seconds: 3, nanos: 0 },
        host_vehicle_id: { value: 1 },
        moving_object: [createMinimalMovingObject(1, MovingObject_Type.VEHICLE)],
      },
    };

    const result = converter(msg, makeEvent<SensorView>(), undefined, context) as SceneUpdate;

    expect(emitAlert).not.toHaveBeenCalled();
    expect(result.entities).toHaveLength(1);
    expect(result.entities[0]!.cubes[0]?.color).toEqual(HOST_OBJECT_COLOR);
  });

  it("builds global -> ego_vehicle_bb_center FrameTransform for a minimal host vehicle", () => {
    const { context, emitAlert } = mockContext();

    const msg: GroundTruth = {
      timestamp: { seconds: 4, nanos: 0 },
      host_vehicle_id: { value: 1 },
      moving_object: [
        {
          id: { value: 1 },
          type: MovingObject_Type.VEHICLE,
          base: {
            dimension: { length: 4.5, width: 1.8, height: 1.5 },
            position: { x: 12, y: 3 },
            orientation: { yaw: Math.PI / 2 },
          },
        },
      ],
    };

    const result = convertGroundTruthToFrameTransforms(msg, undefined, undefined, context);

    expect(result.transforms).toHaveLength(1);
    expect(result.transforms[0]).toEqual({
      timestamp: { sec: 4, nsec: 0 },
      parent_frame_id: "global",
      child_frame_id: "ego_vehicle_bb_center",
      translation: { x: 12, y: 3, z: 0 },
      rotation: eulerToQuaternion(0, 0, Math.PI / 2),
    });
    expect(emitAlert).toHaveBeenCalledWith(
      expect.objectContaining({ severity: "info" }),
      "groundtruth-frametransforms-missing-bbcenter-to-rear",
    );
  });

  it("rejects GroundTruth missing required timestamp with an error alert", () => {
    const converter = registerGroundTruthConverter();
    const { context, emitAlert } = mockContext();

    const result = converter({}, makeEvent(), undefined, context) as SceneUpdate;

    expect(result).toEqual({ deletions: [], entities: [] });
    expect(emitAlert).toHaveBeenCalledWith(
      expect.objectContaining({ severity: "error" }),
      "groundtruth-conversion-error",
    );
  });

  it("defaults omitted MovingObject type and id.value (proto default 0) safely", () => {
    const converter = registerGroundTruthConverter();
    const { context, emitAlert } = mockContext();
    const event = makeEvent<GroundTruth>();

    const frame1: GroundTruth = {
      timestamp: { seconds: 1, nanos: 0 },
      moving_object: [
        {
          id: {},
          base: {
            dimension: { length: 4, width: 2, height: 1.5 },
            position: { x: 5 },
            orientation: { yaw: 0 },
          },
        },
      ],
    };
    const frame2: GroundTruth = {
      timestamp: { seconds: 2, nanos: 0 },
      moving_object: [],
    };

    const res1 = converter(frame1, event, undefined, context) as SceneUpdate;
    const res2 = converter(frame2, event, undefined, context) as SceneUpdate;

    expect(emitAlert).not.toHaveBeenCalled();
    expect(res1.entities[0]!.id).toBe("moving_object_0");
    expect(res1.entities[0]!.cubes[0]?.color).toEqual(
      MOVING_OBJECT_COLOR[MovingObject_Type.UNKNOWN],
    );
    expect(res1.entities[0]!.metadata).toEqual([{ key: "moving_object_type", value: "UNKNOWN" }]);
    expect(res2.deletions).toEqual([
      {
        id: "moving_object_0",
        timestamp: { sec: 2, nsec: 0 },
        type: SceneEntityDeletionType.MATCHING_ID,
      },
    ]);
  });

  it("avoids NaN and undefined metadata on partial vehicle light_state, velocity, and 3D model primitives", () => {
    const converter = registerGroundTruthConverter();
    const { context, emitAlert } = mockContext();

    const minimalWithLights: MovingObject = {
      id: { value: 7 },
      type: MovingObject_Type.VEHICLE,
      base: {
        dimension: { length: 4, width: 2, height: 1.5 },
        position: { x: 5 },
        orientation: { yaw: Math.PI / 2 },
        velocity: { x: 10 },
      },
      vehicle_classification: {
        light_state: {
          brake_light_state: MovingObject_VehicleClassification_LightState_BrakeLightState.STRONG,
        },
      },
    };

    const result = converter(
      { timestamp: { seconds: 1, nanos: 0 }, moving_object: [minimalWithLights] },
      makeEvent(),
      undefined,
      context,
    ) as SceneUpdate;

    expect(emitAlert).not.toHaveBeenCalled();
    const entity = result.entities[0]!;
    // Main cube + 2 brake lights, all with finite coordinates and preserved yaw
    expect(entity.cubes).toHaveLength(3);
    for (const cube of entity.cubes) {
      expect(Number.isFinite(cube.pose.position.x)).toBe(true);
      expect(Number.isFinite(cube.pose.position.y)).toBe(true);
      expect(Number.isFinite(cube.pose.position.z)).toBe(true);
      expect(cube.pose.orientation).toEqual(eulerToQuaternion(0, 0, Math.PI / 2));
    }
    expect(entity.metadata).toEqual([
      { key: "moving_object_type", value: "VEHICLE" },
      { key: "velocity", value: "10, 0, 0" },
      { key: "light_state.brake_light_state", value: "STRONG" },
    ]);

    const model = createModelPrimitive(
      minimalWithLights as unknown as DeepRequired<MovingObject>,
      "/opt/models/car.glb",
    );
    expect(model.pose.position).toEqual({ x: 5, y: 0, z: -0.75 });
    expect(model.pose.orientation).toEqual(eulerToQuaternion(0, 0, Math.PI / 2));
  });
});
