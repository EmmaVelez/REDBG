import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { CUSTOM_CARDS } from '../data/custom';
import { PREMIER_CARDS, ALL_CARDS, FIRST_TIMER_PILES, STANDARD_MANSION_DECK } from '../data/cards';
import { setup, startTurn } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { ashleyImmuneToInfected } from './abilities';
import { weaponUsesThisTurn, remainingWeaponUses } from './weaponReuse';
import { levelForDecorations } from './characters';
import type { CardDef, CardInstance, GameState, Prompt } from '../types';

/**
 * cu-004 Ashley Graham (print CU-001, taken by Ricardo Irving cu-001).
 * L1 (0 Decorations): if Ashley explores, reveal one Mansion card; if it is
 * an Infected, she may receive 10 damage and put it at the bottom of the
 * Mansion, then reveal the next card. L2 (6): when she sends an Infected to
 * the bottom, she is immune to that Infected's effects — user ruling: only
 * until the end of this turn. L1 offers on every Explore; in a
 * multi-explore only the first revealed card is offered.
 */

let counter = 0;

function base(): GameState {
  counter += 1;
  return startTurn(
    setup({
      seed: 200 + counter,
      players: [
        { name: 'P0', controller: 'human', characterCardId: 'cu-004' },
        { name: 'P1', controller: 'human', characterCardId: 'ch-004' },
      ],
    }, [...PREMIER_CARDS, ...CUSTOM_CARDS], FIRST_TIMER_PILES, STANDARD_MANSION_DECK),
  );
}

/** Seat 0's main-phase turn as Ashley at the given level, with the hand. */
function turn(hand: string[], level: 1 | 2 = 1, exploresLeft: number | undefined = undefined): GameState {
  const s0 = base();
  const ids = hand.map(c => `${c}#h${counter}`);
  const extra: Record<string, CardInstance> = {};
  for (const id of ids) {
    if (s0.cards[id] === undefined) {
      extra[id] = { instanceId: id, cardId: id.split('#')[0]!, location: { zone: 'hand', index: 0, seat: 0 } };
    }
  }
  const started = startTurn({
    ...s0,
    phase: 'main',
    activeSeat: 0,
    cards: { ...s0.cards, ...extra },
    seats: s0.seats.map((p, i) => (i === 0
      ? { ...p, hand: ids, inventory: [], discard: [], actionsLeft: 1, buysLeft: 1, turnGold: 100, turnAmmo: 0, level }
      : p)),
  } as GameState);
  const drained = drain(started, []);
  // startTurn recomputes the pools; override the explore pool AFTER it.
  return exploresLeft === undefined ? drained : {
    ...drained,
    seats: drained.seats.map((p, i) => (i === 0 ? { ...p, exploresLeft } : p)),
  };
}

/** Prepend fresh instances to the Mansion deck (in the given order). */
function withMansionTop(s: GameState, cardIds: string[]): { state: GameState; ids: string[] } {
  const defs: Record<string, CardDef> = { ...s.cardDefs };
  const cards: Record<string, CardInstance> = { ...s.cards };
  const ids = cardIds.map((cardId, i) => {
    const def = ALL_CARDS.concat(CUSTOM_CARDS).find(c => c.id === cardId);
    if (def !== undefined) defs[cardId] = def;
    const id = `${cardId}#t${counter}-${i}`;
    cards[id] = { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } };
    return id;
  });
  return { state: { ...s, cardDefs: defs, cards, mansionDeck: [...ids, ...s.mansionDeck] }, ids };
}

function kinds(s: GameState): string[] {
  return s.prompts.map(p => String(p.payload?.kind ?? ''));
}

function find(s: GameState, kind: string): Prompt {
  const p = s.prompts.find(x => x.payload?.kind === kind);
  if (p === undefined) throw new Error('no prompt ' + kind + ' in ' + kinds(s).join(','));
  return p;
}

/** Answer a SPECIFIC prompt by kind. */
function answer(s: GameState, kind: string, option: number | string): GameState {
  const p = find(s, kind);
  const idx = typeof option === 'string' ? p.options.indexOf(option) : option;
  return applyAction(s, { type: 'chooseOption', seat: p.seat, promptId: p.id, option: idx });
}

/** Drain every prompt except the ones named in `keep`. */
function drain(s: GameState, keep: string[]): GameState {
  let out = s;
  let guard = 0;
  while (out.prompts.length > 0 && guard++ < 20) {
    const p = out.prompts[0];
    if (p === undefined) break;
    if (keep.includes(String(p.payload?.kind ?? ''))) break;
    out = applyAction(out, { type: 'chooseOption', seat: p.seat, promptId: p.id, option: 0 });
  }
  return out;
}

describe('cu-004 Ashley Graham data', () => {
  it('matches the print: 60 Health, gates 0 / 6, abilities appended L1 then L2', () => {
    const def = CUSTOM_CARDS.find(c => c.id === 'cu-004');
    expect(def).toBeDefined();
    expect(def!.name).toBe('Ashley Graham');
    expect(def!.type).toBe('character');
    expect(def!.maxHp).toBe(60);
    expect(def!.level1At).toBe(0);
    expect(def!.level2At).toBe(6);
    expect(def!.abilities?.map(a => a.kind)).toEqual([
      'ashleyBottomInfectedOnExplore',
      'ashleyImmuneToBottomedInfectedThisTurn',
    ]);
    expect(existsSync('src/data/CARD-ART/CU-004.webp')).toBe(true);
  });

  it('gate of 0 means she STARTS at Level 1; Level 2 at 6 Decorations', () => {
    const def = CUSTOM_CARDS.find(c => c.id === 'cu-004')!;
    expect(levelForDecorations(def.level1At, def.level2At, 0)).toBe(1);
    expect(levelForDecorations(def.level1At, def.level2At, 5)).toBe(1);
    expect(levelForDecorations(def.level1At, def.level2At, 6)).toBe(2);
  });
});

describe('cu-004 Ashley Graham L1', () => {
  it('parks the explore and offers 10 Damage when the top card is an Infected — nothing spent yet', () => {
    const s0 = turn(['we-008']);
    const topped = withMansionTop(s0, ['ma-010', 'ma-001']);
    const s = { ...topped.state, seats: topped.state.seats.map((p, i) => (i === 0 ? { ...p, turnAmmo: 50 } : p)) };
    const ids = topped.ids;
    const weaponId = s.seats[0]!.hand[0]!;
    const exploresBefore = s.seats[0]!.exploresLeft;
    const revealsBefore = s.log.filter(e => e.action.type === 'exploreReveal').length;

    const offered = applyAction(s, { type: 'explore', seat: 0, weapons: [weaponId], exploreCount: 1 });

    expect(kinds(offered)).toContain('ashleyExploreChoice');
    expect(offered.ashleyAsk?.seat).toBe(0);
    expect(offered.seats[0]!.hp).toBe(60);
    expect(offered.seats[0]!.exploresLeft).toBe(exploresBefore);
    expect(offered.seats[0]!.hand).toContain(weaponId);
    // Manny: weapons do not count as used until after the (second) fight —
    // at the prompt the weapon is in hand, its Ammo is unspent, its use is
    // not counted, and no weapon tag has been recorded as used this turn.
    expect(offered.seats[0]!.turnAmmo).toBe(50);
    expect(weaponUsesThisTurn(offered, 0, weaponId)).toBe(0);
    expect(remainingWeaponUses(offered, 0, weaponId)).toBe(1);
    expect(offered.seats[0]!.weaponTypesUsedThisTurn ?? []).not.toContain('explosive');
    expect(offered.seats[0]!.exploredOrAttackedThisTurn ?? false).toBe(false);
    expect(offered.log.filter(e => e.action.type === 'exploreReveal').length).toBe(revealsBefore);
    expect(offered.mansionDeck.slice(0, 2)).toEqual(ids);
    // Reveal-first flow: the parked explore's log entry records the revealed
    // card, so the reveal screen shows it before the prompt. (The wrapper
    // appends an `exploreReveal` entry after it, so find the explore entry;
    // its weapons are stripped — the parked attempt spent nothing.)
    const exploreEntry = [...offered.log].reverse().find(e => e.action.type === 'explore');
    const recorded = (exploreEntry!.action as { revealedInstanceIds?: readonly string[] }).revealedInstanceIds;
    expect(recorded).toEqual([ids[0]]);
    const p = find(offered, 'ashleyExploreChoice');
    expect(validateAction(offered, { type: 'chooseOption', seat: p.seat, promptId: p.id, option: 0 }).ok).toBe(true);
    expect(p.payload?.instanceId).toBe(ids[0]);
  });

  it('declining battles the offered Infected normally, with no damage paid', () => {
    const s0 = turn(['we-008']);
    const { state: s, ids } = withMansionTop(s0, ['ma-010', 'ma-001']);

    const offered = applyAction(s, { type: 'explore', seat: 0, weapons: [s.seats[0]!.hand[0]!], exploreCount: 1 });
    const after = answer(offered, 'ashleyExploreChoice', 'Decline');

    expect(after.ashleyAsk).toBeUndefined();
    expect(after.seats[0]!.hp).toBe(60);
    expect(after.seats[0]!.attached).toContain(ids[0]);
    expect(after.seats[0]!.ashleyImmuneTo).toBeUndefined();
    // The weapon counts as used once, for the fight that actually happened.
    expect(weaponUsesThisTurn(after, 0, s.seats[0]!.hand[0]!)).toBe(1);
    expect(after.seats[0]!.weaponTypesUsedThisTurn ?? []).toContain('explosive');
  });

  it('accepting pays 10 Damage, bottoms the Infected, and reveals the next card instead', () => {
    const s0 = turn(['we-008']);
    const { state: s, ids } = withMansionTop(s0, ['ma-010', 'ac-001']);

    const offered = applyAction(s, { type: 'explore', seat: 0, weapons: [s.seats[0]!.hand[0]!], exploreCount: 1 });
    const after = answer(offered, 'ashleyExploreChoice', 0);

    expect(after.seats[0]!.hp).toBe(50);
    expect(after.mansionDeck[after.mansionDeck.length - 1]).toBe(ids[0]);
    expect(after.mansionDeck).not.toContain(ids[1]);
    expect(kinds(after)).not.toContain('ashleyExploreChoice');
    // Level 1: no immunity is recorded.
    expect(ashleyImmuneToInfected(after, 0, 'ma-010')).toBe(false);
    // The weapon counts as used once — for the second card's fight, not the
    // parked first reveal.
    expect(weaponUsesThisTurn(after, 0, s.seats[0]!.hand[0]!)).toBe(1);
    expect(after.seats[0]!.weaponTypesUsedThisTurn ?? []).toContain('explosive');
    expect(after.seats[0]!.exploredOrAttackedThisTurn).toBe(true);
  });

  it('does not offer when the first card is not an Infected', () => {
    const s0 = turn([]);
    const { state: s } = withMansionTop(s0, ['ac-001', 'ma-001']);

    const after = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(kinds(after)).not.toContain('ashleyExploreChoice');
    expect(after.ashleyAsk).toBeUndefined();
  });

  it('offers again on the next, separate Explore (every explore, not once per turn)', () => {
    const s0 = turn([], 1, 2);
    const { state: s } = withMansionTop(s0, ['ma-001', 'ma-001', 'ma-001']);

    const offered = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(kinds(offered)).toContain('ashleyExploreChoice');
    const declined = answer(offered, 'ashleyExploreChoice', 'Decline');

    const again = applyAction(declined, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(kinds(again)).toContain('ashleyExploreChoice');
  });

  it('multi-explore: only the first card is offered, once, and the batch then reveals the next cards', () => {
    const s0 = turn(['we-008'], 1, 2);
    const { state: s, ids } = withMansionTop(s0, ['ma-010', 'ma-001', 'ac-001']);

    const offered = applyAction(s, { type: 'explore', seat: 0, weapons: [s.seats[0]!.hand[0]!], exploreCount: 2 });
    expect(kinds(offered)).toContain('ashleyExploreChoice');
    expect(find(offered, 'ashleyExploreChoice').payload?.instanceId).toBe(ids[0]);

    const after = answer(offered, 'ashleyExploreChoice', 0);
    expect(after.seats[0]!.hp).toBe(50);
    expect(after.mansionDeck[after.mansionDeck.length - 1]).toBe(ids[0]);
    expect(kinds(after)).not.toContain('ashleyExploreChoice');
  });
});

describe('cu-004 Ashley Graham L2', () => {
  it('on-reveal effects fire on an accepted bottom at Level 1 only — at Level 2 she is immune', () => {
    // Level 1: MA-037's "each character takes 10" fires even though the
    // Guardian is bottomed (Ashley also pays the 10 cost: 60 -> 40).
    const s1 = withMansionTop(turn(['we-008'], 1), ['ma-037', 'ac-001']);
    const foeHp1 = s1.state.seats[1]!.hp;
    const offered1 = applyAction(s1.state, { type: 'explore', seat: 0, weapons: [s1.state.seats[0]!.hand[0]!], exploreCount: 1 });
    const accepted1 = answer(offered1, 'ashleyExploreChoice', 0);
    expect(accepted1.seats[0]!.hp).toBe(40);
    expect(accepted1.seats[1]!.hp).toBe(foeHp1 - 10);
    expect(accepted1.mansionDeck[accepted1.mansionDeck.length - 1]).toBe(s1.ids[0]);

    // Level 2: same reveal, same accept — the Guardian's effect never fires
    // (Ashley pays only the 10 cost: 60 -> 50; the foe is untouched).
    const s2 = withMansionTop(turn(['we-008'], 2), ['ma-037', 'ac-001']);
    const foeHp2 = s2.state.seats[1]!.hp;
    const offered2 = applyAction(s2.state, { type: 'explore', seat: 0, weapons: [s2.state.seats[0]!.hand[0]!], exploreCount: 1 });
    const accepted2 = answer(offered2, 'ashleyExploreChoice', 0);
    expect(accepted2.seats[0]!.hp).toBe(50);
    expect(accepted2.seats[1]!.hp).toBe(foeHp2);
    expect(accepted2.mansionDeck[accepted2.mansionDeck.length - 1]).toBe(s2.ids[0]);
  });

  it('a bottomed Infected type has no effects against her this turn — and only this turn', () => {
    const s0 = turn(['we-008'], 2);
    const foeHp = s0.seats[1]!.hp;
    const { state: s, ids } = withMansionTop(s0, ['ma-037', 'ma-037']);

    const offered = applyAction(s, { type: 'explore', seat: 0, weapons: [s.seats[0]!.hand[0]!], exploreCount: 1 });
    expect(kinds(offered)).toContain('ashleyExploreChoice');

    // Accept: pay 10 (60 -> 50), bottom the first Guardian, reveal the
    // second. Its "each character takes 10" must skip Ashley but hit P1.
    const after = answer(offered, 'ashleyExploreChoice', 0);

    expect(after.seats[0]!.hp).toBe(50);
    expect(after.seats[1]!.hp).toBe(foeHp - 10);
    expect(after.mansionDeck[after.mansionDeck.length - 1]).toBe(ids[0]);
    expect(after.seats[0]!.ashleyImmuneTo?.['ma-037']).toBe(s.turnNumber);
    expect(ashleyImmuneToInfected(after, 0, 'ma-037')).toBe(true);

    // The stamp is the expiry: any later turn number and it is gone.
    const nextTurn = { ...after, turnNumber: after.turnNumber + 1 };
    expect(ashleyImmuneToInfected(nextTurn, 0, 'ma-037')).toBe(false);
  });
});
