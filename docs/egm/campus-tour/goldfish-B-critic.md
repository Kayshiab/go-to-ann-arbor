# Goldfish B: critic (round 1, 2026-12-10, agent: general-purpose)

## Critique of `docs/designs/campus-tour.md`

I checked this against `main.js`, `controllers.js`, `city-map.js`, `gamepad-controls.js`, `city-config.js`, `city-geodata.js`, `the-cube.js`, `diag-m.js`, `art-places.js`, `burton-bells.js`, `golf-play.js`, `index.html`, `style.css`, `lamp-game.js`, `APP.md`, `CLAUDE.md` and `releases.json`. I ran the doc's own coordinates through the footprint rings in `city-geodata.js`.

### A. Problems that break the feature as written

1. **The first drop-off point is inside the Michigan Union.**
   - The Union's footprint runs x 523.7–603.2, z 456.3–538.2.
   - The stop-1 rule ("40 m from the Union's point on the side away from the Cube") gives (536.2, 490.5). That point is inside the footprint.
   - `findTeleportPosition` will move the player somewhere the doc doesn't predict, maybe the far side of an 80 m building. The tour's very first moment is broken.

2. **The Hill Auditorium drop-off is also inside the building.**
   - Hill's standing point is deliberately on the west side, facing the Theater. Burton is to the east.
   - So the point 40 m short of Hill on the Burton→Hill line is (776.4, 33.5), which is inside Hill (x 742.5–795.5, z 27.8–81.7).
   - That walk also has to go around a 53 m building, so the "74 m" leg is longer than stated.

3. **The Cube drop-off (used when resuming at stop 2) sits against the Union wall.**
   - The Union→Cube leg is only 34.3 m, shorter than the 40 m drop distance.
   - The drop lands 5.7 m behind the Union's point, about 0.3 m from the wall. The player's radius is 0.48 m, so the teleport has to nudge them somewhere.
   - The doc never handles a leg shorter than the drop distance.

4. **The rule for where each standing point goes contradicts itself.**
   - The plan says the point is "on the side facing the stop you walk in from".
   - The Union has no previous stop, yet its point "faces the Cube", which is the next stop.
   - Hill's point faces the Theater, also the next stop.
   - A fresh implementer can't reproduce or fix the table. There is no script or method for the "6 m outside" computation, and the coordinates are hard-coded against generated geodata that `CLAUDE.md` says gets regenerated.

5. **The pause-point guide disappears the moment it is set, in the most common pause.**
   - `CityMapSystem.update()` (city-map.js:1551-1553) clears the waypoint whenever the player is within 25 m of it.
   - Getting into a vehicle pauses the tour at the player's own position, 0 m from the pause point. The next map update deletes the waypoint.
   - The tour only sets the waypoint again when a leg starts or the tour resumes, so a paused player has no route back.
   - The same rule removes the route to every stop for the last 13 m (from 25 m down to the 12 m arrival radius).
   - The claim that reusing the waypoint "needs no change to `city-map.js`" is false in practice.

6. **"Frozen exactly as the full map freezes them" is false.**
   - The map's freeze is only partly the four lines in `onToggle`. The rest is `mapSystem.isFullMapOpen` checks spread through `main.js`:
     - the global keydown handler (line 2990) for 1–5, F, V, H, N, R, B, G and L;
     - `getInOrOut`;
     - the touch callbacks for horn, tow and siren;
     - `championPad`;
     - the tow and siren checks.
   - With the card open, pressing 2 or F still changes vehicle. Mode buttons, Teleport, Map and Reset in the toolbar all still work.
   - The doc doesn't say the card blocks any of these, or what the tour does when the mode or position changes while it is in the `card` state. `tick()` does nothing in that state.

7. **The map and the card fight over the same input flags.**
   - The gamepad's Menu button and the Map button still open the full map while the card is up.
   - Closing the map runs `onToggle(false)`, which turns keys, touch and gamepad back on while the card is still showing.
   - There is no reference count or owner for the freeze.

8. **Enter or Space can fire Continue twice.**
   - The plan adds a global keydown listener and a click handler on the `<button>`.
   - If the Continue button has focus, which an `aria-modal` dialog should give it, Enter fires the keydown and the browser also fires a click. That calls `continue()` twice and skips a card or the done card.
   - The doc says nothing about focus, `preventDefault`, or ignoring repeat presses.
   - The order of listeners also matters. If the tour's handler runs before the controller's, unfreezing inside it can let the same Space press reach the controller as a jump.

9. **`toFoot()` = `travelBy('person')` is the wrong tool, and the doc's description of it is wrong.**
   - If the person entity is more than 40 m away, `travelBy` calls `goToStart('person')`. That teleports to the Diag start and calls `savePlayerState()` before the tour's own teleport: two teleports and a save.
   - Out of a moving car it takes the `exitJump` path, so the player is "thrown" out and the car keeps rolling (`left.coasting = true`). That contradicts "the vehicle stays where it was".
   - Out of a helicopter in the air it opens a parachute.
   - In a train cab that is moving, `getInOrOut` refuses ("Stop the train to climb down"). The player stays in `car` mode, `teleportActiveTo` swaps the train for their own car, and the first `tick` sees "not on foot" and calls `pause(lastPos)` with `lastPos === null`, so `pausePoint` is null and the waypoint is set from `null.x`.
   - `enterOrExit` also refuses outside town limits.
   - The architecture diagram says `selectMode`. The implementation section says `travelBy`. `toFishingSpot` and the teleport buttons use `selectMode('person')`. Pick one and say why.

10. **The state machine is inconsistent.**
    - The plan says five states. The `mode` enum has four, with no done-card state.
    - `continue()` "calls `unfreezeInput()`" and then shows the done card "(still frozen)". That is a contradiction.
    - With `next` limited to 0–7, `continue()` has no way to tell it is closing the done card.
    - `start()` resets "if `done` and the last run finished", but nothing stores "the last run finished". If the condition is read as just `done`, a finished player's second run loses its progress on every restart. That breaks "Resume tour".
    - Numbering is mixed: the plan uses n = 1..8, the code uses `next` = 0..7, and "Resume tour when `next` is past stop 1" is ambiguous.

11. **The CSS will not hide anything marked `hidden`.**
    - `.tool-btn { display:inline-flex }` overrides the `hidden` attribute. The project's pattern is an explicit `X[hidden] { display:none }` rule per element (`.limit-sign`, `.gauge-nos`, `.car-radio`, `.compact-btn`).
    - The new `.tour-card`, which will be a flex or grid panel, plus the tour line, the ✓ badge and the hidden `#btn-tour` in split screen all need such rules. The doc lists none.
    - As specified, the card may never hide.

### B. Wrong assumptions

- **"A 15-minute walk"**: the person's top speed is 8.2 m/s (`controllers.js:4015`). About 950 m of straight-line legs is 2–4 minutes of movement. The urgency behind the pause design is overstated.
- **The route is street routing, not walking directions.** `findRoute` follows `GEO.roadGraph`, obeys one-way streets, starts from the nearest road junction, and draws "a straight line where the streets don't join". For the Diag, Ingalls Mall and the Cube plaza, the maize line will send students along car streets or straight through buildings. "Enough for 30 to 230 m legs" was never checked.
- **"Standing still on a sidewalk"** while the world runs: traffic can knock people down, police pursuits continue, and buses run. The doc assumes nothing touches a frozen player.
- **Teleporting more than 50 m catches cheating, but other routes stay open.**
  - Riding a bus keeps `activeMode === 'person'` (`onBus`) and moves well under 50 m per frame, so the tour counts it as walking. That is the same loophole the doc rejects for vehicles.
  - Map taps or Teleport-menu arrivals under 50 m away are not caught, and can be chained.
- **"Within 12 m works because each point is hand-chosen."** The points were only checked against the 24 named landmark rings in `GEO.landmarks`. Ordinary buildings, trees, lamp posts and steps were never checked. I could not verify that the Theater point at (559.0, 4.2) is on open ground. It is behind the auditorium's corner, not at the Liberty St marquee the game's own `TELEPORT_LOCATIONS.theater` frames.
- **The standing points miss what the cards talk about.**
  - The Union card is about JFK on "its steps". Those steps are on the State St front (the game's `union` view is from (648, 470)). The tour stands at the north-west back corner.
  - The UMMA card says the sculptures are "out front". Daedalus is at (700, 499), on the far side of the building, about 95 m from the standing point.
- **The Diag M stop leads players onto the M.** The waypoint and arrival point are the M itself, the spot the card says you must not step on before an exam. Either stand beside it or make the card acknowledge it.
- **Units.** The game shows distances in feet (airtime, champion trees) and speed in mph, for US students. The tour line in metres is inconsistent.
- **"Node can load it"**: `CLAUDE.md` says there are no tests. Nothing in the doc uses this, so it is a constraint without a purpose. It also forces `CUBE_AT` and the Diag M's private `AT` to be copied rather than imported, so the copies can drift.

### C. Edge cases not covered

- Starting while golfing, fishing, seated, on a swing, fallen, under a parachute, swimming, or as a bus passenger. `resetGame` quits golf and fishing first; the tour doesn't.
- **Reset game** during a tour or card. `resetGame` moves everyone with `cm.teleportActiveTo`, not `teleportTo`, so the waypoint isn't cleared. It also puts the player in the car. Is the tour stopped, paused, or reset, and is the badge cleared?
- **Hot reload.** Golf and fishing take part in `snapshot()`/`startFrom()`/`dispose()`. The tour doesn't, so a reload during a card can leave the card in the static DOM and input state unclear.
- **Reload with the card open.** Progress is saved only on Continue, so a reload on the done card loses `done` for good.
- **Split screen** turns on and off by itself when a second pad connects or disconnects, and is restored from a snapshot (`state.split`). Only "where split turns on" is mentioned. The doc doesn't say whether the frame calls `tick` while split is drawn.
- **Arrival while the full map is open, or a teleport into a pause while the map is open.** The order of map events against `tick` is undefined.
- **The player sets their own waypoint mid-leg.** The doc says the tour "sets it again at each of those moments", but there is no hook for this and nothing checks for it.
- **`stop()` "clears the waypoint only if the tour set it"**, but the constructor has no clear or read function for the waypoint. Identity tracking isn't specified.
- **Pressing Tour while it's running stops the tour** with no confirmation. The button's label and badge while running ("Stop tour"?) are never defined.
- **A teleport that fails** (`findTeleportPosition` returns null): the player isn't moved, and the doc doesn't use the `destination` that `teleportTo` returns.
- **Gamepad A**: where in the frame it is polled, compared with `gamepadControls.update()`, isn't specified. Holding A while the card closes could reach the controller as a jump.
- **No heading convention.** "Facing the stop" needs heading = atan2(dx, dz), with 0 facing +z, as described in `city-config.js`.
- **`load('tour')` validation** isn't defined (must `next` be an integer from 0 to 7?). There is no version field, unlike `player` (version 2).

### D. UX and layout gaps

- The Tour button reuses `#i-pin`, the same icon as the Teleport button right next to it. At ≤1080 px and on touch (`.tool-label { display:none }`) they look identical. "Tour" vs "Resume tour" is then invisible too.
- At 360 px on touch the toolbar is a fixed 194 px with wrapping, so another button adds a row. This wasn't considered.
- Clean view hides every toolbar button except the HUD toggle, so the tour can't be stopped there, and the line and minimap are hidden too. The card still pops up. That may be intended, but it isn't argued.
- Control hints (`renderControlHints`) will still show "Space: Jump" and "A: Jump" while the card is open.
- The card's focus handling, focus trap, and `aria-live` for the tour line are missing.
- The tour line's text length ("Museum of Art (UMMA)") at phone widths isn't covered.
- `notice` is passed into the constructor and never used. The plan says the paused line "names the place to walk back to", but the implementation's string, "Tour paused: walk back to resume", does not.
- The diagram says `tick(dt)`; the implementation says `tick()`.

### E. Things that should have been considered

- **The content is the feature, and the doc doesn't include it.** There are eight one-line topic notes and no actual text. `DONE_CARD` has no content at all. The doc also doesn't say who writes the text, checks it, or approves it.
- **Fact risks.** "Hill: commencement" is shaky; the main spring commencement is at the stadium. The Burton card is fine only if it avoids game claims, since `burton-bells.js` rings only under "Now", from 9:15 to 21:00.
- **Sources.** `CLAUDE.md` requires a new data source to go into `credits.json` and the README's Credits section. The doc doesn't decide whether the history sources count.
- **No verification plan.** `CLAUDE.md` says there are no tests and to verify by running the game and `Assets/Tools/check-js.sh`. The doc has no manual test script or acceptance criteria.
- **No `## Campus tour` section in `APP.md`**, unlike the existing `## Golf` section, which documents golf the same way.
- **`releases.json`** dates are ISO timestamps (`2026-11-12T18:05:24Z`), not just "today's date".
- **A safer drop-off rule.** Use a hand-authored drop point per stop, or check against footprints.
- **One owner for input freezing** shared by the map and the card. The doc should also say whether the card blocks the toolbar and the bottom mode buttons.

### What I could not verify
- Where the person entity sits while riding, which determines when `travelBy` takes its >40 m path.
- The Lamp hot-reload behaviour for static DOM.
- The order of keydown listeners.
- Whether the standing points clear non-landmark buildings, trees and props.
- Whether the history facts in the cards are accurate.

I did not read `docs/egm/`, as instructed.
