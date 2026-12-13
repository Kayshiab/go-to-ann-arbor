# Campus Tour Quest

## Player experience
Add an optional, self-guided tour of three existing campus landmarks: Michigan
Union, the Diag, and Burton Memorial Tower, in that order. The player starts the
tour from a visible Campus Tour control, travels through the city, and checks in
at each stop. A compact quest card shows the current destination, straight-line
distance, and progress. Finishing the third stop displays a completion message
and an option to replay.

## Smallest complete version
- A start screen names the three stops and explains the controls.
- Only the current stop can be checked in. The check-in button becomes available
  within a small arrival radius, while on foot and near ground level.
- Each successful check-in advances exactly once and displays a short landmark
  description drawn from existing game content; no external API is required.
- Players may travel between stops using existing transport and navigation.
  The card gives a compass direction and distance; it does not promise a safe
  walking route through buildings or across roads.
- Players can cancel, restart, and replay. Progress survives a page reload using
  the game's existing save/load mechanism, subject to browser storage availability.
- Scope is one tour for the primary player. NPC dialogue, inventory, rewards,
  multiplayer quest synchronization, and custom map art are outside this version.

## Implementation plan
Keep quest state and arrival checks separate from the DOM so the ordered flow can
be tested without loading the 3D city. Add a small UI module and scoped stylesheet,
then integrate its update with main.js using the primary controller's position and
travel mode. Use the existing coordinate frame (one unit is one metre, east is +x,
south is +z). Place check-in areas on accessible ground outside building footprints,
and verify them in the running city. Reuse existing landmark and teleport data
where appropriate. Clean up listeners on hot reload and respect the game's HUD
visibility. Save only a versioned quest status and stop index; invalid saved data
must fall back to an unstarted tour.

## Acceptance checks
1. Starting the tour shows Michigan Union and 0/3 completed.
2. Check-in is unavailable when far away, inside a vehicle, or high above a stop.
3. Visiting the Diag or Burton before the Union does not advance the tour.
4. Checking in at the correct stop advances once, even after repeated clicks.
5. Union → Diag → Burton produces 3/3 and a completion screen.
6. Reloading resumes active or completed progress; malformed storage is harmless.
7. Cancel and replay reset progression consistently; keyboard and touch controls
   remain usable, and the quest panel fits a narrow screen.
8. Existing movement, map, teleport, golf, and fishing still work.

## Risks and validation
The baseline city takes time to build and compile shaders. Test quest logic
independently, then verify real arrival points and panel placement in the browser.
Building collisions can make a landmark's centre inaccessible, so use an outdoor
check-in point rather than its centre. Keep the feature independent of optional
network feeds and avoid introducing any new runtime dependency.
