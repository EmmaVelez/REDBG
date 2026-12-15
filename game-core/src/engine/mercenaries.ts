import type { CardDef, GameState, PlayerState, Prompt } from '../types';
import { gainCard } from './gainCard';
import { sendToBottom, shuffleBack } from './mansion';
import { characterAbilities, seatAbilities, applyHpLoss, applyRicardoDamage, effectiveWeaponTags, queueHunkReductionPrompt, queueXpDamageReductionPrompt } from './abilities';
import { flipDown } from './characters';
import { makeRng, nextInt, shuffle } from '../util/rng';
import { isTurnEligible, nextAliveSeat } from './turn';

/**
 * Mercenaries expansion — engine support for the character / weapon / action /
 * infected effects that are not covered by the base engine.
 *
 * The functions here are called from the explore reducer (reveal / defeat /
 * not-defeated branches) and from the action reducers. They return a NEW state
 * plus any prompts the effect needs resolved; the caller merges the prompts.
 */

export interface MercenariesContext {
  /** The exploring seat. */
  readonly seat: number;
  readonly revealedInstanceId: string;
  readonly revealedDef: CardDef;
  /** Weapon instance ids used in the explore. */
  readonly weapons: readonly string[];
  /** The exploring player's hand after the weapons were moved to the play area. */
  readonly handAfter: readonly string[];
  /** Infected attached to the exploring Character before this explore. */
  readonly attachedInfectedCount: number;
  /** XP on the exploring Character. */
  readonly characterXp: number;
  /** MA-037CM: the Weapon the Player chose to lower to 0 Damage (optional). */
  readonly zeroWeaponChoice?: string;
}

export interface MercenariesResult {
  readonly state: GameState;
  readonly prompts: readonly Prompt[];
  /** MA-078: this Infected was shuffled back into the Mansion by the effect,
   *  so the caller must not send it to the bottom again. */
  readonly infectedShuffledBack?: boolean;
  /** Damage a not-defeated effect dealt to the EXPLORING Character. The caller
   *  folds this into its rebuilt seat: the multi-Explore path rebuilds that seat
   *  from the combat outcome, so writing it to the effect state would be lost. */
  readonly explorerSelfDamage?: number;
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

/**
 * Combo Pile Decoration delta when the attached list changes from `prevIds` to
 * `newIds`.
 *
 * MA-077 Chicken: "This Infected is worth 0 Decorations while in a Combo Pile
 * by itself." The base engine keeps a running `decorations` total, so the
 * adjustment compares the effective totals (a lone MA-077 counts as 0) rather
 * than recomputing from scratch — this preserves any Decorations the player
 * already had.
 */
export function decorationDelta(state: GameState, prevIds: readonly string[], newIds: readonly string[]): number {
  const sum = (ids: readonly string[]) => ids.reduce((acc, id) => {
    const inst = state.cards[id];
    const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
    return acc + (def?.decorations ?? 0);
  }, 0);
  const effective = (ids: readonly string[]) => {
    if (ids.length === 1) {
      const inst = state.cards[ids[0] ?? ''];
      const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
      if (def?.infectedEffects?.some(e => e.kind === 'zeroDecorationsInComboPile')) return 0;
    }
    return sum(ids);
  };
  return effective(newIds) - effective(prevIds);
}

/**
 * "Gain 1 Ammo xN" (rules glossary: Gain moves a card from the Resource Area
 * to the player's Discard Pile). Finds a market pile whose TOP card is an
 * Ammunition worth `ammo` Ammo and moves up to `count` copies.
 */
export function gainAmmoCard(
  state: GameState,
  seat: number,
  count = 1,
  dest: 'discard' | 'hand' = 'discard',
  ammo = 10,
): GameState {
  const player = state.seats[seat];
  if (player === undefined || count <= 0) return state;
  let s = state;
  let gained = 0;
  while (gained < count) {
    const entry = Object.entries(s.marketPiles).find(([, pile]) => {
      const top = pile.cards[0];
      if (top === undefined) return false;
      const def = s.cardDefs[s.cards[top]?.cardId ?? ''];
      return def?.type === 'ammunition' && (def.bonuses?.ammo ?? 0) === ammo;
    });
    if (entry === undefined) break;
    const [pileId, pile] = entry;
    const top = pile.cards[0] as string;
    s = {
      ...s,
      seats: s.seats.map(p => (p.seat === seat
        ? dest === 'hand'
          ? { ...p, hand: [...p.hand, top] }
          : { ...p, discard: [...p.discard, top] }
        : p)),
      marketPiles: { ...s.marketPiles, [pileId]: { ...pile, cards: pile.cards.slice(1) } },
    };
    gained += 1;
  }
  return s;
}

/**
 * Deal damage to a Character, offering HUNK's (CH-045) optional reduction and
 * flipping them down when the hit is lethal. Returns the new state.
 *
 * CH-045 HUNK L1: "When Hunk would take any Damage, you can lower that Damage by
 * 20. In that case, Gain 1 'Ammo x10'." The reduction is a CHOICE, so — exactly
 * like the explore hold — the Character is held at its pre-damage Health and a
 * `hunkDamageReduction` prompt is queued; the shared resolver applies the reduced
 * (or full, on Decline) loss and grants the Ammo. This covers the non-explore
 * damage sites (traps, area damage, explosives, off-turn hits) that used to fold
 * the -20 in silently and skip the printed Ammo gain.
 */
export function dealDamageToCharacter(state: GameState, seat: number, amount: number): GameState {
  const player = state.seats[seat];
  if (player === undefined || amount <= 0) return state;
  const abilities = characterAbilities(state, seat);
  const hunkReduce = player.downed || player.dead
    ? 0
    : abilities.reduce((sum, a) => (a.kind === 'damageReductionForAmmo' ? sum + a.amount : sum), 0);
  if (hunkReduce > 0) {
    // Hold at pre-damage Health; the resolver settles the reduced/full loss and
    // pays the Ammo x10. Main-oriented (this helper has always hit `hp`).
    return queueHunkReductionPrompt(state, seat, amount, hunkReduce, false);
  }
  // CC-003 Svetlana L1: same held choice, paid with 1 XP instead of Ammo.
  const xpReduce = player.downed || player.dead
    ? 0
    : abilities.reduce((sum, a) => (a.kind === 'damageReductionForXp' ? sum + a.amount : sum), 0);
  if (xpReduce > 0 && (player.xp ?? 0) >= 1) {
    return queueXpDamageReductionPrompt(state, seat, amount, xpReduce, false);
  }
  const ric = applyRicardoDamage(state, seat, player.hp, amount);
  state = ric.state;
  const newHp = ric.hp;
  if (newHp > 0 || player.downed || player.dead) {
    return { ...state, seats: state.seats.map(s => (s.seat === seat ? { ...s, hp: newHp } : s)) };
  }
  let rng = makeRng(state.rngState);
  const rngShuffle = (items: readonly string[]): string[] => {
    const r = shuffle(rng, items);
    rng = r.rng;
    return [...r.value];
  };
  const flip = flipDown(
    {
      hp: newHp,
      maxHp: player.maxHp,
      decorations: player.decorations,
      level: player.level,
      downed: false,
      dead: false,
      hand: player.hand,
      discard: player.discard,
      inventory: player.inventory,
    },
    rngShuffle,
  );
  return {
    ...state,
    rngState: rng.s,
    seats: state.seats.map(s => (s.seat === seat
      ? { ...s, hp: flip.hp, downed: flip.downed, dead: flip.dead, hand: flip.hand, discard: flip.discard, inventory: flip.inventory }
      : s)),
  };
}

/**
 * On-Reveal area damage (MA-037 Guardian of Insanity / MA-031 Proto Tyrant) to a
 * single Character. Like `dealDamageToCharacter` it offers HUNK's (CH-045)
 * optional -20 as a held choice, but it preserves the reveal loop's existing
 * disposition: Ricardo reduction then a direct Health write, WITHOUT the
 * flip-down-on-lethal step (the reveal block has always left that to the
 * post-action choke point). HUNK and JM-001 Jake are different Main Characters,
 * so a held HUNK seat never also carries Jake's big-hit trigger.
 */
export function dealRevealAoeDamage(state: GameState, seat: number, amount: number): GameState {
  const player = state.seats[seat];
  if (player === undefined || amount <= 0) return state;
  const abilities = characterAbilities(state, seat);
  const hunkReduce = player.downed || player.dead
    ? 0
    : abilities.reduce((sum, a) => (a.kind === 'damageReductionForAmmo' ? sum + a.amount : sum), 0);
  if (hunkReduce > 0) {
    return queueHunkReductionPrompt(state, seat, amount, hunkReduce, false);
  }
  // CC-003 Svetlana L1: same held choice, paid with 1 XP.
  const xpReduce = player.downed || player.dead
    ? 0
    : abilities.reduce((sum, a) => (a.kind === 'damageReductionForXp' ? sum + a.amount : sum), 0);
  if (xpReduce > 0 && (player.xp ?? 0) >= 1) {
    return queueXpDamageReductionPrompt(state, seat, amount, xpReduce, false);
  }
  const ric = applyRicardoDamage(state, seat, player.hp, amount);
  state = ric.state;
  return { ...state, seats: state.seats.map(x => (x.seat === seat ? { ...x, hp: ric.hp } : x)) };
}

/** Remove an instance from whichever zone of whichever seat holds it. */
export function removeInstanceEverywhere(state: GameState, instanceId: string): GameState {
  return {
    ...state,
    seats: state.seats.map(s => ({
      ...s,
      hand: s.hand.filter(id => id !== instanceId),
      discard: s.discard.filter(id => id !== instanceId),
      playArea: s.playArea.filter(id => id !== instanceId),
      inventory: s.inventory.filter(id => id !== instanceId),
      attached: s.attached.filter(id => id !== instanceId),
      partnerAttached: (s.partnerAttached ?? []).filter(id => id !== instanceId),
    })),
  };
}

/** The seat whose zones currently hold the instance, if any. */
export function ownerSeatOf(state: GameState, instanceId: string): number | undefined {
  return state.seats.find(s =>
    s.hand.includes(instanceId) || s.discard.includes(instanceId) ||
    s.playArea.includes(instanceId) || s.inventory.includes(instanceId),
  )?.seat;
}

/** The TOP cards of every non-empty market pile with a cost, cheapest first. */
export function lowestCostResourceTops(
  state: GameState,
): ReadonlyArray<{ readonly cardId: string; readonly cost: number; readonly instanceId: string }> {
  const tops: Array<{ cardId: string; cost: number; instanceId: string }> = [];
  for (const pile of Object.values(state.marketPiles)) {
    const top = pile.cards[0];
    if (top === undefined) continue;
    const def = state.cardDefs[state.cards[top]?.cardId ?? ''];
    if (def === undefined || def.cost === undefined) continue;
    tops.push({ cardId: def.id, cost: def.cost, instanceId: top });
  }
  if (tops.length === 0) return [];
  const min = Math.min(...tops.map(t => t.cost));
  return tops.filter(t => t.cost === min);
}

/** Gain a fresh copy of a card (MA-092 "Gain 1 copy"). */
export function gainCopy(state: GameState, seat: number, cardId: string): GameState {
  return gainCard(state, { seat, cardId, destination: 'discard', reason: 'other' });
}

/** Gain a fresh copy and report the instance ids created.
 *
 *  The multi-explore path rebuilds the exploring seat from a pre-gain snapshot,
 *  so it needs the ids to carry the gained copies into the discard — otherwise
 *  they stay registered in `state.cards` but sit in no zone (a conservation
 *  failure the full-game soak catches). */
export function gainCopyTracked(
  state: GameState,
  seat: number,
  cardId: string,
): { state: GameState; ids: readonly string[] } {
  const before = new Set(Object.keys(state.cards));
  const next = gainCard(state, { seat, cardId, destination: 'discard', reason: 'other' });
  return { state: next, ids: Object.keys(next.cards).filter(id => !before.has(id)) };
}

/** All non-empty market pile ids. */
export function nonEmptyPileIds(state: GameState): readonly string[] {
  return Object.values(state.marketPiles)
    .filter(p => p.cards.length > 0)
    .map(p => p.pileId);
}

/** The top card instance id of a pile, if any. */
export function pileTop(state: GameState, pileId: string): string | undefined {
  return state.marketPiles[pileId]?.cards[0];
}

/** Remove the top card of a pile from the game (MA-089/091). */
export function removePileTop(state: GameState, pileId: string): GameState {
  const pile = state.marketPiles[pileId];
  const top = pile?.cards[0];
  if (pile === undefined || top === undefined) return state;
  return {
    ...state,
    marketPiles: { ...state.marketPiles, [pileId]: { ...pile, cards: pile.cards.slice(1) } },
    removed: [...state.removed, top],
    // Explicit removal (the infected's text says "from the game"): mark it
    // so the trash-to-pile choke point leaves it removed.
    explicitlyRemovedIds: [...(state.explicitlyRemovedIds ?? []), top],
  };
}

// ---------------------------------------------------------------------------
// Reveal-time infected effects
// ---------------------------------------------------------------------------

export interface RevealResult extends MercenariesResult {
  /** Weapons whose damage is set to 0 this turn (MA-081). */
  readonly zeroDamageWeaponIds: readonly string[];
  /** Cards gained by players on reveal (MA-092). Applied by the caller AFTER
   *  the explore's own seat updates, so they are not overwritten. */
  readonly gains: ReadonlyArray<{ readonly seat: number; readonly cardId: string }>;
  /** MA-082: Carla Spores pulled off Players that the caller must shuffle into
   *  its own Mansion pile (the explore rebuilds the deck from a snapshot). */
  readonly shuffledIntoMansion: readonly string[];
}

/**
 * On-Reveal Mercenaries infected effects. Combat-affecting ones (MA-081/083/
 * 084/085) are handled here or by `resolveExplore`; the rest are prompts.
 */
export function applyMercenariesRevealEffects(state: GameState, ctx: MercenariesContext): RevealResult {
  const def = ctx.revealedDef;
  if (def.type !== 'infected') return { state, prompts: [], zeroDamageWeaponIds: [], gains: [], shuffledIntoMansion: [] };

  let s = state;
  let prompts: Prompt[] = [];
  let zeroDamageWeaponIds: readonly string[] = [];
  const gains: Array<{ readonly seat: number; readonly cardId: string }> = [];
  const shuffledIntoMansion: string[] = [];

  for (const e of def.infectedEffects ?? []) {
    switch (e.kind) {
      case 'onRevealZeroDamageOfLowestAmmoReqWeapon': {
        // The weapon(s) with the lowest Ammo Requirement deal 0 damage.
        const reqs = ctx.weapons.map(id => ({ id, req: weaponAmmoReq(s, ctx.seat, id) }));
        const min = Math.min(...reqs.map(r => r.req));
        zeroDamageWeaponIds = reqs.filter(r => r.req === min).map(r => r.id);
        break;
      }
      case 'onRevealEachPlayerRemovesSkillXp': {
        for (const seat of s.seats) {
          if (seat.dead) continue;
          const skillIds = (seat.skills ?? []).filter(id => (s.cards[id]?.xp ?? 0) >= e.amount);
          if (skillIds.length === 0) continue;
          prompts = [...prompts, {
            id: `ma076-${seat.seat}-v${s.version}`,
            seat: seat.seat,
            text: 'Base Majini (Gun) is Revealed: remove 1 XP on 1 of your Skills.',
            options: [...skillIds],
            payload: { kind: 'ma076RemoveSkillXp', amount: String(e.amount) },
          }];
        }
        break;
      }
      case 'onRevealLowestDecorationPlayersMoveDiscardToHighest': {
        const alive = s.seats.filter(x => !x.dead);
        if (alive.length < 2) break;
        const min = Math.min(...alive.map(x => x.decorations));
        const max = Math.max(...alive.map(x => x.decorations));
        if (min === max) break;
        const lows = alive.filter(x => x.decorations === min);
        const highs = alive.filter(x => x.decorations === max);
        const targetOptions = highs.map(x => String(x.seat));
        for (const low of lows) {
          if (low.discard.length === 0) continue;
          prompts = [...prompts, {
            id: `ma080-${low.seat}-v${s.version}`,
            seat: low.seat,
            text: `Move up to ${e.count} cards from your Discard Pile to the Discard Pile of the Player(s) with the highest Decorations.`,
            options: [...low.discard, 'DONE'],
            payload: { kind: 'ma080ChooseCard', targets: targetOptions.join(','), count: String(e.count), moved: '0' },
          }];
        }
        break;
      }
      case 'onRevealEachPlayerPassesHandCardLeft': {
        const n = s.seats.length;
        for (const seat of s.seats) {
          if (seat.dead || seat.hand.length === 0) continue;
          const target = (seat.seat + 1) % n;
          prompts = [...prompts, {
            id: `ma086-${seat.seat}-v${s.version}`,
            seat: seat.seat,
            text: 'Los Illuminados (Scythe) is Revealed: pass 1 card from your Hand to the Player to your left.',
            options: [...seat.hand],
            payload: { kind: 'ma086PassCard', targetSeat: String(target) },
          }];
        }
        break;
      }
      case 'onRevealEachPlayerRemovesResourcePileTop': {
        const pileIds = nonEmptyPileIds(s);
        if (pileIds.length === 0) break;
        for (const seat of s.seats) {
          if (seat.dead) continue;
          prompts = [...prompts, {
            id: `ma089-${seat.seat}-v${s.version}`,
            seat: seat.seat,
            text: 'Select and Remove the top card of any Resource Pile from the Game.',
            options: [...pileIds],
            payload: { kind: 'ma089RemovePileTop' },
          }];
        }
        break;
      }
      case 'onRevealAllPlayersGainLowestCostResource': {
        const tops = lowestCostResourceTops(s);
        if (tops.length === 0) break;
        if (tops.length === 1) {
          const only = tops[0];
          if (only !== undefined) {
            for (const seat of s.seats) {
              if (seat.dead) continue;
              gains.push({ seat: seat.seat, cardId: only.cardId });
            }
          }
          break;
        }
        // Tie: each player chooses which tied card to Gain.
        const cardIds = [...new Set(tops.map(t => t.cardId))];
        for (const seat of s.seats) {
          if (seat.dead) continue;
          prompts = [...prompts, {
            id: `ma092-${seat.seat}-v${s.version}`,
            seat: seat.seat,
            text: 'Gain 1 copy of the lowest cost card in the Resource Area (choose which).',
            options: cardIds,
            payload: { kind: 'ma092ChooseCard' },
          }];
        }
        break;
      }
      // --- Back For More Infected reveal clauses (MA-016..MA-079) ---
      case 'onRevealNextPlayerNoActionCards': {
        // "the next Player cannot use Action cards during their next turn".
        const alive = s.seats.filter(isTurnEligible).map(x => x.seat);
        if (alive.length === 0) break;
        const target = nextAliveSeat(
          { seatCount: s.seats.length, activeSeat: ctx.seat, turnNumber: s.turnNumber, aliveSeats: alive },
          ctx.seat,
        );
        s = {
          ...s,
          seats: s.seats.map(x => (x.seat === target ? { ...x, b4mNoActionCardsNextTurn: true } : x)),
        };
        break;
      }
      case 'onRevealRandomPlayerDiscardsHandCard': {
        // "choose a Player at random. That Player discards a card from their
        // hand." The chosen Player picks the card (prompt).
        const candidates = s.seats.filter(x => !x.dead && x.hand.length > 0);
        if (candidates.length === 0) break;
        const pick = nextInt(makeRng(s.rngState), candidates.length);
        s = { ...s, rngState: pick.rng.s };
        const target = candidates[pick.value];
        if (target === undefined) break;
        prompts = [...prompts, {
          id: `ma034-${target.seat}-v${s.version}`,
          seat: target.seat,
          text: 'An Infected was Revealed: Discard 1 card from your Hand.',
          options: [...target.hand],
          payload: { kind: 'quintDiscardChosen', targetSeat: String(target.seat) },
        }];
        break;
      }
      case 'onRevealEachPlayerPassesHandCardRight': {
        // MA-058: the mirror of MA-086's pass-left; the target is the previous
        // living seat (seat order is clockwise).
        for (const seat of s.seats) {
          if (seat.dead || seat.hand.length === 0) continue;
          const alive = s.seats.filter(isTurnEligible).map(x => x.seat);
          let target = seat.seat;
          for (let step = 1; step <= s.seats.length; step += 1) {
            const candidate = (seat.seat - step + s.seats.length) % s.seats.length;
            if (alive.includes(candidate)) { target = candidate; break; }
          }
          prompts = [...prompts, {
            id: `ma058-${seat.seat}-v${s.version}`,
            seat: seat.seat,
            text: 'C-Virus Zombie Dog is Revealed: pass 1 card from your Hand to the Player on your right.',
            options: [...seat.hand],
            payload: { kind: 'ma086PassCard', targetSeat: String(target) },
          }];
        }
        break;
      }
      case 'onRevealAllPlayersGainKnife': {
        for (const seat of s.seats) {
          if (seat.dead) continue;
          gains.push({ seat: seat.seat, cardId: e.cardId });
        }
        break;
      }
      case 'onRevealAllPlayersGainLowestCostWeapon': {
        // Only Weapon tops count; ties let each Player choose.
        const weaponTops = Object.values(s.marketPiles).flatMap(pile => {
          const top = pile.cards[0];
          const def = top === undefined ? undefined : s.cardDefs[s.cards[top]?.cardId ?? ''];
          return def?.type === 'weapon' && def.cost !== undefined
            ? [{ cardId: def.id, cost: def.cost }]
            : [];
        });
        if (weaponTops.length === 0) break;
        const min = Math.min(...weaponTops.map(t => t.cost));
        const cheapest = weaponTops.filter(t => t.cost === min);
        if (cheapest.length === 1) {
          const only = cheapest[0];
          if (only === undefined) break;
          for (const seat of s.seats) {
            if (seat.dead) continue;
            gains.push({ seat: seat.seat, cardId: only.cardId });
          }
          break;
        }
        const cardIds = [...new Set(cheapest.map(t => t.cardId))];
        for (const seat of s.seats) {
          if (seat.dead) continue;
          prompts = [...prompts, {
            id: `ma071-${seat.seat}-v${s.version}`,
            seat: seat.seat,
            text: 'Gain 1 Weapon with the lowest cost from the Resource Area (choose which).',
            options: cardIds,
            payload: { kind: 'ma092ChooseCard' },
          }];
        }
        break;
      }
      case 'onRevealRemoveRandomWeaponPileTop': {
        // MA-020 / MA-049: a random WEAPON Resource pile loses its top card
        // from the game.
        const weaponPiles = Object.values(s.marketPiles).filter(pile => {
          const top = pile.cards[0];
          const def = top === undefined ? undefined : s.cardDefs[s.cards[top]?.cardId ?? ''];
          return def?.type === 'weapon';
        });
        if (weaponPiles.length === 0) break;
        const pick = nextInt(makeRng(s.rngState), weaponPiles.length);
        const chosenPile = weaponPiles[pick.value];
        if (chosenPile === undefined) break;
        s = { ...removePileTop(s, chosenPile.pileId), rngState: pick.rng.s };
        break;
      }
      case 'onRevealZeroDamageHighestDamageWeapon': {
        // MA-037CM: "lower the Damage of 1 Weapon the Exploring Character is
        // using to 0 during this turn." A human explorer parks the Explore and
        // picks via `ctx.zeroWeaponChoice`; bots and previews fall back to the
        // highest-Damage Weapon (the worst case).
        const chosen = ctx.zeroWeaponChoice !== undefined && ctx.weapons.includes(ctx.zeroWeaponChoice)
          ? ctx.zeroWeaponChoice
          : undefined;
        if (chosen !== undefined) {
          zeroDamageWeaponIds = [chosen];
          break;
        }
        let best: string | undefined;
        let bestDamage = -1;
        for (const id of ctx.weapons) {
          const def = s.cardDefs[s.cards[id]?.cardId ?? ''];
          const dmg = def?.damage ?? 0;
          if (dmg > bestDamage) {
            bestDamage = dmg;
            best = id;
          }
        }
        zeroDamageWeaponIds = best === undefined ? [] : [best];
        break;
      }
      case 'onRevealRemoveCarlaSporesShuffleIntoMansion': {
        // MA-082 Carla Radames (FINAL BATTLE): remove every "Carla Spore"
        // attached to a Player (their defeated trophies) and shuffle them back
        // into the Mansion. Removing them lowers that Player's Decorations.
        const isSpore = (id: string): boolean => {
          const d = s.cardDefs[s.cards[id]?.cardId ?? ''];
          return d?.name === 'Carla Spore';
        };
        const removedSpores: string[] = [];
        s = {
          ...s,
          seats: s.seats.map(x => {
            const spores = x.attached.filter(isSpore);
            if (spores.length === 0) return x;
            removedSpores.push(...spores);
            const newAttached = x.attached.filter(id => !isSpore(id));
            const delta = decorationDelta(s, x.attached, newAttached);
            return { ...x, attached: newAttached, decorations: x.decorations + delta };
          }),
        };
        if (removedSpores.length > 0) {
          // The explore rebuilds the Mansion deck from a snapshot, so the
          // caller shuffles these in (it owns the live pile + RNG cursor).
          shuffledIntoMansion.push(...removedSpores);
          const cards = { ...s.cards };
          for (const id of removedSpores) {
            const inst = cards[id];
            if (inst !== undefined) cards[id] = { ...inst, location: { zone: 'mansionDeck', index: 0 } };
          }
          s = { ...s, cards };
        }
        break;
      }
      default:
        break;
    }
  }

  return { state: s, prompts, zeroDamageWeaponIds, gains, shuffledIntoMansion };
}

/** Ammo Requirement of a weapon instance for this seat (base + character perks). */
function weaponAmmoReq(state: GameState, seat: number, weaponId: string): number {
  const inst = state.cards[weaponId];
  const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
  const abilities = seatAbilities(state, seat);
  const base = def?.ammoReq ?? 0;
  const tags = new Set<string>(def?.weaponTags ?? []);
  for (const t of effectiveWeaponTags(state, seat, weaponId)) tags.add(t);
  let reduction = 0;
  for (const a of abilities) {
    if (a.kind === 'ammoReqReduction' && tags.has(a.tag)) reduction += a.amount;
  }
  return Math.max(base - reduction, 0);
}

// ---------------------------------------------------------------------------
// Defeat-time infected effects
// ---------------------------------------------------------------------------

/**
 * On-Defeat Mercenaries infected effects (MA-073/074/088/093/094/096/098).
 * `state` must already carry the exploring player's post-defeat updates.
 */
export function applyMercenariesDefeatEffects(state: GameState, ctx: MercenariesContext): MercenariesResult {
  const def = ctx.revealedDef;
  if (def.type !== 'infected') return { state, prompts: [] };

  let s = state;
  let prompts: Prompt[] = [];

  for (const e of def.infectedEffects ?? []) {
    switch (e.kind) {
      case 'onDefeatChoosePlayerGainAmmoX10': {
        const others = s.seats.filter(x => x.seat !== ctx.seat && !x.dead);
        if (others.length === 0) break;
        prompts = [...prompts, {
          id: `ma073-${ctx.seat}-v${s.version}`,
          seat: ctx.seat,
          text: 'Town Majini is Defeated: select another Player. That Player Gains 1 "Ammo x10".',
          options: [...others.map(x => String(x.seat)), 'Decline'],
          payload: { kind: 'ma073ChoosePlayer', count: String(e.count) },
        }];
        break;
      }
      case 'onDefeatChoosePlayerTrashHandForAmmoX10': {
        const candidates = s.seats.filter(x => !x.dead && x.hand.length > 0);
        if (candidates.length === 0) break;
        prompts = [...prompts, {
          id: `ma074-${ctx.seat}-v${s.version}`,
          seat: ctx.seat,
          text: 'Town Majini (Shovel) is Defeated: select a Player. That Player Trashes 1 card from their Hand and replaces it with 1 "Ammo x10".',
          options: [...candidates.map(x => String(x.seat))],
          payload: { kind: 'ma074ChoosePlayer' },
        }];
        break;
      }
      case 'onDefeatMoveResourceCardToOpponentDiscard': {
        const tops = Object.values(s.marketPiles)
          .filter(p => p.cards.length > 0)
          .map(p => ({ pileId: p.pileId, top: p.cards[0] as string }));
        if (tops.length === 0) break;
        prompts = [...prompts, {
          id: `ma088-${ctx.seat}-v${s.version}`,
          seat: ctx.seat,
          text: "Tribal Majini (Bow) is Defeated: move 1 card in the Resource Area to an opponent's Discard Pile.",
          options: [...tops.map(t => t.top), 'Decline'],
          payload: { kind: 'ma088ChooseCard' },
        }];
        break;
      }
      case 'onDefeatDrawCardAtEndOfTurn': {
        s = {
          ...s,
          seats: s.seats.map(x => (x.seat === ctx.seat
            ? { ...x, pendingEndOfTurnDraws: (x.pendingEndOfTurnDraws ?? 0) + e.count }
            : x)),
        };
        break;
      }
      case 'onDefeatTrashCardFromAnyDiscard': {
        const options: string[] = [];
        for (const seat of s.seats) {
          if (!seat.dead) options.push(...seat.discard);
        }
        if (options.length === 0) break;
        prompts = [...prompts, {
          id: `ma094-${ctx.seat}-v${s.version}`,
          seat: ctx.seat,
          text: "Los Ganados (Pitchfork) is Defeated: Trash 1 card from any Player's Discard Pile.",
          options: [...options, 'Decline'],
          payload: { kind: 'ma094ChooseCard' },
        }];
        break;
      }
      case 'onDefeatGiveDamageToAnyCharacter': {
        const candidates = s.seats.filter(x => !x.dead);
        if (candidates.length === 0) break;
        prompts = [...prompts, {
          id: `ma096-${ctx.seat}-v${s.version}`,
          seat: ctx.seat,
          text: 'Los Illuminados (Bow) is Defeated: give 20 Damage to any Character.',
          options: [...candidates.map(x => String(x.seat)), 'Decline'],
          payload: { kind: 'ma096ChooseSeat', amount: String(e.amount) },
        }];
        break;
      }
      case 'onDefeatMoveHandOrDiscardToPlayerDiscard': {
        const player = s.seats[ctx.seat];
        const options = [...(player?.hand ?? []), ...(player?.discard ?? [])];
        if (options.length === 0) break;
        prompts = [...prompts, {
          id: `ma098-${ctx.seat}-v${s.version}`,
          seat: ctx.seat,
          text: "Base Majini (Shield) is Defeated: move 1 card from your Hand or Discard Pile to another Player's Discard Pile.",
          options: [...options, 'Decline'],
          payload: { kind: 'ma098ChooseCard' },
        }];
        break;
      }
      default:
        break;
    }
  }

  return { state: s, prompts };
}

// ---------------------------------------------------------------------------
// Not-defeated-time infected effects
// ---------------------------------------------------------------------------

/** On-Not-Defeated Mercenaries infected effects (MA-075/078/079/082/090). */
export function applyMercenariesNotDefeatedEffects(state: GameState, ctx: MercenariesContext): MercenariesResult {
  const def = ctx.revealedDef;
  if (def.type !== 'infected') return { state, prompts: [] };

  let s = state;
  let prompts: Prompt[] = [];
  let mansionDeck = s.mansionDeck;
  let infectedShuffledBack = false;
  let explorerSelfDamage = 0;

  for (const e of def.infectedEffects ?? []) {
    switch (e.kind) {
      case 'onNotDefeatedDamageToAllCharacters': {
        // MA-012/017/064/074/077/081: "it deals N Damage to each Character".
        // The exploring seat is reported separately so the multi-Explore rebuild
        // does not drop it.
        for (const x of s.seats) {
          if (x.dead) continue;
          if (x.seat === ctx.seat) explorerSelfDamage += e.amount;
          else s = dealDamageToCharacter(s, x.seat, e.amount);
        }
        break;
      }
      case 'onNotDefeatedDamageToLowestHealth': {
        // MA-030JM/063: "it deals N Damage to the Character with the lowest
        // Health." Ties resolve to the first seat in turn order.
        const alive = s.seats.filter(x => !x.dead);
        if (alive.length === 0) break;
        const minHp = Math.min(...alive.map(x => x.hp));
        const target = alive.find(x => x.hp === minHp);
        if (target === undefined) break;
        if (target.seat === ctx.seat) explorerSelfDamage += e.amount;
        else s = dealDamageToCharacter(s, target.seat, e.amount);
        break;
      }
      case 'onNotDefeatedDamagePerActionInPlayArea': {
        // MA-028JM: "the Exploring Character takes N Damage for each Action in
        // your Play Area." Counted before the battle's own mutations.
        const player = s.seats[ctx.seat];
        if (player === undefined) break;
        const actions = player.playArea.filter(id =>
          s.cardDefs[s.cards[id]?.cardId ?? '']?.type === 'action').length;
        if (actions <= 0) break;
        explorerSelfDamage += e.amount * actions;
        break;
      }
      case 'onNotDefeatedTrashUsedWeapon': {
        // MA-046 Ustanak (Drill): "Trash 1 Weapon in the Exploring Character's
        // Play Area." Reuses the MA-090 weapon-choice resolver.
        const candidates = ctx.weapons.filter(id => {
          const inst = s.cards[id];
          const d = inst === undefined ? undefined : s.cardDefs[inst.cardId];
          return d?.type === 'weapon';
        });
        if (candidates.length === 0) break;
        prompts = [...prompts, {
          id: `b4m-ma046-${ctx.seat}-v${s.version}`,
          seat: ctx.seat,
          text: 'Ustanak (Drill) was not Defeated: Trash 1 Weapon the Exploring Character is using.',
          options: [...candidates, 'Decline'],
          payload: { kind: 'ma090ChooseWeapon' },
        }];
        break;
      }
      case 'onNotDefeatedReturnAttachedHandsToBottom': {
        // MA-043 Rasklapanje: put 1 attached "Rasklapanje (Hands)" on the
        // bottom of the Mansion. Leaving the Combo Pile drops its Decorations.
        const player = s.seats[ctx.seat];
        if (player === undefined) break;
        const handsId = player.attached.find(id =>
          s.cardDefs[s.cards[id]?.cardId ?? '']?.name === 'Rasklapanje (Hands)');
        if (handsId === undefined) break;
        const bottomed = sendToBottom({ deck: mansionDeck }, handsId);
        mansionDeck = bottomed.deck;
        const prevAttached = player.attached;
        const newAttached = prevAttached.filter(id => id !== handsId);
        const delta = decorationDelta(s, prevAttached, newAttached);
        s = {
          ...s,
          seats: s.seats.map(x => (x.seat === ctx.seat
            ? { ...x, attached: newAttached, decorations: x.decorations + delta }
            : x)),
        };
        break;
      }
      case 'onNotDefeatedAllPlayersActionsCap': {
        // MA-024JM Glava-Dim: "each Player cannot use more than N Action during
        // their next turn." `actionsCapNextTurn` is consumed at turn start.
        s = {
          ...s,
          seats: s.seats.map(x => (x.dead ? x : {
            ...x,
            actionsCapNextTurn: x.actionsCapNextTurn !== undefined
              ? Math.min(x.actionsCapNextTurn, e.cap)
              : e.cap,
          })),
        };
        break;
      }
      case 'onNotDefeatedReduceAllMaxHpIfPilesBelow': {
        const piles = nonEmptyPileIds(s).length;
        if (piles >= e.pileThreshold) break;
        s = {
          ...s,
          seats: s.seats.map(x => {
            if (x.dead) return x;
            const maxHp = Math.max(x.maxHp - e.amount, 1);
            return { ...x, maxHp, hp: Math.min(x.hp, maxHp) };
          }),
        };
        break;
      }
      case 'onNotDefeatedMoveHighestDecorationAttachedToBottomThenShuffle': {
        const player = s.seats[ctx.seat];
        if (player === undefined || player.attached.length === 0) break;
        // Highest-decoration attached Infected goes to the bottom of the Mansion.
        let bestId: string | undefined;
        let bestDecorations = -1;
        for (const id of player.attached) {
          const inst = s.cards[id];
          const d = inst === undefined ? undefined : s.cardDefs[inst.cardId];
          if (d?.type !== 'infected') continue;
          if ((d.decorations ?? 0) > bestDecorations) {
            bestDecorations = d.decorations ?? 0;
            bestId = id;
          }
        }
        if (bestId !== undefined) {
          const bottomed = sendToBottom({ deck: mansionDeck }, bestId);
          mansionDeck = bottomed.deck;
          // The moved Infected leaves the Combo Pile, so its Decoration Reward
          // is lost (and a lone MA-077 becomes worth 0).
          const prevAttached = player.attached;
          const newAttached = prevAttached.filter(id => id !== bestId);
          const delta = decorationDelta(s, prevAttached, newAttached);
          s = {
            ...s,
            seats: s.seats.map(x => (x.seat === ctx.seat
              ? { ...x, attached: newAttached, decorations: x.decorations + delta }
              : x)),
          };
        }
        // Then shuffle this Infected into the Mansion.
        const shuffled = shuffleBack(
          { deck: mansionDeck },
          ctx.revealedInstanceId,
          items => {
            const r = shuffle(makeRng(s.rngState), items);
            s = { ...s, rngState: r.rng.s };
            return [...r.value];
          },
        );
        mansionDeck = shuffled.deck;
        infectedShuffledBack = true;
        break;
      }
      case 'onNotDefeatedExploringPlayerGainsAmmoX10': {
        s = gainAmmoCard(s, ctx.seat, e.count);
        break;
      }
      case 'onNotDefeatedGainKnife': {
        // MA-055: "When this Infected is not Defeated, Gain 1 'Knife' Weapon."
        s = gainCopy(s, ctx.seat, e.cardId);
        break;
      }
      case 'onNotDefeatedRandomPlayerNoWeaponCards': {
        // MA-048 Ustanak (Cage): choose a Player at random; they cannot play
        // Weapon cards during their next turn. Any Player may Trash a card
        // with ASSIST to prevent it, so the lock is armed immediately and an
        // accept at the queued prompt clears it.
        const alive = s.seats.filter(x => !x.dead);
        if (alive.length === 0) break;
        const pick = nextInt(makeRng(s.rngState), alive.length);
        s = { ...s, rngState: pick.rng.s };
        const target = alive[pick.value];
        if (target === undefined) break;
        s = {
          ...s,
          seats: s.seats.map(x => (x.seat === target.seat
            ? { ...x, b4mNoWeaponCardsNextTurn: true }
            : x)),
        };
        const holderSeats = s.seats
          .filter(x => !x.dead && x.hand.some(id => s.cardDefs[s.cards[id]?.cardId ?? '']?.assist !== undefined))
          .map(x => x.seat)
          .sort((a, b) => a - b);
        const first = holderSeats[0];
        if (first === undefined) break;
        const holder = s.seats[first];
        const assistIds = (holder?.hand ?? []).filter(id => s.cardDefs[s.cards[id]?.cardId ?? '']?.assist !== undefined);
        if (assistIds.length === 0) break;
        prompts = [...prompts, {
          id: `b4m-cage-${first}-v${s.version}`,
          seat: first,
          text: 'Ustanak (Cage) was not Defeated: a random Player cannot play Weapon cards during their next turn. Trash a card with ASSIST to prevent this?',
          options: [...assistIds, 'Decline'],
          payload: { kind: 'b4mUstanakCage', targetSeat: String(target.seat), queue: holderSeats.join(',') },
        }];
        break;
      }
      case 'onNotDefeatedDamageToNonExploring': {
        // Back For More MA-049 Ustanak (Rocket Launcher).
        for (const x of s.seats) {
          if (x.dead || x.seat === ctx.seat) continue;
          s = dealDamageToCharacter(s, x.seat, e.amount);
        }
        break;
      }
      case 'onNotDefeatedTrashTopInventory': {
        const player = s.seats[ctx.seat];
        if (player === undefined || player.inventory.length === 0) break;
        const n = Math.min(e.count, player.inventory.length);
        const trashed = player.inventory.slice(0, n);
        s = {
          ...s,
          seats: s.seats.map(x => (x.seat === ctx.seat ? { ...x, inventory: x.inventory.slice(n) } : x)),
          removed: [...s.removed, ...trashed],
        };
        break;
      }
      case 'onNotDefeatedTrashUsedWeaponCostAtMost': {
        const candidates = ctx.weapons.filter(id => {
          const inst = s.cards[id];
          const d = inst === undefined ? undefined : s.cardDefs[inst.cardId];
          return d?.type === 'weapon' && (d.cost ?? 0) <= e.maxCost;
        });
        if (candidates.length === 0) break;
        prompts = [...prompts, {
          id: `ma090-${ctx.seat}-v${s.version}`,
          seat: ctx.seat,
          text: e.maxCost >= 9999
            ? 'Ustanak (Melee) was not Defeated: Trash 1 Weapon the Exploring Character is using.'
            : 'Tribal Majini (Shield) was not Defeated: Trash 1 Weapon with a cost of 40 or less that the Exploring Character is using.',
          options: [...candidates, 'Decline'],
          payload: { kind: 'ma090ChooseWeapon' },
        }];
        break;
      }
      case 'onNotDefeatedTrashMansionTop': {
        // MA-050 Ustanak (Melee): "the top 3 cards of the Resource Pile it was
        // placed in are removed from the game." The engine keeps the Mansion
        // as one flat deck, so the closest defensible reading is the top of the
        // live Mansion pile the card was drawn from.
        const take = Math.min(e.amount, mansionDeck.length);
        if (take > 0) {
          const trashed = mansionDeck.slice(0, take);
          mansionDeck = mansionDeck.slice(take);
          s = { ...s, removed: [...s.removed, ...trashed] };
        }
        break;
      }
      default:
        break;
    }
  }

  return { state: { ...s, mansionDeck }, prompts, infectedShuffledBack, explorerSelfDamage };
}

// ---------------------------------------------------------------------------
// Character / weapon on-defeat abilities and effects
// ---------------------------------------------------------------------------

/**
 * Character abilities and weapon effects that trigger when the exploring
 * Character Defeats an Infected (CH-047 Chris, WE-044, WE-045, WE-050).
 * Barry Burton's chain (CH-051) is handled by the caller because it mutates
 * the Mansion and the attached list.
 */
export function applyMercenariesOnDefeatAbilities(state: GameState, ctx: MercenariesContext): MercenariesResult {
  const player = state.seats[ctx.seat];
  if (player === undefined) return { state, prompts: [] };
  const abilities = characterAbilities(state, ctx.seat);

  let s = state;
  let prompts: Prompt[] = [];

  if (abilities.some(a => a.kind === 'onDefeatTrashFromDiscardOrHand')) {
    const options = [...player.discard, ...player.hand];
    if (options.length > 0) {
      prompts = [...prompts, {
        id: `chris-trash-${ctx.seat}-v${s.version}`,
        seat: ctx.seat,
        text: 'Chris Defeated an Infected: Trash 1 card in your Discard Pile or Hand.',
        options: [...options, 'Decline'],
        payload: { kind: 'chrisTrashDiscardOrHand' },
      }];
    }
  }

  // Weapons used in the explore that carry an on-defeat effect.
  for (const weaponId of ctx.weapons) {
    const inst = s.cards[weaponId];
    const d = inst === undefined ? undefined : s.cardDefs[inst.cardId];
    for (const e of d?.weaponEffects ?? []) {
      if (e.kind === 'onDefeatGainXp') {
        s = {
          ...s,
          seats: s.seats.map(x => (x.seat === ctx.seat ? { ...x, xp: (x.xp ?? 0) + e.amount } : x)),
        };
      }
      if (e.kind === 'onDefeatMoveDiscardOrHandToPlayerDiscard') {
        const options = [...player.discard, ...player.hand];
        if (options.length > 0) {
          prompts = [...prompts, {
            id: `we044-${ctx.seat}-${weaponId}-v${s.version}`,
            seat: ctx.seat,
            text: "Custom Pump-Action Shotgun: move 1 card in your Discard Pile or Hand to another Player's Discard Pile.",
            options: [...options, 'Decline'],
            payload: { kind: 'we044ChooseCard', weaponInstanceId: weaponId },
          }];
        }
      }
      if (e.kind === 'onDefeatOptionalGoldTrashAtTurnEnd') {
        prompts = [...prompts, {
          id: `we050-${ctx.seat}-${weaponId}-v${s.version}`,
          seat: ctx.seat,
          text: `Reliable Blade: Gain +${e.amount} Gold? In that case, Trash this Weapon at the end of the turn.`,
          options: ['Yes', 'No'],
          payload: { kind: 'we050Choose', amount: String(e.amount), weaponInstanceId: weaponId },
        }];
      }
      if (e.kind === 'onDefeatDrawCardAtEndOfTurn') {
        s = {
          ...s,
          seats: s.seats.map(x => (x.seat === ctx.seat
            ? { ...x, pendingEndOfTurnDraws: (x.pendingEndOfTurnDraws ?? 0) + e.count }
            : x)),
        };
      }
      if (e.kind === 'onDefeatGainGoldThisTurn') {
        // B4M-WE-008 Assault Rifle FST: once per turn.
        const p = s.seats[ctx.seat];
        if (p !== undefined && p.b4mOnDefeatGoldTurn !== s.turnNumber) {
          s = {
            ...s,
            seats: s.seats.map(x => (x.seat === ctx.seat
              ? { ...x, turnGold: x.turnGold + e.amount, b4mOnDefeatGoldTurn: s.turnNumber }
              : x)),
          };
        }
      }
    }
  }

  return { state: s, prompts };
}

/**
 * AM-006 "Ammo x20": "When you Defeat an Infected, if this Ammunition is in your
 * Play Area, you can Trash it and gain 1 'Ammo x30'. This type of effect can
 * only be applied once during your turn."
 *
 * Returns the yes/no prompt to raise after an Infected was defeated, or
 * undefined when the seat has no such Ammunition in its Play Area or has
 * already used the effect this turn. Raise it ONCE per explore, not once per
 * defeated Infected — the prompt id is keyed on the Ammunition instance, so a
 * second copy would collide with the first.
 */
export function ammoUpgradePrompt(state: GameState, seat: number): Prompt | undefined {
  const player = state.seats[seat];
  if (player === undefined) return undefined;
  if (player.ammoX10UpgradeUsedThisTurn === true) return undefined;
  const ammoId = player.playArea.find(id => {
    const inst = state.cards[id];
    const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
    return (def?.ammoEffects ?? []).some(e => e.kind === 'onDefeatTrashForAmmoX30');
  });
  if (ammoId === undefined) return undefined;
  const inst = state.cards[ammoId];
  const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
  return {
    id: `am006-${seat}-${ammoId}-v${state.version}`,
    seat,
    text: `${def?.name ?? 'Ammo x20'}: Trash this Ammunition to gain 1 "Ammo x30"?`,
    options: ['Yes', 'No'],
    payload: { kind: 'am006Choose', ammoInstanceId: ammoId },
  };
}

/**
 * AM-007 Ammo x30: "you can move this Ammunition to the top of your
 * Inventory" — a CHOICE, so the end of the turn asks instead of moving it
 * automatically. Returns the prompt for the FIRST eligible, not-yet-declined
 * copy.
 */
export function recycleAmmoPrompt(state: GameState, seat: number): Prompt | undefined {
  const player = state.seats[seat];
  if (player === undefined) return undefined;
  if (player.exploredOrAttackedThisTurn === true) return undefined;
  const declined = new Set(player.recallDeclined ?? []);
  const ammoId = player.playArea.find(id => {
    if (declined.has(id)) return false;
    const inst = state.cards[id];
    const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
    return (def?.ammoEffects ?? []).some(e => e.kind === 'recycleToInventoryTopAtTurnEndIfDidNotExplore');
  });
  if (ammoId === undefined) return undefined;
  const inst = state.cards[ammoId];
  const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
  return {
    id: `am007-${seat}-${ammoId}-v${state.version}`,
    seat,
    text: `${def?.name ?? 'Ammo x30'}: move this Ammunition to the top of your Inventory?`,
    options: ['Move to Inventory', 'Leave in Play Area'],
    payload: { kind: 'am007Choose', ammoInstanceId: ammoId },
  };
}

/** True when the seat's character has the Barry Burton chain ability. */
export function hasBarryChain(abilities: ReadonlyArray<{ readonly kind: string }>): boolean {
  return abilities.some(a => a.kind === 'onDefeatChainLowerHp');
}

/** Downed/dead helper shared with the explore reducer. */
export function isDownedOrDead(player: PlayerState | undefined): boolean {
  return player?.downed === true || player?.dead === true;
}
