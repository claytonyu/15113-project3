# Learning: Questions, Answering, Scheduling, and Statistics

Read this file for how questions are stored, presented, graded, scheduled, and recorded. Values in `BACKTICKS_CAPS` are defined in `specs/PARAMETERS.md`. How answers affect combat is in `specs/GAMEPLAY.md`.

Contents:
- Question Storage Format
- Flashcards and Answering: triggers, formats, fuzzy grading, reveal screen
- Spaced Repetition: choosing the next question
- Custom Flashcard Sets
- Statistics: answer log and graphs

## Question Storage Format
Each question should be in a standard format, with these fields:
- `id`: a unique question ID. Logs, statistics, and scheduling refer to questions by this ID, never by prompt text.
- `prompt`: the question text.
- `answers`: a list of accepted answers (the first is the canonical one shown when revealing the answer).
- `distractors` (optional, may be added later): wrong options for multiple choice. Until then, distractors come from other questions' answers in the same set.

A question set has an `id`, a `name`, and a list of `questions`. The bundled sample set is a placeholder for now; its real content is not decided.

## Flashcards and Answering
- What triggers a question: bumping an enemy, exiting a level, unlocking a door, or opening a chest.
- What is blocked until the player answers: the interaction itself. The player cannot pass an enemy, exit, or door without a correct answer. The game is turn-based, so nothing else happens while a question is open.
- Answer formats (v1): multiple choice and typed.
  - Multiple choice: shows `MC_OPTION_COUNT` options. If the set has too few other answers to fill every option, the remaining options are `None` and are not displayed.
    - Options are deduplicated: two options are the same if they match after lowercasing and collapsing extra spaces. A distractor that matches any of the question's accepted answers is never shown.
    - After answering, a reveal screen shows the correct answer and whether the choice was right. Consequences apply only when the user presses "Continue". There is no override button for multiple choice.
  - Typed: graded with fuzzy matching (`FUZZY_MAX_EDIT_RATIO`, `FUZZY_IGNORE_CASE`, `FUZZY_TRIM_WHITESPACE`).
    - Proposed: after normalizing, the Levenshtein edit distance to each accepted answer is computed; correct if distance / that answer's length is at most `FUZZY_MAX_EDIT_RATIO`. Blank submissions are ignored, not graded.
  - Format by mastery: a question starts as multiple choice. After `CORRECT_TO_TYPED` correct answers in a row, it is asked as typed. A wrong answer always drops it back to multiple choice.
- Reveal screen and grade correction (typed answers):
  - After the user submits, a reveal screen shows the correct answer and the grade the fuzzy matcher gave.
  - If the matcher marked the answer wrong, a button "I was right" lets the user override it (a false negative).
  - If the matcher marked the answer correct, a button "I was wrong" lets the user override it (a false positive).
  - The result is final, and its consequences apply (damage, HP loss, scheduling), only when the user presses "OK" / "Continue".
  - Proposed: the override button toggles, so pressing it again before "Continue" undoes it.
- Wrong-answer consequence: the player loses HP, scaled with depth. The correct answer is revealed.
  - Doors, exits, and chests cost no HP. The player can keep trying until they succeed or walk away.
- Retries: the next attempt at the same enemy, door, or exit asks a different question if possible. The quiz session tracks this, not the combat system.
  - Proposed: the session never asks the question just asked when the set has another, which covers retries without the caller saying which interaction it is.
- Mobile: when the keyboard is open, the question is displayed above the keyboard.
- Timing: response time is only recorded. It does not affect rewards or penalties.
  - Proposed: measured from when the question is shown until the answer is submitted (time on the reveal screen is not counted).
- Question fields: see Question Storage Format.
- All grades are binary (right or wrong) for now.

## Spaced Repetition
- Wall time since past answer should NOT be the primary decision of what question appears. It should be some function of the correctness and (less importantly) the number of cards since last answer (`SR_WRONG_WEIGHT`, `SR_RECENCY_WEIGHT`). The exact formula is deferred.
  - Proposed placeholder (`questionWeight` in `src/learning/scheduler.ts`): weighted random pick where weight = (`SR_WRONG_WEIGHT` if the last answer was wrong, else 1) + `SR_RECENCY_WEIGHT` × encounters since the question last appeared.
- Modeled after Quizlet's system, not traditional Leitner boxes:
  - Questions answered wrong come back more often.
  - Questions answered correctly enough times are asked in a harder format (typed instead of multiple choice).
- Questions are pulled from the chosen question set. For small sets, seeing the same few questions repeatedly is acceptable.

## Custom Flashcard Sets
- v1: a single bundled sample set. No custom input yet.
- Later: creation method (paste text, CSV, form), import format, validation (empty fields, too few cards), edit and delete.

## Statistics
- Keep track of the number of times each question was shown, if the answer was correct or not, and response times.
- Also track the order of encounters shown to the user.
- Statistics include each question's progress, so progress carries over between runs. Store it as compactly as possible: one localStorage entry with a version number in its key, holding per question set:
  - Save when an answer is confirmed in a normal dungeon or post-loss review. Both modes share these statistics. Debug runs use separate in-memory statistics.
  - Progress per question ID: `[shown, wrong, streak, lastSeen]`. `lastSeen` is the encounter number when the question was last asked. The format is not stored: a question is typed when `streak` is at least `CORRECT_TO_TYPED`.
    - Proposed: encounters are numbered from 1 and counted when the answer is confirmed, so `lastSeen` 0 means never asked.
  - Answer log: `[questionId, correct, responseMs]` per encounter, keeping only the last `ANSWER_LOG_MAX` entries, plus a running encounter count.
- Visualizations:
  - Show a running graph, over the past 50 cards (`STATS_GRAPH_WINDOW`), of the accuracy per card.
    - X axis: the ith encounter, with the rightmost point being the most recent encounter.
    - Y axis: each point is wrong or right. The graph also supports in-between values (half-grades), though the game itself only produces binary grades for now.
    - A line shows the running average from the first encounter in the visible window.
  - Show the most missed cards: the questions answered wrong the most times.
    - One function in the learning logic picks the most missed questions. The statistics screen and review enemies (see `GAMEPLAY.md` > Level Layout) both use it.
    - Cards with equal miss counts are ranked by their share of wrong answers, then by set order.
