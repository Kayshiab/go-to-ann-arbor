## 1. What the document is trying to accomplish

The document proposes optional, lightweight quests for the existing 3D city game. A quest gives the player a destination or activity to try, such as visiting Burton Tower, reaching the Huron River, or framing the Big House in the game view.

The plan uses authored quests tied to existing game landmarks and state. Visiting can be checked from player position; photo quests can be checked from the target’s location and the camera view when the player presses an in-game shutter. Since those checks cannot establish every aspect of completion, every quest also has a “Mark done” option. The document says captures are transient and discarded, and quest state is kept in browser storage without an account or server.

## 2. How the system currently works as it relates to this feature

The game runs in the browser with a Three.js renderer and an existing HUD. The toolbar in `Web/index.html` contains time, teleport, map, recording, sound, quality, reset, and HUD controls. It has camera controls elsewhere in the HUD, but no quest button or quest panel is present in the inspected markup.

`Web/js/main.js` imports `LANDMARKS` and `TELEPORT_LOCATIONS` from `Web/js/city-config.js`. The landmark entries include IDs and x/z coordinates for places such as the Big House, Burton Tower, and Gallup Park. The teleport configuration includes authored positions and camera headings for some destinations. The game loop updates the active controller and camera, and other UI code uses the active entity’s position when available, falling back to the camera position.

The existing record control is for video recording. `Web/js/recorder.js` uses `canvas.captureStream(60)` and `MediaRecorder`; the quest proposal describes a separate, transient still capture check, but does not explain how it will interact with the recorder or renderer.

## 3. What changes the feature will introduce

- `Web/index.html` will gain a Quest toolbar button and a compact panel with controls to draw a quest, take a photo, mark it done, skip it, and continue after completion.
- `Web/css/style.css` will style the panel and its active and completed states for desktop and touch layouts.
- A new `Web/js/quests.js` will hold the authored quest pool and lifecycle. It will persist the active quest in local storage, fall back to in-memory state if storage is unavailable, check visit radius and target framing, and discard transient photo captures.
- `Web/js/main.js` will create the quest manager, provide it with landmark and teleport data, supply active player position and camera state during the game loop, provide the renderer canvas for the photo action, and update quest state on completion or skip.

## Unclear or unexplained

The document does not specify the authored quest list, how quests are selected or whether repeats are prevented, the visit radius, or how a target’s location is projected into the camera view and what counts as “in frame.” It also does not define which player position to use in split-screen or unusual camera modes, or whether arrival at a location can complete a quest immediately.

The panel’s exact state transitions are only partly described: “After completion, the panel asks whether to draw again,” but it is unclear how a completed quest is represented or when it stops being active. The document also does not specify what happens to completion history, skipped quests, or a stored quest whose landmark ID is no longer valid. The referenced files do not establish these quest-specific behaviors.
