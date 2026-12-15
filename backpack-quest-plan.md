# Lost backpack on the Diag

A student on the Diag needs help finding a maize backpack outside Burton Tower. Keep the student in one place and put both interactions on walkable ground. The quest lasts one play session.

| Stage | What the player sees and does |
|---|---|
| Available | A maize **!** marks the student on the minimap and above their head. Press **F** near the student to hear “I left my backpack outside Burton Tower. Can you bring it back?” The dialogue offers **Yes** and **No**. |
| Choosing | **No** closes the dialogue and leaves the quest available. **Yes** closes it, hides the student marker, reveals the backpack and draws a navigation line on the minimap to the bag. |
| Searching | Follow the line. Within reach, press **F** to pick up the bag. The bag disappears and a text box says “You picked up the backpack.” The line now leads back to the student, whose **!** reappears. |
| Carrying | Press **F** near the student to hand over the backpack. The student says “That’s my backpack! Thank you.” Clear the quest line and both markers. The handoff completes the quest once. |

~~~mermaid
flowchart LR
    F["F near target"] --> Q["Quest stage"]
    Q --> D["Dialogue"]
    D -->|Yes or No| Q
    Q --> M["Minimap · marker and route"]
    Q --> W["World · student and bag"]
~~~

**Navigation detail.** The current map clears a waypoint within 25 game units of arrival (Web/js/city-map.js, line 1553). A player can still be too far away to pick up the bag. Keep the quest destination until the corresponding F interaction succeeds and reuse the map’s route drawing.

**Design skeleton** (JavaScript signatures only)

~~~js
/** @typedef {'available'|'choosing'|'searching'|'carrying'|'complete'} QuestStage */
class BackpackQuest {
  /** @type {QuestStage} */ stage;
  actionNear(playerPosition) {}
  interact(playerPosition) {}
  answer(accepted) {}
  mapDestination() {}
}
~~~

**First build and check.** Start with F and the Yes/No dialogue because the choice controls the route and the backpack. In Chrome, decline and reopen, accept and follow the line, pick up and read the notice, then follow the return line and hand over the bag. Check that approaching either target alone never advances the quest and the final handoff cannot repeat.

**Playtest.** Chrome verified the No/reopen and Yes paths, F pickup at Burton Tower, the pickup notice, the return line and F handoff at the Diag. Used the game's teleport menu between landmarks. A separate state check passed for proximity, destination changes and single completion.
