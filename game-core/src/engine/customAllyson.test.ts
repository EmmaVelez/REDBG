import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { CUSTOM_CARDS } from '../data/custom';
import { PREMIER_CARDS, FIRST_TIMER_PILES, STANDARD_MANSION_DECK } from '../data/cards';
import { setup } from './game';
import { startTurn } from './game';
import { applyAction } from './actions';
import { exploreDamage } from './explore';
import type { CardDef, CardInstance, GameState } from '../types';

/**
 * cch-001 Allyson (fan CHARACTER, prints CH-006, 75 Health).
 *
 * L1 (1 Decoration):
 *   "At the end of her turn, after drawing her hand back to 5, Allyson draws
 *    +2 more cards, then takes 5 Damage per card in her Discard Pile."
 * L2 (5 Decorations):
 *   "Allyson deals additional damage during her explores equal to the
 *    difference between her starting health and current health."
 */

let counter = 0;

function base(): GameState {
  counter += 1;
  return setup(
    {
      seed: 500 + counter,
      players: [
        { name: 'Allyson', controller: 'human', characterCardId: 'cch-001' },
        { name: 'Foe', controller: 'human', characterCardId: 'ch-004' },
      ],
    },
    [...PREMIER_CARDS, ...CUSTOM_CARDS],
    FIRST_TIMER_PILES,
    STANDARD_MANSION_DECK,
  );
}

function addInstance(
  s: GameState,
  cardId: string,
  zone: 'hand' | 'discard' | 'mansionDeck',
): { state: GameState; id: string } {
  const def = [...PREMIER_CARDS, ...CUSTOM_CARDS].find(c => c.id === cardId);
  if (def === undefined) throw new Error(`unknown card ${cardId}`);
  counter += 1;
  const id = `${cardId}#a${counter}`;
  const cards: Record<string, CardInstance> = {
    ...s.cards,
    [id]: { instanceId: id, cardId, location: { zone, index: 0, seat: 0 } },
  };
  const cardDefs: Record<string, CardDef> = { ...s.cardDefs, [cardId]: def };
  return {
    state: {
      ...s,
      cards,
      cardDefs,
      ...(zone === 'mansionDeck' ? { mansionDeck: [id, ...s.mansionDeck] } : {}),
    },
    id,
  };
}

function seat0(s: GameState, patch: Partial<GameState['seats'][number]>): GameState {
  return {
    ...s,
    phase: 'main',
    activeSeat: 0,
    seats: s.seats.map((p, i) => (i === 0 ? { ...p, ...patch } : p)),
  };
}

describe('cch-001 Allyson data', () => {
  it('matches the print: 75 Health, gates 1 / 5, L1 draw + self-damage, L2 missing-HP damage', () => {
    const def = CUSTOM_CARDS.find(c => c.id === 'cch-001');
    expect(def).toBeDefined();
    expect(def!.name).toBe('Allyson');
    expect(def!.type).toBe('character');
    expect(def!.maxHp).toBe(75);
    expect(def!.level1At).toBe(1);
    expect(def!.level2At).toBe(5);
    expect(def!.abilities?.map(a => a.kind)).toEqual([
      'endOfTurnDrawCards',
      'endOfTurnDamagePerDiscardCard',
      'exploreDamagePerMissingStartingHp',
    ]);
    expect(existsSync('src/data/CARD-ART/CCH-001.webp')).toBe(true);
  });

  it('does not collide with another definition id', () => {
    const ids = CUSTOM_CARDS.map(c => c.id);
    expect(ids.filter(id => id === 'cch-001')).toHaveLength(1);
  });
});

describe('cch-001 L1 end-of-turn draw', () => {
  it('draws +2 more cards at the end of her turn at L1, after the refill to 5', () => {
    // Same base state branched to L1 / L0 so only the bonus draw differs.
    const s0 = base();
    const atL1 = seat0(s0, { level: 1, decorations: 1 });
    const atL0 = seat0(s0, { level: 0, decorations: 0 });

    const nextL1 = applyAction(atL1, { type: 'endTurn', seat: 0 });
    const nextL0 = applyAction(atL0, { type: 'endTurn', seat: 0 });

    expect(nextL1.seats[0]!.hand.length).toBe(nextL0.seats[0]!.hand.length + 2);
  });

  it('draws nothing extra at the start of her turn', () => {
    const s = seat0(base(), { level: 1, decorations: 1 });
    const handBefore = s.seats[0]!.hand.length;

    const next = startTurn(s);

    expect(next.seats[0]!.hand.length).toBe(handBefore);
  });
});

describe('cch-001 L1 end-of-turn self-damage', () => {
  it('takes 5 Damage per card already in the Discard Pile', () => {
    let s = seat0(base(), { level: 1, decorations: 1, hp: 75 });
    const a = addInstance(s, 'we-004', 'discard');
    s = a.state;
    const b = addInstance(s, 'we-004', 'discard');
    s = b.state;
    s = seat0(s, { discard: [a.id, b.id] });

    const next = applyAction(s, { type: 'endTurn', seat: 0 });

    // 2 cards x 5 = 10 Damage; hand/Play Area are not counted.
    expect(next.seats[0]!.hp).toBe(65);
  });

  it('does not count the hand or Play Area about to be discarded', () => {
    const s = seat0(base(), { level: 1, decorations: 1, hp: 75 });
    expect(s.seats[0]!.discard).toHaveLength(0);
    expect(s.seats[0]!.hand.length).toBeGreaterThan(0);

    const next = applyAction(s, { type: 'endTurn', seat: 0 });

    expect(next.seats[0]!.hp).toBe(75);
  });

  it('is inactive before L1', () => {
    let s = seat0(base(), { level: 0, decorations: 0, hp: 75 });
    const a = addInstance(s, 'we-004', 'discard');
    s = a.state;
    s = seat0(s, { discard: [a.id] });

    const next = applyAction(s, { type: 'endTurn', seat: 0 });

    expect(next.seats[0]!.hp).toBe(75);
  });
});

describe('cch-001 L2 missing-Health explore damage', () => {
  it('adds the gap between printed starting Health (75) and current Health', () => {
    const s = seat0(base(), { level: 2, decorations: 5, hp: 45 });
    const knife = addInstance(s, 'we-004', 'hand');

    // Combat Knife is 5 base Damage; 75 - 45 = +30.
    expect(exploreDamage(knife.state, 0, [knife.id], 'main')).toBe(35);
  });

  it('adds nothing at full Health, before L2, or above starting Health', () => {
    const full = seat0(base(), { level: 2, decorations: 5, hp: 75 });
    const knife = addInstance(full, 'we-004', 'hand');
    expect(exploreDamage(knife.state, 0, [knife.id], 'main')).toBe(5);

    const lowLevel = seat0(base(), { level: 1, decorations: 1, hp: 45 });
    const knife2 = addInstance(lowLevel, 'we-004', 'hand');
    expect(exploreDamage(knife2.state, 0, [knife2.id], 'main')).toBe(5);

    const above = seat0(base(), { level: 2, decorations: 5, hp: 80 });
    const knife3 = addInstance(above, 'we-004', 'hand');
    expect(exploreDamage(knife3.state, 0, [knife3.id], 'main')).toBe(5);
  });

  it('uses the printed 75 even after a max-HP loss', () => {
    const s = seat0(base(), { level: 2, decorations: 5, hp: 55, maxHp: 55 });
    const knife = addInstance(s, 'we-004', 'hand');

    // Current maxHp is 55, but the printed starting Health is still 75.
    expect(exploreDamage(knife.state, 0, [knife.id], 'main')).toBe(25);
  });

  it('applies through the Partner when Allyson is the Partner and leads', () => {
    counter += 1;
    let s = setup(
      {
        seed: 900 + counter,
        players: [
          { name: 'Main', controller: 'human', characterCardId: 'ch-004' },
          { name: 'Foe', controller: 'human', characterCardId: 'ch-005' },
        ],
      },
      [...PREMIER_CARDS, ...CUSTOM_CARDS],
      FIRST_TIMER_PILES,
      STANDARD_MANSION_DECK,
    );
    const partner = addInstance(s, 'cch-001', 'hand');
    s = partner.state;
    s = seat0(s, {
      decorations: 5,
      partnerInstanceId: partner.id,
      partnerHp: 45,
      partnerMaxHp: 75,
    });

    expect(exploreDamage(s, 0, [], 'partner')).toBe(30);
  });

  it('turns a non-defeat into a defeat: 5 Damage vs 40 HP Licker', () => {
    // At full Health the 5-Damage Knife cannot defeat the 40-HP Licker.
    let full = seat0(base(), { level: 2, decorations: 5, hp: 75 });
    const knifeA = addInstance(full, 'we-004', 'hand');
    full = knifeA.state;
    const lickerA = addInstance(full, 'ma-006', 'mansionDeck');
    full = lickerA.state;
    full = seat0(full, { hand: [knifeA.id], exploresLeft: 1, turnAmmo: 0, hp: 75 });
    const notDefeated = applyAction(full, { type: 'explore', seat: 0, weapons: [knifeA.id], exploreCount: 1, leader: 'main' });
    expect(notDefeated.seats[0]!.decorations).toBe(5);
    expect(notDefeated.seats[0]!.hp).toBe(45); // Licker hit back for 30.

    // Missing 45 Health gives +45 Damage: 5 + 45 = 50, enough to defeat it.
    let hurt = seat0(base(), { level: 2, decorations: 5, hp: 30 });
    const knifeB = addInstance(hurt, 'we-004', 'hand');
    hurt = knifeB.state;
    const lickerB = addInstance(hurt, 'ma-006', 'mansionDeck');
    hurt = lickerB.state;
    hurt = seat0(hurt, { hand: [knifeB.id], exploresLeft: 1, turnAmmo: 0, hp: 30 });
    const defeated = applyAction(hurt, { type: 'explore', seat: 0, weapons: [knifeB.id], exploreCount: 1, leader: 'main' });
    expect(defeated.seats[0]!.decorations).toBe(8);
    expect(defeated.seats[0]!.hp).toBe(30); // No counter-hit.
  });
});
