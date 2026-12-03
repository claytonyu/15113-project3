/** Turns resolved combat and health changes into visible map feedback. */
import type { CombatResult } from '../../gameplay/combat.ts';
import { formatHp } from '../feedback.ts';
import type { SoundKey } from './assets.ts';

export interface Popup {
  text: string;
  tone: 'damage' | 'heal' | 'neutral';
}

export interface CombatImpact {
  popup: Popup;
  sound: SoundKey;
  damage: number;
}

/** Formats applied damage or healing, including partial HP and clamped gains. */
export function healthPopup(delta: number): Popup | undefined {
  if (delta === 0) return;
  return { text: `${delta > 0 ? '+' : '−'}${formatHp(Math.abs(delta))}`, tone: delta > 0 ? 'heal' : 'damage' };
}

/** Displays a popup independently of the actor, and removes it when it finishes. */
export function mountPopup(anchor: HTMLElement | undefined, popup: Popup | undefined): void {
  if (!anchor || !popup) return;
  const badge = document.createElement('span');
  badge.className = `health-popup health-popup--${popup.tone}`;
  badge.textContent = popup.text;
  badge.setAttribute('aria-hidden', 'true');
  badge.addEventListener('animationend', () => badge.remove(), { once: true });
  anchor.append(badge);
}

/** One beat per roll or counterattack, including strikes that do not deal damage. */
export function combatImpacts(combat: CombatResult, previousHp: number): CombatImpact[] {
  if (combat.correct) {
    return combat.rolls.map((roll, index) => {
      const damage = combat.strikeDamage[index] ?? 0;
      return {
        popup: healthPopup(-damage) ?? { text: roll === 'miss' ? 'Miss' : '0', tone: 'neutral' },
        sound: roll === 'miss' ? 'miss' : 'hit',
        damage,
      };
    });
  }
  const damage = Math.min(combat.hpLost, previousHp);
  return [{
    popup: healthPopup(-damage) ?? { text: combat.shieldUsed ? 'Blocked' : 'Dodged', tone: 'neutral' },
    sound: damage > 0 ? 'hurt' : 'guard',
    damage,
  }];
}

const REACH = 0.62;
const APPROACH_MS = 95;
const RETURN_MS = 145;

/** Moves to the impact point and back without changing the actor's tile. */
export async function lunge(
  actor: HTMLElement | undefined,
  dx: number,
  dy: number,
  impact: () => void,
): Promise<void> {
  if (!actor?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    impact();
    return;
  }
  const origin = { transform: 'translate(0, 0)' };
  const contact = { transform: `translate(${dx * REACH}px, ${dy * REACH}px)` };
  actor.classList.add('lunging');
  const approach = actor.animate([origin, contact], { duration: APPROACH_MS, easing: 'ease-in', fill: 'forwards' });
  await approach.finished.catch(() => undefined);
  impact();
  const retreat = actor.animate([contact, origin], { duration: RETURN_MS, easing: 'ease-out' });
  approach.cancel();
  await retreat.finished.catch(() => undefined);
  actor.classList.remove('lunging');
}
