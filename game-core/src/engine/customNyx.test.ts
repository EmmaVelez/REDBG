import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_CARDS } from '../data/cards';
import { ALLIANCE_CARDS } from '../data/alliance';
import { CUSTOM_CARDS } from '../data/custom';

/**
 * NYX (custom Mansion Infected, printed MA-025). The printed code collides
 * with Alliance's Duvalia, so the card uses the descriptive `nyx-` prefix.
 *
 * "When this infected is revealed, all non-exploring characters take 40 damage."
 */

const ID = 'nyx-001';

function def() {
  const d = CUSTOM_CARDS.find(c => c.id === ID);
  if (d === undefined) throw new Error(`missing ${ID} in CUSTOM_CARDS`);
  return d;
}

describe('nyx-001 NYX — data', () => {
  it('matches the printed card (80 Health, 60 Damage, 7 Decorations)', () => {
    expect(def()).toEqual(expect.objectContaining({
      id: ID,
      name: 'NYX',
      type: 'infected',
      set: 'custom',
      copies: 1,
      hp: 80,
      attack: 60,
      decorations: 7,
      infectedEffects: [{ kind: 'onRevealFlatDamageToNonExploringCharacters', amount: 40 }],
    }));
    expect(def().text).toBe('When this infected is revealed, all non-exploring characters take 40 damage.');
  });

  it('avoids the official MA-025 code (Alliance Duvalia)', () => {
    expect(ALLIANCE_CARDS.find(c => c.id === 'ma-025')?.name).toBe('Duvalia (Las Plagas)');
    expect(CUSTOM_CARDS.some(c => c.id === 'ma-025')).toBe(false);
  });

  it('is not part of ALL_CARDS — the custom-card toggle is the only way in', () => {
    expect(ALL_CARDS.some(c => c.id === ID)).toBe(false);
  });

  it('ships CARD-ART art for the client', () => {
    expect(existsSync(`src/data/CARD-ART/${ID.toUpperCase()}.webp`)).toBe(true);
  });
});