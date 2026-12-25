import { Fragment, useEffect, useRef, useState } from 'react';
import type { JSX, ButtonHTMLAttributes } from 'react';
import type { Action, CardDef, GameState } from '@re/game-core';
import { enumerateLegalActions, isHeldWeaponDue, leaderAbilities } from '@re/game-core';
import type { ConnectionStatus } from '../net/ws';
import { ActionBarStats } from './ActionBarStats';
import { CharacterCards } from './CharacterCards';
import { Hand } from './Hand';
import { PlayerInfections } from './PlayerInfections';
import { SkillPanel } from './SkillPanel';
import { ZonePile } from './ZonePile';
import { playFromHand } from './playFromHand';
import { defForInstance } from './cards';
import {
  bestExploreCombo,
  evaluateExploreCombo,
  exploreCountOptions,
  exploreWeaponOptions,
  legalExplores,
  maxXAllocation,
  resolveExploreLeader,
  grantedExploresForSelection,
  toggleWeaponDouble,
} from './explorePicker';
import { optionLabel } from './promptLabels';
import { HoverCard } from './HoverCard';

/** Action types the rest of the UI already exposes (Hand / Board / SkillPanel /
 *  ActionBar). Any OTHER legal action is rendered as a generic button in the
 *  ActionBar so no legal action is ever unreachable — currently Outbreak
 *  `attack` and Alliance `attachToPartner`. */
const UI_HANDLED_ACTION_TYPES = new Set<Action['type']>([
  'playActionCard', 'playItem', 'playAmmo', 'explore', 'attack', 'buy',
  'useCharacterAbility', 'useWeaponAbility', 'moveXp', 'useSkill',
  'removeAttachedItem', 'endTurn', 'chooseOption',
  // Alliance attach: humans get ONE guided `attachToPartnerStart` button that
  // raises the card/slot prompts; the direct per-card actions stay bot-only.
  'attachToPartner',
]);

/** Prompt kinds whose options are Skill cards being drafted. The choice row is
 *  wrapped in a HoverCard so the player can read the whole card before picks. */
const SKILL_DRAFT_KINDS = new Set(['skillDraftPick', 'skillDraftKeep']);

/** The four colour variants of the one action button. Shape, size and type are
 *  identical across them — only colour carries meaning (see styles.css M7). */
type ActionButtonVariant = 'primary' | 'secondary' | 'ghost' | 'terminal';

interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ActionButtonVariant;
}

/** The single button component for every in-game action. Previously each kind
 *  of action had its own class (`.explore-button`, `.ability-button`,
 *  `.action-end-turn`, …) with its own radius, padding and font size; they now
 *  share one scale and differ only by variant colour. */
function ActionButton({ variant = 'secondary', className, ...rest }: ActionButtonProps): JSX.Element {
  const classes = `action-btn action-btn-${variant}${className === undefined ? '' : ` ${className}`}`;
  return <button type="button" className={classes} {...rest} />;
}

/** The turn a click landed on, so End Turn's red acknowledgement can be
 *  scoped to exactly that turn. */
export interface TurnMarker {
  readonly turnNumber: number;
  readonly activeSeat: number;
}

/**
 * End Turn turns red the moment it is clicked and stays red until the NEXT
 * turn begins. The feedback is scoped to the clicked turn's number + active
 * seat rather than a plain boolean: an end-of-turn prompt holds both values,
 * so the red survives the prompt, while the `advanceTurn` bump that starts
 * the next turn clears it.
 */
export function isEndTurnPending(
  clicked: TurnMarker | null,
  state: Pick<GameState, 'turnNumber' | 'activeSeat'>,
): boolean {
  return clicked !== null
    && clicked.turnNumber === state.turnNumber
    && clicked.activeSeat === state.activeSeat;
}

/** 1-based slot a revealed location occupies in the location area, or undefined
 *  when the instance is not on the table. The ActionBar's generic "Other
 *  actions" buttons are labelled with it so `USE LOC:2` names the exact room. */
function locationSlotIndex(state: GameState, instanceId: string): number | undefined {
  const idx = (state.locations ?? []).findIndex(l => l.instanceId === instanceId);
  return idx >= 0 ? idx + 1 : undefined;
}

/**
 * M4-T07: ActionBar — turn-level controls derived from the engine's own
 * legal-action enumeration (the server validates anything we dispatch, so
 * this is a convenience layer, not an authority).
 *
 * - End Turn, when legal
 * - Explore, when at least one explore action is legal. The player can fire
 *   the fullest legal combo in one click, or open the picker to choose which
 *   weapons to use — including weapons an ability lets them use again this
 *   turn (Leon L2 pistols), which sit in the play area.
 * - Prompt resolution (chooseOption) when a prompt awaits this seat
 * - Card-level play/buy remain click-driven (Hand / Board market piles)
 *
 * Layout: one dock, three bands — stats (band 1), identity (band 2), controls
 * (band 3). The controls band used to be `position: fixed` floating above the
 * dock; it is a normal band now so every control shares one surface.
 */

export interface ActionBarProps {
  readonly state: GameState;
  readonly seat: number;
  readonly onAction: (action: Action) => void;
  /** Disable all controls (e.g. not my turn / game over). */
  readonly disabled?: boolean;
  /** Last server rejection/error — surfaced as a toast so it is visible even
   *  when the game log sidebar is closed. */
  readonly lastError?: string | null;
  /** When provided, render a Log button that calls this (opens the log sidebar). */
  readonly onOpenLog?: () => void;
  /** Whether the log sidebar is currently open (button shows active state). */
  readonly logOpen?: boolean;
  /** When provided, render the "View Map" toggle that lifts the mansion map to the top. */
  readonly onToggleMap?: () => void;
  /** Whether the map overlay is currently open (the overlay owns the pressed toggle then). */
  readonly mapOpen?: boolean;
  /** Connection status, shown in the dock's lower-right corner. */
  readonly status?: ConnectionStatus;
  /** Room code, shown beside the status (null/undefined in pass-and-play). */
  readonly roomCode?: string | null;
  /** Force the decision card away — set while a full-screen overlay (mansion
   *  reveal, you died) is showing, because those carry their own prompts. */
  readonly cardHidden?: boolean;
  /** YOU DIED overlay is up for this seat — hold the character-card flip
   *  until it resolves. */
  readonly overlayOpen?: boolean;
}

export function ActionBar({ state, seat, onAction, disabled = false, lastError, onOpenLog, logOpen = false, onToggleMap, mapOpen = false, status, roomCode = null, cardHidden = false, overlayOpen = false }: ActionBarProps): JSX.Element {
  const legal = enumerateLegalActions(state, seat);
  const canEndTurn = legal.some(a => a.type === 'endTurn' && a.seat === seat);
  // Red until the next turn begins: remember which turn End Turn was clicked
  // on and compare it with the live state (see isEndTurnPending).
  const [endTurnClicked, setEndTurnClicked] = useState<TurnMarker | null>(null);
  const endTurnPending = isEndTurnPending(endTurnClicked, state);
  const explores = legalExplores(state, seat);
  // Every prompt awaiting this seat, in queue order — chained prompts (a
  // resolver that raises the next step) must all be visible, not just the first.
  const prompts = state.prompts.filter(p => p.seat === seat);
  const prompt = prompts[0];

  // Alliance Partner Modification: who leads (takes the damage on a failed
  // explore). Defaults to the Main character. Declared before the picker
  // helpers below because the preview must price the LEADING character's
  // abilities, not the Main's.
  const [leader, setLeader] = useState<'main' | 'partner'>('main');
  // A dead Partner cannot lead. The leader toggle disappears when the Partner
  // dies, but this state survives the death — without the fallback below every
  // later explore would still be priced with the (now empty) Partner abilities
  // and sent as `leader: 'partner'`, which validate rejects with
  // "explore: no partner". The Main character takes over automatically.
  const hasPartner = state.seats[seat]?.partnerInstanceId !== undefined;
  const effectiveLeader = resolveExploreLeader(state, seat, leader);
  useEffect(() => {
    if (!hasPartner) setLeader('main');
  }, [hasPartner]);
  // A Main who cannot use Weapons can never lead (cu-006 Ashley): show the
  // Partner as the active toggle instead of a dead Main button. A Partner who
  // cannot use Weapons (FCH-008 Sherry) is locked out the same way.
  const mainCannotUseWeapons = leaderAbilities(state, seat, 'main').some(a => a.kind === 'cannotUseWeapons');
  const partnerCannotUseWeapons = hasPartner &&
    leaderAbilities(state, seat, 'partner').some(a => a.kind === 'cannotUseWeapons');
  useEffect(() => {
    if (hasPartner && mainCannotUseWeapons && !partnerCannotUseWeapons) setLeader('partner');
  }, [hasPartner, mainCannotUseWeapons, partnerCannotUseWeapons]);
  useEffect(() => {
    if (partnerCannotUseWeapons) setLeader('main');
  }, [partnerCannotUseWeapons]);

  // Weapons usable in an explore: hand weapons plus any play-area weapon an
  // ability lets this seat use again (Leon L2 pistolsTwicePerTurn).
  const weaponOptions = exploreWeaponOptions(state, seat, effectiveLeader);
  // Versus has no Explore, so the default weapon selection must come from the
  // Attack combos the engine enumerates for this seat.
  const best = bestExploreCombo(
    state,
    seat,
    effectiveLeader,
    explores.length > 0 && prompt === undefined ? 'explore' : 'attack',
  );

  const [selected, setSelected] = useState<readonly string[]>(() => best ?? []);
  // X-ammo weapons (Gatling Gun et al.): how much of the turn's Ammo the player
  // allocates to each. That amount IS the weapon's damage and its cost.
  const [ammoByWeapon, setAmmoByWeapon] = useState<Readonly<Record<string, number>>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const handScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollHand = (direction: -1 | 1): void => {
    handScrollRef.current?.scrollBy({ left: direction * 200, behavior: 'smooth' });
  };
  // Multi-explore: how many of the seat's remaining Explores this action spends.
  const [exploreCount, setExploreCount] = useState(1);

  // Re-pick the default combo when the available weapons change (an explore
  // moves a weapon to the play area; end of turn clears it) or when the best
  // combo itself changes (ammo spent). The player's manual edits survive any
  // state change that leaves both untouched.
  const availableKey = weaponOptions.map(o => o.instanceId).join(',');
  const bestKey = best === null ? '' : [...best].sort().join(',');
  useEffect(() => {
    setSelected(best ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableKey, bestKey]);

  // Keep the X-ammo allocations in step with the selection: a newly selected
  // X weapon defaults to the most it can afford (the card's old "spend it all"
  // behaviour), one that leaves the selection is dropped, and an allocation
  // that has become unaffordable is clamped. A value the player chose is kept.
  useEffect(() => {
    setAmmoByWeapon(prev => {
      const next: Record<string, number> = {};
      for (const id of new Set(selected)) {
        const def = defForInstance(state, id);
        if (def?.xAmmo !== true) continue;
        const room = maxXAllocation(state, seat, id, selected, effectiveLeader, next);
        next[id] = prev[id] === undefined ? room : Math.min(prev[id] ?? 0, room);
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, state, seat, effectiveLeader]);

  const canExplore = explores.length > 0 && prompt === undefined;
  const combo = evaluateExploreCombo(state, seat, selected, exploreCount, effectiveLeader, ammoByWeapon, canExplore ? 'explore' : 'attack');
  // X-ammo weapons in the current selection (deduped — a doubled use is still
  // one allocator, and its allocation applies to every use).
  const selectedXWeapons = weaponOptions.filter(o => o.xAmmo && selected.includes(o.instanceId));
  // Outbreak: legal attack targets. The attack resolves with the SAME weapon
  // selection as an explore (or, for an Infected attacker, the selected
  // Infection cards treated as Weapons), so one picker drives both actions.
  const attackTargets = [...new Set(
    legal
      .filter((a): a is Extract<Action, { type: 'attack' }> => a.type === 'attack' && a.seat === seat)
      .map(a => a.targetSeat),
  )].sort((a, b) => a - b);
  const infectedAttacker = state.seats[seat]?.isInfectedCharacter === true;
  const infectionOptions = infectedAttacker
    ? (state.seats[seat]?.hand ?? []).filter(id => state.cards[id]?.cardId.startsWith('in-'))
    : [];
  const [selectedInfections, setSelectedInfections] = useState<readonly string[]>(() => infectionOptions);
  const infectionKey = infectionOptions.join(',');
  useEffect(() => {
    // All eligible Infection cards are selected by default: one attack plays
    // every Infection card in hand at once.
    setSelectedInfections(infectionOptions);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [infectionKey]);
  const canAttack = attackTargets.length > 0 && prompt === undefined;
  // The weapon picker drives BOTH Explore and a non-Infected Attack (Versus
  // has no Explore, so it must still be openable from the Attack buttons).
  const canPickWeapons = canExplore || (canAttack && !infectedAttacker);
  const toggleInfection = (instanceId: string): void => {
    setSelectedInfections(prev => (prev.includes(instanceId)
      ? prev.filter(id => id !== instanceId)
      : [...prev, instanceId]));
  };
  const exploreCounts = exploreCountOptions(state, seat, selected);
  // Explores the selected weapons grant this turn (Pump-Action Shotgun et al.) —
  // they can be spent in THIS explore (revealing that many cards at once) or
  // saved for a later, separate explore.
  const grantedExplores = grantedExploresForSelection(state, selected);
  const grantedWeaponNames: string[] = [];
  for (const id of selected) {
    const d = defForInstance(state, id);
    if (d !== null && (d.weaponEffects ?? []).some(e => e.kind === 'grantExplores' || e.kind === 'grantExploreAndSuppressLowHpInfected')) {
      grantedWeaponNames.push(d.name);
    }
  }
  const exploreCountsKey = exploreCounts.join(',');
  useEffect(() => {
    const max = exploreCounts[exploreCounts.length - 1] ?? 1;
    if (exploreCount > max) setExploreCount(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exploreCountsKey]);

  // WE-025 Blowback Pistol: "Discard any number of 'Pistol' cards from hand to
  // play. +10 damage per card discarded." Offered only while a Blowback Pistol
  // is part of the selected explore.
  const blowbackArmed = selected.some(id => defForInstance(state, id)?.weaponEffects?.some(
    e => e.kind === 'discardPistolsForDamage') === true);
  const pistolOptions = blowbackArmed
    ? (state.seats[seat]?.hand ?? []).filter(id => {
        const def = defForInstance(state, id);
        return def?.type === 'weapon' && (def.weaponTags ?? []).includes('pistol') && !selected.includes(id);
      })
    : [];
  const [discardPistols, setDiscardPistols] = useState<readonly string[]>([]);

  const toggleDiscardPistol = (instanceId: string): void => {
    setDiscardPistols(prev => (prev.includes(instanceId) ? prev.filter(id => id !== instanceId) : [...prev, instanceId]));
  };

  const toggleWeapon = (instanceId: string): void => {
    setSelected(prev => (prev.includes(instanceId) ? prev.filter(id => id !== instanceId) : [...prev, instanceId]));
  };

  // Character abilities the engine says are legal right now (unlocked level,
  // targets available, not already used this turn). Label from the character
  // card's level text when resolvable.
  const abilities = legal.filter((a): a is Extract<Action, { type: 'useCharacterAbility' }> => a.type === 'useCharacterAbility' && a.seat === seat);
  const weaponAbilities = legal.filter((a): a is Extract<Action, { type: 'useWeaponAbility' }> => a.type === 'useWeaponAbility' && a.seat === seat);
  const attachedItems = legal.filter((a): a is Extract<Action, { type: 'removeAttachedItem' }> => a.type === 'removeAttachedItem' && a.seat === seat);
  // Legal actions the rest of the UI does not expose (Outbreak attack, Alliance
  // attachToPartner) — rendered as generic buttons so they stay reachable.
  const extraActions = legal.filter(a => 'seat' in a && a.seat === seat && !UI_HANDLED_ACTION_TYPES.has(a.type));
  const extraLabel = (a: Action): string => {
    if (a.type === 'investLocation') {
      const slot = locationSlotIndex(state, a.instanceId);
      return slot === undefined ? 'Invest location' : `INVEST LOC:${slot}`;
    }
    if (a.type === 'useLocation') {
      const slot = locationSlotIndex(state, a.instanceId);
      return slot === undefined ? 'Use location' : `USE LOC:${slot}`;
    }
    if (a.type === 'passageStart' || a.type === 'atticStart') {
      // These two carry no instanceId; find the room by its upgrade effect.
      const want = a.type === 'passageStart' ? 'passageUpgrade' : 'atticUpgrade';
      const idx = (state.locations ?? []).findIndex(l =>
        (defForInstance(state, l.instanceId)?.locationRevealEffects ?? []).some(e => e.kind === want));
      return idx >= 0
        ? `USE LOC:${idx + 1}`
        : (a.type === 'passageStart' ? 'Use Underground Passage' : 'Use Attic');
    }
    if (a.type === 'attack') {
      const target = state.seats[a.targetSeat];
      const weapon = a.weaponInstanceId !== undefined ? defForInstance(state, a.weaponInstanceId)?.name : undefined;
      const infect = (a.infectionCardIds?.length ?? 0) > 0 ? ' + infection card' : '';
      return `Attack ${target?.name ?? `seat ${a.targetSeat}`}${weapon !== undefined ? ` with ${weapon}` : ''}${infect}`;
    }
    if (a.type === 'attachToPartnerStart') {
      return 'Attach to partner';
    }
    if (a.type === 'attachToPartner') {
      const def = defForInstance(state, a.instanceId);
      return `Attach ${def?.name ?? a.instanceId} to Partner${a.replaceIndex !== undefined ? ` (replace slot ${a.replaceIndex + 1})` : ''}`;
    }
    if (a.type === 'playWeapon') {
      const def = defForInstance(state, a.instanceId);
      const isProximityBomb = (def?.weaponEffects ?? []).some(e => e.kind === 'proximityBombTrap');
      return isProximityBomb
        ? `Place ${def?.name ?? 'Weapon'} in Play Area`
        : `Hold ${def?.name ?? 'Weapon'} until next turn`;
    }
    if (a.type === 'attachCardFaceDown') {
      const def = defForInstance(state, a.instanceId);
      return `Attach ${def?.name ?? a.instanceId} to Helena (face down)`;
    }
    if (a.type === 'b4mQuickReload') {
      const def = defForInstance(state, a.instanceId);
      return `Quick Reload: discard ${def?.name ?? 'a card'}`;
    }
    return a.type;
  };
  const player = state.seats[seat];
  const discardTopId = player?.discard[0];
  const discardTopDef = discardTopId === undefined ? null : defForInstance(state, discardTopId);
  // The discard pile fans its CONTENTS out on hover (the top card first —
  // discard[0] is the most recent).
  const discardFanDefs = (player?.discard ?? [])
    .map(id => defForInstance(state, id))
    .filter((d): d is CardDef => d !== null);
  const charInst = player === undefined ? undefined : state.cards[player.characterInstanceId];
  const charDef = charInst === undefined ? undefined : state.cardDefs[charInst.cardId];
  const partnerInst = player?.partnerInstanceId === undefined ? undefined : state.cards[player.partnerInstanceId];
  const partnerDef = partnerInst === undefined ? undefined : state.cardDefs[partnerInst.cardId];
  // Alliance Partner Modification: a legal ability button may belong to the
  // Partner, so label it from that character's own card. The button reads the
  // character's first name + the ability's level ("Jill:Lv1"); the full rules
  // text rides in the tooltip so the button stays short.
  const abilityDef = (a: Extract<Action, { type: 'useCharacterAbility' }>) =>
    a.borrowedFrom !== undefined
      ? (state.cardDefs[a.borrowedFrom] ?? (a.character === 'partner' ? partnerDef : charDef))
      : (a.character === 'partner' ? partnerDef : charDef);
  const abilityLevel = (a: Extract<Action, { type: 'useCharacterAbility' }>): number =>
    abilityDef(a)?.abilities?.[a.abilityIndex]?.level ?? 1;
  const abilityLabel = (a: Extract<Action, { type: 'useCharacterAbility' }>): string => {
    const def = abilityDef(a);
    const firstName = (def?.name ?? '').trim().split(/\s+/)[0] || 'Character';
    return `${firstName}:Lv${abilityLevel(a)}`;
  };
  const abilityText = (a: Extract<Action, { type: 'useCharacterAbility' }>): string => {
    const def = abilityDef(a);
    return def?.levels?.find(l => l.level === abilityLevel(a))?.text ?? abilityLabel(a);
  };
  // B4M-WE-025 Remote Bomb held last turn: the endTurn gate blocks until it is
  // used, so name it in the band above the buttons (the explore picker repeats
  // the warning on the weapon row itself).
  const heldDueName = state.activeSeat === seat
    ? (state.seats[seat]?.playArea ?? [])
      .filter(id => isHeldWeaponDue(state, seat, id))
      .map(id => defForInstance(state, id)?.name ?? 'Weapon')[0]
    : undefined;
  const phaseNote = state.phase === 'gameOver' ? 'Game over'
    : state.phase === 'turnEnd' ? 'Resolving turn end…'
    : state.activeSeat !== seat
      ? `Waiting for ${state.seats[state.activeSeat]?.name ?? `seat ${state.activeSeat}`}…`
      : heldDueName !== undefined
        ? `${heldDueName} must be used this turn`
        : undefined;

  // The decision card is the contextual action surface: it is rendered only
  // when there is something to decide (a prompt, a legal explore, or any legal
  // ability/item/extra action). Its header names that decision.
  const decisionTitle = prompts.length > 0
    ? 'Resolve'
    : infectedAttacker && canAttack
      ? 'Attack'
      : canExplore
        ? (pickerOpen ? 'Explore · Choose your weapons' : 'Explore')
        : canAttack
          ? (pickerOpen ? 'Attack · Choose your weapons' : 'Attack')
          : 'Actions';
  const hasError = lastError !== undefined && lastError !== null && lastError !== '';
  const showDecisionCard = !cardHidden
    && (prompts.length > 0
      || canExplore
      || canAttack
      || abilities.length > 0
      || weaponAbilities.length > 0
      || attachedItems.length > 0
      || extraActions.length > 0);

  return (
    <div className="action-bar" data-seat={seat}>
      {/* band 1 — the player's numbers */}
      <div className="action-row">
        {player !== undefined && (
          <ActionBarStats
            hp={player.hp}
            maxHp={player.maxHp}
            gold={player.turnGold}
            ammo={player.turnAmmo}
            actions={player.actionsLeft}
            buys={player.buysLeft}
            skillSystem={state.skillSystem}
            xp={player.xp ?? 0}
            turn={state.turnNumber}
            decorations={player.decorations}
            roomCode={roomCode}
            status={status}
          />
        )}
        {phaseNote !== undefined && <div className="action-note">{phaseNote}</div>}
        {(onOpenLog !== undefined || (onToggleMap !== undefined && !mapOpen)) && (
          <div className="action-row-actions">
            {onToggleMap !== undefined && !mapOpen && (
              <ActionButton
                variant="ghost"
                className="map-button"
                data-map-toggle
                data-map-open="false"
                aria-pressed={false}
                onClick={onToggleMap}
                title="View the mansion map"
              >
                <span aria-hidden="true">🗺 </span>View Map
              </ActionButton>
            )}
            {onOpenLog !== undefined && (
              <ActionButton
                variant="ghost"
                className="log-button"
                data-log-button
                data-log-open={logOpen}
                onClick={onOpenLog}
                title="Toggle game log"
              >
                📜 Log
              </ActionButton>
            )}
          </div>
        )}
      </div>

      {/* band 2 — character, deck, hand, discard */}
      {player !== undefined && (
        <div className="action-row action-identity" data-action-identity>
          <div className="action-col">
            <CharacterCards state={state} seat={seat} />
          </div>
          {/* Face-up infection cards sit with the character they belong to. */}
          <PlayerInfections state={state} seat={seat} />
          {/* Skill Area sits immediately right of the character/partner cards
              (Manny's layout reference), before the deck. */}
          <div className="action-col action-col-skills" data-skill-column>
            <SkillPanel state={state} seat={seat} onAction={onAction} disabled={disabled} />
          </div>
          <div className="action-col">
            <ZonePile label="Deck" count={player.inventory.length} animZone="deck" seat={seat} />
          </div>
          <div className="action-col action-col-hand">
            <div className="action-hand-scroll" ref={handScrollRef}>
              <Hand
                state={state}
                seat={seat}
                onPlay={instanceId => {
                  // A weapon is not played as a standalone action — the rulebook
                  // has you play the weapons you will be using as part of an
                  // Explore. Clicking one opens the picker with it selected,
                  // which is the only way to actually use it (dispatching
                  // playActionCard made the server reject the click).
                  // CW-037 Proximity Bomb is the exception: tapping it in hand
                  // places it in the Play Area (playFromHand's playWeapon
                  // route, same as its button) — preselecting it here made an
                  // illegal combo that blocked Exploring entirely.
                  const tappedDef = defForInstance(state, instanceId);
                  const isProximityBomb = (tappedDef?.weaponEffects ?? [])
                    .some(e => e.kind === 'proximityBombTrap');
                  if (tappedDef?.type === 'weapon' && !isProximityBomb) {
                    setSelected([instanceId]);
                    setPickerOpen(true);
                    return;
                  }
                  playFromHand(state, seat, instanceId, onAction);
                }}
                disabled={disabled}
              />
            </div>
            <button type="button" className="hand-scroll hand-scroll-left" onClick={() => scrollHand(-1)} title="Scroll hand left" aria-label="Scroll hand left">◀</button>
            <button type="button" className="hand-scroll hand-scroll-right" onClick={() => scrollHand(1)} title="Scroll hand right" aria-label="Scroll hand right">▶</button>
          </div>
          <div className="action-col">
            <ZonePile label="Discard" count={player.discard.length} animZone="discard" seat={seat} topDef={discardTopDef} fanDefs={discardFanDefs} />
          </div>
        </div>
      )}
      {hasError && (
        <div className="action-error" data-action-error role="alert">{lastError}</div>
      )}

      {/* the dock's own action row — persistent turn controls only. Everything
          contextual lives in the decision card above the dock. */}
      <div className="action-row action-row-dock-actions action-buttons">
        <ActionButton
          variant="terminal"
          data-end-turn
          data-end-turn-pending={endTurnPending ? 'true' : 'false'}
          onClick={() => {
            setEndTurnClicked({ turnNumber: state.turnNumber, activeSeat: state.activeSeat });
            onAction({ type: 'endTurn', seat });
          }}
          disabled={disabled || !canEndTurn}
        >
          End turn
        </ActionButton>
      </div>

      {/* the decision card — the contextual action surface, anchored above the
          dock. A real surface (not floating buttons): a header names the
          decision, the body holds the controls, the footer holds the primary. */}
      {showDecisionCard && (
        <div className="decision-card" data-decision-card data-decision={decisionTitle}>
          <div className="decision-card-head">
            <span className="decision-card-title">{decisionTitle}</span>
            {canPickWeapons && weaponOptions.length > 1 && prompts.length === 0 && (
              <ActionButton
                variant="ghost"
                className="action-btn-compact"
                data-explore-choose
                aria-expanded={pickerOpen}
                disabled={disabled}
                onClick={() => setPickerOpen(open => !open)}
              >
                {pickerOpen ? 'Hide weapons' : 'Choose weapons'}
              </ActionButton>
            )}
          </div>

          <div className="decision-card-body">
            {prompts.length > 0 && (
              <div className="action-prompts" data-prompts={prompts.length}>
                {prompts.map((p, promptIndex) => (
                  <div key={p.id} className="action-prompt" data-prompt={p.id} data-prompt-index={promptIndex}>
                    <span className="prompt-text">{p.text}</span>
                    {/* A prompt is a DECISION, not an action: options render as
                        full-width choice rows, never as action buttons. */}
                    <div className="choice-list">
                      {p.options.map((opt, i) => {
                        const choice = (
                          <button
                            type="button"
                            className="choice"
                            data-option={i}
                            onClick={() => onAction({ type: 'chooseOption', seat, promptId: p.id, option: i })}
                          >
                            <span className="choice-dot" aria-hidden="true" />
                            <span className="choice-label">{optionLabel(state, opt, p.payload?.kind)}</span>
                          </button>
                        );
                        // Skill Draft: the options are Skill cards, so hovering a
                        // choice pops the whole card up to read before picking.
                        const kind = p.payload?.kind;
                        const draftDef = typeof kind === 'string' && SKILL_DRAFT_KINDS.has(kind)
                          ? defForInstance(state, opt)
                          : null;
                        return draftDef !== null
                          ? <HoverCard key={i} def={draftDef}>{choice}</HoverCard>
                          : <Fragment key={i}>{choice}</Fragment>;
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {prompts.length === 0 && (
              <>
                {extraActions.length > 0 && (
                  <div className="action-extra" data-extra-actions={extraActions.length}>
                    <span className="action-extra-title">Other actions</span>
                    <div className="action-extra-list">
                      {extraActions.map((a, i) => (
                        <ActionButton
                          key={i}
                          variant="secondary"
                          data-extra-action={a.type}
                          disabled={disabled}
                          onClick={() => onAction(a)}
                        >
                          {extraLabel(a)}
                        </ActionButton>
                      ))}
                    </div>
                  </div>
                )}

                {canAttack && infectedAttacker && (
                  <div className="explore-picker" data-attack-picker>
                    <div className="explore-picker-list">
                      {infectionOptions.length === 0 && (
                        <div className="explore-picker-reason" data-attack-reason>
                          No Infection cards in hand — the attack deals only your base Damage.
                        </div>
                      )}
                      {infectionOptions.map(id => {
                        const def = defForInstance(state, id);
                        return (
                          <div key={id} className="explore-option" data-attack-option={id}>
                            <label>
                              <input
                                type="checkbox"
                                checked={selectedInfections.includes(id)}
                                disabled={disabled}
                                onChange={() => toggleInfection(id)}
                              />
                              <span className="explore-option-name">{def?.name ?? id}</span>
                              <span className="explore-option-stats">
                                {(def?.damage ?? 0) > 0 ? <>DMG {def?.damage}</> : 'effect'}
                              </span>
                            </label>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {canPickWeapons && pickerOpen && (
                  <div className="explore-picker" data-explore-picker>
                    <div className="explore-picker-list">
                      {weaponOptions.map(opt => {
                        const times = selected.filter(id => id === opt.instanceId).length;
                        return (
                          <div key={opt.instanceId} className="explore-option" data-explore-option={opt.instanceId}>
                            <label>
                              <input
                                type="checkbox"
                                checked={times >= 1}
                                disabled={disabled}
                                onChange={() => toggleWeapon(opt.instanceId)}
                              />
                              <span className="explore-option-name">{opt.name}</span>
                              <span className="explore-option-stats">
                                {opt.xAmmo
                                  ? <>AMMO {ammoByWeapon[opt.instanceId] ?? 0} → DMG {ammoByWeapon[opt.instanceId] ?? 0}</>
                                  : <>DMG {opt.damage} · AMMO {opt.ammo}</>}
                              </span>
                            </label>
                            {opt.partner && (
                              <span
                                className="explore-option-partner"
                                title="Attached to your Partner. It joins this explore but stays attached."
                              >
                                partner
                              </span>
                            )}
                            {opt.held && (
                              <span
                                className="explore-option-reuse"
                                title="Held in your Play Area last turn. It must be used in this turn's Explore."
                              >
                                held — must use
                              </span>
                            )}
                            {opt.reusable && !opt.held && (
                              <span
                                className="explore-option-reuse"
                                title="This weapon is in your play area and an ability lets you use it again this turn."
                              >
                                use again ({opt.remainingUses} left)
                              </span>
                            )}
                            {opt.remainingUses >= 2 && (
                              <ActionButton
                                variant="ghost"
                                className="action-btn-compact"
                                data-explore-double={opt.instanceId}
                                data-active={times >= 2}
                                disabled={disabled}
                                onClick={() => setSelected(toggleWeaponDouble(selected, opt.instanceId, opt.remainingUses))}
                                title="Use this weapon twice in one explore: pay its Ammo Requirement twice, and its effect and damage apply twice."
                              >
                                {times >= 2 ? '×2 ✓' : '×2'}
                              </ActionButton>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {selectedXWeapons.length > 0 && (
                      <div className="explore-picker-xammo" data-explore-x-ammo>
                        <div className="explore-picker-xammo-title">
                          Allocate Ammo — the amount you pick is the damage
                        </div>
                        {selectedXWeapons.map(opt => {
                          const value = ammoByWeapon[opt.instanceId] ?? 0;
                          const max = maxXAllocation(state, seat, opt.instanceId, selected, effectiveLeader, ammoByWeapon);
                          return (
                            <div key={opt.instanceId} className="x-ammo-row" data-x-ammo={opt.instanceId}>
                              <span className="x-ammo-name">{opt.name}</span>
                              <input
                                type="range"
                                min={0}
                                max={max}
                                step={1}
                                value={value}
                                disabled={disabled || max <= 0}
                                data-x-ammo-input={opt.instanceId}
                                onChange={e => setAmmoByWeapon(prev => ({ ...prev, [opt.instanceId]: Number(e.target.value) }))}
                              />
                              <span className="x-ammo-value" data-x-ammo-value={opt.instanceId}>
                                {value} → {value} DMG
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {blowbackArmed && pistolOptions.length > 0 && (
                      <div className="explore-picker-pistols" data-explore-pistols>
                        <div className="explore-picker-pistols-title">
                          Blowback Pistol: discard Pistols for +10 damage each
                        </div>
                        {pistolOptions.map(id => (
                          <label key={id} className="explore-option">
                            <input
                              type="checkbox"
                              checked={discardPistols.includes(id)}
                              onChange={() => toggleDiscardPistol(id)}
                            />
                            <span className="explore-option-name">{defForInstance(state, id)?.name ?? id}</span>
                          </label>
                        ))}
                      </div>
                    )}
                    <div className="explore-picker-actions">
                      <ActionButton variant="ghost" className="action-btn-compact" disabled={disabled} onClick={() => setSelected(weaponOptions.map(o => o.instanceId))}>
                        Select all
                      </ActionButton>
                      <ActionButton variant="ghost" className="action-btn-compact" disabled={disabled} onClick={() => setSelected([])}>
                        Clear
                      </ActionButton>
                    </div>
                  </div>
                )}

                {canExplore && (
                  <div className="explore-options">
                    {exploreCounts.length > 1 && (
                      <div className="segmented" data-explore-count>
                        <span className="segmented-label">Explores</span>
                        {exploreCounts.map(n => (
                          <button
                            key={n}
                            type="button"
                            className={exploreCount === n ? 'segmented-option segmented-option-active' : 'segmented-option'}
                            data-explore-count-option={n}
                            onClick={() => setExploreCount(n)}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    )}
                    {grantedExplores > 0 && (
                      <div className="explore-granted-hint" data-explore-granted-hint>
                        +{grantedExplores} Explore{grantedExplores === 1 ? '' : 's'} from {grantedWeaponNames.join(', ') || 'the selected weapon'} —
                        use {exploreCounts[exploreCounts.length - 1] ?? 1} to reveal that many cards now, or fewer to save some for later.
                      </div>
                    )}
                    {player?.partnerInstanceId !== undefined && (
                      <div className="segmented" data-explore-leader>
                        <span className="segmented-label">Leading</span>
                        <button
                          type="button"
                          className={effectiveLeader === 'main' ? 'segmented-option segmented-option-active' : 'segmented-option'}
                          data-leader-option="main"
                          disabled={mainCannotUseWeapons}
                          onClick={() => setLeader('main')}
                        >
                          Main
                        </button>
                        <button
                          type="button"
                          className={effectiveLeader === 'partner' ? 'segmented-option segmented-option-active' : 'segmented-option'}
                          data-leader-option="partner"
                          disabled={partnerCannotUseWeapons}
                          onClick={() => setLeader('partner')}
                        >
                          Partner
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {abilities.length > 0 && (
                  <div className="decision-actions" data-decision-group="abilities">
                    {abilities.map(a => (
                      <ActionButton
                        key={`ability-${a.character ?? 'main'}-${a.borrowedFrom ?? 'own'}-${a.abilityIndex}`}
                        variant="secondary"
                        data-ability-index={a.abilityIndex}
                        data-ability-character={a.character ?? 'main'}
                        data-ability-borrowed={a.borrowedFrom ?? ''}
                        onClick={() => onAction(a)}
                        disabled={disabled}
                        title={abilityText(a)}
                      >
                        {abilityLabel(a)}
                      </ActionButton>
                    ))}
                  </div>
                )}

                {weaponAbilities.length > 0 && (
                  <div className="decision-actions" data-decision-group="weapon-abilities">
                    {weaponAbilities.map(a => (
                      <ActionButton
                        key={`weapon-ability-${a.instanceId}`}
                        variant="secondary"
                        data-weapon-ability={a.instanceId}
                        onClick={() => onAction(a)}
                        disabled={disabled}
                        title={defForInstance(state, a.instanceId)?.name ?? 'Activate weapon effect'}
                      >
                        Weapon: {defForInstance(state, a.instanceId)?.name ?? 'Activate'}
                      </ActionButton>
                    ))}
                  </div>
                )}

                {attachedItems.length > 0 && (
                  <div className="decision-actions" data-decision-group="items">
                    {attachedItems.map(a => (
                      <ActionButton
                        key={`attached-item-${a.instanceId}`}
                        variant="secondary"
                        data-attached-item={a.instanceId}
                        onClick={() => onAction(a)}
                        disabled={disabled}
                        title={defForInstance(state, a.instanceId)?.name ?? 'Remove attached item'}
                      >
                        Item: {defForInstance(state, a.instanceId)?.name ?? 'Remove'}
                      </ActionButton>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {canExplore && (
            <div className="decision-card-foot">
              <span className="decision-card-total" data-explore-total>
                {combo.damage} DMG · {combo.ammo} ammo
              </span>
              {combo.reason !== null && (
                <span className="explore-picker-reason" data-explore-reason>{combo.reason}</span>
              )}
              <span className="spacer" />
              <ActionButton
                variant="primary"
                data-explore-button
                data-combos={explores.length}
                data-weapons={selected.length}
                disabled={disabled || !combo.legal}
                title={combo.legal ? `${combo.damage} damage, ${combo.ammo} ammo` : (combo.reason ?? undefined)}
                onClick={() => onAction({
                  type: 'explore',
                  seat,
                  weapons: selected,
                  exploreCount,
                  ...(effectiveLeader === 'partner' ? { leader: 'partner' as const } : {}),
                  ...(discardPistols.length > 0 ? { discardedPistols: discardPistols } : {}),
                  ...(Object.keys(ammoByWeapon).length > 0 ? { ammoByWeapon } : {}),
                })}
              >
                {pickerOpen ? 'Explore selected' : 'Explore'}
              </ActionButton>
            </div>
          )}
          {canAttack && (
            <div className="decision-card-foot" data-attack-foot>
              <span className="decision-card-total" data-attack-total>
                {infectedAttacker
                  ? `${selectedInfections.length} infection card${selectedInfections.length === 1 ? '' : 's'}`
                  : `${combo.damage} DMG · ${combo.ammo} ammo`}
              </span>
              {!infectedAttacker && combo.reason !== null && (
                <span className="explore-picker-reason" data-attack-reason>{combo.reason}</span>
              )}
              <span className="spacer" />
              {attackTargets.map(t => (
                <ActionButton
                  key={t}
                  variant="primary"
                  data-attack-button={t}
                  disabled={disabled || (!infectedAttacker && selected.length > 0 && !combo.legal)}
                  title={state.seats[t]?.name === undefined ? `seat ${t + 1}` : `Attack ${state.seats[t]?.name}`}
                  onClick={() => onAction({
                    type: 'attack',
                    seat,
                    targetSeat: t,
                    ...(infectedAttacker
                      ? (selectedInfections.length > 0 ? { infectionCardIds: selectedInfections } : {})
                      : {
                          weapons: selected,
                          ...(effectiveLeader === 'partner' ? { leader: 'partner' as const } : {}),
                          ...(discardPistols.length > 0 ? { discardedPistols: discardPistols } : {}),
                          ...(Object.keys(ammoByWeapon).length > 0 ? { ammoByWeapon } : {}),
                        }),
                  })}
                >
                  Attack {state.seats[t]?.name ?? `seat ${t + 1}`}
                </ActionButton>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
