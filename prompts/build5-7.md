Codex on GPT-6.1 Sol High

1. A typical floor should have distinct rooms connected by corridors, but a mixture is also fine. There should be one to two main routes.
2. 3-5 is a loose average only. You have free reign to change the current hard-coded design choices of rooms to more probabilistic ones. As floor difficulty increases, # of questions can also increase, but make it capped somewhere reasonable.
3. A player should be able to voluntarily end at any point in endless mode (this also goes for a study sprint). For both types, game-related progress should be saved at every floor transition. (learning stats should always be saved too). A death in endless mode also ends the run, too. Let me know if I've contradicted anything in the SPEC here.
4. Bosses. Shops may also appear (to allow users to buy powerups or something), but defer this change to when the currency is added.

Update the SPEC first, then confirm with me before starting task 5.

---

Creating DEBUG MODE

This isn't in the SPEC, so add it as a new section. Create a "debug" mode (this is similar to the map.html file previously created). Create two arrows on the HUD to allow the user to quickly flip between levels (when going to a previously-generated level, the old level and all its information should be there, if possible). If pressing the arrow to go deeper and the level hasn't been generated yet, let the user auto-generate the level instantaneously and enter it, even if the current level hasn't finished. Also bound the level skipping, with reason (ex can't go higher when only on the first floor, can't go lower when on the boss floor for study sprint). One caveat for skipping a level: if difficulty is determined based on #enemies killed, simulate killing the enemies before generating the next level. While fighting enemies, allow the user to simulate a correct answer and a wrong answer (still simulate the random rolls, though).

---

<two images attached>

Start planning a redesign of the level layout generator. Here are two pieces of main feedback, but you should come up with more changes (you may search up ideas and what other people have done):

1. Look at the first image. I don't want there to be extra stuff "behind" an exit -- it should always be in a dead end. Note that here, the player approaches from either the top or the left, and there's an extra door below.
2. Look at the second image, from the same level. I don't want this top connector - it is useless. Go back to one main path and others branching off.