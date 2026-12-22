import {
  buildTrafficLightEntity,
  buildTrafficLightModel,
  getModelCacheKey,
} from "@features/trafficlights";
import * as geometries from "@features/trafficlights/geometries";
import { buildTrafficLightMetadata } from "@features/trafficlights/metadata";
import {
  TrafficLight,
  TrafficLight_Classification_Color,
  TrafficLight_Classification_Icon,
  TrafficLight_Classification_Mode,
} from "@lichtblick/asam-osi-types";
import { DeepRequired } from "ts-essentials";

import { TRAFFIC_LIGHT_COLOR } from "@/config/constants";

const mockImage =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

jest.mock("@features/trafficlights/images", () => ({
  get 0() {
    return mockImage;
  },
  get 2() {
    return mockImage;
  },
}));

describe("OsiGroundTruthVisualizer: 3D Models", () => {
  it("builds a static traffic light model", () => {
    const mockTrafficLightStatic = {
      base: {
        dimension: {
          width: 1,
          height: 1,
          length: 1,
        },
        position: {
          x: 1,
          y: 1,
          z: 1,
        },
        orientation: {
          pitch: 0,
          yaw: 0,
          roll: 1,
        },
      },
      classification: {
        icon: 2,
        color: 2,
        mode: 2,
      },
    } as DeepRequired<TrafficLight>;
    const mockColor = TRAFFIC_LIGHT_COLOR[mockTrafficLightStatic.classification.color].code;
    const modelCacheKey = getModelCacheKey(mockTrafficLightStatic.classification, {
      sec: 0,
      nsec: 0,
    });

    expect(buildTrafficLightModel(mockTrafficLightStatic, mockColor, modelCacheKey)).toEqual(
      expect.objectContaining({
        data: expect.any(Uint8Array) as unknown,
      }),
    );
    // Ensure module-level glTF template was not mutated in place
    expect(geometries.default.plane.images[0]!.uri).toBe("");
    expect(geometries.default.plane.materials[0]!.pbrMetallicRoughness.baseColorFactor).toEqual([
      1, 1, 1, 1,
    ]);
  });

  it("falls back safely on unknown enum values and omitted classification", () => {
    const unknownLight = {
      id: { value: 9 },
      base: {
        dimension: { width: 0.3, height: 0.8, length: 0.3 },
        position: { x: 1, y: 2, z: 3 },
        orientation: { pitch: 0, yaw: 0, roll: 0 },
      },
      classification: {
        icon: 999 as TrafficLight_Classification_Icon,
        color: 999 as TrafficLight_Classification_Color,
        mode: 999 as TrafficLight_Classification_Mode,
      },
    } as unknown as DeepRequired<TrafficLight>;

    const entity = buildTrafficLightEntity(
      unknownLight,
      "traffic_light",
      "global",
      { sec: 1, nsec: 0 },
      undefined,
    );
    expect(entity.models).toHaveLength(1);
    expect(entity.models![0]!.data).toBeInstanceOf(Uint8Array);
    expect(getModelCacheKey(unknownLight.classification, { sec: 1, nsec: 0 })).toBe("0|0|0");
    expect(buildTrafficLightMetadata(unknownLight)).toEqual([
      { key: "color", value: "UNKNOWN" },
      { key: "icon", value: "UNKNOWN" },
      { key: "mode", value: "UNKNOWN" },
    ]);

    const omittedClassificationLight = {
      id: { value: 10 },
      base: {
        dimension: { width: 0.3, height: 0.8, length: 0.3 },
        position: { x: 0, y: 0, z: 0 },
        orientation: { pitch: 0, yaw: 0, roll: 0 },
      },
    } as unknown as DeepRequired<TrafficLight>;
    expect(
      buildTrafficLightEntity(
        omittedClassificationLight,
        "traffic_light",
        "global",
        { sec: 1, nsec: 0 },
        undefined,
      ).models,
    ).toHaveLength(1);
    expect(buildTrafficLightMetadata(omittedClassificationLight)).toEqual([
      { key: "color", value: "UNKNOWN" },
      { key: "icon", value: "UNKNOWN" },
      { key: "mode", value: "UNKNOWN" },
    ]);
  });
});
