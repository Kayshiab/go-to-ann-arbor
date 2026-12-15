# ELEPHANT: campus-tour

feature: campus-tour
design_doc_path: docs/designs/campus-tour.md
date_opened: 2026-12-10
current_step: 6
last_update: 2026-12-10
human_review_gate: pending
next_step: /goldfish docs/designs/campus-tour.md

## Context loaded

- `CLAUDE.md`: Lamp game, no build step, static server; APP.md and releases.json must be updated with changes; Web/three and Web/lamp*.js off-limits.
- `APP.md` (headings, Flow line): golf is the precedent for an on-foot activity: a get-in hint starts it, notices narrate it, the same press stops it.
- `Web/js/city-config.js`: `LANDMARKS` list of {id, name, short, x, z, district}: stadium, burton, diag, hill, union, league, umma, rackham, etc., plus `art` entries (murals, sculptures, golf, fish, champion trees). Drives the map, search and Teleport.
- `Web/js/the-cube.js`: `CUBE_AT` {535.3, 416.2}; a pushable, spinning cube with history in its header comment.
- `Web/js/diag-m.js`: Diag M at {839.5, 300.5}, with the blue book legend.
- `Web/js/campus-landmarks.js`: hand-modelled Burton Tower, Hill Auditorium and the Michigan Union, each with dates and architects in comments (raw material for history cards).
- `Web/js/art-places.js`: MURALS and SCULPTURES as plain data, listed as landmarks with `art`.
- `Web/js/golf-play.js`: `GolfPlay({scene, cm, cameraSystem, notice, soundOn, onChange})`: the pattern for an activity module.
- `Web/js/main.js`: `showNotice(text, secs, kind)` is a single-line toast; `getInNow()` picks the context action (Play golf, Fish...); `save`/`load` from lamp-game.js persist state.
- `Web/js/city-map.js`: draws landmark signs by `art` kind (`drawGolfSign`, `drawFishSign`); tapping a fish sign teleports.

## Interview decisions

- 2026-12-10: Audience is UM students (not visitors who don't know Ann Arbor).
- 2026-12-10: The tour is on foot only. Driving, cycling and flying between stops are not part of it.
- 2026-12-10: Stops are arrive-and-read (a card appears on arrival). Rejected: arrive-and-do-the-tradition (spin the Cube, avoid the M). Each stop would need its own check, and some traditions (the Rock, the Arch) aren't modelled. Too big for the hackathon.
- 2026-12-10: Leaving foot mode pauses the tour. It resumes only when the player is back on foot near where they left it.
- 2026-12-10: Any jump of more than ~50 m in a moment (Teleport, a tap on the map) counts as leaving the walk. The tour pauses until the player walks back near where it jumped from. Rejected: allowing teleports between stops, because it defeats on-foot-only.
- 2026-12-10: Stops come in a fixed order, so cards can build on earlier ones and the marker always points one way. Rejected: any order, which turns it into a checklist where cards can't refer to each other.
- 2026-12-10: Route is 8 stops in order: Michigan Union, the Cube, UMMA, the Diag M (Hatcher behind it), Michigan League, Burton Memorial Tower, Hill Auditorium, Michigan Theater (~1.1 km). Rejected: the Big House (~1.5 km south, more than doubles the walk) and Rackham (out-and-back detour).
- 2026-12-10: A Tour button in the top bar starts the tour from anywhere. It teleports the player, on foot, to near stop 1, and they walk the last stretch. Rejected: a get-in hint at the Union only, because nobody would find it.
- 2026-12-10: The tour's own teleport is exempt from the jump rule, which arms at the drop-off point. Pressing Tour from a vehicle puts the player on foot, like Teleport does.
- 2026-12-10: The card is a modal: a centered panel with title, 3-4 sentences of lore and Continue, and the game pauses behind it. Rejected: a side panel while walking, which competes with the view and is easy to skip.
- 2026-12-10: Guidance is a minimap/full-map marker plus a HUD line ("Next: The Cube · 85 m"). Rejected: a 3D beacon, which adds geometry and a material against the draw-call budget.
- 2026-12-10: The game has no world pause. While a card is open, the player's input is frozen the same way the full map does it (keysSuspended, touch and gamepad disabled), and the world keeps running. Rejected: a true pause, which touches the main frame loop and every system. (Proposed; the user didn't object.)
- 2026-12-10: Progress is saved with save('tour'). The button reads "Resume tour" and drops the player near the next stop. Rejected: always restarting at the Union.
- 2026-12-10: The end is a final card, plus a lasting "done" badge on the Tour button. The tour can be replayed from stop 1 after that.
- 2026-12-10: First player only. The button is hidden while split screen is on. Rejected: per-player tours, which double the UI. (Proposed; the user didn't object.)
- 2026-12-10: Finding from the code: city-map.js already has `waypoint` and draws a maize GPS route to it on the minimap. The tour can set it to the next stop instead of drawing a new marker. teleportTo() keeps the active mode and clears the waypoint.
- 2026-12-10: Technical proposal accepted. The three open points are out of scope for design and go with the defaults: the card reads the gamepad's A button however the code allows, the existing mode switch puts the player on foot, and every stop uses one 12 m arrival radius from a hand-picked front-walk point.
- 2026-12-10: Scope narrowed by the user during Goldfish round 2: the design covers the checkpoint tour only. Character movement and input-device edge cases are explicitly out of scope.
- 2026-12-10 (after implementation): the user couldn't find the Tour button and asked for the tour to start from a popup. Added: a popup as the game opens (Start tour / Resume tour / Not now), not shown once the tour is finished. The toolbar button stays.

## Section status

- Section 1 (Problem): approved 2026-12-10.
- Sections 2-4 (Technical Plan, Alternatives, Detailed Implementation): drafted 2026-12-10 in one pass, at the user's request to move on to /goldfish. All their content was settled in the interview. Approved by the user 2026-12-10. Standing points computed from city-geodata.js footprint rings. Hill's point faces the Theater, so it isn't 18 m from Burton's. toFoot uses travelBy('person') (main.js), the same path as pressing 1.
