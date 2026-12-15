NOT-READY

1. Which landmark entry defines the photo target’s “ground anchor,” and should that anchor be at `groundHeight(x, z)` or offset above the ground? The projection rule does not specify its 3D point. — `docs/designs/quests.md`, §2 and §4 `Web/js/quests.js`

2. What should the manager do when persisted data is structurally valid but internally inconsistent, such as a `currentQuestId` that also appears in `usedQuestIds`, or a status that does not match whether a current quest exists? “Filtering invalid IDs and resetting malformed data” does not define these cases. — `docs/designs/quests.md`, §2

3. What does `takePhoto` do with the captured canvas image, and when is the target-framing check evaluated? The document says the capture is transient and discarded, but does not specify whether capture itself is required for verification or whether the projection check alone completes the quest. — `docs/designs/quests.md`, §2 and §4 `Web/js/quests.js`

4. Where should the Quest button appear in the existing HUD, and how should the panel behave when the HUD is minimized? The existing HUD has several regions, while the document only says the panel follows HUD visibility. — `docs/designs/quests.md`, §2 and §4 `Web/index.html`, `Web/css/style.css`

5. What exact states and transitions should the panel show after a quest is completed, skipped, or replaced, including whether “Another quest” and “Get quest” are available in each state? The action list and prose do not fully define their relationship. — `docs/designs/quests.md`, §2 and §4 `Web/index.html`

6. What constitutes a successful canvas capture, and what specific failures should trigger manual-completion fallback? The implementation guidance names the fallback but does not define the capture operation or its failure cases. — `docs/designs/quests.md`, §2 and §4 `Web/js/quests.js`
