import type { CardDef, GameState } from '../types';
import { dealDamageToCharacter } from './mercenaries';
import { consumeNegateDamage } from './skill';
import { isTurnEligible } from './turn';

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

/** The first seat of the Round (MA-006 can shuffle the order; default is
 *  ascending seat). */
function firstLivingSeat(state: GameState): number | undefined {
  const alive = state.seats.filter(isTurnEligible).map(s => s.seat);
  const aliveSet = new Set(alive);
  const ordered = state.b4mRound?.order?.find(s => aliveSet.has(s));
  if (ordered !== undefined) return ordered;
  return alive.length === 0 ? undefined : Math.min(...alive);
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
    if (effect.kind === 'onRevealDamageToAllCharacters'
      || effect.kind === 'onRevealDamageToAllCharactersFirstPlayer') {
      // MA-041 Rasklapanje (Legs): 20 instead of 10 when the Exploring
      // Character's Player is the first living seat this Round.
      const amount = effect.kind === 'onRevealDamageToAllCharactersFirstPlayer'
        ? (seat === firstLivingSeat(next) ? effect.first : effect.base)
        : effect.amount;
      for (const s of [...next.seats]) {
        if (s.dead) continue;
        if (s.seat === seat) {
          selfDamage += amount;
          continue;
        }
        const neg = consumeNegateDamage(next, s.seat);
        next = neg.state;
        if (neg.negated) continue;
        next = dealDamageToCharacter(next, s.seat, amount);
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
    } else if (effect.kind === 'onRevealRandomTurnOrderNextRound') {
      // MA-006: armed here, consumed when the next Round wraps in `b4mTurnStart`.
      next = { ...next, b4mRandomTurnNextRound: true };
    }
  }
  return { state: next, selfDamage };
}