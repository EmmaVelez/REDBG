import { setup, startTurn, startTurnIfReady, checkWin } from './game';
import { PREMIER_CARDS, FIRST_TIMER_PILES, pilesForScenario, cardsForScenario, SCENARIOS, STANDARD_MANSION_DECK } from '../data/cards';
import type { GameSetup, GameState, CardInstance, CardDef, PlayerState } from '../types';

function def(id: string, over: Partial<CardDef> = {}): CardDef {
  return { id, name: id, type: 'weapon', set: 'premier', text: '', copies: 1, ...over } as CardDef;
}

const CARDS: ReadonlyArray<CardDef> = [
  def('ch-1', { type: 'character', maxHp: 100, level2At: 4, abilities: [{ kind: 'weaponPlusDamagePerInfectedFought', amount: 5, level: 1 }] }),
  def('ch-2', { type: 'character', maxHp: 80, level2At: 3 }),
  def('fch-008', { type: 'character', maxHp: 50, level1At: 0 }),
  def('ch-3', { type: 'character', maxHp: 80, level1At: 1, level2At: 7, abilities: [{ kind: 'gainKnifeAtTurnStart', level: 1 }, { kind: 'weaponTagPlusDamage', tag: 'knife', amount: 5, level: 2 }], levels: [{ level: 1, text: 'At beginning of your turn, may gain 1 Knife weapon.' }] }),
  def('am-1', { type: 'ammunition', copies: 28, bonuses: { ammo: 10, gold: 10 } }),
  def('we-1', { type: 'weapon', copies: 9, cost: 20, ammoReq: 20, damage: 10 }),
  def('we-4', { type: 'weapon', copies: 11, cost: 0, ammoReq: 0, damage: 5, weaponTags: ['melee', 'knife'] }),
  def('ma-1', { type: 'infected', copies: 3, hp: 20, attack: 20, decorations: 1 }),
  def('ma-10', { type: 'infected', copies: 2, hp: 90, attack: 70, decorations: 8, infectedEffects: [{ kind: 'shuffleBackIfNotDefeated' }] }),
  def('tk-1', { type: 'token', copies: 2, tokenEffects: [{ kind: 'gainWeaponAndTrashToken', weaponCardId: 'we-1' }] }),
  def('it-3', { type: 'item', copies: 3, itemEffects: [{ kind: 'plusMaxHp', amount: 10 }] }),
];

const PILES = [
  { pileId: 'hg', cardIds: ['we-1'] },
  { pileId: 'kn', cardIds: ['we-4'] },
];

function setup2(seed = 1, players: Array<{ name: string; characterCardId?: string }> = []): GameState {
  const spec: GameSetup = { seed, players: players.length ? players.map(p => ({ name: p.name, controller: 'human' as const, ...(p.characterCardId ? { characterCardId: p.characterCardId } : {}) })) : [{ name: 'P0', controller: 'human' }, { name: 'P1', controller: 'human' }] };
  return setup(spec, CARDS, PILES);
}

function p0(s: GameState): PlayerState {
  return s.seats[0] as PlayerState;
}

function p1(s: GameState): PlayerState {
  return s.seats[1] as PlayerState;
}

function seatMap(s: GameState, mutate: (p: PlayerState, i: number) => PlayerState): GameState {
  return { ...s, seats: s.seats.map(mutate) };
}

test('setup shape', () => {
  const s = setup2(1);
  expect(s.seats.length).toBe(2);
  expect(s.phase).toBe('main');
  expect(s.activeSeat).toBe(0);
  expect(s.turnNumber).toBe(1);
  // Turn 1 is produced by startTurn (that is where the turn-start pools are
  // applied), so the opening state is already one version in.
  expect(s.version).toBe(2);
  expect(s.seed).toBe(1);
  s.seats.forEach(seat => {
    expect(seat.hand.length).toBe(5);
    expect(seat.inventory.length).toBe(5);
    expect(seat.discard).toEqual([]);
    expect(seat.playArea).toEqual([]);
  });
});

test('setup starting deck contents', () => {
  const s = setup2(1);
  const all = [...p0(s).hand, ...p0(s).inventory];
  expect(all.filter(id => id.startsWith('am-1#')).length).toBe(7);
  expect(all.filter(id => id === 'we-1#s1_1').length).toBe(1);
  expect(all.filter(id => id.startsWith('we-4#')).length).toBe(2);
});

test('setup mansion', () => {
  const s = setup2(1);
  expect(s.mansionDeck.length).toBe(10);
  expect(s.mansionDeck).toContain('ma-1#1');
  expect(s.mansionDeck).not.toContain('we-1#1');
});

test('setup market', () => {
  const s = setup2(1);
  const m = s.marketPiles as Record<string, { pileId: string; cards: readonly string[] }>;
  const hg = m['hg'];
  const kn = m['kn'];
  if (hg === undefined || kn === undefined) throw new Error('missing pile');
  expect(hg.cards.length).toBe(9);
  expect(kn.cards.length).toBe(11);
  expect(new Set([...hg.cards, ...kn.cards])).toEqual(new Set([
    'we-1#1', 'we-1#2', 'we-1#3', 'we-1#4', 'we-1#5', 'we-1#6', 'we-1#7', 'we-1#8', 'we-1#9',
    'we-4#1', 'we-4#2', 'we-4#3', 'we-4#4', 'we-4#5', 'we-4#6', 'we-4#7', 'we-4#8', 'we-4#9', 'we-4#10', 'we-4#11',
  ]));
});

test('setup cardDefs + cards registry', () => {
  const s = setup2(1);
  const we1 = s.cardDefs['we-1'];
  const am = s.cards['am-1#s1_1'];
  const ma = s.cards['ma-10#2'];
  if (we1 === undefined || am === undefined || ma === undefined) throw new Error('missing card');
  expect(we1.damage).toBe(10);
  expect(am.cardId).toBe('am-1');
  expect(ma.cardId).toBe('ma-10');
});

test('setup character assignment with explicit ids', () => {
  const s = setup2(1, [{ name: 'A', characterCardId: 'ch-2' }, { name: 'B', characterCardId: 'ch-1' }]);
  expect(p0(s).characterInstanceId).toMatch(/^ch-2#/);
  expect(p1(s).characterInstanceId).toMatch(/^ch-1#/);
  expect(p0(s).hp).toBe(80);
  expect(p1(s).hp).toBe(100);
});

test('setup with classicHorror piles offers Longbow, First Aid Spray and Item Management', () => {
  const s = setup(
    {
      seed: 3,
      players: [
        { name: 'A', controller: 'human' },
        { name: 'B', controller: 'human' },
      ],
    },
    PREMIER_CARDS,
    pilesForScenario('classicHorror')
  );
  const pileIds = Object.keys(s.marketPiles);
  // Classic Horror replaces First-Timer-only cards: no Merchant/Six Shooter/
  // Escape, but includes the classic arsenal.
  expect(pileIds).toContain('longbow');
  expect(pileIds).toContain('spray');
  expect(pileIds).toContain('itemmgmt');
  expect(pileIds).toContain('sub');
  expect(pileIds).not.toContain('merc');
  expect(pileIds).not.toContain('six');
  expect(pileIds).not.toContain('escape');
  expect(pileIds).not.toContain('rf');
  expect(pileIds).toHaveLength(18);
});

test('setup with whaddyaBuyin piles offers The Merchant, Submission and rifles', () => {
  const s = setup(
    {
      seed: 3,
      players: [
        { name: 'A', controller: 'human' },
        { name: 'B', controller: 'human' },
      ],
    },
    PREMIER_CARDS,
    pilesForScenario('whaddyaBuyin')
  );
  const pileIds = Object.keys(s.marketPiles);
  expect(pileIds).toContain('merc');
  expect(pileIds).toContain('reload');
  expect(pileIds).toContain('sub');
  expect(pileIds).toContain('rf');
  expect(pileIds).toContain('escape');
  expect(pileIds).not.toContain('spray');
  expect(pileIds).not.toContain('longbow');
  expect(pileIds).not.toContain('umb');
  expect(pileIds).toHaveLength(18);
});

test('setup with battleHardenedVeteran piles offers Deadly Aim, Merchant and major weapons', () => {
  const s = setup(
    {
      seed: 3,
      players: [
        { name: 'A', controller: 'human' },
        { name: 'B', controller: 'human' },
      ],
    },
    PREMIER_CARDS,
    pilesForScenario('battleHardenedVeteran')
  );
  const pileIds = Object.keys(s.marketPiles);
  expect(pileIds).toContain('aim');
  expect(pileIds).toContain('foyer');
  expect(pileIds).toContain('merc');
  expect(pileIds).toContain('umb');
  expect(pileIds).toContain('longbow');
  expect(pileIds).toContain('rf');
  expect(pileIds).toContain('six');
  expect(pileIds).toContain('sub');
  expect(pileIds).not.toContain('grn');
  expect(pileIds).not.toContain('spray');
  expect(pileIds).not.toContain('escape');
  expect(pileIds).toHaveLength(18);
});

test('SCENARIOS registry includes all scenarios', () => {
  expect(SCENARIOS.map(s => s.id)).toEqual([
    'firstTimer', 'classicHorror', 'spyGames', 'whaddyaBuyin', 'battleHardenedVeteran',
    'specialForces', 'limitedMovement', 'jackOfAllTrades',
    'quickAndEasy', 'bigGunsBigExplosions', 'iveCoveredWars',
    'initialHorror', 'boundAdvance', 'backlog', 'fastAction',
    'lethalInjection', 'topOfTheClass', 'partnersInEscape',
    'aLittleGunGoesALongWay', 'tacticalAdvance',
    'outbreak', 'mercenaries', 'speedMini', 'nightmare',
    'quickTactics', 'weaponClub', 'drawPower', 'differentMethods',
    'infestedPoliceStation', 'infestedGunShop', 'infestedSupplyDepotOutbreak', 'infestedShoppingMallOutbreak',
    'sacrifice', 'sluggish', 'zombieHunters', 'infestedShoppingMall',
    'specialForcesOutbreak', 'jackOfAllTradesOutbreak', 'limitedMovementOutbreak', 'infestedSupplyDepot',
    'neophyte', 'standardPlay', 'easyActions', 'giveaway', 'goldenStandard', 'interaction', 'buyingSpree',
    'control', 'bigInventoryWins', 'everyWayOut',
    'biggerIsBetter', 'surgingForward', 'ambition', 'biohazard', 'loadedForBear', 'griefing', 'hoarding',
    'disposable', 'millionaire', 'competitive',
    'dawnOfNightmares', 'quickGame', 'troubleAroundEveryCorner', 'residentReaper',
    'explosionsAndFlames', 'infectionBalance', 'duplicity', 'embraceTheDarkness',
    'megaMoney', 'aGunIsAGun',
    'additionalBenefits', 'handToHand', 'lawOfThieves', 'oldMeetsNew',
    'b4mJake1', 'b4mJake2', 'b4mJake3', 'b4mChris1', 'b4mChris2', 'b4mChris3', 'b4mLeon1', 'b4mLeon2', 'b4mLeon3', 'b4mAda1', 'b4mAda2', 'b4mAda3',
    'b4mZombieApocalypse', 'b4mNeoUmbrella', 'b4mMutationMayhem',
    'b4mZombieApocalypseMerc', 'b4mNeoUmbrellaMerc', 'b4mMutationMayhemMerc',
  ]);
  for (const id of ['firstTimer', 'classicHorror', 'spyGames', 'whaddyaBuyin', 'battleHardenedVeteran'] as const) {
    expect(pilesForScenario(id)).toHaveLength(18);
  }
  // Alliance Story Mode: Initial Horror is the intro 17-pile setup; every other
  // Alliance scenario (including the Partner Modification ones) uses 18.
  expect(pilesForScenario('initialHorror')).toHaveLength(17);
  for (const id of [
    'boundAdvance', 'backlog', 'fastAction', 'lethalInjection',
    'topOfTheClass', 'partnersInEscape', 'aLittleGunGoesALongWay', 'tacticalAdvance',
  ] as const) {
    expect(pilesForScenario(id)).toHaveLength(18);
  }
  expect(pilesForScenario('mercenaries')).toHaveLength(18);
  expect(pilesForScenario('nightmare')).toHaveLength(23);
  // Premier Versus scenarios: two 18-pile tables and one 19-pile table.
  expect(pilesForScenario('quickAndEasy')).toHaveLength(18);
  expect(pilesForScenario('bigGunsBigExplosions')).toHaveLength(18);
  expect(pilesForScenario('iveCoveredWars')).toHaveLength(19);
});

test('Mercenaries Basic Resources: a base scenario game really uses the Mercenaries printings', () => {
  const s = setup(
    { seed: 11, players: [{ name: 'A', controller: 'human' as const }, { name: 'B', controller: 'human' as const }], mercenariesBasicResources: true },
    cardsForScenario('firstTimer', { mercenariesBasicResources: true }),
    pilesForScenario('firstTimer', { mercenariesBasicResources: true }),
    STANDARD_MANSION_DECK,
  );
  const cardIdOf = (instanceId: string): string | undefined => s.cards[instanceId]?.cardId;
  // the market piles hold the Mercenaries instances, not the Premier ones
  // (a pile is seeded with every printed copy, so assert on all of them)
  const pileCardIds = (pileId: string): string[] =>
    (s.marketPiles[pileId]?.cards ?? []).map(id => cardIdOf(id) ?? '?');
  expect(pileCardIds('am10').length).toBeGreaterThan(0);
  expect(pileCardIds('am10').every(id => id === 'am-005')).toBe(true);
  expect(pileCardIds('am20').every(id => id === 'am-006')).toBe(true);
  expect(pileCardIds('am30').every(id => id === 'am-007')).toBe(true);
  expect(pileCardIds('hg').every(id => id === 'we-049')).toBe(true);
  expect(pileCardIds('kn').every(id => id === 'we-050')).toBe(true);
  // and their defs are registered, so buying one resolves
  expect(s.cardDefs['we-049']?.name).toBe('Custom Standard Sidearm');
  expect(s.cardDefs['we-050']?.name).toBe('Reliable Blade');
  // the rest of the table is untouched
  expect(pileCardIds('herb').every(id => id === 'it-001')).toBe(true);
  // the opening deck uses the Mercenaries printings too: 7x Ammo x10,
  // 1x Custom Standard Sidearm, 2x Reliable Blade
  for (const seat of s.seats) {
    const deck = [...seat.hand, ...seat.inventory].map(id => cardIdOf(id));
    expect(deck.filter(id => id === 'am-005')).toHaveLength(7);
    expect(deck.filter(id => id === 'we-049')).toHaveLength(1);
    expect(deck.filter(id => id === 'we-050')).toHaveLength(2);
    expect(deck).toHaveLength(10);
  }
});

test('Mercenaries Basic Resources off: the opening deck keeps the Premier printings', () => {
  const s = setup(
    { seed: 11, players: [{ name: 'A', controller: 'human' as const }, { name: 'B', controller: 'human' as const }] },
    cardsForScenario('firstTimer'),
    pilesForScenario('firstTimer'),
    STANDARD_MANSION_DECK,
  );
  const cardIdOf = (instanceId: string): string | undefined => s.cards[instanceId]?.cardId;
  for (const seat of s.seats) {
    const deck = [...seat.hand, ...seat.inventory].map(id => cardIdOf(id));
    expect(deck.filter(id => id === 'am-001')).toHaveLength(7);
    expect(deck.filter(id => id === 'we-009')).toHaveLength(1);
    expect(deck.filter(id => id === 'we-004')).toHaveLength(2);
    expect(deck).toHaveLength(10);
  }
});

test('setup never deals the same character twice (random picks draw without replacement)', () => {
  for (let seed = 0; seed < 20; seed++) {
    const s = setup(
      {
        seed,
        players: [
          { name: 'A', controller: 'human' as const },
          { name: 'B', controller: 'human' as const },
          { name: 'C', controller: 'human' as const },
          { name: 'D', controller: 'human' as const },
        ],
      },
      PREMIER_CARDS,
      FIRST_TIMER_PILES
    );
    const seen = new Set<string>();
    for (const p of s.seats) {
      const id = p.characterInstanceId.replace(/#.*$/, '');
      expect(id).not.toBe('');
      expect(seen.has(id)).toBe(false);
      seen.add(id);
    }
  }
});

test('setup rejects a duplicate explicit character', () => {
  expect(() =>
    setup2(1, [
      { name: 'A', characterCardId: 'ch-1' },
      { name: 'B', characterCardId: 'ch-1' },
    ])
  ).toThrow(/already assigned/);
});

test('setup rejects when players outnumber unique characters', () => {
  expect(() =>
    setup2(1, [
      { name: 'A', characterCardId: 'ch-1' },
      { name: 'B', characterCardId: 'ch-2' },
      { name: 'C' },
      { name: 'D' },
      { name: 'E' },
    ])
  ).toThrow(/not enough unique characters/);
});

test('setup partner mode: ch-008 is never dealt as a partner', () => {
  for (let seed = 0; seed < 25; seed++) {
    const s = setup(
      {
        seed,
        partnerMode: true,
        players: [
          { name: 'A', controller: 'human' as const },
          { name: 'B', controller: 'human' as const },
        ],
      },
      PREMIER_CARDS,
      FIRST_TIMER_PILES
    );
    for (const p of s.seats) {
      expect(p.partnerInstanceId?.replace(/#.*$/, '')).not.toBe('ch-008');
    }
  }
});

test('setup allows ch-008 as a main character with a partner', () => {
  const s = setup(
    {
      seed: 1,
      partnerMode: true,
      players: [
        { name: 'A', controller: 'human' as const, characterCardId: 'ch-008' },
        { name: 'B', controller: 'human' as const },
      ],
    },
    PREMIER_CARDS,
    FIRST_TIMER_PILES
  );
  expect(s.seats[0]?.characterInstanceId).toBe('ch-008#1');
  expect(s.seats[0]?.partnerInstanceId).toBeDefined();
});

test('setup rejects ch-008 as an explicit partner', () => {
  expect(() =>
    setup(
      {
        seed: 1,
        partnerMode: true,
        players: [
          { name: 'A', controller: 'human' as const, characterCardId: 'ch-001', partnerCharacterId: 'ch-008' },
          { name: 'B', controller: 'human' as const },
        ],
      },
      PREMIER_CARDS,
      FIRST_TIMER_PILES
    )
  ).toThrow(/cannot be a partner/);
});

test('setup deterministic', () => {
  expect(setup2(1)).toEqual(setup2(1));
});

test('setup different seeds differ', () => {
  expect(setup2(1).mansionDeck).not.toEqual(setup2(2).mansionDeck);
});

test('startTurn resets pools', () => {
  const s = setup2(1);
  const dirty = seatMap(s, (p, i) => i === 0 ? {
    ...p,
    turnAmmo: 9,
    turnGold: 7,
    actionsLeft: 0,
    buysLeft: 0,
    exploresLeft: 0,
    weaponDamageBonusThisTurn: 5,
    playArea: ['am-1#1'],
  } : p);
  const t = startTurn(dirty);
  expect(p0(t).turnAmmo).toBe(0);
  expect(p0(t).turnGold).toBe(0);
  expect(p0(t).actionsLeft).toBe(1);
  expect(p0(t).buysLeft).toBe(1);
  expect(p0(t).exploresLeft).toBe(1);
  expect(p0(t).weaponDamageBonusThisTurn).toBe(0);
  expect(p0(t).playArea).toEqual([]);
  expect(t.activeSeat).toBe(0);
  expect(t.turnNumber).toBe(1);
  expect(t.version).toBe(3);
});

test('startTurn offers Krauser L1 the market knife pile top + Decline', () => {
  // ch-3 = Krauser-shaped (gainKnifeAtTurnStart L1); level 1 unlocks it.
  const s = setup2(1, [{ name: 'K', characterCardId: 'ch-3' }, { name: 'B', characterCardId: 'ch-1' }]);
  const leveled = seatMap(s, (p, i) => (i === 0 ? { ...p, level: 1 as const, decorations: 1 } : p));
  const t = startTurn(leveled);
  expect(t.prompts).toHaveLength(1);
  const prompt = t.prompts[0];
  expect(prompt?.seat).toBe(0);
  expect(prompt?.payload?.kind).toBe('gainKnifeAtTurnStart');
  expect(prompt?.text).toContain('Knife');
  // The knife pile ('kn', we-4 cards) top + Decline.
  const knifeTop = t.marketPiles['kn']?.cards[0];
  expect(knifeTop).toBeDefined();
  expect(prompt?.options).toEqual([knifeTop, 'Decline']);
});

test('startTurn gives no ability prompt below Krauser L1 (level 0)', () => {
  const s = setup2(1, [{ name: 'K', characterCardId: 'ch-3' }, { name: 'B', characterCardId: 'ch-1' }]);
  const t = startTurn(s); // fresh characters start at level 0
  expect(t.prompts).toHaveLength(0);
});

test('startTurn gives no ability prompt when no knife is available', () => {
  const s = setup2(1, [{ name: 'K', characterCardId: 'ch-3' }, { name: 'B', characterCardId: 'ch-1' }]);
  const leveled = seatMap(s, (p, i) => (i === 0 ? { ...p, level: 1 as const, decorations: 1 } : p));
  const emptied = { ...leveled, marketPiles: { ...leveled.marketPiles, kn: { pileId: 'kn', cards: [] } } };
  const t = startTurn(emptied);
  expect(t.prompts).toHaveLength(0);
});

test('startTurn ability prompt fires for the STARTING seat only', () => {
  const s = setup2(1, [{ name: 'A', characterCardId: 'ch-1' }, { name: 'K', characterCardId: 'ch-3' }]);
  // seat 1 is Krauser at level 1 but seat 0 starts; no prompt for seat 1 yet.
  const leveled = seatMap(s, (p, i) => (i === 1 ? { ...p, level: 1 as const, decorations: 1 } : p));
  const t = startTurn(leveled);
  expect(t.prompts).toHaveLength(0);
  // After seat 0 ends and the turn advances to seat 1, startTurn(seat 1) prompts.
  const advanced = { ...t, activeSeat: 1 };
  const t2 = startTurn(advanced);
  expect(t2.prompts).toHaveLength(1);
  expect(t2.prompts[0]?.seat).toBe(1);
});

test('startTurn skips downed player', () => {
  const s = setup2(1, [{ name: 'A', characterCardId: 'ch-1' }, { name: 'B', characterCardId: 'ch-2' }]);
  const downed = seatMap(s, (p, i) => i === 0 ? {
    ...p,
    downed: true,
    hp: 0,
    hand: [],
    inventory: ['am-1#1', 'am-1#2', 'am-1#3', 'am-1#4', 'am-1#5', 'am-1#6', 'am-1#7', 'we-1#1', 'we-4#1', 'we-4#2'],
    discard: [],
  } : p);
  const t = startTurn(downed);
  expect(p0(t).downed).toBe(false);
  expect(p0(t).maxHp).toBe(80);
  expect(p0(t).hp).toBe(80);
  expect(p0(t).hand.length).toBe(5);
  expect(t.activeSeat).toBe(1);
  expect(t.turnNumber).toBe(2);
  expect(t.version).toBe(3);
});

test('startTurn downed death', () => {
  const s = setup2(1);
  const dying = seatMap(s, (p, i) => i === 0 ? {
    ...p,
    downed: true,
    hp: 0,
    maxHp: 15,
    hand: [],
    inventory: [],
    discard: [],
  } : p);
  const t = startTurn(dying);
  expect(p0(t).dead).toBe(true);
  expect(p0(t).downed).toBe(false);
  expect(p0(t).maxHp).toBe(-5);
  expect(t.activeSeat).toBe(1);
  expect(t.turnNumber).toBe(2);
});

test('startTurn not in main phase', () => {
  const s = setup2(1);
  const result = startTurn({ ...s, phase: 'setup' });
  expect(result.version).toBe(2);
  expect(result.phase).toBe('setup');
  expect(result.seats).toBe(s.seats);
});

test('checkWin not over', () => {
  const s = setup2(1);
  expect(checkWin(s)).toEqual({ gameOver: false, winners: [] });
});

test('checkWin uroboros', () => {
  const s = setup2(1);
  const won = seatMap(s, (p, i) => i === 0 ? { ...p, attached: ['ma-10#1'], decorations: 3 } : p);
  const c = checkWin(won);
  expect(c.gameOver).toBe(true);
  expect(c.endReason).toBe('uroborosDefeated');
  expect(c.winners).toEqual([0]);
});

test('checkWin uroboros decides by decorations', () => {
  const s = setup2(1);
  const won = seatMap(s, (p, i) => i === 0 ? { ...p, attached: ['ma-10#1'], decorations: 3 } : { ...p, attached: ['ma-10#2'], decorations: 5 });
  const c = checkWin(won);
  expect(c.winners).toEqual([1]);
});

test('checkWin uroboros tie-break hp', () => {
  const s = setup2(1);
  const won = seatMap(s, (p, i) => i === 0 ? { ...p, attached: ['ma-10#1'], hp: 70 } : { ...p, attached: ['ma-10#2'], hp: 60 });
  const c = checkWin(won);
  expect(c.winners).toEqual([0]);
});

test('checkWin uroboros exact tie', () => {
  const s = setup2(1);
  const won = seatMap(s, (p, i) => i === 0 ? { ...p, attached: ['ma-10#1'], hp: 70 } : { ...p, attached: ['ma-10#2'], hp: 70 });
  const c = checkWin(won);
  expect(c.winners).toEqual([0, 1]);
});

test('checkWin all dead', () => {
  const dead = seatMap(setup2(1), p => ({ ...p, dead: true }));
  const c = checkWin(dead);
  expect(c.gameOver).toBe(true);
  expect(c.endReason).toBe('allPlayersDead');
  expect(c.winners).toEqual([]);
});

test('checkWin one dead one alive', () => {
  const s = setup2(1);
  const dead = seatMap(s, (p, i) => i === 0 ? { ...p, dead: true } : p);
  const c = checkWin(dead);
  expect(c.gameOver).toBe(false);
});

test('checkWin empty seats', () => {
  const s = setup2(1);
  const empty = { ...s, seats: [] };
  const c = checkWin(empty);
  expect(c.gameOver).toBe(true);
  expect(c.endReason).toBe('allPlayersDead');
});

test('checkWin: Sherry last alive ends the game', () => {
  const s = setup2(1, [{ name: 'A', characterCardId: 'fch-008' }, { name: 'B', characterCardId: 'ch-1' }]);
  const end = seatMap(s, (p, i) => i === 1
    ? { ...p, dead: true, decorations: 1 }
    : { ...p, decorations: 2 });
  const c = checkWin(end);
  expect(c.gameOver).toBe(true);
  expect(c.endReason).toBe('sherryLastAlive');
  expect(c.winners).toEqual([0]);
});

test('checkWin: Sherry last alive decides by decorations, not seat order', () => {
  const s = setup2(1, [{ name: 'A', characterCardId: 'fch-008' }, { name: 'B', characterCardId: 'ch-1' }]);
  const end = seatMap(s, (p, i) => i === 1
    ? { ...p, dead: true, decorations: 9 }
    : { ...p, decorations: 2 });
  const c = checkWin(end);
  expect(c.gameOver).toBe(true);
  expect(c.endReason).toBe('sherryLastAlive');
  // The ranking covers EVERY seat, including one that is already dead.
  expect(c.winners).toEqual([1]);
});

test('checkWin: Sherry last alive, Health must NOT break a decoration tie', () => {
  const s = setup2(1, [{ name: 'A', characterCardId: 'fch-008' }, { name: 'B', characterCardId: 'ch-1' }]);
  // Both at 3 decorations; the DEAD seat has more Health.
  const end = seatMap(s, (p, i) => i === 1
    ? { ...p, dead: true, decorations: 3, hp: 100 }
    : { ...p, decorations: 3, hp: 50 });
  const c = checkWin(end);
  expect(c.endReason).toBe('sherryLastAlive');
  expect(c.winners).toEqual([0, 1]);
});

test('checkWin: Sherry alive but not last does NOT end the game', () => {
  const s = setup2(1, [{ name: 'A', characterCardId: 'fch-008' }, { name: 'B', characterCardId: 'ch-1' }]);
  expect(checkWin(s).gameOver).toBe(false);
});

test('checkWin: last alive is NOT Sherry -> no sherry ending', () => {
  const s = setup2(1, [{ name: 'A', characterCardId: 'ch-1' }, { name: 'B', characterCardId: 'fch-008' }]);
  const end = seatMap(s, (p, i) => i === 1 ? { ...p, dead: true } : p);
  const c = checkWin(end);
  expect(c.gameOver).toBe(false);
  expect(c.endReason).toBeUndefined();
});

test('checkWin: Sherry last alive, exact tie -> shared victory', () => {
  const s = setup2(1, [{ name: 'A', characterCardId: 'fch-008' }, { name: 'B', characterCardId: 'ch-1' }]);
  const end = seatMap(s, (p, i) => i === 1 ? { ...p, dead: true, decorations: 4 } : { ...p, decorations: 4 });
  const c = checkWin(end);
  expect(c.endReason).toBe('sherryLastAlive');
  expect(c.winners).toEqual([0, 1]);
});

test('startTurnIfReady starts the next seat when a prompt finished the turn', () => {
  const s = setup2(1);
  const ended: GameState = {
    ...s,
    turnNumber: s.turnNumber + 1,
    activeSeat: 1,
    // The ending seat's stale per-turn snapshot must not leak into the next
    // seat's turn: startTurn rebuilds it.
    seats: s.seats.map((p, i) => i === 1
      ? { ...p, actionsLeft: 0, hand: [], trashAtEndOfTurn: ['we-1#s2_1'] }
      : p),
  };
  // An ordinary mid-turn action does not advance the turn.
  expect(startTurnIfReady(s, s)).toBe(s);
  // A still-pending end-of-turn prompt keeps the next turn closed.
  const held: GameState = {
    ...ended,
    prompts: [{ id: 'recall', seat: 0, text: 'Recall?', options: ['Yes'], payload: {} }],
  };
  expect(startTurnIfReady(s, held)).toBe(held);

  const started = startTurnIfReady(s, ended);
  expect(started).not.toBe(ended);
  expect(started.seats[1]?.trashAtEndOfTurn).toBeUndefined();
  expect(started.seats[1]?.actionsLeft).toBeGreaterThanOrEqual(1);
});
