# Unresolved Issues

Open items as of step 5. "Proposed" items are starting choices pending playtesting or confirmation. Parameter values are in `specs/PARAMETERS.md`.

## Open design questions
- **Scheduling formula:** deferred by you. `questionWeight` in `src/learning/scheduler.ts` is a placeholder. How never-asked questions are weighted is also undecided.
- **Fuzzy matching at 0.15** (your value): "hypothyroidism" still passes for "hyperthyroidism". Answers of 6 letters or fewer must be typed exactly ("Tokio" fails for "Tokyo").
- **Chests:** whether opening one needs a question (undecided in the spec), and the odds of a potion vs a double-down (Proposed: even).
- **Review enemies:** how many per floor. "No question answered wrong yet" was read as ever, across runs, not this run only (assumption).
- **Most missed cards, ties:** Proposed: a higher share of wrong answers ranks first (3 of 3 above 3 of 30).
- **Dying should cost something:** undecided (Later Additions).
- **Reload behavior (step 7):** decide how to preserve the generated layout at a floor checkpoint so reloading cannot reroll the floor.
- **Double-down `Q` key:** kept as a desktop shortcut next to the button. Not confirmed.
- **UI and Game Feel:** feedback animations and sound are still blank in the spec.
- **Sample set:** placeholder world capitals. The real content is undecided.
- **Distractors:** use only the first (canonical) answer of other questions. Not confirmed.

## Proposed decisions to review
Recorded in the spec as "Proposed" by agents:
- **Depth damage:** +1 per `DEPTH_DAMAGE_STEP` floors, starting on floor 4.
- **Weapon roll:** the miss and double checks are separate draws, so the real double chance is 4.5% for the starter sword. A miss still gives XP and streak.
- **Streak shield:** checked before armor dodge.
- **Typed answers:** blank answers are ignored, not graded. Override buttons toggle. Response time excludes the reveal screen.
- **Taps:** a tap moves one step along the longer axis toward the tapped tile.
- **Exit:** bumping it while main enemies remain asks no question.
- **Procedural pacing:** playtest the normal-floor question budget as it grows with depth, the boss difficulty, and the frequency of a second main route.
- **Doors and exits:** correct answers give XP and add to the streak.
- **Run summary and HUD:** see `GAMEPLAY.md` > Core Game Loop and UI and Game Feel.
- **Unconfirmed values:** every parameter marked "Proposed" in `PARAMETERS.md`.

## Testing and technical
- **Never played in a real browser.** Puppeteer's test browser times out loading the page, while `curl` loads it instantly. It's unknown whether the cause is the tool or the game. Run `npm run dev` to find out.
- **No automated tests** for `src/main.ts`, `src/ui/questionView.ts`, or `src/ui/mapView.ts` (DOM code).
- **Mobile keyboard** behavior is untested on a real phone.
- **Hosting:** `.github/workflows/ci.yml` tests and builds but doesn't deploy to GitHub Pages. There is no `vite.config.ts` with `base: '/15113-project3/'` yet.
- **Code layout:** `src/model/` still mixes learning (`question.ts`) and gameplay (`floor.ts`, `gameObjects.ts`). `tests/` is flat.
- **Leftovers in `/tmp`:** `df-playtest/` (test browser and profile), `df-smoke/`, `df-build/`, `chrome-shot/`.

## Your design decisions (not in the spec)
- **Fuzzy matching:** you scrapped exact matching for number answers, so numbers are graded fuzzily like other text.
- **Hosting:** GitHub Actions builds and deploys the site to GitHub Pages.
- **Browser testing:** only with your approval, and only with Puppeteer's own test browser, never your installed Chrome.
