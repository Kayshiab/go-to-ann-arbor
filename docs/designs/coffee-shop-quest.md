# Café and bar drink quests

## 1. Problem

Players can freely explore Ann Arbor, but the game needs small, repeatable challenges that give them a reason to navigate downtown and the surrounding student areas on foot. A single player starts outside the 7-Eleven by ONDO on South State Street and buys a drink at three randomly selected venues within four minutes: cafés or tea shops for the daytime quest, and bars for the nighttime quest, all within 2 km of the start. The offered quest follows the current game time, selected venues must stay open for the whole attempt, and broad search areas plus nearby entrance markers make unfamiliar places discoverable while rewarding local knowledge. A persistent wallet starting at $1,000 makes each $5 purchase count, with a $15 balance required to start, a $50 completion reward, and purchases kept spent when an attempt fails or the player leaves. The supporting quest system should make these two activities possible while remaining small enough to extend when another quest is added.

## 2. Technical Plan

The feature has three responsibilities: a quest manager controls one active attempt, two drink-quest definitions describe their rules and destination categories, and a saved player profile owns money and purchase progress. The existing game remains responsible for movement, scenery, cameras, time, and rendering. A shared opening-hours helper uses the game's existing schedules so quest availability and the rendered businesses agree. There is no backend.

```mermaid
flowchart TD
    UI[Quest button, progress, and purchase action] --> Q[Quest manager]
    C[Daytime cafe and nighttime bar definitions] --> Q
    H[World clock and shared venue schedules] --> C
    Q --> P[Saved profile: wallet and attempt]
    Q --> G[Game actions: start placement and travel restrictions]
    Q --> N[Map search areas and nearby doorway markers]
    G --> Q
```

### Quest availability and opening hours

Offer two separate quests: Coffee Run for cafe-classified businesses, including tea shops, and Bar Run for bar-classified businesses. Both use the agreed State Street start, 2 km eligibility radius, three purchases, four-minute limit, $15 minimum balance, $5 unit price, and $50 completion reward. Only one attempt can run at a time.

Daytime is 06:00 inclusive to 18:00 exclusive in the game's clock; nighttime is 18:00 inclusive through midnight to 06:00 exclusive. Show both quest cards with their hours and disable the one outside its period. Do not force midday or switch the player's chosen time preset to make a quest available. Lock manual time changes during preparation and active play, while Now continues to advance normally. The quest's elapsed deadline is independent of the world clock; fixed world-time presets do not pause the four-minute countdown.

Choose only venues that are open for the entire upcoming four-minute attempt. At the final readiness point, project each venue's existing opening schedule across that window and exclude any venue scheduled to close at or before its end. Checking only that the venue is open now is insufficient. The check happens immediately before selecting the three targets and starting the countdown, so streaming/loading cannot consume the available opening window. Under Now, project the advancing Ann Arbor world time; under a fixed preset, world time remains at its selected hour throughout the elapsed attempt.

Use the current game's category schedules and its per-business opening threshold, including bar hours that extend past midnight. These are in-game hours, not independently fetched real-world venue schedules. Shared pure schedule logic keeps selection, purchase checks, and rendered opening state consistent. Fewer than three qualifying venues makes the quest unavailable with an explanation; do not substitute closed venues, widen the radius, or change the time. Recheck opening status at every purchase as a safeguard, and refuse an unexpectedly closed venue without spending or silently replacing a target.

Period availability is checked when Start is requested and again at activation. Once active, the chosen quest remains that quest if the clock crosses 06:00 or 18:00; it can finish within its original four-minute limit provided its venues remain open. A different time period never automatically changes cafe targets into bars or the reverse.

### Starting and ending a run

The discreet Quests button remains available during normal play, full-map viewing, and reduced-HUD view. It opens the two quest cards, rules, current balance, and explicit Start actions. Starting requires the matching time period, at least three qualifying venues, at least $15, no existing attempt, no split-screen session, and no active golf or fishing activity. The balance requirement is a check, not an entry charge.

An accepted start enters preparation, saves the selected quest and current time preset, prevents repeated starts and ordinary travel/time changes, and places the player on foot on a safe sidewalk outside 318 S State Street. The checked-in address anchor is approximately world (598, 106); the actual spawn must be outside the facade and validated against movement collision. Prepare nearby ground and the initial presentation before the timer runs. Immediately before the first rendered, controllable attempt frame, recheck period, wallet, and full-window venue eligibility, choose three distinct qualifying targets, save activation, and establish the deadline. Preparation failures charge nothing and release controls.

The run ends on the third committed purchase, timeout, or abandonment/leaving. Success awards $50 once; failure awards nothing and keeps purchases spent. Cleanup removes guidance, restores ordinary travel/time-control access, and leaves the player at their current position. It does not rewind the world clock, restore their pre-quest location, reset money, or start another attempt. Manual retries use a fresh draw and the current time/venue availability, with repeat completion rewards and no cooldown.

### Destination selection and navigation

The agreed student-walkable boundary is a 2 km horizontal radius from the 7-Eleven start, including South University, central-campus businesses, downtown, Kerrytown, and nearby neighborhoods represented in the game. This is a geographic eligibility boundary, not a walking-time estimate or a guarantee that three stops fit the four-minute quest. Use the game's cafe or bar classification for the selected definition; consolidate duplicate signs for one physical business while keeping separate branches distinct. Filter by the required full-window opening test, then choose three without replacement. There is no route balancing or time extension.

Each catalog entry identifies the venue, category, broad area, opening identity, and purchase point at its rendered entrance. Resolve the actual storefront bay and door side, not only the original map point or sign center. Validate the source catalogs and entrances against the rendered city before release. Missing or inaccessible entrances are implementation defects to fix, not intended difficulty.

Show all three names at activation and permit any visit order. The map and minimap show automatic fixed 200 m search squares anchored to the world grid; a square contains its venue but is not centered on it. Associate A/B/C objective identifiers and broad area labels with the squares. Do not provide distant exact pins, quest route arrows, distance counters, or a Hint button.

Within about 25 m, show a local doorway marker for an uncompleted selected venue. It disappears outside that radius and after completion, with no offscreen direction arrow. Buying requires the player on foot within about 2.5 m of the correct exterior entrance, at a compatible height, with the venue currently open. It must not work through a wall or from another floor. A fresh interaction press or explicit touch action buys one drink. Approaching a door, holding the button, or visiting an unselected venue does not spend money.

### Money and durable progress

The versioned profile stores the real wallet balance, attempt counter, quest/attempt identity, preparation/active/result state, target IDs, purchased IDs, starting time preset, and terminal reason. Preparing attempts can have no targets yet; active and terminal attempts activated for play have exactly three targets. Money uses integer cents. Only a genuinely absent profile initializes to $1,000.

Validate the attempt, deadline, objective, current opening status, proximity, and funds before saving a purchase. Commit the new balance and objective together before acknowledging it. The third purchase saves its $5 deduction, terminal success, and $50 reward together, preventing duplicate charges/rewards from repeated input or interrupted writes. No entry payment, separate quest wallet, reserved budget, or meter state is introduced.

A failed write does not apply or acknowledge a purchase in memory. Explain the save error, and disable new starts/money actions when persistence is unavailable. Report invalid saved data instead of resetting an existing balance. Terminal cleanup still releases the player's controls even if its status write fails; interrupted-record recovery can finish that failure later.

### Timing, leaving, and development edits

Use one monotonic elapsed-time deadline, not accumulated frame deltas or simulated town time. Maps, panels, lost focus, and background throttling do not extend it. Every purchase checks expiry directly. At or beyond the deadline, failure takes precedence; a third purchase committed strictly before it succeeds.

Persist preparation from its beginning and mark activation before acknowledging the active run. Closing, reloading, or navigating away fails an unfinished attempt. A page-hide handler covers normal navigation/back-forward caching, and startup recovery covers termination without an event. Recovery preserves the committed wallet and fails the saved attempt before enabling another Start. Visibility changes alone do not fail it.

An in-place Lamp development edit retains the same manager, quest ID, targets, deadline, and purchases rather than recovering a new visit. It cannot reroll targets or reset the clock. Rebind the retained session to rebuilt UI/geometry, recheck current opening data, and release restrictions on every terminal path. A genuine reload always follows failure recovery and the game's ordinary world-time startup behavior.

### Enforcing the activity boundaries

During preparation and active play, prevent switching transport modes; entering vehicles, buses, boats, or trains; teleporting from map clicks/search/landmark buttons; resetting/returning to starts; launching flyovers; starting golf/fishing; changing time manually; or joining split screen. Guard actions before side effects, and reflect disabled actions in the UI. Internal quest placement has a narrow authorized path.

Walking, running, jumping, normal cameras, map orientation/search, and sound remain available. Existing map search can highlight streets/landmarks, but do not add exact quest venues or feed them into route generation. Guard all search navigation against teleporting. The city simulation and opening schedules continue normally.

Use the existing keyboard/controller interaction path for purchases and the equivalent explicit touch button. Keep the Quests button/panel reachable by all input methods. This version has two local single-player quests; accounts, cloud saves, concurrent-tab coordination, real menu integration, consumption/inventory, persistent caffeine/drunkenness meters, and a quest scripting language are outside scope.

Validate state transitions, wallet arithmetic, failed writes, deadline ordering, period boundaries, full-window opening eligibility, overnight hours, and duplicate input in focused tests. Running-game checks cover both venue catalogs, spawn/entrances, markers, input methods, current-time preservation, background tabs, and blocked travel paths. Detailed Implementation enumerates the file scope.

### Future ideas (outside this version)

- **Menu integration:** integrate venue menus so later quests can offer menu-based purchases instead of the single fixed-price doorstep action. Menu sources, item selection, and pricing need a later design.
- **Persistent caffeine meter:** track caffeine across quests and game sessions. Effects, limits, decay, and behavior while the game is closed need a later design.
- **Persistent drunkenness meter:** track drunkenness across quests and game sessions. Effects, limits, decay, and behavior while the game is closed need a later design.

Nighttime Bar Run and opening-hours eligibility are first-version requirements, not future ideas.

## 3. Alternatives

- **Limit eligibility to formal downtown districts.** Rejected because students also walk to South University, central-campus, and nearby neighborhood businesses. The agreed 2 km radius covers the broader area without district-label exclusions.
- **Select venues from the entire city.** Excluded because the intended pool is the student-walkable area around the State Street start, while the game contains much more distant businesses.
- **Guarantee beatable routes or extend the timer for long draws.** Rejected because the user accepts difficult draws and failure. Opening eligibility does not introduce route balancing; retain the four-minute deadline.
- **Require coffee-only businesses.** Rejected because tea shops count in Coffee Run. Bar Run is a separate definition using bar-classified businesses.
- **Remove all destination guidance.** Rejected because unfamiliar destinations could become nearly unplayable. Coarse regions preserve exploration and local doorway markers make the final action legible.
- **Show exact pins, quest routes, or distance counters from far away.** Excluded because knowing/finding the venues is part of the challenge. Nearby markers and automatic broad regions give the agreed amount of assistance.
- **Add a Hint button or hint penalty.** Explicitly rejected; search regions are automatic.
- **Charge $15 upfront, reserve a prepaid budget, or replace the wallet with $15.** Rejected by the billing clarification. Start checks the persistent balance, then each purchase deducts $5.
- **Reset money or refund completed purchases after failure.** Rejected because spending persists. Failure earns nothing; each successful completion earns $50.
- **Resume an attempt after closing/reloading.** Rejected because leaving fails it. Preserve committed money and require another explicit Start.
- **Accept purchases while a selected venue is closed.** Rejected because opening hours must matter in the first version. Selection and payment use the existing game's shared opening rules.
- **Count time by summing frame steps.** Excluded because maps/background tabs and clamped simulation steps would extend attempts. Use an elapsed deadline checked before payments.
- **Fail a run on every in-place development edit.** Excluded because Lamp preserves the running game across hot edits; retain its attempt/deadline. Actual reloads still fail it.
- **Enforce restrictions by hiding buttons alone.** Excluded because controller/keyboard, boarding, map, reset, and flyover entry paths can mutate the player independently. Guard those actions too.
- **Implement menus, inventory/consumption, caffeine, or drunkenness now.** Deferred because doorstep payment is sufficient for this version. Menu integration and persistent caffeine/drunkenness meters are explicitly retained as future ideas; their prices, effects, and decay are not designed here.
- **Support split-screen quests or a multiplayer economy.** Rejected for this version; quests are single-player and split-screen starts/joining are guarded.
- **Build a quest scripting platform, account backend, or cloud wallet first.** Deferred because two small definitions can share a local lifecycle and wallet without those systems.
- **Force every attempt to midday or temporarily change its world time.** The original cafe-only approach was superseded by the user's explicit first-version change. Offer Coffee Run by day and Bar Run by night using the existing selected time.
- **Use one quest that silently changes its venues when day becomes night.** Excluded because these are separate quests. Availability is checked at start/activation; an active definition and its chosen targets stay fixed.
- **Check only that venues are open when selected, allowing them to close during the attempt.** Explicitly rejected by the user's latest clarification. Select only venues that remain open for the full four-minute window, evaluated after loading immediately before activation; still recheck at doors.
- **Use astronomical sunrise/sunset for quest periods.** Rejected in favor of the user-approved fixed 06:00–18:00 daytime and 18:00–06:00 nighttime in the game clock.

## 4. Detailed Implementation

The implementation scope is the twenty files below: five new game modules, nine existing game/page integration files, three focused test files, and three README changes. No implementation code has been written by this design session. Changes outside this list require a design amendment. The design and EGM ledgers remain process artifacts maintained by their workflows.

### `Web/js/quest-profile.js` (new)

**What changes:** Add a browser-independent profile store with injected raw-read and whole-record-write adapters. A version-one record contains a safe-integer cent balance, monotonically increasing attempt counter, and optional current/last attempt. An attempt contains a quest ID, run identity, preparing/active/succeeded/failed phase, target/purchased destination IDs, starting world-time preset, and terminal reason. Preparing records may have an empty target list; activated attempts have exactly three distinct targets, with purchased IDs a unique subset. Do not store a reserved quest budget, entry charge, caffeine, or drunkenness.

Distinguish an absent key from unreadable storage, malformed JSON, unsupported versions, and invalid records. Only genuine absence initializes 100,000 cents, after a successful write. Reject invalid/negative money, duplicate IDs, unknown quest IDs, or inconsistent terminal state; never replace an unreadable wallet with a new one.

Commit a complete replacement record before acknowledging it in memory. Start checks at least 1,500 cents and deducts nothing. Each accepted selected-venue purchase commits a 500-cent deduction and that completed objective together. The third purchase commits its deduction, 5,000-cent reward, and terminal success in the same update. Repeated objective/final input cannot charge or reward again. Both quest IDs use the same wallet.

A failed write leaves the last committed money/progress unchanged and returns an actionable error. Disable starts and money actions while storage is unavailable. Terminal control cleanup must still happen when a failure-status write cannot be persisted; recovery can resolve the unfinished record later without a payout. A new-page visit fails saved preparing/active attempts; hot reattachment does not run boot recovery again. The starting preset identifies the current world-time mode for hot reattachment; the quest lifecycle leaves that mode unchanged.

**Why:** One saved record gives money/progress consistent acknowledgement semantics across purchases, terminal rewards, failures, and interruptions.

### `Web/js/quest-system.js` (new)

**What changes:** Add a small manager with injected profile store, monotonic elapsed clock, world-clock projection, random source, and a registry of the two drink definitions. Definitions supply ID/label, availability period, venue category, duration, objective count, prices/reward, and restriction policy. Only one attempt may prepare/run at once.

Expose operations for availability, start/preparation, activation, fresh purchase requests, expiry, abandon, new-page recovery, state subscription, and action-permission queries. Validate period, funds, single-player/activity state, and a qualifying catalog at Start. Persist preparation with no chosen targets yet. Once location readiness is complete, take an activation clock sample, recheck the selected definition's period/funds, and filter the catalog for venues open through the entire corresponding four-minute world-time window. Draw three without replacement only then. Persist targets/active state and establish the matching 240,000 ms elapsed deadline on the first controllable frame. Do not use a pre-loading opening check as the final check.

If the period changed or fewer than three venues qualify at activation, fail preparation without spending, release restrictions, and explain why. Never switch the selected definition or broaden the radius automatically. Reject duplicate Starts and stale readiness completions by run ID. Once active, crossing 06:00/18:00 does not replace its definition/targets or cancel it; the venue-open/deadline checks still apply.

Check expiry before frame-driven input, on focus/visibility return, and inside every purchase operation. Display nonnegative ceiling seconds remaining. At or past the deadline, timeout precedes a purchase; a committed third purchase strictly before it wins. A currently closed venue cannot accept payment. A changed/removed destination cannot silently reroll itself; report the defect and end without extra spending if it cannot be resolved.

Use idempotent terminal notifications for success, timeout, abandoned, left, preparation failure, and destination unavailable. Keep the manager and deadline through same-page hot edits; recover genuine new visits as failure. Page-hide/back-forward returns cannot resume an attempt, while visibility alone does not fail one. Expose a narrow internal placement permission that is never left enabled across an asynchronous wait.

**Why:** Shared lifecycle rules support two quests without duplicating economy/timer logic or turning a world-time preset into the countdown clock.

### `Web/js/shop-hours.js` (new)

**What changes:** Extract the existing category HOURS data and scalar opening-share calculation into a pure module. Preserve all existing schedule values and their daily/overnight behavior. Export category share-at-hour, the named-business open threshold, current-open status, and full-window-open eligibility. The existing threshold is the fractional part of business number multiplied by 0.6180339; a named business is open when that threshold is at most its category share minus 0.001, matching the storefront/interior rules.

Compute continuous open intervals for the named business from the existing piecewise-linear opening/closing ramps and threshold, including intervals shifted across midnight. For an advancing Now projection, require an interval already open at activation whose closing instant is strictly later than the four-minute endpoint. Exclude closures at the endpoint as well as inside it. A fixed preset has a constant world-hour projection, so require the venue open at that hour throughout the attempt's elapsed window. Do not rely on endpoint samples that could miss a closure/reopening inside a longer interval or on an arbitrary minute-step scan. Invalid kinds/identities are not eligible.

The pure helper uses supplied category/business data and projected world times, with no DOM, Three.js, mutable global clock, or external service access. The first version's hours are simulated game schedules, not individually scraped real-world opening hours.

**Why:** Selection and purchase eligibility need testable predictions, and sharing the existing calculation avoids inventing a second notion of whether the visible business is open.

### `Web/js/drink-quests.js` (new)

**What changes:** Define Coffee Run and Bar Run. Both use the (598, 106) start-address anchor, 2,000 m horizontal radius, three targets, 240 seconds, 1,500-cent minimum balance, 500-cent purchases, 5,000-cent reward, 200 m world-grid search squares, 25 m marker radius, and 2.5 m purchase radius. Coffee Run accepts cafe-classified businesses, including tea shops, and is available at 06:00 inclusive to 18:00 exclusive. Bar Run accepts bar-classified businesses and is available at all other hours. Use stable distinct quest IDs; neither definition changes the selected world time.

Build catalogs from the loaded geography/sign list and shop-type data passed by main. Filter by category and inclusive original-coordinate radius. Normalize names for matching while retaining their display spelling. Group equal normalized names no more than 12 m apart as duplicate signage for one physical location, retain grouped source IDs, and pick a deterministic canonical member. Stable destination identity includes category, normalized name, and metre-rounded canonical original coordinates, rather than transient facade rows or array positions. Keep separate branches distinct. Verify nearby TeaHaus entries consolidate without merging independent venues.

The intended source pool includes every cafe/bar-classified physical location inside the radius. Expose catalog inspection results for unresolved rendered fronts. Missing/inaccessible entrances must be fixed or surfaced as explicit data/design blockers; do not shrink the pool to a few convenient venues. At runtime use the shared full-window opening helper at activation, then select three qualifying destinations without route balancing. Time-unavailable and fewer-than-three-open reasons are separate from missing-frontage defects.

Compute exterior doorway points from injected frontage metadata. Match the shader's 1.12 m door: center 0.8 m from the left bay edge for a left-side door, otherwise 0.8 m from the right edge. Transform by the bay's direction/outward normal plus a small exterior offset and sample its walkable height from the terrain adapter. Resolve grouped duplicate signs to the same physical entrance. Derive fixed search cells from resolved entrances so each shown cell contains its venue; use A/B/C labels and broad areas to distinguish branches or shared cells without revealing coordinates/distances.

Buying requires a selected uncompleted target, current opening status, a foot player not riding/on a bus/fallen/ragdolled, horizontal range at most 2.5 m, vertical difference at most 1.5 m, and the exterior side of the facade. Require the player outside the owning footprint and a clear path to the exterior interaction point through injected geometry checks. If several targets qualify, choose nearest then stable-ID order. Use Buy coffee or Buy drink labels according to the active definition.

Resolve a safe sidewalk spawn outside 318 S State using existing collision-aware placement. The address point is an anchor, not proof of a valid spawn. Face along the sidewalk, reset motion, and use a follow camera. Do not substitute the Main Street/South University 7-Eleven signs or edit generated geography solely to add a sign.

**Why:** Definitions share geography, interaction, and opening logic while keeping day/cafe and night/bar selection explicit.

### `Web/js/shop-types.js` (changed)

**What changes:** Replace the private HOURS calculation with the shared pure schedule import, preserving the existing shopOpenShares API used by materials/interiors. Its wrapper maps current SHOP_TYPES through the shared category calculation so renderer output stays consistent. Expose the business/category identity and schedule inputs needed by quest eligibility.

Add a read-only frontage accessor over shopBays, named ownership, facade directions, bayDoorLeft, building record, and footprint. Prefer own named bays; return current center/width, along-wall direction, outward normal, door side, owning footprint, ground/floor metadata, and business number. Return the grouped matches needed for duplicate-sign resolution. Recompute after facade rebuilding. The pure drink module computes doorway arithmetic; this module must not import quest definitions or change bay allocation, shaders, or furniture.

**Why:** Reuse the actual visible door and business-opening identity without a browser dependency in the quest's pure rule code.

### `Web/js/terrain.js` (changed)

**What changes:** Add an asynchronous readiness operation for streamed ground around a location. Reuse wantedTiles, buildTiles, existing layers/placement, and only the promise bookkeeping needed to await an in-flight batch before building missing start-area layers. Avoid racing ordinary updateGroundStreaming. Resolve only after required tiles are built/placed or explicitly valid empty layers; propagate failure instead of counting missing/build-error tiles as ready. Nonstreaming/already-ready locations need no rebuild.

Retain current ordinary-streaming budgets. The caller checks run identity after readiness; an abandoned attempt's late completion cannot activate a newer run.

**Why:** The player receives a full four-minute attempt after start-area readiness, and full-window opening eligibility is evaluated after that readiness.

### `Web/js/controllers.js` (changed)

**What changes:** Add an optional action-policy callback defaulting to current unrestricted behavior. Guard non-person setMode, enterOrExit vehicle choices, bus boarding, train resumption, and ordinary teleportActiveTo before ownership/mode/location mutations. Preserve foot movement, running, jumping, and city collisions.

Provide a dedicated quest placement operation using existing collision-aware placement. Safely leave any current bus/train/vehicle, preserve its appropriate ownership/release behavior, clear sitting/swing/chute/fall/motion state, and place the foot player at the validated start. A narrow internal placement path must not become an unrestricted temporary teleport flag across async work. Starting in a moving vehicle or airborne helicopter must not strand the quest character in a bailout/ragdoll state.

**Why:** Restrictions must work through direct controller entry paths, while quest startup must safely reach the common foot start from existing transport.

### `Web/js/main.js` (changed)

**What changes:** Compose the profile, manager, two drink definitions, schedules, world clock, and presentation. Preserve the first Lamp runtime import and obtain its random source for selection. Inject gameTime/world-preset information for current hour and projection: Now advances along real Ann Arbor time; fixed presets retain their hour. Use this same authoritative world hour for quest periods and opening checks. Synchronize setShopHour before selection/purchase and on clock updates so visible state and CPU checks agree; do not introduce a forced-midday path.

Retain the profile/manager once per page through hot(import.meta).keep. Provide a local adapter for lamp.save.questProfile: raw-read storage to distinguish absence/unreadability/malformed JSON, and write via save('questProfile', ...) with its boolean result. Do not use load's null fallback to decide an unreadable wallet is new. Recover genuine page visits once, never overwrite a committed profile from an older generic snapshot, and rebind retained state on hot edits.

Build both source catalogs after shop types/building bays exist. Attach controller policy and presentation after camera/map/interaction setup. Refresh quest-card availability as world time advances. Start closes overlays as needed, checks the selected definition/funds/activity state, persists preparation without selected targets, locks ordinary input/time changes, and uses dedicated foot placement. Await terrain readiness; update nearby house streaming through its existing hook, colliders, and culling; render the ready start. On the first controllable frame, take the activation world/elapsed clock sample, recheck period/funds, compute the full-window-open candidates, choose/save three, and start the matching deadline. Ignore late callbacks by run ID. Failed preparation releases controls with no charge.

Check expiry/state at the top of the frame, before map early returns and gamepad purchases. Direct input also validates expiry. getInOrOut prioritizes an eligible quest purchase; otherwise it consumes the restricted interaction without boarding/starting another activity. getInNow, renderControlHints, and the touch context show Buy coffee — $5 or Buy drink — $5 only at the qualifying open selected entrance. Holding/repeating interaction does not repurchase. A closed venue produces a clear unavailable action without a charge or replacement target.

Guard these existing action paths before side effects: selectMode, travelBy, goToStart, resetGame, getInOrOut, startInHelicopter, teleportTo, toFishingSpot, the data-teleport click callback, time-button callbacks/selectTime, startChampionFlyover, the split-screen frame toggle, joinSecondPlayer, and showSplit activation. Keep authorized internal placement separate. Reject quest starts while golf/fishing or split-screen intent/drawing is active; prevent those activities and second-player activation during preparation/play. Guard map onTeleport before it can call toFishingSpot.

Keep map orientation, highlight search, zoom/pan, normal cameras, walking/running/jumping, and sound available. Replace map hints promising teleport while restricted. Existing manual routing to a user-chosen point can remain, but quest targets never provide exact waypoint coordinates or automatic route destinations.

Own removable page-hide/page-show/visibility/focus listeners. Page-hide fails an unfinished attempt; page-show rechecks back-forward-cache recovery. Visibility/focus checks elapsed expiry and saves position without failing merely for another tab. game disposal releases UI/listeners while preserving a hot manager; a real page reload uses failure recovery. Extend snapshot/startFrom with quest identity/presentation binding, not an authoritative wallet copy. Hot restoration retains person mode and the original selected time preset without rewinding an advancing Now clock. Cold reload follows existing world-time startup behavior.

Save player state after placement, purchases, and terminal cleanup so the current acknowledged action position survives through existing player persistence. Terminal cleanup removes guidance/prompts and unlocks travel/time at the current foot location. It never changes the selected world time, resets money, or automatically retries. A failed terminal write releases player restrictions but disables new money actions until persistence recovers.

**Why:** Main owns the existing assembly points and must connect time-gated definitions, complete-window selection, input guards, and persistence without changing the broader world clock.

### `Web/js/quest-ui.js` (new)

**What changes:** Bind the always-visible quest toolbar/wallet, two quest cards, and active progress/result presentation. Show each card's day/night hours, Start/Retry, balance requirement, and unavailable reason: wrong period, fewer than three full-window-open venues, insufficient money, another attempt/activity, split screen, catalog fault, or storage fault. Update availability without requiring a reload. Once active, show its chosen name/type, preparation/remaining-time state, A/B/C objectives, Abandon, and final result.

Use text content for venue names. Keep toolbar and active timer readable in clean view and over the full map. Opening the panel suspends movement but not the deadline; manage focus, Escape/controller Back, and input restoration according to whether the map remains open. Start and Abandon are explicit actions. Do not spend or start merely by opening a panel.

Own three shared-resource scene markers; show an uncompleted target's doorway marker only inside 25 m with scene depth association, never an offscreen arrow. Refresh current frontages after rebuilding; hide in preparation/result/full-map presentation. The map supplies coarse regions. Dispose marker resources, event bindings, and subscriptions on presentation teardown. UI callbacks request validated manager operations; they never edit balance or choose replacement venues.

**Why:** Both definitions need accessible presentation without owning authoritative money, clocks, selection, or opening rules.

### `Web/js/city-map.js` (changed)

**What changes:** Accept quest search-cell overlays and a teleport-availability predicate. Draw uncompleted fixed cells on full map/minimap in a subdued style, sharing an outline for targets in the same cell and using A/B/C labels. Do not add precise venue pins, coordinates, distances, auto-fitting centered on exact venues, cafe/bar search entries, or automatic target waypoints.

Guard goTo, goToSearch, teleportAt, and controller map actions before closing the map, clearing routes, clicking landmark buttons, or calling onTeleport. Suppress deferred go-on-find behavior during a restricted attempt, including earlier address queries. Keep street/landmark highlighting, panning/zooming, and close-map controls; replace teleport instructions while restricted and restore them afterward.

**Why:** Coarse guidance and all map-driven teleport restrictions must agree for either quest type.

### `Web/js/gamepad-controls.js` (changed)

**What changes:** Include the independent quest toolbar and open panel in focus navigation alongside existing toolbar/popovers. Reach both cards, Start/Retry, Abandon, and Close without a mouse; unavailable buttons remain ineligible for activation. Panel navigation/activation/Back takes priority over movement/world interaction. Suppress held buttons when leaving overlays.

Keep purchases on fresh onGetInOut interaction, mode/split actions guarded by shared policies, and normal controller labels/input-source handling intact. Closing the map remains available so controller players can reach the toolbar. A map-navigation press must not become a world purchase.

**Why:** Always-visible quest access must also be usable on a controller-only device.

### `Web/js/touch-controls.js` (changed)

**What changes:** Reuse the existing fresh-pointer contextual get-in/out button for Buy coffee — $5 or Buy drink — $5, with a cup icon and accurate accessibility label. Hide/disable it while restricted when no selected open entrance qualifies. Route both labels into the same getInOrOut validation, with no second purchase path. Respect map/panel input suspension, preserve held movement/jump behavior, and restore normal labels/availability at cleanup.

**Why:** Touch input must share opening, proximity, deadline, and money semantics with keyboard/controller purchases.

### `Web/index.html` (changed)

**What changes:** Add the independent always-visible Quests/wallet toolbar, accessible panel with the two quest cards and hours, availability/error text, Start/Retry, Abandon, Close, active timer/progress, and A/B/C rows. Announce important state transitions without announcing each timer animation frame. Add a cup symbol to the existing SVG sprite. Preserve page entry/import mapping.

**Why:** Stable accessible markup supports two explicitly time-gated quests and contextual purchases in all layouts.

### `Web/css/style.css` (changed)

**What changes:** Style the discreet toolbar, wallet, two cards, active progress/timer, closed/unavailable states, panel focus/disabled controls, save-error/result messages, and broad-region legend using current HUD design. Place access above the full map but below fatal/loading overlays, outside clean-view-hidden containers. Respect narrow/touch layouts and safe-area insets without covering place signs, map controls, joystick, or action buttons. Avoid unrelated panel layout changes.

**Why:** Quest access and status must remain legible without dominating the game or becoming inaccessible in clean view.

### `tests/quest-profile.test.mjs` (new)

**What changes:** With Node's built-in runner and injected memory/failing adapters, test missing versus unreadable/corrupt storage, initialization once, schema validation, empty preparation versus three-target activated records, no entry charge, and exact purchase/reward arithmetic for both quest IDs. Verify $1,000 to $995 after one purchase/failure and $1,000 to $1,035 on success. Cover duplicate inputs/rewards, interrupted records, failed writes, and terminal cleanup while persistence is unavailable. Assert committed storage and acknowledged balance/progress remain consistent.

**Why:** Persistence faults and repeated terminal input are observable economy risks that ordinary playthroughs do not reliably cover.

### `tests/quest-system.test.mjs` (new)

**What changes:** Inject controllable elapsed/world clocks, randomness, stores, and readiness promises. Cover both definitions; period/funds/start refusal; preparing without targets; repeated Start; cancellation/stale callbacks; time crossing a period or venue-close threshold during loading; and selection only when readiness and full-window eligibility succeed. Verify fewer-than-three refusal, exactly three unique qualifying targets, same quest/targets across an active period boundary, and fresh attempts/rewards after completion.

Test deadline start after readiness, expiry without frame ticks, before/at-deadline purchases, any-order objectives, unexpected closed-door refusal, repeated terminal events, background visibility versus page-hide/new-page/back-forward failure, same-page hot reattachment, policy guards, and cleanup on failed terminal writes. World presets may be frozen while elapsed deadlines still expire.

**Why:** The event ordering around loading, scheduled closing, background tabs, and transactions is part of the specified gameplay.

### `tests/drink-quests.test.mjs` (new)

**What changes:** Use pure schedule/geometry fixtures and checked-in geography/shop-type JSON. Verify cafe/tea versus bar classification, inclusive 2 km radius, physical deduplication/branch separation, stable IDs, the intended 318 S State anchor, and permitted unbalanced draws. Verify exact 06:00/18:00 availability boundaries, shared opening shares/business thresholds, overnight bar intervals, full-window closing exclusion, closure exactly at the endpoint, opening too late, fewer than three eligible venues, and fixed-preset versus advancing Now projection. Include a venue open now but closing in 239 seconds: it must not be selected.

Verify fixed cells contain resolved entrances even at negative coordinates, shared cells retain separate objective identifiers, door-side offsets follow shader dimensions, and purchase checks reject wrong floors/walls, closed/unselected/completed venues, and out-of-range positions. Produce an inspection list for both intended source catalogs and unresolved entrances; tests may not pass by silently dropping most locations.

**Why:** Eligibility must match the agreed daytime/nighttime/open-through-the-run rules, while entrance math protects the doorstep interaction.

### `Web/js/README.md` (new)

**What changes:** Document the five new modules, shared schedules, lifecycle/profile ownership, two definitions, purchase routing, clock projections, full-window selection, and hot-edit/new-page distinction. Add the focused test command. This path is absent from the PR base; create a concise entry point during implementation, or extend the separately drafted peanuts map at the same path if it has merged by then.

**Why:** Future sessions should find the new owners and timing/opening rules through the module map.

### `Web/README.md` (new)

**What changes:** Document page entry, the always-visible quest toolbar/two-card panel, and local quest/wallet persistence through the existing runtime interface. Link to the module map. Create it if absent; if the separate peanuts README has merged, extend that file at the same scoped path.

**Why:** The page entry point should explain the new controls without duplicating the full design.

### `README.md` (changed)

**What changes:** Add concise developer navigation to the quest modules and this design, using an existing common-task table if present or a short paragraph otherwise. Preserve running instructions, credits, and existing navigation. The separate peanuts drafts are not a prerequisite.

**Why:** The root should point readers at the new feature's owners.

### Implementation validation and completion criteria

Run the focused tests with Node's built-in runner and ES-module default: `node --experimental-default-type=module --test tests/quest-profile.test.mjs tests/quest-system.test.mjs tests/drink-quests.test.mjs`. Directly syntax-check every new/changed JavaScript module; the existing check-js script is supplementary because printed failures do not reliably produce a failing exit code. Run `git diff --check`. This design-only session does not claim to have created or run these tests.

In the running game, inspect the safe start and every intended eligible cafe/bar physical entrance on full and streaming tiers. Record both source catalogs and unresolved defects in the implementation ledger. Verify separate cards at 06:00/18:00, Coffee Run by day, Bar Run by night, unavailable late-night periods with too few open bars, unchanged selected world time, and an advancing Now clock versus frozen presets. Exercise an open-now venue closing during preparation and a venue closing inside the next four minutes; neither may enter the activated target list. Recheck opening at purchase.

Play both three-stop quests and failed attempts; verify exact spending/rewards, shared persistent wallet, new draws on retry, no unwanted spending, and marker removal. Check keyboard F, controller interaction/focus, and touch; clean view, full map, narrow layout, and panel focus. Test mode keys, bumpers, vehicle/bus/train/boat boarding, map click/search/landmarks, reset/start shortcuts, flyovers, time changes, other activities, and second-controller connection while restricted and after terminal cleanup.

Start from distant streamed locations and moving/airborne transport. Confirm safe foot placement and the full elapsed attempt after readiness. Close/reload/navigate away after zero, one, and two purchases; test back-forward cache, background tabs past expiry, and hot edits. Verify failure/no payout on leaving, committed spending, unchanged active identity/deadline, released controls, and no forced time change or clock rewind.

Report unavailable browser/device checks as outstanding rather than claiming syntax/tests prove rendered gameplay. Do not mark implementation complete while catalog/spawn correctness, continuous opening eligibility, money transactions, or travel/time enforcement remains unresolved. Generated geography, Lamp runtime, Three.js bundles, Swift/native-host code, menus, caffeine/drunkenness state, and a backend are outside this version's file scope.
