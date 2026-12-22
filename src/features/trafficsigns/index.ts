import { ModelPrimitive } from "@foxglove/schemas";
import {
  TrafficSign,
  TrafficSign_MainSign,
  TrafficSign_MainSign_Classification,
  TrafficSign_SupplementarySign,
  TrafficSign_SupplementarySign_Classification,
  TrafficSignValue,
} from "@lichtblick/asam-osi-types";
import { Time } from "@lichtblick/suite";
import { convertDataURIToBinary } from "@utils/helper";
import { objectToModelPrimitive } from "@utils/primitives/objects";
import { generateSceneEntityId, PartialSceneEntity } from "@utils/scene";
import { DeepRequired } from "ts-essentials";

import * as geometries from "./geometries";
import images from "./images";
import { buildTrafficSignMetadata } from "./metadata";
import textureHandlerMap, { drawTrafficSignText } from "./textures";

type TrafficSignCategory = keyof typeof images;

const modelSignCacheMap = {
  main: new Map<string | number, Uint8Array>(),
  supplementary: new Map<string | number, Uint8Array>(),
};

const textureBaseCacheMap = {
  main: new Map<number, HTMLImageElement>(),
  supplementary: new Map<number, HTMLImageElement>(),
};

export function buildTrafficSignEntity(
  obj: DeepRequired<TrafficSign>,
  id_prefix: string,
  frame_id: string,
  time: Time,
): PartialSceneEntity {
  const rawObj = obj as TrafficSign;
  const models = [];

  if (rawObj.main_sign != undefined) {
    models.push(
      buildTrafficSignModel("main", rawObj.main_sign as DeepRequired<TrafficSign_MainSign>),
    );
  }

  for (const item of rawObj.supplementary_sign ?? []) {
    models.push(
      buildTrafficSignModel("supplementary", item as DeepRequired<TrafficSign_SupplementarySign>),
    );
  }

  const metadata = buildTrafficSignMetadata(obj);

  return {
    timestamp: time,
    frame_id,
    id: generateSceneEntityId(id_prefix, rawObj.id?.value ?? 0),
    lifetime: { sec: 0, nsec: 0 },
    frame_locked: true,
    models,
    metadata,
  };
}

export const buildTrafficSignModel = (
  category: TrafficSignCategory,
  item: DeepRequired<TrafficSign_MainSign> | DeepRequired<TrafficSign_SupplementarySign>,
): ModelPrimitive => {
  const rawItem = item as TrafficSign_MainSign | TrafficSign_SupplementarySign;
  const classification = rawItem.classification;
  const typeKey = classification?.type ?? 0;
  let mapKey: string | number;

  if (textureHandlerMap[category].has(typeKey)) {
    mapKey = getTextureMapKey(classification);
  } else {
    const rawImage = (images[category] as Record<number, string | undefined>)[typeKey];
    mapKey = rawImage != undefined && rawImage.length > 0 ? typeKey : 0;
  }

  let modelData = modelSignCacheMap[category].get(mapKey);
  if (modelData == undefined) {
    const { image, cacheable } = processTexture(category, classification);
    modelData = buildGltfModel("plane", image);
    if (cacheable) {
      modelSignCacheMap[category].set(mapKey, modelData);
    }
  }

  return objectToModelPrimitive(
    rawItem.base?.position?.x ?? 0,
    rawItem.base?.position?.y ?? 0,
    rawItem.base?.position?.z ?? 0,
    rawItem.base?.orientation?.roll ?? 0,
    rawItem.base?.orientation?.pitch ?? 0,
    rawItem.base?.orientation?.yaw ?? 0,
    rawItem.base?.dimension?.width ?? 0,
    rawItem.base?.dimension?.length ?? 0,
    rawItem.base?.dimension?.height ?? 0,
    "",
    modelData,
  );
};

const buildGltfModel = (
  geometryType: keyof typeof geometries.default,
  imageData: string,
): Uint8Array => {
  const template = geometries.default[geometryType];
  const data = {
    ...template,
    images: [{ uri: imageData }],
  };
  return convertDataURIToBinary(`data:model/gltf+json;base64,${btoa(JSON.stringify(data))}`);
};

const processTexture = (
  category: DeepRequired<TrafficSignCategory>,
  classification:
    | TrafficSign_MainSign_Classification
    | TrafficSign_SupplementarySign_Classification
    | undefined,
): { image: string; cacheable: boolean } => {
  const typeKey = classification?.type ?? 0;
  const rawImage = (images[category] as Record<number, string | undefined>)[typeKey];
  const baseImage = rawImage != undefined && rawImage.length > 0 ? rawImage : images[category][0];

  if (classification != undefined && textureHandlerMap[category].has(typeKey)) {
    const customization = textureHandlerMap[category].get(typeKey)!;
    const rendered = drawTrafficSignText(
      textureBaseCacheMap[category].get(typeKey),
      customization.getText(classification),
      customization.getOptions(classification),
    );
    if (rendered != undefined && rendered.length > 0) {
      return { image: rendered, cacheable: true };
    }
    return { image: baseImage, cacheable: false };
  }

  return { image: baseImage, cacheable: true };
};

const preloadDynamicTexturesByCategory = (category: TrafficSignCategory): HTMLImageElement[] => {
  const result = [];
  for (const [textureKey] of textureHandlerMap[category].entries()) {
    if (!textureBaseCacheMap[category].has(textureKey)) {
      const img = getImage((images[category] as Record<number, string>)[textureKey]!);
      textureBaseCacheMap[category].set(textureKey, img);
      result.push(img);
    }
  }
  return result;
};

export const preloadDynamicTextures = (): HTMLImageElement[] => {
  return [
    ...preloadDynamicTexturesByCategory("main"),
    ...preloadDynamicTexturesByCategory("supplementary"),
  ];
};

const getTextureMapKey = (
  classification:
    | TrafficSign_MainSign_Classification
    | TrafficSign_SupplementarySign_Classification
    | undefined,
): string => {
  const rawValue = (classification as { value?: TrafficSignValue | TrafficSignValue[] } | undefined)
    ?.value;
  const valuePart = Array.isArray(rawValue)
    ? rawValue.map((entry) => String(entry.value ?? "")).join(",")
    : String(rawValue?.value ?? "");
  return `${String(classification?.type ?? 0)}|${valuePart}`;
};

const getImage = (file: string): HTMLImageElement => {
  const img = new Image();
  img.src = file;
  return img;
};
