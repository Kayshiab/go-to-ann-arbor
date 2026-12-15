# Campus Courier: design doc

Dec 10, 2026 · Krithin Bheemineni

## Summary

Campus Courier adds a timed delivery round to Go To Ann Arbor: carry parcels between five University of Michigan landmarks, by any mode, against the clock. Each drop-off shows a one-line fact about the building, so the round doubles as a campus tour. It is built in about 90 minutes on the `hackathon-3` branch, using the pattern the golf and fishing activities already use.

**Goal:** give the open city a short, repeatable objective that rewards knowing campus and choosing between walking, cycling and driving.

**Non-goals:** new 3D models, new vehicles, online leaderboards, or changes to traffic and physics.

## Player loop

A round is five legs; each leg starts a timer and ends when the player gets within 12 m of the target.

1. **Start deliveries:** on foot at the Michigan Union, the get-in action starts a round.
2. **New job:** a marker appears over the target and the leg's timer starts.
3. **Travel:** any mode, any route.
4. **Within 12 m?** No: keep travelling. Yes: deliver.
5. **Deliver:** show the leg time and one fact about the building.
6. **All 5 delivered?** No: back to step 2 with the next job. Yes: show the round result (total time and stars).

The player picks the mode on every leg, so knowing that a bike beats the car across the Diag is the skill. Pressing the get-in action again stops the round at any point, as it does in golf.

## Scope

The first version is one fixed round of five deliveries with a timer and a final score; everything else is later.

|  | First version (90 min) | Later |
| --- | --- | --- |
| Jobs | 5 fixed campus stops in a set order | Random jobs, harder routes, North Campus |
| Guidance | Distance marker over the target, map waypoint | Full GPS route, arrival arrow |
| Scoring | Per-leg time, round total, 1 to 3 stars | Best times kept, fragile parcels that a crash breaks |
| Guide content | One fact line per stop | Longer stop cards, a no-timer guide mode |
| Persistence | Round survives a code reload (`snapshot` / `restore`) | Best times saved with `save()` |
| Input | Keyboard and controller, via the existing get-in action | Touch button |

**Cut first if time runs short:** stars, then reload restore, then the map waypoint. The marker and timer alone are playable.

## Design

The rules live in a pure module with no three.js or DOM, so they can be tested in Node; a thin class wires them into the game the way `GolfPlay` does.

| File | Role | Reuses |
| --- | --- | --- |
| `Web/js/courier-core.js` (new) | Stops, job order, timer, arrival check, stars, `snapshot` / `restore` data | Stop positions from `TELEPORT_LOCATIONS` in `city-config.js` |
| `Web/js/courier-play.js` (new) | `CourierPlay` class: `nearDispatch`, `start`, `quit`, `update(dt)`, `snapshot`, `restore`, `dispose`; HUD line and target tag | Golf's `tagPin()` marker and `.golf-line` HUD line; `showNotice`; `getLocationLabel` |
| `Web/js/main.js` (about 15 lines) | Build it beside golf and fishing; get-in text "Start deliveries" / "Stop deliveries"; start and stop; `update(dt)`; `snapshot`, `startFrom`, `dispose` | The existing golf and fishing hook points |
| `Web/js/city-map.js` (optional) | Set and clear the waypoint for the current target | Existing `waypoint` and GPS route |
| `APP.md` | A short "Campus Courier" section | The repo's convention of documenting each feature |

**Arrival:** the player's active entity (any mode) within 12 m of the target on the ground plane. **Timer:** game time from `update(dt)`, so pausing or a slow frame never costs the player.

## Testing

The rules are checked by Node tests; the wiring is checked by one manual round in a normal Chrome window. Automated headless runs are not used: in a trial run the game advanced only about 7.6 s of game time in roughly 90 s of real time.

**Node tests** (`node --test`, no dependencies):

- Arriving inside 12 m completes the leg; 13 m does not.
- The timer counts only `update(dt)` time and the round ends after the fifth delivery.
- Stars follow the total against the par time.
- `snapshot()` then `restore()` gives the same job, leg and elapsed time.
- Quitting mid-round clears the target.

**Manual check** (serve `Web/`, open in Chrome):

- [ ] Teleport to Michigan Union, on foot: the get-in hint reads "Start deliveries"
- [ ] Deliver one leg on foot and one by bike; switch modes mid-leg
- [ ] Target tag and HUD line show the distance and the time left
- [ ] The round ends with a total and stars; the same button stops it early
- [ ] Golf and fishing still start; no new console errors

**Done:** Node tests pass and one full round plays to its score.

## Risks and plan

| Risk | Mitigation |
| --- | --- |
| The get-in button also handles golf, fishing and vehicles | Offer "Start deliveries" only on foot near the dispatch point and with no golf tee or fishing spot in reach |
| `main.js` is 4,000 lines and hot-reloaded | Keep the hooks to the existing golf call sites; all logic stays in the two new files |
| Stop positions are off the walkable ground | Use the teleport arrival points, which already place a player safely |
| Browser checks are slow to automate | Logic in Node tests; one manual round |

**Open questions**

- Par times per leg: fixed numbers, or based on straight-line distance?
- Dispatch point: Michigan Union only, or any of the five stops?

**90-minute plan**

1. 0 to 15 min: `courier-core.js`
2. 15 to 30 min: Node tests
3. 30 to 60 min: `courier-play.js` and the `main.js` hooks
4. 60 to 75 min: manual round in Chrome, fixes
5. 75 to 90 min: `APP.md` section, commit on `hackathon-3`
