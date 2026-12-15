# Three-stop Ann Arbor landmark tour

## Player flow

The Tour control opens a short panel with a start button and instructions. Starting the tour sets Kerrytown as the first destination. A compact HUD tracker shows stops completed, the next landmark, and distance. The city map's existing route points to the current stop.

The player completes a stop by coming within 40 metres horizontally and 20 metres vertically of its existing teleport destination. The tour then advances to Burton Memorial Tower and Michigan Stadium. Completion offers replay. The player can cancel at any time. Progress is saved across reloads. Reset game clears it. Teleporting and every travel mode remain available, and the tour follows the primary player in split screen.

## State and integration

A small `landmark-tour.js` module owns the ordered stops, saved progress, arrival checks, route ownership, and panel state. It uses the existing Lamp save API, teleport destinations, map waypoint, and notice UI. `main.js` passes the primary player's position once per frame. `index.html` provides the Tour panel and progress button, styled in the existing stylesheet. No new world assets or external data are needed.

## Acceptance checks

- Start shows the first stop and its route.
- Arrival within range advances once and updates progress and route.
- Height above the arrival limit does not count.
- Reload restores active progress and completion. Invalid saved state is ignored.
- Finish, replay, cancel, and Reset game each produce the expected state.
- Cancel clears the tour's route without clearing a different map waypoint.
- Travel controls and normal map waypoint behavior remain usable.

## Regression checks

Run `node --test tests/landmark-tour.test.mjs` for arrival boundaries, stop order, saved-state restoration, completion/replay, cancellation/reset, invalid saves, and route ownership. Teleporting clears the map waypoint; the next tour stop must still receive a route. A custom map waypoint is preserved until the player explicitly chooses “Show route to next stop”, which restores tour routing.
