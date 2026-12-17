# Step 6: Build placement

Companion to `DESIGN-build-mode.md` and the step 1 to 4b specs. After this step, in Build Mode with the Build tool, a see-through ghost of a wall or a floor sits on a world grid where the crosshair aims. `Z` changes the piece, a right-click turns it, and `[` `]` change its material. A click places the piece in wood or metal and takes its cost from the inventory. The ghost turns red when you can't afford the piece or something is in the way. Placed pieces are visual only. Walking into them comes in step 7, so this step also sets up the piece data that step 7 will turn into colliders.

## Findings from the code
- **Scale.** The rig is a 1.75 m person (`pedestrians.js:59`). Building storeys are 3.0 to 4.4 m (`floorHeight` in `buildings.js:192-297`). A 4 m cell and a 3 m wall are about Fortnite's proportions (5.12 m by 3.84 m pieces for a 1.9 m character): a wall is a little under twice the player's height, and a storey matches a house's.
- **Keys taken.** `controllers.js:628` `bindKeyboard` binds W A S D, the arrows, Space, `E` and `Q` (up and down), `C`, `X` (look back) and Shift. `main.js:3008` binds the digits, F V H N R B G L Y. `main.js:2766` binds `T` and Escape. `city-map.js:858` binds `M`. `build-mode.js:65` binds `[` and `]`. **Free:** I J K O P U Z, `,` `.` `/` `;` `'`. Nothing in `Web/` uses the right mouse button: `cameras.js:99` orbits on button 0 only, and no `contextmenu` handler is on the canvas (only `city-map.js:940`, on the full map's own canvas).
- **Click and hold.** `BuildMode.click()` (`build-mode.js:143`) returns unless the tool is Gun or Pickaxe, so the Build tool does nothing today. The `auto` getter (`build-mode.js:121`) is false for Build, so the hold-to-repeat in `update()` never fires for it. Placement can use `click()` and the same 5 px, 300 ms rule unchanged.
- **Aiming.** There's no mesh raycasting. `castWorldRay(cm, origin, dir, maxDist, minDist)` (`paintball.js:49`) finds the ground, a building, a tree or a pole by marching against `cm.getGroundHeight` and `cm.nearColliders`. `aimRay()` (`build-mode.js:215`) and the "behind" distance used by `fire()` and `chop()` give the ray from the player outward.
- **Blocking test.** `roofHeightAt` is exported from `controllers.js:5645`, and `traceRay` (`paintball.js:68-69`) already tests "is this point inside a collider" with `y >= c.minY && y <= roofHeightAt(c, x, z)`. A piece can be tested against the world the same way, at a few points in its box.
- **Colliders for step 7.** A collider is `{ minX, maxX, minZ, maxZ, minY, maxY, ... }`. `main.js:609` `addColliders(list)` adds boxes at runtime and `refreshCollider` puts them in each player's 48 m cells (`controllers.js:2494`). A piece that keeps its box in exactly that shape can be handed over as is.
- **Rendering.** `scene.matrixWorldAutoUpdate` is false (`main.js:1442`), so new meshes must call `updateMatrixWorld()` themselves (as `held-items.js:131` does). The town already uses `InstancedMesh` with `castShadow` for small repeated things (`bike-racks.js:70`).
- **Held items.** `HeldItems.update` (`held-items.js:88`) shows nothing for the Build tool and the arms blend off it. That stays as it is in this step.

## Work
1. **`Web/js/build-grid.js`** (new): the piece data and the drawn pieces.
   - `CELL = 4` m and `LEVEL = 3` m. `PIECES = [{ id: 'wall', name: 'Wall', cost: 10 }, { id: 'floor', name: 'Floor', cost: 10 }]`. Ramps (step 8) and roofs (step 9) are added as rows. `MATERIALS = [{ id: 'wood', name: 'Wood', color }, { id: 'metal', name: 'Metal', color, metalness }]`. The cost is in the piece's material.
   - **Plots.** A plot is `{ id, y0 }`: the height of its level 0. A new piece joins the plot of any piece within 24 m horizontally. If no piece is that close, it starts a new plot whose `y0` is the highest of `cm.getGroundHeight(x, z, 'person')` at the target cell's centre and four corners, plus 2 cm. x and z use one world grid for every plot (cells start at world 0). Only the vertical origin differs, so a build on a hill starts on the ground there.
   - **Slots and keys.** Each cell `(ix, iy, iz)` has slots: `f`, a floor at the cell's bottom; `wx`, a wall on its x-min edge (running along z); and `wz`, a wall on its z-min edge. A wall on a cell's x-max edge is stored as `wx` of cell `ix + 1`, so two cells can't put two walls on one edge. A piece's key is `` `${plot}:${slot}:${ix}:${iy}:${iz}` ``. Steps 8 and 9 add their own slots (a ramp with its direction, a roof).
   - **Piece record:** `{ key, plot, kind, mat, slot, ix, iy, iz, box: { minX, maxX, minY, maxY, minZ, maxZ }, mesh, index }`. A wall is 4 by 3 by 0.2 m, centred on its edge. A floor is 4 by 4 by 0.2 m with its top at the level's height. `box` is the piece's exact drawn box, in the collider shape, so step 7 can pass it to `addColliders` with a `build: piece` tag.
   - `class BuildGrid`: `pieces` (a `Map` by key), `plots`, `slotFor(kind, point, look, plot)`, `has(key)`, `add(piece)`, and an `onAdd` hook (one call per piece) for step 7.
   - **Drawing:** one `InstancedMesh` per kind and material (4 in this step), with a capacity of 500 each, `castShadow` and `receiveShadow` on. `add` writes the instance matrix, raises `count`, sets `instanceMatrix.needsUpdate`, and calls `computeBoundingSphere()` so the mesh isn't culled wrongly. Each mesh calls `updateMatrixWorld()` once when it's made. When a mesh is full, placing that kind and material is refused with a notice.
2. **`Web/js/build-place.js`** (new): the target and the ghost.
   - `target(ray, behind, player)`: cast `castWorldRay` up to 8 m past the player. On a hit within reach, the aim point is the hit, pulled 0.1 m back along the ray. Otherwise it's the point on the ray 8 m from the player. Placed pieces aren't in the world data yet, so a ray-box slab test against the pieces near the aim (copied into this file, not imported from `harvest.js`, which step 5 is changing) lets you aim at a placed wall or floor.
   - **Snapping.** A floor goes in the cell under the aim point, at the nearest level: `iy = round((p.y - y0) / LEVEL)`. A wall goes in the cell holding the aim point, at `iy = floor((p.y - y0) / LEVEL)`. Its edge is the one facing the player, or the edge ahead in the look direction if the player stands in that cell. Each right-click turns the wall a quarter turn to the next edge of the same cell. `iy` is clamped to the player's own level, from one below it to two above it.
   - **Valid** unless one of these is true (and then the ghost is red): the key is taken; a point of the piece's box, shrunk by 5 cm, is inside a collider (centre, corners and edge midpoints at two heights, with the `traceRay` inside test, skipping colliders with `maxY < -1e5`); the box overlaps the player's box (0.7 by 0.7 by 1.8 m); the whole piece is underground; or the inventory has less than the cost. `reason` is `'ok'`, `'taken'`, `'blocked'` or `'cost'`.
   - **Ghost:** one `Mesh` per kind, swapped when the piece changes, with a `MeshBasicNodeMaterial` (`transparent`, `opacity 0.35`, `depthWrite: false`), blue `#4DA3FF` when valid and red `#FF3B3B` when not. It calls `updateMatrixWorld()` each frame it moves. It's hidden unless Build Mode is on with the Build tool.
3. **`Web/js/build-mode.js`** (shared, kept small):
   - Constructor: create `this.grid = new BuildGrid(scene)` and `this.placer = new BuildPlacer(scene, cm, this.grid)`, and set `this.piece = 0`, `this.mat = 0`, `this.rot = 0`.
   - `update()`: one line after the hold-to-repeat block, `this.placer.update(this.active && this.toolId === 'build', this.aimRay(), ...)`.
   - `click()`: allow the Build tool, and send it to `this.place()`, which asks the placer, takes the cost from `this.inventory`, adds the piece, plays `this.cue('thud', point, 0.3)`, pops `-10` and logs `[build] place wall wood <key> (<n> pieces), <ms> ms`. If the target isn't valid, it pops `Need 10 wood` or `Blocked` and places nothing.
   - `onKey`: `KeyZ` cycles the piece (Shift+Z goes back), and with the Build tool `[` and `]` change the material. With the Gun or Pickaxe tool they still change the gun.
   - A capture-phase `contextmenu` listener on the canvas: while Build Mode is on, it calls `preventDefault()`, and with the Build tool it turns the piece. On a Mac, a Control-click also fires `contextmenu`, so `onDown` ignores a button-0 press with `ctrlKey` set, so the same click doesn't also place a piece.
   - `draw()`: fill the new piece line.
4. **`Web/index.html`** (shared): one line in `#build-hud` after the gun line (`index.html:272`): `<div class="build-piece"><kbd>Z</kbd><span data-piece-name>Wall</span><span data-piece-mat>Wood</span><span data-piece-cost>10</span></div>`.
5. **`Web/css/style.css`** (shared): a new `.build-piece` block after the build rules (about `style.css:1902`). It matches `.build-gun`, is dimmed when the tool isn't Build, and shows the cost in red with `.short`. The existing selectors aren't edited.
6. **`Web/js/main.js`** (shared): one change, adding `{ keys: ['KeyZ'], does: 'Piece' }` and `{ keys: ['Right click'], does: 'Turn' }` to `controlHints.build` (`main.js:1674`).

## Decisions to confirm
- **Grid size: 4 m cells, 3 m levels.** That matches a storey here and Fortnite's proportions, and gives step 8 a 37° ramp (3 up over 4 across). Alternative: 4 m by 4 m. That's taller than any storey in the town and makes a 45° ramp.
- **Keys: `Z` for the piece, right-click to turn, `[` `]` for the material with the Build tool.** `R` (Fortnite's rotate) is the radio and `Q`, `E`, `C`, `F`, `V` are taken. Contextual `[` `]` keeps step 3's keys and adds no new one. It changes step 3's rule that `[` `]` change the gun with any tool. Alternative: a free key for the material (`K`), with `[` `]` left as they are.
- **Per-plot vertical origin.** A plot's level 0 sits on the ground where it was started, so a first floor is never buried or floating on a hill. Alternative: one absolute 3 m grid for the whole city. It's simpler, but a ground floor would be up to 1.5 m off the ground. Two plots more than 24 m apart don't line up, which is fine since they don't touch.
- **Costs.** 10 per piece in either material, like Fortnite. A sapling (55 wood) buys 5 pieces. Metal can't be gathered until step 5 lands, so metal pieces stay red until then. Alternative: metal costs 15 and will be stronger once pieces take damage (step 12).
- **No support rule.** A piece can float in the air if nothing blocks it. Fortnite needs a connection to the ground or another piece. Alternative: require a neighbouring piece or the ground within 0.5 m. That can come with step 7, where it also matters for collision.
- **Click only.** Holding still doesn't keep placing, and there's no drag-building. Alternative: hold to place each new cell the ghost moves into.
- **No held item for the Build tool.** Adding one means new grips, a new rest pose and tuning in `held-items.js`. It isn't cheap, so it's left out (see below).

## Acceptance criteria
Test on desktop Chrome in Build Mode, on foot, with the Build tool and at least 50 wood unless it says otherwise. To give wood without chopping, use `build.inventory.wood = 100; build.draw()` in the console.

**Ghost**
- **AC1.** With the Build tool, a blue see-through wall ghost shows in front of the player within one frame. With the Gun or Pickaxe, or outside Build Mode, no ghost is shown.
- **AC2.** The ghost snaps. Its box (logged with the key) has x and z edges on multiples of 4 m, and its bottom is `y0` plus a multiple of 3 m. Moving the crosshair slowly, the ghost jumps from cell to cell and is never between them.
- **AC3.** A wall is 4 m wide, 3 m tall and 0.2 m thick. A floor is 4 by 4 by 0.2 m. Next to the player, a wall is about 1.7 times their height.
- **AC4.** On flat ground, looking ahead and down, the wall ghost stands on the near edge of the cell under the crosshair, facing the player. The floor ghost lies flat with its top within 0.1 m of the ground at the highest corner, and never under it.
- **AC5.** A right-click turns the wall to the next edge of its cell. No browser menu opens and the camera doesn't move. A Control-click does the same and places nothing.
- **AC6.** `Z` goes Wall, Floor, Wall, and Shift+Z goes the other way. With the Build tool, `[` and `]` switch Wood and Metal. The HUD piece line shows the piece, material and cost within one frame, and is dimmed with other tools. With the Gun tool, `[` `]` still change the gun (step 3's AC3).

**Placing**
- **AC7.** A click places a wood wall exactly where the ghost was. Wood drops by 10 within one frame, a `-10` pops, a light thud plays, and one `[build] place` line is logged.
- **AC8.** With 9 wood the ghost is red and the HUD cost shows red. A click places nothing, the inventory is unchanged and `Need 10 wood` pops. Metal pieces are red while metal is 0.
- **AC9.** A second click on the same spot places nothing, and the ghost is red. A wall on cell A's east edge and one on cell B's west edge (the same edge) get the same key, so the second is refused.
- **AC10.** The ghost is red and the click is refused where the piece would cut into a building, a standing tree, a pole or a parked car, or overlap the player. It's blue where the same piece would only touch a felled tree's old spot.
- **AC11.** A drag over 5 px orbits the camera and places nothing. Holding still for 2 s places one piece at most (the click on release, if under 300 ms, else none).

**Stacking and plots**
- **AC12.** A wall aimed one level up sits exactly on the one below, within 1 cm and with no overlap. A floor at level 1 sits on top of four level-0 walls. A floor and the walls of its cell can all be placed together.
- **AC13.** Pieces placed within 24 m of a piece share its plot and level heights. A piece 100 m away on a slope starts a new plot whose floor sits on the ground there (AC4).

**Data for step 7**
- **AC14.** `build.grid.pieces` holds one record per placed piece, with key, kind, material, slot and `box`. The `box` matches the drawn piece within 1 cm. `onAdd` is called once per piece.

**Rendering**
- **AC15.** Placed pieces add at most 4 draws in all, however many there are. 200 pieces on screen cost under 5% of the frame rate against none.
- **AC16.** Pieces stay after leaving Build Mode and after a teleport away and back. They're gone after a reload. Spent materials stay spent.
- **AC17.** Placed pieces are visual only: the player walks through them and shots pass through them (step 7).

**Nothing else changes**
- **AC18.** Steps 1 to 4b checks still hold: `Y` toggles the mode, the wheel changes tools, the guns fire and switch, the pickaxe chops, and the hands hold the gun and pickaxe. With the Build tool, nothing is held and the arms swing.
- **AC19.** No new console errors. `Assets/Tools/check-js.sh` reports no `FAILED` lines. The ghost costs under 0.5 ms a frame, and a placement under 2 ms.

## Risks
1. **Merge conflicts with steps 5 and 10.** They're built at the same time in other worktrees. This step touches these shared spots only: in `build-mode.js`, the constructor's state (a few lines), one line in `update()`, the tool check in `click()` and a new `place()`, two branches in `onKey`, one condition in `onDown`, a new `contextmenu` listener (and its removal in `dispose()`), and a few lines in `draw()`; one line in `index.html` after line 272; a new block at the end of the build rules in `style.css`; and the `controlHints.build` line in `main.js:1674`, which steps 5 and 10 may also edit. All the logic is in the two new files. Step 10 must not take `Z`, right-click or `[` `]`.
2. **The ray can't see placed pieces** until step 7 puts them in the world data. The slab test in `build-place.js` covers aiming. Shots and the pickaxe still go through them.
3. **Slopes.** A wall's bottom is level, so on a slope there's a gap under its downhill end. That's the Fortnite look and is accepted. A floor's top can sit up to 1.5 m above the ground's low side.
4. **Instanced bounds.** If `computeBoundingSphere()` isn't called after each placement, new pieces can vanish at the screen's edge. `scene-culling.js` may also hide meshes it doesn't know about, so check pieces far from the player stay drawn.
5. **The blocking test is coarse.** Sampled points can miss a thin pole between them. Nine points (centre, corners, edge midpoints) at two heights is the balance chosen, and step 7 can tighten it.
6. **Control-click on a Mac** fires both a button-0 `pointerdown` and `contextmenu`. Without the `ctrlKey` check it would place and turn at once.

## Not in this step
Collision with placed pieces (step 7); ramps (step 8) and roofs (step 9), beyond room for them in `PIECES` and the slots; a held item for the Build tool (a hammer or blueprint, with grips and a rest pose in `held-items.js`); drag-building and hold-to-place; editing, damaging or removing pieces (step 12); a support rule; building in a vehicle or on water; saving builds across reloads.

## Implementation notes (found while building)
- The worktree started at `main`, which lacks Build Mode steps 1 to 4b, so `build-mode` was fast-forwarded in first.
- **Level rounding.** A wall's level is `floor((y - y0 + 0.3) / 3)`, not `floor((y - y0) / 3)`: a plot's `y0` is the highest ground plus 2 cm, so an aim point on the ground is just under `y0` and would otherwise land on level -1. Levels are also clamped to 0 or more (no basements), then to one below to two above the player's level.
- **Hints.** The `[` `]` hint now reads `Gun · Material` since the keys do both.
- `BuildGrid` takes `(scene, cm)` and `add(piece, plot)` also keeps the plot (a plot is only recorded when its first piece is placed). `slotFor` takes the player's position and `rot` as extra arguments.
- The player box test uses `player.position.y` as the feet.
