import type { Action, GameState } from '@re/game-core';
import { defForInstance } from './cards';

/**
 * M4-T11: turn history — pretty-printed lines from the engine action log.
 *
 * The log is PUBLIC: every entry carries real card ids for every seat, exactly
 * as if the players were sitting around one table. Only hands and inventories
 * are hidden, and neither is ever logged. Each line shows the turn it happened
 * in, the acting seat's name, and a human description naming the cards used.
 */

export interface HistoryLine {
  readonly seq: number;
  readonly turn: number;
  readonly seat: number;
  readonly seatName: string;
  readonly text: string;
}

const VERBS: Record<Action['type'], string> = {
  attachCardFaceDown: 'attached a card face down',
  helenaRevealChoice: 'discarded for Helena bonus',
  playActionCard: 'played action',
  playItem: 'used item',
  playAmmo: 'played ammo',
  playWeapon: 'held a Weapon for next turn',
  explore: 'explored the Mansion',
  attack: 'attacked',
  buy: 'bought',
  useCharacterAbility: 'used an ability',
  endTurn: 'ended their turn',
  chooseOption: 'resolved a choice',
  startGame: 'started the game',
  attachToPartner: 'attached to partner',
  attachToPartnerStart: 'chose a card to attach to their partner',
  chooseExploreLeader: 'chose explore leader',
  moveXp: 'moved XP onto a Skill',
  useSkill: 'used a Skill',
  useWeaponAbility: 'activated a weapon effect',
  useActionAbility: 'used an action effect',
  usePreExploreXpAbility: 'paid XP to empower a weapon',
  investLocation: 'invested in a location',
  readingRoomPeek: 'peeked at the Mansion (Reading Room)',
  storeroomRearrangeStart: 'rearranged a weapon pile (Storeroom)',
  forfeitBuy: 'forfeited a Buy',
  b4mShufflePile: 'shuffled a Resource pile',
  b4mQuickReload: 'used Quick Reload',
  elevatorDiscardStart: 'used the Elevator Room',
  courtyardStart: 'used the Courtyard',
  useLocation: 'used a location',
  passageStart: 'used the Underground Passage',
  passageChooseAction: 'chose an action to trash',
  passageChooseGain: 'chose a replacement action',
  atticStart: 'used the Attic',
  atticChooseAction: 'chose an action to trash',
  atticChooseGain: 'chose an action to gain',
  postTurnTrashChoose: 'chose a card to trash at turn end',
  removeAttachedItem: 'removed an attached item',
  exploreReveal: '', // supplementary — no verb of its own, text comes from describe() below
  speedAttack: 'defeated an Infected (Speed)',
  speedMulligan: 'mulliganed (Speed)',
  speedReload: 'took a Reload Counter (Speed)',
};

function cardName(state: GameState, instanceId: string | undefined): string | null {
  if (instanceId === undefined) return null;
  const def = defForInstance(state, instanceId);
  return def !== null ? def.name : null;
}

/** The fight result appended to an explore's log line. */
function revealResult(a: Extract<Action, { type: 'exploreReveal' }>): string {
  if (a.outcome === 'defeated') return ' — defeated';
  if (a.outcome === 'removed') return ' — removed from the game';
  const dmg = a.damageTaken ?? 0;
  return dmg > 0 ? ` — took ${dmg} damage` : '';
}

function describe(state: GameState, action: Action): string {
  switch (action.type) {
    case 'playActionCard':
    case 'playItem':
    case 'playAmmo': {
      const name = cardName(state, action.instanceId);
      return name !== null ? `${VERBS[action.type]} ${name}` : VERBS[action.type];
    }
    case 'playWeapon': {
      const name = cardName(state, action.instanceId);
      if (name === null) return VERBS.playWeapon;
      // CW-037 Proximity Bomb is placed as a trap, not held for next turn.
      const def = defForInstance(state, action.instanceId);
      return (def?.weaponEffects ?? []).some(e => e.kind === 'proximityBombTrap')
        ? `placed ${name} in the Play Area`
        : `held ${name} for next turn`;
    }
    case 'buy': {
      // Prefer the physical card the engine recorded on the log entry: a
      // single-card pile is empty by the time the history is rendered.
      const named = cardName(state, action.instanceId);
      if (named !== null) return `${VERBS.buy} ${named}`;
      const pile = state.marketPiles[action.pileId];
      if (pile !== undefined && pile.cards.length > 0) {
        const top = cardName(state, pile.cards[0]);
        if (top !== null) return `${VERBS.buy} ${top}`;
      }
      return `${VERBS.buy} (${action.pileId})`;
    }
    case 'explore': {
      // the weapons are public once used (they move to the play area), so name them
      const names = action.weapons
        .map(id => cardName(state, id))
        .filter((n): n is string => n !== null);
      const detail = names.length > 0
        ? ` with ${names.join(', ')}`
        : ` (${action.weapons.length} weapon${action.weapons.length === 1 ? '' : 's'})`;
      return `${VERBS.explore}${detail}`;
    }
    case 'endTurn':
      return VERBS.endTurn;
    default:
      return VERBS[action.type];
  }
}

/**
 * Renders the action log as human-readable lines with turn numbers.
 * Turn counter increments on every endTurn (matches the engine's advanceTurn).
 * Explore reveal entries are merged into the preceding explore line so the
 * log reads naturally: "explored the Mansion with … — revealed [card]".
 */
export function formatTurnHistory(state: GameState): readonly HistoryLine[] {
  const seatNames = state.seats.map(s => s.name);
  let turn = 1;
  const lines: HistoryLine[] = [];
  let lastExploreText: string | null = null;
  let lastExploreSeq = -1;
  let lastExploreIndex = -1;
  for (const entry of state.log) {
    const a = entry.action;
    const seat = 'seat' in a ? a.seat : -1;
    // Handle supplementary exploreReveal entries by appending to prior explore.
    // The line names the revealed card AND the result of the fight, so a
    // spectator can read who fought what without opening the reveal.
    if (a.type === 'exploreReveal' && lastExploreText !== null && lastExploreIndex >= 0) {
      const prev = lines[lastExploreIndex]!;
      lines[lastExploreIndex] = { seq: prev.seq, turn: prev.turn, seat: prev.seat, seatName: prev.seatName, text: `${lastExploreText} — revealed ${a.name}${revealResult(a)}` };
      continue;
    }
    const line: HistoryLine = {
      seq: entry.seq,
      turn,
      seat,
      seatName: seat >= 0 ? (seatNames[seat] ?? `Seat ${seat}`) : '—',
      text: describe(state, a),
    };
    if (a.type === 'explore') {
      lastExploreText = line.text;
      lastExploreSeq = entry.seq;
      lastExploreIndex = lines.length;
    } else {
      lastExploreText = null;
      lastExploreSeq = -1;
      lastExploreIndex = -1;
    }
    lines.push(line);
    if (a.type === 'endTurn') turn += 1;
  }
  return lines;
}