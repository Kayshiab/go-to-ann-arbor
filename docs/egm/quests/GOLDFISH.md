---
feature: quests
design_doc_path: docs/designs/quests.md
date_opened: 2026-12-10
human_review_gate: passed
rounds: [1, 2, 3, 4, 5]
---

# GOLDFISH: quests

Validation trace for `docs/designs/quests.md`. Reviewer reports live in sibling files; reviewers do not read this directory.

<!-- Keep each header field on its own line. Only a person changes human_review_gate. -->

## Round 1: 2026-12-10

- **round:** 1
- **date:** 2026-12-10
- **agent_type:** A `fresh context-free subagent`, B `fresh context-free subagent`, C `fresh context-free subagent`, spawned in parallel in one message.
- **prompts:** Full text below, as sent. Each prompt included the identical instruction not to inspect `docs/egm/`.

  ```text
  A — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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

  Read the design document at docs/designs/quests.md and the files it references.

  Then tell me:
  1. What is this document trying to accomplish?
  2. How does the system currently work as it relates to this feature?
  3. What changes will this feature introduce?

  Be specific. If the document references files, read them. If something is
  ambiguous or unexplained, note it explicitly rather than guessing.

  Your output is the full comprehension report. That is the answer I need
  back, not a summary of what you intend to do.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

  ```text
  B — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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
  at docs/designs/quests.md and all the files it references.

  Tell me:
  - All the things the author missed.
  - All the faulty assumptions.
  - All the edge cases that are not addressed.
  - All the things that should have been considered but were not.

  Every mistake and ambiguity you find makes you more helpful. Do not soften
  criticism. Do not say "this is mostly good." Find the holes.

  Your output is the full critique. That is the answer I need back, not a
  summary of what you intend to do.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

  ```text
  C — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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

  Read the design document at docs/designs/quests.md and the files it references. Then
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
     section or file path that is silent or ambiguous.

  Do NOT return the implementation plan itself. Do NOT return a summary of
  what you intend to do. Do NOT return a confidence score on the plan. The
  verdict and the question list are the entire deliverable.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

- **what was under review:** `docs/designs/quests.md` at commit `cb34c6f`.
- **reports:** `goldfish-A-comprehension.md`, `goldfish-B-critic.md`, `goldfish-C-readiness.md`
- **verdicts:** A: comprehended the goal and system, but found quest rules left to assumption. B: substantive gaps across lifecycle, verification, content, UI, and persistence. C: NOT-READY, 11 questions.
- **convergence:** All reviewers identified gaps in quest content/selection and lifecycle; all independently flagged visit radius and camera framing; B/C flagged split-screen ownership and incomplete persistence/state contracts.
- **contract note:** held; reviewers were instructed not to inspect `docs/egm/`.
- **human_review_gate:** pending
- **readiness:** not-yet

### Round 1 disposition: 2026-12-10

- **Accepted and applied:** User approved the proposed finite quest pool/selection cycle, empty-panel and completion flow, 30-meter visit threshold, projected-anchor photo check, primary-player split-screen ownership, and local-storage behavior. User also requested four distinct additions: visit `diag` and `arb`; photo `union` and `yost`. The doc now names ten distinct quest IDs and maps each to a landmark ID.
- **Additional specifics recorded:** Skip immediately draws a replacement; the panel toggles from the Quest button and closes with Close/Escape; state uses a versioned local-storage key and validates stored IDs; the quest manager factory and runtime methods are named in Detailed Implementation.

## Round 2: 2026-12-10

- **round:** 2
- **date:** 2026-12-10
- **agent_type:** A `fresh context-free subagent`, B `fresh context-free subagent`, C `fresh context-free subagent`, spawned in parallel in one message.
- **prompts:** The same unchanged prompts as Round 1 were sent with `docs/designs/quests.md`; the `docs/egm/` exclusion was included identically in all three.

  ```text
  A — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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

  Read the design document at docs/designs/quests.md and the files it references.

  Then tell me:
  1. What is this document trying to accomplish?
  2. How does the system currently work as it relates to this feature?
  3. What changes will this feature introduce?

  Be specific. If the document references files, read them. If something is
  ambiguous or unexplained, note it explicitly rather than guessing.

  Your output is the full comprehension report. That is the answer I need
  back, not a summary of what you intend to do.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

  ```text
  B — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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
  at docs/designs/quests.md and all the files it references.

  Tell me:
  - All the things the author missed.
  - All the faulty assumptions.
  - All the edge cases that are not addressed.
  - All the things that should have been considered but were not.

  Every mistake and ambiguity you find makes you more helpful. Do not soften
  criticism. Do not say "this is mostly good." Find the holes.

  Your output is the full critique. That is the answer I need back, not a
  summary of what you intend to do.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

  ```text
  C — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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

  Read the design document at docs/designs/quests.md and the files it references. Then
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
     section or file path that is silent or ambiguous.

  Do NOT return the implementation plan itself. Do NOT return a summary of
  what you intend to do. Do NOT return a confidence score on the plan. The
  verdict and the question list are the entire deliverable.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

- **what was under review:** `docs/designs/quests.md` after the user-approved Round 1 updates.
- **reports:** `goldfish-A-comprehension-r2.md`, `goldfish-B-critic-r2.md`, `goldfish-C-readiness-r2.md`
- **verdicts:** A: goal and flow understood but target data and some implementation details remained uncertain. B: 16 findings, with substantive questions about target validation, projection/capture, lifecycle, persistence, accessibility, and failure behavior. C: NOT-READY, 6 questions.
- **convergence:** B/C raised ground-anchor definition, capture operation, and exact panel/storage transitions; B also noted split-screen viewport bounds and missing-target handling. A independently noted target/source shape and HUD visibility.
- **contract note:** held; reviewers were instructed not to inspect `docs/egm/`.
- **human_review_gate:** pending
- **readiness:** not-yet

### Round 2 disposition: 2026-12-10

- **Accepted and applied:** User approved explicit ground-anchor height and NDC bounds, transient PNG capture behavior and failure feedback, exact panel states and focus behavior, persisted-state invariants, missing-target fallback, and visit-check timing. These are recorded in `docs/designs/quests.md`.

## Round 3: 2026-12-10

- **round:** 3
- **date:** 2026-12-10
- **agent_type:** A `fresh context-free subagent`, B `fresh context-free subagent`, C `fresh context-free subagent`, spawned in parallel in one message.
- **prompts:** Verbatim prompts as sent:

  ```text
  A — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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

  Read the design document at docs/designs/quests.md and the files it references.

  Then tell me:
  1. What is this document trying to accomplish?
  2. How does the system currently work as it relates to this feature?
  3. What changes will this feature introduce?

  Be specific. If the document references files, read them. If something is
  ambiguous or unexplained, note it explicitly rather than guessing.

  Your output is the full comprehension report. That is the answer I need
  back, not a summary of what you intend to do.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

  ```text
  B — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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
  at docs/designs/quests.md and all the files it references.

  Tell me:
  - All the things the author missed.
  - All the faulty assumptions.
  - All the edge cases that are not addressed.
  - All the things that should have been considered but were not.

  Every mistake and ambiguity you find makes you more helpful. Do not soften
  criticism. Do not say "this is mostly good." Find the holes.

  Your output is the full critique. That is the answer I need back, not a
  summary of what you intend to do.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

  ```text
  C — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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

  Read the design document at docs/designs/quests.md and the files it references. Then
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
     section or file path that is silent or ambiguous.

  Do NOT return the implementation plan itself. Do NOT return a summary of
  what you intend to do. Do NOT return a confidence score on the plan. The
  verdict and the question list are the entire deliverable.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

  ```text
  A — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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

  Read the design document at docs/designs/quests.md and the files it references.

  Then tell me:
  1. What is this document trying to accomplish?
  2. How does the system currently work as it relates to this feature?
  3. What changes will this feature introduce?

  Be specific. If the document references files, read them. If something is
  ambiguous or unexplained, note it explicitly rather than guessing.

  Your output is the full comprehension report. That is the answer I need
  back, not a summary of what you intend to do.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

  ```text
  B — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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
  at docs/designs/quests.md and all the files it references.

  Tell me:
  - All the things the author missed.
  - All the faulty assumptions.
  - All the edge cases that are not addressed.
  - All the things that should have been considered but were not.

  Every mistake and ambiguity you find makes you more helpful. Do not soften
  criticism. Do not say "this is mostly good." Find the holes.

  Your output is the full critique. That is the answer I need back, not a
  summary of what you intend to do.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

  ```text
  C — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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

  Read the design document at docs/designs/quests.md and the files it references. Then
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
     section or file path that is silent or ambiguous.

  Do NOT return the implementation plan itself. Do NOT return a summary of
  what you intend to do. Do NOT return a confidence score on the plan. The
  verdict and the question list are the entire deliverable.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

- **what was under review:** `docs/designs/quests.md` after the approved Round 2 edits.
- **reports:** `goldfish-A-comprehension-r3.md`, `goldfish-B-critic-r3.md`, `goldfish-C-readiness-r3.md`
- **verdicts:** A: comprehended the feature; residual questions on target validation, text, and restored unavailable quests. B: found a blocking used-set invariant conflict plus lifecycle, capture, validation, accessibility, and integration ambiguities. C: NOT-READY, 7 questions.
- **convergence:** B/C independently raised storage-state consistency, capture errors, player/camera identity, and missing-target behavior; A/B raised target validation and user-facing quest text.
- **contract note:** held; reviewers were instructed not to inspect `docs/egm/`.
- **human_review_gate:** pending
- **readiness:** not-yet

### Round 3 disposition: follow-up edits after final allowed review

- Round 3 found a conflict between active quest state and `usedQuestIds`, plus remaining exactness questions. The user capped Goldfish at three rounds, so no fourth reviewer session will be run.
- **Manual follow-up after the cap:** defined `usedQuestIds` as an ordered cycle set with active IDs added only on completion/skip and an explicit sole-quest fallback; specified the anchor, NDC bounds, `toBlob` behavior, stale-callback guard, target eligibility, valid storage states/errors, exact quest/status copy, panel action states/focus/layout, and manager API/integration. These edits address the reported questions but were not re-reviewed.
- **readiness:** not-yet. Round 3 remains NOT-READY; this post-round edit is not represented as a passed reviewer round.

## Round 4: 2026-12-10

- **round:** 4
- **date:** 2026-12-10
- **agent_type:** A `fresh context-free subagent`, B `fresh context-free subagent`, C `fresh context-free subagent`, spawned in parallel in one message (C's initial call had a whitespace typo, was interrupted, and replaced immediately by a fresh correctly prompted subagent).
- **prompts:** Verbatim prompts as sent to the three active reviewers:

  ```text
  A — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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

  Read the design document at docs/designs/quests.md and the files it references.

  Then tell me:
  1. What is this document trying to accomplish?
  2. How does the system currently work as it relates to this feature?
  3. What changes will this feature introduce?

  Be specific. If the document references files, read them. If something is
  ambiguous or unexplained, note it explicitly rather than guessing.

  Your output is the full comprehension report. That is the answer I need
  back, not a summary of what you intend to do.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

  ```text
  B — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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
  at docs/designs/quests.md and all the files it references.

  Tell me:
  - All the things the author missed.
  - All the faulty assumptions.
  - All the edge cases that are not addressed.
  - All the things that should have been considered but were not.

  Every mistake and ambiguity you find makes you more helpful. Do not soften
  criticism. Do not say "this is mostly good." Find the holes.

  Your output is the full critique. That is the answer I need back, not a
  summary of what you intend to do.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

  ```text
  C — You are a Goldfish reviewer: a fresh, context-free reviewer with no shared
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

  Read the design document at docs/designs/quests.md and the files it references. Then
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
   section or file path that is silent or ambiguous.

  Do NOT return the implementation plan itself. Do NOT return a summary of
  what you intend to do. Do NOT return a confidence score on the plan. The
  verdict and the question list are the entire deliverable.

  Do not inspect docs/egm/; it contains design-conversation state outside your allowed sources.
  ```

- **what was under review:** `docs/designs/quests.md` at commit `ba3a9c1`.
- **reports:** `goldfish-A-comprehension-r4.md`, `goldfish-B-critic-r4.md`, `goldfish-C-readiness-r4.md`
- **verdicts:** A: comprehended the system and feature; residual questions on photo control/camera viewport. B: 18 findings on capture integration, split-screen, state/storage, UI, and lifecycle. C: NOT-READY, 8 questions.
- **convergence:** A/B/C raised the new photo control and split-screen/camera framing; B/C raised capture timing/failure, missing targets, and saved-state restoration.
- **contract note:** held; reviewers were instructed not to inspect `docs/egm/`.
- **human_review_gate:** pending
- **readiness:** not-yet

### Round 4 disposition: post-review edits applied, verdict unchanged

- The reviewer findings are saved in the three Round 4 reports. The user authorized one more review after the earlier three-round cap.
- Post-review edits clarify the photo shutter and full-canvas split-screen semantics, frustum and camera refresh, timeout and invalidation, target eligibility and state repair, cycle tokens, storage fallback, accessibility, and reset/reinitialization.
- The Round 4 verdict remains NOT-READY; these edits have not had another reviewer pass. `human_review_gate` remains pending, and only a person can change it.

## Round 5: 2026-12-10

- **round:** 5
- **date:** 2026-12-10
- **agent_type:** A `fresh context-free subagent`, B `fresh context-free subagent`, C `fresh context-free subagent`, spawned in parallel in one message.
- **prompts:** Verbatim task messages as sent (reviewers were also instructed to read the Goldfish skill first):

  ```text
  A: You are a fresh Goldfish reviewer for the design doc docs/designs/quests.md in the repo. Read .agents/skills/goldfish/SKILL.md first, then follow its comprehension reviewer role and output format. Only inspect docs/designs/quests.md, files it explicitly references, and permitted repo metadata for those named files. Do not inspect docs/egm/ or use prior context. Report full comprehension/system map and any unresolved assumptions as required by the skill. Do not edit files.
  ```

  ```text
  B: You are a fresh Goldfish reviewer for docs/designs/quests.md in this repo. Read .agents/skills/goldfish/SKILL.md first and follow its adversarial critic role/output format. Only inspect the design doc, files it explicitly references, and permitted repository metadata to locate those named files. Do not inspect docs/egm/ or use prior context. Find concrete failure modes and ambiguities; full critique, no edits.
  ```

  ```text
  C: You are a fresh Goldfish reviewer for docs/designs/quests.md. Read .agents/skills/goldfish/SKILL.md first and follow its implementation-readiness role/output format. Only inspect the design doc, files it explicitly references, and permitted repository metadata to locate those named files. Do not inspect docs/egm/ or use prior context. Return READY or NOT-READY plus every question, with citations; no edits.
  ```

- **what was under review:** `docs/designs/quests.md` at commit `64b0f1b`.
- **reports:** `goldfish-A-comprehension-r5.md`, `goldfish-B-critic-r5.md`, `goldfish-C-readiness-r5.md`
- **comprehension:** A understood the quest pool, verification, UI, storage, and integration; it still questioned whether initial draw is manual and when completion advances.
- **critic findings, ranked:** B's substantive gaps were captured-frame/render synchronization, focus routing when map/HUD changes through alternate inputs, late/duplicate capture callbacks, empty-pool invariants, front-of-camera framing, and storage recovery scope. B also requested surfacing partially missing landmark configuration; this was resolved by stating invalid entries are omitted while remaining quests stay available.
- **readiness verdict:** NOT-READY, 5 questions. C asked about drawing a current frame before capture; capture invalidation/timeout state; completion to next-quest transition; cycle-last ID persistence; and the difference between missing `toBlob` at initialization and a per-capture failure.
- **convergence:** A/C independently asked about initial quest draw and completion transitions. B/C independently questioned render/capture synchronization and the effect of pending capture failure. A/B/C all agreed the overall feature and its code boundaries are understandable.
- **contract note:** reviewers were fresh and barred from `docs/egm/`, but the task messages directed them to follow role prompts from the skill rather than including the skill's full verbatim preamble and role text. This deviation is recorded; no review output was passed to another reviewer.
- **human_review_gate:** passed
- **readiness:** ready

### Round 5 disposition: post-review edits approved by user

- Accepted the concrete lifecycle clarifications: initial draw requires Get quest; completed result stays visible until Another quest; the prior completed ID is available for cycle reset; the eligible pool is immutable for the page lifetime.
- Accepted capture clarifications: render the current primary-camera frame before `toBlob`; snapshot the frame’s camera and viewport; use the near/far frustum rule for behind-camera targets; invalidate on any quest state change and panel/overlay closure; timeout re-enables the shutter and invalidates late/duplicate callbacks.
- Accepted focus/configuration clarifications: omit invalid configured targets while retaining valid ones; block Quest while map is open or HUD hidden; route focus to the visible map target or canvas when closing for overlays.
- Accepted storage clarification: memory-only state remains module-scoped across manager reinitialization for the tab, storage is not retried until reload, and unavailable storage on a new page starts empty.
- C's original Round 5 reviewer verdict remains NOT-READY; it is preserved in the report. The user approved the post-review edits and directed that both readiness and the human review gate be marked ready/passed. Readiness records that human sign-off; it does not change the reviewers' original verdict.
