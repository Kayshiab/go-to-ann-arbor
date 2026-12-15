## 1. What the document is trying to accomplish

The document specifies an optional quest feature for Go To Ann Arbor. It aims to give players short goals tied to existing city landmarks, with two quest types:

- **Visit:** bring the primary player within 30 world units of a landmark.
- **Photo:** frame a landmark in the game camera and press the photo control. The game checks projected framing, not the photo’s pixels; players can also mark the quest done themselves.

It describes the user interface, quest selection and persistence rules, camera-based photo check, and integration with the game loop.

## 2. How the system currently works as it relates to this feature

The referenced files show a browser game with a Three.js WebGPU renderer and a 3D city. `city-config.js` defines `LANDMARKS` as objects with `id`, `name`, `short`, `x`, and `z`; it includes the landmark IDs named in the quest plan. `main.js` imports `LANDMARKS` and `groundHeight`, creates the renderer and camera system, and updates the active controller during the game loop. The active entity has a position, and the primary camera is available as `cameraSystem.camera`.

The page already has a top-right toolbar with a video-record button, a map button, and a HUD toggle. The full map and minimized HUD are existing states, and the video recorder is wired in `main.js`. The existing game snapshot restores player, camera, map, and HUD state across runtime reinitialization.

The current files do **not** contain a quest button or panel, quest manager, quest storage, photo shutter, or quest verification flow. The proposed `Web/js/quests.js` is new.

## 3. What changes the feature will introduce

- **UI:** Add a Quest button and accessible, non-modal panel below the toolbar. The panel will show empty, active, verified, or self-reported state and expose the corresponding actions. It announces status, supports Escape/Close, and restores focus to Quest when dismissed.
- **Quest selection and state:** Define ten quests from the listed landmark IDs: visits to Burton, Gallup, Stadium, the Diag, and the Arb; photos of Burton, Hill, Stadium, the Union, and Yost. Select uniformly while avoiding IDs already used in the cycle and immediate repetition across cycles. Skip consumes the current quest and selects another. State is stored in local storage; failures fall back to memory for the tab. Quest state survives game reset, but tabs do not synchronize.
- **Visit verification:** On updates, check the primary player’s finite x/z coordinates against the active visit target. A horizontal distance of 30 or less completes it. Any player mode or teleport counts; split-screen uses player one’s left viewport.
- **Photo verification:** At shutter click, snapshot the active quest instance and primary camera matrices, call `canvas.toBlob`, and project a point ten units above the target’s ground height. Accept only finite projected coordinates in front of the camera and within view bounds. Discard the transient PNG without pixel inspection. Occlusion is ignored, so self-report remains available. Capture or framing failure leaves the quest active with a status message; a pending shutter is disabled.
- **Game integration:** Add `Web/js/quests.js` to manage rules, UI actions, persistence, and photo checks. In `main.js`, create and update that manager using landmarks, ground height, player position, camera, canvas, and notice function. Close it on HUD/map changes and destroy it before game reinitialization. Missing UI or unavailable targets disable quests while gameplay continues.

Some implementation details remain unspecified: how the split-screen viewport maps the primary camera projection to the captured canvas; how camera matrices are refreshed before projection; what “in front” means for the renderer’s clip-depth convention; what happens if no quest can be drawn after completion; and how a new photo button is added since the referenced markup contains video recording but no shutter.
