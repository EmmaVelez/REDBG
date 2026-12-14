
import type { Action, GameState, PlayerState, CardDef, CharacterAbility } from '../types';
import { validateAction } from '../engine/validate';
import { explorableWeapons, remainingWeaponUses } from '../engine/weaponReuse';
import { characterAbilities, weaponCostCap, attachEligibleHandCards, leaderAbilities } from '../engine/abilities';

import { skillXpRequired, skillXpOn, activeSkillIds } from '../engine/skill';
import { b4mCampaignSkillActive } from '../engine/campaignSkills';
import { exploreDamage, grantedExploresFor } from '../engine/explore';
import { canInvest, readingRoomInvested, storeroomRearrangeInvested, greenhouseInvested, cardXp, elevatorInvested } from '../engine/locations';
import { exploreAmmoReq } from '../engine/ammo';
import { enumerateSpeedActions } from './speedPolicy';

/**
 * Explore-combination strategy.
 *
 * `none` is the exhaustive `2^n` subset list the UI needs (the picker validates
 * arbitrary human selections against it). `topn` enumerates every subset of the
 * N highest-damage weapons. `frontier` keeps a bounded spread of damage/cost
 * points: every single Weapon, the all-affordable line, and damage- and
 * efficiency-ordered prefixes plus special-effect pairs.
 */
export type ExplorePruning = 'none' | 'topn' | 'frontier';

export interface EnumerateOptions {
  /** Bot-only explore pruning. Defaults to `none` (keep the exhaustive list). */
  readonly explorePruning?: ExplorePruning;
  /** Max Weapons inside one pruned combo. Default 6. */
  readonly maxExploreWeapons?: number;
  /** Max distinct pruned combos kept. Default 40. */
  readonly maxExploreCombos?: number;
}

/**
 * Cheap per-Weapon inputs for the explore heuristic. Damage is the engine's own
 * single-Weapon preview (so character bonuses and Weapon effects are included);
 * ammo is what one use costs this seat.
 */
interface ExploreWeaponScore {
  readonly id: string;
  readonly damage: number;
  readonly ammo: number;
  /** Grants Explores, or gains from other Weapons / Knives / Infected count. */
  readonly special: boolean;
}

function scoreExploreWeapon(state: GameState, seat: number, id: string): ExploreWeaponScore {
  const inst = state.cards[id];
  const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
  let damage = def?.damage ?? 0;
  try {
    damage = exploreDamage(state, seat, [id]);
  } catch {
    // A partial fixture must not break enumeration; fall back to printed damage.
  }
  const ammo = def?.xAmmo === true ? 0 : exploreAmmoReq(state, seat, id, 1);
  const special = (def?.weaponEffects ?? []).some(e =>
    e.kind === 'grantExplores'
    || e.kind === 'grantExploreAndSuppressLowHpInfected'
    || e.kind === 'plusDamagePerExtraWeapon'
    || e.kind === 'plusDamagePerKnifeUsed'
    || e.kind === 'plusDamagePerOtherKnifeUsedThisTurn'
    || e.kind === 'plusDamagePerInfectedBattled'
    || e.kind === 'plusDamagePerAdditionalInfectedBattled');
  return { id, damage, ammo, special };
}

/** Stable identity for a combo (order and duplicate uses are significant). */
function comboKey(ids: readonly string[]): string {
  return [...ids].sort().join('|');
}

/**
 * The Weapon combinations to offer for an Explore.
 *
 * The exhaustive list mirrors the rules exactly and is what the client picker
 * needs. Bot builds have a single Explore candidate kind in the playout
 * shortlist, so 2^n variants buy almost nothing while costing ~quadratic
 * simulation time — the pruned lists keep the meaningful damage/cost points.
 */
function exploreCombosFor(
  state: GameState,
  seat: number,
  weapons: readonly string[],
  opts: {
    readonly pruning: ExplorePruning;
    readonly maxWeapons: number;
    readonly maxCombos: number;
    readonly singleWeaponLimiter: boolean;
    readonly turnAmmo: number;
  },
): string[][] {
  if (opts.pruning === 'none') {
    // Preserve the historical exhaustive behaviour (and its 10-Weapon cap).
    const n = Math.min(weapons.length, 10);
    const out: string[][] = [];
    for (let mask = 0; mask < (1 << n); mask++) {
      const combo: string[] = [];
      for (let bit = 0; bit < n; bit++) {
        if ((mask & (1 << bit)) !== 0) {
          const weapon = weapons[bit];
          if (weapon !== undefined) combo.push(weapon);
        }
      }
      if (opts.singleWeaponLimiter && combo.length > 1) continue;
      out.push(combo);
    }
    return out;
  }

  const scored = weapons.map(id => scoreExploreWeapon(state, seat, id));
  const efficiency = (w: ExploreWeaponScore): number =>
    w.ammo === 0 ? (w.damage > 0 ? Number.POSITIVE_INFINITY : 0) : w.damage / w.ammo;
  const byDamage = [...scored].sort((a, b) =>
    b.damage - a.damage || a.ammo - b.ammo || a.id.localeCompare(b.id));
  const byEfficiency = [...scored].sort((a, b) =>
    efficiency(b) - efficiency(a) || b.damage - a.damage || a.id.localeCompare(b.id));

  const combos: string[][] = [];
  // Mask 0: the unarmed Explore (forced-Explore obligation / dead end).
  combos.push([]);
  // Every single Weapon, including any beyond the maxWeapons prefix.
  for (const w of scored) combos.push([w.id]);
  // The whole affordable line, in damage order.
  const affordable: string[] = [];
  let cost = 0;
  for (const w of byDamage) {
    if (cost + w.ammo <= opts.turnAmmo) {
      affordable.push(w.id);
      cost += w.ammo;
    }
  }
  if (affordable.length > 1) combos.push(affordable);

  if (opts.pruning === 'topn') {
    const top = byDamage.slice(0, Math.max(1, opts.maxWeapons)).map(w => w.id);
    for (let mask = 1; mask < (1 << top.length); mask++) {
      const combo: string[] = [];
      for (let bit = 0; bit < top.length; bit++) {
        if ((mask & (1 << bit)) !== 0) {
          const weapon = top[bit];
          if (weapon !== undefined) combo.push(weapon);
        }
      }
      combos.push(combo);
    }
  } else {
    // Prefixes along both orderings: a spread of damage levels, and the
    // cheap-to-expensive efficient line.
    for (const order of [byDamage, byEfficiency]) {
      const limit = Math.min(order.length, Math.max(1, opts.maxWeapons));
      for (let k = 2; k <= limit; k++) combos.push(order.slice(0, k).map(w => w.id));
    }
    // Special-effect Weapons (extra Explores, multi-Weapon/Knife bonuses) paired
    // with the hardest hitter, so their synergy is reachable.
    const bestDamage = byDamage[0]?.id;
    if (bestDamage !== undefined) {
      for (const w of scored) {
        if (w.special && w.id !== bestDamage) combos.push([w.id, bestDamage]);
      }
    }
  }

  const seen = new Set<string>();
  const out: string[][] = [];
  const cap = Math.max(1, opts.maxCombos);
  for (const combo of combos) {
    if (opts.singleWeaponLimiter && combo.length > 1) continue;
    const key = comboKey(combo);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(combo);
    if (out.length >= cap) break;
  }
  return out;
}

export function enumerateLegalActions(state: GameState, seat: number, options?: EnumerateOptions): readonly Action[] {
  // Speed Mini-Game: its own legal-action set (attacks/reload/mulligan).
  if (state.speedMini !== undefined) return enumerateSpeedActions(state.speedMini, seat);
  // 0. Guard
  const player = state.seats[seat];
  if (!player) {
    return [];
  }

  const generatedActions: Action[] = [];

  // --- 1. playActionCard ---
  for (const instanceId of player.hand) {
    const cardData = state.cards[instanceId];
    if (cardData) {
      const cardDef = state.cardDefs[cardData.cardId];
      if (cardDef?.type === 'action') {
        generatedActions.push({ type: 'playActionCard', seat, instanceId });
      }
    }
  }

  // --- 2. playItem ---
  for (const instanceId of player.hand) {
    const cardData = state.cards[instanceId];
    if (cardData) {
      const cardDef = state.cardDefs[cardData.cardId];
      if (cardDef?.type === 'item') {
        // Temporary diagnostic: track CIT-001 usage by bots
        const isStorageBox = cardData.cardId === 'CIT-001';
        if (isStorageBox) {
          // eslint-disable-next-line no-console
          console.log(`[CIT-001-ENUM] Bot seat ${seat} considering playing Storage Box (instance ${instanceId}) from hand of length ${player.hand.length}`);
        }
        // Alliance Partner Modification: a healing item (other than the Red
        // Herb) heals exactly ONE character. The bot considers both targets
        // so it can look after a hurt Partner; naming the target also applies
        // the heal immediately rather than waiting on a target prompt.
        const targetedHeal = (cardDef.itemEffects ?? []).some(
          e => e.kind === 'healToFull' || e.kind === 'healFixed20OrTrashWithSecondFor60',
        );
        if (targetedHeal && player.partnerInstanceId !== undefined) {
          generatedActions.push({ type: 'playItem', seat, instanceId, healTarget: 'main' });
          generatedActions.push({ type: 'playItem', seat, instanceId, healTarget: 'partner' });
        } else {
          generatedActions.push({ type: 'playItem', seat, instanceId });
        }
        if (isStorageBox) {
          // eslint-disable-next-line no-console
          console.log(`[CIT-001-ENUM] Bot seat ${seat} generated playItem action for Storage Box`);
        }
      }
    }
  }

  // --- 3. playAmmo ---
  for (const instanceId of player.hand) {
    const cardData = state.cards[instanceId];
    if (cardData) {
      const cardDef = state.cardDefs[cardData.cardId];
      if (cardDef?.type === 'ammunition') {
        generatedActions.push({ type: 'playAmmo', seat, instanceId });
      }
    }
  }

  // --- 3b. playWeapon (B4M-WE-025 Remote Bomb / CW-037 Proximity Bomb) ---
  // Putting the Weapon into the Play Area unused is a free placement, not an
  // Explore. It is offered only for cards printed with the hold or trap
  // effect (the server rejects every other weapon).
  for (const instanceId of player.hand) {
    const cardData = state.cards[instanceId];
    if (cardData === undefined) continue;
    const cardDef = state.cardDefs[cardData.cardId];
    if (cardDef?.type === 'weapon'
      && (cardDef.weaponEffects ?? []).some(e => e.kind === 'holdInsteadOfUseThisTurn' || e.kind === 'proximityBombTrap')) {
      generatedActions.push({ type: 'playWeapon', seat, instanceId });
    }
  }

  // --- 4. explore ---
    // 4a. Build the usable weapon pool: hand weapons PLUS any play-area weapon
    // an ability lets this seat use again (Leon L2 pistolsTwicePerTurn). The
    // pool must match explore validation exactly, or legal explores go missing.
    // weaponCostCap (Josh L1): restricted weapons never enter the pool, so the
    // UI and the bots cannot offer an explore validate would reject. Partner
    // Modification means the pool must consider BOTH possible leaders: cu-006
    // Ashley's Main can never use Weapons but her Partner Leon can, so gating
    // the pool on the Main alone would wrongly leave her no Weapons at all.
    const exploreLeaders: readonly ('main' | 'partner')[] =
      player.partnerInstanceId !== undefined ? ['main', 'partner'] : ['main'];
    const leaderAbilitySets = exploreLeaders.map(l => leaderAbilities(state, seat, l));
    const cannotUseWeapons = leaderAbilitySets.every(abils => abils.some(a => a.kind === 'cannotUseWeapons'));
    const leaderCaps = leaderAbilitySets.map(abils => weaponCostCap(abils));
    const costCap = leaderCaps.some(cap => cap === undefined)
      ? undefined
      : Math.max(...leaderCaps as readonly number[]);
    const weaponsAvailable = explorableWeapons(state, seat).filter(id => {
      if (cannotUseWeapons) return false;
      if (costCap === undefined) return true;
      const cd = state.cardDefs[state.cards[id]?.cardId ?? ''];
      return (cd?.cost ?? 0) < costCap;
    });
    // Only limit to one weapon when EVERY possible leader is limited; validate
    // still rejects the restricted leader's multi-weapon combos.
    const singleWeaponLimiter = leaderAbilitySets.every(abils =>
      abils.some(a => a.kind === 'singleWeaponLimiter'));

    // 4b. Generate candidates. The exhaustive list is every subset of the pool
    // (the human picker needs it); bot builds receive a bounded damage/cost
    // frontier instead — see exploreCombosFor. Mask 0 is the unarmed explore
    // (zero Weapons) — always legal, and the only way a weaponless player can
    // meet a forced-Explore obligation.
    const combosForExplore = exploreCombosFor(state, seat, weaponsAvailable, {
      pruning: options?.explorePruning ?? 'none',
      maxWeapons: options?.maxExploreWeapons ?? 6,
      maxCombos: options?.maxExploreCombos ?? 40,
      singleWeaponLimiter,
      turnAmmo: player.turnAmmo,
    });
    for (const combo of combosForExplore) {
      // Leon L2 double use (official FAQ): a weapon with uses left may be
      // declared TWICE in one explore — pay its ammo requirement twice and its
      // effect and damage apply twice. Offer one doubled variant per combo so
      // the bot (and the client's legality check) can reach it.
      const combos: string[][] = [combo];
      const firstReusable = combo.find(id => remainingWeaponUses(state, seat, id) >= 2);
      if (firstReusable !== undefined) combos.push([...combo, firstReusable]);
      for (const comboOf of combos) {
        // Multi-explore (rulebook "Extra Explore"): the bot considers spending
        // 1 Explore and spending its whole pool (all-in). Intermediate counts are
        // legal for humans via the picker; the bot's 1-ply evaluation only needs
        // the two extremes to weigh single vs combined battles. The pool
        // includes the Explores the combo itself grants (a Pump-Action Shotgun's
        // "+1 Explore" can be spent in the same action).
        const granted = grantedExploresFor(
          comboOf.map(id => {
            const ci = state.cards[id];
            return ci === undefined ? undefined : state.cardDefs[ci.cardId];
          }),
        );
        const exploreCounts: readonly number[] = player.exploresLeft + granted > 1
          ? [1, player.exploresLeft + granted]
          : [1];
        // Alliance Partner Modification: the player chooses who leads before the
        // reveal ("your Leading Character takes the full Damage ... After your
        // Leading Character has taken Damage, the Infected is passed to your
        // Partner"). Both leaders are legal, so the bot must be able to consider
        // each — leading with a high-Health Partner to protect a low-Health Main
        // is often the better play, and the leader's own abilities apply.
        const leaders: readonly ('main' | 'partner')[] =
          player.partnerInstanceId !== undefined ? ['main', 'partner'] : ['main'];
        // X-ammo weapons (Gatling Gun, Russian Assault Rifle, Signature
        // Special): the player allocates how much Ammo to spend and that amount
        // IS the damage. Offer a bounded set of allocations — none at all, plus
        // "as much as affordable" for each X weapon in turn — so the bot can
        // weigh them without an allocation-count explosion.
        const xIds = [...new Set(comboOf)].filter(id => {
          const ci = state.cards[id];
          return ci !== undefined && state.cardDefs[ci.cardId]?.xAmmo === true;
        });
        const fixedCost = comboOf.reduce((sum, id) => {
          const ci = state.cards[id];
          const def = ci === undefined ? undefined : state.cardDefs[ci.cardId];
          if (def?.xAmmo === true) return sum;
          return sum + exploreAmmoReq(state, seat, id, comboOf.length);
        }, 0);
        const allocations: Record<string, number>[] = [{}];
        for (const xid of xIds) {
          const ci = state.cards[xid];
          const cap = (ci === undefined ? undefined : state.cardDefs[ci.cardId]?.ammoCap) ?? Infinity;
          const amount = Math.max(0, Math.min(player.turnAmmo - fixedCost, cap));
          if (amount > 0) allocations.push({ [xid]: amount });
        }
        for (const leader of leaders) {
          for (const exploreCount of exploreCounts) {
            for (const allocation of allocations) {
              // Versus Mode has no Mansion; Explore is replaced by Attack.
              if (state.versusMode === true) continue;
              generatedActions.push({
                type: 'explore',
                seat,
                weapons: comboOf,
                exploreCount,
                ...(leader === 'partner' ? { leader: 'partner' as const } : {}),
                ...(Object.keys(allocation).length > 0 ? { ammoByWeapon: allocation } : {}),
              });
            }
          }
        }
      }
    }

  // --- 4c. attack (Outbreak) ---
  // Attacking spends 1 Explore and resolves EXACTLY like an explore (same
  // weapon pool, same ability-aware Ammo Requirement, same damage), with the
  // chosen Character in place of a revealed Mansion card. Infected attackers
  // treat their Infection cards as Weapons and play them ALL at once.
  if ((state.infectionDeck !== undefined || state.versusMode === true) && player.exploresLeft >= 1) {
    const infectedAttacker = player.isInfectedCharacter === true;
    for (let t = 0; t < state.seats.length; t++) {
      const target = state.seats[t];
      if (target === undefined || t === seat || target.dead || target.downed) continue;
      // Outbreak PvP is strictly cross-type: Infected only attack
      // non-Infected, non-Infected only attack Infected. A pair of humans
      // (or a pair of zombies) cannot fight each other. Versus is free-for-all.
      const targetIsInfected = target.isInfectedCharacter === true;
      if (state.versusMode !== true && infectedAttacker === targetIsInfected) continue;
      if (infectedAttacker) {
        // Infection cards are the Infected Character's Weapon cards: one
        // attack plays every eligible Infection card in hand together.
        const handInfections = player.hand.filter(id => state.cards[id]?.cardId.startsWith('in-'));
        generatedActions.push({
          type: 'attack',
          seat,
          targetSeat: t,
          ...(handInfections.length > 0 ? { infectionCardIds: handInfections } : {}),
        });
        continue;
      }
      const leaders: readonly ('main' | 'partner')[] =
        player.partnerInstanceId !== undefined ? ['main', 'partner'] : ['main'];
      for (const combo of combosForExplore) {
        const combos: string[][] = [combo];
        const firstReusable = combo.find(id => remainingWeaponUses(state, seat, id) >= 2);
        if (firstReusable !== undefined) combos.push([...combo, firstReusable]);
        for (const comboOf of combos) {
          const xIds = [...new Set(comboOf)].filter(id => {
            const ci = state.cards[id];
            return ci !== undefined && state.cardDefs[ci.cardId]?.xAmmo === true;
          });
          const fixedCost = comboOf.reduce((sum, id) => {
            const ci = state.cards[id];
            const def = ci === undefined ? undefined : state.cardDefs[ci.cardId];
            if (def?.xAmmo === true) return sum;
            return sum + exploreAmmoReq(state, seat, id, comboOf.length);
          }, 0);
          const allocations: Record<string, number>[] = [{}];
          for (const xid of xIds) {
            const ci = state.cards[xid];
            const cap = (ci === undefined ? undefined : state.cardDefs[ci.cardId]?.ammoCap) ?? Infinity;
            const amount = Math.max(0, Math.min(player.turnAmmo - fixedCost, cap));
            if (amount > 0) allocations.push({ [xid]: amount });
          }
          for (const leader of leaders) {
            for (const allocation of allocations) {
              generatedActions.push({
                type: 'attack',
                seat,
                targetSeat: t,
                weapons: comboOf,
                ...(leader === 'partner' ? { leader: 'partner' as const } : {}),
                ...(Object.keys(allocation).length > 0 ? { ammoByWeapon: allocation } : {}),
              });
            }
          }
        }
      }
    }
  }

  // --- 5. buy ---
  // Object.keys preserves insertion order in modern JS environments
  const pileIds = Object.keys(state.marketPiles);
  for (const pileId of pileIds) {
    generatedActions.push({ type: 'buy', seat, pileId });
  }

  // --- 6. useCharacterAbility ---
  // Both characters' abilities are the player's: the Main's always, and the
  // Partner's too (Alliance Partner Modification). `character` names which
  // character's list `abilityIndex` indexes into.
  const abilityTargets: ReadonlyArray<readonly ['main' | 'partner', CardDef | undefined]> = [
    ['main', (() => {
      const d = state.cards[player.characterInstanceId];
      return d === undefined ? undefined : state.cardDefs[d.cardId];
    })()],
    ['partner', (() => {
      const d = player.partnerInstanceId !== undefined ? state.cards[player.partnerInstanceId] : undefined;
      return d === undefined ? undefined : state.cardDefs[d.cardId];
    })()],
  ];
  // Aya Brea L2 grant: the seat may ALSO activate one manual ability of a
  // character named in `borrowedAbilityFrom`. The borrowed list is offered with
  // `character: 'main'` and an explicit borrowed flag, so validate's grant check
  // can tell it apart from that character's own button.
  const borrowedDefs: readonly CardDef[] = (player.borrowedAbilityFrom ?? [])
    .map(id => state.cardDefs[id])
    .filter((d): d is CardDef => d !== undefined);
  for (const [character, charDef] of abilityTargets) {
    if (!charDef?.abilities) continue;
    for (let i = 0; i < charDef.abilities.length; i++) {
      const ability = charDef.abilities[i];
      // PR-002 Jill's skip-turn ability is turn-start only (prompt); no manual button.
      if (ability?.kind === 'skipTurnForSuperNextTurn') continue;
      if (ability?.kind === 'gainKnifeAtTurnStart') continue;
      generatedActions.push({
        type: 'useCharacterAbility',
        seat,
        abilityIndex: i,
        ...(character === 'partner' ? { character: 'partner' as const } : {}),
      });
    }
  }
  for (const def of borrowedDefs) {
    for (let i = 0; i < (def.abilities?.length ?? 0); i++) {
      const ability = def.abilities?.[i];
      if (ability === undefined) continue;
      if (ability.kind === 'skipTurnForSuperNextTurn') continue;
      if (ability.kind === 'gainKnifeAtTurnStart') continue;
      generatedActions.push({
        type: 'useCharacterAbility',
        seat,
        abilityIndex: i,
        character: 'main',
        borrowedFrom: def.id,
      });
    }
  }

  // --- attachToPartner ---
  // Humans get ONE guided action (`attachToPartnerStart`) that raises a card
  // prompt, then a slot prompt when the Partner is full. Bots keep the direct
  // per-card actions so the greedy policy never has to resolve a prompt chain.
  if (player.partnerInstanceId && attachEligibleHandCards(state, seat).length > 0) {
    if (player.controller === 'human') {
      generatedActions.push({ type: 'attachToPartnerStart', seat });
    } else {
      for (const instanceId of player.hand) {
        const cardData = state.cards[instanceId];
        if (cardData) {
          const cd = state.cardDefs[cardData.cardId];
          if (cd?.type === 'weapon' || cd?.type === 'action') {
            const attached = player.partnerAttached ?? [];
            if (attached.length < 2) {
              generatedActions.push({ type: 'attachToPartner', seat, instanceId });
            } else {
              generatedActions.push({ type: 'attachToPartner', seat, instanceId, replaceIndex: 0 });
              generatedActions.push({ type: 'attachToPartner', seat, instanceId, replaceIndex: 1 });
            }
          }
        }
      }
    }
  // partner mode leader selection: bots do not call chooseExploreLeader; they
  // express the choice on the explore action itself (leader: 'partner', see the
  // explore enumeration above). chooseExploreLeader stays a human-only action.

  }

  // --- 6a. useWeaponAbility (Mercenaries manual weapon effects) ---
  for (const instanceId of [...player.hand, ...player.playArea]) {
    const cardData = state.cards[instanceId];
    if (!cardData) continue;
    const def = state.cardDefs[cardData.cardId];
    const hasManual = (def?.weaponEffects ?? []).some(e =>
      e.kind === 'payAmmoForDamage' || e.kind === 'removeXpForDamage' || e.kind === 'selfPlusDamageTrashAtTurnEnd'
      || e.kind === 'armLauncherForAllRevealed' || e.kind === 'trashAmmoFromPlayForDamage');
    if (hasManual) {
      generatedActions.push({ type: 'useWeaponAbility', seat, instanceId });
    }
  }

  // --- 6a-i. useActionAbility (CAC-016 Take Them Down!) ---
  for (const instanceId of player.playArea) {
    const cardData = state.cards[instanceId];
    if (!cardData) continue;
    const def = state.cardDefs[cardData.cardId];
    if (def?.type !== 'action') continue;
    if (!(def.actionEffects ?? []).some(e => e.kind === 'discardSelfFromPlayForWeaponFromDiscard')) continue;
    if (!player.discard.some(id => state.cardDefs[state.cards[id]?.cardId ?? '']?.type === 'weapon')) continue;
    generatedActions.push({ type: 'useActionAbility', seat, instanceId });
  }

  // --- 6a-ii. usePreExploreXpAbility (CW-035 Scoped Colt Anaconda) ---
  for (const instanceId of [...player.hand, ...player.playArea]) {
    const cardData = state.cards[instanceId];
    if (!cardData) continue;
    const def = state.cardDefs[cardData.cardId];
    if (def?.type !== 'weapon') continue;
    if (!(def.weaponEffects ?? []).some(e => e.kind === 'payXpForFirstRevealedBuff')) continue;
    const xp = player.xp ?? 0;
    for (let amount = 1; amount <= xp; amount++) {
      generatedActions.push({ type: 'usePreExploreXpAbility', seat, instanceId, amount });
    }
  }

  // --- 6a-iii. Locations: invest / 1X use ---
  for (const loc of state.locations ?? []) {
    const def = state.cardDefs[state.cards[loc.instanceId]?.cardId ?? ''];
    if (def === undefined) continue;
    if (def.locationKind === 'invest' && canInvest(state, loc.instanceId, seat)) {
      generatedActions.push({ type: 'investLocation', seat, instanceId: loc.instanceId });
    }
    if (def.id === 'loc-027' && readingRoomInvested(state, seat) && player.buysLeft >= 1 && state.mansionDeck.length > 0) {
      generatedActions.push({ type: 'readingRoomPeek', seat });
    }
    if (def.id === 'loc-030' && storeroomRearrangeInvested(state, seat)) {
      generatedActions.push({ type: 'storeroomRearrangeStart', seat });
    }
    if (def.id === 'loc-042' && greenhouseInvested(state, seat) && player.buysLeft >= 1 && cardXp(state, loc.instanceId) >= 1) {
      generatedActions.push({ type: 'forfeitBuy', seat });
    }
    if (def.id === 'loc-050' && elevatorInvested(state, seat) && cardXp(state, loc.instanceId) >= 1 && !(player.locationUsesThisTurn ?? []).includes(loc.instanceId) && player.hand.some(id => state.cardDefs[state.cards[id]?.cardId ?? '']?.type === 'action')) {
      generatedActions.push({ type: 'elevatorDiscardStart', seat });
    }
    if (def.id === 'loc-048' && player.buysLeft >= 1 && player.turnGold >= (def.locationCost ?? 0)) {
      generatedActions.push({ type: 'courtyardStart', seat });
    }
    if (def.locationKind === 'onex' && (player.turnGold >= (def.locationCost ?? 0)) && player.buysLeft >= 1) {
      const used = (player.locationUsesThisTurn ?? []).filter(x => x === loc.instanceId).length;
      if (def.locationMaxPerTurn === undefined || used < def.locationMaxPerTurn) {
        generatedActions.push({ type: 'useLocation', seat, instanceId: loc.instanceId });
      }
    }
    if (def.locationKind === 'onex' && (player.turnGold >= (def.locationCost ?? 0)) && player.buysLeft >= 1
      && (def.locationRevealEffects ?? []).some(e => e.kind === 'passageUpgrade')) {
      const hasAction = [...player.hand, ...player.discard].some(id => state.cardDefs[state.cards[id]?.cardId ?? '']?.type === 'action');
      if (hasAction) generatedActions.push({ type: 'passageStart', seat });
    }
    if (def.locationKind === 'onex' && (player.turnGold >= (def.locationCost ?? 0)) && player.buysLeft >= 1
      && (def.locationRevealEffects ?? []).some(e => e.kind === 'atticUpgrade')) {
      const hasAction = player.hand.some(id => state.cardDefs[state.cards[id]?.cardId ?? '']?.type === 'action');
      if (hasAction) generatedActions.push({ type: 'atticStart', seat });
    }
  }

  // --- 6b. moveXp (Mercenaries Skill System) ---
  // Moving XP is a free action; offer the amount that fills each Skill to its
  // requirement, plus dumping the whole pool onto it.
  if (state.skillSystem === true && (player.xp ?? 0) > 0) {
    for (const skillId of player.skills ?? []) {
      const need = Math.max(skillXpRequired(state, skillId) - skillXpOn(state, skillId), 0);
      if (need > 0 && need <= (player.xp ?? 0)) {
        generatedActions.push({ type: 'moveXp', seat, skillInstanceId: skillId, amount: need });
      }
      if ((player.xp ?? 0) > need) {
        generatedActions.push({ type: 'moveXp', seat, skillInstanceId: skillId, amount: player.xp ?? 0 });
      }
    }
  }

  // --- 6c. useSkill (Mercenaries manual "can" Skills) ---
  if (state.skillSystem === true) {
    const manualKinds = new Set([
      'selfDamageForCardsAndAction', 'selfDamageForTrashDiscard', 'trashAmmoForAmmo',
      'movePlayAreaWeaponToInventoryTop', 'nameWeaponTypeAmmoDiscount', 'removeXpForTrashHand',
      'exploreBonusDamagePerCharacterDamage', 'giantKillingPlusDamage',
      'giantKillingAllWeaponsPlusDamage', 'exploreDuplicateWeaponEffect', 'removeXpForWeaponDamage',
    ]);
    for (const skillId of activeSkillIds(state, seat)) {
      const def = state.cardDefs[state.cards[skillId]?.cardId ?? ''];
      if ((def?.skillEffects ?? []).some(e => manualKinds.has(e.kind))) {
        generatedActions.push({ type: 'useSkill', seat, skillInstanceId: skillId });
      }
    }
  }

  // --- 6d. removeAttachedItem (Nightmare MA-070 Treasure Map) ---
  for (const instanceId of player.attached) {
    const cardData = state.cards[instanceId];
    if (!cardData) continue;
    const def = state.cardDefs[cardData.cardId];
    if ((def?.itemEffects ?? []).some(e => e.kind === 'attachThenRemoveForCardsAndGold')) {
      generatedActions.push({ type: 'removeAttachedItem', seat, instanceId });
    }
  }

  // --- 6e. b4mQuickReload (CS-022, human-only free action) ---
  // Bots do not use this optional free action; humans get one guided button per
  // hand card, then a prompt picks the Ammunition card.
  if (player.controller === 'human' && b4mCampaignSkillActive(state, seat, 'b4m-cs-022')) {
    const hasAmmoInDiscard = player.discard.some(id =>
      state.cardDefs[state.cards[id]?.cardId ?? '']?.type === 'ammunition');
    if (hasAmmoInDiscard) {
      for (const instanceId of player.hand) {
        generatedActions.push({ type: 'b4mQuickReload', seat, instanceId });
      }
    }
  }

  // --- 7. endTurn ---
  generatedActions.push({ type: 'endTurn', seat });

  // --- 8. chooseOption ---
  const prompts = state.prompts.filter(prompt => prompt.seat === seat);
  for (const prompt of prompts) {
    for (let oi = 0; oi < prompt.options.length; oi++) {
      generatedActions.push({
        type: 'chooseOption',
        seat,
        promptId: prompt.id,
        option: oi,
      });
    }
  }

  // --- 9. Filter ---
  const results: Action[] = [];
  for (const action of generatedActions) {
    // validateAction returns { ok: boolean, reason: string }
    const validationResult = validateAction(state, action);
    if (validationResult.ok) {
      results.push(action);
    }
  }

  return results;
}
