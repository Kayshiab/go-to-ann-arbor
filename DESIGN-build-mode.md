# Build Mode: a Fortnite-style sandbox for Go To Ann Arbor

## Goal
A toggleable mode where you harvest the city for materials, build with them, and shoot paintball guns that splatter the world. Chests hold new guns. It's a single-player sandbox: no enemies, no win condition.

## Scope (decided)
- Desktop browser (Mac), keyboard and mouse only. No touch, gamepad, phone or Xbox work.
- Single-player. Nothing persists across reloads.
- Sandbox first: gather, build, paint, loot.

## Decisions
- **Entering the mode:** press a key (G) while on foot. It swaps the HUD and controls, and G again leaves.
- **Harvesting:** a pickaxe. You hit a target several times, it breaks, and it drops materials.
  - Trees give wood.
  - Cars give metal.
  - Signs, poles and hydrants give metal.
  - Fences, benches and small props give a little of whatever they're made of.
- **Build pieces in v1:** walls, floors, ramps and roofs, snapped to a grid.
- **Assumed (not yet confirmed):** two materials (wood, metal); a few paintball gun types differing by color, fire rate, spread and splash size; chests at fixed or random spots with a loot table that gives guns.

## Where it plugs in
| Need | Existing code to build on |
|---|---|
| Mode on/off, hints, aim | `golf-play.js` (a separate mode with its own controls) |
| Breaking trees, poles, signs | `knockdowns.js`: tips things over but doesn't destroy or drop anything |
| Removing merged/instanced objects | `scene-culling.js` (`movedTo`, `shadowCopy`) |
| Splatter, particles | `skid-effects.js`, `hydrant-spray.js` |
| Colliders for built pieces | `building-collision.js` and `obstacles` in `controllers.js` |

## Risks
1. **Collision for player-built pieces** is the hardest part. Built pieces must register as colliders that walking respects.
2. **Removing instanced objects** (trees, cars) from merged chunks without visual glitches.
3. **Splatter cost:** use a capped pool of instanced decals that recycles the oldest.

## Incremental build steps
Each step ends in something you can play and demo.
1. **Mode shell.** G toggles the mode. A HUD shows the selected tool and an empty inventory. Mouse aim and a crosshair work.
2. **Paintball gun.** A raycast from the camera spawns a colored splat where it hits. Splats live in a capped, recycled pool. One gun type.
3. **Gun variety.** Make guns data-driven (color, fire rate, spread, splash size) and add a switcher. Add 3 guns.
4. **Harvesting trees.** A pickaxe damages the tree on each hit, the tree falls, and the wood count rises in the inventory.
4b. **Hands hold the tool.** The pickaxe and gun from step 4 float beside the character. Add a function on the pedestrian rig that, while the legs keep walking, drives both arms to hand targets on the tool's grip (the pickaxe: right hand low on the handle, left higher; the gun: right on the grip, left under the barrel). It reuses the two-bone arm solver (`limb` in `pedestrians.js`) that golf, fishing and paddling use for their hands, called after the walking pose each frame. Blend the arms in and out when the tool appears or goes away, and move the tool with the hands during the swing and the kick. Risks: the walking and running arm swing is overridden, the solver needs the chest and shoulder positions read back from the walking pose, and the grip points have to be tuned by eye. Do this before step 6, since the Build tool will need a held piece too.
5. **Harvesting the rest.** Cars, signs, poles, hydrants, fences, benches and props, each with its own health and drops, plus a break effect.
6. **Build placement.** Add a ghost preview of a wall or floor that snaps to a grid, plus a material cost.
7. **Build collision.** Walls block the player and floors can be stood on.
8. **Ramps.** Walkable slopes. This is the hardest collision case, so it comes after walls and floors work.
9. **Roofs.** Flat or pitched, with collision.
10. **Chests.** Place chests, add an open prompt, and a loot table that unlocks guns.
11. **Polish.** Sound cues, hit feedback and a tutorial hint.
12. **Stretch.** A third material and destroying built pieces.

## Definition of done (minimum)
You can toggle the mode, harvest trees, build a small structure with walls, a floor, a ramp and a roof that you can walk in and on, shoot splatter in different colors, and open a chest to get a new gun.

## Scope note
Four piece types plus four harvest target kinds is a lot for one project. If time runs short, cut in this order: roofs, then ramps, then props and fences. Walls and floors, tree harvesting, and splatter are the core.
