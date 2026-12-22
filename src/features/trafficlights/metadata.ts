import { KeyValuePair } from "@foxglove/schemas";
import {
  TrafficLight,
  TrafficLight_Classification_Color,
  TrafficLight_Classification_Icon,
  TrafficLight_Classification_Mode,
} from "@lichtblick/asam-osi-types";
import { DeepRequired } from "ts-essentials";

export function buildTrafficLightMetadata(obj: DeepRequired<TrafficLight>): KeyValuePair[] {
  const classification = (obj as TrafficLight).classification;
  const colorName =
    (classification?.color != undefined
      ? (TrafficLight_Classification_Color[classification.color] as string | undefined)
      : undefined) ?? TrafficLight_Classification_Color[TrafficLight_Classification_Color.UNKNOWN];
  const iconName =
    (classification?.icon != undefined
      ? (TrafficLight_Classification_Icon[classification.icon] as string | undefined)
      : undefined) ?? TrafficLight_Classification_Icon[TrafficLight_Classification_Icon.UNKNOWN];
  const modeName =
    (classification?.mode != undefined
      ? (TrafficLight_Classification_Mode[classification.mode] as string | undefined)
      : undefined) ?? TrafficLight_Classification_Mode[TrafficLight_Classification_Mode.UNKNOWN];

  return [
    { key: "color", value: colorName },
    { key: "icon", value: iconName },
    { key: "mode", value: modeName },
  ];
}
