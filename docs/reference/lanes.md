---
sidebar_position: 1
---

# Lanes

You can find more information about lanes and its metadata from ASAM OSI standards: [osi3::Lane Struct Reference](https://opensimulationinterface.github.io/osi-antora-generator/asamosi/latest/gen/structosi3_1_1Lane.html)

With **Show Physical Lanes** enabled, the extension renders shading along the boundaries referenced by each lane.
Left and right boundaries receive shading toward the lane interior.
Free boundaries receive a glow on both sides.

## Colors

Color of the lane may change depending on its type:

| Type         | Color                                  |
| ------------ | -------------------------------------- |
| UNKNOWN      | `{ r: 0.5, g: 0.5, b: 0.5, a: 0.6 }`   |
| OTHER        | `{ r: 0, g: 1, b: 1, a: 0.6 }`         |
| DRIVING      | `{ r: 0, g: 1, b: 1, a: 0.5 }`         |
| INTERSECTION | `{ r: 139/255, g: 92/255, b: 246/255, a: 0.5 }` |
| NONDRIVING   | `{ r: 1, g: 111/255, b: 91/255, a: 0.5 }` |

The host vehicle's lane uses orange `{ r: 1, g: 0.6, b: 0, a: 0.5 }`.
When a lane has resolved free boundaries, its shading uses alpha `0.35`, including any left and right boundary shading.
Alpha fades to zero at the outer edge.

## Width

Left and right boundary shading extends `0.75 m` from the boundary centerline toward the lane interior.
This rendering distance does not define the physical lane width.

## Free boundaries

Every lane type can render boundaries referenced by `free_lane_boundary_id`, including non-intersection lanes.
Each ID is resolved against the ground truth's `lane_boundary` list.
Missing references are skipped.

The glow starts at the boundary's rendered outline and fades outward over `0.35 m` on both sides.
Each boundary is rendered independently, including its endpoints.
Matching endpoints do not cause separate boundaries to be joined.

Lane metadata includes `free_lane_boundary_ids`, alongside the existing left and right boundary IDs.

## Elevation

Boundary points retain their Z coordinates, and the triangles interpolate between them.
Marker width extends in the XY plane.
The free boundary glow spreads perpendicular to each edge of the marker outline.
If the boundary slopes and its width varies, this lateral offset can have a Z component.
The renderer does not reconstruct road banking or crossfall.

The [intersection elevation examples](https://github.com/Lichtblick-Suite/asam-osi-converter/blob/main/example-data/README.md#intersection-elevation-combinations) compare six layouts in one MCAP, with 15 m approach lanes.
They include a flat reference, slopes along X and Y, a combined slope, a crest, and a saddle.

## Lane boundaries

You can find more information about lane boundaries and its metadata from ASAM OSI standards: [osi3::LaneBoundary Struct Reference](https://opensimulationinterface.github.io/osi-antora-generator/asamosi/latest/gen/structosi3_1_1LaneBoundary.html)

### Colors

Lane boundary colors and alpha values may change depending on `osi3::LaneBoundary::Classification::type` and `osi3::LaneBoundary::Classification::color` values.

### Width

**Minimum lane boundary width:** 0.02

## Examples

### Driving lanes

Driving lanes use cyan shading.
Thin yellow lines represent a lane's centerline. 

![Lanes Example](../images/LanesExample.png)

### Non-driving lanes

Non-driving lanes use coral shading to distinguish them from cyan driving lanes.

![Coral non-driving lane shading alongside cyan driving lanes](../images/LanesNonDriving.png)

### Intersection lanes

Intersections use violet shading along their free boundaries, while the attached driving lanes use cyan shading.

![Intersection with violet free-boundary glow and cyan driving lanes](../images/IntersectionExample.png)
