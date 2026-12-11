import { describe, expect, test } from 'vitest';
import { setup, startTurn } from './game';
import { applyAction } from './actions';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import { b4mMustExplore, recordB4mExplore } from './backForMore';
import type { GameState, PlayerState } from '../types';

/**
 * Back For More Events that resolve from the Mansion:
 *
 * - MA-088 Explosive Barrel: 80+ Damage → the explorer takes 30; otherwise
 *   +30 Damage and +1 Explore. Removed from the game.
 * - MA-090 Tank Blockade: waits 5 Time Counters, then every Character takes 10.
 * - MA-091 Aerial Assault: waits 6 Time Counters, then a random Character
 *   takes 20.
 * - MA-094 Viral Gas Cloud: 10 Damage per Action in the explorer's Play Area,
 *   then removed from the game.
 */

function makeGame(id: ScenarioId, players = 2): GameState {
  const def = b4mScenario(id);
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    {
      seed: 5,
      players: Array.from({ length: players }, (_, i) => ({
        name: `P${i + 1}`,
        controller: 'bot' as const,
        characterCardId: ['b4m-ch-001', 'b4m-ch-013', 'b4m-ch-019', 'b4m-ch-022'][i],
      })),
    },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    undefined,
    def,
  );
}

/** Advance past the current seat's turn. */
function nextTurn(state: GameState, seat: number): GameState {
  return startTurn(applyAction(state, { type: 'endTurn', seat }));
}

let seq = 0;

/** Register a fresh card instance and put it on top of the Mansion. */
function putOnTop(state: GameState, cardId: string): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#ev${seq}`;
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

/** Put `count` fresh Action cards into the seat's Play Area. */
function withActionsInPlay(state: GameState, seat: number, count: number): GameState {
  let cards = state.cards;
  const actions: string[] = [];
  for (let i = 0; i < count; i += 1) {
    seq += 1;
    const id = `b4m-ac-001#play${seq}`;
    cards = { ...cards, [id]: { instanceId: id, cardId: 'b4m-ac-001', location: { zone: 'playArea', index: 0, seat } } };
    actions.push(id);
  }
  return {
    ...state,
    cards,
    seats: state.seats.map(s => (s.seat === seat ? { ...s, playArea: [...s.playArea, ...actions] } : s)),
  };
}

/** Refill the seat's Explore pool (a second Explore in the same turn). */
function withExplores(state: GameState, seat: number, count = 5): GameState {
  return { ...state, seats: state.seats.map(s => (s.seat === seat ? { ...s, exploresLeft: count } : s)) };
}

/** Register a fresh card instance in a seat's Play Area. */
function withPlayAreaCard(
  state: GameState,
  seat: number,
  cardId: string,
): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#pa${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: {
        ...state.cards,
        [id]: { instanceId: id, cardId, location: { zone: 'playArea', index: 0, seat } },
      },
      seats: state.seats.map(s => (s.seat === seat ? { ...s, playArea: [...s.playArea, id] } : s)),
    },
  };
}

/** Register a fresh Infected in the Countdown Area. */
function withCountdownInfected(state: GameState, cardId: string): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#cd${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: {
        ...state.cards,
        [id]: { instanceId: id, cardId, location: { zone: 'supply', index: 0 } },
      },
      supply: [...(state.supply ?? []), id],
      b4mCountdown: [...(state.b4mCountdown ?? []), {
        instanceId: id,
        cardId,
        timeCounters: 3,
        damage: 0,
        revealed: false,
      }],
    },
  };
}

const seat0 = (s: GameState): PlayerState => s.seats[0] as PlayerState;

describe('Back For More — Mansion Events', () => {
  test('MA-088 Explosive Barrel below 80 Damage: +1 Explore, +30 Damage this turn, no self-Damage', () => {
    let s = makeGame('b4mJake2');
    const hp = seat0(s).hp;
    const explores = seat0(s).exploresLeft;
    const bonus = seat0(s).weaponDamageBonusThisTurn;
    const top = putOnTop(s, 'b4m-ma-088');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(seat0(out).hp).toBe(hp);
    // Explore spent one, the Barrel refunded one.
    expect(seat0(out).exploresLeft).toBe(explores);
    // The printed +30 applies to the next Explore this turn.
    expect(seat0(out).weaponDamageBonusThisTurn).toBe(bonus + 30);
    expect(out.removed).toContain(top.id);
    expect(out.mansionDeck).not.toContain(top.id);
  });

  test('MA-088 Explosive Barrel at 80+ Damage: the explorer takes 30', () => {
    let s = makeGame('b4mJake2');
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, weaponDamageBonusThisTurn: 100 } : x)) };
    const hp = seat0(s).hp;
    const explores = seat0(s).exploresLeft;
    const top = putOnTop(s, 'b4m-ma-088');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(seat0(out).hp).toBe(hp - 30);
    expect(seat0(out).exploresLeft).toBe(explores - 1);
    expect(out.removed).toContain(top.id);
  });

  test('MA-094 Viral Gas Cloud: 10 Damage per Action in the Play Area', () => {
    let s = makeGame('b4mLeon1');
    s = withActionsInPlay(s, 0, 3);
    const hp = seat0(s).hp;
    const top = putOnTop(s, 'b4m-ma-094');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(seat0(out).hp).toBe(hp - 30);
    expect(out.removed).toContain(top.id);
  });

  test('MA-090 Tank Blockade: enters the Countdown Area with 5 Time Counters', () => {
    let s = makeGame('b4mChris1');
    const top = putOnTop(s, 'b4m-ma-090');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    const entry = (out.b4mCountdown ?? []).find(e => e.instanceId === top.id);
    expect(entry?.timeCounters).toBe(5);
    expect(out.removed).not.toContain(top.id);
  });

  test('MA-090 Tank Blockade: at 0 Time Counters every Character takes 10', () => {
    let s = makeGame('b4mChris1');
    const top = putOnTop(s, 'b4m-ma-090');
    s = top.state;
    s = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    // Run the Countdown down to zero and give the next explore a harmless reveal.
    s = withExplores({
      ...s,
      b4mCountdown: (s.b4mCountdown ?? []).map(e => (e.instanceId === top.id ? { ...e, timeCounters: 0 } : e)),
    }, 0);
    const harmless = putOnTop(s, 'b4m-ma-098');
    s = harmless.state;
    const hpBefore = s.seats.map(x => x.hp);

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(out.seats.map(x => x.hp)).toEqual(hpBefore.map(h => h - 10));
    expect(out.removed).toContain(top.id);
    expect((out.b4mCountdown ?? []).some(e => e.instanceId === top.id)).toBe(false);
  });

  test('MA-091 Aerial Assault: at 0 Time Counters one Character takes 20', () => {
    let s = makeGame('b4mChris2');
    const top = putOnTop(s, 'b4m-ma-091');
    s = top.state;
    s = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    s = withExplores({
      ...s,
      b4mCountdown: (s.b4mCountdown ?? []).map(e => (e.instanceId === top.id ? { ...e, timeCounters: 0 } : e)),
    }, 0);
    const harmless = putOnTop(s, 'b4m-ma-098');
    s = harmless.state;
    const hpBefore = s.seats.map(x => x.hp);

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    const loss = out.seats.reduce((sum, x, i) => sum + ((hpBefore[i] ?? 0) - x.hp), 0);
    expect(loss).toBe(20);
    expect(out.removed).toContain(top.id);
  });

  test('MA-089 Environmental Kill with an empty Countdown Area: +30 Gold, +1 Buy', () => {
    let s = makeGame('b4mJake2');
    const gold = seat0(s).turnGold;
    const buys = seat0(s).buysLeft;
    const top = putOnTop(s, 'b4m-ma-089');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(seat0(out).turnGold).toBe(gold + 30);
    expect(seat0(out).buysLeft).toBe(buys + 1);
    expect(out.removed).toContain(top.id);
    expect(out.prompts.some(p => p.payload?.kind === 'b4mEnvKill')).toBe(false);
  });

  test('MA-089 Environmental Kill: the prompt bottoms a Countdown Infected', () => {
    let s = makeGame('b4mJake2');
    const cd = withCountdownInfected(s, 'b4m-ma-001');
    s = cd.state;
    const top = putOnTop(s, 'b4m-ma-089');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const prompt = out.prompts.find(p => p.payload?.kind === 'b4mEnvKill');
    expect(prompt).toBeDefined();
    // No fallback when there is something to bottom.
    expect(seat0(out).turnGold).toBe(seat0(s).turnGold);

    const chosen = applyAction(out, {
      type: 'chooseOption', seat: 0, promptId: prompt?.id ?? '', option: 0,
    });
    expect((chosen.b4mCountdown ?? []).some(e => e.instanceId === cd.id)).toBe(false);
    expect(chosen.mansionDeck[chosen.mansionDeck.length - 1]).toBe(cd.id);
  });

  test('MA-096 Lightning Rod with no Countdown Zombie: +1 Explore and +20 Damage', () => {
    let s = makeGame('b4mLeon1');
    const explores = seat0(s).exploresLeft;
    const bonus = seat0(s).weaponDamageBonusThisTurn;
    const top = putOnTop(s, 'b4m-ma-096');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(seat0(out).exploresLeft).toBe(explores);
    expect(seat0(out).weaponDamageBonusThisTurn).toBe(bonus + 20);
    expect(out.removed).toContain(top.id);
  });

  test('MA-096 Lightning Rod: the prompt can remove a Countdown Zombie from the game', () => {
    let s = makeGame('b4mLeon1');
    const cd = withCountdownInfected(s, 'b4m-ma-057');
    s = cd.state;
    const top = putOnTop(s, 'b4m-ma-096');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const prompt = out.prompts.find(p => p.payload?.kind === 'b4mLightningRod');
    expect(prompt).toBeDefined();
    // Option 1 is the Zombie (option 0 is the turn buff).
    const chosen = applyAction(out, {
      type: 'chooseOption', seat: 0, promptId: prompt?.id ?? '', option: 1,
    });
    expect(chosen.removed).toContain(cd.id);
    expect((chosen.b4mCountdown ?? []).some(e => e.instanceId === cd.id)).toBe(false);
  });

  test('MA-093 Siege marks the next Round and the following one', () => {
    let s = makeGame('b4mLeon1');
    const round = s.b4mRound?.number ?? 1;
    const top = putOnTop(s, 'b4m-ma-093');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    // The event does not bump the Round immediately; it arms the turn whose
    // start opens the Siege Round.
    expect(out.b4mRound?.number).toBe(round);
    expect(out.b4mSiege).toEqual({
      noMandatoryRound: round + 1,
      buyRound: round + 1,
      exploreRound: round + 2,
      doubleMandatoryRound: round + 2,
      startRoundTurn: s.turnNumber + 1,
    });
    expect(out.removed).toContain(top.id);
  });

  test('MA-093 Siege opens the new Round right after the revealing turn', () => {
    let s = makeGame('b4mLeon1', 2);
    const round = s.b4mRound?.number ?? 1;
    const top = putOnTop(s, 'b4m-ma-093');
    s = top.state;
    // Reveal on the FIRST seat of the Round: the natural wrap would not fire
    // until seat 0 comes around again, but the card starts a new Round now.
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const next = startTurn(applyAction(out, { type: 'endTurn', seat: 0 }));

    expect(next.activeSeat).toBe(1);
    expect(next.b4mRound?.number).toBe(round + 1);
    expect(next.b4mRound?.startTurnNumber).toBe(next.turnNumber);
    expect(next.b4mRound?.order?.[0]).toBe(1);
    expect(next.b4mSiege?.startRoundTurn).toBeUndefined();
    expect(next.b4mSiege?.buyRound).toBe(round + 1);
    // The new Round follows the seat that opened it, not the old first seat.
    const back = startTurn(applyAction(next, { type: 'endTurn', seat: 1 }));
    expect(back.activeSeat).toBe(0);
    expect(back.b4mRound?.number).toBe(round + 1);
  });

  test('MA-093 Siege does not skip a Round when revealed on the last seat', () => {
    let s = nextTurn(makeGame('b4mLeon1', 2), 0);
    expect(s.activeSeat).toBe(1);
    const round = s.b4mRound?.number ?? 1;
    const top = putOnTop(s, 'b4m-ma-093');
    s = top.state;
    const out = applyAction(s, { type: 'explore', seat: 1, weapons: [], exploreCount: 1 });
    const next = startTurn(applyAction(out, { type: 'endTurn', seat: 1 }));

    // The natural wrap and the forced Siege start coincide: exactly one bump.
    expect(next.activeSeat).toBe(0);
    expect(next.b4mRound?.number).toBe(round + 1);
    expect(next.b4mSiege?.buyRound).toBe(round + 1);
    expect(next.b4mSiege?.startRoundTurn).toBeUndefined();
  });

  test('MA-093 Siege Round grants +1 Buy and waives the mandatory Explore', () => {
    const base = makeGame('b4mLeon1');
    const siegeRound = 3;
    const siege = {
      noMandatoryRound: siegeRound,
      buyRound: siegeRound,
      exploreRound: siegeRound + 1,
      doubleMandatoryRound: siegeRound + 1,
    };
    const atSeat1 = (extra: Partial<GameState>) => startTurn({
      ...base,
      activeSeat: 1,
      b4mRound: {
        ...base.b4mRound!,
        number: siegeRound,
        exploredThisTurn: [],
        startTurnNumber: base.turnNumber,
        mandatoryFrom: 3,
      },
      ...extra,
    });

    const plain = atSeat1({});
    const withSiege = atSeat1({ b4mSiege: siege });

    expect(withSiege.seats[1]!.buysLeft).toBe(plain.seats[1]!.buysLeft + 1);
    expect(b4mMustExplore(plain, 1)).toBe(true);
    expect(b4mMustExplore(withSiege, 1)).toBe(false);
  });

  test('MA-093 Siege following Round grants +1 Explore and requires two', () => {
    const base = makeGame('b4mLeon1');
    const doubleRound = 4;
    const siege = {
      noMandatoryRound: 3,
      buyRound: 3,
      exploreRound: doubleRound,
      doubleMandatoryRound: doubleRound,
    };
    const atSeat1 = (extra: Partial<GameState>) => startTurn({
      ...base,
      activeSeat: 1,
      b4mRound: {
        ...base.b4mRound!,
        number: doubleRound,
        exploredThisTurn: [],
        startTurnNumber: base.turnNumber,
        mandatoryFrom: 3,
      },
      ...extra,
    });

    const plain = atSeat1({});
    const withSiege = atSeat1({ b4mSiege: siege });

    expect(withSiege.seats[1]!.exploresLeft).toBe(plain.seats[1]!.exploresLeft + 1);
    expect(b4mMustExplore(withSiege, 1)).toBe(true);
    const once = recordB4mExplore(withSiege, 1);
    expect(b4mMustExplore(once, 1)).toBe(true);
    const twice = recordB4mExplore(once, 1);
    expect(b4mMustExplore(twice, 1)).toBe(false);
  });

  test('MA-092 Enhanced C-Virus attaches, heals to full and blocks Weapons', () => {
    let s = makeGame('b4mChris3');
    const baseMax = s.cardDefs[s.cards[seat0(s).characterInstanceId ?? '']?.cardId ?? '']?.maxHp ?? 80;
    s = {
      ...s,
      seats: s.seats.map(x => (x.seat === 0 ? { ...x, hp: 5, maxHp: 20, downed: false } : x)),
    };
    const top = putOnTop(s, 'b4m-ma-092');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(seat0(out).hp).toBe(baseMax);
    expect(seat0(out).maxHp).toBe(baseMax);
    expect(seat0(out).downed).toBe(false);
    expect(seat0(out).dead).toBe(false);
    expect(seat0(out).b4mCannotUseWeapons).toBe(true);
    expect(seat0(out).attached).toContain(top.id);
    expect(out.removed).not.toContain(top.id);
  });

  test('MA-092 lets a human explorer attach it to another Character', () => {
    let s = makeGame('b4mChris3');
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, controller: 'human' as const } : x)) };
    const targetMax = s.cardDefs[s.cards[s.seats[1]!.characterInstanceId ?? '']?.cardId ?? '']?.maxHp ?? 80;
    s = {
      ...s,
      seats: s.seats.map(x => (x.seat === 1 ? { ...x, hp: 5, maxHp: 20, downed: false } : x)),
    };
    const top = putOnTop(s, 'b4m-ma-092');
    s = top.state;

    const parked = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const prompt = parked.prompts.find(p => p.payload?.kind === 'b4mCvirusTarget');
    expect(prompt).toBeDefined();
    expect(parked.b4mCvirusAsk?.seats).toContain(1);

    const resolved = applyAction(parked, {
      type: 'chooseOption', seat: 0, promptId: prompt!.id, option: prompt!.options.indexOf('1'),
    });
    const target = resolved.seats[1]!;
    expect(target.hp).toBe(targetMax);
    expect(target.maxHp).toBe(targetMax);
    expect(target.b4mCannotUseWeapons).toBe(true);
    expect(target.attached).toContain(top.id);
    expect(seat0(resolved).attached).not.toContain(top.id);
    expect(seat0(resolved).b4mCvirusTargetSeat).toBeUndefined();
  });

  test('MA-092 target choice also works in a multi-Explore', () => {
    let s = makeGame('b4mChris3');
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, controller: 'human' as const, exploresLeft: 2 } : x)) };
    s = putOnTop(s, 'b4m-ma-090').state;
    const top = putOnTop(s, 'b4m-ma-092');
    s = top.state;
    const parked = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 2 });
    const prompt = parked.prompts.find(p => p.payload?.kind === 'b4mCvirusTarget');
    expect(prompt).toBeDefined();
    const resolved = applyAction(parked, {
      type: 'chooseOption', seat: 0, promptId: prompt!.id, option: prompt!.options.indexOf('1'),
    });
    expect(resolved.seats[1]!.attached).toContain(top.id);
    expect(resolved.seats[1]!.b4mCannotUseWeapons).toBe(true);
    expect(seat0(resolved).attached).not.toContain(top.id);
    expect(seat0(resolved).b4mCvirusTargetSeat).toBeUndefined();
  });

  test('MA-097 Twisted Puzzles outside the Crypt: removed, shown cards keep order', () => {
    let s = makeGame('b4mJake2');
    const top = putOnTop(s, 'b4m-ma-097');
    s = top.state;
    const shown = s.mansionDeck.slice(1, 5);

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(out.removed).toContain(top.id);
    expect(out.mansionDeck.slice(0, 4)).toEqual(shown);
  });

  test('MA-087 Run! searches out an Ustanak and parks itself in the Countdown Area', () => {
    let s = makeGame('b4mJake2');
    const found = s.mansionDeck.find(id => (s.cardDefs[s.cards[id]?.cardId ?? '']?.name ?? '').includes('Ustanak'));
    expect(found).toBeDefined();
    const top = putOnTop(s, 'b4m-ma-087');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    const entry = (out.b4mCountdown ?? []).find(e => e.instanceId === top.id);
    expect(entry?.timeCounters).toBe(8);
    expect(out.removed).not.toContain(top.id);
    // The un-Defeated Ustanak drops to the Mansion bottom.
    expect(out.mansionDeck[out.mansionDeck.length - 1]).toBe(found);
    expect(out.b4mCountdown?.some(e => e.instanceId === found)).toBe(false);
  });

  test('MA-095 Rapid Mutation with three Simmons attached: removed without a search', () => {
    let s = makeGame('b4mLeon3');
    const simmons = s.mansionDeck.filter(id => (s.cardDefs[s.cards[id]?.cardId ?? '']?.name ?? '').includes('Simmons')).slice(0, 3);
    expect(simmons.length).toBe(3);
    const cards = { ...s.cards };
    for (const id of simmons) {
      cards[id] = { ...cards[id]!, location: { zone: 'attached', index: 0, seat: 0 } };
    }
    s = {
      ...s,
      cards,
      seats: s.seats.map(x => (x.seat === 0 ? { ...x, attached: [...x.attached, ...simmons] } : x)),
      mansionDeck: s.mansionDeck.filter(id => !simmons.includes(id)),
    };
    const top = putOnTop(s, 'b4m-ma-095');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(out.removed).toContain(top.id);
    expect(out.b4mCountdown?.some(e => e.instanceId === top.id)).toBe(false);
  });

  test('MA-093 Siege offers the end-of-turn Discard into Inventory shuffle', () => {
    const base = makeGame('b4mLeon1');
    const round = base.b4mRound!;
    let s: GameState = {
      ...base,
      activeSeat: 0,
      b4mSiege: {
        noMandatoryRound: round.number,
        buyRound: round.number,
        exploreRound: round.number + 1,
        doubleMandatoryRound: round.number + 1,
      },
    };
    const discardIds: string[] = [];
    let cards = s.cards;
    for (let i = 0; i < 2; i += 1) {
      seq += 1;
      const id = `b4m-ac-001#disc${seq}`;
      cards = { ...cards, [id]: { instanceId: id, cardId: 'b4m-ac-001', location: { zone: 'discard', index: 0, seat: 0 } } };
      discardIds.push(id);
    }
    s = {
      ...s,
      cards,
      seats: s.seats.map(x => (x.seat === 0 ? { ...x, discard: [...x.discard, ...discardIds], playArea: [] } : x)),
    };

    const ending = applyAction(s, { type: 'endTurn', seat: 0 });
    const prompt = ending.prompts.find(p => p.payload?.kind === 'b4mSiegeShuffle');
    expect(prompt).toBeDefined();
    expect(prompt!.options).toEqual(['Shuffle Discard into Inventory', 'Decline']);

    const after = applyAction(ending, {
      type: 'chooseOption',
      seat: 0,
      promptId: prompt!.id,
      option: 0,
    });
    expect(after.seats[0]!.discard).not.toContain(discardIds[0]);
    for (const id of discardIds) {
      expect([...after.seats[0]!.inventory, ...after.seats[0]!.hand]).toContain(id);
    }
    expect(after.activeSeat).not.toBe(0);
  });

  test('MA-093 Siege shuffle can be declined without touching the Discard Pile', () => {
    const base = makeGame('b4mLeon1');
    const round = base.b4mRound!;
    let s: GameState = {
      ...base,
      activeSeat: 0,
      b4mSiege: {
        noMandatoryRound: round.number,
        buyRound: round.number,
        exploreRound: round.number + 1,
        doubleMandatoryRound: round.number + 1,
      },
    };
    seq += 1;
    const id = `b4m-ac-001#decl${seq}`;
    s = {
      ...s,
      cards: { ...s.cards, [id]: { instanceId: id, cardId: 'b4m-ac-001', location: { zone: 'discard', index: 0, seat: 0 } } },
      seats: s.seats.map(x => (x.seat === 0 ? { ...x, discard: [...x.discard, id], playArea: [] } : x)),
    };
    const ending = applyAction(s, { type: 'endTurn', seat: 0 });
    const prompt = ending.prompts.find(p => p.payload?.kind === 'b4mSiegeShuffle')!;
    const after = applyAction(ending, {
      type: 'chooseOption',
      seat: 0,
      promptId: prompt.id,
      option: 1,
    });
    expect(after.seats[0]!.discard).toContain(id);
    expect(after.seats[0]!.inventory).not.toContain(id);
    expect(after.activeSeat).not.toBe(0);
  });

  test('MA-092 Enhanced C-Virus opens a Trash-for-Damage window before the carrier Explores', () => {
    let s = startTurn({ ...makeGame('b4mLeon1'), activeSeat: 0 });
    seq += 1;
    const evId = `b4m-ma-092#cv${seq}`;
    s = {
      ...s,
      cards: { ...s.cards, [evId]: { instanceId: evId, cardId: 'b4m-ma-092', location: { zone: 'attached', index: 0, seat: 0 } } },
      seats: s.seats.map(x => (x.seat === 0
        ? { ...x, attached: [...x.attached, evId], b4mCannotUseWeapons: true, exploresLeft: 2 }
        // Clear other hands so Jake L1's separate pre-Explore window stays shut.
        : { ...x, hand: [] })),
    };
    const before = s.seats[0]!.weaponDamageBonusThisTurn;
    const parked = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(parked.b4mCvirusTrashAsk).toBeDefined();
    const prompt = parked.prompts.find(p => p.payload?.kind === 'b4mCvirusTrash');
    expect(prompt).toBeDefined();
    expect(prompt!.options[0]).toBe('Skip');
    expect(prompt!.options.length).toBeGreaterThan(1);

    const card = prompt!.options[1]!;
    const after = applyAction(parked, {
      type: 'chooseOption',
      seat: 0,
      promptId: prompt!.id,
      option: 1,
    });
    expect(after.removed).not.toContain(card);
    expect(Object.values(after.marketPiles).some(p => p.cards.includes(card))).toBe(true);
    expect(after.seats[0]!.weaponDamageBonusThisTurn).toBe(before + 10);
    expect(after.seats[0]!.hand.includes(card) || after.seats[0]!.playArea.includes(card)).toBe(false);

    const again = after.prompts.find(p => p.payload?.kind === 'b4mCvirusTrash');
    if (again !== undefined) {
      const skipped = applyAction(after, {
        type: 'chooseOption',
        seat: 0,
        promptId: again.id,
        option: 0,
      });
      expect(skipped.prompts.some(p => p.payload?.kind === 'b4mCvirusTrash')).toBe(false);
      expect(skipped.removed).toEqual(after.removed);
    }
  });

  test('MA-092 Enhanced C-Virus window is carrier-only', () => {
    let s = startTurn({ ...makeGame('b4mLeon1'), activeSeat: 0 });
    seq += 1;
    const evId = `b4m-ma-092#cvo${seq}`;
    s = {
      ...s,
      cards: { ...s.cards, [evId]: { instanceId: evId, cardId: 'b4m-ma-092', location: { zone: 'attached', index: 0, seat: 0 } } },
      activeSeat: 1,
      seats: s.seats.map(x => (x.seat === 0
        ? { ...x, attached: [...x.attached, evId], b4mCannotUseWeapons: true }
        : x.seat === 1
          ? { ...x, exploresLeft: 2, hand: [] }
          : { ...x, hand: [] })),
    };
    // Seat 1 explores; the Event is attached to seat 0, so no window.
    const after = applyAction(s, { type: 'explore', seat: 1, weapons: [], exploreCount: 1 });
    expect(after.b4mCvirusTrashAsk).toBeUndefined();
    expect(after.prompts.some(p => p.payload?.kind === 'b4mCvirusTrash')).toBe(false);
  });

  test('MA-086 Mounted Turret enters the Play Area on Reveal', () => {
    let s = startTurn({ ...makeGame('b4mLeon1'), activeSeat: 0 });
    // Clear the hands so Jake L1's other-player Gold window stays shut.
    s = { ...s, seats: s.seats.map(x => ({ ...x, hand: [] })) };
    const top = putOnTop(s, 'b4m-ma-086');
    s = withExplores(top.state, 0, 3);

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(seat0(out).playArea).toContain(top.id);
    expect(seat0(out).hand).not.toContain(top.id);
    expect(out.removed).not.toContain(top.id);
    expect(out.mansionDeck).not.toContain(top.id);
    // It never asks Take / Send to bottom like an ordinary non-Infected card.
    expect(out.prompts.some(p => p.payload?.kind === 'takeOrBottom')).toBe(false);
  });

  test('MA-086 Mounted Turret pays X Ammo and deals X Damage', () => {
    let s = startTurn({ ...makeGame('b4mLeon1'), activeSeat: 0 });
    const target = putOnTop(s, 'b4m-ma-003'); // J'avo Militia (Knife), 10 HP
    s = { ...target.state, seats: target.state.seats.map(x => ({ ...x, hand: [] })) };
    const turret = withPlayAreaCard(s, 0, 'b4m-ma-086');
    s = {
      ...turret.state,
      seats: turret.state.seats.map(x => (x.seat === 0
        ? { ...x, turnAmmo: 50, exploresLeft: 3 }
        : x)),
    };
    const ammoBefore = seat0(s).turnAmmo;

    const out = applyAction(s, {
      type: 'explore',
      seat: 0,
      weapons: [turret.id],
      ammoByWeapon: { [turret.id]: 40 },
      exploreCount: 1,
    });

    // 40 Ammo is both the cost and the Damage: the 10-HP Infected is defeated.
    expect(seat0(out).turnAmmo).toBe(ammoBefore - 40);
    expect(seat0(out).attached).toContain(target.id);
    // Using it does NOT remove it immediately — that happens at end of turn.
    expect(seat0(out).playArea).toContain(turret.id);
    expect(out.removed).not.toContain(turret.id);
  });

  test('MA-086 Mounted Turret is not discarded at end of turn', () => {
    let s = startTurn({ ...makeGame('b4mLeon1'), activeSeat: 0 });
    s = { ...s, seats: s.seats.map(x => ({ ...x, hand: [] })) };
    const turret = withPlayAreaCard(s, 0, 'b4m-ma-086');
    s = turret.state;

    const ended = applyAction(s, { type: 'endTurn', seat: 0 });

    expect(seat0(ended).playArea).toContain(turret.id);
    expect(seat0(ended).discard).not.toContain(turret.id);
    expect(ended.removed).not.toContain(turret.id);
  });

  test('MA-086 Mounted Turret leaves the game at end of the turn it is used', () => {
    let s = startTurn({ ...makeGame('b4mLeon1'), activeSeat: 0 });
    const target = putOnTop(s, 'b4m-ma-001'); // 15 HP, survives 10 Damage
    s = { ...target.state, seats: target.state.seats.map(x => ({ ...x, hand: [] })) };
    const turret = withPlayAreaCard(s, 0, 'b4m-ma-086');
    s = {
      ...turret.state,
      seats: turret.state.seats.map(x => (x.seat === 0
        ? { ...x, turnAmmo: 30, exploresLeft: 3 }
        : x)),
    };

    const explored = applyAction(s, {
      type: 'explore',
      seat: 0,
      weapons: [turret.id],
      ammoByWeapon: { [turret.id]: 10 },
      exploreCount: 1,
    });
    expect(seat0(explored).playArea).toContain(turret.id);

    const ended = applyAction(explored, { type: 'endTurn', seat: 0 });
    expect(ended.removed).toContain(turret.id);
    expect(seat0(ended).playArea).not.toContain(turret.id);
    expect(seat0(ended).discard).not.toContain(turret.id);
  });

  test('MA-086 Mounted Turret leaves the game if its user ends the turn downed', () => {
    let s = startTurn({ ...makeGame('b4mLeon1'), activeSeat: 0 });
    const target = putOnTop(s, 'b4m-ma-001');
    s = { ...target.state, seats: target.state.seats.map(x => ({ ...x, hand: [] })) };
    const turret = withPlayAreaCard(s, 0, 'b4m-ma-086');
    s = {
      ...turret.state,
      seats: turret.state.seats.map(x => (x.seat === 0
        ? { ...x, turnAmmo: 30, exploresLeft: 3 }
        : x)),
    };

    const explored = applyAction(s, {
      type: 'explore',
      seat: 0,
      weapons: [turret.id],
      ammoByWeapon: { [turret.id]: 10 },
      exploreCount: 1,
    });
    const downed = {
      ...explored,
      seats: explored.seats.map(x => (x.seat === 0 ? { ...x, downed: true, hp: 0 } : x)),
    };

    const ended = applyAction(downed, { type: 'endTurn', seat: 0 });
    expect(ended.removed).toContain(turret.id);
    expect(seat0(ended).playArea).not.toContain(turret.id);
    expect(seat0(ended).discard).not.toContain(turret.id);
  });

  test('MA-086 Mounted Turret joins a multi-Explore and still enters the Play Area', () => {
    let s = startTurn({ ...makeGame('b4mLeon1'), activeSeat: 0 });
    s = { ...s, seats: s.seats.map(x => ({ ...x, hand: [] })) };
    const turret = putOnTop(s, 'b4m-ma-086');
    const target = putOnTop(turret.state, 'b4m-ma-003');
    s = withExplores(target.state, 0, 3);

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 2 });

    expect(seat0(out).playArea).toContain(turret.id);
    expect(out.removed).not.toContain(turret.id);
    expect(out.mansionDeck).not.toContain(turret.id);
  });
});
