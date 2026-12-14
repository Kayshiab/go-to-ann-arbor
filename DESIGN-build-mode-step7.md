# Step 7: Build collision

Companion to `DESIGN-build-mode.md` and the step 1 to 6 specs. After this step, placed walls stop the player, and floors can be walked onto, stood on, jumped on and walked off. Cars hit walls and drive over low floors. Paintball shots splat on pieces, and the follow camera comes in when a built wall is behind the player. Step 6 made pieces visual only, with a collider-shaped `box` and an `onAdd` hook. This step turns each piece into a real collider through that hook. Ramps (step 8) and roofs (step 9) build on the rules set here.

## Findings from the code
- **Any box already blocks.** `buildingContact` (`controllers.js:435`) tests a collider's footprint and its height against the body (feet to 1.9 m on foot, 1.8 m in a car). A wall added as a collider stops walking and driving with no new code.
- **Adding at runtime.** `addColliders(list)` (`main.js:609`) pushes a box into `allColliders`, which is `cm.colliders` (`main.js:1026`), and calls `refreshCollider` (`controllers.js:3167`) on every player's 48 m cells, so split screen gets it too. `layDown` (`main.js:806-837`) only calls `refreshCollider`. Its trunk is never in `allColliders`, so `dropColliderCells` (`main.js:642`) loses it on the next rebuild. Pieces must go through `addColliders`.
- **A floor can't be stood on today.** On foot, `personRoof` (`controllers.js:4487`) only treats a collider as ground if it's at least 2.2 m tall, has no `stepOn`, `thin`, `knock`, `parked`, `stand` or `onHit`, and its top is at most 0.6 m above the feet. A 0.2 m floor fails the height rule, so it's a 0.2 m wall. A 3 m wall passes, so its top could be stood on from a floor at the level above. `carRoof` (`controllers.js:4467`) has the same 2.2 m rule.
- **The order matters.** `updatePerson` pushes the body out of colliders (`controllers.js:4044`) before it finds the ground with `personRoof` (`controllers.js:4056`). Only last frame's roofs are skipped as walls (`controllers.js:2758`). So a floor's edge pushes the player back before their centre is ever over it. The existing way past this is `c.stepOn(x, z, y, mode, climb)`: when it returns true, the box isn't a wall (`controllers.js:2748`). The lying poles (`main.js:818`) and the bleachers (`bleachers.js:108`) use it.
- **Edges.** `roofHeightAt` (`controllers.js:392`) pads a plain box by 0.5 m, so the player would stand half a metre past a floor's edge. A box with an `obb` is exact (`controllers.js:418-421`).
- **Jumping and falling.** A jump starts at 5.2 m/s against 14.5 m/s² (`controllers.js:4082`, `4091`), so its peak is 0.93 m. With the 0.6 m step, the highest ledge you can get onto is about 1.5 m. A 3 m level can't be reached without a ramp. Walking off an edge falls under gravity once the drop is over 0.3 m, and there's no fall damage on foot (only a parachute splat, `controllers.js:3692`).
- **No tunnelling.** `dt` is clamped to 0.05 s (`main.js:3508`), so a run at 8.2 m/s moves 0.41 m a frame, less than the 0.48 m body radius. Cars step at 120 Hz (`controllers.js:4190`), which is 0.25 m a step at 30 m/s.
- **Cars.** A car that hits a collider bounces off it through `carWallImpulse` and reports a crash. `smashWall` throws debris only for a box with `c.wall` (`controllers.js:2970`), so a built wall stops a car without debris.
- **Shots miss thin things.** `traceRay` marches in 0.5 m steps (`paintball.js:16`), so most rays step over a 0.2 m piece. Its wall normal tries points 0.35 m around the hit (`paintball.js:120`), which all fall outside a 0.2 m wall.
- **The camera misses them too.** `pullClear` (`cameras.js:567-579`) samples `solidAt` about once per metre from the head to the camera. The camera is 4.8 m back and 2.4 m up (`controllers.js:315`), so inside a 4 m room it sits outside a wall that's 0.2 m thick. `solidAt` (`controllers.js:4542`) also has the 2.2 m rule.
- **Tools.** `chop()` and the chest prompt use `castWorldRay` to find what hides a target (`build-mode.js:252`, `147`), so a fixed ray covers both. `pickTarget` (`harvest.js:89`) only picks `knock` and `parked` boxes, so a piece is never harvested.
- **Placement would break.** `blockedBy` (`build-place.js:80-105`) tests the piece against every collider with a 5 cm shrink. Two walls meeting at a corner overlap by 0.1 m, and a level-1 floor overlaps the tops of the walls under it. Once pieces are colliders, both would be refused.
- **The player box.** Placement tests a 0.7 m square (`build-place.js:12`), but the walking body is a 0.48 m radius. A wall 0.4 m from the player is allowed and then shoves them 8 cm. The player's own car isn't a collider while it's theirs (`meetOwnCar`, `controllers.js:2618`), so nothing stops a wall being placed through it.
- **Traffic** doesn't read colliders. It only stops for `stillBodies()` (`main.js:2516`).

## Work
1. **`Web/js/build-grid.js`**:
   - `export const STEP_UP = 0.6` (the same step `personRoof` allows).
   - `colliderOf(piece)`: the piece's `box` plus `obb: { cx, cz, hx, hz, cs: 1, sn: 0 }` and `build: piece`. A floor also gets `stepOn: (x, z, y, mode) => (mode === 'person' || mode === 'car') && c.maxY <= y + STEP_UP`. It ignores the speed-based `climb`, so a run can't skip a ledge that `personRoof` won't stand on. Walls get no `stepOn`.
   - `add()` sets `piece.collider = colliderOf(piece)` before it calls `onAdd`.
2. **`Web/js/build-mode.js`** (shared, two lines): the constructor takes `addColliders` and sets `this.grid.onAdd = (p) => addColliders?.([p.collider])`.
3. **`Web/js/main.js`** (shared, one line): pass `addColliders` in the `new BuildMode({...})` options (`main.js:1245`).
4. **`Web/js/controllers.js`** (shared, three conditions):
   - `personRoof` (`4492`): `k.stepOn` and the 2.2 m rule don't apply to `k.build`.
   - `carRoof` (`4473`): the 2.2 m rule doesn't apply to `k.build`.
   - `solidAt` (`4544`): a `k.build` wall counts. It's tested against its box padded by 0.5 m on each side, the way `roofHeightAt` pads plain boxes, so the 1 m samples can't step over it. A `k.build` floor is skipped.
5. **`Web/js/paintball.js`**: in `traceRay`, the march skips `c.build` boxes. A ray-box slab test against the `c.build` boxes in `near` finds the nearest one and the face it enters. If the march finds nothing nearer, that's the hit: the face's normal, `kind: 'roof'` for a top face and `'wall'` otherwise.
6. **`Web/js/build-place.js`**:
   - `blockedBy` skips `c.build` colliders. The grid's keys already keep pieces apart.
   - The player box becomes 0.96 m square (the walking radius). Placement is also refused if the piece overlaps the player's own car box (`cm.entities.car`: `position`, `heading`, `boxW`, `boxL`, 1.8 m tall), unless they're driving it.
   - `target()` keeps its own slab loop. Only its "step 7" comment changes.

## Decisions to confirm
- **A 0.6 m step onto floors.** This is the step `personRoof` already uses for roofs. Recommended, so a level-0 floor on gentle ground is walked onto and a floor up to about 1.5 m is jumped onto. Alternative: 0.3 m, like a curb. Then most floors on a slope can only be jumped onto.
- **Exact edges (`obb`).** Recommended: you stand on the floor and not on the air next to it. Alternative: plain boxes, with the 0.5 m pad that `roofHeightAt` gives them.
- **Cars.** Recommended: walls stop cars, and a floor no more than 0.6 m above the wheels is driven over. Alternative: floors are walls to cars too, which means a car stops dead at a 2 cm lip.
- **Splats on pieces.** Recommended: yes, with the exact slab test. Splats on your own walls are the natural use of the gun. Alternative: leave the march alone, and most shots go through pieces.
- **The camera.** Recommended: built walls pull the camera in, padded by 0.5 m, and floors don't (ceilings come with roofs in step 9). Alternative: no camera change, so inside a room the camera sits behind a wall.
- **A wider player box for placing** (0.96 m, not 0.7 m). Recommended, so nothing is placed that then shoves the player. Alternative: keep 0.7 m and accept a shove of up to 13 cm.
- **Still no support rule.** Step 6 left this for step 7. Recommended: keep pieces able to float, so this step stays about collision. Alternative: a piece needs a neighbour or the ground within 0.5 m.
- **Traffic ignores pieces.** Recommended for now. Alternative: add walls that stand on a road to `stillBodies()`, so traffic stops short of them. That's one line in `main.js`, but it costs something every frame.
- **Getting up to level 1 before ramps.** Recommended: the console only (see the ACs). Alternative: a temporary debug key that lifts the player one level. It would have to be removed in step 8.

## Acceptance criteria
Test on desktop Chrome, on foot, in the third-person camera, with 200 wood (`build.inventory.wood = 200; build.draw()`) unless it says otherwise. To reach level 1 before ramps, stand under a level-1 floor and run `const p = build.cm.entities.person; p.position.y = <floor maxY> + 0.5` in the console. The player drops onto the floor.

**Walls**
- **AC1.** Walking or running into a wall stops the player at its face. Their centre stays at least 0.57 m from the wall's middle (0.48 m radius plus 0.1 m half-thickness, minus 1 cm). Walking into it at an angle slides along it.
- **AC2.** Inside four level-0 walls on one cell, 30 s of walking, running, jumping and pushing into the corners never gets the player out.
- **AC3.** A level-1 wall with nothing under it can be walked under. Standing on a level-1 floor, a level-1 wall on its edge blocks the player.

**Floors**
- **AC4.** On flat ground, the player walks onto a level-0 floor without stopping. Within 0.1 s their feet are at its top (`p.position.y` is within 1 cm of `box.maxY`), and the feet are planted on it.
- **AC5.** Walking off a floor's edge, the player is on the ground once their centre is more than 5 cm past the edge. They never stand on air beside it.
- **AC6.** On a slope plot, a floor edge up to 0.6 m above the feet is walked onto. One 0.6 to 1.4 m above is a wall until the player jumps, and then they land on it. One more than 1.6 m above can't be reached.
- **AC7.** On a level-1 floor (reached through the console), the player can walk the whole floor and jump on it. Walking off its edge, they fall 3 m and land on their feet, with no knock-down.
- **AC8.** Under a level-1 floor, the player walks and jumps freely and is never stuck or lifted onto it.

**Placing**
- **AC9.** A level-0 floor placed under the player's feet is allowed, and they stand on it the next frame. A wall within 0.48 m of the player's centre is refused (`Blocked`). A wall through the player's parked car is refused.
- **AC10.** Two walls meeting at a corner, a floor on four walls, and a wall on top of another can all still be placed (step 6's AC12).

**Cars**
- **AC11.** A car driven into a wall at 30 mph and at 60 mph stops or bounces off it with a crash sound and no wall debris, and never ends up on the far side.
- **AC12.** A car drives onto and off a level-0 floor on flat ground, and under a level-1 floor.

**Shots, tools and the camera**
- **AC13.** 20 Marker shots at a wall's face from 3 m to 60 m and at angles up to 60° all splat on the face, lying flat on it within 5°. 20 shots at a floor's top all splat on the top. No paint lands on anything behind a piece.
- **AC14.** A tree more than 1 m behind a built wall, with the wall between the camera and the tree, can't be chopped. A chest behind a wall shows no prompt. A swing at a piece takes nothing and doesn't change it.
- **AC15.** Inside a four-wall room, the camera comes in inside the room within 0.2 s and the player stays in view. Out of the room it eases back to its normal distance.

**Data and persistence**
- **AC16.** Each piece in `build.grid.pieces` has a `collider` with `build` set to the piece. `cm.colliders.length` grows by one for each piece placed.
- **AC17.** Collision still holds after leaving Build Mode, after a teleport away and back, after getting in and out of a car, and for the second player in split screen.

**Nothing else changes**
- **AC18.** Step 6's checks still hold, except AC17, which this step replaces: pieces are now solid. Steps 1 to 5 and 10 still hold (guns, the pickaxe on trees and props, chests).
- **AC19.** Building roofs (landed on by parachute), parking decks, bleachers, felled trunks and lying poles behave as before.
- **AC20.** With 200 pieces inside one 48 m cell, walking and the camera cost under 0.5 ms more a frame than with none. A placement costs under 2 ms. No new console errors. `Assets/Tools/check-js.sh` reports no `FAILED` lines.

## Risks
1. **Merge conflicts in shared files.** The edits are three conditions in `controllers.js`, one line in `main.js`, two lines in `build-mode.js`, and a contained block in `paintball.js`. Step 8 will edit `personRoof` and `stepOn` again for slopes.
2. **Cost of many pieces.** `nearColliders` returns whole 48 m cells and sorts them on every call. A big build in one cell adds to every `personRoof`, `solidAt`, `resolveHorizontalCollision` and `castWorldRay` call. Measure AC20. If it's too slow, keep a separate small grid for pieces.
3. **Floor `stepOn` in other places.** A shoved parked car also calls `stepOn` with `'car'` (`controllers.js:3146`). It will slide over a low floor and sink into it. That's rare and accepted.
4. **Wall tops can be stood on** from a floor at the level above. Since the box is exact, they're 0.2 m wide. That's fine (Fortnite allows it).
5. **No head bump.** A jump under a level-1 floor pokes the head about 3 cm into it. Ceilings that stop a jump are left out.
6. **The camera's padding** can pull it in when the player stands within 0.5 m of a wall's end. Tune it by eye.
7. **Harvest slack.** `pickTarget` lets the world hide a target only if it's more than 1 m nearer (step 4's notes), so a tree within 1 m behind a built wall can still be chopped.
8. **Boxing yourself in** with four walls is possible, as in Fortnite. Getting out needs a teleport until pieces can be removed (step 12).

## Not in this step
Ramps (step 8) and roofs (step 9); damaging, editing or removing pieces (step 12); a support rule; head bumps on ceilings; traffic, pedestrians and animals avoiding pieces; bikes riding over floors (a floor's edge is a low wall to a bike); landing the helicopter on pieces; pieces placed over a chest; saving builds across reloads.

## Implementation notes (found while building)
- `cameras.js` needed no edit: `pullClear` only calls `solidAt`, so the camera change is wholly in `controllers.js solidAt`.
- `solidAt` tests a built wall against its padded box directly (`nearColliders` returns whole 48 m cells, so the box check is explicit), and skips floors.
- In `traceRay` the march is cut short at the nearest built piece's slab entry (`limit`), so a nearer world hit still wins. A ray that starts inside a piece, or whose entry is nearer than `minDist`, is not stopped by it. A bottom face reports `kind: 'wall'` with a downward normal.
- `blockedBy`'s car test is a separating-axis test of the piece's footprint against the car's turned rectangle (`overlapsCar`), skipped while `cm.activeMode === 'car'`.
