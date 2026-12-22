# Create ASAM OSI MCAP files

The [multi trace format definition](https://github.com/OpenSimulationInterface/open-simulation-interface/pull/841) is implemented in the [ASAM OSI Utilities](https://github.com/Lichtblick-Suite/asam-osi-utilities/tree/main/cpp/examples) where you can use the `convert_osi2mcap` example to convert a standard compliant `.osi` trace to an mcap trace.
You can use e.g. esmini to create `.osi` trace files.
Take a look at the [OpenMSL actions](https://github.com/openMSL/sl-1-0-sensor-model-repository-template/tree/main/test/integration/003_output_osi_fields) how to run a complete co-simulation.

Another option to create traces is the OpenPASS [gt-gen-simlator](https://gitlab.eclipse.org/eclipse/openpass/gt-gen-simulator).

## Example traces

### Intersection elevation combinations

**File Name:** [intersection-elevation-combinations.mcap](intersection-elevation-combinations.mcap)

This trace contains six intersections derived from `intersection.mcap`, together in one scene on `/osi3/sensor_view`.
Each intersection has 15 m approach lanes.
The intersection outlines in XY and lane widths match the source, while the approach lanes are shorter.

Enable **Show Physical Lanes** to compare the lane boundaries and free-boundary glow.
The intersection centers and elevation profiles are listed below.
Coordinates are in meters, and each profile uses coordinates local to its intersection center.

| Layout | Center (X, Y) | Elevation profile |
| --- | --- | --- |
| Flat reference | (0, 0) | Z = 0 |
| X slope | (90, 0) | Z = 0.15X |
| Y slope | (180, 0) | Z = 0.12Y |
| Combined X and Y slope | (0, 90) | Z = 0.12X + 0.08Y |
| Crest along X | (90, 90) | Z = 4(1 − (X/35)²) |
| Saddle | (180, 90) | Z = 0.004(X² − Y²) |

All six layouts are present throughout the 101 messages.
The trace contains physical lanes and the original host vehicle at the flat intersection.
It omits logical lanes, reference lines, and georeferencing from the source trace.

These are synthetic elevation examples.
The MCAP metadata also records the layouts and their intersection lane IDs.

### Moving Host with Stop Line

**File Name:** MovingHostWithStopLine.mcap

With this MCAP you can simply test stop line road marking.

### Crosswalk Lane Variations

**File Name:** [CrosswalkLaneVariations.mcap](CrosswalkLaneVariations.mcap)

Use this trace to check how zebra crossing stripes, gap fill, and borders render across lane variations.

See [Road Markings](../docs/reference/road-markings.md) for the OSI geometry conventions.

### Moving Host with 3D Model

**File Name:** MovingHostWith3DModel.mcap

The 3D model visualization of moving objects can be tested with this MCAP. To do so, copy the `models/MilkTruck.glTF` file to `/opt/models/vehicles/MilkTruck.glTF` or change the base path of the "Default 3D Model Path" setting in the Lichtblick 3D panel.
Start Lichtblick with `--allow-file-access-from-files` argument:

```
lichtblick --allow-file-access-from-files
```

The [Milk Truck](https://github.com/KhronosGroup/glTF-Sample-Models/tree/main/2.0/CesiumMilkTruck) model has been taken from [Khronos glTF Examples](https://github.com/KhronosGroup/glTF-Sample-Models/tree/main/2.0).

### Intersection

**File Name:** [intersection.mcap](intersection.mcap)

Full intersection scenario with physical lanes, free lane boundaries, logical lanes, reference lines, and moving objects.

### Moving Host with Stop Line Variations

**File Name:** [MovingHostWithStopLineVariations.mcap](MovingHostWithStopLineVariations.mcap)

Tests multiple stop-line road marking poses and dimensions around a moving host vehicle.

### Disappearing Vehicle

**File Name:** [disappearingVehicle.mcap](disappearingVehicle.mcap)

Tests entity lifecycle deletion (`SceneEntityDeletion.MATCHING_ID`) when a moving vehicle leaves the ground truth data mid-recording.

### SensorData Detected Lane Boundaries

**File Name:** [sensorDataDetectedLaneBoundaries.mcap](sensorDataDetectedLaneBoundaries.mcap)

Contains both `/PMSF.SensorView` (`osi3.SensorView`) and `/PMSF.SensorData` (`osi3.SensorData`) streams for testing detected lane boundary visualization and the `global → ego_vehicle_bb_center → ego_vehicle_rear_axle → virtual_mounting_position` transform chain.

### Brake and Indicator Lights

**File Name:** [testBrakeAndIndicatorLights.mcap](testBrakeAndIndicatorLights.mcap)

Exercises vehicle `light_state` rendering for brake lights (`OFF`, `NORMAL`) and indicator lights (`OFF`, `LEFT`).
