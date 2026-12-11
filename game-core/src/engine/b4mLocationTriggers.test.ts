import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { applyAction } from './actions';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import { b4mClearCountdown, b4mLocationBattleEffects, b4mSameGroup, b4mTurnStart, moveB4mCardToCountdown, revealB4mLocation } from './backForMore';
import type { GameState, PlayerState } from '../types';

/**
 * Back For More Location battle triggers (B4M p.30-43): on-Defeat and
 * on-Not-Defeated effects for the Infected an Explore revealed from the
 * Mansion. Setup / replacement-time Location effects are covered elsewhere.
 */

function makeGame(id: ScenarioId = 'b4mJake1', controller: 'human' | 'bot' = 'bot'): GameState {
  const def = b4mScenario(id);
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    {
      seed: 1,
      players: Array.from({ length: 2 }, (_, i) => ({
        name: `P${i + 1}`,
        controller,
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

/** Register a fresh card instance in the Mansion deck. */
function addMansionCard(state: GameState, cardId: string): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#trig${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } } },
      mansionDeck: [id, ...state.mansionDeck],
    },
  };
}

/** Register a fresh card instance in the side pile. */
function addSideCard(state: GameState, cardId: string): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#trig${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'supply', index: 0 } } },
      supply: [...(state.supply ?? []), id],
      b4mMansion: state.b4mMansion === undefined
        ? undefined
        : { ...state.b4mMansion, side: [...state.b4mMansion.side, id] },
    },
  };
}

/** Register a fresh card instance in the seat's hand. */
let handSeq = 0;
function giveCard(state: GameState, seat: number, cardId: string): { state: GameState; id: string } {
  handSeq += 1;
  const id = `${cardId}#trigHand${handSeq}`;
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

/** Attach an Infected trophy to a seat (as if it was just Defeated). */
function attachInfected(state: GameState, seat: number, cardId: string): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#trigTrophy${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'attached', index: 0, seat } } },
      seats: state.seats.map(s => (s.seat === seat ? { ...s, attached: [...s.attached, id] } : s)),
    },
  };
}

function withLocation(state: GameState, cardId: string): GameState {
  return {
    ...state,
    b4mActiveLocation: { instanceId: `${cardId}#active`, cardId, counters: {} },
  };
}

/** Move an activated Explore's reveal into the Countdown Area. */
function countdownOf(state: GameState, id: string) {
  return (state.b4mCountdown ?? []).find(e => e.instanceId === id);
}

describe('Back For More — Location battle triggers', () => {
  test('LO-005: a not-Defeated Rasklapanje goes to Countdown (4, or 3 when occupied)', () => {
    let s = withLocation(makeGame(), 'b4m-lo-005');
    const first = addMansionCard(s, 'b4m-ma-043'); // Rasklapanje
    s = first.state;
    const second = addMansionCard(s, 'b4m-ma-040'); // Rasklapanje (Hands)
    s = second.state;

    let out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [first.id],
      defeatedInfectedIds: [],
    });
    expect(countdownOf(out, first.id)?.timeCounters).toBe(4);
    expect(out.mansionDeck).not.toContain(first.id);

    out = b4mLocationBattleEffects(out, {
      exploringSeat: 0,
      revealedInfectedIds: [second.id],
      defeatedInfectedIds: [],
    });
    expect(countdownOf(out, second.id)?.timeCounters).toBe(3);
  });

  test('LO-005 does nothing when the Rasklapanje was Defeated', () => {
    let s = withLocation(makeGame(), 'b4m-lo-005');
    const r = addMansionCard(s, 'b4m-ma-067');
    s = r.state;
    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [r.id],
      defeatedInfectedIds: [r.id],
    });
    expect(out.b4mCountdown ?? []).toHaveLength(0);
  });

  test('LO-013: a not-Defeated Zombie gets Decorations+1 Time Counters', () => {
    let s = withLocation(makeGame(), 'b4m-lo-013');
    const z = addMansionCard(s, 'b4m-ma-060'); // C-Virus Zombie, Decorations ?
    s = z.state;
    const decorations = s.cardDefs['b4m-ma-060']?.decorations ?? 0;
    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [z.id],
      defeatedInfectedIds: [],
    });
    expect(countdownOf(out, z.id)?.timeCounters).toBe(decorations + 1);
  });

  test('LO-013: a Defeated Shrieker removes every Countdown Infected from the game', () => {
    let s = withLocation(makeGame(), 'b4m-lo-013');
    const zombie = addMansionCard(s, 'b4m-ma-060');
    s = zombie.state;
    const shrieker = addMansionCard(s, 'b4m-ma-069');
    s = shrieker.state;
    s = moveB4mCardToCountdown(s, zombie.id, 3);
    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [shrieker.id],
      defeatedInfectedIds: [shrieker.id],
    });
    expect(out.b4mCountdown ?? []).toHaveLength(0);
    expect(out.removed).toContain(zombie.id);
    // A cleared Countdown card must not linger in the shared `supply` list.
    expect(out.supply ?? []).not.toContain(zombie.id);
  });

  test('LO-015: a not-Defeated Shrieker arms the next-turn Zombie +10 Damage', () => {
    let s = withLocation(makeGame(), 'b4m-lo-015');
    const shrieker = addMansionCard(s, 'b4m-ma-069');
    s = shrieker.state;
    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [shrieker.id],
      defeatedInfectedIds: [],
    });
    expect(out.b4mZombieAttackBonusUntilTurn).toBe(s.turnNumber + 1);
  });

  test('LO-020: a not-Defeated Napad (Complete Mutation) goes to Countdown 4', () => {
    let s = withLocation(makeGame(), 'b4m-lo-020');
    const napad = addMansionCard(s, 'b4m-ma-037cm');
    s = napad.state;
    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [napad.id],
      defeatedInfectedIds: [],
    });
    expect(countdownOf(out, napad.id)?.timeCounters).toBe(4);
  });

  test('LO-021: a not-Defeated Zombie gives the Exploring Player 2 Ammo x10', () => {
    let s = withLocation(makeGame(), 'b4m-lo-021');
    const z = addMansionCard(s, 'b4m-ma-060');
    s = z.state;
    const before = (s.seats[0] as PlayerState).discard.length;
    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [z.id],
      defeatedInfectedIds: [],
    });
    const discard = (out.seats[0] as PlayerState).discard;
    expect(discard.length).toBe(before + 2);
    expect(discard.slice(-2).every(id => out.cards[id]?.cardId === 'b4m-am-001')).toBe(true);
  });

  test('LO-021: no Ammo when the Zombie was Defeated', () => {
    let s = withLocation(makeGame(), 'b4m-lo-021');
    const z = addMansionCard(s, 'b4m-ma-060');
    s = z.state;
    const before = (s.seats[0] as PlayerState).discard.length;
    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [z.id],
      defeatedInfectedIds: [z.id],
    });
    expect((out.seats[0] as PlayerState).discard.length).toBe(before);
  });

  test("LO-021: a Defeated J'avo offers an optional discard trash", () => {
    let s = withLocation(makeGame(), 'b4m-lo-021');
    seq += 1;
    const discarded = `b4m-we-001#trigTrash${seq}`;
    s = {
      ...s,
      cards: {
        ...s.cards,
        [discarded]: { instanceId: discarded, cardId: 'b4m-we-001', location: { zone: 'discard', index: 0, seat: 0 } },
      },
      seats: s.seats.map(x => (x.seat === 0 ? { ...x, discard: [...x.discard, discarded] } : x)),
    };
    const javo = addMansionCard(s, 'b4m-ma-010'); // J'avo Gangster (Stun Rod)
    s = javo.state;

    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [javo.id],
      defeatedInfectedIds: [javo.id],
    });
    const prompt = out.prompts.find(p => p.payload?.kind === 'b4mDiscardTrash');
    expect(prompt).toBeDefined();
    expect(prompt!.options).toContain(discarded);

    const answered = applyAction(out, {
      type: 'chooseOption',
      seat: 0,
      promptId: prompt!.id,
      option: prompt!.options.indexOf(discarded),
    });
    expect(answered.removed).not.toContain(discarded);
    expect(Object.values(answered.marketPiles).some(p => p.cards.includes(discarded))).toBe(true);
    expect((answered.seats[0] as PlayerState).discard).not.toContain(discarded);
    expect((answered.seats[0] as PlayerState).hand).not.toContain(discarded);
  });

  test('LO-023: setup splits the Players into 2 groups and Assist cannot cross them', () => {
    const s = makeGame('b4mAda3');
    expect(s.b4mActiveLocation?.cardId).toBe('b4m-lo-023');
    expect(s.b4mGroups).toEqual([[0], [1]]);
    expect(b4mSameGroup(s, 0, 1)).toBe(false);
    expect(b4mSameGroup(s, 0, 0)).toBe(true);

    // A 4-Player table splits 2-2 in seat order.
    const four: GameState = { ...s, b4mGroups: [[0, 1], [2, 3]] };
    expect(b4mSameGroup(four, 1, 2)).toBe(false);
    expect(b4mSameGroup(four, 2, 3)).toBe(true);
    // No groups means one team (all other B4M Chapters).
    expect(b4mSameGroup(makeGame('b4mJake1'), 0, 1)).toBe(true);
  });

  test('LO-022: the first not-Defeated Ubistvo brings Run! out of the side pile', () => {
    let s = withLocation(makeGame('b4mAda2'), 'b4m-lo-022');
    const ubistvo = addMansionCard(s, 'b4m-ma-080');
    s = ubistvo.state;
    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [ubistvo.id],
      defeatedInfectedIds: [],
    });
    const run = (out.b4mCountdown ?? []).find(e => e.cardId === 'b4m-ma-087');
    expect(run?.timeCounters).toBe(8);
    // Moved off the side pile: the trigger cannot fire a second time.
    const again = b4mLocationBattleEffects(
      { ...out, b4mCountdown: [] },
      { exploringSeat: 0, revealedInfectedIds: [], defeatedInfectedIds: [] },
    );
    expect(again.b4mCountdown ?? []).toHaveLength(0);
  });

  test('LO-008/010/011: a Defeated J\'avo can pull a random Complete Mutation into Countdown 4', () => {
    for (const [location, maxDie] of [['b4m-lo-008', 1], ['b4m-lo-010', 2], ['b4m-lo-011', 2], ['b4m-lo-023', 2]] as const) {
      let triggered = false;
      for (let seed = 1; seed <= 48 && !triggered; seed += 1) {
        let s = withLocation({ ...makeGame(), rngState: seed }, location);
        const javo = addMansionCard(s, 'b4m-ma-010'); // J'avo
        s = javo.state;
        const cm = addSideCard(s, 'b4m-ma-036cm'); // spare Complete Mutation
        s = cm.state;
        const out = b4mLocationBattleEffects(s, {
          exploringSeat: 0,
          revealedInfectedIds: [javo.id],
          defeatedInfectedIds: [javo.id],
        });
        const entry = (out.b4mCountdown ?? [])[0];
        if (entry !== undefined) {
          triggered = true;
          expect(out.cardDefs[entry.cardId]?.name).toContain('Complete Mutation');
          expect(entry.timeCounters).toBe(4);
        }
      }
      expect(triggered).toBe(true);
      // The threshold is at least 1 in 6: just sanity-check the configuration.
      expect(maxDie).toBeGreaterThanOrEqual(1);
    }
  });

  test('LO-007: a revealed J\'avo Mutation gets +5 Health per J\'avo Militia attached to the explorer', () => {
    const base = makeGame('b4mChris1', 'bot');
    expect(base.b4mActiveLocation?.cardId).toBe('b4m-lo-007');

    const exploreWith = (militiaCount: number) => {
      let s = base;
      for (let i = 0; i < militiaCount; i += 1) {
        const trophy = attachInfected(s, 0, 'b4m-ma-003'); // J'avo Militia trophy
        s = trophy.state;
      }
      const target = addMansionCard(s, 'b4m-ma-019'); // N.U. Noga-Oklop (J'avo Mutation) HP 30
      s = target.state;
      s = {
        ...s,
        seats: s.seats.map(p => (p.seat === 0 ? { ...p, weaponDamageBonusThisTurn: 35, exploresLeft: 5 } : p)),
      };
      return { s, targetId: target.id };
    };

    // 35 Damage beats the printed 30 HP with no Militia attached.
    const bare = exploreWith(0);
    const bareOut = applyAction(bare.s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect((bareOut.seats[0] as PlayerState).attached).toContain(bare.targetId);

    // Two Militia trophies raise it to 40 HP, so 35 Damage no longer Defeats it.
    const buffed = exploreWith(2);
    const buffedOut = applyAction(buffed.s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect((buffedOut.seats[0] as PlayerState).attached).not.toContain(buffed.targetId);
  });

  test('LO-001: an Ogroman revealed by an Explore is diverted to Countdown 4, not battled', () => {
    let s = makeGame('b4mJake1', 'bot');
    expect(s.b4mActiveLocation?.cardId).toBe('b4m-lo-001');
    const o = addMansionCard(s, 'b4m-ma-008'); // Ogroman HP 50 / Attack 40
    s = o.state;
    const weak = addMansionCard(s, 'b4m-ma-003'); // J'avo Militia HP 10 / Attack 10
    s = weak.state;
    s = { ...s, seats: s.seats.map(p => (p.seat === 0 ? { ...p, exploresLeft: 5 } : p)) };
    const startHp = (s.seats[0] as PlayerState).hp;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 2 });
    // Ogroman never joined the battle (it would have attacked for 40).
    expect((out.seats[0] as PlayerState).attached).not.toContain(o.id);
    expect((out.seats[0] as PlayerState).hp).toBe(startHp - 10);
    expect(countdownOf(out, o.id)?.timeCounters).toBe(4);
    expect(out.mansionDeck).not.toContain(o.id);
  });

  test('clearing the Countdown Area also removes the card from `supply`', () => {
    let s = withLocation(makeGame(), 'b4m-lo-005');
    const r = addMansionCard(s, 'b4m-ma-043');
    s = r.state;
    s = moveB4mCardToCountdown(s, r.id, 4);
    expect(s.supply ?? []).toContain(r.id);
    const cleared = b4mClearCountdown(s, [r.id]);
    expect(cleared.b4mCountdown ?? []).toHaveLength(0);
    expect(cleared.supply ?? []).not.toContain(r.id);
  });

  test('a parked Assist Explore does not fire the Location trigger before it resolves', () => {
    let s = withLocation(makeGame('b4mJake1', 'human'), 'b4m-lo-005');
    const weapon = giveCard(s, 0, 'b4m-we-016');
    s = weapon.state;
    const assist = giveCard(s, 1, 'b4m-we-016');
    s = assist.state;
    const rask = addMansionCard(s, 'b4m-ma-043');
    s = rask.state;
    s = { ...s, seats: s.seats.map(p => (p.seat === 0 ? { ...p, exploresLeft: 5, hp: 100, maxHp: 100 } : p)) };

    const parked = applyAction(s, { type: 'explore', seat: 0, weapons: [weapon.id], exploreCount: 1 });
    expect(parked.b4mAssistAsk).toBeDefined();
    // The Rasklapanje is only paused on: it must not enter the Countdown yet.
    expect(parked.b4mCountdown ?? []).toHaveLength(0);

    const prompt = parked.prompts.find(p => p.payload?.kind === 'b4mAssist');
    expect(prompt).toBeDefined();
    const resolved = applyAction(parked, {
      type: 'chooseOption',
      seat: prompt!.seat,
      promptId: prompt!.id,
      option: prompt!.options.indexOf('Decline'),
    });
    // Declined: the Explore resolves and the not-Defeated trigger now fires.
    expect(countdownOf(resolved, rask.id)?.timeCounters).toBe(4);
  });

  test('LO-016: the Flooded Caves get a Flood Counter on reveal and each round', () => {
    let s = makeGame();
    const locId = 'b4m-lo-016#floodTest';
    s = {
      ...s,
      cards: { ...s.cards, [locId]: { instanceId: locId, cardId: 'b4m-lo-016', location: { zone: 'mansionDeck', index: 0 } } },
      b4mMansion: s.b4mMansion === undefined ? undefined : { ...s.b4mMansion, locationB: locId },
    };
    s = revealB4mLocation(s, locId);
    expect(s.b4mActiveLocation?.cardId).toBe('b4m-lo-016');
    expect(s.b4mActiveLocation?.counters.flood).toBe(1);

    // Wrap back to the first seat twice to cross two round boundaries.
    const seats = s.seats.length;
    let turn = s;
    for (let i = 0; i < seats; i += 1) {
      turn = { ...turn, activeSeat: (turn.activeSeat + 1) % seats, turnNumber: turn.turnNumber + 1 };
    }
    const wrapped = b4mTurnStart(turn);
    expect(wrapped.b4mActiveLocation?.counters.flood).toBe(2);
  });

  test('LO-017: a Defeated Rasklapanje shuffles the largest Resource pile', () => {
    let s = withLocation(makeGame(), 'b4m-lo-017');
    const rask = addMansionCard(s, 'b4m-ma-043'); // Rasklapanje
    s = rask.state;
    const pileId = Object.keys(s.marketPiles).sort((a, b) =>
      (s.marketPiles[b]?.cards.length ?? 0) - (s.marketPiles[a]?.cards.length ?? 0)
      || a.localeCompare(b))[0]!;
    const before = [...s.marketPiles[pileId]!.cards];
    const rngBefore = s.rngState;

    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [rask.id],
      defeatedInfectedIds: [rask.id],
    });

    expect(out.rngState).not.toBe(rngBefore);
    expect([...out.marketPiles[pileId]!.cards].sort()).toEqual([...before].sort());
  });
});