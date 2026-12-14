import type { GameState, PlayerView } from '../types';
import type { SpeedGameState, SpeedPlayer, SpeedStack } from './speedMiniGame';

/**
 * Speed Mini-Game secrecy: each player's Hand + Inventory and the face-down
 * Mansion stack decks are secret; the revealed Infected, discards, defeated
 * trophies and scores are public. Instance ids encode their cardId, so hidden
 * zones are removed from the cards map entirely (not merely relisted).
 */
function sanitizeSpeed(speed: SpeedGameState, viewerSeat: number): SpeedGameState {
  const hide = (ids: readonly string[], tag: string): readonly string[] => ids.map((_, i) => `hidden-speed-${tag}-${i}`);
  const players = speed.players.map((p, i) =>
    i === viewerSeat ? p : { ...p, hand: hide(p.hand, `hand${i}`), inventory: hide(p.inventory, `inv${i}`) },
  ) as [SpeedPlayer, SpeedPlayer];
  const stacks = speed.stacks.map((st, i) => ({ revealed: st.revealed, deck: hide(st.deck, `deck${i}`) })) as [SpeedStack, SpeedStack];
  const keep = new Set<string>();
  for (const p of speed.players) {
    for (const id of p.discard) keep.add(id);
    for (const id of p.defeated) keep.add(id);
  }
  const vp = speed.players[viewerSeat];
  if (vp !== undefined) {
    for (const id of vp.hand) keep.add(id);
    for (const id of vp.inventory) keep.add(id);
  }
  for (const st of speed.stacks) if (st.revealed !== null) keep.add(st.revealed);
  const cards: Record<string, string> = {};
  for (const [k, v] of Object.entries(speed.cards)) if (keep.has(k)) cards[k] = v;
  return { ...speed, players, stacks, cards };
}

/**
 * Per-seat views (M4-T10 shared with the browser hot-seat driver; previously
 * server-only). A player may only ever see the cards it is entitled to see.
 */

/** Placeholder id used for hidden cards in sanitized views (not in cardDefs). */
const HIDDEN_ID = 'hidden';

/**
 * Returns a copy of the state in which every OTHER seat's HAND and INVENTORY
 * are replaced with placeholder ids (length preserved).
 *
 * That is the whole of what is secret, matching a real table: the discard
 * pile, the play area, the market, the mansion and the ACTION LOG are all
 * public, so the log carries real card ids for every seat and the turn history
 * can name the cards each player actually used. Only the two face-down zones
 * differ between viewers.
 *
 * viewerSeat -1 = spectator view: EVERY seat's hand/inventory is hidden,
 * preserving lengths and the public board.
 */
export function sanitize(state: GameState, viewerSeat: number): GameState {
  const hiddenFor = (zone: readonly string[]): readonly string[] => zone.map((_, i) => `${HIDDEN_ID}-${i}`);
  // Mercenaries Skill draft: each seat's draft hand is private, and the
  // undealt deck is face-down. Only the viewer's own draft cards stay visible
  // (spectators see counts only).
  const hiddenDraft = state.skillDraft === undefined
    ? undefined
    : {
        ...state.skillDraft,
        deck: state.skillDraft.deck.map((_, i) => `hidden-draft-${i}`),
        hands: Object.fromEntries(Object.entries(state.skillDraft.hands).map(([seat, hand]) => [
          seat,
          Number(seat) === viewerSeat ? hand : hand.map((_, i) => `hidden-draft-hand-${i}`),
        ])),
        kept: Object.fromEntries(Object.entries(state.skillDraft.kept).map(([seat, cards]) => [
          seat,
          Number(seat) === viewerSeat ? cards : cards.map((_, i) => `hidden-draft-kept-${i}`),
        ])),
        pendingPass: Object.fromEntries(Object.entries(state.skillDraft.pendingPass).map(([seat, cards]) => [
          seat,
          Number(seat) === viewerSeat ? cards : cards.map((_, i) => `hidden-draft-pass-${i}`),
        ])),
        final: Object.fromEntries(Object.entries(state.skillDraft.final).map(([seat, cards]) => [
          seat,
          Number(seat) === viewerSeat ? cards : cards.map((_, i) => `hidden-draft-final-${i}`),
        ])),
      };

  return {
    ...state,
    seats: state.seats.map(s => {
      if (s.seat === viewerSeat) {
        return s;
      }
      return {
        ...s,
        hand: hiddenFor(s.hand),
        inventory: hiddenFor(s.inventory),
      };
    }),
    // The log is deliberately NOT transformed: everything a player does is
    // public once done (the card leaves their hand), exactly as across a real
    // table. Only the two face-down zones above differ between viewers.
    ...(hiddenDraft !== undefined ? { skillDraft: hiddenDraft } : {}),
    // Fan Locations: the face-down location deck is secret — revealing its ids
    // would hand every client the exact order the rooms come out in. Length is
    // preserved so the board can still show the count.
    ...(state.locationDeck !== undefined
      ? { locationDeck: state.locationDeck.map((_, i) => `${HIDDEN_ID}-loc-${i}`) }
      : {}),
    // Custom item CIT-001 Storage Box: the shared storage deck is face-down,
    // so even its owner only knows the count, never the shuffled order.
    ...(state.storage !== undefined
      ? { storage: state.storage.map((_, i) => `${HIDDEN_ID}-storage-${i}`) }
      : {}),
    ...(state.speedMini !== undefined
      ? { speedMini: sanitizeSpeed(state.speedMini, viewerSeat) }
      : {}),
  };
}

/** The view one seat is entitled to: their own zone contents, everyone elses hidden. */
export function viewForSeat(state: GameState, seat: number): PlayerView {
  return { seat, state: sanitize(state, seat) };
}