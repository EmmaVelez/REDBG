import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { CUSTOM_CARDS } from '../data/custom';
import { FIRST_TIMER_PILES, STANDARD_MANSION_DECK, cardsForScenario, pilesForScenario } from '../data/cards';
import { setup } from './game';
import { computeDamage } from './explore';

/**
 * cwe-001 Punisher (fan WEAPON, prints WE-011, 60 Gold, 30 Ammo, 10 Damage):
 * "+10 Damage for every Infected revealed."
 *
 * Selected in the room's Custom Cards menu, its single copy shuffles into
 * the basic Handgun pile (`hg`) via the CW pile merge in pilesForScenario
 * (primary weapon tag 'gun'); unselected, it never enters the game.
 */

describe('cwe-001 Punisher data', () => {
  it('matches the print: Pistol, 60 Gold, 30 Ammo Requirement, 10 Damage, +10 per Infected revealed', () => {
    const def = CUSTOM_CARDS.find(c => c.id === 'cwe-001');
    expect(def).toBeDefined();
    expect(def!.name).toBe('Punisher');
    expect(def!.type).toBe('weapon');
    expect(def!.set).toBe('custom');
    expect(def!.printedCode).toBe('WE-011');
    expect(def!.cost).toBe(60);
    expect(def!.ammoReq).toBe(30);
    expect(def!.damage).toBe(10);
    expect(def!.copies).toBe(1);
    expect(def!.weaponTags).toEqual(['gun', 'pistol']);
    expect(def!.weaponEffects).toEqual([{ kind: 'plusDamagePerInfectedBattled', amount: 10 }]);
    expect(existsSync('src/data/CARD-ART/CWE-001.webp')).toBe(true);
  });
});

describe('cwe-001 Punisher room-menu selection', () => {
  it('shuffles its single copy into the basic Handgun pile when selected', () => {
    const piles = pilesForScenario('firstTimer', { customCards: ['cwe-001'] });
    const hg = piles.find(p => p.pileId === 'hg');
    expect(hg).toBeDefined();
    expect(hg!.cardIds.filter(id => id === 'cwe-001')).toHaveLength(1);
    // Merged into the existing pile, not a pile of its own.
    expect(hg!.cardIds).toContain('we-009');
    expect(hg!.cardIds).toContain('we-010');
    expect(piles.some(p => p.pileId === 'custom-cwe-001')).toBe(false);
    expect(piles).toHaveLength(pilesForScenario('firstTimer').length);
  });

  it('stays out of the Handgun pile when not selected', () => {
    const piles = pilesForScenario('firstTimer', { customCards: [] });
    const hg = piles.find(p => p.pileId === 'hg');
    expect(hg?.cardIds).not.toContain('cwe-001');
  });

  it('joins the card pool only when selected', () => {
    expect(cardsForScenario('firstTimer', { customCards: ['cwe-001'] }).some(c => c.id === 'cwe-001')).toBe(true);
    expect(cardsForScenario('firstTimer', { customCards: [] }).some(c => c.id === 'cwe-001')).toBe(false);
    expect(cardsForScenario('firstTimer').some(c => c.id === 'cwe-001')).toBe(false);
  });

  it('setup deals exactly one copy into the Handgun pile when selected', () => {
    const state = setup(
      {
        seed: 11,
        players: [
          { name: 'Hero', controller: 'human', characterCardId: 'ch-002' },
          { name: 'Foe', controller: 'human', characterCardId: 'ch-003' },
        ],
      },
      cardsForScenario('firstTimer', { customCards: ['cwe-001'] }),
      pilesForScenario('firstTimer', { customCards: ['cwe-001'] }),
      STANDARD_MANSION_DECK,
    );
    const hgCards = state.marketPiles['hg']?.cards ?? [];
    const punishers = hgCards.filter(id => state.cards[id]?.cardId === 'cwe-001');
    expect(punishers).toHaveLength(1);
  });
});

describe('cwe-001 Punisher effect', () => {
  it('adds +10 Damage per Infected revealed in the battle', () => {
    const def = CUSTOM_CARDS.find(c => c.id === 'cwe-001')!;
    const weapon = [{ damage: def.damage ?? 0, ammoReq: def.ammoReq ?? 0, weaponEffects: def.weaponEffects }];
    expect(computeDamage({ weapons: weapon, ammo: 30, bonusDamage: 0, infectedBattledThisTurn: 1 })).toBe(20);
    expect(computeDamage({ weapons: weapon, ammo: 30, bonusDamage: 0, infectedBattledThisTurn: 2 })).toBe(30);
    expect(computeDamage({ weapons: weapon, ammo: 30, bonusDamage: 0, infectedBattledThisTurn: 3 })).toBe(40);
    expect(computeDamage({ weapons: weapon, ammo: 30, bonusDamage: 0, infectedBattledThisTurn: 0 })).toBe(10);
  });
});
