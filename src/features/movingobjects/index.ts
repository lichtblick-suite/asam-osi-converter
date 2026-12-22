import { GroundTruthPanelSettings } from "@converters";
import {
  BrakeLightSide,
  buildBrakeLight,
  buildIndicatorLight,
  IndicatorLightSide,
} from "@features/movingobjects/lightstates";
import { ArrowPrimitive, Color, CubePrimitive, ModelPrimitive } from "@foxglove/schemas";
import {
  MovingObject,
  MovingObject_VehicleClassification_LightState_BrakeLightState,
  MovingObject_VehicleClassification_LightState_IndicatorState,
} from "@lichtblick/asam-osi-types";
import { Time } from "@lichtblick/suite";
import { convertPathToFileUrl } from "@utils/helper";
import {
  buildObjectAxes,
  objectToCubePrimitive,
  objectToModelPrimitive,
} from "@utils/primitives/objects";
import { generateSceneEntityId, PartialSceneEntity } from "@utils/scene";
import { DeepRequired } from "ts-essentials";

import { buildMovingObjectMetadata } from "./metadata";

export function createModelPrimitive(
  movingObject: DeepRequired<MovingObject>,
  modelFullPath: string,
): ModelPrimitive {
  const base = (movingObject as MovingObject).base;
  const posX = base?.position?.x ?? 0;
  const posY = base?.position?.y ?? 0;
  const posZ = base?.position?.z ?? 0;
  const height = base?.dimension?.height ?? 0;
  const model_primitive = objectToModelPrimitive(
    posX,
    posY,
    posZ - height / 2,
    base?.orientation?.roll ?? 0,
    base?.orientation?.pitch ?? 0,
    base?.orientation?.yaw ?? 0,
    1,
    1,
    1,
    convertPathToFileUrl(modelFullPath),
  );
  return model_primitive;
}

export function buildMovingObjectEntity(
  osiObject: DeepRequired<MovingObject>,
  color: Color,
  id_prefix: string,
  frame_id: string,
  time: Time,
  config: GroundTruthPanelSettings | undefined,
): PartialSceneEntity {
  const rawObject = osiObject as MovingObject;
  const posX = rawObject.base?.position?.x ?? 0;
  const posY = rawObject.base?.position?.y ?? 0;
  const posZ = rawObject.base?.position?.z ?? 0;
  const roll = rawObject.base?.orientation?.roll ?? 0;
  const pitch = rawObject.base?.orientation?.pitch ?? 0;
  const yaw = rawObject.base?.orientation?.yaw ?? 0;
  const width = rawObject.base?.dimension?.width ?? 0;
  const length = rawObject.base?.dimension?.length ?? 0;
  const height = rawObject.base?.dimension?.height ?? 0;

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
    color,
  );

  function buildAxes(): ArrowPrimitive[] {
    if (!(config?.showAxes ?? false)) {
      return [];
    }
    return buildObjectAxes(osiObject);
  }

  function hasBrakeLightState(obj: MovingObject): obj is MovingObject {
    const state = obj.vehicle_classification?.light_state?.brake_light_state;

    return (
      state != undefined &&
      state !== MovingObject_VehicleClassification_LightState_BrakeLightState.UNKNOWN
    );
  }

  function hasIndicatorState(obj: MovingObject): obj is MovingObject {
    const indicator_state = obj.vehicle_classification?.light_state?.indicator_state;
    return (
      indicator_state != undefined &&
      indicator_state !== MovingObject_VehicleClassification_LightState_IndicatorState.UNKNOWN
    );
  }

  function buildVehicleLights() {
    const lights: CubePrimitive[] = [];

    if (hasBrakeLightState(osiObject)) {
      lights.push(buildBrakeLight(osiObject, BrakeLightSide.Left));
      lights.push(buildBrakeLight(osiObject, BrakeLightSide.Right));
    }
    if (hasIndicatorState(osiObject)) {
      lights.push(buildIndicatorLight(osiObject, IndicatorLightSide.FrontLeft));
      lights.push(buildIndicatorLight(osiObject, IndicatorLightSide.FrontRight));
      lights.push(buildIndicatorLight(osiObject, IndicatorLightSide.RearLeft));
      lights.push(buildIndicatorLight(osiObject, IndicatorLightSide.RearRight));
    }
    return lights;
  }

  function buildModelPrimitives(): ModelPrimitive[] {
    if (config?.show3dModels !== true) {
      return [];
    }
    const modelRef = rawObject.model_reference;
    if (modelRef == undefined || modelRef.length === 0) {
      return [];
    }
    const defaultModelPath = (config as Partial<GroundTruthPanelSettings>).defaultModelPath ?? "";
    const fileUrl = convertPathToFileUrl(defaultModelPath + modelRef);
    if (fileUrl.length === 0) {
      return [];
    }
    return [
      objectToModelPrimitive(posX, posY, posZ - height / 2, roll, pitch, yaw, 1, 1, 1, fileUrl),
    ];
  }

  // Build metadata
  const metadata = buildMovingObjectMetadata(osiObject);

  return {
    timestamp: time,
    frame_id,
    id: generateSceneEntityId(id_prefix, rawObject.id?.value ?? 0),
    lifetime: { sec: 0, nsec: 0 },
    frame_locked: true,
    cubes: config?.showBoundingBox === true ? [cube, ...buildVehicleLights()] : [],
    arrows: buildAxes(),
    metadata,
    models: buildModelPrimitives(),
  };
}
