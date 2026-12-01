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
- The player encounters a series of small floors, which could take anywhere from 3-5 questions each to clear.
- Two main modes: daily challenge and endless.
  - Daily challenge: Something like 5-10 floors per "run". Total of 15 minutes per run
    - This is a limited-floor challenge. The dungeon is random: not preset, not seeded, not shared between players.
    - Questions come from a chosen question set.
  - Endless: Endless levels. A boss appears every N floors (N to be decided).
- All questions (encountering monster, exiting level, unlocking door) will bring up a question, and are strictly turn-based.
- IMPORTANT: There should be other fun elements (armor/weaspons system, powerups, nonlinearity, risk-reward, "push your luck" (go another level)) that make it fun.
  - v1 focus: nonlinear maps and risk-reward. The rest comes later.
- Lose condition: the player runs out of health. If this happens, the player is offered an optional review run of the questions they missed in the current run. The review is not mandatory.
- What persists: user upgrades (deferred, see Later Additions).

## Level Layout
- 2D-grid dungeon. Each floor should not be just rectangular.
- Scrolling Camera, though the floor should be small enough that most of it should be visible on desktop.
- No fog of war: the whole explored layout and enemies are visible.
- Input: WASD or arrow keys for desktop, tap-location for mobile. Make sure display size is large enough that mobile users can accurately tap target locations most of the time.
- Enemies: should be stationary. Somehow force or incentivize users to beat the enemies; don't let users just walk by.
  - Main enemies must all be defeated (answered) before the player can leave the floor.
  - Extra enemies and risk-reward enemies are optional and not required to continue.
- Level layout should not be completely linear. Floors include optional rooms.
- Procedurally generated levels (random, no shared seed).
- At the end of every run should be a large room with a boss.

## Flashcards and Answering
- What triggers a question: bumping an enemy, exiting a level, unlocking a door.
- What is blocked until the player answers: the interaction itself. The player cannot pass an enemy, exit, or door without a correct answer. The game is turn-based, so nothing else happens while a question is open.
- Answer formats (v1): multiple choice and typed.
  - Multiple choice: if the set has too few other answers to fill every option, the remaining options are `None` and are not displayed.
  - Typed: graded with fuzzy matching. The user can always correct their answer before it is final.
  - Format by mastery: a question starts as multiple choice and switches to typed after a number of correct answers (number to be decided).
- Wrong-answer consequence: the player loses HP, scaled with depth. The correct answer is revealed.
- Mobile: when the keyboard is open, the question is displayed above the keyboard.
- Timing: response time is only recorded. It does not affect rewards or penalties.
- Question fields: see Question Storage Format.

## Spaced Repetition
- Wall time since past answer should NOT be the primary decision of what question appears. It should be some function of the correctness and (less importantly) the number of cards since last answer.
- Modeled after Quizlet's system, not traditional Leitner boxes:
  - Questions answered wrong come back more often.
  - Questions answered correctly enough times are asked in a harder format (typed instead of multiple choice).
- Questions are pulled from the chosen question set. For small sets, seeing the same few questions repeatedly is acceptable.

## Combat and Powerups
- Player stats (HP, attack, gold, XP):
- Enemy types and bosses:
  - Small enemies are defeated with one correct answer.
  - Medium enemies take two or three correct answers.
  - Harder enemies, including bosses, take more.
- Damage rules:
  - A wrong answer costs the player HP, scaled with depth.
  - Armor and weapons change the probability of dodging an attack or dealing double damage.
  - Beginner weapons have a small chance to miss.
  - Streaks and depth scaling for player damage:
- Powerup: Double-down (activate before seeing next question; double damage if right, enemy deals double if wrong) **(known, refine rules)**:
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
  - Show a running graph, over the past 50 cards (may be changed lated), of the accuracy per card.
    - X axis: the ith encounter, with the rightmost point being the most recent encounter.
    - Y axis: each point is wrong or right (or in between, if half-grades exist).
    - A line shows the running average.
  - Show the most difficult cards

## Later Additions
- Dying should cost the player something (not decided what).
- Persistent user upgrades, and the currency that pays for them.
- Custom question set input by the user.
- Remaining fun elements: armor/weapon variety, more powerups, push-your-luck.

## Other Ideas (Don't Implement Yet)
- Incorporate GenAI question generation or answer grading. This would require a backend. This is very promising, as I could mimic an AI tutor that personalizes responses to help students learn. Or, a question could be multi-part, and continue when the user types a complex-enough answer.
- Scrape or import to usable questions from course content.
