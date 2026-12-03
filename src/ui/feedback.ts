/**
 * Short text feedback for the message line (GAMEPLAY.md > UI and Game Feel).
 * Plain strings so wording stays independent of sound and animation.
 */
import type { Player } from '../gameplay/player.ts';
import type { AnswerOutcome } from '../gameplay/run.ts';

/** HP can be a half value; this keeps 7.5 as "7.5" and 10 as "10". */
export function formatHp(hp: number): string {
  return String(Math.round(hp * 10) / 10);
}

/** One sentence or two about what an answer did. `player` is read after the answer. */
export function describeOutcome(outcome: AnswerOutcome, player: Player, previousHp = Infinity): string {
  const parts: string[] = [];
  if (outcome.kind === 'fight') {
    parts.push(describeFight(outcome, previousHp));
    if (outcome.healed > 0) parts.push(`+${formatHp(outcome.healed)} HP.`);
    if (outcome.rewards.length > 0) parts.push(`Loot: ${outcome.rewards.map(({ name }) => name).join(', ')}.`);
    if (outcome.combat.levelsGained > 0) {
      parts.push(levelUpText(player));
    }
    return parts.join(' ');
  }
  if (outcome.kind === 'door') {
    parts.push(outcome.correct ? 'The door unlocks.' : 'The door stays locked. Try again or walk away.');
  } else if (outcome.kind === 'chest') {
    parts.push(outcome.reward ? `Chest opened. Found ${outcome.reward.name}.` : 'The chest stays locked. Try again or walk away.');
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

function describeFight(outcome: Extract<AnswerOutcome, { kind: 'fight' }>, previousHp: number): string {
  const { combat, target } = outcome;
  const name = target.role === 'review' ? 'Review wisp' : target.enemy.name;
  const prefix = combat.doubleDown ? 'Double-down. ' : '';
  if (combat.correct) {
    const roll = describeWeaponRoll(combat);
    const left = target.enemy.hitsRemaining;
    const after = combat.enemyDefeated ? `${name} defeated!` : `${name}: ${left} ${left === 1 ? 'hit' : 'hits'} left.`;
    return `${prefix}${roll} ${after}`;
  }
  if (combat.shieldUsed) {
    return `${prefix}Wrong, but your streak shield blocked the hit.`;
  }
  if (combat.dodged) {
    return `${prefix}Wrong, but you dodged the hit.`;
  }
  const lost = `${prefix}Wrong. ${name} hits you for ${formatHp(Math.min(previousHp, combat.hpLost))} HP.`;
  return combat.playerDefeated ? `${lost} You were defeated.` : lost;
}

/** Shows each independent roll when double-down is used. */
function describeWeaponRoll(combat: Extract<AnswerOutcome, { kind: 'fight' }>['combat']): string {
  const applied = combat.strikeDamage.reduce((sum, damage) => sum + damage, 0);
  if (combat.doubleDown) return `Weapon rolls: ${combat.rolls.join(', ')}. ${applied} damage.`;
  if (combat.roll === 'miss') return 'Correct, but your weapon missed.';
  if (combat.roll === 'double') return `Double hit! ${applied} damage.`;
  return `Hit! ${applied} damage.`;
}

function levelUpText(player: Player): string {
  return `Level up! Level ${player.level}, max HP ${formatHp(player.maxHp)}.`;
}
