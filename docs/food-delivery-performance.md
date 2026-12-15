# Food Delivery Performance Notes

**Status:** Delivery-related optimizations implemented and code-checked. The user reported positive feature playtesting on 2026-12-12. The agent used code checks only; rendered-game profiling and overall FPS comparison remain unmeasured.

## Findings from code inspection

The delivery UI previously built complete immutable order snapshots, computed distances, and serialized comparison data every frame, even when no visible values changed. Highlight updates also received a complete phone snapshot despite needing only the selected target. Incoming orders searched the full address book and allocated intermediate candidate arrays.

The wider game already has spatial scene culling, static shadow proxies, device-dependent quality tiers, sustained-load quality adjustment, and reduced-resolution reflection work. It also logs CPU work by frame stage, GPU timing when available, draw calls, and triangle counts every ten seconds. Those systems should guide further changes; inspection alone does not establish which rendering or simulation stage currently limits FPS.

## Changes made

| Area | Change | Intended effect |
| --- | --- | --- |
| Phone snapshots | Refresh at 10 Hz while active, with immediate revision/event refresh | Reduce repeated allocations and distance calculations |
| Idle phone | Skip snapshots until state changes | Remove inactive delivery UI work from the frame loop |
| DOM | Keep row/control elements and write text only when it changes | Reduce DOM churn and preserve keyboard/touch focus |
| Highlights | Read a small selected-target status | Avoid constructing unrelated order snapshots |
| Address lookup | Cache addresses in 300-metre spatial cells | Search nearby cells for the preferred 250–900-metre band |
| Address fallback | Widen indexed search, then use a full nearest scan only when necessary | Preserve selection behavior while reducing typical assignment work |
| Memory | Retain eight resolved rows plus live offers/accepted work | Bound completed-history growth |
| Phone layout | Fit height on state changes, resize, and resize-observer notifications | Keep long lists clear of the minimap without per-frame layout measurement |
| Delivery area | Resolve each destination footprint once per offer and reuse it for visuals and range checks | Avoid repeated whole-city building searches while moving |

The existing building highlight alignment was retained. The user reported it looked good in limited playtesting.

## Address lookup measurement

Measured locally on 2026-12-10 using the existing address dataset and restaurant sign positions:

- Address records: **38,984**.
- Restaurant queries: **400**, using a 250–900-metre band.
- Warmed full-scan baseline: **119.1 ms total**.
- Warmed indexed queries: **14.8 ms total**.
- One-time index construction: **4.9 ms**.
- Candidate counts: **identical**.
- Lookup speedup: approximately **8.05×**.

The benchmark compares equivalent candidate searches, not the entire rendered game. The average query reduction is roughly 0.26 ms; actual incoming offers arrive every 45 seconds. The phone refresh changes address recurring per-frame work, but no overall FPS improvement has been measured. Timing will vary by machine, data distribution, and runtime warm-up.

Automated checks also verify indexed searches against brute-force results, exclusions and fallback behavior, that idle phone updates do not repeatedly snapshot state, and that active refresh frequency is bounded while choices update immediately.

## User playtest and profiling follow-up

1. Record the existing `[frame]` logs during equivalent driving routes with the same resolution, quality settings, weather, and camera.
2. Compare idle deliveries, active phone offers/accepted orders, and busy downtown views. Include map-open behavior separately.
3. Use CPU stage timings and GPU timing to distinguish simulation/DOM cost from rendering cost. Compare draw calls and triangles before changing visual quality.
4. If CPU stages dominate, investigate the expensive measured stage and allocation frequency. If GPU rendering dominates, investigate the measured pass or visible geometry load using the existing culling and quality systems.
5. Compare the same scenario after any change, including worst-frame behavior. Keep phone interactions and timers responsive and avoid lowering unrelated visual quality without evidence.

The user has reported that the feature looks good after playtesting. No exhaustive screen/input coverage or FPS comparison is recorded. The full 51-test suite, syntax checks, HTML field/ID checks, and whitespace checks pass; those results do not establish rendered-game performance.

## Delivery area review — 2026-12-11

The original wall-strip and corner-disc overlay drew some valid corner points twice, producing darker green patches. The replacement uses an indexed, non-overlapping ground mesh clipped to the building-distance rule. Adaptive refinement prevents triangles from bridging across invalid courtyard corners. Geometry is built only when the selected stop or radius changes; building highlighting, pickup rings, and the 5-metre acceptance rule are retained.

A local geometry-only check measured median build times over five warmed runs: **1.38 ms** for a 20-metre-square building (**982 triangles**), and **4.55 ms** for an 80-metre-square building (**3,382 triangles**). These are construction timings, not rendered FPS or GPU measurements. New tests verify single-layer coverage, outside-radius rejection, courtyards, rotated/concave footprints, and terrain sampling. The full suite has 51 passing tests. The user reported positive playtest feedback; no rendered performance measurement is recorded.
