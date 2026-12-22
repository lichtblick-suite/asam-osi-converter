import { KeyValuePair } from "@foxglove/schemas";
import {
  TrafficSign,
  TrafficSign_MainSign_Classification_Type,
  TrafficSignValue_Unit,
} from "@lichtblick/asam-osi-types";
import { DeepRequired } from "ts-essentials";

export function buildTrafficSignMetadata(obj: DeepRequired<TrafficSign>): KeyValuePair[] {
  const metadata: KeyValuePair[] = [];
  const classification = (obj as TrafficSign).main_sign?.classification;

  if (classification?.type != undefined) {
    const typeName =
      (TrafficSign_MainSign_Classification_Type[classification.type] as string | undefined) ??
      TrafficSign_MainSign_Classification_Type[TrafficSign_MainSign_Classification_Type.UNKNOWN];
    metadata.push({
      key: "type",
      value: typeName,
    });
  }
  if (classification?.value != undefined) {
    const parts: string[] = [];
    if (classification.value.value != undefined) {
      parts.push(String(classification.value.value));
    }
    if (classification.value.value_unit != undefined) {
      const unitName = TrafficSignValue_Unit[classification.value.value_unit] as string | undefined;
      if (unitName != undefined) {
        parts.push(unitName);
      }
    }
    if (classification.value.text != undefined && classification.value.text.length > 0) {
      parts.push(classification.value.text);
    }
    if (parts.length > 0) {
      metadata.push({
        key: "value",
        value: parts.join(" "),
      });
    }
  }
  if (classification?.code != undefined && classification.code.length > 0) {
    metadata.push({
      key: "code",
      value: classification.code,
    });
  }

  return metadata;
}
