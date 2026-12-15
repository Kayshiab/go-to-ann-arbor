# Goldfish B: critic (round 2, 2026-12-10, agent: general-purpose)

## Goldfish critique: docs/designs/campus-tour.md

The review used only the doc and the files it names: main.js, city-map.js, city-config.js, city-geodata.js, the-cube.js, diag-m.js, controllers.js, index.html, style.css, APP.md, releases.json, CLAUDE.md and check-js.sh. I also read the files those depend on for the behaviour in question: gamepad-controls.js, touch-controls.js, golf-play.js, lamp.js and lamp-game.js. I ran the stop coordinates against `GEO.landmarks` and `GEO.roads` in Node.

### A. Defects that break the design as written

1. **`lastOk = p` stores a live reference.** `p = cm.entities.person.position` is the entity's mutable THREE vector.
   - With `lastOk = p`, the distance from `lastOk` to the player is always 0, so the 50 m jump check never fires.
   - `pause(lastOk)` makes `pausePoint` that same reference. The pause point then moves with the player, so "within 25 m of the pause point" is always true and the tour resumes on the next tick.
   - Teleport and map-tap detection, the core anti-cheat rule, does nothing as specified. The doc must say to copy `{x: p.x, z: p.z}`.

2. **The walking tick does not return after `pause()`.** Steps 4–5 are not marked as skipped after step 2 pauses. Read literally, the line is then overwritten with "Next: …" and `arrive()` can fire on the same frame. That contradicts "a teleport that lands right next to a stop pauses the tour rather than counting the stop".

3. **`freezePad(true)` does not freeze the gamepad.** In gamepad-controls.js, `setEnabled(false)` is the full map's mode, not "off". While disabled:
   - Menu (button 9) still calls `onToggleMap`, so the full map opens while the card is up.
   - A, X and Y are passed to `onMapInput`. Once the map is open, A teleports to the cursor. The tour is in `card` mode and `tick()` returns early, so nothing notices.
   - B calls `onCloseMap`, which fires the map's `onToggle(false)`. That runs `gamepadControls.setEnabled(true)`, `touchControls.setEnabled(true)` and `keysSuspended = false`, unfreezing the player under the card.

   This is exactly the failure the doc gives as its reason for rejecting the map's freeze (Alternatives, "Reusing only the full map's four-line freeze"). The doc's own freeze has it too.

4. **Touch is not frozen.** `freezePad` resets input and disables the gamepad only. The touch stick holds pointer capture (touch-controls.js, `setPointerCapture`), so the backdrop does not intercept it. Every `pointermove` calls `setTouchInput` again, which undoes `resetInput()`. On phones the player is almost always holding the stick when the 12 m arrival fires, so they keep walking under the card. The map calls `touchControls.setEnabled(!open)`; the tour does not.

5. **Native popovers sit above any z-index.** The Teleport, Reset and Quality popovers use the HTML `popover` attribute, so they render in the browser's top layer. "A z-index above … the popovers" is impossible. If a popover is open when a card opens, its items stay clickable above the backdrop: Reset game, or a teleport under the card. The doc needs `closePopovers()` on open, or a top-layer `<dialog>.showModal()`.

6. **Held or auto-repeating Enter/Space skips cards.** The key listener has no `e.repeat` check. Auto-repeat fires roughly every 30 ms after about 500 ms, so a held key skips one card every 300 ms once the guard passes. A player holding Space (jump on foot) as they walk into the 12 m radius will skip the card unread.

7. **"Reloading on a card loses nothing" is false for stop 8.**
   - `arrive()` does not increment `next` when `next === 7` ("record that the done card comes next"), so the save is `{next: 7, done: false}`.
   - Reloading, live-reloading, or turning on split screen while stop 8's card is up sends the player back to re-walk the Hill→Theater leg.
   - "Record that the done card comes next" names no state field. It is not in the State list, so the implementer has to invent one.

8. **"Clear route" can no longer clear the route.** The full map's Clear route button and the pad's Y set `waypoint = null`. On the next frame `ensureWaypoint` sees null and sets it again. The user's action is silently undone, and the doc never mentions it.

9. **Starting while sitting or on a swing breaks.** `teleportActiveTo` clears `fallen` and `chute`, but not `sitting` or `swing`, and neither does `selectMode('person')`.
   - **Sitting:** after the teleport, any stick input calls `standUp()`, which puts the player back at `sitting.from`, the far-away bench. That is a jump, so the tour pauses and tells the player to "walk back" possibly kilometres.
   - **Swing:** `updateSwing` pulls the position back to the seat. `skipJump` then accepts that position as `lastOk`, so the tour runs "walking" from the playground with no pause.
   - `toFoot()` must stand the player up and take them off the swing.
   - The claim "Sitting, swinging … don't move the player" is false: the swing moves `p.position`, and standing up moves it back to `from`.

### B. False or unverified factual claims in the doc

10. **"Every point has been checked to lie outside every landmark footprint" is false.**

    | Stop | Point | Landmark ring it is inside | Depth |
    |---|---|---|---|
    | Diag M | (839.5, 300.5) | "The Diag" | 36.4 m |
    | Burton | (809.9, 29.8) | "Ingalls Mall" | 2.3 m |

    The recheck procedure ("testing each against every landmark ring") would therefore fail on today's data. It also never says which rings count (buildings or plazas), and no script or tool is given.

11. **"The Union-to-Cube leg is shorter than 40 m"** (Alternatives, fixed 40 m drop-off) contradicts the doc's own leg list: Union→Cube is 91 m.

12. **"The drop-off is the previous stop's standing point, which is known open ground"** is false for stop 3. Its drop-off is `CUBE_AT`, the Cube's own centre and collider. `findTeleportPosition` will push the player about 4 m out to the first clear ring point. `lastOk = drop` then records the requested point, not where the player actually landed (`teleport()` returns the landing, but the doc ignores it).

13. **Points outside landmark rings are not shown to be walkable.** The landmark rings are not the collision data, which lives in building-footprints and building-geodata colliders. Trees, benches, racks and other buildings are never checked.
    - The Theater point is 1.9 m from E Liberty's road edge and the Hill point is 5.6 m from S Thayer's.
    - The 12 m arrival circles therefore reach well into live roadways, so a card can open with the player in traffic.
    - "The world keeps running … acceptable for a player standing still on a sidewalk" is not guaranteed.

14. **The "starts at the Union" leg crosses S State St mid-block.** `TOUR_START` (648, 470) is 9 m east of State St's edge; the Union point is 20 m west of it. The plan never mentions this.

15. **The pause label will often name the wrong place.** city-config.js says viewpoints across the street are labelled as the neighbouring landmark: "the Union's across State St by the Museum of Art", "Burton Tower's beside the League". A pause right after starting reads "walk back to University of Michigan Museum of Art · S State St" while the player is looking for the Union drop-off. The tour never sets `arrival`. `teleportTo` sets it to null.

16. **"`selectMode('person')` … doesn't leave the car rolling"** is asserted in the travelBy alternative, but `setMode` never stops the ridden vehicle (no `stopCar`). It only sets `leftEmpty` and places the person beside it. A kayak is left adrift in the river. That matches the Teleport menu's precedent, but the stated rationale is unproven.

17. **"The game has no world pause"** is plausible but unproven. **"Golf/fishing are built this way"** only partly holds: `GolfPlay` is handed far fewer tools and never teleports.

### C. Edge cases not addressed

18. **Clean view by default on touch.**
    - `cleanViewOnTouch()` turns clean view on at first load for touch players.
    - `body.hud-minimized .toolbar > :not(#btn-toggle-hud)` hides the Tour button, and the top-left HUD, including the tour line, goes to opacity 0.
    - On phones the feature is invisible until the user un-hides the HUD.
    - Any player in clean view gets cards with no guidance line.
    - The doc says "nothing is added for it", which treats this as fine. It is not.

19. **The full map is open when a card opens.**
    - `tick()` still runs while the map is open; ragdoll pushes or a swing can still move the player.
    - The map is at z-index 90, and the doc never orders it against the backdrop.
    - M and Escape are swallowed, so the map cannot be closed by keyboard.
    - The map's later `onToggle(false)` unfreezes everything (see 3).
    - The doc should not tick while the map is open, or should close the map on arrival.

20. **The text never names the starting edge cases.**
    - Starting mid golf round: `golf.quit()` throws the saved round away with no confirmation.
    - Starting from a train cab, a helicopter in the air, a kayak mid-river, or with police in pursuit (wanted stars persist through the teleport) is never discussed.
    - A one-click toolbar button that abandons the vehicle and teleports deserves at least a notice.

21. **No feedback when the tour is stopped.** Split screen turning on (including a second pad connecting while `split.on` was kept from a snapshot) and Reset both stop the tour silently.

22. **The `showSplit(on)` hook placement is ambiguous.** It must go after the `if (on === split.drawn) return;` guard; the doc does not say so.

23. **Two pads connected but split off.** View belongs to split (`viewIsSplit`), so a pad-only player cannot reach the toolbar's Tour button at all.

24. **Xbox Enter + A.** On Xbox, A arrives both as a pad press edge and as a synthetic Enter (lamp.js `padKey`), so `continue()` is called twice per press. The 300 ms guard covers the stop-8→done case, but the doc never mentions this dual path. Its "a press can't skip two cards" reasoning is accidental.

25. **The key listener swallows every key with `preventDefault`.** That includes Cmd/Ctrl+R, F5, Ctrl/Cmd +/− (browser zoom, which someone may need to read the card), Ctrl+F and devtools. It should ignore keys with modifiers.

26. **The aria-live line is rewritten every frame.** `#hud-tour-line` is `aria-live="polite"` and its feet count changes nearly every frame, so screen readers will be flooded. The existing location line is `aria-live="off"` and debounced to 700 ms. It also means DOM writes every frame, with no "only when changed" rule.

27. **Narrow and touch layouts.**
    - `.tool-label` is `display:none` at ≤1080 px and on touch, so "Resume tour" and "Stop tour" are never visible; the button state is invisible on most layouts.
    - The accessible name then falls back to `title`, so the state is not exposed to assistive tech either.
    - `aria-label` on a plain `<span>` for the ✓ is unreliable.
    - Adding a 44 px toolbar button changes wrap behaviour. The ≤360 px rule fixes the toolbar at 194 px and positions `.hud-bottom-right` at +114 px; ≤520 px offsets the top-left HUD by +100 px. These assume today's button count, and the doc does not check them.

28. **No way to restart from stop 1.** Mid-tour, there is no way to start over at the Union. Reset keeps progress, and only finishing resets `next`.

29. **Resume always teleports.** "Stop tour" and then "Resume tour" teleports back to the previous stop even if the player had walked most of the leg, or is standing beside the next stop.

30. **A user waypoint suppresses all tour guidance.** It disables the route to the stop and to the pause point indefinitely, with no indication. `teleportTo` also wipes the user's waypoint when the tour starts, contradicting "leaves it alone".

31. **The jump-cause list includes Reset,** but Reset is wired to `onReset()` → stop, not pause.

32. **"The drop-off if there was none"** can never happen, because `start()` always sets `lastOk`. It is dead wording.

33. **A held camera drag keeps orbiting under the card.** The canvas drag holds pointer capture.

### D. Things that should have been considered

34. **Hard-coded counts contradict "edit content without touching logic".** `next` 0–7, "Stop n of 8", `next === 7` and the save validation are all fixed numbers, yet APP.md's "Easy to change" bullet will promise that stops can be edited freely. Adding, removing or reordering a stop silently reinterprets saved indices. Save by stop `id` or `stops.length`, and bump `v` when the list changes.

35. **Coordinates are copied, not imported.**
    - `CUBE_AT` is copied from the-cube.js.
    - Diag M's `AT` is copied from diag-m.js; it is not exported, so it cannot be imported today.
    - `TELEPORT_LOCATIONS.theater` and `TELEPORT_START` = `TELEPORT_LOCATIONS.union` are copied too.
    - Any move of those objects silently desyncs the tour. At least a comment in each source pointing to tour-stops.js is needed.

36. **No arrival feedback.** There is no sound or rumble on arrival or completion, and the HUD's control hints (e.g. "F Get in") stay visible under the card.

37. **The done card is underspecified.** Its step label and button text are not given ("Continue" ends the tour?).

38. **Focus is not restored.** Nothing returns focus after the card closes, and the pad-focus interplay in gamepad-controls.js is not discussed.

39. **The state diagram's "not on foot…" label sits beside the idle return line.** It reads as walking→idle. The diagram also omits paused→idle (Stop or Reset) and card→idle (split screen, live reload).

40. **Hand-chosen 6 m points are a maintenance burden** that the doc admits ("if that file is regenerated, recheck"). It gives no script, and CLAUDE.md says the geodata is regenerated by tools.

### E. Content issues

41. **The Burton card.** It says "If you've heard bells drifting over campus…". The game does ring Westminster quarters from Burton (burton-bells.js), so players will read the line as about the game. "Claims nothing about the game's bells" is only technically true.

42. **Wording and length.**
    - "3 to 4 sentences" is not met: UMMA has 2 sentences, and the Diag M card opens with a fragment.
    - "Endover" sits inside a JS double-quoted string and needs escaping, which the doc does not mention.
    - The Diag M is called bronze; it is commonly described as brass. That belongs on the fact-check list.

43. **The Alternatives' causal claim needs the same fact-check as the cards.** "The League was built because women couldn't use the Union's front door" simplifies the history.

### F. Verification plan gaps

44. **The checklist omits every failure mode above:**
    - touch and the held stick, and clean view on touch;
    - gamepad Menu/B while a card is open;
    - holding Space or Enter into a stop;
    - Clear route during a tour;
    - a user's own waypoint;
    - starting while seated, on a swing, golfing, or in a helicopter;
    - reload on stop 8's card;
    - map open at arrival, or a popover open at arrival;
    - narrow (≤520 px, ≤360 px) layouts;
    - screen reader behaviour;
    - Xbox.

    Item 1 also expects the player to be "at the Union's State St front", but the drop-off is across State St from it. Item 7 tests stop 4's card but not stop 8's, which is the one that loses progress.

### G. Unknowns I could not resolve from the doc and its files

- Whether the backdrop must sit above `.fullmap-modal` (z-index 90). The doc lists everything else.
- Whether any other game system moves the on-foot player more than 50 m in one frame, such as un-sticking or respawning. That would cause a false pause.
- Whether `controllerManager` survives a live reload. It decides whether `dispose()`'s `freezePad(false)` hits the right objects.
- Whether "UM students are the audience" (which drives the content) is a recorded user decision. The doc asserts it in Alternatives with no source.
