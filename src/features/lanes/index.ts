import { TriangleListPrimitive, Time } from "@foxglove/schemas";
import {
  LaneBoundary,
  LaneBoundary_Classification_Color,
  LaneBoundary_Classification_Type,
  Lane,
  Lane_Classification_Type,
} from "@lichtblick/asam-osi-types";
import {
  pointListToTriangleListPrimitive,
  laneToTriangleListPrimitive,
  MarkerPoint,
} from "@utils/primitives/lines";
import { PartialSceneEntity, generateSceneEntityId } from "@utils/scene";
import { DeepRequired } from "ts-essentials";

import { buildLaneBoundaryMetadata, buildLaneMetadata } from "./metadata";

import {
  LANE_CENTERLINE_COLOR,
  LANE_CENTERLINE_WIDTH,
  LANE_CENTERLINE_ARROWS,
  LANE_CENTERLINE_SHOW,
  LANE_VISUALIZATION_WIDTH,
  FREE_LANE_VISUALIZATION_WIDTH,
  FREE_LANE_VISUALIZATION_OPACITY,
  LANE_TYPE,
  LANE_COLOR_HIGHLIGHT,
  LANE_BOUNDARY_COLOR,
  LANE_BOUNDARY_OPACITY,
  LANE_BOUNDARY_MIN_RENDERING_WIDTH,
  LANE_BOUNDARY_ARROWS,
} from "@/config/constants";
import { PREFIX_LANE_BOUNDARY, PREFIX_LANE } from "@/config/entityPrefixes";

/**
 * Builds a PartialSceneEntity representing an OSI lane boundary.
 *
 * @param osiLaneBoundary - The OSI object, which can be either a MovingObject or a StationaryObject.
 * @param frame_id - The frame ID to be used for the entity.
 * @param time - The timestamp for the entity.
 * @returns A PartialSceneEntity representing the object.
 */
export function buildLaneBoundaryEntity(
  osiLaneBoundary: DeepRequired<LaneBoundary>,
  frame_id: string,
  time: Time,
): PartialSceneEntity {
  // Create LaneBoundaryPoint objects using only necessary fields for rendering
  const laneBoundaryPoints = osiLaneBoundary.boundary_line.map((point) => {
    return {
      position: { x: point.position.x, y: point.position.y, z: point.position.z },
      width: point.width === 0 ? LANE_BOUNDARY_MIN_RENDERING_WIDTH : point.width, // prevent zero-width lane boundaries from being invisible
      height: point.height,
      dash: point.dash,
    };
  });

  // Define color and opacity based on OSI classification
  const rawBoundaryColor = (osiLaneBoundary as LaneBoundary).classification?.color;
  const rawBoundaryType = (osiLaneBoundary as LaneBoundary).classification?.type;
  const rgb =
    (rawBoundaryColor != undefined
      ? (LANE_BOUNDARY_COLOR as Partial<typeof LANE_BOUNDARY_COLOR>)[rawBoundaryColor]
      : undefined) ?? LANE_BOUNDARY_COLOR[LaneBoundary_Classification_Color.UNKNOWN];
  const a =
    (rawBoundaryType != undefined
      ? (LANE_BOUNDARY_OPACITY as Partial<typeof LANE_BOUNDARY_OPACITY>)[rawBoundaryType]
      : undefined) ?? LANE_BOUNDARY_OPACITY[LaneBoundary_Classification_Type.UNKNOWN];
  const color = { r: rgb.r, g: rgb.g, b: rgb.b, a };

  // Set option for dashed lines
  const options = {
    dashed: osiLaneBoundary.classification.type === LaneBoundary_Classification_Type.DASHED_LINE,
    arrows: LANE_BOUNDARY_ARROWS,
    invertArrows: false,
  };

  return {
    timestamp: time,
    frame_id,
    id: generateSceneEntityId(PREFIX_LANE_BOUNDARY, osiLaneBoundary.id.value),
    lifetime: { sec: 0, nsec: 0 },
    frame_locked: true,
    triangles: [pointListToTriangleListPrimitive(laneBoundaryPoints, color, options)],
    metadata: buildLaneBoundaryMetadata(osiLaneBoundary),
  };
}

export function buildLaneEntity(
  osiLane: DeepRequired<Lane>,
  frame_id: string,
  time: Time,
  osiLeftLaneBoundaries: DeepRequired<LaneBoundary>[],
  osiRightLaneBoundaries: DeepRequired<LaneBoundary>[],
  osiFreeLaneBoundaries: DeepRequired<LaneBoundary>[] = [],
): PartialSceneEntity {
  const leftLaneBoundaries: MarkerPoint[][] = [];
  for (const lb of osiLeftLaneBoundaries) {
    const laneBoundaryPoints = lb.boundary_line.map((point) => {
      return {
        position: { x: point.position.x, y: point.position.y, z: point.position.z },
        width: point.width === 0 ? LANE_BOUNDARY_MIN_RENDERING_WIDTH : point.width, // prevent zero-width lane boundaries from being invisible
        height: point.height,
        dash: point.dash,
      };
    });
    leftLaneBoundaries.push(laneBoundaryPoints);
  }
  const rightLaneBoundaries: MarkerPoint[][] = [];
  for (const lb of osiRightLaneBoundaries) {
    const laneBoundaryPoints = lb.boundary_line.map((point) => {
      return {
        position: { x: point.position.x, y: point.position.y, z: point.position.z },
        width: point.width === 0 ? LANE_BOUNDARY_MIN_RENDERING_WIDTH : point.width, // prevent zero-width lane boundaries from being invisible
        height: point.height,
        dash: point.dash,
      };
    });
    rightLaneBoundaries.push(laneBoundaryPoints);
  }

  const freeLaneBoundaries: MarkerPoint[][] = osiFreeLaneBoundaries.map((lb) =>
    lb.boundary_line.map((point) => ({
      position: { x: point.position.x, y: point.position.y, z: point.position.z },
      width: point.width === 0 ? LANE_BOUNDARY_MIN_RENDERING_WIDTH : point.width,
      height: point.height,
      dash: point.dash,
    })),
  );

  let centerlineTrianglePrimitive: TriangleListPrimitive | undefined;
  const rawCenterline = (osiLane as Lane).classification?.centerline ?? [];
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (LANE_CENTERLINE_SHOW && rawCenterline.length >= 2) {
    const centerlinePoints = rawCenterline.map((point) => {
      return {
        position: { x: point.x ?? 0, y: point.y ?? 0, z: point.z ?? 0 },
        width: LANE_CENTERLINE_WIDTH,
        height: 0,
      };
    });
    centerlineTrianglePrimitive = pointListToTriangleListPrimitive(
      centerlinePoints,
      LANE_CENTERLINE_COLOR,
      {
        dashed: false,
        arrows: LANE_CENTERLINE_ARROWS,
        invertArrows: !osiLane.classification.centerline_is_driving_direction,
      },
    );
  }

  const rawLaneType = (osiLane as Lane).classification?.type;
  let color =
    (rawLaneType != undefined
      ? (LANE_TYPE as Partial<typeof LANE_TYPE>)[rawLaneType]
      : undefined) ?? LANE_TYPE[Lane_Classification_Type.UNKNOWN];
  if (osiLane.classification.is_host_vehicle_lane) {
    color = LANE_COLOR_HIGHLIGHT;
  }
  if (freeLaneBoundaries.length > 0) {
    color = { ...color, a: FREE_LANE_VISUALIZATION_OPACITY };
  }

  const triangles: TriangleListPrimitive[] = [
    laneToTriangleListPrimitive(
      leftLaneBoundaries,
      rightLaneBoundaries,
      color,
      LANE_VISUALIZATION_WIDTH,
      freeLaneBoundaries,
      FREE_LANE_VISUALIZATION_WIDTH,
    ),
  ];
  if (centerlineTrianglePrimitive != undefined) {
    triangles.push(centerlineTrianglePrimitive);
  }

  return {
    timestamp: time,
    frame_id,
    id: generateSceneEntityId(PREFIX_LANE, osiLane.id.value),
    lifetime: { sec: 0, nsec: 0 },
    frame_locked: true,
    triangles,
    metadata: buildLaneMetadata(osiLane),
  };
}
