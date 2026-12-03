# Step 9 handoff

Step 9 adds browser-local question-set management to Dungeon Flashcards. Open **Manage question sets** from the title screen to create, view, rename, or delete sets and to add, edit, import, or delete their questions. The bundled sample is initially selected and can be managed like any other set.

## Player flow

- Select any combination of nonempty sets, up to all available sets. Empty sets can be saved while editing. Starting a new run requires at least one selected nonempty set.
- Returning to the title screen applies the saved selection to both modes for new runs. The quiz draws from one combined pool, so larger sets can contribute more questions. Multiple-choice distractors still come from the card’s source set.
- Learning progress belongs to each card in its source set. It follows the card across runs and combinations of sets. The Learning stats screen lets players view a set’s history.
- Resuming a paused run uses the original question pool, including the wording and answers saved when the run started. Later edits, deletions, and selection changes apply to new runs.

## TSV format

Use a UTF-8 file with no header and one card per line. Columns are the question type, prompt, canonical answer, and any alternate accepted answers. The first answer is shown on reveal. Typed grading accepts any answer that matches under the existing fuzzy-grading rules.

```tsv
recall	What is NaCl commonly called?	Table salt	Sodium chloride
```

- The first column is required. `recall` works today and can also hold AI-generated flashcards. `explain` is reserved for possible AI grading and currently produces an unsupported-type error with the line number.
- Import into a new set or append to an existing one. The importer validates the whole file before saving. It ignores trailing blank alternate-answer cells from spreadsheet exports. Missing required fields and blanks between alternate answers produce line-numbered errors.
- Literal tabs and line breaks delimit fields and rows. JSON was discussed as a possible future exchange format for multiline or structured cards. Browser persistence already serializes the library as JSON.
- The four [example TSVs](question-examples/) cover the solar system, music basics, geometry, and chess. Each has eight cards and includes alternate answers.

## Implementation notes

- [Management page](import.html) and [page controller](src/ui/importPage.ts) handle editing, imports, and selection. [The TSV parser](src/learning/importTsv.ts) handles row validation independently of the UI.
- [Browser persistence](src/persistence/storage.ts) stores the library and selected set IDs in versioned localStorage. It reads previously imported sets and captures the original pool for older single-set checkpoints before saving a library change.
- [QuizSession](src/learning/quizSession.ts) uses the source set ID and question ID together for card identity in a mixed run. It reads and writes each card’s progress in its source set. The UI and TSV omit IDs. Editing or reordering cards preserves their IDs and progress. Deleting a card and creating a replacement gives the replacement a fresh ID.
- [Run checkpoints](src/gameplay/runCheckpoint.ts) include the question pool. [Review sessions](src/learning/reviewRun.ts) share the run’s source-set progress and keep misses from different sets distinct even if their local question IDs match.
- The behavior is specified in [SPEC step 9](SPEC.md#steps), [Custom Flashcard Sets](specs/LEARNING.md#custom-flashcard-sets), and the [Core Game Loop](specs/GAMEPLAY.md#core-game-loop).

## Verification

- `npm test` passed all 223 tests and `npm run build` succeeded. The production build includes both the game and management page.
- [Importer tests](tests/integration/customSets.test.ts) and [question-library tests](tests/integration/questionLibrary.test.ts) cover alternate answers, spreadsheet padding, rejected rows, legacy data, mixed-set progress and review, and checkpoint behavior.
- A production Chrome smoke test covered set and card editing, valid and invalid TSV imports, two-set play, blocking a new run with no selected sets, and resuming with an original card after its set was deleted.

## Follow-ups from the review

- Single-card sets and sets with no usable distractors can show a multiple-choice prompt with only the correct option. Falling back to typed mode was discussed.
- The original importer could lose one of two simultaneous imports. The management page now serializes library writes when browser Web Locks are available. Its fallback still uses localStorage read-modify-write, so simultaneous saves can race on browsers without Web Locks.
