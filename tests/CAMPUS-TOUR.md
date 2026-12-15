# Campus Tour implementation and test guide

The design was committed first in `ead5afd`. The feature stays optional and only
reads the primary player's position and travel mode.

## How the implementation fits together

1. `Web/js/campus-tour.js` owns the ordered state machine, strict versioned save
   validation, horizontal distance, compass direction and arrival checks. It has
   no DOM or 3D dependencies.
2. `Web/js/campus-tour-ui.js` renders a collapsible Campus Tour card below the
   location sign. It rechecks arrival on every click, saves each transition with
   the existing Lamp `save/load` functions, warns when saving fails, and removes
   its own listeners and panel on disposal. DOM changes only happen when displayed
   values change. Space and Enter operate native controls without also jumping.
3. `main.js` supplies the primary controller and the existing authored outdoor
   arrivals from `TELEPORT_LOCATIONS`: Union `(648, 470)`, Diag `(846, 284)`, and
   Burton `(866, -2)`. The frame loop updates the card; hot-reload snapshots include
   quest progress and the game's disposal hook cleans up the card.
4. Check-in requires being within 18 m horizontally, in person mode, not riding,
   and within 1.5 m vertically of the terrain at the player. Building centres
   are never required. Travel direction is a straight-line bearing, not routing.
5. Saved data is only `{version: 1, status, stopIndex}` under `lamp.save.campusTour`.
   Descriptions come from `campus-landmarks.js` and `diag-m.js`. No new runtime
   dependency or external service is needed.

## Run the tests

From the repository root:

```sh
node --test tests/campus-tour.test.mjs
sh Assets/Tools/check-js.sh Web/js/campus-tour.js Web/js/campus-tour-ui.js Web/js/main.js
git diff --check
python3 -m http.server 8013 --bind 127.0.0.1
```

Open `http://127.0.0.1:8013/tests/campus-tour-ui.html` and select **Run UI tests**.
The browser harness exercises the actual UI module with controlled player and
storage inputs, without building the city. It checks stale enabled buttons,
save failures, progression, recreation, replay, keyboard event handling and
listener disposal. The Node suite checks stop order, repeated input, bounds,
vehicles/riders, altitude, malformed saves, reset actions and compass bearings.

## Play through the feature

Open `http://127.0.0.1:8013/Web/`. The first city build and shader compilation can
take several minutes.

1. Expand **Campus Tour** and choose **Start tour**. Expect Union and 0/3.
2. Visit the Diag first with the existing Teleport menu. Expect no advancement.
3. Teleport to Michigan Union in a car. Check-in should remain disabled. Switch
   to Person; check-in should enable near the arrival area.
4. Check in. Expect the Union description, Diag as next destination, and 1/3.
   Repeated clicks at the Union must not advance further.
5. Reload. Expect active progress to resume; player placement continues to use
   the game's existing separate player save.
6. Visit the Diag and Burton on foot and check in at each. Expect 3/3, completion,
   the Burton description and Replay tour. Reload to verify completed progress.
7. Use keyboard Tab/Enter/Space on the quest controls. Replay starts at 0/3;
   Restart starts an active tour over; Cancel returns to unstarted. Press H to
   hide/show the HUD. Check a narrow viewport and scroll the card if needed.
8. Walk and confirm distance updates. Open the map, search and teleport. Try golf
   through the Huron Hills teleport and F; stop with F. For fishing, search
   “Below Argo Dam” on the map, press Enter to go, and F to fish/stop.

## Validation recorded for this change

- Node: **6 tests passed**; changed JavaScript syntax checks and whitespace checks passed.
- Browser harness: **11 UI checks passed**, including blocked/full storage,
  malformed state, stale button revalidation and listener disposal.
- Running city: completed Union → Diag → Burton, rejected an out-of-order visit
  and vehicle check-in, verified all three outdoor arrivals, active and completed
  reload recovery, keyboard replay, cancel, HUD hiding, map search/teleport,
  distance updates while walking, and entering/leaving golf and fishing.
- Narrow viewport: **390 × 844**, panel within viewport, document width 390 px,
  no horizontal overflow. Buttons have 44 px minimum height.
- No warnings or errors were captured by the browser log check during that run.
- Altitude and all non-person modes were covered by the logic suite; a physical
  touchscreen and live Lamp hot reload were not available for hands-on testing.
  Cleanup and snapshot wiring were checked in code and the isolated UI harness.

## Preserve submission logs

`collect-sessions.py` writes the ignored `hackathon-3-sessions.zip`. Do not commit
or attach that archive to the public PR: it contains full prompts and tool output.

```sh
python3 collect-sessions.py
```

For a Codex chat started in a parent or different directory, the default collector
cannot match its session metadata to this repo. Explicitly include each relevant
original session file (the option is repeatable):

```sh
python3 collect-sessions.py --codex-session /path/to/.codex/sessions/YYYY/MM/DD/rollout-SESSION.jsonl
```

This preserves original logs without altering their metadata or sweeping unrelated
chats into the archive. Re-run after the final work so the archive includes the
latest messages, then submit the ZIP through the course's submission channel.
