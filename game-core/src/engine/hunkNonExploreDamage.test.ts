import { describe, expect, it } from 'vitest';
import type { GameState, PlayerState } from '../types';
import { setup, startTurn } from './game';
import { applyAction } from './actions';
import { dealDamageToCharacter } from './mercenaries';
import { MERCENARIES_CARDS } from '../data/mercenaries';
import { MERCENARIES_PILES, MERCENARIES_MANSION } from '../data/cards';

/**
 * CH-045 HUNK L1: "When Hunk would take any Damage, you can lower that Damage by
 * 20. In that case, Gain 1 'Ammo x10'."
 *
 * The EXPLORE path already holds the choice (hunkDamageReduction.test.ts). This
 * suite covers the NON-explore damage helper `dealDamageToCharacter` (traps, area
 * damage, explosives, off-turn hits), which used to fold the -20 in silently and
 * skip the printed Ammo gain. It now holds the Character at pre-damage Health and
 * queues the same `hunkDamageReduction` prompt the explore uses.
 */

let counter = 0;
const nextId = (cardId: string) => `${cardId}#nx${++counter}`;

function mercGame(over: Partial<PlayerState> = {}, mainId = 'ch-045'): GameState {
  const s = setup(
    {
      seed: 5,
      players: [
        { name: 'Hero', controller: 'human', characterCardId: mainId },
        { name: 'Foe', controller: 'human', characterCardId: 'ch-046' },
      ],
    },
    MERCENARIES_CARDS,
    MERCENARIES_PILES,
    MERCENARIES_MANSION,
  );
  const st = startTurn(s);
  return { ...st, seats: st.seats.map((p, i) => (i === 0 ? { ...p, ...over } : p)) };
}

const hunkPrompt = (s: GameState) => s.prompts.find(p => p.payload?.kind === 'hunkDamageReduction' && p.seat === 0);
const gainedToDiscard = (from: GameState, to: GameState): string[] => {
  const before = new Set(from.seats[0]?.discard ?? []);
  return (to.seats[0]?.discard ?? []).filter(id => !before.has(id));
};

describe('CH-045 Hunk L1 — non-explore dealDamageToCharacter is a choice', () => {
  it('holds the damage and offers the -20 instead of applying it silently', () => {
    const s = mercGame({ level: 1, hp: 80 });
    const out = dealDamageToCharacter(s, 0, 30);
    expect(out.seats[0]?.hp).toBe(80); // held at pre-damage Health
    const pr = hunkPrompt(out);
    expect(pr).toBeDefined();
    expect(pr?.payload?.loss).toBe('30');
    expect(pr?.payload?.amount).toBe('20');
  });

  it('accepting applies only the reduced loss and pays 1 Ammo x10', () => {
    const s = mercGame({ level: 1, hp: 80 });
    const held = dealDamageToCharacter(s, 0, 30);
    const pr = hunkPrompt(held)!;
    const out = applyAction(held, { type: 'chooseOption', seat: 0, promptId: pr.id, option: 0 });
    expect(out.seats[0]?.hp).toBe(70); // 80 - (30 - 20)
    const gained = gainedToDiscard(held, out);
    expect(gained).toHaveLength(1);
    expect(out.cardDefs[out.cards[gained[0]!]?.cardId ?? '']?.type).toBe('ammunition');
    expect(hunkPrompt(out)).toBeUndefined();
  });

  it('declining applies the full loss and pays nothing', () => {
    const s = mercGame({ level: 1, hp: 80 });
    const held = dealDamageToCharacter(s, 0, 30);
    const pr = hunkPrompt(held)!;
    const out = applyAction(held, { type: 'chooseOption', seat: 0, promptId: pr.id, option: 1 });
    expect(out.seats[0]?.hp).toBe(50); // 80 - 30
    expect(gainedToDiscard(held, out)).toHaveLength(0);
  });

  it('a declined lethal hit still downs him (the hold did not hide it)', () => {
    const s = mercGame({ level: 1, hp: 30 });
    const held = dealDamageToCharacter(s, 0, 30);
    const pr = hunkPrompt(held)!;
    const out = applyAction(held, { type: 'chooseOption', seat: 0, promptId: pr.id, option: 1 });
    expect(out.seats[0]?.hp).toBe(0);
    expect(out.seats[0]?.downed).toBe(true);
  });

  it('accepting a lethal hit leaves him alive at the reduced total', () => {
    const s = mercGame({ level: 1, hp: 30 });
    const held = dealDamageToCharacter(s, 0, 30);
    const pr = hunkPrompt(held)!;
    const out = applyAction(held, { type: 'chooseOption', seat: 0, promptId: pr.id, option: 0 });
    expect(out.seats[0]?.hp).toBe(20); // 30 - (30 - 20)
    expect(out.seats[0]?.downed).toBeFalsy();
  });

  it('a downed Hunk is not offered the choice (no reducer while downed)', () => {
    const s = mercGame({ level: 1, hp: 0, downed: true });
    const out = dealDamageToCharacter(s, 0, 30);
    expect(hunkPrompt(out)).toBeUndefined();
  });

  it('a non-Hunk Character takes the hit directly (no Hunk prompt)', () => {
    const s = mercGame({ level: 1, hp: 80 }, 'ch-047');
    const out = dealDamageToCharacter(s, 0, 30);
    expect(hunkPrompt(out)).toBeUndefined();
    expect(out.seats[0]?.hp).toBeLessThan(80);
  });
});
