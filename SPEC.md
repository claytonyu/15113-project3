# Specification of Project Core Mechanics

## Overview
I'm making a spaced-repetition game to help students study. It should be a 2D tile-based dungeon crawler where the user answers questions to defeat enemies and level up. The game should be agnostic to the topic of study, and the user should be able to input their own custom questions.

## Definitions
- A "question" is a prompt that the user faces, where they learn. This can be in one of many formats, including: multiple choice, typed answer, explain (using GenAI grading). The answer will be graded, and the player benefits from correct answers.
- A "question set" is a collection of related questions. A new run draws from the combined pool of all selected sets.
- v1 supports multiple choice and typed answer only. "Explain" is deferred (see Other Ideas below).

## Platform
- Made as a webapp, with logic computed locally.
- Stack: HTML and TypeScript, built with Vite. `npm run dev` serves the game locally with live reload, and `npm run build` makes the deployable `dist/` folder.
- Tests run on Node's built-in test runner (`npm test`), which runs `.ts` files directly. `npm run typecheck` checks types with `tsc`.
- Use only TypeScript syntax that can be stripped (no `enum`, `namespace`, or constructor parameter properties), so Node can run the code without compiling it.
- Code layout: rules from `specs/LEARNING.md` go in `src/learning/`, rules from `specs/GAMEPLAY.md` go in `src/gameplay/`, helpers both use go in `src/shared/`, and display code goes in `src/ui/`.
- No backend for now, but this may be added only for a database & using in-game generative AI API calls later in development.
- This game should support BOTH desktop and mobile browsers.
- Storage: versioned localStorage entries. Keep one resumable run per mode.
- Save a checkpoint when a run starts and at each floor transition. Resume at that floor's entrance with the exact saved layout and run state from entry. Movement, combat, and other changes on that floor reset. A run's review list restores the misses through its checkpoint.
- Pausing preserves the checkpoint. Ending a run, losing, or winning removes the checkpoint for that mode. Confirm before replacing a saved run with a new one. Debug runs use separate session state.
- Save learning statistics after each confirmed dungeon or post-loss review answer, including during a floor.

## Spec Files
This spec is split by purpose. Read this file first, then only the files and sections your task needs (the Checklist below lists them per step).

| File | Purpose | Sections |
|---|---|---|
| `SPEC.md` (this file) | Overview, platform, build order, debug controls, testing, future ideas | Overview, Definitions, Platform, Checklist, Debug Mode, Testing, Later Additions, Other Ideas |
| `specs/PARAMETERS.md` | Every numeric value and choice, plus enemy, weapon and armor definitions | Run structure, Questions and grading, Player, Combat, Enemy and equipment definitions, Review run and statistics |
| `specs/GAMEPLAY.md` | How a run works: modes, dungeon, combat, powerups, object properties, UI | Core Game Loop, Level Layout, Combat and Powerups, Game Object Model, UI and Game Feel |
| `specs/LEARNING.md` | How questions work: format, answering, grading, scheduling, statistics | Question Storage Format, Flashcards and Answering, Spaced Repetition, Custom Flashcard Sets, Statistics |

Convention: a value written as `NAME_IN_CAPS` is a parameter. Its value is in `specs/PARAMETERS.md` and in the code's config file, and is never repeated or hard-coded elsewhere.

## Checklist
Build these in order. We start small, then expand bit by bit.

### Working rules
- One step per AI request. Start the next step only after the tests pass and the work is committed.
- Game rules (grading, scheduling, combat, generation) are separate from display code and take no DOM input.
- New enemies, weapons, and questions are added as data, not new code paths.
- Random choices take an injectable random function, so tests can fix the values. The real game is still unseeded.
- Values from `specs/PARAMETERS.md` come from the config file, never hard-coded.

### Steps
Each step lists what to read. Everything else can be skipped. Files are in `specs/`.

1. **Foundation and core questioning mechanic:** project skeleton, config file, Game Object Model definitions, the bundled sample question set, and multiple choice questions with grading and the reveal screen. (Start with one question type.)
   - Read: all of `PARAMETERS.md` (the config holds every value); `GAMEPLAY.md` > Game Object Model; `LEARNING.md` > Question Storage Format, Flashcards and Answering.
2. **Typed answers and scheduling:** fuzzy matching with the "I was right" / "I was wrong" overrides, picking the next question (a different one on retry), switching between multiple choice and typed, and recording every encounter in an answer log.
   - Read: `LEARNING.md` > Question Storage Format, Flashcards and Answering, Spaced Repetition, Statistics (answer log only); `PARAMETERS.md` > Questions and grading.
3. **Combat on one screen (no map):** fights that continue until the enemy or player is defeated, enemy hits, weapon rolls, damage, HP, XP and levels, streak and streak shield.
   - Read: `GAMEPLAY.md` > Combat and Powerups (skip double-down), Game Object Model; `PARAMETERS.md` > Player, Combat, Enemy and equipment definitions.
4. **Grid, movement, and main game loop:** hand-made floors with keyboard and tap input, stationary enemies, doors, and an exit locked until the main enemies are defeated. Chain floors with carried-over HP, game over and run summary, and study sprint mode with a boss at the end.
   - Read: `GAMEPLAY.md` > Core Game Loop, Level Layout; `LEARNING.md` > Flashcards and Answering (triggers and blocking); `PARAMETERS.md` > Run structure, Player.
5. **Procedural floors and endless mode:** non-rectangular layouts with one main route through rooms and corridors, short optional branches, and a reachable exit in a dead-end alcove. Endless mode with a boss every `BOSS_FLOOR_INTERVAL` floors. Allow the player to end either mode voluntarily at any point.
   - Read: `GAMEPLAY.md` > Core Game Loop, Level Layout; `PARAMETERS.md` > Run structure.
6. **Chests, powerups, and review run:** chests on non-linear paths, boss drops, the double-down and healing potion powerups, optional-enemy heals, review enemies that ask the most missed cards, and the optional review run after losing.
   - Read: `GAMEPLAY.md` > Core Game Loop (lose condition), Level Layout (chests, optional enemies), Combat and Powerups (powerups, double-down, streak shield); `LEARNING.md` > Statistics (most missed cards); `PARAMETERS.md` > Combat, Review run and statistics.
7. **Saving and statistics:** save run state per floor and statistics (including per-question progress) in localStorage. Add the running accuracy graph and most missed cards.
   - Read: Platform (above); `LEARNING.md` > Statistics; `PARAMETERS.md` > Review run and statistics.
8. **Unique enemies, backgrounds, and UI polish:** real enemy definitions and pixel art added as data, HUD, feedback animations, sound, and the mobile layout.
   - Teach movement and the first encounter, keep the floor objective visible, and put combat health, results, and the next action in one panel.
   - Announce floor entry and battle starts, show defeated/required enemies above a glowing exit, and draw connected walls with rounded outside corners.
   - Animate every strike, including misses, and show signed health changes at impact. Reuse the same feedback for healing. Add footsteps and distinct sounds when first facing a door, chest, or enemy.
   - Read: `GAMEPLAY.md` > UI and Game Feel, Game Object Model; `PARAMETERS.md` > Enemy and equipment definitions.
9. **Question-set management:** add a separate page to create, view, edit, and delete sets and their questions, import TSV cards, and choose one or more sets for the next run.
   - Read: `LEARNING.md` > Question Storage Format, Spaced Repetition, Custom Flashcard Sets, Statistics; `GAMEPLAY.md` > Core Game Loop.

Each step gets its own tests (see Testing). After step 8, items from Later Additions become new numbered steps.

## Debug Mode
- Enable Debug mode on the title screen before starting a study sprint or an endless run. Overlay the HUD's floor navigation arrows on the map, so they never resize the screen. Show the reason beside the arrows when an arrow is disabled. Put `Simulate correct` and `Simulate wrong` in the question panel, and keep them visible but disabled during answer feedback so the panel does not jump. Floor 1 has no floor above it. A study sprint has no floor below its final boss floor. Endless mode can continue below its boss floors.
- Going deeper generates the destination immediately if this is its first visit. Skipping needs no exit answer and gives no clear, heal, or XP. Difficulty currently depends on the destination floor number. If difficulty later depends on enemies defeated, account for the skipped enemies when calculating difficulty for a newly generated floor. Keep those enemies on the old floor for revisits.
- Keep visited floors in memory for the current debug run. Restore the layout, player position, doors, remaining enemies and their health, and any pending interaction on return. Open a new prompt for a restored interaction and discard unconfirmed answer input. Player HP, XP, and confirmed answers follow the player across floors.
- For any question, provide `Simulate correct` and `Simulate wrong` controls. Simulated answers follow the usual rules for the interaction, including weapon and armor rolls and the streak shield in combat. They do not record learning encounters. Debug runs are separate from saved study progress.

## Testing
- For every checklist item, create tests in the `tests` folder and make sure they pass.
- When writing and running these tests, spin off a subagent so the main conversation is not blocked.

## Later Additions
- Dying should cost the player something (not decided what).
- Persistent user upgrades, and the currency that pays for them.
- Shops, potentially selling powerups or other items, when currency is added.
- Remaining fun elements: armor/weapon variety, more powerups, push-your-luck.
- Half-grades produced by the game (for example, partial credit on typed answers).

## Other Ideas (Don't Implement Yet)
- Incorporate GenAI question generation or answer grading. This would require a backend. This is very promising, as I could mimic an AI tutor that personalizes responses to help students learn. Or, a question could be multi-part, and continue when the user types a complex-enough answer.
- Scrape or import to usable questions from course content.
