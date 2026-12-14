export * from "./types";
export { setup, startTurn, startTurnIfReady, checkWin } from "./engine/game";
export {
  b4mActiveCampaignSkills,
  b4mBuyCampaignSkill,
  b4mCampaignDefeatGold,
  b4mCampaignEndOfTurnDraws,
  b4mCampaignExploreDamage,
  b4mCampaignPointsEarned,
  b4mCampaignSkillActive,
  b4mCampaignSkillCleanup,
  b4mChapterDecorations,
  b4mOwnedCampaignSkills,
} from "./engine/campaignSkills";
export { canBePartner, isSelectableCharacter } from "./engine/characters";
export { applyAction, MAX_INFECTION_LEVEL } from "./engine/actions";
export { applyVersusDefeat, resolveVersusLoot, versusLevel, VERSUS_WIN_DECORATIONS } from "./engine/versus";
export {
  setupSpeed, applySpeedAction, canAttack, canMulligan, canReload, hasDefeatingAttack,
  speedScore, defeatedDecorations, SPEED_MANSION_COMPOSITION, SPEED_INVENTORY_COMPOSITION,
  type SpeedGameState, type SpeedPlayer, type SpeedStack, type SpeedAction,
} from "./engine/speedMiniGame";
export { buildSpeedGameState, applySpeedToWrapper, speedWin, isSpeedAction, toSpeedAction, syncSpeedWrapper } from "./engine/speedIntegration";
export { enumerateSpeedActions, chooseSpeedBotAction } from "./ai/speedPolicy";
export { validateAction } from "./engine/validate";
export { exploreDamage, grantedExploresFor, weaponBaseDamage, flamethrowerDamage, FLAMETHROWER_ID } from "./engine/explore";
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
export { PREMIER_CARDS, FIRST_TIMER_PILES, CLASSIC_HORROR_PILES, SPY_GAMES_PILES, WHADDYA_BUYIN_PILES, BATTLE_HARDENED_VETERAN_PILES, SPECIAL_FORCES_PILES, LIMITED_MOVEMENT_PILES, JACK_OF_ALL_TRADES_PILES, QUICK_AND_EASY_PILES, BIG_GUNS_BIG_EXPLOSIONS_PILES, IVE_COVERED_WARS_PILES, PREMIER_MERCENARY_MANSION_DECK, PREMIER_MERCENARY_MANSION_REMOVALS, PREMIER_MERCENARY_MANSION_BONUS, mercenaryMansionFor, THE_CULT_MANSION, TRIBAL_TECHNOLOGY_MANSION, MAJINI_ROCK_MANSION, MERCENARY_DIFFICULTY_MANSIONS, MERCENARY_DIFFICULTIES, mercenaryDifficultyMansionFor, supportsMercenaryDifficulty, SCENARIOS, pilesForScenario, cardsForScenario, isExpansionScenario, isBackForMoreScenario, isMercenaryScenario, isOutbreakScenario, isSkillSystemScenario, isSpeedMiniScenario, supportsMercenaryMode, isVersusScenario, supportsVersusMode, scenarioGroup, scenarioBaseSets, scenarioUsesMercenariesBasics, SCENARIO_GROUPS, SPEED_MINI_SCENARIO_DEF, ALL_CARDS, POISON_OPTION_ID, POISON_BUNDLE, expandCustomCards, MERCENARIES_BASIC_RESOURCES, MERCENARIES_BASIC_RESOURCE_CARDS, STANDARD_MANSION_DECK } from "./data/cards";
export type { ScenarioGroup } from "./data/cards";
export { ALLIANCE_CARDS } from "./data/alliance";
export { NIGHTMARE_CARDS } from "./data/nightmare";
export { OUTBREAK_CARDS } from "./data/outbreak";
export { MERCENARIES_CARDS } from "./data/mercenaries";
export { CUSTOM_CARDS } from "./data/custom";
export {
  BACK_FOR_MORE_CARDS,
  BACK_FOR_MORE_NEW_CARDS,
  BACK_FOR_MORE_IDS,
  BACK_FOR_MORE_CAMPAIGN_SKILLS,
  BACK_FOR_MORE_LOCATIONS,
  type BackForMoreCardDef,
  type BackForMoreType,
} from "./data/backForMore";
export {
  B4M_SCENARIOS,
  B4M_SCENARIO_IDS,
  B4M_MERCENARY_SCENARIOS,
  B4M_CAMPAIGNS,
  B4M_CAMPAIGN_IDS,
  B4M_CAMPAIGN_NAMES,
  B4M_CHAPTERS,
  b4mScenario,
  isB4mScenario,
  b4mCampaignOfScenario,
  b4mChapterOfScenario,
  b4mScenarioForChapter,
  b4mNextChapterScenario,
  b4mCampaignName,
  type B4mScenarioDef,
  type B4mCampaignId,
  type B4mCampaign,
  type B4mCampaignChapter,
} from "./data/backForMoreScenarios";
export { CUSTOM_STARTING_INVENTORIES, PREMIER_MERCENARY_STARTING_INVENTORIES, getCustomStartingInventory, getPremierMercenaryStartingInventory, usesMercenariesAmmoForCustomInventory, type CustomStartingInventoryEntry } from "./data/customStartingInventories";
export type { ScenarioId, ScenarioDef } from "./data/cards";
export { chooseBotAction, BOT_ENUMERATE_OPTIONS, BOT_EXPLORE_PRUNING } from "./ai/bot";
export { seatAwaitingAction } from "./engine/skill";
export { enumerateLegalActions } from "./ai/enumerate";
export type { EnumerateOptions, ExplorePruning } from "./ai/enumerate";
export type { BotDifficulty } from "./ai/bot";
