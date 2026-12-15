---
feature: SPEC
design_doc_path: SPEC.md
date_opened: 2026-12-10
human_review_gate: skipped-solo
rounds: [1, 2, 3]
---

# Goldfish review of SPEC.md

Three rounds maximum. The reviewer verdicts and the human review gate are recorded independently.

## Round 1 · 2026-12-10

- **Agent type** Three fresh Codex subagents with no shared history.
- **Prompt record** Each received the corresponding comprehension, critic, or readiness task in condensed wording with the same restriction to the draft, explicitly referenced files, and locating metadata.
- **Reviewed** Root `SPEC.md` after the immediate cash-credit edit.
- **Reports** [A](goldfish-A-comprehension.md), [B](goldfish-B-critic.md), [C](goldfish-C-readiness.md).
- **Verdicts** A comprehended the core loop and flagged ambiguity. B found four high-priority gaps and three additional decisions. C reported NOT-READY with six questions.
- **Convergence** Bank identity and placement, pursuit ownership, escape rules, and outcomes before pickup.
- **Contract note** Reviewers received no prior design discussion or ledger content.
- **human_review_gate:** pending
- **readiness:** not-yet

### Proposed disposition

Use a permanent branch ID and a curated entrance for every bank, with a compact fictional room reached through an explicit doorway interaction. Let the owner complete an alert without cash but end the robbery without a payout if they leave the lobby before pickup. Keep robbery pursuit attached to the owner and independent of traffic incidents. Support foot and road-car getaways, treat teleporting or switching to unsupported travel as abandonment, and preserve completed rewards until an in-game reset, page reload, or the owning local player leaves. Specify input priority, pause behavior, per-view feedback, and outcome precedence alongside these rules. Human approval of edits is pending.

The user approved the proposed revisions. Applied them to the root draft, including lifecycle precedence, clean separation from traffic pursuit, and a curated registry with one playable entrance per branch.

## Round 2 · 2026-12-10

- **Agent type** Three fresh Codex subagents with no shared history.
- **Prompt record** Condensed comprehension, critic, and readiness tasks. Reviewers were limited to the draft and explicitly referenced files, with metadata only for locating them. Readiness treated routine implementation decisions and tunable values as delegated.
- **Reviewed** Root `SPEC.md` after the approved first-round revisions.
- **Reports** [A](goldfish-A-comprehension-r2.md), [B](goldfish-B-critic-r2.md), [C](goldfish-C-readiness-r2.md).
- **Verdicts** A comprehended the revised design. B identified six substantial issues and minor clarifications. C reported NOT-READY with one question.
- **Convergence** Car capture, same-frame alert and exit, and mode switching that relocates the player.
- **Contract note** Reviewers received no prior design discussion or ledger content. A and B are recorded as condensed reports.
- **human_review_gate:** pending
- **readiness:** not-yet

### Proposed disposition

Allow capture in a road car after it stays stopped within reach of a robbery officer for a short visible window. Cruiser contact alone does not count. Keep officers outside the lobby and process a warning threshold reached on the exit update before departure. Only active, reachable responders block escape. Preserve the player-one traffic behavior and reserve responders to one incident at a time. Specify per-player lobby views and outdoor save anchors. Count an actual map or mode-menu relocation as abandonment and keep nearby vehicle entry and exit eligible. Treat hiding split screen or losing the second controller as departure for the robbery feature, clearing player two's balance and freeing any attempt and lobby. Validate a quiet route as part of the reference bank playthrough.

The user approved the proposed disposition. The draft now specifies stopped-car capture, reachable responders, lobby isolation, relocation and split-screen departure rules, and a quiet-path validation case.

## Round 3 · 2026-12-10

- **Agent type** Three fresh Codex subagents with no shared history.
- **Prompt record** The same condensed instructions used for round 2.
- **Reviewed** Root `SPEC.md` after the approved second-round revisions.
- **Reports** [A](goldfish-A-comprehension-r3.md), [B](goldfish-B-critic-r3.md), [C](goldfish-C-readiness-r3.md).
- **Verdicts** A comprehended the full loop. B identified five substantial gaps and additional edge cases. C reported NOT-READY with one question.
- **Convergence** Lamp live restore handling. Reviewers also identified incomplete rules for lobby access during pursuit and for source mapping across data changes.
- **Contract note** Reviewers received no prior design discussion or ledger content. A and B are recorded as condensed reports.
- **human_review_gate:** skipped-solo
- **readiness:** ready
- **Readiness basis** Explicit user override. Reviewer C returned NOT-READY, and the open findings remain recorded below.

### Disposition

The requested three-round limit has been reached. Recommended Lamp behavior is to terminate any active attempt as abandonment, reverse its pickup credit once, restore settled balances and running cooldowns, and return lobby visitors to the street. Block all lobby entry for an owner on a getaway. The final reviewed draft and verdict remain recorded above.

The user confirmed they are working solo and approved proceeding through the human review gate.
