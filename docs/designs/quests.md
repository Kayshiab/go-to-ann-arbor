# Quests

## 1. Problem

Go To Ann Arbor lets players explore a detailed 3D city, but offers few prompts to help them choose where to go or what to try. Optional quests can turn existing landmarks into quick goals. The game should verify clear in-game actions and let players self-report when it cannot.

## 2. Technical Plan

The top-right Quest button toggles a panel. Ten quests target `LANDMARKS`: visits `burton`, `gallup`, `stadium`, `diag`, `arb`; photos `burton`, `hill`, `stadium`, `union`, `yost`. IDs are `visit-<landmarkId>` or `photo-<landmarkId>`.

Show a cumulative **Quest Score** in the panel. Each completed quest, verified or self-reported, adds 100 points plus a speed bonus of `max(0, 60 - floor(elapsedSeconds))`. Time starts when a quest is drawn, includes time while the panel is closed or the game is reloaded, and stops when the quest is completed. Skips add no points; the replacement quest starts a fresh timer.

`activeStartedAt` is a Unix epoch timestamp in milliseconds. If quest-selection fields are inconsistent or a restored target is unavailable, clear the active quest and used IDs but preserve a valid cumulative score; malformed JSON or an invalid score resets the score to zero.

Quest selection starts only when the player presses Get quest; a fresh visit never draws one automatically. Draw uniformly from the immutable, page-load eligible pool, excluding ordered `usedQuestIds` (completed/skipped IDs plus the previous cycle’s last ID when needed to prevent an immediate repeat). The active ID enters the list only on completion or skip. Skip marks it used and immediately draws a replacement. On exhaustion, reset the list to the last completed/skipped ID and draw another; if it is the only eligible quest, clear the list and repeat it. Repeated draws are new quest instances, even when the ID is the same. If the pool is empty at page load, stay empty, disable Quest, and announce “No quests available.” Build the pool from configured entries with a unique ID, nonempty `name`, finite x/z, and finite `groundHeight(x,z)`; exceptions or missing targets omit those quests while retaining eligible ones. This pool is fixed until reload. If a restored current quest is unavailable, reset the whole saved state to empty and remove unavailable IDs from the usable pool. A visit completes on the first update with finite player x/z and `hypot(dx,dz) <= 30` from target x/z. Vertical position is deliberately ignored; any primary-player mode or teleport counts. In split-screen, the primary player and camera are player one (left viewport).

For an unavailable restored target, “reset to empty” refers to quest selection state; a valid cumulative score is preserved.

The panel has a distinct “Take photo” shutter; it does not use the video-record button. Clicking queues a capture for the next completed game frame. After the normal renderer finishes that frame (including split-screen composition), snapshot the primary camera’s world/projection matrices and canvas dimensions, then call `canvas.toBlob` for a transient PNG. This pairs the rendered image with its camera state without rendering outside the game pipeline. Test anchor `(x, groundHeight(x,z)+10, z)` against the primary camera’s frustum using Three.js `Frustum.setFromProjectionMatrix` with that camera’s coordinate-system and reversed-depth settings; a point outside the finite near/far frustum, including behind the camera, fails with “Move the target into view.” This checks player one’s view only; the captured canvas remains the full split-screen image, with no crop or pixel inspection. Verify only if capture succeeds, framing passes, and the captured generation token still matches the current active instance. Every new draw gets a new token, including a repeated ID. Discard the blob. Occlusion is ignored, so Mark done remains available. Null/throwing/missing `toBlob`, a null result, or no callback within five seconds leaves the quest active and announces “Photo capture failed.” On timeout, re-enable the shutter and invalidate that capture nonce; ignore duplicate or late callbacks, including after a later capture starts. Skip, completion by any route, another quest action, panel close, HUD/map, reset, or destroy invalidates pending work. A later camera/viewport change does not alter the camera snapshot paired with the rendered capture frame. Photo capture does not stop video recording.

States are empty, active, verified, or self-reported. Get quest appears when empty; Take photo, Mark done, and Skip when active; Another quest appears after completion and keeps the completed result visible until pressed. Pressing it draws the next active quest, or shows the empty state with “No quests available” and disables Quest if the pool is empty. Use `LANDMARKS.name` in `Visit <name>` or `Frame <name> in a photo`. A polite live region announces “Quest verified,” “Marked done by you,” “Move the target into view,” “Photo capture failed,” “Quest state is temporary for this tab,” or “No quests available.” The non-modal panel has `aria-controls`/`aria-expanded` on its toggle and is hidden/inert while closed. Opening focuses its `tabindex=-1` heading. Closing the panel returns focus to Quest; when HUD/map opens, close it and move focus to the overlay’s focus target, or the game canvas if the HUD is hidden. Escape closes the panel only when it owns focus and no other overlay is open. Reload restores quest state but opens the panel closed.

Persist `{currentQuestId, status, usedQuestIds, questScore, activeStartedAt}` under `go-to-ann-arbor:quests:v1`. `activeStartedAt` is a Unix epoch timestamp in milliseconds. `empty` has no ID; `active` has a valid unused ID and a start timestamp; `verified` and `self-reported` have valid used IDs and no active timestamp. Deduplicate and filter used IDs against the eligible pool. Malformed JSON resets the entire state; unsupported or inconsistent quest fields, or an unavailable restored target, clear the current quest and used IDs while preserving a valid score. An invalid score defaults to zero. Legacy records without score fields load with score 0; an active quest without a timestamp starts its timer at load time. Catch storage access, parse, and write errors; on the first error, switch to memory-only state for the tab and announce “Quest state is temporary for this tab” once. Do not retry storage during that tab; keep the in-memory state across manager reinitialization, but page reload starts empty if storage remains unavailable. State survives gameplay reset; manager destruction/reinitialization preserves storage and restores it. Tabs are not synchronized. If no targets remain, disable Quest and announce unavailability.

The Quest panel can open only while the HUD is visible and the map is closed. Closing it returns focus to Quest. When the HUD/map opens by any route, close the panel and move focus to the map’s focus target, or the game canvas if the HUD is hidden. If the map is already open, Quest cannot open.

After a storage error, retain memory-only quest state in the module for the rest of the tab, including manager reinitialization; do not retry storage until reload. If storage remains unavailable after reload, start empty.

## 3. Alternatives

The completed quest remains the source of the prior-cycle ID until Another quest is pressed. Initial quest selection occurs only through Get quest. The eligible pool is immutable for the page lifetime, so a draw cannot become empty after initialization.

- **Device camera/desktop capture:** Rejected; quests use the modeled game view.
- **Image recognition:** Rejected; projected framing plus self-report fits these goals.
- **Free-form generation:** Rejected; prompts could name unsupported places or actions.

## 4. Detailed Implementation

Photo framing uses the world-space matrix `camera.projectionMatrix * camera.matrixWorldInverse` as input to Three.js `Frustum.setFromProjectionMatrix`, so the landmark point and frustum share world coordinates.

The quest manager also exposes `invalidatePhoto()`, which cancels a pending photo without closing the panel or clearing the quest; `main.js` calls it on gameplay reset.

### `Web/index.html` (changed)

- Add the top-right Quest button and accessible non-modal panel below the toolbar (`width: min(360px, calc(100vw - 24px))`, `max-height: 70vh`, scrollable). Include a persistent “Quest Score” display and a distinct “Take photo” button, separate from video recording. Mark actions `get`, `photo`, `done`, `skip`, `next`, `close` with `data-quest-action`; include the focusable heading and polite status region.

### `Web/css/style.css` (changed)

- Style the panel for desktop/touch; hide it with the HUD/map and constrain it to narrow viewports.

### `Web/js/quests.js` (new)

- Define quest text, target validation, cycle/state rules, messages, and storage handling. Export `createQuestManager({button, panel, landmarks, groundHeight, announce})`, returning `update(playerPosition, camera)`, promise-based `takePhoto()`, `captureRenderedFrame(canvas, camera)`, `close()`, and `destroy()`. `takePhoto()` queues a request; `captureRenderedFrame()` is called by `main.js` immediately after a completed normal render. Give every draw a unique generation token and every photo attempt a unique capture nonce; stale or duplicate callbacks after timeout, state change, close/reset, or destroy cannot complete a quest. Destroy removes listeners but preserves stored state. Missing required quest UI disables the feature while gameplay continues. If `canvas.toBlob` is unavailable, disable Take photo and announce capture failure; Mark done and Skip remain usable.
- Track the draw timestamp and add the base points and time bonus on verified or self-reported completion. Skipping resets the active timestamp without changing score. Persist and display `questScore`; old records default it to zero.
- Also expose `invalidatePhoto()` to cancel a pending capture without closing the panel or clearing the active quest.

### `Web/js/main.js` (changed)

- Create the manager after renderer/controller/camera setup with the Quest button/panel, `LANDMARKS` from `city-config.js`, `groundHeight`, and `showNotice`. After updates, pass `controllerManager.getActiveEntity().position` and `cameraSystem.camera`; call `captureRenderedFrame(renderer.domElement, cameraSystem.camera)` immediately after the normal full render path. Close on HUD/map open and destroy before game reinitialization. If required UI is missing or no targets remain, disable quests and announce; gameplay continues.
- Call `invalidatePhoto()` when the gameplay reset action starts; retain the current quest state and panel visibility.
