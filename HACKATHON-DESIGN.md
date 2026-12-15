# Mural Detective

**Hackathon 3 · Go To Ann Arbor · Design draft**

## What the player does

Open **Mural Detective** from the HUD to start a short downtown walking quest. Each stop gives you a location hint. Once you reach the mural on foot, the field notebook unlocks a multiple-choice question about something you can see in the painting. A correct answer earns a stamp, reveals the artist, and unlocks the next clue. Three stamps complete a postcard you can review or replay.

The city already marks public art on its map. This quest gives players a reason to get close and look. Start at the Pretzel Bell mural and spot the bell, find the toy sailboat in Pat Perry’s mural, then identify the flowers in Ouizi’s *Drifts*. Each question uses an object rendered in the game. An optional **Show on map** action helps players who get stuck.

## How it fits the game

- Add a small `mural-quest.js` module with an ordered list of clues, answer choices, and references to `ART_PLACES`. Reuse the existing map waypoint for optional directions and verify a walkable viewing spot for each wall.
- Hook the quest into `main.js` using the active player’s position and travel mode. Answers require being on foot within 12 meters of the active stop. Recheck eligibility on submit. Wrong answers leave progress in place and allow a retry.
- Add a keyboard-accessible HUD button and notebook panel with the current clue and stamp count. Keep the run in memory as a status and current stop index. Closing the notebook preserves progress. Replay or the game reset clears it.

## Build and verify

1. Get one mural working end to end and commit the playable loop.
2. Add the other two stops, the postcard, and replay. Walk the full route in Chrome and verify that each clue is visible from the sidewalk.
3. Check that answers from far away or from a vehicle are rejected, a wrong answer can be retried, and only three correct answers in order finish the run. Check that the regular map and controls still work. Commit the verified changes.

## Submission

Commit the one-page design first. Run `python3 collect-sessions.py` from the repo when the work is finished. Upload the git-ignored `hackathon-3-sessions.zip` to **Hackathon 3: Session Files** on Canvas. The published handout also lists a draft PR to the course fork by Dec 10 at 4:30 p.m. and a review-ready PR plus the ZIP by Dec 17 at 11:59 p.m. Ann Arbor time. Confirm any ZIP-only update against the latest course instructions. [Hackathon 3 handout](https://github.com/eecs498-aase/materials/blob/main/hackathons/hackathon-3/slides.md)
