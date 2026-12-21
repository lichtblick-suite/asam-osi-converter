---
sidebar_position: 3
---

# Road Markings

You can find more information about road markings and their metadata in the ASAM OSI standard: [osi3::RoadMarking Struct Reference](https://opensimulationinterface.github.io/osi-antora-generator/asamosi/latest/gen/structosi3_1_1RoadMarking.html). This page is based on OSI v3.8.0.

## Geometry

A road marking is a `BaseStationary` box in the global frame:

- `base.position` is the center of the box.
- `base.orientation` rotates the box: `R = Rz(yaw) * Ry(pitch) * Rx(roll)`, and a local point `v` lies at `R * v + position` in global coordinates.
- `base.dimension` gives the edge lengths along the local axes: `length` along x, `width` along y, `height` along z.

The road marking defines the local axes as follows:

| Axis | Meaning                                                                   | Box edge                   |
| ---- | ------------------------------------------------------------------------- | -------------------------- |
| x    | View normal of the marking's 2D image area ("normally points to the sky") | `length` = paint thickness |
| y    | Across the image area                                                     | `width`                    |
| z    | From the 'bottom' to the 'top' of the image ("normally in the xy-plane")  | `height`                   |

Because `(R * e_x)_z = -sin(pitch)`, a marking lies flat on a level road only for `pitch = -π/2`. In that pose roll and yaw are coupled (gimbal lock): only `yaw + roll` is observable, and the image's bottom-to-top axis points along `yaw + roll + π`. For example, `(roll, pitch, yaw) = (0, -π/2, 210°)` and `(30°, -π/2, 180°)` describe the same marking. On a sloped road, x is the road surface normal instead of global up.

A marking with identity orientation stands upright like a sign: it is `height` tall and `length` thick.

## Rendering

| `traffic_main_sign_type` | `type`                  | Rendering                                                                                                        |
| ------------------------ | ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `STOP`                   | any                     | One box filling the bounding box                                                                                 |
| `ZEBRA_CROSSING`         | `SYMBOLIC_TRAFFIC_SIGN` | Nominal 0.5 m stripes (clamped to `width` if narrower) with 0.5 m gaps along local y, full `height`, and outline |
| `ZEBRA_CROSSING`         | other                   | One box filling the bounding box                                                                                 |
| other                    | any                     | Not rendered                                                                                                     |

Stripes, solid boxes, and outlines follow `classification.monochrome_color`. For symbolic zebra crossings, the gaps and edge margins between stripes use a fixed translucent dark gray fill so the full crossing footprint remains visible and selectable.

## Known specification issues

These issues in OSI v3.8.0 affect road markings. The converter follows the normative text above.

- **`base_polygon` frame:** `BaseStationary.base_polygon` is the outline projected onto the local xy-plane, "x pointing forward and y to the left". For a road marking, local x is the view normal, so this plane is perpendicular to the painted area: the polygon can only show the marking's edge, not its shape.
- **`BaseStationary.orientation` formula:** the comment writes the transform as `Rotation(orientation) * (Origin_parent - position)`. Mapping parent to local coordinates requires the inverse rotation `Rᵀ`, so the formula contradicts the `Orientation3d` definition.
- **`\rules` vs. field notes:**
  - `monochrome_color` "need not be set" for `PAINTED_TRAFFIC_SIGN`, but its rule requires it to be set exactly in that case.
  - `traffic_main_sign_type` is only needed for types 2-4, but the two separate rules `type >= 2` and `type <= 4` together require it for every type.
- **No canonical angles:** flat markings are in gimbal lock, and the standard does not define a canonical `(roll, yaw)` pair. Consumers must compare rotations, not angles.
