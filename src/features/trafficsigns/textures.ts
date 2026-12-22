import {
  TrafficSign_MainSign_Classification_Type as MAIN_TYPE,
  TrafficSign_MainSign_Classification,
  TrafficSign_SupplementarySign_Classification,
  TrafficSignValue,
} from "@lichtblick/asam-osi-types";

interface TrafficSignCustomization {
  getText: (
    classification:
      | TrafficSign_MainSign_Classification
      | TrafficSign_SupplementarySign_Classification,
  ) => string;
  getOptions: (
    classification?:
      | TrafficSign_MainSign_Classification
      | TrafficSign_SupplementarySign_Classification,
  ) => TrafficSignCustomizationOptions;
}

interface TrafficSignCustomizationOptions {
  font?: string;
  textAlign?: CanvasTextAlign;
  textBaseline?: CanvasTextBaseline;
  fillStyle?: string;
  x?: number;
  y?: number;
  x_offset?: number;
  y_offset?: number;
  maxW?: number;
}

export const drawTrafficSignText = (
  imageElement: HTMLImageElement | undefined,
  text: string,
  options: TrafficSignCustomizationOptions,
): string | undefined => {
  if (
    imageElement == undefined ||
    !imageElement.complete ||
    imageElement.naturalWidth === 0 ||
    imageElement.naturalHeight === 0
  ) {
    return undefined;
  }

  const canvas = document.createElement("canvas");
  canvas.width = imageElement.naturalWidth;
  canvas.height = imageElement.naturalHeight;

  const ctx = canvas.getContext("2d");
  if (ctx == undefined) {
    return undefined;
  }

  ctx.drawImage(imageElement, 0, 0);
  ctx.font = options.font ?? `bold ${String(canvas.width * 0.6)}px sans-serif`;
  ctx.textAlign = options.textAlign ?? "center";
  ctx.textBaseline = options.textBaseline ?? "middle";
  ctx.fillStyle = options.fillStyle ?? "black";

  const x = (options.x ?? canvas.width * 0.5) + (options.x_offset ?? 0);
  const y = (options.y ?? canvas.height * 0.5) + (options.y_offset ?? 0);
  const maxW = options.maxW ?? canvas.width * 0.6;

  ctx.fillText(text, x, y, maxW);

  return canvas.toDataURL();
};

const getValueAsText = (
  classification:
    | TrafficSign_MainSign_Classification
    | TrafficSign_SupplementarySign_Classification,
): string => {
  const rawValue = (classification as { value?: TrafficSignValue | TrafficSignValue[] }).value;
  const tsValue = Array.isArray(rawValue) ? rawValue[0] : rawValue;
  return String(tsValue?.value ?? "");
};

const textures = {
  main: new Map<number, TrafficSignCustomization>([
    [
      MAIN_TYPE.SPEED_LIMIT_BEGIN,
      {
        getText: getValueAsText,
        getOptions: () => ({ y_offset: 8 }),
      },
    ],
    [
      MAIN_TYPE.SPEED_LIMIT_END,
      {
        getText: getValueAsText,
        getOptions: () => ({ y_offset: 8 }),
      },
    ],
    [
      MAIN_TYPE.SPEED_LIMIT_ZONE_BEGIN,
      {
        getText: getValueAsText,
        getOptions: () => ({ font: "bold 74px sans-serif", y: 86, maxW: 74 }),
      },
    ],
    [
      MAIN_TYPE.SPEED_LIMIT_ZONE_END,
      {
        getText: getValueAsText,
        getOptions: () => ({ font: "bold 74px sans-serif", y: 86, maxW: 74 }),
      },
    ],
    [
      MAIN_TYPE.MINIMUM_SPEED_BEGIN,
      {
        getText: getValueAsText,
        getOptions: () => ({ fillStyle: "white", y_offset: 8 }),
      },
    ],
    [
      MAIN_TYPE.MINIMUM_SPEED_END,
      {
        getText: getValueAsText,
        getOptions: () => ({ fillStyle: "white", y_offset: 8 }),
      },
    ],
    [
      MAIN_TYPE.ADVISORY_SPEED_LIMIT_BEGIN,
      {
        getText: getValueAsText,
        getOptions: () => ({ fillStyle: "white" }),
      },
    ],
    [
      MAIN_TYPE.ADVISORY_SPEED_LIMIT_END,
      {
        getText: getValueAsText,
        getOptions: () => ({ fillStyle: "white" }),
      },
    ],
  ]),
  supplementary: new Map<number, TrafficSignCustomization>(),
};

export default textures;
