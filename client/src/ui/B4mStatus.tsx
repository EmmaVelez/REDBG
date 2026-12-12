import type { JSX } from 'react';
import type { GameState, Action } from '@re/game-core';
import { CardView } from './CardView';
import { HoverCard } from './HoverCard';
import { defForInstance } from './cards';

/**
 * Back For More status strip: the Co-Op Round / safe-Round state, the Countdown
 * Area, the active Location (with its counters), Civilian tokens and the split
 * Mansion phase — or, in Mercenary Mode, the shared turn pool and each Team's
 * Combo Pile / score.
 *
 * Everything shown here is public table information (the Countdown Area and
 * Combo Piles are face up); face-down cards only ever render their count.
 */

const PHASE_LABELS: Readonly<Record<string, string>> = {
  partA: 'Mansion Part A',
  locationB: 'Location B ahead',
  partB: 'Mansion Part B',
  finalBattle: 'Final Battle',
};

const COUNTER_LABELS: Readonly<Record<string, string>> = {
  flood: 'Flood',
  corrupted: 'Corrupted',
};

function counterLabel(key: string): string {
  return COUNTER_LABELS[key] ?? `${key.charAt(0).toUpperCase()}${key.slice(1)}`;
}

export interface B4mStatusProps {
  readonly state: GameState;
  readonly mySeat: number;
  readonly onAction: (action: Action) => void;
  readonly disabled?: boolean;
}

/**
 * LO-002 Edonia - Mountain: the free once-per-Round Resource Pile shuffle.
 * Returns the eligible pile ids (empty when the action is not legal right now).
 * Kept pure so the same rule can be unit-tested without a DOM.
 */
export function b4mShufflePileIds(state: GameState, mySeat: number, disabled = false): readonly string[] {
  const round = state.b4mRound;
  if (disabled || state.phase !== 'main' || state.activeSeat !== mySeat) return [];
  if (round === undefined || state.b4mActiveLocation?.cardId !== 'b4m-lo-002') return [];
  if (state.b4mPileShuffledRound === round.number) return [];
  return Object.values(state.marketPiles)
    .filter(p => p.cards.length >= 2)
    .map(p => p.pileId);
}

export function B4mStatus({ state, mySeat, onAction, disabled = false }: B4mStatusProps): JSX.Element | null {
  const round = state.b4mRound;
  const mansion = state.b4mMansion;
  const mercenary = state.b4mMercenary;
  if (round === undefined && mansion === undefined && mercenary === undefined) return null;

  const seatName = (seat: number): string => state.seats[seat]?.name ?? `Seat ${seat + 1}`;

  const countdown = state.b4mCountdown ?? [];
  const activeLocation = state.b4mActiveLocation;
  const activeLocationDef = activeLocation !== undefined ? defForInstance(state, activeLocation.instanceId) : null;
  const civilians = state.b4mCivilians ?? [];

  // LO-002 Edonia - Mountain: once per Round a Player may shuffle a Resource
  // Pile. Mirrors the validator so the button only appears when it is legal.
  const shufflePiles = b4mShufflePileIds(state, mySeat, disabled)
    .map(pileId => state.marketPiles[pileId])
    .filter((pile): pile is NonNullable<typeof pile> => pile !== undefined);

  return (
    <div className="board-b4m" data-testid="b4m-status">
      {mercenary !== undefined && (
        <div className="b4m-mercenary">
          <div className="b4m-header">
            <h2 className="board-section-title">Mercenary Mode</h2>
            <span className="b4m-chip" title={mercenary.mode === 'premier' ? 'Premier Mercenary: 15 turns; one is spent after every Team has acted' : 'Shared turn pool (7 per Player, or 15 solo)'}>
              Turns left: {mercenary.turnsRemaining}
              <span className="b4m-chip-muted"> / {mercenary.initialTurns}</span>
            </span>
            {mercenary.bonusTurns > 0 && (
              <span className="b4m-chip b4m-chip-bonus">Time Bonus: +{mercenary.bonusTurns}</span>
            )}
          </div>
          <div className="b4m-teams">
            {mercenary.teams.map((team, i) => (
              <div key={i} className="b4m-team" data-testid={`b4m-team-${i}`}>
                <div className="b4m-team-head">
                  <strong>
                    {team.seats.length > 1 ? 'Team' : 'Solo'} {i + 1}
                    <span className="b4m-chip-muted"> — {team.seats.map(seatName).join(' & ')}</span>
                  </strong>
                  <span className="b4m-chip b4m-chip-score" title={mercenary.mode === 'premier' ? 'Printed Decorations × Infected (Combo Bonuses add +1 each)' : 'Σ printed Decorations × cards scored'}>
                    Score: {team.score}
                  </span>
                </div>
                <div className={`b4m-team-combo${team.defeatedThisRound ? ' b4m-team-combo-active' : ''}`}>
                  <span className="b4m-chip">
                    Combo Pile: {team.comboPile.length}
                  </span>
                  <span className="b4m-chip b4m-chip-muted">
                    {team.defeatedThisRound ? 'Killed this Round' : 'No kill yet this Round'}
                  </span>
                </div>
                {team.comboPile.length > 0 && (
                  <div className="b4m-combo-cards">
                    {team.comboPile.map(id => {
                      const def = defForInstance(state, id);
                      return def === null ? null : (
                        <HoverCard key={id} def={def}>
                          <CardView def={def} compact artOnly />
                        </HoverCard>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {(mercenary === undefined && (round !== undefined || mansion !== undefined)) && (
        <div className="b4m-coop">
          <div className="b4m-header">
            <h2 className="board-section-title">Back For More</h2>
            {round !== undefined && (
              <>
                <span className="b4m-chip">Round {round.number}</span>
                <span className={`b4m-chip ${round.number <= round.safeRounds ? 'b4m-chip-safe' : 'b4m-chip-alert'}`}>
                  {round.number <= round.safeRounds
                    ? `Safe Round — Explore optional (${round.safeRounds - round.number + 1} left)`
                    : 'Explore required'}
                </span>
              </>
            )}
            {mansion !== undefined && (
              <span className={`b4m-chip ${mansion.phase === 'finalBattle' ? 'b4m-chip-alert' : ''}`}>
                {PHASE_LABELS[mansion.phase] ?? mansion.phase}
              </span>
            )}
            {mansion !== undefined && mansion.side.length > 0 && (
              <span className="b4m-chip b4m-chip-muted" title="Side cards waiting to enter the Mansion">
                Side: {mansion.side.length}
              </span>
            )}
            {round !== undefined && round.exploredThisTurn.length > 0 && (
              <span className="b4m-chip b4m-chip-muted">
                Explored: {round.exploredThisTurn.map(seatName).join(', ')}
              </span>
            )}
          </div>

          <div className="b4m-body">
            <div className="b4m-section">
              <div className="b4m-section-title">Countdown Area</div>
              {countdown.length === 0 ? (
                <span className="b4m-empty">empty</span>
              ) : (
                <div className="b4m-countdown-row">
                  {countdown.map(entry => {
                    const def = defForInstance(state, entry.instanceId);
                    if (def === null) return null;
                    return (
                      <div
                        key={entry.instanceId}
                        className={`b4m-countdown-tile${entry.revealed ? ' b4m-countdown-revealed' : ''}`}
                        data-testid={`b4m-countdown-${entry.instanceId}`}
                      >
                        <HoverCard def={def}>
                          <CardView def={def} compact artOnly />
                        </HoverCard>
                        <span className="b4m-counter-badge" title="Time Counters">
                          {entry.timeCounters}
                        </span>
                        {entry.damage > 0 && (
                          <span className="b4m-damage-badge" title="Damage marked on this card">
                            {entry.damage}
                          </span>
                        )}
                        {entry.revealed && <span className="b4m-revealed-badge">fighting</span>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="b4m-section">
              <div className="b4m-section-title">Location</div>
              <div className="b4m-location-row">
                {activeLocation !== undefined && activeLocationDef !== null && (
                  <div className="b4m-location-tile" data-testid="b4m-active-location">
                    <HoverCard def={activeLocationDef}>
                      <CardView def={activeLocationDef} compact artOnly />
                    </HoverCard>
                    <span className="b4m-location-name">{activeLocationDef.name}</span>
                    {Object.entries(activeLocation.counters).filter(([, n]) => n > 0).map(([key, n]) => (
                      <span key={key} className="b4m-counter-badge b4m-counter-location" title={`${counterLabel(key)} Counters`}>
                        {n} {counterLabel(key)}
                      </span>
                    ))}
                  </div>
                )}
                {mansion !== undefined && mansion.locationB !== undefined && (
                  <div className="b4m-location-tile b4m-location-facedown" title="Location B is revealed when the Mansion reaches it">
                    <img src="/mansion-deck.svg" alt="Face-down Location B" />
                    <span className="b4m-location-name">Location B</span>
                  </div>
                )}
              </div>

              {civilians.length > 0 && (
                <div className="b4m-civilians">
                  {civilians.map((civ, i) => (
                    <span
                      key={i}
                      className={`b4m-chip b4m-civilian${civ.rescued ? ' b4m-civilian-rescued' : ''}`}
                      title={civ.rescued ? 'Rescued Civilian' : 'Civilian in danger'}
                    >
                      Civilian {i + 1}: {civ.hp} HP{civ.rescued ? ' — rescued' : ''}
                    </span>
                  ))}
                </div>
              )}

              {shufflePiles.length > 0 && (
                <div className="b4m-shuffle">
                  <span className="b4m-section-title">Shuffle a Resource Pile (free, once per Round)</span>
                  <div className="b4m-shuffle-buttons">
                    {shufflePiles.map(pile => {
                      const topDef = defForInstance(state, pile.cards[0] ?? '');
                      return (
                        <button
                          key={pile.pileId}
                          type="button"
                          className="btn btn-small"
                          title={`Shuffle the ${topDef?.name ?? pile.pileId} pile`}
                          onClick={() => onAction({ type: 'b4mShufflePile', seat: mySeat, pileId: pile.pileId })}
                        >
                          Shuffle {topDef?.name ?? pile.pileId}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}