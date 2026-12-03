# Unresolved Issues

Open items as of step 6. "Proposed" items are starting choices pending playtesting or confirmation. Parameter values are in `specs/PARAMETERS.md`.

## Open design questions
- **Scheduling balance:** playtest how quickly misses return, how much of a set a sprint covers, and how well players answer later typed checks. The draw weights are tunable in `specs/PARAMETERS.md`.
- **Fuzzy matching at 0.15** (your value): "hypothyroidism" still passes for "hyperthyroidism". Answers of 6 letters or fewer must be typed exactly ("Tokio" fails for "Tokyo").
- **Loot balance:** playtest equal odds for potions and double-down and the placement of chests behind optional doors.
- **Review pacing:** playtest one review enemy per newly generated floor after the player has missed a card. Step 7 will make that history available across runs.
- **Dying should cost something:** undecided (Later Additions).
- **Double-down `Q` key:** kept as a desktop shortcut next to the button. Not confirmed.
- **UI and Game Feel:** tune feedback timing, volume, and mobile layout after playing the Step 8 changes on desktop and mobile.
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
- **Browser playtest:** Puppeteer's test browser verified floor entry, combat, the exit, and descent on desktop. It also checked touch movement and the encounter panel at a phone viewport. Physical phone keyboard behavior remains to be tested.
- **No committed browser suite** for `src/main.ts`, `src/ui/questionView.ts`, or `src/ui/mapView.ts` (DOM code).
- **Mobile keyboard** behavior is untested on a real phone.
- **Hosting:** `.github/workflows/ci.yml` tests and builds but doesn't deploy to GitHub Pages. There is no `vite.config.ts` with `base: '/15113-project3/'` yet.
- **Code layout:** `src/model/` still mixes learning (`question.ts`) and gameplay (`floor.ts`, `gameObjects.ts`).
- **Leftovers in `/tmp`:** `df-playtest/` (test browser and profile), `df-smoke/`, `df-build/`, `chrome-shot/`.

## Your design decisions (not in the spec)
- **Fuzzy matching:** you scrapped exact matching for number answers, so numbers are graded fuzzily like other text.
- **Hosting:** GitHub Actions builds and deploys the site to GitHub Pages.
- **Browser testing:** only with your approval, and only with Puppeteer's own test browser, never your installed Chrome.
