import { useMemo } from 'react';
import type { CSSProperties, JSX } from 'react';
import type { GameState } from '@re/game-core';
import {
  buildFloorMap,
  floorStyle,
  mapSeatColor,
  occupantInControl,
  roomDisplayLabel,
  roomOutlinePoints,
} from './mansionFloorPlan';
import type { FloorMap, FloorVisuals, MapDoor, MapRoom, MapSegment, MapStairs } from './mansionFloorPlan';

/**
 * The persistent mansion map.
 *
 * Rendered twice by App:
 *  - `variant="background"` — a fixed, non-interactive layer behind the board
 *    (always on while the map toggle is off);
 *  - inside `MansionMapOverlay` — the full-screen view brought to the top by
 *    the "View Map" toggle.
 *
 * Everything drawn comes from `buildFloorMap(state)`: green rooms with pale
 * outlines, yellow doors and hatched stairs. Rooms where players currently
 * stand are filled with the icon colour of the player in charge there — the
 * occupant with the highest Decorations when several share a room — and carry
 * a numbered seat marker for every player present.
 *
 * Multi-floor stacking: floors are drawn lowest-first so the highest floor is
 * painted last (on top) at full brightness; every floor beneath it gets darker
 * and more translucent via `floorStyle`. Occupied rooms are drawn in a
 * brighter sub-layer of their own floor, so characters stay noticeable on any
 * floor, capped below the brightness of the highest floor. Seat markers are
 * drawn after every floor so they are always visible on top.
 */

export interface MansionMapProps {
  readonly state: GameState;
  readonly seatNames?: readonly string[];
  readonly mySeat?: number;
  readonly variant?: 'background' | 'overlay';
  /** Pre-built map (the overlay builds it once and shares it with its legend). */
  readonly map?: FloorMap;
}

const MAP_PADDING = 1.5;

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function roomPath(room: MapRoom): string {
  return roomOutlinePoints(room)
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x} ${y}`)
    .join(' ') + ' Z';
}

function PartitionLine({ seg }: { seg: MapSegment }): JSX.Element {
  return (
    <line
      className="map-partition"
      x1={seg.x1}
      y1={seg.y1}
      x2={seg.x2}
      y2={seg.y2}
      vectorEffect="non-scaling-stroke"
    />
  );
}

function StairsShape({ stairs }: { stairs: MapStairs }): JSX.Element {
  const steps = 6;
  const lines: JSX.Element[] = [];
  for (let i = 1; i < steps; i++) {
    if (stairs.dir === 'v') {
      const y = round3(stairs.y + (stairs.h * i) / steps);
      lines.push(
        <line key={i} x1={stairs.x} y1={y} x2={round3(stairs.x + stairs.w)} y2={y} vectorEffect="non-scaling-stroke" />,
      );
    } else {
      const x = round3(stairs.x + (stairs.w * i) / steps);
      lines.push(
        <line key={i} x1={x} y1={stairs.y} x2={x} y2={round3(stairs.y + stairs.h)} vectorEffect="non-scaling-stroke" />,
      );
    }
  }
  return (
    <g className="map-stairs" data-map-stairs={stairs.dir}>
      <rect
        className="map-stairs-box"
        x={stairs.x}
        y={stairs.y}
        width={stairs.w}
        height={stairs.h}
        vectorEffect="non-scaling-stroke"
      />
      {lines}
    </g>
  );
}

function floorRenderStyle(visuals: FloorVisuals): CSSProperties {
  return { opacity: visuals.opacity, filter: `brightness(${visuals.brightness})` };
}

function DoorShape({ door }: { door: MapDoor }): JSX.Element {
  const vertical = door.orientation === 'v';
  const w = vertical ? 0.42 : 1.0;
  const h = vertical ? 1.0 : 0.42;
  return (
    <rect
      className="map-door"
      data-door-id={door.id}
      data-door-orientation={door.orientation}
      x={round3(door.x - w / 2)}
      y={round3(door.y - h / 2)}
      width={w}
      height={h}
      vectorEffect="non-scaling-stroke"
    />
  );
}

export function MansionMap({
  state,
  seatNames = [],
  mySeat = -1,
  variant = 'background',
  map: mapProp,
}: MansionMapProps): JSX.Element {
  const built = useMemo(
    () => buildFloorMap(state),
    [state.seed, state.log, state.seats.length],
  );
  const map = mapProp ?? built;
  const pad = MAP_PADDING;
  const vbX = round3(map.bounds.minX - pad);
  const vbY = round3(map.bounds.minY - pad);
  const vbW = round3(map.bounds.maxX - map.bounds.minX + pad * 2);
  const vbH = round3(map.bounds.maxY - map.bounds.minY + pad * 2);
  const isBackground = variant === 'background';
  const occupiedSet = new Set(map.occupied);
  const decorations = state.seats.map(s => s.decorations ?? 0);
  const seatsByRoom = new Map<number, number[]>();
  map.seats.forEach((roomId, seat) => {
    const list = seatsByRoom.get(roomId);
    if (list === undefined) seatsByRoom.set(roomId, [seat]);
    else list.push(seat);
  });
  const topFloor = map.floors[map.floors.length - 1] ?? 0;

  const renderRoom = (room: MapRoom): JSX.Element => {
    const occupied = occupiedSet.has(room.id);
    // Occupied rooms take the icon colour of the player with the highest
    // Decorations in the room (ties: lowest seat index). Empty rooms stay green.
    const owner = occupied ? occupantInControl(map, decorations, room.id) : null;
    const tint = owner !== null ? mapSeatColor(owner) : undefined;
    const d = roomPath(room);
    return (
      <g
        key={room.id}
        className={`map-room map-room-${room.kind}${occupied ? ' map-room-occupied' : ''}`}
        data-room-id={room.id}
        data-room-kind={room.kind}
        data-room-occupied={occupied ? 'true' : 'false'}
        data-room-owner={owner !== null ? String(owner) : 'none'}
        data-room-floor={room.floor}
      >
        <path
          d={d}
          className="map-room-fill"
          style={tint !== undefined ? { fill: tint } : undefined}
          vectorEffect="non-scaling-stroke"
        />
        {room.inner !== undefined && (
          <rect
            className="map-partition"
            x={room.inner.x}
            y={room.inner.y}
            width={room.inner.w}
            height={room.inner.h}
            vectorEffect="non-scaling-stroke"
          />
        )}
        {room.partitions.map((seg, i) => (
          <PartitionLine key={i} seg={seg} />
        ))}
        {room.stairs !== undefined && <StairsShape stairs={room.stairs} />}
        {occupied && (
          <path
            d={d}
            className="map-room-highlight"
            style={tint !== undefined ? { stroke: tint, filter: `drop-shadow(0 0 4px ${tint})` } : undefined}
            vectorEffect="non-scaling-stroke"
          />
        )}
      </g>
    );
  };

  return (
    <svg
      className={`mansion-map-svg mansion-map-${variant}`}
      viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
      preserveAspectRatio="xMidYMid meet"
      data-mansion-map={variant}
      data-map-room-count={map.rooms.length}
      data-map-floor-count={map.floors.length}
      {...(isBackground
        ? { 'aria-hidden': true, focusable: false }
        : { role: 'img', 'aria-label': 'Mansion map' })}
    >
      {/* Floors are rendered lowest first so the highest floor paints last (on top). */}
      <g className="map-floors">
        {map.floors.map(floor => {
          const rank = topFloor - floor;
          const baseStyle = floorRenderStyle(floorStyle(rank, false));
          const occupiedStyle = floorRenderStyle(floorStyle(rank, true));
          const floorRooms = map.rooms.filter(r => r.floor === floor);
          const emptyRooms = floorRooms.filter(r => !occupiedSet.has(r.id));
          const occupiedRooms = floorRooms.filter(r => occupiedSet.has(r.id));
          const floorDoors = map.doors.filter(d => d.floor === floor);
          return (
            <g
              key={floor}
              className="map-floor"
              data-floor={floor}
              data-floor-rank={rank}
              data-floor-top={rank === 0 ? 'true' : 'false'}
            >
              <g className="map-floor-base" style={baseStyle}>
                {emptyRooms.map(renderRoom)}
              </g>
              <g className="map-floor-occupied" style={occupiedStyle}>
                {occupiedRooms.map(renderRoom)}
              </g>
              <g className="map-floor-doors" style={baseStyle}>
                {floorDoors.map(door => (
                  <DoorShape key={door.id} door={door} />
                ))}
              </g>
            </g>
          );
        })}
      </g>
      <g className="map-players">
        {map.seats.map((roomId, seat) => {
          const room = map.rooms.find(r => r.id === roomId);
          if (room === undefined) return null;
          const roomSeats = seatsByRoom.get(roomId) ?? [seat];
          const index = Math.max(0, roomSeats.indexOf(seat));
          const spacing = 0.95;
          const cx = round3(room.x + room.w / 2 + (index - (roomSeats.length - 1) / 2) * spacing);
          const cy = round3(room.y + room.h / 2);
          const name = seatNames[seat] ?? `Player ${seat + 1}`;
          const dead = state.seats[seat]?.dead === true;
          return (
            <g
              key={seat}
              className={`map-player-marker${seat === mySeat ? ' map-player-me' : ''}${dead ? ' map-player-dead' : ''}`}
              data-player-seat={seat}
              data-player-room={roomId}
            >
              <title>{`${name} — ${roomDisplayLabel(map, roomId)}`}</title>
              <circle cx={cx} cy={cy} r={0.55} fill={mapSeatColor(seat)} />
              <text
                x={cx}
                y={cy}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={0.68}
                fontWeight={800}
                fill="#0a0d0a"
              >
                {seat + 1}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}

export interface MansionMapOverlayProps {
  readonly state: GameState;
  readonly seatNames: readonly string[];
  readonly mySeat?: number;
  /** Toggle the map back off (the in-overlay "View Map" toggle). */
  readonly onClose: () => void;
}

/**
 * Full-screen map view: the "View Map" toggle lifts the persistent map to the
 * top of the game UI. The toggle lives in the overlay header (pressed state)
 * so it is always reachable while the map is up.
 */
export function MansionMapOverlay({ state, seatNames, mySeat = -1, onClose }: MansionMapOverlayProps): JSX.Element {
  const map = useMemo(
    () => buildFloorMap(state),
    [state.seed, state.log, state.seats.length],
  );
  return (
    <div className="map-overlay" data-map-overlay role="dialog" aria-label="Mansion map">
      <div className="map-overlay-panel">
        <div className="map-overlay-header">
          <span className="map-overlay-title">Mansion Map</span>
          <ul className="map-legend" aria-label="Player locations">
            {map.seats.map((roomId, seat) => (
              <li key={seat} className="map-legend-item" data-legend-seat={seat}>
                <span
                  className={`map-legend-dot${seat === mySeat ? ' map-legend-me' : ''}`}
                  style={{ background: mapSeatColor(seat) }}
                />
                <span className="map-legend-name">{seatNames[seat] ?? `Player ${seat + 1}`}</span>
                <span className="map-legend-room">{roomDisplayLabel(map, roomId)}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="map-toggle map-toggle-on"
            data-map-toggle
            data-map-open="true"
            aria-pressed={true}
            onClick={onClose}
            title="Hide the map"
          >
            <span aria-hidden="true">🗺 </span>View Map
          </button>
        </div>
        <div className="map-overlay-canvas">
          <MansionMap state={state} seatNames={seatNames} mySeat={mySeat} variant="overlay" map={map} />
        </div>
      </div>
    </div>
  );
}
