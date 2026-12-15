import type { GameState, Action, CardDef, ValidationResult } from '../types';
import { seatAbilities, weaponCostCap, partnerAttachCap, leaderAbilities, characterSource, buyCostAfterReduction, mustExploreNow, attachEligibleHandCards, effectiveWeaponTags, useAnotherCharacterAvailable } from './abilities';
import { requiredAmmoForExplore, xAmmoAllocationError } from './ammo';
import { canReuseWeapon, isPartnerWeapon, isProximityBombDef, remainingWeaponUses, canUseWeaponTimes, canPlayFromDiscard, weaponSourceAllowed, isExploreWeaponCard } from './weaponReuse';
import { nextCubeCost, locationBuyCostReduction, pileHasXpToken, readingRoomInvested, statueCorridorInvested, storeroomRearrangeInvested, exhibitionInPlay, elevatorInvested } from './locations';
import { b4mBuyCostSurcharge } from './backForMore';
import { b4mCampaignSkillActive } from './campaignSkills';
import { isSkillActive } from './skill';
import { deckCount } from './mansion';
import { grantedExploresFor } from './explore';
import { canAttack, canMulligan, canReload } from './speedMiniGame';
import { isSpeedAction } from './speedIntegration';

/** CE-008 Low on Ammo: is the free-Pistol attachment active? (Same check as
 *  `hasFreePistolTrashAtEnd`, inlined to avoid a game.ts import cycle.) */
function lowOnAmmoActive(state: GameState): boolean {
  for (const attId of state.mansionAttachments ?? []) {
    const inst = state.cards[attId];
    if (inst === undefined) continue;
    if (state.cardDefs[inst.cardId]?.attachmentEffects?.some(e => e.kind === 'freePistolTrashAtEnd')) {
      return true;
    }
  }
  return false;
}

/** Speed Mini-Game validation: only Speed actions are legal, and only when the
 *  mini-game reducer accepts them (either seat may act at any time — R2). */
function validateSpeedAction(state: GameState, action: Action): ValidationResult {
  const speed = state.speedMini;
  if (speed === undefined) return { ok: false, reason: 'not a Speed Mini-Game' };
  if (speed.phase !== 'playing') return { ok: false, reason: 'the Speed Mini-Game is over' };
  if (!isSpeedAction(action)) return { ok: false, reason: 'only Speed Mini-Game actions are legal here' };
  const seat = action.seat;
  if (seat !== 0 && seat !== 1) return { ok: false, reason: 'invalid seat' };
  if (action.type === 'speedAttack') {
    return canAttack(speed, seat, action.targetStack, action.weapons, action.ammo)
      ? { ok: true }
      : { ok: false, reason: 'illegal Speed attack (must Defeat with enough Ammo)' };
  }
  if (action.type === 'speedMulligan') {
    return canMulligan(speed, seat) ? { ok: true } : { ok: false, reason: 'cannot mulligan now' };
  }
  return canReload(speed, seat) ? { ok: true } : { ok: false, reason: 'cannot reload now' };
}

/**
 * True when the NAMED character has Chris's "cannot be healed" restriction at
 * its current level. Healing an item at a Partner is legal even when the Main
 * character is Chris — the restriction belongs to one character, not the seat.
 */
function characterCannotBeHealed(state: GameState, seat: number, character: 'main' | 'partner'): boolean {
  const source = characterSource(state, seat, character);
  if (source === undefined) return false;
  return (source.def.abilities ?? []).some(
    a => a.kind === 'noHealingNoNonInfectedAttach' && a.level <= source.level,
  );
}

/**
 * True when at least one LEGAL explore exists for this player right now.
 * A player may always Explore unarmed: the rulebook lets them declare zero
 * Weapons ("plays all of their Weapons they will be using"), so lacking a
 * weapon or Ammo never makes an explore impossible. The only things that do
 * are having no Explores left, an empty Mansion, or a leader who cannot use
 * Weapons at all (FCH-008 Sherry). Used so Wesker's forced-Explore obligation
 * can never deadlock the target: endTurn stays blocked until they explore.
 */
function canExploreLegally(state: GameState, seat: number): boolean {
  const player = state.seats[seat];
  if (player === undefined) return false;
  if (player.downed || player.dead) return false;
  // Versus Mode has no Mansion: the Explore action is an Attack instead.
  if (state.versusMode === true) return false;
  // Outbreak rulebook ("Infected Characters"): an Infected Character CANNOT
  // Explore the Mansion. Its single Explore is spent on Attacking other
  // Characters, so a forced-Explore debt must not deadlock its turn.
  if (player.isInfectedCharacter === true) return false;
  if (player.exploresLeft < 1) return false;
  if (deckCount({ deck: state.mansionDeck }) < 1) return false;
  const leaders: readonly ('main' | 'partner')[] =
    player.partnerInstanceId !== undefined ? ['main', 'partner'] : ['main'];
  return leaders.some(
    leader => !leaderAbilities(state, seat, leader).some(a => a.kind === 'cannotUseWeapons'),
  );
}

function cardDef(state: GameState, instanceId: string): CardDef | undefined {
  const inst = state.cards[instanceId];
  if (inst === undefined || inst.cardId === undefined) {
    return undefined;
  }
  return state.cardDefs[inst.cardId];
}

/**
 * B4M-WE-025 Remote Bomb: play-area weapons put down unused on an EARLIER turn.
 * They must be used during this turn, so Explore requires them and endTurn is
 * blocked until one is spent (or can no longer be used at all).
 */
function dueHeldWeaponIds(state: GameState, seat: number): readonly string[] {
  const player = state.seats[seat];
  if (player === undefined) return [];
  return Object.entries(player.heldWeaponTurns ?? {})
    .filter(([id, heldTurn]) => heldTurn < state.turnNumber && player.playArea.includes(id))
    // Only the Remote Bomb's hold creates a must-use obligation. A Proximity
    // Bomb placed in the Play Area carries no ledger entry (see the playWeapon
    // reducer), but filter by kind here too so a stale entry can never make
    // a trap card mandatory.
    .filter(([id]) => (cardDef(state, id)?.weaponEffects ?? []).some(e => e.kind === 'holdInsteadOfUseThisTurn'))
    .map(([id]) => id);
}

/**
 * True when at least one currently available leader could use this weapon in an
 * Explore (same gates as the explore case: cannotUseWeapons, weaponCostCap and
 * cannotUseWeaponTag). Used to avoid creating an unfulfillable Remote Bomb
 * obligation — e.g. Josh's cost cap, or a Partner who cannot use weapons.
 */
function seatCanUseWeapon(state: GameState, seat: number, def: CardDef): boolean {
  const player = state.seats[seat];
  if (player === undefined) return false;
  // MA-092 Enhanced C-Virus: the main Character cannot use Weapons, so a
  // Partner-less seat has no legal way to discharge a held Remote Bomb.
  // MA-048 Ustanak (Cage): Weapon use is locked for the whole turn.
  if ((player.b4mCannotUseWeapons === true || player.b4mNoWeaponCardsThisTurn === true)
    && player.partnerInstanceId === undefined) return false;
  const leaders: readonly ('main' | 'partner')[] =
    player.partnerInstanceId !== undefined ? ['main', 'partner'] : ['main'];
  return leaders.some(leader => {
    const abils = leaderAbilities(state, seat, leader);
    if (abils.some(a => a.kind === 'cannotUseWeapons')) return false;
    const cap = weaponCostCap(abils);
    if (cap !== undefined && (def.cost ?? 0) >= cap) return false;
    return !abils.some(a => a.kind === 'cannotUseWeaponTag'
      && (def.weaponTags ?? []).includes(a.tag));
  });
}

/** Due held Bombs the seat can still actually use this turn. */
function usableDueHeldWeaponIds(state: GameState, seat: number): readonly string[] {
  return dueHeldWeaponIds(state, seat).filter(id => {
    const d = cardDef(state, id);
    return d !== undefined && seatCanUseWeapon(state, seat, d);
  });
}

/**
 * The EXPLORE weapon rules, mirrored for Outbreak attacks ("the attack
 * resolves identically to an explore"): every weapon must be usable this turn,
 * the whole set is priced with the ability-aware Ammo Requirement, and
 * X-ammo/Blowback/Sniper/held-Bomb restrictions apply. Keep this in step with
 * the `explore` case below. Returns the reason (unprefixed) the set is
 * illegal, or null.
 */
function validateExploreStyleWeaponSet(
  state: GameState,
  selection: {
    readonly seat: number;
    readonly weapons: readonly string[];
    readonly ammoByWeapon?: Readonly<Record<string, number>>;
    readonly discardedPistols?: readonly string[];
    readonly leader?: 'main' | 'partner';
  },
  player: GameState['seats'][number],
): { ok: false; reason: string } | null {
  const leader: 'main' | 'partner' = selection.leader === 'partner' ? 'partner' : 'main';
  if (leader === 'partner' && player.partnerInstanceId === undefined) {
    return { ok: false, reason: 'no partner' };
  }
  const leaderAbils = leaderAbilities(state, selection.seat, leader);
  if (leaderAbils.some(a => a.kind === 'cannotUseWeapons') || player.b4mCannotUseWeapons === true || player.b4mNoWeaponCardsThisTurn === true) {
    return { ok: false, reason: 'cannot use weapons' };
  }
  if (selection.weapons.length > 1 && leaderAbils.some(a => a.kind === 'singleWeaponLimiter')) {
    return { ok: false, reason: 'single weapon limiter' };
  }
  const heldDue = usableDueHeldWeaponIds(state, selection.seat);
  for (const heldId of heldDue) {
    if (!selection.weapons.includes(heldId)) {
      return { ok: false, reason: `must use the held Weapon first: ${heldId}` };
    }
  }
  const costCap = weaponCostCap(leaderAbils);
  if (costCap !== undefined && selection.weapons.some(id => (cardDef(state, id)?.cost ?? 0) >= costCap)) {
    return { ok: false, reason: 'weapon cost cap' };
  }
  for (const weaponId of selection.weapons) {
    const uses = selection.weapons.filter(id => id === weaponId).length;
    if (!canUseWeaponTimes(state, selection.seat, weaponId, uses)) {
      return { ok: false, reason: `weapon already used: ${weaponId}` };
    }
  }
  for (const weaponId of selection.weapons) {
    // B4M-WE-025 Remote Bomb held into the Play Area THIS turn was explicitly
    // not used this turn, so it cannot be fired either.
    const heldTurn = player.heldWeaponTurns?.[weaponId];
    if (heldTurn !== undefined && heldTurn >= state.turnNumber) {
      return { ok: false, reason: 'this Weapon is held until next turn' };
    }
    // cu-006 Ashley: a Main who cannot use Weapons cannot field hand/play-area/
    // discard weapons (only her Partner's attached weapons). The mirror holds
    // for a Partner who cannot use Weapons (FCH-008 Sherry).
    if (!weaponSourceAllowed(state, selection.seat, weaponId)) {
      return { ok: false, reason: 'cannot use weapons' };
    }
    if (!player.hand.includes(weaponId) && !canReuseWeapon(state, selection.seat, weaponId) && !isPartnerWeapon(state, selection.seat, weaponId) && !canPlayFromDiscard(state, selection.seat, weaponId)) {
      return { ok: false, reason: `weapon not in hand: ${weaponId}` };
    }
    if (isPartnerWeapon(state, selection.seat, weaponId) && remainingWeaponUses(state, selection.seat, weaponId) < 1) {
      return { ok: false, reason: `weapon already used: ${weaponId}` };
    }
    const weaponCardDef = cardDef(state, weaponId);
    if (weaponCardDef === undefined) {
      return { ok: false, reason: `unknown weapon: ${weaponId}` };
    }
    if (weaponCardDef.type !== 'weapon') {
      return { ok: false, reason: `not a weapon: ${weaponId}` };
    }
    // CW-037 Proximity Bomb: placed in the Play Area via playWeapon, never
    // spent as an Explore/Attack Weapon (its printed Damage is the trap's).
    if (isProximityBombDef(weaponCardDef)) {
      return { ok: false, reason: 'Proximity Bomb is placed in the Play Area, not used as a Weapon' };
    }
    const zoeyBan = seatAbilities(state, selection.seat).some(x =>
      x.kind === 'cannotUseWeaponTag'
        ? effectiveWeaponTags(state, selection.seat, weaponId).includes(x.tag)
        : false);
    if (zoeyBan) {
      return { ok: false, reason: `Zoey cannot use this weapon (${weaponCardDef.name ?? weaponId})` };
    }
  }
  const sniperIds = selection.weapons.filter(id =>
    cardDef(state, id)?.weaponEffects?.some(e => e.kind === 'cannotUseWithNonExplosiveWeapons') === true);
  if (sniperIds.length > 0) {
    const illegalCompanion = selection.weapons.some(id =>
      !sniperIds.includes(id)
        && (cardDef(state, id)?.weaponTags ?? []).includes('explosive') === false);
    if (illegalCompanion) {
      return { ok: false, reason: 'Semi-Auto Sniper Rifle cannot be used with other non-Explosive weapons' };
    }
  }
  const allocationError = xAmmoAllocationError(state, selection.weapons, selection.ammoByWeapon);
  if (allocationError !== null) {
    return { ok: false, reason: allocationError };
  }
  const requiredAmmo = requiredAmmoForExplore(
    state,
    selection.seat,
    selection.weapons,
    leaderAbils,
    selection.ammoByWeapon,
    lowOnAmmoActive(state) && state.seats[selection.seat]?.lowOnAmmoChoice !== 'paid',
  );
  if (player.turnAmmo < requiredAmmo) {
    return { ok: false, reason: 'insufficient ammo' };
  }
  const blowbackArmed = selection.weapons.some(id =>
    cardDef(state, id)?.weaponEffects?.some(e => e.kind === 'discardPistolsForDamage') === true);
  for (const pid of selection.discardedPistols ?? []) {
    if (!player.hand.includes(pid)) {
      return { ok: false, reason: `discarded Pistol not in hand: ${pid}` };
    }
    const pdef = cardDef(state, pid);
    if (pdef?.type !== 'weapon' || !(pdef.weaponTags ?? []).includes('pistol')) {
      return { ok: false, reason: `not a Pistol card: ${pid}` };
    }
    if (selection.weapons.includes(pid)) {
      return { ok: false, reason: `cannot discard a weapon being used: ${pid}` };
    }
  }
  if (!blowbackArmed && (selection.discardedPistols ?? []).length > 0) {
    return { ok: false, reason: 'no Blowback Pistol in use' };
  }
  return null;
}

export function validateAction(state: GameState, action: Action): ValidationResult {
  if (state.speedMini !== undefined) return validateSpeedAction(state, action);
  const player = 'seat' in action ? state.seats[action.seat] : undefined;

  // Prompt-gating: while any prompt awaits this seat, only chooseOption (for
  // that prompt) is legal. Choice effects must resolve before further cards
  // can be played (user rule: "resolve before another card").
  // postTurnTrashChoose IS the end-of-turn phase's resolution action, so it
  // must be legal while its own prompt is open.
  if (action.type !== 'startGame' && action.type !== 'chooseOption' && action.type !== 'postTurnTrashChoose') {
    const open = state.prompts.some(p => p.seat === ('seat' in action ? action.seat : -1));
    // Aya Brea L2: the borrowed ability is a real activation and may itself
    // raise a prompt, so it must be legal while the grant's own prompt is
    // being answered.
    const borrowing = action.type === 'useCharacterAbility'
      && (state.seats[action.seat]?.borrowedAbilityFrom?.length ?? 0) > 0;
    if (open && !borrowing) {
      return { ok: false, reason: `${action.type}: resolve pending prompt first` };
    }
    // Back For More Assist: the window belongs to another seat, so the
    // active seat's own-prompt gate above does not cover it. Nothing may
    // happen until the parked Explore is resolved.
    if (state.b4mAssistAsk !== undefined) {
      return { ok: false, reason: `${action.type}: resolve the Assist window first` };
    }
    // Back For More Co-Op allocation: the prompt belongs to the exploring
    // seat, so nothing may happen until the parked Explore is resolved.
    if (state.b4mAllocationAsk !== undefined) {
      return { ok: false, reason: `${action.type}: resolve the allocation prompt first` };
    }
  }
  // Outbreak: "A face down Character is considered to be out of the game."
  // A downed Character cannot start actions; its turn is consumed by the
  // revive in startTurn, and this guard also covers a Character downed
  // mid-turn by its own action (the hand is gone, so there is nothing to do
  // but end the turn). chooseOption stays legal so pending prompts resolve.
  if (
    action.type !== 'startGame' &&
    action.type !== 'chooseOption' &&
    action.type !== 'endTurn' &&
    player !== undefined &&
    player.downed
  ) {
    return { ok: false, reason: `${action.type}: player is downed` };
  }

  switch (action.type) {
    case 'startGame':
      if (state.phase !== 'setup') {
        return { ok: false, reason: 'startGame: not in setup phase' };
      }
      if (action.setup.players.length < 1 || action.setup.players.length > 5) {
        return { ok: false, reason: 'startGame: bad player count' };
      }
      return { ok: true };

    case 'playActionCard':
      if (state.phase !== 'main') {
        return { ok: false, reason: 'playActionCard: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `playActionCard: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'playActionCard: player is dead' };
      }
      // MA-019/027: cannot use Action CARDS during this turn.
      if (player.b4mNoActionCardsThisTurn === true) {
        return { ok: false, reason: 'playActionCard: cannot play Action cards this turn' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'playActionCard: not your turn' };
      }
      // A free repeat (Trevor's Tomb) costs no Action and re-resolves the card
      // from the PLAY AREA, so it is exempt from both checks. Statue Corridor
      // (loc-029) likewise frees gold-icon action cards from the Action cost.
      const playDef = state.cardDefs[state.cards[action.instanceId]?.cardId ?? ''];
      const freeGoldAction = statueCorridorInvested(state, action.seat) && playDef?.type === 'action' && (playDef?.bonuses?.gold ?? 0) > 0;
      // B4M-AC-012 Pursue And Evade: only one may be played per turn.
      if (playDef?.id === 'b4m-ac-012' && player.b4mPursueUsedTurn === state.turnNumber) {
        return { ok: false, reason: 'playActionCard: already played Pursue And Evade this turn' };
      }
      // Taxidermy Room (loc-039): the revealer may not play actions this turn.
      if (player.blockedActionPlaysThisTurn === true && action.isFreePlay !== true) {
        return { ok: false, reason: 'playActionCard: Taxidermy Room blocks action plays this turn' };
      }
      if (action.isFreeRepeat !== true && action.isFreePlay !== true && !freeGoldAction && player.actionsLeft < 1) {
        return { ok: false, reason: 'playActionCard: no actions left' };
      }
      if (!player.hand.includes(action.instanceId) && !player.playArea.includes(action.instanceId)) {
        return { ok: false, reason: `playActionCard: card not in hand: ${action.instanceId}` };
      }
      const actionCardDef = cardDef(state, action.instanceId);
      if (actionCardDef === undefined) {
        return { ok: false, reason: `playActionCard: unknown card: ${action.instanceId}` };
      }
      if (actionCardDef.type !== 'action') {
        return { ok: false, reason: `playActionCard: not an action card: ${action.instanceId}` };
      }
      // WE-048 Hunting Bow: while it is in the Play Area, the player cannot
      // play Actions.
      const bowInPlayArea = player.playArea.some(id => {
        const d = cardDef(state, id);
        return d?.type === 'weapon' && (d.weaponEffects ?? []).some(e => e.kind === 'cannotPlayActionsWhileInPlayArea');
      });
      if (bowInPlayArea) {
        return { ok: false, reason: 'playActionCard: Hunting Bow prevents playing Actions' };
      }
      return { ok: true };

    case 'playItem':
      if (state.phase !== 'main') {
        return { ok: false, reason: 'playItem: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `playItem: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'playItem: player is dead' };
      }
      // Outbreak rulebook: Infected Characters cannot play Items unless a
      // card says otherwise.
      if (player.isInfectedCharacter === true) {
        return { ok: false, reason: 'playItem: infected characters cannot play items' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'playItem: not your turn' };
      }
      if (!player.hand.includes(action.instanceId)) {
        return { ok: false, reason: `playItem: card not in hand: ${action.instanceId}` };
      }
      // Chris L1: a character that cannot be healed cannot be the TARGET of a
      // healing item. Healing your Partner is still legal when the Main
      // character is Chris (and vice versa).
      {
        const itemDef = cardDef(state, action.instanceId);
        const heals = (itemDef?.itemEffects ?? []).some(
          e => e.kind === 'healToFull' || e.kind === 'healFixed20OrTrashWithSecondFor60'
        );
        if (heals) {
          const target = action.healTarget ?? 'main';
          if (target === 'partner' && !player.partnerInstanceId) {
            return { ok: false, reason: 'playItem: no partner to heal' };
          }
          if (characterCannotBeHealed(state, action.seat, target)) {
            return { ok: false, reason: 'playItem: that character cannot be healed' };
          }
        }
      }
      const itemCardDef = cardDef(state, action.instanceId);
      if (itemCardDef === undefined) {
        return { ok: false, reason: `playItem: unknown card: ${action.instanceId}` };
      }
      if (itemCardDef.type !== 'item') {
        return { ok: false, reason: `playItem: not an item card: ${action.instanceId}` };
      }
      return { ok: true };

    case 'playAmmo':
      if (state.phase !== 'main') {
        return { ok: false, reason: 'playAmmo: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `playAmmo: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'playAmmo: player is dead' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'playAmmo: not your turn' };
      }
      if (!player.hand.includes(action.instanceId)) {
        return { ok: false, reason: `playAmmo: card not in hand: ${action.instanceId}` };
      }
      const ammoCardDef = cardDef(state, action.instanceId);
      if (ammoCardDef === undefined) {
        return { ok: false, reason: `playAmmo: unknown card: ${action.instanceId}` };
      }
      if (ammoCardDef.type !== 'ammunition') {
        return { ok: false, reason: `playAmmo: not an ammo card: ${action.instanceId}` };
      }
      return { ok: true };

    case 'playWeapon':
      if (state.phase !== 'main') {
        return { ok: false, reason: 'playWeapon: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `playWeapon: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'playWeapon: player is dead' };
      }
      // Outbreak rulebook: Infected Characters cannot play Weapons.
      if (player.isInfectedCharacter === true) {
        return { ok: false, reason: 'playWeapon: infected characters cannot play weapons' };
      }
      // MA-048 Ustanak (Cage): the chosen Player cannot play Weapon cards.
      if (player.b4mNoWeaponCardsThisTurn === true) {
        return { ok: false, reason: 'playWeapon: cannot play Weapon cards this turn' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'playWeapon: not your turn' };
      }
      if (!player.hand.includes(action.instanceId)) {
        return { ok: false, reason: `playWeapon: card not in hand: ${action.instanceId}` };
      }
      const weaponCardDef = cardDef(state, action.instanceId);
      if (weaponCardDef === undefined) {
        return { ok: false, reason: `playWeapon: unknown card: ${action.instanceId}` };
      }
      if (weaponCardDef.type !== 'weapon') {
        return { ok: false, reason: `playWeapon: not a weapon card: ${action.instanceId}` };
      }
      // B4M-WE-025 Remote Bomb and CW-037 Proximity Bomb are played this way:
      // putting the Weapon into the Play Area unused is its printed effect
      // (hold for next turn / place a trap that stays in play). Every other
      // weapon is played as part of an Explore.
      const placeable = (weaponCardDef.weaponEffects ?? []).some(e =>
        e.kind === 'holdInsteadOfUseThisTurn' || e.kind === 'proximityBombTrap');
      if (!placeable) {
        return { ok: false, reason: 'playWeapon: this weapon cannot be held' };
      }
      // A placed Weapon must still be usable by this seat (the Remote Bomb
      // becomes mandatory next turn; a Proximity Bomb is a Weapon card play
      // all the same), so never allow a placement the seat could not honour.
      if (!seatCanUseWeapon(state, action.seat, weaponCardDef)) {
        return { ok: false, reason: 'playWeapon: this seat cannot use the weapon' };
      }
      return { ok: true };

    case 'explore':
      // Versus Mode: there is no Mansion to Explore — spend the Explore on an
      // Attack instead.
      if (state.versusMode === true) {
        return { ok: false, reason: 'explore: Versus Mode has no Mansion — Attack instead' };
      }
      // Fan Location (Bedroom): no Mansion reveals this turn.
      if (state.mansionRevealBlockedSeat === action.seat) {
        return { ok: false, reason: 'explore: the Bedroom blocks Mansion reveals this turn' };
      }
      if (state.phase !== 'main') {
        return { ok: false, reason: 'explore: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `explore: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'explore: player is dead' };
      }
      // Outbreak rulebook: an Infected Character CANNOT Explore the Mansion.
      // Its single Explore is used to Attack another Character instead.
      if (player.isInfectedCharacter === true) {
        return { ok: false, reason: 'explore: infected characters cannot explore the mansion' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'explore: not your turn' };
      }
      if (player.exploresLeft < 1) {
        return { ok: false, reason: 'explore: no explores left' };
      }
      // Multi-explore (rulebook "Extra Explore"): the player chooses how many
      // Explores this action spends. exploreCount is the number of Mansion cards
      // revealed and battled as ONE combined engagement, so it is bounded by the
      // Mansion size and by the Explores the player can put into it: the ones
      // they still hold PLUS the ones the selected weapons grant this turn
      // (a Pump-Action Shotgun's "+1 Explore" can be spent in the same action,
      // revealing two cards at once, or saved for a later explore).
      if (!Number.isInteger(action.exploreCount) || action.exploreCount < 1) {
        return { ok: false, reason: 'explore: bad explore count' };
      }
      const grantedExplores = grantedExploresFor(action.weapons.map(id => cardDef(state, id)));
      if (action.exploreCount > player.exploresLeft + grantedExplores) {
        return { ok: false, reason: 'explore: not enough explores' };
      }
      if (action.exploreCount > deckCount({ deck: state.mansionDeck })) {
        return { ok: false, reason: 'explore: mansion too small' };
      }
      if (action.leader === 'partner' && player.partnerInstanceId === undefined) {
        return { ok: false, reason: 'explore: no partner' };
      }
      // The leading character is the one fighting, so its abilities gate the
      // explore — a partner-led explore uses the Partner's abilities (level
      // derived from the Main character's Decorations), not the Main's.
      const leader: 'main' | 'partner' = action.leader === 'partner' ? 'partner' : 'main';
      const leaderAbils = leaderAbilities(state, action.seat, leader);
      // An unarmed explore is legal: the player simply declares zero Weapons.
      // FCH-008 Sherry Birkin: she cannot use Weapons at all.
      if (leaderAbils.some(a => a.kind === 'cannotUseWeapons')) {
        return { ok: false, reason: 'explore: cannot use weapons' };
      }
      // B4M-MA-092 Enhanced C-Virus: the attached Main Character may still Explore,
      // just without Weapons. A Partner-led Explore is unaffected.
      if (player.b4mCannotUseWeapons === true && leader === 'main' && action.weapons.length > 0) {
        return { ok: false, reason: 'explore: cannot use weapons' };
      }
      // B4M-MA-048 Ustanak (Cage): the Player cannot use Weapons at all.
      if (player.b4mNoWeaponCardsThisTurn === true && action.weapons.length > 0) {
        return { ok: false, reason: 'explore: cannot use weapons' };
      }
      // singleWeaponLimiter: cannot use >1 weapon in one explore.
      if (action.weapons.length > 1 && leaderAbils.some(a => a.kind === 'singleWeaponLimiter')) {
        return { ok: false, reason: 'explore: single weapon limiter' };
      }
      // B4M-WE-025 Remote Bomb held on an earlier turn: the card says it MUST be
      // used, so every Explore this turn has to include it. (Holding it again
      // or exploring around it would break the printed obligation.)
      const heldDue = usableDueHeldWeaponIds(state, action.seat);
      for (const heldId of heldDue) {
        if (!action.weapons.includes(heldId)) {
          return { ok: false, reason: `explore: must use the held Weapon first: ${heldId}` };
        }
      }
      // weaponCostCap (Josh L1): cannot use weapons costing maxCost or more.
      const costCap = weaponCostCap(leaderAbils);
      if (costCap !== undefined && action.weapons.some(id => (cardDef(state, id)?.cost ?? 0) >= costCap)) {
        return { ok: false, reason: 'explore: weapon cost cap' };
      }
      // One entry in `weapons` is one USE. A weapon may appear more than once
      // only while a reuse ability leaves uses available (Leon L2 pistols:
      // "pay its ammo requirement twice for that weapon to apply its effect
      // and damage twice"). Anything beyond the per-turn cap is rejected.
      for (const weaponId of action.weapons) {
        const uses = action.weapons.filter(id => id === weaponId).length;
        if (!canUseWeaponTimes(state, action.seat, weaponId, uses)) {
          return { ok: false, reason: `explore: weapon already used: ${weaponId}` };
        }
      }
      for (const weaponId of action.weapons) {
              // Weapon-reuse abilities (Leon L2 pistolsTwicePerTurn): a weapon
              // already in the play area may be used again this turn. Shared
              // rule — see engine/weaponReuse.ts. Alliance Partner
              // Modification: a weapon attached to the Partner may also be
              // used (it stays attached; it is not moved or trashed).
              // CW-006 Kukri (playFromDiscardOnExplore): may be played from discard.
              // cu-006 Ashley: a Main who cannot use Weapons cannot field
              // hand/play-area/discard weapons (only Partner-attached weapons).
              // Mirror case: a Partner who cannot use Weapons (FCH-008 Sherry)
              // cannot field Partner-attached weapons.
              if (!weaponSourceAllowed(state, action.seat, weaponId)) {
                return { ok: false, reason: 'explore: cannot use weapons' };
              }
              if (!player.hand.includes(weaponId) && !canReuseWeapon(state, action.seat, weaponId) && !isPartnerWeapon(state, action.seat, weaponId) && !canPlayFromDiscard(state, action.seat, weaponId)) {
                return { ok: false, reason: `explore: weapon not in hand: ${weaponId}` };
              }
              // A Partner's attached weapon stays attached, so the normal
              // "left hand -> play area" once-per-turn limit would not apply;
              // enforce it explicitly (reuse abilities still extend it).
              if (isPartnerWeapon(state, action.seat, weaponId) && remainingWeaponUses(state, action.seat, weaponId) < 1) {
                return { ok: false, reason: `explore: weapon already used: ${weaponId}` };
              }
              const weaponCardDef = cardDef(state, weaponId);
              if (weaponCardDef === undefined) {
                return { ok: false, reason: `explore: unknown weapon: ${weaponId}` };
              }
              if (!isExploreWeaponCard(weaponCardDef)) {
                return { ok: false, reason: `explore: not a weapon: ${weaponId}` };
              }
              // CW-037 Proximity Bomb: placed in the Play Area via playWeapon,
              // never spent as an Explore Weapon (mirrors the shared
              // explore-style weapon-set check used by Attack).
              if (isProximityBombDef(weaponCardDef)) {
                return { ok: false, reason: 'explore: Proximity Bomb is placed in the Play Area, not used as a Weapon' };
              }
              // z-001 Zoey L1: cannot use weapons with the banned tag (shotgun).
              const zoeyBan = seatAbilities(state, action.seat).some(x =>
                x.kind === 'cannotUseWeaponTag'
                  ? effectiveWeaponTags(state, action.seat, weaponId).includes(x.tag)
                  : false);
              if (zoeyBan) {
                return { ok: false, reason: `explore: Zoey cannot use this weapon (${weaponCardDef.name ?? weaponId})` };
              }
            }
            // CW-033 Semi-Auto Sniper Rifle: "cannot be used with other
            // 'non-Explosive' weapons while Exploring" — when it is in the
            // selection every OTHER weapon must carry the Explosive tag.
            const sniperIds = action.weapons.filter(id =>
              cardDef(state, id)?.weaponEffects?.some(e => e.kind === 'cannotUseWithNonExplosiveWeapons') === true);
            if (sniperIds.length > 0) {
              const illegalCompanion = action.weapons.some(id =>
                !sniperIds.includes(id)
                && (cardDef(state, id)?.weaponTags ?? []).includes('explosive') === false);
              if (illegalCompanion) {
                return { ok: false, reason: 'explore: Semi-Auto Sniper Rifle cannot be used with other non-Explosive weapons' };
              }
            }
            // X-ammo weapons (Gatling Gun et al.): the player allocates how much
            // Ammo to spend, and that amount IS the weapon's cost and damage.
            // Only an x-ammo weapon IN the selection may be allocated, and never
            // more than its printed cap.
            const allocationError = xAmmoAllocationError(state, action.weapons, action.ammoByWeapon);
            if (allocationError !== null) {
              return { ok: false, reason: `explore: ${allocationError}` };
            }
            // Ability-aware ammo cost (Leon L1 pistols -10, Sheva L2 rifles -20,
            // Skill discounts, Claire/Jill Mercenaries modifiers). X-ammo weapons
            // cost exactly what was allocated.
            const requiredAmmo = requiredAmmoForExplore(
              state,
              action.seat,
              action.weapons,
              leaderAbils,
              action.ammoByWeapon,
              lowOnAmmoActive(state) && state.seats[action.seat]?.lowOnAmmoChoice !== 'paid',
            );
            if (player.turnAmmo < requiredAmmo) {
              return { ok: false, reason: 'explore: insufficient ammo' };
            }
            // WE-025 Blowback Pistol: the discarded cards must be Pistol weapons
            // in hand, and at least one used weapon must carry the effect.
            const blowbackArmed = action.weapons.some(id =>
              cardDef(state, id)?.weaponEffects?.some(e => e.kind === 'discardPistolsForDamage') === true);
            for (const pid of action.discardedPistols ?? []) {
              if (!player.hand.includes(pid)) {
                return { ok: false, reason: `explore: discarded Pistol not in hand: ${pid}` };
              }
              const pdef = cardDef(state, pid);
              if (pdef?.type !== 'weapon' || !(pdef.weaponTags ?? []).includes('pistol')) {
                return { ok: false, reason: `explore: not a Pistol card: ${pid}` };
              }
              if (action.weapons.includes(pid)) {
                return { ok: false, reason: `explore: cannot discard a weapon being used: ${pid}` };
              }
            }
            if (!blowbackArmed && (action.discardedPistols ?? []).length > 0) {
              return { ok: false, reason: 'explore: no Blowback Pistol in use' };
            }
            return { ok: true };

    case 'attack':
      if (state.phase !== 'main') {
        return { ok: false, reason: 'attack: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `attack: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'attack: player is dead' };
      }
      // Outbreak: a face-down Character is out of the game and cannot act.
      if (player.downed) {
        return { ok: false, reason: 'attack: player is downed' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'attack: not your turn' };
      }
      const target = state.seats[action.targetSeat];
      if (target === undefined) {
        return { ok: false, reason: 'attack: unknown target' };
      }
      if (action.targetSeat === action.seat) {
        return { ok: false, reason: 'attack: cannot attack yourself' };
      }
      if (target.dead) {
        return { ok: false, reason: 'attack: target is dead' };
      }
      // Outbreak: a face-down Character cannot be targeted by effects.
      if (target.downed) {
        return { ok: false, reason: 'attack: target is downed' };
      }
      if (player.exploresLeft < 1) {
        return { ok: false, reason: 'attack: no explores left' };
      }
      // Outbreak PvP is strictly cross-type (stated ruling 2026-11-25): a
      // non-Infected Character can only attack Infected Characters, and an
      // Infected Character can only attack non-Infected Characters (and only
      // with Infection cards, never weapons — enforced by the branches below).
      // Versus Mode is free-for-all: any living, face-up Character may be
      // attacked, and a non-Infected attacker uses Weapons normally.
      if (state.versusMode !== true) {
        if (player.isInfectedCharacter === true && target.isInfectedCharacter === true) {
          return { ok: false, reason: 'attack: infected cannot attack infected' };
        }
        if (player.isInfectedCharacter !== true && target.isInfectedCharacter !== true) {
          return { ok: false, reason: 'attack: non-infected can only attack infected characters' };
        }
      }
      // IN-005 Drag: the attacked character cannot attack back next turn.
      if (player.cannotAttackSeatNextTurn === action.targetSeat) {
        return { ok: false, reason: 'attack: Drag prevents attacking back' };
      }
      const weapons = action.weapons ?? (action.weaponInstanceId !== undefined ? [action.weaponInstanceId] : []);
      if (player.isInfectedCharacter === true) {
        // Infected Characters attack with Infection cards only — never weapons
        // (stated ruling). Infection cards are their Weapon cards: any number
        // may be selected and they all resolve at once.
        if (weapons.length > 0 || action.weaponInstanceId !== undefined) {
          return { ok: false, reason: 'attack: infected characters attack with infection cards, not weapons' };
        }
        for (const iid of action.infectionCardIds ?? []) {
          const idef = cardDef(state, iid);
          if (idef === undefined || !idef.id.startsWith('in-')) {
            return { ok: false, reason: 'attack: not an infection card' };
          }
          if (!player.hand.includes(iid)) {
            return { ok: false, reason: 'attack: infection card not in hand' };
          }
        }
        return { ok: true };
      }
      if ((action.infectionCardIds ?? []).length > 0) {
        return { ok: false, reason: 'attack: only infected characters use infections' };
      }
      // Non-Infected attacks select Weapons exactly like an explore and are
      // priced by the same ability-aware Ammo Requirement. Zero Weapons is a
      // legal unarmed attack (the rulebook lets an explore declare none).
      const weaponError = validateExploreStyleWeaponSet(state, {
        seat: action.seat,
        weapons,
        ...(action.ammoByWeapon !== undefined ? { ammoByWeapon: action.ammoByWeapon } : {}),
        ...(action.discardedPistols !== undefined ? { discardedPistols: action.discardedPistols } : {}),
        ...(action.leader !== undefined ? { leader: action.leader } : {}),
      }, player);
      if (weaponError !== null) {
        return { ok: false, reason: `attack: ${weaponError.reason}` };
      }
      return { ok: true };

    case 'buy':
      if (state.phase !== 'main') {
        return { ok: false, reason: 'buy: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `buy: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'buy: player is dead' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'buy: not your turn' };
      }
      if (player.buysLeft < 1) {
        return { ok: false, reason: 'buy: no buys left' };
      }
      // Fan Location (Bar): a token on the pile costs 1 XP (2 to remove it).
      // Exhibition Room (loc-045) moves the pile's XP to itself instead, so the
      // buyer owes no personal XP.
      if (pileHasXpToken(state, action.pileId) && (player.xp ?? 0) < 1 && !exhibitionInPlay(state)) {
        return { ok: false, reason: 'buy: that pile carries an XP token and you have no XP' };
      }
      const pile = state.marketPiles[action.pileId];
      if (pile === undefined) {
        return { ok: false, reason: `buy: unknown pile: ${action.pileId}` };
      }
      if (pile.cards.length === 0) {
        return { ok: false, reason: `buy: empty pile: ${action.pileId}` };
      }
      const topCardId = pile.cards[0];
      if (topCardId === undefined) {
        return { ok: false, reason: `buy: empty pile: ${action.pileId}` };
      }
      const topCardDef = cardDef(state, topCardId);
      if (topCardDef === undefined) {
        return { ok: false, reason: `buy: unknown card: ${topCardId}` };
      }
      if (topCardDef.cost === undefined) {
        return { ok: false, reason: `buy: not for sale: ${topCardId}` };
      }
      // Discounts (Mikhail L1, Billy Coen L1 melee) apply to the
      // affordability check too, or the buy is rejected unless the player
      // holds the RAW cost even though applyAction would charge less.
      if (player.turnGold < Math.max(0, buyCostAfterReduction(seatAbilities(state, action.seat), topCardDef, player.agentCardType)
        - locationBuyCostReduction(state, action.seat) + b4mBuyCostSurcharge(state, topCardDef))) {
        return { ok: false, reason: 'buy: insufficient gold' };
      }
      return { ok: true };

    case 'useCharacterAbility':
      if (state.phase !== 'main') {
        return { ok: false, reason: 'useCharacterAbility: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `useCharacterAbility: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'useCharacterAbility: player is dead' };
      }
      if (action.seat !== state.activeSeat) {
        // Aya Brea L2 grant: the borrowed activation happens on THIS seat's own
        // turn, but the ability belongs to another character — so the normal
        // active-seat check still applies to the ACTIVATING seat.
        return { ok: false, reason: 'useCharacterAbility: not your turn' };
      }
      // Alliance Partner Modification: the ability may belong to the Main
      // character or to the Partner (whose level follows the Main's Decorations).
      // Aya Brea L2: `borrowedFrom` names ANOTHER seat's character, whose def and
      // level supply the ability while this seat's grant authorises it.
      const borrowedFromId = action.borrowedFrom;
      let source = characterSource(state, action.seat, action.character ?? 'main');
      if (borrowedFromId !== undefined) {
        const donor = state.seats.find(s => s.seat !== action.seat && !s.dead && !s.downed
          && state.cardDefs[state.cards[s.characterInstanceId]?.cardId ?? '']?.id === borrowedFromId);
        source = donor === undefined ? undefined : characterSource(state, donor.seat, 'main');
      }
      if (source === undefined) {
        return { ok: false, reason: `useCharacterAbility: unknown character: ${action.character ?? 'main'}` };
      }
      const charDef = source.def;
      const charLevel = source.level;
            if (charDef.abilities === undefined) {
              return { ok: false, reason: `useCharacterAbility: character has no abilities` };
            }
            if (action.abilityIndex < 0 || action.abilityIndex >= charDef.abilities.length) {
              return { ok: false, reason: `useCharacterAbility: bad ability index: ${action.abilityIndex}` };
            }
            const ability = charDef.abilities[action.abilityIndex];
            if (ability === undefined) {
              return { ok: false, reason: `useCharacterAbility: bad ability index: ${action.abilityIndex}` };
            }
            // Abilities must be unlocked at the character's current level.
                  if (ability.level > charLevel) {
                    return { ok: false, reason: 'useCharacterAbility: ability not unlocked' };
                  }
            // Aya Brea L2 grant: while `borrowedAbilityFrom` is armed this seat
            // may activate ONE manual ability belonging to a character in that
            // list. The grant is consumed by the activation (see the wrapper).
            // A borrowed activation keeps every per-ability precondition below,
            // but skips the once-per-turn LOG SCAN — that scan keys on the
            // ACTIVATING seat + ability index, which for a borrow would compare
            // against the donor's index and could false-block on an unrelated
            // same-index ability of the borrower.
            const borrowedActivation = (player.borrowedAbilityFrom?.length ?? 0) > 0
              && action.borrowedFrom !== undefined
              && (player.borrowedAbilityFrom ?? []).includes(action.borrowedFrom)
              && charDef.id === action.borrowedFrom;
            if ((player.borrowedAbilityFrom?.length ?? 0) > 0 && action.borrowedFrom !== undefined && !borrowedActivation) {
              return { ok: false, reason: 'useCharacterAbility: that character\'s ability was not granted' };
            }
      // PR-005 Albert Wesker L1/L2: gated on MAXIMUM Health, not current Health —
      // the print says "if Albert's Maximum Health is 80 or less".
      if (ability.kind === 'drawOncePerTurnIfMaxHpAtMost'
          || ability.kind === 'exploreOncePerTurnIfMaxHpAtMost') {
        const threshold = (ability as { hpThreshold?: number }).hpThreshold ?? 80;
        if ((player.maxHp ?? 0) > threshold) {
          return { ok: false, reason: 'useCharacterAbility: Maximum Health is above the threshold' };
        }
      }
      // b4m-ch-011 Piers L2: "when you have 7 or more cards in your Inventory".
      if (ability.kind === 'drawOncePerTurnIfInventoryAtLeast'
          && player.inventory.length < ability.count) {
        return { ok: false, reason: 'useCharacterAbility: too few cards in Inventory' };
      }
      // b4m-ch-002 Jake L1: costs 1 Action and needs another Player to hand
      // the delayed Action to.
      if (ability.kind === 'spendActionDrawOneAndGrantActionNextTurn') {
        if (player.actionsLeft < 1) {
          return { ok: false, reason: 'useCharacterAbility: no Action to spend' };
        }
        const others = state.seats.filter(s => s.seat !== action.seat && !s.dead && !s.downed);
        if (others.length === 0) {
          return { ok: false, reason: 'useCharacterAbility: no other players' };
        }
      }
      // b4m-ch-002 Jake L2: needs a "Melee" Weapon in the Discard Pile.
      if (ability.kind === 'meleeWeaponFromDiscardToHand') {
        const hasMelee = player.discard.some(id => {
          const d = cardDef(state, id);
          return d?.type === 'weapon' && (d.weaponTags ?? []).includes('melee');
        });
        if (!hasMelee) {
          return { ok: false, reason: 'useCharacterAbility: no "Melee" Weapon in discard' };
        }
      }

      switch (ability.kind) {
        case 'xpForPlusDamageThisTurn': {
          // CC-003 Svetlana L2: costs 1 XP; repeatable while XP remains (the
          // card prints no once-per-turn limit). Not part of the once-per-turn
          // log-scan group below.
          if ((player.xp ?? 0) < 1) {
            return { ok: false, reason: 'useCharacterAbility: no XP to remove' };
          }
          return { ok: true };
        }
        case 'plusDamageThisTurn':
        case 'herbTrashForActionOrExplore':
        case 'attachCardFaceDownToCharacter':
        case 'nameTypeRevealInventoryTop':
        case 'drawOncePerTurnIfMaxHpAtMost':
        case 'drawOncePerTurnIfInventoryAtLeast':
        case 'spendActionDrawOneAndGrantActionNextTurn':
        case 'meleeWeaponFromDiscardToHand':
        case 'exploreOncePerTurnIfMaxHpAtMost':
        case 'exchangeHandWithInventoryTop':
        case 'revealMansionTopNoEffect':
        case 'revealInventoryTopForAction':
        case 'trashFromHandAtWill':
        case 'forceExploreOtherPlayer':
        case 'giveOneCardToPlayerThenMaybeAnother':
        case 'revealHandForDamageIfTwoTypes':
        case 'choosePlayerToDiscardOneCardDuringTurn':
        case 'discardCardToInventoryBottom':
        case 'inventoryBottomToTop':
        case 'gainAmmoX10ForGold':
        case 'trashAmmoForAmmoUpTo30More':
        case 'discardCardForPeekMansionTopAndDamage':
        case 'useAnotherCharactersAbility':
        case 'discardToHandIfTenPlus':
        case 'discardCardForHealAndDamage':
        case 'chosenWeaponTypeAmmoDiscount':
        case 'discardAnyForAmmo':
        case 'gainInfectionForGold':
        case 'moveHandCardToTopOfInventory':
        case 'discardForActionFromDiscard':
        case 'gainSpecificWeaponIntoInventory':
        case 'movePlayAreaWeaponToInventoryTop':
        case 'discardWeaponToCopyEffects':
        case 'choosePlayerIncreaseAmmoReqNextTurn':
        case 'discardActionCardFromHandForPlusTwoCards':
        case 'forceAllyExploreWithSupport':
        case 'stunRodCharge':
        case 'revealWeaponTagFromHandForCards':
        case 'moveMansionBottomToTop':
        case 'gainMarketWeaponWithTagDuringTurn':
        case 'gainAmmoOrItemFromResourceArea':
        case 'peekHandDiscardChosenCard':
        case 'fullHpBowBuffAndMansionPeek':
        case 'peekAnyInventoryTopDiscard':
        case 'nameTypeRevealInventoryTopBuy': {
          // Manual triggers are once per turn. Barry's bonus stacks (unlimited
          // would break the game); Sheva's exchange could ping-pong the same
          // two cards and Ada's peek is repeatable-identical — both would
          // stall a greedy bot. Rebecca still trashes any number of cards via
          // the DONE chain within her one activation. Scan the log back to
          // this seat's last endTurn for a prior use of the same ability.
          // Aya's borrowed activation skips this: the scan keys on the
          // activating seat + index, which would not match the donor's own use.
          if (!borrowedActivation) {
            for (let i = state.log.length - 1; i >= 0; i--) {
              const logged = state.log[i]?.action;
              if (logged === undefined) continue;
              if (logged.type === 'endTurn' && logged.seat === action.seat) break;
              if (
                logged.type === 'useCharacterAbility' &&
                logged.seat === action.seat &&
                logged.abilityIndex === action.abilityIndex
              ) {
                return { ok: false, reason: 'useCharacterAbility: already used this turn' };
              }
            }
            // Check if this start-of-turn ability was already used via the turn-start prompt.
            // Only abilities that can FIRE from a turn-start prompt belong in that
            // flag; a manual ability is already covered by the log scan above.
            if (state.usedStartOfTurnAbilities?.[ability.kind]) {
              return { ok: false, reason: 'useCharacterAbility: start-of-turn ability already used this turn' };
            }
          }
          if (ability.kind === 'forceAllyExploreWithSupport') {
            const others = state.seats.filter(s => s.seat !== action.seat && !s.dead && !s.downed);
            if (others.length === 0) {
              return { ok: false, reason: 'useCharacterAbility: no other players' };
            }
            // NOTE: deliberately NO Ammo precondition. The forced explore always
            // happens (the card says Sherry forces it); the resolution spends
            // whichever weapons the combined Ammo can pay for, and an empty
            // arsenal still explores unarmed. A hand-dependent check here would
            // also DISAGREE between the server (full state) and the client
            // (other seats' hands are sanitized to hidden-*), offering an
            // ability button the server then rejects.
          }
          if (ability.kind === 'stunRodCharge') {
            // B4M-CH-005 L1: costs 1 Action, so it needs one to spend.
            if (player.actionsLeft < 1) {
              return { ok: false, reason: 'useCharacterAbility: no Action to spend' };
            }
          }
          if (ability.kind === 'moveMansionBottomToTop') {
            // lo-001 Louis L1: needs at least two cards for a meaningful move.
            if (state.mansionDeck.length < 2) {
              return { ok: false, reason: 'useCharacterAbility: Mansion has fewer than 2 cards' };
            }
          }
          if (ability.kind === 'revealWeaponTagFromHandForCards') {
            // CC-002 Javier Hidalgo L1: the ability needs a tag Weapon in hand
            // to reveal (the tag comes from the ability variant).
            const hasTagWeapon = player.hand.some(id => {
              const d = cardDef(state, id);
              return d?.weaponTags?.includes(ability.tag) ?? false;
            });
            if (!hasTagWeapon) {
              return { ok: false, reason: 'useCharacterAbility: no weapon of that tag in hand' };
            }
          }
          if (ability.kind === 'exchangeHandWithInventoryTop') {
            if (player.hand.length === 0 || player.inventory.length === 0) {
              return { ok: false, reason: 'useCharacterAbility: needs a card in hand and Inventory' };
            }
          }
          if (ability.kind === 'revealMansionTopNoEffect' && state.mansionDeck.length === 0) {
            return { ok: false, reason: 'useCharacterAbility: Mansion is empty' };
          }
          if (ability.kind === 'revealInventoryTopForAction' && player.inventory.length === 0) {
            return { ok: false, reason: 'useCharacterAbility: Inventory is empty' };
          }
          if (ability.kind === 'trashFromHandAtWill' && player.hand.length === 0) {
            return { ok: false, reason: 'useCharacterAbility: hand is empty' };
          }
          if (ability.kind === 'forceExploreOtherPlayer') {
            const others = state.seats.filter(s => s.seat !== action.seat && !s.dead && !s.downed);
            if (others.length === 0) {
              return { ok: false, reason: 'useCharacterAbility: no other players' };
            }
          }
          if (ability.kind === 'chosenWeaponTypeAmmoDiscount') {
            const hasTypedWeapon = [...player.hand, ...player.playArea].some(id => {
              const d = cardDef(state, id);
              return d?.type === 'weapon' && !!d.weaponType;
            });
            if (!hasTypedWeapon) {
              return { ok: false, reason: 'useCharacterAbility: no weapon type available' };
            }
          }
          if (ability.kind === 'discardCardForHealAndDamage') {
            if (!player.hand.some(id => cardDef(state, id)?.id === ability.cardId)) {
              return { ok: false, reason: 'useCharacterAbility: the required card is not in hand' };
            }
          }
          if (ability.kind === 'gainAmmoX10ForGold') {
            const available = Object.values(state.marketPiles).some(pile => {
              const top = pile.cards[0];
              return top !== undefined && cardDef(state, top)?.id === 'am-001';
            });
            if (!available) {
              return { ok: false, reason: 'useCharacterAbility: no Ammo x10 in the market' };
            }
          }
          if (ability.kind === 'discardToHandIfTenPlus' && player.discard.length < ability.threshold) {
            return { ok: false, reason: 'useCharacterAbility: not enough cards in discard' };
          }
          // ch-006e Excella L1: needs an Ammunition in hand to trash.
          if (ability.kind === 'trashAmmoForAmmoUpTo30More'
              && !player.hand.some(id => cardDef(state, id)?.type === 'ammunition')) {
            return { ok: false, reason: 'useCharacterAbility: no Ammunition in hand' };
          }
          // ch-006e Excella L2: needs the named card in hand.
          if (ability.kind === 'discardCardForPeekMansionTopAndDamage'
              && !player.hand.some(id => cardDef(state, id)?.id === ability.cardId)) {
            return { ok: false, reason: 'useCharacterAbility: the required card is not in hand' };
          }
          // ch-006a / ch-006b Aya L2: needs at least one other character on the
          // table. Once the grant is armed the borrowed activation is admitted by
          // the `borrowedAbilityFrom` check below.
          if (ability.kind === 'useAnotherCharactersAbility') {
            const myDefId = state.cardDefs[state.cards[player.characterInstanceId]?.cardId ?? '']?.id;
            const others = state.seats.filter(s => s.seat !== action.seat && !s.dead && !s.downed)
              .map(s => state.cardDefs[state.cards[s.characterInstanceId]?.cardId ?? '']?.id)
              .some(id => id !== undefined && id !== myDefId);
            if (!others) {
              return { ok: false, reason: 'useCharacterAbility: no other character on the table' };
            }
            if (!useAnotherCharacterAvailable(state, action.seat)) {
              return { ok: false, reason: 'useCharacterAbility: already used another character\'s ability this turn' };
            }
          }
          if (ability.kind === 'discardCardToInventoryBottom' && player.discard.length === 0) {
            return { ok: false, reason: 'useCharacterAbility: discard is empty' };
          }
          if (ability.kind === 'inventoryBottomToTop' && player.inventory.length === 0) {
            return { ok: false, reason: 'useCharacterAbility: inventory is empty' };
          }
          if (ability.kind === 'choosePlayerToDiscardOneCardDuringTurn') {
            // Nightmare Wesker L2: needs EXACTLY one other living player at
            // 30 or less HP (the L1 condition), and that player must have a
            // card to discard.
            const lowHpOthers = state.seats.filter(s => s.seat !== action.seat && !s.dead && !s.downed && (s.hp ?? 0) <= 30);
            const target = lowHpOthers.length === 1 ? lowHpOthers[0] : undefined;
            if (target === undefined || target.hand.length === 0) {
              return { ok: false, reason: 'useCharacterAbility: needs exactly one other player with 30 or less HP and a card in hand' };
            }
          }
          if (ability.kind === 'gainMarketWeaponWithTagDuringTurn') {
            // CU-003 Quint L1: like Billy's Ammo x10 gain, the market must
            // actually hold the card — a pile TOP carrying the tag.
            const available = Object.values(state.marketPiles).some(pile => {
              const top = pile.cards[0];
              if (top === undefined) return false;
              const d = cardDef(state, top);
              return d?.type === 'weapon' && (d.weaponTags?.includes(ability.tag) ?? false);
            });
            if (!available) {
              return { ok: false, reason: 'useCharacterAbility: no weapon of that tag on top of a market pile' };
            }
          }
          if (ability.kind === 'gainAmmoOrItemFromResourceArea') {
            // CH-006D Sherry L2: needs an ammo or item card showing on top
            // of a Resource Area pile to gain.
            const available = Object.values(state.marketPiles).some(pile => {
              const top = pile.cards[0];
              if (top === undefined) return false;
              const d = cardDef(state, top);
              return d?.type === 'ammunition' || d?.type === 'item';
            });
            if (!available) {
              return { ok: false, reason: 'useCharacterAbility: no ammo or item card on top of a Resource Area pile' };
            }
          }
          if (ability.kind === 'peekHandDiscardChosenCard') {
            // CU-003 Quint L2: needs another living player WITH a card in
            // hand. sanitize() keeps hidden-hand LENGTH, so the client's
            // ActionBar and the server agree on this precondition.
            const targets = state.seats.filter(s => s.seat !== action.seat && !s.dead && !s.downed && s.hand.length > 0);
            if (targets.length === 0) {
              return { ok: false, reason: 'useCharacterAbility: no other player with cards in hand' };
            }
          }
          if (ability.kind === 'fullHpBowBuffAndMansionPeek' && player.hp < player.maxHp) {
            return { ok: false, reason: 'useCharacterAbility: not at full Health' };
          }
          if (ability.kind === 'peekAnyInventoryTopDiscard') {
            const targets = state.seats.filter(s => !s.dead && !s.downed && s.inventory.length > 0);
            if (targets.length === 0) {
              return { ok: false, reason: 'useCharacterAbility: no Inventory to peek' };
            }
          }
          if (ability.kind === 'nameTypeRevealInventoryTopBuy' && player.inventory.length === 0) {
            return { ok: false, reason: 'useCharacterAbility: Inventory is empty' };
          }
          if (ability.kind === 'choosePlayerIncreaseAmmoReqNextTurn') {
            const others = state.seats.filter(s => s.seat !== action.seat && !s.dead && !s.downed);
            if (others.length === 0) {
              return { ok: false, reason: 'useCharacterAbility: no other players' };
            }
          }
          return { ok: true };
        }
        case 'exchangeBuyForAction':
          // Ada L2: repeatable — each exchange consumes one Buy.
          if (player.buysLeft < 1) {
            return { ok: false, reason: 'useCharacterAbility: no Buy left to exchange' };
          }
          return { ok: true };
        default:
          // Passive abilities are not manually triggerable — reject so the
          // client never renders a no-op button and bots never waste a slot.
          return { ok: false, reason: 'useCharacterAbility: passive ability' };
      }

    case 'removeAttachedItem': {
      // Nightmare: MA-070 Treasure Map — remove an attached Item from the game.
      if (state.phase !== 'main') {
        return { ok: false, reason: 'removeAttachedItem: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `removeAttachedItem: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'removeAttachedItem: player is dead' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'removeAttachedItem: not your turn' };
      }
      const itemDef = cardDef(state, action.instanceId);
      if (itemDef === undefined || itemDef.type !== 'item') {
        return { ok: false, reason: 'removeAttachedItem: unknown item' };
      }
      if (!player.attached.includes(action.instanceId)) {
        return { ok: false, reason: 'removeAttachedItem: not attached to your character' };
      }
      const removable = (itemDef.itemEffects ?? []).some(e => e.kind === 'attachThenRemoveForCardsAndGold');
      if (!removable) {
        return { ok: false, reason: 'removeAttachedItem: item is not removable' };
      }
      return { ok: true };
    }
    case 'useWeaponAbility': {
      // Mercenaries: manual weapon effects (WE-043/046/049).
      if (state.phase !== 'main') {
        return { ok: false, reason: 'useWeaponAbility: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `useWeaponAbility: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'useWeaponAbility: player is dead' };
      }
      // Outbreak rulebook: Infected Characters cannot play or use Weapons.
      if (player.isInfectedCharacter === true) {
        return { ok: false, reason: 'useWeaponAbility: infected characters cannot use weapons' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'useWeaponAbility: not your turn' };
      }
      const weaponDef = cardDef(state, action.instanceId);
      if (weaponDef === undefined || weaponDef.type !== 'weapon') {
        return { ok: false, reason: 'useWeaponAbility: unknown weapon' };
      }
      if (!player.hand.includes(action.instanceId) && !player.playArea.includes(action.instanceId)) {
        return { ok: false, reason: 'useWeaponAbility: weapon not in hand or play area' };
      }
      const manual = (weaponDef.weaponEffects ?? []).filter(e =>
        e.kind === 'payAmmoForDamage' || e.kind === 'removeXpForDamage' || e.kind === 'selfPlusDamageTrashAtTurnEnd'
        || e.kind === 'armLauncherForAllRevealed' || e.kind === 'trashAmmoFromPlayForDamage');
      if (manual.length === 0) {
        return { ok: false, reason: 'useWeaponAbility: no manual effect' };
      }
      if ((player.usedWeaponEffectsThisTurn ?? []).includes(action.instanceId)) {
        return { ok: false, reason: 'useWeaponAbility: already used this turn' };
      }
      for (const e of manual) {
        if (e.kind === 'payAmmoForDamage' && player.turnAmmo < e.ammoCost) {
          return { ok: false, reason: 'useWeaponAbility: not enough ammo' };
        }
        if (e.kind === 'removeXpForDamage' && (player.xp ?? 0) < 1) {
          return { ok: false, reason: 'useWeaponAbility: no XP on the Character' };
        }
        if (e.kind === 'trashAmmoFromPlayForDamage'
            && !player.playArea.some(id => cardDef(state, id)?.type === 'ammunition')) {
          return { ok: false, reason: 'useWeaponAbility: no Ammunition in play' };
        }
      }
      return { ok: true };
    }

    case 'useActionAbility': {
      // CAC-016 Take Them Down!: manual action-card ability.
      if (state.phase !== 'main') {
        return { ok: false, reason: 'useActionAbility: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `useActionAbility: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'useActionAbility: player is dead' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'useActionAbility: not your turn' };
      }
      const def = cardDef(state, action.instanceId);
      if (def === undefined || def.type !== 'action') {
        return { ok: false, reason: 'useActionAbility: unknown action card' };
      }
      const manual = (def.actionEffects ?? []).some(e => e.kind === 'discardSelfFromPlayForWeaponFromDiscard');
      if (!manual) {
        return { ok: false, reason: 'useActionAbility: no manual effect' };
      }
      if (!player.playArea.includes(action.instanceId)) {
        return { ok: false, reason: 'useActionAbility: card not in the Play Area' };
      }
      if (!player.discard.some(id => cardDef(state, id)?.type === 'weapon')) {
        return { ok: false, reason: 'useActionAbility: no Weapon in the Discard Pile' };
      }
      // Once per turn — the log scan resets at the seat's own endTurn.
      for (let i = state.log.length - 1; i >= 0; i--) {
        const logged = state.log[i]?.action;
        if (logged === undefined) continue;
        if (logged.type === 'endTurn' && logged.seat === action.seat) break;
        if (logged.type === 'useActionAbility' && logged.seat === action.seat && logged.instanceId === action.instanceId) {
          return { ok: false, reason: 'useActionAbility: already used this turn' };
        }
      }
      return { ok: true };
    }

    case 'usePreExploreXpAbility': {
      // CW-035 Scoped Colt Anaconda: pay XP before Exploring.
      if (state.phase !== 'main') {
        return { ok: false, reason: 'usePreExploreXpAbility: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `usePreExploreXpAbility: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'usePreExploreXpAbility: player is dead' };
      }
      // Outbreak rulebook: Infected Characters cannot use Weapons.
      if (player.isInfectedCharacter === true) {
        return { ok: false, reason: 'usePreExploreXpAbility: infected characters cannot use weapons' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'usePreExploreXpAbility: not your turn' };
      }
      const def = cardDef(state, action.instanceId);
      if (def === undefined || def.type !== 'weapon') {
        return { ok: false, reason: 'usePreExploreXpAbility: unknown weapon' };
      }
      const manual = (def.weaponEffects ?? []).some(e => e.kind === 'payXpForFirstRevealedBuff');
      if (!manual) {
        return { ok: false, reason: 'usePreExploreXpAbility: no manual effect' };
      }
      if (!player.hand.includes(action.instanceId) && !player.playArea.includes(action.instanceId)) {
        return { ok: false, reason: 'usePreExploreXpAbility: weapon not in hand or play area' };
      }
      const xp = player.xp ?? 0;
      if (action.amount < 1 || action.amount > xp) {
        return { ok: false, reason: 'usePreExploreXpAbility: not enough XP' };
      }
      // Once per turn.
      for (let i = state.log.length - 1; i >= 0; i--) {
        const logged = state.log[i]?.action;
        if (logged === undefined) continue;
        if (logged.type === 'endTurn' && logged.seat === action.seat) break;
        if (logged.type === 'usePreExploreXpAbility' && logged.seat === action.seat && logged.instanceId === action.instanceId) {
          return { ok: false, reason: 'usePreExploreXpAbility: already used this turn' };
        }
      }
      return { ok: true };
    }

    case 'elevatorDiscardStart': {
      if (state.phase !== 'main') return { ok: false, reason: 'elevatorDiscardStart: not in main phase' };
      if (player === undefined) return { ok: false, reason: `elevatorDiscardStart: unknown seat: ${action.seat}` };
      if (player.dead || player.downed) return { ok: false, reason: 'elevatorDiscardStart: player is downed' };
      if (action.seat !== state.activeSeat) return { ok: false, reason: 'elevatorDiscardStart: not your turn' };
      if (!elevatorInvested(state, action.seat)) return { ok: false, reason: 'elevatorDiscardStart: no Elevator Room investment' };
      return { ok: true };
    }
    case 'courtyardStart': {
      if (state.phase !== 'main') return { ok: false, reason: 'courtyardStart: not in main phase' };
      if (player === undefined) return { ok: false, reason: `courtyardStart: unknown seat: ${action.seat}` };
      if (player.dead || player.downed) return { ok: false, reason: 'courtyardStart: player is downed' };
      if (action.seat !== state.activeSeat) return { ok: false, reason: 'courtyardStart: not your turn' };
      if (player.buysLeft < 1) return { ok: false, reason: 'courtyardStart: no buys left' };
      return { ok: true };
    }
    case 'forfeitBuy': {
      if (state.phase !== 'main') return { ok: false, reason: 'forfeitBuy: not in main phase' };
      if (player === undefined) return { ok: false, reason: `forfeitBuy: unknown seat: ${action.seat}` };
      if (player.dead || player.downed) return { ok: false, reason: 'forfeitBuy: player is downed' };
      if (action.seat !== state.activeSeat) return { ok: false, reason: 'forfeitBuy: not your turn' };
      if (player.buysLeft < 1) return { ok: false, reason: 'forfeitBuy: no buys left' };
      return { ok: true };
    }
    case 'b4mShufflePile': {
      // LO-002 / LO-017: free action, once per Round, only while the active
      // Location allows a pile shuffle.
      if (state.phase !== 'main') return { ok: false, reason: 'b4mShufflePile: not in main phase' };
      if (player === undefined) return { ok: false, reason: `b4mShufflePile: unknown seat: ${action.seat}` };
      if (player.dead || player.downed) return { ok: false, reason: 'b4mShufflePile: player is downed' };
      if (action.seat !== state.activeSeat) return { ok: false, reason: 'b4mShufflePile: not your turn' };
      const loc = state.b4mActiveLocation?.cardId;
      if (loc !== 'b4m-lo-002') {
        return { ok: false, reason: 'b4mShufflePile: the active Location does not allow it' };
      }
      const round = state.b4mRound?.number;
      if (round !== undefined && state.b4mPileShuffledRound === round) {
        return { ok: false, reason: 'b4mShufflePile: already used this Round' };
      }
      const pile = state.marketPiles[action.pileId];
      if (pile === undefined || pile.cards.length < 2) {
        return { ok: false, reason: 'b4mShufflePile: not a shuffleable pile' };
      }
      return { ok: true };
    }
    case 'b4mQuickReload': {
      // CS-022 Quick Reload: free action on your own turn; discard any hand card
      // to take an Ammunition card from your Discard Pile.
      if (state.phase !== 'main') return { ok: false, reason: 'b4mQuickReload: not in main phase' };
      if (player === undefined) return { ok: false, reason: `b4mQuickReload: unknown seat: ${action.seat}` };
      if (player.dead || player.downed) return { ok: false, reason: 'b4mQuickReload: player is downed' };
      if (action.seat !== state.activeSeat) return { ok: false, reason: 'b4mQuickReload: not your turn' };
      if (!b4mCampaignSkillActive(state, action.seat, 'b4m-cs-022')) {
        return { ok: false, reason: 'b4mQuickReload: Quick Reload is not active' };
      }
      if (!player.hand.includes(action.instanceId)) {
        return { ok: false, reason: 'b4mQuickReload: that card is not in your Hand' };
      }
      const hasAmmoInDiscard = player.discard.some(id =>
        state.cardDefs[state.cards[id]?.cardId ?? '']?.type === 'ammunition');
      if (!hasAmmoInDiscard) {
        return { ok: false, reason: 'b4mQuickReload: no Ammunition card in your Discard Pile' };
      }
      return { ok: true };
    }
    case 'storeroomRearrangeStart': {
      if (state.phase !== 'main') return { ok: false, reason: 'storeroomRearrangeStart: not in main phase' };
      if (player === undefined) return { ok: false, reason: `storeroomRearrangeStart: unknown seat: ${action.seat}` };
      if (player.dead || player.downed) return { ok: false, reason: 'storeroomRearrangeStart: player is downed' };
      if (action.seat !== state.activeSeat) return { ok: false, reason: 'storeroomRearrangeStart: not your turn' };
      if (!storeroomRearrangeInvested(state, action.seat)) return { ok: false, reason: 'storeroomRearrangeStart: no Storeroom investment' };
      return { ok: true };
    }
    case 'readingRoomPeek': {
      // Reading Room (loc-027): forfeit a buy to peek at the top Mansion card.
      if (state.phase !== 'main') return { ok: false, reason: 'readingRoomPeek: not in main phase' };
      if (player === undefined) return { ok: false, reason: `readingRoomPeek: unknown seat: ${action.seat}` };
      if (player.dead || player.downed) return { ok: false, reason: 'readingRoomPeek: player is downed' };
      if (action.seat !== state.activeSeat) return { ok: false, reason: 'readingRoomPeek: not your turn' };
      if (player.buysLeft < 1) return { ok: false, reason: 'readingRoomPeek: no buys left' };
      if (!readingRoomInvested(state, action.seat)) return { ok: false, reason: 'readingRoomPeek: Reading Room not invested' };
      if (state.mansionDeck.length === 0) return { ok: false, reason: 'readingRoomPeek: Mansion deck is empty' };
      return { ok: true };
    }
    case 'investLocation': {
      // Fan Locations: invest in a revealed location (1 Buy + printed gold).
      if (state.phase !== 'main') {
        return { ok: false, reason: 'investLocation: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `investLocation: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'investLocation: player is dead' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'investLocation: not your turn' };
      }
      const loc = (state.locations ?? []).find(l => l.instanceId === action.instanceId);
      if (loc === undefined) {
        return { ok: false, reason: 'investLocation: location is not revealed' };
      }
      const def = cardDef(state, action.instanceId);
      if (def === undefined || def.locationKind !== 'invest') {
        return { ok: false, reason: 'investLocation: not an investment location' };
      }
      const cost = nextCubeCost(state, action.instanceId, action.seat);
      if (cost === undefined) {
        return { ok: false, reason: 'investLocation: no more investment slots' };
      }
      if (player.buysLeft < 1) {
        return { ok: false, reason: 'investLocation: no Buy left' };
      }
      if (player.turnGold < cost) {
        return { ok: false, reason: 'investLocation: not enough gold' };
      }
      return { ok: true };
    }

    case 'passageChooseAction': {
      if (player === undefined) return { ok: false, reason: 'passageChooseAction: no player' };
      if (state.phase !== 'main') return { ok: false, reason: 'passageChooseAction: not in main phase' };
      if (player.dead) return { ok: false, reason: 'passageChooseAction: player is dead' };
      if (action.seat !== state.activeSeat) return { ok: false, reason: 'passageChooseAction: not your turn' };
      return { ok: true };
    }

    case 'passageChooseGain': {
      if (player === undefined) return { ok: false, reason: 'passageChooseGain: no player' };
      if (state.phase !== 'main') return { ok: false, reason: 'passageChooseGain: not in main phase' };
      if (player.dead) return { ok: false, reason: 'passageChooseGain: player is dead' };
      if (action.seat !== state.activeSeat) return { ok: false, reason: 'passageChooseGain: not your turn' };
      return { ok: true };
    }

    case 'attachCardFaceDown': {
      if (state.phase !== 'main') return { ok: false, reason: 'attachCardFaceDown: not in main phase' };
      if (player === undefined) return { ok: false, reason: 'attachCardFaceDown: no player' };
      if (action.seat !== state.activeSeat) return { ok: false, reason: 'attachCardFaceDown: not your turn' };
      if (!player.hand.includes(action.instanceId)) return { ok: false, reason: 'attachCardFaceDown: card not in hand' };
      return { ok: true };
    }

    case 'helenaRevealChoice': {
      if (player === undefined) return { ok: false, reason: 'helenaRevealChoice: no player' };
      if (action.instanceId !== 'Decline' && !player.hand.includes(action.instanceId)) {
        return { ok: false, reason: 'helenaRevealChoice: card not in hand' };
      }
      return { ok: true };
    }

    case 'postTurnTrashChoose': {
      if (state.pendingEndPhaseSeat !== action.seat) {
        return { ok: false, reason: 'postTurnTrashChoose: not the end-phase seat' };
      }
      const player = state.seats[action.seat];
      if (player === undefined) return { ok: false, reason: 'postTurnTrashChoose: no player' };
      if (action.instanceId !== 'Done' && !player.hand.includes(action.instanceId)) {
        return { ok: false, reason: 'postTurnTrashChoose: card not in hand' };
      }
      return { ok: true };
    }

    case 'atticStart': {
      // Fan Location (Attic): pay the 1X gold + 1 Buy, then trash an action.
      if (state.phase !== 'main') return { ok: false, reason: 'atticStart: not in main phase' };
      if (player === undefined) return { ok: false, reason: 'atticStart: unknown seat' };
      if (player.dead) return { ok: false, reason: 'atticStart: player is dead' };
      if (action.seat !== state.activeSeat) return { ok: false, reason: 'atticStart: not your turn' };
      if (player.buysLeft < 1) return { ok: false, reason: 'atticStart: no Buy left' };
      const loc = (state.locations ?? []).find(l => (state.cardDefs[state.cards[l.instanceId]?.cardId ?? '']?.locationRevealEffects ?? []).some(e => e.kind === 'atticUpgrade'));
      if (loc === undefined) return { ok: false, reason: 'atticStart: no Attic revealed' };
      if (player.turnGold < (state.cardDefs[state.cards[loc.instanceId]?.cardId ?? '']?.locationCost ?? 0)) {
        return { ok: false, reason: 'atticStart: not enough gold' };
      }
      if (!player.hand.some(id => state.cardDefs[state.cards[id]?.cardId ?? '']?.type === 'action')) {
        return { ok: false, reason: 'atticStart: no action in hand' };
      }
      return { ok: true };
    }

    case 'atticChooseAction': {
      if (player === undefined) return { ok: false, reason: 'atticChooseAction: no player' };
      if (state.phase !== 'main') return { ok: false, reason: 'atticChooseAction: not in main phase' };
      if (player.dead) return { ok: false, reason: 'atticChooseAction: player is dead' };
      if (action.seat !== state.activeSeat) return { ok: false, reason: 'atticChooseAction: not your turn' };
      return { ok: true };
    }

    case 'atticChooseGain': {
      if (player === undefined) return { ok: false, reason: 'atticChooseGain: no player' };
      if (state.phase !== 'main') return { ok: false, reason: 'atticChooseGain: not in main phase' };
      if (player.dead) return { ok: false, reason: 'atticChooseGain: player is dead' };
      if (action.seat !== state.activeSeat) return { ok: false, reason: 'atticChooseGain: not your turn' };
      return { ok: true };
    }

    case 'passageStart': {
      // Fan Location (Underground Passage): the 1X chain start. Same cost
      // gate as useLocation, but the seat must have an action to trash.
      if (state.phase !== 'main') return { ok: false, reason: 'passageStart: not in main phase' };
      if (player === undefined) return { ok: false, reason: 'passageStart: unknown seat' };
      if (player.dead) return { ok: false, reason: 'passageStart: player is dead' };
      if (action.seat !== state.activeSeat) return { ok: false, reason: 'passageStart: not your turn' };
      if (player.buysLeft < 1) return { ok: false, reason: 'passageStart: no Buy left' };
      const passage = (state.locations ?? []).find(l => {
        const d = state.cardDefs[state.cards[l.instanceId]?.cardId ?? ''];
        return d?.locationKind === 'onex' && (d.locationRevealEffects ?? []).some(e => e.kind === 'passageUpgrade');
      });
      if (passage === undefined) return { ok: false, reason: 'passageStart: no Underground Passage revealed' };
      const passageCost = state.cardDefs[state.cards[passage.instanceId]?.cardId ?? '']?.locationCost ?? 0;
      if (player.turnGold < passageCost) return { ok: false, reason: 'passageStart: not enough gold' };
      return { ok: true };
    }

    case 'useLocation': {
      // Fan Locations (1X): pay the printed gold + 1 Buy.
      if (state.phase !== 'main') {
        return { ok: false, reason: 'useLocation: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `useLocation: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'useLocation: player is dead' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'useLocation: not your turn' };
      }
      const loc = (state.locations ?? []).find(l => l.instanceId === action.instanceId);
      if (loc === undefined) {
        return { ok: false, reason: 'useLocation: location is not revealed' };
      }
      const def = cardDef(state, action.instanceId);
      if (def === undefined || def.locationKind !== 'onex') {
        return { ok: false, reason: 'useLocation: not a 1X location' };
      }
      if (player.buysLeft < 1) {
        return { ok: false, reason: 'useLocation: no Buy left' };
      }
      if (player.turnGold < (def.locationCost ?? 0)) {
        return { ok: false, reason: 'useLocation: not enough gold' };
      }
      if (def.locationMaxPerTurn !== undefined) {
        const used = (player.locationUsesThisTurn ?? []).filter(x => x === action.instanceId).length;
        if (used >= def.locationMaxPerTurn) {
          return { ok: false, reason: 'useLocation: already used the maximum times this turn' };
        }
      }
      return { ok: true };
    }

    case 'attachToPartnerStart':
      if (state.phase !== 'main') {
        return { ok: false, reason: 'attachToPartnerStart: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `attachToPartnerStart: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'attachToPartnerStart: player is dead' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'attachToPartnerStart: not your turn' };
      }
      if (player.actionsLeft < 1) {
        return { ok: false, reason: 'attachToPartnerStart: no actions left' };
      }
      if (!player.partnerInstanceId) {
        return { ok: false, reason: 'attachToPartnerStart: no partner' };
      }
      if (characterCannotBeHealed(state, action.seat, 'partner')) {
        return { ok: false, reason: 'attachToPartnerStart: partner cannot accept attachments' };
      }
      if (attachEligibleHandCards(state, action.seat).length === 0) {
        return { ok: false, reason: 'attachToPartnerStart: no eligible card in hand' };
      }
      return { ok: true };

    case 'attachToPartner':
      if (state.phase !== 'main') {
        return { ok: false, reason: 'attachToPartner: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `attachToPartner: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'attachToPartner: player is dead' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'attachToPartner: not your turn' };
      }
      if (player.actionsLeft < 1) {
        return { ok: false, reason: 'attachToPartner: no actions left' };
      }
      if (!player.hand.includes(action.instanceId)) {
        return { ok: false, reason: `attachToPartner: card not in hand: ${action.instanceId}` };
      }
      if (!player.partnerInstanceId) {
        return { ok: false, reason: 'attachToPartner: no partner' };
      }
      const attachDef = cardDef(state, action.instanceId);
      if (attachDef === undefined || (attachDef.type !== 'weapon' && attachDef.type !== 'action')) {
        return { ok: false, reason: 'attachToPartner: not eligible card' };
      }
      // The `noHealingNoNonInfectedAttach` ability only blocks attaching to a
      // partner that HAS the restriction. When Ch-008 (Chris) is the player's
      // main character, attaching to the partner is still legal. The ability
      // is a character-level restriction, not a seat-level one: it prevents
      // *Chris himself* from receiving attachments, so a player with Chris as
      // their main character may still attach cards to their partner.
      if (characterCannotBeHealed(state, action.seat, 'partner')) {
        return { ok: false, reason: 'attachToPartner: partner cannot accept attachments' };
      }
      const attached = player.partnerAttached ?? [];
      const attachCap = partnerAttachCap(seatAbilities(state, action.seat));
      if (attached.length >= attachCap) {
        if (action.replaceIndex === undefined || action.replaceIndex < 0 || action.replaceIndex >= attachCap) {
          return { ok: false, reason: 'attachToPartner: replaceIndex required when partner full' };
        }
      } else {
        if (action.replaceIndex !== undefined) {
          return { ok: false, reason: 'attachToPartner: replaceIndex not allowed when under limit' };
        }
      }
      return { ok: true };

    case 'chooseExploreLeader':
      if (state.phase !== 'main') {
      }
      if (player === undefined) {
        return { ok: false, reason: `chooseExploreLeader: unknown seat: ${action.seat}` };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'chooseExploreLeader: not your turn' };
      }
      if (!player.partnerInstanceId) {
        return { ok: false, reason: 'chooseExploreLeader: no partner' };
      }
      if (action.leader !== 'main' && action.leader !== 'partner') {
        return { ok: false, reason: 'chooseExploreLeader: bad leader' };
      }
      return { ok: true };

    case 'endTurn':
      if (state.phase !== 'main') {
        return { ok: false, reason: 'endTurn: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `endTurn: unknown seat: ${action.seat}` };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'endTurn: not your turn' };
      }
      // B4M-WE-025 Remote Bomb held last turn must be used this turn. Only block
      // while an Explore can actually happen: a Bedroom lock, no Explores left
      // or an unusable leader lets the turn end (the Bomb is discarded then).
      if (usableDueHeldWeaponIds(state, action.seat).length > 0
        && canExploreLegally(state, action.seat)
        && state.mansionRevealBlockedSeat !== action.seat) {
        return { ok: false, reason: 'endTurn: must use the held Weapon first (Remote Bomb)' };
      }
      if (mustExploreNow(state, action.seat) && canExploreLegally(state, action.seat)) {
        const debt = player.exploresRequiredThisTurn ?? 0;
        const owed = Math.max(player.mustExplore === true ? 1 : 0, debt);
        return {
          ok: false,
          reason: player.mustExplore === true && debt === 0
            ? 'endTurn: must Explore first (Wesker ability)'
            : debt === 0
              ? 'endTurn: must Explore first (Co-Op rule)'
              : `endTurn: must Explore ${owed} more time(s) first`,
        };
      }
      return { ok: true };

    case 'moveXp': {
      if (state.phase !== 'main') {
        return { ok: false, reason: 'moveXp: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `moveXp: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'moveXp: player is dead' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'moveXp: not your turn' };
      }
      const skillInst = state.cards[action.skillInstanceId];
      if (skillInst === undefined) {
        return { ok: false, reason: 'moveXp: unknown skill' };
      }
      if (!(player.skills ?? []).includes(action.skillInstanceId)) {
        return { ok: false, reason: 'moveXp: not your skill' };
      }
      if (!Number.isInteger(action.amount) || action.amount < 1) {
        return { ok: false, reason: 'moveXp: bad amount' };
      }
      if (action.amount > (player.xp ?? 0)) {
        return { ok: false, reason: 'moveXp: not enough XP' };
      }
      return { ok: true };
    }

    case 'useSkill': {
      if (state.phase !== 'main') {
        return { ok: false, reason: 'useSkill: not in main phase' };
      }
      if (player === undefined) {
        return { ok: false, reason: `useSkill: unknown seat: ${action.seat}` };
      }
      if (player.dead) {
        return { ok: false, reason: 'useSkill: player is dead' };
      }
      if (action.seat !== state.activeSeat) {
        return { ok: false, reason: 'useSkill: not your turn' };
      }
      const skillInst = state.cards[action.skillInstanceId];
      if (skillInst === undefined) {
        return { ok: false, reason: 'useSkill: unknown skill' };
      }
      if (!(player.skills ?? []).includes(action.skillInstanceId)) {
        return { ok: false, reason: 'useSkill: not your skill' };
      }
      if (!isSkillActive(state, action.skillInstanceId)) {
        return { ok: false, reason: 'useSkill: skill not active' };
      }
      for (let i = state.log.length - 1; i >= 0; i--) {
        const logged = state.log[i]?.action;
        if (logged === undefined) continue;
        if (logged.type === 'endTurn' && logged.seat === action.seat) break;
        if (logged.type === 'useSkill' && logged.seat === action.seat && logged.skillInstanceId === action.skillInstanceId) {
          return { ok: false, reason: 'useSkill: already used this turn' };
        }
      }
      return { ok: true };
    }

    case 'chooseOption':
      const prompt = state.prompts.find(p => p.id === action.promptId);
      if (prompt === undefined) {
        return { ok: false, reason: `chooseOption: unknown prompt: ${action.promptId}` };
      }
      if (prompt.seat !== action.seat) {
        return { ok: false, reason: 'chooseOption: not your prompt' };
      }
      if (action.option < 0 || action.option >= prompt.options.length) {
        return { ok: false, reason: `chooseOption: bad option: ${action.option}` };
      }
      return { ok: true };

    default:
      return { ok: false, reason: 'unknown action type' };
  }
}
