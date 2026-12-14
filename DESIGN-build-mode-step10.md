# Step 10: Chests that unlock guns

Companion to `DESIGN-build-mode.md` and the earlier step specs. After this step, Build Mode starts with only the Marker. Chests stand at fixed spots around the city, next to park and sidewalk benches. Walking up to one and looking at it shows `F Open`. Opening it lifts the lid and gives loot: a locked gun (Rapid or Scatter) or materials. An opened chest stays open until the page is reloaded. Chests are spawned, not built, so this step doesn't depend on steps 6 to 9 and can be built alongside steps 5 and 6.

## Findings from the code
- **All three guns are open today.** `GUNS` in `paintball.js:28` is Marker, Rapid, Scatter, and `nextGun(step)` (`build-mode.js:124`) cycles all of them. Step 3's spec says step 10 makes them unlockable and that "a gun is only a row in `GUNS`". Nothing else reads `GUNS`, so the lock can live in `BuildMode` and `paintball.js` doesn't change.
- **Benches are good chest spots.** `street-details.js:1056-1066` places the city's park and sidewalk amenities from `data/street-furniture.json`. A point in a street is dropped (`!blockAt(x, z)`), and so is one under a field's bleachers. Benches come out as obstacles `{ x, z, yaw, r: 0.6, kind: 'bench' }` (`street-details.js:2029`), and `main.js:713` already filters them for seats. The data has 1088 benches. They're built once at load (`cityPart(..., { still: true })`, `main.js:490`), not streamed, so the full list is there when Build Mode is made.
- **Density.** Bucketing the benches into 150 m cells gives about 413 cells city-wide, and about 16 within 400 m of the Diag, where the player starts on foot (`SCENIC_STARTS.person`, `main.js:1104`). The nearest bench to that start is 44 m away.
- **Ground and obstacles.** `cm.getGroundHeight(x, z, 'person')` (`controllers.js:2434`) gives the walking height anywhere. `cm.nearColliders(x, z, r)` (`controllers.js:2494`) finds buildings, trees, poles and furniture boxes near a point. It returns one shared array (`this._nearList`, `controllers.js:2513`) that the next call overwrites, so a caller must finish with it before calling again.
- **Keys.** `F` is the game's one "use" key: `getInOrOut()` (`main.js:2173`) tries golf, fishing, standing up, the bus and then vehicles and seats in that order, and `getInNow()` (`main.js:1709`) returns the word the hint bar shows next to `F` ("Sit", "Get in", "Fish"). `E` is not free on foot: it's bound to `up` with Space (`controllers.js:634`), which is a jump (`controllers.js:4074`). `Q` and `C` are the helicopter's descend. A chest sits beside a bench, so today `F` there would sit the player down. The chest has to come first in that order.
- **The hint bar in Build Mode has no `F`.** While Build Mode is on, the hints use `controlHints.build` (`main.js:1674`, chosen at `main.js:1792`), which has no `getIn` entry. `getInNow()` is re-read every 0.25 s (`main.js:3953-3968`), so the bar can lag a quarter second. The prompt by the crosshair is drawn by Build Mode itself every frame.
- **No mesh raycasting.** Aiming works by ray against boxes: `rayBox` (`harvest.js:17`, the slab test) is private to `harvest.js`. `castWorldRay` gives the distance to the first wall, which `pickTree` uses so a tree behind a wall can't be chopped.
- **Matrices.** `scene.matrixWorldAutoUpdate` is off. `held-items.js:130` calls `updateMatrixWorld(true)` on its own group. Chests must do the same after placing or animating.
- **Sound.** `cue('creak', at, loud)` exists (the playground swings, `main.js:1621`) and `cue('thud', ...)` is passed into `BuildMode` already.

## Work
1. **`Web/js/chests.js`** (new):
   - `chestSpots(benches, cm)`: picks the spots once. Benches are bucketed into 150 m cells. In each cell, the bench with the smallest hash of its position (`fract(sin(x * 12.9898 + z * 78.233) * 43758.5453)`, the same hash `street-details.js:1064` uses) gets the chest. The chest stands at one end of the bench, 1.4 m from its middle along its length, turned like the bench. Try the `+` end, then the `-` end. A spot is kept only if no collider from `nearColliders` overlaps its 0.9 × 0.6 m footprint and its ground height is within 0.3 m of the bench's. If neither end passes, that cell has no chest. Ground heights are worked out lazily, the first time a chest comes within draw range.
   - `class Chests`: the spots, an `opened` flag per spot, and a pool of 6 chest models (a wooden base and a lid hinged at its back edge, with a metal band, built from boxes like `held-items.js`). Every 0.5 s the pool is given to the nearest chests within 120 m of the player. Visible only while Build Mode is on. It calls `updateMatrixWorld(true)` on each model it moves or animates.
   - `aimed(ray, minDist, player, worldDist)`: the unopened chest under the crosshair, or `null`. A chest counts if its middle is within 3 m of the player horizontally, the ray meets its box (the slab test), and the world isn't more than 0.5 m nearer along the ray.
   - `open(chest)`: marks it opened and starts the lid: from 0 to 110° over 0.5 s, easing out. An opened chest keeps its lid up for the rest of the page's life, even when its model is handed to another spot and back.
   - `rollLoot(locked)`: the loot table (below). Returns `{ gun, wood, metal }`.
2. **`Web/js/harvest.js`**: `export` the existing `rayBox` so `chests.js` can use it. That's a one-word change.
3. **`Web/js/build-mode.js`**:
   - `this.unlocked = new Set(['marker'])`, kept for the page's life like the inventory.
   - `nextGun(step)` skips locked guns. With only the Marker unlocked, `[` and `]` leave it selected and pop "Open chests for more guns".
   - The constructor takes `benches` and makes `this.chests`. `update()` asks `chests.aimed(...)` each frame while the mode is on, keeps the result in `this.chestAim`, and shows or hides the prompt.
   - `openChest()`: if `chestAim` is set, opens it, plays `cue('creak', ...)`, rolls the loot, adds the gun to `unlocked` and the materials to the inventory, pops what was found ("Rapid unlocked", "+30 wood"), redraws, and returns `true`. Otherwise it returns `false`. `pop()` takes an optional element to pulse, so metal can pulse too.
   - `draw()` also marks each gun pip locked or not.
4. **`Web/js/main.js`** (three small edits, all shared spots):
   - The `new BuildMode({ ... })` call (`main.js:1245`): add `benches: (details.made.obstacles || []).filter((o) => o.kind === 'bench' && o.yaw != null)`.
   - `getInNow()` (`main.js:1709`): first line after the `golf.active` / `fishing.active` checks, `if (build.chestAim) return 'Open chest';`.
   - `getInOrOut()` (`main.js:2173`): before the golf tee check, `if (was === 'person' && build.openChest()) return;`.
   - `controlHints.build` (`main.js:1674`): add `{ keys: ['KeyF'], does: '', getIn: true }`, which shows only while `getInWords` is set.
5. **`Web/index.html`** (inside `#build-hud`, one line each): a prompt `<div class="build-prompt"><kbd>F</kbd> Open</div>` under the crosshair, and a row of three gun pips after `.build-gun`, one per `GUNS` entry with `data-gun-pip`.
6. **`Web/css/style.css`**: `.build-prompt` (hidden unless `.show`, about 40 px below the crosshair), and `.build-gun-pip` / `.build-gun-pip.locked` (a locked pip is grey, outlined, with a small padlock drawn in CSS).

### The loot table
- While a gun is still locked: the first chest opened always gives one. Each later chest gives one with a chance of 1 in 2. The gun is chosen evenly from the locked ones.
- Every chest also gives materials: 20 to 40 wood, and 10 to 20 metal. Until step 5, chests are the only source of metal.
- Once all guns are unlocked, chests give materials only, doubled.
- Rolls use `Math.random()`. Nothing is seeded, since nothing persists.

## Decisions to confirm
- **Chests are spawned at fixed spots, not built.** This keeps step 10 independent of building, so it can be built in parallel with steps 5 and 6. Alternative: chests are built with the Build tool, which would make this step depend on step 6 (placement and cost) and probably step 7 (collision).
- **Spots: one chest per 150 m cell, beside a bench.** Benches are already on sidewalks and in parks, off streets and out of buildings. That gives about 400 chests city-wide and about 16 near the Diag. Alternative: a hand-picked list of 20 to 30 spots. It looks more deliberate but doesn't cover the city.
- **Open with `F`, ahead of everything else `F` does, only in Build Mode.** `F` is the game's use key, and its hint word already exists. Alternative: click with the Pickaxe to break the chest open. That needs no `main.js` change but makes a click do two things, and it doesn't work with the Gun in hand.
- **Chests are seen only in Build Mode.** The normal city stays as it is. Alternative: always visible, so a player not in Build Mode finds them and learns about the mode.
- **Chests have no collider.** The player can walk into one, and paint passes through it to the ground. This keeps `addColliders` out of this step. Alternative: a box collider, turned off outside Build Mode by setting `maxY = -1e6` as a felled tree does.
- **The first chest always gives a gun,** so the feature shows itself quickly. Alternative: an even 1 in 2 from the first chest.

## Acceptance criteria
Test on desktop Chrome in Build Mode, on foot, starting from the Diag after a reload unless it says otherwise.

**Locked guns**
- **AC1.** After a reload, entering Build Mode shows the Marker selected, its pip unlocked, and the Rapid and Scatter pips locked.
- **AC2.** With only the Marker unlocked, `[` and `]` leave the Marker selected and pop "Open chests for more guns". Clicking fires the Marker.
- **AC3.** With one more gun unlocked, `[` and `]` move between the unlocked guns only and never select a locked one.

**Spots**
- **AC4.** At least one chest is within 200 m of the Diag start, and the console logs how many spots were picked (between 300 and 450).
- **AC5.** The chest spots are the same after a reload.
- **AC6.** Checking 10 chests by eye: each stands on the ground beside a bench (no gap under it more than 5 cm, not sunk more than 5 cm), and none is inside a building, a tree, a car lot or on a road.
- **AC7.** Chests are shown only in Build Mode. Leaving with `Y` hides them within one frame.

**Prompt**
- **AC8.** Within 3 m of an unopened chest with it under the crosshair, `F Open` shows by the crosshair within one frame, and `F Open chest` shows in the hint bar within 0.25 s. Looking away or stepping past 3 m hides both.
- **AC9.** With a wall between the camera and the chest, no prompt shows.
- **AC10.** With the prompt showing beside a bench, `F` opens the chest and doesn't sit the player down. With no chest aimed at, `F` beside the bench sits as before.

**Opening**
- **AC11.** `F` lifts the lid to about 110° over 0.5 s (±0.1 s) and plays a creak. The lid stays up.
- **AC12.** The first chest opened after a reload unlocks Rapid or Scatter, pops its name, and its pip turns unlocked within one frame. The same chest also adds 20 to 40 wood and 10 to 20 metal to the counters.
- **AC13.** An opened chest shows no prompt and gives nothing again. It's still open after leaving and re-entering Build Mode, after walking 500 m away and back, and after a teleport. It's closed again after a reload.
- **AC14.** Opening chests until both guns are unlocked takes no more than 6 chests in 10 tries. Afterward, chests give materials only.

**Nothing else changes**
- **AC15.** Step 1 to 4b checks still hold: the mode toggle, the wheel, the guns' fire rules, chopping trees, the held tool and the hands on it.
- **AC16.** Outside Build Mode, `F` does exactly what it did before near benches, cars, tees and fishing spots.
- **AC17.** No new console errors. `Assets/Tools/check-js.sh` reports no `FAILED` lines. Picking the spots at load costs under 20 ms, and the per-frame chest work under 0.2 ms.

## Risks
1. **Shared files with steps 5, 6 and 10 in parallel.** This step touches `build-mode.js` (the constructor, `update()`, `nextGun()`, `draw()`, `pop()`, and a new `openChest()`), `main.js` (the `new BuildMode` call at 1245, `controlHints.build` at 1674, `getInNow()` at 1709, `getInOrOut()` at 2173), `index.html` (two lines inside `#build-hud`) and `style.css` (new rules after `.build-gun`). Step 5 will likely also pass furniture obstacles into the `BuildMode` constructor, and step 6 will likely change the controls hint and `update()`. Expect merge conflicts there. Keep each edit to a line or two.
2. **`harvest.js` is step 5's file too.** Exporting `rayBox` is one word, but if step 5 rewrites `harvest.js` the export may need redoing on merge.
3. **Step 5 breaks benches.** If step 5 lets the pickaxe break a bench, the chest beside it stays. That's fine, but the spot's "beside a bench" reason goes away. Spots must be picked from the bench list at load, not from live benches.
4. **`F` priority.** Putting the chest first in `getInOrOut()` changes the order for everyone. It's guarded by `build.chestAim`, which is only set in Build Mode, but a stale value would steal `F`. `quit()` must clear it.
5. **Spot checks against colliders.** `nearColliders` builds its cell index on first use and returns a shared array. Picking 400 spots at load calls it 400 to 800 times. If that's slow, pick lazily per cell as the player comes near.
6. **Bench ends near the curb.** A sidewalk bench faces the street, so its ends run along the curb and should stay on the sidewalk. A bench at a corner may have an end over the road. The collider check won't catch that, since roads aren't colliders. Check a few corners by eye (AC6), and if needed also require the ground height at the spot to match the bench's within 0.1 m (curbs are raised).

## Not in this step
Chests built with the Build tool, chests that respawn, rarer chest tiers, new guns beyond the three in `GUNS`, ammo, keeping unlocks across reloads, a chest glow or sound that draws the player from a distance, a minimap marker for chests, and anything for the second split-screen player.

## Implementation notes (found while building)
- The worktree started from `main`, which lacks Build Mode; it was fast-forwarded to the `build-mode` branch before the work.
- `chestSpots(benches, cm)` checks colliders at load (both ends of the picked bench, kept in order), but the ground-height check is lazy, as specced: `Chests.level(spot)` runs the first time a spot comes within draw range and may drop it, so the number of live chests can be slightly under the logged spot count. The collider check ignores a small (at most 3 m) box that contains the bench's middle, taken to be the bench's own.
- `rollLoot(locked, first)` is a pure function taking the ids of locked guns and whether this is the first chest; `Chests.openedCount` counts opens (the first chest is `openedCount === 1` right after `open()`).
- `Chests.aimed(ray, minDist, player, worldDist)` also accepts a function for `worldDist`, so the world ray march only happens when a chest is actually met. `BuildMode.update` also skips all aim work unless `Chests.near(player)` (an unopened, modelled chest within 3 m) is true.
- `controlHints.build` got `pad: [BUTTON.X]` on the F row, like every other mode's.
- `pop(text, pulse)`: the second argument is the element to pulse (default the wood count, `null` for none).
- Gun pips are `<i>` elements inside `.build-gun`; the colour is set inline from `GUNS[i].css` when unlocked and removed when locked.
