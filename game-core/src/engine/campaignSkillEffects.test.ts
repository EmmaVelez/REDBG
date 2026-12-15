import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { cardsForScenario, pilesForScenario, SCENARIOS } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import {
  b4mCampaignCountdownBonus,
  b4mCampaignDefeatGold,
  b4mCampaignEndOfTurnDraws,
  b4mCampaignExploreDamage,
  b4mCampaignInfectedDamageReduction,
  b4mCampaignMarkDefenseUsed,
  b4mCampaignSkillCleanup,
} from './campaignSkills';
import { b4mAssistUserEligible, b4mEligibleAssistSeats } from './backForMore';
import { applyAction, endOfTurnMansionPeek } from './actions';
import { validateAction } from './validate';
import type { CardDef, GameState } from '../types';

/**
 * M6: the first batch of Campaign Skill effect hooks: the weapon-Mastery
 * family, Grenade Power Up, Rock Steady, Shooting Wild, Blitz Play,
 * Limit Breaker, Go For Broke, Defense Lv.2 and Lone Wolf's second clause.
 */

function makeGame(campaignSkills?: Record<number, readonly string[]>): GameState {
  const id = 'b4mJake1' as ScenarioId;
  const def = b4mScenario(id);
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    {
      seed: 1,
      players: [{ name: 'P1', controller: 'human' }, { name: 'P2', controller: 'human' }],
      ...(campaignSkills !== undefined ? { campaignSkills } : {}),
    },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    undefined,
    def,
  );
}

function withDecorations(state: GameState, seat: number, decorations: number): GameState {
  return {
    ...state,
    seats: state.seats.map(s => (s.seat === seat ? { ...s, decorations } : s)),
  };
}

/** A game where seat 0 owns `skill` at the given Decoration count. */
function withSkill(skill: string, decorations: number): GameState {
  return withDecorations(makeGame({ 0: [skill] }), 0, decorations);
}

// Back For More weapon ids used below.
const MG = 'b4m-we-008';
const MG2 = 'b4m-we-009';
const PISTOL = 'b4m-we-003';
const BOW = 'b4m-we-019';
const KNIFE = 'b4m-we-001';
const MELEE = 'b4m-we-016';
const EXPLOSIVE = 'b4m-we-021';
const EXPLOSIVE2 = 'b4m-we-022';

const def = (state: GameState, id: string): CardDef => state.cardDefs[id] as CardDef;

describe('Campaign Skills — explore damage', () => {
  test('X Master Lv.1 only fires when EVERY weapon matches', () => {
    const s = withSkill('b4m-cs-001', 5); // Machine Gun, req 5
    expect(b4mCampaignExploreDamage(s, 0, [def(s, MG)])).toBe(5);
    expect(b4mCampaignExploreDamage(s, 0, [def(s, MG), def(s, PISTOL)])).toBe(0);
    expect(b4mCampaignExploreDamage(s, 0, [def(s, PISTOL)])).toBe(0);
  });

  test('X Master Lv.2 gives +5 with any match and +10 with only matches', () => {
    const s = withSkill('b4m-cs-002', 6); // Machine Gun Lv.2, req 6
    expect(b4mCampaignExploreDamage(s, 0, [def(s, MG), def(s, PISTOL)])).toBe(5);
    expect(b4mCampaignExploreDamage(s, 0, [def(s, MG), def(s, MG2)])).toBe(10);
  });

  test('Crossbow Master uses the printed weaponType, not the generic gun tag', () => {
    const s = withSkill('b4m-cs-005', 5);
    expect(def(s, BOW).weaponTags).toEqual(['gun']);
    expect(b4mCampaignExploreDamage(s, 0, [def(s, BOW)])).toBe(5);
    expect(b4mCampaignExploreDamage(s, 0, [def(s, BOW), def(s, PISTOL)])).toBe(0);
  });

  test('Melee Master accepts Knife and Melee weapons together', () => {
    const s = withSkill('b4m-cs-018', 5);
    expect(b4mCampaignExploreDamage(s, 0, [def(s, KNIFE), def(s, MELEE)])).toBe(5);
    expect(b4mCampaignExploreDamage(s, 0, [def(s, PISTOL)])).toBe(0);
  });

  test('Grenade Power Up is a flat +5 with at least one Explosive', () => {
    const s = withSkill('b4m-cs-012', 4);
    expect(b4mCampaignExploreDamage(s, 0, [def(s, EXPLOSIVE)])).toBe(5);
    expect(b4mCampaignExploreDamage(s, 0, [def(s, EXPLOSIVE), def(s, EXPLOSIVE2)])).toBe(5);
    expect(b4mCampaignExploreDamage(s, 0, [def(s, KNIFE)])).toBe(0);
  });

  test('Rock Steady gives +5 per 5 cards in the Inventory', () => {
    const base = withSkill('b4m-cs-025', 5);
    const twelve: GameState = {
      ...base,
      seats: base.seats.map(s => (s.seat === 0
        ? { ...s, inventory: [...s.inventory, ...s.inventory].slice(0, 12) }
        : s)),
    };
    expect(b4mCampaignExploreDamage(twelve, 0, [])).toBe(10);
  });

  test('Shooting Wild counts distinct Weapon types', () => {
    const s = withSkill('b4m-cs-026', 5);
    expect(b4mCampaignExploreDamage(s, 0, [def(s, PISTOL), def(s, KNIFE)])).toBe(5);
    expect(b4mCampaignExploreDamage(s, 0, [def(s, PISTOL), def(s, KNIFE), def(s, EXPLOSIVE)])).toBe(10);
    expect(b4mCampaignExploreDamage(s, 0, [def(s, PISTOL)])).toBe(0);
  });

  test('Blitz Play needs the STRICTLY lowest Decorations', () => {
    const s = withSkill('b4m-cs-003', 1);
    const tied = withDecorations(s, 1, 1);
    expect(b4mCampaignExploreDamage(tied, 0, [])).toBe(0);
    const behind = withDecorations(s, 1, 2);
    expect(b4mCampaignExploreDamage(behind, 0, [])).toBe(10);
    // Requirement 1: inactive at 0.
    expect(b4mCampaignExploreDamage(withDecorations(makeGame({ 0: ['b4m-cs-003'] }), 1, 2), 0, [])).toBe(0);
  });

  test('Limit Breaker adds +5 explore damage and +1 end-of-turn card', () => {
    const s = withSkill('b4m-cs-016', 8);
    expect(b4mCampaignExploreDamage(s, 0, [])).toBe(5);
    expect(b4mCampaignEndOfTurnDraws(s, 0)).toBe(1);
    expect(b4mCampaignEndOfTurnDraws(withSkill('b4m-cs-001', 5), 0)).toBe(0);
  });
});

describe('Campaign Skills — passive/other hooks', () => {
  test('Defense Lv.2 raises Maximum Health by 20 at setup', () => {
    const plain = makeGame();
    const armored = makeGame({ 0: ['b4m-cs-008'] });
    expect(armored.seats[0]?.maxHp).toBe((plain.seats[0]?.maxHp ?? 0) + 20);
    expect(armored.seats[0]?.hp).toBe(armored.seats[0]?.maxHp);
    expect(armored.seats[1]?.maxHp).toBe(plain.seats[1]?.maxHp);
  });

  test('Go For Broke! grants +10 Gold on a Defeat while active', () => {
    expect(b4mCampaignDefeatGold(withSkill('b4m-cs-011', 2), 0)).toBe(10);
    expect(b4mCampaignDefeatGold(withSkill('b4m-cs-011', 1), 0)).toBe(0);
    expect(b4mCampaignDefeatGold(makeGame(), 0)).toBe(0);
  });

  test('Blitz Play removes itself at 6 Decorations', () => {
    const five = withSkill('b4m-cs-003', 5);
    expect(b4mCampaignSkillCleanup(five, 0).seats[0]?.campaignSkills).toEqual(['b4m-cs-003']);
    const six = withSkill('b4m-cs-003', 6);
    expect(b4mCampaignSkillCleanup(six, 0).seats[0]?.campaignSkills).toEqual([]);
  });

  test('Defense Lv.1 reduces the first Infected hit once per turn', () => {
    const s = withSkill('b4m-cs-007', 5);
    expect(b4mCampaignInfectedDamageReduction(s, 0)).toBe(10);
    const marked = b4mCampaignMarkDefenseUsed(s, 0);
    expect(b4mCampaignInfectedDamageReduction(marked, 0)).toBe(0);
    // A new turn re-arms it.
    expect(b4mCampaignInfectedDamageReduction({ ...marked, turnNumber: marked.turnNumber + 1 }, 0)).toBe(10);
    // Only during the seat's own turn.
    expect(b4mCampaignInfectedDamageReduction({ ...s, activeSeat: 1 }, 0)).toBe(0);
    // Requirement 5: inactive at 4.
    expect(b4mCampaignInfectedDamageReduction(withSkill('b4m-cs-007', 4), 0)).toBe(0);
  });

  test('Pharmacist gives -10 only after an Item healed this turn', () => {
    const s = withSkill('b4m-cs-020', 4);
    expect(b4mCampaignInfectedDamageReduction(s, 0)).toBe(0);
    const healed = withDecorations(makeGame({ 0: ['b4m-cs-020'] }), 0, 4);
    const marked: GameState = {
      ...healed,
      seats: healed.seats.map(x => (x.seat === 0 ? { ...x, b4mItemHealedTurn: healed.turnNumber } : x)),
    };
    expect(b4mCampaignInfectedDamageReduction(marked, 0)).toBe(10);
    // Last turn's Item heal does not carry over.
    expect(b4mCampaignInfectedDamageReduction({ ...marked, turnNumber: marked.turnNumber + 1 }, 0)).toBe(0);
  });

  test('Piercing adds +10 when Damage spills into the Countdown Area', () => {
    expect(b4mCampaignCountdownBonus(withSkill('b4m-cs-021', 5), 0)).toBe(10);
    expect(b4mCampaignCountdownBonus(withSkill('b4m-cs-021', 4), 0)).toBe(0);
  });

  test('playing a healing Item marks the turn for Pharmacist', () => {
    const base = makeGame({ 0: ['b4m-cs-020'] });
    const withSpray: GameState = {
      ...base,
      seats: base.seats.map(s => (s.seat === 0
        ? { ...s, hp: 30, hand: [...s.hand, 'spray#test'] }
        : s)),
      cards: {
        ...base.cards,
        'spray#test': {
          instanceId: 'spray#test',
          cardId: 'b4m-it-002',
          location: { zone: 'hand', index: 0 },
        },
      },
    };
    const after = applyAction(withSpray, { type: 'playItem', seat: 0, instanceId: 'spray#test' });
    expect(after.seats[0]?.hp).toBe(after.seats[0]?.maxHp);
    expect(after.seats[0]?.b4mItemHealedTurn).toBe(after.turnNumber);
  });

  test('Lone Wolf blocks Assists in BOTH directions', () => {
    const s = withDecorations(makeGame({ 0: ['b4m-cs-017'], 1: ['b4m-cs-008'] }), 0, 2);
    // Seat 0 may not Assist others.
    expect(b4mAssistUserEligible(s, 0)).toBe(false);
    // Nor may seat 1 Assist seat 0's Explore, even holding an Assist card.
    const withAssistCard: GameState = {
      ...s,
      cards: { ...s.cards, 'assist#test': { instanceId: 'assist#test', cardId: 'b4m-ac-003', location: { zone: 'hand', index: 0 } } },
      seats: s.seats.map(x => (x.seat === 1 ? { ...x, hand: [...x.hand, 'assist#test'] } : x)),
    };
    expect(b4mEligibleAssistSeats(withAssistCard, 0)).toEqual([]);
    // Without Lone Wolf the same hand is eligible.
    const noLoneWolf = withDecorations(makeGame({ 1: ['b4m-cs-008'] }), 0, 2);
    const noLoneWolfCard: GameState = {
      ...noLoneWolf,
      cards: { ...noLoneWolf.cards, 'assist#test': { instanceId: 'assist#test', cardId: 'b4m-ac-003', location: { zone: 'hand', index: 0 } } },
      seats: noLoneWolf.seats.map(x => (x.seat === 1 ? { ...x, hand: [...x.hand, 'assist#test'] } : x)),
    };
    expect(b4mEligibleAssistSeats(noLoneWolfCard, 0)).toEqual([1]);
  });
});

describe('Campaign Skills — the final five hooks', () => {
  test('CS-009 Eagle Eye peeks at one extra Mansion card at end of turn', () => {
    const plain = endOfTurnMansionPeek(makeGame(), 0);
    const withEye = endOfTurnMansionPeek(withSkill('b4m-cs-009', 6), 0);
    expect(withEye).toBeDefined();
    if (plain !== undefined) {
      // Adds exactly one card to whatever peek the Character already has.
      expect(withEye?.ids.length).toBe(plain.ids.length + 1);
    } else {
      expect(withEye?.ids.length).toBe(1);
      expect(withEye?.prompt.text).toContain('Eagle Eye');
    }
  });

  test('CS-010 Field Medic offers another Character a 10-Heal after an Item heal', () => {
    const base = withSkill('b4m-cs-010', 5);
    const spray = 'spray#fieldmedic';
    const state: GameState = {
      ...base,
      cardDefs: { ...base.cardDefs },
      cards: {
        ...base.cards,
        [spray]: { instanceId: spray, cardId: 'b4m-it-002', location: { zone: 'hand', index: 0 } },
      },
      seats: base.seats.map(s => (s.seat === 0
        ? { ...s, hp: 30, hand: [...s.hand, spray] }
        : s.seat === 1
          ? { ...s, hp: 20 }
          : s)),
    };
    const after = applyAction(state, { type: 'playItem', seat: 0, instanceId: spray });
    expect(after.seats[0]?.hp).toBe(after.seats[0]?.maxHp);
    // Not auto-resolved: the healer chooses the recipient (or declines).
    expect(after.seats[1]?.hp).toBe(20);
    const prompt = after.prompts.find(p => p.payload?.kind === 'fieldMedicHeal');
    expect(prompt?.seat).toBe(0);
    expect(prompt?.options).toContain('1:main');
    const answered = applyAction(after, { type: 'chooseOption', seat: 0, promptId: prompt!.id, option: 0 });
    expect(answered.seats[1]?.hp).toBe(30);
  });

  function withTopInfected(state: GameState, id: string): GameState {
    return {
      ...state,
      cards: {
        ...state.cards,
        [id]: { instanceId: id, cardId: 'b4m-ma-057', location: { zone: 'mansionDeck', index: 0 } },
      },
      mansionDeck: [id, ...state.mansionDeck],
    };
  }

  test('CS-004 Breakout bottoms a revealed Infected once per game', () => {
    const base = withSkill('b4m-cs-004', 3);
    const infectedId = 'b4m-ma-057#breakout';
    const state: GameState = {
      ...withTopInfected(base, infectedId),
      seats: base.seats.map(s => (s.seat === 0 ? { ...s, exploresLeft: Math.max(s.exploresLeft, 1) } : s)),
    };
    const offered = applyAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const prompt = offered.prompts.find(p => p.payload?.kind === 'b4mBreakout');
    expect(prompt).toBeDefined();
    expect(offered.pendingExplore?.revealedInstanceId).toBe(infectedId);
    const out = applyAction(offered, { type: 'chooseOption', seat: 0, promptId: prompt!.id, option: 0 });
    expect(out.pendingExplore).toBeUndefined();
    expect(out.mansionDeck[out.mansionDeck.length - 1]).toBe(infectedId);
    expect(out.seats[0]?.b4mBreakoutUsed).toBe(true);

    // Once per game: a second reveal in the same game is not offered.
    const used: GameState = {
      ...withTopInfected({ ...out, seats: out.seats.map(s => (s.seat === 0 ? { ...s, exploresLeft: 1 } : s)) }, 'b4m-ma-057#breakout2'),
    };
    const again = applyAction(used, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(again.prompts.some(p => p.payload?.kind === 'b4mBreakout')).toBe(false);
  });

  test('CS-015 Item Drop Increase offers a pile shuffle or discard-shuffle after a Defeat', () => {
    const base = withSkill('b4m-cs-015', 1);
    const infectedId = 'b4m-ma-057#drop';
    const weaponId = 'b4m-we-026#drop';
    const topped = withTopInfected(base, infectedId);
    const state: GameState = {
      ...topped,
      cards: {
        ...topped.cards,
        [weaponId]: { instanceId: weaponId, cardId: 'b4m-we-026', location: { zone: 'hand', index: 0 } },
      },
      seats: base.seats.map(s => (s.seat === 0
        ? { ...s, hand: [weaponId, ...s.hand], discard: [...s.discard, 'ammo#junk'], turnAmmo: 90, exploresLeft: 1 }
        : s)),
    };
    const out = applyAction(state, { type: 'explore', seat: 0, weapons: [weaponId], exploreCount: 1 });
    const prompt = out.prompts.find(p => p.payload?.kind === 'b4mShuffleChoose' && p.text.includes('Item Drop Increase'));
    expect(prompt).toBeDefined();
    const beforeInventory = out.seats[0]?.inventory.length ?? 0;
    const beforeDiscard = out.seats[0]?.discard.length ?? 0;
    expect(beforeDiscard).toBeGreaterThan(0);
    const index = prompt!.options.indexOf('Shuffle Discard into Inventory');
    expect(index).toBeGreaterThanOrEqual(0);
    const answered = applyAction(out, { type: 'chooseOption', seat: 0, promptId: prompt!.id, option: index });
    expect(answered.seats[0]?.discard.length).toBe(0);
    expect(answered.seats[0]?.inventory.length).toBe(beforeInventory + beforeDiscard);
  });

  test('CS-022 Quick Reload discards a hand card and returns an Ammunition card', () => {
    const base = withSkill('b4m-cs-022', 7);
    const ammo = 'ammo#quickreload';
    const junk = 'junk#quickreload';
    const state: GameState = {
      ...base,
      cards: {
        ...base.cards,
        [ammo]: { instanceId: ammo, cardId: 'b4m-am-001', location: { zone: 'discard', index: 0, seat: 0 } },
        [junk]: { instanceId: junk, cardId: 'b4m-we-001', location: { zone: 'hand', index: 0, seat: 0 } },
      },
      seats: base.seats.map(s => (s.seat === 0
        ? { ...s, hand: [junk, ...s.hand], discard: [ammo, ...s.discard] }
        : s)),
    };
    expect(validateAction(state, { type: 'b4mQuickReload', seat: 0, instanceId: junk }).ok).toBe(true);
    // Inactive below the Decoration requirement.
    expect(validateAction(withSkill('b4m-cs-022', 6), { type: 'b4mQuickReload', seat: 0, instanceId: junk }).ok).toBe(false);

    const out = applyAction(state, { type: 'b4mQuickReload', seat: 0, instanceId: junk });
    const prompt = out.prompts.find(p => p.payload?.kind === 'b4mQuickReloadPick');
    expect(prompt).toBeDefined();
    const answered = applyAction(out, { type: 'chooseOption', seat: 0, promptId: prompt!.id, option: 0 });
    expect(answered.seats[0]?.hand).toContain(ammo);
    expect(answered.seats[0]?.discard).toContain(junk);
  });
});