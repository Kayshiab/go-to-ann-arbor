# Bird Mode implementation plan

Bird Mode turns the player into an adult American bald eagle. The player can flap, glide, bank across Ann Arbor, and switch between a chase camera and a live view looking straight down. The first release supports the primary player on keyboard, controller, and touch, including while a second player uses split screen.

## What the repo provides

- [main.js](Web/js/main.js) wires travel buttons, mode changes, input hints, map interactions, the render loop, and Lamp snapshots. Its `travelBy` can send players to a mode's fixed start. Eagle flight should begin where the player is.
- [controllers.js](Web/js/controllers.js) manages active entities and terrain and building queries. Its `setMode` treats non-person modes as rides, while helicopter movement and teleport impose aircraft-specific rules. An eagle should be an active entity with its own movement and transition rules.
- [animal-birds.js](Web/js/animal-birds.js) already builds skinned birds, including a red-tailed hawk, and exposes flap, fold, and glide poses. Use its rig and feather materials for the playable eagle.
- [cameras.js](Web/js/cameras.js) provides follow presets and a separate landmark flyover. The eagle views should follow the actual player entity. [far-city.js](Web/js/far-city.js), [terrain.js](Web/js/terrain.js), and [scene-culling.js](Web/js/scene-culling.js) supply the city and terrain from altitude.

## Player experience

Add a **Bird** choice to the desktop travel selector and touch menu, and include it in Player 1's controller travel cycle. Keep **Fly** for existing aircraft. On selection, spawn the eagle near the current player position and heading, with a short assisted launch into the chase view. The on-screen hint lists the active controls and shows altitude above terrain.

| Action | Keyboard | Controller | Touch |
| --- | --- | --- | --- |
| Turn and bank | A / D | Left stick horizontal | Flight stick horizontal |
| Flap or slow into a glide | W / S | Left stick vertical | Flight stick vertical |
| Climb / descend | Space / Shift | Right / left trigger | Up / down buttons |
| Switch chase and overhead views | Existing camera control | Existing camera cycle | Camera menu |
| Return to human | Existing get-out action | Existing get-out button | Return button |

Neutral input maintains a gentle forward glide. Descending gains speed, climbing trades speed for height, and flapping restores it. Use an assisted minimum speed and ceiling for sightseeing. Start tuning around 8–30 m/s and a 450 m ceiling above local terrain, subject to loaded world coverage and performance.

Return the player to their departure point, resolved to a safe walkable surface. This makes returning predictable from any altitude and keeps Bird Mode from becoming an accidental teleport. For entry from a vehicle, use the existing dismount behavior to obtain a safe departure point when stationary. Reject entry during an unsafe dismount, such as freefall or flight in an airborne aircraft, with a short hint. Confirm return behavior in the UI with **Return to departure point**.

## Build sequence

1. **Add the eagle model.** Add a bald eagle species to the existing bird rig with a roughly 2 m wingspan, broad wings with separated outer feathers, dark body, white head and tail, and yellow hooked bill. Create one player mesh with independent pose state. Drive flap phase, wing tuck, and glide pose from flight state. Keep mesh tilt separate from flight heading and dispose of its owned resources on teardown.
2. **Add flight and transitions.** Create `Web/js/eagle-flight.js` for movement and pose updates. Register the eagle with the primary controller manager and dispatch its update using normalized input and bounded time steps. Give enter and exit explicit controller paths so the eagle never enters `person.riding` or vehicle parking and ejection logic. Record the departure pose after any dismount. Reuse terrain height and solid geometry queries, sample along the movement segment to prevent tunneling, and cancel or deflect blocked movement. Guard assisted launch against low roofs and bridges. Constrain flight to supported map bounds and use water level where it sits above terrain. At sparse collision coverage, keep a conservative clearance floor. Verify the actual altitude limit against the renderer and terrain.
3. **Add camera views.** Use an eagle chase preset with a body-scale offset, damped position, and a stable horizon through banking. Add a perspective overhead preset looking vertically down with north at the top and distance controlled by the existing zoom. Keep its orientation stable by setting an explicit up direction at vertical pitch. Reset camera smoothing on launch, return, and relocation. Restore the previous camera and zoom on leaving Bird Mode. Keep camera controls and the map marker following the eagle in either view.
4. **Wire user controls and state.** Update [index.html](Web/index.html), [gamepad-controls.js](Web/js/gamepad-controls.js), [touch-controls.js](Web/js/touch-controls.js), and the mode, camera, and hint handlers in main.js. Route any travel selection made while flying through eagle exit before selecting the requested mode. Clear held input across transitions and full map open/close. Map destinations that relocate the eagle should use the same air spawn validation and retain the original departure point. Keep the second player's travel list as it is and adapt the primary gamepad cycle accordingly.
5. **Handle reload and rendering.** Add an optional Bird Mode payload to the version 2 Lamp snapshot with departure pose and eagle flight state. Restore validated values through the eagle-specific path, and fall back to safe on-foot state when the payload is invalid. Clear it on game reset. Audit active-mode consumers for assumptions about vehicles, including HUD, wildlife reactions, audio, and traffic. At altitude, compare the visible ground footprint to the city and ground streaming coverage before changing the streaming radius. Prefer the existing coarse city and terrain where available, and tune ceiling and zoom on desktop and Xbox quality tiers before expanding detailed rendering.

## Acceptance checks

- Launch downtown and near the Huron River. The player sees the bald eagle animate and can climb, bank, glide, and descend. Check that the eagle clears terrain, water, roofs, and bridges and stays within map bounds.
- Fly over downtown, the river, and the map outskirts in both camera views. The overhead camera looks vertically down and remains steady through turns. The city stays readable at maximum altitude and zoom without persistent holes or rendering stalls. Compare frame time and streaming against the helicopter at comparable altitude.
- Exercise keyboard, controller, and touch entry, flight, camera switching, and return. Check map relocation, camera restoration, vehicle-to-eagle entry, unsafe entry, and ordinary walking and aircraft behavior after exit.
- Reload a Lamp snapshot midflight and load an older snapshot without eagle data. Check reset and Player 1 flight alongside Player 2 driving in split screen. Serve `Web/` for the browser pass and repeat the controller and aerial rendering checks on the Xbox tier.
