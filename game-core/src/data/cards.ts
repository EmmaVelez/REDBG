import type { CardDef, CardBonuses, MercenaryDifficulty } from '../types';
import { ALLIANCE_CARDS } from './alliance';
import { OUTBREAK_CARDS } from './outbreak';
import { MERCENARIES_CARDS } from './mercenaries';
import { NIGHTMARE_CARDS } from './nightmare';
import { CUSTOM_CARDS, CE_CARD_IDS } from './custom';
import { BACK_FOR_MORE_CARDS } from './backForMore';
import { B4M_SCENARIOS, B4M_SCENARIO_IDS, b4mResourcePiles, b4mScenario } from './backForMoreScenarios';
import type { B4mScenarioDef } from './backForMoreScenarios';

export const PREMIER_CARDS: ReadonlyArray<CardDef> = [
  // Characters
  { id: 'ch-001', name: 'Albert Wesker', type: 'character', set: 'premier', text: 'When Wesker attacks a Character or Explores, +20 Gold that turn.', copies: 1, level1At: 2, level2At: 9, maxHp: 100, levels: [{ level: 1, text: 'When Wesker attacks a Character or Explores, +20 Gold that turn.' }, { level: 2, text: 'During your turn choose a Player; that Player gets +1 Explore and must Explore at least once on their next turn.' }], abilities: [{ kind: 'exploreGoldBonus', amount: 20, level: 1 }, { kind: 'forceExploreOtherPlayer', level: 2 }] },
  { id: 'ch-002', name: 'Leon S. Kennedy', type: 'character', set: 'premier', text: 'All your Pistol weapons get -10 Ammo Requirement.', copies: 1, level1At: 2, level2At: 6, maxHp: 80, levels: [{ level: 1, text: 'All your Pistol weapons get -10 Ammo Requirement.' }, { level: 2, text: 'All your Pistol weapons can be used twice per turn.' }], abilities: [{ kind: 'ammoReqReduction', tag: 'pistol', amount: 10, level: 1 }, { kind: 'pistolsTwicePerTurn', level: 2 }] },
  { id: 'ch-003', name: 'Claire Redfield', type: 'character', set: 'premier', text: 'Your Ammunition cards give +10 Ammo (extra).', copies: 1, level1At: 2, level2At: 6, maxHp: 70, levels: [{ level: 1, text: 'Your Ammunition cards give +10 Ammo (extra).' }, { level: 2, text: 'Your Ammunition cards give +10 Gold (extra).' }], abilities: [{ kind: 'ammunitionBonus', ammoAmount: 10, goldAmount: 0, level: 1 }, { kind: 'ammunitionBonus', ammoAmount: 0, goldAmount: 10, level: 2 }] },
  { id: 'ch-004', name: 'Sheva Alomar', type: 'character', set: 'premier', text: 'During your turn, exchange 1 card in hand with the top card of your Inventory.', copies: 1, level1At: 2, level2At: 4, maxHp: 80, levels: [{ level: 1, text: 'During your turn, exchange 1 card in hand with the top card of your Inventory.' }, { level: 2, text: 'All your Rifle weapons get -20 Ammo Requirement.' }], abilities: [{ kind: 'exchangeHandWithInventoryTop', level: 1 }, { kind: 'ammoReqReduction', tag: 'rifle', amount: 20, level: 2 }] },
  { id: 'ch-005', name: 'Barry Burton', type: 'character', set: 'premier', text: 'When attacking/exploring, one of Barry\'s weapons gets +5 damage for the turn.', copies: 1, level1At: 2, level2At: 7, maxHp: 90, levels: [{ level: 1, text: 'When attacking/exploring, one of Barry\'s weapons gets +5 damage for the turn.' }, { level: 2, text: 'All Magnum weapons get +20 damage.' }], abilities: [{ kind: 'plusDamageThisTurn', amount: 5, level: 1 }, { kind: 'weaponTagPlusDamage', tag: 'magnum', amount: 20, level: 2 }] },
  { id: 'ch-006', name: 'Ada Wong', type: 'character', set: 'premier', text: 'Reveal top of Mansion without engaging/effect.', copies: 1, level1At: 4, level2At: 8, maxHp: 80, levels: [{ level: 1, text: 'Reveal top of Mansion without engaging/effect.' }, { level: 2, text: 'Exchange your Buy for an additional Action.' }], abilities: [{ kind: 'revealMansionTopNoEffect', level: 1 }, { kind: 'exchangeBuyForAction', level: 2 }] },
  { id: 'ch-007', name: 'Jack Krauser', type: 'character', set: 'premier', text: 'At beginning of your turn, may gain 1 Knife weapon.', copies: 1, level1At: 1, level2At: 7, maxHp: 80, levels: [{ level: 1, text: 'At beginning of your turn, may gain 1 Knife weapon.' }, { level: 2, text: 'All your Knife weapons get +5 Damage.' }], abilities: [{ kind: 'gainKnifeAtTurnStart', level: 1 }, { kind: 'weaponTagPlusDamage', tag: 'knife', amount: 5, level: 2 }] },
  { id: 'ch-008', name: 'Chris Redfield', type: 'character', set: 'premier', text: 'Chris cannot be healed and cannot attach non-Infected cards.', copies: 1, level1At: 0, level2At: 4, maxHp: 120, levels: [{ level: 1, text: 'Chris cannot be healed and cannot attach non-Infected cards.' }, { level: 2, text: '1 Weapon Chris uses gets +5 damage for each Infected he is fighting.' }], abilities: [{ kind: 'noHealingNoNonInfectedAttach', level: 1 }, { kind: 'weaponPlusDamagePerInfectedFought', amount: 5, level: 2 }] },
  { id: 'ch-009', name: 'Jill Valentine', type: 'character', set: 'premier', text: 'All your Explosive weapons get +5 damage.', copies: 1, level1At: 5, level2At: 8, maxHp: 80, levels: [{ level: 1, text: 'All your Explosive weapons get +5 damage.' }, { level: 2, text: 'Your Explosive weapons go to discard instead of being trashed.' }], abilities: [{ kind: 'explosivesPlusDamage', amount: 5, level: 1 }, { kind: 'explosivesGoToDiscardInsteadOfTrash', level: 2 }] },
  { id: 'pr-001', name: 'Chris Redfield (Promo)', type: 'character', set: 'promo', text: 'Reduce the Damage Infected deal to Chris by 10.', copies: 1, level1At: 4, level2At: 8, maxHp: 90, levels: [{ level: 1, text: 'Reduce the Damage Infected deal to Chris by 10.' }, { level: 2, text: 'Reduce the Damage Weapons deal to Chris by 10. Additionally, Chris gets +1 Explore at the beginning of the Turn.' }], abilities: [{ kind: 'infectedDamageReduction', amount: 10, level: 1 }, { kind: 'weaponDamageReduction', amount: 10, level: 2 }, { kind: 'extraExploreAtTurnStart', level: 2 }] },
  { id: 'pr-002', name: 'Jill Valentine (Promo)', type: 'character', set: 'promo', text: 'At the beginning of your Turn, you can Skip your current Turn and Discard your Hand. At the beginning of your next Turn, you get +5 Cards, +1 Buy, +1 Action, and +1 Explore.', copies: 1, level1At: 8, level2At: undefined, maxHp: 80, levels: [{ level: 1, text: 'At the beginning of your Turn, you can Skip your current Turn and Discard your Hand. At the beginning of your next Turn, you get +5 Cards, +1 Buy, +1 Action, and +1 Explore.' }], abilities: [{ kind: 'skipTurnForSuperNextTurn', level: 1 }] },
  { id: 'pr-009', name: 'Rebecca Chambers (Nurse)', type: 'character', set: 'promo', text: 'At the beginning of your turn, you can select another Player and they get +1 card. If they do, you can have a Player get +1 card.', copies: 1, level1At: 1, level2At: 4, maxHp: 70, levels: [{ level: 1, text: 'At the beginning of your turn, you can select another Player and they get +1 card. If they do, you can have a Player get +1 card.' }, { level: 2, text: 'During your turn, while Rebecca is Exploring, Rebecca deals an additional 10 Damage for each Player with more than 5 cards in their Hand.' }], abilities: [{ kind: 'giveOneCardToPlayerThenMaybeAnother', level: 1 }, { kind: 'exploreDamagePerPlayerWithBigHand', amount: 10, threshold: 5, level: 2 }] },
  // --- JP 2025 promo characters PR-003..PR-008 (scans transcribed 2026-11-23) ---
  { id: 'pr-003', name: 'George Hamilton', type: 'character', set: 'promo', text: 'L1: During your turn, you can Trash a card with "Herb" in its name from your Hand. If it was a "Green Herb", you get +1 Action this turn. If it was a "Red Herb", you get +1 Explore this turn. L2: At the beginning of your turn, you can Reveal X cards with "Herb" in its name from your Hand. In that case, you get +X cards.', copies: 1, level1At: 2, level2At: 6, maxHp: 80, levels: [{ level: 1, text: 'During your turn, you can Trash a card with "Herb" in its name from your Hand. If it was a "Green Herb", you get +1 Action this turn. If it was a "Red Herb", you get +1 Explore this turn.' }, { level: 2, text: 'At the beginning of your turn, you can Reveal X cards with "Herb" in its name from your Hand. In that case, you get +X cards.' }], abilities: [{ kind: 'herbTrashForActionOrExplore', level: 1 }, { kind: 'revealHerbsForCards', level: 2 }] },
  { id: 'pr-005', name: 'Albert Wesker', type: 'character', set: 'promo', text: 'L1: During your turn, if Albert\'s Maximum Health is 80 or less, you can get +1 card. L2: During your turn, if Albert\'s Maximum Health is 60 or less, you can get +1 Explore.', copies: 1, level1At: 2, level2At: 6, maxHp: 100, levels: [{ level: 1, text: 'During your turn, if Albert\'s Maximum Health is 80 or less, you can get +1 card.' }, { level: 2, text: 'During your turn, if Albert\'s Maximum Health is 60 or less, you can get +1 Explore.' }], abilities: [{ kind: 'drawOncePerTurnIfMaxHpAtMost', hpThreshold: 80, level: 1 }, { kind: 'exploreOncePerTurnIfMaxHpAtMost', hpThreshold: 60, level: 2 }] },
  { id: 'pr-008', name: 'Cindy Lennox', type: 'character', set: 'promo', text: 'L1: When you Gain a card with "Herb" in its name, you get +1 Buy during this turn. L2: At the beginning of your turn, if Cindy is at full Health, Cindy deals an additional 20 Damage during this turn.', copies: 1, level1At: 1, level2At: 5, maxHp: 70, levels: [{ level: 1, text: 'When you Gain a card with "Herb" in its name, you get +1 Buy during this turn.' }, { level: 2, text: 'At the beginning of your turn, if Cindy is at full Health, Cindy deals an additional 20 Damage during this turn.' }], abilities: [{ kind: 'buyOnHerbGain', level: 1 }, { kind: 'fullHpDamageBonusAtTurnStart', amount: 20, level: 2 }] },
  { id: 'pr-004', name: 'Jim Chapman', type: 'character', set: 'promo', text: 'L1: When Jim Explores, you can flip a coin. If heads, this weapon Jim is using deals double Damage this turn. If tails, Jim takes 10 Damage. L2: During your turn, when an Infected is revealed, you can Gain 2 "Ammo x10". In that case, move all revealed Infected to the bottom of the Mansion.', copies: 1, level1At: 3, level2At: 7, maxHp: 70, levels: [{ level: 1, text: 'When Jim Explores, you can flip a coin. If heads, this weapon Jim is using deals double Damage this turn. If tails, Jim takes 10 Damage.' }, { level: 2, text: 'During your turn, when an Infected is revealed, you can Gain 2 "Ammo x10". In that case, move all revealed Infected to the bottom of the Mansion.' }], abilities: [{ kind: 'coinFlipOnExplore', amount: 10, level: 1 }, { kind: 'onInfectedRevealedAmmoBottom', ammo: 2, level: 2 }] },
  { id: 'pr-006', name: 'Yoko Suzuki', type: 'character', set: 'promo', text: 'L1: During your turn, you can attach a card from your Hand to Yoko, face down. In that case, if another card was already attached to Yoko due to this effect, move that card to your Hand. L2: When Yoko\'s Health would be reduced to 0 or less, you can reduce her maximum Health by 20 then Heal her to full Health instead.', copies: 1, level1At: 3, level2At: 4, maxHp: 70, levels: [{ level: 1, text: 'During your turn, you can attach a card from your Hand to Yoko, face down. In that case, if another card was already attached to Yoko due to this effect, move that card to your Hand.' }, { level: 2, text: 'When Yoko\'s Health would be reduced to 0 or less, you can reduce her maximum Health by 20 then Heal her to full Health instead.' }], abilities: [{ kind: 'attachCardFaceDownToCharacter', level: 1 }, { kind: 'lethalReduceMaxHpHealFull', amount: 20, level: 2 }] },
  { id: 'pr-007', name: 'Alyssa Ashcroft', type: 'character', set: 'promo', text: 'L1: When Alyssa Explores, if she is only using 1 Weapon, you can pay 20 Ammo. In that case, that Weapon gets +10 Damage during this turn. L2: During your turn, you can name a card type. In that case, Reveal the top card of your Inventory. If the Revealed card was the named type, draw it and you get +1 Explore during this turn.', copies: 1, level1At: 2, level2At: 5, maxHp: 80, levels: [{ level: 1, text: 'When Alyssa Explores, if she is only using 1 Weapon, you can pay 20 Ammo. In that case, that Weapon gets +10 Damage during this turn.' }, { level: 2, text: 'During your turn, you can name a card type. In that case, Reveal the top card of your Inventory. If the Revealed card was the named type, draw it and you get +1 Explore during this turn.' }], abilities: [{ kind: 'payAmmoSingleWeaponExploreBonus', ammoCost: 20, amount: 10, level: 1 }, { kind: 'nameTypeRevealInventoryTop', level: 2 }] },
  { id: 'pr-010', name: 'HUNK', type: 'character', set: 'promo', text: 'At the beginning of your turn, you can Reveal your Hand. If you Revealed 2 or more different card types this way, Hunk deals an additional 10 Damage during this turn.', copies: 1, level1At: 2, level2At: 5, maxHp: 90, levels: [{ level: 1, text: 'At the beginning of your turn, you can Reveal your Hand. If you Revealed 2 or more different card types this way, Hunk deals an additional 10 Damage during this turn.' }, { level: 2, text: 'During your turn, while Hunk is Exploring, Hunk deals an additional 20 Damage if you have 4 or more Actions in your Play Area.' }], abilities: [{ kind: 'revealHandForDamageIfTwoTypes', amount: 10, level: 1 }, { kind: 'exploreBonusIfActionsInPlayArea', amount: 20, minActions: 4, level: 2 }] },
  { id: 'ch-010', name: 'Rebecca Chambers', type: 'character', set: 'premier', text: 'Cards you trash via effects may go to other players\' discard piles instead.', copies: 1, level1At: 2, level2At: 4, maxHp: 70, levels: [{ level: 1, text: 'Cards you trash via effects may go to other players\' discard piles instead.' }, { level: 2, text: 'You may trash cards from hand whenever you please.' }], abilities: [{ kind: 'trashRedirectToPlayerDiscard', level: 1 }, { kind: 'trashFromHandAtWill', level: 2 }] },

  // Weapons
  { id: 'we-001', name: 'Grenade', type: 'weapon', set: 'premier', text: 'No ammo. Deals 15 damage. Trashed after use.', weaponType: 'explosive', copies: 5, cost: 40, ammoReq: 0, damage: 15, weaponTags: ['explosive'], weaponEffects: [{ kind: 'trashAfterUse' }] },
  { id: 'we-002', name: 'Longbow', type: 'weapon', set: 'premier', text: 'No ammo. Deals 25 damage.', weaponType: 'bow', copies: 5, cost: 110, ammoReq: 0, damage: 25, weaponTags: ['gun'] },
  { id: 'we-003', name: 'Submission', type: 'weapon', set: 'premier', text: 'Melee. +5 damage if you have 80 or more Health.', copies: 5, cost: 20, ammoReq: 0, damage: 5, weaponTags: ['melee'], weaponEffects: [{ kind: 'plusDamageIfSelfHpAtLeast', hp: 80, amount: 5 }] },
  { id: 'we-004', name: 'Combat Knife', type: 'weapon', set: 'premier', text: 'Free, no ammo. Deals 5 damage.', weaponType: 'knife', copies: 11, cost: 0, ammoReq: 0, damage: 5, weaponTags: ['melee', 'knife'] },
  { id: 'we-005', name: 'Survival Knife', type: 'weapon', set: 'premier', text: 'This Weapon gets +5 Damage for every other "Knife" Weapon used this turn.', copies: 1, cost: 50, ammoReq: 0, damage: 10, weaponTags: ['melee', 'knife'], weaponEffects: [{ kind: 'plusDamagePerKnifeUsed', amount: 5 }] },
  { id: 'we-006', name: 'Six Shooter', type: 'weapon', set: 'premier', text: 'Requires 50 ammo. Deals 50 damage.', copies: 5, cost: 90, ammoReq: 50, damage: 50, weaponTags: ['gun', 'magnum'] },
  // Gatling Gun: X-ammo weapon â€” the player allocates how much of the turn's
  // Ammo to spend on it, and that amount IS its damage (see `xAmmo`).
  { id: 'we-007', name: 'Gatling Gun', type: 'weapon', set: 'premier', text: 'Requires X ammo, deals X damage: X is how much Ammo you allocate to it.', copies: 1, ammoReq: 0, damage: 0, weaponTags: ['gun', 'machineGun'], xAmmo: true },
  { id: 'we-008', name: 'Rocket Launcher', type: 'weapon', set: 'premier', text: 'Deals 100 damage. Instantly defeats any Infected.', copies: 1, ammoReq: 0, damage: 100, weaponTags: ['explosive'], weaponEffects: [{ kind: 'instantKillAtOrBelowHp', hp: 90 }] },
  { id: 'we-009', name: 'Handgun', type: 'weapon', set: 'premier', text: 'Requires 20 ammo. Deals 10 damage.', weaponType: 'handgun', copies: 9, cost: 20, ammoReq: 20, damage: 10, weaponTags: ['gun', 'pistol'] },
  { id: 'we-010', name: 'Burst-Fire Handgun', type: 'weapon', set: 'premier', text: '+20 damage when used alongside another Weapon in the same Explore.', copies: 1, cost: 60, ammoReq: 30, damage: 20, weaponTags: ['gun', 'pistol'], weaponEffects: [{ kind: 'plusDamagePerExtraWeapon', amount: 20 }] },
  { id: 'we-011', name: 'Assault Machine Gun', type: 'weapon', set: 'premier', text: 'Requires 40 ammo. Deals 20 damage.', weaponType: 'machinegun', copies: 4, cost: 30, ammoReq: 40, damage: 20, weaponTags: ['gun', 'machineGun'] },
  { id: 'we-012', name: 'Full-Bore Machine Gun', type: 'weapon', set: 'premier', text: '+30 damage if you have more than 100 Ammo this turn.', copies: 1, cost: 100, ammoReq: 70, damage: 40, weaponTags: ['gun', 'machineGun'], weaponEffects: [{ kind: 'plusDamageIfAmmoAbove', threshold: 100, amount: 30 }] },
  { id: 'we-013', name: 'Pump-Action Shotgun', type: 'weapon', set: 'premier', text: 'Grants +1 Explore.', copies: 4, cost: 40, ammoReq: 40, damage: 25, weaponTags: ['gun', 'shotgun'], weaponEffects: [{ kind: 'grantExplores', amount: 1 }] },
  { id: 'we-014', name: 'Automatic Shotgun', type: 'weapon', set: 'premier', text: 'Instantly defeats any Infected with 40 or less Health. +1 Explore.', copies: 1, cost: 80, ammoReq: 80, damage: 50, weaponTags: ['gun', 'shotgun'], weaponEffects: [{ kind: 'instantKillAtOrBelowHp', hp: 40 }, { kind: 'grantExplores', amount: 1 }] },
  { id: 'we-015', name: 'Bolt-Action Rifle', type: 'weapon', set: 'premier', text: 'Reveal top card of your Inventory: if its Gold cost is 40 or more, +30 damage.', copies: 4, cost: 50, ammoReq: 50, damage: 20, weaponTags: ['gun', 'rifle'], weaponEffects: [{ kind: 'revealTopOfInventoryCostGate', threshold: 40, amount: 30 }] },
  { id: 'we-016', name: 'Semi-Automatic Rifle', type: 'weapon', set: 'premier', text: '+10 damage for every Action card played this turn.', copies: 1, cost: 90, ammoReq: 70, damage: 30, weaponTags: ['gun', 'rifle'], weaponEffects: [{ kind: 'plusDamagePerActionPlayedThisTurn', amount: 10 }] },

  // Ammunition
  { id: 'am-001', name: 'Ammo x10', type: 'ammunition', set: 'premier', text: 'Grants +10 Ammo and +10 Gold for the turn.', copies: 28, cost: 0, bonuses: { ammo: 10, gold: 10 } },
  { id: 'am-002', name: 'Ammo x20', type: 'ammunition', set: 'premier', text: 'Grants +20 Ammo and +20 Gold for the turn.', copies: 15, cost: 30, bonuses: { ammo: 20, gold: 20 } },
  { id: 'am-003', name: 'Ammo x30', type: 'ammunition', set: 'premier', text: 'Grants +30 Ammo and +30 Gold for the turn.', copies: 15, cost: 60, bonuses: { ammo: 30, gold: 30 } },

  // Actions
  { id: 'ac-001', name: 'Mansion Foyer', type: 'action', set: 'premier', text: '+2 Cards.', copies: 10, cost: 30, bonuses: { cards: 2 } },
  { id: 'ac-002', name: 'Deadly Aim', type: 'action', set: 'premier', text: 'All your Weapons get +10 damage this turn.', copies: 5, cost: 50, bonuses: { ammo: 20 }, actionEffects: [{ kind: 'allWeaponsPlusDamageThisTurn', amount: 10 }] },
  { id: 'ac-003', name: 'Shattered Memories', type: 'action', set: 'premier', text: 'Trash up to 2 cards from your discard pile.', copies: 5, cost: 20, actionEffects: [{ kind: 'trashUpToTwoFromDiscard' }] },
  { id: 'ac-004', name: 'Escape from the Dead City', type: 'action', set: 'premier', text: '+1 Card, +2 Actions.', copies: 10, cost: 70, bonuses: { cards: 1, actions: 2 } },
  { id: 'ac-005', name: 'Reload', type: 'action', set: 'premier', text: 'Move 1 Weapon from your discard pile to your hand.', copies: 5, cost: 50, bonuses: { actions: 2, ammo: 20 }, actionEffects: [{ kind: 'recoverWeaponFromDiscardToHand' }] },
  { id: 'ac-006', name: 'The Merchant', type: 'action', set: 'premier', text: '+1 Buy, +1 Card, +20 Gold.', copies: 6, cost: 50, bonuses: { buys: 1, cards: 1, gold: 20 } },
  { id: 'ac-007', name: 'Umbrella Corporation', type: 'action', set: 'premier', text: 'Move 1 card from your hand to the top of your Inventory.', copies: 5, cost: 50, bonuses: { actions: 1, cards: 2 }, actionEffects: [{ kind: 'moveHandCardToTopOfInventory' }] },
  { id: 'ac-008', name: 'Back to Back', type: 'action', set: 'premier', text: 'Discard from hand to lower the damage of 1 opposing weapon by 20 (Versus only; no-op in Story).', copies: 5, cost: 40, bonuses: { actions: 1, gold: 10 }, actionEffects: [{ kind: 'negateWeaponCost40OrLessFromHand' }] },
  { id: 'ac-009', name: 'Item Management', type: 'action', set: 'premier', text: 'Trash 1 Ammo card from hand to gain an Ammo card worth at least 30 Gold more.', copies: 5, cost: 30, actionEffects: [{ kind: 'upgradeAmmoBy30Gold' }] },
  { id: 'ac-010', name: 'Ominous Battle', type: 'action', set: 'premier', text: 'Trash 1 card from your hand.', copies: 5, cost: 60, bonuses: { cards: 3, gold: 10 }, actionEffects: [{ kind: 'trashHandCard' }] },
  { id: 'ac-011', name: 'Master of Unlocking', type: 'action', set: 'premier', text: 'All other players reveal top card of their Inventory; you may take each revealed Weapon.', copies: 3, cost: 30, bonuses: { actions: 1 }, actionEffects: [{ kind: 'stealRevealedWeaponsFromOpponentsTopCards' }] },
  { id: 'ac-012', name: 'Struggle for Survival', type: 'action', set: 'premier', text: 'May discard from hand to set the damage of 1 Weapon (cost 40 or less) being used to 0.', copies: 5, cost: 30, bonuses: { actions: 1, explores: 1 }, actionEffects: [{ kind: 'negateWeaponCost40OrLessFromHand' }] },

  // Items
  { id: 'it-001', name: 'Green Herb', type: 'item', set: 'premier', text: 'Trash: heal 20, or trash with another Green Herb to heal 60.', copies: 6, cost: 20, itemEffects: [{ kind: 'healFixed20OrTrashWithSecondFor60' }] },
  { id: 'it-002', name: 'Yellow Herb', type: 'item', set: 'premier', text: 'Gain: attach to this character, +10 max Health. Heal 10 at the start of your next Turn.', copies: 3, itemEffects: [{ kind: 'plusMaxHp', amount: 10 }] },
  { id: 'it-003', name: 'First Aid Spray', type: 'item', set: 'premier', text: 'Heal your Character to full Health.', copies: 5, cost: 60, itemEffects: [{ kind: 'healToFull' }] },

  // Infected
  { id: 'ma-001', name: 'Majini', type: 'infected', set: 'premier', text: 'No effect.', copies: 3, hp: 20, attack: 10, decorations: 1 },
  { id: 'ma-002', name: 'Zombie (Male)', type: 'infected', set: 'premier', text: 'No effect.', copies: 2, hp: 20, attack: 10, decorations: 1 },
  { id: 'ma-003', name: 'Zombie (Female)', type: 'infected', set: 'premier', text: 'On defeat: choose a player; they can\'t play Actions next turn.', copies: 2, hp: 15, attack: 10, decorations: 1, infectedEffects: [{ kind: 'noActionsNextTurnOfAPlayerOnDefeat' }] },
  { id: 'ma-004', name: 'Zombie Butcher', type: 'infected', set: 'premier', text: 'No effect.', copies: 3, hp: 25, attack: 20, decorations: 2 },
  { id: 'ma-005', name: 'Bui Kichwa', type: 'infected', set: 'premier', text: 'No effect.', copies: 3, hp: 10, attack: 10, decorations: 1 },
  { id: 'ma-006', name: 'Licker', type: 'infected', set: 'premier', text: 'No effect.', copies: 3, hp: 40, attack: 30, decorations: 3 },
  { id: 'ma-007', name: 'Nemesis (T-Type)', type: 'infected', set: 'premier', text: 'No effect.', copies: 1, hp: 60, attack: 50, decorations: 5 },
  { id: 'ma-008', name: 'Hunter', type: 'infected', set: 'premier', text: 'No effect.', copies: 2, hp: 25, attack: 20, decorations: 2 },
  { id: 'ma-009', name: 'Mimicry Marcus', type: 'infected', set: 'premier', text: 'No effect.', copies: 2, hp: 30, attack: 25, decorations: 2 },
  { id: 'ma-010', name: 'Uroboros Aheri', type: 'infected', set: 'premier', text: 'If not defeated, shuffle back into the Mansion.', copies: 1, hp: 90, attack: 70, decorations: 8, infectedEffects: [{ kind: 'shuffleBackIfNotDefeated' }] },
  { id: 'ma-011', name: 'Dr. Salvador', type: 'infected', set: 'premier', text: 'No effect.', copies: 3, hp: 40, attack: 35, decorations: 3 },
  { id: 'ma-014', name: 'Gatling Gun Majini', type: 'infected', set: 'premier', text: '+5 damage per full increment of 10 Ammo the attacker has.', copies: 3, hp: 40, attack: 30, decorations: 3, infectedEffects: [{ kind: 'plusDamagePerFull10AmmoOfAttacker', amount: 5 }] },
  { id: 'ma-015', name: 'Cerberus', type: 'infected', set: 'premier', text: 'No effect.', copies: 3, hp: 25, attack: 10, decorations: 2 },
  { id: 'ma-016', name: 'El Gigante', type: 'infected', set: 'premier', text: 'No effect.', copies: 1, hp: 70, attack: 60, decorations: 6 },
  { id: 'ma-017', name: 'Executioner', type: 'infected', set: 'premier', text: 'On defeat: choose a player; they skip their next turn.', copies: 1, hp: 30, attack: 25, decorations: 3, infectedEffects: [{ kind: 'skipNextTurnOfAPlayerOnDefeat' }] },
  // Tokens
  { id: 'ma-012', name: 'Rocket Launcher Case', type: 'token', set: 'premier', text: 'Gain the Rocket Launcher weapon. Trash this token.', copies: 1, tokenEffects: [{ kind: 'gainWeaponAndTrashToken', weaponCardId: 'we-008' }] },
  { id: 'ma-013', name: 'Gatling Gun Case', type: 'token', set: 'premier', text: 'Gain the Gatling Gun weapon. Trash this token.', copies: 1, tokenEffects: [{ kind: 'gainWeaponAndTrashToken', weaponCardId: 'we-007' }] },
  // Mercenary Mode Bonus cards (Premier). These are Mansion-only Events: they
  // resolve on reveal, are never dealt into the market, and only appear when a
  // Mercenary Mode Mansion is built.
  { id: 'ma-018', name: 'Time Bonus +1', type: 'event', set: 'premier', text: 'When this Bonus is Gained, Players gain 1 extra turn. Remove this card from the Game afterwards instead.', copies: 1, mansion: true },
  { id: 'ma-019', name: 'Time Bonus +2', type: 'event', set: 'premier', text: 'When this Bonus is Gained, Players gain 2 extra turns. Remove this card from the Game afterwards instead.', copies: 1, mansion: true },
  { id: 'ma-020', name: 'Time Bonus +3', type: 'event', set: 'premier', text: 'When this Bonus is Gained, Players gain 3 extra turns. Remove this card from the Game afterwards instead.', copies: 1, mansion: true },
  { id: 'ma-021', name: 'Combo Bonus', type: 'event', set: 'premier', text: 'When this Bonus is Gained, add this card to your Team\'s Combo Pile instead. When you count the Decorations, you get +1 Decoration to each Infected in your Team\'s Combo Pile.', copies: 2, mansion: true }
];

export const FIRST_TIMER_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  { pileId: 'am10', cardIds: ['am-001'] },
  { pileId: 'am20', cardIds: ['am-002'] },
  { pileId: 'am30', cardIds: ['am-003'] },
  { pileId: 'hg', cardIds: ['we-009', 'we-010'] },
  { pileId: 'kn', cardIds: ['we-004', 'we-005'] },
  { pileId: 'herb', cardIds: ['it-001'] },
  { pileId: 'umb', cardIds: ['ac-007'] },
  { pileId: 'foyer', cardIds: ['ac-001'] },
  { pileId: 'escape', cardIds: ['ac-004'] },
  { pileId: 'aim', cardIds: ['ac-002'] },
  { pileId: 'smt', cardIds: ['ac-003'] },
  { pileId: 'merc', cardIds: ['ac-006'] },
  { pileId: 'reload', cardIds: ['ac-005'] },
  { pileId: 'grn', cardIds: ['we-001'] },
  { pileId: 'six', cardIds: ['we-006'] },
  { pileId: 'sh', cardIds: ['we-013', 'we-014'] },
  { pileId: 'rf', cardIds: ['we-015', 'we-016'] },
  { pileId: 'mg', cardIds: ['we-011', 'we-012'] }
];

/**
 * Classic Horror (rulebook p.8 "Additional Story Mode Options"): the base-game
 * scenario â€” Basic Resources plus Umbrella Corp, Mansion Foyer, Deadly Aim,
 * Shattered Memories, Reload, Item Management, First Aid Spray, Longbow,
 * Grenade, Submission, and the combined shotgun/MG piles.
 */
export const CLASSIC_HORROR_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  { pileId: 'am10', cardIds: ['am-001'] },
  { pileId: 'am20', cardIds: ['am-002'] },
  { pileId: 'am30', cardIds: ['am-003'] },
  { pileId: 'hg', cardIds: ['we-009', 'we-010'] },
  { pileId: 'kn', cardIds: ['we-004', 'we-005'] },
  { pileId: 'herb', cardIds: ['it-001'] },
  { pileId: 'umb', cardIds: ['ac-007'] },
  { pileId: 'foyer', cardIds: ['ac-001'] },
  { pileId: 'aim', cardIds: ['ac-002'] },
  { pileId: 'smt', cardIds: ['ac-003'] },
  { pileId: 'reload', cardIds: ['ac-005'] },
  { pileId: 'itemmgmt', cardIds: ['ac-009'] },
  { pileId: 'spray', cardIds: ['it-003'] },
  { pileId: 'longbow', cardIds: ['we-002'] },
  { pileId: 'grn', cardIds: ['we-001'] },
  { pileId: 'sub', cardIds: ['we-003'] },
  { pileId: 'sh', cardIds: ['we-013', 'we-014'] },
  { pileId: 'mg', cardIds: ['we-011', 'we-012'] }
];

/**
 * Spy Games (rulebook p.8): 18 piles featuring Master of Unlocking (steal
 * revealed weapons) and Ominous Battle alongside the classic arsenal, with
 * Escape from the Dead City back in and the rifles out.
 */
export const SPY_GAMES_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  { pileId: 'am10', cardIds: ['am-001'] },
  { pileId: 'am20', cardIds: ['am-002'] },
  { pileId: 'am30', cardIds: ['am-003'] },
  { pileId: 'hg', cardIds: ['we-009', 'we-010'] },
  { pileId: 'kn', cardIds: ['we-004', 'we-005'] },
  { pileId: 'herb', cardIds: ['it-001'] },
  { pileId: 'umb', cardIds: ['ac-007'] },
  { pileId: 'omin', cardIds: ['ac-010'] },
  { pileId: 'escape', cardIds: ['ac-004'] },
  { pileId: 'mou', cardIds: ['ac-011'] },
  { pileId: 'itemmgmt', cardIds: ['ac-009'] },
  { pileId: 'aim', cardIds: ['ac-002'] },
  { pileId: 'spray', cardIds: ['it-003'] },
  { pileId: 'longbow', cardIds: ['we-002'] },
  { pileId: 'grn', cardIds: ['we-001'] },
  { pileId: 'six', cardIds: ['we-006'] },
  { pileId: 'sh', cardIds: ['we-013', 'we-014'] },
  { pileId: 'mg', cardIds: ['we-011', 'we-012'] }
];

/**
 * Whaddya Buyin? (rulebook p.8): The Merchant makes his stand â€” Merchant,
 * Ominous Battle, Reload, Deadly Aim, Escape from the Dead City, Master of
 * Unlocking, Submission, Grenade, Six Shooter, shotguns, MGs and rifles on
 * top of the 6 Basic piles.
 */
export const WHADDYA_BUYIN_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  { pileId: 'am10', cardIds: ['am-001'] },
  { pileId: 'am20', cardIds: ['am-002'] },
  { pileId: 'am30', cardIds: ['am-003'] },
  { pileId: 'hg', cardIds: ['we-009', 'we-010'] },
  { pileId: 'kn', cardIds: ['we-004', 'we-005'] },
  { pileId: 'herb', cardIds: ['it-001'] },
  { pileId: 'merc', cardIds: ['ac-006'] },
  { pileId: 'omin', cardIds: ['ac-010'] },
  { pileId: 'reload', cardIds: ['ac-005'] },
  { pileId: 'aim', cardIds: ['ac-002'] },
  { pileId: 'escape', cardIds: ['ac-004'] },
  { pileId: 'mou', cardIds: ['ac-011'] },
  { pileId: 'sub', cardIds: ['we-003'] },
  { pileId: 'grn', cardIds: ['we-001'] },
  { pileId: 'six', cardIds: ['we-006'] },
  { pileId: 'sh', cardIds: ['we-013', 'we-014'] },
  { pileId: 'mg', cardIds: ['we-011', 'we-012'] },
  { pileId: 'rf', cardIds: ['we-015', 'we-016'] }
];

/**
 * Battle Hardened Veteran (Scenario Booklet v2, Premier Story Mode): pure
 * survivor fare â€” Deadly Aim, Mansion Foyer, Reload, Shattered Memories, The
 * Merchant, Umbrella Corporation, with every major weapon except Grenades.
 */
export const BATTLE_HARDENED_VETERAN_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  { pileId: 'am10', cardIds: ['am-001'] },
  { pileId: 'am20', cardIds: ['am-002'] },
  { pileId: 'am30', cardIds: ['am-003'] },
  { pileId: 'hg', cardIds: ['we-009', 'we-010'] },
  { pileId: 'kn', cardIds: ['we-004', 'we-005'] },
  { pileId: 'herb', cardIds: ['it-001'] },
  { pileId: 'aim', cardIds: ['ac-002'] },
  { pileId: 'foyer', cardIds: ['ac-001'] },
  { pileId: 'reload', cardIds: ['ac-005'] },
  { pileId: 'smt', cardIds: ['ac-003'] },
  { pileId: 'merc', cardIds: ['ac-006'] },
  { pileId: 'umb', cardIds: ['ac-007'] },
  { pileId: 'mg', cardIds: ['we-011', 'we-012'] },
  { pileId: 'rf', cardIds: ['we-015', 'we-016'] },
  { pileId: 'longbow', cardIds: ['we-002'] },
  { pileId: 'sh', cardIds: ['we-013', 'we-014'] },
  { pileId: 'six', cardIds: ['we-006'] },
  { pileId: 'sub', cardIds: ['we-003'] }
];

/**
 * Premier Edition Mercenary Mode Resource Areas (Complete Scenario Booklet v2,
 * Mercenary Mode). All three add Basic Resources plus the Bonus-card Mansion
 * modifications. `pilesForScenario` returns these directly.
 */
const PREMIER_BASIC_RESOURCE_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  { pileId: 'am10', cardIds: ['am-001'] },
  { pileId: 'am20', cardIds: ['am-002'] },
  { pileId: 'am30', cardIds: ['am-003'] },
  { pileId: 'hg', cardIds: ['we-009', 'we-010'] },
  { pileId: 'kn', cardIds: ['we-004', 'we-005'] },
  { pileId: 'herb', cardIds: ['it-001'] },
];

/** Special Forces: fast, aggressive Basic Resources + heavy weapons. */
export const SPECIAL_FORCES_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'aim', cardIds: ['ac-002'] },
  { pileId: 'item', cardIds: ['ac-009'] },
  { pileId: 'unlock', cardIds: ['ac-011'] },
  { pileId: 'ominous', cardIds: ['ac-010'] },
  { pileId: 'reload', cardIds: ['ac-005'] },
  { pileId: 'smt', cardIds: ['ac-003'] },
  { pileId: 'umb', cardIds: ['ac-007'] },
  { pileId: 'spray', cardIds: ['it-003'] },
  { pileId: 'mg', cardIds: ['we-011', 'we-012'] },
  { pileId: 'grn', cardIds: ['we-001'] },
  { pileId: 'sh', cardIds: ['we-013', 'we-014'] },
  { pileId: 'six', cardIds: ['we-006'] },
];

/** Limited Movement: only one or two Actions per turn, so every card counts. */
export const LIMITED_MOVEMENT_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'aim', cardIds: ['ac-002'] },
  { pileId: 'item', cardIds: ['ac-009'] },
  { pileId: 'foyer', cardIds: ['ac-001'] },
  { pileId: 'unlock', cardIds: ['ac-011'] },
  { pileId: 'ominous', cardIds: ['ac-010'] },
  { pileId: 'smt', cardIds: ['ac-003'] },
  { pileId: 'merc', cardIds: ['ac-006'] },
  { pileId: 'mg', cardIds: ['we-011', 'we-012'] },
  { pileId: 'rf', cardIds: ['we-015', 'we-016'] },
  { pileId: 'grn', cardIds: ['we-001'] },
  { pileId: 'sh', cardIds: ['we-013', 'we-014'] },
  { pileId: 'six', cardIds: ['we-006'] },
];

/**
 * Quick and Easy (Premier Versus Mode, rulebook p.18): the Basic Resources
 * plus a lean, fast Resource Area built around Struggle for Survival. 18 piles.
 */
export const QUICK_AND_EASY_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'merc', cardIds: ['ac-006'] },
  { pileId: 'foyer', cardIds: ['ac-001'] },
  { pileId: 'smt', cardIds: ['ac-003'] },
  { pileId: 'item', cardIds: ['ac-009'] },
  { pileId: 'reload', cardIds: ['ac-005'] },
  { pileId: 'aim', cardIds: ['ac-002'] },
  { pileId: 'struggle', cardIds: ['ac-012'] },
  { pileId: 'grn', cardIds: ['we-001'] },
  { pileId: 'sub', cardIds: ['we-003'] },
  { pileId: 'rf', cardIds: ['we-015', 'we-016'] },
  { pileId: 'sh', cardIds: ['we-013', 'we-014'] },
  { pileId: 'six', cardIds: ['we-006'] },
];

/**
 * Big Guns, Big Explosions (Premier Versus Mode, rulebook p.19): buy
 * everything that explodes or destroys, with more defensive cards, Trash
 * abilities and the heaviest weapons. 18 piles.
 */
export const BIG_GUNS_BIG_EXPLOSIONS_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'omin', cardIds: ['ac-010'] },
  { pileId: 'struggle', cardIds: ['ac-012'] },
  { pileId: 'smt', cardIds: ['ac-003'] },
  { pileId: 'foyer', cardIds: ['ac-001'] },
  { pileId: 'backtoback', cardIds: ['ac-008'] },
  { pileId: 'grn', cardIds: ['we-001'] },
  { pileId: 'six', cardIds: ['we-006'] },
  { pileId: 'longbow', cardIds: ['we-002'] },
  { pileId: 'sub', cardIds: ['we-003'] },
  { pileId: 'sh', cardIds: ['we-013', 'we-014'] },
  { pileId: 'mg', cardIds: ['we-011', 'we-012'] },
  { pileId: 'rf', cardIds: ['we-015', 'we-016'] },
];

/**
 * I've Covered Wars (Premier Versus Mode, rulebook p.20): the Rocket Launcher
 * and Gatling Gun join the Resource Area. This scenario has 19 piles.
 */
export const IVE_COVERED_WARS_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'unlock', cardIds: ['ac-011'] },
  { pileId: 'struggle', cardIds: ['ac-012'] },
  { pileId: 'backtoback', cardIds: ['ac-008'] },
  { pileId: 'omin', cardIds: ['ac-010'] },
  { pileId: 'foyer', cardIds: ['ac-001'] },
  { pileId: 'smt', cardIds: ['ac-003'] },
  { pileId: 'grn', cardIds: ['we-001'] },
  { pileId: 'six', cardIds: ['we-006'] },
  { pileId: 'longbow', cardIds: ['we-002'] },
  { pileId: 'gatling', cardIds: ['we-007'] },
  { pileId: 'sh', cardIds: ['we-013', 'we-014'] },
  { pileId: 'rf', cardIds: ['we-015', 'we-016'] },
  { pileId: 'rocket', cardIds: ['we-008'] },
];

/** Jack Of All Trades: a little of everything, with Reload and The Merchant. */
export const JACK_OF_ALL_TRADES_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'aim', cardIds: ['ac-002'] },
  { pileId: 'escape', cardIds: ['ac-004'] },
  { pileId: 'item', cardIds: ['ac-009'] },
  { pileId: 'unlock', cardIds: ['ac-011'] },
  { pileId: 'reload', cardIds: ['ac-005'] },
  { pileId: 'smt', cardIds: ['ac-003'] },
  { pileId: 'merc', cardIds: ['ac-006'] },
  { pileId: 'mg', cardIds: ['we-011', 'we-012'] },
  { pileId: 'rf', cardIds: ['we-015', 'we-016'] },
  { pileId: 'grn', cardIds: ['we-001'] },
  { pileId: 'sh', cardIds: ['we-013', 'we-014'] },
  { pileId: 'six', cardIds: ['we-006'] },
];

/**
 * Mercenary Mode Mansion (Premier): the Story Mansion with the rulebook's
 * removals (Tokens, Nemesis T-Type, Yellow Herbs, Uroboros Aheri, Hunters,
 * El Gigante) replaced by the Bonus cards (MA-018..MA-021).
 */
export const PREMIER_MERCENARY_MANSION_DECK: ReadonlyArray<{ cardId: string; count: number }> = [
  { cardId: 'ma-001', count: 3 },
  { cardId: 'ma-002', count: 2 },
  { cardId: 'ma-003', count: 2 },
  { cardId: 'ma-004', count: 3 },
  { cardId: 'ma-005', count: 3 },
  { cardId: 'ma-006', count: 3 },
  { cardId: 'ma-009', count: 2 },
  { cardId: 'ma-011', count: 3 },
  { cardId: 'ma-014', count: 3 },
  { cardId: 'ma-015', count: 3 },
  { cardId: 'ma-017', count: 1 },
  { cardId: 'ma-018', count: 1 },
  { cardId: 'ma-019', count: 1 },
  { cardId: 'ma-020', count: 1 },
  { cardId: 'ma-021', count: 2 },
];

/** Cards the Mercenary Mode Mansion modification removes (by card id). */
export const PREMIER_MERCENARY_MANSION_REMOVALS: Readonly<Record<string, number>> = {
  'ma-012': 1,
  'ma-013': 1,
  'ma-007': 1,
  'it-002': 3,
  'ma-010': 1,
  'ma-008': 2,
  'ma-016': 1,
};

/** Bonus cards the Mercenary Mode Mansion modification adds. */
export const PREMIER_MERCENARY_MANSION_BONUS: ReadonlyArray<{ cardId: string; count: number }> = [
  { cardId: 'ma-018', count: 1 },
  { cardId: 'ma-019', count: 1 },
  { cardId: 'ma-020', count: 1 },
  { cardId: 'ma-021', count: 2 },
];

/**
 * Apply the Premier Mercenary Mode Mansion modification to any Story Mode
 * Mansion list: remove the rulebook's cards, then add the Bonus cards. It is
 * idempotent, so a list that already used PREMIER_MERCENARY_MANSION_DECK is
 * left untouched.
 */
export function mercenaryMansionFor(
  mansion: ReadonlyArray<{ cardId: string; count: number }> | undefined,
): ReadonlyArray<{ cardId: string; count: number }> {
  if (mansion === undefined) return PREMIER_MERCENARY_MANSION_DECK;
  const out: Array<{ cardId: string; count: number }> = [];
  for (const entry of mansion) {
    const remove = PREMIER_MERCENARY_MANSION_REMOVALS[entry.cardId] ?? 0;
    const count = entry.count - remove;
    if (count > 0) out.push({ cardId: entry.cardId, count });
  }
  const present = new Set(out.map(entry => entry.cardId));
  for (const bonus of PREMIER_MERCENARY_MANSION_BONUS) {
    if (!present.has(bonus.cardId)) out.push({ ...bonus });
  }
  return out;
}

export type ScenarioId = 'firstTimer' | 'classicHorror' | 'spyGames' | 'whaddyaBuyin' | 'battleHardenedVeteran' | 'specialForces' | 'limitedMovement' | 'jackOfAllTrades' | 'quickAndEasy' | 'bigGunsBigExplosions' | 'iveCoveredWars' | 'initialHorror' | 'boundAdvance' | 'backlog' | 'fastAction' | 'lethalInjection' | 'topOfTheClass' | 'partnersInEscape' | 'aLittleGunGoesALongWay' | 'tacticalAdvance' | 'outbreak' | 'mercenaries' | 'nightmare' | 'biggerIsBetter' | 'surgingForward' | 'ambition' | 'biohazard' | 'loadedForBear' | 'griefing' | 'hoarding' | 'disposable' | 'millionaire' | 'competitive' | 'dawnOfNightmares' | 'quickGame' | 'troubleAroundEveryCorner' | 'residentReaper' | 'explosionsAndFlames' | 'infectionBalance' | 'duplicity' | 'embraceTheDarkness' | 'megaMoney' | 'aGunIsAGun' | 'additionalBenefits' | 'handToHand' | 'lawOfThieves' | 'oldMeetsNew' | 'quickTactics' | 'weaponClub' | 'drawPower' | 'differentMethods' | 'neophyte' | 'standardPlay' | 'easyActions' | 'giveaway' | 'goldenStandard' | 'interaction' | 'buyingSpree' | 'control' | 'bigInventoryWins' | 'everyWayOut' | 'infestedPoliceStation' | 'infestedGunShop' | 'infestedSupplyDepotOutbreak' | 'infestedShoppingMallOutbreak' | 'sacrifice' | 'sluggish' | 'zombieHunters' | 'infestedShoppingMall' | 'specialForcesOutbreak' | 'jackOfAllTradesOutbreak' | 'limitedMovementOutbreak' | 'infestedSupplyDepot' | 'b4mJake1' | 'b4mJake2' | 'b4mJake3' | 'b4mChris1' | 'b4mChris2' | 'b4mChris3' | 'b4mLeon1' | 'b4mLeon2' | 'b4mLeon3' | 'b4mAda1' | 'b4mAda2' | 'b4mAda3' | 'b4mZombieApocalypse' | 'b4mNeoUmbrella' | 'b4mMutationMayhem' | 'b4mZombieApocalypseMerc' | 'b4mNeoUmbrellaMerc' | 'b4mMutationMayhemMerc' | 'speedMini';


/**
 * The six Basic Resource piles every Alliance Story setup places first
 * (Alliance rulebook p.06): Ammo x10/x20/x30, Green Herb, Handgun &
 * Burst-Fire Handgun, Combat Knife & Survival Knife.
 */
export const ALLIANCE_BASIC_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  { pileId: 'am10', cardIds: ['am-001'] },
  { pileId: 'am20', cardIds: ['am-002'] },
  { pileId: 'am30', cardIds: ['am-003'] },
  { pileId: 'hg', cardIds: ['we-009', 'we-010'] },
  { pileId: 'kn', cardIds: ['we-004', 'we-005'] },
  { pileId: 'herb', cardIds: ['it-001'] },
];

/**
 * "Initial Horror" (Alliance rulebook p.08). The intro setup is deliberately
 * one pile short of the usual 18 â€” 6 Basic Resources + 11 scenario piles.
 */
export const INITIAL_HORROR_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...ALLIANCE_BASIC_PILES,
  { pileId: 'fierce-battle', cardIds: ['ac-017'] },
  { pileId: 'gathering-forces', cardIds: ['ac-021'] },
  { pileId: 'desperate-escape', cardIds: ['ac-022'] },
  { pileId: 'quirk-of-fate', cardIds: ['ac-019'] },
  { pileId: 'star-crossed-duo', cardIds: ['ac-014'] },
  { pileId: 'uroboros-injection', cardIds: ['ac-018'] },
  { pileId: 'red-herb', cardIds: ['it-004'] },
  { pileId: 'telescopic-sight', cardIds: ['we-019'] },
  { pileId: 'riot-triple', cardIds: ['we-020', 'we-021'] },
  { pileId: 'russian-signature', cardIds: ['we-022', 'we-023'] },
  { pileId: 'flash-grenade-launcher', cardIds: ['we-017', 'we-018g'] },
];

/** "Bound Advance" (Alliance rulebook p.12). */
export const BOUND_ADVANCE_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...ALLIANCE_BASIC_PILES,
  { pileId: 'treasure', cardIds: ['am-004'] },
  { pileId: 'telescopic-sight', cardIds: ['we-019'] },
  { pileId: 'gathering-forces', cardIds: ['ac-021'] },
  { pileId: 'quirk-of-fate', cardIds: ['ac-019'] },
  { pileId: 'riot-triple', cardIds: ['we-020', 'we-021'] },
  { pileId: 'desperate-escape', cardIds: ['ac-022'] },
  { pileId: 'red-herb', cardIds: ['it-004'] },
  { pileId: 'flamethrower', cardIds: ['we-024'] },
  { pileId: 'star-crossed-duo', cardIds: ['ac-014'] },
  { pileId: 'blowback-pistol', cardIds: ['we-025'] },
  { pileId: 'flash-grenade-launcher', cardIds: ['we-017', 'we-018g'] },
  { pileId: 'russian-signature', cardIds: ['we-022', 'we-023'] },
];

/** "Backlog" (Alliance rulebook p.13). */
export const BACKLOG_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...ALLIANCE_BASIC_PILES,
  { pileId: 'uroboros-injection', cardIds: ['ac-018'] },
  { pileId: 'telescopic-sight', cardIds: ['we-019'] },
  { pileId: 'gathering-forces', cardIds: ['ac-021'] },
  { pileId: 'partners', cardIds: ['ac-013'] },
  { pileId: 'riot-triple', cardIds: ['we-020', 'we-021'] },
  { pileId: 'desperate-escape', cardIds: ['ac-022'] },
  { pileId: 'great-ambition', cardIds: ['ac-015'] },
  { pileId: 'flamethrower', cardIds: ['we-024'] },
  { pileId: 'star-crossed-duo', cardIds: ['ac-014'] },
  { pileId: 'archrival', cardIds: ['ac-016'] },
  { pileId: 'flash-grenade-launcher', cardIds: ['we-017', 'we-018g'] },
  { pileId: 'russian-signature', cardIds: ['we-022', 'we-023'] },
];

/** "Fast Action" (Alliance rulebook p.13). */
export const FAST_ACTION_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...ALLIANCE_BASIC_PILES,
  { pileId: 'treasure', cardIds: ['am-004'] },
  { pileId: 'telescopic-sight', cardIds: ['we-019'] },
  { pileId: 'partners', cardIds: ['ac-013'] },
  { pileId: 'fierce-battle', cardIds: ['ac-017'] },
  { pileId: 'riot-triple', cardIds: ['we-020', 'we-021'] },
  { pileId: 'gathering-forces', cardIds: ['ac-021'] },
  { pileId: 'desperate-escape', cardIds: ['ac-022'] },
  { pileId: 'flamethrower', cardIds: ['we-024'] },
  { pileId: 'star-crossed-duo', cardIds: ['ac-014'] },
  { pileId: 'quirk-of-fate', cardIds: ['ac-019'] },
  { pileId: 'flash-grenade-launcher', cardIds: ['we-017', 'we-018g'] },
  { pileId: 'russian-signature', cardIds: ['we-022', 'we-023'] },
];

/** "Lethal Injection" (Alliance rulebook p.13, Premier + Alliance). */
export const LETHAL_INJECTION_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...ALLIANCE_BASIC_PILES,
  { pileId: 'treasure', cardIds: ['am-004'] },
  { pileId: 'longbow', cardIds: ['we-002'] },
  { pileId: 'ominous-battle', cardIds: ['ac-010'] },
  { pileId: 'deadly-aim', cardIds: ['ac-002'] },
  { pileId: 'riot-triple', cardIds: ['we-020', 'we-021'] },
  { pileId: 'six-shooter', cardIds: ['we-006'] },
  { pileId: 'fierce-battle', cardIds: ['ac-017'] },
  { pileId: 'quirk-of-fate', cardIds: ['ac-019'] },
  { pileId: 'item-management', cardIds: ['ac-009'] },
  { pileId: 'reload', cardIds: ['ac-005'] },
  { pileId: 'assault-fullbore', cardIds: ['we-011', 'we-012'] },
  { pileId: 'russian-signature', cardIds: ['we-022', 'we-023'] },
];

/** "Top Of The Class" (Alliance rulebook p.13, Premier + Alliance). */
export const TOP_OF_THE_CLASS_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...ALLIANCE_BASIC_PILES,
  { pileId: 'grenade-launcher-flash', cardIds: ['we-001', 'we-018g', 'we-017'] },
  { pileId: 'longbow', cardIds: ['we-002'] },
  { pileId: 'ominous-battle', cardIds: ['ac-010'] },
  { pileId: 'deadly-aim', cardIds: ['ac-002'] },
  { pileId: 'shotgun-quartet', cardIds: ['we-020', 'we-021', 'we-013', 'we-014'] },
  { pileId: 'six-shooter', cardIds: ['we-006'] },
  { pileId: 'uroboros-injection', cardIds: ['ac-018'] },
  { pileId: 'shattered-memories', cardIds: ['ac-003'] },
  { pileId: 'item-management', cardIds: ['ac-009'] },
  { pileId: 'reload', cardIds: ['ac-005'] },
  { pileId: 'rifle-trio', cardIds: ['we-019', 'we-015', 'we-016'] },
  { pileId: 'russian-signature', cardIds: ['we-022', 'we-023'] },
];

/** "Partners in Escape" (Alliance rulebook p.22, Partner Modification). */
export const PARTNERS_IN_ESCAPE_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...ALLIANCE_BASIC_PILES,
  { pileId: 'partners', cardIds: ['ac-013'] },
  { pileId: 'telescopic-sight', cardIds: ['we-019'] },
  { pileId: 'cornered', cardIds: ['ac-020'] },
  { pileId: 'riot-triple', cardIds: ['we-020', 'we-021'] },
  { pileId: 'red-herb', cardIds: ['it-004'] },
  { pileId: 'great-ambition', cardIds: ['ac-015'] },
  { pileId: 'star-crossed-duo', cardIds: ['ac-014'] },
  { pileId: 'flamethrower', cardIds: ['we-024'] },
  { pileId: 'flash-grenade-launcher', cardIds: ['we-017', 'we-018g'] },
  { pileId: 'archrival', cardIds: ['ac-016'] },
  { pileId: 'russian-signature', cardIds: ['we-022', 'we-023'] },
  { pileId: 'quirk-of-fate', cardIds: ['ac-019'] },
];

/** "A Little Gun Goes a Long Way" (Alliance rulebook p.22, Partner Modification). */
export const A_LITTLE_GUN_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...ALLIANCE_BASIC_PILES,
  { pileId: 'gathering-forces', cardIds: ['ac-021'] },
  { pileId: 'desperate-escape', cardIds: ['ac-022'] },
  { pileId: 'cornered', cardIds: ['ac-020'] },
  { pileId: 'uroboros-injection', cardIds: ['ac-018'] },
  { pileId: 'red-herb', cardIds: ['it-004'] },
  { pileId: 'partners', cardIds: ['ac-013'] },
  { pileId: 'star-crossed-duo', cardIds: ['ac-014'] },
  { pileId: 'flamethrower', cardIds: ['we-024'] },
  { pileId: 'archrival', cardIds: ['ac-016'] },
  { pileId: 'flash-grenade-launcher', cardIds: ['we-017', 'we-018g'] },
  { pileId: 'blowback-pistol', cardIds: ['we-025'] },
  { pileId: 'quirk-of-fate', cardIds: ['ac-019'] },
];

/** "Tactical Advance" (Alliance rulebook p.22, Partner Modification). */
export const TACTICAL_ADVANCE_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  ...ALLIANCE_BASIC_PILES,
  { pileId: 'desperate-escape', cardIds: ['ac-022'] },
  { pileId: 'telescopic-sight', cardIds: ['we-019'] },
  { pileId: 'uroboros-injection', cardIds: ['ac-018'] },
  { pileId: 'great-ambition', cardIds: ['ac-015'] },
  { pileId: 'riot-triple', cardIds: ['we-020', 'we-021'] },
  { pileId: 'fierce-battle', cardIds: ['ac-017'] },
  { pileId: 'star-crossed-duo', cardIds: ['ac-014'] },
  { pileId: 'flamethrower', cardIds: ['we-024'] },
  { pileId: 'partners', cardIds: ['ac-013'] },
  { pileId: 'treasure', cardIds: ['am-004'] },
  { pileId: 'russian-signature', cardIds: ['we-022', 'we-023'] },
  { pileId: 'quirk-of-fate', cardIds: ['ac-019'] },
];

/**
 * Alliance Story Mode Mansion (Alliance rulebook p.06): all Alliance Infected
 * except the three reserved for the Partner Modification (MA-035..037), plus
 * the five Alliance Events. 30 Infected + 5 Events = 35 cards.
 */
export const ALLIANCE_MANSION: ReadonlyArray<{ cardId: string; count: number }> = [
  { cardId: 'ma-022', count: 3 },
  { cardId: 'ma-023', count: 3 },
  { cardId: 'ma-024', count: 2 },
  { cardId: 'ma-025', count: 2 },
  { cardId: 'ma-026', count: 2 },
  { cardId: 'ma-027', count: 3 },
  { cardId: 'ma-028', count: 3 },
  { cardId: 'ma-029', count: 1 },
  { cardId: 'ma-030', count: 3 },
  { cardId: 'ma-031', count: 1 },
  { cardId: 'ma-032', count: 2 },
  { cardId: 'ma-033', count: 3 },
  { cardId: 'ma-034', count: 2 },
  { cardId: 'ma-038', count: 3 },
  { cardId: 'ma-039', count: 1 },
  { cardId: 'ma-040', count: 1 },
];

/**
 * Partner Modification Mansion (Alliance rulebook p.22): the Story Mansion plus
 * Los Illuminados Monk x2, Guardian of Insanity x3 and Reaper x2.
 */
export const ALLIANCE_PARTNER_MANSION: ReadonlyArray<{ cardId: string; count: number }> = [
  ...ALLIANCE_MANSION,
  { cardId: 'ma-035', count: 2 },
  { cardId: 'ma-036', count: 2 },
  { cardId: 'ma-037', count: 3 },
];

export const INITIAL_HORROR_SCENARIO_DEF = {
  id: 'initialHorror' as ScenarioId,
  name: 'Initial Horror',
  description: 'The Alliance starter scenario â€” a lean 17-pile Resource Area, with Albert Wesker waiting in the Mansion.',
  piles: INITIAL_HORROR_PILES,
  mansionCards: ALLIANCE_MANSION,
  winInfectedCardId: 'ma-029',
  alliance: true,
};

export const BOUND_ADVANCE_SCENARIO_DEF = {
  id: 'boundAdvance' as ScenarioId,
  name: 'Bound Advance',
  description: 'Bound Advance â€” Treasure and heavy weapons reward aggressive buying.',
  piles: BOUND_ADVANCE_PILES,
  mansionCards: ALLIANCE_MANSION,
  winInfectedCardId: 'ma-029',
  alliance: true,
};

export const BACKLOG_SCENARIO_DEF = {
  id: 'backlog' as ScenarioId,
  name: 'Backlog',
  description: 'Backlog â€” a resource-rich setup where controlling Inventory size is the challenge.',
  piles: BACKLOG_PILES,
  mansionCards: ALLIANCE_MANSION,
  winInfectedCardId: 'ma-029',
  alliance: true,
};

export const FAST_ACTION_SCENARIO_DEF = {
  id: 'fastAction' as ScenarioId,
  name: 'Fast Action',
  description: 'Fast Action â€” build up your Inventory quickly and end the game early.',
  piles: FAST_ACTION_PILES,
  mansionCards: ALLIANCE_MANSION,
  winInfectedCardId: 'ma-029',
  alliance: true,
};

export const LETHAL_INJECTION_SCENARIO_DEF = {
  id: 'lethalInjection' as ScenarioId,
  name: 'Lethal Injection',
  description: 'Premier + Alliance â€” skip the small arms and buy only the best weapons.',
  piles: LETHAL_INJECTION_PILES,
  mansionCards: ALLIANCE_MANSION,
  winInfectedCardId: 'ma-029',
  alliance: true,
};

export const TOP_OF_THE_CLASS_SCENARIO_DEF = {
  id: 'topOfTheClass' as ScenarioId,
  name: 'Top Of The Class',
  description: 'Premier + Alliance â€” the best weapons from both sets, with combined Grenade, shotgun and rifle piles.',
  piles: TOP_OF_THE_CLASS_PILES,
  mansionCards: ALLIANCE_MANSION,
  winInfectedCardId: 'ma-029',
  alliance: true,
};

export const PARTNERS_IN_ESCAPE_SCENARIO_DEF = {
  id: 'partnersInEscape' as ScenarioId,
  name: 'Partners in Escape',
  description: 'Partners in Escape â€” the Alliance Partner Modification intro, with partner-focused action and weapon piles.',
  piles: PARTNERS_IN_ESCAPE_PILES,
  mansionCards: ALLIANCE_PARTNER_MANSION,
  winInfectedCardId: 'ma-029',
  alliance: true,
};

export const A_LITTLE_GUN_SCENARIO_DEF = {
  id: 'aLittleGunGoesALongWay' as ScenarioId,
  name: 'A Little Gun Goes a Long Way',
  description: 'A Little Gun Goes a Long Way â€” accuracy and partner synergy over raw firepower.',
  piles: A_LITTLE_GUN_PILES,
  mansionCards: ALLIANCE_PARTNER_MANSION,
  winInfectedCardId: 'ma-029',
  alliance: true,
};

export const TACTICAL_ADVANCE_SCENARIO_DEF = {
  id: 'tacticalAdvance' as ScenarioId,
  name: 'Tactical Advance',
  description: 'Tactical Advance â€” a larger hand demands smarter choices to keep your Partner alive.',
  piles: TACTICAL_ADVANCE_PILES,
  mansionCards: ALLIANCE_PARTNER_MANSION,
  winInfectedCardId: 'ma-029',
  alliance: true,
};

/**
 * "Outbreak" scenario (RE3 rulebook p.8, base set + Outbreak).
 * Resource piles: Basic Resources plus the Outbreak additions.
 */
export const OUTBREAK_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  // Basic Resources
  { pileId: 'am10', cardIds: ['am-001'] },
  { pileId: 'am20', cardIds: ['am-002'] },
  { pileId: 'am30', cardIds: ['am-003'] },
  { pileId: 'herb', cardIds: ['it-001'] },
  { pileId: 'hg', cardIds: ['we-009', 'we-010'] },
  { pileId: 'kn', cardIds: ['we-004', 'we-005'] },
  // Outbreak additions
  { pileId: 'weskers-secret', cardIds: ['ac-025'] },
  { pileId: 'rf', cardIds: ['we-015', 'we-016'] },
  { pileId: 'sh', cardIds: ['we-013', 'we-014'] },
  { pileId: 'magnum', cardIds: ['we-030', 'we-029'] },
  { pileId: 'stun-rod', cardIds: ['we-028'] },
  { pileId: 'merc', cardIds: ['ac-006'] },
  { pileId: 'injection', cardIds: ['ac-026'] },
  { pileId: 'i-have-this', cardIds: ['ac-024'] },
  { pileId: 'foyer', cardIds: ['ac-001'] },
  { pileId: 'smt', cardIds: ['ac-003'] },
  { pileId: 'escape', cardIds: ['ac-004'] },
  { pileId: 'tvirus', cardIds: ['ac-023'] },
];

/** Outbreak mansion deck (MA-041..MA-057, counts per the rulebook card list). */
export const OUTBREAK_MANSION: ReadonlyArray<{ cardId: string; count: number }> = [
  { cardId: 'ma-041', count: 1 },
  { cardId: 'ma-042', count: 2 },
  { cardId: 'ma-043', count: 1 },
  { cardId: 'ma-044', count: 3 },
  { cardId: 'ma-045', count: 2 },
  { cardId: 'ma-046', count: 2 },
  { cardId: 'ma-047', count: 3 },
  { cardId: 'ma-048', count: 2 },
  { cardId: 'ma-049', count: 3 },
  { cardId: 'ma-050', count: 2 },
  { cardId: 'ma-051', count: 3 },
  { cardId: 'ma-052', count: 2 },
  { cardId: 'ma-053', count: 1 },
  { cardId: 'ma-054o', count: 1 },
  { cardId: 'ma-055o', count: 2 },
  { cardId: 'ma-056o', count: 1 },
  { cardId: 'ma-057o', count: 1 },
];

/**
 * INFECTION opt-in game mode (Manny ruling 2026-11-23): these Outbreak
 * cards join ANY scenario. The MA counts are Manny's list and match
 * OUTBREAK_MANSION; AC-023/AC-026/AC-027 enter as 5-copy market piles and
 * IN-001..IN-006 (Manny's list â€” in-007 is deliberately NOT included)
 * build the Infection Deck from their printed `copies`.
 * MA-054..MA-057 keep the 'o' suffix because Bandai reused those numbers
 * for the Nightmare set.
 */
export const INFECTION_CARD_IDS: readonly string[] = [
  'ma-041', 'ma-042', 'ma-043', 'ma-044', 'ma-045', 'ma-046', 'ma-047',
  'ma-048', 'ma-049', 'ma-050', 'ma-051', 'ma-052', 'ma-053',
  'ma-054o', 'ma-055o', 'ma-056o', 'ma-057o',
  'ac-023', 'ac-026', 'ac-027',
  'in-001', 'in-002', 'in-003', 'in-004', 'in-005', 'in-006',
];

/** The three action cards each get their OWN Resource Area pile. */
export const INFECTION_ACTION_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  { pileId: 'action-tvirus', cardIds: ['ac-023'] },
  { pileId: 'action-injection', cardIds: ['ac-026'] },
  { pileId: 'action-by-any-means', cardIds: ['ac-027'] },
];

export const OUTBREAK_SCENARIO_DEF = {
  id: 'outbreak' as ScenarioId,
  name: 'Outbreak',
  description: 'Outbreak mode (base set + Outbreak) â€” Infection levels, the Infection Deck and Infected Characters.',
  piles: OUTBREAK_PILES,
  mansionCards: OUTBREAK_MANSION,
  outbreak: true,
};
/** Scenario definition interface for type exports */
export interface ScenarioDef {
  readonly id: ReadonlyArray<ScenarioId>[0];
  readonly name: string;
  readonly description: string;
  readonly piles: ReadonlyArray<{ pileId: string; cardIds: readonly string[]; topFirst?: boolean }>;
  readonly alliance?: boolean;
  /** Outbreak mode: infection levels, Infection Deck, Infected Characters. */
  readonly outbreak?: boolean;
  readonly mansionCards?: ReadonlyArray<{ cardId: string; count: number }>;
  /** Nightmare: the Infected whose defeat ends the game. */
  readonly winInfectedCardId?: string;
  /** Back For More: the split-Mansion / Co-Op scenario definition. */
  readonly b4m?: B4mScenarioDef;
  /** Premier Mercenary Mode scenario (teams, Combo Piles, 15 turns). */
  readonly mercenary?: boolean;
  /** Versus Mode (Game Mode 3): no Mansion, attacks between Characters,
   *  3 Decorations to win. */
  readonly versus?: boolean;
  /** Booklet Skill System Modification scenario: the Skill draft always runs. */
  readonly skillSystem?: boolean;
  /** Speed Mini-Game (RE5 Mercenaries Game Mode 3): a self-contained 2-player
   *  race; no Characters, Resource Area, Buy phase or card effects. */
  readonly speedMini?: boolean;
}


export const STANDARD_MANSION_DECK: ReadonlyArray<{ cardId: string; count: number }> = [
  { cardId: 'ma-001', count: 3 },
  { cardId: 'ma-002', count: 2 },
  { cardId: 'ma-003', count: 2 },
  { cardId: 'ma-004', count: 3 },
  { cardId: 'ma-005', count: 3 },
  { cardId: 'ma-006', count: 3 },
  { cardId: 'ma-007', count: 1 },
  { cardId: 'ma-008', count: 2 },
  { cardId: 'ma-009', count: 2 },
  { cardId: 'ma-010', count: 1 },
  { cardId: 'ma-011', count: 3 },
  { cardId: 'ma-014', count: 3 },
  { cardId: 'ma-015', count: 3 },
  { cardId: 'ma-016', count: 1 },
  { cardId: 'ma-017', count: 1 },
  { cardId: 'ma-012', count: 1 },
  { cardId: 'ma-013', count: 1 },
  { cardId: 'it-002', count: 3 },
];

/**
 * Mercenaries scenario (RE5 manual): the Mercenaries Basic Resources (Ammo
 * x10/x20/x30, First Aid Spray, Custom Standard Sidearm, Reliable Blade) plus
 * the Mercenaries weapon and action piles. The Mansion is built from the
 * Mercenaries infected (MA-073..MA-098).
 */
export const MERCENARIES_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  { pileId: 'am10', cardIds: ['am-005'] },
  { pileId: 'am20', cardIds: ['am-006'] },
  { pileId: 'am30', cardIds: ['am-007'] },
  { pileId: 'spray', cardIds: ['it-005'] },
  { pileId: 'sidearm', cardIds: ['we-049'] },
  { pileId: 'blade', cardIds: ['we-050'] },
  { pileId: 'ibex', cardIds: ['we-043'] },
  { pileId: 'shotgun', cardIds: ['we-044'] },
  { pileId: 'mg', cardIds: ['we-045'] },
  { pileId: 'magnum', cardIds: ['we-046'] },
  { pileId: 'rifle', cardIds: ['we-047'] },
  { pileId: 'bow', cardIds: ['we-048'] },
  { pileId: 'anticipation', cardIds: ['ac-047'] },
  { pileId: 'backstab', cardIds: ['ac-048'] },
  { pileId: 'coup', cardIds: ['ac-045'] },
  { pileId: 'teargas', cardIds: ['ac-051'] },
  { pileId: 'boundless', cardIds: ['ac-044'] },
  { pileId: 'battlehardened', cardIds: ['ac-049'] },
];

/** Mercenaries mansion deck (all MA-073..MA-098 at their printed copies). */
export const MERCENARIES_MANSION: ReadonlyArray<{ cardId: string; count: number }> = [
  { cardId: 'ma-073', count: 3 },
  { cardId: 'ma-074', count: 3 },
  { cardId: 'ma-075', count: 2 },
  { cardId: 'ma-076', count: 3 },
  { cardId: 'ma-077', count: 1 },
  { cardId: 'ma-078', count: 1 },
  { cardId: 'ma-079', count: 3 },
  { cardId: 'ma-080', count: 2 },
  { cardId: 'ma-081', count: 3 },
  { cardId: 'ma-082', count: 2 },
  { cardId: 'ma-083', count: 3 },
  { cardId: 'ma-084', count: 3 },
  { cardId: 'ma-085', count: 3 },
  { cardId: 'ma-086', count: 3 },
  { cardId: 'ma-087', count: 3 },
  { cardId: 'ma-088', count: 3 },
  { cardId: 'ma-089', count: 3 },
  { cardId: 'ma-090', count: 3 },
  { cardId: 'ma-091', count: 3 },
  { cardId: 'ma-092', count: 3 },
  { cardId: 'ma-093', count: 3 },
  { cardId: 'ma-094', count: 3 },
  { cardId: 'ma-095', count: 3 },
  { cardId: 'ma-096', count: 3 },
  { cardId: 'ma-097', count: 3 },
  { cardId: 'ma-098', count: 3 },
  // Uroboros Aheri gives the Story Mode win condition (defeat it to win).
  { cardId: 'ma-010', count: 1 },
];

/**
 * Mercenaries difficulty mansions (RE5 rulebook pp.10-11 / Complete Scenario
 * Booklet v2 p.3). Three curated alternatives to the full Mercenaries mansion,
 * each with Red Executioner (MA-078) as the BOSS whose defeat ends the Story
 * Mode game. Transcribed card-for-card from the booklet; the italic flavor line
 * under each name describes the infected effects, not an extra rule.
 */
/** Easy Mansion: "The Cult" [26]. */
export const THE_CULT_MANSION: ReadonlyArray<{ cardId: string; count: number }> = [
  { cardId: 'ma-077', count: 1 }, // Chicken
  { cardId: 'ma-078', count: 1 }, // Red Executioner (BOSS)
  { cardId: 'ma-081', count: 3 }, // Los Illuminados (Shield)
  { cardId: 'ma-083', count: 3 }, // Los Ganados (Male)
  { cardId: 'ma-084', count: 3 }, // Los Ganados (Female)
  { cardId: 'ma-086', count: 3 }, // Los Illuminados (Scythe)
  { cardId: 'ma-093', count: 3 }, // Los Ganados (Handscythe)
  { cardId: 'ma-094', count: 3 }, // Los Ganados (Pitchfork)
  { cardId: 'ma-095', count: 3 }, // Los Ganados
  { cardId: 'ma-096', count: 3 }, // Los Illuminados (Bow)
];

/** Normal Mansion: "Tribal Technology" [30]. */
export const TRIBAL_TECHNOLOGY_MANSION: ReadonlyArray<{ cardId: string; count: number }> = [
  { cardId: 'ma-075', count: 2 }, // Giant Majini
  { cardId: 'ma-076', count: 3 }, // Base Majini (Gun)
  { cardId: 'ma-077', count: 1 }, // Chicken
  { cardId: 'ma-078', count: 1 }, // Red Executioner (BOSS)
  { cardId: 'ma-082', count: 2 }, // J.J.
  { cardId: 'ma-087', count: 3 }, // Venomous Snake
  { cardId: 'ma-088', count: 3 }, // Tribal Majini (Bow)
  { cardId: 'ma-089', count: 3 }, // Tribal Majini (Oil Pot)
  { cardId: 'ma-090', count: 3 }, // Tribal Majini (Shield)
  { cardId: 'ma-091', count: 3 }, // Crocodile
  { cardId: 'ma-097', count: 3 }, // Militia (Bow)
  { cardId: 'ma-098', count: 3 }, // Base Majini (Shield)
];

/** Hard Mansion: "Majini Rock" [30]. */
export const MAJINI_ROCK_MANSION: ReadonlyArray<{ cardId: string; count: number }> = [
  { cardId: 'ma-073', count: 3 }, // Town Majini
  { cardId: 'ma-074', count: 3 }, // Town Majini (Shovel)
  { cardId: 'ma-076', count: 3 }, // Base Majini (Gun)
  { cardId: 'ma-077', count: 1 }, // Chicken
  { cardId: 'ma-078', count: 1 }, // Red Executioner (BOSS)
  { cardId: 'ma-079', count: 3 }, // Big Man Majini
  { cardId: 'ma-080', count: 2 }, // Chainsaw Majini
  { cardId: 'ma-082', count: 2 }, // J.J.
  { cardId: 'ma-085', count: 3 }, // Adjule
  { cardId: 'ma-092', count: 3 }, // Town Majini (Motorcycle)
  { cardId: 'ma-097', count: 3 }, // Militia (Bow)
  { cardId: 'ma-098', count: 3 }, // Base Majini (Shield)
];

/** The difficulty mansion presets keyed by their lobby selector id. */
export const MERCENARY_DIFFICULTY_MANSIONS: Readonly<Record<MercenaryDifficulty, ReadonlyArray<{ cardId: string; count: number }>>> = {
  theCult: THE_CULT_MANSION,
  tribalTechnology: TRIBAL_TECHNOLOGY_MANSION,
  majiniRock: MAJINI_ROCK_MANSION,
};

/** Display metadata for the lobby difficulty selector, in Easy→Hard order. */
export const MERCENARY_DIFFICULTIES: ReadonlyArray<{
  readonly id: MercenaryDifficulty;
  readonly name: string;
  readonly label: string;
  readonly mansion: ReadonlyArray<{ cardId: string; count: number }>;
}> = [
  { id: 'theCult', name: 'The Cult', label: 'Easy', mansion: THE_CULT_MANSION },
  { id: 'tribalTechnology', name: 'Tribal Technology', label: 'Normal', mansion: TRIBAL_TECHNOLOGY_MANSION },
  { id: 'majiniRock', name: 'Majini Rock', label: 'Hard', mansion: MAJINI_ROCK_MANSION },
];

/** The mansion list for a chosen Mercenaries difficulty. */
export function mercenaryDifficultyMansionFor(
  difficulty: MercenaryDifficulty,
): ReadonlyArray<{ cardId: string; count: number }> {
  return MERCENARY_DIFFICULTY_MANSIONS[difficulty];
}

/**
 * The difficulty selector applies to scenarios that play with the Mercenaries
 * mansion (the RE5 Mercenaries scenario, the Mercenaries Story Mode scenarios
 * and the booklet Mercenary Mode scenarios built on it): the three presets are
 * alternatives to exactly that deck. Registry-driven, like the other supports*
 * helpers.
 */
export function supportsMercenaryDifficulty(id: ScenarioId | string | undefined): boolean {
  if (id === undefined) return false;
  const def = SCENARIOS.find(s => s.id === id);
  return def !== undefined && (def as ScenarioDef).mansionCards === MERCENARIES_MANSION;
}

export const MERCENARIES_SCENARIO_DEF = {
  id: 'mercenaries' as ScenarioId,
  name: 'Mercenaries',
  description: 'The Mercenaries expansion scenario â€” Mercenaries Basic Resources, weapons and actions, with a Mansion built from the Mercenaries infected.',
  piles: MERCENARIES_PILES,
  mansionCards: MERCENARIES_MANSION,
};

/**
 * Speed Mini-Game (RE5 Mercenaries rulebook pp.33-35, Game Mode 3). A fast
 * 2-player race: each player has a 20-card Inventory of Ammo + Weapons; two
 * shared 10-card Mansions reveal Infected to Defeat. No Characters, no Resource
 * Area, no Buy phase, no card effects. The engine builds its own self-contained
 * state (engine/speedMiniGame.ts), so this scenario carries no piles/mansion.
 */
export const SPEED_MINI_SCENARIO_DEF = {
  id: 'speedMini' as ScenarioId,
  name: 'Speed Mini-Game',
  description: 'RE5 Mercenaries Game Mode 3 — a fast 2-player race. Defeat the revealed Infected in two shared Mansions using Weapons + Ammo from your 20-card Inventory. No Characters, no Resource Area, no card effects. Highest score wins.',
  piles: [],
  mansionCards: [],
  speedMini: true,
};


/**
 * Nightmare scenario (RE4 manual): the Basic Resources plus the Nightmare
 * weapon and action piles. The Mansion is built from the Nightmare infected
 * and items (MA-054..MA-072); Osmund Saddler (MA-054) is the win condition.
 */
export const NIGHTMARE_PILES: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }> = [
  // Basic Resources
  { pileId: 'am10', cardIds: ['am-001'] },
  { pileId: 'am20', cardIds: ['am-002'] },
  { pileId: 'am30', cardIds: ['am-003'] },
  { pileId: 'herb', cardIds: ['it-001'] },
  { pileId: 'hg', cardIds: ['we-009', 'we-010'] },
  { pileId: 'kn', cardIds: ['we-004', 'we-005'] },
  // Nightmare weapons
  { pileId: 'silver-ghost', cardIds: ['we-032', 'we-033'] },
  { pileId: 'mine-thrower', cardIds: ['we-034'] },
  { pileId: 'broken-butterfly', cardIds: ['we-035'] },
  { pileId: 'single-shot', cardIds: ['we-036', 'we-037'] },
  { pileId: 'machine-pistol', cardIds: ['we-038', 'we-039'] },
  { pileId: 'flashbang', cardIds: ['we-040'] },
  { pileId: 'grenades', cardIds: ['we-041', 'we-042'] },
  // Nightmare actions
  { pileId: 'lonewolf', cardIds: ['ac-032'] },
  { pileId: 'high-value', cardIds: ['ac-033'] },
  { pileId: 'rcpd', cardIds: ['ac-034'] },
  { pileId: 'pda', cardIds: ['ac-035'] },
  { pileId: 'toe-to-toe', cardIds: ['ac-036'] },
  { pileId: 'a-gift', cardIds: ['ac-037'] },
  { pileId: 'mind-control', cardIds: ['ac-038'] },
  { pileId: 'long-awaited-dawn', cardIds: ['ac-039'] },
  { pileId: 'vengeful', cardIds: ['ac-040'] },
  { pileId: 'symbol-of-evil', cardIds: ['ac-041'] },
];

/** Nightmare mansion deck (MA-054..MA-072 at their printed copies). */
export const NIGHTMARE_MANSION: ReadonlyArray<{ cardId: string; count: number }> = [
  { cardId: 'ma-054', count: 1 },
  { cardId: 'ma-055', count: 1 },
  { cardId: 'ma-056', count: 2 },
  { cardId: 'ma-057', count: 1 },
  { cardId: 'ma-058', count: 3 },
  { cardId: 'ma-059', count: 3 },
  { cardId: 'ma-060', count: 2 },
  { cardId: 'ma-061', count: 2 },
  { cardId: 'ma-062', count: 3 },
  { cardId: 'ma-063', count: 3 },
  { cardId: 'ma-064', count: 3 },
  { cardId: 'ma-065', count: 2 },
  { cardId: 'ma-066', count: 2 },
  { cardId: 'ma-067', count: 2 },
  { cardId: 'ma-068', count: 2 },
  { cardId: 'ma-069', count: 3 },
  { cardId: 'ma-070', count: 2 },
  { cardId: 'ma-071', count: 2 },
  { cardId: 'ma-072', count: 1 },
];

export const NIGHTMARE_SCENARIO_DEF = {
  id: 'nightmare' as ScenarioId,
  name: 'Nightmare',
  description: 'The Nightmare expansion scenario (RE4) â€” Nightmare weapons and actions, with a Mansion built from the Nightmare infected. Defeat Osmund Saddler to win.',
  piles: NIGHTMARE_PILES,
  mansionCards: NIGHTMARE_MANSION,
  winInfectedCardId: 'ma-054',
};

/**
 * Lobby option id for the Poison bundle. It is NOT a card â€” selecting it in the
 * Custom Cards picker enables the whole Poison sub-system with one check.
 */
export const POISON_OPTION_ID = 'poison';

/**
 * The cards the Poison bundle puts into the game (Manny's ruling):
 *  - EX-006 Web Spinner and EX-008 Yawn (2 copies each) go to the Mansion;
 *  - EX-007 Blue Herb gets a 5-card stack in the Resource Area;
 *  - EX-009 Poison is the shared-supply counter the two Infected attach.
 */
export const POISON_BUNDLE: readonly string[] = ['ex-006', 'ex-007', 'ex-008', 'ex-009'];

/** Expand lobby options ('poison') into the card ids they enable. */
export function expandCustomCards(ids: readonly string[]): readonly string[] {
  const out = new Set<string>();
  for (const id of ids) {
    if (id === POISON_OPTION_ID) {
      for (const cardId of POISON_BUNDLE) out.add(cardId);
    } else {
      out.add(id);
    }
  }
  return [...out];
}

/**
 * Lobby option: swap a scenario's BASIC RESOURCES for the Mercenaries set's.
 *
 * Every scenario defines the same three basic-resource roles â€” Ammo x10/x20/x30
 * (`am10`/`am20`/`am30`), the Handgun pile (`hg`) and the Knife pile (`kn`) â€”
 * but the Mercenaries set prints its own versions (Ammo x10/x20/x30 am-005..007,
 * Custom Standard Sidearm we-049, Reliable Blade we-050). The pile ID (and so
 * the board slot) is PRESERVED; only the CONTENTS are replaced.
 */
export const MERCENARIES_BASIC_RESOURCES: Readonly<Record<string, readonly string[]>> = {
  am10: ['am-005'],
  am20: ['am-006'],
  am30: ['am-007'],
  hg: ['we-049'],
  kn: ['we-050'],
};

/** The Mercenaries cards the replacement pulls in (for `cardsForScenario`). */
export const MERCENARIES_BASIC_RESOURCE_CARDS: readonly string[] = [
  'am-005',
  'am-006',
  'am-007',
  'we-049',
  'we-050',
];

/** The six Basic Resource pile ids every scenario shares. */
const BASIC_RESOURCE_PILE_IDS: ReadonlySet<string> = new Set(['am10', 'am20', 'am30', 'hg', 'kn', 'herb']);

/**
 * Versus Mode pile modification for a non-Versus scenario: add Back to Back
 * (AC-008) and Struggle for Survival (AC-012) as their own piles. When both are
 * new, drop two non-Basic piles so the Resource Area stays at the usual size.
 * The dedicated Versus scenarios already include one or both cards.
 */
function withVersusReactionPiles(
  base: ReadonlyArray<{ pileId: string; cardIds: readonly string[]; topFirst?: boolean }>,
): ReadonlyArray<{ pileId: string; cardIds: readonly string[]; topFirst?: boolean }> {
  const present = new Set(base.flatMap(p => p.cardIds));
  const extras: Array<{ pileId: string; cardIds: readonly string[] }> = [];
  if (!present.has('ac-008')) extras.push({ pileId: 'backtoback', cardIds: ['ac-008'] });
  if (!present.has('ac-012')) extras.push({ pileId: 'struggle', cardIds: ['ac-012'] });
  if (extras.length === 0) return base;
  const removable = base.filter(p => !BASIC_RESOURCE_PILE_IDS.has(p.pileId)).map(p => p.pileId);
  const drop = new Set(removable.slice(-extras.length));
  return [...base.filter(p => !drop.has(p.pileId)), ...extras];
}

export function isVersusScenario(id: ScenarioId | string | undefined): boolean {
  if (id === undefined) return false;
  return SCENARIOS.some(s => s.id === id && (s as ScenarioDef).versus === true);
}

/** Versus Mode may be switched on for any non-Back-For-More scenario. */
export function supportsVersusMode(id: ScenarioId): boolean {
  return !isBackForMoreScenario(id) && !isSpeedMiniScenario(id);
}

export function pilesForScenario(id: ScenarioId, opts?: { readonly customCards?: readonly string[]; readonly mercenariesBasicResources?: boolean; readonly infectionMode?: boolean; readonly versusMode?: boolean }): ReadonlyArray<{ pileId: string; cardIds: readonly string[]; topFirst?: boolean }> {
  // Back For More: the Resource Area is generated from the scenario's Resource
  // setup, not the generic pile picker.
  const b4mDef = b4mScenario(id);
  if (b4mDef !== undefined) {
    return b4mResourcePiles(b4mDef);
  }
  const found = SCENARIOS.find(s => s.id === id);
  if (found === undefined) {
    throw new Error(`unknown scenario: ${String(id)}`);
  }
  let base = found.piles;
  if (opts?.mercenariesBasicResources === true) {
    base = base.map(p => {
      const replacement = MERCENARIES_BASIC_RESOURCES[p.pileId];
      return replacement === undefined ? p : { pileId: p.pileId, cardIds: replacement };
    });
  }
  // Versus Mode on a non-Versus scenario (Premier rulebook p.18): add Back to
  // Back and Struggle for Survival, then remove two other Resource Piles to
  // keep the usual 18. The rules leave the removal "of your choice"; without
  // an extra pile-picker UI we deterministically drop the last two non-Basic
  // piles. The three dedicated Versus scenarios already list these cards.
  if (opts?.versusMode === true && !isVersusScenario(id)) {
    base = withVersusReactionPiles(base);
  }
  if (opts?.customCards === undefined && opts?.infectionMode !== true) {
    return base;
  }
  // Unofficial Expansion: custom cards that print a cost are REAL market cards
  // (EX-002/005/007) and need their own Resource Area pile. Infected/token/event
  // customs go to the Mansion (see setup), counters (EX-009) go to the shared
  // board supply, and characters/skills are never piled. A custom card flagged
  // `mansion` (IT-000 Antique Coin) is a Mansion card even though it prints a
  // cost, so it never gets a market pile.
  // Custom weapons (CW-*) are shuffled into the scenario pile whose cards share
  // the same primary weapon type (shotgun/knife/handgun/etc) instead of getting
  // their own pile.
  const known = new Set(base.flatMap(p => p.cardIds));
  const extra: { pileId: string; cardIds: readonly string[] }[] = [];
  // Track which base pile IDs have been merged with custom weapons so we can
  // exclude them from the final result (we'll add the merged version to extra).
  const mergedBasePileIds = new Set<string>();
  // Build a map of weapon type -> pileId for existing piles so custom weapons
  // can be merged into the matching pile.
  const typeToPile = new Map<string, string>();
  for (const pile of base) {
    for (const cardId of pile.cardIds) {
      const def = PREMIER_CARDS.find(c => c.id === cardId) ?? ALL_CARDS.find(c => c.id === cardId);
      if (def?.type === 'weapon' && def.weaponTags && def.weaponTags.length > 0) {
        // Use the first tag as the primary type for matching
        const primaryType = def.weaponTags[0];
        if (primaryType !== undefined && !typeToPile.has(primaryType)) {
          typeToPile.set(primaryType, pile.pileId);
        }
      }
    }
  }
  const expandedCustomCards = expandCustomCards(opts.customCards ?? []);
  // EX-001 Special Rocket Launcher Case is the sole source of EX-002: when the
  // Case is in the game the Launcher never sits in the Resource Area (the Case
  // holds its method; a market copy would double the supply). EX-002 ticked on
  // its OWN still gets its pile.
  const ex001Selected = expandedCustomCards.includes('ex-001');
  for (const cardId of expandedCustomCards) {
    const def = CUSTOM_CARDS.find(c => c.id === cardId);
    if (def === undefined) continue;
    if (cardId === 'ex-002' && ex001Selected) continue;
    if (def.mansion === true) continue;
    if (def.type === 'counter' || def.type === 'infected' || def.type === 'token' || def.type === 'event') continue;
    // Fan Locations live on the board (revealed by an Explore) and print no
    // market cost, so they never get a Resource Area pile.
    if (def.type === 'location') continue;
    if (def.type === 'character' || def.type === 'skill') continue;
    if (def.cost === undefined) continue;
    if (known.has(def.id)) continue;
    // Custom weapons: merge into the scenario pile with matching weapon type.
    // CW-037 Proximity Bomb is the exception (Manny's ruling): it gets its OWN
    // Resource Area pile of 5 (`custom-cw-037`) instead of folding into the
    // scenario's Explosive pile.
    if (def.type === 'weapon' && cardId !== 'cw-037' && def.weaponTags && def.weaponTags.length > 0) {
      const primaryType = def.weaponTags[0];
      if (primaryType !== undefined) {
        const matchingPileId = typeToPile.get(primaryType);
        if (matchingPileId !== undefined) {
          // Mark the base pile as merged so we exclude it from the final result
          mergedBasePileIds.add(matchingPileId);
          // Find or create the merged pile in extra
          const existingIdx = extra.findIndex(p => p.pileId === matchingPileId);
          if (existingIdx >= 0) {
            const existing = extra[existingIdx];
            if (existing !== undefined) {
              extra[existingIdx] = { pileId: existing.pileId, cardIds: [...existing.cardIds, def.id] };
            }
          } else {
            // Find in base and create merged version
            const basePile = base.find(p => p.pileId === matchingPileId);
            if (basePile !== undefined) {
              extra.push({ pileId: matchingPileId, cardIds: [...basePile.cardIds, def.id] });
            } else {
              extra.push({ pileId: `custom-${def.id}`, cardIds: [def.id] });
            }
          }
          continue;
        }
      }
    }
    extra.push({ pileId: `custom-${def.id}`, cardIds: [def.id] });
  }
  // INFECTION game mode: each of the three Outbreak action cards gets its
  // own Resource Area pile. A card the scenario already piles (ac-023 /
  // ac-026 on the Outbreak scenario) is skipped rather than duplicated.
  if (opts?.infectionMode === true) {
    for (const pile of INFECTION_ACTION_PILES) {
      const missing = pile.cardIds.filter(cardId => !known.has(cardId));
      if (missing.length > 0) extra.push({ pileId: pile.pileId, cardIds: missing });
    }
  }

  // Return base piles (excluding merged ones) plus extra piles
  const filteredBase = base.filter(p => !mergedBasePileIds.has(p.pileId));
  return [...filteredBase, ...extra];
}

export const STARTING_DECK: ReadonlyArray<{ cardId: string; count: number }> = [
  { cardId: 'am-001', count: 7 },
  { cardId: 'we-009', count: 1 },
  { cardId: 'we-004', count: 2 }
];

/**
 * Complete Scenario Booklet v2 — Mercenary Mode scenarios (pp.9-13) plus the
 * Mercenaries-set Story scenarios (p.9). Pile lists transcribed from the
 * booklet; paired weapons share one pile ("X & Y"). Mercenaries-set
 * scenarios use the Mercenaries Basic Resources (MERCENARIES_PILES' first
 * six); the rest use the Premier Basic Resources.
 */
const MERC_BASIC_PILES = MERCENARIES_PILES.slice(0, 6);
type PileList = ReadonlyArray<{ pileId: string; cardIds: readonly string[] }>;

export const QUICK_TACTICS_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-002', cardIds: ['ac-002'] }, { pileId: 'ac-042', cardIds: ['ac-042'] },
  { pileId: 'ac-046', cardIds: ['ac-046'] }, { pileId: 'ac-005', cardIds: ['ac-005'] },
  { pileId: 'ac-050', cardIds: ['ac-050'] }, { pileId: 'ac-012', cardIds: ['ac-012'] },
  { pileId: 'we-015-016', cardIds: ['we-015', 'we-016'] }, { pileId: 'we-045', cardIds: ['we-045'] },
  { pileId: 'we-044', cardIds: ['we-044'] }, { pileId: 'we-001', cardIds: ['we-001'] },
  { pileId: 'we-043', cardIds: ['we-043'] }, { pileId: 'we-013-014', cardIds: ['we-013', 'we-014'] },
];
export const WEAPON_CLUB_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-003', cardIds: ['ac-003'] },
  { pileId: 'we-015-016', cardIds: ['we-015', 'we-016'] }, { pileId: 'we-047', cardIds: ['we-047'] },
  { pileId: 'we-045', cardIds: ['we-045'] }, { pileId: 'we-046', cardIds: ['we-046'] },
  { pileId: 'we-044', cardIds: ['we-044'] }, { pileId: 'we-001', cardIds: ['we-001'] },
  { pileId: 'we-048', cardIds: ['we-048'] }, { pileId: 'we-043', cardIds: ['we-043'] },
  { pileId: 'we-013-014', cardIds: ['we-013', 'we-014'] }, { pileId: 'we-006', cardIds: ['we-006'] },
  { pileId: 'we-003', cardIds: ['we-003'] },
];
export const DRAW_POWER_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-044', cardIds: ['ac-044'] }, { pileId: 'ac-017', cardIds: ['ac-017'] },
  { pileId: 'ac-042', cardIds: ['ac-042'] }, { pileId: 'ac-015', cardIds: ['ac-015'] },
  { pileId: 'ac-046', cardIds: ['ac-046'] }, { pileId: 'ac-019', cardIds: ['ac-019'] },
  { pileId: 'we-025', cardIds: ['we-025'] }, { pileId: 'we-047', cardIds: ['we-047'] },
  { pileId: 'we-044', cardIds: ['we-044'] }, { pileId: 'we-043', cardIds: ['we-043'] },
  { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] }, { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] },
];
export const DIFFERENT_METHODS_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-047', cardIds: ['ac-047'] }, { pileId: 'ac-044', cardIds: ['ac-044'] },
  { pileId: 'ac-046', cardIds: ['ac-046'] }, { pileId: 'ac-050', cardIds: ['ac-050'] },
  { pileId: 'ac-051', cardIds: ['ac-051'] }, { pileId: 'ac-043', cardIds: ['ac-043'] },
  { pileId: 'we-025', cardIds: ['we-025'] }, { pileId: 'we-045', cardIds: ['we-045'] },
  { pileId: 'we-046', cardIds: ['we-046'] }, { pileId: 'we-024', cardIds: ['we-024'] },
  { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] }, { pileId: 'we-019', cardIds: ['we-019'] },
];
export const NEOPHYTE_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-047', cardIds: ['ac-047'] }, { pileId: 'ac-049', cardIds: ['ac-049'] },
  { pileId: 'ac-044', cardIds: ['ac-044'] }, { pileId: 'ac-042', cardIds: ['ac-042'] },
  { pileId: 'ac-046', cardIds: ['ac-046'] }, { pileId: 'ac-051', cardIds: ['ac-051'] },
  { pileId: 'ac-043', cardIds: ['ac-043'] },
  { pileId: 'we-047', cardIds: ['we-047'] }, { pileId: 'we-046', cardIds: ['we-046'] },
  { pileId: 'we-044', cardIds: ['we-044'] }, { pileId: 'we-048', cardIds: ['we-048'] },
  { pileId: 'we-043', cardIds: ['we-043'] },
];
export const STANDARD_PLAY_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-047', cardIds: ['ac-047'] }, { pileId: 'ac-044', cardIds: ['ac-044'] },
  { pileId: 'ac-046', cardIds: ['ac-046'] }, { pileId: 'ac-050', cardIds: ['ac-050'] },
  { pileId: 'ac-051', cardIds: ['ac-051'] }, { pileId: 'ac-043', cardIds: ['ac-043'] },
  { pileId: 'we-047', cardIds: ['we-047'] }, { pileId: 'we-045', cardIds: ['we-045'] },
  { pileId: 'we-046', cardIds: ['we-046'] }, { pileId: 'we-044', cardIds: ['we-044'] },
  { pileId: 'we-048', cardIds: ['we-048'] }, { pileId: 'we-043', cardIds: ['we-043'] },
];
export const EASY_ACTIONS_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-047', cardIds: ['ac-047'] }, { pileId: 'ac-049', cardIds: ['ac-049'] },
  { pileId: 'ac-044', cardIds: ['ac-044'] }, { pileId: 'ac-042', cardIds: ['ac-042'] },
  { pileId: 'ac-046', cardIds: ['ac-046'] }, { pileId: 'ac-050', cardIds: ['ac-050'] },
  { pileId: 'ac-051', cardIds: ['ac-051'] }, { pileId: 'ac-043', cardIds: ['ac-043'] },
  { pileId: 'we-047', cardIds: ['we-047'] }, { pileId: 'we-045', cardIds: ['we-045'] },
  { pileId: 'we-046', cardIds: ['we-046'] }, { pileId: 'we-044', cardIds: ['we-044'] },
  { pileId: 'we-048', cardIds: ['we-048'] }, { pileId: 'we-043', cardIds: ['we-043'] },
];
export const GIVEAWAY_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-044', cardIds: ['ac-044'] }, { pileId: 'ac-042', cardIds: ['ac-042'] },
  { pileId: 'ac-009', cardIds: ['ac-009'] }, { pileId: 'ac-003', cardIds: ['ac-003'] },
  { pileId: 'ac-051', cardIds: ['ac-051'] }, { pileId: 'ac-043', cardIds: ['ac-043'] },
  { pileId: 'we-047', cardIds: ['we-047'] }, { pileId: 'we-046', cardIds: ['we-046'] },
  { pileId: 'we-044', cardIds: ['we-044'] }, { pileId: 'we-001', cardIds: ['we-001'] },
  { pileId: 'we-048', cardIds: ['we-048'] }, { pileId: 'we-043', cardIds: ['we-043'] },
];
export const GOLDEN_STANDARD_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-044', cardIds: ['ac-044'] }, { pileId: 'ac-004', cardIds: ['ac-004'] },
  { pileId: 'ac-042', cardIds: ['ac-042'] }, { pileId: 'ac-010', cardIds: ['ac-010'] },
  { pileId: 'ac-005', cardIds: ['ac-005'] }, { pileId: 'ac-003', cardIds: ['ac-003'] },
  { pileId: 'ac-007', cardIds: ['ac-007'] },
  { pileId: 'we-047', cardIds: ['we-047'] }, { pileId: 'we-048', cardIds: ['we-048'] },
  { pileId: 'we-043', cardIds: ['we-043'] }, { pileId: 'we-013-014', cardIds: ['we-013', 'we-014'] },
  { pileId: 'we-006', cardIds: ['we-006'] },
];
export const INTERACTION_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-047', cardIds: ['ac-047'] }, { pileId: 'ac-044', cardIds: ['ac-044'] },
  { pileId: 'ac-017', cardIds: ['ac-017'] }, { pileId: 'ac-042', cardIds: ['ac-042'] },
  { pileId: 'ac-043', cardIds: ['ac-043'] }, { pileId: 'ac-018', cardIds: ['ac-018'] },
  { pileId: 'we-046', cardIds: ['we-046'] }, { pileId: 'we-044', cardIds: ['we-044'] },
  { pileId: 'we-048', cardIds: ['we-048'] }, { pileId: 'we-043', cardIds: ['we-043'] },
  { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] }, { pileId: 'we-019', cardIds: ['we-019'] },
];
export const BUYING_SPREE_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-047', cardIds: ['ac-047'] }, { pileId: 'ac-022', cardIds: ['ac-022'] },
  { pileId: 'ac-042', cardIds: ['ac-042'] }, { pileId: 'ac-021', cardIds: ['ac-021'] },
  { pileId: 'ac-014', cardIds: ['ac-014'] }, { pileId: 'ac-051', cardIds: ['ac-051'] },
  { pileId: 'we-025', cardIds: ['we-025'] }, { pileId: 'we-046', cardIds: ['we-046'] },
  { pileId: 'we-048', cardIds: ['we-048'] }, { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] },
  { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] }, { pileId: 'we-019', cardIds: ['we-019'] },
];
export const CONTROL_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-047', cardIds: ['ac-047'] }, { pileId: 'ac-042', cardIds: ['ac-042'] },
  { pileId: 'ac-011', cardIds: ['ac-011'] }, { pileId: 'ac-038', cardIds: ['ac-038'] },
  { pileId: 'ac-043', cardIds: ['ac-043'] }, { pileId: 'ac-018', cardIds: ['ac-018'] },
  { pileId: 'we-044', cardIds: ['we-044'] }, { pileId: 'we-041', cardIds: ['we-041'] },
  { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] }, { pileId: 'we-032-033', cardIds: ['we-032', 'we-033'] },
  { pileId: 'we-036-037', cardIds: ['we-036', 'we-037'] }, { pileId: 'we-006', cardIds: ['we-006'] },
];
export const BIG_INVENTORY_WINS_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-017', cardIds: ['ac-017'] }, { pileId: 'ac-032', cardIds: ['ac-032'] },
  { pileId: 'ac-029', cardIds: ['ac-029'] }, { pileId: 'ac-034', cardIds: ['ac-034'] },
  { pileId: 'ac-036', cardIds: ['ac-036'] },
  { pileId: 'we-024', cardIds: ['we-024'] }, { pileId: 'we-048', cardIds: ['we-048'] },
  { pileId: 'we-034', cardIds: ['we-034'] }, { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] },
  { pileId: 'we-006', cardIds: ['we-006'] }, { pileId: 'am-004', cardIds: ['am-004'] },
];
export const EVERY_WAY_OUT_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-044', cardIds: ['ac-044'] }, { pileId: 'ac-029', cardIds: ['ac-029'] },
  { pileId: 'ac-051', cardIds: ['ac-051'] }, { pileId: 'ac-036', cardIds: ['ac-036'] },
  { pileId: 'we-047', cardIds: ['we-047'] }, { pileId: 'we-046', cardIds: ['we-046'] },
  { pileId: 'we-044', cardIds: ['we-044'] }, { pileId: 'we-001', cardIds: ['we-001'] },
  { pileId: 'we-034', cardIds: ['we-034'] }, { pileId: 'we-032-033', cardIds: ['we-032', 'we-033'] },
];
export const INFESTED_POLICE_STATION_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-022', cardIds: ['ac-022'] }, { pileId: 'ac-017', cardIds: ['ac-017'] },
  { pileId: 'ac-039', cardIds: ['ac-039'] }, { pileId: 'ac-035', cardIds: ['ac-035'] },
  { pileId: 'ac-034', cardIds: ['ac-034'] }, { pileId: 'ac-036', cardIds: ['ac-036'] },
  { pileId: 'we-038-039', cardIds: ['we-038', 'we-039'] }, { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] },
  { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] }, { pileId: 'we-032-033', cardIds: ['we-032', 'we-033'] },
  { pileId: 'we-036-037', cardIds: ['we-036', 'we-037'] }, { pileId: 'we-019', cardIds: ['we-019'] },
];
export const INFESTED_GUN_SHOP_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-021', cardIds: ['ac-021'] }, { pileId: 'ac-015', cardIds: ['ac-015'] },
  { pileId: 'ac-039', cardIds: ['ac-039'] }, { pileId: 'ac-019', cardIds: ['ac-019'] },
  { pileId: 'we-035', cardIds: ['we-035'] }, { pileId: 'we-041', cardIds: ['we-041'] },
  { pileId: 'we-038-039', cardIds: ['we-038', 'we-039'] }, { pileId: 'we-034', cardIds: ['we-034'] },
  { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] }, { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] },
  { pileId: 'we-032-033', cardIds: ['we-032', 'we-033'] }, { pileId: 'we-036-037', cardIds: ['we-036', 'we-037'] },
];
export const INFESTED_SUPPLY_DEPOT_OUTBREAK_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-022', cardIds: ['ac-022'] }, { pileId: 'ac-017', cardIds: ['ac-017'] },
  { pileId: 'ac-021', cardIds: ['ac-021'] }, { pileId: 'ac-015', cardIds: ['ac-015'] },
  { pileId: 'ac-024', cardIds: ['ac-024'] }, { pileId: 'ac-019', cardIds: ['ac-019'] },
  { pileId: 'ac-018', cardIds: ['ac-018'] },
  { pileId: 'we-024', cardIds: ['we-024'] }, { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] },
  { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] }, { pileId: 'we-026-027', cardIds: ['we-026', 'we-027'] },
  { pileId: 'we-028', cardIds: ['we-028'] },
];
export const INFESTED_SHOPPING_MALL_OUTBREAK_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-022', cardIds: ['ac-022'] }, { pileId: 'ac-017', cardIds: ['ac-017'] },
  { pileId: 'ac-015', cardIds: ['ac-015'] }, { pileId: 'ac-013', cardIds: ['ac-013'] },
  { pileId: 'ac-019', cardIds: ['ac-019'] }, { pileId: 'ac-014', cardIds: ['ac-014'] },
  { pileId: 'we-029-030', cardIds: ['we-029', 'we-030'] }, { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] },
  { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] }, { pileId: 'we-019', cardIds: ['we-019'] },
  { pileId: 'it-004', cardIds: ['it-004'] }, { pileId: 'am-004', cardIds: ['am-004'] },
];
export const SACRIFICE_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-037', cardIds: ['ac-037'] }, { pileId: 'ac-010', cardIds: ['ac-010'] },
  { pileId: 'ac-003', cardIds: ['ac-003'] }, { pileId: 'ac-041', cardIds: ['ac-041'] },
  { pileId: 'ac-036', cardIds: ['ac-036'] }, { pileId: 'ac-040', cardIds: ['ac-040'] },
  { pileId: 'we-001', cardIds: ['we-001'] }, { pileId: 'we-038-039', cardIds: ['we-038', 'we-039'] },
  { pileId: 'we-034', cardIds: ['we-034'] }, { pileId: 'we-032-033', cardIds: ['we-032', 'we-033'] },
  { pileId: 'we-036-037', cardIds: ['we-036', 'we-037'] }, { pileId: 'we-006', cardIds: ['we-006'] },
];
export const SLUGGISH_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-037', cardIds: ['ac-037'] }, { pileId: 'ac-009', cardIds: ['ac-009'] },
  { pileId: 'ac-038', cardIds: ['ac-038'] }, { pileId: 'ac-010', cardIds: ['ac-010'] },
  { pileId: 'ac-035', cardIds: ['ac-035'] }, { pileId: 'ac-006', cardIds: ['ac-006'] },
  { pileId: 'we-041', cardIds: ['we-041'] }, { pileId: 'we-038-039', cardIds: ['we-038', 'we-039'] },
  { pileId: 'we-013-014', cardIds: ['we-013', 'we-014'] }, { pileId: 'we-032-033', cardIds: ['we-032', 'we-033'] },
  { pileId: 'we-036-037', cardIds: ['we-036', 'we-037'] }, { pileId: 'we-006', cardIds: ['we-006'] },
];
export const ZOMBIE_HUNTERS_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-002', cardIds: ['ac-002'] }, { pileId: 'ac-004', cardIds: ['ac-004'] },
  { pileId: 'ac-033', cardIds: ['ac-033'] }, { pileId: 'ac-009', cardIds: ['ac-009'] },
  { pileId: 'ac-039', cardIds: ['ac-039'] }, { pileId: 'ac-003', cardIds: ['ac-003'] },
  { pileId: 'ac-036', cardIds: ['ac-036'] },
  { pileId: 'we-015-016', cardIds: ['we-015', 'we-016'] }, { pileId: 'we-038-039', cardIds: ['we-038', 'we-039'] },
  { pileId: 'we-034', cardIds: ['we-034'] }, { pileId: 'we-013-014', cardIds: ['we-013', 'we-014'] },
  { pileId: 'we-036-037', cardIds: ['we-036', 'we-037'] },
];
export const INFESTED_SHOPPING_MALL_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-022', cardIds: ['ac-022'] }, { pileId: 'ac-017', cardIds: ['ac-017'] },
  { pileId: 'ac-021', cardIds: ['ac-021'] }, { pileId: 'ac-015', cardIds: ['ac-015'] },
  { pileId: 'ac-013', cardIds: ['ac-013'] }, { pileId: 'ac-019', cardIds: ['ac-019'] },
  { pileId: 'ac-014', cardIds: ['ac-014'] },
  { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] }, { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] },
  { pileId: 'we-019', cardIds: ['we-019'] }, { pileId: 'it-004', cardIds: ['it-004'] },
  { pileId: 'am-004', cardIds: ['am-004'] },
];
export const SPECIAL_FORCES_OUTBREAK_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-002', cardIds: ['ac-002'] }, { pileId: 'ac-010', cardIds: ['ac-010'] },
  { pileId: 'ac-029', cardIds: ['ac-029'] }, { pileId: 'ac-005', cardIds: ['ac-005'] },
  { pileId: 'ac-030', cardIds: ['ac-030'] }, { pileId: 'ac-003', cardIds: ['ac-003'] },
  { pileId: 'ac-007', cardIds: ['ac-007'] },
  { pileId: 'we-011-012', cardIds: ['we-011', 'we-012'] }, { pileId: 'we-001', cardIds: ['we-001'] },
  { pileId: 'we-013-014', cardIds: ['we-013', 'we-014'] }, { pileId: 'we-006', cardIds: ['we-006'] },
  { pileId: 'it-003', cardIds: ['it-003'] },
];
export const JACK_OF_ALL_TRADES_OUTBREAK_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-002', cardIds: ['ac-002'] }, { pileId: 'ac-004', cardIds: ['ac-004'] },
  { pileId: 'ac-024', cardIds: ['ac-024'] }, { pileId: 'ac-009', cardIds: ['ac-009'] },
  { pileId: 'ac-029', cardIds: ['ac-029'] }, { pileId: 'ac-030', cardIds: ['ac-030'] },
  { pileId: 'ac-003', cardIds: ['ac-003'] },
  { pileId: 'we-011-012', cardIds: ['we-011', 'we-012'] }, { pileId: 'we-015-016', cardIds: ['we-015', 'we-016'] },
  { pileId: 'we-001', cardIds: ['we-001'] }, { pileId: 'we-013-014', cardIds: ['we-013', 'we-014'] },
  { pileId: 'we-006', cardIds: ['we-006'] },
];
export const LIMITED_MOVEMENT_OUTBREAK_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-002', cardIds: ['ac-002'] }, { pileId: 'ac-024', cardIds: ['ac-024'] },
  { pileId: 'ac-009', cardIds: ['ac-009'] }, { pileId: 'ac-011', cardIds: ['ac-011'] },
  { pileId: 'ac-030', cardIds: ['ac-030'] }, { pileId: 'ac-003', cardIds: ['ac-003'] },
  { pileId: 'ac-006', cardIds: ['ac-006'] },
  { pileId: 'we-011-012', cardIds: ['we-011', 'we-012'] }, { pileId: 'we-015-016', cardIds: ['we-015', 'we-016'] },
  { pileId: 'we-001', cardIds: ['we-001'] }, { pileId: 'we-029-030', cardIds: ['we-029', 'we-030'] },
  { pileId: 'we-013-014', cardIds: ['we-013', 'we-014'] },
];
export const INFESTED_SUPPLY_DEPOT_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-016', cardIds: ['ac-016'] }, { pileId: 'ac-022', cardIds: ['ac-022'] },
  { pileId: 'ac-017', cardIds: ['ac-017'] }, { pileId: 'ac-021', cardIds: ['ac-021'] },
  { pileId: 'ac-015', cardIds: ['ac-015'] }, { pileId: 'ac-019', cardIds: ['ac-019'] },
  { pileId: 'ac-018', cardIds: ['ac-018'] },
  { pileId: 'we-024', cardIds: ['we-024'] }, { pileId: 'we-017-018g', cardIds: ['we-017', 'we-018g'] },
  { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] }, { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] },
  { pileId: 'we-019', cardIds: ['we-019'] },
];

/**
 * Complete Scenario Booklet v2 — Nightmare-set Story Mode scenarios
 * (pp.5,7,8): Premier + Nightmare, Alliance + Nightmare, and the combined
 * Premier + Alliance + Outbreak + Nightmare setups, on the Nightmare
 * mansion. Booklet "Desperate Escape" is ac-022 Desperate Forces (the only
 * desperate-named Alliance action); "Night Scope Rocket Launcher" is the
 * premier Rocket Launcher (we-008), matching the Versus implementation.
 */
export const BIGGER_IS_BETTER_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-002', cardIds: ['ac-002'] }, { pileId: 'ac-004', cardIds: ['ac-004'] },
  { pileId: 'ac-033', cardIds: ['ac-033'] }, { pileId: 'ac-032', cardIds: ['ac-032'] },
  { pileId: 'ac-010', cardIds: ['ac-010'] }, { pileId: 'ac-003', cardIds: ['ac-003'] },
  { pileId: 'ac-006', cardIds: ['ac-006'] }, { pileId: 'ac-036', cardIds: ['ac-036'] },
  { pileId: 'we-015-016', cardIds: ['we-015', 'we-016'] }, { pileId: 'we-035', cardIds: ['we-035'] },
  { pileId: 'we-002', cardIds: ['we-002'] }, { pileId: 'we-013-014', cardIds: ['we-013', 'we-014'] },
];
export const SURGING_FORWARD_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-002', cardIds: ['ac-002'] }, { pileId: 'ac-038', cardIds: ['ac-038'] },
  { pileId: 'ac-034', cardIds: ['ac-034'] }, { pileId: 'ac-005', cardIds: ['ac-005'] },
  { pileId: 'ac-003', cardIds: ['ac-003'] }, { pileId: 'ac-036', cardIds: ['ac-036'] },
  { pileId: 'we-035', cardIds: ['we-035'] }, { pileId: 'we-002', cardIds: ['we-002'] },
  { pileId: 'we-038-039', cardIds: ['we-038', 'we-039'] }, { pileId: 'we-013-014', cardIds: ['we-013', 'we-014'] },
  { pileId: 'we-032-033', cardIds: ['we-032', 'we-033'] }, { pileId: 'we-036-037', cardIds: ['we-036', 'we-037'] },
];
export const AMBITION_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-037', cardIds: ['ac-037'] }, { pileId: 'ac-002', cardIds: ['ac-002'] },
  { pileId: 'ac-038', cardIds: ['ac-038'] }, { pileId: 'ac-010', cardIds: ['ac-010'] },
  { pileId: 'ac-035', cardIds: ['ac-035'] }, { pileId: 'ac-041', cardIds: ['ac-041'] },
  { pileId: 'ac-040', cardIds: ['ac-040'] },
  { pileId: 'we-038-039', cardIds: ['we-038', 'we-039'] }, { pileId: 'we-034', cardIds: ['we-034'] },
  { pileId: 'we-013-014', cardIds: ['we-013', 'we-014'] }, { pileId: 'we-036-037', cardIds: ['we-036', 'we-037'] },
  { pileId: 'we-006', cardIds: ['we-006'] },
];
export const BIOHAZARD_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-037', cardIds: ['ac-037'] }, { pileId: 'ac-022', cardIds: ['ac-022'] },
  { pileId: 'ac-017', cardIds: ['ac-017'] }, { pileId: 'ac-033', cardIds: ['ac-033'] },
  { pileId: 'ac-035', cardIds: ['ac-035'] }, { pileId: 'ac-034', cardIds: ['ac-034'] },
  { pileId: 'ac-041', cardIds: ['ac-041'] }, { pileId: 'ac-036', cardIds: ['ac-036'] },
  { pileId: 'we-035', cardIds: ['we-035'] }, { pileId: 'we-038-039', cardIds: ['we-038', 'we-039'] },
  { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] }, { pileId: 'we-036-037', cardIds: ['we-036', 'we-037'] },
];
export const LOADED_FOR_BEAR_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-017', cardIds: ['ac-017'] }, { pileId: 'ac-021', cardIds: ['ac-021'] },
  { pileId: 'ac-015', cardIds: ['ac-015'] }, { pileId: 'ac-019', cardIds: ['ac-019'] },
  { pileId: 'we-035', cardIds: ['we-035'] }, { pileId: 'we-024', cardIds: ['we-024'] },
  { pileId: 'we-041', cardIds: ['we-041'] }, { pileId: 'we-034', cardIds: ['we-034'] },
  { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] }, { pileId: 'we-032-033', cardIds: ['we-032', 'we-033'] },
  { pileId: 'we-036-037', cardIds: ['we-036', 'we-037'] }, { pileId: 'am-004', cardIds: ['am-004'] },
];
export const GRIEFING_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-037', cardIds: ['ac-037'] }, { pileId: 'ac-039', cardIds: ['ac-039'] },
  { pileId: 'ac-038', cardIds: ['ac-038'] }, { pileId: 'ac-019', cardIds: ['ac-019'] },
  { pileId: 'ac-036', cardIds: ['ac-036'] }, { pileId: 'ac-018', cardIds: ['ac-018'] },
  { pileId: 'we-035', cardIds: ['we-035'] }, { pileId: 'we-040', cardIds: ['we-040'] },
  { pileId: 'we-034', cardIds: ['we-034'] }, { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] },
  { pileId: 'we-032-033', cardIds: ['we-032', 'we-033'] }, { pileId: 'we-036-037', cardIds: ['we-036', 'we-037'] },
];
export const HOARDING_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-017', cardIds: ['ac-017'] }, { pileId: 'ac-033', cardIds: ['ac-033'] },
  { pileId: 'ac-032', cardIds: ['ac-032'] }, { pileId: 'ac-034', cardIds: ['ac-034'] },
  { pileId: 'ac-036', cardIds: ['ac-036'] }, { pileId: 'ac-040', cardIds: ['ac-040'] },
  { pileId: 'we-042', cardIds: ['we-042'] }, { pileId: 'we-038-039', cardIds: ['we-038', 'we-039'] },
  { pileId: 'we-034', cardIds: ['we-034'] }, { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] },
  { pileId: 'we-032-033', cardIds: ['we-032', 'we-033'] }, { pileId: 'we-019', cardIds: ['we-019'] },
];
export const DISPOSABLE_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-022', cardIds: ['ac-022'] }, { pileId: 'ac-017', cardIds: ['ac-017'] },
  { pileId: 'ac-010', cardIds: ['ac-010'] }, { pileId: 'ac-034', cardIds: ['ac-034'] },
  { pileId: 'ac-003', cardIds: ['ac-003'] }, { pileId: 'ac-006', cardIds: ['ac-006'] },
  { pileId: 'we-040', cardIds: ['we-040'] }, { pileId: 'we-041', cardIds: ['we-041'] },
  { pileId: 'we-042', cardIds: ['we-042'] }, { pileId: 'we-029-030', cardIds: ['we-029', 'we-030'] },
  { pileId: 'we-008', cardIds: ['we-008'] }, { pileId: 'am-004', cardIds: ['am-004'] },
];
export const MILLIONAIRE_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-017', cardIds: ['ac-017'] }, { pileId: 'ac-021', cardIds: ['ac-021'] },
  { pileId: 'ac-033', cardIds: ['ac-033'] }, { pileId: 'ac-009', cardIds: ['ac-009'] },
  { pileId: 'ac-003', cardIds: ['ac-003'] }, { pileId: 'ac-006', cardIds: ['ac-006'] },
  { pileId: 'ac-036', cardIds: ['ac-036'] },
  { pileId: 'we-024', cardIds: ['we-024'] }, { pileId: 'we-029-030', cardIds: ['we-029', 'we-030'] },
  { pileId: 'we-034', cardIds: ['we-034'] }, { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] },
  { pileId: 'am-004', cardIds: ['am-004'] },
];
export const COMPETITIVE_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-002', cardIds: ['ac-002'] }, { pileId: 'ac-017', cardIds: ['ac-017'] },
  { pileId: 'ac-021', cardIds: ['ac-021'] }, { pileId: 'ac-026', cardIds: ['ac-026'] },
  { pileId: 'ac-029', cardIds: ['ac-029'] }, { pileId: 'ac-003', cardIds: ['ac-003'] },
  { pileId: 'ac-006', cardIds: ['ac-006'] },
  { pileId: 'we-035', cardIds: ['we-035'] }, { pileId: 'we-034', cardIds: ['we-034'] },
  { pileId: 'we-008', cardIds: ['we-008'] }, { pileId: 'we-032-033', cardIds: ['we-032', 'we-033'] },
  { pileId: 'we-028', cardIds: ['we-028'] },
];

/**
 * Complete Scenario Booklet v2 — Outbreak Mode scenarios (pp.4-5). All play
 * on the Outbreak mansion with Outbreak mode rules (Infection Deck/levels,
 * Tyrant T-002 win condition); `outbreak: true` on the def turns that on.
 */
export const DAWN_OF_NIGHTMARES_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-022', cardIds: ['ac-022'] }, { pileId: 'ac-017', cardIds: ['ac-017'] },
  { pileId: 'ac-021', cardIds: ['ac-021'] }, { pileId: 'ac-024', cardIds: ['ac-024'] },
  { pileId: 'ac-026', cardIds: ['ac-026'] }, { pileId: 'ac-023', cardIds: ['ac-023'] },
  { pileId: 'ac-019', cardIds: ['ac-019'] }, { pileId: 'ac-025', cardIds: ['ac-025'] },
  { pileId: 'we-029-030', cardIds: ['we-029', 'we-030'] }, { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] },
  { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] }, { pileId: 'we-019', cardIds: ['we-019'] },
];
export const QUICK_GAME_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-017', cardIds: ['ac-017'] }, { pileId: 'ac-021', cardIds: ['ac-021'] },
  { pileId: 'ac-015', cardIds: ['ac-015'] }, { pileId: 'ac-029', cardIds: ['ac-029'] },
  { pileId: 'ac-019', cardIds: ['ac-019'] }, { pileId: 'ac-030', cardIds: ['ac-030'] },
  { pileId: 'we-025', cardIds: ['we-025'] }, { pileId: 'we-024', cardIds: ['we-024'] },
  { pileId: 'we-029-030', cardIds: ['we-029', 'we-030'] }, { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] },
  { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] }, { pileId: 'am-004', cardIds: ['am-004'] },
];
export const TROUBLE_AROUND_EVERY_CORNER_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-021', cardIds: ['ac-021'] }, { pileId: 'ac-024', cardIds: ['ac-024'] },
  { pileId: 'ac-019', cardIds: ['ac-019'] }, { pileId: 'ac-031', cardIds: ['ac-031'] },
  { pileId: 'ac-018', cardIds: ['ac-018'] }, { pileId: 'ac-025', cardIds: ['ac-025'] },
  { pileId: 'we-025', cardIds: ['we-025'] }, { pileId: 'we-029-030', cardIds: ['we-029', 'we-030'] },
  { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] }, { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] },
  { pileId: 'we-026-027', cardIds: ['we-026', 'we-027'] }, { pileId: 'we-028', cardIds: ['we-028'] },
];
export const RESIDENT_REAPER_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-017', cardIds: ['ac-017'] }, { pileId: 'ac-026', cardIds: ['ac-026'] },
  { pileId: 'ac-019', cardIds: ['ac-019'] },
  { pileId: 'we-025', cardIds: ['we-025'] }, { pileId: 'we-024', cardIds: ['we-024'] },
  { pileId: 'we-017', cardIds: ['we-017'] }, { pileId: 'we-029-030', cardIds: ['we-029', 'we-030'] },
  { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] }, { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] },
  { pileId: 'we-026-027', cardIds: ['we-026', 'we-027'] }, { pileId: 'we-028', cardIds: ['we-028'] },
  { pileId: 'we-019', cardIds: ['we-019'] },
];
export const EXPLOSIONS_AND_FLAMES_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-027', cardIds: ['ac-027'] }, { pileId: 'ac-022', cardIds: ['ac-022'] },
  { pileId: 'ac-003', cardIds: ['ac-003'] },
  { pileId: 'we-024', cardIds: ['we-024'] }, { pileId: 'we-001', cardIds: ['we-001'] },
  { pileId: 'we-002', cardIds: ['we-002'] }, { pileId: 'we-008', cardIds: ['we-008'] },
  { pileId: 'we-022-023', cardIds: ['we-022', 'we-023'] }, { pileId: 'we-026-027', cardIds: ['we-026', 'we-027'] },
  { pileId: 'we-028', cardIds: ['we-028'] }, { pileId: 'we-003', cardIds: ['we-003'] },
  { pileId: 'am-004', cardIds: ['am-004'] },
];
export const INFECTION_BALANCE_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-027', cardIds: ['ac-027'] }, { pileId: 'ac-002', cardIds: ['ac-002'] },
  { pileId: 'ac-004', cardIds: ['ac-004'] }, { pileId: 'ac-026', cardIds: ['ac-026'] },
  { pileId: 'ac-009', cardIds: ['ac-009'] }, { pileId: 'ac-010', cardIds: ['ac-010'] },
  { pileId: 'ac-023', cardIds: ['ac-023'] }, { pileId: 'ac-003', cardIds: ['ac-003'] },
  { pileId: 'we-015-016', cardIds: ['we-015', 'we-016'] }, { pileId: 'we-029-030', cardIds: ['we-029', 'we-030'] },
  { pileId: 'we-002', cardIds: ['we-002'] }, { pileId: 'we-013-014', cardIds: ['we-013', 'we-014'] },
];
export const DUPLICITY_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-002', cardIds: ['ac-002'] }, { pileId: 'ac-004', cardIds: ['ac-004'] },
  { pileId: 'ac-026', cardIds: ['ac-026'] }, { pileId: 'ac-005', cardIds: ['ac-005'] },
  { pileId: 'ac-030', cardIds: ['ac-030'] }, { pileId: 'ac-003', cardIds: ['ac-003'] },
  { pileId: 'we-015', cardIds: ['we-015'] }, { pileId: 'we-029-030', cardIds: ['we-029', 'we-030'] },
  { pileId: 'we-013-014', cardIds: ['we-013', 'we-014'] }, { pileId: 'we-026-027', cardIds: ['we-026', 'we-027'] },
  { pileId: 'we-028', cardIds: ['we-028'] }, { pileId: 'we-003', cardIds: ['we-003'] },
];
export const EMBRACE_THE_DARKNESS_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-027', cardIds: ['ac-027'] }, { pileId: 'ac-002', cardIds: ['ac-002'] },
  { pileId: 'ac-028', cardIds: ['ac-028'] }, { pileId: 'ac-010', cardIds: ['ac-010'] },
  { pileId: 'ac-023', cardIds: ['ac-023'] }, { pileId: 'ac-003', cardIds: ['ac-003'] },
  { pileId: 'ac-031', cardIds: ['ac-031'] },
  { pileId: 'we-015-016', cardIds: ['we-015', 'we-016'] }, { pileId: 'we-001', cardIds: ['we-001'] },
  { pileId: 'we-013-014', cardIds: ['we-013', 'we-014'] }, { pileId: 'we-006', cardIds: ['we-006'] },
  { pileId: 'we-003', cardIds: ['we-003'] },
];

/**
 * Complete Scenario Booklet v2 — the two Outbreak Mode scenarios printed on
 * p.3 (Premier + Alliance + Outbreak). Same Outbreak mansion and rules as the
 * pp.4-5 scenarios above; pile lists transcribed from the booklet.
 */
export const MEGA_MONEY_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-021', cardIds: ['ac-021'] }, { pileId: 'ac-009', cardIds: ['ac-009'] },
  { pileId: 'ac-029', cardIds: ['ac-029'] }, { pileId: 'ac-030', cardIds: ['ac-030'] },
  { pileId: 'ac-003', cardIds: ['ac-003'] }, { pileId: 'ac-006', cardIds: ['ac-006'] },
  { pileId: 'we-024', cardIds: ['we-024'] }, { pileId: 'we-029-030', cardIds: ['we-029', 'we-030'] },
  { pileId: 'we-002', cardIds: ['we-002'] }, { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] },
  { pileId: 'we-006', cardIds: ['we-006'] }, { pileId: 'am-004', cardIds: ['am-004'] },
];
export const A_GUN_IS_A_GUN_PILES: PileList = [
  ...PREMIER_BASIC_RESOURCE_PILES,
  { pileId: 'ac-004', cardIds: ['ac-004'] }, { pileId: 'ac-021', cardIds: ['ac-021'] },
  { pileId: 'ac-028', cardIds: ['ac-028'] }, { pileId: 'ac-023', cardIds: ['ac-023'] },
  { pileId: 'ac-003', cardIds: ['ac-003'] }, { pileId: 'ac-025', cardIds: ['ac-025'] },
  // Every Weapon type shares a Resource Pile with its paired family.
  { pileId: 'we-011-012-022-023', cardIds: ['we-011', 'we-012', 'we-022', 'we-023'] },
  { pileId: 'we-025-026-027', cardIds: ['we-025', 'we-026', 'we-027'] },
  { pileId: 'we-015-016-019', cardIds: ['we-015', 'we-016', 'we-019'] },
  { pileId: 'grenade-launcher-flash', cardIds: ['we-001', 'we-018g', 'we-017'] },
  { pileId: 'we-029-030-006', cardIds: ['we-029', 'we-030', 'we-006'] },
  { pileId: 'we-013-014-020-021', cardIds: ['we-013', 'we-014', 'we-020', 'we-021'] },
];

/**
 * Complete Scenario Booklet v2 — Skill System Modification scenarios (p.6):
 * designed to introduce the Skill System, so the draft always runs for
 * them. All use the Mercenaries Basic Resources (MERC_BASIC_PILES).
 */
export const ADDITIONAL_BENEFITS_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-047', cardIds: ['ac-047'] }, { pileId: 'ac-048', cardIds: ['ac-048'] },
  { pileId: 'ac-049', cardIds: ['ac-049'] }, { pileId: 'ac-044', cardIds: ['ac-044'] },
  { pileId: 'ac-045', cardIds: ['ac-045'] }, { pileId: 'ac-051', cardIds: ['ac-051'] },
  { pileId: 'we-047', cardIds: ['we-047'] }, { pileId: 'we-045', cardIds: ['we-045'] },
  { pileId: 'we-046', cardIds: ['we-046'] }, { pileId: 'we-044', cardIds: ['we-044'] },
  { pileId: 'we-048', cardIds: ['we-048'] }, { pileId: 'we-043', cardIds: ['we-043'] },
];
export const HAND_TO_HAND_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-047', cardIds: ['ac-047'] }, { pileId: 'ac-048', cardIds: ['ac-048'] },
  { pileId: 'ac-045', cardIds: ['ac-045'] }, { pileId: 'ac-046', cardIds: ['ac-046'] },
  { pileId: 'ac-051', cardIds: ['ac-051'] }, { pileId: 'ac-043', cardIds: ['ac-043'] },
  { pileId: 'we-047', cardIds: ['we-047'] }, { pileId: 'we-045', cardIds: ['we-045'] },
  { pileId: 'we-046', cardIds: ['we-046'] }, { pileId: 'we-044', cardIds: ['we-044'] },
  { pileId: 'we-048', cardIds: ['we-048'] }, { pileId: 'we-043', cardIds: ['we-043'] },
];
export const LAW_OF_THIEVES_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-048', cardIds: ['ac-048'] }, { pileId: 'ac-049', cardIds: ['ac-049'] },
  { pileId: 'ac-004', cardIds: ['ac-004'] }, { pileId: 'ac-005', cardIds: ['ac-005'] },
  { pileId: 'ac-003', cardIds: ['ac-003'] }, { pileId: 'ac-043', cardIds: ['ac-043'] },
  { pileId: 'we-047', cardIds: ['we-047'] }, { pileId: 'we-045', cardIds: ['we-045'] },
  { pileId: 'we-046', cardIds: ['we-046'] }, { pileId: 'we-044', cardIds: ['we-044'] },
  { pileId: 'we-001', cardIds: ['we-001'] }, { pileId: 'we-043', cardIds: ['we-043'] },
];
export const OLD_MEETS_NEW_PILES: PileList = [
  ...MERC_BASIC_PILES,
  { pileId: 'ac-048', cardIds: ['ac-048'] }, { pileId: 'ac-042', cardIds: ['ac-042'] },
  { pileId: 'ac-015', cardIds: ['ac-015'] }, { pileId: 'ac-019', cardIds: ['ac-019'] },
  { pileId: 'ac-051', cardIds: ['ac-051'] }, { pileId: 'ac-018', cardIds: ['ac-018'] },
  { pileId: 'we-025', cardIds: ['we-025'] }, { pileId: 'we-047', cardIds: ['we-047'] },
  { pileId: 'we-045', cardIds: ['we-045'] }, { pileId: 'we-044', cardIds: ['we-044'] },
  { pileId: 'we-020-021', cardIds: ['we-020', 'we-021'] }, { pileId: 'we-019', cardIds: ['we-019'] },
];

/** Scenarios whose Basic Resources are the Mercenaries printings (their
 *  starting inventories swap to am-005 / we-049 / we-050 automatically). */
const MERCENARIES_BASIC_SCENARIOS: ReadonlySet<ScenarioId> = new Set([
  'quickTactics', 'weaponClub', 'drawPower', 'differentMethods',
  'neophyte', 'standardPlay', 'easyActions', 'giveaway',
  'goldenStandard', 'interaction', 'buyingSpree', 'control',
  'bigInventoryWins', 'everyWayOut',
  'additionalBenefits', 'handToHand', 'lawOfThieves', 'oldMeetsNew',
]);

export function scenarioUsesMercenariesBasics(id: ScenarioId | string | undefined): boolean {
  return id !== undefined && MERCENARIES_BASIC_SCENARIOS.has(id as ScenarioId);
}

export const SCENARIOS = [
  {
    id: 'firstTimer',
    name: 'First Timer',
    description: 'The starter scenario â€” a guided intro with The Merchant and Six Shooter.',
    piles: FIRST_TIMER_PILES,
    mansionCards: STANDARD_MANSION_DECK,
  },
  {
    id: 'classicHorror',
    name: 'Classic Horror',
    description: 'The base-game scenario â€” Item Management, First Aid Spray, Longbow and Submission for the classic RE arsenal.',
    piles: CLASSIC_HORROR_PILES,
    mansionCards: STANDARD_MANSION_DECK,
  },
  {
    id: 'spyGames',
    name: 'Spy Games',
    description: 'Master of Unlocking lets you steal weapons from other survivors â€” plus Ominous Battle and Six Shooter.',
    piles: SPY_GAMES_PILES,
    mansionCards: STANDARD_MANSION_DECK,
  },
  {
    id: 'whaddyaBuyin',
    name: 'Whaddya Buyin?',
    description: 'The Merchant appears â€” bargain-hunter economy with Reload, Master of Unlocking and the full rifle lineup.',
    piles: WHADDYA_BUYIN_PILES,
    mansionCards: STANDARD_MANSION_DECK,
  },
  {
    id: 'battleHardenedVeteran',
    name: 'Battle Hardened Veteran',
    description: 'A final surge of Infected â€” Deadly Aim, Merchant and Umbrella Corp with every major weapon.',
    piles: BATTLE_HARDENED_VETERAN_PILES,
  },
  {
    id: 'specialForces',
    name: 'Special Forces (Mercenary)',
    description: 'Premier Mercenary Mode â€” fast weapons and heavy firepower. Teams race the 15-turn clock for the highest Combo score.',
    piles: SPECIAL_FORCES_PILES,
    mansionCards: PREMIER_MERCENARY_MANSION_DECK,
    mercenary: true,
  },
  {
    id: 'limitedMovement',
    name: 'Limited Movement (Mercenary)',
    description: 'Premier Mercenary Mode â€” one or two Actions per turn, so make every card count. Teams race the 15-turn clock.',
    piles: LIMITED_MOVEMENT_PILES,
    mansionCards: PREMIER_MERCENARY_MANSION_DECK,
    mercenary: true,
  },
  {
    id: 'jackOfAllTrades',
    name: 'Jack Of All Trades (Mercenary)',
    description: 'Premier Mercenary Mode â€” a little of everything, with Reload and The Merchant. Teams race the 15-turn clock.',
    piles: JACK_OF_ALL_TRADES_PILES,
    mansionCards: PREMIER_MERCENARY_MANSION_DECK,
    mercenary: true,
  },
  {
    id: 'quickAndEasy',
    name: 'Quick and Easy (Versus)',
    description: 'Premier Versus Mode â€” a lean, fast Resource Area. No Mansion: spend Explores attacking the other survivors. First to 3 Decorations wins.',
    piles: QUICK_AND_EASY_PILES,
    mansionCards: [],
    versus: true,
  },
  {
    id: 'bigGunsBigExplosions',
    name: 'Big Guns, Big Explosions (Versus)',
    description: 'Premier Versus Mode â€” heavy weapons, explosives and defensive reactions. No Mansion; first to 3 Decorations wins.',
    piles: BIG_GUNS_BIG_EXPLOSIONS_PILES,
    mansionCards: [],
    versus: true,
  },
  {
    id: 'iveCoveredWars',
    name: "I've Covered Wars (Versus)",
    description: 'Premier Versus Mode â€” the Rocket Launcher and Gatling Gun join the 19 Resource Piles. No Mansion; first to 3 Decorations wins.',
    piles: IVE_COVERED_WARS_PILES,
    mansionCards: [],
    versus: true,
  },
  INITIAL_HORROR_SCENARIO_DEF,
  BOUND_ADVANCE_SCENARIO_DEF,
  BACKLOG_SCENARIO_DEF,
  FAST_ACTION_SCENARIO_DEF,
  LETHAL_INJECTION_SCENARIO_DEF,
  TOP_OF_THE_CLASS_SCENARIO_DEF,
  PARTNERS_IN_ESCAPE_SCENARIO_DEF,
  A_LITTLE_GUN_SCENARIO_DEF,
  TACTICAL_ADVANCE_SCENARIO_DEF,
  OUTBREAK_SCENARIO_DEF,
  MERCENARIES_SCENARIO_DEF,
  SPEED_MINI_SCENARIO_DEF,
  NIGHTMARE_SCENARIO_DEF,
  // Complete Scenario Booklet v2 — Mercenary Mode scenarios (pp.9-13) and
  // the Mercenaries-set Story scenarios (p.9). Mercenary Mode entries carry
  // `mercenary: true` so setup auto-enables Premier Mercenary Mode (teams,
  // 15-turn clock, Bonus-card Mansion modification on their mansion list).
  {
    id: 'quickTactics',
    name: 'Quick Tactics',
    description: 'Premier + Mercenaries Mercenary Mode — everything on the cheap, setting up your inventory could never be easier.',
    piles: QUICK_TACTICS_PILES,
    mansionCards: MERCENARIES_MANSION,
    mercenary: true,
  },
  {
    id: 'weaponClub',
    name: 'Weapon Club',
    description: 'Premier + Mercenaries Mercenary Mode — almost nothing but Weapons. This scenario is for you.',
    piles: WEAPON_CLUB_PILES,
    mansionCards: MERCENARIES_MANSION,
    mercenary: true,
  },
  {
    id: 'drawPower',
    name: 'Draw Power',
    description: 'Alliance + Mercenaries Mercenary Mode — every Action nets you more cards.',
    piles: DRAW_POWER_PILES,
    mansionCards: MERCENARIES_MANSION,
    mercenary: true,
  },
  {
    id: 'differentMethods',
    name: 'Different Methods',
    description: 'Alliance + Mercenaries Mercenary Mode — steal, trash, and give your worst cards to your opponents.',
    piles: DIFFERENT_METHODS_PILES,
    mansionCards: MERCENARIES_MANSION,
    mercenary: true,
  },
  {
    id: 'infestedPoliceStation',
    name: 'Infested Police Station',
    description: 'Alliance + Nightmare Mercenary Mode — your team has been dropped into a very familiar building, completely overrun by the Infected.',
    piles: INFESTED_POLICE_STATION_PILES,
    mansionCards: NIGHTMARE_MANSION,
    mercenary: true,
  },
  {
    id: 'infestedGunShop',
    name: 'Infested Gun Shop',
    description: 'Alliance + Nightmare Mercenary Mode — walls and cabinets filled to the brim with every Weapon imaginable.',
    piles: INFESTED_GUN_SHOP_PILES,
    mansionCards: NIGHTMARE_MANSION,
    mercenary: true,
  },
  {
    id: 'infestedSupplyDepotOutbreak',
    name: 'Infested Supply Depot (Outbreak)',
    description: 'Alliance + Outbreak Mercenary Mode — featuring all the Weapons you could ever need: mass destruction.',
    piles: INFESTED_SUPPLY_DEPOT_OUTBREAK_PILES,
    mansionCards: OUTBREAK_MANSION,
    mercenary: true,
  },
  {
    id: 'infestedShoppingMallOutbreak',
    name: 'Infested Shopping Mall (Outbreak)',
    description: 'Alliance + Outbreak Mercenary Mode — welcome to Raccoon City Mall, where everything is on sale and everyone greets you with rotting teeth.',
    piles: INFESTED_SHOPPING_MALL_OUTBREAK_PILES,
    mansionCards: OUTBREAK_MANSION,
    mercenary: true,
  },
  {
    id: 'sacrifice',
    name: 'Sacrifice',
    description: 'Premier + Nightmare Mercenary Mode — convert your Health into cards, ammo, and more.',
    piles: SACRIFICE_PILES,
    mansionCards: NIGHTMARE_MANSION,
    mercenary: true,
  },
  {
    id: 'sluggish',
    name: 'Sluggish',
    description: 'Premier + Nightmare Mercenary Mode — less Actions demands smarter buying and more tactical decisions.',
    piles: SLUGGISH_PILES,
    mansionCards: NIGHTMARE_MANSION,
    mercenary: true,
  },
  {
    id: 'zombieHunters',
    name: 'Zombie Hunters',
    description: 'Premier + Nightmare Mercenary Mode — the hunted becomes the hunter.',
    piles: ZOMBIE_HUNTERS_PILES,
    mansionCards: NIGHTMARE_MANSION,
    mercenary: true,
  },
  {
    id: 'infestedShoppingMall',
    name: 'Infested Shopping Mall',
    description: 'Alliance Mercenary Mode — welcome to Raccoon City Mall, where anything great is located and everything is on sale.',
    piles: INFESTED_SHOPPING_MALL_PILES,
    mansionCards: STANDARD_MANSION_DECK,
    mercenary: true,
  },
  {
    id: 'specialForcesOutbreak',
    name: 'Special Forces (Outbreak)',
    description: 'Premier + Outbreak Mercenary Mode — being quick on your feet and managing your team inventory is the key.',
    piles: SPECIAL_FORCES_OUTBREAK_PILES,
    mansionCards: OUTBREAK_MANSION,
    mercenary: true,
  },
  {
    id: 'jackOfAllTradesOutbreak',
    name: 'Jack Of All Trades (Outbreak)',
    description: 'Premier + Outbreak Mercenary Mode — a little bit of everything can be found in this scenario.',
    piles: JACK_OF_ALL_TRADES_OUTBREAK_PILES,
    mansionCards: OUTBREAK_MANSION,
    mercenary: true,
  },
  {
    id: 'limitedMovementOutbreak',
    name: 'Limited Movement (Outbreak)',
    description: 'Premier + Outbreak Mercenary Mode — down to one or two Actions per turn. Make every card count.',
    piles: LIMITED_MOVEMENT_OUTBREAK_PILES,
    mansionCards: OUTBREAK_MANSION,
    mercenary: true,
  },
  {
    id: 'infestedSupplyDepot',
    name: 'Infested Supply Depot',
    description: 'Alliance Mercenary Mode — featuring all the Weapons you could ever need: mass destruction.',
    piles: INFESTED_SUPPLY_DEPOT_PILES,
    mansionCards: STANDARD_MANSION_DECK,
    mercenary: true,
  },
  {
    id: 'neophyte',
    name: 'Neophyte',
    description: 'Mercenaries Story Mode — an introduction to the Mercenaries set.',
    piles: NEOPHYTE_PILES,
    mansionCards: MERCENARIES_MANSION,
  },
  {
    id: 'standardPlay',
    name: 'Standard Play',
    description: 'Mercenaries Story Mode — use this scenario when you are looking for something that helps any play style.',
    piles: STANDARD_PLAY_PILES,
    mansionCards: MERCENARIES_MANSION,
  },
  {
    id: 'easyActions',
    name: 'Easy Actions',
    description: 'Mercenaries Story Mode — cheap Actions abound, giving players plenty of time to get their Inventory ready.',
    piles: EASY_ACTIONS_PILES,
    mansionCards: MERCENARIES_MANSION,
  },
  {
    id: 'giveaway',
    name: 'Giveaway',
    description: 'Premier + Mercenaries Story Mode — steal, trash, and give your worst cards to your opponents.',
    piles: GIVEAWAY_PILES,
    mansionCards: MERCENARIES_MANSION,
  },
  {
    id: 'goldenStandard',
    name: 'Golden Standard',
    description: 'Premier + Mercenaries Story Mode — play with the best of the best from Sets 1 (Premier) and 5 (Mercenaries).',
    piles: GOLDEN_STANDARD_PILES,
    mansionCards: MERCENARIES_MANSION,
  },
  {
    id: 'interaction',
    name: 'Interaction',
    description: 'Alliance + Mercenaries Story Mode — slowing your opponents down is never a bad thing.',
    piles: INTERACTION_PILES,
    mansionCards: MERCENARIES_MANSION,
  },
  {
    id: 'buyingSpree',
    name: 'Buying Spree',
    description: 'Alliance + Mercenaries Story Mode — buy multiple cards a turn to ensure the greatest chance of survival.',
    piles: BUYING_SPREE_PILES,
    mansionCards: MERCENARIES_MANSION,
  },
  {
    id: 'control',
    name: 'Control',
    description: 'Premier + Alliance + Nightmare + Mercenaries Story Mode — most cards can be used against your opponents while also giving you a benefit.',
    piles: CONTROL_PILES,
    mansionCards: NIGHTMARE_MANSION,
  },
  {
    id: 'bigInventoryWins',
    name: 'Big Inventory Wins',
    description: 'Premier + Outbreak + Nightmare + Mercenaries Story Mode — the bigger the Inventory, the better the benefits.',
    piles: BIG_INVENTORY_WINS_PILES,
    mansionCards: MERCENARIES_MANSION,
  },
  {
    id: 'everyWayOut',
    name: 'Every Way Out',
    description: 'Premier + Outbreak + Nightmare + Mercenaries Story Mode — with multiple ways to play, choosing the best one is the key to victory.',
    piles: EVERY_WAY_OUT_PILES,
    mansionCards: MERCENARIES_MANSION,
  },
  {
    id: 'biggerIsBetter',
    name: 'Bigger Is Better',
    description: 'Premier + Nightmare Story Mode — having a bigger Inventory allows a player more options, and greater power.',
    piles: BIGGER_IS_BETTER_PILES,
    mansionCards: NIGHTMARE_MANSION,
  },
  {
    id: 'surgingForward',
    name: 'Surging Forward',
    description: 'Premier + Nightmare Story Mode — will you rush through the Mansion, or take your time gathering everything?',
    piles: SURGING_FORWARD_PILES,
    mansionCards: NIGHTMARE_MANSION,
  },
  {
    id: 'ambition',
    name: 'Ambition',
    description: 'Premier + Nightmare Story Mode — you only have 1 goal: Complete. Global. Saturation.',
    piles: AMBITION_PILES,
    mansionCards: NIGHTMARE_MANSION,
  },
  {
    id: 'biohazard',
    name: 'Biohazard',
    description: 'Alliance + Nightmare Story Mode — introduction to Nightmare using the Alliance set.',
    piles: BIOHAZARD_PILES,
    mansionCards: NIGHTMARE_MANSION,
  },
  {
    id: 'loadedForBear',
    name: 'Loaded For Bear',
    description: 'Alliance + Nightmare Story Mode — itching for a fight? Make sure to go in with an ample supply of Weaponry.',
    piles: LOADED_FOR_BEAR_PILES,
    mansionCards: NIGHTMARE_MANSION,
  },
  {
    id: 'griefing',
    name: 'Griefing',
    description: 'Alliance + Nightmare Story Mode — hold back the other players from winning, and you may find yourself in the lead.',
    piles: GRIEFING_PILES,
    mansionCards: NIGHTMARE_MANSION,
  },
  {
    id: 'hoarding',
    name: 'Hoarding',
    description: 'Alliance + Nightmare Story Mode — "No Trash" is the centerpiece of this scenario.',
    piles: HOARDING_PILES,
    mansionCards: NIGHTMARE_MANSION,
  },
  {
    id: 'disposable',
    name: 'Disposable',
    description: 'Premier + Alliance + Outbreak + Nightmare Story Mode — one and done is the easiest way to sum up this odd scenario.',
    piles: DISPOSABLE_PILES,
    mansionCards: NIGHTMARE_MANSION,
  },
  {
    id: 'millionaire',
    name: 'Millionaire',
    description: 'Premier + Alliance + Outbreak + Nightmare Story Mode — you will feel like a million bucks when everything is within your grasp.',
    piles: MILLIONAIRE_PILES,
    mansionCards: NIGHTMARE_MANSION,
  },
  {
    id: 'competitive',
    name: 'Competitive',
    description: 'Premier + Alliance + Outbreak + Nightmare Story Mode — there is no one way to win with this scenario.',
    piles: COMPETITIVE_PILES,
    mansionCards: NIGHTMARE_MANSION,
  },
  {
    id: 'dawnOfNightmares',
    name: 'Dawn Of Nightmares',
    description: 'Alliance + Outbreak Outbreak Mode — introduction to Outbreak using the Alliance set.',
    piles: DAWN_OF_NIGHTMARES_PILES,
    mansionCards: OUTBREAK_MANSION,
    outbreak: true,
  },
  {
    id: 'quickGame',
    name: 'Quick Game',
    description: 'Alliance + Outbreak Outbreak Mode — do not have the full hour to play? Use this scenario.',
    piles: QUICK_GAME_PILES,
    mansionCards: OUTBREAK_MANSION,
    outbreak: true,
  },
  {
    id: 'troubleAroundEveryCorner',
    name: 'Trouble Around Every Corner',
    description: 'Alliance + Outbreak Outbreak Mode — find inventive ways to keep your opponents away from winning.',
    piles: TROUBLE_AROUND_EVERY_CORNER_PILES,
    mansionCards: OUTBREAK_MANSION,
    outbreak: true,
  },
  {
    id: 'residentReaper',
    name: 'Resident Reaper',
    description: 'Alliance + Outbreak Outbreak Mode — arm yourself to the teeth with this near Weapons-only setup.',
    piles: RESIDENT_REAPER_PILES,
    mansionCards: OUTBREAK_MANSION,
    outbreak: true,
  },
  {
    id: 'explosionsAndFlames',
    name: 'Explosions And Flames',
    description: 'Premier + Alliance + Outbreak Outbreak Mode — hardly any Ammo is required in this quirky scenario.',
    piles: EXPLOSIONS_AND_FLAMES_PILES,
    mansionCards: OUTBREAK_MANSION,
    outbreak: true,
  },
  {
    id: 'infectionBalance',
    name: 'Infection Balance',
    description: 'Premier + Outbreak Outbreak Mode — learn to master the Virus within you in order to get the most out of this scenario.',
    piles: INFECTION_BALANCE_PILES,
    mansionCards: OUTBREAK_MANSION,
    outbreak: true,
  },
  {
    id: 'duplicity',
    name: 'Duplicity',
    description: 'Premier + Outbreak Outbreak Mode — sometimes having multiple copies of the same card is not a bad idea.',
    piles: DUPLICITY_PILES,
    mansionCards: OUTBREAK_MANSION,
    outbreak: true,
  },
  {
    id: 'embraceTheDarkness',
    name: 'Embrace The Darkness',
    description: 'Premier + Outbreak Outbreak Mode — being an Infected is not all that bad, is it?',
    piles: EMBRACE_THE_DARKNESS_PILES,
    mansionCards: OUTBREAK_MANSION,
    outbreak: true,
  },
  {
    id: 'megaMoney',
    name: 'Mega Money',
    description: 'Premier + Alliance + Outbreak Outbreak Mode — you can never have too much cash, stranger. Treasure ammo keeps the gold flowing.',
    piles: MEGA_MONEY_PILES,
    mansionCards: OUTBREAK_MANSION,
    outbreak: true,
  },
  {
    id: 'aGunIsAGun',
    name: 'A Gun Is A Gun',
    description: 'Premier + Alliance + Outbreak Outbreak Mode — every Weapon type shares a Resource Pile with its paired family, for a much different game than normal.',
    piles: A_GUN_IS_A_GUN_PILES,
    mansionCards: OUTBREAK_MANSION,
    outbreak: true,
  },
  {
    id: 'additionalBenefits',
    name: 'Additional Benefits',
    description: 'Mercenaries Skill System Modification — your introduction to the Skill System gives additional benefits to new cards.',
    piles: ADDITIONAL_BENEFITS_PILES,
    mansionCards: MERCENARIES_MANSION,
    skillSystem: true,
  },
  {
    id: 'handToHand',
    name: 'Hand To Hand',
    description: 'Mercenaries Skill System Modification — using Actions to win the game may be quicker than going the standard route.',
    piles: HAND_TO_HAND_PILES,
    mansionCards: MERCENARIES_MANSION,
    skillSystem: true,
  },
  {
    id: 'lawOfThieves',
    name: 'Law Of Thieves',
    description: 'Premier + Mercenaries Skill System Modification — stealing what you need from your opponents will boost you up and push them down.',
    piles: LAW_OF_THIEVES_PILES,
    mansionCards: MERCENARIES_MANSION,
    skillSystem: true,
  },
  {
    id: 'oldMeetsNew',
    name: 'Old Meets New',
    description: 'Alliance + Mercenaries Skill System Modification — an equal amount of old cards with a mix of new cards for disruptive opportunities.',
    piles: OLD_MEETS_NEW_PILES,
    mansionCards: MERCENARIES_MANSION,
    skillSystem: true,
  },
  // Back For More: 12 Co-Op Chapters + 3 Classic Mansions. Their piles are
  // computed by `pilesForScenario` from the scenario's Resource setup, and
  // `setup` builds the split Mansion from `b4m.mansion`.
  ...B4M_SCENARIOS.map(def => ({
    id: def.id as ScenarioId,
    name: def.name,
    description: def.description,
    piles: [] as ReadonlyArray<{ pileId: string; cardIds: readonly string[]; topFirst?: boolean }>,
    b4m: def,
  })),
];

/**
 * The full card database for a game: Premier + promos (PREMIER_CARDS) plus the
 * Alliance expansion. Passed to `setup()` by both the server host and the
 * pass-and-play client so expansion cards are actually in play â€” without this,
 * Alliance piles silently resolve to nothing (setup skips unknown card ids).
 *
 * PREMIER_CARDS is deliberately listed FIRST: setup derives the starting deck
  * by matching card stats, and the first match wins, so the Premier Combat
  * Knife (we-004) must be found before the Alliance one (we-005), which shares
  * cost 50 / ammoReq 0 / damage 10. Telescopic Sight Rifle (we-019) is an
  * Alliance-exclusive rifle with a bottom-reveal mechanic.
 */
export const ALL_CARDS: ReadonlyArray<CardDef> = [...PREMIER_CARDS, ...ALLIANCE_CARDS, ...OUTBREAK_CARDS, ...MERCENARIES_CARDS, ...NIGHTMARE_CARDS];

/** Every Alliance-set scenario (Story Mode and Partner Modification). */
export const ALLIANCE_SCENARIO_IDS: ReadonlySet<ScenarioId> = new Set([
  'initialHorror', 'boundAdvance', 'backlog', 'fastAction',
  'lethalInjection', 'topOfTheClass', 'partnersInEscape',
  'aLittleGunGoesALongWay', 'tacticalAdvance',
]);

export function isAllianceScenario(id: ScenarioId): boolean {
  return ALLIANCE_SCENARIO_IDS.has(id);
}

/** Scenarios played with the FULL database (Premier + Alliance + Outbreak). */
const EXPANSION_SCENARIOS: ReadonlySet<ScenarioId> = new Set([...ALLIANCE_SCENARIO_IDS, 'outbreak', 'mercenaries', 'nightmare', 'additionalBenefits', 'handToHand', 'lawOfThieves', 'oldMeetsNew', 'dawnOfNightmares', 'quickGame', 'troubleAroundEveryCorner', 'residentReaper', 'explosionsAndFlames', 'infectionBalance', 'duplicity', 'embraceTheDarkness', 'megaMoney', 'aGunIsAGun', 'biggerIsBetter', 'surgingForward', 'ambition', 'biohazard', 'loadedForBear', 'griefing', 'hoarding', 'disposable', 'millionaire', 'competitive', 'quickTactics', 'weaponClub', 'drawPower', 'differentMethods', 'neophyte', 'standardPlay', 'easyActions', 'giveaway', 'goldenStandard', 'interaction', 'buyingSpree', 'control', 'bigInventoryWins', 'everyWayOut', 'infestedPoliceStation', 'infestedGunShop', 'infestedSupplyDepotOutbreak', 'infestedShoppingMallOutbreak', 'sacrifice', 'sluggish', 'zombieHunters', 'infestedShoppingMall', 'specialForcesOutbreak', 'jackOfAllTradesOutbreak', 'limitedMovementOutbreak', 'infestedSupplyDepot']);

export function isExpansionScenario(id: ScenarioId): boolean {
  return EXPANSION_SCENARIOS.has(id);
}

/** Back For More scenarios play with the B4M card pool only. */
export function isBackForMoreScenario(id: ScenarioId): boolean {
  return B4M_SCENARIO_IDS.includes(id);
}

/** True for the three Premier Mercenary Mode scenarios. */
export function isMercenaryScenario(id: ScenarioId | string | undefined): boolean {
  if (id === undefined) return false;
  return SCENARIOS.some(s => s.id === id && (s as ScenarioDef).mercenary === true);
}

/** True for the Speed Mini-Game (RE5 Mercenaries Game Mode 3). */
export function isSpeedMiniScenario(id: ScenarioId | string | undefined): boolean {
  if (id === undefined) return false;
  return id === 'speedMini' || SCENARIOS.some(s => s.id === id && (s as ScenarioDef).speedMini === true);
}

/** True for Outbreak Mode scenarios (the original Outbreak plus the booklet
 *  Outbreak Mode scenarios), whose defs carry `outbreak: true`. */
export function isOutbreakScenario(id: ScenarioId | string | undefined): boolean {
  if (id === undefined) return false;
  return SCENARIOS.some(s => s.id === id && (s as ScenarioDef).outbreak === true);
}

/** True for booklet Skill System Modification scenarios (the Skill draft
 *  always runs for them, no lobby toggle needed). */
export function isSkillSystemScenario(id: ScenarioId | string | undefined): boolean {
  if (id === undefined) return false;
  return SCENARIOS.some(s => s.id === id && (s as ScenarioDef).skillSystem === true);
}

/** Lobby scenario groups (Manny): Story / Campaign / Mercenaries / Versus. */
export type ScenarioGroup = 'story' | 'campaign' | 'mercenaries' | 'versus';

export const SCENARIO_GROUPS: ReadonlyArray<{ readonly id: ScenarioGroup; readonly label: string }> = [
  { id: 'story', label: 'Story' },
  { id: 'campaign', label: 'Campaign' },
  { id: 'mercenaries', label: 'Mercenaries' },
  { id: 'versus', label: 'Versus' },
];

/**
 * The lobby group a scenario belongs to: Back For More chapters and Classic
 * Mansions are Campaign, its Mercenary variants plus the RE5 Mercenaries
 * scenario and Premier Mercenary Mode are Mercenaries, Outbreak (Infected
 * players vs survivors) and the three Premier Versus scenarios are Versus, and
 * everything else is Story.
 */
export function scenarioGroup(id: ScenarioId): ScenarioGroup {
  if (isOutbreakScenario(id) || isVersusScenario(id)) return 'versus';
  if (isBackForMoreScenario(id)) {
    return B4M_SCENARIOS.find(d => d.id === id)?.mode === 'mercenary' ? 'mercenaries' : 'campaign';
  }
  if (id === 'mercenaries' || isMercenaryScenario(id)) return 'mercenaries';
  if (isSpeedMiniScenario(id)) return 'mercenaries';
  return 'story';
}

/** The base sets a scenario is built on, shown in parentheses in the lobby. */
export function scenarioBaseSets(id: ScenarioId): string {
  if (isBackForMoreScenario(id)) return 'Back For More';
  if (isAllianceScenario(id)) return 'Premier + Alliance';
  switch (id) {
    case 'outbreak':
      return 'Premier + Outbreak';
    case 'dawnOfNightmares':
    case 'quickGame':
    case 'troubleAroundEveryCorner':
    case 'residentReaper':
      return 'Alliance + Outbreak';
    case 'explosionsAndFlames':
    case 'megaMoney':
    case 'aGunIsAGun':
      return 'Premier + Alliance + Outbreak';
    case 'infectionBalance':
    case 'duplicity':
    case 'embraceTheDarkness':
      return 'Premier + Outbreak';
    case 'nightmare':
      return 'Premier + Nightmare';
    case 'biggerIsBetter':
    case 'surgingForward':
    case 'ambition':
      return 'Premier + Nightmare';
    case 'biohazard':
    case 'loadedForBear':
    case 'griefing':
    case 'hoarding':
      return 'Alliance + Nightmare';
    case 'disposable':
    case 'millionaire':
    case 'competitive':
      return 'Premier + Alliance + Outbreak + Nightmare';
    case 'mercenaries':
      return 'Premier + Mercenaries';
    case 'speedMini':
      return 'Mercenaries';
    case 'neophyte':
    case 'standardPlay':
    case 'easyActions':
    case 'additionalBenefits':
    case 'handToHand':
      return 'Mercenaries';
    case 'quickTactics':
    case 'weaponClub':
    case 'giveaway':
    case 'goldenStandard':
    case 'lawOfThieves':
      return 'Premier + Mercenaries';
    case 'drawPower':
    case 'differentMethods':
    case 'interaction':
    case 'buyingSpree':
    case 'oldMeetsNew':
      return 'Alliance + Mercenaries';
    case 'control':
      return 'Premier + Alliance + Nightmare + Mercenaries';
    case 'bigInventoryWins':
    case 'everyWayOut':
      return 'Premier + Outbreak + Nightmare + Mercenaries';
    case 'infestedPoliceStation':
    case 'infestedGunShop':
      return 'Alliance + Nightmare';
    case 'infestedSupplyDepotOutbreak':
    case 'infestedShoppingMallOutbreak':
      return 'Alliance + Outbreak';
    case 'sacrifice':
    case 'sluggish':
    case 'zombieHunters':
      return 'Premier + Nightmare';
    case 'infestedShoppingMall':
    case 'infestedSupplyDepot':
      return 'Alliance';
    case 'specialForcesOutbreak':
    case 'jackOfAllTradesOutbreak':
    case 'limitedMovementOutbreak':
      return 'Premier + Outbreak';
    default:
      return 'Premier';
  }
}

/**
 * Mercenary Mode may also be switched on for any Premier Story or Outbreak
 * scenario (rulebook p.10). It is deliberately NOT offered for Back For More
 * (which has its own Mercenary Mode) or for the other expansion scenarios.
 */
export function supportsMercenaryMode(id: ScenarioId): boolean {
  if (isBackForMoreScenario(id) || isMercenaryScenario(id)) return false;
  return id === 'firstTimer'
    || id === 'classicHorror'
    || id === 'spyGames'
    || id === 'whaddyaBuyin'
    || id === 'battleHardenedVeteran'
    || id === 'outbreak';
}

/**
 * The card database a scenario plays with. Single source of truth for the
 * server host, the pass-and-play client, and the bot soak â€” the mapping used
 * to live as a duplicated inline copy in both the server and the client.
 * Expansion scenarios need ALL_CARDS or their piles resolve to nothing.
 */
export function cardsForScenario(id: ScenarioId, opts?: { readonly skillSystem?: boolean; readonly customCards?: readonly string[]; readonly mercenariesBasicResources?: boolean; readonly usherMode?: boolean; readonly clockMode?: boolean; readonly ceMode?: boolean; readonly infectionMode?: boolean }): ReadonlyArray<CardDef> {
  // Speed Mini-Game builds its own card pool (engine/speedMiniGame.ts); expose
  // the Mercenaries defs so the wrapper GameState.cardDefs is populated.
  if (isSpeedMiniScenario(id)) return MERCENARIES_CARDS;
  if (isBackForMoreScenario(id)) {
    // B4M scenarios use the Back For More pool only: it includes the basic
    // resources and the hand-implemented customs, so the stat-based starter
    // picker resolves the B4M printings.
    return BACK_FOR_MORE_CARDS;
  }
  const base = isExpansionScenario(id) ? ALL_CARDS : PREMIER_CARDS;
  if (opts?.skillSystem !== true && !isSkillSystemScenario(id) && opts?.customCards === undefined && opts?.mercenariesBasicResources !== true && opts?.usherMode !== true && opts?.clockMode !== true && opts?.ceMode !== true && opts?.infectionMode !== true) {
    return base;
  }
  const known = new Set(base.map(c => c.id));
  const extras: CardDef[] = [];
  // Custom card line (MX-001..): included only when the room's Custom Cards
  // option names them. They are NOT part of ALL_CARDS, so this option is the
  // only way they reach a game.
  if (opts?.customCards !== undefined) {
    // 'poison' is a lobby option, not a card: expand it into the bundle first.
    const selected = expandCustomCards(opts.customCards);
    const selectedSet = new Set(selected);
    // A selected card may depend on another custom card (EX-006/EX-008 attach a
    // Poison counter, EX-009), so pull the dependency in even when the room did
    // not tick it explicitly.
    const wanted = new Set(selected);
    // Most dependencies are dealt normally once their def is in the pool. A
    // few (BFMM-001 -> MA-SNK) are summoned by their source card instead, so
    // their def is needed but they must not join the Mansion at setup.
    const definitionOnlyDeps = new Set<string>();
    for (const cardId of selected) {
      const def = CUSTOM_CARDS.find(c => c.id === cardId);
      // A fan card may name another card it needs (an OFFICIAL one included):
      // B4M-CH-005's Stun Rod is the real we-028.
      for (const dep of def?.dependencies ?? []) wanted.add(dep);
      for (const dep of def?.definitionOnlyDependencies ?? []) {
        wanted.add(dep);
        definitionOnlyDeps.add(dep);
      }
      if (def === undefined) continue;
      for (const e of def.infectedEffects ?? []) {
        if (e.kind === 'onNotDefeatedAttachCounter') wanted.add(e.counterCardId);
        // CI-009 shuffles a named card into the Mansion on defeat, so that
        // card's def must exist even when the room did not tick it.
        if (e.kind === 'onDefeatShuffleCardIntoMansion') wanted.add(e.cardId);
      }
    }
    for (const cardId of wanted) {
      // A dependency may be another custom card (EX-006 -> EX-009) or an
      // OFFICIAL one â€” CI-003 shuffles the real "Osmund Saddler" (MA-054) into
      // the Mansion, so that def must exist even when the room did not tick it.
      const def = CUSTOM_CARDS.find(c => c.id === cardId) ?? ALL_CARDS.find(c => c.id === cardId);
      if (def === undefined || known.has(def.id)) continue;
      // Definition-only deps (MA-SNK for BFMM-001) are available for the card
      // that summons them, but setup must not deal them as ordinary cards.
      extras.push(!selectedSet.has(cardId) && definitionOnlyDeps.has(cardId)
        ? { ...def, definitionOnly: true }
        : def);
    }
  }
  // Fall of the House of Usher / The House with a Clock in Its Walls: setup
  // picks random Locations, so EVERY fan Location def must be in the pool
  // regardless of the custom-card selection (the picker no longer offers
  // them individually).
  if (opts?.usherMode === true || opts?.clockMode === true) {
    for (const c of CUSTOM_CARDS) {
      if (c.type === 'location' && !known.has(c.id) && !extras.some(e => e.id === c.id)) extras.push(c);
    }
  }
  // CE mode: setup picks a RANDOM subset of CE-001..CE-012 for the Mansion, so
  // every one of the twelve defs must be in the pool (the picker is not involved).
  if (opts?.ceMode === true) {
    for (const cardId of CE_CARD_IDS) {
      const def = CUSTOM_CARDS.find(c => c.id === cardId);
      if (def !== undefined && !known.has(def.id) && !extras.some(e => e.id === def.id)) extras.push(def);
    }
  }
  if (opts?.skillSystem === true || isSkillSystemScenario(id)) {
    // The Mercenaries Skill System is a Game Modification available on ANY
    // scenario (Manny ruling 2026-11-06), so its 30 Skill cards must be present
    // even when the scenario's own list is the base set. Only the Skill cards are
    // added â€” the rest of the Mercenaries set is expansion content, not part of
    // the modification. Ids already present (an expansion scenario) are skipped.
    // Booklet Skill System scenarios always include them.
    for (const c of MERCENARIES_CARDS) {
      if (c.type === 'skill' && !known.has(c.id)) extras.push(c);
    }
  }
  if (opts?.mercenariesBasicResources === true) {
    // The Mercenaries Basic Resources option swaps the scenario's basic piles
    // for the Mercenaries printings, so those defs must exist even on a base
    // scenario. Ids already present (an expansion scenario) are skipped.
    for (const cardId of MERCENARIES_BASIC_RESOURCE_CARDS) {
      const def = MERCENARIES_CARDS.find(c => c.id === cardId);
      if (def !== undefined && !known.has(def.id)) extras.push(def);
    }
  }
  if (opts?.infectionMode === true) {
    // INFECTION game mode: the Outbreak mansion/action/infection cards join
    // any scenario. Ids already present (the Outbreak scenario's own list)
    // are skipped so enabling both never doubles the supply.
    for (const cardId of INFECTION_CARD_IDS) {
      const def = OUTBREAK_CARDS.find(c => c.id === cardId);
      if (def !== undefined && !known.has(def.id)) extras.push(def);
    }
  }
  return [...base, ...extras];
}

export const MANSION_EXTRA_ITEM_IDS: readonly string[] = ['it-002'];

export const FIRST_TIMER_SCENARIO_ID = 'firstTimer';
