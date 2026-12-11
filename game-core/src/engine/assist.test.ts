import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { applyAction } from './actions';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import type { GameState, Prompt } from '../types';

/**
 * Back For More ASSIST (B4M p.27).
 *
 * The four printed Assist cards are AC-003 Assault or Assist, AC-017 Last
 * Stand, WE-016 Combat Gloves and WE-019 Crossbow. The window opens after the
 * first Infected of an Explore is Revealed and before damage is assigned, so
 * the engine parks the Explore and offers every OTHER seat in order.
 */

function makeGame(players = 2, opts: { campaignSkills?: Record<number, readonly string[]>; decorations?: Record<number, number> } = {}): GameState {
  const id = 'b4mJake1' as ScenarioId;
  const def = b4mScenario(id);
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  const s = setup(
    {
      seed: 1,
      players: Array.from({ length: players }, (_, i) => ({
        name: `P${i + 1}`,
        controller: 'human' as const,
        // Machine-readable data-only characters (no explore abilities), so the
        // damage numbers below stay exact.
        characterCardId: ['b4m-ch-001', 'b4m-ch-013', 'b4m-ch-014'][i],
      })),
      ...(opts.campaignSkills !== undefined ? { campaignSkills: opts.campaignSkills } : {}),
    },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    undefined,
    def,
  );
  if (opts.decorations === undefined) return s;
  return {
    ...s,
    seats: s.seats.map(x => ({ ...x, decorations: opts.decorations?.[x.seat] ?? x.decorations })),
  };
}

let seq = 0;

/** Register a fresh instance of `cardId` in the seat's hand. */
function giveCard(state: GameState, seat: number, cardId: string): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#assist${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: {
        ...state.cards,
        [id]: { instanceId: id, cardId, location: { zone: 'hand', index: state.seats[seat]?.hand.length ?? 0, seat } },
      },
      seats: state.seats.map(x => (x.seat === seat ? { ...x, hand: [...x.hand, id] } : x)),
    },
  };
}

/** Put a fresh instance of `cardId` on top of the Mansion. */
function rigTop(state: GameState, cardId: string): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#top${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: {
        ...state.cards,
        [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } },
      },
      mansionDeck: [id, ...state.mansionDeck],
    },
  };
}

function setHp(state: GameState, seat: number, hp: number): GameState {
  return { ...state, seats: state.seats.map(x => (x.seat === seat ? { ...x, hp } : x)) };
}

function assistPrompt(state: GameState): Prompt | undefined {
  return state.prompts.find(p => p.payload?.kind === 'b4mAssist');
}

function answer(state: GameState, prompt: Prompt, option: string, seat = prompt.seat): GameState {
  return applyAction(state, { type: 'chooseOption', seat, promptId: prompt.id, option: prompt.options.indexOf(option) });
}

const explore = (seat = 0, weapon: string) => ({ type: 'explore' as const, seat, weapons: [weapon], exploreCount: 1 });

describe('Back For More - Assist window', () => {
  test('an Assist is never offered to the exploring seat on its own turn', () => {
    let s = makeGame();
    const weapon = giveCard(s, 0, 'b4m-we-016'); // Combat Gloves: 0 Ammo, melee
    s = weapon.state;
    s = rigTop(s, 'b4m-ma-001').state;

    const after = applyAction(s, explore(0, weapon.id));
    expect(after.b4mAssistAsk).toBeUndefined();
    expect(assistPrompt(after)).toBeUndefined();
    // The Explore resolved immediately instead of parking.
    expect(after.turnNumber).toBe(s.turnNumber);
  });

  test('another seat may decline; the card stays in hand and the Explore resolves', () => {
    let s = makeGame();
    const weapon = giveCard(s, 0, 'b4m-we-016');
    s = weapon.state;
    const assist = giveCard(s, 1, 'b4m-we-016');
    s = assist.state;
    s = rigTop(s, 'b4m-ma-001').state;

    const parked = applyAction(s, explore(0, weapon.id));
    expect(parked.b4mAssistAsk?.queue).toEqual([1]);
    const prompt = assistPrompt(parked);
    expect(prompt?.seat).toBe(1);

    const after = answer(parked, prompt!, 'Decline');
    expect(after.b4mAssistAsk).toBeUndefined();
    expect(after.seats[1]?.hand).toContain(assist.id);
    expect(after.seats[0]?.hp).toBe(70); // base 5 Damage did not defeat 15 Health
  });

  test('WE-016 Combat Gloves (discard self) grants +10 Damage to defeat the Infected', () => {
    let s = makeGame();
    const weapon = giveCard(s, 0, 'b4m-we-016'); // 5 Damage
    s = weapon.state;
    const assist = giveCard(s, 1, 'b4m-we-016');
    s = assist.state;
    const top = rigTop(s, 'b4m-ma-001'); // 15 Health, 10 Damage
    s = top.state;

    const parked = applyAction(s, explore(0, weapon.id));
    const after = answer(parked, assistPrompt(parked)!, assist.id);

    // 5 + 10 = 15 Damage -> Defeated, so the Character takes no Damage and the
    // card is attached as a trophy.
    expect(after.seats[0]?.hp).toBe(80);
    expect(after.seats[0]?.attached).toContain(top.id);
    expect(after.seats[1]?.discard).toContain(assist.id);
    expect(after.seats[1]?.hand).not.toContain(assist.id);
  });

  test('WE-019 Crossbow (discard self) also grants +10 Damage', () => {
    let s = makeGame();
    const weapon = giveCard(s, 0, 'b4m-we-016');
    s = weapon.state;
    const assist = giveCard(s, 1, 'b4m-we-019');
    s = assist.state;
    const top = rigTop(s, 'b4m-ma-001');
    s = top.state;

    const parked = applyAction(s, explore(0, weapon.id));
    const after = answer(parked, assistPrompt(parked)!, assist.id);
    expect(after.seats[0]?.attached).toContain(top.id);
    expect(after.seats[0]?.hp).toBe(80);
    expect(after.seats[1]?.discard).toContain(assist.id);
  });

  test('AC-003 Assault or Assist (trash self) bottoms a tougher Infected, no Damage', () => {
    let s = makeGame();
    const weapon = giveCard(s, 0, 'b4m-we-016');
    s = setHp(weapon.state, 0, 10); // Infected 15 Health > Character 10
    const assist = giveCard(s, 1, 'b4m-ac-003');
    s = assist.state;
    const top = rigTop(s, 'b4m-ma-001');
    s = top.state;
    const exploresBefore = s.seats[0]!.exploresLeft;

    const parked = applyAction(s, explore(0, weapon.id));
    const after = answer(parked, assistPrompt(parked)!, assist.id);

    expect(after.seats[0]?.hp).toBe(10);
    expect(after.seats[0]?.attached).not.toContain(top.id);
    expect(after.mansionDeck?.[after.mansionDeck.length - 1]).toBe(top.id);
    // Trash ruling: the spent assist returns to its Resource pile.
    expect(after.removed).not.toContain(assist.id);
    expect(Object.values(after.marketPiles).some(p => p.cards.includes(assist.id))).toBe(true);
    expect(after.seats[0]?.exploresLeft).toBe(Math.max(exploresBefore - 1, 0));
  });

  test('AC-003 does nothing when the Infected is not tougher (cost still paid)', () => {
    let s = makeGame();
    const weapon = giveCard(s, 0, 'b4m-we-016');
    s = weapon.state; // Character 80 Health > Infected 15
    const assist = giveCard(s, 1, 'b4m-ac-003');
    s = assist.state;
    s = rigTop(s, 'b4m-ma-001').state;

    const parked = applyAction(s, explore(0, weapon.id));
    const after = answer(parked, assistPrompt(parked)!, assist.id);

    // The battle resolved normally: 5 Damage vs 15 Health -> 10 Damage taken.
    expect(after.seats[0]?.hp).toBe(70);
    // Trash ruling: the spent assist returns to its Resource pile.
    expect(after.removed).not.toContain(assist.id);
    expect(Object.values(after.marketPiles).some(p => p.cards.includes(assist.id))).toBe(true);
  });

  test('AC-017 Last Stand (trash self) leaves the Infected on top and deals no Damage', () => {
    let s = makeGame();
    const weapon = giveCard(s, 0, 'b4m-we-016');
    s = weapon.state;
    const assist = giveCard(s, 1, 'b4m-ac-017');
    s = assist.state;
    const top = rigTop(s, 'b4m-ma-001');
    s = top.state;
    const exploresBefore = s.seats[0]!.exploresLeft;

    const parked = applyAction(s, explore(0, weapon.id));
    const after = answer(parked, assistPrompt(parked)!, assist.id);

    expect(after.seats[0]?.hp).toBe(80);
    expect(after.mansionDeck?.[0]).toBe(top.id);
    expect(after.removed).toContain(assist.id);
    expect(after.seats[0]?.exploresLeft).toBe(Math.max(exploresBefore - 1, 0));
  });

  test('CS-017 Lone Wolf disables the seat\'s Assist', () => {
    let s = makeGame(2, { campaignSkills: { 1: ['b4m-cs-017'] }, decorations: { 1: 2 } });
    const weapon = giveCard(s, 0, 'b4m-we-016');
    s = weapon.state;
    s = giveCard(s, 1, 'b4m-we-016').state;
    s = rigTop(s, 'b4m-ma-001').state;

    const after = applyAction(s, explore(0, weapon.id));
    expect(after.b4mAssistAsk).toBeUndefined();
    expect(assistPrompt(after)).toBeUndefined();
  });

  test('LO-016 Flooded Caves locks Assists only on odd Flood Counters', () => {
    let s = makeGame();
    const weapon = giveCard(s, 0, 'b4m-we-016');
    s = weapon.state;
    const assist = giveCard(s, 1, 'b4m-we-016');
    s = assist.state;
    s = rigTop(s, 'b4m-ma-001').state;
    const withFlood = (flood: number): GameState => ({
      ...s,
      b4mActiveLocation: { instanceId: 'b4m-lo-016#test', cardId: 'b4m-lo-016', counters: { flood } },
    });

    const odd = applyAction(withFlood(1), explore(0, weapon.id));
    expect(odd.b4mAssistAsk).toBeUndefined();
    expect(assistPrompt(odd)).toBeUndefined();

    const even = applyAction(withFlood(2), explore(0, weapon.id));
    expect(even.b4mAssistAsk?.queue).toEqual([1]);
    expect(assistPrompt(even)?.seat).toBe(1);
  });

  test('eligible seats are offered one at a time, in seat order', () => {
    let s = makeGame(3);
    const weapon = giveCard(s, 0, 'b4m-we-016');
    s = weapon.state;
    const a1 = giveCard(s, 1, 'b4m-we-016');
    s = a1.state;
    const a2 = giveCard(s, 2, 'b4m-we-019');
    s = a2.state;
    s = rigTop(s, 'b4m-ma-001').state;

    const parked = applyAction(s, explore(0, weapon.id));
    expect(parked.b4mAssistAsk?.queue).toEqual([1, 2]);

    const first = assistPrompt(parked)!;
    expect(first.seat).toBe(1);
    const afterFirst = answer(parked, first, 'Decline');
    const second = assistPrompt(afterFirst)!;
    expect(second.seat).toBe(2);
    expect(second.options).toContain(a2.id);

    const afterSecond = answer(afterFirst, second, 'Decline');
    expect(afterSecond.b4mAssistAsk).toBeUndefined();
  });

  test('two +Damage Assists stack on the same Explore', () => {
    let s = makeGame(3);
    const weapon = giveCard(s, 0, 'b4m-we-016'); // 5 Damage
    s = weapon.state;
    const a1 = giveCard(s, 1, 'b4m-we-016');
    s = a1.state;
    const a2 = giveCard(s, 2, 'b4m-we-019');
    s = a2.state;
    const top = rigTop(s, 'b4m-ma-002'); // 80 Health, 0 Damage
    s = setHp(top.state, 0, 40); // so only the combined 25 Damage is short
    const parked = applyAction(s, explore(0, weapon.id));

    const afterFirst = answer(parked, assistPrompt(parked)!, a1.id);
    const afterSecond = answer(afterFirst, assistPrompt(afterFirst)!, a2.id);

    // 5 + 10 + 10 = 25 < 80: not defeated, but both cards were spent.
    expect(afterSecond.seats[1]?.discard).toContain(a1.id);
    expect(afterSecond.seats[2]?.discard).toContain(a2.id);
    expect(afterSecond.seats[0]?.hp).toBe(40);
  });

  test('CS-029 Team Up draws once per Round when the seat Assists', () => {
    let s = makeGame(2, { campaignSkills: { 1: ['b4m-cs-029'] }, decorations: { 1: 5 } });
    const weapon = giveCard(s, 0, 'b4m-we-016');
    s = weapon.state;
    const assist = giveCard(s, 1, 'b4m-we-016');
    s = assist.state;
    s = rigTop(s, 'b4m-ma-001').state;

    const parked = applyAction(s, explore(0, weapon.id));
    const prompt = assistPrompt(parked)!;
    const after = answer(parked, prompt, assist.id);

    expect(after.seats[1]?.b4mAssistDrawRound).toBe(after.b4mRound?.number);
  });

  test('CS-029 does nothing while its Decoration requirement is unmet', () => {
    let s = makeGame(2, { campaignSkills: { 1: ['b4m-cs-029'] }, decorations: { 1: 4 } });
    const weapon = giveCard(s, 0, 'b4m-we-016');
    s = weapon.state;
    const assist = giveCard(s, 1, 'b4m-we-016');
    s = assist.state;
    s = rigTop(s, 'b4m-ma-001').state;

    const parked = applyAction(s, explore(0, weapon.id));
    const prompt = assistPrompt(parked)!;
    const after = answer(parked, prompt, assist.id);

    expect(after.seats[1]?.b4mAssistDrawRound).toBeUndefined();
  });
});