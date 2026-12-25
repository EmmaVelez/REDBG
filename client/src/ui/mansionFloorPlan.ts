import type { GameState } from '@re/game-core';

/**
 * Persistent, procedurally generated mansion floor-plan map.
 *
 * The geometry is DERIVED from the public game state, never stored: every
 * client walks the same action log with the same seed and gets the same map
 * (online, pass-and-play and spectators alike). Only Explore moves the map:
 *
 *   - every player starts in the Main Hall (room 0);
 *   - the FIRST Explore a seat makes during a turn opens ONE new room and
 *     moves that player into it — further Explores in the same turn (including
 *     a multi-Explore) leave the map untouched and the player stays put;
 *   - the new room is attached to the room the player is currently in, so
 *     players who Explore in different turns grow divergent wings;
 *   - when the player Explores FROM a room with steps (a stairwell room), they
 *     move up or down one floor at random: the new room is built on that
 *     destination floor (floor 0 is where the Main Hall is; floors are signed
 *     integers, so negative floors are basements) anchored to the stairwell's
 *     footprint. Floors share one coordinate plane and are stacked by the
 *     renderer: the highest floor is drawn last (on top) and brightest, every
 *     floor below is darker and more translucent (see `floorStyle`);
 *   - rooms are axis-aligned grid rectangles with notches (L-shapes), interior
 *     partition lines, yellow doors and hatched stairs, in the style of the
 *     classic Resident Evil maps. Every room is green; rooms holding players
 *     are tinted with the icon colour of the player in charge of the room
 *     (the occupant with the most Decorations, see `occupantInControl`).
 *
 * All coordinates are integer grid units, y pointing down; `x..x+w` is the
 * room's edge, matching SVG `<rect>` semantics.
 */

export type MapRoomKind = 'hall' | 'room' | 'corridor' | 'stairs';
export type MapCorner = 'nw' | 'ne' | 'sw' | 'se';
export type MapDoorOrientation = 'v' | 'h';
export type MapSide = 'N' | 'E' | 'S' | 'W';

export interface MapRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface MapNotch {
  readonly corner: MapCorner;
  readonly w: number;
  readonly h: number;
}

export interface MapSegment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface MapStairs extends MapRect {
  /** 'v' = tall stairwell (horizontal step lines), 'h' = wide stairwell (vertical step lines). */
  readonly dir: 'h' | 'v';
}

export interface MapRoom {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly kind: MapRoomKind;
  /** L-shape cut-out in one corner of the room rectangle. */
  readonly notch?: MapNotch;
  /** Inner partition rectangle ("room within a room"), drawn as thin lines. */
  readonly inner?: MapRect;
  /** Interior partition wall stubs (thin lines from a wall into the room). */
  readonly partitions: readonly MapSegment[];
  /** Hatched staircase block inside the room. */
  readonly stairs?: MapStairs;
  /** Floor level: 0 = the starting (ground) floor, +1 = one floor up, -1 = one floor down (basement). */
  readonly floor: number;
  /** Room this one was grown from (null for the starting Main Hall). A room
   *  opened by climbing stairs has a parent on the floor it came from. */
  readonly parentId: number | null;
  readonly depth: number;
  /** Seat whose Explore opened this room (absent on the Main Hall). */
  readonly createdBy?: number;
  /** Turn number (1-based) in which this room was opened. */
  readonly turn?: number;
}

export interface MapDoor {
  readonly id: string;
  /** The two rooms this door connects. */
  readonly between: readonly [number, number];
  /** Door centre in grid units. For 'v' this sits on a vertical wall (x = wall, y = along the wall). */
  readonly x: number;
  readonly y: number;
  /** 'v' = door in a vertical wall (rooms left/right), 'h' = door in a horizontal wall (rooms above/below). */
  readonly orientation: MapDoorOrientation;
  /** Floor whose layer draws this door (the floor of the room it opened into). */
  readonly floor: number;
}

export interface MapBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export interface FloorMap {
  readonly rooms: readonly MapRoom[];
  readonly doors: readonly MapDoor[];
  /** seat -> room id; every seat starts in room 0. */
  readonly seats: readonly number[];
  /** Room ids that currently contain at least one player (ascending). */
  readonly occupied: readonly number[];
  /** Every floor that has at least one room, ascending (lowest/basement first, highest last). */
  readonly floors: readonly number[];
  readonly bounds: MapBounds;
  /** Number of room-creating Explore visits (one per seat per turn). */
  readonly exploreVisits: number;
}

export interface MapExploreVisit {
  readonly turn: number;
  readonly seat: number;
}

/** Distinct seat marker colours (seat index modulo length). */
export const MAP_SEAT_COLORS = ['#f2c14e', '#4fb3ff', '#7bd88f', '#ff7a8a'] as const;

export function mapSeatColor(seat: number): string {
  const n = MAP_SEAT_COLORS.length;
  return MAP_SEAT_COLORS[((seat % n) + n) % n]!;
}

function roomBaseLabel(room: Pick<MapRoom, 'id' | 'kind'>): string {
  if (room.id === 0) return 'Main Hall';
  switch (room.kind) {
    case 'stairs':
      return 'Stairwell';
    case 'corridor':
      return 'Corridor';
    default:
      return `Room ${room.id}`;
  }
}

/** Human label for a room, used by the overlay legend. */
export function roomLabel(map: Pick<FloorMap, 'rooms'>, roomId: number): string {
  const room = map.rooms.find(r => r.id === roomId);
  return room === undefined ? '' : roomBaseLabel(room);
}

/**
 * The player whose colour an occupied room takes: the seat standing in that
 * room with the highest Decoration total. Ties go to the lowest seat index so
 * every client agrees. Returns null when nobody is in the room.
 */
export function occupantInControl(
  map: Pick<FloorMap, 'seats'>,
  decorations: readonly number[],
  roomId: number,
): number | null {
  let owner: number | null = null;
  let ownerDecorations = -Infinity;
  for (let seat = 0; seat < map.seats.length; seat++) {
    if (map.seats[seat] !== roomId) continue;
    const dec = decorations[seat] ?? 0;
    if (dec > ownerDecorations) {
      ownerDecorations = dec;
      owner = seat;
    }
  }
  return owner;
}

/** Short floor label: floor 0 is 1F, floor 1 is 2F, floor -1 is B1, etc. */
export function floorLabel(floor: number): string {
  if (floor < 0) return `B${-floor}`;
  return `${floor + 1}F`;
}

/** Legend / tooltip label for a room: the room name, plus its floor once the map spans several floors. */
export function roomDisplayLabel(map: Pick<FloorMap, 'rooms' | 'floors'>, roomId: number): string {
  const room = map.rooms.find(r => r.id === roomId);
  if (room === undefined) return '';
  const base = roomBaseLabel(room);
  return map.floors.length > 1 ? `${base} · ${floorLabel(room.floor)}` : base;
}

export interface FloorVisuals {
  /** Layer opacity (0..1). */
  readonly opacity: number;
  /** CSS brightness multiplier (0..1+). */
  readonly brightness: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Brightness / translucency of a floor layer. `rank` is the floor's distance
 * below the highest floor present (0 = the highest floor, 1 = the next floor
 * beneath it, ...). The highest floor is fully opaque and full brightness;
 * every floor below is darker and more translucent. An occupied room gets a
 * brighter variant of its floor's tier so characters always stand out, but
 * below the highest floor it still stays strictly dimmer than the top floor
 * (opacity < 1, brightness < 1).
 */
export function floorStyle(rank: number, occupied = false): FloorVisuals {
  if (rank <= 0) return { opacity: 1, brightness: 1 };
  const baseOpacity = Math.max(0.18, 0.55 * Math.pow(0.66, rank - 1));
  const baseBrightness = Math.max(0.36, 0.72 * Math.pow(0.78, rank - 1));
  if (!occupied) return { opacity: round2(baseOpacity), brightness: round2(baseBrightness) };
  return {
    opacity: round2(Math.max(baseOpacity, 0.88)),
    brightness: round2(Math.max(baseBrightness, 0.8)),
  };
}

/** Seats currently standing in the given room, in seat order. */
export function seatsInRoom(map: FloorMap, roomId: number): readonly number[] {
  const out: number[] = [];
  for (let seat = 0; seat < map.seats.length; seat++) {
    if (map.seats[seat] === roomId) out.push(seat);
  }
  return out;
}

/**
 * Polygon outline of a room (clockwise from the top-left in screen space),
 * with the notch corner cut out when present.
 */
export function roomOutlinePoints(room: MapRoom): readonly (readonly [number, number])[] {
  const { x, y, w, h, notch } = room;
  if (notch === undefined) {
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  }
  const nw = notch.w;
  const nh = notch.h;
  switch (notch.corner) {
    case 'ne':
      return [[x, y], [x + w - nw, y], [x + w - nw, y + nh], [x + w, y + nh], [x + w, y + h], [x, y + h]];
    case 'nw':
      return [[x + nw, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y + nh], [x + nw, y + nh]];
    case 'se':
      return [[x, y], [x + w, y], [x + w, y + h - nh], [x + w - nw, y + h - nh], [x + w - nw, y + h], [x, y + h]];
    case 'sw':
      return [[x, y], [x + w, y], [x + w, y + h], [x + nw, y + h], [x + nw, y + h - nh], [x, y + h - nh]];
  }
}

/**
 * The Explore visits that open a room: one per seat per turn. Turn numbers
 * match the client's turn history (start at 1, +1 on every logged endTurn).
 * Repeated Explores by the same seat in the same turn are collapsed to the
 * first one, so a multi-Explore or a second Explore never adds more rooms.
 */
export function mapExploreVisits(log: GameState['log'], seatCount: number): readonly MapExploreVisit[] {
  let turn = 1;
  const seen = new Set<string>();
  const visits: MapExploreVisit[] = [];
  for (const entry of log) {
    const action = entry.action;
    if (action.type === 'endTurn') {
      turn += 1;
      continue;
    }
    if (action.type !== 'explore') continue;
    const seat = action.seat;
    if (typeof seat !== 'number' || seat < 0 || seat >= seatCount) continue;
    const key = `${turn}:${seat}`;
    if (seen.has(key)) continue;
    seen.add(key);
    visits.push({ turn, seat });
  }
  return visits;
}

// ---------------------------------------------------------------------------
// Deterministic RNG (independent of the engine's RNG so the map never shifts
// game randomness and always matches across clients).
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;

function randInt(rng: Rng, lo: number, hi: number): number {
  if (hi <= lo) return lo;
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.min(items.length - 1, Math.floor(rng() * items.length))]!;
}

function shuffled<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i]!;
    out[i] = out[j]!;
    out[j] = a;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

const SIDES: readonly MapSide[] = ['N', 'E', 'S', 'W'];
/** Hard extent of the floor plan in grid cells from the origin; keeps the map compact. */
const MAP_LIMIT = 48;

interface DoorRef {
  readonly side: MapSide;
  readonly coord: number;
}

interface RoomDraft {
  readonly id: number;
  readonly rect: MapRect;
  kind: MapRoomKind;
  notch?: MapNotch;
  inner?: MapRect;
  partitions: MapSegment[];
  stairs?: MapStairs;
  readonly floor: number;
  readonly parentId: number | null;
  readonly depth: number;
  readonly createdBy?: number;
  readonly turn?: number;
  readonly doorRefs: DoorRef[];
}

interface Placement {
  readonly parent: RoomDraft;
  readonly side: MapSide;
  readonly rect: MapRect;
  /** Inclusive start / exclusive end of the shared wall segment along its axis. */
  readonly overlap: readonly [number, number];
  /** x of a vertical wall, or y of a horizontal wall. */
  readonly wall: number;
}

interface Adjacency {
  readonly other: RoomDraft;
  readonly orientation: MapDoorOrientation;
  readonly wall: number;
  readonly lo: number;
  readonly hi: number;
  /** Side of the NEW room touching the wall. */
  readonly newSide: MapSide;
  /** Side of the OTHER room touching the wall. */
  readonly otherSide: MapSide;
}

function opposite(side: MapSide): MapSide {
  switch (side) {
    case 'N': return 'S';
    case 'S': return 'N';
    case 'E': return 'W';
    case 'W': return 'E';
  }
}

function overlaps(a: MapRect, b: MapRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function inBounds(rect: MapRect, limit: number): boolean {
  return rect.x >= -limit && rect.y >= -limit && rect.x + rect.w <= limit && rect.y + rect.h <= limit;
}

function centerDist(a: MapRect, b: MapRect): number {
  const ax = a.x + a.w / 2;
  const ay = a.y + a.h / 2;
  const bx = b.x + b.w / 2;
  const by = b.y + b.h / 2;
  return Math.hypot(ax - bx, ay - by);
}

function pairKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

interface RolledDims {
  readonly w: number;
  readonly h: number;
}

/** Room sizes: narrow corridors, occasional large chambers, ordinary rooms. */
function rollDims(rng: Rng): RolledDims {
  const roll = rng();
  if (roll < 0.2) {
    if (rng() < 0.5) return { w: 2, h: randInt(rng, 3, 6) };
    return { w: randInt(rng, 3, 6), h: 2 };
  }
  if (roll < 0.34) return { w: randInt(rng, 6, 8), h: randInt(rng, 5, 7) };
  return { w: randInt(rng, 3, 5), h: randInt(rng, 3, 5) };
}

/** Position range along the shared wall axis that keeps at least 2 cells of wall overlap. */
function posRange(parent: RoomDraft, side: MapSide, w: number, h: number): readonly [number, number] {
  const p = parent.rect;
  if (side === 'E' || side === 'W') {
    return [p.y - (h - 2), p.y + p.h - 2];
  }
  return [p.x - (w - 2), p.x + p.w - 2];
}

function placementFor(parent: RoomDraft, side: MapSide, w: number, h: number, pos: number): Placement | null {
  const p = parent.rect;
  if (side === 'E' || side === 'W') {
    const lo = Math.max(p.y, pos);
    const hi = Math.min(p.y + p.h, pos + h);
    if (hi - lo < 2) return null;
    const x = side === 'E' ? p.x + p.w : p.x - w;
    return { parent, side, rect: { x, y: pos, w, h }, overlap: [lo, hi], wall: side === 'E' ? p.x + p.w : p.x };
  }
  const lo = Math.max(p.x, pos);
  const hi = Math.min(p.x + p.w, pos + w);
  if (hi - lo < 2) return null;
  const y = side === 'S' ? p.y + p.h : p.y - h;
  return { parent, side, rect: { x: pos, y, w, h }, overlap: [lo, hi], wall: side === 'S' ? p.y + p.h : p.y };
}

/** Absolute cut range of a notch along one side of the room (null when the notch does not touch that side). */
function sideCutRange(rect: MapRect, notch: MapNotch, side: MapSide): readonly [number, number] | null {
  const { corner, w: nw, h: nh } = notch;
  const { x, y, w, h } = rect;
  switch (side) {
    case 'N':
      if (corner === 'nw') return [x, x + nw];
      if (corner === 'ne') return [x + w - nw, x + w];
      return null;
    case 'S':
      if (corner === 'sw') return [x, x + nw];
      if (corner === 'se') return [x + w - nw, x + w];
      return null;
    case 'W':
      if (corner === 'nw') return [y, y + nh];
      if (corner === 'sw') return [y + h - nh, y + h];
      return null;
    case 'E':
      if (corner === 'ne') return [y, y + nh];
      if (corner === 'se') return [y + h - nh, y + h];
      return null;
  }
}

/** True when a door at `coord` on `side` would land on the missing part of a notched wall. */
function notchAllowsDoor(notch: MapNotch | undefined, rect: MapRect, side: MapSide, coord: number): boolean {
  if (notch === undefined) return true;
  const range = sideCutRange(rect, notch, side);
  if (range === null) return true;
  return coord < range[0] - 0.8 || coord > range[1] + 0.8;
}

function validDoorCoords(pl: Placement): readonly number[] {
  const out: number[] = [];
  for (let c = pl.overlap[0] + 1; c <= pl.overlap[1] - 1; c++) {
    if (notchAllowsDoor(pl.parent.notch, pl.parent.rect, pl.side, c)) out.push(c);
  }
  return out;
}

/**
 * A placement is free when it is inside the map extent and does not overlap
 * any room on the TARGET FLOOR. Rooms on other floors share the same
 * coordinate plane (stacked layers) and are allowed to overlap them.
 */
function spotFree(rooms: readonly RoomDraft[], rect: MapRect, floor: number): boolean {
  if (!inBounds(rect, MAP_LIMIT)) return false;
  for (const r of rooms) {
    if (r.floor !== floor) continue;
    if (overlaps(r.rect, rect)) return false;
  }
  return true;
}

/**
 * Random attach attempt on the preferred room (the player's current room —
 * on another floor when the room has stairs). Collision is checked against
 * the destination floor only.
 */
function randomPlacement(rng: Rng, rooms: readonly RoomDraft[], parent: RoomDraft, floor: number): Placement | null {
  for (let attempt = 0; attempt < 160; attempt++) {
    const side = pick(rng, SIDES);
    const dims = rollDims(rng);
    const [lo, hi] = posRange(parent, side, dims.w, dims.h);
    const pos = randInt(rng, lo, hi);
    const pl = placementFor(parent, side, dims.w, dims.h, pos);
    if (pl === null) continue;
    if (!spotFree(rooms, pl.rect, floor)) continue;
    if (validDoorCoords(pl).length === 0) continue;
    return pl;
  }
  return null;
}

/** Deterministic fallback: the preferred room's walls are boxed in, so scan rooms by proximity. */
function scanPlacement(rooms: readonly RoomDraft[], order: readonly RoomDraft[], floor: number): Placement | null {
  const dimsOptions: readonly RolledDims[] = [
    { w: 3, h: 3 }, { w: 4, h: 3 }, { w: 3, h: 4 }, { w: 5, h: 4 }, { w: 4, h: 5 },
    { w: 6, h: 4 }, { w: 4, h: 6 }, { w: 2, h: 4 }, { w: 4, h: 2 }, { w: 2, h: 3 }, { w: 3, h: 2 },
  ];
  for (const parent of order) {
    for (const side of SIDES) {
      for (const dims of dimsOptions) {
        const [lo, hi] = posRange(parent, side, dims.w, dims.h);
        for (let pos = lo; pos <= hi; pos++) {
          const pl = placementFor(parent, side, dims.w, dims.h, pos);
          if (pl === null) continue;
          if (!spotFree(rooms, pl.rect, floor)) continue;
          if (validDoorCoords(pl).length === 0) continue;
          return pl;
        }
      }
    }
  }
  return null;
}

/** Shared-wall adjacency between the new room draft and another existing room, if any. */
function sideAdjacency(draft: RoomDraft, other: RoomDraft): Adjacency | null {
  const A = draft.rect;
  const B = other.rect;
  if (A.x + A.w === B.x) {
    const lo = Math.max(A.y, B.y);
    const hi = Math.min(A.y + A.h, B.y + B.h);
    if (hi - lo >= 2) return { other, orientation: 'v', wall: A.x + A.w, lo, hi, newSide: 'E', otherSide: 'W' };
  }
  if (A.x === B.x + B.w) {
    const lo = Math.max(A.y, B.y);
    const hi = Math.min(A.y + A.h, B.y + B.h);
    if (hi - lo >= 2) return { other, orientation: 'v', wall: A.x, lo, hi, newSide: 'W', otherSide: 'E' };
  }
  if (A.y + A.h === B.y) {
    const lo = Math.max(A.x, B.x);
    const hi = Math.min(A.x + A.w, B.x + B.w);
    if (hi - lo >= 2) return { other, orientation: 'h', wall: A.y + A.h, lo, hi, newSide: 'S', otherSide: 'N' };
  }
  if (A.y === B.y + B.h) {
    const lo = Math.max(A.x, B.x);
    const hi = Math.min(A.x + A.w, B.x + B.w);
    if (hi - lo >= 2) return { other, orientation: 'h', wall: A.y, lo, hi, newSide: 'N', otherSide: 'S' };
  }
  return null;
}

function notchRect(rect: MapRect, notch: MapNotch): MapRect {
  const { x, y, w, h } = rect;
  switch (notch.corner) {
    case 'nw': return { x, y, w: notch.w, h: notch.h };
    case 'ne': return { x: x + w - notch.w, y, w: notch.w, h: notch.h };
    case 'sw': return { x, y: y + h - notch.h, w: notch.w, h: notch.h };
    case 'se': return { x: x + w - notch.w, y: y + h - notch.h, w: notch.w, h: notch.h };
  }
}

function doorRefPoint(rect: MapRect, ref: DoorRef): { x: number; y: number } {
  switch (ref.side) {
    case 'N': return { x: ref.coord, y: rect.y };
    case 'S': return { x: ref.coord, y: rect.y + rect.h };
    case 'W': return { x: rect.x, y: ref.coord };
    case 'E': return { x: rect.x + rect.w, y: ref.coord };
  }
}

/** Hatched stairwell block in the room corner farthest from its doors (never inside a notch). */
function makeStairs(rng: Rng, rect: MapRect, notch: MapNotch | undefined, doorRefs: readonly DoorRef[]): MapStairs | undefined {
  const tall = rng() < 0.5;
  const margin = 0.45;
  let sw = tall ? 1.4 : 2.2;
  let sh = tall ? 2.2 : 1.4;
  const maxW = rect.w - margin * 2;
  const maxH = rect.h - margin * 2;
  if (sw > maxW) sw = maxW;
  if (sh > maxH) sh = maxH;
  if (sw < 0.9 || sh < 0.9) return undefined;
  const cut = notch !== undefined ? notchRect(rect, notch) : undefined;
  const candidates: { x: number; y: number }[] = [
    { x: rect.x + margin, y: rect.y + margin },
    { x: rect.x + rect.w - margin - sw, y: rect.y + margin },
    { x: rect.x + margin, y: rect.y + rect.h - margin - sh },
    { x: rect.x + rect.w - margin - sw, y: rect.y + rect.h - margin - sh },
  ].filter(c => cut === undefined || !overlaps({ x: c.x, y: c.y, w: sw, h: sh }, cut));
  if (candidates.length === 0) return undefined;
  const doorPoints = doorRefs.map(ref => doorRefPoint(rect, ref));
  let best = candidates[0]!;
  let bestDist = -1;
  for (const c of candidates) {
    const cx = c.x + sw / 2;
    const cy = c.y + sh / 2;
    const d = doorPoints.length === 0
      ? 1
      : Math.min(...doorPoints.map(p => Math.hypot(p.x - cx, p.y - cy)));
    if (d > bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return { x: best.x, y: best.y, w: sw, h: sh, dir: tall ? 'v' : 'h' };
}

/** Interior partition stubs + optional inner partition rectangle (classic "room inside a room" look). */
function makePartitions(rng: Rng, rect: MapRect, doorRefs: readonly DoorRef[]): { partitions: MapSegment[]; inner?: MapRect } {
  const partitions: MapSegment[] = [];
  let inner: MapRect | undefined;
  if (rect.w >= 5 && rect.h >= 5 && rng() < 0.5) {
    inner = { x: rect.x + 1, y: rect.y + 1, w: rect.w - 2, h: rect.h - 2 };
  }
  if (rect.w >= 4 && rect.h >= 4 && rng() < 0.55) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const fromTop = rng() < 0.5;
      const px = rect.x + 1.5 + randInt(rng, 0, rect.w - 3);
      const side: MapSide = fromTop ? 'N' : 'S';
      if (doorRefs.some(ref => ref.side === side && Math.abs(ref.coord - px) < 1.0)) continue;
      const len = Math.round(rect.h * (0.35 + rng() * 0.35) * 2) / 2;
      const y1 = fromTop ? rect.y : rect.y + rect.h;
      const y2 = fromTop ? rect.y + len : rect.y + rect.h - len;
      partitions.push({ x1: px, y1, x2: px, y2 });
      break;
    }
  }
  if (rect.w >= 4 && rect.h >= 4 && rng() < 0.55) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const fromLeft = rng() < 0.5;
      const py = rect.y + 1.5 + randInt(rng, 0, rect.h - 3);
      const side: MapSide = fromLeft ? 'W' : 'E';
      if (doorRefs.some(ref => ref.side === side && Math.abs(ref.coord - py) < 1.0)) continue;
      const len = Math.round(rect.w * (0.35 + rng() * 0.35) * 2) / 2;
      const x1 = fromLeft ? rect.x : rect.x + rect.w;
      const x2 = fromLeft ? rect.x + len : rect.x + rect.w - len;
      partitions.push({ x1, y1: py, x2, y2: py });
      break;
    }
  }
  return { partitions, ...(inner !== undefined ? { inner } : {}) };
}

/**
 * Build the whole floor plan from the public state. Pure and deterministic:
 * the same seed + action log + seat count always yields the same map.
 */
export function buildFloorMap(state: Pick<GameState, 'seed' | 'log' | 'seats'>): FloorMap {
  const seatCount = state.seats.length;
  const rng = mulberry32(((state.seed >>> 0) ^ 0x9e3779b9) >>> 0);
  const visits = mapExploreVisits(state.log, seatCount);

  // The shared starting room: a 7x6 Main Hall with an inner rectangular wing
  // outline, like the central hall of the classic map.
  const startRect: MapRect = { x: 0, y: 0, w: 7, h: 6 };
  const drafts: RoomDraft[] = [{
    id: 0,
    rect: startRect,
    kind: 'hall',
    inner: { x: 1, y: 1, w: 5, h: 4 },
    partitions: [],
    floor: 0,
    parentId: null,
    depth: 0,
    doorRefs: [],
  }];
  const doors: MapDoor[] = [];
  const doorPairs = new Set<string>();
  const seats: number[] = new Array<number>(Math.max(0, seatCount)).fill(0);

  for (const visit of visits) {
    const seat = visit.seat;
    if (seat < 0 || seat >= seatCount) continue;
    const preferred = drafts[seats[seat] ?? 0] ?? drafts[0]!;

    // A room with steps sends the explorer up or down one floor at random:
    // the new room is built on that destination floor (anchored to the
    // stairwell footprint, collision-checked against that floor's rooms).
    let floor = preferred.floor;
    if (preferred.stairs !== undefined) {
      floor += rng() < 0.5 ? 1 : -1;
    }

    let pl = randomPlacement(rng, drafts, preferred, floor);
    if (pl === null) {
      const sameFloor = drafts
        .filter(d => d.floor === floor && d !== preferred)
        .sort((a, b) => centerDist(a.rect, preferred.rect) - centerDist(b.rect, preferred.rect));
      pl = scanPlacement(drafts, [preferred, ...sameFloor], floor);
    }
    // A completely walled-in map cannot happen for a finite floor plan, but
    // stay safe: no placement means no new room this visit.
    if (pl === null) continue;

    const newId = drafts.length;
    const rect = pl.rect;

    // --- The door joining the new room to its parent -----------------------
    const coords = validDoorCoords(pl);
    if (coords.length === 0) continue;
    const coord = pick(rng, coords);
    const orientation: MapDoorOrientation = pl.side === 'E' || pl.side === 'W' ? 'v' : 'h';
    doors.push(orientation === 'v'
      ? { id: `door-${doors.length}`, between: [pl.parent.id, newId], x: pl.wall, y: coord, orientation, floor }
      : { id: `door-${doors.length}`, between: [pl.parent.id, newId], x: coord, y: pl.wall, orientation, floor });
    doorPairs.add(pairKey(pl.parent.id, newId));
    pl.parent.doorRefs.push({ side: pl.side, coord });
    const doorRefs: DoorRef[] = [{ side: opposite(pl.side), coord }];

    const draft: RoomDraft = {
      id: newId,
      rect,
      kind: 'room',
      partitions: [],
      floor,
      parentId: pl.parent.id,
      depth: pl.parent.depth + 1,
      createdBy: seat,
      turn: visit.turn,
      doorRefs,
    };

    // --- Optional loop-closing door to another room on THIS floor already
    //     sharing this wall (rooms on other floors never share a door).
    const adjacencies: Adjacency[] = [];
    for (const other of drafts) {
      if (other.floor !== floor) continue;
      if (other.id === pl.parent.id) continue;
      if (doorPairs.has(pairKey(other.id, newId))) continue;
      const adj = sideAdjacency(draft, other);
      if (adj !== null) adjacencies.push(adj);
    }
    if (adjacencies.length > 0 && rng() < 0.45) {
      const adj = pick(rng, adjacencies);
      const candidates: number[] = [];
      for (let c = adj.lo + 1; c <= adj.hi - 1; c++) {
        if (notchAllowsDoor(adj.other.notch, adj.other.rect, adj.otherSide, c)) candidates.push(c);
      }
      if (candidates.length > 0) {
        const loopCoord = pick(rng, candidates);
        doors.push(adj.orientation === 'v'
          ? { id: `door-${doors.length}`, between: [newId, adj.other.id], x: adj.wall, y: loopCoord, orientation: 'v', floor }
          : { id: `door-${doors.length}`, between: [newId, adj.other.id], x: loopCoord, y: adj.wall, orientation: 'h', floor });
        doorPairs.add(pairKey(adj.other.id, newId));
        doorRefs.push({ side: adj.newSide, coord: loopCoord });
        adj.other.doorRefs.push({ side: adj.otherSide, coord: loopCoord });
      }
    }

    // --- Room kind: corridor / stairwell / ordinary green room ------------
    const isCorridor = Math.min(rect.w, rect.h) <= 2;
    let kind: MapRoomKind = isCorridor ? 'corridor' : 'room';
    if (!isCorridor && rng() < 0.18) {
      kind = 'stairs';
    }
    draft.kind = kind;

    // --- L-shape notch (never over a door) --------------------------------
    if (rect.w >= 4 && rect.h >= 4 && rng() < 0.5) {
      const corners = shuffled(rng, ['nw', 'ne', 'sw', 'se'] as const);
      const maxNw = Math.min(2, rect.w - 2);
      const maxNh = Math.min(2, rect.h - 2);
      for (const corner of corners) {
        const candidate: MapNotch = { corner, w: randInt(rng, 1, maxNw), h: randInt(rng, 1, maxNh) };
        if (doorRefs.every(ref => notchAllowsDoor(candidate, rect, ref.side, ref.coord))) {
          draft.notch = candidate;
          break;
        }
      }
    }

    // --- Hatched stairs in stairwell rooms --------------------------------
    if (kind === 'stairs' && rect.w >= 3 && rect.h >= 3) {
      const stairs = makeStairs(rng, rect, draft.notch, doorRefs);
      if (stairs !== undefined) draft.stairs = stairs;
    }

    // --- Interior partitions (skip when a stairwell already fills a corner) -
    if (draft.stairs === undefined) {
      const { partitions, inner } = makePartitions(rng, rect, doorRefs);
      draft.partitions = partitions;
      if (inner !== undefined) draft.inner = inner;
    }

    drafts.push(draft);
    seats[seat] = newId;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const d of drafts) {
    minX = Math.min(minX, d.rect.x);
    minY = Math.min(minY, d.rect.y);
    maxX = Math.max(maxX, d.rect.x + d.rect.w);
    maxY = Math.max(maxY, d.rect.y + d.rect.h);
  }
  if (!Number.isFinite(minX)) {
    minX = 0; minY = 0; maxX = startRect.w; maxY = startRect.h;
  }

  const rooms: MapRoom[] = drafts.map(d => ({
    id: d.id,
    x: d.rect.x,
    y: d.rect.y,
    w: d.rect.w,
    h: d.rect.h,
    kind: d.kind,
    ...(d.notch !== undefined ? { notch: d.notch } : {}),
    ...(d.inner !== undefined ? { inner: d.inner } : {}),
    partitions: d.partitions,
    ...(d.stairs !== undefined ? { stairs: d.stairs } : {}),
    floor: d.floor,
    parentId: d.parentId,
    depth: d.depth,
    ...(d.createdBy !== undefined ? { createdBy: d.createdBy } : {}),
    ...(d.turn !== undefined ? { turn: d.turn } : {}),
  }));

  const occupied = rooms.filter(r => seats.includes(r.id)).map(r => r.id);
  const floors = [...new Set(rooms.map(r => r.floor))].sort((a, b) => a - b);

  return {
    rooms,
    doors,
    seats,
    occupied,
    floors,
    bounds: { minX, minY, maxX, maxY },
    exploreVisits: visits.length,
  };
}
