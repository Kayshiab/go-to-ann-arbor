# American crow flocks

Choose **Golden Hour** and look north from the Diag toward Ingalls Mall and Burton Tower. The largest flock circles across that stretch of Central Campus, periodically passing behind roofs and back into open sky. The Forest Hill flock is visible from the Geddes side of the cemetery. From Main and Liberty, look north along Main Street for the smaller Kerrytown flock.

**Now** follows Ann Arbor's local sunrise and sunset. Small daytime groups build from around sunrise. The evening congregation starts building about an hour before sunset, peaks from 12 minutes before to five minutes after sunset, and clears by about half an hour after. Sunny Midday shows smaller groups, Blue Hour shows a smaller evening congregation, and Night clears the sky. The game stages the event throughout the year for playability. Ann Arbor reporting documents primarily winter roosting, including Forest Hill Cemetery and pre-roost flights between Central Campus and downtown. [The Washtenaw Voice](https://www.washtenawvoice.com/2021/02/09/counting-crows-in-ann-arbor/), [Agate](https://www.agatemag.com/2022/01/the-crows-of-ann-arbor/).

| Quality tier | City-wide cap | Central Campus at peak |
| --- | ---: | ---: |
| Full | 1,792 | 1,219 |
| Light | 1,152 | 783 |
| Slow | 640 | 435 |
| Phone | 320 | 218 |
| Xbox | 256 | 174 |

The URL parameter `?crows=0` disables the feature. A positive integer sets the city-wide cap up to 3,072, for example `?tier=light&crows=3072`. Individual views usually see part of the city-wide population.

## Implementation

- [crow-flock-motion.js](Web/js/crow-flock-motion.js) advances a fixed 20 Hz simulation. Birds use a six-metre spatial grid to find neighbors, then steer in three dimensions with separation, alignment and cohesion. Slowly drifting routes keep flocks in visible airspace. Three overlapping groups within each site peel apart and regroup. Their spacing, height, and local turns depend on nearby birds. In a 90-second Light-tier sample at Central Campus, the two outer groups' centroids separated from 8 m to 125 m, drew within 23 m, and later separated to 140 m.
- [crow-flocks.js](Web/js/crow-flocks.js) interpolates positions, headings and bank angles between simulation steps. The procedural mesh has a stout bill, broad fingered wings and a short, fanned tail. Each bird has its own wingbeat rate, phase and glide timing, with wrist flex and wing sweep in the vertex shader. [Cornell Lab crow and raven identification](https://academy.allaboutbirds.org/crows-and-ravens/).
- Each site uses one instanced draw per visible view, 97 triangles per bird, and two streamed four-float attributes. The crows use the scene's fog and skip shadow passes. Distance culling suspends sites outside both players' reach. Frustum bounds follow the flock, and split screen shares the simulation.

## Viewpoint checks

The native Node shim ran the full game and projected the flock through the player camera. An offscreen Mesa GLES pass also rendered the production crow shader with surveyed building footprints and elevations, simplified buildings, and a stand-in sky. The sightline check moved the main route west toward Ingalls Mall and moved the downtown route toward the Main Street corridor.

| View at 1280 × 720 | Observed at Light tier |
| --- | --- |
| The Diag, on foot | Campus birds spanned roughly 130–180 pixels across in the sampled passes. Burton and adjacent roofs hid one pass. Looking up and following the turn exposed the flock against sky again. |
| Main and Liberty, northbound | Smaller groups appeared between the shopfront roofs. An extended bird projected to roughly 1.5 pixels, so the movement reads at group scale. |
| Geddes near Forest Hill, on foot | The cemetery flock cleared the surrounding roofs and drew a roughly 175-pixel diagonal across open sky. |
| Helicopter over east campus | Banking and changing depth read across the skyline. Wing shapes became clearer on closer passes. |

## Performance

The pre-change native shim run on the Full tier gave median frame times of 36.06 ms idle, 27.99 ms driving and 14.25 ms flying, with substantial variance from streaming and rendering work. For the controlled comparison below, the shim loaded the same Slow-tier city in each run, stood at the same starting point on the Diag, selected Golden Hour, and measured 300 frames after warming up. The host ran Node 24.18 on an Intel Core Ultra 9 275HX. V8 used the vendored WebGL backend with a null GL context. The frame times include CPU work and submission overhead. The Mesa pass checked rendering separately.

| Configured cap | Active near the Diag | Median frame | 95th percentile frame |
| ---: | ---: | ---: | ---: |
| 0 | 0 | 7.06 ms | 8.98 ms |
| 640 | 582 | 7.34 ms | 10.13 ms |
| 1,792 | 1,631 | 7.77 ms | 9.96 ms |
| 3,072 | 2,796 | 7.97 ms | 12.53 ms |

A later smoke run measured 17.36 ms with crows off and 17.54 ms at the 1,792 cap. The change in median within each run was smaller than the variation between runs.

Run the flock-only benchmark with Node 22.15 or newer.

```sh
node native/measure/measure-crows.mjs
```

It times 3,600 updates and instance-buffer packs at 60 Hz with two view positions so all three sites are active. The benchmark also checks the cap, night transition, daytime population, and second-view activation.

| Active birds | CPU mean | CPU 95th percentile | Triangles if all visible |
| ---: | ---: | ---: | ---: |
| 0 | <0.001 ms | <0.001 ms | 0 |
| 256 | 0.040 ms | 0.116 ms | 24,832 |
| 320 | 0.059 ms | 0.174 ms | 31,040 |
| 640 | 0.141 ms | 0.435 ms | 62,080 |
| 1,152 | 0.313 ms | 1.027 ms | 111,744 |
| 1,792 | 0.601 ms | 2.026 ms | 173,824 |
| 3,072 | 1.427 ms | 4.959 ms | 297,984 |

The 20 Hz steering steps explain the gap between mean and 95th-percentile CPU times. A repeat measured 95th-percentile times of 3.45 ms at 1,792 birds and 8.58 ms at 3,072. Full defaults to 1,792 to leave more headroom for city streaming.

## Limits and follow-up

The three authored routes bound the initial prototype. The evening phase stages birds in flight and gradually thins them at night. Perching, inter-site migration, bird-scale obstacle avoidance, and sound remain opportunities. Roofline clearance and low-resolution contrast are the main visual variables to revisit after a longer play session. Browser gameplay, hardware GPU timing, and phone and Xbox performance checks remain pending.
