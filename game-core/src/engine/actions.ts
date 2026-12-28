import type { GameState, Action, PlayerState, CardDef, CardInstance, WeaponEffect, Prompt, CardReveal, TargetReason, WeaponTag, ItemEffect, AttackResult, CharacterAbility } from '../types';
import { validateAction } from './validate';
import { draw, drawWithReshuffle, discardHand } from './deck';
import { revealTop, revealBottom, sendToBottom, shuffleBack, insertAt, deckCount } from './mansion';
import { resolveExplore, computeDamage, resolveMultiExplore, grantedExploresFor, exploreDamage, coopAllocationChoices, weaponBaseDamage } from './explore';
import type { MultiExploreTarget, ExploreParams, ExploreWeapon } from './explore';
import { isNemesisPursuit, withNemesisPursuitBuff, applyNemesisPursuit, nemesisPursuitBuff, NEMESIS_PURSUIT_ID } from './nemesisPursuit';
import { applyOutbreakRevealEffects, outbreakTrapDamage, kevlarJacketPreventsDamage, applyDamageWithKevlar } from './outbreak';
import { flipDown, levelForDecorations, abilitiesForLevel } from './characters';
import { applyVersusDefeat, resolveVersusLoot, versusLevel } from './versus';
import { applySpeedToWrapper } from './speedIntegration';
import { b4mApplyCountdownExcess, b4mApplyGuessResult, b4mAssistPromptFor, b4mAttachKeyItem, b4mGainKeyItemFromOutside, b4mShuffleRandomResourcePile, b4mBottomCountdownCard, b4mBuyCostSurcharge, b4mClearCountdown, b4mCountAttachedNamed, b4mCountdownRevealable, b4mCvirusTrashPrompt, b4mEligibleAssistSeats, b4mEligibleExplosiveSeats, b4mExplosiveInResourceArea, b4mExplosivePromptFor, b4mHealCountdownZombieReveal, b4mLocationBattleEffects, b4mSearchMansionForNamed, b4mApplySiege, b4mSiegeShufflePrompt, b4mTurnOrder, moveB4mCardToCountdown, b4mPayAssistCost, b4mResolveCountdownLeavers, recordB4mExplore, revealB4mLocation } from './backForMore';
import { b4mMercenaryAddToCombo, b4mMercenaryAddTurns, b4mMercenaryAfterTurnEnd, b4mMercenaryCollectDefeated, b4mMercenaryRevealFx, b4mTimeBonusPlusOwners, b4mTimeBonusPlusPrompt } from './b4mMercenary';
import { canPlayFromDiscard, isHeldWeaponDue, maxWeaponUses, proximityBombAmount, proximityBombsInPlayArea, weaponUsesThisTurn } from './weaponReuse';
import { b4mCampaignSkillActive, b4mCampaignExploreDamage, b4mCampaignEndOfTurnDraws, b4mCampaignDefeatGold, b4mCampaignInfectedDamageReduction, b4mCampaignMarkDefenseUsed, b4mCampaignCountdownBonus, b4mFieldMedicPrompt, b4mFieldMedicApply } from './campaignSkills';
import {
  characterAbilities,
  cardsOnDamageTakenDuringTurn,
  applyHpLoss,
  movesDiscardToInventoryOnDefeat,
  singleWeaponAmmoDiscount,
  chosenWeaponTypeAmmoDiscount,
  partnerAttachedDamageBonus,
  partnerAttachCap,
  attachEligibleHandCards,
  herbTrashDamageBonus,
  hasDoubleDamageOnBothHerbs,
  hasPerfectExploreReward,
  plusDamageIfTwoOrMoreWeapons,
  dualWieldBonus,
  healOnDefeatWithWeaponTag,
  exploreBonusIfAmmoAbove,
  plusTagDamageIfAmmoAbove,
  plusTagDamage,
  actionDiscardDamage,
  rifleAndKnifeBonus,
  multiExplorePerPlayerBonus,
  useAnotherCharacterAvailable,
  markUseAnotherCharacterUsed,
  queueJillNegatePrompt,
  queueHunkReductionPrompt,
  queueWeskerReductionPrompt,
  queueChrisL1ReductionPrompt,
  queueXpDamageReductionPrompt,
  attachedKevlarId,
  heldAc012Id,
  heldAc008Id,
  discardKnives,
  queueAc012Prompt,
  queueAc008Prompt,
  queueKevlarJacketPrompt,
  queueSloughArmorPrompt,
  baseDamageBonusIfHpAtMost,
  isImmuneToInfectionEffects,
  applyInfectionDecreaseDraws,
  ammoReqForWeapon,
  passiveDamageBonus,
  exploreGoldBonus,
  ammunitionCardBonus,
  actionBonus,
  trashEffectBonus,
  explosivesGoToDiscard,
  canAttachToCharacter,
  isExplosive,
  infectedDamageReduction,
  allDamageReduction,
  exploreDamageIfHpAtMost,
  exploreBonusIfFullHp,
  exploreDamagePerMissingHp,
  exploreDamagePerHealedCharacter,
  stunRodChargeCost,
  stunRodChargeAmount,
  applyHealTracking,
  exploreBigHandBonus,
  exploreActionsBonus,
  exploreDamageIfNoPartnerLowHp,
  payExploreDebt,
  knifeWeaponsUsedThisTurn,
  exploreOnInfectedDefeat,
  trashCardFromDiscardOnInfectedDefeat,
  trashCardFromDiscardGainCardCostingUpTo20MoreOnInfectedDefeat,
  applyRicardoDamage,
  applyYokoSubstitution,
  applyTrashTopFromDiscardOnBigHit,
  trashTopFromDiscardIds,
  jakeDefeatDecorationBonus,
  ricardoReduction,
  queueRicardoL2Prompt,
  leaderAbilities,
  seatAbilities,
  partnerAbilities,
  characterSource,
    buyCostAfterReduction,
  isPistolWeapon,
  leaderInfectedReduction,
  leaderInfectedSelfDamageReduction,
  markLeonL2ReductionUsed,
  queueLeonL2ReductionPrompt,
  markChrisL1ReductionUsed,
  chrisL2TopOfMansion,
  markChrisL2TopUsed,
  chrisL2CanDrawOnTrash,
  emptyHandDamage,
  extraDamageTakenWhenNotDefeated,
  plusDamagePerUnusedAction,
  effectiveWeaponTags,
  } from './abilities';
import { sumBonuses, applyBonusPools, marketPileIdFor, returnTrashedCardsToPiles } from './cards';
import { advanceTurn, isTurnEligible } from './turn';
import { startTurn } from './game';
import { gainCard } from './gainCard';
import { dropEmptyPrompts } from './prompts';
import { requiredAmmoForExplore, exploreAmmoReq } from './ammo';
import { makeRng, shuffle, nextInt } from '../util/rng';

import { resolveAllyExplore, allyExploreUsedWeaponIds } from './allyExplore';
import { leonTrashClaimAvailable, markLeonTrashClaimUsed, revealDiscardForDamageAbility,
  markRevealDiscardForDamageUsed, helenaLowHpDrawAvailable, hasChoosePlayerOnDefeat, ashleyImmuneToInfected, ashleyResoluteBottomInfectedPerTwo } from './abilities';
import { advanceDraft, moveXp, applyUseSkill, resolveSkillXpAmount, activeSkillEffects, exploreSkillDamageBonus, exploreExplosiveDamage, skillDamageReduction, skillGiantKillingThreshold, skillLethalReplacementAmount, skillHealAmountBonus, skillHealTrashFromDiscard, consumeNegateDamage, consumeInfectedEffectReaction, removePartnerSkill } from './skill';
import { applyMercenariesRevealEffects, applyMercenariesDefeatEffects, applyMercenariesNotDefeatedEffects, applyMercenariesOnDefeatAbilities, ammoUpgradePrompt, recycleAmmoPrompt, gainAmmoCard, gainCopy, gainCopyTracked, dealDamageToCharacter, dealRevealAoeDamage, removeInstanceEverywhere, ownerSeatOf, decorationDelta } from './mercenaries';
import { applyB4mRevealEffects } from './b4mInfected';

import { applyNightmareRevealEffects, applyNightmareDefeatEffects, applyNightmareNotDefeatedEffects, nightmareWeaponGains, nightmareWeaponPrompts, applyMindControlCopy } from './nightmare';
import { revealLocation, topLocationId, locationEndOfTurnDraws, hasTrashOnSecondGain, nextCubeCost, addCube, locationXpOnTrash, locationBuyCostReduction, hasFreeActionPlay, hasFreeActionRepeat, affordableMarketActions, locationInfectedHpBonus, hasPostTurnCleanup, hasArmedPostTurnCleanup,
  beginPostTurnCleanup, applyPostTurnCleanupChosen, pileHasXpToken, xpTokenPiles, addXpTokenToPile, mansionRevealBlocked, applyRevealEffects, clockLocationIntoPlay, parlorGoldCost, shedXpCost, pillarInvested, readingRoomInvested, statueCorridorInvested, stairwayInvested, storeroomRearrangeInvested } from './locations';
import { MERCENARIES_CARDS } from '../data/mercenaries';
import { CUSTOM_CARDS } from '../data/custom';
import { PREMIER_CARDS } from '../data/cards';
import { ammoX10CountInDiscard, saddlerAmmoGrantPerPlayer, shuffleCopyIntoMansion, trashHighestDamageUsedWeapons, tyrantUltimateAbyssRoll } from './customInfected';
import { attachCounterToSeat, returnCountersForNewlyDowned, returnCountersToSupply } from './counters';
import { hasFreePistolTrashAtEnd, mansionAmmoBonusReduction, hasMansionAttachmentEffect, infectedHordeBonus, finalActionBonus, virusMutatesBonus, hasShotgunTwicePerTurn, mazeDamagePenalty, hasSurvivalHorror, hasShortSupplys, applyShortSupplysHeal, rebeccaDiscardGoldBonus, checkWinBase } from './game';
import { storeroomInvestors, suspendedCeilingInvested, gardenInvested, greenhouseInvested, helipadInvested, exhibitionInPlay, cardXp, addCardXp, removeCardXp, locationInstanceId, gainInfections, diningHallInPlay, entranceHallInvested, elevatorInvested, pileXpCount, removePileXp } from './locations';

function cardDef(state: GameState, instanceId: string | undefined): CardDef | undefined {
  if (instanceId === undefined) return undefined;
  const inst = state.cards[instanceId];
  if (!inst) return undefined;
  return state.cardDefs[inst.cardId];
}

/**
 * Reactive trash windows (AC-018, AC-042, Jill L2) name a card that was in a
 * seat's hand when the window opened. A reveal effect can Down that seat before
 * the window is answered, and `flipDown` merges the hand into the Inventory —
 * so the resolver must look in every seat-owned zone, not just `hand`, or the
 * "trashed" card would stay in the Inventory and also be returned to its pile.
 */
function seatOwnsCard(player: PlayerState, instanceId: string): boolean {
  return player.hand.includes(instanceId)
    || player.inventory.includes(instanceId)
    || player.discard.includes(instanceId)
    || player.playArea.includes(instanceId);
}

function removeOwnedCard(player: PlayerState, instanceId: string): PlayerState {
  const keep = (ids: readonly string[]): readonly string[] => ids.filter(id => id !== instanceId);
  return {
    ...player,
    hand: keep(player.hand),
    inventory: keep(player.inventory),
    discard: keep(player.discard),
    playArea: keep(player.playArea),
  };
}

/**
 * CIT-001 Storage Box: finish the item's move phase. Runs when the player
 * answers `Done` (or has no cards left to move):
 *   1. check the storage count (>= 15) BEFORE shuffling (Manny's ordering),
 *   2. shuffle the shared storage deck,
 *   3. only then append the Rocket Launcher (we-008) to the BOTTOM (the end of
 *      the array, since index 0 is the top).
 * Also arms the seat's storage-draw allocation for the end-of-turn refill.
 */
function completeStorageBox(state: GameState, seat: number, prompts: readonly Prompt[]): GameState {
  let storage = [...(state.storage ?? [])];
  const addRocketLauncher = storage.length >= 15;

  const mixed = shuffle(makeRng(state.rngState), storage);
  storage = mixed.value;
  let rngState = mixed.rng.s;
  let cards = state.cards;
  let cardDefs = state.cardDefs;

  if (addRocketLauncher) {
    // we-008 is pulled into `cardDefs` by the card's `dependencies`, but guard
    // for a room built without it so the instance can never be unregistered.
    // Only add the Rocket Launcher once per game — skip if one is already in storage.
    const alreadyHasRocketLauncher = storage.some(id => {
      const inst = cards[id];
      return inst?.cardId === 'we-008';
    });
    if (!alreadyHasRocketLauncher) {
      if (cardDefs['we-008'] === undefined) {
        const def = PREMIER_CARDS.find(c => c.id === 'we-008');
        if (def !== undefined) cardDefs = { ...cardDefs, [def.id]: def };
      }
      let n = 1;
      while (cards[`we-008#storage${n}`] !== undefined) n++;
      const launcherId = `we-008#storage${n}`;
      cards = {
        ...cards,
        [launcherId]: { instanceId: launcherId, cardId: 'we-008', location: { zone: 'storage', index: storage.length } },
      };
      storage = [...storage, launcherId];
    }
  }

  return {
    ...state,
    rngState,
    cards,
    cardDefs,
    storage,
    prompts,
    seats: state.seats.map(s => (s.seat === seat ? { ...s, storageDrawPending: true } : s)),
  };
}

/** Sum attachment damage bonuses for the given weapon tags. */
function attachmentDamageBonusForTags(tags: readonly string[], bonusByTag: Map<string, number>): number {
  let total = 0;
  for (const tag of tags) {
    total += bonusByTag.get(tag) ?? 0;
  }
  return total;
}

/**
 * Distinct weapon instance ids, order preserved. One entry in an explore
 * action's `weapons` array is one USE, so a weapon declared twice (Leon L2:
 * pay the ammo twice, effect and damage twice) is still ONE card — the play
 * area, trash and explosive lists must not pick up a second copy of it.
 */
function uniqueWeapons(ids: readonly string[]): string[] {
  const out: string[] = [];
  for (const id of ids) {
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

/** Every weapon instance currently in a Resource Area pile (EX-003 Weapon Case,
 *  which lets the taker choose any weapon from the Resource Area). Pass
 *  `maxCost` to keep only weapons costing no more than that (IT-000 Antique
 *  Coin, whose gain is limited to its own cost). */
function marketWeaponIds(state: GameState, maxCost?: number): string[] {
  const out: string[] = [];
  for (const pile of Object.values(state.marketPiles)) {
    // Antique Coin: only the top card of each pile is visible/available.
    const topId = pile.cards[0];
    if (topId === undefined) continue;
    const def = cardDef(state, topId);
    if (def?.type !== 'weapon') continue;
    if (maxCost !== undefined && (def.cost ?? Infinity) > maxCost) continue;
    out.push(topId);
  }
  return out;
}

/** CAC-003 Change of Outfit: every TOP card of a Resource Area pile (any type)
 *  costing no more than `maxCost` — the gain is "a card from the resource area
 *  up to the combined cost of the trashed cards", not a weapon-only gain. */
function marketCardIds(state: GameState, maxCost: number): string[] {
  const out: string[] = [];
  for (const pile of Object.values(state.marketPiles)) {
    const topId = pile.cards[0];
    if (topId === undefined) continue;
    const def = cardDef(state, topId);
    if (def === undefined || def.cost === undefined) continue;
    if (def.cost > maxCost) continue;
    out.push(topId);
  }
  return out;
}

/**
 * Unofficial Expansion: EX-002 Special Rocket Launcher. While attached to the
 * exploring Character, the launcher auto-defeats the next Infected with `hp` or
 * more Health revealed during an explore, then is removed from the game.
 * Returns the launcher instance id to remove, or undefined when it does not fire.
 */
function specialRocketLauncherId(state: GameState, seat: number, revealed: CardDef): string | undefined {
  if (revealed.type !== 'infected') return undefined;
  const player = state.seats[seat];
  if (player === undefined) return undefined;
  for (const id of player.attached) {
    const def = cardDef(state, id);
    const eff = (def?.weaponEffects ?? []).find(e => e.kind === 'attachOnGainDefeatInfectedAtOrAboveHp');
    if (eff !== undefined && eff.kind === 'attachOnGainDefeatInfectedAtOrAboveHp' && (revealed.hp ?? 0) >= eff.hp) {
      return id;
    }
  }
  return undefined;
}

/** Remove the EX-002 launcher from the exploring Character and the game. */
function consumeSpecialRocketLauncher(state: GameState, seat: number, launcherId: string): GameState {
  return {
    ...state,
    removed: [...state.removed, launcherId],
    seats: state.seats.map(s => (s.seat === seat
      ? { ...s, attached: s.attached.filter(id => id !== launcherId) }
      : s)),
  };
}

/**
 * CH-032 Zombie B: "When a character's infection level increases by 1 or more
 * due to an effect, you may trash an infection card from your hand. If you do,
 * increase that character's infection level by 1 more."
 *
 * Returns one prompt per Zombie B player who can react to `affectedSeat`'s
 * increase. The reaction is resolved by trashing an infection card from their
 * hand and drawing a fresh infection onto the affected character.
 */
function zombieBPrompts(state: GameState, affectedSeat: number, version: number): Prompt[] {
  const out: Prompt[] = [];
  const affectedName = state.seats[affectedSeat]?.name ?? 'A character';
  for (const s of state.seats) {
    if (s.dead || s.isInfectedCharacter !== true) continue;
    if (!seatAbilities(state, s.seat).some(a => a.kind === 'zombieBInfectionIncrease')) continue;
    const infectionInHand = s.hand.filter(id => state.cards[id]?.cardId.startsWith('in-'));
    if (infectionInHand.length === 0) continue;
    out.push({
      id: `zombie-b-${s.seat}-${version}`,
      seat: s.seat,
      text: `${affectedName}'s Infection Level increased. Trash an Infection card from your hand to increase it by 1 more?`,
      options: [...infectionInHand, 'Decline'],
      payload: { kind: 'zombieBInfectionIncrease', targetSeat: String(affectedSeat) },
    });
  }
  return out;
}

/** True when the instance is the Green Herb (the only card with this effect). */
function isGreenHerb(state: GameState, instanceId: string): boolean {
  return (
    cardDef(state, instanceId)?.itemEffects?.some(e => e.kind === 'healFixed20OrTrashWithSecondFor60') ??
    false
  );
}
/** True when the instance is a Red Herb (the only card with this effect). */
function isRedHerb(state: GameState, instanceId: string): boolean {
  return (
    cardDef(state, instanceId)?.itemEffects?.some(e => e.kind === 'healSelfAndPartnerToFull') ??
    false
  );
}

/**
 * Rebecca L1: "Cards you trash via effects may go to other players' discard
 * piles instead." After an effect trashes a card, offer a redirect prompt
 * (option 0 = leave it in the trash). Only fires for Rebecca at L1+ with
 * living opponents.
 */
function trashRedirectPrompt(
  state: GameState,
  seat: number,
  trashedId: string,
  prompts: GameState['prompts'],
  version: number
): GameState['prompts'] {
  if (!seatAbilities(state, seat).some(a => a.kind === 'trashRedirectToPlayerDiscard')) {
    return prompts;
  }
  const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed);
  if (others.length === 0) return prompts;
  const def = cardDef(state, trashedId);
  return [
    ...prompts,
    {
      id: `redirect-${trashedId}-v${version}`,
      seat,
      text: `${def?.name ?? trashedId} was trashed. Send it to a player's discard pile instead?`,
      options: ['Leave in trash', ...others.map(s => String(s.seat))],
      payload: { kind: 'trashRedirect', instanceId: trashedId },
    },
  ];
}

export function withBonusesAndDraws(player: PlayerState, def: CardDef, rngState: number): { player: PlayerState; rngState: number } {
  const bonuses = sumBonuses([def]);
  const pools = applyBonusPools(
    {
      turnAmmo: player.turnAmmo,
      turnGold: player.turnGold,
      actionsLeft: player.actionsLeft,
      buysLeft: player.buysLeft,
      exploresLeft: player.exploresLeft,
    },
    bonuses,
  );

  let hand = player.hand;
  let inventory = player.inventory;
  let discard = player.discard;
  let nextRng = rngState;

  if (pools.draws > 0 && (player.inventory.length > 0 || player.discard.length > 0)) {
    // "draw X from Inventory (reshuffle discard if needed)" — rulebook +X Cards
    const d = drawWithReshuffle({ deck: player.inventory, discard: player.discard, count: pools.draws, rngState });
    hand = [...hand, ...d.hand];
    inventory = d.deck;
    discard = d.discard;
    nextRng = d.rngState;
  }

  const nextPlayer: PlayerState = {
    ...player,
    hand,
    inventory,
    discard,
    turnAmmo: pools.pools.turnAmmo,
        turnGold: pools.pools.turnGold,
        actionsLeft: pools.pools.actionsLeft,
        buysLeft: pools.pools.buysLeft,
        exploresLeft: pools.pools.exploresLeft,
      };

      return { player: nextPlayer, rngState: nextRng };
    }

/**
 * Choke point: a Character whose Health is reduced to 0 or less is downed.
 *
 * Rulebook ("Penalty for Losing all Your Character's Health"): turn the
 * Character face down and shuffle the Hand and Discard Pile into the
 * Inventory; cards attached to the Character stay attached. The Character
 * revives at the start of its next turn (see `startTurn`), losing 20 max
 * Health, and is permanently defeated if that drops max Health to 0 or less.
 * Outbreak adds that a face-down Character is out of the game: it cannot be
 * targeted by effects and its Infection Level cannot rise.
 *
 * Outbreak's INFECTED Characters are the exception: they are never turned face
 * down. Losing all Health kills them permanently — the seat is `dead`, out of
 * the game, with no revive step (RE3 rulebook: "If an Infected Character dies,
 * that Infected Character's Player is now out of the game.").
 *
 * Runs after EVERY action so no damage source (explore reveal, reveal-time
 * infected effect, event card, action effect, attack) can be missed. The
 * explore path applies the down inline first because AC-050 Resuscitate can
 * intercept it; this hook skips seats that are already downed.
 */
function applyDownedHooks(next: GameState): GameState {
  let state = next;
  for (const seat of state.seats) {
    if (seat.dead || seat.hp > 0) continue;
    // Back For More Mercenary Mode (p.24): "A Character at 0 Health is
    // eliminated" — there is no face-down/revive step. The Explore path may
    // already have flipped the seat face down inline before this hook runs, so
    // convert either state straight to `dead`. While a Resuscitate prompt is
    // open the seat is still alive, so the elimination waits for the answer.
    if (state.b4mMercenary !== undefined
      && state.pendingResuscitate?.seat !== seat.seat) {
      state = {
        ...state,
        seats: state.seats.map(s => (s.seat === seat.seat
          ? { ...s, hp: 0, downed: false, dead: true, pendingReanimate: undefined }
          : s)),
      };
      continue;
    }
    if (seat.downed) continue;
    // Outbreak: an Infected Character is NEVER turned face down. A Character
    // who reanimated as an Infected Character is out of the game when its
    // Health reaches 0 — it dies for good (no revive, no reanimation). The
    // seat keeps every card it gained, exactly like any Permanently Defeated
    // Character ("keep all cards you have Gained ... until the game is over").
    if (seat.isInfectedCharacter === true) {
      state = {
        ...state,
        seats: state.seats.map(s => (s.seat === seat.seat
          ? { ...s, hp: 0, downed: false, dead: true, pendingReanimate: undefined }
          : s)),
      };
      continue;
    }
    let rngState = state.rngState;
    const flipResult = flipDown(
      {
        hp: 0,
        maxHp: seat.maxHp,
        decorations: seat.decorations,
        level: seat.level,
        downed: seat.downed,
        dead: seat.dead,
        hand: seat.hand,
        discard: seat.discard,
        inventory: seat.inventory,
      },
      (items) => {
        const r = shuffle(makeRng(rngState), items);
        rngState = r.rng.s;
        return r.value;
      },
    );
    state = {
      ...state,
      rngState,
      seats: state.seats.map(s => (s.seat === seat.seat
        ? {
            ...s,
            downed: flipResult.downed,
            hand: flipResult.hand,
            discard: flipResult.discard,
            inventory: flipResult.inventory,
          }
        : s)),
    };
    // Final Action: when a character loses all health, remove this attachment.
    const faBonus = finalActionBonus(state);
    if (faBonus.attachmentIds.length > 0) {
      const remainingAttachments = (state.mansionAttachments ?? []).filter(id => !faBonus.attachmentIds.includes(id));
      state = {
        ...state,
        mansionAttachments: remainingAttachments,
        removed: [...state.removed, ...faBonus.attachmentIds.filter(id => !state.removed.includes(id))],
      };
    }
  }
  return state;
}

/**
 * Applies one validated action, then runs the damage-taken character hooks.
 *
 * Ada (Nightmare CH-043) L1 - "During your turn, if Ada takes damage, you get
 * +2 cards" - is implemented here as a post-action pass instead of being
 * sprinkled through each individual damage site: damage reaches a seat from
 * many places (explore reveal, reveal-time infected effects, event cards,
 * action effects), and the card only cares that the seat took damage while it
 * was that seat's turn. One choke point covers every source and cannot drift
 * out of sync when a new damage source is added.
 */
/**
 * B4M-CH-007 Chris L2 - "Once during your turn, when you Trash a card, get
 * +1 card." A post-action pass: any action that grew the removed-from-game
 * list while it was his turn qualifies (once per turn). One choke point covers
 * every trash source (weapons trashed after use, effects that trash, explores).
 */
/**
 * PR-004 Jim Chapman L2: "During your turn, when an Infected is revealed, you can
 * Gain 2 'Ammo x10'. In that case, move all revealed Infected to the bottom of the
 * Mansion." Raised after the explore (the revealed Infected have already been
 * placed); accepting pays the Ammo and forces every revealed Infected still in the
 * Mansion to the very bottom, overriding a shuffle-back.
 */
function applyJimRevealHook(prev: GameState, next: GameState, action: Action): GameState {
  if (action.type !== 'explore') return next;
  const seat = action.seat;
  const player = next.seats[seat];
  if (player === undefined || player.dead || player.downed) return next;
  if (next.activeSeat !== seat) return next;
  const ability = characterAbilities(next, seat).find(a => a.kind === 'onInfectedRevealedAmmoBottom');
  if (ability === undefined || ability.kind !== 'onInfectedRevealedAmmoBottom') return next;
  let revealed: readonly string[] = [];
  for (let i = next.log.length - 1; i >= 0; i--) {
    const a = next.log[i]?.action as { type?: string; revealedInstanceIds?: readonly string[] } | undefined;
    if (a?.type === 'explore') {
      revealed = a.revealedInstanceIds ?? [];
      break;
    }
  }
  const infectedInDeck = revealed.filter(id => {
    const def = next.cardDefs[next.cards[id]?.cardId ?? ''];
    return def?.type === 'infected' && next.mansionDeck.includes(id);
  });
  if (infectedInDeck.length === 0) return next;
  if (next.prompts.some(p => p.payload?.kind === 'jimRevealAmmo')) return next;
  return {
    ...next,
    prompts: [...next.prompts, {
      id: `jim-reveal-${seat}-v${next.version}`,
      seat,
      text: 'Jim Chapman: gain 2 "Ammo x10" and move the revealed Infected to the bottom of the Mansion?',
      options: ['Gain 2 Ammo x10', 'Decline'],
      payload: { kind: 'jimRevealAmmo', ids: infectedInDeck.join(','), ammo: String(ability.ammo) },
    }],
  };
}

function applyTrashDrawHook(prev: GameState, next: GameState, action: Action): GameState {
  if (!('seat' in action)) return next;
  const seat = action.seat;
  if (!chrisL2CanDrawOnTrash(next, seat)) return next;
  if (next.removed.length <= prev.removed.length) return next;
  const player = next.seats[seat] as PlayerState | undefined;
  if (player === undefined) return next;
  const d = drawWithReshuffle({ deck: player.inventory, discard: player.discard, count: 1, rngState: next.rngState });
  return {
    ...next,
    rngState: d.rngState,
    usedStartOfTurnAbilities: { ...(next.usedStartOfTurnAbilities ?? {}), drawCardOnTrashOncePerTurn: true },
    seats: next.seats.map(s => (s.seat === seat
      ? { ...s, hand: [...s.hand, ...d.hand], inventory: d.deck, discard: d.discard }
      : s)),
  };
}

/**
 * End-of-turn processing, shared by the `endTurn` action and the
 * CAC-013 "From Bad to Worse" resolution (which must finish the turn
 * AFTER the target has discarded). `nextBase` carries the version bump
 * and the log entry to record.
 */
/** MA-042: +Damage when the exploring seat is the last living seat this Round. */
function b4mLastPlayerAttackBonus(state: GameState, seat: number, def: CardDef | undefined): number {
  if (def?.type !== 'infected') return 0;
  const effect = (def.infectedEffects ?? []).find(e => e.kind === 'onRevealPlusAttackIfLastPlayer');
  if (effect === undefined || effect.kind !== 'onRevealPlusAttackIfLastPlayer') return 0;
  const alive = state.seats.filter(isTurnEligible).map(s => s.seat);
  if (alive.length === 0) return 0;
  return seat === Math.max(...alive) ? effect.amount : 0;
}

/** Printed names of the Infected attached to a Character (MA-016 / MA-070). */
function b4mAttachedInfectedNames(state: GameState, player: PlayerState): readonly string[] {
  return player.attached.map(id => state.cardDefs[state.cards[id]?.cardId ?? '']?.name ?? '');
}

function applyEndOfTurn(state: GameState, seat: number, nextBase: { version: number; log: GameState['log'] }): GameState {
  const action = { type: 'endTurn' as const, seat };
      void action;
      const player = state.seats[seat] as PlayerState;

      // ch-005q Jill L2: "At the end of a turn, Jill can choose up to 3 cards
      // to keep and draws till she has 5." First pass raises the retention
      // prompt and returns WITHOUT advancing the turn (the host gates
      // auto-startTurn on pending prompts); the resolver then re-enters this
      // function with `pendingKeepEndOfTurn` set and the discard/draw below
      // keep those cards and refill to the hand size.
      const keepAbility = characterAbilities(state, seat).find(a => a.kind === 'endOfTurnKeepUpToAndDrawTo');
      const keep = keepAbility !== undefined && keepAbility.kind === 'endOfTurnKeepUpToAndDrawTo' ? keepAbility : undefined;
      let keptIds: readonly string[] = [];
      if (keep !== undefined && !player.downed && !player.dead) {
        if (player.hand.length > keep.keep) {
          const pending = player.pendingKeepEndOfTurn;
          if (pending === undefined) {
              return {
              ...state,
              ...nextBase,
              prompts: [...state.prompts, {
                id: `eotKeep-${seat}-v${state.version + 1}`,
                seat,
                text: `Keep up to ${keep.keep} cards from your hand — the rest are discarded, then you draw back up to ${keep.handSize}.`,
                options: [...player.hand, 'None'],
                payload: { kind: 'jillEndOfTurnKeep', keepLimit: String(keep.keep), handSize: String(keep.handSize) },
              }],
            };
          }
          keptIds = pending;
        } else {
          // At/under the keep limit: keep the whole hand automatically — no
          // prompt — then draw up to the hand size.
          keptIds = player.hand;
        }
      }

      // CIT-001 Storage Box: the end-of-turn refill is the draw that builds
      // next turn's hand, so the Inventory/storage split for it is chosen
      // here. The prompt is raised BEFORE any end-of-turn mutation, so the
      // resolver can safely re-enter this function.
      const preflightExtraDraws = (player.pendingEndOfTurnDraws ?? 0) + locationEndOfTurnDraws(state, seat);
      const preflightDrawCount = keep !== undefined
        ? Math.max(keep.handSize - keptIds.length, 0)
        : 5 + preflightExtraDraws;
      if (
        player.storageDrawPending === true
        && !player.downed
        && !player.dead
        && player.pendingStorageDrawCount === undefined
        && preflightDrawCount > 0
        && (state.storage ?? []).length > 0
      ) {
        const maxFromStorage = Math.min((state.storage ?? []).length, preflightDrawCount);
        const options = Array.from({ length: maxFromStorage + 1 }, (_, k) =>
          `Storage ${k} / Inventory ${preflightDrawCount - k}`);
        return {
          ...state,
          ...nextBase,
          prompts: [...state.prompts, {
            id: `storageDraw-${seat}-v${state.version + 1}`,
            seat,
            text: `Storage Box: choose how many of your ${preflightDrawCount} cards to draw from storage.`,
            options,
            payload: { kind: 'storageDrawAllocation', drawCount: String(preflightDrawCount) },
          }],
        };
      }

      // End-of-turn recall choices (AM-007 Ammo x30, CW-025 Elephant Killer)
      // used to be applied automatically here. They are printed "you can"
      // CHOICES, so endTurnWithRecallChoice asks the player instead; declining
      // leaves the card in the Play Area and it is discarded like any other
      // unused card.
      const recalledOrRecycled = new Set<string>();

      // B4M-WE-025 Remote Bomb: a copy put into the Play Area unused THIS turn is
      // exempt from the end-of-turn Play Area discard. It stays on the table
      // and becomes a mandatory Explore weapon next turn.
      const heldThisTurn = Object.entries(player.heldWeaponTurns ?? {})
        .filter(([id, heldTurn]) => heldTurn === state.turnNumber && player.playArea.includes(id))
        .map(([id]) => id);
      const heldThisTurnSet = new Set(heldThisTurn);

      // B4M-MA-086 Mounted Turret: an Event in the Play Area is never discarded
      // at end of turn. The turn it is USED as a Weapon, it leaves the game
      // instead (checked below before the Play Area is discarded).
      const b4mPlayAreaWeaponIds = player.playArea.filter(
        id => cardDef(state, id)?.playAreaWeapon === true,
      );
      const b4mUsedPlayAreaWeaponIds = b4mPlayAreaWeaponIds.filter(
        id => weaponUsesThisTurn(state, seat, id) > 0,
      );
      const b4mKeptPlayAreaWeaponSet = new Set(
        b4mPlayAreaWeaponIds.filter(id => !b4mUsedPlayAreaWeaponIds.includes(id)),
      );

      // CW-037 Proximity Bomb: "At end of turn this card stays in play" — an
      // armed Bomb in the Play Area is exempt from the end-of-turn discard on
      // EVERY turn until a trigger trashes it.
      const proximityKeptIds = proximityBombsInPlayArea(state, seat);
      const proximityKeptSet = new Set(proximityKeptIds);

      const dh = discardHand({ hand: player.hand.filter(id => !keptIds.includes(id)), discard: player.discard });
      const dh2 = discardHand({
        hand: player.playArea.filter(id =>
          !recalledOrRecycled.has(id)
          && !heldThisTurnSet.has(id)
          && !proximityKeptSet.has(id)
          && !b4mKeptPlayAreaWeaponSet.has(id)
          && !b4mUsedPlayAreaWeaponIds.includes(id)),
        discard: dh.discard,
      });

      // Mercenaries: weapons that were given "+X damage, Trash at the end of
      // this turn" (Custom Standard Sidearm, Reliable Blade) leave the game.
      // Only cards the seat still owns count: a delayed prompt (e.g. WE-050's
      // Gold choice resolving after its owner's turn ended) can leave a stale
      // id here, and trashing an id that now lives in another seat's zones
      // would duplicate it back into its market pile.
      const ownedNow = new Set<string>([
        ...player.hand,
        ...player.inventory,
        ...player.discard,
        ...player.playArea,
        ...player.attached,
        ...(player.partnerAttached ?? []),
      ]);
      const trashNow = (player.trashAtEndOfTurn ?? []).filter(id => ownedNow.has(id));
      const trashSet = new Set(trashNow);
      const discardAfterTrash = dh2.discard.filter(id => !trashSet.has(id));
      const b4mExpiredPlayAreaWeapons = b4mUsedPlayAreaWeaponIds.filter(
        id => !state.removed.includes(id) && !trashSet.has(id),
      );
      const removedAfterTrash = [
        ...state.removed,
        ...trashNow.filter(id => !state.removed.includes(id)),
        ...b4mExpiredPlayAreaWeapons,
      ];

      // Mansion attachment effects at end of turn (e.g., Rampage trashing
      // inventory cards). Applied to the active player's inventory. Cards the
      // player marked "Trash at the end of the turn" leave from ANY zone: an
      // effect may have moved the weapon into the Inventory since it was used.
      let currentInventory = player.inventory.filter(id => !trashSet.has(id));
      let currentRemoved = removedAfterTrash;
      let currentTrashCounts = { ...(state.attachmentTrashCounts ?? {}) };
      let currentAttachments = [...(state.mansionAttachments ?? [])];
      const attachmentsToRemove: string[] = [];

      for (const attId of currentAttachments) {
        const attDef = cardDef(state, attId);
        if (attDef?.attachmentEffects === undefined) continue;
        for (const effect of attDef.attachmentEffects) {
          if (effect.kind === 'trashTopInventoryAtTurnEnd') {
            // Trash the top N cards from inventory
            const toTrash = currentInventory.slice(0, effect.count);
            if (toTrash.length > 0) {
              currentInventory = currentInventory.slice(effect.count);
              currentRemoved = [...currentRemoved, ...toTrash.filter(id => !currentRemoved.includes(id))];
              // Update trash counter
              const currentCount = currentTrashCounts[attId] ?? 0;
              const newCount = currentCount + toTrash.length;
              currentTrashCounts[attId] = newCount;
              // Check if attachment should be removed
              if (newCount >= effect.removeAfter) {
                attachmentsToRemove.push(attId);
              }
            }
          }
        }
      }

      // Remove attachments that have reached their limit
      if (attachmentsToRemove.length > 0) {
        currentAttachments = currentAttachments.filter(id => !attachmentsToRemove.includes(id));
        currentRemoved = [...currentRemoved, ...attachmentsToRemove.filter(id => !currentRemoved.includes(id))];
        // Clean up counters for removed attachments
        for (const attId of attachmentsToRemove) {
          delete currentTrashCounts[attId];
        }
      }

      // Outbreak: if the active Player did not Explore the Mansion or
      // Attack an Infected Character this turn, increase their Infection
      // Level by 1 (draw the top Infection card, place it face up next to
      // the Character). Infected Characters cannot change their level.
      let infectionDeckOut = state.infectionDeck ?? [];
      const infectionCardsOut = [...(player.infectionCards ?? [])];
      // AC-023 Power of the t-Virus: at end of turn, if the player
      // explored or attacked an Infected Character, +1 Infection.
      const playedTVirus = player.playArea.some(id => cardDef(state, id)?.id === 'ac-023');
      if (
        state.infectionDeck !== undefined &&
        player.isInfectedCharacter !== true &&
        // Outbreak: a face-down Character is out of the game, so its
        // Infection Level cannot be raised for any reason.
        !player.downed &&
        !isImmuneToInfectionEffects(characterAbilities(state, seat), player.infectionCards) &&
        ((player.exploredOrAttackedThisTurn === true && playedTVirus) ||
          (player.exploredOrAttackedThisTurn !== true))
      ) {
        const [topInfection, ...restInfections] = infectionDeckOut;
        if (topInfection !== undefined) {
          infectionCardsOut.push(topInfection);
          infectionDeckOut = restInfections;
        }
      }

      // Infected Horde: if player didn't explore this turn, take damage instead.
      const hordeBonus = infectedHordeBonus(state);
      let hordeHp = player.hp;
      if (hordeBonus.damage > 0 && !player.exploredOrAttackedThisTurn && !player.downed && !player.dead) {
        const ric = applyRicardoDamage(state, seat, player.hp, hordeBonus.damage);
        state = ric.state;
        hordeHp = ric.hp;
      }

      // RC-002 Rebecca Chambers L1: if didn't explore this turn, heal at end of turn.
      // Self-healing belongs to the character whose ability it is: a Partner
      // Rebecca restores her OWN Health (partnerHp), never the Main's — the
      // same rule `healAtTurnStart` follows in startTurn. The condition is
      // seat-level because the Main and Partner explore at the same time.
      const didExploreOrAttack = player.exploredOrAttackedThisTurn === true;
      const mainHealAbility = characterAbilities(state, seat).find(a => a.kind === 'healIfDidNotExplore');
      if (mainHealAbility !== undefined && mainHealAbility.kind === 'healIfDidNotExplore' &&
          !didExploreOrAttack && !player.downed && !player.dead) {
        hordeHp = Math.min(player.maxHp, hordeHp + mainHealAbility.amount);
      }
      let partnerHpOut = player.partnerHp;
      const partnerHealAbility = partnerAbilities(state, seat).find(a => a.kind === 'healIfDidNotExplore');
      if (partnerHealAbility !== undefined && partnerHealAbility.kind === 'healIfDidNotExplore' &&
          !didExploreOrAttack && !player.downed && !player.dead && player.partnerInstanceId !== undefined) {
        partnerHpOut = Math.min(
          player.partnerMaxHp ?? player.maxHp,
          (player.partnerHp ?? player.hp) + partnerHealAbility.amount,
        );
      }

      const ctx = advanceTurn({
        seatCount: state.seats.length,
        activeSeat: seat,
        turnNumber: state.turnNumber,
        aliveSeats: state.seats.filter(isTurnEligible).map(s => s.seat),
        order: b4mTurnOrder(state),
      });

      // Downed players skip their turn: flipDown already merged
      // hand+discard into the inventory. Do NOT draw the end-of-turn 5 —
      // the revive branch of startTurn redraws and would silently drop
      // them (deck shrinkage bug: -5 cards per death).
      if (player.downed) {
        const downedPlayer: PlayerState = {
          ...player,
          hp: hordeHp,
          hand: [],
          inventory: player.inventory.filter(id => !trashSet.has(id)),
          discard: discardAfterTrash,
          attached: player.attached.filter(id => !trashSet.has(id)),
          partnerAttached: player.partnerAttached?.filter(id => !trashSet.has(id)),
          faceDownAttachedId: player.faceDownAttachedId !== undefined && trashSet.has(player.faceDownAttachedId)
            ? undefined
            : player.faceDownAttachedId,
          // B4M-MA-086 is never discarded at end of turn, even on a skipped
          // (downed) turn. A copy used this turn leaves the game instead.
          // CW-037 Proximity Bombs likewise stay in play (unless trashed this
          // turn by a trigger or a "trash at end of turn" marking).
          playArea: [...proximityKeptIds.filter(id => !trashSet.has(id)), ...b4mKeptPlayAreaWeaponSet],
          heldWeaponTurns: undefined,
          infectionCards: infectionCardsOut,
          storageDrawPending: undefined,
          pendingStorageDrawCount: undefined,
          b4mNoActionCardsThisTurn: undefined,
          b4mNoWeaponCardsThisTurn: undefined,
          trashAtEndOfTurn: undefined,
        };
        const downedRemoved = [
          ...currentRemoved,
          ...b4mUsedPlayAreaWeaponIds.filter(id => !currentRemoved.includes(id)),
        ];
        const downedState: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? downedPlayer : s)),
          removed: downedRemoved,
          activeSeat: ctx.activeSeat,
          turnNumber: ctx.turnNumber,
          ...(state.infectionDeck !== undefined ? { infectionDeck: infectionDeckOut } : {}),
          mansionAttachments: currentAttachments,
          attachmentTrashCounts: currentTrashCounts,
        };
        // Mercenary Mode still spends the skipped turn.
        return b4mMercenaryAfterTurnEnd(downedState, seat);
      }

      // "End of turn: discard Play Area (non-attached) + hand, draw 5
      // (reshuffle discard into inventory if needed)" — rulebook.
      // MA-093 Los Ganados (Handscythe): draw 1 additional card.
      const extraDraws = (player.pendingEndOfTurnDraws ?? 0) + locationEndOfTurnDraws(state, seat) + b4mCampaignEndOfTurnDraws(state, seat);
      const drawCount = keep !== undefined
        ? Math.max(keep.handSize - keptIds.length, 0)
        : 5 + extraDraws;

      // CIT-001 Storage Box: split the refill between Inventory and the shared
      // storage deck (the allocation was chosen by the `storageDrawAllocation`
      // prompt above). Storage draws are simply "take from the top" — there is
      // no storage discard pile to reshuffle.
      const storageDeckBefore = state.storage ?? [];
      let storageDrawCount = 0;
      if (player.storageDrawPending === true && player.pendingStorageDrawCount !== undefined) {
        storageDrawCount = Math.max(0, Math.min(player.pendingStorageDrawCount, storageDeckBefore.length, drawCount));
      }
      const inventoryDrawCount = drawCount - storageDrawCount;
      const d = drawWithReshuffle({ deck: currentInventory, discard: discardAfterTrash, count: inventoryDrawCount, rngState: state.rngState });

      // cch-001 Allyson L1: at the end of her turn, after drawing her hand back
      // to 5, she draws +count more cards, then takes `amount` Damage per card
      // in her Discard Pile. The draw happens before the damage so the newly
      // drawn cards land in hand, not discard, and don't count toward the penalty.
      const endDraw = characterAbilities(state, seat).find(a => a.kind === 'endOfTurnDrawCards');
      let endDrawResult = d;
      if (endDraw !== undefined && endDraw.kind === 'endOfTurnDrawCards' &&
          !player.downed && !player.dead && hordeHp > 0) {
        const ed = drawWithReshuffle({ deck: d.deck, discard: d.discard, count: endDraw.count, rngState: d.rngState });
        endDrawResult = { ...ed, hand: [...d.hand, ...ed.hand] };
      }

      // cch-001 Allyson L1: 5 Damage per card in her Discard Pile, calculated
      // AFTER the end-of-turn hand refill + Allyson's bonus draw, but on the
      // discard pile as it was when the turn ended (cards banked during the
      // turn; the hand/Play Area about to be discarded do not count).
      const discardPenalty = characterAbilities(state, seat).find(a => a.kind === 'endOfTurnDamagePerDiscardCard');
      if (discardPenalty !== undefined && discardPenalty.kind === 'endOfTurnDamagePerDiscardCard' &&
          !player.downed && !player.dead && hordeHp > 0) {
        const penalty = discardPenalty.amount * player.discard.length;
        if (penalty > 0) {
          const ric = applyRicardoDamage(state, seat, hordeHp, penalty);
          state = ric.state;
          hordeHp = ric.hp;
        }
      }

      const storageHand = storageDeckBefore.slice(0, storageDrawCount);
      const storageAfter = storageDeckBefore.slice(storageDrawCount);
      const cardsAfterStorage = storageHand.length === 0
        ? state.cards
        : (() => {
          const moved = { ...state.cards };
          for (const id of storageHand) {
            const inst = moved[id];
            if (inst !== undefined) moved[id] = { ...inst, location: { zone: 'hand', index: 0, seat } };
          }
          return moved;
        })();

      const newPlayer: PlayerState = {
        ...player,
        hp: hordeHp,
        ...(partnerHpOut !== undefined ? { partnerHp: partnerHpOut } : {}),
        hand: [...keptIds, ...endDrawResult.hand, ...storageHand],
        inventory: endDrawResult.deck,
        discard: endDrawResult.discard,
        playArea: [...heldThisTurn, ...proximityKeptIds.filter(id => !trashSet.has(id)), ...b4mKeptPlayAreaWeaponSet],
        // "Trash at the end of the turn" applies from ANY zone the seat owns;
        // strip the id from the attachment lists too, or the returned card
        // would also stay attached (duplicated).
        attached: player.attached.filter(id => !trashSet.has(id)),
        partnerAttached: player.partnerAttached?.filter(id => !trashSet.has(id)),
        // PR-006: the face-down attachment id must not survive its card.
        faceDownAttachedId: player.faceDownAttachedId !== undefined && trashSet.has(player.faceDownAttachedId)
          ? undefined
          : player.faceDownAttachedId,
        heldWeaponTurns: heldThisTurn.length > 0
          ? Object.fromEntries(heldThisTurn.map(id => [id, state.turnNumber]))
          : undefined,
        pendingKeepEndOfTurn: undefined,
        storageDrawPending: undefined,
        pendingStorageDrawCount: undefined,
        infectionCards: infectionCardsOut,
        // CW-028 Machine Gun w/ Launcher: the armed mode lasts one turn.
        armedLauncherInstanceId: undefined,
        // CH-017 L2 / b4m-ch-011 L1: the reveal-time +10 is "this turn" only.
        helenaRevealBonus: undefined,
        // Off-turn targeting notices: consumed when THIS seat's own turn
        // ENDS, not when it starts — in bot games the client only receives
        // a snapshot AFTER the bot stretch (which ends at the human's turn
        // start), so a turn-start clear wiped the alert before it could be
        // shown. The banner stays up through the turn, then clears here.
        targetedBy: undefined,
        // MA-019/027: the Action-card lock covers exactly this turn.
        b4mNoActionCardsThisTurn: undefined,
        // MA-048: the Weapon-card lock also covers exactly this turn.
        b4mNoWeaponCardsThisTurn: undefined,
        // "Trash at the end of this turn" is spent with this turn, even when
        // the id could not be trashed (already left the seat's zones).
        trashAtEndOfTurn: undefined,
      };

      // Fan Location (Art Supply Room): "after this turn" opens the real
      // END-OF-TURN PHASE — the seat picks which cards to trash before the
      // next turn starts (see postTurnTrashChoose).
      const endedState: GameState = {
        ...state,
        ...nextBase,
        seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
        removed: currentRemoved,
        activeSeat: ctx.activeSeat,
        turnNumber: ctx.turnNumber,
        rngState: endDrawResult.rngState,
        cards: cardsAfterStorage,
        storage: storageAfter,
        ...(state.infectionDeck !== undefined ? { infectionDeck: infectionDeckOut } : {}),
        mansionAttachments: currentAttachments,
        attachmentTrashCounts: currentTrashCounts,
      };
      // Back For More Mercenary Mode: spend one turn from the shared pool; the
      // Combo Piles score when the seat order wraps back to an earlier seat.
      const endedBase = b4mMercenaryAfterTurnEnd(endedState, seat);
      if (hasArmedPostTurnCleanup(endedBase, seat)) {
        return beginPostTurnCleanup(endedBase, seat);
      }
      return endedBase;

      return {
        ...state,
        ...nextBase,
        seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
        removed: currentRemoved,
        activeSeat: ctx.activeSeat,
        turnNumber: ctx.turnNumber,
        rngState: endDrawResult.rngState,
        ...(state.infectionDeck !== undefined ? { infectionDeck: infectionDeckOut } : {}),
        mansionAttachments: currentAttachments,
        attachmentTrashCounts: currentTrashCounts,
      };
}

/**
 * CW-025 Elephant Killer: "At the end of your turn, if this card is in your
 * Play Area and was not used while Exploring during this turn, you can move
 * this Weapon to the top of your Inventory." A CHOICE, so the end of the turn
 * asks instead of moving it automatically. Returns the prompt for the FIRST
 * eligible, not-yet-declined copy.
 *
 * Lives here rather than beside `recycleAmmoPrompt` in mercenaries.ts because
 * the eligibility test needs `weaponUsesThisTurn`, and mercenaries importing
 * weaponReuse would close a cycle (weaponReuse -> game -> actions ->
 * mercenaries).
 */
function recycleWeaponPrompt(state: GameState, seat: number): Prompt | undefined {
  const player = state.seats[seat];
  if (player === undefined) return undefined;
  const declined = new Set(player.recallDeclined ?? []);
  const weaponId = player.playArea.find(id => {
    if (declined.has(id)) return false;
    const inst = state.cards[id];
    const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
    return def?.type === 'weapon'
      && (def.weaponEffects ?? []).some(e => e.kind === 'recallToInventoryTopAtTurnEnd')
      && weaponUsesThisTurn(state, seat, id) === 0;
  });
  if (weaponId === undefined) return undefined;
  const inst = state.cards[weaponId];
  const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
  return {
    id: `cw025-${seat}-${weaponId}-v${state.version}`,
    seat,
    text: `${def?.name ?? 'Elephant Killer'}: move this Weapon to the top of your Inventory?`,
    options: ['Move to Inventory', 'Leave in Play Area'],
    payload: { kind: 'cw025Choose', weaponInstanceId: weaponId },
  };
}

/**
 * Apply one end-of-turn recall answer: move the instance to the top of the
 * Inventory, or latch it as declined so the "ask again" pass does not re-offer
 * the same copy. Shared by the AM-007 Ammunition and CW-025 Weapon choices.
 */
function applyRecallAnswer(base: GameState, seat: number, instanceId: string, accept: boolean): GameState {
  const player = base.seats[seat];
  if (instanceId === '' || player === undefined || !player.playArea.includes(instanceId)) return base;
  if (!accept) {
    return {
      ...base,
      seats: base.seats.map(x => (x.seat === seat
        ? { ...x, recallDeclined: [...(x.recallDeclined ?? []), instanceId] }
        : x)),
    };
  }
  return {
    ...base,
    seats: base.seats.map(x => (x.seat === seat
      ? { ...x, playArea: x.playArea.filter(id => id !== instanceId), inventory: [instanceId, ...x.inventory] }
      : x)),
    cards: (() => {
      const inst = base.cards[instanceId];
      return inst === undefined
        ? base.cards
        : { ...base.cards, [instanceId]: { ...inst, location: { zone: 'inventory', index: 0, seat } } };
    })(),
  };
}

/**
 * b4m-ch-010 L1: "At the end of your turn, look at the top 2 cards of the
 * Mansion. If there are 3 or fewer Players, look at the top card instead."
 *
 * A pure peek — the cards stay on top. Raised once per turn before the
 * recall/cleanup chain; answering `endOfTurnMansionPeek` resumes that chain.
 */
export function endOfTurnMansionPeek(
  state: GameState,
  seat: number,
): { readonly prompt: Prompt; readonly ids: readonly string[] } | undefined {
  const player = state.seats[seat];
  if (player === undefined || player.dead || player.downed) return undefined;
  // B4M-AC-006 Hunnigan's Research chose the end-of-turn Mansion peek.
  const forced = player.b4mEndOfTurnMansionPeekTurn === state.turnNumber;
  if (!forced && Number(player.roundUsedAbilities?.endOfTurnLookAtMansionTop ?? -1) === state.turnNumber) return undefined;
  const ability = characterAbilities(state, seat).find(a => a.kind === 'endOfTurnLookAtMansionTop');
  // CS-009 Eagle Eye: "At the end of your turn, look at the top card of the
  // Mansion. OR when you look at the top card/s, look at 1 additional card."
  const eagleEye = b4mCampaignSkillActive(state, seat, 'b4m-cs-009');
  if (!forced && (ability === undefined || ability.kind !== 'endOfTurnLookAtMansionTop') && !eagleEye) return undefined;
  const livingPlayers = state.seats.filter(s => !s.dead).length;
  const baseCount = forced
    ? 1
    : ability !== undefined && ability.kind === 'endOfTurnLookAtMansionTop'
      ? (livingPlayers <= ability.smallPlayerCount ? 1 : ability.count)
      : 1;
  // The "+1 additional" clause only applies when something already looks.
  const hasExistingPeek = forced || (ability !== undefined && ability.kind === 'endOfTurnLookAtMansionTop');
  const count = hasExistingPeek && eagleEye ? baseCount + 1 : baseCount;
  const ids = state.mansionDeck.slice(0, count);
  if (ids.length === 0) return undefined;
  const names = ids.map(id => state.cardDefs[state.cards[id]?.cardId ?? '']?.name ?? 'an unknown card');
  const source = forced
    ? "Hunnigan's Research"
    : ability !== undefined && ability.kind === 'endOfTurnLookAtMansionTop'
      ? 'Piers Nivans'
      : 'Eagle Eye';
  return {
    ids,
    prompt: {
      id: `eot-mansion-peek-${seat}-v${state.version}`,
      seat,
      text: `${source}: look at the top ${ids.length === 1 ? 'card' : `${ids.length} cards`} of the Mansion — ${names.join(', ')}.`,
      options: ['OK'],
      payload: { kind: 'endOfTurnMansionPeek', instanceIds: ids.join(',') },
    },
  };
}

/**
 * Finish a seat's turn, offering the end-of-turn recall choices first
 * (AM-007's Ammunition, then CW-025's Weapon). Shared by the `endTurn` case and
 * every other path that ends a turn (CAC-013's resolver) — without it the card
 * is silently discarded and the printed "you can" never happens.
 */
function endTurnWithRecallChoice(
  state: GameState,
  seat: number,
  nextBase: { version: number; log: GameState['log'] },
): GameState {
  // The decline latch is per-turn, so clear it as this turn closes.
  const cleared: GameState = state.seats[seat]?.recallDeclined === undefined
    ? state
    : { ...state, seats: state.seats.map(x => (x.seat === seat ? { ...x, recallDeclined: undefined } : x)) };
  if (!cleared.prompts.some(p => p.seat === seat)) {
    const siegePrompt = b4mSiegeShufflePrompt(cleared, seat);
    if (siegePrompt !== undefined) {
      return { ...cleared, ...nextBase, prompts: [...cleared.prompts, siegePrompt] };
    }
    const recallPrompt = recycleAmmoPrompt(cleared, seat) ?? recycleWeaponPrompt(cleared, seat);
    if (recallPrompt !== undefined) {
      return { ...cleared, ...nextBase, prompts: [...cleared.prompts, recallPrompt] };
    }
  }
  return applyEndOfTurn(cleared, seat, nextBase);
}

/** CE-009 Ecliptic Express: the optional discard-trash window offered when a
 *  player defeats an Infected while the event is attached to the Mansion.
 *  Shared by EVERY defeat path (single explore, multi explore, deferred
 *  resumes) so none of them drifts. The id carries a counter so two windows
 *  in one version (a resolved pending explore + the new explore) cannot
 *  collide — chooseOption removes every prompt carrying the same id. */
/**
 * A parked pre-battle Explore has spent nothing, so its log entry must not
 * count its weapons as used: strip them before the prompt is shown so the
 * re-dispatched Explore passes the once-per-turn check.
 */
function stripParkedExploreWeapons(log: GameState['log'], priorLength: number): GameState['log'] {
  return log.map(entry => (
    entry.seq === priorLength + 1 && entry.action.type === 'explore'
      ? { ...entry, action: { ...entry.action, weapons: [] as readonly string[] } }
      : entry
  ));
}

/**
 * FCH-007 Jill Valentine (S.T.A.R.S.) L2: "When Jill Explores, you can look at
 * one player's top Inventory card. If it is a Weapon you may take it." Raised
 * after an explore action resolves; the player-target peek and the optional
 * take run through chooseOption prompts (jillStarsPeek / jillStarsTake).
 * Ally/partner explores are not covered (only the seat's own explore action).
 */
function applyJillStarsPeekHook(next: GameState, action: Action): GameState {
  if (action.type !== 'explore') return next;
  // Back For More Co-Op allocation: the parked Explore has not fought yet;
  // the peek is offered only by the re-dispatched Explore.
  if (next.b4mAllocationAsk !== undefined) return next;
  if (next.b4mZeroWeaponAsk !== undefined) return next;
  if (next.b4mCvirusAsk !== undefined) return next;
  const seat = action.seat;
  const player = next.seats[seat];
  if (player === undefined || player.dead || player.downed) return next;
  if (next.activeSeat !== seat) return next;
  if (!seatAbilities(next, seat).some(a => a.kind === 'explorePeekInventoryTopTakeWeapon')) return next;
  // "another player's top Inventory card" — Jill herself is not a target.
  const targets = next.seats.filter(s => s.seat !== seat && !s.dead && !s.downed).map(s => String(s.seat));
  if (targets.length === 0) return next;
  return {
    ...next,
    prompts: [
      ...next.prompts,
      {
        id: `jillStars-${seat}-v${next.version}`,
        seat,
        text: "Jill Valentine (S.T.A.R.S.): look at one player's top Inventory card?",
        options: targets,
        payload: { kind: 'jillStarsPeek' },
      },
    ],
  };
}

export function eclipticTrashPromptFor(s: GameState, seat: number): Prompt | undefined {
  const p = s.seats[seat];
  if (p === undefined || p.discard.length === 0) return undefined;
  if (!hasMansionAttachmentEffect(s, 'trashDiscardOnInfectedDefeat')) return undefined;
  const n = s.prompts.filter(x => x.payload?.kind === 'eclipticTrash').length;
  return {
    id: `ecliptic-trash-${seat}-${s.version}-${n}`,
    seat,
    text: 'Ecliptic Express: trash a card from your discard pile?',
    options: [...p.discard, 'Decline'],
    payload: { kind: 'eclipticTrash' },
  };
}

/** Strip the weapons from a parked explore's log entry (matched by seat +
 *  revealed ids) so the log-based weapon-used validation allows the Alfred
 *  handler's re-dispatch to reuse the same weapons. The strip happens at
 *  answer time, not park time, so the deferred explore's log entry keeps its
 *  weapons for the client reveal panel. */
function stripExploreWeaponsByReveal(
  log: GameState['log'],
  seat: number,
  revealedIds: readonly string[],
): GameState['log'] {
  return log.map(entry => entry.action.type === 'explore' && entry.action.seat === seat
    && (entry.action.revealedInstanceIds ?? []).some(id => revealedIds.includes(id))
    ? { ...entry, action: { ...entry.action, weapons: [] as readonly string[] } }
    : entry);
}

/**
 * Apply a deferred explore's OUTCOME to the board. Shared by the reactive trash
 * windows (AC-042 Fight or Flight, AC-018 Uroboros Injection) and the Las Plagas
 * Flash Grenade window.
 *
 * `pe` is the snapshot taken at reveal time, but everything is applied to the
 * CURRENT state: the exploring player may have kept acting while the reactive
 * prompt was open, and restoring the snapshot would silently discard those
 * changes (cards orphaned, pools reverted).
 *
 * Returns the state with `pendingExplore` cleared; the caller adds the
 * surviving prompts.
 */
function applyPendingExploreOutcome(
  s: GameState,
  pe: NonNullable<GameState['pendingExplore']>,
  defeated: boolean,
): GameState {
  const currentSeat = s.seats[pe.seat] ?? pe.newPlayer;
  let baseState = s;
  let newPlayer: PlayerState;
  if (defeated) {
    newPlayer = {
      ...currentSeat,
      hp: Math.min(
        currentSeat.hp + healOnDefeatWithWeaponTag(s, pe.seat, characterAbilities(s, pe.seat), pe.weaponIds ?? []),
        currentSeat.maxHp,
      ),
      decorations: currentSeat.decorations
        + decorationDelta(s, currentSeat.attached, [...currentSeat.attached, pe.revealedInstanceId]),
      attached: [...currentSeat.attached, pe.revealedInstanceId],
    };
  } else {
    const ric = applyRicardoDamage(s, pe.seat, currentSeat.hp, pe.damageTaken);
    baseState = ric.state;
    // EX-006/EX-008: attach a Poison counter to the exploring Character.
    const counterFx = cardDef(baseState, pe.revealedInstanceId)?.infectedEffects
      ?.find(e => e.kind === 'onNotDefeatedAttachCounter');
    if (counterFx !== undefined && counterFx.kind === 'onNotDefeatedAttachCounter') {
      baseState = attachCounterToSeat(baseState, pe.seat, counterFx.counterCardId);
    }
    newPlayer = { ...(baseState.seats[pe.seat] ?? currentSeat), hp: ric.hp };
  }
  // The Infected's own fate likewise applies to the CURRENT deck (it may have
  // changed while the prompt was open). A not-defeated Infected's own effect
  // places it (MX-001 inserts it 5th from the top); the pre-reveal deck still
  // holds the card, so drop it before placing.
  const deckWithout = baseState.mansionDeck.filter(id => id !== pe.revealedInstanceId);
  const insertFx = defeated
    ? undefined
    : cardDef(baseState, pe.revealedInstanceId)?.infectedEffects
      ?.find(e => e.kind === 'onNotDefeatedInsertIntoMansionAt');
  const bottomed = defeated
    ? { deck: baseState.mansionDeck }
    : insertFx !== undefined && insertFx.kind === 'onNotDefeatedInsertIntoMansionAt'
      ? insertAt({ deck: deckWithout }, pe.revealedInstanceId, insertFx.position)
      : sendToBottom({ deck: deckWithout }, pe.revealedInstanceId);
  return {
    ...baseState,
    seats: baseState.seats.map(x => (x.seat === pe.seat ? newPlayer : x)),
    removed: defeated ? [...baseState.removed, pe.revealedInstanceId] : baseState.removed,
    mansionDeck: bottomed.deck,
    pendingExplore: undefined,
    // The deferred window is spent: clear it so the next explore can offer
    // reactive windows again (callers that resume via applyPendingExploreOutcome
    // inherit this; handlers that clear it themselves are unaffected).
    reactiveTrashWindow: undefined,
  };
}

/**
 * Outbreak "killer takes the trophy": "The Player controlling the Character who
 * killed that Infected Character takes the Infected with the highest Decoration
 * value that was attached to the Infected Character, attaches it to their
 * Character and adds its Decoration value to their total."
 *
 * The engine BANKS a defeated Infected's Decorations on the seat at attach time
 * (the trophy's value is already inside the victim's `decorations` counter), so
 * adding the value again would double count the table total. TRANSFER it
 * instead: subtract from the victim and add to the killer. The ActionBar's
 * "total decorations held by all players" therefore stays constant.
 */
function transferKillerTrophy(state: GameState, killerSeat: number, victimSeat: number): GameState {
  const killer = state.seats[killerSeat];
  const victim = state.seats[victimSeat];
  if (killer === undefined || victim === undefined) return state;
  let bestId: string | undefined;
  let bestValue = -1;
  for (const id of victim.attached) {
    const def = state.cardDefs[state.cards[id]?.cardId ?? ''];
    if (def?.type !== 'infected') continue;
    const value = def.decorations ?? 0;
    if (value > bestValue) {
      bestValue = value;
      bestId = id;
    }
  }
  if (bestId === undefined) return state;
  const value = Math.max(bestValue, 0);
  return {
    ...state,
    seats: state.seats.map(s => {
      if (s.seat === victimSeat) {
        return {
          ...s,
          attached: s.attached.filter(id => id !== bestId),
          decorations: Math.max(0, s.decorations - value),
        };
      }
      if (s.seat === killerSeat) {
        return { ...s, attached: [...s.attached, bestId as string], decorations: s.decorations + value };
      }
      return s;
    }),
  };
}

/**
 * cu-006 Ashley Graham L1: "damage done to Leon is split with Ashley."
 *
 * The Character actually taking the hit (the Partner, Leon) rounds up and
 * Ashley rounds down -- the same split Sherry's forced explore uses. Only the
 * MAIN character's copy counts: an Ashley dealt as somebody else's Partner has
 * no Leon of her own, so this reads `characterAbilities`, never `seatAbilities`.
 */
function splitPartnerDamage(
  abilities: readonly CharacterAbility[],
  damage: number,
): { readonly partnerDamage: number; readonly mainDamage: number } {
  const total = Math.max(damage, 0);
  if (total === 0 || !abilities.some(a => a.kind === 'splitPartnerDamageWithMain')) {
    return { partnerDamage: total, mainDamage: 0 };
  }
  return { partnerDamage: Math.ceil(total / 2), mainDamage: Math.floor(total / 2) };
}

/**
 * Settle a HELD damage loss onto a seat. This is the shared tail of the
 * "hold at pre-damage Health and ask" windows (B4M-CH-005 Jill's trash-to-negate,
 * CH-045 Hunk's -20, CH-049 Wesker's per-card reduction): the caller holds the
 * character, queues a prompt, and this applies the agreed loss to the CURRENT
 * Health. A lethal result downs a Main, but an Infected Character (Outbreak) is
 * killed permanently instead — it is never turned face down. `killerSeat` is
 * the attacking seat for the Outbreak trophy transfer; held windows on other
 * damage sources leave it undefined. A leading Partner is removed from the game.
 */
function settleHeldDamageLoss(
  state: GameState,
  seat: number,
  applied: number,
  partnerLead: boolean,
  killerSeat?: number,
): GameState {
  const cur = state.seats[seat] as PlayerState | undefined;
  if (cur === undefined || applied <= 0) return state;
  // Already out of the game — a second queued window on the same lethal hit
  // must not re-settle (or re-transfer a second trophy).
  if (cur.dead) return state;
  // A Versus Character already flipped face down has been defeated; another
  // held window on the same turn must not award a second Decoration.
  if (cur.downed) return state;
  if (partnerLead) {
    // cu-006 Ashley L1: a hit on the Partner is split with the Main.
    const split = splitPartnerDamage(characterAbilities(state, seat), applied);
    const nextHp = Math.max((cur.partnerHp ?? cur.hp) - split.partnerDamage, 0);
    let out: GameState;
    if (nextHp > 0) {
      out = { ...state, seats: state.seats.map(x => (x.seat === seat ? { ...x, partnerHp: nextHp } : x)) };
    } else {
      let dead = removePartnerSkill(state, seat);
      dead = {
        ...dead,
        seats: dead.seats.map(x => (x.seat === seat
          ? {
              ...x,
              partnerInstanceId: undefined,
              partnerAttached: undefined,
              partnerLeading: undefined,
              partnerSkillId: undefined,
              partnerHp: undefined,
              partnerMaxHp: undefined,
            }
          : x)),
      };
      out = dead;
    }
    // Ashley's half settles through the ordinary Main-damage path (downing,
    // Outbreak death, trophies and all).
    return split.mainDamage > 0
      ? settleHeldDamageLoss(out, seat, split.mainDamage, false, killerSeat)
      : out;
  }
  const nextHp = Math.max(cur.hp - applied, 0);
  if (nextHp > 0) {
    return { ...state, seats: state.seats.map(x => (x.seat === seat ? { ...x, hp: nextHp } : x)) };
  }
  // Infected Character (Outbreak): a lethal hit kills it for good. Mirror the
  // post-action choke point so a held-damage prompt can never leave it face
  // down (Slough Armor and Kevlar both settle through here). An attack's
  // killer takes the victim's best attached trophy.
  if (cur.isInfectedCharacter === true) {
    const killed: GameState = {
      ...state,
      seats: state.seats.map(x => (x.seat === seat
        ? { ...x, hp: 0, downed: false, dead: true, pendingReanimate: undefined }
        : x)),
    };
    return killerSeat === undefined ? killed : transferKillerTrophy(killed, killerSeat, seat);
  }
  // Versus: a non-Infected Character at 0 Health is DEFEATED (flipped face
  // down, attacker gains a Decoration), never permanently killed. The attack
  // that held this damage knows its killer; a window without one is not a
  // Versus defeat.
  if (state.versusMode === true && killerSeat !== undefined) {
    return applyVersusDefeat(state, killerSeat, seat);
  }
  let rng = makeRng(state.rngState);
  const rngShuffle = (items: readonly string[]): string[] => {
    const r = shuffle(rng, items);
    rng = r.rng;
    return [...r.value];
  };
  const flip = flipDown(
    {
      hp: 0,
      maxHp: cur.maxHp,
      decorations: cur.decorations,
      level: cur.level,
      downed: false,
      dead: false,
      hand: cur.hand,
      discard: cur.discard,
      inventory: cur.inventory,
    },
    rngShuffle,
  );
  return {
    ...state,
    rngState: rng.s,
    seats: state.seats.map(x => (x.seat === seat
      ? { ...x, hp: flip.hp, downed: flip.downed, dead: flip.dead, hand: flip.hand, discard: flip.discard, inventory: flip.inventory }
      : x)),
  };
}

/**
 * MA-054o Kevlar Jacket for NON-battle damage (Event self-damage, traps,
 * on-Reveal pings, Countdown Events).
 *
 * The jacket is a CHOICE — exactly as in the battle path — so it must not be
 * auto-consumed. When the leading character wears one, the whole hit is HELD
 * behind `queueKevlarJacketPrompt`: this helper returns `damage: 0` and the
 * caller applies no Health loss. The prompt resolver either moves the jacket
 * to the bottom (accept) or settles the loss on the live state (decline).
 *
 * FCH-003 Richard Aiken L2's fatal-wound reduction is folded into the held loss
 * BEFORE the prompt, mirroring the battle path, so declining lands the true
 * post-reduction value.
 *
 * Without a jacket the amount is returned unchanged, so the call site's
 * existing Ricardo / HP pipeline still applies it inline.
 */
function holdKevlarDamage(
  state: GameState,
  seat: number,
  amount: number,
  partnerLead: boolean,
): { state: GameState; damage: number } {
  if (amount <= 0) return { state, damage: 0 };
  const player = state.seats[seat] as PlayerState | undefined;
  if (player === undefined || player.dead || player.downed) return { state, damage: amount };
  const jacketId = attachedKevlarId(state, seat);
  if (jacketId === undefined) return { state, damage: amount };
  const leadingHp = partnerLead ? (player.partnerHp ?? player.hp) : player.hp;
  let loss = amount;
  if (loss >= leadingHp) {
    const l2 = characterAbilities(state, seat).find(a => a.kind === 'fatalWoundDamageReduction');
    if (l2 !== undefined && l2.kind === 'fatalWoundDamageReduction') {
      loss = Math.max(loss - l2.amount, 0);
    }
  }
  return { state: queueKevlarJacketPrompt(state, seat, loss, jacketId, partnerLead), damage: 0 };
}

export function applyAction(state: GameState, action: Action): GameState {
  // Speed Mini-Game: delegate to its self-contained reducer and bypass ALL of
  // the main-engine turn/hook machinery below (no characters, effects or turns).
  if (state.speedMini !== undefined) return applySpeedToWrapper(state, action);
  let internal = applyActionInternal(state, action);
  // Back For More Co-Op: an Explore satisfies the seat's mandatory Explore.
  // A pre-battle window parks the Explore untouched (the same action is later
  // re-dispatched), so only the run that actually resolves it counts — MA-093
  // Siege's "Explore twice" must not be satisfied by answering one prompt.
  if (action.type === 'explore') {
    const parked = internal.b4mAssistAsk !== undefined
      || internal.b4mAllocationAsk !== undefined
      || internal.b4mZeroWeaponAsk !== undefined
      || internal.b4mCvirusAsk !== undefined
      || internal.b4mCvirusTrashAsk !== undefined
      || internal.b4mJakeGoldAsk !== undefined
      || internal.b4mAdaPeekAsk !== undefined
      || internal.b4mCarlaAsk !== undefined
      || internal.b4mRevealDirectionAsk !== undefined
      || internal.b4mGuessAsk !== undefined
      || internal.b4mExplosiveAsk !== undefined
      || internal.b4mFlashGrenadeAsk !== undefined
      || internal.ashleyAsk !== undefined
      || internal.alfredMultiExplore !== undefined
      || internal.davidKnifeAsk !== undefined
      || internal.exploreChoiceAsk !== undefined;
    if (!parked) internal = recordB4mExplore(internal, action.seat);
  }
  // Fan Location (Terrace): a just-bought action card is played for free.
  // Re-enter the normal play path so its bonuses/effects resolve exactly as
  // if the player had played it (the pending flag is cleared first, so this
  // cannot recurse).
  const pendingSeat = (action as { seat?: number }).seat;
  const pendingId = pendingSeat === undefined ? undefined : internal.seats[pendingSeat]?.pendingFreeActionInstanceId;
  if (pendingId !== undefined && pendingSeat !== undefined) {
    internal = {
      ...internal,
      seats: internal.seats.map(x => (x.seat === pendingSeat ? { ...x, pendingFreeActionInstanceId: undefined } : x)),
    };
    internal = applyActionInternal(internal, { type: 'playActionCard', seat: pendingSeat, instanceId: pendingId });
  }
  // Stuffed Deer Room (loc-037): capture the armed free-play ids NOW (the hook
  // chain below rebuilds seats and drops the pending field); play them LAST.
  const stuffedPending: { seat: number; id: string }[] = [];
  for (let st = 0; st < internal.seats.length; st++) {
    const sid = internal.seats[st]?.pendingStuffedDeerPlayId;
    if (sid !== undefined) stuffedPending.push({ seat: st, id: sid });
  }
  if (stuffedPending.length > 0) {
    internal = { ...internal, seats: internal.seats.map(x => ({ ...x, pendingStuffedDeerPlayId: undefined })) };
  }
  // Fan Location (Trevor's Tomb): the first action card the investor plays
  // each turn is played again afterwards, for free. Armed here so EVERY
  // play path counts (the playActionCard case has several returns).
  if (pendingSeat !== undefined && action.type === 'playActionCard' && action.isFreeRepeat !== true) {
    const seatAfter = internal.seats[pendingSeat];
    if (seatAfter !== undefined
      && seatAfter.pendingRepeatInstanceId === undefined
      && hasFreeActionRepeat(internal, pendingSeat)) {
      internal = {
        ...internal,
        seats: internal.seats.map(x => (x.seat === pendingSeat
          ? { ...x, pendingRepeatInstanceId: (action as { instanceId?: string }).instanceId }
          : x)),
      };
    }
  }
  // END-OF-TURN PHASE: when the seat resolves its post-turn choice, the next
  // turn starts from here (the host/hotseat loops skip startTurn while a
  // prompt is open, so the wrapper owns the hand-off).
  if (action.type === 'postTurnTrashChoose' && internal.pendingEndPhaseSeat === undefined) {
    internal = startTurn(internal);
  }
  const repeatId = internal.seats[pendingSeat ?? -1]?.pendingRepeatInstanceId;
  if (repeatId !== undefined && pendingSeat !== undefined) {
    internal = {
      ...internal,
      seats: internal.seats.map(x => (x.seat === pendingSeat ? { ...x, pendingRepeatInstanceId: undefined } : x)),
    };
    internal = applyActionInternal(internal, { type: 'playActionCard', seat: pendingSeat, instanceId: repeatId, isFreeRepeat: true });
  }
  // CH-016 L2: when the acting seat Defeats an Infected, it may choose a
  // Player to get +1 card. Diff the `attached` lists to find the defeat.
  let afterDefeat = internal;
  const defeatedInfectedIds: string[] = [];
  {
    const beforeCounts = new Map<number, number>();
    for (const p of state.seats) beforeCounts.set(p.seat, p.attached.length);
    for (const p of internal.seats) {
      const beforeAttached = new Set(state.seats[p.seat]?.attached ?? []);
      const gained = p.attached.filter(id => !beforeAttached.has(id));
      if (gained.length === 0) continue;
      const gainedInfected = gained.filter(id => {
        const inst = internal.cards[id];
        const def = inst === undefined ? undefined : internal.cardDefs[inst.cardId];
        return def?.type === 'infected';
      });
      defeatedInfectedIds.push(...gainedInfected);
      // Only a DEFEATED INFECTED joining the trophy row counts. CH-016's own
      // L1 face-down attach also adds to `attached` and must not trigger this.
      const defeatedInfected = gainedInfected.length > 0;
      if (!defeatedInfected) continue;
      // CS-015 Item Drop Increase: after Defeating an Infected, choose to
      // shuffle a Resource Pile or shuffle the Discard Pile into the Inventory.
      if (b4mCampaignSkillActive(internal, p.seat, 'b4m-cs-015')) {
        const pileIds = Object.values(internal.marketPiles)
          .filter(pl => pl.cards.length >= 2)
          .map(pl => pl.pileId);
        const hasDiscard = (p.discard.length + p.inventory.length) > 0;
        const already = afterDefeat.prompts.some(pr => pr.seat === p.seat && pr.payload?.kind === 'b4mShuffleChoose');
        if (!already && (pileIds.length > 0 || p.discard.length > 0)) {
          afterDefeat = {
            ...afterDefeat,
            version: afterDefeat.version + 1,
            prompts: [...afterDefeat.prompts, {
              id: `b4m-cs015-${p.seat}-v${afterDefeat.version}`,
              seat: p.seat,
              text: 'Item Drop Increase: shuffle a Resource Pile, or shuffle your Discard Pile into your Inventory?',
              options: [...pileIds, ...(hasDiscard ? ['Shuffle Discard into Inventory'] : []), 'Decline'],
              payload: { kind: 'b4mShuffleChoose' },
            }],
          };
        }
      }
      if (!hasChoosePlayerOnDefeat(internal, p.seat)) continue;
      const others = internal.seats.filter(x => x.seat !== p.seat && !x.dead).map(x => String(x.seat));
      if (others.length === 0) continue;
      afterDefeat = {
        ...afterDefeat,
        version: afterDefeat.version + 1,
        prompts: [...afterDefeat.prompts, {
          id: `helena-defeat-${p.seat}-v${afterDefeat.version}`,
          seat: p.seat,
          text: 'Helena Harper: choose a Player to get +1 card?',
          options: others,
          payload: { kind: 'helenaDefeatChoice' },
        }],
      };
      break;
    }
  }
  const next = applyDownedHooks(applyDamageTakenHooks(state, afterDefeat));
  const afterJim = applyJimRevealHook(state, applyTrashDrawHook(state, next, action), action);
  const afterJill = applyJillStarsPeekHook(afterJim, action);
  // Choke point: a prompt with no options can never be resolved and would
  // deadlock the seat behind the "resolve pending prompt first" gate.
  const hooked = applyLocationTrashXpHooks(state, applyHealTracking(state, applyTrashAmmoGoldHooks(state, dropEmptyPrompts(applyOutbreakHooks(state, applyActionDiscardedHooks(state, afterJill), action)))));
  const leon = applyLeonTrashHook(state, hooked, action);
  // Location windows last so they see every trash/gain/shuffle the earlier
  // hooks produced (Leon's trash chains into the Shed offer, etc.).
  const windows = applyPassageShedHook(state, applyParlorBuyHook(state, applyPillarShuffleHook(state, leon, action), action));
  let final = applySuspendedCeilingHook(state, applyStairwayHook(state, windows));
  final = applyGardenHook(state, final, action);
  final = applyHelipadHook(state, final);
  final = applyExhibitionDamageTake(state, final, action);
  final = applyWeaponTypeTracking(state, final, action);
  final = applyHeldWeaponCleanup(final);
  final = applyDiningHallAmmoGain(state, final);
  final = applyEntranceHallWeaponBuy(state, final, action);
  // Aya Brea L2: a borrowed activation spends the grant. Runs LAST so it sees
  // every seat rebuild above; a declined/other action leaves the grant armed.
  if (action.type === 'useCharacterAbility') {
    const srcSeat = action.seat;
    const granted = internal.seats[srcSeat]?.borrowedAbilityFrom;
    // `borrowedFrom` names the DONOR character; an activation without it is the
    // seat's own ability and must leave the grant armed.
    const borrowed = action.borrowedFrom;
    if (granted !== undefined && (granted?.length ?? 0) > 0 && borrowed !== undefined) {
      final = markUseAnotherCharacterUsed({
        ...final,
        seats: final.seats.map(s => (s.seat === srcSeat
          ? { ...s, borrowedAbilityFrom: undefined }
          : s)),
      }, srcSeat);
    }
  }
  // PR-006 Yoko Suzuki L2: re-apply a substituted Maximum Health last, because
  // every damage site rebuilds the seat from a pre-damage snapshot.
  if (final.lethalSubstitution !== undefined) {
    const sub = final.lethalSubstitution;
    final = {
      ...final,
      lethalSubstitution: undefined,
      seats: final.seats.map(x => (x.seat === sub.seat ? { ...x, maxHp: sub.maxHp, hp: sub.maxHp } : x)),
    };
  }
  // Greenhouse (loc-042): the +damage bonus is consumed by the seat's first
  // explore after the forfeit-buy. A PARKED allocation Explore has not
  // resolved yet, so keep the bonus for the re-dispatch.
  if (action.type === 'explore' && final.b4mAllocationAsk === undefined && final.greenhouseDamageBonus?.seat === action.seat) {
    final = { ...final, greenhouseDamageBonus: undefined };
  }
  // Storeroom (loc-030): when a turn advances past a living investor while the
  // base game is over, record their final extra turn as taken (checkWin holds
  // the game open until every investor is recorded).
  if (final.activeSeat !== state.activeSeat && checkWinBase(state).gameOver) {
    const prevSeat = state.activeSeat;
    const prevPlayer = state.seats[prevSeat];
    if (prevPlayer !== undefined && !prevPlayer.dead
      && storeroomInvestors(state).includes(prevSeat)
      && !(state.storeroomFinalTurnsTaken ?? []).includes(prevSeat)) {
      final = { ...final, storeroomFinalTurnsTaken: [...(state.storeroomFinalTurnsTaken ?? []), prevSeat] };
    }
  }
  // Suspended Ceiling Room (loc-038): clamp the revealer's cumulative health
  // loss this turn (post-hoc, since damage has no single choke point).
  final = applyHealthLossCap(final);
  // Stuffed Deer Room (loc-037): play the captured free-play ids LAST (after
  // every hook) so the end-turn seat reconstruction cannot revert them.
  for (const { seat: st, id } of stuffedPending) {
    final = applyActionInternal(final, { type: 'playActionCard', seat: st, instanceId: id, isFreePlay: true });
  }
  // PR-006 Yoko Suzuki L2: re-apply a substituted Maximum Health LAST, because
  // every damage site rebuilds the seat from a pre-damage snapshot and would
  // otherwise silently drop the new Maximum Health.
  if (final.lethalSubstitution !== undefined) {
    const sub = final.lethalSubstitution;
    final = {
      ...final,
      lethalSubstitution: undefined,
      seats: final.seats.map(x => (x.seat === sub.seat ? { ...x, maxHp: sub.maxHp, hp: sub.maxHp } : x)),
    };
  }
  // Back For More Chapter 3: a Location's on-Defeat trigger may summon the
  // Final Battle BOSS into the Countdown Area. Runs after every hook so the
  // attached trophy rows are final.
  // Back For More Location triggers: on-Defeat / on-Not-Defeated effects for
  // the Explore's revealed Infected (B4M p.30-43). `revealedInstanceIds` comes
  // from this action's own log entry, so the parked allocation/Assist attempts
  // (which never resolve) cannot fire them twice.
  let b4mRevealedInfectedIds: readonly string[] = [];
  // A parked Explore (Assist / allocation / LO-004 / LO-019 guess / WE-021)
  // has not fought yet — its log entry may already name the Infected it is
  // pausing on, so it must not fire the Location triggers. The re-dispatched
  // Explore will.
  const b4mExploreResolved = action.type === 'explore'
    && final.b4mAssistAsk === undefined
    && final.b4mAllocationAsk === undefined
    && final.b4mZeroWeaponAsk === undefined
    && final.b4mCvirusAsk === undefined
    && final.b4mCvirusTrashAsk === undefined
    && final.b4mJakeGoldAsk === undefined
    && final.b4mAdaPeekAsk === undefined
    && final.b4mCarlaAsk === undefined
    && final.b4mExplosiveAsk === undefined
    && final.b4mGuessAsk === undefined
    && final.b4mFlashGrenadeAsk === undefined
    && final.b4mRevealDirectionAsk === undefined;
  let b4mRevealedIds: readonly string[] = [];
  if (b4mExploreResolved) {
    const actionEntry = final.log.find(entry => entry.seq === state.log.length + 1);
    b4mRevealedIds = (actionEntry?.action as { revealedInstanceIds?: readonly string[] } | undefined)
      ?.revealedInstanceIds ?? [];
    b4mRevealedInfectedIds = b4mRevealedIds.filter(id =>
      final.cardDefs[final.cards[id]?.cardId ?? '']?.type === 'infected');
  }
  // Back For More Mercenary Mode (B4M p.24-25): defeated Infected join their
  // Team's Combo Pile instead of the Character's trophy row. The helper also
  // reverses the Decorations the normal defeat path added. Only cards that
  // really came out of the Mansion / Countdown Area are Combo trophies (the
  // same diff also sees character effects that attach a card from hand).
  final = b4mMercenaryCollectDefeated(final, defeatedInfectedIds.filter(id => {
    const zone = state.cards[id]?.location.zone;
    return zone === 'mansionDeck' || zone === 'supply';
  }));
  final = b4mLocationBattleEffects(final, {
    exploringSeat: action.type === 'explore' ? action.seat : -1,
    revealedInfectedIds: b4mRevealedInfectedIds,
    defeatedInfectedIds,
  });
  // LO-019 Tall Oaks - Crypt: resolve the pre-reveal guess once the Explore has
  // actually Revealed its cards.
  if (b4mExploreResolved) final = b4mApplyGuessResult(final, action.seat, b4mRevealedIds);
  // EX-009 Poison: a Character who dies (flips face-down at 0 Health) returns
  // its counters to the shared supply. Diffed here, at the wrapper choke
  // point, so every damage source is covered exactly once.
  final = returnCountersForNewlyDowned(state, final);
  // Trash ruling: trashed cards always return to their corresponding pile;
  // only explicit "remove from the game" texts remove a card for good.
  final = returnTrashedCardsToPiles(state, final);
  // Versus Mode levels on a SINGLE Decoration (L1 at 1, L2 at 2+), overriding
  // the card's printed gates. Re-derive after every action so a trophy/token
  // decoration gained outside the attack helper is reflected too.
  if (final.versusMode === true) {
    final = {
      ...final,
      seats: final.seats.map(s => {
        const level = versusLevel(s.decorations);
        return s.level === level ? s : { ...s, level };
      }),
    };
  }
  return final;
}

/**
 * Suspended Ceiling Room (loc-038): "When another player defeats an infected,
 * draw a card." Detect newly attached Infected on each seat (the defeater) and
 * draw 1 for every OTHER living investor, per Infected defeated.
 */
function applySuspendedCeilingHook(prev: GameState, next: GameState): GameState {
  let out = next;
  for (let d = 0; d < next.seats.length; d++) {
    const beforeAtt = new Set(prev.seats[d]?.attached ?? []);
    const newInfected = (next.seats[d]?.attached ?? []).filter(id =>
      !beforeAtt.has(id) && next.cardDefs[next.cards[id]?.cardId ?? '']?.type === 'infected');
    if (newInfected.length === 0) continue;
    for (let s = 0; s < out.seats.length; s++) {
      if (s === d) continue;
      const p = out.seats[s];
      if (p === undefined || p.dead || p.downed || !suspendedCeilingInvested(out, s)) continue;
      const dr = drawWithReshuffle({ deck: p.inventory, discard: p.discard, count: newInfected.length, rngState: out.rngState });
      out = {
        ...out,
        rngState: dr.rngState,
        seats: out.seats.map(x => (x.seat === s ? { ...x, hand: [...x.hand, ...dr.hand], inventory: dr.deck, discard: dr.discard } : x)),
      };
    }
  }
  return out;
}

/** Suspended Ceiling Room (loc-038): clamp cumulative health loss to the cap.
 *  When the cap fully protects (baseline - cap > 0), undo damage-induced
 *  death/downed so the revealer survives at the floor. */
function applyHealthLossCap(state: GameState): GameState {
  const cap = state.healthLossCapThisTurn;
  if (cap === undefined) return state;
  const p = state.seats[cap.seat];
  if (p === undefined) return state;
  const floor = cap.baseline - cap.cap;
  if (floor <= 0 || p.hp >= floor) return state;
  return {
    ...state,
    seats: state.seats.map(x => (x.seat === cap.seat ? { ...x, hp: floor, dead: false, downed: false } : x)),
  };
}

/** Garden (loc-041): after a buy leaving 30+ gold, an invested player with XP
 *  may spend 1 XP to give an Infection to a chosen player or remove one from
 *  themselves. */
function applyGardenHook(prev: GameState, next: GameState, action: Action): GameState {
  if (action.type !== 'buy') return next;
  const seat = action.seat;
  const p = next.seats[seat];
  if (p === undefined || p.dead || p.downed) return next;
  if (!gardenInvested(next, seat) || (p.turnGold ?? 0) < 30 || (p.xp ?? 0) < 1) return next;
  if (next.prompts.some(x => x.seat === seat && x.payload?.kind === 'gardenOffer')) return next;
  return { ...next, prompts: [...next.prompts, {
    id: `garden-${seat}-v${next.version}`,
    seat,
    text: 'Garden: spend 1 XP to give an Infection to a player, or remove one from yourself?',
    options: ['Spend 1 XP', 'Decline'],
    payload: { kind: 'gardenOffer' },
  }] };
}

/** Helipad Lookout (loc-043): when an invested player defeats an Infected and
 *  the card has XP, they may discard 1 card XP for +30 gold or a skill+infection. */
function applyHelipadHook(prev: GameState, next: GameState): GameState {
  const hpId = locationInstanceId(next, 'loc-043');
  if (hpId === undefined || cardXp(next, hpId) < 1) return next;
  let out = next;
  for (let d = 0; d < next.seats.length; d++) {
    const beforeAtt = new Set(prev.seats[d]?.attached ?? []);
    const defeated = (next.seats[d]?.attached ?? []).some(id => !beforeAtt.has(id) && next.cardDefs[next.cards[id]?.cardId ?? '']?.type === 'infected');
    if (!defeated) continue;
    const p = out.seats[d];
    if (p === undefined || p.dead || p.downed || !helipadInvested(out, d)) continue;
    if (out.prompts.some(x => x.seat === d && x.payload?.kind === 'helipadOffer')) continue;
    out = { ...out, prompts: [...out.prompts, {
      id: `helipad-${d}-v${out.version}`,
      seat: d,
      text: 'Helipad Lookout: discard 1 XP from this card for +30 Gold, or a Skill and an Infection?',
      options: ['+30 Gold', 'Skill + Infection', 'Decline'],
      payload: { kind: 'helipadOffer' },
    }] };
  }
  return out;
}

/** Exhibition Room (loc-045): taking more than 20 damage from exploring takes
 *  ALL the XP stored on the card as personal XP (the card empties). */
function applyExhibitionDamageTake(prev: GameState, next: GameState, action: Action): GameState {
  if (action.type !== 'explore') return next;
  if (!exhibitionInPlay(next)) return next;
  const exId = locationInstanceId(next, 'loc-045');
  if (exId === undefined) return next;
  const stored = cardXp(next, exId);
  if (stored < 1) return next;
  const seat = action.seat;
  const before = prev.seats[seat]?.hp ?? 0;
  const after = next.seats[seat]?.hp ?? 0;
  if (before - after <= 20) return next;
  const out = removeCardXp(next, exId, stored);
  return { ...out, seats: out.seats.map(x => (x.seat === seat ? { ...x, xp: (x.xp ?? 0) + stored } : x)) };
}

/** Batch 11: record the weapon TAGS used this turn (explore weapons / played
 *  weapons) so Entrance Hall can match a bought weapon's type. */
function applyWeaponTypeTracking(prev: GameState, next: GameState, action: Action): GameState {
  // A PARKED explore has spent nothing — the weapons count as used only when
  // the re-dispatched explore actually fights. This covers Ashley, the B4M
  // Assist / allocation / Flash Grenades / reveal-direction / guess windows,
  // LO-004 Crash Site, David King's knife window and PR-004/007.
  if (action.type === 'explore' && (
    next.ashleyAsk !== undefined
    || next.davidKnifeAsk !== undefined
    || next.exploreChoiceAsk !== undefined
    || next.b4mAssistAsk !== undefined
    || next.b4mAllocationAsk !== undefined
    || next.b4mZeroWeaponAsk !== undefined
    || next.b4mCvirusAsk !== undefined
    || next.b4mCvirusTrashAsk !== undefined
    || next.b4mJakeGoldAsk !== undefined
    || next.b4mAdaPeekAsk !== undefined
    || next.b4mCarlaAsk !== undefined
    || next.b4mExplosiveAsk !== undefined
    || next.b4mGuessAsk !== undefined
    || next.b4mFlashGrenadeAsk !== undefined
    || next.b4mRevealDirectionAsk !== undefined
  )) return next;
  let ids: readonly string[] = [];
  let seat: number | undefined;
  if (action.type === 'explore') { ids = action.weapons; seat = action.seat; }
  else if (action.type === 'attack') {
    ids = action.weapons ?? (action.weaponInstanceId !== undefined ? [action.weaponInstanceId] : []);
    seat = action.seat;
  }
  else if (action.type === 'playWeapon') { ids = [action.instanceId]; seat = action.seat; }
  else return next;
  if (seat === undefined) return next;
  const tags = new Set<string>();
  const buffs: { tag: WeaponTag; amount: number; sourceInstanceId: string }[] = [];
  for (const id of ids) {
    const def = next.cardDefs[next.cards[id]?.cardId ?? ''];
    for (const t of def?.weaponTags ?? []) tags.add(t);
    // B4M-WE-009/010: the buff persists for the rest of the turn, so a
    // different tagged Weapon used in a LATER Explore also gets it.
    for (const e of def?.weaponEffects ?? []) {
      if (e.kind !== 'buffOtherWeaponsByTagThisTurn') continue;
      if (!buffs.some(b => b.sourceInstanceId === id && b.tag === e.tag)) {
        buffs.push({ tag: e.tag, amount: e.amount, sourceInstanceId: id });
      }
    }
  }
  if (tags.size === 0 && buffs.length === 0) return next;
  return { ...next, seats: next.seats.map(x => (x.seat === seat
    ? {
        ...x,
        ...(tags.size > 0
          ? { weaponTypesUsedThisTurn: [...new Set([...(x.weaponTypesUsedThisTurn ?? []), ...tags])] }
          : {}),
        ...(buffs.length > 0
          ? {
              b4mWeaponTagBonusesThisTurn: [
                ...(x.b4mWeaponTagBonusesThisTurn ?? []).filter(
                  b => !buffs.some(nb => nb.sourceInstanceId === b.sourceInstanceId && nb.tag === b.tag),
                ),
                ...buffs,
              ],
            }
          : {}),
      }
    : x)) };
}

/** b4m-ch-012 Piers Nivans L1: "During your turn, when you Buy Ammunition, you
 *  can get +1 Buy this turn." Applies to every purchase path (market Buy and
 *  the Bar's XP-token purchase); the printed "can" is always taken because it
 *  has no downside. */
function applyBuyOnAmmoBonus(state: GameState, seat: number, def: CardDef | undefined): GameState {
  if (def?.type !== 'ammunition') return state;
  if (!characterAbilities(state, seat).some(a => a.kind === 'buyOnAmmoBuy')) return state;
  return {
    ...state,
    seats: state.seats.map(s => (s.seat === seat ? { ...s, buysLeft: s.buysLeft + 1 } : s)),
  };
}

/** B4M-WE-025 Remote Bomb: a held marker only means something while the card is
 *  still in the Play Area. Once the weapon is used, trashed, discarded or
 *  recalled, drop the stale entry so the mandatory-use checks never point at a
 *  card that no longer exists in that zone. */
function applyHeldWeaponCleanup(next: GameState): GameState {
  let changed = false;
  const seats = next.seats.map(s => {
    const held = s.heldWeaponTurns;
    if (held === undefined) return s;
    const live = Object.fromEntries(
      Object.entries(held).filter(([id]) => s.playArea.includes(id)),
    );
    if (Object.keys(live).length === Object.keys(held).length) return s;
    changed = true;
    return { ...s, heldWeaponTurns: Object.keys(live).length > 0 ? live : undefined };
  });
  return changed ? { ...next, seats } : next;
}

/** Dining Hall (loc-049): when anyone gains an ammo card, move 1 XP from that
 *  ammo's supply pile onto the Dining Hall card. */
function applyDiningHallAmmoGain(prev: GameState, next: GameState): GameState {
  if (!diningHallInPlay(next)) return next;
  const dhId = locationInstanceId(next, 'loc-049');
  if (dhId === undefined) return next;
  const before = new Set(prev.seats.flatMap(s => s.gainedThisTurn ?? []));
  let out = next;
  for (const seat of next.seats) {
    const newAmmo = (seat.gainedThisTurn ?? []).filter(id => !before.has(id) && next.cardDefs[next.cards[id]?.cardId ?? '']?.type === 'ammunition');
    for (const id of newAmmo) {
      const cardId = next.cards[id]?.cardId;
      const srcPile = Object.values(out.marketPiles).find(p => p.cards.some(c => out.cards[c]?.cardId === cardId));
      if (srcPile !== undefined && pileXpCount(out, srcPile.pileId) >= 1) {
        out = removePileXp(out, srcPile.pileId, 1);
        out = addCardXp(out, dhId, 1);
      }
    }
  }
  return out;
}

/** Entrance Hall (loc-051): buying a weapon whose type you used this turn gains
 *  1 XP from the card. */
function applyEntranceHallWeaponBuy(prev: GameState, next: GameState, action: Action): GameState {
  if (action.type !== 'buy') return next;
  const seat = action.seat;
  if (!entranceHallInvested(next, seat)) return next;
  const ehId = locationInstanceId(next, 'loc-051');
  if (ehId === undefined || cardXp(next, ehId) < 1) return next;
  const disc = next.seats[seat]?.discard ?? [];
  const bought = disc[disc.length - 1];
  const def = bought !== undefined ? next.cardDefs[next.cards[bought]?.cardId ?? ''] : undefined;
  if (def?.type !== 'weapon') return next;
  const used = new Set(next.seats[seat]?.weaponTypesUsedThisTurn ?? []);
  if (!(def.weaponTags ?? []).some(t => used.has(t))) return next;
  const out = removeCardXp(next, ehId, 1);
  return { ...out, seats: out.seats.map(x => (x.seat === seat ? { ...x, xp: (x.xp ?? 0) + 1 } : x)) };
}

/** Courtyard (loc-048): reveal the top 2 Mansion cards — auto-defeat any
 *  Infected (attach as a trophy), prompt whether to apply Events, and gain the
 *  rest as if revealed during an explore. */
function startCourtyard(state: GameState, seat: number): GameState {
  const top2 = state.mansionDeck.slice(0, 2);
  let s: GameState = { ...state, mansionDeck: state.mansionDeck.slice(top2.length) };
  for (const id of top2) {
    const inst = s.cards[id];
    if (inst === undefined) continue;
    const def = s.cardDefs[inst.cardId];
    if (def === undefined) continue;
    if (def.type === 'infected') {
      s = {
        ...s,
        cards: { ...s.cards, [id]: { ...inst, location: { zone: 'attached', index: 0, seat } } },
        seats: s.seats.map(x => (x.seat === seat
          ? { ...x, attached: [...x.attached, id], decorations: (x.decorations ?? 0) + (def.decorations ?? 0) }
          : x)),
      };
    } else if (def.type === 'event') {
      s = { ...s, prompts: [...s.prompts, {
        id: `courtyard-event-${seat}-${id}-v${s.version}`,
        seat,
        text: `Courtyard: apply the event "${def.name}"?`,
        options: ['Apply', 'Skip'],
        payload: { kind: 'courtyardEvent', instanceId: id },
      }] };
    } else {
      s = gainCard(s, { seat, instanceId: id, cardId: def.id, destination: 'discard' });
    }
  }
  return s;
}

/**
 * Stairway (loc-034): "When you gain an action card, expend an xp to discover
 * or invest in a room you are not currently in." Post-gain window: detect a
 * newly gained ACTION card via gainedThisTurn, offer the 1-XP reveal+invest.
 */
function applyStairwayHook(prev: GameState, next: GameState): GameState {
  const before = new Set(prev.seats.flatMap(s => s.gainedThisTurn ?? []));
  let out = next;
  for (let seat = 0; seat < next.seats.length; seat++) {
    const p = next.seats[seat];
    if (p === undefined || p.dead || p.downed) continue;
    const gainedAction = (p.gainedThisTurn ?? []).some(id => !before.has(id) && next.cardDefs[next.cards[id]?.cardId ?? '']?.type === 'action');
    if (!gainedAction) continue;
    if (!stairwayInvested(out, seat) || (p.xp ?? 0) < 1) continue;
    const hasRoom = (out.locationDeck ?? []).length > 0 || (out.locations ?? []).some(l => (l.cubes[seat] ?? 0) === 0);
    if (!hasRoom) continue;
    if (out.prompts.some(x => x.seat === seat && x.payload?.kind === 'stairwayOffer')) continue;
    out = { ...out, prompts: [...out.prompts, {
      id: `stairway-${seat}-v${out.version}`,
      seat,
      text: 'Stairway: spend 1 XP to discover/invest in a room you are not in?',
      options: ['Spend 1 XP', 'Decline'],
      payload: { kind: 'stairwayOffer' },
    }] };
  }
  return out;
}

/**
 * Pillar Corridor (loc-026): "When you shuffle, you may pick one of the cards
 * to go on top" (RULING Manny 2026-11-19: ANY shuffle, including the Mansion).
 * Shuffling has no single choke point, so detect it by DIFF: an inventory
 * reshuffle folds the whole discard into inventory/hand; a Mansion shuffle
 * keeps the same membership but changes the order. Generous edges (explicit
 * discard->inventory moves also offer) are acceptable for an optional window.
 */
function applyPillarShuffleHook(prev: GameState, next: GameState, action: Action): GameState {
  let out = next;
  const offer = (seat: number, deck: 'inventory' | 'mansion', cards: readonly string[]): void => {
    if (cards.length < 2) return;
    if (!pillarInvested(out, seat)) return;
    const p = out.seats[seat];
    if (p === undefined || p.dead || p.downed) return;
    if (out.prompts.some(x => x.seat === seat && x.payload?.kind === 'pillarShuffleTop')) return;
    out = {
      ...out,
      prompts: [...out.prompts, {
        id: `pillar-top-${seat}-${deck}-v${out.version}`,
        seat,
        text: `Pillar Corridor: pick a card to go on top of the ${deck === 'inventory' ? 'Inventory' : 'Mansion'}?`,
        options: [...cards, 'Decline'],
        payload: { kind: 'pillarShuffleTop', deck },
      }],
    };
  };
  for (let seat = 0; seat < next.seats.length; seat++) {
    const before = prev.seats[seat];
    const after = next.seats[seat];
    if (before === undefined || after === undefined || before.discard.length === 0) continue;
    const inv = new Set(after.inventory);
    const hand = new Set(after.hand);
    const stillDiscarded = new Set(after.discard);
    if (before.discard.every(id => (inv.has(id) || hand.has(id)) && !stillDiscarded.has(id))) {
      offer(seat, 'inventory', before.discard);
    }
  }
  const pm = prev.mansionDeck;
  const nm = next.mansionDeck;
  if (pm.length === nm.length && pm.length > 1 && pm.some((id, i) => nm[i] !== id)) {
    const sp = [...pm].sort();
    const sn = [...nm].sort();
    if (sp.every((id, i) => sn[i] === id)) {
      const seat = (action as { seat?: number }).seat;
      if (seat !== undefined) offer(seat, 'mansion', nm);
    }
  }
  return out;
}

/**
 * Parlor (loc-024): "At the end of a buy during which you gained a card, you
 * may pay 40 gold to gain a skill." Post-buy window; the gain is tracked via
 * gainedThisTurn (gainCard records every buy's gain).
 */
function applyParlorBuyHook(prev: GameState, next: GameState, action: Action): GameState {
  if (action.type !== 'buy') return next;
  const seat = action.seat;
  const before = prev.seats[seat];
  const p = next.seats[seat];
  if (before === undefined || p === undefined || p.dead || p.downed) return next;
  if ((p.gainedThisTurn?.length ?? 0) <= (before.gainedThisTurn?.length ?? 0)) return next;
  const cost = parlorGoldCost(next, seat);
  if (cost === undefined || p.turnGold < cost) return next;
  if (next.prompts.some(x => x.seat === seat && x.payload?.kind === 'parlorSkillOffer')) return next;
  return {
    ...next,
    prompts: [...next.prompts, {
      id: `parlor-skill-${seat}-v${next.version}`,
      seat,
      text: `Parlor: pay ${cost} gold to gain a skill?`,
      options: ['Pay', 'Decline'],
      payload: { kind: 'parlorSkillOffer', gold: String(cost) },
    }],
  };
}

/**
 * Passage to the Shed (loc-025): "When you trash a card, you may expend an xp
 * to trash a card in your hand or discard." Trashing has no choke point — diff
 * `removed` and offer the OWNER of each newly trashed card (same pattern as
 * the Lord Spencer's Study XP hook). Resolving the window trashes again, so
 * the offer chains while XP lasts (each trash is a new trigger).
 */
function applyPassageShedHook(prev: GameState, next: GameState): GameState {
  const already = new Set(prev.removed);
  const owners = new Set<number>();
  for (const id of next.removed) {
    if (already.has(id)) continue;
    const seat = next.cards[id]?.location.seat;
    if (seat !== undefined) owners.add(seat);
  }
  let out = next;
  for (const seat of owners) {
    const p = out.seats[seat];
    if (p === undefined || p.dead || p.downed) continue;
    const cost = shedXpCost(out, seat);
    if (cost === undefined || (p.xp ?? 0) < cost) continue;
    const pool = [...p.hand, ...p.discard];
    if (pool.length === 0) continue;
    if (out.prompts.some(x => x.seat === seat && x.payload?.kind === 'passageShedTrash')) continue;
    out = {
      ...out,
      prompts: [...out.prompts, {
        id: `passage-shed-${seat}-v${out.version}`,
        seat,
        text: `Passage to the Shed: spend ${cost} XP to trash a card from your hand or discard?`,
        options: [...pool, 'Decline'],
        payload: { kind: 'passageShedTrash', xp: String(cost) },
      }],
    };
  }
  return out;
}

/**
 * ch-005q Jill L1: "+5 Damage for every Action Card she discards this turn
 * (Action Cards played do not count)". Discarding has no single choke point
 * (same problem AM-005's trash had), so the counter is a DIFF of each seat's
 * discard pile across the action — any Action-type card that newly joins the
 * pile counts, from every source, and played Action cards (which sit in the
 * play area) can never count. The amount feeds explore damage via
 * `actionDiscardDamage`.
 */
function applyActionDiscardedHooks(prev: GameState, next: GameState): GameState {
  let out = next;
  for (let seat = 0; seat < next.seats.length; seat++) {
    const before = prev.seats[seat];
    const seatNext = next.seats[seat];
    if (before === undefined || seatNext === undefined) continue;
    if (before.discard.length === seatNext.discard.length) continue;
    const already = new Set(before.discard);
    let added = 0;
    for (const id of seatNext.discard) {
      if (already.has(id)) continue;
      const inst = next.cards[id];
      const def = inst === undefined ? undefined : next.cardDefs[inst.cardId];
      if (def?.type === 'action') added++;
    }
    if (added === 0) continue;
    const total = (before.actionsDiscardedThisTurn ?? 0) + added;
    out = {
      ...out,
      seats: out.seats.map(s => (s.seat === seat ? { ...s, actionsDiscardedThisTurn: total } : s)),
    };
  }
  return out;
}

/**
 * Fan Location — Lord Spencer's Study: "When you trash a card, gain 1 xp."
 * Same reasoning as the AM-005 hook below: trashing has no single choke
 * point, so diff `removed` and pay the seat that OWNED the card (its
 * CardInstance still records the owning seat in `location`).
 */
function applyLocationTrashXpHooks(prev: GameState, next: GameState): GameState {
  const already = new Set(prev.removed);
  const xp = new Map<number, number>();
  for (const id of next.removed) {
    if (already.has(id)) continue;
    const seat = next.cards[id]?.location.seat;
    if (seat === undefined) continue;
    const amount = locationXpOnTrash(next, seat);
    if (amount <= 0) continue;
    xp.set(seat, (xp.get(seat) ?? 0) + amount);
  }
  if (xp.size === 0) return next;
  return {
    ...next,
    seats: next.seats.map(s => (xp.has(s.seat) ? { ...s, xp: (s.xp ?? 0) + (xp.get(s.seat) ?? 0) } : s)),
  };
}

/**
 * AM-005 "When you Trash this card, you get +10 Gold during this turn."
 *
 * Trashing has no single choke point — 45 reducer sites push an instance onto
 * `removed` — so the trigger is a diff of `removed` after the action resolves.
 * That covers every trash source (Item Management, WE-030, CW-029, SK-016,
 * AC-044/047, Rebecca L2, Cover-up, infected effects, …) and cannot drift when
 * a new one is added. The Gold goes to the seat that OWNED the card: "you trash
 * this card" is the owner's action, and an opponent's effect trashing your ammo
 * is still your card being trashed.
 */
/**
 * Fan character (b4m-ch-015 Leon): "Once per round, when another Player Trashes
 * a card, you can put that card into your Hand."
 *
 * Trashing has no single choke point (same problem AM-005's trash-XP had), so
 * this is a DIFF of the game's `removed` list across the action, filtered to
 * cards the acting seat trashed. Leon gets ONE offer per round; picking a card
 * (or declining) consumes it.
 */
function applyLeonTrashHook(prev: GameState, next: GameState, action: Action): GameState {
  // (The claim resolves through chooseOption, not its own action type.)
  if (next.removed.length <= prev.removed.length) return next;
  const seat = (action as { seat?: number }).seat;
  if (seat === undefined) return next;
  const newlyRemoved = next.removed.filter(id => !prev.removed.includes(id));
  if (newlyRemoved.length === 0) return next;
  let out = next;
  for (const leon of next.seats) {
    if (leon.seat === seat || leon.dead || leon.downed) continue;
    if (!leonTrashClaimAvailable(next, leon.seat)) continue;
    const charInst = next.cards[leon.characterInstanceId];
    const charDef = charInst === undefined ? undefined : next.cardDefs[charInst.cardId];
    const level = charDef === undefined ? 0 : levelForDecorations(charDef.level1At, charDef.level2At, leon.decorations);
    if (!abilitiesForLevel(charDef?.abilities, level)
      .some(a => a.kind === 'takeTrashedCardFromOtherPlayerOncePerRound')) continue;
    out = {
      ...out,
      version: out.version + 1,
      prompts: [...out.prompts, {
        id: `leon-trash-${leon.seat}-v${out.version}`,
        seat: leon.seat,
        text: 'Leon Kennedy: put a card another player trashed into your Hand?',
        options: [...newlyRemoved, 'Decline'],
        payload: { kind: 'leonTrashClaim' },
      }],
    };
    break;
  }
  return out;
}

function applyTrashAmmoGoldHooks(prev: GameState, next: GameState): GameState {
  if (next.removed.length === prev.removed.length) return next;
  const already = new Set(prev.removed);
  const gold = new Map<number, number>();
  for (const id of next.removed) {
    if (already.has(id)) continue;
    const inst = prev.cards[id];
    const def = inst === undefined ? undefined : next.cardDefs[inst.cardId];
    const amount = (def?.ammoEffects ?? []).find(e => e.kind === 'gainGoldWhenTrashed')?.amount ?? 0;
    if (amount <= 0) continue;
    const seat = ownerSeatOf(prev, id);
    if (seat === undefined) continue;
    gold.set(seat, (gold.get(seat) ?? 0) + amount);
  }
  if (gold.size === 0) return next;
  return {
    ...next,
    seats: next.seats.map(s => (gold.has(s.seat)
      ? { ...s, turnGold: s.turnGold + (gold.get(s.seat) ?? 0) }
      : s)),
  };
}

/** Outbreak: all Characters have a Maximum Infection Level of 10. */
export const MAX_INFECTION_LEVEL = 10;

/**
 * Outbreak hooks that must run AFTER an action is applied:
 *  - Exploring the Mansion or Attacking an Infected Character suppresses
 *    that seat's end-of-turn Infection increase.
 *  - Reaching the Maximum Infection Level kills the Character, who
 *    reanimates as an Infected Character on its next turn.
 */
function applyOutbreakHooks(prev: GameState, next: GameState, action: Action): GameState {
  void prev;
  // cu-004 Ashley: a PARKED explore has not happened yet — do not mark the
  // seat as explored, pay its Explore debt, or log an exploreReveal line
  // for the peeked card. All of that lands with the re-dispatched explore
  // (decline: the first card is fought; accept: the second card is).
  if (action.type === 'explore' && next.ashleyAsk !== undefined) return next;
  let state = next;
  const mark = (seat: number): void => {
    const s = state.seats[seat];
    if (s === undefined) return;
    state = {
      ...state,
      seats: state.seats.map(x => (x.seat === seat ? { ...x, exploredOrAttackedThisTurn: true } : x)),
    };
  };
  if (action.type === 'explore') {
    mark(action.seat);
    // CH-000 Rachael Foley L1: every Explore works down the turn's Explore
    // debt, whatever explore path was taken (single, multi, weapon-granted).
    // A multi-explore with exploreCount 2 IS two Explores, so it pays 2.
    state = payExploreDebt(state, action.seat, action.exploreCount ?? 1);
    // Which mansion card was revealed? Prefer the engine's OWN record on the
    // explore action (`revealedInstanceIds`): it is exact and covers cards
    // that end up back in the deck (Zombie Grab, a bottomed card, a shuffled-
    // back Infected), which a deck-zone diff cannot see. Fall back to the diff
    // for logs written before that field existed.
    // `revealedInstanceIds` is written onto the LOGGED action by
    // `recordExploreReveals` (a clone in nextBase.log) — the raw `action`
    // object this hook receives never carries it.
    let loggedExplore: Action | undefined;
    for (let i = state.log.length - 1; i >= 0; i--) {
      const e = state.log[i];
      if (e !== undefined && e.action.type === 'explore') { loggedExplore = e.action; break; }
    }
    const engineRevealed = (loggedExplore as { revealedInstanceIds?: readonly string[] } | undefined)
      ?.revealedInstanceIds ?? null;
    const prevDeck = new Set(prev.mansionDeck);
    const nextDeck = new Set(state.mansionDeck ?? []);
    const diffRevealed: string[] = [];
    for (const id of prevDeck) { if (!nextDeck.has(id)) diffRevealed.push(id); }
    const revealedInstances = engineRevealed ?? diffRevealed;
    const removed = new Set(state.removed);
    /** Where a revealed card ended up. A defeated Infected's CardInstance keeps
     *  `zone: 'mansionDeck'` — the trophy is the seat's `attached` entry. */
    const outcomeOf = (id: string): 'defeated' | 'removed' | 'notDefeated' => {
      if (removed.has(id)) return 'removed';
      const attached = state.seats.some(seat => seat.attached.includes(id));
      if (attached) return 'defeated';
      return 'notDefeated';
    };
    // The primary card is the first revealed one that RESOLVED (defeated or
    // removed); a card merely revealed and returned to the deck is the fallback.
    const resolved = revealedInstances.filter(id => outcomeOf(id) !== 'notDefeated');
    const primaryRevealed = resolved[0] ?? revealedInstances[0] ?? undefined;
    const validCardsOrPrimary = primaryRevealed !== undefined ? [primaryRevealed] : [];
    if (validCardsOrPrimary.length > 0) {
      // Use the first revealed card as the primary reveal.
      const instanceId = validCardsOrPrimary[0]!;
      const cardData = state.cards[instanceId];
      let name = 'Unknown';
      if (cardData && typeof cardData.cardId === 'string' && cardData.cardId.length > 0) {
        const cdef = state.cardDefs[cardData.cardId];
        name = (cdef?.name ?? cardData.cardId);
      } else if (cardData) {
        name = cardData.cardId ?? 'Unknown';
      }
      const outcome = outcomeOf(instanceId);
      const before = prev.seats[action.seat];
      const after = state.seats[action.seat];
      const damageTaken = before !== undefined && after !== undefined
        ? Math.max(0, before.hp - after.hp)
        : 0;
      state = {
        ...state,
        log: [...state.log, { seq: state.log.length + 1, action: { type: 'exploreReveal' as const, seat: action.seat, instanceId, name, outcome, damageTaken } }],
      };
    }
  } else if (action.type === 'attack') {
    const target = state.seats[action.targetSeat];
    if (target?.isInfectedCharacter === true) mark(action.seat);
  }
  // Outbreak-only reanimation. The explore-reveal log entry above is emitted
  // for EVERY explore regardless of mode.
  if (state.infectionDeck !== undefined) {
    for (let i = 0; i < state.seats.length; i++) {
    const s = state.seats[i];
    if (s === undefined) continue;
    const level = s.infectionCards?.length ?? 0;
      // "Becoming the Infected": 10 Infection counters remove the Character.
      // The check deliberately allows a seat that DIED physically with the
      // counters already on it (physical death resolved earlier in this hook
      // chain, so s.dead was already true when the level check ran) — as long
      // as it is not already pending or already an Infected Character.
      if (level >= MAX_INFECTION_LEVEL && s.pendingReanimate !== true && s.isInfectedCharacter !== true) {
        state = reanimateAsInfected(state, s.seat);
      }
    }
  }
  return state;
}

/**
 * Outbreak "Becoming the Infected": shuffle the Character's cards together
 * (including the face-up Infections), remove the Character card and its
 * non-Infected attachments, and mark the seat to reanimate as a random
 * Infected Character on its next turn.
 */
function reanimateAsInfected(state: GameState, seat: number): GameState {
  const player = state.seats[seat] as PlayerState;
  // "Shuffle their cards together" includes the Play Area: the rulebook
  // is explicit that Items and Ammunition played this turn stay there until
  // the end of the turn, so they are the Character's cards at the moment of
  // death. Dropping them here destroyed every card the player had played
  // that turn (ammo, weapons, items).
  const combined = shuffle(makeRng(state.rngState), [
    ...player.hand,
    ...player.playArea,
    ...player.discard,
    ...player.inventory,
    ...(player.infectionCards ?? []),
  ]);
  const newPlayer: PlayerState = {
    ...player,
    dead: true,
    downed: false,
    hp: 0,
    hand: [],
    playArea: [],
    discard: [],
    inventory: combined.value,
    infectionCards: [],
    pendingReanimate: true,
  };
  return {
    ...state,
    rngState: combined.rng.s,
    seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
  };
}

function applyDamageTakenHooks(prev: GameState, next: GameState): GameState {
  let state = next;
  for (let i = 0; i < state.seats.length; i++) {
    const seat = state.seats[i];
    const before = prev.seats[i];
    if (seat === undefined || before === undefined) continue;
    if (seat.hp >= before.hp) continue;          // no damage this action
    // CH-045 HUNK (Mercenaries): "When Hunk would take any Damage, you can lower
    // that Damage by 20. In that case, Gain 1 'Ammo x10'." Every damage site now
    // offers this as a HELD choice (queueHunkReductionPrompt) whose resolver pays
    // the Ammo on acceptance, so the old automatic post-action Ammo grant is gone
    // (it used to pay the Ammo even where the -20 was applied silently / not at
    // all). Held damage leaves Health unchanged, so it never reaches this diff.
    // CH-015 Hunk L1 (Alliance): "When Hunk would take any damage, you can give
    // that damage to your Partner instead." Offered from this post-action diff
    // hook so ONE code path covers every damage source (explore, poison, trap,
    // AoE, off-turn). It is a CHOICE, so the damage lands first and the player
    // may retroactively hand it to the Partner.
    // Only the MAIN can redirect — Hunk as a Partner has no partner of his own.
    // A hit that downed him is not offered: the down has already been applied.
    if (!seat.downed && !seat.dead && seat.partnerInstanceId !== undefined &&
        (seat.partnerHp ?? 0) > 0 &&
        characterAbilities(prev, seat.seat).some(a => a.kind === 'damageRedirectToPartner')) {
      const lost = before.hp - seat.hp;
      if (lost > 0) {
        state = {
          ...state,
          prompts: [...state.prompts, {
            id: `hunk-redirect-${seat.seat}-v${state.version}`,
            seat: seat.seat,
            text: `Hunk took ${lost} damage — give that damage to your Partner instead?`,
            options: ['Give the damage to your Partner', 'Decline'],
            payload: { kind: 'hunkRedirect', lost: String(lost) },
          }],
        };
      }
    }
    if (seat.seat !== state.activeSeat) continue; // only "during your turn"
    // A downed character has no hand (revive redraws one); drawing here would
    // silently drop the cards at revive, so the trigger is skipped instead.
    if (seat.downed || seat.dead) continue;
    const draw = cardsOnDamageTakenDuringTurn(characterAbilities(prev, seat.seat), true);
    if (draw <= 0) continue;
    const d = drawWithReshuffle({ deck: seat.inventory, discard: seat.discard, count: draw, rngState: state.rngState });
    state = {
      ...state,
      rngState: d.rngState,
      seats: state.seats.map(s => (s.seat === seat.seat
        ? { ...s, hand: [...s.hand, ...d.hand], inventory: d.deck, discard: d.discard }
        : s)),
    };
  }
  return state;
}

/** Shared attach-to-Partner mutation: moves `instanceId` from hand to the
 *  Partner's attachment list (optionally replacing a full slot, discarding the
 *  displaced card). Used by the direct `attachToPartner` action and by the
 *  guided prompt chain (attachToPartnerStart → card prompt → slot prompt). */
function attachToPartnerSeats(
  state: GameState,
  seat: number,
  instanceId: string,
  replaceIndex?: 0 | 1,
): readonly PlayerState[] {
  const player = state.seats[seat] as PlayerState;
  let attached = [...(player.partnerAttached ?? [])];
  const hand = player.hand.filter(id => id !== instanceId);
  let newDiscard = [...player.discard];
  const attachCap = partnerAttachCap(seatAbilities(state, seat));
  if (attached.length >= attachCap && replaceIndex !== undefined && replaceIndex >= 0 && replaceIndex < attachCap) {
    const removed = attached[replaceIndex];
    if (removed !== undefined) {
      attached = attached.filter((_, i) => i !== replaceIndex);
      newDiscard = [...newDiscard, removed];
    }
  }
  attached = [...attached, instanceId];
  const newPlayer: PlayerState = {
    ...player,
    hand,
    actionsLeft: player.actionsLeft - 1,
    partnerAttached: attached,
    discard: newDiscard,
  };
  return state.seats.map(s => (s.seat === seat ? newPlayer : s));
}

/**
 * Records an off-turn targeting event on `target` (a card or ability
 * aimed at that Player while it is NOT their turn). The client shows a board
 * banner from this list so the viewing player knows they were targeted;
 * `startTurn` clears it when the seat's own turn begins. Dedupes the same
 * (by, reason) pair and keeps the newest 3 so a flood of effects cannot
 * spam the banner.
 */
export function recordTargeted(
  state: GameState,
  target: number,
  bySeat: number,
  reason: TargetReason,
): GameState {
  return {
    ...state,
    seats: state.seats.map(s => {
      if (s.seat !== target) return s;
      const cur = (s.targetedBy ?? []).filter(n => !(n.seat === bySeat && n.reason === reason));
      return { ...s, targetedBy: [...cur, { seat: bySeat, reason }].slice(-3) };
    }),
  };
}

function applyActionInternal(state: GameState, action: Action): GameState {
  if (action.type === 'startGame') {
    throw new Error('applyAction: startGame handled by game.ts setup');
  }

  const result = validateAction(state, action);
  if (!result.ok) {
    throw new Error('applyAction: ' + result.reason);
  }

  const nextBase = {
    version: state.version + 1,
    log: [...state.log, { seq: state.log.length + 1, action }],
  };

  // Targeted-by notices (the banner): stay visible until the seat takes a real
  // decision-bar action — explore / buy / play / end turn / ability... Prompt
  // answers (chooseOption, e.g. a forced explore's Take / Send-to-bottom) are
  // part of the reveal flow, NOT a decision-bar interaction, so they do not
  // dismiss it. Engine-internal forced explores apply through resolvers, not
  // this entry point, so the notice Sherry just recorded on the target is
  // never wiped here.
  if (action.seat !== undefined && action.type !== 'chooseOption') {
    state = {
      ...state,
      seats: state.seats.map(s =>
        s.seat === action.seat && (s.targetedBy ?? []).length > 0
          ? { ...s, targetedBy: undefined }
          : s,
      ),
    };
  }

  // The explore case records the cards it revealed, so the client's reveal
  // overlay can step through ALL of them. A CI-002 Crow chain or a MA-039 /
  // MA-072 expansion reveals more cards than `exploreCount`, and the client
  // cannot recover the extra ones from the deck diff — a revealed card that is
  // returned (bottomed / shuffled back) looks exactly like an unrevealed deck
  // card. The entry is located by its seq, so it does not matter where in the
  // (very branched) explore case this runs.
  const recordExploreReveals = (instanceIds: readonly string[]): void => {
    const seq = state.log.length + 1;
    nextBase.log = nextBase.log.map(entry =>
      entry.seq === seq && entry.action.type === 'explore'
        ? { ...entry, action: { ...entry.action, revealedInstanceIds: instanceIds } }
        : entry,
    );
  };

  // The attack case records the hit it just resolved so the client can reuse
  // the mansion-door battle line for PvP (Outbreak attacks have no revealed
  // Mansion card, so there is nothing for a zone diff to observe).
  const recordAttackResult = (result: AttackResult): void => {
    const seq = state.log.length + 1;
    nextBase.log = nextBase.log.map(entry =>
      entry.seq === seq && entry.action.type === 'attack'
        ? { ...entry, action: { ...entry.action, attackResult: result } }
        : entry,
    );
  };

  // Non-explore ability/effect reveals (Ada's peek, the PDA, Master of
  // Unlocking, …). A peek leaves the card in its pile, so the client cannot
  // recover it from a zone diff — the engine hands the revealed set over on
  // the action's log entry. The client pauses and shows the card.
  const recordCardReveals = (reveals: readonly CardReveal[]): void => {
    if (reveals.length === 0) return;
    const seq = state.log.length + 1;
    nextBase.log = nextBase.log.map(entry =>
      entry.seq === seq ? { ...entry, reveals: [...(entry.reveals ?? []), ...reveals] } : entry,
    );
  };

  switch (action.type) {
    case 'playActionCard': {
      const { seat, instanceId } = action;
      const player = state.seats[seat] as PlayerState;
      const def = cardDef(state, instanceId) as CardDef;

      const freeRepeat = action.isFreeRepeat === true;
      // Statue Corridor (loc-029): gold-icon action cards cost no actions.
      const freeGoldAction = statueCorridorInvested(state, seat) && (def.bonuses?.gold ?? 0) > 0;
      // Stuffed Deer Room (loc-037): the revealed action plays for free.
      const freePlay = action.isFreePlay === true;
      // AC-040 Vengeful Intention: once its "Each time you play another action
      // this turn" damage is armed, every further Action card played this turn
      // deals that much damage. Read from the PRE-play player, so the card that
      // arms the effect is never charged for itself. Automatic (no prompt):
      // the printed text is a cost, not a choice.
      const vengefulDamage = player.damagePerAdditionalActionThisTurn ?? 0;
      let vengefulHp = player.hp;
      if (vengefulDamage > 0) {
        const ric = applyRicardoDamage(state, seat, player.hp, vengefulDamage);
        state = ric.state;
        vengefulHp = ric.hp;
      }
      const played = withBonusesAndDraws(
              {
                ...player,
                hp: vengefulHp,
                hand: player.hand.filter(id => id !== instanceId),
                playArea: [...player.playArea, instanceId],
                // A free repeat resolves the card again WITHOUT spending an Action.
                actionsLeft: (freeRepeat || freeGoldAction || freePlay) ? player.actionsLeft : player.actionsLeft - 1,
              },
              def,
              state.rngState,
            );

            let weaponDamageBonusThisTurn = played.player.weaponDamageBonusThisTurn;
            let perWeaponDamageBonusThisTurn = played.player.perWeaponDamageBonusThisTurn ?? 0;
            for (const e of def.actionEffects ?? []) {
              if (e.kind === 'allWeaponsPlusDamageThisTurn') {
                // Deadly Aim: +amount to EACH Weapon used this turn.
                perWeaponDamageBonusThisTurn += e.amount;
              } else if (e.kind === 'characterPlusDamageThisTurn') {
                // Melee (ac-046): flat +amount Damage this turn.
                weaponDamageBonusThisTurn += e.amount;
              }
            }
            if (def.id === 'ac-023') {
              weaponDamageBonusThisTurn += 20;
            }
            // AC-013 Partners / AC-014 Star-Crossed Duo: attach this card to the
            // partner (if any) on play. The card leaves the Play Area — it is
            // now attached, and leaving a copy in both zones would duplicate it
            // when the Play Area is discarded at end of turn.
            const attachesToPartner = (def.id === 'ac-013' || def.id === 'ac-014' || def.id === 'ac-020')
              && player.partnerInstanceId !== undefined
              && (played.player.partnerAttached ?? []).length < partnerAttachCap(seatAbilities(state, seat));
            let partnerAttached = played.player.partnerAttached ?? [];
            if (attachesToPartner) {
              partnerAttached = [...partnerAttached, instanceId];
            }
            let newPlayer: PlayerState = {
              ...played.player,
              playArea: attachesToPartner
                ? played.player.playArea.filter(id => id !== instanceId)
                : played.player.playArea,
              partnerAttached,
              weaponDamageBonusThisTurn,
              perWeaponDamageBonusThisTurn,
              turnGold: played.player.turnGold + actionBonus(seatAbilities(state, seat), def) + trashEffectBonus(seatAbilities(state, seat), def),
            };
            let ac015Rng = played.rngState;
            if (def.id === 'ac-015' && !player.partnerInstanceId) {
              const d = drawWithReshuffle({ deck: newPlayer.inventory, discard: newPlayer.discard, count: 2, rngState: ac015Rng });
              newPlayer = { ...newPlayer, hand: [...newPlayer.hand, ...d.hand], inventory: d.deck, discard: d.discard };
              ac015Rng = d.rngState;
            }
            if (def.id === 'ac-024') {
              const d = drawWithReshuffle({ deck: newPlayer.inventory, discard: newPlayer.discard, count: 1, rngState: ac015Rng });
              newPlayer = { ...newPlayer, hand: [...newPlayer.hand, ...d.hand], inventory: d.deck, discard: d.discard, actionsLeft: newPlayer.actionsLeft + 1 };
              ac015Rng = d.rngState;
            }
            if (def.id === 'ac-025') {
              const d = drawWithReshuffle({ deck: newPlayer.inventory, discard: newPlayer.discard, count: 2, rngState: ac015Rng });
              newPlayer = { ...newPlayer, hand: [...newPlayer.hand, ...d.hand], inventory: d.deck, discard: d.discard };
              ac015Rng = d.rngState;
            }
            if (def.id === 'ac-026') {
              newPlayer = { ...newPlayer, actionsLeft: newPlayer.actionsLeft + 1 };
            }            if (def.id === 'ac-029') {
              newPlayer = { ...newPlayer, actionsLeft: newPlayer.actionsLeft + 1 };
            }
            if (def.id === 'ac-027') {
              // +2 Actions; "decrease by any amount, then increase by the
              // same amount minus one" is a net -1 Infection Level.
              const lvl = newPlayer.infectionCards?.length ?? 0;
              newPlayer = {
                ...newPlayer,
                actionsLeft: newPlayer.actionsLeft + 2,
                infectionCards: lvl > 0 ? (newPlayer.infectionCards ?? []).slice(0, -1) : [],
              };
            }
            if (def.id === 'ac-030') {
              // +2 cards, then attach this card to your character.
              const d = drawWithReshuffle({ deck: newPlayer.inventory, discard: newPlayer.discard, count: 2, rngState: ac015Rng });
              newPlayer = {
                ...newPlayer,
                hand: [...newPlayer.hand, ...d.hand],
                inventory: d.deck,
                discard: d.discard,
                playArea: newPlayer.playArea.filter(id => id !== instanceId),
                attached: [...newPlayer.attached, instanceId],
              };
              ac015Rng = d.rngState;
            }
            if (def.id === 'ac-019' && newPlayer.hand.length > 0) {
              const d = drawWithReshuffle({ deck: newPlayer.inventory, discard: newPlayer.discard, count: 1, rngState: ac015Rng });
              newPlayer = { ...newPlayer, hand: [...newPlayer.hand, ...d.hand], inventory: d.deck, discard: d.discard };
              ac015Rng = d.rngState;
            }

      let prompts = state.prompts;
      let promptKind: string | undefined;
      let promptOptions: readonly string[] | undefined;
      let promptInstanceId: string | undefined;
      let promptExtra: Readonly<Record<string, string | number>> | undefined;
      // Cards this action reveals through an ability/effect (Mansion peek,
      // PDA, Master of Unlocking, …) — handed to the client's reveal overlay.
      const cardReveals: CardReveal[] = [];
      const attachedZoneIds: string[] = [];
      for (const e of def.actionEffects ?? []) {
        if (e.kind === 'recoverWeaponFromDiscardToHand') {
          const weaponsInDiscard = player.discard.filter(id => cardDef(state, id)?.type === 'weapon');
          if (weaponsInDiscard.length > 0) {
            promptKind = 'recoverWeaponFromDiscardToHand';
            promptOptions = weaponsInDiscard;
          }
          break;
        }
        if (e.kind === 'moveHandCardToTopOfInventory') {
                  if (played.player.hand.length > 0) {
                    promptKind = 'moveHandCardToTopOfInventory';
                    promptOptions = played.player.hand;
                  }
                  break;
                }
                if (e.kind === 'trashHandCard') {
                  if (played.player.hand.length > 0) {
                    promptKind = 'trashHandCard';
                    promptOptions = played.player.hand;
                  }
                  break;
                }
                if (e.kind === 'trashHandThenOptionalShufflePile') {
                  // B4M-AC-002 Fateful Encounter.
                  if (played.player.hand.length > 0) {
                    promptKind = 'b4mTrashForShuffle';
                    promptOptions = played.player.hand;
                  }
                  break;
                }
                if (e.kind === 'trashHandGainActionIfCostAboveZero') {
                  // B4M-AC-007 Destroy The Evidence.
                  if (played.player.hand.length > 0) {
                    promptKind = 'b4mTrashGainAction';
                    promptOptions = played.player.hand;
                  }
                  break;
                }
                if (e.kind === 'moveOtherPlayerDiscardToInventoryTop') {
                  // B4M-AC-012 Pursue And Evade.
                  const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed && s.discard.length > 0);
                  if (others.length > 0) {
                    promptKind = 'b4mPursueChoosePlayer';
                    promptOptions = others.map(s => String(s.seat));
                  }
                  break;
                }
                if (e.kind === 'hunnigansResearch') {
                  // B4M-AC-006 Hunnigan's Research.
                  promptKind = 'b4mHunnigan';
                  promptOptions = ['Look at Inventory top', 'End-of-turn Mansion peek', 'Shuffle a Resource Pile', 'Decline'];
                  break;
                }
        if (e.kind === 'lookAtMansionTop') {
                  promptKind = 'lookAtMansionTop';
                  promptOptions = ['OK'];
                  cardReveals.push(
                    ...state.mansionDeck.slice(0, e.count).map(instanceId => ({ instanceId, pile: 'mansion' as const })),
                  );
                  break;
                }
        if (e.kind === 'weskersSecret') {
          const top4 = state.mansionDeck.slice(0, 4);
          if (top4.length > 0) {
            promptKind = 'weskersSecretMansion';
            promptOptions = [...top4, 'Decline'];
            cardReveals.push(...top4.map(instanceId => ({ instanceId, pile: 'mansion' as const })));
          }
          break;
        }
                if (e.kind === 'trashUpToTwoFromDiscard') {
                                  // Up to 2 choices: offer the whole discard, DONE ends the chain.
                                  if (player.discard.length > 0) {
                                    promptKind = 'trashUpToTwoFromDiscard';
                                    promptOptions = [...player.discard, 'DONE'];
                                  }
                                  break;
                                }
                                if (e.kind === 'trashUpToFromHandOrDiscard') {
                                  // CAC-001 Can't Let Go: up to N from hand OR discard.
                                  const pool = [...player.hand, ...player.discard];
                                  if (pool.length > 0) {
                                    promptKind = 'cantLetGoChoice';
                                    promptOptions = [...pool, 'DONE'];
                                    promptExtra = { max: String(e.max), draw: String(e.draw) };
                                  }
                                  break;
                                }
                                if (e.kind === 'upgradeAmmoBy30Gold') {
                                  const ammoInHand = played.player.hand.filter(id => cardDef(state, id)?.type === 'ammunition');
                                  if (ammoInHand.length > 0) {
                                    promptKind = 'upgradeAmmoBy30Gold';
                                    promptOptions = ammoInHand;
                                  }
                                  break;
                                }
                                if (e.kind === 'stealRevealedWeaponsFromOpponentsTopCards') {
                                  // Master of Unlocking: everyone else's top inventory card is
                                  // revealed; each revealed Weapon may be taken (chain, DONE ends).
                                  const revealed: string[] = [];
                                  for (const other of state.seats) {
                                    if (other.seat === seat || other.dead) continue;
                                    const top = other.inventory[0];
                                    if (top !== undefined && cardDef(state, top)?.type === 'weapon') {
                                      revealed.push(top);
                                      cardReveals.push({ instanceId: top, pile: 'inventory', ownerSeat: other.seat });
                                    }
                                  }
                                  if (revealed.length > 0) {
                                    promptKind = 'stealRevealedWeaponsFromOpponentsTopCards';
                                    promptOptions = [...revealed, 'DONE'];
                                  }
                                  break;
                                }
                                // negateWeaponCost40OrLessFromHand: v1 reactive no-op, no prompt
                              if (e.kind === 'chooseOtherPlayerRevealHand') {
                                const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed);
                                if (others.length > 0) {
                                  const maxCostEffect = def.actionEffects?.find(x => x.kind === 'chooseActionCardCostAtMost');
                                  const maxCost = maxCostEffect && maxCostEffect.kind === 'chooseActionCardCostAtMost' ? maxCostEffect.maxCost : 70;
                                  promptKind = 'chooseOtherPlayerRevealHand';
                                  promptOptions = [...others.map(s => String(s.seat))];
                                  promptExtra = { maxCost: String(maxCost) };
                                }
                                break;
                              }
                              if (e.kind === 'lookAtTopInventory') {
                                // AC-035 PDA: look at the top N inventory cards.
                                const top = played.player.inventory.slice(0, e.count);
                                if (top.length > 0) {
                                  promptKind = 'pdaLook';
                                  promptOptions = [...top, 'None'];
                                  promptExtra = { looked: top.join(',') };
                                  cardReveals.push(...top.map(instanceId => ({ instanceId, pile: 'inventory' as const })));
                                }
                                break;
                              }                              if (e.kind === 'higherPriorities') {
                                promptKind = 'higherPriorities';
                                promptOptions = ['+3 cards', '+2 actions'];
                                break;
                              }
                              if (e.kind === 'powerOfTVirus') {
                                promptKind = 'powerOfTVirus';
                                promptOptions = ['Trash for +20 Gold', 'Decline'];
                                promptInstanceId = instanceId;
                                break;
                              }

                              if (e.kind === 'injection') {
                                promptKind = 'injectionDiscard';
                                promptOptions = [...played.player.hand, 'DONE'];
                                break;
                              }
                              if (e.kind === 'partingWays') {
                                promptKind = 'partingWays';
                                promptOptions = [...played.player.hand, 'Decline'];
                                break;
                              }
                              if (e.kind === 'gatheringDarkness') {
                                const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed);
                                if (others.length > 0) {
                                  promptKind = 'gatheringDarkness';
                                  promptOptions = [...others.map(s => String(s.seat))];
                                }
                                break;
                              }
                              if (e.kind === 'iHaveThis') {
                                const costlyWeapons = played.player.hand.filter(id => {
                                  const c = cardDef(state, id);
                                  return c?.type === 'weapon' && (c.cost ?? 0) >= 50;
                                });
                                if (costlyWeapons.length > 0) {
                                  promptKind = 'iHaveThis';
                                  promptOptions = [...costlyWeapons, 'Decline'];
                                }
                                break;
                              }
                              // --- Mercenaries actions ---
                              if (e.kind === 'choosePlayerDiscardWeaponForDamage') {
                                const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed);
                                if (others.length > 0) {
                                  promptKind = 'ac043ChoosePlayer';
                                  promptOptions = [...others.map(s => String(s.seat))];
                                }
                                break;
                              }
                              if (e.kind === 'discardTwoThenTrashOneFromHand') {
                                if (played.player.hand.length > 0) {
                                  promptKind = 'ac044Discard';
                                  promptOptions = [...played.player.hand];
                                }
                                break;
                              }
                              if (e.kind === 'choosePlayerForCoupDeGrace') {
                                const candidates = [...played.player.hand, ...played.player.playArea]
                                  .filter(id => cardDef(state, id)?.type === 'weapon');
                                if (candidates.length > 0) {
                                  promptKind = 'ac045ChooseWeapon';
                                  promptOptions = [...candidates];
                                }
                                break;
                              }
                              if (e.kind === 'trashTwoFromHandForGoldIfSameType') {
                                if (played.player.hand.length >= 2) {
                                  promptKind = 'ac047ChooseFirst';
                                  promptOptions = [...played.player.hand];
                                }
                                break;
                              }
                              if (e.kind === 'choosePlayerForBackstab') {
                                const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed);
                                if (others.length > 0) {
                                  promptKind = 'ac048ChoosePlayer';
                                  promptOptions = [...others.map(s => String(s.seat))];
                                }
                                break;
                              }
                              if (e.kind === 'moveHandToInventoryBottomAndDraw') {
                                if (played.player.hand.length > 0) {
                                  promptKind = 'ac049Move';
                                  promptOptions = [...played.player.hand, 'DONE'];
                                }
                                break;
                              }
                              }
                      if (promptKind !== undefined && promptOptions !== undefined) {
        prompts = [
          ...prompts,
          {
            id: 'p' + (state.prompts.length + 1),
            seat,
            text: def.text,
            options: promptOptions,
            payload: { kind: promptKind, instanceId, ...(promptExtra ?? {}) },
          },
        ];
        // Reset to prevent duplicate prompt from second loop
        promptKind = undefined;
        promptOptions = undefined;
      }

      // AC-016 Archrival: all players discard down to one or fewer cards attached to their partners.
      const applyArchrival = (p: PlayerState): PlayerState => {
        if (def.id !== 'ac-016') return p;
        const pa = p.partnerAttached ?? [];
        if (pa.length <= 1) return p;
        const keep = pa.slice(0, 1);
        const excess = pa.slice(1);
        return { ...p, partnerAttached: keep, discard: [...p.discard, ...excess] };
      };

      // AC-017 Fierce Battle: choose another player to give +1 card.
      let finalPrompts = prompts;
      if (def.id === 'ac-017') {
        const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed);
        if (others.length > 0) {
          finalPrompts = [
            ...prompts,
            {
              id: 'p' + (state.prompts.length + 1),
              seat,
              text: 'Choose a player to give +1 card.',
              options: [...others.map(s => String(s.seat)), 'Decline'],
              payload: { kind: 'giveOneCardToPlayer' },
            },
          ];
        }
      }
      // AC-022 Desperate Forces: choose a weapon type for +10 damage this turn.
      if (def.id === 'ac-022') {
        const candidateWeapons = [...newPlayer.hand, ...newPlayer.playArea]
          .map(id => state.cardDefs[state.cards[id]?.cardId ?? ''])
          .filter((d): d is NonNullable<typeof d> => !!d && d.type === 'weapon' && !!d.weaponType);
        const types = [...new Set(candidateWeapons.map(d => d.weaponType as string))];
        if (types.length > 0) {
          finalPrompts = [
            ...finalPrompts,
            {
              id: 'p' + (finalPrompts.length + state.prompts.length + 1),
              seat,
              text: 'Choose a weapon type for +10 damage this turn.',
              options: [...types, 'Decline'],
              payload: { kind: 'chooseWeaponType' },
            },
          ];
        }
      }
      if (def.id === 'ac-019' && newPlayer.hand.length > 0) {
        finalPrompts = [
          ...finalPrompts,
          {
            id: 'p' + (finalPrompts.length + state.prompts.length + 1),
            seat,
            text: def.text,
            options: newPlayer.hand,
            payload: { kind: 'trashHandCard' },
          },
        ];
      }

      // Apply simple ActionEffects not handled via prompts above.
            let seatsAfterEffects = state.seats.map(s => (s.seat === seat ? newPlayer : s));
            let rngAfterEffects = ac015Rng;
            // Rebecca Chambers (Outbreak) L2: when an effect decreases another
            // character's Infection Level, she gets +1 card. AC-027 (By Any Means
            // Necessarily) is the card effect that lowers a level.
            if ((newPlayer.infectionCards?.length ?? 0) < (player.infectionCards?.length ?? 0)) {
              const withDraws = applyInfectionDecreaseDraws({ ...state, seats: seatsAfterEffects }, seat);
              seatsAfterEffects = [...withDraws.seats];
              rngAfterEffects = withDraws.rngState;
            }
            for (const e of def.actionEffects ?? []) {
              if (e.kind === 'gainActions') {
                newPlayer = { ...newPlayer, actionsLeft: newPlayer.actionsLeft + e.count };
                seatsAfterEffects = seatsAfterEffects.map(s =>
                  s.seat === seat ? { ...s, actionsLeft: s.actionsLeft + e.count } : s,
                );
              }
              if (e.kind === 'gainActionAndExploreMustUseAll') {
                // B4M-AC-011 High-Speed Chase: +1 Action and +1 Explore, then
                // the seat must spend its whole remaining Explore pool.
                newPlayer = {
                  ...newPlayer,
                  actionsLeft: newPlayer.actionsLeft + 1,
                  exploresLeft: newPlayer.exploresLeft + 1,
                  exploresRequiredThisTurn: newPlayer.exploresLeft + 1,
                };
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
              }
              if (e.kind === 'moveOtherPlayerDiscardToInventoryTop') {
                // B4M-AC-012: latch the once-per-turn play immediately, even if
                // the following choice is declined or has no legal target.
                newPlayer = { ...newPlayer, b4mPursueUsedTurn: state.turnNumber };
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
              }
              if (e.kind === 'gainCards') {
                const d = drawWithReshuffle({ deck: newPlayer.inventory, discard: newPlayer.discard, count: e.count, rngState: rngAfterEffects });
                newPlayer = { ...newPlayer, hand: [...newPlayer.hand, ...d.hand], inventory: d.deck, discard: d.discard };
                rngAfterEffects = d.rngState;
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
              }
              if (e.kind === 'gainedCardsGoToHand') {
                // AC-021 Gathering Forces: cards gained this turn go to hand.
                newPlayer = { ...newPlayer, gainedCardsGoToHand: true };
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
              }
              if (e.kind === 'nextItemGoesToHand') {
                // CAC-004 Resupply: the next Item gain this turn goes to Hand.
                newPlayer = { ...newPlayer, nextItemToHand: true };
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
              }
              if (e.kind === 'damageCharacter') {
                const ric = applyRicardoDamage(state, seat, newPlayer.hp, e.amount);
                state = ric.state;
                newPlayer = { ...newPlayer, hp: ric.hp };
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
              }
              if (e.kind === 'unlimitedActionsThisTurn') {
                newPlayer = { ...newPlayer, actionsLeft: 999 };
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? { ...s, actionsLeft: 999 } : s));
              }
              if (e.kind === 'damagePerAdditionalAction') {
                newPlayer = { ...newPlayer, damagePerAdditionalActionThisTurn: (newPlayer.damagePerAdditionalActionThisTurn ?? 0) + e.amount };
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
              }
              if (e.kind === 'moveCardsFromDiscardToTopInventory') {
                const targetSeat = e.owner === 'player' ? seat : Number(e.owner);
                seatsAfterEffects = seatsAfterEffects.map(s => {
                  if (s.seat !== targetSeat) return s;
                  const n = Math.min(e.count, s.discard.length);
                  const moved = s.discard.slice(s.discard.length - n);
                  const newDiscard = s.discard.slice(0, s.discard.length - n);
                  return { ...s, discard: newDiscard, inventory: [...moved, ...s.inventory] };
                });
                if (targetSeat === seat) {
                  const updated = seatsAfterEffects.find(s => s.seat === seat);
                  if (updated) newPlayer = updated as PlayerState;
                }
              }
              if (e.kind === 'attachToCharacter' && canAttachToCharacter(def)) {
                newPlayer = { ...newPlayer, attached: [...newPlayer.attached, instanceId], playArea: newPlayer.playArea.filter(id => id !== instanceId) };
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
              }
              if (e.kind === 'attachToCharacterAndBeginTurnBonus') {
                // CAC-010 Onslaught: attach like the above, and remember the
                // instance so the case can rewrite its zone (the play-area
                // effect loop has no `cards` handle of its own).
                newPlayer = { ...newPlayer, attached: [...newPlayer.attached, instanceId], playArea: newPlayer.playArea.filter(id => id !== instanceId) };
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
                attachedZoneIds.push(instanceId);
              }
              if (e.kind === 'attachAndRestrictWeapons') {
                // CQ-001 Close Quarters Combat: attach to character.
                newPlayer = { ...newPlayer, attached: [...newPlayer.attached, instanceId], playArea: newPlayer.playArea.filter(id => id !== instanceId) };
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
              }
              if (e.kind === 'beginTurnTrashIfHealthAtMost') {
                if (newPlayer.hp <= e.threshold) {
                  newPlayer = { ...newPlayer, attached: newPlayer.attached.filter(id => id !== instanceId), discard: [...newPlayer.discard, instanceId] };
                  seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
                }
              }
              if (e.kind === 'elseDamageAndDraw') {
                // Only applies when the card was NOT trashed above.
                const stillAttached = newPlayer.attached.includes(instanceId);
                // If beginTurnTrashIfHealthAtMost already trashed, instanceId is gone from attached.
                const trashed = !stillAttached && newPlayer.discard.includes(instanceId);
                if (!trashed) {
                  const ric = applyRicardoDamage(state, seat, newPlayer.hp, e.damage);
                  state = ric.state;
                  newPlayer = { ...newPlayer, hp: ric.hp };
                  const d = drawWithReshuffle({ deck: newPlayer.inventory, discard: newPlayer.discard, count: e.cards, rngState: rngAfterEffects });
                  newPlayer = { ...newPlayer, hand: [...newPlayer.hand, ...d.hand], inventory: d.deck, discard: d.discard };
                  rngAfterEffects = d.rngState;
                  seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
                }
              }
              // --- Nightmare actions (AC-032..AC-041) ---
              if (e.kind === 'gainAmmo') {
                newPlayer = { ...newPlayer, turnAmmo: newPlayer.turnAmmo + e.amount };
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
              }
              if (e.kind === 'discardInventory') {
                newPlayer = { ...newPlayer, discard: [...newPlayer.discard, ...newPlayer.inventory], inventory: [] };
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
              }
              if (e.kind === 'gainGoldAndAmmoPerInventoryCard') {
                const n = newPlayer.inventory.length;
                newPlayer = { ...newPlayer, turnGold: newPlayer.turnGold + e.gold * n, turnAmmo: newPlayer.turnAmmo + e.ammo * n };
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
              }
              if (e.kind === 'discardInventoryUntilWeaponToHand') {
                const inv = newPlayer.inventory;
                let count = 0;
                let found: string | undefined;
                while (count < inv.length) {
                  const id = inv[count];
                  if (id === undefined) break;
                  const d = cardDef(state, id);
                  if (d?.type === 'weapon') { found = id; break; }
                  count += 1;
                }
                if (found !== undefined) {
                  const discarded = inv.slice(0, count);
                  newPlayer = {
                    ...newPlayer,
                    inventory: inv.slice(count + 1),
                    discard: [...newPlayer.discard, ...discarded],
                    hand: [...newPlayer.hand, found],
                  };
                } else {
                  newPlayer = { ...newPlayer, discard: [...newPlayer.discard, ...inv], inventory: [] };
                }
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
              }
              if (e.kind === 'drawCardsPerInventoryDivisor') {
                const n = Math.floor(newPlayer.inventory.length / e.divisor);
                if (n > 0) {
                  const d = drawWithReshuffle({ deck: newPlayer.inventory, discard: newPlayer.discard, count: n, rngState: rngAfterEffects });
                  newPlayer = { ...newPlayer, hand: [...newPlayer.hand, ...d.hand], inventory: d.deck, discard: d.discard };
                  rngAfterEffects = d.rngState;
                  seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
                }
              }
              if (e.kind === 'discardInventoryUntilWeaponForDamage') {
                // AC-051 Tear Gas: discard from the top of the Inventory until a
                // Weapon is discarded (inclusive). +amount damage per card
                // discarded if a Weapon was found.
                const inv = newPlayer.inventory;
                let count = 0;
                let found = false;
                while (count < inv.length) {
                  const id = inv[count];
                  if (id === undefined) break;
                  const d = cardDef(state, id);
                  count += 1;
                  if (d?.type === 'weapon') { found = true; break; }
                }
                if (found && count > 0) {
                  const discarded = inv.slice(0, count);
                  newPlayer = {
                    ...newPlayer,
                    inventory: inv.slice(count),
                    discard: [...newPlayer.discard, ...discarded],
                    weaponDamageBonusThisTurn: newPlayer.weaponDamageBonusThisTurn + e.amount * count,
                  };
                  seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
                }
              }
              if (e.kind === 'lookAtMansionTop3AndReorder') {
                // AC-003 The Ecliptic Express: look at top 3 mansion, reorder, must explore
                const top3 = state.mansionDeck.slice(0, 3);
                if (top3.length > 0) {
                  promptKind = 'lookAtMansionTop3AndReorder';
                  promptOptions = top3;
                  cardReveals.push(...top3.map(instanceId => ({ instanceId, pile: 'mansion' as const })));
                }
              }
              if (e.kind === 'rollD6ForDamageEffect') {
                // AC-003 Unknown Odds: roll d6 for damage effect
                promptKind = 'rollD6ForDamageEffect';
                promptOptions = ['Roll'];
              }
              if (e.kind === 'otherPlayersDrawCard') {
                // AC-003 Member of S.T.A.R.S: every other player draws +1 card
                // Apply immediately - other players draw from their inventory
                for (const s of seatsAfterEffects) {
                  if (s.seat !== seat && !s.dead && !s.downed) {
                    const d = drawWithReshuffle({ deck: s.inventory, discard: s.discard, count: 1, rngState: rngAfterEffects });
                    const updated = { ...s, hand: [...s.hand, ...d.hand], inventory: d.deck, discard: d.discard };
                    seatsAfterEffects = seatsAfterEffects.map(x => (x.seat === s.seat ? updated : x));
                    rngAfterEffects = d.rngState;
                  }
                }
              }
              // CAC-015 This Shit Ends Now!: Weapons GAINED this turn go into the
              // Play Area, and the first one gets +10 Damage this turn.
              if (e.kind === 'weaponsGainedGoToPlayArea') {
                newPlayer = { ...newPlayer, weaponsGainedGoToPlayArea: true };
                seatsAfterEffects = seatsAfterEffects.map(s => (s.seat === seat ? newPlayer : s));
              }
              // CAC-014 Global Battle: choose another player to get +1 card.
              if (e.kind === 'choosePlayerDrawCard') {
                const others = seatsAfterEffects.filter(s => s.seat !== seat && !s.dead && !s.downed);
                if (others.length > 0) {
                  promptKind = 'cac014ChoosePlayer';
                  promptOptions = [...others.map(s => String(s.seat)), 'Decline'];
                }
              }
              // CAC-003 Change of Outfit: trash 1 from hand + 1 from discard,
              // then gain a Resource Area card up to their combined cost.
              if (e.kind === 'trashHandAndDiscardForMarketCard') {
                if (played.player.hand.length > 0) {
                  promptKind = 'cac003ChooseHand';
                  promptOptions = [...played.player.hand];
                }
              }
              if (e.kind === 'martialArtsChoice') {
                // AC-000 Martial Arts: choose +10 damage to Knife/Melee OR attach for double damage at turn start
                promptKind = 'martialArtsChoice';
                promptOptions = ['+10 Damage to Knife/Melee', 'Attach for Double Damage'];
              }
              if (e.kind === 'tacticalAdvanceChooseType') {
                // AC-003 Tactical Advance: choose weapon type for +5 damage
                promptKind = 'tacticalAdvanceChooseType';
                promptOptions = ['Pistol', 'Shotgun', 'Magnum', 'Rifle', 'Machine Gun', 'Melee', 'Knife', 'Explosive'];
              }
              if (e.kind === 'mysteriousFindRoll') {
                // AC-003 Mysterious Find: roll d6 for cards/ammo/gold
                promptKind = 'mysteriousFindRoll';
                promptOptions = ['Roll'];
              }
            }

      // Create prompt if promptKind was set in the loop above
      if (promptKind !== undefined && promptOptions !== undefined) {
        finalPrompts = [
          ...finalPrompts,
          {
            id: 'p' + (finalPrompts.length + state.prompts.length + 1),
            seat,
            text: def.text,
            options: promptOptions,
            payload: { kind: promptKind, instanceId },
          },
        ];
      }

      recordCardReveals(cardReveals);
      const attachedZoneCards = attachedZoneIds.length === 0
        ? state.cards
        : (() => {
          const moved = { ...state.cards };
          for (const id of attachedZoneIds) {
            const inst = moved[id];
            if (inst !== undefined) moved[id] = { ...inst, location: { zone: 'attached', index: 0, seat } };
          }
          return moved;
        })();
      return {
              ...state,
              ...nextBase,
              cards: attachedZoneCards,
              seats: seatsAfterEffects.map(s => applyArchrival(s)),
              prompts: finalPrompts,
              rngState: rngAfterEffects,
              // AH-001 Abandon All Hope: armed by PLAYING the action. (This
              // spread used to sit in the playItem case, where an item's
              // `actionEffects` is always undefined — so the card never armed.)
              ...((state.storyModeBossShuffleActive || (def.actionEffects ?? []).some(e => e.kind === 'storyModeBossShuffleToTop10'))
                ? { storyModeBossShuffleActive: true }
                : {}),
            };
          

}

          case 'playItem': {
                 const { seat, instanceId } = action;
                 const player = state.seats[seat] as PlayerState;
                 const def = cardDef(state, instanceId) as CardDef;

                const played = withBonusesAndDraws(
                        { ...player, hand: player.hand.filter(id => id !== instanceId) },
                        def,
                        state.rngState,
                      );
                      // Rule: items/weapons/actions that don't explicitly say "remove"
                                            // return to the bottom of their resource pile (like EX-007).
                                            // Only cards with no home pile are removed; EX-007 returns
                                            // through its effect and has a home pile too.
                                            const homePileId = marketPileIdFor(state, def.id);
                                            // Preserve the existing trash pile; only the played card
                                            // joins it when it has no home pile (otherwise it is
                                            // returned to the market below).
                                            const newRemoved = homePileId === undefined ? [...state.removed, instanceId] : state.removed;

                      let prompts = state.prompts;
                      let hp = played.player.hp;
                      let maxHp = played.player.maxHp;
                      let promptKind: string | undefined;
                      // Alliance Partner Modification: the Partner has its own
                      // Health, and it is a separate target. Only the Red Herb
                      // heals both characters at once — First Aid Spray and the
                      // Green Herb heal exactly ONE character.
                      const partnerHp0 = played.player.partnerInstanceId !== undefined
                        ? (played.player.partnerHp ?? player.partnerHp)
                        : undefined;
                      let partnerHp = partnerHp0;
                      const partnerMaxHp = played.player.partnerMaxHp ?? player.partnerMaxHp ?? played.player.maxHp;
                      const healTarget: 'main' | 'partner' = action.healTarget ?? 'main';
                      const partnerAlive = played.player.partnerInstanceId !== undefined;
                      let weaponDamageBonusThisTurn = played.player.weaponDamageBonusThisTurn ?? 0;
                      /** Heal exactly one character; undefined amount = to full. */
                      const healOne = (amount: number | undefined): void => {
                        const shortSupplys = hasShortSupplys(state);
                        if (healTarget === 'partner' && partnerHp !== undefined) {
                          if (amount === undefined) {
                            // Heal to full - calculate amount first
                            const fullHeal = partnerMaxHp - partnerHp;
                            if (shortSupplys && fullHeal > 0) {
                              const { actualHeal, bonusDamage } = applyShortSupplysHeal(fullHeal);
                              partnerHp = Math.min(partnerHp + actualHeal, partnerMaxHp);
                              weaponDamageBonusThisTurn += bonusDamage;
                            } else {
                              partnerHp = partnerMaxHp;
                            }
                          } else {
                            if (shortSupplys && amount > 0) {
                              const { actualHeal, bonusDamage } = applyShortSupplysHeal(amount);
                              partnerHp = Math.min(partnerHp + actualHeal, partnerMaxHp);
                              weaponDamageBonusThisTurn += bonusDamage;
                            } else {
                              partnerHp = Math.min(partnerHp + amount, partnerMaxHp);
                            }
                          }
                        } else {
                          if (amount === undefined) {
                            // Heal to full - calculate amount first
                            const fullHeal = maxHp - hp;
                            if (shortSupplys && fullHeal > 0) {
                              const { actualHeal, bonusDamage } = applyShortSupplysHeal(fullHeal);
                              hp = Math.min(hp + actualHeal, maxHp);
                              weaponDamageBonusThisTurn += bonusDamage;
                            } else {
                              hp = maxHp;
                            }
                          } else {
                            if (shortSupplys && amount > 0) {
                              const { actualHeal, bonusDamage } = applyShortSupplysHeal(amount);
                              hp = Math.min(hp + actualHeal, maxHp);
                              weaponDamageBonusThisTurn += bonusDamage;
                            } else {
                              hp = Math.min(hp + amount, maxHp);
                            }
                          }
                        }
                      };
                      const healEffects = (def.itemEffects ?? []).filter(
                        e => e.kind === 'healToFull' || e.kind === 'healFixed20OrTrashWithSecondFor60',
                      );
                      // A partner is alive and the player has not named a
                      // target: ask first, then apply the heal on resolution.
                      const needsTargetPrompt = healEffects.length > 0 && partnerAlive && action.healTarget === undefined;
                      if (needsTargetPrompt) {
                        promptKind = healEffects[0]?.kind === 'healToFull' ? 'healTarget' : 'healGreenHerb';
                      }
                      let trashGreenHerbId: string | undefined;
                      let returnToMarket = false;
                for (const e of def.itemEffects ?? []) {
                        if (needsTargetPrompt && (e.kind === 'healToFull' || e.kind === 'healFixed20OrTrashWithSecondFor60')) {
                          continue; // applied when the target is chosen
                        }
                        if (e.kind === 'healToFull') {
                          healOne(undefined);
                        } else if (e.kind === 'plusMaxHp') {
                          maxHp = played.player.maxHp + e.amount;
                        } else if (e.kind === 'healFixed20OrTrashWithSecondFor60') {
                          promptKind = 'healGreenHerb';
                        } else if (e.kind === 'healSelfAndPartnerToFull') {
                          const green = played.player.hand.find(id => isGreenHerb(state, id));
                          if (green) {
                            trashGreenHerbId = green;
                            hp = maxHp;
                            if (partnerHp !== undefined) partnerHp = partnerMaxHp;
                          }
                        } else if (e.kind === 'returnToMarketAndRemoveCounters') {
                          // Unofficial Expansion: EX-007 Blue Herb returns to its
                          // own market pile (reusable) instead of being removed.
                          returnToMarket = true;
                        }
                      }

                // CIT-001 Storage Box: the box itself is already trashed
                // (`newRemoved`). Ask which hand cards move into the shared
                // storage deck; the shuffle / count check / Rocket Launcher
                // happen when the player answers `Done` (completeStorageBox).
                if ((def.itemEffects ?? []).some(e => e.kind === 'storageBox')) {
                  const boxState: GameState = {
                    ...state,
                    ...nextBase,
                    seats: state.seats.map(s => (s.seat === seat ? played.player : s)),
                    removed: [...state.removed, instanceId],
                    rngState: played.rngState,
                  };
                  if (played.player.hand.length === 0) {
                    return completeStorageBox(boxState, seat, state.prompts);
                  }
                  return {
                    ...boxState,
                    prompts: [...state.prompts, {
                      id: `storageBox-${seat}-v${state.version}`,
                      seat,
                      text: 'Storage Box: move any number of cards from your hand into storage.',
                      options: [...played.player.hand, 'Done'],
                      payload: { kind: 'storageBoxMoveCards' },
                    }],
                  };
                }

                // Claire Redfield (Alliance): L1 +amount damage when a Green or
                // Red Herb is trashed from hand; L2 double damage when both are.
                const claireAbilities = seatAbilities(state, seat);
                const claireBonus = herbTrashDamageBonus(claireAbilities);
                const claireDoubleDamage = hasDoubleDamageOnBothHerbs(claireAbilities);
                const trashedHerbKinds = new Set(def.itemEffects?.map(e => e.kind) ?? []);
                const trashedGreen = trashedHerbKinds.has('healFixed20OrTrashWithSecondFor60');
                const trashedRed = trashedHerbKinds.has('healSelfAndPartnerToFull');
                if (promptKind !== undefined) {
                  // Heal 60 is only legal when the player still holds another Green
                  // Herb in hand (the played one is already gone). Both are trashed.
                  // With a partner alive the options name the target too.
                  const hasSecondHerb = played.player.hand.some(id => isGreenHerb(state, id));
                  const amounts: readonly number[] = hasSecondHerb ? [20, 60] : [20];
                  const targets: readonly string[] = partnerAlive ? ['Main', 'Partner'] : ['Main'];
                  const options: string[] = [];
                  if (promptKind === 'healTarget') {
                    options.push('Heal Main', 'Heal Partner');
                  } else {
                    // Without a partner the labels stay the plain
                    // "Heal 20" / "Heal 60" they have always been.
                    for (const t of targets) {
                      for (const a of amounts) options.push(partnerAlive ? `Heal ${t} ${a}` : `Heal ${a}`);
                    }
                  }
                  prompts = [
                    ...prompts,
                    {
                      id: 'p' + (state.prompts.length + 1),
                      seat,
                      text: def.text,
                      options,
                      payload: { kind: promptKind },
                    },
                  ];
                }

                // Antique Coin (IT-000): trashing it gains one weapon from the
                // Resource Area costing no more than the coin's own cost. The
                // coin itself is already in `removed` at this point; the choice
                // of weapon follows. With no eligible weapon the coin is simply
                // trashed and no prompt is raised.
                const coinEffect = (def.itemEffects ?? []).find(e => e.kind === 'gainWeaponFromMarket');
                if (coinEffect !== undefined && coinEffect.kind === 'gainWeaponFromMarket') {
                  const weaponIds = marketWeaponIds(state, coinEffect.costLimit);
                  if (weaponIds.length > 0) {
                    prompts = [
                      ...prompts,
                      {
                        id: `antiqueCoin-${seat}-v${state.version}`,
                        seat,
                        text: def.text,
                        options: weaponIds,
                        payload: { kind: 'antiqueCoinChooseWeapon' },
                      },
                    ];
                  }
                }

                // CIT-003 Enhanced Ammo: choose ONE weapon the player has
                // (hand, Play Area, or attached to a Partner) that deals
                // double Damage this turn. The choice prompt applies the
                // printed Damage again as a per-weapon bonus (the same
                // modelling as Jim Chapman L1's coin flip); the card itself
                // follows the usual item disposal. With no eligible weapon
                // the item is simply trashed (returned to its pile) and no
                // prompt is raised.
                const enhancedAmmoEffect = (def.itemEffects ?? []).find(e => e.kind === 'doubleWeaponDamageThisTurn');
                if (enhancedAmmoEffect !== undefined) {
                  const weaponIds = [...played.player.hand, ...played.player.playArea, ...(played.player.partnerAttached ?? [])]
                    .filter(id => cardDef(state, id)?.type === 'weapon');
                  if (weaponIds.length > 0) {
                    prompts = [
                      ...prompts,
                      {
                        id: `enhancedAmmo-${seat}-v${state.version}`,
                        seat,
                        text: def.text,
                        options: weaponIds,
                        payload: { kind: 'enhancedAmmoChooseWeapon' },
                      },
                    ];
                  }
                }

      const newPlayer: PlayerState = {
        ...played.player,
        hp,
        maxHp,
        ...(partnerHp !== undefined ? { partnerHp } : {}),
        // CS-020 Pharmacist: an Item actually healed this turn.
        ...((hp > played.player.hp
          || (partnerHp !== undefined && partnerHp0 !== undefined && partnerHp > partnerHp0))
          ? { b4mItemHealedTurn: state.turnNumber }
          : {}),
        weaponDamageBonusThisTurn:
          weaponDamageBonusThisTurn + ((trashedGreen || trashedRed) ? claireBonus : 0),
        ...(trashedRed && trashGreenHerbId !== undefined && claireDoubleDamage
          ? { damageMultiplierThisTurn: (played.player.damageMultiplierThisTurn ?? 1) * 2 }
          : {}),
      };
      // Red Herb: trash green herb + heal partner to full.
      let finalRemoved = newRemoved;
      let finalSeats = state.seats.map(s => (s.seat === seat ? newPlayer : s));
      if (trashGreenHerbId) {
        finalRemoved = [...finalRemoved, trashGreenHerbId];
        finalSeats = finalSeats.map(s => {
          if (s.seat === seat) {
            return { ...s, hand: s.hand.filter(id => id !== trashGreenHerbId), hp };
          }
          return s;
        });
        // heal partner: partner is part of same player's partnerInstanceId; if partner exists, heal them via partner HP? Partner HP stored on player? 
      }
      // Return the played card — and any herb trashed as part of its effect —
            // to the bottom of their home market pile when they have one; cards
            // without a home pile stay removed. EX-007 returns through its own
            // effect but lands here too. Then Poison counters return to the supply.
            let finalMarketPiles = state.marketPiles;
            let finalCards = state.cards;
            const returnPileIds = new Map<string, string | undefined>();
            returnPileIds.set(instanceId, homePileId);
            if (trashGreenHerbId !== undefined) {
              const herbDef = cardDef(state, trashGreenHerbId);
              returnPileIds.set(trashGreenHerbId, herbDef === undefined ? undefined : marketPileIdFor(state, herbDef.id));
            }
            for (const id of new Set([instanceId, trashGreenHerbId].filter((x): x is string => x !== undefined))) {
              const pileId = returnPileIds.get(id);
              if (pileId === undefined) continue;
              const pile = finalMarketPiles[pileId];
              if (pile === undefined) continue;
              finalRemoved = finalRemoved.filter(x => x !== id);
              finalMarketPiles = { ...finalMarketPiles, [pileId]: { ...pile, cards: [...pile.cards, id] } };
              const inst = state.cards[id];
              if (inst !== undefined) {
                finalCards = {
                  ...finalCards,
                  [id]: { instanceId: id, cardId: inst.cardId, location: { zone: 'marketPile', index: pile.cards.length, pileId } },
                };
              }
            }
      const cleared = returnCountersToSupply(
        { ...state, cards: finalCards, marketPiles: finalMarketPiles, removed: finalRemoved },
        seat,
      );
      // CS-010 Field Medic: an Item heal also heals another Character by 10.
      const healedMain = hp > played.player.hp;
      const healedPartner = partnerHp !== undefined && partnerHp0 !== undefined && partnerHp > partnerHp0;
      const healedCharacter: 'main' | 'partner' | undefined = healedMain
        ? 'main'
        : healedPartner
          ? 'partner'
          : undefined;
      const mergedSeats = cleared.seats.map(s => (s.seat === seat
        ? { ...(finalSeats[seat] as PlayerState), counters: s.counters }
        : s));
      const merged = {
        ...cleared,
        ...nextBase,
        seats: mergedSeats,
        removed: cleared.removed,
        marketPiles: cleared.marketPiles,
        cards: cleared.cards,
        prompts,
        rngState: played.rngState,
      };
      // CS-010 Field Medic: an Item heal also lets the healer Heal another
      // Character by 10 — a CHOICE, resolved by its own prompt.
      const fieldMedic = b4mFieldMedicPrompt(state, mergedSeats, seat, healedCharacter);
      return fieldMedic === undefined
        ? merged
        : { ...merged, prompts: [...merged.prompts, fieldMedic] };
          }

          case 'playAmmo': {
            const { seat, instanceId } = action;
            const player = state.seats[seat] as PlayerState;
            const def = cardDef(state, instanceId) as CardDef;

            const played = withBonusesAndDraws(
              {
                ...player,
                hand: player.hand.filter(id => id !== instanceId),
                playArea: [...player.playArea, instanceId],
              },
              def,
              state.rngState,
            );

            // Claire: ammunition cards give extra Ammo (L1) / Gold (L2).
            const extra = ammunitionCardBonus(seatAbilities(state, seat), def);
            // Low on Ammo: ammunition cards grant N less Ammo
            const ammoReduction = mansionAmmoBonusReduction(state);
            const adjustedAmmoBonus = Math.max((played.player.turnAmmo - player.turnAmmo) - ammoReduction, 0);
            const playerAfterBonus: PlayerState = {
              ...played.player,
              turnAmmo: player.turnAmmo + adjustedAmmoBonus + extra.ammo,
              turnGold: played.player.turnGold + extra.gold,
            };

            return {
              ...state,
              ...nextBase,
              seats: state.seats.map(s => (s.seat === seat ? playerAfterBonus : s)),
              rngState: played.rngState,
            };

        }

          case 'playWeapon': {
            // B4M-WE-025 Remote Bomb: "When you put this Weapon into your Play
            // Area, you can choose not to use it this turn. In that case, do
            // not Discard it at the end of your turn & you must use it next
            // turn." The card enters the Play Area unused; `heldWeaponTurns`
            // records this turn so end-of-turn retention and the next turn's
            // mandatory Explore can find it.
            // CW-037 Proximity Bomb uses the same placement action, but it is
            // a trap, not a held weapon: no ledger entry (so no must-use-next
            // -turn obligation), and its end-of-turn retention comes from the
            // proximity effect itself ("At end of turn this card stays in
            // play") until a trigger trashes it.
            const { seat, instanceId } = action;
            const isHeldBomb = (cardDef(state, instanceId)?.weaponEffects ?? [])
              .some(e => e.kind === 'holdInsteadOfUseThisTurn');
            return {
              ...state,
              ...nextBase,
              seats: state.seats.map(s => (s.seat === seat
                ? {
                    ...s,
                    hand: s.hand.filter(id => id !== instanceId),
                    playArea: [...s.playArea, instanceId],
                    ...(isHeldBomb
                      ? { heldWeaponTurns: { ...(s.heldWeaponTurns ?? {}), [instanceId]: state.turnNumber } }
                      : {}),
                  }
                : s)),
            };
          }

    case 'explore': {
          // A deferred explore (AC-042 / AC-018 / Las Plagas reactive window)
          // whose prompts were never answered must not be silently overwritten
          // by the next explore: resolve it with its base outcome first, so the
          // revealed Infected is placed and the exploring Character takes its
          // Damage. Without this the revealed card is orphaned (the soak's
          // conservation check catches it).
          if (state.pendingExplore !== undefined) {
            const pending = state.pendingExplore;
            const resolved = applyPendingExploreOutcome(state, pending, pending.outcome === 'defeated');
            const ecl = pending.outcome === 'defeated' ? eclipticTrashPromptFor(resolved, pending.seat) : undefined;
            state = {
              ...resolved,
              reactiveTrashWindow: undefined,
              prompts: [...state.prompts.filter(p => p.payload?.kind !== 'uroborosInjection'
                && p.payload?.kind !== 'fightOrFlight' && p.payload?.kind !== 'jillFlashGrenade'), ...(ecl !== undefined ? [ecl] : [])],
            };
          }
          const { seat, weapons, exploreCount, ammoByWeapon } = action;
          // Back For More Co-Op allocation: the Player's chosen Defeat set for
          // this parked Explore (captured before any seat rebuilds drop it).
          const b4mAllocationChoiceForSeat = (state.seats[seat] as PlayerState | undefined)?.b4mAllocationChoice;
          // MA-092 Enhanced C-Virus: the Character chosen for the attach (falls
          // back to the exploring seat for bots/previews).
          const b4mCvirusTargetSeat = (state.seats[seat] as PlayerState | undefined)?.b4mCvirusTargetSeat ?? seat;
          // LOC-002: the armed bonus applies to the FIRST explore only. Every
          // return of this case is wrapped below so the flag is always cleared.
          const arklayWasArmed = (state.seats[seat] as PlayerState | undefined)?.arklayArmed === true;
          // Clock mode: Locations that enter play during this Explore; their
          // On Reveal effects are applied to the FINAL state below.
          const clockRevealed: string[] = [];
          // Throwaway preview runs exist to detect one specific reveal; they
          // must never park the Explore on an interactive pre-battle window.
          const b4mPreviewRun = state.b4mZeroWeaponPreviewMode === true
            || state.b4mCvirusPreviewMode === true
            || state.b4mAllocationPreviewMode === true
            || state.b4mCarlaPreviewMode === true;
          // MA-037CM Napad (CM): "lower the Damage of 1 Weapon the Exploring Character
          // is using to 0 during this turn." A human with 2+ used Weapons gets a
          // real choice: a throwaway preview run detects the Reveal, and the
          // real Explore re-runs from the untouched state with
          // `b4mZeroWeaponChoice` set. Bots/previews keep the highest-Damage
          // default.
          if (
            (state.b4mRound !== undefined || state.b4mMercenary !== undefined)
            && state.b4mZeroWeaponPreviewMode !== true
            && state.b4mCvirusPreviewMode !== true
            && state.b4mZeroWeaponAsk === undefined
            && state.seats[seat]?.b4mZeroWeaponChoice === undefined
            && state.seats[seat]?.controller !== 'bot'
            && weapons.length > 1
          ) {
            const previewState = applyActionInternal({ ...state, b4mZeroWeaponPreviewMode: true }, action);
            const preview = previewState.b4mZeroWeaponPreview;
            if (preview !== undefined) {
              return {
                ...state,
                ...nextBase,
                log: stripParkedExploreWeapons(nextBase.log, state.log.length),
                b4mZeroWeaponAsk: { exploreSeat: seat, action, weapons: preview.weapons },
                prompts: [...state.prompts, {
                  id: `b4m-zeroweapon-${seat}-v${state.version}`,
                  seat,
                  text: 'Napad: choose 1 Weapon the Exploring Character is using to lower to 0 Damage this turn.',
                  options: [...preview.weapons],
                  payload: { kind: 'b4mZeroWeapon' },
                }],
              };
            }
          }
          // MA-092 Enhanced C-Virus: "1 Player must attach it to their
          // Character." A human explorer picks which seated Character takes it
          // (including a Permanently Defeated one, who is turned face up).
          // Bots and previews keep the exploring seat.
          if (
            (state.b4mRound !== undefined || state.b4mMercenary !== undefined)
            && state.b4mCvirusPreviewMode !== true
            && state.b4mZeroWeaponPreviewMode !== true
            && state.b4mCvirusAsk === undefined
            && state.seats[seat]?.b4mCvirusTargetSeat === undefined
            && state.seats[seat]?.controller !== 'bot'
            && state.seats.length > 1
          ) {
            const previewState = applyActionInternal({ ...state, b4mCvirusPreviewMode: true }, action);
            const preview = previewState.b4mCvirusPreview;
            if (preview !== undefined) {
              return {
                ...state,
                ...nextBase,
                log: stripParkedExploreWeapons(nextBase.log, state.log.length),
                b4mCvirusAsk: { exploreSeat: seat, action, seats: preview.seats },
                prompts: [...state.prompts, {
                  id: `b4m-cvirus-${seat}-v${state.version}`,
                  seat,
                  text: 'Enhanced C-Virus: choose the Character it attaches to (it is turned face up and healed to full).',
                  options: preview.seats.map(s => String(s)),
                  payload: { kind: 'b4mCvirusTarget' },
                }],
              };
            }
          }
          // MA-092 Enhanced C-Virus: the Character carrying the Event may Trash
          // cards from Hand or Play Area for +10 Damage each when it Explores.
          // The Explore is parked before anything is spent; the answer handler
          // re-offers while cards remain and then re-dispatches the Explore with
          // the accumulated bonus. Carrier-only: another seat exploring does not
          // open the window.
          if (
            (state.b4mRound !== undefined || state.b4mMercenary !== undefined)
            && !b4mPreviewRun
            && state.b4mCvirusTrashAsk === undefined
            && state.seats[seat]?.b4mCvirusTrashPending !== true
            && state.seats[seat]?.attached.some(id => state.cards[id]?.cardId === 'b4m-ma-092')
          ) {
            const cvirusTrash = b4mCvirusTrashPrompt(state, seat);
            if (cvirusTrash !== undefined) {
              nextBase.log = nextBase.log.map(entry => entry.seq === state.log.length + 1 && entry.action.type === 'explore'
                ? { ...entry, action: { ...entry.action, weapons: [] as readonly string[] } }
                : entry);
              return {
                ...state,
                ...nextBase,
                b4mCvirusTrashAsk: { exploreSeat: seat, action },
                seats: state.seats.map(x => (x.seat === seat ? { ...x, b4mCvirusTrashPending: true } : x)),
                prompts: [...state.prompts, cvirusTrash],
              };
            }
          }
          // Back For More Co-Op multiple-Infected allocation (B4M p.26): when
          // the pooled Damage is short and the battle can be decided in more
          // than one way, ask the exploring Player which revealed Infected to
          // Defeat. The preview is a throwaway run of this same Explore that
          // stops right after the Reveal effects have computed the targets;
          // the real Explore then re-runs from this untouched state with
          // `b4mAllocationChoice` set. Bots keep the deterministic greedy
          // default, so they are never prompted.
          if (
            state.b4mRound !== undefined
            && state.b4mAllocationPreviewMode !== true
            && state.b4mAllocationAsk === undefined
            && state.seats[seat]?.b4mAllocationPending !== true
            && state.seats[seat]?.controller !== 'bot'
          ) {
            const previewState = applyActionInternal({ ...state, b4mAllocationPreviewMode: true }, action);
            const preview = previewState.b4mAllocationPreview;
            if (preview !== undefined && preview.needed) {
              const describe = (indices: readonly number[]): string => {
                if (indices.length === 0) return 'Defeat none';
                return indices.map(i => {
                  const t = preview.targets[i];
                  const name = t === undefined
                    ? `Infected ${i + 1}`
                    : (state.cardDefs[t.cardId]?.name ?? t.cardId);
                  return `#${i + 1} ${name} (${t?.hp ?? 0} HP, ${t?.attack ?? 0} Dmg)`;
                }).join(' + ');
              };
              const choices = preview.options.map(indices => ({ label: describe(indices), indices }));
              return {
                ...state,
                ...nextBase,
                b4mAllocationAsk: { exploreSeat: seat, action, choices },
                prompts: [...state.prompts, {
                  id: `b4m-allocation-${seat}-v${state.version}`,
                  seat,
                  text: `The pooled ${preview.damage} Damage cannot Defeat every revealed Infected. Choose which to Defeat; the survivors deal their Damage.`,
                  options: choices.map(c => c.label),
                  payload: { kind: 'b4mAllocation' },
                }],
              };
            }
          }
          const exploreResult: GameState = (() => {
          let player = state.seats[seat] as PlayerState;
          // Re-read the exploring seat after an effect that may have changed
          // its Health or its state. A Location Revealed mid-Explore (drawn
          // while resolving this action) can deal lethal damage to every
          // Character, Downing the explorer: `flipDown` merges its hand and
          // discard into its Inventory. Keep the pre-Explore zones in that
          // case so the rebuild below cannot merge the same cards twice.
          const exploreStartDown = player.downed || player.dead;
          const refreshPlayer = (): PlayerState => {
            const live = state.seats[seat] as PlayerState;
            const liveDown = live.downed || live.dead;
            return liveDown && !exploreStartDown
              ? { ...live, hand: player.hand, discard: player.discard, inventory: player.inventory }
              : live;
          };

          // Fan Location (Bedroom): this turn's Mansion reveals are blocked.
          // The Explore is REFUSED rather than consumed — the seat keeps it.
          if (mansionRevealBlocked(state, seat)) {
            throw new Error('applyAction: explore: the Bedroom blocks Mansion reveals this turn');
          }

          // B4M-WE-015 Anti-Materiel Rifle: "During this turn, when your
          // Character Explores, you can Reveal the top or bottom card of the
          // Mansion instead." Ask before the reveal and store the choice on the
          // seat so the re-dispatched Explore (and the Assist / Flash Grenades
          // peeks) draw from the chosen end. Nothing has been spent yet, so the
          // parked log entry must not count these Weapons as used.
          if (state.b4mRevealDirectionAsk === undefined
            && player.b4mRevealFromBottomChoice === undefined
            && weapons.some(id => cardDef(state, id)?.weaponEffects?.some(
              e => e.kind === 'revealFromMansionTopOrBottom') === true)
            && !weapons.some(id => cardDef(state, id)?.weaponEffects?.some(
              e => e.kind === 'revealFromMansionBottom') === true)
            && deckCount({ deck: state.mansionDeck }) >= 2) {
            nextBase.log = nextBase.log.map(entry => entry.seq === state.log.length + 1 && entry.action.type === 'explore'
              ? { ...entry, action: { ...entry.action, weapons: [] as readonly string[] } }
              : entry);
            return {
              ...state,
              ...nextBase,
              b4mRevealDirectionAsk: { exploreSeat: seat, action },
              prompts: [...state.prompts, {
                id: `b4m-reveal-dir-${seat}-v${state.version}`,
                seat,
                text: 'Anti-Materiel Rifle: reveal the top or the bottom card of the Mansion?',
                options: ['Top', 'Bottom'],
                payload: { kind: 'b4mRevealDirection' },
              }],
            };
          }

          // CH-017 L2 / b4m-ch-011 L1: once per round, when a qualifying
          // Infected is Revealed, may discard for +10 Damage this turn.
          //   Helena: Infected with 50+ Health, any hand card.
          //   Piers:  any Infected, a Weapon from hand.
          if (player.helenaRevealBonus === undefined) {
            const revealAbility = revealDiscardForDamageAbility(state, seat);
            // Peek past any Locations on top (Clock mode): they enter play
            // without consuming the Explore, so the bonus checks the first
            // real Mansion card.
            let peekDeck = state.mansionDeck;
            while (peekDeck.length > 0 && cardDef(state, peekDeck[0])?.type === 'location') peekDeck = peekDeck.slice(1);
            const topId = peekDeck[0];
            const topDef = topId !== undefined ? state.cardDefs[state.cards[topId]?.cardId ?? ''] : undefined;
            const topHp = topDef?.hp ?? 0;
            if (revealAbility?.kind === 'revealHighHpDiscardForDamage'
              && topDef?.type === 'infected' && topHp >= revealAbility.threshold && player.hand.length > 0) {
              return {
                ...state,
                // -1 = "asked, awaiting an answer": blocks a re-offer on a
                // re-dispatch without arming the +10.
                seats: state.seats.map(x => (x.seat === seat ? { ...x, helenaRevealBonus: -1 } : x)),
                prompts: [...state.prompts, {
                  id: `helena-reveal-${seat}-v${state.version}`,
                  seat,
                  text: 'Helena Harper: discard a card to give the Exploring Character +10 Damage this turn?',
                  options: [...player.hand, 'Decline'],
                  payload: { kind: 'helenaRevealChoice' },
                }],
              };
            }
            if (revealAbility?.kind === 'revealDiscardWeaponForDamage' && topDef?.type === 'infected') {
              const weaponsInHand = player.hand.filter(id => cardDef(state, id)?.type === 'weapon');
              if (weaponsInHand.length > 0) {
                return {
                  ...state,
                  seats: state.seats.map(x => (x.seat === seat ? { ...x, helenaRevealBonus: -1 } : x)),
                  prompts: [...state.prompts, {
                    id: `piers-reveal-${seat}-v${state.version}`,
                    seat,
                    text: `Piers Nivans: discard a Weapon to give the Exploring Character +${revealAbility.amount} Damage this turn?`,
                    options: [...weaponsInHand, 'Decline'],
                    payload: { kind: 'piersRevealDiscardWeapon', amount: String(revealAbility.amount) },
                  }],
                };
              }
            }
          }

          // Survival Horror: before exploring, roll a d6 and apply the result.
          // The die roll is handled via a prompt so the player sees the result.
          // Check both for an active prompt AND the flag to prevent re-rolling
          // when the explore action is re-dispatched after prompt resolution.
          if (hasSurvivalHorror(state) && !state.survivalHorrorRolledThisTurn && !state.prompts.some(p => p.payload?.kind === 'survivalHorrorRoll')) {
            const roll = nextInt(makeRng(state.rngState), 6).value + 1;
            const newRng = nextInt(makeRng(state.rngState), 6).rng.s;
            return {
              ...state,
              rngState: newRng,
              prompts: [...state.prompts, {
                id: `survival-horror-${seat}-${state.version}`,
                seat,
                text: `Survival Horror: rolled a ${roll}. Apply the effect.`,
                options: ['Continue'],
                payload: { kind: 'survivalHorrorRoll', roll: String(roll), seat: String(seat) },
              }],
            };
          }

          // Fan Locations: a location on top of the location deck is REVEALED by
          // this Explore (it consumes the Explore; its On Reveal effect fires
          // now, then the player explores again to reach the Mansion).
          const pendingLocationId = topLocationId(state);
          if (pendingLocationId !== undefined) {
            const revealed = revealLocation(state, pendingLocationId, seat);
            const locDef = revealed.cardDefs[revealed.cards[pendingLocationId]?.cardId ?? ''];
            return {
              ...revealed,
              ...nextBase,
              rngState: revealed.rngState,
              seats: revealed.seats.map(s => (s.seat === seat
                ? { ...s, exploresLeft: Math.max(s.exploresLeft - exploreCount, 0) }
                : s)),
              prompts: [...revealed.prompts, {
                id: `loc-reveal-${pendingLocationId}-v${nextBase.version}`,
                seat,
                text: `${locDef?.name ?? 'Location'} revealed.${locDef?.locationKind === 'global' ? ' It is GLOBAL: active for everyone.' : ''}`,
                options: ['OK'],
                payload: { kind: 'locRevealAck', instanceId: pendingLocationId },
              }],
            };
          }

          // LO-019 Tall Oaks - Crypt (B4M): before the reveal, the exploring
          // Player guesses the total Decorations of the card(s) about to be
          // Revealed. The Explore is parked (nothing spent) and re-dispatched
          // with the guess recorded; the post-action check grants a Key Item
          // when an Event is Revealed with every guess since the last Event
          // correct.
          if (state.b4mGuessAsk === undefined
            && state.b4mActiveLocation?.cardId === 'b4m-lo-019'
            && player.b4mGuessPending !== true
            && deckCount({ deck: state.mansionDeck }) > 0) {
            nextBase.log = nextBase.log.map(entry => entry.seq === state.log.length + 1 && entry.action.type === 'explore'
              ? { ...entry, action: { ...entry.action, weapons: [] as readonly string[] } }
              : entry);
            return {
              ...state,
              ...nextBase,
              seats: state.seats.map(x => (x.seat === seat ? { ...x, b4mGuessPending: true } : x)),
              b4mGuessAsk: { exploreSeat: seat, action },
              prompts: [...state.prompts, {
                id: `b4m-guess-${seat}-v${state.version}`,
                seat,
                text: 'Tall Oaks - Crypt: guess the total number of Decorations on the card(s) about to be Revealed.',
                options: Array.from({ length: 13 }, (_, i) => String(i)),
                payload: { kind: 'b4mGuess', seat: String(seat) },
              }],
            };
          }

          // LO-004 Crash Site (B4M): once per turn, when a Character Explores,
          // one other Player may discard a hand card and remove an Explosive
          // in the Resource Area from the game. In that case the Exploring
          // Character takes 10 Damage and deals +10 Damage this turn. Offered
          // before the reveal so the +10 applies to this Explore. The window
          // is parked exactly like the Assist window: nothing has been spent.
          if (state.b4mExplosiveAsk === undefined
            && state.b4mExplosiveUsedTurn !== state.turnNumber
            && player.b4mExplosivePending !== true
            && player.b4mAssistPending !== true
            && player.b4mAllocationPending !== true
            && state.b4mActiveLocation?.cardId === 'b4m-lo-004'
            && b4mExplosiveInResourceArea(state) !== undefined) {
            const eligibleSeats = b4mEligibleExplosiveSeats(state, seat);
            if (eligibleSeats.length > 0) {
              return b4mExplosivePromptFor({
                ...state,
                ...nextBase,
                seats: state.seats.map(x => (x.seat === seat ? { ...x, b4mExplosivePending: true } : x)),
                b4mExplosiveAsk: { exploreSeat: seat, action, queue: eligibleSeats },
              });
            }
          }

          // Back For More ASSIST (B4M p.27): when the first Infected of an
          // Explore is Revealed, any OTHER seat may use a card with a
          // `when: 'infectedRevealed'` Assist. The Explore is parked before it
          // spends anything; every eligible seat is offered in seat order, then
          // the parked Explore is re-dispatched with any +Damage applied.
          // `b4mAssistPending` keeps the window from re-opening on that
          // re-dispatch. Skip when the top card is not an Infected.
          if (state.b4mAssistAsk === undefined && player.b4mAssistPending !== true && player.b4mAllocationPending !== true) {
            const assistFromBottom = player.b4mRevealFromBottomChoice === true
              || weapons.some(id => cardDef(state, id)?.weaponEffects?.some(
                e => e.kind === 'revealFromMansionBottom') === true);
            let assistPeek: readonly string[] = state.mansionDeck;
            while (assistPeek.length > 0) {
              const edge = assistFromBottom ? assistPeek[assistPeek.length - 1] : assistPeek[0];
              const kind = edge !== undefined ? cardDef(state, edge)?.type : undefined;
              if (kind !== 'location' && kind !== 'b4mLocation') break;
              assistPeek = assistFromBottom ? assistPeek.slice(0, -1) : assistPeek.slice(1);
            }
            const assistTopId = assistFromBottom ? assistPeek[assistPeek.length - 1] : assistPeek[0];
            const assistTopDef = assistTopId !== undefined ? cardDef(state, assistTopId) : undefined;
            const eligibleSeats = b4mEligibleAssistSeats(state, seat);
            if (assistTopId !== undefined && assistTopDef?.type === 'infected' && eligibleSeats.length > 0) {
              // Show the Infected first, then the Assist window (the client
              // steps through `revealedInstanceIds`). The parked log entry must
              // not count this Explore's weapons as used: the Explore has
              // spent nothing yet, and the re-dispatch would be rejected.
              recordExploreReveals([assistTopId]);
              nextBase.log = nextBase.log.map(entry => entry.seq === state.log.length + 1 && entry.action.type === 'explore'
                ? { ...entry, action: { ...entry.action, weapons: [] as readonly string[] } }
                : entry);
              return b4mAssistPromptFor({
                ...state,
                ...nextBase,
                seats: state.seats.map(x => (x.seat === seat ? { ...x, b4mAssistPending: true } : x)),
                b4mAssistAsk: {
                  exploreSeat: seat,
                  action,
                  infectedInstanceId: assistTopId,
                  queue: eligibleSeats,
                  bonusDamage: 0,
                },
              });
            }
          }

          // B4M-WE-021 Flash Grenades: when a single-card Explore reveals an
          // Infected with 40 or less Health, the exploring Player may put it on
          // the bottom of the Mansion instead of battling it. The Explore is
          // parked before anything is spent (the card is peeked with the same
          // Location-skipping logic the Assist window uses); the re-dispatch
          // bottoms it and ends the Explore without a battle.
          if (exploreCount === 1
            && b4mCountdownRevealable(state).length === 0
            && state.b4mFlashGrenadeAsk === undefined
            && player.b4mFlashGrenadeBottom === undefined
            && player.b4mFlashGrenadeSkip !== true) {
            const flashThreshold = weapons.reduce<number | undefined>((threshold, id) => {
              const eff = cardDef(state, id)?.weaponEffects?.find(
                e => e.kind === 'optionalBottomRevealedLowHpInfected');
              if (eff === undefined || eff.kind !== 'optionalBottomRevealedLowHpInfected') return threshold;
              return threshold === undefined ? eff.hpThreshold : Math.max(threshold, eff.hpThreshold);
            }, undefined);
            if (flashThreshold !== undefined) {
              const flashFromBottom = player.b4mRevealFromBottomChoice === true
                || weapons.some(id => cardDef(state, id)?.weaponEffects?.some(
                  e => e.kind === 'revealFromMansionBottom') === true);
              let flashPeek: readonly string[] = state.mansionDeck;
              while (flashPeek.length > 0) {
                const edge = flashFromBottom ? flashPeek[flashPeek.length - 1] : flashPeek[0];
                const kind = edge !== undefined ? cardDef(state, edge)?.type : undefined;
                if (kind !== 'location' && kind !== 'b4mLocation') break;
                flashPeek = flashFromBottom ? flashPeek.slice(0, -1) : flashPeek.slice(1);
              }
              const flashTopId = flashFromBottom ? flashPeek[flashPeek.length - 1] : flashPeek[0];
              const flashTopDef = flashTopId !== undefined ? cardDef(state, flashTopId) : undefined;
              if (flashTopId !== undefined && flashTopDef?.type === 'infected'
                && (flashTopDef.hp ?? 0) <= flashThreshold) {
                recordExploreReveals([flashTopId]);
                nextBase.log = nextBase.log.map(entry => entry.seq === state.log.length + 1 && entry.action.type === 'explore'
                  ? { ...entry, action: { ...entry.action, weapons: [] as readonly string[] } }
                  : entry);
                return {
                  ...state,
                  ...nextBase,
                  b4mFlashGrenadeAsk: { exploreSeat: seat, action, infectedInstanceId: flashTopId },
                  prompts: [...state.prompts, {
                    id: `b4m-flash-${seat}-v${state.version}`,
                    seat,
                    text: 'Flash Grenades: put this Infected on the bottom of the Mansion instead of battling it?',
                    options: [flashTopId, 'Decline'],
                    payload: { kind: 'b4mFlashGrenade', instanceId: flashTopId },
                  }],
                };
              }
            }
          }

          // Alliance Partner Modification: the leader is chosen before the
          // reveal (action.leader); the persisted partnerLeading flag is the
          // fallback for older clients that set it via chooseExploreLeader.
          const exploreLeader: 'main' | 'partner' =
            action.leader ?? (player.partnerLeading === true ? 'partner' : 'main');

          // Ammo comes from the cumulative ammo resource, not from cards in hand.
          // Passive abilities can reduce the cost (Leon L1 pistols, Sheva L2 rifles).
          // The leading character is the one fighting, so its abilities apply —
          // a partner-led explore uses the Partner's (level derived from the
          // Main character's Decorations), not the Main character's.
          const abilities = leaderAbilities(state, seat, exploreLeader);
          // b4m-ch-001 Jake L1: "Before you Explore, 1 other Player can Discard
          // a card in their hand with a Gold Bonus Icon. In that case, Jake does
          // +10 Damage this turn." The window repeats on EVERY Jake Explore and
          // is optional; the chosen Player answers with their own prompt (hidden
          // hands stay hidden) and a re-dispatch then runs the battle with the
          // accumulated bonus.
          if (
            state.b4mJakeGoldAsk === undefined
            && !b4mPreviewRun
            && player.b4mJakeGoldPending !== true
            && abilities.some(a => a.kind === 'jakeGoldDiscardForDamage')
          ) {
            const goldIcon = (id: string): boolean => (cardDef(state, id)?.bonuses?.gold ?? 0) > 0;
            const seatsWithGold = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed
              && s.hand.some(goldIcon));
            if (seatsWithGold.length > 0) {
              const jakeAbility = abilities.find(a => a.kind === 'jakeGoldDiscardForDamage');
              nextBase.log = nextBase.log.map(entry => entry.seq === state.log.length + 1 && entry.action.type === 'explore'
                ? { ...entry, action: { ...entry.action, weapons: [] as readonly string[] } }
                : entry);
              return {
                ...state,
                ...nextBase,
                b4mJakeGoldAsk: { exploreSeat: seat, action },
                seats: state.seats.map(x => (x.seat === seat ? { ...x, b4mJakeGoldPending: true } : x)),
                prompts: [...state.prompts, {
                  id: `jake-gold-choose-${seat}-v${state.version}`,
                  seat,
                  text: 'Jake: choose a Player who may discard a Gold-icon card for +10 Damage this turn.',
                  options: [...seatsWithGold.map(s => String(s.seat)), 'Decline'],
                  payload: { kind: 'b4mJakeGoldChoosePlayer', amount: String(jakeAbility?.kind === 'jakeGoldDiscardForDamage' ? jakeAbility.amount : 10) },
                }],
              };
            }
          }
          // b4m-ch-019 Ada L2: "During your turn, if Ada is at full Health, you
          // can give Bow Weapons +10 Damage and 'When you Explore, look at the
          // top card of the Mansion, then put it back or 1 card from the top'."
          // The peek fires before the Reveal, only when Ada is the leader, is at
          // full Health and is using a Bow.
          if (
            state.b4mAdaPeekAsk === undefined
            && !b4mPreviewRun
            && player.b4mAdaPeekPending !== true
            && exploreLeader === 'main'
            && player.hp >= player.maxHp
            && abilities.some(a => a.kind === 'fullHpBowBuffAndMansionPeek')
            && weapons.some(id => cardDef(state, id)?.weaponType === 'bow')
            && state.mansionDeck.length > 0
          ) {
            const topId = state.mansionDeck[0];
            const topDef = topId === undefined ? undefined : cardDef(state, topId);
            recordCardReveals(topId === undefined ? [] : [{ instanceId: topId, pile: 'mansion' }]);
            nextBase.log = nextBase.log.map(entry => entry.seq === state.log.length + 1 && entry.action.type === 'explore'
              ? { ...entry, action: { ...entry.action, weapons: [] as readonly string[] } }
              : entry);
            return {
              ...state,
              ...nextBase,
              b4mAdaPeekAsk: { exploreSeat: seat, action },
              seats: state.seats.map(x => (x.seat === seat ? { ...x, b4mAdaPeekPending: true } : x)),
              prompts: [...state.prompts, {
                id: `ada-peek-${seat}-v${state.version}`,
                seat,
                text: `Ada peeks at the Mansion: ${topDef?.name ?? 'an unknown card'} (${topDef?.hp ?? '?'} HP). Put it back or move it one card down?`,
                options: state.mansionDeck.length > 1 ? ['Put it back', 'Move it one card down'] : ['Put it back'],
                payload: { kind: 'b4mAdaMansionReorder' },
              }],
            };
          }
          // cu-004 Ashley Graham L1: "If Ashley explores during this turn,
          // reveal one card from the Mansion deck. If it is an Infected, she
          // may receive 10 damage and put that Infected at the bottom of the
          // Mansion deck, then reveal the next card." Flow (Manny): the
          // reveal screen shows the card FIRST, then this prompt runs on the
          // explore screen — so the park records the peeked card on the
          // explore's log entry (`recordExploreReveals`) while leaving the
          // deck untouched. The handler bottoms the first card and
          // re-dispatches this same explore, so the NEXT card is revealed in
          // the same reveal flow — in a multi-explore that is the first card
          // of the batch, offered once per Explore action.
          // `ashleyExplorePending` stays armed through the re-dispatch so the
          // window is not offered twice for one Explore; a later, separate
          // Explore offers again.
          if (state.ashleyAsk === undefined && player.ashleyExplorePending !== true) {
            const ashleyAbility = abilities.find(a => a.kind === 'ashleyBottomInfectedOnExplore');
            if (ashleyAbility?.kind === 'ashleyBottomInfectedOnExplore') {
              // Peek past any Clock Locations on top (they never consume the
              // Explore); the offer is about the first REAL Mansion card.
              let ashleyPeekDeck = state.mansionDeck;
              while (ashleyPeekDeck.length > 0 && cardDef(state, ashleyPeekDeck[0])?.type === 'location') {
                ashleyPeekDeck = ashleyPeekDeck.slice(1);
              }
              const ashleyTopId = ashleyPeekDeck[0];
              const ashleyTopDef = ashleyTopId !== undefined ? cardDef(state, ashleyTopId) : undefined;
              if (ashleyTopId !== undefined && ashleyTopDef?.type === 'infected' && ashleyPeekDeck.length > 1) {
                // Reveal screen first: record the peeked card on this
                // explore's log entry (the deck itself is untouched — the
                // card is only actually drawn by the re-dispatched explore).
                // The logged weapons are stripped: this parked attempt has
                // spent nothing, and the log scans (weaponUsesThisTurn,
                // knife uses) must not count it or the re-dispatch would be
                // rejected as "weapon already used".
                recordExploreReveals([ashleyTopId]);
                nextBase.log = nextBase.log.map(entry => entry.seq === state.log.length + 1 && entry.action.type === 'explore'
                  ? { ...entry, action: { ...entry.action, weapons: [] as readonly string[] } }
                  : entry);
                return {
                  ...state,
                  ...nextBase,
                  ashleyAsk: { seat, action },
                  seats: state.seats.map(x => (x.seat === seat ? { ...x, ashleyExplorePending: true } : x)),
                  prompts: [...state.prompts, {
                    id: `ashley-explore-${seat}-${ashleyTopId}-v${state.version}`,
                    seat,
                    text: `Ashley Graham: receive ${ashleyAbility.amount} Damage and put ${ashleyTopDef.name} at the bottom of the Mansion, then reveal the next card?`,
                    options: [`Receive ${ashleyAbility.amount} Damage`, 'Decline'],
                    payload: { kind: 'ashleyExploreChoice', instanceId: ashleyTopId, amount: String(ashleyAbility.amount) },
                  }],
                };
              }
            }
          }
          // CH-023 David King L2: "When you play a Knife Weapon from your Hand,
          // move a Knife Weapon from your Discard Pile to your Play Area, David is
          // now using that moved Weapon." The extra weapon changes this combat's
          // damage AND outcome, so the explore is PARKED until the choice is made
          // (the same pre-reveal park as CH-017 Helena), then re-dispatched by
          // the `davidKnifeChoice` handler with the knife already moved.
          if (state.davidKnifeAsk === undefined && player.davidKnifePending !== true) {
            const playedKnifeFromHand = weapons.some(id => {
              const cd = cardDef(state, id);
              return cd?.type === 'weapon' && (cd.weaponTags ?? []).includes('knife') && player.hand.includes(id);
            });
            const discards = playedKnifeFromHand ? discardKnives(state, seat) : [];
            if (abilities.some(a => a.kind === 'knifeFromDiscardForExplore') && discards.length > 0) {
              return {
                ...state,
                davidKnifeAsk: { seat, action },
                seats: state.seats.map(x => (x.seat === seat ? { ...x, davidKnifePending: true } : x)),
                prompts: [...state.prompts, {
                  id: `david-knife-${seat}-v${state.version}`,
                  seat,
                  text: 'David King: move a Knife from your Discard Pile to your Play Area to use it as well?',
                  options: [...discards, 'Decline'],
                  payload: { kind: 'davidKnifeChoice', options: discards.join(',') },
                }],
              };
            }
          }
          // PR-004 Jim Chapman L1 and PR-007 Alyssa Ashcroft L1 both change THIS
          // combat (a coin flip that can double the weapon's damage, or paying
          // Ammo for +amount), so the explore is parked before it resolves and
          // re-dispatched by the `exploreChoice` handler. Both name a single
          // weapon, so each requires exactly one in use.
          if (state.exploreChoiceAsk === undefined && player.exploreChoicePending !== true) {
            const soleWeapon = weapons.length === 1 ? weapons[0] : undefined;
            const alyssa = abilities.find(a => a.kind === 'payAmmoSingleWeaponExploreBonus');
            if (alyssa !== undefined && alyssa.kind === 'payAmmoSingleWeaponExploreBonus'
                && soleWeapon !== undefined && player.turnAmmo >= alyssa.ammoCost) {
              return {
                ...state,
                exploreChoiceAsk: { seat, action, kind: 'alyssaPayAmmo' },
                seats: state.seats.map(x => (x.seat === seat ? { ...x, exploreChoicePending: true } : x)),
                prompts: [...state.prompts, {
                  id: `explore-choice-${seat}-v${state.version}`,
                  seat,
                  text: `Alyssa is using one Weapon — pay ${alyssa.ammoCost} Ammo for +${alyssa.amount} Damage this turn?`,
                  options: [`Pay ${alyssa.ammoCost} Ammo`, 'Decline'],
                  payload: { kind: 'exploreChoice', choice: 'alyssaPayAmmo', instanceId: soleWeapon, ammoCost: String(alyssa.ammoCost), amount: String(alyssa.amount) },
                }],
              };
            }
            const jim = abilities.find(a => a.kind === 'coinFlipOnExplore');
            if (jim !== undefined && jim.kind === 'coinFlipOnExplore' && soleWeapon !== undefined) {
              return {
                ...state,
                exploreChoiceAsk: { seat, action, kind: 'jimCoinFlip' },
                seats: state.seats.map(x => (x.seat === seat ? { ...x, exploreChoicePending: true } : x)),
                prompts: [...state.prompts, {
                  id: `explore-choice-${seat}-v${state.version}`,
                  seat,
                  text: `Jim Chapman: flip a coin? Heads — this weapon deals double Damage this turn. Tails — Jim takes ${jim.amount} Damage.`,
                  options: ['Flip the coin', 'Decline'],
                  payload: { kind: 'exploreChoice', choice: 'jimCoinFlip', instanceId: soleWeapon, amount: String(jim.amount) },
                }],
              };
            }
          }
          // CE-008 Low on Ammo: "Players may use 'Pistol' Weapons without
          // paying their ammo cost if they do Trash them at the end of the
          // turn." The choice changes what this Explore costs AND whether the
          // Pistols are Trashed at end of turn, so it is parked before the
          // Ammo is charged. `undefined` (not answered) defaults to the
          // beneficial free route, matching the pre-existing behaviour.
          if (state.exploreChoiceAsk === undefined
            && player.exploreChoicePending !== true
            && player.lowOnAmmoChoice === undefined
            && hasFreePistolTrashAtEnd(state)
            && weapons.some(id => (cardDef(state, id)?.weaponTags ?? []).includes('pistol'))) {
            const fullAmmo = requiredAmmoForExplore(state, seat, weapons, abilities, action.ammoByWeapon);
            return {
              ...state,
              exploreChoiceAsk: { seat, action, kind: 'lowOnAmmo' },
              seats: state.seats.map(x => (x.seat === seat ? { ...x, exploreChoicePending: true } : x)),
              prompts: [...state.prompts, {
                id: `explore-choice-${seat}-v${state.version}`,
                seat,
                text: 'Low on Ammo: use Pistol Weapons without paying their Ammo cost? If you do, Trash them at the end of the turn.',
                options: player.turnAmmo >= fullAmmo
                  ? ['Use Low on Ammo', 'Decline']
                  : ['Use Low on Ammo'],
                payload: { kind: 'exploreChoice', choice: 'lowOnAmmo' },
              }],
            };
          }
          // b4m-ch-023 Carla L1: "when Carla would Defeat an Infected, you can remove
          // it from the game instead (none of its Abilities activate). In that
          // case, deal 10 Damage to any Character." A throwaway preview run
          // detects whether this Explore would actually Defeat an Infected; the
          // real Explore then parks BEFORE the defeat resolves so the choice is
          // known when the on-defeat effects would fire.
          if (
            (state.b4mRound !== undefined || state.b4mMercenary !== undefined)
            && state.b4mCarlaAsk === undefined
            && !b4mPreviewRun
            && state.seats[seat]?.b4mCarlaRemoveTargetSeat === undefined
            && state.seats[seat]?.controller !== 'bot'
            && abilities.some(a => a.kind === 'removeDefeatedInfectedFromGameForDamage')
          ) {
            const previewState = applyActionInternal({ ...state, b4mCarlaPreviewMode: true }, action);
            const preview = previewState.b4mCarlaPreview;
            if (preview !== undefined) {
              const carlaAbility = abilities.find(a => a.kind === 'removeDefeatedInfectedFromGameForDamage');
              const amount = carlaAbility?.kind === 'removeDefeatedInfectedFromGameForDamage' ? carlaAbility.amount : 10;
              nextBase.log = nextBase.log.map(entry => entry.seq === state.log.length + 1 && entry.action.type === 'explore'
                ? { ...entry, action: { ...entry.action, weapons: [] as readonly string[] } }
                : entry);
              return {
                ...state,
                ...nextBase,
                b4mCarlaAsk: { exploreSeat: seat, action },
                prompts: [...state.prompts, {
                  id: `b4m-carla-${seat}-v${state.version}`,
                  seat,
                  text: `Carla: remove the defeated Infected from the game instead (none of its Abilities activate) and deal ${amount} Damage to a Character?`,
                  options: ['Leave it', ...state.seats.filter(s => !s.dead).map(s => String(s.seat))],
                  payload: { kind: 'b4mCarlaRemove', amount: String(amount) },
                }],
              };
            }
          }
          // B4M-CH-005 L1: while the seat's Stun Rod is charged, a Stun Rod
          // used in this explore gets +amount Damage this turn.
          const stunRodBonus = player.stunRodCharged === true ? stunRodChargeAmount(abilities) : 0;
          // Chris Redfield (Alliance): L1 -20 ammo when using exactly one
          // weapon; L2 -20 ammo for the weapon types he chose this turn.
          const chrisSingleDiscount = weapons.length === 1 ? singleWeaponAmmoDiscount(abilities) : 0;
          const chrisTypeDiscount = chosenWeaponTypeAmmoDiscount(abilities);
          const chrisTypeDiscountTypes = player.chrisAmmoDiscountTypes ?? [];
          // CE-008 Low on Ammo: nothing is answered as "paid" until the park's
          // Decline; `undefined` keeps the free route so a low-Ammo seat can
          // still Explore.
          const lowOnAmmoFree = hasFreePistolTrashAtEnd(state) && player.lowOnAmmoChoice !== 'paid';
          const requiredAmmo = requiredAmmoForExplore(state, seat, weapons, abilities, action.ammoByWeapon, lowOnAmmoFree);
          const turnAmmoAfter = Math.max(player.turnAmmo - requiredAmmo, 0);

          // WE-025 Blowback Pistol: "Discard any number of 'Pistol' cards from
          // hand to play. +10 damage per card discarded." The discarded cards
          // arrive on the explore action (see validateAction).
          const discardedPistols = action.discardedPistols ?? [];
          const blowbackPerCard = weapons.reduce((sum, id) => {
            const eff = cardDef(state, id)?.weaponEffects?.find(e => e.kind === 'discardPistolsForDamage');
            return sum + (eff !== undefined && eff.kind === 'discardPistolsForDamage' ? eff.amount : 0);
          }, 0);
          const blowbackBonus = blowbackPerCard * discardedPistols.length;

          let handAfter = player.hand.filter(id => !weapons.includes(id) && !discardedPistols.includes(id));
          const discardAfterPistols: string[] = [...player.discard, ...discardedPistols];
          // CW-006 Kukri: weapons with playFromDiscardOnExplore can be played from discard.
          // Remove them from discard and treat as fresh weapons (they go to play area).
          const discardWeaponIds = weapons.filter(id =>
            player.discard.includes(id) && canPlayFromDiscard(state, seat, id)
          );
          const discardAfterKukri = discardAfterPistols.filter(id => !discardWeaponIds.includes(id));
          // Alliance Partner Modification: weapons attached to the Partner take
          // part in the explore but stay attached — they are never moved to the
          // play area or removed by use. THE EXPLOSIVE EXCEPTION (Manny ruling,
          // 2026-11-26): an "Explosive" weapon used from the Partner zone is
          // disposed of exactly like one used from hand (trashed, or discarded
          // under Jill L2 / Grenade Launcher) — the zone exemption covers the
          // stay-attached bookkeeping, not the all-explosives rule.
          const partnerWeaponSet = new Set(player.partnerAttached ?? []);
          // Leon L2 pistol reuse: a pistol already in the play area stays there
          // (it was not just moved from hand); only fresh weapons get added
          // below. A weapon declared twice is still one card, so de-dupe.
          const freshWeapons = uniqueWeapons(weapons).filter(id => !player.playArea.includes(id) && !partnerWeaponSet.has(id));
          // Explosive weapons are trashed after use (all-explosives rule);
          // Jill L2 sends them to her discard pile instead. WE-018/we-018g
          // Grenade Launcher does the same for every Explosive used this turn.
          const toDiscardExplosives = explosivesGoToDiscard(abilities)
            || weapons.some(id => cardDef(state, id)?.weaponEffects?.some(
              e => e.kind === 'explosivesToDiscardInsteadOfTrash') === true);
          const explosiveIds: string[] = [];
          const playedWeaponIds: string[] = [];
          // One entry in `weapons` is one USE, so a weapon declared twice spends
          // two uses. SK-035 Bomber LV.2 lets an "Explosive" weapon be used 1
          // additional time before being Trashed — until that last use it is
          // NOT trashed, it stays in the play area and can be used again.
          const usesThisExplore = new Map<string, number>();
          for (const id of weapons) usesThisExplore.set(id, (usesThisExplore.get(id) ?? 0) + 1);
          const exhausted = (id: string): boolean =>
            weaponUsesThisTurn(state, seat, id) + (usesThisExplore.get(id) ?? 0) >= maxWeaponUses(state, seat, id);
          for (const id of freshWeapons) {
            if (isExplosive(cardDef(state, id)) && exhausted(id)) explosiveIds.push(id);
            else playedWeaponIds.push(id);
          }
          // Explosives reused from the play area are not in freshWeapons; trash
          // the ones whose last use was this explore.
          for (const id of uniqueWeapons(weapons)) {
            if (!player.playArea.includes(id) || partnerWeaponSet.has(id)) continue;
            if (isExplosive(cardDef(state, id)) && exhausted(id)) explosiveIds.push(id);
          }
          // Partner-attached explosives used this explore join the same
          // disposition (ruling above); every other attached weapon stays.
          for (const id of uniqueWeapons(weapons)) {
            if (!partnerWeaponSet.has(id)) continue;
            if (isExplosive(cardDef(state, id)) && exhausted(id)) explosiveIds.push(id);
          }
          const partnerAttachedAfter = (player.partnerAttached ?? []).filter(id => !explosiveIds.includes(id));
          let playAreaAfter = [...player.playArea, ...playedWeaponIds].filter(id => !explosiveIds.includes(id));
          // WE-030 Hand Cannon: "Trash one ammunition from your play area."
          const trashAmmoCount = weapons.reduce((sum, id) => {
            const eff = cardDef(state, id)?.weaponEffects?.find(e => e.kind === 'trashAmmoFromPlayAreaOnUse');
            return sum + (eff !== undefined && eff.kind === 'trashAmmoFromPlayAreaOnUse' ? eff.count : 0);
          }, 0);
          const trashedAmmo: string[] = [];
          for (let i = 0; i < trashAmmoCount; i++) {
            const idx = playAreaAfter.findIndex(id => cardDef(state, id)?.type === 'ammunition');
            if (idx < 0) break;
            trashedAmmo.push(playAreaAfter[idx] as string);
            playAreaAfter = [...playAreaAfter.slice(0, idx), ...playAreaAfter.slice(idx + 1)];
          }
          const toTrashAfterUse = uniqueWeapons(weapons).filter(id => {
            if (partnerWeaponSet.has(id)) return false;
            const def = cardDef(state, id);
            // "Explosive" weapons are disposed of by the explosive rule above
            // (trash, or discard under Jill L2 / Grenade Launcher) — trashing
            // them again here would duplicate the removal.
            if (isExplosive(def)) return false;
            return def?.weaponEffects?.some(e =>
              e.kind === 'trashAfterUse' ||
              (e.kind === 'grantExploreAndSuppressLowHpInfected' && e.trashAfterUse === true));
          });
          let removedAfter = toDiscardExplosives
            ? [...state.removed, ...trashedAmmo]
            : [...state.removed, ...explosiveIds, ...toTrashAfterUse, ...trashedAmmo];
          const discardAfterExplosives = toDiscardExplosives
            ? [...discardAfterKukri, ...explosiveIds]
            : discardAfterKukri;
          // `let` so MA-025JM's on-reveal +1 Explore can join the final count.
          let exploresLeft = player.exploresLeft - exploreCount;
          // grantExplores weapon effect: +explores when this weapon is used.
          // The player may spend those explores in THIS action (see validate)
          // or save them for a later, separate explore.
          const grantedExplores = grantedExploresFor(weapons.map(id => cardDef(state, id)));

          // CW-034 / CW-036 Crossbow: USING it arms the coin flip — the
          // next Infected Revealed this turn is flipped. Only one can be
          // armed at a time; the last one used wins.
          const armedCrossbow = weapons.find(id =>
            cardDef(state, id)?.weaponEffects?.some(e => e.kind === 'armedCoinFlipDefeatNextInfected') === true);
          if (armedCrossbow !== undefined) {
            state = {
              ...state,
              seats: state.seats.map(s => (s.seat === seat ? { ...s, armedCrossbowInstanceId: armedCrossbow } : s)),
            };
            player = refreshPlayer();
          }

          // Nightmare: weapon effects that fire when the weapon is used
          // (WE-032/033 Silver Ghost / Punisher, WE-036/037 rifles, WE-038).
          const nightmareGains = nightmareWeaponGains(weapons, state);
          const nightmarePrompts = nightmareWeaponPrompts(state, seat, weapons);
          if (nightmarePrompts.length > 0) {
            state = { ...state, prompts: [...state.prompts, ...nightmarePrompts] };
          }

          const weaponDefs = weapons.map(id => cardDef(state, id));
          // plusDamagePerActionPlayedThisTurn: +amount per Action card in play area this turn.
          const actionPlayedCount = player.playArea.filter(id => {
            const ci = state.cards[id];
            const cd = ci ? state.cardDefs[ci.cardId] : undefined;
            return cd?.type === 'action';
          }).length;
          // plusDamageIfSelfHpAtLeast: +amount if player HP >= threshold.
          // revealTopOfInventoryCostGate: if top of inventory cost >= threshold, +amount.
          const topInvCard = player.inventory[0];
          const topInvDef = topInvCard ? cardDef(state, topInvCard) : undefined;
          const costGateBonus = weaponDefs.reduce((sum, w) => {
            const eff = w?.weaponEffects?.find(e => e.kind === 'revealTopOfInventoryCostGate');
            if (eff && eff.kind === 'revealTopOfInventoryCostGate' && (topInvDef?.cost ?? 0) >= eff.threshold) {
              return sum + eff.amount;
            }
            return sum;
          }, 0);
          // WE-015 Bolt-Action Rifle: the top of the Inventory is revealed as
          // part of the explore; hand it to the client's reveal overlay too.
          if (topInvCard !== undefined && weaponDefs.some(w => w?.weaponEffects?.some(e => e.kind === 'revealTopOfInventoryCostGate') === true)) {
            recordCardReveals([{ instanceId: topInvCard, pile: 'inventory' }]);
          }
          // plusDamagePerActionPlayedThisTurn
          // plusDamageWhenUsingMultipleWeapons: +amount when using >1 weapon.
          const multiWeaponBonus = weaponDefs.reduce((sum, w) => {
            const eff = w?.weaponEffects?.find(e => e.kind === 'plusDamageWhenUsingMultipleWeapons');
            return sum + (eff && eff.kind === 'plusDamageWhenUsingMultipleWeapons' && weapons.length > 1 ? eff.amount : 0);
          }, 0);
          // plusDamagePerActionPlayedThisTurn
          const perActionBonus = weaponDefs.reduce((sum, w) => {
            const eff = w?.weaponEffects?.find(e => e.kind === 'plusDamagePerActionPlayedThisTurn');
            return sum + (eff && eff.kind === 'plusDamagePerActionPlayedThisTurn' ? eff.amount * actionPlayedCount : 0);
          }, 0);
          // plusDamageIfSelfHpAtLeast: +amount if player HP >= threshold.
          const selfHpBonus = weaponDefs.reduce((sum, w) => {
            const eff = w?.weaponEffects?.find(e => e.kind === 'plusDamageIfSelfHpAtLeast');
            return sum + (eff && eff.kind === 'plusDamageIfSelfHpAtLeast' && player.hp >= eff.hp ? eff.amount : 0);
          }, 0);
          // Mansion attachment effects: plusDamageForWeaponTag (e.g., Close Combat: Knife +10, Melee +5)
          const attachmentDamageByTag = new Map<string, number>();
          for (const attId of state.mansionAttachments ?? []) {
            const attDef = cardDef(state, attId);
            if (attDef?.attachmentEffects === undefined) continue;
            for (const effect of attDef.attachmentEffects) {
              if (effect.kind === 'plusDamageForWeaponTag') {
                const current = attachmentDamageByTag.get(effect.tag) ?? 0;
                attachmentDamageByTag.set(effect.tag, current + effect.amount);
              }
            }
          }
          // Character abilities: plusDamageForWeaponTag per tag (RC-002
          // Rebecca L2 machineGun +5, CC-002 Javier L2 machineGun +10).
          for (const a of abilities) {
            if (a.kind === 'plusDamageForWeaponTag') {
              const current = attachmentDamageByTag.get(a.tag) ?? 0;
              attachmentDamageByTag.set(a.tag, current + a.amount);
            }
          }

          const exploreWeapons: ExploreWeapon[] = weaponDefs.map((w, i) => {
            const instId = weapons[i];
            // Includes tags GRANTED for this turn (CW-013 Pump-Action Shotgun's
            // "this Weapon gains the type Melee"), not just the printed ones.
            const wTags = instId === undefined ? [] : effectiveWeaponTags(state, seat, instId, weapons);
            // B4M-WE-009/010: tag buffs granted by a Weapon used EARLIER this
            // turn. The current batch is handled by `computeDamage`, so this
            // only adds the persisted entries (never the current source).
            const persistedTagBonus = (player.b4mWeaponTagBonusesThisTurn ?? []).reduce(
              (sum, b) => (b.sourceInstanceId !== instId && !weapons.includes(b.sourceInstanceId) && wTags.includes(b.tag) ? sum + b.amount : sum),
              0,
            );
            const isX = w?.xAmmo === true;
            const assigned = isX ? Math.min(ammoByWeapon?.[instId ?? ''] ?? 0, w?.ammoCap ?? 999) : 0;
            const coup = player.pendingCoupDeGrace;
            const noActionsInPlayArea = player.playArea.every(pid => cardDef(state, pid)?.type !== 'action');
            const bowBonus = (w?.weaponEffects?.some(e => e.kind === 'plusDamageIfNoActionsInPlayArea') && noActionsInPlayArea)
              ? (w?.weaponEffects?.find(e => e.kind === 'plusDamageIfNoActionsInPlayArea') as { amount: number }).amount
              : 0;
            const xpBonus = (w?.weaponEffects?.find(e => e.kind === 'plusDamageIfCharacterXpAtLeast') !== undefined &&
              (player.xp ?? 0) >= (w?.weaponEffects?.find(e => e.kind === 'plusDamageIfCharacterXpAtLeast') as { threshold: number }).threshold)
              ? (w?.weaponEffects?.find(e => e.kind === 'plusDamageIfCharacterXpAtLeast') as { amount: number }).amount
              : 0;
            // CW-028 Machine Gun w/ Launcher: while the launcher mode is armed the
            // weapon deals NO weapon Damage (the 15 splash is added separately).
            const launcherArmed = player.armedLauncherInstanceId === instId;
            // CAC-015 This Shit Ends Now!: the first Weapon routed to the Play
            // Area by that effect gets +10 Damage this turn.
            const cac015Bonus = (player.firstWeaponToPlayAreaInstanceId === instId)
              ? (player.firstWeaponToPlayAreaBonus ?? 0)
              : 0;
            // LOC-002 Arklay Laboratory: while armed, the FIRST explore this
            // turn gets +damage per card gained this turn.
            const arklayBonus = arklayWasArmed ? 10 * (player.gainedThisTurn?.length ?? 0) : 0;
            // CAC-008 Gather Intel: +5 Damage per 3 Infected attached to the
            // Character. CAC-009 Welcome to the Club: +5, or +10 while battling
            // an Infected with 80+ Health.
            const attachedInfected = (player.attached ?? []).filter(id => {
              const cd = state.cardDefs[state.cards[id]?.cardId ?? ''];
              return cd?.type === 'infected';
            }).length;
            const playAreaIds = player.playArea.map(id => state.cardDefs[state.cards[id]?.cardId ?? '']?.id);
            const cac008Bonus = playAreaIds.some(id => id === 'cac-008' || id === 'b4m-ac-008')
              ? 5 * Math.floor(attachedInfected / 3)
              : 0;
            const cac009Card = player.playArea.find(id => {
              const cardId = state.cardDefs[state.cards[id]?.cardId ?? '']?.id;
              return cardId === 'cac-009' || cardId === 'b4m-ac-009';
            });
            const cac009Bonus = cac009Card !== undefined
              ? (() => {
                const hp = revealedInstanceId !== undefined
                  ? (state.cardDefs[state.cards[revealedInstanceId]?.cardId ?? '']?.hp ?? 0)
                  : 0;
                return hp >= 80 ? 10 : 5;
              })()
              : 0;
            // B4M-WE-009/010: persist tag buffs from earlier Explores this turn.
            // NOTE: the CW-027 / CW-030 / CW-031 multi-Infected bonuses are NOT
            // added here — `computeDamage` already applies them from the weapon's
            // `weaponEffects`, and this per-weapon value is summed into it, so
            // adding them twice would double-count.
            // CW-024 Haymaker: +N damage per other Melee weapon used this turn.
            const haymakerBonus = (w?.weaponEffects?.find(e => e.kind === 'plusDamagePerOtherMeleeUsedThisTurn') !== undefined)
              ? (w?.weaponEffects?.find(e => e.kind === 'plusDamagePerOtherMeleeUsedThisTurn') as { amount: number }).amount
                * weapons.filter(id => {
                  if (id === instId) return false;
                  return effectiveWeaponTags(state, seat, id, weapons).includes('melee');
                }).length
              : 0;
            return {
              damage: isX ? assigned : ((launcherArmed ? 0 : weaponBaseDamage(w, player.discard.length)) + (player.weaponDamageBonusById?.[instId ?? ''] ?? 0) + (coup !== undefined && coup.weaponInstanceId === instId ? coup.amount : 0) + bowBonus + xpBonus + haymakerBonus + cac015Bonus + arklayBonus + cac008Bonus + cac009Bonus + persistedTagBonus + (w?.id === 'we-028' ? stunRodBonus : 0) + (wTags.includes('knife') || wTags.includes('melee') ? (player.knifeMeleeDamageBonusThisTurn ?? 0) : 0) + (player.tacticalAdvanceType !== undefined && wTags.map(t => t.toLowerCase()).includes(player.tacticalAdvanceType) ? (player.tacticalAdvanceBonus ?? 0) : 0) + (player.desperateForcesTypes?.includes(w?.weaponType ?? '') ? 10 : 0) + (w?.weaponEffects?.find(e => e.kind === 'plusDamagePerNonItemGainedThisTurn')?.amount ?? 0) * (player.gainedThisTurn ?? []).filter(id => { const ci = state.cards[id]; const cd = ci ? state.cardDefs[ci.cardId] : undefined; return cd?.type !== 'item'; }).length + (w?.weaponEffects?.find(e => e.kind === 'plusDamagePerCardGainedThisTurn')?.amount ?? 0) * (player.gainedThisTurn ?? []).length + ((w?.weaponEffects?.some(e => e.kind === 'plusDamageIfNightTime') && (new Date().getHours() >= 20 || new Date().getHours() <= 6)) ? (w?.weaponEffects?.find(e => e.kind === 'plusDamageIfNightTime') as {amount:number}).amount : 0) + attachmentDamageBonusForTags(wTags, attachmentDamageByTag)),
              ammoReq: isX ? assigned : (() => {
                const baseReq = exploreAmmoReq(state, seat, instId ?? '', weapons.length, abilities);
                // Low on Ammo: pistols cost 0 ammo but are trashed at end of turn
                if (lowOnAmmoFree && wTags.includes('pistol')) {
                  return 0;
                }
                return baseReq;
              })(),
              weaponEffects: (instId !== undefined && player.copiedWeaponEffects?.instanceId === instId)
                ? [...(w?.weaponEffects ?? []), ...player.copiedWeaponEffects.effects]
                : w?.weaponEffects,
              tags: wTags as readonly WeaponTag[],
            };
          });

          // David King (Outbreak) L2: when he uses a Knife weapon, he may also
          // use one from his discard pile. That is now a CHOICE — the explore is
          // parked up front and re-dispatched after `davidKnifeChoice` moves the
          // picked knife to the Play Area, so nothing is added here silently.

          // Passive damage abilities
          // Jill L1 explosives, Chris L2 per-Infected-fought (multi-explore
          // fights exploreCount Infected in one attack).
          const abilityDamage =
            passiveDamageBonus(abilities, weaponDefs, exploreCount, player.hand.length, player.agentWeaponType) +
            exploreBigHandBonus(abilities, state.seats) +
            exploreActionsBonus(abilities, playAreaAfter.map(id => cardDef(state, id)?.type ?? ''), t => t === 'action') +
            partnerAttachedDamageBonus(abilities, player.partnerAttached) +
            plusDamageIfTwoOrMoreWeapons(abilities, weaponDefs.length) +
            dualWieldBonus(state, seat, abilities, weapons) +
            exploreBonusIfAmmoAbove(abilities, player.turnAmmo) +
            plusTagDamageIfAmmoAbove(abilities, weaponDefs, player.turnAmmo) +
            plusTagDamage(abilities, weaponDefs) +
            exploreDamageIfNoPartnerLowHp(abilities, player.partnerInstanceId, player.hp) +
            exploreDamageIfHpAtMost(abilities, player.hp) +
            exploreBonusIfFullHp(abilities, player.hp, player.maxHp) +
            exploreDamagePerMissingHp(
              abilities,
              characterSource(state, seat, exploreLeader)?.def.maxHp
                ?? (exploreLeader === 'partner' ? (player.partnerHp ?? player.hp) : player.hp),
              exploreLeader === 'partner' ? (player.partnerHp ?? player.hp) : player.hp,
            ) +
            exploreDamagePerHealedCharacter(abilities, (state.healedCharactersThisTurn ?? []).length) +
            exploreSkillDamageBonus(activeSkillEffects(state, seat), weaponDefs, state, seat, weapons) +
            actionDiscardDamage(abilities, player.actionsDiscardedThisTurn ?? 0) +
            emptyHandDamage(abilities, handAfter.length) +
            plusDamagePerUnusedAction(abilities, player.actionsLeft);
          // Back For More Campaign Skills: the attack-side explore triggers
          // (weapon Mastery, Grenade, Rock Steady, Shooting Wild, Blitz,
          // Limit Breaker) ride the same abilityDamage pool so every explore
          // path (single, multi, partner) gets them.
          const campaignDamage = b4mCampaignExploreDamage(state, seat, weaponDefs);
          // Lonewolf (AC-032): +amount explore damage per card in the discard
          // pile, while its action card is in the play area this turn.
          const perDiscardCardBonus = player.playArea.reduce((sum, id) => {
            const cd = cardDef(state, id);
            return sum + (cd?.actionEffects ?? []).reduce((a, e) =>
              e.kind === 'onExploreWeaponDamagePerDiscardCard' ? a + e.amount * player.discard.length : a, 0);
          }, 0);
          // Ammo cards in the play area (WE-034 Mine Thrower).
          const ammoCardsInPlayArea = playAreaAfter.filter(id => cardDef(state, id)?.type === 'ammunition').length;
          // AC-014 Star-Crossed Duo: if partner is leading with this attached, +10 damage.
          const starCrossedBonus = state.seats.some(s => s.seat !== seat && (s.partnerAttached ?? []).some(id => {
            const ci = state.cards[id]; const cd = ci ? state.cardDefs[ci.cardId] : undefined; return cd?.id === 'ac-014';
          })) ? 10 : 0;
          // ch-006a Aya Brea L1: a Rifle AND a Knife in the attack.
          const ayaTags = new Set<string>();
          for (const wdef of weaponDefs) for (const t of wdef?.weaponTags ?? []) ayaTags.add(t);
          const ayaRifleKnifeBonus = rifleAndKnifeBonus(abilities, [...ayaTags]);
          // ch-006b Aya Brea L1: multi-explore (more than one Infected) pays
          // +5 per character in the game.
          const ayaMultiBonus = multiExplorePerPlayerBonus(
            abilities,
            exploreCount,
            state.seats.length,
          );
          // Weapon effects like "plusDamageIfAmmoAbove" read the ammo the player
          // has available for this attack — the pool before it is spent.
          const ammoForEffects = player.turnAmmo;
          // Wesker L1: exploring grants +Gold for the turn.
          const turnGoldAfter = player.turnGold + exploreGoldBonus(abilities);

      // RNG threading for the explore (single- and multi-explore share these).
      let currentRng = state.rngState;
      // CW-023 Combo Punch: discard from inventory top until a Melee weapon is
      // discarded, then move that weapon to hand.
      const applyComboPunch = (p: PlayerState): PlayerState => {
        const hasComboPunch = weapons.some(id => {
          const d = cardDef(state, id);
          return (d?.weaponEffects ?? []).some(e => e.kind === 'discardInventoryUntilMeleeWeapon');
        });
        if (!hasComboPunch) return p;
        let inventory = [...p.inventory];
        let discard = [...p.discard];
        let hand = [...p.hand];
        while (inventory.length > 0) {
          const top = inventory.shift();
          if (top === undefined) break;
          const def = cardDef(state, top);
          if (def?.type === 'weapon' && (def.weaponTags ?? []).includes('melee')) {
            hand.push(top);
            break;
          }
          discard.push(top);
        }
        return { ...p, hand, inventory, discard };
      };
      // Applies the Nightmare on-use weapon gains (+cards/+actions/+gold) to a
      // post-explore seat. Drawn cards come off the top of the inventory.
      // Also applies CW-023 Combo Punch.
      const applyNightmareGains = (p: PlayerState): PlayerState => {
        let np = p;
        if (nightmareGains.cards !== 0 || nightmareGains.actions !== 0 || nightmareGains.gold !== 0) {
          np = { ...np, actionsLeft: np.actionsLeft + nightmareGains.actions, turnGold: np.turnGold + nightmareGains.gold };
          if (nightmareGains.cards > 0) {
            const d = drawWithReshuffle({ deck: np.inventory, discard: np.discard, count: nightmareGains.cards, rngState: currentRng });
            np = { ...np, hand: [...np.hand, ...d.hand], inventory: d.deck, discard: d.discard };
            currentRng = d.rngState;
          }
        }
        np = applyComboPunch(np);
        return np;
      };
      const rngShuffle = (items: readonly string[]): string[] => {
        const r = shuffle(makeRng(currentRng), items);
        currentRng = r.rng.s;
        return r.value;
      };
      // BFMM-001 Item Crate (itemCrateD6) resolves the moment it is Revealed,
      // so the same code serves a single explore, a multi-explore batch, and
      // an expansion reveal. Rolls 1-5 gain the listed prize to the hand;
      // roll 6 summons MA-SNK from outside the game as the replacement card.
      // In both cases the caller removes the crate from the game.
      const resolveItemCrate = (
        effect: Extract<ItemEffect, { kind: 'itemCrateD6' }>,
      ): { prizeInstanceId?: string; snakeInstanceId?: string } => {
        const cre = nextInt(makeRng(currentRng), 6);
        currentRng = cre.rng.s;
        const roll = cre.value + 1;
        if (roll <= 5) {
          const prizeCardId = effect.prizes[roll - 1] ?? 'we-001';
          let n = 1;
          while (state.cards[`${prizeCardId}#crate${n}`] !== undefined) n++;
          const prizeInstanceId = `${prizeCardId}#crate${n}`;
          state = {
            ...state,
            cards: {
              ...state.cards,
              [prizeInstanceId]: { instanceId: prizeInstanceId, cardId: prizeCardId, location: { zone: 'hand', index: 0 } },
            },
          };
          return { prizeInstanceId };
        }
        // Roll 6: MA-SNK is part of the crate's own print, so it is summoned
        // from OUTSIDE the game — inject its definition even when the room's
        // scenario/custom selection did not bring MA-SNK in.
        if (state.cardDefs[effect.snakeCardId] === undefined) {
          const snakeDef = CUSTOM_CARDS.find(c => c.id === effect.snakeCardId);
          if (snakeDef !== undefined) {
            state = { ...state, cardDefs: { ...state.cardDefs, [snakeDef.id]: snakeDef } };
          }
        }
        let n = 1;
        while (state.cards[`${effect.snakeCardId}#crate${n}`] !== undefined) n++;
        const snakeInstanceId = `${effect.snakeCardId}#crate${n}`;
        state = {
          ...state,
          cards: {
            ...state.cards,
            [snakeInstanceId]: { instanceId: snakeInstanceId, cardId: effect.snakeCardId, location: { zone: 'hand', index: 0 } },
          },
        };
        return { snakeInstanceId };
      };

      // WE-019 Telescopic Sight Rifle / B4M-WE-015 Anti-Materiel Rifle: reveal
      // from the BOTTOM of the Mansion (WE-015's choice is stored on the seat).
      const revealFromBottom = player.b4mRevealFromBottomChoice === true
        || weapons.some(id => cardDef(state, id)?.weaponEffects?.some(
          e => e.kind === 'revealFromMansionBottom') === true);
      // "The House with a Clock in Its Walls": a Location drawn from the
      // Mansion immediately goes into play (standard reveal) and is REPLACED
      // by the next card — it never consumes an Explore slot. The combat-
      // timing flags apply NOW (clockLocationIntoPlay); the On Reveal seat
      // effects + prompts are applied to the FINAL state in the case's post-
      // processing, because every branch rebuilds the acting seat from a
      // pre-explore snapshot.
      const drawMansion = (deck: readonly string[], fromBottom: boolean): { mansion: { deck: readonly string[] }; revealedInstanceId: string } => {
        let d = deck;
        for (;;) {
          if (d.length === 0) return { mansion: { deck: d }, revealedInstanceId: '' };
          const r = fromBottom ? revealBottom({ deck: d }) : revealTop({ deck: d });
          d = r.mansion.deck;
          const drawnDef = cardDef(state, r.revealedInstanceId);
          if (drawnDef?.type !== 'location' && drawnDef?.type !== 'b4mLocation') return r;
          if (drawnDef.type === 'location') {
            clockRevealed.push(r.revealedInstanceId);
            state = clockLocationIntoPlay(state, r.revealedInstanceId, seat);
          } else {
            // Back For More: Location B is face down inside the Mansion. It
            // enters play and does not consume the Explore.
            state = revealB4mLocation(state, r.revealedInstanceId);
          }
        }
      };
      // Carry the explosive disposition into the seat snapshot for EVERY
      // downstream return path — rebuilds spread `player`, reload it from
      // `state.seats`, or seed `reaperPartnerAttached`, so BOTH must see the
      // filtered list. Placed AFTER the damage terms above, which must count
      // the explosive being used (Jill L1's attached-count bonus reads the
      // pre-disposition list).
      state = {
        ...state,
        seats: state.seats.map(x => (x.seat === seat ? { ...x, partnerAttached: partnerAttachedAfter } : x)),
      };
      player = refreshPlayer();
      const rev = drawMansion(state.mansionDeck, revealFromBottom);
      // B4M-WE-015: the reveal edge has now been used; drop the marker so a
      // later prompt/answer in this Explore cannot be confused by it.
      if (player.b4mRevealFromBottomChoice !== undefined) {
        state = {
          ...state,
          seats: state.seats.map(x => (x.seat === seat ? { ...x, b4mRevealFromBottomChoice: undefined } : x)),
        };
        player = refreshPlayer();
      }
      let revealedInstanceId = rev.revealedInstanceId;
      let revealedDef = cardDef(state, revealedInstanceId);
      // BFMM-001 Item Crate (itemCrateD6): in a SINGLE explore it resolves
      // immediately with a D6 roll from the game RNG (the first rng draw of
      // this explore) — no Take/Send-to-bottom choice. Rolls 1-5 gain the
      // prize to the hand and remove the crate; roll 6 removes the crate and
      // REPLACES it with the MA-SNK Snake as this explore's reveal — "treated
      // as a regular explore", so the normal battle below resolves it.
      // Multi-explore resolves every crate in the batch further below, so a
      // crate is never silently skipped or allowed to eat the other reveals.
      const crateEffect = (revealedDef?.itemEffects ?? []).find(e => e.kind === 'itemCrateD6');
      if (exploreCount === 1 && crateEffect !== undefined && crateEffect.kind === 'itemCrateD6') {
        const outcome = resolveItemCrate(crateEffect);
        if (outcome.prizeInstanceId !== undefined) {
          const prizeInstanceId = outcome.prizeInstanceId;
          recordExploreReveals([revealedInstanceId]);
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => (s.seat === seat
              ? { ...s, hand: [...handAfter, prizeInstanceId], playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft, partnerAttached: partnerAttachedAfter }
              : s)),
            mansionDeck: rev.mansion.deck,
            // Build on removedAfter, not state.removed — the explosive/
            // trashAfterUse disposition above lives there, and dropping it
            // would leave used Weapons in no zone (the Snake branch below
            // documents the same trap).
            removed: [...removedAfter, revealedInstanceId],
            rngState: currentRng,
            prompts: state.prompts,
          };
        }
        if (outcome.snakeInstanceId !== undefined) {
          // The battle returns below rebuild `removed` from the `removedAfter`
          // local — push the crate there too or it would drop out of every zone.
          removedAfter = [...removedAfter, revealedInstanceId];
          state = { ...state, removed: [...state.removed, revealedInstanceId] };
          revealedInstanceId = outcome.snakeInstanceId;
          revealedDef = cardDef(state, revealedInstanceId);
        }
      }
      if (revealedInstanceId === '') {
        // The Mansion ran out while Locations were entering play: the Explore
        // is consumed, no battle happens.
        recordExploreReveals([]);
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, exploresLeft: Math.max(s.exploresLeft - exploreCount, 0) } : s)),
          mansionDeck: rev.mansion.deck,
          rngState: currentRng,
          prompts: state.prompts,
        };
      }
      // CI-002 Infected Crow: a single explore that reveals it becomes a
      // combined engagement (the chained card joins the same battle).
      const crowChainPending = exploreCount === 1 && revealedDef?.type === 'infected' &&
        (revealedDef.infectedEffects ?? []).some(e => e.kind === 'onRevealRevealNextMansionCard');
      // Back For More: Countdown cards whose Time Counters have run out count
      // as Revealed by this Explore and join the same battle.
      const countdownBattle = b4mCountdownRevealable(state);
      // MA-079 Derek Simmons (FINAL BATTLE): a Zombie Revealed from the
      // Countdown Area Heals him by 20 while he waits there.
      if (countdownBattle.length > 0) {
        state = b4mHealCountdownZombieReveal(state, countdownBattle);
      }
      const effectiveCountdownBattle = countdownBattle.length > 0
        ? b4mCountdownRevealable(state)
        : countdownBattle;
      const countdownPreDamage = new Map(effectiveCountdownBattle.map(entry => [entry.instanceId, entry.damage]));
      const countdownBattleIds = effectiveCountdownBattle.map(entry => entry.instanceId);
      // The single reveal is the baseline; the Crow-chain / event-expansion
      // branches below replace it with the full list.
      recordExploreReveals([revealedInstanceId]);
      // B4M-WE-021 Flash Grenades: the Player chose to put the Revealed
      // Infected on the bottom of the Mansion. The Explore is spent, the
      // Weapon is consumed, and no battle happens (Countdown battles are a
      // separate engagement and still resolve below).
      if (exploreCount === 1 && countdownBattle.length === 0
        && player.b4mFlashGrenadeBottom === revealedInstanceId) {
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft: exploresLeft + grantedExplores, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false }) : s)),
          removed: removedAfter,
          mansionDeck: [...rev.mansion.deck.filter(id => id !== revealedInstanceId), revealedInstanceId],
          rngState: currentRng,
          prompts: state.prompts,
        };
      }
      // -----------------------------------------------------------------
      // MULTI-EXPLORE (exploreCount > 1)
      // Rulebook "Extra Explore": reveal N cards one at a time and battle ALL
      // revealed Infected as ONE combined engagement — the player's total
      // Damage is compared against the combined Health; on failure the player
      // takes the combined Damage and every undefeated Infected goes to the
      // bottom of the Mansion.
      //
      // KNOWN LIMITATION: the off-turn reactive windows (Jill's Flash Grenade
      // vs a Las Plagas reveal, AC-018 Uroboros Injection, AC-042 Fight or
      // Flight) are single-explore only; a multi-explore does not offer them.
      // cch-002 Alfred Ashford is the exception: his post-reveal window parks
      // the whole explore on its pre-branch snapshot (alfredMultiExplore,
      // after the expansion loop below) and re-dispatches it on answer.
      // -----------------------------------------------------------------
      // MA-087 Run! / MA-095 Rapid Mutation reveal a named Mansion card in the
      // same battle, so a lone reveal routes through the batch path.
      const b4mNamedSearchReveal = exploreCount === 1
        && (revealedDef?.id === 'b4m-ma-087' || revealedDef?.id === 'b4m-ma-095');
      if (exploreCount > 1 || crowChainPending || countdownBattle.length > 0 || b4mNamedSearchReveal) {
        // Pre-branch snapshot for Alfred Ashford's multi-explore park: the
        // state as it was before any mansion card was drawn in this branch
        // (clock-location plays already applied, nothing spent).
        const alfredPreState = state;
        const leadingIsPartner = exploreLeader === 'partner' && !!player.partnerInstanceId;
        let mDeck = rev.mansion.deck;
        const revealedIds: string[] = [revealedInstanceId];
        for (let i = 1; i < exploreCount; i++) {
          const r = drawMansion(mDeck, revealFromBottom);
          mDeck = r.mansion.deck;
          if (r.revealedInstanceId === '') break; // deck exhausted by Locations
          revealedIds.push(r.revealedInstanceId);
        }

        // Events that reveal MORE Mansion cards (MA-039 x2, MA-072 x1): the
        // extra cards join the same engagement. Non-Infected cards revealed by
        // those events are shuffled back, not offered take/bottom.
        const eventIdsToRemove: string[] = [];
        const expansionIds: string[] = [];
        const shuffleBackIds: string[] = [];
        let laserTargeting = false;
        const barrelIds: string[] = [];
        const trapIds: string[] = [];
        // Back For More events that resolve before the battle (see the block
        // after `damage` is computed): the B4M prints of Explosive Barrel and
        // Viral Gas Cloud, plus the two Countdown traps.
        const b4mBarrelIds: string[] = [];
        const b4mGasIds: string[] = [];
        const b4mToCountdownIds: string[] = [];
        // MA-089 Environmental Kill, MA-093 Siege and MA-096 Lightning Rod
        // resolve after the batch's battle; MA-097 is handled in place.
        const b4mEnvKillIds: string[] = [];
        const b4mLightningIds: string[] = [];
        const b4mHandledIds: string[] = [];
        const b4mBottomOtherIds: string[] = [];
        const b4mCvirusIds: string[] = [];
        // B4M-MA-086 Mounted Turret: Revealed Events that go to the explorer's
        // Play Area instead of taking a Mansion slot.
        const b4mPlayAreaEventIds: string[] = [];
        let b4mNamedRevealId: string | undefined;
        let b4mBottomOtherInfected = false;
        let b4mSiegeRevealed = false;
        // EV-002 Nemesis Pursuit revealed anywhere in this batch.
        let nemesisPursuit = false;
        let expanding = true;
        // CI-002 Infected Crow chains: each Crow reveals one more Mansion
        // card. Mark them so the re-scan does not expand the same Crow twice.
        const crowExpanded = new Set<string>();
        while (expanding) {
          expanding = false;
          for (const id of [...revealedIds]) {
            const d = cardDef(state, id);
            if (d === undefined) continue;
            if (d.type === 'infected') {
              if (crowExpanded.has(id)) continue;
              if (!(d.infectedEffects ?? []).some(e => e.kind === 'onRevealRevealNextMansionCard')) continue;
              crowExpanded.add(id);
              if (deckCount({ deck: mDeck }) > 0) {
                const r = drawMansion(mDeck, false);
                mDeck = r.mansion.deck;
                if (r.revealedInstanceId !== '') {
                  revealedIds.push(r.revealedInstanceId);
                  expansionIds.push(r.revealedInstanceId);
                }
              }
              expanding = true;
              continue;
            }
            if (d.type !== 'event' || eventIdsToRemove.includes(id) || b4mToCountdownIds.includes(id) || b4mHandledIds.includes(id)) continue;
            if (d.id === 'ma-039') {
              eventIdsToRemove.push(id);
              for (let k = 0; k < 2 && deckCount({ deck: mDeck }) > 0; k++) {
                const r = drawMansion(mDeck, false);
                mDeck = r.mansion.deck;
                if (r.revealedInstanceId !== '') {
                  revealedIds.push(r.revealedInstanceId);
                  expansionIds.push(r.revealedInstanceId);
                }
              }
              expanding = true;
            } else if (d.id === 'ma-072') {
              eventIdsToRemove.push(id);
              if (deckCount({ deck: mDeck }) > 0) {
                const r = drawMansion(mDeck, false);
                mDeck = r.mansion.deck;
                if (r.revealedInstanceId !== '') {
                  revealedIds.push(r.revealedInstanceId);
                  expansionIds.push(r.revealedInstanceId);
                }
              }
              expanding = true;
            } else if (d.id === 'ma-038' || d.id === 'ma-056o' || d.id === 'ma-057o' || d.id === 'ma-040' || d.id === 'bfmm-003') {
              eventIdsToRemove.push(id);
              if (d.id === 'ma-038') barrelIds.push(id);
              else if (d.id === 'ma-040') laserTargeting = true;
              else trapIds.push(id);
            } else if (d.id === 'b4m-ma-088' || d.id === 'b4m-ma-094') {
              // Back For More Explosive Barrel / Viral Gas Cloud: removed from
              // the game; their effects fold into this battle (below).
              eventIdsToRemove.push(id);
              if (d.id === 'b4m-ma-088') b4mBarrelIds.push(id);
              else b4mGasIds.push(id);
            } else if (d.id === 'b4m-ma-090' || d.id === 'b4m-ma-091') {
              // Back For More Tank Blockade / Aerial Assault: they wait in the
              // Countdown Area and resolve when their Time Counters run out.
              b4mToCountdownIds.push(id);
              state = moveB4mCardToCountdown(state, id, d.id === 'b4m-ma-090' ? 5 : 6);
            } else if (d.id === 'b4m-ma-087' || d.id === 'b4m-ma-095') {
              // Back For More Run! / Rapid Mutation: find the named card, shuffle
              // the rest of the Mansion, park the Event in the Countdown Area and
              // Reveal the found card in this battle. Any other Revealed Infected
              // in the batch drops to the Mansion bottom.
              const rapid = d.id === 'b4m-ma-095';
              const needle = rapid ? 'Simmons' : 'Ustanak';
              if (rapid && b4mCountAttachedNamed(state, 'Simmons') >= 3) {
                // "If 3 Simmons cards are attached, remove this Event instead."
                eventIdsToRemove.push(id);
              } else {
                b4mToCountdownIds.push(id);
                const search = b4mSearchMansionForNamed(
                  state, id, needle, rapid ? 6 : 8, mDeck,
                );
                state = search.state;
                mDeck = state.mansionDeck;
                // Keep the shared shuffle cursor in step with the search shuffle.
                currentRng = state.rngState;
                if (search.foundInstanceId !== undefined) {
                  revealedIds.push(search.foundInstanceId);
                  b4mNamedRevealId = search.foundInstanceId;
                  b4mBottomOtherInfected = true;
                }
              }
              expanding = true;
            } else if (d.id === 'b4m-ma-089') {
              // Environmental Kill: may bottom a Countdown Infected instead of
              // taking the Gold/Buy fallback.
              eventIdsToRemove.push(id);
              b4mEnvKillIds.push(id);
            } else if (d.id === 'b4m-ma-096') {
              // Lightning Rod: the choice is a prompt answered after the battle.
              eventIdsToRemove.push(id);
              b4mLightningIds.push(id);
            } else if (d.id === 'b4m-ma-093') {
              // Siege: remove it and start the modified Round.
              eventIdsToRemove.push(id);
              b4mSiegeRevealed = true;
            } else if (d.id === 'b4m-ma-092') {
              // Enhanced C-Virus: attach it to the exploring Character and
              // revive/heal them. Resolved after the batch (the seat rebuild
              // below carries the attachment).
              b4mHandledIds.push(id);
              b4mCvirusIds.push(id);
            } else if (d.id === 'b4m-ma-086') {
              // Mounted Turret: put it in the Exploring Player's Play Area. It
              // stays there (and out of the battle) until used as a Weapon.
              b4mHandledIds.push(id);
              b4mPlayAreaEventIds.push(id);
              const turretInst = state.cards[id];
              if (turretInst !== undefined) {
                state = {
                  ...state,
                  cards: {
                    ...state.cards,
                    [id]: { ...turretInst, location: { zone: 'playArea', index: 0, seat } },
                  },
                };
              }
            } else if (d.id === 'b4m-ma-097') {
              // Twisted Puzzles: show the top 4, then either shuffle itself back
              // into them (while the Location references it) or leave the game.
              const top4 = mDeck.slice(0, 4);
              recordCardReveals(top4.map(t => ({ instanceId: t, pile: 'mansion' as const })));
              const activeDef = state.b4mActiveLocation === undefined
                ? undefined
                : cardDef(state, state.b4mActiveLocation.instanceId);
              const keep = (activeDef?.text ?? '').includes('Twisted Puzzles')
                || top4.some(t => (cardDef(state, t)?.text ?? '').includes('Twisted Puzzles'));
              if (keep) {
                const r = shuffle(makeRng(currentRng), [id, ...top4]);
                currentRng = r.rng.s;
                mDeck = [...r.value, ...mDeck.slice(top4.length)];
                b4mHandledIds.push(id);
              } else {
                eventIdsToRemove.push(id);
              }
            } else if (isNemesisPursuit(d)) {
              // EV-002: removed from the game; the buff is applied below and
              // the explore-again obligation on the exploring seat.
              eventIdsToRemove.push(id);
              nemesisPursuit = true;
            }
          }
        }

        // Item Crates can appear anywhere in the batch — including an MA-039 /
        // MA-072 expansion reveal. Resolve every crate BEFORE the cards are
        // classified: rolls 1-5 gain the prize to the hand and drop out of the
        // engagement, roll 6 swaps the crate for the Snake so it joins this
        // battle like a normal Infected. The crate is removed either way; it
        // never eats the other reveal slots of the multi-explore.
        for (let i = 0; i < revealedIds.length; i++) {
          const id = revealedIds[i];
          if (id === undefined) continue;
          const d = cardDef(state, id);
          const effect = (d?.itemEffects ?? []).find(e => e.kind === 'itemCrateD6');
          if (effect === undefined || effect.kind !== 'itemCrateD6') continue;
          const outcome = resolveItemCrate(effect);
          removedAfter = [...removedAfter, id];
          state = { ...state, removed: [...state.removed, id] };
          const expIdx = expansionIds.indexOf(id);
          if (expIdx >= 0) expansionIds.splice(expIdx, 1);
          if (outcome.prizeInstanceId !== undefined) {
            handAfter = [...handAfter, outcome.prizeInstanceId];
            revealedIds.splice(i, 1);
            i--;
          } else if (outcome.snakeInstanceId !== undefined) {
            revealedIds[i] = outcome.snakeInstanceId;
          }
        }

        // Back For More Mercenary Mode: the Combo Bonus and Time Bonus Events
        // resolve on reveal. Time Bonuses leave the game; Combo Bonuses join
        // the Team's Combo Pile. Both grant +1 Explore, so they never offer a
        // Take / Send-to-bottom choice.
        const mercFx = b4mMercenaryRevealFx(state, seat, revealedIds);
        eventIdsToRemove.push(...mercFx.timeBonusIds);
        const mercComboIds = new Set(mercFx.comboIds);

        // EV-002 Nemesis Pursuit: "this turn, all infected gain +10 health and
        // +20 damage" — the Infected revealed in THIS battle are included.
        if (nemesisPursuit) state = withNemesisPursuitBuff(state);

        // The full revealed set for this explore (Crow chains and MA-039 /
        // MA-072 expansions included) — the client's reveal overlay steps
        // through it one card at a time.
        recordExploreReveals(revealedIds);

        // cch-002 Alfred Ashford (multi-explore): all mansion cards are now
        // revealed (batch + expansions) but no reveal effects or battle math
        // have run yet. Park on the pre-branch snapshot and prompt Alfred;
        // answering re-dispatches this explore (alfredExploreChoice handler),
        // replaying the reveal sequence deterministically from the snapshot.
        const alfredMultiStagesDone = state.alfredExploreStages?.afterSeq === alfredPreState.log.length + 1 ? state.alfredExploreStages.mask : 0;
        const alfredMultiSeatObj = state.seats.find(s => {
          if (s.seat === seat || s.dead || s.downed) return false;
          const abils = characterAbilities(state, s.seat);
          const hasL1 = abils.some(a => a.kind === 'alfredBottomRevealedMansionCard') && (alfredMultiStagesDone & 1) === 0;
          const hasL2 = abils.some(a => a.kind === 'alfredForceAdditionalReveal') && (alfredMultiStagesDone & 2) === 0 && player.exploresLeft + grantedExplores >= exploreCount + 1;
          return hasL1 || hasL2;
        });
        const alfredMultiAbilities = alfredMultiSeatObj !== undefined ? characterAbilities(state, alfredMultiSeatObj.seat) : [];
        const alfredMultiHasL2 = alfredMultiSeatObj !== undefined
          && alfredMultiAbilities.some(a => a.kind === 'alfredForceAdditionalReveal')
          && (alfredMultiStagesDone & 2) === 0 && player.exploresLeft + grantedExplores >= exploreCount + 1;
        const alfredMultiStage = alfredMultiSeatObj !== undefined && alfredMultiAbilities.some(a => a.kind === 'alfredBottomRevealedMansionCard') && (alfredMultiStagesDone & 1) === 0
          ? 'l1' as const
          : alfredMultiHasL2 ? 'l2' as const : undefined;
        const alfredMultiOffered = alfredMultiSeatObj !== undefined
          && alfredMultiStage !== undefined
          && revealedIds.length > 0
          && !alfredPreState.prompts.some(p => p.seat === seat)
          && mDeck.some(id => cardDef(state, id)?.type !== 'location');
        if (alfredMultiOffered && alfredMultiSeatObj !== undefined && alfredMultiStage !== undefined) {
          return {
            ...alfredPreState,
            ...nextBase,
            prompts: [...alfredPreState.prompts, {
              id: 'p' + (alfredPreState.prompts.length + 1),
              seat: alfredMultiSeatObj.seat,
              text: alfredMultiStage === 'l1'
                ? 'Alfred Ashford: send one of the revealed mansion cards to the bottom of the Mansion? The next card will be treated as revealed instead.'
                : `Alfred Ashford: force ${player.name} to reveal an additional mansion card?`,
              options: alfredMultiStage === 'l1' ? [...revealedIds, 'Decline'] : ['Force additional reveal', 'Decline'],
              payload: { kind: 'alfredExploreChoice', stage: alfredMultiStage, alfredSeat: String(alfredMultiSeatObj.seat) },
            }],
            alfredMultiExplore: {
              seat,
              alfredSeat: alfredMultiSeatObj.seat,
              weaponIds: [...weapons],
              exploreCount,
              leader: exploreLeader,
              revealedIds: [...revealedIds],
              stagesDone: alfredMultiStagesDone,
            },
          };
        }

        const infectedEntries: Array<{ id: string; def: CardDef }> = [];
        const nonInfectedIds: string[] = [];
        const zombieGrabIds: string[] = [];
        const attachmentIds: string[] = [];
        for (const id of revealedIds) {
          if (eventIdsToRemove.includes(id) || b4mToCountdownIds.includes(id) || b4mHandledIds.includes(id)) continue;
          if (mercComboIds.has(id)) continue;
          const d = cardDef(state, id);
          if (d === undefined) continue;
          if (d.type === 'infected') {
            // MA-087 / MA-095: every Revealed Infected other than the named one
            // drops to the bottom of the Mansion instead of joining the battle.
            if (b4mBottomOtherInfected && id !== b4mNamedRevealId) {
              b4mBottomOtherIds.push(id);
              continue;
            }
            infectedEntries.push({ id, def: d });
          }
          // EV-001 Zombie Grab: its OWN reveal branch, never a take/bottom
          // choice or a silent shuffle-back (check BEFORE expansionIds — a
          // Crow chain or MA-039/072 expansion reveal must offer the choice).
          else if (d.type === 'event' && d.id === 'ev-001') zombieGrabIds.push(id);
          // Mansion attachment events: attach to mansion, don't enter normal flow
          else if (d.type === 'event' && d.attachmentMode !== undefined) attachmentIds.push(id);
          else if (expansionIds.includes(id)) shuffleBackIds.push(id);
          else nonInfectedIds.push(id);
        }
        // MA-087 / MA-095: the unnamed Revealed Infected go to the Mansion bottom.
        for (const bid of b4mBottomOtherIds) {
          mDeck = mDeck.includes(bid) ? mDeck : [...mDeck, bid];
          const inst = state.cards[bid];
          if (inst !== undefined) {
            state = {
              ...state,
              cards: { ...state.cards, [bid]: { ...inst, location: { zone: 'mansionDeck', index: mDeck.length - 1 } } },
            };
          }
        }
        // Countdown Infected with no Time Counters are treated as Revealed and
        // battle alongside the Mansion reveal. They are not part of
        // `revealedIds` (they are already in play), so classify them last.
        for (const entry of countdownBattle) {
          if (infectedEntries.some(e => e.id === entry.instanceId)) continue;
          const d = cardDef(state, entry.instanceId);
          if (d?.type === 'infected') infectedEntries.push({ id: entry.instanceId, def: d });
        }

        // MA-037CM preview: stop once the reveal set is known so the caller can
        // ask which used Weapon drops to 0 before any battle math runs.
        if (state.b4mZeroWeaponPreviewMode === true
          && weapons.length > 1
          && infectedEntries.some(e => e.def.id === 'b4m-ma-037cm')) {
          return { ...state, b4mZeroWeaponPreview: { weapons: [...weapons] } };
        }
        // MA-092 preview: stop once the Event is known to be in this Reveal.
        if (state.b4mCvirusPreviewMode === true && b4mCvirusIds.length > 0) {
          return { ...state, b4mCvirusPreview: { seats: state.seats.map(s => s.seat) } };
        }

        // Process attachment events revealed in multi-explore
        if (attachmentIds.length > 0) {
          const currentAttachments = state.mansionAttachments ?? [];
          let newAttachments = [...currentAttachments];
          const oldCounters = state.attachmentTrashCounts ?? {};
          let newCounters = { ...oldCounters };

          for (const attId of attachmentIds) {
            const attDef = cardDef(state, attId);
            // Use room-level mansionAttachmentMode if set, otherwise fall back to card's attachmentMode
            const effectiveMode = state.mansionAttachmentMode ?? attDef?.attachmentMode ?? 1;
            if (effectiveMode === 1) {
              // Mode 1: replace all existing attachments
              const oldToRemove = [...newAttachments];
              newAttachments = [attId];
              removedAfter = [...removedAfter, ...oldToRemove.filter(id => !removedAfter.includes(id))];
              // Clear counters for old attachments
              newCounters = {};
              for (const [k, v] of Object.entries(oldCounters)) {
                if (k !== attId) newCounters[k] = v;
              }
            } else {
              // Mode 2: append
              newAttachments = [...newAttachments, attId];
            }
          }

          state = {
            ...state,
            mansionAttachments: newAttachments,
            attachmentTrashCounts: newCounters,
          };
        }

        // Unofficial Expansion: EX-002 Special Rocket Launcher — auto-defeats
        // the first revealed Infected with 80+ Health in the batch, then is
        // removed from the game. The auto-defeated Infected still counts as a
        // defeated trophy (Decorations included) but fires no reveal effects.
        const autoDefeatedEntries: Array<{ id: string; def: CardDef }> = [];
        // MA-036CM Mesec: "If you are Exploring with an 'Explosive' Weapon,
        // Defeat this Infected." Every copy in the batch leaves the battle but
        // still joins the Defeat pool.
        if (weapons.some(id => isExplosive(cardDef(state, id)))) {
          for (const entry of [...infectedEntries]) {
            if (entry.def.id === 'b4m-ma-036cm') {
              infectedEntries.splice(infectedEntries.indexOf(entry), 1);
              autoDefeatedEntries.push(entry);
            }
          }
        }
        const rocketEntry = infectedEntries.find(({ def }) => specialRocketLauncherId(state, seat, def) !== undefined);
        if (rocketEntry !== undefined) {
          const launcherId = specialRocketLauncherId(state, seat, rocketEntry.def);
          if (launcherId !== undefined) {
            infectedEntries.splice(infectedEntries.indexOf(rocketEntry), 1);
            autoDefeatedEntries.push(rocketEntry);
            removedAfter = [...removedAfter, launcherId];
            state = consumeSpecialRocketLauncher(state, seat, launcherId);
            player = refreshPlayer();
          }
        }

        // ---- Reveal effects for EVERY revealed Infected ----
        let revealPrompts: Prompt[] = [];
        const revealGains: Array<{ seat: number; cardId: string }> = [];
        const zeroDamageIds: string[] = [];
        const negatedIds = new Set<string>();
        let redirectSeat: number | undefined;
        // Custom card line: CI-003 Osmund Saddler (First Encounter) — each
        // player gains a 10x Ammo. Applied after the explore's seat rebuild.
        let saddlerAmmoGrant = 0;
        // Back For More on-Reveal area damage owed to the EXPLORING seat. The
        // seat is rebuilt later from this snapshot, so the amount is folded into
        // the event-damage block instead of written to `state` here.
        let b4mRevealSelfDamage = 0;
        const targets: MultiExploreTarget[] = [];
        for (const { id, def } of infectedEntries) {
          // MA-037 Guardian of Insanity: each character takes 10 damage.
          if (def.id === 'ma-037') {
            for (const s of state.seats) {
              // cu-004 Ashley L2: immune to this Infected's effects this turn.
              if (ashleyImmuneToInfected(state, s.seat, def.id)) continue;
              const neg = consumeNegateDamage(state, s.seat);
              state = neg.state;
              if (neg.negated) continue;
              state = dealRevealAoeDamage(state, s.seat, 10);
            }
          }
          // MA-031 Proto Tyrant: non-exploring chars with 50+ HP take 40.
          if (def.id === 'ma-031') {
            for (const s of state.seats) {
              if (s.seat === seat || (s.hp ?? 0) < 50) continue;
              const neg = consumeNegateDamage(state, s.seat);
              state = neg.state;
              if (neg.negated) continue;
              state = dealRevealAoeDamage(state, s.seat, 40);
              // JM-001 Jake Muller L1: MA-031's 40 Damage is a qualifying hit.
              // (A held HUNK seat never carries Jake — different Main Characters.)
              state = applyTrashTopFromDiscardOnBigHit(state, s.seat, 40);
            }
          }
          // Mercenaries: Toughness/Luck/redirect reaction is consumed per card.
          const reaction = consumeInfectedEffectReaction(state, seat);
          state = reaction.state;
          // cu-004 Ashley L2: immune to this Infected type's effects this turn.
          const ashleyImmune = ashleyImmuneToInfected(state, seat, def.id);
          const effectNegated = reaction.negated || ashleyImmune;
          if (effectNegated) negatedIds.add(id);
          redirectSeat = ashleyImmune ? undefined : reaction.redirectSeat;
          let hpBonus = 0;
          let atkBonus = 0;
          if (!effectNegated) {
            const ctx = { seat, revealedInstanceId: id, revealedDef: def, weapons, handAfter, attachedInfectedCount: player.attached.length, characterXp: player.xp ?? 0, zeroWeaponChoice: (state.seats[seat] as PlayerState | undefined)?.b4mZeroWeaponChoice };
            const r1 = applyMercenariesRevealEffects(state, ctx);
            state = r1.state;
            revealPrompts.push(...r1.prompts);
            zeroDamageIds.push(...r1.zeroDamageWeaponIds);
            revealGains.push(...r1.gains);
            // MA-082: shuffle any removed Carla Spores into the live Mansion
            // pile (the explore rebuilds `mansionDeck` from `mDeck`).
            for (const sid of r1.shuffledIntoMansion) {
              const r = shuffle(makeRng(currentRng), [...mDeck, sid]);
              currentRng = r.rng.s;
              mDeck = [...r.value];
            }
            // MA-020 / MA-049 remove Resource cards from the game on reveal.
            // `removedIds` below is rebuilt from the pre-reveal `removedAfter`,
            // so fold the newly removed cards in.
            const revealRemoved = state.removed.filter(id => !removedAfter.includes(id));
            if (revealRemoved.length > 0) removedAfter = [...removedAfter, ...revealRemoved];
            saddlerAmmoGrant = Math.max(saddlerAmmoGrant, saddlerAmmoGrantPerPlayer(def));
            const r2 = applyNightmareRevealEffects(state, { seat, revealedInstanceId: id, revealedDef: def, weapons });
            state = r2.state;
            revealPrompts.push(...r2.prompts);
            const r3 = applyOutbreakRevealEffects(state, { seat, revealedInstanceId: id, revealedDef: def, weapons, attached: player.attached });
            state = r3.state;
            revealPrompts.push(...r3.prompts);
            zeroDamageIds.push(...r3.zeroDamageWeaponIds);
            hpBonus = r3.revealedHpBonus;
            atkBonus = r3.revealedAttackBonus;
            for (const bid of r3.movedToBottom) {
              if (!mDeck.includes(bid)) mDeck = [...mDeck, bid];
            }
            // Back For More on-Reveal area damage (MA-038CM/041/045).
            const b4mRevealFx = applyB4mRevealEffects(state, seat, def);
            state = b4mRevealFx.state;
            b4mRevealSelfDamage += b4mRevealFx.selfDamage;
            // Custom card line: CI-010 James Marcus — on reveal the exploring
            // player nominates a player who must spend their WHOLE Explore pool
            // on their next turn.
            if ((def.infectedEffects ?? []).some(e => e.kind === 'onRevealChoosePlayerMustUseAllExploresNextTurn')) {
              revealPrompts.push({
                id: `james-marcus-${seat}-${id}-v${state.version}`,
                seat,
                text: 'James Marcus: choose a Player. That Player must use all their Explores in their next turn.',
                options: state.seats.filter(s => !s.dead && !s.downed).map(s => String(s.seat)),
                payload: { kind: 'jamesMarcusChoosePlayer' },
              });
            }
          }
          const buff = nemesisPursuitBuff(state);
          // Virus Mutates: infected with <= threshold HP get bonus HP
          const virusBonus = virusMutatesBonus(state);
          const virusHpBonus = (def.hp ?? 0) <= virusBonus.hpThreshold && virusBonus.hpThreshold > 0 ? virusBonus.hpBonus : 0;
          // Back For More LO-024: Carla Spore gets +10 Health per Corrupted
          // Counter on the Corrupted Ship.
          const b4mSporeBonus = def.name === 'Carla Spore' && state.b4mActiveLocation?.cardId === 'b4m-lo-024'
            ? 10 * (state.b4mActiveLocation.counters.corrupted ?? 0)
            : 0;
          // Back For More LO-015: a not-Defeated Shrieker gives every Zombie
          // +10 Damage during the next turn.
          const zombieBonus = state.b4mZombieAttackBonusUntilTurn === state.turnNumber
            && def.name.toLowerCase().includes('zombie')
            ? 10
            : 0;
          // Back For More LO-007 Edonia - Bridge: a revealed "J'avo Mutation"
          // gets +5 Health for each "J'avo Militia" attached to the explorer.
          const b4mJavoHpBonus = state.b4mActiveLocation?.cardId === 'b4m-lo-007'
            && def.name.toLowerCase().includes("j'avo mutation")
            ? 5 * player.attached.filter(aid =>
              (state.cardDefs[state.cards[aid]?.cardId ?? '']?.name.toLowerCase().includes("j'avo militia") ?? false)).length
            : 0;
          targets.push({
            cardId: def.id,
            instanceId: id,
            hp: Math.max((def.hp ?? 0) + hpBonus + buff.hp + virusHpBonus + b4mSporeBonus + b4mJavoHpBonus - (countdownPreDamage.get(id) ?? 0), 0),
            attack: (def.attack ?? 0) + atkBonus + buff.attack + zombieBonus + b4mLastPlayerAttackBonus(state, seat, def),
            infectedEffects: def.infectedEffects,
          });
        }

        // LO-001 Edonia - City Center: an Ogroman Revealed from the Mansion goes
        // straight into the Countdown Area with 4 Time Counters instead of
        // joining this battle.
        if (state.b4mActiveLocation?.cardId === 'b4m-lo-001' && state.b4mRound !== undefined) {
          const diverted = targets.filter(t => (state.cardDefs[t.cardId]?.name ?? '').toLowerCase().includes('ogroman'));
          if (diverted.length > 0) {
            const divertedIds = new Set(diverted.map(t => t.instanceId).filter((id): id is string => id !== undefined));
            for (const id of divertedIds) state = moveB4mCardToCountdown(state, id, 4);
            mDeck = mDeck.filter(id => !divertedIds.has(id));
            for (let i = targets.length - 1; i >= 0; i -= 1) {
              const t = targets[i];
              if (t?.instanceId !== undefined && divertedIds.has(t.instanceId)) targets.splice(i, 1);
            }
            for (let i = infectedEntries.length - 1; i >= 0; i -= 1) {
              const e = infectedEntries[i];
              if (e !== undefined && divertedIds.has(e.id)) infectedEntries.splice(i, 1);
            }
          }
        }

        // cu-005 Ashley Graham (Resolute) L2: for every two Infected revealed
        // during an Explore, she may put one at the bottom of the Mansion.
        // This triggers after all reveal effects, before damage is dealt.
        const ashleyL2Bottom = ashleyResoluteBottomInfectedPerTwo(state, seat);
        if (ashleyL2Bottom > 0 && infectedEntries.length >= 2) {
          const maxBottom = Math.floor(infectedEntries.length / 2);
          state = {
            ...state,
            prompts: [...state.prompts, {
              id: `ashleyResoluteBottom-${seat}-v${state.version}`,
              seat,
              text: `Ashley Graham (Resolute): for every two Infected revealed, you may put one at the bottom of the Mansion. Choose up to ${maxBottom} to put on the bottom (in reveal order).`,
              options: infectedEntries.map((e, i) => `${i + 1}: ${e.def.name}`).concat('Decline'),
              payload: { kind: 'ashleyResoluteBottomChoice', maxBottom: String(maxBottom) },
            }],
          };
        }

        // MA-081/MA-049: weapons whose damage is zeroed for this explore.
        if (zeroDamageIds.length > 0) {
          const zero = new Set(zeroDamageIds);
          for (let i = 0; i < exploreWeapons.length; i++) {
            const wid = weapons[i];
            if (wid !== undefined && zero.has(wid)) {
              const w = exploreWeapons[i];
              if (w !== undefined) exploreWeapons[i] = { ...w, damage: 0, weaponEffects: [] };
            }
          }
        }

        // ---- Total Damage (weapons are used ONCE for the whole batch) ----
        let pendingSkillDamage = 0;
        const highHpCount = infectedEntries.filter(({ def }) => (def.hp ?? 0) >= 40).length;
        for (const pe of player.pendingSkillEffects ?? []) {
          if (pe.kind === 'giantKillingPlusDamage') pendingSkillDamage += pe.amount * highHpCount;
          else if (pe.kind === 'giantKillingAllWeaponsPlusDamage') pendingSkillDamage += pe.amount * weapons.length * highHpCount;
          else if (pe.kind === 'reversalBonusPerCharacterDamage') pendingSkillDamage += Math.max(player.maxHp - player.hp, 0);
          else if (pe.kind === 'removeXpForWeaponDamage') pendingSkillDamage += pe.amount * 10;
        }
        const sameNameAttachedCount = infectedEntries.length > 0
          ? state.seats.reduce((sum, s) => sum + (s.dead ? 0 : s.attached.filter(aid => state.cards[aid]?.cardId === infectedEntries[0]?.def.id).length), 0)
          : 0;
        // CW-028 Machine Gun w/ Launcher: armed mode deals `amount` to every
        // Revealed Infected and NO weapon Damage. In a single battle that is
        // simply +amount to the pooled hit; in a multi-explore it is a per-
        // Infected splash (passed to resolveMultiExplore below).
        const armedLauncherEffect = (() => {
          for (let i = 0; i < weapons.length; i++) {
            const id = weapons[i];
            const w = weaponDefs[i];
            if (id !== undefined && player.armedLauncherInstanceId === id) {
              const eff = (w?.weaponEffects ?? []).find(e => e.kind === 'armLauncherForAllRevealed');
              if (eff !== undefined && eff.kind === 'armLauncherForAllRevealed') return eff.amount;
            }
          }
          return 0;
        })();
        // CW-037 Proximity Bomb (reveal trigger, multi-Explore): the FIRST
        // Infected revealed in the batch sets the exploring seat's armed
        // Bombs off — each adds its trap Damage to the pooled hit and is
        // Trashed exactly once (mutating the shared locals, so every outcome
        // branch below consumes them alike).
        const proximityTriggeredMultiIds = infectedEntries.length > 0
          ? playAreaAfter.filter(id => proximityBombAmount(state, id) > 0)
          : [];
        const proximityBonusMulti = proximityTriggeredMultiIds.reduce(
          (sum, id) => sum + proximityBombAmount(state, id), 0);
        if (proximityTriggeredMultiIds.length > 0) {
          const triggeredSet = new Set(proximityTriggeredMultiIds);
          playAreaAfter = playAreaAfter.filter(id => !triggeredSet.has(id));
          removedAfter = [...removedAfter, ...proximityTriggeredMultiIds.filter(id => !removedAfter.includes(id))];
        }
        const damage = computeDamage({
          weapons: exploreWeapons,
          ammo: ammoForEffects,
          bonusDamage: player.weaponDamageBonusThisTurn + abilityDamage + campaignDamage + starCrossedBonus + ayaRifleKnifeBonus + ayaMultiBonus + (player.firstExploreDamageBonus ?? 0) + pendingSkillDamage + perActionBonus + selfHpBonus + costGateBonus + multiWeaponBonus + perDiscardCardBonus + blowbackBonus + proximityBonusMulti + armedLauncherEffect - mazeDamagePenalty(state, player.playArea.filter(id => cardDef(state, id)?.type === 'action').length) + (state.greenhouseDamageBonus?.seat === player.seat ? state.greenhouseDamageBonus.amount : 0) + (player.b4mAssistBonusDamage ?? 0),
          perWeaponBonusDamage: player.perWeaponDamageBonusThisTurn ?? 0,
          knifeUsesEarlierThisTurn: knifeWeaponsUsedThisTurn(state, seat),
          ammoCardsInPlayArea,
          inventoryCount: player.inventory.length,
          damageMultiplier: player.damageMultiplierThisTurn ?? 1,
          infectedBattledThisTurn: exploreCount,
          revealedInfectedHps: infectedEntries.map(({ def }) => def.hp ?? 0),
        });

        // ---- Back For More events revealed in this batch ----
        // MA-088 Explosive Barrel: at 80+ Damage the explorer takes 30; below
        // that the Character deals +30 and gets +1 Explore. MA-094 Viral Gas
        // Cloud: 10 Damage per Action in the Play Area. MA-090/MA-091 waiting in
        // the Countdown Area resolve when their Time Counters run out.
        let multiDamage = damage;
        let eventSelfDamage = b4mRevealSelfDamage;
        let eventAllCharacterDamage = 0;
        let eventRandomCharacterDamage = 0;
        let eventExtraExplores = 0;
        const b4mCountdownEventRemoved: string[] = [];
        const eventActionCount = playAreaAfter.filter(pid => cardDef(state, pid)?.type === 'action').length;
        if (b4mBarrelIds.length > 0) {
          if (multiDamage >= 80) {
            eventSelfDamage += 30;
          } else {
            multiDamage += 30;
            eventExtraExplores += 1;
          }
        }
        if (b4mGasIds.length > 0) {
          eventSelfDamage += 10 * eventActionCount;
        }
        for (const entry of countdownBattle) {
          const edef = cardDef(state, entry.instanceId);
          if (edef?.id === 'b4m-ma-090') {
            eventAllCharacterDamage += 10;
            b4mCountdownEventRemoved.push(entry.instanceId);
          } else if (edef?.id === 'b4m-ma-091') {
            eventRandomCharacterDamage += 20;
            b4mCountdownEventRemoved.push(entry.instanceId);
          }
        }

        // MA-089 Environmental Kill / MA-096 Lightning Rod. Environmental Kill
        // is "may": the prompt lists the Countdown Infected; declining (or no
        // Infected being present) takes the +30 Gold / +1 Buy fallback.
        let b4mEventGold = 0;
        let b4mEventBuys = 0;
        let b4mEventDamageBonus = 0;
        // MA-025JM Telo-Eksplozija: 80+ Damage -> 30 to the exploring
        // Character; 20-75 Damage -> +1 Explore and +30 Damage this turn.
        if (infectedEntries.some(e => e.def.id === 'b4m-ma-025jm' && !negatedIds.has(e.id))) {
          if (damage >= 80) {
            eventSelfDamage += 30;
          } else if (damage >= 20 && damage <= 75) {
            eventExtraExplores += 1;
            b4mEventDamageBonus += 30;
          }
        }
        const b4mEventPrompts: Prompt[] = [];
        if (b4mEnvKillIds.length > 0) {
          const countdownInfected = (state.b4mCountdown ?? [])
            .filter(e => cardDef(state, e.instanceId)?.type === 'infected');
          if (countdownInfected.length === 0) {
            b4mEventGold += 30;
            b4mEventBuys += 1;
          } else {
            b4mEventPrompts.push({
              id: `b4mEnvKill-${seat}-v${state.version}`,
              seat,
              text: 'Environmental Kill: put 1 Infected from the Countdown Area on the bottom of the Mansion?',
              options: [...countdownInfected.map(e => e.instanceId), 'Decline'],
              payload: { kind: 'b4mEnvKill' },
            });
          }
        }
        if (b4mLightningIds.length > 0) {
          const countdownZombies = (state.b4mCountdown ?? [])
            .filter(e => {
              const d = cardDef(state, e.instanceId);
              return d?.type === 'infected' && d.name.toLowerCase().includes('zombie');
            });
          if (countdownZombies.length === 0) {
            eventExtraExplores += 1;
            b4mEventDamageBonus += 20;
          } else {
            b4mEventPrompts.push({
              id: `b4mLightning-${seat}-v${state.version}`,
              seat,
              text: 'Lightning Rod: choose 1 — get +1 Explore and +20 Damage this turn, or remove a Zombie in the Countdown Area from the game.',
              options: ['+1 Explore and +20 Damage', ...countdownZombies.map(e => e.instanceId)],
              payload: { kind: 'b4mLightningRod' },
            });
          }
        }
        // MA-093 Siege: start the modified Round as the Event resolves.
        if (b4mSiegeRevealed) {
          state = b4mApplySiege(state);
        }
        // MA-092 Enhanced C-Virus: attach to the chosen Character and turn it face
        // up with its printed Maximum Health BEFORE this battle resolves (the
        // card heals on Reveal, so the fight can still hurt them).
        if (b4mCvirusIds.length > 0) {
          const cvirusTarget = state.seats[b4mCvirusTargetSeat] as PlayerState;
          const characterDef = state.cardDefs[state.cards[cvirusTarget.characterInstanceId]?.cardId ?? ''];
          const baseMax = characterDef?.maxHp ?? cvirusTarget.maxHp;
          const ccards = { ...state.cards };
          for (const cid of b4mCvirusIds) {
            if (ccards[cid] !== undefined) {
              ccards[cid] = { ...ccards[cid]!, location: { zone: 'attached', index: cvirusTarget.attached.length, seat: b4mCvirusTargetSeat } };
            }
          }
          const cvirusPlayer: PlayerState = {
            ...cvirusTarget,
            attached: [...cvirusTarget.attached, ...b4mCvirusIds],
            hp: baseMax,
            maxHp: baseMax,
            downed: false,
            dead: false,
            b4mCannotUseWeapons: true,
          };
          if (b4mCvirusTargetSeat === seat) player = cvirusPlayer;
          state = {
            ...state,
            cards: ccards,
            seats: state.seats.map(x => (x.seat === b4mCvirusTargetSeat ? cvirusPlayer : x)),
          };
        }

        // SK-036 Bomber LV.3: the "Explosive" weapons deal their damage to EACH
        // revealed Infected, so a weaker one can be defeated while a stronger
        // one survives the splash.
        const bomberSplashEffects = activeSkillEffects(state, seat);
        const explosiveDamage = bomberSplashEffects.some(e => e.kind === 'exploreExplosiveDamageToAllRevealed')
          ? exploreExplosiveDamage(bomberSplashEffects, abilities, exploreWeapons)
          : 0;
        // MA-040 Laser Targeting Device: every revealed Infected is defeated.
        const multiParams = {
          damage: multiDamage,
          infectedHpReduction: state.infectedHpReductionThisTurn,
          infectedHpBonus: locationInfectedHpBonus(state),
          revealBonus: player.helenaRevealBonus ?? 0,
          explosiveDamage,
          splashDamageToEachRevealed: armedLauncherEffect,
          revealed: targets,
          attachedInfectedCount: player.attached.length,
          attachedInfectedNames: b4mAttachedInfectedNames(state, player),
          ammo: ammoForEffects,
          weapons: exploreWeapons,
          characterDamage: Math.max(player.maxHp - player.hp, 0),
          characterXp: player.xp ?? 0,
          sameNameAttachedCount,
          inventoryCount: player.inventory.length,
          actionsInPlayArea: player.playArea.filter(pid => cardDef(state, pid)?.type === 'action').length,
          ammoX10InDiscardCount: ammoX10CountInDiscard(state, seat),
          exploringCharacterMaxHp: exploreLeader === 'partner' ? (player.partnerMaxHp ?? player.maxHp) : player.maxHp,
          // Back For More Co-Op: allocate Damage instead of pooling Health.
          coopAllocation: state.b4mRound !== undefined,
          chosenDefeatedIndices: state.b4mRound !== undefined ? b4mAllocationChoiceForSeat : undefined,
        };
        // Preview run: stop here so the caller can build the allocation
        // prompt from the exact targets/damage this Explore will use.
        if (state.b4mAllocationPreviewMode === true) {
          const choices = coopAllocationChoices(multiParams);
          return {
            ...state,
            ...nextBase,
            b4mAllocationPreview: {
              needed: choices.needed,
              damage: choices.damage,
              targets: choices.targets,
              options: choices.options,
            },
          };
        }
        const multi = laserTargeting
          ? { defeated: true, combinedHp: 0, combinedAttack: 0, splashDefeated: targets.map(() => true), survivingAttack: 0, excessDamage: 0, shuffleBackCards: [] as string[], blockedByCannotDefeat: false, effectiveDamage: damage }
          : resolveMultiExplore(multiParams);
        const defeated = multi.defeated;
        // Countdown cards that joined this battle leave the Countdown Area:
        // Defeated ones are attached below, undefeated ones go to the Mansion
        // bottom with the other survivors. A fully successful Explore spills
        // its excess Damage onto Infected still waiting there.
        const countdownExcess = b4mApplyCountdownExcess(
          state,
          multi.excessDamage > 0
            ? multi.excessDamage + b4mCampaignCountdownBonus(state, seat)
            : multi.excessDamage,
        );
        state = countdownExcess.state;
        const autoDefeatedIds = autoDefeatedEntries.map(e => e.id);
        const defeatedIds = [
          ...infectedEntries.filter((_, i) => defeated || multi.splashDefeated[i] === true).map(e => e.id),
          ...autoDefeatedIds,
          ...countdownExcess.defeatedIds,
        ];
        // Not-Defeated Final Battle BOSSes go back into the Countdown Area
        // instead of the Mansion (LO-006/012/018/024).
        if (countdownBattleIds.length > 0) {
          state = b4mResolveCountdownLeavers(state, countdownBattleIds, defeatedIds);
        }
        const undefeatedEntries = defeated ? [] : infectedEntries.filter((_, i) => multi.splashDefeated[i] !== true);
        // SK-036 can defeat SOME of the revealed Infected, so the on-defeat
        // bookkeeping below has to run for the defeated subset only.
        const defeatedEntries = defeated ? infectedEntries : infectedEntries.filter((_, i) => multi.splashDefeated[i] === true);
        // JM-001 Jake Muller L1: the combined hit is what he "takes". Collected
        // here, before the defeated/not-defeated split, so the rebuilt seat
        // and the removed list below can both use it.
        const jakeTrashed = trashTopFromDiscardIds(state, seat, multi.survivingAttack);
        // ---- Outbreak infection tracking ----
        const infectionBySeat = new Map<number, string[]>();
        for (const s of state.seats) infectionBySeat.set(s.seat, [...(s.infectionCards ?? [])]);
        let outbreakDeck = state.infectionDeck ?? [];
        const drawInfectionsFor = (seatIdx: number, count: number): void => {
          if (count <= 0) return;
          const target = state.seats[seatIdx];
          if (target === undefined) return;
          if (isImmuneToInfectionEffects(characterAbilities(state, seatIdx), target.infectionCards)) return;
          const arr = infectionBySeat.get(seatIdx) ?? [];
          for (let i = 0; i < count && outbreakDeck.length > 0; i++) {
            arr.push(outbreakDeck[0] as string);
            outbreakDeck = outbreakDeck.slice(1);
          }
          infectionBySeat.set(seatIdx, arr);
        };
        const infectedEffectSeat = (): number => redirectSeat ?? seat;
        const zombieBAffected: number[] = [];
        // ---- Outcome ----
        const outcomePrompts: Prompt[] = [...revealPrompts];
        const removedIds: string[] = [...removedAfter, ...eventIdsToRemove, ...b4mCountdownEventRemoved];
        const chainAttachedIds: string[] = [];
        let decorations = player.decorations;
        // CC-001 Claire Redfield L2: heal when the explore defeats an
        // Infected with a weapon carrying the ability's tag.
        const onDefeatHeal = defeated ? healOnDefeatWithWeaponTag(state, seat, abilities, weapons) : 0;
        let level = player.level;
        let xp = player.xp ?? 0;
        let exploresLeftAfter = exploresLeft + grantedExplores + (laserTargeting ? 1 : 0) + mercFx.extraExplores + eventExtraExplores;
        let partnerAttached = partnerAttachedAfter;
        const reaperTrashed: string[] = [];
        let newLeadingHp = leadingIsPartner ? (player.partnerHp ?? player.hp) : player.hp;
        // cu-006: the pre-damage leading Health, used to split Partner damage.
        const leadingStartHp = newLeadingHp;
        let downed = false;
        let resuscitatePending = false;
        const resuscitatePrompts: Prompt[] = [];
        // B4M-CH-007 Chris L1: once per round, the first Infected Damage the
        // LEADER takes on his own turn is lowered by 10. It is a CHOICE, so it is
        // NOT folded into `damageReduction` (queued below).
        const chrisL1Amount = leaderInfectedReduction(state, seat, abilities);
        // b4m-ch-014 Leon L2: once-per-round Infected Damage reduction paid with
        // 10 self-Damage. Also a CHOICE (queued below).
        const leonL2Reduction = leaderInfectedSelfDamageReduction(state, seat, abilities);
        // b4m-ch-023 Carla L1: a pre-defeat choice may remove the defeated
        // Infected from the game instead; none of its Abilities then activate.
        // Declared out here because the removal is applied to the final result.
        const carlaAbilityMulti = abilities.find(a => a.kind === 'removeDefeatedInfectedFromGameForDamage');
        const carlaRemoveSeatMulti = (state.seats[seat] as PlayerState)?.b4mCarlaRemoveTargetSeat;
        const carlaRemoveMulti = carlaAbilityMulti !== undefined && carlaRemoveSeatMulti !== undefined && carlaRemoveSeatMulti >= 0;
        if (defeated || defeatedEntries.length > 0) {
          for (const { id, def } of defeatedEntries) {
            if (!carlaRemoveMulti && !negatedIds.has(id)) {
              for (const e of def.infectedEffects ?? []) {
                if (e.kind === 'onDefeatInfectionIncrease') {
                  drawInfectionsFor(infectedEffectSeat(), e.amount);
                  zombieBAffected.push(infectedEffectSeat());
                }
              }
            }
            // Barry Burton: chain-defeat lower-HP Infected from the Mansion top.
            const barryAbility = abilities.find(a => a.kind === 'onDefeatChainLowerHp');
            if (!carlaRemoveMulti && barryAbility !== undefined && barryAbility.kind === 'onDefeatChainLowerHp' &&
                (def.hp ?? 0) <= barryAbility.hpThreshold) {
              let lastHp = def.hp ?? 0;
              while (mDeck.length > 0) {
                const topId = mDeck[0];
                if (topId === undefined) break;
                const topDef = cardDef(state, topId);
                if (topDef?.type !== 'infected') break;
                if ((topDef.hp ?? 0) >= lastHp) break;
                mDeck = mDeck.slice(1);
                chainAttachedIds.push(topId);
                lastHp = topDef.hp ?? 0;
              }
            }
            // MA-036 Reaper: trash the highest-cost card attached to the partner
            // unless this Infected was defeated with exact damage.
            if (!carlaRemoveMulti && def.infectedEffects?.some(e => e.kind === 'trashHighestCostAttachedOnPartnerIfNotExactDefeat')) {
              const exactDefeat = multi.effectiveDamage === multi.combinedHp;
              if (!exactDefeat) {
                const attached = [...partnerAttached];
                let bestId: string | undefined;
                let bestCost = -1;
                for (const aid of attached) {
                  const cost = cardDef(state, aid)?.cost ?? 0;
                  if (cost > bestCost) { bestCost = cost; bestId = aid; }
                }
                if (bestId !== undefined) {
                  partnerAttached = attached.filter(aid => aid !== bestId);
                  reaperTrashed.push(bestId);
                }
              }
            }
          }
          // Ecliptic Express: when defeating an infected, may trash a discard card
          const eclipticPrompt = eclipticTrashPromptFor(state, seat);
          if (eclipticPrompt !== undefined) outcomePrompts.push(eclipticPrompt);
          // Decorations for every defeated Infected (Combo Pile aware), including
          // any Barry-chain attachments revealed by the batch. The baseline is
          // the LIVE attached list: a reveal effect (MA-082) may have stripped
          // trophies off the exploring Character before this point.
          const attachedAfterReveal = (state.seats[seat] as PlayerState).attached;
          const allAttached = carlaRemoveMulti
            ? [...attachedAfterReveal]
            : [...attachedAfterReveal, ...defeatedIds, ...chainAttachedIds];
          decorations = player.decorations
            + decorationDelta(state, player.attached, allAttached)
            // JM-001 Jake Muller L2: +amount for each high-Health Infected he
            // defeats (Barry-chain trophies included).
            + jakeDefeatDecorationBonus(state, seat, [...defeatedIds, ...chainAttachedIds]);
          // Level-up thresholds (MA-047 reduces the L2 requirement).
          const charDef = cardDef(state, player.characterInstanceId);
          let level2At = charDef?.level2At ?? 0;
          for (const aid of allAttached) {
            const ad = state.cards[aid] === undefined ? undefined : state.cardDefs[state.cards[aid]?.cardId ?? ''];
            const eff = ad?.infectedEffects?.find(e => e.kind === 'reduceLevel2DecorationRequirement');
            if (eff !== undefined && eff.kind === 'reduceLevel2DecorationRequirement') level2At -= eff.amount;
          }
          level = charDef !== undefined
            ? levelForDecorations(charDef.level1At, Math.max(level2At, charDef.level1At ?? 0), decorations)
            : player.level;
          // Sergei L2: +Explores per Infected defeated.
          exploresLeftAfter += exploreOnInfectedDefeat(abilities) * defeatedIds.length;
          // XP: +1 per explore action (+1 more per high-Decoration Infected).
          const maximizerXp = activeSkillEffects(state, seat).some(e => e.kind === 'xpOnDefeatHighDecoration')
            ? defeatedIds.filter(id => (cardDef(state, id)?.decorations ?? 0) >= 2).length
            : 0;
          // Virus Mutates: bonus XP per explore
          const virusXpBonus = virusMutatesBonus(state).xpBonus;
          xp = (player.xp ?? 0) + 1 + maximizerXp + virusXpBonus;
          // On-defeat "may" prompts, one set per defeated Infected.
          for (const { id } of defeatedEntries) {
            const hasSkip = !carlaRemoveMulti && !negatedIds.has(id) && (cardDef(state, id)?.infectedEffects?.some(e => e.kind === 'skipNextTurnOfAPlayerOnDefeat') ?? false);
            const hasNoActions = !carlaRemoveMulti && !negatedIds.has(id) && (cardDef(state, id)?.infectedEffects?.some(e => e.kind === 'noActionsNextTurnOfAPlayerOnDefeat') ?? false);
            if (hasSkip || hasNoActions) {
              outcomePrompts.push({
                id: `p${state.prompts.length + outcomePrompts.length + 1}`,
                seat,
                text: redirectSeat !== undefined
                  ? `This Infected's effect is redirected to ${state.seats[redirectSeat]?.name ?? 'another Player'}.`
                  : 'Choose a player.',
                options: redirectSeat !== undefined
                  ? [String(redirectSeat)]
                  : state.seats.filter(s => !s.dead && !s.downed).map(s => String(s.seat)),
                payload: { kind: hasSkip ? 'skipNextTurn' : 'noActionsNextTurn' },
              });
            }
          }
          if (movesDiscardToInventoryOnDefeat(abilities) && player.discard.length > 0) {
            outcomePrompts.push({
              id: `p${state.prompts.length + outcomePrompts.length + 1}`,
              seat,
              text: 'Move any number of cards from your discard to the bottom of your Inventory.',
              options: [...player.discard, 'DONE'],
              payload: { kind: 'luisSeraDiscardToInventory' },
            });
          }
          if (hasPerfectExploreReward(abilities) && multi.effectiveDamage === multi.combinedHp && player.discard.length > 0) {
            outcomePrompts.push({
              id: `p${state.prompts.length + outcomePrompts.length + 1}`,
              seat,
              text: 'Take one card from your Discard Pile into your hand.',
              options: [...player.discard],
              payload: { kind: 'perfectExploreReward' },
            });
          }
          if (trashCardFromDiscardOnInfectedDefeat(abilities) && player.discard.length > 0) {
            outcomePrompts.push({
              id: `p${state.prompts.length + outcomePrompts.length + 1}`,
              seat,
              text: 'Trash a card from your Discard Pile.',
              options: [...player.discard, 'Decline'],
              payload: { kind: 'maskTrashDiscard' },
            });
          }
          if (trashCardFromDiscardGainCardCostingUpTo20MoreOnInfectedDefeat(abilities) && player.discard.length > 0) {
            outcomePrompts.push({
              id: `p${state.prompts.length + outcomePrompts.length + 1}`,
              seat,
              text: 'Leon: trash a card from your Discard Pile, then gain a card costing up to 20 more than it.',
              options: [...player.discard, 'Decline'],
              payload: { kind: 'leonTrashForGain' },
            });
          }
          // b4m-ch-023 Carla L1 resolves through the pre-defeat pause
          // (`b4mCarlaAsk`) before the on-defeat prompts; no post-defeat Carla
          // prompt is queued.
          if (!carlaRemoveMulti && defeatedEntries.some(({ id, def }) => !negatedIds.has(id) && def.infectedEffects?.some(e => e.kind === 'mustExploreNextTurnOnDefeat'))) {
            outcomePrompts.push({
              id: `p${state.prompts.length + outcomePrompts.length + 1}`,
              seat,
              text: 'Cephalo: choose a player. That player must Explore on their next turn.',
              options: state.seats.filter(s => !s.dead && !s.downed).map(s => String(s.seat)),
              payload: { kind: 'cephaloChoosePlayer' },
            });
          }
        }
        // Carla preview: the defeat is known now, before any on-defeat state
        // landed. The caller parks the real Explore for her removal choice.
        if (state.b4mCarlaPreviewMode === true
          && defeatedIds.length + chainAttachedIds.length > 0
          && abilities.some(a => a.kind === 'removeDefeatedInfectedFromGameForDamage')) {
          return { ...state, b4mCarlaPreview: { defeatedIds: [...defeatedIds, ...chainAttachedIds] } };
        }
        let b4mDamageLanded = false;
        if (undefeatedEntries.length > 0) {
          // ---- Survivors: the LEADING character takes their combined Damage ----
          // CH-045's and CH-049's reductions are CHOICES (queued below), so they
          // are NOT folded in here.
          const damageReduction = infectedDamageReduction(abilities) + allDamageReduction(abilities)
            + b4mCampaignInfectedDamageReduction(state, seat);
          const damageSkillEffects = activeSkillEffects(state, seat);
          const negateConsumption = consumeNegateDamage(state, seat);
          state = negateConsumption.state;
          const skillReduction = skillDamageReduction(damageSkillEffects);
          const giantThreshold = skillGiantKillingThreshold(damageSkillEffects);
          const skillSuppressed = giantThreshold !== undefined &&
            undefeatedEntries.length > 0 &&
            undefeatedEntries.every(({ def }) => (def.hp ?? 0) >= giantThreshold);
          const skillLethal = skillLethalReplacementAmount(damageSkillEffects);
          const baseLeadingHp = leadingIsPartner ? (player.partnerHp ?? player.hp) : player.hp;
          const damageOnAda = !leadingIsPartner && player.partnerInstanceId === undefined;
          const rawSkillDamage = (skillSuppressed || negateConsumption.negated)
            ? 0
            : Math.max(multi.survivingAttack - damageReduction - skillReduction, 0);
          const effectiveSkillDamage = rawSkillDamage >= baseLeadingHp && baseLeadingHp >= 20 && skillLethal !== undefined
            ? skillLethal
            : rawSkillDamage;
          // MA-054o Kevlar Jacket: a CHOICE (queued below), so it is neither
          // moved nor applied here — `damage` stays the full hit until answered.
          const kevlarId = attachedKevlarId(state, seat);
          const kevlar = { state, damage: effectiveSkillDamage, movedIds: [] as readonly string[] };
          // FCH-003 Richard Aiken L2: a fatally wounding hit (damage >= current
          // Health) deals `amount` less damage BEFORE the down check — if his
          // Health stays above 0 the attack is not fatally wounding. Applied to
          // the RAW damage so both the applyRicardoDamage and partner-led
          // branches land on the true post-reduction value (applyHpLoss clamps
          // at 0, which would otherwise erase the difference).
          if (kevlar.damage >= baseLeadingHp) {
            const l2 = abilities.find(a => a.kind === 'fatalWoundDamageReduction');
            if (l2 !== undefined && l2.kind === 'fatalWoundDamageReduction') {
              kevlar.damage = Math.max(kevlar.damage - l2.amount, 0);
            }
          }

          if (damageOnAda) {
            const ric = applyRicardoDamage(state, seat, baseLeadingHp, kevlar.damage);
            state = ric.state;
            newLeadingHp = ric.hp;
          } else {
            const reduce = player.downed || player.dead ? 0 : ricardoReduction(abilities, kevlar.damage);
            newLeadingHp = baseLeadingHp - Math.max(kevlar.damage - reduce, 0);
            if (reduce > 0) state = queueRicardoL2Prompt(state, seat, kevlar.damage, reduce);
          }
          // MA-054o Kevlar Jacket: "you may move this card to the bottom of the
          // mansion. If you do, that character receives no damage during this
          // turn." A CHOICE that fully prevents the hit; it takes priority over
          // the character reducers because it consumes the jacket.
          const kevlarQueued = kevlarId !== undefined && kevlar.damage > 0 && !player.downed && !player.dead;
          if (kevlarQueued) {
            newLeadingHp = baseLeadingHp;
            state = queueKevlarJacketPrompt(state, seat, kevlar.damage, kevlarId as string, leadingIsPartner);
          }
          // CH-045 HUNK L1 (multi-explore): the -20 is a CHOICE, so the leading
          // character is held at pre-damage Health and the resolver settles it.
          // At most one of these windows can apply to a given leader.
          let reductionQueued = kevlarQueued;
          const hunkReduceAmount = player.downed || player.dead
            ? 0
            : abilities.reduce((sum, a) => (a.kind === 'damageReductionForAmmo' ? sum + a.amount : sum), 0);
          const hunkHeldLoss = hunkReduceAmount > 0 && kevlar.damage > 0 ? kevlar.damage : 0;
          if (hunkHeldLoss > 0) {
            reductionQueued = true;
            newLeadingHp = baseLeadingHp;
            state = queueHunkReductionPrompt(state, seat, hunkHeldLoss, hunkReduceAmount, leadingIsPartner);
          }
          // CC-003 Svetlana L1: "Whenever Svetlana would take damage, you may
          // remove an XP to reduce it by 20." Same held-choice shape. `abilities`
          // is already the LEADING character's list, so this only fires when the
          // character taking the hit is the one that owns the ability.
          const xpReduceAmount = player.downed || player.dead
            ? 0
            : abilities.reduce((sum, a) => (a.kind === 'damageReductionForXp' ? sum + a.amount : sum), 0);
          if (!reductionQueued && xpReduceAmount > 0
              && (player.xp ?? 0) >= 1 && kevlar.damage > 0) {
            reductionQueued = true;
            newLeadingHp = baseLeadingHp;
            state = queueXpDamageReductionPrompt(state, seat, kevlar.damage, xpReduceAmount, leadingIsPartner);
          }
          // CH-049 Albert Wesker L1: -10 per card in hand, also a CHOICE.
          const weskerAbility = abilities.find(a => a.kind === 'exploreDamageReductionPerHandCard') as
            { amount: number } | undefined;
          if (!reductionQueued && weskerAbility !== undefined && kevlar.damage > 0) {
            const weskerAmount = weskerAbility.amount * handAfter.length;
            if (weskerAmount > 0) {
              reductionQueued = true;
              newLeadingHp = baseLeadingHp;
              state = queueWeskerReductionPrompt(state, seat, kevlar.damage, weskerAmount, leadingIsPartner);
            }
          }
          // B4M-CH-007 Chris L1: once-per-round -10 for an Ammo x10, also a CHOICE.
          if (!reductionQueued && chrisL1Amount > 0 && kevlar.damage > 0) {
            reductionQueued = true;
            newLeadingHp = baseLeadingHp;
            state = queueChrisL1ReductionPrompt(state, seat, kevlar.damage, chrisL1Amount, leadingIsPartner);
          }
          // b4m-ch-014 Leon L2: once-per-round -20 for 10 self-Damage.
          if (!reductionQueued && leonL2Reduction.reduce > 0 && kevlar.damage > 0) {
            reductionQueued = true;
            newLeadingHp = baseLeadingHp;
            state = queueLeonL2ReductionPrompt(state, seat, kevlar.damage, leonL2Reduction.reduce, leonL2Reduction.selfDamage, leadingIsPartner);
          }
          // B4M-CH-005 Jill Valentine L2: the multi-explore equivalent of the
          // single-explore hold - the leading Character stays at her
          // pre-damage Health and the Trash-1-card-to-negate prompt is queued.
          // The barrel/trap damage that follows applies independently.
          if (!leadingIsPartner && handAfter.length > 0 && abilities.some(a => a.kind === 'trashCardToNegateDamage')) {
            const appliedLoss = baseLeadingHp - newLeadingHp;
            if (appliedLoss > 0) {
              newLeadingHp = baseLeadingHp;
              state = queueJillNegatePrompt(state, seat, appliedLoss, handAfter);
            }
          }
          for (const { id, def } of undefeatedEntries) {
            if (negatedIds.has(id)) continue;
            for (const e of def.infectedEffects ?? []) {
              if (e.kind === 'onNotDefeatedInfectionIncrease') {
                drawInfectionsFor(infectedEffectSeat(), e.amount + e.perLevel * player.level);
                zombieBAffected.push(infectedEffectSeat());
              } else if (e.kind === 'onNotDefeatedAttachCounter') {
                // Unofficial Expansion: EX-006 / EX-008 attach a Poison counter.
                state = attachCounterToSeat(state, infectedEffectSeat(), e.counterCardId);
              }
            }
          }
          b4mDamageLanded = kevlar.damage > 0;
        }
        // MA-038 Explosive Barrel / MA-056o / MA-057o traps / BFMM-003 Viral Gas Cloud.
        for (const id of barrelIds) {
          if (damage >= 80) {
            const ric = applyRicardoDamage(state, seat, player.hp, 30);
            state = ric.state;
            const newHp = ric.hp;
            state = { ...state, seats: state.seats.map(x => (x.seat === seat ? { ...x, hp: newHp } : x)) };
          } else {
            exploresLeftAfter += 1;
          }
        }
        // Trap damage lands on the LEADER on top of the fight result. Track it
        // cumulatively (several traps in one batch) and fold it back into
        // newLeadingHp — the seat is rebuilt below from that value, so damage
        // only written to `state.seats` would be silently restored.
        let trapHp: number | undefined;
        for (const id of trapIds) {
          const trapDef = cardDef(state, id);
          if (trapDef === undefined) continue;
          const playAreaTypes = playAreaAfter.map(pid => cardDef(state, pid)?.type ?? '');
          const actionCount = playAreaAfter.filter(pid => cardDef(state, pid)?.type === 'action').length;
          const trapDamage = outbreakTrapDamage(trapDef, playAreaTypes, actionCount);
          if (trapDamage > 0) {
            // MA-054o Kevlar Jacket is a CHOICE, not an auto-consume: the hit
            // is held behind the prompt and settled on the live state.
            const kevlarTrap = holdKevlarDamage(state, seat, trapDamage, leadingIsPartner);
            state = kevlarTrap.state;
            if (kevlarTrap.damage > 0) {
              const ric = applyRicardoDamage(state, seat, trapHp ?? newLeadingHp, kevlarTrap.damage);
              state = ric.state;
              const damagedHp = ric.hp;
              trapHp = damagedHp;
              // The partner-led case folds into partnerHp below, so only the
              // main character's seat may be written here.
              if (!leadingIsPartner) {
                state = { ...state, seats: state.seats.map(x => (x.seat === seat ? { ...x, hp: damagedHp } : x)) };
              }
            }
          }
        }
        // Back For More event damage (MA-088/094 leader hit, MA-090/091 every /
        // random Character). The leader's share folds into newLeadingHp so the
        // down/flip handling below sees it; other Characters take it directly.
        if (eventAllCharacterDamage > 0 || eventRandomCharacterDamage > 0) {
          const eventDamageBySeat = new Map<number, number>();
          if (eventAllCharacterDamage > 0) {
            for (const s of state.seats) {
              if (s.dead) continue;
              eventDamageBySeat.set(s.seat, (eventDamageBySeat.get(s.seat) ?? 0) + eventAllCharacterDamage);
            }
          }
          if (eventRandomCharacterDamage > 0) {
            const living = state.seats.filter(s => !s.dead);
            if (living.length > 0) {
              const pick = nextInt(makeRng(currentRng), living.length);
              currentRng = pick.rng.s;
              const chosen = living[pick.value]?.seat;
              if (chosen !== undefined) {
                eventDamageBySeat.set(chosen, (eventDamageBySeat.get(chosen) ?? 0) + eventRandomCharacterDamage);
              }
            }
          }
          for (const [targetSeat, amount] of eventDamageBySeat) {
            if (amount <= 0) continue;
            if (targetSeat === seat) {
              eventSelfDamage += amount;
              continue;
            }
            state = dealDamageToCharacter(state, targetSeat, amount);
          }
        }
        if (eventSelfDamage > 0) {
          const kevlarEv = holdKevlarDamage(state, seat, eventSelfDamage, leadingIsPartner);
          state = kevlarEv.state;
          if (kevlarEv.damage > 0) {
            const ric = applyRicardoDamage(state, seat, trapHp ?? newLeadingHp, kevlarEv.damage);
            state = ric.state;
            const damagedHp = ric.hp;
            trapHp = damagedHp;
            if (!leadingIsPartner) {
              state = { ...state, seats: state.seats.map(x => (x.seat === seat ? { ...x, hp: damagedHp } : x)) };
            }
          }
        }
        if (trapHp !== undefined) newLeadingHp = trapHp;

        // ---- Card disposition ----
        // cu-006 Ashley L1: Damage dealt to her Partner is split with her.
        let newHp = leadingIsPartner ? player.hp : newLeadingHp;
        if (leadingIsPartner && newLeadingHp < leadingStartHp) {
          const split = splitPartnerDamage(characterAbilities(state, seat), leadingStartHp - newLeadingHp);
          newLeadingHp = Math.max(leadingStartHp - split.partnerDamage, 0);
          if (split.mainDamage > 0) {
            const ric = applyRicardoDamage(state, seat, player.hp, split.mainDamage);
            state = ric.state;
            newHp = ric.hp;
          }
        }
        const partnerDied = leadingIsPartner && newLeadingHp <= 0;
        const afterPartnerDeath = partnerDied ? removePartnerSkill(state, seat) : state;
        // Non-Infected reveals get a take/bottom choice; MA-039/072 extras shuffle back.
        const nonInfectedPrompts: Prompt[] = nonInfectedIds.map((id, i) => ({
          id: `p${state.prompts.length + outcomePrompts.length + i + 1}`,
          seat,
          text: cardDef(state, id)?.text ?? '',
          options: ['Take', 'Send to bottom of Mansion'],
          payload: { kind: 'takeOrBottom', instanceId: id },
        }));
        // EV-001 Zombie Grab: the multi-explore equivalent of the
        // single-explore event branch. Options read handAfter /
        // discardAfterExplosives (the explore moved the used weapon to the
        // play area); the card parks in limbo until the choice is answered
        // and is shuffled back into the Mansion by the zombieGrab resolver.
        const zombieGrabPrompts: Prompt[] = zombieGrabIds.map((id, i) => ({
          id: `p${state.prompts.length + outcomePrompts.length + nonInfectedIds.length + i + 1}`,
          seat,
          text: cardDef(state, id)?.text ?? '',
          options: [
            ...[...handAfter, ...discardAfterExplosives].filter(wid => cardDef(state, wid)?.type === 'weapon'),
            'Take 20 damage',
          ],
          payload: { kind: 'zombieGrab', amount: '20', instanceId: id },
        }));
        let chrisL2Candidate: string | undefined;
        for (const id of undefeatedEntries.map(e => e.id)) {
          // Final Battle BOSSes that returned to the Countdown Area stay there.
          if ((state.b4mCountdown ?? []).some(entry => entry.instanceId === id)) continue;
          const def = cardDef(state, id);
          const effects = def?.infectedEffects ?? [];
          // B4M-CH-008 Chris L2: once per round, the first not-defeated Infected
          // on his own turn may go on TOP of the Mansion. A CHOICE, so mark it
          // used and let the normal disposition stand; chrisL2TopChoose moves it.
          if (chrisL2TopOfMansion(state, seat)) {
            state = markChrisL2TopUsed(state, seat);
            chrisL2Candidate = id;
          }
          // MA-078 shuffles ITSELF back inside applyMercenariesNotDefeatedEffects
          // (it sets infectedShuffledBack), so the disposition pass must leave it
          // alone — otherwise the same instance is added to the deck twice.
          const selfShuffles = effects.some(
            e => e.kind === 'onNotDefeatedMoveHighestDecorationAttachedToBottomThenShuffle',
          );
          const shuffles = effects.some(
            e => e.kind === 'shuffleBackIfNotDefeated' || e.kind === 'onNotDefeatedGainAmmoAndShuffle',
          );
          const insertEffect = effects.find(e => e.kind === 'onNotDefeatedInsertIntoMansionAt');
          if (selfShuffles) {
            // handled by the not-defeated effect hook below
          } else if (insertEffect !== undefined && insertEffect.kind === 'onNotDefeatedInsertIntoMansionAt') {
            const inserted = insertAt({ deck: mDeck }, id, insertEffect.position);
            mDeck = inserted.deck;
          } else if (shuffles) {
            const shuffled = shuffleBack({ deck: mDeck }, id, rngShuffle);
            mDeck = shuffled.deck;
          } else {
            const bottomed = sendToBottom({ deck: mDeck }, id);
            mDeck = bottomed.deck;
          }
        }
        for (const id of shuffleBackIds) {
          const shuffled = shuffleBack({ deck: mDeck }, id, rngShuffle);
          mDeck = shuffled.deck;
        }
        // ---- Defeat / not-defeated effect hooks (per card) ----
        let fxState: GameState = {
          ...afterPartnerDeath,
          removed: [
            ...removedIds,
            ...reaperTrashed.filter(id => !removedIds.includes(id)),
            // JM-001 Jake Muller L1.
            ...jakeTrashed.filter(id => !removedIds.includes(id)),
            // Alliance Partner Modification (3) PARTNER DEATH: a Partner at ≤0
            // HP is removed from the game permanently and ALL cards attached to
            // it are trashed. Without this the attached cards simply vanished
            // from the player state while still sitting in `state.cards`.
            ...(partnerDied ? partnerAttached.filter(id => !removedIds.includes(id)) : []),
          ],
          mansionDeck: mDeck,
        };
        const defeatFxPrompts: Prompt[] = [];
        // b4m-ch-023 Carla L1: removed Infected never resolve their on-defeat
        // effects (none of their Abilities activate).
        const carlaRemovedSet = carlaRemoveMulti
          ? new Set<string>([...defeatedIds, ...chainAttachedIds])
          : new Set<string>();
        // B4M-CH-008 Chris L2: offer the "put it on top" choice for the recorded
        // survivor (only if it actually reached the Mansion deck).
        if (chrisL2Candidate !== undefined && mDeck.includes(chrisL2Candidate)) {
          defeatFxPrompts.push({
            id: `chrisL2-${seat}-${chrisL2Candidate}-v${state.version}`,
            seat,
            text: 'Chris Redfield L2: put this Infected on top of the Mansion?',
            options: ['Put on top', 'Leave it'],
            payload: { kind: 'chrisL2TopChoose', instanceId: chrisL2Candidate },
          });
        }
        // B4M "when not Defeated" effects that hit the exploring Character are
        // applied to the rebuilt seat below, so accumulate them here.
        let explorerNotDefeatedSelfDamage = 0;
        for (const { id, def } of infectedEntries) {
          const ctx = { seat, revealedInstanceId: id, revealedDef: def, weapons, handAfter, attachedInfectedCount: player.attached.length, characterXp: player.xp ?? 0 };
          if (defeated && !carlaRemovedSet.has(id)) {
            // B4M-WE-008 Assault Rifle FST: the first time this seat Defeats
            // an Infected this turn while using it, +amount Gold this turn.
            const goldFx = weapons.reduce((sum, wid) => {
              const wdef = cardDef(state, wid);
              return sum + (wdef?.weaponEffects ?? []).reduce(
                (inner, e) => inner + (e.kind === 'onDefeatGainGoldThisTurn' ? e.amount : 0), 0);
            }, 0) + b4mCampaignDefeatGold(state, seat);
            if (goldFx > 0) {
              const gp = fxState.seats[seat];
              if (gp !== undefined && gp.b4mOnDefeatGoldTurn !== state.turnNumber) {
                fxState = {
                  ...fxState,
                  seats: fxState.seats.map(x => (x.seat === seat
                    ? { ...x, turnGold: x.turnGold + goldFx, b4mOnDefeatGoldTurn: state.turnNumber }
                    : x)),
                };
              }
            }
            const r = applyMercenariesDefeatEffects(fxState, ctx);
            fxState = r.state;
            defeatFxPrompts.push(...r.prompts);
            const rn = applyNightmareDefeatEffects(fxState, { seat, revealedInstanceId: id, revealedDef: def, weapons });
            fxState = rn.state;
            defeatFxPrompts.push(...rn.prompts);
            // Custom card line: CI-009 shuffles a fresh copy of the named Ooze
            // into the Mansion when it is defeated.
            if (!carlaRemovedSet.has(id) && !negatedIds.has(id)) {
              for (const e of def.infectedEffects ?? []) {
                if (e.kind === 'onDefeatShuffleCardIntoMansion') {
                  fxState = shuffleCopyIntoMansion(fxState, e.cardId);
                } else if (e.kind === 'onDefeatGainKeyItem') {
                  // B4M-MA-009/061: Gain 1 "Key Item" from outside the Game.
                  fxState = b4mGainKeyItemFromOutside(fxState, seat);
                } else if (e.kind === 'onDefeatShuffleResourcePile') {
                  // B4M-MA-010: "you can shuffle a Resource Pile". The choice is
                  // auto-resolved to a random non-trivial pile (documented
                  // approximation; bots/previews need no prompt).
                  fxState = b4mShuffleRandomResourcePile(fxState);
                }
              }
            }
          } else {
            const r = applyMercenariesNotDefeatedEffects(fxState, ctx);
            fxState = r.state;
            explorerNotDefeatedSelfDamage += r.explorerSelfDamage ?? 0;
            defeatFxPrompts.push(...r.prompts);
            // MA-078 (Red Executioner) already shuffled ITSELF back into the
            // Mansion inside the effect and returned the updated deck; doing it
            // again here appended a second copy of the same instance.
            const rn = applyNightmareNotDefeatedEffects(fxState, { seat, revealedInstanceId: id, revealedDef: def, weapons });
            fxState = rn.state;
            defeatFxPrompts.push(...rn.prompts);
          }
        }
        // AM-006 Ammo x20: at least one Infected was defeated by this explore.
        // Raised once, after the per-card loop — the prompt id keys on the
        // Ammunition instance, so one per defeated Infected would collide.
        if (defeatedEntries.length > 0) {
          const am006Prompt = ammoUpgradePrompt(state, seat);
          if (am006Prompt !== undefined) defeatFxPrompts.push(am006Prompt);
        }
        // CI-001 Oscar: when the batch is not defeated he tramples the
        // exploring Character, trashing the highest-Damage Weapon(s) they used.
        const oscarTrample = !defeated && undefeatedEntries.some(({ id, def }) =>
          !negatedIds.has(id) && (def.infectedEffects ?? []).some(e => e.kind === 'onNotDefeatedTrashHighestDamageUsedWeapons'));
        // Fold "when not Defeated" damage aimed at the exploring Character into
        // the combat outcome; the seat is rebuilt from `newHp` below.
        if (!defeated && explorerNotDefeatedSelfDamage > 0) {
          newHp = Math.max(newHp - explorerNotDefeatedSelfDamage, 0);
        }
        mDeck = fxState.mansionDeck;

        // The not-defeated effects ran on the PRE-explore seat. MA-078 moves the
        // highest-Decoration trophy to the Mansion bottom, which drops it from
        // the Combo Pile AND loses its Decoration Reward. newPlayer is built from
        // the pre-explore seat below, so carry the live attached list forward —
        // otherwise the trophy is both in the Mansion and still attached.
        const liveSeat = fxState.seats[seat] as PlayerState | undefined;
        const preExploreAttached = (state.seats[seat] as PlayerState).attached;
        const attachedBase = liveSeat?.attached ?? preExploreAttached;
        // decorationDelta(A, A) is 0, so this is a no-op when nothing moved.
        decorations += decorationDelta(state, preExploreAttached, attachedBase);

        // Downed handling for a surviving leader.
        let handOut: readonly string[] = handAfter;
        // JM-001 Jake Muller L1: the trashed ids leave the Discard Pile.
        const discardAfterJake = discardAfterExplosives.filter(id => !jakeTrashed.includes(id));
        let discardOut: readonly string[] = discardAfterJake;
        let inventoryOut: readonly string[] = player.inventory;
        // A mid-Explore effect (LO-003/LO-019 Key-Item replacement, triggered
        // when a Mansion draw Reveals the next Location) can Down the exploring
        // Character before this block runs. `dealDamageToCharacter` has already
        // merged its hand/discard into its Inventory; flipping again from the
        // pre-Explore snapshot would duplicate every one of its cards. Adopt the
        // live zones instead, keeping only cards gained during this Explore.
        if (liveSeat !== undefined && !defeated && (liveSeat.downed || liveSeat.dead)) {
          const spent = new Set([...playAreaAfter, ...removedAfter, ...jakeTrashed, ...reaperTrashed]);
          inventoryOut = [
            ...liveSeat.inventory.filter(id => !spent.has(id)),
            ...[...handAfter, ...discardAfterJake].filter(id => !liveSeat.inventory.includes(id)),
          ];
          handOut = [];
          discardOut = [];
          downed = liveSeat.downed;
          newHp = liveSeat.hp;
        } else if (newHp <= 0 && !defeated) {
          const resuscitateHolders = state.seats.filter(s => !s.dead &&
            [...s.hand, ...s.playArea].some(pid => state.cards[pid]?.cardId === 'ac-050'));
          if (resuscitateHolders.length > 0) {
            resuscitatePending = true;
            for (const s of resuscitateHolders) {
              resuscitatePrompts.push({
                id: `resuscitate-${s.seat}-${state.version}`,
                seat: s.seat,
                text: `${player.name} would be reduced to 0 Health. Trash Resuscitate to set their Health to 10 instead?`,
                options: [...s.hand.filter(pid => state.cards[pid]?.cardId === 'ac-050'), ...s.playArea.filter(pid => state.cards[pid]?.cardId === 'ac-050'), 'Decline'],
                payload: { kind: 'resuscitate', targetSeat: String(seat) },
              });
            }
          } else {
            const flipResult = flipDown(
              {
                hp: newHp,
                maxHp: player.maxHp,
                decorations,
                level,
                downed: false,
                dead: false,
                hand: handAfter,
                discard: discardAfterJake,
                inventory: player.inventory,
              },
              rngShuffle,
            );
            downed = flipResult.downed;
            handOut = flipResult.hand;
            discardOut = flipResult.discard;
            inventoryOut = flipResult.inventory;
          }
        }

        // "When not Defeated" effects can also change the exploring seat's zones
        // or next-turn Action cap. `newPlayer` is rebuilt from the pre-explore
        // snapshot, so carry those deltas forward: anything in the live seat's
        // hand/discard that was not in any pre-explore zone is an effect gain,
        // and anything dropped from Inventory was trashed by an effect.
        if (liveSeat !== undefined) {
          const preZones = new Set<string>([
            ...player.hand, ...player.discard, ...player.inventory, ...player.playArea,
          ]);
          const gainedHand = liveSeat.hand.filter(id => !preZones.has(id));
          const gainedDiscard = liveSeat.discard.filter(id => !preZones.has(id));
          if (gainedHand.length > 0) handOut = [...handOut, ...gainedHand];
          if (gainedDiscard.length > 0) discardOut = [...discardOut, ...gainedDiscard];
          const liveInv = new Set(liveSeat.inventory);
          inventoryOut = inventoryOut.filter(id => liveInv.has(id) || !player.inventory.includes(id));
        }
        const newPlayer: PlayerState = applyNightmareGains({
          ...player,
          // MA-048 can randomly target the exploring seat; the lock is armed on
          // the live seat after the not-defeated effects, so carry it forward.
          ...(liveSeat?.b4mNoWeaponCardsNextTurn === true ? { b4mNoWeaponCardsNextTurn: true } : {}),
          ...(liveSeat?.actionsCapNextTurn !== undefined
            ? { actionsCapNextTurn: liveSeat.actionsCapNextTurn }
            : {}),
          hand: handOut,
          playArea: [...playAreaAfter, ...b4mPlayAreaEventIds],
          discard: discardOut,
          inventory: inventoryOut,
          exploresLeft: exploresLeftAfter + (nemesisPursuit ? 1 : 0),
          turnAmmo: turnAmmoAfter,
          turnGold: turnGoldAfter + b4mEventGold,
          buysLeft: player.buysLeft + b4mEventBuys,
          weaponDamageBonusThisTurn: player.weaponDamageBonusThisTurn + b4mEventDamageBonus,
          mustExplore: nemesisPursuit ? true : false,
          decorations,
          level,
          xp,
          pendingSkillEffects: undefined,
          pendingBackstab: undefined,
          attached: [
            ...attachedBase,
            ...defeatedIds,
            ...chainAttachedIds,
          ],
          // EX-006/EX-008 may have attached a Poison counter since `player` was
          // read — carry the live value forward.
          counters: (state.seats[seat] as PlayerState).counters,
          partnerAttached,
          infectionCards: infectionBySeat.get(seat) ?? player.infectionCards ?? [],
          hp: Math.min((resuscitatePending ? 10 : newHp) + onDefeatHeal, player.maxHp),
          ...(leadingIsPartner ? { partnerHp: newLeadingHp } : {}),
          ...(partnerDied
            ? {
                partnerInstanceId: undefined,
                partnerAttached: undefined,
                partnerLeading: undefined,
                partnerSkillId: undefined,
                // The Partner is gone, so its Health goes with it - leaving
                // partnerHp at 0 would leave stale state on the seat.
                partnerHp: undefined,
                partnerMaxHp: undefined,
              }
            : {}),
          downed,
          ...(liveSeat !== undefined && liveSeat.dead ? { dead: true } : {}),
          // Low on Ammo: pistols used for free (0 ammo cost) are trashed at end of turn
          trashAtEndOfTurn: lowOnAmmoFree
            ? [...(player.trashAtEndOfTurn ?? []), ...weapons.filter(id => {
                const wDef = cardDef(state, id);
                return wDef?.type === 'weapon' && (wDef.weaponTags ?? []).includes('pistol');
              })]
            : player.trashAtEndOfTurn,
        });
        // MA-092 "Gain 1 copy" lands in the discard. newPlayer was built before
        // these gains, so carry the gained copies into the exploring seat's
        // discard — otherwise they stay registered but in no zone.
        const gainedDiscardIds: string[] = [];
        for (const g of revealGains) {
          const r = gainCopyTracked(fxState, g.seat, g.cardId);
          fxState = r.state;
          if (g.seat === seat) gainedDiscardIds.push(...r.ids);
        }
        const gainedBase: PlayerState = gainedDiscardIds.length > 0
          ? { ...newPlayer, discard: [...newPlayer.discard, ...gainedDiscardIds] }
          : newPlayer;
        // MA-092 Enhanced C-Virus was already folded into `player` before the
        // battle (heal + attach), so the rebuilt seat carries it.
        const finalPlayer: PlayerState = gainedBase;
        const zombieBPromptsOut = zombieBAffected.flatMap(seatIdx => zombieBPrompts(fxState, seatIdx, fxState.version));
        const result: GameState = {
          ...fxState,
          ...nextBase,
          seats: fxState.seats.map(s => (s.seat === seat ? finalPlayer : { ...s, infectionCards: infectionBySeat.get(s.seat) ?? s.infectionCards ?? [] })),
          mansionDeck: mDeck,
          rngState: fxState.rngState,
          ...(!defeated && multi.combinedAttack > 0 ? { infectedDamageThisRound: true } : {}),
          prompts: [...fxState.prompts, ...outcomePrompts, ...defeatFxPrompts, ...nonInfectedPrompts, ...zombieGrabPrompts, ...resuscitatePrompts, ...zombieBPromptsOut, ...mercFx.prompts, ...b4mEventPrompts],
          ...(resuscitatePending ? { pendingResuscitate: { seat } } : {}),
          ...(state.infectionDeck !== undefined ? { infectionDeck: outbreakDeck } : {}),
        };
        // Custom card line: CI-003's 10x Ammo and CI-001's trample both land on
        // the FINAL seat — the rebuilt one would drop them.
        let out = result;
        // CS-007 Defense Lv.1 was folded into this hit's reduction above; latch
        // its once-per-turn window now that Damage actually landed.
        if (!defeated && b4mDamageLanded) out = b4mCampaignMarkDefenseUsed(out, seat);
        if (saddlerAmmoGrant > 0) {
          for (const s of out.seats) {
            if (!s.dead) out = gainAmmoCard(out, s.seat, saddlerAmmoGrant);
          }
        }
        if (oscarTrample) out = trashHighestDamageUsedWeapons(out, weapons);
        // MA-098 / MA-021 Combo Bonus joins the Team's Combo Pile on reveal.
        if (mercFx.comboIds.length > 0) out = b4mMercenaryAddToCombo(out, seat, mercFx.comboIds);
        // Premier Time Bonus: "Players gain N extra turns" automatically.
        if (mercFx.turnsAdded > 0) out = b4mMercenaryAddTurns(out, mercFx.turnsAdded);
        // One-shot prompt answers (Co-Op allocation / MA-037CM weapon choice)
        // are consumed by this resolved Explore — clear them so they do not
        // leak into the next one. A re-parked Explore keeps them.
        const exploreStillParked = out.b4mAssistAsk !== undefined
          || out.b4mAllocationAsk !== undefined
          || out.b4mZeroWeaponAsk !== undefined
          || out.b4mCvirusAsk !== undefined
          || out.b4mCvirusTrashAsk !== undefined
          || out.b4mJakeGoldAsk !== undefined
          || out.b4mAdaPeekAsk !== undefined
          || out.b4mCarlaAsk !== undefined
          || out.b4mExplosiveAsk !== undefined
          || out.b4mGuessAsk !== undefined
          || out.b4mFlashGrenadeAsk !== undefined
          || out.b4mRevealDirectionAsk !== undefined
          || out.ashleyAsk !== undefined
          || out.davidKnifeAsk !== undefined
          || out.exploreChoiceAsk !== undefined;
        if (!exploreStillParked) {
          if (out.seats[seat]?.b4mAllocationChoice !== undefined) {
            out = { ...out, seats: out.seats.map(s => (s.seat === seat ? { ...s, b4mAllocationChoice: undefined } : s)) };
          }
          if (out.seats[seat]?.b4mAllocationPending === true) {
            out = { ...out, seats: out.seats.map(s => (s.seat === seat ? { ...s, b4mAllocationPending: undefined } : s)) };
          }
          if (out.seats[seat]?.b4mZeroWeaponChoice !== undefined) {
            out = { ...out, seats: out.seats.map(s => (s.seat === seat ? { ...s, b4mZeroWeaponChoice: undefined } : s)) };
          }
          // CE-008 Low on Ammo: the answer lasts for exactly one Explore.
          if (out.seats[seat]?.lowOnAmmoChoice !== undefined) {
            out = { ...out, seats: out.seats.map(s => (s.seat === seat ? { ...s, lowOnAmmoChoice: undefined } : s)) };
          }
          if (out.seats[seat]?.b4mCvirusTargetSeat !== undefined) {
            out = { ...out, seats: out.seats.map(s => (s.seat === seat ? { ...s, b4mCvirusTargetSeat: undefined } : s)) };
          }
          if (out.seats[seat]?.b4mCvirusTrashPending === true) {
            out = { ...out, seats: out.seats.map(s => (s.seat === seat ? { ...s, b4mCvirusTrashPending: undefined } : s)) };
          }
          if (out.seats[seat]?.b4mJakeGoldPending === true) {
            out = { ...out, seats: out.seats.map(s => (s.seat === seat ? { ...s, b4mJakeGoldPending: undefined } : s)) };
          }
          if (out.seats[seat]?.b4mAdaPeekPending === true) {
            out = { ...out, seats: out.seats.map(s => (s.seat === seat ? { ...s, b4mAdaPeekPending: undefined } : s)) };
          }
          if (out.seats[seat]?.b4mCarlaRemoveTargetSeat !== undefined) {
            out = { ...out, seats: out.seats.map(s => (s.seat === seat ? { ...s, b4mCarlaRemoveTargetSeat: undefined } : s)) };
          }
        }
        // B4M-CH-007 Chris L1's once-per-round -10 / Ammo x10 is a CHOICE now:
        // offered at the damage site and settled by the `chrisL1DamageReduction`
        // resolver (which consumes the round latch and pays the Ammo).
        // b4m-ch-023 Carla L1: remove every Infected the pre-defeat choice covered
        // from the game (never attached as trophies) and deal her Damage.
        if (carlaRemoveMulti && carlaRemoveSeatMulti !== undefined && carlaAbilityMulti !== undefined) {
          const ids = [...defeatedIds, ...chainAttachedIds];
          const cards = { ...out.cards };
          for (const id of ids) {
            if (cards[id] !== undefined) {
              cards[id] = { ...cards[id]!, location: { zone: 'removed', index: 0, seat } };
            }
          }
          out = {
            ...out,
            cards,
            removed: [...out.removed.filter(id => !ids.includes(id)), ...ids],
          };
          out = settleHeldDamageLoss(
            out,
            carlaRemoveSeatMulti,
            carlaAbilityMulti.kind === 'removeDefeatedInfectedFromGameForDamage' ? carlaAbilityMulti.amount : 10,
            false,
          );
        }
        return out;
      }






      // Mercenaries: explore-time "can" Skills declared this turn. Their damage
      // is added to this explore; the declarations are consumed afterwards.
      let pendingSkillDamage = 0;
      for (const pe of player.pendingSkillEffects ?? []) {
        if (pe.kind === 'giantKillingPlusDamage' && (revealedDef?.hp ?? 0) >= 40) {
          pendingSkillDamage += pe.amount;
        } else if (pe.kind === 'giantKillingAllWeaponsPlusDamage' && (revealedDef?.hp ?? 0) >= 40) {
          pendingSkillDamage += pe.amount * weapons.length;
        } else if (pe.kind === 'reversalBonusPerCharacterDamage') {
          pendingSkillDamage += Math.max(player.maxHp - player.hp, 0);
        } else if (pe.kind === 'removeXpForWeaponDamage') {
          pendingSkillDamage += pe.amount * 10;
        }
      }

      // MA-037 Guardian of Insanity: on reveal, each character takes 10 damage.
      // MA-031 Proto Tyrant: on reveal, non-exploring chars with 50+ HP take 40.
      // SK-008 Luck LV.2 can negate either for the seats that armed it.
      let revealHpDelta: Record<number, number> = {};
      if (revealedDef?.id === 'ma-037') {
        for (const s of state.seats) {
          // cu-004 Ashley L2: immune to this Infected's effects this turn.
          if (ashleyImmuneToInfected(state, s.seat, revealedDef.id)) continue;
          const neg = consumeNegateDamage(state, s.seat);
          state = neg.state;
          if (neg.negated) continue;
          state = dealRevealAoeDamage(state, s.seat, 10);
        }
      }
      if (revealedDef?.id === 'ma-031') {
        for (const s of state.seats) {
          if (s.seat === seat || (s.hp ?? 0) < 50) continue;
          const neg = consumeNegateDamage(state, s.seat);
          state = neg.state;
          if (neg.negated) continue;
          state = dealRevealAoeDamage(state, s.seat, 40);
          // JM-001 Jake Muller L1: MA-031's 40 Damage is a qualifying hit.
          // (A held HUNK seat never carries Jake — different Main Characters.)
          state = applyTrashTopFromDiscardOnBigHit(state, s.seat, 40);
        }
      }

      // Mercenaries: the Toughness LV.1/LV.3 reaction (negate/redirect this
      // Infected's effects) is consumed once, here, before any of the Infected's
      // reveal/defeat effects are applied.
      const infectedReaction = consumeInfectedEffectReaction(state, seat);
      state = infectedReaction.state;
      // cu-004 Ashley L2: an Infected type she sent to the bottom this turn
      // has no effects against her for the rest of this turn — the same
      // negation the Toughness reaction applies.
      const infectedEffectNegated = infectedReaction.negated
        || (revealedDef !== undefined && ashleyImmuneToInfected(state, seat, revealedDef.id));
      const infectedEffectRedirectSeat = infectedReaction.redirectSeat;

      // MA-037CM preview: stop before the battle math so the caller can park the
      // Explore for the weapon choice (single-card Explore path).
      if (state.b4mZeroWeaponPreviewMode === true
        && weapons.length > 1
        && revealedDef?.id === 'b4m-ma-037cm') {
        return { ...state, b4mZeroWeaponPreview: { weapons: [...weapons] } };
      }
      // MA-092 preview: stop before the Event's attach/heal branch.
      if (state.b4mCvirusPreviewMode === true && revealedDef?.id === 'b4m-ma-092') {
        return { ...state, b4mCvirusPreview: { seats: state.seats.map(s => s.seat) } };
      }

      // Mercenaries: on-reveal infected effects (MA-076/080/081/083/084/085/086/
      // 089/091/092). Combat-affecting ones are applied by resolveExplore.
      const mercCtx = {
        seat,
        revealedInstanceId,
        revealedDef: revealedDef as CardDef,
        weapons,
        handAfter,
        attachedInfectedCount: player.attached.length,
        characterXp: player.xp ?? 0,
        zeroWeaponChoice: (state.seats[seat] as PlayerState | undefined)?.b4mZeroWeaponChoice,
      };
      const revealFx = (revealedDef === undefined || infectedEffectNegated)
        ? { state, prompts: [] as Prompt[], zeroDamageWeaponIds: [] as string[], gains: [] as Array<{ readonly seat: number; readonly cardId: string }>, shuffledIntoMansion: [] as string[] }
        : applyMercenariesRevealEffects(state, mercCtx);
      state = revealFx.state;
      const revealGains = revealFx.gains;
      if (revealFx.prompts.length > 0) {
        state = { ...state, prompts: [...state.prompts, ...revealFx.prompts] };
      }
      // MA-020 / MA-049 remove Resource cards from the game on reveal. The
      // outcome branches below rebuild `removed` from `removedAfter`, so fold
      // the newly removed cards in here.
      {
        const revealRemoved = state.removed.filter(id => !removedAfter.includes(id));
        if (revealRemoved.length > 0) removedAfter = [...removedAfter, ...revealRemoved];
      }

      // Nightmare: on-reveal infected effects (MA-061 Militia Rocket Launcher,
      // MA-068 Hunter).
      const nightmareRevealFx = infectedEffectNegated
        ? { state, prompts: [] as Prompt[] }
        : applyNightmareRevealEffects(state, { seat, revealedInstanceId, revealedDef: revealedDef as CardDef, weapons });
      state = nightmareRevealFx.state;
      // Re-read the exploring seat: reveal effects may have changed its Health
      // or max Health (MA-061 / MA-068), and the branches below must not
      // overwrite those with the pre-reveal snapshot.
      player = refreshPlayer();
      if (nightmareRevealFx.prompts.length > 0) {
        state = { ...state, prompts: [...state.prompts, ...nightmareRevealFx.prompts] };
      }

      // Outbreak: on-reveal infected effects (MA-045 Wasp, MA-048 Crimson Head,
      // MA-049 Reinforced Licker).
      const outbreakRevealFx = (revealedDef === undefined || infectedEffectNegated)
        ? { state, prompts: [] as Prompt[], zeroDamageWeaponIds: [] as string[], revealedHpBonus: 0, revealedAttackBonus: 0, movedToBottom: [] as string[] }
        : applyOutbreakRevealEffects(state, {
            seat,
            revealedInstanceId,
            revealedDef: revealedDef as CardDef,
            weapons,
            attached: player.attached,
          });
      state = outbreakRevealFx.state;
      if (outbreakRevealFx.prompts.length > 0) {
        state = { ...state, prompts: [...state.prompts, ...outbreakRevealFx.prompts] };
      }
      // Re-read the exploring seat: MA-045 can lower its Health.
      player = refreshPlayer();

      // Custom card line: CI-010 James Marcus — on reveal the exploring player
      // nominates a player who must spend their WHOLE Explore pool on their
      // next turn.
      if (revealedDef?.type === 'infected' && !infectedEffectNegated &&
          (revealedDef.infectedEffects ?? []).some(e => e.kind === 'onRevealChoosePlayerMustUseAllExploresNextTurn')) {
        state = {
          ...state,
          prompts: [...state.prompts, {
            id: `james-marcus-${seat}-${revealedInstanceId}-v${state.version}`,
            seat,
            text: 'James Marcus: choose a Player. That Player must use all their Explores in their next turn.',
            options: state.seats.filter(s => !s.dead && !s.downed).map(s => String(s.seat)),
            payload: { kind: 'jamesMarcusChoosePlayer' },
          }],
        };
      }

      // Custom card line: CI-003 Osmund Saddler (First Encounter) — each player
      // gains a 10x Ammo. Applied AFTER the explore's own seat updates, since
      // the rebuilt seat would otherwise drop the gained card.
      const saddlerAmmoGrant = revealedDef?.type === 'infected' && !infectedEffectNegated
        ? saddlerAmmoGrantPerPlayer(revealedDef)
        : 0;

      // TUA-001 Tyrant Ultimate Abyss: roll d6 on reveal for random effect.
      let tuaHpBonus = 0;
      let tuaDisabledWeaponType: string | undefined;
      if (revealedDef?.type === 'infected' && !infectedEffectNegated &&
          (revealedDef.infectedEffects ?? []).some(e => e.kind === 'onRevealRollD6ForEffect')) {
        const rollResult = tyrantUltimateAbyssRoll(state);
        tuaHpBonus = rollResult.hpBonus;
        tuaDisabledWeaponType = rollResult.disabledWeaponType;
        state = { ...state, rngState: rollResult.rngState };
        if (tuaDisabledWeaponType !== undefined) {
          state = {
            ...state,
            disabledWeaponTypesThisTurn: [...(state.disabledWeaponTypesThisTurn ?? []), tuaDisabledWeaponType],
          };
        }
      }

      const zeroDamageIds = [...revealFx.zeroDamageWeaponIds, ...outbreakRevealFx.zeroDamageWeaponIds];
      if (zeroDamageIds.length > 0) {
        const zero = new Set(zeroDamageIds);
        for (let i = 0; i < exploreWeapons.length; i++) {
          const wid = weapons[i];
          if (wid !== undefined && zero.has(wid)) {
            const w = exploreWeapons[i];
            if (w !== undefined) exploreWeapons[i] = { ...w, damage: 0, weaponEffects: [] };
          }
        }
      }
      // TUA-001: zero out weapons of the disabled type for this turn.
      if (tuaDisabledWeaponType !== undefined) {
        for (let i = 0; i < exploreWeapons.length; i++) {
          const wid = weapons[i];
          if (wid !== undefined) {
            const wdef = cardDef(state, wid);
            if ((wdef?.weaponTags ?? []).includes(tuaDisabledWeaponType as any)) {
              const w = exploreWeapons[i];
              if (w !== undefined) exploreWeapons[i] = { ...w, damage: 0, weaponEffects: [] };
            }
          }
        }
      }

      let mansionDeck = rev.mansion.deck;
      // MA-082: shuffle any Carla Spores stripped off the Players back in.
      for (const sid of revealFx.shuffledIntoMansion) {
        const r = shuffle(makeRng(currentRng), [...mansionDeck, sid]);
        currentRng = r.rng.s;
        mansionDeck = [...r.value];
      }
      // MA-054o Kevlar Jacket: the reveal handlers may have moved an attached
      // jacket to the bottom of the deck; fold those into the local pile.
      for (const id of outbreakRevealFx.movedToBottom) {
        if (!mansionDeck.includes(id)) mansionDeck = [...mansionDeck, id];
      }

      // Back For More on-Reveal area damage (MA-038CM/041/045/047). Dealt before
      // the battle resolves so the explore sees the reduced Health, through the
      // same Kevlar/Ricardo pipeline as the Outbreak traps.
      if (revealedDef?.type === 'infected' && !infectedEffectNegated) {
        const b4mFx = applyB4mRevealEffects(state, seat, revealedDef);
        state = b4mFx.state;
        const b4mSelf = state.seats[seat] as PlayerState;
        if (b4mFx.selfDamage > 0 && !b4mSelf.dead && !b4mSelf.downed) {
          // Kevlar Jacket is a CHOICE: hold the on-Reveal hit behind the
          // prompt instead of auto-consuming the jacket.
          const kevlarB4m = holdKevlarDamage(state, seat, b4mFx.selfDamage, false);
          state = kevlarB4m.state;
          if (kevlarB4m.damage > 0) {
            const ricB4m = applyRicardoDamage(state, seat, b4mSelf.hp, kevlarB4m.damage);
            state = ricB4m.state;
            state = { ...state, seats: state.seats.map(x => (x.seat === seat ? { ...x, hp: ricB4m.hp } : x)) };
          }
        }
        player = refreshPlayer();
      }

      if (revealedDef?.type === 'event' && revealedDef.id === 'ma-040') {
        // Laser Targeting Device: +1 Explore, remove card.
        const newPlayer: PlayerState = applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft: exploresLeft + 1, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false });
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
          removed: [...removedAfter, revealedInstanceId],
          mansionDeck,
          rngState: currentRng,
          prompts: state.prompts,
        };
      }
      if (revealedDef?.type === 'event' && revealedDef.id === 'ce-012') {
        // Disappearance: if any player has 10+ decorations, the player with
        // most decorations swaps their Main Character for another at random,
        // gains full HP, and keeps their deck. Otherwise shuffle back.
        const playersWith10Plus = state.seats.filter(s => s.decorations >= 10 && !s.dead);
        if (playersWith10Plus.length > 0) {
          // Find player with most decorations
          const targetPlayer = playersWith10Plus.reduce((max, s) => s.decorations > max.decorations ? s : max);
          // Get all character card IDs
          const characterIds = Object.values(state.cardDefs)
            .filter((c): c is CardDef => c.type === 'character' && c.set !== 'custom')
            .map(c => c.id);
          // Pick a random character different from current
          const currentCharId = state.cards[targetPlayer.characterInstanceId]?.cardId;
          const otherChars = characterIds.filter(id => id !== currentCharId);
          if (otherChars.length > 0) {
            const roll = nextInt(makeRng(currentRng), otherChars.length);
            const newCharId = otherChars[roll.value];
            if (newCharId !== undefined) {
              const newCharDef = state.cardDefs[newCharId];
              if (newCharDef !== undefined) {
                const newCharInstanceId = `${newCharId}#${targetPlayer.seat + 1}`;
                const newPlayerState: PlayerState = {
                  ...targetPlayer,
                  characterInstanceId: newCharInstanceId,
                  hp: newCharDef.maxHp ?? 100,
                  maxHp: newCharDef.maxHp ?? 100,
                };
                const newCards: Record<string, CardInstance> = {
                  ...state.cards,
                  [newCharInstanceId]: { instanceId: newCharInstanceId, cardId: newCharId, location: { zone: 'hand', index: 0 } },
                };
                return {
                  ...state,
                  ...nextBase,
                  seats: state.seats.map(s => (s.seat === targetPlayer.seat ? newPlayerState : s)),
                  cards: newCards,
                  removed: [...removedAfter, revealedInstanceId],
                  mansionDeck,
                  rngState: roll.rng.s,
                  prompts: state.prompts,
                };
              }
            }
          }
        }
        // No player has 10+ decorations or character swap failed: shuffle back
        const shuffled = shuffleBack({ deck: mansionDeck }, revealedInstanceId, (items) => {
          const r = shuffle(makeRng(currentRng), items);
          currentRng = r.rng.s;
          return r.value;
        });
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft: exploresLeft + grantedExplores, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false }) : s)),
          removed: removedAfter,
          mansionDeck: shuffled.deck,
          rngState: currentRng,
          prompts: state.prompts,
        };
      }
      if (revealedDef?.type === 'event' && revealedDef.id === 'ma-039') {
        // Collapsing Floor Traps: reveal next 2 mansion cards; battle any infected among them; shuffle non-infected back.
        const rev2 = drawMansion(mansionDeck, false);
        const secondId = rev2.revealedInstanceId;
        const secondDef = cardDef(state, secondId);
        mansionDeck = rev2.mansion.deck;
        // collect infected targets
        const targets = [];
        if (revealedDef && false) {}
        // Treat the two revealed cards; if either is infected, battle combined with current explore damage.
        const infectedTargets = [revealedDef, secondDef].filter(d => d?.type === 'infected');
        const exploreDmg = computeDamage({ weapons: exploreWeapons, ammo: ammoForEffects, bonusDamage: player.weaponDamageBonusThisTurn + abilityDamage + campaignDamage + starCrossedBonus + (player.firstExploreDamageBonus ?? 0) + pendingSkillDamage - mazeDamagePenalty(state, player.playArea.filter(id => cardDef(state, id)?.type === 'action').length) + (state.greenhouseDamageBonus?.seat === player.seat ? state.greenhouseDamageBonus.amount : 0), perWeaponBonusDamage: player.perWeaponDamageBonusThisTurn ?? 0, knifeUsesEarlierThisTurn: knifeWeaponsUsedThisTurn(state, seat), revealedInfectedHps: infectedTargets.map(d => d?.hp ?? 0) });
        // resolve combined battle
        const multiResult = resolveMultiExplore({
          damage: exploreDmg,
          infectedHpReduction: state.infectedHpReductionThisTurn,
          infectedHpBonus: locationInfectedHpBonus(state),
          revealBonus: player.helenaRevealBonus ?? 0,
          ammoX10InDiscardCount: ammoX10CountInDiscard(state, seat),
          exploringCharacterMaxHp: exploreLeader === 'partner' ? (player.partnerMaxHp ?? player.maxHp) : player.maxHp,
          revealed: [revealedDef, secondDef].filter(d => d?.type === 'infected').map(d => ({
            cardId: d!.id, hp: (d!.hp ?? 0) + nemesisPursuitBuff(state).hp, attack: (d!.attack ?? 0) + nemesisPursuitBuff(state).attack, infectedEffects: d!.infectedEffects,
          })),
        });
        const defeatedDecorations = multiResult.defeated ? infectedTargets.reduce((s, d) => s + (d?.decorations ?? 0), 0) : 0;
        const comboHeal = multiResult.defeated ? healOnDefeatWithWeaponTag(state, seat, abilities, weapons) : 0;
        let newPlayer = applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false, decorations: player.decorations + defeatedDecorations, hp: Math.min(player.hp + comboHeal, player.maxHp) });
        // remove event + any defeated infected from game (simplified: remove all revealed)
        // WE-028 Stun Rod: while your character is battling two or more
        // Infected, you may move one of them with 20 or less Health to the top
        // of the Mansion.
        const stunRodUsed = weapons.some(id => cardDef(state, id)?.weaponEffects?.some(
          e => e.kind === 'moveLowHpInfectedToMansionTop') === true);
        const stunThreshold = weapons.reduce((m, id) => {
          const eff = cardDef(state, id)?.weaponEffects?.find(e => e.kind === 'moveLowHpInfectedToMansionTop');
          return eff !== undefined && eff.kind === 'moveLowHpInfectedToMansionTop' ? eff.hpThreshold : m;
        }, 20);
        const revealedInfectedIds: string[] = [];
        if (cardDef(state, revealedInstanceId)?.type === 'infected') revealedInfectedIds.push(revealedInstanceId);
        if (cardDef(state, secondId)?.type === 'infected') revealedInfectedIds.push(secondId);
        const stunCandidates = revealedInfectedIds.filter(id => {
          const d = cardDef(state, id);
          return d !== undefined && (d.hp ?? 0) <= stunThreshold;
        });
        const stunPrompts: Prompt[] = stunRodUsed && revealedInfectedIds.length >= 2 && stunCandidates.length > 0
          ? [{
              id: `stunRod-${seat}-v${state.version}`,
              seat,
              text: 'Stun Rod: move one of these Infected to the top of the Mansion?',
              options: [...stunCandidates, 'Decline'],
              payload: { kind: 'stunRodChooseInfected' },
            }]
          : [];
        const grabSecond = secondDef?.id === 'ev-001';
        // EV-002 Nemesis Pursuit is removed from the game, never shuffled back.
        const nemesisSecond = isNemesisPursuit(secondDef);
        const removedIds = [revealedInstanceId, secondId].filter(id => {
          const d = cardDef(state, id);
          return (d?.type === 'infected' || d?.type === 'event') && d?.id !== 'ev-001';
        });
        // shuffle non-infected back to bottom (EV-001 parks in limbo until
        // its choice is answered, then the resolver shuffles it back)
        const toShuffleBack = [revealedInstanceId, secondId].filter(id => {
          const d = cardDef(state, id);
          return id !== '' && d?.type !== 'infected' && d?.id !== 'ev-001' && d?.id !== NEMESIS_PURSUIT_ID;
        });
        if (toShuffleBack.length > 0) {
          mansionDeck = [...mansionDeck, ...toShuffleBack];
        }
        const grabPromptsMa039: Prompt[] = grabSecond
          ? [{
              id: `zombieGrab-${seat}-v${state.version}`,
              seat,
              text: secondDef?.text ?? '',
              options: [
                ...[...handAfter, ...discardAfterExplosives].filter(wid => cardDef(state, wid)?.type === 'weapon'),
                'Take 20 damage',
              ],
              payload: { kind: 'zombieGrab', amount: '20', instanceId: secondId },
            }]
          : [];
        // MA-039 reveals the event card AND the extra Mansion card, so the
        // client's overlay must step through both.
        recordExploreReveals([revealedInstanceId, secondId]);
        const ma039Result: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
          removed: [...removedAfter, ...removedIds.filter(id => {
            const d = cardDef(state, id); return d?.type === 'infected' || d?.type === 'event';
          })],
          mansionDeck,
          rngState: currentRng,
          prompts: [...state.prompts, ...stunPrompts, ...grabPromptsMa039],
        };
        return nemesisSecond ? applyNemesisPursuit(ma039Result, seat) : ma039Result;
      }
      if (revealedDef?.type === 'event' && (revealedDef.id === 'ma-038' || revealedDef.id === 'b4m-ma-088')) {
        // Explosive Barrel: if total damage >= 80, each exploring char takes 30;
        // otherwise +30 damage collectively and +1 Explore. Then remove card.
        const evDamage = computeDamage({ weapons: exploreWeapons, ammo: ammoForEffects, bonusDamage: player.weaponDamageBonusThisTurn + abilityDamage + campaignDamage + starCrossedBonus + (player.firstExploreDamageBonus ?? 0) + pendingSkillDamage - mazeDamagePenalty(state, player.playArea.filter(id => cardDef(state, id)?.type === 'action').length) + (state.greenhouseDamageBonus?.seat === player.seat ? state.greenhouseDamageBonus.amount : 0), perWeaponBonusDamage: player.perWeaponDamageBonusThisTurn ?? 0, knifeUsesEarlierThisTurn: knifeWeaponsUsedThisTurn(state, seat) });
        let ricHp = player.hp;
        if (evDamage >= 80) {
          const ricBarrel = applyRicardoDamage(state, seat, player.hp, 30);
          state = ricBarrel.state;
          ricHp = ricBarrel.hp;
        }
        let newPlayer: PlayerState = applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft: exploresLeft + (evDamage < 80 ? 1 : 0), turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false, hp: ricHp, weaponDamageBonusThisTurn: player.weaponDamageBonusThisTurn + (evDamage < 80 ? 30 : 0) });
        // Below 80: "+30 Damage ... during this turn" persists for the next
        // Explore (the barrel itself is the only revealed card here, so there is
        // no Infected to apply it to in this action).
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
          removed: [...removedAfter, revealedInstanceId],
          mansionDeck,
          rngState: currentRng,
          prompts: state.prompts,
        };
      }

      if (revealedDef?.type === 'event'
        && (revealedDef.id === 'b4m-ma-090' || revealedDef.id === 'b4m-ma-091')) {
        // Back For More Tank Blockade / Aerial Assault: the Event waits in the
        // Countdown Area and resolves when its Time Counters run out.
        state = moveB4mCardToCountdown(state, revealedInstanceId, revealedDef.id === 'b4m-ma-090' ? 5 : 6);
        const newPlayer: PlayerState = applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft: exploresLeft + grantedExplores, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false });
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
          mansionDeck,
          rngState: currentRng,
          prompts: state.prompts,
        };
      }

      if (revealedDef?.type === 'event' && revealedDef.id === 'b4m-ma-094') {
        // Back For More Viral Gas Cloud (the B4M print of BFMM-003): the
        // Exploring Character takes 10 Damage per Action in their Play Area,
        // then the Event leaves the game.
        const actionsInPlay = playAreaAfter.filter(pid => cardDef(state, pid)?.type === 'action').length;
        let ricHp = player.hp;
        if (actionsInPlay > 0 && !player.dead && !player.downed) {
          // Kevlar Jacket: hold the hit behind the choice.
          const kevlarGas = holdKevlarDamage(state, seat, 10 * actionsInPlay, false);
          state = kevlarGas.state;
          if (kevlarGas.damage > 0) {
            const ricGas = applyRicardoDamage(state, seat, player.hp, kevlarGas.damage);
            state = ricGas.state;
            ricHp = ricGas.hp;
          }
        }
        const newPlayer: PlayerState = applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft: exploresLeft + grantedExplores, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false, hp: ricHp });
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
          removed: [...removedAfter, revealedInstanceId],
          mansionDeck,
          rngState: currentRng,
          prompts: state.prompts,
        };
      }

      if (revealedDef?.type === 'event' && revealedDef.id === 'b4m-ma-089') {
        // Environmental Kill: may put 1 Countdown Infected on the Mansion
        // bottom; with none to choose, take +30 Gold and +1 Buy this turn.
        const countdownInfected = (state.b4mCountdown ?? [])
          .filter(e => cardDef(state, e.instanceId)?.type === 'infected');
        const fallback = countdownInfected.length === 0;
        const newPlayer: PlayerState = applyNightmareGains({
          ...player,
          hand: handAfter,
          playArea: playAreaAfter,
          discard: discardAfterExplosives,
          exploresLeft: exploresLeft + grantedExplores,
          turnAmmo: turnAmmoAfter,
          turnGold: turnGoldAfter + (fallback ? 30 : 0),
          buysLeft: player.buysLeft + (fallback ? 1 : 0),
          mustExplore: false,
        });
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
          removed: [...removedAfter, revealedInstanceId],
          mansionDeck,
          rngState: currentRng,
          prompts: fallback ? state.prompts : [...state.prompts, {
            id: `b4mEnvKill-${seat}-v${state.version}`,
            seat,
            text: 'Environmental Kill: put 1 Infected from the Countdown Area on the bottom of the Mansion?',
            options: [...countdownInfected.map(e => e.instanceId), 'Decline'],
            payload: { kind: 'b4mEnvKill' },
          }],
        };
      }

      if (revealedDef?.type === 'event' && revealedDef.id === 'b4m-ma-096') {
        // Lightning Rod: the first option is the only one when the Countdown
        // Area has no Zombie; otherwise the Player chooses via a prompt.
        const countdownZombies = (state.b4mCountdown ?? []).filter(e => {
          const d = cardDef(state, e.instanceId);
          return d?.type === 'infected' && d.name.toLowerCase().includes('zombie');
        });
        const auto = countdownZombies.length === 0;
        const newPlayer: PlayerState = applyNightmareGains({
          ...player,
          hand: handAfter,
          playArea: playAreaAfter,
          discard: discardAfterExplosives,
          exploresLeft: exploresLeft + grantedExplores + (auto ? 1 : 0),
          turnAmmo: turnAmmoAfter,
          turnGold: turnGoldAfter,
          weaponDamageBonusThisTurn: player.weaponDamageBonusThisTurn + (auto ? 20 : 0),
          mustExplore: false,
        });
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
          removed: [...removedAfter, revealedInstanceId],
          mansionDeck,
          rngState: currentRng,
          prompts: auto ? state.prompts : [...state.prompts, {
            id: `b4mLightning-${seat}-v${state.version}`,
            seat,
            text: 'Lightning Rod: choose 1 — get +1 Explore and +20 Damage this turn, or remove a Zombie in the Countdown Area from the game.',
            options: ['+1 Explore and +20 Damage', ...countdownZombies.map(e => e.instanceId)],
            payload: { kind: 'b4mLightningRod' },
          }],
        };
      }

      if (revealedDef?.type === 'event' && revealedDef.id === 'b4m-ma-093') {
        // Siege: mark the next Round (+1 Buy, no mandatory Explore) and the one
        // after it (+1 Explore, two mandatory Explores). See b4mApplySiege for
        // why the new Round starts at the next natural boundary.
        state = b4mApplySiege(state);
        const newPlayer: PlayerState = applyNightmareGains({
          ...player,
          hand: handAfter,
          playArea: playAreaAfter,
          discard: discardAfterExplosives,
          exploresLeft: exploresLeft + grantedExplores,
          turnAmmo: turnAmmoAfter,
          turnGold: turnGoldAfter,
          mustExplore: false,
        });
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
          removed: [...removedAfter, revealedInstanceId],
          mansionDeck,
          rngState: currentRng,
          prompts: state.prompts,
        };
      }

      if (revealedDef?.type === 'event' && revealedDef.id === 'b4m-ma-092') {
        // Enhanced C-Virus: attach it to the chosen Character, turn them face
        // up (even from Permanently Defeated) and heal Health/Maximum Health to
        // the printed value. That Character cannot use Weapons from now on.
        const cvirusTarget = state.seats[b4mCvirusTargetSeat] as PlayerState;
        const characterDef = state.cardDefs[state.cards[cvirusTarget.characterInstanceId]?.cardId ?? ''];
        const baseMax = characterDef?.maxHp ?? cvirusTarget.maxHp;
        const cvirusInstance = state.cards[revealedInstanceId];
        // The exploring seat still completes the Explore normally (the Event
        // itself is not taken), so rebuild it with this Explore's bookkeeping.
        const explorerAfterExplore: PlayerState = applyNightmareGains({
          ...player,
          hand: handAfter,
          playArea: playAreaAfter,
          discard: discardAfterExplosives,
          exploresLeft: exploresLeft + grantedExplores,
          turnAmmo: turnAmmoAfter,
          turnGold: turnGoldAfter,
          mustExplore: false,
        });
        const targetBase = b4mCvirusTargetSeat === seat ? explorerAfterExplore : cvirusTarget;
        const cvirusPlayer: PlayerState = {
          ...targetBase,
          hp: baseMax,
          maxHp: baseMax,
          downed: false,
          dead: false,
          attached: [...targetBase.attached.filter(id => id !== revealedInstanceId), revealedInstanceId],
          b4mCannotUseWeapons: true,
        };
        return {
          ...state,
          ...nextBase,
          ...(cvirusInstance === undefined ? {} : {
            cards: {
              ...state.cards,
              [revealedInstanceId]: { ...cvirusInstance, location: { zone: 'attached', index: targetBase.attached.length, seat: b4mCvirusTargetSeat } },
            },
          }),
          seats: state.seats.map(s => {
            if (s.seat === b4mCvirusTargetSeat) return cvirusPlayer;
            if (s.seat === seat) return explorerAfterExplore;
            return s;
          }),
          removed: removedAfter,
          mansionDeck,
          rngState: currentRng,
          prompts: state.prompts,
        };
      }

      if (revealedDef?.type === 'event' && revealedDef.id === 'b4m-ma-097') {
        // Twisted Puzzles: show the top 4; while the current (or a shown)
        // Location references "Twisted Puzzles", shuffle it back into them.
        // Otherwise the Event leaves the game and the shown cards keep order.
        const top4 = mansionDeck.slice(0, 4);
        recordCardReveals(top4.map(t => ({ instanceId: t, pile: 'mansion' as const })));
        const activeDef = state.b4mActiveLocation === undefined
          ? undefined
          : cardDef(state, state.b4mActiveLocation.instanceId);
        const keep = (activeDef?.text ?? '').includes('Twisted Puzzles')
          || top4.some(t => (cardDef(state, t)?.text ?? '').includes('Twisted Puzzles'));
        if (keep) {
          const r = shuffle(makeRng(currentRng), [revealedInstanceId, ...top4]);
          currentRng = r.rng.s;
          mansionDeck = [...r.value, ...mansionDeck.slice(top4.length)];
        }
        const newPlayer: PlayerState = applyNightmareGains({
          ...player,
          hand: handAfter,
          playArea: playAreaAfter,
          discard: discardAfterExplosives,
          exploresLeft: exploresLeft + grantedExplores,
          turnAmmo: turnAmmoAfter,
          turnGold: turnGoldAfter,
          mustExplore: false,
        });
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
          removed: keep ? removedAfter : [...removedAfter, revealedInstanceId],
          mansionDeck,
          rngState: currentRng,
          prompts: state.prompts,
        };
      }

      if (revealedDef?.type === 'event' && revealedDef.id === 'ma-072') {
        // P.R.L. 412: reveal the top Mansion card. If it is an Infected, the
        // player with the fewest Decorations automatically defeats it; either
        // way the P.R.L. 412 is removed. A non-Infected reveal is shuffled back
        // into the Mansion together with the P.R.L. 412.
        const rev2 = drawMansion(mansionDeck, false);
        const secondId = rev2.revealedInstanceId;
        const secondDef = cardDef(state, secondId);
        mansionDeck = rev2.mansion.deck;
        if (secondDef?.type === 'infected') {
          // One Infected can only be Defeated by one Player, so a tie for the
          // fewest Decorations is broken the same way the game's victory
          // condition breaks a Decoration tie: most Health, then lowest seat.
          const alive = state.seats.filter(x => !x.dead);
          const min = alive.length > 0 ? Math.min(...alive.map(x => x.decorations)) : 0;
          const tied = alive.filter(x => x.decorations === min);
          const bestHp = tied.length > 0 ? Math.max(...tied.map(x => x.hp)) : 0;
          const chosenSeat = tied.filter(x => x.hp === bestHp).map(x => x.seat)[0] ?? -1;
          recordExploreReveals([revealedInstanceId, secondId]);
          // The Explore is spent like any other reveal: the used Weapons leave
          // the exploring seat's hand/Play Area. Without this rebuild the
          // consumed Weapon stayed in hand while the trashed copy was returned
          // from `removed` to its market pile — the same instance in two zones.
          const consumed = applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft: exploresLeft + grantedExplores, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false });
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(x => {
              const base = x.seat === seat ? consumed : x;
              return x.seat === chosenSeat
                ? { ...base, decorations: base.decorations + (secondDef.decorations ?? 0), attached: [...base.attached, secondId] }
                : base;
            }),
            removed: [...removedAfter, revealedInstanceId],
            mansionDeck,
            rngState: currentRng,
            prompts: state.prompts,
          };
        }
        const grabSecondMa072 = secondDef?.id === 'ev-001';
        // EV-002 Nemesis Pursuit is removed from the game, never shuffled back.
        const nemesisSecondMa072 = isNemesisPursuit(secondDef);
        // EV-001 parks in limbo until its choice is answered; only the
        // P.R.L. 412 itself is shuffled back here.
        const shuffled = (grabSecondMa072 || nemesisSecondMa072 || secondId === '')
          ? { deck: mansionDeck }
          : shuffleBack({ deck: mansionDeck }, secondId, rngShuffle);
        const shuffled2 = shuffleBack(shuffled, revealedInstanceId, rngShuffle);
        const grabPromptsMa072: Prompt[] = grabSecondMa072
          ? [{
              id: `zombieGrab-${seat}-v${state.version}`,
              seat,
              text: secondDef?.text ?? '',
              options: [
                ...[...handAfter, ...discardAfterExplosives].filter(wid => cardDef(state, wid)?.type === 'weapon'),
                'Take 20 damage',
              ],
              payload: { kind: 'zombieGrab', amount: '20', instanceId: secondId },
            }]
          : [];
        // MA-072 reveals the event card AND the extra Mansion card, so the
        // client's overlay must step through both.
        recordExploreReveals([revealedInstanceId, secondId]);
        const ma072Result: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === seat
            ? applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft: exploresLeft + grantedExplores, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false })
            : x)),
          removed: nemesisSecondMa072 ? [...removedAfter, secondId] : removedAfter,
          mansionDeck: shuffled2.deck,
          rngState: currentRng,
          prompts: [...state.prompts, ...grabPromptsMa072],
        };
        return nemesisSecondMa072 ? applyNemesisPursuit(ma072Result, seat) : ma072Result;
      }

      // Outbreak traps: MA-056o Laser Trap / MA-057o Rock Trap, plus the fan
      // BFMM-003 Viral Gas Cloud (prints MA-094). All damage the exploring
      // character based on the play area, then leave the game.
      if (revealedDef?.type === 'event'
        && (revealedDef.id === 'ma-056o' || revealedDef.id === 'ma-057o' || revealedDef.id === 'bfmm-003')) {
        const playAreaTypes = playAreaAfter.map(id => cardDef(state, id)?.type ?? '');
        const actionCardsInPlayArea = playAreaAfter.filter(id => cardDef(state, id)?.type === 'action').length;
        const trapDamage = outbreakTrapDamage(revealedDef, playAreaTypes, actionCardsInPlayArea);
        let trapPlayer: PlayerState = applyNightmareGains({
          ...player,
          hand: handAfter,
          playArea: playAreaAfter,
          discard: discardAfterExplosives,
          exploresLeft: exploresLeft + grantedExplores,
          turnAmmo: turnAmmoAfter,
          turnGold: turnGoldAfter,
          mustExplore: false,
        });
        if (trapDamage > 0 && !trapPlayer.dead && !trapPlayer.downed) {
          // Kevlar Jacket: hold the trap hit behind the choice.
          const kevlarTrap = holdKevlarDamage(state, seat, trapDamage, false);
          state = kevlarTrap.state;
          if (kevlarTrap.damage > 0) {
            const ricTrap = applyRicardoDamage(state, seat, trapPlayer.hp, kevlarTrap.damage);
            state = ricTrap.state;
            trapPlayer = {
              ...trapPlayer,
              hp: ricTrap.hp,
            };
          } else {
            // Held: keep any attachment changes the reveal handlers made.
            trapPlayer = { ...trapPlayer, attached: (state.seats[seat] as PlayerState).attached };
          }
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? trapPlayer : s)),
          removed: [...removedAfter, revealedInstanceId],
          mansionDeck,
          rngState: currentRng,
          prompts: state.prompts,
        };
      }

      // Unofficial Expansion: EX-002 Special Rocket Launcher — the attached
      // launcher auto-defeats the next Infected with 80+ Health revealed while
      // this Character explores, then is removed from the game.
      const rocketLauncherId = revealedDef !== undefined
        ? specialRocketLauncherId(state, seat, revealedDef)
        : undefined;
      let rocketAutoDefeat = false;
      if (rocketLauncherId !== undefined) {
        rocketAutoDefeat = true;
        removedAfter = [...removedAfter, rocketLauncherId];
        state = consumeSpecialRocketLauncher(state, seat, rocketLauncherId);
        player = refreshPlayer();
      }

      // CW-034 / CW-036 Crossbow: while armed, the NEXT Infected Revealed
      // this turn is coin-flipped — heads defeats it immediately and grants
      // +1 Explore. The weapon disarms either way ("the next time").
      const armedCrossbowId = revealedDef?.type === 'infected' ? player.armedCrossbowInstanceId : undefined;
      let crossbowAutoDefeat = false;
      let crossbowExplore = 0;
      if (armedCrossbowId !== undefined) {
        const flip = nextInt(makeRng(currentRng), 2);
        currentRng = flip.rng.s;
        const heads = flip.value === 1;
        // Disarm regardless of the result — the effect is spent on this reveal.
        state = {
          ...state,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, armedCrossbowInstanceId: undefined } : s)),
        };
        player = refreshPlayer();
        if (heads) {
          crossbowAutoDefeat = true;
          crossbowExplore = 1;
        }
      }

      // CW-035 Scoped Colt Anaconda: XP paid this turn buffs the FIRST
      // Infected Revealed — +1 Decoration, +5 Health and +5 Damage per XP.
      const magnumXp = (revealedDef?.type === 'infected' ? (player.scopedMagnumXp ?? 0) : 0);
      // Decoration is read from the def by `decorationDelta`, so the magnum's
      // +1-per-XP Decoration is awarded explicitly at the defeat site.
      const magnumDecorationBonus = magnumXp;
      const effectiveRevealed: CardDef | undefined = revealedDef === undefined
        ? undefined
        : magnumXp > 0
          ? {
              ...revealedDef,
              hp: (revealedDef.hp ?? 0) + 5 * magnumXp,
              attack: (revealedDef.attack ?? 0) + 5 * magnumXp,
              decorations: (revealedDef.decorations ?? 0) + magnumXp,
            }
          : revealedDef;
      // The magnum is spent on this reveal (first Infected only).
      if (magnumXp > 0) {
        state = {
          ...state,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, scopedMagnumXp: undefined } : s)),
        };
        player = refreshPlayer();
      }
      if (effectiveRevealed !== undefined) {
        revealedDef = effectiveRevealed;
      }
      // MA-036CM Mesec: "If you are Exploring with an 'Explosive' Weapon,
      // Defeat this Infected." The shortcut still counts as a Defeat (trophy
      // and Decorations) and skips the battle math entirely.
      const b4mMesecAutoDefeat = revealedDef?.id === 'b4m-ma-036cm'
        && weapons.some(id => isExplosive(cardDef(state, id)));
      const autoDefeat = rocketAutoDefeat || crossbowAutoDefeat || b4mMesecAutoDefeat;

      // Reactive trash window: if a Las Plagas infected is revealed, eligible
      // players (Jill L2 with Flash Grenade in hand) may react.
      const isLasPlagas = revealedDef?.type === 'infected' && revealedDef?.plagas === true;
      let reactiveWindow = state.reactiveTrashWindow;
      let reactivePrompts = state.prompts;
      if (isLasPlagas) {
        const eligibleSeats = state.seats.filter(s => {
          if (s.seat === seat || s.dead || s.downed) return false;
          // Jill (Brainwashed) L2 — driven by the ability, not the card id,
          // so the data decides who may react.
          if (!characterAbilities(state, s.seat).some(a => a.kind === 'offTurnFlashGrenadeLasPlagas')) return false;
          // must have Flash Grenade in hand
          return s.hand.some(id => {
            const ci = state.cards[id];
            const cd = ci ? state.cardDefs[ci.cardId] : undefined;
            return cd?.id === 'we-017';
          });
        });
        if (eligibleSeats.length > 0) {
          reactiveWindow = { kind: 'jillFlashGrenade', triggeringSeat: seat, revealedInstanceId };
          for (const es of eligibleSeats) {
            reactivePrompts = [...reactivePrompts, {
              id: 'p' + (reactivePrompts.length + 1),
              seat: es.seat,
              text: 'Trash a Flash Grenade to defeat this Las Plagas infected?',
              options: es.hand.filter(id => {
                const ci = state.cards[id];
                const cd = ci ? state.cardDefs[ci.cardId] : undefined;
                return cd?.id === 'we-017';
              }),
              payload: { kind: 'jillFlashGrenade' },
            }];
          }
        }
      }
      // Reactive trash window: AC-018 Uroboros Injection — any infected revealed,
      // eligible players (holding ac-018) may trash it to give +20 HP to the revealed infected.
      const isAnyInfected = revealedDef?.type === 'infected';
      let ac018Eligible = state.seats.filter(s => {
        if (s.seat === seat || s.dead || s.downed) return false;
        return s.hand.some(id => {
          const ci = state.cards[id];
          const cd = ci ? state.cardDefs[ci.cardId] : undefined;
          return cd?.id === 'ac-018';
        });
      });
      if (isAnyInfected && ac018Eligible.length > 0 && !isLasPlagas) {
        reactiveWindow = { kind: 'uroborosInjection', triggeringSeat: seat, revealedInstanceId };
        for (const es of ac018Eligible) {
          reactivePrompts = [...reactivePrompts, {
            id: 'p' + (reactivePrompts.length + 1),
            seat: es.seat,
            text: 'Trash Uroboros Injection to give +20 HP to the revealed infected?',
            options: [...es.hand.filter(id => {
              const ci = state.cards[id];
              const cd = ci ? state.cardDefs[ci.cardId] : undefined;
              return cd?.id === 'ac-018';
            }), 'Decline'],
            payload: { kind: 'uroborosInjection' },
          }];
        }
      }
      // Reactive trash window: AC-042 Fight or Flight — any infected revealed,
      // eligible players (holding ac-042 in hand) may trash it to move the
      // Infected to the bottom of the Mansion when it is stronger than the
      // Exploring Character.
      const ac042Eligible = revealedDef?.type === 'infected'
        ? state.seats.filter(s => {
            if (s.seat === seat || s.dead || s.downed) return false;
            return s.hand.some(id => cardDef(state, id)?.id === 'ac-042');
          })
        : [];
      if (ac042Eligible.length > 0) {
        reactiveWindow = { kind: 'fightOrFlight', triggeringSeat: seat, revealedInstanceId };
        for (const es of ac042Eligible) {
          reactivePrompts = [...reactivePrompts, {
            id: 'p' + (reactivePrompts.length + 1),
            seat: es.seat,
            text: 'Trash Fight or Flight to move this Infected to the bottom of the Mansion?',
            options: [...es.hand.filter(id => cardDef(state, id)?.id === 'ac-042'), 'Decline'],
            payload: { kind: 'fightOrFlight' },
          }];
        }
      }
      // CW-013 Pump-Action Shotgun: "When you Reveal an Infected you can take
      // 20 Damage if you do this Weapon gains the type 'Melee' and +10 Damage."
      // The bonus can change THIS combat's outcome, so the explore is deferred
      // and re-resolved with the boosted weapon (same machinery as AC-018).
      // Only when the shotgun was actually used for this explore.
      // NOTE: single-explore path only — a multi-explore batch reveals several
      // Infected at once and has no per-reveal deferral, so CW-013 is not
      // offered there yet.
      const cw013InstanceId = isAnyInfected
        ? weapons.find(id => cardDef(state, id)?.id === 'cw-013')
        : undefined;
      const cw013WindowOffered = cw013InstanceId !== undefined;
      if (cw013WindowOffered && reactiveWindow === undefined) {
        reactiveWindow = { kind: 'cw013SelfDamage', triggeringSeat: seat, revealedInstanceId };
      }
      if (cw013WindowOffered) {
        reactivePrompts = [...reactivePrompts, {
          id: 'p' + (reactivePrompts.length + 1),
          seat,
          text: 'Pump-Action Shotgun: take 20 damage to give it the Melee type and +10 damage?',
          options: ['Take 20 damage', 'Decline'],
          payload: { kind: 'cw013SelfDamage', instanceId: cw013InstanceId },
        }];
      }
      // CS-004 Breakout: once per game, when the Exploring Character Reveals an
      // Infected, the Skill may be flipped face down to move that Infected to
      // the bottom of the Mansion (no combat). Only offered when no other
      // reactive window already defers this reveal.
      const b4mBreakoutOffered = revealedDef?.type === 'infected'
        && reactiveWindow === undefined
        && b4mCampaignSkillActive(state, seat, 'b4m-cs-004')
        && player.b4mBreakoutUsed !== true;
      if (b4mBreakoutOffered) {
        reactiveWindow = { kind: 'b4mBreakout', triggeringSeat: seat, revealedInstanceId };
        reactivePrompts = [...reactivePrompts, {
          id: 'p' + (reactivePrompts.length + 1),
          seat,
          text: 'Breakout: flip this Skill face down and move this Infected to the bottom of the Mansion?',
          options: ['Move to bottom', 'Decline'],
          payload: { kind: 'b4mBreakout' },
        }];
      }
      // cch-002 Alfred Ashford: when ANOTHER player explores, after all
      // mansion cards are revealed (here: the single revealed Infected),
      // Alfred may (L1) send the revealed card to the bottom of the Mansion
      // and treat the next card as revealed instead, and/or (L2) force the
      // explorer to reveal an additional mansion card. Offered only when no
      // other reactive window defers this reveal (single-explore path only,
      // like the windows above). Accepting re-dispatches the explore from
      // its pre-explore snapshot; `alfredExploreStages` (keyed by the
      // re-dispatched explore's log seq) carries which stages this explore
      // chain has already used.
      const alfredStagesDone = state.alfredExploreStages?.afterSeq === state.log.length + 1 ? state.alfredExploreStages.mask : 0;
      const alfredSeatObj = state.seats.find(s => {
        if (s.seat === seat || s.dead || s.downed) return false;
        const abils = characterAbilities(state, s.seat);
        const hasL1 = abils.some(a => a.kind === 'alfredBottomRevealedMansionCard') && (alfredStagesDone & 1) === 0;
        const hasL2 = abils.some(a => a.kind === 'alfredForceAdditionalReveal') && (alfredStagesDone & 2) === 0 && exploresLeft + grantedExplores >= 1;
        return hasL1 || hasL2;
      });
      const alfredAbilities = alfredSeatObj !== undefined ? characterAbilities(state, alfredSeatObj.seat) : [];
      const alfredHasL2 = alfredSeatObj !== undefined
        && alfredAbilities.some(a => a.kind === 'alfredForceAdditionalReveal')
        && (alfredStagesDone & 2) === 0 && exploresLeft + grantedExplores >= 1;
      const alfredStage = alfredSeatObj !== undefined && alfredAbilities.some(a => a.kind === 'alfredBottomRevealedMansionCard') && (alfredStagesDone & 1) === 0
        ? 'l1' as const
        : alfredHasL2 ? 'l2' as const : undefined;
      const alfredWindowOffered = revealedDef?.type === 'infected'
        && reactiveWindow === undefined
        && alfredSeatObj !== undefined
        && alfredStage !== undefined
        && !state.prompts.some(p => p.seat === seat)
        && mansionDeck.some(id => cardDef(state, id)?.type !== 'location');
      if (alfredWindowOffered && alfredSeatObj !== undefined && alfredStage !== undefined) {
        reactiveWindow = { kind: 'alfredAshford', triggeringSeat: seat, revealedInstanceId };
        reactivePrompts = [...reactivePrompts, {
          id: 'p' + (reactivePrompts.length + 1),
          seat: alfredSeatObj.seat,
          text: alfredStage === 'l1'
            ? `Alfred Ashford: send ${revealedDef?.name ?? 'the revealed card'} to the bottom of the Mansion and treat the next card as revealed instead?`
            : `Alfred Ashford: force ${player.name} to reveal an additional mansion card?`,
          options: alfredStage === 'l1' ? [revealedInstanceId, 'Decline'] : ['Force additional reveal', 'Decline'],
          payload: { kind: 'alfredExploreChoice', stage: alfredStage, instanceId: revealedInstanceId, alfredSeat: String(alfredSeatObj.seat) },
        }];
      }
      // Mansion attachment event cards: when revealed, the card attaches to
      // the mansion and its ongoing rules apply. Mode 1 = single attachment
      // (new replaces old); mode 2 = multiple attachments allowed.
      if (revealedDef?.type === 'event' && revealedDef.attachmentMode !== undefined) {
        const currentAttachments = state.mansionAttachments ?? [];
        let newAttachments: string[];
        // Use room-level mansionAttachmentMode if set, otherwise fall back to card's attachmentMode
        const effectiveMode = state.mansionAttachmentMode ?? revealedDef.attachmentMode;
        if (effectiveMode === 1) {
          // Mode 1: new attachment replaces all existing ones
          const oldAttachments = [...currentAttachments];
          newAttachments = [revealedInstanceId];
          // Old attachments go to removed (they're done)
          const newRemoved = [...removedAfter, ...oldAttachments.filter(id => !removedAfter.includes(id))];
          // Clear trash counters for old attachments
          const oldCounters = state.attachmentTrashCounts ?? {};
          const newCounters: Record<string, number> = {};
          for (const [k, v] of Object.entries(oldCounters)) {
            if (k !== revealedInstanceId) newCounters[k] = v;
          }
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => (s.seat === seat ? applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft: exploresLeft + grantedExplores, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false }) : s)),
            removed: newRemoved,
            mansionDeck,
            mansionAttachments: newAttachments,
            attachmentTrashCounts: newCounters,
            prompts: [...reactivePrompts],
          };
        } else {
          // Mode 2: append the new attachment
          newAttachments = [...currentAttachments, revealedInstanceId];
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => (s.seat === seat ? applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft: exploresLeft + grantedExplores, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false }) : s)),
            removed: removedAfter,
            mansionDeck,
            mansionAttachments: newAttachments,
            prompts: [...reactivePrompts],
          };
        }
      }
      if (revealedDef?.type === 'event' && revealedDef.id === 'ev-001') {
        // Zombie Grab: trash a weapon from hand or discard pile, or take
        // 20 damage. The card is ALWAYS shuffled back into the Mansion.
        const grabWeapons = [...handAfter, ...discardAfterExplosives].filter(id => cardDef(state, id)?.type === 'weapon');
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft: exploresLeft + grantedExplores, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false }) : s)),
          removed: removedAfter,
          mansionDeck,
          prompts: [...reactivePrompts, {
            id: 'p' + (reactivePrompts.length + 1),
            seat,
            text: revealedDef.text,
            options: [...grabWeapons, 'Take 20 damage'],
            payload: { kind: 'zombieGrab', amount: '20', instanceId: revealedInstanceId },
          }],
        };
      }

      if (isNemesisPursuit(revealedDef)) {
        // EV-002 Nemesis Pursuit: removed from the game; the exploring
        // character must explore again; every Infected gets +10 Health and
        // +20 Damage for the rest of this turn.
        const buffedState = withNemesisPursuitBuff(state);
        const nemesisPlayer: PlayerState = applyNightmareGains({
          ...player,
          hand: handAfter,
          playArea: playAreaAfter,
          discard: discardAfterExplosives,
          exploresLeft: exploresLeft + grantedExplores + 1,
          turnAmmo: turnAmmoAfter,
          turnGold: turnGoldAfter,
          mustExplore: true,
        });
        return {
          ...buffedState,
          ...nextBase,
          seats: buffedState.seats.map(s => (s.seat === seat ? nemesisPlayer : s)),
          removed: [...removedAfter, revealedInstanceId],
          mansionDeck,
          rngState: currentRng,
          prompts: [...reactivePrompts],
        };
      }

      // Back For More / Premier Mercenary Mode: Combo Bonus / Time Bonus Events
      // resolve on reveal. B4M versions also grant +1 Explore; the Premier
      // versions do not. Combo Bonuses join the Team's Combo Pile; Time
      // Bonuses are removed (B4M prompts for optional turns, Premier adds them
      // automatically).
      if (state.b4mMercenary !== undefined && revealedDef?.type === 'event') {
        const mercFx = b4mMercenaryRevealFx(state, seat, [revealedInstanceId]);
        if (mercFx.extraExplores > 0 || mercFx.turnsAdded > 0 || mercFx.comboIds.length > 0) {
          let s: GameState = {
            ...state,
            ...nextBase,
            seats: state.seats.map(x => (x.seat === seat ? applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft: exploresLeft + grantedExplores + mercFx.extraExplores, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false }) : x)),
            removed: [...removedAfter, ...mercFx.timeBonusIds],
            mansionDeck,
            rngState: currentRng,
            prompts: [...reactivePrompts, ...mercFx.prompts],
          };
          if (mercFx.comboIds.length > 0) s = b4mMercenaryAddToCombo(s, seat, mercFx.comboIds);
          if (mercFx.turnsAdded > 0) s = b4mMercenaryAddTurns(s, mercFx.turnsAdded);
          return s;
        }
      }

      if (revealedDef?.type === 'event' && revealedDef.id === 'b4m-ma-086') {
        // Mounted Turret: put it in the Exploring Player's Play Area. It is not
        // taken to hand, not removed, and does not ask Take / Send to bottom.
        const turretInst = state.cards[revealedInstanceId];
        const turretPlayer: PlayerState = applyNightmareGains({
          ...player,
          hand: handAfter,
          playArea: [...playAreaAfter, revealedInstanceId],
          discard: discardAfterExplosives,
          exploresLeft: exploresLeft + grantedExplores,
          turnAmmo: turnAmmoAfter,
          turnGold: turnGoldAfter,
          mustExplore: false,
        });
        return {
          ...state,
          ...nextBase,
          ...(turretInst === undefined ? {} : {
            cards: {
              ...state.cards,
              [revealedInstanceId]: { ...turretInst, location: { zone: 'playArea', index: 0, seat } },
            },
          }),
          seats: state.seats.map(s => (s.seat === seat ? turretPlayer : s)),
          removed: removedAfter,
          mansionDeck,
          rngState: currentRng,
          prompts: state.prompts,
        };
      }

      if (revealedDef?.type !== 'infected') {
        // Outbreak: MA-055o Antivirus resolves on reveal — the card is either
        // moved to the bottom of the Mansion or removed from the game, so it
        // never enters the Take/Send-to-bottom choice.
        const antivirusEffect = (revealedDef?.itemEffects ?? []).find(e => e.kind === 'antivirusReduceInfectionOrRemove');
        if (antivirusEffect !== undefined && antivirusEffect.kind === 'antivirusReduceInfectionOrRemove') {
          const antivirusPrompts: Prompt[] = [];
          if ((player.infectionCards?.length ?? 0) >= antivirusEffect.threshold) {
            antivirusPrompts.push({
              id: `antivirus-decrease-${seat}-v${state.version}`,
              seat,
              text: `Antivirus: decrease your Infection Level by ${antivirusEffect.amount}?`,
              options: ['Decrease', 'Decline'],
              payload: { kind: 'antivirusDecrease', instanceId: revealedInstanceId },
            });
          }
          antivirusPrompts.push({
            id: `antivirus-fate-${seat}-v${state.version}`,
            seat,
            text: 'Antivirus: move this card to the bottom of the Mansion or remove it from the game?',
            options: ['Move to bottom of Mansion', 'Remove from game'],
            payload: { kind: 'antivirusFate', instanceId: revealedInstanceId },
          });
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => (s.seat === seat ? applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft: exploresLeft + grantedExplores, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false }) : s)),
            removed: removedAfter,
            mansionDeck,
            prompts: [...reactivePrompts, ...antivirusPrompts],
          };
        }
        const prompts = [
          ...reactivePrompts,
          {
            id: 'p' + (reactivePrompts.length + 1),
            seat,
            text: revealedDef?.text ?? '',
            options: ['Take', 'Send to bottom of Mansion'],
            payload: { kind: 'takeOrBottom', instanceId: revealedInstanceId },
          },
        ];
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? applyNightmareGains({ ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft: exploresLeft + grantedExplores, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false }) : s)),
          removed: removedAfter,
          mansionDeck,
          prompts,
        };
      }

      // Mercenaries: same-name attached count (MA-083 Los Ganados Male).
      const sameNameAttachedCount = revealedDef?.type === 'infected'
        ? state.seats.reduce((sum, s) => sum + (s.dead ? 0 : s.attached.filter(id => state.cards[id]?.cardId === revealedDef.id).length), 0)
        : 0;
      // Mercenaries: CH-045's and CH-049's reductions are CHOICES (queued below),
      // so neither is folded in here.
      // B4M-CH-007 Chris L1: once per round, the first Infected Damage the
      // LEADER takes on his own turn is lowered by 10. It is a CHOICE, so it is
      // NOT folded into `damageReduction` (queued below).
      const chrisL1Amount = leaderInfectedReduction(state, seat, abilities);
      // b4m-ch-014 Leon L2: once-per-round Infected Damage reduction paid with
      // 10 self-Damage. Also a CHOICE (queued below).
      const leonL2Reduction = leaderInfectedSelfDamageReduction(state, seat, abilities);

      // Kept as a value (not just an inline argument) because a deferred explore
      // has to be able to RE-RESOLVE it: AC-018 Uroboros Injection adds +20
      // Health to the revealed Infected, which can flip the outcome.
      // Back For More LO-007 Edonia - Bridge: a revealed "J'avo Mutation" gets
      // +5 Health for each "J'avo Militia" attached to the explorer.
      const b4mJavoHpBonusSingle = state.b4mActiveLocation?.cardId === 'b4m-lo-007'
        && (revealedDef?.name.toLowerCase().includes("j'avo mutation") ?? false)
        ? 5 * player.attached.filter(aid =>
          (state.cardDefs[state.cards[aid]?.cardId ?? '']?.name.toLowerCase().includes("j'avo militia") ?? false)).length
        : 0;
      // CW-037 Proximity Bomb (reveal trigger): the exploring seat's armed
      // Bombs fire on this reveal — each adds its trap Damage to the battle
      // and is Trashed (its own text trashes it, so Jill L2 / Grenade
      // Launcher do not send it to the discard pile). Mutating the shared
      // playAreaAfter/removedAfter locals means every return below (deferred
      // reactive windows included) consumes the Bombs exactly once; a
      // cancelled Explore restores them from the pre-Explore snapshot.
      const proximityTriggeredIds = revealedDef?.type === 'infected'
        ? playAreaAfter.filter(id => proximityBombAmount(state, id) > 0)
        : [];
      const proximityBonus = proximityTriggeredIds.reduce(
        (sum, id) => sum + proximityBombAmount(state, id), 0);
      if (proximityTriggeredIds.length > 0) {
        const triggeredSet = new Set(proximityTriggeredIds);
        playAreaAfter = playAreaAfter.filter(id => !triggeredSet.has(id));
        removedAfter = [...removedAfter, ...proximityTriggeredIds.filter(id => !removedAfter.includes(id))];
      }
      const exploreParams: ExploreParams = {
        weapons: exploreWeapons,
        infectedHpReduction: state.infectedHpReductionThisTurn,
        infectedHpBonus: locationInfectedHpBonus(state),
        revealBonus: player.helenaRevealBonus ?? 0,
        ammo: ammoForEffects,
        bonusDamage: player.weaponDamageBonusThisTurn + abilityDamage + campaignDamage + starCrossedBonus + ayaRifleKnifeBonus + ayaMultiBonus + (player.firstExploreDamageBonus ?? 0) + perActionBonus + selfHpBonus + costGateBonus + multiWeaponBonus + pendingSkillDamage + perDiscardCardBonus + blowbackBonus + proximityBonus - mazeDamagePenalty(state, player.playArea.filter(id => cardDef(state, id)?.type === 'action').length) + (state.greenhouseDamageBonus?.seat === player.seat ? state.greenhouseDamageBonus.amount : 0) + (player.b4mAssistBonusDamage ?? 0),
        perWeaponBonusDamage: player.perWeaponDamageBonusThisTurn ?? 0,
        ammoCardsInPlayArea,
        ammoX10InDiscardCount: ammoX10CountInDiscard(state, seat),
        revealed: {
          ...(effectiveRevealed ?? revealedDef ?? {}),
          hp: (effectiveRevealed?.hp ?? 0) + outbreakRevealFx.revealedHpBonus + nemesisPursuitBuff(state).hp + ((((effectiveRevealed?.hp ?? 0)) <= virusMutatesBonus(state).hpThreshold && virusMutatesBonus(state).hpThreshold > 0) ? virusMutatesBonus(state).hpBonus : 0) + tuaHpBonus + b4mJavoHpBonusSingle,
          attack: (effectiveRevealed?.attack ?? 0) + outbreakRevealFx.revealedAttackBonus + nemesisPursuitBuff(state).attack
            + b4mLastPlayerAttackBonus(state, seat, effectiveRevealed ?? revealedDef),
        } as CardDef,
        damageReduction: infectedDamageReduction(abilities) + b4mCampaignInfectedDamageReduction(state, seat),
        knifeUsesEarlierThisTurn: knifeWeaponsUsedThisTurn(state, seat),
        damageMultiplier: player.damageMultiplierThisTurn ?? 1,
        attachedInfectedCount: player.attached.length,
        attachedInfectedNames: b4mAttachedInfectedNames(state, player),
        sameNameAttachedCount,
        characterXp: player.xp ?? 0,
        characterAbilities: abilities,
        actionsInPlayArea: player.playArea.filter(id => cardDef(state, id)?.type === 'action').length,
        inventoryCount: player.inventory.length,
        characterDamage: Math.max(player.maxHp - player.hp, 0),
        exploringCharacterMaxHp: exploreLeader === 'partner' ? (player.partnerMaxHp ?? player.maxHp) : player.maxHp,
      };
      const outcome = autoDefeat
        ? { kind: 'defeated' as const, decorations: effectiveRevealed?.decorations ?? 0, damage: 0, hp: effectiveRevealed?.hp ?? 0 }
        : resolveExplore(exploreParams);

      // MA-025JM Telo-Eksplozija: "if an Exploring Character is dealing 80 or
      // more Damage, it deals 30 Damage to Exploring Characters. If an
      // Exploring Character is dealing 20-75 Damage, you get +1 Explore and if
      // you Explore again, Characters deal +30 Damage during this turn."
      // The Damage threshold uses the previewed explore Damage (the exact
      // battle bonus terms are duplicated by `exploreDamage`).
      if (revealedDef?.id === 'b4m-ma-025jm' && !infectedEffectNegated) {
        const ma025Damage = exploreDamage(state, seat, weapons, exploreLeader);
        if (ma025Damage >= 80) {
          // Kevlar Jacket: hold the 30 Damage behind the choice.
          const kevlarMa025 = holdKevlarDamage(state, seat, 30, false);
          state = kevlarMa025.state;
          if (kevlarMa025.damage > 0) {
            const ricMa025 = applyRicardoDamage(state, seat, player.hp, kevlarMa025.damage);
            state = ricMa025.state;
            state = { ...state, seats: state.seats.map(x => (x.seat === seat ? { ...x, hp: ricMa025.hp } : x)) };
            player = refreshPlayer();
          }
        } else if (ma025Damage >= 20 && ma025Damage <= 75) {
          exploresLeft += 1;
          state = {
            ...state,
            seats: state.seats.map(x => (x.seat === seat
              ? { ...x, weaponDamageBonusThisTurn: x.weaponDamageBonusThisTurn + 30 }
              : x)),
          };
          player = refreshPlayer();
        }
      }

      if (outcome.kind === 'insufficientAmmo') {
        throw new Error('applyAction: explore: insufficient ammo');
      }

      // AC-048 Backstab: "When your Character Explores during this turn, select
      // a Player. In that case, that Player moves 1 XP on 1 of their Character's
      // Skills to your Character, and they Discard 1 card." The target chooses
      // which of their Skills loses the XP; the Discard is chained after it.
      if (player.pendingBackstab !== undefined) {
        const targetSeat = player.pendingBackstab.targetSeat;
        state = { ...state, seats: state.seats.map(s => (s.seat === seat ? { ...s, pendingBackstab: undefined } : s)) };
        const target = state.seats[targetSeat];
        if (target !== undefined && !target.dead && !target.downed) {
          const skillIds = (target.skills ?? []).filter(id => (state.cards[id]?.xp ?? 0) >= 1);
          if (skillIds.length > 0) {
            state = { ...state, prompts: [...state.prompts, {
              id: `backstab-${targetSeat}-v${state.version}`,
              seat: targetSeat,
              text: "Backstab: move 1 XP on 1 of your Character's Skills to the attacking Character.",
              options: [...skillIds],
              payload: { kind: 'backstabChooseSkill', fromSeat: String(targetSeat), toSeat: String(seat) },
            }] };
          }
        }
      }

      // Defer explore resolution if a reactive window can still change the
      // outcome: Las Plagas (Flash Grenade) or AC-042 Fight or Flight.
      const lasPlagasDefer = revealedDef?.type === 'infected' && revealedDef?.plagas === true &&
        state.seats.some(s => {
          if (s.seat === seat || s.dead || s.downed) return false;
          if (!characterAbilities(state, s.seat).some(a => a.kind === 'offTurnFlashGrenadeLasPlagas')) return false;
          return s.hand.some(id => {
            const ci = state.cards[id];
            const cd = ci ? state.cardDefs[ci.cardId] : undefined;
            return cd?.id === 'we-017';
          });
        });
      // AC-018 Uroboros Injection can also change the outcome (+20 Health on the
      // revealed Infected), so it defers for the same reason. Only when the
      // window is actually offered — Las Plagas reveals skip it (Jill's Flash
      // Grenade takes over), and deferring with no prompt would park the explore
      // forever.
      const ac018WindowOffered = isAnyInfected && !isLasPlagas && ac018Eligible.length > 0;
      const shouldDefer = lasPlagasDefer || ac042Eligible.length > 0 || ac018WindowOffered || cw013WindowOffered || b4mBreakoutOffered || alfredWindowOffered;

      if (shouldDefer) {
        const pendingOutcome = outcome.kind === 'defeated' ? 'defeated' : 'notDefeated';
        const pendingDecorations = outcome.kind === 'defeated' ? player.decorations + (revealedDef.decorations ?? 0) : player.decorations;
        const pendingDamageTaken = outcome.kind === 'notDefeated'
          ? Math.max((revealedDef.attack ?? 0) + extraDamageTakenWhenNotDefeated(abilities), 0)
          : 0;
        const pendingPlayer: PlayerState = {
          ...player,
          hand: handAfter,
          playArea: playAreaAfter,
          discard: discardAfterExplosives,
          exploresLeft,
          turnAmmo: turnAmmoAfter,
          turnGold: turnGoldAfter,
          mustExplore: false,
          decorations: pendingDecorations,
        };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...player, hand: handAfter, playArea: playAreaAfter, discard: discardAfterExplosives, exploresLeft, turnAmmo: turnAmmoAfter, turnGold: turnGoldAfter, mustExplore: false } : s)),
          removed: removedAfter,
          mansionDeck,
          rngState: currentRng,
          reactiveTrashWindow: {
            kind: reactiveWindow?.kind ?? 'uroborosInjection',
            triggeringSeat: seat,
            revealedInstanceId,
          },
          pendingExplore: {
            seat,
            revealedInstanceId,
            outcome: pendingOutcome,
            weaponIds: weapons,
            decorations: pendingDecorations,
            decorationDelta: outcome.kind === 'defeated' ? (revealedDef.decorations ?? 0) : 0,
            damageTaken: pendingDamageTaken,
            newPlayer: pendingPlayer,
            mansionDeck,
            rngState: currentRng,
            prePlayer: player,
            revealHpThreshold: ac042Eligible.length > 0 ? player.hp : undefined,
            exploreParams,
            autoDefeat,
            alfredStagesDone: alfredWindowOffered ? alfredStagesDone : undefined,
            alfredLeader: alfredWindowOffered ? exploreLeader : undefined,
          },
          prompts: reactivePrompts,
        };
      }

      // Carla preview: this Explore will Defeat the Infected. Stop before any
      // on-defeat ability resolves so the caller can offer the removal choice.
      if (state.b4mCarlaPreviewMode === true
        && outcome.kind === 'defeated'
        && abilities.some(a => a.kind === 'removeDefeatedInfectedFromGameForDamage')) {
        return { ...state, b4mCarlaPreview: { defeatedIds: [revealedInstanceId] } };
      }

      // Outbreak: infected-card effects. Reveal effects fire as soon as the
      // Infected is revealed; the rest depend on the combat outcome.
      const infectionBySeat = new Map<number, string[]>();
      for (const s of state.seats) infectionBySeat.set(s.seat, [...(s.infectionCards ?? [])]);
      let outbreakDeck = state.infectionDeck ?? [];
      const drawInfectionsFor = (seatIdx: number, count: number): void => {
        if (count <= 0) return;
        const target = state.seats[seatIdx];
        if (target === undefined) return;
        // Jill Valentine (Outbreak) L2: at Infection Level 0 she is immune.
        if (isImmuneToInfectionEffects(characterAbilities(state, seatIdx), target.infectionCards)) return;
        const arr = infectionBySeat.get(seatIdx) ?? [];
        for (let i = 0; i < count && outbreakDeck.length > 0; i++) {
          arr.push(outbreakDeck[0] as string);
          outbreakDeck = outbreakDeck.slice(1);
        }
        infectionBySeat.set(seatIdx, arr);
      };
      /** The seat an Infected effect should actually affect. */
      const infectedEffectSeat = (): number => infectedEffectRedirectSeat ?? seat;
      // CH-032 Zombie B: characters whose Infection Level just rose.
      const zombieBAffected: number[] = [];
      if (revealedDef?.type === 'infected') {
        for (const e of revealedDef.infectedEffects ?? []) {
          if (e.kind === 'onRevealInfectionIncrease') {
            if (infectedEffectNegated) continue;
            const targetSeat = infectedEffectSeat();
            const lvl = infectionBySeat.get(targetSeat)?.length ?? 0;
            drawInfectionsFor(targetSeat, lvl <= e.threshold ? e.lowAmount : e.highAmount);
            zombieBAffected.push(targetSeat);
          } else if (e.kind === 'onRevealAllInfectionIncrease') {
            if (infectedEffectNegated) continue;
            if (infectedEffectRedirectSeat !== undefined) {
              drawInfectionsFor(infectedEffectRedirectSeat, e.amount);
              zombieBAffected.push(infectedEffectRedirectSeat);
            } else {
              for (const s of state.seats) {
                if (!s.dead && !s.downed) {
                  drawInfectionsFor(s.seat, e.amount);
                  zombieBAffected.push(s.seat);
                }
              }
            }
          }
        }
      }
      const withInfections = (p: PlayerState): PlayerState => ({
        ...p,
        infectionCards: infectionBySeat.get(p.seat) ?? p.infectionCards ?? [],
      });
      // MA-036 Reaper: "If not defeated with damage equal to its health, trash
      // 1 card with the highest cost attached to your partner." Only an exact
      // defeat (damage dealt === the Infected's health) avoids the penalty.
      const reaperEffect = revealedDef?.infectedEffects?.some(
        e => e.kind === 'trashHighestCostAttachedOnPartnerIfNotExactDefeat') ?? false;
      let reaperPartnerAttached: readonly string[] = player.partnerAttached ?? [];
      let reaperTrashed: readonly string[] = [];
      if (reaperEffect && revealedDef !== undefined) {
        const exactDefeat = outcome.kind === 'defeated' && outcome.damage === outcome.hp;
        if (!exactDefeat) {
          const attached = [...(player.partnerAttached ?? [])];
          let bestId: string | undefined;
          let bestCost = -1;
          for (const id of attached) {
            const cost = cardDef(state, id)?.cost ?? 0;
            if (cost > bestCost) { bestCost = cost; bestId = id; }
          }
          if (bestId !== undefined) {
            reaperPartnerAttached = attached.filter(id => id !== bestId);
            reaperTrashed = [bestId];
          }
        }
      }
      if (outcome.kind === 'defeated') {
        // b4m-ch-023 Carla L1: a pre-defeat choice may have opted to remove the
        // Infected from the game instead. In that case none of its on-defeat
        // Abilities activate and it never becomes a trophy.
        const carlaAbility = abilities.find(a => a.kind === 'removeDefeatedInfectedFromGameForDamage');
        const carlaRemoveSeat = (state.seats[seat] as PlayerState)?.b4mCarlaRemoveTargetSeat;
        const carlaRemove = carlaAbility !== undefined && carlaRemoveSeat !== undefined && carlaRemoveSeat >= 0;
        const carlaRemovedIds = carlaRemove ? [revealedInstanceId] : [];
        // Outbreak: on-defeat infection effects. MA-053 Lisa Trevor is not
        // attached - it goes to the bottom of the Mansion instead.
        let defeatedInfectionInc = 0;
        let defeatedToBottom = false;
        if (revealedDef?.type === 'infected' && !infectedEffectNegated && !carlaRemove) {
          for (const e of revealedDef.infectedEffects ?? []) {
            if (e.kind === 'onDefeatInfectionIncrease') {
              defeatedInfectionInc += e.amount;
              defeatedToBottom = e.toMansionBottom;
            }
          }
        }
        if (!infectedEffectNegated && !carlaRemove) {
          drawInfectionsFor(infectedEffectSeat(), defeatedInfectionInc);
          if (defeatedInfectionInc > 0) zombieBAffected.push(infectedEffectSeat());
        }
        // Mercenaries: CH-051 Barry Burton — when he defeats an infected with
        // 70 or less health, look at the top card of the Mansion; if it is an
        // infected with less health than the one defeated before it this turn,
        // automatically defeat it (the chain continues downward).
        const chainAttachedIds: string[] = [];
        const barryAbility = abilities.find(a => a.kind === 'onDefeatChainLowerHp');
        if (!carlaRemove && barryAbility !== undefined && barryAbility.kind === 'onDefeatChainLowerHp' &&
            (revealedDef.hp ?? 0) <= barryAbility.hpThreshold) {
          let lastHp = revealedDef.hp ?? 0;
          while (mansionDeck.length > 0) {
            const topId = mansionDeck[0];
            if (topId === undefined) break;
            const topDef = cardDef(state, topId);
            if (topDef?.type !== 'infected') break;
            if ((topDef.hp ?? 0) >= lastHp) break;
            mansionDeck = mansionDeck.slice(1);
            chainAttachedIds.push(topId);
            lastHp = topDef.hp ?? 0;
          }
        }
        // The Decoration total is adjusted for the Combo Pile change so MA-077
        // Chicken — worth 0 while in a Combo Pile by itself — is handled. The
        // baseline is the LIVE attached list (a reveal effect may have removed
        // trophies already, e.g. MA-082's Carla Spores).
        const attachedAfterReveal = (state.seats[seat] as PlayerState).attached;
        const newAttachedIds = carlaRemove
          ? [...attachedAfterReveal]
          : [...attachedAfterReveal, revealedInstanceId, ...chainAttachedIds];
        const decorations = player.decorations
          + decorationDelta(state, player.attached, newAttachedIds)
          // JM-001 Jake Muller L2: +amount for each high-Health Infected he
          // defeats (Barry-chain trophies included).
          + jakeDefeatDecorationBonus(state, seat, [revealedInstanceId, ...chainAttachedIds])
          // CW-035 Scoped Colt Anaconda: +1 Decoration per XP paid.
          + magnumDecorationBonus;
        const maximizerXp = (revealedDef.decorations ?? 0) >= 2 &&
          activeSkillEffects(state, seat).some(e => e.kind === 'xpOnDefeatHighDecoration') ? 1 : 0;
        const charDef = cardDef(state, player.characterInstanceId);
        // MA-047 Reinforced Zombie: while attached, the character's Decoration
        // requirement for Level 2 is reduced by `amount` per copy attached.
        let level2At = charDef?.level2At ?? 0;
        for (const aid of newAttachedIds) {
          const ai = state.cards[aid];
          const ad = ai === undefined ? undefined : state.cardDefs[ai.cardId];
          const eff = ad?.infectedEffects?.find(e => e.kind === 'reduceLevel2DecorationRequirement');
          if (eff !== undefined && eff.kind === 'reduceLevel2DecorationRequirement') level2At -= eff.amount;
        }
        const level = charDef !== undefined
          ? levelForDecorations(charDef.level1At, Math.max(level2At, charDef.level1At ?? 0), decorations)
          : player.level;
        const sergeiExploreBonus = exploreOnInfectedDefeat(abilities);
        const singleDefeatHeal = healOnDefeatWithWeaponTag(state, seat, abilities, weapons);
        const newPlayer: PlayerState = applyNightmareGains({
                  ...player,
                  hand: handAfter,
                  playArea: playAreaAfter,
                  discard: discardAfterExplosives,
                  exploresLeft: exploresLeft + sergeiExploreBonus + grantedExplores + crossbowExplore,
                  turnAmmo: turnAmmoAfter,
                  turnGold: turnGoldAfter,
                  mustExplore: false,
                  decorations,
                  level,
                  hp: Math.min(player.hp + singleDefeatHeal, player.maxHp),
                  xp: (player.xp ?? 0) + 1 + maximizerXp + virusMutatesBonus(state).xpBonus,
                  pendingSkillEffects: undefined,
                  pendingBackstab: undefined,
                  attached: carlaRemove || defeatedToBottom ? attachedAfterReveal : [...attachedAfterReveal, revealedInstanceId, ...chainAttachedIds],
                  partnerAttached: reaperPartnerAttached,
                  // CE-008 Low on Ammo: free Pistols are Trashed at end of turn.
                  trashAtEndOfTurn: lowOnAmmoFree
                    ? [...(player.trashAtEndOfTurn ?? []), ...weapons.filter(id => {
                        const wDef = cardDef(state, id);
                        return wDef?.type === 'weapon' && (wDef.weaponTags ?? []).includes('pistol');
                      })]
                    : player.trashAtEndOfTurn,
                  infectionCards: infectionBySeat.get(seat) ?? player.infectionCards ?? [],
                });
        const hasSkip = !carlaRemove && !infectedEffectNegated && (revealedDef?.infectedEffects?.some(e => e.kind === 'skipNextTurnOfAPlayerOnDefeat') ?? false);
        const hasNoActions = !carlaRemove && !infectedEffectNegated && (revealedDef?.infectedEffects?.some(e => e.kind === 'noActionsNextTurnOfAPlayerOnDefeat') ?? false);
        const defeatPrompts = (hasSkip || hasNoActions)
          ? [...state.prompts, {
              id: 'p' + (state.prompts.length + 1),
              seat,
              text: infectedEffectRedirectSeat !== undefined
                ? `This Infected's effect is redirected to ${state.seats[infectedEffectRedirectSeat]?.name ?? 'another Player'}.`
                : 'Choose a player.',
              options: infectedEffectRedirectSeat !== undefined
                ? [String(infectedEffectRedirectSeat)]
                : state.seats.filter(s => !s.dead && !s.downed).map(s => String(s.seat)),
              payload: { kind: hasSkip ? 'skipNextTurn' : 'noActionsNextTurn' },
            }]
          : state.prompts;
        if (defeatedToBottom) {
          const bottomed = sendToBottom({ deck: mansionDeck }, revealedInstanceId);
          mansionDeck = bottomed.deck;
        }
        // Luis Sera (Nightmare) L2: on defeating an Infected, may move any
        // number of cards from the discard pile to the bottom of the Inventory.
        const luisPrompts = movesDiscardToInventoryOnDefeat(abilities) && newPlayer.discard.length > 0
          ? [...defeatPrompts, {
              id: 'p' + (defeatPrompts.length + 1),
              seat,
              text: 'Move any number of cards from your discard to the bottom of your Inventory.',
              options: [...newPlayer.discard, 'DONE'],
              payload: { kind: 'luisSeraDiscardToInventory' },
            }]
          : defeatPrompts;
        // Carlos Oliveira (Alliance) L2: a perfect explore (damage dealt equals
        // the Revealed Infected's health) lets him take one card from his
        // Discard Pile into his hand.
        const carlosPrompts = hasPerfectExploreReward(abilities) &&
          outcome.damage === outcome.hp && newPlayer.discard.length > 0
          ? [...luisPrompts, {
              id: 'p' + (luisPrompts.length + 1),
              seat,
              text: 'Take one card from your Discard Pile into your hand.',
              options: [...newPlayer.discard],
              payload: { kind: 'perfectExploreReward' },
            }]
          : luisPrompts;
        // Mysterious Mask (Nightmare) L1: on defeating an Infected, may trash a
        // card from the discard pile.
        const maskPrompts = trashCardFromDiscardOnInfectedDefeat(abilities) && newPlayer.discard.length > 0
          ? [...carlosPrompts, {
              id: 'p' + (carlosPrompts.length + 1),
              seat,
              text: 'Trash a card from your Discard Pile.',
              options: [...newPlayer.discard, 'Decline'],
              payload: { kind: 'maskTrashDiscard' },
            }]
          : carlosPrompts;
        // Leon S. Kennedy (Nightmare) L1: on defeating an Infected, may trash a
        // discard card then gain one costing up to 20 more.
        const leonPrompts = trashCardFromDiscardGainCardCostingUpTo20MoreOnInfectedDefeat(abilities) && newPlayer.discard.length > 0
          ? [...maskPrompts, {
              id: 'p' + (maskPrompts.length + 1),
              seat,
              text: 'Leon: trash a card from your Discard Pile, then gain a card costing up to 20 more than it.',
              options: [...newPlayer.discard, 'Decline'],
              payload: { kind: 'leonTrashForGain' },
            }]
          : maskPrompts;
        // b4m-ch-023 Carla L1 resolves through the pre-defeat pause
        // (`b4mCarlaAsk`); no post-defeat Carla prompt is queued.
        const carlaPrompts = leonPrompts;
        // MA-030 Cephalo (Las Plagas): on defeat, choose a player who must
        // Explore on their next turn.
        const cephaloPrompt: Prompt | undefined = !carlaRemove && revealedDef?.infectedEffects?.some(
          e => e.kind === 'mustExploreNextTurnOnDefeat') && !infectedEffectNegated
          ? {
              id: 'p' + (carlaPrompts.length + 1),
              seat,
              text: 'Cephalo: choose a player. That player must Explore on their next turn.',
              options: state.seats.filter(s => !s.dead && !s.downed).map(s => String(s.seat)),
              payload: { kind: 'cephaloChoosePlayer' },
            }
          : undefined;
        const cephaloPrompts = cephaloPrompt !== undefined ? [...carlaPrompts, cephaloPrompt] : carlaPrompts;
        // CH-032 Zombie B reacts to any Infection Level rise this explore caused.
        const zombieBDefeatedPrompts = zombieBAffected.flatMap(seatIdx => zombieBPrompts(state, seatIdx, state.version));
        // Mercenaries: on-defeat infected effects + character/weapon abilities
        // (MA-073/074/088/093/094/096/098, CH-047 Chris, WE-044/045/050).
        let defeatFxState: GameState = {
          ...state,
          removed: [...removedAfter, ...reaperTrashed.filter(id => !removedAfter.includes(id))],
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
        };
        const defeatFxPrompts: Prompt[] = [];
        if (!carlaRemove) {
          for (const cid of [revealedInstanceId, ...chainAttachedIds]) {
            const cdef = cardDef(state, cid);
            if (cdef === undefined) continue;
            const r = applyMercenariesDefeatEffects(defeatFxState, { ...mercCtx, revealedInstanceId: cid, revealedDef: cdef });
            defeatFxState = r.state;
            defeatFxPrompts.push(...r.prompts);
          }
          const onDefeatFx = applyMercenariesOnDefeatAbilities(defeatFxState, mercCtx);
          defeatFxState = onDefeatFx.state;
          defeatFxPrompts.push(...onDefeatFx.prompts);
        }
        // AM-006 Ammo x20: raised ONCE per explore (the prompt id keys on the
        // Ammunition instance, so one per defeated Infected would collide).
        const am006Prompt = ammoUpgradePrompt(state, seat);
        if (am006Prompt !== undefined) defeatFxPrompts.push(am006Prompt);

        // Nightmare: on-defeat infected effects (MA-055 Bitores Mendez,
        // MA-057 Jack Krauser, MA-063 Zombie Security Guard, MA-066 Ivy).
        if (!carlaRemove) {
          const nightmareDefeatFx = applyNightmareDefeatEffects(defeatFxState, { seat, revealedInstanceId, revealedDef: revealedDef as CardDef, weapons });
          defeatFxState = nightmareDefeatFx.state;
          defeatFxPrompts.push(...nightmareDefeatFx.prompts);
        }
        // Custom card line: CI-009 shuffles a fresh copy of the named Ooze into
        // the Mansion when it is defeated; MA-000 (ooze) is shuffled straight
        // back when the defeat damage was 80 or less. `defeatFxState` still
        // carries the PRE-reveal deck here, so hand it the local post-reveal
        // `mansionDeck` before the helpers read it.
        defeatFxState = { ...defeatFxState, mansionDeck };
        if (!carlaRemove && !infectedEffectNegated && revealedDef?.type === 'infected') {
          for (const e of revealedDef.infectedEffects ?? []) {
            if (e.kind === 'onDefeatShuffleCardIntoMansion') {
              defeatFxState = shuffleCopyIntoMansion(defeatFxState, e.cardId);
              mansionDeck = defeatFxState.mansionDeck;
            } else if (e.kind === 'onDefeatGainKeyItem') {
              // B4M-MA-009/061: Gain 1 "Key Item" from outside the Game.
              defeatFxState = b4mGainKeyItemFromOutside(defeatFxState, seat);
            } else if (e.kind === 'onDefeatShuffleResourcePile') {
              // B4M-MA-010: "you can shuffle a Resource Pile" (auto-resolved).
              defeatFxState = b4mShuffleRandomResourcePile(defeatFxState);
            }
          }
        }
        // Custom card line: CI-003's 10x Ammo lands after the seat rebuild.
        if (saddlerAmmoGrant > 0) {
          for (const s of defeatFxState.seats) {
            if (!s.dead) defeatFxState = gainAmmoCard(defeatFxState, s.seat, saddlerAmmoGrant);
          }
        }
        // MA-092 reveal gains apply AFTER the explore's own seat updates.
        for (const g of revealGains) defeatFxState = gainCopy(defeatFxState, g.seat, g.cardId);
        // CE-009 Ecliptic Express: the on-defeat trash window. The multi path
        // offered it since batch 1; the single path was missing it, so the
        // common case never prompted. Read the FINAL seat (post-explore discard).
        const eclipticPrompt = eclipticTrashPromptFor(defeatFxState, seat);
        const baseResult: GameState = {
          ...defeatFxState,
          ...nextBase,
          seats: defeatFxState.seats.map(s => (
            s.seat === seat
              ? s
              : { ...s, infectionCards: infectionBySeat.get(s.seat) ?? s.infectionCards ?? [] }
          )),
          mansionDeck,
          rngState: defeatFxState.rngState,
          prompts: [...cephaloPrompts, ...defeatFxPrompts, ...zombieBDefeatedPrompts, ...(eclipticPrompt !== undefined ? [eclipticPrompt] : [])],
          ...(state.infectionDeck !== undefined ? { infectionDeck: outbreakDeck } : {}),
        };
        if (!carlaRemove || carlaRemoveSeat === undefined || carlaAbility === undefined) {
          return baseResult;
        }
        // Remove the Infected from the game (it was never attached above) and
        // then deal Carla's Damage to the chosen Character.
        const carlaCards = { ...baseResult.cards };
        for (const id of carlaRemovedIds) {
          if (carlaCards[id] !== undefined) {
            carlaCards[id] = { ...carlaCards[id]!, location: { zone: 'removed', index: 0, seat } };
          }
        }
        const removedState: GameState = {
          ...baseResult,
          removed: [...baseResult.removed.filter(id => !carlaRemovedIds.includes(id)), ...carlaRemovedIds],
          cards: carlaCards,
        };
        return settleHeldDamageLoss(
          removedState,
          carlaRemoveSeat,
          carlaAbility.kind === 'removeDefeatedInfectedFromGameForDamage' ? carlaAbility.amount : 10,
          false,
        );
      }

      // outcome.kind === 'notDefeated' here (nonInfected can't reach this
      // branch: the reveal was infected; guard for the type system anyway)
      if (outcome.kind !== 'notDefeated') {
        throw new Error('applyAction: explore: unexpected non-infected reveal');
      }
      // JM-001 Jake Muller L1: a hit greater than the threshold trashes the top
      // `count` cards of his Discard Pile. The explore rebuilds the seat below,
      // so the ids are collected here and subtracted from its discard local.
      const jakeTrashed = trashTopFromDiscardIds(state, seat, outcome.damageTaken);
      const leadingIsPartner = exploreLeader === 'partner' && !!player.partnerInstanceId;
      const baseLeadingHp = leadingIsPartner ? (player.partnerHp ?? player.hp) : player.hp;
      // Ada (Nightmare) L2: lethal damage sets her HP to 10 instead of 0 -
      // only when she is the one taking the damage (never a leading partner).
      // CH-015's redirect is deliberately NOT consulted here: it is a player
      // CHOICE resolved after the action (applyDamageTakenHooks), so treating it
      // as automatic would silently suppress another character's ability.
      const damageOnAda = !leadingIsPartner;
      // Mercenaries: Toughness LV.2 (-10 all damage), Luck LV.1 (lethal hit
      // becomes 10 while at 20+ HP), Giant Killing LV.1 (40+ HP Infected deals 0).
      const damageSkillEffects = activeSkillEffects(state, seat);
      // SK-008 Luck LV.2: a declared reaction negates this Damage entirely (the
      // Skill's XP is removed as the printed cost).
      const negateConsumption = consumeNegateDamage(state, seat);
      state = negateConsumption.state;
      const skillReduction = skillDamageReduction(damageSkillEffects);
      const giantThreshold = skillGiantKillingThreshold(damageSkillEffects);
      const skillSuppressed = giantThreshold !== undefined && (revealedDef?.hp ?? 0) >= giantThreshold;
      const skillLethal = skillLethalReplacementAmount(damageSkillEffects);
      // bo-001 Bill L1: +10 Damage whenever an explore does not defeat the
      // Infected on his own turn (this branch is always 'notDefeated').
      const billPenalty = extraDamageTakenWhenNotDefeated(abilities);
      const rawSkillDamage = (skillSuppressed || negateConsumption.negated)
        ? 0
        : Math.max((outcome.damageTaken ?? 0) - skillReduction + billPenalty, 0);
      const effectiveSkillDamage = rawSkillDamage >= baseLeadingHp && baseLeadingHp >= 20 && skillLethal !== undefined
        ? skillLethal
        : rawSkillDamage;
      // MA-054o Kevlar Jacket: a CHOICE (queued below), so it is neither moved
      // nor applied here — `damage` stays the full hit until the player answers.
      const kevlarId = attachedKevlarId(state, seat);
      const kevlar = { state, damage: effectiveSkillDamage, movedIds: [] as readonly string[] };
      // FCH-003 Richard Aiken L2: a fatally wounding hit (damage >= current
      // Health) deals `amount` less damage BEFORE the down check — if his
      // Health stays above 0 the attack is not fatally wounding. Applied to
      // the RAW damage so both the applyRicardoDamage and partner-led
      // branches land on the true post-reduction value (applyHpLoss clamps
      // at 0, which would otherwise erase the difference).
      if (kevlar.damage >= baseLeadingHp) {
        const l2 = abilities.find(a => a.kind === 'fatalWoundDamageReduction');
        if (l2 !== undefined && l2.kind === 'fatalWoundDamageReduction') {
          kevlar.damage = Math.max(kevlar.damage - l2.amount, 0);
        }
      }

      let newLeadingHp: number;
      // cu-006: the raw Damage the Partner would take, before the HP clamp, so
      // a lethal overkill still splits the full hit with Ashley.
      let partnerDamageTaken = 0;
      if (damageOnAda) {
        const ric = applyRicardoDamage(state, seat, baseLeadingHp, kevlar.damage);
        state = ric.state;
        newLeadingHp = ric.hp;
      } else {
        const reduce = player.downed || player.dead ? 0 : ricardoReduction(abilities, kevlar.damage);
        partnerDamageTaken = Math.max(kevlar.damage - reduce, 0);
        newLeadingHp = Math.max(baseLeadingHp - partnerDamageTaken, 0);
        if (reduce > 0) state = queueRicardoL2Prompt(state, seat, kevlar.damage, reduce);
      }
      // MA-054o Kevlar Jacket: "you may move this card to the bottom of the
      // mansion. If you do, that character receives no damage during this turn."
      // A CHOICE that fully prevents the hit; it takes priority over the
      // character reducers because it consumes the jacket.
      const kevlarQueued = kevlarId !== undefined && kevlar.damage > 0 && !player.downed && !player.dead;
      if (kevlarQueued) {
        newLeadingHp = baseLeadingHp;
        state = queueKevlarJacketPrompt(state, seat, kevlar.damage, kevlarId as string, leadingIsPartner);
      }
      // CH-045 HUNK L1: "you can lower that Damage by 20. In that case, Gain 1
      // 'Ammo x10'." The reduction is a CHOICE — hold the leading character at
      // its pre-damage Health (the same mechanism as Jill's hold below) and let
      // the resolver apply the reduced or the full loss. While the prompt is
      // open the seat still has full Health. At most one of these windows can
      // apply to a given leader.
      let reductionQueued = kevlarQueued;
      const hunkReduceAmount = player.downed || player.dead
        ? 0
        : abilities.reduce((sum, a) => (a.kind === 'damageReductionForAmmo' ? sum + a.amount : sum), 0);
      const hunkHeldLoss = hunkReduceAmount > 0 && kevlar.damage > 0 ? kevlar.damage : 0;
      if (hunkHeldLoss > 0) {
        reductionQueued = true;
        newLeadingHp = baseLeadingHp;
        state = queueHunkReductionPrompt(state, seat, hunkHeldLoss, hunkReduceAmount, leadingIsPartner);
      }
      // CC-003 Svetlana L1: hold the leading Character and offer the XP-for-20
      // reduction. `abilities` is the leading character's list, so the ability
      // only fires for the character that actually takes the hit.
      const xpReduceAmount = player.downed || player.dead
        ? 0
        : abilities.reduce((sum, a) => (a.kind === 'damageReductionForXp' ? sum + a.amount : sum), 0);
      if (!reductionQueued && xpReduceAmount > 0
          && (player.xp ?? 0) >= 1 && kevlar.damage > 0) {
        reductionQueued = true;
        newLeadingHp = baseLeadingHp;
        state = queueXpDamageReductionPrompt(state, seat, kevlar.damage, xpReduceAmount, leadingIsPartner);
      }
      // CH-049 Albert Wesker L1: -10 per card in hand, also a CHOICE.
      const weskerAbility = abilities.find(a => a.kind === 'exploreDamageReductionPerHandCard') as
        { amount: number } | undefined;
      if (!reductionQueued && weskerAbility !== undefined && kevlar.damage > 0) {
        const weskerAmount = weskerAbility.amount * handAfter.length;
        if (weskerAmount > 0) {
          reductionQueued = true;
          newLeadingHp = baseLeadingHp;
          state = queueWeskerReductionPrompt(state, seat, kevlar.damage, weskerAmount, leadingIsPartner);
        }
      }
      // B4M-CH-007 Chris L1: once-per-round -10 for an Ammo x10, also a CHOICE.
      if (!reductionQueued && chrisL1Amount > 0 && kevlar.damage > 0) {
        reductionQueued = true;
        newLeadingHp = baseLeadingHp;
        state = queueChrisL1ReductionPrompt(state, seat, kevlar.damage, chrisL1Amount, leadingIsPartner);
      }
      // b4m-ch-014 Leon L2: once-per-round -20 for 10 self-Damage.
      if (!reductionQueued && leonL2Reduction.reduce > 0 && kevlar.damage > 0) {
        reductionQueued = true;
        newLeadingHp = baseLeadingHp;
        state = queueLeonL2ReductionPrompt(state, seat, kevlar.damage, leonL2Reduction.reduce, leonL2Reduction.selfDamage, leadingIsPartner);
      }
      // B4M-CH-005 Jill Valentine L2: when she would take explore Damage
      // (Main leading), hold the Character at her pre-damage Health and offer
      // to Trash 1 card to negate the Damage. Accept keeps the held HP (the
      // resolver trashes the card); Decline applies the loss to the CURRENT
      // Health at resolution. Not offered for partner-led explores, and not
      // wired for the poison / trap / AoE / off-turn damage sites.
      if (!leadingIsPartner && handAfter.length > 0 && abilities.some(a => a.kind === 'trashCardToNegateDamage')) {
        const appliedLoss = baseLeadingHp - newLeadingHp;
        if (appliedLoss > 0) {
          newLeadingHp = baseLeadingHp;
          state = queueJillNegatePrompt(state, seat, appliedLoss, handAfter);
        }
      }
      // cu-006 Ashley L1: Damage dealt to her Partner is split with her, so
      // the Partner keeps its ceil half and Ashley takes the floor half. Held
      // damage windows leave `newLeadingHp` at the pre-hit value; they settle
      // through settleHeldDamageLoss, which splits there instead.
      let newHp = leadingIsPartner ? player.hp : newLeadingHp;
      if (leadingIsPartner && !reductionQueued && partnerDamageTaken > 0) {
        const split = splitPartnerDamage(characterAbilities(state, seat), partnerDamageTaken);
        newLeadingHp = Math.max(baseLeadingHp - split.partnerDamage, 0);
        if (split.mainDamage > 0) {
          const ric = applyRicardoDamage(state, seat, player.hp, split.mainDamage);
          state = ric.state;
          newHp = ric.hp;
        }
      }
      let downed = false;
      let hand: readonly string[] = handAfter;
      // JM-001 Jake Muller L1: the trashed ids leave the Discard Pile.
      const discardAfterJake = discardAfterExplosives.filter(id => !jakeTrashed.includes(id));
      let discard: readonly string[] = discardAfterJake;
      let inventory: readonly string[] = player.inventory;

      let resuscitatePending = false;
      let resuscitatePrompts: Prompt[] = [];
      const liveExploreSeat = state.seats[seat] as PlayerState | undefined;
      // Same guard as the single-Explore path: a Location Reveal that fires
      // while drawing from the Mansion can Down the exploring Character before
      // this point. Its zones were already merged by `flipDown`; merging the
      // pre-Explore snapshot again would duplicate every card.
      if (liveExploreSeat !== undefined && (liveExploreSeat.downed || liveExploreSeat.dead)) {
        const spent = new Set([...playAreaAfter, ...removedAfter, ...jakeTrashed, ...reaperTrashed]);
        inventory = [
          ...liveExploreSeat.inventory.filter(id => !spent.has(id)),
          ...[...handAfter, ...discardAfterJake].filter(id => !liveExploreSeat.inventory.includes(id)),
        ];
        hand = [];
        discard = [];
        downed = liveExploreSeat.downed;
        newHp = liveExploreSeat.hp;
      } else if (newHp === 0) {
        // AC-050 Resuscitate: a holder may trash it from hand or play area to
        // set the Character's Health to 10 instead of downing them. The seat is
        // held at 10 HP while the decision is pending; if nobody trashes a
        // Resuscitate, the down is applied to the CURRENT state at resolution.
        const resuscitateHolders = state.seats.filter(s => !s.dead &&
          [...s.hand, ...s.playArea].some(id => state.cards[id]?.cardId === 'ac-050'));
        if (resuscitateHolders.length > 0) {
          resuscitatePending = true;
          resuscitatePrompts = resuscitateHolders.map(s => ({
            id: `resuscitate-${s.seat}-${state.version}`,
            seat: s.seat,
            text: `${player.name} would be reduced to 0 Health. Trash Resuscitate to set their Health to 10 instead?`,
            options: [...s.hand.filter(id => state.cards[id]?.cardId === 'ac-050'), ...s.playArea.filter(id => state.cards[id]?.cardId === 'ac-050'), 'Decline'],
            payload: { kind: 'resuscitate', targetSeat: String(seat) },
          }));
        } else {
          const flipResult = flipDown(
            {
              hp: newHp,
              maxHp: player.maxHp,
              decorations: player.decorations,
              level: player.level,
              downed: false,
              dead: false,
              hand: handAfter,
              discard: discardAfterJake,
              inventory: player.inventory,
            },
            rngShuffle,
          );
          downed = flipResult.downed;
          hand = flipResult.hand;
          discard = flipResult.discard;
          inventory = flipResult.inventory;
        }
      }

      // MA-025 Duvalia (Las Plagas): "When this infected kills a character, the
      // player with the most decorations gains five Ammo x 10 cards." A pending
      // Resuscitate means the character is not killed yet. The grant is applied
      // AFTER the explore rebuilds the seat below (like CI-003's Ammo), or the
      // rebuilt PlayerState would overwrite the cards added to its discard.
      const duvaliaEffect = revealedDef?.infectedEffects?.find(
        e => e.kind === 'onKillGainAmmoX10ToMostDecorated');
      let duvaliaAmmo: { seat: number; count: number } | undefined;
      if (duvaliaEffect !== undefined && duvaliaEffect.kind === 'onKillGainAmmoX10ToMostDecorated' &&
          !infectedEffectNegated && newLeadingHp <= 0 && !resuscitatePending) {
        const alive = state.seats.filter(s => !s.dead && !s.downed);
        if (alive.length > 0) {
          const maxDeco = Math.max(...alive.map(s => s.decorations));
          const tied = alive.filter(s => s.decorations === maxDeco);
          const bestHp = Math.max(...tied.map(s => s.hp));
          const chosen = tied.filter(s => s.hp === bestHp).map(s => s.seat)[0];
          if (chosen !== undefined) duvaliaAmmo = { seat: chosen, count: duvaliaEffect.count };
        }
      }

      // Outbreak: not-defeated effects (MA-041 Tyrant T-002, MA-046 Web Spinner).
      let outbreakShuffledBack = false;
      if (revealedDef?.type === 'infected') {
        for (const e of revealedDef.infectedEffects ?? []) {
          if (e.kind === 'onNotDefeatedInfectionIncrease') {
            if (infectedEffectNegated) continue;
            drawInfectionsFor(infectedEffectSeat(), e.amount + e.perLevel * player.level);
            zombieBAffected.push(infectedEffectSeat());
          } else if (e.kind === 'onNotDefeatedShuffleBack') {
            const shuffled = shuffleBack({ deck: mansionDeck }, revealedInstanceId, rngShuffle);
            mansionDeck = shuffled.deck;
            outbreakShuffledBack = true;
          } else if (e.kind === 'onNotDefeatedAttachCounter') {
            // Unofficial Expansion: EX-006 Web Spinner / EX-008 Yawn attach a
            // Poison counter to the Character who initiated the Exploration.
            if (infectedEffectNegated) continue;
            state = attachCounterToSeat(state, infectedEffectSeat(), e.counterCardId);
          }
        }
      }

      // Partner Modification: a partner reduced to 0 Health dies — its Skill
      // and any XP on it are Removed from the Game.
      const partnerDied = leadingIsPartner && newLeadingHp <= 0;
      const afterPartnerDeath = partnerDied ? removePartnerSkill(state, seat) : state;
      const newPlayer: PlayerState = applyNightmareGains({
              ...player,
              hand,
              playArea: playAreaAfter,
              discard,
              inventory,
              attached: (state.seats[seat] as PlayerState).attached,
              // EX-006/EX-008 may have attached a Poison counter to this seat
              // since `player` was read — carry the live value forward.
              counters: (state.seats[seat] as PlayerState).counters,
              exploresLeft: exploresLeft + grantedExplores,
              turnAmmo: turnAmmoAfter,
              turnGold: turnGoldAfter,
              mustExplore: false,
              hp: resuscitatePending ? 10 : newHp,
              xp: (player.xp ?? 0) + 1,
              pendingSkillEffects: undefined,
              pendingBackstab: undefined,
              ...(leadingIsPartner ? { partnerHp: newLeadingHp } : {}),
              partnerAttached: reaperPartnerAttached,
              ...(partnerDied
                ? {
                    partnerInstanceId: undefined,
                    partnerAttached: undefined,
                    partnerLeading: undefined,
                    partnerSkillId: undefined,
                    partnerHp: undefined,
                    partnerMaxHp: undefined,
                  }
                : {}),
              downed,
              ...(liveExploreSeat !== undefined && liveExploreSeat.dead ? { dead: true } : {}),
              // CE-008 Low on Ammo: free Pistols are Trashed at end of turn.
              trashAtEndOfTurn: lowOnAmmoFree
                ? [...(player.trashAtEndOfTurn ?? []), ...weapons.filter(id => {
                    const wDef = cardDef(state, id);
                    return wDef?.type === 'weapon' && (wDef.weaponTags ?? []).includes('pistol');
                  })]
                : player.trashAtEndOfTurn,
              infectionCards: infectionBySeat.get(seat) ?? player.infectionCards ?? [],
            });
      const removedFinal = partnerDied
        ? [...removedAfter, ...afterPartnerDeath.removed.filter(id => !removedAfter.includes(id))]
        : removedAfter;
      const removedWithReaper = [
        ...removedFinal,
        ...reaperTrashed.filter(id => !removedFinal.includes(id)),
        // JM-001 Jake Muller L1.
        ...jakeTrashed.filter(id => !removedFinal.includes(id)),
        // Alliance Partner Modification (3) PARTNER DEATH: trash every card the
        // dead Partner had attached.
        ...(partnerDied ? reaperPartnerAttached.filter(id => !removedFinal.includes(id)) : []),
      ];

      // Mercenaries: not-defeated infected effects (MA-075/078/079/082/090).
      // Applied on top of the post-explore player so max-HP / inventory / ammo
      // changes are not overwritten by the explore's own updates.
      state = {
        ...afterPartnerDeath,
        removed: removedWithReaper,
        mansionDeck,
        seats: afterPartnerDeath.seats.map(s => (s.seat === seat ? newPlayer : s)),
      };
      // MA-025 Duvalia's Ammo x10 grant lands after the seat rebuild above.
      if (duvaliaAmmo !== undefined) {
        state = gainAmmoCard(state, duvaliaAmmo.seat, duvaliaAmmo.count);
      }
      // CS-007 Defense Lv.1: its -10 is already inside `outcome.damageTaken`;
      // latch the once-per-turn window now that the hit landed.
      if ((outcome.damageTaken ?? 0) > 0) {
        state = b4mCampaignMarkDefenseUsed(state, seat);
      }
      const notDefeatedFx = infectedEffectNegated
        ? { state, prompts: [] as Prompt[], infectedShuffledBack: false, explorerSelfDamage: 0 }
        : applyMercenariesNotDefeatedEffects(state, mercCtx);
      state = notDefeatedFx.state;
      // "When not Defeated" damage aimed at the exploring Character lands on the
      // rebuilt seat here (the multi-Explore path folds it into its own rebuild).
      const explorerNotDefeatedDamage = notDefeatedFx.explorerSelfDamage ?? 0;
      if (explorerNotDefeatedDamage > 0) {
        state = dealDamageToCharacter(state, seat, explorerNotDefeatedDamage);
      }
      mansionDeck = state.mansionDeck;
      if (notDefeatedFx.prompts.length > 0) {
        state = { ...state, prompts: [...state.prompts, ...notDefeatedFx.prompts] };
      }

      // Custom card line: CI-001 Oscar tramples the exploring Character when
      // he is not defeated, trashing the highest-Damage Weapon(s) they used.
      if (!infectedEffectNegated && revealedDef?.type === 'infected' &&
          (revealedDef.infectedEffects ?? []).some(e => e.kind === 'onNotDefeatedTrashHighestDamageUsedWeapons')) {
        state = trashHighestDamageUsedWeapons(state, weapons);
      }
      // Custom card line: CI-003's 10x Ammo lands after the seat rebuild.
      if (saddlerAmmoGrant > 0) {
        for (const s of state.seats) {
          if (!s.dead) state = gainAmmoCard(state, s.seat, saddlerAmmoGrant);
        }
      }

      // B4M-CH-007 Chris L1's once-per-round -10 / Ammo x10 is a CHOICE now:
      // offered at the damage site and settled by the `chrisL1DamageReduction`
      // resolver (which consumes the round latch and pays the Ammo).

      // Nightmare: on-not-defeated infected effects (MA-054 Osmund Saddler).
      const nightmareNotDefeatedFx = applyNightmareNotDefeatedEffects(state, { seat, revealedInstanceId, revealedDef: revealedDef as CardDef, weapons });
      state = nightmareNotDefeatedFx.state;
      // MA-092 reveal gains apply AFTER the explore's own seat updates.
      for (const g of revealGains) state = gainCopy(state, g.seat, g.cardId);

      const insertEffect = revealedDef?.infectedEffects?.find(e => e.kind === 'onNotDefeatedInsertIntoMansionAt');
      const insertPosition = !infectedEffectNegated && insertEffect !== undefined && insertEffect.kind === 'onNotDefeatedInsertIntoMansionAt'
        ? insertEffect.position
        : undefined;
      // AH-001 Abandon All Hope: if active and this is the Boss, the player is
      // asked afterwards whether to shuffle it into the top 10 (ah001Choose
      // below). The Boss takes the normal not-defeated disposition for now.
      const isBoss = state.endInfectedCardId !== undefined && revealedDef?.id === state.endInfectedCardId;
      // B4M-CH-008 Chris L2: once per round, the first not-defeated Infected
      // on his own turn may go on TOP of the Mansion (even the BOSS). A CHOICE,
      // so mark it used now and offer chrisL2TopChoose after the normal
      // disposition — the handler moves it to the top.
      const chrisL2Top = outcome.kind === 'notDefeated' && chrisL2TopOfMansion(state, seat);
      if (chrisL2Top) state = markChrisL2TopUsed(state, seat);
      if (insertPosition !== undefined) {
        const inserted = insertAt({ deck: mansionDeck }, revealedInstanceId, insertPosition);
        mansionDeck = inserted.deck;
      } else if (outcome.shuffleBack) {
        const shuffled = shuffleBack({ deck: mansionDeck }, revealedInstanceId, rngShuffle);
        mansionDeck = shuffled.deck;
      } else if (!outbreakShuffledBack && !notDefeatedFx.infectedShuffledBack) {
        const bottomed = sendToBottom({ deck: mansionDeck }, revealedInstanceId);
        mansionDeck = bottomed.deck;
      }

      // AH-001 Abandon All Hope: "you can shuffle it into the top 10 cards of
      // the Mansion instead" — a CHOICE, so offer it once the Boss has taken
      // the normal disposition. The handler moves it to the top 10.
      const ah001Prompt: Prompt | undefined = state.storyModeBossShuffleActive === true
        && isBoss
        && outcome.kind === 'notDefeated'
        && mansionDeck.includes(revealedInstanceId)
        ? {
          id: `ah001-${seat}-${revealedInstanceId}-v${state.version}`,
          seat,
          text: 'Abandon All Hope: shuffle the Boss into the top 10 cards of the Mansion?',
          options: ['Shuffle to top 10', 'Leave it'],
          payload: { kind: 'ah001Choose', instanceId: revealedInstanceId },
        }
        : undefined;

      // B4M-CH-008 Chris L2: "you can put it on top of the Mansion" — a CHOICE.
      const chrisL2Prompt: Prompt | undefined = chrisL2Top && mansionDeck.includes(revealedInstanceId)
        ? {
          id: `chrisL2-${seat}-${revealedInstanceId}-v${state.version}`,
          seat,
          text: 'Chris Redfield L2: put this Infected on top of the Mansion?',
          options: ['Put on top', 'Leave it'],
          payload: { kind: 'chrisL2TopChoose', instanceId: revealedInstanceId },
        }
        : undefined;

      // CH-032 Zombie B reacts to any Infection Level rise this explore caused.
      const zombieBNotDefeatedPrompts = zombieBAffected.flatMap(seatIdx => zombieBPrompts(state, seatIdx, state.version));

      return {
        ...state,
        ...nextBase,
        seats: state.seats.map(s => (
          s.seat === seat
            ? s
            : { ...s, infectionCards: infectionBySeat.get(s.seat) ?? s.infectionCards ?? [] }
        )),
        mansionDeck,
        rngState: state.rngState,
        ...(outcome.kind === 'notDefeated' && (revealedDef?.attack ?? 0) > 0 ? { infectedDamageThisRound: true } : {}),
        prompts: [...state.prompts, ...resuscitatePrompts, ...zombieBNotDefeatedPrompts,
          ...(ah001Prompt !== undefined ? [ah001Prompt] : []),
          ...(chrisL2Prompt !== undefined ? [chrisL2Prompt] : [])],
        ...(resuscitatePending ? { pendingResuscitate: { seat } } : {}),
        ...(state.infectionDeck !== undefined ? { infectionDeck: outbreakDeck } : {}),
      };

          })();
          // NOTE: the Bedroom's reveal block is deliberately NOT cleared here —
          // the explore that reveals it must leave it armed for the turn.
          // Clock mode: apply the On Reveal effects of every Location that
          // entered play during this Explore to the FINAL state — the branches
          // above rebuild the acting seat from a pre-explore snapshot, so a
          // mid-case application would be dropped. The combat-timing flags
          // were already applied at draw time (idempotent setters).
          let clockFinal = exploreResult;
          for (const locId of clockRevealed) clockFinal = applyRevealEffects(clockFinal, locId, seat);
          // CH-023 David King L2: the park marker must survive while the window is
          // open (`davidKnifeAsk` set), and is dropped once the re-dispatched
          // explore has actually completed.
          if (clockFinal.davidKnifeAsk === undefined && clockFinal.seats[seat]?.davidKnifePending === true) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, davidKnifePending: undefined } : s)) };
          }
          // PR-004 / PR-007: same lifecycle for the pre-reveal explore park.
          if (clockFinal.exploreChoiceAsk === undefined && clockFinal.seats[seat]?.exploreChoicePending === true) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, exploreChoicePending: undefined } : s)) };
          }
          // cu-004 Ashley L1: same lifecycle — the marker survives while her
          // window is open and is dropped once the re-dispatched explore ran.
          if (clockFinal.ashleyAsk === undefined && clockFinal.seats[seat]?.ashleyExplorePending === true) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, ashleyExplorePending: undefined } : s)) };
          }
          // Back For More Assist: the +Damage grant and the "window already
          // offered" marker last for exactly one Explore. They are dropped
          // once the re-dispatched Explore has actually resolved.
          if (clockFinal.b4mAssistAsk === undefined && clockFinal.seats[seat]?.b4mAssistBonusDamage !== undefined) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, b4mAssistBonusDamage: undefined } : s)) };
          }
          if (clockFinal.b4mAssistAsk === undefined && clockFinal.seats[seat]?.b4mAssistPending === true) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, b4mAssistPending: undefined } : s)) };
          }
          // LO-004 Crash Site: same one-Explore lifecycle for its reaction
          // window marker.
          if (clockFinal.b4mExplosiveAsk === undefined && clockFinal.seats[seat]?.b4mExplosivePending === true) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, b4mExplosivePending: undefined } : s)) };
          }
          // LO-019 Tall Oaks - Crypt: drop the "guess already asked" marker once
          // the re-dispatched Explore resolves. The guess itself is consumed by
          // the post-action check.
          if (clockFinal.b4mGuessAsk === undefined && clockFinal.seats[seat]?.b4mGuessPending === true) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, b4mGuessPending: undefined } : s)) };
          }
          // Back For More Co-Op allocation: the chosen Defeat set and the
          // "prompt already answered" marker last for exactly one Explore.
          if (clockFinal.b4mAllocationAsk === undefined && clockFinal.seats[seat]?.b4mAllocationChoice !== undefined) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, b4mAllocationChoice: undefined } : s)) };
          }
          // MA-037CM: the chosen zeroed Weapon lasts for exactly one Explore.
          if (clockFinal.b4mZeroWeaponAsk === undefined && clockFinal.seats[seat]?.b4mZeroWeaponChoice !== undefined) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, b4mZeroWeaponChoice: undefined } : s)) };
          }
          // CE-008 Low on Ammo: the answer lasts for exactly one Explore (and
          // is dropped once the re-dispatched Explore resolves).
          if (clockFinal.exploreChoiceAsk === undefined && clockFinal.seats[seat]?.lowOnAmmoChoice !== undefined) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, lowOnAmmoChoice: undefined } : s)) };
          }
          // MA-092: the chosen Character lasts for exactly one Explore.
          if (clockFinal.b4mCvirusAsk === undefined && clockFinal.seats[seat]?.b4mCvirusTargetSeat !== undefined) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, b4mCvirusTargetSeat: undefined } : s)) };
          }
          // MA-092 / Jake / Ada / Carla one-Explore windows.
          if (clockFinal.b4mCvirusTrashAsk === undefined && clockFinal.seats[seat]?.b4mCvirusTrashPending === true) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, b4mCvirusTrashPending: undefined } : s)) };
          }
          if (clockFinal.b4mJakeGoldAsk === undefined && clockFinal.seats[seat]?.b4mJakeGoldPending === true) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, b4mJakeGoldPending: undefined } : s)) };
          }
          if (clockFinal.b4mAdaPeekAsk === undefined && clockFinal.seats[seat]?.b4mAdaPeekPending === true) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, b4mAdaPeekPending: undefined } : s)) };
          }
          if (clockFinal.b4mCarlaAsk === undefined && clockFinal.seats[seat]?.b4mCarlaRemoveTargetSeat !== undefined) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, b4mCarlaRemoveTargetSeat: undefined } : s)) };
          }
          if (clockFinal.b4mAllocationAsk === undefined && clockFinal.seats[seat]?.b4mAllocationPending === true) {
            clockFinal = { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, b4mAllocationPending: undefined } : s)) };
          }
          let leveled = arklayWasArmed
            ? { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, arklayArmed: undefined } : s)) }
            : (clockFinal.seats.some(s => s.seat === seat && s.firstExploreDamageBonus !== undefined)
              ? { ...clockFinal, seats: clockFinal.seats.map(s => (s.seat === seat ? { ...s, firstExploreDamageBonus: undefined } : s)) }
              : clockFinal);
          // b4m-ch-022 Agent: "When Agent becomes Level 1/2, choose ..." — the
          // choice is offered immediately after the Explore that reaches the
          // level, so the discount / bonus is usable for the rest of that turn.
          const beforeLevel = state.seats[seat]?.level ?? 0;
          const agentSeat = leveled.seats[seat];
          const afterLevel = agentSeat?.level ?? beforeLevel;
          if (agentSeat !== undefined && afterLevel > beforeLevel) {
            const agentCharDef = leveled.cardDefs[leveled.cards[agentSeat.characterInstanceId]?.cardId ?? ''];
            const unlocked = abilitiesForLevel(agentCharDef?.abilities, afterLevel);
            const newPrompts: Prompt[] = [];
            if (beforeLevel < 1 && afterLevel >= 1
              && agentSeat.agentCardType === undefined
              && unlocked.some(a => a.kind === 'chosenCardTypeBuyDiscount')
              && !leveled.prompts.some(p => p.payload?.kind === 'agentChooseCardType')) {
              newPrompts.push({
                id: `ability-${seat}-agent-card-v${leveled.version}`,
                seat,
                text: 'Agent: choose a card type. Cards of that type cost 10 less to buy.',
                options: ['weapon', 'ammunition', 'item', 'action', 'infected', 'character', 'Decline'],
                payload: { kind: 'agentChooseCardType' },
              });
            }
            if (beforeLevel < 2 && afterLevel >= 2
              && agentSeat.agentWeaponType === undefined
              && unlocked.some(a => a.kind === 'knifeAndChosenWeaponTypeBonus')
              && !leveled.prompts.some(p => p.payload?.kind === 'agentChooseWeaponType')) {
              const weaponTypes = [...new Set(
                Object.values(leveled.cardDefs)
                  .filter(d => d.type === 'weapon' && d.weaponType !== undefined)
                  .map(d => d.weaponType as string),
              )].sort();
              if (weaponTypes.length > 0) {
                newPrompts.push({
                  id: `ability-${seat}-agent-weapon-v${leveled.version}`,
                  seat,
                  text: 'Agent: choose a Weapon type. With a Knife and that type he deals +10 Damage.',
                  options: [...weaponTypes, 'Decline'],
                  payload: { kind: 'agentChooseWeaponType' },
                });
              }
            }
            if (newPrompts.length > 0) {
              leveled = { ...leveled, prompts: [...leveled.prompts, ...newPrompts] };
            }
          }
          return leveled;
        }

    case 'removeAttachedItem': {
      const { seat, instanceId } = action;
      const player = state.seats[seat] as PlayerState;
      const def = cardDef(state, instanceId);
      const effect = (def?.itemEffects ?? []).find(e => e.kind === 'attachThenRemoveForCardsAndGold');
      if (def === undefined || effect === undefined || effect.kind !== 'attachThenRemoveForCardsAndGold') {
        return { ...state, ...nextBase };
      }
      if (!player.attached.includes(instanceId)) return { ...state, ...nextBase };
      let s: GameState = {
        ...state,
        ...nextBase,
        seats: state.seats.map(x => (x.seat === seat
          ? { ...x, attached: x.attached.filter(id => id !== instanceId), turnGold: x.turnGold + effect.gold }
          : x)),
        removed: [...state.removed, instanceId],
      };
      if (effect.cards > 0) {
        const d = drawWithReshuffle({ deck: player.inventory, discard: player.discard, count: effect.cards, rngState: s.rngState });
        s = {
          ...s,
          rngState: d.rngState,
          seats: s.seats.map(x => (x.seat === seat
            ? { ...x, hand: [...x.hand, ...d.hand], inventory: d.deck, discard: d.discard }
            : x)),
        };
      }
      return s;
    }

    case 'buy': {
      const { seat, pileId } = action;
      const player = state.seats[seat] as PlayerState;
      const pile = state.marketPiles[pileId];
      if (pile === undefined) {
        throw new Error('applyAction: buy: unknown pile: ' + pileId);
      }
      const boughtInstanceId = pile.cards[0] as string;
      const boughtDef = cardDef(state, boughtInstanceId);
      // Mikhail Victor L1 / Billy Coen L1: weapons cost `amount` less to buy
      // (Billy's reduction is tag-scoped to melee). Shared helper so the
      // apply path and validate's affordability check cannot drift.
      const cost = Math.max(0, buyCostAfterReduction(characterAbilities(state, seat), boughtDef, player.agentCardType)
        - locationBuyCostReduction(state, seat) + b4mBuyCostSurcharge(state, boughtDef));

      // Carlos Oliveira L2: on buy card cost >= threshold, +amount explore.
      const charInst = state.cards[player.characterInstanceId];
      const charDef = charInst === undefined ? undefined : state.cardDefs[charInst.cardId];

      // Carlos Oliveira L2: on buy card cost >= threshold, +amount explore.
      const exploreAbility = charDef?.abilities !== undefined
        ? abilitiesForLevel(charDef.abilities, player.level).find(a => a.kind === 'exploreOnBuyCardCostAtLeast')
        : undefined;
      const boughtCost = boughtDef?.cost ?? 0;
      const bonusExplores = (exploreAbility !== undefined && boughtCost >= (exploreAbility as { threshold: number }).threshold)
        ? (exploreAbility as { amount: number }).amount
        : 0;

      // Complete the purchase. Shared by the buy action and the Bar's
      // buy-with-XP-token choice so the two cannot drift.
      const completeBuy = (base: GameState): GameState => {
        const p = base.marketPiles[pileId];
        const instId = p?.cards[0];
        const def = instId === undefined ? undefined : cardDef(base, instId);
        const c = Math.max(0, buyCostAfterReduction(characterAbilities(base, seat), def, base.seats[seat]?.agentCardType)
          - locationBuyCostReduction(base, seat) + b4mBuyCostSurcharge(base, def));
        const pl = base.marketPiles[pileId];
        const piles = { ...base.marketPiles, [pileId]: { pileId, cards: (pl?.cards ?? []).slice(1) } };
        let out: GameState = {
          ...base,
          ...nextBase,
          seats: base.seats.map(x => (x.seat === seat ? {
            ...x,
            turnGold: x.turnGold - c,
            buysLeft: x.buysLeft - 1,
            exploresLeft: x.exploresLeft + bonusExplores,
          } : x)),
          marketPiles: piles,
        };
        out = gainCard(out, {
          seat,
          cardId: def?.id ?? '',
          instanceId: instId,
          destination: 'discard',
          reason: 'buy',
        });
        // Back For More Key Item: "When you Gain this Item, attach it to your
        // Character."
        if (instId !== undefined) out = b4mAttachKeyItem(out, seat, instId);
        return out;
      };

      // Exhibition Room (loc-045): buying an action/weapon from a tokened pile
      // moves that XP onto the Exhibition card (no personal XP cost, no Bar
      // choice). Runs before the Bar gate so the token is gone before it checks.
      if (exhibitionInPlay(state) && pileHasXpToken(state, pileId) && (boughtDef?.type === 'action' || boughtDef?.type === 'weapon')) {
        const exId = locationInstanceId(state, 'loc-045');
        if (exId !== undefined) {
          state = addCardXp(state, exId, 1);
          state = { ...state, xpTokens: (state.xpTokens ?? []).filter(id => id !== pileId) };
        }
      }

      // Fan Location (Bar): a token on the pile makes the buyer expend XP —
      // 1 XP to buy with the token still on the next card, 2 XP to strip it.
      // The choice handler calls completeBuy DIRECTLY, so this gate runs once.
      if (pileHasXpToken(state, pileId) && !state.prompts.some(p => p.payload?.kind === 'buyXpChoice')) {
        const xp = player.xp ?? 0;
        if (xp < 1) return { ...state, ...nextBase };
        const opts: string[] = ['Keep the token (1 XP)'];
        if (xp >= 2) opts.push('Remove the token (2 XP)');
        return {
          ...state,
          ...nextBase,
          prompts: [...state.prompts, {
            id: `buy-xp-${seat}-${pileId}-v${state.version}`,
            seat,
            text: `${boughtDef?.name ?? 'That card'} carries an XP token. Spend XP to buy it?`,
            options: opts,
            payload: { kind: 'buyXpChoice', pileId, cost: String(cost) },
          }],
        };
      }

      // completeBuy charges the gold/Buy, pops the pile and gains the card
      // (instance-preserving, so the physical card keeps its identity).
      let s: GameState = applyBuyOnAmmoBonus(completeBuy(state), seat, boughtDef);
      // The log entry only carries the pileId, and a single-card pile is empty
      // by the time the history is rendered — record the physical card so the
      // line can still name it (the custom EX piles are all single-card).
      {
        const log = [...s.log];
        const last = log[log.length - 1];
        if (last !== undefined && last.action.type === 'buy') {
          log[log.length - 1] = { ...last, action: { ...last.action, instanceId: boughtInstanceId } };
        }
        s = { ...s, log };
      }

      // CH-050 Rebecca Chambers (Mercenaries) L1: "When you buy a card, you may
      // move that card to another player's discard pile."
      if (seatAbilities(s, seat).some(a => a.kind === 'buyRedirectToPlayerDiscard')) {
        const others = s.seats.filter(x => x.seat !== seat && !x.dead && !x.downed);
        if (others.length > 0) {
          return {
            ...s,
            prompts: [...s.prompts, {
              id: `rebecca-buy-${seat}-v${s.version}`,
              seat,
              text: `Move ${boughtDef?.name ?? 'the bought card'} to another player's discard pile?`,
              options: [...others.map(x => String(x.seat)), 'Keep'],
              payload: { kind: 'rebeccaBuyRedirect', instanceId: boughtInstanceId },
            }],
          };
        }
      }

      // Fan Location (Terrace): the first action card bought from a market pile
      // this turn may be played immediately and for free (costs 1 Action). The
      // printed "you may play it" is a CHOICE, so ask; answering yes arms
      // `pendingFreeActionInstanceId`, which the applyAction wrapper plays.
      if (hasFreeActionPlay(s, seat)
        && (boughtDef?.type === 'action')
        && (s.seats[seat] as PlayerState).actionsLeft >= 1) {
        // Move it to hand first: playActionCard requires the card in hand.
        const inDiscard = (s.seats[seat] as PlayerState).discard.includes(boughtInstanceId);
        s = {
          ...s,
          seats: s.seats.map(x => (x.seat === seat
            ? {
              ...x,
              hand: inDiscard ? [...x.hand, boughtInstanceId] : x.hand,
              discard: inDiscard ? x.discard.filter(id => id !== boughtInstanceId) : x.discard,
              freeActionPlayAvailable: false,
            }
            : x)),
        };
        const ver = s.version + 1;
        s = {
          ...s,
          version: ver,
          prompts: [...s.prompts, {
            id: `loc014-${seat}-${boughtInstanceId}-v${ver}`,
            seat,
            text: `${boughtDef?.name ?? 'Action card'}: play it for free?`,
            options: ['Play it', 'Leave in Hand'],
            payload: { kind: 'loc014Choose', instanceId: boughtInstanceId },
          }],
        };
      }

      return s;
    }

    case 'useCharacterAbility': {
          const { seat, abilityIndex } = action;
          const player = state.seats[seat] as PlayerState;
          // Alliance Partner Modification: the ability may belong to the Main
          // character or to the Partner.
          // Aya Brea L2: `borrowedFrom` names ANOTHER character on the table;
          // that character's def/level supply the ability, while the grant on
          // this seat authorises the activation.
          let source = characterSource(state, seat, action.character ?? 'main');
          if (action.borrowedFrom !== undefined) {
            const donor = state.seats.find(s => s.seat !== seat && !s.dead && !s.downed
              && state.cardDefs[state.cards[s.characterInstanceId]?.cardId ?? '']?.id === action.borrowedFrom);
            source = donor === undefined ? undefined : characterSource(state, donor.seat, 'main');
          }
          const charDef = source?.def;
          const ability = charDef?.abilities?.[abilityIndex];
          if (charDef === undefined || ability === undefined) {
            // validate already guaranteed these exist; guard for the type system.
            return { ...state, ...nextBase };
          }
          const promptId = `ability-${seat}-v${nextBase.version}-${abilityIndex}`;
          switch (ability.kind) {
            case 'moveMansionBottomToTop': {
              // lo-001 Louis L1: move the Mansion's bottom card to the top.
              const deck = state.mansionDeck;
              const bottom = deck[deck.length - 1];
              if (bottom === undefined) return { ...state, ...nextBase };
              return {
                ...state,
                ...nextBase,
                mansionDeck: deck.length < 2 ? deck : [bottom, ...deck.slice(0, -1)],
              };
            }
            case 'plusDamageThisTurn': {
              // Barry L1: one of Barry's weapons gets +amount damage this turn
              // (once per turn — enforced by validate's log scan, which stops
              // at this seat's last endTurn). Do NOT record this in
              // `usedStartOfTurnAbilities`: that flag is for abilities fired by
              // a TURN-START prompt, and it is only cleared in `startTurn`, so
              // flagging a manual ability here blocked it forever after an
              // endTurn (the "usable again next turn" regression).
              return {
                ...state,
                ...nextBase,
                seats: state.seats.map(s =>
                  s.seat === seat
                    ? { ...player, weaponDamageBonusThisTurn: player.weaponDamageBonusThisTurn + ability.amount }
                    : s,
                ),
              };
            }
            case 'xpForPlusDamageThisTurn': {
              // CC-003 Svetlana L2: "During your turn, you may remove an XP to
              // have her deal an additional 20 Damage this turn." Repeatable as
              // printed — each XP buys another +amount; validate rejects the
              // activation once the seat has no XP left.
              if ((player.xp ?? 0) < 1) return { ...state, ...nextBase };
              return {
                ...state,
                ...nextBase,
                seats: state.seats.map(s =>
                  s.seat === seat
                    ? {
                        ...s,
                        xp: (s.xp ?? 0) - 1,
                        weaponDamageBonusThisTurn: s.weaponDamageBonusThisTurn + ability.amount,
                      }
                    : s,
                ),
              };
            }
            case 'herbTrashForActionOrExplore': {
              // PR-003 George Hamilton L1: trash a Herb from hand; a Green Herb
              // gives +1 Action this turn, a Red Herb +1 Explore. Other Herbs are
              // still legal trashes but grant nothing (the print names only those
              // two). Once per turn is enforced by validate's log scan.
              const herbs = player.hand.filter(id =>
                (cardDef(state, id)?.name ?? '').includes('Herb'));
              if (herbs.length === 0) return { ...state, ...nextBase };
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'George Hamilton: trash a "Herb" card from your hand?',
                    options: [...herbs, 'Decline'],
                    payload: { kind: 'georgeHerbTrash' },
                  },
                ],
              };
            }
            case 'drawOncePerTurnIfMaxHpAtMost': {
              // PR-005 Albert Wesker L1: +1 card. The Maximum-Health gate lives in
              // validate, which rejects the activation above the threshold.
              const d = drawWithReshuffle({
                deck: player.inventory,
                discard: player.discard,
                count: 1,
                rngState: state.rngState,
              });
              return {
                ...state,
                ...nextBase,
                rngState: d.rngState,
                seats: state.seats.map(s => (s.seat === seat
                  ? { ...player, hand: [...player.hand, ...d.hand], inventory: d.deck, discard: d.discard }
                  : s)),
              };
            }
            case 'drawOncePerTurnIfInventoryAtLeast': {
              // b4m-ch-011 Piers L2: +1 card while the Inventory has at least
              // `count` cards. The Inventory gate lives in validate; the log
              // scan makes it once per turn.
              const d = drawWithReshuffle({
                deck: player.inventory,
                discard: player.discard,
                count: 1,
                rngState: state.rngState,
              });
              return {
                ...state,
                ...nextBase,
                rngState: d.rngState,
                seats: state.seats.map(s => (s.seat === seat
                  ? { ...player, hand: [...player.hand, ...d.hand], inventory: d.deck, discard: d.discard }
                  : s)),
              };
            }
            case 'spendActionDrawOneAndGrantActionNextTurn': {
              // b4m-ch-002 Jake L1: pay 1 Action, draw 1 card, and give
              // another Player +1 Action at the start of their next turn.
              const d = drawWithReshuffle({
                deck: player.inventory,
                discard: player.discard,
                count: 1,
                rngState: state.rngState,
              });
              const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed);
              const selfAfter = {
                ...player,
                hand: [...player.hand, ...d.hand],
                inventory: d.deck,
                discard: d.discard,
                actionsLeft: player.actionsLeft - 1,
              };
              let seats = state.seats.map(s => (s.seat === seat ? selfAfter : s));
              if (others.length === 1) {
                // Only one possible recipient: no choice to make.
                const targetSeat = others[0]!.seat;
                seats = seats.map(s => (s.seat === targetSeat
                  ? { ...s, bonusActionsAtTurnStart: (s.bonusActionsAtTurnStart ?? 0) + 1 }
                  : s));
                return { ...state, ...nextBase, rngState: d.rngState, seats };
              }
              return {
                ...state,
                ...nextBase,
                rngState: d.rngState,
                seats,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Jake Muller: choose a Player to get +1 Action at the start of their next turn.',
                    options: others.map(s => String(s.seat)),
                    payload: { kind: 'jakeGiveActionNextTurn' },
                  },
                ],
              };
            }
            case 'meleeWeaponFromDiscardToHand': {
              // b4m-ch-002 Jake L2: choose a "Melee" Weapon in the Discard
              // Pile and move it to hand. The availability gate lives in
              // validate; the log scan makes it once per turn.
              const melee = player.discard.filter(id => {
                const def = cardDef(state, id);
                return def?.type === 'weapon' && (def.weaponTags ?? []).includes('melee');
              });
              if (melee.length === 0) return { ...state, ...nextBase };
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Jake Muller: move a "Melee" Weapon from your Discard Pile to your Hand.',
                    options: melee,
                    payload: { kind: 'jakeMeleeFromDiscard' },
                  },
                ],
              };
            }
            case 'exploreOncePerTurnIfMaxHpAtMost': {
              // PR-005 Albert Wesker L2: +1 Explore (same Maximum-Health gate).
              return {
                ...state,
                ...nextBase,
                seats: state.seats.map(s => (s.seat === seat
                  ? { ...player, exploresLeft: player.exploresLeft + 1 }
                  : s)),
              };
            }
            case 'attachCardFaceDownToCharacter': {
              // PR-006 Yoko Suzuki L1 (and the fan CH-016 print): attach a card
              // from hand face down; a card already attached by this effect moves
              // back to hand. Once per turn is enforced by validate's log scan.
              if (player.hand.length === 0) return { ...state, ...nextBase };
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Attach a card from your hand to this Character, face down?',
                    options: [...player.hand, 'Decline'],
                    payload: { kind: 'attachFaceDownChoice' },
                  },
                ],
              };
            }
            case 'nameTypeRevealInventoryTop': {
              // PR-007 Alyssa Ashcroft L2: name a card type, reveal the top of the
              // Inventory; on a match draw it and get +1 Explore this turn.
              if (player.inventory.length === 0) return { ...state, ...nextBase };
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Alyssa Ashcroft: name a card type to reveal the top of your Inventory?',
                    options: ['action', 'item', 'weapon', 'ammunition', 'infected', 'character', 'Decline'],
                    payload: { kind: 'alyssaNameType' },
                  },
                ],
              };
            }
            case 'fullHpBowBuffAndMansionPeek': {
              // b4m-ch-019 Ada L2: at full Health, give Bow Weapons +amount
              // Damage this turn. The printed "when you Explore, look at the top
              // card of the Mansion" half is handled by the pre-Reveal window in
              // the `explore` case (it fires whenever Ada explores with a Bow).
              return {
                ...state,
                ...nextBase,
                seats: state.seats.map(x => {
                  if (x.seat !== seat) return x;
                  const bowIds = [...x.hand, ...x.playArea].filter(id => cardDef(state, id)?.weaponType === 'bow');
                  if (bowIds.length === 0) return x;
                  const weaponDamageBonusById = { ...(x.weaponDamageBonusById ?? {}) };
                  for (const id of bowIds) weaponDamageBonusById[id] = (weaponDamageBonusById[id] ?? 0) + ability.amount;
                  return { ...x, weaponDamageBonusById };
                }),
              };
            }
            case 'peekAnyInventoryTopDiscard': {
              // b4m-ch-020 Ada L1: look at the top card of any Player's
              // Inventory, then discard it.
              const targets = state.seats.filter(s => !s.dead && !s.downed && s.inventory.length > 0);
              if (targets.length === 0) return { ...state, ...nextBase };
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Ada: choose a Player. Look at the top card of their Inventory; you may discard it.',
                    options: targets.map(s => String(s.seat)),
                    payload: { kind: 'b4mPeekInventoryPlayer' },
                  },
                ],
              };
            }
            case 'nameTypeRevealInventoryTopBuy': {
              // b4m-ch-021 Ada (singular Level 1 ability): name a card type,
              // reveal the top of the Inventory; a match is drawn and grants
              // +1 Buy (resolved in the b4mAdaNameType prompt branch).
              if (player.inventory.length === 0) return { ...state, ...nextBase };
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Ada Wong: name a card type to reveal the top of your Inventory.',
                    options: ['action', 'item', 'weapon', 'ammunition', 'infected', 'character', 'Decline'],
                    payload: { kind: 'b4mAdaNameType' },
                  },
                ],
              };
            }
            case 'stunRodCharge': {
              // B4M-CH-005 L1: pay 1 Action to charge; for the rest of this turn
              // her Stun Rod explores get +amount Damage. Once per turn is
              // enforced by validate's log scan.
              return {
                ...state,
                ...nextBase,
                seats: state.seats.map(s => (s.seat === seat
                  ? { ...s, actionsLeft: s.actionsLeft - 1, stunRodCharged: true }
                  : s)),
              };
            }
            case 'exchangeHandWithInventoryTop': {
              // Sheva L1: choose a hand card; it swaps with the top of Inventory.
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Exchange 1 card in hand with the top card of your Inventory.',
                    options: [...player.hand],
                    payload: { kind: 'exchangeHandWithInventoryTop' },
                  },
                ],
              };
            }
            case 'revealMansionTopNoEffect': {
              // Ada L1: look at the Mansion top without engaging; it stays put.
              const topId = state.mansionDeck[0];
              const topDef = topId === undefined ? undefined : cardDef(state, topId);
              recordCardReveals(topId === undefined ? [] : [{ instanceId: topId, pile: 'mansion' }]);
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: `You peek at the Mansion: ${topDef?.name ?? 'an unknown card'} (${topDef?.hp ?? '?'} HP). It stays on top.`,
                    options: ['OK'],
                    payload: { kind: 'lookAtMansionTop' },
                  },
                ],
              };
            }
            case 'revealInventoryTopForAction': {
              // Ricardo Irving (Custom CU-001) L1: reveal the top of your
              // Inventory; when it is an Action, it moves to your hand.
              const invTopId = player.inventory[0];
              const invTopDef = invTopId === undefined ? undefined : cardDef(state, invTopId);
              const movedId = invTopDef?.type === 'action' ? invTopId : undefined;
              recordCardReveals(invTopId === undefined ? [] : [{ instanceId: invTopId, pile: 'inventory' }]);
              return {
                ...state,
                ...nextBase,
                seats: state.seats.map(s => (s.seat === seat
                  ? {
                      ...s,
                      inventory: movedId === undefined ? s.inventory : s.inventory.slice(1),
                      hand: movedId === undefined ? s.hand : [...s.hand, movedId],
                    }
                  : s)),
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: movedId === undefined
                      ? `You reveal ${invTopDef?.name ?? 'a card'} — not an Action. It stays on top of your Inventory.`
                      : `You reveal ${invTopDef?.name ?? 'a card'} — an Action. It moves to your hand.`,
                    options: ['OK'],
                    payload: { kind: 'revealInventoryTop' },
                  },
                ],
              };
            }
            case 'drawFromInventoryOncePerTurn': {
              // FCH-001 Carlos Oliveira L1: draw top of inventory; Weapon/Ammo
              // goes to hand, anything else is discarded.
              const invTopId = player.inventory[0];
              if (invTopId === undefined) {
                return {
                  ...state,
                  ...nextBase,
                  prompts: [
                    ...state.prompts,
                    {
                      id: promptId,
                      seat,
                      text: 'Your Inventory is empty.',
                      options: ['OK'],
                      payload: { kind: 'carlosDrawFromInventory' },
                    },
                  ],
                };
              }
              const invTopDef = cardDef(state, invTopId);
              const isWeaponOrAmmo = invTopDef?.type === 'weapon' || invTopDef?.type === 'ammunition';
              return {
                ...state,
                ...nextBase,
                seats: state.seats.map(s => (s.seat === seat
                  ? {
                      ...s,
                      inventory: s.inventory.slice(1),
                      hand: isWeaponOrAmmo ? [...s.hand, invTopId] : s.hand,
                      discard: isWeaponOrAmmo ? s.discard : [...s.discard, invTopId],
                    }
                  : s)),
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: isWeaponOrAmmo
                      ? `You draw ${invTopDef?.name ?? 'a card'} — it goes to your hand.`
                      : `You draw ${invTopDef?.name ?? 'a card'} — it is discarded.`,
                    options: ['OK'],
                    payload: { kind: 'carlosDrawFromInventory' },
                  },
                ],
              };
            }
            case 'discardActionCardFromHandForPlusTwoCards': {
              // Mysterious Mask (Nightmare) L2: discard one Action card from
              // hand for +2 cards.
              const actionsInHand = player.hand.filter(id => cardDef(state, id)?.type === 'action');
              if (actionsInHand.length === 0) {
                return { ...state, ...nextBase };
              }
              return {
                ...state,
                ...nextBase,
                prompts: [...state.prompts, {
                  id: promptId,
                  seat,
                  text: 'Mysterious Mask: discard one Action card from your hand for +2 cards.',
                  options: [...actionsInHand, 'Decline'],
                  payload: { kind: 'maskDiscardActionForCards' },
                }],
              };
            }
            case 'trashFromHandAtWill': {
              // Rebecca L2: trash any number of cards from hand (DONE ends).
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Trash any number of cards from your hand.',
                    options: [...player.hand, 'DONE'],
                    payload: { kind: 'trashFromHandAtWill' },
                  },
                ],
              };
            }
            case 'discardAnyForAmmo': {
              // Chris Redfield (Outbreak) L1: discard any number of cards from
              // hand, then gain +amount Ammo for each card discarded.
              const amount = (seatAbilities(state, seat).find(a => a.kind === 'discardAnyForAmmo') as { amount: number } | undefined)?.amount ?? 0;
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Discard any number of cards from your hand for Ammo.',
                    options: [...player.hand, 'DONE'],
                    payload: { kind: 'discardAnyForAmmo', count: '0', amount: String(amount) },
                  },
                ],
              };
            }
            case 'gainInfectionForGold': {
              // Excella Gionne (Outbreak) L1: +1 Infection Level for +amount Gold.
              const deck = state.infectionDeck ?? [];
              const topInfection = deck[0];
              const amount = (seatAbilities(state, seat).find(a => a.kind === 'gainInfectionForGold') as { amount: number } | undefined)?.amount ?? 0;
              return {
                ...state,
                ...nextBase,
                ...(state.infectionDeck !== undefined ? { infectionDeck: deck.slice(1) } : {}),
                seats: state.seats.map(s => (s.seat === seat
                  ? {
                      ...player,
                      infectionCards: topInfection !== undefined ? [...(player.infectionCards ?? []), topInfection] : (player.infectionCards ?? []),
                      turnGold: player.turnGold + amount,
                    }
                  : s)),
              };
            }
            case 'moveHandCardToTopOfInventory': {
              // Leon S. Kennedy (Outbreak) L1: put a card from hand on top of the Inventory.
              // No cards to move -> no prompt (an empty option list would deadlock the seat).
              if (player.hand.length === 0) {
                return { ...state, ...nextBase };
              }
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Put a card from your hand on top of your Inventory.',
                    options: player.hand,
                    payload: { kind: 'leonHandToInventoryTop' },
                  },
                ],
              };
            }
            case 'discardForActionFromDiscard': {
              // Leon S. Kennedy (Outbreak) L2: discard a card, then move an action
              // card from the discard pile to your hand.
              // No cards to discard -> no prompt (an empty option list would deadlock the seat).
              if (player.hand.length === 0) {
                return { ...state, ...nextBase };
              }
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Discard one card from your hand.',
                    options: player.hand,
                    payload: { kind: 'leonDiscardForAction' },
                  },
                ],
              };
            }
            case 'gainSpecificWeaponIntoInventory': {
              // Kevin Ryman (Outbreak) L1: shuffle a Samurai Edge from the
              // Resource Area (or from outside the game) into the Inventory.
              const cardId = (seatAbilities(state, seat).find(a => a.kind === 'gainSpecificWeaponIntoInventory') as { cardId: string } | undefined)?.cardId ?? 'we-027';
              let gainedId: string | undefined = undefined;
              const piles = { ...state.marketPiles };
              for (const pile of Object.values(piles)) {
                const top = pile.cards[0];
                if (top !== undefined && state.cards[top]?.cardId === cardId) {
                  gainedId = top;
                  piles[pile.pileId] = { ...pile, cards: pile.cards.slice(1) };
                  break;
                }
              }
              return gainCard(
                { ...state, ...nextBase, marketPiles: piles },
                {
                  seat,
                  cardId,
                  instanceId: gainedId,
                  destination: 'topInventory',
                  shuffleIntoInventory: true,
                  reason: 'ability',
                },
              );
            }
            case 'movePlayAreaWeaponToInventoryTop': {
              // Kevin Ryman (Outbreak) L2: move a Pistol from the Play Area to
              // the top of the Inventory.
              const tag = (seatAbilities(state, seat).find(a => a.kind === 'movePlayAreaWeaponToInventoryTop') as { tag: string } | undefined)?.tag ?? 'pistol';
              const candidates = player.playArea.filter(id => {
                const d = cardDef(state, id);
                return d?.type === 'weapon' && (d.weaponTags ?? []).includes(tag as never);
              });
              if (candidates.length === 0) {
                return { ...state, ...nextBase };
              }
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Move one Pistol weapon in your Play Area to the top of your Inventory.',
                    options: candidates,
                    payload: { kind: 'kevinPistolToInventoryTop' },
                  },
                ],
              };
            }
            case 'discardWeaponToCopyEffects': {
              // David King (Outbreak) L1: discard a weapon from hand and apply
              // its effect text to another weapon this turn.
              if (player.hand.length === 0) {
                return { ...state, ...nextBase };
              }
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Discard a weapon from your hand to copy its effect text.',
                    options: player.hand.filter(id => cardDef(state, id)?.type === 'weapon'),
                    payload: { kind: 'davidDiscardWeapon' },
                  },
                ],
              };
            }
            case 'exchangeBuyForAction': {
              // Ada L2: spend the Buy for an extra Action.
              return {
                ...state,
                ...nextBase,
                seats: state.seats.map(s =>
                  s.seat === seat
                    ? { ...player, buysLeft: player.buysLeft - 1, actionsLeft: player.actionsLeft + 1 }
                    : s,
                ),
              };
            }
            case 'skipTurnForSuperNextTurn': {
              // PR-002 Jill: Skip / Decline prompt.
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Skip your current Turn and Discard your Hand for a super next Turn?',
                    options: ['Skip my turn', 'Decline'],
                    payload: { kind: 'skipTurn' },
                  },
                ],
              };
            }
            case 'giveOneCardToPlayerThenMaybeAnother': {
              // PR-009 Rebecca L1: choose another player (+1 card), then maybe
              // a second gift.
              const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed);
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Choose a player to give +1 card.',
                    options: [...others.map(s => String(s.seat)), 'Decline'],
                    // Own prompt kind (not AC-017's `giveOneCardToPlayer`): the
                    // shared kind would let a Fierce Battle gift mark Rebecca's
                    // start-of-turn ability as used.
                    payload: { kind: 'rebeccaNurseGift' },
                  },
                ],
              };
            }
            case 'revealHandForDamageIfTwoTypes': {
              // PR-010 Hunk L1: reveal hand for possible +10 damage.
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Reveal your hand for +10 damage this turn (needs 2+ card types)?',
                    options: ['Reveal my hand', 'Decline'],
                    payload: { kind: 'revealHandTwoTypes' },
                  },
                ],
              };
            }
            case 'forceAllyExploreWithSupport': {
              // FCH-008 Sherry Birkin: choose another player; they
              // immediately Explore with Sherry's support. Every living
              // opponent is offered — the explore always happens, and the
              // resolution spends whichever weapons the combined Ammo can pay
              // for (an empty arsenal still explores unarmed).
              const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed);
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Choose a player: they Explore with Sherry.',
                    options: others.map(s => String(s.seat)),
                    payload: { kind: 'sherryForceExplore' },
                  },
                ],
              };
            }
            case 'forceExploreOtherPlayer': {
              // Wesker L2: choose another player; they get +1 Explore and must
              // Explore on their next turn (choice resolved via prompt).
              const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed);
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Choose a player: they get +1 Explore and must Explore on their next turn.',
                    options: others.map(s => String(s.seat)),
                    payload: { kind: 'forceExploreOtherPlayer' },
                  },
                ],
              };
            }
            case 'chosenWeaponTypeAmmoDiscount': {
              // Chris (Alliance) L2: choose a weapon type present in hand/play
              // area; its weapons require 20 less ammo this turn.
              const candidateWeapons = [...player.hand, ...player.playArea]
                .map(id => cardDef(state, id))
                .filter((d): d is CardDef => !!d && d.type === 'weapon' && !!d.weaponType);
              const types = [...new Set(candidateWeapons.map(d => d.weaponType as string))];
              if (types.length === 0) {
                return { ...state, ...nextBase };
              }
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Choose a weapon type: its weapons require 20 less ammo this turn.',
                    options: [...types, 'Decline'],
                    payload: { kind: 'chrisAmmoDiscountType' },
                  },
                ],
              };
            }
            case 'discardCardForHealAndDamage': {
              // Steve (Alliance) L2: discard the named card from hand -> recover
              // heal HP (capped) and gain +damage base damage this turn.
              const idx = player.hand.findIndex(id => cardDef(state, id)?.id === ability.cardId);
              if (idx === -1) {
                return { ...state, ...nextBase };
              }
              const discarded = player.hand[idx]!;
              // Steve's recovery is his own: when the Partner owns the
              // ability, the Health goes to the Partner's separate pool.
              const healTarget: Partial<PlayerState> = action.character === 'partner'
                ? { partnerHp: Math.min((player.partnerHp ?? player.hp) + ability.heal, player.partnerMaxHp ?? player.maxHp) }
                : { hp: Math.min(player.hp + ability.heal, player.maxHp) };
              return {
                ...state,
                ...nextBase,
                seats: state.seats.map(s => (s.seat === seat
                  ? {
                      ...player,
                      hand: player.hand.filter(id => id !== discarded),
                      discard: [...player.discard, discarded],
                      ...healTarget,
                      weaponDamageBonusThisTurn: player.weaponDamageBonusThisTurn + ability.damage,
                    }
                  : s)),
              };
            }
            case 'trashAmmoForAmmoUpTo30More': {
              // ch-006e Excella Gionne L1: trash 1 Ammunition from hand, gain
              // another costing up to `amount` more than the trashed card.
              const ammoInHand = player.hand.filter(id => cardDef(state, id)?.type === 'ammunition');
              if (ammoInHand.length === 0) return { ...state, ...nextBase };
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: `Excella Gionne: Trash 1 Ammunition from your hand to Gain another costing up to ${ability.amount} Gold more.`,
                    options: [...ammoInHand, 'Decline'],
                    payload: { kind: 'excellaTrashAmmo' },
                  },
                ],
              };
            }
            case 'discardCardForPeekMansionTopAndDamage': {
              // ch-006e Excella Gionne L2: discard the named card from hand to
              // look at the Mansion top and deal +amount Damage this turn.
              const idx = player.hand.findIndex(id => cardDef(state, id)?.id === ability.cardId);
              if (idx === -1) return { ...state, ...nextBase };
              const discarded = player.hand[idx]!;
              const topId = state.mansionDeck[0];
              const topDef = topId === undefined ? undefined : cardDef(state, topId);
              recordCardReveals(topId === undefined ? [] : [{ instanceId: topId, pile: 'mansion' }]);
              return {
                ...state,
                ...nextBase,
                seats: state.seats.map(s => (s.seat === seat
                  ? {
                      ...player,
                      hand: player.hand.filter(id => id !== discarded),
                      discard: [...player.discard, discarded],
                      weaponDamageBonusThisTurn: player.weaponDamageBonusThisTurn + ability.damage,
                    }
                  : s)),
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: `You look at the top of the Mansion: ${topDef?.name ?? 'an unknown card'}${topDef?.hp !== undefined ? ` (${topDef.hp} HP)` : ''}. It stays on top. Excella deals +${ability.damage} Damage this turn.`,
                    options: ['OK'],
                    payload: { kind: 'excellaPeekMansion' },
                  },
                ],
              };
            }
            case 'useAnotherCharactersAbility': {
              // ch-006a / ch-006b Aya Brea L2: once per turn, use ONE legal
              // manual ability of ANOTHER character on the table. The grant is a
              // seat flag (`borrowedAbilityFrom`) consumed by the borrowed
              // activation; validate admits the borrowed action while it is set.
              const myDefId = state.cardDefs[state.cards[player.characterInstanceId]?.cardId ?? '']?.id;
              const targets = state.seats
                .filter(s => s.seat !== seat && !s.dead && !s.downed)
                .map(s => {
                  const inst = state.cards[s.characterInstanceId];
                  return inst === undefined ? undefined : state.cardDefs[inst.cardId];
                })
                .filter((d): d is CardDef => d !== undefined && d.id !== myDefId);
              if (targets.length === 0) return { ...state, ...nextBase };
              const ver = state.version + 1;
              return {
                ...state,
                ...nextBase,
                version: ver,
                seats: state.seats.map(s => (s.seat === seat
                  ? { ...s, borrowedAbilityFrom: targets.map(d => d.id) }
                  : s)),
                prompts: [
                  ...state.prompts,
                  {
                    id: `aya-borrow-${seat}-v${ver}`,
                    seat,
                    text: 'Aya Brea: use an ability of another character on the table?',
                    options: [...targets.map(d => d.name), 'Decline'],
                    payload: { kind: 'ayaBorrowChoose' },
                  },
                ],
              };
            }
            case 'gainAmmoX10ForGold': {
              // Billy (Alliance) L1: gain one Ammo x10 (Resource Area -> discard
              // per the rules glossary) and get +amount gold.
              const pileEntry = Object.entries(state.marketPiles).find(([, pile]) => {
                const top = pile.cards[0];
                return top !== undefined && cardDef(state, top)?.id === 'am-001';
              });
              if (pileEntry === undefined) {
                return { ...state, ...nextBase };
              }
              const [pileId, pile] = pileEntry;
              const gainedId = pile.cards[0]!;
              return {
                ...state,
                ...nextBase,
                seats: state.seats.map(s => (s.seat === seat
                  ? { ...player, discard: [...player.discard, gainedId], turnGold: player.turnGold + ability.amount }
                  : s)),
                marketPiles: {
                  ...state.marketPiles,
                  [pileId]: { pileId, cards: pile.cards.slice(1) },
                },
              };
            }
            case 'discardToHandIfTenPlus': {
              // Billy (Alliance) L2: move one discard card to hand.
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Move one card from your discard to your hand.',
                    options: [...player.discard],
                    payload: { kind: 'discardToHandIfTenPlus' },
                  },
                ],
              };
            }
            case 'discardCardToInventoryBottom': {
              // Leon (Alliance) L1: choose one discard card and move it to the
              // BOTTOM of the inventory (the draw pile's far end).
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Move one card from your discard to the bottom of your Inventory.',
                    options: [...player.discard],
                    payload: { kind: 'discardCardToInventoryBottom' },
                  },
                ],
              };
            }
            case 'inventoryBottomToTop': {
              // Leon (Alliance) L2: move the bottom card of the inventory to the top.
              const bottom = player.inventory[player.inventory.length - 1];
              if (bottom === undefined) {
                return { ...state, ...nextBase };
              }
              return {
                ...state,
                ...nextBase,
                seats: state.seats.map(s => (s.seat === seat
                  ? { ...player, inventory: [bottom, ...player.inventory.slice(0, -1)] }
                  : s)),
              };
            }
            case 'choosePlayerToDiscardOneCardDuringTurn': {
              // Nightmare Wesker L2: the one other player with 30 or less HP
              // discards one card. The victim chooses which card, so the
              // prompt is addressed to THEIR seat and resolved out of turn
              // by that player's client (same pattern as the reactive trash
              // window).
              const lowHpOthers = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed && (s.hp ?? 0) <= 30);
              const target = lowHpOthers.length === 1 ? lowHpOthers[0] : undefined;
              if (target === undefined || target.hand.length === 0) {
                return { ...state, ...nextBase };
              }
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat: target.seat,
                    text: 'Wesker forces you to discard one card.',
                    options: [...target.hand],
                    payload: { kind: 'weskerDiscardOneCard' },
                  },
                ],
              };
            }
            case 'gainMarketWeaponWithTagDuringTurn': {
              // CU-003 Quint Cetcham L1: during your turn, may Gain 1
              // "Explosive" Weapon. Mirrors Krauser's turn-start knife gain:
              // the options are the TOP card of every market pile holding a
              // tagged weapon, plus Decline. "Gain" = Resource Area -> the
              // player's Discard Pile (rules glossary).
              const options: string[] = [];
              for (const pile of Object.values(state.marketPiles)) {
                const top = pile.cards[0];
                if (top === undefined) continue;
                const d = cardDef(state, top);
                if (d?.type === 'weapon' && (d.weaponTags?.includes(ability.tag) ?? false)) {
                  options.push(top);
                }
              }
              if (options.length === 0) {
                return { ...state, ...nextBase };
              }
              const tagLabel = ability.tag === 'machineGun' ? 'Machine Gun'
                : ability.tag === 'explosive' ? 'Explosive'
                : ability.tag === 'knife' ? 'Knife'
                : ability.tag;
              const damageBonus = ability.kind === 'gainMarketWeaponWithTagDuringTurn'
                ? (ability.damageBonus ?? 0)
                : 0;
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: damageBonus > 0
                      ? `Gain 1 "${tagLabel}" Weapon from the top of a market pile; your Weapons get +${damageBonus} Damage this turn.`
                      : `Gain 1 "${tagLabel}" Weapon from the top of a market pile.`,
                    options: [...options, 'Decline'],
                    payload: {
                      kind: 'gainMarketWeaponWithTag',
                      tag: ability.tag,
                      ...(damageBonus > 0 ? { damageBonus: String(damageBonus) } : {}),
                    },
                  },
                ],
              };
            }
            case 'gainAmmoOrItemFromResourceArea': {
              // CH-006D Sherry Birkin L2: once per turn, gain 1 ammo or item
              // card of her choice from the Resource Area. The options are
              // the TOP card of every pile holding an Ammunition or Item
              // card, plus Decline. "Gain" = Resource Area -> Discard Pile.
              const options: string[] = [];
              for (const pile of Object.values(state.marketPiles)) {
                const top = pile.cards[0];
                if (top === undefined) continue;
                const d = cardDef(state, top);
                if (d?.type === 'ammunition' || d?.type === 'item') {
                  options.push(top);
                }
              }
              if (options.length === 0) {
                return { ...state, ...nextBase };
              }
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Gain 1 ammo or item card of your choice from the top of a Resource Area pile.',
                    options: [...options, 'Decline'],
                    payload: { kind: 'gainAmmoOrItemFromResourceArea' },
                  },
                ],
              };
            }
            case 'peekHandDiscardChosenCard': {
              // CU-003 Quint Cetcham L2: look at another Player's Hand, then
              // choose a card there and Discard it (AC-038 Mind Control's
              // reveal chain; here the ACTOR picks and the card goes to the
              // victim's Discard Pile).
              const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed && s.hand.length > 0);
              if (others.length === 0) {
                return { ...state, ...nextBase };
              }
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: 'Quint: choose a Player to look at their Hand.',
                    options: others.map(s => String(s.seat)),
                    payload: { kind: 'quintPeekHandChoosePlayer' },
                  },
                ],
              };
            }
            case 'choosePlayerIncreaseAmmoReqNextTurn': {
              // CH-048 Jill Valentine (Mercenaries) L1: choose a player; all of
              // the weapons they use on their next turn require +amount Ammo.
              const amount = ability.kind === 'choosePlayerIncreaseAmmoReqNextTurn' ? ability.amount : 10;
              const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed);
              if (others.length === 0) {
                return { ...state, ...nextBase };
              }
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: `Choose a player: all of the weapons they use on their next turn require +${amount} Ammo.`,
                    options: others.map(s => String(s.seat)),
                    payload: { kind: 'jillAmmoIncrease', amount: String(amount) },
                  },
                ],
              };
            }
            case 'revealWeaponTagFromHandForCards': {
              // CC-002 Javier Hidalgo L1: reveal a tag Weapon from hand (it
              // stays there) for +amount cards — once per turn (validate's
              // log scan). The weapon choice is a prompt.
              const tagLabel = ability.tag === 'machineGun' ? 'Machine Gun' : ability.tag;
              const tagWeapons = player.hand.filter(id => {
                const d = cardDef(state, id);
                return d?.weaponTags?.includes(ability.tag) ?? false;
              });
              if (tagWeapons.length === 0) {
                return { ...state, ...nextBase };
              }
              return {
                ...state,
                ...nextBase,
                prompts: [
                  ...state.prompts,
                  {
                    id: promptId,
                    seat,
                    text: `Reveal a \"${tagLabel}\" Weapon from your hand for +${ability.amount} cards?`,
                    options: [...tagWeapons, 'Decline'],
                    payload: { kind: 'revealWeaponTagFromHandForCards' },
                  },
                ],
              };
            }
            default:
              // Passive/text-only abilities (generic, weaponTagBonus, ...): no-op.
              return { ...state, ...nextBase };
          }
        }

    case 'attachToPartnerStart': {
      const { seat } = action;
      const eligible = attachEligibleHandCards(state, seat);
      return {
        ...state,
        ...nextBase,
        prompts: [...state.prompts, {
          id: `atp-card-${seat}-${state.version}`,
          seat,
          text: 'Choose a card to attach to your Partner.',
          options: [...eligible],
          payload: { kind: 'attachToPartnerCard' },
        }],
      };
    }

    case 'attachToPartner': {
      const { seat, instanceId, replaceIndex } = action;
      return { ...state, ...nextBase, seats: attachToPartnerSeats(state, seat, instanceId, replaceIndex) };
    }

    case 'chooseExploreLeader': {
          const { seat, leader } = action;
          const player = state.seats[seat] as PlayerState;
          const newPlayer: PlayerState = {
            ...player,
            partnerLeading: leader === 'partner',
          };
          return { ...state, ...nextBase, seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)) };
        }

    case 'attack': {
          const { seat, targetSeat, weaponInstanceId } = action;
          let player = state.seats[seat] as PlayerState;
          const target = state.seats[targetSeat] as PlayerState;
          const attackerDef = cardDef(state, player.characterInstanceId);
          const infectedAttacker = player.isInfectedCharacter === true;

          let damage = 0;
          // AC-012 gate: the cost of the weapon(s) actually being used (an
          // Infected Character's base damage is not a weapon). Hoisted out of
          // the else branch because the reactive window lives further down.
          let attackWeaponCost: number | undefined;
          let newHand = player.hand;
          let newPlayArea = player.playArea;
          let newDiscard = player.discard;
          let turnAmmoAfter = player.turnAmmo;
          let exploresGained = 0;
          const trashedWeaponIds: string[] = [];
          /** The Weapons that dealt this attack (empty for an Infected
           *  attacker, who fights with Infection cards). */
          let usedWeaponIds: string[] = [];
          const usedInfectionCardIds = action.infectionCardIds ?? [];

          if (infectedAttacker) {
            // Infected Characters deal their base Damage (Zombie A/B/C: 0/5/10)
            // plus EVERY Infection card they played — Infection cards are their
            // "Weapons" and resolve together, exactly like a weapon set.
            damage = (attackerDef?.baseDamage ?? 0) + baseDamageBonusIfHpAtMost(characterAbilities(state, seat), player.hp);
            const infectionIds = action.infectionCardIds ?? [];
            const bileUsed = infectionIds.filter(id => state.cards[id]?.cardId === 'in-003').length;
            for (const iid of infectionIds) {
              const idef = cardDef(state, iid);
              if (idef === undefined) {
                throw new Error('applyAction: attack: unknown infection card');
              }
              damage += idef.damage ?? 0;
              if (idef.id === 'in-003') damage += 5 * Math.max(bileUsed - 1, 0);
            }
            newHand = player.hand.filter(id => !infectionIds.includes(id));
            newDiscard = [...newDiscard, ...infectionIds];
          } else {
            // Non-Infected attacks work EXACTLY like an explore: the player's
            // selected weapon set is priced by the ability-aware Ammo
            // Requirement and deals explore-style damage. Zero Weapons is a
            // legal unarmed attack.
            const weapons = action.weapons ?? (weaponInstanceId !== undefined ? [weaponInstanceId] : []);
            const attackLeader: 'main' | 'partner' = action.leader === 'partner' ? 'partner' : 'main';
            const attackAbilities = leaderAbilities(state, seat, attackLeader);
            const ammoByWeapon = action.ammoByWeapon;
            const discardedPistols = action.discardedPistols ?? [];
            const requiredAmmo = requiredAmmoForExplore(state, seat, weapons, attackAbilities, ammoByWeapon);
            if (player.turnAmmo < requiredAmmo) {
              throw new Error('applyAction: attack: insufficient ammo');
            }
            turnAmmoAfter = Math.max(player.turnAmmo - requiredAmmo, 0);
            // The engine's own explore-damage resolver: weapon base damage,
            // per-weapon effects, X-ammo allocations, character turn bonuses.
            damage = exploreDamage(state, seat, weapons, attackLeader, ammoByWeapon, 1);
            // Outbreak "base Damage" abilities (CH-030 Hunk L2 etc.) sit on top
            // of the explore-style weapon damage.
            damage += baseDamageBonusIfHpAtMost(characterAbilities(state, seat), player.hp);
            // WE-025 Blowback Pistol: +amount per Pistol discarded with the play.
            const blowbackPerCard = weapons.reduce((sum, id) => {
              const eff = cardDef(state, id)?.weaponEffects?.find(e => e.kind === 'discardPistolsForDamage');
              return sum + (eff !== undefined && eff.kind === 'discardPistolsForDamage' ? eff.amount : 0);
            }, 0);
            damage += blowbackPerCard * discardedPistols.length;
            usedWeaponIds = [...weapons];
            // AC-012 zeroes "1 Weapon costing 40 or less". With several Weapons
            // the window still zeroes the whole hit (the existing shortcut), so
            // only offer it when every Weapon in the set is eligible.
            attackWeaponCost = weapons.length === 0
              ? undefined
              : Math.max(...weapons.map(id => cardDef(state, id)?.cost ?? 0));

            // --- Weapon disposition, identical to an Explore ---
            const handAfter = player.hand.filter(id => !weapons.includes(id) && !discardedPistols.includes(id));
            let discardAfter = [...player.discard, ...discardedPistols];
            // CW-006 Kukri: a weapon played from the discard leaves that zone.
            const discardWeaponIds = weapons.filter(id =>
              player.discard.includes(id) && canPlayFromDiscard(state, seat, id));
            discardAfter = discardAfter.filter(id => !discardWeaponIds.includes(id));
            const partnerWeaponSet = new Set(player.partnerAttached ?? []);
            const freshWeapons = uniqueWeapons(weapons).filter(id => !player.playArea.includes(id) && !partnerWeaponSet.has(id));
            const toDiscardExplosives = explosivesGoToDiscard(attackAbilities)
              || weapons.some(id => cardDef(state, id)?.weaponEffects?.some(
                e => e.kind === 'explosivesToDiscardInsteadOfTrash') === true);
            const explosiveIds: string[] = [];
            const playedWeaponIds: string[] = [];
            const usesThisAttack = new Map<string, number>();
            for (const id of weapons) usesThisAttack.set(id, (usesThisAttack.get(id) ?? 0) + 1);
            const exhausted = (id: string): boolean =>
              weaponUsesThisTurn(state, seat, id) + (usesThisAttack.get(id) ?? 0) >= maxWeaponUses(state, seat, id);
            for (const id of freshWeapons) {
              if (isExplosive(cardDef(state, id)) && exhausted(id)) explosiveIds.push(id);
              else playedWeaponIds.push(id);
            }
            for (const id of uniqueWeapons(weapons)) {
              if (!player.playArea.includes(id) || partnerWeaponSet.has(id)) continue;
              if (isExplosive(cardDef(state, id)) && exhausted(id)) explosiveIds.push(id);
            }
            for (const id of uniqueWeapons(weapons)) {
              if (!partnerWeaponSet.has(id)) continue;
              if (isExplosive(cardDef(state, id)) && exhausted(id)) explosiveIds.push(id);
            }
            const partnerAttachedAfter = (player.partnerAttached ?? []).filter(id => !explosiveIds.includes(id));
            let playAreaAfter = [...player.playArea, ...playedWeaponIds].filter(id => !explosiveIds.includes(id));
            // WE-030 Hand Cannon: "Trash one ammunition from your play area."
            const trashAmmoCount = weapons.reduce((sum, id) => {
              const eff = cardDef(state, id)?.weaponEffects?.find(e => e.kind === 'trashAmmoFromPlayAreaOnUse');
              return sum + (eff !== undefined && eff.kind === 'trashAmmoFromPlayAreaOnUse' ? eff.count : 0);
            }, 0);
            const trashedAmmo: string[] = [];
            for (let i = 0; i < trashAmmoCount; i++) {
              const idx = playAreaAfter.findIndex(id => cardDef(state, id)?.type === 'ammunition');
              if (idx < 0) break;
              trashedAmmo.push(playAreaAfter[idx] as string);
              playAreaAfter = [...playAreaAfter.slice(0, idx), ...playAreaAfter.slice(idx + 1)];
            }
            const toTrashAfterUse = uniqueWeapons(weapons).filter(id => {
              if (partnerWeaponSet.has(id)) return false;
              const def = cardDef(state, id);
              if (isExplosive(def)) return false;
              return def?.weaponEffects?.some(e =>
                e.kind === 'trashAfterUse' ||
                (e.kind === 'grantExploreAndSuppressLowHpInfected' && e.trashAfterUse === true)) === true
                || isHeldWeaponDue(state, seat, id);
            });
            newHand = handAfter;
            newPlayArea = playAreaAfter;
            newDiscard = toDiscardExplosives
              ? [...discardAfter, ...explosiveIds]
              : discardAfter;
            trashedWeaponIds.push(...(toDiscardExplosives
              ? trashedAmmo
              : [...explosiveIds, ...toTrashAfterUse, ...trashedAmmo]));
            // grantExplores weapon effect: the granted Explores are available
            // for later actions this turn, exactly like an explore.
            exploresGained = grantedExploresFor(weapons.map(id => cardDef(state, id)));
            player = { ...player, partnerAttached: partnerAttachedAfter };
          }

          const targetDef = cardDef(state, target.characterInstanceId);
          const targetSurvives = target.hp - damage > 0;
          // Outbreak infection-card effects.
          let infectionDeckAfter = state.infectionDeck ?? [];
          let healSelf = 0;
          let targetInfectionCards = [...(target.infectionCards ?? [])];
          const targetFlags: { actionsCapNextTurn?: number; cannotAttackSeatNextTurn?: number } = {};
          for (const iid of action.infectionCardIds ?? []) {
            const idef = cardDef(state, iid);
            for (const e of idef?.actionEffects ?? []) {
              if (e.kind === 'infectionActionsNextTurn') targetFlags.actionsCapNextTurn = e.actions;
              else if (e.kind === 'drag') targetFlags.cannotAttackSeatNextTurn = seat;
              else if (e.kind === 'devour') healSelf += e.heal;
              else if (e.kind === 'infectionIncrease') {
                if (!isImmuneToInfectionEffects(characterAbilities(state, targetSeat), target.infectionCards)) {
                  for (let i = 0; i < e.amount && infectionDeckAfter.length > 0; i++) {
                    targetInfectionCards.push(infectionDeckAfter[0] as string);
                    infectionDeckAfter = infectionDeckAfter.slice(1);
                  }
                }
              }
            }
          }
          // IN-002 Virulent Frenzy: "Look at the top three cards of your
          // inventory. Trash all non-infection cards. Move the rest to the top
          // of your inventory in any order."
          const virulentFrenzyUsed = (action.infectionCardIds ?? []).some(
            id => state.cards[id]?.cardId === 'in-002');
          let frenzyInventory = player.inventory;
          let frenzyTrashed: string[] = [];
          let frenzyInfections: string[] = [];
          let frenzyPrompts: Prompt[] = [];
          if (virulentFrenzyUsed) {
            const top3 = player.inventory.slice(0, 3);
            frenzyTrashed = top3.filter(id => !state.cards[id]?.cardId.startsWith('in-'));
            frenzyInfections = top3.filter(id => state.cards[id]?.cardId.startsWith('in-'));
            frenzyInventory = player.inventory.filter(id => !frenzyTrashed.includes(id) && !frenzyInfections.includes(id));
            if (frenzyInfections.length > 0) {
              frenzyPrompts = [{
                id: `virulentFrenzy-${seat}-v${state.version}`,
                seat,
                text: 'Virulent Frenzy: put the Infection cards on top of your Inventory, in any order.',
                options: [...frenzyInfections],
                payload: { kind: 'virulentFrenzyOrder', remaining: frenzyInfections.join(','), placed: '' },
              }];
            }
          }
          // IN-004 Slough Armor: "When your infected character is attacked, you
          // may discard this card from your hand. If you do, reduce the damage
          // of one weapon being used by 20." A CHOICE: the target is held at
          // pre-attack Health and the resolver discards the armor / applies the
          // reduced loss, or just applies the full loss.
          const sloughArmorId = target.isInfectedCharacter === true
            ? target.hand.find(id => state.cards[id]?.cardId === 'in-004')
            : undefined;
          const sloughArmorEffect = sloughArmorId !== undefined
            ? cardDef(state, sloughArmorId)?.actionEffects?.find(e => e.kind === 'sloughArmor')
            : undefined;
          const sloughReduction = sloughArmorEffect !== undefined && sloughArmorEffect.kind === 'sloughArmor'
            ? sloughArmorEffect.amount
            : 0;
          const sloughQueued = sloughReduction > 0 && !target.dead && !target.downed;
          // While the Slough choice is open the FULL pre-Slough hit is used.
          const sloughBase = sloughQueued ? damage : Math.max(damage - sloughReduction, 0);

          // MA-054o KEVLAR JACKET: a CHOICE, not an auto-take. The target's
          // jacket is offered the whole hit as the shared hold-and-settle
          // window (the same shape as the Explore reducers); until it is
          // answered, the target is held at pre-attack Health and the jacket
          // stays attached. The jacket is offered FIRST and takes priority —
          // the Slough Armor / HUNK / AC-012 / AC-008 windows all act on the
          // Damage this hit would deal, so they yield while the jacket is held.
          // The attacker rides along as killerSeat so a declined lethal hit
          // still scores the Versus Decoration (or the trophy transfer).
          const kevlarId = (!target.dead && !target.downed) ? attachedKevlarId(state, targetSeat) : undefined;
          const kevlarHeld = kevlarId !== undefined && sloughBase > 0;
          let ricTarget: { state: GameState; hp: number };
          let newTarget: PlayerState;
          if (kevlarHeld) {
            state = queueKevlarJacketPrompt(state, targetSeat, sloughBase, kevlarId as string, false, seat);
            newTarget = {
              ...target,
              // The jacket left play only when the player accepts it.
              attached: target.attached,
              hp: target.hp,
              infectionCards: targetInfectionCards,
              ...targetFlags,
            };
            ricTarget = { state, hp: target.hp };
          } else {
            const kevlar = applyDamageWithKevlar(state, targetSeat, sloughBase);
            state = kevlar.state;
            ricTarget = applyRicardoDamage(state, targetSeat, target.hp, kevlar.damage);
            state = ricTarget.state;
            newTarget = {
              ...target,
              // Keep the post-kevlar `attached`: the jacket left play.
              attached: (state.seats[targetSeat] as PlayerState).attached,
              hp: ricTarget.hp,
              infectionCards: targetInfectionCards,
              ...targetFlags,
            };
            if (sloughQueued) {
              // Hold at pre-attack Health; the resolver settles the loss.
              newTarget = { ...newTarget, hp: target.hp };
              state = queueSloughArmorPrompt(state, targetSeat, sloughBase, sloughReduction, sloughArmorId as string, seat);
            }
          }
          // CH-045 HUNK L1: "When Hunk would take any Damage, you can lower that
          // Damage by 20. In that case, Gain 1 'Ammo x10'." The target's own
          // optional reduction, held like the explore window. The attacker is
          // recorded so a declined lethal hit still scores the Versus Decoration.
          const hunkTargetReduce = target.downed || target.dead
            ? 0
            : characterAbilities(state, targetSeat).reduce((sum, a) => (a.kind === 'damageReductionForAmmo' ? sum + a.amount : sum), 0);
          if (!kevlarHeld && hunkTargetReduce > 0 && sloughBase > 0) {
            newTarget = { ...newTarget, hp: target.hp };
            state = queueHunkReductionPrompt(state, targetSeat, sloughBase, hunkTargetReduce, false, seat);
          }

          // AC-012 Struggle for Survival: "You can Discard this card from your
          // Hand to lower the Damage of 1 Weapon being used costing 40 Gold or
          // less to 0." Offered to an OPPONENT holding it, and only against a
          // real weapon (an Infected Character's base damage is not one).
          const ac012Seat = (attackWeaponCost !== undefined && attackWeaponCost <= 40)
            ? state.seats.find(o => o.seat !== seat && !o.dead && !o.downed && heldAc012Id(state, o.seat) !== undefined)?.seat
            : undefined;
          if (!kevlarHeld && ac012Seat !== undefined && sloughBase > 0) {
            // Hold at pre-attack Health; the resolver zeroes the hit or applies it.
            newTarget = { ...newTarget, hp: target.hp };
            state = queueAc012Prompt(state, ac012Seat, sloughBase, heldAc012Id(state, ac012Seat) as string, targetSeat, seat);
          }
          // AC-008 Back to Back: the Versus sibling of Struggle for Survival,
          // lowering 1 opposing Weapon's Damage by 20. Only one reaction window
          // is offered per attack, so it yields to a queued AC-012/Slough Armor.
          if (state.versusMode === true && !kevlarHeld && ac012Seat === undefined && !sloughQueued
            && attackWeaponCost !== undefined && sloughBase > 0) {
            const ac008Seat = state.seats.find(o =>
              o.seat !== seat && !o.dead && !o.downed && heldAc008Id(state, o.seat) !== undefined)?.seat;
            if (ac008Seat !== undefined) {
              newTarget = { ...newTarget, hp: target.hp };
              state = queueAc008Prompt(state, ac008Seat, sloughBase, 20, heldAc008Id(state, ac008Seat) as string, targetSeat, seat);
            }
          }
          let finalPlayer: PlayerState = {
            ...player,
            hand: newHand,
            playArea: newPlayArea,
            discard: newDiscard,
            inventory: frenzyInventory,
            turnAmmo: turnAmmoAfter,
            exploresLeft: Math.max(player.exploresLeft - 1 + exploresGained, 0),
            ...(healSelf > 0 ? { hp: Math.min(player.hp + healSelf, player.maxHp) } : {}),
          };
          // An Infected Character that survives deals its base Damage back.
          let counterDamage = 0;
          if (targetSurvives && target.isInfectedCharacter === true) {
            const ric = applyRicardoDamage(state, seat, finalPlayer.hp, targetDef?.baseDamage ?? 0);
            state = ric.state;
            counterDamage = Math.max(0, finalPlayer.hp - ric.hp);
            finalPlayer = { ...finalPlayer, hp: ric.hp };
          }
          // Versus follows the Explore rules "as if you had Revealed an
          // Infected": a target that is not Defeated strikes back with its own
          // base Damage. Characters print no Damage value, so this is 0 unless
          // an ability raises it (CH-030 Hunk L2 while at 10 Health or less).
          if (targetSurvives && state.versusMode === true && target.isInfectedCharacter !== true) {
            const retaliation = (targetDef?.baseDamage ?? 0)
              + baseDamageBonusIfHpAtMost(characterAbilities(state, targetSeat), target.hp);
            if (retaliation > 0) {
              const ric = applyRicardoDamage(state, seat, finalPlayer.hp, retaliation);
              state = ric.state;
              counterDamage += Math.max(0, finalPlayer.hp - ric.hp);
              finalPlayer = { ...finalPlayer, hp: ric.hp };
            }
          }
          // CW-037 Proximity Bomb (attack trigger): "the next time ... you are
          // attacked, that player ... takes 20 Damage. Trash this card."
          // The TARGET's armed Bombs fire: the attacker takes the trap Damage
          // (counted as counter-damage) and each Bomb is Trashed. Fires on
          // the attack itself, even if a held reaction later reduces the hit
          // on the target.
          const proximityAttackIds = (!target.dead && !target.downed)
            ? proximityBombsInPlayArea(state, targetSeat)
            : [];
          const proximityAttackDamage = proximityAttackIds.reduce(
            (sum, id) => sum + proximityBombAmount(state, id), 0);
          if (proximityAttackIds.length > 0 && proximityAttackDamage > 0) {
            const ric = applyRicardoDamage(state, seat, finalPlayer.hp, proximityAttackDamage);
            state = ric.state;
            counterDamage += Math.max(0, finalPlayer.hp - ric.hp);
            finalPlayer = { ...finalPlayer, hp: ric.hp };
            const triggeredSet = new Set(proximityAttackIds);
            newTarget = {
              ...newTarget,
              playArea: newTarget.playArea.filter(id => !triggeredSet.has(id)),
            };
          }
          // CH-031 Zombie A: when this infected character attacks, all other
          // non-infected characters that are not being attacked take damage.
          const aoeAmount = seatAbilities(state, seat)
            .filter(a => a.kind === 'zombieAAoEOnAttack')
            .reduce((sum, a) => (a.kind === 'zombieAAoEOnAttack' ? sum + a.amount : sum), 0);
          // CH-032 Zombie B reacts to the target's Infection Level rising.
          const infectionIncreased = targetInfectionCards.length > (target.infectionCards ?? []).length;
          // WE-001 Grenade (Versus only): 5 splash Damage to the Characters
          // seated on either side of the target (linear seat adjacency).
          const versusSplash = new Map<number, number>();
          if (state.versusMode === true && !infectedAttacker) {
            const grenades = usedWeaponIds.reduce((n, id) =>
              n + (state.cards[id]?.cardId === 'we-001' ? 1 : 0), 0);
            if (grenades > 0) {
              for (const s of state.seats) {
                if (s.seat === seat || s.seat === targetSeat || s.dead || s.downed) continue;
                // Infected Characters (Outbreak) are not Versus Characters.
                if (s.isInfectedCharacter === true) continue;
                if (Math.abs(s.seat - targetSeat) !== 1) continue;
                const ric = applyRicardoDamage(state, s.seat, s.hp, 5 * grenades);
                state = ric.state;
                versusSplash.set(s.seat, ric.hp);
              }
            }
          }
          const seatsAfter: readonly PlayerState[] = state.seats.map(s => {
            if (s.seat === seat) return finalPlayer;
            if (s.seat === targetSeat) return newTarget;
            const splashHp = versusSplash.get(s.seat);
            if (splashHp !== undefined) return { ...s, hp: splashHp };
            // CH-031 Zombie A: other non-infected characters take damage.
            if (aoeAmount > 0 && s.isInfectedCharacter !== true && !s.dead) {
              const ric = applyRicardoDamage(state, s.seat, s.hp, aoeAmount);
              state = ric.state;
              return { ...s, hp: ric.hp };
            }
            return s;
          });
          const removedAfterAttack = [...state.removed, ...trashedWeaponIds, ...frenzyTrashed, ...proximityAttackIds]
            .filter((id, i, arr) => arr.indexOf(id) === i);
          recordAttackResult({
            damage: Math.max(0, target.hp - ricTarget.hp),
            targetHp: newTarget.hp,
            targetMaxHp: target.maxHp,
            targetDefeated: newTarget.hp <= 0,
            counterDamage,
            ...(usedWeaponIds.length === 1 ? { usedWeaponId: usedWeaponIds[0] } : {}),
            ...(usedWeaponIds.length > 0 ? { usedWeaponIds } : {}),
            ...(usedInfectionCardIds.length > 0 ? { usedInfectionCardIds } : {}),
          });
          let postAttackState: GameState = {
            ...state,
            ...nextBase,
            seats: seatsAfter,
            ...(removedAfterAttack.length > state.removed.length ? { removed: removedAfterAttack } : {}),
            ...(state.infectionDeck !== undefined ? { infectionDeck: infectionDeckAfter } : {}),
          };
          // Outbreak: killing an Infected Character hands the killer its best
          // attached Infected trophy (value TRANSFERRED off the victim, never
          // added a second time). A queued held-damage prompt (Slough Armor /
          // AC-012) keeps the victim at pre-attack Health here, so its resolver
          // performs the transfer instead (killerSeat rides in the payload).
          if (target.isInfectedCharacter === true && newTarget.hp <= 0) {
            postAttackState = transferKillerTrophy(postAttackState, seat, targetSeat);
          }
          // Versus: a non-Infected Character reduced to 0 is defeated, not
          // killed. Award the attacker 1 Decoration, flip the victim face down
          // and raise the optional loot prompt. A held-damage reaction keeps
          // the victim at pre-attack Health, so its resolver performs this.
          if (state.versusMode === true && target.isInfectedCharacter !== true && newTarget.hp <= 0) {
            postAttackState = applyVersusDefeat(postAttackState, seat, targetSeat);
          }
          // WE-001 Grenade splash: adjacent Characters at 0 are defeated too.
          if (state.versusMode === true) {
            for (const [splashSeat, hpAfter] of versusSplash) {
              if (hpAfter > 0) continue;
              const victim = postAttackState.seats[splashSeat];
              if (victim === undefined || victim.downed || victim.dead || victim.isInfectedCharacter === true) continue;
              postAttackState = applyVersusDefeat(postAttackState, seat, splashSeat);
            }
          }
          // Built from the POST-attack state so it only offers cards still in hand.
          const zombieBAttackPrompts = infectionIncreased ? zombieBPrompts(postAttackState, targetSeat, state.version) : [];
          const attackPrompts = [...frenzyPrompts, ...zombieBAttackPrompts];
          return {
            ...postAttackState,
            ...(attackPrompts.length > 0
              ? { prompts: [...postAttackState.prompts, ...attackPrompts] }
              : {}),
          };
        }

    case 'endTurn': {
      const { seat } = action;
      const player = state.seats[seat] as PlayerState;
      // CAC-013 From Bad to Worse: at the end of the turn, the player may
      // look at another Player's Hand and have them Discard a card; this
      // card then goes into that Player's Hand. The turn finishes only
      // after the choice, so raise the prompt instead of ending now.
      const fromBad = player.playArea.find(id => {
        const cardId = cardDef(state, id)?.id;
        return cardId === 'cac-013' || cardId === 'b4m-ac-013';
      });
      if (fromBad !== undefined && !state.prompts.some(p => p.seat === seat)) {
        const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed && s.hand.length > 0);
        if (others.length > 0) {
          return {
            ...state,
            ...nextBase,
            prompts: [...state.prompts, {
              id: `cac013-${seat}-v${nextBase.version}`,
              seat,
              text: 'From Bad to Worse: choose a player to look at their Hand and have them Discard a card. This card goes into their Hand.',
              options: [...others.map(s => String(s.seat)), 'Decline'],
              payload: { kind: 'cac013ChoosePlayer', actionInstanceId: fromBad },
            }],
          };
        }
      }
      // b4m-ch-010 L1: look at the top of the Mansion at the end of the
      // turn. The peek prompt finishes the turn when answered.
      const peek = endOfTurnMansionPeek(state, seat);
      if (peek !== undefined) {
        recordCardReveals(peek.ids.map(instanceId => ({ instanceId, pile: 'mansion' as const })));
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === seat
            ? {
                ...x,
                roundUsedAbilities: {
                  ...(x.roundUsedAbilities ?? {}),
                  endOfTurnLookAtMansionTop: state.turnNumber,
                },
              }
            : x)),
          prompts: [...state.prompts, peek.prompt],
        };
      }
      // AM-007 Ammo x30: "you can move this Ammunition to the top of your
      // Inventory" — a CHOICE, so ask BEFORE the turn ends (the Play Area is
      // still populated). The resolver finishes the turn.
      return endTurnWithRecallChoice(state, seat, nextBase);
    }

    case 'moveXp': {
      const { seat, skillInstanceId, amount } = action;
      return moveXp({ ...state, ...nextBase }, seat, skillInstanceId, amount);
    }

    case 'useSkill': {
      const { seat, skillInstanceId } = action;
      return applyUseSkill({ ...state, ...nextBase }, seat, skillInstanceId);
    }

    case 'useWeaponAbility': {
      // Mercenaries: manual ("can") weapon effects (WE-043 Ibex Standard,
      // WE-046 Custom Lightning Hawk, WE-049 Custom Standard Sidearm).
      const { seat, instanceId } = action;
      const player = state.seats[seat] as PlayerState;
      const def = cardDef(state, instanceId);
      if (def === undefined) return { ...state, ...nextBase };
      const used = new Set(player.usedWeaponEffectsThisTurn ?? []);
      const pid = `weapon-${instanceId}-v${nextBase.version}`;
      for (const e of def.weaponEffects ?? []) {
        if (e.kind === 'payAmmoForDamage') {
          if (used.has(instanceId) || player.turnAmmo < e.ammoCost) return { ...state, ...nextBase };
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => (s.seat === seat ? {
              ...s,
              turnAmmo: s.turnAmmo - e.ammoCost,
              weaponDamageBonusById: { ...(s.weaponDamageBonusById ?? {}), [instanceId]: (s.weaponDamageBonusById?.[instanceId] ?? 0) + e.amount },
              usedWeaponEffectsThisTurn: [...(s.usedWeaponEffectsThisTurn ?? []), instanceId],
            } : s)),
          };
        }
        if (e.kind === 'removeXpForDamage') {
          if (used.has(instanceId)) return { ...state, ...nextBase };
          const xp = player.xp ?? 0;
          if (xp < 1) return { ...state, ...nextBase };
          return {
            ...state,
            ...nextBase,
            prompts: [...state.prompts, {
              id: pid,
              seat,
              text: `Remove any amount of XP on your Character (up to ${xp}) for +${e.perXp} Damage per XP on ${def.name}.`,
              options: Array.from({ length: xp }, (_, i) => String(i + 1)),
              payload: { kind: 'we046ChooseAmount', weaponInstanceId: instanceId, perXp: String(e.perXp) },
            }],
          };
        }
        if (e.kind === 'selfPlusDamageTrashAtTurnEnd') {
          if (used.has(instanceId)) return { ...state, ...nextBase };
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => (s.seat === seat ? {
              ...s,
              weaponDamageBonusById: { ...(s.weaponDamageBonusById ?? {}), [instanceId]: (s.weaponDamageBonusById?.[instanceId] ?? 0) + e.amount },
              trashAtEndOfTurn: [...(s.trashAtEndOfTurn ?? []), instanceId],
              usedWeaponEffectsThisTurn: [...(s.usedWeaponEffectsThisTurn ?? []), instanceId],
            } : s)),
          };
        }
        // CW-028 Machine Gun w/ Launcher: arm the launcher for this turn. While
        // armed the weapon deals NO weapon Damage and its `amount` is dealt to
        // every Revealed Infected instead.
        if (e.kind === 'armLauncherForAllRevealed') {
          if (used.has(instanceId)) return { ...state, ...nextBase };
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => (s.seat === seat ? {
              ...s,
              armedLauncherInstanceId: instanceId,
              usedWeaponEffectsThisTurn: [...(s.usedWeaponEffectsThisTurn ?? []), instanceId],
            } : s)),
          };
        }
        // CW-029 Sawed-Off Double Barrel: once per turn, trash 1 Ammunition card
        // from the play area for +X Damage (X = the Ammo on the trashed card).
        if (e.kind === 'trashAmmoFromPlayForDamage') {
          if (used.has(instanceId)) return { ...state, ...nextBase };
          const ammoInPlay = player.playArea.filter(id => cardDef(state, id)?.type === 'ammunition');
          if (ammoInPlay.length === 0) return { ...state, ...nextBase };
          return {
            ...state,
            ...nextBase,
            prompts: [...state.prompts, {
              id: pid,
              seat,
              text: `${def.name}: trash 1 Ammunition card from your play area. This weapon gets +X Damage this turn, equal to the Ammo trashed.`,
              options: [...ammoInPlay, 'Decline'],
              payload: { kind: 'cw029TrashAmmo', weaponInstanceId: instanceId },
            }],
          };
        }
      }
      return { ...state, ...nextBase };
    }

    case 'useActionAbility': {
      // CAC-016 Take Them Down!: discard this Action from the Play Area to move
      // 1 Weapon from the Discard Pile to the Hand. Free action, once per turn
      // (enforced by validate's log scan).
      const { seat, instanceId } = action;
      const player = state.seats[seat] as PlayerState;
      const def = cardDef(state, instanceId);
      if (def === undefined || def.type !== 'action') return { ...state, ...nextBase };
      if (!player.playArea.includes(instanceId)) return { ...state, ...nextBase };
      const weaponsInDiscard = player.discard.filter(id => cardDef(state, id)?.type === 'weapon');
      if (weaponsInDiscard.length === 0) return { ...state, ...nextBase };
      return {
        ...state,
        ...nextBase,
        prompts: [...state.prompts, {
          id: `cac016-${seat}-v${nextBase.version}`,
          seat,
          text: `${def.name}: discard this Action from your Play Area to move 1 Weapon from your Discard Pile to your Hand.`,
          options: [...weaponsInDiscard, 'Decline'],
          payload: { kind: 'cac016ChooseWeapon', actionInstanceId: instanceId },
        }],
      };
    }

    case 'usePreExploreXpAbility': {
      // CW-035 Scoped Colt Anaconda: pay N XP before Exploring. The first
      // Infected Revealed this turn gets that XP (+1 Decoration, +5 Health,
      // +5 Damage per XP).
      const { seat, instanceId, amount } = action;
      const player = state.seats[seat] as PlayerState;
      const def = cardDef(state, instanceId);
      if (def === undefined || def.type !== 'weapon') return { ...state, ...nextBase };
      const xp = player.xp ?? 0;
      if (amount < 1 || amount > xp) return { ...state, ...nextBase };
      return {
        ...state,
        ...nextBase,
        seats: state.seats.map(s => (s.seat === seat
          ? { ...s, xp: xp - amount, scopedMagnumXp: (s.scopedMagnumXp ?? 0) + amount }
          : s)),
      };
    }

    case 'courtyardStart': {
      // Courtyard (loc-048): dedicated entry mirroring useLocation's 1X charge.
      const { seat } = action;
      const player = state.seats[seat];
      const loc = (state.locations ?? []).find(l => state.cardDefs[state.cards[l.instanceId]?.cardId ?? '']?.id === 'loc-048');
      if (loc === undefined || player === undefined) return { ...state, ...nextBase };
      const def = state.cardDefs[state.cards[loc.instanceId]?.cardId ?? ''];
      const cost = def?.locationCost ?? 0;
      const used = (player.locationUsesThisTurn ?? []).filter(x => x === loc.instanceId).length;
      if (player.buysLeft < 1 || player.turnGold < cost || (def?.locationMaxPerTurn !== undefined && used >= def.locationMaxPerTurn)) {
        return { ...state, ...nextBase };
      }
      const charged: GameState = {
        ...state, ...nextBase,
        seats: state.seats.map(x => (x.seat === seat
          ? { ...x, buysLeft: x.buysLeft - 1, turnGold: x.turnGold - cost, locationUsesThisTurn: [...(x.locationUsesThisTurn ?? []), loc.instanceId] }
          : x)),
      };
      return startCourtyard(charged, seat);
    }
    case 'elevatorDiscardStart': {
      // Elevator Room (loc-050): once a turn, discard an action card to take 1
      // card XP + 20 gold + 20 ammo.
      const { seat } = action;
      const player = state.seats[seat];
      const elId = locationInstanceId(state, 'loc-050');
      if (player === undefined || elId === undefined || !elevatorInvested(state, seat) || cardXp(state, elId) < 1) {
        return { ...state, ...nextBase };
      }
      if ((player.locationUsesThisTurn ?? []).includes(elId)) return { ...state, ...nextBase };
      const actions = player.hand.filter(id => cardDef(state, id)?.type === 'action');
      if (actions.length === 0) return { ...state, ...nextBase };
      return {
        ...state, ...nextBase,
        prompts: [...state.prompts, {
          id: `elevator-${seat}-v${state.version}`,
          seat,
          text: 'Elevator Room: discard an action card to take 1 XP from this card and +20 Gold, +20 Ammo?',
          options: [...actions, 'Decline'],
          payload: { kind: 'elevatorDiscardChoose', locId: elId },
        }],
      };
    }
    case 'forfeitBuy': {
      // Greenhouse (loc-042): forfeit a Buy; if invested and the card has XP,
      // discard 1 card XP and arm +20 damage for the first explore this turn.
      const { seat } = action;
      let next: GameState = {
        ...state,
        ...nextBase,
        seats: state.seats.map(s => (s.seat === seat ? { ...s, buysLeft: s.buysLeft - 1 } : s)),
      };
      const ghId = locationInstanceId(next, 'loc-042');
      if (ghId !== undefined && greenhouseInvested(next, seat) && cardXp(next, ghId) >= 1) {
        next = removeCardXp(next, ghId, 1);
        next = { ...next, greenhouseDamageBonus: { seat, amount: 20 } };
      }
      return next;
    }
    case 'b4mShufflePile': {
      // LO-002 Edonia - Mountain / LO-017 Outdoor Market: once per Round a
      // Player may shuffle 1 Resource Area pile (free action).
      const loc = state.b4mActiveLocation?.cardId;
      if (loc !== 'b4m-lo-002') {
        return { ...state, ...nextBase };
      }
      const round = state.b4mRound?.number;
      if (round !== undefined && state.b4mPileShuffledRound === round) {
        return { ...state, ...nextBase };
      }
      const pile = state.marketPiles[action.pileId];
      if (pile === undefined || pile.cards.length < 2) {
        return { ...state, ...nextBase };
      }
      const r = shuffle(makeRng(state.rngState), pile.cards);
      return {
        ...state,
        ...nextBase,
        rngState: r.rng.s,
        b4mPileShuffledRound: round,
        marketPiles: { ...state.marketPiles, [action.pileId]: { ...pile, cards: r.value } },
      };
    }
    case 'b4mQuickReload': {
      // CS-022 Quick Reload: during your turn, discard a card from your Hand
      // to put an Ammunition card from your Discard Pile into your Hand.
      const qrPlayer = state.seats[action.seat];
      if (qrPlayer === undefined
        || !b4mCampaignSkillActive(state, action.seat, 'b4m-cs-022')
        || !qrPlayer.hand.includes(action.instanceId)) {
        return { ...state, ...nextBase };
      }
      const discardedSeats = state.seats.map(s => (s.seat === action.seat
        ? { ...s, hand: s.hand.filter(id => id !== action.instanceId), discard: [action.instanceId, ...s.discard] }
        : s));
      const ammoIds = (discardedSeats[action.seat]?.discard ?? []).filter(id =>
        cardDef(state, id)?.type === 'ammunition');
      if (ammoIds.length === 0) return { ...state, ...nextBase };
      return {
        ...state,
        ...nextBase,
        seats: discardedSeats,
        prompts: [...state.prompts, {
          id: `b4m-quickreload-${action.seat}-v${nextBase.version}`,
          seat: action.seat,
          text: 'Quick Reload: take an Ammunition card from your Discard Pile into your Hand.',
          options: [...ammoIds, 'Decline'],
          payload: { kind: 'b4mQuickReloadPick' },
        }],
      };
    }
    case 'storeroomRearrangeStart': {
      // Storeroom (loc-030): remove an investment cube to rearrange a weapon
      // pile (choose its new top card) before buying.
      const { seat } = action;
      const loc = (state.locations ?? []).find(l => state.cardDefs[state.cards[l.instanceId]?.cardId ?? '']?.id === 'loc-030' && (l.cubes[seat] ?? 0) > 0);
      if (loc === undefined) return { ...state, ...nextBase };
      const weaponPiles = Object.values(state.marketPiles).filter(pile =>
        pile.cards.length >= 2 && pile.cards.every(id => cardDef(state, id)?.type === 'weapon'));
      if (weaponPiles.length === 0) return { ...state, ...nextBase };
      return {
        ...state,
        ...nextBase,
        locations: (state.locations ?? []).map(l => (l.instanceId === loc.instanceId ? { ...l, cubes: { ...l.cubes, [seat]: (l.cubes[seat] ?? 0) - 1 } } : l)),
        prompts: [...state.prompts, {
          id: `storeroom-pile-${seat}-v${state.version}`,
          seat,
          text: 'Storeroom: choose a weapon pile to rearrange.',
          options: weaponPiles.map(p => p.pileId),
          payload: { kind: 'storeroomChoosePile' },
        }],
      };
    }
    case 'readingRoomPeek': {
      // Reading Room (loc-027): forfeit a buy to look at the top Mansion card
      // (private peek through the log's reveals channel, like Ada's look).
      const { seat } = action;
      const top = state.mansionDeck[0];
      if (top === undefined) return { ...state, ...nextBase };
      recordCardReveals([{ instanceId: top, pile: 'mansion' }]);
      return {
        ...state,
        ...nextBase,
        seats: state.seats.map(s => (s.seat === seat ? { ...s, buysLeft: s.buysLeft - 1 } : s)),
      };
    }
    case 'investLocation': {
      // Fan Locations: spend 1 Buy + the printed gold to place an investment
      // cube on a revealed location. Each cube is a separate buy.
      const { seat, instanceId } = action;
      const player = state.seats[seat] as PlayerState;
      const loc = (state.locations ?? []).find(l => l.instanceId === instanceId);
      if (loc === undefined) return { ...state, ...nextBase };
      const def = state.cardDefs[state.cards[instanceId]?.cardId ?? ''];
      if (def === undefined || def.locationKind !== 'invest') return { ...state, ...nextBase };
      const cost = nextCubeCost(state, instanceId, seat);
      if (cost === undefined) return { ...state, ...nextBase };
      if (player.buysLeft < 1 || player.turnGold < cost) return { ...state, ...nextBase };
      let s: GameState = {
        ...state,
        ...nextBase,
        seats: state.seats.map(x => (x.seat === seat
          ? { ...x, buysLeft: x.buysLeft - 1, turnGold: x.turnGold - cost }
          : x)),
      };
      return addCube(s, instanceId, seat);
    }

    case 'passageStart': {
      // Fan Location (Underground Passage): pay the 1X gold + 1 Buy, then
      // offer the seat's own action cards in hand + discard to trash.
      const { seat } = action;
      const player = state.seats[seat] as PlayerState;
      const passageLoc = (state.locations ?? []).find(l => state.cardDefs[state.cards[l.instanceId]?.cardId ?? '']?.locationKind === 'onex');
      const passageCost = passageLoc !== undefined
        ? (state.cardDefs[state.cards[passageLoc.instanceId]?.cardId ?? '']?.locationCost ?? 0)
        : 0;
      const candidates = [...player.hand, ...player.discard].filter(id => cardDef(state, id)?.type === 'action');
      if (candidates.length === 0) return { ...state, ...nextBase };
      return {
        ...state,
        ...nextBase,
        seats: state.seats.map(x => (x.seat === seat
          ? { ...x, turnGold: x.turnGold - passageCost, buysLeft: x.buysLeft - 1 }
          : x)),
        prompts: [...state.prompts, {
          id: `passage-action-${seat}-v${state.version}`,
          seat,
          text: 'Underground Passage: trash an action card?',
          options: [...candidates, 'Decline'],
          payload: { kind: 'passageActionChoice' },
        }],
      };
    }

    case 'passageChooseAction': {
      // Trash the chosen action, then offer replacements up to cost + 20.
      const { seat, instanceId } = action;
      const player = state.seats[seat] as PlayerState;
      const def = cardDef(state, instanceId);
      if (def === undefined || def.type !== 'action') return { ...state, ...nextBase };
      const cap = (def.cost ?? 0) + 20;
      const options = affordableMarketActions(state, cap);
      if (options.length === 0) return { ...state, ...nextBase };
      const moved = { ...state.cards };
      const inst = moved[instanceId];
      if (inst !== undefined) moved[instanceId] = { ...inst, location: { zone: 'removed', index: 0, seat } };
      let out: GameState = {
        ...state,
        ...nextBase,
        cards: moved,
        removed: [...state.removed, instanceId],
        seats: state.seats.map(x => (x.seat === seat
          ? { ...x, hand: x.hand.filter(id => id !== instanceId), discard: x.discard.filter(id => id !== instanceId) }
          : x)),
      };
      out = {
        ...out,
        prompts: [...out.prompts, {
          id: `passage-gain-${seat}-v${out.version}`,
          seat,
          text: `Underground Passage: gain an action costing up to ${cap}?`,
          options: [...options, 'Decline'],
          payload: { kind: 'passageGainChoice', cap: String(cap) },
        }],
      };
      return out;
    }

    case 'passageChooseGain': {
      // Set the chosen action aside; it is played at the seat's next turn start.
      const { seat, instanceId } = action;
      const pile = Object.values(state.marketPiles).find(p => p.cards[0] === instanceId);
      if (pile === undefined) return { ...state, ...nextBase };
      let out: GameState = {
        ...state,
        ...nextBase,
        marketPiles: {
          ...state.marketPiles,
          [pile.pileId]: { pileId: pile.pileId, cards: pile.cards.slice(1) },
        },
      };
      // The card sits in no zone until the turn start — represent that by
      // leaving the instance registered but out of every list.
      out = {
        ...out,
        cards: { ...out.cards, [instanceId]: { ...out.cards[instanceId]!, location: { zone: 'supply', index: 0 } } },
        seats: out.seats.map(x => (x.seat === seat ? { ...x, setAsideActionInstanceId: instanceId } : x)),
      };
      return out;
    }

    case 'atticStart': {
      // Fan Location (Attic): pay the 1X gold + 1 Buy, then offer the seat's
      // own action cards IN HAND to trash.
      const { seat } = action;
      const player = state.seats[seat] as PlayerState;
      const loc = (state.locations ?? []).find(l => state.cardDefs[state.cards[l.instanceId]?.cardId ?? '']?.locationKind === 'onex'
        && (state.cardDefs[state.cards[l.instanceId]?.cardId ?? '']?.locationRevealEffects ?? []).some(e => e.kind === 'atticUpgrade'));
      const cost = loc !== undefined ? (state.cardDefs[state.cards[loc.instanceId]?.cardId ?? '']?.locationCost ?? 0) : 0;
      const candidates = player.hand.filter(id => cardDef(state, id)?.type === 'action');
      if (candidates.length === 0) return { ...state, ...nextBase };
      return {
        ...state,
        ...nextBase,
        seats: state.seats.map(x => (x.seat === seat
          ? { ...x, turnGold: x.turnGold - cost, buysLeft: x.buysLeft - 1 }
          : x)),
        prompts: [...state.prompts, {
          id: `attic-action-${seat}-v${state.version}`,
          seat,
          text: 'Attic: trash an action card from your hand?',
          options: [...candidates, 'Decline'],
          payload: { kind: 'atticActionChoice' },
        }],
      };
    }

    case 'atticChooseAction': {
      const { seat, instanceId } = action;
      const def = cardDef(state, instanceId);
      if (def === undefined || def.type !== 'action') return { ...state, ...nextBase };
      const loc = (state.locations ?? []).find(l => (state.cardDefs[state.cards[l.instanceId]?.cardId ?? '']?.locationRevealEffects ?? []).some(e => e.kind === 'atticUpgrade'));
      const locDef = loc === undefined ? undefined : state.cardDefs[state.cards[loc.instanceId]?.cardId ?? ''];
      const maxCost = (locDef?.locationRevealEffects ?? []).find(e => e.kind === 'atticUpgrade') as { maxCost: number } | undefined;
      const cap = maxCost?.maxCost ?? 70;
      const options = affordableMarketActions(state, cap);
      if (options.length === 0) return { ...state, ...nextBase };
      const moved = { ...state.cards };
      const inst = moved[instanceId];
      if (inst !== undefined) moved[instanceId] = { ...inst, location: { zone: 'removed', index: 0, seat } };
      let out: GameState = {
        ...state,
        ...nextBase,
        cards: moved,
        removed: [...state.removed, instanceId],
        seats: state.seats.map(x => (x.seat === seat
          ? { ...x, hand: x.hand.filter(id => id !== instanceId) }
          : x)),
      };
      out = {
        ...out,
        prompts: [...out.prompts, {
          id: `attic-gain-${seat}-v${out.version}`,
          seat,
          text: `Attic: gain an action costing up to ${cap}?`,
          options: [...options, 'Decline'],
          payload: { kind: 'atticGainChoice', cap: String(cap) },
        }],
      };
      return out;
    }

    case 'attachCardFaceDown': {
      // CH-016 L1: attach a hand card to the Character face down. A card
      // already attached by this effect returns to hand.
      const { seat, instanceId } = action;
      const player = state.seats[seat] as PlayerState;
      if (!player.hand.includes(instanceId)) return { ...state, ...nextBase };
      const replaced = player.attached.length > 0 ? player.attached[0] : undefined;
      return {
        ...state,
        ...nextBase,
        cards: (() => {
          const moved = { ...state.cards };
          const inst = moved[instanceId];
          if (inst !== undefined) moved[instanceId] = { ...inst, location: { zone: 'attached', index: 0, seat } };
          if (replaced !== undefined) {
            const r = moved[replaced];
            if (r !== undefined) moved[replaced] = { ...r, location: { zone: 'hand', index: 0, seat } };
          }
          return moved;
        })(),
        seats: state.seats.map(x => (x.seat === seat
          ? {
            ...x,
            hand: [...x.hand.filter(id => id !== instanceId), ...(replaced !== undefined ? [replaced] : [])],
            attached: [instanceId],
          }
          : x)),
      };
    }

    case 'helenaRevealChoice': {
      // CH-017 L2: the reveal-time discard. Declining arms nothing.
      const { seat, instanceId } = action;
      if (instanceId === 'Decline') {
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === seat ? { ...x, helenaRevealBonus: 0 } : x)),
        };
      }
      const player = state.seats[seat] as PlayerState;
      if (!player.hand.includes(instanceId)) return { ...state, ...nextBase };
      const moved = { ...state.cards };
      const inst = moved[instanceId];
      if (inst !== undefined) moved[instanceId] = { ...inst, location: { zone: 'discard', index: 0, seat } };
      const withDiscard: GameState = {
        ...state,
        ...nextBase,
        cards: moved,
        seats: state.seats.map(x => (x.seat === seat
          ? { ...x, hand: x.hand.filter(id => id !== instanceId), discard: [...x.discard, instanceId] }
          : x)),
      };
      const marked = markRevealDiscardForDamageUsed(withDiscard, seat);
      return {
        ...marked,
        seats: marked.seats.map(x => (x.seat === seat ? { ...x, helenaRevealBonus: 10 } : x)),
      };
    }

    case 'postTurnTrashChoose': {
      // END-OF-TURN PHASE: accumulate picks, then finalize the cleanup.
      const { seat, instanceId } = action;
      if (state.pendingEndPhaseSeat !== seat) return { ...state, ...nextBase };
      const prompt = state.prompts.find(p => p.id === `endphase-trash-${seat}-v${state.version}`) ??
        state.prompts.find(p => p.payload?.kind === 'postTurnTrashChoice');
      const trash = Number(prompt?.payload?.trash ?? 0);
      const draw = Number(prompt?.payload?.draw ?? 0);
      const already = Number(prompt?.payload?.trashed ?? 0);
      const player = state.seats[seat] as PlayerState;
      if (instanceId === 'Done') {
        return finalizePostTurnCleanup(state, seat, trash, draw, already);
      }
      if (!player.hand.includes(instanceId) || already >= trash) {
        return finalizePostTurnCleanup(state, seat, trash, draw, already);
      }
      const trashedTotal = already + 1;
      const version = state.version + 1;
      return {
        ...state,
        version,
        postTurnTrashIds: [...(state.postTurnTrashIds ?? []), instanceId],
        cards: (() => {
          const moved = { ...state.cards };
          const inst = moved[instanceId];
          if (inst !== undefined) moved[instanceId] = { ...inst, location: { zone: 'removed', index: 0, seat } };
          return moved;
        })(),
        removed: [...state.removed, instanceId],
        seats: state.seats.map(x => (x.seat === seat ? { ...x, hand: x.hand.filter(id => id !== instanceId) } : x)),
        prompts: [...state.prompts.filter(p => p.id !== prompt?.id), {
          id: `endphase-trash-${seat}-v${version}`,
          seat,
          text: `Art Supply Room: trash up to ${trash} (trashed ${trashedTotal}, or Done)`,
          options: [...player.hand.filter(id => id !== instanceId), 'Done'],
          payload: { kind: 'postTurnTrashChoice', trash: String(trash), draw: String(draw), trashed: String(trashedTotal) },
        }],
      };
    }

    /** Close the end-of-turn phase: shuffle + draw, clear the pending seat. */
    function finalizePostTurnCleanup(base: GameState, seat: number, trash: number, draw: number, trashedCount: number): GameState {
      void trash;
      void trashedCount;
      const player = base.seats[seat] as PlayerState;
      const loc = (base.locations ?? []).find(l => (player.locationUsesThisTurn ?? []).includes(l.instanceId)
        && hasPostTurnCleanup(base, l.instanceId));
      const def = loc === undefined ? undefined : base.cardDefs[base.cards[loc.instanceId]?.cardId ?? ''];
      const effect = (def?.locationRevealEffects ?? []).find(e => e.kind === 'postTurnCleanup') as
        { trash: number; draw: number } | undefined;
      const trashedIds = base.postTurnTrashIds ?? [];
      const result = effect === undefined
        ? { player, rngState: base.rngState }
        : applyPostTurnCleanupChosen(player, effect, trashedIds, base.rngState);
      return {
        ...base,
        rngState: result.rngState,
        pendingEndPhaseSeat: undefined,
        postTurnTrashIds: undefined,
        seats: base.seats.map(x => (x.seat === seat ? result.player : x)),
        prompts: base.prompts.filter(p => p.payload?.kind !== 'postTurnTrashChoice'),
      };
    }

    case 'atticChooseGain': {
      // The gained action goes straight to the hand (no set-aside).
      const { seat, instanceId } = action;
      const pile = Object.values(state.marketPiles).find(p => p.cards[0] === instanceId);
      if (pile === undefined) return { ...state, ...nextBase };
      return {
        ...state,
        ...nextBase,
        marketPiles: {
          ...state.marketPiles,
          [pile.pileId]: { pileId: pile.pileId, cards: pile.cards.slice(1) },
        },
        cards: { ...state.cards, [instanceId]: { ...state.cards[instanceId]!, location: { zone: 'hand', index: 0, seat } } },
        seats: state.seats.map(x => (x.seat === seat ? { ...x, hand: [...x.hand, instanceId] } : x)),
      };
    }

    case 'useLocation': {
      // Fan Locations (1X): pay the printed gold + 1 Buy for a one-shot effect.
      const { seat, instanceId } = action;
      const player = state.seats[seat] as PlayerState;
      const loc = (state.locations ?? []).find(l => l.instanceId === instanceId);
      if (loc === undefined) return { ...state, ...nextBase };
      const def = state.cardDefs[state.cards[instanceId]?.cardId ?? ''];
      if (def === undefined || def.locationKind !== 'onex') return { ...state, ...nextBase };
      const cost = def.locationCost ?? 0;
      if (player.buysLeft < 1 || player.turnGold < cost) return { ...state, ...nextBase };
      const used = player.locationUsesThisTurn ?? [];
      if (def.locationMaxPerTurn !== undefined && used.filter(x => x === instanceId).length >= def.locationMaxPerTurn) {
        return { ...state, ...nextBase };
      }
      let s: GameState = {
        ...state,
        ...nextBase,
        seats: state.seats.map(x => (x.seat === seat
          ? {
            ...x,
            buysLeft: x.buysLeft - 1,
            turnGold: x.turnGold - cost,
            locationUsesThisTurn: [...(x.locationUsesThisTurn ?? []), instanceId],
          }
          : x)),
      };
      for (const effect of def.locationRevealEffects ?? []) {
        if (effect.kind === 'onexGainAmmoAndDamagePerCardGained') {
          s = {
            ...s,
            seats: s.seats.map(x => (x.seat === seat
              ? { ...x, turnAmmo: x.turnAmmo + effect.ammo, buysLeft: x.buysLeft + 1, arklayArmed: true }
              : x)),
          };
        } else if (effect.kind === 'onexCorridor') {
          // Corridor: only if Inventory AND discard are empty; choose ammo or skills.
          const p = s.seats[seat];
          if (p !== undefined && p.inventory.length === 0 && p.discard.length === 0) {
            s = { ...s, prompts: [...s.prompts, {
              id: `corridor-${seat}-v${s.version}`,
              seat,
              text: 'Corridor: gain 3 Ammo x30, or draw 2 skills and keep 1?',
              options: ['Gain 3 Ammo x30', 'Draw 2 skills (keep 1)', 'Decline'],
              payload: { kind: 'corridorChoice' },
            }] };
          }
        } else if (effect.kind === 'onexCostumeRoom') {
          // Costume Room: gain 2 Infections, then +1 XP / 10 ammo per infection
          // gained this turn (the 2 just gained count), and +1 Explore.
          s = gainInfections(s, seat, 2);
          const n = s.seats[seat]?.infectionsGainedThisTurn ?? 0;
          s = { ...s, seats: s.seats.map(x => (x.seat === seat
            ? { ...x, xp: (x.xp ?? 0) + n, turnAmmo: (x.turnAmmo ?? 0) + 10 * n, exploresLeft: x.exploresLeft + 1 }
            : x)) };
        } else if (effect.kind === 'onexCourtyard') {
          s = startCourtyard(s, seat);
        } else if (effect.kind === 'onexDiningHallTakeXp') {
          // Dining Hall: using the room takes ALL its stored XP as personal XP.
          const dhId = locationInstanceId(s, 'loc-049');
          if (dhId !== undefined) {
            const stored = cardXp(s, dhId);
            if (stored > 0) {
              s = removeCardXp(s, dhId, stored);
              s = { ...s, seats: s.seats.map(x => (x.seat === seat ? { ...x, xp: (x.xp ?? 0) + stored } : x)) };
            }
          }
        } else if (effect.kind === 'onexGainBuyAndAmmo') {
          // Attic Landing: +1 Buy, then gain a `ammo` ammo card (its own
          // Ammo/Gold bonus applies, as for any gained ammo card).
          const pile = Object.values(s.marketPiles).find(p => {
            const topId = p.cards[0];
            const d = topId === undefined ? undefined : s.cardDefs[s.cards[topId]?.cardId ?? ''];
            return d?.type === 'ammunition' && (d.bonuses?.ammo ?? 0) === effect.ammo;
          });
          const topId = pile?.cards[0];
          if (pile !== undefined && topId !== undefined) {
            const ammoDef = s.cardDefs[s.cards[topId]?.cardId ?? ''];
            // `s` already carries the 1X gold + Buy charge from useLocation's
            // own deduction above; gain on top of THAT, not the pre-charge state.
            const gained = gainCard(s, { seat, instanceId: topId, cardId: ammoDef?.id ?? '', destination: 'discard' });
            const after = gained.seats[seat] as PlayerState;
            const played = ammoDef === undefined
              ? { player: after, rngState: gained.rngState }
              : withBonusesAndDraws(after, ammoDef, gained.rngState);
            s = {
              ...gained,
              rngState: played.rngState,
              seats: gained.seats.map(x => (x.seat === seat
                ? { ...played.player, buysLeft: played.player.buysLeft + 1 }
                : x)),
            };
          } else {
            s = { ...s, seats: s.seats.map(x => (x.seat === seat ? { ...x, buysLeft: x.buysLeft + 1 } : x)) };
          }
        } else if (effect.kind === 'onexLookThroughDiscard') {
          // Armor Room: one ammo + one action + one weapon from the discard
          // go to the TOP of the Inventory, then gain `xp` XP.
          const takeType = (type: string): string | undefined =>
            player.discard.find(id => cardDef(s, id)?.type === type);
          const picks = [takeType('ammunition'), takeType('action'), takeType('weapon')]
            .filter((id): id is string => id !== undefined);
          if (picks.length > 0) {
            s = {
              ...s,
              cards: (() => {
                const moved = { ...s.cards };
                for (const id of picks) {
                  const inst = moved[id];
                  if (inst !== undefined) moved[id] = { ...inst, location: { zone: 'inventory', index: 0, seat } };
                }
                return moved;
              })(),
              seats: s.seats.map(x => (x.seat === seat
                ? {
                  ...x,
                  discard: x.discard.filter(id => !picks.includes(id)),
                  inventory: [...picks.slice().reverse(), ...x.inventory.filter(id => !picks.includes(id))],
                  xp: (x.xp ?? 0) + effect.xp,
                }
                : x)),
            };
          } else {
            s = { ...s, seats: s.seats.map(x => (x.seat === seat ? { ...x, xp: (x.xp ?? 0) + effect.xp } : x)) };
          }
        } else if (effect.kind === 'onexAddXpTokenToPile') {
          // Bar: choose a Resource Area pile to carry an XP token.
          const candidates = Object.values(s.marketPiles)
            .filter(p => p.cards.length > 0 && !pileHasXpToken(s, p.pileId))
            .map(p => p.pileId);
          if (candidates.length > 0) {
            s = {
              ...s,
              prompts: [...s.prompts, {
                id: `bar-token-${seat}-v${s.version}`,
                seat,
                text: 'Bar: add an XP token to which supply pile?',
                options: candidates,
                payload: { kind: 'barTokenChoice' },
              }],
            };
          }
        } else if (effect.kind === 'onexGainAmmoAndChooseCard') {
          // Bedroom: gain `ammoCount` Ammo x`ammo`, then choose a card up to `maxCost`.
          for (let i = 0; i < effect.ammoCount; i += 1) {
            s = gainAmmoCard(s, seat, 1);
          }
          // Gained ammo cards credit their Ammo bonus to the turn's pool
          // immediately (the player does not have to play them).
          s = {
            ...s,
            seats: s.seats.map(x => (x.seat === seat
              ? { ...x, turnAmmo: x.turnAmmo + effect.ammo * effect.ammoCount }
              : x)),
          };
          const options = affordableMarketActions(s, effect.maxCost);
          if (options.length > 0) {
            s = {
              ...s,
              prompts: [...s.prompts, {
                id: `bedroom-gain-${seat}-v${s.version}`,
                seat,
                text: `Bedroom: gain a card costing up to ${effect.maxCost}?`,
                options: [...options, 'Decline'],
                payload: { kind: 'bedroomGainChoice', maxCost: String(effect.maxCost) },
              }],
            };
          }
        } else if (effect.kind === 'onexGainInfectionThenTrash') {
          // Birdcage Corridor: choose whether to gain an infection; if yes, a
          // hand card must be trashed (second prompt, chain resolved in
          // chooseOption).
          s = {
            ...s,
            prompts: [...s.prompts, {
              id: `birdcage-inf-${seat}-v${s.version}`,
              seat,
              text: `${def.name}: gain an infection?`,
              options: ['Gain', 'Decline'],
              payload: { kind: 'birdcageInfectionChoice' },
            }],
          };
        } else if (effect.kind === 'onexFirstExploreDamagePer10Cost') {
          // Birdcage Corridor: arm +10 damage per 10 of the location's cost
          // for the FIRST explore this turn (consumed by that explore).
          const bonus = Math.floor((def.locationCost ?? 0) / 10) * effect.per10;
          s = {
            ...s,
            seats: s.seats.map(x => (x.seat === seat
              ? { ...x, firstExploreDamageBonus: (x.firstExploreDamageBonus ?? 0) + bonus }
              : x)),
          };
        } else if (effect.kind === 'onexGainHealthOrRemoveInfection') {
          // Boiler Storage Area: heal `health` or remove one of your own
          // infections.
          s = {
            ...s,
            prompts: [...s.prompts, {
              id: `boiler-cur-${seat}-v${s.version}`,
              seat,
              text: `${def.name}: gain ${effect.health} health or remove an infection?`,
              options: [`Gain ${effect.health} Health`, 'Remove an Infection'],
              payload: { kind: 'boilerHealthOrCure', health: String(effect.health) },
            }],
          };
        } else if (effect.kind === 'onexCemeteryCosts') {
          // Cemetery: lose hp, gain an infection, gain ammo.
          s = {
            ...s,
            seats: s.seats.map(x => (x.seat === seat
              ? {
                ...x,
                hp: Math.max(0, x.hp - effect.hp),
                turnAmmo: x.turnAmmo + effect.ammo,
              }
              : x)),
          };
          s = gainInfections(s, seat, 1);
        }
      }
      return s;
    }

    case 'chooseOption': {
      const { seat, promptId, option } = action;
      const prompt = state.prompts.find(p => p.id === promptId) as NonNullable<GameState['prompts'][number]>;
      const newPrompts = state.prompts.filter(p => p.id !== promptId);
      const player = state.seats[seat] as PlayerState;
      const kind = prompt.payload?.kind;
      const chosenId = prompt.options[option];
      const instanceId = String(prompt.payload?.instanceId ?? '');

      // Versus Mode: the attacker may take one Weapon from the defeated
      // Character's Inventory/Hand/Discard, then the defender draws a new Hand.
      if (kind === 'versusLoot') {
        const defenderSeat = Number(prompt.payload?.defenderSeat ?? -1);
        return resolveVersusLoot(
          { ...state, ...nextBase, prompts: newPrompts },
          seat,
          defenderSeat,
          chosenId,
        );
      }

      // Mercenaries Skill draft: advance the draft state machine.
      if (kind === 'skillDraftPick' || kind === 'skillDraftKeep') {
        return advanceDraft({ ...state, ...nextBase, prompts: newPrompts }, seat, chosenId ?? '');
      }

      // Alliance guided attach: pick a card, then — only when the Partner is
      // already full — pick which slot to replace.
      if (kind === 'attachToPartnerCard') {
        const chosen = chosenId ?? '';
        const attached = player.partnerAttached ?? [];
        const cap = partnerAttachCap(seatAbilities(state, seat));
        if (attached.length >= cap) {
          return {
            ...state,
            ...nextBase,
            prompts: [...newPrompts, {
              id: `atp-slot-${seat}-${state.version}`,
              seat,
              text: 'Your Partner already has 2 cards attached — choose one to replace.',
              options: attached.slice(0, cap),
              payload: { kind: 'attachToPartnerSlot', instanceId: chosen },
            }],
          };
        }
        return {
          ...state,
          ...nextBase,
          prompts: newPrompts,
          seats: attachToPartnerSeats(state, seat, chosen),
        };
      }
      if (kind === 'attachToPartnerSlot') {
        const chosen = String(prompt.payload?.instanceId ?? '');
        return {
          ...state,
          ...nextBase,
          prompts: newPrompts,
          seats: attachToPartnerSeats(state, seat, chosen, option as 0 | 1),
        };
      }

      if (kind === 'weskersSecretMansion' && chosenId !== undefined) {
        const top4 = state.mansionDeck.slice(0, 4);
        const rest = state.mansionDeck.slice(4);
        if (chosenId === 'Decline') {
          return { ...state, ...nextBase, mansionDeck: [...rest, ...top4], prompts: newPrompts };
        }
        const remaining = top4.filter(id => id !== chosenId);
        return { ...state, ...nextBase, mansionDeck: [chosenId, ...rest, ...remaining], prompts: newPrompts };
      }
      if (kind === 'lookAtMansionTop3AndReorder') {
        // AC-003 The Ecliptic Express: show top 3, player reorders (simplified: keep order for now)
        // The "must explore" effect is handled via mustExplore flag
        const top3 = state.mansionDeck.slice(0, 3);
        const rest = state.mansionDeck.slice(3);
        // For now, keep the order as-is. Full reordering requires multi-step prompt.
        return {
          ...state,
          ...nextBase,
          mansionDeck: [...top3, ...rest],
          seats: state.seats.map(s => (s.seat === seat ? { ...s, mustExplore: true } : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'rollD6ForDamageEffect') {
        // AC-003 Unknown Odds: roll d6 and apply damage effect
        const roll = nextInt(makeRng(state.rngState), 6).value + 1;
        const newRng = nextInt(makeRng(state.rngState), 6).rng.s;
        let newPlayer = { ...player };
        // 1-2: take 20 damage, 3-4: +20 damage this turn, 5-6: +10 damage and take 10 damage
        if (roll <= 2) {
          newPlayer.hp = Math.max(0, newPlayer.hp - 20);
        } else if (roll <= 4) {
          newPlayer.weaponDamageBonusThisTurn = (newPlayer.weaponDamageBonusThisTurn ?? 0) + 20;
        } else {
          newPlayer.weaponDamageBonusThisTurn = (newPlayer.weaponDamageBonusThisTurn ?? 0) + 10;
          newPlayer.hp = Math.max(0, newPlayer.hp - 10);
        }
        return {
          ...state,
          ...nextBase,
          rngState: newRng,
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'martialArtsChoice') {
        // AC-000 Martial Arts: choose +10 damage to Knife/Melee OR attach for double damage
        if (chosenId === '+10 Damage to Knife/Melee') {
          // Option 1: +10 damage to Knife and Melee weapons this turn
          const newPlayer = { ...player, knifeMeleeDamageBonusThisTurn: (player.knifeMeleeDamageBonusThisTurn ?? 0) + 10 };
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
            prompts: newPrompts,
          };
        } else if (chosenId === 'Attach for Double Damage') {
          // Option 2: Attach to character
          const newPlayer = {
            ...player,
            attached: [...player.attached, instanceId],
            playArea: player.playArea.filter(id => id !== instanceId),
          };
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
            prompts: newPrompts,
          };
        }
      }
      if (kind === 'tacticalAdvanceChooseType') {
        // AC-003 Tactical Advance: choose weapon type for +5 damage (+10 for Melee/Knife)
        const chosenType = chosenId?.toLowerCase();
        if (chosenType !== undefined) {
          const bonus = (chosenType === 'melee' || chosenType === 'knife') ? 10 : 5;
          const newPlayer = {
            ...player,
            tacticalAdvanceType: chosenType,
            tacticalAdvanceBonus: bonus,
          };
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
            prompts: newPrompts,
          };
        }
      }
      if (kind === 'mysteriousFindRoll') {
        // AC-003 Mysterious Find: roll d6 for cards/ammo/gold
        const roll = nextInt(makeRng(state.rngState), 6).value + 1;
        const newRng = nextInt(makeRng(state.rngState), 6).rng.s;
        let newPlayer = { ...player };
        // 1-2: +3 Cards, 3-4: +30 Ammo, 5-6: +30 Gold
        if (roll <= 2) {
          const d = drawWithReshuffle({ deck: newPlayer.inventory, discard: newPlayer.discard, count: 3, rngState: newRng });
          newPlayer = { ...newPlayer, hand: [...newPlayer.hand, ...d.hand], inventory: d.deck, discard: d.discard };
        } else if (roll <= 4) {
          newPlayer = { ...newPlayer, turnAmmo: newPlayer.turnAmmo + 30 };
        } else {
          newPlayer = { ...newPlayer, turnGold: newPlayer.turnGold + 30 };
        }
        return {
          ...state,
          ...nextBase,
          rngState: newRng,
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'recoverWeaponFromDiscardToHand' && chosenId !== undefined) {
        if (chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s =>
            s.seat === seat
              ? { ...player, hand: [...player.hand, chosenId], discard: player.discard.filter(id => id !== chosenId) }
              : s,
          ),
          prompts: newPrompts,
        };
      }

      if (kind === 'moveHandCardToTopOfInventory' && chosenId !== undefined) {
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s =>
            s.seat === seat
              ? { ...player, hand: player.hand.filter(id => id !== chosenId), inventory: [chosenId, ...player.inventory] }
              : s,
          ),
          prompts: newPrompts,
        };
      }

      if (kind === 'trashHandCard' && chosenId !== undefined) {
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s =>
            s.seat === seat ? { ...player, hand: player.hand.filter(id => id !== chosenId) } : s,
          ),
          removed: [...state.removed, chosenId],
          prompts: trashRedirectPrompt(state, seat, chosenId, newPrompts, nextBase.version),
        };
      }

      // B4M-AC-002 Fateful Encounter: trash 1 from Hand, then may shuffle a
      // Resource Pile.
      if (kind === 'b4mTrashForShuffle' && chosenId !== undefined) {
        const trashed: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...player, hand: player.hand.filter(id => id !== chosenId) } : s)),
          removed: [...state.removed, chosenId],
          prompts: newPrompts,
        };
        const piles = Object.values(state.marketPiles).filter(p => p.cards.length >= 2);
        if (piles.length === 0) return trashed;
        return {
          ...trashed,
          prompts: [...newPrompts, {
            id: `b4mShuffle-${seat}-v${nextBase.version}`,
            seat,
            text: 'Fateful Encounter: shuffle a Resource Pile?',
            options: [...piles.map(p => p.pileId), 'Decline'],
            payload: { kind: 'b4mShuffleChoose' },
          }],
        };
      }

      // B4M-AC-007 Destroy The Evidence: trash 1 from Hand; +1 Action if its
      // cost was more than 0.
      if (kind === 'b4mTrashGainAction' && chosenId !== undefined) {
        const cost = cardDef(state, chosenId)?.cost ?? 0;
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...player, hand: player.hand.filter(id => id !== chosenId), actionsLeft: player.actionsLeft + (cost > 0 ? 1 : 0) }
            : s)),
          removed: [...state.removed, chosenId],
          prompts: newPrompts,
        };
      }

      // B4M-AC-012 Pursue And Evade: pick another Player, then a card in their
      // Discard Pile; it goes to the top of their Inventory.
      if (kind === 'b4mPursueChoosePlayer' && chosenId !== undefined) {
        const target = Number(chosenId);
        const t = state.seats[target];
        if (t === undefined || t.discard.length === 0) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `b4mPursueCard-${seat}-v${nextBase.version}`,
            seat,
            text: 'Pursue And Evade: choose a card from their Discard Pile to put on top of their Inventory.',
            options: [...t.discard],
            payload: { kind: 'b4mPursueChooseCard', targetSeat: String(target) },
          }],
        };
      }
      if (kind === 'b4mPursueChooseCard' && chosenId !== undefined) {
        const target = Number(prompt.payload?.targetSeat ?? '-1');
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => {
            if (s.seat === target) {
              return { ...s, discard: s.discard.filter(id => id !== chosenId), inventory: [chosenId, ...s.inventory] };
            }
            if (s.seat === seat) return { ...s, b4mPursueUsedTurn: state.turnNumber };
            return s;
          }),
          prompts: newPrompts,
        };
      }

      // B4M-AC-006 Hunnigan's Research: three-way choice.
      if (kind === 'b4mHunnigan') {
        if (chosenId === 'Decline' || chosenId === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        if (chosenId === 'Look at Inventory top') {
          const top = player.inventory[0];
          if (top === undefined) return { ...state, ...nextBase, prompts: newPrompts };
          return {
            ...state,
            ...nextBase,
            prompts: [...newPrompts, {
              id: `b4mHunniganTop-${seat}-v${nextBase.version}`,
              seat,
              text: `Hunnigan's Research: the top card of your Inventory is ${cardDef(state, top)?.name ?? 'a card'}. Discard it?`,
              options: ['Discard', 'Keep'],
              payload: { kind: 'b4mHunniganDiscardTop', topCardId: top },
            }],
          };
        }
        if (chosenId === 'End-of-turn Mansion peek') {
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => (s.seat === seat ? { ...s, b4mEndOfTurnMansionPeekTurn: state.turnNumber } : s)),
            prompts: newPrompts,
          };
        }
        if (chosenId === 'Shuffle a Resource Pile') {
          const piles = Object.values(state.marketPiles).filter(p => p.cards.length >= 2);
          if (piles.length === 0) return { ...state, ...nextBase, prompts: newPrompts };
          return {
            ...state,
            ...nextBase,
            prompts: [...newPrompts, {
              id: `b4mShuffle-${seat}-v${nextBase.version}`,
              seat,
              text: "Hunnigan's Research: shuffle a Resource Pile.",
              options: [...piles.map(p => p.pileId), 'Decline'],
              payload: { kind: 'b4mShuffleChoose' },
            }],
          };
        }
        return { ...state, ...nextBase, prompts: newPrompts };
      }
      if (kind === 'b4mHunniganDiscardTop' && chosenId === 'Discard') {
        const top = String(prompt.payload?.topCardId ?? '');
        if (top === '') return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, inventory: s.inventory.filter(id => id !== top), discard: [...s.discard, top] }
            : s)),
          prompts: newPrompts,
        };
      }

      // Shuffle a chosen Resource Pile (B4M-AC-002 / B4M-AC-006 / CS-015), or
      // shuffle the Discard Pile into the Inventory (CS-015).
      if (kind === 'b4mShuffleChoose' && chosenId !== undefined && chosenId !== 'Decline') {
        if (chosenId === 'Shuffle Discard into Inventory') {
          const p = state.seats[seat];
          if (p === undefined) return { ...state, ...nextBase, prompts: newPrompts };
          const r = shuffle(makeRng(state.rngState), [...p.inventory, ...p.discard]);
          return {
            ...state,
            ...nextBase,
            rngState: r.rng.s,
            seats: state.seats.map(s => (s.seat === seat
              ? { ...s, inventory: r.value, discard: [] }
              : s)),
            prompts: newPrompts,
          };
        }
        const pile = state.marketPiles[chosenId];
        if (pile === undefined || pile.cards.length < 2) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const r = shuffle(makeRng(state.rngState), pile.cards);
        return {
          ...state,
          ...nextBase,
          rngState: r.rng.s,
          marketPiles: { ...state.marketPiles, [chosenId]: { ...pile, cards: r.value } },
          prompts: newPrompts,
        };
      }

      // MA-093 Siege: optional end-of-turn Discard → Inventory shuffle during
      // the Round it starts. The choice finishes the turn.
      if (kind === 'b4mSiegeShuffle' && chosenId !== undefined) {
        let base: GameState = {
          ...state,
          ...nextBase,
          prompts: newPrompts,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, b4mSiegeShuffledTurn: state.turnNumber }
            : s)),
        };
        if (chosenId === 'Shuffle Discard into Inventory') {
          const p = base.seats[seat];
          if (p !== undefined) {
            const r = shuffle(makeRng(base.rngState), [...p.inventory, ...p.discard]);
            base = {
              ...base,
              rngState: r.rng.s,
              seats: base.seats.map(s => (s.seat === seat
                ? { ...s, inventory: r.value, discard: [] }
                : s)),
            };
          }
        }
        return endTurnWithRecallChoice(base, seat, { version: nextBase.version, log: nextBase.log });
      }

      // MA-092 Enhanced C-Virus: Trash a card from Hand or Play Area for +10
      // Damage this turn, then re-offer while eligible cards remain.
      if (kind === 'b4mCvirusTrash' && chosenId !== undefined) {
        // MA-092 Enhanced C-Virus: trash a card from Hand or Play Area for +10
        // Damage this turn. The carrier's Explore is parked while the window is
        // open; re-offer while eligible cards remain, then re-dispatch it.
        const ask = state.b4mCvirusTrashAsk;
        if (ask === undefined || ask.exploreSeat !== seat) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const filtered = newPrompts.filter(p => p.payload?.kind !== 'b4mCvirusTrash');
        let s: GameState = {
          ...state,
          ...nextBase,
          prompts: filtered,
          b4mCvirusTrashAsk: undefined,
        };
        if (chosenId !== 'Skip') {
          const p = state.seats[seat];
          const inst = state.cards[chosenId];
          if (p !== undefined && inst !== undefined) {
            const fromHand = p.hand.includes(chosenId);
            const fromPlay = p.playArea.includes(chosenId);
            if (fromHand || fromPlay) {
              s = {
                ...s,
                cards: { ...s.cards, [chosenId]: { ...inst, location: { zone: 'removed', index: 0 } } },
                removed: [...s.removed, chosenId],
                seats: s.seats.map(x => (x.seat === seat
                  ? {
                      ...x,
                      hand: fromHand ? x.hand.filter(id => id !== chosenId) : x.hand,
                      playArea: fromPlay ? x.playArea.filter(id => id !== chosenId) : x.playArea,
                      weaponDamageBonusThisTurn: x.weaponDamageBonusThisTurn + 10,
                    }
                  : x)),
              };
              const again = b4mCvirusTrashPrompt(s, seat);
              if (again !== undefined) {
                return { ...s, b4mCvirusTrashAsk: ask, prompts: [...filtered, again] };
              }
            }
          }
        }
        return applyAction(s, ask.action);
      }

      // CS-022 Quick Reload: take the chosen Ammunition from the Discard Pile.
      if (kind === 'b4mQuickReloadPick' && chosenId !== undefined && chosenId !== 'Decline') {
        const p = state.seats[seat];
        if (p === undefined || !p.discard.includes(chosenId)
          || cardDef(state, chosenId)?.type !== 'ammunition') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, discard: s.discard.filter(id => id !== chosenId), hand: [...s.hand, chosenId] }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'smartReloadTrashAmmo' && chosenId !== undefined) {
        // SK-016: trash a 0-cost ammo, then choose an ammo (cost <= 30) to gain.
        const next: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...player, hand: player.hand.filter(id => id !== chosenId) } : s)),
          removed: [...state.removed, chosenId],
          prompts: newPrompts,
        };
        const ammoTops = Object.values(state.marketPiles)
          .map(p => p.cards[0])
          .filter((id): id is string => id !== undefined)
          .filter(id => {
            const d = cardDef(state, id);
            return d?.type === 'ammunition' && (d.cost ?? 0) <= 30;
          });
        if (ammoTops.length === 0) return next;
        return {
          ...next,
          prompts: [...next.prompts, {
            id: `${prompt.id}:gain`,
            seat,
            text: 'Gain an Ammunition with a cost of 30 or less.',
            options: ammoTops,
            payload: { kind: 'smartReloadGainAmmo' },
          }],
        };
      }
      if (kind === 'smartReloadGainAmmo' && chosenId !== undefined) {
        const pileEntry = Object.entries(state.marketPiles).find(([, p]) => p.cards[0] === chosenId);
        if (pileEntry === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const [pileId, pile] = pileEntry;
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, discard: [...s.discard, chosenId] } : s)),
          marketPiles: { ...state.marketPiles, [pileId]: { ...pile, cards: pile.cards.filter(id => id !== chosenId) } },
          prompts: newPrompts,
        };
      }
      if (kind === 'skillMovePlayAreaWeaponToInventoryTop' && chosenId !== undefined) {
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, playArea: player.playArea.filter(id => id !== chosenId), inventory: [chosenId, ...player.inventory] }
            : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'skillNameWeaponType' && chosenId !== undefined) {
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, skillAmmoDiscountTypes: [...(s.skillAmmoDiscountTypes ?? []), chosenId] }
            : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'skillDuplicateWeaponEffect' && chosenId !== undefined) {
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, pendingSkillEffects: [...(s.pendingSkillEffects ?? []), { kind: 'duplicateWeaponEffect', weaponInstanceId: chosenId }] }
            : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'skillRemoveXpForWeaponDamage' && chosenId !== undefined) {
        const xp = player.xp ?? 0;
        if (xp < 1) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `${prompt.id}:xp`,
            seat,
            text: `Remove how many XP? (1-${xp})`,
            options: Array.from({ length: xp }, (_, i) => String(i + 1)),
            payload: { kind: 'skillRemoveXpAmount', weaponInstanceId: chosenId, skillInstanceId: String(prompt.payload?.skillInstanceId ?? '') },
          }],
        };
      }
      if (kind === 'skillRemoveXpAmount' && chosenId !== undefined) {
        const weaponInstanceId = String(prompt.payload?.weaponInstanceId ?? '');
        const skillInstanceId = String(prompt.payload?.skillInstanceId ?? '');
        return resolveSkillXpAmount({ ...state, ...nextBase, prompts: newPrompts }, seat, skillInstanceId, weaponInstanceId, Number(chosenId));
      }
      if (kind === 'skillRevealPistolsForExplore' && chosenId !== undefined) {
        // SK-029 Handgun Technique LV.2: reveal N Pistols from hand -> +1 Explore.
        if (chosenId !== 'Reveal') return { ...state, ...nextBase, prompts: newPrompts };
        const count = Number(prompt.payload?.count ?? '0');
        const pistols = player.hand.filter(hid => {
          const hDef = cardDef(state, hid);
          return hDef?.type === 'weapon' && isPistolWeapon(state, seat, hid);
        }).slice(0, count);
        recordCardReveals(pistols.map(instanceId => ({ instanceId, pile: 'hand' as const })));
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, exploresLeft: s.exploresLeft + 1 } : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'skillRedirectInfectedEffect' && chosenId !== undefined) {
        // SK-012 Toughness LV.3: arm a reaction redirecting the next Infected
        // effect to the chosen Player.
        const skillInstanceId = String(prompt.payload?.skillInstanceId ?? '');
        const targetSeat = Number(chosenId);
        if (!Number.isInteger(targetSeat) || targetSeat === seat) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, pendingSkillEffects: [...(s.pendingSkillEffects ?? []), { kind: 'redirectNextInfectedEffect', skillInstanceId, targetSeat }] }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'skipNextTurn' || kind === 'noActionsNextTurn') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const targetSeat = Number(chosen);
        if (Number.isNaN(targetSeat)) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s =>
            s.seat === targetSeat
              ? { ...s, skipNextTurn: kind === 'skipNextTurn' ? true : s.skipNextTurn, noActionsNextTurn: kind === 'noActionsNextTurn' ? true : s.noActionsNextTurn }
              : s,
          ),
          prompts: newPrompts,
        };
      }

      if (kind === 'cw013SelfDamage' && chosenId !== undefined) {
        // CW-013 Pump-Action Shotgun: pay 20 damage; the shotgun then gains the
        // Melee type and +10 damage, INCLUDING for the explore that just
        // revealed — so that explore is re-resolved with the boosted weapon.
        const decline = chosenId === 'Decline';
        const cwId = String(prompt.payload?.instanceId ?? '');
        const pe = state.pendingExplore;
        if (cwId === '' || pe === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        let s: GameState = { ...state, ...nextBase, prompts: newPrompts };
        // `idx` is only meaningful when the boost was accepted.
        let idx = -1;
        if (!decline) {
          const cur = s.seats[pe.seat] as PlayerState | undefined;
          if (cur === undefined) return s;
          const ric = applyRicardoDamage(s, pe.seat, cur.hp, 20);
          s = {
            ...ric.state,
            seats: ric.state.seats.map(x => (x.seat === pe.seat ? { ...x, hp: ric.hp } : x)),
          };
          // The printed "this turn" buff on the shotgun itself.
          s = {
            ...s,
            seats: s.seats.map(x => (x.seat === pe.seat
              ? {
                  ...x,
                  weaponDamageBonusById: { ...(x.weaponDamageBonusById ?? {}), [cwId]: (x.weaponDamageBonusById?.[cwId] ?? 0) + 10 },
                  extraWeaponTags: { ...(x.extraWeaponTags ?? {}), [cwId]: [...new Set([...(x.extraWeaponTags?.[cwId] ?? []), 'melee'])] },
                }
              : x)),
          };
          // `pendingExplore.weaponIds` is the SAME ordered array
          // `exploreParams.weapons` was built from.
          idx = (pe.weaponIds ?? []).indexOf(cwId);
        }
        const remaining = newPrompts.some(p => p.payload?.kind === 'cw013SelfDamage');
        if (remaining) return s;
        const reParams = decline || pe.exploreParams === undefined
          ? pe.exploreParams
          : {
            ...pe.exploreParams,
            weapons: pe.exploreParams.weapons.map((w, i) => (i === idx
              ? { ...w, damage: w.damage + 10, tags: [...new Set([...(w.tags ?? []), 'melee'] as readonly string[])] as readonly WeaponTag[] }
              : w)),
          };
        const defeated = pe.autoDefeat === true
          || (reParams !== undefined ? resolveExplore(reParams).kind === 'defeated' : pe.outcome === 'defeated');
        const revealedDef = cardDef(s, pe.revealedInstanceId);
        const updated: NonNullable<GameState['pendingExplore']> = {
          ...pe,
          outcome: defeated ? 'defeated' : 'notDefeated',
          // A flipped outcome needs the not-defeated Damage recomputed (it was
          // stored as 0 while the base outcome said defeated).
          damageTaken: defeated
            ? 0
            : Math.max((revealedDef?.attack ?? 0) + extraDamageTakenWhenNotDefeated(characterAbilities(s, pe.seat)), 0),
          decorationDelta: defeated ? (revealedDef?.decorations ?? 0) : 0,
        };
        const resumed = applyPendingExploreOutcome(s, updated, defeated);
        const ecl = defeated ? eclipticTrashPromptFor(resumed, pe.seat) : undefined;
        return { ...resumed, prompts: ecl !== undefined ? [...newPrompts, ecl] : newPrompts };
      }

      if (kind === 'hunkRedirect' && chosenId !== undefined) {
        // CH-015 Hunk L1: hand the damage Hunk just took to his Partner.
        // 'Decline' leaves it where it landed.
        const decline = chosenId === 'Decline';
        const lost = Number(prompt.payload?.lost ?? '0');
        const cur = state.seats[seat] as PlayerState | undefined;
        if (decline || lost <= 0 || cur === undefined || cur.partnerInstanceId === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const partnerHp = cur.partnerHp ?? cur.hp;
        // The Partner cannot absorb more than its remaining Health; a hit that
        // takes it to 0 kills it (permanent removal, like a leading Partner).
        const applied = Math.min(lost, partnerHp);
        const partnerDied = partnerHp - applied <= 0;
        let s: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === seat
            ? {
                ...x,
                hp: Math.min((x.hp ?? 0) + lost, x.maxHp),
                ...(x.partnerInstanceId !== undefined ? { partnerHp: partnerHp - applied } : {}),
              }
            : x)),
          prompts: newPrompts,
        };
        if (partnerDied) {
          s = removePartnerSkill(s, seat);
          s = {
            ...s,
            seats: s.seats.map(x => (x.seat === seat
              ? {
                  ...x,
                  partnerInstanceId: undefined,
                  partnerAttached: undefined,
                  partnerLeading: undefined,
                  partnerSkillId: undefined,
                  partnerHp: undefined,
                  partnerMaxHp: undefined,
                }
              : x)),
          };
        }
        return s;
      }

      if (kind === 'alfredExploreChoice' && chosenId !== undefined) {
        // cch-002 Alfred Ashford stages (offer site in the explore reducer).
        // Accepting re-dispatches the explore from its pre-explore snapshot
        // — L1 with the revealed card bottomed (the next card becomes the
        // reveal), L2 as a two-card multi-explore (the additional card joins
        // the same battle). Declining advances L1 -> L2 or resumes the
        // deferred outcome.
        const pe = state.pendingExplore;
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        // Multi-explore park: answering replays the parked explore from its
        // pre-reveal snapshot (deck bottomed / exploreCount + 1 / unchanged).
        const multi = state.alfredMultiExplore;
        if (multi !== undefined) {
          const clearedM: GameState = { ...cleared, alfredMultiExplore: undefined, reactiveTrashWindow: undefined };
          const stageM = String(prompt.payload?.stage ?? 'l1');
          let maskM = multi.stagesDone;
          const replayMulti = (deck: readonly string[], count: number): GameState => applyAction({
            ...clearedM,
            log: stripExploreWeaponsByReveal(clearedM.log, multi.seat, multi.revealedIds),
            mansionDeck: deck,
            alfredExploreStages: { afterSeq: clearedM.log.length + 1, mask: maskM },
          }, {
            type: 'explore', seat: multi.seat, weapons: multi.weaponIds, exploreCount: count,
            ...(multi.leader !== undefined ? { leader: multi.leader } : {}),
          });
          const nextOrReplay = (): GameState => {
            const hasL2 = stageM === 'l1' && (maskM & 2) === 0
              && characterAbilities(clearedM, multi.alfredSeat).some(a => a.kind === 'alfredForceAdditionalReveal');
            if (hasL2) {
              return {
                ...clearedM,
                alfredMultiExplore: { ...multi, stagesDone: maskM },
                prompts: [...newPrompts, {
                  id: `alfred-explore-${multi.seat}-v${clearedM.version}`,
                  seat: multi.alfredSeat,
                  text: `Alfred Ashford: force ${(clearedM.seats[multi.seat]?.name ?? 'the exploring player')} to reveal an additional mansion card?`,
                  options: ['Force additional reveal', 'Decline'],
                  payload: { kind: 'alfredExploreChoice', stage: 'l2', alfredSeat: String(multi.alfredSeat) },
                }],
              };
            }
            return replayMulti(clearedM.mansionDeck, multi.exploreCount);
          };
          if (stageM === 'l2') {
            if (chosenId === 'Decline') { maskM |= 2; return nextOrReplay(); }
            maskM |= 2;
            return replayMulti(clearedM.mansionDeck, multi.exploreCount + 1);
          }
          if (chosenId === 'Decline') { maskM |= 1; return nextOrReplay(); }
          maskM |= 1;
          const deckM = sendToBottom({ deck: clearedM.mansionDeck.filter(id => id !== chosenId) }, chosenId).deck;
          return replayMulti(deckM, multi.exploreCount);
        }
        if (pe === undefined || pe.prePlayer === undefined) return { ...cleared, reactiveTrashWindow: undefined };
        const stage = String(prompt.payload?.stage ?? 'l1');
        const alfredSeat = Number(prompt.payload?.alfredSeat ?? -1);
        let mask = pe.alfredStagesDone ?? 0;
        const resumeOrNext = (): GameState => {
          const hasL2 = stage === 'l1' && alfredSeat >= 0
            && characterAbilities(cleared, alfredSeat).some(a => a.kind === 'alfredForceAdditionalReveal')
            && (mask & 2) === 0;
          if (hasL2) {
            return {
              ...cleared,
              pendingExplore: { ...pe, alfredStagesDone: mask },
              prompts: [...newPrompts, {
                id: `alfred-explore-${pe.seat}-${pe.revealedInstanceId}-v${cleared.version}`,
                seat: alfredSeat,
                text: `Alfred Ashford: force ${(cleared.seats[pe.seat]?.name ?? 'the exploring player')} to reveal an additional mansion card?`,
                options: ['Force additional reveal', 'Decline'],
                payload: { kind: 'alfredExploreChoice', stage: 'l2', instanceId: pe.revealedInstanceId, alfredSeat: String(alfredSeat) },
              }],
            };
          }
          const defeated = pe.autoDefeat === true || pe.outcome === 'defeated';
          return applyPendingExploreOutcome(cleared, pe, defeated);
        };
        const redispatch = (deck: readonly string[], exploreCount: number): GameState => {
          const restored: GameState = {
            ...cleared,
            log: stripExploreWeaponsByReveal(cleared.log, pe.seat, [pe.revealedInstanceId]),
            pendingExplore: undefined,
            reactiveTrashWindow: undefined,
            mansionDeck: deck,
            alfredExploreStages: { afterSeq: cleared.log.length + 1, mask },
            seats: cleared.seats.map(x => (x.seat === pe.seat ? pe.prePlayer! : x)),
          };
          return applyAction(restored, {
            type: 'explore', seat: pe.seat, weapons: pe.weaponIds ?? [], exploreCount,
            ...(pe.alfredLeader !== undefined ? { leader: pe.alfredLeader } : {}),
          });
        };
        if (stage === 'l2') {
          if (chosenId === 'Decline') { mask |= 2; return resumeOrNext(); }
          mask |= 2;
          // The deferred explore already popped the revealed card from the
          // deck; restore it on top so the re-dispatched two-card explore
          // reveals it again first, then the additional card.
          const deck = [pe.revealedInstanceId, ...cleared.mansionDeck.filter(id => id !== pe.revealedInstanceId)];
          return redispatch(deck, 2);
        }
        if (chosenId === 'Decline') { mask |= 1; return resumeOrNext(); }
        mask |= 1;
        const deck = sendToBottom({ deck: cleared.mansionDeck.filter(id => id !== chosenId) }, chosenId).deck;
        return redispatch(deck, 1);
      }

      if (kind === 'uroborosInjection' && chosenId !== undefined) {
        // AC-018 Uroboros Injection: trash the card to give the revealed
        // Infected +20 Health. That can change the combat OUTCOME, so the explore
        // was deferred — re-resolve it now and apply the new outcome.
        const decline = chosenId === 'Decline';
        // The seat may have been Downed after the window opened, folding the
        // card into its Inventory; only the card it still owns can be trashed.
        const current = state.seats[seat] ?? player;
        const used = !decline && seatOwnsCard(current, chosenId);
        let s: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === seat
            ? (used ? removeOwnedCard(x, chosenId) : x)
            : x)),
          removed: used ? [...state.removed, chosenId] : state.removed,
          reactiveTrashWindow: undefined,
          prompts: newPrompts,
        };
        const remaining = newPrompts.some(p => p.payload?.kind === 'uroborosInjection');
        const pe = s.pendingExplore;
        if (!remaining && pe !== undefined) {
          // Declining applies no +20. An unconditional auto-defeat (Rocket
          // Launcher / Crossbow) always wins over the re-resolve.
          const reParams = !used || pe.exploreParams === undefined
            ? pe.exploreParams
            : {
              ...pe.exploreParams,
              revealed: { ...pe.exploreParams.revealed, hp: (pe.exploreParams.revealed?.hp ?? 0) + 20 },
            };
          const defeated = pe.autoDefeat === true
            || (reParams !== undefined
              ? resolveExplore(reParams).kind === 'defeated'
              : pe.outcome === 'defeated');
          const revealedDef = cardDef(s, pe.revealedInstanceId);
          const updated: NonNullable<GameState['pendingExplore']> = {
            ...pe,
            outcome: defeated ? 'defeated' : 'notDefeated',
            // The base outcome was computed BEFORE the +20, so a flipped result
            // needs the not-defeated Damage recomputed (it was stored as 0).
            damageTaken: defeated
              ? 0
              : Math.max((revealedDef?.attack ?? 0) + extraDamageTakenWhenNotDefeated(characterAbilities(s, pe.seat)), 0),
            decorationDelta: defeated ? (revealedDef?.decorations ?? 0) : 0,
          };
          const resumed = applyPendingExploreOutcome(s, updated, defeated);
          const ecl = defeated ? eclipticTrashPromptFor(resumed, pe.seat) : undefined;
          return { ...resumed, prompts: ecl !== undefined ? [...newPrompts, ecl] : newPrompts };
        }
        return s;
      }

      if (kind === 'fightOrFlight' && chosenId !== undefined) {
        // AC-042 Fight or Flight: trash the card; when the revealed Infected has
        // more Health than the Exploring Character, the explore is cancelled
        // (the Infected goes to the bottom of the Mansion, no combat).
        const pe = state.pendingExplore;
        // 'Decline' is a label, not a card instance — never trash it.
        const decline = chosenId === 'Decline';
        const current = state.seats[seat] ?? player;
        const used = !decline && seatOwnsCard(current, chosenId);
        let s: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === seat
            ? (used ? removeOwnedCard(x, chosenId) : x)
            : x)),
          removed: used ? [...state.removed, chosenId] : state.removed,
          reactiveTrashWindow: undefined,
          prompts: newPrompts,
        };
        const remaining = newPrompts.some(p => p.payload?.kind === 'fightOrFlight');
        if (!remaining && pe) {
          const revealedDef = cardDef(s, pe.revealedInstanceId);
          // Declining leaves the Explore untouched; only a trashed Fight or
          // Flight cancels it.
          const cancel = used
            && pe.revealHpThreshold !== undefined
            && (revealedDef?.hp ?? 0) > pe.revealHpThreshold;
          if (cancel) {
            const pre = pe.prePlayer ?? s.seats[pe.seat] ?? pe.newPlayer;
            // The cancel undoes the Explore itself, but other prompts may have
            // moved cards for this seat while the window was open. Keep any
            // instance that is not part of the pre-Explore snapshot, or it
            // would be left in no zone at all.
            const preZones = new Set<string>([
              ...pre.hand, ...pre.inventory, ...pre.discard, ...pre.playArea,
              ...pre.attached, ...(pre.partnerAttached ?? []),
            ]);
            const currentSeat = s.seats[pe.seat];
            const extra = { hand: [] as string[], inventory: [] as string[], discard: [] as string[], playArea: [] as string[] };
            if (currentSeat !== undefined) {
              for (const zone of ['hand', 'inventory', 'discard', 'playArea'] as const) {
                for (const id of currentSeat[zone]) {
                  if (!preZones.has(id)) extra[zone].push(id);
                }
              }
            }
            const restored: PlayerState = {
              ...pre,
              hand: [...pre.hand, ...extra.hand],
              inventory: [...pre.inventory, ...extra.inventory],
              discard: [...pre.discard, ...extra.discard],
              playArea: [...pre.playArea, ...extra.playArea],
              exploresLeft: Math.max(pre.exploresLeft - 1, 0),
            };
            // The deferred Explore already trashed its Explosives / trashAfterUse
            // weapons into `removed`. Restoring them to the seat's zones must
            // also undo that removal, or the card would be both owned and
            // returned to its market pile.
            const restoredIds = new Set<string>([
              ...restored.hand, ...restored.inventory, ...restored.discard,
              ...restored.playArea, ...restored.attached, ...(restored.partnerAttached ?? []),
            ]);
            // The revealed Infected was not defeated, so its own
            // not-defeated effect still places it (MX-001 inserts it 5th
            // from the top). The pre-reveal deck still holds the card, so
            // drop it before placing.
            const deckWithout = s.mansionDeck.filter(id => id !== pe.revealedInstanceId);
            const insertFx = revealedDef?.infectedEffects?.find(e => e.kind === 'onNotDefeatedInsertIntoMansionAt');
            const placed = insertFx !== undefined && insertFx.kind === 'onNotDefeatedInsertIntoMansionAt'
              ? insertAt({ deck: deckWithout }, pe.revealedInstanceId, insertFx.position)
              : { deck: [...deckWithout, pe.revealedInstanceId] };
            return {
              ...s,
              seats: s.seats.map(x => (x.seat === pe.seat ? restored : x)),
              removed: s.removed.filter(id => !restoredIds.has(id)),
              mansionDeck: placed.deck,
              pendingExplore: undefined,
              prompts: newPrompts,
            };
          }
          const defeated = pe.outcome === 'defeated';
          const resumed = applyPendingExploreOutcome(s, pe, defeated);
          const ecl = defeated ? eclipticTrashPromptFor(resumed, pe.seat) : undefined;
          return { ...resumed, prompts: ecl !== undefined ? [...newPrompts, ecl] : newPrompts };
        }
        return s;
      }

      if (kind === 'b4mBreakout') {
        // CS-004 Breakout: accepting moves the revealed Infected to the bottom
        // of the Mansion and cancels the combat; the Skill flips face down
        // (once per game). Declining resolves the Explore as normal.
        const pe = state.pendingExplore;
        if (!pe) return { ...state, ...nextBase, reactiveTrashWindow: undefined, prompts: newPrompts };
        const accept = chosenId === 'Move to bottom';
        if (!accept) {
          const resumed = applyPendingExploreOutcome(
            { ...state, ...nextBase, reactiveTrashWindow: undefined, prompts: newPrompts },
            pe,
            pe.outcome === 'defeated',
          );
          const ecl = pe.outcome === 'defeated' ? eclipticTrashPromptFor(resumed, pe.seat) : undefined;
          return { ...resumed, prompts: ecl !== undefined ? [...newPrompts, ecl] : newPrompts };
        }
        const pre = pe.prePlayer ?? state.seats[pe.seat] ?? pe.newPlayer;
        const restored: PlayerState = {
          ...pre,
          exploresLeft: Math.max(pre.exploresLeft - 1, 0),
          b4mBreakoutUsed: true,
        };
        const deckWithout = state.mansionDeck.filter(id => id !== pe.revealedInstanceId);
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === pe.seat ? restored : x)),
          mansionDeck: [...deckWithout, pe.revealedInstanceId],
          pendingExplore: undefined,
          reactiveTrashWindow: undefined,
          prompts: newPrompts,
        };
      }

      if (kind === 'jillFlashGrenade' && chosenId !== undefined) {
        const window = state.reactiveTrashWindow;
        // The grenade holder may have been Downed after the window opened.
        const current = state.seats[seat] ?? player;
        const used = chosenId !== 'Decline' && seatOwnsCard(current, chosenId);
        const updatedState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(s =>
            s.seat === seat ? (used ? removeOwnedCard(s, chosenId) : s) : s,
          ),
          removed: used ? [...state.removed, chosenId] : state.removed,
          reactiveTrashWindow: undefined,
          flashGrenadeDefeatedInstanceId: used ? window?.revealedInstanceId : undefined,
          prompts: newPrompts,
        };
        // If no more reactive prompts, resolve the pending explore.
        const remainingReactive = newPrompts.some(p => p.payload?.kind === 'jillFlashGrenade');
        if (!remainingReactive && updatedState.pendingExplore) {
          const pe = updatedState.pendingExplore;
          const defeated = !!updatedState.flashGrenadeDefeatedInstanceId;
          // SK-008 Luck LV.2: a declared reaction negates this Damage.
          const neg = defeated ? { state: updatedState, negated: false } : consumeNegateDamage(updatedState, pe.seat);
          let baseState = neg.state;
          // Apply the combat OUTCOME to the seat's CURRENT state. The saved
          // `newPlayer` snapshot is stale — the exploring player may have kept
          // acting while the reactive prompt was open — and restoring it would
          // silently discard those changes (cards orphaned, pools reverted).
          const currentSeat = baseState.seats[pe.seat] ?? pe.newPlayer;
          let newPlayer: PlayerState;
          if (defeated) {
            newPlayer = { ...currentSeat, hp: Math.min(currentSeat.hp + healOnDefeatWithWeaponTag(baseState, pe.seat, characterAbilities(baseState, pe.seat), pe.weaponIds ?? []), currentSeat.maxHp), decorations: currentSeat.decorations + decorationDelta(baseState, currentSeat.attached, [...currentSeat.attached, pe.revealedInstanceId]), attached: [...currentSeat.attached, pe.revealedInstanceId] };
          } else {
            const ric = applyRicardoDamage(baseState, pe.seat, currentSeat.hp, neg.negated ? 0 : pe.damageTaken);
            baseState = ric.state;
            // EX-006/EX-008: attach a Poison counter to the exploring Character.
            const counterFx = cardDef(baseState, pe.revealedInstanceId)?.infectedEffects?.find(e => e.kind === 'onNotDefeatedAttachCounter');
            if (counterFx !== undefined && counterFx.kind === 'onNotDefeatedAttachCounter') {
              baseState = attachCounterToSeat(baseState, pe.seat, counterFx.counterCardId);
            }
            newPlayer = { ...(baseState.seats[pe.seat] ?? currentSeat), hp: ric.hp };
          }
          // The Infected's own fate likewise applies to the CURRENT deck (it
          // may have changed while the prompt was open).
          const bottomed = defeated
            ? { deck: baseState.mansionDeck }
            : sendToBottom({ deck: baseState.mansionDeck }, pe.revealedInstanceId);
          return {
            ...baseState,
            ...nextBase,
            seats: baseState.seats.map(s => (s.seat === pe.seat ? newPlayer : s)),
            removed: defeated ? [...baseState.removed, pe.revealedInstanceId] : baseState.removed,
            mansionDeck: bottomed.deck,
            pendingExplore: undefined,
            flashGrenadeDefeatedInstanceId: undefined,
            prompts: newPrompts,
          };
        }
        return updatedState;
      }

      if (kind === 'chooseWeaponType') {
        const chosen = prompt.options[option];
        if (chosen === 'Decline' || chosen === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s =>
            s.seat === seat ? { ...player, desperateForcesTypes: [...(player.desperateForcesTypes ?? []), chosen] } : s,
          ),
          prompts: newPrompts,
        };
      }

            if (kind === 'trashUpToTwoFromDiscard') {
              // Options are discard instance ids + a 'DONE' sentinel. Each non-DONE
              // choice trashes that card; up to 2 total, then the prompt chain ends.
              const alreadyTrashed = typeof prompt.payload?.trashed === 'number' ? prompt.payload.trashed : 0;
              if (chosenId === 'DONE' || chosenId === undefined || !player.discard.includes(chosenId)) {
                return {
                  ...state,
                  ...nextBase,
                  seats: state.seats.map(s => (s.seat === seat ? { ...player, discard: player.discard.filter(id => id !== chosenId) } : s)),
                  removed: chosenId !== 'DONE' && chosenId !== undefined ? [...state.removed, chosenId] : state.removed,
                  prompts: newPrompts,
                };
              }
              const n = alreadyTrashed + 1;
              let prompts = newPrompts;
              if (n < 2) {
                const remaining = player.discard.filter(id => id !== chosenId);
                if (remaining.length > 0) {
                  prompts = [
                    ...prompts,
                    {
                      id: `${prompt.id}:t${n}`,
                      seat,
                      text: prompt.text,
                      options: [...remaining, 'DONE'],
                      payload: { kind: 'trashUpToTwoFromDiscard', trashed: n },
                    },
                  ];
                }
              }
              return {
                ...state,
                ...nextBase,
                seats: state.seats.map(s =>
                  s.seat === seat ? { ...player, discard: player.discard.filter(id => id !== chosenId) } : s,
                ),
                removed: [...state.removed, chosenId],
                prompts: trashRedirectPrompt(state, seat, chosenId, prompts, nextBase.version),
              };
            }

      if (kind === 'excellaTrashAmmo') {
        // ch-006e Excella Gionne L1: trash the chosen Ammunition, then Gain an
        // Ammunition costing up to `amount` more. "Gain" moves a physical card
        // out of its Resource Area pile (instance-preserving), like IT-000 /
        // EX-003 — creating a fresh instance would orphan the pile copy.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline' || !player.hand.includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const trashedDef = cardDef(state, chosen);
        const cap = (trashedDef?.cost ?? 0) + 30;
        const options: string[] = [];
        for (const pile of Object.values(state.marketPiles)) {
          const topId = pile.cards[0];
          if (topId === undefined) continue;
          const def = cardDef(state, topId);
          if (def?.type !== 'ammunition') continue;
          if ((def.cost ?? 0) > cap) continue;
          options.push(topId);
        }
        let s: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === seat ? { ...player, hand: player.hand.filter(id => id !== chosen) } : x)),
          removed: [...state.removed, chosen],
          prompts: newPrompts,
        };
        if (options.length === 0) return s;
        return {
          ...s,
          prompts: [...s.prompts, {
            id: `excella-ammo-${seat}-v${s.version}`,
            seat,
            text: `Gain an Ammunition costing up to ${cap} Gold.`,
            options: [...options, 'Decline'],
            payload: { kind: 'excellaGainAmmo' },
          }],
        };
      }

      if (kind === 'excellaGainAmmo') {
        // The pick from the previous prompt: move that instance into the discard.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        let removedFromPile = false;
        const marketPiles = { ...state.marketPiles };
        for (const pile of Object.values(marketPiles)) {
          if (pile.cards.includes(chosen)) {
            marketPiles[pile.pileId] = { ...pile, cards: pile.cards.filter(id => id !== chosen) };
            removedFromPile = true;
            break;
          }
        }
        if (!removedFromPile) return { ...state, ...nextBase, prompts: newPrompts };
        const def = cardDef(state, chosen);
        if (def === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const stripped: GameState = { ...state, ...nextBase, marketPiles, prompts: newPrompts };
        return gainCard(stripped, {
          seat,
          cardId: def.id,
          instanceId: chosen,
          destination: 'discard',
          reason: 'ability',
        });
      }

      if (kind === 'ayaBorrowChoose') {
        // ch-006a / ch-006b Aya Brea L2: the seat named which other character it
        // wants to borrow from. The grant itself is already armed on the seat
        // (`borrowedAbilityFrom`); this only confirms the choice — enumerate
        // surfaces that character's manual ability buttons while it is set.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const granted = state.seats[seat]?.borrowedAbilityFrom ?? [];
        const target = state.cardDefs[granted.find(id => state.cardDefs[id]?.name === chosen) ?? ''];
        if (target === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        return { ...state, ...nextBase, prompts: newPrompts };
      }

      if (kind === 'upgradeAmmoBy30Gold' && chosenId !== undefined) {
        const chosenDef = cardDef(state, chosenId);
        const chosenCost = chosenDef?.cost ?? 0;
        const targetCost = chosenCost + 30;
        const ammoDefsMap = new Map();
        for (const c of Object.values(state.cards)) {
          const d = cardDef(state, c.instanceId);
          if (d?.type === 'ammunition') ammoDefsMap.set(d.id, d);
        }
        const uniq = [...ammoDefsMap.values()];
        let target = uniq.filter(d => (d.cost ?? 0) >= targetCost).sort((a,b)=> (a.cost??0)-(b.cost??0))[0];
        if (!target) target = uniq.sort((a,b)=> (b.cost??0)-(a.cost??0))[0];
        let s: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(s =>
            s.seat === seat ? { ...player, hand: player.hand.filter(id => id !== chosenId) } : s,
          ),
          removed: [...state.removed, chosenId],
          prompts: newPrompts,
        };
        return gainCard(s, { seat, cardId: target.id, destination: 'discard', reason: 'ability' });
      }

      if (kind === 'higherPriorities') {
        // AC-028: choose +3 cards or +2 actions.
        if (chosenId === '+3 cards') {
          const d = drawWithReshuffle({ deck: player.inventory, discard: player.discard, count: 3, rngState: state.rngState });
          return {
            ...state,
            ...nextBase,
            rngState: d.rngState,
            seats: state.seats.map(s => (s.seat === seat
              ? { ...player, hand: [...player.hand, ...d.hand], inventory: d.deck, discard: d.discard }
              : s)),
            prompts: newPrompts,
          };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...player, actionsLeft: player.actionsLeft + 2 } : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'powerOfTVirus') {
        // AC-023: optionally trash this card for +20 Gold this turn.
        if (chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...player, turnGold: player.turnGold + 20, playArea: player.playArea.filter(id => id !== prompt.payload?.instanceId) }
            : s)),
          removed: [...state.removed, String(prompt.payload?.instanceId ?? '')],
          prompts: newPrompts,
        };
      }

      if (kind === 'discardAnyForAmmo') {
        // Chris Redfield (Outbreak) L1: discard any number of cards from hand,
        // then gain +amount Ammo for each card discarded.
        const count = Number(prompt.payload?.count ?? '0');
        if (chosenId === undefined || chosenId === 'DONE') {
          const amount = Number(prompt.payload?.amount ?? '0');
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => (s.seat === seat
              ? { ...player, turnAmmo: player.turnAmmo + amount * count }
              : s)),
            prompts: newPrompts,
          };
        }
        const remaining = player.hand.filter(id => id !== chosenId);
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...player, hand: remaining, discard: [...player.discard, chosenId] }
            : s)),
          prompts: [...newPrompts, {
            id: 'p' + (newPrompts.length + 1),
            seat,
            text: 'Discard any number of cards from your hand for Ammo.',
            options: [...remaining, 'DONE'],
            payload: { kind: 'discardAnyForAmmo', count: String(count + 1), amount: String(prompt.payload?.amount ?? '0') },
          }],
        };
      }
      if (kind === 'davidDiscardWeapon') {
        if (chosenId === undefined || !player.hand.includes(chosenId)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const effects = cardDef(state, chosenId)?.weaponEffects ?? [];
        const afterDiscard: PlayerState = {
          ...player,
          hand: player.hand.filter(id => id !== chosenId),
          discard: [...player.discard, chosenId],
        };
        const targets = [...afterDiscard.hand, ...afterDiscard.playArea]
          .filter(id => cardDef(state, id)?.type === 'weapon' && id !== chosenId);
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? afterDiscard : s)),
          prompts: [...newPrompts, {
            id: 'p' + (newPrompts.length + 1),
            seat,
            text: 'Apply that effect text to which weapon?',
            options: [...targets, 'Decline'],
            payload: { kind: 'davidCopyEffects', effects: JSON.stringify(effects) },
          }],
        };
      }

      if (kind === 'davidCopyEffects') {
        if (chosenId === undefined || chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const effects = JSON.parse(String(prompt.payload?.effects ?? '[]')) as WeaponEffect[];
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...player, copiedWeaponEffects: { instanceId: chosenId, effects } }
            : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'kevinPistolToInventoryTop') {
        if (chosenId === undefined || !player.playArea.includes(chosenId)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? {
                ...player,
                playArea: player.playArea.filter(id => id !== chosenId),
                inventory: [chosenId, ...player.inventory],
              }
            : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'rebeccaDiscardForInfection') {
        // Rebecca Chambers (Outbreak) L1: discard any number of cards from
        // hand; her Infection Level drops by 1 per card discarded.
        const count = Number(prompt.payload?.count ?? '0');
        if (chosenId === undefined || chosenId === 'DONE') {
          const lvl = player.infectionCards?.length ?? 0;
          const remove = Math.min(count, lvl);
          const removedInfections = (player.infectionCards ?? []).slice(lvl - remove);
          const remainingInfections = (player.infectionCards ?? []).slice(0, lvl - remove);
          const base: GameState = {
            ...state,
            ...nextBase,
            ...(state.infectionDeck !== undefined
              ? { infectionDeck: [...(state.infectionDeck ?? []), ...removedInfections] }
              : {}),
            seats: state.seats.map(s => (s.seat === seat
              ? { ...s, infectionCards: remainingInfections }
              : s)),
            prompts: newPrompts,
            usedStartOfTurnAbilities: { ...(state.usedStartOfTurnAbilities ?? {}), turnStartDiscardForInfection: true },
          };
          if (remove > 0) return applyInfectionDecreaseDraws(base, seat);
          return base;
        }
        const remaining = player.hand.filter(id => id !== chosenId);
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...player, hand: remaining, discard: [...player.discard, chosenId] }
            : s)),
          prompts: [...newPrompts, {
            id: 'p' + (newPrompts.length + 1),
            seat,
            text: 'Discard any number of cards from your hand to decrease Rebecca\'s Infection Level.',
            options: [...remaining, 'DONE'],
            payload: { kind: 'rebeccaDiscardForInfection', count: String(count + 1) },
          }],
        };
      }
      if (kind === 'turnStartDamageForExplore') {
        // HUNK (Outbreak) L1: take the damage and gain +1 Explore.
        if (chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const dmg = Number(prompt.payload?.amount ?? '10');
        const promptCountBefore = state.prompts.length;
        const ric = applyRicardoDamage(state, seat, player.hp, dmg);
        state = ric.state;
        const ricPrompts = state.prompts.slice(promptCountBefore);
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...player, hp: ric.hp, exploresLeft: player.exploresLeft + 1 }
            : s)),
          prompts: [...newPrompts, ...ricPrompts],
          usedStartOfTurnAbilities: { ...(state.usedStartOfTurnAbilities ?? {}), turnStartDamageForExplore: true },
        };
      }

      if (kind === 'turnStartPlusExploreRequiresTwoExplores') {
        // CH-000 Rachael Foley L1: take +1 Explore, and she then owes two
        // Explores this turn (endTurn is blocked until they are spent, as long
        // as she can still explore legally).
        if (chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, exploresLeft: s.exploresLeft + 1, exploresRequiredThisTurn: 2 }
            : s)),
          prompts: newPrompts,
          usedStartOfTurnAbilities: { ...(state.usedStartOfTurnAbilities ?? {}), turnStartPlusExploreRequiresTwoExplores: true },
        };
      }

      if (kind === 'chris009ExploreDamage') {
        // B4M-CH-009 Chris: take +1 Explore and +amount Damage this turn, and
        // he then owes two Explores this turn (the same debt as Rachael Foley
        // L1, paid down by every explore path).
        if (chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const amount = Number(prompt.payload?.amount ?? '10');
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, exploresLeft: s.exploresLeft + 1, exploresRequiredThisTurn: 2, weaponDamageBonusThisTurn: s.weaponDamageBonusThisTurn + amount }
            : s)),
          prompts: newPrompts,
          usedStartOfTurnAbilities: { ...(state.usedStartOfTurnAbilities ?? {}), turnStartPlusExploreRequiresTwoExploresAndDamage: true },
        };
      }

      if (kind === 'zombieBInfectionIncrease') {
        // CH-032 Zombie B: trash an infection card from hand; the affected
        // character's Infection Level rises by 1 more.
        if (chosenId === undefined || chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const targetSeat = Number(prompt.payload?.targetSeat);
        const deck = state.infectionDeck ?? [];
        const added = deck[0];
        if (!Number.isInteger(targetSeat) || added === undefined || !player.hand.includes(chosenId)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => {
            if (s.seat === seat) {
              return { ...s, hand: s.hand.filter(id => id !== chosenId), discard: [...s.discard, chosenId] };
            }
            if (s.seat === targetSeat) {
              return { ...s, infectionCards: [...(s.infectionCards ?? []), added] };
            }
            return s;
          }),
          infectionDeck: deck.slice(1),
          prompts: newPrompts,
        };
      }

      if (kind === 'zombieCTurnStartInfectionSwap') {
        // CH-033 Zombie C: move one infection card from hand to the bottom of
        // the Infection Deck, then take the top card of the deck into hand.
        if (chosenId === undefined || chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const deck = state.infectionDeck ?? [];
        const top = deck[0];
        if (top === undefined || !player.hand.includes(chosenId)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, hand: [...s.hand.filter(id => id !== chosenId), top] }
            : s)),
          infectionDeck: [...deck.slice(1), chosenId],
          prompts: newPrompts,
        };
      }

      if (kind === 'turnStartRevealActionsForCards') {
        // Ada Wong (Outbreak) L2: reveal any number of action cards from hand,
        // then draw 1 card per action card revealed.
        const count = Number(prompt.payload?.count ?? '0');
        if (chosenId === undefined || chosenId === 'DONE') {
          if (count === 0) {
            return { ...state, ...nextBase, prompts: newPrompts };
          }
          const d = drawWithReshuffle({ deck: player.inventory, discard: player.discard, count, rngState: state.rngState });
          return {
            ...state,
            ...nextBase,
            rngState: d.rngState,
            seats: state.seats.map(s => (s.seat === seat
              ? { ...player, hand: [...player.hand, ...d.hand], inventory: d.deck, discard: d.discard }
              : s)),
            prompts: newPrompts,
            usedStartOfTurnAbilities: { ...(state.usedStartOfTurnAbilities ?? {}), turnStartRevealActionsForCards: true },
          };
        }
        const isAction = cardDef(state, chosenId)?.type === 'action';
        if (isAction && chosenId !== undefined) {
          recordCardReveals([{ instanceId: chosenId, pile: 'hand' }]);
        }
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: 'p' + (newPrompts.length + 1),
            seat,
            text: 'Reveal any number of action cards from your hand.',
            options: [...player.hand.filter(id => cardDef(state, id)?.type === 'action'), 'DONE'],
            payload: { kind: 'turnStartRevealActionsForCards', count: String(count + (isAction ? 1 : 0)) },
          }],
        };
      }

      if (kind === 'revealWeaponTagFromHandForCards') {
        // CC-002 Javier Hidalgo L1: the revealed weapon stays in hand; draw
        // the ability's card amount.
        if (chosenId === undefined || chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const ab = characterAbilities(state, seat).find(a => a.kind === 'revealWeaponTagFromHandForCards');
        const amount = ab !== undefined && ab.kind === 'revealWeaponTagFromHandForCards' ? ab.amount : 2;
        recordCardReveals([{ instanceId: chosenId, pile: 'hand' }]);
        const d = drawWithReshuffle({ deck: player.inventory, discard: player.discard, count: amount, rngState: state.rngState });
        return {
          ...state,
          ...nextBase,
          rngState: d.rngState,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...player, hand: [...player.hand, ...d.hand], inventory: d.deck, discard: d.discard }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'jillStarsPeek') {
        // FCH-007 Jill Valentine (S.T.A.R.S.) L2: reveal the chosen player's
        // top Inventory card; a Weapon on top offers Take/Leave.
        const target = Number(chosenId);
        const targetSeat = state.seats[target];
        if (targetSeat === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const topId = targetSeat.inventory[0];
        if (topId === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        recordCardReveals([{ instanceId: topId, pile: 'inventory', ownerSeat: target }]);
        const topDef = cardDef(state, topId);
        if (topDef?.type !== 'weapon') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          prompts: [
            ...newPrompts,
            {
              id: `jillStarsTake-${seat}-${state.version}`,
              seat,
              text: `Take ${topDef.name} from ${targetSeat.name}'s Inventory?`,
              options: ['Take', 'Leave'],
              payload: { kind: 'jillStarsTake', instanceId: topId, owner: String(target) },
            },
          ],
        };
      }

      if (kind === 'jillStarsTake') {
        // FCH-007 Jill Valentine (S.T.A.R.S.) L2: taking moves the revealed
        // weapon from the owner's Inventory top into Jill's hand.
        const instanceId = String(prompt.payload?.instanceId ?? '');
        const owner = Number(prompt.payload?.owner ?? -1);
        const ownerSeat = state.seats[owner];
        if (chosenId === 'Take' && instanceId !== '' && ownerSeat !== undefined && ownerSeat.inventory[0] === instanceId) {
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => {
              if (s.seat === owner) return { ...s, inventory: s.inventory.slice(1) };
              if (s.seat === seat) return { ...player, hand: [...player.hand, instanceId] };
              return s;
            }),
            prompts: newPrompts,
          };
        }
        return { ...state, ...nextBase, prompts: newPrompts };
      }

      if (kind === 'leonHandToInventoryTop') {
        if (chosenId === undefined || !player.hand.includes(chosenId)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? {
                ...player,
                hand: player.hand.filter(id => id !== chosenId),
                inventory: [chosenId, ...player.inventory],
              }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'leonDiscardForAction') {
        if (chosenId === undefined || !player.hand.includes(chosenId)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const afterDiscard: PlayerState = {
          ...player,
          hand: player.hand.filter(id => id !== chosenId),
          discard: [...player.discard, chosenId],
        };
        const actionsInDiscard = afterDiscard.discard.filter(id => cardDef(state, id)?.type === 'action');
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? afterDiscard : s)),
          prompts: [...newPrompts, {
            id: 'p' + (newPrompts.length + 1),
            seat,
            text: 'Move one action card from your discard pile to your hand.',
            options: [...actionsInDiscard, 'Decline'],
            payload: { kind: 'leonActionFromDiscard' },
          }],
        };
      }

      if (kind === 'leonActionFromDiscard') {
        if (chosenId === undefined || chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? {
                ...player,
                discard: player.discard.filter(id => id !== chosenId),
                hand: [...player.hand, chosenId],
              }
            : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'injectionDiscard') {
        // AC-026 Injection: discard any number, then draw the same amount,
        // then optionally trash this card for -1 Infection Level.
        const count = Number(prompt.payload?.count ?? '0');
        if (chosenId === undefined || chosenId === 'DONE') {
          const d = drawWithReshuffle({ deck: player.inventory, discard: player.discard, count, rngState: state.rngState });
          const drawnPlayer: PlayerState = {
            ...player,
            hand: [...player.hand, ...d.hand],
            inventory: d.deck,
            discard: d.discard,
          };
          return {
            ...state,
            ...nextBase,
            rngState: d.rngState,
            seats: state.seats.map(s => (s.seat === seat ? drawnPlayer : s)),
            prompts: [...newPrompts, {
              id: 'p' + (newPrompts.length + 1),
              seat,
              text: 'You may trash Injection to decrease your Infection Level by 1.',
              options: ['Trash for -1 Infection', 'Decline'],
              payload: { kind: 'injectionTrash', instanceId },
            }],
          };
        }
        const remaining = player.hand.filter(id => id !== chosenId);
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...player, hand: remaining, discard: [...player.discard, chosenId] }
            : s)),
          prompts: [...newPrompts, {
            id: 'p' + (newPrompts.length + 1),
            seat,
            text: 'Discard any number of cards from your hand, then draw the same amount.',
            options: [...remaining, 'DONE'],
            payload: { kind: 'injectionDiscard', instanceId, count: String(count + 1) },
          }],
        };
      }

      if (kind === 'injectionTrash') {
        if (chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const lvl = player.infectionCards?.length ?? 0;
        // Trashing Injection lowers the Infection Level by 1: the top infection
        // card leaves the face-up pile and goes back to the Infection Deck
        // (rulebook: "Level decreases, move 1 of the ... Infection Deck").
        const removedInfection = lvl > 0 ? (player.infectionCards ?? [])[lvl - 1] : undefined;
        const after: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? {
                ...player,
                playArea: player.playArea.filter(id => id !== instanceId),
                infectionCards: lvl > 0 ? (player.infectionCards ?? []).slice(0, -1) : [],
              }
            : s)),
          ...(state.infectionDeck !== undefined && removedInfection !== undefined
            ? { infectionDeck: [...(state.infectionDeck ?? []), removedInfection] }
            : {}),
          removed: [...state.removed, instanceId],
          prompts: newPrompts,
        };
        // Rebecca Chambers (Outbreak) L2: another character's Infection Level
        // decreasing gives her +1 card.
        return lvl > 0 ? applyInfectionDecreaseDraws(after, seat) : after;
      }

      if (kind === 'partingWays') {
        // AC-029: optionally trash a card from hand, then gain a Resource card
        // costing up to 20 more than the trashed card.
        if (chosenId === undefined || chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const trashedCost = cardDef(state, chosenId)?.cost ?? 0;
        const maxCost = trashedCost + 20;
        const affordable = Object.values(state.marketPiles)
          .map(pile => pile.cards[0])
          .filter((id): id is string => id !== undefined)
          .filter(id => (cardDef(state, id)?.cost ?? 0) <= maxCost);
        const afterTrash: PlayerState = {
          ...player,
          hand: player.hand.filter(id => id !== chosenId),
          discard: [...player.discard, chosenId],
        };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? afterTrash : s)),
          prompts: [...newPrompts, {
            id: 'p' + (newPrompts.length + 1),
            seat,
            text: 'Gain a Resource card costing up to ' + maxCost + ' Gold.',
            options: [...affordable, 'Decline'],
            payload: { kind: 'partingWaysGain' },
          }],
        };
      }

      if (kind === 'partingWaysGain') {
        if (chosenId === undefined || chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const s = gainCard(
          { ...state, ...nextBase },
          { seat, cardId: cardDef(state, chosenId)?.id ?? '', destination: 'discard', reason: 'ability' },
        );
        return { ...s, prompts: newPrompts };
      }

      if (kind === 'gatheringDarkness') {
        // AC-031: choose another player; they trash their highest-cost
        // Ammunition and move one Ammo x10 into their hand per 10 ammo it
        // provided. This card is trashed.
        if (chosenId === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const targetSeat = Number(chosenId);
        const target = state.seats[targetSeat] as PlayerState;
        const targetAmmo = target.hand.filter(id => cardDef(state, id)?.type === 'ammunition');
        targetAmmo.sort((a, b) => (cardDef(state, b)?.cost ?? 0) - (cardDef(state, a)?.cost ?? 0));
        const trashedAmmo = targetAmmo[0];
        const provided = trashedAmmo !== undefined ? (cardDef(state, trashedAmmo)?.bonuses?.ammo ?? 0) : 0;
        let s: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === targetSeat
            ? {
                ...target,
                hand: trashedAmmo !== undefined ? target.hand.filter(id => id !== trashedAmmo) : target.hand,
                discard: trashedAmmo !== undefined ? [...target.discard, trashedAmmo] : target.discard,
              }
            : x)),
        };
        const times = Math.floor(provided / 10);
        for (let i = 0; i < times; i++) {
          s = gainCard(s, { seat: targetSeat, cardId: 'am-001', destination: 'hand' });
        }
        return {
          ...s,
          removed: [...s.removed, instanceId],
          seats: s.seats.map(x => (x.seat === seat ? { ...x, playArea: x.playArea.filter(id => id !== instanceId) } : x)),
          prompts: newPrompts,
        };
      }
      if (kind === 'iHaveThis') {
        // AC-024: reveal a weapon costing 50 or more from hand -> +1 card.
        if (chosenId === undefined || chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const d = drawWithReshuffle({ deck: player.inventory, discard: player.discard, count: 1, rngState: state.rngState });
        return {
          ...state,
          ...nextBase,
          rngState: d.rngState,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...player, hand: [...player.hand, ...d.hand], inventory: d.deck, discard: d.discard }
            : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'stealRevealedWeaponsFromOpponentsTopCards') {
              // Master of Unlocking chain: options are revealed weapon instance
              // ids + 'DONE'. Taking one moves it from the owner's inventory to
              // this player's discard; the chain re-prompts with the rest.
              if (chosenId === 'DONE' || chosenId === undefined) {
                return {
                  ...state,
                  ...nextBase,
                  prompts: newPrompts,
                };
              }
              // Find the opponent whose inventory top is the chosen weapon.
              const owner = state.seats.find(s => s.seat !== seat && !s.dead && !s.downed && s.inventory[0] === chosenId);
              if (owner === undefined) {
                // Weapon vanished (defensive) — drop the chain.
                return {
                  ...state,
                  ...nextBase,
                  prompts: newPrompts,
                };
              }
              const remaining = prompt.options.filter(id => id !== chosenId && id !== 'DONE');
              let prompts = newPrompts;
              if (remaining.length > 0) {
                prompts = [
                  ...prompts,
                  {
                    id: `${prompt.id}:t${state.prompts.length}`,
                    seat,
                    text: prompt.text,
                    options: [...remaining, 'DONE'],
                    payload: { kind: 'stealRevealedWeaponsFromOpponentsTopCards' },
                  },
                ];
              }
              const takenBySeat = (s: { seat: number }): boolean => s.seat === seat;
              return {
                ...state,
                ...nextBase,
                seats: state.seats.map(s => {
                  if (s.seat === owner.seat) {
                    return { ...s, inventory: s.inventory.slice(1) };
                  }
                  if (takenBySeat(s)) {
                    return { ...player, discard: [...s.discard, chosenId] };
                  }
                  return s;
                }),
                prompts,
              };
            }

      if (kind === 'zombieGrab') {
        // Zombie Grab: trash a weapon from hand or discard pile, or take
        // 20 damage. Either way the card is shuffled back into the Mansion.
        const chosen = prompt.options[option];
        const amount = Number(prompt.payload?.amount ?? '20');
        const grabInstanceId = String(prompt.payload?.instanceId ?? '');
        if (chosen === undefined || grabInstanceId === '') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        let next: GameState;
        if (chosen === 'Take 20 damage') {
          const target = state.seats[seat];
          const rawHp = applyHpLoss(characterAbilities(state, seat), target?.hp ?? 0, amount, (target?.downed ?? false) || (target?.dead ?? false));
          const yoko = applyYokoSubstitution(state, seat, rawHp);
          next = { ...yoko.state, seats: yoko.state.seats.map(s => (s.seat === seat ? { ...s, hp: yoko.hp } : s)) };
        } else {
          next = {
            ...state,
            seats: state.seats.map(s => (s.seat === seat
              ? { ...s, hand: s.hand.filter(id => id !== chosen), discard: s.discard.filter(id => id !== chosen) }
              : s)),
            removed: [...state.removed, chosen],
          };
        }
        const rngBox = { current: next.rngState };
        const rngShuffle = (items: readonly string[]): string[] => {
          const r = shuffle(makeRng(rngBox.current), items);
          rngBox.current = r.rng.s;
          return r.value;
        };
        const shuffled = shuffleBack({ deck: next.mansionDeck }, grabInstanceId, rngShuffle);
        return {
          ...next,
          ...nextBase,
          rngState: rngBox.current,
          mansionDeck: shuffled.deck,
          prompts: newPrompts,
        };
      }

      if (kind === 'eclipticTrash') {
        // Ecliptic Express: trash a card from discard pile, or decline.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, discard: s.discard.filter(id => id !== chosen) }
            : s)),
          removed: [...state.removed, chosen],
          prompts: newPrompts,
        };
      }

      if (kind === 'b4mDiscardTrash') {
        // LO-021 City Streets: a Defeated J'avo lets the Exploring Player trash
        // 1 card in their discard pile (optional).
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const player = state.seats[seat] as PlayerState;
        if (!player.discard.includes(chosen)) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, discard: s.discard.filter(id => id !== chosen) }
            : s)),
          removed: [...state.removed, chosen],
          prompts: newPrompts,
        };
      }

      if (kind === 'passageShedTrash') {
        // Passage to the Shed (loc-025): spend XP to trash a hand/discard card.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const cost = Number(prompt.payload?.xp ?? 1);
        const p = state.seats[seat];
        if (p === undefined || (p.xp ?? 0) < cost) return { ...state, ...nextBase, prompts: newPrompts };
        if (!p.hand.includes(chosen) && !p.discard.includes(chosen)) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, xp: (s.xp ?? 0) - cost, hand: s.hand.filter(id => id !== chosen), discard: s.discard.filter(id => id !== chosen) }
            : s)),
          removed: [...state.removed, chosen],
          prompts: newPrompts,
        };
      }

      if (kind === 'corridorChoice') {
        // Corridor (loc-046): gain 3 Ammo x30, or draw 2 catalogue skills keep 1.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        if (chosen === 'Gain 3 Ammo x30') {
          return gainCard({ ...state, ...nextBase, prompts: newPrompts }, { seat, cardId: 'am-003', count: 3, destination: 'discard' });
        }
        // Draw 2 skills (keep 1): register two random catalogue skills, ask which.
        const skillDefs = MERCENARIES_CARDS.filter(c => c.type === 'skill');
        if (skillDefs.length < 2) return { ...state, ...nextBase, prompts: newPrompts };
        const r1 = nextInt(makeRng(state.rngState), skillDefs.length);
        const d1 = skillDefs[r1.value]!;
        const r2 = nextInt(makeRng(r1.rng.s), skillDefs.length - 1);
        const d2 = skillDefs.filter(d => d.id !== d1.id)[r2.value]!;
        const id1 = `${d1.id}#corridor-${state.version}-${seat}-a`;
        const id2 = `${d2.id}#corridor-${state.version}-${seat}-b`;
        return {
          ...state, ...nextBase, rngState: r2.rng.s,
          cardDefs: { ...state.cardDefs, [d1.id]: d1, [d2.id]: d2 },
          cards: { ...state.cards,
            [id1]: { instanceId: id1, cardId: d1.id, location: { zone: 'supply', index: 0 } },
            [id2]: { instanceId: id2, cardId: d2.id, location: { zone: 'supply', index: 0 } } },
          prompts: [...newPrompts, {
            id: `corridor-keep-${seat}-v${state.version}`,
            seat,
            text: 'Corridor: keep which skill? (the other shuffles back)',
            options: [id1, id2],
            payload: { kind: 'corridorKeepSkill' },
          }],
        };
      }

      if (kind === 'corridorKeepSkill') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const other = prompt.options.find(o => o !== chosen);
        const cards = { ...state.cards };
        if (cards[chosen] !== undefined) cards[chosen] = { ...cards[chosen], location: { zone: 'skillArea', index: 0 } };
        let removed = state.removed;
        if (other !== undefined && cards[other] !== undefined) {
          cards[other] = { ...cards[other], location: { zone: 'removed', index: 0 } };
          removed = [...removed, other];
        }
        return {
          ...state, ...nextBase, cards, removed,
          seats: state.seats.map(x => (x.seat === seat ? { ...x, skills: [...(x.skills ?? []), chosen] } : x)),
          prompts: newPrompts,
        };
      }

      if (kind === 'costumeTrashSelf') {
        // Costume Room (loc-047): trash a discard card; if you do, every other
        // player may too.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const p = state.seats[seat];
        if (p === undefined || !p.discard.includes(chosen)) return { ...state, ...nextBase, prompts: newPrompts };
        let out: GameState = {
          ...state, ...nextBase,
          cards: { ...state.cards, [chosen]: { ...state.cards[chosen]!, location: { zone: 'removed', index: 0 } } },
          removed: [...state.removed, chosen],
          seats: state.seats.map(x => (x.seat === seat ? { ...x, discard: x.discard.filter(id => id !== chosen) } : x)),
          prompts: newPrompts,
        };
        for (const other of out.seats.filter(x => x.seat !== seat && !x.dead && !x.downed && x.discard.length > 0)) {
          out = { ...out, prompts: [...out.prompts, {
            id: `costume-other-${other.seat}-${state.version}`,
            seat: other.seat,
            text: 'Costume Room: trash a card in your discard?',
            options: [...other.discard, 'Decline'],
            payload: { kind: 'costumeTrashOther' },
          }] };
        }
        return out;
      }

      if (kind === 'costumeTrashOther') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const p = state.seats[seat];
        if (p === undefined || !p.discard.includes(chosen)) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state, ...nextBase,
          cards: { ...state.cards, [chosen]: { ...state.cards[chosen]!, location: { zone: 'removed', index: 0 } } },
          removed: [...state.removed, chosen],
          seats: state.seats.map(x => (x.seat === seat ? { ...x, discard: x.discard.filter(id => id !== chosen) } : x)),
          prompts: newPrompts,
        };
      }

      if (kind === 'courtyardEvent') {
        // Courtyard (loc-048): apply the event (gain it, triggering its effects)
        // or skip it (leave play).
        const chosen = prompt.options[option];
        const id = String(prompt.payload?.instanceId ?? '');
        const inst = state.cards[id];
        if (inst === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        if (chosen === 'Apply') {
          const def = state.cardDefs[inst.cardId];
          return gainCard({ ...state, ...nextBase, prompts: newPrompts }, { seat, instanceId: id, cardId: def?.id ?? inst.cardId, destination: 'discard' });
        }
        return {
          ...state, ...nextBase,
          cards: { ...state.cards, [id]: { ...inst, location: { zone: 'removed', index: 0 } } },
          removed: [...state.removed, id],
          prompts: newPrompts,
        };
      }

      if (kind === 'elevatorDiscardChoose') {
        // Elevator Room (loc-050): discard an action card -> 1 card XP + 20 gold
        // + 20 ammo, once per turn.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const p = state.seats[seat];
        const elId = String(prompt.payload?.locId ?? '');
        if (p === undefined || !p.hand.includes(chosen) || cardXp(state, elId) < 1) return { ...state, ...nextBase, prompts: newPrompts };
        const out = removeCardXp({ ...state, ...nextBase, prompts: newPrompts }, elId, 1);
        return {
          ...out,
          seats: out.seats.map(x => (x.seat === seat
            ? { ...x, hand: x.hand.filter(id => id !== chosen), discard: [...x.discard, chosen], xp: (x.xp ?? 0) + 1, turnGold: (x.turnGold ?? 0) + 20, turnAmmo: (x.turnAmmo ?? 0) + 20, locationUsesThisTurn: [...(x.locationUsesThisTurn ?? []), elId] }
            : x)),
        };
      }

      if (kind === 'gardenOffer') {
        // Garden (loc-041): spend 1 XP, then choose to give an Infection to a
        // player or remove one from yourself.
        const chosen = prompt.options[option];
        const p = state.seats[seat];
        if (chosen !== 'Spend 1 XP' || p === undefined || (p.xp ?? 0) < 1) return { ...state, ...nextBase, prompts: newPrompts };
        const paid: GameState = { ...state, ...nextBase, seats: state.seats.map(x => (x.seat === seat ? { ...x, xp: (x.xp ?? 0) - 1 } : x)), prompts: newPrompts };
        const others = paid.seats.filter(x => x.seat !== seat && !x.dead).map(x => String(x.seat));
        return { ...paid, prompts: [...paid.prompts, {
          id: `garden-target-${seat}-v${state.version}`,
          seat,
          text: 'Garden: give an Infection to which player, or remove one from yourself?',
          options: [...others, 'Remove from self'],
          payload: { kind: 'gardenTarget' },
        }] };
      }

      if (kind === 'gardenTarget') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        if (chosen === 'Remove from self') {
          return { ...state, ...nextBase, seats: state.seats.map(x => (x.seat === seat ? { ...x, infectionCards: (x.infectionCards ?? []).slice(0, -1) } : x)), prompts: newPrompts };
        }
        const target = Number(chosen);
        if (Number.isNaN(target) || state.seats[target] === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        return { ...gainInfections({ ...state, ...nextBase, prompts: newPrompts }, target, 1) };
      }

      if (kind === 'helipadOffer') {
        // Helipad Lookout (loc-043): discard 1 card XP for +30 Gold or a random
        // catalogue Skill plus an Infection.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const hpId = locationInstanceId(state, 'loc-043');
        if (hpId === undefined || cardXp(state, hpId) < 1) return { ...state, ...nextBase, prompts: newPrompts };
        let out = removeCardXp({ ...state, ...nextBase, prompts: newPrompts }, hpId, 1);
        if (chosen === '+30 Gold') {
          return { ...out, seats: out.seats.map(x => (x.seat === seat ? { ...x, turnGold: (x.turnGold ?? 0) + 30 } : x)) };
        }
        // Skill + Infection
        const skillDefs = MERCENARIES_CARDS.filter(c => c.type === 'skill');
        if (skillDefs.length > 0) {
          const roll = nextInt(makeRng(out.rngState), skillDefs.length);
          const def = skillDefs[roll.value]!;
          const id = `${def.id}#helipad-${out.version}-${seat}`;
          out = {
            ...out, rngState: roll.rng.s,
            cardDefs: { ...out.cardDefs, [def.id]: def },
            cards: { ...out.cards, [id]: { instanceId: id, cardId: def.id, location: { zone: 'skillArea', index: 0 } } },
            seats: out.seats.map(x => (x.seat === seat ? { ...x, skills: [...(x.skills ?? []), id] } : x)),
          };
        }
        return gainInfections(out, seat, 1);
      }

      if (kind === 'hiddenLibraryDraw') {
        // Hidden Library (loc-044): discard your hand and draw `draw` cards.
        const chosen = prompt.options[option];
        if (chosen !== 'Discard & Draw') return { ...state, ...nextBase, prompts: newPrompts };
        const p = state.seats[seat];
        if (p === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const count = Number(prompt.payload?.draw ?? 5);
        const d = drawWithReshuffle({ deck: p.inventory, discard: [...p.discard, ...p.hand], count, rngState: state.rngState });
        return {
          ...state, ...nextBase, rngState: d.rngState,
          seats: state.seats.map(x => (x.seat === seat ? { ...x, hand: d.hand, inventory: d.deck, discard: d.discard } : x)),
          prompts: newPrompts,
        };
      }

      if (kind === 'teaRoomChoice') {
        // Tea Room (loc-035): once per turn remove 1 cube to draw 2, or 2 cubes
        // for a RANDOM Mercenaries catalogue skill (RULING Manny, like Parlor).
        const chosen = prompt.options[option];
        const p = state.seats[seat];
        if (p === undefined || chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const loc = (state.locations ?? []).find(l => state.cardDefs[state.cards[l.instanceId]?.cardId ?? '']?.id === 'loc-035');
        if (loc === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const cubes = loc.cubes[seat] ?? 0;
        const removeCubes = (n: number) => (state.locations ?? []).map(l => (l.instanceId === loc.instanceId ? { ...l, cubes: { ...l.cubes, [seat]: (l.cubes[seat] ?? 0) - n } } : l));
        if (chosen === 'Draw 2 (remove 1)') {
          if (cubes < 1) return { ...state, ...nextBase, prompts: newPrompts };
          const dr = drawWithReshuffle({ deck: p.inventory, discard: p.discard, count: 2, rngState: state.rngState });
          return {
            ...state, ...nextBase, rngState: dr.rngState, locations: removeCubes(1),
            seats: state.seats.map(x => (x.seat === seat ? { ...x, hand: [...x.hand, ...dr.hand], inventory: dr.deck, discard: dr.discard } : x)),
            prompts: newPrompts,
          };
        }
        if (chosen === 'Gain skill (remove 2)') {
          if (cubes < 2) return { ...state, ...nextBase, prompts: newPrompts };
          const skillDefs = MERCENARIES_CARDS.filter(c => c.type === 'skill');
          if (skillDefs.length === 0) return { ...state, ...nextBase, prompts: newPrompts };
          const roll = nextInt(makeRng(state.rngState), skillDefs.length);
          const def = skillDefs[roll.value]!;
          const id = `${def.id}#tea-${state.version}-${seat}`;
          return {
            ...state, ...nextBase, rngState: roll.rng.s, locations: removeCubes(2),
            cardDefs: { ...state.cardDefs, [def.id]: def },
            cards: { ...state.cards, [id]: { instanceId: id, cardId: def.id, location: { zone: 'skillArea', index: 0 } } },
            seats: state.seats.map(x => (x.seat === seat ? { ...x, skills: [...(x.skills ?? []), id] } : x)),
            prompts: newPrompts,
          };
        }
        return { ...state, ...nextBase, prompts: newPrompts };
      }

      if (kind === 'parlorSkillOffer') {
        // Parlor (loc-024): pay gold to gain a RANDOM skill from the full
        // Mercenaries catalogue (RULING Manny 2026-11-19). The skill instance
        // lives in the skillArea and joins seat.skills like a drafted one.
        const chosen = prompt.options[option];
        if (chosen !== 'Pay') return { ...state, ...nextBase, prompts: newPrompts };
        const cost = Number(prompt.payload?.gold ?? 40);
        const p = state.seats[seat];
        if (p === undefined || p.turnGold < cost) return { ...state, ...nextBase, prompts: newPrompts };
        const skillDefs = MERCENARIES_CARDS.filter(c => c.type === 'skill');
        if (skillDefs.length === 0) return { ...state, ...nextBase, prompts: newPrompts };
        const roll = nextInt(makeRng(state.rngState), skillDefs.length);
        const def = skillDefs[roll.value]!;
        const id = `${def.id}#parlor-${state.version}-${seat}`;
        return {
          ...state,
          ...nextBase,
          rngState: roll.rng.s,
          cardDefs: { ...state.cardDefs, [def.id]: def },
          cards: { ...state.cards, [id]: { instanceId: id, cardId: def.id, location: { zone: 'skillArea', index: 0 } } },
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, turnGold: s.turnGold - cost, skills: [...(s.skills ?? []), id] }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'pillarShuffleTop') {
        // Pillar Corridor (loc-026): move the chosen shuffled card to the top
        // of its deck. Drop the existing occurrence first (insertAt splices a
        // copy — a duplicate placement is a soak conservation failure).
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        if (prompt.payload?.deck === 'mansion') {
          if (!state.mansionDeck.includes(chosen)) return { ...state, ...nextBase, prompts: newPrompts };
          return { ...state, ...nextBase, mansionDeck: [chosen, ...state.mansionDeck.filter(id => id !== chosen)], prompts: newPrompts };
        }
        const p = state.seats[seat];
        if (p === undefined || !p.inventory.includes(chosen)) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, inventory: [chosen, ...s.inventory.filter(id => id !== chosen)] } : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'muralStowChoose') {
        // Mural Corridor (loc-028): pick `needed` hand cards in order; they go
        // on top of the Inventory in pick order once the last one is chosen.
        const chosen = prompt.options[option];
        const needed = Number(prompt.payload?.needed ?? 0);
        const picked = String(prompt.payload?.picked ?? '').split(',').filter(x => x.length > 0);
        const p = state.seats[seat];
        if (chosen === undefined || p === undefined || !p.hand.includes(chosen) || picked.includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const nowPicked = [...picked, chosen];
        const remaining = p.hand.filter(id => !nowPicked.includes(id));
        if (nowPicked.length < needed && remaining.length > 0) {
          return {
            ...state,
            ...nextBase,
            prompts: [...newPrompts, {
              id: `mural-stow-${seat}-v${state.version}`,
              seat,
              text: `Mural Corridor: pick ${needed - nowPicked.length} more card(s) to put on top of your Inventory.`,
              options: remaining,
              payload: { kind: 'muralStowChoose', needed: String(needed), picked: nowPicked.join(',') },
            }],
          };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, hand: remaining, inventory: [...nowPicked, ...s.inventory] } : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'researchersBuyOrExplore') {
        // Researcher's Private Room (loc-031): +1 Buy or +1 Explore.
        const chosen = prompt.options[option];
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, buysLeft: s.buysLeft + (chosen === '+1 Buy' ? 1 : 0), exploresLeft: s.exploresLeft + (chosen === '+1 Explore' ? 1 : 0) }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'diningDiscardForXp') {
        // Small Dining Room (loc-033): discard a card for XP.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const gain = Number(prompt.payload?.xp ?? 1);
        const p = state.seats[seat];
        if (p === undefined || !p.hand.includes(chosen)) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, hand: s.hand.filter(id => id !== chosen), discard: [...s.discard, chosen], xp: (s.xp ?? 0) + gain }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'shedAmmoChoose') {
        // Shed (loc-032): stage Ammo x10 picks; on Done discard them and draw
        // that many, then offer a one-time 1-XP repeat.
        const chosen = prompt.options[option];
        const picked = String(prompt.payload?.picked ?? '').split(',').filter(x => x.length > 0);
        const repeated = String(prompt.payload?.repeated ?? '0') === '1';
        const p = state.seats[seat];
        if (p === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        if (chosen !== 'Done' && chosen !== undefined && p.hand.includes(chosen) && !picked.includes(chosen) && state.cards[chosen]?.cardId === 'am-001') {
          const nowPicked = [...picked, chosen];
          const remaining = p.hand.filter(id => state.cards[id]?.cardId === 'am-001' && !nowPicked.includes(id));
          return {
            ...state,
            ...nextBase,
            prompts: [...newPrompts, {
              id: `shed-${seat}-v${state.version}`,
              seat,
              text: 'Shed: pick more Ammo x10 to discard, or Done.',
              options: [...remaining, 'Done'],
              payload: { kind: 'shedAmmoChoose', picked: nowPicked.join(','), repeated: repeated ? '1' : '0' },
            }],
          };
        }
        // Done (or no valid pick): discard the staged ammo, draw that many.
        if (picked.length === 0) return { ...state, ...nextBase, prompts: newPrompts };
        const discarded = p.hand.filter(id => !picked.includes(id));
        const d = drawWithReshuffle({ deck: p.inventory, discard: [...p.discard, ...picked], count: picked.length, rngState: state.rngState });
        let out: GameState = {
          ...state,
          ...nextBase,
          rngState: d.rngState,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, hand: [...discarded, ...d.hand], inventory: d.deck, discard: d.discard } : s)),
          prompts: newPrompts,
        };
        // One-time repeat offer (spend 1 XP), only on the first pass.
        if (!repeated && (out.seats[seat]?.xp ?? 0) >= 1) {
          out = { ...out, prompts: [...out.prompts, {
            id: `shed-repeat-${seat}-v${state.version}`,
            seat,
            text: 'Shed: spend 1 XP to repeat the ammo discard once?',
            options: ['Repeat (1 XP)', 'Decline'],
            payload: { kind: 'shedRepeatOffer' },
          }] };
        }
        return out;
      }

      if (kind === 'shedRepeatOffer') {
        const chosen = prompt.options[option];
        const p = state.seats[seat];
        if (chosen !== 'Repeat (1 XP)' || p === undefined || (p.xp ?? 0) < 1) return { ...state, ...nextBase, prompts: newPrompts };
        const ammoInHand = p.hand.filter(id => state.cards[id]?.cardId === 'am-001');
        const paid: GameState = { ...state, ...nextBase, seats: state.seats.map(s => (s.seat === seat ? { ...s, xp: (s.xp ?? 0) - 1 } : s)), prompts: newPrompts };
        if (ammoInHand.length === 0) return paid;
        return { ...paid, prompts: [...paid.prompts, {
          id: `shed-${seat}-v${state.version}`,
          seat,
          text: 'Shed (repeat): discard Ammo x10 cards to draw that many.',
          options: [...ammoInHand, 'Done'],
          payload: { kind: 'shedAmmoChoose', picked: '', repeated: '1' },
        }] };
      }

      if (kind === 'stairwayOffer') {
        // Stairway (loc-034): spend 1 XP to reveal the top Location, then
        // optionally free-invest in a revealed room not yet cubed.
        const chosen = prompt.options[option];
        const p = state.seats[seat];
        if (chosen !== 'Spend 1 XP' || p === undefined || (p.xp ?? 0) < 1) return { ...state, ...nextBase, prompts: newPrompts };
        let out: GameState = { ...state, ...nextBase, seats: state.seats.map(s => (s.seat === seat ? { ...s, xp: (s.xp ?? 0) - 1 } : s)), prompts: newPrompts };
        const top = (out.locationDeck ?? [])[0];
        if (top !== undefined) out = revealLocation(out, top, seat);
        const investable = (out.locations ?? []).filter(l => (l.cubes[seat] ?? 0) === 0).map(l => l.instanceId);
        if (investable.length > 0) {
          out = { ...out, prompts: [...out.prompts, {
            id: `stairway-invest-${seat}-v${state.version}`,
            seat,
            text: 'Stairway: invest in a room you are not in (free, no Buy)?',
            options: [...investable, 'Decline'],
            payload: { kind: 'stairwayInvestChoice' },
          }] };
        }
        return out;
      }

      if (kind === 'stairwayInvestChoice') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const loc = (state.locations ?? []).find(l => l.instanceId === chosen);
        if (loc === undefined || (loc.cubes[seat] ?? 0) > 0) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          locations: (state.locations ?? []).map(l => (l.instanceId === chosen ? { ...l, cubes: { ...l.cubes, [seat]: (l.cubes[seat] ?? 0) + 1 } } : l)),
          prompts: newPrompts,
        };
      }

      if (kind === 'storeroomChoosePile') {
        // Storeroom (loc-030): pick a weapon pile to rearrange.
        const chosen = prompt.options[option];
        const pile = chosen === undefined ? undefined : state.marketPiles[chosen];
        if (pile === undefined || pile.cards.length < 2) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `storeroom-top-${seat}-v${state.version}`,
            seat,
            text: 'Storeroom: pick the card to put on top of this weapon pile.',
            options: [...pile.cards],
            payload: { kind: 'storeroomChooseTop', pileId: String(chosen) },
          }],
        };
      }

      if (kind === 'storeroomChooseTop') {
        const chosen = prompt.options[option];
        const pileId = String(prompt.payload?.pileId ?? '');
        const pile = state.marketPiles[pileId];
        if (chosen === undefined || pile === undefined || !pile.cards.includes(chosen)) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          marketPiles: { ...state.marketPiles, [pileId]: { ...pile, cards: [chosen, ...pile.cards.filter(id => id !== chosen)] } },
          prompts: newPrompts,
        };
      }

      if (kind === 'survivalHorrorRoll') {
        // Survival Horror: apply the die roll effect.
        const roll = Number(prompt.payload?.roll ?? '1');
        const shSeat = Number(prompt.payload?.seat ?? String(seat));
        const shPlayer = state.seats[shSeat];
        if (shPlayer === undefined) return { ...state, ...nextBase, prompts: newPrompts };

        let newState: GameState = state;
        let newPlayer = { ...shPlayer };

        switch (roll) {
          case 1: // Weapons deal -5 damage this turn
            newPlayer.weaponDamageBonusThisTurn = (newPlayer.weaponDamageBonusThisTurn ?? 0) - 5;
            break;
          case 2: // Take 10 damage
            newPlayer.hp = Math.max(0, newPlayer.hp - 10);
            break;
          case 3: // Trash the top card of inventory
            if (newPlayer.inventory.length > 0) {
              const [topCard, ...rest] = newPlayer.inventory;
              newPlayer.inventory = rest;
              if (topCard !== undefined) {
                newState = { ...newState, removed: [...newState.removed, topCard] };
              }
            }
            break;
          case 4: // +2 cards
            if (newPlayer.inventory.length >= 2) {
              const drawn = newPlayer.inventory.slice(0, 2);
              newPlayer.inventory = newPlayer.inventory.slice(2);
              newPlayer.hand = [...newPlayer.hand, ...drawn];
            } else {
              const drawn = [...newPlayer.inventory];
              newPlayer.inventory = [];
              newPlayer.hand = [...newPlayer.hand, ...drawn];
            }
            break;
          case 5: // Heal +10 health
            newPlayer.hp = Math.min(newPlayer.maxHp, newPlayer.hp + 10);
            break;
          case 6: // Weapons deal +5 damage this turn
            newPlayer.weaponDamageBonusThisTurn = (newPlayer.weaponDamageBonusThisTurn ?? 0) + 5;
            break;
        }

        return {
          ...newState,
          ...nextBase,
          seats: newState.seats.map(s => (s.seat === shSeat ? newPlayer : s)),
          prompts: newPrompts,
          survivalHorrorRolledThisTurn: true,
        };
      }

      if (kind === 'weaponCaseChooseWeapon') {
        // EX-003 Weapon Case: the chosen weapon moves from its Resource Area
        // pile into the taker's discard. The token itself was already removed
        // from the game when the choice was offered.
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const def = cardDef(state, chosen);
        if (def === undefined || def.type !== 'weapon') return { ...state, ...nextBase, prompts: newPrompts };
        let removedFromPile = false;
        const marketPiles = { ...state.marketPiles };
        for (const pile of Object.values(marketPiles)) {
          if (pile.cards.includes(chosen)) {
            marketPiles[pile.pileId] = { ...pile, cards: pile.cards.filter(id => id !== chosen) };
            removedFromPile = true;
            break;
          }
        }
        if (!removedFromPile) return { ...state, ...nextBase, prompts: newPrompts };
        const stripped: GameState = { ...state, ...nextBase, marketPiles, prompts: newPrompts };
        return gainCard(stripped, {
          seat,
          cardId: def.id,
          instanceId: chosen,
          destination: 'discard',
          reason: 'token',
        });
      }

      if (kind === 'antiqueCoinChooseWeapon') {
        // Antique Coin (IT-000): the chosen weapon moves from its Resource
        // Area pile into the player's discard. The coin itself was already
        // trashed when the choice was offered.
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const weaponDef = cardDef(state, chosen);
        if (weaponDef === undefined || weaponDef.type !== 'weapon') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        let removedFromPile = false;
        const marketPiles = { ...state.marketPiles };
        for (const pile of Object.values(marketPiles)) {
          if (pile.cards.includes(chosen)) {
            marketPiles[pile.pileId] = { ...pile, cards: pile.cards.filter(id => id !== chosen) };
            removedFromPile = true;
            break;
          }
        }
        if (!removedFromPile) return { ...state, ...nextBase, prompts: newPrompts };
        const stripped: GameState = { ...state, ...nextBase, marketPiles, prompts: newPrompts };
        return gainCard(stripped, {
          seat,
          cardId: weaponDef.id,
          instanceId: chosen,
          destination: 'discard',
          reason: 'other',
        });
      }

      if (kind === 'enhancedAmmoChooseWeapon') {
        // CIT-003 Enhanced Ammo: the chosen Weapon (in the player's hand,
        // Play Area, or attached to a Partner) deals double Damage this turn
        // — the printed Damage is added again to that weapon's per-turn
        // bonus, mirroring Jim Chapman L1's "this weapon deals double Damage
        // this turn" coin flip. The bonus clears at the seat's next turn.
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const chosenDef = cardDef(state, chosen);
        const cur = state.seats[seat];
        if (chosenDef?.type !== 'weapon' || cur === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const owned = cur.hand.includes(chosen)
          || cur.playArea.includes(chosen)
          || (cur.partnerAttached ?? []).includes(chosen);
        if (!owned) return { ...state, ...nextBase, prompts: newPrompts };
        const base = chosenDef.damage ?? 0;
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, weaponDamageBonusById: { ...(s.weaponDamageBonusById ?? {}), [chosen]: (s.weaponDamageBonusById?.[chosen] ?? 0) + base } }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'sherryForceExplore') {
        // FCH-008 Sherry Birkin: the chosen player immediately Explores
        // with Sherry's support (see engine/allyExplore.ts).
        const targetSeat = Number(prompt.options[option]);
        if (Number.isNaN(targetSeat)) return { ...state, ...nextBase, prompts: newPrompts };
        const resolved = resolveAllyExplore(state, seat, targetSeat);
        // CH-000 Rachael Foley L1: a forced ally Explore is still an Explore,
        // so it pays down the target's Explore debt too.
        const afterDebt = payExploreDebt(resolved, targetSeat, 1);
        const noticed = recordTargeted(afterDebt, targetSeat, seat, 'forcedExplore');
        // Record the forced explore in the log. It is not a player-submitted
        // explore action, so without this entry the client's reveal overlay
        // never fires for it and the turn history omits what the target did.
        // `forcedBy` lets the overlay show for Sherry too (she is the one who
        // forced it, and in pass-and-play she is the device holder).
        const forcedExplore: Action = {
          type: 'explore',
          seat: targetSeat,
          weapons: allyExploreUsedWeaponIds(state, seat, targetSeat),
          exploreCount: 1,
          forcedBy: seat,
        };
        return {
          ...noticed,
          ...nextBase,
          log: [...nextBase.log, { seq: nextBase.log.length + 1, action: forcedExplore }],
          prompts: [...newPrompts, ...afterDebt.prompts.filter(p => p.id !== prompt.id)],
        };
      }

      if (kind === 'forceExploreOtherPlayer') {
        // Wesker L2: the chosen player must Explore on their next turn
        // (startTurn grants +1 Explore; validate blocks their endTurn until
        // they do; exploring clears the obligation).
        const targetSeat = Number(prompt.options[option]);
        if (Number.isNaN(targetSeat)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const wNoticed = recordTargeted(state, targetSeat, seat, 'mustExploreNextTurn');
        return {
          ...wNoticed,
          ...nextBase,
          seats: wNoticed.seats.map(s => (s.seat === targetSeat ? { ...s, mustExplore: true } : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'virulentFrenzyOrder') {
        // IN-002 Virulent Frenzy: the player orders the looked-at Infection
        // cards on top of their Inventory (selection order = top to bottom).
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === '') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const remaining = String(prompt.payload?.remaining ?? '').split(',').filter(Boolean).filter(id => id !== chosen);
        const placed = String(prompt.payload?.placed ?? '').split(',').filter(Boolean);
        const newPlaced = [...placed, chosen];
        const inv = [...newPlaced, ...player.inventory.filter(id => !newPlaced.includes(id))];
        const base: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, inventory: inv } : s)),
        };
        if (remaining.length === 0) return { ...base, prompts: newPrompts };
        return {
          ...base,
          prompts: [...newPrompts, {
            id: `${prompt.id}:${remaining.length}`,
            seat,
            text: prompt.text,
            options: [...remaining],
            payload: { kind: 'virulentFrenzyOrder', remaining: remaining.join(','), placed: newPlaced.join(',') },
          }],
        };
      }

      if (kind === 'stunRodChooseInfected') {
        // WE-028 Stun Rod: move one of the battled Infected to the top of the
        // Mansion.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        if (state.cards[chosen] === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => ({ ...s, attached: s.attached.filter(id => id !== chosen) })),
          mansionDeck: [chosen, ...state.mansionDeck.filter(id => id !== chosen)],
          removed: state.removed.filter(id => id !== chosen),
          prompts: newPrompts,
        };
      }

      if (kind === 'cephaloChoosePlayer') {
        // MA-030 Cephalo (Las Plagas): the chosen player must Explore on their
        // next turn (same obligation mechanism as Wesker L2).
        const targetSeat = Number(prompt.options[option]);
        if (Number.isNaN(targetSeat)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const cNoticed = recordTargeted(state, targetSeat, seat, 'mustExploreNextTurn');
        return {
          ...cNoticed,
          ...nextBase,
          seats: cNoticed.seats.map(s => (s.seat === targetSeat ? { ...s, mustExplore: true } : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'jamesMarcusChoosePlayer') {
        // CI-010 James Marcus: the chosen player must spend their WHOLE Explore
        // pool on their next turn. The obligation is a flag consumed at that
        // turn's start, where it becomes exploresRequiredThisTurn = exploresLeft
        // (endTurn is blocked while the debt is unpaid).
        const targetSeat = Number(prompt.options[option]);
        if (Number.isNaN(targetSeat)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const jNoticed = recordTargeted(state, targetSeat, seat, 'mustUseAllExploresNextTurn');
        return {
          ...jNoticed,
          ...nextBase,
          seats: jNoticed.seats.map(s => (s.seat === targetSeat ? { ...s, mustUseAllExploresNextTurn: true } : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'chrisAmmoDiscountType') {
        // Chris (Alliance) L2: record the chosen weapon type for this turn.
        const chosen = prompt.options[option];
        if (chosen === 'Decline' || chosen === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s =>
            s.seat === seat ? { ...player, chrisAmmoDiscountTypes: [...(player.chrisAmmoDiscountTypes ?? []), chosen] } : s,
          ),
          prompts: newPrompts,
        };
      }
      if (kind === 'agentChooseCardType') {
        // b4m-ch-022 Agent L1: record the chosen card type (permanent).
        if (chosenId === undefined || chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, agentCardType: chosenId } : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'agentChooseWeaponType') {
        // b4m-ch-022 Agent L2: record the chosen Weapon type (permanent).
        if (chosenId === undefined || chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, agentWeaponType: chosenId } : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'b4mJakeGoldChoosePlayer') {
        // b4m-ch-001 Jake L1 step 1: the chosen Player picks the card to
        // discard (their own prompt, so hidden hands stay hidden from Jake).
        const ask = state.b4mJakeGoldAsk;
        if (chosenId === undefined || chosenId === 'Decline') {
          if (ask === undefined) return { ...state, ...nextBase, prompts: newPrompts };
          return applyAction({
            ...state,
            ...nextBase,
            prompts: newPrompts.filter(p => p.payload?.kind !== 'b4mJakeGoldChoosePlayer'),
            b4mJakeGoldAsk: undefined,
          }, ask.action);
        }
        const targetSeat = Number(chosenId);
        const target = state.seats[targetSeat];
        const goldIds = (target?.hand ?? []).filter(
          id => (cardDef(state, id)?.bonuses?.gold ?? 0) > 0,
        );
        if (target === undefined || goldIds.length === 0) {
          if (ask === undefined) return { ...state, ...nextBase, prompts: newPrompts };
          return applyAction({
            ...state,
            ...nextBase,
            prompts: newPrompts.filter(p => p.payload?.kind !== 'b4mJakeGoldChoosePlayer'),
            b4mJakeGoldAsk: undefined,
          }, ask.action);
        }
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `jake-gold-${targetSeat}-v${state.version}`,
            seat: targetSeat,
            text: 'Jake: discard a card with a Gold Bonus icon for +10 Damage?',
            options: [...goldIds, 'Decline'],
            payload: {
              kind: 'b4mJakeGoldDiscard',
              jakeSeat: String(seat),
              amount: String(prompt.payload?.amount ?? '10'),
            },
          }],
        };
      }
      if (kind === 'b4mJakeGoldDiscard') {
        // b4m-ch-001 Jake L1 step 2: the target discards; Jake gets +amount.
        const ask = state.b4mJakeGoldAsk;
        const jakeSeat = Number(prompt.payload?.jakeSeat ?? seat);
        const amount = Number(prompt.payload?.amount ?? '10');
        const filtered = newPrompts.filter(p => p.payload?.kind !== 'b4mJakeGoldDiscard');
        if (chosenId === undefined || chosenId === 'Decline') {
          if (ask === undefined) return { ...state, ...nextBase, prompts: filtered };
          return applyAction({
            ...state,
            ...nextBase,
            prompts: filtered.filter(p => p.payload?.kind !== 'b4mJakeGoldChoosePlayer'),
            b4mJakeGoldAsk: undefined,
          }, ask.action);
        }
        const s: GameState = {
          ...state,
          ...nextBase,
          prompts: filtered.filter(p => p.payload?.kind !== 'b4mJakeGoldChoosePlayer'),
          b4mJakeGoldAsk: undefined,
          seats: state.seats.map(x => {
            if (x.seat === seat) {
              return {
                ...x,
                hand: x.hand.filter(id => id !== chosenId),
                discard: [...x.discard, chosenId],
              };
            }
            if (x.seat === jakeSeat) {
              return { ...x, weaponDamageBonusThisTurn: x.weaponDamageBonusThisTurn + amount };
            }
            return x;
          }),
        };
        return ask === undefined ? s : applyAction(s, ask.action);
      }

      if (kind === 'b4mAdaMansionReorder') {
        // b4m-ch-019 Ada L2: the peeked top card may stay or move one card down
        // before the parked Explore Reveals it.
        const ask = state.b4mAdaPeekAsk;
        const filtered = newPrompts.filter(p => p.payload?.kind !== 'b4mAdaMansionReorder');
        let s: GameState = { ...state, ...nextBase, prompts: filtered, b4mAdaPeekAsk: undefined };
        if (chosenId === 'Move it one card down' && state.mansionDeck.length >= 2) {
          const deck = state.mansionDeck;
          s = { ...s, mansionDeck: [deck[1] as string, deck[0] as string, ...deck.slice(2)] };
        }
        return ask === undefined ? s : applyAction(s, ask.action);
      }

      if (kind === 'b4mPeekInventoryPlayer') {
        // b4m-ch-020 Ada L1 step 1: look at the chosen Player's top Inventory.
        const targetSeat = Number(chosenId);
        const target = state.seats[targetSeat];
        const topId = target?.inventory[0];
        if (target === undefined || topId === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        recordCardReveals([{ instanceId: topId, pile: 'inventory' }]);
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `ada-peek-${targetSeat}-v${state.version}`,
            seat,
            text: `Ada peeks at ${target.name}'s top Inventory card: ${cardDef(state, topId)?.name ?? 'unknown'}. Discard it?`,
            options: ['Discard it', 'Leave it'],
            payload: {
              kind: 'b4mPeekInventoryDiscard',
              targetSeat: String(targetSeat),
              instanceId: topId,
            },
          }],
        };
      }
      if (kind === 'b4mPeekInventoryDiscard') {
        if (chosenId !== 'Discard it') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const targetSeat = Number(prompt.payload?.targetSeat);
        const topId = String(prompt.payload?.instanceId ?? '');
        const target = state.seats[targetSeat];
        if (target === undefined || topId === '' || target.inventory[0] !== topId) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          cards: {
            ...state.cards,
            [topId]: { ...state.cards[topId]!, location: { zone: 'discard', index: 0, seat: targetSeat } },
          },
          seats: state.seats.map(x => (x.seat === targetSeat
            ? { ...x, inventory: x.inventory.slice(1), discard: [...x.discard, topId] }
            : x)),
          prompts: newPrompts,
        };
      }

      if (kind === 'b4mAdaNameType') {
        // b4m-ch-021 Ada (singular ability): reveal the top of the Inventory.
        // A match with the named type is drawn and grants +1 Buy — part of
        // the same Level 1 ability, at every level.
        if (chosenId === undefined || chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const topId = player.inventory[0];
        if (topId === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        recordCardReveals([{ instanceId: topId, pile: 'inventory' }]);
        const match = cardDef(state, topId)?.type === chosenId;
        if (!match) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === seat
            ? {
                ...x,
                inventory: x.inventory.slice(1),
                hand: [...x.hand, topId],
                buysLeft: x.buysLeft + 1,
              }
            : x)),
          prompts: newPrompts,
        };
      }

      if (kind === 'b4mLeonGainRedirect') {
        // b4m-ch-014 Leon L1: move one or more gained Items/Ammunition to
        // another Player's Inventory top instead of Leon's Discard Pile.
        if (chosenId === undefined || chosenId === 'Keep') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const targetSeat = Number(chosenId);
        const ids = String(prompt.payload?.instanceIds ?? '').split(',').filter(id => id !== '');
        if (Number.isNaN(targetSeat) || ids.length === 0) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        let s: GameState = { ...state, ...nextBase, prompts: newPrompts };
        const cards = { ...s.cards };
        for (const id of ids) {
          s = removeInstanceEverywhere(s, id);
          if (cards[id] !== undefined) {
            cards[id] = { ...cards[id]!, location: { zone: 'inventory', index: 0, seat: targetSeat } };
          }
        }
        s = {
          ...s,
          cards,
          seats: s.seats.map(x => (x.seat === targetSeat
            ? { ...x, inventory: [...ids, ...x.inventory] }
            : x)),
        };
        return s;
      }

      if (kind === 'leonL2DamageReduction') {
        // b4m-ch-014 Leon L2: accept lowers the Infected Damage by `amount`
        // and adds `selfDamage` to Leon; decline applies the full loss.
        const decline = chosenId === 'Decline';
        const loss = Number(prompt.payload?.loss ?? '0');
        const amount = Number(prompt.payload?.amount ?? '0');
        const selfDamage = Number(prompt.payload?.selfDamage ?? '0');
        const partnerLead = prompt.payload?.leader === 'partner';
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if ((cleared.seats[seat] as PlayerState | undefined) === undefined || loss <= 0) return cleared;
        let s: GameState = cleared;
        const applied = decline ? loss : Math.max(loss - amount, 0) + selfDamage;
        if (!decline) s = markLeonL2ReductionUsed(s, seat);
        return settleHeldDamageLoss(s, seat, applied, partnerLead);
      }

      if (kind === 'b4mCarlaRemove') {
        // b4m-ch-023 Carla L1: the pre-defeat pause answers the remove/keep
        // choice before the Infected's abilities resolve; the parked Explore is
        // re-dispatched with the target (or with none for the normal defeat).
        const ask = state.b4mCarlaAsk;
        if (ask !== undefined) {
          const filtered = newPrompts.filter(p => p.payload?.kind !== 'b4mCarlaRemove');
          if (chosenId === undefined) {
            return { ...state, ...nextBase, prompts: filtered };
          }
          const remove = chosenId !== 'Leave it';
          const targetSeat = remove ? Number(chosenId) : -1;
          if (remove && (Number.isNaN(targetSeat) || state.seats[targetSeat] === undefined)) {
            return { ...state, ...nextBase, prompts: filtered };
          }
          return applyAction({
            ...state,
            ...nextBase,
            prompts: filtered,
            b4mCarlaAsk: undefined,
            seats: state.seats.map(x => (x.seat === ask.exploreSeat
              ? { ...x, b4mCarlaRemoveTargetSeat: targetSeat }
              : x)),
          }, ask.action);
        }
        // Legacy post-defeat path (a saved game that answered the old prompt).
        if (chosenId === undefined || chosenId === 'Leave it') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const targetSeat = Number(chosenId);
        if (Number.isNaN(targetSeat)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const ids = String(prompt.payload?.instanceIds ?? '').split(',').filter(id => id !== '');
        const amount = Number(prompt.payload?.amount ?? '10');
        const removedDecoration = ids.reduce((sum, id) => sum + (cardDef(state, id)?.decorations ?? 0), 0);
        let s: GameState = {
          ...state,
          ...nextBase,
          prompts: newPrompts,
          removed: [...state.removed.filter(id => !ids.includes(id)), ...ids],
          cards: { ...state.cards },
          seats: state.seats.map(x => {
            if (x.seat !== seat) return x;
            const decorations = Math.max(0, x.decorations - removedDecoration);
            const charDef = state.cardDefs[state.cards[x.characterInstanceId]?.cardId ?? ''];
            const level = charDef === undefined
              ? x.level
              : levelForDecorations(charDef.level1At, charDef.level2At, decorations);
            return {
              ...x,
              decorations,
              level,
              attached: x.attached.filter(id => !ids.includes(id)),
            };
          }),
        };
        const cards = { ...s.cards };
        for (const id of ids) {
          if (cards[id] !== undefined) {
            cards[id] = { ...cards[id]!, location: { zone: 'removed', index: 0, seat } };
          }
        }
        s = { ...s, cards };
        return settleHeldDamageLoss(s, targetSeat, amount, false);
      }

      if (kind === 'perfectExploreReward') {
        // Carlos (Alliance) L2: the chosen discard card moves to the hand.
        const chosen = prompt.options[option];
        if (chosen === undefined || !player.discard.includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...player, discard: player.discard.filter(id => id !== chosen), hand: [...player.hand, chosen] }
            : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'discardToHandIfTenPlus') {
        // Billy (Alliance) L2: the chosen discard card moves to the hand.
        const chosen = prompt.options[option];
        if (chosen === undefined || !player.discard.includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...player, discard: player.discard.filter(id => id !== chosen), hand: [...player.hand, chosen] }
            : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'discardCardToInventoryBottom') {
        // Leon (Alliance) L1: the chosen discard card goes to the bottom of the
        // inventory (appended - the draw pile draws from index 0).
        const chosen = prompt.options[option];
        if (chosen === undefined || !player.discard.includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...player, discard: player.discard.filter(id => id !== chosen), inventory: [...player.inventory, chosen] }
            : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'weskerDiscardOneCard') {
        // Nightmare Wesker L2: the victim (the prompt's seat) discards the
        // chosen card from their own hand.
        const chosen = prompt.options[option];
        if (chosen === undefined || !player.hand.includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...player, hand: player.hand.filter(id => id !== chosen), discard: [...player.discard, chosen] }
            : s)),
          prompts: newPrompts,
        };
      }
      if (kind === 'trashRedirect') {
        // Rebecca L1: option 0 leaves the card in the trash; any other option
        // is a seat number whose discard pile receives it (removed from trash).
        const trashedId = prompt.payload?.instanceId as string | undefined;
        if (trashedId === undefined || option === 0) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const targetSeat = Number(prompt.options[option]);
        if (Number.isNaN(targetSeat) || !state.removed.includes(trashedId)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s =>
            s.seat === targetSeat ? { ...s, discard: [...s.discard, trashedId] } : s,
          ),
          removed: state.removed.filter(id => id !== trashedId),
          prompts: newPrompts,
        };
      }

      if (kind === 'skipTurn') {
        // PR-002 Jill: option 0 = skip. Hand goes to discard, the turn ends
        // immediately (advanceTurn), and skipRewardPending arms the super
        // next turn. Option 1 = decline.
        if (option !== 0) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const dh = discardHand({ hand: player.hand, discard: player.discard });
        const ctx = advanceTurn({
          seatCount: state.seats.length,
          activeSeat: seat,
          turnNumber: state.turnNumber,
          aliveSeats: state.seats.filter(isTurnEligible).map(s => s.seat),
          order: b4mTurnOrder(state),
        });
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s =>
            s.seat === seat
              ? { ...player, hand: [], discard: dh.discard, skipRewardPending: true }
              : s,
          ),
          activeSeat: ctx.activeSeat,
          turnNumber: ctx.turnNumber,
          prompts: newPrompts,
        };
      }

      if (kind === 'giveOneCardToPlayer' || kind === 'rebeccaNurseGift') {
        // PR-009 Rebecca L1 (rebeccaNurseGift): give the chosen player +1 card
        // from their inventory (reshuffling discard if needed); then offer a
        // second gift ("If you do, you can have a Player get +1 card").
        // AC-017 Fierce Battle reuses the gift via its own prompt kind and must
        // NOT mark Rebecca's start-of-turn ability as used.
        const isNurseAbility = kind === 'rebeccaNurseGift';
        const targetOpt = prompt.options[option];
        if (targetOpt === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const targetSeat = Number(targetOpt);
        if (Number.isNaN(targetSeat)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const target = state.seats[targetSeat];
        if (target === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const d = drawWithReshuffle({
          deck: target.inventory,
          discard: target.discard,
          count: 1,
          rngState: state.rngState,
        });
        const gifted: GameState = {
          ...state,
          ...nextBase,
          rngState: d.rngState,
          seats: state.seats.map(s =>
            s.seat === targetSeat
              ? { ...target, hand: [...target.hand, ...d.hand], inventory: d.deck, discard: d.discard }
              : s,
          ),
          prompts: newPrompts,
          // Mark the start-of-turn ability used so the ActionBar button (the
          // manual trigger) cannot fire a second activation this turn.
          ...(isNurseAbility
            ? { usedStartOfTurnAbilities: { ...(state.usedStartOfTurnAbilities ?? {}), giveOneCardToPlayerThenMaybeAnother: true } }
            : {}),
        };
        // Second gift (Rebecca only — her text chains it; AC-017 Fierce
        // Battle's single gift must not prompt again).
        if (!isNurseAbility) return gifted;
        const others = gifted.seats.filter(s => s.seat !== seat && !s.dead && !s.downed);
        return {
          ...gifted,
          prompts: [
            ...gifted.prompts,
            {
              id: `gift2-${seat}-v${nextBase.version}`,
              seat,
              text: 'You gave a card. Give another player +1 card?',
              options: [...others.map(s => String(s.seat)), 'Decline'],
              payload: { kind: 'giveOneCardNoChain' },
            },
          ],
        };
      }

      if (kind === 'cac013ChoosePlayer') {
        // CAC-013 From Bad to Worse, step 1: the player picks a target.
        const actionInstanceId = String(prompt.payload?.actionInstanceId ?? '');
        const targetOpt = prompt.options[option];
        if (targetOpt === undefined || targetOpt === 'Decline' || actionInstanceId === '') {
          // Declined (or nothing to target): the turn ends with no effect.
          return endTurnWithRecallChoice({ ...state, ...nextBase, prompts: newPrompts }, seat, {
            version: nextBase.version,
            log: nextBase.log,
          });
        }
        const targetSeat = Number(targetOpt);
        const target = state.seats[targetSeat];
        if (target === undefined || target.dead || target.downed || target.hand.length === 0) {
          return endTurnWithRecallChoice({ ...state, ...nextBase, prompts: newPrompts }, seat, {
            version: nextBase.version,
            log: nextBase.log,
          });
        }
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `cac013-discard-${targetSeat}-v${nextBase.version}`,
            seat: targetSeat,
            text: `${state.seats[seat]?.name ?? 'Another Player'} used From Bad to Worse: look at your Hand and Discard a card. This card goes into your Hand.`,
            options: [...target.hand],
            payload: { kind: 'cac013TargetDiscards', fromSeat: String(seat), actionInstanceId },
          }],
        };
      }

      if (kind === 'cac013TargetDiscards') {
        // CAC-013 step 2: the target discards; the Action moves into their
        // Hand and the ORIGINATING player's turn ends.
        const chosen = prompt.options[option];
        const fromSeat = Number(prompt.payload?.fromSeat);
        const actionInstanceId = String(prompt.payload?.actionInstanceId ?? '');
        const origin = state.seats[fromSeat];
        if (chosen === undefined || origin === undefined || actionInstanceId === '') {
          return endTurnWithRecallChoice({ ...state, ...nextBase, prompts: newPrompts }, fromSeat, {
            version: nextBase.version,
            log: nextBase.log,
          });
        }
        const movedCards = { ...state.cards };
        const actionInst = movedCards[actionInstanceId];
        const discardInst = movedCards[chosen];
        if (actionInst !== undefined) {
          movedCards[actionInstanceId] = { ...actionInst, location: { zone: 'hand', index: 0, seat } };
        }
        if (discardInst !== undefined) {
          movedCards[chosen] = { ...discardInst, location: { zone: 'discard', index: 0, seat } };
        }
        const afterMove: GameState = {
          ...state,
          ...nextBase,
          cards: movedCards,
          seats: state.seats.map(s => {
            if (s.seat === fromSeat) {
              return { ...s, playArea: s.playArea.filter(id => id !== actionInstanceId) };
            }
            if (s.seat === seat) {
              return {
                ...s,
                hand: [...s.hand.filter(id => id !== chosen), actionInstanceId],
                discard: [...s.discard, chosen],
              };
            }
            return s;
          }),
          prompts: newPrompts,
        };
        return endTurnWithRecallChoice(afterMove, fromSeat, { version: nextBase.version, log: nextBase.log });
      }

      if (kind === 'locTrashSecondGain') {
        // Kitchen: trash a discard card as the 2nd-gain reward.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const p = state.seats[seat];
        if (p === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const movedCards = { ...state.cards };
        const inst = movedCards[chosen];
        if (inst !== undefined) {
          movedCards[chosen] = { ...inst, location: { zone: 'removed', index: 0, seat } };
        }
        return {
          ...state,
          ...nextBase,
          cards: movedCards,
          removed: [...state.removed, chosen],
          seats: state.seats.map(x => (x.seat === seat
            ? { ...x, discard: x.discard.filter(id => id !== chosen) }
            : x)),
          prompts: newPrompts,
        };
      }

      if (kind === 'locDrawChoice') {
        // Large Gallery: each other player may draw; the revealing player gets
        // 1 XP for each who does.
        const fromSeat = Number(prompt.payload?.fromSeat);
        const choice = prompt.options[option];
        let s: GameState = { ...state, ...nextBase, prompts: newPrompts };
        if (choice === 'Draw') {
          const d = drawWithReshuffle({ deck: s.seats[seat]?.inventory ?? [], discard: s.seats[seat]?.discard ?? [], count: 1, rngState: s.rngState });
          s = {
            ...s,
            rngState: d.rngState,
            seats: s.seats.map(x => (x.seat === seat
              ? { ...x, hand: [...x.hand, ...d.hand], inventory: d.deck, discard: d.discard }
              : x)),
          };
          s = {
            ...s,
            seats: s.seats.map(x => (x.seat === fromSeat ? { ...x, xp: (x.xp ?? 0) + 1 } : x)),
          };
        }
        return s;
      }

      if (kind === 'locDiscardChoice') {
        // Kitchen: the revealing player may discard a card from each other
        // player's hand.
        const targetSeat = Number(prompt.payload?.targetSeat);
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const target = state.seats[targetSeat];
        if (target === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const movedCards = { ...state.cards };
        const inst = movedCards[chosen];
        if (inst !== undefined) {
          movedCards[chosen] = { ...inst, location: { zone: 'discard', index: 0, seat: targetSeat } };
        }
        return {
          ...state,
          ...nextBase,
          cards: movedCards,
          seats: state.seats.map(x => (x.seat === targetSeat
            ? { ...x, hand: x.hand.filter(id => id !== chosen), discard: [...x.discard, chosen] }
            : x)),
          prompts: newPrompts,
        };
      }

      if (kind === 'locGainItemChoice') {
        // Terrace: take one item from the Resource Area.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const chosenPile = Object.values(state.marketPiles).find(p => p.cards[0] === chosen);
        if (chosenPile === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        let out: GameState = {
          ...state,
          ...nextBase,
          marketPiles: {
            ...state.marketPiles,
            [chosenPile.pileId]: { pileId: chosenPile.pileId, cards: chosenPile.cards.slice(1) },
          },
        };
        out = gainCard(out, { seat, cardId: state.cards[chosen]?.cardId ?? '', instanceId: chosen, destination: 'discard', reason: 'hook' });
        return { ...out, prompts: newPrompts };
      }

      if (kind === 'birdcageInfectionChoice') {
        // loc-046 Birdcage Corridor: gain an infection, then trash a hand card.
        const chosen = prompt.options[option];
        const p = state.seats[seat];
        if (p === undefined || chosen !== 'Gain') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        let s0: GameState = { ...state, ...nextBase, prompts: newPrompts };
        s0 = gainInfections(s0, seat, 1);
        const gained = s0.seats[seat];
        if (gained !== undefined && gained.hand.length > 0) {
          s0 = {
            ...s0,
            prompts: [...newPrompts, {
              id: `birdcage-trash-${seat}-v${state.version}`,
              seat,
              text: 'Birdcage Corridor: choose a card in your hand to trash.',
              options: gained.hand,
              payload: { kind: 'birdcageTrashPick' },
            }],
          };
        }
        return s0;
      }
      if (kind === 'birdcageTrashPick') {
        const chosenId = prompt.options[option];
        const p = state.seats[seat];
        if (p === undefined || chosenId === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s =>
            s.seat === seat
              ? { ...s, hand: s.hand.filter(id => id !== chosenId), discard: [...s.discard, chosenId] }
              : s,
          ),
          prompts: newPrompts,
        };
      }
      if (kind === 'boilerHealthOrCure') {
        const health = Number(prompt.payload?.health ?? 20);
        const chosen = prompt.options[option];
        const p = state.seats[seat];
        if (p === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        if (chosen === `Gain ${health} Health`) {
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s =>
              s.seat === seat ? { ...s, hp: Math.min(s.maxHp, s.hp + health) } : s,
            ),
            prompts: newPrompts,
          };
        }
        if (chosen === 'Remove an Infection') {
          const infected = p.infectionCards ?? [];
          const removedId = infected[infected.length - 1];
          if (removedId === undefined) return { ...state, ...nextBase, prompts: newPrompts };
          const cards = { ...state.cards };
          delete cards[removedId];
          return {
            ...state,
            ...nextBase,
            cards,
            seats: state.seats.map(s =>
              s.seat === seat ? { ...s, infectionCards: infected.slice(0, -1) } : s,
            ),
            prompts: newPrompts,
          };
        }
        return { ...state, ...nextBase, prompts: newPrompts };
      }
      // loc-047 Boiler Storage Area reveal: gain an action card costing up to
      // maxCost as a grant — shares bedroomGainChoice's grant mechanics.
      if (kind === 'locGainActionAtMostChoice') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const pile = Object.values(state.marketPiles).find(p => p.cards[0] === chosen);
        if (pile === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        let out: GameState = {
          ...state,
          ...nextBase,
          marketPiles: {
            ...state.marketPiles,
            [pile.pileId]: { pileId: pile.pileId, cards: pile.cards.slice(1) },
          },
        };
        out = gainCard(out, {
          seat,
          cardId: state.cards[chosen]?.cardId ?? '',
          instanceId: chosen,
          destination: 'discard',
          reason: 'hook',
        });
        return { ...out, prompts: newPrompts };
      }
      if (kind === 'locInventoryTopPeek') {
        // loc-048 Cemetery reveal: discard the top Inventory card, or pass.
        const chosen = prompt.options[option];
        const p = state.seats[seat];
        if (p === undefined || chosen === undefined || chosen === 'Put Back') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          cards: (() => {
            const moved = { ...state.cards };
            const inst = moved[chosen];
            if (inst !== undefined) moved[chosen] = { ...inst, location: { zone: 'discard', index: 0, seat } };
            return moved;
          })(),
          seats: state.seats.map(s =>
            s.seat === seat
              ? { ...s, inventory: s.inventory.filter(id => id !== chosen), discard: [...s.discard, chosen] }
              : s,
          ),
          prompts: newPrompts,
        };
      }

      if (kind === 'locDiscardForXpChoice') {
        // Tiger Statue Room: discard a card for XP.
        const chosen = prompt.options[option];
        const xp = Number(prompt.payload?.xp ?? 1);
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const p = state.seats[seat];
        if (p === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === seat
            ? { ...x, hand: x.hand.filter(id => id !== chosen), discard: [...x.discard, chosen], xp: (x.xp ?? 0) + xp }
            : x)),
          prompts: newPrompts,
        };
      }

      if (kind === 'locPayXpRemoveInfectionChoice') {
        // Trevor's Tomb: pay XP to remove one of your own infection cards.
        const xp = Number(prompt.payload?.xp ?? 1);
        const choice = prompt.options[option];
        const p = state.seats[seat];
        if (p === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        if (choice !== 'Pay' || (p.xp ?? 0) < xp) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const infected = p.infectionCards ?? [];
        const removedId = infected[infected.length - 1];
        if (removedId === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const moved = { ...state.cards };
        const inst = moved[removedId];
        if (inst !== undefined) moved[removedId] = { ...inst, location: { zone: 'supply', index: 0 } };
        return {
          ...state,
          ...nextBase,
          cards: moved,
          seats: state.seats.map(x => (x.seat === seat
            ? { ...x, xp: (x.xp ?? 0) - xp, infectionCards: x.infectionCards?.filter(id => id !== removedId) }
            : x)),
          prompts: newPrompts,
        };
      }

      if (kind === 'passageActionChoice') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return applyActionInternal({ ...state, ...nextBase, prompts: newPrompts }, { type: 'passageChooseAction', seat, instanceId: chosen });
      }

      if (kind === 'passageGainChoice') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return applyActionInternal({ ...state, ...nextBase, prompts: newPrompts }, { type: 'passageChooseGain', seat, instanceId: chosen });
      }

      if (kind === 'b4mSecretRoom') {
        // LO-019 "Secret Room": optional per seat. Accepting discards the whole
        // Inventory, then offers the existing up-to-2 trash chain.
        const chosen = prompt.options[option];
        if (chosen !== 'Yes') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const p = state.seats[seat];
        if (p === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const moved = p.inventory;
        const cards = { ...state.cards };
        for (const id of moved) {
          const inst = cards[id];
          if (inst !== undefined) cards[id] = { ...inst, location: { zone: 'discard', index: 0, seat } };
        }
        const afterDiscard: GameState = {
          ...state,
          ...nextBase,
          cards,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, discard: [...s.discard, ...moved], inventory: [] }
            : s)),
        };
        const discard = afterDiscard.seats[seat]?.discard ?? [];
        const prompts = discard.length === 0 ? newPrompts : [...newPrompts, {
          id: `b4mSecretRoomTrash-${seat}-${state.version}`,
          seat,
          text: 'Secret Room: trash up to 2 cards in your Discard Pile.',
          options: [...discard, 'DONE'],
          payload: { kind: 'trashUpToTwoFromDiscard', trashed: 0 },
        }];
        return { ...afterDiscard, prompts };
      }

      if (kind === 'b4mTimeBonus') {
        // MA-099/100/101: the exploring Player may give the table extra turns.
        // The card itself was removed when it was Revealed.
        const chosen = prompt.options[option];
        const amount = Number(prompt.payload?.amount ?? 0);
        if (chosen !== 'Yes' || amount <= 0) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const added = b4mMercenaryAddTurns({ ...state, ...nextBase, prompts: newPrompts }, amount);
        // CS-030 Time Bonus +: each owner may add 1 more — asked, not auto-added.
        const plusPrompts = b4mTimeBonusPlusOwners(added).map(owner => b4mTimeBonusPlusPrompt(added, owner));
        return plusPrompts.length === 0 ? added : { ...added, prompts: [...added.prompts, ...plusPrompts] };
      }

      if (kind === 'b4mTimeBonusPlus') {
        // CS-030 answer: add exactly one extra turn, or decline.
        const chosen = prompt.options[option];
        const amount = Number(prompt.payload?.amount ?? 0);
        if (chosen === undefined || chosen === 'Decline' || amount <= 0) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return b4mMercenaryAddTurns({ ...state, ...nextBase, prompts: newPrompts }, amount);
      }

      if (kind === 'b4mResourceGain') {
        // LO-003 "Break out!": gain the top card of any Resource pile for free.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const pile = Object.values(state.marketPiles).find(p => p.cards[0] === chosen);
        const chosenInst = state.cards[chosen];
        if (pile === undefined || chosenInst === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const free: GameState = {
          ...state,
          ...nextBase,
          prompts: newPrompts,
          marketPiles: {
            ...state.marketPiles,
            [pile.pileId]: { pileId: pile.pileId, cards: pile.cards.slice(1) },
          },
          cards: { ...state.cards, [chosen]: { ...chosenInst, location: { zone: 'discard', index: 0, seat } } },
          seats: state.seats.map(x => (x.seat === seat ? { ...x, discard: [...x.discard, chosen] } : x)),
        };
        // A Key Item gained this way still attaches (and counts its Decoration).
        return b4mAttachKeyItem(free, seat, chosen);
      }

      if (kind === 'cantLetGoChoice') {
        const chosen = prompt.options[option];
        const max = Number(prompt.payload?.max ?? 2);
        const draw = Number(prompt.payload?.draw ?? 0);
        const already = Number(prompt.payload?.trashed ?? 0);
        const inPool = (id: string): boolean => player.hand.includes(id) || player.discard.includes(id);
        const selfId = String(prompt.payload?.instanceId ?? '');

        /** Apply the "discard empty" rider: trash this card, draw `draw`. */
        const finish = (base: GameState): GameState => {
          const seatAfter = base.seats[seat] as PlayerState;
          if (seatAfter.discard.length !== 0) return base;
          if (selfId === '' || !seatAfter.playArea.includes(selfId)) return base;
          const d = drawWithReshuffle({
            deck: seatAfter.inventory,
            discard: seatAfter.discard,
            count: draw,
            rngState: base.rngState,
          });
          const moved = { ...base.cards };
          const inst = moved[selfId];
          if (inst !== undefined) moved[selfId] = { ...inst, location: { zone: 'removed', index: 0, seat } };
          return {
            ...base,
            rngState: d.rngState,
            cards: moved,
            removed: [...base.removed, selfId],
            seats: base.seats.map(x => (x.seat === seat
              ? {
                ...x,
                playArea: x.playArea.filter(id => id !== selfId),
                inventory: d.deck,
                hand: [...x.hand, ...d.hand],
              }
              : x)),
          };
        };

        if (chosen === undefined || chosen === 'DONE' || !inPool(chosen)) {
          return finish({ ...state, ...nextBase, prompts: newPrompts });
        }

        const n = already + 1;
        const trashedCard = { ...state.cards };
        const inst = trashedCard[chosen];
        if (inst !== undefined) trashedCard[chosen] = { ...inst, location: { zone: 'removed', index: 0, seat } };

        // Continue the chain until the cap is reached or the pool runs dry.
        let prompts2 = newPrompts;
        if (n < max) {
          const remaining = [...player.hand, ...player.discard].filter(id => id !== chosen);
          if (remaining.length > 0) {
            prompts2 = [...prompts2, {
              id: `${prompt.id}:t${n}`,
              seat,
              text: prompt.text,
              options: [...remaining, 'DONE'],
              payload: { ...prompt.payload, trashed: String(n) },
            }];
          }
        }

        const seatAfter = state.seats[seat] as PlayerState;
        const after: GameState = {
          ...state,
          ...nextBase,
          cards: trashedCard,
          removed: [...state.removed, chosen],
          seats: state.seats.map(x => (x.seat === seat
            ? {
              ...x,
              hand: x.hand.filter(id => id !== chosen),
              discard: x.discard.filter(id => id !== chosen),
            }
            : x)),
          prompts: prompts2,
        };
        return finish(after);
      }

      if (kind === 'helenaRevealChoice') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          // Declining consumes nothing and arms no bonus.
          return {
            ...state,
            ...nextBase,
            prompts: newPrompts,
            seats: state.seats.map(x => (x.seat === seat ? { ...x, helenaRevealBonus: 0 } : x)),
          };
        }
        const inst = state.cards[chosen];
        if (inst === undefined || inst.location.zone !== 'hand' || inst.location.seat !== seat) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const moved: GameState['cards'] = {
          ...state.cards,
          [chosen]: { instanceId: inst.instanceId, cardId: inst.cardId, xp: inst.xp, location: { zone: 'discard', index: 0, seat } },
        };
        const withDiscard: GameState = {
          ...state,
          ...nextBase,
          cards: moved,
          seats: state.seats.map(x => (x.seat === seat
            ? { ...x, hand: x.hand.filter(id => id !== chosen), discard: [...x.discard, chosen] }
            : x)),
        };
        const marked = markRevealDiscardForDamageUsed(withDiscard, seat);
        return {
          ...marked,
          prompts: newPrompts,
          seats: marked.seats.map(x => (x.seat === seat ? { ...x, helenaRevealBonus: 10 } : x)),
        };
      }

      if (kind === 'piersRevealDiscardWeapon') {
        // b4m-ch-011 L1: discard a Weapon from hand for the reveal bonus.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return {
            ...state,
            ...nextBase,
            prompts: newPrompts,
            seats: state.seats.map(x => (x.seat === seat ? { ...x, helenaRevealBonus: 0 } : x)),
          };
        }
        const inst = state.cards[chosen];
        const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
        if (inst === undefined || def?.type !== 'weapon'
          || inst.location.zone !== 'hand' || inst.location.seat !== seat) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const moved: GameState['cards'] = {
          ...state.cards,
          [chosen]: { instanceId: inst.instanceId, cardId: inst.cardId, xp: inst.xp, location: { zone: 'discard', index: 0, seat } },
        };
        const withDiscard: GameState = {
          ...state,
          ...nextBase,
          cards: moved,
          seats: state.seats.map(x => (x.seat === seat
            ? { ...x, hand: x.hand.filter(id => id !== chosen), discard: [...x.discard, chosen] }
            : x)),
        };
        const amount = Number(prompt.payload?.amount ?? 10);
        const marked = markRevealDiscardForDamageUsed(withDiscard, seat);
        return {
          ...marked,
          prompts: newPrompts,
          seats: marked.seats.map(x => (x.seat === seat ? { ...x, helenaRevealBonus: amount } : x)),
        };
      }

      if (kind === 'jakeGiveActionNextTurn') {
        // b4m-ch-002 L1: the chosen player banks +1 Action for their next
        // turn start (consumed by startTurn).
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const targetSeat = Number(chosen);
        const target = state.seats[targetSeat];
        if (target === undefined || target.dead || target.downed) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          prompts: newPrompts,
          seats: state.seats.map(s => (s.seat === targetSeat
            ? { ...s, bonusActionsAtTurnStart: (s.bonusActionsAtTurnStart ?? 0) + 1 }
            : s)),
        };
      }

      if (kind === 'jakeMeleeFromDiscard') {
        // b4m-ch-002 L2: the chosen "Melee" Weapon moves from the Discard
        // Pile to the hand.
        const chosen = prompt.options[option];
        const inst = chosen === undefined ? undefined : state.cards[chosen];
        const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
        if (chosen === undefined || inst === undefined || def?.type !== 'weapon'
          || !(def.weaponTags ?? []).includes('melee') || !player.discard.includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          cards: { ...state.cards, [chosen]: { ...inst, location: { zone: 'hand', index: 0, seat } } },
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, discard: s.discard.filter(id => id !== chosen), hand: [...s.hand, chosen] }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'endOfTurnMansionPeek') {
        // b4m-ch-010 L1: the peek is informational; resume the end-of-turn
        // chain (recall choices, then cleanup and the seat advance).
        const base: GameState = { ...state, ...nextBase, prompts: newPrompts };
        return endTurnWithRecallChoice(base, seat, { version: nextBase.version, log: nextBase.log });
      }

      if (kind === 'helenaDefeatChoice') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const target = Number(chosen);
        const t = state.seats[target];
        if (t === undefined || t.dead) return { ...state, ...nextBase, prompts: newPrompts };
        const d = drawWithReshuffle({ deck: t.inventory, discard: t.discard, count: 1, rngState: state.rngState });
        return {
          ...state,
          ...nextBase,
          rngState: d.rngState,
          prompts: newPrompts,
          seats: state.seats.map(x => (x.seat === target
            ? { ...x, hand: [...x.hand, ...d.hand], inventory: d.deck, discard: d.discard }
            : x)),
        };
      }

      if (kind === 'helenaLowHpDrawChoice') {
        const draw = prompt.options[option] !== 'Decline';
        const used: NonNullable<PlayerState['roundUsedAbilities']> = { ...(player.roundUsedAbilities ?? {}), drawOncePerTurnIfHpAtMost: state.turnNumber };
        if (!draw) {
          return {
            ...state,
            ...nextBase,
            prompts: newPrompts,
            seats: state.seats.map(x => (x.seat === seat ? { ...x, roundUsedAbilities: used } : x)),
          };
        }
        const d = drawWithReshuffle({
          deck: player.inventory,
          discard: player.discard,
          count: 1,
          rngState: state.rngState,
        });
        return {
          ...state,
          ...nextBase,
          rngState: d.rngState,
          prompts: newPrompts,
          seats: state.seats.map(x => (x.seat === seat
            ? { ...x, roundUsedAbilities: used, hand: [...x.hand, ...d.hand], inventory: d.deck, discard: d.discard }
            : x)),
        };
      }

      if (kind === 'cac005HealChoice') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return {
            ...state,
            ...nextBase,
            prompts: newPrompts,
            seats: state.seats.map(x => (x.seat === seat ? { ...x, cac005HealUsedThisTurn: true } : x)),
          };
        }
        const target = Number(chosen);
        const amount = Number(prompt.payload?.amount ?? 0);
        return {
          ...state,
          ...nextBase,
          prompts: newPrompts,
          seats: state.seats.map(x => {
            // Heal the chosen Character; the OFFERING seat spends its
            // once-per-turn heal either way (the two can be the same seat).
            const healed = x.seat === target ? { ...x, hp: Math.min(x.maxHp, x.hp + amount) } : x;
            return x.seat === seat ? { ...healed, cac005HealUsedThisTurn: true } : healed;
          }),
        };
      }

      if (kind === 'leonTrashClaim') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          // Declining consumes the once-per-round offer.
          return {
            ...state,
            ...nextBase,
            prompts: newPrompts,
            seats: markLeonTrashClaimUsed({ ...state, ...nextBase, prompts: newPrompts }, seat).seats,
          };
        }
        const inst = state.cards[chosen];
        if (inst === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const taken = markLeonTrashClaimUsed({
          ...state,
          ...nextBase,
          prompts: newPrompts,
          removed: state.removed.filter(id => id !== chosen),
          cards: { ...state.cards, [chosen]: { ...inst, location: { zone: 'hand', index: 0, seat } } },
          seats: state.seats.map(x => (x.seat === seat
            ? { ...x, hand: [...x.hand, chosen] }
            : x)),
        }, seat);
        return taken;
      }

      if (kind === 'barTokenChoice') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        return { ...addXpTokenToPile({ ...state, ...nextBase, prompts: newPrompts }, chosen), version: state.version + 1 };
      }

      if (kind === 'buyXpChoice') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const remove = chosen.startsWith('Remove');
        const spend = remove ? 2 : 1;
        const seatXp = (state.seats[seat] as PlayerState).xp ?? 0;
        if (seatXp < spend) return { ...state, ...nextBase, prompts: newPrompts };
        const stripped: GameState = remove
          ? { ...state, xpTokens: (state.xpTokens ?? []).filter(x => x !== prompt.payload?.pileId) }
          : state;
        const paid: GameState = {
          ...stripped,
          ...nextBase,
          prompts: newPrompts,
          seats: stripped.seats.map(x => (x.seat === seat ? { ...x, xp: (x.xp ?? 0) - spend } : x)),
        };
        // Complete the purchase directly: re-entering `buy` would hit the
        // token gate again (the prompt is gone, so the gate would re-fire).
        const target = String(prompt.payload?.pileId ?? '');
        const pile = paid.marketPiles[target];
        const instId = pile?.cards[0];
        const def = instId === undefined ? undefined : cardDef(paid, instId);
        const gold = Math.max(0, buyCostAfterReduction(characterAbilities(paid, seat), def, paid.seats[seat]?.agentCardType)
          - locationBuyCostReduction(paid, seat));
        let out: GameState = {
          ...paid,
          marketPiles: {
            ...paid.marketPiles,
            [target]: { pileId: target, cards: (pile?.cards ?? []).slice(1) },
          },
          seats: paid.seats.map(x => (x.seat === seat
            ? { ...x, turnGold: x.turnGold - gold, buysLeft: x.buysLeft - 1 }
            : x)),
        };
        out = gainCard(out, {
          seat,
          cardId: def?.id ?? '',
          instanceId: instId,
          destination: 'discard',
          reason: 'buy',
        });
        if (instId !== undefined) out = b4mAttachKeyItem(out, seat, instId);
        return applyBuyOnAmmoBonus(out, seat, def);
      }

      if (kind === 'bedroomGainChoice') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const pile = Object.values(state.marketPiles).find(p => p.cards[0] === chosen);
        if (pile === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        // Bedroom's card is a GRANT, not a purchase: move the instance to the
        // discard without spending gold or a Buy.
        const free: GameState = {
          ...state,
          ...nextBase,
          prompts: newPrompts,
          marketPiles: {
            ...state.marketPiles,
            [pile.pileId]: { pileId: pile.pileId, cards: pile.cards.slice(1) },
          },
          cards: { ...state.cards, [chosen]: { ...state.cards[chosen]!, location: { zone: 'discard', index: 0, seat } } },
          seats: state.seats.map(x => (x.seat === seat
            ? { ...x, discard: [...x.discard, chosen] }
            : x)),
        };
        return free;
      }

      if (kind === 'atticActionChoice') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return applyActionInternal({ ...state, ...nextBase, prompts: newPrompts }, { type: 'atticChooseAction', seat, instanceId: chosen });
      }

      if (kind === 'atticGainChoice') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return applyActionInternal({ ...state, ...nextBase, prompts: newPrompts }, { type: 'atticChooseGain', seat, instanceId: chosen });
      }

      if (kind === 'cac003ChooseHand') {
        // CAC-003 Change of Outfit, step 1: trash the chosen card from the hand.
        const chosenHand = prompt.options[option];
        const p0 = state.seats[seat];
        if (chosenHand === undefined || p0 === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const afterHand: PlayerState = {
          ...p0,
          hand: p0.hand.filter(id => id !== chosenHand),
          discard: [...p0.discard, chosenHand],
        };
        const s1: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? afterHand : s)),
          prompts: newPrompts,
        };
        if (afterHand.discard.length === 0) return s1;
        return {
          ...s1,
          prompts: [...s1.prompts, {
            id: `cac003-discard-${seat}-v${nextBase.version}`,
            seat,
            text: 'Change of Outfit: trash 1 card from your discard pile.',
            options: [...afterHand.discard],
            payload: { kind: 'cac003ChooseDiscard', handId: chosenHand },
          }],
        };
      }

      if (kind === 'cac003ChooseDiscard') {
        // CAC-003 step 2: trash the chosen discard card, then offer the gain.
        const chosenDiscard = prompt.options[option];
        const handId = String(prompt.payload?.handId ?? '');
        const p1 = state.seats[seat];
        if (chosenDiscard === undefined || p1 === undefined || handId === '') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const handDef = cardDef(state, handId);
        const discardDef = cardDef(state, chosenDiscard);
        const combined = (handDef?.cost ?? 0) + (discardDef?.cost ?? 0);
        const removedIds = [handId, chosenDiscard];
        const afterDiscard: PlayerState = {
          ...p1,
          hand: p1.hand.filter(id => id !== chosenDiscard),
          discard: p1.discard.filter(id => id !== chosenDiscard),
        };
        const s2: GameState = {
          ...state,
          ...nextBase,
          removed: [...state.removed, ...removedIds.filter(id => !state.removed.includes(id))],
          cards: (() => {
            const cards = { ...state.cards };
            for (const id of removedIds) {
              const inst = cards[id];
              if (inst !== undefined) cards[id] = { ...inst, location: { zone: 'removed', index: 0, seat } };
            }
            return cards;
          })(),
          seats: state.seats.map(s => (s.seat === seat ? afterDiscard : s)),
          prompts: newPrompts,
        };
        const gainable = marketCardIds(s2, combined);
        if (gainable.length === 0) return s2;
        return {
          ...s2,
          prompts: [...s2.prompts, {
            id: `cac003-gain-${seat}-v${nextBase.version}`,
            seat,
            text: `Change of Outfit: gain a card from the resource area costing up to ${combined}.`,
            options: [...gainable, 'Decline'],
            payload: { kind: 'cac003ChooseGain' },
          }],
        };
      }

      if (kind === 'cac003ChooseGain') {
        // CAC-003 step 3: the chosen Resource Area card moves to the discard.
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        let s: GameState = { ...state, ...nextBase, prompts: newPrompts };
        const fromPile = Object.values(s.marketPiles).find(pile => pile.cards[0] === chosen);
        if (fromPile === undefined) return s;
        s = {
          ...s,
          marketPiles: {
            ...s.marketPiles,
            [fromPile.pileId]: { pileId: fromPile.pileId, cards: fromPile.cards.slice(1) },
          },
        };
        return gainCard(s, { seat, cardId: cardDef(s, chosen)?.id ?? '', instanceId: chosen, destination: 'discard', reason: 'ability' });
      }

      if (kind === 'cac016ChooseWeapon') {
        // CAC-016 Take Them Down!: the chosen Weapon moves from the Discard
        // Pile to the Hand; this Action leaves the Play Area for the Discard.
        const actionInstanceId = String(prompt.payload?.actionInstanceId ?? '');
        const chosenWeapon = prompt.options[option];
        if (chosenWeapon === undefined || chosenWeapon === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const p = state.seats[seat];
        if (p === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const weaponDef = cardDef(state, chosenWeapon);
        if (weaponDef === undefined || weaponDef.type !== 'weapon') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const movedCards = { ...state.cards };
        const actionInst = movedCards[actionInstanceId];
        const weaponInst = movedCards[chosenWeapon];
        if (actionInst !== undefined) {
          movedCards[actionInstanceId] = { ...actionInst, location: { zone: 'discard', index: 0, seat } };
        }
        if (weaponInst !== undefined) {
          movedCards[chosenWeapon] = { ...weaponInst, location: { zone: 'hand', index: 0, seat } };
        }
        return {
          ...state,
          ...nextBase,
          cards: movedCards,
          seats: state.seats.map(s => (s.seat === seat ? {
            ...s,
            playArea: s.playArea.filter(id => id !== actionInstanceId),
            discard: [...s.discard.filter(id => id !== chosenWeapon), actionInstanceId],
            hand: [...s.hand, chosenWeapon],
          } : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'cac014ChoosePlayer') {
        // CAC-014 Global Battle: the chosen player draws +1 card.
        const targetOpt = prompt.options[option];
        if (targetOpt === undefined || targetOpt === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const targetSeat = Number(targetOpt);
        const target = state.seats[targetSeat];
        if (target === undefined || target.dead || target.downed) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const d = drawWithReshuffle({
          deck: target.inventory,
          discard: target.discard,
          count: 1,
          rngState: state.rngState,
        });
        return {
          ...state,
          ...nextBase,
          rngState: d.rngState,
          seats: state.seats.map(s => (s.seat === targetSeat
            ? { ...s, hand: [...s.hand, ...d.hand], inventory: d.deck, discard: d.discard }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'rebeccaDiscard') {
        // RC-001 Rebecca / fr-001 Francis: discard the chosen card (options are
        // RAW ids). With more picks left the chain re-raises for the next one.
        // L2: if discarding due to card effect during turn, gain +20 gold.
        const chosenId = prompt.options[option];
        if (chosenId === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const p = state.seats[seat];
        if (p === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const remaining = Number(prompt.payload?.remaining ?? 1);
        if (chosenId === 'No Discard') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const afterDiscard: PlayerState = {
          ...p,
          hand: p.hand.filter(id => id !== chosenId),
          discard: [...p.discard, chosenId],
          turnGold: p.turnGold + rebeccaDiscardGoldBonus(state, seat),
        };
        const base = { ...state, ...nextBase, seats: state.seats.map(s => (s.seat === seat ? afterDiscard : s)), prompts: newPrompts };
        if (remaining > 1 && afterDiscard.hand.length > 0) {
          return {
            ...base,
            prompts: [...newPrompts, {
              id: `${prompt.id}:${remaining}`,
              seat,
              text: `${remaining - 1} more card${remaining - 1 === 1 ? '' : 's'} to discard.`,
              options: [...afterDiscard.hand, 'No Discard'],
              payload: { kind: 'rebeccaDiscard', remaining: String(remaining - 1) },
            }],
          };
        }
        return base;
      }

      if (kind === 'cw029TrashAmmo') {
        // CW-029 Sawed-Off Double Barrel: trash the chosen Ammunition card from
        // the play area; the weapon gains +X Damage this turn (X = its Ammo).
        const weaponInstanceId = String(prompt.payload?.weaponInstanceId ?? '');
        const chosenId = prompt.options[option];
        if (chosenId === undefined || chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const amount = cardDef(state, chosenId)?.bonuses?.ammo ?? 0;
        const p = state.seats[seat];
        if (p === undefined || amount <= 0) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? {
            ...s,
            playArea: s.playArea.filter(id => id !== chosenId),
            weaponDamageBonusById: { ...(s.weaponDamageBonusById ?? {}), [weaponInstanceId]: (s.weaponDamageBonusById?.[weaponInstanceId] ?? 0) + amount },
            usedWeaponEffectsThisTurn: [...(s.usedWeaponEffectsThisTurn ?? []), weaponInstanceId],
          } : s)),
          removed: [...state.removed, chosenId],
          prompts: newPrompts,
        };
      }

      if (kind === 'carlosSearchAmmo') {
        // FCH-001 Carlos Oliveira L2: search discard for an Ammo card to hand.
        const chosenId = prompt.options[option];
        if (chosenId === 'Decline' || chosenId === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const p = state.seats[seat];
        if (p === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s =>
            s.seat === seat ? { ...p, hand: [...p.hand, chosenId], discard: p.discard.filter(id => id !== chosenId) } : s,
          ),
          prompts: newPrompts,
          usedStartOfTurnAbilities: { ...(state.usedStartOfTurnAbilities ?? {}), searchDiscardForAmmoAtTurnStart: true },
        };
      }

      if (kind === 'giveOneCardNoChain') {
        const targetOpt = prompt.options[option];
        if (targetOpt === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const targetSeat = Number(targetOpt);
        if (Number.isNaN(targetSeat)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const target = state.seats[targetSeat];
        if (target === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const d = drawWithReshuffle({
          deck: target.inventory,
          discard: target.discard,
          count: 1,
          rngState: state.rngState,
        });
        return {
          ...state,
          ...nextBase,
          rngState: d.rngState,
          seats: state.seats.map(s =>
            s.seat === targetSeat
              ? { ...target, hand: [...target.hand, ...d.hand], inventory: d.deck, discard: d.discard }
              : s,
          ),
          prompts: newPrompts,
        };
      }

      if (kind === 'revealHandTwoTypes') {
        // PR-010 Hunk L1: option 0 reveals; 2+ different card types in hand
        // grants +10 damage this turn.
        if (option !== 0) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const types = new Set(
          player.hand.map(id => cardDef(state, id)?.type ?? 'unknown')
        );
        const bonus = types.size >= 2 ? 10 : 0;
        recordCardReveals(player.hand.map(instanceId => ({ instanceId, pile: 'hand' as const })));
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s =>
            s.seat === seat
              ? { ...player, weaponDamageBonusThisTurn: player.weaponDamageBonusThisTurn + bonus }
              : s,
          ),
          prompts: newPrompts,
          usedStartOfTurnAbilities: { ...(state.usedStartOfTurnAbilities ?? {}), revealHandForDamageIfTwoTypes: true },
        };
      }

      if (kind === 'healGreenHerb') {
              // SK-004 Medic LV.1: +10 to any heal; SK-005 Medic LV.2: may trash
              // 1 discard card when healing.
              const healEffects = activeSkillEffects(state, seat);
              const healBonus = skillHealAmountBonus(healEffects);
              const withHealPrompts = (base: readonly Prompt[]): readonly Prompt[] => {
                if (!skillHealTrashFromDiscard(healEffects) || player.discard.length === 0) return base;
                return [...base, {
                  id: `skill-heal-trash-${seat}-v${nextBase.version}`,
                  seat,
                  text: 'Medic LV.2: Trash 1 card from your Discard Pile.',
                  options: [...player.discard, 'Decline'],
                  payload: { kind: 'skillHealTrashFromDiscard' },
                }];
              };
              // CH-037 Josh Stone L1: +gold the first time he is healed this turn.
              const joshGold = ((): number => {
                if (player.healedFirstTimeThisTurn) return 0;
                const ab = seatAbilities(state, seat).find(a => a.kind === 'goldOnFirstHealThisTurn') as
                  | { amount: number }
                  | undefined;
                return ab?.amount ?? 0;
              })();
              // Alliance Partner Modification: the Green Herb heals exactly ONE
              // character. The prompt options are ordered target-major, then
              // amount, so the index decodes back into (target, amount).
              const targets: readonly ('main' | 'partner')[] =
                player.partnerInstanceId !== undefined ? ['main', 'partner'] : ['main'];
              const amounts: readonly number[] =
                player.hand.some(id => isGreenHerb(state, id)) ? [20, 60] : [20];
              const healSeat = targets[Math.floor(option / amounts.length)] ?? 'main';
              const healAmount = amounts[option % amounts.length] ?? 20;
              // SK-004 Medic LV.1 is a CHOICE ("you can Heal that amount, plus 10
              // instead"), so the bonus is NOT applied here — the base heal lands
              // and medicHealBonusChoose offers the +N afterwards.
              const healSeats = (extra?: Partial<PlayerState>): readonly PlayerState[] =>
                state.seats.map(s => {
                  if (s.seat !== seat) return s;
                  return {
                    ...s,
                    ...extra,
                    hp: healSeat === 'main'
                      ? Math.min(s.hp + healAmount, s.maxHp)
                      : s.hp,
                    ...(healSeat === 'partner' && s.partnerInstanceId !== undefined
                      ? {
                          partnerHp: Math.min(
                            (s.partnerHp ?? s.hp) + healAmount,
                            s.partnerMaxHp ?? s.maxHp,
                          ),
                        }
                      : {}),
                  };
                });
              // CS-020 Pharmacist: mark an Item heal that actually raised Health.
              const withItemHealMarker = (seats: readonly PlayerState[]): readonly PlayerState[] => {
                const after = seats.find(s => s.seat === seat);
                if (after === undefined) return seats;
                const rose = after.hp > player.hp
                  || ((after.partnerHp ?? 0) > (player.partnerHp ?? 0));
                if (!rose) return seats;
                return seats.map(s => (s.seat === seat
                  ? { ...s, b4mItemHealedTurn: state.turnNumber }
                  : s));
              };
              // CS-010 Field Medic: another Character also heals 10 — a CHOICE.
              const withFieldMedicPrompt = (base: readonly Prompt[], healedSeats: readonly PlayerState[]): readonly Prompt[] => {
                const p = b4mFieldMedicPrompt(state, healedSeats, seat, healSeat);
                return p === undefined ? base : [...base, p];
              };
              // Chain the SK-004 offer after the heal (and after SK-005's trash
              // offer). Only when the +N would actually change a Health total.
              const withMedicBonusPrompt = (base: readonly Prompt[], healedSeats: readonly PlayerState[]): readonly Prompt[] => {
                if (healBonus <= 0) return base;
                const healed = healedSeats.find(s => s.seat === seat);
                if (healed === undefined) return base;
                const wouldMatter = healSeat === 'main'
                  ? healed.hp < healed.maxHp
                  : (healed.partnerHp ?? 0) < (healed.partnerMaxHp ?? healed.maxHp);
                if (!wouldMatter) return base;
                return [...base, {
                  id: `medic-bonus-${seat}-v${state.version}`,
                  seat,
                  text: `Medic LV.1: Heal ${healBonus} more?`,
                  options: [`Heal +${healBonus}`, 'Skip'],
                  payload: { kind: 'medicHealBonusChoose', amount: String(healBonus), target: healSeat },
                }];
              };
              if (healAmount === 20) {
                const healed = withItemHealMarker(healSeats({
                  turnGold: player.turnGold + joshGold,
                  healedFirstTimeThisTurn: true,
                }));
                return {
                  ...state,
                  ...nextBase,
                  seats: healed,
                  prompts: withFieldMedicPrompt(withMedicBonusPrompt(withHealPrompts(newPrompts), healed), healed),
                };
              }
              // Heal 60 requires a second Green Herb in hand; both the played
              // herb (already in removed) and the hand herb are trashed.
              const otherHerb = player.hand.find(id => isGreenHerb(state, id));
              if (otherHerb === undefined) {
                const healed = withItemHealMarker(healSeats());
                return {
                  ...state,
                  ...nextBase,
                  seats: healed,
                  prompts: withFieldMedicPrompt(withMedicBonusPrompt(withHealPrompts(newPrompts), healed), healed),
                };
              }
              const healed = withItemHealMarker(healSeats({ hand: player.hand.filter(id => id !== otherHerb) }));
              return {
                ...state,
                ...nextBase,
                seats: healed,
                removed: [...state.removed, otherHerb],
                prompts: withFieldMedicPrompt(withMedicBonusPrompt(withHealPrompts(newPrompts), healed), healed),
              };
            }

      if (kind === 'healTarget') {
        // First Aid Spray: heal exactly ONE character to full. The options are
        // ['Heal Main', 'Heal Partner'].
        const healSeat: 'main' | 'partner' = option === 1 ? 'partner' : 'main';
        const healedSeats = state.seats.map(s => {
          if (s.seat !== seat) return s;
          const before = healSeat === 'main' ? s.hp : (s.partnerHp ?? s.hp);
          const after = healSeat === 'main' ? s.maxHp : (s.partnerMaxHp ?? s.maxHp);
          return {
            ...s,
            hp: healSeat === 'main' ? s.maxHp : s.hp,
            // CS-020 Pharmacist: an Item actually healed this turn.
            ...(after > before ? { b4mItemHealedTurn: state.turnNumber } : {}),
            ...(healSeat === 'partner' && s.partnerInstanceId !== undefined
              ? { partnerHp: s.partnerMaxHp ?? s.maxHp }
              : {}),
          };
        });
        return {
          ...state,
          ...nextBase,
          seats: healedSeats,
          // CS-010 Field Medic: another Character also heals 10 — a CHOICE.
          prompts: (() => {
            const p = b4mFieldMedicPrompt(state, healedSeats, seat, healSeat);
            return p === undefined ? newPrompts : [...newPrompts, p];
          })(),
        };
      }

      if (kind === 'fieldMedicHeal' && chosenId !== undefined) {
        // CS-010 Field Medic answer: +10 to the chosen `seat:main`/`partner`
        // target (Decline leaves every Health total untouched).
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if (chosenId === 'Decline') return cleared;
        return { ...cleared, seats: b4mFieldMedicApply(cleared.seats, chosenId) };
      }

      if (kind === 'skillHealTrashFromDiscard' && chosenId !== undefined && chosenId !== 'Decline') {
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...player, discard: player.discard.filter(id => id !== chosenId) } : s)),
          removed: [...state.removed, chosenId],
          prompts: newPrompts,
        };
      }

      if (kind === 'jillEndOfTurnKeep') {
        // ch-005q Jill L2 retention: pick one keep card per prompt (up to the
        // limit), 'None' (or limit / hand exhaustion) finalizes and re-enters
        // the end-of-turn flow, which discards the rest and draws to size.
        const keepLimit = Number(prompt.payload?.keepLimit ?? 3);
        const keptNow = [...(player.pendingKeepEndOfTurn ?? [])];
        const isNone = chosenId === 'None';
        const keepThis = isNone ? undefined : chosenId;
        const nextKept = keepThis !== undefined && !keptNow.includes(keepThis) ? [...keptNow, keepThis] : keptNow;
        const unkeptHand = player.hand.filter(id => !nextKept.includes(id));
        const carry = { ...state, seats: state.seats.map(s => (s.seat === seat ? { ...s, pendingKeepEndOfTurn: nextKept } : s)) };
        if (!isNone && nextKept.length < keepLimit && unkeptHand.length > 0) {
          return {
            ...carry,
            ...nextBase,
            prompts: [...newPrompts, {
              id: `eotKeep-${seat}-v${state.version + 1}`,
              seat,
              text: `Keep up to ${keepLimit} cards from your hand — the rest are discarded, then you draw back up to ${prompt.payload?.handSize ?? 5}.`,
              options: [...unkeptHand, 'None'],
              payload: { kind: 'jillEndOfTurnKeep', keepLimit: String(keepLimit), handSize: String(prompt.payload?.handSize ?? 5) },
            }],
          };
        }
        return applyEndOfTurn({ ...carry, prompts: newPrompts }, seat, nextBase);
      }

      if (kind === 'takeOrBottom') {
              const instanceId = prompt.payload?.instanceId as string | undefined;
              if (option === 0 && instanceId !== undefined) {
                // Token cards (Rocket Launcher Case, Gatling Gun Case): gain the
                // weapon, trash the token. The weapon instance is created on the
                // fly (token-only weapons are not registered at setup).
                const takenDef = cardDef(state, instanceId);
                const grantEffect = (takenDef?.tokenEffects ?? []).find(
                  e => e.kind === 'gainWeaponAndTrashToken'
                );
                if (grantEffect !== undefined && grantEffect.kind === 'gainWeaponAndTrashToken') {
                  const granted: GameState = {
                    ...state,
                    ...nextBase,
                    removed: [...state.removed, instanceId],
                    prompts: newPrompts,
                  };
                  return gainCard(granted, {
                    seat,
                    cardId: grantEffect.weaponCardId,
                    destination: 'discard',
                    reason: 'token',
                  });
                }
                // Unofficial Expansion: EX-001 Special Rocket Launcher Case /
                // EX-004 Ammunition Box — gain the named card, REMOVE the token
                // from the game (the printed text says remove, not trash).
                const grantCardEffect = (takenDef?.tokenEffects ?? []).find(
                  e => e.kind === 'gainCardAndRemoveToken'
                );
                if (grantCardEffect !== undefined && grantCardEffect.kind === 'gainCardAndRemoveToken') {
                  const granted: GameState = {
                    ...state,
                    ...nextBase,
                    removed: [...state.removed, instanceId],
                    prompts: newPrompts,
                  };
                  return gainCard(granted, {
                    seat,
                    cardId: grantCardEffect.cardId,
                    destination: 'discard',
                    reason: 'token',
                  });
                }
                // Unofficial Expansion: EX-003 Weapon Case — choose any weapon
                // from the Resource Area, gain it, remove the token.
                const anyWeaponEffect = (takenDef?.tokenEffects ?? []).find(
                  e => e.kind === 'gainAnyWeaponAndRemoveToken'
                );
                if (anyWeaponEffect !== undefined && anyWeaponEffect.kind === 'gainAnyWeaponAndRemoveToken') {
                  const weaponIds = marketWeaponIds(state);
                  const removedToken: GameState = {
                    ...state,
                    ...nextBase,
                    removed: [...state.removed, instanceId],
                    prompts: newPrompts,
                  };
                  if (weaponIds.length === 0) return removedToken;
                  return {
                    ...removedToken,
                    prompts: [...newPrompts, {
                      id: `weaponCase-${seat}-v${state.version}`,
                      seat,
                      text: 'Weapon Case: choose any weapon from the Resource Area.',
                      options: weaponIds,
                      payload: { kind: 'weaponCaseChooseWeapon' },
                    }],
                  };
                }
                // Yellow Herb (plusMaxHp item): attaching to the character when
                // gained via Explore — NOT to the discard pile. Raises max HP
                // immediately and owes a heal at the start of the NEXT turn.
                const herbEffect = (takenDef?.itemEffects ?? []).find(e => e.kind === 'plusMaxHp');
                if (herbEffect !== undefined && herbEffect.kind === 'plusMaxHp') {
                  return {
                    ...state,
                    ...nextBase,
                    seats: state.seats.map(s =>
                      s.seat === seat
                        ? {
                            ...player,
                            attached: [...player.attached, instanceId],
                            maxHp: player.maxHp + herbEffect.amount,
                            pendingHerbHeal: (player.pendingHerbHeal ?? 0) + herbEffect.amount,
                          }
                        : s,
                    ),
                    prompts: newPrompts,
                  };
                }
                // Nightmare: MA-070 Treasure Map — "you may attach this card to
                // your character". A CHOICE: the take lands in the discard and the
                // normal-take return below offers ma070Choose.
                // Nightmare: MA-071 Hidden Treasure / custom MA-085 Item Crate —
                // +gold +buy (+ optionally +1 Card and +1 Explore for the Crate),
                // then remove.
                const treasureEffect = (takenDef?.itemEffects ?? []).find(e => e.kind === 'gainGoldAndBuyThenRemove');
                if (treasureEffect !== undefined && treasureEffect.kind === 'gainGoldAndBuyThenRemove') {
                  let treasurePlayer = { ...player,
                    turnGold: player.turnGold + treasureEffect.gold,
                    buysLeft: player.buysLeft + treasureEffect.buys,
                    exploresLeft: player.exploresLeft + (treasureEffect.explores ?? 0),
                  };
                  let treasureRng = state.rngState;
                  if ((treasureEffect.cards ?? 0) > 0) {
                    const td = drawWithReshuffle({ deck: treasurePlayer.inventory, discard: treasurePlayer.discard, count: treasureEffect.cards ?? 0, rngState: treasureRng });
                    treasurePlayer = { ...treasurePlayer, hand: [...treasurePlayer.hand, ...td.hand], inventory: td.deck, discard: td.discard };
                    treasureRng = td.rngState;
                  }
                  return {
                    ...state,
                    ...nextBase,
                    rngState: treasureRng,
                    seats: state.seats.map(s => (s.seat === seat ? treasurePlayer : s)),
                    removed: [...state.removed, instanceId],
                    prompts: newPrompts,
                  };
                }
                // Outbreak: MA-054o Kevlar Jacket — attach to the character
                // instead of the discard pile.
                const kevlarEffect = (takenDef?.itemEffects ?? []).find(e => e.kind === 'attachAndPreventDamageByMovingToMansionBottom');
                if (kevlarEffect !== undefined && kevlarEffect.kind === 'attachAndPreventDamageByMovingToMansionBottom') {
                  return {
                    ...state,
                    ...nextBase,
                    seats: state.seats.map(s =>
                      s.seat === seat ? { ...player, attached: [...player.attached, instanceId] } : s,
                    ),
                    prompts: newPrompts,
                  };
                }
                // Outbreak: MA-055o Antivirus is resolved on reveal (see the
                // non-Infected reveal branch above), never through Take.
                const taken: GameState = {
                  ...state,
                  ...nextBase,
                  seats: state.seats.map(s =>
                    s.seat === seat ? { ...player, discard: [...player.discard, instanceId] } : s,
                  ),
                  prompts: newPrompts,
                };
                // Nightmare: MA-070 Treasure Map — the printed "you may attach
                // this card to your character" is a CHOICE, offered now that the
                // card is actually taken.
                if ((takenDef?.itemEffects ?? []).some(e => e.kind === 'attachThenRemoveForCardsAndGold')) {
                  return {
                    ...taken,
                    prompts: [...taken.prompts, {
                      id: `ma070-${seat}-${instanceId}-v${state.version}`,
                      seat,
                      text: 'Treasure Map: attach this card to your character?',
                      options: ['Attach', 'Leave in Discard'],
                      payload: { kind: 'ma070Choose', instanceId },
                    }],
                  };
                }
                return taken;
              }
              if (option === 1 && instanceId !== undefined) {
                return {
                  ...state,
                  ...nextBase,
                  mansionDeck: [...state.mansionDeck, instanceId],
                  prompts: newPrompts,
                };
              }
            }

            if (kind === 'antivirusDecrease') {
              // MA-055o Antivirus: remove `amount` Infection cards from the
              // exploring character. The cured cards go to the BOTTOM of the
              // Infection Deck (the deck is a closed system).
              const instanceId = prompt.payload?.instanceId as string | undefined;
              const takenDef = instanceId !== undefined ? cardDef(state, instanceId) : undefined;
              const eff = (takenDef?.itemEffects ?? []).find(e => e.kind === 'antivirusReduceInfectionOrRemove');
              if (option === 0 && eff !== undefined && eff.kind === 'antivirusReduceInfectionOrRemove') {
                const cards = [...(player.infectionCards ?? [])];
                const keep = Math.max(cards.length - eff.amount, 0);
                const remaining = cards.slice(0, keep);
                const cured = cards.slice(keep);
                return {
                  ...state,
                  ...nextBase,
                  seats: state.seats.map(s => (s.seat === seat ? { ...s, infectionCards: remaining } : s)),
                  ...(state.infectionDeck !== undefined ? { infectionDeck: [...state.infectionDeck, ...cured] } : {}),
                  prompts: newPrompts,
                };
              }
              return { ...state, ...nextBase, prompts: newPrompts };
            }

            if (kind === 'antivirusFate') {
              const instanceId = prompt.payload?.instanceId as string | undefined;
              if (option === 0 && instanceId !== undefined) {
                return { ...state, ...nextBase, mansionDeck: [...state.mansionDeck, instanceId], prompts: newPrompts };
              }
              if (option === 1 && instanceId !== undefined) {
                return { ...state, ...nextBase, removed: [...state.removed, instanceId], prompts: newPrompts };
              }
              return { ...state, ...nextBase, prompts: newPrompts };
            }

            if (kind === 'gainKnifeAtTurnStart') {
              // Krauser L1: the chosen option is the instance id of a market pile's
              // TOP knife card ('Decline' ends it). Gain = Resource Area -> the
              // player's Discard Pile (rules glossary), mirroring buy's bookkeeping
              // minus the Gold/Buy cost.
              const gainedId = prompt.options[option];
              if (gainedId === undefined || gainedId === 'Decline') {
                return { ...state, ...nextBase, prompts: newPrompts };
              }
              // Find the pile whose top card is the chosen knife.
              const pileEntry = Object.entries(state.marketPiles).find(
                ([, pile]) => pile.cards[0] === gainedId
              );
              if (pileEntry === undefined) {
                // Top card changed underneath us (defensive) — drop the prompt.
                return { ...state, ...nextBase, prompts: newPrompts };
              }
              const [pileId, pile] = pileEntry;
              let afterPile: GameState = {
                ...state,
                ...nextBase,
                marketPiles: {
                  ...state.marketPiles,
                  [pileId]: { pileId, cards: pile.cards.slice(1) },
                },
                prompts: newPrompts,
              };
              const knifeDef = cardDef(state, gainedId);
              afterPile = gainCard(afterPile, {
                seat,
                cardId: knifeDef?.id ?? (gainedId.split('#')[0] as string),
                instanceId: gainedId,
                destination: 'discard',
                reason: 'turnStart',
              });
              return {
                ...afterPile,
                usedStartOfTurnAbilities: { ...(afterPile.usedStartOfTurnAbilities ?? {}), gainKnifeAtTurnStart: true },
              };
            }

            if (kind === 'drawOncePerTurnIfDamaged') {
              // AW-001 Albert Wesker L0: draw +1 card from inventory.
              const chosenId = prompt.options[option];
              if (chosenId === 'Decline') {
                return { ...state, ...nextBase, prompts: newPrompts };
              }
              const d = drawWithReshuffle({
                deck: player.inventory,
                discard: player.discard,
                count: 1,
                rngState: state.rngState,
              });
              return {
                ...state,
                ...nextBase,
                rngState: d.rngState,
                seats: state.seats.map(s =>
                  s.seat === seat
                    ? { ...s, hand: [...s.hand, ...d.hand], inventory: d.deck, discard: d.discard }
                    : s
                ),
                prompts: newPrompts,
                usedStartOfTurnAbilities: { ...(state.usedStartOfTurnAbilities ?? {}), drawOncePerTurnIfDamaged: true },
              };
            }

      if (kind === 'ricardoL2') {
        // CU-001 Ricardo Irving L2: accept -> the chosen Character takes
        // `give` Damage (the reduction is already provisionally applied);
        // Decline -> the full hit lands, i.e. re-apply the reduction.
        const chosen = prompt.options[option];
        const give = Number(prompt.payload?.give ?? '0');
        const reduction = Number(prompt.payload?.reduction ?? '0');
        if (chosen === undefined || chosen === 'Decline') {
          const p = state.seats[seat];
          if (p === undefined || reduction <= 0) {
            return { ...state, ...nextBase, prompts: newPrompts };
          }
          const rawHp = applyHpLoss(characterAbilities(state, seat), p.hp, reduction, p.downed || p.dead);
          const yoko = applyYokoSubstitution({ ...state, ...nextBase }, seat, rawHp);
          return {
            ...yoko.state,
            seats: yoko.state.seats.map(s => (s.seat === seat ? { ...s, hp: yoko.hp } : s)),
            prompts: newPrompts,
          };
        }
        const targetSeat = Number(chosen);
        const target = state.seats[targetSeat];
        if (target === undefined || give <= 0) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const rawTargetHp = applyHpLoss(characterAbilities(state, targetSeat), target.hp, give, target.downed || target.dead);
        const yokoTarget = applyYokoSubstitution({ ...state, ...nextBase }, targetSeat, rawTargetHp);
        return {
          ...yokoTarget.state,
          seats: yokoTarget.state.seats.map(s => (s.seat === targetSeat ? { ...s, hp: yokoTarget.hp } : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'exchangeHandWithInventoryTop') {
        // Sheva L1: the chosen hand card swaps with the top of Inventory.
        const chosen = prompt.options[option];
        if (chosen === undefined || !player.hand.includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const top = player.inventory[0];
        if (top === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s =>
            s.seat === seat
              ? {
                  ...player,
                  hand: player.hand.map(id => (id === chosen ? top : id)),
                  inventory: [chosen, ...player.inventory.slice(1)],
                }
              : s,
          ),
          prompts: newPrompts,
        };
      }

      if (kind === 'luisSeraDiscardToInventory') {
        // Luis Sera (Nightmare) L2: move discard cards to the BOTTOM of the
        // Inventory (the draw pile's far end), any number; DONE ends the chain.
        const chosen = prompt.options[option];
        if (chosen === 'DONE' || chosen === undefined || !player.discard.includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const remaining = player.discard.filter(id => id !== chosen);
        const newPlayer = { ...player, discard: remaining, inventory: [...player.inventory, chosen] };
        let prompts = newPrompts;
        if (remaining.length > 0) {
          prompts = [
            ...prompts,
            {
              id: `${prompt.id}:t${state.log.length}`,
              seat,
              text: prompt.text,
              options: [...remaining, 'DONE'],
              payload: { kind: 'luisSeraDiscardToInventory' },
            },
          ];
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
          prompts,
        };
      }
      if (kind === 'storageBoxMoveCards') {
        // CIT-001 Storage Box: pick hand cards one at a time into storage.
        // 'Done' (or an exhausted hand) finalizes: count check -> shuffle ->
        // optional Rocket Launcher on the bottom -> arm next-turn storage draw.
        const chosen = prompt.options[option];
        if (chosen === 'Done' || chosen === undefined || !player.hand.includes(chosen)) {
          return completeStorageBox({ ...state, ...nextBase, prompts: newPrompts }, seat, newPrompts);
        }
        const storage = [...(state.storage ?? []), chosen];
        const inst = state.cards[chosen];
        const cards = inst === undefined
          ? state.cards
          : { ...state.cards, [chosen]: { ...inst, location: { zone: 'storage' as const, index: storage.length - 1 } } };
        const remaining = player.hand.filter(id => id !== chosen);
        const moved: GameState = {
          ...state,
          ...nextBase,
          storage,
          cards,
          seats: state.seats.map(s => (s.seat === seat ? { ...player, hand: remaining } : s)),
        };
        return {
          ...moved,
          prompts: [
            ...newPrompts,
            {
              id: `storageBox-${seat}-v${state.version}:${state.log.length}`,
              seat,
              text: 'Storage Box: move any number of cards from your hand into storage.',
              options: [...remaining, 'Done'],
              payload: { kind: 'storageBoxMoveCards' },
            },
          ],
        };
      }

      if (kind === 'storageDrawAllocation') {
        // CIT-001 Storage Box: the option index IS the number of cards drawn
        // from storage (options are generated in ascending order). Persist the
        // choice, then re-enter the end-of-turn flow to perform the split draw.
        const drawCount = Number(prompt.payload?.drawCount ?? 0);
        const maxFromStorage = Math.min((state.storage ?? []).length, drawCount);
        const chosenCount = Math.max(0, Math.min(option, maxFromStorage));
        const armed: GameState = {
          ...state,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, pendingStorageDrawCount: chosenCount } : s)),
          prompts: newPrompts,
        };
        return applyEndOfTurn(armed, seat, nextBase);
      }

      if (kind === 'trashFromHandAtWill') {
        // Rebecca L2: trash cards from hand, any number; DONE ends the chain.
        const chosen = prompt.options[option];
        if (chosen === 'DONE' || chosen === undefined || !player.hand.includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const remaining = player.hand.filter(id => id !== chosen);
        const newPlayer = { ...player, hand: remaining };
        let prompts = newPrompts;
        if (remaining.length > 0) {
          prompts = [
            ...prompts,
            {
              id: `${prompt.id}:t${state.log.length}`,
              seat,
              text: prompt.text,
              options: [...remaining, 'DONE'],
              payload: { kind: 'trashFromHandAtWill' },
            },
          ];
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
          removed: [...state.removed, chosen],
          prompts,
        };
      }

      // -------------------------------------------------------------------
      // Mercenaries expansion prompt resolutions
      // -------------------------------------------------------------------

      if (kind === 'hunkDamageReduction' && chosenId !== undefined) {
        // CH-045 HUNK L1: the explore held the leading character at its
        // pre-damage Health. Accept applies only the reduced loss and pays the
        // printed cost (1 'Ammo x10'); Decline applies the full loss. A lethal
        // result downs a Main, or permanently removes a leading Partner.
        const decline = chosenId === 'Decline';
        const loss = Number(prompt.payload?.loss ?? '0');
        const amount = Number(prompt.payload?.amount ?? '0');
        const partnerLead = prompt.payload?.leader === 'partner';
        const killerSeat = prompt.payload?.killerSeat !== undefined ? Number(prompt.payload.killerSeat) : undefined;
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if ((cleared.seats[seat] as PlayerState | undefined) === undefined || loss <= 0) return cleared;
        let s: GameState = cleared;
        const applied = decline ? loss : Math.max(loss - amount, 0);
        if (!decline && applied < loss) s = gainAmmoCard(s, seat, 1);
        if (applied <= 0) return s;
        return settleHeldDamageLoss(s, seat, applied, partnerLead, killerSeat);
      }

      if (kind === 'xpDamageReduction' && chosenId !== undefined) {
        // CC-003 Svetlana L1: the hit was held at pre-damage Health. Accept
        // spends 1 XP and applies the reduced loss; Decline (or no XP left at
        // resolution) applies the full loss. Lethal results settle normally.
        const decline = chosenId === 'Decline';
        const loss = Number(prompt.payload?.loss ?? '0');
        const amount = Number(prompt.payload?.amount ?? '0');
        const partnerLead = prompt.payload?.leader === 'partner';
        const killerSeat = prompt.payload?.killerSeat !== undefined ? Number(prompt.payload.killerSeat) : undefined;
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        const cur = cleared.seats[seat] as PlayerState | undefined;
        if (cur === undefined || loss <= 0) return cleared;
        const canPay = (cur.xp ?? 0) >= 1;
        const applied = decline || !canPay ? loss : Math.max(loss - amount, 0);
        const s: GameState = decline || !canPay
          ? cleared
          : {
              ...cleared,
              seats: cleared.seats.map(x => (x.seat === seat ? { ...x, xp: (x.xp ?? 0) - 1 } : x)),
            };
        if (applied <= 0) return s;
        return settleHeldDamageLoss(s, seat, applied, partnerLead, killerSeat);
      }

      if (kind === 'weskerDamageReduction' && chosenId !== undefined) {
        // CH-049 Albert Wesker L1: same hold; the reduction has no printed cost,
        // so there is nothing extra to pay on acceptance.
        const decline = chosenId === 'Decline';
        const loss = Number(prompt.payload?.loss ?? '0');
        const amount = Number(prompt.payload?.amount ?? '0');
        const partnerLead = prompt.payload?.leader === 'partner';
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if ((cleared.seats[seat] as PlayerState | undefined) === undefined || loss <= 0) return cleared;
        return settleHeldDamageLoss(cleared, seat, decline ? loss : Math.max(loss - amount, 0), partnerLead);
      }

      if (kind === 'b4mAssist' && chosenId !== undefined) {
        // Back For More ASSIST (B4M p.27): pay the printed cost, apply the
        // outcome to the parked Explore, then offer the next seat. When the
        // queue is empty the Explore is re-dispatched with any +Damage.
        const ask = state.b4mAssistAsk;
        if (ask === undefined || !ask.queue.includes(seat)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        let s: GameState = {
          ...state,
          ...nextBase,
          prompts: newPrompts.filter(p => p.payload?.kind !== 'b4mAssist'),
          b4mAssistAsk: { ...ask, queue: ask.queue.slice(ask.queue.indexOf(seat) + 1) },
        };
        const finishAssistBattle = (placement: 'top' | 'bottom'): GameState => {
          // The Infected was never drawn, so `topRevealedNoDamage` puts it on
          // top of the Mansion and `bottomRevealedIfTougher` sends it to the
          // bottom. Either way the Explore is spent and no battle happens.
          const without = s.mansionDeck.filter(id => id !== ask.infectedInstanceId);
          const deck = placement === 'top'
            ? [ask.infectedInstanceId, ...without]
            : [...without, ask.infectedInstanceId];
          return {
            ...s,
            mansionDeck: deck,
            b4mAssistAsk: undefined,
            seats: s.seats.map(x => (x.seat === ask.exploreSeat
              ? { ...x, exploresLeft: Math.max(x.exploresLeft - ask.action.exploreCount, 0), b4mAssistPending: undefined, b4mAssistBonusDamage: undefined }
              : x)),
          };
        };
        if (chosenId !== 'Decline') {
          const user = s.seats[seat];
          const assist = cardDef(s, chosenId)?.assist;
          if (user !== undefined && user.hand.includes(chosenId) && assist !== undefined && assist.when === 'infectedRevealed') {
            s = b4mPayAssistCost(s, seat, chosenId, assist.cost);
            // CS-029 Team Up: once per Round, using an Assist draws a card.
            if (b4mCampaignSkillActive(s, seat, 'b4m-cs-029')
              && s.seats[seat] !== undefined
              && s.seats[seat].b4mAssistDrawRound !== s.b4mRound?.number) {
              const p = s.seats[seat];
              if (p !== undefined) {
                const dr = drawWithReshuffle({ deck: p.inventory, discard: p.discard, count: 1, rngState: s.rngState });
                s = {
                  ...s,
                  rngState: dr.rngState,
                  seats: s.seats.map(x => (x.seat === seat
                    ? { ...x, hand: [...x.hand, ...dr.hand], inventory: dr.deck, discard: dr.discard, b4mAssistDrawRound: s.b4mRound?.number }
                    : x)),
                };
              }
            }
            if (assist.effect.kind === 'explorePlusDamage') {
              s = { ...s, b4mAssistAsk: { ...(s.b4mAssistAsk ?? ask), bonusDamage: ask.bonusDamage + assist.effect.amount } };
            } else if (assist.effect.kind === 'topRevealedNoDamage') {
              return finishAssistBattle('top');
            } else {
              // AC-003: only when the Infected is tougher than the exploring
              // Character. Otherwise the card is spent and the battle goes on.
              const infectedDef = s.cardDefs[s.cards[ask.infectedInstanceId]?.cardId ?? ''];
              const exploring = s.seats[ask.exploreSeat];
              const leader = ask.action.leader ?? (exploring?.partnerLeading === true ? 'partner' : 'main');
              const hp = leader === 'partner'
                ? (exploring?.partnerHp ?? exploring?.hp ?? 0)
                : (exploring?.hp ?? 0);
              if ((infectedDef?.hp ?? 0) > hp) return finishAssistBattle('bottom');
            }
          }
        }
        const queue = s.b4mAssistAsk?.queue ?? [];
        if (queue.length > 0) return b4mAssistPromptFor(s);
        // Every seat has answered: re-dispatch the Explore with the
        // accumulated +Damage, keeping `b4mAssistPending` armed so the window
        // does not open again.
        const bonus = s.b4mAssistAsk?.bonusDamage ?? 0;
        s = {
          ...s,
          b4mAssistAsk: undefined,
          seats: s.seats.map(x => (x.seat === ask.exploreSeat
            ? { ...x, b4mAssistBonusDamage: (x.b4mAssistBonusDamage ?? 0) + bonus }
            : x)),
        };
        return applyAction(s, ask.action);
      }

      if (kind === 'b4mGuess' && chosenId !== undefined) {
        // LO-019 Tall Oaks - Crypt: record the pre-reveal guess and re-dispatch
        // the parked Explore. The post-action check compares it with the
        // Decorations of the actual reveal.
        const ask = state.b4mGuessAsk;
        if (ask === undefined || ask.exploreSeat !== seat) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const guess = Number(chosenId);
        const s: GameState = {
          ...state,
          ...nextBase,
          prompts: newPrompts.filter(p => p.payload?.kind !== 'b4mGuess'),
          b4mGuessAsk: undefined,
          seats: state.seats.map(x => (x.seat === ask.exploreSeat ? { ...x, b4mPendingGuess: guess } : x)),
        };
        return applyAction(s, ask.action);
      }

      if (kind === 'b4mEnvKill' && chosenId !== undefined) {
        // MA-089 Environmental Kill: bottom the chosen Countdown Infected.
        if (chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return { ...b4mBottomCountdownCard(state, chosenId), ...nextBase, prompts: newPrompts };
      }

      if (kind === 'b4mLightningRod' && chosenId !== undefined) {
        // MA-096 Lightning Rod: either the turn buff or remove a Zombie.
        if (chosenId === '+1 Explore and +20 Damage') {
          return {
            ...state,
            ...nextBase,
            prompts: newPrompts,
            seats: state.seats.map(x => (x.seat === seat
              ? {
                  ...x,
                  exploresLeft: x.exploresLeft + 1,
                  weaponDamageBonusThisTurn: x.weaponDamageBonusThisTurn + 20,
                }
              : x)),
          };
        }
        let s = b4mClearCountdown(state, [chosenId]);
        s = { ...s, removed: [...s.removed, chosenId] };
        const inst = s.cards[chosenId];
        if (inst !== undefined) {
          s = { ...s, cards: { ...s.cards, [chosenId]: { ...inst, location: { zone: 'removed', index: 0 } } } };
        }
        return { ...s, ...nextBase, prompts: newPrompts };
      }

      if (kind === 'b4mRevealDirection' && chosenId !== undefined) {
        // B4M-WE-015 Anti-Materiel Rifle: record the chosen reveal edge and
        // re-dispatch the parked Explore. The marker is cleared when the
        // reveal is actually drawn, so parked follow-up windows keep it.
        const ask = state.b4mRevealDirectionAsk;
        if (ask === undefined || ask.exploreSeat !== seat) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const s: GameState = {
          ...state,
          ...nextBase,
          prompts: newPrompts.filter(p => p.payload?.kind !== 'b4mRevealDirection'),
          b4mRevealDirectionAsk: undefined,
          seats: state.seats.map(x => (x.seat === ask.exploreSeat
            ? { ...x, b4mRevealFromBottomChoice: chosenId === 'Bottom' }
            : x)),
        };
        return applyAction(s, ask.action);
      }

      if (kind === 'b4mFlashGrenade' && chosenId !== undefined) {
        // B4M-WE-021 Flash Grenades: record the choice and re-dispatch the
        // parked Explore. Accepting bottoms the Infected (the Explore notices
        // the marker when it draws it); declining lets the normal battle run.
        const ask = state.b4mFlashGrenadeAsk;
        if (ask === undefined || ask.exploreSeat !== seat) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const accept = chosenId === ask.infectedInstanceId;
        const s: GameState = {
          ...state,
          ...nextBase,
          prompts: newPrompts.filter(p => p.payload?.kind !== 'b4mFlashGrenade'),
          b4mFlashGrenadeAsk: undefined,
          seats: state.seats.map(x => (x.seat === ask.exploreSeat
            ? {
                ...x,
                b4mFlashGrenadeBottom: accept ? ask.infectedInstanceId : undefined,
                b4mFlashGrenadeSkip: accept ? undefined : true,
              }
            : x)),
        };
        const result = applyAction(s, ask.action);
        return {
          ...result,
          seats: result.seats.map(x => (x.seat === ask.exploreSeat
            ? { ...x, b4mFlashGrenadeBottom: undefined, b4mFlashGrenadeSkip: undefined }
            : x)),
        };
      }

      if (kind === 'b4mExplosive' && chosenId !== undefined) {
        // LO-004 Crash Site: pay by discarding the chosen hand card, remove an
        // Explosive from the Resource Area, then the exploring Character takes
        // 10 Damage and gets +10 Damage this turn (weaponDamageBonusThisTurn is
        // reset at the seat's next turn start). One acceptance ends the window;
        // declines just advance to the next seat.
        const ask = state.b4mExplosiveAsk;
        if (ask === undefined || !ask.queue.includes(seat)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const base: GameState = {
          ...state,
          ...nextBase,
          prompts: newPrompts.filter(p => p.payload?.kind !== 'b4mExplosive'),
          b4mExplosiveAsk: { ...ask, queue: ask.queue.slice(ask.queue.indexOf(seat) + 1) },
        };
        const done = (s: GameState): GameState => {
          const queue = s.b4mExplosiveAsk?.queue ?? [];
          if (queue.length > 0) return b4mExplosivePromptFor(s);
          return applyAction({ ...s, b4mExplosiveAsk: undefined }, ask.action);
        };
        const user = base.seats[seat];
        if (chosenId === 'Decline' || user === undefined || !user.hand.includes(chosenId)) {
          return done(base);
        }
        let s: GameState = {
          ...base,
          seats: base.seats.map(x => (x.seat === seat
            ? { ...x, hand: x.hand.filter(id => id !== chosenId), discard: [...x.discard, chosenId] }
            : x)),
          cards: base.cards[chosenId] === undefined ? base.cards : {
            ...base.cards,
            [chosenId]: { ...base.cards[chosenId]!, location: { zone: 'discard', index: user.discard.length, seat } },
          },
        };
        const explosive = b4mExplosiveInResourceArea(s);
        if (explosive !== undefined) {
          const pile = s.marketPiles[explosive.pileId];
          s = {
            ...s,
            marketPiles: pile === undefined ? s.marketPiles : {
              ...s.marketPiles,
              [explosive.pileId]: { ...pile, cards: pile.cards.filter(id => id !== explosive.instanceId) },
            },
            removed: [...s.removed, explosive.instanceId],
            supply: (s.supply ?? []).filter(id => id !== explosive.instanceId),
            cards: s.cards[explosive.instanceId] === undefined ? s.cards : {
              ...s.cards,
              [explosive.instanceId]: { ...s.cards[explosive.instanceId]!, location: { zone: 'removed', index: 0 } },
            },
          };
        }
        s = dealDamageToCharacter(s, ask.exploreSeat, 10);
        s = {
          ...s,
          seats: s.seats.map(x => (x.seat === ask.exploreSeat
            ? { ...x, weaponDamageBonusThisTurn: (x.weaponDamageBonusThisTurn ?? 0) + 10 }
            : x)),
          b4mExplosiveUsedTurn: s.turnNumber,
          b4mExplosiveAsk: undefined,
        };
        return applyAction(s, ask.action);
      }

      if (kind === 'b4mAllocation' && chosenId !== undefined) {
        // Back For More Co-Op multiple-Infected allocation (B4M p.26): store
        // the chosen Defeat set on the exploring seat and re-dispatch the
        // parked Explore. `b4mAllocationPending` keeps both the allocation
        // prompt and the Assist window from opening again for this Explore.
        const ask = state.b4mAllocationAsk;
        if (ask === undefined || ask.exploreSeat !== seat) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const choice = ask.choices.find(c => c.label === chosenId);
        const s: GameState = {
          ...state,
          ...nextBase,
          prompts: newPrompts.filter(p => p.payload?.kind !== 'b4mAllocation'),
          b4mAllocationAsk: undefined,
          seats: state.seats.map(x => (x.seat === ask.exploreSeat
            ? { ...x, b4mAllocationChoice: choice?.indices ?? [], b4mAllocationPending: true }
            : x)),
        };
        return applyAction(s, ask.action);
      }

      if (kind === 'b4mZeroWeapon' && chosenId !== undefined) {
        // MA-037CM Napad (CM): record the Weapon whose Damage drops to 0 and
        // re-dispatch the parked Explore so the Reveal effect can use it.
        const ask = state.b4mZeroWeaponAsk;
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if (ask === undefined || ask.exploreSeat !== seat || !ask.weapons.includes(chosenId)) {
          return cleared;
        }
        const s: GameState = {
          ...cleared,
          prompts: newPrompts.filter(p => p.payload?.kind !== 'b4mZeroWeapon'),
          b4mZeroWeaponAsk: undefined,
          seats: state.seats.map(x => (x.seat === ask.exploreSeat
            ? { ...x, b4mZeroWeaponChoice: chosenId }
            : x)),
        };
        return applyAction(s, ask.action);
      }

      if (kind === 'b4mCvirusTarget' && chosenId !== undefined) {
        // MA-092: record the chosen Character and re-dispatch the parked Explore.
        const ask = state.b4mCvirusAsk;
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        const targetSeat = Number(chosenId);
        if (ask === undefined || ask.exploreSeat !== seat || !ask.seats.includes(targetSeat)) {
          return cleared;
        }
        const s: GameState = {
          ...cleared,
          prompts: newPrompts.filter(p => p.payload?.kind !== 'b4mCvirusTarget'),
          b4mCvirusAsk: undefined,
          seats: state.seats.map(x => (x.seat === ask.exploreSeat
            ? { ...x, b4mCvirusTargetSeat: targetSeat }
            : x)),
        };
        return applyAction(s, ask.action);
      }

      if (kind === 'davidKnifeChoice' && chosenId !== undefined) {
        // CH-023 David King L2: move the picked Knife from the Discard Pile to the
        // Play Area (DECLINE moves nothing) and RE-DISPATCH the parked explore, so
        // the extra weapon belongs to that same combat. `davidKnifePending` stays
        // armed through the re-dispatch so the window is not offered twice.
        const ask = state.davidKnifeAsk;
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if (ask === undefined || ask.seat !== seat) return cleared;
        let s: GameState = { ...cleared, davidKnifeAsk: undefined };
        if (chosenId !== 'Decline') {
          const p = s.seats[seat] as PlayerState | undefined;
          if (p !== undefined && p.discard.includes(chosenId)) {
            const moved = { ...s.cards };
            const inst = moved[chosenId];
            if (inst !== undefined) moved[chosenId] = { ...inst, location: { zone: 'playArea', index: 0, seat } };
            s = {
              ...s,
              cards: moved,
              seats: s.seats.map(x => (x.seat === seat
                ? { ...x, discard: x.discard.filter(id => id !== chosenId), playArea: [...x.playArea, chosenId] }
                : x)),
            };
          }
        }
        return applyAction(s, ask.action);
      }

      if (kind === 'cindyFullHpDamage' && chosenId !== undefined) {
        // PR-008 Cindy Lennox L2: at full Health, +amount Damage this turn.
        const decline = chosenId === 'Decline';
        const amount = Number(prompt.payload?.amount ?? '0');
        let s: GameState = { ...state, ...nextBase, prompts: newPrompts };
        if (!decline) {
          s = {
            ...s,
            seats: s.seats.map(x => (x.seat === seat
              ? { ...x, weaponDamageBonusThisTurn: x.weaponDamageBonusThisTurn + amount }
              : x)),
            usedStartOfTurnAbilities: { ...(s.usedStartOfTurnAbilities ?? {}), fullHpDamageBonusAtTurnStart: true },
          };
        }
        return s;
      }

      if (kind === 'georgeRevealHerbs' && chosenId !== undefined) {
        // PR-003 George Hamilton L2: reveal X Herb cards from hand and draw X.
        // The label carries the player's chosen count ("Reveal 3 Herbs").
        const herbs = String(prompt.payload?.herbs ?? '').split(',').filter(Boolean);
        let s: GameState = { ...state, ...nextBase, prompts: newPrompts };
        if (chosenId !== 'Decline') {
          const m = String(chosenId).match(/[0-9]+/);
          const n = Math.min(Math.max(m === null ? 0 : parseInt(m[0], 10), 1), herbs.length);
          recordCardReveals(herbs.slice(0, n).map(instanceId => ({ instanceId, pile: 'hand' as const })));
          const cur = s.seats[seat] as PlayerState | undefined;
          if (cur !== undefined) {
            const d = drawWithReshuffle({ deck: cur.inventory, discard: cur.discard, count: n, rngState: s.rngState });
            s = {
              ...s,
              rngState: d.rngState,
              seats: s.seats.map(x => (x.seat === seat
                ? { ...x, hand: [...x.hand, ...d.hand], inventory: d.deck, discard: d.discard }
                : x)),
            };
          }
        }
        return s;
      }

      if (kind === 'georgeHerbTrash') {
        // PR-003 George Hamilton L1: the chosen Herb leaves hand for the discard;
        // Green grants +1 Action this turn, Red grants +1 Explore. Other Herbs are
        // trashed with no bonus, and Decline changes nothing.
        const decline = chosenId === 'Decline';
        let s: GameState = { ...state, ...nextBase, prompts: newPrompts };
        if (!decline && chosenId !== '') {
          const name = cardDef(s, String(chosenId))?.name ?? '';
          s = {
            ...s,
            seats: s.seats.map(x => (x.seat === seat
              ? {
                  ...x,
                  hand: x.hand.filter(id => id !== chosenId),
                  discard: [...x.discard, String(chosenId)],
                  actionsLeft: x.actionsLeft + (name.includes('Green') ? 1 : 0),
                  exploresLeft: x.exploresLeft + (name.includes('Red') ? 1 : 0),
                }
              : x)),
          };
        }
        return s;
      }

      if (kind === 'exploreChoice' && chosenId !== undefined) {
        // PR-004 Jim Chapman L1 / PR-007 Alyssa Ashcroft L1: apply the choice to
        // the pending combat, then RE-DISPATCH the parked explore so the effect
        // lands on that same fight. `exploreChoicePending` stays armed through
        // the re-dispatch so the window is not offered twice.
        const ask = state.exploreChoiceAsk;
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if (ask === undefined || ask.seat !== seat) return cleared;
        let s: GameState = { ...cleared, exploreChoiceAsk: undefined };
        const weaponId = String(prompt.payload?.instanceId ?? '');
        const decline = chosenId === 'Decline';
        if (ask.kind === 'lowOnAmmo') {
          // CE-008 Low on Ammo: record the answer for this Explore and
          // re-dispatch. Declining pays the printed Ammo and keeps the
          // Pistols; accepting pays 0 and Trashes them at end of turn.
          s = {
            ...s,
            seats: s.seats.map(x => (x.seat === seat
              ? { ...x, lowOnAmmoChoice: decline ? 'paid' : 'free' }
              : x)),
          };
        } else if (!decline && weaponId !== '') {
          const cur = s.seats[seat] as PlayerState | undefined;
          if (cur !== undefined) {
            if (ask.kind === 'alyssaPayAmmo') {
              const cost = Number(prompt.payload?.ammoCost ?? '0');
              const amount = Number(prompt.payload?.amount ?? '0');
              if (cur.turnAmmo >= cost) {
                s = {
                  ...s,
                  seats: s.seats.map(x => (x.seat === seat
                    ? {
                        ...x,
                        turnAmmo: x.turnAmmo - cost,
                        weaponDamageBonusById: { ...(x.weaponDamageBonusById ?? {}), [weaponId]: (x.weaponDamageBonusById?.[weaponId] ?? 0) + amount },
                      }
                    : x)),
                };
              }
            } else {
              // Jim's coin flip, on the seeded RNG.
              const flip = nextInt(makeRng(s.rngState), 2);
              s = { ...s, rngState: flip.rng.s };
              if (flip.value === 0) {
                // Heads: the weapon's printed damage is added again, i.e. doubled.
                const base = cardDef(s, weaponId)?.damage ?? 0;
                s = {
                  ...s,
                  seats: s.seats.map(x => (x.seat === seat
                    ? { ...x, weaponDamageBonusById: { ...(x.weaponDamageBonusById ?? {}), [weaponId]: (x.weaponDamageBonusById?.[weaponId] ?? 0) + base } }
                    : x)),
                };
              } else {
                // Tails: Jim takes the printed damage.
                const ric = applyRicardoDamage(s, seat, cur.hp, Number(prompt.payload?.amount ?? '0'));
                s = { ...ric.state, seats: ric.state.seats.map(x => (x.seat === seat ? { ...x, hp: ric.hp } : x)) };
              }
            }
          }
        }
        return applyAction(s, ask.action);
      }

      if (kind === 'ashleyExploreChoice' && chosenId !== undefined) {
        // cu-004 Ashley Graham L1: ACCEPT puts the offered Infected at the
        // bottom of the Mansion, Ashley receives the printed Damage, and the
        // parked explore is RE-DISPATCHED so the next card is revealed
        // instead. DECLINE just re-dispatches against the original card.
        // `ashleyExplorePending` stays armed through the re-dispatch.
        const ask = state.ashleyAsk;
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if (ask === undefined || ask.seat !== seat) return cleared;
        let s: GameState = { ...cleared, ashleyAsk: undefined };
        if (chosenId === 'Decline') return applyAction(s, ask.action);
        const topId = String(prompt.payload?.instanceId ?? '');
        const amount = Number(prompt.payload?.amount ?? '10');
        const topDef = topId !== '' ? cardDef(s, topId) : undefined;
        // The prompt gate means nobody acted meanwhile, so the deck is as it
        // was when the offer was raised; verify anyway and fall back to the
        // plain explore if the card is no longer there to bottom.
        if (topDef?.type !== 'infected' || !s.mansionDeck.includes(topId)) return applyAction(s, ask.action);
        const askPlayer = s.seats[seat] as PlayerState | undefined;
        const askLeader = (ask.action as { readonly leader?: 'main' | 'partner' }).leader;
        const partnerLead = askLeader === 'partner'
          || (askLeader === undefined && askPlayer?.partnerLeading === true);
        if (askPlayer === undefined) return applyAction(s, ask.action);
        // L2 (user ruling: immunity only until end of this turn): record the
        // bottomed Infected's card id against the CURRENT turn number.
        const hasL2 = leaderAbilities(s, seat, partnerLead ? 'partner' : 'main')
          .some(a => a.kind === 'ashleyImmuneToBottomedInfectedThisTurn');
        // On-reveal effects (Manny): the revealed Infected's on-reveal
        // abilities trigger UNTIL her Level 2 is unlocked. So at L1 only,
        // accepting still fires the bottomed Infected's reveal effects once
        // (mirroring the single-explore reveal block: MA-037/MA-031, then
        // the Toughness reaction, then mercenaries/nightmare/outbreak fx,
        // James Marcus, Saddler, TUA — battle-only results like HP bonuses
        // and zeroed weapons are moot because this battle is cancelled).
        // At L2 she is immune to that Infected's effects, so none of it
        // fires. Declining never reaches here: the re-dispatched explore
        // resolves the card normally, effects included.
        if (!hasL2) {
          if (topDef.id === 'ma-037') {
            for (const os of s.seats) {
              if (ashleyImmuneToInfected(s, os.seat, topDef.id)) continue;
              const neg = consumeNegateDamage(s, os.seat);
              s = neg.state;
              if (neg.negated) continue;
              s = dealRevealAoeDamage(s, os.seat, 10);
            }
          }
          if (topDef.id === 'ma-031') {
            for (const os of s.seats) {
              if (os.seat === seat || (os.hp ?? 0) < 50) continue;
              const neg = consumeNegateDamage(s, os.seat);
              s = neg.state;
              if (neg.negated) continue;
              s = dealRevealAoeDamage(s, os.seat, 40);
              // JM-001 Jake Muller L1 (a held HUNK seat never carries Jake).
              s = applyTrashTopFromDiscardOnBigHit(s, os.seat, 40);
            }
          }
          const reaction = consumeInfectedEffectReaction(s, seat);
          s = reaction.state;
          if (!reaction.negated) {
            const cur = s.seats[seat] as PlayerState | undefined;
            const askWeapons = (ask.action as { readonly weapons?: readonly string[] }).weapons ?? [];
            const r1 = applyMercenariesRevealEffects(s, {
              seat,
              revealedInstanceId: topId,
              revealedDef: topDef,
              weapons: askWeapons,
              handAfter: cur !== undefined ? cur.hand.filter(id => !askWeapons.includes(id)) : [],
              attachedInfectedCount: cur?.attached.length ?? 0,
              characterXp: cur?.xp ?? 0,
            });
            s = r1.state;
            if (r1.prompts.length > 0) s = { ...s, prompts: [...s.prompts, ...r1.prompts] };
            for (const g of r1.gains) s = gainCopy(s, g.seat, g.cardId);
            const r2 = applyNightmareRevealEffects(s, { seat, revealedInstanceId: topId, revealedDef: topDef, weapons: askWeapons });
            s = r2.state;
            if (r2.prompts.length > 0) s = { ...s, prompts: [...s.prompts, ...r2.prompts] };
            const r3 = applyOutbreakRevealEffects(s, {
              seat,
              revealedInstanceId: topId,
              revealedDef: topDef,
              weapons: askWeapons,
              attached: (s.seats[seat] as PlayerState | undefined)?.attached ?? [],
            });
            s = r3.state;
            if (r3.prompts.length > 0) s = { ...s, prompts: [...s.prompts, ...r3.prompts] };
            for (const bid of r3.movedToBottom) {
              if (!s.mansionDeck.includes(bid)) s = { ...s, mansionDeck: [...s.mansionDeck, bid] };
            }
            if ((topDef.infectedEffects ?? []).some(e => e.kind === 'onRevealChoosePlayerMustUseAllExploresNextTurn')) {
              s = {
                ...s,
                prompts: [...s.prompts, {
                  id: `james-marcus-${seat}-${topId}-v${s.version}`,
                  seat,
                  text: 'James Marcus: choose a Player. That Player must use all their Explores in their next turn.',
                  options: s.seats.filter(x => !x.dead && !x.downed).map(x => String(x.seat)),
                  payload: { kind: 'jamesMarcusChoosePlayer' },
                }],
              };
            }
            const saddlerGrant = saddlerAmmoGrantPerPlayer(topDef);
            if (saddlerGrant > 0) {
              for (const os of s.seats) {
                if (!os.dead) s = gainAmmoCard(s, os.seat, saddlerGrant);
              }
            }
            if ((topDef.infectedEffects ?? []).some(e => e.kind === 'onRevealRollD6ForEffect')) {
              const rollResult = tyrantUltimateAbyssRoll(s);
              s = { ...s, rngState: rollResult.rngState };
              if (rollResult.disabledWeaponType !== undefined) {
                s = { ...s, disabledWeaponTypesThisTurn: [...(s.disabledWeaponTypesThisTurn ?? []), rollResult.disabledWeaponType] };
              }
            }
          }
        }
        const deckWithout = s.mansionDeck.filter(id => id !== topId);
        const bottomed = sendToBottom({ deck: deckWithout }, topId);
        s = {
          ...s,
          mansionDeck: bottomed.deck,
          seats: s.seats.map(x => (x.seat === seat
            ? {
                ...x,
                ...(hasL2 ? { ashleyImmuneTo: { ...(x.ashleyImmuneTo ?? {}), [topDef.id]: s.turnNumber } } : {}),
              }
            : x)),
        };
        // The printed cost: Ashley receives `amount` Damage (settled through
        // the shared held-damage helper, so a lethal cost downs her / removes
        // a leading Partner instead of leaving her at 0 Health exploring).
        s = settleHeldDamageLoss(s, seat, amount, partnerLead);
        const afterCost = s.seats[seat] as PlayerState | undefined;
        if (afterCost === undefined || afterCost.dead || afterCost.downed
          || (partnerLead && afterCost.partnerInstanceId === undefined)) {
          return {
            ...s,
            seats: s.seats.map(x => (x.seat === seat ? { ...x, ashleyExplorePending: undefined } : x)),
          };
        }
        // If the bottomed Infected's reveal effects raised prompts for this
        // seat, the re-dispatched explore would be prompt-gated — park a
        // one-option resume prompt behind them instead (the bottoming and
        // the Damage are already settled above).
        if (s.prompts.some(p => p.seat === seat)) {
          return {
            ...s,
            ashleyAsk: { seat, action: ask.action },
            prompts: [...s.prompts, {
              id: `ashley-resume-${seat}-${topId}-v${s.version}`,
              seat,
              text: 'Ashley Graham: continue the Explore with the next card?',
              options: ['Continue'],
              payload: { kind: 'ashleyResumeExplore', instanceId: topId },
            }],
          };
        }
        return applyAction(s, ask.action);
      }

      if (kind === 'ashleyResumeExplore' && chosenId !== undefined) {
        // cu-004 Ashley L1 follow-up: the bottomed Infected's reveal effects
        // raised prompts; once they are answered, re-dispatch the parked
        // explore so the next card is revealed.
        const ask = state.ashleyAsk;
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if (ask === undefined || ask.seat !== seat) return cleared;
        if (cleared.prompts.some(p => p.seat === seat)) {
          // Answered out of order: stay parked and re-offer Continue last.
          const topId = String(prompt.payload?.instanceId ?? '');
          return {
            ...cleared,
            prompts: [...cleared.prompts, {
              id: `ashley-resume-${seat}-${topId}-v${cleared.version}`,
              seat,
              text: 'Ashley Graham: continue the Explore with the next card?',
              options: ['Continue'],
              payload: { kind: 'ashleyResumeExplore', instanceId: topId },
            }],
          };
        }
        const s: GameState = { ...cleared, ashleyAsk: undefined };
        const cur = s.seats[seat] as PlayerState | undefined;
        if (cur === undefined || cur.dead || cur.downed) {
          return {
            ...s,
            seats: s.seats.map(x => (x.seat === seat ? { ...x, ashleyExplorePending: undefined } : x)),
          };
        }
        return applyAction(s, ask.action);
      }

      if (kind === 'ashleyResoluteBottomChoice' && chosenId !== undefined) {
        // cu-005 Ashley Graham (Resolute) L2: bottom selected Infected per two revealed.
        const decline = chosenId === 'Decline';
        const maxBottom = Number(prompt.payload?.maxBottom ?? '1');
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if (decline || maxBottom <= 0) return cleared;

        let s: GameState = cleared;
        // The options are 1-indexed names; map back to the infectedEntries order.
        const selectedIndices = chosenId.split(',').map(s => parseInt(s.trim(), 10) - 1).filter(n => n >= 0);
        if (selectedIndices.length === 0) return s;

        // Need to re-detect infectedEntries from the current state (they're in the same order as the prompt options)
        // The prompt was created with infectedEntries in reveal order.
        // We'll use the same infectedEntries that were used to create the prompt.
        // Since the state may have changed, we need to find the current infected entries in the mansion.
        // For simplicity, we'll use the same logic as the explore reveal: find the infected in the mansion deck.
        // However, the prompt carries maxBottom which tells us how many can be bottomed.
        // We'll take the first N infected from the mansion deck that match the revealed ones.
        
        // Reconstruct the infected entries from the mansion deck (in reveal order)
        const infectedEntries: Array<{ id: string; def: CardDef }> = [];
        for (const id of s.mansionDeck) {
          const d = cardDef(s, id);
          if (d?.type === 'infected') infectedEntries.push({ id, def: d });
        }
        if (infectedEntries.length === 0) return s;

        const toBottom = selectedIndices
          .map(i => infectedEntries[i])
          .filter(e => e !== undefined)
          .slice(0, maxBottom);

        if (toBottom.length === 0) return s;

        let s2: GameState = s;
        for (const entry of toBottom) {
          const deckWithout = s2.mansionDeck.filter(id => id !== entry.id);
          const bottomed = sendToBottom({ deck: deckWithout }, entry.id);
          s2 = {
            ...s2,
            mansionDeck: bottomed.deck,
          };
        }
        return s2;
      }

      if (kind === 'attachFaceDownChoice') {
        // PR-006 Yoko Suzuki L1 / CH-016: the chosen hand card goes on face down;
        // whatever was attached by this effect before returns to hand.
        const decline = chosenId === 'Decline';
        let s: GameState = { ...state, ...nextBase, prompts: newPrompts };
        if (!decline && chosenId !== '') {
          const cur = s.seats[seat] as PlayerState | undefined;
          const chosen = String(chosenId);
          if (cur !== undefined && cur.hand.includes(chosen)) {
            // `attached` is SHARED with trophies/partner attachments, so the card
            // this effect attached previously is tracked by id, never by slot.
            const replaced = cur.faceDownAttachedId;
            const hand = [...cur.hand.filter(id => id !== chosen)];
            const attached = cur.attached.filter(id => id !== replaced);
            // The replaced card may already have left the attachment zone (e.g.
            // trashed at end of turn and returned to its market pile); only a
            // card that is still attached can come back to hand.
            if (replaced !== undefined && cur.attached.includes(replaced)) hand.push(replaced);
            attached.push(chosen);
            const moved = { ...s.cards };
            const inst = moved[chosen];
            if (inst !== undefined) moved[chosen] = { ...inst, location: { zone: 'attached', index: 0, seat } };
            if (replaced !== undefined) {
              const r = moved[replaced];
              if (r !== undefined) moved[replaced] = { ...r, location: { zone: 'hand', index: hand.length - 1, seat } };
            }
            s = {
              ...s,
              cards: moved,
              seats: s.seats.map(x => (x.seat === seat
                ? { ...x, hand, attached, faceDownAttachedId: chosen }
                : x)),
            };
          }
        }
        return s;
      }

      if (kind === 'alyssaNameType') {
        // PR-007 Alyssa Ashcroft L2: reveal the top of the Inventory. On the named
        // type it is drawn and grants +1 Explore this turn; otherwise it stays put.
        const decline = chosenId === 'Decline';
        let s: GameState = { ...state, ...nextBase, prompts: newPrompts };
        if (!decline) {
          const cur = s.seats[seat] as PlayerState | undefined;
          const topId = cur?.inventory[0];
          if (cur !== undefined && topId !== undefined) {
            const topDef = cardDef(s, topId);
            recordCardReveals([{ instanceId: topId, pile: 'inventory' }]);
            const match = topDef?.type === String(chosenId);
            s = {
              ...s,
              seats: s.seats.map(x => (x.seat === seat
                ? (match
                    ? { ...x, inventory: x.inventory.slice(1), hand: [...x.hand, topId], exploresLeft: x.exploresLeft + 1 }
                    : x)
                : x)),
            };
          }
        }
        return s;
      }

      if (kind === 'jimRevealAmmo') {
        // PR-004 Jim Chapman L2: pay 2 "Ammo x10" and send the revealed Infected
        // still in the Mansion to its very bottom.
        const decline = chosenId === 'Decline';
        let s: GameState = { ...state, ...nextBase, prompts: newPrompts };
        if (!decline) {
          const ids = String(prompt.payload?.ids ?? '').split(',').filter(Boolean);
          const ammo = Number(prompt.payload?.ammo ?? '0');
          if (ammo > 0) s = gainAmmoCard(s, seat, ammo);
          const stillThere = ids.filter(id => s.mansionDeck.includes(id));
          if (stillThere.length > 0) {
            const rest = s.mansionDeck.filter(id => !stillThere.includes(id));
            s = { ...s, mansionDeck: [...rest, ...stillThere] };
          }
        }
        return s;
      }

      if (kind === 'ac012Struggle' && chosenId !== undefined) {
        // AC-012 Struggle for Survival: accepting discards the card from the
        // HOLDER's hand and zeroes the attack on the TARGET seat; declining
        // applies the full loss there.
        const decline = chosenId === 'Decline';
        const loss = Number(prompt.payload?.loss ?? '0');
        const cardId = String(prompt.payload?.instanceId ?? '');
        const targetSeat = Number(prompt.payload?.targetSeat ?? seat);
        // Outbreak: the attacking seat, so a lethal hit transfers the victim's
        // best attached trophy to it (absent on older/other windows).
        const killerRaw = prompt.payload?.killerSeat;
        const killerSeat = killerRaw === undefined ? undefined : Number(killerRaw);
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if ((cleared.seats[targetSeat] as PlayerState | undefined) === undefined || loss <= 0) return cleared;
        let s: GameState = cleared;
        if (!decline && cardId !== '') {
          s = { ...s, seats: s.seats.map(x => (x.seat === seat
            ? { ...x, hand: x.hand.filter(id => id !== cardId), discard: [...x.discard, cardId] }
            : x)) };
        }
        return settleHeldDamageLoss(s, targetSeat, decline ? loss : 0, false, killerSeat);
      }

      if (kind === 'ac008BackToBack' && chosenId !== undefined) {
        // AC-008 Back to Back: accepting discards it from the HOLDER's hand and
        // lowers the attack by 20 on the TARGET seat; declining applies the
        // full loss there.
        const decline = chosenId === 'Decline';
        const loss = Number(prompt.payload?.loss ?? '0');
        const amount = Number(prompt.payload?.amount ?? '20');
        const cardId = String(prompt.payload?.instanceId ?? '');
        const targetSeat = Number(prompt.payload?.targetSeat ?? seat);
        const killerRaw = prompt.payload?.killerSeat;
        const killerSeat = killerRaw === undefined ? undefined : Number(killerRaw);
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if ((cleared.seats[targetSeat] as PlayerState | undefined) === undefined || loss <= 0) return cleared;
        let s: GameState = cleared;
        if (!decline && cardId !== '') {
          s = { ...s, seats: s.seats.map(x => (x.seat === seat
            ? { ...x, hand: x.hand.filter(id => id !== cardId), discard: [...x.discard, cardId] }
            : x)) };
        }
        return settleHeldDamageLoss(s, targetSeat, decline ? loss : Math.max(loss - amount, 0), false, killerSeat);
      }

      if (kind === 'sloughArmor' && chosenId !== undefined) {
        // IN-004 Slough Armor: accepting discards it from the attacked seat's
        // hand and reduces the hit by `amount`; declining takes the full loss.
        const decline = chosenId === 'Decline';
        const loss = Number(prompt.payload?.loss ?? '0');
        const amount = Number(prompt.payload?.amount ?? '0');
        const armorId = String(prompt.payload?.instanceId ?? '');
        // Outbreak: the attacking seat, so a lethal decline transfers the
        // victim's best attached trophy to it.
        const killerRaw = prompt.payload?.killerSeat;
        const killerSeat = killerRaw === undefined ? undefined : Number(killerRaw);
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if ((cleared.seats[seat] as PlayerState | undefined) === undefined || loss <= 0) return cleared;
        let s: GameState = cleared;
        if (!decline && armorId !== '') {
          s = {
            ...s,
            seats: s.seats.map(x => (x.seat === seat
              ? { ...x, hand: x.hand.filter(id => id !== armorId), discard: [...x.discard, armorId] }
              : x)),
          };
        }
        return settleHeldDamageLoss(s, seat, decline ? loss : Math.max(loss - amount, 0), false, killerSeat);
      }

      if (kind === 'kevlarJacket' && chosenId !== undefined) {
        // MA-054o Kevlar Jacket: accepting moves it to the bottom of the Mansion
        // and prevents the whole hit; declining applies the full loss. The
        // optional `killerSeat` (Versus attack site) rides along so a declined
        // lethal hit settles the Versus defeat / trophies exactly like the
        // other attack windows do.
        const decline = chosenId === 'Decline';
        const loss = Number(prompt.payload?.loss ?? '0');
        const jacketId = String(prompt.payload?.instanceId ?? '');
        const partnerLead = prompt.payload?.leader === 'partner';
        const killerRaw = prompt.payload?.killerSeat;
        const killerSeat = killerRaw === undefined ? undefined : Number(killerRaw);
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if ((cleared.seats[seat] as PlayerState | undefined) === undefined || loss <= 0) return cleared;
        if (decline || jacketId === '') return settleHeldDamageLoss(cleared, seat, loss, partnerLead, killerSeat);
        const s: GameState = {
          ...cleared,
          seats: cleared.seats.map(x => (x.seat === seat ? { ...x, attached: x.attached.filter(id => id !== jacketId) } : x)),
          // Move to the BOTTOM: drop any stray copy first, then append.
          mansionDeck: [...cleared.mansionDeck.filter(id => id !== jacketId), jacketId],
        };
        return settleHeldDamageLoss(s, seat, 0, partnerLead, killerSeat);
      }

      if (kind === 'chrisL1DamageReduction' && chosenId !== undefined) {
        // B4M-CH-007 Chris L1: accepting consumes the once-per-round latch and
        // pays 1 'Ammo x10'; declining applies the full loss.
        const decline = chosenId === 'Decline';
        const loss = Number(prompt.payload?.loss ?? '0');
        const amount = Number(prompt.payload?.amount ?? '0');
        const partnerLead = prompt.payload?.leader === 'partner';
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        if ((cleared.seats[seat] as PlayerState | undefined) === undefined || loss <= 0) return cleared;
        let s: GameState = cleared;
        const applied = decline ? loss : Math.max(loss - amount, 0);
        if (!decline) {
          s = markChrisL1ReductionUsed(s, seat);
          s = gainAmmoCard(s, seat, 1);
        }
        return settleHeldDamageLoss(s, seat, applied, partnerLead);
      }

      if (kind === 'jillNegateDamage') {
        // B4M-CH-005 Jill Valentine L2: Accept -> Trash the chosen hand card
        // (the Damage was never applied - the explore held the Character at
        // its pre-damage Health); Decline -> apply the held loss to the
        // CURRENT Health (the seat may have changed while the prompt was
        // open), with flipDown when the hit was lethal.
        const chosen = prompt.options[option];
        const loss = Number(prompt.payload?.loss ?? '0');
        const cleared = { ...state, ...nextBase, prompts: newPrompts };
        const cur = cleared.seats[seat];
        if (cur === undefined) return cleared;
        if (chosen === undefined || chosen === 'Decline') {
          if (cur.downed || cur.dead || cur.hp <= 0 || loss <= 0) return cleared;
          const nextHp = Math.max(cur.hp - loss, 0);
          if (nextHp > 0) {
            return {
              ...cleared,
              seats: cleared.seats.map(s => (s.seat === seat ? { ...s, hp: nextHp } : s)),
            };
          }
          let rng = makeRng(cleared.rngState);
          const rngShuffle = (items: readonly string[]): string[] => {
            const r = shuffle(rng, items);
            rng = r.rng;
            return [...r.value];
          };
          const flip = flipDown(
            {
              hp: 0,
              maxHp: cur.maxHp,
              decorations: cur.decorations,
              level: cur.level,
              downed: false,
              dead: false,
              hand: cur.hand,
              discard: cur.discard,
              inventory: cur.inventory,
            },
            rngShuffle,
          );
          return {
            ...cleared,
            rngState: rng.s,
            seats: cleared.seats.map(s => (s.seat === seat
              ? { ...s, hp: flip.hp, downed: flip.downed, dead: flip.dead, hand: flip.hand, discard: flip.discard, inventory: flip.inventory }
              : s)),
          };
        }
        if (!cur.hand.includes(chosen)) return cleared;
        return {
          ...cleared,
          seats: cleared.seats.map(s => (s.seat === seat ? { ...s, hand: s.hand.filter(id => id !== chosen) } : s)),
          removed: [...cleared.removed, chosen],
        };
      }

      if (kind === 'resuscitate') {
        // AC-050: trash the card to keep the Character at 10 HP; otherwise the
        // downed state is restored.
        const chosen = prompt.options[option];
        const targetSeat = Number(prompt.payload?.targetSeat ?? '');
        const pending = state.pendingResuscitate;
        if (pending === undefined || pending.seat !== targetSeat) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const clearPrompts = newPrompts.filter(p =>
          !(p.payload?.kind === 'resuscitate' && p.payload?.targetSeat === String(targetSeat)));
        if (chosen === undefined || chosen === 'Decline') {
          // Nobody trashed a Resuscitate: apply the down to the CURRENT state
          // (the saved Character may have kept acting while the prompt was open).
          let next: GameState = { ...state, ...nextBase, pendingResuscitate: undefined, prompts: clearPrompts };
          const current = next.seats[targetSeat];
          if (current !== undefined && !current.downed && !current.dead && current.hp > 0) {
            let rng = makeRng(next.rngState);
            const rngShuffle = (items: readonly string[]): string[] => {
              const r = shuffle(rng, items);
              rng = r.rng;
              return [...r.value];
            };
            const flip = flipDown(
              {
                hp: 0,
                maxHp: current.maxHp,
                decorations: current.decorations,
                level: current.level,
                downed: false,
                dead: false,
                hand: current.hand,
                discard: current.discard,
                inventory: current.inventory,
              },
              rngShuffle,
            );
            next = {
              ...next,
              rngState: rng.s,
              seats: next.seats.map(s => (s.seat === targetSeat
                ? { ...s, hp: flip.hp, downed: flip.downed, dead: flip.dead, hand: flip.hand, discard: flip.discard, inventory: flip.inventory }
                : s)),
            };
          }
          return next;
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, hand: s.hand.filter(id => id !== chosen), playArea: s.playArea.filter(id => id !== chosen) }
            : s)),
          removed: [...state.removed, chosen],
          pendingResuscitate: undefined,
          prompts: clearPrompts,
        };
      }

      if (kind === 'specialistActionsForBuy') {
        // CR-001 Claire Redfield L2 (SPECIALIST): at turn start, may get
        // +actions Actions and -buy Buy.
        const chosen = prompt.options[option];
        const extraActions = Number(prompt.payload?.actions ?? '0');
        const lostBuy = Number(prompt.payload?.buy ?? '0');
        if (chosen !== 'Yes') return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, actionsLeft: s.actionsLeft + extraActions, buysLeft: Math.max(s.buysLeft - lostBuy, 0) }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'claireBuyForAmmo') {
        const chosen = prompt.options[option];
        const amount = Number(prompt.payload?.amount ?? '10');
        if (chosen !== 'Yes') return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, buysLeft: Math.max(s.buysLeft - 1, 0), allWeaponsAmmoDiscountThisTurn: amount }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'jillAmmoIncrease') {
        const chosen = prompt.options[option];
        const amount = Number(prompt.payload?.amount ?? '10');
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const targetSeat = Number(chosen);
        const jillNoticed = recordTargeted(state, targetSeat, seat, 'ammoReqNextTurn');
        return {
          ...jillNoticed,
          ...nextBase,
          seats: jillNoticed.seats.map(s => (s.seat === targetSeat ? { ...s, ammoReqIncreaseNextTurn: amount } : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'rebeccaBuyRedirect') {
        const chosen = prompt.options[option];
        const boughtId = String(prompt.payload?.instanceId ?? '');
        if (chosen === undefined || chosen === 'Keep' || boughtId === '') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const targetSeat = Number(chosen);
        let s = removeInstanceEverywhere({ ...state, ...nextBase, prompts: newPrompts }, boughtId);
        s = { ...s, seats: s.seats.map(x => (x.seat === targetSeat ? { ...x, discard: [...x.discard, boughtId] } : x)) };
        return s;
      }

      if (kind === 'we046ChooseAmount') {
        const chosen = prompt.options[option];
        const weaponId = String(prompt.payload?.weaponInstanceId ?? '');
        const perXp = Number(prompt.payload?.perXp ?? '10');
        const amount = Number(chosen);
        if (chosen === undefined || weaponId === '' || !Number.isFinite(amount) || amount < 1) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? {
                ...s,
                xp: Math.max((s.xp ?? 0) - amount, 0),
                weaponDamageBonusById: { ...(s.weaponDamageBonusById ?? {}), [weaponId]: (s.weaponDamageBonusById?.[weaponId] ?? 0) + perXp * amount },
                usedWeaponEffectsThisTurn: [...(s.usedWeaponEffectsThisTurn ?? []), weaponId],
              }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'ma073ChoosePlayer') {
        const chosen = prompt.options[option];
        const count = Number(prompt.payload?.count ?? '1');
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        return gainAmmoCard({ ...state, ...nextBase, prompts: newPrompts }, Number(chosen), count);
      }

      if (kind === 'ma074ChoosePlayer') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const targetSeat = Number(chosen);
        const target = state.seats[targetSeat];
        if (target === undefined || target.hand.length === 0) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `${prompt.id}:card`,
            seat: targetSeat,
            text: 'Trash 1 card from your Hand and replace it with 1 "Ammo x10".',
            options: [...target.hand],
            payload: { kind: 'ma074ChooseHandCard', targetSeat: String(targetSeat) },
          }],
        };
      }

      if (kind === 'ma074ChooseHandCard') {
        const chosen = prompt.options[option];
        const targetSeat = Number(prompt.payload?.targetSeat ?? '');
        if (chosen === undefined || !state.seats[targetSeat]?.hand.includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        let s: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === targetSeat ? { ...x, hand: x.hand.filter(id => id !== chosen) } : x)),
          removed: [...state.removed, chosen],
          prompts: newPrompts,
        };
        s = gainAmmoCard(s, targetSeat, 1, 'hand');
        return s;
      }

      if (kind === 'ma076RemoveSkillXp') {
        const chosen = prompt.options[option];
        const amount = Number(prompt.payload?.amount ?? '1');
        const inst = chosen === undefined ? undefined : state.cards[chosen];
        if (chosen === undefined || inst === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          cards: { ...state.cards, [chosen]: { ...inst, xp: Math.max((inst.xp ?? 0) - amount, 0) } },
          prompts: newPrompts,
        };
      }

      if (kind === 'ma080ChooseCard') {
        const chosen = prompt.options[option];
        const targets = String(prompt.payload?.targets ?? '');
        const count = Number(prompt.payload?.count ?? '2');
        const cards = String(prompt.payload?.cards ?? '');
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        // The outcome may have moved the discard to the Inventory since the
        // prompt was created (e.g. the exploring Character was Downed by this
        // Infected's attack). Only cards still in the Discard Pile are movable.
        const liveDiscard = player.discard;
        const accumulated = cards.split(',').filter(Boolean).filter(id => liveDiscard.includes(id));
        const targetPrompt = (live: readonly string[]): Prompt => ({
          id: `${prompt.id}:target`,
          seat,
          text: 'Choose the Player with the highest Decorations to receive the moved cards.',
          options: targets.split(',').filter(Boolean),
          payload: { kind: 'ma080ChooseTarget', cards: live.join(',') },
        });
        if (chosen === 'DONE' || !liveDiscard.includes(chosen)) {
          if (accumulated.length === 0) return { ...state, ...nextBase, prompts: newPrompts };
          return { ...state, ...nextBase, prompts: [...newPrompts, targetPrompt(accumulated)] };
        }
        const newCards = [...accumulated, chosen];
        const remaining = liveDiscard.filter(id => !newCards.includes(id));
        if (newCards.length >= count || remaining.length === 0) {
          return { ...state, ...nextBase, prompts: [...newPrompts, targetPrompt(newCards)] };
        }
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `${prompt.id}:c${newCards.length}`,
            seat,
            text: prompt.text,
            options: [...remaining, 'DONE'],
            payload: { kind: 'ma080ChooseCard', targets, count: String(count), cards: newCards.join(',') },
          }],
        };
      }

      if (kind === 'ma080ChooseTarget') {
        const chosen = prompt.options[option];
        const cards = String(prompt.payload?.cards ?? '').split(',').filter(Boolean)
          .filter(id => state.seats[seat]?.discard.includes(id));
        if (chosen === undefined || cards.length === 0) return { ...state, ...nextBase, prompts: newPrompts };
        const targetSeat = Number(chosen);
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => {
            if (s.seat === seat) return { ...s, discard: s.discard.filter(id => !cards.includes(id)) };
            if (s.seat === targetSeat) return { ...s, discard: [...s.discard, ...cards] };
            return s;
          }),
          prompts: newPrompts,
        };
      }

      if (kind === 'ma086PassCard') {
        const chosen = prompt.options[option];
        const targetSeat = Number(prompt.payload?.targetSeat ?? '');
        if (chosen === undefined || !player.hand.includes(chosen)) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => {
            if (s.seat === seat) return { ...s, hand: s.hand.filter(id => id !== chosen) };
            if (s.seat === targetSeat) return { ...s, hand: [...s.hand, chosen] };
            return s;
          }),
          prompts: newPrompts,
        };
      }

      if (kind === 'ma089RemovePileTop') {
        const chosen = prompt.options[option];
        const pile = chosen === undefined ? undefined : state.marketPiles[chosen];
        const top = pile?.cards[0];
        if (pile === undefined || top === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          marketPiles: { ...state.marketPiles, [chosen as string]: { ...pile, cards: pile.cards.slice(1) } },
          removed: [...state.removed, top],
          // Explicit removal by MA-089's effect: exempt from trash-to-pile.
          explicitlyRemovedIds: [...(state.explicitlyRemovedIds ?? []), top],
          prompts: newPrompts,
        };
      }

      if (kind === 'ma092ChooseCard') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        return gainCopy({ ...state, ...nextBase, prompts: newPrompts }, seat, chosen);
      }

      if (kind === 'ma088ChooseCard') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed).map(s => String(s.seat));
        if (others.length === 0) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `${prompt.id}:target`,
            seat,
            text: "Choose an opponent's Discard Pile.",
            options: others,
            payload: { kind: 'ma088ChooseTarget', cardId: chosen },
          }],
        };
      }

      if (kind === 'ma088ChooseTarget') {
        const chosen = prompt.options[option];
        const cardId = String(prompt.payload?.cardId ?? '');
        if (chosen === undefined || cardId === '') return { ...state, ...nextBase, prompts: newPrompts };
        const targetSeat = Number(chosen);
        const pileEntry = Object.entries(state.marketPiles).find(([, p]) => p.cards[0] === cardId);
        if (pileEntry === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const [pileId, pile] = pileEntry;
        return {
          ...state,
          ...nextBase,
          marketPiles: { ...state.marketPiles, [pileId]: { ...pile, cards: pile.cards.slice(1) } },
          seats: state.seats.map(s => (s.seat === targetSeat ? { ...s, discard: [...s.discard, cardId] } : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'ma094ChooseCard') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const owner = ownerSeatOf(state, chosen);
        if (owner === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === owner ? { ...s, discard: s.discard.filter(id => id !== chosen) } : s)),
          removed: [...state.removed, chosen],
          prompts: newPrompts,
        };
      }

      if (kind === 'ma096ChooseSeat') {
        const chosen = prompt.options[option];
        const amount = Number(prompt.payload?.amount ?? '20');
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        return dealDamageToCharacter({ ...state, ...nextBase, prompts: newPrompts }, Number(chosen), amount);
      }

      if (kind === 'ma098ChooseCard') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed).map(s => String(s.seat));
        if (others.length === 0) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `${prompt.id}:target`,
            seat,
            text: "Choose another Player's Discard Pile.",
            options: others,
            payload: { kind: 'ma098ChooseTarget', cardId: chosen },
          }],
        };
      }

      if (kind === 'ma098ChooseTarget') {
        const chosen = prompt.options[option];
        const cardId = String(prompt.payload?.cardId ?? '');
        if (chosen === undefined || cardId === '') return { ...state, ...nextBase, prompts: newPrompts };
        const targetSeat = Number(chosen);
        // Another prompt from the same explore may already have moved this
        // card; moving it again would duplicate it into the target's discard.
        const ma098Source = state.seats[seat];
        if (ma098Source === undefined || (!ma098Source.hand.includes(cardId) && !ma098Source.discard.includes(cardId))) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => {
            if (s.seat === seat) return { ...s, hand: s.hand.filter(id => id !== cardId), discard: s.discard.filter(id => id !== cardId) };
            if (s.seat === targetSeat) return { ...s, discard: [...s.discard, cardId] };
            return s;
          }),
          prompts: newPrompts,
        };
      }

      if (kind === 'ma090ChooseWeapon') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, playArea: s.playArea.filter(id => id !== chosen) } : s)),
          removed: [...state.removed, chosen],
          prompts: newPrompts,
        };
      }

      if (kind === 'b4mUstanakCage') {
        // MA-048 Ustanak (Cage): the first queued Player to Trash an ASSIST
        // card cancels the Weapon lock for the randomly chosen target.
        const chosen = prompt.options[option];
        const targetSeat = Number(prompt.payload?.targetSeat ?? -1);
        const queue = String(prompt.payload?.queue ?? '')
          .split(',')
          .map(n => Number(n))
          .filter(n => Number.isFinite(n));
        const isAssist = (id: string): boolean =>
          state.cardDefs[state.cards[id]?.cardId ?? '']?.assist !== undefined;
        if (chosen !== undefined && chosen !== 'Decline'
          && player.hand.includes(chosen) && isAssist(chosen)) {
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => {
              let nextSeat = s;
              if (s.seat === seat) nextSeat = { ...nextSeat, hand: nextSeat.hand.filter(id => id !== chosen) };
              if (s.seat === targetSeat) nextSeat = { ...nextSeat, b4mNoWeaponCardsNextTurn: undefined };
              return nextSeat;
            }),
            removed: [...state.removed, chosen],
            prompts: newPrompts,
          };
        }
        // Declined: offer the next Player in the queue who still holds an
        // ASSIST card. With nobody left the lock stands.
        const rest = queue.filter(q => q !== seat);
        for (const nextSeat of rest) {
          const holder = state.seats[nextSeat];
          if (holder === undefined || holder.dead) continue;
          const assistIds = holder.hand.filter(isAssist);
          if (assistIds.length === 0) continue;
          return {
            ...state,
            ...nextBase,
            prompts: [...newPrompts, {
              id: `b4m-cage-${nextSeat}-v${state.version + 1}`,
              seat: nextSeat,
              text: 'Ustanak (Cage) was not Defeated: a random Player cannot play Weapon cards during their next turn. Trash a card with ASSIST to prevent this?',
              options: [...assistIds, 'Decline'],
              payload: { kind: 'b4mUstanakCage', targetSeat: String(targetSeat), queue: rest.join(',') },
            }],
          };
        }
        return { ...state, ...nextBase, prompts: newPrompts };
      }

      if (kind === 'chrisTrashDiscardOrHand') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        if (!player.discard.includes(chosen) && !player.hand.includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, discard: s.discard.filter(id => id !== chosen), hand: s.hand.filter(id => id !== chosen) }
            : s)),
          removed: [...state.removed, chosen],
          prompts: newPrompts,
        };
      }

      if (kind === 'we044ChooseCard') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const others = state.seats.filter(s => s.seat !== seat && !s.dead && !s.downed).map(s => String(s.seat));
        if (others.length === 0) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `${prompt.id}:target`,
            seat,
            text: "Choose another Player's Discard Pile.",
            options: others,
            payload: { kind: 'we044ChooseTarget', cardId: chosen },
          }],
        };
      }

      if (kind === 'we044ChooseTarget') {
        const chosen = prompt.options[option];
        const cardId = String(prompt.payload?.cardId ?? '');
        if (chosen === undefined || cardId === '') return { ...state, ...nextBase, prompts: newPrompts };
        const targetSeat = Number(chosen);
        // Another prompt from the same explore (e.g. MA-098) may already have
        // moved this card. Moving it again would duplicate it into the target's
        // discard, so verify it is still in the source seat's zones.
        const source = state.seats[seat];
        if (source === undefined || (!source.hand.includes(cardId) && !source.discard.includes(cardId))) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => {
            if (s.seat === seat) return { ...s, hand: s.hand.filter(id => id !== cardId), discard: s.discard.filter(id => id !== cardId) };
            if (s.seat === targetSeat) return { ...s, discard: [...s.discard, cardId] };
            return s;
          }),
          prompts: newPrompts,
        };
      }

      if (kind === 'we050Choose') {
        const chosen = prompt.options[option];
        const amount = Number(prompt.payload?.amount ?? '10');
        const weaponId = String(prompt.payload?.weaponInstanceId ?? '');
        if (chosen !== 'Yes' || weaponId === '') return { ...state, ...nextBase, prompts: newPrompts };
        // The prompt can resolve after the seat's turn ended (or after the
        // Weapon changed hands). Grant the Gold either way, but only schedule
        // the end-of-turn trash while the seat still owns the card — otherwise
        // the stale id would be trashed from another seat's zones.
        const seatPlayer = state.seats[seat];
        const ownsWeapon = seatPlayer !== undefined && [
          seatPlayer.hand,
          seatPlayer.inventory,
          seatPlayer.discard,
          seatPlayer.playArea,
          seatPlayer.attached,
          seatPlayer.partnerAttached ?? [],
        ].some(zone => zone.includes(weaponId));
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? {
                ...s,
                turnGold: s.turnGold + amount,
                ...(ownsWeapon
                  ? { trashAtEndOfTurn: [...(s.trashAtEndOfTurn ?? []), weaponId] }
                  : {}),
              }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'am006Choose') {
        const chosen = prompt.options[option];
        const ammoId = String(prompt.payload?.ammoInstanceId ?? '');
        const seatPlayer = state.seats[seat] as PlayerState;
        if (chosen !== 'Yes' || ammoId === '' || !seatPlayer.playArea.includes(ammoId)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        let s: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === seat
            ? { ...x, playArea: x.playArea.filter(id => id !== ammoId), ammoX10UpgradeUsedThisTurn: true }
            : x)),
          removed: [...state.removed, ammoId],
          prompts: newPrompts,
        };
        s = gainAmmoCard(s, seat, 1, 'discard', 30);
        return s;
      }

      if (kind === 'am007Choose' || kind === 'cw025Choose') {
        // AM-007 Ammo x30 / CW-025 Elephant Killer: the player chooses whether
        // the card goes to the top of the Inventory. Declining leaves it in the
        // Play Area (it is then discarded with the rest of the unused cards).
        const chosen = prompt.options[option];
        const instanceId = String(prompt.payload?.ammoInstanceId ?? prompt.payload?.weaponInstanceId ?? '');
        let base: GameState = { ...state, ...nextBase, prompts: newPrompts };
        base = applyRecallAnswer(base, seat, instanceId, chosen === 'Move to Inventory');
        // Another copy still waiting? Ask again rather than silently moving it.
        const nextPrompt = recycleAmmoPrompt(base, seat) ?? recycleWeaponPrompt(base, seat);
        if (nextPrompt !== undefined) {
          return { ...base, prompts: [...base.prompts, nextPrompt] };
        }
        return applyEndOfTurn(base, seat, { version: nextBase.version, log: nextBase.log });
      }

      if (kind === 'cac004Choose') {
        // CAC-004 Resupply: move the already-gained Item from the discard to the
        // Hand, or leave it. The offer is consumed either way (gainCard clears
        // nextItemToHand when it raises the prompt).
        const chosen = prompt.options[option];
        const ids = String(prompt.payload?.instanceIds ?? '').split(',').filter(x => x !== '');
        const base: GameState = { ...state, ...nextBase, prompts: newPrompts };
        if (chosen !== 'Put in Hand' || ids.length === 0) return base;
        const moved = { ...base.cards };
        for (const id of ids) {
          const inst = moved[id];
          if (inst !== undefined) moved[id] = { ...inst, location: { zone: 'hand', index: 0, seat } };
        }
        return {
          ...base,
          cards: moved,
          seats: base.seats.map(p => (p.seat === seat
            ? { ...p, discard: p.discard.filter(id => !ids.includes(id)), hand: [...p.hand, ...ids] }
            : p)),
        };
      }

      if (kind === 'loc014Choose') {
        // loc-014 Terrace: "you may play it". Answering yes arms the free play,
        // which the applyAction wrapper performs. Declining returns the card to
        // the discard — its normal buy destination.
        const chosen = prompt.options[option];
        const instanceId = String(prompt.payload?.instanceId ?? '');
        const base: GameState = { ...state, ...nextBase, prompts: newPrompts };
        const seatPlayer = instanceId === '' ? undefined : base.seats[seat];
        if (seatPlayer === undefined) return base;
        if (chosen === 'Play it') {
          return {
            ...base,
            seats: base.seats.map(x => (x.seat === seat
              ? { ...x, pendingFreeActionInstanceId: instanceId }
              : x)),
          };
        }
        if (!seatPlayer.hand.includes(instanceId)) return base;
        const inst = base.cards[instanceId];
        return {
          ...base,
          cards: inst === undefined
            ? base.cards
            : { ...base.cards, [instanceId]: { ...inst, location: { zone: 'discard', index: 0, seat } } },
          seats: base.seats.map(x => (x.seat === seat
            ? { ...x, hand: x.hand.filter(id => id !== instanceId), discard: [...x.discard, instanceId] }
            : x)),
        };
      }

      if (kind === 'ah001Choose') {
        // AH-001 Abandon All Hope: move the Boss into the top 10 of the Mansion.
        // `insertAt` SPLICES IN A COPY, so drop the existing occurrence first —
        // the Boss is already in the deck from the normal not-defeated
        // disposition, and leaving it would duplicate the instance.
        const chosen = prompt.options[option];
        const instanceId = String(prompt.payload?.instanceId ?? '');
        const base: GameState = { ...state, ...nextBase, prompts: newPrompts };
        if (chosen !== 'Shuffle to top 10' || instanceId === '' || !base.mansionDeck.includes(instanceId)) {
          return base;
        }
        const inserted = insertAt({ deck: base.mansionDeck.filter(id => id !== instanceId) }, instanceId, 10);
        return { ...base, mansionDeck: inserted.deck };
      }

      if (kind === 'chrisL2TopChoose') {
        // B4M-CH-008 Chris L2: move the not-defeated Infected to the TOP of the
        // Mansion. `insertAt` splices in a copy, so drop the existing occurrence
        // first — the normal disposition already put the card in the deck.
        const chosen = prompt.options[option];
        const instanceId = String(prompt.payload?.instanceId ?? '');
        const base: GameState = { ...state, ...nextBase, prompts: newPrompts };
        if (chosen !== 'Put on top' || instanceId === '' || !base.mansionDeck.includes(instanceId)) {
          return base;
        }
        const inserted = insertAt({ deck: base.mansionDeck.filter(id => id !== instanceId) }, instanceId, 1);
        return { ...base, mansionDeck: inserted.deck };
      }

      if (kind === 'ma070Choose') {
        // MA-070 Treasure Map: attach the taken card to the character, or leave
        // it in the discard.
        const chosen = prompt.options[option];
        const instanceId = String(prompt.payload?.instanceId ?? '');
        const base: GameState = { ...state, ...nextBase, prompts: newPrompts };
        const seatPlayer = base.seats[seat];
        if (chosen !== 'Attach' || instanceId === '' || seatPlayer === undefined
          || !seatPlayer.discard.includes(instanceId)) {
          return base;
        }
        const inst = base.cards[instanceId];
        return {
          ...base,
          cards: inst === undefined
            ? base.cards
            : { ...base.cards, [instanceId]: { ...inst, location: { zone: 'attached', index: 0, seat } } },
          seats: base.seats.map(x => (x.seat === seat
            ? { ...x, discard: x.discard.filter(id => id !== instanceId), attached: [...x.attached, instanceId] }
            : x)),
        };
      }

      if (kind === 'medicHealBonusChoose') {
        // SK-004 Medic LV.1: apply the offered +N on top of the base heal. The
        // heal's own side effects (SK-005's trash, Josh's gold, the first-heal
        // tracker) already fired, so this only moves Health.
        const chosen = prompt.options[option];
        const amount = Number(prompt.payload?.amount ?? '0');
        const target = prompt.payload?.target === 'partner' ? 'partner' as const : 'main' as const;
        const base: GameState = { ...state, ...nextBase, prompts: newPrompts };
        if (chosen === undefined || chosen === 'Skip' || amount <= 0) return base;
        return {
          ...base,
          seats: base.seats.map(x => (x.seat !== seat
            ? x
            : target === 'main'
              ? { ...x, hp: Math.min(x.hp + amount, x.maxHp) }
              : { ...x, partnerHp: Math.min((x.partnerHp ?? x.hp) + amount, x.partnerMaxHp ?? x.maxHp) })),
        };
      }

      if (kind === 'ac043ChoosePlayer') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const targetSeat = Number(chosen);
        const target = state.seats[targetSeat];
        const weapons = (target?.hand ?? []).filter(id => cardDef(state, id)?.type === 'weapon');
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `${prompt.id}:weapon`,
            seat,
            text: `Choose a Weapon from ${target?.name ?? 'that Player'}'s Hand to Discard.`,
            options: [...weapons, 'None'],
            payload: { kind: 'ac043ChooseWeapon', targetSeat: String(targetSeat) },
          }],
        };
      }

      if (kind === 'ac043ChooseWeapon') {
        const chosen = prompt.options[option];
        const targetSeat = Number(prompt.payload?.targetSeat ?? '');
        if (chosen === undefined || chosen === 'None') return { ...state, ...nextBase, prompts: newPrompts };
        if (!(state.seats[targetSeat]?.hand ?? []).includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const def = cardDef(state, chosen);
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => {
            if (s.seat === targetSeat) return { ...s, hand: s.hand.filter(id => id !== chosen), discard: [...s.discard, chosen] };
            if (s.seat === seat) return { ...s, weaponDamageBonusThisTurn: s.weaponDamageBonusThisTurn + (def?.damage ?? 0) };
            return s;
          }),
          prompts: newPrompts,
        };
      }

      // --- Nightmare: WE-036 Single Shot Rifle w/Scope ---
      // The exploring player chose a target; that player now discards a card.
      if (kind === 'we036ChoosePlayer') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const targetSeat = Number(chosen);
        const target = state.seats[targetSeat];
        if (target === undefined || target.hand.length === 0) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `${prompt.id}:discard`,
            seat: targetSeat,
            text: 'Single Shot Rifle w/Scope: discard a card from your hand.',
            options: [...target.hand],
            payload: { kind: 'we036Discard' },
          }],
        };
      }

      if (kind === 'we036Discard' || kind === 'we037Discard') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        if (!player.hand.includes(chosen)) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, hand: s.hand.filter(id => id !== chosen), discard: [...s.discard, chosen] }
            : s)),
          prompts: newPrompts,
        };
      }

      // --- Nightmare: MA-057 Jack Krauser — gain the top card from a pile. ---
      if (kind === 'ma057ChoosePile') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const pile = state.marketPiles[chosen];
        const top = pile?.cards[0];
        if (pile === undefined || top === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const topDef = cardDef(state, top);
        const s: GameState = {
          ...state,
          ...nextBase,
          marketPiles: { ...state.marketPiles, [chosen]: { ...pile, cards: pile.cards.slice(1) } },
        };
        return gainCard({ ...s, prompts: newPrompts }, {
          seat,
          cardId: topDef?.id ?? (top.split('#')[0] as string),
          instanceId: top,
          destination: 'discard',
          reason: 'explore',
        });
      }

      // --- Nightmare: CH-040 Mysterious Mask L1 / CH-042 Leon L1 ---
      if (kind === 'maskTrashDiscard') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, discard: s.discard.filter(id => id !== chosen) } : s)),
          removed: [...state.removed, chosen],
          prompts: newPrompts,
        };
      }

      if (kind === 'leonTrashForGain') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const def = cardDef(state, chosen);
        const maxCost = (def?.cost ?? 0) + 20;
        const s: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === seat ? { ...x, discard: x.discard.filter(id => id !== chosen) } : x)),
          removed: [...state.removed, chosen],
        };
        const candidates = Object.values(s.marketPiles)
          .map(p => p.cards[0])
          .filter((id): id is string => id !== undefined)
          .filter(id => (cardDef(s, id)?.cost ?? 0) <= maxCost);
        if (candidates.length === 0) return { ...s, prompts: newPrompts };
        return {
          ...s,
          prompts: [...newPrompts, {
            id: `${prompt.id}:gain`,
            seat,
            text: `Leon: gain a card costing up to ${maxCost}.`,
            options: [...candidates, 'Decline'],
            payload: { kind: 'leonGainCard' },
          }],
        };
      }

      if (kind === 'leonGainCard') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const pileEntry = Object.entries(state.marketPiles).find(([, p]) => p.cards[0] === chosen);
        if (pileEntry === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const [pileId, pile] = pileEntry;
        const s: GameState = {
          ...state,
          marketPiles: { ...state.marketPiles, [pileId]: { ...pile, cards: pile.cards.slice(1) } },
        };
        return gainCard({ ...s, ...nextBase, prompts: newPrompts }, {
          seat,
          cardId: cardDef(state, chosen)?.id ?? (chosen.split('#')[0] as string),
          instanceId: chosen,
          destination: 'discard',
          reason: 'ability',
        });
      }

      if (kind === 'maskDiscardActionForCards') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const discarded: PlayerState = { ...player, hand: player.hand.filter(id => id !== chosen), discard: [...player.discard, chosen] };
        const d = drawWithReshuffle({ deck: discarded.inventory, discard: discarded.discard, count: 2, rngState: state.rngState });
        return {
          ...state,
          ...nextBase,
          rngState: d.rngState,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...discarded, hand: [...discarded.hand, ...d.hand], inventory: d.deck, discard: d.discard }
            : s)),
          prompts: newPrompts,
        };
      }

      // --- Nightmare: CH-036 Luis Sera L1 / CH-041 Wesker L1 / CH-035 Sergei L1 ---
      if (kind === 'luisPlusOneCard') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'No') return { ...state, ...nextBase, prompts: newPrompts };
        const d = drawWithReshuffle({ deck: player.inventory, discard: player.discard, count: 1, rngState: state.rngState });
        const drawn: PlayerState = { ...player, hand: [...player.hand, ...d.hand], inventory: d.deck, discard: d.discard };
        // "discard one card if you have 10 or fewer cards in your discard pile"
        if (drawn.discard.length <= 10 && drawn.hand.length > 0) {
          return {
            ...state,
            ...nextBase,
            rngState: d.rngState,
            seats: state.seats.map(s => (s.seat === seat ? drawn : s)),
            prompts: [...newPrompts, {
              id: `${prompt.id}:discard`,
              seat,
              text: 'Luis Sera: discard one card.',
              options: [...drawn.hand],
              payload: { kind: 'luisDiscardOne' },
            }],
          };
        }
        return {
          ...state,
          ...nextBase,
          rngState: d.rngState,
          seats: state.seats.map(s => (s.seat === seat ? drawn : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'luisDiscardOne') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        if (!player.hand.includes(chosen)) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, hand: s.hand.filter(id => id !== chosen), discard: [...s.discard, chosen] }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'weskerPlusOneCard') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'No') return { ...state, ...nextBase, prompts: newPrompts };
        const d = drawWithReshuffle({ deck: player.inventory, discard: player.discard, count: 1, rngState: state.rngState });
        return {
          ...state,
          ...nextBase,
          rngState: d.rngState,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, hand: [...s.hand, ...d.hand], inventory: d.deck, discard: d.discard }
            : s)),
          prompts: newPrompts,
        };
      }
      
      // RC-001 Rebecca (1/1) / fr-001 Francis L2 (2/2): at turn start, may draw
      // N then discard N. The discard options are RAW instance ids (the old
      // 'Name (id)' display strings never matched the hand ids, so the discard
      // silently did nothing); 'No Discard' ends the chain early.
      if (kind === 'rebeccaTurnStartDrawAndDiscard') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Pass') return { ...state, ...nextBase, prompts: newPrompts };
        const drawN = Number(prompt.payload?.draw ?? 1);
        const discardN = Number(prompt.payload?.discard ?? 1);
        const d = drawWithReshuffle({ deck: player.inventory, discard: player.discard, count: drawN, rngState: state.rngState });
        const drawnPlayer: PlayerState = { ...player, hand: [...player.hand, ...d.hand], inventory: d.deck, discard: d.discard };
        const flag = { ...(state.usedStartOfTurnAbilities ?? {}), turnStartDrawThenDiscardCard: true };
        if (drawnPlayer.hand.length === 0) {
          return {
            ...state,
            ...nextBase,
            rngState: d.rngState,
            seats: state.seats.map(s => (s.seat === seat ? drawnPlayer : s)),
            prompts: newPrompts,
            usedStartOfTurnAbilities: flag,
          };
        }
        return {
          ...state,
          ...nextBase,
          rngState: d.rngState,
          seats: state.seats.map(s => (s.seat === seat ? drawnPlayer : s)),
          usedStartOfTurnAbilities: flag,
          prompts: [...newPrompts, {
            id: `${prompt.id}:discard`,
            seat,
            text: discardN === 1 ? 'Choose a card to discard.' : `Choose ${discardN} cards to discard.`,
            options: [...drawnPlayer.hand, 'No Discard'],
            payload: { kind: 'rebeccaDiscard', remaining: String(discardN) },
          }],
        };
      }
      
      if (kind === 'sergeiSelfDamage') {
        const chosen = prompt.options[option];
        if (chosen === undefined || chosen === 'Decline') return { ...state, ...nextBase, prompts: newPrompts };
        const ab = seatAbilities(state, seat).find(a => a.kind === 'optionalSelfDamageForDamageThisTurn') as
          | { damage: number; amount: number }
          | undefined;
        if (ab === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const promptCountBefore = state.prompts.length;
        const ric = applyRicardoDamage(state, seat, player.hp, ab.damage);
        state = ric.state;
        const newHp = ric.hp;
        const ricPrompts = state.prompts.slice(promptCountBefore);
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, hp: newHp, weaponDamageBonusThisTurn: (s.weaponDamageBonusThisTurn ?? 0) + ab.amount }
            : s)),
          prompts: [...newPrompts, ...ricPrompts],
        };
      }

      // --- Nightmare: AC-035 PDA — trash one of the looked-at cards, then
      // return the rest to the top or bottom of the inventory. ---
      if (kind === 'pdaLook') {
        const chosen = prompt.options[option];
        const looked = String(prompt.payload?.looked ?? '').split(',').filter(Boolean);
        const trashed = chosen !== undefined && chosen !== 'None' ? chosen : undefined;
        const remaining = looked.filter(id => id !== trashed);
        let s = state;
        if (trashed !== undefined) {
          s = {
            ...s,
            seats: s.seats.map(x => (x.seat === seat ? { ...x, inventory: x.inventory.filter(id => id !== trashed) } : x)),
            removed: [...s.removed, trashed],
          };
        }
        if (remaining.length === 0) return { ...s, ...nextBase, prompts: newPrompts };
        return {
          ...s,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `${prompt.id}:return`,
            seat,
            text: 'PDA: return the other looked-at cards to the top or bottom of your inventory.',
            options: ['Top', 'Bottom'],
            payload: { kind: 'pdaReturn', remaining: remaining.join(','), first: remaining[0] ?? '' },
          }],
        };
      }

      if (kind === 'pdaReturn') {
        const chosen = prompt.options[option];
        const first = String(prompt.payload?.first ?? '');
        const rest = String(prompt.payload?.remaining ?? '').split(',').filter(Boolean).filter(id => id !== first);
        if (first === '') return { ...state, ...nextBase, prompts: newPrompts };
        const s = {
          ...state,
          seats: state.seats.map(x => (x.seat === seat
            ? (chosen === 'Top'
              ? { ...x, inventory: [first, ...x.inventory.filter(id => id !== first)] }
              : { ...x, inventory: [...x.inventory.filter(id => id !== first), first] })
            : x)),
        };
        if (rest.length === 0) return { ...s, ...nextBase, prompts: newPrompts };
        return {
          ...s,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `${prompt.id}:return`,
            seat,
            text: 'PDA: return the other looked-at cards to the top or bottom of your inventory.',
            options: ['Top', 'Bottom'],
            payload: { kind: 'pdaReturn', remaining: rest.join(','), first: rest[0] ?? '' },
          }],
        };
      }

      // --- Nightmare: AC-038 Mind Control — choose a player, then an Action
      // card from their hand; they discard it and you copy its bonuses and
      // effects twice. ---
      if (kind === 'chooseOtherPlayerRevealHand') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const targetSeat = Number(chosen);
        state = recordTargeted(state, targetSeat, seat, 'revealHand');
        const target = state.seats[targetSeat];
        if (target !== undefined) {
          recordCardReveals(target.hand.map(instanceId => ({ instanceId, pile: 'hand', ownerSeat: targetSeat })));
        }
        const maxCost = Number(prompt.payload?.maxCost ?? '70');
        const candidates = (target?.hand ?? []).filter(id => {
          const c = cardDef(state, id);
          return c?.type === 'action' && (c.cost ?? 0) <= maxCost;
        });
        if (candidates.length === 0) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `${prompt.id}:card`,
            seat,
            text: `Mind Control: choose an Action card with a cost of ${maxCost} or less from ${target?.name ?? 'that Player'}'s hand.`,
            options: [...candidates],
            payload: { kind: 'chooseActionCardCostAtMost', targetSeat: String(targetSeat) },
          }],
        };
      }

      if (kind === 'chooseActionCardCostAtMost') {
        const chosen = prompt.options[option];
        const targetSeat = Number(prompt.payload?.targetSeat ?? '');
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        if (!(state.seats[targetSeat]?.hand ?? []).includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const def = cardDef(state, chosen);
        const s = {
          ...state,
          ...nextBase,
          seats: state.seats.map(x => (x.seat === targetSeat
            ? { ...x, hand: x.hand.filter(id => id !== chosen), discard: [...x.discard, chosen] }
            : x)),
        };
        return { ...applyMindControlCopy(s, seat, def), prompts: newPrompts };
      }

      // --- CU-003 Quint Cetcham L1 — gain 1 tagged Weapon from a market pile
      // top (Krauser's turn-start knife bookkeeping, manual trigger). ---
      if (kind === 'gainMarketWeaponWithTag') {
        const gainedId = prompt.options[option];
        if (gainedId === undefined || gainedId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const pileEntry = Object.entries(state.marketPiles).find(
          ([, pile]) => pile.cards[0] === gainedId
        );
        if (pileEntry === undefined) {
          // Top card changed underneath us (defensive) — drop the prompt.
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const [pileId, pile] = pileEntry;
        const afterPile: GameState = {
          ...state,
          ...nextBase,
          marketPiles: {
            ...state.marketPiles,
            [pileId]: { pileId, cards: pile.cards.slice(1) },
          },
          prompts: newPrompts,
        };
        const wDef = cardDef(state, gainedId);
        const gained = gainCard(afterPile, {
          seat,
          cardId: wDef?.id ?? (gainedId.split('#')[0] as string),
          instanceId: gainedId,
          destination: 'discard',
          reason: 'ability',
        });
        // B4M-CH-003 Jake Muller L1: "In that case, your Weapons get +5
        // Damage this turn." Applied only when the gain actually happened
        // (Decline / stale prompt return earlier).
        const damageBonus = Number(prompt.payload?.damageBonus ?? 0);
        if (damageBonus <= 0) return gained;
        return {
          ...gained,
          seats: gained.seats.map(s => (s.seat === seat
            ? { ...s, weaponDamageBonusThisTurn: s.weaponDamageBonusThisTurn + damageBonus }
            : s)),
        };
      }

      // --- CH-006D Sherry Birkin L2 — gain 1 ammo or item card of her
      // choice from the top of a Resource Area pile (manual trigger). ---
      if (kind === 'gainAmmoOrItemFromResourceArea') {
        const gainedId = prompt.options[option];
        if (gainedId === undefined || gainedId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const pileEntry = Object.entries(state.marketPiles).find(
          ([, pile]) => pile.cards[0] === gainedId
        );
        if (pileEntry === undefined) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const [pileId, pile] = pileEntry;
        const afterPile: GameState = {
          ...state,
          ...nextBase,
          marketPiles: {
            ...state.marketPiles,
            [pileId]: { pileId, cards: pile.cards.slice(1) },
          },
          prompts: newPrompts,
        };
        const gDef = cardDef(state, gainedId);
        return gainCard(afterPile, {
          seat,
          cardId: gDef?.id ?? (gainedId.split('#')[0] as string),
          instanceId: gainedId,
          destination: 'discard',
          reason: 'ability',
        });
      }

      // --- CU-003 Quint Cetcham L2 — step 1: reveal the chosen Player's Hand
      // to the actor, then offer its cards. ---
      if (kind === 'quintPeekHandChoosePlayer') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const targetSeat = Number(chosen);
        state = recordTargeted(state, targetSeat, seat, 'revealHand');
        const target = state.seats[targetSeat];
        if (target === undefined || target.hand.length === 0) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        recordCardReveals(target.hand.map(instanceId => ({ instanceId, pile: 'hand', ownerSeat: targetSeat })));
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `${prompt.id}:card`,
            seat,
            text: `Quint: choose a card in ${target.name}'s Hand and Discard it.`,
            options: [...target.hand],
            payload: { kind: 'quintDiscardChosen', targetSeat: String(targetSeat) },
          }],
        };
      }

      // --- CU-003 Quint Cetcham L2 — step 2: the ACTOR's pick goes from the
      // victim's Hand to the victim's Discard Pile. ---
      if (kind === 'quintDiscardChosen') {
        const chosen = prompt.options[option];
        const targetSeat = Number(prompt.payload?.targetSeat ?? '');
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        if (!(state.seats[targetSeat]?.hand ?? []).includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === targetSeat
            ? { ...s, hand: s.hand.filter(id => id !== chosen), discard: [...s.discard, chosen] }
            : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'ac044Discard') {
        const chosen = prompt.options[option];
        if (chosen === undefined || !player.hand.includes(chosen)) return { ...state, ...nextBase, prompts: newPrompts };
        const count = Number(prompt.payload?.count ?? '1');
        const cards = String(prompt.payload?.cards ?? '');
        const newCards = cards === '' ? chosen : `${cards},${chosen}`;
        const newPlayer: PlayerState = {
          ...player,
          hand: player.hand.filter(id => id !== chosen),
          discard: [...player.discard, chosen],
        };
        if (count >= 2) {
          return {
            ...state,
            ...nextBase,
            seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
            prompts: [...newPrompts, {
              id: `${prompt.id}:trash`,
              seat,
              text: 'Trash 1 card from your Hand.',
              options: newPlayer.hand,
              payload: { kind: 'ac044Trash' },
            }],
          };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
          prompts: [...newPrompts, {
            id: `${prompt.id}:d${count + 1}`,
            seat,
            text: prompt.text,
            options: newPlayer.hand,
            payload: { kind: 'ac044Discard', count: String(count + 1), cards: newCards },
          }],
        };
      }

      if (kind === 'ac044Trash') {
        const chosen = prompt.options[option];
        if (chosen === undefined || !player.hand.includes(chosen)) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, hand: s.hand.filter(id => id !== chosen) } : s)),
          removed: [...state.removed, chosen],
          prompts: newPrompts,
        };
      }

      if (kind === 'ac045ChooseWeapon') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const eff = (cardDef(state, instanceId)?.actionEffects ?? [])
          .find(e => e.kind === 'choosePlayerForCoupDeGrace');
        const perXp = eff !== undefined && eff.kind === 'choosePlayerForCoupDeGrace' ? eff.perXp : 10;
        const maxAmount = eff !== undefined && eff.kind === 'choosePlayerForCoupDeGrace' ? eff.maxAmount : 20;
        const xp = player.xp ?? 0;
        const amount = Math.min(Math.floor(xp / 5) * perXp, maxAmount);
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, pendingCoupDeGrace: { weaponInstanceId: chosen, amount } } : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'ac047ChooseFirst') {
        const chosen = prompt.options[option];
        if (chosen === undefined || !player.hand.includes(chosen)) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `${prompt.id}:second`,
            seat,
            text: prompt.text,
            options: player.hand.filter(id => id !== chosen),
            payload: { kind: 'ac047ChooseSecond', firstId: chosen },
          }],
        };
      }

      if (kind === 'ac047ChooseSecond') {
        const chosen = prompt.options[option];
        const firstId = String(prompt.payload?.firstId ?? '');
        if (chosen === undefined || firstId === '' || chosen === firstId || !player.hand.includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const firstDef = cardDef(state, firstId);
        const secondDef = cardDef(state, chosen);
        const eff = (cardDef(state, instanceId)?.actionEffects ?? [])
          .find(e => e.kind === 'trashTwoFromHandForGoldIfSameType');
        const amount = eff !== undefined && eff.kind === 'trashTwoFromHandForGoldIfSameType' ? eff.amount : 20;
        const sameType = firstDef?.type !== undefined && firstDef?.type === secondDef?.type;
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? {
                ...s,
                hand: s.hand.filter(id => id !== firstId && id !== chosen),
                turnGold: s.turnGold + (sameType ? amount : 0),
              }
            : s)),
          removed: [...state.removed, firstId, chosen],
          prompts: newPrompts,
        };
      }

      if (kind === 'ac048ChoosePlayer') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat ? { ...s, pendingBackstab: { targetSeat: Number(chosen) } } : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'ac049Move') {
        const chosen = prompt.options[option];
        if (chosen === undefined) return { ...state, ...nextBase, prompts: newPrompts };
        const cards = String(prompt.payload?.cards ?? '');
        if (chosen === 'DONE') {
          const moved = cards.split(',').filter(Boolean);
          let newPlayer: PlayerState = {
            ...player,
            hand: player.hand.filter(id => !moved.includes(id)),
            inventory: [...player.inventory, ...moved],
          };
          const d = drawWithReshuffle({ deck: newPlayer.inventory, discard: newPlayer.discard, count: moved.length, rngState: state.rngState });
          newPlayer = { ...newPlayer, hand: [...newPlayer.hand, ...d.hand], inventory: d.deck, discard: d.discard };
          let prompts = newPrompts;
          if ((newPlayer.xp ?? 0) >= 1) {
            prompts = [...prompts, {
              id: `${prompt.id}:xp`,
              seat,
              text: 'Remove 1 XP on your Character from the Game to get +1 card?',
              options: ['Yes', 'No'],
              payload: { kind: 'ac049RemoveXp' },
            }];
          }
          return {
            ...state,
            ...nextBase,
            rngState: d.rngState,
            seats: state.seats.map(s => (s.seat === seat ? newPlayer : s)),
            prompts,
          };
        }
        const newCards = cards === '' ? chosen : `${cards},${chosen}`;
        return {
          ...state,
          ...nextBase,
          prompts: [...newPrompts, {
            id: `${prompt.id}:m${newCards.split(',').filter(Boolean).length}`,
            seat,
            text: prompt.text,
            options: [...player.hand.filter(id => !newCards.split(',').includes(id)), 'DONE'],
            payload: { kind: 'ac049Move', cards: newCards },
          }],
        };
      }

      if (kind === 'ac049RemoveXp') {
        const chosen = prompt.options[option];
        if (chosen !== 'Yes') return { ...state, ...nextBase, prompts: newPrompts };
        const newPlayer: PlayerState = { ...player, xp: Math.max((player.xp ?? 0) - 1, 0) };
        const d = drawWithReshuffle({ deck: newPlayer.inventory, discard: newPlayer.discard, count: 1, rngState: state.rngState });
        const p: PlayerState = { ...newPlayer, hand: [...newPlayer.hand, ...d.hand], inventory: d.deck, discard: d.discard };
        return {
          ...state,
          ...nextBase,
          rngState: d.rngState,
          seats: state.seats.map(s => (s.seat === seat ? p : s)),
          prompts: newPrompts,
        };
      }

      if (kind === 'backstabChooseSkill') {
        const chosen = prompt.options[option];
        const fromSeat = Number(prompt.payload?.fromSeat ?? '');
        const toSeat = Number(prompt.payload?.toSeat ?? '');
        state = recordTargeted(state, seat, toSeat, 'backstab');
        const inst = chosen === undefined ? undefined : state.cards[chosen];
        if (chosen === undefined || inst === undefined || (inst.xp ?? 0) < 1) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        let prompts = newPrompts;
        const target = state.seats[fromSeat];
        if (target !== undefined && target.hand.length > 0) {
          prompts = [...prompts, {
            id: `${prompt.id}:discard`,
            seat: fromSeat,
            text: 'Backstab: Discard 1 card.',
            options: [...target.hand],
            payload: { kind: 'backstabDiscard', fromSeat: String(fromSeat) },
          }];
        }
        return {
          ...state,
          ...nextBase,
          cards: { ...state.cards, [chosen]: { ...inst, xp: (inst.xp ?? 0) - 1 } },
          seats: state.seats.map(s => (s.seat === toSeat ? { ...s, xp: (s.xp ?? 0) + 1 } : s)),
          prompts,
        };
      }

      if (kind === 'backstabDiscard') {
        const chosen = prompt.options[option];
        const fromSeat = Number(prompt.payload?.fromSeat ?? '');
        if (chosen === undefined || !state.seats[fromSeat]?.hand.includes(chosen)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        return {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === fromSeat
            ? { ...s, hand: s.hand.filter(id => id !== chosen), discard: [...s.discard, chosen] }
            : s)),
          prompts: newPrompts,
        };
      }

      // CV-001 Cover-up: trash this card from hand -> peek the top Mansion
      // card, then you may move it to the bottom. Two-step chain: the trash
      // resolves here, and the peek+move is a follow-up prompt.
      if (kind === 'coverUpTrash') {
        if (chosenId === 'Decline') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        // Trash the held card (verify it is still in hand — the explore may
        // have consumed it while the prompt was open).
        if (instanceId === '' || !player.hand.includes(instanceId)) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        const topId = state.mansionDeck[0];
        const topDef = topId === undefined ? undefined : cardDef(state, topId);
        // Record BEFORE building `afterTrash`: the helper reassigns
        // `nextBase.log`, and a state built earlier would keep the old array.
        recordCardReveals(topId === undefined ? [] : [{ instanceId: topId, pile: 'mansion' }]);
        const afterTrash: GameState = {
          ...state,
          ...nextBase,
          seats: state.seats.map(s => (s.seat === seat
            ? { ...s, hand: s.hand.filter(id => id !== instanceId) }
            : s)),
          removed: [...state.removed, instanceId],
        };
        if (topId === undefined) {
          return { ...afterTrash, mansionDeck: state.mansionDeck, prompts: newPrompts };
        }
        return {
          ...afterTrash,
          prompts: [...newPrompts, {
            id: `coverup-peek-${seat}-v${nextBase.version}`,
            seat,
            text: `You look at the top of the Mansion: ${topDef?.name ?? 'an unknown card'} (${topDef?.hp ?? '?'} HP). Move it to the bottom of the Mansion?`,
            options: ['Move to bottom', 'Leave it'],
            payload: { kind: 'coverUpPeek', topId },
          }],
        };
      }
      // CV-001 Cover-up peek: optionally move the peeked top card to the
            // bottom of the deck. sendToBottom only APPENDS to the deck — the
            // caller must remove the card from the deck itself (the explore paths
            // rely on revealTop having popped it; here we filter explicitly).
            if (kind === 'coverUpPeek') {
              if (chosenId === 'Move to bottom') {
                const topId = String(prompt.payload?.topId ?? '');
                if (topId !== '' && state.mansionDeck[0] === topId) {
                  const deckWithout = state.mansionDeck.filter(id => id !== topId);
                  const bottomed = sendToBottom({ deck: deckWithout }, topId);
                  return {
                    ...state,
                    ...nextBase,
                    mansionDeck: bottomed.deck,
                    prompts: newPrompts,
                  };
                }
              }
            }

      // RC-001 Rebecca Chambers L2: when discarding due to a card effect during your turn, gain +20 gold.
      if (kind === 'rebeccaDiscard') {
        const chosenOpt = prompt.options[option];
        if (chosenOpt === undefined || chosenOpt === 'No Discard') {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        // Find which hand card was chosen (strip name part)
        const handCards = player.hand;
        const discardedCardId = handCards.find(id => {
          const cd = state.cardDefs[state.cards[id]?.cardId ?? ''];
          return `${cd?.name ?? 'Unknown'} (${id})` === chosenOpt;
        });
        if (!discardedCardId) {
          return { ...state, ...nextBase, prompts: newPrompts };
        }
        // Apply L2 bonus if present
        let nextSeat: PlayerState = { ...player };
        const abL2 = seatAbilities(state, seat).find(a => a.kind === 'goldWhenDiscardingAtTurnStart');
        if (abL2 && abL2.kind === 'goldWhenDiscardingAtTurnStart' && abL2.amount > 0) {
          nextSeat = { ...nextSeat, turnGold: nextSeat.turnGold + abL2.amount };
        }
        // Move discarded card from hand to discard
        const updatedHand = nextSeat.hand.filter(id => id !== discardedCardId);

        const updatedSeats = state.seats.map(s => (s.seat === seat ? nextSeat : s));
        const discardedInst = state.cards[discardedCardId];
        if (!discardedInst) { return { ...state, ...nextBase, prompts: newPrompts }; }
        return {
          ...state,
          ...nextBase,
          seats: updatedSeats,
          cards: { ...state.cards, [discardedCardId]: { instanceId: discardedInst.instanceId, cardId: discardedInst.cardId, xp: discardedInst.xp, location: { zone: 'discard', index: nextSeat.discard.length - 1 } } },
          prompts: newPrompts,
        };
      }
      
      // lookAtMansionTop + unknown payload: informational, no state change

      return {
        ...state,
        ...nextBase,
        prompts: newPrompts,
      };
    }

    default:
      throw new Error('applyAction: unknown action type');
  }
}
