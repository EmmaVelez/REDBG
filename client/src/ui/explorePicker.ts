import type { Action, GameState } from '@re/game-core';
import {
  enumerateLegalActions,
  explorableWeapons,
  canReuseWeapon,
  remainingWeaponUses,
  exploreDamage,
  grantedExploresFor,
  requiredAmmoForWeapons,
  isPartnerWeapon,
  leaderAbilities,
  xAmmoAllocationError,
  isHeldWeaponDue,
  weaponBaseDamage,
} from '@re/game-core';
import { defForInstance } from './cards';

/**
 * Pure decision logic for the Explore weapon picker.
 *
 * Everything here is derived from the engine's own legal-action enumeration,
 * so the picker can never offer a combination the server would reject. Kept
 * out of the component so it is unit-testable without a DOM.
 */

type ExploreAction = Extract<Action, { type: 'explore' }>;
type AttackAction = Extract<Action, { type: 'attack' }>;

export interface ExploreWeaponOption {
  readonly instanceId: string;
  readonly name: string;
  /** Base card damage (character passives are added by the engine at resolve). */
  readonly damage: number;
  /** Ammo this weapon costs for THIS seat, after ammoReqReduction abilities. */
  readonly ammo: number;
  /** True when the weapon sits in the play area and an ability lets it be
   *  used again this turn (Leon L2 pistolsTwicePerTurn). */
  readonly reusable: boolean;
  /** True when the weapon is a B4M-WE-025 Remote Bomb held on an earlier turn:
   *  it is mandatory in this turn's Explore. */
  readonly held: boolean;
  /** Uses still available this turn beyond those already spent. */
  readonly remainingUses: number;
  /** True when the weapon is attached to the seat's Partner (Alliance). */
  readonly partner: boolean;
  /** X-ammo weapon (Gatling Gun et al.): the player allocates Ammo to it, and
   *  that amount IS its damage. */
  readonly xAmmo: boolean;
  /** Printed cap on the allocation, when the card has one. */
  readonly ammoCap?: number;
}

/** Weapons the seat may use in an explore right now, with display metadata. */
export function exploreWeaponOptions(
  state: GameState,
  seat: number,
  leader?: 'main' | 'partner',
): readonly ExploreWeaponOption[] {
  const abilities = leaderAbilities(state, seat, leader ?? 'main');
  const discardPileSize = state.seats[seat]?.discard.length ?? 0;
  return explorableWeapons(state, seat).map(instanceId => {
    const def = defForInstance(state, instanceId);
    return {
      instanceId,
      name: def?.name ?? instanceId,
      // B4M-MA-086 Mounted Turret is an Event with a printed Weapon profile,
      // so read the damage from any card that can join an Explore.
      damage: def?.type === 'weapon' || def?.playAreaWeapon === true
        ? weaponBaseDamage(def ?? undefined, discardPileSize)
        : 0,
      ammo: requiredAmmoForWeapons(state, seat, [instanceId], wid => defForInstance(state, wid) ?? undefined, abilities),
      reusable: canReuseWeapon(state, seat, instanceId),
      held: isHeldWeaponDue(state, seat, instanceId),
      remainingUses: remainingWeaponUses(state, seat, instanceId),
      partner: isPartnerWeapon(state, seat, instanceId),
      xAmmo: def?.xAmmo === true,
      ammoCap: def?.ammoCap,
    };
  });
}

/** The seat's legal explore actions, in enumeration order. */
export function legalExplores(state: GameState, seat: number): readonly ExploreAction[] {
  return enumerateLegalActions(state, seat).filter(
    (a): a is ExploreAction => a.type === 'explore' && a.seat === seat,
  );
}

/**
 * The seat's legal attack actions, in enumeration order. Versus Mode has no
 * Mansion, so the weapon picker is driven by Attack instead of Explore; the
 * engine enumerates the same weapon combos for both.
 */
export function legalAttacks(state: GameState, seat: number): readonly AttackAction[] {
  return enumerateLegalActions(state, seat).filter(
    (a): a is AttackAction => a.type === 'attack' && a.seat === seat,
  );
}

/**
 * Toggle a weapon between ONE use and TWO uses in the explore selection.
 *
 * Leon L2 (official FAQ): "When he uses a pistol weapon, you can pay its ammo
 * requirement twice for that weapon to apply its effect and damage twice."
 * One entry in the selection is one use, so the double use is the same
 * instance id twice. `remainingUses` is the per-turn cap left for this weapon
 * (2 for a Pistol under Leon L2), so the toggle never exceeds it.
 */
export function toggleWeaponDouble(
  selected: readonly string[],
  instanceId: string,
  remainingUses: number,
): readonly string[] {
  const count = selected.filter(id => id === instanceId).length;
  if (count >= 2) return selected.filter(id => id !== instanceId);
  const out = selected.filter(id => id !== instanceId);
  const times = remainingUses >= 2 ? 2 : 1;
  for (let i = 0; i < times; i++) out.push(instanceId);
  return out;
}

/**
 * The leader a seat may actually field. A dead Partner cannot lead, so a
 * stored 'partner' selection falls back to the Main character — otherwise the
 * picker prices the combo with the (now empty) Partner abilities and every
 * explore is sent as `leader: 'partner'`, which validate rejects with
 * "explore: no partner". Pure, so the fallback is unit-testable.
 */
export function resolveExploreLeader(
  state: GameState,
  seat: number,
  leader: 'main' | 'partner',
): 'main' | 'partner' {
  if (state.seats[seat]?.partnerInstanceId === undefined) return 'main';
  // A Main Character who cannot use Weapons can never lead an Explore (cu-006
  // Ashley). Hand the lead to the Partner when it can fight, whatever the
  // stored toggle says.
  const mainLocked = leaderAbilities(state, seat, 'main').some(a => a.kind === 'cannotUseWeapons');
  const partnerLocked = leaderAbilities(state, seat, 'partner').some(a => a.kind === 'cannotUseWeapons');
  if (mainLocked && !partnerLocked) return 'partner';
  if (partnerLocked && !mainLocked) return 'main';
  return leader;
}

/** Stable key for a weapon-id set + explore count + X-ammo allocations, so
 *  selections can be compared against legal combos. */
function comboKey(
  weaponIds: readonly string[],
  exploreCount: number,
  ammoByWeapon?: Readonly<Record<string, number>>,
): string {
  const alloc = Object.entries(ammoByWeapon ?? {})
    .filter(([, v]) => v > 0)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join(',');
  return `${exploreCount}:${[...weaponIds].sort().join('|')}#${alloc}`;
}

/**
 * The most Ammo a player can allocate to one X-ammo weapon in this selection:
 * the turn's Ammo minus what the OTHER selected weapons cost (their own
 * allocations included), capped by the weapon's printed cap.
 */
export function maxXAllocation(
  state: GameState,
  seat: number,
  instanceId: string,
  selected: readonly string[],
  leader?: 'main' | 'partner',
  ammoByWeapon?: Readonly<Record<string, number>>,
): number {
  const player = state.seats[seat];
  const def = defForInstance(state, instanceId);
  if (player === undefined || def === null || def.xAmmo !== true) return 0;
  const abilities = leaderAbilities(state, seat, leader ?? 'main');
  const others = selected.filter(id => id !== instanceId);
  const fixed = requiredAmmoForWeapons(
    state,
    seat,
    others,
    wid => defForInstance(state, wid) ?? undefined,
    abilities,
    ammoByWeapon,
  );
  return Math.max(0, Math.min(player.turnAmmo - fixed, def.ammoCap ?? Infinity));
}

/**
 * The fullest legal combo — most weapons, then most damage, then least ammo.
 * This is the default selection and the one-click Explore target.
 */
export function bestExploreCombo(
  state: GameState,
  seat: number,
  leader?: 'main' | 'partner',
  mode: 'explore' | 'attack' = 'explore',
): readonly string[] | null {
  // Versus Mode has no Explore, so the default selection is drawn from the
  // engine's Attack combos instead (Attack spends the same Explore).
  const legal = mode === 'attack'
    ? legalAttacks(state, seat).map(a => ({ weapons: a.weapons ?? [], leader: a.leader }))
    : legalExplores(state, seat);
  if (legal.length === 0) return null;
  const abilities = leaderAbilities(state, seat, leader ?? 'main');
  const discardPileSize = state.seats[seat]?.discard.length ?? 0;
  const damageOf = (ids: readonly string[]): number =>
    ids.reduce((sum, id) => {
      const def = defForInstance(state, id);
      return sum + (def !== null && (def.type === 'weapon' || def.playAreaWeapon === true)
        ? weaponBaseDamage(def, discardPileSize)
        : 0);
    }, 0);
  const ammoOf = (ids: readonly string[]): number =>
    requiredAmmoForWeapons(state, seat, ids, wid => defForInstance(state, wid) ?? undefined, abilities);
  const best = legal.reduce<{ weapons: readonly string[]; leader?: 'main' | 'partner' }>((b, a) => {
    if (a.weapons.length !== b.weapons.length) return a.weapons.length > b.weapons.length ? a : b;
    const d = damageOf(a.weapons);
    const bd = damageOf(b.weapons);
    if (d !== bd) return d > bd ? a : b;
    return ammoOf(a.weapons) < ammoOf(b.weapons) ? a : b;
  }, legal[0]!);
  return best.weapons;
}

/** Explore counts the player may pick for one explore action (1..pool, and
 *  never more than the Mansion can reveal). The pool includes the Explores the
 *  SELECTED weapons grant this turn, so a weapon like the Pump-Action Shotgun
 *  can have its "+1 Explore" spent in the same action (revealing two cards at
 *  once) or saved for a later, separate explore. */
export function exploreCountOptions(
  state: GameState,
  seat: number,
  weaponIds: readonly string[] = [],
): readonly number[] {
  const player = state.seats[seat];
  if (player === undefined) return [1];
  const mansionSize = state.mansionDeck.length;
  const granted = grantedExploresFor(weaponIds.map(id => defForInstance(state, id) ?? undefined));
  const max = Math.max(1, Math.min(player.exploresLeft + granted, mansionSize));
  const out: number[] = [];
  for (let i = 1; i <= max; i++) out.push(i);
  return out;
}

/** The Explores the currently selected weapons grant this turn. */
export function grantedExploresForSelection(state: GameState, weaponIds: readonly string[]): number {
  return grantedExploresFor(weaponIds.map(id => defForInstance(state, id) ?? undefined));
}

export interface ComboEvaluation {
  /** Damage the engine would deal with this exact weapon set. */
  readonly damage: number;
  /** Ammo the engine would charge for this exact weapon set. */
  readonly ammo: number;
  readonly legal: boolean;
  /** Human-readable reason when illegal, else null. */
  readonly reason: string | null;
}

/** Evaluate an arbitrary weapon selection against the engine's legal set. */
export function evaluateExploreCombo(
  state: GameState,
  seat: number,
  weaponIds: readonly string[],
  exploreCount = 1,
  leader?: 'main' | 'partner',
  ammoByWeapon?: Readonly<Record<string, number>>,
  mode: 'explore' | 'attack' = 'explore',
): ComboEvaluation {
  const who = leader ?? 'main';
  const abilities = leaderAbilities(state, seat, who);
  const damage = exploreDamage(state, seat, weaponIds, who, ammoByWeapon);
  const ammo = requiredAmmoForWeapons(state, seat, weaponIds, wid => defForInstance(state, wid) ?? undefined, abilities, ammoByWeapon);

  // Legality is checked against the SELECTED leader: a combo that is only
  // affordable because of the Partner's abilities must not read as illegal
  // while the Main leads, and vice versa. The empty selection is the unarmed
  // explore, which the engine enumerates whenever exploring is possible.
  // Versus has no Explore, so Attack is the action the picker submits; its
  // weapon combos come from the same enumeration.
  const legal = mode === 'attack' ? legalAttacks(state, seat) : legalExplores(state, seat);
  const exact = legal.some(e => {
    if ((e.leader ?? 'main') !== who) return false;
    const count = mode === 'attack' ? 1 : (e as ExploreAction).exploreCount;
    return comboKey(e.weapons ?? [], count, e.ammoByWeapon)
      === comboKey(weaponIds, mode === 'attack' ? 1 : exploreCount, ammoByWeapon);
  });

  // An X-ammo weapon accepts ANY amount up to what the seat can afford, but the
  // bot's enumeration only carries two allocations (none / all-in), so an
  // intermediate slider value has no enumerated twin. Accept it when the SHAPE
  // is enumerated and every allocation is itself legal.
  const allocationError = xAmmoAllocationError(state, weaponIds, ammoByWeapon);
  const hasX = weaponIds.some(id => defForInstance(state, id)?.xAmmo === true);
  const shape = legal.some(e => {
    if ((e.leader ?? 'main') !== who) return false;
    const count = mode === 'attack' ? 1 : (e as ExploreAction).exploreCount;
    return comboKey(e.weapons ?? [], count) === comboKey(weaponIds, mode === 'attack' ? 1 : exploreCount);
  });
  const isLegal = exact
    || (hasX && allocationError === null && shape && (state.seats[seat]?.turnAmmo ?? 0) >= ammo);
  if (isLegal) {
    return { damage, ammo, legal: true, reason: null };
  }
  if (hasX && allocationError !== null) {
    return { damage, ammo, legal: false, reason: allocationError };
  }
  if (weaponIds.length === 0) {
    return { damage: 0, ammo: 0, legal: false, reason: 'Select at least one weapon.' };
  }
  const player = state.seats[seat];
  if (player !== undefined && ammo > player.turnAmmo) {
    return {
      damage,
      ammo,
      legal: false,
      reason: `Not enough ammo — needs ${ammo}, you have ${player.turnAmmo}.`,
    };
  }
  const granted = grantedExploresFor(weaponIds.map(id => defForInstance(state, id) ?? undefined));
  if (player !== undefined && exploreCount > player.exploresLeft + granted) {
    return {
      damage,
      ammo,
      legal: false,
      reason: `Not enough explores — needs ${exploreCount}, you have ${player.exploresLeft}${granted > 0 ? ` (+${granted} from the selected weapons)` : ''}.`,
    };
  }
  return { damage, ammo, legal: false, reason: 'That weapon combination is not legal.' };
}
