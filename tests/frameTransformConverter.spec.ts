import {
  convertGroundTruthToFrameTransforms,
  convertSensorDataToFrameTransforms,
} from "@converters";
import { GroundTruth, SensorData } from "@lichtblick/asam-osi-types";
import { MessageConverterContext } from "@lichtblick/suite";

jest.mock("@features/trafficsigns", () => ({
  preloadDynamicTextures: jest.fn(),
}));

jest.mock("@features/trafficlights", () => ({}));

function mockContext(): { context: MessageConverterContext; emitAlert: jest.Mock } {
  const emitAlert = jest.fn();
  return { context: { emitAlert }, emitAlert };
}

const baseTimestamp = { seconds: 1, nanos: 0 };

function minimalGroundTruth(overrides?: Partial<GroundTruth>): GroundTruth {
  return {
    timestamp: baseTimestamp,
    host_vehicle_id: { value: 42 },
    moving_object: [
      {
        id: { value: 42 },
        base: {
          dimension: { width: 2, height: 1.5, length: 4 },
          position: { x: 10, y: 20, z: 0.5 },
          orientation: { yaw: 1.57, pitch: 0, roll: 0 },
        },
        vehicle_attributes: {
          bbcenter_to_rear: { x: -1.5, y: 0, z: 0 },
        },
      },
      {
        id: { value: 99 },
        base: {
          dimension: { width: 1.8, height: 1.4, length: 3.5 },
          position: { x: 50, y: 30, z: 0 },
          orientation: { yaw: 0, pitch: 0, roll: 0 },
        },
      },
    ],
    ...overrides,
  };
}

describe("frameTransformConverter — host vehicle resolution", () => {
  it("produces BB center + rear axle transforms when host vehicle has bbcenter_to_rear", () => {
    const result = convertGroundTruthToFrameTransforms(
      minimalGroundTruth(),
      undefined,
      undefined,
      undefined,
    );

    expect(result.transforms).toHaveLength(2);

    const bbCenter = result.transforms[0]!;
    expect(bbCenter.parent_frame_id).toBe("global");
    expect(bbCenter.child_frame_id).toBe("ego_vehicle_bb_center");
    expect(bbCenter.translation).toEqual({ x: 10, y: 20, z: 0.5 });

    const rearAxle = result.transforms[1]!;
    expect(rearAxle.parent_frame_id).toBe("ego_vehicle_bb_center");
    expect(rearAxle.child_frame_id).toBe("ego_vehicle_rear_axle");
    expect(rearAxle.translation).toEqual({ x: -1.5, y: 0, z: 0 });
  });

  it("returns empty transforms when host vehicle not in moving_object", () => {
    const msg = minimalGroundTruth({ host_vehicle_id: { value: 999 } });
    const { context, emitAlert } = mockContext();
    const result = convertGroundTruthToFrameTransforms(msg, undefined, undefined, context);

    expect(result.transforms).toHaveLength(0);
    expect(emitAlert).toHaveBeenCalledWith(
      expect.objectContaining({ severity: "warn" }),
      "groundtruth-frametransforms-host-vehicle-not-found",
    );
  });

  it("returns empty transforms when both GT and fallback IDs are missing", () => {
    const msg = minimalGroundTruth({ host_vehicle_id: undefined });
    const { context, emitAlert } = mockContext();
    const result = convertGroundTruthToFrameTransforms(msg, undefined, undefined, context);

    expect(result.transforms).toHaveLength(0);
    expect(emitAlert).toHaveBeenCalledWith(
      expect.objectContaining({ severity: "warn" }),
      "groundtruth-frametransforms-missing-host-vehicle-id",
    );
  });

  it("uses fallback ID when GT host_vehicle_id is missing", () => {
    const msg = minimalGroundTruth({ host_vehicle_id: undefined });
    const result = convertGroundTruthToFrameTransforms(msg, undefined, undefined, undefined, 42);

    expect(result.transforms).toHaveLength(2);
    expect(result.transforms[0]!.translation).toEqual({ x: 10, y: 20, z: 0.5 });
  });
});

describe("frameTransformConverter — rear axle handling", () => {
  it("produces only BB center transform when bbcenter_to_rear is missing", () => {
    const msg = minimalGroundTruth();
    // Remove bbcenter_to_rear from the host vehicle
    (msg.moving_object as Array<Record<string, unknown>>)[0]!.vehicle_attributes = {};

    const { context, emitAlert } = mockContext();
    const result = convertGroundTruthToFrameTransforms(msg, undefined, undefined, context);

    expect(result.transforms).toHaveLength(1);
    expect(result.transforms[0]!.child_frame_id).toBe("ego_vehicle_bb_center");
    expect(emitAlert).toHaveBeenCalledWith(
      expect.objectContaining({ severity: "info" }),
      "groundtruth-frametransforms-missing-bbcenter-to-rear",
    );
  });
});

describe("frameTransformConverter — host vehicle ID divergence", () => {
  it("emits warn when GT and fallback host_vehicle_id differ", () => {
    const msg = minimalGroundTruth({ host_vehicle_id: { value: 42 } });
    const { context, emitAlert } = mockContext();

    convertGroundTruthToFrameTransforms(msg, undefined, undefined, context, 99);

    expect(emitAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: "warn",
        message: expect.stringContaining("differs from SensorView"),
      }),
      "groundtruth-frametransforms-host-vehicle-id-divergence",
    );
  });

  it("uses GT host_vehicle_id when both are present but differ", () => {
    // GT says host is 42 (at position 10,20,0.5), SensorView says 99 (at 50,30,0)
    const msg = minimalGroundTruth({ host_vehicle_id: { value: 42 } });
    const result = convertGroundTruthToFrameTransforms(msg, undefined, undefined, undefined, 99);

    // Should use GT's value (42), producing transforms for vehicle at (10,20,0.5)
    expect(result.transforms).toHaveLength(2);
    expect(result.transforms[0]!.translation).toEqual({ x: 10, y: 20, z: 0.5 });
  });

  it("does not emit divergence alert when both IDs agree", () => {
    const msg = minimalGroundTruth({ host_vehicle_id: { value: 42 } });
    const { context, emitAlert } = mockContext();

    convertGroundTruthToFrameTransforms(msg, undefined, undefined, context, 42);

    const divergenceCall = emitAlert.mock.calls.find(
      (call: unknown[]) => call[1] === "groundtruth-frametransforms-host-vehicle-id-divergence",
    );
    expect(divergenceCall).toBeUndefined();
  });

  it("does not emit divergence alert when only GT ID is present (no fallback)", () => {
    const msg = minimalGroundTruth({ host_vehicle_id: { value: 42 } });
    const { context, emitAlert } = mockContext();

    convertGroundTruthToFrameTransforms(msg, undefined, undefined, context);

    const divergenceCall = emitAlert.mock.calls.find(
      (call: unknown[]) => call[1] === "groundtruth-frametransforms-host-vehicle-id-divergence",
    );
    expect(divergenceCall).toBeUndefined();
  });

  it("does not emit divergence alert when only fallback is present (GT missing)", () => {
    const msg = minimalGroundTruth({ host_vehicle_id: undefined });
    const { context, emitAlert } = mockContext();

    convertGroundTruthToFrameTransforms(msg, undefined, undefined, context, 42);

    const divergenceCall = emitAlert.mock.calls.find(
      (call: unknown[]) => call[1] === "groundtruth-frametransforms-host-vehicle-id-divergence",
    );
    expect(divergenceCall).toBeUndefined();
    // Should emit fallback warning instead
    expect(emitAlert).toHaveBeenCalledWith(
      expect.objectContaining({ severity: "warn" }),
      "groundtruth-frametransforms-host-vehicle-fallback-used",
    );
  });
});

describe("frameTransformConverter — SensorData ego + mounting chain", () => {
  const mountingPosition = {
    position: { x: 2.0, y: 0.1, z: 1.2 },
    orientation: { roll: 0, pitch: 0, yaw: 0 },
  };

  it("produces full 3-transform chain when sensor_view[0].global_ground_truth is present", () => {
    const msg: SensorData = {
      timestamp: { seconds: 1, nanos: 500_000_000 },
      mounting_position: mountingPosition,
      sensor_view: [
        {
          host_vehicle_id: { value: 42 },
          global_ground_truth: minimalGroundTruth(),
        },
      ],
    };
    const { context, emitAlert } = mockContext();

    const result = convertSensorDataToFrameTransforms(msg, undefined, undefined, context);

    expect(emitAlert).not.toHaveBeenCalled();
    expect(result.transforms).toHaveLength(3);

    expect(result.transforms[0]).toMatchObject({
      timestamp: { sec: 1, nsec: 0 },
      parent_frame_id: "global",
      child_frame_id: "ego_vehicle_bb_center",
      translation: { x: 10, y: 20, z: 0.5 },
    });
    expect(result.transforms[1]).toMatchObject({
      timestamp: { sec: 1, nsec: 0 },
      parent_frame_id: "ego_vehicle_bb_center",
      child_frame_id: "ego_vehicle_rear_axle",
      translation: { x: -1.5, y: 0, z: 0 },
    });
    expect(result.transforms[2]).toMatchObject({
      timestamp: { sec: 1, nsec: 500_000_000 },
      parent_frame_id: "ego_vehicle_rear_axle",
      child_frame_id: "virtual_mounting_position",
      translation: { x: 2.0, y: 0.1, z: 1.2 },
    });
  });

  it("falls back to SensorView.host_vehicle_id when embedded GroundTruth omits host_vehicle_id", () => {
    const msg: SensorData = {
      timestamp: baseTimestamp,
      mounting_position: mountingPosition,
      sensor_view: [
        {
          host_vehicle_id: { value: 42 },
          global_ground_truth: minimalGroundTruth({ host_vehicle_id: undefined }),
        },
      ],
    };
    const { context, emitAlert } = mockContext();

    const result = convertSensorDataToFrameTransforms(msg, undefined, undefined, context);

    expect(result.transforms).toHaveLength(3);
    expect(emitAlert).toHaveBeenCalledWith(
      expect.objectContaining({ severity: "warn" }),
      "groundtruth-frametransforms-host-vehicle-fallback-used",
    );
  });

  it("uses the first sensor_view entry that carries global_ground_truth", () => {
    const msg: SensorData = {
      timestamp: baseTimestamp,
      mounting_position: mountingPosition,
      sensor_view: [
        { host_vehicle_id: { value: 99 } },
        {
          host_vehicle_id: { value: 42 },
          global_ground_truth: minimalGroundTruth(),
        },
      ],
    };

    const result = convertSensorDataToFrameTransforms(msg);

    expect(result.transforms).toHaveLength(3);
    expect(result.transforms[0]!.translation).toEqual({ x: 10, y: 20, z: 0.5 });
  });

  it("emits only virtual_mounting_position without alerts when sensor_view is absent", () => {
    const msg: SensorData = {
      timestamp: baseTimestamp,
      mounting_position: mountingPosition,
    };
    const { context, emitAlert } = mockContext();

    const result = convertSensorDataToFrameTransforms(msg, undefined, undefined, context);

    expect(emitAlert).not.toHaveBeenCalled();
    expect(result.transforms).toHaveLength(1);
    expect(result.transforms[0]).toMatchObject({
      parent_frame_id: "ego_vehicle_rear_axle",
      child_frame_id: "virtual_mounting_position",
    });
  });

  it("still emits ego transforms and warns when mounting_position is missing", () => {
    const msg: SensorData = {
      timestamp: baseTimestamp,
      sensor_view: [
        {
          host_vehicle_id: { value: 42 },
          global_ground_truth: minimalGroundTruth(),
        },
      ],
    };
    const { context, emitAlert } = mockContext();

    const result = convertSensorDataToFrameTransforms(msg, undefined, undefined, context);

    expect(result.transforms).toHaveLength(2);
    expect(result.transforms[0]!.child_frame_id).toBe("ego_vehicle_bb_center");
    expect(result.transforms[1]!.child_frame_id).toBe("ego_vehicle_rear_axle");
    expect(emitAlert).toHaveBeenCalledWith(
      expect.objectContaining({ severity: "warn" }),
      "sensordata-frametransforms-missing-mounting-position",
    );
  });

  it("defaults omitted position/orientation components on mounting_position to zero", () => {
    const msg: SensorData = {
      timestamp: baseTimestamp,
      mounting_position: {},
    };

    const result = convertSensorDataToFrameTransforms(msg);

    expect(result.transforms).toHaveLength(1);
    expect(result.transforms[0]).toMatchObject({
      translation: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0, w: 1 },
    });
  });

  it("defaults omitted y/z components on bbcenter_to_rear to zero", () => {
    const msg = minimalGroundTruth({
      moving_object: [
        {
          id: { value: 42 },
          base: {
            dimension: { width: 2, height: 1.5, length: 4 },
            position: { x: 10 },
            orientation: { yaw: 0 },
          },
          vehicle_attributes: {
            bbcenter_to_rear: { x: -1.5 },
          },
        },
      ],
    });

    const result = convertGroundTruthToFrameTransforms(msg);

    expect(result.transforms).toHaveLength(2);
    expect(result.transforms[1]!.translation).toEqual({ x: -1.5, y: 0, z: 0 });
  });

  it("emits conversion error when SensorData or embedded GroundTruth is missing timestamp", () => {
    const { context: ctx1, emitAlert: alert1 } = mockContext();
    const res1 = convertSensorDataToFrameTransforms(
      { mounting_position: { position: { x: 1 } } },
      undefined,
      undefined,
      ctx1,
    );
    expect(res1.transforms).toHaveLength(0);
    expect(alert1).toHaveBeenCalledWith(
      expect.objectContaining({ severity: "error" }),
      "sensordata-frametransforms-conversion-error",
    );

    const { context: ctx2, emitAlert: alert2 } = mockContext();
    const res2 = convertSensorDataToFrameTransforms(
      {
        timestamp: { seconds: 10, nanos: 0 },
        mounting_position: { position: { x: 2, y: 0, z: 1.2 } },
        sensor_view: [
          {
            host_vehicle_id: { value: 42 },
            global_ground_truth: minimalGroundTruth({ timestamp: undefined }),
          },
        ],
      },
      undefined,
      undefined,
      ctx2,
    );
    // Ego transforms with missing GT timestamp are rejected rather than emitted at t=0
    expect(res2.transforms).toHaveLength(1);
    expect(res2.transforms[0]!.child_frame_id).toBe("virtual_mounting_position");
    expect(alert2).toHaveBeenCalledWith(
      expect.objectContaining({ severity: "error" }),
      "groundtruth-frametransforms-conversion-error",
    );
  });
});
