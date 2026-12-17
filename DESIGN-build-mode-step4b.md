# Step 4b: Hands hold the tool

Companion to `DESIGN-build-mode.md` and the step 1 to 4 specs. After this step, the character in Build Mode grips the pickaxe and the gun with both hands, and the legs keep walking and running. The tool moves with the hands during a swing and a kick. Step 4 left the tool floating beside the body, and this step closes that gap.

## Findings from the code
- **The arm solver exists.** `PersonRig.limb(upper, lower, root, target, l1, l2, pole, front, tilt)` in `pedestrians.js:2052` is a two-bone solver. `perch()` (`pedestrians.js:2663`) uses it for each arm: it finds the shoulder with `jointFrom(BONE.CHEST, LIMB.upperArm[i], qChest, chest, out)` and calls `limb(..., UPPER_ARM * s, (FOREARM + 0.07) * s, pole, fwd, side * ARM_BIND_ABDUCTION)`. Golf already passes both hands as `p.hands` to put them on a club grip, so "two hands on one stick" works on this rig.
- **But golf and fishing stand still.** They call `perch()` instead of the walking `update()` (`controllers.js:3221`), so the whole body is posed. Build Mode must keep the walk, so it needs a new method that runs **after** `update()` and rewrites only the four arm bones.
- **The chest has to be read back.** `update()` → `solve()` writes the chest bone into `this.pose` (8 floats per bone: quaternion, then position, then scale, through `writeBone`). The new method reads the chest's quaternion and position from there, the way `headTransform()` reads the head, then finds the shoulders with `jointFrom`.
- **Frame order.** `main.js:3535` runs `build.update()` before `controllerManager.update()` (`main.js:3542`), which moves the player and then poses the rig (`controllers.js:3227`). If the tool is placed in `build.update()`, it lags the body by one frame. The tool has to be placed after the rig is posed.
- **The rig and the tool share one frame.** `held-items.js` places the tool from `p.position` and `p.heading` with `HAND = [-0.28, 1.0, 0.25]`. The grip points are defined in the same frame, so the tool and the hands can't drift apart.

## Work
1. **`Web/js/pedestrians.js`**: add `PersonRig.hold(grips, weight)`.
   - `grips`: two world-space points, `[right, left]`, or `null` for a hand that stays as walked.
   - It reads the chest from `this.pose`, gets each shoulder with `jointFrom`, and calls `limb` with the pole `perch` uses (elbows out and down) to put each hand on its grip.
   - `weight` (0 to 1) blends from the walking hand to the grip: the target is `lerp(walkingHand, grip, weight)`, where the walking hand is read back from the forearm bone `update()` just wrote. At 0 it does nothing.
   - It changes no other bone. Legs, chest and head stay as walked.
2. **`Web/js/held-items.js`**:
   - Each tool gets two grip points in its own frame: the **pickaxe**, right hand near the end of the handle and left hand 25 cm up the handle; the **gun**, right hand on the grip and left hand under the barrel.
   - Move the tool's rest position from the hip to in front of the chest (two-handed ready pose), tuned by eye.
   - `grips(out)` returns the two grip points in world space after the swing or kick is applied, so the hands follow the animation.
   - A `weight` that eases from 0 to 1 over 0.2 s when a tool appears, and back to 0 when it goes away (Build tool, leaving the mode). The tool hides once the weight is 0.
   - Split `update()` into `update(dt, ...)` (state and animation, called as now) and `place(p)` (position the meshes and work out the grips, called after the rig is posed).
3. **`Web/js/controllers.js`** (around line 3227): after `p.rig.update(...)` for the walking body, if `p.hold` is set, call `held.place(p)` and then `p.rig.hold(grips, weight)`. This is the only change here. Golf, fishing, sitting, swimming, falling and vehicles never reach it.
4. **`Web/js/build-mode.js`**: set `p.hold = this.held` while the mode is on and clear it on `quit()` / `stop()`.

## Decisions to confirm
- **Both hands on every tool.** A Fortnite-style hold is two-handed for the pickaxe and the guns. Alternative: right hand only, left arm keeps swinging. That is simpler but looks odd with a long-gun shape.
- **The arms stop swinging while walking and running.** The hands are on the tool, so the arms can't swing. The chest still sways with the walk, so the tool bobs a little. That's intended.
- **Hook through `controllers.js`, not `main.js`.** It's the only place that knows the rig was just posed for walking. It's a 3-line change.
- **No aim pitch on the arms.** The gun already turns with the camera's yaw and pitch (step 4). If the hands follow the grips, the arms raise and lower with the aim for free. If that looks wrong when aiming steeply up or down, clamp the gun's pitch to ±35°.

## Acceptance criteria
Test on desktop Chrome in Build Mode, on foot, in the third-person camera unless it says otherwise.

**Grip**
- **AC1.** With the Gun tool, standing still, the right hand is on the gun's grip and the left hand is under the barrel. Each hand is within 5 cm of its grip point (log the distance from the rig's hand joint to the grip).
- **AC2.** With the Pickaxe, both hands are on the handle, right below left, within 5 cm of their grip points.
- **AC3.** `[` and `]` change the gun's color and the hands stay on it.

**Movement**
- **AC4.** Walking, running and turning in place, the legs animate as before and the hands stay on the tool (within 5 cm) every frame. The arms don't swing.
- **AC5.** A swing moves the pickaxe and both hands together through the arc and back. A shot's kick moves the gun and the hands together. No hand leaves its grip by more than 5 cm during either.
- **AC6.** Aiming the camera up and down with the gun, the arms follow the gun and the elbows never bend backwards or flip.

**Blend**
- **AC7.** Entering Build Mode, switching to the Build tool, and leaving the mode each blend the arms over about 0.2 s, with no one-frame snap. With the Build tool selected, or outside Build Mode, the arms swing as normal.
- **AC8.** Changing between Gun and Pickaxe moves the hands to the new grips without a snap.

**Nothing else changes**
- **AC9.** Getting in a vehicle, teleporting, golf, fishing, sitting, swimming and falling over in Build Mode or right after leaving it all pose the body as before. No arm is left stuck in the hold pose.
- **AC10.** Pedestrians (other people) are unaffected.
- **AC11.** Step 1 to 4 checks still hold: shots land under the crosshair, the pickaxe chops trees, the HUD and keys are unchanged.
- **AC12.** No new console errors. `Assets/Tools/check-js.sh` reports no `FAILED` lines. `hold()` costs under 0.1 ms a frame.

## Risks
1. **Reach.** If a grip is farther than the arm can reach (the arm is `UPPER_ARM + FOREARM + 0.07`, scaled by `s`), `limb` straightens the arm and the hand stops short. The rest position must keep both grips within reach, including at the top of the swing.
2. **Bone roll.** `limb`'s `front` vector sets the forearm's twist. A wrong `front` makes the wrists look twisted. Start from the values `perch` uses.
3. **First person.** The first-person camera may sit inside the chest where the hands now are, so the tool could fill the view. Check it (step 4's AC15) and push the rest pose lower or hide the body's arms in first person if needed.
4. **One rig, two places.** The split-screen second player has its own rig and `cm`. Only the player in Build Mode should get `p.hold`.

## Not in this step
Finger poses (the hand mesh has no fingers), a held piece for the Build tool (step 6), aim-down-sights, recoil on the body, and reload animations.
