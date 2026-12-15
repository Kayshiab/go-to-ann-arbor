# Goldfish A: comprehension (round 2, 2026-12-10, agent: general-purpose)

Sources read: the design doc, plus the parts of the files it names: `Web/js/main.js`, `city-config.js`, `city-map.js`, `controllers.js`, `gamepad-controls.js`, `the-cube.js`, `diag-m.js`, `golf-play.js`, `art-places.js`, `city-geodata.js` (checked with a script), `Web/index.html`, `Web/css/style.css`, `Web/lamp-game.js`, `Web/lamp.js`, `releases.json`, `APP.md` (section headers and the Flow and Look lines), `CLAUDE.md` (only the rules the doc cites) and `Assets/Tools/check-js.sh`. I did not open `docs/egm/`.

## 1. What the document is trying to accomplish

The game models the University of Michigan campus in detail, but nothing in the game explains the buildings. Their stories are only in code comments. The doc proposes a **guided walking tour** of 8 landmarks in a fixed order, aimed at UM students:

1. Union
2. Cube
3. UMMA
4. Diag M
5. League
6. Burton Tower
7. Hill Auditorium
8. Michigan Theater

When the player arrives at each stop, a card shows 3 to 4 sentences of traditions first and history second. The tour is meant to be something you finish, with saved progress and a completion badge.

The doc also records these product decisions:
- The audience is students.
- The tour is on foot only.
- The order is fixed so that cards can refer back to earlier ones.
- Michigan Stadium and Rackham are left out.
- The tour belongs to the first player only in split screen.
- Distances are shown in feet.
- There is no 3D beacon and no "do the tradition" interaction.

## 2. How the system works today (checked against the code)

- **Activity pattern.** `main.js` builds `GolfPlay` and `FishingPlay` with a tools object (`scene, cm, cameraSystem, notice, soundOn, onChange`, around lines 1238–1242). It calls `golf.update(dt)` and `fishing.update(dt)` each frame (around 3509) and `quit()` in `resetGame()` (around 1891). Their `dispose()` is called from the live-reload `dispose` (around 4029). The tour copies this pattern.
- **Modes.**
  - `selectMode(mode)` (around 1831) calls `controllerManager.setMode`.
  - `travelBy` (key 1 to 5) has the eject, parachute and go-to-start behaviour the doc describes.
  - The Teleport menu calls `selectMode('person')` for `loc.foot` places, confirming the doc's claim.
- **Teleport.** `teleportTo(x, z, heading, lookUp)` (around 2903):
  - It calls `controllerManager.teleportActiveTo`, which takes the player off a bus and resets input.
  - It sets `mapSystem.waypoint = null`.
  - The heading convention is `atan2(tx-x, tz-z)`, the same as `view()` in `city-config.js` (around line 460).
  - `TELEPORT_LOCATIONS.union = view(648,470,…)` and `.theater = view(541,40,…)`, matching the doc.
- **Waypoint.** `CityMapSystem.waypoint` is a plain `{x, z, name}` field. `update()` sets it to null when the active entity is within 25 m and the full map is closed (`city-map.js` around 1551–1553). This confirms the auto-clear the doc works around.
- **Map freeze.** The map's `onToggle` does `resetInput()`, `keysSuspended`, `touchControls.setEnabled` and `gamepadControls.setEnabled` (around 2924–2936). The global key handlers (around 2746 and 2987) each check `mapSystem.isFullMapOpen`. This matches the doc's reason for not reusing the map's freeze.
- **Input.**
  - `controllers.js` listens on `window` for `keydown`/`keyup` without capture.
  - Lamp adds capture-phase window listeners (`lamp-game.js:534`, `lamp.js:921`, the Xbox pad-to-key bridge). These are registered before the tour's and will still run.
  - `main.js` passes `keyboard: false` to Lamp, so keyboard keys are not merged into `f.pads[0]`. This means Enter or Space cannot also show up as pad A.
  - `BUTTON.A` and `f.pads[0].pressed` exist; View already uses the press edge (around 3572).
- **Coordinates and data.**
  - `CUBE_AT = {535.3, 416.2}` is exported.
  - `AT = {839.5, 300.5}` in `diag-m.js` is not exported. That is fine, because the doc hardcodes the values.
  - `GEO.landmarks` is an object keyed by name, each entry holding a `ring`.
- **HUD.**
  - `#hud-location` sits in `header.hud.hud-top-left`.
  - `#hud-toolbar` sits in `.hud-top-right`. The order there is `#btn-teleport` (`#i-pin`), `#btn-open-map`, then a `toolbar-divider`.
  - Clean view hides `.toolbar > :not(#btn-toggle-hud)` with `display: none`, and sets the other HUDs' opacity to 0.
  - Per-element `[hidden]{display:none}` overrides are an existing pattern in the CSS.
- **Process files.**
  - `releases.json` is an array of `{lines, date}` with the newest first.
  - `CLAUDE.md` requires keeping `APP.md` up to date and adding release notes.
  - `APP.md` has `## Code`, `## Easy to change`, `## Golf`, and "Flow:"/"Look:" lines at the top.
  - `check-js.sh` prints `FAILED <file>`.

## 3. What the feature changes

**New files**
- `Web/js/tour-stops.js`: plain data with no imports.
  - `TOUR_STOPS` holds 8 entries of `{id, title, x, z, text}`.
  - `TOUR_START` is `{648, 470}`.
  - `DONE_CARD` holds the final card.
  - The card texts are written out in the doc and still need a person to fact-check them.
- `Web/js/campus-tour.js`: `class CampusTour`, with all its tools injected through the constructor.
  - It has five modes: `idle`, `walking`, `paused`, `card` and `doneCard`.
  - **Start.** If the player is on a bus, it shows a notice and stops. Otherwise it quits golf and fishing, switches to foot mode, and teleports the player to the drop-off for the next stop (the previous stop's point, or `TOUR_START`).
  - **Walking.** Each frame it checks for a jump of more than 50 m or the player leaving foot mode, which pauses the tour. It then updates "Next: X · N ft", re-arms the waypoint when it has been cleared and the target is more than 25 m away, and opens the card within 12 m.
  - **Paused.** It resumes when the player is on foot within 25 m of the pause point.
  - **Card freeze.**
    - A full-screen backdrop blocks clicks and touches.
    - A capture-phase key swallower blocks keys; Enter and Space press Continue.
    - The gamepad is disabled, with pad A pressing Continue.
    - A 300 ms guard stops one press from skipping two cards.
  - **Saving.** It saves `{v: 1, next, done}`, validated on load.
- `Web/index.html`:
  - an `#i-tour` flag icon;
  - `#btn-tour` with a ✓ badge after `#btn-open-map`;
  - `#hud-tour-line` under `#hud-location`;
  - `#tour-backdrop` containing a `#tour-card` dialog.
- `Web/css/style.css`: styles for the line, the badge, the backdrop and the card, plus `[hidden]` overrides.
- `Web/js/main.js`:
  - imports the two modules and builds `tour` with the tools listed in the doc;
  - wires the button and Continue;
  - in the frame, checks pad A while a card is open and calls `tour.tick()` when split screen is off;
  - adds hooks in `resetGame`, `showSplit` (stop the tour and hide the button) and `dispose`.
- `APP.md`: a new `## Campus tour` section, plus entries in Code, Easy to change, Look and Flow.
- `releases.json`: a new entry with two lines.

The doc lists these as unchanged: `city-map.js`, `controllers.js`, Lamp files, and credits.

## Checks I ran, and where the doc is wrong, unclear or incomplete

**Checked and correct**
- The 8 coordinates match their stated sources.
- The 5 "6 m outside" points are each exactly 6.0 m from their own building's ring.
- The legs come out as 91, 138, 203, 219, 97, 74 and 196 m, about 1,017 m in total, matching the doc.

**Problems found**

1. **"Every point lies outside every landmark footprint" is false as written.**
   - The Diag M point is inside the `The Diag` ring.
   - The Burton point is inside the `Ingalls Mall` ring.
   - Both rings are open areas (`h: null`), so the intent is probably "outside every *building*". The re-check rule in §4 ("test each against every landmark ring") would fail if someone ran it literally. The wording should change to name buildings only.
2. **The drop-off is not always "known open ground."**
   - The Cube's standing point is the Cube's centre, and the Cube has a collider (`the-cube.js` comment; `CUBE_FOOTPRINT ±2 m`). Resuming toward stop 3 teleports the player into the Cube.
   - No existing teleport goes there. The `main.js` comment "the Cube, to push it" is stale: `TELEPORT_LOCATIONS` has no cube entry.
   - What `teleportActiveTo` does for a person placed inside a collider is unknown.
   - Resuming toward stop 5 also drops the player *onto* the Diag M, which contradicts card 4's "Walk around it".
3. **`lastOk = p` is ambiguous and probably a trap.**
   - `p` is `cm.entities.person.position`, a live vector. Storing the reference means the jump distance is always 0, so the 50 m jump rule never fires.
   - `pausePoint = lastOk` would then also follow the player.
   - The State list says `{x, z}`. The doc should say to copy the values.
4. **Walking tick after `pause()`.** The doc does not say whether to return after calling `pause()` in step 2. Read literally, steps 4 and 5 still run, so the line is overwritten and `arrive()` could fire, which breaks "a teleport next to a stop pauses rather than counts".
5. **"Record that the done card comes next" has no state field.**
   - None is listed in State. `continue()` must tell stop 8's card apart from other cards, and how it does that is unspecified.
   - Related: at stop 8 the save still holds `next: 7, done: false`. Reloading on stop 8's card therefore loses that stop. This contradicts "reloading on a card loses nothing".
6. **The gamepad freeze has a gap.**
   - `championPad(f.pads[0])` runs every frame unless the full map is open, and d-pad UP starts a landmark flyover whenever `viewLandmark` is set. `viewLandmark` is set when the player stands at a named landmark, which is exactly where the tour stops are.
   - `gamepadControls.setEnabled(false)` does not cover this. The doc's "nothing reaches the game" claim needs a `tour.cardOpen` guard there, or an explicit decision to accept it.
7. **Waypoint ownership is partly at odds with the doc.**
   - "If the player set their own waypoint, the tour leaves it alone" does not hold at start, because `teleportTo` always clears the waypoint.
   - On resume from pause, the waypoint aimed at the pause point stays until the map's own 25 m clear removes it. This likely works because both radii are 25 m, but the doc does not say so.
8. **Smaller unknowns.**
   - The capture listener is added after Lamp's capture listeners, which still run. This looks harmless: the Xbox bridge re-dispatches a named Enter that the tour then catches. It should be stated, though.
   - `tick` runs before `controllerManager.update` in the frame, so distances lag one frame. This is fine but not mentioned.
   - Live reload: it is unclear whether a tour-set waypoint survives `mapSystem.release()`.
   - The CSS descriptions are loose ("faint dark tint", "styled like the toolbar's buttons").
   - The Hill point is described as "west side so it isn't on top of Burton's point", but the table justifies it as "facing the Theater".

**Overall:** the intent, scope, decisions and how it fits with existing systems are clear enough for a fresh agent to implement from. Items 1–5 should be fixed in the doc before implementation, because each one, taken literally, gives wrong behaviour. Item 6 is a real gap in the freeze promise.
