# Step 2: Paintball gun and splatter

Companion to `DESIGN-build-mode.md` and `DESIGN-build-mode-step1.md`. After this step, in Build Mode with the Gun tool, a left click fires a paintball along the crosshair and leaves a maize paint splat where it lands on the ground or a building. The splats stay until the page reloads. There is one gun and one color. Guns and colors come in step 3.

## Findings from the code (so the plan fits what's there)
- **The game has no mesh raycasting.** Nothing in `Web/js` uses `THREE.Raycaster`, and `audio-acoustics.js` says it avoids mesh raycasts on purpose. The city's buildings and ground are merged, instanced and culled into chunks, so a mesh raycast would be slow and unreliable. This plan uses the game's own data instead.
- **The data a shot can hit:**
  - the ground: `cm.getGroundHeight(x, z, mode)`;
  - static colliders (buildings and the like): `cm.nearColliders(x, z, r)` in `controllers.js:2494`, each `{ minX, maxX, minZ, maxZ, minY, maxY, polygon? }`, indexed in 48 m cells, with the exact outline checked by `polygonContains` from `building-collision.js`.
- **Not hittable yet:** trees, signs and poles (`obstacles`), cars, and people. Shots pass through them in step 2. Steps 4 and 5 need the same hit test for harvesting, so they'll extend it.
- **Splat pooling already has a pattern.** `skid-effects.js` draws up to 1,600 tire marks as one `InstancedMesh` with a per-instance attribute, a ring-buffer cursor, `transparent` and `depthWrite: false`. Splats use the same shape.
- **Left-drag already orbits the camera** (`cameras.js:98`). A shot must be a click, not the end of a drag.
- **Step 1 bug fixed on the way:** the wheel used to change the tool and also zoom the camera, because `cameras.js` has its own wheel handler on the canvas. Fixed in commit `101d598` by handling the wheel in the capture phase. It is untested in a browser, so AC1 covers it.

## Work
1. **`Web/js/paintball.js`** (new), three parts:
   - `castWorldRay(cm, origin, dir, maxDist, minDist)` returns `{ point, normal, kind, dist }` or `null`. `kind` is `'ground'`, `'wall'` or `'roof'`.
     - Gather colliders once with `nearColliders` around the ray's midpoint, with `r` covering the whole ray.
     - March in 0.5 m steps. At each step, hit if the point is below the ground, or inside a collider's Y range and outline (`polygonContains`).
     - Refine the crossing with 6 bisection steps (about 1 cm).
     - Normal: ground uses the height gradient; a roof is straight up; a wall uses the outward normal of the polygon edge the ray crossed.
   - `class SplatPool`: one `InstancedMesh` of 400 quads, `transparent`, `depthWrite: false`, per-instance color and size, a ring-buffer cursor that recycles the oldest, and `frustumCulled = false`.
   - The splat look: one shared TSL material. Alpha comes from a radial blob (a noisy circle edge) plus 4 to 6 small satellite drops placed from a per-instance random seed. No texture files.
2. **`Web/js/build-mode.js`**:
   - Take `scene` and `cm` in the constructor (`main.js` passes them).
   - Add a **click detector**: `pointerdown` then `pointerup` on the canvas counts as a click only if the pointer moved less than 5 px and the press lasted under 300 ms. Otherwise it was an orbit drag. It listens in the capture phase and never calls `preventDefault`, so orbiting is untouched.
   - On a click with the Gun tool selected: build `aimRay()`, cast it, and add a splat.
   - Fire rate limit: one shot per 0.25 s.
3. **`Web/js/main.js`**: pass `scene` and `cm` to `BuildMode`. Update the Gun hint to include `Click` → `Fire`.
4. **Placement details** (to avoid flicker): lift each splat 2 cm off the surface along its normal, give it a random spin, and size it 0.6 to 1.0 m.

## Decisions to confirm
- **Hitscan, not a flying ball.** The shot lands the same frame, so there's no projectile code. A visible flying ball can be a polish step. Alternative: simulate a projectile with gravity, more work and not needed for the splatter.
- **Start the ray at the player, not the camera.** In third person the camera is behind the player, so a ray from the camera could hit a wall behind the player. Starting `minDist` at the camera-to-player distance prevents that. It means a shot can't hit anything between the camera and the player.
- **Max range 120 m.** A longer range costs more marching and isn't visible anyway.
- **Splats stay when you leave Build Mode** and are cleared only by reloading, matching the design doc's "nothing persists".

## Acceptance criteria
Test on desktop Chrome in Build Mode, on foot, with the Gun tool unless it says otherwise.

**Firing**
- **AC1.** One wheel notch changes the tool and does not change the camera zoom (compare `cameraSystem.zoomMultiplier` before and after).
- **AC2.** A left click (under 5 px of movement and under 300 ms) with the Gun tool and the crosshair on the road creates one maize splat under the crosshair within one frame, within 0.3 m of where the crosshair points on the ground.
- **AC3.** A left-drag of more than 5 px orbits the camera as before and creates no splat. Releasing the drag creates no splat either.
- **AC4.** With the Pickaxe or Build tool selected, clicking creates no splat.
- **AC5.** Outside Build Mode, clicking creates no splat.
- **AC6.** Holding the mouse still without releasing for over 300 ms and then releasing creates no splat.
- **AC7.** Clicks faster than one per 0.25 s are limited: 10 clicks in 1 s create at most 5 splats.

**Where it lands**
- **AC8.** A shot at a building wall leaves a splat flat on the wall, facing out, with no visible gap and no flicker while walking around it.
- **AC9.** A shot at a roof or a flat area leaves a splat lying flat. A shot on a slope lies along the slope.
- **AC10.** A shot at the sky or beyond 120 m creates no splat and no error.
- **AC11.** A shot at a tree, car or person passes through it and lands on whatever is behind it, or nothing. (This is a known step 2 limit.)
- **AC12.** A shot cannot land behind the player's own back: with the camera behind a wall that the player stands in front of, the splat lands in front of the player.

**The pool**
- **AC13.** After 401 shots, the first splat is gone and 400 are visible. Total splat draws stay at one.
- **AC14.** Splats stay put while the player walks, drives or leaves Build Mode, and are still there when re-entering the mode.
- **AC15.** Reloading the page clears all splats.

**Nothing else changes**
- **AC16.** Idle frame rate with 400 splats on screen is within 5% of the same view with none, using the `[frame]` log lines.
- **AC17.** A shot costs under 2 ms of main-thread time, measured in the browser with `performance.now()` around the cast, in a dense downtown block.
- **AC18.** Golf, fishing and step 1's checks still pass.
- **AC19.** No new console errors or warnings, and `Assets/Tools/check-js.sh` reports no `FAILED` lines.

## Risks
1. **The wall normal.** The polygon edge test has to find the right edge when the ray crosses near a corner or into a courtyard. If it flickers, fall back to the direction from the ray back toward the player.
2. **Z-fighting on walls.** If the 2 cm lift isn't enough at long range, scale the lift with distance.
3. **Colliders aren't every building.** Houses and some details may have only a coarse box or none, so a splat could float or sink on those. Check on a few streets before calling AC8 done.

## Not in this step
Different guns, colors, fire rates, spread or splash sizes (step 3); hitting trees, cars or people; sound, a muzzle effect, a flying ball or a recoil; ammo; and a way to clear paint.
