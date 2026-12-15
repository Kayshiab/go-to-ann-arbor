# Boober Slice 2: First Passenger Ride

**Status:** Complete and integrated into Slice 3. The player ride, map selection, skip action, lifecycle cleanup, and visible controls are implemented. The user completed the end-to-end playthrough and presentation checks during Slice 3 closeout; the full automated test set now has 41 passing tests.

**Prerequisite:** [Boober Slice 1](boober-slice-1.md) is complete. It provides one routed, empty Boober with a cart, curbside stops, spatial music, and a playtest marker.

## Goal

Turn the existing Boober into one complete, player-booked downtown ride. The player can hail it, board, choose a destination, ride from the passenger cart, and get out at the destination or cancel safely along the way.

This slice proves the full ride interaction with the existing single Boober. It does not build out the full two-Boober service.

## Player Flow

1. The player approaches the Boober and uses the game's existing nearby interaction to hail it.
2. If it is already stopped and empty, it offers boarding. If it is moving, it brakes to a stop at its current route position; if it is committed to an intersection or too close to stop before one, it clears the intersection and stops on the next segment.
3. The player boards and chooses a destination on the full map. Only destinations inside the map's Downtown boundary are selectable.
4. The driver follows the shortest usable road route to a safe curb near the destination, obeying signals and closures.
5. The player rides from a passenger camera by default. They can skip to the destination or request an early exit.
6. The Boober stops safely, returns the player to on-foot control, and resumes its empty downtown circuit.

## Step 1 Result: Ride State and Hailing

The first ride-state module defines the initial `available` and `hailed` phases. A player on foot can hail the live Boober with the existing F / controller / touch interaction within 10 m. The same player can cancel the request with F; changing modes or restarting the game also clears it. Out-of-range requests, occupied players, unavailable Boobers, and duplicate requests leave the state unchanged. Hailing records the request only; pulling over and boarding are Step 2.

`Assets/Tools/test-boober-ride-state.mjs` covers the initial transition, range and availability guards, duplicate booking prevention, and cancellation ownership.

## Step 2 Result: Safe Pickup and Boarding

A hail now asks the existing traffic Boober to brake to a stop at its current route position. If it is committed to an intersection or too close to stop before the crosswalk, it clears the junction and stops on the next segment. If it is already stopped nearby, F boards immediately. Otherwise, the player can approach the waiting Boober and board with F. The player rides as a seated passenger while ordinary on-foot movement and traffic collisions are suspended. F lets the player get out only while the Boober is stopped. A reload restores the player on foot beside the pickup point, and the yellow B map marker remains enabled.

## Step 3 Result: Downtown Destination and Traffic Route

Boarding opens the full map in destination mode. A map click, gamepad selection, or place search can choose a point only inside the existing Downtown boundary; it never teleports the player. The traffic system resolves that point to a nearby marked curb stall and plans a directed shortest route through open road links. The Boober follows that route under normal traffic rules, stops at the curb near the destination, and waits for the player to get out. If a closure removes the route, it replans to another curb; if no route remains, it stops safely and lets the player choose again. The map shows the selected destination and a route preview. The B marker remains enabled.

## Step 4 Result: Passenger Ride, Skip, and Exits

The seated passenger can jump out with F while the Boober is moving, or get out safely at a curb stop. During an active trip, Space/E, controller A, or the touch Jump button skips to the already-planned destination curb. The skip checks that the curb and cart footprint are clear before placing the Boober there, then reports arrival and leaves F available for exiting. The yellow B marker remains enabled.

## Step 5 Result: Save, Restore, and Ride Cleanup

Player snapshots use the saved curb exit position while the player is seated, with speed reset to zero. Reload or game restart begins on foot, clears transient ride state, releases the Boober's passenger route, and returns the Boober to its empty circuit. The B marker is part of the normal map and is not tied to transient ride state. Lifecycle tests cover safe-position saving, restore cleanup, stale ride references, and route replanning triggers.

## Step 6 Result: Controls and Presentation

F boards or exits when the Boober is stopped and jumps out while it is moving. Space/E and controller A share the existing jump input; during an en-route trip that input invokes skip. On touch screens, the existing jump button changes its accessible label and icon to “Skip to destination.” The destination map closes after a valid selection, so ride controls resume; invalid or blocked destinations leave the player in the map with an explanation. The B marker, seated passenger camera, destination feedback, and skip/arrival status messages remain in place. These input paths and hints were reviewed against the keyboard, controller, and touch bindings. The user later confirmed the end-to-end playthrough and presentation checks during Slice 3 closeout.

## Scope

Included:

- One active Boober and one player-booked trip at a time.
- Hailing and boarding through existing keyboard/mouse, controller, and touch interaction patterns.
- A clear empty, hailed, boarding, destination-selection, en-route, arriving, and completed/cancelled ride state.
- A safe curbside pull-over when the Boober is hailed while moving.
- Full-map destination selection constrained to the labeled Downtown area; the map click selects a destination and does not teleport the player.
- A traffic-legal route from the Boober to a road-accessible curb near the selected destination.
- A visible seated player pose aligned with a cart seat and a passenger camera for the ride.
- Skip-to-destination, early exit, arrival, and return-to-on-foot behavior.
- Safe handling of game save/restore: reload cancels an in-progress trip and restores the player on foot at the saved pickup curb. It must never leave a stale passenger state or duplicate the Boober.
- Automated tests for ride-state transitions, downtown destination validation, route completion/replanning triggers, skip success/failure, cart collision, and cancel/restore cleanup.

Deferred:

- The additional Boober and its distinct cart lights and music; see [Slice 3](boober-slice-3.md).
- NPC passengers and NPC-booked trips; see [Slice 3](boober-slice-3.md).
- Multiple passengers, passenger capacity, and occupancy simulation; this slice boards only the player.
- Fare display, currency, tips, and other economy behavior. Flavor-only fare feedback is scoped in [Slice 3](boober-slice-3.md).
- Split-screen Boober rides.
- New map search or address data beyond the existing Downtown roads and destinations.

The yellow **B** marker stays enabled during this slice for playtesting.

## Implementation Steps

1. **Add ride state and hailing.** Done. A nearby interaction records one pending request, blocks duplicate bookings, and supports cancellation by the requesting player.
2. **Support safe pickup and boarding.** Done. A hail brakes the Boober at a safe route position; a hail holds an already stopped Boober and boards the player into a seated cart pose. The player stays in person mode with movement locked; traffic does not treat them as an exposed pedestrian while aboard. F exits safely at the stop.
3. **Add destination selection and trip routing.** Done. Boarding opens the full map, validates selections against Downtown, and routes the Boober to a reachable marked curb using open directed traffic links. The Boober replans around closures and stops safely if no route remains.
4. **Add the passenger ride and exits.** Done. The cart camera, skip action, arrival behavior, and safe early exit restore ordinary on-foot controls after every end path.
5. **Cover save/restore and lifecycle.** Done. Snapshots store the curb exit pose rather than the seated pose. Game initialization clears the passenger and ride state and releases the Boober's active trip so its circuit can resume.
6. **Verify controls and presentation.** Done. F, Space/E, controller A, and touch Jump are routed to the expected actions; the map feedback and retained B marker remain enabled. The user completed the end-to-end playthrough and presentation checks during Slice 3 closeout.

## Completion Criteria

- The player can hail the Boober when it is stopped or moving; a moving Boober brakes at its current route position, clearing an intersection first when necessary.
- A valid Downtown destination can be selected on the full map; points outside Downtown cannot start a trip.
- The Boober follows traffic rules to a safe curb during a normal trip; the explicit skip action arrives at the planned curb immediately.
- The player remains visibly seated in the cart with a usable passenger camera throughout the ride.
- Skip, early exit, arrival, and restore paths all return the player to a valid on-foot state and free the Boober to resume its loop.
- The game cannot start overlapping player rides or duplicate the Boober.
- The B marker remains visible, and automated tests cover the ride state machine and its failure/cleanup paths.

The automated test set is `node --test Assets/Tools/test-*.mjs`. At Slice 3 closeout it includes 41 passing tests across ride state, fleet dispatch, routing, stops, lifecycle, audio, and cart collision behavior.

## Systems to Reuse

- [`Web/js/city-map.js`](../Web/js/city-map.js) and [`Web/js/map-search.js`](../Web/js/map-search.js) for full-map interaction and road routing.
- [`Web/js/traffic.js`](../Web/js/traffic.js) for the routed Boober, traffic rules, curb stops, and route following.
- [`Web/js/controllers.js`](../Web/js/controllers.js) and [`Web/js/main.js`](../Web/js/main.js) for proximity interactions, player control, camera changes, and save/restore orchestration.
- [`Web/js/boober-stop-phase.js`](../Web/js/boober-stop-phase.js) for safe stopped/moving transitions where applicable.
- [`Web/js/boober-ride-state.js`](../Web/js/boober-ride-state.js) and [`Assets/Tools/test-boober-ride-state.mjs`](../Assets/Tools/test-boober-ride-state.mjs) for guarded hail-state transitions.

## Explicit Product Boundaries

- The cart's eight seats do not imply eight player slots in this slice; only the primary player boards.
- The ride is a passenger activity, not a player-controlled bicycle or cart mode.
- A failed booking, unavailable curb, invalid destination, or route closure must give the player a clear outcome and leave controls in a usable state.
