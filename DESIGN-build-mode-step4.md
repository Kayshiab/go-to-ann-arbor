# Step 4: The pickaxe and harvesting trees (and a gun and pickaxe in your hand)

Companion to `DESIGN-build-mode.md` and the earlier step specs. After this step, in Build Mode with the Pickaxe tool, a click swings at the tree under the crosshair. Each hit gives wood, and after enough hits the tree falls and gives a bonus. The character also holds the tool you've selected: a pickaxe, or a gun colored like the paint it fires. The held items are the visible half of the feature, which steps 1 to 3 left out.

## Findings from the code
- **Felling already exists.** `knockdowns.js` knocks a tree over about its foot with a falling animation, a bounce, a `thud` cue (through `onLand` in `main.js`) and a collider for the trunk lying where it fell (`layDown`). It's reached through `cm.knockdowns.hit(collider, speed, mass, dx, dz)`. The game's felling speed formula is private, but the result depends on `speed` against a threshold that shrinks with `mass`. A call like `hit(collider, 4, 1e6, dx, dz)` always fells, and falls at a natural pace (about 1 rad/s) rather than snapping over.
- **Tree colliders are live.** Trees are thin box colliders (`obstacleBox` in `main.js:686`) with `knock: { kind: 'tree', trunk, height, fixed, down }`, added and removed as trees stream in and out (`addColliders`, `main.js:609`). They're in `cm.nearColliders`, so the step 2 spatial index finds them. `fixed` trees (champion and spreading trees) are solid but are never knocked over, and they have no `knock`.
- **A felled tree sets `collider.maxY = -1e6`** so it's no longer in the way, and a new collider for the lying trunk is added. A tree with `knock.down` is already felled and must be skipped.
- **The click detector and the hold rule from steps 2 and 3 can be reused unchanged.** `BuildMode.click()` and `update()` already look at the current tool. The pickaxe just needs its own handler. Hold-to-repeat applies to it the same way it does to Rapid.
- **Held items need a position, not a bone.** The player's arms aren't driven by a general "hold this" system. `fishing-play.js` positions the rod from `p.position` and `p.heading` with fixed offsets (`hand = [-0.12, 1.08, 0.32]` and the helpers `wx`/`wz`). The same approach works here: a small mesh placed at a fixed offset in the player's own frame, with its own swing animation. The arms won't visibly hold it.
- **Step 1 resets the inventory on entering Build Mode** (`start()` zeroes it). With wood to keep, that has to go.

## Work

### 4a: Harvesting
1. **`Web/js/harvest.js`** (new):
   - `pickTree(cm, origin, dir, behind, reach, player)` returns `{ collider, item, point, dist }` or `null`. It gathers `nearColliders` near the player, keeps those with `knock?.kind === 'tree'` and not `knock.down`, and intersects the camera ray with each collider's box (the ray-box slab test). The nearest hit wins. A tree counts only if its foot is within **3 m** of the player horizontally, and only if nothing nearer blocks the ray: compare against `castWorldRay`'s distance, so a tree behind a wall isn't chopped.
   - `treeHits(trunk)`: how many hits a tree takes, `clamp(round(trunk * 24), 3, 12)`. A sapling takes 3 and an old oak 12.
   - `WOOD_PER_HIT = 10` and `WOOD_BONUS = 25` on the felling hit.
2. **`Web/js/build-mode.js`**:
   - The Pickaxe tool uses the same click and hold rules as the Gun: a click is one swing. Holding still keeps swinging, with a gap of 600 ms. Moving more than 5 px turns it into an orbit drag.
   - A swing finds a tree with `pickTree`. On a hit: wood goes up by 10, the tree's remaining hits go down by one (kept in a `WeakMap` by collider), and the HUD counter updates. On the last hit the bonus is added too, and `cm.knockdowns.hit(collider, 4, 1e6, dx, dz)` fells it, with `(dx, dz)` pointing away from the player. A swing at nothing just swings.
   - A swing at a tree with `fixed` set gives no wood, plays no thud and shows a short notice, "Too big to cut".
   - **Keep the inventory when the mode is left and re-entered.** Remove the reset from `start()`. It still resets on reload.
3. **Feedback** (so a swing is never silent): the `thud` cue at the hit (`audioSystem.cue('thud', ...)`, passed in as a callback from `main.js`), a short `+10` that floats up from the crosshair, and a quick pulse on the Wood counter. A miss makes a lighter sound only.

### 4b: Held items
4. **`Web/js/held-items.js`** (new):
   - A small group parented to the scene, positioned each frame from `p.position` and `p.heading` at a fixed offset near the right hand.
   - A **pickaxe**: a handle and a head, built from boxes. A **gun**: a body and a barrel, colored with the selected gun's color. It's swapped when you change guns with `[` `]`.
   - Visible only in Build Mode and only for the selected tool. Nothing is shown for the Build tool yet.
   - Animation: a pickaxe swing (the whole tool rotates about the wrist over about 0.25 s, with a short return) timed to the swing. A gun kick (a small backward move and recovery over about 0.1 s) on each shot.
5. **`build-mode.js`** tells `held-items.js` when a swing or a shot happens, and which tool and gun are selected.

## Decisions to confirm
- **Hold to keep swinging.** The pickaxe repeats while held still, the way Rapid does, with the same 5 px drag rule. Alternative: click-only, one swing per click. Chopping a big oak takes 12 hits, so I recommend repeating.
- **Wood per hit and bonus:** 10 and 25. A sapling gives 55 in all (3 hits), an old oak 145 (12 hits plus the bonus). These are placeholders to tune once building costs exist in steps 6 to 9.
- **Reach is 3 m from the player,** not from the camera.
- **Held items are placed, not rigged.** The tool floats at the hand's position and the arms don't grip it. A true rigged hold would mean changing the pedestrian rig, which is out of scope here.
- **Only trees in step 4.** Cars, signs, poles and props come in step 5.

## Acceptance criteria
Test on desktop Chrome in Build Mode, on foot, with the Pickaxe tool unless it says otherwise. Use a street tree.

**Harvesting**
- **AC1.** Standing within 3 m of a street tree with it under the crosshair, one click adds 10 wood and the counter shows it within one frame.
- **AC2.** A tree with `treeHits` = N falls on the Nth hit, and that hit gives 10 + 25 = 35 wood. The first N-1 hits give 10 each. (Check a sapling and a large tree.)
- **AC3.** A felled tree falls away from the player, lands with a thud, and stays down. Swinging at it again gives nothing.
- **AC4.** The felled tree no longer blocks walking where it stood, and its lying trunk blocks the player where it lies. A car in the street can't drive through the trunk.
- **AC5.** Swinging at a tree more than 3 m from the player gives nothing. Swinging with the crosshair on empty ground or sky gives nothing and raises no error.
- **AC6.** A tree behind a building wall, with the crosshair on the tree and the wall between, isn't harvested.
- **AC7.** A champion or spreading tree gives no wood. (It has no `knock` data, so it can't be told from other thin colliders: no "Too big to cut" notice was possible, and the swing simply finds nothing.)

**Input**
- **AC8.** Holding the button still on a tree swings every 600 ms (±100 ms), with the 300 ms start delay, and stops on release. Moving the mouse more than 5 px stops swinging and orbits the camera.
- **AC9.** Clicking with the Gun tool still fires and doesn't swing. Clicking with the Pickaxe doesn't paint. Step 3's checks (20 clicks give 20 shots, Rapid hold, Scatter gap) still hold.

**Inventory**
- **AC10.** Wood is kept after leaving Build Mode with `Y` and re-entering, and after a teleport. It's 0 again after reloading the page.

**Feedback**
- **AC11.** Each hit plays a thud and shows a `+10` rising from the crosshair. A miss plays a lighter sound and shows no `+10`.

**Held items**
- **AC12.** In Build Mode with the Gun tool, a gun model is visible at the player's right hand, colored the same as the HUD swatch. `[` and `]` change its color within one frame.
- **AC13.** With the Pickaxe tool, a pickaxe is shown and the gun is hidden. With the Build tool, neither is shown. Leaving Build Mode hides both.
- **AC14.** A swing plays the pickaxe animation once, and a shot plays the gun kick once. The held item never stays posed after the animation.
- **AC15.** The held item stays at the hand while walking, running and turning, and from the first-person camera it doesn't fill the screen.

**Nothing else changes**
- **AC16.** Steps 1 to 3 checks still hold (the mode toggle, the wheel, leaving by vehicle or teleport, splats on ground, wall and water).
- **AC17.** No new console errors. `Assets/Tools/check-js.sh` reports no `FAILED` lines. A swing costs under 2 ms.

## Implementation notes (found while building)
- The scene has `matrixWorldAutoUpdate` off, so a new object's transform never reaches the renderer by itself. `held-items.js` calls `updateMatrixWorld(true)` on its group each frame. (The splat mesh got away with it because its vertices are already in world space.)
- `roofHeightAt` pads a plain box collider by 0.5 m, so the world ray meets a tree's own box about 0.6 m early. `pickTree` only treats the world as hiding a tree if it's more than 1 m nearer.
- Step 2's claim that shots pass through trees was wrong: thin tree, pole and furniture boxes are in `nearColliders`, so shots land on them as `wall` hits.

## Risks
1. **Streamed trees.** A tree collider can be removed between the pick and the fell if the player moves fast. The code must tolerate a collider that's already gone.
2. **Felling bookkeeping.** `knockdowns.hit` marks the tree down and adds a lying-trunk collider through `onRest`/`layDown`, which are wired in `main.js`. If `cm.knockdowns` isn't set up when Build Mode starts, felling fails silently, so check it exists.
3. **Held-item placement.** The offset that looks right while walking may clip the body while turning or running. Expect to tune the numbers by eye.
4. **Tree boxes are coarse.** The collider is a 0.44 m square column up to 6 m, not the trunk's real shape, so a click near the edge of a trunk may miss or a click beside it may hit.

## Not in this step
Cars, signs, poles, hydrants and props (step 5); metal; building (steps 6 to 9); chests; ammo; arms that grip the tool (step 4b in `DESIGN-build-mode.md`); a tool-durability or stamina system.
