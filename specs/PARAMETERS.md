# Parameters and Definitions

Read this file when you need a numeric value or a choice (floor counts, chances, thresholds, enemy and weapon definitions). Other spec files refer to these values by their `NAME` and do not repeat the numbers.

Contents (read only the groups you need):
- Run structure
- Questions and grading
- Player
- Combat
- Enemy and equipment definitions
- Review run and statistics

## Tunable Parameters
Every number or choice below is a named parameter. In the code they live together in one config file (`src/config.ts`), with no values hard-coded elsewhere, so they can be tweaked by hand. The rest of this spec refers to them by name.

"You" means you specified the value. "Proposed" means I picked a starting value that you have not confirmed.

### Run structure
| Parameter | Value | Source | Meaning |
|---|---|---|---|
| `BOSS_FLOOR_INTERVAL` | 10 | You | Endless mode: a boss floor every this many floors |
| `SPRINT_FLOORS` | 7 | Proposed | Floors in a study sprint (you said roughly 5-10) |
| `RUN_TARGET_MINUTES` | 15 | You | Target length of a study sprint run |
| `FLOOR_QUESTIONS_MIN` / `FLOOR_QUESTIONS_MAX` | 3 / 5 | You | Early normal-floor budget range for main enemy hits plus the exit question. Actual question counts can vary. |
| `FLOOR_QUESTION_GROWTH_INTERVAL` | 3 | Proposed | Floors between increases of one to the normal-floor budget range |
| `FLOOR_QUESTION_BUDGET_CAP` | 16 | Proposed | Maximum normal-floor budget before weapon rolls and retries |
| `FLOOR_MAIN_ROOMS_MIN` / `FLOOR_MAIN_ROOMS_MAX` | 3 / 6 | Proposed | Initial and maximum room counts along the main route |
| `FLOOR_ROOM_GROWTH_INTERVAL` | 5 | Proposed | Floors between adding a main room, up to the room limit |
| `FLOOR_ROOM_COLUMN_TILES` | 8 | Proposed | Width allotted to each main room, including walls and corridor space |
| `FLOOR_START_HEIGHT_TILES` / `FLOOR_HEIGHT_GROWTH_TILES` | 16 / 2 | Proposed | Starting height and the height added at each room increase |
| `FLOOR_WIDTH_TILES` / `FLOOR_HEIGHT_TILES` | 48 / 22 | Proposed | Maximum dimensions derived from the room limit and tile increments |
| `OPTIONAL_ROOMS_MIN` / `OPTIONAL_ROOMS_MAX` | 1 / 2 | Proposed | Optional rooms per floor |
| `MIN_TAP_TARGET_PX` | 64 | You | Smallest tile size on mobile, for accurate taps |

### Questions and grading
| Parameter | Value | Source | Meaning |
|---|---|---|---|
| `CORRECT_TO_ADVANCE` | 2 | You | Consecutive correct answers at the current format before advancing one level |
| `MC_OPTION_COUNT` | 4 | Proposed | Options per multiple choice question (missing ones are `None`) |
| `FUZZY_MAX_EDIT_RATIO` | 0.15 | You | Typed answers within this fraction of the answer's length in edits count as correct |
| `FUZZY_IGNORE_CASE` | true | Proposed | Ignore capitalization when grading typed answers |
| `FUZZY_TRIM_WHITESPACE` | true | Proposed | Ignore leading, trailing and repeated spaces |
| `SR_PERFORMANCE_SHARE` | 0.8 | Proposed | Share of each draw determined by performance, from 0 to 1. Coverage gets the remaining share. |
| `SR_PRIOR_MISSES` / `SR_PRIOR_ATTEMPTS` | 1 / 4 | Proposed | Prior counts added to the current format's misses and attempts. Prior attempts must be positive and at least the prior misses. |
| `SR_MISS_RATE_WEIGHT` | 4 | Proposed | Strength of the smoothed miss rate in the performance weight |
| `SR_STREAK_DAMPING` | 0.5 | Proposed | How quickly a correct streak reduces the miss-rate boost |
| `SR_LAST_MISS_BONUS` | 1.5 | Proposed | Extra performance weight after the card's most recent answer was wrong |
| `SR_UNSEEN_WEIGHT` | 3 | Proposed | Coverage weight of a card with no confirmed encounters. Must be positive. |
| `SR_COVERAGE_BONUS_CAP` | 1 | Proposed | Maximum coverage bonus from the number of encounters since the card last appeared |
| `SR_REVIEW_RANK_BONUS` | 1 | Proposed | Extra multiplier for review enemies. Divide by the card's rank before adding to the base multiplier. |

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
| `DEPTH_DAMAGE_STEP` | 3 | Proposed | Wrong-answer damage rises by 1 every this many floors |
| `DOUBLE_DOWN_ROLLS` | 2 | You | Weapon rolls made for one correct answer under double-down |
| `DOUBLE_DOWN_WRONG_MULTIPLIER` | 2 | You | Multiplier on HP lost if the double-down answer is wrong |
| `DOUBLE_DOWN_MIN_ENEMY_TIER` | medium | You | Smallest enemy tier double-down can be used against |
| `DOUBLE_DOWN_KEY` | Q | Proposed | Keyboard key that toggles double-down on or off (not a WASD key) |
| `BOSS_POWERUP_REWARD_COUNT` | 1 | Proposed | Powerups dropped when a boss is defeated |
| `CHESTS_PER_FLOOR_MIN` / `CHESTS_PER_FLOOR_MAX` | 1 / 2 | Proposed | Chests placed per floor, always on non-linear paths |
| `STREAK_SHIELD_THRESHOLD` | 5 | Proposed | Streak length at which the streak shield is active |
| `OPTIONAL_ENEMY_HEAL` | 0.5 | You | HP healed when an optional enemy is defeated |
| `REVIEW_ENEMY_HEAL` | 1 | You | HP healed when a review enemy is defeated (instead of `OPTIONAL_ENEMY_HEAL`) |
| `HEALING_POTION_HEAL` | 3 | Proposed | HP restored by one healing potion |

### Enemy and equipment definitions
These values are properties of each enemy or item (see Game Object Model in `specs/GAMEPLAY.md`), not global settings. They are kept in the same config area so they can still be tweaked by hand.

Enemy definitions:
| Enemy id | `name` | `sprite` | `tier` | `hits` | `baseDamage` | Source |
|---|---|---|---|---|---|---|
| `small` | Ember Imp | imp | small | 1 | 1 | `hits` is yours, `baseDamage` is proposed |
| `medium_a` | Mire Slime | slime | medium | 2 | 1 | `hits` is yours, `baseDamage` is proposed |
| `medium_b` | Hollow Scout | scout | medium | 3 | 1 | `hits` is yours, `baseDamage` is proposed |
| `large` | Crypt Spider | spider | large | 4 | 2 | Proposed |
| `boss` | Ossuary Guardian | guardian | boss | 8 | 2 | Proposed |

Weapon definitions:
| Weapon id | `damage` | `missChance` | `doubleChance` | Source |
|---|---|---|---|---|
| `starter_sword` | 1 | 0.10 | 0.05 | Proposed |

Armor definitions:
| Armor id | `dodgeChance` | Source |
|---|---|---|
| `none` | 0.0 | Proposed |

### Review run and statistics
| Parameter | Value | Source | Meaning |
|---|---|---|---|
| `REVIEW_CORRECT_NEEDED` | 2 | Proposed | Correct answers needed per missed question to complete a review |
| `STATS_GRAPH_WINDOW` | 50 | You | Number of recent encounters shown in the accuracy graph |
| `ANSWER_LOG_MAX` | 1000 | Proposed | Encounters kept in the saved answer log (you chose to cap it). Older entries are dropped |
