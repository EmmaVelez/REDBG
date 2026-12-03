import { describe, expect, it } from 'vitest';
import type { GameState, PlayerState } from '../types';
import { setup } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { exploreDamage } from './explore';
import { CUSTOM_CARDS } from '../data/custom';
import { PREMIER_CARDS, FIRST_TIMER_PILES, STANDARD_MANSION_DECK, cardsForScenario } from '../data/cards';

/**
 * B4MC-CH-019 Jake Muller (fan print, IP 2025 "not for sale").
 * Single level, gate 3, 80 Health.
 *   L1: During your turn, you can Gain a "Knife" Weapon. In that case,
 *       your Weapons get +5 Damage this turn.
 * The printed code collides with Premier Claire (ch-003), hence B4M-CH.
 */

const JAKE = CUSTOM_CARDS.find(c => c.id === 'b4mc-ch-019');

function gameFor(over: Partial<PlayerState> = {}): GameState {
  const s = setup(
    {
      seed: 23,
      players: [
        { name: 'Hero', controller: 'human', characterCardId: 'b4mc-ch-019' },
        { name: 'Foe', controller: 'human', characterCardId: 'ch-002' },
      ],
    },
    [...PREMIER_CARDS, ...CUSTOM_CARDS],
    FIRST_TIMER_PILES,
    STANDARD_MANSION_DECK,
  );
  return { ...s, seats: s.seats.map((p, i) => (i === 0 ? { ...p, ...over } : p)) };
}

let counter = 0;
function addToHand(s: GameState, seat: number, cardId: string): { state: GameState; id: string } {
  const id = `${cardId}#t${++counter}`;
  const cards = { ...s.cards, [id]: { instanceId: id, cardId, location: { zone: 'hand' as const, index: 0, seat } } };
  const seats = s.seats.map((p, i) => (i === seat ? { ...p, hand: [...p.hand, id] } : p));
  return { state: { ...s, cards, seats }, id };
}

function findPrompt(s: GameState, kind: string) {
  return s.prompts.find(p => p.payload?.kind === kind);
}

/** Top card of the first market pile holding a Knife weapon. */
function knifeTop(s: GameState): { pileId: string; top: string } {
  const entry = Object.entries(s.marketPiles).find(([, pile]) => {
    const top = pile.cards[0];
    return top !== undefined && (s.cardDefs[s.cards[top]?.cardId ?? '']?.weaponTags ?? []).includes('knife');
  });
  if (entry === undefined) throw new Error('no knife pile top in fixture');
  const [pileId, pile] = entry;
  return { pileId, top: pile.cards[0]! };
}

describe('B4MC-CH-019 Jake Muller data', () => {
  it('matches the printed card', () => {
    expect(JAKE).toEqual(expect.objectContaining({
      id: 'b4mc-ch-019',
      name: 'Jake Muller',
      type: 'character',
      set: 'custom',
      copies: 1,
      maxHp: 80,
      level1At: 3,
    }));
    expect(JAKE?.level2At).toBeUndefined();
    expect(JAKE?.levels).toEqual([
      { level: 1, text: 'During your turn, you can Gain a "Knife" Weapon. In that case, your Weapons get +5 Damage this turn.' },
    ]);
    expect(JAKE?.abilities).toEqual([
      { kind: 'gainMarketWeaponWithTagDuringTurn', tag: 'knife', damageBonus: 5, level: 1 },
    ]);
  });

  it('setup deals him with 80 Health', () => {
    const s = gameFor();
    expect(s.seats[0]?.maxHp).toBe(80);
    expect(s.seats[0]?.hp).toBe(80);
  });

  it('joins the deal pool only when the room selected the custom cards', () => {
    expect(cardsForScenario('firstTimer').some(c => c.id === 'b4mc-ch-019')).toBe(false);
    const on = cardsForScenario('firstTimer', { customCards: ['b4mc-ch-019'] });
    expect(on.some(c => c.id === 'b4mc-ch-019')).toBe(true);
  });
});

describe('B4MC-CH-019 L1 — Gain a "Knife" Weapon, then +5 Weapon Damage', () => {
  it('raises a market-top knife prompt and moves the chosen knife to Discard', () => {
    const base = gameFor({ level: 1, decorations: 3 });
    const { pileId, top } = knifeTop(base);
    const armed = applyAction(base, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    const prompt = findPrompt(armed, 'gainMarketWeaponWithTag');
    expect(prompt).toBeDefined();
    expect(prompt?.options).toContain(top);
    const idx = prompt!.options.indexOf(top);
    const after = applyAction(armed, { type: 'chooseOption', seat: 0, promptId: prompt!.id, option: idx });
    expect(after.seats[0]?.discard).toContain(top);
    expect(after.marketPiles[pileId]?.cards).not.toContain(top);
    expect(after.marketPiles[pileId]?.cards.length).toBe(base.marketPiles[pileId]!.cards.length - 1);
  });

  it('gives your Weapons +5 Damage this turn after gaining', () => {
    const base = gameFor({ level: 1, decorations: 3 });
    const added = addToHand(base, 0, 'we-004'); // Combat Knife: 5 damage
    const withKnife = added.state;
    const knife = added.id;
    expect(exploreDamage(withKnife, 0, [knife], 'main', undefined, 1)).toBe(5);
    const armed = applyAction(withKnife, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    const prompt = findPrompt(armed, 'gainMarketWeaponWithTag')!;
    const after = applyAction(armed, { type: 'chooseOption', seat: 0, promptId: prompt.id, option: 0 });
    expect(after.seats[0]?.weaponDamageBonusThisTurn).toBe(5);
    expect(exploreDamage(after, 0, [knife], 'main', undefined, 1)).toBe(10);
  });

  it('Decline takes nothing and grants no Damage bonus', () => {
    const base = gameFor({ level: 1, decorations: 3 });
    const armed = applyAction(base, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    const prompt = findPrompt(armed, 'gainMarketWeaponWithTag')!;
    const decline = prompt.options.indexOf('Decline');
    const after = applyAction(armed, { type: 'chooseOption', seat: 0, promptId: prompt.id, option: decline });
    expect(after.seats[0]?.discard).toEqual(base.seats[0]?.discard);
    expect(after.seats[0]?.weaponDamageBonusThisTurn).toBe(0);
  });

  it('is once per turn', () => {
    const base = gameFor({ level: 1, decorations: 3 });
    const armed = applyAction(base, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    const prompt = findPrompt(armed, 'gainMarketWeaponWithTag')!;
    const after = applyAction(armed, { type: 'chooseOption', seat: 0, promptId: prompt.id, option: 0 });
    const second = validateAction(after, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    expect(second.ok).toBe(false);
  });

  it('is rejected when no market pile top is a Knife weapon', () => {
    const base = gameFor({ level: 1, decorations: 3 });
    const marketPiles = { ...base.marketPiles };
    for (const [pileId, pile] of Object.entries(marketPiles)) {
      const top = pile.cards[0];
      if (top !== undefined && (base.cardDefs[base.cards[top]?.cardId ?? '']?.weaponTags ?? []).includes('knife')) {
        marketPiles[pileId] = { pileId, cards: [] };
      }
    }
    const cleared = { ...base, marketPiles };
    const res = validateAction(cleared, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    expect(res.ok).toBe(false);
  });

  it('is locked below the L1 gate (3 Decorations)', () => {
    const base = gameFor({ level: 0, decorations: 2 });
    const res = validateAction(base, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    expect(res.ok).toBe(false);
  });
});