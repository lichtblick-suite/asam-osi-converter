import {
  buildTrafficSignEntity,
  buildTrafficSignModel,
  preloadDynamicTextures,
} from "@features/trafficsigns";
import { buildTrafficSignMetadata } from "@features/trafficsigns/metadata";
import {
  TrafficSign,
  TrafficSign_MainSign,
  TrafficSignValue_Unit,
} from "@lichtblick/asam-osi-types";
import { DeepRequired } from "ts-essentials";

const mockImage =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const mockSuppImage =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==";
const mockImagesMain = {
  0: mockImage,
  1: mockImage,
  2: mockImage,
  3: "",
};
const mockImagesSupp = {
  0: mockImage,
  2: mockSuppImage,
};
jest.mock("@features/trafficsigns/images", () => ({
  get main() {
    return mockImagesMain;
  },
  get supplementary() {
    return mockImagesSupp;
  },
}));

const mockMainTextureHandlerMap = new Map([
  [
    1,
    {
      getText: () => "",
      getOptions: () => ({}),
    },
  ],
]);
const mockSuppTextureHandlerMap = new Map();
const mockFnDrawTrafficSignText = jest.fn().mockReturnValue(mockImage);
jest.mock("@features/trafficsigns/textures", () => ({
  drawTrafficSignText: () => mockFnDrawTrafficSignText() as unknown,
  get main() {
    return mockMainTextureHandlerMap;
  },
  get supplementary() {
    return mockSuppTextureHandlerMap;
  },
}));

describe("OsiGroundTruthVisualizer: 3D Models", () => {
  beforeEach(() => {
    mockFnDrawTrafficSignText.mockClear();
  });

  it("preloads the textures included in the handlers map", () => {
    const result = preloadDynamicTextures();
    expect(result).toHaveLength(mockMainTextureHandlerMap.size + mockSuppTextureHandlerMap.size);
  });

  it("builds a static traffic sign model", () => {
    const mockMainSignStatic = {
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
        type: 0,
        value: 1,
      },
    } as unknown as DeepRequired<TrafficSign_MainSign>;

    expect(buildTrafficSignModel("main", mockMainSignStatic)).toEqual(
      expect.objectContaining({
        data: expect.any(Uint8Array) as unknown,
      }),
    );
    expect(mockFnDrawTrafficSignText).not.toHaveBeenCalled();
  });

  it("builds a dynamic traffic sign model", () => {
    const mockMainSignDynamic = {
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
        type: 1,
        value: {
          value: 10,
          unit: TrafficSignValue_Unit.KILOMETER_PER_HOUR,
          text: "",
        },
      },
    } as unknown as DeepRequired<TrafficSign_MainSign>;

    expect(buildTrafficSignModel("main", mockMainSignDynamic)).toEqual(
      expect.objectContaining({
        data: expect.any(Uint8Array) as unknown,
      }),
    );
    expect(mockFnDrawTrafficSignText).toHaveBeenCalledTimes(1);
  });

  it("renders supplementary signs using the supplementary image map instead of main", () => {
    const base = {
      dimension: { width: 0.6, height: 0.3, length: 0.1 },
      position: { x: 1, y: 1, z: 2 },
      orientation: { pitch: 0, yaw: 0, roll: 0 },
    };
    const sign = {
      id: { value: 42 },
      main_sign: { base, classification: { type: 2 } },
      supplementary_sign: [{ base, classification: { type: 2 } }],
    } as unknown as DeepRequired<TrafficSign>;

    const entity = buildTrafficSignEntity(sign, "traffic_sign", "global", { sec: 1, nsec: 0 });
    expect(entity.models).toHaveLength(2);
    const mainGltf = JSON.parse(
      Buffer.from(entity.models![0]!.data as Uint8Array).toString("utf8"),
    ) as { images: Array<{ uri: string }> };
    const suppGltf = JSON.parse(
      Buffer.from(entity.models![1]!.data as Uint8Array).toString("utf8"),
    ) as { images: Array<{ uri: string }> };

    expect(mainGltf.images[0]!.uri).toBe(mockImage);
    expect(suppGltf.images[0]!.uri).toBe(mockSuppImage);
  });

  it("does not permanently cache when dynamic text rendering returns undefined (image not decoded yet)", () => {
    mockFnDrawTrafficSignText.mockReturnValueOnce(undefined);
    const dynamicSign = {
      base: {
        dimension: { width: 1, height: 1, length: 1 },
        position: { x: 0, y: 0, z: 0 },
        orientation: { pitch: 0, yaw: 0, roll: 0 },
      },
      classification: {
        type: 1,
        value: { value: 80, value_unit: TrafficSignValue_Unit.KILOMETER_PER_HOUR, text: "" },
      },
    } as unknown as DeepRequired<TrafficSign_MainSign>;

    const first = buildTrafficSignModel("main", dynamicSign);
    const second = buildTrafficSignModel("main", dynamicSign);
    const third = buildTrafficSignModel("main", dynamicSign);

    expect(first.data).toBeInstanceOf(Uint8Array);
    expect(second.data).toBeInstanceOf(Uint8Array);
    expect(third.data).toBe(second.data);
    // Called once on first (unloaded -> not cached), once on second (loaded -> cached), skipped on third
    expect(mockFnDrawTrafficSignText).toHaveBeenCalledTimes(2);
  });

  it("falls back to unknown sign image when image entry is empty string and omits undefined metadata parts", () => {
    const emptyEntrySign = {
      base: {
        dimension: { width: 1, height: 1, length: 1 },
        position: { x: 0, y: 0, z: 0 },
        orientation: { pitch: 0, yaw: 0, roll: 0 },
      },
      classification: { type: 3 },
    } as unknown as DeepRequired<TrafficSign_MainSign>;

    const model = buildTrafficSignModel("main", emptyEntrySign);
    const gltf = JSON.parse(Buffer.from(model.data).toString("utf8")) as {
      images: Array<{ uri: string }>;
    };
    expect(gltf.images[0]!.uri).toBe(mockImage);

    const meta = buildTrafficSignMetadata({
      main_sign: {
        classification: {
          type: 2,
          value: { value: 50, value_unit: TrafficSignValue_Unit.KILOMETER_PER_HOUR },
        },
      },
    } as unknown as DeepRequired<TrafficSign>);
    expect(meta.find((m) => m.key === "value")?.value).toBe("50 KILOMETER_PER_HOUR");
  });

  it("handles omitted supplementary_sign, unknown sign enums, empty value metadata, and unloaded canvas images", () => {
    const signWithoutSupp = {
      id: { value: 55 },
      main_sign: {
        base: {
          dimension: { width: 0.6, height: 0.6, length: 0.1 },
          position: { x: 0, y: 0, z: 0 },
          orientation: { pitch: 0, yaw: 0, roll: 0 },
        },
        classification: { type: 2 },
      },
    } as unknown as DeepRequired<TrafficSign>;
    const entity = buildTrafficSignEntity(signWithoutSupp, "traffic_sign", "global", {
      sec: 1,
      nsec: 0,
    });
    expect(entity.models).toHaveLength(1);

    const unknownEnumMeta = buildTrafficSignMetadata({
      main_sign: {
        classification: {
          type: 999,
          value: { value: 50, value_unit: 999 },
        },
      },
    } as unknown as DeepRequired<TrafficSign>);
    expect(unknownEnumMeta).toEqual([
      { key: "type", value: "UNKNOWN" },
      { key: "value", value: "50" },
    ]);

    const emptyValueMeta = buildTrafficSignMetadata({
      main_sign: { classification: { value: {} } },
    } as unknown as DeepRequired<TrafficSign>);
    expect(emptyValueMeta).toEqual([]);

    const actualTextures = jest.requireActual<typeof import("@features/trafficsigns/textures")>(
      "@features/trafficsigns/textures",
    );
    expect(
      actualTextures.drawTrafficSignText(
        { complete: false, naturalWidth: 100, naturalHeight: 100 } as HTMLImageElement,
        "50",
        {},
      ),
    ).toBeUndefined();
  });
});
