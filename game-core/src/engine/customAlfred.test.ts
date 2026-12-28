import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import type { CardInstance, GameState, PlayerState } from '../types';
import { setup } from './game';
import { applyAction } from './actions';
import { PREMIER_CARDS, FIRST_TIMER_PILES, STANDARD_MANSION_DECK } from '../data/cards';
import { CUSTOM_CARDS } from '../data/custom';

/**
 * cch-002 Alfred Ashford (fan CHARACTER, prints CH-001, 70 Health).
 *
 * L1 (1 Decoration): "When another player explores, after all mansion cards
 * are revealed, you can send one of them to the bottom of the mansion deck;
 * in that case replace it with the next card in the mansion deck, treat it
 * as though it had been revealed."
 * L2 (5 Decorations): "When another player explores, after all mansion cards
 * are revealed, you can force that player to reveal an additional mansion
 * card."
 *
 * Both stages are post-reveal reactive windows: accepting re-dispatches the
 * parked explore from its pre-explore snapshot (single-explore via the
 * pendingExplore deferral; multi-explore via a park on the pre-branch
 * snapshot after the expansion loop — L1 with the chosen card bottomed,
 * L2 with exploreCount + 1).
 */

const CARDS = [...PREMIER_CARDS, ...CUSTOM_CARDS];

function game(): GameState {
  return setup(
    {
      seed: 11,
      players: [
        { name: 'Hero', controller: 'human', characterCardId: 'ch-002' },
        { name: 'Alfred', controller: 'human', characterCardId: 'cch-002' },
      ],
    },
    CARDS,
    FIRST_TIMER_PILES,
    STANDARD_MANSION_DECK,
  );
}

function tuneSeat(s: GameState, seat: number, over: Partial<PlayerState>): GameState {
  return { ...s, seats: s.seats.map((p, i) => (i === seat ? { ...p, ...over } : p)) };
}

let counter = 0;
function nextId(cardId: string): string {
  return `${cardId}#a${++counter}`;
}

function addCard(s: GameState, seat: number, cardId: string): { state: GameState; id: string } {
  const id = nextId(cardId);
  const inst: CardInstance = { instanceId: id, cardId, location: { zone: 'hand', index: 0, seat } };
  return {
    state: {
      ...s,
      cards: { ...s.cards, [id]: inst },
      seats: s.seats.map((p, i) => (i === seat ? { ...p, hand: [...p.hand, id] } : p)),
    },
    id,
  };
}

/** Puts a fresh instance on top of the Mansion deck; returns its id. */
function mansionTop(s: GameState, cardId: string): { state: GameState; id: string } {
  const id = nextId(cardId);
  return {
    state: {
      ...s,
      cards: { ...s.cards, [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } } },
      mansionDeck: [id, ...s.mansionDeck],
    },
    id,
  };
}

function findPrompt(s: GameState, stage?: string): NonNullable<GameState['prompts'][number]> {
  const p = s.prompts.find(x => x.payload?.kind === 'alfredExploreChoice' && (stage === undefined || x.payload?.stage === stage));
  if (p === undefined) throw new Error(`alfred prompt (${stage ?? 'any'}) not found (have: ${s.prompts.map(x => x.payload?.kind).join(',')})`);
  return p;
}

function choose(s: GameState, seat: number, promptId: string, option: number): GameState {
  return applyAction(s, { type: 'chooseOption', seat, promptId, option });
}

/**
 * Hero (seat 0) explores with we-002 (25 Damage); the Mansion top is ma-001
 * (A: 20 HP / 10 ATK / 1 Decoration) over ma-006 Licker (B: 40 HP / 30 ATK).
 * Alfred sits at seat 1 at the given level.
 */
function exploreScenario(alfredLevel: 0 | 1 | 2, alfredDecorations: number): { explored: GameState; aId: string; bId: string } {
  let s = game();
  const b = mansionTop(s, 'ma-006');
  s = b.state;
  const a = mansionTop(s, 'ma-001');
  s = a.state;
  const w = addCard(s, 0, 'we-002');
  s = w.state;
  s = tuneSeat(s, 0, { hp: 70, turnAmmo: 200, exploresLeft: 2 });
  s = tuneSeat(s, 1, { level: alfredLevel, decorations: alfredDecorations });
  const explored = applyAction(s, { type: 'explore', seat: 0, weapons: [w.id], exploreCount: 1 });
  return { explored, aId: a.id, bId: b.id };
}

describe('cch-002 Alfred Ashford data', () => {
  it('matches the print: 70 Health, gates 1 / 5, L1 bottom-and-replace, L2 force additional reveal', () => {
    const def = CUSTOM_CARDS.find(c => c.id === 'cch-002');
    expect(def).toBeDefined();
    expect(def!.name).toBe('Alfred Ashford');
    expect(def!.type).toBe('character');
    expect(def!.printedCode).toBe('CH-001');
    expect(def!.maxHp).toBe(70);
    expect(def!.level1At).toBe(1);
    expect(def!.level2At).toBe(5);
    expect(def!.abilities?.map(a => a.kind)).toEqual([
      'alfredBottomRevealedMansionCard',
      'alfredForceAdditionalReveal',
    ]);
    expect(existsSync('src/data/CARD-ART/CCH-002.webp')).toBe(true);
  });
});

describe('cch-002 Alfred Ashford L1 (bottom & replace)', () => {
  it('offers the window to Alfred and holds the explore while it is open', () => {
    const { explored, aId } = exploreScenario(1, 1);
    const prompt = findPrompt(explored, 'l1');
    expect(prompt.seat).toBe(1);
    expect(prompt.options).toContain(aId);
    expect(prompt.options).toContain('Decline');
    expect(explored.pendingExplore).toBeDefined();
    // Nothing has been applied yet: the explore is deferred.
    expect(explored.seats[0]?.hp).toBe(70);
    expect(explored.seats[0]?.decorations).toBe(0);
  });

  it('sending the revealed card to the bottom makes the next card the reveal', () => {
    const { explored, aId, bId } = exploreScenario(1, 1);
    const prompt = findPrompt(explored, 'l1');
    const resolved = choose(explored, 1, prompt.id, prompt.options.indexOf(aId));
    // B (Licker, 40 HP) is battled instead: 25 Damage is not enough, so the
    // Hero takes its 30 Attack. A sits at the bottom under B.
    expect(resolved.seats[0]?.hp).toBe(40);
    expect(resolved.seats[0]?.decorations).toBe(0);
    expect(new Set(resolved.mansionDeck.slice(-2))).toEqual(new Set([aId, bId]));
    expect(resolved.pendingExplore).toBeUndefined();
    expect(resolved.prompts.some(p => p.payload?.kind === 'alfredExploreChoice')).toBe(false);
  });

  it('declining battles the original revealed card', () => {
    const { explored, aId } = exploreScenario(1, 1);
    const prompt = findPrompt(explored, 'l1');
    const resolved = choose(explored, 1, prompt.id, prompt.options.indexOf('Decline'));
    // 25 >= 20: A is defeated as originally revealed.
    expect(resolved.seats[0]?.hp).toBe(70);
    expect(resolved.seats[0]?.decorations).toBe(1);
    expect(resolved.removed).toContain(aId);
    expect(resolved.pendingExplore).toBeUndefined();
  });

  it('offers the window again on a later explore after a decline (resume clears the window)', () => {
    const { explored } = exploreScenario(1, 1);
    const prompt = findPrompt(explored, 'l1');
    const resolved = choose(explored, 1, prompt.id, prompt.options.indexOf('Decline'));
    expect(resolved.seats[0]?.decorations).toBe(1);
    // A later explore by the same player: the window must offer again and
    // hold the (defeating) outcome until Alfred answers.
    const top2 = mansionTop(resolved, 'ma-001');
    let s2 = top2.state;
    const w2 = addCard(s2, 0, 'we-002');
    s2 = w2.state;
    s2 = tuneSeat(s2, 0, { turnAmmo: 200, exploresLeft: 1 });
    const explored2 = applyAction(s2, { type: 'explore', seat: 0, weapons: [w2.id], exploreCount: 1 });
    const prompt2 = findPrompt(explored2, 'l1');
    expect(prompt2.seat).toBe(1);
    expect(explored2.pendingExplore).toBeDefined();
    expect(explored2.seats[0]?.decorations).toBe(1);
  });

  it('is inactive before L1', () => {
    const { explored } = exploreScenario(0, 0);
    expect(explored.prompts.some(p => p.payload?.kind === 'alfredExploreChoice')).toBe(false);
    expect(explored.pendingExplore).toBeUndefined();
    expect(explored.seats[0]?.decorations).toBe(1);
  });
});

describe('cch-002 Alfred Ashford L2 (force additional reveal)', () => {
  it('offers L2 after an L1 decline and the forced card joins the same battle', () => {
    const { explored, aId, bId } = exploreScenario(2, 5);
    const l1 = findPrompt(explored, 'l1');
    const afterDecline = choose(explored, 1, l1.id, l1.options.indexOf('Decline'));
    // Still deferred, now with the L2 stage open.
    expect(afterDecline.pendingExplore).toBeDefined();
    const l2 = findPrompt(afterDecline, 'l2');
    expect(l2.seat).toBe(1);
    const forced = choose(afterDecline, 1, l2.id, l2.options.indexOf('Force additional reveal'));
    // Pooled battle: 25 Damage vs 20 + 40 Health fails; combined Attack
    // 10 + 30 = 40 lands. Both Infected end at the bottom of the Mansion.
    expect(forced.seats[0]?.hp).toBe(30);
    expect(forced.seats[0]?.decorations).toBe(0);
    expect(new Set(forced.mansionDeck.slice(-2))).toEqual(new Set([aId, bId]));
    expect(forced.pendingExplore).toBeUndefined();
  });

  it('declining both stages resumes the original explore', () => {
    const { explored, aId } = exploreScenario(2, 5);
    const l1 = findPrompt(explored, 'l1');
    const afterDecline = choose(explored, 1, l1.id, l1.options.indexOf('Decline'));
    const l2 = findPrompt(afterDecline, 'l2');
    const resolved = choose(afterDecline, 1, l2.id, l2.options.indexOf('Decline'));
    expect(resolved.seats[0]?.hp).toBe(70);
    expect(resolved.seats[0]?.decorations).toBe(1);
    expect(resolved.removed).toContain(aId);
    expect(resolved.pendingExplore).toBeUndefined();
  });
});

describe('cch-002 Alfred Ashford own explores', () => {
  it('does not trigger when Alfred is the exploring player', () => {
    let s = setup(
      {
        seed: 11,
        players: [
          { name: 'Alfred', controller: 'human', characterCardId: 'cch-002' },
          { name: 'Foe', controller: 'human', characterCardId: 'ch-003' },
        ],
      },
      CARDS,
      FIRST_TIMER_PILES,
      STANDARD_MANSION_DECK,
    );
    const top = mansionTop(s, 'ma-001');
    s = top.state;
    const w = addCard(s, 0, 'we-002');
    s = w.state;
    s = tuneSeat(s, 0, { hp: 70, turnAmmo: 200, exploresLeft: 1, level: 2, decorations: 5 });
    const explored = applyAction(s, { type: 'explore', seat: 0, weapons: [w.id], exploreCount: 1 });
    expect(explored.prompts.some(p => p.payload?.kind === 'alfredExploreChoice')).toBe(false);
    expect(explored.pendingExplore).toBeUndefined();
    // 5 starting Decorations (tuned to L2) + 1 for the defeated Majini.
    expect(explored.seats[0]?.decorations).toBe(6);
  });
});

/**
 * Multi-explore scenario: Hero explores with exploreCount 2 over a prepared
 * deck top of A (ma-001) / B (ma-006 Licker) / C (ma-001), followed by the
 * setup deck's original top card D. Alfred sits at seat 1.
 */
function exploreMultiScenario(alfredLevel: 0 | 1 | 2, alfredDecorations: number): { explored: GameState; aId: string; bId: string; cId: string; dId: string } {
  let s = game();
  const c = mansionTop(s, 'ma-001');
  s = c.state;
  const b = mansionTop(s, 'ma-006');
  s = b.state;
  const a = mansionTop(s, 'ma-001');
  s = a.state;
  const w = addCard(s, 0, 'we-002');
  s = w.state;
  s = tuneSeat(s, 0, { hp: 70, turnAmmo: 200, exploresLeft: 3 });
  s = tuneSeat(s, 1, { level: alfredLevel, decorations: alfredDecorations });
  const dId = s.mansionDeck[3] as string;
  const explored = applyAction(s, { type: 'explore', seat: 0, weapons: [w.id], exploreCount: 2 });
  return { explored, aId: a.id, bId: b.id, cId: c.id, dId };
}

function attackOf(s: GameState, instanceId: string): number {
  return s.cardDefs[s.cards[instanceId]?.cardId ?? '']?.attack ?? 0;
}

describe('cch-002 Alfred Ashford multi-explore', () => {
  it('parks after all mansion cards are revealed and offers every revealed card', () => {
    const { explored, aId, bId } = exploreMultiScenario(1, 1);
    expect(explored.alfredMultiExplore).toBeDefined();
    // exploreCount 2: exactly the two drawn cards are revealed (C, the third
    // prepared card, is the next card and enters only as a replacement).
    expect(explored.alfredMultiExplore?.revealedIds).toEqual([aId, bId]);
    const prompt = findPrompt(explored, 'l1');
    expect(prompt.seat).toBe(1);
    expect(prompt.options).toEqual([aId, bId, 'Decline']);
    // Parked on the pre-explore snapshot: nothing spent or resolved yet.
    expect(explored.seats[0]?.hp).toBe(70);
    expect(explored.seats[0]?.decorations).toBe(0);
  });

  it('L1: sending a revealed card to the bottom replaces it with the next card in the pooled battle', () => {
    const { explored, aId, bId, cId } = exploreMultiScenario(1, 1);
    const prompt = findPrompt(explored, 'l1');
    const resolved = choose(explored, 1, prompt.id, prompt.options.indexOf(bId));
    // Replay reveals A / C (B bottomed by Alfred first, then the pooled
    // survivors in reveal order): 25 Damage cannot clear 20 + 20 Health, so
    // the combined Attack (10 + 10) lands from the two Majini.
    expect(resolved.seats[0]?.hp).toBe(70 - (attackOf(resolved, aId) + attackOf(resolved, cId)));
    expect(resolved.seats[0]?.decorations).toBe(0);
    expect(resolved.mansionDeck.slice(-3)).toEqual([bId, aId, cId]);
    expect(resolved.alfredMultiExplore).toBeUndefined();
    expect(resolved.prompts.some(p => p.payload?.kind === 'alfredExploreChoice')).toBe(false);
  });

  it('L2: forcing an additional reveal after declining L1 pools three cards', () => {
    const { explored, aId, bId, cId } = exploreMultiScenario(2, 5);
    const l1 = findPrompt(explored, 'l1');
    const afterDecline = choose(explored, 1, l1.id, l1.options.indexOf('Decline'));
    expect(afterDecline.alfredMultiExplore).toBeDefined();
    const l2 = findPrompt(afterDecline, 'l2');
    const forced = choose(afterDecline, 1, l2.id, l2.options.indexOf('Force additional reveal'));
    // Pooled A / B / C: 25 Damage vs 20 + 40 + 20 Health fails; combined
    // Attack 10 + 30 + 10 = 50 lands.
    expect(forced.seats[0]?.hp).toBe(20);
    expect(forced.seats[0]?.decorations).toBe(0);
    expect(forced.mansionDeck.slice(-3)).toEqual([aId, bId, cId]);
    expect(forced.alfredMultiExplore).toBeUndefined();
  });

  it('declining both stages replays the original multi-explore unchanged', () => {
    const { explored, aId, bId } = exploreMultiScenario(2, 5);
    const l1 = findPrompt(explored, 'l1');
    const afterDecline = choose(explored, 1, l1.id, l1.options.indexOf('Decline'));
    const l2 = findPrompt(afterDecline, 'l2');
    const resolved = choose(afterDecline, 1, l2.id, l2.options.indexOf('Decline'));
    expect(resolved.seats[0]?.hp).toBe(30);
    expect(resolved.mansionDeck.slice(-2)).toEqual([aId, bId]);
    expect(resolved.alfredMultiExplore).toBeUndefined();
    expect(resolved.pendingExplore).toBeUndefined();
  });

  it('is inactive before L1', () => {
    const { explored } = exploreMultiScenario(0, 0);
    expect(explored.prompts.some(p => p.payload?.kind === 'alfredExploreChoice')).toBe(false);
    expect(explored.alfredMultiExplore).toBeUndefined();
    expect(explored.seats[0]?.hp).toBe(30);
  });
});
