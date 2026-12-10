import type { CardDef, GameState } from '../types';
import { dealDamageToCharacter } from './mercenaries';
import { consumeNegateDamage } from './skill';

/**
 * Back For More Infected "when Revealed" effects that touch the board.
 *
 * The expansion's Infected are mostly stat blocks; this module covers the
 * subset with a structured on-Reveal effect (area damage). Damage to the
 * EXPLORING seat is returned as `selfDamage` instead of being written to
 * `state.seats`, because both explore reducers rebuild that seat from a
 * pre-reveal snapshot and would otherwise erase the change.
 */
export interface B4mRevealResult {
  readonly state: GameState;
  /** Damage still owed to the exploring seat (0 when none). */
  readonly selfDamage: number;
}

export function applyB4mRevealEffects(
  state: GameState,
  seat: number,
  revealedDef: CardDef | undefined,
): B4mRevealResult {
  if (revealedDef === undefined) return { state, selfDamage: 0 };
  let next = state;
  let selfDamage = 0;
  for (const effect of revealedDef.infectedEffects ?? []) {
    if (effect.kind === 'onRevealDamageToAllCharacters') {
      for (const s of [...next.seats]) {
        if (s.dead) continue;
        if (s.seat === seat) {
          selfDamage += effect.amount;
          continue;
        }
        const neg = consumeNegateDamage(next, s.seat);
        next = neg.state;
        if (neg.negated) continue;
        next = dealDamageToCharacter(next, s.seat, effect.amount);
      }
    } else if (effect.kind === 'onRevealDamageMostDecorations') {
      // MA-047: the Character with the most Decorations. Ties go to the
      // earliest living seat (single printed target, no extra prompt).
      let target: { seat: number; decorations: number } | undefined;
      for (const s of next.seats) {
        if (s.dead) continue;
        if (target === undefined || s.decorations > target.decorations) {
          target = { seat: s.seat, decorations: s.decorations };
        }
      }
      if (target !== undefined) {
        if (target.seat === seat) {
          selfDamage += effect.amount;
        } else {
          const neg = consumeNegateDamage(next, target.seat);
          next = neg.state;
          if (!neg.negated) next = dealDamageToCharacter(next, target.seat, effect.amount);
        }
      }
    }
  }
  return { state: next, selfDamage };
}