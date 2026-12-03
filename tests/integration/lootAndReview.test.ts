/** Verifies step 6 through chest interactions, combat and review sessions. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BOSS_POWERUP_REWARD_COUNT,
  CHESTS_PER_FLOOR_MAX,
  CHESTS_PER_FLOOR_MIN,
  DOUBLE_DOWN_ROLLS,
  DOUBLE_DOWN_WRONG_MULTIPLIER,
  ENEMY_DEFINITIONS,
  HEALING_POTION_HEAL,
  OPTIONAL_ENEMY_HEAL,
  POWERUP_DEFINITIONS,
  REVIEW_CORRECT_NEEDED,
  REVIEW_ENEMY_HEAL,
  STREAK_SHIELD_THRESHOLD,
  XP_PER_CORRECT_ANSWER,
} from '../../src/config.ts';
import { ENEMY_LEGEND } from '../../src/data/floors.ts';
import { generateFloor } from '../../src/gameplay/floorGeneration.ts';
import { stepFrom } from '../../src/gameplay/movement.ts';
import { Run } from '../../src/gameplay/run.ts';
import type { QuizSession } from '../../src/learning/quizSession.ts';
import { createSetStats, mostMissedQuestions, recordEncounter } from '../../src/learning/stats.ts';
import { parseFloor, samePosition, tileAt, type Direction, type Floor, type Position } from '../../src/model/floor.ts';
import { Armor, Powerup } from '../../src/model/gameObjects.ts';
import type { Question, QuestionSet } from '../../src/model/question.ts';
import { seededRng } from '../helpers/seededRng.ts';

const directions: Direction[] = ['up', 'right', 'down', 'left'];

/** Creates a straight floor so each step targets a known interaction. */
function floor(id: string, tiles: string) {
  const wall = '#'.repeat(tiles.length + 2);
  return { id, map: [wall, `#${tiles}#`, wall] };
}

/** Confirms a real quiz answer using the same session as the gameplay controller. */
function confirm(session: QuizSession, correct: boolean, pool?: readonly Question[]) {
  const asked = session.next(pool);
  session.submit(correct ? asked.question.answers[0] : 'zzzz-not-an-answer');
  const result = session.confirm();
  assert.equal(result.correct, correct);
  return result;
}

/** Returns walkable positions when side room doors are closed or open. */
function reachable(floor: Floor, openDoors: boolean): Position[] {
  const seen = [floor.entrance];
  for (const position of seen) {
    for (const direction of directions) {
      const next = stepFrom(position, direction);
      if (tileAt(floor, next) !== 'floor' || seen.some((tile) => samePosition(tile, next))) continue;
      if (!openDoors && floor.doors.some((door) => samePosition(door.position, next))) continue;
      seen.push(next);
    }
  }
  return seen;
}

test('generated chests are reachable on optional branches across normal and boss floors', () => {
  for (const boss of [false, true]) {
    for (let seed = 1; seed <= 30; seed++) {
      const layout = parseFloor(generateFloor(1, boss, seededRng(seed)), ENEMY_LEGEND);
      assert.ok(layout.chests.length >= CHESTS_PER_FLOOR_MIN && layout.chests.length <= CHESTS_PER_FLOOR_MAX);
      const main = reachable(layout, false);
      const all = reachable(layout, true);
      assert.ok(main.some((p) => samePosition(p, layout.exit)), 'the exit can be reached with side rooms closed');
      for (const { position } of layout.chests) {
        assert.ok(all.some((p) => samePosition(p, position)), 'the chest can be reached after opening its branch');
        assert.ok(!main.some((p) => samePosition(p, position)), 'the chest is off the main route');
      }
    }
  }
});

test('a chest stays shut after a wrong answer and grants exactly one powerup after a correct answer', () => {
  const run = new Run({ floors: [floor('chest', '@c>')], rng: () => 0.5 });
  const hp = run.player.hp;
  assert.equal(run.move('right').type, 'chest');
  assert.equal(run.pending?.kind, 'chest');
  const missed = run.answer(confirm(run.session, false).correct);
  assert.ok(missed.kind === 'chest');
  assert.equal(missed.reward, null);
  assert.equal(run.player.hp, hp);
  assert.equal(run.player.inventory.length, 0);
  assert.equal(run.pending, null);

  assert.equal(run.move('right').type, 'chest');
  const opened = run.answer(confirm(run.session, true).correct);
  assert.ok(opened.kind === 'chest' && opened.reward);
  assert.ok(Object.values(POWERUP_DEFINITIONS).some((item) => item.id === opened.reward!.id));
  assert.deepEqual(run.player.inventory, [opened.reward]);
  assert.equal(run.move('right').type, 'moved');
  assert.equal(run.move('left').type, 'moved');
  assert.equal(run.move('right').type, 'moved');
  assert.equal(run.player.inventory.length, 1);
});

test('bosses award configured powerups once and optional enemies heal within the HP cap', () => {
  const run = new Run({ floors: [floor('boss', '@oB>')], rng: () => 0.5 });
  run.player.loseHp(OPTIONAL_ENEMY_HEAL / 2);
  const before = run.player.hp;
  assert.equal(run.move('right').type, 'enemy');
  const optional = run.answer(true);
  assert.ok(optional.kind === 'fight');
  assert.equal(optional.healed, run.player.maxHp - before);
  assert.deepEqual(optional.rewards, []);
  assert.equal(run.player.hp, run.player.maxHp);

  assert.equal(run.move('right').type, 'moved');
  assert.equal(run.move('right').type, 'enemy');
  let bossRewards: readonly Powerup[] = [];
  for (let hit = 0; hit < ENEMY_DEFINITIONS.boss.hits && run.pending; hit++) {
    const outcome = run.answer(true);
    assert.ok(outcome.kind === 'fight');
    if (outcome.combat.enemyDefeated) bossRewards = outcome.rewards;
    else assert.deepEqual(outcome.rewards, []);
  }
  assert.equal(run.pending, null);
  assert.equal(bossRewards.length, BOSS_POWERUP_REWARD_COUNT);
  assert.deepEqual(run.player.inventory, bossRewards);
});

test('double-down ignores ineligible questions and rolls every eligible hit independently', () => {
  const draws = [0.5, 0.5, 0, 0.5, 0];
  const run = new Run({ floors: [floor('rolls', '@sM>')], rng: () => draws.shift() ?? 0.5 });
  assert.equal(run.toggleDoubleDown(), null);
  run.player.inventory.push(new Powerup(POWERUP_DEFINITIONS.double_down));
  assert.equal(run.toggleDoubleDown(), true);
  assert.equal(run.toggleDoubleDown(), false);
  assert.equal(run.toggleDoubleDown(), true);
  assert.equal(run.move('right').type, 'enemy');
  const small = run.answer(true);
  assert.ok(small.kind === 'fight');
  assert.equal(small.combat.doubleDown, false);
  assert.equal(run.player.inventory.length, 1);
  assert.equal(run.player.doubleDownArmed, true);

  assert.equal(run.move('right').type, 'moved');
  assert.equal(run.move('right').type, 'enemy');
  const doubled = run.answer(true);
  assert.ok(doubled.kind === 'fight');
  assert.equal(doubled.combat.doubleDown, true);
  assert.equal(doubled.combat.rolls.length, DOUBLE_DOWN_ROLLS);
  assert.deepEqual(doubled.combat.rolls, ['miss', 'double']);
  assert.equal(doubled.combat.damageDealt, 2 * run.player.weapon.damage);
  assert.equal(run.player.inventory.length, 0);
  assert.equal(run.player.doubleDownArmed, false);
  assert.equal(run.player.streak, 2);
  assert.equal(run.player.xp, 2 * XP_PER_CORRECT_ANSWER);
});

test('wrong double-down answers use one item even when the shield or armor saves the player', () => {
  const run = new Run({ floors: [floor('risks', '@M>')], rng: () => 0.5 });
  run.player.inventory.push(...Array.from({ length: 3 }, () => new Powerup(POWERUP_DEFINITIONS.double_down)));
  assert.equal(run.move('right').type, 'enemy');
  run.toggleDoubleDown();
  const damage = run.answer(false);
  assert.ok(damage.kind === 'fight');
  assert.equal(damage.combat.hpLost, ENEMY_DEFINITIONS.medium_b.baseDamage * DOUBLE_DOWN_WRONG_MULTIPLIER);
  assert.equal(run.player.inventory.length, 2);

  run.player.streak = STREAK_SHIELD_THRESHOLD;
  run.toggleDoubleDown();
  const shielded = run.answer(false);
  assert.ok(shielded.kind === 'fight' && shielded.combat.shieldUsed);
  assert.equal(shielded.combat.hpLost, 0);
  assert.equal(run.player.streak, 0);
  assert.equal(run.player.inventory.length, 1);

  run.player.armor = new Armor({ ...run.player.armor, dodgeChance: 1 });
  run.toggleDoubleDown();
  const dodged = run.answer(false);
  assert.ok(dodged.kind === 'fight' && dodged.combat.dodged);
  assert.equal(dodged.combat.hpLost, 0);
  assert.equal(run.player.inventory.length, 0);
});

test('potions are blocked while a question is open and can heal between questions', () => {
  const run = new Run({ floors: [floor('potion', '@M>')], rng: () => 0.5 });
  run.player.inventory.push(new Powerup(POWERUP_DEFINITIONS.healing_potion));
  run.player.loseHp(HEALING_POTION_HEAL / 2);
  assert.equal(run.move('right').type, 'enemy');
  const prompt = run.session.next();
  const hp = run.player.hp;
  assert.equal(run.useHealingPotion(), null);
  assert.equal(run.player.hp, hp);
  run.session.submit(prompt.question.answers[0]);
  assert.equal(run.useHealingPotion(), null, 'the reveal still has an open question');
  run.answer(run.session.confirm().correct);
  assert.equal(run.pending?.kind, 'fight');
  assert.equal(run.useHealingPotion(), HEALING_POTION_HEAL / 2);
  assert.equal(run.player.hp, run.player.maxHp);
  assert.equal(run.player.inventory.length, 0);
});

test('double-down cannot be armed after seeing a question and survives non-combat answers', () => {
  const run = new Run({ floors: [floor('start', '@+c>'), floor('finish', '@M>')], rng: () => 0.5 });
  run.player.inventory.push(new Powerup(POWERUP_DEFINITIONS.double_down));
  assert.equal(run.move('right').type, 'door');
  const asked = run.session.next();
  assert.equal(run.toggleDoubleDown(), null);
  run.session.submit(asked.question.answers[0]);
  assert.equal(run.toggleDoubleDown(), null);
  run.answer(run.session.confirm().correct);
  assert.equal(run.toggleDoubleDown(), true);
  assert.equal(run.move('right').type, 'moved');
  assert.equal(run.move('right').type, 'chest');
  run.answer(confirm(run.session, true).correct);
  assert.equal(run.move('right').type, 'moved');
  assert.equal(run.move('right').type, 'exit');
  run.answer(confirm(run.session, true).correct);
  assert.equal(run.player.doubleDownArmed, true);
  assert.equal(run.player.inventory.length, 2);
});

test('most missed cards sort by miss count and then by wrong-answer share', () => {
  const questions: Question[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, prompt: id, answers: [id] }));
  const set: QuestionSet = { id: 'test', name: 'Test', questions };
  const stats = createSetStats();
  recordEncounter(stats, 'a', false, 0);
  recordEncounter(stats, 'b', false, 0);
  recordEncounter(stats, 'b', false, 0);
  recordEncounter(stats, 'b', true, 0);
  recordEncounter(stats, 'c', false, 0);
  recordEncounter(stats, 'c', false, 0);
  recordEncounter(stats, 'd', true, 0);
  assert.deepEqual(mostMissedQuestions(set, stats).map(({ id }) => id), ['c', 'b', 'a']);
});

test('review enemies only appear once there are misses and use missed cards for their fight', () => {
  const run = new Run({ floors: [floor('first', '@r>'), floor('second', '@r>')], rng: () => 0.5 });
  assert.deepEqual(run.floor.enemies, [], 'no review enemy should be present before a miss');
  assert.equal(run.move('right').type, 'moved');
  assert.equal(run.move('right').type, 'exit');
  const missed = confirm(run.session, false);
  run.answer(missed.correct);
  assert.equal(run.move('right').type, 'exit');
  run.answer(confirm(run.session, true).correct);
  assert.equal(run.move('right').type, 'enemy');
  const reviewPool = run.reviewEnemyQuestions;
  assert.deepEqual(reviewPool?.map(({ id }) => id), [missed.questionId]);
  const reviewQuestion = run.session.next(reviewPool, true);
  assert.equal(reviewQuestion.question.id, missed.questionId);
  run.session.submit(reviewQuestion.question.answers[0]);
  run.player.loseHp(REVIEW_ENEMY_HEAL + OPTIONAL_ENEMY_HEAL);
  const outcome = run.answer(run.session.confirm().correct);
  assert.ok(outcome.kind === 'fight' && outcome.combat.enemyDefeated);
  assert.equal(outcome.healed, REVIEW_ENEMY_HEAL);

  for (const boss of [true, false]) {
    const without = parseFloor(generateFloor(1, boss, seededRng(7)), ENEMY_LEGEND);
    const withReview = parseFloor(generateFloor(1, boss, seededRng(7), true), ENEMY_LEGEND);
    assert.equal(without.enemies.filter(({ role }) => role === 'review').length, 0);
    assert.equal(withReview.enemies.filter(({ role }) => role === 'review').length, 1);
    assert.equal(withReview.enemies.length, without.enemies.length, 'the review enemy replaces an optional enemy');
  }
});

test('defeat review includes only confirmed misses from the run and accepts cumulative correct answers', () => {
  const run = new Run({ floors: [floor('review', '@+M>')], rng: () => 0.5 });
  assert.equal(run.startReview(), null);
  assert.equal(run.move('right').type, 'door');
  const missedDoor = confirm(run.session, false);
  run.answer(missedDoor.correct);
  assert.equal(run.move('right').type, 'door');
  const rightDoor = confirm(run.session, true);
  run.answer(rightDoor.correct);
  assert.equal(run.move('right').type, 'moved');
  assert.equal(run.move('right').type, 'enemy');
  run.player.loseHp(run.player.hp - 1);
  const missedFight = confirm(run.session, false);
  run.answer(missedFight.correct);
  assert.equal(run.status, 'lost');
  const missedIds = new Set([missedDoor.questionId, missedFight.questionId]);
  const priorMiss = run.session.questionSet.questions.find(({ id }) => !missedIds.has(id));
  assert.ok(priorMiss);
  recordEncounter(run.session.stats, priorMiss.id, false, 0);
  const review = run.startReview();
  assert.ok(review);
  assert.equal(review.session.stats, run.session.stats);
  assert.deepEqual(new Set(review.remainingQuestions.map(({ id }) => id)), missedIds);
  assert.equal(review.complete, false);

  const first = confirm(review.session, true, review.remainingQuestions);
  review.answer(first.questionId, first.correct);
  const retryPool = review.remainingQuestions.filter(({ id }) => id === first.questionId);
  assert.ok(retryPool.length > 0, 'one right answer does not complete this card');
  const retry = confirm(review.session, false, retryPool);
  review.answer(retry.questionId, retry.correct);
  for (let n = 1; n < REVIEW_CORRECT_NEEDED; n++) {
    const corrected = confirm(review.session, true, retryPool);
    review.answer(corrected.questionId, corrected.correct);
  }
  assert.ok(!review.remainingQuestions.some(({ id }) => id === first.questionId));
  for (let n = 0; n < missedIds.size * REVIEW_CORRECT_NEEDED && !review.complete; n++) {
    const result = confirm(review.session, true, review.remainingQuestions);
    review.answer(result.questionId, result.correct);
  }
  assert.equal(review.complete, true);
  assert.deepEqual(review.remainingQuestions, []);
  assert.equal(run.status, 'lost');
});

test('a simulated defeat does not create a missed card or offer a review', () => {
  const run = new Run({ debug: true, floors: [floor('defeat', '@M>')], rng: () => 0.5 });
  run.player.loseHp(run.player.hp - 1);
  assert.equal(run.move('right').type, 'enemy');
  assert.equal(run.debugAnswer(false)?.kind, 'fight');
  assert.equal(run.status, 'lost');
  assert.equal(run.startReview(), null);
});
