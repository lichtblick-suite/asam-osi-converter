import { FrameTransform, FrameTransforms } from "@foxglove/schemas";
import { MountingPosition, SensorData, Timestamp } from "@lichtblick/asam-osi-types";
import { MessageConverterAlert, MessageConverterContext, VariableValue } from "@lichtblick/suite";
import { osiTimestampToTime } from "@utils/helper";
import { eulerToQuaternion } from "@utils/math";
import { DeepRequired } from "ts-essentials";

import {
  OSI_EGO_VEHICLE_REAR_AXLE_FRAME,
  OSI_SENSORDATA_VIRTUAL_MOUNTING_POSITION_FRAME,
} from "@/config/frameTransformNames";
import { convertGroundTruthToFrameTransforms } from "@/converters/groundTruth/frameTransformConverter";

export function convertSensorDataToFrameTransforms(
  message: SensorData,
  _event?: unknown,
  _globalVariables?: Readonly<Record<string, VariableValue>>,
  context?: MessageConverterContext,
): FrameTransforms {
  const emitAlert = context?.emitAlert;
  const transforms = { transforms: [] } as FrameTransforms;

  try {
    // Per ASAM OSI SensorData.sensor_view, a SensorData message may embed copies of its
    // input SensorView(s). Extract ego transforms (global -> bb_center -> rear_axle) from
    // the first embedded SensorView carrying global_ground_truth so virtual_mounting_position
    // has a complete parent chain even without a separate GroundTruth/SensorView topic.
    const sensorViewWithGroundTruth = message.sensor_view?.find(
      (sv) => sv.global_ground_truth != undefined,
    );
    if (sensorViewWithGroundTruth?.global_ground_truth != undefined) {
      const egoTransforms = convertGroundTruthToFrameTransforms(
        sensorViewWithGroundTruth.global_ground_truth,
        undefined,
        undefined,
        context,
        sensorViewWithGroundTruth.host_vehicle_id?.value,
      );
      transforms.transforms.push(...egoTransforms.transforms);
    }

    if (!message.mounting_position) {
      console.error(
        "Missing mounting position in SensorData message. Cannot build FrameTransforms.",
      );
      const alert: MessageConverterAlert = {
        severity: "warn",
        message: "SensorData is missing mounting_position",
        tip: "FrameTransforms requires mounting_position in SensorData.",
      };
      emitAlert?.(alert, "sensordata-frametransforms-missing-mounting-position");
      return transforms;
    }

    transforms.transforms.push(
      buildVirtualMountingPositionFrameTransform(
        message.timestamp as DeepRequired<Timestamp>,
        message.mounting_position,
      ),
    );
  } catch (error) {
    console.error(
      "Error during FrameTransform message conversion:\n%s\nSkipping message! (Input message not compatible?)",
      error,
    );
    const alert: MessageConverterAlert = {
      severity: "error",
      message: "SensorData FrameTransforms conversion failed",
      error: error instanceof Error ? error : new Error(String(error)),
      tip: "Check if input messages match the expected OSI SensorData schema.",
    };
    emitAlert?.(alert, "sensordata-frametransforms-conversion-error");
  }

  return transforms;
}

function buildVirtualMountingPositionFrameTransform(
  timestamp: DeepRequired<Timestamp>,
  mountingPosition: MountingPosition,
): FrameTransform {
  return {
    timestamp: osiTimestampToTime(timestamp),
    parent_frame_id: OSI_EGO_VEHICLE_REAR_AXLE_FRAME,
    child_frame_id: OSI_SENSORDATA_VIRTUAL_MOUNTING_POSITION_FRAME,
    translation: {
      x: mountingPosition.position?.x ?? 0,
      y: mountingPosition.position?.y ?? 0,
      z: mountingPosition.position?.z ?? 0,
    },
    rotation: eulerToQuaternion(
      mountingPosition.orientation?.roll ?? 0,
      mountingPosition.orientation?.pitch ?? 0,
      mountingPosition.orientation?.yaw ?? 0,
    ),
  };
}
