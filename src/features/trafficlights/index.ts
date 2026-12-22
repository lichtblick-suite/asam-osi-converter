import { GroundTruthPanelSettings } from "@converters";
import { ArrowPrimitive, Color, KeyValuePair, ModelPrimitive } from "@foxglove/schemas";
import {
  TrafficLight,
  TrafficLight_Classification,
  TrafficLight_Classification_Color,
  TrafficLight_Classification_Icon,
  TrafficLight_Classification_Mode,
} from "@lichtblick/asam-osi-types";
import { Time } from "@lichtblick/suite";
import { convertDataURIToBinary } from "@utils/helper";
import { eulerToQuaternion, pointRotationByQuaternion } from "@utils/math";
import {
  buildObjectAxes,
  objectToCubePrimitive,
  objectToModelPrimitive,
} from "@utils/primitives/objects";
import { generateSceneEntityId, PartialSceneEntity } from "@utils/scene";
import { DeepRequired } from "ts-essentials";

import * as geometries from "./geometries";
import images from "./images";

import { TRAFFIC_LIGHT_COLOR, TRAFFIC_LIGHT_ICON_OFFSET } from "@/config/constants";

function computeFlashState(time: Time, period = 2n): "ON" | "OFF" {
  const sec = BigInt(time.sec);
  const nsec = BigInt(time.nsec);
  const t = sec + nsec / 1_000_000_000n;
  const phase = t % period;
  const onDuration = period / 2n;
  return phase < onDuration ? "ON" : "OFF";
}

const modelCacheMap = new Map<string | number, Uint8Array>();

function normalizeTrafficLightColor(
  rawColor: TrafficLight_Classification_Color | undefined,
): TrafficLight_Classification_Color {
  return rawColor != undefined &&
    (TRAFFIC_LIGHT_COLOR as Partial<typeof TRAFFIC_LIGHT_COLOR>)[rawColor] != undefined
    ? rawColor
    : TrafficLight_Classification_Color.UNKNOWN;
}

function normalizeTrafficLightIcon(
  rawIcon: TrafficLight_Classification_Icon | undefined,
): TrafficLight_Classification_Icon {
  return rawIcon != undefined && (images as Partial<typeof images>)[rawIcon] != undefined
    ? rawIcon
    : TrafficLight_Classification_Icon.UNKNOWN;
}

function normalizeTrafficLightMode(
  rawMode: TrafficLight_Classification_Mode | undefined,
): TrafficLight_Classification_Mode {
  return rawMode != undefined &&
    (TrafficLight_Classification_Mode[rawMode] as string | undefined) != undefined
    ? rawMode
    : TrafficLight_Classification_Mode.UNKNOWN;
}

function getAlpha(mode: TrafficLight_Classification_Mode, time: Time): number {
  switch (mode) {
    case TrafficLight_Classification_Mode.OFF:
      return 0.2;
    case TrafficLight_Classification_Mode.CONSTANT:
      return 1.0;
    case TrafficLight_Classification_Mode.FLASHING:
      return computeFlashState(time) === "ON" ? 1.0 : 0.2;
    case TrafficLight_Classification_Mode.UNKNOWN:
    case TrafficLight_Classification_Mode.OTHER:
    case TrafficLight_Classification_Mode.COUNTING:
    default:
      return 0.8;
  }
}

export function buildTrafficLightEntity(
  obj: DeepRequired<TrafficLight>,
  id_prefix: string,
  frame_id: string,
  time: Time,
  config: GroundTruthPanelSettings | undefined,
  metadata?: KeyValuePair[],
): PartialSceneEntity {
  const rawObj = obj as TrafficLight;
  const classification = rawObj.classification;
  const normalizedColor = normalizeTrafficLightColor(classification?.color);
  const normalizedMode = normalizeTrafficLightMode(classification?.mode);
  const trafficLightColor = { ...TRAFFIC_LIGHT_COLOR[normalizedColor].code };

  trafficLightColor.a = getAlpha(normalizedMode, time);
  const modelCacheKey = getModelCacheKey(classification, time);

  const posX = rawObj.base?.position?.x ?? 0;
  const posY = rawObj.base?.position?.y ?? 0;
  const posZ = rawObj.base?.position?.z ?? 0;
  const roll = rawObj.base?.orientation?.roll ?? 0;
  const pitch = rawObj.base?.orientation?.pitch ?? 0;
  const yaw = rawObj.base?.orientation?.yaw ?? 0;
  const width = rawObj.base?.dimension?.width ?? 0;
  const length = rawObj.base?.dimension?.length ?? 0;
  const height = rawObj.base?.dimension?.height ?? 0;

  const cube = objectToCubePrimitive(
    posX,
    posY,
    posZ,
    roll,
    pitch,
    yaw,
    width,
    length,
    height,
    trafficLightColor,
  );

  function buildAxes(): ArrowPrimitive[] {
    if (!(config?.showAxes ?? false)) {
      return [];
    }
    return buildObjectAxes(obj);
  }

  return {
    timestamp: time,
    frame_id,
    id: generateSceneEntityId(id_prefix, rawObj.id?.value ?? 0),
    lifetime: { sec: 0, nsec: 0 },
    frame_locked: true,
    arrows: buildAxes(),
    cubes: (config?.showBoundingBox ?? false) ? [cube] : [],
    models: [buildTrafficLightModel(obj, trafficLightColor, modelCacheKey)],
    metadata,
  };
}

export const buildTrafficLightModel = (
  item: DeepRequired<TrafficLight>,
  modelBaseColor: Color,
  modelCacheKey: string,
): ModelPrimitive => {
  const rawItem = item as TrafficLight;
  if (!modelCacheMap.has(modelCacheKey)) {
    modelCacheMap.set(
      modelCacheKey,
      buildGltfModel("plane", processTexture(rawItem.classification), modelBaseColor),
    );
  }

  const posX = rawItem.base?.position?.x ?? 0;
  const posY = rawItem.base?.position?.y ?? 0;
  const posZ = rawItem.base?.position?.z ?? 0;
  const roll = rawItem.base?.orientation?.roll ?? 0;
  const pitch = rawItem.base?.orientation?.pitch ?? 0;
  const yaw = rawItem.base?.orientation?.yaw ?? 0;
  const width = rawItem.base?.dimension?.width ?? 0;
  const length = rawItem.base?.dimension?.length ?? 0;
  const height = rawItem.base?.dimension?.height ?? 0;

  const localAxisOrientation = eulerToQuaternion(roll, pitch, yaw);
  const textureOffsetX = length / 2 + TRAFFIC_LIGHT_ICON_OFFSET;
  const frontNormal = pointRotationByQuaternion({ x: 1, y: 0, z: 0 }, localAxisOrientation);
  const frontCenter = {
    x: posX + frontNormal.x * textureOffsetX,
    y: posY + frontNormal.y * textureOffsetX,
    z: posZ + frontNormal.z * textureOffsetX,
  };

  return objectToModelPrimitive(
    frontCenter.x,
    frontCenter.y,
    frontCenter.z,
    roll,
    pitch,
    yaw,
    width,
    length,
    height,
    "",
    modelCacheMap.get(modelCacheKey),
  );
};

const buildGltfModel = (
  geometryType: keyof typeof geometries.default,
  imageData: string,
  color: Color,
): Uint8Array => {
  const template = geometries.default[geometryType];
  const [firstMaterial, ...restMaterials] = template.materials;
  const data = {
    ...template,
    images: [{ uri: imageData }],
    materials: [
      {
        ...firstMaterial!,
        pbrMetallicRoughness: {
          ...firstMaterial!.pbrMetallicRoughness,
          baseColorFactor: [color.r, color.g, color.b, color.a],
        },
      },
      ...restMaterials,
    ],
  };
  return convertDataURIToBinary(`data:model/gltf+json;base64,${btoa(JSON.stringify(data))}`);
};

const processTexture = (classification: TrafficLight_Classification | undefined): string => {
  return images[normalizeTrafficLightIcon(classification?.icon)];
};

export const getModelCacheKey = (
  classification: TrafficLight_Classification | undefined,
  time: Time,
): string => {
  const normalizedIcon = normalizeTrafficLightIcon(classification?.icon);
  const normalizedColor = normalizeTrafficLightColor(classification?.color);
  const normalizedMode = normalizeTrafficLightMode(classification?.mode);
  let outputKey = `${String(normalizedIcon)}|${String(normalizedColor)}|${String(normalizedMode)}`;
  if (normalizedMode === TrafficLight_Classification_Mode.FLASHING) {
    outputKey += `_${computeFlashState(time)}`;
  }
  return outputKey;
};
