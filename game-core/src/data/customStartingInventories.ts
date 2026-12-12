import type { CardDef } from '../types';

/**
 * Custom starting inventories from the RESchar.pdf.
 * Each character gets a specific 10-card inventory instead of the default
 * 7x Ammo x10 + 1x Handgun + 2x Combat Knife.
 *
 * For CH-044 through CH-051, Mercenaries set ammo cards are used instead
 * of standard ammo cards (handled by the setup function).
 */

export interface CustomStartingInventoryEntry {
  readonly characterId: string;
  /** Array of { cardId, count } for the starting inventory. */
  readonly cards: ReadonlyArray<{ readonly cardId: string; readonly count: number }>;
  /** If true, use Mercenaries ammo cards (am-005/am-010/am-020) instead of standard. */
  readonly useMercenariesAmmo?: boolean;
}

/**
 * Custom starting inventories for characters CH-001 through CH-051.
 * Characters not listed here will use the default starting inventory.
 */
export const CUSTOM_STARTING_INVENTORIES: ReadonlyArray<CustomStartingInventoryEntry> = [
  { characterId: 'ch-001', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'ac-010', count: 1 }, { cardId: 'we-009', count: 2 }] },
  { characterId: 'ch-002', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'ac-011', count: 1 }, { cardId: 'we-009', count: 2 }] },
  { characterId: 'ch-003', cards: [{ cardId: 'am-010', count: 6 }, { cardId: 'am-020', count: 2 }, { cardId: 'we-011', count: 2 }] },
  { characterId: 'ch-004', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'ac-012', count: 1 }, { cardId: 'we-015', count: 2 }] },
  { characterId: 'ch-005', cards: [{ cardId: 'am-010', count: 6 }, { cardId: 'ac-012', count: 1 }, { cardId: 'ac-011', count: 1 }, { cardId: 'we-009', count: 2 }] },
  { characterId: 'ch-006', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'ac-010', count: 2 }, { cardId: 'we-009', count: 1 }] },
  { characterId: 'ch-007', cards: [{ cardId: 'am-010', count: 6 }, { cardId: 'we-004', count: 4 }] },
  { characterId: 'ch-008', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'we-017', count: 1 }, { cardId: 'ac-013', count: 2 }] },
  { characterId: 'ch-009', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'we-001', count: 2 }, { cardId: 'we-009', count: 1 }] },
  { characterId: 'ch-010', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'it-003', count: 1 }, { cardId: 'it-001', count: 1 }, { cardId: 'ac-014', count: 1 }] },
  { characterId: 'ch-011', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'we-004', count: 1 }, { cardId: 'we-009', count: 1 }, { cardId: 'we-040', count: 1 }] },
  { characterId: 'ch-012', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'we-025', count: 1 }, { cardId: 'we-009', count: 2 }] },
  { characterId: 'ch-013', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'ac-015', count: 2 }, { cardId: 'we-009', count: 1 }] },
  { characterId: 'ch-014', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'ac-016', count: 1 }, { cardId: 'ac-017', count: 1 }, { cardId: 'we-025', count: 1 }] },
  { characterId: 'ch-015', cards: [{ cardId: 'am-010', count: 8 }, { cardId: 'ac-018', count: 2 }] },
  { characterId: 'ch-016', cards: [{ cardId: 'am-010', count: 6 }, { cardId: 'am-020', count: 1 }, { cardId: 'we-001', count: 2 }, { cardId: 'we-016', count: 1 }] },
  { characterId: 'ch-017', cards: [{ cardId: 'am-010', count: 8 }, { cardId: 'ac-019', count: 1 }, { cardId: 'we-024', count: 1 }] },
  { characterId: 'ch-018', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'ac-020', count: 1 }, { cardId: 'we-004', count: 1 }, { cardId: 'we-010', count: 1 }] },
  { characterId: 'ch-019', cards: [{ cardId: 'am-010', count: 8 }, { cardId: 'ac-021', count: 1 }, { cardId: 'we-018', count: 1 }] },
  { characterId: 'ch-020', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'it-001', count: 2 }, { cardId: 'it-002', count: 1 }] },
  { characterId: 'ch-021', cards: [{ cardId: 'am-010', count: 8 }, { cardId: 'ac-022', count: 1 }, { cardId: 'ac-023', count: 1 }] },
  { characterId: 'ch-022', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'we-004', count: 2 }, { cardId: 'we-041', count: 1 }] },
  { characterId: 'ch-023', cards: [{ cardId: 'am-010', count: 4 }, { cardId: 'we-004', count: 6 }] },
  { characterId: 'ch-024', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'we-028', count: 2 }, { cardId: 'ac-013', count: 1 }] },
  { characterId: 'ch-025', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'ac-024', count: 1 }, { cardId: 'we-041', count: 2 }] },
  { characterId: 'ch-026', cards: [{ cardId: 'am-010', count: 6 }, { cardId: 'ac-023', count: 1 }, { cardId: 'ac-025', count: 1 }, { cardId: 'we-041', count: 2 }] },
  { characterId: 'ch-027', cards: [{ cardId: 'am-010', count: 8 }, { cardId: 'ac-022', count: 1 }, { cardId: 'ac-026', count: 1 }] },
  { characterId: 'ch-028', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'we-004', count: 1 }, { cardId: 'we-041', count: 2 }] },
  { characterId: 'ch-029', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'it-001', count: 2 }, { cardId: 'ac-023', count: 1 }] },
  { characterId: 'ch-030', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'we-001', count: 2 }, { cardId: 'we-017', count: 1 }] },
  { characterId: 'ch-034', cards: [{ cardId: 'am-010', count: 3 }, { cardId: 'am-020', count: 2 }, { cardId: 'ac-027', count: 1 }, { cardId: 'ac-028', count: 1 }, { cardId: 'ac-029', count: 1 }, { cardId: 'ac-030', count: 1 }, { cardId: 'we-035', count: 1 }] },
  { characterId: 'ch-035', cards: [{ cardId: 'am-010', count: 6 }, { cardId: 'ac-031', count: 1 }, { cardId: 'ac-032', count: 1 }, { cardId: 'we-037', count: 2 }] },
  { characterId: 'ch-036', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'ac-033', count: 1 }, { cardId: 'we-037', count: 2 }] },
  { characterId: 'ch-037', cards: [{ cardId: 'am-010', count: 6 }, { cardId: 'it-001', count: 1 }, { cardId: 'ac-033', count: 1 }, { cardId: 'ac-034', count: 1 }, { cardId: 'we-042', count: 1 }] },
  { characterId: 'ch-038', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'ac-035', count: 1 }, { cardId: 'we-042', count: 1 }, { cardId: 'ac-030', count: 1 }] },
  { characterId: 'ch-039', cards: [{ cardId: 'am-010', count: 5 }, { cardId: 'am-020', count: 1 }, { cardId: 'ac-036', count: 1 }, { cardId: 'we-004', count: 1 }, { cardId: 'ac-034', count: 1 }, { cardId: 'we-042', count: 1 }] },
  { characterId: 'ch-040', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'ac-035', count: 1 }, { cardId: 'ac-034', count: 1 }, { cardId: 'we-042', count: 1 }] },
  { characterId: 'ch-041', cards: [{ cardId: 'am-010', count: 6 }, { cardId: 'am-020', count: 1 }, { cardId: 'ac-036', count: 1 }, { cardId: 'ac-032', count: 1 }, { cardId: 'ac-034', count: 1 }, { cardId: 'we-037', count: 1 }] },
  { characterId: 'ch-042', cards: [{ cardId: 'am-010', count: 6 }, { cardId: 'ac-028', count: 1 }, { cardId: 'ac-035', count: 1 }, { cardId: 'ac-030', count: 2 }] },
  { characterId: 'ch-043', cards: [{ cardId: 'am-010', count: 6 }, { cardId: 'it-001', count: 1 }, { cardId: 'ac-036', count: 1 }, { cardId: 'ac-032', count: 1 }, { cardId: 'we-042', count: 1 }] },
  // CH-044 through CH-051 use Mercenaries ammo cards (am-005/am-010/am-020)
  { characterId: 'ch-044', cards: [{ cardId: 'am-010', count: 4 }, { cardId: 'ac-037', count: 1 }, { cardId: 'we-043', count: 1 }, { cardId: 'ac-038', count: 4 }], useMercenariesAmmo: true },
  { characterId: 'ch-045', cards: [{ cardId: 'am-010', count: 6 }, { cardId: 'ac-039', count: 1 }, { cardId: 'ac-040', count: 1 }, { cardId: 'we-044', count: 1 }, { cardId: 'we-045', count: 1 }], useMercenariesAmmo: true },
  { characterId: 'ch-046', cards: [{ cardId: 'am-010', count: 6 }, { cardId: 'am-020', count: 1 }, { cardId: 'ac-037', count: 2 }, { cardId: 'we-045', count: 1 }], useMercenariesAmmo: true },
  { characterId: 'ch-047', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'we-046', count: 1 }, { cardId: 'we-047', count: 1 }, { cardId: 'we-045', count: 1 }], useMercenariesAmmo: true },
  { characterId: 'ch-048', cards: [{ cardId: 'am-010', count: 5 }, { cardId: 'am-020', count: 1 }, { cardId: 'we-044', count: 1 }, { cardId: 'we-047', count: 1 }, { cardId: 'ac-038', count: 2 }], useMercenariesAmmo: true },
  { characterId: 'ch-049', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'am-020', count: 1 }, { cardId: 'we-047', count: 2 }], useMercenariesAmmo: true },
  { characterId: 'ch-050', cards: [{ cardId: 'am-010', count: 5 }, { cardId: 'am-020', count: 1 }, { cardId: 'ac-025', count: 1 }, { cardId: 'we-044', count: 2 }, { cardId: 'ac-041', count: 1 }], useMercenariesAmmo: true },
  { characterId: 'ch-051', cards: [{ cardId: 'am-010', count: 7 }, { cardId: 'am-020', count: 1 }, { cardId: 'we-046', count: 1 }, { cardId: 'we-045', count: 1 }], useMercenariesAmmo: true },

  // PR-001 through PR-010 (custom fan characters from RESchar.pdf)
  { characterId: 'pr-001', cards: [{ cardId: 'we-013', count: 1 }, { cardId: 'we-004', count: 2 }, { cardId: 'am-010', count: 7 }] },
  { characterId: 'pr-002', cards: [{ cardId: 'we-003', count: 2 }, { cardId: 'we-004', count: 2 }, { cardId: 'it-003', count: 1 }, { cardId: 'am-010', count: 5 }] },
  { characterId: 'pr-003', cards: [{ cardId: 'it-001', count: 2 }, { cardId: 'ac-026', count: 1 }, { cardId: 'ac-029', count: 1 }, { cardId: 'am-010', count: 6 }] },
  { characterId: 'pr-004', cards: [{ cardId: 'ac-030', count: 1 }, { cardId: 'we-026', count: 2 }, { cardId: 'am-020', count: 1 }, { cardId: 'am-010', count: 6 }] },
  { characterId: 'pr-005', cards: [{ cardId: 'ac-040', count: 1 }, { cardId: 'ac-041', count: 1 }, { cardId: 'we-032', count: 2 }, { cardId: 'am-010', count: 6 }] },
  { characterId: 'pr-006', cards: [{ cardId: 'ac-039', count: 1 }, { cardId: 'ac-037', count: 1 }, { cardId: 'it-003', count: 1 }, { cardId: 'we-038', count: 1 }, { cardId: 'am-010', count: 6 }] },
  { characterId: 'pr-007', cards: [{ cardId: 'we-038', count: 1 }, { cardId: 'am-020', count: 2 }, { cardId: 'ac-037', count: 1 }, { cardId: 'am-010', count: 6 }] },
  { characterId: 'pr-008', cards: [{ cardId: 'ac-006', count: 1 }, { cardId: 'ac-003', count: 1 }, { cardId: 'we-009', count: 2 }, { cardId: 'it-003', count: 1 }, { cardId: 'ac-009', count: 1 }, { cardId: 'am-010', count: 4 }] },
  { characterId: 'pr-009', cards: [{ cardId: 'am-005', count: 7 }, { cardId: 'we-050', count: 2 }, { cardId: 'we-043', count: 1 }, { cardId: 'ac-051', count: 1 }], useMercenariesAmmo: true },
  { characterId: 'pr-010', cards: [{ cardId: 'we-050', count: 3 }, { cardId: 'we-049', count: 1 }, { cardId: 'ac-046', count: 2 }, { cardId: 'am-005', count: 4 }], useMercenariesAmmo: true },
];

/**
 * Get the custom starting inventory for a character, if defined.
 * Returns undefined if the character doesn't have a custom starting inventory.
 */
export function getCustomStartingInventory(characterId: string): CustomStartingInventoryEntry | undefined {
  return CUSTOM_STARTING_INVENTORIES.find(entry => entry.characterId === characterId);
}

/**
 * Check if a character should use Mercenaries ammo cards.
 * This applies to CH-044 through CH-051 when using custom starting inventories.
 */
export function usesMercenariesAmmoForCustomInventory(characterId: string): boolean {
  const entry = getCustomStartingInventory(characterId);
  return entry?.useMercenariesAmmo === true;
}

/**
 * Premier Edition Mercenary Mode Custom Starting Inventories (rulebook p.10).
 *
 * Unlike the RESchar.pdf table above, this uses the real Premier printings
 * (am-001/am-002, we-009, ac-011, …). Mercenary games always use this table for
 * the ten Premier Characters; other Characters fall back to the normal starter.
 */
export const PREMIER_MERCENARY_STARTING_INVENTORIES: ReadonlyArray<CustomStartingInventoryEntry> = [
  { characterId: 'ch-001', cards: [{ cardId: 'am-001', count: 7 }, { cardId: 'we-009', count: 2 }, { cardId: 'ac-011', count: 1 }] },
  { characterId: 'ch-002', cards: [{ cardId: 'am-001', count: 7 }, { cardId: 'we-009', count: 2 }, { cardId: 'ac-005', count: 1 }] },
  { characterId: 'ch-003', cards: [{ cardId: 'am-001', count: 6 }, { cardId: 'am-002', count: 2 }, { cardId: 'we-011', count: 2 }] },
  { characterId: 'ch-004', cards: [{ cardId: 'am-001', count: 7 }, { cardId: 'ac-002', count: 1 }, { cardId: 'we-015', count: 2 }] },
  { characterId: 'ch-005', cards: [{ cardId: 'am-001', count: 6 }, { cardId: 'ac-002', count: 1 }, { cardId: 'we-009', count: 2 }, { cardId: 'ac-005', count: 1 }] },
  { characterId: 'ch-006', cards: [{ cardId: 'am-001', count: 7 }, { cardId: 'ac-011', count: 2 }, { cardId: 'we-009', count: 1 }] },
  { characterId: 'ch-007', cards: [{ cardId: 'am-001', count: 6 }, { cardId: 'we-004', count: 4 }] },
  { characterId: 'ch-008', cards: [{ cardId: 'am-001', count: 7 }, { cardId: 'we-013', count: 1 }, { cardId: 'we-003', count: 2 }] },
  { characterId: 'ch-009', cards: [{ cardId: 'am-001', count: 7 }, { cardId: 'we-001', count: 2 }, { cardId: 'we-009', count: 1 }] },
  { characterId: 'ch-010', cards: [{ cardId: 'am-001', count: 7 }, { cardId: 'it-003', count: 1 }, { cardId: 'it-001', count: 1 }, { cardId: 'ac-003', count: 1 }] },
];

export function getPremierMercenaryStartingInventory(characterId: string): CustomStartingInventoryEntry | undefined {
  return PREMIER_MERCENARY_STARTING_INVENTORIES.find(entry => entry.characterId === characterId);
}
