import { describe, expect, test } from 'vitest';
import { setup, checkWinBase, startTurn } from './game';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import { b4mLocationBattleEffects, b4mSeedCivilians, revealB4mLocation } from './backForMore';
import type { GameState, PlayerState } from '../types';

/**
 * Back For More civilian Locations (B4M p.36):
 *
 * - LO-009 Lanshiang - Tower Blocks: 4 Civilians at setup, all Defeated = every
 *   Player loses, a surviving Infected deals 10 to a Civilian, a Defeated
 *   Noga-Trchanje rescues one, and the next Location pays +10 Gold per rescue.
 * - LO-014 Tall Oaks - Cathedral: 4 Civilians on reveal, a surviving Infected
 *   deals 10 to a Civilian, a dead Civilian makes every Player bottom an
 *   attached Infected, and a surviving Lepotica shuttles a Viral Gas Cloud
 *   into the Mansion once per game.
 */

function makeGame(id: ScenarioId = 'b4mChris2', controller: 'human' | 'bot' = 'bot'): GameState {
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
  const id = `${cardId}#civ${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } } },
      mansionDeck: [id, ...state.mansionDeck],
    },
  };
}

/** Attach an Infected trophy to a seat (as if it was just Defeated). */
function attachInfected(state: GameState, seat: number, cardId: string): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#civTrophy${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'attached', index: 0, seat } } },
      seats: state.seats.map(s => (s.seat === seat ? { ...s, attached: [...s.attached, id] } : s)),
    },
  };
}

/** Reveal the face-down Location B. */
function revealLocationB(state: GameState): GameState {
  const id = state.b4mMansion?.locationB;
  if (id === undefined) throw new Error('no Location B');
  return revealB4mLocation(state, id);
}

function civiliansOf(state: GameState) {
  return state.b4mCivilians ?? [];
}

describe('Back For More — civilian Locations (LO-009 / LO-014)', () => {
  test('LO-009 places 4 Civilians at setup', () => {
    const s = makeGame('b4mChris2');
    expect(s.b4mActiveLocation?.cardId).toBe('b4m-lo-009');
    const civs = civiliansOf(s);
    expect(civs).toHaveLength(4);
    expect(civs.every(c => c.hp === 50 && !c.rescued)).toBe(true);
    expect(civs.every(c => c.locationInstanceId === s.b4mActiveLocation!.instanceId)).toBe(true);
    expect(civs.map(c => c.sourceCardId).sort()).toEqual([
      'b4m-ch-024', 'b4m-ch-024', 'b4m-ch-025', 'b4m-ch-025',
    ]);
  });

  test('LO-014 places 4 Civilians when Revealed', () => {
    const s = makeGame('b4mLeon1');
    expect(civiliansOf(s)).toHaveLength(0);
    const revealed = revealLocationB(s);
    expect(revealed.b4mActiveLocation?.cardId).toBe('b4m-lo-014');
    expect(civiliansOf(revealed)).toHaveLength(4);
    // Revealing twice must not double the civilians.
    expect(civiliansOf(b4mSeedCivilians(revealed, revealed.b4mActiveLocation!.instanceId))).toHaveLength(4);
  });

  test('a surviving Infected deals 10 to the lowest-Health Civilian', () => {
    let s = makeGame('b4mChris2');
    // Make one Civilian the obvious target.
    s = { ...s, b4mCivilians: civiliansOf(s).map((c, i) => (i === 2 ? { ...c, hp: 30 } : c)) };
    const javo = addMansionCard(s, 'b4m-ma-010');
    s = javo.state;

    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [javo.id],
      defeatedInfectedIds: [],
    });
    const civs = civiliansOf(out);
    expect(civs[2]!.hp).toBe(20);
    expect(civs.filter(c => c.hp === 50)).toHaveLength(3);
  });

  test('LO-009: all Civilians Defeated loses the Chapter', () => {
    let s = makeGame('b4mChris2');
    expect(checkWinBase(s).gameOver).toBe(false);
    // Three already dead, the last one on its final 10 Health.
    s = { ...s, b4mCivilians: civiliansOf(s).map((c, i) => ({ ...c, hp: i < 3 ? 0 : 10 })) };
    const javo = addMansionCard(s, 'b4m-ma-010');
    s = javo.state;

    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [javo.id],
      defeatedInfectedIds: [],
    });
    expect(civiliansOf(out).every(c => c.hp <= 0)).toBe(true);
    expect(checkWinBase(out)).toMatchObject({ gameOver: true, winners: [], endReason: 'coopPermanentDefeat' });
  });

  test('LO-009: a Defeated Noga-Trchanje rescues a Civilian, and the next Location pays +10 Gold each', () => {
    let s = makeGame('b4mChris2');
    const noga = addMansionCard(s, 'b4m-ma-030jm'); // Noga-Trchanje (JM)
    s = noga.state;
    const rescued = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [noga.id],
      defeatedInfectedIds: [noga.id],
    });
    expect(civiliansOf(rescued).filter(c => c.rescued)).toHaveLength(1);

    // Two rescues before the next Location is Revealed.
    const twoRescued: GameState = {
      ...rescued,
      b4mCivilians: civiliansOf(rescued).map((c, i) => (i === 1 ? { ...c, rescued: true } : c)),
    };
    const replaced = revealLocationB(twoRescued);
    expect(civiliansOf(replaced)).toHaveLength(0);
    expect(replaced.seats.every(seat => seat.bonusGoldAtTurnStart === 20)).toBe(true);

    // The banked Gold lands on the seat's next turn, then is consumed.
    const started = startTurn(replaced);
    expect((started.seats[0] as PlayerState).turnGold).toBe(20);
    expect((started.seats[0] as PlayerState).bonusGoldAtTurnStart).toBeUndefined();
  });

  test('LO-014: a defeated Civilian bottoms one attached Infected per Player', () => {
    let s = makeGame('b4mLeon1');
    s = revealLocationB(s);
    const trophy0 = attachInfected(s, 0, 'b4m-ma-003');
    s = trophy0.state;
    const trophy1 = attachInfected(s, 1, 'b4m-ma-003');
    s = trophy1.state;
    // The next hit defeats a Civilian.
    s = { ...s, b4mCivilians: civiliansOf(s).map((c, i) => (i === 0 ? { ...c, hp: 10 } : c)) };
    const zombie = addMansionCard(s, 'b4m-ma-058'); // C-Virus Zombie Dog
    s = zombie.state;

    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [zombie.id],
      defeatedInfectedIds: [],
    });
    expect(out.seats[0]!.attached).not.toContain(trophy0.id);
    expect(out.seats[1]!.attached).not.toContain(trophy1.id);
    expect(out.mansionDeck.slice(-2).sort()).toEqual([trophy0.id, trophy1.id].sort());
    expect(out.cards[trophy0.id]!.location.zone).toBe('mansionDeck');
  });

  test('LO-014: a surviving Lepotica shuttles Viral Gas Cloud into the Mansion once per game', () => {
    let s = makeGame('b4mLeon1');
    s = revealLocationB(s);
    const vgc = (s.b4mMansion?.side ?? []).find(id => s.cardDefs[s.cards[id]?.cardId ?? '']?.name === 'Viral Gas Cloud');
    expect(vgc).toBeDefined();
    const lepotica = addMansionCard(s, 'b4m-ma-074');
    s = lepotica.state;

    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [lepotica.id],
      defeatedInfectedIds: [],
    });
    expect(out.mansionDeck).toContain(vgc);
    expect(out.b4mMansion?.side ?? []).not.toContain(vgc);
    expect(out.supply ?? []).not.toContain(vgc);

    // Second surviving Lepotica: the card already left the Side pile, so the
    // once-per-game trigger cannot fire again.
    const again = b4mLocationBattleEffects(out, {
      exploringSeat: 0,
      revealedInfectedIds: [lepotica.id],
      defeatedInfectedIds: [],
    });
    expect(again.mansionDeck.filter(id => id === vgc)).toHaveLength(1);
  });
});