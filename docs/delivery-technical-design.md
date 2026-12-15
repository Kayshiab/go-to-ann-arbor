# Ann Arbor Food Delivery — Technical Design

Original Hackathon 3 design. See [the demo](delivery-demo.md) for the implemented routes and controls. Product rules: [feature design](delivery-feature-design.md).

## Existing architecture and integration points

The game is a static ES-module application served from `Web/`. It uses a vendored Three.js fork and Lamp's runtime. Keep the feature local: no backend, dependencies, geographic-data regeneration, or renderer-fork changes are needed.

| Existing file / symbol | Proposed integration |
|---|---|
| `Web/js/main.js`: `initApp`, `frame` | Construct delivery logic and presentation after controllers/map exist; update the mission after player movement. |
| `Web/js/main.js`: `teleportTo` | Cancel an active order before a user-requested teleport. |
| `Web/js/main.js`: `travelBy`, `goToStart`, `resetGame` | Identify relocating shortcuts; cancel before relocation or reset. |
| `Web/js/main.js`: `controllerManager.onModeChange`, `showMode`, `getInOrOut` | Preserve nearby supported handoffs and detect unsupported transport without replacing existing callbacks. |
| `Web/js/controllers.js`: `getActiveEntity`, `activeMode`, entity state | Read player position and transport state; leave vehicle physics unchanged. |
| `Web/js/city-map.js`: `CityMapSystem`, `drawWorld`, `renderMinimap`, `renderFullMap` | Add a separate delivery-objective overlay to both maps. |
| `Web/js/terrain.js`: `groundHeight` | Place lightweight world markers; validate safe arrival height. |
| `Web/index.html`, `Web/css/style.css` | Add the order card, contextual action, cancellation control, and result notice. |

Coordinates use the existing city frame: one unit is one metre, +x east, +z south, with the origin at Main and Liberty (`city-config.js`). Exact locations must be verified in the running game; landmark centres alone are insufficient for roadside drop-offs.

## Selected pickup and destinations

All orders originate at **Joe's Pizza**, already named in `city-geodata.js`. Locate its mapped shop and choose an outdoor pickup point beside the storefront. The selected destinations are:

| Stable destination ID | Player-facing location | Existing landmark ID | Fictional order context |
|---|---|---|---|
| `downtown-library` | Downtown Library | `library` | Introductory order |
| `michigan-union` | Michigan Union | `union` | Campus delivery |
| `rackham` | Rackham Building | `rackham` | Study-group order |
| `michigan-stadium` | Michigan Stadium | `stadium` | Game-day order |
| `gallup-park` | Gallup Park | `gallup` | Picnic order |

Use the landmark IDs in `city-config.js` to identify the intended sites, then author separate delivery interaction coordinates. Do not teleport the player to establish a mission or treat existing teleport viewpoints as validated delivery zones. Confirm each point is reachable by car, bicycle, and on foot, outside buildings and obstacles, with space to stop. In particular, use an exterior stadium approach and a road-accessible Gallup parking/livery approach. Exact coordinates and ground heights remain pending in-game validation; the location choices are settled.

## Proposed modules

- `Web/js/delivery-data.js`: one pickup and five drop-offs with stable IDs, labels, world coordinates, ground heights, and interaction radii. Select reachable roadside/path positions and distribute trips across several city areas.
- `Web/js/delivery-system.js`: pure mission state and transitions, independent of DOM, Three.js, and controller objects. Inject player snapshots and elapsed time so rules are testable without rendering the city.
- `Web/js/delivery-ui.js`: order card, action availability, notices, and reusable world-marker meshes. Reads system state and delegates actions to it; does not own scoring or completion rules.

Proposed system operations: `start(player)`, `deliver(player)`, `cancel(reason)`, `update(deltaSeconds, player)`, and `snapshot()`. Both action methods validate current conditions, even if the UI previously enabled their buttons. Repeated inputs must not issue duplicate orders or completions.

## State and transitions

Use an explicit state machine:

```text
IDLE --valid pickup action--> ACTIVE
ACTIVE --valid drop-off action--> RESULT (completed)
ACTIVE --cancel/teleport/unsupported transport--> RESULT (canceled)
RESULT --dismiss--> IDLE
any state --reset/reload--> IDLE
```

An active order contains `{ id, destinationId, elapsedSeconds }`. A result contains `{ outcome, destinationId, elapsedSeconds, reason }`. Keep the last destination ID in memory to avoid immediate repeats. No more than one active order may exist. A result freezes the timer and clears the delivery destination; the objective returns to the restaurant. Another pickup is allowed after dismissing the result.

Do not persist active orders or scores in this release. Reload starts idle and shows a short standing explanation that deliveries last only for the current session. Manual cancellation, teleporting, and unsupported transport clear the active order and destination, then retain a canceled result with its reason until dismissed. Completion likewise retains its result until dismissed. Reset or reload immediately clears the active order and any result, returning to IDLE. A future saved-order format would need versioning and location validation.

## Arrival and transport rules

Initial tunable thresholds: 12 m horizontal radius, 3 m vertical tolerance from the validated interaction ground level, and total horizontal speed magnitude below 1 m/s. These are proposal values to tune during playtesting. Pickup and delivery require a supported transport state, a grounded/not-falling player, and `interactionBlocked === false`. Recheck at action time. A destination crossing at speed or proximity on another floor is rejected with a useful hint.

Normalize controller state in one adapter in `main.js`: `{ x, y, z, horizontalSpeed, supported, grounded, interactionBlocked }`. `horizontalSpeed` is a finite, nonnegative magnitude of the active entity's total world horizontal velocity. For cars, combine signed forward speed with residual sliding velocity: `worldVx = sin(heading) * speed + (vx ?? 0)`, `worldVz = cos(heading) * speed + (vz ?? 0)`, then `Math.hypot(worldVx, worldVz)`. Use the corresponding movement representation for walking and cycling; do not copy signed forward speed or use only residual velocity. Missing/nonfinite motion data makes an interaction ineligible. Do not equate `activeMode === 'car'` with an ordinary car: existing car entities can represent other machines, and a person can be riding a bus. Inspect those fields and allowlist ordinary road vehicles, bicycles, and independent walking; treat special transport as unsupported. Preserve the order when the player exits a supported vehicle or takes a nearby supported one.

Set `interactionBlocked` when a text field is focused, the full map or another modal screen is open, or the person is in golf, fishing, or another activity that owns interaction input. Refresh this snapshot at action time. Both `start` and `deliver` reject blocked interactions, regardless of whether they came from a keyboard shortcut or a visible button; disabling a button is presentation only. A temporary interaction block leaves the order active and the timer follows its normal foreground rules. Cancellation and result dismissal remain available through their own appropriate UI controls.

`travelBy` currently uses a 40 m proximity test and can call `goToStart` for a distant vehicle. Cancel only on the relocating branch, before movement. Also cancel before `teleportTo`; audit other user-triggered direct `teleportActiveTo` / `startInHelicopter` calls, including fishing-map destinations. Startup placement runs before missions are available and must not produce cancellation notices. Camera-only changes are allowed. Update unsupported-mode checks after movement and before completion eligibility.

## Timing and input

Accumulate actual foreground elapsed seconds using a monotonic clock, rather than the simulation's clamped `dt` (which tops out at 0.05 s per frame). Continue while the full map is open. On `visibilitychange`, account for foreground time up to hiding, pause, and reset the sampling baseline on return so background time is excluded. Read the same clock before completing an order. No countdown or tip formula is required.

Provide visible **Start delivery**, **Deliver order**, and **Cancel delivery** buttons. Propose `P` as the contextual keyboard action, subject to a full binding check before implementation. Ignore repeated keydown, typing in fields, modifier shortcuts, and map/modal focus. Do not reuse `F`, which already serves vehicles, golf, and fishing. Click actions use the same validators. Desktop Chrome keyboard/mouse is the acceptance target; clickable controls can also accommodate touch without promising a separate controller binding.

## Map and world presentation

Store the objective separately from `mapSystem.waypoint`. The current waypoint can be changed by search/map input and auto-clears within 25 m; delivery must survive those behaviors until explicitly completed or canceled. Draw a labeled restaurant/objective overlay in the map's existing coordinate transforms, above cached static layers, on the minimap and full map. Keep it readable at different zoom levels; use labels/shapes as well as color. Request a full-map redraw on objective changes.

The map already implements GPS routing (`findRoute`, `routeFor`, `drawRoute`). Reusing it is optional polish after marker-based navigation works. Do not add a new route finder or promise turn-by-turn navigation. The HUD's distance is straight-line distance and should be labeled accordingly.

Use one simple ring/beacon at the active location and reuse its geometry/materials. Set its height from validated ground data; do not create lights, physics bodies, or per-frame meshes. Remove the previous marker on state changes. Dispose geometry, materials, DOM handlers, and visibility listeners when the feature is replaced or torn down. Integrate cleanup with the actual Lamp hot-reload lifecycle; avoid duplicate listeners or retained city objects. A development hot reload may reset the mission with a clear notice.

## Implementation sequence and validation

1. Verify Joe's Pizza's pickup point and the Downtown Library drop-off in Chrome. Implement the pure state machine and contextual actions; demonstrate a complete delivery.
2. Add HUD timing, objective overlays, and a lightweight world marker. Verify map opening/closing and zooming.
3. Connect teleport/reset/mode-change cancellation; audit relocation entry points and existing activity interactions.
4. Validate and add Michigan Union, Rackham Building, Michigan Stadium, and Gallup Park; tune interaction thresholds and document the demo route in the PR.

Use Node's built-in test runner for meaningful mission logic checks: valid/invalid starts and finishes; boundary distance, height, and speed; fast reverse and sideways-motion rejection; blocked pickup/delivery from keyboard and button actions; idempotent actions; timing pause/resume; retained cancellation results until dismissal; reset/reload clearing results; and destination non-repetition. Inject time and destination selection. Run syntax checks on changed modules and inspect their output, since the existing shell checker does not propagate failure status reliably.

In desktop Chrome, manually verify: two consecutive deliveries; car-to-foot-to-bike handoff; distant vehicle shortcut cancellation; map/menu/fishing teleport cancellation; unsupported vehicle/bus cancellation; manual cancel; reset and reload; background timing; full-map timing; unavailable actions while typing or in another activity; marker cleanup; and unchanged normal driving/map/golf/fishing controls. Check the actual `three-fork` browser path: the native headless runner loads stock Three.js and cannot verify map appearance, world markers, or real input.

Acceptance: five destinations can each be completed from the same restaurant; no order completes twice, remotely, while moving too fast, or after cancellation; all cancellation paths leave the game playable; and the feature adds no recurring mesh allocation or new network calls. Split-screen support and platform-specific gamepad controls remain outside the first release.
