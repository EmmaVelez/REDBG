import type { CardDef, CharacterAbility } from '../types';

export interface CharacterState {
  readonly hp: number;
  readonly maxHp: number;
  readonly decorations: number;
  readonly level: 0 | 1 | 2;
  readonly downed: boolean;
  readonly dead: boolean;
  readonly hand: readonly string[];
  readonly discard: readonly string[];
  readonly inventory: readonly string[];
}

export function flipDown(state: CharacterState, rngShuffle: (items: readonly string[]) => string[]): CharacterState {
  if (state.dead || state.downed) {
    return {
      ...state,
      hand: [...state.hand],
      discard: [...state.discard],
      inventory: [...state.inventory],
    };
  }

  return {
    ...state,
    downed: true,
    hand: [],
    discard: [],
    inventory: rngShuffle([...state.inventory, ...state.hand, ...state.discard]),
  };
}

export function revive(state: CharacterState, maxHpLoss: number = 20): CharacterState {
  if (state.dead || !state.downed) {
    return {
      ...state,
      hand: [...state.hand],
      discard: [...state.discard],
      inventory: [...state.inventory],
    };
  }

  const newMaxHp = state.maxHp - maxHpLoss;

  if (newMaxHp <= 0) {
    return {
      ...state,
      dead: true,
      downed: false,
      maxHp: newMaxHp,
      hp: 0,
      hand: [...state.hand],
      discard: [...state.discard],
      inventory: [...state.inventory],
    };
  }

  return {
    ...state,
    downed: false,
    maxHp: newMaxHp,
    hp: newMaxHp,
    hand: [...state.hand],
    discard: [...state.discard],
    inventory: [...state.inventory],
  };
}

/**
 * Level model (user ruling): characters START at Level 0 and each tier has its
 * own decoration gate — Level 1 at `level1At` (0 for Chris, who begins with
 * his L1; 2 for most; 1 for Krauser; 4 for Ada; 5 for Jill), Level 2 at
 * `level2At`. Returns 0 below the L1 gate, 1 between gates, 2 at/above L2.
 */
export function levelForDecorations(
  level1At: number | undefined,
  level2At: number | undefined,
  decorations: number
): 0 | 1 | 2 {
  const l1 = level1At ?? 0;
  if (decorations < l1) {
    return 0;
  }
  if (level2At === undefined || decorations < level2At) {
    return 1;
  }
  return 2;
}

export function abilitiesForLevel(abilities: readonly CharacterAbility[] | undefined, level: 0 | 1 | 2): readonly CharacterAbility[] {
  if (abilities === undefined) {
    return [];
  }
  if (level === 0) {
    // Level-0 abilities (AW-001 Wesker's starting passive) are always on —
    // they are the card's opening tier, not an unlocked upgrade.
    return abilities.filter(ability => ability.level === 0);
  }
  return abilities.filter(ability => ability.level <= level);
}

export function hasAbilityAtLevel(abilities: readonly CharacterAbility[] | undefined, level: 0 | 1 | 2, kind: CharacterAbility['kind']): boolean {
  const abilitiesForCurrentLevel = abilitiesForLevel(abilities, level);
  return abilitiesForCurrentLevel.some(ability => ability.kind === kind);
}

/**
 * Whether this character may be picked as a Partner (Alliance Partner
 * Modification). Two characters are Main-only:
 * - Chris's L1 "cannot be healed and cannot attach non-Infected cards" — the
 *   Partner slot exists to hold attached cards, so such a character is never
 *   a legal partner.
 * - Sherry (FCH-008) prints `cannotBePartner`: she is a support character
 *   whose ability targets ANOTHER player, so she can only ever be a Main
 *   character.
 * Unknown ids stay lenient (the setup layer's legacy behavior for cards
 * outside the database).
 */
export function canBePartner(def: CardDef | undefined): boolean {
  return !(def?.abilities ?? []).some(
    a => a.kind === 'noHealingNoNonInfectedAttach' || a.kind === 'cannotBePartner',
  );
}

/** True when a Character card may be offered in the manual selection pool.
 *  Outbreak's Infected Characters (Zombie A/B/C) are excluded: they only enter
 *  play through the infection-counter reanimation rule. Single source of truth
 *  for both the Lobby dropdown and `setup()`'s random deal. */
export function isSelectableCharacter(def: CardDef): boolean {
  return def.type === 'character' && def.infectedCharacter !== true;
}
