# Step 3: Gun variety

Companion to `DESIGN-build-mode.md` and the step 1 and 2 specs. After this step Build Mode has three paintball guns that differ in color, fire rate, spread, pellet count and splash size. You switch between them with `[` and `]`, and the HUD shows which one is in hand. The rest of step 2 (the shot, the splat pool, click detection) stays as it is.

## Findings from the code
- **Step 2 hard-codes one gun.** `build-mode.js` has `FIRE_GAP = 250` and passes `MAIZE` to `splats.add`. `SplatPool.add` already takes a color and a size, so splats need no change. Only the shot and the gun's numbers do.
- **`castWorldRay` gathers colliders on every call** (`paintball.js`). One shot is cheap (0.1 to 0.4 ms measured). A shotgun shot of 8 pellets would gather 8 times, so it needs a version that gathers once and casts many rays.
- **Keys:** Q and E are the helicopter's descend/ascend keys (`controllers.js:634`), the number keys are travel and cameras, `R` is the radio, `T` and `X` are used. `[` and `]` (`BracketLeft`, `BracketRight`) appear nowhere in `Web/`, so they're free. The wheel is already taken by the tools.
- **Left-drag orbits the camera,** so a held mouse button can't simply mean "keep firing". A fast gun needs a hold rule that doesn't fire while you drag (see Decisions).
- **The step 2 stray-shot question is still open.** This spec adds a regression check (AC1) so the shot count is verified against the click count before more is built on it.

## The three guns (data, in `paintball.js`)
| Gun | Color | Gap | Spread | Pellets | Splat size | Auto |
|---|---|---|---|---|---|---|
| Marker | maize `#FFCB05` | 250 ms | 0° | 1 | 0.6 to 1.0 m | no |
| Rapid | blue `#2F7BFF` | 100 ms | 1.5° | 1 | 0.3 to 0.5 m | yes |
| Scatter | magenta `#FF3B8D` | 700 ms | 5° | 8 | 0.25 to 0.5 m | no |

The blue is lighter than Michigan blue (`#00274C`), which vanishes on dark asphalt. Marker behaves exactly as it does in step 2.

## Work
1. **`Web/js/paintball.js`**
   - Add `export const GUNS = [...]` with `{ id, name, color, gap, spread, pellets, size: [min, max], auto }` as in the table.
   - Add `castWorldRays(cm, origin, dirs, maxDist, minDist)`. It gathers colliders once (for the widest ray), then casts each direction and returns an array of hits. `castWorldRay` becomes a one-direction wrapper so step 2 code keeps working.
   - Add `spreadDirections(dir, upHint, degrees, count)`, returning `count` directions spread over a cone of the given half-angle, uniformly over the disc. With `degrees = 0` it returns `dir` unchanged.
   - Raise `MAX_SPLATS` from 400 to 800, since a Scatter shot can add 8 at once.
2. **`Web/js/build-mode.js`**
   - Add `this.gun` (an index into `GUNS`, default 0, kept for the page's life) and `get gunDef()`.
   - `[` and `]` cycle the gun back and forward, wrapping. They work in Build Mode with any tool, and do nothing outside it. They go through a window `keydown` listener added here (not `main.js`'s switch), ignoring repeats and modified keys, as the other shortcuts do.
   - `fire()` uses the gun: the per-gun gap replaces `FIRE_GAP`, the ray directions come from `spreadDirections`, and each hit is added with the gun's color and a random size in its range.
   - Add the hold rule for `auto` guns (see Decisions).
3. **`Web/index.html` and `Web/css/style.css`**: a gun line under the tool row in `#build-hud`: a color swatch and the gun's name, with `[` and `]` keycaps either side. It's drawn dimmer when the tool isn't Gun.
4. **`Web/js/main.js`**: add `[` `]` `Gun` to `controlHints.build`.

## Decisions to confirm
- **Hold-to-fire for Rapid only.** Click-only would cap Rapid at however fast you can click, which makes the gun pointless. The rule: press and hold without moving more than 5 px, and after the usual 300 ms the gun keeps firing at its gap until you release or move. Moving more than 5 px turns it into an orbit drag, as in step 2, and stops firing. Releasing before 300 ms is a normal click shot. Alternative: no auto-fire at all, and Rapid is just a fast click gun.
- **All three guns are available from the start.** Step 10 (chests) will make them unlockable. Nothing here blocks that: a gun is only a row in `GUNS`.
- **No ammo, recoil or sound yet.** They fit later steps.

## Acceptance criteria
Test on desktop Chrome in Build Mode on foot, with the Gun tool unless it says otherwise.

**Regression (step 2)**
- **AC1.** With Marker, 20 separate clicks about half a second apart log exactly 20 `[build] shot` lines. No extra shots appear while dragging or waiting. If this fails, stop and fix it before the rest.
- **AC2.** Marker still leaves one maize splat per click, 0.6 to 1.0 m wide, as in step 2.

**Switching**
- **AC3.** `]` goes Marker, Rapid, Scatter, Marker. `[` goes the other way. Each press updates the HUD within one frame.
- **AC4.** The gun line shows the gun's name and a swatch in the gun's color. It's dimmer when the Pickaxe or Build tool is selected.
- **AC5.** `[` and `]` do nothing outside Build Mode, and they don't affect the camera or any other control.
- **AC6.** The selected gun is kept when leaving and re-entering Build Mode, and is Marker again after a reload.
- **AC7.** The hint bar shows `[ ]` Gun while the mode is on.

**Rapid**
- **AC8.** Rapid splats are blue and 0.3 to 0.5 m wide.
- **AC9.** Holding the button still on Rapid fires a shot every 100 ms, within 30 ms, after the 300 ms delay, and stops on release. Over 2 s of holding, the log shows between 15 and 19 shots.
- **AC10.** Holding then moving more than 5 px stops firing and orbits the camera. No shots fire during the drag.
- **AC11.** Holding on Marker or Scatter does not auto-fire: a hold over 300 ms and release makes no shot.

**Scatter**
- **AC12.** One click makes 8 magenta splats, 0.25 to 0.5 m wide, spread over a cone around the crosshair. At 20 m on flat ground they cover a patch between 1 m and 2.5 m across.
- **AC13.** The next Scatter shot is refused until 700 ms have passed.

**Performance and the pool**
- **AC14.** A Scatter shot costs under 3 ms (the `[build] shot` line reports it), in a dense downtown block.
- **AC15.** After 801 splats the oldest are recycled and exactly 800 are visible. Splat draws stay at one.
- **AC16.** Frame rate with 800 splats on screen is within 5% of the same view with none.

**Nothing else changes**
- **AC17.** The step 1 checks still hold: Y toggles the mode, the wheel changes tools without zooming the camera, and leaving by vehicle or teleport ends the mode.
- **AC18.** Golf and fishing are unchanged. `Assets/Tools/check-js.sh` reports no `FAILED` lines, and the console shows no new errors.

## Risks
1. **Cone math.** Spread directions must be built from the camera's own up and right, or the cone tilts when you look up or down.
2. **Hold detection.** Tracking `pointermove` for the press adds code to the click handler. The drag and click paths must stay as they are, which AC1 and AC10 check.
3. **Blue on lit surfaces.** If the blue washes out in sunlight, brighten it in the table, not in the shader.

## Not in this step
Ammo and reloading, sounds, recoil or a muzzle flash, a flying ball, gun unlocks (step 10), hitting trees, cars or people, and anything to clear paint.
