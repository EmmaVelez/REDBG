/**
 * Back For More — Mercenary Mode (B4M p.24-25).
 *
 * Mercenary Mode plays like Classic except:
 *   - The Mansion is a Classic setup plus 2 Combo Bonus and the three Time
 *     Bonus Events.
 *   - The table starts with 7 turns per Player (15 solo), plus Time Bonus.
 *   - Defeated Infected go to their Team's Combo Pile instead of attaching.
 *     At the end of every Round the pile scores
 *     `Σ printed Decorations × number of cards` and the Infected attach.
 *   - A Character at 0 Health is out; a Team whose Characters are all out
 *     loses. Defeating a BOSS does not end a solo game.
 *
 * Kept in its own module so the Co-Op campaign bookkeeping stays separate.
 */

import type {
  B4mMercenaryState,
  B4mMercenaryTeam,
  CardDef,
  GameState,
  Prompt,
} from '../types';
import { b4mCampaignSkillActive } from './campaignSkills';
import { decorationDelta } from './mercenaries';

/** MA-098 Combo Bonus: +1 Explore, joins the Team's Combo Pile. */
export const B4M_COMBO_BONUS_ID = 'b4m-ma-098';

/** Time Bonus Events: how many turns each one can add. */
export const B4M_TIME_BONUS: Readonly<Record<string, number>> = {
  'b4m-ma-099': 1,
  'b4m-ma-100': 2,
  'b4m-ma-101': 3,
};

/** Printed turns for a table: 7 per Player, or 15 when playing solo. */
export function b4mMercenaryStartingTurns(players: number): number {
  return players <= 1 ? 15 : 7 * players;
}

/** Teams are fixed at setup: 2v2 at four Players, otherwise every seat is its
 *  own team (1v1 / 1v1v1). */
function b4mTeamsFor(playerCount: number): number[][] {
  if (playerCount === 4) return [[0, 1], [2, 3]];
  return Array.from({ length: playerCount }, (_, i) => [i]);
}

export function b4mMercenarySetup(playerCount: number): B4mMercenaryState {
  const initialTurns = b4mMercenaryStartingTurns(playerCount);
  return {
    teams: b4mTeamsFor(playerCount).map(seats => ({ seats, comboPile: [], score: 0, defeatedThisRound: false })),
    turnsRemaining: initialTurns,
    initialTurns,
    bonusTurns: 0,
  };
}

export function b4mMercenaryTeamForSeat(
  state: GameState,
  seat: number,
): B4mMercenaryTeam | undefined {
  return state.b4mMercenary?.teams.find(team => team.seats.includes(seat));
}

/** The cardId of a Time Bonus Event, or undefined for any other card. */
export function b4mTimeBonusAmount(cardId: string | undefined): number | undefined {
  return cardId === undefined ? undefined : B4M_TIME_BONUS[cardId];
}

function b4mCardDef(state: GameState, instanceId: string): CardDef | undefined {
  const inst = state.cards[instanceId];
  return inst === undefined ? undefined : state.cardDefs[inst.cardId];
}

/** Read-only helper used by the client/score routes. */
export function b4mMercenaryScore(state: GameState, seat: number): number {
  return b4mMercenaryTeamForSeat(state, seat)?.score ?? 0;
}

/**
 * Add cards to a Team's Combo Pile. This is where a defeated Infected goes in
 * Mercenary Mode (instead of attaching), and where MA-098 lands on reveal.
 */
export function b4mMercenaryAddToCombo(
  state: GameState,
  seat: number,
  instanceIds: readonly string[],
): GameState {
  const merc = state.b4mMercenary;
  if (merc === undefined || instanceIds.length === 0) return state;
  const teamIndex = merc.teams.findIndex(team => team.seats.includes(seat));
  if (teamIndex === -1) return state;
  const infected = instanceIds.some(id => b4mCardDef(state, id)?.type === 'infected');
  // Mark the cards as "on the table" rather than still at the top of a deck.
  const cards = { ...state.cards };
  for (const id of instanceIds) {
    const inst = cards[id];
    if (inst !== undefined) cards[id] = { ...inst, location: { zone: 'supply', index: 0 } };
  }
  return {
    ...state,
    cards,
    b4mMercenary: {
      ...merc,
      teams: merc.teams.map((team, i) => (i === teamIndex
        ? { ...team, comboPile: [...team.comboPile, ...instanceIds], defeatedThisRound: team.defeatedThisRound || infected }
        : team)),
    },
  };
}

/**
 * Move newly Defeated Infected out of the trophy rows and into their Team's
 * Combo Pile, reversing the Decorations the normal defeat path added.
 *
 * The engine is shared with Classic / Co-Op, so this runs once at the end of
 * every action: it diffs the attached rows against the pre-action state (the
 * same diff the Location triggers use) and only redirects cards that really
 * joined a trophy row during this action.
 */
export function b4mMercenaryCollectDefeated(
  state: GameState,
  defeatedInfectedIds: readonly string[],
): GameState {
  const merc = state.b4mMercenary;
  if (merc === undefined || defeatedInfectedIds.length === 0) return state;
  const defeated = new Set(defeatedInfectedIds);
  if (defeated.size === 0) return state;
  let next = state;
  for (const player of state.seats) {
    const removed = player.attached.filter(id => defeated.has(id));
    if (removed.length === 0) continue;
    const kept = player.attached.filter(id => !defeated.has(id));
    // Reverse exactly what `decorationDelta` added when the trophies attached
    // (this keeps MA-077's "worth 0 by itself" rule intact).
    const decorations = Math.max(0, player.decorations + decorationDelta(state, player.attached, kept));
    next = {
      ...next,
      seats: next.seats.map(s => (s.seat === player.seat
        ? { ...s, attached: kept, decorations }
        : s)),
    };
    next = b4mMercenaryAddToCombo(next, player.seat, removed);
  }
  return next;
}

export interface B4mMercenaryRevealFx {
  /** MA-098 Combo Bonus cards to add to the Team's Combo Pile. */
  readonly comboIds: readonly string[];
  /** Time Bonus cards to remove from the game. */
  readonly timeBonusIds: readonly string[];
  /** Extra Explores granted by the revealed bonus Events. */
  readonly extraExplores: number;
  /** "Give Players N extra turns?" prompts to raise. */
  readonly prompts: readonly Prompt[];
}

/**
 * Resolve the Mercenary Mode bonus Events revealed by an Explore:
 *   - MA-098 Combo Bonus: +1 Explore, joins the Team's Combo.
 *   - MA-099/100/101 Time Bonus: +1 Explore, optional extra turns, removed.
 *
 * Called by both the single- and multi-Explore paths so the behaviour does not
 * drift. Returns empty data outside Mercenary Mode.
 */
export function b4mMercenaryRevealFx(
  state: GameState,
  seat: number,
  revealedIds: readonly string[],
): B4mMercenaryRevealFx {
  if (state.b4mMercenary === undefined) {
    return { comboIds: [], timeBonusIds: [], extraExplores: 0, prompts: [] };
  }
  const comboIds: string[] = [];
  const timeBonusIds: string[] = [];
  const prompts: Prompt[] = [];
  for (const id of revealedIds) {
    const def = b4mCardDef(state, id);
    if (def === undefined || def.type !== 'event') continue;
    if (def.id === B4M_COMBO_BONUS_ID) {
      comboIds.push(id);
      continue;
    }
    const amount = b4mTimeBonusAmount(def.id);
    if (amount !== undefined) {
      timeBonusIds.push(id);
      prompts.push(b4mTimeBonusPrompt(state, seat, id, amount));
    }
  }
  return {
    comboIds,
    timeBonusIds,
    extraExplores: comboIds.length + timeBonusIds.length,
    prompts,
  };
}

/** The Combo Pile's current value at the end of a Round. */
export function b4mMercenaryComboValue(
  state: GameState,
  team: B4mMercenaryTeam,
): number {
  if (team.comboPile.length === 0) return 0;
  const printed = team.comboPile.reduce(
    (sum, id) => sum + (b4mCardDef(state, id)?.decorations ?? 0),
    0,
  );
  // "sum the printed Decorations on the Combo Pile × the number of cards in it"
  const base = printed * team.comboPile.length;
  // MA-098: "+1 Decoration for each Infected in your Team's Combo."
  const hasComboBonus = team.comboPile.some(id => b4mCardDef(state, id)?.id === B4M_COMBO_BONUS_ID);
  if (!hasComboBonus) return base;
  const infected = team.comboPile.filter(id => b4mCardDef(state, id)?.type === 'infected').length;
  return base + infected;
}

/**
 * End-of-Round combo scoring. Every Team's Combo Pile is scored, then the
 * Infected attach to the Team's Characters (round-robin in seat order) and the
 * Combo Bonus cards are removed from the game.
 */
export function b4mMercenaryScoreRound(state: GameState): GameState {
  const merc = state.b4mMercenary;
  if (merc === undefined || merc.teams.every(team => team.comboPile.length === 0)) return state;

  let cards = { ...state.cards };
  let removed = state.removed;
  let seats = state.seats;

  const teams = merc.teams.map(team => {
    if (team.comboPile.length === 0) {
      return { ...team, defeatedThisRound: false };
    }
    // "To keep a combo going, the Team must Defeat an Infected every round."
    // A Round with no kill ends the combo: the Infected still attach, but the
    // pile scores nothing.
    const scoreGain = team.defeatedThisRound ? b4mMercenaryComboValue(state, team) : 0;
    const infected = team.comboPile.filter(id => b4mCardDef(state, id)?.type === 'infected');
    const bonusCards = team.comboPile.filter(id => b4mCardDef(state, id)?.id === B4M_COMBO_BONUS_ID);
    // "then attach those Infected to the Team's Characters however the Team
    // agrees" — deterministic: round-robin across the Team's living seats.
    const living = team.seats.filter(s => {
      const p = seats[s];
      return p !== undefined && !p.dead;
    });
    if (living.length > 0) {
      const perSeat = new Map<number, string[]>();
      infected.forEach((id, index) => {
        const target = living[index % living.length] as number;
        const list = perSeat.get(target) ?? [];
        list.push(id);
        perSeat.set(target, list);
      });
      for (const [target, ids] of perSeat) {
        for (const id of ids) {
          const inst = cards[id];
          if (inst !== undefined) cards[id] = { ...inst, location: { zone: 'attached', index: 0, seat: target } };
        }
        seats = seats.map(s => (s.seat === target
          ? { ...s, attached: [...s.attached, ...ids] }
          : s));
      }
    } else {
      // Everyone on the Team is out; the trophies leave the game with them.
      removed = [...removed, ...infected.filter(id => !removed.includes(id))];
      for (const id of infected) {
        const inst = cards[id];
        if (inst !== undefined) cards[id] = { ...inst, location: { zone: 'removed', index: 0 } };
      }
    }
    for (const id of bonusCards) {
      removed = removed.includes(id) ? removed : [...removed, id];
      const inst = cards[id];
      if (inst !== undefined) cards[id] = { ...inst, location: { zone: 'removed', index: 0 } };
    }
    return { ...team, comboPile: [], score: team.score + scoreGain, defeatedThisRound: false };
  });

  return {
    ...state,
    cards,
    removed,
    seats,
    b4mMercenary: { ...merc, teams },
  };
}

/** Spend one turn from the shared pool after a seat finishes its turn. When
 *  play wraps back to an earlier seat a Round has ended, so the Team Combo
 *  Piles score and their Infected attach (B4M p.24-25). */
export function b4mMercenaryAfterTurnEnd(state: GameState, fromSeat: number): GameState {
  const merc = state.b4mMercenary;
  if (merc === undefined) return state;
  let next: GameState = {
    ...state,
    b4mMercenary: { ...merc, turnsRemaining: Math.max(0, merc.turnsRemaining - 1) },
  };
  const left = next.b4mMercenary?.turnsRemaining ?? 0;
  const wrapped = state.activeSeat <= fromSeat;
  // The final Round may end before the wrap-around, so settle any open combo
  // when the shared turn pool empties as well.
  if (left <= 0 || wrapped) next = b4mMercenaryScoreRound(next);
  return next;
}

/** Add turns from a Time Bonus Event (CS-030 adds one more per owner). */
export function b4mMercenaryAddTurns(state: GameState, amount: number): GameState {
  const merc = state.b4mMercenary;
  if (merc === undefined || amount <= 0) return state;
  let extra = amount;
  for (const seat of state.seats) {
    if (!seat.dead && b4mCampaignSkillActive(state, seat.seat, 'b4m-cs-030')) extra += 1;
  }
  return {
    ...state,
    b4mMercenary: {
      ...merc,
      turnsRemaining: merc.turnsRemaining + extra,
      bonusTurns: merc.bonusTurns + extra,
    },
  };
}

/** The optional "give Players N extra turns" prompt for a Time Bonus reveal. */
export function b4mTimeBonusPrompt(
  state: GameState,
  seat: number,
  instanceId: string,
  amount: number,
): Prompt {
  return {
    id: `b4m-timeBonus-${seat}-${instanceId}-v${state.version}`,
    seat,
    text: `Time Bonus +${amount}: give all Players ${amount} extra turn${amount === 1 ? '' : 's'}?`,
    options: ['Yes', 'No'],
    payload: { kind: 'b4mTimeBonus', amount: String(amount), instanceId },
  };
}

export interface B4mMercenaryResult {
  readonly gameOver: boolean;
  readonly winners: readonly number[];
  readonly endReason?: 'mercenaryScore';
}

function b4mTeamHealth(state: GameState, team: B4mMercenaryTeam): number {
  return team.seats.reduce((sum, seat) => {
    const p = state.seats[seat];
    return sum + (p === undefined || p.dead ? 0 : p.hp);
  }, 0);
}

/** Highest Team score wins; a tie goes to the Team with the most Health. */
function b4mRankedTeams(state: GameState, teams: readonly B4mMercenaryTeam[]): B4mMercenaryTeam[] {
  return [...teams].sort((a, b) => (
    b.score - a.score
    || b4mTeamHealth(state, b) - b4mTeamHealth(state, a)
    || Math.min(...a.seats) - Math.min(...b.seats)
  ));
}

/**
 * Mercenary Mode end check:
 *   - all turns depleted,
 *   - the Mansion is empty, or
 *   - only one Team has not been Permanently Defeated.
 * Highest Combo total wins (tie: most Health). A BOSS defeat never ends a
 * solo game, so this ignores `endInfectedCardId` entirely.
 */
export function b4mMercenaryCheckWin(state: GameState): B4mMercenaryResult {
  const merc = state.b4mMercenary;
  if (merc === undefined) return { gameOver: false, winners: [] };

  const aliveTeams = merc.teams.filter(team => team.seats.some(seat => {
    const p = state.seats[seat];
    return p !== undefined && !p.dead;
  }));

  if (aliveTeams.length === 0) {
    return { gameOver: true, winners: [], endReason: 'mercenaryScore' };
  }

  if (merc.teams.length > 1 && aliveTeams.length <= 1) {
    return { gameOver: true, winners: [...aliveTeams[0]!.seats], endReason: 'mercenaryScore' };
  }

  if (merc.turnsRemaining <= 0 || state.mansionDeck.length === 0) {
    const best = b4mRankedTeams(state, aliveTeams.length > 0 ? aliveTeams : merc.teams)[0];
    if (best === undefined) return { gameOver: true, winners: [], endReason: 'mercenaryScore' };
    const winners = best.seats.filter(seat => {
      const p = state.seats[seat];
      return p !== undefined && !p.dead;
    });
    return { gameOver: true, winners: winners.length > 0 ? winners : [...best.seats], endReason: 'mercenaryScore' };
  }

  return { gameOver: false, winners: [] };
}