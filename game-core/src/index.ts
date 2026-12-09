export * from "./types";
export { setup, startTurn, checkWin } from "./engine/game";
export { canBePartner, isSelectableCharacter } from "./engine/characters";
export { applyAction, MAX_INFECTION_LEVEL } from "./engine/actions";
export { validateAction } from "./engine/validate";
export { exploreDamage, grantedExploresFor } from "./engine/explore";
export { requiredAmmoForWeapons, ammoReqForWeapon, leaderAbilities, buyCostAfterReduction, characterAbilities } from "./engine/abilities";
export { xAmmoAllocationError } from "./engine/ammo";
export {
  explorableWeapons,
  canReuseWeapon,
  remainingWeaponUses,
  maxWeaponUses,
  weaponUsesThisTurn,
  canUseWeaponTimes,
  isPartnerWeapon,
  isHeldWeaponDue,
  weaponSourceAllowed,
} from "./engine/weaponReuse";
export { sanitize, viewForSeat } from "./engine/view";
export { locationBuyCostReduction, cardXp } from "./engine/locations";
export { PREMIER_CARDS, FIRST_TIMER_PILES, CLASSIC_HORROR_PILES, SPY_GAMES_PILES, WHADDYA_BUYIN_PILES, BATTLE_HARDENED_VETERAN_PILES, SCENARIOS, pilesForScenario, cardsForScenario, isExpansionScenario, ALL_CARDS, POISON_OPTION_ID, POISON_BUNDLE, expandCustomCards, MERCENARIES_BASIC_RESOURCES, MERCENARIES_BASIC_RESOURCE_CARDS, STANDARD_MANSION_DECK } from "./data/cards";
export { ALLIANCE_CARDS } from "./data/alliance";
export { NIGHTMARE_CARDS } from "./data/nightmare";
export { OUTBREAK_CARDS } from "./data/outbreak";
export { MERCENARIES_CARDS } from "./data/mercenaries";
export { CUSTOM_CARDS } from "./data/custom";
export { CUSTOM_STARTING_INVENTORIES, getCustomStartingInventory, usesMercenariesAmmoForCustomInventory, type CustomStartingInventoryEntry } from "./data/customStartingInventories";
export type { ScenarioId, ScenarioDef } from "./data/cards";
export { chooseBotAction, BOT_ENUMERATE_OPTIONS, BOT_EXPLORE_PRUNING } from "./ai/bot";
export { seatAwaitingAction } from "./engine/skill";
export { enumerateLegalActions } from "./ai/enumerate";
export type { EnumerateOptions, ExplorePruning } from "./ai/enumerate";
export type { BotDifficulty } from "./ai/bot";
