/**
 * Short text feedback for the message line (GAMEPLAY.md > UI and Game Feel).
 * Plain strings with no DOM, so the wording is easy to test and to replace
 * with animations later.
 */
import type { Player } from '../gameplay/player.ts';
import type { AnswerOutcome } from '../gameplay/run.ts';

/** HP can be a half value; this keeps 7.5 as "7.5" and 10 as "10". */
export function formatHp(hp: number): string {
  return String(Math.round(hp * 10) / 10);
}

/** One sentence or two about what an answer did. `player` is read after the answer. */
export function describeOutcome(outcome: AnswerOutcome, player: Player): string {
  const parts: string[] = [];
  if (outcome.kind === 'fight') {
    parts.push(describeFight(outcome));
    if (outcome.combat.levelsGained > 0) {
      parts.push(levelUpText(player));
    }
    return parts.join(' ');
  }
  if (outcome.kind === 'door') {
    parts.push(outcome.correct ? 'The door unlocks.' : 'The door stays locked. Try again or walk away.');
  } else if (outcome.correct) {
    parts.push(outcome.healed > 0 ? `Floor cleared! +${formatHp(outcome.healed)} HP.` : 'Floor cleared!');
  } else {
    parts.push('The exit stays shut. Try again or walk away.');
  }
  if (outcome.levelsGained > 0) {
    parts.push(levelUpText(player));
  }
  return parts.join(' ');
}

/** Bumping the exit while main enemies stand asks no question; this says why. */
export function exitLockedText(mainEnemiesLeft: number): string {
  const enemies = mainEnemiesLeft === 1 ? '1 enemy' : `${mainEnemiesLeft} enemies`;
  return `The exit is locked. Defeat ${enemies} first.`;
}

function describeFight(outcome: Extract<AnswerOutcome, { kind: 'fight' }>): string {
  const { combat, target } = outcome;
  const name = target.enemy.name;
  if (combat.correct) {
    const roll =
      combat.roll === 'miss'
        ? 'Correct, but your weapon missed.'
        : combat.roll === 'double'
          ? `Double hit! ${combat.damageDealt} damage.`
          : `Hit! ${combat.damageDealt} damage.`;
    const left = target.enemy.hitsRemaining;
    const after = combat.enemyDefeated ? `${name} defeated!` : `${name}: ${left} ${left === 1 ? 'hit' : 'hits'} left.`;
    return `${roll} ${after}`;
  }
  if (combat.shieldUsed) {
    return 'Wrong, but your streak shield blocked the hit.';
  }
  if (combat.dodged) {
    return 'Wrong, but you dodged the hit.';
  }
  const lost = `Wrong. ${name} hits you for ${formatHp(combat.hpLost)} HP.`;
  return combat.playerDefeated ? `${lost} You were defeated.` : lost;
}

function levelUpText(player: Player): string {
  return `Level up! Level ${player.level}, max HP ${formatHp(player.maxHp)}.`;
}
