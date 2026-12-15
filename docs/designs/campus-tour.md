# Campus Tour


## 1. Problem

Go To Ann Arbor builds the University of Michigan campus in detail: the Union, the Cube, the Diag M, Burton Tower, Hill Auditorium and more. But nothing in the game tells a player what these places are or why they matter. A UM student who opens the game can walk past the Cube and the M without learning anything, because the stories live only in code comments. The campus tour gives students a guided walk of eight campus landmarks in a fixed order. At each one, a short card tells the traditions and history behind it, so exploring campus becomes something you finish, not just wander.

## 2. Technical Plan

The tour is a small game mode that runs alongside free play, built the way golf and fishing already are. It is one self-contained piece that `main.js` creates, hands the tools it needs, and calls once a frame. It adds three visible things to the page: a **Tour button** in the top bar, a **tour line** under the place name at the top left ("Next: The Cube · 300 ft"), and a **stop card** that appears when you arrive. It draws no new 3D objects. It points the way with the map's existing waypoint, which already draws a maize route on the minimap and the full map.

**The stops.** Eight stops, in a fixed order, live as plain data in their own file. Each has an id, a title, the point on the ground where the player should stand, and the card's text. The order is: the Michigan Union, the Cube, UMMA, the Diag M, the Michigan League, Burton Memorial Tower, Hill Auditorium, and the Michigan Theater, about 1,000 m (3,300 ft) of straight-line legs in all.
- For the Cube and the Diag M, the standing point is the object itself.
- For the Michigan Theater, it is the game's own "marquee from across Liberty" teleport view.
- For the other buildings, it is a point 6 m outside the building's surveyed outline, on the side that makes sense for the card: the Union's State Street front, where the card's steps are, and Hill's west side, so it isn't on top of Burton's point.

Every point lies outside every building footprint (the landmarks in `GEO.landmarks` that have a height). The Diag M and Burton points sit inside the open plazas "The Diag" and "Ingalls Mall" (landmarks with `h: null`), which is intended. The card text is written for UM students: traditions and lore first, history second, 3 to 4 sentences. Later cards may refer to earlier ones, which is why the order is fixed. The text is in Section 4 and must be fact-checked by a person before shipping.

**The start popup.** Players couldn't find the toolbar button. So when the game finishes loading (not after a live code reload, and not in split screen), the tour offers itself in the same card. "Take the campus tour?" has the buttons **Start tour** and **Not now**. With progress saved, it reads "Pick up the campus tour?", names the next stop, and offers **Resume tour**. It isn't shown once the tour has been finished. Enter, Space and the pad's A press the main button; Escape and the pad's B mean Not now. The popup is mode `offer`, and the card's freeze applies while it's open. The toolbar button still starts and stops the tour at any time.

**How a tour runs.** The tour's `mode` is always one of five values:

```
                  ┌─────────── not on foot, or moved > 50 m in one frame ───────────┐
                  │                                                                  ▼
  idle ──Tour──▶ walking ──on foot, within 12 m of stop `next`──▶ card            paused
   ▲               ▲  ▲                                           │                 │
   │               │  └──── on foot again, within 25 m of the pause point ─────────┘
   │               │                                              │ Continue
   │               └────────────────── not the last stop ◀────────┤
   │                                                              │ last stop
   └──────────── Continue ◀──────────── doneCard ◀────────────────┘

  From any mode: Stop tour, Reset game, split screen on, or live reload ──▶ idle
```

Stops are numbered 1 to N on screen (N = `stops.length`, 8 today). In the code, `next` is the index (0 to N−1) of the stop being walked to. Nothing hard-codes 8.

- **On foot** means the active mode is `person` and the player is not riding a bus (`onBus`). Sitting, swinging and falling down still count as on foot: they don't move the player.
- **Starting.**
  - If the player is on a bus, Tour shows the notice "Get off the bus first" and does nothing else.
  - Otherwise it ends any golf round or fishing line (as Reset game does) and switches to foot mode with `selectMode('person')`, the same call the Teleport menu uses for its on-foot places. This leaves any vehicle where it was.
  - It then teleports the player to the **drop-off** for stop `next`, facing that stop. The drop-off is the previous stop's `drop` point: open ground on the way to the next stop. For a building, `drop` is its standing point. For the Cube (a solid object) and the Diag M (a flat inlay the card tells you not to step on), `drop` is 6 m from the object toward the next stop. For stop 1, the drop-off is the game's own Union teleport view, (648, 470), across State Street from the Union, so the first leg crosses State Street.
  - The tour records where the player actually landed (`teleport()` returns it), not the point it asked for.
  - The jump check ignores the frame of this teleport, because the tour caused it.
- **Walking.** Each frame, the tour first checks the rules, then measures the distance.
  - If the player is not on foot, or moved more than 50 m since the last frame (Teleport, a tap on the map), the tour pauses and does nothing else that frame. The pause point is a copy of the last position where the player was on foot and within the rules. Positions are always copied as plain `{x, z}`, never kept as the player's live position object.
  - Otherwise it writes "Next: <title> · <feet> ft" on the tour line, and opens the card within 12 m.
  - The jump check comes first, so a teleport that lands right next to a stop pauses the tour rather than counting the stop.
- **Paused.** The tour line reads "Tour paused: walk back to the route marker · <feet> ft", giving the distance to the pause point. It doesn't use the game's location label, which often names a neighbouring landmark. When the player is on foot within 25 m of the pause point, the tour goes back to walking.
- **The card.** A centered panel over the game shows "Stop 3 of 8", the title, the text, and Continue. Progress is saved the moment a card opens, so reloading on a card loses nothing:
  - On any stop but the last, `next` becomes `next + 1`.
  - On the last stop, `done` becomes true, `next` returns to 0, and the flag `lastCard` is set.

  Continue on a stop card either goes back to walking or, when `lastCard` is set, shows the done card (step label "Tour complete", button "Finish"). Finish ends the tour.

**Freezing the player while a card is open.** The game has no world pause, and the full map's freeze is spread across many checks in `main.js`, so the card brings its own, stronger freeze:
- A full-screen, nearly transparent backdrop behind the card catches every click and touch. The toolbar, the mode buttons and the touch controls can't be pressed.
- A key listener in the capture phase swallows every key, so nothing reaches the game's own handlers: not 1 to 5, not F, not M (so the map can't open). Enter and Space are the exception: they press Continue, and their default action is prevented so the focused button doesn't fire a second time.
- The player's input is frozen the way the map's `onToggle` does it: input reset, `keysSuspended`, touch controls and gamepad controls switched off. In the frame, `championPad` (the pad's landmark flyover) is skipped while a card is open. The frame still reads the first pad's A button on its press edge, to press Continue.
- Any open toolbar popover (Teleport, Reset, Quality) is closed when a card opens. Native popovers sit above every z-index.
- The key listener ignores auto-repeated presses (`e.repeat`), and lets keys held with Ctrl, Cmd or Alt through to the browser.
- Continue ignores presses in the first 300 ms after a card appears, so one press can't skip two cards.
- The world keeps running behind the card. That is acceptable for a player standing still on a sidewalk.

**Pointing the way.** While walking, the tour wants the map's waypoint on stop `next`. While paused, it wants it on the pause point. The map deletes its waypoint by itself whenever the player is within 25 m of it, and every teleport clears it. Each frame, the tour applies one rule. If the waypoint is someone else's (the player set their own), the tour leaves it alone. Otherwise, when there is no waypoint, or the tour's own waypoint points somewhere other than the current target, and the player is more than 25 m from the target, the tour sets a fresh waypoint on the target. Inside 25 m, the tour line's distance guides the player.

The tour tells its own waypoint apart by identity: it remembers the object it last set (`myWaypoint`). Because the tour re-sets its route whenever it is missing, pressing Clear route on the map during a tour only clears it for a moment. To get rid of the route, stop the tour. When the tour stops, it clears the waypoint if it is still the tour's own.

**Known limitations.** The tour line's distance is a straight line, which can run through buildings (Burton to Hill, Hill to the Theater). The map's route follows streets, so for stops inside campus (the Diag, Ingalls Mall) the maize line runs along nearby streets or draws a straight line where the streets don't join. The tour line's straight-line distance is the real guide there.

**Remembering.** The tour saves `{ v: 1, nextId, done }` with `save('tour', …)` when a card opens and when the player stops the tour. `nextId` is the next stop's `id`, so editing the stop list doesn't silently shift a saved index. On load, a `nextId` that matches no stop, or a `done` that isn't boolean, is thrown away, and the tour starts fresh. The button reads:
- "Tour" when `next` is 0;
- "Resume tour" when `next` is greater than 0;
- "Stop tour" while a tour is running.

It shows a ✓ badge for good once `done` is true. A pause is not saved: after a reload the tour is idle with its progress kept.

**Clean view.** The Tour button and the tour line stay visible in clean view (the H key). Touch players start in clean view, so otherwise the feature would be invisible on phones.

**Other systems.**
- **Reset game** stops the tour, keeping its progress and badge.
- **Split screen:** the tour belongs to the first player only. When split screen turns on, the tour stops (progress saved) and the Tour button is hidden. It reappears when split screen turns off, and `tick` isn't called while split screen is drawn.
- **Live code reload:** the tour hides its card and line, unfreezes, and starts again idle from its save. Its running state is not carried in the reload snapshot.

```
 index.html / style.css            main.js                           campus-tour.js
 ┌──────────────────────┐   ┌──────────────────────────┐   ┌─────────────────────────────┐
 │ Tour button (top bar)│──▶│ button → tour.toggle()   │──▶│ modes, rules, distance,     │
 │ tour line (top left) │◀──│ frame  → tour.tick()     │   │ save/load, card freeze      │
 │ card + backdrop      │◀──│ tools handed in:         │◀──│ asks main.js to: teleport,  │
 └──────────────────────┘   │  teleportTo, selectMode, │   │ get/set waypoint, freeze    │
                            │  waypoint, input, popovers│  │ input, quit golf, fishing   │
        tour-stops.js ─────▶│  reset/split/dispose hooks│  └─────────────────────────────┘
        (8 stops, data)     └──────────────────────────┘
```

## 3. Alternatives

- **Visitors who don't know Ann Arbor as the audience.** Rejected because the people who will open this game are UM students. That choice drives the card content toward traditions rather than facts a plaque would give.
- **Plain history cards (architect, year, height).** Rejected because students walk past these buildings daily and ignore the real plaques. Lore leads each card, and history supports it.
- **Allowing any travel mode between stops.** Rejected: the tour is a walk, and driving or flying turns it into a teleport checklist.
- **Ending the tour when the player leaves foot mode.** Rejected because one stray key press would throw away the walk. The tour pauses instead.
- **Ignoring vehicles and counting a stop only when the player arrives on foot.** Rejected because it lets the player drive to within a few metres of each stop and hop out, so the walk never happens. Riding a bus counts as a vehicle for the same reason.
- **Allowing Teleport and map taps between stops.** Rejected because they stand the player on foot anywhere, so the on-foot rule alone wouldn't catch them. A move over 50 m in one frame pauses the tour, the same as getting in a vehicle.
- **Arrive and do the tradition (spin the Cube, step around the M, hear the bells).** Rejected for scope. Each stop would need its own detection logic, and some traditions (painting the Rock, the Engineering Arch) have nothing modelled in the game.
- **Any order of stops.** Rejected because the cards could no longer refer to each other (the League was built because women couldn't use the Union's front door), and the "next stop" guidance would have nothing to point at.
- **Including Michigan Stadium.** Rejected because it is about 1.5 km south of central campus and would more than double the walk. Rackham was left out because it is an out-and-back detour north.
- **Starting the tour from a get-in hint at the Union only (golf's pattern).** Rejected because nobody would discover it without standing at the Union. A top-bar button starts it from anywhere.
- **A side panel that stays open while walking.** Rejected because it competes with the 3D view and the minimap, and gets skipped. The card is a centered modal.
- **A true pause of the whole game behind the card.** Rejected because the main frame loop runs every system (traffic, people, weather, audio), and there is no existing pause to reuse.
- **Reusing only the full map's four-line freeze.** Rejected because the map's real freeze also depends on many `isFullMapOpen` checks in `main.js`. With only the four lines, keys 1 to 5, F, M and the toolbar would still work, and closing the map would unfreeze the player under the card. A backdrop plus a capture-phase key listener blocks everything in one place.
- **Adding a "card open" check next to every `isFullMapOpen` check in `main.js`.** Rejected because it touches a dozen scattered handlers, and any new handler could forget it.
- **`travelBy('person')` (what key 1 does) to put the player on foot.** Rejected because from a moving car it throws the player out and leaves the car rolling, in the air it opens a parachute, and far from the person it teleports them to the Diag and saves. `selectMode('person')` is what the Teleport menu already uses before an on-foot teleport.
- **A fixed 40 m drop-off short of each stop.** Rejected because it landed inside the Union for stop 1 and inside Hill for stop 7. Each stop's `drop` point is chosen open ground instead.
- **A 3D beacon at each stop.** Rejected because it adds geometry and a material in a game that works hard to keep its draw calls down. The existing waypoint route plus the tour line is enough.
- **Drawing a new tour marker on the minimap, or changing the map's 25 m auto-clear.** Rejected because the existing waypoint already draws a route. Setting it again each frame when it is missing works around the auto-clear without touching `city-map.js`.
- **Walking routes along campus paths.** Rejected for scope. The map's routing follows the street graph, and building path routing is a separate feature. This is documented as a known limitation.
- **Distances in metres.** Rejected because the game shows feet and mph to its US players.
- **Always restarting at the Union.** Rejected because a student who stopped at stop 5 shouldn't have to reread four cards. Progress is saved.
- **A separate tour for the second player in split screen.** Rejected because it doubles the card, line, waypoint and saved state for a mode few people use. The tour is first player only.
- **A different arrival radius per stop.** Rejected as unnecessary. A single 12 m radius works because each standing point is a chosen spot just outside the building, not its centre.
- **Including the tour's running state in the live-reload snapshot.** Rejected because a reload during development can restart the tour idle from its save with nothing lost.
- **Naming the pause point with the game's location label.** Rejected because the label for a point across a street often names the neighbouring landmark ("Museum of Art" for the Union's State St view). A distance to the route marker is clearer.
- **Detecting when the player presses Clear route.** Rejected because the tour can't tell a player's clear from the map's own 25 m auto-clear or a teleport without changing `city-map.js`, and guessing caused false positives. While a tour runs, its route comes back. Stopping the tour clears it.
- **Saving progress as an index.** Rejected because adding, removing or reordering stops would silently move a saved tour to a different stop. Progress is saved by stop `id`.
- **Reusing the Teleport button's `#i-pin` icon.** Rejected because on narrow and touch layouts labels are hidden, so the two buttons would look identical. The tour gets its own flag icon.

### Out of scope

This feature is about walking the checkpoints in order. How the character moves and how each input device behaves are outside it, and the design deliberately doesn't handle these:
- starting the tour while sitting, on a swing, fallen, swimming, in a parachute, or mid golf round (beyond quitting golf and fishing);
- a held touch stick or camera drag continuing under the card;
- gamepad buttons other than A while a card is open (Menu, B, View), and Lamp's own capture-phase key listeners (`lamp.js`, `lamp-game.js`), which run before the tour's. On the Xbox, A can arrive both as a pad press and as Enter; the 300 ms guard makes that one press;
- keys already held when a card opens, whose release the card's listener swallows;
- golf or fishing started from the get-in hint during a tour (the tour keeps running);
- teleports shorter than 50 m, which count as walking;
- a teleport that finds no clear spot and leaves the player where they were;
- what happens to a vehicle left behind when the tour puts the player on foot (it is left as the Teleport menu leaves it);
- screen-reader announcements, focus return, and toolbar wrapping on very narrow screens;
- arrival sounds, restarting from stop 1 mid-tour, and resuming without a teleport.

If one of these shows up as a real problem in play, it becomes its own change.

## 4. Detailed Implementation

### `Web/js/tour-stops.js` (new)

- **What changes:** exports `TOUR_STOPS`, an array of 8 objects `{ id, title, x, z, drop, text }` in tour order, `TOUR_START`, the stop 1 drop-off `{ x: 648, z: 470 }`, and `DONE_CARD`, `{ title, text }`. The module imports nothing. The standing points are in the game's frame (metres; x east, z south):

  | # | id | title | x | z | how the point was chosen |
  |---|----|-------|---|---|---|
  | 1 | `union` | Michigan Union | 606.9 | 473.1 | 6 m outside the footprint, facing the State St teleport view (648, 470) |
  | 2 | `cube` | The Cube | 535.3 | 416.2 | `CUBE_AT` in `the-cube.js` |
  | 3 | `umma` | Museum of Art (UMMA) | 673.3 | 416.3 | 6 m outside the footprint, facing the Cube |
  | 4 | `diag-m` | The Diag M | 839.5 | 300.5 | `AT` in `diag-m.js` |
  | 5 | `league` | Michigan League | 887.6 | 87.2 | 6 m outside the footprint, facing the Diag M |
  | 6 | `burton` | Burton Memorial Tower | 809.9 | 29.8 | 6 m outside the footprint, facing the League |
  | 7 | `hill` | Hill Auditorium | 736.6 | 37.9 | 6 m outside the footprint, facing the Theater |
  | 8 | `theater` | Michigan Theater | 541.0 | 40.0 | `TELEPORT_LOCATIONS.theater` in `city-config.js` |

  Each stop's `drop` (where the player lands when resuming toward the *following* stop) equals its `{x, z}` for buildings. The Cube's is (541.3, 416.2), 6 m from the Cube toward UMMA. The Diag M's is (840.8, 294.6), 6 m from the M toward the League. The Theater's `drop` is unused, because it is the last stop.

  The footprints are the `ring`s of `GEO.landmarks` in `city-geodata.js`. If that file is regenerated, recheck that no point is inside a landmark ring that has a height (`h` not null). Comments at the top of `tour-stops.js` name where each copied point came from (`CUBE_AT`, `diag-m.js`'s `AT`, `TELEPORT_LOCATIONS.union` and `.theater`). The legs are 91, 138, 203, 219, 97, 74 and 196 m.

  The card texts, to be fact-checked by a person before shipping:
  1. **Michigan Union.** "At 2 a.m. on October 14, 1960, John F. Kennedy stood on these steps and asked students if they would serve their country abroad. The Peace Corps grew out of that night. The Union building opened in 1919 for a men's club, and for decades women had to use a side door."
  2. **The Cube.** "Tony Rosenthal's "Endover" has stood on Regents Plaza since 1968. It balances on one corner, and if you push it, it turns. Go on, give it a spin; students have been doing it for generations."
  3. **Museum of Art (UMMA).** "UMMA lives in Alumni Memorial Hall, opened in 1910, and a glass wing added in 2009. Admission is free, so the art is open to every student between classes. It's a favourite place to wander on a rainy afternoon."
  4. **The Diag M.** "This block M sits at the heart of the Diag, a gift of the class of 1953. Legend says a first-year who steps on it before their first blue book exam will fail it, so students walk around it."
  5. **Michigan League.** "Remember the Union's side door? Women students raised the money for a building of their own, and the League opened in 1929. Today it is open to everyone, and the Lydia Mendelssohn Theatre is inside."
  6. **Burton Memorial Tower.** "The 1936 tower holds a carillon, one of the largest in the world, played from a keyboard by a carillonneur. Through the day, its chimes mark the quarter hours over campus."
  7. **Hill Auditorium.** "Albert Kahn designed Hill in 1913, and its acoustics are famous: they say you can hear a pin drop on stage from the back rows. Its stage has hosted the world's great orchestras, and it seats about 3,500."
  8. **Michigan Theater.** "A movie palace from 1928, with its pipe organ still played before some shows. In 1979 the town saved it from being torn down, and it has been showing films ever since."

  `DONE_CARD`: title "Tour complete", text "Eight stops, from the Union's steps to the Michigan Theater's marquee. You know campus a little better now. Go Blue!"

  The Burton text matches the game, which rings the quarter hours from Burton through the day (`burton-bells.js`). Fact-check: the Diag M's year, "one of the largest" carillons, the Theater's 1979 rescue, and the League's founding story. Strings containing double quotes ("Endover") must be escaped or use single quotes.
- **Why:** this is "the stops" in the Technical Plan, kept as plain data like `art-places.js`. The content can then be edited without touching logic.

### `Web/js/campus-tour.js` (new)

- **What changes:** exports `class CampusTour`.
  - **Constructor** takes one object of tools:
    - `stops`, `start` (`TOUR_START`) and `doneCard`.
    - `cm`, the controller manager. The tour reads the player from `cm.entities.person` and `cm.activeMode`.
    - `teleport(x, z, heading)`, which is `main.js`'s `teleportTo`.
    - `toFoot()`, which returns false (with the bus notice shown) when the player is on a bus.
    - `waypoint`, `{ get(), set(w) }` over `mapSystem.waypoint`.
    - `freezeInput(on)`, which does what the map's `onToggle` does: `resetInput()`, `keysSuspended = on`, and touch and gamepad controls off or on. When `on`, it also closes any open toolbar popover.
    - `ui`, holding:
      - `showCard(step, title, text, buttonText)`;
      - `hideCard()`;
      - `line(text)`: an empty text hides the line, and it writes the DOM only when the text changes;
      - `button(label, done)`: sets the label, `title` and `aria-label`, and shows the ✓ when `done`.
    - `save` and `load`.
  - **State:**
    - `mode`: `'idle' | 'walking' | 'paused' | 'card' | 'doneCard'`.
    - `next`: integer index into `stops` (0 to `stops.length − 1`).
    - `lastCard`: true while the card shown is the last stop's.
    - `done`: boolean.
    - `pausePoint` and `lastOk`: plain `{x, z}` copies, or null.
    - `cardAt`: the time the card was shown, from `performance.now()`.
    - `myWaypoint`: the object the tour last set.
  - **Constants:** `ARRIVE_M = 12`, `RESUME_M = 25`, `JUMP_M = 50`, `ROUTE_M = 25` (must match the map's 25 m auto-clear in `city-map.js` `update()`), `CARD_GUARD_MS = 300`, `FT = 3.281`.
  - **Methods:**
    - `get running()`: whether `mode` is not `'idle'`.
    - `get cardOpen()`: whether `mode` is `'card'` or `'doneCard'`.
    - `offer()`: unless running or `done`, sets `mode = 'offer'` and opens the card with step "Campus tour", the start or resume title and text, the main button "Start tour" or "Resume tour", and the second button "Not now".
    - `dismiss()`: in `offer` mode, closes the card and goes idle.
    - `toggle()`: does nothing while a card is open; when running, calls `stop()`; otherwise calls `start()`.
    - `start()`:
      1. Return if `toFoot()` returns false.
      2. The drop-off is `stops[next - 1].drop` if `next > 0`, else `start`.
      3. Call `const at = teleport(drop.x, drop.z, atan2(stop.x - drop.x, stop.z - drop.z))`, the heading convention of `city-config.js`'s `view`.
      4. Set `lastOk = { x: at.x, z: at.z }`, `pausePoint = null`, `lastCard = false` and `myWaypoint = null`. The teleport has already cleared any waypoint.
      5. Set `mode = 'walking'` and update the button.
    - `stop()`:
      1. If a card is open, call `closeCard()`.
      2. If `myWaypoint` is not null and `waypoint.get() === myWaypoint`, clear it. Set `myWaypoint = null`.
      3. Hide the line, save `{ v: 1, nextId: stops[next].id, done }`, set `mode = 'idle'`, and update the button.
    - `onFoot()`: `cm.activeMode === 'person'` and not `cm.entities.person.onBus`.
    - `tick()`:
      - **idle, card, doneCard:** returns at once.
      - **walking:**
        1. Read `p = cm.entities.person.position`.
        2. If not `onFoot()`, or the distance from `lastOk` is more than `JUMP_M`, call `pause(lastOk)` and **return**. The tour's own teleport already set `lastOk` to the landing point, so it never trips this.
        3. Set `lastOk = { x: p.x, z: p.z }`.
        4. Compute `d` to stop `next`, call `ensureWaypoint(stop)`, and set the line to `Next: ${title} · ${round(d * FT / 10) * 10} ft` (the line's DOM is written only when its text changes).
        5. If `d < ARRIVE_M`, call `arrive()`.
      - **paused:** read `p` as above, call `ensureWaypoint(pausePoint)`, and set the line to `Tour paused: walk back to the route marker · N ft` (the distance to `pausePoint`, rounded to 10 ft like the walking line). If `onFoot()` and the player is within `RESUME_M` of `pausePoint`, set `lastOk = { x: p.x, z: p.z }` and `mode = 'walking'`.
    - `ensureWaypoint(t)`: let `w = waypoint.get()`.
      - If `w` is not null and `w !== myWaypoint`, it is the player's own: return.
      - If the player is within `ROUTE_M` of `t`, return. The map would clear it at once.
      - If `w` is null, or `w`'s `(x, z)` differs from `t`'s, set `myWaypoint = { x: t.x, z: t.z, name: t.title || 'Tour' }` and pass it to `waypoint.set`.
    - `pause(at)`: sets `mode = 'paused'` and `pausePoint = { x: at.x, z: at.z }`. It keeps `myWaypoint`, so the next `ensureWaypoint` sees the tour's own waypoint pointing at the stop and moves it to the pause point.
    - `arrive()`:
      1. Set `mode = 'card'` and `cardAt = now`.
      2. Call `openCard('Stop ' + (next + 1) + ' of ' + stops.length, title, text)`.
      3. If `next === stops.length − 1`, set `lastCard = true`, `done = true` and `next = 0`. Otherwise set `lastCard = false` and `next += 1`.
      4. Save `{ v: 1, nextId: stops[next].id, done }`.
    - `openCard(step, title, text, buttonText = 'Continue')` and `closeCard()` turn on and off:
      - the backdrop and card, through `ui.showCard`/`ui.hideCard`;
      - a capture-phase `keydown` and `keyup` listener on `window`. For keys pressed with Ctrl, Cmd or Alt it does nothing. For every other key it calls `stopImmediatePropagation()` and `preventDefault()`, and on a `keydown` of Enter or Space that isn't `e.repeat` it calls `continue()`;
      - `freezeInput(true/false)`.
    - `continue()`:
      - Ignored unless a card is open and `now - cardAt >= CARD_GUARD_MS`.
      - **On a stop card with `lastCard` false:** call `closeCard()` and set `mode = 'walking'`. The first `tick` moves the tour's waypoint to the new stop.
      - **On the last stop's card (`lastCard` true):** set `mode = 'doneCard'` and `cardAt = now`, and call `ui.showCard(stops.length + ' of ' + stops.length + ' stops', doneCard.title, doneCard.text, 'Finish')` (still frozen). Progress was already saved on arrival. The next `openCard` sets the button back to "Continue".
      - **On the done card:** call `stop()`.
    - `onReset()`: calls `stop()` if running.
    - `dispose()`: calls `closeCard()` if a card is open (which removes the tour's own key listeners and unfreezes input), and hides the line. The click listeners on `#btn-tour` and `#tour-card-continue` belong to `main.js`, which adds them once the way it adds every toolbar button's, through a `tour` variable that always points at the current tour.
  - The file ends with `hot(import.meta).accept()`, as `golf-play.js` does, and uses no private `#` fields.
    - `restore()`: reads `load('tour')`. If `v === 1`, `done` is a boolean and `nextId` matches a stop's `id`, it sets `next` to that stop's index and keeps `done`; otherwise it uses `next = 0, done = false`. Then it updates the button.
    - `buttonLabel()`: "Stop tour" while running, "Resume tour" when `next > 0`, else "Tour". The same text also goes into the button's `title` and `aria-label`, since the label is hidden on narrow screens.
- **Why:** this is "how a tour runs", "freezing the player", "pointing the way" and "remembering" in the Technical Plan. Everything that touches other systems comes in through the constructor, as `GolfPlay` does, so the tour's rules sit in one file.

### `Web/index.html` (changed)

- **What changes:**
  - In the SVG sprite, after `<symbol id="i-pin">`: a new `<symbol id="i-tour" viewBox="0 0 24 24">`, a flag on a pole drawn in the same stroke style as its neighbours.
  - In the top bar (`hud-toolbar`), after `btn-open-map` and before the following `toolbar-divider`: `<button id="btn-tour" class="tool-btn" type="button" title="Campus walking tour">` holding `<svg class="icon" aria-hidden="true"><use href="#i-tour"/></svg>`, `<span class="tool-label">Tour</span>`, and `<span class="tour-done" aria-label="Tour finished" hidden>✓</span>`. It has no keyboard shortcut.
  - In `<header class="hud hud-top-left">`, after `#hud-location`: `<div id="hud-tour-line" class="tour-line" aria-live="off" hidden></div>`.
  - Before the closing `</body>`: `<div id="tour-backdrop" class="tour-backdrop" hidden>` holding `<div id="tour-card" class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-card-title">`, which contains `<div class="tour-card-step"></div>`, `<h2 id="tour-card-title"></h2>`, `<p class="tour-card-text"></p>` and `<button id="tour-card-continue" type="button">Continue</button>`.
- **Why:** these are the visible pieces in the Technical Plan: the Tour button, the tour line, and the card with the backdrop that blocks clicks and touches.

### `Web/css/style.css` (changed)

- **What changes:** new rules.
  - `.tour-line`: one line in the top-left HUD's text style under the location, with ellipsis on overflow.
  - `#btn-tour .tour-done`: a small maize (#FFCB05) ✓.
  - `.tour-backdrop`: `position: fixed; inset: 0`, a faint dark tint, centering its child, and a `z-index` above the HUD, the toolbar, the full map (z-index 90) and the `.notice`.
  - `.tour-card`: the HUD's translucent dark panel style, max width 440 px (90 vw on narrow screens), a step label, a title, body text, and a Continue button styled like the toolbar's buttons (not the `pop-item` class).
  - `[hidden]` overrides, which the project uses because its `display` rules override the attribute: `#btn-tour[hidden], .tour-line[hidden], .tour-done[hidden], .tour-backdrop[hidden] { display: none; }`.

  Clean view (`body.hud-minimized`) hides the toolbar's buttons with `.toolbar > :not(#btn-toggle-hud)` and fades the top-left HUD. Change that selector to `:not(#btn-toggle-hud):not(#btn-tour)`. The top-left header itself goes to `opacity: 0` in clean view, and a child can't override that. So follow the wanted-stars pattern (`body.hud-minimized .hud-bottom-left:has(#wanted-stars.show)`): `body.hud-minimized .hud-top-left:has(#hud-tour-line:not([hidden])) { opacity: 1; }` and `body.hud-minimized .hud-top-left:has(#hud-tour-line:not([hidden])) > :not(#hud-tour-line) { opacity: 0; }`. The card already shows, because its backdrop is not a `.hud`.
- **Why:** the card and line must match the "translucent dark HUD" look in `APP.md`, and `hidden` must actually hide them.

### `Web/js/main.js` (changed)

- **What changes:**
  - **Imports:** `CampusTour` from `./campus-tour.js`; `TOUR_STOPS`, `TOUR_START` and `DONE_CARD` from `./tour-stops.js`.
  - **Construction:** after `mapSystem`, `teleportTo` and `toFishingSpot` exist, build `const tour = new CampusTour({...})` with these tools:
    - `toFoot`:
      - If `cm.entities.person.onBus`, call `showNotice('Get off the bus first')` and return false.
      - Otherwise call `golf.quit()` if `golf.active`, call `fishing.quit()` if `fishing.active`, call `selectMode('person')` if the mode isn't `person`, and return true.
    - `waypoint`: `{ get: () => mapSystem.waypoint, set: (w) => { mapSystem.waypoint = w; } }`.
    - `freezeInput(on)`: `controllerManager.resetInput(); controllerManager.keysSuspended = on; touchControls.setEnabled(!on); gamepadControls.setEnabled(!on)`, plus `closePopovers()` when `on`. These are the same four calls as the map's `onToggle`.
    - `ui`: fills and shows or hides `#tour-backdrop`, focusing `#tour-card-continue` when shown. It sets the text of `#hud-tour-line` and its `hidden`, and sets `#btn-tour`'s `.tool-label` text and its `.tour-done` `hidden`.
    - `save` and `load`.

    Then call `tour.restore()`.
  - **Wiring:** `#btn-tour` click → `tour.toggle()`; `#tour-card-continue` click → `tour.continue()`.
  - **Frame:**
    - Change `if (!mapSystem.isFullMapOpen) championPad(f.pads[0]);` to also skip while `tour.cardOpen`.
    - While `tour.cardOpen`, read `f.pads[0]?.pressed` (the press edge the frame already uses for View). If A was pressed, call `tour.continue()`.
    - Then, if split screen isn't drawn, call `tour.tick()`. Both happen right after the existing `golf.update(dt)`/`fishing.update(dt)` calls.
  - **Reset:** in `resetGame()`, next to `golf.quit()`/`fishing.quit()`, call `tour.onReset()`.
  - **Split screen:** in `showSplit(on)`, when `on`, call `tour.stop()` if `tour.running`, and set `#btn-tour.hidden = true`; when off, set it to false.
  - **Live reload:** in `dispose`, call `tour.dispose()` first, before the other disposals, so the backdrop can't be left up if a later one throws.
- **Why:** `main.js` is where every activity is built and connected (golf, fishing, the map, teleport, reset, split screen). This covers "starting", "the card", "pointing the way" and "other systems" in the Technical Plan.

### `APP.md` (changed)

- **What changes:**
  - Add a `## Campus tour` section after `## Golf`, in the same style, covering:
    - the route and why it was chosen;
    - the rules (on foot, a bus counts as a vehicle, jumps of more than 50 m pause, resume within 25 m);
    - the card and its freeze;
    - saving;
    - the street-routing limitation;
    - the user's decisions: for students, on foot only, a fixed order, 8 stops, no Big House, first player only.
  - Add the two new modules to `## Code`.
  - Add a "Campus tour" bullet to `## Easy to change`: stops and texts live in `tour-stops.js`, and the radii in `campus-tour.js`.
  - Add Tour to the "Look" line's list of top-right controls.
  - Add one sentence to the "Flow" line on how a tour runs.
- **Why:** `CLAUDE.md` requires `APP.md` to stay the app's code index and record of decisions.

### `releases.json` (changed)

- **What changes:** a new first entry `{ "lines": [...], "date": "<ISO 8601 UTC timestamp of the change>" }` with plain lines:
  - "A Tour button takes you on a walking tour of campus, eight stops from the Union to the Michigan Theater"
  - "At each stop a card tells the story behind it, and the tour remembers which stop you reached"

  These have no final period, matching the existing entries.
- **Why:** `CLAUDE.md` requires a user-facing release note for visible changes.

**Not changed:** `Web/js/city-map.js` (the tour reuses `mapSystem.waypoint` and works around its 25 m auto-clear), `Web/js/controllers.js`, and the Lamp-owned `Web/three/` and `Web/lamp*.js`. No new data source is added, so `credits.json` and the README's Credits section are unchanged.

### Verification (no files)

There are no automated tests. After implementing:
1. Run `Assets/Tools/check-js.sh Web/js/campus-tour.js Web/js/tour-stops.js Web/js/main.js` and confirm it prints no `FAILED` line.
2. Serve `Web/` and play through this checklist:
   1. Press Tour from the car: you are on foot on State St across from the Union, facing it.
   2. Walk to each stop. The line counts down in feet, and each card shows "Stop n of 8".
   3. With a card open, press 2, F, M and a toolbar button: nothing happens. Enter, Space, a click and gamepad A each advance exactly one card.
   4. Get in a car mid-leg: the tour pauses. Drive away and the route back appears. Walk back: it resumes.
   5. Teleport mid-leg: the tour pauses.
   6. Ride a bus: the tour pauses.
   7. Reload on stop 4's card: the button reads "Resume tour", and resuming drops you at stop 4's point, walking to stop 5.
   8. Reload on stop 8's card: the ✓ badge shows and the button reads "Tour" (the tour was finished on arrival).
   9. Finish the tour normally: the done card appears with "Finish", the ✓ badge shows, and the badge survives a reload.
   10. Get in a car mid-leg and drive more than 25 m away: the maize route now points back to where you left the walk.
   11. Resume toward stop 3 and stop 5: you land beside the Cube and beside the M, not on them.
   12. Turn on clean view (H) during a tour: the Tour button and the tour line stay visible (the place name hides).
   13. Turn on split screen during a tour: the tour stops and the button hides.
   14. Reset game during a tour: the tour stops, and its progress is kept.
   15. Hold Enter as you walk into a stop: the card stays open until a fresh press.
   16. Open the Teleport menu and walk into a stop: the menu closes when the card opens.
   17. On a touch screen, hold the stick into a stop: the player stops when the card opens.
3. Have a person fact-check the eight card texts and the done card.
