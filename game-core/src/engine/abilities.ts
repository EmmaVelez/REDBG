import type { CharacterAbility, GameState, PlayerState, CardDef, WeaponTag, Prompt } from '../types';
import { drawWithReshuffle } from './deck';
import { abilitiesForLevel, levelForDecorations } from './characters';
import { b4mMustExplore } from './backForMore';

/**
 * Passive character-ability queries (batch 1: damage/ammo/economy passives).
 * Every consumer (validate, apply, enumerate, exploreDamage) reads abilities
 * through these helpers so the rules can never drift between layers.
 *
 * Level gating: abilitiesForLevel returns only abilities at or below the
 * player's current level, so a locked tier contributes nothing.
 */

/** The player's character abilities, already filtered to their level. */
export function characterAbilities(state: GameState, seat: number): readonly CharacterAbility[] {
  const player = state.seats[seat];
  if (player === undefined) return [];
  const inst = state.cards[player.characterInstanceId];
  if (inst === undefined) return [];
  const def = state.cardDefs[inst.cardId];
  if (def === undefined) return [];
  return abilitiesForLevel(def.abilities, player.level);
}

/**
 * The Partner's abilities (Alliance Partner Modification).
 *
 * The rulebook: "Your Partner's level is determined by the total Decorations
 * attached to your Main Character, and follows all the same rules outlined in
 * the LEVEL UP! Section." A Partner never holds Decorations of its own, so its
 * level is derived from the Main character's Decorations on the fly — there is
 * no stored partner level to go stale.
 */
export function partnerAbilities(state: GameState, seat: number): readonly CharacterAbility[] {
  const player = state.seats[seat];
  if (player === undefined || player.partnerInstanceId === undefined) return [];
  const inst = state.cards[player.partnerInstanceId];
  if (inst === undefined) return [];
  const def = state.cardDefs[inst.cardId];
  if (def === undefined) return [];
  return abilitiesForLevel(
    def.abilities,
    levelForDecorations(def.level1At, def.level2At, player.decorations),
  );
}

/**
 * Abilities that describe ONE character's own limits or self-targeting effects,
 * so they must never be unioned across the Main and Partner: Krauser as a
 * Partner cannot limit the Main to one weapon, Sherry as a Partner cannot
 * disarm the Main, Chris as a Partner cannot make the Main unhealable, and Ada's
 * "lethal damage leaves her at 10" must not catch the Main.
 *
 * Everything here still resolves normally through `characterAbilities` (the
 * Main) and `leaderAbilities` (whoever is fighting) — this set only governs the
 * union in `seatAbilities`.
 */
const PER_CHARACTER_ONLY: ReadonlySet<string> = new Set([
  // Restrictions on one character's own weapon use / attach options.
  'cannotUseWeapons',
  'singleWeaponLimiter',
  'weaponCostCap',
  'noHealingNoNonInfectedAttach',
  // Self-targeting: they change what happens to one specific character.
  'setHpToOnLethal',
  'lethalReduceMaxHpHealFull',
  'infectedDamageReduction',
  'weaponDamageReduction',
  'damageReductionForAmmo',
  'exploreDamageReductionPerHandCard',
]);

/**
 * Every ability the seat can call on: the Main character's plus the Partner's.
 *
 * Alliance Partner Modification — the Partner is "another Character under your
 * control", and a seat shares one hand / discard / inventory / play area, so its
 * abilities are the player's too ("effects that you as the Player will be able
 * to harness"). `PER_CHARACTER_ONLY` keeps one character's personal limits from
 * leaking onto the other.
 */
export function seatAbilities(state: GameState, seat: number): readonly CharacterAbility[] {
  const main = characterAbilities(state, seat);
  const partner = partnerAbilities(state, seat).filter(a => !PER_CHARACTER_ONLY.has(a.kind));
  if (main.length === 0) return partner;
  if (partner.length === 0) return main;
  return [...main, ...partner];
}

/**
 * True when the seat is obliged to Explore this turn: Wesker L2's `mustExplore`
 * or Rachael Foley (CH-000) L1's `exploresRequiredThisTurn`. Shared by the
 * endTurn validator and the bot's "never volunteer an unarmed explore" filter.
 */
export function mustExploreNow(state: GameState, seat: number): boolean {
  const player = state.seats[seat];
  if (player === undefined) return false;
  if (player.mustExplore === true || (player.exploresRequiredThisTurn ?? 0) > 0) return true;
  // Back For More Co-Op: from the first non-safe Round every Player must
  // Explore at least once on their own turn.
  return b4mMustExplore(state, seat);
}

/**
 * Rachael Foley (CH-000) L1: pay down a seat's Explore debt by `spent`
 * (floored at 0). A no-op when the seat owes nothing.
 */
export function payExploreDebt(state: GameState, seat: number, spent: number): GameState {
  const player = state.seats[seat];
  if (player === undefined || (player.exploresRequiredThisTurn ?? 0) <= 0) return state;
  return {
    ...state,
    seats: state.seats.map(x => (x.seat === seat
      ? { ...x, exploresRequiredThisTurn: Math.max((x.exploresRequiredThisTurn ?? 0) - spent, 0) }
      : x)),
  };
}

/** The Main or Partner's own card def plus the level it has resolved to. */
export interface CharacterAbilitySource {
  readonly def: CardDef;
  readonly level: 0 | 1 | 2;
}

/**
 * Resolve the Main or Partner character's def and level, for actions that name
 * a character (`useCharacterAbility`). The Partner's level follows the Main
 * character's Decorations (Alliance Partner Modification), so it is derived
 * rather than read off PlayerState.
 */
export function characterSource(
  state: GameState,
  seat: number,
  character: 'main' | 'partner',
): CharacterAbilitySource | undefined {
  const player = state.seats[seat];
  if (player === undefined) return undefined;
  const instanceId = character === 'partner' ? player.partnerInstanceId : player.characterInstanceId;
  if (instanceId === undefined) return undefined;
  const inst = state.cards[instanceId];
  if (inst === undefined) return undefined;
  const def = state.cardDefs[inst.cardId];
  if (def === undefined) return undefined;
  const level = character === 'partner'
    ? levelForDecorations(def.level1At, def.level2At, player.decorations)
    : player.level;
  return { def, level };
}

/**
 * Abilities of whichever character is leading the Explore.
 *
 * The leading character is the one fighting, so its restrictions and bonuses
 * apply — not the other character's. Before partner mode this was always the
 * Main character; `partnerLeading`/`action.leader` only decide who takes the
 * damage, so a partner-led explore must also resolve its own abilities.
 */
export function leaderAbilities(
  state: GameState,
  seat: number,
  leader: 'main' | 'partner',
): readonly CharacterAbility[] {
  return leader === 'partner' ? partnerAbilities(state, seat) : characterAbilities(state, seat);
}

/**
 * Ammo requirement of one weapon for this seat, after ammoReqReduction
 * abilities (Leon L1 pistols -10, Sheva L2 rifles -20). Never below 0.
 */
export function ammoReqForWeapon(
  abilities: readonly CharacterAbility[],
  def: CardDef | undefined,
  extraTags: readonly string[] = [],
): number {
  const base = def?.ammoReq ?? 0;
  const tags = new Set<string>(def?.weaponTags ?? []);
  for (const t of extraTags) tags.add(t);
  let reduction = 0;
  for (const ability of abilities) {
    if (ability.kind === 'ammoReqReduction' && tags.has(ability.tag)) {
      reduction += ability.amount;
    }
  }
  return Math.max(base - reduction, 0);
}

/** Total ammo required for an explore's weapon set (ability-aware). */
export function requiredAmmoForWeapons(
  state: GameState,
  seat: number,
  weaponIds: readonly string[],
  defs: (id: string) => CardDef | undefined,
  /** Leading character's abilities; omitted means the Main character's. */
  abilities?: readonly CharacterAbility[],
  /**
   * Ammo allocated to each `xAmmo` weapon (Gatling Gun et al.). For those the
   * allocation IS the cost, replacing the printed `ammoReq`. Omitted means 0.
   */
  ammoByWeapon?: Readonly<Record<string, number>>,
): number {
  const abils = abilities ?? characterAbilities(state, seat);
  const total = weaponIds.reduce((sum, id) => {
    const def = defs(id);
    if (def?.xAmmo === true) {
      return sum + Math.min(ammoByWeapon?.[id] ?? 0, def.ammoCap ?? Infinity);
    }
    return sum + ammoReqForWeapon(abils, def, effectiveWeaponTags(state, seat, id));
  }, 0);
  const pistols = weaponIds.filter(id => (defs(id)?.weaponTags ?? []).includes('pistol')).length;
  return Math.max(total - pistolExploreAmmoDiscount(abils, pistols), 0);
}

/** Cost of a card for this seat after any weaponBuyCostReduction (Mikhail
 * Victor L1: all weapons -amount; Billy Coen L1: only weapons carrying the
 * reduction's tag). Called from validate's affordability check, the buy apply
 * path, and the bot's affordable-piles pricing so one rule answers everywhere.
 */
export function buyCostAfterReduction(
  abilities: readonly CharacterAbility[],
  def: CardDef | undefined,
  /** b4m-ch-022 Agent L1: the card type he chose at Level 1. */
  chosenCardType?: string,
): number {
  if (def === undefined || def.cost === undefined) return def?.cost ?? 0;
  let cost = def.cost;
  // b4m-ch-012 Piers Nivans L1: Ammunition cards cost 10 less to Buy.
  if (def.type === 'ammunition') {
    const ammoReduction = abilities.find(a => a.kind === 'ammoBuyCostReduction');
    if (ammoReduction !== undefined && ammoReduction.kind === 'ammoBuyCostReduction') {
      cost = Math.max(0, cost - ammoReduction.amount);
    }
  } else if (def.type === 'weapon') {
    const reduction = abilities.find(a => a.kind === 'weaponBuyCostReduction');
    if (reduction !== undefined && reduction.kind === 'weaponBuyCostReduction'
        && (reduction.tag === undefined || (def.weaponTags ?? []).includes(reduction.tag))) {
      cost = Math.max(0, cost - reduction.amount);
    }
  }
  // b4m-ch-022 Agent L1: cards of the chosen type cost 10 less.
  if (chosenCardType !== undefined && def.type === chosenCardType) {
    const typeReduction = abilities.find(a => a.kind === 'chosenCardTypeBuyDiscount');
    if (typeReduction !== undefined && typeReduction.kind === 'chosenCardTypeBuyDiscount') {
      cost = Math.max(0, cost - typeReduction.amount);
    }
  }
  return cost;
}

/**
 * Flat damage bonus from passive abilities for one attack:
 * - weaponTagPlusDamage per matching weapon (Barry L2 magnums +20,
 *   Krauser L2 knives +5)
 * - explosivesPlusDamage per explosive weapon used (Jill L1 +5; FAQ: it
 *   applies to each explosive, including the Grenade)
 * - weaponPlusDamagePerInfectedFought: amount x infectedFought (Chris L2 —
 *   "1 weapon gets +5 per Infected he is fighting"; applied to the total,
 *   equivalent to one weapon receiving it)
 */
export function passiveDamageBonus(
  abilities: readonly CharacterAbility[],
  weaponDefs: readonly (CardDef | undefined)[],
  infectedFought: number,
  handCount: number = 0,
  /** b4m-ch-022 Agent L2: the Weapon type he chose at Level 2. */
  chosenWeaponType?: string,
): number {
  let bonus = 0;
  for (const ability of abilities) {
    if (ability.kind === 'weaponTagPlusDamage') {
      for (const def of weaponDefs) {
        if (def !== undefined && (def.weaponTags ?? []).includes(ability.tag)) {
          bonus += ability.amount;
        }
      }
    }
    if (ability.kind === 'explosivesPlusDamage') {
      for (const def of weaponDefs) {
        if (def !== undefined && (def.weaponTags ?? []).includes('explosive')) {
          bonus += ability.amount;
        }
      }
    }
    if (ability.kind === 'weaponPlusDamagePerInfectedFought') {
      bonus += ability.amount * Math.max(infectedFought, 0);
    }
    if (ability.kind === 'weaponTagPlusDamagePerInfectedBattled') {
      // CU-002 Parker Luciani L2: EACH weapon carrying the tag gets
      // amount x Infected battled (per-weapon, unlike Chris L1's flat total).
      for (const def of weaponDefs) {
        if (def !== undefined && (def.weaponTags ?? []).includes(ability.tag)) {
          bonus += ability.amount * Math.max(infectedFought, 0);
        }
      }
    }
    if (ability.kind === 'plusDamagePerCardInHand') {
      bonus += ability.amount * Math.max(handCount, 0);
    }
    if (ability.kind === 'differentWeaponTypesDamageBonus') {
      const tags = new Set<string>();
      for (const def of weaponDefs) {
        for (const t of def?.weaponTags ?? []) tags.add(t);
      }
      if (tags.size >= 2) bonus += ability.amount;
    }
    // b4m-ch-001 Jake L2: using a Weapon with a printed 0 Ammo Requirement.
    if (ability.kind === 'exploreBonusIfZeroAmmoWeapon') {
      if (weaponDefs.some(def => def !== undefined && (def.ammoReq ?? 0) === 0)) {
        bonus += ability.amount;
      }
    }
    // b4m-ch-013 Leon L2: 2+ "Pistol" Weapons.
    if (ability.kind === 'pistolsExploreAmmoDiscountAndDamage') {
      const pistols = weaponDefs.filter(
        def => def !== undefined && (def.weaponTags ?? []).includes('pistol'),
      ).length;
      if (pistols >= ability.threshold) bonus += ability.amount;
    }
    // b4m-ch-022 Agent L2: a Knife plus the chosen Weapon type.
    if (ability.kind === 'knifeAndChosenWeaponTypeBonus' && chosenWeaponType !== undefined) {
      const hasKnife = weaponDefs.some(
        def => def !== undefined
          && (def.weaponType === 'knife' || (def.weaponTags ?? []).includes('knife')),
      );
      const hasChosen = weaponDefs.some(def => def?.weaponType === chosenWeaponType);
      if (hasKnife && hasChosen) bonus += ability.amount;
    }
  }
  return bonus;
}

/**
 * b4m-ch-013 Leon L2: the flat total Ammo discount when exploring with
 * `threshold` or more "Pistol" Weapons. Applied once to the explore total.
 */
export function pistolExploreAmmoDiscount(
  abilities: readonly CharacterAbility[],
  pistols: number,
): number {
  let discount = 0;
  for (const a of abilities) {
    if (a.kind === 'pistolsExploreAmmoDiscountAndDamage' && pistols >= a.threshold) {
      discount += a.ammoDiscount;
    }
  }
  return discount;
}

/** b4m-ch-019 Ada L1: 10 instead of 20 when a Maximum-Health reduction applies. */
export function halveMaxHpReduction(abilities: readonly CharacterAbility[]): boolean {
  return abilities.some(a => a.kind === 'halveMaxHpReduction');
}

/** Wesker L1: +Gold that turn whenever he Explores. */
export function exploreGoldBonus(abilities: readonly CharacterAbility[]): number {
  let gold = 0;
  for (const ability of abilities) {
    if (ability.kind === 'exploreGoldBonus') gold += ability.amount;
  }
  return gold;
}

/**
 * Claire: ammunition cards give extra Ammo (L1) / Gold (L2) when played.
 * Returns the extra pools for one ammo card (0/0 for non-ammo cards or
 * characters without the ability).
 */
export function ammunitionCardBonus(
  abilities: readonly CharacterAbility[],
  def: CardDef | undefined
): { readonly ammo: number; readonly gold: number } {
  if (def?.type !== 'ammunition') return { ammo: 0, gold: 0 };
  let ammo = 0;
  let gold = 0;
  for (const ability of abilities) {
    if (ability.kind === 'ammunitionBonus') {
      ammo += ability.ammoAmount;
      gold += ability.goldAmount;
    }
  }
  return { ammo, gold };
}

/**
 * Damage reduction vs Infected attacks for this seat (PR-001 Chris L1: -10).
 * Applied to damageTaken when an explore fails to defeat the Infected.
 */
export function infectedDamageReduction(abilities: readonly CharacterAbility[]): number {
  return abilities.reduce(
    (sum, a) => (a.kind === 'infectedDamageReduction' ? sum + a.amount : sum),
    0
  );
}

/**
 * CU-001 Ricardo Irving L2: "When Ricardo would take more than 30 Damage,
 * you can lower that Damage by 10. In that case, give 10 Damage to any
 * Character." Returns the reduction to apply to a hit of `amount`
 * (0 when the trigger does not fire).
 */
export function ricardoReduction(abilities: readonly CharacterAbility[], amount: number): number {
  for (const a of abilities) {
    if (a.kind === 'damageReductionAndGiveDamage' && amount > a.threshold) return a.reduction;
  }
  return 0;
}

/** The `give` amount for the Ricardo L2 side effect (0 when he has no such ability). */
export function ricardoGiveAmount(abilities: readonly CharacterAbility[]): number {
  for (const a of abilities) {
    if (a.kind === 'damageReductionAndGiveDamage') return a.give;
  }
  return 0;
}

/** AW-001 Albert Wesker L1: all damage received reduced by amount. */
export function allDamageReduction(abilities: readonly CharacterAbility[]): number {
  return abilities.reduce(
    (sum, a) => (a.kind === 'allDamageReduction' ? sum + a.amount : sum),
    0
  );
}

/** AW-001 Albert Wesker L2: +amount damage when exploring if HP <= threshold. */
export function exploreDamageIfHpAtMost(
  abilities: readonly CharacterAbility[],
  hp: number,
): number {
  for (const a of abilities) {
    if (a.kind === 'exploreDamageIfHpAtMost' && hp <= a.hpThreshold) return a.amount;
  }
  return 0;
}

/** B4M-CH-005 L2: +amount damage when exploring while at FULL Health. */
export function exploreBonusIfFullHp(
  abilities: readonly CharacterAbility[],
  hp: number,
  maxHp: number,
): number {
  let bonus = 0;
  for (const a of abilities) {
    if (a.kind === 'exploreBonusIfFullHp' && hp >= maxHp) bonus += a.amount;
  }
  return bonus;
}

/** cch-001 Allyson L2: +Damage equal to the gap between her printed starting
 *  Health and her current Health. `startingHp` is the CHARACTER's printed
 *  maxHp (`characterSource(...).def.maxHp`), so a revive's max-HP loss still
 *  counts as missing Health; healing never produces a negative bonus. */
export function exploreDamagePerMissingHp(
  abilities: readonly CharacterAbility[],
  startingHp: number,
  currentHp: number,
): number {
  if (!abilities.some(a => a.kind === 'exploreDamagePerMissingStartingHp')) return 0;
  return Math.max(0, startingHp - currentHp);
}

/** B4M-CH-004 L2: +amount damage per Character healed this turn. */
export function exploreDamagePerHealedCharacter(
  abilities: readonly CharacterAbility[],
  healedCount: number,
): number {
  let bonus = 0;
  for (const a of abilities) {
    if (a.kind === 'damagePerCharacterHealedThisTurn') bonus += a.amount * Math.max(healedCount, 0);
  }
  return bonus;
}

/** B4M-CH-005 L1: the Action cost of charging the Stun Rod (1 Action). */
export function stunRodChargeCost(abilities: readonly CharacterAbility[]): number {
  return abilities.some(a => a.kind === 'stunRodCharge') ? 1 : 0;
}

/** B4M-CH-005 L1: the +Damage a charged Stun Rod explore gets. */
export function stunRodChargeAmount(abilities: readonly CharacterAbility[]): number {
  let amount = 0;
  for (const a of abilities) {
    if (a.kind === 'stunRodCharge') amount += a.amount;
  }
  return amount;
}

/** Key identifying one CHARACTER (a Main and its Partner are two). */
export function healedCharacterKey(seat: number, character: 'main' | 'partner'): string {
  return `${seat}:${character}`;
}

/**
 * Record every Character whose Health ROSE between two states, for
 * B4M-CH-004 L2 ("+5 Damage for each Character that has been Healed this
 * turn"). A Character healed twice still counts once; a heal that was capped
 * at max Health (no actual rise) does not count.
 *
 * Called at the two turn boundaries: after every action, and at turn start
 * (which is where most heals land). Cleared by `startTurn`.
 */
export function applyHealTracking(prev: GameState, next: GameState): GameState {
  let healed: Set<string> | undefined;
  for (const seat of next.seats) {
    const before = prev.seats[seat.seat];
    if (before === undefined) continue;
    if (seat.hp > before.hp) {
      healed = healed ?? new Set(prev.healedCharactersThisTurn ?? []);
      healed.add(healedCharacterKey(seat.seat, 'main'));
    }
    if (seat.partnerInstanceId !== undefined) {
      const beforePartner = before.partnerHp ?? before.hp;
      const afterPartner = seat.partnerHp ?? seat.hp;
      if (afterPartner > beforePartner) {
        healed = healed ?? new Set(prev.healedCharactersThisTurn ?? []);
        healed.add(healedCharacterKey(seat.seat, 'partner'));
      }
    }
  }
  if (healed === undefined) return next;
  return { ...next, healedCharactersThisTurn: [...healed] };
}

/**
 * Damage reduction vs Weapon attacks for this seat (PR-001 Chris L2: -10).
 * No PvP weapon-attack action exists in the engine yet, so this is encoded
 * for completeness and stays dormant until character-vs-character attacks
 * are implemented.
 */
export function weaponDamageReduction(abilities: readonly CharacterAbility[]): number {
  return abilities.reduce(
    (sum, a) => (a.kind === 'weaponDamageReduction' ? sum + a.amount : sum),
    0
  );
}

/**
 * PR-009 Rebecca L2: while exploring, +amount damage per player (including
 * herself — the card says "each Player") with more than `threshold` cards
 * in hand.
 */
export function exploreBigHandBonus(
  abilities: readonly CharacterAbility[],
  seats: readonly { readonly hand: readonly string[]; readonly dead?: boolean }[]
): number {
  let bonus = 0;
  for (const ability of abilities) {
    if (ability.kind !== 'exploreDamagePerPlayerWithBigHand') continue;
    const count = seats.filter(s => !s.dead && s.hand.length > ability.threshold).length;
    bonus += ability.amount * count;
  }
  return bonus;
}

/**
 * PR-010 Hunk L2: while exploring, +amount damage when the play area holds
 * at least `minActions` Action cards.
 */
export function exploreActionsBonus(
  abilities: readonly CharacterAbility[],
  playAreaCardTypes: readonly string[],
  isActionType: (cardType: string) => boolean
): number {
  let bonus = 0;
  for (const ability of abilities) {
    if (ability.kind !== 'exploreBonusIfActionsInPlayArea') continue;
    const actions = playAreaCardTypes.filter(t => isActionType(t)).length;
    if (actions >= ability.minActions) bonus += ability.amount;
  }
  return bonus;
}

/** Jill L2: explosive weapons go to discard instead of being trashed. */
/**
 * Survival Knife (WE-005): "This Weapon gets +5 Damage for every other
 * 'Knife' Weapon used this turn." Counts Knife-tagged weapons the seat has
 * already used in EARLIER explores this turn (log scan back to the seat's
 * last endTurn; the in-flight explore is not in the log yet). Knives in the
 * current attack are counted separately by computeDamage.
 */
export function knifeWeaponsUsedThisTurn(state: GameState, seat: number): number {
  let count = 0;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const logged = state.log[i]?.action;
    if (logged === undefined) continue;
    if (logged.type === 'endTurn' && logged.seat === seat) break;
    if (logged.type === 'explore' && logged.seat === seat) {
      for (const weaponId of logged.weapons) {
        const inst = state.cards[weaponId];
        const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
        if ((def?.weaponTags ?? []).includes('knife')) count += 1;
      }
    }
  }
  return count;
}

/** CH-017 L2 / b4m-ch-011 L1: the reveal-time discard ability, if unused
 *  this round. The caller decides whether the revealed card qualifies and
 *  which cards the prompt may offer. */
export function revealDiscardForDamageAbility(
  state: GameState,
  seat: number,
): CharacterAbility | undefined {
  const player = state.seats[seat];
  if (player === undefined || player.dead || player.downed) return undefined;
  if (player.roundUsedAbilities?.revealHighHpDiscardForDamage === true) return undefined;
  return characterAbilities(state, seat).find(a =>
    a.kind === 'revealHighHpDiscardForDamage' || a.kind === 'revealDiscardWeaponForDamage');
}



/** Mark the reveal-time discard as used for the rest of the round. */
export function markRevealDiscardForDamageUsed(state: GameState, seat: number): GameState {
  return {
    ...state,
    seats: state.seats.map(s => (s.seat === seat
      ? { ...s, roundUsedAbilities: { ...(s.roundUsedAbilities ?? {}), revealHighHpDiscardForDamage: true } }
      : s)),
  };
}

/** cu-004 Ashley Graham L2: she sent an Infected of this card id to the
 *  bottom of the Mansion THIS turn (the record is stamped with the turn
 *  number it was bottomed on), so that Infected's effects do not apply to
 *  her for the rest of this turn. The stamp is the expiry: the next
 *  startTurn advances the turn number and the predicate goes false, even
 *  though the record itself is only cleared at a turn start. */
export function ashleyImmuneToInfected(state: GameState, seat: number, infectedCardId: string): boolean {
  const player = state.seats[seat];
  if (player === undefined) return false;
  return player.ashleyImmuneTo?.[infectedCardId] === state.turnNumber;
}

/** cu-005 Ashley Graham (Resolute) L1: while exploring, she only takes 5
 *  damage from each undefeated Infected; all of her Weapons get -10 Damage.
 *  Returns the damage reduction amount (5) if the ability is active. */
export function ashleyResoluteDamageReduction(
  state: GameState,
  seat: number,
  damage: number,
  isInfectedAttacker: boolean
): number {
  const player = state.seats[seat];
  if (player === undefined || player.dead || player.downed) return damage;
  const ability = characterAbilities(state, seat).find(a => a.kind === 'ashleyResoluteDamageReduction');
  if (!ability) return damage;
  // Only applies to damage from undefeated Infected (not weapon attacks)
  if (!isInfectedAttacker) return damage;
  // Ashley takes only 5 damage from each undefeated Infected
  return Math.min(damage, 5);
}

/** cu-005 Ashley Graham (Resolute) L1 weapon damage penalty: all Weapons get -10 Damage. */
export function ashleyResoluteWeaponDamagePenalty(state: GameState, seat: number): number {
  const ability = characterAbilities(state, seat).find(a => a.kind === 'ashleyResoluteDamageReduction');
  return ability ? -10 : 0;
}

/** cu-005 Ashley Graham (Resolute) L2: for every two Infected revealed
 *  during an Explore, Ashley may put one at the bottom of the Mansion. */
export function ashleyResoluteBottomInfectedPerTwo(state: GameState, seat: number): number {
  const ability = characterAbilities(state, seat).find(a => a.kind === 'ashleyResoluteBottomInfectedPerTwo');
  return ability ? 1 : 0; // Returns 1 meaning "can bottom 1 per 2 revealed"
}

/** CH-018: the low-Health draw is available this turn. */
export function helenaLowHpDrawAvailable(state: GameState, seat: number): boolean {
  const player = state.seats[seat];
  if (player === undefined || player.dead || player.downed) return false;
  if (!isOwnTurn(state, seat)) return false;
  const ability = characterAbilities(state, seat).find(a => a.kind === 'drawOncePerTurnIfHpAtMost');
  if (ability === undefined || ability.kind !== 'drawOncePerTurnIfHpAtMost') return false;
  if (player.hp > ability.hpThreshold) return false;
  return (Number(player.roundUsedAbilities?.drawOncePerTurnIfHpAtMost ?? 0)) < state.turnNumber;
}

/** CH-016 L2: the seat has the "choose a Player on Defeat" ability. */
export function hasChoosePlayerOnDefeat(state: GameState, seat: number): boolean {
  return characterAbilities(state, seat).some(a => a.kind === 'choosePlayerOnDefeatForCard');
}

export function revealHighHpInfectedBonusDamage(
  abilities: readonly CharacterAbility[],
  revealedHp: number
): number {
  let bonus = 0;
  for (const a of abilities) {
    if (a.kind !== 'revealHighHpInfectedBonusDamage') continue;
    if (revealedHp >= a.threshold) bonus += a.amount;
  }
  return bonus;
}

export function explosivesGoToDiscard(abilities: readonly CharacterAbility[]): boolean {
  return abilities.some(a => a.kind === 'explosivesGoToDiscardInsteadOfTrash');
}

/**
 * WE-030 Hand Cannon: "This card cannot be attached to characters." Any effect
 * that would attach it must leave it where it is instead.
 */
export function canAttachToCharacter(def: CardDef | undefined): boolean {
  return def?.cannotAttach !== true;
}

/** True when the weapon def is an explosive (tagged). */
export function actionBonus(
  abilities: readonly CharacterAbility[],
  def: CardDef | undefined
): number {
  if (def?.type !== 'action') return 0;
  let gold = 0;
  for (const ability of abilities) {
    if (ability.kind === 'actionBonus') gold += ability.amount;
  }
  return gold;
}

export const actionCardBonus = actionBonus;

/**
 * Rebecca L2: trash actions/effects are worth more gold when played.
 * Returns extra gold for an action card whose actionEffects include a trash
 * effect (deck thinning). 0 for non-trash actions or characters without
 * the ability.
 */
export function trashEffectBonus(
  abilities: readonly CharacterAbility[],
  def: CardDef | undefined
): number {
  if (def?.type !== 'action') return 0;
  const hasTrash = (def.actionEffects ?? []).some(e =>
    e.kind === 'trashUpToTwoFromDiscard' ||
    e.kind === 'trashHandCard' ||
    e.kind === 'upgradeAmmoBy30Gold'
  );
  if (!hasTrash) return 0;
  let gold = 0;
  for (const ability of abilities) {
    if (ability.kind === 'trashEffectBonus') gold += ability.amount;
  }
  return gold;
}

/** True when the weapon def is an explosive (tagged). */
export function isExplosive(def: CardDef | undefined): boolean {
  return def?.type === 'weapon' && (def.weaponTags ?? []).includes('explosive');
}

export function exploreOnInfectedDefeat(abilities: readonly CharacterAbility[]): number {
  return abilities.reduce((s, a) => (a.kind === 'exploreOnInfectedDefeat' ? s + a.amount : s), 0);
}

export function trashCardFromDiscardGainCardCostingUpTo20MoreOnInfectedDefeat(abilities: readonly CharacterAbility[]): boolean {
  return abilities.some(a => a.kind === 'trashCardFromDiscardGainCardCostingUpTo20MoreOnInfectedDefeat');
}

export function plusOneCardOnGainCard(abilities: readonly CharacterAbility[]): boolean {
  return abilities.some(a => a.kind === 'plusOneCardOnGainCard');
}

export function trashCardFromDiscardOnInfectedDefeat(abilities: readonly CharacterAbility[]): boolean {
  return abilities.some(a => a.kind === 'trashCardFromDiscardOnInfectedDefeat');
}

export function discardActionCardFromHandForPlusTwoCards(abilities: readonly CharacterAbility[]): boolean {
  return abilities.some(a => a.kind === 'discardActionCardFromHandForPlusTwoCards');
}
/**
 * Ada (Nightmare CH-043) L1: during your turn, if she takes damage, you get
 * +2 cards. `isSelfTurn` is false when the damaged seat is not the active
 * player (e.g. an opponent's AoE reveal effect), which never triggers this.
 */
export function cardsOnDamageTakenDuringTurn(abilities: readonly CharacterAbility[], isSelfTurn: boolean): number {
  if (!isSelfTurn) return 0;
  let draw = 0;
  for (const a of abilities) {
    if (a.kind === 'cardsOnDamageTakenDuringTurn') draw += a.amount;
  }
  return draw;
}

/**
 * Ada (Nightmare CH-043) L2: the HP to set when damage would reduce her to
 * 0 or less (10), or undefined when she has no such ability.
 */
export function setHpToOnLethal(abilities: readonly CharacterAbility[]): number | undefined {
  for (const a of abilities) {
    if (a.kind === 'setHpToOnLethal') return a.amount;
  }
  return undefined;
}

/**
 * Applies an HP loss, then Ada's L2 replacement: when the result would be
 * 0 or less, set it to `amount` instead (user ruling: applies EVERY time).
 * `seatDownedOrDead` skips the replacement so stray AoE damage cannot revive
 * a downed Ada for free.
 */
export function applyHpLoss(abilities: readonly CharacterAbility[], hp: number, amount: number, seatDownedOrDead = false): number {
  const next = Math.max(hp - amount, 0);
  if (next > 0 || seatDownedOrDead) return next;
  return setHpToOnLethal(abilities) ?? next;
}

/**
 * PR-006 Yoko Suzuki L2: a hit that would drop her to 0 or less instead reduces
 * her Maximum Health by `amount` and Heals her to full. Automatic, matching the
 * reading already applied to Ada's "when health would be reduced to 0 or less".
 * Returns the (possibly rewritten) state together with the resulting HP.
 */
export function applyYokoSubstitution(
  state: GameState,
  seat: number,
  hp: number,
): { readonly state: GameState; readonly hp: number } {
  if (hp > 0) return { state, hp };
  const player = state.seats[seat];
  const ability = player === undefined
    ? undefined
    : characterAbilities(state, seat).find(a => a.kind === 'lethalReduceMaxHpHealFull');
  if (player === undefined || ability === undefined || ability.kind !== 'lethalReduceMaxHpHealFull') {
    return { state, hp };
  }
  const newMax = Math.max(player.maxHp - ability.amount, 1);
  return {
    state: {
      ...state,
      seats: state.seats.map(x => (x.seat === seat ? { ...x, maxHp: newMax, hp: newMax } : x)),
      // Damage sites rebuild the seat from a snapshot, so the new Maximum
      // Health is also recorded for the end-of-action hook to re-apply.
      lethalSubstitution: { seat, maxHp: newMax },
    },
    hp: newMax,
  };
}

/**
 * Applies `amount` damage to `seat` through the shared HP-loss choke
 * point, intercepting CU-001 Ricardo Irving L2: a hit greater than the
 * threshold is provisionally lowered by `reduction` and the player is
 * asked to accept (deal `give` to the chosen Character) or decline (the
 * full hit lands — the resolver implements that as re-applying
 * `reduction`). Returns the state (with the prompt queued when the
 * trigger fired) and the resulting HP.
 */
/** Queue the CU-001 Ricardo Irving L2 accept/decline prompt. */
export function queueRicardoL2Prompt(state: GameState, seat: number, amount: number, reduce: number): GameState {
  const give = ricardoGiveAmount(characterAbilities(state, seat));
  const targets = state.seats.filter(s => !s.dead && !s.downed).map(s => String(s.seat));
  return {
    ...state,
    prompts: [...state.prompts, {
      id: `ricardo-l2-${seat}-v${state.version}`,
      seat,
      text: `Ricardo would take ${amount} Damage. Lower it by ${reduce} and give ${give} Damage to any Character?`,
      options: [...targets, 'Decline'],
      payload: { kind: 'ricardoL2', amount: String(amount), reduction: String(reduce), give: String(give) },
    }],
  };
}

/**
 * Applies `amount` damage to `hp` (the Character's current Health),
 * intercepting CU-001 Ricardo Irving L2: a hit greater than the
 * threshold is provisionally lowered by `reduction` and the player is
 * asked to accept (deal `give` to the chosen Character) or decline (the
 * full hit lands — the resolver implements that as re-applying
 * `reduction`). Returns the state (with the prompt queued when the
 * trigger fired) and the resulting HP.
 */
export function applyRicardoDamage(
  state: GameState,
  seat: number,
  hp: number,
  amount: number,
): { readonly state: GameState; readonly hp: number } {
  const player = state.seats[seat];
  if (player === undefined) return { state, hp };
  const abilities = characterAbilities(state, seat);
  const downed = player.downed || player.dead;
  const reduce = downed ? 0 : ricardoReduction(abilities, amount);
  const afterLoss = applyHpLoss(abilities, hp, Math.max(amount - reduce, 0), downed);
  // PR-006 Yoko Suzuki L2 intercepts a LETHAL hit before anything else sees it.
  const yoko = applyYokoSubstitution(state, seat, afterLoss);
  const nextHp = yoko.hp;
  if (reduce <= 0) return { state: yoko.state, hp: nextHp };
  return { state: queueRicardoL2Prompt(yoko.state, seat, amount, reduce), hp: nextHp };
}

/**
 * Luis Sera (Nightmare CH-036) L2: once he defeats an Infected, the player
 * may move any number of cards from the discard pile to the bottom of the
 * Inventory.
 */
export function movesDiscardToInventoryOnDefeat(abilities: readonly CharacterAbility[]): boolean {
  return abilities.some(a => a.kind === 'onDefeatMoveDiscardToInventoryBottom');
}

/**
 * Steve Burnside (Alliance CH-013) L1: recover `amount` HP at the start of
 * each turn (capped at max HP by the caller).
 */
export function healAtTurnStart(abilities: readonly CharacterAbility[]): number {
  let heal = 0;
  for (const a of abilities) {
    if (a.kind === 'healAtTurnStart') heal += a.amount;
  }
  return heal;
}

/**
 * Chris Redfield (Alliance CH-019) L1: -amount ammo requirement, but only
 * when the explore uses exactly one weapon.
 */
export function singleWeaponAmmoDiscount(abilities: readonly CharacterAbility[]): number {
  let amount = 0;
  for (const a of abilities) {
    if (a.kind === 'singleWeaponAmmoDiscount') amount += a.amount;
  }
  return amount;
}

/**
 * Chris Redfield (Alliance CH-019) L2: -amount ammo requirement for weapons
 * whose type is in the player's chosen set.
 */
export function chosenWeaponTypeAmmoDiscount(abilities: readonly CharacterAbility[]): number {
  let amount = 0;
  for (const a of abilities) {
    if (a.kind === 'chosenWeaponTypeAmmoDiscount') amount += a.amount;
  }
  return amount;
}

/**
 * Jill Valentine (Alliance CH-016) L1: +amount explore damage when her
 * partner has `threshold` or fewer cards attached. No partner -> no bonus.
 */
/**
 * Josh Stone (Alliance CH-012) L1: cannot use weapons costing maxCost or
 * more. Returns undefined when the character has no such restriction.
 */
export function weaponCostCap(abilities: readonly CharacterAbility[]): number | undefined {
  for (const a of abilities) {
    if (a.kind === 'weaponCostCap') return a.maxCost;
  }
  return undefined;
}

/**
 * Claire Redfield (Alliance CH-020) L1: +amount damage this turn when a
 * Green Herb or Red Herb is trashed from hand.
 */
export function herbTrashDamageBonus(abilities: readonly CharacterAbility[]): number {
  let amount = 0;
  for (const a of abilities) {
    if (a.kind === 'herbTrashDamageBonus') amount += a.amount;
  }
  return amount;
}

/** Mark Wilkins (Outbreak CH-024) L1: +amount damage when using threshold+ weapons. */
export function plusDamageIfTwoOrMoreWeapons(
  abilities: readonly CharacterAbility[],
  weaponCount: number,
): number {
  let bonus = 0;
  for (const a of abilities) {
    if (a.kind === 'plusDamageIfTwoOrMoreWeapons' && weaponCount >= a.threshold) bonus += a.amount;
  }
  return bonus;
}

/** Chris Redfield (Outbreak CH-028) L2: +amount explore damage when ammo > threshold. */
export function exploreBonusIfAmmoAbove(
  abilities: readonly CharacterAbility[],
  ammo: number,
): number {
  let bonus = 0;
  for (const a of abilities) {
    if (a.kind === 'exploreBonusIfAmmoAbove' && ammo > a.threshold) bonus += a.amount;
  }
  return bonus;
}

/**
 * FCH-002 HUNK L2: +amount damage to every weapon carrying the tag while the
 * seat's turn Ammo is above the threshold ("If you have more than 100 Ammo,
 * all your 'Machine Gun' Weapons get +10 Damage"). Per weapon, so it stacks
 * with each matching weapon used in the explore.
 */
export function plusTagDamageIfAmmoAbove(
  abilities: readonly CharacterAbility[],
  weaponDefs: readonly (CardDef | undefined)[],
  ammo: number,
): number {
  let bonus = 0;
  for (const ability of abilities) {
    if (ability.kind !== 'plusDamageForWeaponTagIfAmmoAbove' || ammo <= ability.threshold) continue;
    for (const def of weaponDefs) {
      if (def !== undefined && (def.weaponTags ?? []).includes(ability.tag)) bonus += ability.amount;
    }
  }
  return bonus;
}

/** CH-000 Rachael Foley L2: on Explore, +amount damage this turn when she has
 *  no Partner and her Health is at or below hpThreshold. ("No Partner" implies
 *  she is the Main character, so the seat's own hp is hers.) */
export function exploreDamageIfNoPartnerLowHp(
  abilities: readonly CharacterAbility[],
  partnerInstanceId: string | undefined,
  hp: number,
): number {
  if (partnerInstanceId !== undefined) return 0;
  let bonus = 0;
  for (const a of abilities) {
    if (a.kind === 'exploreDamageIfNoPartnerLowHp' && hp <= a.hpThreshold) bonus += a.amount;
  }
  return bonus;
}

/**
 * Rebecca Chambers (Outbreak CH-029) L2: when an effect decreases ANOTHER
 * character's Infection Level, she gets +1 card. Returns the seats that
 * should draw (never the character whose level dropped).
 */
export function seatsDrawingOnOtherInfectionDecrease(
  state: GameState,
  decreasedSeat: number,
): readonly number[] {
  const out: number[] = [];
  for (const s of state.seats) {
    if (s.seat === decreasedSeat || s.dead) continue;
    const inst = state.cards[s.characterInstanceId];
    const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
    const has = (def?.abilities ?? []).some(a => a.kind === 'drawWhenOtherInfectionDecreases' && a.level <= s.level);
    if (has) out.push(s.seat);
  }
  return out;
}

/** Apply Rebecca L2's +1 card for each qualifying seat. */
export function applyInfectionDecreaseDraws(state: GameState, decreasedSeat: number): GameState {
  let s = state;
  for (const seatIdx of seatsDrawingOnOtherInfectionDecrease(s, decreasedSeat)) {
    const p = s.seats[seatIdx] as PlayerState | undefined;
    if (p === undefined) continue;
    const d = drawWithReshuffle({ deck: p.inventory, discard: p.discard, count: 1, rngState: s.rngState });
    s = {
      ...s,
      rngState: d.rngState,
      seats: s.seats.map(x => (x.seat === seatIdx
        ? { ...x, hand: [...x.hand, ...d.hand], inventory: d.deck, discard: d.discard }
        : x)),
    };
  }
  return s;
}
/**
 * Jill Valentine (Outbreak CH-025) L2: while her Infection Level is 0 she
 * and her partner cannot be affected by any infection effects.
 */
export function isImmuneToInfectionEffects(
  abilities: readonly CharacterAbility[],
  infectionCards: readonly string[] | undefined,
): boolean {
  if ((infectionCards?.length ?? 0) !== 0) return false;
  return abilities.some(a => a.kind === 'immuneToInfectionAtLevelZero');
}
/** HUNK (Outbreak CH-030) L2: +amount base damage when Health <= threshold. */
export function baseDamageBonusIfHpAtMost(
  abilities: readonly CharacterAbility[],
  hp: number,
): number {
  let bonus = 0;
  for (const a of abilities) {
    if (a.kind === 'baseDamageBonusIfHpAtMost' && hp <= a.threshold) bonus += a.amount;
  }
  return bonus;
}
/** Carlos Oliveira (Alliance CH-011) L2: perfect-explore reward. */
export function hasPerfectExploreReward(abilities: readonly CharacterAbility[]): boolean {
  return abilities.some(a => a.kind === 'perfectExploreReward');
}
/** Claire Redfield (Alliance CH-020) L2: double all damage this turn. */
export function hasDoubleDamageOnBothHerbs(abilities: readonly CharacterAbility[]): boolean {
  return abilities.some(a => a.kind === 'doubleDamageOnBothHerbs');
}
/** Partner attach cap: 2 by default, Josh L2 adds 2. */
export function partnerAttachCap(abilities: readonly CharacterAbility[]): number {
  let cap = 2;
  for (const a of abilities) {
    if (a.kind === 'partnerAttachCapBonus') cap += a.amount;
  }
  return cap;
}
/** Hand cards the seat may attach to its Partner: Weapons and Actions. Shared by
 *  the validator, the enumerator and the guided attach prompt so the eligible
 *  set can never drift between them. */
export function attachEligibleHandCards(state: GameState, seat: number): readonly string[] {
  const player = state.seats[seat];
  if (player === undefined) return [];
  const eligible: string[] = [];
  for (const instanceId of player.hand) {
    const inst = state.cards[instanceId];
    const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
    if (def?.type === 'weapon' || def?.type === 'action') eligible.push(instanceId);
  }
  return eligible;
}
export function partnerAttachedDamageBonus(
  abilities: readonly CharacterAbility[],
  partnerAttached: readonly string[] | undefined,
): number {
  if (partnerAttached === undefined) return 0;
  let bonus = 0;
  for (const a of abilities) {
    if (a.kind === 'partnerAttachedCountDamageBonus' && partnerAttached.length <= a.threshold) bonus += a.amount;
  }
  return bonus;
}

/** CR-001 Claire Redfield L1 (TACTICIAN): flat +amount Buy. */
export function plusBuyBonus(abilities: readonly CharacterAbility[]): number {
  let bonus = 0;
  for (const a of abilities) {
    if (a.kind === 'plusBuyPassive') bonus += a.amount;
  }
  return bonus;
}

/** LK-001 Leon L2 (RAPID FIRE): every card in the seat's play area counts
 *  as a Pistol, so any "is this a pistol" check must read the effective
 *  tags rather than the printed weaponTags. Seat-wide — the Alliance shares
 *  one play area, so a Partner Leon's L2 covers it too (matching
 *  `maxWeaponUses`, which also reads the seat's abilities). */
export function playAreaCardsArePistols(state: GameState, seat: number): boolean {
  return seatAbilities(state, seat).some(a => a.kind === 'playAreaCardsArePistols');
}

export function effectiveWeaponTags(
  state: GameState,
  seat: number,
  instanceId: string,
  /**
   * Instance ids being played right now — an explore's weapon set. Playing a
   * weapon puts it in the play area, so L2 "all cards in your play area"
   * covers it. Without this, a weapon still in hand is not a Pistol even
   * though the explore is about to move it there, and Leon's L1 Dual Wield
   * never sees the two weapons he just played.
   */
  playedIds?: readonly string[],
): readonly string[] {
  const def = state.cardDefs[state.cards[instanceId]?.cardId ?? ''];
  const tags: string[] = [...(def?.weaponTags ?? [])];
  // CW-013 Pump-Action Shotgun: a tag GRANTED for this turn counts everywhere
  // the printed tag would.
  const granted = state.seats[seat]?.extraWeaponTags?.[instanceId];
  if (granted !== undefined) {
    for (const t of granted) if (!tags.includes(t)) tags.push(t);
  }
  if (!tags.includes('pistol')) {
    const player = state.seats[seat];
    const inPlayArea = (player?.playArea ?? []).includes(instanceId)
      || (playedIds !== undefined && playedIds.includes(instanceId));
    if (inPlayArea && playAreaCardsArePistols(state, seat)) {
      tags.push('pistol');
    }
  }
  return tags;
}

export function isPistolWeapon(
  state: GameState,
  seat: number,
  instanceId: string,
  playedIds?: readonly string[],
): boolean {
  return effectiveWeaponTags(state, seat, instanceId, playedIds).includes('pistol');
}

/** LK-001 Leon L1 (DUAL WIELD): +amount per pistol when using threshold+
 *  pistols in one explore. */
export function dualWieldBonus(
  state: GameState,
  seat: number,
  abilities: readonly CharacterAbility[],
  weaponIds: readonly string[],
): number {
  let bonus = 0;
  for (const a of abilities) {
    if (a.kind !== 'plusDamagePerPistolUsed') continue;
    const pistols = weaponIds.filter(id => isPistolWeapon(state, seat, id, weaponIds)).length;
    if (pistols >= a.threshold) bonus += a.amount * pistols;
  }
  return bonus;
}

/** CC-001 Claire Redfield L2: heal `heal` when the player defeats an
 *  Infected with a weapon carrying `tag`. */
export function healOnDefeatWithWeaponTag(
  state: GameState,
  seat: number,
  abilities: readonly CharacterAbility[],
  weaponIds: readonly string[],
): number {
  let heal = 0;
  for (const a of abilities) {
    if (a.kind !== 'healOnDefeatWithWeaponTag') continue;
    if (weaponIds.some(id => effectiveWeaponTags(state, seat, id, weaponIds).includes(a.tag))) heal += a.heal;
  }
  return heal;
}

/**
 * JM-001 Jake Muller L1: "When Jake takes more than -30 Damage, Trash the top
 * 2 cards from your Discard Pile." Returns the trigger spec, or undefined when
 * the seat's character has no such ability.
 */
export function trashTopFromDiscardOnBigHit(
  abilities: readonly CharacterAbility[],
): { readonly threshold: number; readonly count: number } | undefined {
  for (const a of abilities) {
    if (a.kind === 'trashTopFromDiscardOnBigHit') return { threshold: a.threshold, count: a.count };
  }
  return undefined;
}

/**
 * JM-001 Jake Muller L2: "Every Infected with more than 40 Health that Jake
 * defeats gets +1 Decoration." Returns the trigger spec, or undefined.
 */
export function plusDecorationOnDefeatHighHp(
  abilities: readonly CharacterAbility[],
): { readonly threshold: number; readonly amount: number } | undefined {
  for (const a of abilities) {
    if (a.kind === 'plusDecorationOnDefeatHighHp') return { threshold: a.threshold, amount: a.amount };
  }
  return undefined;
}

/**
 * The ids JM-001 Jake Muller L1 would trash for a hit of `damage`, or an empty
 * list when the trigger does not fire. Split out from the applier so callers
 * that rebuild the seat afterwards (the explore paths) can subtract the ids
 * from their own discard local instead of losing them.
 */
export function trashTopFromDiscardIds(
  state: GameState,
  seat: number,
  damage: number,
): readonly string[] {
  const player = state.seats[seat];
  if (player === undefined || player.dead || player.downed || damage <= 0) return [];
  const spec = trashTopFromDiscardOnBigHit(characterAbilities(state, seat));
  if (spec === undefined || damage <= spec.threshold) return [];
  return player.discard.slice(0, spec.count);
}

/**
 * Applies JM-001 Jake Muller L1 to a hit of `damage`: when the hit is greater
 * than the threshold, the top `count` cards of the seat's Discard Pile are
 * trashed (removed from the game). Returns the state unchanged when the
 * trigger does not fire or the seat has no such ability.
 *
 * The "top" of the Discard Pile is index 0, matching what the client shows as
 * the pile's face card (see ActionBar's `discardTopId`).
 */
export function applyTrashTopFromDiscardOnBigHit(
  state: GameState,
  seat: number,
  damage: number,
): GameState {
  const trashed = trashTopFromDiscardIds(state, seat, damage);
  if (trashed.length === 0) return state;
  return {
    ...state,
    seats: state.seats.map(s => (s.seat === seat
      ? { ...s, discard: s.discard.filter(id => !trashed.includes(id)) }
      : s)),
    removed: [...state.removed, ...trashed],
  };
}

/**
 * JM-001 Jake Muller L2: counts the Decoration bonus a seat earns for the
 * Infected in `defeatedIds` it just defeated — `amount` for each one whose
 * Health is greater than `threshold`.
 */
export function jakeDefeatDecorationBonus(
  state: GameState,
  seat: number,
  defeatedIds: readonly string[],
): number {
  const spec = plusDecorationOnDefeatHighHp(characterAbilities(state, seat));
  if (spec === undefined) return 0;
  let bonus = 0;
  for (const id of defeatedIds) {
    const inst = state.cards[id];
    const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
    if (def?.type === 'infected' && (def.hp ?? 0) > spec.threshold) bonus += spec.amount;
  }
  return bonus;
}
// ---------------------------------------------------------------------------
// B4M Chris Redfield prints (b4m-ch-007..009)
// ---------------------------------------------------------------------------

/** The fan cards' reactive abilities apply only during that character's OWN
 *  turn (Manny, 2026-11-15: they were designed for play modes this game does
 *  not have yet). */
function isOwnTurn(state: GameState, seat: number): boolean {
  return state.activeSeat === seat;
}

/**
 * B4M-CH-007 Chris L1 - "Once per round, when an Infected would deal any
 * Damage, you can lower that Damage's number by 10. In that case, Gain 1
 * 'Ammo x10'."
 *
 * Implemented as an automatic once-per-round reduction: the first time an
 * Infected deals Damage to him on his own turn in a round, that Damage is
 * lowered by `amount`. Returns the reduction to add to the explore damage
 * reduction (0 when it does not apply).
 */
/**
 * B4M-CH-005 Jill Valentine L1 / "All your 'Pistol' and 'Machine Gun' Weapons
 * get +10 Damage" - +amount damage to every weapon carrying any of the listed
 * tags. Per weapon, so it stacks with each matching weapon used in the explore.
 */
export function plusTagDamage(
  abilities: readonly CharacterAbility[],
  weaponDefs: readonly (CardDef | undefined)[],
): number {
  let bonus = 0;
  for (const ability of abilities) {
    if (ability.kind === 'plusDamageForWeaponTags') {
      for (const def of weaponDefs) {
        if (def === undefined) continue;
        for (const tag of def.weaponTags ?? []) {
          if (ability.tags.includes(tag)) {
            bonus += ability.amount;
            break;
          }
        }
      }
    } else if (ability.kind === 'plusDamageForWeaponTag') {
      // RC-002 Rebecca L2 / CC-002 Javier L2: single-tag +amount per matching
      // weapon. Mirrors the resolve (attachmentDamageByTag in actions.ts).
      for (const def of weaponDefs) {
        if (def === undefined) continue;
        if ((def.weaponTags ?? []).includes(ability.tag)) bonus += ability.amount;
      }
    }
  }
  return bonus;
}

/**
 * B4M-CH-005 Jill Valentine L2 - "When Jill would take any Damage, you can
 * Trash 1 card to negate the Damage."
 *
 * The explore holds the Character at her pre-damage Health and queues this
 * prompt (both single- and multi-explore, Main-leading explore damage only -
 * the partner-led, poison, trap, AoE and off-turn damage sites are not wired,
 * the same gap the other B4M prints document). The resolver trashes the
 * chosen hand card (the damage stays negated) or applies the loss (Decline).
 * The caller must check the ability is active (level-gated abilities list),
 * the hand is non-empty and `loss > 0` before calling.
 */
export function queueJillNegatePrompt(
  state: GameState,
  seat: number,
  loss: number,
  hand: readonly string[],
): GameState {
  return {
    ...state,
    prompts: [...state.prompts, {
      id: `jill-negate-${seat}-v${state.version}`,
      seat,
      text: `Jill would take ${loss} Damage. Trash 1 card to negate the Damage?`,
      options: [...hand, 'Decline'],
      payload: { kind: 'jillNegateDamage', loss: String(loss) },
    }],
  };
}

/**
 * CH-045 HUNK (Mercenaries) L1: "When Hunk would take any Damage, you can lower
 * that Damage by 20. In that case, Gain 1 'Ammo x10'."
 *
 * The reduction is a CHOICE, so the caller HOLDS the leading character at its
 * pre-damage Health (the same mechanism as Jill's trash-to-negate hold) and
 * queues this prompt; the resolver applies either the reduced or the full loss.
 * `leader` records whether the PARTNER was leading, because the loss lands on
 * `partnerHp` in that case.
 */
export function queueHunkReductionPrompt(
  state: GameState,
  seat: number,
  loss: number,
  amount: number,
  partnerLead: boolean,
  killerSeat?: number,
): GameState {
  return {
    ...state,
    prompts: [...state.prompts, {
      id: `hunk-reduce-${seat}-v${state.version}`,
      seat,
      text: `Hunk would take ${loss} damage — lower it by ${amount} and gain 1 'Ammo x10'?`,
      options: [`Lower by ${amount}`, 'Decline'],
      payload: {
        kind: 'hunkDamageReduction', loss: String(loss), amount: String(amount), leader: partnerLead ? 'partner' : 'main',
        ...(killerSeat !== undefined ? { killerSeat: String(killerSeat) } : {}),
      },
    }],
  };
}

/**
 * CC-003 Svetlana Belikova L1: "Whenever Svetlana would take damage, you may
 * remove an XP to reduce it by 20."
 *
 * Same hold-and-settle shape as CH-045 HUNK / CH-049 Wesker: the caller keeps
 * the leading Character at its pre-damage Health and queues this prompt; the
 * resolver spends 1 XP and applies the reduced loss, or applies the full loss
 * on Decline (and when the seat no longer has XP at resolution time).
 */
export function queueXpDamageReductionPrompt(
  state: GameState,
  seat: number,
  loss: number,
  amount: number,
  partnerLead: boolean,
  killerSeat?: number,
): GameState {
  return {
    ...state,
    prompts: [...state.prompts, {
      id: `xp-reduce-${seat}-v${state.version}`,
      seat,
      text: `Svetlana would take ${loss} damage — remove 1 XP to reduce it by ${amount}?`,
      options: [`Remove 1 XP (reduce by ${amount})`, 'Decline'],
      payload: {
        kind: 'xpDamageReduction', loss: String(loss), amount: String(amount), leader: partnerLead ? 'partner' : 'main',
        ...(killerSeat !== undefined ? { killerSeat: String(killerSeat) } : {}),
      },
    }],
  };
}

/**
 * CH-049 ALBERT WESKER (Mercenaries) L1: "When Albert would take any damage
 * while exploring, you may lower that damage by 10 for every card in your hand."
 *
 * Same hold-and-settle shape as CH-045; there is no printed cost, so accepting
 * only lowers the loss. `amount` is already `10 x cards in hand`.
 */
export function queueWeskerReductionPrompt(
  state: GameState,
  seat: number,
  loss: number,
  amount: number,
  partnerLead: boolean,
): GameState {
  return {
    ...state,
    prompts: [...state.prompts, {
      id: `wesker-reduce-${seat}-v${state.version}`,
      seat,
      text: `Albert would take ${loss} damage — lower it by ${amount}?`,
      options: [`Lower by ${amount}`, 'Decline'],
      payload: { kind: 'weskerDamageReduction', loss: String(loss), amount: String(amount), leader: partnerLead ? 'partner' : 'main' },
    }],
  };
}

/**
 * B4M-CH-007 CHRIS REDFIELD L1 (Mercenaries): "Once per round, the first
 * Infected Damage he takes on his own turn is lowered by 10. In that case, gain
 * 1 'Ammo x10'." Same hold-and-settle shape; accepting also consumes the once-
 * per-round latch and pays the Ammo.
 */
export function queueChrisL1ReductionPrompt(
  state: GameState,
  seat: number,
  loss: number,
  amount: number,
  partnerLead: boolean,
): GameState {
  return {
    ...state,
    prompts: [...state.prompts, {
      id: `chris-l1-reduce-${seat}-v${state.version}`,
      seat,
      text: `Chris would take ${loss} damage — lower it by ${amount} and gain 1 'Ammo x10'?`,
      options: [`Lower by ${amount}`, 'Decline'],
      payload: { kind: 'chrisL1DamageReduction', loss: String(loss), amount: String(amount), leader: partnerLead ? 'partner' : 'main' },
    }],
  };
}

/** The MA-054o Kevlar Jacket attached to this seat's Main, if any. */
export function attachedKevlarId(state: GameState, seat: number): string | undefined {
  const player = state.seats[seat];
  if (player === undefined) return undefined;
  return player.attached.find(id => state.cards[id]?.cardId === 'ma-054o');
}

/** An AC-012 Struggle for Survival in this seat's hand, if any. */
export function heldAc012Id(state: GameState, seat: number): string | undefined {
  const player = state.seats[seat];
  if (player === undefined) return undefined;
  return player.hand.find(id => state.cards[id]?.cardId === 'ac-012');
}

/** An AC-008 Back to Back in this seat's hand, if any (Versus reaction). */
export function heldAc008Id(state: GameState, seat: number): string | undefined {
  const player = state.seats[seat];
  if (player === undefined) return undefined;
  return player.hand.find(id => state.cards[id]?.cardId === 'ac-008');
}

/**
 * AC-008 BACK TO BACK (Premier, Versus only): "Discard this card from your
 * Hand to lower the Damage of 1 opposing Weapon by 20." Asked on an opponent
 * holding the card while an attack resolves; the target is held at pre-attack
 * Health and the resolver applies the reduced (or full, on decline) loss.
 */
export function queueAc008Prompt(
  state: GameState,
  seat: number,
  loss: number,
  amount: number,
  cardId: string,
  targetSeat: number,
  killerSeat?: number,
): GameState {
  return {
    ...state,
    prompts: [...state.prompts, {
      id: `ac008-${seat}-v${state.version}`,
      seat,
      text: 'Discard Back to Back to lower this attack by 20 Damage?',
      options: ['Reduce damage by 20', 'Decline'],
      payload: {
        kind: 'ac008BackToBack',
        loss: String(loss),
        amount: String(amount),
        instanceId: cardId,
        targetSeat: String(targetSeat),
        ...(killerSeat !== undefined ? { killerSeat: String(killerSeat) } : {}),
      },
    }],
  };
}

/**
 * CH-023 DAVID KING L2 (Outbreak): the Knife weapons in this seat's Discard
 * Pile. "When you play a Knife Weapon from your Hand, move a Knife Weapon from
 * your Discard Pile to your Play Area."
 */
export function discardKnives(state: GameState, seat: number): string[] {
  const player = state.seats[seat];
  if (player === undefined) return [];
  return player.discard.filter(id => {
    const cd = state.cardDefs[state.cards[id]?.cardId ?? ''];
    return cd?.type === 'weapon' && (cd.weaponTags ?? []).includes('knife');
  });
}

/**
 * AC-012 STRUGGLE FOR SURVIVAL (Premier): "You can Discard this card from your
 * Hand to lower the Damage of 1 Weapon being used costing 40 Gold or less to 0."
 *
 * A reactive window asked on the seat HOLDING the card while an opponent's
 * attack is resolving. The target is held at pre-attack Health and the resolver
 * zeroes the hit (accept) or applies the full loss (decline). `targetSeat` rides
 * along because the damage lands on a different seat than the one answering.
 */
export function queueAc012Prompt(
  state: GameState,
  seat: number,
  loss: number,
  cardId: string,
  targetSeat: number,
  killerSeat?: number,
): GameState {
  return {
    ...state,
    prompts: [...state.prompts, {
      id: `ac012-${seat}-v${state.version}`,
      seat,
      text: `Discard Struggle for Survival to set this weapon's damage to 0?`,
      options: ['Set damage to 0', 'Decline'],
      payload: {
        kind: 'ac012Struggle',
        loss: String(loss),
        amount: String(loss),
        instanceId: cardId,
        targetSeat: String(targetSeat),
        ...(killerSeat !== undefined ? { killerSeat: String(killerSeat) } : {}),
      },
    }],
  };
}

/**
 * IN-004 SLOUGH ARMOR (Outbreak): "When your infected character is attacked,
 * you may discard this card from your hand. If you do, reduce the damage of one
 * weapon being used by 20."
 *
 * Asked on the ATTACKED seat. `instanceId` rides along so the resolver can
 * discard it from that seat's hand only when accepted.
 */
export function queueSloughArmorPrompt(
  state: GameState,
  seat: number,
  loss: number,
  amount: number,
  armorId: string,
  killerSeat?: number,
): GameState {
  return {
    ...state,
    prompts: [...state.prompts, {
      id: `slough-${seat}-v${state.version}`,
      seat,
      text: `Discard the Slough Armor to reduce this attack by ${amount}?`,
      options: [`Reduce by ${amount}`, 'Decline'],
      payload: {
        kind: 'sloughArmor',
        loss: String(loss),
        amount: String(amount),
        instanceId: armorId,
        ...(killerSeat !== undefined ? { killerSeat: String(killerSeat) } : {}),
      },
    }],
  };
}

/**
 * MA-054o KEVLAR JACKET (Outbreak): "When that character would receive any
 * damage, you may move this card to the bottom of the mansion. If you do, that
 * character receives no damage during this turn."
 *
 * A CHOICE that fully prevents the hit (rather than lowering it), and consumes
 * the jacket. Same hold-and-settle shape; `instanceId` rides along so the
 * resolver can move the jacket. `killerSeat` rides along for the Versus attack
 * site, so the resolver can perform the Versus defeat / trophy transfer on a
 * declined lethal hit (the same way the Slough Armor / HUNK / AC windows do).
 */
export function queueKevlarJacketPrompt(
  state: GameState,
  seat: number,
  loss: number,
  jacketId: string,
  partnerLead: boolean,
  killerSeat?: number,
): GameState {
  return {
    ...state,
    prompts: [...state.prompts, {
      id: `kevlar-${seat}-v${state.version}`,
      seat,
      text: `Move the Kevlar Jacket to the bottom of the Mansion to prevent ${loss} damage?`,
      options: ['Prevent the damage', 'Decline'],
      payload: {
        kind: 'kevlarJacket',
        loss: String(loss),
        amount: String(loss),
        instanceId: jacketId,
        leader: partnerLead ? 'partner' : 'main',
        ...(killerSeat !== undefined ? { killerSeat: String(killerSeat) } : {}),
      },
    }],
  };
}

/**
 * B4M-CH-007 Chris Redfield L1 (Mercenaries): "Once per round, the first
 * Infected Damage he takes on his own turn is lowered by 10. In that case, gain
 * 1 'Ammo x10'."
 *
 * Evaluated against the LEADER's abilities (a partner-led explore can be led by
 * Chris) and gated on the seat's own turn and the shared round latch.
 */
export function leaderInfectedReduction(
  state: GameState,
  seat: number,
  abilities: readonly CharacterAbility[],
): number {
  const player = state.seats[seat];
  if (player === undefined || player.dead || player.downed) return 0;
  if (!isOwnTurn(state, seat)) return 0;
  const ability = abilities.find(a => a.kind === 'infectedDamageReductionOncePerRoundGainAmmo');
  if (ability === undefined || ability.kind !== 'infectedDamageReductionOncePerRoundGainAmmo') return 0;
  if (player.roundUsedAbilities?.infectedDamageReductionOncePerRoundGainAmmo === true) return 0;
  return ability.amount;
}

/** Mark B4M-CH-007 L1 as used for the rest of the round. */
export function markChrisL1ReductionUsed(state: GameState, seat: number): GameState {
  return {
    ...state,
    seats: state.seats.map(s => (s.seat === seat
      ? { ...s, roundUsedAbilities: { ...(s.roundUsedAbilities ?? {}), infectedDamageReductionOncePerRoundGainAmmo: true } }
      : s)),
  };
}

/**
 * b4m-ch-014 Leon L2: "Once per round, when an Infected would deal any Damage,
 * you can lower that Damage's number by 20. In that case, Leon takes 10
 * Damage." Returns the reduction (0 when unavailable/unused).
 */
export function leaderInfectedSelfDamageReduction(
  state: GameState,
  seat: number,
  abilities: readonly CharacterAbility[],
): { readonly reduce: number; readonly selfDamage: number } {
  const player = state.seats[seat];
  if (player === undefined || player.dead || player.downed) return { reduce: 0, selfDamage: 0 };
  if (!isOwnTurn(state, seat)) return { reduce: 0, selfDamage: 0 };
  const ability = abilities.find(a => a.kind === 'infectedDamageReductionOncePerRoundSelfDamage');
  if (ability === undefined || ability.kind !== 'infectedDamageReductionOncePerRoundSelfDamage') {
    return { reduce: 0, selfDamage: 0 };
  }
  if (player.roundUsedAbilities?.infectedDamageReductionOncePerRoundSelfDamage === true) {
    return { reduce: 0, selfDamage: 0 };
  }
  return { reduce: ability.amount, selfDamage: ability.selfDamage };
}

/** Mark b4m-ch-014 Leon L2 as used for the rest of the round. */
export function markLeonL2ReductionUsed(state: GameState, seat: number): GameState {
  return {
    ...state,
    seats: state.seats.map(s => (s.seat === seat
      ? { ...s, roundUsedAbilities: { ...(s.roundUsedAbilities ?? {}), infectedDamageReductionOncePerRoundSelfDamage: true } }
      : s)),
  };
}

/** Queue the b4m-ch-014 Leon L2 reduction choice, holding the damage. */
export function queueLeonL2ReductionPrompt(
  state: GameState,
  seat: number,
  loss: number,
  amount: number,
  selfDamage: number,
  partnerLead: boolean,
): GameState {
  return {
    ...state,
    prompts: [...state.prompts, {
      id: `leon-l2-reduce-${seat}-v${state.version}`,
      seat,
      text: `Lower this Infected Damage by ${amount}, then Leon takes ${selfDamage} Damage?`,
      options: [`Reduce by ${amount}`, 'Decline'],
      payload: {
        kind: 'leonL2DamageReduction',
        loss: String(loss),
        amount: String(amount),
        selfDamage: String(selfDamage),
        leader: partnerLead ? 'partner' : 'main',
      },
    }],
  };
}

/**
 * B4M-CH-008 Chris L1 - "If an Infected dealt Damage this round, Chris does
 * +10 Damage this turn. If a Character is face down, Chris does +20 Damage
 * instead." Computed at the start of his turn from the round flag.
 */
export function chrisL1TurnDamageBonus(state: GameState, seat: number): number {
  const player = state.seats[seat];
  if (player === undefined) return 0;
  const ability = characterAbilities(state, seat).find(a => a.kind === 'turnDamageIfInfectedDealtDamageThisRound');
  if (ability === undefined || ability.kind !== 'turnDamageIfInfectedDealtDamageThisRound') return 0;
  if (state.infectedDamageThisRound !== true) return 0;
  return state.seats.some(s => s.downed) ? ability.downedAmount : ability.amount;
}

/** bo-001 Bill L1: +amount Damage taken when an explore does not defeat the
 *  Infected (a penalty, not a reduction — this is ADDED to incoming damage). */
export function extraDamageTakenWhenNotDefeated(abilities: readonly CharacterAbility[]): number {
  const a = abilities.find(x => x.kind === 'extraDamageTakenWhenNotDefeated');
  return a !== undefined && a.kind === 'extraDamageTakenWhenNotDefeated' ? a.amount : 0;
}

/** bo-001 Bill L2: +amount Damage for every unused Action available. */
export function plusDamagePerUnusedAction(abilities: readonly CharacterAbility[], actionsLeft: number): number {
  const a = abilities.find(x => x.kind === 'plusDamagePerUnusedAction');
  return a !== undefined && a.kind === 'plusDamagePerUnusedAction' ? a.amount * Math.max(actionsLeft, 0) : 0;
}

/** fr-001 Francis L1: if the hand is empty, one weapon he uses gets +amount
 *  damage. Implemented as a flat explore bonus (a single +amount to one weapon
 *  is +amount of total damage in every case this engine models). */
export function emptyHandDamage(abilities: readonly CharacterAbility[], handLength: number): number {
  const a = abilities.find(x => x.kind === 'plusDamageIfEmptyHand');
  return a !== undefined && a.kind === 'plusDamageIfEmptyHand' && handLength === 0 ? a.amount : 0;
}

/** ch-005q Jill L1: +amount Damage per Action card she discarded this turn
 *  (played Action cards never count — they sit in the play area). */
export function actionDiscardDamage(abilities: readonly CharacterAbility[], count: number): number {
  const a = abilities.find(x => x.kind === 'plusDamagePerActionDiscardedThisTurn');
  return a !== undefined && a.kind === 'plusDamagePerActionDiscardedThisTurn' ? a.amount * count : 0;
}

/**
 * Fan character (ch-006a Aya Brea) L1: "When Aya attacks with a Rifle and a
 * Knife weapon, she deals an additional +10 damage." Both tags must be present
 * across the attack's weapon set (one weapon carrying both also qualifies).
 * `weaponTags` is the union of the granted tags of every weapon in the explore.
 */
export function rifleAndKnifeBonus(
  abilities: readonly CharacterAbility[],
  weaponTags: readonly string[],
): number {
  let bonus = 0;
  const have = new Set<string>(weaponTags);
  for (const a of abilities) {
    if (a.kind !== 'plusDamageWithRifleAndKnife') continue;
    if (a.tags.every(t => have.has(t))) bonus += a.amount;
  }
  return bonus;
}

/**
 * Fan character (ch-006b Aya Brea) L1: "If Aya is battling more than one
 * Infected, she deals an additional +5 damage for each character in the game."
 * Scales with the EXPLORE's Infected count and the number of characters in the
 * game (every seat, alive or not — "in the game" is not "alive"). Returns 0 for
 * a single-Infected engagement.
 */
export function multiExplorePerPlayerBonus(
  abilities: readonly CharacterAbility[],
  infectedBattled: number,
  characterCount: number,
): number {
  let bonus = 0;
  for (const a of abilities) {
    if (a.kind !== 'plusDamagePerMultiExplorePerPlayer') continue;
    // `infectedBattled > 1` is the card's own "more than one Infected" gate, so
    // a single-Infected engagement pays nothing no matter how many characters
    // are in the game.
    if (infectedBattled > 1) bonus += a.amount * Math.max(characterCount, 0);
  }
  return bonus;
}

/**
 * Aya Brea (ch-006a / ch-006b) L2: "Once, on your turn, you can use an ability
 * of another character on the table."
 *
 * Ruling (Manny): this follows the Alliance Partner Modification — the seat may
 * trigger ONE legal MANUAL ability belonging to ANOTHER character. Passive
 * bonuses and any "at the beginning of your turn" prompt abilities stay out.
 * The latch is a per-turn flag (`usedAnotherCharacterThisTurn`), so it expires
 * with the turn; the log scan in validate stops a second activation.
 */
export function useAnotherCharacterAvailable(state: GameState, seat: number): boolean {
  const player = state.seats[seat];
  if (player === undefined || player.dead || player.downed) return false;
  if (!characterAbilities(state, seat).some(a => a.kind === 'useAnotherCharactersAbility')) return false;
  return player.usedAnotherCharacterThisTurn !== true;
}

/** Mark Aya's once-per-turn "another character's ability" as spent. */
export function markUseAnotherCharacterUsed(state: GameState, seat: number): GameState {
  return {
    ...state,
    seats: state.seats.map(s => (s.seat === seat ? { ...s, usedAnotherCharacterThisTurn: true } : s)),
  };
}

/**
 * B4M-CH-008 Chris L2 - "Once per round, when an Infected is not Defeated,
 * you can put it on top of the Mansion (even if it's the BOSS)." Automatic:
 * the first not-defeated Infected on his own turn in a round goes on top.
 */
export function chrisL2TopOfMansion(state: GameState, seat: number): boolean {
  const player = state.seats[seat];
  if (player === undefined || player.dead || player.downed) return false;
  if (!isOwnTurn(state, seat)) return false;
  if (!characterAbilities(state, seat).some(a => a.kind === 'notDefeatedInfectedToMansionTopOncePerRound')) return false;
  return player.roundUsedAbilities?.notDefeatedInfectedToMansionTopOncePerRound !== true;
}

/**
 * Fan character (b4m-ch-015 Leon): is the trash-claim still available this
 * round? Uses the shared round mechanism (`roundUsedAbilities`), which the
 * turn-start code clears for every seat when the turn circles back to the
 * first living player.
 */
export function leonTrashClaimAvailable(state: GameState, seat: number): boolean {
  const player = state.seats[seat];
  if (player === undefined || player.dead || player.downed) return false;
  if (!characterAbilities(state, seat).some(a => a.kind === 'takeTrashedCardFromOtherPlayerOncePerRound')) return false;
  return player.roundUsedAbilities?.takeTrashedCardFromOtherPlayerOncePerRound !== true;
}

/** Mark Leon's trash-claim as used for the rest of the round. */
export function markLeonTrashClaimUsed(state: GameState, seat: number): GameState {
  return {
    ...state,
    seats: state.seats.map(s => (s.seat === seat
      ? { ...s, roundUsedAbilities: { ...(s.roundUsedAbilities ?? {}), takeTrashedCardFromOtherPlayerOncePerRound: true } }
      : s)),
  };
}

/** Mark B4M-CH-008 L2 as used for the rest of the round. */
export function markChrisL2TopUsed(state: GameState, seat: number): GameState {
  return {
    ...state,
    seats: state.seats.map(s => (s.seat === seat
      ? { ...s, roundUsedAbilities: { ...(s.roundUsedAbilities ?? {}), notDefeatedInfectedToMansionTopOncePerRound: true } }
      : s)),
  };
}

/**
 * B4M-CH-007 Chris L2 - "Once during your turn, when you Trash a card, get
 * +1 card." True while the seat could still draw from a Trash this turn.
 */
export function chrisL2CanDrawOnTrash(state: GameState, seat: number): boolean {
  const player = state.seats[seat];
  if (player === undefined || player.dead || player.downed) return false;
  if (!isOwnTurn(state, seat)) return false;
  if (!characterAbilities(state, seat).some(a => a.kind === 'drawCardOnTrashOncePerTurn')) return false;
  return state.usedStartOfTurnAbilities?.drawCardOnTrashOncePerTurn !== true;
}
