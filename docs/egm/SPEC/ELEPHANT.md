# Elephant design ledger for bank robberies

feature: SPEC
design_doc_path: SPEC.md
date_opened: 2026-12-10
current_step: 5
last_update: 2026-12-10
human_review_gate: pending
next_step: Review the four sections of SPEC.md

## Context loaded

- `README.md` describes the static browser game and its Ann Arbor setting.
- `Web/js/shop-types.js` already defines banks as a shop category.
- `Web/js/shop-kits-b.js` defines the bank lobby kit and its staff placements.
- `Web/js/shop-interiors.js` and `Web/js/main.js` assemble and load shop interiors.
- `Web/js/wanted.js` tracks driving offenses and shows wanted stars.

- `Web/js/traffic.js` manages vehicle pursuit, loss conditions, and traffic stops.
- `Web/js/split-screen.js`, `Web/js/gamepad-controls.js`, and `Web/js/touch-controls.js` are integration points for player ownership and inputs.

## Interview decisions

- The user requested a root-level design draft in `SPEC.md` with high-level steps and prose only.
- Each gameplay bank needs a safe and guards. The player can take cash and may have to escape police.

- The user chose the existing bank category.
- The draft proposes guard-triggered pursuit, cash credited immediately on pickup, with the credit reversed on capture or abandonment, and a session balance.

## Section status

All four sections are drafted and await feedback.
