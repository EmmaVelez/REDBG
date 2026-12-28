import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_CARDS } from './cards';
import { CUSTOM_CARDS } from './custom';
import {
  BACK_FOR_MORE_CARDS,
  BACK_FOR_MORE_CAMPAIGN_SKILLS,
  BACK_FOR_MORE_IDS,
  BACK_FOR_MORE_LOCATIONS,
  BACK_FOR_MORE_NEW_CARDS,
} from './backForMore';

/** The 229 cards printed in the Back For More checklist. */
const EXPANSION_IDS = BACK_FOR_MORE_IDS.filter(id => id !== 'b4m-we-008p');
const byId = new Map(BACK_FOR_MORE_CARDS.map(c => [c.id, c]));

describe('Back For More - inventory and ids', () => {
  it('has the full 229-card checklist plus the Albert 01-R promo print', () => {
    expect(EXPANSION_IDS).toHaveLength(229);
    expect(BACK_FOR_MORE_IDS).toHaveLength(230);
    expect(BACK_FOR_MORE_NEW_CARDS).toHaveLength(213);
    expect(new Set(BACK_FOR_MORE_IDS).size).toBe(BACK_FOR_MORE_IDS.length);
  });

  it('uses the b4m-<type>-<printed number> family and never b4mc', () => {
    for (const card of BACK_FOR_MORE_CARDS) {
      expect(card.id).toMatch(/^b4m-(ch|it|am|ac|cs|we|lo|ma)-[0-9]{3}(jm|cm|p)?$/);
      expect(card.id).not.toContain('b4mc');
    }
  });

  it('does not collide with an official card id', () => {
    const official = new Set(ALL_CARDS.map(c => c.id));
    for (const id of BACK_FOR_MORE_IDS) expect(official.has(id)).toBe(false);
  });

  it('has the printed checklist counts per card type', () => {
    const count = (type: string): number => BACK_FOR_MORE_CARDS.filter(c => c.type === type).length;
    expect(count('character')).toBe(25);
    expect(count('item')).toBe(3 + 1); // 3 items + MA-085 Item Crate
    expect(count('ammunition')).toBe(3);
    expect(count('action')).toBe(17);
    expect(count('weapon')).toBe(26 + 1); // 26 weapons + the promo
    expect(count('campaignSkill')).toBe(30);
    expect(count('b4mLocation')).toBe(24);
    expect(BACK_FOR_MORE_CARDS.filter(c => c.mansion === true)).toHaveLength(101);
  });

  it('keeps the card-list copy counts', () => {
    expect(byId.get('b4m-am-001')?.copies).toBe(28);
    expect(byId.get('b4m-am-002')?.copies).toBe(14);
    expect(byId.get('b4m-am-003')?.copies).toBe(14);
    expect(byId.get('b4m-it-001')?.copies).toBe(4);
    expect(byId.get('b4m-it-002')?.copies).toBe(1);
    expect(byId.get('b4m-it-003')?.copies).toBe(8);
    expect(byId.get('b4m-we-001')?.copies).toBe(10);
    expect(byId.get('b4m-we-003')?.copies).toBe(6);
    expect(byId.get('b4m-we-019')?.copies).toBe(4);
    expect(byId.get('b4m-ch-024')?.copies).toBe(2);
    expect(byId.get('b4m-ch-025')?.copies).toBe(2);
    expect(byId.get('b4m-ac-001')?.copies).toBe(6);
    expect(byId.get('b4m-ma-001')?.copies).toBe(6);
    expect(byId.get('b4m-ma-081')?.copies).toBe(8);
  });
});

describe('Back For More - normalized legacy customs', () => {
  it('moved the fan characters to their printed numbers', () => {
    expect(CUSTOM_CARDS.find(c => c.id === 'b4m-ch-003')?.name).toBe('Jake Muller');
    expect(CUSTOM_CARDS.find(c => c.id === 'b4m-ch-010')?.name).toBe('Piers Nivans');
    expect(CUSTOM_CARDS.find(c => c.id === 'b4m-ch-011')?.name).toBe('Piers Nivans');
    expect(CUSTOM_CARDS.find(c => c.id === 'b4m-ch-012')?.name).toBe('Piers Nivans');
    expect(byId.get('b4m-ch-019')?.name).toBe('Ada Wong');
    expect(CUSTOM_CARDS.find(c => c.id === 'b4m-ch-002')?.name).toBe('Jake Muller');
  });

  it('moved Remote Bomb to WE-025 and kept the Albert promo distinct', () => {
    expect(CUSTOM_CARDS.find(c => c.id === 'b4m-we-025')?.name).toBe('Remote Bomb');
    expect(CUSTOM_CARDS.find(c => c.id === 'b4m-we-008p')?.name).toBe('Albert 01-R');
    expect(CUSTOM_CARDS.some(c => c.id === 'b4m-we-001')).toBe(false);
    expect(CUSTOM_CARDS.some(c => c.id === 'b4m-we-002')).toBe(false);
  });
});

describe('Back For More - data integrity', () => {
  it('ships art for every expansion card', () => {
    for (const id of EXPANSION_IDS) {
      expect(existsSync(`src/data/CARD-ART/${id.toUpperCase()}.webp`), id).toBe(true);
    }
  });

  it('records the printed code for every data-only card', () => {
    for (const card of BACK_FOR_MORE_NEW_CARDS) {
      expect(card.printedCode, card.id).toBeTypeOf('string');
      const expected = card.id.replace('b4m-', '').toUpperCase();
      expect(card.printedCode, card.id).toBe(expected);
    }
  });

  it('gives every card a name, rules text and at least one copy', () => {
    for (const card of BACK_FOR_MORE_CARDS) {
      expect(card.name.length, card.id).toBeGreaterThan(0);
      expect(card.text.length, card.id).toBeGreaterThan(0);
      expect(card.copies, card.id).toBeGreaterThan(0);
      expect(card.set, card.id).toBe('custom');
    }
  });

  it('gives every Infected its three printed stats', () => {
    for (const card of BACK_FOR_MORE_CARDS.filter(c => c.mansion === true && c.type === 'infected')) {
      expect(card.hp, card.id).toBeTypeOf('number');
      expect(card.attack, card.id).toBeTypeOf('number');
      expect(card.decorations, card.id).toBeTypeOf('number');
    }
  });

  it('gives every Campaign Skill a point cost and a Decoration requirement', () => {
    const skills = BACK_FOR_MORE_CARDS.filter(c => c.type === 'campaignSkill');
    expect(skills).toHaveLength(30);
    for (const skill of skills) {
      expect(skill.skillPointCost, skill.id).toBeTypeOf('number');
      expect(skill.skillPointCost ?? 0, skill.id).toBeGreaterThan(0);
      expect(skill.decorationRequirement, skill.id).toBeTypeOf('number');
      expect(skill.decorationRequirement ?? -1, skill.id).toBeGreaterThanOrEqual(0);
    }
    // CS-008 Defense Lv.2 is the only 0-requirement Skill.
    expect(skills.filter(s => s.decorationRequirement === 0).map(s => s.id)).toEqual(['b4m-cs-008']);
  });

  it('has a Final Battle BOSS for every Chapter 3 Location', () => {
    const chapter3: ReadonlyArray<readonly [string, string]> = [
      ['b4m-lo-006', 'b4m-ma-051'],
      ['b4m-lo-012', 'b4m-ma-056'],
      ['b4m-lo-018', 'b4m-ma-079'],
      ['b4m-lo-024', 'b4m-ma-082'],
    ];
    for (const [locationId, bossId] of chapter3) {
      const location = BACK_FOR_MORE_LOCATIONS.find(l => l.id === locationId);
      expect(location, locationId).toBeDefined();
      expect(location?.text.toLowerCase(), locationId).toContain('final battle');
      expect(BACK_FOR_MORE_IDS, bossId).toContain(bossId);
    }
  });

  it('gives every Location its printed rules text', () => {
    for (const location of BACK_FOR_MORE_LOCATIONS) {
      expect(location.text.length, location.id).toBeGreaterThan(0);
    }
  });

  it('encodes the four printed Assist cards', () => {
    const assists = BACK_FOR_MORE_CARDS.filter(c => c.assist !== undefined);
    expect(assists.map(c => c.id).sort()).toEqual([
      'b4m-ac-003', 'b4m-ac-017', 'b4m-we-016', 'b4m-we-019',
    ]);
    const byId = new Map(assists.map(c => [c.id, c.assist!]));
    expect(byId.get('b4m-ac-003')?.effect).toEqual({ kind: 'bottomRevealedIfTougher' });
    expect(byId.get('b4m-ac-017')?.effect).toEqual({ kind: 'topRevealedNoDamage' });
    expect(byId.get('b4m-we-016')?.effect).toEqual({ kind: 'explorePlusDamage', amount: 10 });
    expect(byId.get('b4m-we-019')?.effect).toEqual({ kind: 'explorePlusDamage', amount: 10 });
    expect(byId.get('b4m-we-016')?.cost).toBe('discardSelf');
    expect(byId.get('b4m-ac-003')?.cost).toBe('trashSelf');
  });

  it('gives every weapon its printed ammo/damage or X-ammo marker', () => {
    for (const card of BACK_FOR_MORE_CARDS.filter(c => c.type === 'weapon')) {
      if (card.xAmmo === true) {
        expect(card.ammoReq, card.id).toBe(0);
        expect(card.damage, card.id).toBe(0);
      } else {
        expect(card.ammoReq, card.id).toBeTypeOf('number');
        expect(card.damage, card.id).toBeTypeOf('number');
      }
      expect(card.weaponTags?.length ?? 0, card.id).toBeGreaterThan(0);
    }
  });

  it('gives every campaign skill its printed skill-point cost and decoration requirement', () => {
    expect(BACK_FOR_MORE_CAMPAIGN_SKILLS).toHaveLength(30);
    for (const card of BACK_FOR_MORE_CAMPAIGN_SKILLS) {
      expect(card.skillPointCost, card.id).toBeGreaterThan(0);
      expect(card.decorationRequirement, card.id).toBeGreaterThanOrEqual(0);
    }
    // Defense Lv.2 is the one printed 0 requirement.
    expect(byId.get('b4m-cs-008')?.decorationRequirement).toBe(0);
  });

  it('has all 24 Locations', () => {
    expect(BACK_FOR_MORE_LOCATIONS).toHaveLength(24);
    for (const card of BACK_FOR_MORE_LOCATIONS) {
      expect(card.text.length, card.id).toBeGreaterThan(20);
    }
  });

  it('prints the canonical names and stats', () => {
    expect(byId.get('b4m-ch-001')).toMatchObject({ name: 'Jake Muller', maxHp: 80, level1At: 1, level2At: 5 });
    expect(byId.get('b4m-we-003')).toMatchObject({ name: 'Standard Sidearm 909', ammoReq: 20, damage: 10, cost: 20 });
    expect(byId.get('b4m-we-009')).toMatchObject({ name: 'Assault Rifle RN', xAmmo: true, ammoCap: 40 });
    expect(byId.get('b4m-ac-003')).toMatchObject({ name: 'Assault or Assist', cost: 40, bonuses: { cards: 2 } });
    expect(byId.get('b4m-ma-001')).toMatchObject({ name: "J'avo", hp: 15, attack: 10, decorations: 1 });
    expect(byId.get('b4m-ma-023jm')).toMatchObject({ name: 'Noga-Let (J\'avo Mutation)', hp: 25, attack: 20, decorations: 2 });
  });

  it('wires the printed Items, Actions and Weapons to engine effects', () => {
    expect(byId.get('b4m-it-001')?.itemEffects).toEqual([{ kind: 'healFixed20OrTrashWithSecondFor60' }]);
    expect(byId.get('b4m-it-002')?.itemEffects).toEqual([{ kind: 'healToFull' }]);

    expect(byId.get('b4m-ac-001')?.actionEffects).toEqual([{ kind: 'trashUpToFromHandOrDiscard', max: 2, draw: 1 }]);
    expect(byId.get('b4m-ac-004')?.actionEffects).toEqual([{ kind: 'nextItemGoesToHand' }]);
    expect(byId.get('b4m-ac-005')?.actionEffects).toEqual([{ kind: 'healOnFirstGainThisTurn', amount: 10 }]);
    expect(byId.get('b4m-ac-008')?.actionEffects).toEqual([{ kind: 'weaponDamagePerAttachedInfected', amount: 5, per: 3 }]);
    expect(byId.get('b4m-ac-009')?.actionEffects).toEqual([{ kind: 'allWeaponsDamageThisTurn', amount: 5, highAmount: 10, hpThreshold: 80 }]);
    expect(byId.get('b4m-ac-010')?.actionEffects).toEqual([{ kind: 'attachToCharacterAndBeginTurnBonus', amount: 20 }]);
    expect(byId.get('b4m-ac-013')?.actionEffects).toEqual([{ kind: 'endOfTurnPeekAndGiveHand' }]);
    expect(byId.get('b4m-ac-014')?.actionEffects).toEqual([{ kind: 'choosePlayerDrawCard' }]);
    expect(byId.get('b4m-ac-015')?.actionEffects).toEqual([{ kind: 'weaponsGainedGoToPlayArea' }]);
    expect(byId.get('b4m-ac-016')?.actionEffects).toEqual([{ kind: 'discardSelfFromPlayForWeaponFromDiscard' }]);
    expect(byId.get('b4m-ac-002')?.actionEffects).toEqual([{ kind: 'trashHandThenOptionalShufflePile' }]);
    expect(byId.get('b4m-ac-006')?.actionEffects).toEqual([{ kind: 'hunnigansResearch' }]);
    expect(byId.get('b4m-ac-007')?.actionEffects).toEqual([{ kind: 'trashHandGainActionIfCostAboveZero' }]);
    expect(byId.get('b4m-ac-011')?.actionEffects).toEqual([{ kind: 'gainActionAndExploreMustUseAll' }]);
    expect(byId.get('b4m-ac-012')?.actionEffects).toEqual([{ kind: 'moveOtherPlayerDiscardToInventoryTop' }]);

    expect(byId.get('b4m-we-001')?.weaponEffects).toEqual([{ kind: 'onDefeatOptionalGoldTrashAtTurnEnd', amount: 10 }]);
    expect(byId.get('b4m-we-002')?.weaponEffects).toEqual([{ kind: 'plusDamagePerOtherKnifeUsedThisTurn', amount: 5 }]);
    expect(byId.get('b4m-we-003')?.weaponEffects).toEqual([{ kind: 'selfPlusDamageTrashAtTurnEnd', amount: 10 }]);
    expect(byId.get('b4m-we-004')?.weaponEffects).toEqual([{ kind: 'payAmmoForDamage', ammoCost: 20, amount: 20 }]);
    expect(byId.get('b4m-we-005')?.weaponEffects).toEqual([{ kind: 'trashAmmoFromPlayAreaOnUse', count: 1 }]);
    expect(byId.get('b4m-we-007')?.weaponEffects).toEqual([{ kind: 'gainCardsAndActions', cards: 1, actions: 1 }]);
    expect(byId.get('b4m-we-012')?.weaponEffects).toEqual([{ kind: 'grantExplores', amount: 1 }, { kind: 'plusDamagePerInfectedBattled', amount: 5 }]);
    expect(byId.get('b4m-we-014')?.weaponEffects).toEqual([{ kind: 'revealFromMansionBottom' }]);
    expect(byId.get('b4m-we-017')?.weaponEffects).toEqual([{ kind: 'plusDamagePerOtherMeleeUsedThisTurn', amount: 5 }]);
    expect(byId.get('b4m-we-018')?.weaponEffects).toEqual([{ kind: 'grantExplores', amount: 1 }, { kind: 'moveLowHpInfectedToMansionTop', hpThreshold: 20 }]);
    expect(byId.get('b4m-we-024')?.weaponEffects).toEqual([{ kind: 'explosivesToDiscardInsteadOfTrash' }]);
    for (const id of ['b4m-we-020', 'b4m-we-022', 'b4m-we-026']) {
      expect(byId.get(id)?.weaponEffects).toEqual([{ kind: 'trashAfterUse' }]);
    }
    expect(byId.get('b4m-we-023')?.weaponEffects).toEqual([
      { kind: 'plusDamagePerInfectedBattled', amount: 5 },
      { kind: 'trashAfterUse' },
    ]);
    expect(byId.get('b4m-we-006')?.weaponEffects).toEqual([{ kind: 'plusDamageIfMultiplePistols', amount: 10 }]);
    expect(byId.get('b4m-we-008')?.weaponEffects).toEqual([{ kind: 'onDefeatGainGoldThisTurn', amount: 20 }]);
    expect(byId.get('b4m-we-009')?.weaponEffects).toEqual([{ kind: 'buffOtherWeaponsByTagThisTurn', tag: 'knife', amount: 5 }]);
    expect(byId.get('b4m-we-010')?.weaponEffects).toEqual([{ kind: 'buffOtherWeaponsByTagThisTurn', tag: 'explosive', amount: 10 }]);
    expect(byId.get('b4m-we-011')?.weaponEffects).toEqual([
      { kind: 'grantExplores', amount: 1 },
      { kind: 'grantExploreAndSuppressLowHpInfected', hpThreshold: 30, trashAfterUse: false, count: 1 },
    ]);
    expect(byId.get('b4m-we-013')?.weaponEffects).toEqual([
      { kind: 'grantExplores', amount: 2 },
      { kind: 'grantExploreAndSuppressLowHpInfected', hpThreshold: 30, trashAfterUse: false, count: 2 },
    ]);
    expect(byId.get('b4m-we-015')?.weaponEffects).toEqual([{ kind: 'revealFromMansionTopOrBottom' }]);
    expect(byId.get('b4m-we-021')?.weaponEffects).toEqual([
      { kind: 'grantExplores', amount: 1 },
      { kind: 'trashAfterUse' },
      { kind: 'optionalBottomRevealedLowHpInfected', hpThreshold: 40 },
    ]);
    // The machine guns no longer carry the tag they buff.
    expect(byId.get('b4m-we-009')?.weaponTags).toEqual(['gun', 'machineGun']);
    expect(byId.get('b4m-we-010')?.weaponTags).toEqual(['gun', 'machineGun']);
  });
});