import type { CardDef, CardBonuses, GameState } from '../types';

export interface BonusSnapshot {
  readonly cards: number;
  readonly gold: number;
  readonly ammo: number;
  readonly buys: number;
  readonly actions: number;
  readonly explores: number;
}

export function sumBonuses(cards: readonly CardDef[]): BonusSnapshot {
  let cardsTotal = 0;
  let gold = 0;
  let ammo = 0;
  let buys = 0;
  let actions = 0;
  let explores = 0;

  for (const card of cards) {
    const bonuses = card.bonuses;
    if (bonuses) {
      cardsTotal += bonuses.cards ?? 0;
      gold += bonuses.gold ?? 0;
      ammo += bonuses.ammo ?? 0;
      buys += bonuses.buys ?? 0;
      actions += bonuses.actions ?? 0;
      explores += bonuses.explores ?? 0;
    }
  }

  return { cards: cardsTotal, gold, ammo, buys, actions, explores };
}

export interface BonusPools {
  readonly turnAmmo: number;
  readonly turnGold: number;
  readonly actionsLeft: number;
  readonly buysLeft: number;
  readonly exploresLeft: number;
}

export function applyBonusPools(pools: BonusPools, bonuses: BonusSnapshot): { readonly pools: BonusPools; readonly draws: number } {
  return {
    pools: {
      turnAmmo: pools.turnAmmo + bonuses.ammo,
      turnGold: pools.turnGold + bonuses.gold,
      actionsLeft: pools.actionsLeft + bonuses.actions,
      buysLeft: pools.buysLeft + bonuses.buys,
      exploresLeft: pools.exploresLeft + bonuses.explores,
    },
    draws: bonuses.cards,
  };
}

export type PromptKind =
  | 'recoverWeaponFromDiscardToHand'
  | 'moveHandCardToTopOfInventory'
  | 'trashHandCard'
  | 'lookAtMansionTop'
  | 'negateWeaponCost40OrLessFromHand'
  | 'healGreenHerb'
  | 'stealRevealedWeaponsFromOpponentsTopCards'
  | 'upgradeAmmoBy30Gold';

export function promptsFor(card: CardDef): readonly PromptKind[] {
  const prompts: PromptKind[] = [];

  const addPrompt = (kind: PromptKind) => {
    if (!prompts.includes(kind)) {
      prompts.push(kind);
    }
  };

  // Get all effect arrays for this card
  const effects = [
    ...(card.weaponEffects ?? []),
    ...(card.actionEffects ?? []),
    ...(card.itemEffects ?? []),
    ...(card.tokenEffects ?? []),
  ];

  for (const effect of effects) {
    switch (effect.kind) {
      case 'recoverWeaponFromDiscardToHand':
        addPrompt('recoverWeaponFromDiscardToHand');
        break;
      case 'moveHandCardToTopOfInventory':
        addPrompt('moveHandCardToTopOfInventory');
        break;
      case 'trashHandCard':
        addPrompt('trashHandCard');
        break;
      case 'negateWeaponCost40OrLessFromHand':
        addPrompt('negateWeaponCost40OrLessFromHand');
        break;
      case 'lookAtMansionTop':
        addPrompt('lookAtMansionTop');
        break;
      case 'healFixed20OrTrashWithSecondFor60':
        addPrompt('healGreenHerb');
        break;
      case 'stealRevealedWeaponsFromOpponentsTopCards':
        addPrompt('stealRevealedWeaponsFromOpponentsTopCards');
        break;
      case 'upgradeAmmoBy30Gold':
        addPrompt('upgradeAmmoBy30Gold');
        break;
      default:
        // Weapons with triggers (Burst-Fire Handgun, Survival Knife, etc.)
        // are handled by the engine reducer during explore phase - no prompt needed
        break;
    }
  }

  return prompts;
}

export function trashDestination(card: CardDef, opts?: { readonly explosivesToDiscard?: boolean }): 'removed' | 'discard' | 'keep' {
  if (card.type === 'item') {
    return 'removed';
  }
  if (card.type === 'token') {
    return 'removed';
  }
  if (card.type === 'weapon' && card.weaponTags?.includes('explosive')) {
    return opts?.explosivesToDiscard ? 'discard' : 'removed';
  }
  return 'keep';
}

/**
 * Home market pile for a card: the first market pile that still contains a
 * copy, or — when that pile has been depleted (no copy anywhere) — the pile
 * whose setup spec lists the card (`marketPileCardIds`), or the
 * `custom-<id>` pile for costed custom cards. Undefined means the card has
 * no home pile.
 */
export function marketPileIdFor(state: GameState, cardId: string): string | undefined {
  for (const pile of Object.values(state.marketPiles)) {
    if (pile.cards.some(id => state.cards[id]?.cardId === cardId)) return pile.pileId;
  }
  for (const [pileId, cardIds] of Object.entries(state.marketPileCardIds ?? {})) {
    if (cardIds.includes(cardId) && state.marketPiles[pileId] !== undefined) return pileId;
  }
  const custom = state.marketPiles[`custom-${cardId}`];
  return custom !== undefined ? custom.pileId : undefined;
}

/** Printed self-removal ("Remove this card/it from the game") beats the trash rule. */
const EXPLICIT_REMOVE_RE = /remove (this card|it) from the game/i;

/** Every string a pending prompt mentions (payload values + options). */
function promptReferencedIds(state: GameState): ReadonlySet<string> {
  const out = new Set<string>();
  const walk = (v: unknown): void => {
    if (typeof v === 'string') out.add(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v !== null && typeof v === 'object') Object.values(v).forEach(walk);
  };
  for (const p of state.prompts) {
    walk(p.payload);
    for (const o of p.options) out.add(o);
  }
  return out;
}

/**
 * Manny ruling: trashed cards always return to their corresponding pile;
 * a card leaves the game only when it explicitly says to remove it.
 * Applied as a before/after diff at the `applyAction` / `startTurn` choke
 * points so every trash source (played items, used explosives, hand-trash
 * costs, turn-start trashes) is covered exactly once: any instance newly
 * in `removed` whose def has a home pile goes back to the BOTTOM of that
 * pile (appended — pile tops stay stable for pending gain prompts).
 * Exemptions:
 *  - the card's own text explicitly removes it (EX-002, ac-046);
 *  - an effect explicitly removed it this action (`explicitlyRemovedIds`,
 *    e.g. MA-020/MA-089 pile-top removals) — the marker is then cleared;
 *  - a pending prompt still references it (multi-step flows like Rebecca's
 *    trash redirect): it is reconsidered when that reference clears.
 * Cards with no home pile (tokens, mansion cards, skills) stay removed.
 */
export function returnTrashedCardsToPiles(before: GameState, after: GameState): GameState {
  const explicit = new Set(after.explicitlyRemovedIds ?? []);
  const beforeRefs = promptReferencedIds(before);
  const afterRefs = promptReferencedIds(after);
  const beforeRemoved = new Set(before.removed);
  const candidates = new Set<string>();
  for (const id of after.removed) {
    if (!beforeRemoved.has(id)) candidates.add(id);
    else if (beforeRefs.has(id) && !afterRefs.has(id)) candidates.add(id);
  }
  let out = after;
  if (explicit.size > 0) out = { ...out, explicitlyRemovedIds: undefined };
  for (const id of candidates) {
    if (explicit.has(id) || afterRefs.has(id)) continue;
    const inst = out.cards[id];
    if (inst === undefined) continue;
    const def = out.cardDefs[inst.cardId];
    if (def === undefined) continue;
    if (EXPLICIT_REMOVE_RE.test(def.text ?? '')) continue;
    const pileId = marketPileIdFor(out, def.id);
    if (pileId === undefined) continue;
    // The instance may already be resting in a pile (e.g. a played card
    // returned by its own disposal path, then seen again as a trash candidate).
    // Never append a second copy: an instance can only be in one zone.
    if (Object.values(out.marketPiles).some(p => p.cards.includes(id))) {
      out = { ...out, removed: out.removed.filter(x => x !== id) };
      continue;
    }
    const pile = out.marketPiles[pileId];
    if (pile === undefined) continue;
    out = {
      ...out,
      removed: out.removed.filter(x => x !== id),
      marketPiles: { ...out.marketPiles, [pileId]: { ...pile, cards: [...pile.cards, id] } },
      cards: {
        ...out.cards,
        [id]: { instanceId: id, cardId: inst.cardId, location: { zone: 'marketPile', index: pile.cards.length, pileId } },
      },
    };
  }
  return out;
}
