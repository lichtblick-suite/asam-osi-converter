import { Color } from "@foxglove/schemas";
import {
  LaneBoundary_BoundaryPoint_Dash,
  LaneBoundary_Classification_Type,
} from "@lichtblick/asam-osi-types";

import { LANE_BOUNDARY_OPACITY } from "@/config/constants";
import {
  MarkerPoint,
  laneToTriangleListPrimitive,
  pointListToTriangleListPrimitive,
} from "@/utils/primitives/lines";

describe("pointListToTriangleListPrimitive", () => {
  const color: Color = { r: 1, g: 1, b: 1, a: 1 };
  const options = { dashed: false, arrows: false, invertArrows: false };

  it.each([0, 0.01])("keeps the marker width on a riser with horizontal run %s", (run) => {
    const points = [
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 0, z: 0 },
      { x: 1 + run, y: 0, z: 1 },
      { x: 2 + run, y: 0, z: 1 },
    ].map((position) => ({ position, width: 0.2, height: 0 }));
    const marker = pointListToTriangleListPrimitive(points, color, options);

    expect(marker.points).toContainEqual({ ...points[2]!.position, y: -0.1 });
    expect(marker.points).toContainEqual({ ...points[2]!.position, y: 0.1 });
  });

  it("renders a standalone vertical marker at its specified width", () => {
    const points = [0, 1].map((z) => ({ position: { x: 0, y: 0, z }, width: 0.2, height: 0 }));
    const marker = pointListToTriangleListPrimitive(points, color, options);

    for (const z of [0, 1]) {
      const edge = marker.points.filter((point) => point.z === z);
      expect(edge).toHaveLength(3);
      const width = Math.max(
        ...edge.map((point) => Math.hypot(point.x - edge[0]!.x, point.y - edge[0]!.y)),
      );
      expect(width).toBeCloseTo(0.2);
    }
  });

  it("does not emit NaN vertices when consecutive points are identical", () => {
    const pointsWithDuplicate: MarkerPoint[] = [
      { position: { x: 0, y: 0, z: 0 }, width: 0.2, height: 0 },
      { position: { x: 0, y: 0, z: 0 }, width: 0.2, height: 0 },
      { position: { x: 1, y: 0, z: 0 }, width: 0.2, height: 0 },
    ];

    const primitive = pointListToTriangleListPrimitive(pointsWithDuplicate, color, options);

    expect(primitive.points).not.toHaveLength(0);
    for (const point of primitive.points) {
      expect(Number.isFinite(point.x)).toBe(true);
      expect(Number.isFinite(point.y)).toBe(true);
      expect(Number.isFinite(point.z)).toBe(true);
    }
  });

  it("does not advance implicit dash alternation on zero-length segments", () => {
    const pointsWithDuplicate: MarkerPoint[] = [
      {
        position: { x: 0, y: 0, z: 0 },
        width: 0.2,
        height: 0,
        dash: LaneBoundary_BoundaryPoint_Dash.UNKNOWN,
      },
      {
        position: { x: 0, y: 0, z: 0 },
        width: 0.2,
        height: 0,
        dash: LaneBoundary_BoundaryPoint_Dash.UNKNOWN,
      },
      {
        position: { x: 1, y: 0, z: 0 },
        width: 0.2,
        height: 0,
        dash: LaneBoundary_BoundaryPoint_Dash.UNKNOWN,
      },
      {
        position: { x: 2, y: 0, z: 0 },
        width: 0.2,
        height: 0,
        dash: LaneBoundary_BoundaryPoint_Dash.UNKNOWN,
      },
    ];

    const primitive = pointListToTriangleListPrimitive(pointsWithDuplicate, color, {
      dashed: true,
      arrows: false,
      invertArrows: false,
    });

    // First rendered section remains a dash because zero-length sections do not advance fallback phase.
    expect(primitive.colors[0]?.a).toBe(color.a);
  });

  it("applies explicit dash enums even when the segment is zero-length", () => {
    const pointsWithDuplicateAndExplicitDash: MarkerPoint[] = [
      {
        position: { x: 0, y: 0, z: 0 },
        width: 0.2,
        height: 0,
        dash: LaneBoundary_BoundaryPoint_Dash.GAP,
      },
      {
        position: { x: 0, y: 0, z: 0 },
        width: 0.2,
        height: 0,
        dash: LaneBoundary_BoundaryPoint_Dash.UNKNOWN,
      },
      {
        position: { x: 1, y: 0, z: 0 },
        width: 0.2,
        height: 0,
        dash: LaneBoundary_BoundaryPoint_Dash.UNKNOWN,
      },
    ];

    const primitive = pointListToTriangleListPrimitive(pointsWithDuplicateAndExplicitDash, color, {
      dashed: true,
      arrows: false,
      invertArrows: false,
    });

    // GAP on the zero-length segment is still consumed and controls the first rendered segment.
    expect(primitive.colors[0]?.a).toBe(
      LANE_BOUNDARY_OPACITY[LaneBoundary_Classification_Type.NO_LINE],
    );
  });

  it("keeps extruded mesh continuity across a zero-length segment", () => {
    const pointsWithDuplicate: MarkerPoint[] = [
      { position: { x: 0, y: 0, z: 0 }, width: 0.2, height: 0.3 },
      { position: { x: 0, y: 0, z: 0 }, width: 0.2, height: 0.3 },
      { position: { x: 1, y: 0, z: 0 }, width: 0.2, height: 0.3 },
      { position: { x: 2, y: 0, z: 0 }, width: 0.2, height: 0.3 },
    ];
    const pointsWithoutDuplicate: MarkerPoint[] = [
      { position: { x: 0, y: 0, z: 0 }, width: 0.2, height: 0.3 },
      { position: { x: 1, y: 0, z: 0 }, width: 0.2, height: 0.3 },
      { position: { x: 2, y: 0, z: 0 }, width: 0.2, height: 0.3 },
    ];

    const withDuplicate = pointListToTriangleListPrimitive(pointsWithDuplicate, color, options);
    const withoutDuplicate = pointListToTriangleListPrimitive(
      pointsWithoutDuplicate,
      color,
      options,
    );

    expect(withDuplicate.points).toHaveLength(withoutDuplicate.points.length);
    expect(withDuplicate.colors).toHaveLength(withoutDuplicate.colors.length);

    for (let i = 0; i < withDuplicate.points.length; i++) {
      const pWith = withDuplicate.points[i]!;
      const pWithout = withoutDuplicate.points[i]!;
      expect(pWith.x).toBeCloseTo(pWithout.x, 10);
      expect(pWith.y).toBeCloseTo(pWithout.y, 10);
      expect(pWith.z).toBeCloseTo(pWithout.z, 10);
    }
  });
});

describe("laneToTriangleListPrimitive", () => {
  const color: Color = { r: 0.5, g: 0.5, b: 0.5, a: 0.8 };
  const laneWidth = 3;

  const mkPoint = (x: number, y: number, z = 0): MarkerPoint => ({
    position: { x, y, z },
    width: 0.2,
    height: 0,
  });

  function coverageAt(
    result: ReturnType<typeof laneToTriangleListPrimitive>,
    sample: { x: number; y: number },
  ): number {
    const cross = (p: typeof sample, q: typeof sample, r: typeof sample) =>
      (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    let coverage = 0;
    for (let i = 0; i < result.points.length; i += 3) {
      const a = result.points[i]!;
      const b = result.points[i + 1]!;
      const c = result.points[i + 2]!;
      const edges = [cross(a, b, sample), cross(b, c, sample), cross(c, a, sample)];
      if (edges.every((e) => e > 1e-9) || edges.every((e) => e < -1e-9)) {
        coverage++;
      }
    }
    return coverage;
  }

  it.each([0, 1, 2, 3])(
    "closes a repeated-endpoint loop without double glow at rotation %s",
    (rotation) => {
      const rotate = (x: number, y: number) =>
        [
          { x, y },
          { x: -y, y: x },
          { x: -x, y: -y },
          { x: y, y: -x },
        ][rotation]!;
      const positions = [
        { x: 0.6, y: 16.5 },
        { x: 0.6, y: 18.4 },
      ];
      for (let i = 1; i <= 24; i++) {
        const angle = (Math.PI * i) / 24;
        positions.push({ x: 0.6 * Math.cos(angle), y: 18.4 + 0.6 * Math.sin(angle) });
      }
      positions.push({ x: -0.6, y: 14.6 });
      for (let i = 1; i <= 24; i++) {
        const angle = Math.PI + (Math.PI * i) / 24;
        positions.push({ x: 0.6 * Math.cos(angle), y: 14.6 + 0.6 * Math.sin(angle) });
      }
      positions.push(positions[0]!);
      const boundary = positions.map((point): MarkerPoint => {
        const p = rotate(point.x, point.y);
        return {
          position: { x: Math.round(p.x * 1e9) / 1e9, y: Math.round(p.y * 1e9) / 1e9, z: 0 },
          width: 0.12,
          height: 0,
        };
      });
      const original = JSON.stringify(boundary);
      const result = laneToTriangleListPrimitive([], [], color, 0.5, [boundary]);

      expect(coverageAt(result, rotate(0.79, 16.23))).toBe(1);
      expect(coverageAt(result, rotate(0.79, 16.77))).toBe(1);
      expect(coverageAt(result, rotate(0.6, 16.51))).toBe(0);
      expect(JSON.stringify(boundary)).toBe(original);
    },
  );

  it("fades on both sides of free boundaries without connecting separate boundaries", () => {
    const free = [
      [mkPoint(0, 0), mkPoint(1, 0)],
      [mkPoint(20, 0), mkPoint(21, 0)],
    ];
    const result = laneToTriangleListPrimitive([], [], color, laneWidth, free);

    expect(result.points.length).toBeGreaterThan(0);
    expect(result.colors).toHaveLength(result.points.length);
    expect(Math.max(...result.points.map((p) => p.y))).toBeCloseTo(laneWidth + 0.1);
    expect(Math.min(...result.points.map((p) => p.y))).toBeCloseTo(-laneWidth - 0.1);
    for (let i = 0; i < result.points.length; i += 3) {
      const triangle = result.points.slice(i, i + 3);
      const xs = triangle.map((p) => p.x);
      expect(xs.every((x) => x < 5) || xs.every((x) => x > 15)).toBe(true);
      expect(result.colors.slice(i, i + 3).every((c) => c.a >= 0 && c.a <= color.a)).toBe(true);
    }
    expect(result.colors.some((c) => c.a === color.a)).toBe(true);
    expect(result.colors.some((c) => c.a === 0)).toBe(true);
  });

  it("renders the same free boundary area when its direction is reversed", () => {
    const boundary = [mkPoint(0, 0), mkPoint(1, 0)];
    const forward = laneToTriangleListPrimitive([], [], color, laneWidth, [boundary]);
    const reverse = laneToTriangleListPrimitive([], [], color, laneWidth, [
      [...boundary].reverse(),
    ]);
    const pointKey = (p: { x: number; y: number; z: number }) =>
      [p.x, p.y, p.z].map((v) => Math.round(v * 1e8)).join(",");
    expect(new Set(forward.points.map(pointKey))).toEqual(new Set(reverse.points.map(pointKey)));
  });

  it("preserves the closing segment of a free boundary loop", () => {
    const loop = [mkPoint(0, 0), mkPoint(1, 0), mkPoint(1, 1), mkPoint(0, 0)];
    const result = laneToTriangleListPrimitive([], [], color, laneWidth, [loop]);
    expect(result.points.length).toBeGreaterThan(0);
    expect(result.points.every((p) => [p.x, p.y, p.z].every(Number.isFinite))).toBe(true);
  });

  it.each([false, true])(
    "keeps the band clear at every closed square corner, reversed %s",
    (reverse) => {
      const corners = [mkPoint(0, 0), mkPoint(10, 0), mkPoint(10, 10), mkPoint(0, 10)];
      if (reverse) {
        corners.reverse();
      }
      for (let start = 0; start < corners.length; start++) {
        const distinct = [...corners.slice(start), ...corners.slice(0, start)];
        const boundary = [...distinct, distinct[0]!];
        const result = laneToTriangleListPrimitive([], [], color, 0.5, [boundary]);
        const marker = pointListToTriangleListPrimitive(boundary, color, {
          dashed: false,
          arrows: false,
          invertArrows: false,
        });

        const closingCorner = distinct[0]!.position;
        for (let x = -0.4; x < 0.4; x += 0.053) {
          for (let y = -0.4; y < 0.4; y += 0.047) {
            const sample = { x: closingCorner.x + x, y: closingCorner.y + y };
            const glowCoverage = coverageAt(result, sample);
            expect(glowCoverage).toBeLessThanOrEqual(coverageAt(marker, sample) > 0 ? 0 : 1);
          }
        }
        expect(coverageAt(result, { x: 0.23, y: 0.27 })).toBe(1);
        expect(coverageAt(result, { x: -0.23, y: -0.27 })).toBe(1);
      }
    },
  );

  it("keeps free boundary endpoints separate when only their XY coordinates match", () => {
    const boundary = [
      mkPoint(0, 0, 0),
      mkPoint(10, 0, 1),
      mkPoint(10, 10, 2),
      mkPoint(0, 10, 3),
      mkPoint(0, 0, 4),
    ];
    const result = laneToTriangleListPrimitive([], [], color, 0.5, [boundary]);

    expect(result.points.length).toBeGreaterThan(0);
    expect(
      result.points.some((point) => point.z < 0 && point.x < -0.2 && Math.abs(point.y) < 0.2),
    ).toBe(true);
    expect(
      result.points.some((point) => point.z > 4 && point.y < -0.2 && Math.abs(point.x) < 0.2),
    ).toBe(true);
  });

  it("keeps glow continuous across an almost collinear boundary join", () => {
    const boundary = [
      mkPoint(9.805854854442453, 3.674732896512462),
      mkPoint(9.355772933201884, 3.7545537040352306),
      mkPoint(8.905691011961316, 3.834374511557999),
    ];
    const result = laneToTriangleListPrimitive([], [], color, 0.35, [boundary]);

    expect(coverageAt(result, { x: 9.380957926895482, y: 3.922739941885917 })).toBe(1);
  });

  it("keeps the inner outline sharp and rounds the outer glow", () => {
    const result = laneToTriangleListPrimitive([], [], color, 0.5, [
      [mkPoint(0, 0), mkPoint(10, 0)],
    ]);
    expect(Math.min(...result.points.map((p) => p.x))).toBeCloseTo(-0.5);
    expect(Math.max(...result.points.map((p) => p.x))).toBeCloseTo(10.5);
    expect(result.points).not.toContainEqual({ x: -0.5, y: -0.6, z: 0 });
    expect(result.points).not.toContainEqual({ x: 10.5, y: 0.6, z: 0 });
    const rounded = result.points.filter((p, i) => result.colors[i]?.a === 0 && p.x < 0);
    expect(rounded.length).toBeGreaterThan(2);
    for (const point of rounded) {
      const cornerY = point.y < 0 ? -0.1 : 0.1;
      expect(Math.hypot(point.x, point.y - cornerY)).toBeCloseTo(0.5);
    }
    expect(result.colors.some((c) => c.a === color.a)).toBe(true);
    expect(result.colors.some((c) => c.a === 0)).toBe(true);
  });

  it("keeps the glow level on both sides of a vertical elevation step", () => {
    const boundary = [mkPoint(0, 0), mkPoint(10, 0), mkPoint(10, 0, 1), mkPoint(20, 0, 1)];
    const glow = laneToTriangleListPrimitive([], [], color, 0.35, [boundary]);

    expect(glow.points.some((point) => point.x === 0 && point.z === 0)).toBe(true);
    expect(glow.points.some((point) => point.x === 20 && point.z === 1)).toBe(true);
    const sides = new Set<number>();
    for (let i = 0; i < glow.points.length; i += 3) {
      const triangle = glow.points.slice(i, i + 3);
      const level = triangle.every((point) => point.z === triangle[0]!.z);
      if (level) {
        continue;
      }
      expect(triangle.every((point) => point.x === 10)).toBe(true);
      sides.add(Math.sign(triangle[0]!.y));
    }
    expect(sides).toEqual(new Set([-1, 1]));
  });

  it.each([0, 0.001, 1])("fades along a 3D boundary with horizontal run %s", (run) => {
    const glow = laneToTriangleListPrimitive([], [], color, 0.35, [
      [mkPoint(0, 0), mkPoint(run, 0, 1)],
    ]);
    const length = Math.hypot(run, 1);
    expect(Math.max(...glow.points.map((point) => point.z))).toBeCloseTo(1 + 0.35 / length);
    expect(Math.min(...glow.points.map((point) => point.z))).toBeCloseTo(-0.35 / length);
    expect(Math.max(...glow.points.map((point) => point.y))).toBeCloseTo(0.45);
  });

  it("matches the rendered boundary outline at bends and changes in width and elevation", () => {
    const boundary = [mkPoint(0, 0), mkPoint(10, 0, 1), { ...mkPoint(10, 10, 2), width: 0.4 }];
    const marker = pointListToTriangleListPrimitive(boundary, color, {
      dashed: false,
      arrows: false,
      invertArrows: false,
    });
    const glow = laneToTriangleListPrimitive([], [], color, 0.5, [boundary]);
    const inner = glow.points.filter((_, i) => glow.colors[i]?.a === color.a);
    const distance = (a: (typeof inner)[number], b: (typeof inner)[number]) =>
      Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    for (const point of inner) {
      expect(Math.min(...marker.points.map((p) => distance(p, point)))).toBeLessThan(1e-6);
    }
    for (const point of marker.points) {
      expect(Math.min(...inner.map((p) => distance(p, point)))).toBeLessThan(1e-6);
    }
  });

  it.each([false, true])(
    "matches the lane_boundary_2001 teardrop outline, reversed %s",
    (reverse) => {
      const side = Array.from({ length: 21 }, (_, i) => {
        const t = i / 20;
        return { x: 1.5 * t - 0.9 * t * t, y: 14 + 4 * t + 0.4 * t * t };
      });
      const positions = [
        ...side,
        ...Array.from({ length: 24 }, (_, i) => {
          const angle = (Math.PI * (i + 1)) / 24;
          return { x: 0.6 * Math.cos(angle), y: 18.4 + 0.6 * Math.sin(angle) };
        }),
        ...side
          .slice(0, -1)
          .reverse()
          .map(({ x, y }) => ({ x: -x, y })),
      ];
      const boundary = positions.map(({ x, y }) => ({ ...mkPoint(x, y), width: 0.12 }));
      if (reverse) {
        boundary.reverse();
      }
      const marker = pointListToTriangleListPrimitive(boundary, color, {
        dashed: false,
        arrows: false,
        invertArrows: false,
      });
      const glow = laneToTriangleListPrimitive([], [], color, 0.5, [boundary]);
      const outline = glow.points.filter((_, i) => glow.colors[i]?.a === color.a);
      expect(Math.min(...marker.points.map((p) => p.y))).toBeCloseTo(13.979579952947702, 9);
      expect(Math.min(...outline.map((p) => p.y))).toBeCloseTo(
        Math.min(...marker.points.map((p) => p.y)),
        9,
      );
      for (let x = -0.18; x < 0.18; x += 0.013) {
        for (let y = 13.9; y < 14.15; y += 0.017) {
          const sample = { x, y };
          expect(coverageAt(glow, sample)).toBe(coverageAt(marker, sample) > 0 ? 0 : 1);
        }
      }
    },
  );

  it("fills the outside of a bend", () => {
    const result = laneToTriangleListPrimitive([], [], color, laneWidth, [
      [mkPoint(0, 0), mkPoint(10, 0), mkPoint(10, 10)],
    ]);
    expect(result.points.some((p) => p.x > 10.5 && p.y < -0.5)).toBe(true);
    expect(result.points.every((p) => [p.x, p.y, p.z].every(Number.isFinite))).toBe(true);
  });

  it.each([1, -1])("does not overlap triangles inside a bend with turn %s", (side) => {
    const result = laneToTriangleListPrimitive([], [], color, 0.75, [
      [mkPoint(0, 0), mkPoint(10, 0), mkPoint(10, side * 10)],
    ]);
    const sample = { x: 9.6, y: side * 0.23 };
    expect(coverageAt(result, sample)).toBe(1);
    for (let x = 9.17; x < 10.85; x += 0.13) {
      for (let y = -0.81; y < 0.85; y += 0.13) {
        expect(coverageAt(result, { x, y: side * y })).toBeLessThanOrEqual(1);
      }
    }
  });

  it("leaves the boundary line clear along segments, bends, and straight ends", () => {
    const result = laneToTriangleListPrimitive([], [], color, 0.5, [
      [mkPoint(0, 0), mkPoint(10, 0), mkPoint(10, 10)],
    ]);
    for (const sample of [
      { x: 5.17, y: 0.03 },
      { x: 9.96, y: 0.04 },
      { x: 10.03, y: 5.17 },
      { x: 0.03, y: 0.02 },
      { x: 9.98, y: 9.97 },
    ]) {
      expect(coverageAt(result, sample)).toBe(0);
    }
    expect(coverageAt(result, { x: 5.17, y: 0.23 })).toBe(1);
    expect(coverageAt(result, { x: -0.23, y: 0.13 })).toBe(1);
  });

  it("starts the free boundary glow at the width of the first visible segment", () => {
    const start = { ...mkPoint(0, 0), width: 0.4 };
    const end = { ...mkPoint(10, 0), width: 0.4 };
    const boundary = [{ ...start, width: 0.2 }, start, end];
    expect(laneToTriangleListPrimitive([], [], color, laneWidth, [boundary])).toEqual(
      laneToTriangleListPrimitive([], [], color, laneWidth, [[start, end]]),
    );
  });

  it("ignores repeated free boundary points", () => {
    const points = [mkPoint(0, 0), mkPoint(0, 0), mkPoint(10, 0), mkPoint(10, 0)];
    expect(laneToTriangleListPrimitive([], [], color, laneWidth, [points])).toEqual(
      laneToTriangleListPrimitive([], [], color, laneWidth, [[mkPoint(0, 0), mkPoint(10, 0)]]),
    );
    expect(
      laneToTriangleListPrimitive([], [], color, laneWidth, [[mkPoint(0, 0), mkPoint(0, 0)]]),
    ).toMatchObject({ points: [], colors: [] });
  });

  it.each([1, -1])("keeps both sides shaded through a right-angle turn (%s)", (sign) => {
    const side = (x: number, y: number) => ({ ...mkPoint(x, sign * y), width: 0.12 });
    const inside = [side(12, 0), side(14, 0), side(14, 2)];
    const outside = [side(12, -2), side(16, -2), side(16, 2)];
    const left = sign === 1 ? inside : outside;
    const right = sign === 1 ? outside : inside;
    const glow = laneToTriangleListPrimitive([left], [right], color, 0.75);

    for (const [x, y] of [
      [13.91, -0.53],
      [14.61, 0.15],
      [15.43, -1.51],
      [15.39, 0.32],
    ] as const) {
      expect(coverageAt(glow, { x, y: sign * y })).toBe(1);
    }
    for (const [x, y] of [
      [13.91, -0.02],
      [14.01, 1.5],
      [15.73, -1.98],
      [15, -1],
    ] as const) {
      expect(coverageAt(glow, { x, y: sign * y })).toBe(0);
    }
  });

  it("generates 6 vertices per quad for a single boundary on each side", () => {
    // 3-point boundary → 2 quads → 12 vertices per side, 24 total
    const left: MarkerPoint[][] = [[mkPoint(0, 5), mkPoint(1, 5), mkPoint(2, 5)]];
    const right: MarkerPoint[][] = [[mkPoint(0, -5), mkPoint(1, -5), mkPoint(2, -5)]];

    const result = laneToTriangleListPrimitive(left, right, color, laneWidth);

    expect(result.points).toHaveLength(24);
    expect(result.colors).toHaveLength(24);
  });

  it("processes multiple boundaries per side independently without jump edges", () => {
    // Two separate left boundaries far apart — should never produce cross-boundary triangles
    const boundaryA: MarkerPoint[] = [mkPoint(0, 10), mkPoint(1, 10)];
    const boundaryB: MarkerPoint[] = [mkPoint(0, -10), mkPoint(1, -10)];
    const left: MarkerPoint[][] = [boundaryA, boundaryB];

    const result = laneToTriangleListPrimitive(left, [], color, laneWidth);

    // Each 2-point boundary → 1 quad → 6 vertices; two boundaries → 12 total
    expect(result.points).toHaveLength(12);

    // Vertices from the first quad (boundary A, y≈10) must not appear in the second quad (boundary B, y≈-10)
    const firstQuadY = result.points.slice(0, 6).map((p) => p.y);
    const secondQuadY = result.points.slice(6, 12).map((p) => p.y);

    for (const y of firstQuadY) {
      expect(y).toBeGreaterThan(0);
    }
    for (const y of secondQuadY) {
      expect(y).toBeLessThan(0);
    }
  });

  it("returns an empty primitive for empty boundary arrays", () => {
    const result = laneToTriangleListPrimitive([], [], color, laneWidth);

    expect(result.points).toHaveLength(0);
    expect(result.colors).toHaveLength(0);
  });

  it("skips single-point boundaries without crashing", () => {
    const left: MarkerPoint[][] = [[mkPoint(5, 5)]];
    const right: MarkerPoint[][] = [[mkPoint(5, -5)]];

    const result = laneToTriangleListPrimitive(left, right, color, laneWidth);

    expect(result.points).toHaveLength(0);
  });

  it("skips boundaries that deduplicate to fewer than 2 points", () => {
    const allDuplicates: MarkerPoint[][] = [[mkPoint(1, 1), mkPoint(1, 1), mkPoint(1, 1)]];

    const result = laneToTriangleListPrimitive(allDuplicates, [], color, laneWidth);

    expect(result.points).toHaveLength(0);
  });

  it("applies transparency gradient on offset vertices", () => {
    const left: MarkerPoint[][] = [[mkPoint(0, 0), mkPoint(1, 0)]];

    const result = laneToTriangleListPrimitive(left, [], color, laneWidth);

    // 1 quad = 6 vertices; boundary-edge vertices (indices 0,1,3) get full color,
    // offset vertices (indices 2,4,5) get a=0
    expect(result.colors[0]!.a).toBe(color.a);
    expect(result.colors[1]!.a).toBe(color.a);
    expect(result.colors[2]!.a).toBe(0);
    expect(result.colors[3]!.a).toBe(color.a);
    expect(result.colors[4]!.a).toBe(0);
    expect(result.colors[5]!.a).toBe(0);
  });

  describe("deduplication", () => {
    // Reference implementation: the old O(n²) filter+findIndex approach.
    // Used purely as an oracle to prove the optimised code produces identical output.
    function referenceDeduplicate(points: MarkerPoint[]): MarkerPoint[] {
      return points.filter(
        (point, index, self) =>
          index ===
          self.findIndex(
            (p) =>
              p.position.x === point.position.x &&
              p.position.y === point.position.y &&
              p.position.z === point.position.z,
          ),
      );
    }

    it("produces identical output to the reference O(n²) dedup", () => {
      // Boundary with scattered duplicates in various positions
      const boundary: MarkerPoint[] = [
        mkPoint(0, 0),
        mkPoint(1, 0),
        mkPoint(1, 0), // dup of [1]
        mkPoint(2, 0),
        mkPoint(0, 0), // dup of [0]
        mkPoint(3, 0),
      ];
      const withDups: MarkerPoint[][] = [[...boundary]];
      const withoutDups: MarkerPoint[][] = [referenceDeduplicate(boundary)];

      const resultDups = laneToTriangleListPrimitive(withDups, [], color, laneWidth);
      const resultClean = laneToTriangleListPrimitive(withoutDups, [], color, laneWidth);

      expect(resultDups.points).toHaveLength(resultClean.points.length);
      for (let i = 0; i < resultDups.points.length; i++) {
        expect(resultDups.points[i]!.x).toBeCloseTo(resultClean.points[i]!.x, 10);
        expect(resultDups.points[i]!.y).toBeCloseTo(resultClean.points[i]!.y, 10);
        expect(resultDups.points[i]!.z).toBeCloseTo(resultClean.points[i]!.z, 10);
      }
    });

    it("preserves first-occurrence ordering when removing duplicates", () => {
      // Points where duplicate removal order matters for geometry:
      // A(0,0) B(1,2) A(0,0) C(2,4) → should keep [A, B, C] not [B, A, C]
      const boundary: MarkerPoint[][] = [
        [mkPoint(0, 0), mkPoint(1, 2), mkPoint(0, 0), mkPoint(2, 4)],
      ];

      const result = laneToTriangleListPrimitive(boundary, [], color, laneWidth);

      // 3 unique points → 2 quads → 12 vertices
      expect(result.points).toHaveLength(12);

      // First boundary-edge vertex (p1 of first quad) derives from A(0,0),
      // not B(1,2), proving the first occurrence is kept.
      // The marker edge shifts x slightly, so check it's closer to 0 than to 1.
      expect(Math.abs(result.points[0]!.x)).toBeLessThan(0.5);
    });

    it("handles consecutive duplicates the same as scattered duplicates", () => {
      const consecutive: MarkerPoint[][] = [
        [mkPoint(0, 0), mkPoint(0, 0), mkPoint(1, 0), mkPoint(2, 0)],
      ];
      const scattered: MarkerPoint[][] = [
        [mkPoint(0, 0), mkPoint(1, 0), mkPoint(0, 0), mkPoint(2, 0)],
      ];

      const resultConsec = laneToTriangleListPrimitive(consecutive, [], color, laneWidth);
      const resultScatter = laneToTriangleListPrimitive(scattered, [], color, laneWidth);

      // Both should produce the same number of triangles (3 unique points → 2 quads → 12 verts)
      expect(resultConsec.points).toHaveLength(12);
      expect(resultScatter.points).toHaveLength(12);
    });
  });
});
