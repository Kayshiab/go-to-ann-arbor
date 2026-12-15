# ELEPHANT: coffee-shop-quest

feature: coffee-shop-quest
design_doc_path: docs/designs/coffee-shop-quest.md
date_opened: 2026-12-10
current_step: 6
last_update: 2026-12-10
human_review_gate: pending
next_step: /goldfish docs/designs/coffee-shop-quest.md

## Context loaded

- `README.md`, `Web/README.md`, and `Web/js/README.md`: repository map and browser/game boundaries; game entry is `Web/js/main.js`, with Lamp lifecycle, saves, and hot-edit snapshots.
- `Web/js/shop-types.js`: named businesses map to cafe and other categories; rendered storefronts allocate bays and door sides. Sign locations can shift during facade allocation, so purchase points must be checked against visible accessible doors.
- `Web/data/shop-types.json`: generated business types align with city sign indices, including cafes. A candidate business is not yet a verified quest destination.
- `Web/js/city-geodata.js` (targeted name search): checked-in geography includes 7-Eleven, Comet Coffee, and Sweetwaters names. The intended State Street starting doorway and its walkable coordinates remain to be verified.
- `Web/js/main.js` (targeted movement, interaction, teleport, persistence, and snapshot paths): changing travel mode, entering nearby vehicles, and teleporting have multiple entry paths; hiding travel buttons alone cannot enforce quest restrictions.
- `Web/js/controllers.js` (targeted interaction/movement references): movement and vehicle entry live in the controller manager; restriction design must cover controller calls as well as HUD handlers.
- `Web/js/golf-play.js` (opening behavior description): activities already connect interactions, player mode, saved progress, and resume behavior. Reuse those integration patterns without assuming a generic quest system exists.
- `Web/js/town-clock.js`: game calendar and preset time affect world behavior; a four-minute quest needs an explicit elapsed-time policy separate from simulated town time.

## Interview decisions

### User requirements — 2026-12-10

- This chat is the elephant design discussion; challenge scope and assumptions before coding.
- Introduce a barebones quest system with one initial coffee quest.
- Keep a discreet quest button visible on screen at all times.
- Starting the quest places the player on State Street in front of 7-Eleven and removes access to transport.
- Buy one coffee from each of three randomized Ann Arbor cafes within four minutes.
- Doorstep payment suffices; menus are deferred, with possible online-menu integration later.
- Introduce barebones money with a starting balance of $1,000.

### Initial proposals — awaiting user response

- Button opens a brief quest card with an explicit Start action so an exploratory click does not immediately teleport/restrict the player.
- Foot travel only during the run; walking/running/jumping remain available. Temporarily restrict vehicles, mode shortcuts, and map/landmark teleporting; restore access on success, timeout, or abandon.
- Draw three distinct cafes from the downtown pool. The initial suggestion to guarantee a feasible total route was rejected by the user's clarification below.
- Show cafe names, remaining time, progress, and balance. Navigation guidance is being revised below. Any visit order and an explicit doorstep Buy coffee action remain proposed.
- Start with a proposed flat $5 coffee price, not scraped menus; no drink inventory or consumption mechanic.
- Keep quest lifecycle/restrictions, coffee-specific objectives, and wallet concerns small and separate. No general quest scripting system, quest chains, NPC conversations, or backend proposed for v1.
- $1,000 makes affordability largely irrelevant for this quest. Wallet persistence, replay costs, earnings/rewards, and insufficient-funds behavior require explicit decisions.

### Downtown selection — user clarification, 2026-12-10

- All downtown cafes are eligible for randomized selection; do not restrict selection to guaranteed-beatable routes.
- Failure is acceptable. Preserve the four-minute limit without route feasibility guarantees or automatic time extensions.
- Still distinguish difficulty from interaction defects: selected cafes need accessible purchase points aligned with their visible entrances.
- The precise downtown boundary and how to identify its cafe entries remain to be specified.

### Economy — user decisions, 2026-12-10

- Money persists across sessions and quest attempts; the starting $1,000 is an initial balance, not a per-attempt reset.
- Completing the coffee quest awards $50.
- Each coffee costs $5 and repeat completions award $50, confirmed in the timer/entry discussion below. No refunds on failure/abandon.
- Purchases and completion rewards must not be duplicated by repeated input or save/resume behavior; specify the persistence boundary in the technical debate.

### Navigation and leaving — user decisions, 2026-12-10

- Knowing cafe locations should provide part of the difficulty/advantage.
- The user wants some markers because removing guidance entirely could make the quest nearly unplayable. The automatic coarse-area plus nearby-doorway approach is accepted below.
- Leaving mid-run fails the quest. The attempt does not resume or reset; money persists and purchases stay spent. There is no failure reward.
- Closing/reloading or explicit abandonment will be treated as leaving in the proposed design. Background-tab, ordinary map/panel, and development hot-edit behavior still need explicit semantics.
- Accepted navigation: reveal all three cafe names and any-order objectives; automatically highlight coarse, fixed map search areas containing destinations; show an exact doorstep marker only within approximately 25 metres. Coarse areas must not be circles centered on the exact cafe. No distant exact pins, turn-by-turn route, or distance countdown. Roughly two-block areas and a 25 m radius are initial tuning values.
- On failure, remaining at the current position and restoring transport without automatic retry/teleport is proposed; a new attempt requires an explicit Start action.

### Automatic guidance — user decision and source findings, 2026-12-10

- User approved the proposed guidance and explicitly rejected a Hint button. Coarse search areas are available automatically throughout an active attempt.
- Read-only inspection found 52 cafe-classified sign entries across the whole game. Central-area entries include coffee shops, tea-oriented businesses, and duplicate nearby TeaHaus entries; the eligibility definition and physical-business deduplication need decisions before choosing targets.
- Multiple Sweetwaters and Curious Coffee entries have different locations; destination labels must distinguish branches without revealing exact positions at long range.
- The two matched 7-Eleven sign entries are at world coordinates approximately (-104.7, 793.9) and (1268.2, 567.3). Neither has yet been verified as the requested State Street starting shop. Ask for the intended cross street rather than silently choosing a different start.
- Existing map place search uses landmarks/teleport menu locations; it is not a general search over the cafe sign catalog. All teleport-producing map actions still need restriction during the quest.

### Implementation details resolved in the final plan

- Generic entry pricing for future quests is not necessary to settle this quest's billing. Coffee uses only a $15 minimum-balance check and $5 deductions at doors, confirmed below.
- Ordinary map/search access; initial coarse-area size and discovery radius may be tuned after playtesting.
- Apply the approved 2 km eligibility radius from the start; physical cafes need duplicate sign entries deduplicated. Tea shops are included.
- Verified purchase-door points and safe sidewalk starting point near the resolved 318 S State Street address.
- Timer implementation details: hot edits, startup readiness, and deadline/payment ordering. Confirmed policy is continuous elapsed time through maps/panels/background tabs; leaving fails rather than resuming.
- Retry behavior and post-quest player location.
- Interaction mapping across keyboard/controller/touch and conflicts with vehicle/activity interactions.
- Scope of transport restrictions, map visibility, resets, flyovers, other activities, and split screen.
- Forced midday uses normal cafe opening-hour rules, as confirmed below; no quest-specific opening-hours override.

### Tea shops and start address — user decisions and verification, 2026-12-10

- Tea shops count as eligible destinations. Use the game's cafe classification as the starting category, including tea businesses, subject to the downtown boundary and deduplication of physical locations.
- The intended 7-Eleven is the one by ONDO. Resolved to 318 S State Street: the Downtown Development Authority directory lists 7-Eleven there, and ONDO's official site gives its address as 324 S State Street.
- Sources: https://www.a2dda.org/wp-content/uploads/2023/05/43201_Map_REV_hires-2-05-2023.pdf and https://www.ondobakery.com/ . The directory is a 2023 publication; it establishes the intended location, not current opening status.
- Read-only inspection of checked-in `Web/data/address-search.json.gz` found 318 S State St at world (598, 106). This is an address anchor, not yet a verified safe player spawn or door interaction point.
- The State Street branch is absent from the matched named 7-Eleven signs. Do not substitute the Main Street or South University sign entries. The intended address can still anchor the quest start without depending on a sign name lookup.

### Timer, drink cost, and quest entry pricing — user decisions, 2026-12-10

- The clock continues during map viewing, quest-panel viewing, and another browser tab. Closing/reloading fails the attempt.
- The four-minute timer starts only once the starting location is loaded and playable.
- Drinks cost $5 each, the initial proposed balance requirement is $15, and repeat successful runs award $50.
- The quest system should support a price to start a quest; the user suggested using that price for the start check.
- The earlier ambiguity about deducting an entry price is resolved by the subsequent billing clarification below.

### Billing clarification — user decision, 2026-12-10

- Check that the persistent wallet has at least $15 before accepting a start.
- Starting the coffee quest deducts no money. Deduct $5 at each of the three selected cafe doors, once per objective.
- The user's corrected message removes the earlier wording about having only $15 during the quest. Do not introduce a separate quest wallet, reserve funds, cap the visible wallet at $15, or overwrite the player's balance.
- Starting at $1,000, buying one drink and failing leaves $995. Buying all three and collecting the $50 reward leaves $1,035.
- Selected cafes are distinct physical locations; duplicate sign entries must not count as separate objectives.

### First technical proposal — pending discussion, 2026-12-10

- A small quest manager owns lifecycle, deadline, objective completion, and active restrictions; one coffee quest definition supplies targets, start anchor, minimum balance, purchase costs, and reward.
- A persistent wallet owns balance changes. Start checks $15 without a charge; purchases deduct once, and terminal success pays once. Quest bookkeeping and wallet changes need a coherent persistence record to prevent duplicate charges/rewards.
- `main.js` connects manager, HUD, map areas, scene markers, and frame lifecycle. Transport/teleport restrictions must be enforced at behavior entry points, not only by hiding buttons.
- On reopening, any persisted active attempt becomes failed; retain the actual balance and restore ordinary travel. Background tabs continue the same deadline. Starting readiness must precede timer creation.
- Proposed v1 boundaries: one active quest, single-player quest runs, and no menus/inventory/backend. The opening-hours override was rejected in favor of forced daytime below.
- These were initial components and boundaries, not a file-level implementation plan; subsequent section reviews are recorded below.

### Single player and daytime — user decisions, 2026-12-10

- Quest runs are single-player. User accepted disabling quest starts during split screen and disabling split-screen joining during a quest.
- User rejected always-open quest exceptions and requested daytime instead. Start the run with the game's midday preset and use existing cafe hours.
- Source verification: `main.js`'s `selectTime` updates shop hours via `townTime`; `shop-types.js`'s cafe schedule is fully open at midday. The displayed clock and activity clock assign slightly different midday hours, but both are well within the cafe open interval; do not change the clock subsystem just to unify them.
- Implementation proposal: lock time-of-day changes during preparation/active play and restore the previous time selection on every terminal path, including recovery after leaving. The real elapsed quest deadline is independent of the selected world-time preset.

## Section status

- Section 1 (Problem): initially approved 2026-12-10 by "yep"; subsequently amended under explicit user instructions to include the 2 km student area and separate daytime cafe/nighttime bar quests. Current version remains five sentences.
- Section 2 (Technical Plan): initial plan approved with scope revision 2026-12-10; amended for the user's confirmed fixed 06:00/18:00 periods, current-time preservation, open-venue selection/recheck, and exclusion of venues closing during the four-minute window. Selection now happens after loading immediately before activation.
- Section 3 (Alternatives): initial section approved 2026-12-10 by "yep"; amended to twenty-one entries reflecting the new first-version decisions. Forced midday and open-now-only selection are explicitly superseded/rejected.
- Section 4 (Detailed Implementation): finalized at the user's request, then amended for the confirmed first-version changes. Enumerates twenty files: five new game modules including pure shared shop-hours logic, nine existing integration files, three test files, and three README changes. Uses drink-quests.js/drink-quests.test.mjs for both definitions, with no meter/menu implementation. No implementation code written; Goldfish and the implementation review gate remain pending.

## Technical Plan scope feedback — 2026-12-10

- User explicitly includes South University and describes the pool as anywhere a student could go on foot in a normal day. Administrative downtown/central-campus area labels must not exclude these destinations.
- Read-only cafe coordinate inventory confirms South University/central-campus entries as well as neighborhood locations. Existing district-label filtering would exclude valid South University businesses such as Vertex Coffee Roasters.
- A 2 km horizontal radius around the 318 S State starting anchor was proposed, then approved by the user with "Thats perfect".
- The radius would include the game's Argus Farm Stop - Packard Cafe and The Drip House entries, in addition to Main Street, Kerrytown, State Street, South University, and campus cafes. It excludes much more distant city-wide entries.
- The four-minute deadline and acceptance of difficult/unwinnable draws remain unchanged. Catalog eligibility is separate from route feasibility.

## Elephant handoff — 2026-12-10

- All four sections are written and the Elephant design phase is complete. The final section was finalized at the user's request before preparing the PR.
- Pre-handoff check: Problem has five plain-English sentences and identifies players; Technical Plan components map to nineteen enumerated implementation files; seventeen Alternatives entries explain rejected/deferred approaches; Detailed Implementation has no unenumerated "and similar changes", "etc.", or "the other handlers" instructions. No implementation code or test files have been created.
- User explicitly chose a coffee-design-only PR. Include only `docs/designs/coffee-shop-quest.md` and this ledger; the earlier peanuts READMEs/ledger remain separate local changes.
- The user's fork is `Ruchiraangad/go-to-ann-arbor`; its parent/main project repository is `eecs498-aase/go-to-ann-arbor`. PR target is the parent's `main`, whose checked head is `7d3faa9be43a987f038354075f7ba4bb0e748f72` and matches this checkout's source baseline.
- `Web/js/README.md` and `Web/README.md` are absent from that target base. Their implementation entries explicitly allow creation at those paths without requiring the separate peanuts drafts; the root README change also works without the local peanuts navigation table.
- Goldfish validation has not run. `human_review_gate: pending` remains a record of the later gate, not an implementation approval. Next: `/goldfish docs/designs/coffee-shop-quest.md`.

## Initial future ideas requested — 2026-12-10 (nighttime scope later promoted)

- User requested menu integration as a future extension. Preserve it separately from the current fixed $5 doorstep purchase; menu sources, item choice, and future prices remain undesigned.
- User initially requested nighttime bar runs as a future idea. The subsequent explicit first-version revision below promotes this to a separate current quest and supersedes the earlier forced-midday behavior.
- Menu integration remains future scope; the initial placement of nighttime bars under Future ideas was replaced by the confirmed two-quest design.
- The design-only PR is now open as https://github.com/eecs498-aase/go-to-ann-arbor/pull/51 . Publish these notes to its existing `codex/coffee-shop-quest-design` branch.

## First-version scope reopened — 2026-12-10

- The user explicitly chose "Change the first version too" for time-gated cafe/bar quests and opening checks. This supersedes the prior forced-midday cafe-only version; do not retain a hidden always-open exception.
- Treat these as two separate quest definitions: cafe/tea-shop purchases available during daytime, and bar drink purchases available at night. Keep the current world-time selection rather than switching it to midday at start.
- Venue opening status must matter to purchasing. The existing game models cafe/bar schedules by business category; this is the available first-version schedule data, not a per-venue real-world opening-hours service.
- User chose fixed 06:00–18:00 daytime and 18:00–06:00 nighttime in the game clock.
- User chose open-venue selection with purchase-time rechecks, then strengthened it: a venue closing during the four-minute window must not be selected.
- The earlier handoff/approvals describe the initial version. All four sections have now been amended to the explicitly confirmed rules below; implementation remains gated on the subsequent Goldfish/human review process.

## Further future ideas requested — 2026-12-10

- Add a caffeine meter in a future version, persisting across quests and game sessions.
- Add a drunkenness meter in a future version, persisting across quests and game sessions.
- Meter effects, caps, decay, and how elapsed time away from the game affects them are not yet designed. These meters and menu integration remain outside the first-version implementation scope.

## Confirmed opening-window rule and amended handoff — 2026-12-10

- User's final availability rule: if a cafe will close inside the four-minute attempt, it must not be in the quest. Apply the same rule to bar venues.
- Evaluate the full window after location preparation, immediately before activation/target selection. This prevents a loading delay from invalidating an earlier opening-window check. Recheck the chosen quest period and $15 balance there too.
- Use the existing in-game category schedules and named-business threshold, shared through a pure shop-hours module. A scheduled closing at the four-minute endpoint is excluded conservatively; overnight bar intervals are handled across midnight.
- Under Now, world time advances normally; under fixed presets it stays fixed. The elapsed deadline continues in either case. Manual time changes are locked while playing, but the quest never forces midday or rewinds the clock.
- Fewer than three full-window-open venues disables that quest. No radius expansion, closed-venue substitution, automatic type change, or time extension.
- Both definitions retain the shared start, three stops, four minutes, 2 km pool, $15 check without fee, $5 purchases, and $50 repeatable reward. Eligibility period is checked at start/activation; an already active quest stays the same if the clock later crosses a period boundary.
- Current source of truth is the amended design titled "Café and bar drink quests" at the unchanged slug/path. It has four complete sections, twenty enumerated implementation files, twenty-one Alternatives entries, and three future-only ideas: menus, persistent caffeine, persistent drunkenness.
- No implementation code or tests were created. Publish the two documentation files to the existing PR 51 branch; then hand off to `/goldfish docs/designs/coffee-shop-quest.md` with `human_review_gate: pending`.
