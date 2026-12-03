Claude Sonnet 5.5

How does quizlet determine what flashcard to show next? Since this game I want to make is activated at any time (players may go about many days before playing, or play multiple times per day), what options do I have, other than completely random? I want the choice to be mainly based on whether the student gets it right or wrong.

---

It seems like leitner is not suited for this project, since I don't want length to be the main factor in choosing the next card. If it's not past the time to choose the next "box", what if we just choose the lowest-delay box in leitner? does this simplification make it more similar to another model?

---

How could Half-life regression (Duolingo-style) be implemented in my project?

---

I also want to revert from a harder question type to an easier one (same question content) if the question was answered wrong, and automatic boost to harder question type after a certain number of correct answers. Does this system work for that?

---

I want to now do an important part: the question choice mechanism for spaced repetition. Here are my criteria:

- Grading of questions is binary.
- Questions that the player gets wrong more should appear somewhat frequently, and the better the player does, the less frequent it needs to appear.
- Read LEARNING.md for its criteria.

What ideas do you have for this? Generate many, and search the web.

---

I like this plan. However, it should be weighted and probabilistic, not completely determinstic. Also, you should also consider that typed questions are more difficult than MC questions. Support different levels of difficulty, where the only measure of difficulty is a total ordering (it could go like MCQ, typed, and genAI graded). What now?