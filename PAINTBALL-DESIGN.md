# Open-world foam blaster

## Player experience

Equip the Nerf-style foam blaster from the city toolbar or press **P** while walking. The view switches to first person. Use WASD to move relative to the view, drag to aim, and click, tap, or press **J** to launch a bright foam ball from the muzzle. Press **R** or use **Reload** to refill the six-ball magazine.

The ball is visible during flight. It drops under gravity, bounces off solid scenery, and can settle on the ground before disappearing. Stowing the blaster restores the previous camera and walking controls. Switching to a vehicle stows it automatically.

## Implementation and checks

Use the existing first-person movement and render the toy blaster in perspective. Spawn each ball immediately and move it through the 3D world in short steps, checking only the distance it travels each step. Bounce from the city's collision shapes and ground surfaces. Keep a bounded number of balls and retire them after a short lifetime. The balls leave the scenery and other city characters unaffected.

In Chrome, equip on foot, verify that dragging aims without firing, and watch a ball launch, fall, and bounce. Check wall and ground collision, reload behavior, and automatic stowing on a vehicle switch. Exercise flight, collision, and lifetime with deterministic checks as well.
