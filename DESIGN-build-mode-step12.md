# Step 12: Stretch (a third material, and breaking built pieces)

Companion to `DESIGN-build-mode.md` and the step 1 to 11 specs. After this step, the pickaxe chips **brick** off the city's building walls, pieces can be built in brick, and the pickaxe breaks built pieces too, giving part of their cost back. The three materials differ in how many hits a piece takes to break.

## Findings from the code
- **Materials are one list.** `MATERIALS` in `build-grid.js:35` holds wood and metal (color, roughness, metalness). `BuildGrid` makes one instanced mesh per piece kind and material from it, and `[` `]` cycles it (`nextMat`). A third entry gives brick pieces with no other change, except for the HUD and the inventory.
- **Building walls are already hit.** `castWorldRay` (`paintball.js`) returns `{ point, normal, kind: 'wall' | 'roof' | 'ground' | 'water', dist }`. A wall hit is a building's side (or a fence or trunk box). It doesn't say which collider it hit. The march in `castWorldRay` finds the collider, so it can return it as `collider`.
- **Built pieces can be removed, but nothing does it yet.** `BuildGrid.add` puts a piece in an instanced mesh at `mesh.count++`, in `pieces` by key, in `cells` (ramps) and, through `onAdd`, in the colliders (`main.js addColliders`). `main.js` also has `removeColliders(list)`, which takes a box out of every player's cells. Removing a piece means swapping the last instance into its place (and fixing that piece's `index`), dropping it from `pieces` and `cells`, and calling `removeColliders`.
- **Built pieces are hit by shots and by the pick ray.** Their colliders carry `build: piece`, so the world ray's collider tells a built piece from a building.

## Work
1. **Brick** (`build-grid.js`, `harvest.js`, `build-mode.js`, `index.html`, `style.css`):
   - Add `{ id: 'brick', name: 'Brick', color: 0xA4553B, roughness: 0.9, metalness: 0 }` to `MATERIALS`. `[` `]` now cycle Wood, Brick, Metal.
   - A swing whose nearest hit is a building wall (a `wall` hit on a collider with no `knock`, no `build`, and not a parked car) within the 3 m reach gives **5 brick** a hit. Walls never break and never run out. A red chip burst flies off the wall (`wallDebris.smash` with a new `brick` look).
   - The inventory gains `brick: 0`, and the HUD gets a third counter between wood and metal.
   - The tutorial hint 1 from step 11 mentions walls: "Pickaxe trees, walls and cars for wood, brick and metal."
2. **Breaking built pieces** (`build-grid.js`, `build-mode.js`, `main.js`):
   - `BuildGrid.remove(key)` swaps the last instance in, drops the piece from `pieces` and `cells`, and calls `onRemove(piece)`. `main.js` passes `onRemove: (p) => removeColliders([p.collider])`.
   - The pickaxe hits a built piece when the pick ray's nearest hit is its collider, within the 3 m reach. Hits to break: **wood 3, brick 5, metal 8**. The step 11 target bar shows "Wood wall", "Brick floor" and so on.
   - On the last hit the piece is removed, a burst of its material flies off it (`wallDebris.smash`, 20 chips), and **half its cost (5)** goes back to the inventory.
   - **No collapse.** A piece left with nothing under it stays up, as it does in Fortnite's creative mode. A player standing on a floor that breaks falls.
3. **Paint stays.** Splats on a broken piece are left floating. Removing them would mean tracking which splat is on which piece. Accepted for a stretch step (see Decisions).

## Decisions to confirm
- **Brick from building walls.** The city is full of brick, and walls are what you see most in Ann Arbor. Alternatives: stone from curbs or rocks, which the game doesn't have as separate objects.
- **Walls never break.** Buildings are merged into city chunks, and taking a hole out of one is far out of scope.
- **Half the cost back** on breaking. Alternative: all of it (no reason to keep a mistake) or none (Fortnite gives none).
- **Hits by material (3, 5, 8),** so metal is the strong choice and wood the cheap, fast one, as in Fortnite.
- **Splats left floating.** The fix would be a per-piece list of splat indices. It can follow if it looks bad.
- **Cut order if time is short:** breaking pieces first (it's more useful), then brick.

## Acceptance criteria
Test on desktop Chrome in Build Mode, on foot, with the Pickaxe unless it says otherwise.

**Brick**
- **AC1.** A swing at a building wall within 3 m gives 5 brick, shows `+5 brick`, pulses the Brick counter and throws red chips. Twenty swings give 100, and the wall never breaks.
- **AC2.** A swing at a wall more than 3 m away gives nothing. Swings at trees, cars and props give what they did in step 5, not brick.
- **AC3.** With the Build tool, `]` from Wood goes to Brick, then Metal, then Wood. A brick wall, floor, ramp and roof can be placed for 10 brick each and look brick-red. They're as solid and walkable as wood (steps 7 to 9 checks on one brick piece of each kind).
- **AC4.** The cost shows red, and the placement is refused, with fewer than 10 brick.

**Breaking**
- **AC5.** A wood wall breaks on the 3rd hit, a brick one on the 5th, a metal one on the 8th. Each hit before the last shows the bar going down. The last hit removes it and gives back 5 of its material.
- **AC6.** After a wall breaks, the player walks through where it stood, a shot passes through, and the ghost can place a new piece there.
- **AC7.** Breaking a floor the player stands on drops them to the level below, with no snap upward.
- **AC8.** Breaking a ramp leaves no invisible slope: walking and driving over its cell follow the ground. Breaking a roof leaves no invisible ceiling.
- **AC9.** With 20 pieces placed, breaking 10 in random order leaves the other 10 drawn in their places (no instance moves to the wrong spot) and solid.
- **AC10.** Building walls, trees and props can't be "broken" by this path. A gunshot never breaks a piece.

**Nothing else changes**
- **AC11.** Steps 1 to 11 checks still hold.
- **AC12.** No new console errors. `Assets/Tools/check-js.sh` reports no `FAILED` lines. A swing still costs under 2 ms.

## Risks
1. **The instance swap.** If the moved piece's `index` isn't updated, the next break of it removes the wrong instance. AC9 checks this.
2. **The collider cells.** `removeColliders` scans cells 16 m around the box. Built pieces are 4 m, so this holds, but split screen's second player must also lose it (it loops over all collider managers, so it should).
3. **A wall hit that's really a fence or a trunk.** Thin colliders also give `wall` hits. Only colliders with no `knock`, no `thin`, no `build` and no parked car count as building walls.
4. **The world ray's padding.** `roofHeightAt` pads boxes by 0.5 m, so a wall hit may be 0.5 m early. The reach test uses the hit's distance from the player, so the 3 m reach may feel like 3.5 m. Acceptable.

## Not in this step
Collapse of unsupported pieces, editing pieces (Fortnite's window and door cut-outs), repairing, piece health shown on the piece itself, breaking city buildings, a fourth material.

## Implementation notes (found while building)
- `castWorldRay` now returns `collider` on every path that meets a box (the built-piece slab test, the march's roof and wall hits); ground and water give none.
- `chop()` tries `pickTarget` first (trees, props and cars keep their step 5 priority), then `chopWorld` on the world ray's collider: a `build` collider breaks by material, a `wall` hit with no `knock`, `thin` or `parked` gives brick. Reach is the horizontal distance from the player to the hit point (3 m).
- The building wall's bar reads "Wall" and stays full (it never breaks); the last hit on a piece clears the bar as for props. Non-last hits on a piece throw 3 to 5 chips and play a thud (crash for metal); the last throws 20.
- `wall-debris.js` already had a `brick` look (a house's brick, with glass and the house's paint), so the new look is `bricks`: red brick and mortar only.
- `BuildGrid.remove` keeps a per-mesh `userData.pieces` array so the piece moved by the swap is found at once. Roofs aren't in `cells` (only ramps are).
- controllers.js caches no collider for the player (the roof is looked up each frame), so a broken floor just drops them through the normal fall.
- Gunshots only call `castWorldRays`, never `chop`, so they can't break pieces.
- (Review) Many non-building boxes have no `knock`, `thin` or `parked`: semis, buses and plows (`obb`, `rig`, `special`), road-work machines, airport carts (now tagged `vehicle`) and bleachers (`stand`). The brick rule rejects all of them, so only the city's walls give brick.
- (Review) The pick's reach is measured in 3D from the chest (3 m, plus 0.5 m for the world ray's padding), so a piece two levels up or a wall high overhead is out of reach.
- (Browser) A level-0 floor on ground that rises across its cell can sit a few centimetres under the ground at its far side, where the ray meets the ground first. Aim at its near part to break it.
