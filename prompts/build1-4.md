Claude Opus 5.5
---

Read the SPECs. I'm planning to build this. tell me of any glaring errors or design issues that are necessary before you start making v1 (the first smallest working prototype

---

1. Use HTML/JS, and some platform on node for testing.
2. Use a unique question ID.
3. Make a placeholder for that for now.
4. Create a deduplication method (lowercase, strip extra spaces). There should also be a wait for a "continue", but no "I got this right" button for MC.
5. Just build step 1 (quiz with no game) with MC.
Rename daily challenge to "study sprint" wherever it appears in SPECs.

"Most Difficult Cards" are the ones that were answered the most incorrectly. Rename.

---

6. Yes, the "statistics" should include per-question progress. Figure out a way to store them as efficiently as possible.
7. Defer to later.
8. Let number answers be exact matches (after formatting whitespace and lowercase, of course)
9. Yes, this is intended.
10. Doors and Exits don't do damage. The player an continue to try until they succeed. They also aren't locked there. Also what do you mean by combat flow after wrong answer?
11. Help me brainstorm ideas to solve this. One idea can be: this can also be solved by optional (extra) paths in levels.
Don't build until these questions are resolved.

---

Item 6:
Cap the log, store lastseen, don't keep the typed flag.

Item 8:
Can it be a JS number type?

Item 10:
The fight continues on wrong answer. The player cannot leave a half-beaten enemy. New one on retry, if possible, but this should be tracked by the quizSession objects, not the combat system.

Item 11:
Yes, make a healing potion powerup. Make small heals for optional enemies (0.5 HP). I also want optional enemies with most missed cards as well. Make a function in the learning logic that chooses the most missed questions.

---

Actually, scrap the number idea. Go back to before. Reduce the threshold to 0.15.

Explain more the typed flag problem, briefly.

Healing potion: it should be a button on the left side of the screen. Also more the other powerup there as well. This should also work for mobile.

Heals/HP: Yes, half HP is ok.

Review: Make them a different color. They should give 1 HP rewards. They shouldn't appear if no questions were wrong.

---
