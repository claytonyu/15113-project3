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
- `id`: a question ID unique within its set. When working across sets, use the set ID and question ID together. Logs, statistics, and scheduling identify cards by ID.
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
- Format by mastery:
  - Answer formats have a total order from easiest to hardest. In v1 the order is multiple choice, then typed. A later format can be inserted anywhere in the order. The ladder uses order alone, with no numeric difficulty ratings or assumed distance between formats.
  - Start a card at its easiest supported format. After `CORRECT_TO_ADVANCE` consecutive correct answers at the current format, move up to the next supported format. A wrong answer moves down one supported format. Stay at the endpoint if there is no format in that direction.
  - A format change resets the streak used for promotion. Keep the card's prior performance at each format and its overall correct streak. A confirmed result belongs to the format actually asked. A miss on a typed prompt does not count as a multiple choice miss.
- Reveal screen and grade correction (typed answers):
  - After the user submits, a reveal screen shows the correct answer and the grade the fuzzy matcher gave.
  - If the matcher marked the answer wrong, a button "I was right" lets the user override it (a false negative).
  - If the matcher marked the answer correct, a button "I was wrong" lets the user override it (a false positive).
  - The result is final, and its consequences apply (damage, HP loss, scheduling), only when the user presses "OK" / "Continue".
  - Proposed: the override button toggles, so pressing it again before "Continue" undoes it.
- Wrong-answer consequence: the player loses HP, scaled with depth. The correct answer is revealed.
  - Doors, exits, and chests cost no HP. The player can keep trying until they succeed or walk away.
- Retries: the next attempt at the same enemy, door, or exit asks a different question if possible. The quiz session tracks this, not the combat system.
  - Proposed: the session skips the card just asked whenever another card is eligible, including on retries.
- Mobile: when the keyboard is open, the question is displayed above the keyboard.
- Timing: response time is only recorded. It does not affect rewards or penalties.
  - Proposed: measured from when the question is shown until the answer is submitted (time on the reveal screen is not counted).
- Question fields: see Question Storage Format.
- All grades are binary (right or wrong) for now.

## Spaced Repetition
- Draw from one combined pool of eligible cards across the sets chosen for the run. Use each card's learning history from its own set. Exclude the last card when another eligible card exists. A single eligible card can repeat.
- Every eligible card has a positive chance of selection. Normalize performance and coverage weights separately, then combine them in one random draw. Performance gets `SR_PERFORMANCE_SHARE` of the probability and coverage gets the rest.
  - Smoothed miss rate is (misses at the current format + `SR_PRIOR_MISSES`) divided by (attempts at that format + `SR_PRIOR_ATTEMPTS`). Performance weight starts at 1 and adds that miss rate times `SR_MISS_RATE_WEIGHT`, divided by (1 + overall correct streak × `SR_STREAK_DAMPING`). Add `SR_LAST_MISS_BONUS` when the last answer was wrong, even if it moved the card to an easier format.
  - Coverage weight is `SR_UNSEEN_WEIGHT` for an unseen card. Otherwise it is 1 plus the number of confirmed encounters in the card's own set since it last appeared divided by the size of that set in the run's saved question pool. Cap the bonus at `SR_COVERAGE_BONUS_CAP`. Elapsed time and response time do not enter the draw.
- The draw and the format choice are separate. The draw uses answer history and spacing. The format comes from the card's position in the ordered ladder.
- Keep special review pools. A review enemy draws from missed cards and multiplies their performance weights by (1 + `SR_REVIEW_RANK_BONUS` / rank), starting ranked positions at 1. Post-loss review draws from cards that still need correct answers. Apply the same no-repeat rule within each eligible pool.

## Custom Flashcard Sets
- Open a separate question-set management page from the main game page. Users can create, view, rename, and delete sets. Within a set, they can create, view, edit, and delete questions, including editing the canonical answer and any alternate accepted answers.
- The bundled sample set is initially selected and can be managed like any other set.
- Users can import questions from a UTF-8 TSV file into a new or existing set. Use one question per row and no header. Columns are question type, question, canonical answer, then any alternate answers.
- The supported type is `recall`. The `explain` type is reserved for future AI grading. Import requires at least one row and reports invalid rows by line number. Blank lines and trailing blank alternate-answer cells are skipped. Required fields and cells between alternate answers must contain a value.
- Save sets and selection in browser localStorage. Apply an import only after the entire file passes validation. The game assigns IDs internally. Editing or reordering a card preserves its ID and learning progress. Creating a new card always assigns a fresh ID. Literal tabs and line breaks separate fields and rows in TSV imports.
- Select or deselect sets independently on the management page. The selection can include any combination of nonempty sets, up to all available sets. Users may save empty sets while editing. Disable starting a new run and explain how to choose a set if the selection contains no playable sets.
- Returning to the main game page applies the saved selection to the next new run. Capture the selected sets and their question contents when a run starts. A paused run resumes with that saved pool even if its sets or cards were later edited, deleted, or deselected. Before changing the library, upgrade existing single-set checkpoints to capture their original set.

## Statistics
- Keep track of the number of times each question was shown, if the answer was correct or not, and response times.
- Also track the order of encounters shown to the user.
- Statistics include each question's progress, so progress carries over between runs and across different selections of sets. Attribute each answer to the card's own set. Store statistics as compactly as possible: one localStorage entry with a version number in its key, holding per question set:
  - Save when an answer is confirmed in a normal dungeon or post-loss review. Both modes share these statistics. Debug runs use separate in-memory statistics.
  - Overall progress per question ID: `[shown, wrong, streak, lastSeen]`. `lastSeen` is the encounter number of the last confirmed answer. The overall streak stays available across format changes.
    - Proposed: encounters are numbered from 1 and counted when the answer is confirmed, so `lastSeen` 0 means never asked.
  - Scheduling progress per question ID stores the current format ID, its promotion streak, and a sparse table of `[shown, wrong]` counts by format ID. Store IDs so adding a format between two existing ones preserves a card's current format.
  - On upgrade from existing saves, retain overall progress, the answer log, and the card's current format under the old rule. Keep known progress toward the first promotion. Begin new per-format counts with subsequent confirmed answers because existing history does not identify their formats.
  - Answer log: `[questionId, correct, responseMs]` per encounter, keeping only the last `ANSWER_LOG_MAX` entries, plus a running encounter count.
- Visualizations:
  - Show a running graph, over the past 50 cards (`STATS_GRAPH_WINDOW`), of the accuracy per card.
    - X axis: the ith encounter, with the rightmost point being the most recent encounter.
    - Y axis: each point is wrong or right. The graph also supports in-between values (half-grades), though the game itself only produces binary grades for now.
    - A line shows the running average from the first encounter in the visible window.
  - Show the most missed cards: the questions answered wrong the most times.
    - One function in the learning logic picks the most missed questions. The statistics screen and review enemies (see `GAMEPLAY.md` > Level Layout) both use it.
    - Cards with equal miss counts are ranked by their share of wrong answers, then by set order.
