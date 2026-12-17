# Activity interface

Each Web/js/campus-{fitness,academics,social}.js exports an activities array. Each entry has id, branch (lowercase), name, x, z, optional requires (perk ID), and open(ctx). Location id is independent of completion id.

ctx provides body (a cleared DOM element inside the shared dialog), hour() (decimal game hour), progress, and signal (AbortSignal aborted on close). Use native buttons with click handlers inside body. The host routes Enter/Space and gamepad confirm to the focused button, arrows/D-pad to cycle focus, and digits 1–3 to buttons with data-pad="1" etc. Use signal to clean up playback. Closing and reopening creates a new activity.

Web/js/campus-progress.js exports campusProgress (player one's singleton) and createProgress(storage). Methods points(branch), complete(id), completed(id), buy(id), has(id), recordBest(streak), and getter best. complete and buy return true on first successful change. IDs are fitness-1, fitness-2, reading-city, ricks-chat for completions and speed, strength, scanner, connections for perks. Fitness controller reads an optional cm.campusProgress instance assigned only to player one. Map integration for scanner is coordinated with root. Root owns main.js, Skills UI, index.html, style.css, and progression.
