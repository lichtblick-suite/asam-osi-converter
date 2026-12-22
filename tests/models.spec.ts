import { registerGroundTruthConverter } from "@converters";
import { SceneUpdate } from "@foxglove/schemas";
import {
  GroundTruth,
  MovingObject_Type,
  StationaryObject_Classification_Color,
} from "@lichtblick/asam-osi-types";
import { Immutable, MessageConverterContext, MessageEvent } from "@lichtblick/suite";
import { eulerToQuaternion } from "@utils/math";

import { MOVING_OBJECT_COLOR, STATIONARY_OBJECT_COLOR } from "@/config/constants";

jest.mock("@features/trafficsigns", () => ({
  preloadDynamicTextures: jest.fn(),
}));

jest.mock("@features/trafficlights", () => ({}));

function makeEvent({
  show3dModels,
}: {
  show3dModels: boolean;
}): Immutable<MessageEvent<GroundTruth>> {
  return {
    topic: "/osi3/ground_truth",
    receiveTime: { sec: 1, nsec: 0 },
    message: {},
    schemaName: "osi3.GroundTruth",
    sizeInBytes: 0,
    topicConfig: {
      caching: false,
      showAxes: false,
      showPhysicalLanes: false,
      showLogicalLanes: false,
      showReferenceLines: false,
      showBoundingBox: true,
      show3dModels,
      defaultModelPath: "/opt/models/vehicles/",
    },
  };
}

describe("3D model primitives for moving and stationary objects", () => {
  it("gives distinct ModelPrimitive poses when multiple moving objects share model_reference", () => {
    const converter = registerGroundTruthConverter();
    const emitAlert = jest.fn();
    const ctx: MessageConverterContext = { emitAlert };

    const msg: GroundTruth = {
      timestamp: { seconds: 1, nanos: 0 },
      moving_object: [
        {
          id: { value: 1 },
          type: MovingObject_Type.VEHICLE,
          model_reference: "MilkTruck.glTF",
          base: {
            dimension: { length: 4.5, width: 2.0, height: 1.5 },
            position: { x: 10, y: 0, z: 0.75 },
            orientation: { roll: 0, pitch: 0, yaw: 0 },
          },
        },
        {
          id: { value: 2 },
          type: MovingObject_Type.VEHICLE,
          model_reference: "MilkTruck.glTF",
          base: {
            dimension: { length: 4.5, width: 2.0, height: 2.0 },
            position: { x: 99, y: 50, z: 1.0 },
            orientation: { roll: 0, pitch: 0, yaw: Math.PI / 2 },
          },
        },
      ],
    };

    const result = converter(msg, makeEvent({ show3dModels: true }), undefined, ctx) as SceneUpdate;

    expect(emitAlert).not.toHaveBeenCalled();
    expect(result.entities).toHaveLength(2);

    const model1 = result.entities[0]!.models[0]!;
    const model2 = result.entities[1]!.models[0]!;
    expect(model1).not.toBe(model2);
    expect(model1.url).toBe("file:///opt/models/vehicles/MilkTruck.glTF");
    expect(model2.url).toBe("file:///opt/models/vehicles/MilkTruck.glTF");
    expect(model1.pose.position).toEqual({ x: 10, y: 0, z: 0 });
    expect(model1.pose.orientation).toEqual(eulerToQuaternion(0, 0, 0));
    expect(model2.pose.position).toEqual({ x: 99, y: 50, z: 0 });
    expect(model2.pose.orientation).toEqual(eulerToQuaternion(0, 0, Math.PI / 2));
  });

  it("builds distinct ModelPrimitives for stationary objects sharing model_reference", () => {
    const converter = registerGroundTruthConverter();
    const emitAlert = jest.fn();
    const ctx: MessageConverterContext = { emitAlert };

    const msg: GroundTruth = {
      timestamp: { seconds: 1, nanos: 0 },
      stationary_object: [
        {
          id: { value: 10 },
          model_reference: "tree.glb",
          base: {
            dimension: { length: 2, width: 2, height: 5 },
            position: { x: 5, y: 10, z: 2.5 },
            orientation: { roll: 0, pitch: 0, yaw: 0 },
          },
          classification: {
            color: StationaryObject_Classification_Color.GREEN,
            type: 0,
            material: 0,
            density: 0,
          },
        },
        {
          id: { value: 11 },
          model_reference: "tree.glb",
          base: {
            dimension: { length: 2, width: 2, height: 6 },
            position: { x: -20, y: 15, z: 3.0 },
            orientation: { roll: 0, pitch: 0, yaw: Math.PI },
          },
          classification: {
            color: StationaryObject_Classification_Color.GREEN,
            type: 0,
            material: 0,
            density: 0,
          },
        },
      ],
    };

    const result = converter(msg, makeEvent({ show3dModels: true }), undefined, ctx) as SceneUpdate;

    expect(emitAlert).not.toHaveBeenCalled();
    expect(result.entities).toHaveLength(2);
    const model1 = result.entities[0]!.models[0]!;
    const model2 = result.entities[1]!.models[0]!;
    expect(model1).not.toBe(model2);
    expect(model1.url).toBe("file:///opt/models/vehicles/tree.glb");
    expect(model1.pose.position).toEqual({ x: 5, y: 10, z: 0 });
    expect(model2.pose.position).toEqual({ x: -20, y: 15, z: 0 });
    expect(model2.pose.orientation).toEqual(eulerToQuaternion(0, 0, Math.PI));
  });

  it("omits models when show3dModels is false and falls back cleanly on unknown stationary color", () => {
    const converter = registerGroundTruthConverter();
    const emitAlert = jest.fn();
    const ctx: MessageConverterContext = { emitAlert };

    const msg: GroundTruth = {
      timestamp: { seconds: 1, nanos: 0 },
      stationary_object: [
        {
          id: { value: 20 },
          model_reference: "tree.glb",
          base: {
            dimension: { length: 2, width: 2, height: 4 },
            position: { x: 1, y: 2, z: 2 },
            orientation: { roll: 0, pitch: 0, yaw: 0 },
          },
          classification: {
            color: 999 as StationaryObject_Classification_Color,
          },
        },
      ],
    };

    const result = converter(
      msg,
      makeEvent({ show3dModels: false }),
      undefined,
      ctx,
    ) as SceneUpdate;

    expect(emitAlert).not.toHaveBeenCalled();
    expect(result.entities[0]!.models).toEqual([]);
    expect(result.entities[0]!.cubes[0]!.color).toEqual(
      STATIONARY_OBJECT_COLOR[StationaryObject_Classification_Color.UNKNOWN].code,
    );
  });

  it("handles omitted defaultModelPath and unknown MovingObject.type safely", () => {
    const converter = registerGroundTruthConverter();
    const emitAlert = jest.fn();
    const ctx: MessageConverterContext = { emitAlert };

    const msg: GroundTruth = {
      timestamp: { seconds: 1, nanos: 0 },
      moving_object: [
        {
          id: { value: 30 },
          type: 999 as MovingObject_Type,
          model_reference: "/opt/models/car.glb",
          base: {
            dimension: { length: 4.5, width: 2.0, height: 1.5 },
            position: { x: 1, y: 2, z: 0.75 },
            orientation: { roll: 0, pitch: 0, yaw: 0 },
          },
        },
      ],
    };

    const partialEvent = {
      topic: "/osi3/ground_truth",
      receiveTime: { sec: 1, nsec: 0 },
      message: {},
      schemaName: "osi3.GroundTruth",
      sizeInBytes: 0,
      topicConfig: { show3dModels: true, showBoundingBox: true },
    } as unknown as Immutable<MessageEvent<GroundTruth>>;

    const result = converter(msg, partialEvent, undefined, ctx) as SceneUpdate;

    expect(emitAlert).not.toHaveBeenCalled();
    expect(result.entities[0]!.models[0]!.url).toBe("file:///opt/models/car.glb");
    expect(result.entities[0]!.cubes[0]!.color).toEqual(
      MOVING_OBJECT_COLOR[MovingObject_Type.UNKNOWN],
    );
  });
});
