# Boober Ride Service

**Status:** Slices 1–3 are complete. The two-Boober fleet has distinct presentation, coordinated downtown service stops, nearest-available player dispatch, and flavor-only fare feedback. The user completed the end-to-end playthrough and presentation checks, and the Slice 3 automated suite passes. NPC rides remain deferred because playtesting showed pedestrians passing the Boobers without a clear boarding interaction.

## High-Level Idea

Add the boober as an AI-driven passenger ride in downtown Ann Arbor. A boober is a cyclist towing a passenger cart with seats, decorative lights, and music. The player approaches and boards the cart, chooses a downtown destination, and rides while the driver navigates there. On arrival, the player can get out and continue exploring.

The player is a passenger during the trip; the boober driver controls the bicycle and cart. The intended experience is to make the ride itself part of exploring downtown, not to add another player-driven vehicle mode.

## Design Decisions

### Established

- Boobers circulate around downtown rather than waiting only at fixed pickup locations.
- Two boobers circulate; this is the reliable fleet size for the available Downtown road positions.
- Their music helps the player find them: it is audible nearby and gets louder as the player approaches.
- The player talks to the driver when the boober is stopped or moving without passengers, then chooses a destination on the map.
- When hailed while moving and empty, a boober brakes to a stop at its current route position; it clears an intersection first if needed.
- By default, the player experiences the full trip from the passenger cart. An in-ride button can skip ahead to the destination.
- The player can cancel the ride or get out before reaching the destination.
- Boober drivers obey normal traffic rules.
- Drivers take the shortest route to the selected destination.
- Destination selection is restricted to downtown.
- For this feature, downtown is the area labeled “Downtown” on the map, ending before Old West Side, South Campus, and Kerrytown.
- A boober is unavailable while carrying passengers.
- Boobers should be stopped for roughly half of their unoccupied time; otherwise they circulate downtown looking for passengers.
- Each boober's cart holds up to eight people.
- Walking NPCs remain ambient pedestrians. NPC boarding and NPC-only rides are deferred until boarding can be made visible and reliable; pedestrians may pass a Boober without boarding.
- Each of the two boobers has distinct lights and music.
- The ride has a fare as flavor only; it does not affect gameplay or deduct in-game currency.
- The feature follows existing keyboard/mouse, controller, and touch interaction patterns for the primary player.
- Split-screen boober rides are out of scope for now.

### Open Questions

No open product-scope questions at this stage. Implementation details can be refined during planning.


## Implementation Details

This section is a preliminary technical outline based on the current repository, not a committed design.

The first implementation slice is documented in [Boober Slice 1: Ambient Downtown Boober](boober-slice-1.md). It covers one circulating, empty boober with traffic-aware movement, periodic stops, lights, and proximity music. [Boober Slice 2: First Passenger Ride](boober-slice-2.md) adds hailing, boarding, destination selection, and the complete player ride with that one boober. [Boober Slice 3: Full Downtown Service](boober-slice-3.md) adds a second Boober, distinct presentation identities, coordinated stops, and flavor-only fare feedback. NPC boarding and NPC-only rides are deferred.

- **Vehicle and driver:** Add a boober representation made from a bicycle, cyclist/driver, and passenger cart with seating for up to eight people. Give each boober its own lighting and music identity. Existing procedural vehicle, bicycle, pedestrian-rig, and audio systems may provide reusable pieces.
- **Availability and boarding:** Represent two circulating rides in the world. Keep them available for player interaction only while empty; target an approximately even balance between stopped and circulating time. When hailed while moving, have the boober pull over for the player to board before destination selection. NPCs remain ambient pedestrians and do not board in the current scope.
- **Destination and routing:** Let the player select a point on the full map, constrained to the area labeled “Downtown,” excluding Old West Side, South Campus, and Kerrytown. Route the boober over the shortest path that follows normal traffic rules. The full map already finds road routes, and traffic already supports vehicles following fixed routes for bus service. A boober trip would need a route assigned to that ride and a boundary that matches this map area.
- **Autonomous driving:** Move the bicycle/cart along the route while obeying normal traffic rules and integrating with traffic, junctions, signals, and road closures. The driver and cart need appropriate collision and yielding behavior.
- **Passenger state:** Attach or pose the player as a seated passenger and provide a passenger camera for the full trip by default. Include an in-ride skip-to-destination action and support ending the trip early, then restore on-foot control at the selected exit point.
- **Presentation and lifecycle:** Add distinct cart lights and spatial music for each boober, with volume increasing as the player gets closer, plus flavor-only fare feedback, arrival feedback, and ride cleanup. Use the existing keyboard/mouse, controller, and touch patterns for the primary player. Split-screen support is out of scope. The implementation should account for existing device quality tiers and save/restore behavior.

Relevant existing systems include [`Web/js/city-map.js`](../Web/js/city-map.js) for road routing and map interaction, [`Web/js/traffic.js`](../Web/js/traffic.js) for traffic and routed vehicles, [`Web/js/controllers.js`](../Web/js/controllers.js) for player vehicle interactions, and [`Web/js/main.js`](../Web/js/main.js) for game orchestration.
