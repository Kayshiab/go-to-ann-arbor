# Step 11: Polish (sound cues, hit feedback, a tutorial hint)

Companion to `DESIGN-build-mode.md` and the step 1 to 10 specs. After this step, every action in Build Mode makes a sound and shows a mark at the crosshair, a refused action says why without being missed, and a first-time player is told what to do next, one hint at a time.

## Findings from the code
- **Sounds come from one call.** `BuildMode` gets `cue(kind, at, intensity)` from `main.js` (`audioSystem.cue`). The sounds in `audio-events.js` that fit are `thud`, `crash`, `clang` (a metal ring, lower when harder), `whup` and `flick` (slaps), `pop` (an exhaust pop, crisp or rowdy), `creak`, `splash` and `buschime` (a two-note chime). No new sound files are needed.
- **What's silent today.**
  - A shot makes no sound at all.
  - A swing at nothing is silent. Step 4's AC11 asked for a lighter sound, which was never added.
  - Placing a metal piece thuds like wood.
  - A refused placement ("Blocked", "Need 10 wood") only shows a rising pop.
  - Finding a gun in a chest gives only the chest's creak.
- **Feedback today is one thing.** `pop(text, mat)` floats text up from the crosshair and pulses a counter. Nothing shows how many hits a tree or car has left, or that a shot landed.
- **Notices exist.** Golf and fishing get `notice: (t, secs) => showNotice(t, secs)` from `main.js`. Build Mode doesn't take it yet.
- **The crosshair is one `div`** (`.build-crosshair`, `index.html:265`), so it can take a CSS class for a hit mark or a shake.

## Work
1. **Sounds** (`build-mode.js`, through `this.cue`):

   | Action | Cue | Notes |
   |---|---|---|
   | A shot | `pop` (crisp) at the player | Marker intensity 0.5, Rapid 0.35, Scatter 0.9 (rowdy) |
   | Paint landing | `splash` at the nearest hit | Only within 25 m and at most once per 150 ms, quiet (0.3) |
   | A swing at nothing | `whup` at the player | 0.3 |
   | Placing a wood piece | `thud` | As now |
   | Placing a metal piece | `clang` | 0.5 |
   | A refused placement or a locked gun | `flick` at the player | 0.2, at most once per 300 ms |
   | A gun from a chest | `buschime` after the creak | 0.4 s later |

2. **Hit feedback** (`build-mode.js`, `index.html`, `style.css`):
   - **A hit mark.** When a shot lands, or a swing hits something, the crosshair shows four short ticks for 150 ms (CSS class `hit`, restarted each time). A felling or breaking hit shows them larger, in the material's color.
   - **A target bar.** A small bar under the crosshair shows the hits left on what's being chopped (`taken / need`, drained from full to empty) with the target's name ("Oak tree", "Parked car", "Hydrant"). It shows on each hit and fades out 1.5 s after the last one, or at once when the target breaks.
   - **A refusal.** A refused click shakes the crosshair (a 200 ms CSS wiggle) and the ghost flashes red twice, as well as the pop text.

3. **A tutorial hint** (`build-mode.js`, plus `notice` passed in from `main.js` like golf's):
   - Hints show as notices, each only once per page load, in this order, and each only when its moment comes:
     1. Entering the mode for the first time: "Pickaxe trees and cars for wood and metal. Mouse wheel changes tool."
     2. The first material gathered: "Scroll to Build and click to place a wall."
     3. The first piece placed: "Z changes the piece, right-click turns it, [ ] changes the material."
     4. The first chest in sight: "Press F to open a chest for new guns."
   - A hint is skipped if what it teaches has already been done (for example, a piece placed before hint 2 shows skips hint 2).
   - Each shows for 5 s. A new hint waits until the one before has gone.

## Decisions to confirm
- **Reuse the game's sounds, no new files.** The shot is an exhaust pop, which reads as a paintball "thwip" when quiet. Alternative: make a synthesized shot in `audio-synthesis.js`, which is more work and more risk.
- **Hints once per page load, not saved.** That fits the "nothing persists" scope. A player who reloads sees them again.
- **Hints use the game's notice, not a new panel,** so they look like the rest of the game.
- **No screen shake on hits.** It fights the orbit camera and can make players feel sick.

## Acceptance criteria
Test on desktop Chrome in Build Mode, on foot, sound on.

**Sounds**
- **AC1.** Each gun's shot makes a sound, and Scatter's is clearly louder than Rapid's. Holding Rapid for 3 s makes no clipping or pile-up (the audio system's event limit holds).
- **AC2.** Paint hitting within 25 m makes a soft splash. Paint farther away is silent.
- **AC3.** A swing at nothing makes a whoosh. A hit on wood thuds, a hit on metal crashes softly, as in step 5.
- **AC4.** Placing a wood piece thuds and a metal one clangs.
- **AC5.** A refused placement and `[` with no other gun make a short click, at most once per 300 ms however fast you click.
- **AC6.** Opening a chest that gives a gun creaks, then chimes. One with no gun only creaks.

**Feedback**
- **AC7.** A shot that lands shows the crosshair's hit mark. A shot into the sky doesn't.
- **AC8.** Chopping a 7-hit tree, the bar under the crosshair shows the tree's name and drops by one seventh on each hit. It's gone when the tree falls, and it fades 1.5 s after you stop.
- **AC9.** Switching to another target mid-chop shows the new target's own hits left.
- **AC10.** A refused placement shakes the crosshair and flashes the ghost red as well as showing the pop text.

**Hints**
- **AC11.** On a fresh page, entering Build Mode shows hint 1. Gathering the first material shows hint 2, and placing the first piece shows hint 3. Walking up to a chest shows hint 4.
- **AC12.** No hint shows twice in a page load, including after leaving and re-entering the mode. Hints never overlap.
- **AC13.** Placing a piece before hint 2 appears skips hint 2.

**Nothing else changes**
- **AC14.** Steps 1 to 10 checks still hold. Golf's and fishing's notices still show.
- **AC15.** No new console errors. `Assets/Tools/check-js.sh` reports no `FAILED` lines. A shot still costs under 2 ms.

## Risks
1. **Audio limits.** Rapid fires about 10 shots a second. With a splash too, that's 20 events a second. The splash's 150 ms gap and the audio system's own event cap should hold it, but listen for dropped car sounds while firing.
2. **The `pop` sound may read as a car backfire.** If it does, swap it for `flick` at a higher pitch.
3. **Notices collide.** A teleport or a recording notice could arrive at the same moment as a hint. The game's notice replaces the old text, so a hint can be lost. Queue hints only behind other hints.

## Not in this step
Music, new recorded sounds, a hint panel or menu, saved settings, damage numbers on paint, vibration.

## Implementation notes (found while building)
- `audioSystem.cue` now takes a fourth `options` argument, spread under `intensity`, so `pop` can be rowdy for the Scatter. main.js passes it through.
- The hit mark is its own `.build-hitmark` element, not a class on `.build-crosshair`, because the crosshair has a CSS mask that would hide the ticks. The shake class (`refuse`) is on the crosshair itself.
- The target bar is `.build-target`, with the name and a track. It is cleared in `quit()` and on a breaking hit. The `style.css` link's `?v=` was bumped so the new rules load.
- The ghost's red flash is a third, brighter material in `BuildPlacer`, used for two 100 ms flashes in `update()` after `flash()`. It only shows while the Build tool is out.
- Hints are marked as shown when queued (so a repeat trigger can't queue twice) and are checked again when their turn comes: hint 2 is dropped if a piece has been placed, hint 4 if a chest has been opened. Hints 2 and 3 are triggered by gathering (a chop or a chest's loot) and by placing.
- A tree's name goes by its hit count: 4 or fewer is "Sapling", 8 or fewer "Tree", more "Old tree". Props use the `NAMES` map in build-mode.js.
- The splash's 25 m test uses the hit point's distance from the player, not the ray distance from the camera.
- The "no other gun" refusal shakes the crosshair and clicks but doesn't flash the ghost (it isn't out).
- Not tested in a browser.
- (Review) A hint queued when the mode is left waits for the mode to come back, rather than showing over driving or golf. The 5 s per hint is counted on game time in `update(dt)`, like the notice itself.
- (Review) Shots and splashes pass `bump: false` to `cue`, so a full sound pool drops them rather than cutting off a crash or a horn.
