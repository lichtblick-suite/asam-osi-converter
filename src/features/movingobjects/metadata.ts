import { lightStateEnumStringMaps } from "@features/movingobjects/lightstates";
import { KeyValuePair } from "@foxglove/schemas";
import {
  MovingObject,
  MovingObject_Type,
  MovingObject_VehicleClassification_Type,
} from "@lichtblick/asam-osi-types";
import { DeepRequired } from "ts-essentials";

export function buildMovingObjectMetadata(
  moving_object: DeepRequired<MovingObject>,
): KeyValuePair[] {
  const rawObject = moving_object as MovingObject;
  const objectType = rawObject.type ?? MovingObject_Type.UNKNOWN;

  // mandatory metadata
  const metadata: KeyValuePair[] = [
    { key: "moving_object_type", value: MovingObject_Type[objectType] },
  ];

  // optional metadata content
  const velocity = rawObject.base?.velocity;
  if (velocity != undefined) {
    metadata.push({
      key: "velocity",
      value: `${String(velocity.x ?? 0)}, ${String(velocity.y ?? 0)}, ${String(velocity.z ?? 0)}`,
    });
  }

  const acceleration = rawObject.base?.acceleration;
  if (acceleration != undefined) {
    metadata.push({
      key: "acceleration",
      value: `${String(acceleration.x ?? 0)}, ${String(acceleration.y ?? 0)}, ${String(acceleration.z ?? 0)}`,
    });
  }

  const assignedLaneIds = rawObject.moving_object_classification?.assigned_lane_id;
  if (assignedLaneIds != undefined && assignedLaneIds.length > 0) {
    metadata.push({
      key: "assigned_lane_id",
      value: assignedLaneIds.map((id) => id.value).join(","),
    });
  }

  const vehicleType = rawObject.vehicle_classification?.type;
  if (objectType === MovingObject_Type.VEHICLE && vehicleType != undefined) {
    metadata.push({
      key: "type",
      value: MovingObject_VehicleClassification_Type[vehicleType],
    });
  }

  const lightState = rawObject.vehicle_classification?.light_state;
  if (objectType === MovingObject_Type.VEHICLE && lightState != undefined) {
    metadata.push(
      ...Object.entries(lightState).map(([key, value]: [string, number]) => {
        return {
          key: `light_state.${key}`,
          value:
            lightStateEnumStringMaps[key]?.[value] ??
            lightStateEnumStringMaps.generic_light_state[value]!,
        };
      }),
    );
  }
  return metadata;
}
