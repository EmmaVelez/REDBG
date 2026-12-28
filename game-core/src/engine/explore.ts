import type { CardDef, WeaponEffect, InfectedEffect, GameState, WeaponTag, CharacterAbility } from '../types';
import { characterAbilities, ammoReqForWeapon, passiveDamageBonus, exploreBigHandBonus, exploreActionsBonus, knifeWeaponsUsedThisTurn, revealHighHpInfectedBonusDamage, singleWeaponAmmoDiscount, chosenWeaponTypeAmmoDiscount, partnerAttachedDamageBonus, plusDamageIfTwoOrMoreWeapons, exploreBonusIfAmmoAbove, plusTagDamageIfAmmoAbove, plusTagDamage, actionDiscardDamage, emptyHandDamage, plusDamagePerUnusedAction, dualWieldBonus, leaderAbilities, exploreBonusIfFullHp, exploreDamageIfHpAtMost, exploreDamagePerMissingHp, exploreDamagePerHealedCharacter, stunRodChargeAmount, effectiveWeaponTags, rifleAndKnifeBonus, multiExplorePerPlayerBonus, characterSource } from './abilities';
import { exploreAmmoReq } from './ammo';
import { revealTop } from './mansion';
import { activeSkillEffects, exploreSkillDamageBonus } from './skill';
import { b4mCampaignExploreDamage } from './campaignSkills';

export interface ExploreWeapon {
  readonly damage: number;
  readonly ammoReq: number;
  readonly weaponEffects?: readonly WeaponEffect[];
  /** Weapon type tags (melee/knife/pistol/...) for tag-scoped effects. */
  readonly tags?: readonly WeaponTag[];
}

/**
 * Back For More Infected tag modifiers: "-10 Damage from 'Melee' Weapons" and
 * "+10 Damage from 'Knife' Weapons". A weapon that carries several matched
 * tags applies ONE clause (the printed wording is "from 'Knife' and 'Melee'
 * Weapons", not one clause per tag), so the largest matching amount wins in
 * each direction.
 */
function tagDamageModifier(
  effects: readonly InfectedEffect[] | undefined,
  weapons: readonly ExploreWeapon[],
): number {
  if (effects === undefined || effects.length === 0) return 0;
  let reduction = 0;
  let bonus = 0;
  for (const e of effects) {
    if (e.kind === 'damageReductionFromTag') {
      if (weapons.some(w => (w.tags ?? []).includes(e.tag))) reduction = Math.max(reduction, e.amount);
    } else if (e.kind === 'damageBonusFromTag') {
      if (weapons.some(w => (w.tags ?? []).includes(e.tag))) bonus = Math.max(bonus, e.amount);
    }
  }
  return bonus - reduction;
}

/**
 * Total Explores a set of weapon defs grant this turn: `grantExplores`
 * (Pump-Action/Automatic/Riot/Triple Barreled Shotguns, Stun Rod) plus
 * WE-040 Flashbang's `grantExploreAndSuppressLowHpInfected`.
 *
 * These explores are granted by USING the weapon, so a player may spend them
 * in the SAME explore action (the multi-explore batch then reveals that many
 * cards at once) or save them for a later, separate explore.
 */
export function grantedExploresFor(weaponDefs: readonly (CardDef | undefined)[]): number {
  let total = 0;
  for (const def of weaponDefs) {
    const effects = def?.weaponEffects ?? [];
    // A weapon that carries both `grantExplores` and the Flashbang suppression
    // kind uses `grantExplores` as its authoritative Explore count; the
    // suppression kind's implicit +1 only applies when it is the sole source
    // (B4M-WE-011/013 combine both).
    const explicit = effects.some(e => e.kind === 'grantExplores');
    for (const e of effects) {
      if (e.kind === 'grantExplores') total += e.amount;
      else if (e.kind === 'grantExploreAndSuppressLowHpInfected' && !explicit) total += 1;
    }
  }
  return total;
}

export interface DamageParams {
  readonly weapons: readonly ExploreWeapon[];
  readonly ammo: number;
  readonly bonusDamage: number;
  /** Bonus Damage per Weapon used (Deadly Aim): added once per weapon. */
  readonly perWeaponBonusDamage?: number;
  /** Knife-tagged weapons this seat already used in EARLIER explores this
   *  turn (Survival Knife counts "every other Knife Weapon used this turn"). */
  readonly knifeUsesEarlierThisTurn?: number;
  /** Number of Ammo cards in the play area this turn (Mine Thrower). */
  readonly ammoCardsInPlayArea?: number;
  /** Number of cards in the player's inventory (Broken Butterfly). */
  readonly inventoryCount?: number;
  /** Alias: inventory array. */
  readonly inventory?: readonly unknown[];
  /** Count of weapons in the discard pile that carry each tag (Gangster's Machine Gun). */
  readonly discardWeaponTagCounts?: Readonly<Partial<Record<WeaponTag, number>>>;
  /** Number of Infected battled this turn (Incendiary Grenade). */
  readonly infectedBattledThisTurn?: number;
  /** Health of each Infected revealed in this battle (CW-005 Combat Knife). */
  readonly revealedInfectedHps?: readonly number[];
  /** Claire Redfield (Alliance) L2: multiplies the final damage. */
  readonly damageMultiplier?: number;
}

export function requiredAmmo(weapons: readonly ExploreWeapon[]): number {
  return weapons.reduce((sum, weapon) => sum + weapon.ammoReq, 0);
}

/**
 * WE-024 Flamethrower: "X = 5 times the number of cards in your Discard Pile.
 * No ammo." Its printed Damage is dynamic, so it is evaluated against the
 * exploring player's own Discard Pile at the moment the Weapon is used (the
 * Weapon itself is in hand, then the Play Area — never the discard pile).
 */
export const FLAMETHROWER_ID = 'we-024';

export function flamethrowerDamage(discardPileSize: number): number {
  return 5 * discardPileSize;
}

/** Base (printed) Damage of a Weapon, including the dynamic X weapons. */
export function weaponBaseDamage(def: CardDef | undefined, discardPileSize: number): number {
  if (def?.id === FLAMETHROWER_ID) return flamethrowerDamage(discardPileSize);
  return def?.damage ?? 0;
}

export function computeDamage(params: DamageParams): number {
  const { weapons, ammo, bonusDamage } = params;
  let damage = weapons.reduce((sum, weapon) => sum + weapon.damage, 0) + bonusDamage
    + (params.perWeaponBonusDamage ?? 0) * weapons.length;

  for (let weaponIndex = 0; weaponIndex < weapons.length; weaponIndex++) {
    const weapon = weapons[weaponIndex];
    if (weapon === undefined) continue;
    if (weapon.weaponEffects) {
      for (const effect of weapon.weaponEffects) {
        if (effect.kind === 'plusDamagePerExtraWeapon' && weapons.length > 1) {
          damage += effect.amount;
          break;
        }
        if (effect.kind === 'plusDamageIfAmmoAbove' && ammo > effect.threshold) {
          damage += effect.amount;
        }
        if (effect.kind === 'plusDamageIfInventoryAtLeast') {
          const invCount = params.inventoryCount ?? params.inventory?.length ?? 0;
          if (invCount >= effect.threshold) {
            damage += effect.amount;
          }
        }
        if (effect.kind === 'plusDamagePerKnifeUsed') {
          // "every OTHER Knife Weapon used this turn": knives in THIS attack
          // except this weapon itself, plus knives from earlier explores.
          const otherKnivesHere = weapons.filter(
            (w, idx) => idx !== weaponIndex && (w.tags ?? []).includes('knife'),
          ).length;
          damage += effect.amount * (otherKnivesHere + (params.knifeUsesEarlierThisTurn ?? 0));
        }
        if (effect.kind === 'plusDamagePerOtherKnifeUsedThisTurn') {
          const otherKnivesHere = weapons.filter(
            (w, idx) => idx !== weaponIndex && (w.tags ?? []).includes('knife'),
          ).length;
          damage += effect.amount * (otherKnivesHere + (params.knifeUsesEarlierThisTurn ?? 0));
        }
        if (effect.kind === 'plusDamagePerAmmoInPlayArea') {
          damage += effect.amount * (params.ammoCardsInPlayArea ?? 0);
        }
        if (effect.kind === 'plusDamagePerWeaponTagInDiscard') {
          damage += effect.amount * (params.discardWeaponTagCounts?.[effect.tag] ?? 0);
        }
        if (effect.kind === 'plusDamagePerInfectedBattled') {
          damage += effect.amount * (params.infectedBattledThisTurn ?? 0);
        }
        // CW-027 Machine Gun w/ Launcher: "+N for each ADDITIONAL Infected" —
        // the first Infected is the baseline, so the count is battled - 1.
        if (effect.kind === 'plusDamagePerAdditionalInfectedBattled') {
          damage += effect.amount * Math.max(0, (params.infectedBattledThisTurn ?? 0) - 1);
        }
        // CW-005 Combat Knife: "+N whenever an Infected with `threshold`+ Health
        // is Revealed" — one instance of the bonus per qualifying reveal.
        if (effect.kind === 'plusDamageIfRevealedInfectedHpAtLeast') {
          damage += effect.amount
            * (params.revealedInfectedHps ?? []).filter(hp => hp >= effect.threshold).length;
        }
        // CW-031 Akimbo Flintlock Pistols: +N when Battling `threshold`+ Infected.
        if (effect.kind === 'plusDamageIfInfectedBattledAtLeast'
            && (params.infectedBattledThisTurn ?? 0) >= effect.threshold) {
          damage += effect.amount;
        }
        // CW-030 Akimbo Flintlock Pistols: "deals its Damage to two different
        // Infected" — against 2+ Revealed Infected its Damage lands twice, which
        // against the combined Health pool is the same as counting it twice.
        if (effect.kind === 'dealDamageToTwoInfected'
            && (params.infectedBattledThisTurn ?? 0) >= 2) {
          damage += weapon.damage;
        }
        // B4M-WE-006 Wing Shooter: +N while using more than one "Pistol".
        if (effect.kind === 'plusDamageIfMultiplePistols'
            && weapons.filter(w => (w.tags ?? []).includes('pistol')).length > 1) {
          damage += effect.amount;
        }
        // B4M-WE-009/010: other Weapons carrying `tag` get +N this turn. Only
        // the weapons used together in this batch are counted here; the buff is
        // persisted for later Explores in the same turn (see actions.ts).
        if (effect.kind === 'buffOtherWeaponsByTagThisTurn') {
          const others = weapons.filter(
            (w, idx) => idx !== weaponIndex && (w.tags ?? []).includes(effect.tag),
          ).length;
          damage += effect.amount * others;
        }
      }
    }
  }

  return Math.round(damage * (params.damageMultiplier ?? 1));
}

/**
 * Total attack damage a player's explore would deal, computed from the state
 * exactly like resolveExplore does (weapon base damage + weapon effects +
 * character turn bonus). `state` must be the PRE-explore state so the turn
 * ammo pool and weaponDamageBonusThisTurn are still intact.
 */
export function exploreDamage(
  state: GameState,
  seat: number,
  weaponIds: readonly string[],
  /**
   * Who leads the explore. The leader is the one fighting, so its abilities
   * feed the preview; omitted means the Main character (every pre-partner
   * call site).
   */
  leader?: 'main' | 'partner',
  /**
   * Ammo allocated to each `xAmmo` weapon (Gatling Gun et al.) — the amount IS
   * that weapon's damage and cost in the preview.
   */
  ammoByWeapon?: Readonly<Record<string, number>>,
  /** Number of Infected this explore battles (a multi-explore). Defaults to 1. */
  exploreCount?: number,
): number {
  const player = state.seats[seat];
  if (player === undefined) return 0;
  const battledCount = exploreCount ?? 1;
  // CW-028 Machine Gun w/ Launcher: while armed, the weapon deals no weapon
  // Damage and its `amount` is dealt to every Revealed Infected instead.
  const armedLauncherAmount = (() => {
    for (let i = 0; i < (weaponIds ?? []).length; i++) {
      const id = weaponIds[i];
      if (id !== undefined && player.armedLauncherInstanceId === id) {
        const eff = (state.cardDefs[state.cards[id]?.cardId ?? '']?.weaponEffects ?? [])
          .find(e => e.kind === 'armLauncherForAllRevealed');
        if (eff !== undefined && eff.kind === 'armLauncherForAllRevealed') return eff.amount;
      }
    }
    return 0;
  })();
  const leaderKey = leader ?? 'main';
  const abilities = leaderAbilities(state, seat, leaderKey);
  const leaderHp = leaderKey === 'partner' ? (player.partnerHp ?? player.hp) : player.hp;
  const leaderStartingHp = characterSource(state, seat, leaderKey)?.def.maxHp ?? leaderHp;
  const defs = (weaponIds ?? []).map(id => {
    const inst = state.cards[id];
    return inst === undefined ? undefined : state.cardDefs[inst.cardId];
  });
  const chrisSingleDiscount = (weaponIds?.length ?? 0) === 1 ? singleWeaponAmmoDiscount(abilities) : 0;
  void chrisSingleDiscount;
  const chrisTypeDiscount = chosenWeaponTypeAmmoDiscount(abilities);
  void chrisTypeDiscount;
  const chrisTypeDiscountTypes = player.chrisAmmoDiscountTypes ?? [];
  void chrisTypeDiscountTypes;
  const weapons: ExploreWeapon[] = defs.map((def, i) => {
    // David King (Outbreak) L1: effects copied onto this weapon from a
    // discarded one apply for this turn's explore.
    const id = weaponIds[i];
    const copied = id !== undefined && player.copiedWeaponEffects?.instanceId === id
      ? player.copiedWeaponEffects.effects
      : [];
    const coup = player.pendingCoupDeGrace;
    const noActions = player.playArea.every(pid => state.cardDefs[state.cards[pid]?.cardId ?? '']?.type !== 'action');
    const bowEff = def?.weaponEffects?.find(e => e.kind === 'plusDamageIfNoActionsInPlayArea');
    const xpEff = def?.weaponEffects?.find(e => e.kind === 'plusDamageIfCharacterXpAtLeast');
    const bowBonus = bowEff !== undefined && bowEff.kind === 'plusDamageIfNoActionsInPlayArea' && noActions ? bowEff.amount : 0;
    const xpBonus = xpEff !== undefined && xpEff.kind === 'plusDamageIfCharacterXpAtLeast' && (player.xp ?? 0) >= xpEff.threshold ? xpEff.amount : 0;
    // CAC-015 This Shit Ends Now!: the first Weapon routed to the Play Area by
    // that effect gets +10 Damage this turn (mirror of the reducer term).
    const cac015Bonus = player.firstWeaponToPlayAreaInstanceId === id ? (player.firstWeaponToPlayAreaBonus ?? 0) : 0;
    // CAC-008 Gather Intel / CAC-009 Welcome to the Club (mirror of the
    // reducer terms, so the picker preview agrees). The preview peeks the
    // Mansion top for the 80+ Health condition.
    const attachedInfectedPrev = (player.attached ?? []).filter(a => {
      const cd = state.cardDefs[state.cards[a]?.cardId ?? ''] as { type?: string } | undefined;
      return cd?.type === 'infected';
    }).length;
    const playAreaIdsPrev = player.playArea.map(pid => state.cardDefs[state.cards[pid]?.cardId ?? '']?.id);
    const cac008Prev = playAreaIdsPrev.some(id => id === 'cac-008' || id === 'b4m-ac-008')
      ? 5 * Math.floor(attachedInfectedPrev / 3)
      : 0;
    const cac009Prev = playAreaIdsPrev.some(id => id === 'cac-009' || id === 'b4m-ac-009')
      ? (() => {
        const top = revealTop({ deck: state.mansionDeck });
        const hp = top.revealedInstanceId !== undefined
          ? (state.cardDefs[state.cards[top.revealedInstanceId]?.cardId ?? '']?.hp ?? 0)
          : 0;
        return hp >= 80 ? 10 : 5;
      })()
      : 0;
    const tags = id === undefined ? def?.weaponTags : (effectiveWeaponTags(state, seat, id, weaponIds) as readonly WeaponTag[]);
    // B4M-WE-009/010: tag buffs granted by an earlier Explore this turn.
    const persistedBonus = (player.b4mWeaponTagBonusesThisTurn ?? []).reduce(
      (sum, b) => (b.sourceInstanceId !== id && !(weaponIds ?? []).includes(b.sourceInstanceId) && (tags ?? []).includes(b.tag) ? sum + b.amount : sum),
      0,
    );
    return {
      damage: (def?.xAmmo === true ? Math.min(ammoByWeapon?.[id ?? ''] ?? 0, def.ammoCap ?? Infinity) : (player.armedLauncherInstanceId === id ? 0 : weaponBaseDamage(def, player.discard.length))) + (player.weaponDamageBonusById?.[id ?? ''] ?? 0) + (coup !== undefined && coup.weaponInstanceId === id ? coup.amount : 0) + bowBonus + xpBonus + cac015Bonus + cac008Prev + cac009Prev + persistedBonus + (def?.id === 'we-028' && player.stunRodCharged === true ? stunRodChargeAmount(abilities) : 0),
      ammoReq: def?.xAmmo === true ? Math.min(ammoByWeapon?.[id ?? ''] ?? 0, def.ammoCap ?? Infinity) : exploreAmmoReq(state, seat, id ?? '', weaponIds?.length ?? 1),
      weaponEffects: [...(def?.weaponEffects ?? []), ...copied],
      tags,
    };
  });
  // David King (Outbreak) L2: when he uses a Knife, one from the discard pile
  // can be used as well. That is now a CHOICE: actions.ts parks the explore up
  // front (`davidKnifeAsk`) and re-dispatches it after `davidKnifeChoice` moves
  // the picked knife to the Play Area, so nothing is added here silently.
  const abilityDamage =
    passiveDamageBonus(abilities, defs, battledCount, player.hand.length, player.agentWeaponType) +
    exploreBigHandBonus(abilities, state.seats) +
    exploreActionsBonus(
      abilities,
      player.playArea.map(id => state.cards[id]?.cardId).map(cid => state.cardDefs[cid ?? '']?.type ?? ''),
      t => t === 'action'
    ) +
    partnerAttachedDamageBonus(abilities, player.partnerAttached) +
    plusDamageIfTwoOrMoreWeapons(abilities, defs.length) +
    dualWieldBonus(state, seat, abilities, weaponIds ?? []) +
    exploreBonusIfAmmoAbove(abilities, player.turnAmmo) +
    plusTagDamageIfAmmoAbove(abilities, defs, player.turnAmmo) +
    plusTagDamage(abilities, defs) +
    // Mercenaries Skill damage bonuses (SK-030, SK-034, ...) — the picker's
    // preview must match what the explore reducer resolves.
    exploreSkillDamageBonus(activeSkillEffects(state, seat), defs, state, seat, weaponIds ?? []) +
    exploreDamageIfHpAtMost(abilities, player.hp) +
    exploreBonusIfFullHp(abilities, player.hp, player.maxHp) +
    exploreDamagePerMissingHp(abilities, leaderStartingHp, leaderHp) +
    exploreDamagePerHealedCharacter(abilities, (state.healedCharactersThisTurn ?? []).length) +
    actionDiscardDamage(abilities, player.actionsDiscardedThisTurn ?? 0) +
    emptyHandDamage(abilities, player.hand.filter(id => !weaponIds.includes(id)).length) +
    plusDamagePerUnusedAction(abilities, player.actionsLeft) +
    // Back For More Campaign Skills (weapon Mastery, Grenade, Rock Steady,
    // Shooting Wild, Blitz, Limit Breaker) mirror the reducer.
    b4mCampaignExploreDamage(state, seat, defs) +
    (player.firstExploreDamageBonus ?? 0);
  // ch-006a Aya Brea L1 / ch-006b Aya Brea L1 — mirror the reducer terms so the
  // picker's preview agrees with the resolved combat.
  const ayaTagSet = new Set<string>();
  for (const wdef of defs) for (const t of wdef?.weaponTags ?? []) ayaTagSet.add(t);
  const ayaRifleKnife = rifleAndKnifeBonus(abilities, [...ayaTagSet]);
  const ayaMulti = multiExplorePerPlayerBonus(abilities, battledCount, state.seats.length);
  const starCrossedBonus = state.seats.some(s => s.seat !== seat && (s.partnerAttached ?? []).some(id => {
    const ci = state.cards[id]; const cd = ci ? state.cardDefs[ci.cardId] : undefined; return cd?.id === 'ac-014';
  })) ? 10 : 0;
  // Lonewolf (AC-032): +amount explore damage per card in the discard pile,
  // while its action card is in the play area this turn.
  const perDiscardCardBonus = player.playArea.reduce((sum, id) => {
    const ci = state.cards[id]; const cd = ci ? state.cardDefs[ci.cardId] : undefined;
    return sum + (cd?.actionEffects ?? []).reduce((a, e) =>
      e.kind === 'onExploreWeaponDamagePerDiscardCard' ? a + e.amount * player.discard.length : a, 0);
  }, 0);
  const ammoCardsInPlayArea = player.playArea.map(id => state.cards[id]?.cardId).map(cid => state.cardDefs[cid ?? '']?.type ?? '').filter(t => t === 'ammunition').length;
  // Mirror the explore reducer's remaining weapon-effect damage terms so the
  // picker preview matches the resolved combat (we-016 Semi-Auto Rifle,
  // we-015 Bolt-Action Rifle, Weapons-Locker-style per-weapon effects ...).
  // `blowbackBonus` (WE-025) is intentionally not previewed: it depends on
  // how many Pistols the player discards WITH the action, unknown up front.
  const actionPlayedCount = player.playArea.filter(id => {
    const ci = state.cards[id];
    const cd = ci ? state.cardDefs[ci.cardId] : undefined;
    return cd?.type === 'action';
  }).length;
  const perActionBonus = defs.reduce((sum, w) => {
    const eff = w?.weaponEffects?.find(e => e.kind === 'plusDamagePerActionPlayedThisTurn');
    return sum + (eff !== undefined && eff.kind === 'plusDamagePerActionPlayedThisTurn' ? eff.amount * actionPlayedCount : 0);
  }, 0);
  const selfHpBonus = defs.reduce((sum, w) => {
    const eff = w?.weaponEffects?.find(e => e.kind === 'plusDamageIfSelfHpAtLeast');
    return sum + (eff !== undefined && eff.kind === 'plusDamageIfSelfHpAtLeast' && player.hp >= eff.hp ? eff.amount : 0);
  }, 0);
  const topInvCard = player.inventory[0];
  const topInvDef = topInvCard ? state.cardDefs[state.cards[topInvCard]?.cardId ?? ''] : undefined;
  const costGateBonus = defs.reduce((sum, w) => {
    const eff = w?.weaponEffects?.find(e => e.kind === 'revealTopOfInventoryCostGate');
    return sum + (eff !== undefined && eff.kind === 'revealTopOfInventoryCostGate' && (topInvDef?.cost ?? 0) >= eff.threshold ? eff.amount : 0);
  }, 0);
  const multiWeaponBonus = defs.reduce((sum, w) => {
    const eff = w?.weaponEffects?.find(e => e.kind === 'plusDamageWhenUsingMultipleWeapons');
    return sum + (eff !== undefined && eff.kind === 'plusDamageWhenUsingMultipleWeapons' && weaponIds.length > 1 ? eff.amount : 0);
  }, 0);
  const discardWeaponTagCounts: Partial<Record<WeaponTag, number>> = {};
  for (const id of player.discard) {
    const ci = state.cards[id];
    const cd = ci ? state.cardDefs[ci.cardId] : undefined;
    for (const tag of cd?.weaponTags ?? []) {
      discardWeaponTagCounts[tag] = (discardWeaponTagCounts[tag] ?? 0) + 1;
    }
  }
  // CW-005 preview: peek the Mansion top only when there is a card there. This
  // runs in Versus/attack previews too, where the Mansion may be empty.
  const peekedTop = state.mansionDeck.length > 0
    ? revealTop({ deck: state.mansionDeck })
    : undefined;
  const previewRevealedHps = peekedTop?.revealedInstanceId === undefined
    ? []
    : [state.cardDefs[state.cards[peekedTop.revealedInstanceId]?.cardId ?? '']?.hp ?? 0];
  return computeDamage({
    weapons,
    ammo: player.turnAmmo,
    knifeUsesEarlierThisTurn: knifeWeaponsUsedThisTurn(state, seat),
    ammoCardsInPlayArea,
    inventoryCount: player.inventory.length,
    discardWeaponTagCounts,
    bonusDamage: player.weaponDamageBonusThisTurn + abilityDamage + ayaRifleKnife + ayaMulti + starCrossedBonus + perDiscardCardBonus + perActionBonus + selfHpBonus + costGateBonus + multiWeaponBonus + (armedLauncherAmount * battledCount),
    perWeaponBonusDamage: player.perWeaponDamageBonusThisTurn ?? 0,
    damageMultiplier: player.damageMultiplierThisTurn ?? 1,
    infectedBattledThisTurn: battledCount,
    revealedInfectedHps: previewRevealedHps,
  });
}

export type ExploreOutcome =
  | { readonly kind: 'defeated'; readonly decorations: number; readonly damage: number; readonly hp: number }
  | { readonly kind: 'notDefeated'; readonly damageTaken: number; readonly shuffleBack: boolean }
  | { readonly kind: 'nonInfected'; readonly cardId: string }
  | { readonly kind: 'insufficientAmmo'; readonly required: number; readonly available: number };

export type ExploreParams = { readonly weapons: readonly ExploreWeapon[]; readonly ammo: number; readonly bonusDamage: number; readonly perWeaponBonusDamage?: number; readonly revealed: CardDef; readonly damageReduction?: number; readonly knifeUsesEarlierThisTurn?: number; readonly attachedInfectedCount?: number; readonly attachedInfectedNames?: readonly string[]; readonly ammoCardsInPlayArea?: number; readonly actionsInPlayArea?: number; readonly inventoryCount?: number; readonly inventory?: readonly unknown[]; readonly discardWeaponTagCounts?: Readonly<Partial<Record<WeaponTag, number>>>; readonly characterDamage?: number; readonly characterAbilities?: readonly CharacterAbility[]; readonly damageMultiplier?: number; readonly sameNameAttachedCount?: number; readonly characterXp?: number; readonly infectedBattledThisTurn?: number; readonly ammoX10InDiscardCount?: number; readonly exploringCharacterMaxHp?: number; readonly infectedHpReduction?: { readonly amount: number; readonly min: number }; readonly infectedHpBonus?: number; readonly revealBonus?: number };

export function resolveExplore(params: ExploreParams): ExploreOutcome {
  const { weapons, ammo, bonusDamage, perWeaponBonusDamage, revealed, knifeUsesEarlierThisTurn, attachedInfectedCount, attachedInfectedNames, ammoCardsInPlayArea, actionsInPlayArea, inventoryCount, inventory, discardWeaponTagCounts, characterDamage, characterAbilities, damageMultiplier, sameNameAttachedCount, characterXp, infectedBattledThisTurn, ammoX10InDiscardCount } = params;
  const count = attachedInfectedCount ?? 0;
  const required = requiredAmmo(weapons);

  if (ammo < required) {
    return { kind: 'insufficientAmmo', required, available: ammo };
  }

  const revealBonus = (revealHighHpInfectedBonusDamage(characterAbilities ?? [], revealed.hp ?? 0))
    + (params.revealBonus ?? 0);
  const baseDamage = computeDamage({ weapons, ammo, bonusDamage: bonusDamage + revealBonus, perWeaponBonusDamage, knifeUsesEarlierThisTurn, ammoCardsInPlayArea, inventoryCount, inventory, discardWeaponTagCounts, damageMultiplier, infectedBattledThisTurn: infectedBattledThisTurn ?? (revealed.type === 'infected' ? 1 : 0), revealedInfectedHps: [revealed.hp ?? 0] });
  // cu-005 Ashley Graham (Resolute) L1: while exploring, all Weapons get -10 Damage
  const ashleyResolutePenalty = characterAbilities?.some(a => a.kind === 'ashleyResoluteDamageReduction') ? -10 : 0;
  const damage = baseDamage + ashleyResolutePenalty;

  // instantKillAtOrBelowHp: if revealed infected HP <= threshold, instant defeat.
  const instantKill = weapons.some(w =>
    w.weaponEffects?.some(e => e.kind === 'instantKillAtOrBelowHp' && (revealed.hp ?? 0) <= e.hp),
  );

  if (revealed.type !== 'infected') {
    return { kind: 'nonInfected', cardId: revealed.id };
  }

  if (instantKill) {
    return { kind: 'defeated', decorations: revealed.decorations ?? 0, damage, hp: revealed.hp ?? 0 };
  }

  let effective = damage;
  let effectiveHp = revealed.hp ?? 0;
  let boostedAttack = revealed.attack ?? 0;
  if (revealed.infectedEffects) {
    for (const effect of revealed.infectedEffects) {
      if (effect.kind === 'plusHpAndDamagePerAttachedInfected') {
        const bonus = effect.amount * count;
        effectiveHp += bonus;
        boostedAttack += bonus;
      }
      if (effect.kind === 'plusHpAndDamagePerAttachedNamed') {
        // MA-016 / MA-070: count only attached Infected whose printed name
        // contains the clause's text ("J'avo Mutation", "Zombie"), optionally
        // in groups of `divisor` (Bloodshot counts every two Zombies).
        const matching = (attachedInfectedNames ?? []).filter(name =>
          name.toLowerCase().includes(effect.nameIncludes.toLowerCase())).length;
        const bonus = effect.amount * Math.floor(matching / Math.max(1, effect.divisor ?? 1));
        effectiveHp += bonus;
        boostedAttack += bonus;
      }
      if (effect.kind === 'plusDamagePerFull10AmmoOfAttacker') {
        boostedAttack += effect.amount * Math.floor(ammo / 10);
      }
      if (effect.kind === 'onRevealWeaponDamagePenalty') {
        effective -= effect.amount * weapons.length;
      }
      // CI-009 Rachael Foley (First Encounter): "takes 10 Damage less for each
      // 10xAmmo in the Exploring Player's Discard Pile" — the discard count is
      // computed by the caller (resolveExplore is pure).
      if (effect.kind === 'onRevealDamageReductionPerAmmoX10InDiscard') {
        effective -= effect.amount * (params.ammoX10InDiscardCount ?? 0);
      }
      if (effect.kind === 'onRevealBonusDamageIfCharacterDamaged') {
        if ((characterDamage ?? 0) >= effect.threshold) {
          effective += effect.amount;
        }
      }
      if (effect.kind === 'onRevealHealthPenaltyIfMultipleWeapons') {
        if (weapons.length >= effect.count) {
          effectiveHp -= effect.amount;
        }
      }
      // --- Mercenaries reveal effects ---
      if (effect.kind === 'onRevealPlusHpPerSameNameAttached') {
        effectiveHp += effect.amount * (sameNameAttachedCount ?? 0);
      }
      if (effect.kind === 'onRevealPlusHpPerAttachedToExploring') {
        effectiveHp += effect.amount * count;
      }
      if (effect.kind === 'onRevealDamagePenaltyIfCharacterXpAtLeast') {
        if ((characterXp ?? 0) >= effect.threshold) {
          boostedAttack -= effect.amount;
        }
      }
      // CI-011 Queen Leech: its Health IS the leading exploring Character's
      // Maximum Health — it replaces the printed value outright.
      if (effect.kind === 'onRevealHpEqualsExploringCharacterMaxHp') {
        effectiveHp = params.exploringCharacterMaxHp ?? 0;
      }
    }
    // Back For More tag resistance / weakness ("-10 Damage from Melee").
    effective += tagDamageModifier(revealed.infectedEffects, weapons);
  }
  // Fan Location (Mirror Corridor): Infected revealed this turn have
  // reduced Health, never below the printed minimum.
  if (params.infectedHpReduction !== undefined) {
    const reduced = effectiveHp - params.infectedHpReduction.amount;
    effectiveHp = Math.max(params.infectedHpReduction.min, reduced);
  }
  // Fan Location (Attic Landing): Infected revealed this turn are tougher.
  if (params.infectedHpBonus !== undefined) {
    effectiveHp += params.infectedHpBonus;
  }

  if (effective >= effectiveHp) {
    const blockedByInventory = revealed.infectedEffects?.some(e => e.kind === 'cannotBeDefeatedIfInventoryAtMost' && (inventoryCount ?? 0) <= e.count) ?? false;
        const blockedByActions = revealed.infectedEffects?.some(e => e.kind === 'cannotBeDefeatedIfActionsAtLeast' && (actionsInPlayArea ?? 0) >= e.count) ?? false;
        // CI-009 Rachael Foley (Ooze): an "Ammo x10" in the exploring player's
        // Discard Pile means this Infected cannot be defeated.
        const blockedByAmmoX10 = revealed.infectedEffects?.some(e => e.kind === 'cannotBeDefeatedIfAmmoX10InDiscard' && (params.ammoX10InDiscardCount ?? 0) >= 1) ?? false;
        if (blockedByInventory || blockedByActions || blockedByAmmoX10) {
      const shuffleBack = revealed.infectedEffects?.some(e => e.kind === 'shuffleBackIfNotDefeated' || e.kind === 'onNotDefeatedGainAmmoAndShuffle') ?? false;
      const suppressed = weapons.some(w =>
        w.weaponEffects?.some(e => e.kind === 'grantExploreAndSuppressLowHpInfected' && (revealed.hp ?? 0) <= e.hpThreshold),
      );
      const raw = suppressed ? 0 : boostedAttack;
      let damageTaken = Math.max(raw - (params.damageReduction ?? 0), 0);
      // cu-005 Ashley Graham (Resolute) L1: while exploring, she only takes 5 damage from each undefeated Infected
      if (characterAbilities?.some(a => a.kind === 'ashleyResoluteDamageReduction')) {
        damageTaken = Math.min(damageTaken, 5);
      }
      return { kind: 'notDefeated', damageTaken, shuffleBack };
    }
    return { kind: 'defeated', decorations: revealed.decorations ?? 0, damage: effective, hp: effectiveHp };
  } else {
    const shuffleBack = revealed.infectedEffects?.some(e => e.kind === 'shuffleBackIfNotDefeated' || e.kind === 'onNotDefeatedGainAmmoAndShuffle') ?? false;
    // Flashbang: low-HP infected deal 0 damage.
    const suppressed = weapons.some(w =>
      w.weaponEffects?.some(e => e.kind === 'grantExploreAndSuppressLowHpInfected' && (revealed.hp ?? 0) <= e.hpThreshold),
    );
    const raw = suppressed ? 0 : boostedAttack;
    let damageTaken = Math.max(raw - (params.damageReduction ?? 0), 0);
    // cu-005 Ashley Graham (Resolute) L1: while exploring, she only takes 5 damage from each undefeated Infected
    if (characterAbilities?.some(a => a.kind === 'ashleyResoluteDamageReduction')) {
      damageTaken = Math.min(damageTaken, 5);
    }
    return { kind: 'notDefeated', damageTaken, shuffleBack };
  }
}

export interface MultiExploreTarget {
  readonly cardId: string;
  /** Instance id when the target came from a real card (used by Location
   *  triggers such as LO-001 that move an Infected out of the battle). */
  readonly instanceId?: string;
  readonly hp: number;
  readonly attack: number;
  readonly infectedEffects?: readonly InfectedEffect[];
}

/** Inputs shared by `resolveMultiExplore` and `coopAllocationChoices`. */
export interface MultiExploreParams {
  readonly damage: number;
  readonly revealed: readonly MultiExploreTarget[];
  /** Fan Location (Mirror Corridor): reduce each revealed Infected's Health. */
  readonly infectedHpReduction?: { readonly amount: number; readonly min: number };
  /** Fan Location (Attic Landing): +Health for each revealed Infected. */
  readonly infectedHpBonus?: number;
  /** CH-017 L2: a discard paid at reveal grants this much extra Damage. */
  readonly revealBonus?: number;
  readonly attachedInfectedCount?: number;
  /** Printed names of the Infected attached to the exploring Character. */
  readonly attachedInfectedNames?: readonly string[];
  readonly ammo?: number;
  readonly weapons?: readonly ExploreWeapon[];
  readonly characterDamage?: number;
  readonly characterXp?: number;
  readonly sameNameAttachedCount?: number;
  readonly inventoryCount?: number;
  readonly actionsInPlayArea?: number;
  readonly damageReduction?: number;
  readonly ammoX10InDiscardCount?: number;
  readonly exploringCharacterMaxHp?: number;
  /**
   * SK-036 Bomber LV.3: the damage the "Explosive" weapons deal in this
   * explore. When present (and > 0) it is dealt to EACH revealed Infected
   * individually instead of only being pooled into `damage`.
   */
  readonly explosiveDamage?: number;
  /**
   * CW-028 Machine Gun w/ Launcher (armed mode): damage dealt to EACH revealed
   * Infected. Merged with `explosiveDamage` — both are per-Infected splashes.
   */
  readonly splashDamageToEachRevealed?: number;
  /**
   * Co-Op (Back For More): allocate the pooled Damage among the revealed
   * Infected instead of comparing it to their combined Health. Without
   * `chosenDefeatedIndices` the allocation is greedy by ascending Health
   * (the deterministic bot default); with it, the player's chosen subset is
   * honoured (damage is spent in the order supplied).
   */
  readonly coopAllocation?: boolean;
  /**
   * Co-Op: the revealed indices the exploring Player chose to Defeat. Empty
   * means "Defeat none". Ignored without `coopAllocation`.
   */
  readonly chosenDefeatedIndices?: readonly number[];
}

interface MultiExploreTotals {
  readonly damage: number;
  readonly effectiveHps: readonly number[];
  readonly effectiveAttacks: readonly number[];
  readonly cannotDefeatFlags: readonly boolean[];
  readonly combinedHp: number;
  readonly combinedAttack: number;
  readonly splashDamage: number;
  readonly shuffleBackCards: readonly string[];
  readonly blockedByCannotDefeat: boolean;
}

/**
 * Compute the per-Infected effective Health/Attack of a pooled engagement,
 * applying every reveal modifier once per revealed card. Shared by
 * `resolveMultiExplore` and `coopAllocationChoices` so the player prompt and
 * the resolved battle can never disagree.
 */
function computeMultiExploreTotals(params: MultiExploreParams): MultiExploreTotals {
  const { revealed } = params;
  const count = params.attachedInfectedCount ?? 0;
  const weapons = params.weapons ?? [];
  const ammo = params.ammo ?? 0;
  let damage = params.damage;
  let blockedByCannotDefeat = false;

  // buffOtherRevealedInfected (Albert Wesker): each revealed infected with this
  // effect buffs all OTHER revealed infected by +hp HP and +damage damage.
  const hpBuffFor = (i: number) => revealed.reduce((acc, t, j) => {
    if (i === j) return acc;
    const e = t.infectedEffects?.find(x => x.kind === 'buffOtherRevealedInfected') as { kind: 'buffOtherRevealedInfected'; hp: number; damage: number } | undefined;
    return e ? acc + e.hp : acc;
  }, 0);
  const dmgBuffFor = (i: number) => revealed.reduce((acc, t, j) => {
    if (i === j) return acc;
    const e = t.infectedEffects?.find(x => x.kind === 'buffOtherRevealedInfected') as { kind: 'buffOtherRevealedInfected'; hp: number; damage: number } | undefined;
    return e ? acc + e.damage : acc;
  }, 0);

  const effectiveHps: number[] = [];
  const effectiveAttacks: number[] = [];
  const cannotDefeatFlags: boolean[] = [];
  let combinedHp = 0;
  // Flashbang / B4M-WE-011/013: while exploring, Revealed Infected at or below
  // the threshold deal 0 Damage. The Flashbang (no `count`) suppresses ALL of
  // them; the B4M Shotguns cap how many. Suppressing the highest-Attack
  // candidates is always the best printed choice, so no extra prompt is needed.
  let suppressThreshold: number | undefined;
  let suppressCount = 0;
  for (const w of weapons) {
    for (const e of w.weaponEffects ?? []) {
      if (e.kind !== 'grantExploreAndSuppressLowHpInfected') continue;
      suppressThreshold = Math.max(suppressThreshold ?? 0, e.hpThreshold);
      suppressCount = e.count === undefined
        ? Number.POSITIVE_INFINITY
        : suppressCount + e.count;
    }
  }
  for (let i = 0; i < revealed.length; i++) {
    const target = revealed[i];
    if (target === undefined) { effectiveHps.push(0); effectiveAttacks.push(0); cannotDefeatFlags.push(false); continue; }
    let hp = target.hp + hpBuffFor(i);
    let atk = target.attack + dmgBuffFor(i);
    if (target.infectedEffects?.some(e => e.kind === 'plusHpIfAttackedWithAnotherInfected') && revealed.length > 1) {
      hp += 20;
    }
    const selfBoost = target.infectedEffects?.find(e => e.kind === 'plusHpAndDamagePerAttachedInfected') as { kind: 'plusHpAndDamagePerAttachedInfected'; amount: number } | undefined;
    if (selfBoost) { hp += selfBoost.amount * count; atk += selfBoost.amount * count; }
    const namedBoost = target.infectedEffects?.find(e => e.kind === 'plusHpAndDamagePerAttachedNamed') as { kind: 'plusHpAndDamagePerAttachedNamed'; nameIncludes: string; amount: number; divisor?: number } | undefined;
    if (namedBoost) {
      const matching = (params.attachedInfectedNames ?? []).filter(name => name.toLowerCase().includes(namedBoost.nameIncludes.toLowerCase())).length;
      const bonus = namedBoost.amount * Math.floor(matching / Math.max(1, namedBoost.divisor ?? 1));
      hp += bonus;
      atk += bonus;
    }
    const sameName = target.infectedEffects?.find(e => e.kind === 'onRevealPlusHpPerSameNameAttached') as { kind: 'onRevealPlusHpPerSameNameAttached'; amount: number } | undefined;
    if (sameName) hp += sameName.amount * (params.sameNameAttachedCount ?? 0);
    const attachedExploring = target.infectedEffects?.find(e => e.kind === 'onRevealPlusHpPerAttachedToExploring') as { kind: 'onRevealPlusHpPerAttachedToExploring'; amount: number } | undefined;
    if (attachedExploring) hp += attachedExploring.amount * count;
    const hpPenalty = target.infectedEffects?.find(e => e.kind === 'onRevealHealthPenaltyIfMultipleWeapons') as { kind: 'onRevealHealthPenaltyIfMultipleWeapons'; amount: number; count: number } | undefined;
    if (hpPenalty && weapons.length >= hpPenalty.count) hp -= hpPenalty.amount;
    const xpPenalty = target.infectedEffects?.find(e => e.kind === 'onRevealDamagePenaltyIfCharacterXpAtLeast') as { kind: 'onRevealDamagePenaltyIfCharacterXpAtLeast'; amount: number; threshold: number } | undefined;
    if (xpPenalty && (params.characterXp ?? 0) >= xpPenalty.threshold) atk -= xpPenalty.amount;
    const ammoBonus = target.infectedEffects?.find(e => e.kind === 'plusDamagePerFull10AmmoOfAttacker') as { kind: 'plusDamagePerFull10AmmoOfAttacker'; amount: number } | undefined;
    if (ammoBonus) atk += ammoBonus.amount * Math.floor(ammo / 10);
    const weaponPenalty = target.infectedEffects?.find(e => e.kind === 'onRevealWeaponDamagePenalty') as { kind: 'onRevealWeaponDamagePenalty'; amount: number } | undefined;
    if (weaponPenalty) damage -= weaponPenalty.amount * weapons.length;
    // CI-009 Rachael Foley (First Encounter): the discard-pile damage soak
    // applies to the pooled batch just as it does to a single battle.
    const ammoReduction = target.infectedEffects?.find(e => e.kind === 'onRevealDamageReductionPerAmmoX10InDiscard') as { kind: 'onRevealDamageReductionPerAmmoX10InDiscard'; amount: number } | undefined;
    if (ammoReduction) damage -= ammoReduction.amount * (params.ammoX10InDiscardCount ?? 0);
    const charDamageBonus = target.infectedEffects?.find(e => e.kind === 'onRevealBonusDamageIfCharacterDamaged') as { kind: 'onRevealBonusDamageIfCharacterDamaged'; amount: number; threshold: number } | undefined;
    if (charDamageBonus && (params.characterDamage ?? 0) >= charDamageBonus.threshold) damage += charDamageBonus.amount;
    // Back For More tag resistance / weakness, applied per revealed card to the
    // pooled Damage (the batch is compared against the combined Health).
    damage += tagDamageModifier(target.infectedEffects, weapons);
    const cannotInv = target.infectedEffects?.some(e => e.kind === 'cannotBeDefeatedIfInventoryAtMost' && (params.inventoryCount ?? 0) <= e.count) ?? false;
    const cannotAct = target.infectedEffects?.some(e => e.kind === 'cannotBeDefeatedIfActionsAtLeast' && (params.actionsInPlayArea ?? 0) >= e.count) ?? false;
    const cannotAmmo = target.infectedEffects?.some(e => e.kind === 'cannotBeDefeatedIfAmmoX10InDiscard' && (params.ammoX10InDiscardCount ?? 0) >= 1) ?? false;
    if (cannotInv || cannotAct || cannotAmmo) blockedByCannotDefeat = true;
    cannotDefeatFlags.push(cannotInv || cannotAct || cannotAmmo);
    // CI-011 Queen Leech: its Health IS the leading exploring Character's
    // Maximum Health — it replaces the printed value outright.
    if (target.infectedEffects?.some(e => e.kind === 'onRevealHpEqualsExploringCharacterMaxHp')) {
      hp = params.exploringCharacterMaxHp ?? 0;
    }
    // Fan Location (Mirror Corridor): reduced Health for this turn only.
    if (params.infectedHpReduction !== undefined) {
      hp = Math.max(params.infectedHpReduction.min, hp - params.infectedHpReduction.amount);
    }
    if (params.infectedHpBonus !== undefined) {
      hp += params.infectedHpBonus;
    }
    combinedHp += hp;
    effectiveHps.push(hp);
    effectiveAttacks.push(atk);
  }

  if (suppressThreshold !== undefined) {
    const candidates = revealed
      .map((target, i) => ({ i, attack: effectiveAttacks[i] ?? 0, hp: target?.hp ?? 0 }))
      .filter(c => c.hp <= suppressThreshold)
      .sort((a, b) => (b.attack - a.attack) || (a.i - b.i));
    const chosen = suppressCount === Number.POSITIVE_INFINITY
      ? candidates
      : candidates.slice(0, Math.max(0, suppressCount));
    for (const c of chosen) effectiveAttacks[c.i] = 0;
  }
  const combinedAttack = effectiveAttacks.reduce((sum, atk) => sum + atk, 0);

  const splashDamage = (params.explosiveDamage ?? 0) + (params.splashDamageToEachRevealed ?? 0);
  const shuffleBackCards = revealed
    .filter(target => target.infectedEffects?.some(e => e.kind === 'shuffleBackIfNotDefeated' || e.kind === 'onNotDefeatedGainAmmoAndShuffle') ?? false)
    .map(target => target.cardId);

  return {
    damage,
    effectiveHps,
    effectiveAttacks,
    cannotDefeatFlags,
    combinedHp,
    combinedAttack,
    splashDamage,
    shuffleBackCards,
    blockedByCannotDefeat,
  };
}

/**
 * Resolve a MULTI-EXPLORE engagement: N revealed Infected battled as one
 * combined fight (rulebook "Extra Explore"). The player's total Damage is
 * compared against the combined Health; on failure the player takes the
 * combined Damage.
 *
 * Every combat-affecting on-reveal Infected effect is applied per revealed
 * card, so a batch behaves like N overlapping single battles pooled into one.
 * `weapons`/`ammo`/character context are optional so the MA-039 event (which
 * only passes the pooled damage) keeps working unchanged.
 */
export function resolveMultiExplore(params: MultiExploreParams): {
  readonly defeated: boolean;
  readonly combinedHp: number;
  readonly combinedAttack: number;
  /** Per revealed index: defeated by the SK-036 Explosive splash (or by the pooled hit). */
  readonly splashDefeated: readonly boolean[];
  /** Combined attack of the revealed Infected that survived the splash. */
  readonly survivingAttack: number;
  /** Damage left after every revealed Infected was Defeated (Countdown spill-over). */
  readonly excessDamage: number;
  readonly shuffleBackCards: readonly string[];
  readonly blockedByCannotDefeat: boolean;
  readonly effectiveDamage: number;
} {
  const { revealed } = params;
  const totals = computeMultiExploreTotals(params);
  const damage = totals.damage;
  const effectiveHps = totals.effectiveHps;
  const effectiveAttacks = totals.effectiveAttacks;
  const cannotDefeatFlags = totals.cannotDefeatFlags;
  const combinedHp = totals.combinedHp;
  const combinedAttack = totals.combinedAttack;
  const splashDamage = totals.splashDamage;
  const splashActive = splashDamage > 0;
  const shuffleBackCards = totals.shuffleBackCards;
  const blockedByCannotDefeat = totals.blockedByCannotDefeat;

  if (params.coopAllocation === true) {
    // Back For More Co-Op: each Infected is fought individually. Spend the
    // pooled Damage on the player's chosen targets when the allocation prompt
    // answered; otherwise (bots / no prompt) use the deterministic greedy
    // default (cheapest Health first, BOSS last), so as many as possible are
    // Defeated. Every survivor deals its own Damage.
    let remaining = Math.max(damage, 0);
    const allocated: boolean[] = revealed.map(() => false);
    const chosen = params.chosenDefeatedIndices;
    if (chosen !== undefined) {
      const seen = new Set<number>();
      for (const i of chosen) {
        if (!Number.isInteger(i) || i < 0 || i >= revealed.length) continue;
        if (seen.has(i)) continue;
        seen.add(i);
        if (cannotDefeatFlags[i] === true) continue;
        const hp = Math.max(effectiveHps[i] ?? 0, 0);
        if (hp <= remaining) {
          remaining -= hp;
          allocated[i] = true;
        }
      }
      // Zero-Health Infected are Defeated for free.
      for (let i = 0; i < revealed.length; i++) {
        if (cannotDefeatFlags[i] !== true && (effectiveHps[i] ?? 0) <= 0) allocated[i] = true;
      }
    } else {
      const order = revealed.map((_, i) => i).sort((a, b) =>
        ((effectiveHps[a] ?? 0) - (effectiveHps[b] ?? 0)) || (a - b));
      for (const i of order) {
        if (cannotDefeatFlags[i] === true) continue;
        const hp = Math.max(effectiveHps[i] ?? 0, 0);
        if (hp <= remaining) {
          remaining -= hp;
          allocated[i] = true;
        }
      }
    }
    const splashDefeated: boolean[] = revealed.map((_, i) =>
      cannotDefeatFlags[i] !== true
      && (allocated[i] === true || (splashActive && (effectiveHps[i] ?? 0) <= splashDamage)));
    const defeated = splashDefeated.every(Boolean);
    const survivingAttack = revealed.reduce((sum, _, i) =>
      sum + (splashDefeated[i] === true ? 0 : (effectiveAttacks[i] ?? 0)), 0);
    return {
      defeated,
      combinedHp,
      combinedAttack: Math.max(combinedAttack, 0),
      splashDefeated,
      survivingAttack,
      excessDamage: defeated ? remaining : 0,
      shuffleBackCards,
      blockedByCannotDefeat,
      effectiveDamage: damage,
    };
  }

  const defeated = !blockedByCannotDefeat && damage >= combinedHp;
  // SK-036 Bomber LV.3: "Explosive" Weapons deal Damage to all Revealed
  // Infected at the same time. The Explosive damage is applied to EACH
  // revealed Infected individually, so a weaker one can be defeated while a
  // stronger one survives the splash.
  const splashDefeated: boolean[] = revealed.map((_, i) =>
    defeated || (splashActive && (effectiveHps[i] ?? 0) <= splashDamage));
  const survivingAttack = defeated
    ? 0
    : revealed.reduce((sum, _, i) => sum + (splashDefeated[i] === true ? 0 : (effectiveAttacks[i] ?? 0)), 0);

  return {
    defeated,
    combinedHp,
    combinedAttack: Math.max(combinedAttack, 0),
    splashDefeated,
    survivingAttack,
    excessDamage: defeated ? Math.max(damage - combinedHp, 0) : 0,
    shuffleBackCards,
    blockedByCannotDefeat,
    effectiveDamage: damage,
  };
}

export interface CoopAllocationChoiceTarget {
  readonly index: number;
  readonly cardId: string;
  readonly hp: number;
  readonly attack: number;
  readonly cannotDefeat: boolean;
  readonly splashDefeated: boolean;
}

export interface CoopAllocationChoices {
  /** True when the pooled Damage is short AND more than one allocation is possible. */
  readonly needed: boolean;
  readonly damage: number;
  readonly targets: readonly CoopAllocationChoiceTarget[];
  /** Feasible Defeat sets (revealed indices), best first; `[]` = Defeat none. */
  readonly options: readonly (readonly number[])[];
}

/**
 * Back For More Co-Op (B4M p.26): which revealed Infected can the pooled
 * Damage Defeat? Returns the feasible Defeat sets so the client can offer a
 * player-facing allocation choice. When the Damage is enough for everything
 * (or only one target exists / nothing is affordable) `needed` is false and
 * the deterministic greedy allocation is used instead.
 */
export function coopAllocationChoices(params: MultiExploreParams): CoopAllocationChoices {
  const totals = computeMultiExploreTotals(params);
  const targets: CoopAllocationChoiceTarget[] = params.revealed.map((target, i) => {
    const hp = Math.max(totals.effectiveHps[i] ?? 0, 0);
    const attack = Math.max(totals.effectiveAttacks[i] ?? 0, 0);
    const cannotDefeat = totals.cannotDefeatFlags[i] === true;
    const splashDefeated = !cannotDefeat && totals.splashDamage > 0 && hp <= totals.splashDamage;
    return { index: i, cardId: target.cardId, hp, attack, cannotDefeat, splashDefeated };
  });
  const allocatable = targets.filter(t => !t.cannotDefeat && !t.splashDefeated && t.hp > 0);
  const totalAllocatableHp = allocatable.reduce((sum, t) => sum + t.hp, 0);
  const damage = Math.max(totals.damage, 0);
  if (params.revealed.length <= 1 || allocatable.length === 0 || damage >= totalAllocatableHp) {
    return { needed: false, damage, targets, options: [] };
  }

  // Every subset of the allocatable targets whose combined Health fits in the
  // pooled Damage is a legal Defeat set. `[]` (Defeat none) is always legal,
  // which matters for Infected with punishing on-Defeat effects.
  const feasible: number[][] = [[]];
  for (const t of allocatable) {
    const snapshot = feasible.slice();
    for (const subset of snapshot) {
      const spent = subset.reduce((sum, idx) => sum + (targets[idx]?.hp ?? 0), 0);
      if (spent + t.hp <= damage) feasible.push([...subset, t.index]);
    }
  }
  if (feasible.length <= 1) {
    return { needed: false, damage, targets, options: [] };
  }
  const attackOf = (subset: readonly number[]) =>
    subset.reduce((sum, idx) => sum + (targets[idx]?.attack ?? 0), 0);
  const hpOf = (subset: readonly number[]) =>
    subset.reduce((sum, idx) => sum + (targets[idx]?.hp ?? 0), 0);
  feasible.sort((a, b) =>
    (attackOf(b) - attackOf(a))
    || (hpOf(b) - hpOf(a))
    || (b.length - a.length)
    || (a.join(',') < b.join(',') ? -1 : a.join(',') > b.join(',') ? 1 : 0));
  // Keep the prompt readable: the strongest allocations + "Defeat none".
  const MAX_OPTIONS = 24;
  const capped = feasible.length > MAX_OPTIONS ? feasible.slice(0, MAX_OPTIONS - 1) : feasible;
  const trimmed = capped.some(subset => subset.length === 0) ? capped : [...capped, []];
  return { needed: true, damage, targets, options: trimmed };
}
