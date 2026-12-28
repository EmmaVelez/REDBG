import type { CardDef } from '../types';

/**
 * Custom card line — fan-designed cards that are NOT part of any official set.
 *
 * These are reachable ONLY when a room enables the Custom Cards option: the
 * server appends the selected ids via `cardsForScenario(id, { customCards })`
 * and `setup()` always adds every custom mansion card it finds in that list to
 * the Mansion deck. They are deliberately NOT part of `ALL_CARDS`, so the
 * toggle is the single switch that brings them into a game.
 *
 * Ids use their own prefix to avoid colliding with the official printed
 * numbering (MA-025 is already Alliance's Duvalia; `cc-` is a fan-printed code).
 */
export const CUSTOM_CARDS: ReadonlyArray<CardDef> = [
  {
    id: 'mx-001',
    name: 'Mr. X',
    type: 'infected',
    set: 'custom',
    text: 'If this infected is not defeated, place it on top of the mansion as the 5th upcoming card.',
    copies: 2,
    hp: 60,
    attack: 30,
    decorations: 5,
    infectedEffects: [{ kind: 'onNotDefeatedInsertIntoMansionAt', position: 5 }],
  },
  {
    id: 'nyx-001',
    name: 'NYX',
    type: 'infected',
    set: 'custom',
    text: 'When this infected is revealed, all non-exploring characters take 40 damage.',
    copies: 1,
    hp: 80,
    attack: 60,
    decorations: 7,
    infectedEffects: [{ kind: 'onRevealFlatDamageToNonExploringCharacters', amount: 40 }],
  },
  {
    id: 'cu-001',
    name: 'Ricardo Irving',
    type: 'character',
    set: 'custom',
    text: 'Level 1: During your turn, you can Reveal the top card of your Inventory. If it is an Action, move it to your hand.\nLevel 2: When Ricardo would take more than 30 Damage, you can lower that Damage by 10. In that case, give 10 Damage to any Character.',
    copies: 1,
    maxHp: 80,
    level1At: 3,
    level2At: 8,
    levels: [
      { level: 1, text: 'During your turn, you can Reveal the top card of your Inventory. If it is an Action, move it to your hand.' },
      { level: 2, text: 'When Ricardo would take more than 30 Damage, you can lower that Damage by 10. In that case, give 10 Damage to any Character.' },
    ],
    abilities: [
      { kind: 'revealInventoryTopForAction', level: 1 },
      { kind: 'damageReductionAndGiveDamage', threshold: 30, reduction: 10, give: 10, level: 2 },
    ],
  },
  {
    // Fan character (Bandai print, code CH-000). Parker Luciani — the L1 gate
    // is 2 Decorations, the L2 gate is 6. L1 reuses the established
    // ammoReqReduction kind (cc-001 Claire carries the same Shotgun discount).
    id: 'cu-002',
    name: 'Parker Luciani',
    type: 'character',
    set: 'custom',
    text: 'Level 1: \"Shotgun\" Weapons Parker uses get -10 Ammo Requirement.\nLevel 2: \"Shotgun\" Weapons Parker uses get +10 Damage for each Infected he is Battling.',
    copies: 1,
    maxHp: 100,
    level1At: 2,
    level2At: 6,
    levels: [
      { level: 1, text: '\"Shotgun\" Weapons Parker uses get -10 Ammo Requirement.' },
      { level: 2, text: '\"Shotgun\" Weapons Parker uses get +10 Damage for each Infected he is Battling.' },
    ],
    abilities: [
      { kind: 'ammoReqReduction', tag: 'shotgun', amount: 10, level: 1 },
      { kind: 'weaponTagPlusDamagePerInfectedBattled', tag: 'shotgun', amount: 10, level: 2 },
    ],
  },
  {
    // Fan character (Bandai print, code CH-000). Quint Cetcham — the L1 gate
    // is 1 Decoration, the L2 gate is 7. L1 mirrors Krauser's
    // gainKnifeAtTurnStart market-top gain; L2 mirrors AC-038 Mind Control's
    // reveal-hand-then-choose chain, but the ACTOR discards the chosen card.
    id: 'cu-003',
    name: 'Quint Cetcham',
    type: 'character',
    set: 'custom',
    text: 'Level 1: During your turn, you can Gain 1 \"Explosive\" Weapon.\nLevel 2: During your turn, you can look at another Player\'s Hand. Choose a Card there and Discard it.',
    copies: 1,
    maxHp: 70,
    level1At: 1,
    level2At: 7,
    levels: [
      { level: 1, text: 'During your turn, you can Gain 1 \"Explosive\" Weapon.' },
      { level: 2, text: 'During your turn, you can look at another Player\'s Hand. Choose a Card there and Discard it.' },
    ],
    abilities: [
      { kind: 'gainMarketWeaponWithTagDuringTurn', tag: 'explosive', level: 1 },
      { kind: 'peekHandDiscardChosenCard', level: 2 },
    ],
  },
  {
    // Fan character (Bandai print, code CU-001 — taken by Ricardo Irving
    // above, so the family prefix moves Ashley to cu-004). Gates read from
    // the shield emblems (user-confirmed): Level 1 at 0 Decorations (she
    // starts at Level 1), Level 2 at 6.
    id: 'cu-004',
    name: 'Ashley Graham',
    type: 'character',
    set: 'custom',
    text: 'Level 1: If Ashley explores during this turn, reveal one card from the Mansion deck. If it is an Infected, she may receive 10 damage and put that Infected at the bottom of the Mansion deck, then reveal the next card.\nLevel 2: When Ashley sends an Infected to the bottom of the Mansion deck, she is immune to that Infected\'s effects.',
    copies: 1,
    maxHp: 60,
    level1At: 0,
    level2At: 6,
    levels: [
      { level: 1, text: 'If Ashley explores during this turn, reveal one card from the Mansion deck. If it is an Infected, she may receive 10 damage and put that Infected at the bottom of the Mansion deck, then reveal the next card.' },
      { level: 2, text: 'When Ashley sends an Infected to the bottom of the Mansion deck, she is immune to that Infected\'s effects.' },
    ],
    abilities: [
      { kind: 'ashleyBottomInfectedOnExplore', amount: 10, level: 1 },
      { kind: 'ashleyImmuneToBottomedInfectedThisTurn', level: 2 },
    ],
  },
  {
    // Fan character (prints CU-005): Ashley Graham (Resolute) — alternate
    // version of Ashley Graham with damage mitigation and infected control.
    // Manny ruling: Level 1 at 0 Decorations (starts at L1), Level 2 at 5.
    id: 'cu-005',
    name: 'Ashley Graham (Resolute)',
    type: 'character',
    set: 'custom',
    text: 'Level 1: While exploring, Ashley only takes 5 damage from each undefeated Infected; all of Ashley\'s Weapons get -10 Damage.\nLevel 2: For every two Infected revealed during an Explore, Ashley may put one of them at the bottom of the Mansion.',
    copies: 1,
    maxHp: 60,
    level1At: 0,
    level2At: 5,
    levels: [
      { level: 1, text: 'While exploring, Ashley only takes 5 damage from each undefeated Infected; all of Ashley\'s Weapons get -10 Damage.' },
      { level: 2, text: 'For every two Infected revealed during an Explore, Ashley may put one of them at the bottom of the Mansion.' },
    ],
    abilities: [
      { kind: 'ashleyResoluteDamageReduction', level: 1 },
      { kind: 'ashleyResoluteBottomInfectedPerTwo', level: 2 },
    ],
  },
  {
    // Fan character (WIP alternative Ashley print). The card hands her a
    // Partner regardless of the room's Partner Modification setting: a random
    // CHARACTER literally named "Leon S. Kennedy" (every printing is eligible).
    // Because she cannot use Weapons, the seat explores with Leon leading; any
    // Damage Leon takes is split evenly with her (Leon rounds up). Manny ruling:
    // Level 1 at 0 Decorations (starts at L1), Level 2 at 8.
    id: 'cu-006',
    name: 'Ashley Graham',
    type: 'character',
    set: 'custom',
    text: 'Ashley cannot use weapons or explore, at the start of the game one random character named "Leon S. Kennedy" becomes her partner, damage done to Leon is split with Ashley\nAt the beginning of her turn, gains +1 Action and +1 Buy.',
    copies: 1,
    maxHp: 60,
    level1At: 0,
    level2At: 8,
    levels: [
      { level: 1, text: 'Ashley cannot use weapons or explore, at the start of the game one random character named "Leon S. Kennedy" becomes her partner, damage done to Leon is split with Ashley' },
      { level: 2, text: 'At the beginning of her turn, gains +1 Action and +1 Buy.' },
    ],
    abilities: [
      { kind: 'cannotUseWeapons', level: 1 },
      { kind: 'setupNamedPartner', name: 'Leon S. Kennedy', level: 1 },
      { kind: 'splitPartnerDamageWithMain', level: 1 },
      { kind: 'turnStartPlusAction', amount: 1, level: 2 },
      { kind: 'plusBuyPassive', amount: 1, level: 2 },
    ],
  },
  {
    // Fan character (CCH-001). The print code CH-006 is already the official
    // Ada Wong, so Manny chose the CCH prefix for this card.
    // L1: at the end of her turn, after drawing her hand back to 5, she draws
    // +2 more cards; then she takes 5 Damage per card in her Discard Pile.
    // L2: her explores deal extra Damage equal to the gap between her printed
    // starting Health (75) and her current Health.
    id: 'cch-001',
    name: 'Allyson',
    type: 'character',
    set: 'custom',
    text: 'At the end of her turn, after drawing her hand to 5, Allyson draws +2 cards, then takes 5 damage per card in her discard pile.\nAllyson deals additional damage during her explores equal to the difference between her starting health and current health.',
    copies: 1,
    maxHp: 75,
    level1At: 1,
    level2At: 5,
    levels: [
      { level: 1, text: 'At the end of her turn, after drawing her hand to 5, Allyson draws +2 cards, then takes 5 damage per card in her discard pile.' },
      { level: 2, text: 'Allyson deals additional damage during her explores equal to the difference between her starting health and current health.' },
    ],
    abilities: [
      { kind: 'endOfTurnDrawCards', count: 2, level: 1 },
      { kind: 'endOfTurnDamagePerDiscardCard', amount: 5, level: 1 },
      { kind: 'exploreDamagePerMissingStartingHp', level: 2 },
    ],
  },
  {
    // Fan character (CCH-002). The printed code CH-001 is already the
    // official character, so the CCH prefix distinguishes this card.
    // L1: when ANOTHER player explores, after all mansion cards are
    // revealed, Alfred may send one revealed card to the bottom of the
    // mansion deck; the next card is treated as revealed instead.
    // L2: when another player explores, after all mansion cards are
    // revealed, Alfred may force that player to reveal an additional
    // mansion card.
    // Engine note: both stages are post-reveal reactive windows — the
    // single-explore pendingExplore deferral, and for multi-explore batches
    // a park on the pre-branch snapshot after the expansion loop completes
    // (alfredMultiExplore), re-dispatching the explore on answer.
    id: 'cch-002',
    name: 'Alfred Ashford',
    type: 'character',
    set: 'custom',
    printedCode: 'CH-001',
    text: 'Level 1: When another player explores, after all mansion cards are revealed, you can send one of them to the bottom of the mansion deck; in that case replace it with the next card in the mansion deck, treat it as though it had been revealed.\nLevel 2: When another player explores, after all mansion cards are revealed, you can force that player to reveal an additional mansion card.',
    copies: 1,
    maxHp: 70,
    level1At: 1,
    level2At: 5,
    levels: [
      { level: 1, text: 'When another player explores, after all mansion cards are revealed, you can send one of them to the bottom of the mansion deck; in that case replace it with the next card in the mansion deck, treat it as though it had been revealed.' },
      { level: 2, text: 'When another player explores, after all mansion cards are revealed, you can force that player to reveal an additional mansion card.' },
    ],
    abilities: [
      { kind: 'alfredBottomRevealedMansionCard', level: 1 },
      { kind: 'alfredForceAdditionalReveal', level: 2 },
    ],
  },
  {
    id: 'ci-002',
    name: 'Infected Crow',
    type: 'infected',
    set: 'custom',
    text: 'When this Infected is Revealed, Reveal the next card of the Mansion. If it\'s an Infected the Exploring Character(s) is now Battling that as well. Otherwise shuffle that card into the Mansion.',
    copies: 5,
    hp: 20,
    attack: 10,
    decorations: 2,
    infectedEffects: [{ kind: 'onRevealRevealNextMansionCard' }],
  },
  {
    // Fan card pair (BOTH cards print CI-009). Rachael Foley's first
    // encounter soaks damage from spent "Ammo x10" cards and spawns the Ooze
    // (ma-000) into the Mansion when defeated; the Ooze cannot be defeated
    // while the exploring player has an "Ammo x10" in their Discard Pile.
    id: 'ci-009',
    name: 'Rachael Foley (First Encounter)',
    type: 'infected',
    set: 'custom',
    text: 'When Revealed, this infected takes 10 Damage less for each 10xAmmo in the Exploring Player\'s Discard Pile.\nWhen defeated, shuffle a card named "RACHAEL FOLEY OOZE" into the Mansion.',
    copies: 1,
    hp: 60,
    attack: 50,
    decorations: 5,
    infectedEffects: [
      { kind: 'onRevealDamageReductionPerAmmoX10InDiscard', amount: 10 },
      { kind: 'onDefeatShuffleCardIntoMansion', cardId: 'ma-000' },
    ],
  },
  {
    // Fan card (prints CI-009, paired with the First Encounter above). The
    // Ooze is undefeatable while the exploring player has an "Ammo x10" in
    // their Discard Pile — which is exactly what the First Encounter soak
    // encourages, so the pair reads as one encounter.
    id: 'ma-000',
    name: 'Rachael Foley (ooze)',
    type: 'infected',
    set: 'custom',
    text: 'When Revealed, if Exploring Player has a 10ammo in their discard pile this Infected cannot be defeated.',
    copies: 1,
    hp: 70,
    attack: 65,
    decorations: 8,
    infectedEffects: [{ kind: 'cannotBeDefeatedIfAmmoX10InDiscard' }],
  },
  {
    // Fan card (printed code CI-001). Oscar tramples the exploring Character
    // when he survives, trashing the highest-Damage Weapon(s) they are using.
    id: 'ci-001',
    name: 'Oscar - Zombie Elephant',
    type: 'infected',
    set: 'custom',
    text: 'If OSCAR is not defeated he tramples the exploring Character, trashing the highest Damage Weapon(s) they are using.',
    copies: 1,
    hp: 120,
    attack: 10,
    decorations: 7,
    infectedEffects: [{ kind: 'onNotDefeatedTrashHighestDamageUsedWeapons' }],
  },
  {
    // Fan card (printed code CI-003). The First Encounter hands every player a
    // 10x Ammo on reveal and replaces itself with the official boss card
    // ("Osmund Saddler", MA-054) when it is defeated.
    id: 'ci-003',
    name: 'Osmund Saddler (First Encounter)',
    type: 'infected',
    set: 'custom',
    text: 'When Revealed each player gains a 10xAmmo.\nWhen this Infected is defeated, Shuffle a card named "OSMUND SADDLER" into the Mansion.',
    copies: 1,
    hp: 60,
    attack: 50,
    decorations: 5,
    infectedEffects: [
      { kind: 'onRevealEachPlayerGainsAmmoX10', count: 1 },
      { kind: 'onDefeatShuffleCardIntoMansion', cardId: 'ma-054' },
    ],
  },
  {
    // Fan card (printed code CI-010). On reveal the exploring player nominates
    // a player who must spend their WHOLE Explore pool on their next turn; on
    // defeat it shuffles the Queen Leech (ci-011) into the Mansion.
    id: 'ci-010',
    name: 'James Marcus',
    type: 'infected',
    set: 'custom',
    text: 'When Revealed, the Exploring Player picks a Player; that Player must use all their Explores in their next turn.\nWhen this Infected is Defeated, shuffle a card named "QUEEN LEECH" into the Mansion.',
    copies: 1,
    hp: 60,
    attack: 50,
    decorations: 5,
    infectedEffects: [
      { kind: 'onRevealChoosePlayerMustUseAllExploresNextTurn' },
      { kind: 'onDefeatShuffleCardIntoMansion', cardId: 'ci-011' },
    ],
  },
  {
    // Fan card (printed code CI-011). Its printed Health is "X": it is set when
    // it is revealed, to the leading exploring Character's Maximum Health.
    // `hp` below is only the fallback used if the effect is negated.
    id: 'ci-011',
    name: 'Queen Leech',
    type: 'infected',
    set: 'custom',
    text: "Queen Leech's Health is equal to the total Maximum Health of Exploring Characters.",
    copies: 1,
    hp: 60,
    attack: 70,
    decorations: 8,
    infectedEffects: [{ kind: 'onRevealHpEqualsExploringCharacterMaxHp' }],
  },

  {
    id: 'ev-001',
    name: 'Zombie Grab',
    type: 'event',
    set: 'custom',
    text: 'Trash a weapon from your hand or discard pile; otherwise, take 20 damage, then shuffle this card into the mansion.',
    copies: 1,
  },
  {
    // Fan card (Bandai print, no card number on the card). Manny's ruling
    // (2026-11-10): "the exploring character must explore again" = +1 Explore
    // and a must-explore obligation, and "this turn, all infected gain" is a
    // turn-long buff (it also covers the forced second explore).
    id: 'ev-002',
    name: 'Nemesis Pursuit',
    type: 'event',
    set: 'custom',
    text: 'When this event is revealed, the exploring character must explore again. This turn, all infected gain +10 health and +20 damage. Remove this event from the game afterwards.',
    copies: 1,
  },
  {
    id: 'fch-008',
    name: 'Sherry Birkin',
    type: 'character',
    set: 'custom',
    text: 'Sherry cannot use Weapons. Once per turn Sherry can force another Player to Explore with her. Sherry\'s hand and Sherry\'s Items this turn can assist that Player. Defeated Infected are awarded to Sherry. Any Damage is split evenly between both Characters. The Exploring Player draws a new Hand after.',
    copies: 1,
    maxHp: 50,
    level1At: 0,
    levels: [
      { level: 1, text: 'Sherry cannot use Weapons. Once per turn Sherry can force another Player to Explore with her. Sherry\'s hand and Sherry\'s Items this turn can assist that Player. Defeated Infected are awarded to Sherry. Any Damage is split evenly between both Characters. The Exploring Player draws a new Hand after.' },
    ],
    abilities: [
      { kind: 'cannotUseWeapons', level: 1 },
      { kind: 'forceAllyExploreWithSupport', level: 1 },
      { kind: 'cannotBePartner', level: 1 },
    ],
  },
  {
    id: 'lk-001',
    name: 'Leon S. Kennedy',
    type: 'character',
    set: 'custom',
    text: 'Level 1: While Leon is using 2 or more pistols, Leon does an additional 5 damage for each pistol.\\nLevel 2: All cards in your play area are also labeled as pistol.',
    copies: 1,
    maxHp: 90,
    level1At: 1,
    level2At: 8,
    levels: [
      { level: 1, text: 'While Leon is using 2 or more pistols, Leon does an additional 5 damage for each pistol.' },
      { level: 2, text: 'All cards in your play area are also labeled as pistol.' },
    ],
    abilities: [
      { kind: 'plusDamagePerPistolUsed', amount: 5, threshold: 2, level: 1 },
      { kind: 'playAreaCardsArePistols', level: 2 },
    ],
  },
  {
    id: 'rc-002',
    name: 'Rebecca Chambers',
    type: 'character',
    set: 'custom',
    text: 'Level 1: If Rebecca doesn\'t explore this turn, she heals 10 health at the end of the turn.\\nLevel 2: All your "Machine Gun" weapons get +5 damage.',
    copies: 1,
    maxHp: 80,
    level1At: 3,
    level2At: 8,
    levels: [
      { level: 1, text: 'If Rebecca doesn\'t explore this turn, she heals 10 health at the end of the turn.' },
      { level: 2, text: 'All your "Machine Gun" weapons get +5 damage.' },
    ],
    abilities: [
      { kind: 'healIfDidNotExplore', amount: 10, level: 1 },
      { kind: 'plusDamageForWeaponTag', tag: 'machineGun', amount: 5, level: 2 },
    ],
  },
  {
    id: 'fch-001',
    name: 'Carlos Oliveira',
    type: 'character',
    set: 'custom',
    text: 'Level 1: Once during your turn, draw one card from your inventory. If it is a Weapon or Ammo card, add it to your hand, otherwise discard it.\\nLevel 2: At the beginning of your turn search your discard pile for an Ammo card and add it to your hand.',
    copies: 1,
    maxHp: 80,
    level1At: 2,
    level2At: 5,
    levels: [
      { level: 1, text: 'Once during your turn, draw one card from your inventory. If it is a Weapon or Ammo card, add it to your hand, otherwise discard it.' },
      { level: 2, text: 'At the beginning of your turn search your discard pile for an Ammo card and add it to your hand.' },
    ],
    abilities: [
      { kind: 'drawFromInventoryOncePerTurn', level: 1 },
      { kind: 'searchDiscardForAmmoAtTurnStart', level: 2 },
    ],
  },
  {
    id: 'cr-001',
    name: 'Claire Redfield',
    type: 'character',
    set: 'custom',
    text: 'Level 1: You get +1 Buy.\\nLevel 2: At the start of your turn, you can get +2 Actions and -2 Buy.',
    copies: 1,
    maxHp: 70,
    level1At: 0,
    level2At: 7,
    levels: [
      { level: 1, text: 'You get +1 Buy.' },
      { level: 2, text: 'At the start of your turn, you can get +2 Actions and -2 Buy.' },
    ],
    abilities: [
      { kind: 'plusBuyPassive', amount: 1, level: 1 },
      { kind: 'turnStartActionsForBuy', actions: 2, buy: 2, level: 2 },
    ],
  },
  {
    id: 'cv-001',
    name: 'Cover-up',
    type: 'action',
    set: 'custom',
    text: 'You may Trash this card from your hand at the beginning of any Player\'s turn. In that case, look at the top Card of the Mansion. You may move it to the bottom of the Mansion.',
    copies: 5,
    cost: 60,
    bonuses: { actions: 1, cards: 1 },
    actionEffects: [{ kind: 'trashFromHandAtTurnStartPeekMansionTop' }],
  },
  {
    id: 'bc-001',
    name: 'Billy Coen',
    type: 'character',
    set: 'custom',
    text: 'Level 1: \\"Melee\\" weapons cost 10 gold less in your turn.\\nLevel 2: All your \\"melee\\" weapons get +10 damage.',
    copies: 1,
    maxHp: 70,
    level1At: 2,
    level2At: 5,
    levels: [
      { level: 1, text: '\\"Melee\\" weapons cost 10 gold less in your turn.' },
      { level: 2, text: 'All your \\"melee\\" weapons get +10 damage.' },
    ],
    abilities: [
      { kind: 'weaponBuyCostReduction', tag: 'melee', amount: 10, level: 1 },
      { kind: 'weaponTagPlusDamage', tag: 'melee', amount: 10, level: 2 },
    ],
  },
  {
    id: 'cc-001',
    name: 'Claire Redfield',
    type: 'character',
    set: 'custom',
    text: 'Level 1: Your \\"Shotgun\\" Weapons have -10 Ammo Requirement.\\nLevel 2: When you Defeat an Infected with a \\"Shotgun\\" Weapon Heal 5 Health.',
    copies: 1,
    maxHp: 90,
    level1At: 2,
    level2At: 5,
    levels: [
      { level: 1, text: 'Your \\"Shotgun\\" Weapons have -10 Ammo Requirement.' },
      { level: 2, text: 'When you Defeat an Infected with a \\"Shotgun\\" Weapon Heal 5 Health.' },
    ],
    abilities: [
      { kind: 'ammoReqReduction', tag: 'shotgun', amount: 10, level: 1 },
      { kind: 'healOnDefeatWithWeaponTag', tag: 'shotgun', heal: 5, level: 2 },
    ],
  },
  {
    // Fan character (printed code CC-002). Same family as cc-001 Claire.
    id: 'cc-002',
    name: 'Javier Hidalgo',
    type: 'character',
    set: 'custom',
    text: 'Level 1: During your turn you can reveal a "Machine Gun" Weapon from your hand; if you do you get +2 cards.\\nLevel 2: All your "Machine Gun" Weapons get +10 Damage.',
    copies: 1,
    maxHp: 100,
    level1At: 3,
    level2At: 6,
    levels: [
      { level: 1, text: 'During your turn you can reveal a "Machine Gun" Weapon from your hand; if you do you get +2 cards.' },
      { level: 2, text: 'All your "Machine Gun" Weapons get +10 Damage.' },
    ],
    abilities: [
      { kind: 'revealWeaponTagFromHandForCards', tag: 'machineGun', amount: 2, level: 1 },
      { kind: 'plusDamageForWeaponTag', tag: 'machineGun', amount: 10, level: 2 },
    ],
  },
  {
    // Fan character (printed code CC-003). Same family as cc-001/cc-002.
    id: 'cc-003',
    name: 'Svetlana Belikova',
    type: 'character',
    set: 'custom',
    text: 'Level 1: Whenever Svetlana would take damage, you may remove an XP to reduce it by 20.\nLevel 2: During your turn, you may remove an XP to have her deal an additional 20 Damage this turn.',
    copies: 1,
    maxHp: 80,
    level1At: 5,
    level2At: 8,
    levels: [
      { level: 1, text: 'Whenever Svetlana would take damage, you may remove an XP to reduce it by 20.' },
      { level: 2, text: 'During your turn, you may remove an XP to have her deal an additional 20 Damage this turn.' },
    ],
    abilities: [
      { kind: 'damageReductionForXp', amount: 20, level: 1 },
      { kind: 'xpForPlusDamageThisTurn', amount: 20, level: 2 },
    ],
  },
  {
    // Fan character (printed code FCH-003). Richard Aiken, S.T.A.R.S. Bravo.
    id: 'fch-003',
    name: 'Richard Aiken',
    type: 'character',
    set: 'custom',
    text: 'Level 1: After being fatally wounded, you do not need to skip your next turn.\\nLevel 2: Reduce the damage of a fatally wounding attack by 10. If your health remains above 0 the attack is not fatally wounding.',
    copies: 1,
    maxHp: 80,
    level1At: 3,
    level2At: 7,
    levels: [
      { level: 1, text: 'After being fatally wounded, you do not need to skip your next turn.' },
      { level: 2, text: 'Reduce the damage of a fatally wounding attack by 10. If your health remains above 0 the attack is not fatally wounding.' },
    ],
    abilities: [
      { kind: 'noTurnSkipAfterDowned', level: 1 },
      { kind: 'fatalWoundDamageReduction', amount: 10, level: 2 },
    ],
  },
  {
    // Fan character (printed code FCH-007). Jill Valentine in her S.T.A.R.S. gear.
    id: 'fch-007',
    name: 'Jill Valentine (S.T.A.R.S.)',
    type: 'character',
    set: 'custom',
    text: 'Level 1: During your turn, you get +1 Buy and Gold x10.\\nLevel 2: When Jill Explores, you can look at one player\'s top Inventory card. If it is a Weapon you may take it.',
    copies: 1,
    maxHp: 70,
    level1At: 4,
    level2At: 7,
    levels: [
      { level: 1, text: 'During your turn, you get +1 Buy and Gold x10.' },
      { level: 2, text: 'When Jill Explores, you can look at one player\'s top Inventory card. If it is a Weapon you may take it.' },
    ],
    abilities: [
      { kind: 'plusBuyPassive', amount: 1, level: 1 },
      { kind: 'goldAtTurnStart', amount: 10, level: 1 },
      { kind: 'explorePeekInventoryTopTakeWeapon', level: 2 },
    ],
  },
  {
    id: 'rc-001',
    name: 'Rebecca Chambers',
    type: 'character',
    set: 'custom',
    text: 'Level 1: At the beginning of your turn, you can get +1 card, and if you do, discard a card.\nLevel 2: When you discard a card because of a card effect during your turn, you gain +20 gold.',
    copies: 1,
    maxHp: 70,
    level1At: 2,
    level2At: 7,
    levels: [
      { level: 1, text: 'At the beginning of your turn, you can get +1 card, and if you do, discard a card.' },
      { level: 2, text: 'When you discard a card because of a card effect during your turn, you gain +20 gold.' },
    ],
    abilities: [
      { kind: 'turnStartDrawThenDiscardCard', level: 1 },
      { kind: 'goldWhenDiscardingAtTurnStart', amount: 20, level: 2 },
    ],
  },
  {
    // Fan card (printed code CH-001, which is already Albert Wesker in the
    // Premier set, so the id uses Jake's initials like cu-001 / lk-001).
    id: 'jm-001',
    name: 'Jake Muller',
    type: 'character',
    set: 'custom',
    text: 'Level 1: When Jake takes more than 30 Damage, Trash the top 2 cards from your Discard Pile.\nLevel 2: Every Infected with more than 40 Health that Jake defeats gets +1 Decoration.',
    copies: 1,
    maxHp: 100,
    level1At: 0,
    level2At: 7,
    levels: [
      { level: 1, text: 'When Jake takes more than 30 Damage, Trash the top 2 cards from your Discard Pile.' },
      { level: 2, text: 'Every Infected with more than 40 Health that Jake defeats gets +1 Decoration.' },
    ],
    abilities: [
      { kind: 'trashTopFromDiscardOnBigHit', threshold: 30, count: 2, level: 1 },
      { kind: 'plusDecorationOnDefeatHighHp', threshold: 40, amount: 1, level: 2 },
    ],
  },
  {
    // Fan card (Bandai print, code CH-000). Rachael Foley — the L1 gate is 1
    // Decoration, the L2 gate is 5.
    id: 'ch-000',
    name: 'Rachael Foley',
    type: 'character',
    set: 'custom',
    text: 'Level 1: At the beginning of your turn, you can get +1 Explore. If so, Rachael must Explore at least twice this turn.\nLevel 2: Whenever Rachael Explores, if she has no Partner and she has 50 or less Health, she gets +20 damage this turn.',
    copies: 1,
    maxHp: 80,
    level1At: 1,
    level2At: 5,
    levels: [
      { level: 1, text: 'At the beginning of your turn, you can get +1 Explore. If so, Rachael must Explore at least twice this turn.' },
      { level: 2, text: 'Whenever Rachael Explores, if she has no Partner and she has 50 or less Health, she gets +20 damage this turn.' },
    ],
    abilities: [
      { kind: 'turnStartPlusExploreRequiresTwoExplores', level: 1 },
      { kind: 'exploreDamageIfNoPartnerLowHp', amount: 20, hpThreshold: 50, level: 2 },
    ],
  },
  {
    // Fan card (printed code FCH-002). HUNK — the L1 gate is 2 Decorations,
    // the L2 gate is 5.
    id: 'fch-002',
    name: 'HUNK',
    type: 'character',
    set: 'custom',
    text: 'Level 1: All your "Machine Gun" Weapons get -10 Ammo Requirement.\nLevel 2: If you have more than 100 Ammo, all your "Machine Gun" Weapons get +10 Damage.',
    copies: 1,
    maxHp: 100,
    level1At: 2,
    level2At: 5,
    levels: [
      { level: 1, text: 'All your "Machine Gun" Weapons get -10 Ammo Requirement.' },
      { level: 2, text: 'If you have more than 100 Ammo, all your "Machine Gun" Weapons get +10 Damage.' },
    ],
    abilities: [
      { kind: 'ammoReqReduction', tag: 'machineGun', amount: 10, level: 1 },
      { kind: 'plusDamageForWeaponTagIfAmmoAbove', tag: 'machineGun', threshold: 100, amount: 10, level: 2 },
    ],
  },

  {
    // Fan card (printed code CH-007). B4M Chris Redfield. Gates 3 / 6.
    id: 'b4m-ch-007',
    name: 'Chris Redfield',
    type: 'character',
    set: 'custom',
    text: 'Level 1: Once per round, when an Infected would deal any Damage, you can lower that Damage\'s number by 10. In that case, Gain 1 "Ammo x10".\nLevel 2: Once during your turn, when you Trash a card, get +1 card.',
    copies: 1,
    maxHp: 90,
    level1At: 3,
    level2At: 6,
    levels: [
      { level: 1, text: 'Once per round, when an Infected would deal any Damage, you can lower that Damage\'s number by 10. In that case, Gain 1 "Ammo x10".' },
      { level: 2, text: 'Once during your turn, when you Trash a card, get +1 card.' },
    ],
    abilities: [
      { kind: 'infectedDamageReductionOncePerRoundGainAmmo', amount: 10, level: 1 },
      { kind: 'drawCardOnTrashOncePerTurn', level: 2 },
    ],
  },
  {
    // Fan card (printed code CH-008). B4M Chris Redfield. Gates 2 / 7.
    id: 'b4m-ch-008',
    name: 'Chris Redfield',
    type: 'character',
    set: 'custom',
    text: 'Level 1: If an Infected dealt Damage this round, Chris does +10 Damage this turn. If a Character is face down, Chris does +20 Damage instead.\nLevel 2: Once per round, when an Infected is not Defeated, you can put it on top of the Mansion (even if it\'s the BOSS).',
    copies: 1,
    maxHp: 90,
    level1At: 2,
    level2At: 7,
    levels: [
      { level: 1, text: 'If an Infected dealt Damage this round, Chris does +10 Damage this turn. If a Character is face down, Chris does +20 Damage instead.' },
      { level: 2, text: 'Once per round, when an Infected is not Defeated, you can put it on top of the Mansion (even if it\'s the BOSS).' },
    ],
    abilities: [
      { kind: 'turnDamageIfInfectedDealtDamageThisRound', amount: 10, downedAmount: 20, level: 1 },
      { kind: 'notDefeatedInfectedToMansionTopOncePerRound', level: 2 },
    ],
  },
  {
    // Fan card (printed code CH-009). B4M Chris Redfield. Single level, gate 3.
    id: 'b4m-ch-009',
    name: 'Chris Redfield',
    type: 'character',
    set: 'custom',
    text: 'At the start of your turn, you can get +1 Explore and Chris does +10 Damage this turn. In that case, you must Explore at least twice this turn.',
    copies: 1,
    maxHp: 90,
    level1At: 3,
    levels: [
      { level: 1, text: 'At the start of your turn, you can get +1 Explore and Chris does +10 Damage this turn. In that case, you must Explore at least twice this turn.' },
    ],
    abilities: [
      { kind: 'turnStartPlusExploreRequiresTwoExploresAndDamage', amount: 10, level: 1 },
    ],
  },
  {
    // Fan card (printed code CH-003, IP 2025 "not for sale"). Jake Muller.
    // The printed code collides with Premier Claire (ch-003), so this print
    // uses the B4M-CH prefix. Single level, gate 3: during your turn, Gain a
    // "Knife" Weapon from a market pile top; in that case your Weapons get
    // +5 Damage this turn.
    id: 'b4m-ch-003',
    name: 'Jake Muller',
    type: 'character',
    set: 'custom',
    text: 'During your turn, you can Gain a "Knife" Weapon. In that case, your Weapons get +5 Damage this turn.',
    copies: 1,
    maxHp: 80,
    level1At: 3,
    levels: [
      { level: 1, text: 'During your turn, you can Gain a "Knife" Weapon. In that case, your Weapons get +5 Damage this turn.' },
    ],
    abilities: [
      { kind: 'gainMarketWeaponWithTagDuringTurn', tag: 'knife', damageBonus: 5, level: 1 },
    ],
  },

  {
    // Official card (printed code CH-005). Jill Valentine (Pirate, Revelations
    // alternate costume). Gates 4 / 7. The code is ALSO taken by the PREMIER
    // ch-005 (Barry Burton) and by the B4M fan print b4m-ch-005 (Sherry
    // Birkin), so this official custom print gets ch-005p (ch-000 Rachael is
    // the other custom official character).
    id: 'ch-005p',
    name: 'Jill Valentine',
    type: 'character',
    set: 'custom',
    text: 'Level 1: All your "Pistol" and "Machine Gun" Weapons get +10 Damage.\nLevel 2: When Jill would take any Damage, you can Trash 1 card to negate the Damage.',
    copies: 1,
    maxHp: 70,
    level1At: 4,
    level2At: 7,
    levels: [
      { level: 1, text: 'All your "Pistol" and "Machine Gun" Weapons get +10 Damage.' },
      { level: 2, text: 'When Jill would take any Damage, you can Trash 1 card to negate the Damage.' },
    ],
    abilities: [
      { kind: 'plusDamageForWeaponTags', tags: ['pistol', 'machineGun'], amount: 10, level: 1 },
      { kind: 'trashCardToNegateDamage', level: 2 },
    ],
  },

  {
    // Official card (printed code CH-005 variant). Jill Valentine (tactical
    // costume). Gates 5 / 9. The third custom print to carry the CH-005 code
    // (premier Barry ch-005, B4M Sherry b4m-ch-005, pirate Jill ch-005p) —
    // this one is ch-005q. L1: +5 Damage per Action card SHE discards this
    // turn (played Action cards don't count — they sit in the play area and
    // the discard-diff hook only sees the pile). L2: end of turn keep up to 3
    // cards, draw back to 5.
    id: 'ch-005q',
    name: 'Jill Valentine',
    type: 'character',
    set: 'custom',
    text: 'Level 1: Jill deals an additional +5 Damage for every Action Card she discards this turn. (Action Cards played do not count)\nLevel 2: At the end of a turn, Jill can choose up to 3 cards to keep and draws till she has 5.',
    copies: 1,
    maxHp: 80,
    level1At: 5,
    level2At: 9,
    levels: [
      { level: 1, text: 'Jill deals an additional +5 Damage for every Action Card she discards this turn. (Action Cards played do not count)' },
      { level: 2, text: 'At the end of a turn, Jill can choose up to 3 cards to keep and draws till she has 5.' },
    ],
    abilities: [
      { kind: 'plusDamagePerActionDiscardedThisTurn', amount: 5, level: 1 },
      { kind: 'endOfTurnKeepUpToAndDrawTo', keep: 3, handSize: 5, level: 2 },
    ],
  },

  // ── Custom characters read from Manny's scans (2026-11-16): fr-001 Francis +
  // lo-001 Louis. Printed codes were NOT legible in the scans, so the ids are
  // provisional two-letter prefixes (same scheme as aw-001 / cu-001); rename
  // once the user supplies the printed codes. Both: 70 HP, gates 3 / 8.
  {
    // FRANCIS — L1: if the hand is empty one weapon he uses gets +10 (flat
    // bonus). L2: turn start, may draw 2 and discard 2 (RULING: the scan's
    // draw count read as both '2' and '3' — majority read 2; one-number fix
    // if the card says 3).
    id: 'fr-001',
    name: 'Francis',
    type: 'character',
    set: 'custom',
    text: 'Level 1: If you have no cards in your hand, one weapon Francis uses gets an additional +10 damage.\nLevel 2: At the beginning of your turn, you can draw 2 cards and discard 2 cards.',
    copies: 1,
    maxHp: 70,
    level1At: 3,
    level2At: 8,
    levels: [
      { level: 1, text: 'If you have no cards in your hand, one weapon Francis uses gets an additional +10 damage.' },
      { level: 2, text: 'At the beginning of your turn, you can draw 2 cards and discard 2 cards.' },
    ],
    abilities: [
      { kind: 'plusDamageIfEmptyHand', amount: 10, level: 1 },
      { kind: 'turnStartDrawThenDiscardCard', draw: 2, discard: 2, level: 2 },
    ],
  },
  {
    // LOUIS — L1: when exploring, may move the Mansion's bottom card to the
    // top (manual once-per-turn button). L2: Rifle + Machine Gun weapons get
    // +10 (reuses plusDamageForWeaponTags).
    id: 'lo-001',
    name: 'Louis',
    type: 'character',
    set: 'custom',
    text: 'Level 1: When Louis explores you can move the bottom card of the mansion to the top.\nLevel 2: All of your Rifle and machine gun weapons get an additional +10 damage.',
    copies: 1,
    maxHp: 70,
    level1At: 3,
    level2At: 8,
    levels: [
      { level: 1, text: 'When Louis explores you can move the bottom card of the mansion to the top.' },
      { level: 2, text: 'All of your Rifle and machine gun weapons get an additional +10 damage.' },
    ],
    abilities: [
      { kind: 'moveMansionBottomToTop', level: 1 },
      { kind: 'plusDamageForWeaponTags', tags: ['rifle', 'machineGun'], amount: 10, level: 2 },
    ],
  },

  // ── Custom characters from Manny's scans (2026-11-16, batch 2): zo-001 Zoey
  // + bo-001 Bill Overbeck. Printed codes NOT legible -> provisional two-letter
  // ids (rename when the codes are known). Both 70 HP.
  // RULING (verify on the physical cards): gates were read from the scans'
  // level-box emblems — zo-001 L1=0 / L2=7 (two vision models agreed).
  // bo-001 L1=0 / L2=5 (Manny's correction 2026-11-19, confirmed by an 8x crop
  // of JUST the shields: the earlier 10/25 read was the level digit OUTSIDE the
  // shield merged with the gate digit inside it — "1"+"0" and "2"+"5").
  {
    id: 'zo-001',
    name: 'Zoey',
    type: 'character',
    set: 'custom',
    text: 'Level 1: Zoey can\'t use shotguns.\nLevel 2: All pistol and rifle weapons Zoey is using require -10 ammo and do +10 damage.',
    copies: 1,
    maxHp: 70,
    level1At: 0,
    level2At: 7,
    levels: [
      { level: 1, text: 'Zoey can\'t use shotguns.' },
      { level: 2, text: 'All pistol and rifle weapons Zoey is using require -10 ammo and do +10 damage.' },
    ],
    abilities: [
      { kind: 'cannotUseWeaponTag', tag: 'shotgun', level: 1 },
      { kind: 'ammoReqReduction', tag: 'pistol', amount: 10, level: 2 },
      { kind: 'ammoReqReduction', tag: 'rifle', amount: 10, level: 2 },
      { kind: 'plusDamageForWeaponTags', tags: ['pistol', 'rifle'], amount: 10, level: 2 },
    ],
  },
  {
    id: 'bo-001',
    name: 'Bill Overbeck',
    type: 'character',
    set: 'custom',
    text: 'Level 1: Infected deal an additional 10 damage to Bill when he does not defeat them.\nLevel 2: Bill gets an additional 10 damage during your turn for every unused action you have available to you.',
    copies: 1,
    maxHp: 70,
    level1At: 0,
    level2At: 5,
    levels: [
      { level: 1, text: 'Infected deal an additional 10 damage to Bill when he does not defeat them.' },
      { level: 2, text: 'Bill gets an additional 10 damage during your turn for every unused action you have available to you.' },
    ],
    abilities: [
      { kind: 'extraDamageTakenWhenNotDefeated', amount: 10, level: 1 },
      { kind: 'plusDamagePerUnusedAction', amount: 10, level: 2 },
    ],
  },

  // --- Unofficial Expansion 1 (EX-001..EX-009) ---
  // Manny's rulings (2026-11-09):
  // - [STORAGE] and [BOX] cards are MANSION TOKENS (like ma-012/ma-013).
  // - EX-002: "when gained attach it to your character. the next time an
  //   infected with 80 or more health is revealed while exploring, defeat it
  //   immediately and remove this card from the game" (the printed text was
  //   wrong; the 80 threshold is the INFECTED's Health, not the Character's).
  // - EX-005 grants +50 Ammo AND +50 Gold (two bonus icons).
  // - EX-007 returns to its OWN market pile and can be bought again.
  // - EX-009 is a new 'counter' type kept in a shared board supply; it returns
  //   there when the attached Character dies.
  {
    id: 'ex-001',
    name: 'Special Rocket Launcher Case',
    type: 'token',
    set: 'custom',
    text: 'Gain 1 "Special Rocket Launcher." Remove this card from the game afterward.',
    copies: 1,
    // The Case is the Launcher's only source: selecting EX-001 pulls EX-002's
    // card def into the game automatically (and pilesForScenario then keeps
    // EX-002 OUT of the Resource Area). Tick EX-002 alone for the buyable pile.
    dependencies: ['ex-002'],
    tokenEffects: [{ kind: 'gainCardAndRemoveToken', cardId: 'ex-002' }],
  },
  {
    id: 'ex-002',
    name: 'Special Rocket Launcher',
    type: 'weapon',
    set: 'custom',
    text: 'When gained, attach this weapon to your Character. The next time an Infected with 80 or more Health is Revealed while Exploring, defeat it immediately and remove this card from the game.',
    copies: 1,
    cost: 130,
    ammoReq: 0,
    damage: 0,
    weaponTags: ['explosive'],
    weaponEffects: [{ kind: 'attachOnGainDefeatInfectedAtOrAboveHp', hp: 80 }],
  },
  {
    id: 'ex-003',
    name: 'Weapon Case',
    type: 'token',
    set: 'custom',
    text: 'Gain any weapon from the "Resource Area". Remove this card from the game afterward.',
    copies: 1,
    tokenEffects: [{ kind: 'gainAnyWeaponAndRemoveToken' }],
  },
  {
    id: 'ex-004',
    name: 'Ammunition Box',
    type: 'token',
    set: 'custom',
    text: 'Gain 1 "Ammo x50" card. Remove this card from the game afterward.',
    copies: 1,
    // The Box grants the Ammo x50: selecting it pulls EX-005's card def in
    // automatically (the same dependency rule as EX-001 -> EX-002). EX-005
    // remains a normal buyable market card when ticked on its own.
    dependencies: ['ex-005'],
    tokenEffects: [{ kind: 'gainCardAndRemoveToken', cardId: 'ex-005' }],
  },
  {
    id: 'ex-005',
    name: 'Ammo x50',
    type: 'ammunition',
    set: 'custom',
    text: '+50 Ammo. +50 Gold.',
    copies: 1,
    cost: 90,
    bonuses: { ammo: 50, gold: 50 },
  },
  {
    id: 'ex-006',
    name: 'Web Spinner',
    type: 'infected',
    set: 'custom',
    text: 'If this "Infected" is not defeated, attach a "Poison" counter to the Character who initiated the Exploration.',
    copies: 2,
    hp: 35,
    attack: 10,
    decorations: 3,
    infectedEffects: [{ kind: 'onNotDefeatedAttachCounter', counterCardId: 'ex-009' }],
  },
  {
    id: 'ex-007',
    name: 'Blue Herb',
    type: 'item',
    set: 'custom',
    text: 'Return this Blue Herb to the "Resource Area" and remove all Poison counters from all your Characters.',
    // The Poison bundle stacks FIVE Blue Herbs in the Resource Area (Manny's
    // ruling): the counter is meant to be a recurring cure, not a one-shot.
    copies: 5,
    cost: 20,
    itemEffects: [{ kind: 'returnToMarketAndRemoveCounters' }],
  },
  {
    // Fan card (Bandai print, code IT-000). A MANSION item: two copies are
    // shuffled into the Mansion deck (the `mansion` flag routes it there in
    // setup instead of a Resource Area pile). Trashing it — playing it from
    // hand — gains one weapon from the Resource Area costing no more than the
    // coin's own cost.
    id: 'it-000',
    name: 'Antique Coin',
    type: 'item',
    set: 'custom',
    text: 'You can Trash this Item to Gain one Weapon from the Resource Area with cost equal to, or less than, Antique Coin\'s cost.',
    copies: 2,
    cost: 60,
    mansion: true,
    itemEffects: [{ kind: 'gainWeaponFromMarket', costLimit: 60 }],
  },
  {
    id: 'ex-008',
    name: 'Yawn',
    type: 'infected',
    set: 'custom',
    text: 'If this "Infected" is not defeated, attach a "Poison" counter to the Character who initiated the Exploration.',
    copies: 2,
    hp: 50,
    attack: 20,
    decorations: 5,
    infectedEffects: [{ kind: 'onNotDefeatedAttachCounter', counterCardId: 'ex-009' }],
  },
  {
    id: 'ex-009',
    name: 'Poison',
    type: 'counter',
    set: 'custom',
    text: 'A maximum of one "Poison" counter may be attached to a Character.\nWhile this card is attached to a Character, that Character takes 5 damage at the beginning of each turn.\nIf the Character dies, return this card to the "Resource Area".',
    // Five copies (Manny's ruling, 2026-11-12): the bundle ships 2x Web
    // Spinner + 2x Yawn that attach a counter, so a single physical card
    // left every other not-defeated Infected with nothing to attach. Five
    // lets each Infected poison a different Character; the printed "max
    // one per Character" rule stays enforced in counters.ts.
    copies: 5,
    cost: 0,
    counterEffects: [{ kind: 'damageAtTurnStart', amount: 5 }],
  },
  // ── Fan ammunition cards (from trading-card prints) ────────────────
  {
    id: 'ca-001',
    name: 'Ammo x40',
    type: 'ammunition',
    set: 'custom',
    text: 'Grants +40 Ammo and +40 Gold for the turn.',
    copies: 15,
    cost: 90,
    bonuses: { ammo: 40, gold: 40 },
  },
  {
    id: 'ca-002',
    name: 'Ammunition Box',
    type: 'ammunition',
    set: 'custom',
    text: 'Grants +40 Ammo for the turn.',
    copies: 15,
    cost: 40,
    bonuses: { ammo: 40 },
  },
  // ── Mansion attachment event cards ────────────────────────────────
  {
    id: 'ce-003',
    name: 'Rampage',
    type: 'event',
    set: 'custom',
    text: 'At the end of a player\'s turn, trash the top card in their inventory. When 6 cards have been trashed by this effect, remove this card.',
    copies: 1,
    attachmentMode: 1,
    attachmentEffects: [{ kind: 'trashTopInventoryAtTurnEnd', count: 1, removeAfter: 6 }],
  },
  {
    id: 'ce-006',
    name: 'Close Combat',
    type: 'event',
    set: 'custom',
    text: '"Knife" Weapons get +10 Damage and "Melee" Weapons get +5 Damage. Players must Explore if able.',
    copies: 1,
    attachmentMode: 1,
    attachmentEffects: [
      { kind: 'plusDamageForWeaponTag', tag: 'knife', amount: 10 },
      { kind: 'plusDamageForWeaponTag', tag: 'melee', amount: 5 },
      { kind: 'mustExploreIfAble' },
    ],
  },
  {
    id: 'ce-007',
    name: 'Save Room',
    type: 'event',
    set: 'custom',
    text: 'At the beginning of the player\'s turn, heal their character by 10 health and gain +10 ammo this turn.',
    copies: 1,
    attachmentMode: 1,
    attachmentEffects: [{ kind: 'healAndAmmoAtTurnStart', heal: 10, ammo: 10 }],
  },
  {
    id: 'ce-008',
    name: 'Low on Ammo',
    type: 'event',
    set: 'custom',
    text: 'Players may use "Pistol" Weapons without paying their ammo cost if they do Trash them at the end of the turn. Ammunition cards grant 10 less Ammo.',
    copies: 1,
    attachmentMode: 1,
    attachmentEffects: [
      { kind: 'freePistolTrashAtEnd' },
      { kind: 'reduceAmmoBonus', amount: 10 },
    ],
  },
  {
    id: 'ce-009',
    name: 'Ecliptic Express',
    type: 'event',
    set: 'custom',
    text: 'When a player defeats an infected, they can trash a card in their discard pile.',
    copies: 1,
    attachmentMode: 1,
    attachmentEffects: [{ kind: 'trashDiscardOnInfectedDefeat' }],
  },
  {
    id: 'ce-010',
    name: 'Infected Horde',
    type: 'event',
    set: 'custom',
    text: 'All players get +1 explore and must explore at least once on their turn or take 20 damage instead.',
    copies: 1,
    attachmentMode: 1,
    attachmentEffects: [{ kind: 'plusExploreAndMustExploreOrDamage', explores: 1, damage: 20 }],
  },
  {
    id: 'ce-011',
    name: 'Final Action',
    type: 'event',
    set: 'custom',
    text: 'All players can only use 1 action on their turn. When a character loses all their health, remove this card from the game.',
    copies: 1,
    attachmentMode: 1,
    attachmentEffects: [{ kind: 'actionsCapAndRemoveOnDowned', actions: 1 }],
  },
  {
    id: 'ce-002',
    name: 'Virus Mutates',
    type: 'event',
    set: 'custom',
    text: 'All Infected with 40 or less Health have +10 additional Health. Players gain one extra XP for Exploring.',
    copies: 1,
    attachmentMode: 1,
    attachmentEffects: [
      { kind: 'plusHpForLowHpInfected', hpThreshold: 40, bonus: 10 },
      { kind: 'bonusXpPerExplore', amount: 1 },
    ],
  },
  {
    id: 'ce-001',
    name: 'The Maze',
    type: 'event',
    set: 'custom',
    text: '"Shotgun" Weapons can be used twice in a turn. If a player has more than one Action card in their play area all their Weapons get -10 Damage.',
    copies: 1,
    attachmentMode: 1,
    attachmentEffects: [
      { kind: 'shotgunTwicePerTurn' },
      { kind: 'damagePenaltyForMultipleActions', actions: 1, penalty: 10 },
    ],
  },
  {
    id: 'ce-004',
    name: 'Survival Horror',
    type: 'event',
    set: 'custom',
    text: 'Before exploring, roll a six sided die and apply the result. 1: Weapons deal -5 damage this turn. 2: Take 10 damage. 3: Trash the top card of your inventory. 4: +2 cards. 5: Heal +10 health. 6: Weapons deal +5 damage this turn.',
    copies: 1,
    attachmentMode: 1,
    attachmentEffects: [{ kind: 'survivalHorrorDieRoll' }],
  },
  {
    id: 'ce-005',
    name: 'Short Supplys',
    type: 'event',
    set: 'custom',
    text: 'Prevent half the Damage Characters are Healed for rounded down, Then they deal additional Damage that turn equal to the amount Healed.',
    copies: 1,
    attachmentMode: 1,
    attachmentEffects: [{ kind: 'shortSupplysHealPrevention' }],
  },
  {
    id: 'ce-012',
    name: 'Disappearance',
    type: 'event',
    set: 'custom',
    text: 'When this Event is Revealed, if a Player has 10+ Decorations. Then the Player with the most Decorations swaps their Main Character for another at random they gain full hp and keep their deck. Otherwise shuffle this card into the Mansion.',
    copies: 1,
  },
  // ── Custom weapon cards ─────────────────────────────────────────
  {
    id: 'cw-005',
    name: 'Combat Knife',
    type: 'weapon',
    set: 'custom',
    text: 'Whenever an Infected with 40 or more Health is Revealed, this Weapon Gets +5 Damage.',
    copies: 1,
    cost: 40,
    ammoReq: 0,
    damage: 10,
    weaponTags: ['melee', 'knife'],
    weaponEffects: [{ kind: 'plusDamageIfRevealedInfectedHpAtLeast', threshold: 40, amount: 5 }],
  },
  {
    id: 'cw-013',
    name: 'Pump-Action Shotgun',
    type: 'weapon',
    set: 'custom',
    text: '+1 Explore, When you Reveal an Infected you can take 20 Damage if you do this Weapon gains the type "Melee" and +10 Damage.',
    copies: 1,
    cost: 40,
    ammoReq: 40,
    damage: 25,
    weaponTags: ['gun', 'shotgun'],
    weaponEffects: [
      { kind: 'grantExplores', amount: 1 },
      { kind: 'optionalSelfDamageForDamageAndType', damage: 20, amount: 10, type: 'melee' },
    ],
  },
  {
    id: 'cw-020',
    name: 'Riot Shotgun',
    type: 'weapon',
    set: 'custom',
    text: '+1 Explore, This Weapon gets +5 Damage for each Action in your Play Area.',
    copies: 1,
    cost: 70,
    ammoReq: 60,
    damage: 45,
    weaponTags: ['gun', 'shotgun'],
    weaponEffects: [
      { kind: 'grantExplores', amount: 1 },
      { kind: 'plusDamagePerActionPlayedThisTurn', amount: 5 },
    ],
  },
  {
    id: 'cw-006',
    name: 'Kukri',
    type: 'weapon',
    set: 'custom',
    text: 'When you Explore you may play this Weapon from your Discard Pile.',
    copies: 1,
    cost: 70,
    ammoReq: 0,
    damage: 15,
    weaponTags: ['melee', 'knife'],
    weaponEffects: [{ kind: 'playFromDiscardOnExplore' }],
  },
  {
    // Fan card. Thanatos-R boss from RE: Outbreak File #2.
    // "If this infected was not defeated, the exploring character gains 3 'Ammo x10'"
    // maps to the existing onNotDefeatedExploringPlayerGainsAmmoX10 effect.
    id: 'tr-001',
    name: 'Thanatos-R',
    type: 'infected',
    set: 'custom',
    text: 'If this infected was not defeated, the exploring character gains 3 "Ammo x10".',
    copies: 1,
    hp: 90,
    attack: 70,
    decorations: 9,
    infectedEffects: [{ kind: 'onNotDefeatedExploringPlayerGainsAmmoX10', count: 3 }],
  },
  {
    // Fan card. Tyrant Ultimate Abyss — roll d6 on reveal for random effect.
    // 1: +20 Health, 2-4: disable weapon type, 5: no effect, 6: -20 Health.
    id: 'tua-001',
    name: 'Tyrant Ultimate Abyss',
    type: 'infected',
    set: 'custom',
    text: 'When this Infected is Revealed, Roll a Six-Sided Die to get the following effect.\n1- This Infected gets +20 Health.\n2- "Pistol" Weapons Deal 0 Damage this turn.\n3- "Shotgun" Weapons Deal 0 Damage this turn.\n4- "Machine Gun" Weapons Deal 0 Damage this turn.\n5- No Effect\n6- This Infected gets -20 Health.',
    copies: 1,
    hp: 90,
    attack: 80,
    decorations: 9,
    infectedEffects: [{ kind: 'onRevealRollD6ForEffect' }],
  },
  {
    // Fan card. Manny's ruling: "when selected add a resource pile of 5 of
    // them to the game" — copies: 5 creates the supply pile. "Trash once used"
    // maps to the existing trashAfterUse weapon effect.
    id: 'cw-021',
    name: 'Self Defense Gun',
    type: 'weapon',
    set: 'custom',
    text: '(Trash once used).',
    copies: 5,
    cost: 60,
    ammoReq: 0,
    damage: 40,
    weaponTags: ['magnum'],
    weaponEffects: [{ kind: 'trashAfterUse' }],
  },
  {
    // Fan card. "Abandon All Hope..." — Story Mode action.
    // During this turn, if the Boss (endInfectedCardId) is revealed while
    // Exploring and not Defeated, player can shuffle it into top 10 of Mansion.
    id: 'ah-001',
    name: 'Abandon All Hope...',
    type: 'action',
    set: 'custom',
    text: 'STORY MODE: During this turn, if the Boss is revealed while Exploring and it is not Defeated, you can shuffle it into the top 10 cards of the Mansion instead.',
    copies: 1,
    cost: 100,
    bonuses: { ammo: 20, cards: 2, actions: 2 },
    actionEffects: [{ kind: 'storyModeBossShuffleToTop10' }],
  },
  // ── Close Quarters Combat set (CQ-001, CW-022..CW-024) ────────────
  {
    // Fan action card. Attach to character, restrict non-Melee/Knife weapons
    // to 1, +1 card when playing Melee/Knife, discard at turn start.
    id: 'cq-001',
    name: 'Close Quarters Combat',
    type: 'action',
    set: 'custom',
    text: 'Attach this card to your Character. While this card is attached you cannot use more than 1 "non-Melee" or "non-Knife" Weapon. You get +1 card when you play a "Melee" or "Knife" Weapon. At the beginning of your turn, if this card is attached to your Character, Discard this card.',
    copies: 1,
    cost: 80,
    actionEffects: [{ kind: 'attachAndRestrictWeapons', maxNonMelee: 1 }],
  },
  {
    // Fan melee weapon. +1 card this turn when used.
    id: 'cw-022',
    name: 'High Kick',
    type: 'weapon',
    set: 'custom',
    text: 'You get +1 card during this turn.',
    copies: 1,
    cost: 30,
    ammoReq: 0,
    damage: 10,
    weaponTags: ['melee'],
    weaponEffects: [{ kind: 'gainCardsThisTurn', amount: 1 }],
  },
  {
    // Fan melee weapon. Discard from inventory top until a Melee weapon is
    // discarded, then move that weapon to hand.
    id: 'cw-023',
    name: 'Combo Punch',
    type: 'weapon',
    set: 'custom',
    text: 'Discard cards from the top of your Inventory until you Discard a "Melee" Weapon. Move that Weapon to your Hand.',
    copies: 1,
    cost: 30,
    ammoReq: 0,
    damage: 5,
    weaponTags: ['melee'],
    weaponEffects: [{ kind: 'discardInventoryUntilMeleeWeapon' }],
  },
  {
    // Fan melee weapon. +5 damage per other Melee weapon used this turn.
    id: 'cw-024',
    name: 'Haymaker',
    type: 'weapon',
    set: 'custom',
    text: 'This Weapon gets +5 Damage for every other "Melee" Weapon used this turn.',
    copies: 1,
    cost: 50,
    ammoReq: 0,
    damage: 10,
    weaponTags: ['melee'],
    weaponEffects: [{ kind: 'plusDamagePerOtherMeleeUsedThisTurn', amount: 5 }],
  },
  // ── Zombicide-style fan weapon set (CW-025..CW-033) ────────────────
  // Two titles repeat on the printed sheet (Machine Gun w/ Launcher, Akimbo
  // Flintlock Pistols) — they are different weapons with different rules, so
  // they get sequential ids and keep the printed name verbatim.
  {
    id: 'cw-025',
    name: 'Elephant Killer',
    type: 'weapon',
    set: 'custom',
    text: 'At the end of your turn, if this card is in your Play Area and was not used while Exploring during this turn, you can move this Weapon to the top of your Inventory.',
    copies: 1,
    cost: 130,
    ammoReq: 50,
    damage: 50,
    weaponTags: ['gun', 'magnum'],
    weaponEffects: [{ kind: 'recallToInventoryTopAtTurnEnd' }],
  },
  {
    id: 'cw-026',
    name: 'Low Recoil Revolver',
    type: 'weapon',
    set: 'custom',
    text: 'You get +1 Explore this turn. This Weapon can be used twice.',
    copies: 1,
    cost: 80,
    ammoReq: 25,
    damage: 25,
    weaponTags: ['gun', 'magnum'],
    weaponEffects: [
      { kind: 'grantExplores', amount: 1 },
      { kind: 'usableTwicePerTurn' },
    ],
  },
  {
    id: 'cw-027',
    name: 'Machine Gun w/ Launcher',
    type: 'weapon',
    set: 'custom',
    text: 'This weapon gets +5 Damage during this turn for each additional Infected your Character is Battling against.',
    copies: 1,
    cost: 80,
    ammoReq: 40,
    damage: 40,
    weaponTags: ['gun', 'machineGun'],
    weaponEffects: [{ kind: 'plusDamagePerAdditionalInfectedBattled', amount: 5 }],
  },
  {
    id: 'cw-028',
    name: 'Machine Gun w/ Launcher',
    type: 'weapon',
    set: 'custom',
    text: 'This weapon can deal 15 Damage to all Revealed Infected, If so it deals no weapon Damage this turn.',
    copies: 1,
    cost: 80,
    ammoReq: 40,
    damage: 40,
    weaponTags: ['gun', 'machineGun'],
    weaponEffects: [{ kind: 'armLauncherForAllRevealed', amount: 15 }],
  },
  {
    id: 'cw-029',
    name: 'Sawed-Off Double Barrel',
    type: 'weapon',
    set: 'custom',
    text: 'You get +1 card this turn. Once per turn you may Trash 1 Ammunition Card from play, if so this weapon gets +X Damage this turn equal to the Ammo Trashed.',
    copies: 1,
    cost: 50,
    ammoReq: 30,
    damage: 20,
    weaponTags: ['gun', 'shotgun'],
    weaponEffects: [
      { kind: 'gainCardsThisTurn', amount: 1 },
      { kind: 'trashAmmoFromPlayForDamage' },
    ],
  },
  {
    id: 'cw-030',
    name: 'Akimbo Flintlock Pistols',
    type: 'weapon',
    set: 'custom',
    text: 'This weapon deals its Damage to two different Infected your Character is Battling against.',
    copies: 1,
    cost: 50,
    ammoReq: 30,
    damage: 20,
    weaponTags: ['gun', 'pistol'],
    weaponEffects: [{ kind: 'dealDamageToTwoInfected' }],
  },
  {
    id: 'cw-031',
    name: 'Akimbo Flintlock Pistols',
    type: 'weapon',
    set: 'custom',
    text: 'This weapon gets +20 Damage during this turn when your Character is Battling against more than one Infected.',
    copies: 1,
    cost: 50,
    ammoReq: 30,
    damage: 20,
    weaponTags: ['gun', 'pistol'],
    weaponEffects: [{ kind: 'plusDamageIfInfectedBattledAtLeast', threshold: 2, amount: 20 }],
  },
  {
    // Fan weapon (CWE-001). The printed code WE-011 is already the official
    // Assault Machine Gun, so the CWE prefix distinguishes this card. When
    // selected in the room's Custom Cards menu, its single copy shuffles
    // into the basic Handgun pile (the CW pile merge in pilesForScenario
    // matches on the primary 'gun' tag, which is the `hg` pile).
    id: 'cwe-001',
    name: 'Punisher',
    type: 'weapon',
    set: 'custom',
    printedCode: 'WE-011',
    text: '+10 Damage for every Infected revealed.',
    copies: 1,
    cost: 60,
    ammoReq: 30,
    damage: 10,
    weaponTags: ['gun', 'pistol'],
    weaponEffects: [{ kind: 'plusDamagePerInfectedBattled', amount: 10 }],
  },
  {
    id: 'cw-032',
    name: 'Combat Knife w/ Chain',
    type: 'weapon',
    set: 'custom',
    text: 'If this weapon is in your Discard Pile at the beginning of your turn, move it to your Hand.',
    copies: 1,
    cost: 30,
    ammoReq: 0,
    damage: 5,
    weaponTags: ['melee', 'knife'],
    weaponEffects: [{ kind: 'moveFromDiscardToHandAtTurnStart' }],
  },
  {
    id: 'cw-033',
    name: 'Semi-Auto Sniper Rifle',
    type: 'weapon',
    set: 'custom',
    text: 'This weapon cannot be used with other "non-Explosive" weapons while Exploring.',
    copies: 1,
    cost: 50,
    ammoReq: 40,
    damage: 60,
    weaponTags: ['gun', 'rifle'],
    weaponEffects: [{ kind: 'cannotUseWithNonExplosiveWeapons' }],
  },
  // ── AC-003 custom action cards ──────────────────────────────────
  {
    id: 'ee-001',
    name: 'The Ecliptic Express',
    type: 'action',
    set: 'custom',
    text: 'Look at the top 3 cards of the mansion. Then put them back in any order. You must explore this turn if able.',
    copies: 1,
    cost: 70,
    bonuses: { ammo: 20 },
    actionEffects: [{ kind: 'lookAtMansionTop3AndReorder' }],
  },
  {
    id: 'uo-001',
    name: 'Unknown Odds',
    type: 'action',
    set: 'custom',
    text: 'Roll a six sided die and apply the result.\n1-2: take 20 damage.\n3-4: +20 damage this turn.\n5-6: +10 damage this turn and take 10 damage.',
    copies: 1,
    cost: 40,
    bonuses: { ammo: 10 },
    actionEffects: [{ kind: 'rollD6ForDamageEffect' }],
  },
  {
    id: 'ms-001',
    name: 'Member of S.T.A.R.S',
    type: 'action',
    set: 'custom',
    text: 'Every Other player draws +1 card.',
    copies: 1,
    cost: 90,
    bonuses: { cards: 4, ammo: 10, gold: 10, explores: 1 },
    actionEffects: [{ kind: 'otherPlayersDrawCard' }],
  },
  {
    // AC-000 Martial Arts. NOT `ma-000` — that is the printed code of the
    // Rachael Foley ooze (see CARD-ART/MA-000.webp) and CI-009 shuffles it in by
    // that id. Sharing the id made `cardDefs['ma-000']` resolve to this action
    // card, so the ooze was revealed as a non-Infected and never defeated.
    id: 'ac-000',
    name: 'Martial Arts',
    type: 'action',
    set: 'custom',
    text: 'Choose one: Your Knife and Melee Weapons get +10 Damage this turn. Or, attach this card to your Character. At the beginning of your turn, if this card is attached to your Character, your Knife and Melee Weapons deal double Damage this turn, then Discard this card.',
    copies: 1,
    cost: 40,
    bonuses: { actions: 1 },
    actionEffects: [{ kind: 'martialArtsChoice' }],
  },
  // ── Custom character: Albert Wesker (AW-001) ────────────────────
  {
    id: 'aw-001',
    name: 'Albert Wesker',
    type: 'character',
    set: 'custom',
    text: 'Level 0: Once during your turn, if Albert\'s Health is less than his Maximum Health, you get +1 card.\nLevel 1: All Damage Albert receives is reduced by 10.\nLevel 2: When Exploring, if Albert\'s Health is 50 or less, Albert gets +20 Damage this turn.',
    copies: 1,
    maxHp: 100,
    level1At: 2,
    level2At: 7,
    levels: [
      { level: 0, text: 'Once during your turn, if Albert\'s Health is less than his Maximum Health, you get +1 card.' },
      { level: 1, text: 'All Damage Albert receives is reduced by 10.' },
      { level: 2, text: 'When Exploring, if Albert\'s Health is 50 or less, Albert gets +20 Damage this turn.' },
    ],
    abilities: [
      { kind: 'drawOncePerTurnIfDamaged', level: 0 },
      { kind: 'allDamageReduction', amount: 10, level: 1 },
      { kind: 'exploreDamageIfHpAtMost', amount: 20, hpThreshold: 50, level: 2 },
    ],
  },
  {
    id: 'ta-001',
    name: 'Tactical Advance',
    type: 'action',
    set: 'custom',
    text: 'Choose a weapon type; all of the weapons of the chosen type deal +5 damage this turn. "Melee" and "Knife" deal an additional +5 damage.',
    copies: 1,
    cost: 60,
    bonuses: { actions: 1, cards: 1 },
    actionEffects: [{ kind: 'tacticalAdvanceChooseType' }],
  },
  {
    id: 'mf-001',
    name: 'Mysterious Find',
    type: 'action',
    set: 'custom',
    text: 'Roll a six sided die and apply the result.\n1-2: +3 Cards.\n3-4: +30 Ammo.\n5-6: +30 Gold.',
    copies: 1,
    cost: 20,
    bonuses: { actions: 1, explores: 1 },
    actionEffects: [{ kind: 'mysteriousFindRoll' }],
  },

  // ── Fan characters (B4M-CH-004..006, Sherry Birkin) ─────────────────────
  // Three JP-2025 promo prints. The printed code collides with official
  // CH-004..CH-006, so the family prefix keeps them distinct.
  {
    id: 'b4m-ch-004',
    name: 'Sherry Birkin',
    type: 'character',
    set: 'custom',
    text: "Level 1: At the beginning of your turn, Heal Sherry's Health by 10.\nLevel 2: Sherry does +5 Damage for each Character that has been Healed this turn.",
    copies: 1,
    maxHp: 100,
    level1At: 2,
    level2At: 5,
    levels: [
      { level: 1, text: "At the beginning of your turn, Heal Sherry's Health by 10." },
      { level: 2, text: 'Sherry does +5 Damage for each Character that has been Healed this turn.' },
    ],
    abilities: [
      { kind: 'healAtTurnStart', amount: 10, level: 1 },
      { kind: 'damagePerCharacterHealedThisTurn', amount: 5, level: 2 },
    ],
  },
  // ── Fan characters: Helena Harper (JP 2025 prints, CH-016/017/018) ─────
  // The printed codes collide with official CH-016..018, hence the prefix.
  {
    id: 'b4m-ch-016',
    name: 'Helena Harper',
    type: 'character',
    set: 'custom',
    text: 'Level 1: During your turn, you can attach a card from your Hand to Helena, face down. In that case, if another card was already attached to Helena due to this effect, move that card to your Hand.\nLevel 2: When you Defeat an Infected, you can choose a Player. That Player gets +1 card.',
    copies: 1,
    maxHp: 80,
    level1At: 3,
    level2At: 5,
    levels: [
      { level: 1, text: 'During your turn, you can attach a card from your Hand to Helena, face down. In that case, if another card was already attached to Helena due to this effect, move that card to your Hand.' },
      { level: 2, text: 'When you Defeat an Infected, you can choose a Player. That Player gets +1 card.' },
    ],
    abilities: [
      { kind: 'attachCardFaceDownToCharacter', level: 1 },
      { kind: 'choosePlayerOnDefeatForCard', level: 2 },
    ],
  },
  {
    id: 'b4m-ch-017',
    name: 'Helena Harper',
    type: 'character',
    set: 'custom',
    text: 'Level 1: "Shotgun" Weapons cost you 10 less to Buy.\nLevel 2: Once per round, when an Infected with 50 or more Health is Revealed, you can Discard a card from your Hand. In that case, the Exploring Character does +10 Damage this turn.',
    copies: 1,
    maxHp: 80,
    level1At: 0,
    level2At: 5,
    levels: [
      { level: 1, text: '"Shotgun" Weapons cost you 10 less to Buy.' },
      { level: 2, text: 'Once per round, when an Infected with 50 or more Health is Revealed, you can Discard a card from your Hand. In that case, the Exploring Character does +10 Damage this turn.' },
    ],
    abilities: [
      { kind: 'weaponBuyCostReduction', tag: 'shotgun', amount: 10, level: 1 },
      { kind: 'revealHighHpDiscardForDamage', amount: 10, threshold: 50, level: 2 },
    ],
  },
  {
    id: 'b4m-ch-018',
    name: 'Helena Harper',
    type: 'character',
    set: 'custom',
    text: "During your turn, if Helena's Health is 40 or less, you can get +1 card.",
    copies: 1,
    maxHp: 80,
    level1At: 2,
    levels: [
      { level: 1, text: "During your turn, if Helena's Health is 40 or less, you can get +1 card." },
    ],
    abilities: [
      { kind: 'drawOncePerTurnIfHpAtMost', hpThreshold: 40, level: 1 },
    ],
  },
  // ── Fan character: Leon Kennedy (JP print, CH-015) ─────────────────────
  // The printed code collides with official CH-015, hence the family prefix.
  // SINGULAR ability (Manny, re-read from the scan): the card has one Level
  // box only — shield [1][5] = Level 1 at 5 Decorations. There is no Level 2.
  {
    id: 'b4m-ch-015',
    name: 'Leon Kennedy',
    type: 'character',
    set: 'custom',
    text: 'Once per round, when another Player Trashes a card, you can put that card into your Hand.',
    copies: 1,
    maxHp: 90,
    level1At: 5,
    levels: [
      { level: 1, text: 'Once per round, when another Player Trashes a card, you can put that card into your Hand.' },
    ],
    abilities: [
      { kind: 'takeTrashedCardFromOtherPlayerOncePerRound', level: 1 },
    ],
  },
  {
    id: 'b4m-ch-005',
    name: 'Sherry Birkin',
    type: 'character',
    set: 'custom',
    text: 'Level 1: At the start of the game, shuffle 1 "Stun Rod" into your Inventory. During your turn, you can get -1 Action. In that case, when Sherry Explores with a "Stun Rod", it does +10 Damage this turn.\nLevel 2: When you Explore, if Sherry is at full Health, Sherry does +10 Damage this turn.',
    copies: 1,
    maxHp: 100,
    level1At: 0,
    level2At: 7,
    levels: [
      { level: 1, text: 'At the start of the game, shuffle 1 "Stun Rod" into your Inventory. During your turn, you can get -1 Action. In that case, when Sherry Explores with a "Stun Rod", it does +10 Damage this turn.' },
      { level: 2, text: 'When you Explore, if Sherry is at full Health, Sherry does +10 Damage this turn.' },
    ],
    abilities: [
      { kind: 'stunRodCharge', amount: 10, level: 1 },
      { kind: 'exploreBonusIfFullHp', amount: 10, level: 2 },
    ],
    // The Stun Rod is the official Outbreak weapon, pulled into the def pool.
    dependencies: ['we-028'],
  },
  {
    id: 'b4m-ch-006',
    name: 'Sherry Birkin',
    type: 'character',
    set: 'custom',
    text: "Level 1: At the beginning of your turn, Heal Sherry's Health by 10. If Sherry's Health is full, she does +10 Damage this turn instead.",
    copies: 1,
    maxHp: 90,
    level1At: 4,
    levels: [
      { level: 1, text: "At the beginning of your turn, Heal Sherry's Health by 10. If Sherry's Health is full, she does +10 Damage this turn instead." },
    ],
    abilities: [
      { kind: 'healAtTurnStartOrElseDamageThisTurn', heal: 10, amount: 10, level: 1 },
    ],
  },
  {
    // Fan character (JP 2025 print, code CH-012). Printed CH-012 is the
    // official Alliance Josh Stone (`ch-012`), so this joins the `b4m-ch`
    // fan family at the next free id. The card prints only one level
    // (L1 at 3 Decorations).
    id: 'b4m-ch-012',
    name: 'Piers Nivans',
    type: 'character',
    set: 'custom',
    text: 'Level 1: Ammunition cards cost you 10 less to Buy. During your turn, when you Buy Ammunition, you can get +1 Buy this turn.',
    copies: 1,
    maxHp: 80,
    level1At: 3,
    levels: [
      { level: 1, text: 'Ammunition cards cost you 10 less to Buy. During your turn, when you Buy Ammunition, you can get +1 Buy this turn.' },
    ],
    abilities: [
      { kind: 'ammoBuyCostReduction', amount: 10, level: 1 },
      { kind: 'buyOnAmmoBuy', level: 1 },
    ],
  },
  {
    // Fan character (JP 2025 print, code CH-011). Piers Nivans at 70 Health,
    // gates 4 / 8. The printed code collides with official Carlos Oliveira
    // (`ch-011`), so this uses the `b4m-ch` fan prefix.
    id: 'b4m-ch-011',
    name: 'Piers Nivans',
    type: 'character',
    set: 'custom',
    text: 'Level 1: Once per round, when an Infected is Revealed, you can Discard a Weapon. In that case, the Exploring Character does +10 Damage this turn.\nLevel 2: During your turn, when you have 7 or more cards in your Inventory, you can get +1 card.',
    copies: 1,
    maxHp: 70,
    level1At: 4,
    level2At: 8,
    levels: [
      { level: 1, text: 'Once per round, when an Infected is Revealed, you can Discard a Weapon. In that case, the Exploring Character does +10 Damage this turn.' },
      { level: 2, text: 'During your turn, when you have 7 or more cards in your Inventory, you can get +1 card.' },
    ],
    abilities: [
      { kind: 'revealDiscardWeaponForDamage', amount: 10, level: 1 },
      { kind: 'drawOncePerTurnIfInventoryAtLeast', count: 7, level: 2 },
    ],
  },
  {
    // Fan character (JP 2025 print, code CH-010). Piers Nivans at 70 Health,
    // gates 1 / 7. The printed code collides with official Rebecca Chambers
    // (`ch-010`), so this uses the `b4m-ch` fan prefix.
    id: 'b4m-ch-010',
    name: 'Piers Nivans',
    type: 'character',
    set: 'custom',
    text: 'Level 1: At the end of your turn, look at the top 2 cards of the Mansion. If there are 3 or fewer Players, look at the top card instead.\nLevel 2: All your "Rifle" weapons get -10 Ammo Requirement and +10 Damage.',
    copies: 1,
    maxHp: 70,
    level1At: 1,
    level2At: 7,
    levels: [
      { level: 1, text: 'At the end of your turn, look at the top 2 cards of the Mansion. If there are 3 or fewer Players, look at the top card instead.' },
      { level: 2, text: 'All your "Rifle" weapons get -10 Ammo Requirement and +10 Damage.' },
    ],
    abilities: [
      { kind: 'endOfTurnLookAtMansionTop', count: 2, smallPlayerCount: 3, level: 1 },
      { kind: 'ammoReqReduction', tag: 'rifle', amount: 10, level: 2 },
      { kind: 'weaponTagPlusDamage', tag: 'rifle', amount: 10, level: 2 },
    ],
  },
  {
    // Fan character (JP 2025 print, code CH-002). Jake Muller at 80 Health,
    // gates 2 / 6. The printed code collides with official Leon S. Kennedy
    // (`ch-002`), so this uses the `b4m-ch` fan prefix.
    id: 'b4m-ch-002',
    name: 'Jake Muller',
    type: 'character',
    set: 'custom',
    text: 'Level 1: During your turn, you can get -1 Action. In that case, get +1 card and another Player gets +1 Action at the start of their next turn.\nLevel 2: During your turn, you can move 1 "Melee" Weapon from your Discard Pile to your Hand.',
    copies: 1,
    maxHp: 80,
    level1At: 2,
    level2At: 6,
    levels: [
      { level: 1, text: 'During your turn, you can get -1 Action. In that case, get +1 card and another Player gets +1 Action at the start of their next turn.' },
      { level: 2, text: 'During your turn, you can move 1 "Melee" Weapon from your Discard Pile to your Hand.' },
    ],
    abilities: [
      { kind: 'spendActionDrawOneAndGrantActionNextTurn', level: 1 },
      { kind: 'meleeWeaponFromDiscardToHand', level: 2 },
    ],
  },

  // ── Custom Mercenaries Skills (SK-034..SK-036, Bomber line) ──────────────
  // Fan-designed Skill cards. Selecting them in the room's Custom Cards adds
  // them to the Mercenaries Skill deck when the Skill System modification is on
  // (cardsForScenario appends every selected custom def; buildSkillDeck then
  // deals every skill-type def in the database).
  {
    id: 'sk-034',
    name: 'Bomber LV.1',
    type: 'skill',
    set: 'custom',
    text: 'When your Character Explores, "Explosive" Weapons deal +5 Damage.',
    copies: 1,
    skillXp: 3,
    skillFamily: 'Bomber',
    skillLevel: 1,
    skillEffects: [{ kind: 'exploreExplosivePlusDamage', amount: 5 }],
  },
  {
    id: 'sk-035',
    name: 'Bomber LV.2',
    type: 'skill',
    set: 'custom',
    text: 'When your Character Explores, "Explosive" Weapons can be used 1 additional time before being Trashed.',
    copies: 1,
    skillXp: 5,
    skillFamily: 'Bomber',
    skillLevel: 2,
    skillEffects: [{ kind: 'explosiveExtraUse', count: 1 }],
  },
  {
    id: 'sk-036',
    name: 'Bomber LV.3',
    type: 'skill',
    set: 'custom',
    text: 'When your Character Explores, "Explosive" Weapons deal Damage to all Revealed Infected at the same time.',
    copies: 1,
    skillXp: 7,
    skillFamily: 'Bomber',
    skillLevel: 3,
    skillEffects: [{ kind: 'exploreExplosiveDamageToAllRevealed' }],
  },

  // ── Fan "JP 2025" promo set (CAC-003..016, CW-034..036) ─────────────
  // Read from the printed cards with a local vision model. NOTE the printed
  // codes collide with official cards, so the family prefix is kept:
  //   CAC-003 prints "AC-003" (official Shattered Memories is ac-003)
  //   CAC-013..016 print AC-013..016 (official Alliance actions)
  //   CW-034 prints "CW-002"; CW-035 prints "CW-001".
  //   (A second crossbow print, also coded CW-002, was dropped as a duplicate.)
  {
    id: 'cac-003',
    name: 'Change of Outfit',
    type: 'action',
    set: 'custom',
    text: 'Trash 2 cards, 1 from your hand and 1 from your discard pile.\nGain a card from the resource area up to the combined cost of the trashed cards.',
    copies: 1,
    cost: 30,
    bonuses: { cards: 1, ammo: 10 },
    actionEffects: [{ kind: 'trashHandAndDiscardForMarketCard' }],
  },
  {
    id: 'cac-013',
    name: 'From Bad to Worse',
    type: 'action',
    set: 'custom',
    text: "At the end of your turn you can look at another Player's Hand and have them Discard a card.\nIn that case put this card into their Hand.",
    copies: 1,
    cost: 70,
    bonuses: { actions: 1, buys: 1, cards: 1 },
    actionEffects: [{ kind: 'endOfTurnPeekAndGiveHand' }],
  },
  {
    id: 'cac-014',
    name: 'Global Battle',
    type: 'action',
    set: 'custom',
    text: 'Choose another Player. That Player gets +1 card.',
    copies: 1,
    cost: 80,
    bonuses: { cards: 3 },
    actionEffects: [{ kind: 'choosePlayerDrawCard' }],
  },
  {
    id: 'cac-015',
    name: 'This Shit Ends Now!',
    type: 'action',
    set: 'custom',
    text: 'Any Weapons you Gain this turn go into your Play Area instead.\nThe first Weapon put into your Play Area this way gets +10 Damage this turn.',
    copies: 1,
    cost: 90,
    bonuses: { ammo: 20, cards: 1, buys: 1 },
    actionEffects: [{ kind: 'weaponsGainedGoToPlayArea' }],
  },
  {
    id: 'cac-001',
    copies: 5,
    name: "Can't Let Go",
    type: 'action',
    set: 'custom',
    text: 'Trash up to 2 cards from your Discard Pile or Hand. Then, if your Discard Pile is empty Trash this card and you get +1 card.',
    cost: 20,
    bonuses: { actions: 1 },
    actionEffects: [{ kind: 'trashUpToFromHandOrDiscard', max: 2, draw: 1 }],
  },
  {
    id: 'cac-004',
    copies: 5,
    name: 'Resupply',
    type: 'action',
    set: 'custom',
    text: 'The next time you Gain an Item this turn, you can put it into your Hand instead of your Discard Pile.',
    cost: 50,
    bonuses: { gold: 20, cards: 2, buys: 1 },
    actionEffects: [{ kind: 'nextItemGoesToHand' }],
  },
  {
    id: 'cac-008',
    copies: 5,
    name: 'Gather Intel',
    type: 'action',
    set: 'custom',
    text: '1 of your Weapons get +5 Damage this turn for every 3 Infected attached to your Character.',
    cost: 60,
    bonuses: { ammo: 20, actions: 1 },
    actionEffects: [{ kind: 'weaponDamagePerAttachedInfected', amount: 5, per: 3 }],
  },
  {
    id: 'cac-009',
    copies: 5,
    name: 'Welcome to the Club',
    type: 'action',
    set: 'custom',
    text: 'All your Weapons get +5 Damage this turn. During this turn, if you are Battling an Infected with 80 or more Health, your Weapons get +10 Damage instead.',
    cost: 60,
    bonuses: { ammo: 20, actions: 1 },
    actionEffects: [{ kind: 'allWeaponsDamageThisTurn', amount: 5, highAmount: 10, hpThreshold: 80 }],
  },
  {
    id: 'cac-005',
    copies: 5,
    name: 'Combat Medic',
    type: 'action',
    set: 'custom',
    text: "The first time you Gain a card during this turn, you can Heal a Character's Health by 10.",
    cost: 50,
    bonuses: { gold: 20, actions: 1, buys: 1 },
    actionEffects: [{ kind: 'healOnFirstGainThisTurn', amount: 10 }],
  },
  {
    id: 'cac-010',
    copies: 5,
    name: 'Onslaught',
    type: 'action',
    set: 'custom',
    text: "You can attach this card to your Character. At the beginning of your turn, if this card is attached to your Character, apply this card's bonus icons and your Character deals +20 Damage this turn, then Discard this card.",
    cost: 60,
    bonuses: { ammo: 10, cards: 1 },
    actionEffects: [{ kind: 'attachToCharacterAndBeginTurnBonus', amount: 20 }],
  },
  {
    id: 'cac-016',
    name: 'Take Them Down!',
    type: 'action',
    set: 'custom',
    text: 'During your turn, you can Discard this Action from your Play Area. In that case, move 1 Weapon from your Discard Pile to your Hand.',
    copies: 1,
    cost: 90,
    bonuses: { ammo: 20, gold: 20, cards: 2 },
    actionEffects: [{ kind: 'discardSelfFromPlayForWeaponFromDiscard' }],
  },
  {
    id: 'cw-034',
    name: 'Crossbow',
    type: 'weapon',
    set: 'custom',
    text: "The next time an Infected is Revealed this turn, flip a coin if it's Heads defeat it immediately and then get +1 Explore.",
    copies: 1,
    cost: 130,
    ammoReq: 0,
    damage: 30,
    weaponTags: ['gun'],
    weaponType: 'bow',
    weaponEffects: [{ kind: 'armedCoinFlipDefeatNextInfected' }],
  },
  {
    id: 'cw-035',
    name: 'Scoped Colt Anaconda',
    type: 'weapon',
    set: 'custom',
    text: 'Before Exploring the Mansion pay an amount of XP. The first Infected Revealed this turn gets that XP.\nInfected have +1 Decoration, +5 Health & +5 Damage for each XP on them.',
    copies: 1,
    cost: 100,
    ammoReq: 60,
    damage: 60,
    weaponTags: ['gun', 'magnum'],
    weaponEffects: [{ kind: 'payXpForFirstRevealedBuff' }],
  },
  {
    // Fan weapon (Manny's render; no printed code). Same mechanic as
    // WE-016 Semi-Automatic Rifle at +5 instead of +10: the count is the
    // Action cards sitting in the Play Area this turn.
    id: 'cw-036',
    name: 'Lever Action Rifle',
    type: 'weapon',
    set: 'custom',
    text: 'This weapon gets +5 Damage for every Action you played this turn.',
    copies: 1,
    cost: 40,
    ammoReq: 40,
    damage: 20,
    weaponTags: ['gun', 'rifle'],
    weaponEffects: [{ kind: 'plusDamagePerActionPlayedThisTurn', amount: 5 }],
  },

  // ── Fan weapon: CW-037 Proximity Bomb (Manny's scan) ───────────────────
  // Manny's print: WEAPON, cost 50, Ammo Requirement 00, Damage 20,
  // "(EXPLOSIVE)". Rulings (the printed text is terse):
  //  - PLACED, not used: like the Remote Bomb it enters the Play Area unused
  //    via `playWeapon`; it can never be selected as an Explore/Attack
  //    Weapon, and its printed 20 Damage is the trap's trigger damage.
  //  - "At end of turn this card stays in play": it is exempt from the
  //    end-of-turn Play Area discard on EVERY turn until it triggers (no
  //    use-by-next-turn obligation — that is the Remote Bomb's rule, not
  //    this one's).
  //  - Reveal trigger: the NEXT time the OWNER's Explore Reveals an
  //    Infected, each armed Bomb deals +20 Damage to that battle and is
  //    Trashed (the card's own text trashes it — Jill L2 / Grenade Launcher
  //    do not redirect it to the discard pile). Other players' Explores do
  //    not set it off.
  //  - Attack trigger: the next time the OWNER is Attacked (the target of
  //    an `attack` action), the ATTACKER takes 20 Damage per armed Bomb
  //    ("that player") and each Bomb is Trashed.
  //  - Own Resource Area pile of 5 (Manny): `copies: 5` plus the
  //    `pilesForScenario` exception below keeps it out of the merged
  //    Explosive pile other custom weapons fold into.
  // Art: CARD-ART/CW-037.webp is the full-card scan, normalized to the folder
  // standard (320px wide, 8-bit indexed palette like CW-034/CW-035).
  {
    id: 'cw-037',
    name: 'Proximity Bomb',
    type: 'weapon',
    set: 'custom',
    text: 'The next time an Infected is Revealed or you are attacked, that player or Infected takes 20 Damage. Trash this card. At end of turn this card stays in play.',
    copies: 5,
    cost: 50,
    ammoReq: 0,
    damage: 20,
    weaponType: 'explosive',
    weaponTags: ['explosive'],
    weaponEffects: [{ kind: 'proximityBombTrap', amount: 20 }],
  },

  // ── Back For More WE-025 Remote Bomb (JP 2025) ────────────────────────
  // Manny's card print: WEAPON, cost 50, Ammo Requirement 0, Damage 25,
  // "Explosive". The printed code WE-025 collides with the OFFICIAL Outbreak
  // card (`we-025`), so Back For More uses the `b4m-we` prefixed family.
  // The Bomb can be put into the Play Area unused; it survives that turn's
  // end-of-turn discard and must be used in an Explore on the following turn.
  // Once used it follows the normal Explosive rule (trash, or discard under
  // Jill L2 / Grenade Launcher).
  {
    id: 'b4m-we-025',
    name: 'Remote Bomb',
    type: 'weapon',
    set: 'custom',
    text: '(TRASH ONCE USED) When you put this Weapon into your Play Area, you can choose not to use it this turn. In that case, do not Discard it at the end of your turn & you must use it next turn.',
    copies: 1,
    cost: 50,
    ammoReq: 0,
    damage: 25,
    weaponType: 'explosive',
    weaponTags: ['explosive'],
    weaponEffects: [{ kind: 'holdInsteadOfUseThisTurn' }],
  },

  {
    // Manny's card print: WEAPON, cost 70, Ammo Requirement 40, Damage 30,
    // "Pistol", printed code WE-008, footer "JP 2025 not for sale". The
    // official premier we-008 is Albert 01-R; Back For More also prints a
    // WE-008 (Assault Rifle FST), so this promo print uses the `p` suffix to
    // stay distinct from both (b4m-we-025 is the Remote Bomb).
    id: 'b4m-we-008p',
    name: 'Albert 01-R',
    type: 'weapon',
    set: 'custom',
    text: 'You can give this Weapon +20 Ammo for +10 Damage. Then When you Defeat an Infected with this Weapon, Get +1 Card at the end of your turn.',
    copies: 1,
    cost: 70,
    ammoReq: 40,
    damage: 30,
    weaponType: 'pistol',
    weaponTags: ['gun', 'pistol'],
    weaponEffects: [
      { kind: 'payAmmoForDamage', ammoCost: 20, amount: 10 },
      { kind: 'onDefeatDrawCardAtEndOfTurn', count: 1 },
    ],
  },

  // ── Fan "Locations" line (LOC-001..) ──────────────────────────────
  // Three kinds: GLOBAL (active on reveal, unpurchasable), 1X (a one-shot buy,
  // repeatable while gold and Buys last), and INVEST (a Buy + gold places an
  // investment cube; `locationCosts` is left-to-right per cube).
  {
    id: 'loc-001',
    copies: 1,
    name: 'Library',
    type: 'location',
    set: 'custom',
    locationKind: 'global',
    locationCosts: [3],
    text: 'GLOBAL\nWhen scoring, 3 decorations for each set of 10, 20 or 30 ammo you have.\nOn Reveal: Gain 10 health.',
    locationScoreEffects: [{ kind: 'scorePerAmmoSet', perSet: 3 }],
    locationRevealEffects: [{ kind: 'revealGainHealth', amount: 10 }],
  },
  {
    id: 'loc-002',
    copies: 1,
    name: 'Arklay Laboratory',
    type: 'location',
    set: 'custom',
    locationKind: 'onex',
    locationCost: 30,
    locationMaxPerTurn: 1,
    text: '1X\n+1 Buy. Gain 1 10 ammo. If you did, +10 damage for each card you\'ve gained this turn, the first time you explore this turn.\nMax: once per turn.',
    locationLevels: [{ cubes: 1, text: '+1 Buy. Gain 1 10 ammo. If you did, +10 damage for each card you\'ve gained this turn, the first time you explore this turn. Max: once per turn.' }],
    locationRevealEffects: [{ kind: 'onexGainAmmoAndDamagePerCardGained', ammo: 10, damage: 10 }],
  },
  {
    id: 'loc-003',
    copies: 1,
    name: "Keeper's Room",
    type: 'location',
    set: 'custom',
    locationKind: 'global',
    locationCosts: [10],
    text: 'GLOBAL\nWhen scoring, 2 decorations for each weapon type you have more copies of than each other player, or are tied for the most in.',
    locationScoreEffects: [{ kind: 'scorePerWeaponTypeMajority', perType: 2 }],
  },
  {
    id: 'loc-004',
    copies: 1,
    name: 'Kitchen',
    type: 'location',
    set: 'custom',
    locationKind: 'global',
    locationCosts: [10],
    text: 'GLOBAL\nWhen you gain a 2nd card in one of your turns, you may trash a card in your discard pile.\nOn Reveal: Every player except you reveals their hand. You may discard a card from each.',
    locationInvestEffects: [{ kind: 'ongoingTrashOnSecondCardGain' }],
    locationRevealEffects: [{ kind: 'revealEachOtherPlayerRevealsHandAndDiscard' }],
  },
  {
    id: 'loc-005',
    copies: 1,
    name: 'Large Art Room',
    type: 'location',
    set: 'custom',
    locationKind: 'global',
    locationCosts: [20],
    text: 'GLOBAL\nWhen scoring, every 3 xp on your character is worth 1 decoration.\nOn Reveal: Turn the top card of every mansion deck face up.',
    locationScoreEffects: [{ kind: 'scorePerXp', perXp: 3 }],
    locationRevealEffects: [{ kind: 'revealTurnTopMansionCardFaceUp' }],
  },
  {
    id: 'loc-006',
    copies: 1,
    name: 'Large Gallery',
    type: 'location',
    set: 'custom',
    locationKind: 'global',
    locationCosts: [20],
    text: 'GLOBAL\nWhen scoring, 1 decoration per differently named card you have in your Inventory.\nOn Reveal: Every other player may draw a card. For each player that does, gain 1 xp.',
    locationScoreEffects: [{ kind: 'scorePerDistinctInventoryName', perName: 1 }],
    locationRevealEffects: [{ kind: 'revealEachOtherPlayerMayDrawAndGainXp' }],
  },
  {
    id: 'loc-007',
    copies: 1,
    name: 'Large Library',
    type: 'location',
    set: 'custom',
    locationKind: 'global',
    locationCosts: [20],
    text: 'GLOBAL\nWhen scoring, infected that have 20 or less health are worth 2 decorations.\nOn Reveal: Draw two cards at the end of your turn.',
    locationScoreEffects: [{ kind: 'scoreLowHpInfectedWorth', hpThreshold: 20, decorations: 2 }],
    locationInvestEffects: [{ kind: 'ongoingDrawAtTurnEnd', count: 2, scope: 'revealer' }],
  },
  {
    id: 'loc-008',
    copies: 1,
    name: 'Lesson Space',
    type: 'location',
    set: 'custom',
    locationKind: 'global',
    locationCosts: [20],
    text: 'GLOBAL\nWhen scoring, 1 decoration per differently named action card you have 2 or more copies of.\nOn Reveal: Lose 5 health.',
    locationScoreEffects: [{ kind: 'scorePerDuplicateActionName', perName: 1 }],
    locationRevealEffects: [{ kind: 'revealLoseHealth', amount: 5 }],
  },
  {
    id: 'loc-009',
    copies: 1,
    name: "Lord Spencer's Study",
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [30],
    text: 'When you trash a card, gain 1 xp.\nOn Reveal: Gain 5 health.',
    locationInvestEffects: [{ kind: 'ongoingGainXpOnTrash', amount: 1 }],
    locationRevealEffects: [{ kind: 'revealGainHealth', amount: 5 }],
  },
  {
    id: 'loc-010',
    copies: 1,
    name: 'Lounge',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [10],
    text: 'When scoring, 1 decoration per card you have from an empty supply pile.\nOn Reveal: Remove an Infection.',
    locationScoreEffects: [{ kind: 'scorePerCardFromEmptyPile', perCard: 1 }],
    locationRevealEffects: [{ kind: 'revealRemoveInfectionAndCounters' }],
  },
  {
    id: 'loc-011',
    copies: 1,
    name: 'Mansion Bathroom',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [10],
    text: "When scoring, 1 decoration per copy you have of the 2nd most common weapon card in your Inventory. If it's a tie, count either, not both.",
    locationScoreEffects: [{ kind: 'scorePerCopyOfSecondMostCommonWeapon', perCopy: 1 }],
  },
  {
    id: 'loc-012',
    copies: 1,
    name: 'Materials Room',
    type: 'location',
    set: 'custom',
    locationKind: 'global',
    locationCosts: [20],
    text: 'GLOBAL\nWhen scoring, -1 decoration for each card you have in your Inventory after the first 18.',
    locationScoreEffects: [{ kind: 'scorePenaltyPerInventoryOver', freeCards: 18, perCard: 1 }],
  },
  {
    id: 'loc-013',
    copies: 1,
    name: 'Mirror Corridor',
    type: 'location',
    set: 'custom',
    locationKind: 'global',
    locationCosts: [20],
    text: 'GLOBAL\nWhen scoring, -1 decoration for each card in your Inventory you have exactly one copy of.\nOn Reveal: Infected have -10 health this turn, to a minimum of 5 Health.',
    locationScoreEffects: [{ kind: 'scorePenaltyPerSingletonInInventory', perCard: 1 }],
    locationRevealEffects: [{ kind: 'revealInfectedHpReductionThisTurn', amount: 10, min: 5 }],
  },
  {
    id: 'loc-014',
    copies: 1,
    name: 'Terrace',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [80],
    text: 'The first time you gain an action card in each of your turns, you may play it.\nOn Reveal: Every player may gain an item.',
    locationInvestEffects: [{ kind: 'ongoingFreePlayFirstActionGained' }],
    locationRevealEffects: [{ kind: 'revealEachPlayerMayGainItem' }],
  },
  {
    id: 'loc-015',
    copies: 1,
    name: 'Tiger Statue Room',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [70],
    text: 'During your turns, cards cost 10 less gold.\nOn Reveal: Every player may discard a card. If they do, they gain 1 xp.',
    locationInvestEffects: [{ kind: 'ongoingBuyCostReduction', amount: 10 }],
    locationRevealEffects: [{ kind: 'revealEachPlayerMayDiscardForXp', xp: 1 }],
  },
  {
    id: 'loc-016',
    copies: 1,
    name: "Trevor's Tomb",
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [100],
    text: 'The first time you play an action card during each of your turns, play it again afterward.\nOn Reveal: Every player may discard 1 xp. If they do, they may remove an infection.',
    locationInvestEffects: [{ kind: 'ongoingRepeatFirstActionPlayed' }],
    locationRevealEffects: [{ kind: 'revealEachPlayerMayPayXpToRemoveInfection', xp: 1 }],
  },
  {
    id: 'loc-017',
    copies: 1,
    name: 'Underground Passage',
    type: 'location',
    set: 'custom',
    locationKind: 'onex',
    locationCost: 40,
    text: 'Trash an action card from your hand or discard. Gain one costing up to 20 gold more, and set it aside. At the start of your next turn, play it.',
    locationRevealEffects: [{ kind: 'passageUpgrade' }],
  },
  {
    id: 'loc-018',
    copies: 1,
    name: 'Art Supply Room',
    type: 'location',
    set: 'custom',
    locationKind: 'onex',
    locationCost: 60,
    locationMaxPerTurn: 1,
    text: 'After this turn, put all cards from your Inventory and discard pile into your hand, trash up to 3 cards, shuffle your hand into your Inventory, and draw 4 cards.\nMax: once per turn.',
    locationRevealEffects: [{ kind: 'postTurnCleanup', trash: 3, draw: 4 }],
  },
  {
    id: 'loc-019',
    copies: 1,
    name: 'Armor Room',
    type: 'location',
    set: 'custom',
    locationKind: 'onex',
    locationCost: 60,
    text: 'Look through your discard. Take an ammo, an action, and a weapon, and add them to the top of your Inventory. Gain one xp.',
    locationRevealEffects: [{ kind: 'onexLookThroughDiscard', xp: 1 }],
  },
  {
    id: 'loc-020',
    copies: 1,
    name: 'Attic Landing',
    type: 'location',
    set: 'custom',
    locationKind: 'onex',
    locationCost: 20,
    text: '+1 buy. Gain a 20 ammo\nOn Reveal: Infected have +10 Health this turn.',
    locationRevealEffects: [
      { kind: 'onexGainBuyAndAmmo', ammo: 20 },
      { kind: 'revealInfectedHpBonusThisTurn', amount: 10 },
    ],
  },
  {
    id: 'loc-021',
    copies: 1,
    name: 'Attic',
    type: 'location',
    set: 'custom',
    locationKind: 'onex',
    locationCost: 10,
    text: 'You may trash an action card from your hand. If you do, gain an action card costing up to 70.',
    locationRevealEffects: [{ kind: 'atticUpgrade', maxCost: 70 }],
  },
  {
    id: 'loc-022',
    copies: 1,
    name: 'Bar',
    type: 'location',
    set: 'custom',
    locationKind: 'onex',
    locationCost: 20,
    text: 'Add one xp to a supply pile. In order to buy a card with an xp token on it, a player has to expend an xp first. Additionally, they may expend an extra xp to remove the token.',
    locationRevealEffects: [{ kind: 'onexAddXpTokenToPile' }],
  },
  {
    id: 'loc-023',
    copies: 1,
    name: 'Bedroom',
    type: 'location',
    set: 'custom',
    locationKind: 'onex',
    locationCost: 40,
    text: 'Gain 2 10 ammo cards, and a card costing up to 60.\nOn Reveal: You may not reveal any cards from the Mansion deck this turn.',
    locationRevealEffects: [
      { kind: 'revealBlockMansionRevealThisTurn' },
      { kind: 'onexGainAmmoAndChooseCard', ammo: 10, ammoCount: 2, maxCost: 60 },
    ],
  },
  {
    id: 'loc-024',
    copies: 1,
    name: 'Parlor',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [30],
    text: 'At the end of a buy during which you gained a card, you may pay 40 gold to gain a skill.',
    locationInvestEffects: [{ kind: 'ongoingParlorSkillOnBuy', gold: 40 }],
  },
  {
    id: 'loc-025',
    copies: 1,
    name: 'Passage to the Shed',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [30],
    text: 'When you trash a card, you may expend an xp to trash a card in your hand or discard.\nOn Reveal: Gain an Infection.',
    locationInvestEffects: [{ kind: 'ongoingXpTrashOnTrash', xp: 1 }],
    locationRevealEffects: [{ kind: 'revealGainInfection', amount: 1 }],
  },
  {
    id: 'loc-026',
    copies: 1,
    name: 'Pillar Corridor',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [30],
    text: 'When you shuffle, you may pick one of the cards to go on top.\nOn Reveal: Gain an Infection.',
    locationInvestEffects: [{ kind: 'ongoingPickTopOnShuffle' }],
    locationRevealEffects: [{ kind: 'revealGainInfection', amount: 1 }],
  },
  {
    id: 'loc-027',
    copies: 1,
    name: 'Reading Room',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [50],
    text: 'You may forfeit a buy to look at the top of a mansion deck.\nOn Reveal: Every other player gains an Infection.',
    locationInvestEffects: [{ kind: 'ongoingBuyForMansionPeek' }],
    locationRevealEffects: [{ kind: 'revealEachOtherPlayerGainsInfection', amount: 1 }],
  },
  {
    id: 'loc-028',
    copies: 1,
    name: 'Mural Corridor',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [30, 70, 100],
    text: 'At the start of your turn, +1 card per investment you have here, then put the same number of cards from your hand on top of your Inventory.',
    locationInvestEffects: [{ kind: 'ongoingMuralDrawAndStow' }],
  },
  {
    id: 'loc-029',
    copies: 1,
    name: 'Statue Corridor',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [70],
    text: 'Action cards with any amount of gold icons cost you no actions to play.\nOn Reveal: Lose 3 xp.',
    locationInvestEffects: [{ kind: 'ongoingFreeGoldActions' }],
    locationRevealEffects: [{ kind: 'revealLoseXp', amount: 3 }],
  },
  {
    id: 'loc-030',
    copies: 1,
    name: 'Storeroom',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [50],
    text: 'Remove an investment here to rearrange a weapon stack before you purchase. Gain an extra turn after the game ends if you have an investment here.',
    locationInvestEffects: [{ kind: 'ongoingStoreroomRearrange' }, { kind: 'ongoingStoreroomFinalTurn' }],
  },
  {
    id: 'loc-031',
    copies: 1,
    name: "Researcher's Private Room",
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [40],
    text: 'At the start of your turn, +1 buy or +1 explore.\nOn Reveal: Every other player gains an Infection.',
    locationInvestEffects: [{ kind: 'ongoingTurnStartBuyOrExplore' }],
    locationRevealEffects: [{ kind: 'revealEachOtherPlayerGainsInfection', amount: 1 }],
  },
  {
    id: 'loc-032',
    copies: 1,
    name: 'Shed',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [40],
    text: 'At the start of your turn, discard any number of 10 ammo, and draw that many cards. Expend 1 xp to repeat this once.',
    locationInvestEffects: [{ kind: 'ongoingShedAmmoDraw' }],
  },
  {
    id: 'loc-033',
    copies: 1,
    name: 'Small Dining Room',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [30],
    text: 'At the start of your turn, you may discard a card, and gain 1 XP.\nOn Reveal: Every other player loses 2 xp.',
    locationInvestEffects: [{ kind: 'ongoingTurnStartDiscardForXp', xp: 1 }],
    locationRevealEffects: [{ kind: 'revealEachOtherPlayerLosesXp', amount: 2 }],
  },
  {
    id: 'loc-034',
    copies: 1,
    name: 'Stairway',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [10],
    text: 'When you gain an action card, expend an xp to discover or invest in a room you are not currently in.',
    locationInvestEffects: [{ kind: 'ongoingStairwayOnActionGain' }],
  },
  {
    id: 'loc-035',
    copies: 1,
    name: 'Tea Room',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [30, 30, 30],
    text: 'At the start of your turn, you may once remove one investment here to draw 2 cards, or remove 2 to gain a skill.',
    locationInvestEffects: [{ kind: 'ongoingTeaRoomTurnStart' }],
  },
  {
    id: 'loc-036',
    copies: 1,
    name: 'Study',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [100],
    text: 'When scoring, 1 decoration per action card you have.\nOn Reveal: Gain +20 Gold.',
    locationScoreEffects: [{ kind: 'scorePerActionCard', perCard: 1 }],
    locationRevealEffects: [{ kind: 'revealGainGold', amount: 20 }],
  },
  {
    id: 'loc-037',
    copies: 1,
    name: 'Stuffed Deer Room',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [60],
    text: "At the start of your turn, reveal the top card of your deck. If it's an action, play it.\nOn Reveal: Every player takes 10 damage.",
    locationInvestEffects: [{ kind: 'ongoingStuffedDeerTurnStart' }],
    locationRevealEffects: [{ kind: 'revealLoseHealth', amount: 10 }],
  },
  {
    id: 'loc-038',
    copies: 1,
    name: 'Suspended Ceiling Room',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [60],
    text: 'When another player defeats an infected, draw a card.\nOn Reveal: You cannot lose more than 10 health this turn.',
    locationInvestEffects: [{ kind: 'ongoingDrawOnOtherDefeat' }],
    locationRevealEffects: [{ kind: 'revealHealthLossCapThisTurn', cap: 10 }],
  },
  {
    id: 'loc-039',
    copies: 1,
    name: 'Taxidermy Room',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [80],
    text: 'At the start of your turn, +1 Action.\nOn Reveal: You cannot play any more action cards this turn.',
    locationInvestEffects: [{ kind: 'ongoingTurnStartPlusAction', amount: 1 }],
    locationRevealEffects: [{ kind: 'revealBlockActionPlaysThisTurn' }],
  },
  {
    id: 'loc-040',
    copies: 1,
    name: 'Firearms Room',
    type: 'location',
    set: 'custom',
    locationKind: 'global',
    locationCosts: [3],
    text: 'GLOBAL\nWhen scoring, -1 decoration for each ammo (other than 10 ammo) you have.',
    locationScoreEffects: [{ kind: 'scorePenaltyPerNon10Ammo', perCard: 1 }],
  },
  {
    id: 'loc-041',
    copies: 1,
    name: 'Garden',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [0],
    text: 'When you buy a card, if you have 30 gold or more left over, you may expend an xp to either give an infection to a player of your choice, or remove an infection from yourself.',
    locationInvestEffects: [{ kind: 'ongoingGardenOnBuy' }],
  },
  {
    id: 'loc-042',
    copies: 1,
    name: 'Greenhouse',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [10],
    text: 'If you forfeit a buy, discard 1 xp from this card. If you do, gain +20 damage the first time you explore this turn.\nSetup: Add 3 xp per player to this card.',
    locationInvestEffects: [{ kind: 'ongoingGreenhouseForfeit' }],
    locationSetupEffects: [{ kind: 'setupAddXpPerPlayer', perPlayer: 3 }],
  },
  {
    id: 'loc-043',
    copies: 1,
    name: 'Helipad Lookout',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [30],
    text: 'When you defeat an infected, discard 1 xp from this card. If you do, gain +30 gold for this turn or a Skill and an infection.\nSetup: Add 3 xp per player to this card.',
    locationInvestEffects: [{ kind: 'ongoingHelipadOnDefeat' }],
    locationSetupEffects: [{ kind: 'setupAddXpPerPlayer', perPlayer: 3 }],
  },
  {
    id: 'loc-044',
    copies: 1,
    name: 'Hidden Library',
    type: 'location',
    set: 'custom',
    locationKind: 'global',
    locationCosts: [3],
    text: 'GLOBAL\nWhen scoring, 5 decorations if you have 4 knives or 4 pistols or 10 10 ammo cards.\nOn Reveal: Every player except you may decide to discard their hand and draw 5 cards.',
    locationScoreEffects: [{ kind: 'scoreHiddenLibrary', decorations: 5 }],
    locationRevealEffects: [{ kind: 'revealEachOtherPlayerMayDiscardAndDraw', draw: 5 }],
  },
  {
    id: 'loc-045',
    copies: 1,
    name: 'Exhibition Room',
    type: 'location',
    set: 'custom',
    locationKind: 'global',
    locationCosts: [3],
    text: 'GLOBAL\nWhen you take more than 20 damage from exploring, take the xp from this card. When any player buys an action or weapon, move its xp to this card.\nSetup: Put 1 xp on every action and weapon pile.',
    locationInvestEffects: [{ kind: 'ongoingExhibitionBuyMoveXp' }, { kind: 'ongoingExhibitionDamageTakeXp' }],
    locationSetupEffects: [{ kind: 'setupXpOnActionWeaponPiles' }],
  },
  // ── Fan Locations batch 11 (loc-046..loc-051) ─────────────────────────
  // Two parallel sessions transcribed two different three-room batches from
  // Manny's scans; the ids collide, so the union keeps BOTH sets and moves the
  // second batch up to loc-049..loc-051.
  {
    id: 'loc-046',
    copies: 1,
    name: 'Birdcage Corridor',
    type: 'location',
    set: 'custom',
    locationKind: 'onex',
    locationCost: 40,
    locationMaxPerTurn: 1,
    text: '1X\nGain an infection. If you do, trash a card in your hand.\n+10 damage for each 10 it cost the first time you explore this turn.\nMax: once per turn.',
    locationLevels: [{ cubes: 1, text: 'Gain an infection. If you do, trash a card in your hand. +10 damage for each 10 of its cost the first time you explore this turn. Max: once per turn.' }],
    locationRevealEffects: [
      { kind: 'onexGainInfectionThenTrash' },
      { kind: 'onexFirstExploreDamagePer10Cost', per10: 10 },
    ],
  },
  {
    id: 'loc-047',
    copies: 1,
    name: 'Boiler Storage Area',
    type: 'location',
    set: 'custom',
    locationKind: 'onex',
    locationCost: 50,
    locationMaxPerTurn: 1,
    text: '1X\nGain 20 health or Remove an infection.\nOn Reveal: Every other player may gain an action card costing 50 or less.\nMax: once per turn.',
    locationLevels: [{ cubes: 1, text: 'Gain 20 health or remove an infection. On Reveal: every other player may gain an action card costing 50 or less. Max: once per turn.' }],
    locationRevealEffects: [
      { kind: 'onexGainHealthOrRemoveInfection', health: 20 },
      { kind: 'revealEachOtherPlayerMayGainActionAtMost', maxCost: 50 },
    ],
  },
  {
    id: 'loc-048',
    copies: 1,
    name: 'Cemetery',
    type: 'location',
    set: 'custom',
    locationKind: 'onex',
    locationCost: 40,
    locationMaxPerTurn: 1,
    text: '1X\nLose 10 health.\nGain an infection.\nGain a 30 ammo.\nOn Reveal: You may look at the top card of your inventory and discard it or put it back.\nMax: once per turn.',
    locationLevels: [{ cubes: 1, text: 'Lose 10 health. Gain an infection. Gain a 30 ammo. On Reveal: you may look at the top card of your inventory and discard it or put it back. Max: once per turn.' }],
    locationRevealEffects: [
      { kind: 'onexCemeteryCosts', hp: 10, ammo: 30 },
      { kind: 'revealInventoryTopPeek' },
    ],
  },
  {
    id: 'loc-049',
    copies: 1,
    name: 'Dining Hall',
    type: 'location',
    set: 'custom',
    locationKind: 'onex',
    locationCost: 30,
    locationMaxPerTurn: 1,
    text: '1X\nWhen someone gains an ammo, move 1 xp from its pile to this card. When you buy this room, take all the XP from this card.\nSetup: Put 5 xp on each ammo pile.\nMax: once per turn.',
    locationRevealEffects: [{ kind: 'onexDiningHallTakeXp' }],
    locationInvestEffects: [{ kind: 'ongoingDiningHallAmmoGain' }],
    locationSetupEffects: [{ kind: 'setupXpOnAmmoPiles', perPile: 5 }],
  },
  {
    id: 'loc-050',
    copies: 1,
    name: 'Elevator Room',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [10],
    text: 'Once a turn, you may discard an action card. If you do, take 1 xp from this card and +20 gold, +20 ammo this turn.\nSetup: Add 3 xp per player to this card.',
    locationInvestEffects: [{ kind: 'ongoingElevatorDiscard' }],
    locationSetupEffects: [{ kind: 'setupAddXpPerPlayer', perPlayer: 3 }],
  },
  {
    id: 'loc-051',
    copies: 1,
    name: 'Entrance Hall',
    type: 'location',
    set: 'custom',
    locationKind: 'invest',
    locationCosts: [10],
    text: 'When you buy a weapon of a type that you used this turn, gain 1 xp from this card.\nSetup: Add 4 xp per player to this card.',
    locationInvestEffects: [{ kind: 'ongoingEntranceHallWeaponBuy' }],
    locationSetupEffects: [{ kind: 'setupAddXpPerPlayer', perPlayer: 4 }],
  },

  // ── Fan characters: Excella Gionne / Aya Brea (JP prints, CH-006) ───────
  // All three scans carry the printed code CH-006, which is already official
  // CH-006 (Ada Wong, Premier), so each print gets a family suffix. The
  // shields were read from ~8x crops of JUST the shield emblem (the level digit
  // sits outside it): Excella 3/8, tactical-coat Aya 4/9, brown-outfit Aya 5/8.
  {
    id: 'ch-006e',
    name: 'Excella Gionne',
    type: 'character',
    set: 'custom',
    text: 'Level 1: Once per turn, you may Trash 1 Ammunition from your Hand to Gain another Ammunition costing up to 30 Gold more than the Trashed card.\nLevel 2: During your turn, you can Discard a "Uroboros Injection" from your hand. In that case, you may look at the top card of the Mansion and Excella deals an additional 20 Damage during this turn.',
    copies: 1,
    maxHp: 70,
    level1At: 3,
    level2At: 8,
    levels: [
      { level: 1, text: 'Once per turn, you may Trash 1 Ammunition from your Hand to Gain another Ammunition costing up to 30 Gold more than the Trashed card.' },
      { level: 2, text: 'During your turn, you can Discard a "Uroboros Injection" from your hand. In that case, you may look at the top card of the Mansion and Excella deals an additional 20 Damage during this turn.' },
    ],
    abilities: [
      { kind: 'trashAmmoForAmmoUpTo30More', amount: 30, level: 1 },
      { kind: 'discardCardForPeekMansionTopAndDamage', cardId: 'ac-018', damage: 20, level: 2 },
    ],
    // Uroboros Injection is the official Alliance action; the def must exist.
    dependencies: ['ac-018'],
  },
  {
    // Fan character (Lakkurakku promo print, same family as the CH-006 scans).
    // The printed code is CH-006 (official Ada Wong), so it uses the family
    // suffix. Stats read from the print: 70 Health, an empty L1 shield (0) and
    // an L2 shield with 11 Decorations.
    id: 'ch-006c',
    name: 'Ada Wong',
    type: 'character',
    set: 'custom',
    text: 'Level 1: At the beginning of the game, shuffle "Crossbow" Weapon from the Resource Area or from outside the game into your Inventory.\nLevel 2: At the beginning of your turn, all other players trash the top card of their Inventory.',
    copies: 1,
    maxHp: 70,
    level1At: 0,
    level2At: 11,
    levels: [
      { level: 1, text: 'At the beginning of the game, shuffle "Crossbow" Weapon from the Resource Area or from outside the game into your Inventory.' },
      { level: 2, text: 'At the beginning of your turn, all other players trash the top card of their Inventory.' },
    ],
    abilities: [
      { kind: 'setupShuffleNamedWeaponIntoInventory', name: 'Crossbow', level: 1 },
      { kind: 'turnStartOtherPlayersTrashInventoryTop', level: 2 },
    ],
    // The fan CW-034 Crossbow is the fallback when no Resource Area pile holds
    // one; its def must exist even when the room did not tick it.
    dependencies: ['cw-034'],
  },
  {
    // Fan character (CH-006 family print, Sherry Birkin). 40 Health, L1 shield
    // empty (0) and an L2 shield with 4 Decorations. She cannot explore or use
    // Weapons herself, so her setup Partner leads; Damage done to that Partner
    // is split with her (cu-006 Ashley's wiring, generic by kind).
    id: 'ch-006d',
    name: 'Sherry Birkin',
    type: 'character',
    set: 'custom',
    text: 'Level 1: Sherry can\'t explore or use weapons. At the start of the game one random character named "Claire Redfield" becomes her partner, damage done to Claire is split with Sherry.\nLevel 2: Once per turn Sherry can gain 1 ammo or item card of her choice from the resource area.',
    copies: 1,
    maxHp: 40,
    level1At: 0,
    level2At: 4,
    levels: [
      { level: 1, text: 'Sherry can\'t explore or use weapons. At the start of the game one random character named "Claire Redfield" becomes her partner, damage done to Claire is split with Sherry.' },
      { level: 2, text: 'Once per turn Sherry can gain 1 ammo or item card of her choice from the resource area.' },
    ],
    abilities: [
      { kind: 'cannotUseWeapons', level: 1 },
      { kind: 'setupNamedPartner', name: 'Claire Redfield', level: 1 },
      { kind: 'splitPartnerDamageWithMain', level: 1 },
      { kind: 'gainAmmoOrItemFromResourceArea', level: 2 },
    ],
  },
  {
    id: 'ch-006a',
    name: 'Aya Brea',
    type: 'character',
    set: 'custom',
    text: 'Level 1: When Aya attacks with a Rifle and a Knife weapon, she deals an additional +10 damage.\nLevel 2: Once, on your turn, you can use an ability of another character on the table.',
    copies: 1,
    maxHp: 100,
    level1At: 4,
    level2At: 9,
    levels: [
      { level: 1, text: 'When Aya attacks with a Rifle and a Knife weapon, she deals an additional +10 damage.' },
      { level: 2, text: 'Once, on your turn, you can use an ability of another character on the table.' },
    ],
    abilities: [
      { kind: 'plusDamageWithRifleAndKnife', tags: ['rifle', 'knife'], amount: 10, level: 1 },
      { kind: 'useAnotherCharactersAbility', level: 2 },
    ],
  },
  {
    id: 'ch-006b',
    name: 'Aya Brea',
    type: 'character',
    set: 'custom',
    text: 'Level 1: If Aya is battling more than one Infected, she deals an additional +5 damage for each character in the game.\nLevel 2: Once, on your turn, you can use an ability of another character on the table.',
    copies: 1,
    maxHp: 100,
    level1At: 5,
    level2At: 8,
    levels: [
      { level: 1, text: 'If Aya is battling more than one Infected, she deals an additional +5 damage for each character in the game.' },
      { level: 2, text: 'Once, on your turn, you can use an ability of another character on the table.' },
    ],
    abilities: [
      { kind: 'plusDamagePerMultiExplorePerPlayer', amount: 5, level: 1 },
      { kind: 'useAnotherCharactersAbility', level: 2 },
    ],
  },
  // ── Fan item: BFMM-001 Item Crate (prints MA-085, JP 2025 promo) ─────┐
  // Manny's card print (REVISED print, 2026-11-25 — supersedes the old
  // +1 Buy/+1 Card/+1 Explore/+20 Gold version): "When this Item is Revealed
  // roll a D6, on 1 gain a grenade, on 2 gain a flash grenade, on 3 gain an
  // HE grenade, on 4 gain an incendiary grenade, on 5 gain an ammox30 card,
  // on 6 replace this card with MA-SNK and treat it as a regular explore.
  // Remove this card from the game."
  // Roll is deterministic from the game RNG. Prizes land in the hand.
  // RE-KEYED per Manny: the printed code MA-085 collides with the OFFICIAL
  // Mercenaries card Adjule (an Infected) — id AND CARD-ART/MA-085.webp. The
  // bfmm-### family (first member) keeps the crate distinct, like the CAC-/CW-
  // fan-family re-keys. One copy per 10 Mansion cards (mansionScaleDivisor).
  {
    id: 'bfmm-001',
    name: 'Item Crate',
    type: 'item',
    set: 'custom',
    text: 'When this Item is Revealed roll a D6, on 1 gain a grenade, on 2 gain a flash grenade, on 3 gain an HE grenade, on 4 gain an incendiary grenade, on 5 gain an ammox30 card, on 6 replace this card with MA-SNK and treat it as a regular explore. Remove this card from the game.',
    copies: 1,
    mansion: true,
    // The D6 table names official cards from several sets plus the fan Snake,
    // so their definitions must be available even when the room only ticks the
    // Crate. cardsForScenario() pulls each dependency in from ALL_CARDS /
    // CUSTOM_CARDS; the explore code also summons MA-SNK from outside the game
    // if a room was built without it.
    dependencies: ['ma-snk', 'we-001', 'we-017', 'we-041', 'we-042', 'am-003'],
    // MA-SNK only needs to exist as a definition: the roll-6 branch summons it
    // itself, so setup must not deal the normal Snake copy into the Mansion.
    definitionOnlyDependencies: ['ma-snk'],
    // One Crate per 10 Mansion cards (Manny's ruling): floor(deckSize/10).
    mansionScaleDivisor: 10,
    itemEffects: [{
      kind: 'itemCrateD6',
      prizes: ['we-001', 'we-017', 'we-041', 'we-042', 'am-003'],
      snakeCardId: 'ma-snk',
    }],
  },
  // ── Fan infected: MA-SNK Snake (prints MA-084, JP 2025 promo) ─────────
  // Manny's card print: SNAKE — HP 5, ATK 5, 3 Decorations, no effect.
  // The printed code MA-084 collides with the OFFICIAL Mercenaries card, so
  // the crate's own text names it "MA-SNK" — that is the internal id (same
  // print-vs-id gap as the CAC-/CW-/BFMM- re-keys). One copy joins the
  // Mansion deck; the Item Crate's D6-6 outcome summons one in its place.
  {
    id: 'ma-snk',
    name: 'Snake',
    type: 'infected',
    set: 'custom',
    text: 'No effect.',
    copies: 1,
    mansion: true,
    hp: 5,
    attack: 5,
    decorations: 3,
  },
  // ── Fan item: BFMM-002 Item Crate (ORIGINAL print, also prints MA-085) ─
  // Manny's earlier card print, re-added as its OWN card alongside the D6
  // revision (bfmm-001): "When this Item is Revealed, you get +1 Buy, +1
  // Card, +1 Explore, and +20 Gold during this turn. Remove this Item from
  // the game." Resolves on TAKE exactly like the official MA-071 Hidden
  // Treasure (the shared gainGoldAndBuyThenRemove branch: +gold/+buy at
  // take, +1 Card drawn, +1 Explore).
  // Scaling (Manny, 2026-11-25): the SAME mansion rule as bfmm-001 —
  // floor(deckSize/10) copies. Both crates' counts are computed on the deck
  // BEFORE any custom copies join, so neither inflates the other's count.
  {
    id: 'bfmm-002',
    name: 'Item Crate',
    type: 'item',
    set: 'custom',
    text: 'When this Item is Revealed, you get +1 Buy, +1 Card, +1 Explore, and +20 Gold during this turn. Remove this Item from the game.',
    copies: 1,
    mansion: true,
    mansionScaleDivisor: 10,
    itemEffects: [{ kind: 'gainGoldAndBuyThenRemove', gold: 20, buys: 1, cards: 1, explores: 1 }],
  },
  // ── Fan mansion event: BFMM-003 Viral Gas Cloud (prints MA-094) ───────
  // Manny's card print (JP 2025 promo): "When this Event is Revealed, Remove
  // it from the Game. The Exploring Character takes 10 Damage for each Action
  // in their Play Area."
  // The printed code MA-094 collides with the OFFICIAL Mercenaries card Los
  // Ganados (Pitchfork), so the id continues the bfmm-### fan-mansion family
  // (bfmm-001 / bfmm-002 Item Crate). Mechanically it is Rock Trap (ma-057o)
  // without the Outbreak scenario: the explore trap branch keys on the id and
  // `outbreakTrapDamage` returns 10 x Action cards in the Play Area.
  {
    id: 'bfmm-003',
    name: 'Viral Gas Cloud',
    type: 'event',
    set: 'custom',
    text: 'When this Event is Revealed, Remove it from the Game. The Exploring Character takes 10 Damage for each Action in their Play Area.',
    copies: 1,
    mansion: true,
  },
  // ── Custom item: CIT-001 Storage Box (fan design) ─────────────────────
  // "Move any number of cards from your hand into storage and shuffle it.
  //  You may Draw from storage instead of your inventory on your next turn.
  //  Trash once used; if storage has 15 or more cards add 1 Rocket Launcher
  //  to the bottom of it."
  // Storage is a SHARED face-down deck between players (it starts empty).
  // Ordering (Manny): move the chosen cards first, check the count (>= 15),
  // THEN shuffle, and only then add the Rocket Launcher (we-008) to the
  // bottom. The end-of-turn refill (the draw that builds next turn's hand)
  // raises the storage/inventory allocation prompt for this seat.
  // A market card (prints a cost) -> `pilesForScenario` gives it a
  // `custom-CIT-001` Resource Area pile; it is NOT a mansion card.
  {
    id: 'CIT-001',
    name: 'Storage Box',
    type: 'item',
    set: 'custom',
    text: 'Move any number of cards from your hand into storage and shuffle it. You may Draw from storage instead of your inventory on your next turn. Trash once used. If storage has 15 or more cards, add 1 Rocket Launcher to the bottom of it.',
    copies: 5,
    cost: 30,
    dependencies: ['we-008'],
    itemEffects: [{ kind: 'storageBox' }],
  },
  // ── Custom item: CIT-002 Lockpick (fan design) ────────────────────────
  // Manny's card print: ITEM, cost 40, "trash on use", "+1 explore".
  // Ruling (Manny): the printed "trash on use" is OVERRIDDEN — after use
  // the card returns to its Resource Area pile instead of being trashed.
  // The printed footer code is ignored: this is the next CIT item after
  // CIT-001 Storage Box.
  // No new ItemEffect kind is needed: `bonuses: { explores: 1 }` is applied
  // by withBonusesAndDraws when the item is played, and playItem returns
  // any played item that has a home pile to the BOTTOM of that pile.
  // `pilesForScenario` gives this costed, non-mansion custom its own
  // `custom-CIT-002` pile, so the return-to-pile path is automatic.
  // It is NOT a mansion card.
  // Art: CARD-ART/CIT-002.webp is the full-card scan (Manny's DeviantArt
  // download), normalized like CW-037: 320 px wide, 256-colour indexed
  // palette, optimized PNG.
  {
    id: 'CIT-002',
    name: 'Lockpick',
    type: 'item',
    set: 'custom',
    text: '+1 Explore. Return this card to the Resource Area.',
    copies: 5,
    cost: 40,
    bonuses: { explores: 1 },
  },
  // ── Custom item: CIT-003 Enhanced Ammo (fan design) ──────────────────
  // Print: ITEM, 50 Gold, "trash on use", "Choose one weapon, that weapon
  // deals double damage this turn." (printed footer code WE-011; the CIT
  // prefix continues the fan item family like CIT-002 Lockpick).
  // A room-menu selection adds a stack of 5 to the Resource Area: the
  // costed, non-mansion custom automatically gets its own `custom-CIT-003`
  // pile in pilesForScenario, and `copies: 5` builds the stack.
  // On play the player is prompted to choose one Weapon they have (hand or
  // Play Area). The chosen weapon's printed Damage is added again this turn
  // via weaponDamageBonusById — the same "this weapon deals double Damage
  // this turn" modelling as Jim Chapman L1's coin flip — and the per-turn
  // bonus clears at the start of the seat's next turn. The printed "trash
  // on use" follows the Manny ruling: a trashed card returns to its home
  // Resource Area pile (playItem handles the return) rather than leaving
  // the game.
  {
    id: 'CIT-003',
    name: 'Enhanced Ammo',
    type: 'item',
    set: 'custom',
    printedCode: 'WE-011',
    text: 'Choose one weapon, that weapon deals double damage this turn. Trash on use.',
    copies: 5,
    cost: 50,
    itemEffects: [{ kind: 'doubleWeaponDamageThisTurn' }],
  },
];

/**
 * The twelve fan "Mansion Event" cards, CE-001 .. CE-012. They are ordinary
 * custom cards (reachable through the Custom Cards picker) UNLESS the room's CE
 * mode is on: `setup` then picks a random subset for the Mansion deck and they
 * are excluded from the picker-driven `customMansion` pass, so the mode is the
 * single switch that decides how many of them appear.
 */
export const CE_CARD_IDS: readonly string[] = [
  'ce-001', 'ce-002', 'ce-003', 'ce-004', 'ce-005', 'ce-006',
  'ce-007', 'ce-008', 'ce-009', 'ce-010', 'ce-011', 'ce-012',
];

