# Kerrytown Night Run | Design checkpoint

One-page summary prepared Dec 12, 2026, from the [Dec 10 pre-implementation design commit](https://github.com/eecs498-aase/go-to-ann-arbor/commit/71e0550dfd7fc2c365326e9c86aad94eb950932d). The [detailed design and implementation history](DESIGN.md) record the later course and race modes.

## Goal

Add a one-lap sports-car time trial around Kerrytown. Players launch it through **Teleport → Events**, start on the grid after a three-second countdown, follow marked gates, then see a finish time and personal best. **Y** restarts from the grid and **F** ends the event.

## Route

Drive the roughly 565 m clockwise loop from E Kingsley east to N Fifth south, Catherine west, and N Fourth north, then return to the Kingsley finish. This keeps the Farmers Market in view, follows Fifth’s one-way direction, and gives the player four right turns. Four forward-facing gates mark the loop. The next gate appears in the scene and on the minimap.

## Game integration

- `night-run-course.js` owns course data, timing, gate checks, and run state. Test it in Node without the renderer.
- `night-run.js` follows the golf activity pattern. It owns the countdown, HUD, sounds, gate meshes, and replay. `main.js` starts the activity and updates it after the car controller so gate checks use the latest pose.
- A gate counts once, in order, when crossed forward between its posts. Interpolate the crossing between successive car poses. The finish counts after all four gates. Wrecking, straying off the course, or timing out invalidates the run. Teleport, reset, or exit clears the race UI and restores normal free driving.

## Build and verify

1. **Playable lap.** Finish and retry before adding polish. Test fast, reverse, and out-of-order crossings, early finish, off-course and timeout rules, plus reset. Drive one full lap in Chrome and verify that exit restores ordinary driving.
2. **Personal-best ghost.** Save position and heading at 10 Hz with the best clean lap. Replay it on the same clock and show split deltas. Check interpolation, faster-run replacement, and that a slower or void lap preserves the best.
3. **Night presentation.** Add the night preset, start gantry, lit gates, a countdown camera move, and readable results. Check that the presentation leaves lap timing intact and restores the previous sky on exit.
