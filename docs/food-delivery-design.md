# Food Delivery Game Design

**Status:** Feature implemented and code-checked; all 51 automated tests pass. The user reported that the current feature looks good after playtesting on 2026-12-12. The agent used code checks only; broader gameplay tuning and rendered performance measurement remain follow-up work.

## Goal

Run an arcade food-delivery shift through the existing 3D Ann Arbor city. Incoming orders appear on a phone screen and require an explicit accept or decline decision. Players can carry multiple meals and choose their pickup and delivery sequence. Rounds have a minimum delivery quota and a time limit; offers continue throughout each round.

The activity reuses existing restaurants, street addresses, contextual controls, GPS routes, and building footprints. It needs no new online service or city dataset.

## Phone and core loop

1. Choose **Start shift** on the A2 Eats phone. Round one starts with one incoming offer.
2. Read the restaurant and choose **Accept** or **Decline** within 15 seconds. The phone shows the remaining acceptance time; unanswered offers automatically decline at zero without a rating penalty. An offer is not an active pickup until accepted. Its customer address remains hidden.
3. Acceptance starts that order's 120-second pickup timer. Select an accepted order to set the GPS route and building highlight.
4. Walk within 15 metres of the restaurant and use **F**, the controller get-in/out action, or the matching touch action. One action collects all accepted meals waiting at that restaurant. Unaccepted offers are not collected.
5. Pickup reveals the customer address and gives that meal a fresh 120-second delivery timer. Other orders' clocks continue unchanged. Players can collect meals at other restaurants before delivering.
6. Walk within 5 metres of any part of the assigned destination building’s footprint and use the contextual action to complete that delivery. The green ground area shows the accepted radius around its walls; the original address remains the GPS destination. Completing an order improves the rating.
7. More offers arrive every 45 seconds until the round deadline. Decline unwanted offers without a rating penalty, or accept more work while managing the remaining round time.
8. At the deadline, pass if the quota is met and the rating remains high enough. Continue to the next round or retry a failed round.

Pickup and drop-off require the player to be on foot, able to interact, and within range. Nearby accepted delivery interactions take priority over entering a vehicle, including when another accepted order is selected. Travel by foot, car, or bike remains allowed.

## Round pacing and quotas

| Round | Required deliveries | Round time | Offer interval |
| --- | ---: | ---: | ---: |
| 1 | 2 | 4 minutes | 45 seconds |
| 2 | 3 | 6 minutes | 45 seconds |
| 3 | 4 | 8 minutes | 45 seconds |
| Later | Round number + 1 | Quota × 2 minutes | 45 seconds |

Every round starts with one offer. Additional offers arrive at 45-second intervals strictly before the deadline. There is no fixed offer cap. Meeting the quota early does not stop the round or its offers. Round one normally offers orders at 0, 45, 90, 135, 180, and 225 seconds.

The quota counts completed deliveries in the current round. Declined, unanswered, expired, and cancelled orders do not count. Round time does not carry into the next round. A retry keeps the same round number and regenerates its offers.

The user confirmed the initial quota, 45-second pace, and quota-based time allowance, then clarified that offers must continue until the round time expires. That clarification replaces the earlier proposed fixed three-offer first round.

## Order clocks and decisions

| Event | Result |
| --- | --- |
| Offer arrives | Start a 15-second acceptance countdown; no pickup countdown yet |
| Acceptance countdown expires | Auto-decline without a rating penalty or failed-delivery count |
| Player accepts | Start a 120-second pickup clock |
| Player picks up | Start a fresh 120-second delivery clock |
| Player declines | Resolve the offer without a rating deduction |
| Either accepted-order clock expires | Fail that order and deduct rating |
| Round deadline | Fail unfinished accepted orders; close unanswered offers without rating deductions |

Every acceptance countdown starts at its own offer arrival. Acceptance stops that countdown and starts a full two-minute pickup timer. Offer timeouts do not reset accepted-order clocks, change the selected route, or stop round offers. All accepted-order clocks are independent. Selecting a different stop or collecting another meal does not reset existing clocks. The round deadline still applies to late acceptances: an accepted order may have less than two minutes of round time left.

Use the game's active frame time, including while the full map is open. Suspension does not advance game time. Process arrivals, individual deadlines, and the round deadline chronologically so large and small updates produce the same results. Do not create an offer at the exact round deadline.

## Rating and failures

- Start a new shift at **3.0 out of 5**.
- Completed delivery: **+0.25**, capped at 5.0.
- Accepted order that expires: **−0.5**, floored at 0.
- Declined or unanswered offer: **no rating penalty**.
- Rating **below 2.0**: fail the round immediately. Exactly 2.0 is still allowed.
- Round deadline with fewer completed deliveries than the quota: fail the round.
- Confirm a teleport during an active round: fail immediately with a teleport-specific message, cancel remaining work, and offer retry. This applies even before accepting the initial offer or after meeting the quota.

Accepted orders still unfinished at the round deadline count as failed orders and deduct rating. Consequently, meeting the quota does not guarantee a pass if unfinished commitments bring the rating below the threshold. Rating failure takes precedence when both conditions fail.

Explicit map and destination-menu teleports, including controller/touch variants, and travel shortcuts to a distant vehicle show a confirmation during an active round: “Teleporting will fail your current delivery round. Do you want to teleport?” Confirming fails the round and performs the teleport. Cancelling preserves the player’s position, vehicle selection, GPS waypoint, and active-round state; a cancelled map teleport leaves the full map open. Ordinary nearby vehicle entry/exit remains allowed. Teleporting outside an active round does not show this confirmation or change the delivery result. A teleport failure restores the prior GPS waypoint and stops offers and timers without a separate rating deduction; the player still moves to the requested location.

An ordinary order failure leaves the round and other accepted orders running while the rating is sufficient. An immediate rating failure stops offers and cancels the remaining work. A completed or failed round restores the previous GPS waypoint and removes its selected highlight.

Rating carries into successfully advanced rounds. Retrying restores the rating from the start of that round, preventing a failed attempt from making the retry unwinnable. Current-round counts reset; the session's total completed deliveries remains cumulative. Shifts are memory-only and refreshing ends them.

## Phone feedback and selection

The phone shows round number and remaining time, rating, deliveries versus quota, failed orders, time to the next offer, each incoming offer’s acceptance countdown, carried meal count, selected stop and distance, incoming accept/decline controls, accepted-order countdowns, and recent outcomes.

Unaccepted and uncollected customer addresses stay hidden. Accepted rows can be selected with mouse, touch, or keyboard to update the GPS and highlight. Offer buttons are distinct from route buttons. Preserve DOM elements while clocks update so keyboard focus and touch presses remain stable; phone activation keys must not also trigger movement controls. Accepting moves focus to the accepted route; declining moves focus to another available offer or End shift. Auto-declined orders disappear from the phone list while retaining the decline count. Focus moves to another offer or End shift if the removed card contained the focused control. Offers arriving with less than two minutes left display the round deadline. The phone is capped at 420 pixels overall, with a shorter scrollable detail area. Resize-driven fitting reserves a 12-pixel gap above the minimap when they share horizontal space; long lists scroll instead of extending over the map.

New offers preserve the selected route. After an interaction, prefer the carried meal with the least time remaining, then an accepted pickup. Expiration changes selection only when the selected order expires. Manually clearing GPS leaves the phone objective and building highlight usable.

## Restaurant, address, and highlight data

Choose named restaurant/fast-food signs near the player when an offer arrives, avoiding consecutive repeats when alternatives exist. Prefer delivery addresses 250–900 metres from pickup. Widen the band only when needed, then use the nearest valid unused address. Preserve distinct active and offered destinations; recycle only resolved addresses after exhausting the book.

A pickup retains its sign index and uses the owning shop bay's actual building footprint and ground elevation. For addresses, prefer a containing footprint, then a footprint within 25 metres. Otherwise show only the exact destination ring. Build overlays directly in world coordinates and preserve rotated outlines and courtyard holes. Pickup rings use exact interaction coordinates in world space, sample terrain at every vertex, and respect depth. Drop-off uses a 5-metre radius from the assigned building footprint, including all sides and courtyard walls. A green ground mesh clipped to the same building-distance rule shows the range. Its triangles do not overlap at corners, and it follows the terrain with shared vertices. Refine courtyard joins so triangles do not bridge two valid walls across invalid ground. The visual boundary is sampled and refined; delivery acceptance continues to use the exact footprint distance. Reject points outside that footprint’s radius, including points near an unrelated building. Resolve and store the destination footprint once when the offer is created, then reuse it for interaction and highlighting. If no building can be identified, use a 5-metre address radius and matching ring. The building highlight retains its existing behavior. The overhead arrow has been removed; navigation uses the building highlight, pickup ring, delivery area, and GPS.

The user confirmed building/circle highlights in limited testing, requested removal of the overhead arrow, and reported that the current feature looks good after the latest acceptance-timer and list-cleanup changes. Geometry and storefront-ownership regressions remain covered by automated checks. This feedback does not establish exhaustive coverage of all building anchors.

## Runtime states

Shift states: `idle`, `active`, `round-clear`, `round-failed`.

Order stages: `offered`, `to-pickup`, `to-drop-off`, `delivered`, `declined`, `expired`, `cancelled`.

Store round number, quota, round time, arrival countdown, rating and its round-start snapshot, round counts, total deliveries, order list, selected order, and the saved waypoint. Public phone status is immutable and hides uncollected addresses. Retain at most eight resolved rows plus all offered and accepted orders.

## Performance

Refresh phone snapshots at 10 Hz while active, immediately after choices/state changes, and avoid repeated snapshots while idle. Update only changed text. Highlights receive a small selected-target status instead of the entire order list. Build a cached spatial address index once and query nearby cells for incoming offers. See [performance notes](food-delivery-performance.md) for measurements and remaining profiling work.

## Acceptance criteria

- Start each round with one phone offer; require accept/decline before an order becomes actionable.
- Show a 15-second acceptance countdown and auto-decline at zero without affecting rating or the failed-delivery count; remove the timed-out card from the phone list and hand off focus.
- Continue offering every 45 seconds until the deadline, even when the quota is already met.
- Give every accepted order a pickup clock and every collected meal a fresh independent delivery clock.
- Permit multiple carried meals and batch pickup of accepted meals at one restaurant.
- Require an available player on foot and in range for pickup/drop-off. Delivery range is measured from the assigned building footprint, rather than its original address point.
- Add rating for completed deliveries and subtract it for failed accepted orders.
- Fail below the rating threshold, when the round ends below quota, or when the player confirms a teleport during an active round. Cancellation must preserve the round and route.
- Offer next-round and retry actions with correct quota, time, rating, and route restoration.
- Preserve phone focus, private addresses, GPS-independent objectives, and aligned highlights.
- Stop arrivals and clear activity state on shift end or game reset.

## Remaining work

Initial user playtesting is complete with positive feedback. Further playtesting can assess quota/time balance, rating penalties, late acceptances, additional building anchors, and different screen/input setups. Code checks cover phone transitions, focus handoff, deadline text, and HTML/JavaScript field wiring. The agent did not run browser verification, and overall FPS gains have not been measured. Measure CPU/GPU frame costs before changing rendering quality. Check City address data reuse terms before public release. Food physics, customer NPCs, persistent scores, and automatic route optimization remain outside scope.
