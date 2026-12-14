import type { Action } from '../types';
import { canAttack, canMulligan, canReload, type SpeedGameState } from '../engine/speedMiniGame';

/**
 * Speed Mini-Game bot policy + legal-action enumeration.
 *
 * The mini-game has no turn structure, so the generic greedy/playout policies
 * (which simulate whole main-engine turns) do not apply. The bot instead plays
 * a simple, terminating greedy line:
 *   1. Defeat the most valuable revealed Infected it can, wasting the least Ammo
 *      (prefer a single Weapon; a 2nd only when required — R3).
 *   2. Otherwise take a Reload Counter if a Weapon exists but none is affordable (R7).
 *   3. Otherwise Mulligan (R6) — always available when no defeating attack exists,
 *      which guarantees progress and termination (R8/R9).
 */

function defOf(speed: SpeedGameState, instanceId: string) {
  return speed.cardDefs[speed.cards[instanceId] ?? ''];
}

/** The smallest-Amo subset (by total value, then card count) that pays for the
 *  weapons' requirement after an active Reload bonus. [] when the bonus covers it. */
function minimalAmmo(speed: SpeedGameState, seat: number, weapons: readonly string[], ammo: readonly string[]): readonly string[] | undefined {
  const p = speed.players[seat];
  if (p === undefined) return undefined;
  const req = weapons.reduce((s, id) => s + (defOf(speed, id)?.ammoReq ?? 0), 0);
  const needed = req - (p.reloadActive ? 30 : 0);
  if (needed <= 0) return [];
  let best: { ids: string[]; total: number } | undefined;
  const n = ammo.length;
  for (let mask = 1; mask < (1 << n); mask++) {
    const ids: string[] = [];
    let total = 0;
    for (let i = 0; i < n; i++) {
      if ((mask & (1 << i)) !== 0) {
        const id = ammo[i]!;
        ids.push(id);
        total += defOf(speed, id)?.bonuses?.ammo ?? 0;
      }
    }
    if (total < needed) continue;
    if (best === undefined || total < best.total || (total === best.total && ids.length < best.ids.length)) {
      best = { ids, total };
    }
  }
  return best?.ids;
}

/** All legal Speed actions for a seat (attacks use minimal Ammo). */
export function enumerateSpeedActions(speed: SpeedGameState, seat: number): readonly Action[] {
  const out: Action[] = [];
  if (speed.phase !== 'playing') return out;
  const p = speed.players[seat];
  if (p === undefined) return out;
  const weapons = p.hand.filter(id => defOf(speed, id)?.type === 'weapon');
  const ammo = p.hand.filter(id => defOf(speed, id)?.type === 'ammunition');
  for (const stack of [0, 1] as const) {
    if (speed.stacks[stack].revealed === null) continue;
    for (const w of weapons) {
      const pay = minimalAmmo(speed, seat, [w], ammo);
      if (pay !== undefined && canAttack(speed, seat, stack, [w], pay)) {
        out.push({ type: 'speedAttack', seat, targetStack: stack, weapons: [w], ammo: pay });
      }
    }
    for (const w1 of weapons) {
      for (const w2 of weapons) {
        if (w1 === w2) continue;
        const pay = minimalAmmo(speed, seat, [w1, w2], ammo);
        if (pay !== undefined && canAttack(speed, seat, stack, [w1, w2], pay)) {
          out.push({ type: 'speedAttack', seat, targetStack: stack, weapons: [w1, w2], ammo: pay });
        }
      }
    }
  }
  if (canReload(speed, seat)) out.push({ type: 'speedReload', seat });
  if (canMulligan(speed, seat)) out.push({ type: 'speedMulligan', seat });
  return out;
}

function attackValue(speed: SpeedGameState, a: Action & { type: 'speedAttack' }): { hp: number; ammoSpent: number; weaponCount: number } {
  const revealed = speed.stacks[a.targetStack].revealed;
  const hp = revealed === null ? 0 : (defOf(speed, revealed)?.hp ?? 0);
  const ammoSpent = a.ammo.reduce((s, id) => s + (defOf(speed, id)?.bonuses?.ammo ?? 0), 0);
  return { hp, ammoSpent, weaponCount: a.weapons.length };
}

/** Pick the bot's next Speed action (greedy, terminating). */
export function chooseSpeedBotAction(speed: SpeedGameState, seat: number): Action {
  const actions = enumerateSpeedActions(speed, seat);
  const attacks = actions.filter((a): a is Action & { type: 'speedAttack' } => a.type === 'speedAttack');
  if (attacks.length > 0) {
    let best = attacks[0]!;
    let bestV = attackValue(speed, best);
    for (const a of attacks) {
      const v = attackValue(speed, a);
      // Most valuable target first; then least Ammo wasted; then fewest Weapons.
      if (v.hp > bestV.hp
        || (v.hp === bestV.hp && v.ammoSpent < bestV.ammoSpent)
        || (v.hp === bestV.hp && v.ammoSpent === bestV.ammoSpent && v.weaponCount < bestV.weaponCount)) {
        best = a;
        bestV = v;
      }
    }
    return best;
  }
  if (canReload(speed, seat)) return { type: 'speedReload', seat };
  if (canMulligan(speed, seat)) return { type: 'speedMulligan', seat };
  // While playing, a Mulligan is always available when no attack exists, so this
  // fallback is only a safety net for an already-ended game.
  return actions[0] ?? { type: 'speedMulligan', seat };
}
