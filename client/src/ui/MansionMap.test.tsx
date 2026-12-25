import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Action, GameState } from '@re/game-core';
import { setup, startTurn, PREMIER_CARDS, FIRST_TIMER_PILES } from '@re/game-core';
import { MansionMap, MansionMapOverlay } from './MansionMap';
import { buildFloorMap } from './mansionFloorPlan';
import { ActionBar } from './ActionBar';

/**
 * The persistent mansion map component: background + overlay variants, green
 * rooms (no red save rooms), occupied rooms filled with the icon colour of the
 * player in charge there (highest Decorations when several share a room),
 * seat markers, hatched stairs, and the "View Map" toggle.
 */

type LogEvent = { readonly type: 'explore'; readonly seat: number } | { readonly type: 'endTurn'; readonly seat: number };

function baseState(seed: number, seats: number): GameState {
  return setup(
    {
      seed,
      players: Array.from({ length: seats }, (_, i) => ({ name: `P${i + 1}`, controller: 'human' as const })),
    },
    PREMIER_CARDS,
    FIRST_TIMER_PILES,
  );
}

function withEvents(state: GameState, events: readonly LogEvent[]): GameState {
  let seq = (state.log[state.log.length - 1]?.seq ?? 0) + 1;
  const log = events.map(ev => {
    const action: Action = ev.type === 'explore'
      ? { type: 'explore', seat: ev.seat, weapons: [], exploreCount: 1 }
      : { type: 'endTurn', seat: ev.seat };
    return { seq: seq++, action };
  });
  return { ...state, log };
}

function countMatches(html: string, needle: string): number {
  return html.split(needle).length - 1;
}

describe('MansionMap (background layer)', () => {
  it('starts everybody in the Main Hall, highlighted with one marker per player', () => {
    const state = baseState(5, 2);
    const html = renderToStaticMarkup(
      <MansionMap state={state} seatNames={['Alice', 'Bob']} mySeat={0} variant="background" />,
    );
    expect(html).toContain('data-mansion-map="background"');
    expect(html).toContain('mansion-map-background');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('role="img"');
    // One room: the hall, occupied, highlighted in the controlling player's colour.
    // Both seats have 0 Decorations -> the tie goes to seat 0 (gold #f2c14e).
    expect(html).toContain('data-map-room-count="1"');
    expect(countMatches(html, 'data-room-id=')).toBe(1);
    expect(html).toContain('data-room-id="0"');
    expect(html).toContain('data-room-kind="hall"');
    expect(html).toContain('data-room-occupied="true"');
    expect(html).toContain('data-room-owner="0"');
    expect(html).toContain('map-room-highlight');
    expect(html).toContain('style="fill:#f2c14e"');
    expect(html).toContain('style="stroke:#f2c14e;filter:drop-shadow(0 0 4px #f2c14e)"');
    // Both players stand in room 0, with their seat markers and names.
    expect(countMatches(html, 'data-player-seat=')).toBe(2);
    expect(html).toContain('data-player-seat="0"');
    expect(html).toContain('data-player-room="0"');
    expect(html).toContain('data-player-seat="1"');
    expect(html).toContain('Alice — Main Hall');
    expect(html).toContain('Bob — Main Hall');
    // No doors yet: only the one starting room exists.
    expect(html).not.toContain('data-door-id=');
  });

  it('only highlights rooms that currently contain players', () => {
    // P1 explores (hall -> room 1), P2 explores next turn (hall -> room 2):
    // nobody is left in the hall, both new rooms are highlighted.
    const state = withEvents(baseState(21, 2), [
      { type: 'explore', seat: 0 },
      { type: 'endTurn', seat: 0 },
      { type: 'explore', seat: 1 },
    ]);
    const map = buildFloorMap(state);
    const html = renderToStaticMarkup(
      <MansionMap state={state} seatNames={['Alice', 'Bob']} mySeat={0} variant="background" map={map} />,
    );
    expect(html).toContain('data-map-room-count="3"');
    expect(countMatches(html, 'data-room-id=')).toBe(3);
    expect(countMatches(html, 'map-room-highlight')).toBe(map.occupied.length);
    expect(map.occupied).toEqual([1, 2]);
    expect(html).toContain('map-room-occupied" data-room-id="1"');
    expect(html).toContain('map-room-occupied" data-room-id="2"');
    expect(html).not.toContain('map-room-occupied" data-room-id="0"');
    // Each explored room takes its explorer's icon colour.
    expect(map.rooms[1]?.createdBy).toBe(0);
    expect(map.rooms[2]?.createdBy).toBe(1);
    expect(html).toMatch(/data-room-id="1" data-room-kind="(room|corridor|stairs)" data-room-occupied="true" data-room-owner="0"/);
    expect(html).toMatch(/data-room-id="2" data-room-kind="(room|corridor|stairs)" data-room-occupied="true" data-room-owner="1"/);
    expect(html).toMatch(/data-room-id="1"[\s\S]*?style="fill:#f2c14e"/);
    expect(html).toMatch(/data-room-id="2"[\s\S]*?style="fill:#4fb3ff"/);
    // The hall is empty now: green (no inline tint), not highlighted, no marker in it.
    expect(html).toMatch(/class="map-room map-room-hall" data-room-id="0" data-room-kind="hall" data-room-occupied="false" data-room-owner="none"><path d="[^"]*" class="map-room-fill" vector-effect/);
    expect(html).not.toContain('data-player-room="0"');
    expect(html).toContain('data-player-seat="0" data-player-room="1"');
    expect(html).toContain('data-player-seat="1" data-player-room="2"');
    // Yellow doors and the overlay-only pieces are drawn.
    expect(countMatches(html, 'data-door-id=')).toBe(map.doors.length);
    expect(html).toContain('map-door');
    expect(html).not.toContain('map-overlay');
  });

  it('renders the classic vocabulary: all-green rooms, hatched stairs, L-shaped notches, hall wing outline', () => {
    const events: LogEvent[] = [];
    for (let t = 0; t < 10; t++) {
      for (let seat = 0; seat < 4; seat++) {
        events.push({ type: 'explore', seat }, { type: 'endTurn', seat });
      }
    }
    const state = withEvents(baseState(1, 4), events);
    const map = buildFloorMap(state);
    // No red Save Rooms anywhere: only green room kinds exist.
    expect(map.rooms.some(r => (r.kind as string) === 'save')).toBe(false);
    expect(new Set(map.rooms.map(r => r.kind))).toEqual(new Set(['hall', 'room', 'stairs', 'corridor']));
    expect(map.rooms.some(r => r.stairs !== undefined)).toBe(true);
    expect(map.rooms.some(r => r.notch !== undefined)).toBe(true);
    const html = renderToStaticMarkup(
      <MansionMap state={state} seatNames={['A', 'B', 'C', 'D']} mySeat={2} variant="overlay" map={map} />,
    );
    expect(html).not.toContain('map-room-save');
    expect(html).not.toContain('data-room-kind="save"');
    // Every room without players keeps the plain green fill (no inline tint).
    const emptyRooms = map.rooms.filter(r => !map.occupied.includes(r.id));
    expect(emptyRooms.length).toBeGreaterThan(0);
    for (const room of emptyRooms) {
      expect(html).toMatch(new RegExp(`data-room-id="${room.id}"[^>]*data-room-occupied="false" data-room-owner="none"><path d="[^"]*" class="map-room-fill" vector-effect`));
    }
    expect(html).toContain('data-map-stairs=');
    expect(html).toContain('map-stairs-box');
    // Hall inner partition rectangle.
    expect(html).toContain('class="map-partition"');
    // My seat marker carries the "me" class.
    expect(html).toMatch(/class="map-player-marker map-player-me" data-player-seat="2"/);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Mansion map"');
  });

  it('colours a shared room with the highest-Decoration occupant, while every icon keeps its own colour', () => {
    const base = baseState(5, 3);
    const setDecorations = (state: GameState, decs: readonly number[]): GameState => ({
      ...state,
      seats: state.seats.map((p, i) => ({ ...p, decorations: decs[i] ?? 0 })),
    });
    const render = (state: GameState): string =>
      renderToStaticMarkup(<MansionMap state={state} seatNames={['Alice', 'Bob', 'Cara']} mySeat={0} variant="overlay" />);

    // All three share the Main Hall; highest Decorations owns the room colour.
    const cara = render(setDecorations(base, [2, 5, 9]));
    expect(cara).toContain('data-room-id="0" data-room-kind="hall" data-room-occupied="true" data-room-owner="2"');
    expect(cara).toContain('style="fill:#7bd88f"'); // seat 2 -> green icon colour
    const bob = render(setDecorations(base, [2, 5, 1]));
    expect(bob).toContain('data-room-owner="1"');
    expect(bob).toContain('style="fill:#4fb3ff"'); // seat 1 -> blue icon colour
    // Tie (Alice and Bob both 7, Cara 0) -> lowest seat index, Alice (gold).
    const tied = render(setDecorations(base, [7, 7, 0]));
    expect(tied).toContain('data-room-owner="0"');
    expect(tied).toContain('style="fill:#f2c14e"');
    // The seat icons themselves never change colour: all three markers keep
    // their own seat colour regardless of who owns the room.
    for (const html of [cara, bob, tied]) {
      expect(html).toContain('data-player-seat="0" data-player-room="0"><title>Alice — Main Hall</title><circle cx=');
      expect(html).toContain('fill="#f2c14e"');
      expect(html).toContain('fill="#4fb3ff"');
      expect(html).toContain('fill="#7bd88f"');
    }
  });

  it('re-tints a room as soon as the highest-Decoration player walks out and someone else stays behind', () => {
    // P1 and P2 start in the hall. P1 (0 Decorations) explores -> room 1 (gold).
    // P2 (3 Decorations) stays in the hall -> hall is blue (#4fb3ff).
    const events: LogEvent[] = [{ type: 'explore', seat: 0 }];
    const base = withEvents(baseState(5, 2), events);
    const state: GameState = {
      ...base,
      seats: base.seats.map((p, i) => (i === 1 ? { ...p, decorations: 3 } : p)),
    };
    const html = renderToStaticMarkup(
      <MansionMap state={state} seatNames={['Alice', 'Bob']} mySeat={0} variant="overlay" />,
    );
    expect(html).toMatch(/data-room-id="0" data-room-kind="hall" data-room-occupied="true" data-room-owner="1"/);
    expect(html).toMatch(/data-room-id="1" data-room-kind="(room|corridor|stairs)" data-room-occupied="true" data-room-owner="0"/);
    expect(html).toMatch(/data-room-id="0"[\s\S]*?style="fill:#4fb3ff"/);
    expect(html).toMatch(/data-room-id="1"[\s\S]*?style="fill:#f2c14e"/);
  });
});

describe('MansionMapOverlay (View Map view)', () => {
  it('renders the map at the top with a pressed View Map toggle and a player legend', () => {
    const state = withEvents(baseState(21, 2), [
      { type: 'explore', seat: 0 },
      { type: 'endTurn', seat: 0 },
      { type: 'explore', seat: 1 },
    ]);
    const html = renderToStaticMarkup(
      <MansionMapOverlay state={state} seatNames={['Alice', 'Bob']} mySeat={0} onClose={() => {}} />,
    );
    expect(html).toContain('data-map-overlay');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('Mansion Map');
    // The map inside the overlay uses the full-view variant.
    expect(html).toContain('data-mansion-map="overlay"');
    expect(html).toContain('data-map-room-count="3"');
    // The toggle keeps the exact label "View Map" and shows the pressed state.
    expect(html).toMatch(/<button[^>]*data-map-toggle="true"[^>]*data-map-open="true"[^>]*aria-pressed="true"[^>]*>[\s\S]*?View Map<\/button>/);
    // Legend: one row per player with the room they are currently in.
    expect(html).toContain('data-legend-seat="0"');
    expect(html).toContain('data-legend-seat="1"');
    expect(html).toContain('Alice');
    expect(html).toContain('Bob');
    expect(html).toContain('map-legend-dot map-legend-me');
    expect(html).toMatch(/data-legend-seat="0"[\s\S]*?map-legend-room">[^<]+</);
    expect(html).toMatch(/data-legend-seat="1"[\s\S]*?map-legend-room">[^<]+</);
  });
});

describe('View Map toggle in the action bar', () => {
  function startedState(): GameState {
    return startTurn(
      setup(
        { seed: 11, players: [{ name: 'Me', controller: 'human' }, { name: 'Bot', controller: 'bot' }] },
        PREMIER_CARDS,
        FIRST_TIMER_PILES,
      ),
    );
  }

  it('renders the View Map toggle when onToggleMap is provided, alongside the Log button', () => {
    const html = renderToStaticMarkup(
      <ActionBar state={startedState()} seat={0} onAction={() => {}} onOpenLog={() => {}} logOpen={false} onToggleMap={() => {}} mapOpen={false} />,
    );
    expect(html).toContain('data-map-toggle');
    expect(html).toContain('data-map-open="false"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toMatch(/<button[^>]*data-map-toggle="true"[^>]*>[\s\S]*?View Map<\/button>/);
    expect(html).toContain('data-log-button');
    // Map toggle sits next to the Log button in the stats row actions.
    expect(html.indexOf('data-map-toggle')).toBeLessThan(html.indexOf('data-log-button'));
  });

  it('has no map toggle without onToggleMap, and yields it to the overlay while the map is open', () => {
    const state = startedState();
    const without = renderToStaticMarkup(<ActionBar state={state} seat={0} onAction={() => {}} />);
    expect(without).not.toContain('data-map-toggle');
    expect(without).not.toContain('View Map');
    const open = renderToStaticMarkup(
      <ActionBar state={state} seat={0} onAction={() => {}} onOpenLog={() => {}} logOpen={false} onToggleMap={() => {}} mapOpen />,
    );
    // While the overlay is up it owns the pressed "View Map" toggle; the dock
    // does not render a second, unreachable copy underneath.
    expect(open).not.toContain('data-map-toggle');
    expect(open).not.toContain('View Map');
    expect(open).toContain('data-log-button');
  });
});
