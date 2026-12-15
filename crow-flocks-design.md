# American crow flocks

This one-page design records the implemented Hackathon 3 prototype.

## Player experience

From the Diag, choose **Golden Hour** and look north toward Ingalls Mall and Burton Tower. Hundreds of American crows bank, glide, split into smaller groups, and gather again as they cross the skyline. Smaller flocks fly over Forest Hill Cemetery and Kerrytown. **Now** follows Ann Arbor's local sunrise and sunset, with smaller daytime flights and a peak around sunset. The flocks disperse by night. Sunny Midday, Blue Hour, and Night give players repeatable viewing conditions.

## Simulation and rendering

- **Guide routes and local steering.** Three authored routes keep the flocks over recognizable places and clear of most roofs and tree crowns. The routes guide loosely grouped birds. A fixed 20 Hz simulation uses nearby birds' positions and velocities to steer each crow with separation, alignment, and cohesion. A six-metre grid keeps neighbor searches local.
- **Instanced animation.** Each visible site draws one instanced crow mesh per view. Two packed attributes carry position, scale, orientation, and animation phase. The renderer interpolates between simulation steps, and the vertex shader varies the wingbeat and glide for each bird. Crows share the city's fog and have no collision or shadow passes.
- **Costs scale with the device and view.** Both split-screen cameras share one simulation. Sites beyond both cameras' range suspend simulation, and dynamic bounds support frustum culling. The city-wide cap ranges from 256 on Xbox to 1,792 on Full. Use `?crows=0` for a baseline or set a custom cap up to 3,072.

## Evaluation and scope

The native Node shim exercised the game and projected the flocks through the player camera. An offscreen Mesa render checked the crow shader and roofline visibility using surveyed building footprints and simplified buildings. Those sightline checks led to route adjustments near Ingalls Mall and Main Street. The [viewpoint and performance notes](crow-flocks.md) include a city baseline, several population measurements, and the command to repeat the flock benchmark. Perching, migration between sites, and sound are outside this prototype. Browser gameplay and hardware performance on phone and Xbox remain unverified.
