# Specification of Project Core Mechanics

## Overview
I'm making a spaced-repetition game to help students study. It should be a 2D tile-based dungeon crawler where the user answers questions to defeat enemies and level up. The game should be agnostic to the topic of study, and the user should be able to input their own custom questions.

## Definitions
- A "question" is a prompt that the user faces, where they learn. This can be in one of many formats, including: multiple choice, typed answer, explain (using GenAI grading). The answer will be graded, and the player benefits from correct answers.
- A "question set" is a collection of related questions. Each run pulls its questions from one set.
- v1 supports multiple choice and typed answer only. "Explain" is deferred (see Other Ideas).

## Platform
- Made as a webapp, with logic computed locally.
- No backend for now, but this may be added only for a database & using in-game generative AI API calls later in development.
- This game should support BOTH desktop and mobile browsers.
- Storage: localStorage, for now.
- Run state is saved per floor (progress within a floor is not restored).

## Tunable Parameters
Every number or choice below is a named parameter. In the code they live together in one config file (for example `config.js`), with no values hard-coded elsewhere, so they can be tweaked by hand. The rest of this spec refers to them by name.

"You" means you specified the value. "Proposed" means I picked a starting value that you have not confirmed.

### Run structure
| Parameter | Value | Source | Meaning |
|---|---|---|---|
| `BOSS_FLOOR_INTERVAL` | 10 | You | Endless mode: a boss floor every this many floors |
| `DAILY_FLOORS` | 7 | Proposed | Floors in a daily challenge (you said roughly 5-10) |
| `RUN_TARGET_MINUTES` | 15 | You | Target length of a daily challenge run |
| `FLOOR_QUESTIONS_MIN` / `FLOOR_QUESTIONS_MAX` | 3 / 5 | You | Approximate questions needed to clear a floor |
| `FLOOR_WIDTH_TILES` / `FLOOR_HEIGHT_TILES` | 24 / 16 | Proposed | Floor size bound, small enough to mostly fit on desktop |
| `OPTIONAL_ROOMS_MIN` / `OPTIONAL_ROOMS_MAX` | 1 / 2 | Proposed | Optional rooms per floor |
| `MIN_TAP_TARGET_PX` | 44 | Proposed | Smallest tile size on mobile, for accurate taps |

### Questions and grading
| Parameter | Value | Source | Meaning |
|---|---|---|---|
| `CORRECT_TO_TYPED` | 2 | You | Consecutive correct answers before a question is asked as typed |
| `DROP_TO_MC_ON_WRONG` | true | You | A wrong answer sends a typed question back to multiple choice |
| `MC_OPTION_COUNT` | 4 | Proposed | Options per multiple choice question (missing ones are `None`) |
| `FUZZY_MAX_EDIT_RATIO` | 0.2 | Proposed | Typed answers within this fraction of the answer's length in edits count as correct |
| `FUZZY_IGNORE_CASE` | true | Proposed | Ignore capitalization when grading typed answers |
| `FUZZY_TRIM_WHITESPACE` | true | Proposed | Ignore leading, trailing and repeated spaces |
| `SR_WRONG_WEIGHT` | 3.0 | Proposed | How much more likely a question is to be picked after being answered wrong |
| `SR_RECENCY_WEIGHT` | 0.1 | Proposed | Small bonus per question asked since this one last appeared |

### Player
| Parameter | Value | Source | Meaning |
|---|---|---|---|
| `PLAYER_START_HP` | 10 | Proposed | Starting and base max HP |
| `XP_PER_CORRECT_ANSWER` | 1 | Proposed | XP gained per correct answer |
| `XP_PER_LEVEL` | 10 | Proposed | XP needed for each level (flat) |
| `LEVEL_UP_MAX_HP_GAIN` | 2 | Proposed | Max HP gained per level. The same amount is healed |
| `FLOOR_CLEAR_HEAL` | 2 | Proposed | HP restored when a floor is cleared |

### Combat
| Parameter | Value | Source | Meaning |
|---|---|---|---|
| `ENEMY_HITS_SMALL` | 1 | You | Correct answers needed to defeat a small enemy |
| `ENEMY_HITS_MEDIUM_MIN` / `_MAX` | 2 / 3 | You | Range for a medium enemy |
| `ENEMY_HITS_LARGE` | 4 | Proposed | Correct answers needed for a large enemy |
| `ENEMY_HITS_BOSS` | 8 | Proposed | Correct answers needed for a boss |
| `WRONG_ANSWER_BASE_DAMAGE` | 1 | Proposed | HP lost on a wrong answer on floor 1 |
| `DEPTH_DAMAGE_STEP` | 3 | Proposed | Wrong-answer damage rises by 1 every this many floors |
| `WEAPON_BASE_DAMAGE` | 1 | Proposed | Hits dealt by a correct answer with the starter weapon |
| `STARTER_WEAPON_MISS_CHANCE` | 0.10 | Proposed | Chance a correct answer deals no damage |
| `STARTER_WEAPON_DOUBLE_CHANCE` | 0.05 | Proposed | Chance a correct answer deals double damage |
| `STARTER_ARMOR_DODGE_CHANCE` | 0.0 | Proposed | Chance a wrong-answer hit is dodged (no starter armor) |
| `DOUBLE_DOWN_ROLLS` | 2 | You | Weapon rolls made for one correct answer under double-down |
| `DOUBLE_DOWN_WRONG_MULTIPLIER` | 2 | You | Multiplier on HP lost if the double-down answer is wrong |
| `DOUBLE_DOWN_MIN_ENEMY_TIER` | medium | You | Smallest enemy tier double-down can be used against |
| `DOUBLE_DOWN_KEY` | Q | Proposed | Keyboard key that toggles double-down on or off (not a WASD key) |
| `BOSS_POWERUP_REWARD_COUNT` | 1 | Proposed | Powerups dropped when a boss is defeated |
| `CHESTS_PER_FLOOR_MIN` / `CHESTS_PER_FLOOR_MAX` | 1 / 2 | Proposed | Chests placed per floor, always on non-linear paths |
| `STREAK_SHIELD_THRESHOLD` | 5 | Proposed | Streak length at which the streak shield is active |

### Review run and statistics
| Parameter | Value | Source | Meaning |
|---|---|---|---|
| `REVIEW_CORRECT_NEEDED` | 2 | Proposed | Correct answers needed per missed question to complete a review |
| `STATS_GRAPH_WINDOW` | 50 | You | Number of recent encounters shown in the accuracy graph |

## Checklist
Build these in order. We start small, then expand bit by bit.
- Build core questioning mechanic first (start with one question type)
- Build main game loop
- TBD
- Unique enemies, backgrounds

## Testing
- For every checklist item, create tests in the `tests` folder and make sure they pass.
- When writing and running these tests, spin off a subagent so the main conversation is not blocked.

## Question Storage Format
Each question should be in a standard format, with these fields:
- `prompt`: the question text.
- `answers`: a list of accepted answers (the first is the canonical one shown when revealing the answer).
- `distractors` (optional, may be added later): wrong options for multiple choice. Until then, distractors come from other questions' answers in the same set.

## Core Game Loop
- The player encounters a series of small floors, which could take anywhere from 3-5 questions each to clear (`FLOOR_QUESTIONS_MIN` to `FLOOR_QUESTIONS_MAX`).
- Two main modes: daily challenge and endless.
  - Daily challenge: Something like 5-10 floors per "run" (`DAILY_FLOORS`). Total of 15 minutes per run (`RUN_TARGET_MINUTES`)
    - This is a limited-floor challenge. The dungeon is random: not preset, not seeded, not shared between players.
    - Questions come from a chosen question set.
  - Endless: Endless levels. A boss appears every `BOSS_FLOOR_INTERVAL` floors.
- All questions (encountering monster, exiting level, unlocking door) will bring up a question, and are strictly turn-based.
- IMPORTANT: There should be other fun elements (armor/weaspons system, powerups, nonlinearity, risk-reward, "push your luck" (go another level)) that make it fun.
  - v1 focus: nonlinear maps and risk-reward. The rest comes later.
- Lose condition: the player runs out of health. If this happens, the player is offered an optional review run of the questions they missed in the current run.
  - The review ends when every missed question has been answered correctly `REVIEW_CORRECT_NEEDED` times. This gives a sense of completion.
  - There is no penalty for not completing it. The player can leave at any time.
  - Missed questions that are answered wrong during the review come back until the threshold is met.
- What persists: user upgrades (deferred, see Later Additions).

## Level Layout
- 2D-grid dungeon. Each floor should not be just rectangular.
- Scrolling Camera, though the floor should be small enough that most of it should be visible on desktop (`FLOOR_WIDTH_TILES` by `FLOOR_HEIGHT_TILES`).
- No fog of war: the whole explored layout and enemies are visible.
- Input: WASD or arrow keys for desktop, tap-location for mobile. Make sure display size is large enough that mobile users can accurately tap target locations most of the time (`MIN_TAP_TARGET_PX`).
- Enemies: should be stationary. Somehow force or incentivize users to beat the enemies; don't let users just walk by.
  - Main enemies must all be defeated (answered) before the player can leave the floor.
  - Extra enemies and risk-reward enemies are optional and not required to continue.
- Level layout should not be completely linear. Floors include optional rooms (`OPTIONAL_ROOMS_MIN` to `OPTIONAL_ROOMS_MAX`).
  - Chests (`CHESTS_PER_FLOOR_MIN` to `CHESTS_PER_FLOOR_MAX` per floor) are placed on non-linear paths, such as optional rooms and side branches. They are never on the direct route from the entrance to the exit. A chest gives a powerup. Whether opening a chest requires answering a question is not decided.
  - Defeating a boss drops `BOSS_POWERUP_REWARD_COUNT` powerup(s).
- Procedurally generated levels (random, no shared seed).
- At the end of every run should be a large room with a boss. In endless mode, the boss appears every `BOSS_FLOOR_INTERVAL` floors.

## Flashcards and Answering
- What triggers a question: bumping an enemy, exiting a level, unlocking a door.
- What is blocked until the player answers: the interaction itself. The player cannot pass an enemy, exit, or door without a correct answer. The game is turn-based, so nothing else happens while a question is open.
- Answer formats (v1): multiple choice and typed.
  - Multiple choice: shows `MC_OPTION_COUNT` options. If the set has too few other answers to fill every option, the remaining options are `None` and are not displayed.
  - Typed: graded with fuzzy matching (`FUZZY_MAX_EDIT_RATIO`, `FUZZY_IGNORE_CASE`, `FUZZY_TRIM_WHITESPACE`).
  - Format by mastery: a question starts as multiple choice. After `CORRECT_TO_TYPED` correct answers in a row, it is asked as typed. A wrong answer drops it back to multiple choice (`DROP_TO_MC_ON_WRONG`).
- Reveal screen and grade correction (typed answers):
  - After the user submits, a reveal screen shows the correct answer and the grade the fuzzy matcher gave.
  - If the matcher marked the answer wrong, a button "I was right" lets the user override it (a false negative).
  - If the matcher marked the answer correct, a button "I was wrong" lets the user override it (a false positive).
  - The result is final, and its consequences apply (damage, HP loss, scheduling), only when the user presses "OK" / "Continue".
- Wrong-answer consequence: the player loses HP, scaled with depth. The correct answer is revealed.
- Mobile: when the keyboard is open, the question is displayed above the keyboard.
- Timing: response time is only recorded. It does not affect rewards or penalties.
- Question fields: see Question Storage Format.
- All grades are binary (right or wrong) for now.

## Spaced Repetition
- Wall time since past answer should NOT be the primary decision of what question appears. It should be some function of the correctness and (less importantly) the number of cards since last answer (`SR_WRONG_WEIGHT`, `SR_RECENCY_WEIGHT`).
- Modeled after Quizlet's system, not traditional Leitner boxes:
  - Questions answered wrong come back more often.
  - Questions answered correctly enough times are asked in a harder format (typed instead of multiple choice).
- Questions are pulled from the chosen question set. For small sets, seeing the same few questions repeatedly is acceptable.

## Combat and Powerups
- Player stats (decided, all values tweakable in Tunable Parameters):
  - HP: current and max. Starts at `PLAYER_START_HP`.
  - Inventory: the powerups the player holds. v1 has one powerup type, double-down.
  - Level and XP: `XP_PER_CORRECT_ANSWER` per correct answer, a level every `XP_PER_LEVEL` XP. Each level adds `LEVEL_UP_MAX_HP_GAIN` max HP and heals the same amount.
  - Weapon: sets damage per correct answer, miss chance, and double-damage chance. The player starts with a beginner weapon.
  - Armor: sets the chance to dodge a hit. The player starts with none.
  - Healing: `FLOOR_CLEAR_HEAL` HP when a floor is cleared.
  - Not in v1: attack as a separate stat, defense as a separate stat, and gold. Gold arrives with upgrades and shops (see Later Additions).
- Enemy types and bosses:
  - Small enemies are defeated with one correct answer (`ENEMY_HITS_SMALL`).
  - Medium enemies take two or three correct answers (`ENEMY_HITS_MEDIUM_MIN`, `_MAX`).
  - Harder enemies, including bosses, take more (`ENEMY_HITS_LARGE`, `ENEMY_HITS_BOSS`).
- Damage rules:
  - A wrong answer costs the player `WRONG_ANSWER_BASE_DAMAGE` HP, plus 1 for every `DEPTH_DAMAGE_STEP` floors of depth.
  - Armor and weapons change the probability of dodging an attack or dealing double damage.
  - Beginner weapons have a small chance to miss (`STARTER_WEAPON_MISS_CHANCE`).
  - Weapon roll for a correct answer: first check for a miss (no damage). If it did not miss, check for a double hit (`STARTER_WEAPON_DOUBLE_CHANCE`). Otherwise deal `WEAPON_BASE_DAMAGE`.
  - A "streak" is the number of questions answered correctly in a row. It counts only correct answers: weapon misses, double hits, and double-down rolls do not change it. Streaks do not change damage.
  - Streak shield: while the streak is at least `STREAK_SHIELD_THRESHOLD`, the next wrong answer costs no HP. The streak still resets to 0, and the answer still counts as wrong for scheduling and for dropping typed questions back to multiple choice.
- Powerups are items the player holds in an inventory. They are gained only from chests and from defeating bosses (see Level Layout).
- Powerup: Double-down.
  - The player turns it on by pressing `DOUBLE_DOWN_KEY` (on mobile, by tapping a HUD button). Pressing it again turns it off. There is no prompt.
  - The toggle and button are only shown if the player holds at least one double-down.
  - It is switched on before the question is seen. It lasts one question and then uses up one double-down.
  - It only takes effect on a question against a medium or larger enemy (`DOUBLE_DOWN_MIN_ENEMY_TIER`). Questions for small enemies, doors, and exits do not use it up.
  - If the answer is correct, the weapon is rolled `DOUBLE_DOWN_ROLLS` times instead of once. Each roll is independent, using the weapon's miss chance and double-damage chance. The player can miss on every roll (0 damage), or double on every roll (4 hits with the starter weapon).
  - If the answer is wrong, the HP lost is multiplied by `DOUBLE_DOWN_WRONG_MULTIPLIER`. Armor dodge still applies.
  - A double-down question counts as one question for the streak. A correct answer adds 1 to the streak, not 2.
  - A double-down question counts once for the streak shield. If the shield is active and the answer is wrong, the shield cancels the HP loss, including the doubled loss, and the streak resets.
- Other powerups or loot:

## Custom Flashcard Sets
- v1: a single bundled sample set. No custom input yet.
- Later: creation method (paste text, CSV, form), import format, validation (empty fields, too few cards), edit and delete.

## UI and Game Feel
- Theme: pixel art, with unique enemies and background styles. Placeholder art can be used for now.
- Screens (title, set manager, dungeon, card prompt, run summary):
- HUD contents:
- Feedback and animation for right/wrong answers:
- Sound:

## Statistics
- Keep track of the number of times each question was shown, if the answer was correct or not, and response times.
- Also track the order of encounters shown to the user.
- Visualizations:
  - Show a running graph, over the past 50 cards (`STATS_GRAPH_WINDOW`), of the accuracy per card.
    - X axis: the ith encounter, with the rightmost point being the most recent encounter.
    - Y axis: each point is wrong or right. The graph also supports in-between values (half-grades), though the game itself only produces binary grades for now.
    - A line shows the running average.
  - Show the most difficult cards

## Later Additions
- Dying should cost the player something (not decided what).
- Persistent user upgrades, and the currency that pays for them.
- Custom question set input by the user.
- Remaining fun elements: armor/weapon variety, more powerups, push-your-luck.
- Half-grades produced by the game (for example, partial credit on typed answers).

## Other Ideas (Don't Implement Yet)
- Incorporate GenAI question generation or answer grading. This would require a backend. This is very promising, as I could mimic an AI tutor that personalizes responses to help students learn. Or, a question could be multi-part, and continue when the user types a complex-enough answer.
- Scrape or import to usable questions from course content.
