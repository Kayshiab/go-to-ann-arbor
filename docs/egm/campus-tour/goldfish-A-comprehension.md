# Goldfish A: comprehension (round 1, 2026-12-10, agent: general-purpose)

I read the doc and checked it against the files it names: `Web/js/main.js`, `city-map.js`, `controllers.js` (the input freeze, `teleportActiveTo`, bus riding), `the-cube.js`, `diag-m.js`, `city-geodata.js` (I tested the stop points against the footprint rings), `golf-play.js`, `art-places.js`, `burton-bells.js`, `Web/index.html`, `Web/css/style.css`, `APP.md` (parts), `releases.json` and `CLAUDE.md`. I did not open `docs/egm/`.

## 1. What the document is trying to accomplish

The game models University of Michigan campus landmarks, but nothing in the game explains them. The doc proposes a **guided walking tour** for UM students. It covers eight landmarks in a fixed order: Union, Cube, UMMA, Diag M, League, Burton Tower, Hill Auditorium, Michigan Theater. That is about 950 m; I measured 944.6 m in straight lines, with legs of 34 to 219 m.

- At each stop a modal card shows 3 to 4 sentences, lore first and history second.
- The tour must be walked: vehicles and teleports pause it.
- Progress is saved, and a ✓ badge marks a finished tour.
- The fixed order exists so that later cards can refer to earlier ones.

The Alternatives section gives a reason for each choice: students as the audience, on foot only, no 3D beacon, no new minimap marker, no Michigan Stadium, first player only.

## 2. How the system works today (checked against the code)

- **Activities pattern.** `main.js` builds `GolfPlay` and `FishingPlay` with injected tools (`scene`, `cm`, `cameraSystem`, `notice`, `soundOn`, `onChange`) and calls `golf.update(dt)` and `fishing.update(dt)` every frame (main.js:1238–1242, 3509–3510). The tour copies this pattern.
- **Teleport.** `teleportTo(x, z, heading = Math.PI, lookUp)` (main.js:2903):
  - calls `controllerManager.teleportActiveTo`, which uses `findTeleportPosition` and may land somewhere other than the point asked for;
  - resets touch, gamepad and camera;
  - **sets `mapSystem.waypoint = null`**;
  - returns where the player landed.
- **Mode switch.** `travelBy(mode)` (main.js:1868) is what key 1 does. When the vehicle is more than 40 m from the person entity it calls `goToStart(mode)`, which teleports to that mode's scenic start and saves player state. Existing "arrive on foot" code (`toFishingSpot`, the teleport buttons with `loc.foot`) calls `selectMode('person')` instead.
- **How the full map freezes input** (main.js:2925–2932, `onToggle`): `resetInput()`, `keysSuspended = open`, `touchControls.setEnabled(!open)` and `gamepadControls.setEnabled(!open)`. Many other places also check `mapSystem.isFullMapOpen` directly:
  - the global keydown for 1–5, F, V, H (main.js:2990);
  - the champion-tree keys (2747);
  - `championPad` (3506);
  - horn, siren and tow (1555–1599);
  - `getInOrOut` (2154).
- **Map waypoint** (city-map.js):
  - It draws a maize GPS route along the **street graph** (`findRoute`, around line 593).
  - `update()` **clears it automatically once the player is within 25 m** (line 1551–1553).
  - The player can also set it by right-click, by search, or with the gamepad cursor (lines 948, 998, 1152).
  - "Clear route" sets it to null.
- **Split screen.** `showSplit(on)` (main.js:3432) toggles `split.drawn` and `body.split`. Split screen turns on when View is pressed with two controllers (3572–3576). Gamepad buttons come from `f.pads[0].pressed`, which reads as the press edge (it is used that way for View).
- **Landmark coordinates.** `CUBE_AT = {535.3, 416.2}` is exported from `the-cube.js`. In `diag-m.js`, `AT = {839.5, 300.5}` is **not exported**, but the doc only copies its numbers.
- **Footprints.** `city-geodata.js` has footprint rings for all six buildings. I tested the stop points against them:
  - The Union, UMMA, League, Burton, Hill and Theater points are each exactly 6.0 m outside their building, as the doc claims.
  - Hill's point is 73.7 m from Burton's, as claimed.
- **UI anchors.**
  - `#hud-toolbar` (inside `.hud-top-right`), `#btn-open-map`, `.toolbar-divider`, `#hud-location` inside `header.hud.hud-top-left`, the `#i-pin` symbol, `.pop-item` and `body.hud-minimized` all exist.
  - `#i-pin` is **already the Teleport button's icon**.
  - The clean view already hides every non-top-right `.hud` (style.css:321) and every toolbar child except the toggle (style.css:335). So the tour line is hidden without a new rule, and so is the new Tour button.
- **Docs.** `releases.json` is a one-line JSON array of `{lines, date}` with ISO timestamps. `APP.md` has `## Code`, `## Easy to change`, a "Flow" line (line 2) and a "Look" line (line 3). `CLAUDE.md` does require keeping APP.md and releases.json in sync, as the doc says.

## 3. What the feature changes

- **New `Web/js/tour-stops.js`.** Exports `TOUR_STOPS` (8 entries `{id, title, x, z, text}` with the coordinates in the doc's table) and `DONE_CARD`. It imports nothing.
- **New `Web/js/campus-tour.js`.** `class CampusTour`:
  - Constructor takes `stops, doneCard, cm, teleport, toFoot, setWaypoint, freezeInput, unfreezeInput, card, line, button, save, load, notice`.
  - State: `mode`, `next`, `done`, `pausePoint`, `lastPos`, `skipJumpCheck`.
  - Methods: `toggle`, `start`, `stop`, `beginLeg`, `tick`, `pause`, `arrive`, `continue`, `restore`.
  - Constants: `ARRIVE_M = 12`, `RESUME_M = 25`, `JUMP_M = 50`, `DROP_M = 40`.
  - Rules: not on foot, or a jump of more than 50 m in one frame, pauses the tour. Coming back on foot within 25 m of the pause point resumes it. Arriving within 12 m opens the card and freezes input. The tour saves `save('tour', {next, done})`.
- **`index.html`.**
  - `#btn-tour` goes after `#btn-open-map`, with a hidden ✓ `.tour-done`.
  - `#hud-tour-line` goes after `#hud-location`.
  - The `#tour-card` dialog goes before `</body>`.
- **`style.css`.** New rules for `.tour-line`, the badge and `.tour-card` (centered, translucent dark, about 440 px wide, above the HUD and the notice).
- **`main.js`.**
  - Adds the imports.
  - Adds `freezePlayerInput`/`unfreezePlayerInput`, copying the map's four calls.
  - Constructs the tour after `mapSystem` and `teleportTo`, with `toFoot` → `travelBy('person')`, and calls `tour.restore()`.
  - Wiring: the button click, the Continue click, Enter/Space keydown while the card shows, and the pad's A press edge while the card shows.
  - Calls `tour.tick()` every frame.
  - Split screen on stops the tour and hides the button; split screen off shows it again.
- **`APP.md` and `releases.json`.** Documentation and release-note entries.
- **Not changed.** `city-map.js` stays as it is; the tour reuses `mapSystem.waypoint`.

## Ambiguities, contradictions and probable defects

1. **The stop-1 drop-off is inside the Michigan Union.** The rule is "40 m from the Union's point on the side away from the Cube". That gives roughly (536.2, 490.5), which is **5.3 m inside the Union footprint**. `findTeleportPosition` will push the player somewhere the doc doesn't predict.
2. **Resuming at stop 2 drops the player against the Union wall.** The Union-to-Cube leg is only 34.3 m, shorter than `DROP_M = 40`. The drop-off for stop 2 (the Cube) is therefore 5.7 m behind the Union's point, about 0.3 m from the Union wall. The doc assumes every leg is longer than 40 m.
3. **"Frozen exactly as the full map" isn't achieved by the four calls.** Many handlers check `mapSystem.isFullMapOpen` rather than `keysSuspended`. While a card is open, keys 1–5, F (get in a car), V, H, T, M and the champion pad stay live. The doc doesn't say whether those guards should also check the card.
4. **The map clears the waypoint within 25 m on its own** (city-map.js:1553). The doc never mentions this.
   - The route vanishes 25 m before each stop, while arrival is at 12 m.
   - In `paused` the waypoint clears exactly at the resume radius.
   - `stop()` should clear the waypoint "only if the tour set it", but there is no clear tool, `CampusTour` has no access to `mapSystem`, and the doc doesn't say how to tell that the tour set it.
   - A waypoint the player sets mid-leg (right-click or search, no teleport) overrides the tour's until the next leg or resume.
   - The route follows streets, not campus walks.
5. **The doc contradicts itself on mode switching.** The diagram passes `selectMode`; the detailed section uses `toFoot` → `travelBy('person')`. `travelBy` may call `goToStart('person')`, an extra teleport plus a `savePlayerState()`, when the vehicle is more than 40 m from the person entity. Existing foot-arrival code uses `selectMode('person')`. The claim that "the vehicle stays where it was" is not verified for every mode.
6. **The state model doesn't match.** The Technical Plan says "five states" and draws a done card. `mode` has four values, and `continue()` needs to know whether the done card is showing. That representation is unspecified, as is what `next` holds after stop 8 ("0 to 7"). It is also unspecified what happens if the player stops the tour during the done card (is `done` set or not?).
7. **The `start()` condition is unclear.** "Sets next to 0 if done and the last run finished" relies on a "last run finished" flag that doesn't exist. `continue()` already resets `next` to 0 on finishing.
8. **Indexing switches between 1-based and 0-based.** The Technical Plan uses stops 1–8; the detailed section uses `next` 0–7 and "stop 0".
9. **The tour line text differs between sections.** The plan says the paused line "names the place to walk back to"; the detailed section's text is "Tour paused: walk back to resume". The button's label while a tour is running is not specified, and `notice` is passed in but never used.
10. **`tick` contradicts itself.** It "does nothing when … showing a card", yet "always records `lastPos`". The diagram has `tick(dt)` while the method is described as `tick()`.
11. **Heading convention.** `teleport(x, z, heading)` must face the stop, but the heading formula isn't given. The fishing code uses `atan2(cos, sin)`.
12. **Input edge cases.**
    - Enter or Space on a focused Continue button can fire both click and keydown, so it may advance twice. `continue()` has no mode guard.
    - Dialog focus management is not specified.
    - The order of unfreezing relative to `gamepadControls.supply(f.pads[0])` and the controller's keydown handler decides whether the closing A or Space also makes the player jump.
13. **The bus loophole.** Riding a bus sets `p.onBus` while the mode can stay `'person'` (controllers.js:3795). That would not trip the "not on foot" rule. I believe this from the code, but I haven't confirmed it.
14. **Icon.** "`#i-pin`-style icon" is ambiguous: reuse `#i-pin`, which is the Teleport button's icon, or add a new symbol?
15. **Minor gaps.**
    - The CSS rule to hide the tour line in clean view is redundant, because the existing rules already hide it.
    - The doc doesn't say whether the Tour button may hide in clean view and on touch layouts (`.tool-label` is hidden on touch).
    - The tour isn't added to main.js's live-change snapshot, which golf is part of.
    - The doc doesn't name a clear-waypoint tool or the call site for split-screen hiding; `showSplit` is the likely place.
16. **Unknown from the doc.** The actual card texts are only outlined, and accuracy rests on "facts the person writing it can check".
