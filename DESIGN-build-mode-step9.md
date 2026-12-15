# Step 9: Roofs

Companion to `DESIGN-build-mode.md` and the step 1 to 8 specs. After this step, `Z` also offers a Roof: a gable roof that covers one 4 m cell and sits on top of a level's walls. You can walk up its slopes and stand on its ridge, paint it, and it is a ceiling to the room under it. Floors and roofs above the player now stop a jump at the head, and the follow camera no longer goes up through them. A flat roof is just a floor, so there is no separate flat piece. This step builds on the collider rules of `DESIGN-build-mode-step7.md` (approved) and shares one slope function with step 8 (ramps), which is specced and may be built at the same time.

## Findings from the code
- **The pieces table.** `PIECES` (`build-grid.js:20`) has Wall and Floor. `Z` steps through it by index (`build-mode.js:81`), so a new row is a new stop in the cycle with no key change. The HUD and the `Z` hint (`main.js` `controlHints.build`) already show whatever row is current.
- **One shape for every piece.** Every mesh is made with the one unit `BoxGeometry` (`build-grid.js:57`, `61`), and `add` writes each instance with `_q.identity()` and the box's size as scale (`build-grid.js:123`). The ghost does the same (`build-place.js:60`, `145`). A sloped piece needs its own geometry and a turn, which is the same change step 8 needs for a ramp.
- **Slots.** `slotFor` (`build-grid.js:90`) gives a floor `f` at `round((y - y0) / LEVEL)` and walls `wx` and `wz`. `make` (`build-grid.js:110`) builds the key from `slot`, `ix`, `iy`, `iz` only, so a turn that isn't part of the key must be copied onto the record separately.
- **Heights.** A level-L floor spans `base - 0.2` to `base`, where `base = y0 + 3L` (`pieceBox`, `build-grid.js:35`). The level below's walls end at `base`. So a roof whose bottom is at `base` sits on those walls and on top of a level-L floor, touching neither.
- **Slopes in the collider code.** `roofHeightAt` (`controllers.js:392`) already has gable, hip and shed formulas for houses (`c.roofs`), but they are padded by 0.3 m and 0.45 m, which step 7 avoided by using an exact `obb`. Its `obb` branch (`controllers.js:418-421`) returns `c.maxY` inside the footprint. One `c.topAt` hook there is enough to make any built slope exact for `personRoof`, `carRoof`, `solidAt` and paint.
- **Standing on a slope** already works once `roofHeightAt` gives the slope: `personRoof` takes any `k.build` box whose top at the feet is no more than 0.6 m up (step 7), and `resolveHorizontalCollision` skips what the player stands on. A 37° slope rises 0.31 m in a 0.41 m frame (`main.js:3508` clamps `dt`), under the 0.6 m step.
- **No ceiling today.** In `updatePerson`, a jump adds `verticalVel` to `y` (`controllers.js:4091-4097`) and only checks the ground. Nothing stops the head. Step 7's risk 5 measured a 3 cm poke into a level-1 floor (1.9 m body plus a 0.93 m peak, against 2.8 m). A faster rise, for example from a ramp's edge or a console push, would go right through a floor and `personRoof` would then land the player on top of it.
- **The camera.** `pullClear` (`cameras.js:567-579`) samples `solidAt` from the head (`y + 1.2`) to the camera (4.8 m back, 2.4 m up, `controllers.js:315`). After step 7, `solidAt` counts built walls and skips floors (`controllers.js` `solidAt`, the `k.build` line). Under a level-1 floor the camera sits 0.4 m below it at the default pitch, and goes through it as soon as the view is tilted up.
- **Paint.** Step 7's block in `traceRay` (`paintball.js:85-117`) finds the nearest built box with a slab test and uses its face. For a roof that is the bounding box, so a shot over the eave would paint the air above it.

## Work
1. **`Web/js/build-grid.js`**:
   - `export const RISE = 1.5`. A roof's slopes rise 1.5 m over 2 m, the same 37° as step 8's ramp (3 m over 4 m).
   - **The shared slope.** `export function slopeTop(s, x, z)`, with `s = { cx, cz, ux, uz, half, low, rise, gable }`: `t = clamp(((x - cx) * ux + (z - cz) * uz) / half, -1, 1)`, and the height is `low + rise * (gable ? 1 - |t| : (t + 1) / 2)`. Step 8's ramp is the `gable: false` case. `export function raySlope(s, box, o, d, lo, hi)` returns `{ t, nx, ny, nz }` for the first point where the ray meets the piece's top (one plane per side) or a box face below it, or `null`. Whichever of steps 8 and 9 lands first writes both, and the other only adds its case.
   - **The row.** Append `{ id: 'roof', name: 'Roof', cost: 10, shape: roofGeometry }` to `PIECES`, after step 8's ramp, so the cycle is Wall, Floor, Ramp, Roof. `roofGeometry()` makes (once) a closed prism: a 0.2 m eave band, then two slopes up to a ridge 1.7 m above the bottom, 4 m long, with the two gable ends closed. It is centred on its box.
   - `pieceBox`: a roof is `{ minX: ix * CELL, maxX: (ix + 1) * CELL, minY: base, maxY: base + THICK + RISE, minZ: iz * CELL, maxZ: (iz + 1) * CELL }`.
   - `slotFor`: a roof takes slot `o` (step 8's ramp uses `r`), at `iy = clamp(round((point.y - y0) / LEVEL))` like a floor, and `dir = (facing + rot) % 2`, where `facing` is 1 if the look is mostly along x and 0 if mostly along z. `dir 0` runs the ridge along x. So by default the slope near the player faces them, and a right-click turns the ridge a quarter turn.
   - `make` copies `s.dir` onto the record (one field, shared with step 8).
   - `colliderOf`: a roof also gets `slope: { cx, cz, ux, uz, half: 2, low: base + THICK, rise: RISE, gable: true }` (`ux, uz` across the ridge), `topAt: (x, z) => slopeTop(c.slope, x, z)`, and `stepOn: (x, z, y, mode) => (mode === 'person' || mode === 'car') && c.topAt(x, z) <= y + STEP_UP`. The point is clamped into the footprint, so from an eave you step on, and at a gable end near the ridge it's a wall.
   - Constructor and `add`: a mesh uses `p.shape?.() ?? this.geometry`. A shaped piece's instance uses scale 1 and a turn of `dir * 90°` about y instead of the box scale. `dispose` disposes the roof geometry once.
2. **`Web/js/build-place.js`** (shared, two spots):
   - The ghosts (`build-place.js:60`): `PIECES.map((def) => new THREE.Mesh(def.shape?.() ?? this.geometry, ...))`.
   - `update` (`build-place.js:143-146`): for a shaped piece, set scale 1 and `rotation.y = dir * π/2`. Otherwise do what it does now. The validity tests use the roof's box, unchanged.
3. **`Web/js/controllers.js`** (shared, three spots):
   - `roofHeightAt`, `obb` branch: inside the footprint return `c.topAt ? c.topAt(x, z) : c.maxY`. Step 8 needs the same line, so it's added once.
   - `personCeiling(x, z, y)` (new, next to `personRoof`): the lowest `minY` of the `k.build` colliders in `nearColliders(x, z, 1)` whose exact footprint holds `(x, z)` and whose `minY >= y + 1.85` (above the head at the jump's start). Otherwise `Infinity`.
   - `updatePerson`, airborne branch (after `p.position.y += p.verticalVel * dt`, `controllers.js:4092`): with `ceil = this.personCeiling(x, z, prevY)`, if `p.position.y + 1.9 > ceil`, set `p.position.y = Math.max(groundY, ceil - 1.9)` and `p.verticalVel = Math.min(0, p.verticalVel)`. The 1.9 m is the body top that `buildingContact` uses on foot.
   - `solidAt`, the `k.build` line: a floor or a roof now counts too, inside its footprint padded by 0.3 m and from `minY - 0.3` to `roofHeightAt(k, x, z) + 0.3` (the top at that point, plus 0.3). That's thick enough that the samples can't step over it.
4. **`Web/js/paintball.js`** (shared, a few lines in step 7's block): in the built-piece loop, a collider with `c.slope` takes its entry from `raySlope` instead of the box slab. On a hit, the normal is the plane's, and the kind is `'roof'` when `ny > 0.5`, else `'wall'`.
5. **`Web/js/build-mode.js`**, **`main.js`**, **`index.html`**, **`style.css`**: no change. `Z`, the right-click, the material keys and the HUD already work for any row.

## Decisions to confirm
- **One gable roof piece, with the floor as the flat roof.** Recommended: it's one new mesh shape and one slope case, and a floor already is a flat roof you can stand on. Alternatives: a single-slope roof, which is step 8's ramp at half the rise and adds almost nothing new, or a four-way pyramid, which needs a second slope formula.
- **A 37° pitch (1.5 m over 2 m).** Recommended: it matches the ramp, so walking up both feels the same, and it stays under the 0.6 m step at a run. Alternative: a lower 0.75 m rise (21°), which looks flatter but is easier to land on from a jump.
- **A solid prism with closed gable ends.** Recommended: it matches the collider, which is solid from the bottom to the slope, so what you see is what you hit, and the underside is flat for the ceiling rule. Alternative: two thin slabs with open ends and an attic inside, which needs an underside function and has 1.5 m of useless headroom.
- **Its own slot `o`, which can share a cell with a floor.** Recommended: the roof's bottom is the floor's top, so the two touch and never overlap. A floor under a roof is a ceiling for the room, like in Fortnite. Alternative: the roof takes slot `f`, so a cell has a floor or a roof but not both.
- **Walls on the same level as a roof are allowed** and poke through it, as in Fortnite. Recommended, since refusing them needs a cross-slot rule. Alternative: refuse a wall at level L on a cell that has a roof at level L, and the reverse.
- **Ceilings for built pieces only.** Recommended: `personCeiling` reads only `k.build` boxes, so no building, bridge or parking deck changes. Alternative: every collider with a `minY` above the head, which would touch many existing places.
- **The camera stops at floors and roofs**, both above the player and under their feet, padded by 0.3 m. Recommended: it never shows the inside of a piece or the room from above. Alternative: only pieces above the head (`solidAt` would need the head height passed in).
- **The slope function lives in `build-grid.js` and reaches `controllers.js` through `c.topAt`**, not an import. Recommended: one line in a shared file, and steps 8 and 9 both use it. Alternative: `controllers.js` imports `slopeTop` and reads `c.slope` directly.

## Acceptance criteria
Test on desktop Chrome, on foot, in the third-person camera, with 300 wood (`build.inventory.wood = 300; build.draw()`) unless it says otherwise. To reach level 1 without a ramp, use step 7's console line (`const p = build.cm.entities.person; p.position.y = <floor maxY> + 0.5`).

**Placing**
- **AC1.** `Z` goes Wall, Floor, Ramp, Roof, Wall (without step 8: Wall, Floor, Roof), and Shift+Z goes back. The HUD shows `Roof`, the material and 10.
- **AC2.** The roof ghost is the gable shape, blue or red like the others, and covers exactly one cell: its box edges are on multiples of 4 m and it is 4 by 4 m by 1.7 m tall.
- **AC3.** Aiming at the top of four level-0 walls, the ghost's bottom is within 1 cm of the walls' top (`y0 + 3`). A click places it there, takes 10 wood and logs one `[build] place roof` line.
- **AC4.** By default the slope nearest the player faces them. Each right-click turns the ridge a quarter turn, and a placed roof keeps the turn its ghost had.
- **AC5.** A floor and a roof can both be placed on the same cell and level. They don't overlap (the roof's `minY` equals the floor's `maxY`). A second roof on that cell and level is refused (`taken`) whichever way it's turned.
- **AC6.** A roof follows step 6's and 7's rules: it's red when it would cut into a building, a tree or the player, or when wood is under 10.

**Standing on it**
- **AC7.** From a level-1 floor beside a level-1 roof's eave, the player walks onto the roof without a jump, up to the ridge and down the other side. On the slopes, their feet are within 3 cm of `slopeTop` at their position.
- **AC8.** At a gable end, the player steps on near the eave and is stopped by the end near the ridge.
- **AC9.** Running down a slope and off the eave, the player falls and lands on their feet. They never stand on air past the roof's edges (5 cm, like step 7's AC5).
- **AC10.** A level-0 roof on flat ground can be walked over from any eave side.

**Ceilings**
- **AC11.** Jumping on a level-0 floor under a level-1 floor or roof, the head stops at the underside: the peak `p.position.y + 1.9` is within 1 cm of the piece's `minY`, and the jump falls back at once.
- **AC12.** Under a level-1 floor, `p.jumping = true; p.verticalVel = 12` in the console stops at the underside and falls back. The player never ends up on top of the floor. With no piece above, the same push rises freely.
- **AC13.** Standing beside a floor 0.6 to 1.4 m above the feet, a jump still lands on it (step 7's AC6). The ceiling never blocks a ledge.

**Camera**
- **AC14.** In a room with a level-1 floor or a roof over it, tilting the view all the way up never shows the camera above the ceiling. It stays under the underside within 0.2 s, and the player stays in view.
- **AC15.** Standing on a roof or a floor, tilting the view all the way down never puts the camera under the piece. Out in the open, the camera eases back to its normal distance as before.

**Paint**
- **AC16.** 20 Marker shots at each slope from 3 m to 40 m all splat on the slope, lying flat on it within 5°. Shots at the gable ends and under the eaves splat on those faces. A shot that passes over the ridge or past the eave paints what is behind the roof, not the air.

**Rendering and data**
- **AC17.** Roofs add 2 draws in all (wood and metal), however many there are. Each roof in `build.grid.pieces` has `dir` and a `collider` with `slope` and `topAt`. `cm.colliders.length` grows by one for each roof.

**Nothing else changes**
- **AC18.** Steps 6 and 7 still hold for walls and floors, and step 8's ramps still hold if it has landed. Steps 1 to 5 and 10 still hold.
- **AC19.** House roofs, parking decks, bleachers and parachute landings behave as before. Jumps away from built pieces reach the same 0.93 m peak.
- **AC20.** With 100 roofs and 100 floors in one 48 m cell, walking, jumping and the camera cost under 0.5 ms more a frame than with none. A placement costs under 2 ms. No new console errors. `Assets/Tools/check-js.sh` reports no `FAILED` lines.

## Risks
1. **Merge conflicts with step 8.** Both add a row to `PIECES`, a branch in `pieceBox`, `slotFor` and `colliderOf`, the `dir` field in `make`, the shaped-mesh path in the grid and the ghost, and the `c.topAt` line in `roofHeightAt`. The shared parts (`slopeTop`, `raySlope`, `shape`, `dir`, `topAt`) are named the same in both specs so that the second to land only adds its own case. Step 9 adds nothing to `main.js`, `build-mode.js`, `index.html` or `style.css`.
2. **The camera rule on slope plots.** A level-0 floor up to 1.5 m above the low ground can catch the camera's line from a player standing beside it and pull the camera in. Tune the 0.3 m pad by eye, or limit it to pieces above the head (the alternative above).
3. **Walking down a slope** at a run leaves the ground for a frame or two (more than 0.3 m a frame), so the feet may skip. Step 8 has the same issue, and any fix (snapping down within the step) should be shared.
4. **Centre-point ceilings.** The ceiling is found under the body's centre, so jumping half under a floor's edge lets the head's edge cross it by up to the 0.48 m radius. That matches `personRoof`, which also uses the centre.
5. **Walls through roofs** look odd from inside the roof's prism and from above. That's accepted, as in Fortnite.
6. **Cars on roofs.** `carRoof` will let a car that lands on a roof drive on it. That's rare and isn't tested.

## Not in this step
Flat, single-slope, pyramid or corner roof pieces; roofs that span more than one cell; overhanging eaves; an attic you can stand in; refusing walls under a roof; ceilings for cars, bikes and the helicopter; ceilings from buildings or other world colliders; damaging, editing or removing roofs (step 12); a support rule; saving builds across reloads.

## Implementation notes (found while building)
- **Built on step 8's machinery, not the spec's text.** `slopeTop` / `raySlope` (`gable: true`, no `thick`) are step 8's. A roof is not ground and not `c.ramp`: `colliderOf` gives it `slope` (the piece's, built in `make`: `ux, uz` across the ridge, `low = base + 0.2`), `topAt`, `stepOn` and `ray = raySlope(...)`. `roofHeightAt`'s obb branch returns `c.topAt ? c.topAt(x, z) : c.maxY`, so `personRoof`, `carRoof`, the helicopter's floor and `solidAt` take it with no other change. `paintball.js` and `build-place.js target()` needed no edit (they call `c.ray`); `build-mode.js`, `main.js`, `index.html` and `style.css` are untouched.
- **`stepOn` also has floor's head-room clause** (`mode === 'person' && c.minY >= y + 1.6`). The spec's roof `stepOn` lacked it, so a level-1 roof would have been a wall to a walker under it on level 0.
- **`dir` is 0 or 1 only** (ridge along x or z), `rot % 2`. The default facing uses the player's offset from the cell (the look when they stand in it), as the ramp and walls do, not the look alone, so the slope nearest the player faces them from any side.
- **`pieceMatrix`** has the roof's branch (box middle, `dir * 90°` about y, scale 1). The mesh is `roofGeometry()` (exported, cached; a closed prism, 48 vertices, non-indexed with normals, no UVs). The grid disposes it once; the ghost doesn't.
- **Ceilings.** `personCeiling(x, z, y)` skips `k.ramp` (its `obb` is a band) and non-built colliders. `updatePerson` only calls it while rising and when `buildRamps.pieces.size` is nonzero, so play with nothing built does no new work. `y` is the height before this frame's rise.
- **`solidAt`** for a floor or a roof: padded 0.3 m in plan, from `minY - 0.3` to the top at the nearest point of the footprint (`topAt`, else `maxY`) plus 0.3. Ramps are skipped first.
- **Stacking.** `stacked(piece)` now refuses: a ramp with a floor or roof one level up in its cell, or a roof at its own level; a floor or a roof over a ramp one level down; a roof on a ramp at its own level (their volumes overlap); a roof under a floor or a roof one level up in its cell, and a floor or a roof over a roof one level down (review fix: the ridge is 1.1 m under the piece above, whose `stepOn` head-room clause then fails for a walker going up the slope, and the wall shoves them out from under it, off the roof).
- **Step 8's "no floor over a ramp" refusal stays.** The ceiling rule only stops a jump's head; it doesn't push a walker down. A floor over a ramp's high end is a wall (`stepOn`'s head-room clause fails once the head is within 1.6 m of it) to a player walking up under it, who would be stopped mid-ramp, standing on the ramp with no way on. Lifting it needs a rule for the underside of the floor and the slope together, which is not this step's.
- Checked in node only (not the browser): `roofGeometry` winding agrees with its normals (all 16 triangles), the box is -2..2 by -0.85..0.85, `topAt` gives 14.7 at the ridge and 13.275 at 0.1 m in from the eave edge, for a plot at `y0 = 10` and level 1, `pieceMatrix` puts the ridge end where the box says for both `dir`, `raySlope` hits the right slope with the right normal.
