# Step 1: Mode shell

Companion to `DESIGN-build-mode.md`. After this step you can press a key to enter Build Mode, see a crosshair, a tool bar and an empty inventory, press the key again to leave, and nothing else in the game behaves differently. There is no shooting, harvesting or building yet.

## Findings from the code (so the plan fits what's there)
- **G is already taken.** `main.js:3040` uses G for towing and launching a boat, so the toggle can't be G as the design doc says. `KeyY`, `KeyU` and `KeyO` are unused anywhere in `Web/`. This plan uses **Y**; change it if you prefer another.
- **Fishing is the right template, golf is too big.** `fishing-play.js` is 1,261 lines and `golf-play.js` is 1,200. Both are classes built as `new X({ scene, cm, cameraSystem, notice, onChange })` in `main.js` (~line 1238) with `active`, `start()`, `quit()`, `update(dt)`, `dispose()`.
- **Unlike golf and fishing, Build Mode must not freeze the player.** They set `p.golf` / `p.fishing`, which stops walking (`controllers.js:3968`). Build Mode only sets a flag, and the player keeps walking.
- **The hint bar is data.** `controlHints.<mode>` (`main.js` ~1664) plus a mode-name remap in `renderControlHints` (~1772) is all it takes to show Build Mode's keys.
- **Left-drag already orbits the camera** (`cameras.js:98`). That decides how aiming works in this step (see Open decision).

## Work
1. **`Web/js/build-mode.js`** (new). `class BuildMode` with the same constructor and `active`, `start()`, `quit()`, `update(dt)`, `dispose()` shape as `FishingPlay`. It owns:
   - `tool`: `'gun' | 'pickaxe' | 'build'`, default `'gun'`. The mouse wheel cycles the tool while the mode is on. Number keys are out: 1 to 5 are the travel keys, and `Digit6` and `Digit7` are also used in `main.js`.
   - `inventory`: `{ wood: 0, metal: 0 }`.
   - `aimRay()`: a `THREE.Ray` from the camera through screen centre. Used by later steps. In this step it only drives a debug log line.
2. **`Web/index.html`** and **`Web/css/style.css`**. Add a `#build-hud` block, hidden by default: a centre crosshair, a bottom-centre tool bar with the current tool highlighted, and a wood/metal counter. Match the existing translucent dark HUD style.
3. **`Web/js/main.js`**, five small hooks:
   - Construct `new BuildMode(...)` beside `golf` and `fishing`, with the same `onChange` that refreshes hints.
   - Add `case 'KeyY'` to the keydown switch near line 3040. It toggles only when `activeMode === 'person'`, and not while sitting, golfing, fishing, on a swing, on a bus, falling or under a parachute.
   - Add `controlHints.build` (Aim, Tool, Leave Build Mode) and `if (mode === 'person' && build.active) mode = 'build'` in `renderControlHints`.
   - Call `build.update(dt)` next to `golf.update(dt)` (~line 3509).
   - Leave the mode (`build.quit()`) wherever `golf.quit()` already runs on a mode change (~lines 1896 and 2161), and call `build.dispose()` in `dispose()`.
4. **No persistence.** Don't add a `snapshot` or `restore`; the design says nothing survives a reload.

## Open decision: how the mouse aims in this step
- **Recommended: keep drag-to-orbit, fixed centre crosshair.** The crosshair marks screen centre and `aimRay()` points through it. Nothing in `cameras.js` changes, so risk is low. Aiming isn't Fortnite-smooth, but later steps (shooting, hitting) work against the ray.
- **Alternative: pointer lock.** Click to capture the mouse and look with it. It feels right but means changing `cameras.js` and how the walking camera frames the player (`WALK_CAMERA`), which I haven't read yet. If you want it, make it step 1b.

## Acceptance criteria
Step 1 is done when every item passes. Each is a yes/no check. Test on desktop Chrome, starting a fresh page load on foot unless it says otherwise.

**Entering and leaving**
- **AC1.** On foot and standing still, pressing Y shows `#build-hud` within one frame. Pressing Y again hides it within one frame.
- **AC2.** While in Build Mode, `build.active` is `true`. Outside it, `build.active` is `false`.
- **AC3.** Y does nothing (no HUD, no error) when any of these is true: driving a car, riding the bike, flying, paddling, sitting, on a bus, on a swing, golfing, fishing, falling, or under a parachute.
- **AC4.** Y does not tow or launch a boat, and G still does (G is unchanged).

**What the HUD shows**
- **AC5.** On entry, the HUD shows a crosshair centred within 2 px of the canvas centre, a tool bar with three tools (Gun, Pickaxe, Build) with Gun highlighted, and the counters `Wood 0` and `Metal 0`.
- **AC6.** The HUD stays centred and fully visible at window widths from 1024 to 2560 px and does not overlap the minimap, speed gauge or top-right buttons.
- **AC7.** The hint bar (`#hud-controls-hint`) lists Aim, Tool and Leave Build Mode while the mode is on, and goes back to the normal on-foot hints after leaving. It lists no controller (pad) hints, since it's desktop only.

**Tools**
- **AC8.** Scrolling the mouse wheel moves the highlight Gun → Pickaxe → Build → Gun, one step per wheel notch, and the reverse direction goes the other way.
- **AC9.** The wheel does nothing outside Build Mode. Number keys 1 to 5 still travel as before, including while in Build Mode.
- **AC10.** The highlighted tool is the only visible effect of a tool change: no sound, no projectile, no inventory change.

**Playing normally inside the mode**
- **AC11.** While in Build Mode you can still walk, run, jump and crouch, and left-drag still orbits the camera. Movement speed matches normal walking (compare over 10 m).
- **AC12.** `build.aimRay()` returns a ray whose origin is the camera position and whose direction passes through the crosshair, within 0.5° of the camera's forward direction at screen centre.

**Leaving automatically**
- **AC13.** From Build Mode, each of these turns it off and hides the HUD: pressing F to get into a car, pressing 2, 3, 4 or 5 to travel, and teleporting from the menu.
- **AC14.** Leaving by any route restores the on-foot hint bar and the get-in prompt.

**Nothing else changes**
- **AC15.** Reloading the page while in Build Mode starts out of it, with the HUD hidden.
- **AC16.** A full golf shot and a fishing cast play as before, with the same hints.
- **AC17.** No new errors or warnings in the browser console during AC1 to AC16.
- **AC18.** `Assets/Tools/check-js.sh` reports no `FAILED` lines. It only checks syntax, so it doesn't replace the checks above.
- **AC19.** Frame rate while idle in Build Mode is within 5% of the same spot out of it, using the `[frame]` log lines.

## Not in this step
Firing, splatter, the pickaxe doing anything, inventory changing, and any building. Tool switching only changes which tool is highlighted.
