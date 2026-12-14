import type { JSX } from 'react';
import { useState } from 'react';
import { useGameStore } from '../store';
import type { RoomSnapshot, PlayerInfo } from '@re/server';
import type { ScenarioId, MercenaryTeamMode, MercenaryDifficulty } from '@re/game-core';
import { SCENARIOS, scenarioGroup, scenarioBaseSets, SCENARIO_GROUPS, CUSTOM_CARDS, POISON_OPTION_ID, POISON_BUNDLE, canBePartner, isSelectableCharacter, ALL_CARDS, BACK_FOR_MORE_CAMPAIGN_SKILLS, isBackForMoreScenario, isMercenaryScenario, isSpeedMiniScenario, supportsMercenaryMode, isVersusScenario, supportsVersusMode, supportsMercenaryDifficulty, MERCENARY_DIFFICULTIES, b4mCampaignName, b4mCampaignOfScenario, b4mChapterOfScenario, b4mScenarioForChapter } from '@re/game-core';
import type { CardDef } from '@re/game-core';

/**
 * Every character a player may pick MANUALLY, from any expansion (Manny ruling
 * 2026-11-23). The dropdown is deliberately broader than the scenario's card
 * pool: Random stays scenario-bound inside `setup()`, while an explicit pick of
 * an out-of-pool character is resolved against ALL_CARDS there (see
 * `resolveCharacterDef` in game.ts). Custom characters still require the room
 * to have enabled them. Outbreak's Infected Characters are not selectable
 * (`isSelectableCharacter`) — they only come from the reanimation rule.
 */
function selectableCharacters(room: RoomSnapshot): ReadonlyArray<CardDef> {
  return [...ALL_CARDS, ...CUSTOM_CARDS].filter(c =>
    isSelectableCharacter(c) && (c.set !== 'custom' || room.customCards.includes(c.id)));
}

/**
 * Mercenaries difficulty mansion selector (RE5 rulebook pp.10-11 / Booklet v2
 * p.3). Shown for scenarios that play with the Mercenaries mansion; "Default"
 * keeps the scenario's own deck. Story Mode ends when Red Executioner is
 * Defeated; in Mercenary Mode the Bonus cards join the preset.
 */
function MercenaryDifficultySelect({ value, onChange, testId }: {
  readonly value: MercenaryDifficulty | undefined;
  readonly onChange: (difficulty: MercenaryDifficulty | null) => void;
  readonly testId: string;
}): JSX.Element {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' }}>
      <span style={{ fontSize: '0.9em' }}>Mercenaries difficulty:</span>
      <select
        value={value ?? ''}
        onChange={e => onChange(e.target.value === '' ? null : e.target.value as MercenaryDifficulty)}
        data-testid={testId}
        title="Swap the Mercenaries mansion for a curated difficulty preset. Story Mode ends when Red Executioner is Defeated; in Mercenary Mode the Bonus cards join the preset."
      >
        <option value="">Default mansion</option>
        {MERCENARY_DIFFICULTIES.map(d => (
          <option key={d.id} value={d.id}>{d.label} — {d.name} ({d.mansion.reduce((n, m) => n + m.count, 0)} cards)</option>
        ))}
      </select>
    </label>
  );
}

/**
 * M4-T08: Lobby — create/join a room, pick a seat, add/remove bots (host),
 * and start. Bare-bones forms driven by the store's dispatch.
 * M4-T10: a Pass & Play section starts an in-browser hot-seat game with
 * 2-4 named players on this device (no server).
 * Scenarios: a <select> dropdown picks First Timer, Classic Horror, Spy
 * Games, Whaddya Buyin?, Battle Hardened Veteran, or Alliance for Pass & Play,
 * create-room, and host pre-start.
 */

export interface LobbyProps {
  readonly room: RoomSnapshot | null;
  readonly clientId: string | null;
  readonly status: string;
  readonly onCreateRoom: (name: string, scenario: ScenarioId, partnerMode: boolean, mainCharacterId: string | undefined, partnerCharacterId: string | undefined, skillSystem: boolean, customCards: readonly string[], mansionAttachmentMode: 1 | 2, mercenariesBasicResources: boolean, usherMode: boolean, clockMode: boolean, ceMode: boolean, infectionMode: boolean, customStartingInventories: boolean, mercenaryMode?: boolean, mercenaryTeamMode?: MercenaryTeamMode, versusMode?: boolean, mercenaryDifficulty?: MercenaryDifficulty) => void;
  readonly onJoinRoom: (roomCode: string, name: string) => void;
  readonly onSelectSeat: (seat: number) => void;
  readonly onAddBot: (seat: number | undefined) => void;
  readonly onRemoveBot: (seat: number) => void;
  readonly onSetScenario: (scenario: ScenarioId) => void;
  readonly onSetPartnerMode: (partnerMode: boolean) => void;
  readonly onSetSkillSystem: (skillSystem: boolean) => void;
  readonly onSetCustomCards: (customCards: readonly string[]) => void;
  readonly onSetMansionAttachmentMode: (mansionAttachmentMode: 1 | 2) => void;
  readonly onSetMercenariesBasicResources: (mercenariesBasicResources: boolean) => void;
  readonly onSetUsherMode: (usherMode: boolean) => void;
  readonly onSetClockMode: (clockMode: boolean) => void;
  readonly onSetCeMode: (ceMode: boolean) => void;
  readonly onSetInfectionMode: (infectionMode: boolean) => void;
  readonly onSetCustomStartingInventories: (customStartingInventories: boolean) => void;
  readonly onSetMercenaryMode?: (mercenaryMode: boolean) => void;
  readonly onSetVersusMode?: (versusMode: boolean) => void;
  readonly onSetMercenaryTeamMode?: (mercenaryTeamMode: MercenaryTeamMode) => void;
  readonly onSetMercenarySeatTeams?: (mercenarySeatTeams: readonly number[]) => void;
  readonly onSetMercenaryDifficulty?: (mercenaryDifficulty: MercenaryDifficulty | null) => void;
  readonly onSetEasyMode: (easyMode: boolean) => void;
  readonly onSetCharacterSelection: (mainCharacterId?: string, partnerCharacterId?: string) => void;
  readonly onBuyCampaignSkill: (cardId: string) => void;
  readonly onSetCampaignPoints: (points: Readonly<Record<number, number>>) => void;
  readonly onResetCampaign: () => void;
  readonly onStart: () => void;
  readonly onStartHotseat: (names: readonly string[], scenario: ScenarioId, skillSystem: boolean, customCards: readonly string[], mansionAttachmentMode: 1 | 2, mercenariesBasicResources: boolean, usherMode: boolean, clockMode: boolean, ceMode: boolean, infectionMode: boolean, customStartingInventories: boolean, easyMode: boolean, mercenaryMode?: boolean, mercenaryTeamMode?: MercenaryTeamMode, mercenarySeatTeams?: readonly number[], versusMode?: boolean, mercenaryDifficulty?: MercenaryDifficulty) => void;
  /** Number of non-bot players currently seated in the room. */
  readonly totalPlayers?: number;
  /** List of all active room snapshots for lobby overview. */
  readonly roomList?: ReadonlyArray<RoomSnapshot>;
}

const DEFAULT_NAMES = ['Player 1', 'Player 2', 'Player 3', 'Player 4'];

/** Default team index per seat for a Mercenary team composition. */
function defaultSeatTeams(count: number, mode: MercenaryTeamMode): number[] {
  if (mode === '2v2') return Array.from({ length: count }, (_, i) => (i < 2 ? 0 : 1));
  if (mode === '1v3') return Array.from({ length: count }, (_, i) => (i === 0 ? 0 : 1));
  return Array.from({ length: count }, (_, i) => i);
}

/** Team labels for the lobby pickers. */
const TEAM_LABELS = ['Team A', 'Team B', 'Team C', 'Team D'];

/**
 * Back For More Campaign Skills shop (B4M p.31-32). Points are banked between
 * Chapters (Decorations x players); each seat buys its own Skills. Online the
 * host may also edit points and reset the campaign; pass-and-play keeps the
 * same progress in the zustand store.
 */
function CampaignShop(props: {
  readonly players: ReadonlyArray<{ readonly seat: number; readonly name: string }>;
  readonly points: Readonly<Record<number, number>>;
  readonly skills: Readonly<Record<number, readonly string[]>>;
  readonly mySeat: number | undefined;
  readonly canEditPoints: boolean;
  readonly onBuy: (seat: number, cardId: string) => void;
  readonly onSetPoints?: (points: Readonly<Record<number, number>>) => void;
  readonly onReset?: () => void;
}): JSX.Element {
  const skills = BACK_FOR_MORE_CAMPAIGN_SKILLS;
  return (
    <details className="campaign-shop" data-testid="campaign-shop" open>
      <summary className="lobby-section">Campaign Skills (Back For More)</summary>
      <div className="campaign-shop-body">
        <p className="lobby-hint">
          Bought Skills stay with the seat across Chapters. A Skill only works while
          the seat has at least its printed Decoration requirement.
        </p>
        {props.players.map(p => {
          const pts = props.points[p.seat] ?? 0;
          const owned = props.skills[p.seat] ?? [];
          const isMine = props.mySeat === undefined || props.mySeat === p.seat;
          return (
            <div key={p.seat} className="campaign-seat" data-testid={`campaign-seat-${p.seat}`}>
              <div className="campaign-seat-head">
                <strong>{p.name}</strong>
                {props.canEditPoints && props.onSetPoints !== undefined ? (
                  <label style={{ marginLeft: '8px' }}>
                    Points:{' '}
                    <input
                      type="number"
                      min={0}
                      value={pts}
                      style={{ width: '5em' }}
                      onChange={e => props.onSetPoints?.({
                        ...props.points,
                        [p.seat]: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                      })}
                    />
                  </label>
                ) : (
                  <span style={{ marginLeft: '8px' }}>{pts} Skill Points</span>
                )}
              </div>
              {owned.length > 0 && (
                <p className="campaign-owned">
                  Owned: {owned.map(id => skills.find(s => s.id === id)?.name ?? id).join(', ')}
                </p>
              )}
              {isMine && (
                <ul className="campaign-buy">
                  {skills.filter(s => !owned.includes(s.id)).map(s => {
                    const cost = s.skillPointCost ?? 0;
                    return (
                      <li key={s.id}>
                        <button
                          type="button"
                          disabled={pts < cost}
                          title={s.text}
                          onClick={() => props.onBuy(p.seat, s.id)}
                        >
                          {s.printedCode} {s.name} — {cost} pts (Req {s.decorationRequirement ?? 0})
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
        {props.canEditPoints && props.onReset !== undefined && (
          <button type="button" className="btn-secondary" onClick={props.onReset}>
            Reset campaign (Skills + points)
          </button>
        )}
      </div>
    </details>
  );
}

/**
 * Campaign progress bar: which story/Chapter the selected scenario is, plus a
 * one-click restart at Chapter 1. Restarting clears Skills and points, matching
 * the per-campaign reset rule.
 */
function CampaignProgress(props: {
  readonly scenario: ScenarioId;
  readonly onRestart?: () => void;
}): JSX.Element | null {
  const campaign = b4mCampaignOfScenario(props.scenario);
  const chapter = b4mChapterOfScenario(props.scenario);
  if (campaign === undefined || chapter === undefined) return null;
  return (
    <div className="campaign-progress" data-testid="campaign-progress">
      <span>
        Campaign: <strong>{b4mCampaignName(campaign)}</strong> — Chapter {chapter} / 3
      </span>
      {props.onRestart !== undefined && (
        <button type="button" className="btn-secondary" onClick={props.onRestart}>
          Restart campaign (Chapter 1)
        </button>
      )}
    </div>
  );
}

function ScenarioDropdown(props: {
  readonly value: ScenarioId;
  readonly disabled?: boolean;
  readonly onChange: (scenario: ScenarioId) => void;
}): JSX.Element {
  // Two-step picker: the group selector (Story / Campaign / Mercenaries /
  // Versus) narrows the scenario list so neither dropdown is a wall of text.
  // Picking a group jumps to that group's first scenario; the group shown
  // always derives from the current scenario value.
  const group = scenarioGroup(props.value);
  const inGroup = SCENARIOS.filter(s => scenarioGroup(s.id as ScenarioId) === group);
  return (
    <div className="scenario-picker">
      <label className="lobby-hint" htmlFor={`scenario-group-${props.value}`}>
        Game type
      </label>
      <select
        id={`scenario-group-${props.value}`}
        className="scenario-select"
        value={group}
        disabled={props.disabled === true}
        onChange={e => {
          const first = SCENARIOS.find(s => scenarioGroup(s.id as ScenarioId) === e.target.value);
          if (first !== undefined) props.onChange(first.id as ScenarioId);
        }}
        data-testid="scenario-group-select"
      >
        {SCENARIO_GROUPS.map(g => (
          <option key={g.id} value={g.id}>
            {g.label}
          </option>
        ))}
      </select>
      <label className="lobby-hint" htmlFor={`scenario-${props.value}`}>
        Scenario
      </label>
      <select
        id={`scenario-${props.value}`}
        className="scenario-select"
        value={props.value}
        disabled={props.disabled === true}
        onChange={e => props.onChange(e.target.value as ScenarioId)}
        data-testid="scenario-select"
      >
        {inGroup.map(s => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <p className="scenario-desc">
        {SCENARIOS.find(s => s.id === props.value)?.description ?? ''} ({scenarioBaseSets(props.value)})
      </p>
    </div>
  );
}

/**
 * Expandable Custom Cards picker — the fan-made card line (MX-001.., EX-001..).
 * Organized into grouped submenus for easier selection.
 * Selected cards join the game: Infected, Tokens → Mansion deck; Characters → Deal pool; 
 * Weapons/Ammo/Items → Resource Area piles. Poison bundles Web Spinner + Yawn + Blue Herb stack.
 */
function CustomCardsPicker(props: {
  readonly selected: readonly string[];
  readonly onChange: (ids: readonly string[]) => void;
  readonly disabled?: boolean;
}): JSX.Element {
  const bundled = new Set(POISON_BUNDLE);
  const toggle = (id: string, checked: boolean): void => {
    props.onChange(checked ? [...props.selected, id] : props.selected.filter(x => x !== id));
  };

  // Group cards by type. Cards inside the POISON_BUNDLE are represented by
  // the single bundle check below, so they are left out of the groups.
  const characters = CUSTOM_CARDS.filter(c => c.type === 'character' && !bundled.has(c.id));
  const infectionTokens = CUSTOM_CARDS.filter(c =>
    (c.type === 'infected' || c.type === 'token' || c.mansion === true) && !bundled.has(c.id)
  );
  const resourceAreaCards = CUSTOM_CARDS.filter(c =>
    (c.type === 'weapon' || c.type === 'ammunition' || c.type === 'item') &&
    c.mansion !== true &&
    !bundled.has(c.id)
  );
  const otherCards = CUSTOM_CARDS.filter(c =>
    (c.type === 'event' || c.type === 'action' || c.type === 'counter') && !bundled.has(c.id)
  );
  // Mercenaries Skill cards join the Skill deck when the Skill System is on.
  const skills = CUSTOM_CARDS.filter(c => c.type === 'skill' && !bundled.has(c.id));
  // Fan Locations are NOT individually selectable: they enter play only via
  // the "Fall of the House of Usher" / "The House with a Clock in Its Walls"
  // game-mode checkboxes.
  const allCustomCardIds = CUSTOM_CARDS.filter(c => !bundled.has(c.id) && c.type !== 'location').map(c => c.id);

  const allSelected = allCustomCardIds.every(id => props.selected.includes(id));
  const toggleAll = (checked: boolean): void => {
    if (checked) {
      // Add all custom cards
      const toAdd = allCustomCardIds.filter(id => !props.selected.includes(id));
      props.onChange([...props.selected, ...toAdd]);
    } else {
      // Remove all custom cards
      props.onChange(props.selected.filter(id => !allCustomCardIds.includes(id)));
    }
  };

  const allCharactersSelected = characters.every(c => props.selected.includes(c.id));
  const toggleAllCharacters = (checked: boolean): void => {
    const charIds = characters.map(c => c.id);
    if (checked) {
      const toAdd = charIds.filter(id => !props.selected.includes(id));
      props.onChange([...props.selected, ...toAdd]);
    } else {
      props.onChange(props.selected.filter(id => !charIds.includes(id)));
    }
  };

  // The Bomber line (SK-034..036) is a levelled set, so it gets its own
  // "add all" row above the individual cards.
  const bomberSkills = skills.filter(c => c.skillFamily === 'Bomber');
  const bomberIds = bomberSkills.map(c => c.id.toUpperCase());
  const allBomberSelected = bomberSkills.length > 0 && bomberSkills.every(c => props.selected.includes(c.id));
  const toggleAllBomber = (checked: boolean): void => {
    const ids = bomberSkills.map(c => c.id);
    if (checked) {
      const toAdd = ids.filter(id => !props.selected.includes(id));
      props.onChange([...props.selected, ...toAdd]);
    } else {
      props.onChange(props.selected.filter(id => !ids.includes(id)));
    }
  };
  const bomberRangeLabel = bomberIds.length > 1
    ? `${bomberIds[0]}..${bomberIds[bomberIds.length - 1]?.split('-').slice(1).join('-')}`
    : (bomberIds[0] ?? '');

  return (
    <details className="custom-cards" data-testid="custom-cards">
      <summary className="custom-cards-summary">Custom Cards ({props.selected.length} selected)</summary>
      <p className="lobby-hint">Fan-made cards. Selected cards join the game — Infected/Tokens and other Mansion cards go to the Mansion deck, Characters enter the deal pool, Weapons/Ammo/Items get Resource Area piles.</p>

      {/* Add All Custom Cards */}
      <label className="custom-card-row custom-card-row-all">
        <input
          type="checkbox"
          checked={allSelected}
          disabled={props.disabled === true}
          onChange={e => toggleAll(e.target.checked)}
          data-testid="custom-card-all"
        />
        <span><strong>Add All Custom Cards</strong></span>
      </label>

      {/* Character Cards Section */}
      <details className="custom-card-section">
        <summary className="custom-card-section-title"> Characters</summary>
        <label className="custom-card-row custom-card-row-sub">
          <input
            type="checkbox"
            checked={allCharactersSelected}
            disabled={props.disabled === true}
            onChange={e => toggleAllCharacters(e.target.checked)}
            data-testid="custom-card-all-characters"
          />
          <span><em>Add All Characters</em></span>
        </label>
        {characters.map(c => (
          <label key={c.id} className="custom-card-row">
            <input
              type="checkbox"
              checked={props.selected.includes(c.id)}
              disabled={props.disabled === true}
              onChange={e => toggle(c.id, e.target.checked)}
              data-testid={`custom-card-${c.id}`}
            />
            <span>{c.id.toUpperCase()} {c.name}</span>
          </label>
        ))}
      </details>

      {/* Mansion Deck Cards Section */}
      <details className="custom-card-section">
        <summary className="custom-card-section-title">🏠 Mansion Deck Cards</summary>
        <p className="lobby-hint-small">Infected, tokens, and other Mansion-flagged cards are shuffled into the Mansion deck.</p>
        {infectionTokens.map(c => (
          <label key={c.id} className="custom-card-row">
            <input
              type="checkbox"
              checked={props.selected.includes(c.id)}
              disabled={props.disabled === true}
              onChange={e => toggle(c.id, e.target.checked)}
              data-testid={`custom-card-${c.id}`}
            />
            <span>{c.id.toUpperCase()} {c.name} ({c.type})</span>
          </label>
        ))}
      </details>

      {/* Resource Area Cards Section */}
      <details className="custom-card-section">
        <summary className="custom-card-section-title">⚔️ Resource Area Cards</summary>
        <p className="lobby-hint-small">Weapons, Ammo, and Items get their own Resource Area pile.</p>
        {resourceAreaCards.map(c => (
          <label key={c.id} className="custom-card-row">
            <input
              type="checkbox"
              checked={props.selected.includes(c.id)}
              disabled={props.disabled === true}
              onChange={e => toggle(c.id, e.target.checked)}
              data-testid={`custom-card-${c.id}`}
            />
            <span>{c.id.toUpperCase()} {c.name} ({c.type})</span>
          </label>
        ))}
      </details>

      {/* Mercenaries Skill Cards Section */}
      {skills.length > 0 && (
        <details className="custom-card-section">
          <summary className="custom-card-section-title">🎖️ Mercenaries Skills</summary>
          <p className="lobby-hint-small">Join the Mercenaries Skill deck when the Skill System modification is on.</p>
          {bomberSkills.length > 0 && (
            <label className="custom-card-row custom-card-row-sub">
              <input
                type="checkbox"
                checked={allBomberSelected}
                disabled={props.disabled === true}
                onChange={e => toggleAllBomber(e.target.checked)}
                data-testid="custom-card-all-bomber"
              />
              <span><em>Add all Bomber skills ({bomberRangeLabel})</em></span>
            </label>
          )}
          {skills.map(c => (
            <label key={c.id} className="custom-card-row">
              <input
                type="checkbox"
                checked={props.selected.includes(c.id)}
                disabled={props.disabled === true}
                onChange={e => toggle(c.id, e.target.checked)}
                data-testid={`custom-card-${c.id}`}
              />
              <span>{c.id.toUpperCase()} {c.name} ({c.type})</span>
            </label>
          ))}
        </details>
      )}

      {/* Other Cards Section */}
      <details className="custom-card-section">
        <summary className="custom-card-section-title">✨ Other Cards</summary>
        {otherCards.map(c => (
          <label key={c.id} className="custom-card-row">
            <input
              type="checkbox"
              checked={props.selected.includes(c.id)}
              disabled={props.disabled === true}
              onChange={e => toggle(c.id, e.target.checked)}
              data-testid={`custom-card-${c.id}`}
            />
            <span>{c.id.toUpperCase()} {c.name} ({c.type})</span>
          </label>
        ))}
      </details>

      {/* Poison Bundle */}
      <label className="custom-card-row custom-card-row-bundle">
        <input
          type="checkbox"
          checked={props.selected.includes(POISON_OPTION_ID)}
          disabled={props.disabled === true}
          onChange={e => toggle(POISON_OPTION_ID, e.target.checked)}
          data-testid={`custom-card-${POISON_OPTION_ID}`}
        />
        <span>🧪 POISON BUNDLE — Enables: 2×Web Spinner + 2×Yawn in Mansion, 5×Blue Herbs (stack), poison counters</span>
      </label>
    </details>
  );
}

function PassAndPlay(props: {
  readonly onStart: (names: readonly string[], scenario: ScenarioId, skillSystem: boolean, customCards: readonly string[], mansionAttachmentMode: 1 | 2, mercenariesBasicResources: boolean, usherMode: boolean, clockMode: boolean, ceMode: boolean, infectionMode: boolean, customStartingInventories: boolean, easyMode: boolean, mercenaryMode?: boolean, mercenaryTeamMode?: MercenaryTeamMode, mercenarySeatTeams?: readonly number[], versusMode?: boolean, mercenaryDifficulty?: MercenaryDifficulty) => void;
}): JSX.Element {
  const campaign = useGameStore(s => s.campaign);
  // Return to the lobby between Chapters with the same players and options.
  const last = useGameStore(s => s.lastHotseat);
  const [count, setCount] = useState(last?.names.length ?? 2);
  const [names, setNames] = useState<readonly string[]>(() => {
    const base = [...DEFAULT_NAMES];
    last?.names.forEach((n, i) => {
      if (i < base.length) base[i] = n;
    });
    return base;
  });
  // A won Chapter returns here with the next scenario queued up.
  const [scenario, setScenario] = useState<ScenarioId>(() => (campaign.nextScenario as ScenarioId | undefined) ?? 'firstTimer');
  const [skillSystem, setSkillSystem] = useState(last?.opts.skillSystem ?? false);
  const [customCards, setCustomCards] = useState<readonly string[]>(last?.opts.customCards ?? []);
  const [mansionAttachmentMode, setMansionAttachmentMode] = useState<1 | 2>(last?.opts.mansionAttachmentMode ?? 1);
  const [mercenariesBasicResources, setMercenariesBasicResources] = useState(last?.opts.mercenariesBasicResources ?? false);
  const [usherMode, setUsherMode] = useState(last?.opts.usherMode ?? false);
  const [clockMode, setClockMode] = useState(last?.opts.clockMode ?? false);
  const [ceMode, setCeMode] = useState(last?.opts.ceMode ?? false);
  const [infectionMode, setInfectionMode] = useState(last?.opts.infectionMode ?? false);
  const [customStartingInventories, setCustomStartingInventories] = useState(last?.opts.customStartingInventories ?? false);
  const [mercenaryMode, setMercenaryMode] = useState(last?.opts.mercenaryMode ?? false);
  const [versusMode, setVersusMode] = useState(last?.opts.versusMode ?? false);
  const [mercenaryTeamMode, setMercenaryTeamMode] = useState<MercenaryTeamMode>(last?.opts.mercenaryTeamMode ?? 'ffa');
  const [mercenarySeatTeams, setMercenarySeatTeams] = useState<readonly number[]>(last?.opts.mercenarySeatTeams ?? []);
  const [mercenaryDifficulty, setMercenaryDifficulty] = useState<MercenaryDifficulty | undefined>(last?.opts.mercenaryDifficulty);
  const [easyMode, setEasyMode] = useState(last?.opts.easyMode ?? false);

  const changeScenario = (next: ScenarioId): void => {
    // Per-campaign reset: swapping to a different story clears the pass-and-play
    // campaign progress so one campaign's Skills never leak into another.
    const nextCampaign = b4mCampaignOfScenario(next);
    if (nextCampaign !== undefined && campaign.campaign !== undefined && campaign.campaign !== nextCampaign) {
      useGameStore.getState().resetCampaign();
    }
    // A difficulty mansion only applies to Mercenaries-mansion scenarios; drop
    // the pick when moving to a scenario that cannot use it (mirrors the server).
    if (!supportsMercenaryDifficulty(next)) setMercenaryDifficulty(undefined);
    // Speed Mini-Game is exactly 2 players.
    if (isSpeedMiniScenario(next)) setCount(2);
    setScenario(next);
  };

  const setNameAt = (index: number, value: string): void => {
    setNames(prev => prev.map((n, i) => (i === index ? value : n)));
  };
  const effective = names.slice(0, count).map((n, i) => (n.trim() === '' ? (DEFAULT_NAMES[i] ?? `Player ${i + 1}`) : n.trim()));
  const ready = effective.length >= 2 && effective.every(n => n !== '');
  const mercenaryAvailable = supportsMercenaryMode(scenario) || isMercenaryScenario(scenario);
  const versusAvailable = supportsVersusMode(scenario);
  const versusOn = isVersusScenario(scenario) || (versusMode && versusAvailable);
  const mercenaryOn = !versusOn && (isMercenaryScenario(scenario) || mercenaryMode);
  const defaultTeams = defaultSeatTeams(count, mercenaryTeamMode);
  const effectiveSeatTeams = mercenaryTeamMode === 'ffa'
    ? []
    : Array.from({ length: count }, (_, seat) => mercenarySeatTeams[seat] ?? defaultTeams[seat] ?? 0);
  const setSeatTeam = (seat: number, team: number): void => {
    const next = Array.from({ length: count }, (_, i) => effectiveSeatTeams[i] ?? defaultTeams[i] ?? 0);
    next[seat] = team;
    setMercenarySeatTeams(next);
  };

  // Check if any selected custom cards are attachment events
  const hasAttachmentCards = customCards.some(id => {
    const card = CUSTOM_CARDS.find(c => c.id === id);
    return card?.type === 'event' && card?.attachmentMode !== undefined;
  });

  return (
    <details className="passandplay" data-testid="pass-and-play">
      <summary className="lobby-section">Pass &amp; Play (this device)</summary>
      <div className="passandplay-body">
      <p className="lobby-hint">No room or server needed — everyone shares this screen.</p>
      <ScenarioDropdown value={scenario} onChange={changeScenario} />
      <CampaignProgress
        scenario={scenario}
        onRestart={() => {
          const campaignId = b4mCampaignOfScenario(scenario);
          if (campaignId === undefined) return;
          useGameStore.getState().resetCampaign();
          const first = b4mScenarioForChapter(campaignId, 1);
          if (first !== undefined) setScenario(first as ScenarioId);
        }}
      />
      {isBackForMoreScenario(scenario) && (
        <CampaignShop
          players={Array.from({ length: count }, (_, seat) => ({ seat, name: names[seat]?.trim() || DEFAULT_NAMES[seat] || `Player ${seat + 1}` }))}
          points={campaign.points}
          skills={campaign.skills}
          mySeat={undefined}
          canEditPoints
          onBuy={(...args) => useGameStore.getState().buyCampaignSkill(...args)}
          onSetPoints={points => useGameStore.getState().setCampaignPoints(points)}
          onReset={() => useGameStore.getState().resetCampaign()}
        />
      )}
      <details className="optional-modes">
        <summary>Optional modes</summary>
        <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
          <input
            type="checkbox"
            checked={skillSystem}
            onChange={e => setSkillSystem(e.target.checked)}
            data-testid="hotseat-skill-system-toggle"
            title="Adds the Mercenaries Skill System: each character gets a Skill deck, XP system, and skill cards that grant powerful abilities. Draft 3 skills at game start (2 with Partner Mode)."
          />
          <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Skill System (Mercenaries)</span>
        </label>
      <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
        <input
          type="checkbox"
          checked={mercenariesBasicResources}
          onChange={e => setMercenariesBasicResources(e.target.checked)}
          data-testid="hotseat-mercenaries-basic-resources-toggle"
          title="Swaps the default starting resources (7×Ammo x10, 1×Handgun, 2×Combat Knife) for the Mercenaries versions: Ammo x5, Custom Standard Sidearm, Custom Combat Knife."
        />
        <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Mercenaries Basic Resources</span>
      </label>
      <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
        <input
          type="checkbox"
          checked={usherMode}
          onChange={e => setUsherMode(e.target.checked)}
          data-testid="hotseat-usher-toggle"
          title="3 random Locations start face-up in play — no On Reveal effects"
        />
        <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Fall of the House of Usher</span>
      </label>
      <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
        <input
          type="checkbox"
          checked={clockMode}
          onChange={e => setClockMode(e.target.checked)}
          data-testid="hotseat-clock-toggle"
          title="Random Locations hide in the Mansion deck — an Explore puts them into play and reveals the next card instead"
        />
        <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>The House with a Clock in Its Walls</span>
      </label>
      <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
        <input
          type="checkbox"
          checked={ceMode}
          onChange={e => setCeMode(e.target.checked)}
          data-testid="hotseat-ce-toggle"
          title="floor(Mansion size / 10) random CE-001..CE-012 event cards are shuffled into the Mansion deck, never two of them adjacent"
        />
        <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Random CE Events (CE-001..CE-012)</span>
      </label>
      <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
        <input
          type="checkbox"
          checked={infectionMode}
          onChange={e => setInfectionMode(e.target.checked)}
          data-testid="hotseat-infection-toggle"
          title="Outbreak mansion cards, three action piles and the face-down Infection Deck join this scenario"
        />
        <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>INFECTION</span>
      </label>
      <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
        <input
          type="checkbox"
          checked={customStartingInventories}
          onChange={e => setCustomStartingInventories(e.target.checked)}
          data-testid="hotseat-custom-starting-inventories-toggle"
          title="Players start with character-specific 10-card inventories from RESchar.pdf instead of the default 7x Ammo x10 + 1x Handgun + 2x Combat Knife. For CH-044 through CH-051, Mercenaries ammo cards are used."
        />
        <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Custom Starting Inventories</span>
      </label>
      {isBackForMoreScenario(scenario) && (
        <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
          <input
            type="checkbox"
            checked={easyMode}
            onChange={e => setEasyMode(e.target.checked)}
            data-testid="hotseat-easy-mode-toggle"
            title="Back For More Easy Mode: Chapter 1-2 start with 4 safe Rounds instead of 2, so Explore stays optional longer."
          />
          <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Easy Mode (4 safe Rounds)</span>
        </label>
      )}
      </details>
      {versusAvailable && (
        <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
          <input
            type="checkbox"
            checked={versusOn}
            disabled={isVersusScenario(scenario)}
            onChange={e => setVersusMode(e.target.checked)}
            data-testid="hotseat-versus-mode-toggle"
            title="Premier Versus Mode: no Mansion — attack the other Characters instead. Defeated players drop a Weapon, then shuffle and draw a fresh Hand. First to 3 Decorations wins. The three Versus scenarios always use this mode."
          />
          <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Versus Mode (Premier)</span>
        </label>
      )}
      {mercenaryAvailable && !versusOn && (
        <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
          <input
            type="checkbox"
            checked={mercenaryOn}
            disabled={isMercenaryScenario(scenario)}
            onChange={e => setMercenaryMode(e.target.checked)}
            data-testid="hotseat-mercenary-mode-toggle"
            title="Premier Mercenary Mode: Teams share Decorations/Levels, defeated Infected form Combo Piles, and the table races a fixed 15-turn clock. The three Mercenary scenarios always use this mode."
          />
          <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Mercenary Mode (Premier)</span>
        </label>
      )}
      {mercenaryOn && (
        <div className="mercenary-teams" style={{ marginTop: '8px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>Teams:</span>
            <select
              value={mercenaryTeamMode}
              onChange={e => {
                const mode = e.target.value as MercenaryTeamMode;
                setMercenaryTeamMode(mode);
                setMercenarySeatTeams(defaultSeatTeams(count, mode));
              }}
              data-testid="hotseat-mercenary-team-mode"
            >
              <option value="ffa">Free-for-all</option>
              <option value="2v2">2 vs 2 (4 players)</option>
              <option value="1v3">1 vs 3 (4 players)</option>
            </select>
          </label>
          {mercenaryTeamMode !== 'ffa' && count === 4 && (
            <div style={{ marginTop: '6px' }}>
              {effective.map((name, seat) => (
                <label key={seat} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', fontSize: '0.9em' }}>
                  <span style={{ minWidth: '7em' }}>{name}</span>
                  <select
                    value={effectiveSeatTeams[seat] ?? 0}
                    onChange={e => setSeatTeam(seat, Number(e.target.value))}
                    data-testid={`hotseat-mercenary-team-seat-${seat}`}
                  >
                    <option value={0}>{TEAM_LABELS[0]}</option>
                    <option value={1}>{TEAM_LABELS[1]}</option>
                  </select>
                </label>
              ))}
            </div>
          )}
          <p className="lobby-hint-small">2v2 and 1v3 need four players; otherwise every player is their own Team.</p>
        </div>
      )}
      {supportsMercenaryDifficulty(scenario) && !versusOn && (
        <MercenaryDifficultySelect
          value={mercenaryDifficulty}
          onChange={d => setMercenaryDifficulty(d ?? undefined)}
          testId="hotseat-mercenary-difficulty"
        />
      )}
      <CustomCardsPicker selected={customCards} onChange={setCustomCards} />
      {(hasAttachmentCards || ceMode) && (
        <div className="mansion-attachment-mode" style={{ marginTop: '8px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>Mansion Attachment Mode:</span>
            <select
              value={mansionAttachmentMode}
              onChange={e => setMansionAttachmentMode(Number(e.target.value) as 1 | 2)}
              data-testid="hotseat-mansion-attachment-mode"
            >
              <option value={1}>Single (new replaces old)</option>
              <option value={2}>Multiple (all stack)</option>
            </select>
          </label>
        </div>
      )}
      <div className="passandplay-count">
        {(isSpeedMiniScenario(scenario) ? [2] : [2, 3, 4]).map(n => (
          <button
            key={n}
            type="button"
            className={count === n ? 'count-btn count-btn-on' : 'count-btn'}
            onClick={() => setCount(n)}
          >
            {n} players
          </button>
        ))}
      </div>
      <div className="passandplay-names">
        {Array.from({ length: count }, (_, i) => (
          <input
            key={i}
            className="passandplay-name"
            placeholder={DEFAULT_NAMES[i] ?? `Player ${i + 1}`}
            value={names[i] ?? ''}
            onChange={e => setNameAt(i, e.target.value)}
            aria-label={`Player ${i + 1} name`}
          />
        ))}
      </div>
      <button
        type="button"
        className="btn-primary"
        disabled={!ready}
        onClick={() => props.onStart(effective, scenario, skillSystem, customCards, mansionAttachmentMode, mercenariesBasicResources, usherMode, clockMode, ceMode, infectionMode, customStartingInventories, easyMode, mercenaryOn, mercenaryTeamMode, effectiveSeatTeams, versusOn, supportsMercenaryDifficulty(scenario) && !versusOn ? mercenaryDifficulty : undefined)}
      >
        Start pass &amp; play
      </button>
      </div>
      <button
        type="button"
        className="btn-card-reference"
        onClick={() => useGameStore.getState().setViewMode('cardReference')}
        style={{ marginTop: '16px', width: '100%' }}
      >
        📚 View All Cards Reference
      </button>
    </details>
  );
}

export function Lobby({
  room,
  clientId,
  status,
  totalPlayers,
  roomList,
  onCreateRoom,
  onJoinRoom,
  onSelectSeat,
  onAddBot,
  onRemoveBot,
  onSetScenario,
  onSetPartnerMode,
  onSetSkillSystem,
  onSetCustomCards,
  onSetMansionAttachmentMode,
  onSetMercenariesBasicResources,
  onSetUsherMode,
  onSetClockMode,
  onSetCeMode,
  onSetInfectionMode,
  onSetCustomStartingInventories,
  onSetMercenaryMode,
  onSetVersusMode,
  onSetMercenaryTeamMode,
  onSetMercenarySeatTeams,
  onSetMercenaryDifficulty,
  onSetEasyMode,
  onSetCharacterSelection,
  onBuyCampaignSkill,
  onSetCampaignPoints,
  onResetCampaign,
  onStart,
  onStartHotseat,
}: LobbyProps): JSX.Element {
  const me: PlayerInfo | undefined = room?.players.find(p => p.clientId === clientId);
  const isHost = me?.seat === 0;
  const scenarioName = room ? (SCENARIOS.find(s => s.id === room.scenario)?.name ?? room.scenario) : '';
  const mercenaryAvailable = room !== null && (supportsMercenaryMode(room.scenario) || isMercenaryScenario(room.scenario));
  const versusAvailable = room !== null && supportsVersusMode(room.scenario);
  const versusOn = room !== null && (room.versusMode === true || isVersusScenario(room.scenario));
  const mercenaryOn = room !== null && !versusOn && (room.mercenaryMode || isMercenaryScenario(room.scenario));
  const mercenaryDefaultTeams = defaultSeatTeams(room?.maxSeats ?? 4, room?.mercenaryTeamMode ?? 'ffa');
  const seatedPlayers = room === null
    ? []
    : room.players.filter(p => p.seat >= 0).sort((a, b) => a.seat - b.seat);
  const seatTeam = (seat: number): number => room?.mercenarySeatTeams?.[seat] ?? mercenaryDefaultTeams[seat] ?? 0;
  const setRoomSeatTeam = (seat: number, team: number): void => {
    if (room === null) return;
    const next = Array.from({ length: room.maxSeats }, (_, i) => seatTeam(i));
    next[seat] = team;
    onSetMercenarySeatTeams?.(next);
  };

  return (
    <div className="lobby">
      <h1 className="lobby-title">Resident Evil Deck Builder</h1>
      {status !== 'connected' && <p className="lobby-status">Connecting… ({status})</p>}

      {room === null ? (
        <div className="lobby-modes">
          <RoomEntry onCreateRoom={onCreateRoom} onJoinRoom={onJoinRoom} />
          <div className="lobby-divider">— or pass &amp; play —</div>
          <PassAndPlay onStart={onStartHotseat} />
          <LobbyOverview roomList={roomList} totalPlayers={totalPlayers} />
        </div>
      ) : (
        <div className="lobby-room">
          <p className="lobby-code">
            Room code: <strong>{room.roomCode}</strong>
          </p>
          <p className="lobby-phase">
            Phase: {room.phase} · Scenario: <strong>{scenarioName}</strong>
          </p>
          <div className="lobby-player-count">
            Players: {room.players.filter(p => p.seat >= 0 && !p.isBot).length} / {room.maxSeats}
          </div>
          {isBackForMoreScenario(room.scenario) && (
            <CampaignProgress
              scenario={room.scenario}
              onRestart={isHost && room.phase === 'lobby'
                ? () => {
                    const campaign = b4mCampaignOfScenario(room.scenario);
                    if (campaign === undefined) return;
                    onResetCampaign();
                    const first = b4mScenarioForChapter(campaign, 1);
                    if (first !== undefined) onSetScenario(first as ScenarioId);
                  }
                : undefined}
            />
          )}

          {isHost && room.phase === 'lobby' && (
            <>
              <div className="lobby-scenario-edit">
                <ScenarioDropdown value={room.scenario} onChange={onSetScenario} />
              </div>
              {isBackForMoreScenario(room.scenario) && (
                <CampaignShop
                  players={room.players.filter(p => p.seat >= 0).map(p => ({ seat: p.seat, name: p.name }))}
                  points={room.campaignPoints ?? {}}
                  skills={room.campaignSkills ?? {}}
                  mySeat={me?.seat}
                  canEditPoints={isHost}
                  onBuy={(_seat, cardId) => onBuyCampaignSkill(cardId)}
                  onSetPoints={onSetCampaignPoints}
                  onReset={onResetCampaign}
                />
              )}
              <details className="optional-modes">
                <summary>Optional modes</summary>
                {isBackForMoreScenario(room.scenario) && (
                  <div className="lobby-partner-toggle">
                    <label>
                      <input
                        type="checkbox"
                        checked={room.easyMode}
                        onChange={e => onSetEasyMode(e.target.checked)}
                        data-testid="easy-mode-toggle"
                        title="Back For More Easy Mode: this Chapter starts with 4 safe Rounds instead of 2, so Explore stays optional longer."
                      />
                      {' '}Easy Mode (4 safe Rounds)
                    </label>
                  </div>
                )}
                <div className="lobby-partner-toggle">
                  <label>
                    <input
                      type="checkbox"
                      checked={room.partnerMode}
                      onChange={e => onSetPartnerMode(e.target.checked)}
                      title="Alliance expansion: each player controls a Main character and a Partner character. Partners share decorations, have their own HP, and can lead explores."
                    />
                    {' '}Partner Mode (Alliance expansion rules)
                  </label>
                </div>
              <div className="lobby-partner-toggle">
                <label>
                  <input
                    type="checkbox"
                    checked={room.skillSystem}
                    onChange={e => onSetSkillSystem(e.target.checked)}
                    data-testid="skill-system-toggle"
                    title="Adds the Mercenaries Skill System: each character gets a Skill deck, XP system, and skill cards that grant powerful abilities. Draft 3 skills at game start (2 with Partner Mode)."
                  />
                  {' '}Skill System (Mercenaries expansion)
                </label>
              </div>
              <div className="lobby-partner-toggle">
                <label>
                  <input
                    type="checkbox"
                    checked={room.mercenariesBasicResources}
                    onChange={e => onSetMercenariesBasicResources(e.target.checked)}
                    data-testid="mercenaries-basic-resources-toggle"
                    title="Swaps the default starting resources (7×Ammo x10, 1×Handgun, 2×Combat Knife) for the Mercenaries versions: Ammo x5, Custom Standard Sidearm, Custom Combat Knife."
                  />
                  {' '}Mercenaries Basic Resources
                </label>
              </div>
              <div className="lobby-partner-toggle">
                <label>
                  <input
                    type="checkbox"
                    checked={room.usherMode}
                    onChange={e => onSetUsherMode(e.target.checked)}
                    data-testid="usher-toggle"
                    title="3 random Locations start face-up in play — no On Reveal effects"
                  />
                  {' '}Fall of the House of Usher
                </label>
              </div>
              <div className="lobby-partner-toggle">
                <label>
                  <input
                    type="checkbox"
                    checked={room.clockMode}
                    onChange={e => onSetClockMode(e.target.checked)}
                    data-testid="clock-toggle"
                    title="Random Locations hide in the Mansion deck — an Explore puts them into play and reveals the next card instead"
                  />
                  {' '}The House with a Clock in Its Walls
                </label>
              </div>
              <div className="lobby-partner-toggle">
                <label>
                  <input
                    type="checkbox"
                    checked={room.ceMode}
                    onChange={e => onSetCeMode(e.target.checked)}
                    data-testid="ce-toggle"
                    title="floor(Mansion size / 10) random CE-001..CE-012 event cards are shuffled into the Mansion deck, never two of them adjacent"
                  />
                  {' '}Random CE Events (CE-001..CE-012)
                </label>
              </div>
              <div className="lobby-partner-toggle">
                <label>
                  <input
                    type="checkbox"
                    checked={room.infectionMode}
                    onChange={e => onSetInfectionMode(e.target.checked)}
                    data-testid="infection-toggle"
                    title="Outbreak mansion cards, three action piles and the face-down Infection Deck join this scenario"
                  />
                  {' '}INFECTION
                </label>
              </div>
              <div className="lobby-partner-toggle">
                <label>
                  <input
                    type="checkbox"
                    checked={room.customStartingInventories}
                    onChange={e => onSetCustomStartingInventories(e.target.checked)}
                    data-testid="custom-starting-inventories-toggle"
                    title="Players start with character-specific 10-card inventories from RESchar.pdf instead of the default 7x Ammo x10 + 1x Handgun + 2x Combat Knife. For CH-044 through CH-051, Mercenaries ammo cards are used."
                  />
                  {' '}Custom Starting Inventories
                </label>
              </div>
              {versusAvailable && (
                <div className="lobby-partner-toggle">
                  <label>
                    <input
                      type="checkbox"
                      checked={versusOn}
                      disabled={isVersusScenario(room.scenario)}
                      onChange={e => onSetVersusMode?.(e.target.checked)}
                      data-testid="versus-mode-toggle"
                      title="Premier Versus Mode: no Mansion — attack the other Characters instead. Defeated players drop a Weapon, then shuffle and draw a fresh Hand. First to 3 Decorations wins. The three Versus scenarios always use this mode."
                    />
                    {' '}Versus Mode (Premier)
                  </label>
                </div>
              )}
              {mercenaryAvailable && !versusOn && (
                <div className="lobby-partner-toggle">
                  <label>
                    <input
                      type="checkbox"
                      checked={mercenaryOn}
                      disabled={isMercenaryScenario(room.scenario)}
                      onChange={e => onSetMercenaryMode?.(e.target.checked)}
                      data-testid="mercenary-mode-toggle"
                      title="Premier Mercenary Mode: Teams share Decorations/Levels, defeated Infected form Combo Piles, and the table races a fixed 15-turn clock. The three Mercenary scenarios always use this mode."
                    />
                    {' '}Mercenary Mode (Premier)
                  </label>
                </div>
              )}
              {mercenaryOn && (
                <div className="mercenary-teams" style={{ marginTop: '8px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>Mercenary teams:</span>
                    <select
                      value={room.mercenaryTeamMode ?? 'ffa'}
                      onChange={e => {
                        const mode = e.target.value as MercenaryTeamMode;
                        onSetMercenaryTeamMode?.(mode);
                        onSetMercenarySeatTeams?.(defaultSeatTeams(room.maxSeats, mode));
                      }}
                      data-testid="mercenary-team-mode"
                    >
                      <option value="ffa">Free-for-all</option>
                      <option value="2v2">2 vs 2 (4 players)</option>
                      <option value="1v3">1 vs 3 (4 players)</option>
                    </select>
                  </label>
                  {room.mercenaryTeamMode !== undefined && room.mercenaryTeamMode !== 'ffa' && (
                    <div style={{ marginTop: '6px' }}>
                      {seatedPlayers.map(p => (
                        <label key={p.seat} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', fontSize: '0.9em' }}>
                          <span style={{ minWidth: '7em' }}>{p.name}</span>
                          <select
                            value={seatTeam(p.seat)}
                            onChange={e => setRoomSeatTeam(p.seat, Number(e.target.value))}
                            data-testid={`mercenary-team-seat-${p.seat}`}
                          >
                            <option value={0}>{TEAM_LABELS[0]}</option>
                            <option value={1}>{TEAM_LABELS[1]}</option>
                          </select>
                        </label>
                      ))}
                    </div>
                  )}
                  <p className="lobby-hint-small">2v2 and 1v3 need four players; otherwise every player is their own Team.</p>
                </div>
              )}
              {supportsMercenaryDifficulty(room.scenario) && !versusOn && (
                <MercenaryDifficultySelect
                  value={room.mercenaryDifficulty}
                  onChange={d => onSetMercenaryDifficulty?.(d)}
                  testId="mercenary-difficulty"
                />
              )}
              </details>
              <CustomCardsPicker selected={room.customCards} onChange={onSetCustomCards} />
              {(room.ceMode || room.customCards.some(id => {
                const card = CUSTOM_CARDS.find(c => c.id === id);
                return card?.type === 'event' && card?.attachmentMode !== undefined;
              })) && (
                <div className="mansion-attachment-mode" style={{ marginTop: '8px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>Mansion Attachment Mode:</span>
                    <select
                      value={room.mansionAttachmentMode ?? 1}
                      onChange={e => onSetMansionAttachmentMode(Number(e.target.value) as 1 | 2)}
                      data-testid="mansion-attachment-mode"
                    >
                      <option value={1}>Single (new replaces old)</option>
                      <option value={2}>Multiple (all stack)</option>
                    </select>
                  </label>
                </div>
              )}
              {isSpeedMiniScenario(room.scenario) && (
                <p className="lobby-hint-small" data-testid="speed-lobby-note">Speed Mini-Game: a fast 2-player race with no Characters, Resource Area or card effects. Take exactly two seats (add a bot for solo play).</p>
              )}
              {!isSpeedMiniScenario(room.scenario) && (
              <div style={{ marginTop: '8px' }}>
                <label style={{ display: 'block', fontSize: '0.9em' }}>
                  Main character:
                  <select value={me?.mainCharacterId ?? ''} onChange={e => onSetCharacterSelection(e.target.value || undefined, me?.partnerCharacterId)}>
                    <option value="">Random</option>
                    {selectableCharacters(room).filter(c => {
                      const taken = new Set(room.players.flatMap(p => [p.mainCharacterId, p.partnerCharacterId]).filter(Boolean) as string[]);
                      return !taken.has(c.id) || c.id === me?.mainCharacterId;
                    }).map(c => <option key={c.id} value={c.id}>{c.id.toUpperCase()} {c.name}</option>)}
                  </select>
                </label>
                {room.partnerMode && (
                  <label style={{ display: 'block', fontSize: '0.9em', marginTop: '4px' }}>
                    Partner character:
                    <select value={me?.partnerCharacterId ?? ''} onChange={e => onSetCharacterSelection(me?.mainCharacterId, e.target.value || undefined)}>
                      <option value="">Random</option>
                      {/* Chris (ch-008) cannot receive attachments and
                          Sherry (fch-008) is a support character, so both
                          can only ever be Main characters — never Partners. */}
                      {selectableCharacters(room).filter(c => canBePartner(c)).filter(c => {
                        const taken = new Set(room.players.flatMap(p => [p.mainCharacterId, p.partnerCharacterId]).filter(Boolean) as string[]);
                        return !taken.has(c.id) || c.id === me?.partnerCharacterId;
                      }).map(c => <option key={c.id} value={c.id}>{c.id.toUpperCase()} {c.name}</option>)}
                    </select>
                  </label>
                )}
              </div>
              )}
            </>
          )}

          <div className="lobby-seats">
            {Array.from({ length: isSpeedMiniScenario(room.scenario) ? 2 : room.maxSeats }, (_, seat) => {
              const sitter: PlayerInfo | undefined = room.players.find(p => p.seat === seat);
              return (
                <div key={seat} className={`seat ${seat === me?.seat ? 'seat-me' : ''}`} data-seat={seat}>
                  <span className="seat-number">Seat {seat}</span>
                  {sitter === undefined ? (
                    <>
                      <span className="seat-empty">Empty</span>
                      <button type="button" onClick={() => onSelectSeat(seat)}>
                        Take seat
                      </button>
                      {isHost && (
                        <button type="button" onClick={() => onAddBot(seat)}>
                          Add bot
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="seat-name">{[sitter.name, sitter.isBot ? '(bot)' : '', sitter.connected ? '' : '(disconnected)'].filter(Boolean).join(' ')}</span>
                      {sitter.isBot && isHost && (
                        <button type="button" onClick={() => onRemoveBot(seat)}>
                          Remove bot
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <div className="lobby-actions">
            <button type="button" onClick={() => onAddBot(undefined)} disabled={!isHost}>
              Fill empty seats with bots
            </button>
            <button type="button" onClick={() => onStart()} disabled={!isHost || room.players.filter(p => p.seat >= 0).length < 2}>
              Start game
            </button>
            <button
              type="button"
              className="btn-card-reference"
              onClick={() => useGameStore.getState().setViewMode('cardReference')}
            >
              📚 View All Cards Reference
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Scenario display name for an overview row (falls back to the raw id). */
function scenarioLabel(id: ScenarioId): string {
  return SCENARIOS.find(s => s.id === id)?.name ?? id;
}

/**
 * Landing-screen overview shown at the bottom of the create/join forms: how
 * many humans are connected, and which rooms are currently open. The data
 * arrives from the server's `lobbyState` broadcast, so it refreshes live as
 * rooms are created, started, or abandoned.
 */
function LobbyOverview(props: {
  readonly totalPlayers?: number;
  readonly roomList?: ReadonlyArray<RoomSnapshot>;
}): JSX.Element {
  const rooms = props.roomList ?? [];
  // Fall back to counting from the room list when the explicit total is absent
  // (e.g. a bare render in a test), so the number is never negative or blank.
  const totalPlayers = props.totalPlayers ?? rooms.reduce(
    (n, r) => n + r.players.filter(p => !p.isBot && p.connected).length, 0);
  return (
    <section className="lobby-overview" data-testid="lobby-overview">
      <div className="lobby-overview-summary">
        <span data-testid="lobby-total-players">
          🎮 <strong>{totalPlayers}</strong> {totalPlayers === 1 ? 'player' : 'players'} online
        </span>
        <span data-testid="lobby-active-games">
          🏚️ <strong>{rooms.length}</strong> {rooms.length === 1 ? 'game' : 'games'} in progress
        </span>
      </div>
      {rooms.length > 0 ? (
        <ul className="lobby-game-list">
          {rooms.map(r => (
            <li
              key={r.roomCode}
              className="lobby-game"
              data-testid={`lobby-game-${r.roomCode}`}
            >
              <span className="lobby-game-code">{r.roomCode}</span>
              <span className="lobby-game-scenario">{scenarioLabel(r.scenario)}</span>
              <span className={`lobby-game-phase lobby-game-phase-${r.phase}`}>
                {r.phase === 'lobby' ? 'In lobby' : 'Playing'}
              </span>
              <span className="lobby-game-players">
                {r.players.filter(p => p.seat >= 0 && !p.isBot).length}/{r.maxSeats}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="lobby-overview-empty">No games yet — create one to get started.</p>
      )}
    </section>
  );
}

function RoomEntry(props: {
  readonly onCreateRoom: (name: string, scenario: ScenarioId, partnerMode: boolean, mainCharacterId: string | undefined, partnerCharacterId: string | undefined, skillSystem: boolean, customCards: readonly string[], mansionAttachmentMode: 1 | 2, mercenariesBasicResources: boolean, usherMode: boolean, clockMode: boolean, ceMode: boolean, infectionMode: boolean, customStartingInventories: boolean, mercenaryMode?: boolean, mercenaryTeamMode?: MercenaryTeamMode, versusMode?: boolean, mercenaryDifficulty?: MercenaryDifficulty) => void;
  readonly onJoinRoom: (code: string, name: string) => void;
}): JSX.Element {
  const [scenario, setScenario] = useState<ScenarioId>('firstTimer');
  const [partnerMode, setPartnerMode] = useState(false);
  const [skillSystem, setSkillSystem] = useState(false);
  const [customCards, setCustomCards] = useState<readonly string[]>([]);
  const [mansionAttachmentMode, setMansionAttachmentMode] = useState<1 | 2>(1);
  const [mercenariesBasicResources, setMercenariesBasicResources] = useState(false);
  const [usherMode, setUsherMode] = useState(false);
  const [clockMode, setClockMode] = useState(false);
  const [ceMode, setCeMode] = useState(false);
  const [infectionMode, setInfectionMode] = useState(false);
  const [customStartingInventories, setCustomStartingInventories] = useState(false);
  const [mercenaryMode, setMercenaryMode] = useState(false);
  const [versusMode, setVersusMode] = useState(false);
  const [mercenaryTeamMode, setMercenaryTeamMode] = useState<MercenaryTeamMode>('ffa');
  const [mercenaryDifficulty, setMercenaryDifficulty] = useState<MercenaryDifficulty | undefined>(undefined);
  const [mainChar, setMainChar] = useState<string>('');
  const [partnerChar, setPartnerChar] = useState<string>('');
  const versusAvailable = supportsVersusMode(scenario);
  const versusOn = isVersusScenario(scenario) || (versusMode && versusAvailable);
  function handleCreate(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const name = new FormData(e.currentTarget).get('name');
    if (typeof name === 'string' && name.trim() !== '') {
      props.onCreateRoom(name.trim(), scenario, partnerMode, undefined, undefined, skillSystem, customCards, mansionAttachmentMode, mercenariesBasicResources, usherMode, clockMode, ceMode, infectionMode, customStartingInventories, !versusOn && (isMercenaryScenario(scenario) || mercenaryMode), mercenaryTeamMode, versusOn, supportsMercenaryDifficulty(scenario) && !versusOn ? mercenaryDifficulty : undefined);
    }
  }
  function handleJoin(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const code = fd.get('code');
    const name = fd.get('joinName');
    if (typeof code === 'string' && typeof name === 'string' && code.trim() !== '' && name.trim() !== '') {
      props.onJoinRoom(code.trim().toUpperCase(), name.trim());
    }
  }
  return (
    <div className="lobby-entry">
      <form className="lobby-form" onSubmit={handleCreate}>
        <input name="name" placeholder="Your name" required />
        <button type="submit">Create room</button>
      </form>
      <div className="lobby-entry-scenario">
        <ScenarioDropdown value={scenario} onChange={next => { if (!supportsMercenaryDifficulty(next)) setMercenaryDifficulty(undefined); setScenario(next); }} />
        <details className="optional-modes">
          <summary>Optional modes</summary>
          <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
            <input
              type="checkbox"
              checked={partnerMode}
              onChange={e => setPartnerMode(e.target.checked)}
              title="Alliance expansion: each player controls a Main character and a Partner character. Partners share decorations, have their own HP, and can lead explores."
            />
            <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Partner Mode</span>
          </label>
        <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
          <input
            type="checkbox"
            checked={skillSystem}
            onChange={e => setSkillSystem(e.target.checked)}
            data-testid="skill-system-toggle"
            title="Adds the Mercenaries Skill System: each character gets a Skill deck, XP system, and skill cards that grant powerful abilities. Draft 3 skills at game start (2 with Partner Mode)."
          />
          <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Skill System (Mercenaries)</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
          <input
            type="checkbox"
            checked={mercenariesBasicResources}
            onChange={e => setMercenariesBasicResources(e.target.checked)}
            data-testid="create-mercenaries-basic-resources-toggle"
            title="Swaps the default starting resources (7×Ammo x10, 1×Handgun, 2×Combat Knife) for the Mercenaries versions: Ammo x5, Custom Standard Sidearm, Custom Combat Knife."
          />
          <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Mercenaries Basic Resources</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
          <input
            type="checkbox"
            checked={usherMode}
            onChange={e => setUsherMode(e.target.checked)}
            data-testid="create-usher-toggle"
            title="3 random Locations start face-up in play — no On Reveal effects"
          />
          <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Fall of the House of Usher</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
          <input
            type="checkbox"
            checked={clockMode}
            onChange={e => setClockMode(e.target.checked)}
            data-testid="create-clock-toggle"
            title="Random Locations hide in the Mansion deck — an Explore puts them into play and reveals the next card instead"
          />
          <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>The House with a Clock in Its Walls</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
          <input
            type="checkbox"
            checked={ceMode}
            onChange={e => setCeMode(e.target.checked)}
            data-testid="create-ce-toggle"
            title="floor(Mansion size / 10) random CE-001..CE-012 event cards are shuffled into the Mansion deck, never two of them adjacent"
          />
          <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Random CE Events (CE-001..CE-012)</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
          <input
            type="checkbox"
            checked={infectionMode}
            onChange={e => setInfectionMode(e.target.checked)}
            data-testid="create-infection-toggle"
            title="Outbreak mansion cards, three action piles and the face-down Infection Deck join this scenario"
          />
          <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>INFECTION</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
          <input
            type="checkbox"
            checked={customStartingInventories}
            onChange={e => setCustomStartingInventories(e.target.checked)}
            data-testid="create-custom-starting-inventories-toggle"
            title="Players start with character-specific 10-card inventories from RESchar.pdf instead of the default 7x Ammo x10 + 1x Handgun + 2x Combat Knife. For CH-044 through CH-051, Mercenaries ammo cards are used."
          />
          <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Custom Starting Inventories</span>
        </label>
        {versusAvailable && (
          <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
            <input
              type="checkbox"
              checked={versusOn}
              disabled={isVersusScenario(scenario)}
              onChange={e => setVersusMode(e.target.checked)}
              data-testid="create-versus-mode-toggle"
              title="Premier Versus Mode: no Mansion — attack the other Characters instead. Defeated players drop a Weapon, then shuffle and draw a fresh Hand. First to 3 Decorations wins. The three Versus scenarios always use this mode."
            />
            <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Versus Mode (Premier)</span>
          </label>
        )}
        {(supportsMercenaryMode(scenario) || isMercenaryScenario(scenario)) && !versusOn && (
          <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px' }}>
            <input
              type="checkbox"
              checked={isMercenaryScenario(scenario) || mercenaryMode}
              disabled={isMercenaryScenario(scenario)}
              onChange={e => setMercenaryMode(e.target.checked)}
              data-testid="create-mercenary-mode-toggle"
              title="Premier Mercenary Mode: Teams share Decorations/Levels, defeated Infected form Combo Piles, and the table races a fixed 15-turn clock."
            />
            <span style={{ marginLeft: '6px', fontSize: '0.9em' }}>Mercenary Mode (Premier)</span>
          </label>
        )}
        {(isMercenaryScenario(scenario) || mercenaryMode) && !versusOn && (
          <label style={{ display: 'flex', alignItems: 'center', marginTop: '8px', gap: '8px' }}>
            <span style={{ fontSize: '0.9em' }}>Mercenary teams:</span>
            <select
              value={mercenaryTeamMode}
              onChange={e => setMercenaryTeamMode(e.target.value as MercenaryTeamMode)}
              data-testid="create-mercenary-team-mode"
            >
              <option value="ffa">Free-for-all</option>
              <option value="2v2">2 vs 2 (4 players)</option>
              <option value="1v3">1 vs 3 (4 players)</option>
            </select>
          </label>
        )}
        {supportsMercenaryDifficulty(scenario) && !versusOn && (
          <MercenaryDifficultySelect
            value={mercenaryDifficulty}
            onChange={d => setMercenaryDifficulty(d ?? undefined)}
            testId="create-mercenary-difficulty"
          />
        )}
        </details>
        <CustomCardsPicker selected={customCards} onChange={setCustomCards} />
        {(ceMode || customCards.some(id => {
          const card = CUSTOM_CARDS.find(c => c.id === id);
          return card?.type === 'event' && card?.attachmentMode !== undefined;
        })) && (
          <div className="mansion-attachment-mode" style={{ marginTop: '8px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>Mansion Attachment Mode:</span>
              <select
                value={mansionAttachmentMode}
                onChange={e => setMansionAttachmentMode(Number(e.target.value) as 1 | 2)}
                data-testid="create-mansion-attachment-mode"
              >
                <option value={1}>Single (new replaces old)</option>
                <option value={2}>Multiple (all stack)</option>
              </select>
            </label>
          </div>
        )}
      </div>
      <form className="lobby-form" onSubmit={handleJoin}>
        <input name="code" placeholder="Room code" required />
        <input name="joinName" placeholder="Your name" required />
        <button type="submit">Join room</button>
      </form>
      <button
        type="button"
        className="btn-card-reference"
        onClick={() => useGameStore.getState().setViewMode('cardReference')}
        style={{ marginTop: '16px', width: '100%' }}
      >
        📚 View All Cards Reference
      </button>
    </div>
  );
}