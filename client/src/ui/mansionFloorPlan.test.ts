import { describe, it, expect } from 'vitest';
import type { Action, GameState } from '@re/game-core';
import { setup, sanitize, PREMIER_CARDS, FIRST_TIMER_PILES } from '@re/game-core';
import {
  buildFloorMap,
  floorLabel,
  floorStyle,
  mapExploreVisits,
  mapSeatColor,
  MAP_SEAT_COLORS,
  occupantInControl,
  roomDisplayLabel,
  roomLabel,
  roomOutlinePoints,
  seatsInRoom,
} from './mansionFloorPlan';
import type { FloorMap, MapDoor, MapRect, MapRoom } from './mansionFloorPlan';

/**
 * Persistent mansion map: procedural floor plan derived from the public log.
 * Geometry rules: everyone starts in the Main Hall; one Explore per seat per
 * turn opens exactly ONE room attached to where that player stands, and moves
 * them into it; players who Explore in different turns diverge from the shared
 * starting room.
 */

type LogEvent =
  | { readonly type: 'explore'; readonly seat: number }
  | { readonly type: 'endTurn'; readonly seat: number }
  | { readonly type: 'buy'; readonly seat: number };

function baseState(seed: number, seats = 2): GameState {
  return setup(
    {
      seed,
      players: Array.from({ length: seats }, (_, i) => ({ name: `P${i + 1}`, controller: 'human' as const })),
    },
    PREMIER_CARDS,
    FIRST_TIMER_PILES,
  );
}

function withLog(state: GameState, events: readonly LogEvent[]): GameState {
  let seq = (state.log[state.log.length - 1]?.seq ?? 0) + 1;
  const log = events.map(ev => {
    const action: Action = ev.type === 'explore'
      ? { type: 'explore', seat: ev.seat, weapons: [], exploreCount: 1 }
      : ev.type === 'endTurn'
        ? { type: 'endTurn', seat: ev.seat }
        : { type: 'buy', seat: ev.seat, pileId: 'foyer' };
    return { seq: seq++, action };
  });
  return { ...state, log };
}

function stateWith(seed: number, events: readonly LogEvent[], seats = 2): GameState {
  return withLog(baseState(seed, seats), events);
}

/** A full round of every seat exploring once, repeated `turns` times. */
function roundRobin(seats: number, turns: number): LogEvent[] {
  const events: LogEvent[] = [];
  for (let t = 0; t < turns; t++) {
    for (let seat = 0; seat < seats; seat++) {
      events.push({ type: 'explore', seat });
      events.push({ type: 'endTurn', seat });
    }
  }
  return events;
}

function rectOverlap(a: MapRect, b: MapRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function roomsById(map: FloorMap): Map<number, MapRoom> {
  return new Map(map.rooms.map(r => [r.id, r]));
}

/** Assert a door sits on a wall the two rooms genuinely share. */
function expectDoorOnSharedWall(door: MapDoor, a: MapRoom, b: MapRoom): void {
  const pair = [a, b].sort((m, n) => m.x - n.x || m.y - n.y);
  const [left, right] = pair as [MapRoom, MapRoom];
  if (door.orientation === 'v') {
    // vertical wall: one room ends where the other starts on x; walls coincide.
    const aRight = a.x + a.w;
    const bRight = b.x + b.w;
    const sharedX = aRight === b.x ? aRight : bRight === a.x ? bRight : null;
    expect(sharedX).not.toBeNull();
    expect(door.x).toBe(sharedX);
    const lo = Math.max(a.y, b.y);
    const hi = Math.min(a.y + a.h, b.y + b.h);
    expect(door.y).toBeGreaterThanOrEqual(lo - 0.001);
    expect(door.y).toBeLessThanOrEqual(hi + 0.001);
    expect(hi - lo).toBeGreaterThanOrEqual(2);
  } else {
    const sharedY = a.y + a.h === b.y ? a.y + a.h : b.y + b.h === a.y ? b.y + b.h : null;
    expect(sharedY).not.toBeNull();
    expect(door.y).toBe(sharedY);
    const lo = Math.max(a.x, b.x);
    const hi = Math.min(a.x + a.w, b.x + b.w);
    expect(door.x).toBeGreaterThanOrEqual(lo - 0.001);
    expect(door.x).toBeLessThanOrEqual(hi + 0.001);
    expect(hi - lo).toBeGreaterThanOrEqual(2);
  }
  void left;
  void right;
}

describe('buildFloorMap — players, turns and divergent paths', () => {
  it('puts every player in the same starting room (Main Hall, room 0)', () => {
    const map = buildFloorMap(baseState(1, 3));
    expect(map.rooms).toHaveLength(1);
    expect(map.rooms[0]).toMatchObject({ id: 0, kind: 'hall', x: 0, y: 0, w: 7, h: 6, parentId: null, depth: 0 });
    expect(map.seats).toEqual([0, 0, 0]);
    expect(map.occupied).toEqual([0]);
    expect(map.doors).toEqual([]);
    expect(map.exploreVisits).toBe(0);
    expect(seatsInRoom(map, 0)).toEqual([0, 1, 2]);
  });

  it('opens exactly one new room on an Explore, attached to the room the player is in, and moves them into it', () => {
    const map = buildFloorMap(stateWith(5, [{ type: 'explore', seat: 0 }], 2));
    expect(map.rooms).toHaveLength(2);
    const [hall, room] = map.rooms as [MapRoom, MapRoom];
    expect(room.parentId).toBe(0);
    expect(room.createdBy).toBe(0);
    expect(room.turn).toBe(1);
    expect(room.depth).toBe(1);
    // The explorer moved into the new room; the other seat stayed in the hall.
    expect(map.seats).toEqual([room.id, 0]);
    expect(map.occupied).toEqual([0, room.id]);
    expect(seatsInRoom(map, room.id)).toEqual([0]);
    expect(seatsInRoom(map, 0)).toEqual([1]);
    // Exactly one door joins hall and new room, on their shared wall.
    expect(map.doors).toHaveLength(1);
    const door = map.doors[0]!;
    expect([...door.between].sort()).toEqual([0, 1]);
    expectDoorOnSharedWall(door, hall, room);
  });

  it('adds only ONE room per turn no matter how many times the player Explores', () => {
    const events: LogEvent[] = [
      { type: 'explore', seat: 0 },
      { type: 'explore', seat: 0 },
      { type: 'explore', seat: 0 },
      { type: 'explore', seat: 0 },
    ];
    const map = buildFloorMap(stateWith(9, events, 2));
    expect(map.exploreVisits).toBe(1);
    expect(map.rooms).toHaveLength(2);
    expect(map.doors).toHaveLength(1);
    expect(map.seats).toEqual([1, 0]);
    expect(map.occupied).toEqual([0, 1]);
    // The player stays in that one new room: no third room was created.
    expect(map.rooms.map(r => r.id)).toEqual([0, 1]);
  });

  it('opens another room from where the player stands on a later turn (a walk, not a hub)', () => {
    const events: LogEvent[] = [
      { type: 'explore', seat: 0 },
      { type: 'explore', seat: 0 }, // same turn: no extra room
      { type: 'endTurn', seat: 0 },
      { type: 'explore', seat: 0 }, // next turn: new room off room 1
    ];
    const map = buildFloorMap(stateWith(3, events, 2));
    expect(map.rooms.map(r => r.id)).toEqual([0, 1, 2]);
    const byId = roomsById(map);
    expect(byId.get(1)?.parentId).toBe(0);
    expect(byId.get(2)?.parentId).toBe(1);
    expect(byId.get(2)?.turn).toBe(2);
    expect(map.seats).toEqual([2, 0]);
    expect(map.occupied).toEqual([0, 2]);
    expect(map.doors).toHaveLength(2);
  });

  it('lets players take divergent paths from the shared starting room', () => {
    const events: LogEvent[] = [
      { type: 'explore', seat: 0 }, // P1: hall -> room 1
      { type: 'endTurn', seat: 0 },
      { type: 'explore', seat: 1 }, // P2 is still in the hall: hall -> room 2
      { type: 'endTurn', seat: 1 },
      { type: 'explore', seat: 0 }, // P1 continues from room 1 -> room 3
      { type: 'endTurn', seat: 0 },
      { type: 'explore', seat: 1 }, // P2 continues from room 2 -> room 4
    ];
    const map = buildFloorMap(stateWith(21, events, 2));
    const byId = roomsById(map);
    expect(map.rooms).toHaveLength(5);
    // Both wings branch off the shared hall...
    expect(byId.get(1)?.parentId).toBe(0);
    expect(byId.get(2)?.parentId).toBe(0);
    // ...and each later Explore extends its OWN explorer's wing.
    expect(byId.get(3)?.parentId).toBe(1);
    expect(byId.get(3)?.createdBy).toBe(0);
    expect(byId.get(4)?.parentId).toBe(2);
    expect(byId.get(4)?.createdBy).toBe(1);
    // Nobody is left in the hall once both players have moved on.
    expect(map.seats).toEqual([3, 4]);
    expect(map.occupied).toEqual([3, 4]);
    // A player who never Explores stays in the Main Hall.
    const stay = buildFloorMap(stateWith(21, [{ type: 'explore', seat: 0 }, { type: 'endTurn', seat: 0 }, { type: 'explore', seat: 0 }], 3));
    expect(stay.seats[2]).toBe(0);
    expect(stay.occupied).toContain(0);
  });

  it('ignores non-Explore actions (buys, end turns) and counts a forced Explore in the turn it happens', () => {
    const state = withLog(baseState(4, 2), [
      { type: 'buy', seat: 0 },
      { type: 'endTurn', seat: 0 },
      { type: 'buy', seat: 1 },
    ]);
    const map = buildFloorMap(state);
    expect(map.rooms).toHaveLength(1);
    expect(map.seats).toEqual([0, 0]);

    // A forced explore is still an explore action by the forced seat.
    const forced: GameState = {
      ...baseState(4, 2),
      log: [{ seq: 1, action: { type: 'explore', seat: 1, weapons: [], exploreCount: 1, forcedBy: 0 } }],
    };
    const forcedMap = buildFloorMap(forced);
    expect(forcedMap.rooms).toHaveLength(2);
    expect(forcedMap.seats).toEqual([0, 1]);
    expect(forcedMap.rooms[1]?.createdBy).toBe(1);
  });

  it('collapses repeated Explores by one seat in the same turn via mapExploreVisits', () => {
    const state = stateWith(1, [
      { type: 'explore', seat: 0 },
      { type: 'explore', seat: 0 },
      { type: 'explore', seat: 1 },
      { type: 'endTurn', seat: 1 },
      { type: 'explore', seat: 0 },
    ], 2);
    expect(mapExploreVisits(state.log, 2)).toEqual([
      { turn: 1, seat: 0 },
      { turn: 1, seat: 1 },
      { turn: 2, seat: 0 },
    ]);
  });
});

describe('buildFloorMap — determinism and procedural geometry', () => {
  it('is deterministic for the same seed and log, and depends on the seed', () => {
    const events = roundRobin(4, 6);
    const a = buildFloorMap(stateWith(42, events, 4));
    const b = buildFloorMap(stateWith(42, events, 4));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const c = buildFloorMap(stateWith(43, events, 4));
    expect(JSON.stringify(c)).not.toBe(JSON.stringify(a));
  });

  it('gives every client the same map even from a sanitized view (hidden hands/inventories)', () => {
    const state = stateWith(77, roundRobin(3, 4), 3);
    const full = buildFloorMap(state);
    const seatOneView = buildFloorMap(sanitize(state, 1));
    const spectatorView = buildFloorMap(sanitize(state, -1));
    expect(JSON.stringify(seatOneView)).toBe(JSON.stringify(full));
    expect(JSON.stringify(spectatorView)).toBe(JSON.stringify(full));
  });

  it('never overlaps rooms, keeps every room reachable through doors, and keeps doors on shared walls', () => {
    for (const seed of [1, 2, 3, 4, 7]) {
      const seats = 4;
      const turns = 10;
      const map = buildFloorMap(stateWith(seed, roundRobin(seats, turns), seats));
      const expectedRooms = 1 + seats * turns;
      expect(map.rooms).toHaveLength(expectedRooms);
      const byId = roomsById(map);

      // Integer geometry, reasonable room sizes.
      for (const room of map.rooms) {
        expect(Number.isInteger(room.x)).toBe(true);
        expect(Number.isInteger(room.y)).toBe(true);
        expect(room.w).toBeGreaterThanOrEqual(2);
        expect(room.h).toBeGreaterThanOrEqual(2);
        expect(Number.isInteger(room.w)).toBe(true);
        expect(Number.isInteger(room.h)).toBe(true);
      }

      // No two rooms on the SAME floor overlap (sharing a wall is fine).
      // Rooms on different floors live in stacked layers and may overlap.
      for (let i = 0; i < map.rooms.length; i++) {
        for (let j = i + 1; j < map.rooms.length; j++) {
          if (map.rooms[i]!.floor !== map.rooms[j]!.floor) continue;
          expect(rectOverlap(map.rooms[i]!, map.rooms[j]!)).toBe(false);
        }
      }

      // Every room after the hall grew from an earlier room, with a parent door.
      for (const room of map.rooms) {
        if (room.id === 0) continue;
        expect(room.parentId).not.toBeNull();
        expect(room.parentId!).toBeGreaterThanOrEqual(0);
        expect(room.parentId!).toBeLessThan(room.id);
        expect(room.depth).toBeGreaterThanOrEqual(1);
        expect(room.createdBy).toBeGreaterThanOrEqual(0);
        const hasParentDoor = map.doors.some(d => d.between.includes(room.id) && d.between.includes(room.parentId!));
        expect(hasParentDoor).toBe(true);
      }

      // Doors: unique room pair, valid shared wall, and they connect the whole plan.
      const pairs = new Set<string>();
      for (const door of map.doors) {
        const [aId, bId] = door.between;
        const a = byId.get(aId);
        const b = byId.get(bId);
        expect(a).toBeDefined();
        expect(b).toBeDefined();
        const key = aId < bId ? `${aId}-${bId}` : `${bId}-${aId}`;
        expect(pairs.has(key)).toBe(false);
        pairs.add(key);
        expectDoorOnSharedWall(door, a!, b!);
      }
      const seen = new Set<number>([0]);
      const queue = [0];
      while (queue.length > 0) {
        const id = queue.shift()!;
        for (const door of map.doors) {
          if (!door.between.includes(id)) continue;
          const other = door.between[0] === id ? door.between[1] : door.between[0];
          if (seen.has(other)) continue;
          seen.add(other);
          queue.push(other);
        }
      }
      expect(seen.size).toBe(map.rooms.length);
      for (const room of map.rooms) {
        expect(map.doors.some(d => d.between.includes(room.id))).toBe(true);
      }

      // Seats, occupancy and bounds stay consistent with the rooms.
      expect(map.seats).toHaveLength(seats);
      for (const roomId of map.seats) expect(byId.has(roomId)).toBe(true);
      const occupied = map.rooms.filter(r => map.seats.includes(r.id)).map(r => r.id);
      expect(map.occupied).toEqual(occupied);
      for (const room of map.rooms) {
        expect(room.x).toBeGreaterThanOrEqual(map.bounds.minX);
        expect(room.y).toBeGreaterThanOrEqual(map.bounds.minY);
        expect(room.x + room.w).toBeLessThanOrEqual(map.bounds.maxX);
        expect(room.y + room.h).toBeLessThanOrEqual(map.bounds.maxY);
      }
      expect(map.bounds.minX).toBe(Math.min(...map.rooms.map(r => r.x)));
      expect(map.bounds.minY).toBe(Math.min(...map.rooms.map(r => r.y)));
      expect(map.bounds.maxX).toBe(Math.max(...map.rooms.map(r => r.x + r.w)));
      expect(map.bounds.maxY).toBe(Math.max(...map.rooms.map(r => r.y + r.h)));
    }
  });

  it('produces the classic map vocabulary: hatched stairwells, corridors and L-shaped notches, with every room a green kind', () => {
    const kinds = new Set<string>();
    let notches = 0;
    let stairs = 0;
    let inner = 0;
    let partitions = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const map = buildFloorMap(stateWith(seed, roundRobin(4, 10), 4));
      for (const room of map.rooms) {
        kinds.add(room.kind);
        if (room.notch !== undefined) notches += 1;
        if (room.stairs !== undefined) stairs += 1;
        if (room.inner !== undefined) inner += 1;
        partitions += room.partitions.length;
        // Stairs stay inside their room and clear of the notch cut.
        if (room.stairs !== undefined) {
          expect(room.stairs.x).toBeGreaterThanOrEqual(room.x);
          expect(room.stairs.y).toBeGreaterThanOrEqual(room.y);
          expect(room.stairs.x + room.stairs.w).toBeLessThanOrEqual(room.x + room.w);
          expect(room.stairs.y + room.stairs.h).toBeLessThanOrEqual(room.y + room.h);
        }
        // The hall always has its inner wing outline.
        if (room.id === 0) expect(room.inner).toBeDefined();
      }
    }
    // Only green room kinds exist - there is no red/save room kind any more.
    expect([...kinds].sort()).toEqual(['corridor', 'hall', 'room', 'stairs']);
    expect(kinds.has('save')).toBe(false);
    expect(notches).toBeGreaterThan(0);
    expect(stairs).toBeGreaterThan(0);
    expect(inner).toBeGreaterThan(0);
    expect(partitions).toBeGreaterThan(0);
  });

  it('draws notched rooms as an L-shaped outline with the cut corner removed', () => {
    const base: MapRoom = {
      id: 1, x: 0, y: 0, w: 6, h: 5, kind: 'room', partitions: [], floor: 0, parentId: 0, depth: 1,
    };
    expect(roomOutlinePoints(base)).toEqual([[0, 0], [6, 0], [6, 5], [0, 5]]);
    const ne = roomOutlinePoints({ ...base, notch: { corner: 'ne', w: 2, h: 2 } });
    expect(ne).toEqual([[0, 0], [4, 0], [4, 2], [6, 2], [6, 5], [0, 5]]);
    expect(ne).not.toContainEqual([6, 0]);
    const se = roomOutlinePoints({ ...base, notch: { corner: 'se', w: 1, h: 2 } });
    expect(se).toEqual([[0, 0], [6, 0], [6, 3], [5, 3], [5, 5], [0, 5]]);
    expect(se).not.toContainEqual([6, 5]);
  });

  it('labels rooms and assigns distinct seat colours', () => {
    const oneExplore: LogEvent[] = [{ type: 'explore', seat: 0 }];
    let map = buildFloorMap(stateWith(9, oneExplore, 2));
    for (let seed = 9; seed < 40 && map.rooms[1]?.kind !== 'room'; seed++) {
      map = buildFloorMap(stateWith(seed, oneExplore, 2));
    }
    expect(map.rooms[1]?.kind).toBe('room');
    expect(roomLabel(map, 0)).toBe('Main Hall');
    expect(roomLabel(map, 1)).toBe('Room 1');
    expect(roomLabel(map, 999)).toBe('');
    // Every kind has its own label (there is no Save Room kind any more).
    expect(roomLabel({ ...map, rooms: [{ ...map.rooms[1]!, kind: 'stairs' }] }, 1)).toBe('Stairwell');
    expect(roomLabel({ ...map, rooms: [{ ...map.rooms[1]!, kind: 'corridor' }] }, 1)).toBe('Corridor');
    expect(mapSeatColor(0)).toBe(MAP_SEAT_COLORS[0]);
    expect(new Set([0, 1, 2, 3].map(mapSeatColor)).size).toBe(4);
    expect(mapSeatColor(4)).toBe(mapSeatColor(0));
  });
});

describe('occupantInControl — the player whose colour an occupied room takes', () => {
  // Seat 0 -> room 2, seat 1 -> room 2, seat 2 -> room 0, seat 3 -> room 2.
  const map = { seats: [2, 2, 0, 2] };

  it('returns null for a room with no players', () => {
    expect(occupantInControl(map, [10, 20, 30, 40], 1)).toBeNull();
  });

  it('a lone occupant controls their room', () => {
    expect(occupantInControl(map, [0, 0, 5, 0], 0)).toBe(2);
    expect(occupantInControl({ seats: [1, 0] }, [0, 0], 1)).toBe(0);
  });

  it('with several players in one room, the highest Decoration total wins', () => {
    expect(occupantInControl(map, [3, 7, 100, 1], 2)).toBe(1);
    expect(occupantInControl(map, [9, 2, 0, 4], 2)).toBe(0);
    expect(occupantInControl(map, [1, 2, 0, 50], 2)).toBe(3);
  });

  it('ties go to the lowest seat index so every client agrees', () => {
    expect(occupantInControl(map, [4, 4, 0, 4], 2)).toBe(0);
    expect(occupantInControl(map, [2, 6, 0, 6], 2)).toBe(1);
  });

  it('ignores Decorations of players standing in other rooms', () => {
    // Seat 2 has 100 Decorations but is in room 0, not room 2.
    expect(occupantInControl(map, [1, 5, 100, 2], 2)).toBe(1);
  });
});

/** Two-explore run: the first room, then a second Explore from it next turn. */
function twoStepMap(seed: number): FloorMap {
  return buildFloorMap(stateWith(seed, [
    { type: 'explore', seat: 0 },
    { type: 'endTurn', seat: 0 },
    { type: 'explore', seat: 0 },
  ], 2));
}

describe('multi-floor map — exploring from a room with steps', () => {
  it('puts everybody on floor 0 (ground floor); a single-floor map lists floors [0]', () => {
    const map = buildFloorMap(baseState(1, 3));
    expect(map.rooms).toHaveLength(1);
    expect(map.rooms[0]?.floor).toBe(0);
    expect(map.floors).toEqual([0]);
    // A few same-floor Explores keep everything on floor 0.
    const flat = buildFloorMap(stateWith(1, [{ type: 'explore', seat: 0 }, { type: 'endTurn', seat: 0 }, { type: 'explore', seat: 0 }], 2));
    if (flat.rooms[1]?.kind !== 'stairs') {
      expect(flat.floors).toEqual([0]);
      expect(flat.rooms.every(r => r.floor === 0)).toBe(true);
    }
  });

  it('exploring from a non-stairs room stays on the same floor', () => {
    let seed = -1;
    for (let s = 1; s < 500; s++) {
      const first = buildFloorMap(stateWith(s, [{ type: 'explore', seat: 0 }], 2));
      if (first.rooms[1]?.kind !== 'stairs') { seed = s; break; }
    }
    expect(seed).toBeGreaterThan(0);
    const map = twoStepMap(seed);
    expect(map.rooms).toHaveLength(3);
    expect(map.rooms[1]?.floor).toBe(0);
    expect(map.rooms[2]?.floor).toBe(0);
    expect(map.rooms[2]?.parentId).toBe(1);
    expect(map.floors).toEqual([0]);
    expect(map.seats[0]).toBe(2);
  });

  it('exploring from a room with steps moves the explorer up or down one floor at random', () => {
    let up: FloorMap | null = null;
    let down: FloorMap | null = null;
    for (let seed = 1; seed < 500 && (up === null || down === null); seed++) {
      const first = buildFloorMap(stateWith(seed, [{ type: 'explore', seat: 0 }], 2));
      if (first.rooms[1]?.kind !== 'stairs') continue;
      // A stairwell room always carries the hatched steps geometry.
      expect(first.rooms[1]?.stairs).toBeDefined();
      const map = twoStepMap(seed);
      expect(map.rooms).toHaveLength(3);
      const room2 = map.rooms[2]!;
      // The new room is on the adjacent floor, attached to the stairwell.
      expect(room2.parentId).toBe(1);
      expect(room2.createdBy).toBe(0);
      expect([1, -1]).toContain(room2.floor);
      // The player moved into the new room on that floor.
      expect(map.seats[0]).toBe(2);
      expect(map.rooms[map.seats[0]!]?.floor).toBe(room2.floor);
      // floors is ascending: highest floor is always the last entry.
      expect(map.floors).toEqual(room2.floor === 1 ? [0, 1] : [-1, 0]);
      if (room2.floor === 1 && up === null) up = map;
      if (room2.floor === -1 && down === null) down = map;
    }
    // Both directions happen across seeds — the choice is random, not fixed.
    expect(up).not.toBeNull();
    expect(down).not.toBeNull();
    expect(up!.floors[up!.floors.length - 1]).toBe(1);
    expect(down!.floors[down!.floors.length - 1]).toBe(0);
    // Deterministic: the same seed always gives the same direction.
    expect(JSON.stringify(twoStepMap(42))).toBe(JSON.stringify(twoStepMap(42)));
  });

  it('a second Explore in the same turn adds no room and does not change floor again', () => {
    let seed = -1;
    for (let s = 1; s < 500; s++) {
      const first = buildFloorMap(stateWith(s, [{ type: 'explore', seat: 0 }], 2));
      if (first.rooms[1]?.kind === 'stairs') { seed = s; break; }
    }
    expect(seed).toBeGreaterThan(0);
    const one = twoStepMap(seed);
    const two = buildFloorMap(stateWith(seed, [
      { type: 'explore', seat: 0 },
      { type: 'endTurn', seat: 0 },
      { type: 'explore', seat: 0 },
      { type: 'explore', seat: 0 },
    ], 2));
    expect(two.rooms).toHaveLength(one.rooms.length);
    expect(two.seats).toEqual(one.seats);
    expect(two.floors).toEqual(one.floors);
  });

  it('stacks more floors over a longer walk, and floors only change when leaving a stairwell', () => {
    const map = buildFloorMap(stateWith(13, roundRobin(4, 25), 4));
    expect(map.rooms).toHaveLength(101);
    expect(map.floors.length).toBeGreaterThanOrEqual(2);
    // floors is the ascending unique list of floors that carry rooms.
    expect(map.floors).toEqual([...new Set(map.rooms.map(r => r.floor))].sort((a, b) => a - b));
    for (const room of map.rooms) expect(map.floors).toContain(room.floor);
    // Parent link: same floor for an ordinary Explore, adjacent floor (±1) when
    // the parent room carried steps.
    const byId = new Map(map.rooms.map(r => [r.id, r]));
    for (const room of map.rooms) {
      if (room.parentId === null) continue;
      const parent = byId.get(room.parentId)!;
      if (parent.stairs !== undefined) {
        expect(Math.abs(room.floor - parent.floor)).toBe(1);
      } else {
        expect(room.floor).toBe(parent.floor);
      }
    }
    // Same-floor rooms still never overlap; doors stay on shared walls;
    // every room is reachable through doors.
    for (let i = 0; i < map.rooms.length; i++) {
      for (let j = i + 1; j < map.rooms.length; j++) {
        if (map.rooms[i]!.floor !== map.rooms[j]!.floor) continue;
        expect(rectOverlap(map.rooms[i]!, map.rooms[j]!)).toBe(false);
      }
    }
    for (const door of map.doors) {
      const a = byId.get(door.between[0])!;
      const b = byId.get(door.between[1])!;
      // A door belongs to the floor of the room it opened into (the child).
      const child = a.parentId === b.id ? a : b.parentId === a.id ? b : a.id > b.id ? a : b;
      expect(door.floor).toBe(child.floor);
      if (a.floor !== b.floor) {
        // Cross-floor door: the stair transition door sits on the stairwell's
        // shared wall in the stacked coordinate plane.
        expect(Math.abs(a.floor - b.floor)).toBe(1);
      }
      expectDoorOnSharedWall(door, a, b);
    }
    const seen = new Set<number>([0]);
    const queue = [0];
    while (queue.length > 0) {
      const id = queue.shift()!;
      for (const door of map.doors) {
        if (!door.between.includes(id)) continue;
        const other = door.between[0] === id ? door.between[1] : door.between[0];
        if (seen.has(other)) continue;
        seen.add(other);
        queue.push(other);
      }
    }
    expect(seen.size).toBe(map.rooms.length);
    // Loop doors never bridge two floors.
    for (const door of map.doors) {
      const a = byId.get(door.between[0])!;
      const b = byId.get(door.between[1])!;
      if (a.floor !== b.floor) {
        // Only the parent door can cross floors.
        expect(door.between.includes(b.parentId ?? -1) || door.between.includes(a.parentId ?? -1)).toBe(true);
      }
    }
  });
});

describe('floorStyle / floor labels — rendering hierarchy', () => {
  it('highest floor (rank 0) is fully opaque and full brightness', () => {
    expect(floorStyle(0)).toEqual({ opacity: 1, brightness: 1 });
    expect(floorStyle(0, true)).toEqual({ opacity: 1, brightness: 1 });
  });

  it('every floor beneath the highest gets darker and more translucent', () => {
    const ranks = [0, 1, 2, 3, 4];
    for (let i = 1; i < ranks.length; i++) {
      const above = floorStyle(ranks[i - 1]!);
      const below = floorStyle(ranks[i]!);
      expect(below.opacity).toBeLessThan(above.opacity);
      expect(below.brightness).toBeLessThan(above.brightness);
    }
    // Deeper floors keep dimming to a floor, never getting brighter again.
    for (let rank = 1; rank <= 10; rank++) {
      const shallower = floorStyle(rank - 1);
      const deeper = floorStyle(rank);
      expect(deeper.opacity).toBeLessThanOrEqual(shallower.opacity);
      expect(deeper.brightness).toBeLessThanOrEqual(shallower.brightness);
      expect(deeper.opacity).toBeGreaterThan(0);
      expect(deeper.brightness).toBeGreaterThan(0);
    }
  });

  it('occupied rooms are noticeably brighter than their floor, but still dimmer than the highest floor', () => {
    for (let rank = 1; rank <= 6; rank++) {
      const base = floorStyle(rank, false);
      const lit = floorStyle(rank, true);
      // Noticeably brighter than the rest of their floor.
      expect(lit.opacity).toBeGreaterThan(base.opacity);
      expect(lit.brightness).toBeGreaterThan(base.brightness);
      // ...yet never as bright as the highest floor (opacity 1 / brightness 1).
      expect(lit.opacity).toBeLessThan(1);
      expect(lit.brightness).toBeLessThan(1);
    }
    // Concrete tier check for the floor directly beneath the top.
    expect(floorStyle(1, false)).toEqual({ opacity: 0.55, brightness: 0.72 });
    expect(floorStyle(1, true)).toEqual({ opacity: 0.88, brightness: 0.8 });
  });

  it('labels floors and appends the floor to legend labels only on multi-floor maps', () => {
    expect(floorLabel(0)).toBe('1F');
    expect(floorLabel(1)).toBe('2F');
    expect(floorLabel(2)).toBe('3F');
    expect(floorLabel(-1)).toBe('B1');
    expect(floorLabel(-2)).toBe('B2');

    const flat = buildFloorMap(stateWith(9, [{ type: 'explore', seat: 0 }], 2));
    expect(roomDisplayLabel(flat, 0)).toBe('Main Hall');
    expect(roomDisplayLabel(flat, 1)).toBe(roomLabel(flat, 1));
    expect(roomDisplayLabel(flat, 999)).toBe('');

    // Find a seed whose first room is a stairwell, then go up (or down) once.
    let multi: FloorMap | null = null;
    for (let seed = 1; seed < 500 && multi === null; seed++) {
      const first = buildFloorMap(stateWith(seed, [{ type: 'explore', seat: 0 }], 2));
      if (first.rooms[1]?.kind !== 'stairs') continue;
      const map = twoStepMap(seed);
      if (map.rooms[2]?.floor === 1) multi = map;
    }
    expect(multi).not.toBeNull();
    expect(roomDisplayLabel(multi!, 0)).toBe('Main Hall · 1F');
    expect(roomDisplayLabel(multi!, 2)).toMatch(/ · 2F$/);
  });
});
