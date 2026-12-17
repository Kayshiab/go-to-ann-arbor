# East Hall and City Scanner

Chrome 158 at 1280 × 800 with the phone rendering tier. Serve Web and run the browser fixture with Playwright installed and Chrome available.

```sh
python3 -m http.server 8503 --bind 127.0.0.1 --directory Web
# In a second shell
node Assets/Tools/check-campus-academics.cjs
```

TEST_ORIGIN can select another server. PLAYWRIGHT_MODULE can point to an installed Playwright package. CAPTURE_PREFIX saves the drive and chase screenshots. The fixture instruments the served module responses for its own browser context and exercises the game's pursuit tick and minimap renderer.

| Check | Result | Expected | Observed |
| --- | --- | --- | --- |
| East Hall arrival | Pass | Reach Church Street sidewalk near (1128, 433) | Teleport landed on foot at (1128, 433). Controller sidewalk query returned true. |
| Class choices and retries | Pass | 420 m and Left give feedback and keep their card open | Corrective text appeared for each, then the correct button on the same card worked. |
| Class cancel and replay | Pass | Reopen at card one, no point for one answer, 1 for both, 0 additional on replay | First correct answer left 0. Reopen showed the lower route choice. First completion left 1, replay still 1. |
| Scanner purchase and time | Pass | Locked at zero, available after completion, class at most 45 s | Buy at zero returned false. After both cards it returned true. Timed automated browser completion took 1.051 s. |
| Waypoint | Pass | Two 100 m legs show 200 m, then 160 m after 40 m, then hidden | Minimap canvas drew “Waypoint · 200 m”, “Waypoint · 160 m”, then no label. |
| Pursuers | Pass | Baseline nearest only, purchased scanner shows inside dot and second at right edge | One dot before purchase. Two markers when equipped, inside at +16 px and arrow at +125.84 px (expected edge +125.84). |
| Escape | Pass | 4.2 s rounds to 5 s, reset clears, chase end clears timer and markers, no timer at four or more stars | “Escape in 5 s”. Next map update after reset had no label. End drew no markers or labels. High-star fixture drew no timer. |
| Pursuit timing | Pass | Same end tick with and without perk | Both one-star pursuits ended on tick 41 using 0.25 s steps through the production simulation, rendering the minimap each tick. |
| Live drive | Pass | Route visible while driving, scanner tracks an active chase | Car moved 5.15 m on a nine-point route. After a witnessed fixture offense, the simulation dispatched one cruiser. Both frames captured using CAPTURE_PREFIX. |
