# Step 5: Harvesting the rest

Companion to `DESIGN-build-mode.md` and the step 1 to 4b specs. After this step, the Pickaxe works on more than trees. Parked cars, signs, lamp and signal poles, hydrants, fences, benches and small street props each take a set number of hits, give metal or wood on each hit, and break on the last one with an effect. Most of the breaking already exists in `knockdowns.js`, so this step is mostly a table of numbers and a wider pick.

## Findings from the code
- **Most targets already have knock data.** `obstacleBox` (`main.js:687`) gives every street obstacle with a kind and meshes a `knock` item, and they're all in `cm.nearColliders`. The kinds are: `sign` (`traffic-controls.js:313`), `lamp`, `signal`, `hydrant`, `trash`, `bench`, `mailbox`, `picnic`, `cart`, `shelter`, `flagpole`, `grill`, `fountain`, `rack` (`street-details.js:2004-2047`), `chair` and `table` (a cafe railing, `outdoor-seating.js:289,297`), `postbox` (`main.js:962`), `utility` (wooden poles, `utility-poles.js:230`), `pump` (`gas-stations.js:158`), and the fences `fence`/`backstop` (`ball-diamonds.js:244`), `yardfence`/`chainlink` (`drafted-yards.js:201`) and `poolfence` (`pools.js:478`). Items with no mesh are `fixed` and have no `knock`.
- **`knockdowns.hit` already breaks all of them.** Poles, signs and fences tip over about their foot (`knockdowns.js:106`). Kinds in `THROWN` (`knockdowns.js:29`: hydrant, trash, mailbox, postbox, cart, bench, chair, table, picnic, grill, pump) are thrown and tumble. The step 4 call `hit(collider, 4, 1e6, dx, dz)` passes the threshold for every kind, because `giveOf` scales it by `sqrt(1500 / mass)` (`knockdowns.js:66`). A thrown item flies at about 4 m/s.
- **The break effects come for free through `main.js`.** `onFall` (`main.js:773`) starts the hydrant gush (`hydrantSpray.start`, 30 s, at most 4 at once: `hydrant-spray.js:11-12`), the pump's vent hiss, the fence crack, and a utility pole's torn wires and blackout. `onLand` plays `crash` (or `thud` for trees and fences). A lamp goes dark through its `out()` callback. `layDown` (`main.js:803`) makes fallen poles a bump in the road. Build Mode needs no new hook in `main.js`.
- **Some thrown items stand up again.** `cart`, `trash`, `mailbox`, `postbox` and `pump` (`AGAIN`, `knockdowns.js:53`) come to rest with `down = false` and `loose = true` and a fresh box (`knockdowns.js:208-215`). Without a flag of our own, the same trash can could be harvested forever.
- **The pick box is too tall for small props.** `obstacleBox` makes every box 6 m tall (`maxY: g + 6`), whatever the item's `height`. A ray 3 m above a hydrant still meets its box. Props need their top clamped to `k.g + k.height`.
- **Fences are turned boxes.** Fence colliders carry an `obb` (`{ cx, cz, hx, hz, cs, sn }`), and their axis-aligned box is much larger than the panel when it runs diagonally. `rayBox` in `harvest.js:17` only tests the axis-aligned box, so fences need an oriented test.
- **Parked cars aren't knock items.** Each has a collider with `obb` and `parked: car` (`parked-cars.js:284`), and `cm.parkedCars` is set. `parkedCars.forget(car)` (`parked-cars.js:639`) marks it gone, drops its box (`maxY = -Infinity`) and redraws without it. It writes nothing to the saved swap history, unlike `take()`. A streamed cell made again later brings the car back.
- **Cars in traffic aren't colliders.** They move and live in `traffic.js`. `trafficSystem.takeCar` can turn one into a wreck (`main.js:1395`), but nothing gives Build Mode a pickable box for one.
- **`cm.wallDebris` is reachable from Build Mode.** `main.js:1033` sets it, and `smash(x, g, z, nx, nz, strength, wall)` (`wall-debris.js:75`) throws a burst of small boxes that lie for 30 s and sink. Its looks are wall materials only (siding, brick, glass and so on). There's no metal or wood look.
- **The reward feedback only knows wood.** `pop()` always pulses the Wood counter (`build-mode.js:192`). The Metal counter exists in the HUD (`index.html:273`) and the `.pulse` style works on any `.build-mats b` (`style.css:1902`).
- **Seats already handle a thrown bench.** `seats.js:36` skips a seat whose box has `knock.down`, so a broken bench can't be sat on.

## Work
1. **`Web/js/harvest.js`**:
   - Add a `PROPS` table keyed by knock kind: `{ mat: 'wood' | 'metal', hits, per, bonus }`. The values are in the table below. `parked` is the key for parked cars. Kinds not in the table aren't harvestable.
   - Replace `pickTree` with `pickTarget(cm, origin, dir, minDist, player, worldDist)`. It returns `{ collider, kind, item, car, point, dist }` or `null`. Candidates are colliders with a `knock` whose kind is `tree` or in `PROPS`, not `down`, not `harvested`, and `maxY > -1e5`, plus colliders with `parked` whose car isn't `gone`. Keep `pickTree` as a thin wrapper, or remove it if nothing else calls it.
   - Ray test: use `obb` when present (move the ray into the box's frame, then the slab test), else the current `rayBox`. For props, the top is `min(c.maxY, k.g + k.height + 0.2)`. Trees keep `c.maxY`.
   - Reach: trees keep the 3 m from the foot. Cars and `obb` items use the nearest point of the box, which must be within 3 m of the player horizontally. Other props use the foot.
   - Keep the world check as it is: a target is hidden only if `worldDist` is more than 1 m nearer.
2. **`Web/js/wall-debris.js`**: add two looks, `metal` (grey steel with some of the item's paint, passed as `wall.hex`) and `wood` (brown boards). This is the only change outside harvesting and Build Mode.
3. **`Web/js/build-mode.js`** (only `chop()`, `pop()` and the import line):
   - `chop()` uses `pickTarget`. The hit count is `treeHits(trunk)` for trees and `PROPS[kind].hits` for the rest, kept in the same `chopped` WeakMap. Each hit adds `per` of the target's material, and the last hit adds `bonus` too.
   - The last hit on a knock item sets `item.harvested = true` and calls `cm.knockdowns.hit(collider, 4, 1e6, dx, dz)` away from the player, as for trees. On a parked car it calls `cm.parkedCars.forget(car)`, then `cm.wallDebris.smash` with the `metal` look in the car's color at strength 1, and `cue('crash', point, 0.8)`.
   - Every hit throws 3 to 5 chips (`wallDebris.smash`, strength 0, the target's look). A metal hit plays `crash` at 0.25 and a wood hit plays `thud` at 0.5. The last hit on a knock item adds a strength 0.5 burst and leaves the sound to `onFall`/`onLand`.
   - `pop(text, mat)` pulses the counter for `mat`, and the pop text names it (`+5 metal`).
   - The log line names the kind and the material.

### What each target gives
| Target (kinds) | Material | Hits | Per hit | Bonus | Total | Break |
|---|---|---|---|---|---|---|
| Tree | wood | 3 to 12 | 10 | 25 | 55 to 145 | falls (step 4) |
| Parked car (`parked`) | metal | 8 | 5 | 40 | 80 | gone in a burst |
| Lamp, signal pole | metal | 4 | 5 | 15 | 35 | tips over, light out |
| Sign | metal | 2 | 5 | 5 | 15 | tips over |
| Hydrant | metal | 3 | 5 | 10 | 25 | thrown, gushes |
| Utility pole (`utility`) | wood | 6 | 10 | 20 | 80 | tips, wires down |
| Gas pump (`pump`) | metal | 4 | 5 | 10 | 30 | thrown, vents |
| Chain-link fences (`fence`, `backstop`, `chainlink`, `poolfence`) | metal | 2 | 3 | 4 | 10 | goes flat |
| Wood fence (`yardfence`) | wood | 2 | 3 | 4 | 10 | goes flat |
| Bench, picnic table, postbox | wood | 2 | 3 | 4 | 10 | thrown |
| Trash can, mailbox, rack, grill, flagpole, fountain, chair, railing (`table`) | metal | 2 | 3 | 4 | 10 | thrown or tips |

## Decisions to confirm
- **A parked car vanishes in a burst of metal; it doesn't tumble.** `forget` is one call and isn't saved. Alternative: `parkedCars.tumble(...)` flips it onto its side as a wreck that stays solid. That looks better but leaves a box in the street, and a hard enough kick can roll it into the player.
- **Drop cars in traffic.** They aren't colliders, they move, and turning one into a wreck needs the crash path in `main.js`. Recommend parked cars only. Alternative: pick the traffic car with `trafficSystem.takeCar` at 3 m, which means a new `main.js` hook and a moving-target pick.
- **Drop curb carts, recycling carts and picnic shelters.** Carts are plastic, which isn't a material in v1. A shelter is four posts that fall together (`together`) and is a structure, not a prop. A swing at one finds nothing. Alternative: carts give 0 and still fly; shelters give 40 wood.
- **Utility poles give wood and cause the blackout.** They're wooden, and the blackout comes with `onFall`. Alternative: exclude them so a pickaxe can't turn off a street's lights.
- **The numbers are placeholders.** A car is worth about a big tree. They'll be tuned once steps 6 to 9 set build costs.
- **Broken things stay broken until reload,** like felled trees. A streamed parked car comes back when its cell is made again after you've gone far away.

## Acceptance criteria
Test on desktop Chrome in Build Mode, on foot, with the Pickaxe, within 3 m of the target unless it says otherwise.

**Harvesting**
- **AC1.** A parked car takes 8 hits. Hits 1 to 7 each add 5 metal, and hit 8 adds 45 (80 in all). On hit 8 the car is gone and a burst of grey and car-colored pieces flies from it.
- **AC2.** The player can walk through where the broken car stood. A car driven there isn't stopped.
- **AC3.** A street sign falls on hit 2, a lamp post on hit 4 (its light goes out), and each gives the metal in the table.
- **AC4.** A hydrant is thrown on hit 3 and starts the water gush. The metal count rises by 25 in all.
- **AC5.** A chain-link fence panel goes flat on hit 2 and gives 10 metal. A wood yard fence panel gives 10 wood. A panel at 45 degrees is hit only when the crosshair is on the panel, not on the empty corner of its box.
- **AC6.** A park bench is thrown on hit 2 and gives 10 wood. It can't be sat on afterward.
- **AC7.** A trash can, once thrown and come to rest, gives nothing when swung at again.
- **AC8.** A swing 2 m above a hydrant or bench, with nothing else there, gives nothing.
- **AC9.** A curb cart, a picnic shelter, a champion tree and a car moving in traffic give nothing.

**Reach and aim**
- **AC10.** Standing 1 m off a parked car's front corner (about 3.5 m from its center), with the crosshair on the bumper, a swing hits it. At 4 m from the nearest point of the car it doesn't.
- **AC11.** A target behind a building wall isn't hit. Step 4's tree checks (AC1 to AC7 of step 4) still hold.

**Feedback**
- **AC12.** Each hit throws a few chips and plays a sound: `crash` softly for metal, `thud` for wood. The `+N` pop names the material, and the matching counter (Wood or Metal) pulses.
- **AC13.** Metal and wood are kept after leaving and re-entering Build Mode, and are 0 again after a reload.

**Nothing else changes**
- **AC14.** A car driven into a sign, hydrant, bench or fence still knocks it over as before. Steps 1 to 4b checks still hold (toggle, wheel, guns, splats, felling, hands on the tool).
- **AC15.** No new console errors. `Assets/Tools/check-js.sh` reports no `FAILED` lines. A swing costs under 2 ms, including the debris burst.

## Risks
1. **Shared files.** This step touches `build-mode.js` only in the import line (line 9), `chop()` and `pop()`. It doesn't touch `main.js`, `index.html` or `style.css`. Steps 6 and 10 will likely edit `click()`, `act()` and `draw()` in the same file, so a merge should be clean, but the import line may conflict.
2. **Streamed colliders.** A parked car or tree can be dropped between the pick and the break. Check `car.gone` and `c.maxY` again before breaking, as in step 4.
3. **`roofHeightAt` padding on turned boxes.** The 1 m tolerance in the world check was tuned on tree boxes. A fence or car `obb` may be met by the world ray at a different point. If a fence in plain sight is reported hidden, widen the tolerance for `obb` targets.
4. **Thrown props hit people.** A thrown item at 4 m/s counts as moving fast enough to knock down a pedestrian (`main.js:3516`, more than 2.45 m/s). That's arguably fine. If not, lower the throw speed for Build Mode.
5. **Debris budget.** `wallDebris` holds 320 pieces shared with car-into-wall smashes. Fast chopping recycles the oldest, which is fine, but a car burst should stay under about 30 pieces.
6. **Utility pole blackouts** spread along the pole's lines and last a while. If that's annoying, drop `utility` from `PROPS` (see Decisions).

## Not in this step
Cars in traffic; curb carts and picnic shelters; bleachers, ball-diamond benches and other props with no `knock` (merged in chunks, no box to pick); a plastic or third material (step 12); respawning broken things; building (steps 6 to 9); chests (step 10); new sounds (step 11).

## Implementation notes (found while building)
- `rayBox` wasn't exported from `harvest.js` before; it is now (unchanged otherwise). `pickTree` stays as a thin wrapper over `pickTarget` (trees only); nothing calls it.
- `wallDebris.smash` had no way to throw only 3 to 5 chips (its minimum was 9 pieces, spread over a wall's width), so its `wall` argument gained two optional fields: `count` (exact piece count) and `tight` (thrown from close about the point). The car burst uses `count: 28` to stay under about 30 pieces.
- `pickTarget` also skips a parked car that is mid-`tumble` (being shoved), and searches `REACH + 4` for colliders so a long car or fence whose middle is farther than 3 m but whose edge is in reach is still found.
- The last hit on a tree also sets `item.harvested`, harmless since it is `down` afterward.
- The `Tree` material rule is `treeProps(trunk)` in `harvest.js`, so `PROPS` holds only props and cars.
