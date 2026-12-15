# Delivery testing

## Fast regression tests

```sh
node --test tests/delivery-system.test.mjs
```

The 12 tests cover arrival boundaries, repeated actions, invalid movement data, temporary interaction blocks, foreground timing, hidden-tab rejection, cancellation results, reset, and rotation across five configured destinations. The pure rotation test uses fixtures. The Chrome suite exercises the five destinations shipped with the game.

## Chrome integration suite

The optional `tests/delivery-browser.cjs` suite uses Playwright as a development tool. It adds no production dependency or test hook to the shipped game. Use Node 20+ and an installed Chrome. Install Playwright into a temporary tools directory if it is not already available:

```sh
npm install --prefix /tmp/aa-browser-tools playwright
```

Start the repository's measurement server in a separate terminal. It serves the same `Web/` application and provides the optional Lamp build metadata:

```sh
node native/measure/serve.mjs 47831
```

Then run:

```sh
PLAYWRIGHT_MODULE=/tmp/aa-browser-tools/node_modules/playwright \
DELIVERY_TEST_URL='http://127.0.0.1:47831/?tier=slow' \
node tests/delivery-browser.cjs
```

`PLAYWRIGHT_MODULE` can point to an existing Playwright installation. `CHROME_EXECUTABLE` overrides the default macOS Chrome path. The suite prints a temporary artifact directory with screenshots and a JSON report; errors produce a nonzero exit code. External radio/network failures are recorded separately from uncaught application errors.

The suite checks:

- Pickup by car, bicycle, and on foot; keyboard pickup and explicit completion.
- Reversing, sliding, airborne, and wrong-floor rejection.
- Activity, typing, modifier shortcut, and popover input guards.
- Map navigation, foreground map timing, and mission independence from GPS waypoints.
- Local vehicle exit, teleporting, distant travel shortcuts, and unsupported transport.
- Manual cancellation, result dismissal, reset, and reload.
- Three desktop viewport sizes and repeated mission/marker lifecycle transitions.

## Route coverage

The standard browser run checks 15 final approaches, one at each destination by car, bicycle, and on foot. The harness places the player on the adjacent street or in the parking aisle outside the interaction radius. It steers toward the marker using the real movement controller, stops, verifies the action is enabled, and completes the order. It checks the customer text, the rendered positions of the sign and ring, and whether the entire route fits on the full map while a personal GPS waypoint is set.

To run continuous walking trips too, add `DELIVERY_TEST_TRAVERSE=1` to the browser command. The harness steers the walking controller in fixed simulation steps around the running city. The test gets out of the starting car on Main Street and follows the route shown by **Find pickup on map**. It completes each of the five orders, follows the suggested route back to Joe’s after every handoff, and starts a second cycle with the library order. The player stays in the same session without teleporting or resetting. The driver aims to stop within 9 metres of the sign to avoid parked cars. The game still checks the 12-metre zone and all other arrival conditions before accepting each handoff. It uses actual ground and collision handling during movement. The accelerated run does not reproduce real-time traffic or measure how long a player would take.

## Recorded results

On December 11, 2026, the 12 logic tests and all 13 standard Chrome scenario groups passed on the desktop `light` tier, including all 15 final approaches. The browser report recorded zero uncaught errors or failed game frames. Screenshots at pickup show the Joe’s curbside sign readable from across South University. The map check preserves a pre-existing personal waypoint.

The extended Chrome check followed the displayed route from Main Street via William and State to Joe’s, avoiding the Packard Street construction. The walking controller completed all five deliveries and returned to Joe’s after each one. Pressing **P** after the Gallup return started a new library order. The Rackham route stayed on East Washington until the handoff. The Gallup route crossed the river at Huron Parkway and followed the clearing between Fuller Road and the parking lot in both directions.

A separate accelerated run used forward and turn inputs to complete all five round trips from spawn and start the next cycle. Screenshots confirmed that the gold ring and named sign moved from the curbside pickup to the library.

## Player playtest

Start from the normal spawn, use **Find pickup on map**, and look for the curbside sign without using coordinates. Try the library order first. Return to Joe’s and check whether the second order is clear. Check visibility and pacing in real time, particularly on the longer Gallup trip.
