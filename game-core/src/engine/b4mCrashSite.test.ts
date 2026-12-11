import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { applyAction } from './actions';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import type { GameState, PlayerState } from '../types';

/**
 * LO-004 Lanshiang - Crash Site:
 *
 * "Once per turn, when a Character Explores, 1 other Player can discard a card
 * in their Hand and remove an Explosive in the Resource Area from the Game. In
 * that case, the Exploring Character takes 10 Damage and deals an additional
 * 10 Damage during this turn."
 */

function makeGame(id: ScenarioId = 'b4mJake2'): GameState {
  const def = b4mScenario(id);
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    {
      seed: 1,
      players: Array.from({ length: 2 }, (_, i) => ({
        name: `P${i + 1}`,
        controller: 'bot' as const,
        characterCardId: ['b4m-ch-001', 'b4m-ch-013'][i],
      })),
    },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    undefined,
    def,
  );
}

let seq = 0;

function withLocation(state: GameState, cardId: string): GameState {
  return {
    ...state,
    b4mActiveLocation: { instanceId: `${cardId}#active`, cardId, counters: {} },
  };
}

/** Give a seat a hand card to discard. */
function withHandCard(state: GameState, seat: number, cardId = 'b4m-we-001'): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#hand${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'hand', index: 0, seat } } },
      seats: state.seats.map(s => (s.seat === seat ? { ...s, hand: [...s.hand, id] } : s)),
    },
  };
}

function withTopEvent(state: GameState): GameState {
  seq += 1;
  const id = `b4m-ma-098#flow${seq}`;
  return {
    ...state,
    cards: {
      ...state.cards,
      [id]: { instanceId: id, cardId: 'b4m-ma-098', location: { zone: 'mansionDeck', index: 0 } },
    },
    mansionDeck: [id, ...state.mansionDeck],
  };
}

function explosiveInPlay(state: GameState): { pileId: string; instanceId: string } | undefined {
  for (const pile of Object.values(state.marketPiles)) {
    for (const id of pile.cards) {
      const def = state.cardDefs[state.cards[id]?.cardId ?? ''];
      if (def?.weaponType === 'explosive') return { pileId: pile.pileId, instanceId: id };
    }
  }
  return undefined;
}

describe('Back For More — LO-004 Crash Site reaction', () => {
  test('offers another Player the reaction before the reveal', () => {
    let s = withLocation(withTopEvent(makeGame()), 'b4m-lo-004');
    const hand = withHandCard(s, 1);
    s = hand.state;
    expect(explosiveInPlay(s)).toBeDefined();

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(out.b4mExplosiveAsk).toBeDefined();
    const prompt = out.prompts.find(p => p.payload?.kind === 'b4mExplosive');
    expect(prompt).toBeDefined();
    expect(prompt!.seat).toBe(1);
    expect(prompt!.options).toContain(hand.id);
    expect(prompt!.options).toContain('Decline');
  });

  test('accepting discards the card, removes the Explosive, damages the explorer and adds +10 Damage', () => {
    let s = withLocation(withTopEvent(makeGame()), 'b4m-lo-004');
    const hand = withHandCard(s, 1);
    s = hand.state;
    const explosive = explosiveInPlay(s)!;
    const hpBefore = (s.seats[0] as PlayerState).hp;

    const parked = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const prompt = parked.prompts.find(p => p.payload?.kind === 'b4mExplosive')!;
    const out = applyAction(parked, {
      type: 'chooseOption',
      seat: 1,
      promptId: prompt.id,
      option: prompt.options.indexOf(hand.id),
    });

    // The cost was paid.
    expect(out.cards[hand.id]!.location.zone).toBe('discard');
    expect((out.seats[1] as PlayerState).hand).not.toContain(hand.id);
    expect((out.seats[1] as PlayerState).discard).toContain(hand.id);
    // Trash ruling: the Explosive returns to the top of its home pile.
    expect(out.removed).not.toContain(explosive.instanceId);
    expect(out.supply ?? []).not.toContain(explosive.instanceId);
    expect(out.marketPiles[explosive.pileId]!.cards).toContain(explosive.instanceId);

    // The explorer took 10 and deals +10 this turn.
    expect((out.seats[0] as PlayerState).hp).toBe(hpBefore - 10);
    expect((out.seats[0] as PlayerState).weaponDamageBonusThisTurn).toBe(10);

    // The window is closed and marked used for this turn.
    expect(out.b4mExplosiveAsk).toBeUndefined();
    expect(out.b4mExplosiveUsedTurn).toBe(out.turnNumber);
    expect(out.prompts.some(p => p.payload?.kind === 'b4mExplosive')).toBe(false);
  });

  test('declining every seat resolves the Explore unchanged', () => {
    let s = withLocation(withTopEvent(makeGame()), 'b4m-lo-004');
    const hand = withHandCard(s, 1);
    s = hand.state;
    const hpBefore = (s.seats[0] as PlayerState).hp;

    const parked = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const prompt = parked.prompts.find(p => p.payload?.kind === 'b4mExplosive')!;
    const out = applyAction(parked, {
      type: 'chooseOption',
      seat: 1,
      promptId: prompt.id,
      option: prompt.options.indexOf('Decline'),
    });

    expect(out.b4mExplosiveAsk).toBeUndefined();
    expect(out.removed).not.toContain(explosiveInPlay(s)!.instanceId);
    expect((out.seats[1] as PlayerState).hand).toContain(hand.id);
    expect((out.seats[0] as PlayerState).hp).toBe(hpBefore);
    expect((out.seats[0] as PlayerState).weaponDamageBonusThisTurn ?? 0).toBe(0);
  });

  test('the reaction is once per turn', () => {
    let s = withLocation(withTopEvent(makeGame()), 'b4m-lo-004');
    const hand = withHandCard(s, 1);
    s = hand.state;
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, exploresLeft: 3 } : x)) };

    const parked = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const prompt = parked.prompts.find(p => p.payload?.kind === 'b4mExplosive')!;
    const afterFirst = applyAction(parked, {
      type: 'chooseOption',
      seat: 1,
      promptId: prompt.id,
      option: prompt.options.indexOf(hand.id),
    });
    expect(afterFirst.b4mExplosiveUsedTurn).toBe(afterFirst.turnNumber);

    // The same turn: no second offer.
    let resolved = afterFirst;
    const pending = resolved.prompts.find(p => p.payload?.kind === 'takeOrBottom');
    if (pending !== undefined) {
      resolved = applyAction(resolved, {
        type: 'chooseOption',
        seat: pending.seat,
        promptId: pending.id,
        option: 0,
      });
    }
    const second = applyAction(resolved, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(second.prompts.some(p => p.payload?.kind === 'b4mExplosive')).toBe(false);
  });

  test('does nothing when the Resource Area has no Explosive', () => {
    let s = withLocation(withTopEvent(makeGame()), 'b4m-lo-004');
    const hand = withHandCard(s, 1);
    s = hand.state;
    // Strip every Explosive Weapon from the market.
    s = {
      ...s,
      marketPiles: Object.fromEntries(Object.entries(s.marketPiles).map(([pileId, pile]) => [
        pileId,
        { ...pile, cards: pile.cards.filter(id => s.cardDefs[s.cards[id]?.cardId ?? '']?.weaponType !== 'explosive') },
      ])),
    };
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(out.prompts.some(p => p.payload?.kind === 'b4mExplosive')).toBe(false);
    expect(out.b4mExplosiveAsk).toBeUndefined();
  });

  test('only Locations other than LO-004 offer the reaction', () => {
    const s = withTopEvent(makeGame());
    const hand = withHandCard(s, 1);
    const out = applyAction(hand.state, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(out.prompts.some(p => p.payload?.kind === 'b4mExplosive')).toBe(false);
  });
});