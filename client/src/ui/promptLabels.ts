import type { GameState } from '@re/game-core';
import { defForInstance } from './cards';

/** Prompt kinds whose numeric options are AMOUNTS (XP / Decorations), not
 *  seat indices. */
const AMOUNT_KINDS = new Set(['we046ChooseAmount', 'skillRemoveXpAmount']);

/** Prompt kinds whose options are MARKET PILE ids (`am10`, `hg`, ...). */
const PILE_KINDS = new Set(['b4mShuffleChoose']);

/** Prompt kinds whose options are CARD TYPE ids (lowercase engine names). */
const CARD_TYPE_KINDS = new Set(['b4mAdaNameType', 'alyssaNameType']);

const CARD_TYPE_LABELS: Readonly<Record<string, string>> = {
  action: 'Action',
  item: 'Item',
  weapon: 'Weapon',
  ammunition: 'Ammunition',
  infected: 'Infected',
  character: 'Character',
};

/** Prompt kinds whose options are the Partner's ATTACHED card instance ids —
 *  labelled as the slot being replaced, not as a bare card name. */
const REPLACE_KINDS = new Set(['attachToPartnerSlot']);

/**
 * Readable label for one prompt option. Prompt options are card instance ids,
 * 'DONE' for multi-choice chains, seat numbers for player-choice prompts
 * (Wesker L2 target, Rebecca L1 redirect), or bare amounts (XP removal).
 *
 * Shared by the ActionBar and the mansion-reveal overlay so a prompt renders
 * the same labels wherever it appears.
 */
export function optionLabel(state: GameState, opt: string, kind: unknown): string {
  if (opt === 'DONE') return 'Done';
  // B4M LO-019 Crypt guessing: numeric options are Decoration totals.
  if (kind === 'b4mGuess') return `${opt} Decorations`;
  // XP-amount prompts offer numbers that are amounts, NOT seat indices.
  if (typeof kind === 'string' && AMOUNT_KINDS.has(kind)) return `${opt} XP`;
  // B4M Resource-pile shuffles: id → the pile's top card, which is readable.
  if (typeof kind === 'string' && PILE_KINDS.has(kind)) {
    if (opt === 'Decline') return opt;
    const topId = state.marketPiles[opt]?.cards[0];
    const topDef = topId !== undefined ? (defForInstance(state, topId) ?? state.cardDefs[state.cards[topId]?.cardId ?? '']) : undefined;
    return topDef !== undefined ? `${topDef.name} Pile` : opt;
  }
  // Card-type prompts (Alyssa / B4M Ada): capitalise the engine type id.
  if (typeof kind === 'string' && CARD_TYPE_KINDS.has(kind)) {
    return CARD_TYPE_LABELS[opt] ?? opt;
  }
  // Attach-to-Partner slot prompt: options are the attached cards themselves.
  if (typeof kind === 'string' && REPLACE_KINDS.has(kind)) {
    const def = defForInstance(state, opt);
    return `Replace ${def?.name ?? opt}`;
  }
  if (/^\d+$/.test(opt)) {
    const target = state.seats[Number(opt)];
    return target !== undefined ? `${target.name} (seat ${target.seat})` : opt;
  }
  const def = defForInstance(state, opt) ?? state.cardDefs[opt];
  return def?.name ?? opt;
}
