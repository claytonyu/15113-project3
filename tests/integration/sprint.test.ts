/**
 * Integration tests for checklist steps 2-5: plays sprints and endless floors through
 * the real Run, QuizSession, combat, and floors, with a scripted player who
 * walks shortest paths and answers by strategy. Invariants are checked after
 * every action, so a failure points at the action that broke a rule.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_FLOOR_INTERVAL, CORRECT_TO_ADVANCE, FLOOR_CLEAR_HEAL, LEVEL_UP_MAX_HP_GAIN, SPRINT_FLOORS } from '../../src/config.ts';
import { countMainEnemiesLeft, stepFrom } from '../../src/gameplay/movement.ts';
import { Run, type Interaction, type RunMode } from '../../src/gameplay/run.ts';
import { samePosition, tileAt, type Direction, type Floor, type Position } from '../../src/model/floor.ts';
import { seededRng } from '../helpers/seededRng.ts';

const DIRECTIONS: Direction[] = ['up', 'down', 'left', 'right'];
const WRONG_ANSWER = 'zzzz-not-an-answer';
/** Enough to clear two boss intervals; reaching it means the player is stuck. */
const MAX_ACTIONS = 20000;

/** Decides whether the scripted player answers this question correctly. */
type Strategy = (interaction: Interaction, attemptAtThisTarget: number) => boolean;

/**
 * First step of a shortest path to the nearest goal: a main enemy while any
 * remain, otherwise the exit. Doors are walkable (bumping a locked one asks a
 * question). Other enemies, chests and the exit are bumped, never walked through.
 */
function nextDirection(floor: Floor): Direction {
  const mainLeft = countMainEnemiesLeft(floor) > 0;
  const isGoal = (pos: Position): boolean =>
    mainLeft
      ? floor.enemies.some((e) => e.role === 'main' && samePosition(e.position, pos))
      : samePosition(floor.exit, pos);
  const isWalkable = (pos: Position): boolean =>
    tileAt(floor, pos) === 'floor' &&
    !samePosition(floor.exit, pos) &&
    !floor.enemies.some((e) => samePosition(e.position, pos)) &&
    !floor.chests.some((chest) => samePosition(chest.position, pos));

  const seen = new Set([`${floor.player.x},${floor.player.y}`]);
  const queue: { pos: Position; first: Direction }[] = DIRECTIONS.map((d) => ({
    pos: stepFrom(floor.player, d),
    first: d,
  }));
  while (queue.length > 0) {
    const { pos, first } = queue.shift()!;
    const key = `${pos.x},${pos.y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (isGoal(pos)) return first;
    if (!isWalkable(pos)) continue;
    for (const d of DIRECTIONS) queue.push({ pos: stepFrom(pos, d), first });
  }
  throw new Error(`No path to a goal on floor ${floor.id}`);
}

/** Identifies the object being bumped so retries can be counted per target. */
function targetKey(interaction: Interaction): string {
  if (interaction.kind === 'fight') return `fight:${interaction.target.position.x},${interaction.target.position.y}`;
  if (interaction.kind === 'door') return `door:${interaction.door.position.x},${interaction.door.position.y}`;
  if (interaction.kind === 'chest') return `chest:${interaction.chest.position.x},${interaction.chest.position.y}`;
  return 'exit';
}

interface RunRecord {
  run: Run;
  wrongDoorOrExitAnswers: number;
  typedQuestionsAsked: number;
  floorsSeen: { id: string; number: number; boss: boolean }[];
}

/** Plays until the run ends or reaches the requested floor, checking rules along the way. */
function playRun(strategy: Strategy, seed: number, mode: RunMode = 'sprint', stopAtFloor = Infinity): RunRecord {
  let clock = 0;
  const run = new Run({ mode, rng: seededRng(seed), now: () => (clock += 1000) });
  const correctInARow = new Map<string, number>();
  const attempts = new Map<string, number>();
  let lastQuestionId: string | null = null;
  const record: RunRecord = { run, wrongDoorOrExitAnswers: 0, typedQuestionsAsked: 0, floorsSeen: [] };
  const recordFloor = () => record.floorsSeen.push({
    id: run.floor.id,
    number: run.floorNumber,
    boss: run.floor.isBossFloor,
  });
  recordFloor();

  for (let action = 0; action < MAX_ACTIONS && run.status === 'playing' && run.floorNumber < stopAtFloor; action++) {
    const pending = run.pending;
    if (!pending) {
      const result = run.move(nextDirection(run.floor));
      if (result.type === 'exitLocked') assert.ok(result.mainEnemiesLeft > 0);
      if (result.type === 'exit') assert.equal(countMainEnemiesLeft(run.floor), 0, 'exit opens only when clear');
      continue;
    }

    // Turn-based: no movement while a question is open.
    assert.throws(() => run.move('up'));

    const key = targetKey(pending);
    const attempt = (attempts.get(key) ?? 0) + 1;
    attempts.set(key, attempt);

    const asked = run.session.next();
    const id = asked.question.id;
    assert.notEqual(id, lastQuestionId, 'the question just asked is never repeated');
    lastQuestionId = id;
    const expectedFormat = (correctInARow.get(id) ?? 0) >= CORRECT_TO_ADVANCE ? 'typed' : 'mc';
    assert.equal(asked.format, expectedFormat, `format for ${id}`);
    if (asked.format === 'typed') record.typedQuestionsAsked += 1;

    const answerCorrectly = strategy(pending, attempt);
    run.session.submit(answerCorrectly ? asked.question.answers[0] : WRONG_ANSWER);
    const final = run.session.confirm();
    assert.equal(final.correct, answerCorrectly);
    correctInARow.set(id, final.correct ? (correctInARow.get(id) ?? 0) + 1 : 0);

    const hpBefore = run.player.hp;
    const floorsClearedBefore = run.floorsCleared;
    const outcome = run.answer(final.correct);

    if (outcome.kind !== 'fight') {
      if (!final.correct) {
        record.wrongDoorOrExitAnswers += 1;
        assert.equal(run.player.hp, hpBefore, 'wrong door/exit answers cost no HP');
      }
      assert.equal(run.pending, null, 'doors and exits ask once per bump');
    } else if (!outcome.combat.enemyDefeated && !outcome.combat.playerDefeated) {
      assert.equal(run.pending, pending, 'the fight continues until one side is defeated');
    }

    if (outcome.kind === 'exit' && outcome.correct) {
      assert.equal(run.floorsCleared, floorsClearedBefore + 1);
      // HP carries over. The correct answer's XP may level up first (which heals),
      // then the floor-clear heal applies, capped at max HP.
      const hpAfterLevelUp = hpBefore + outcome.levelsGained * LEVEL_UP_MAX_HP_GAIN;
      assert.equal(outcome.healed, Math.min(FLOOR_CLEAR_HEAL, run.player.maxHp - hpAfterLevelUp));
      assert.equal(run.player.hp, hpAfterLevelUp + outcome.healed);
      attempts.clear();
      if (run.status === 'playing') recordFloor();
    }

    assert.ok(run.player.hp >= 0 && run.player.hp <= run.player.maxHp, `HP in range: ${run.player.hp}`);
  }

  assert.ok(
    run.status !== 'playing' || run.floorNumber === stopAtFloor,
    `${mode} did not end or reach floor ${stopAtFloor} within ${MAX_ACTIONS} actions`,
  );
  return record;
}

test('a player who answers everything right wins the sprint at the boss', () => {
  const { run, typedQuestionsAsked } = playRun(() => true, 1);
  assert.equal(run.status, 'won');
  assert.equal(run.floorsCleared, SPRINT_FLOORS);
  assert.ok(run.floor.isBossFloor, 'the last floor is a boss floor');
  assert.ok(typedQuestionsAsked > 0, 'mastered questions switch to typed');
  assert.equal(run.summary.won, true);
  assert.equal(run.summary.accuracy, 1);
});

test('a player who loses every fight dies and the summary records the loss', () => {
  const { run } = playRun((interaction) => interaction.kind !== 'fight', 2);
  assert.equal(run.status, 'lost');
  assert.equal(run.player.hp, 0);
  assert.equal(run.summary.won, false);
  assert.equal(run.summary.correctCount, run.correctCount);
  assert.ok(run.summary.questionsAnswered > 0);
});

test('a mixed player finishes and can retry wrong exit answers at no HP cost', () => {
  const answers = seededRng(99);
  // Fights: about 75% right. Doors and exits: wrong on the first bump, right on the retry.
  const strategy: Strategy = (interaction, attempt) =>
    interaction.kind === 'fight' ? answers() < 0.75 : attempt > 1;
  for (const seed of [3, 4, 5]) {
    const { run, wrongDoorOrExitAnswers } = playRun(strategy, seed);
    assert.ok(wrongDoorOrExitAnswers > 0, 'the run included wrong door or exit answers');
    const { summary } = run;
    assert.equal(summary.questionsAnswered, run.session.stats.encounterCount);
    assert.ok(summary.accuracy > 0 && summary.accuracy < 1);
  }
});

test('the sprint visits floors in sequence with the boss floor last', () => {
  const { floorsSeen, run } = playRun(() => true, 6);
  assert.equal(floorsSeen.length, SPRINT_FLOORS);
  assert.equal(run.summary.totalFloors, SPRINT_FLOORS);
  assert.equal(new Set(floorsSeen.map(({ id }) => id)).size, SPRINT_FLOORS);
  assert.deepEqual(floorsSeen.filter(({ boss }) => boss).map(({ number }) => number), [SPRINT_FLOORS]);
});

test('endless mode continues after multiple bosses and has no floor total', () => {
  const lastBoss = 2 * BOSS_FLOOR_INTERVAL;
  const { floorsSeen, run } = playRun(() => true, 7, 'endless', lastBoss + 1);
  assert.equal(run.status, 'playing');
  assert.equal(run.floorNumber, lastBoss + 1);
  assert.equal(run.summary.floorsCleared, lastBoss);
  assert.equal(run.summary.totalFloors, null);
  assert.deepEqual(floorsSeen.filter(({ boss }) => boss).map(({ number }) => number), [BOSS_FLOOR_INTERVAL, lastBoss]);
});

test('running out of HP in endless mode ends the run as a defeat', () => {
  const { run } = playRun((interaction) => interaction.kind !== 'fight', 8, 'endless');
  assert.equal(run.player.hp, 0);
  assert.equal(run.summary.status, 'lost');
  assert.equal(run.pending, null);
});

for (const mode of ['sprint', 'endless'] as const) {
  test(`${mode} can end while a fight question is awaiting confirmation`, () => {
    const run = new Run({ mode, rng: seededRng(9) });
    for (let action = 0; !run.pending && action < MAX_ACTIONS; action++) {
      run.move(nextDirection(run.floor));
    }
    assert.equal(run.pending?.kind, 'fight');
    run.session.next();
    run.session.submit(WRONG_ANSWER);
    run.answer(run.session.confirm().correct);
    assert.equal(run.pending?.kind, 'fight');

    const question = run.session.next();
    run.session.submit(question.question.answers[0]);

    const hp = run.player.hp;
    run.end();
    assert.equal(run.status, 'ended');
    assert.equal(run.summary.status, 'ended');
    assert.equal(run.summary.won, false);
    assert.equal(run.pending, null);
    assert.equal(run.session.current, null);
    assert.equal(run.session.pendingResult, null);
    assert.equal(run.player.hp, hp);
    assert.equal(run.summary.questionsAnswered, 1);
    assert.equal(run.summary.correctCount, 0);
    assert.equal(run.session.stats.encounterCount, 1);
    assert.throws(() => run.move('right'));
    assert.throws(() => run.answer(true));
  });
}
