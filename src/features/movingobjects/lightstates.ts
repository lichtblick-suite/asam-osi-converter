import { CubePrimitive, Vector3, type Color } from "@foxglove/schemas";
import {
  MovingObject,
  MovingObject_VehicleClassification_LightState_IndicatorState,
  Dimension3d,
  MovingObject_VehicleClassification_LightState_BrakeLightState,
  MovingObject_VehicleClassification_LightState_GenericLightState,
} from "@lichtblick/asam-osi-types";
import { eulerToQuaternion, pointRotationByQuaternion } from "@utils/math";
import { objectToCubePrimitive } from "@utils/primitives/objects";
import { DeepRequired } from "ts-essentials";

import { BRAKE_LIGHT_COLOR } from "@/config/constants";

export interface IlightStateEnumStringMaps {
  generic_light_state: typeof MovingObject_VehicleClassification_LightState_GenericLightState;
  [key: string]: Record<number, string>;
}

export const lightStateEnumStringMaps: IlightStateEnumStringMaps = {
  indicator_state: MovingObject_VehicleClassification_LightState_IndicatorState,
  brake_light_state: MovingObject_VehicleClassification_LightState_BrakeLightState,
  generic_light_state: MovingObject_VehicleClassification_LightState_GenericLightState,
};

export enum BrakeLightSide {
  Left,
  Right,
}

export enum IndicatorLightSide {
  FrontLeft,
  FrontRight,
  RearLeft,
  RearRight,
}

const BRAKE_LIGHT_DIMENSIONS: Dimension3d = { width: 0.5, length: 0.25, height: 0.25 };
const BRAKE_LIGHT_POSITION_X_OFFSET = BRAKE_LIGHT_DIMENSIONS.length! / 2;
const BRAKE_LIGHT_POSITION_Y_OFFSET = BRAKE_LIGHT_DIMENSIONS.width! / 2;

const INDICATOR_ON_COLOR: Color = { r: 1.0, g: 0.8, b: 0.0, a: 0.7 };
const INDICATOR_OFF_COLOR: Color = { r: 0.5, g: 0.5, b: 0.0, a: 0.7 };
const INDICATOR_LIGHT_DIMENSIONS: Dimension3d = { width: 0.25, length: 0.25, height: 0.25 };
const INDICATOR_LIGHT_POSITION_X_OFFSET = INDICATOR_LIGHT_DIMENSIONS.length! / 2;
const INDICATOR_LIGHT_POSITION_Y_OFFSET = INDICATOR_LIGHT_DIMENSIONS.width! / 2;
const INDICATOR_LIGHT_POSITION_Z_OFFSET = BRAKE_LIGHT_DIMENSIONS.height!;

export const buildBrakeLight = (
  moving_obj: DeepRequired<MovingObject>,
  side: BrakeLightSide,
): CubePrimitive => {
  const base = (moving_obj as MovingObject).base;
  const posX = base?.position?.x ?? 0;
  const posY = base?.position?.y ?? 0;
  const posZ = base?.position?.z ?? 0;
  const roll = base?.orientation?.roll ?? 0;
  const pitch = base?.orientation?.pitch ?? 0;
  const yaw = base?.orientation?.yaw ?? 0;
  const dimLength = base?.dimension?.length ?? 0;
  const dimWidth = base?.dimension?.width ?? 0;

  const brakeLightColor =
    BRAKE_LIGHT_COLOR[moving_obj.vehicle_classification.light_state.brake_light_state];

  const directionMultiplier = side === BrakeLightSide.Left ? 1 : -1;
  const localAxisOffset: Vector3 = {
    x: -(dimLength / 2) + BRAKE_LIGHT_POSITION_X_OFFSET,
    y: directionMultiplier * (dimWidth / 2) - BRAKE_LIGHT_POSITION_Y_OFFSET * directionMultiplier,
    z: 0.0,
  };
  const baseOrientation = eulerToQuaternion(roll, pitch, yaw);
  const globalOffset = pointRotationByQuaternion(localAxisOffset, baseOrientation);

  return objectToCubePrimitive(
    posX + globalOffset.x,
    posY + globalOffset.y,
    posZ + globalOffset.z,
    roll,
    pitch,
    yaw,
    BRAKE_LIGHT_DIMENSIONS.width!,
    BRAKE_LIGHT_DIMENSIONS.length!,
    BRAKE_LIGHT_DIMENSIONS.height!,
    brakeLightColor,
  );
};

export const buildIndicatorLight = (
  moving_obj: DeepRequired<MovingObject>,
  side: IndicatorLightSide,
): CubePrimitive => {
  const base = (moving_obj as MovingObject).base;
  const posX = base?.position?.x ?? 0;
  const posY = base?.position?.y ?? 0;
  const posZ = base?.position?.z ?? 0;
  const roll = base?.orientation?.roll ?? 0;
  const pitch = base?.orientation?.pitch ?? 0;
  const yaw = base?.orientation?.yaw ?? 0;
  const dimLength = base?.dimension?.length ?? 0;
  const dimWidth = base?.dimension?.width ?? 0;

  let lightOn = false;
  switch (moving_obj.vehicle_classification.light_state.indicator_state) {
    case MovingObject_VehicleClassification_LightState_IndicatorState.LEFT:
      if (side === IndicatorLightSide.FrontLeft || side === IndicatorLightSide.RearLeft) {
        lightOn = true;
      } else {
        lightOn = false;
      }
      break;
    case MovingObject_VehicleClassification_LightState_IndicatorState.RIGHT:
      if (side === IndicatorLightSide.FrontRight || side === IndicatorLightSide.RearRight) {
        lightOn = true;
      } else {
        lightOn = false;
      }
      break;
    case MovingObject_VehicleClassification_LightState_IndicatorState.WARNING:
      lightOn = true;
      break;
    default:
      lightOn = false;
      break;
  }

  const localAxisOffset: Vector3 = {
    x:
      side === IndicatorLightSide.FrontLeft || side === IndicatorLightSide.FrontRight
        ? dimLength / 2 - INDICATOR_LIGHT_POSITION_X_OFFSET
        : -(dimLength / 2) + INDICATOR_LIGHT_POSITION_X_OFFSET,
    y:
      side === IndicatorLightSide.FrontLeft || side === IndicatorLightSide.RearLeft
        ? dimWidth / 2 - INDICATOR_LIGHT_POSITION_Y_OFFSET
        : -dimWidth / 2 + INDICATOR_LIGHT_POSITION_Y_OFFSET,
    z: INDICATOR_LIGHT_POSITION_Z_OFFSET,
  };
  const baseOrientation = eulerToQuaternion(roll, pitch, yaw);
  const globalOffset = pointRotationByQuaternion(localAxisOffset, baseOrientation);

  return objectToCubePrimitive(
    posX + globalOffset.x,
    posY + globalOffset.y,
    posZ + globalOffset.z,
    roll,
    pitch,
    yaw,
    INDICATOR_LIGHT_DIMENSIONS.width!,
    INDICATOR_LIGHT_DIMENSIONS.length!,
    INDICATOR_LIGHT_DIMENSIONS.height!,
    lightOn ? INDICATOR_ON_COLOR : INDICATOR_OFF_COLOR,
  );
};
