import type { CardDef, CharacterAbility, GameState } from '../types';
import { characterAbilities, partnerAbilities, seatAbilities, effectiveWeaponTags } from './abilities';
import { hasShotgunTwicePerTurn } from './game';
import { activeSkillEffects, skillExplosiveExtraUses } from './skill';

/**
 * Weapon-reuse rules — "use this weapon more than once per turn".
 *
 * The engine's reuse abilities: Leon L2 `pistolsTwicePerTurn` (a Pistol may be
 * used TWICE per turn), The Maze attachment (Shotguns), and SK-035 Bomber LV.2
 * ("Explosive" Weapons get 1 additional use before being Trashed). The extra
 * uses may be spent as one double use in a single explore (the official FAQ:
 * "pay its ammo requirement twice for that weapon to apply its effect and
 * damage twice") or split across two explores (the first use moves it out of
 * hand, so the second comes from the play area). One entry in an explore
 * action's `weapons` array is one use. Validation, action enumeration and the
 * UI all read these helpers so the rule cannot drift between layers.
 */

function weaponDef(state: GameState, weaponId: string): CardDef | undefined {
  const inst = state.cards[weaponId];
  if (inst === undefined) return undefined;
  return state.cardDefs[inst.cardId];
}

function hasAbilityKind(state: GameState, seat: number, kind: CharacterAbility['kind']): boolean {
  return seatAbilities(state, seat).some(a => a.kind === kind);
}

/**
 * How many times this weapon has already been used in an explore THIS turn —
 * log scan back to the seat's last endTurn (the in-flight explore is not in
 * the log yet, so it is never counted here).
 *
 * Every entry in a logged explore's `weapons` array is one USE, so a weapon
 * declared twice in one explore (Leon L2: pay the ammo twice, effect and
 * damage twice) counts as two uses.
 */
export function weaponUsesThisTurn(state: GameState, seat: number, weaponId: string): number {
  let uses = 0;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const logged = state.log[i]?.action;
    if (logged === undefined) continue;
    if (logged.type === 'endTurn' && logged.seat === seat) break;
    if (logged.type === 'explore' && logged.seat === seat) {
      for (const id of logged.weapons) {
        if (id === weaponId) uses += 1;
      }
    }
    // An Outbreak attack resolves like an explore, so it spends weapon uses
    // the same way (a second attack cannot exceed the per-turn cap).
    if (logged.type === 'attack' && logged.seat === seat) {
      const ids = logged.weapons ?? (logged.weaponInstanceId !== undefined ? [logged.weaponInstanceId] : []);
      for (const id of ids) {
        if (id === weaponId) uses += 1;
      }
    }
  }
  return uses;
}

/**
 * Uses per turn a weapon gets under the seat's reuse abilities (1 = no reuse).
 * Leon L2 doubles Pistols; The Maze attachment doubles Shotguns; SK-035 Bomber
 * LV.2 gives "Explosive" weapons one extra use; everything else stays at one
 * use per turn.
 */
export function maxWeaponUses(state: GameState, seat: number, weaponId: string): number {
  const def = weaponDef(state, weaponId);
  const tags = effectiveWeaponTags(state, seat, weaponId);
  // CW-026 Low Recoil Revolver: "This Weapon can be used twice."
  if ((def?.weaponEffects ?? []).some(e => e.kind === 'usableTwicePerTurn')) return 2;
  const pistolReuse = hasAbilityKind(state, seat, 'pistolsTwicePerTurn') && tags.includes('pistol');
  const shotgunReuse = hasShotgunTwicePerTurn(state) && tags.includes('shotgun');
  if (pistolReuse || shotgunReuse) return 2;
  // SK-035 Bomber LV.2: "Explosive" Weapons can be used 1 additional time
  // before being Trashed.
  if (tags.includes('explosive')) {
    const extra = skillExplosiveExtraUses(activeSkillEffects(state, seat));
    if (extra > 0) return 1 + extra;
  }
  return 1;
}

/** Uses still available this turn beyond those already spent (0 = exhausted). */
export function remainingWeaponUses(state: GameState, seat: number, weaponId: string): number {
  return Math.max(maxWeaponUses(state, seat, weaponId) - weaponUsesThisTurn(state, seat, weaponId), 0);
}

/**
 * True when this weapon could be used `times` MORE times this turn. `times` is
 * how many entries the explore action would carry for this instance — 2 is the
 * Leon L2 double use ("pay its ammo requirement twice for that weapon to apply
 * its effect and damage twice"), which spends both uses at once.
 */
export function canUseWeaponTimes(state: GameState, seat: number, weaponId: string, times: number): boolean {
  return weaponUsesThisTurn(state, seat, weaponId) + times <= maxWeaponUses(state, seat, weaponId);
}

/**
 * True when this weapon may be used in an explore even though it is NOT in
 * hand: it sits in the play area, a reuse ability actually applies to it
 * (Leon L2 pistolsTwicePerTurn), and it has uses left. Mirrors the explore
 * validation rule exactly — a weapon with no reuse ability is NOT reusable
 * just because it has a use available.
 */
export function canReuseWeapon(state: GameState, seat: number, weaponId: string): boolean {
  const player = state.seats[seat];
  if (player === undefined) return false;
  if (!player.playArea.includes(weaponId)) return false;
  // B4M-WE-025 Remote Bomb: a copy held on an EARLIER turn is mandatory this
  // turn, so it is usable from the Play Area even though no reuse ability
  // applies to it. On the turn it was held it stays unavailable (the card
  // chose "not use it this turn").
  if (isHeldWeaponDue(state, seat, weaponId)) return true;
  const max = maxWeaponUses(state, seat, weaponId);
  // B4M-MA-086 Mounted Turret: an Event that lives in the Play Area and may be
  // used as a Weapon once on each of the seat's turns.
  if (weaponDef(state, weaponId)?.playAreaWeapon === true) {
    return weaponUsesThisTurn(state, seat, weaponId) < max;
  }
  if (max <= 1) return false;
  return weaponUsesThisTurn(state, seat, weaponId) < max;
}

/** True for cards that join an Explore as a Weapon even though their printed
 *  card type is not `weapon` (B4M-MA-086 Mounted Turret is an Event with a
 *  printed X Ammo / X Damage profile). */
export function isExploreWeaponCard(def: CardDef | undefined): boolean {
  return def?.type === 'weapon' || def?.playAreaWeapon === true;
}

/**
 * True when this Play Area weapon is a Remote Bomb held on an earlier turn
 * (B4M-WE-025) and therefore must be used during the current turn. `heldWeaponTurns`
 * records the turn the card was put into the Play Area; on that same turn the
 * Bomb is deliberately unusable.
 */
export function isHeldWeaponDue(state: GameState, seat: number, weaponId: string): boolean {
  const player = state.seats[seat];
  if (player === undefined || !player.playArea.includes(weaponId)) return false;
  const heldTurn = player.heldWeaponTurns?.[weaponId];
  if (heldTurn === undefined || heldTurn >= state.turnNumber) return false;
  const def = weaponDef(state, weaponId);
  return (def?.weaponEffects ?? []).some(e => e.kind === 'holdInsteadOfUseThisTurn');
}

/**
 * CW-037 Proximity Bomb: the trap damage this Weapon deals when it triggers
 * (0 when the card is not a Proximity Bomb). The Bomb is PLACED in the Play
 * Area via `playWeapon` and never spent as an Explore/Attack Weapon — its
 * printed Damage is the trigger damage.
 */
export function proximityBombAmount(state: GameState, weaponId: string): number {
  const def = weaponDef(state, weaponId);
  return (def?.weaponEffects ?? []).reduce<number>((sum, e) =>
    sum + (e.kind === 'proximityBombTrap' ? e.amount : 0), 0);
}

/** True when the card definition is a Proximity Bomb trap (CW-037). */
export function isProximityBombDef(def: CardDef | undefined): boolean {
  return (def?.weaponEffects ?? []).some(e => e.kind === 'proximityBombTrap');
}

/** Armed Proximity Bombs sitting in a seat's Play Area (placed, untriggered). */
export function proximityBombsInPlayArea(state: GameState, seat: number): readonly string[] {
  const player = state.seats[seat];
  if (player === undefined) return [];
  return player.playArea.filter(id => proximityBombAmount(state, id) > 0);
}

/**
 * True when this weapon may be played from the discard pile on explore
 * (CW-006 Kukri: playFromDiscardOnExplore). The weapon must be in the discard,
 * not already used this turn, and the seat must have the ability.
 */
export function canPlayFromDiscard(state: GameState, seat: number, weaponId: string): boolean {
  const player = state.seats[seat];
  if (player === undefined) return false;
  if (!player.discard.includes(weaponId)) return false;
  const def = weaponDef(state, weaponId);
  if (def === undefined) return false;
  return (def.weaponEffects ?? []).some(e => e.kind === 'playFromDiscardOnExplore');
}

/**
 * True when this weapon instance is attached to the seat's Partner (Alliance
 * Partner Modification). Attached weapons join the explore attack but are NOT
 * moved to the play area, trashed, or removed by use — they stay attached.
 */
export function isPartnerWeapon(state: GameState, seat: number, weaponId: string): boolean {
  const player = state.seats[seat];
  if (player === undefined) return false;
  return (player.partnerAttached ?? []).includes(weaponId);
}

function weaponSourcesAllowed(state: GameState, seat: number): { shared: boolean; partnerAttached: boolean } {
  const mainCannotUse = characterAbilities(state, seat).some(a => a.kind === 'cannotUseWeapons');
  const partnerCannotUse = partnerAbilities(state, seat).some(a => a.kind === 'cannotUseWeapons');
  // A character who cannot use Weapons cannot use the shared pool (hand /
  // play area / discard) �?" cu-006 Ashley's Main locks shared weapons so only
  // Leon's own attached weapons are usable. The mirror applies to a Partner who
  // cannot use Weapons (FCH-008 Sherry): shared is fine, but her attached
  // weapons are not.
  return { shared: !mainCannotUse, partnerAttached: !partnerCannotUse };
}

/** True when this weapon's source (shared vs partner-attached) is usable by
 *  the seat, accounting for per-character cannotUseWeapons. */
export function weaponSourceAllowed(state: GameState, seat: number, weaponId: string): boolean {
  const allowed = weaponSourcesAllowed(state, seat);
  if (isPartnerWeapon(state, seat, weaponId)) return allowed.partnerAttached;
  return allowed.shared;
}

/**
 * Weapons the seat can use in an explore right now: hand weapons first, then
 * any play-area weapon an ability lets them use again (Leon L2 pistols), then
 * discard weapons with playFromDiscardOnExplore (CW-006 Kukri), then
 * the Partner's attached weapons (Alliance). Deduped and order-stable so the
 * action bar can render it directly.
 */
export function explorableWeapons(state: GameState, seat: number): readonly string[] {
  const player = state.seats[seat];
  if (player === undefined) return [];
  // MA-092 Enhanced C-Virus: the attached Character still Explores, but can
  // never select a Weapon. MA-048 Ustanak (Cage) locks Weapon use for a turn.
  if (player.b4mCannotUseWeapons === true || player.b4mNoWeaponCardsThisTurn === true) return [];
  const allowed = weaponSourcesAllowed(state, seat);
  const fromHand = allowed.shared
    ? player.hand.filter(id => isExploreWeaponCard(weaponDef(state, id)) && proximityBombAmount(state, id) === 0)
    : [];
  const seen = new Set(fromHand);
  const fromPlayArea = allowed.shared
    ? player.playArea.filter(
        id => !seen.has(id) && isExploreWeaponCard(weaponDef(state, id)) && canReuseWeapon(state, seat, id),
      )
    : [];
  for (const id of fromPlayArea) seen.add(id);
  const fromDiscard = allowed.shared
    ? player.discard.filter(
        id => !seen.has(id) && isExploreWeaponCard(weaponDef(state, id)) && canPlayFromDiscard(state, seat, id),
      )
    : [];
  for (const id of fromDiscard) seen.add(id);
  const fromPartner = allowed.partnerAttached
    ? (player.partnerAttached ?? []).filter(
        id => !seen.has(id) && isExploreWeaponCard(weaponDef(state, id)) && proximityBombAmount(state, id) === 0,
      )
    : [];
  return [...fromHand, ...fromPlayArea, ...fromDiscard, ...fromPartner];
}
