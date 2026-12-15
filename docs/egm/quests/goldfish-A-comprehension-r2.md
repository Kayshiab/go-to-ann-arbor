## 1. What the document is trying to accomplish

The design adds optional, self-contained quests to the 3D city game. A player can choose a goal involving a landmark, and the game verifies visits or photo framing when it can. Players can mark a quest done themselves when the game cannot reliably verify it.

The proposed pool contains ten quests: five visits to `burton`, `gallup`, `stadium`, `diag`, or `arb`, and five photos framing `burton`, `hill`, `stadium`, `union`, or `yost`.

## 2. How the system currently works as it relates to this feature

The referenced page already has a 3D canvas, HUD controls, a video-recording button, a reset control, and a clean-view control. The recording button records video; the design proposes a separate, photo-only shutter for quests. The page also has camera and teleport controls.

`main.js` imports `LANDMARKS` and `groundHeight` from other modules and runs the game’s renderer, controllers, camera, and frame loop. The design proposes passing the primary player and camera into the quest manager each frame. The referenced files do not establish that the current game already has quest logic or photo capture for quests.

`landmarks.js` builds landmark geometry and imports terrain and other city modules. The design refers to entries in `LANDMARKS`, but the inspected `landmarks.js` excerpt does not show the `LANDMARKS` data definition or its shape. The target IDs, ground-anchor representation, and how the manager should look up an entry therefore cannot be confirmed from that file alone.

The page and styles include HUD-related elements and split-screen styling. The design says the panel should follow HUD visibility and that the first player owns quests, but does not specify how the panel behaves when HUD visibility changes or how “primary player” is selected in split-screen.

## 3. What changes will the feature introduce

- **Interface:** Add a Quest button and accessible panel with Get quest, a photo-only shutter, Mark done, Skip, Another quest, and Close. Escape dismisses the panel; the Quest button toggles it.
- **Quest selection and progression:** Draw quests uniformly without repeats within a cycle. Completing or skipping a quest marks it used; Skip immediately draws a replacement. After all ten are used, start another cycle without immediately repeating the last quest.
- **Verification:** A visit completes when the primary player is within 30 horizontal game meters of the target; teleporting into range counts. A photo completes when the target’s ground anchor projects inside the primary camera’s viewport. Occlusion and image pixels are ignored, and the design keeps manual completion available.
- **Persistence and failures:** Store `{currentQuestId, status, usedQuestIds}` under `go-to-ann-arbor:quests:v1`. On reload, restore valid state, filter invalid IDs, and reset malformed data to an empty quest. If storage fails, keep state in memory for the tab; reload then starts empty. If photo capture fails, manual completion remains available. Quest state is independent of game reset, and tabs do not synchronize.
- **Integration:** Add `Web/js/quests.js` with `createQuestManager({panel, landmarks, groundHeight})`, returning `update(playerPosition, camera)` and `takePhoto(canvas, camera)`. In `main.js`, create the manager after renderer, controller, and camera setup; update it each frame after player and camera updates; and route the new shutter to the renderer canvas and primary camera.
- **Presentation:** Style the panel and its desktop and touch layouts to match the HUD.

Some implementation details remain unspecified: the quest descriptions and exact UI states, the meaning of each quest’s “photo” action beyond framing, the contents and identifier structure of `LANDMARKS`, what its “ground anchor” is, how uniform selection and cycle state are represented, and what status values are valid in persisted data. The design says the capture is transient and discarded, but does not explain how capture output is used or whether a capture is needed at all for the described viewport check.
