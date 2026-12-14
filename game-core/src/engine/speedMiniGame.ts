import type { CardDef } from '../types';
import { makeRng, shuffle } from '../util/rng';
import { MERCENARIES_CARDS } from '../data/mercenaries';

/**
 * Speed Mini-Game — Resident Evil: Mercenaries (RE5 rulebook pp.33-35, Game Mode 3).
 *
 * A fast 2-player race. NO Characters, NO Resource Area, NO Buy phase, NO XP,
 * NO Skills, and ALL card effects are ignored ("Players will ignore all effects
 * for this Game Mode"). Each player has their own 20-card Inventory (Ammo +
 * Weapons); a shared central Mansion Area holds TWO face-down 10-card stacks
 * whose top cards are revealed. Players race to Defeat the revealed Infected.
 *
 * This is a SELF-CONTAINED state machine (its own state + reducer), independent
 * of the main GameState/applyAction turn machinery, because the mini-game uses
 * none of the explore/buy/character/effect systems.
 *
 * ---------------------------------------------------------------------------
 * RULES RULINGS (the printed mini-game rules are loose; these are the documented
 * digital interpretations — see docs/rules/mercenaries/SPEED-MINIGAME-SPEC.md):
 *
 *  R1. Shared mansions. "each flip over the top card of each of the Mansions" +
 *      "turn over the next Infected in the same Mansion" => TWO shared face-up
 *      stacks; either player may Defeat either revealed Infected; on Defeat the
 *      next card of THAT stack is revealed.
 *  R2. Simultaneous turns => no turn gating: either seat may act at any time;
 *      each action resolves atomically. The game ends the instant a player has
 *      played every card (Hand AND Inventory empty), checked after every action.
 *  R3. An attack MUST Defeat: total Weapon Damage >= target Health. One Weapon
 *      may overkill; a 2nd Weapon is allowed only if the 1st alone is insufficient
 *      ("may not play a 2nd Weapon unless it is required to Defeat"). Max 2 Weapons
 *      (40+30=70 >= the 40-HP max, so 2 always suffice when affordable).
 *  R4. Ammo: play Ammo cards from Hand to pay the Weapons' total Ammo Requirement;
 *      overpay is allowed; an active Reload Counter adds +30 toward that attack.
 *      Ammo does NOT carry over (unused ammo / the +30 are spent on the attack).
 *  R5. Draw: draw up to 5 from Inventory ONLY after a Defeat (and the initial 5).
 *      Draws never auto-reshuffle the Discard — the Mulligan is the only reshuffle.
 *  R6. Mulligan: allowed when the Hand is all-Ammunition or all-Weapons (printed
 *      rule), OR — anti-deadlock extension — when no defeating attack is possible
 *      on either revealed Infected with the current Hand. Shuffle Hand + Discard
 *      into Inventory, then draw a new Hand of 5.
 *  R7. Reload Counter: allowed when at least one Weapon is in Hand but NONE is
 *      affordable from the Ammo in Hand (+ active bonus), and no bonus is already
 *      active. Gain 1 counter (cumulative, -1 Decoration each at scoring) and an
 *      active +30 charge consumed by the next attack.
 *  R8. Scoring: each Defeated Infected is worth floor(Health / 10) Decorations
 *      (NOT its printed Decoration value). Each Reload Counter taken is -1. Each
 *      card left in Hand + Inventory at game end is -1. Highest total wins; equal
 *      totals tie.
 *  R9. Termination guard: the game ALSO ends when both Mansions are exhausted
 *      (no revealed Infected and no face-down cards left). Because a Mulligan
 *      recycles played Weapons, the 20 Infected can all be Defeated before a
 *      player empties their 20 cards; with no target left, remaining cards could
 *      never be played. Normal play ends via R8 (emptying cards) first; R9 only
 *      guards this edge. Leftover cards are still penalized.
 * ---------------------------------------------------------------------------
 */

/** The 20-card Mansion, split into two shared 10-card stacks (rulebook p.34). */
export const SPEED_MANSION_COMPOSITION: ReadonlyArray<{ readonly cardId: string; readonly count: number }> = [
  { cardId: 'ma-087', count: 3 }, // Venomous Snake          (10 HP)
  { cardId: 'ma-073', count: 3 }, // Town Majini             (10 HP)
  { cardId: 'ma-084', count: 3 }, // Los Ganados (Female)    (10 HP)
  { cardId: 'ma-074', count: 2 }, // Town Majini (Shovel)    (20 HP)
  { cardId: 'ma-093', count: 3 }, // Los Ganados (Handscythe)(20 HP)
  { cardId: 'ma-096', count: 3 }, // Los Illuminados (Bow)   (30 HP)
  { cardId: 'ma-081', count: 1 }, // Los Illuminados (Shield)(30 HP)
  { cardId: 'ma-079', count: 2 }, // Big Man Majini          (40 HP)
];

/** Each player's 20-card starting Inventory (rulebook p.34). */
export const SPEED_INVENTORY_COMPOSITION: ReadonlyArray<{ readonly cardId: string; readonly count: number }> = [
  { cardId: 'am-005', count: 5 }, // Ammo x10
  { cardId: 'am-006', count: 4 }, // Ammo x20
  { cardId: 'am-007', count: 2 }, // Ammo x30
  { cardId: 'we-049', count: 4 }, // Custom Standard Sidearm     (20 req / 10 dmg)
  { cardId: 'we-044', count: 2 }, // Custom Pump-Action Shotgun  (40 req / 30 dmg)
  { cardId: 'we-046', count: 1 }, // Custom Lightning Hawk       (40 req / 40 dmg)
  { cardId: 'we-045', count: 2 }, // Custom Full-Bore Machine Gun(30 req / 20 dmg)
];

export interface SpeedPlayer {
  readonly seat: number;
  /** Instance ids, top = index 0. */
  readonly inventory: readonly string[];
  readonly hand: readonly string[];
  readonly discard: readonly string[];
  /** Instance ids of Defeated Infected (scored floor(HP/10) each). */
  readonly defeated: readonly string[];
  /** Cumulative Reload Counters taken (-1 Decoration each at scoring). */
  readonly reloadCounters: number;
  /** An active +30 Ammo charge consumed by the next attack. */
  readonly reloadActive: boolean;
}

export interface SpeedStack {
  /** Face-down deck, top = index 0. */
  readonly deck: readonly string[];
  /** The face-up top Infected instance id, or null when the stack is empty. */
  readonly revealed: string | null;
}

export interface SpeedGameState {
  readonly rngState: number;
  readonly cardDefs: Readonly<Record<string, CardDef>>;
  /** instanceId -> cardId. */
  readonly cards: Readonly<Record<string, string>>;
  readonly players: readonly [SpeedPlayer, SpeedPlayer];
  readonly stacks: readonly [SpeedStack, SpeedStack];
  readonly phase: 'playing' | 'ended';
  /** Final scores (meaningful when ended; provisional running totals otherwise). */
  readonly scores: readonly [number, number];
  /** Winning seat, or null for a tie. Only meaningful when ended. */
  readonly winner: number | null;
  /** The seat that played every card, triggering the end. */
  readonly endTriggeredBy: number | null;
  readonly log: readonly string[];
}

export type SpeedAction =
  | { readonly type: 'attack'; readonly seat: number; readonly targetStack: 0 | 1; readonly weapons: readonly string[]; readonly ammo: readonly string[] }
  | { readonly type: 'mulligan'; readonly seat: number }
  | { readonly type: 'reload'; readonly seat: number };

const RELOAD_BONUS = 30;
const HAND_SIZE = 5;

function defsFor(ids: ReadonlyArray<{ cardId: string }>): Record<string, CardDef> {
  const wanted = new Set(ids.map(x => x.cardId));
  const out: Record<string, CardDef> = {};
  for (const c of MERCENARIES_CARDS) if (wanted.has(c.id)) out[c.id] = c;
  return out;
}

function buildInstances(
  comp: ReadonlyArray<{ cardId: string; count: number }>,
  tag: string,
  cards: Record<string, string>,
): string[] {
  const out: string[] = [];
  for (const { cardId, count } of comp) {
    for (let i = 0; i < count; i++) {
      const inst = `${cardId}#${tag}${i}`;
      cards[inst] = cardId;
      out.push(inst);
    }
  }
  return out;
}

/** Set up a fresh Speed Mini-Game for two seats (0 and 1). */
export function setupSpeed(seed: number): SpeedGameState {
  const cardDefs = defsFor([...SPEED_MANSION_COMPOSITION, ...SPEED_INVENTORY_COMPOSITION]);
  const cards: Record<string, string> = {};
  let rng = makeRng(seed);

  // Mansion: shuffle 20, split into two 10-card stacks, reveal each top.
  const mansion = buildInstances(SPEED_MANSION_COMPOSITION, 'm', cards);
  const sh = shuffle(rng, mansion);
  rng = sh.rng;
  const stackA = sh.value.slice(0, 10);
  const stackB = sh.value.slice(10, 20);
  const stacks: [SpeedStack, SpeedStack] = [
    { revealed: stackA[0] ?? null, deck: stackA.slice(1) },
    { revealed: stackB[0] ?? null, deck: stackB.slice(1) },
  ];

  // Each player: shuffle their 20-card Inventory, draw 5.
  const players = ([0, 1] as const).map(seat => {
    const inv = buildInstances(SPEED_INVENTORY_COMPOSITION, `p${seat}_`, cards);
    const pi = shuffle(rng, inv);
    rng = pi.rng;
    const hand = pi.value.slice(0, HAND_SIZE);
    const inventory = pi.value.slice(HAND_SIZE);
    return {
      seat,
      inventory,
      hand,
      discard: [],
      defeated: [],
      reloadCounters: 0,
      reloadActive: false,
    } as SpeedPlayer;
  }) as [SpeedPlayer, SpeedPlayer];

  return {
    rngState: rng.s,
    cardDefs,
    cards,
    players,
    stacks,
    phase: 'playing',
    scores: [0, 0],
    winner: null,
    endTriggeredBy: null,
    log: ['Speed Mini-Game started.'],
  };
}

// --- small accessors -------------------------------------------------------

/** Validated tuple accessors (seat is always 0|1; stacks always 0|1). */
function pl(state: SpeedGameState, seat: number): SpeedPlayer {
  return state.players[seat]!;
}
function stk(state: SpeedGameState, i: number): SpeedStack {
  return state.stacks[i]!;
}

function defOf(state: SpeedGameState, instanceId: string): CardDef | undefined {
  return state.cardDefs[state.cards[instanceId] ?? ''];
}
function ammoValue(state: SpeedGameState, instanceId: string): number {
  return defOf(state, instanceId)?.bonuses?.ammo ?? 0;
}
function weaponDamage(state: SpeedGameState, instanceId: string): number {
  return defOf(state, instanceId)?.damage ?? 0;
}
function weaponReq(state: SpeedGameState, instanceId: string): number {
  return defOf(state, instanceId)?.ammoReq ?? 0;
}
function infectedHp(state: SpeedGameState, instanceId: string): number {
  return defOf(state, instanceId)?.hp ?? 0;
}
function isWeapon(state: SpeedGameState, instanceId: string): boolean {
  return defOf(state, instanceId)?.type === 'weapon';
}
function isAmmo(state: SpeedGameState, instanceId: string): boolean {
  return defOf(state, instanceId)?.type === 'ammunition';
}
function handAmmoTotal(state: SpeedGameState, seat: number): number {
  return pl(state, seat).hand.reduce((sum, id) => sum + (isAmmo(state, id) ? ammoValue(state, id) : 0), 0);
}
function availableAmmo(state: SpeedGameState, seat: number): number {
  return handAmmoTotal(state, seat) + (pl(state, seat).reloadActive ? RELOAD_BONUS : 0);
}

/** Decorations earned so far from Defeated Infected (floor(HP/10) each). */
export function defeatedDecorations(state: SpeedGameState, seat: number): number {
  return pl(state, seat).defeated.reduce((sum, id) => sum + Math.floor(infectedHp(state, id) / 10), 0);
}

/** Provisional score: defeated decorations - reload counters - leftover cards. */
export function speedScore(state: SpeedGameState, seat: number): number {
  const p = pl(state, seat);
  return defeatedDecorations(state, seat) - p.reloadCounters - (p.hand.length + p.inventory.length);
}

// --- legality --------------------------------------------------------------

function distinctInHand(state: SpeedGameState, seat: number, ids: readonly string[]): boolean {
  const hand = new Set(pl(state, seat).hand);
  const seen = new Set<string>();
  for (const id of ids) {
    if (!hand.has(id) || seen.has(id)) return false;
    seen.add(id);
  }
  return true;
}

/** Can `seat` legally attack `targetStack` with these weapons + ammo? (R3/R4) */
export function canAttack(
  state: SpeedGameState,
  seat: number,
  targetStack: 0 | 1,
  weapons: readonly string[],
  ammo: readonly string[],
): boolean {
  if (state.phase !== 'playing') return false;
  if (seat !== 0 && seat !== 1) return false;
  const revealed = stk(state, targetStack).revealed;
  if (revealed === null) return false;
  if (weapons.length < 1 || weapons.length > 2) return false;
  if (!distinctInHand(state, seat, weapons) || !distinctInHand(state, seat, ammo)) return false;
  if (weapons.some(id => !isWeapon(state, id))) return false;
  if (ammo.some(id => !isAmmo(state, id))) return false;
  if (weapons.some(id => ammo.includes(id))) return false;

  const hp = infectedHp(state, revealed);
  const dmg = weapons.reduce((s, id) => s + weaponDamage(state, id), 0);
  if (dmg < hp) return false; // R3: must Defeat
  if (weapons.length === 2 && weaponDamage(state, weapons[0]!) >= hp) return false; // 2nd only if needed

  const req = weapons.reduce((s, id) => s + weaponReq(state, id), 0);
  const paid = ammo.reduce((s, id) => s + ammoValue(state, id), 0) + (state.players[seat].reloadActive ? RELOAD_BONUS : 0);
  return paid >= req; // R4: overpay allowed
}

/** Is any defeating attack available to `seat` on either revealed stack? (R6) */
export function hasDefeatingAttack(state: SpeedGameState, seat: number): boolean {
  if (state.phase !== 'playing') return false;
  const hand = pl(state, seat).hand;
  const weapons = hand.filter(id => isWeapon(state, id));
  const ammo = hand.filter(id => isAmmo(state, id));
  const avail = availableAmmo(state, seat);
  for (const stack of [0, 1] as const) {
    const revealed = stk(state, stack).revealed;
    if (revealed === null) continue;
    const hp = infectedHp(state, revealed);
    // single weapon
    for (const w of weapons) {
      if (weaponDamage(state, w) >= hp && weaponReq(state, w) <= avail) {
        if (canAttack(state, seat, stack, [w], ammo)) return true;
      }
    }
    // two weapons (first insufficient)
    for (const w1 of weapons) {
      if (weaponDamage(state, w1) >= hp) continue;
      for (const w2 of weapons) {
        if (w2 === w1) continue;
        if (weaponDamage(state, w1) + weaponDamage(state, w2) >= hp &&
            weaponReq(state, w1) + weaponReq(state, w2) <= avail) {
          if (canAttack(state, seat, stack, [w1, w2], ammo)) return true;
        }
      }
    }
  }
  return false;
}

/** Mulligan legality (R6): all-ammo / all-weapons hand, or no defeating attack. */
export function canMulligan(state: SpeedGameState, seat: number): boolean {
  if (state.phase !== 'playing') return false;
  const hand = pl(state, seat).hand;
  if (hand.length === 0) return false;
  const allAmmo = hand.every(id => isAmmo(state, id));
  const allWeapons = hand.every(id => isWeapon(state, id));
  if (allAmmo || allWeapons) return true;
  return !hasDefeatingAttack(state, seat);
}

/** Reload legality (R7): a weapon exists but none is affordable, no active bonus. */
export function canReload(state: SpeedGameState, seat: number): boolean {
  if (state.phase !== 'playing') return false;
  const p = pl(state, seat);
  if (p.reloadActive) return false;
  const weapons = p.hand.filter(id => isWeapon(state, id));
  if (weapons.length === 0) return false;
  const avail = availableAmmo(state, seat);
  return weapons.every(id => weaponReq(state, id) > avail);
}

// --- resolution ------------------------------------------------------------

function drawToHandSize(state: SpeedGameState, seat: number): SpeedGameState {
  const p = pl(state, seat);
  const need = HAND_SIZE - p.hand.length;
  if (need <= 0 || p.inventory.length === 0) return state;
  const drawn = p.inventory.slice(0, need);
  const inventory = p.inventory.slice(need);
  const hand = [...p.hand, ...drawn];
  return replacePlayer(state, seat, { ...p, inventory, hand });
}

function replacePlayer(state: SpeedGameState, seat: number, p: SpeedPlayer): SpeedGameState {
  const players = [...state.players] as [SpeedPlayer, SpeedPlayer];
  players[seat] = p;
  return { ...state, players };
}

function replaceStack(state: SpeedGameState, stack: 0 | 1, s: SpeedStack): SpeedGameState {
  const stacks = [...state.stacks] as [SpeedStack, SpeedStack];
  stacks[stack] = s;
  return { ...state, stacks };
}

function finalize(state: SpeedGameState, triggeredBy: number, reason: 'playedEveryCard' | 'mansionExhausted'): SpeedGameState {
  const scores: [number, number] = [speedScore(state, 0), speedScore(state, 1)];
  const winner = scores[0] === scores[1] ? null : (scores[0] > scores[1] ? 0 : 1);
  const how = reason === 'playedEveryCard'
    ? `Player ${triggeredBy + 1} played every card.`
    : 'Both Mansions are exhausted.';
  return {
    ...state,
    phase: 'ended',
    scores,
    winner,
    endTriggeredBy: triggeredBy,
    log: [...state.log, `${how} Game over. Scores: ${scores[0]} - ${scores[1]}.`],
  };
}

function checkEnd(state: SpeedGameState, seat: number): SpeedGameState {
  const p = pl(state, seat);
  if (p.hand.length === 0 && p.inventory.length === 0) return finalize(state, seat, 'playedEveryCard');
  // R9: both Mansions exhausted (no revealed Infected, no face-down cards).
  if (stk(state, 0).revealed === null && stk(state, 0).deck.length === 0 &&
      stk(state, 1).revealed === null && stk(state, 1).deck.length === 0) {
    return finalize(state, seat, 'mansionExhausted');
  }
  return state;
}

/** Apply a Speed action. Illegal actions return the state unchanged. */
export function applySpeedAction(state: SpeedGameState, action: SpeedAction): SpeedGameState {
  if (state.phase !== 'playing') return state;
  const seat = action.seat;
  if (seat !== 0 && seat !== 1) return state;

  if (action.type === 'attack') {
    const { targetStack, weapons, ammo } = action;
    if (!canAttack(state, seat, targetStack, weapons, ammo)) return state;
    const p = pl(state, seat);
    const played = new Set([...weapons, ...ammo]);
    const hand = p.hand.filter(id => !played.has(id));
    const discard = [...p.discard, ...weapons, ...ammo];
    const revealed = stk(state, targetStack).revealed as string;
    const defeated = [...p.defeated, revealed];
    let next = replacePlayer(state, seat, { ...p, hand, discard, defeated, reloadActive: false });
    // flip the next Infected in the SAME stack (R1)
    const stack = stk(next, targetStack);
    next = replaceStack(next, targetStack, { revealed: stack.deck[0] ?? null, deck: stack.deck.slice(1) });
    next = drawToHandSize(next, seat); // R5
    next = { ...next, log: [...next.log, `Player ${seat + 1} defeated ${next.cardDefs[next.cards[revealed]!]?.name ?? revealed}.`] };
    return checkEnd(next, seat);
  }

  if (action.type === 'mulligan') {
    if (!canMulligan(state, seat)) return state;
    const p = pl(state, seat);
    const pool = [...p.hand, ...p.discard];
    const sh = shuffle(makeRng(state.rngState), pool);
    const inventory = [...p.inventory, ...sh.value];
    // reshuffle the combined inventory so the recycled cards are mixed in
    const sh2 = shuffle(sh.rng, inventory);
    const hand = sh2.value.slice(0, HAND_SIZE);
    const newInv = sh2.value.slice(HAND_SIZE);
    let next: SpeedGameState = {
      ...replacePlayer(state, seat, { ...p, inventory: newInv, hand, discard: [] }),
      rngState: sh2.rng.s,
      log: [...state.log, `Player ${seat + 1} took a mulligan.`],
    };
    return next;
  }

  if (action.type === 'reload') {
    if (!canReload(state, seat)) return state;
    const p = pl(state, seat);
    return {
      ...replacePlayer(state, seat, { ...p, reloadCounters: p.reloadCounters + 1, reloadActive: true }),
      log: [...state.log, `Player ${seat + 1} gained a Reload Counter (+30 Ammo next Weapon).`],
    };
  }

  return state;
}