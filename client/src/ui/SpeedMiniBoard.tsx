import { useState, type JSX } from 'react';
import type { Action, CardDef, GameState } from '@re/game-core';
import { canAttack, canMulligan, canReload, speedScore, defeatedDecorations } from '@re/game-core';
import { CardView } from './CardView';

/**
 * Speed Mini-Game board (RE5 Mercenaries Game Mode 3, rulebook pp.33-35).
 *
 * A self-contained 2-player race rendered straight from `state.speedMini` — the
 * main seats/cards/mansion are unused stubs. Either seat may act at any time
 * (R2); the wrapper alternates `activeSeat` purely to drive the server's bot
 * stepping and the pass-and-play device hand-off, so this board does NOT gate on
 * activeSeat. `disabled` carries the game-over / pass-pending locks from App.
 *
 * Interaction: pick a revealed Infected (target stack), toggle 1-2 Weapons and
 * any Ammo from your Hand, then Defeat. Reload and Mulligan are one-click. The
 * engine's canAttack/canReload/canMulligan gate every button, so an illegal
 * combination simply stays disabled.
 */

export interface SpeedMiniBoardProps {
  readonly state: GameState;
  readonly mySeat: number;
  readonly seatNames: readonly string[];
  readonly onAction: (a: Action) => void;
  readonly disabled?: boolean;
}

export function SpeedMiniBoard({ state, mySeat, seatNames, onAction, disabled = false }: SpeedMiniBoardProps): JSX.Element {
  const speed = state.speedMini;
  const [target, setTarget] = useState<0 | 1 | null>(null);
  const [weapons, setWeapons] = useState<readonly string[]>([]);
  const [ammo, setAmmo] = useState<readonly string[]>([]);

  if (speed === undefined) return <div className="speed-board" data-testid="speed-board">Speed Mini-Game unavailable.</div>;

  const defOf = (instanceId: string): CardDef | undefined => speed.cardDefs[speed.cards[instanceId] ?? ''];
  const nameOf = (seat: number): string => seatNames[seat] ?? `Player ${seat + 1}`;
  const me = mySeat === 0 || mySeat === 1 ? speed.players[mySeat] : undefined;
  const playing = speed.phase === 'playing';
  const locked = disabled || !playing || me === undefined;

  const clearSelection = (): void => { setTarget(null); setWeapons([]); setAmmo([]); };
  const send = (a: Action): void => { onAction(a); clearSelection(); };

  const toggleWeapon = (id: string): void => {
    setWeapons(prev => prev.includes(id) ? prev.filter(x => x !== id) : (prev.length < 2 ? [...prev, id] : prev));
  };
  const toggleAmmo = (id: string): void => {
    setAmmo(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const attackReady = target !== null && me !== undefined
    && canAttack(speed, mySeat, target, weapons, ammo);
  const reloadReady = me !== undefined && canReload(speed, mySeat);
  const mulliganReady = me !== undefined && canMulligan(speed, mySeat);

  const reqTotal = weapons.reduce((s, id) => s + (defOf(id)?.ammoReq ?? 0), 0);
  const paidTotal = ammo.reduce((s, id) => s + (defOf(id)?.bonuses?.ammo ?? 0), 0)
    + (me?.reloadActive ? 30 : 0);
  const dmgTotal = weapons.reduce((s, id) => s + (defOf(id)?.damage ?? 0), 0);

  const handWeapons = me?.hand.filter(id => defOf(id)?.type === 'weapon') ?? [];
  const handAmmo = me?.hand.filter(id => defOf(id)?.type === 'ammunition') ?? [];

  return (
    <div className="speed-board" data-testid="speed-board" data-phase={speed.phase}>
      <header className="speed-header">
        <h2>Speed Mini-Game</h2>
        <p className="speed-hint">
          Defeat the revealed Infected with 1–2 Weapons + enough Ammo from your Hand.
          Highest score wins when a player empties their cards or both Mansions run out.
        </p>
      </header>

      {/* Two shared Mansions: the face-up Infected + the face-down deck count. */}
      <section className="speed-stacks" data-testid="speed-stacks">
        {([0, 1] as const).map(stack => {
          const st = speed.stacks[stack];
          const revealedDef = st.revealed !== null ? defOf(st.revealed) : undefined;
          const selectable = !locked && st.revealed !== null;
          return (
            <button
              key={stack}
              type="button"
              className={`speed-stack${target === stack ? ' speed-stack-selected' : ''}`}
              data-testid={`speed-stack-${stack}`}
              data-selected={target === stack || undefined}
              disabled={!selectable}
              onClick={() => setTarget(stack)}
              title={revealedDef !== undefined ? `Target ${revealedDef.name}` : 'Empty Mansion'}
            >
              <span className="speed-stack-label">Mansion {stack + 1}</span>
              {revealedDef !== undefined
                ? <CardView def={revealedDef} compact hideCost />
                : <span className="speed-stack-empty">Empty</span>}
              <span className="speed-stack-count" data-testid={`speed-deck-${stack}`}>{st.deck.length} face-down</span>
            </button>
          );
        })}
      </section>

      {/* Public scoreboard for both players. */}
      <section className="speed-scores" data-testid="speed-scores">
        {([0, 1] as const).map(seat => {
          const p = speed.players[seat];
          return (
            <div key={seat} className={`speed-score${seat === mySeat ? ' speed-score-me' : ''}`} data-testid={`speed-score-${seat}`}>
              <span className="speed-score-name">{nameOf(seat)}{seat === mySeat ? ' (you)' : ''}</span>
              <span className="speed-score-value" data-testid={`speed-score-value-${seat}`}>{speedScore(speed, seat)}</span>
              <span className="speed-score-detail">
                {defeatedDecorations(speed, seat)}★ defeated · {p.reloadCounters} reloads · {p.hand.length + p.inventory.length} cards left
              </span>
            </div>
          );
        })}
      </section>

      {/* The viewer's own Hand (the only secret zone they may see). */}
      {me !== undefined && (
        <section className="speed-hand" data-testid="speed-hand">
          <div className="speed-hand-group">
            <span className="speed-hand-label">Weapons (pick 1–2)</span>
            <div className="speed-hand-cards">
              {handWeapons.length === 0 && <span className="speed-hand-empty">none</span>}
              {handWeapons.map(id => {
                const def = defOf(id);
                if (def === undefined) return null;
                const sel = weapons.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    className={`speed-card${sel ? ' speed-card-selected' : ''}`}
                    data-testid={`speed-weapon-${id}`}
                    data-selected={sel || undefined}
                    disabled={locked}
                    onClick={() => toggleWeapon(id)}
                    title={`${def.name} — ${def.damage ?? 0} dmg / ${def.ammoReq ?? 0} ammo`}
                  >
                    <CardView def={def} compact artOnly />
                  </button>
                );
              })}
            </div>
          </div>
          <div className="speed-hand-group">
            <span className="speed-hand-label">Ammo (pay the requirement)</span>
            <div className="speed-hand-cards">
              {handAmmo.length === 0 && <span className="speed-hand-empty">none</span>}
              {handAmmo.map(id => {
                const def = defOf(id);
                if (def === undefined) return null;
                const sel = ammo.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    className={`speed-card${sel ? ' speed-card-selected' : ''}`}
                    data-testid={`speed-ammo-${id}`}
                    data-selected={sel || undefined}
                    disabled={locked}
                    onClick={() => toggleAmmo(id)}
                    title={`${def.name} — +${def.bonuses?.ammo ?? 0} ammo`}
                  >
                    <CardView def={def} compact artOnly />
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Action bar. */}
      <footer className="speed-actions" data-testid="speed-actions">
        <span className="speed-readout" data-testid="speed-readout">
          {target === null ? 'Pick a target' : `Dmg ${dmgTotal} · Ammo ${paidTotal}/${reqTotal}${me?.reloadActive ? ' (+30 reload)' : ''}`}
        </span>
        <button
          type="button"
          className="speed-btn speed-btn-attack"
          data-testid="speed-attack"
          disabled={locked || !attackReady}
          onClick={() => target !== null && send({ type: 'speedAttack', seat: mySeat, targetStack: target, weapons, ammo })}
        >
          Defeat
        </button>
        <button
          type="button"
          className="speed-btn"
          data-testid="speed-reload"
          disabled={locked || !reloadReady}
          onClick={() => send({ type: 'speedReload', seat: mySeat })}
          title="Gain a Reload Counter: +30 Ammo on your next Weapon (−1★ at scoring)"
        >
          Reload
        </button>
        <button
          type="button"
          className="speed-btn"
          data-testid="speed-mulligan"
          disabled={locked || !mulliganReady}
          onClick={() => send({ type: 'speedMulligan', seat: mySeat })}
          title="Shuffle Hand + Discard into your Inventory and draw a new Hand"
        >
          Mulligan
        </button>
      </footer>

      {/* Recent mini-game log (public). */}
      <section className="speed-log" data-testid="speed-log">
        {speed.log.slice(-6).map((line, i) => <div key={i} className="speed-log-line">{line}</div>)}
      </section>
    </div>
  );
}
