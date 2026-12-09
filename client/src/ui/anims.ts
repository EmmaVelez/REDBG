import type { Action, CardReveal, GameState } from '@re/game-core';
import { exploreDamage } from '@re/game-core';

/**
 * Card-flight animation support (M4 polish).
 *
 * `diffCardMoves` compares two consecutive GameStates and reports which card
 * INSTANCES changed zone. Only animated for the viewing seat's own zones plus
 * public zones (market, mansion, attached, removed) — the server sanitizes
 * other seats' cards to `hidden-N` placeholders, so their moves are skipped.
 */

/** Canonical zone keys used for anchoring flights. */
export type AnimZone =
  | 'hand'
  | 'deck' // inventory (draw pile)
  | 'discard'
  | 'play' // playArea
  | 'market'
  | 'mansion'
  | 'attached'
  | 'removed'
  /** Unofficial Expansion counters: the shared supply lives OFF-SCREEN, so a
   *  counter attaching to a Character flies in from the edge of the screen
   *  instead of from a pile on the board. */
  | 'supply'
  /** A Character's attached counters (EX-009 Poison). */
  | 'counters'
  /** Custom item CIT-001 Storage Box: the shared face-down storage deck. */
  | 'storage';

export interface CardMove {
  readonly instanceId: string;
  readonly fromZone: AnimZone;
  readonly toZone: AnimZone;
  /** Market pileId when from/to is the market (for anchoring the source). */
  readonly fromPileId?: string;
  readonly toPileId?: string;
  /** True when the card travels face-down (drawn from or sent to a hidden zone). */
  readonly faceDown: boolean;
  /** Seat owning the source zone, when it is a per-seat zone (counters). */
  readonly fromSeat?: number;
  /** Seat owning the destination zone, when it is a per-seat zone (counters). */
  readonly toSeat?: number;
}

interface PlayerZoneRef {
  readonly zone: AnimZone;
  readonly key: 'hand' | 'inventory' | 'discard' | 'playArea' | 'attached' | 'counters';
}

const PLAYER_ZONES: readonly PlayerZoneRef[] = [
  { zone: 'hand', key: 'hand' },
  { zone: 'deck', key: 'inventory' },
  { zone: 'discard', key: 'discard' },
  { zone: 'play', key: 'playArea' },
  { zone: 'attached', key: 'attached' },
  // Unofficial Expansion: counters attached to the Character (Poison).
  { zone: 'counters', key: 'counters' },
];

interface ZoneLoc {
  readonly zone: AnimZone;
  readonly seat?: number;
  readonly pileId?: string;
}

/** Index every instance's zone in one pass (player zones + public zones). */
function zoneIndex(state: GameState): Map<string, ZoneLoc> {
  const map = new Map<string, ZoneLoc>();
  for (const seat of state.seats) {
    const player = state.seats[seat.seat];
    if (player === undefined) continue;
    for (const ref of PLAYER_ZONES) {
      const list = player[ref.key] ?? [];
      for (const id of list) {
        map.set(id, { zone: ref.zone, seat: seat.seat });
      }
    }
  }
  for (const pile of Object.values(state.marketPiles)) {
    for (const id of pile.cards) {
      map.set(id, { zone: 'market', pileId: pile.pileId });
    }
  }
  for (const id of state.mansionDeck) map.set(id, { zone: 'mansion' });
  for (const id of state.removed) map.set(id, { zone: 'removed' });
  // Counters cycle between the off-screen supply and a Character.
  for (const id of state.supply ?? []) map.set(id, { zone: 'supply' });
  // CIT-001 Storage Box: the shared face-down storage deck.
  for (const id of state.storage ?? []) map.set(id, { zone: 'storage' });
  return map;
}

/** Face-down whenever the card travels from or into a hidden pile. */
function travelsFaceDown(from: AnimZone, to: AnimZone): boolean {
  const hidden: ReadonlySet<AnimZone> = new Set([
    'deck',
    'discard',
    'mansion',
    'removed',
    'storage',
  ]);
  return hidden.has(from) || hidden.has(to);
}

/**
 * Explore-reveal support: when the OWN seat explores and an Infected is
 * revealed, the engine resolves the fight in the same action — the client
 * detects it via the same instance-diff and pauses on a readable reveal.
 */

export interface Reveal {
  readonly instanceId: string;
  /** Zone the revealed card ended up in after the fight resolved. `mansion`
   *  means it was RE-INSERTED into the deck (MX-001 Mr. X). `pending` means a
   *  NON-Infected reveal is parked in limbo while its Take / Send-to-bottom
   *  prompt is open — it is in no zone at all until the prompt is answered. */
  readonly outcomeZone: 'attached' | 'removed' | 'mansion' | 'pending';
  /** Seat that actually explored (the forced-explore target, if any). */
  readonly explorerSeat: number;
  /** Total damage the player's explore dealt (weapons + effects + turn bonus). */
  readonly damage: number;
  /** Weapon instance ids the exploring player used for this attack. */
  readonly weapons: readonly string[];
}

/** All cards revealed in a SINGLE explore action (multi-explore, CI-002 Crow
 *  chain, MA-039/MA-072 expansion), grouped for simultaneous display. */
export interface ExploreRevealGroup {
  readonly explorerSeat: number;
  readonly damage: number;
  readonly weapons: readonly string[];
  readonly cards: readonly {
    readonly instanceId: string;
    readonly outcomeZone: 'attached' | 'removed' | 'mansion' | 'pending';
  }[];
}

function sameLoc(a: ZoneLoc, b: ZoneLoc): boolean {
  return a.zone === b.zone && a.pileId === b.pileId;
}

/**
 * The explore actions that are NEW since `prev`, in log order. The server may
 * deliver a WHOLE BOT STRETCH as one snapshot (every bot action applied before
 * the clients are notified), so the newest log entry of a fresh snapshot is
 * rarely the explore itself — it is usually the stretch's final action
 * (endTurn, a play, ...). We walk the log BACKWARDS from the newest entry,
 * collecting explore actions whose seq is newer than prev's last entry, and
 * stop at the first non-fresh entry. Capped so a pathological stretch cannot
 * flood the reveal queue.
 */
export function detectFreshExplores(prev: GameState, next: GameState): readonly { seq: number; action: Action & { type: 'explore' } }[] {
  const prevLastSeq = prev.log[prev.log.length - 1]?.seq ?? 0;
  const out: { seq: number; action: Action & { type: 'explore' } }[] = [];
  for (let i = next.log.length - 1; i >= 0; i--) {
    const entry = next.log[i];
    if (entry === undefined) break;
    if (entry.seq <= prevLastSeq) break; // everything further back is older too
    if (entry.action.type === 'explore' && entry.action.seat !== undefined) {
      out.push({ seq: entry.seq, action: entry.action as Action & { type: 'explore' } });
      if (out.length >= 8) break;
    }
  }
  return out.reverse();
}

/**
 * The PvP attack actions that are NEW since `prev`, in log order. Mirrors
 * `detectFreshExplores`: a bot stretch can arrive as one snapshot containing
 * several attacks, and every viewer watches every attack resolve.
 */
export function detectFreshAttacks(prev: GameState, next: GameState): readonly { seq: number; action: Action & { type: 'attack' } }[] {
  const prevLastSeq = prev.log[prev.log.length - 1]?.seq ?? 0;
  const out: { seq: number; action: Action & { type: 'attack' } }[] = [];
  for (let i = next.log.length - 1; i >= 0; i--) {
    const entry = next.log[i];
    if (entry === undefined) break;
    if (entry.seq <= prevLastSeq) break;
    if (entry.action.type === 'attack' && entry.action.seat !== undefined) {
      out.push({ seq: entry.seq, action: entry.action });
      if (out.length >= 8) break;
    }
  }
  return out.reverse();
}

/**
 * The cards a single explore action revealed, in REVEAL ORDER (the order they
 * came out of the Mansion — top card first). A multi-explore
 * (`exploreCount > 1`), a CI-002 Crow chain or a MA-039/MA-072 event expansion
 * reveals SEVERAL in one action; the reveal panel steps through them one at a
 * time. Works for ANY explorer: the table is public (zones, log, revealed set),
 * so every viewer sees every player's reveal (Manny, 2026-11-15), and a
 * sanitized view carries the real instance ids — only hands and inventories
 * are hidden.
 */
export function revealsForExplore(prev: GameState, next: GameState, action: Action & { type: 'explore' }): readonly Reveal[] {
  const damage = exploreDamage(prev, action.seat, action.weapons);
  const weapons = action.weapons;
  const base = { explorerSeat: action.seat, damage, weapons };

  const prevZones = zoneIndex(prev);
  const nextZones = zoneIndex(next);

  // The engine records the exact revealed set on the logged action. The
  // top-`exploreCount` prefix is only a FALLBACK for logs written before that
  // field existed: a CI-002 Crow chain or a MA-039 / MA-072 expansion reveals
  // MORE cards than `exploreCount`, and the extra ones cannot be recovered
  // from the deck diff — a revealed card that is returned (bottomed / shuffled
  // back) looks exactly like an unrevealed deck card.
  const engineOrder = action.revealedInstanceIds ?? null;
  const revealedIds = engineOrder ?? prev.mansionDeck.slice(0, Math.max(1, action.exploreCount ?? 1));

  // Reveal order: the engine's list IS the reveal order. The pre-explore deck
  // order is the fallback (top-first; a WE-019 bottom reveal is the LAST card).
  const revealOrder = new Map<string, number>();
  if (engineOrder !== null) engineOrder.forEach((id, i) => revealOrder.set(id, i));
  else prev.mansionDeck.forEach((id, i) => revealOrder.set(id, i));

  const outcomes = new Map<string, Reveal['outcomeZone']>();

  /** Where an engine-recorded reveal ended up, or null if it resolved into a
   *  ordinary seat zone (taken into hand, trashed, ...) and so leaves the panel. */
  const zoneOf = (instanceId: string): Reveal['outcomeZone'] | null => {
    const nextLoc = nextZones.get(instanceId);
    if (nextLoc !== undefined && (nextLoc.zone === 'attached' || nextLoc.zone === 'removed')) {
      return nextLoc.zone;
    }
    if (next.mansionDeck.includes(instanceId)) return 'mansion';
    if (nextLoc === undefined) return 'pending'; // parked in limbo behind its Take/Bottom prompt
    return null;
  };

  if (engineOrder !== null) {
    // The engine's list is EXACT and scoped to THIS explore. Do NOT seed the map
    // from a prev->next zone diff here: the server can deliver a whole bot
    // stretch as ONE snapshot, and that diff spans every explore in it, so each
    // queued explore would re-show all the earlier ones' cards (the reveal panel
    // repeated cards and the queue ballooned). Derive each outcome directly.
    for (const instanceId of engineOrder) {
      if (instanceId.startsWith('hidden-')) continue;
      const z = zoneOf(instanceId);
      if (z !== null) outcomes.set(instanceId, z);
    }
  } else {
    // Legacy fallback for logs written before `revealedInstanceIds`: the diff is
    // all we have, so accept that it is snapshot-wide.
    for (const [instanceId, nextLoc] of nextZones) {
      if (instanceId.startsWith('hidden-')) continue;
      const prevLoc = prevZones.get(instanceId);
      if (prevLoc === undefined) continue;
      if (prevLoc.zone !== 'mansion') continue;
      if (sameLoc(prevLoc, nextLoc)) continue;
      if (nextLoc.zone === 'attached' || nextLoc.zone === 'removed') {
        outcomes.set(instanceId, nextLoc.zone);
      }
    }
    for (const instanceId of revealedIds) {
      if (instanceId.startsWith('hidden-')) continue;
      if (outcomes.has(instanceId)) continue;
      if (next.mansionDeck.includes(instanceId)) outcomes.set(instanceId, 'mansion');
      else if (!nextZones.has(instanceId)) outcomes.set(instanceId, 'pending');
    }
  }

  return [...outcomes.entries()]
    .map(([instanceId, outcomeZone]) => ({ instanceId, outcomeZone, ...base }))
    .sort(
      (a, b) =>
        (revealOrder.get(a.instanceId) ?? Number.MAX_SAFE_INTEGER) -
        (revealOrder.get(b.instanceId) ?? Number.MAX_SAFE_INTEGER),
    );
}

/** Group all cards revealed by a SINGLE explore action into one group for
 *  simultaneous display. Returns null if the explore revealed no cards. */
export function groupExploreReveals(
  prev: GameState,
  next: GameState,
  action: Action & { type: 'explore' },
): ExploreRevealGroup | null {
  const reveals = revealsForExplore(prev, next, action);
  if (reveals.length === 0) return null;
  const first = reveals[0]!;
  const cards = reveals.map(r => ({
    instanceId: r.instanceId,
    outcomeZone: r.outcomeZone,
  }));
  return {
    explorerSeat: action.seat,
    damage: first.damage,
    weapons: first.weapons,
    cards,
  };
}

/**
 * One PvP attack, resolved into the fields the mansion-door battle line needs.
 * The engine records `attackResult` on the logged action, so a bot stretch
 * with several attacks reports each hit's exact damage / target Health rather
 * than deriving it from the FINAL snapshot (which would smear later actions
 * over earlier attacks). Older logs without that field fall back to the Health
 * difference.
 */
export interface AttackReveal {
  readonly attackerSeat: number;
  readonly targetSeat: number;
  readonly targetInstanceId: string;
  readonly damage: number;
  readonly targetHp: number;
  readonly targetMaxHp: number;
  readonly targetDefeated: boolean;
  readonly counterDamage: number;
  /** Weapon instance used, or the Infection cards an Infected Character spent. */
  readonly usedCardIds: readonly string[];
  readonly usedKind: 'weapon' | 'infection';
}

export function revealForAttack(
  prev: GameState,
  next: GameState,
  action: Action & { type: 'attack' },
): AttackReveal | null {
  const targetBefore = prev.seats[action.targetSeat];
  const targetAfter = next.seats[action.targetSeat];
  if (targetAfter === undefined) return null;
  const result = action.attackResult;
  const targetHp = result?.targetHp ?? targetAfter.hp;
  const damage = result?.damage
    ?? Math.max(0, (targetBefore?.hp ?? targetAfter.hp) - targetAfter.hp);
  const infectionIds = action.infectionCardIds ?? result?.usedInfectionCardIds ?? [];
  const weaponIds = result?.usedWeaponIds
    ?? (result?.usedWeaponId !== undefined
      ? [result.usedWeaponId]
      : action.weapons ?? (action.weaponInstanceId !== undefined ? [action.weaponInstanceId] : []));
  const usedCardIds = infectionIds.length > 0 ? [...infectionIds] : [...weaponIds];
  return {
    attackerSeat: action.seat,
    targetSeat: action.targetSeat,
    targetInstanceId: targetAfter.characterInstanceId,
    damage,
    targetHp,
    targetMaxHp: result?.targetMaxHp ?? targetAfter.maxHp,
    targetDefeated: result?.targetDefeated ?? targetHp <= 0,
    counterDamage: result?.counterDamage ?? 0,
    usedCardIds,
    usedKind: infectionIds.length > 0 ? 'infection' : 'weapon',
  };
}

/**
 * The cards revealed by the most recent FRESH explore (this snapshot's explore
 * actions), in REVEAL ORDER — i.e. the reveal the viewing player should see
 * right now. `mySeat` is kept for call-site compatibility; every viewer sees
 * every player's reveals.
 */
export function detectReveals(prev: GameState, next: GameState, _mySeat: number): readonly Reveal[] {
  const fresh = detectFreshExplores(prev, next);
  if (fresh.length === 0) return [];
  return revealsForExplore(prev, next, fresh[fresh.length - 1]!.action);
}

/** Detect ALL explore groups in a single snapshot (for the new grouped reveal UI). */
export function detectExploreGroups(prev: GameState, next: GameState): readonly ExploreRevealGroup[] {
  const fresh = detectFreshExplores(prev, next);
  if (fresh.length === 0) return [];
  return fresh
    .map(f => groupExploreReveals(prev, next, f.action))
    .filter((g): g is ExploreRevealGroup => g !== null);
}

/** The first revealed card — the single-card view of `detectReveals`. */
export function detectReveal(prev: GameState, next: GameState, mySeat: number): Reveal | null {
  return detectReveals(prev, next, mySeat)[0] ?? null;
}

/** One batch of non-explore ability/effect reveals, as recorded by the engine. */
export interface CardRevealBatch {
  readonly seq: number;
  readonly action: Action;
  readonly reveals: readonly CardReveal[];
}

/**
 * The newest NON-explore ability/effect reveal batch present in `next` but not
 * in `prev`, or null.
 *
 * The engine fills `LoggedAction.reveals` at every peek/reveal site (Ada's
 * Mansion look, the PDA, Master of Unlocking, Ricardo's Inventory reveal,
 * Hunk's hand, SK-029's pistols, Cover-up, Wesker's Secret, the Bolt-Action
 * Rifle, …). A peek leaves the card in its pile, so there is no zone diff to
 * observe — the log field is the only signal. Explore reveals are NOT included
 * here; those belong to the mansion-door overlay.
 *
 * Like `detectReveals`, the batch is reported only to a seat that is INVOLVED:
 * the seat that caused it, or a seat whose own card was revealed (Master of
 * Unlocking / Mind Control expose an opponent's card to the actor, and the
 * opponent sees their own card being revealed). A bot's private peek must not
 * pop the overlay on the human's screen.
 */
export function detectCardReveals(prev: GameState, next: GameState, mySeat: number): CardRevealBatch | null {
  const prevMaxSeq = prev.log.length === 0 ? 0 : (prev.log[prev.log.length - 1]?.seq ?? 0);
  for (let i = next.log.length - 1; i >= 0; i--) {
    const entry = next.log[i];
    if (entry === undefined || entry.seq <= prevMaxSeq) break;
    if (entry.reveals !== undefined && entry.reveals.length > 0) {
      const actorSeat = 'seat' in entry.action ? entry.action.seat : -1;
      const involved = actorSeat === mySeat || entry.reveals.some(r => r.ownerSeat === mySeat);
      return involved ? { seq: entry.seq, action: entry.action, reveals: entry.reveals } : null;
    }
  }
  return null;
}

/**
 * Downed/death detection for the viewing player (RE-style "YOU DIED" screen).
 * Returns "downed" when their HP just hit 0 (they recover with -20 max HP),
 * or "dead" when the character is permanently dead this step.
 */
export function detectPlayerDowned(
  prev: GameState,
  next: GameState,
  mySeat: number
): 'downed' | 'dead' | null {
  const prevPlayer = prev.seats[mySeat];
  const nextPlayer = next.seats[mySeat];
  if (prevPlayer === undefined || nextPlayer === undefined) return null;
  // Permanent death (maxHp token reached 0 / revive impossible).
  if (!prevPlayer.dead && nextPlayer.dead) return 'dead';
  // HP dropped to zero this step -> downed (recoverable).
  if (prevPlayer.hp > 0 && nextPlayer.hp === 0 && !nextPlayer.dead) return 'downed';
  return null;
}

/**
 * Zone changes between two consecutive states, capped to keep the table
 * readable. Identifiers the server hides (`hidden-*`) are skipped.
 */
export function diffCardMoves(prev: GameState, next: GameState, max = 10): readonly CardMove[] {
  const prevZones = zoneIndex(prev);
  const nextZones = zoneIndex(next);

  const moves: CardMove[] = [];
  for (const [instanceId, nextLoc] of nextZones) {
    if (instanceId.startsWith('hidden-')) continue; // sanitized other-seat cards
    const prevLoc = prevZones.get(instanceId);
    if (prevLoc === undefined) continue; // newly created this step (rare)
    if (sameLoc(prevLoc, nextLoc)) continue;
    moves.push({
      instanceId,
      fromZone: prevLoc.zone,
      toZone: nextLoc.zone,
      fromPileId: prevLoc.pileId,
      toPileId: nextLoc.pileId,
      faceDown: travelsFaceDown(prevLoc.zone, nextLoc.zone),
      fromSeat: prevLoc.seat,
      toSeat: nextLoc.seat,
    });
    if (moves.length >= max) break;
  }
  return moves;
}