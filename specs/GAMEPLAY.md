# Gameplay: Game Loop, Dungeon, Combat, Objects, and UI

Read this file for how a run works, how floors are built, how combat and powerups work, the shape of game objects, and the look and feel. Values in `BACKTICKS_CAPS` are defined in `specs/PARAMETERS.md`. Question and answering rules are in `specs/LEARNING.md`.

Contents:
- Core Game Loop: modes, win and lose, review run
- Level Layout: floors, movement, enemies, chests
- Combat and Powerups: player stats, damage, streak shield, double-down
- Game Object Model: Enemy, Weapon, Armor, Powerup properties
- UI and Game Feel

## Core Game Loop
- The generator samples an early normal-floor budget from `FLOOR_QUESTIONS_MIN` to `FLOOR_QUESTIONS_MAX`, counting main enemy hits and the exit question. The budget grows every `FLOOR_QUESTION_GROWTH_INTERVAL` floors up to `FLOOR_QUESTION_BUDGET_CAP`. Actual question counts vary with weapon rolls, retries, and optional encounters. The boss is the only required enemy on boss floors, and the exit still requires a question. Wrong-answer damage continues scaling after the floor size and question budget reach their limits.
- Two main modes: study sprint and endless.
  - Study sprint: Something like 5-10 floors per "run" (`SPRINT_FLOORS`). Total of 15 minutes per run (`RUN_TARGET_MINUTES`)
    - This is a limited-floor challenge. The dungeon is random: not preset, not seeded, not shared between players.
    - A new run draws from all sets selected on the question-set management page. Resuming uses the question pool saved when that run started.
  - Endless: Endless levels. A boss appears every `BOSS_FLOOR_INTERVAL` floors.
  - In either mode, the player can voluntarily end the run at any point. Running out of health also ends the run, including in endless mode.
- Bumping an enemy, unlocked exit, locked door, or unopened chest opens a question. These interactions are turn-based.
- IMPORTANT: There should be other fun elements (armor/weaspons system, powerups, nonlinearity, risk-reward, "push your luck" (go another level)) that make it fun.
  - v1 focus: nonlinear maps and risk-reward. The rest comes later.
- Lose condition: the player runs out of health. If they confirmed at least one wrong answer during the run, offer an optional review of those cards.
  - The review ends when every missed question has been answered correctly `REVIEW_CORRECT_NEEDED` times. The correct answers can be nonconsecutive.
  - There is no penalty for not completing it. The player can leave at any time.
  - Missed questions that are answered wrong during the review come back until the threshold is met.
- Game-related run state is saved at every floor transition; progress within the current floor is not restored. Learning statistics are saved whenever they change. Persistent user upgrades are deferred (see Later Additions in `SPEC.md`).
- Proposed: correct answers at doors and exits also give XP and add to the streak; wrong ones reset the streak.
- Proposed: the run summary shows whether the run was won, lost, or ended voluntarily, floors cleared, questions answered, correct answers, accuracy, and level reached.

## Level Layout
- 2D-grid dungeon. Each floor should not be just rectangular.
- The camera scrolls. Early floors have `FLOOR_MAIN_ROOMS_MIN` main rooms and start at `FLOOR_START_HEIGHT_TILES` tiles high. Every `FLOOR_ROOM_GROWTH_INTERVAL` floors, add one main room with `FLOOR_ROOM_COLUMN_TILES` tiles of width and `FLOOR_HEIGHT_GROWTH_TILES` more rows. Stop expanding the layout at `FLOOR_MAIN_ROOMS_MAX` main rooms, which sets the maximum dimensions `FLOOR_WIDTH_TILES` by `FLOOR_HEIGHT_TILES`.
- No fog of war: the whole explored layout and enemies are visible.
- Input: WASD or arrow keys for desktop, tap-location for mobile. Make sure display size is large enough that mobile users can accurately tap target locations most of the time (`MIN_TAP_TARGET_PX`).
- Enemies: should be stationary. Somehow force or incentivize users to beat the enemies; don't let users just walk by.
  - Main enemies must all be defeated (answered) before the player can leave the floor.
  - Extra enemies and risk-reward enemies are optional and not required to continue.
  - Defeating an optional enemy heals `OPTIONAL_ENEMY_HEAL` HP.
  - Some optional enemies are review enemies: they ask the player's most missed cards (see `LEARNING.md` > Statistics).
    - They are a different color from other enemies, and defeating one heals `REVIEW_ENEMY_HEAL` HP.
    - They do not appear if no question in the set has been answered wrong yet.
    - Once there is a missed card, one review enemy replaces an optional enemy on each newly generated floor.
  - Heals never raise HP above max HP. HP can be a half value (for example 7.5).
- Each floor has one main route through distinct rooms connected by short corridors. Straight, bent, and offset routes vary the shape of the floors. Space required encounters across rooms along this route.
  - `OPTIONAL_ROOMS_MIN` to `OPTIONAL_ROOMS_MAX` are proposed starting values for the number of optional rooms.
  - Short branches lead through locked doors to optional rooms with loot or an optional fight. Each branch has one connection to the main route.
  - The final room has one approach and leads to a dead-end exit alcove with exactly one walkable neighbor. On boss floors, this room contains the boss. Attach all optional branches earlier in the route.
  - Chests (`CHESTS_PER_FLOOR_MIN` to `CHESTS_PER_FLOOR_MAX` per floor) are placed in optional rooms and side branches. Bumping a chest asks a question. A correct answer opens it and awards a powerup. A wrong answer costs no HP and leaves the chest available to retry.
  - Each chest can be approached once its branch door is open, even while optional enemies and other chests are still on the floor.
  - Defeating a boss drops `BOSS_POWERUP_REWARD_COUNT` powerup(s) directly into the player's inventory. Both loot sources give each powerup equal odds.
- Procedurally generated levels (random, no shared seed).
- The final floor of a completed study sprint has a large room with a boss. In endless mode, a boss appears every `BOSS_FLOOR_INTERVAL` floors. A run may also end earlier through death or voluntary termination.
- Movement details (Proposed):
  - A tap moves one step toward the tapped tile, along the axis with the larger distance (horizontal on a tie). Tapping the player's own tile does nothing.
  - Enemies, locked doors, and the exit block the step: the player stays in place and the interaction starts. An unlocked door stays open, and a defeated enemy leaves the map.
  - Bumping the exit while main enemies remain asks no question. The game just says how many main enemies are left.
  - Optional and review enemies never stand on the only path to the exit or to a main enemy, so they never become required.
  - A boss floor is any floor with a boss enemy. The boss is a main enemy.
  - Tiles are `MIN_TAP_TARGET_PX` wide. The camera centers the player and stops at the map edges, but the left edge can scroll clear of the powerup buttons.

## Combat and Powerups
- Player stats (decided, all values tweakable in `specs/PARAMETERS.md`):
  - HP: current and max. Starts at `PLAYER_START_HP`.
  - Inventory: the powerups the player holds. v1 has two powerup types, double-down and healing potion.
  - Level and XP: `XP_PER_CORRECT_ANSWER` per correct answer, a level every `XP_PER_LEVEL` XP. Each level adds `LEVEL_UP_MAX_HP_GAIN` max HP and heals the same amount.
    - Proposed: the player starts at level 1 with 0 XP. XP is a running total, and the level is 1 + floor(XP / `XP_PER_LEVEL`).
  - Weapon: sets damage per correct answer, miss chance, and double-damage chance. The player starts with a beginner weapon.
  - Armor: sets the chance to dodge a hit. The player starts with none.
  - Healing: `FLOOR_CLEAR_HEAL` HP when a floor is cleared.
  - Not in v1: attack as a separate stat, defense as a separate stat, and gold. Gold arrives with upgrades and shops (see Later Additions in `SPEC.md`).
- Enemy types and bosses:
  - Each enemy's `hits` and `baseDamage` are properties of that enemy (see Game Object Model below and the enemy definitions table in `specs/PARAMETERS.md`).
  - Small enemies take one hit: one correct answer defeats them, unless the weapon misses (intended).
  - Medium enemies take two or three correct answers.
  - Harder enemies, including bosses, take more.
- Fights: bumping an enemy starts a fight. Questions keep coming, after right and wrong answers, until the enemy or the player is defeated. The player cannot leave a half-beaten enemy.
- Damage rules:
  - A wrong answer costs the player the enemy's `baseDamage` HP, plus 1 for every `DEPTH_DAMAGE_STEP` floors of depth.
    - Proposed: the depth bonus is floor((floor number - 1) / `DEPTH_DAMAGE_STEP`), with floor 1 as the first floor. The first `DEPTH_DAMAGE_STEP` floors add 0.
  - Armor and weapons change the probability of dodging an attack or dealing double damage.
  - Beginner weapons have a small chance to miss (the weapon's `missChance`).
  - Weapon roll for a correct answer: first check for a miss (no damage). If it did not miss, check for a double hit (the weapon's `doubleChance`). Otherwise deal the weapon's `damage`.
    - Proposed: the miss and double checks use separate random draws, so the double chance applies only to rolls that did not miss. A miss still gives XP, since the answer was correct.
  - A "streak" is the number of questions answered correctly in a row. It counts only correct answers: weapon misses, double hits, and double-down rolls do not change it. Streaks do not change damage.
  - Streak shield: while the streak is at least `STREAK_SHIELD_THRESHOLD`, the next wrong answer costs no HP. The streak still resets to 0, and the answer still counts as wrong for scheduling and for dropping typed questions back to multiple choice.
    - Proposed: on a wrong answer the shield is checked before armor dodge, so a shielded hit makes no dodge roll.
- Powerups are items the player holds in an inventory. They are gained only from chests and from defeating bosses (see Level Layout).
- Powerup: Double-down.
  - The player turns it on by clicking or tapping its powerup button, or by pressing `DOUBLE_DOWN_KEY`. Pressing it again turns it off. There is no prompt.
  - The button and key only work if the player holds at least one double-down.
  - It is switched on before the question is seen. It lasts one question and then uses up one double-down.
  - It only takes effect on a question against a medium or larger enemy (`DOUBLE_DOWN_MIN_ENEMY_TIER`). It stays armed through other questions until switched off or spent.
  - If the answer is correct, the weapon is rolled `DOUBLE_DOWN_ROLLS` times instead of once. Each roll is independent, using the weapon's miss chance and double-damage chance. The player can miss on every roll (0 damage), or double on every roll (4 hits with the starter weapon).
  - If the answer is wrong, the HP lost is multiplied by `DOUBLE_DOWN_WRONG_MULTIPLIER`. Armor dodge still applies.
  - A double-down question counts as one question for the streak. A correct answer adds 1 to the streak, not 2.
  - A double-down question counts once for the streak shield. If the shield is active and the answer is wrong, the shield cancels the HP loss, including the doubled loss, and the streak resets.
- Powerup: Healing potion. Restores `HEALING_POTION_HEAL` HP. The player uses it by clicking or tapping its powerup button, at any time a question is not open, including between questions in a fight.
- While the player holds a powerup, the fight pauses between prompts so the player can use an item or choose Next question.
- Powerup buttons: every powerup has a button on the left side of the screen, on desktop and mobile, sized at least `MIN_TAP_TARGET_PX`. The buttons float over the left edge of the map, so they take no width from it on mobile. A powerup's button is only shown while the player holds at least one.
- Other powerups or loot:

## Game Object Model
Enemies, weapons, and armor are organized through shared definitions. Game logic reads these properties and never branches on a specific enemy or item name.

- **Enemy** (a shared class or interface). Every enemy type has the same properties:
  - `id` and `name`.
  - `tier`: small, medium, large, or boss. Tiers have an order, so rules like "medium or larger" compare tiers (`DOUBLE_DOWN_MIN_ENEMY_TIER`).
  - `hits`: how many hits are needed to defeat this enemy.
  - `baseDamage`: HP the player loses on a wrong answer to this enemy on floor 1, before depth scaling.
  - `sprite`: a key for the enemy's art in the skin catalog.
  - Each enemy on a floor is an instance with its own current hits remaining. A new enemy type is added by adding a definition, not by changing combat code.
- **Weapon** (a shared class or interface). Each weapon instance carries its own properties:
  - `id` and `name`.
  - `damage`: hits dealt by a normal correct answer.
  - `missChance`: chance a roll deals no damage.
  - `doubleChance`: chance a roll deals double damage.
  - The player holds a weapon instance, and combat reads the chances from it. Two weapons of the same kind could have different values.
- **Armor** (same pattern): `id`, `name`, and `dodgeChance`. I added this for consistency, since armor already has a chance-based effect.
- **Powerup**: shared interface with `id` and `name`. v1 has two powerups, double-down and healing potion.
- Question and question set objects follow Question Storage Format in `specs/LEARNING.md`.

## UI and Game Feel
- Theme: subdued pixel art, with warm stone on the main floors and cooler stone on boss floors. Draw connected masonry around rooms and corridors. Fill the diagonal gaps at outside corners with rounded decorative wall tiles. The art does not change which tiles can be walked on or saved. Main, optional, and review enemies have distinct markers.
- First visit: show keyboard or touch movement instructions and explain that bumping an enemy opens a question. Keep the hint visible until the player beats an enemy or loses their first fight. Solid diamonds identify required enemies.
- Questions open beside the map on wide screens and below it on narrow screens. On wide screens the question panel overlays the map's right edge instead of resizing the screen, and the camera keeps the fight clear of it. Every enemy displays its current/max hits above its sprite. During a fight, keep the opponent's remaining health and the previous result beside the question. If the player can use a powerup, put **Next question** in that same panel. Show each held powerup as a distinct map-overlay icon with its count. A message line overlays the top of the map and covers exploration and the outcome of completed encounters. Showing the panel or the message never makes the screen scroll.
- Show a large, brief banner in the center of the screen on floor entry with the floor number, boss label when applicable, and the current goal. Use a smaller banner with the opponent's name and hits remaining when a fight starts. Banners do not block input.
- HUD contents:
  - HP / max HP (with halves), level, XP toward the next level, floor number (with a total for sprints and a mark on boss floors), and streak (marked when the shield is active).
  - Keep the next step in the HUD: defeat the remaining marked enemies, then take the exit. The exit uses a distinctive glowing sprite with a defeated/required count above it (for example, `0/2`). Show **Locked** while enemies remain and **Open** once the target is reached. Use a brighter glow for an open exit, with a steady glow when reduced motion is enabled.
- After the player confirms a combat answer, the attacker lunges toward their target and returns to their tile. The player attacks on a correct answer, including weapon misses and every double-down roll. On a wrong answer the enemy attacks, including when armor or the streak shield prevents damage. Health shown in the UI changes at contact; the game still resolves and saves the confirmed answer once.
- Show a large, high-contrast popup on the target at contact with the signed damage applied (for example `−1` or `−2`). Give **Double hit** and **Miss** distinct graphics and sound cues, and show **Blocked** or **Dodged** when appropriate. Double-down still shows one popup per roll. Reuse signed popups for health restored by potions, rewards, or level-ups. Use the actual change after clamping at zero or maximum health. Leave a text description, and honor reduced motion by removing the lunge and keeping a stationary popup.
- Sound: play quiet footsteps on successful movement and distinct sounds the first time the player faces each enemy, door, or chest in a run. Each footstep may finish even if the player takes another step. The sounds play at the start of the encounter, with separate cues for combat impacts, unlocking, descending, and healing. The title and dungeon share one saved mute toggle.
- Menus and pages (title, summary, review, statistics, question-set management) and the run HUD use the dungeon palette, pixel-edged panels and buttons, a pixel font for headings, and a highly legible font for reading. Content is left-aligned. The title screen shows each mode as a doorway, with that mode's resume action under it.
