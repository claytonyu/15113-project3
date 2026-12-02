Claude Sonnet 5.5

I want to make a grid-based roguelike. Think about all major design questions. then populate spec.md with categories I'll need to fill in.

---

help me brainstorm ideas for game loop & play style, and core mechanics

---

Read over the SPEC (I'm not completely done) and ask me major design questions about gaps.

---

1. Drop "explain" questions from the first prototype. Both MC + typed
2. Yes, boss appears every N floors.
3. I didn't think that through. I mean like a limited-floor challenge. No, not everyone should get the same dungeon. It's random, and not preset nor global. It should pull from a question set though, which is a collection of related questions.
4. Something like Quizlet's system. Not Leitner in the traditional sense, but wrong answers should come back more often, and answers which have been answered correctly should be given in a more difficult format (ex: typed instead of MC) after a certain number of correct answers.
5. Pull from a question set. For small question sets, don't worry about seeing the same few cards.
6. Smaller enemies are one-hit, but medium enemies may take two or three, and harder enemies (including bosses) may take more.
7. Return None for the other options. The display should note that and not display an option there.
8. The review is not mandatory. It picks the ones missed in the current run.
9. Not yet, but mark in the SPEC as a later addition that it should.
10. See point six for this. Armor and weapons change probabilities of dodging or dealing double damage (also, beginner weapons should have a small chance of missing)
11. A wrong answer will take HP scaled with depth. Yes, it should reveal the correct one.
12. Nonlinear map. Risk-reward.
13. Push that off to later.
14. For the main enemies, you must answer all enemies to continue. Risk-reward or extra enemies are not required.
15. Optional rooms within a floor.
16. No fog of war.
17. No.
18. prompt, list of accepted answers. Note that I may add distractors there.
19. Just create a sample set for v1.
20. fuzzy matching. For typed, always allow for user correction.
21. above the keyboard.
22. No, only recorded.
23. Run information is stored per floor.
24. For every checklist item, create tests in the tests folder and ensure they work. Note to spin off a subagent when that happens to not block the main conversation.
25. It uses that for the running graph. The graph's x axis is the ith encounter, where the rightmost is the most recent encounter. Each y point is either wrong or right (or in between if there are half-grades), and there should be a line that takes the running average.

---

For review runs, I want the threshold back for a sense of completion, but there is no penalty in not completing it.

For the numerical or categorical options, add these as parameters that are clearly visible and can be manually tweaked. Do this for all of the other ones, even though I'm only specifying two.

10 floors per boss.
2 correct until switching to typed. Drop back to MC if incorrect though.
By correction, I mean that fuzzy matching may be wrong. On the "reveal answer" page, show a separate button to say "I was right" (false negative), or "I was wrong" (false positive). It should only be final when "OK", or "continue" is pressed.

Just support half grades in the visualization. Assume all other grades are binary for now.

Make a decision about player stats, and let me know. Don't build anything until I say so.

---

I like the Streak shield.

Make double-down only activatable for a medium or larger enemy. It should also guarantee two rolls of the die -- the player may miss both times, or hit four times.

---

Don't show a double-down prompt at all. Allow the user to toggle key to "turn on" a double down (this lasts one turn). This only shows if the user has a double-down powerup.

Powerups should be gained in chests or by defeating bosses.

---

By the way, chests should be on non-linear paths.
Double-down counts only once for streak shield. The streak only counts the number of correct questions answers.

---

I want enemy types to be organized in an organized way (ex: make a shared class or interface), with details (like #hits and base damage of each enemy) to be properties of that enemy. Same for weapons - make them attached to that instance of a weapon (chance of miss, double). Note this in the spec.

---

Read over the entire SPEC. Modify or add to the "checklist" section to suggest a reasonable way to add features that start with core and add larger, to avoid inefficiency with AI additions

---

This SPEC is getting way too long. Think of a way to split it into multiple files (maximum 5, but go lower if possible) based on purpose. For example, the tables could probably go into another one. Keep a reference in the main SPEC.md to the other ones. Important: Organize them and keep enough information in the main SPEC.md so that a subagent given only one task only needs to read what it needs to read without putting the rest into context. Put all of them into a specs/ folder.
