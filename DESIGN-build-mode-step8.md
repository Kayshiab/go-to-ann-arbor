# Step 8: Ramps

Companion to `DESIGN-build-mode.md` and the step 1 to 7 specs. After this step, `Z` with the Build tool goes Wall, Floor, Ramp. A ramp fills one 4 m cell and rises one 3 m level (36.9°). It rises away from the player, and a right-click turns it. The player walks up and down it smoothly, jumps on and off it, and walks under its high end. Its sides and underside are solid where the slab cuts the body. A car drives up it and flies off the top. Paint splats lie flat on the slope. This is how the player first gets up to level 1 without the console. Step 7's rules for walls and floors (exact edges, the 0.6 m step, splats by an exact ray test) are the contract this step builds on.

## Findings from the code
- **A box can't be a slope.** Step 7 makes a floor standable through `personRoof` (`controllers.js:4487`), which reads `roofHeightAt` (`controllers.js:392`). For a box with an `obb`, that returns the flat `maxY` (`controllers.js:415`). A ramp's 3 m box would be stood on at its top from 2.4 m up. `carRoof` (`controllers.js:4475`) takes the highest of five wheel points, so a car's nose on a 37° slope would lift it 1 m.
- **The game already has driven ramps.** `rampTop(x, z, y, wide)` (`controllers.js:2416-2432`) gathers dirt piles, trailer ramps, airstairs, docks, the skate park and footbridges. `getGroundHeight` takes the highest of it and the terrain for every mode (`controllers.js:2453`). So anything in `rampTop` is walked on (`updatePerson`, `controllers.js:4056`), under the rig's feet (`personFloor`, `controllers.js:4501`), and driven and ridden on.
- **Cars get the slope for free from it.** A car's pitch follows `getGroundHeight` front and back when `rampTop` is finite there (`controllers.js:3437-3444`). `carVertical` climbs the full slope over a `rampTop` and flies off its top (`steep = 1.0`, `controllers.js:4677`). Bikes do the same (`controllers.js:4797`). Chasing police cruisers read the same ground (`main.js:1042`, `traffic.js:3618-3623`). Lane traffic doesn't.
- **A height gate is the norm.** A footbridge over someone's head isn't their ground (`foot > y + 1`, `controllers.js:2424`). `rampTop(x, z)` is also called with no `y` (`controllers.js:3437`, `4677`), so `y` must default to `Infinity`.
- **Sidewalks lift the walker.** On foot, `getGroundHeight` adds 0.22 m to the whole `ground` on a sidewalk (`controllers.js:2479`, `city-config.js:139`), `rampTop` included. A plot's `y0` already has that lift in it (`build-grid.js:73`), so a ramp's height would get it twice.
- **Walking down hops.** On the ground, the body eases toward the ground at `1 - e^(-18 dt)` a frame (`controllers.js:4100`), and it's airborne when it's more than 0.3 m above the ground (`controllers.js:4086`). Running down a 37° slope drops the ground 6.15 m/s, so the lag settles at 0.34 m and the player keeps leaving the ground.
- **Walls are pushed out sideways.** `buildingContact` (`controllers.js:435`) pushes the body out of the collider's `obb` along the shortest way. The collider's whole footprint as an `obb` would throw a player standing under a ramp out to its side. `stepOn` (`controllers.js:2748`) is asked with the body's position, height and mode just before `buildingContact` for that collider.
- **Shots and the build aim use boxes.** Step 7's slab test in `traceRay` (`paintball.js:85-118`) and the build aim's own loop (`build-place.js:68-74`) both test a piece's axis-aligned `box`. For a ramp that's the air over its low end.
- **Drawing and the ghost are axis-aligned.** `add()` composes each instance with no rotation (`build-grid.js:109-112`). The ghost sets only `position` and `scale` (`build-place.js:125-127`). Its `ghosts` and the grid's meshes are made per row of `PIECES` (`build-place.js:43`, `build-grid.js:48`), so a new row gets both.
- **Placement would refuse a floor beside a ramp.** `blockedBy`'s "wholly underground" test (`build-place.js:86-88`) reads `getGroundHeight`. Once ramps are ground there, a level-0 floor in a ramp's cell is under the ramp at every sampled point.
- **Split screen** copies the ramp sources to the second player's manager by name (`main.js:3439-3446`).

## Work
1. **`Web/js/build-grid.js`** (shared: one `PIECES` row, one branch in `pieceBox`, `slotFor` and `make`):
   - `PIECES` gets `{ id: 'ramp', name: 'Ramp', cost: 10 }` after Floor. Step 9 adds its Roof row after it.
   - **Slot.** `r`, one per cell per level, whatever its direction: key `` `${plot}:r:${ix}:${iy}:${iz}` ``. The piece also keeps `dir`: 0 rises toward +x, 1 toward +z, 2 toward -x, 3 toward -z (step 6's edge order).
   - **`slotFor('ramp', ...)`:** the cell holding the aim point, at the wall's level rule (`floor((p.y - y0 + 0.3) / LEVEL)`, clamped the same way). The base `dir` is away from the player: the larger axis of the cell's centre minus the player's position, or the look direction if the player stands in the cell. `rot` adds quarter turns.
   - **`pieceBox('ramp')`:** the cell's footprint exactly, from `base - 0.25` (the slab's underside at its low edge) to `base + LEVEL`.
   - **The surface.** `u` is the distance into the cell from its low edge, along `dir`. The top is `h(u) = base + LEVEL * clamp(u / CELL, 0, 1)`. The underside is `h(u) - 0.25` (0.2 m thick, measured square to the slope).
   - **`rampBand(piece, y, top)`:** the run `[u0, u1]` where the slab cuts a body from `y + STEP_UP` to `y + top`. `u0` is where `h = y + 0.6`, and `u1` is where the underside is at `y + top`. Both are clamped to the cell, and it returns `null` when that's empty.
   - **`colliderOf` for a ramp** (step 7's function, one branch): the box, `build: piece`, `ramp: piece`, an `obb` (its band, set by `stepOn`), and two functions.
     - `stepOn(x, z, y, mode)`: true (not a wall) when `h` at (x, z), clamped into the cell, is at most `y + STEP_UP`: they're on it or stepping onto it. Otherwise it sets `obb` to the band for that body (`top` 1.8 m for a car, else 1.9 m) and returns false. With no band it returns true. So the body is pushed out of the strip of slab that cuts it, and not out of the whole cell.
     - `ray(o, d)`: the exact entry of a ray into the tilted slab, `{ t, nx, ny, nz }` or `null`, from a slab test in the ramp's own frame.
   - **`rampTop(x, z, y = Infinity, wide)`:** the highest ramp top at (x, z) that's at most `y + STEP_UP`, else `-Infinity`. It returns at once when there are no ramps. Ramps are kept in a `Map` by cell under a numeric key (`(ix + 32768) * 65536 + iz + 32768`), with each cell's ramps in a small array. On foot (`wide === 0`) on a sidewalk it takes off the 0.22 m `getGroundHeight` will add back. While `rampsOff` is set it returns `-Infinity`.
   - **`pieceMatrix(piece, m)`** (new, exported): the instance matrix. Walls and floors are their box as now. A ramp is the unit box scaled 5 m along the slope, 0.2 m thick and 4 m across, tilted `atan2(3, 4)` about the axis across the rise. Its top face runs from the low edge at `base` to the high edge at `base + 3`. `add()` uses it in place of `build-grid.js:110-112`. Step 9 adds its pitched roof here as one more branch.
   - `add()` also puts a ramp in the cell map.
2. **`Web/js/build-place.js`** (shared, small):
   - The ghost uses `pieceMatrix`. It sets `matrixAutoUpdate = false` once, and each frame calls `pieceMatrix(piece, g.matrix)` and `g.updateMatrixWorld()`, in place of `build-place.js:125-127`.
   - `target()`: in its slab loop, a piece with `collider.ray` uses that in place of `rayBox`.
   - `blockedBy` for a ramp tests three boxes, one for each third of the run, from that third's low underside to its high top. Its own player test is skipped for a ramp. In its place, the ramp is refused if the 0.96 m player square overlaps `rampBand(piece, feet, 1.8)` and the ramp's top at the player's centre is more than 0.6 m over their feet. A ramp placed under the player's feet is allowed, and they stand on it the next frame. Step 7's car test uses the ramp's box.
   - The underground test sets `this.grid.rampsOff = true` around its ground reads.
   - **Stacking rule.** A ramp is `blocked` if the floor slot `f` of the cell one level up is taken. A floor is `blocked` if the cell one level down has a ramp.
3. **`Web/js/controllers.js`** (shared, six small edits):
   - `rampTop` (`2425-2429`): one more entry in its `Math.max`, `this.buildRamps?.rampTop(x, z, y, wide) ?? -Infinity`.
   - `personRoof` (`4492`), `carRoof` (`4473`) and `solidAt` (`4544`): skip `k.ramp`. Step 7's `k.build` exemptions don't take in ramps. Their ground comes through `rampTop`, and the camera isn't pulled in by them.
   - `updatePerson`: `glued = p.grounded && this.buildRamps?.rampTop(x, z, p.position.y) >= groundY - 1e-3`. While glued, the airborne test (`4086`) uses 0.6 m in place of 0.3 m, and the grounded branch (`4100`) sets `p.position.y = groundY` with no easing. Walking off a ramp's side or top still drops them more than 0.6 m, so they fall.
4. **`Web/js/paintball.js`** (step 7's block, one branch): in the `c.build` loop (`paintball.js:87-103`), a collider with `c.ray` uses it for its entry and keeps its normal. The hit's `kind` is `'roof'` when `ny > 0.5`, else `'wall'`.
5. **`Web/js/build-mode.js`** (shared, one line): in the constructor, after the grid is made, `cm.buildRamps = this.grid`.
6. **`Web/js/main.js`** (shared, one entry): `buildRamps: cm.buildRamps` in the split-screen `share` list (`main.js:3440`). No hint changes: `Z` already reads "Piece".

## Decisions to confirm
- **One cell, one level, 36.9°.** Recommended: it fits the grid with no new slot shape, matches Fortnite's ramp, and the player walks up it at full speed (0.31 m a frame at most, under the 0.6 m step). Alternative: two cells for one level (18.4°). That's gentler for cars, but it needs a two-cell slot and breaks one piece per cell.
- **The slope is ground (`rampTop`), not a roof (`roofHeightAt`).** Recommended: walking, the rig's feet, landing a jump, cars, bikes and their pitch all follow it with no new code in those paths. Alternative: a `topAt` hook in `roofHeightAt`. That's one line, but it only serves people on foot, and `carRoof` would still need its own slope rule.
- **A solid band, not a solid box.** Recommended: `stepOn` gives `buildingContact` only the strip of slab that cuts the body, so the player walks under the high end, is stopped by the underside lower down, and steps onto a low side. Alternative: no underside. Under a ramp, the head goes through the slab and the player pops up onto it 0.35 m from the low edge. It's simpler, but it looks broken.
- **Cars drive up ramps and fly off the top.** Recommended: it's free through `rampTop`, and the town already launches cars off dirt piles and trailer ramps. At 30 mph a car leaves the top at about 10 m/s upward. Alternative: ramps are walls to cars, by not passing `wide > 0` calls on. That's safer, but it's odd next to the dirt piles.
- **Slot `r`, one ramp per cell per level.** Recommended: no two ramps cross in a cell, and a ramp shares its cell with its walls and the floor at its own level. Alternative: a slot per direction (`r0` to `r3`), which allows crossed ramps that look wrong.
- **No floor over a ramp.** Recommended: refuse a floor directly over a ramp's cell (the stacking rule), since there are no head bumps (step 7) and the player would rise through it near the top. Alternative: allow it, as Fortnite does, and live with the pop-through until step 9 adds ceilings.
- **Facing.** Recommended: it rises away from the player (along the look in their own cell), and a right-click turns it. That's Fortnite's rule and step 6's wall rule. Alternative: always along the look direction, with no turning.
- **Glued to the slope going down.** Recommended: snap to the surface while on a ramp, so running down doesn't hop. Alternative: keep the easing, and running down is a string of 0.04 m hops with the jump pose flickering.
- **The camera ignores ramps.** Recommended for now. Alternative: count the slab in `solidAt` through `c.ray`. It's more code in a per-frame path.
- **Chasing cruisers ride ramps** (they share the ground query). Recommended, as they do dirt piles. Lane traffic drives through them, as it does walls (step 7). Alternative: hide build ramps from `setGroundQuery`.

## Acceptance criteria
Test on desktop Chrome, on foot, in the third-person camera, with 200 wood (`build.inventory.wood = 200; build.draw()`) unless it says otherwise.

**Placing**
- **AC1.** `Z` goes Wall, Floor, Ramp, Wall, and Shift+Z goes back. The HUD reads `Ramp`, `Wood`, `10`. A click places a ramp where the ghost was, takes 10 wood, and logs one `[build] place ramp wood <plot>:r:<ix>:<iy>:<iz>` line.
- **AC2.** Standing outside a cell on each of its four sides in turn, the ghost rises away from the player each time. Standing in the cell, it rises along the look. Each right-click turns it a quarter turn, and four turns bring it back.
- **AC3.** The ghost and the placed ramp match within 1 cm. The top runs from the cell's low edge at `y0 + 3 * iy` to its high edge 3 m higher, it's 4 m across, and its slope is 36.9° ± 0.5°.
- **AC4.** A second ramp in the same cell and level, in any direction, is refused (`taken`). A ramp can share its cell with the floor at its own level and with walls on all four edges. A ramp under a level-1 floor in the same cell is refused (`Blocked`), and so is a floor over a ramp.
- **AC5.** A ramp is refused where its slab would cut into a building, a tree, a pole or a parked car. One whose space under the high end holds a hydrant is allowed. A ramp aimed at the player's feet is placed and they stand on it the next frame. One whose slab would cut their body is refused.

**Walking**
- **AC6.** Walking and running up a level-0 ramp from its low edge, the feet stay within 3 cm of the slope the whole way (logged `p.position.y` against the ramp's height there). The player never stops, hops or shows the jump pose. They reach `y0 + 3` at the top.
- **AC7.** Running down the same ramp, the player never leaves the ground (`p.grounded` true every frame) and the feet stay within 3 cm of the slope.
- **AC8. Level 1 by ramp.** A ramp in the cell next to a level-1 floor, rising toward it, is walked up and straight onto the floor with no step or stop. The player walks the floor, comes back down the ramp, and ends on the ground. Two ramps in a row reach level 2 the same way.
- **AC9.** Walking off a ramp's side halfway up, or off its top with nothing beyond, the player falls and lands on their feet with no knock-down.
- **AC10.** A jump from the middle of a ramp lands back on the slope. A jump while running up it lands on the slope at once (Risk 8). No jump ever leaves the feet under the surface.
- **AC11.** A ramp's side is stepped onto where the slope is under 0.6 m. Further up it's a wall, and the player stays at least 0.47 m from the strip that blocks them.
- **AC12.** Under a level-0 ramp, the player walks in under its high end until the underside is at their head. Then they're stopped, and never pushed out sideways or lifted onto it. Under a level-1 ramp they walk anywhere.

**Cars**
- **AC13.** A car driven at the low edge at 25 mph or more climbs the ramp pitched with it, flies off the top, and lands on its wheels. A car at a crawl may stall and roll back. It never sinks in or goes through.
- **AC14.** A car driven into a ramp's side or underside where the slab is in the way bounces off it with a crash sound and no debris. A car under a level-1 ramp drives on through.

**Shots and tools**
- **AC15.** 20 Marker shots at a ramp's top from 3 m to 40 m all splat on the slope, lying flat on it within 5°. Shots from under the high end splat on the underside. No paint floats in the air over the low end.
- **AC16.** The build aim lands on a ramp's surface. A tree behind a ramp, with the ramp between, can't be chopped.

**Data and persistence**
- **AC17.** Each ramp in `build.grid.pieces` has `dir`, and a `collider` with `build` and `ramp` set to the piece. `build.grid.rampTop` at its middle gives `y0 + 3 * iy + 1.5` within 1 cm. A ramp on a sidewalk gives the same walking height as one on the road.
- **AC18.** Ramps still work after leaving Build Mode, after a teleport away and back, after getting in and out of a car, and for the second player in split screen.

**Nothing else changes**
- **AC19.** Step 7's checks still hold: walls stop the player and cars, floors are stood on, splats land on walls and floors, and the camera comes in inside a room. Step 6's still hold except that `Z` now has three pieces, and placed pieces now use 6 draws in all.
- **AC20.** The dirt piles, trailer ramps, skate park, footbridges, bleachers, parking decks and building roofs behave as before, on foot and in a car.
- **AC21.** With 100 ramps in one 48 m cell, walking costs under 0.3 ms more a frame than with none. Paint rays and placing stay under 2 ms. No new console errors. `Assets/Tools/check-js.sh` reports no `FAILED` lines.

## Risks
1. **Merge conflicts with steps 7 and 9.** Step 7 is being built now, and step 9 may be built alongside this one. This step's shared edits are one `PIECES` row and one branch each in `pieceBox`, `slotFor`, `make` and `colliderOf`; the new `pieceMatrix` (step 9 adds a branch to it); the ghost's three lines and one line in `target()` in `build-place.js`; one line in `build-mode.js`; one entry in `main.js:3440`; one branch in step 7's block in `paintball.js`; and in `controllers.js`, one `rampTop` entry, three `k.ramp` skips and two conditions in `updatePerson`. Step 9 must not take the `r` slot or `ramp` and `ray` on colliders for another meaning. Whichever of 8 and 9 lands second adds its branch to `pieceMatrix`.
2. **`stepOn` changes the collider.** It sets the ramp's `obb` to the band for the body it was asked about. Only `resolveHorizontalCollision` may read that `obb`. `personRoof`, `carRoof`, `solidAt`, `traceRay` and `blockedBy` all skip ramps or use `c.ray`. A new reader of `obb` on a build collider would see a stale band.
3. **`getGroundHeight` is used for many things.** Paint's march, `castWorldRay` and new plots all read it with the player's height. A ray that goes in under a ramp's side, from a player above it, can stop at the edge of the ramp's footprint instead of passing under it. That's rare and accepted.
4. **Cost.** `rampTop` runs in every `getGroundHeight` call, many times a frame. It must stay a count check and one `Map` lookup. Measure AC21.
5. **Ramps on slopes.** A plot's `y0` is its highest corner, so on a hill the low edge can float up to 1.5 m over the ground. More than 0.6 m is a step that has to be jumped.
6. **The slab's ends** are square to the slope, so its bottom corner at the high end pokes 0.12 m past the cell, inside a level-1 floor there. Its bottom corner at the low end sits 0.16 m under the floor's top. Neither shows much.
7. **Cars at speed.** A car that's flown off a ramp can land on a roof or a wall top. That's the same as off a dirt pile.
8. **Jumping up a ramp** at a run barely leaves it (5.2 m/s up against a slope rising 6.15 m/s). That's right for the physics, but some players expect Fortnite's jump.

## Not in this step
Roofs and pitched pieces (step 9); head bumps under floors and ramps; the camera colliding with ramps; ramps two cells long; stairs as a separate look; damaging, editing or removing pieces (step 12); a support rule; lane traffic, pedestrians and animals going round or up ramps; the helicopter landing on ramps; saving builds across reloads.

## Implementation notes (found while building)
- **Slope machinery (for step 9).** `build-grid.js` exports `slopeTop(s, x, z)` and `raySlope(s, box, o, d, lo, hi)` with step 9's `s = { cx, cz, ux, uz, half, low, rise, gable }` plus an optional `thick` (a slab that far under the top, which a ramp has and a solid roof prism doesn't). `raySlope` cuts the ray with the box's six planes and the top plane (two for a gable) and the underside plane, and returns `{ t, nx, ny, nz }` or `null` (also `null` for a ray that starts inside). The result is one shared object, so read it at once. A ramp's `s` is on the piece (`piece.slope`, built in `make`), not the collider. `make` copies `dir` onto any piece whose slot gives one (`s.dir != null`). Also exported: `rampBand`, `pieceMatrix`, `RAMP_THICK`.
- **Collider hooks are `ray(o, d, lo, hi)` and `stepOn`.** `paintball.js` and `build-place.js target()` call `c.ray` generically (no `c.slope` test), so a roof only needs `c.ray = (o, d, lo, hi) => raySlope(slope, c, o, d, lo, hi)` and no further edit to either file. A roof must not set `c.ramp`.
- **How step 9 should hook roofs in.** Roofs are not ground, so they take step 9's `roofHeightAt` `c.topAt` line and the existing `personRoof` / `carRoof` path, which already accept `k.build` colliders. Ramps are skipped by `k.ramp` in `personRoof`, `carRoof` and `solidAt` and are ground through `rampTop`. The ramp collider deliberately has no `topAt`, and its `obb` is a band that `stepOn` rewrites for each body, so anything new that reads `k.build` colliders' `obb` or footprint (step 9's `personCeiling`, its `solidAt` floor/roof rule) must skip `k.ramp`. `solidAt` already ignores a ramp, because its `k.build` branch counts walls only. `pieceMatrix` is where a roof's branch goes (`piece.kind === 'roof'`, turn `dir * 90°` about y), and `blockedBy` / `stacked` in `build-place.js` take more cases.
- **`rampSurface(x, z, y)`** (new): `rampTop` without the sidewalk's 0.22 m. `updatePerson`'s `glued` compares it with `groundY` (which has the lift added back), since `rampTop - 0.22 >= groundY` would never hold on a sidewalk. `rampTop` only takes the lift off when `y` is finite, so the car-pitch calls with no `y` are unchanged.
- **`glued`** also requires `!p.jumping`. The 0.6 m airborne margin and the snap apply only while glued.
- **`blockedBy(box, player, piece)`** gained the piece; the world-collider test is split out as `inWorld(box, cx, cz)` (it's run once for a wall or floor, and once per third for a ramp), and the sampling arrays are module scratch. The stacking rule is a separate `stacked(piece)` called from `update`. The wholly-underground test reads the ground with `grid.rampsOff = true` around it. The player test for a ramp builds its band's footprint from `rampBand(piece, feet, 1.8)`.
- **`stepOn` for a helicopter** uses a 3.2 m body (same as `bodyFor`), the car 1.8 m, anything else 1.9 m.
- **Ghost:** `matrixAutoUpdate = false`, and `updateMatrixWorld(true)` (forced, since the world matrix flag is only set by `updateMatrix`).
- No spec deviations otherwise. Checked in node (not the browser): `pieceMatrix` puts each of the four directions' top edge from `base` at the low edge to `base + 3` at the high edge, `raySlope` hits the top, the underside and the slope over the low end (not the box), and `rampTop` gates by the feet's height.
