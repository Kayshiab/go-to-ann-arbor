# Goldfish A: comprehension (round 3, 2026-12-10, agent: general-purpose)

## Goldfish comprehension report: `docs/designs/campus-tour.md`

I read the whole doc and checked its claims against the files it names: `main.js`, `city-config.js`, `the-cube.js`, `diag-m.js`, `city-map.js`, `controllers.js`, `golf-play.js`, `fishing-play.js`, `gamepad-controls.js`, `index.html`, `style.css`, `releases.json`, `check-js.sh`, the `APP.md` headings, the `CLAUDE.md` rules it cites, and `GEO.landmarks` in `city-geodata.js`.

### 1. What the document is trying to accomplish

The game models the University of Michigan campus in detail, but nothing in the game explains what the landmarks are. The stories exist only in code comments. The doc adds a **guided walking tour of 8 campus landmarks in a fixed order**, aimed at UM students:

- **Order:** Union → Cube → UMMA → Diag M → League → Burton Tower → Hill Auditorium → Michigan Theater.
- **Stop cards:** arriving on foot at each stop opens a card of 3–4 sentences, traditions and lore first, then history.
- **Fixed order is required:** later cards refer to earlier ones (for example, the League card refers back to the Union's side door).
- **Progress:** saved across reloads, with a ✓ badge once the tour is finished.
- **Scope decisions:**
  - on foot only; a bus counts as a vehicle;
  - first player only in split screen;
  - no Michigan Stadium and no Rackham;
  - no 3D beacons;
  - no change to the map's street-only routing, which is listed as a known limitation.

### 2. How the system currently works (verified)

**Activity pattern**
- `main.js` builds `GolfPlay` and `FishingPlay` with an object of tools passed into the constructor (lines 1238–1242).
- It calls `golf.update(dt)` and `fishing.update(dt)` every frame (lines 3509–3510).
- Both classes have `.active`, `.quit()` and `.dispose()`.
- `resetGame()` quits golf and fishing (lines 1896–1897).
- The live-reload `dispose()` at line 4029 disposes golf and fishing.

**Teleport**
- `teleportTo(x, z, heading, lookUp)` (line 2903) calls `controllerManager.teleportActiveTo` and returns where the player actually landed.
- It also resets touch and gamepad input, and sets `mapSystem.waypoint = null`. The doc relies on both the return value and the waypoint clear, correctly.
- `toFishingSpot` already uses the pattern "`selectMode('person')`, then `teleportTo`" (line 2944). The Teleport menu does the same when a location has `foot` set.

**Teleport views and the heading rule**
- `TELEPORT_LOCATIONS` in `city-config.js` includes `union: view(648, 470, 597, 494, 3)` and `theater: view(541, 40, 523, 20, 2.5)`.
- `view()` computes heading as `atan2(tx - x, tz - z)`, the rule the doc reuses.

**Source points the doc copies**
- `CUBE_AT = {x: 535.3, z: 416.2}` (`the-cube.js:20`).
- The Diag M's `AT = {x: 839.5, z: 300.5}` (`diag-m.js:8`). It is not exported, so the doc copies the number.

**Map waypoint**
- `mapSystem.waypoint` is a plain `{x, z, name}` object.
- `CityMapSystem.update()` removes it once the active player is within 25 m (`city-map.js:1551–1553`). This does not happen while the full map is open.
- In `main.js`, `mapSystem.update()` runs later in the frame than golf and fishing (line 3699). On Xbox it runs only on `radarTick`.

**Full-map freeze**
- The full map's `onToggle` (lines 2926–2931) resets input, sets `keysSuspended`, and disables touch and gamepad controls.
- Many handlers also check `isFullMapOpen` directly. This is consistent with the doc's argument that the map's four-line freeze is not enough on its own.

**Player state**
- `cm.activeMode`, `cm.entities.person.onBus`, and `controllerManager.resetInput()` exist.
- `gamepadControls.setEnabled()` exists (`gamepad-controls.js:189`).
- `save` and `load` come from `../lamp-game.js`.

**Page and styles**
- The toolbar lives inside `.hud-top-right`. The order is `btn-teleport`, `btn-open-map`, then a `toolbar-divider`, so the doc's insertion point exists.
- `#hud-location` is the only child of `<header class="hud hud-top-left">`.
- Clean view hides toolbar buttons with `body.hud-minimized .toolbar > :not(#btn-toggle-hud) { display: none }`.
- Clean view also sets **`opacity: 0` on `.hud:not(.hud-top-right)` itself**, with `pointer-events: none` on it and its children.
- The project uses per-element `[hidden] { display: none }` overrides, as the doc says.

**Other files**
- `releases.json` is an array of `{lines, date}`, newest first.
- `check-js.sh` prints `FAILED <file>` when a syntax check fails.
- `APP.md` has `## Code`, `## Easy to change`, `## Golf`, and "Flow" and "Look" lines near the top.

**Geometry check (I ran it against `GEO.landmarks`)**
- Every standing point and drop-off is outside every building ring that has a height. Union, UMMA, League, Burton and Hill are each exactly 6.0 m from their own building.
- The Diag M point and its drop-off fall inside "The Diag" (`h=null`); Burton's point falls inside "Ingalls Mall" (`h=null`). The doc says this is intended.
- The legs come out to 91 / 138 / 203 / 219 / 97 / 74 / 196 m, about 1,017 m in total, matching the doc.
- The Union start view (648, 470) is 41 m from the Union stop.
- The nearest landmark to (648, 470) is UMMA, which supports the doc's "Museum of Art" location-label example.

### 3. What changes the feature introduces

**New `Web/js/tour-stops.js`**
- Pure data with no imports: `TOUR_STOPS` (8 entries of `{id, title, x, z, drop, text}`), `TOUR_START = {x: 648, z: 470}`, and `DONE_CARD`.
- Drop-offs:
  - For buildings, `drop` equals the standing point.
  - For the Cube and the M, `drop` is 6 m toward the next stop: (541.3, 416.2) and (840.8, 294.6).
  - The Theater's `drop` is unused.
- Card texts are given in the doc and need a person to fact-check them.

**New `Web/js/campus-tour.js`: `class CampusTour`**
- Five modes: `idle`, `walking`, `paused`, `card`, `doneCard`.
- Constants: arrive at 12 m, resume within 25 m, pause on a jump over 50 m, route auto-clear at 25 m, a 300 ms guard against double presses on Continue, and a feet conversion.
- Starting: refuse if on a bus. Otherwise quit golf and fishing, call `selectMode('person')`, and teleport to the previous stop's `drop` (or `TOUR_START`), facing the stop.
- While walking: pause if not on foot or the player moved more than 50 m in a frame. Otherwise show "Next: X · N ft", and open the card within 12 m.
- When a card opens, `next` advances (or `done` is set and `next` resets to 0) and `{v: 1, nextId, done}` is saved by stop id.
- Card freeze: a full-screen backdrop, a capture-phase key listener on `window` that swallows every key (Enter and Space press Continue), and the gamepad disabled while still reading A on its press edge.
- Waypoint: a four-rule `ensureWaypoint` that re-sets the map waypoint after the map's 25 m auto-clear and detects the player pressing Clear route.

**`Web/index.html`**
- A new `i-tour` flag icon.
- `#btn-tour` after the Map button, with a hidden ✓ `.tour-done` badge.
- `#hud-tour-line` after `#hud-location`.
- `#tour-backdrop` containing `#tour-card` (step label, `h2`, text, Continue).

**`Web/css/style.css`**
- Styles for the tour line, badge, backdrop and card.
- `[hidden]` overrides for the new elements.
- The clean-view selector becomes `:not(#btn-toggle-hud):not(#btn-tour)`.
- A rule keeping `#hud-tour-line` at full opacity in clean view.

**`Web/js/main.js`**
- Imports the two modules, builds the tour after `mapSystem`, `teleportTo` and `toFishingSpot` exist, and calls `restore()`.
- Wires the button and Continue clicks.
- After the golf and fishing updates each frame: press Continue on pad A while a card is open, then call `tour.tick()` unless split screen is drawn.
- `resetGame` calls `tour.onReset()`.
- `showSplit` stops the tour and hides the button when split screen turns on, and shows it again when it turns off.
- Live reload calls `tour.dispose()`.

**Not changed:** `city-map.js`, `controllers.js`, and the Lamp-owned files.

**Also changed:** `APP.md` gets a `## Campus tour` section and additions to Code, Easy to change, Look and Flow. `releases.json` gets two release lines.

**Verification:** run `check-js.sh` and a manual 14-step playtest checklist. There are no automated tests.

### Problems, ambiguities and unknowns

1. **The clean-view tour line cannot work as written.** In clean view, `body.hud-minimized .hud:not(.hud-top-right)` sets `opacity: 0` on the `.hud-top-left` header itself (`style.css:321`). The tour line is placed inside that header. A child cannot override its parent's opacity, so the "full opacity" rule for `#hud-tour-line` would still leave it invisible. The pointer-events and `translateY` rules on the parent also apply. Touch players start in clean view, so the doc's stated goal of keeping the tour visible on phones fails. The line has to sit outside `.hud-top-left`, or the parent rule has to change.
2. **`placeLabel` is passed in but never used.** It appears in the constructor tools, the `main.js` wiring and the diagram, yet the paused line deliberately avoids the location label and no method calls it. It looks like a leftover dependency.
3. **`start()` does not say to clear `myWaypoint`, but a later note says it does.** The note after `ensureWaypoint` says "`start()` and a leg change set `myWaypoint = null`", but `start()`'s numbered steps never include it. The implementer has to infer the step.
4. **The UI and save contracts are underspecified:**
   - what `stop()` saves (presumably the same `{v, nextId, done}`);
   - when `ui.button(label, done)` is called (after `arrive`, `restore`, `start` and `stop`?) and what `done` controls (the ✓ `hidden` state);
   - who sets the card's Continue button text back from "Finish" to "Continue";
   - how `ui.showCard` knows it is showing the done card rather than a stop card.
5. **Teleports under 50 m are not caught.** A map tap that lands under 50 m away is treated as walking, so it can count an arrival. The "Teleport mid-leg: pauses" check only holds for longer jumps. This may be acceptable, but the doc does not say so.
6. **The Clear-route detection depends on frame order, which the doc never discusses.** The map's auto-clear runs in `mapSystem.update()`, after `tour.tick()` in the frame, and on Xbox only on `radarTick`. A player who triggers the auto-clear at about 24.9 m and then moves out past 25 m could be misread as having pressed Clear route. This is a small edge case.
7. **`selectMode('person')` from a moving vehicle is not verified.** The doc rejects `travelBy` because it "leaves the car rolling", and asserts that `selectMode` "leaves any vehicle where it was". `controllers.js` `setMode('person')` only sets `leftEmpty` and places the person beside the vehicle. I could not confirm that a moving car's or an airborne helicopter's motion is stopped. The person is teleported right away, so this only matters for the abandoned vehicle.
8. **The freeze leaves known gaps.** `championPad(f.pads[0])` still runs under the card because it is gated only on `isFullMapOpen`. Touch controls are not disabled; only the backdrop blocks taps. The doc lists most of these as out of scope, but `championPad` is not named.
9. **"Footprint" means OSM landmark rings, not collision geometry.** The doc validates points against `GEO.landmarks` rings, which I confirmed. Whether those match the game's collision footprints is unknown. The doc does rely on `teleport()` returning the actual landing point, which mitigates this.
10. **Fact-checking is an open gate.** The card texts need human fact-checking, including the Diag M year, "one of the largest" carillons, the Theater's 1979 rescue and the League's founding story. The doc says so but names no owner.
11. **Small points:**
    - The diagram says "8 stops", while the text says nothing hard-codes 8.
    - `aria-label` on the button overrides the badge's own `aria-label`.
    - The `releases.json` date format matches the existing entries.

### Verdict on comprehension

The intent, the current-system assumptions and the change list are clear and mostly accurate. Coordinates, distances, insertion points and API names all check out against the code. Item 1 (the clean-view parent opacity) is a real design defect. Items 2–4 are gaps that a fresh implementer would have to guess at.
