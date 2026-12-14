import { describe, expect, it } from 'vitest';
import {
  setupSpeed, applySpeedAction, canAttack, canMulligan, canReload, hasDefeatingAttack,
  defeatedDecorations, SPEED_MANSION_COMPOSITION, SPEED_INVENTORY_COMPOSITION,
  type SpeedGameState, type SpeedPlayer, type SpeedStack,
} from './speedMiniGame';
import { MERCENARIES_CARDS } from '../data/mercenaries';
import type { CardDef } from '../types';

const DEFS: Record<string, CardDef> = Object.fromEntries(MERCENARIES_CARDS.map(c => [c.id, c]));

/** Definite hand-card accessor (avoids noUncheckedIndexedAccess noise in tests). */
function hc(s: SpeedGameState, seat: number, i: number): string {
  return s.players[seat]!.hand[i]!;
}
function cid(s: SpeedGameState, inst: string): string {
  return s.cards[inst]!;
}

/** Build a controlled state. hands/inventories are cardId lists (instances auto-made). */
function mk(opts: {
  hands: [string[], string[]];
  inventories?: [string[], string[]];
  discards?: [string[], string[]];
  defeated?: [string[], string[]];
  reloadCounters?: [number, number];
  reloadActive?: [boolean, boolean];
  stacks: [string | null, string | null];
  decks?: [string[], string[]];
  phase?: 'playing' | 'ended';
}): SpeedGameState {
  const cards: Record<string, string> = {};
  let n = 0;
  const inst = (cardId: string): string => { const id = `${cardId}#t${n++}`; cards[id] = cardId; return id; };
  const mkPlayer = (seat: number): SpeedPlayer => ({
    seat,
    hand: opts.hands[seat]!.map(inst),
    inventory: (opts.inventories?.[seat] ?? []).map(inst),
    discard: (opts.discards?.[seat] ?? []).map(inst),
    defeated: (opts.defeated?.[seat] ?? []).map(inst),
    reloadCounters: opts.reloadCounters?.[seat] ?? 0,
    reloadActive: opts.reloadActive?.[seat] ?? false,
  });
  const mkStack = (i: 0 | 1): SpeedStack => ({
    revealed: opts.stacks[i] ? inst(opts.stacks[i] as string) : null,
    deck: (opts.decks?.[i] ?? []).map(inst),
  });
  return {
    rngState: 12345,
    cardDefs: DEFS,
    cards,
    players: [mkPlayer(0), mkPlayer(1)],
    stacks: [mkStack(0), mkStack(1)],
    phase: opts.phase ?? 'playing',
    scores: [0, 0],
    winner: null,
    endTriggeredBy: null,
    log: [],
  };
}

const SIDEARM = 'we-049';   // 20 req / 10 dmg
const SHOTGUN = 'we-044';   // 40 req / 30 dmg
const HAWK = 'we-046';      // 40 req / 40 dmg
const A10 = 'am-005';
const A20 = 'am-006';
const A30 = 'am-007';
const SNAKE = 'ma-087';     // 10 HP
const SHOVEL = 'ma-074';    // 20 HP
const BOW = 'ma-096';       // 30 HP
const BIGMAN = 'ma-079';    // 40 HP

describe('Speed Mini-Game — setup', () => {
  it('builds the exact 20-card mansion split into two 10-card stacks', () => {
    const s = setupSpeed(7);
    expect(s.stacks[0].deck.length + (s.stacks[0].revealed ? 1 : 0)).toBe(10);
    expect(s.stacks[1].deck.length + (s.stacks[1].revealed ? 1 : 0)).toBe(10);
    expect(s.stacks[0].revealed).not.toBeNull();
    expect(s.stacks[1].revealed).not.toBeNull();
    const all = [...s.stacks[0].deck, ...s.stacks[1].deck, s.stacks[0].revealed!, s.stacks[1].revealed!];
    const counts: Record<string, number> = {};
    for (const id of all) counts[cid(s, id)] = (counts[cid(s, id)] ?? 0) + 1;
    for (const { cardId, count } of SPEED_MANSION_COMPOSITION) expect(counts[cardId]).toBe(count);
    expect(all.length).toBe(20);
  });

  it('gives each player the exact 20-card inventory, 5 in hand', () => {
    const s = setupSpeed(7);
    for (const seat of [0, 1] as const) {
      const p = s.players[seat]!;
      expect(p.hand.length).toBe(5);
      expect(p.hand.length + p.inventory.length).toBe(20);
      expect(p.discard.length).toBe(0);
      const counts: Record<string, number> = {};
      for (const id of [...p.hand, ...p.inventory]) counts[cid(s, id)] = (counts[cid(s, id)] ?? 0) + 1;
      for (const { cardId, count } of SPEED_INVENTORY_COMPOSITION) expect(counts[cardId]).toBe(count);
    }
    expect(s.phase).toBe('playing');
  });

  it('is deterministic for a given seed', () => {
    expect(setupSpeed(99)).toEqual(setupSpeed(99));
    expect(setupSpeed(99)).not.toEqual(setupSpeed(100));
  });
});

describe('Speed Mini-Game — attack legality (R3/R4)', () => {
  it('requires total damage >= HP (must defeat)', () => {
    const s = mk({ hands: [[SIDEARM, A20], []], stacks: [SHOVEL, null] }); // 10 dmg < 20 HP
    expect(canAttack(s, 0, 0, [hc(s, 0, 0)], [hc(s, 0, 1)])).toBe(false);
  });

  it('allows a single weapon to overkill', () => {
    const s = mk({ hands: [[HAWK, A30, A10], []], stacks: [SNAKE, null] });
    expect(canAttack(s, 0, 0, [hc(s, 0, 0)], [hc(s, 0, 1), hc(s, 0, 2)])).toBe(true);
  });

  it('forbids a 2nd weapon when the 1st already defeats', () => {
    const s = mk({ hands: [[HAWK, SIDEARM, A30, A30, A20], []], stacks: [SNAKE, null] });
    expect(canAttack(s, 0, 0, [hc(s, 0, 0), hc(s, 0, 1)], [hc(s, 0, 2), hc(s, 0, 3), hc(s, 0, 4)])).toBe(false);
  });

  it('allows a 2nd weapon only when the 1st is insufficient (order matters)', () => {
    const s = mk({ hands: [[SHOTGUN, SIDEARM, A30, A30], []], stacks: [BIGMAN, null] });
    // shotgun first (30 < 40) -> sidearm second allowed, total 40, req 60 = ammo 60
    expect(canAttack(s, 0, 0, [hc(s, 0, 0), hc(s, 0, 1)], [hc(s, 0, 2), hc(s, 0, 3)])).toBe(true);
    // sidearm first (10 < 40) -> shotgun second also allowed
    expect(canAttack(s, 0, 0, [hc(s, 0, 1), hc(s, 0, 0)], [hc(s, 0, 2), hc(s, 0, 3)])).toBe(true);
    // against a 30-HP target the shotgun alone suffices -> 2nd forbidden
    const s2 = mk({ hands: [[SHOTGUN, SIDEARM, A30, A30], []], stacks: [BOW, null] });
    expect(canAttack(s2, 0, 0, [hc(s2, 0, 0), hc(s2, 0, 1)], [hc(s2, 0, 2), hc(s2, 0, 3)])).toBe(false);
  });

  it('requires enough ammo (overpay allowed, short pay rejected)', () => {
    const s = mk({ hands: [[SHOTGUN, A30], []], stacks: [BOW, null] }); // req 40, ammo 30
    expect(canAttack(s, 0, 0, [hc(s, 0, 0)], [hc(s, 0, 1)])).toBe(false);
    const s2 = mk({ hands: [[SHOTGUN, A30, A10], []], stacks: [BOW, null] }); // 40
    expect(canAttack(s2, 0, 0, [hc(s2, 0, 0)], [hc(s2, 0, 1), hc(s2, 0, 2)])).toBe(true);
  });

  it('rejects cards not in hand / wrong types / duplicates', () => {
    const s = mk({ hands: [[SIDEARM, A20], []], stacks: [SNAKE, null] });
    const w = hc(s, 0, 0), a = hc(s, 0, 1);
    expect(canAttack(s, 0, 0, [a], [w])).toBe(false);
    expect(canAttack(s, 0, 0, [w, w], [a])).toBe(false);
    expect(canAttack(s, 0, 0, [w], [a, a])).toBe(false);
    expect(canAttack(s, 1, 0, [w], [a])).toBe(false);
  });

  it('applies an active reload +30 toward the attack', () => {
    const s = mk({ hands: [[SHOTGUN], []], stacks: [BOW, null], reloadActive: [true, false] }); // 30 < 40
    expect(canAttack(s, 0, 0, [hc(s, 0, 0)], [])).toBe(false);
    const s2 = mk({ hands: [[SIDEARM], []], stacks: [SNAKE, null], reloadActive: [true, false] }); // 20 <= 30
    expect(canAttack(s2, 0, 0, [hc(s2, 0, 0)], [])).toBe(true);
  });
});

describe('Speed Mini-Game — attack resolution', () => {
  it('defeats, scores, flips the SAME stack, draws to 5, consumes reload', () => {
    const s = mk({
      hands: [[HAWK, A30, A10], []],
      inventories: [[A10, A10, A10, A10, A10, A10, A10], []],
      stacks: [SNAKE, BOW],
      decks: [[SHOVEL], [BIGMAN]],
      reloadActive: [true, false],
    });
    const next = applySpeedAction(s, { type: 'attack', seat: 0, targetStack: 0, weapons: [hc(s, 0, 0)], ammo: [hc(s, 0, 1), hc(s, 0, 2)] });
    expect(next.players[0]!.defeated.length).toBe(1);
    expect(cid(next, next.players[0]!.defeated[0]!)).toBe(SNAKE);
    expect(cid(next, next.stacks[0].revealed!)).toBe(SHOVEL); // flipped same stack
    expect(cid(next, next.stacks[1].revealed!)).toBe(BOW);    // other untouched
    expect(next.players[0]!.hand.length).toBe(5);
    expect(next.players[0]!.reloadActive).toBe(false);
    expect(next.players[0]!.discard).toContain(hc(s, 0, 0));
    expect(defeatedDecorations(next, 0)).toBe(1);
  });

  it('illegal attack leaves state unchanged', () => {
    const s = mk({ hands: [[SIDEARM, A10], []], stacks: [BIGMAN, null] });
    expect(applySpeedAction(s, { type: 'attack', seat: 0, targetStack: 0, weapons: [hc(s, 0, 0)], ammo: [hc(s, 0, 1)] })).toEqual(s);
  });
});

describe('Speed Mini-Game — mulligan (R6)', () => {
  it('allows all-ammo and all-weapons hands', () => {
    expect(canMulligan(mk({ hands: [[A10, A20], []], stacks: [SNAKE, null] }), 0)).toBe(true);
    expect(canMulligan(mk({ hands: [[SIDEARM, SHOTGUN], []], stacks: [SNAKE, null] }), 0)).toBe(true);
  });

  it('allows a stuck mixed hand (no defeating attack) — anti-deadlock', () => {
    const s = mk({ hands: [[SIDEARM, A30], []], stacks: [BIGMAN, BIGMAN] });
    expect(hasDefeatingAttack(s, 0)).toBe(false);
    expect(canMulligan(s, 0)).toBe(true);
  });

  it('disallows mulligan when a defeating attack exists', () => {
    const s = mk({ hands: [[HAWK, A30, A10], []], stacks: [SNAKE, null] });
    expect(hasDefeatingAttack(s, 0)).toBe(true);
    expect(canMulligan(s, 0)).toBe(false);
  });

  it('reshuffles hand+discard into inventory and draws 5, conserving cards', () => {
    const s = mk({
      hands: [[A10, A10], []],
      inventories: [[SIDEARM, SIDEARM, SIDEARM], []],
      discards: [[SHOTGUN, HAWK], []],
      stacks: [SNAKE, null],
    });
    const next = applySpeedAction(s, { type: 'mulligan', seat: 0 });
    expect(next.players[0]!.hand.length).toBe(5);
    expect(next.players[0]!.discard.length).toBe(0);
    expect(next.players[0]!.hand.length + next.players[0]!.inventory.length + next.players[0]!.discard.length).toBe(7);
  });
});

describe('Speed Mini-Game — reload (R7)', () => {
  it('allows when a weapon exists but none affordable, no active bonus', () => {
    const s = mk({ hands: [[SHOTGUN, A10], []], stacks: [SNAKE, null] });
    expect(canReload(s, 0)).toBe(true);
    const next = applySpeedAction(s, { type: 'reload', seat: 0 });
    expect(next.players[0]!.reloadCounters).toBe(1);
    expect(next.players[0]!.reloadActive).toBe(true);
  });

  it('disallows when affordable, when no weapon, or when already active', () => {
    expect(canReload(mk({ hands: [[SIDEARM, A20], []], stacks: [SNAKE, null] }), 0)).toBe(false);
    expect(canReload(mk({ hands: [[A10, A10], []], stacks: [SNAKE, null] }), 0)).toBe(false);
    expect(canReload(mk({ hands: [[SHOTGUN], []], stacks: [SNAKE, null], reloadActive: [true, false] }), 0)).toBe(false);
  });
});

describe('Speed Mini-Game — end + scoring (R8/R9)', () => {
  it('ends when a player empties hand AND inventory; scores defeated - reloads - leftover', () => {
    const s = mk({
      hands: [[HAWK, A30, A10], []],
      inventories: [[], []],
      defeated: [[SNAKE, SHOVEL], [BOW]],
      reloadCounters: [1, 0],
      stacks: [SNAKE, null],
      decks: [[], []],
    });
    const next = applySpeedAction(s, { type: 'attack', seat: 0, targetStack: 0, weapons: [hc(s, 0, 0)], ammo: [hc(s, 0, 1), hc(s, 0, 2)] });
    expect(next.phase).toBe('ended');
    expect(next.endTriggeredBy).toBe(0);
    expect(next.scores[0]).toBe(4 - 1 - 0); // snake+shovel+snake = 1+2+1
    const leftover1 = next.players[1]!.hand.length + next.players[1]!.inventory.length;
    expect(next.scores[1]).toBe(3 - 0 - leftover1);
  });

  it('uses floor(HP/10), NOT printed decorations', () => {
    const s = mk({ hands: [[HAWK, A30, A10], []], stacks: [BIGMAN, null], decks: [[], []] });
    const next = applySpeedAction(s, { type: 'attack', seat: 0, targetStack: 0, weapons: [hc(s, 0, 0)], ammo: [hc(s, 0, 1), hc(s, 0, 2)] });
    expect(defeatedDecorations(next, 0)).toBe(4); // Big Man 40 HP prints 3 decorations
  });

  it('ties produce a null winner', () => {
    const s = mk({
      hands: [[HAWK, A30, A10], []],
      inventories: [[], []],
      defeated: [[], [SNAKE]],
      stacks: [SNAKE, null],
      decks: [[], []],
    });
    const next = applySpeedAction(s, { type: 'attack', seat: 0, targetStack: 0, weapons: [hc(s, 0, 0)], ammo: [hc(s, 0, 1), hc(s, 0, 2)] });
    expect(next.phase).toBe('ended');
    expect(next.scores[0]).toBe(next.scores[1]);
    expect(next.winner).toBeNull();
  });

  it('R9: ends when both mansions are exhausted even if cards remain', () => {
    // seat0 defeats the last revealed infected; both stacks then empty
    const s = mk({
      hands: [[HAWK, A30, A10], [A10, A10]],
      inventories: [[A10, A10], [A10]],
      stacks: [SNAKE, null],
      decks: [[], []],
    });
    const next = applySpeedAction(s, { type: 'attack', seat: 0, targetStack: 0, weapons: [hc(s, 0, 0)], ammo: [hc(s, 0, 1), hc(s, 0, 2)] });
    expect(next.phase).toBe('ended');
    expect(next.stacks[0].revealed).toBeNull();
    expect(next.stacks[1].revealed).toBeNull();
    // seat1 leftover cards penalized
    expect(next.scores[1]).toBe(0 - 0 - (next.players[1]!.hand.length + next.players[1]!.inventory.length));
  });

  it('ignores actions after the game ends', () => {
    const s = mk({ hands: [[HAWK, A30, A10], []], inventories: [[], []], stacks: [SNAKE, null], decks: [[], []] });
    const ended = applySpeedAction(s, { type: 'attack', seat: 0, targetStack: 0, weapons: [hc(s, 0, 0)], ammo: [hc(s, 0, 1), hc(s, 0, 2)] });
    expect(ended.phase).toBe('ended');
    expect(applySpeedAction(ended, { type: 'mulligan', seat: 1 })).toEqual(ended);
  });
});

describe('Speed Mini-Game — termination (no deadlock)', () => {
  it('a greedy legal-action loop always reaches an end (R8 or R9)', () => {
    for (const seed of [1, 2, 3, 42, 100]) {
      let s = setupSpeed(seed);
      let guard = 0;
      while (s.phase === 'playing' && guard++ < 8000) {
        let acted = false;
        for (const seat of [0, 1] as const) {
          const hand = s.players[seat]!.hand;
          const weapons = hand.filter(id => DEFS[cid(s, id)]!.type === 'weapon');
          const ammo = hand.filter(id => DEFS[cid(s, id)]!.type === 'ammunition');
          let done = false;
          for (const stack of [0, 1] as const) {
            if (done) break;
            const rev = s.stacks[stack].revealed;
            if (!rev) continue;
            const hp = DEFS[cid(s, rev)]!.hp ?? 0;
            for (const w of weapons) {
              if ((DEFS[cid(s, w)]!.damage ?? 0) >= hp && canAttack(s, seat, stack, [w], ammo)) {
                s = applySpeedAction(s, { type: 'attack', seat, targetStack: stack, weapons: [w], ammo });
                done = true; acted = true; break;
              }
            }
            if (done) break;
            for (const w1 of weapons) for (const w2 of weapons) {
              if (w1 === w2) continue;
              if (canAttack(s, seat, stack, [w1, w2], ammo)) {
                s = applySpeedAction(s, { type: 'attack', seat, targetStack: stack, weapons: [w1, w2], ammo });
                done = true; acted = true; break;
              }
            }
          }
          if (done) continue;
          if (canReload(s, seat)) { s = applySpeedAction(s, { type: 'reload', seat }); acted = true; continue; }
          if (canMulligan(s, seat)) { s = applySpeedAction(s, { type: 'mulligan', seat }); acted = true; continue; }
        }
        // Every non-ended state must offer SOME seat a legal action (no deadlock).
        if (!acted) {
          const anyLegal = ([0, 1] as const).some(seat =>
            canMulligan(s, seat) || canReload(s, seat) || hasDefeatingAttack(s, seat));
          expect(anyLegal).toBe(true);
          break;
        }
      }
      expect(s.phase).toBe('ended');
      expect(s.endTriggeredBy).not.toBeNull();
    }
  });
});