/**
 * Mercenary Mode.
 *
 * Two printings share the same engine scaffolding:
 *
 *  - Back For More (B4M p.24-25): Classic Mansion plus 2 Combo Bonus and the
 *    three Time Bonus Events. The table starts with 7 turns per Player (15
 *    solo). At the end of every Round each Team's Combo Pile scores
 *    `Σ printed Decorations × number of cards`; the Infected then attach.
 *    MA-098 Combo Bonus adds +1 Decoration per Infected.
 *
 *  - Premier Edition (Premier rulebook p.10): teams, a fixed 15-turn clock,
 *    and the Mercenary Mansion modification (MA-018..MA-021 replace several
 *    Story Mansion cards). A Team's Combo continues while it defeats at least
 *    one Infected each Round. When a Team has a Combo Pile but defeated no
 *    Infected during a Round, it scores at the end of that Round (once every
 *    Team has had a turn, when the turn counter drops) and returns every card
 *    in the pile to the bottom of the Mansion. Combo Bonus cards (MA-021) are
 *    not counted as cards in the multiplier, but each grants +1 Decoration to
 *    every Infected in the pile. Team members share Decorations/Levels.
 *
 * Kept in its own module so the Co-Op campaign bookkeeping stays separate.
 */

import type {
  B4mMercenaryState,
  B4mMercenaryTeam,
  CardDef,
  GameState,
  MercenaryTeamMode,
  Prompt,
} from '../types';
import { b4mCampaignSkillActive } from './campaignSkills';
import { decorationDelta } from './mercenaries';

/** MA-098 Combo Bonus (Back For More): +1 Explore, joins the Team's Combo Pile. */
export const B4M_COMBO_BONUS_ID = 'b4m-ma-098';

/** Back For More Time Bonus Events: how many turns each one can add. */
export const B4M_TIME_BONUS: Readonly<Record<string, number>> = {
  'b4m-ma-099': 1,
  'b4m-ma-100': 2,
  'b4m-ma-101': 3,
};

/** MA-021 Combo Bonus (Premier): joins the Team's Combo Pile. */
export const PREMIER_COMBO_BONUS_ID = 'ma-021';

/** Premier Time Bonus Events: how many turns each one adds. */
export const PREMIER_TIME_BONUS: Readonly<Record<string, number>> = {
  'ma-018': 1,
  'ma-019': 2,
  'ma-020': 3,
};

/** Printed turns for a Back For More table: 7 per Player, or 15 when solo. */
export function b4mMercenaryStartingTurns(players: number): number {
  return players <= 1 ? 15 : 7 * players;
}

/** Premier Mercenary Mode always starts with 15 turns. */
export const PREMIER_MERCENARY_STARTING_TURNS = 15;

/** Back For More teams: 2v2 at four Players, otherwise every seat is its own
 *  team (1v1 / 1v1v1). */
function b4mTeamsFor(playerCount: number): number[][] {
  if (playerCount === 4) return [[0, 1], [2, 3]];
  return Array.from({ length: playerCount }, (_, i) => [i]);
}

/** Premier teams from the lobby's team-mode choice. */
export function premierTeamsFor(playerCount: number, mode: MercenaryTeamMode | undefined): number[][] {
  if (playerCount === 4 && mode === '2v2') return [[0, 1], [2, 3]];
  if (playerCount === 4 && mode === '1v3') return [[0], [1, 2, 3]];
  return Array.from({ length: playerCount }, (_, i) => [i]);
}

function normalizeTeams(
  playerCount: number,
  explicit: ReadonlyArray<readonly number[]> | undefined,
  fallback: number[][],
): number[][] {
  if (explicit === undefined || explicit.length === 0) return fallback;
  const seen = new Set<number>();
  const teams: number[][] = [];
  for (const group of explicit) {
    const seats = group.filter(seat => Number.isInteger(seat) && seat >= 0 && seat < playerCount && !seen.has(seat));
    for (const seat of seats) seen.add(seat);
    if (seats.length > 0) teams.push([...seats].sort((a, b) => a - b));
  }
  for (let seat = 0; seat < playerCount; seat++) {
    if (!seen.has(seat)) teams.push([seat]);
  }
  return teams;
}

/**
 * Turn a per-seat team index list (the lobby's explicit assignment) into the
 * engine's team groups. Missing / invalid indices fall back to the team-mode
 * default for that seat, so a partially configured lobby still starts.
 */
export function mercenaryTeamsFromSeatTeams(
  playerCount: number,
  seatTeams: ReadonlyArray<number> | undefined,
  mode: MercenaryTeamMode | undefined,
): number[][] {
  // 2v2 and 1v3 are four-player compositions only (rulebook p.10). With any
  // other table size every player is their own Team, even if the lobby left a
  // team index array behind from a previous four-player selection.
  if ((mode === '2v2' || mode === '1v3') && playerCount !== 4) {
    return Array.from({ length: playerCount }, (_, i) => [i]);
  }
  const fallback = premierTeamsFor(playerCount, mode);
  if (seatTeams === undefined || seatTeams.length === 0) return fallback;
  const fallbackBySeat = new Map<number, number>();
  fallback.forEach((seats, teamIndex) => {
    for (const seat of seats) fallbackBySeat.set(seat, teamIndex);
  });
  const byTeam = new Map<number, number[]>();
  for (let seat = 0; seat < playerCount; seat++) {
    const raw = seatTeams[seat];
    const teamIndex = Number.isInteger(raw) && raw !== undefined && raw >= 0
      ? raw
      : (fallbackBySeat.get(seat) ?? seat);
    const list = byTeam.get(teamIndex) ?? [];
    list.push(seat);
    byTeam.set(teamIndex, list);
  }
  return [...byTeam.entries()].sort((a, b) => a[0] - b[0]).map(([, seats]) => seats.sort((x, y) => x - y));
}

export interface MercenarySetupOptions {
  readonly mode?: 'b4m' | 'premier';
  readonly teamMode?: MercenaryTeamMode;
  /** Explicit team index per seat chosen in the lobby. */
  readonly seatTeams?: ReadonlyArray<number>;
  /** Explicit seat groups (tests / internal callers). */
  readonly teams?: ReadonlyArray<readonly number[]>;
}

export function b4mMercenarySetup(
  playerCount: number,
  opts: MercenarySetupOptions = {},
): B4mMercenaryState {
  const mode = opts.mode ?? 'b4m';
  const fallback = mode === 'premier'
    ? premierTeamsFor(playerCount, opts.teamMode)
    : b4mTeamsFor(playerCount);
  const teams = opts.teams !== undefined && opts.teams.length > 0
    ? normalizeTeams(playerCount, opts.teams, fallback)
    : mode === 'premier'
      ? mercenaryTeamsFromSeatTeams(playerCount, opts.seatTeams, opts.teamMode)
      : fallback;
  const initialTurns = mode === 'premier'
    ? PREMIER_MERCENARY_STARTING_TURNS
    : b4mMercenaryStartingTurns(playerCount);
  return {
    mode,
    teams: teams.map(seats => ({ seats, comboPile: [], score: 0, defeatedThisRound: false })),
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
  return cardId === undefined ? undefined : (B4M_TIME_BONUS[cardId] ?? PREMIER_TIME_BONUS[cardId]);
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
 * Mercenary Mode (instead of attaching), and where a Combo Bonus lands.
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
  /** Combo Bonus cards to add to the Team's Combo Pile. */
  readonly comboIds: readonly string[];
  /** Time Bonus cards to remove from the game. */
  readonly timeBonusIds: readonly string[];
  /** Extra Explores granted by the revealed bonus Events. */
  readonly extraExplores: number;
  /** Extra turns granted automatically (Premier Time Bonus). */
  readonly turnsAdded: number;
  /** "Give Players N extra turns?" prompts to raise (B4M). */
  readonly prompts: readonly Prompt[];
}

/**
 * Resolve the Mercenary Mode bonus Events revealed by an Explore:
 *  - B4M MA-098 Combo Bonus: +1 Explore, joins the Team's Combo.
 *  - B4M MA-099/100/101 Time Bonus: +1 Explore, optional extra turns, removed.
 *  - Premier MA-021 Combo Bonus: joins the Combo Pile (no extra Explore).
 *  - Premier MA-018/019/020 Time Bonus: +N turns automatically, removed.
 *
 * Called by both the single- and multi-Explore paths so the behaviour does not
 * drift. Returns empty data outside Mercenary Mode.
 */
export function b4mMercenaryRevealFx(
  state: GameState,
  seat: number,
  revealedIds: readonly string[],
): B4mMercenaryRevealFx {
  const merc = state.b4mMercenary;
  if (merc === undefined) {
    return { comboIds: [], timeBonusIds: [], extraExplores: 0, turnsAdded: 0, prompts: [] };
  }
  const premier = merc.mode === 'premier';
  const comboId = premier ? PREMIER_COMBO_BONUS_ID : B4M_COMBO_BONUS_ID;
  const comboIds: string[] = [];
  const timeBonusIds: string[] = [];
  const prompts: Prompt[] = [];
  let turnsAdded = 0;
  for (const id of revealedIds) {
    const def = b4mCardDef(state, id);
    if (def === undefined || def.type !== 'event') continue;
    if (def.id === comboId) {
      comboIds.push(id);
      continue;
    }
    const amount = b4mTimeBonusAmount(def.id);
    if (amount === undefined) continue;
    timeBonusIds.push(id);
    if (premier) {
      // "When this Bonus is Gained, Players gain N extra turns." Automatic.
      turnsAdded += amount;
    } else {
      prompts.push(b4mTimeBonusPrompt(state, seat, id, amount));
    }
  }
  return {
    comboIds,
    timeBonusIds,
    extraExplores: premier ? 0 : comboIds.length + timeBonusIds.length,
    turnsAdded,
    prompts,
  };
}

/** The Combo Pile's current value at the end of a Round. */
export function b4mMercenaryComboValue(
  state: GameState,
  team: B4mMercenaryTeam,
): number {
  if (team.comboPile.length === 0) return 0;
  const premier = state.b4mMercenary?.mode === 'premier';
  const defect: CardDef[] = [];
  for (const id of team.comboPile) {
    const def = b4mCardDef(state, id);
    if (def !== undefined) defect.push(def);
  }
  if (!premier) {
    const printed = defect.reduce((sum, d) => sum + (d.decorations ?? 0), 0);
    // "sum the printed Decorations on the Combo Pile × the number of cards in it"
    const base = printed * team.comboPile.length;
    // MA-098: "+1 Decoration for each Infected in your Team's Combo."
    const hasComboBonus = defect.some(d => d.id === B4M_COMBO_BONUS_ID);
    if (!hasComboBonus) return base;
    const infected = defect.filter(d => d.type === 'infected').length;
    return base + infected;
  }
  // Premier: the Combo Bonus is NOT a card for the multiplier; each one adds
  // +1 Decoration to every Infected in the pile.
  const infected = defect.filter(d => d.type === 'infected');
  if (infected.length === 0) return 0;
  const printed = infected.reduce((sum, d) => sum + (d.decorations ?? 0), 0);
  const bonusCount = defect.filter(d => d.id === PREMIER_COMBO_BONUS_ID).length;
  return (printed + bonusCount * infected.length) * infected.length;
}

/** Move a set of instances to the bottom of the Mansion deck. */
function bottomOfMansion(
  state: GameState,
  ids: readonly string[],
): { mansionDeck: readonly string[]; cards: GameState['cards'] } {
  const present = new Set(state.mansionDeck);
  let mansionDeck = [...state.mansionDeck, ...ids.filter(id => !present.has(id))];
  const cards = { ...state.cards };
  for (const id of ids) {
    const inst = cards[id];
    if (inst === undefined) continue;
    // Re-register any card that was already in the deck (e.g. it was moved to
    // hand then somehow returned) at its new bottom position.
    if (!mansionDeck.includes(id)) mansionDeck = [...mansionDeck, id];
    cards[id] = { ...inst, location: { zone: 'mansionDeck', index: mansionDeck.indexOf(id) } };
  }
  return { mansionDeck, cards };
}

/**
 * Back For More end-of-Round combo scoring. Every Team's Combo Pile is scored,
 * then the Infected attach to the Team's Characters (round-robin in seat order)
 * and the Combo Bonus cards are removed from the game.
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

/**
 * Premier end-of-Round combo resolution. A Team whose Combo Pile is non-empty
 * and which defeated no Infected this Round ends its combo: it scores, shares
 * the Decorations with every Team member, and returns the whole pile to the
 * bottom of the Mansion. Teams that did defeat an Infected keep their pile.
 */
export function premierMercenaryScoreRound(state: GameState): GameState {
  const merc = state.b4mMercenary;
  if (merc === undefined) return state;
  let next = state;
  const teams = merc.teams.map(team => {
    if (team.comboPile.length === 0 || team.defeatedThisRound) {
      return { ...team, defeatedThisRound: false };
    }
    const scoreGain = b4mMercenaryComboValue(state, team);
    const pile = [...team.comboPile];
    const bottom = bottomOfMansion(next, pile);
    next = {
      ...next,
      mansionDeck: bottom.mansionDeck,
      cards: bottom.cards,
      seats: next.seats.map(seat => (team.seats.includes(seat.seat)
        ? { ...seat, decorations: seat.decorations + scoreGain }
        : seat)),
    };
    return { ...team, comboPile: [], score: team.score + scoreGain, defeatedThisRound: false };
  });
  return {
    ...next,
    b4mMercenary: { ...merc, teams },
  };
}

/** Spend one turn from the shared pool after a seat finishes its turn.
 *
 *  B4M: when play wraps back to an earlier seat a Round has ended, so the Team
 *  Combo Piles score and their Infected attach (B4M p.24-25).
 *
 *  Premier: a turn is subtracted only after every Team has had a turn, i.e. on
 *  the same wrap-around. Open combos are resolved for Teams that failed to
 *  defeat an Infected during that Round. */
export function b4mMercenaryAfterTurnEnd(state: GameState, fromSeat: number): GameState {
  const merc = state.b4mMercenary;
  if (merc === undefined) return state;
  const wrapped = state.activeSeat <= fromSeat;
  if (merc.mode === 'premier') {
    if (!wrapped) return state;
    const scored = premierMercenaryScoreRound(state);
    return {
      ...scored,
      b4mMercenary: {
        ...scored.b4mMercenary!,
        turnsRemaining: Math.max(0, (scored.b4mMercenary?.turnsRemaining ?? 0) - 1),
      },
    };
  }
  let next: GameState = {
    ...state,
    b4mMercenary: { ...merc, turnsRemaining: Math.max(0, merc.turnsRemaining - 1) },
  };
  const left = next.b4mMercenary?.turnsRemaining ?? 0;
  // The final Round may end before the wrap-around, so settle any open combo
  // when the shared turn pool empties as well.
  if (left <= 0 || wrapped) next = b4mMercenaryScoreRound(next);
  return next;
}

/** Add turns from a Time Bonus Event. CS-030's optional extra turn is a CHOICE
 *  and is asked separately (`b4mTimeBonusPlusPrompt`), never auto-added. */
export function b4mMercenaryAddTurns(state: GameState, amount: number): GameState {
  const merc = state.b4mMercenary;
  if (merc === undefined || amount <= 0) return state;
  return {
    ...state,
    b4mMercenary: {
      ...merc,
      turnsRemaining: merc.turnsRemaining + amount,
      bonusTurns: merc.bonusTurns + amount,
    },
  };
}

/** Living seats that own the active CS-030 "Time Bonus +" Skill. */
export function b4mTimeBonusPlusOwners(state: GameState): readonly number[] {
  if (state.b4mMercenary?.mode !== 'b4m') return [];
  return state.seats
    .filter(s => !s.dead && b4mCampaignSkillActive(state, s.seat, 'b4m-cs-030'))
    .map(s => s.seat);
}

/** CS-030's optional +1 turn, asked of its owner. */
export function b4mTimeBonusPlusPrompt(state: GameState, ownerSeat: number): Prompt {
  return {
    id: `b4m-timeBonusPlus-${ownerSeat}-v${state.version}`,
    seat: ownerSeat,
    text: 'Time Bonus +: add 1 additional turn?',
    options: ['Add 1 turn', 'Decline'],
    payload: { kind: 'b4mTimeBonusPlus', amount: '1' },
  };
}

/** The optional "give Players N extra turns" prompt for a B4M Time Bonus. */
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

/** Premier tie-break: "the Team with the Character who has the most Health". */
function premierTeamBestHealth(state: GameState, team: B4mMercenaryTeam): number {
  return team.seats.reduce((best, seat) => {
    const p = state.seats[seat];
    return Math.max(best, p === undefined || p.dead ? 0 : p.hp);
  }, 0);
}

/** Highest Team score wins; a tie goes to the Team with the most Health. */
function b4mRankedTeams(state: GameState, teams: readonly B4mMercenaryTeam[]): B4mMercenaryTeam[] {
  const premier = state.b4mMercenary?.mode === 'premier';
  return [...teams].sort((a, b) => (
    b.score - a.score
    || (premier ? premierTeamBestHealth(state, b) - premierTeamBestHealth(state, a)
      : b4mTeamHealth(state, b) - b4mTeamHealth(state, a))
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