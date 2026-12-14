import type { CardDef } from '../types';
import type { ScenarioId } from './cards';
import { PREMIER_CARDS, FIRST_TIMER_PILES, STARTING_DECK, MANSION_EXTRA_ITEM_IDS, FIRST_TIMER_SCENARIO_ID, pilesForScenario, cardsForScenario, scenarioGroup, scenarioBaseSets, SCENARIOS, MERCENARIES_BASIC_RESOURCES, MERCENARIES_BASIC_RESOURCE_CARDS, THE_CULT_MANSION, TRIBAL_TECHNOLOGY_MANSION, MAJINI_ROCK_MANSION, MERCENARY_DIFFICULTY_MANSIONS, MERCENARY_DIFFICULTIES, mercenaryDifficultyMansionFor, supportsMercenaryDifficulty } from './cards';
import { MERCENARIES_CARDS } from './mercenaries';

const byId = new Map(PREMIER_CARDS.map(c => [c.id, c]));
const card = (id: string): CardDef => {
  const c = byId.get(id);
  if (c === undefined) throw new Error('missing ' + id);
  return c;
};
const pile = (pileId: string): { pileId: string; cardIds: readonly string[] } => {
  const p = FIRST_TIMER_PILES.find(x => x.pileId === pileId);
  if (p === undefined) throw new Error('missing pile ' + pileId);
  return p;
};

test('database size and uniqueness', () => {
  expect(PREMIER_CARDS.length).toBe(75);
  const ids = PREMIER_CARDS.map(c => c.id);
  expect(new Set(ids).size).toBe(75);
});

test('all ids follow the printed numbering scheme', () => {
  for (const card of PREMIER_CARDS) {
    expect(card.id).toMatch(/^(we|am|ac|it|ch|ma|pr)-\d{3}$/);
  }
});

test('every card has required base fields', () => {
  for (const card of PREMIER_CARDS) {
    expect(['premier', 'promo']).toContain(card.set);
    expect(['character', 'weapon', 'ammunition', 'action', 'item', 'infected', 'token', 'event']).toContain(card.type);
    expect(card.copies).toBeGreaterThanOrEqual(1);
    expect(card.text).not.toBe('');
  }
});

test('character data', () => {
  expect(card('ch-008')).toEqual(expect.objectContaining({ maxHp: 120, level2At: 4 }));
  expect(card('ch-009')).toEqual(expect.objectContaining({ maxHp: 80, level2At: 8 }));
  expect(card('ch-001')).toEqual(expect.objectContaining({ maxHp: 100 }));
  expect(card('ch-002')).toEqual(expect.objectContaining({ maxHp: 80 }));

  for (const character of PREMIER_CARDS.filter(c => c.type === 'character')) {
    const levels = character.levels;
    const abilities = character.abilities;
    if (levels === undefined || abilities === undefined) throw new Error('missing levels/abilities: ' + character.id);
    // Promo characters may have a single level tier (PR-002 Jill: L1 only at
    // 8 decorations) and L2 tiers that pack two effects (PR-001) = 3 entries.
    expect(levels.length).toBeGreaterThanOrEqual(1);
    expect(abilities.length).toBeGreaterThanOrEqual(1);
    expect(levels[0]?.level).toBe(1);
    if (levels.length > 1) expect(levels[1]?.level).toBe(2);
  }
});

test('chris and jill machine abilities', () => {
  expect(card('ch-008').abilities).toEqual([{ kind: 'noHealingNoNonInfectedAttach', level: 1 }, { kind: 'weaponPlusDamagePerInfectedFought', amount: 5, level: 2 }]);
  expect(card('ch-009').abilities).toEqual([{ kind: 'explosivesPlusDamage', amount: 5, level: 1 }, { kind: 'explosivesGoToDiscardInsteadOfTrash', level: 2 }]);
});

test('ammunition data', () => {
  expect(card('am-001')).toEqual(expect.objectContaining({ cost: 0, copies: 28, bonuses: { ammo: 10, gold: 10 } }));
  expect(card('am-002')).toEqual(expect.objectContaining({ cost: 30, copies: 15 }));
  expect(card('am-003')).toEqual(expect.objectContaining({ cost: 60, copies: 15 }));
});

test('starting deck weapons', () => {
  expect(card('we-009')).toEqual(expect.objectContaining({ cost: 20, ammoReq: 20, damage: 10, copies: 9 }));
  expect(card('we-004')).toEqual(expect.objectContaining({ cost: 0, ammoReq: 0, damage: 5, copies: 11 }));
});

test('three confirmed weapon stats', () => {
  expect(card('we-006')).toEqual(expect.objectContaining({ cost: 90, ammoReq: 50, damage: 50, copies: 5 }));
  expect(card('we-010')).toEqual(expect.objectContaining({ cost: 60, ammoReq: 30, damage: 20, copies: 1 }));
  expect(card('we-016')).toEqual(expect.objectContaining({ cost: 90, ammoReq: 70, damage: 30, copies: 1 }));
});

test('weapon effects map to union kinds', () => {
  expect(card('we-014').weaponEffects).toEqual([{ kind: 'instantKillAtOrBelowHp', hp: 40 }, { kind: 'grantExplores', amount: 1 }]);
  expect(card('we-015').weaponEffects).toEqual([{ kind: 'revealTopOfInventoryCostGate', threshold: 40, amount: 30 }]);
  expect(card('we-012').weaponEffects).toEqual([{ kind: 'plusDamageIfAmmoAbove', threshold: 100, amount: 30 }]);
  // Gatling Gun is an X-ammo weapon: its damage IS the Ammo the player
  // allocates, so it carries no static damage effect.
  expect(card('we-007').xAmmo).toBe(true);
  expect(card('we-007').weaponEffects).toBeUndefined();
  expect(card('we-010').weaponEffects).toEqual([{ kind: 'plusDamagePerExtraWeapon', amount: 20 }]);
});

test('token weapons are not for sale', () => {
  expect(card('we-007')).not.toHaveProperty('cost');
  expect(card('we-008')).not.toHaveProperty('cost');
  for (const pile of FIRST_TIMER_PILES) {
    expect(pile.cardIds).not.toContain('we-007');
    expect(pile.cardIds).not.toContain('we-008');
  }
});

test('uroboros is the endgame boss', () => {
  expect(card('ma-010')).toEqual(expect.objectContaining({ hp: 90, attack: 70, decorations: 8, copies: 1 }));
  expect(card('ma-010').infectedEffects).toEqual([{ kind: 'shuffleBackIfNotDefeated' }]);
});

test('confirmed infected stats', () => {
  expect(card('ma-002')).toEqual(expect.objectContaining({ hp: 20, attack: 10, decorations: 1 }));
  expect(card('ma-003')).toEqual(expect.objectContaining({ hp: 15, attack: 10, decorations: 1, infectedEffects: [{ kind: 'noActionsNextTurnOfAPlayerOnDefeat' }] }));
  expect(card('ma-005')).toEqual(expect.objectContaining({ hp: 10, attack: 10, decorations: 1 }));
  expect(card('ma-006')).toEqual(expect.objectContaining({ hp: 40, attack: 30, decorations: 3 }));
  expect(card('ma-015')).toEqual(expect.objectContaining({ hp: 25, attack: 10, decorations: 2 }));
  expect(card('ma-017')).toEqual(expect.objectContaining({ hp: 30, attack: 25, decorations: 3, infectedEffects: [{ kind: 'skipNextTurnOfAPlayerOnDefeat' }] }));
});

test('gatling gun majini effect', () => {
  expect(card('ma-014').infectedEffects).toEqual([{ kind: 'plusDamagePerFull10AmmoOfAttacker', amount: 5 }]);
});

test('yellow herb is mansion-only', () => {
  expect(card('it-002')).toEqual(expect.objectContaining({ copies: 3, itemEffects: [{ kind: 'plusMaxHp', amount: 10 }] }));
  expect(card('it-001')).toEqual(expect.objectContaining({ cost: 20, itemEffects: [{ kind: 'healFixed20OrTrashWithSecondFor60' }] }));
  expect(card('it-003')).toEqual(expect.objectContaining({ cost: 60, itemEffects: [{ kind: 'healToFull' }] }));
});

test('key action cards', () => {
  expect(card('ac-002')).toEqual(expect.objectContaining({ cost: 50, actionEffects: [{ kind: 'allWeaponsPlusDamageThisTurn', amount: 10 }] }));
  expect(card('ac-006')).toEqual(expect.objectContaining({ cost: 50, bonuses: { buys: 1, cards: 1, gold: 20 } }));
  expect(card('ac-005').actionEffects).toEqual([{ kind: 'recoverWeaponFromDiscardToHand' }]);
});

test('tokens grant the right weapons', () => {
  expect(card('ma-012').tokenEffects).toEqual([{ kind: 'gainWeaponAndTrashToken', weaponCardId: 'we-008' }]);
  expect(card('ma-013').tokenEffects).toEqual([{ kind: 'gainWeaponAndTrashToken', weaponCardId: 'we-007' }]);
});

test('eighteen piles', () => {
  expect(FIRST_TIMER_PILES.length).toBe(18);
  const pileIds = FIRST_TIMER_PILES.map(p => p.pileId);
  expect(new Set(pileIds).size).toBe(18);
  for (const pile of FIRST_TIMER_PILES) {
    for (const cardId of pile.cardIds) {
      if (byId.get(cardId) === undefined) {
        throw new Error('missing ' + cardId);
      }
    }
  }
});

test('combined piles are the documented pairs', () => {
  expect([...pile('hg').cardIds].sort()).toEqual(['we-009', 'we-010'].sort());
  expect([...pile('kn').cardIds].sort()).toEqual(['we-004', 'we-005'].sort());
  expect([...pile('sh').cardIds].sort()).toEqual(['we-013', 'we-014'].sort());
  expect([...pile('rf').cardIds].sort()).toEqual(['we-015', 'we-016'].sort());
  expect([...pile('mg').cardIds].sort()).toEqual(['we-011', 'we-012'].sort());
});

test('single-card piles', () => {
  expect(pile('am10').cardIds).toEqual(['am-001']);
  expect(pile('am20').cardIds).toEqual(['am-002']);
  expect(pile('am30').cardIds).toEqual(['am-003']);
  expect(pile('herb').cardIds).toEqual(['it-001']);
  expect(pile('umb').cardIds).toEqual(['ac-007']);
  expect(pile('foyer').cardIds).toEqual(['ac-001']);
  expect(pile('escape').cardIds).toEqual(['ac-004']);
  expect(pile('aim').cardIds).toEqual(['ac-002']);
  expect(pile('smt').cardIds).toEqual(['ac-003']);
  expect(pile('merc').cardIds).toEqual(['ac-006']);
  expect(pile('reload').cardIds).toEqual(['ac-005']);
  expect(pile('grn').cardIds).toEqual(['we-001']);
  expect(pile('six').cardIds).toEqual(['we-006']);
});

test('market excludes mansion-only and off-scenario cards', () => {
  const marketCardIds = FIRST_TIMER_PILES.flatMap(p => p.cardIds);
  const excludedCardIds = ['we-002', 'we-003', 'we-007', 'we-008', 'ac-008', 'ac-009', 'ac-010', 'ac-011', 'ac-012', 'it-002', 'it-003'];
  for (const cardId of excludedCardIds) {
    expect(marketCardIds).not.toContain(cardId);
  }
});

test('mansion population', () => {
  const infectedCopies = PREMIER_CARDS.filter(c => c.type === 'infected').reduce((sum, c) => sum + c.copies, 0);
  const tokenCopies = PREMIER_CARDS.filter(c => c.type === 'token').reduce((sum, c) => sum + c.copies, 0);
  expect(infectedCopies).toBe(33);
  expect(tokenCopies).toBe(2);
  expect(MANSION_EXTRA_ITEM_IDS).toEqual(['it-002']);
  const yellowHerbCopies = card('it-002').copies;
  expect(yellowHerbCopies).toBe(3);
  expect(infectedCopies + tokenCopies + yellowHerbCopies).toBe(38);
});

test('starting deck matches the rulebook', () => {
  expect(STARTING_DECK).toEqual([{ cardId: 'am-001', count: 7 }, { cardId: 'we-009', count: 1 }, { cardId: 'we-004', count: 2 }]);
  for (const { cardId } of STARTING_DECK) {
    const c = byId.get(cardId);
    if (c === undefined) {
      throw new Error('missing ' + cardId);
    }
    expect(c.copies).toBeGreaterThanOrEqual(STARTING_DECK.find(d => d.cardId === cardId)!.count);
  }
});

test('weapon tags for character synergies', () => {
  expect(card('we-001').weaponTags).toEqual(expect.arrayContaining(['explosive']));
  expect(card('we-008').weaponTags).toEqual(expect.arrayContaining(['explosive']));
});

test('Mercenaries Basic Resources: the mapping is the five basic-resource roles', () => {
  expect(MERCENARIES_BASIC_RESOURCES).toEqual({
    am10: ['am-005'],
    am20: ['am-006'],
    am30: ['am-007'],
    hg: ['we-049'],
    kn: ['we-050'],
  });
  expect([...MERCENARIES_BASIC_RESOURCE_CARDS].sort()).toEqual(
    ['am-005', 'am-006', 'am-007', 'we-049', 'we-050'].sort(),
  );
  // every mapped card really is a Mercenaries card
  for (const id of MERCENARIES_BASIC_RESOURCE_CARDS) {
    expect(MERCENARIES_CARDS.some(c => c.id === id)).toBe(true);
  }
});

test('Mercenaries Basic Resources: replaces the scenario basic piles, keeps their ids', () => {
  const on = pilesForScenario('firstTimer', { mercenariesBasicResources: true });
  const at = (pileId: string) => on.find(p => p.pileId === pileId)?.cardIds;
  expect(at('am10')).toEqual(['am-005']);
  expect(at('am20')).toEqual(['am-006']);
  expect(at('am30')).toEqual(['am-007']);
  expect(at('hg')).toEqual(['we-049']);
  expect(at('kn')).toEqual(['we-050']);
  // non-basic piles are untouched
  expect(at('herb')).toEqual(['it-001']);
  expect(at('merc')).toEqual(['ac-006']);
  // the same scenario without the option keeps the Premier printings
  const off = pilesForScenario('firstTimer');
  expect(off.find(p => p.pileId === 'hg')?.cardIds).toEqual(['we-009', 'we-010']);
  expect(off.find(p => p.pileId === 'kn')?.cardIds).toEqual(['we-004', 'we-005']);
});

test('Mercenaries Basic Resources: pulls the Mercenaries defs into a base scenario', () => {
  const on = cardsForScenario('firstTimer', { mercenariesBasicResources: true });
  const ids = new Set(on.map(c => c.id));
  for (const id of MERCENARIES_BASIC_RESOURCE_CARDS) expect(ids.has(id)).toBe(true);
  // without the option a base scenario does NOT carry them
  const off = new Set(cardsForScenario('firstTimer').map(c => c.id));
  for (const id of MERCENARIES_BASIC_RESOURCE_CARDS) expect(off.has(id)).toBe(false);
  // an expansion scenario already had them
  const mercenaries = new Set(cardsForScenario('mercenaries').map(c => c.id));
  for (const id of MERCENARIES_BASIC_RESOURCE_CARDS) expect(mercenaries.has(id)).toBe(true);
});

test('Mercenaries Basic Resources: composes with custom cards', () => {
  const piles = pilesForScenario('firstTimer', { mercenariesBasicResources: true, customCards: ['cw-005'] });
  // the custom knife still merges into the basic knife pile, which now holds
  // the Mercenaries printing plus the custom card
  const kn = piles.find(p => p.pileId === 'kn');
  expect(kn?.cardIds).toContain('we-050');
  expect(kn?.cardIds).toContain('cw-005');
  const ids = new Set(cardsForScenario('firstTimer', { mercenariesBasicResources: true, customCards: ['cw-005'] }).map(c => c.id));
  expect(ids.has('am-005')).toBe(true);
  expect(ids.has('cw-005')).toBe(true);
});

describe('scenario groups (lobby picker)', () => {
  const counts = (): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const s of SCENARIOS) {
      const g = scenarioGroup(s.id as ScenarioId);
      out[g] = (out[g] ?? 0) + 1;
    }
    return out;
  };

  it('partitions every scenario into Story 39 / Campaign 15 / Mercenaries 24 / Versus 14', () => {
    expect(SCENARIOS).toHaveLength(92);
    expect(counts()).toEqual({ story: 39, campaign: 15, mercenaries: 24, versus: 14 });
  });

  it('spot-checks the mapping', () => {
    expect(scenarioGroup('firstTimer')).toBe('story');
    expect(scenarioGroup('initialHorror')).toBe('story');
    expect(scenarioGroup('lethalInjection')).toBe('story');
    expect(scenarioGroup('aLittleGunGoesALongWay')).toBe('story');
    expect(scenarioGroup('nightmare')).toBe('story');
    expect(scenarioGroup('neophyte')).toBe('story'); // Mercenaries-set Story Mode
    expect(scenarioGroup('goldenStandard')).toBe('story');
    expect(scenarioGroup('additionalBenefits')).toBe('story'); // Skill System scenario, Story group
    expect(scenarioGroup('biggerIsBetter')).toBe('story');
    expect(scenarioGroup('disposable')).toBe('story');
    expect(scenarioGroup('b4mJake1')).toBe('campaign');
    expect(scenarioGroup('b4mZombieApocalypse')).toBe('campaign'); // Classic Mansion
    expect(scenarioGroup('mercenaries')).toBe('mercenaries');
    expect(scenarioGroup('specialForces')).toBe('mercenaries'); // Premier Mercenary Mode
    expect(scenarioGroup('b4mZombieApocalypseMerc')).toBe('mercenaries');
    expect(scenarioGroup('quickTactics')).toBe('mercenaries');
    expect(scenarioGroup('infestedPoliceStation')).toBe('mercenaries');
    expect(scenarioGroup('infestedSupplyDepot')).toBe('mercenaries');
    expect(scenarioGroup('specialForcesOutbreak')).toBe('mercenaries');
    expect(scenarioGroup('outbreak')).toBe('versus');
    expect(scenarioGroup('quickAndEasy')).toBe('versus');
    expect(scenarioGroup('bigGunsBigExplosions')).toBe('versus');
    expect(scenarioGroup('dawnOfNightmares')).toBe('versus');
    expect(scenarioGroup('infectionBalance')).toBe('versus');
    expect(scenarioGroup('megaMoney')).toBe('versus');
    expect(scenarioGroup('aGunIsAGun')).toBe('versus');
    expect(scenarioGroup('iveCoveredWars')).toBe('versus');
  });

  it('labels the base sets each scenario is built on', () => {
    expect(scenarioBaseSets('firstTimer')).toBe('Premier');
    expect(scenarioBaseSets('specialForces')).toBe('Premier');
    expect(scenarioBaseSets('initialHorror')).toBe('Premier + Alliance');
    expect(scenarioBaseSets('lethalInjection')).toBe('Premier + Alliance');
    expect(scenarioBaseSets('partnersInEscape')).toBe('Premier + Alliance');
    expect(scenarioBaseSets('tacticalAdvance')).toBe('Premier + Alliance');
    expect(scenarioBaseSets('outbreak')).toBe('Premier + Outbreak');
    expect(scenarioBaseSets('nightmare')).toBe('Premier + Nightmare');
    expect(scenarioBaseSets('mercenaries')).toBe('Premier + Mercenaries');
    expect(scenarioBaseSets('quickAndEasy')).toBe('Premier');
    expect(scenarioBaseSets('bigGunsBigExplosions')).toBe('Premier');
    expect(scenarioBaseSets('iveCoveredWars')).toBe('Premier');
    expect(scenarioBaseSets('quickTactics')).toBe('Premier + Mercenaries');
    expect(scenarioBaseSets('drawPower')).toBe('Alliance + Mercenaries');
    expect(scenarioBaseSets('infestedPoliceStation')).toBe('Alliance + Nightmare');
    expect(scenarioBaseSets('specialForcesOutbreak')).toBe('Premier + Outbreak');
    expect(scenarioBaseSets('infestedShoppingMall')).toBe('Alliance');
    expect(scenarioBaseSets('neophyte')).toBe('Mercenaries');
    expect(scenarioBaseSets('additionalBenefits')).toBe('Mercenaries');
    expect(scenarioBaseSets('lawOfThieves')).toBe('Premier + Mercenaries');
    expect(scenarioBaseSets('oldMeetsNew')).toBe('Alliance + Mercenaries');
    expect(scenarioBaseSets('biggerIsBetter')).toBe('Premier + Nightmare');
    expect(scenarioBaseSets('biohazard')).toBe('Alliance + Nightmare');
    expect(scenarioBaseSets('disposable')).toBe('Premier + Alliance + Outbreak + Nightmare');
    expect(scenarioBaseSets('dawnOfNightmares')).toBe('Alliance + Outbreak');
    expect(scenarioBaseSets('explosionsAndFlames')).toBe('Premier + Alliance + Outbreak');
    expect(scenarioBaseSets('megaMoney')).toBe('Premier + Alliance + Outbreak');
    expect(scenarioBaseSets('aGunIsAGun')).toBe('Premier + Alliance + Outbreak');
    expect(scenarioBaseSets('infectionBalance')).toBe('Premier + Outbreak');
    expect(scenarioBaseSets('b4mAda2')).toBe('Back For More');
    expect(scenarioBaseSets('b4mNeoUmbrellaMerc')).toBe('Back For More');
  });
});

describe('Mercenaries difficulty mansions (RE5 rulebook pp.10-11 / Booklet v2 p.3)', () => {
  const total = (list: ReadonlyArray<{ cardId: string; count: number }>): number =>
    list.reduce((n, m) => n + m.count, 0);
  const counts = (list: ReadonlyArray<{ cardId: string; count: number }>): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const m of list) out[m.cardId] = (out[m.cardId] ?? 0) + m.count;
    return out;
  };

  test('the three presets match the booklet card-for-card', () => {
    // Easy "The Cult" [26]
    expect(counts(THE_CULT_MANSION)).toEqual({
      'ma-077': 1, 'ma-078': 1, 'ma-081': 3, 'ma-083': 3, 'ma-084': 3,
      'ma-086': 3, 'ma-093': 3, 'ma-094': 3, 'ma-095': 3, 'ma-096': 3,
    });
    // Normal "Tribal Technology" [30]
    expect(counts(TRIBAL_TECHNOLOGY_MANSION)).toEqual({
      'ma-075': 2, 'ma-076': 3, 'ma-077': 1, 'ma-078': 1, 'ma-082': 2,
      'ma-087': 3, 'ma-088': 3, 'ma-089': 3, 'ma-090': 3, 'ma-091': 3,
      'ma-097': 3, 'ma-098': 3,
    });
    // Hard "Majini Rock" [30]
    expect(counts(MAJINI_ROCK_MANSION)).toEqual({
      'ma-073': 3, 'ma-074': 3, 'ma-076': 3, 'ma-077': 1, 'ma-078': 1,
      'ma-079': 3, 'ma-080': 2, 'ma-082': 2, 'ma-085': 3, 'ma-092': 3,
      'ma-097': 3, 'ma-098': 3,
    });
  });

  test('printed totals: 26 / 30 / 30', () => {
    expect(total(THE_CULT_MANSION)).toBe(26);
    expect(total(TRIBAL_TECHNOLOGY_MANSION)).toBe(30);
    expect(total(MAJINI_ROCK_MANSION)).toBe(30);
  });

  test('every preset card resolves in the Mercenaries set; Red Executioner is the BOSS', () => {
    const mercIds = new Set(MERCENARIES_CARDS.map(c => c.id));
    for (const list of [THE_CULT_MANSION, TRIBAL_TECHNOLOGY_MANSION, MAJINI_ROCK_MANSION]) {
      // No duplicate entries within a preset.
      expect(new Set(list.map(m => m.cardId)).size).toBe(list.length);
      for (const m of list) expect(mercIds.has(m.cardId), m.cardId).toBe(true);
      // Each preset carries exactly one Red Executioner and one Chicken, and
      // never Uroboros Aheri (the default-mansion Story win).
      expect(counts(list)['ma-078']).toBe(1);
      expect(counts(list)['ma-077']).toBe(1);
      expect(counts(list)['ma-010']).toBeUndefined();
    }
    const boss = MERCENARIES_CARDS.find(c => c.id === 'ma-078');
    expect(boss?.infectedEffects?.some(e => e.kind === 'onNotDefeatedMoveHighestDecorationAttachedToBottomThenShuffle')).toBe(true);
  });

  test('the display registry lists Easy, Normal, Hard in order', () => {
    expect(MERCENARY_DIFFICULTIES.map(d => d.id)).toEqual(['theCult', 'tribalTechnology', 'majiniRock']);
    expect(MERCENARY_DIFFICULTIES.map(d => d.label)).toEqual(['Easy', 'Normal', 'Hard']);
    expect(MERCENARY_DIFFICULTIES.map(d => d.name)).toEqual(['The Cult', 'Tribal Technology', 'Majini Rock']);
    expect(MERCENARY_DIFFICULTIES[0]!.mansion).toBe(THE_CULT_MANSION);
    expect(MERCENARY_DIFFICULTIES[1]!.mansion).toBe(TRIBAL_TECHNOLOGY_MANSION);
    expect(MERCENARY_DIFFICULTIES[2]!.mansion).toBe(MAJINI_ROCK_MANSION);
    expect(mercenaryDifficultyMansionFor('theCult')).toBe(THE_CULT_MANSION);
    expect(mercenaryDifficultyMansionFor('tribalTechnology')).toBe(TRIBAL_TECHNOLOGY_MANSION);
    expect(mercenaryDifficultyMansionFor('majiniRock')).toBe(MAJINI_ROCK_MANSION);
    expect(MERCENARY_DIFFICULTY_MANSIONS.theCult).toBe(THE_CULT_MANSION);
  });

  test('applicability: exactly the 18 Mercenaries-mansion scenarios', () => {
    const supported = SCENARIOS.filter(s => supportsMercenaryDifficulty(s.id)).map(s => s.id);
    expect(supported.sort()).toEqual([
      'additionalBenefits', 'bigInventoryWins', 'buyingSpree', 'differentMethods',
      'drawPower', 'easyActions', 'everyWayOut', 'giveaway', 'goldenStandard',
      'handToHand', 'interaction', 'lawOfThieves', 'mercenaries', 'neophyte',
      'oldMeetsNew', 'quickTactics', 'standardPlay', 'weaponClub',
    ].sort());
    // Story scenarios on other mansions, Outbreak, Versus and B4M are excluded.
    for (const id of ['firstTimer', 'classicHorror', 'nightmare', 'outbreak', 'megaMoney', 'aGunIsAGun', 'specialForces', 'infestedPoliceStation', 'infestedShoppingMallOutbreak', 'b4mJake1', 'b4mNeoUmbrellaMerc', 'quickAndEasy']) {
      expect(supportsMercenaryDifficulty(id), id).toBe(false);
    }
    expect(supportsMercenaryDifficulty(undefined)).toBe(false);
    expect(supportsMercenaryDifficulty('notAScenario')).toBe(false);
  });
});
