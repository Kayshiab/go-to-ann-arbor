# Boober Slice 3: Full Downtown Service

**Status:** Complete. The player ride, two-Boober fleet, presentation, coordinated stops, and flavor-only fare are implemented. The user completed the end-to-end playthrough and presentation checks. NPC-only rides are deferred: playtesting showed pedestrians walking past the Boobers without a clear boarding interaction, so NPCs remain ambient pedestrians in this slice.

**Prerequisite:** [Boober Slice 2](boober-slice-2.md) is complete. It provides one player-booked downtown ride, route planning, skip and early exit, lifecycle cleanup, and the retained B playtest marker.

## Goal

Complete the player-facing Boober service: two circulating Boobers with distinct music and cart-light identities, player booking on an available Boober, coordinated curb stops, and flavor-only fare feedback.

This is the final planned implementation slice for the established Boober design. Post-slice playtesting may still produce follow-up fixes. It does not add split-screen rides or a payment system.

## Step 1 Result: Two Stable Fleet Members

The traffic system assigns stable IDs `boober-1` and `boober-2` to reserved in-town traffic slots, preferring existing bicycle slots and converting spare ordinary slots when a lower device tier has fewer bicycles. Two is the reliable fleet size for the available Downtown road positions; the fleet does not add a third vehicle that cannot find a safe starting gap. The Boobers start at separated points around the loop and stay outside ordinary traffic ranking and recycling. Both have distinct cart-light and spatial-music identities, and the yellow B markers track both live vehicles.

## Player and Service Flow

1. Two Boobers circulate around the existing Downtown loop, staggered so they do not travel as a pack.
2. Each has its own cart-light pattern and spatial music identity, audible as the player approaches.
3. The player can hail the nearest available empty Boober within interaction range. Only one player-booked ride may be active at a time.
4. Walking NPCs remain part of the ambient city and may pass the Boobers. They do not board or take NPC-only trips in this slice.
5. All unoccupied Boobers continue their circulating and curbside-dwell behavior. Stop assignment prevents them from stacking in the same curb stall.
6. Arrival at the chosen destination shows a brief $5.00 fare receipt. It uses the citation notice style and is flavor only; it does not change currency or player progress.

## Scope

Included:

- Two independently identified Boobers using the existing bicycle, driver, cart, route, and ride systems.
- Staggered positions or route offsets so the fleet is distributed around Downtown.
- A distinct emissive cart-light pattern and synthesized music identity for each Boober.
- Independent spatial audio voices that follow their Boobers, respect mute and page lifecycle behavior, and remain bounded on low device tiers.
- Player hailing and boarding of the nearest available Boober, with one player ride at a time.
- Walking NPCs as ambient pedestrians; NPC boarding and NPC-only trips are deferred until boarding is visible and reliable.
- Enough separated, reserved curb stalls and scheduling to prevent Boobers from blocking one another during waits, pickup, or drop-off.
- A roughly even idle-time balance between circulating and stopped service when the Boober is empty.
- Flavor-only fare and trip feedback. No currency deduction, payment prompt, fare history, tips, or economy integration.
- The yellow **B** map marker remains enabled during Slice 3 playtesting.
- Automated tests for fleet identity and player booking, route/stall conflicts, ride lifecycle, and audio lifecycle.

Deferred:

- Split-screen Boober rides.
- Multiple simultaneous player-booked rides.
- NPC boarding, NPC-only trips, walk-up animation, curb queues, and new pedestrian destination/pathfinding behavior.
- Fare payment, currency changes, tips, and economy progression.
- New Downtown map or address-search data.
- Further fleet expansion beyond two Boobers.

## Implementation Steps

1. **Create a small Boober fleet.** Done. Two stable IDs reuse existing bicycle slots where available and convert ordinary in-town traffic slots on lower tiers. They start at separated positions around the downtown loop and remain outside ordinary traffic ranking and recycling.
2. **Separate presentation identities.** Done. Each Boober has its own unlit emissive cart-light palette/pattern and an independently spatialized synthesized music cue. Each music voice is bounded and disposed with the shared audio context.
3. **Dispatch player bookings.** Done. F hails the nearest available Boober and reserves that vehicle through destination selection, travel, and exit. Other Boobers remain available, and the single player ride state rejects a second booking. The selected reservation clears on destination exit, early exit, cancellation, or restore.
4. **Add NPC-only service trips.** Deferred and disabled in the live service. Playtesting showed pedestrians passing the Boobers without a clear boarding interaction. NPCs remain ambient pedestrians, and NPC boarding is not a completion criterion for this slice. Revisit only if visible, reliable boarding becomes a product priority.
5. **Coordinate stops and idle time.** Done. The two marked Downtown stops are checked for separation, and shared curb reservations prevent either Boober from claiming a stop already assigned to the other. Parked-car generation leaves the Boober stall and one adjacent stall on each side clear, and stop selection checks the cart's lateral pull-out corridor against static obstacles. Boobers skip blocked or reserved stops; timed reservations expire if a vehicle is delayed. Empty-service dwells last 18–25.5 seconds, staggered by Boober and stop, while the fleet remains distributed by its half-loop route offsets.
6. **Add flavor-only fare feedback.** Done. Arrival, including skip-to-destination, shows a citation-style receipt with the destination and fixed $5.00 fare (no in-game charge). Booking feedback only names the selected destination. The fare is never written to currency or persistent player state.
7. **Verify fleet controls, performance, and cleanup.** Done. The user completed the end-to-end playthrough and presentation checks, including the repaired curb pull-out behavior. Regression cases now cover gliding along or away from existing cart contact while still braking for inward motion and new obstacles. The full project test set, `node --test Assets/Tools/test-*.mjs`, passes all 41 tests. Syntax checks pass for the changed production JavaScript modules. The yellow B markers remain enabled.

## Completion Criteria

- Exactly two Boobers circulate in Downtown, with stable identities and no duplicate spawns.
- The Boobers stay distributed and do not block one another at reserved curb stalls.
- Each cart has a recognizable light identity; each Boober's music is independently spatialized and attenuated by distance.
- The player can hail the nearest available Boober and complete or cancel one ride.
- NPCs remain ambient pedestrians; NPC boarding is not expected in this slice.
- Empty Boobers continue their stop-and-circulate service; closures and unavailable curbs do not strand a Boober or block traffic.
- Fare feedback is cosmetic and never changes player currency or saved progression.
- Restore, game shutdown, mute, and audio disposal do not leave stale reservations, passengers, or music voices.
- Automated tests cover fleet, player dispatch, route/stall handling, ride lifecycle, and audio cleanup.
- The yellow **B** marker remains visible for playtesting.

## Final Verification

- User-confirmed end-to-end playthrough and presentation checks passed.
- Automated tests: `node --test Assets/Tools/test-*.mjs` — 41 passed, 0 failed.
- Collision regression coverage includes initial side contact, separating pull-out motion, motion into an obstacle, and a new obstacle ahead.
- JavaScript syntax checks passed for `boober-cart-collision.js`, `traffic.js`, `controllers.js`, `main.js`, and `audio-system.js`.

## Systems to Reuse

- [`Web/js/traffic.js`](../Web/js/traffic.js) for route-following vehicles, closures, traffic separation, and player ride integration.
- [`Web/js/boober-route.js`](../Web/js/boober-route.js) and [`Web/js/boober-stop-phase.js`](../Web/js/boober-stop-phase.js) for the Downtown loop and safe curbside dwell behavior.
- [`Web/js/boober-stop-coordination.js`](../Web/js/boober-stop-coordination.js) for shared fleet stop reservations and staggered dwell timing.
- [`Web/js/boober-ride-state.js`](../Web/js/boober-ride-state.js) and [`Web/js/boober-trip-lifecycle.js`](../Web/js/boober-trip-lifecycle.js) for player booking and cleanup rules.
- [`Web/js/boober-cart.js`](../Web/js/boober-cart.js), [`Web/js/boober-music.js`](../Web/js/boober-music.js), and [`Web/js/audio-system.js`](../Web/js/audio-system.js) for the cart and spatial cues.
- [`Web/js/curb-parking.js`](../Web/js/curb-parking.js) for marked stalls and stop placement.
- [`Web/js/main.js`](../Web/js/main.js) and [`Web/js/city-map.js`](../Web/js/city-map.js) for player interactions, destination selection, feedback, and the B marker.
- [`Assets/Tools/`](../Assets/Tools/) for the existing Node test style.

## Product Boundaries

- The service has two Boobers total; it is not an open-ended fleet simulator.
- One player can book one Boober at a time.
- Pedestrians may walk past a Boober. NPC boarding and NPC-only rides are deferred from this slice.
- The fixed $5.00 fare is display text only. It has no payment, currency, or progression effect.
- Split-screen Boober rides remain out of scope.
