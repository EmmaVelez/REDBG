import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { GameState, Prompt } from '@re/game-core';
import {
  setup,
  startTurn,
  PREMIER_CARDS,
  FIRST_TIMER_PILES,
  SCENARIOS,
  cardsForScenario,
  pilesForScenario,
  CUSTOM_CARDS,
  MERCENARIES_CARDS,
} from '@re/game-core';
import { ActionBar } from './ActionBar';

/**
 * ActionBar prompt panel + the generic "other actions" fallback.
 *
 * The engine raises a Prompt for every card effect that needs a decision; the
 * ActionBar is the single place that renders them. These tests pin the two
 * contracts that were missing: EVERY queued prompt is shown (chained prompts
 * included) and option labels are readable (XP amounts are amounts, not seat
 * numbers).
 */

function twoPlayerState(seed = 11): GameState {
  return startTurn(
    setup(
      { seed, players: [{ name: 'Me', controller: 'human' }, { name: 'Bot', controller: 'human' }] },
      PREMIER_CARDS,
      FIRST_TIMER_PILES,
    ),
  );
}

function withPrompts(state: GameState, prompts: readonly Prompt[]): GameState {
  return { ...state, prompts };
}

describe('ActionBar prompt panel', () => {
  it('renders every queued prompt for the seat, not just the first', () => {
    const s = withPrompts(twoPlayerState(), [
      { id: 'p1', seat: 0, text: 'First choice', options: ['Decline'], payload: { kind: 'x' } },
      { id: 'p2', seat: 0, text: 'Second choice', options: ['Decline'], payload: { kind: 'y' } },
    ]);
    const html = renderToStaticMarkup(<ActionBar state={s} seat={0} onAction={() => {}} />);
    expect(html).toContain('First choice');
    expect(html).toContain('Second choice');
  });

  it('labels XP-amount options as amounts, never as player names', () => {
    const s = withPrompts(twoPlayerState(), [
      { id: 'p1', seat: 0, text: 'Remove how many XP?', options: ['1', '2', '3'], payload: { kind: 'skillRemoveXpAmount' } },
    ]);
    const html = renderToStaticMarkup(<ActionBar state={s} seat={0} onAction={() => {}} />);
    expect(html).toContain('1 XP');
    expect(html).toContain('3 XP');
    expect(html).not.toContain('Bot (seat 1)');
  });

  it('labels seat-choice options as player names', () => {
    const s = withPrompts(twoPlayerState(), [
      { id: 'p1', seat: 0, text: 'Choose a player', options: ['1'], payload: { kind: 'giveOneCardToPlayer' } },
    ]);
    const html = renderToStaticMarkup(<ActionBar state={s} seat={0} onAction={() => {}} />);
    expect(html).toContain('Bot (seat 1)');
  });

  it('labels card options as card names, not raw instance ids', () => {
    const s = withPrompts(twoPlayerState(), [
      { id: 'p1', seat: 0, text: 'Trash a card', options: ['am-001#s1_1'], payload: { kind: 'trashHandCard' } },
    ]);
    const html = renderToStaticMarkup(<ActionBar state={s} seat={0} onAction={() => {}} />);
    expect(html).toContain('Ammo x10');
    expect(html).not.toContain('am-001#s1_1');
  });

  it('labels CU-001 L2 options as player names plus Decline', () => {
    const s = withPrompts(twoPlayerState(), [
      { id: 'p1', seat: 0, text: 'Ricardo lowers the Damage by 10 — give 10 Damage to any Character.', options: ['1', 'Decline'], payload: { kind: 'ricardoL2' } },
    ]);
    const html = renderToStaticMarkup(<ActionBar state={s} seat={0} onAction={() => {}} />);
    expect(html).toContain('Bot (seat 1)');
    expect(html).toContain('Decline');
  });

  it('labels the attach-to-partner slot prompt as the card being replaced', () => {
    const base = twoPlayerState();
    const hand = base.seats[0]?.hand ?? [];
    const weapon = hand.find(id => base.cards[id]?.cardId === 'we-009');
    expect(weapon).toBeDefined();
    if (weapon === undefined) return;
    const s = withPrompts(base, [
      { id: 'p1', seat: 0, text: 'Your Partner already has 2 cards attached — choose one to replace.', options: [weapon], payload: { kind: 'attachToPartnerSlot', instanceId: weapon } },
    ]);
    const html = renderToStaticMarkup(<ActionBar state={s} seat={0} onAction={() => {}} />);
    expect(html).toContain('Replace Handgun');
    expect(html).toContain('data-option="0"');
  });

  it('wraps Skill Draft choices in a hover card so the card can be read', () => {
    const skillInst = 'sk-001#probe';
    const skillDef = MERCENARIES_CARDS.find(c => c.id === 'sk-001');
    expect(skillDef).toBeDefined();
    if (skillDef === undefined) return;
    const base = startTurn(setup(
      { seed: 11, players: [{ name: 'Me', controller: 'human' }, { name: 'Bot', controller: 'human' }], skillSystem: true },
      [...PREMIER_CARDS, ...MERCENARIES_CARDS],
      FIRST_TIMER_PILES,
    ));
    const s: GameState = {
      ...base,
      cardDefs: { ...base.cardDefs, 'sk-001': skillDef },
      cards: { ...base.cards, [skillInst]: { instanceId: skillInst, cardId: 'sk-001', location: { zone: 'hand', index: 0 } } },
      prompts: [{ id: 'p1', seat: 0, text: 'Skill Draft — round 1 of 5: choose 1 Skill card.', options: [skillInst], payload: { kind: 'skillDraftPick' } }],
    };
    const html = renderToStaticMarkup(<ActionBar state={s} seat={0} onAction={() => {}} />);
    // The choice row itself is wrapped in the HoverCard trigger span…
    expect(html).toMatch(/hover-card[^>]*><button[^>]*class="choice"/);
    expect(html).toContain('data-option="0"');
    // …and a non-draft prompt of the same shape is NOT (the hand also uses
    // HoverCard, so a bare `hover-card` substring is not a valid probe).
    const plain = withPrompts(base, [
      { id: 'p2', seat: 0, text: 'Trash a card', options: [skillInst], payload: { kind: 'trashHandCard' } },
    ]);
    const plainHtml = renderToStaticMarkup(<ActionBar state={plain} seat={0} onAction={() => {}} />);
    expect(plainHtml).not.toMatch(/hover-card[^>]*><button[^>]*class="choice"/);
  });

  it('offers CU-001 L1 as a button once he reaches Level 1', () => {
    const ric = CUSTOM_CARDS.find(c => c.id === 'cu-001');
    expect(ric).toBeDefined();
    if (ric === undefined) return;
    const base = startTurn(setup(
      { seed: 11, players: [
        { name: 'Me', controller: 'human', characterCardId: 'cu-001' },
        { name: 'Bot', controller: 'human', characterCardId: 'ch-002' },
      ] },
      [...PREMIER_CARDS, ...CUSTOM_CARDS],
      FIRST_TIMER_PILES,
    ));
    const itemId = 'it-001#probe';
    const s: GameState = {
      ...base,
      cards: { ...base.cards, [itemId]: { instanceId: itemId, cardId: 'it-001', location: { zone: 'inventory', index: 0 } } },
      seats: base.seats.map((p, i) => (i === 0 ? { ...p, decorations: 5, level: 1, inventory: [itemId, ...p.inventory] } : p)),
    };
    const html = renderToStaticMarkup(<ActionBar state={s} seat={0} onAction={() => {}} />);
    expect(html).toContain('Reveal the top card of your Inventory');
  });
});

describe('ActionBar unhandled actions fallback', () => {
  it('renders Outbreak attack targets as buttons that reuse the weapon picker', () => {
    const scenarioDef = SCENARIOS.find(s => s.id === 'outbreak');
    const base = startTurn(setup(
      { seed: 11, players: [
        { name: 'Me', controller: 'human' },
        // Outbreak PvP is strictly cross-type (53dd3df): a non-Infected
        // Character can only attack an Infected one, so the Bot must be a
        // Zombie (ch-031) for the knife attack to be legal.
        { name: 'Bot', controller: 'human', characterCardId: 'ch-031' },
      ], scenario: 'outbreak' },
      cardsForScenario('outbreak'),
      pilesForScenario('outbreak'),
      (scenarioDef as { mansionCards?: readonly { cardId: string; count: number }[] } | undefined)?.mansionCards,
    ));
    // Guarantee a 0-ammo weapon in hand so an attack is legal on turn 1.
    const knifeId = 'we-004#probe';
    const s: GameState = {
      ...base,
      cards: { ...base.cards, [knifeId]: { instanceId: knifeId, cardId: 'we-004', location: { zone: 'hand', index: 0 } } },
      seats: base.seats.map((p, i) => (i === 0 ? { ...p, hand: [knifeId, ...p.hand] } : p)),
    };
    const html = renderToStaticMarkup(<ActionBar state={s} seat={0} onAction={() => {}} />);
    // The attack is a dedicated target button using the SAME selected weapons
    // as the explore picker, not a generic "Other actions" row.
    expect(html).toContain('data-attack-foot');
    expect(html).toContain('data-attack-button="1"');
    expect(html).toContain('Attack Bot');
  });

  it('renders Versus attack targets and the shared weapon picker (no Explore)', () => {
    const base = startTurn(setup(
      { seed: 11, players: [{ name: 'Me', controller: 'human' }, { name: 'Bot', controller: 'human' }], scenario: 'quickAndEasy' },
      cardsForScenario('quickAndEasy'),
      pilesForScenario('quickAndEasy'),
    ));
    const knifeId = 'we-004#probe';
    const s: GameState = {
      ...base,
      cards: { ...base.cards, [knifeId]: { instanceId: knifeId, cardId: 'we-004', location: { zone: 'hand', index: 0 } } },
      seats: base.seats.map((p, i) => (i === 0
        ? { ...p, hand: [knifeId, ...p.hand], exploresLeft: 1, turnAmmo: 10 }
        : p)),
    };
    const html = renderToStaticMarkup(<ActionBar state={s} seat={0} onAction={() => {}} />);
    // Versus has no Mansion, so there is no Explore control — the Attack button
    // spends the Explore and the picker supplies its weapons.
    expect(html).toContain('data-attack-foot');
    expect(html).toContain('data-attack-button="1"');
    expect(html).toContain('Attack Bot');
    expect(html).not.toContain('data-explore-picker');
    expect(html).toContain('data-explore-choose');
  });

  it('offers every Infection card in an Infected attacker\'s hand, all pre-selected', () => {
    const scenarioDef = SCENARIOS.find(s => s.id === 'outbreak');
    const base = startTurn(setup(
      { seed: 11, players: [{ name: 'Me', controller: 'human' }, { name: 'Bot', controller: 'human' }], scenario: 'outbreak' },
      cardsForScenario('outbreak'),
      pilesForScenario('outbreak'),
      (scenarioDef as { mansionCards?: readonly { cardId: string; count: number }[] } | undefined)?.mansionCards,
    ));
    const cards = { ...base.cards };
    for (const id of ['in-001#z1', 'in-006#z2', 'ch-033#z3']) {
      cards[id] = { instanceId: id, cardId: id.split('#')[0]!, location: { zone: 'hand', index: 0 } };
    }
    const s: GameState = {
      ...base,
      cards,
      seats: base.seats.map((p, i) => (i === 0
        ? {
            ...p,
            isInfectedCharacter: true as const,
            characterInstanceId: 'ch-033#z3',
            hand: ['in-001#z1', 'in-006#z2'],
            exploresLeft: 1,
          }
        : p)),
    };
    const html = renderToStaticMarkup(<ActionBar state={s} seat={0} onAction={() => {}} />);
    expect(html).toContain('data-attack-picker');
    expect(html).toContain('data-attack-option="in-001#z1"');
    expect(html).toContain('data-attack-option="in-006#z2"');
    // One attack plays every eligible Infection card: all boxes start checked.
    expect(html.match(/data-attack-option=/g)?.length).toBe(2);
    expect(html.match(/checked=""/g)?.length).toBe(2);
    expect(html).toContain('Attack Bot');
    expect(html).toContain('2 infection cards');
  });

  it('renders one guided Attach to partner button for a human seat', () => {
    // Wesker (ch-001) has no "cannot attach non-Infected cards" restriction.
    // Partner is Leon (ch-002), who also has no restriction, so a weapon
    // can be attached to the partner.
    const base = startTurn(setup(
      { seed: 11, players: [
        { name: 'Me', controller: 'human', characterCardId: 'ch-001', partnerCharacterId: 'ch-002' },
        { name: 'Bot', controller: 'human', characterCardId: 'ch-003' },
      ], partnerMode: true },
      PREMIER_CARDS,
      FIRST_TIMER_PILES,
    ));
    // Guarantee a weapon in hand so the guided attach is legal.
    const handgunId = 'we-009#probe';
    const s: GameState = {
      ...base,
      cards: { ...base.cards, [handgunId]: { instanceId: handgunId, cardId: 'we-009', location: { zone: 'hand', index: 0 } } },
      seats: base.seats.map((p, i) => (i === 0 ? { ...p, hand: [handgunId, ...p.hand] } : p)),
    };
    const html = renderToStaticMarkup(<ActionBar state={s} seat={0} onAction={() => {}} />);
    expect(html).toContain('Other actions');
    expect(html).toContain('Attach to partner');
    // One button, not one per legal card.
    expect(html).not.toContain('Attach Handgun to Partner');
    expect(html).toContain('data-extra-action="attachToPartnerStart"');
  });

  it('renders the Skill Area immediately right of the character/partner cards', () => {
    const base = startTurn(setup(
      { seed: 11, players: [{ name: 'Me', controller: 'human' }, { name: 'Bot', controller: 'human' }], skillSystem: true },
      [...PREMIER_CARDS, ...MERCENARIES_CARDS],
      FIRST_TIMER_PILES,
    ));
    // Give seat 0 a Skill Area holding one Skill (skipping the draft).
    const skillInst = 'sk-001#probe';
    const s: GameState = {
      ...base,
      seats: base.seats.map((p, i) => (i === 0 ? { ...p, skills: [skillInst] } : p)),
      cards: { ...base.cards, [skillInst]: { instanceId: skillInst, cardId: 'sk-001', location: { zone: 'playArea', index: 0 } } },
    };
    const html = renderToStaticMarkup(<ActionBar state={s} seat={0} onAction={() => {}} />);
    expect(html).toContain('data-testid="skill-panel"');
    expect(html).toContain('Extension LV.1');
    // Order: character/partner cards, then the Skill Area, then the deck.
    expect(html.indexOf('data-character-row')).toBeLessThan(html.indexOf('data-skill-column'));
    expect(html.indexOf('data-skill-column')).toBeLessThan(html.indexOf('data-anim-zone="deck"'));
  });
});

describe('ActionBar "Other actions" location buttons', () => {
  /** Two revealed rooms on the table, seat 0 active with gold and buys. */
  function twoRooms(): GameState {
    const base = startTurn(setup(
      { seed: 11, players: [{ name: 'Me', controller: 'human' }, { name: 'Bot', controller: 'human' }] },
      [...PREMIER_CARDS, ...CUSTOM_CARDS],
      FIRST_TIMER_PILES,
    ));
    const ids = ['loc-002#ab1', 'loc-017#ab2'];
    const cards = { ...base.cards };
    for (const id of ids) {
      cards[id] = { instanceId: id, cardId: id.split('#')[0]!, location: { zone: 'supply', index: 0 } };
    }
    // The Underground Passage / Attic shortcuts only enumerate when the player
    // holds an Action card.
    const actionId = 'cv-001#ab3';
    cards[actionId] = { instanceId: actionId, cardId: 'cv-001', location: { zone: 'hand', index: 0, seat: 0 } };
    const seat0 = base.seats[0];
    return {
      ...base,
      cards,
      locations: ids.map(id => ({ instanceId: id, cubes: {}, revealedBy: 0 })),
      seats: base.seats.map((p, i) => (i === 0
        ? { ...p, turnGold: 200, buysLeft: 4, hand: [...(seat0?.hand ?? []), actionId] }
        : p)),
    };
  }

  it('labels each location action with the slot it occupies in the location area', () => {
    const html = renderToStaticMarkup(<ActionBar state={twoRooms()} seat={0} onAction={() => {}} />);
    expect(html).toContain('USE LOC:1');
    expect(html).toContain('USE LOC:2');
    // the generic fallback still names the action type
    expect(html).toContain('data-extra-action="useLocation"');
    expect(html).toContain('data-extra-action="passageStart"');
  });
});
