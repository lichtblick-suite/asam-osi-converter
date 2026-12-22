import { KeyValuePair } from "@foxglove/schemas";
import {
  StationaryObject,
  StationaryObject_Classification_Color,
  StationaryObject_Classification_Density,
  StationaryObject_Classification_Material,
  StationaryObject_Classification_Type,
} from "@lichtblick/asam-osi-types";
import { DeepRequired } from "ts-essentials";

import {
  STATIONARY_OBJECT_DENSITY,
  STATIONARY_OBJECT_MATERIAL,
  STATIONARY_OBJECT_COLOR,
  STATIONARY_OBJECT_TYPE,
} from "@/config/constants";

export function buildStationaryMetadata(obj: DeepRequired<StationaryObject>): KeyValuePair[] {
  const classification = (obj as StationaryObject).classification;
  const density =
    (classification?.density != undefined
      ? (STATIONARY_OBJECT_DENSITY as Partial<typeof STATIONARY_OBJECT_DENSITY>)[
          classification.density
        ]
      : undefined) ?? STATIONARY_OBJECT_DENSITY[StationaryObject_Classification_Density.UNKNOWN];
  const material =
    (classification?.material != undefined
      ? (STATIONARY_OBJECT_MATERIAL as Partial<typeof STATIONARY_OBJECT_MATERIAL>)[
          classification.material
        ]
      : undefined) ?? STATIONARY_OBJECT_MATERIAL[StationaryObject_Classification_Material.UNKNOWN];
  const colorEntry =
    (classification?.color != undefined
      ? (STATIONARY_OBJECT_COLOR as Partial<typeof STATIONARY_OBJECT_COLOR>)[classification.color]
      : undefined) ?? STATIONARY_OBJECT_COLOR[StationaryObject_Classification_Color.UNKNOWN];
  const type =
    (classification?.type != undefined
      ? (STATIONARY_OBJECT_TYPE as Partial<typeof STATIONARY_OBJECT_TYPE>)[classification.type]
      : undefined) ?? STATIONARY_OBJECT_TYPE[StationaryObject_Classification_Type.UNKNOWN];

  return [
    { key: "density", value: density },
    { key: "material", value: material },
    { key: "color", value: colorEntry.name },
    { key: "type", value: type },
  ];
}
