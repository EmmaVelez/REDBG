/**
 * Back For More — Campaign Skills (B4M p.31-32).
 *
 * Skills are bought between Chapters with banked points and stay attached to a
 * seat for the rest of the campaign. A bought Skill only takes effect while the
 * seat's total Decorations meet its printed requirement, so `campaignSkills`
 * (what was bought) and "active skills" (what currently applies) are separate.
 */

import type { CardDef, GameState, PlayerState, Prompt, WeaponTag } from '../types';

/** Total Decorations a seat has earned in the current Chapter. */
export function b4mChapterDecorations(state: GameState, seat: number): number {
  return state.seats[seat]?.decorations ?? 0;
}

/** Card ids of the Skills the seat has bought (active or not). */
export function b4mOwnedCampaignSkills(state: GameState, seat: number): readonly string[] {
  return state.seats[seat]?.campaignSkills ?? [];
}

/**
 * True when the seat owns the Skill AND its Decoration requirement is met.
 * `decorationRequirement` 0 (only CS-008) is always satisfied.
 */
export function b4mCampaignSkillActive(state: GameState, seat: number, cardId: string): boolean {
  const def = state.cardDefs[cardId];
  if (def?.type !== 'campaignSkill') return false;
  if (!b4mOwnedCampaignSkills(state, seat).includes(cardId)) return false;
  return b4mChapterDecorations(state, seat) >= (def.decorationRequirement ?? 0);
}

/** The bought Skills whose requirement is met right now. */
export function b4mActiveCampaignSkills(state: GameState, seat: number): readonly CardDef[] {
  const active: CardDef[] = [];
  for (const cardId of b4mOwnedCampaignSkills(state, seat)) {
    if (b4mCampaignSkillActive(state, seat, cardId)) {
      const def = state.cardDefs[cardId];
      if (def !== undefined) active.push(def);
    }
  }
  return active;
}

/** Points earned after a Chapter: Decorations x players in the game. */
export function b4mCampaignPointsEarned(decorations: number, players: number): number {
  return Math.max(decorations, 0) * Math.max(players, 1);
}

/**
 * Buy a Campaign Skill. There is no prerequisite chain (Lv.2 does not need
 * Lv.1) and duplicates are not allowed. Returns `undefined` when the purchase
 * is illegal, otherwise the new point total + owned list.
 */
export function b4mBuyCampaignSkill(
  points: number,
  owned: readonly string[],
  skill: CardDef,
): { readonly points: number; readonly owned: readonly string[] } | undefined {
  const cost = skill.skillPointCost;
  if (skill.type !== 'campaignSkill' || cost === undefined) return undefined;
  if (owned.includes(skill.id) || points < cost) return undefined;
  return { points: points - cost, owned: [...owned, skill.id] };
}

// ---------------------------------------------------------------------------
// Effect hooks (M6)
// ---------------------------------------------------------------------------

/** True when the seat owns CS-<id> and its Decoration requirement is met. */
function active(state: GameState, seat: number, cardId: string): boolean {
  return b4mCampaignSkillActive(state, seat, cardId);
}

/** One "X Master" pair: Lv.1 is +5 when EVERY weapon matches, Lv.2 is +5 when
 *  ANY matches and +10 when every weapon does. */
const MASTERY_PAIRS: ReadonlyArray<{
  readonly lv1: string;
  readonly lv2: string;
  readonly tags?: readonly WeaponTag[];
  readonly weaponType?: string;
}> = [
  { lv1: 'b4m-cs-001', lv2: 'b4m-cs-002', tags: ['machineGun'] },
  { lv1: 'b4m-cs-005', lv2: 'b4m-cs-006', weaponType: 'bow' },
  { lv1: 'b4m-cs-013', lv2: 'b4m-cs-014', tags: ['pistol'] },
  { lv1: 'b4m-cs-018', lv2: 'b4m-cs-019', tags: ['knife', 'melee'] },
  { lv1: 'b4m-cs-023', lv2: 'b4m-cs-024', tags: ['rifle'] },
  { lv1: 'b4m-cs-027', lv2: 'b4m-cs-028', tags: ['shotgun'] },
];

function matchesMastery(def: CardDef | undefined, tags?: readonly WeaponTag[], weaponType?: string): boolean {
  if (def === undefined) return false;
  if (weaponType !== undefined) return def.weaponType === weaponType;
  const defTags = def.weaponTags ?? [];
  return (tags ?? []).some(t => defTags.includes(t));
}

/**
 * Damage from active Campaign Skills during an Explore. Called by both the
 * reducer and the explore picker preview so the previewed total matches.
 *
 * Wired Skills (B4M p.31-32): Assault Rifle / Crossbow / Handgun / Melee /
 * Rifle / Shotgun Master Lv.1+2, Grenade Power Up, Rock Steady, Shooting Wild,
 * Blitz Play, Limit Breaker.
 *
 * Damage-reduction / Countdown hooks live in the helpers below.
 */
export function b4mCampaignExploreDamage(
  state: GameState,
  seat: number,
  weaponDefs: readonly (CardDef | undefined)[],
): number {
  const player = state.seats[seat];
  if (player === undefined) return 0;
  let bonus = 0;

  for (const pair of MASTERY_PAIRS) {
    const lv2 = active(state, seat, pair.lv2);
    const lv1 = !lv2 && active(state, seat, pair.lv1);
    if (!lv1 && !lv2) continue;
    const matched = weaponDefs.filter(d => matchesMastery(d, pair.tags, pair.weaponType)).length;
    if (matched === 0) continue;
    const all = matched === weaponDefs.length;
    if (lv2) bonus += all ? 10 : 5;
    else if (all) bonus += 5;
  }

  // CS-012 Grenade Power Up: +5 whenever at least one Explosive weapon is used.
  if (active(state, seat, 'b4m-cs-012')
    && weaponDefs.some(d => (d?.weaponTags ?? []).includes('explosive'))) {
    bonus += 5;
  }

  // CS-025 Rock Steady: +5 for every 5 cards in your Inventory.
  if (active(state, seat, 'b4m-cs-025')) {
    bonus += Math.floor(player.inventory.length / 5) * 5;
  }

  // CS-026 Shooting Wild: +5 with 2 different Weapon types, +10 with 3+.
  if (active(state, seat, 'b4m-cs-026')) {
    const types = new Set<string>();
    for (const def of weaponDefs) {
      if (def === undefined) continue;
      // `weaponType` is the printed category; some older cards only carry a
      // specific tag ("pistol", "knife", ...), with "gun" as the generic one.
      const t = def.weaponType ?? (def.weaponTags ?? []).find(tag => tag !== 'gun');
      if (t !== undefined) types.add(t);
    }
    if (types.size >= 3) bonus += 10;
    else if (types.size === 2) bonus += 5;
  }

  // CS-003 Blitz Play: +10 while you have the strictly lowest Decorations.
  if (active(state, seat, 'b4m-cs-003')) {
    const alive = state.seats.filter(s => !s.dead);
    const min = Math.min(...alive.map(s => s.decorations));
    if (player.decorations === min && alive.some(s => s.seat !== seat && s.decorations > min)) {
      bonus += 10;
    }
  }

  // CS-016 Limit Breaker: +5 Damage.
  if (active(state, seat, 'b4m-cs-016')) bonus += 5;

  return bonus;
}

/** CS-016 Limit Breaker: +1 card whenever you draw your hand at end of turn. */
export function b4mCampaignEndOfTurnDraws(state: GameState, seat: number): number {
  return active(state, seat, 'b4m-cs-016') ? 1 : 0;
}

/**
 * CS-007 Defense Lv.1 / CS-020 Pharmacist: reduction applied to an Infected
 * hit this turn. CS-007 is once per turn (only on the seat's own turn) and is
 * consumed by `b4mCampaignMarkDefenseUsed` after a hit actually lands.
 * CS-020 needs an Item heal this turn.
 *
 * Approximation: both are folded into the Infected-damage path only — the
 * engine's non-Explore damage sites are not routed through this helper yet.
 */
export function b4mCampaignInfectedDamageReduction(state: GameState, seat: number): number {
  const player = state.seats[seat];
  if (player === undefined) return 0;
  let reduction = 0;
  if (state.activeSeat === seat
    && active(state, seat, 'b4m-cs-007')
    && player.b4mDefenseUsedTurn !== state.turnNumber) {
    reduction += 10;
  }
  if (active(state, seat, 'b4m-cs-020')
    && player.b4mItemHealedTurn === state.turnNumber) {
    reduction += 10;
  }
  return reduction;
}

/** Consume CS-007's once-per-turn window after an Infected hit lands. */
export function b4mCampaignMarkDefenseUsed(state: GameState, seat: number): GameState {
  const player = state.seats[seat];
  if (player === undefined
    || state.activeSeat !== seat
    || !active(state, seat, 'b4m-cs-007')
    || player.b4mDefenseUsedTurn === state.turnNumber) {
    return state;
  }
  return {
    ...state,
    seats: state.seats.map(s => (s.seat === seat
      ? { ...s, b4mDefenseUsedTurn: state.turnNumber }
      : s)),
  };
}

/** CS-021 Piercing: +10 when Damage spills into the Countdown Area. */
export function b4mCampaignCountdownBonus(state: GameState, seat: number): number {
  return active(state, seat, 'b4m-cs-021') ? 10 : 0;
}

/**
 * CS-010 Field Medic: "When you use an Item to Heal your Character's Health,
 * you can Heal another Character's Health by 10."
 *
 * The heal is a CHOICE and the target is any OTHER surviving, injured
 * Character (Main or Partner), so the caller queues a prompt instead of
 * auto-healing the lowest-Health Character. `b4mFieldMedicApply` resolves the
 * chosen `seat:main` / `seat:partner` key.
 */
export function b4mFieldMedicPrompt(
  state: GameState,
  seats: readonly PlayerState[],
  healerSeat: number,
  healed: 'main' | 'partner' | undefined,
): Prompt | undefined {
  if (healed === undefined || !active(state, healerSeat, 'b4m-cs-010')) return undefined;
  const options: string[] = [];
  for (const s of seats) {
    if (s.dead || s.downed) continue;
    const mainIsHealed = s.seat === healerSeat && healed === 'main';
    if (!mainIsHealed && s.hp < s.maxHp) options.push(`${s.seat}:main`);
    const partnerIsHealed = s.seat === healerSeat && healed === 'partner';
    if (!partnerIsHealed && s.partnerInstanceId !== undefined
      && (s.partnerHp ?? s.hp) < (s.partnerMaxHp ?? s.maxHp)) {
      options.push(`${s.seat}:partner`);
    }
  }
  if (options.length === 0) return undefined;
  return {
    id: `field-medic-${healerSeat}-v${state.version}`,
    seat: healerSeat,
    text: 'Field Medic: Heal another Character by 10?',
    options: [...options, 'Decline'],
    payload: { kind: 'fieldMedicHeal' },
  };
}

/** Resolve a Field Medic target key (`<seat>:main` or `<seat>:partner`). */
export function b4mFieldMedicApply(
  seats: readonly PlayerState[],
  key: string,
): readonly PlayerState[] {
  const [seatStr, which] = key.split(':');
  const seat = Number(seatStr);
  if (!Number.isFinite(seat) || (which !== 'main' && which !== 'partner')) return seats;
  return seats.map(s => {
    if (s.seat !== seat) return s;
    if (which === 'partner') {
      const maxHp = s.partnerMaxHp ?? s.maxHp;
      return { ...s, partnerHp: Math.min((s.partnerHp ?? s.hp) + 10, maxHp) };
    }
    return { ...s, hp: Math.min(s.hp + 10, s.maxHp) };
  });
}

/** CS-011 Go For Broke!: +10 Gold this turn after Defeating an Infected. */
export function b4mCampaignDefeatGold(state: GameState, seat: number): number {
  return active(state, seat, 'b4m-cs-011') ? 10 : 0;
}

/**
 * CS-003 Blitz Play: "When you have 6 or more Decorations, remove this
 * Campaign Skill from your Character." Called at turn start.
 */
export function b4mCampaignSkillCleanup(state: GameState, seat: number): GameState {
  const owned = state.seats[seat]?.campaignSkills;
  if (owned === undefined || !owned.includes('b4m-cs-003')) return state;
  if ((state.seats[seat]?.decorations ?? 0) < 6) return state;
  return {
    ...state,
    seats: state.seats.map(s => (s.seat === seat
      ? { ...s, campaignSkills: owned.filter(id => id !== 'b4m-cs-003') }
      : s)),
  };
}