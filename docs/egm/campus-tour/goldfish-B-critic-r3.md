# Goldfish B: critic (round 3, 2026-12-10, agent: general-purpose)

## Critique of docs/designs/campus-tour.md

I read the design doc, CLAUDE.md, APP.md (headers, Look/Flow lines, Golf section), and the relevant parts of `main.js`, `city-map.js`, `controllers.js`, `city-config.js`, `the-cube.js`, `diag-m.js`, `burton-bells.js`, `art-places.js`, `golf-play.js`, `fishing-play.js`, `gamepad-controls.js`, `lamp-game.js`, `index.html` and `style.css`. I also ran the stop coordinates against `GEO.landmarks` and `GEO.roads`. Line numbers below refer to the current files.

---

### A. Defects that will break as specified

**1. The tour line will not show in clean view. This is the phone case the doc says the rule exists for.**
- `style.css:321` sets `body.hud-minimized .hud:not(.hud-top-right) { opacity: 0 }` on the whole `<header class="hud hud-top-left">`.
- Opacity multiplies down to children, so "a rule that keeps `#hud-tour-line` at full opacity" can't bring a child of an opacity-0 parent back.
- The parent also gets `pointer-events:none` and `translateY(-10px)`.
- The file already does this correctly for the wanted stars (`style.css:1819-1820`): it raises the parent with `:has(...)` and hides the parent's other children. The doc missed that example.
- Verification step 2.12 will fail.

**2. When the player gets into a vehicle, the route keeps pointing at the stop, not back to the pause point.**
- `pause()` sets `myWaypoint = null` (§4). A pause caused by getting into a car or bike doesn't teleport, so `mapSystem.waypoint` still holds the tour's old object, aimed at the stop.
- On the next `ensureWaypoint(pausePoint)`:
  - Rule 1 fails, because `w !== myWaypoint` (now null).
  - Rules 2 and 3 need `w` to be null.
  - Rule 4 needs `w` to be null.
- So the stale stop route is treated as the player's own waypoint and left alone. The player is told "walk back to the route marker" while the maize line leads to the stop.
- §2 says the opposite ("the tour paused or resumed → the tour replaces it"), so §2 and §4 contradict each other.
- Knock-on effects:
  - `stop()` won't clear that leftover route, because `get() !== myWaypoint`.
  - The same leftover survives Reset game and split screen.
- Verification step 2.4 ("Drive away and the route back appears") will fail.

**3. The "player cleared the route" guess has false positives that switch guidance off for the whole leg.**
- Rule 2 marks `userCleared` whenever the waypoint vanishes while the player is more than 25 m away and `myWaypoint` is not null. Cases where this misfires:
  - **The player reaches their own waypoint.** They set a route (right-click, search or gamepad mark, `city-map.js:948, 998, 1152`) and walk to it. The map auto-clears it, while `myWaypoint` still holds the tour's earlier object, so it counts as the player pressing Clear route.
  - **Order within a frame.** `tour.tick()` runs before `controllerManager.update` and well before `mapSystem.update()` (`main.js:3509` vs `3699`). The map clears the route at under 25 m in frame N. If by the tour's tick in frame N+1 the player is back over 25 m (grazing the circle, a slow frame, a car at speed while paused), it counts as the player clearing it.
  - **Xbox.** The map only updates on `radarTick` (`main.js:3699`), which widens the window above.
- The rule needs some slack between the clear and re-set distances (hysteresis), or a real "cleared by player" signal from `city-map.js`. The doc puts `city-map.js` off-limits without weighing that trade.

**4. Holding Enter or Space skips cards, which contradicts the 300 ms guard's stated purpose.**
- The capture listener calls `continue()` on every Enter/Space keydown, including auto-repeat.
- Holding Enter for about 0.6 s on stop 8 goes from card → done card → tour stopped.
- The doc puts "auto-repeat of a held key" out of scope while also claiming "one press can't skip two cards". The fix is a one-word `e.repeat` check.

**5. `ui.showCard(step, title, text)` has no way to change the button text.**
- The done card must read "Finish", but the UI contract only carries step, title and text, and the markup hard-codes "Continue".

**6. On phones, the normal way of arriving leaves the player walking under the card.**
- Players arrive with a thumb on the stick. The backdrop can't capture a touch that started earlier, and `freezePad` doesn't call `touchControls.setEnabled(false)`, which the map's own freeze does (`main.js:2930`).
- Reading a 3-4 sentence card takes 15-30 s, so the player can walk tens of metres. That can be into State Street or Liberty, or more than 50 m, which pauses the tour as a "jump" the moment they press Continue.
- The doc files "a held touch stick" under out of scope. But it names phones as a key audience, and this is their ordinary flow, not an edge case.

---

### B. Faulty assumptions

**7. "Every point lies outside every building footprint" was checked only against `GEO.landmarks`.**
- That is 24 named landmarks (and it is an object keyed by name, not an array).
- The doc never shows that these are what collision or teleport placement uses. I didn't confirm what they use, so treat it as unknown.
- I confirmed all 11 points (8 stops, `TOUR_START`, 2 drops) are outside the height-bearing landmark rings. The Union, UMMA, League, Burton and Hill points are each exactly 6.0 m from their ring.
- Nothing shows they are clear of other campus buildings, trees, benches or parked cars.

**8. `teleport()` may not move the player at all.**
- `findTeleportPosition` keeps the old position if no clear spot fits (`controllers.js:861-862`) and checks against the other vehicles and camera clearance.
- `start()` would then record `lastOk` wherever the player already was (possibly across town) and start walking. The doc says it records where the player landed but never considers "didn't move".

**9. The legs are not walkable in straight lines.**
- Burton → Hill runs about 39 m through Hill Auditorium. The Hill point was deliberately put on Hill's west side, so the player starts east of the building and has to walk around it.
- Hill → Theater runs about 39 m through the Bell Tower Hotel landmark.
- So the quoted legs ("74 m", 1,000 m total) understate the walk, and the straight-line "Next: Hill · 240 ft" points into a wall.
- The doc covers street routing but never checks the straight-line legs against buildings.

**10. "Acceptable for a player standing still on a sidewalk" while the card is open.**
- Nothing makes the player be on a sidewalk; arrival is anywhere within 12 m. Distances from the stop points to the nearest road edge:

| Point | Nearest road | Distance to its edge |
|---|---|---|
| Theater | E Liberty (14.3 m wide) | 1.9 m |
| Hill | S Thayer | 5.6 m |
| `TOUR_START` | S State | 9.1 m |

- The 12 m circles at the Theater and Hill reach into the roadway, so the card can open mid-crossing and freeze the player in traffic while "the world keeps running".

**11. "For the Cube and the Diag M, which are solid objects".**
- The Diag M is a flat inlay with no collision (`diag-m.js`). The reasoning is wrong, even though the 6 m offset is harmless.

**12. "Nothing reaches the game" from the key listener.**
- Two capture-phase window listeners are registered before the tour's and so always run first:
  - `lamp.js:921-922` `padKey`, the Xbox key bridge;
  - `lamp-game.js:534`.
- The Xbox is a stated target platform (APP.md: "played on the Xbox too"), so putting "Xbox key bridging" out of scope excludes a supported platform.
- On the Xbox, A arrives both as an Enter keydown or click on the focused Continue button and as `f.pads[0]` A. The 300 ms guard probably absorbs the double press, but the doc never reasons about it.

**13. "The toolbar, the mode buttons … can't be pressed" and the backdrop `z-index` sits "above the popovers".**
- The Teleport, Reset and Quality popovers are native `popover` elements in the browser's top layer, which ignores `z-index`.
- If one is open when the card appears, its items stay clickable: the player can teleport or reset under the card.
- Teleporting under the card isn't caught until after Continue, because `tick` returns at once in card mode.

**14. The gamepad freeze doesn't cover the flyover button.**
- `championPad(f.pads[0])` still runs while the card is open (`main.js:3506`), and every tour stop is a landmark with "T to view".
- The pad's flyover button starts a landmark flyover under the card. It isn't in the doc's list of uncovered pad buttons.
- With two pads, `VIEW` still toggles split screen under the card. That is handled by stopping the tour, but it isn't mentioned.

**15. `selectMode('person')` "leaves any vehicle where it was".**
- From a helicopter in the air it leaves an empty helicopter where it was. The same applies to a kayak mid-river, a train cab, or a car with a boat in tow.
- The player's car can be stranded kilometres away. Pressing 2 later goes through `travelBy`'s "not close → goToStart", which the doc never discusses.
- The Teleport menu does the same today, but only for `foot` places. The tour makes it the default path from anywhere.

**16. Treating the Teleport menu's `selectMode` path as the safe one.**
- `toFoot` doesn't clear `p.sitting`, `p.swing` or `p.riding` the way `resetGame` does, and `teleportActiveTo` doesn't clear sitting or swing.
- "Starting while sitting or on a swing" is out of scope, but those are ordinary states and the start button is reachable from all of them.

**17. Hot reload.**
- `golf-play.js` and `fishing-play.js` both end with `hot(import.meta).accept()`, and Lamp refuses to hot-swap classes that use private `#` members.
- The doc doesn't say whether `campus-tour.js` should accept hot swaps, or whether a running tour should report `busy()` to delay a reload.

---

### C. Edge cases not addressed

- **Teleports shorter than 50 m aren't caught.** A map tap or menu teleport that lands within 50 m of the player counts as walking, and can open a card.
  - Every teleport already goes through `main.js`'s `teleportTo` and `mapSystem.onTeleport`. Hooking those would be exact; the doc never weighs that against the distance guess.
- **A pause far from campus has no realistic way back.** After a teleport to the airport, the line reads "walk back … 30,000 ft".
  - The only real recovery is Stop tour, then Resume, which isn't explained in the UI. While paused the button reads "Stop tour", and on phones it is an unlabeled flag icon.
- **Accidental stop on touch.** The label is hidden on touch (`style.css:1620`) and the icon is the same in every state. One tap stops the tour with no confirmation, losing the leg in progress.
- **No way to restart from stop 1** once progress exists. It's out of scope, but there is then no way at all to reset tour progress.
- **Editing the stop list can wipe the ✓.** A `nextId` that no longer matches throws away the whole save, including `done: true`. That contradicts "a ✓ badge for good".
- **Reload mid-leg.** The player is put back at the previous stop, not where they were. The release note "remembers where you left off" overstates this.
- **Order of `tour.dispose()` within `dispose`.** If an earlier call in that chain throws, the backdrop stays up and blocks all input. The doc doesn't say where the call goes.
- **Focus after the card closes** stays on a hidden button. Space's keyup after the listener is removed reaches the game. A held A button after re-enabling the gamepad may read as jump.
- **`p` is undefined in the paused branch.** The paused step uses `p` but only the walking branch reads it.
- **Keys held under the card.** Every keyup is swallowed. For keys held when the card opened, the game's keyup-based state (`main.js:3050` `towHold.key` on KeyG) can stick. `resetInput` only covers the controller manager's keys.
- **Burton card is unconditional.** It says "the chimes you hear marking the quarter hours", but `burton-bells.js` rings only from 9:15 a.m. to 9 p.m. and only under "Now". At night or with a time preset the card is false in the game.

---

### D. Internal inconsistencies and spec gaps

- **Unused tools.** `placeLabel` is passed in, drawn in the diagram, and listed in §4, but the pause text deliberately doesn't use the location label, so nothing calls it. `notice` is passed to the tour but the tour never uses it; only `main.js`'s `toFoot` shows a notice.
- **"From any mode: Stop tour → idle".** Stop tour can't be pressed while a card is open: `toggle()` ignores it and the backdrop covers the button.
- **"On stop, the tour clears the waypoint…"** could mean arriving at a stop or stopping the tour. Only `stop()` does it; `arrive()` has no such step.
- **`start()` resets:** §2 says `start()` sets `myWaypoint = null`, but §4's `start()` steps don't. `lastCard` and `pausePoint` aren't reset on start either.
- **Rule numbering differs** between §2 (rules 1-4) and §4. In §4 it's unclear whether rule 4 is part of the else-if chain.
- **`ROUTE_M = 25` copies the map's hard-coded 25** (`city-map.js:1553`) with no link between them. If one changes, the waypoint logic quietly breaks.
- **"Nothing hard-codes 8",** yet `DONE_CARD` says "Eight stops", the release notes say "eight stops", and APP.md's decision says "8 stops".
- **The button's accessible name.** `aria-label` on the button replaces its content, so the ✓ span's `aria-label="Tour finished"` (meaningless on a span without a role) is never announced.
- **Unused `skipJump`.** The teleport is synchronous, so `lastOk` already equals the landing point and `skipJump` does nothing unless placement is deferred. The doc doesn't say which.
- **Leg lengths.** The doc lists Cube → UMMA as 138 m, but it is 132 m from the Cube's actual drop point. Legs are quoted between standing points, not drop points.

---

### E. Things that should have been considered

- **Hooking teleports directly** instead of guessing a jump from a 50 m move.
- **A small change to `city-map.js`** (an owner tag or a "cleared" callback on the waypoint) instead of a fragile guess at who cleared it.
- **Using `controllerManager.keysSuspended` and `touchControls.setEnabled(false)`,** as the map's `onToggle` already does (`main.js:2926-2931`), instead of swallowing every key.
- **Letting Cmd, Ctrl, Alt and Tab through,** as every existing handler does (`main.js:2990`).
- **Phone layout.** On touch the toolbar is icon-only, with 44 px buttons and a fixed 194 px width at ≤360 px. A new button can wrap rows over the gauge cluster, which sits at a fixed `+62px`. This is out of scope, but it hits the audience the doc says it targets.
- **Pausing or resuming by the person's position.** That position follows a ridden vehicle (`controllers.js:3351-3355`), which the doc relies on without saying so.
- **Fact-checking has no owner, sources or blocking step.** "A person" must check the cards, but nothing stops the release note shipping first. Claims a checker should source:
  - Union: "2 a.m.", "for decades … side door", "1919 as a club for men" (the club dates from 1904; the building opened in 1919).
  - Hill: "a whisper carries to the back rows" (the usual legend is a pin drop), "about 3,500".
  - Burton: "one of the largest" carillons.
  - Theater: the 1979 rescue.
  - Diag M: class of 1953.
- **Content tone.** The UMMA card ("Duck in when it rains") and the M card ("Walk around it") give instructions, but arrival fires 12 m away, so the player is never at the M.

---

### F. Verification plan gaps

- There is no check that the tour line is visible in clean view. Item 2.12 would catch defect 1 only if a tester actually looks.
- There is no step for:
  - the car-pause route direction (defect 2);
  - reaching your own waypoint mid-leg (defect 3);
  - holding Enter (defect 4);
  - a phone arrival with the stick held (defect 6);
  - an open popover when the card appears (item 13);
  - a teleport under 50 m;
  - the Xbox.
- Step 2.7 ("drops you at stop 4's point") also needs the pause and route tests repeated after the reload.
- `check-js.sh` only parses syntax and always exits 0 (CLAUDE.md), so it proves almost nothing.

### Unknowns I couldn't settle from the doc and its referenced files

- Whether `GEO.landmarks` rings are the collision footprints.
- Whether the Lamp Xbox bridge sends a keydown or calls `click()`.
- Whether the toolbar wraps on common phone widths.
- Whether the rendering order of top-layer popovers matters in Lamp's WebView.
