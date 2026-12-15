## 1. What the document is trying to accomplish

The document proposes optional quests that give players short goals in the existing 3D city. It defines ten fixed quests: five ask the player to visit a landmark, and five ask them to frame a landmark in the game camera. Visits can be verified from player position; photo framing is checked by projecting a landmark point into the camera view. Because the framing check does not detect occlusion or inspect the captured image, players can also mark a photo quest done themselves.

## 2. How the system currently works

The referenced files show a browser game built around a Three.js renderer and a frame loop in `Web/js/main.js`. `Web/js/city-config.js` defines and exports `LANDMARKS`, whose entries have IDs and world coordinates (`x`, `z`). Some landmarks are assembled from geographic data; other entries are added directly.

The game already has a top-right toolbar in `Web/index.html`, with controls for teleporting, the map, video recording, sound, reset, and HUD visibility. The HUD can be minimized, and split-screen has a first player and a second player with separate cameras. The existing video recorder uses `canvas.captureStream()`; the design describes a separate, photo-only shutter using `canvas.toBlob()`.

The referenced files contain no quest manager or quest UI. The plan does not reference a current quest-related state, storage format, photo shutter, or quest verification flow.

## 3. What changes the feature will introduce

- **UI:** Add a Quest button and accessible, non-modal panel to `Web/index.html`. The panel starts empty, and its controls depend on whether a quest is active or complete. It announces status, supports Escape and Close, and restores focus to the Quest button when dismissed.
- **Quest definitions and state:** Add `Web/js/quests.js` with the ten specified quest IDs and their landmark targets. It will choose unused quests uniformly, track completion and skips through a cycle, and persist `{currentQuestId, status, usedQuestIds}` in local storage under `go-to-ann-arbor:quests:v1`. Invalid or inconsistent stored state resets to empty; storage failure falls back to in-memory state for the tab. Quest state survives game reset, but tabs do not synchronize.
- **Verification:** A visit completes when the primary player is within 30 horizontal game meters of the target during an update; teleporting into range counts. For photo quests, the shutter captures a transient PNG with `canvas.toBlob`, then checks whether the landmark anchor `(x, groundHeight(x,z) + 10, z)` projects within the primary camera’s clip bounds. The image is discarded without pixel inspection. Occlusion is ignored, so self-report remains available. A null capture or failed framing leaves the quest active and announces the result.
- **Game integration:** `Web/js/main.js` will create the quest manager using `LANDMARKS` and `groundHeight`, check active visit quests after player and camera updates, and route the shutter through the renderer canvas and primary camera. In split-screen, the first player owns quests. If there are no valid landmark targets, quests are disabled and unavailability is announced.
- **Styling and HUD behavior:** Add panel styling in `Web/css/style.css`; the panel follows the existing HUD visibility. The shutter is separate from video recording and does not stop it.

Some implementation details remain unspecified in the design: how landmark anchors are matched to targets when `LANDMARKS` contains duplicate or missing IDs, exact quest/status text, the persisted state rules after skip or cycle restart, and how a restored quest is handled if its target is no longer available.
