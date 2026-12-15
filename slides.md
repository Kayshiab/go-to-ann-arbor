---
theme: ../../instance/f26/lectures/theme
title: 'Hackathon 3: A Feature for Go To Ann Arbor'
info: |
  EECS 498 AASE, Hackathon 3
  Applied Agentic Software Engineering, UMich Fall 2026
transition: fade
mdc: true
layout: none
class: story
---

# A Feature for Go To Ann Arbor

<img class="story-still" src="./assets/slides/card-title-0.png" />

<style>
:global(.story) { background: #fff; }
:global(.story h1) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; margin: 0; }
:global(.story img.story-still) { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
</style>

<!--
Direction: Under a minute. No clicks.

This is Hackathon 3. Open a draft PR by the end of class today. The final version is due Thursday, December 17, at 11:59 PM.
-->

---
layout: none
class: story
---

# The task

<v-switch>
  <template #0><img class="story-still" src="./assets/slides/h3-task-0.png" /></template>
  <template #1><img class="story-still" src="./assets/slides/h3-task-1.png" /></template>
  <template #2><img class="story-still" src="./assets/slides/h3-task-2.png" /></template>
  <template #3><img class="story-still" src="./assets/slides/h3-task-3.png" /></template>
</v-switch>


<!--
Direction: About a minute. Three clicks.

Here is the task.

Click. Add one feature the game lacks.

Click. Start from the examples on the next three slides. They are examples, so a feature of the same size works too.

Click. Design it before you build it. Each of these needs real thinking first: where it hooks into the game, what state it keeps, and how a player sees it.
-->

---
layout: none
class: story
---

# Map examples

<v-switch>
  <template #0><img class="story-still" src="./assets/slides/h3-maps-0.png" /></template>
  <template #1><img class="story-still" src="./assets/slides/h3-maps-1.png" /></template>
  <template #2><img class="story-still" src="./assets/slides/h3-maps-2.png" /></template>
</v-switch>


<!--
Direction: About a minute. Two clicks.

The first kind makes the city look more like Ann Arbor.

Click. Street view. Use street-level photos to get storefronts, signs and building faces right. The hard part is getting from a photo to the right building.

Click. Satellite view. Get roofs, parking lots and sports fields right from aerial photos. The game already uses aerial photos for tree cover outside the city, so start there.
-->

---
layout: none
class: story
---

# Item examples

<v-switch>
  <template #0><img class="story-still" src="./assets/slides/h3-items-0.png" /></template>
  <template #1><img class="story-still" src="./assets/slides/h3-items-1.png" /></template>
  <template #2><img class="story-still" src="./assets/slides/h3-items-2.png" /></template>
</v-switch>


<!--
Direction: Under a minute. Two clicks.

The second kind gives the player things to carry.

Click. Inventory. Pick things up, carry them and use them, and decide what the player sees when they open it.

Click. Paintball. Something to aim and fire, a splat of paint where it lands, and a target to hit.
-->

---
layout: none
class: story
---

# Activity examples

<v-switch>
  <template #0><img class="story-still" src="./assets/slides/h3-play-0.png" /></template>
  <template #1><img class="story-still" src="./assets/slides/h3-play-1.png" /></template>
  <template #2><img class="story-still" src="./assets/slides/h3-play-2.png" /></template>
  <template #3><img class="story-still" src="./assets/slides/h3-play-3.png" /></template>
</v-switch>


<!--
Direction: About a minute. Three clicks.

The third kind gives the player things to do.

Click. Mini games. A game in the city, like the golf it already has. Read how golf starts, keeps score and ends before you design yours.

Click. NPC interactions. The streets are full of people. Let the player talk to them, and decide what they say back.

Click. Quests. Goals that send the player across town and know when they are done.
-->

---
layout: none
class: story
---

# How much to take on

<v-switch>
  <template #0><img class="story-still" src="./assets/slides/h3-size-0.png" /></template>
  <template #1><img class="story-still" src="./assets/slides/h3-size-1.png" /></template>
  <template #2><img class="story-still" src="./assets/slides/h3-size-2.png" /></template>
  <template #3><img class="story-still" src="./assets/slides/h3-size-3.png" /></template>
</v-switch>


<!--
Direction: About a minute. Three clicks.

These are not all the same size.

Click. One is enough: street view, satellite view or quests. Any one of those fills the time.

Click. Or pick two of the smaller ones: inventory, paintball, mini games or NPCs. Some go well together, like inventory and paintball.

Click. A small feature that works beats a big one that doesn't.
-->

---
layout: none
class: story
---

# Getting it running

<v-switch>
  <template #0><img class="story-still" src="./assets/slides/h3-start-0.png" /></template>
  <template #1><img class="story-still" src="./assets/slides/h3-start-1.png" /></template>
  <template #2><img class="story-still" src="./assets/slides/h3-start-2.png" /></template>
  <template #3><img class="story-still" src="./assets/slides/h3-start-3.png" /></template>
  <template #4><img class="story-still" src="./assets/slides/h3-start-4.png" /></template>
  <template #5><img class="story-still" src="./assets/slides/h3-start-5.png" /></template>
</v-switch>


<!--
Direction: About 2 minutes. Five clicks. Do this before anyone starts on their design.

Before you design or build anything, get your own copy running.

Click. Fork our version on GitHub, eecs498-aase/go-to-ann-arbor. It has a fix that lets the game run from a plain web server.

Click. Clone your fork to your laptop.

Click. From the repo, serve the Web folder with this one command. There is no build step.

Click. Open localhost:8000 in Chrome. The first load takes a while. After that, edit a file and reload the page to see it.

Click. Get it running before you change anything. If it does not run before your first change, you cannot tell whether your change broke it.
-->

---
layout: none
class: story
---

# A plan for 90 minutes

<v-switch>
  <template #0><img class="story-still" src="./assets/slides/h3-plan-0.png" /></template>
  <template #1><img class="story-still" src="./assets/slides/h3-plan-1.png" /></template>
  <template #2><img class="story-still" src="./assets/slides/h3-plan-2.png" /></template>
  <template #3><img class="story-still" src="./assets/slides/h3-plan-3.png" /></template>
</v-switch>


<!--
Direction: About a minute. Three clicks.

Here is a plan for the time you have.

Click. Commit a one-page design by 3:15. Fifteen minutes, the same share of the time Hackathon 1 planned for design.

Click. Build the smallest version first. For an inventory, that is picking up one thing and seeing it in the inventory. Get that working, then add to it.

Click. Test each step, and open a draft PR, a draft pull request, by 4:30. You can keep pushing to it after today.
-->

---
layout: none
class: story
---

# Where your sessions are

<v-switch>
  <template #0><img class="story-still" src="./assets/slides/h3-where-0.png" /></template>
  <template #1><img class="story-still" src="./assets/slides/h3-where-1.png" /></template>
  <template #2><img class="story-still" src="./assets/slides/h3-where-2.png" /></template>
  <template #3><img class="story-still" src="./assets/slides/h3-where-3.png" /></template>
  <template #4><img class="story-still" src="./assets/slides/h3-where-4.png" /></template>
</v-switch>


<!--
Direction: About a minute. Four clicks.

We grade how you worked as well as what you built, so you hand in your agent sessions. Each tool saves them as files in your home folder.

Click. Codex saves each session under .codex/sessions in your home folder, then a folder for the year, the month and the day. Today's are in 2026/12/10, and each later day gets its own folder, one rollout file per session.

Click. Claude Code saves them under .claude/projects, in a folder named after your repo's path with dashes in place of the slashes. One file per session.

Click. Hand in all of them for this repo, today's and any later ones, zipped, on the Hackathon 3: Session Files assignment on Canvas.

Click. You don't have to dig for them. collect-sessions.py finds and zips them for you, on the next slide.
-->

---
layout: none
class: story
---

# Handing in your sessions

<v-switch>
  <template #0><img class="story-still" src="./assets/slides/h3-sessions-0.png" /></template>
  <template #1><img class="story-still" src="./assets/slides/h3-sessions-1.png" /></template>
  <template #2><img class="story-still" src="./assets/slides/h3-sessions-2.png" /></template>
  <template #3><img class="story-still" src="./assets/slides/h3-sessions-3.png" /></template>
  <template #4><img class="story-still" src="./assets/slides/h3-sessions-4.png" /></template>
</v-switch>


<!--
Direction: About a minute. Four clicks.

Here is how to hand them in.

Click. Start Codex or Claude from inside your repo. cd into it first. The script finds sessions by the folder they ran in.

Click. When you are done, run python3 collect-sessions.py from the repo. It finds every Codex and Claude Code session that ran there and zips them.

Click. Upload hackathon-3-sessions.zip to the Hackathon 3: Session Files assignment on Canvas.

Click. Never commit the zip. Your fork is public, and your sessions hold every prompt you typed. Git already ignores the file, so leave it that way.
-->

---
layout: none
class: story
---

# What you turn in

<v-switch>
  <template #0><img class="story-still" src="./assets/slides/h3-turnin-0.png" /></template>
  <template #1><img class="story-still" src="./assets/slides/h3-turnin-1.png" /></template>
  <template #2><img class="story-still" src="./assets/slides/h3-turnin-2.png" /></template>
  <template #3><img class="story-still" src="./assets/slides/h3-turnin-3.png" /></template>
</v-switch>


<!--
Direction: Under a minute. Three clicks.

There are two dates. Due today, Thursday, December 10, at 4:30 PM, the end of class: a draft PR. Due Thursday, December 17, at 11:59 PM: your final PR and your sessions.

Click. A draft PR, a draft pull request, from your fork to eecs498-aase/go-to-ann-arbor, with your design and whatever you have built by the end of class. Our repo is itself a fork, so check that the base repository is eecs498-aase/go-to-ann-arbor and not the original author's.

Click. Keep pushing to it this week. When your feature is done, mark it ready for review, by Dec 17 at 11:59 PM.

Click. Also by Dec 17 at 11:59 PM, run collect-sessions.py and put the sessions zip on Canvas.
-->

---
layout: none
class: story
---

# Questions

<img class="story-still" src="./assets/slides/deck-questions-0.png" />


<!--
Direction: No clicks. Take a few questions, then let them start.

What questions do you have?
-->
