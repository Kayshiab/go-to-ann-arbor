---
feature: campus-tour
design_doc_path: docs/designs/campus-tour.md
date_opened: 2026-12-10
human_review_gate: pending
rounds: [1, 2, 3]
---

# GOLDFISH: campus-tour

Validation trace for `docs/designs/campus-tour.md`. The orchestrating session
appends one round entry per Goldfish round; reviewer reports live in sibling
files. Reviewers never read this directory.

<!--
Keep each header field on its own line.
human_review_gate in this header IS the gate. Only a person changes it:
pending, passed, or skipped-solo. /egm-implement's gate check reads it here.
Each round entry records a copy, so update the latest copy to match.
readiness is one word: not-yet or ready. Put nuance in the notes, not the field.
-->

---

---

## Round 1: 2026-12-10

- **round:** 1
- **date:** 2026-12-10
- **agent_type:** A `general-purpose`, B `general-purpose`, C `Plan` (no custom generalist/reviewer/architect agents installed), spawned in parallel in one message
- **prompts:** (verbatim, with the appended note identical in all three)

Goldfish A:

        You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
        memory of the design conversation that produced the document you are about
        to read.
        
        Your only sources of truth are:
          1. The design document path supplied in this task.
          2. The project files explicitly referenced by that design document.
          3. Repository metadata only for locating files in item 2 (`LS` of named directories, `Glob` for paths, `git ls-files` for existence), no `README.md`, `CLAUDE.md`, `package.json`, etc. unless item 2 names them.
        
        Do not use prior session context, project memory, or assumptions about what
        the author probably meant. If the design doc does not say it and the
        referenced files do not prove it, treat it as unknown, and say so in your
        report.
        
        Your job is not to be agreeable. Your job is to test whether the document
        carries enough intent for a fresh agent to understand, critique, or
        implement from it.
        
        Return the requested report directly. Do not summarize your plan.
        
        Read the design document at /Users/jhli/umich/eecs498/hackathon-3/go-to-ann-arbor/docs/designs/campus-tour.md and the files it references.
        
        Then tell me:
        1. What is this document trying to accomplish?
        2. How does the system currently work as it relates to this feature?
        3. What changes will this feature introduce?
        
        Be specific. If the document references files, read them. If something is
        ambiguous or unexplained, note it explicitly rather than guessing.
        
        Your output is the full comprehension report. That is the answer I need
        back, not a summary of what you intend to do.
        
        Facts you cannot discover yourself: today is 2026-12-10. Web/js/city-geodata.js and Web/js/main.js (~4,000 lines) and APP.md (~228 KB, very long lines) are large; read them in parts with grep/offsets rather than whole. The directory docs/egm/ is off-limits to you.

Goldfish B:

        You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
        memory of the design conversation that produced the document you are about
        to read.
        
        Your only sources of truth are:
          1. The design document path supplied in this task.
          2. The project files explicitly referenced by that design document.
          3. Repository metadata only for locating files in item 2 (`LS` of named directories, `Glob` for paths, `git ls-files` for existence), no `README.md`, `CLAUDE.md`, `package.json`, etc. unless item 2 names them.
        
        Do not use prior session context, project memory, or assumptions about what
        the author probably meant. If the design doc does not say it and the
        referenced files do not prove it, treat it as unknown, and say so in your
        report.
        
        Your job is not to be agreeable. Your job is to test whether the document
        carries enough intent for a fresh agent to understand, critique, or
        implement from it.
        
        Return the requested report directly. Do not summarize your plan.
        
        Assume the role of an expert technical reviewer. Read the design document
        at /Users/jhli/umich/eecs498/hackathon-3/go-to-ann-arbor/docs/designs/campus-tour.md and all the files it references.
        
        Tell me:
        - All the things the author missed.
        - All the faulty assumptions.
        - All the edge cases that are not addressed.
        - All the things that should have been considered but were not.
        
        Every mistake and ambiguity you find makes you more helpful. Do not soften
        criticism. Do not say "this is mostly good." Find the holes.
        
        Your output is the full critique. That is the answer I need back, not a
        summary of what you intend to do.
        
        Facts you cannot discover yourself: today is 2026-12-10. Web/js/city-geodata.js and Web/js/main.js (~4,000 lines) and APP.md (~228 KB, very long lines) are large; read them in parts with grep/offsets rather than whole. The directory docs/egm/ is off-limits to you.

Goldfish C:

        You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
        memory of the design conversation that produced the document you are about
        to read.
        
        Your only sources of truth are:
          1. The design document path supplied in this task.
          2. The project files explicitly referenced by that design document.
          3. Repository metadata only for locating files in item 2 (`LS` of named directories, `Glob` for paths, `git ls-files` for existence), no `README.md`, `CLAUDE.md`, `package.json`, etc. unless item 2 names them.
        
        Do not use prior session context, project memory, or assumptions about what
        the author probably meant. If the design doc does not say it and the
        referenced files do not prove it, treat it as unknown, and say so in your
        report.
        
        Your job is not to be agreeable. Your job is to test whether the document
        carries enough intent for a fresh agent to understand, critique, or
        implement from it.
        
        Return the requested report directly. Do not summarize your plan.
        
        You are an experienced software engineer about to implement a feature.
        Your specific job in this Goldfish role is implementation READINESS, not
        implementation. You will use your planning capability internally to PROBE
        the design document, but the output you return is the verdict plus
        unresolved questions, NOT the plan itself.
        
        Read the design document at /Users/jhli/umich/eecs498/hackathon-3/go-to-ann-arbor/docs/designs/campus-tour.md and the files it references. Then
        internally walk through what implementing this feature would require:
        which files you would touch, in what order, with what dependencies, and
        what decisions you would have to make along the way.
        
        Capture as a question every place where:
        - You would need to ask the design author a follow-up before proceeding.
        - You would have to GUESS at a decision the doc does not make explicit.
        - A file the doc names is missing, empty, or contradicts the doc's claim.
        - You found yourself making an assumption you cannot justify from the
          doc alone.
        
        Default to asking. If you find yourself thinking "I could probably figure
        that out from context", that IS a question. "Probably figure it out" is
        the exact silent assumption this review exists to surface.
        
        Your output is ONLY:
        
        1. A one-line verdict: READY (no unresolved questions) or NOT-READY
           (one or more questions remain).
        2. A numbered list of every question. For each question, cite the doc
           section or file path that is silent or ambiguous on the point.
        
        Example output format (not content):
        
            NOT-READY
        
            1. §3.2 leaves the failure mode of the retry queue unspecified:
               does it drop, requeue, or escalate? (doc: §3.2 "Error handling")
            2. The file src/auth/middleware.py is referenced as the integration
               point in §4.1 but does not exist in the tree.
        
        Do NOT return the implementation plan itself. Do NOT return a summary of
        what you intend to do. Do NOT return a confidence score on the plan. The
        verdict and the question list are the entire deliverable.
        
        Facts you cannot discover yourself: today is 2026-12-10. Web/js/city-geodata.js and Web/js/main.js (~4,000 lines) and APP.md (~228 KB, very long lines) are large; read them in parts with grep/offsets rather than whole. The directory docs/egm/ is off-limits to you.

- **what was under review:** docs/designs/campus-tour.md as of 2026-12-10 (uncommitted), with its link to ELEPHANT.md removed before spawning
- **reports:** `goldfish-A-comprehension.md`, `goldfish-B-critic.md`, `goldfish-C-readiness.md`
- **verdicts:** A: understood the purpose, route and architecture correctly, and listed 16 ambiguities and defects. B: 11 breaking problems, about 9 wrong assumptions, 13 edge cases, 8 UX gaps and 8 omissions. C: NOT-READY, 22 questions.
- **convergence:** All three found these independently: (1) the stop-1 drop-off lands inside the Union; (2) city-map.js clears the waypoint within 25 m, which breaks the guidance; (3) travelBy('person') can teleport, throw the player out of a vehicle or open a parachute, and the diagram says selectMode; (4) the state model doesn't match itself (five vs four states, the done card, "the last run finished"); (5) the four-call freeze is not the full map freeze, and the map and card fight over it; (6) Enter/Space double-fire and focus; (7) the bus loophole (onBus keeps person mode); (8) the heading convention; (9) the #i-pin icon is the same as Teleport's; (10) Reset game, hot reload and split-screen hooks are missing; (11) the card text is not written. A and B: Hill's drop-off is inside Hill, and the Cube leg is shorter than DROP_M. B alone: `[hidden]` is overridden by display rules; the route follows streets, not campus walks; units should be feet; the standing points miss what the cards describe; the Diag M stop leads players onto the M.
- **contract note:** held. All three reported they didn't read docs/egm/. The doc's pointer to ELEPHANT.md was removed before spawning.
- **human_review_gate:** pending
- **readiness:** not-yet

### Round 1 disposition: 2026-12-10

The user accepted all nine proposed edits ("yes"). All were applied to docs/designs/campus-tour.md:
1. Drop-off = the previous stop's standing point; for stop 1, the game's Union teleport view (648, 470). Fixes the drop-offs inside the Union and Hill and the short Cube leg.
2. Standing points: the Union moved to its State St front (606.9, 473.1); the Theater moved to the game's marquee view (541, 40); the UMMA card is about its building; the Diag M card says to walk around it. All points checked against every landmark ring.
3. Waypoint: set again each frame when missing and the target is more than 25 m away; the player's own waypoint is left alone; stop() clears it only by identity.
4. On foot: quit golf/fishing, then selectMode('person') (the Teleport menu's pattern), replacing travelBy. A bus counts as not on foot, and starting from one is refused with a notice.
5. States: idle|walking|paused|card|doneCard; next 0–7; saved when a card opens; Resume when next > 0; finishing sets done and next = 0; save format {v:1, next, done} with validation.
6. Freeze: backdrop plus a capture-phase key listener plus the gamepad switched off with A polled; a 300 ms guard on Continue. Replaces the four-line map freeze.
7. Hooks: resetGame → onReset; showSplit hides and stops; dispose; heading atan2(dx, dz); new #i-tour icon; [hidden] CSS rules; feet.
8. Card text for all 8 stops and the done card written into §4, flagged for a person to fact-check. "Hill: commencement" dropped, and the Burton card makes no claims about the game's bells.
9. Verification checklist added.
Rejected or kept as is: B's "2–4 minutes, not 15" (true but changes no decision; the 15-minute figure was removed); street-only routing (kept as a documented known limitation, since rebuilding routing is out of scope); control hints still showing Jump under the card (nit, not addressed).

---

## Round 2: 2026-12-10

- **round:** 2
- **date:** 2026-12-10
- **agent_type:** A `general-purpose`, B `general-purpose`, C `Plan`, spawned in parallel in one message
- **prompts:** identical to round 1, verbatim: the same preamble, the same three task prompts, the same path and the same appended note. (Not repeated here; see the Round 1 entry.)
- **what was under review:** docs/designs/campus-tour.md after the round 1 disposition edits (2026-12-10, uncommitted)
- **reports:** `goldfish-A-comprehension-r2.md`, `goldfish-B-critic-r2.md`, `goldfish-C-readiness-r2.md`
- **verdicts:** A: comprehended fully and checked the coordinates and legs as correct, with 8 defects (5 rated must-fix). B: 9 breaking defects, 8 false claims, 16 edge cases, 7 omissions, 3 content issues and verification gaps. C: NOT-READY, 21 questions, much narrower than round 1's.
- **convergence:** These were found by two or three reviewers independently:
  1. `lastOk = p` stores the live position, so jump detection is dead (A, B, C).
  2. The walking tick doesn't return after pause() (A, B, C).
  3. The done-card state field is unnamed, and a reload on stop 8's card loses the stop (A, B, C).
  4. "Outside every landmark footprint" is false for the Diag and Ingalls Mall open areas (A, B, C).
  5. The Cube drop-off is inside the Cube's collider (A, B).
  6. The gamepad/championPad freeze has gaps (A, B, C).
  7. The Union→Cube "shorter than 40 m" claim is stale (B, C).
  8. Xbox A arrives as both a synthetic Enter and a pad edge (B, C).
  9. Native popovers sit in the top layer (B, C).
  10. Touch isn't frozen (B, C).
  11. The map being open at arrival is unspecified (B, C).
  12. Sitting or swinging isn't handled at start (B, C).
  13. The ensureWaypoint replacement and Clear route behaviour (B, C).
- **contract note:** held. All three reported they did not read docs/egm/.
- **human_review_gate:** pending
- **readiness:** not-yet

### Round 2 disposition: 2026-12-10

The user narrowed the scope: focus on the tour's checkpoints, and treat how the character moves and input-device behaviour as out of scope. The doc gained an "Out of scope" section listing them, so later reviewers don't re-raise them.

Accepted and applied (checkpoint correctness):
- Positions are copied as {x, z}; the tick returns after pause(); the landed point from teleport() is used.
- The `lastCard` field. Arriving at the last stop sets done, next = 0 and saves, so a reload on stop 8's card keeps the finish. The done card's label is "Tour complete" and its button "Finish".
- stops.length replaces the hard-coded 8. Progress is saved by stop id ({v:1, nextId, done}).
- A per-stop `drop` point. The Cube and Diag M drops are 6 m toward the next stop, outside their colliders.
- Waypoint rules: replace the tour's own waypoint when it is stale (leg or pause change); respect Clear route via `userCleared`; leave the player's own waypoint alone.
- The pause line shows the distance to the route marker instead of the location label.
- The Tour button and tour line stay visible in clean view (touch starts in clean view).
- Footprint wording limited to buildings with a height. The stale "Union-to-Cube shorter than 40 m" claim fixed. The state diagram redrawn with all transitions.
- The line uses aria-live off, its DOM is written only when the text changes, and feet are rounded to 10. The button's state goes in its title and aria-label.
- Content: UMMA got a 3rd sentence, the Diag M card dropped the metal, the Burton card ties into the game's chimes, and a fact-check list and quote-escaping note were added.
- The verification checklist covers reload on stop 8, Clear route, the Cube/M drops and clean view.

Scoped out (listed in the doc's Out of scope section): sitting, swing, swimming or parachute at start; touch stick and camera drag under the card; gamepad Menu/B, d-pad and Xbox key bridging; native popovers; key auto-repeat and browser shortcuts; screen readers, focus return and narrow toolbar wrapping; arrival sound, restarting mid-tour, resuming without a teleport.

---

## Round 3: 2026-12-10

- **round:** 3
- **date:** 2026-12-10
- **agent_type:** A `general-purpose`, B `general-purpose`, C `Plan`, spawned in parallel in one message
- **prompts:** identical to round 1 (the same preamble, three task prompts, path and appended note; see the Round 1 entry)
- **what was under review:** docs/designs/campus-tour.md after the round 2 disposition (scope narrowed, with an Out of scope section)
- **reports:** `goldfish-A-comprehension-r3.md`, `goldfish-B-critic-r3.md`, `goldfish-C-readiness-r3.md`
- **verdicts:** A: comprehended fully; all coordinates and legs checked as correct; 1 real defect (clean-view parent opacity) and 3 spec gaps. B: 6 breaking defects, about 11 faulty assumptions, and a long tail of edge cases, mostly in scoped-out areas. C: NOT-READY, 17 questions.
- **convergence:** Raised independently by two or three reviewers:
  1. The clean-view tour line can't override its parent's opacity 0 (A, B, C).
  2. pause() nulls myWaypoint, so the route never moves to the pause point; §2 and §4 contradict each other (B, C).
  3. ensureWaypoint rule 1 crashes on null === null (C).
  4. The Clear-route guess has false positives (A, B, C).
  5. showCard has no button-text argument (B, C).
  6. placeLabel and notice are unused tools (A, B, C).
  7. start() doesn't reset myWaypoint (A, B, C).
  8. Native popovers and championPad slip past the freeze (B, C).
  9. Auto-repeat skips cards (B).
  10. Touch isn't frozen (B).
- **contract note:** held.
- **human_review_gate:** pending
- **readiness:** not-yet (see disposition)

### Round 3 disposition: 2026-12-10

The user directed: fix the round 3 bugs, do not run round 4, and start implementing. Applied to the doc:
- Waypoint logic simplified to one identity-based rule. pause() keeps myWaypoint so the route moves to the pause point. The Clear-route detection was dropped: while a tour runs its route comes back, and stopping the tour clears it. The null crash is gone.
- Clean view uses the wanted-stars `:has()` pattern on `.hud-top-left`.
- `showCard(step, title, text, buttonText)`. The done card shows "N of N stops" and "Finish".
- Removed the unused placeLabel, notice, skipJump and userCleared.
- start() resets myWaypoint, pausePoint and lastCard. The paused branch reads p. cardAt uses performance.now().
- The freeze mirrors the map's onToggle (keysSuspended, touch and gamepad off), closes popovers, and skips championPad. The key listener ignores e.repeat and lets Ctrl, Cmd and Alt keys through.
- dispose() runs first in main.js's dispose; hot(import.meta).accept() with no private fields; click listeners stay in main.js.
- ROUTE_M is tied to city-map.js's 25 m in a comment. The straight-line distance is listed as a known limitation.
- Content: the Union "building opened in 1919 for a men's club"; UMMA's third sentence reworded; the Diag M card says "so students walk around it"; Burton says "through the day"; Hill says "pin drop". The release lines have no final period.
- Out of scope extended: gamepad buttons other than A, Lamp's capture listeners and the Xbox double press (absorbed by the 300 ms guard), held-key releases, golf or fishing during a tour, teleports under 50 m, a failed teleport, and the vehicle left behind.
- Verification updated: the car-pause route, clean view, holding Enter, a popover open, and touch.

No round 4 was run, at the user's direction. readiness is the orchestrator's judgment: ready, with the round 3 defects fixed in the doc. human_review_gate stays pending: only a person can set it to passed or skipped-solo.
