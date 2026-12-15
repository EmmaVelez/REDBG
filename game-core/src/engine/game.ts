import type { GameSetup, GameState, PlayerState, CardDef, CardInstance, CardZone, Prompt, SkillDraftState } from '../types';
import { makeRng, shuffle, nextInt } from '../util/rng';
import { draw, drawWithReshuffle } from './deck';
import { levelForDecorations, revive, abilitiesForLevel, flipDown, canBePartner, isSelectableCharacter } from './characters';
import { dropEmptyPrompts } from './prompts';
import { withBonusesAndDraws } from './actions';
import { advanceTurn, isTurnEligible } from './turn';
import { healAtTurnStart, applyInfectionDecreaseDraws, plusBuyBonus, seatAbilities, partnerAbilities, chrisL1TurnDamageBonus, applyHealTracking, halveMaxHpReduction } from './abilities';
import { b4mCampaignSkillCleanup } from './campaignSkills';

import { skillCardDefs, draftPrompt, turnStartSkillEffects, turnStartSkillPrompts } from './skill';
import { poisonDamageAtTurnStart, returnCountersForNewlyDowned, returnCountersToSupply } from './counters';
import { returnTrashedCardsToPiles } from './cards';
import { MERCENARIES_BASIC_RESOURCES, ALL_CARDS, OUTBREAK_MANSION, mercenaryMansionFor, mercenaryDifficultyMansionFor, isMercenaryScenario, isVersusScenario, isOutbreakScenario, isSkillSystemScenario, isSpeedMiniScenario, scenarioUsesMercenariesBasics } from '../data/cards';
import { buildSpeedGameState, speedWin } from './speedIntegration';
import { OUTBREAK_CARDS } from '../data/outbreak';
import { CE_CARD_IDS, CUSTOM_CARDS } from '../data/custom';
import { INFECTED_CHARACTER_IDS } from '../data/outbreak';
import { scoreTotal, revealedLocations, muralCubes, researcherInvested, shedInvested, diningXp, storeroomInvestors, teaRoomInvested, teaRoomCubes, stuffedDeerInvested, taxidermyActionBonus, applySetupEffects } from './locations';
import { sumBonuses, applyBonusPools } from './cards';
import { helenaLowHpDrawAvailable } from './abilities';
import { getCustomStartingInventory, getPremierMercenaryStartingInventory, usesMercenariesAmmoForCustomInventory } from '../data/customStartingInventories';
import { b4mBasicInfectedCount, b4mMutationPool } from '../data/backForMoreScenarios';
import type { B4mScenarioDef } from '../data/backForMoreScenarios';
import { b4mTurnStart, b4mTurnOrder } from './backForMore';
import { b4mMercenarySetup, b4mMercenaryCheckWin } from './b4mMercenary';

/** Check if any active mansion attachment has the given effect kind. */
export function hasMansionAttachmentEffect(state: GameState, kind: string): boolean {
  for (const attId of state.mansionAttachments ?? []) {
    const inst = state.cards[attId];
    if (!inst) continue;
    const def = state.cardDefs[inst.cardId];
    if (def?.attachmentEffects?.some(e => e.kind === kind)) return true;
  }
  return false;
}

/** Sum heal and ammo bonuses from mansion attachments for turn start. */
function mansionAttachmentTurnStartBonuses(state: GameState): { heal: number; ammo: number } {
  let heal = 0;
  let ammo = 0;
  for (const attId of state.mansionAttachments ?? []) {
    const inst = state.cards[attId];
    if (!inst) continue;
    const def = state.cardDefs[inst.cardId];
    if (def?.attachmentEffects === undefined) continue;
    for (const effect of def.attachmentEffects) {
      if (effect.kind === 'healAndAmmoAtTurnStart') {
        heal += effect.heal;
        ammo += effect.ammo;
      }
    }
  }
  return { heal, ammo };
}

/** Check if any active mansion attachment has freePistolTrashAtEnd effect. */
export function hasFreePistolTrashAtEnd(state: GameState): boolean {
  return hasMansionAttachmentEffect(state, 'freePistolTrashAtEnd');
}

/** Get the total ammo bonus reduction from mansion attachments. */
export function mansionAmmoBonusReduction(state: GameState): number {
  let reduction = 0;
  for (const attId of state.mansionAttachments ?? []) {
    const inst = state.cards[attId];
    if (!inst) continue;
    const def = state.cardDefs[inst.cardId];
    if (def?.attachmentEffects === undefined) continue;
    for (const effect of def.attachmentEffects) {
      if (effect.kind === 'reduceAmmoBonus') {
        reduction += effect.amount;
      }
    }
  }
  return reduction;
}

/** Get the Infected Horde bonus: +N explores and must-explore-or-damage penalty. */
export function infectedHordeBonus(state: GameState): { explores: number; damage: number } {
  let explores = 0;
  let damage = 0;
  for (const attId of state.mansionAttachments ?? []) {
    const inst = state.cards[attId];
    if (!inst) continue;
    const def = state.cardDefs[inst.cardId];
    if (def?.attachmentEffects === undefined) continue;
    for (const effect of def.attachmentEffects) {
      if (effect.kind === 'plusExploreAndMustExploreOrDamage') {
        explores += effect.explores;
        damage += effect.damage;
      }
    }
  }
  return { explores, damage };
}

/**
 * Get Rebecca Chambers L2 gold bonus for discarding due to card effect.
 * Returns the gold amount if the seat has the ability, 0 otherwise.
 */
export function rebeccaDiscardGoldBonus(state: GameState, seat: number): number {
  const player = state.seats[seat];
  if (player === undefined) return 0;
  const charInst = state.cards[player.characterInstanceId];
  const charDef = charInst === undefined ? undefined : state.cardDefs[charInst.cardId];
  if (charDef === undefined) return 0;
  const level = player.level;
  const hasAbility = (charDef.abilities ?? []).some(
    a => a.kind === 'goldWhenDiscardingAtTurnStart' && a.level <= level
  );
  if (!hasAbility) return 0;
  const ability = (charDef.abilities ?? []).find(
    a => a.kind === 'goldWhenDiscardingAtTurnStart' && a.level <= level
  ) as { amount: number } | undefined;
  return ability?.amount ?? 0;
}

/** Get the Final Action cap: max actions per turn, and attachment IDs to remove on downed. */
export function finalActionBonus(state: GameState): { actionsCap: number; attachmentIds: string[] } {
  let actionsCap = 0;
  const attachmentIds: string[] = [];
  for (const attId of state.mansionAttachments ?? []) {
    const inst = state.cards[attId];
    if (!inst) continue;
    const def = state.cardDefs[inst.cardId];
    if (def?.attachmentEffects === undefined) continue;
    for (const effect of def.attachmentEffects) {
      if (effect.kind === 'actionsCapAndRemoveOnDowned') {
        actionsCap = Math.max(actionsCap, effect.actions);
        attachmentIds.push(attId);
      }
    }
  }
  return { actionsCap, attachmentIds };
}

/** Get Virus Mutates bonuses: HP bonus for low-HP infected, and XP bonus per explore. */
export function virusMutatesBonus(state: GameState): { hpThreshold: number; hpBonus: number; xpBonus: number } {
  let hpThreshold = 0;
  let hpBonus = 0;
  let xpBonus = 0;
  for (const attId of state.mansionAttachments ?? []) {
    const inst = state.cards[attId];
    if (!inst) continue;
    const def = state.cardDefs[inst.cardId];
    if (def?.attachmentEffects === undefined) continue;
    for (const effect of def.attachmentEffects) {
      if (effect.kind === 'plusHpForLowHpInfected') {
        hpThreshold = Math.max(hpThreshold, effect.hpThreshold);
        hpBonus += effect.bonus;
      } else if (effect.kind === 'bonusXpPerExplore') {
        xpBonus += effect.amount;
      }
    }
  }
  return { hpThreshold, hpBonus, xpBonus };
}

/** Check if any active mansion attachment allows shotgun weapons to be used twice. */
export function hasShotgunTwicePerTurn(state: GameState): boolean {
  return hasMansionAttachmentEffect(state, 'shotgunTwicePerTurn');
}

/** Get The Maze damage penalty: if play area has >N actions, weapons get -penalty damage. */
export function mazeDamagePenalty(state: GameState, actionCountInPlayArea: number): number {
  for (const attId of state.mansionAttachments ?? []) {
    const inst = state.cards[attId];
    if (!inst) continue;
    const def = state.cardDefs[inst.cardId];
    if (def?.attachmentEffects === undefined) continue;
    for (const effect of def.attachmentEffects) {
      if (effect.kind === 'damagePenaltyForMultipleActions' && actionCountInPlayArea > effect.actions) {
        return effect.penalty;
      }
    }
  }
  return 0;
}

/** Check if any active mansion attachment has Survival Horror die roll effect. */
export function hasSurvivalHorror(state: GameState): boolean {
  return hasMansionAttachmentEffect(state, 'survivalHorrorDieRoll');
}

/** Check if any active mansion attachment has Short Supplys heal prevention effect. */
export function hasShortSupplys(state: GameState): boolean {
  return hasMansionAttachmentEffect(state, 'shortSupplysHealPrevention');
}

/**
 * Apply Short Supplys healing prevention: prevent half the healing (rounded down),
 * return the actual heal amount and the bonus damage amount.
 */
export function applyShortSupplysHeal(healAmount: number): { actualHeal: number; bonusDamage: number } {
  const prevented = Math.floor(healAmount / 2);
  const actualHeal = healAmount - prevented;
  return { actualHeal, bonusDamage: actualHeal };
}

/**
 * Turn-start character-ability prompts ("At beginning of your turn, may ...").
 * Returns [] when the starting player has no triggerable ability this turn.
 *
 * Krauser L1 (gainKnifeAtTurnStart): may gain 1 Knife weapon. "Gain" (rules
 * glossary) moves a card from the Resource Area to the player's Discard Pile,
 * so each option is the TOP card of a market pile holding a Knife-tagged
 * weapon, plus "Decline". Multiple knife piles -> multiple options (choice
 * resolution across cards).
 */
function turnStartAbilityPrompts(
  state: GameState,
  player: PlayerState,
  newVersion: number
): Prompt[] {
  const charInst = state.cards[player.characterInstanceId];
  const charDef = charInst === undefined ? undefined : state.cardDefs[charInst.cardId];
  const partnerInst = player.partnerInstanceId !== undefined ? state.cards[player.partnerInstanceId] : undefined;
  const partnerDef = partnerInst === undefined ? undefined : state.cardDefs[partnerInst.cardId];
  if (charDef === undefined && partnerDef === undefined) return [];
  // Alliance Partner Modification: the Partner's turn-start abilities are the
  // player's too.
  const abilities = seatAbilities(state, player.seat);
  /** Level text for a turn-start ability, from whichever character owns it. */
  const abilityText = (kind: string): string => {
    for (const def of [charDef, partnerDef]) {
      if (def === undefined) continue;
      const entry = (def.levels ?? []).find(l => (def.abilities ?? []).some(a => a.kind === kind && a.level <= l.level));
      if (entry !== undefined) return entry.text;
    }
    return charDef?.text ?? partnerDef?.text ?? '';
  };

  const isKnifeTop = (instanceId: string): boolean => {
    const inst = state.cards[instanceId];
    if (inst === undefined) return false;
    const def = state.cardDefs[inst.cardId];
    return def?.type === 'weapon' && (def.weaponTags?.includes('knife') ?? false);
  };

  const prompts: Prompt[] = [];

  // b4m-ch-022 Agent: "When Agent becomes Level 1/2, choose ..." — the choice
  // is offered at the first turn start after the level is reached.
  if (abilities.some(a => a.kind === 'chosenCardTypeBuyDiscount') && player.agentCardType === undefined) {
    prompts.push({
      id: `ability-${player.seat}-agent-card-v${newVersion}`,
      seat: player.seat,
      text: 'Agent: choose a card type. Cards of that type cost 10 less to buy.',
      options: ['weapon', 'ammunition', 'item', 'action', 'infected', 'character', 'Decline'],
      payload: { kind: 'agentChooseCardType' },
    });
  }
  if (abilities.some(a => a.kind === 'knifeAndChosenWeaponTypeBonus') && player.agentWeaponType === undefined) {
    const weaponTypes = [...new Set(
      Object.values(state.cardDefs)
        .filter(d => d.type === 'weapon' && d.weaponType !== undefined)
        .map(d => d.weaponType as string),
    )].sort();
    if (weaponTypes.length > 0) {
      prompts.push({
        id: `ability-${player.seat}-agent-weapon-v${newVersion}`,
        seat: player.seat,
        text: 'Agent: choose a Weapon type. With a Knife and that type he deals +10 Damage.',
        options: [...weaponTypes, 'Decline'],
        payload: { kind: 'agentChooseWeaponType' },
      });
    }
  }

  if (abilities.some(a => a.kind === 'gainKnifeAtTurnStart')) {
    const options: string[] = [];
    for (const pile of Object.values(state.marketPiles)) {
      const top = pile.cards[0];
      if (top !== undefined && isKnifeTop(top)) {
        options.push(top);
      }
    }
    if (options.length > 0) {
      prompts.push({
        id: `ability-${player.seat}-v${newVersion}`,
        seat: player.seat,
        text: abilityText('gainKnifeAtTurnStart'),
        options: [...options, 'Decline'],
        payload: { kind: 'gainKnifeAtTurnStart' },
      });
    }
  }

  // AW-001 Albert Wesker L0: once per turn, if HP < maxHP, draw +1 card.
  if (abilities.some(a => a.kind === 'drawOncePerTurnIfDamaged') && player.hp < player.maxHp) {
    prompts.push({
      id: `ability-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: abilityText('drawOncePerTurnIfDamaged'),
      options: ['Draw +1 card', 'Decline'],
      payload: { kind: 'drawOncePerTurnIfDamaged' },
    });
  }

  // PR-002 Jill: skip this turn for a super next turn (once per turn; not
  // while a skip reward is already pending).
  if (
    abilities.some(a => a.kind === 'skipTurnForSuperNextTurn') &&
    player.skipRewardPending !== true
  ) {
    prompts.push({
      id: `ability-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: abilityText('skipTurnForSuperNextTurn'),
      options: ['Skip my turn', 'Decline'],
      payload: { kind: 'skipTurn' },
    });
  }

  // PR-009 Rebecca L1: another player +1 card; if so, a player +1 card.
  if (abilities.some(a => a.kind === 'giveOneCardToPlayerThenMaybeAnother')) {
    const others = state.seats.filter(s => s.seat !== player.seat && !s.dead);
    if (others.length > 0) {
      prompts.push({
        id: `ability-${player.seat}-v${newVersion}`,
        seat: player.seat,
        text: abilityText('giveOneCardToPlayerThenMaybeAnother'),
        options: [...others.map(s => String(s.seat)), 'Decline'],
        // Own prompt kind (not AC-017's `giveOneCardToPlayer`): the shared
        // kind would let a Fierce Battle gift mark Rebecca's start-of-turn
        // ability as used.
        payload: { kind: 'rebeccaNurseGift' },
      });
    }
  }

  // FCH-001 Carlos Oliveira L2: at turn start, search discard for an Ammo card.
  if (abilities.some(a => a.kind === 'searchDiscardForAmmoAtTurnStart')) {
    const ammoInDiscard = player.discard.filter(id => {
      const inst = state.cards[id];
      if (!inst) return false;
      const def = state.cardDefs[inst.cardId];
      return def?.type === 'ammunition';
    });
    if (ammoInDiscard.length > 0) {
      prompts.push({
        id: `ability-${player.seat}-v${newVersion}`,
        seat: player.seat,
        text: abilityText('searchDiscardForAmmoAtTurnStart'),
        options: [...ammoInDiscard, 'Decline'],
        payload: { kind: 'carlosSearchAmmo' },
      });
    }
  }

  // PR-010 Hunk L1: reveal hand; 2+ different card types -> +10 damage this turn.
  if (abilities.some(a => a.kind === 'revealHandForDamageIfTwoTypes') && player.hand.length > 0) {
    prompts.push({
      id: `ability-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: abilityText('revealHandForDamageIfTwoTypes'),
      options: ['Reveal my hand', 'Decline'],
      payload: { kind: 'revealHandTwoTypes' },
    });
  }

  // PR-008 Cindy Lennox L2: at full Health, she deals +amount Damage this turn.
  const cindyL2 = abilities.find(a => a.kind === 'fullHpDamageBonusAtTurnStart');
  if (cindyL2 !== undefined && cindyL2.kind === 'fullHpDamageBonusAtTurnStart'
      && player.hp >= player.maxHp) {
    prompts.push({
      id: `ability-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: abilityText('fullHpDamageBonusAtTurnStart'),
      options: [`+${cindyL2.amount} Damage this turn`, 'Decline'],
      payload: { kind: 'cindyFullHpDamage', amount: String(cindyL2.amount) },
    });
  }

  // PR-003 George Hamilton L2: choose X Herbs from hand, reveal them and draw X.
  if (abilities.some(a => a.kind === 'revealHerbsForCards')) {
    const herbIds = player.hand.filter(id =>
      (state.cardDefs[state.cards[id]?.cardId ?? '']?.name ?? '').includes('Herb'));
    if (herbIds.length > 0) {
      prompts.push({
        id: `ability-${player.seat}-v${newVersion}`,
        seat: player.seat,
        text: abilityText('revealHerbsForCards'),
        options: [
          ...herbIds.map((_, i) => `Reveal ${i + 1} Herb${i + 1 > 1 ? 's' : ''}`),
          'Decline',
        ],
        payload: { kind: 'georgeRevealHerbs', herbs: herbIds.join(',') },
      });
    }
  }

  // HUNK (Outbreak) L1: take 10 Damage at the beginning of the turn for +1 Explore.
  const hunkL1 = abilities.find(a => a.kind === 'turnStartDamageForExplore');
  const hunkAmount = hunkL1?.kind === 'turnStartDamageForExplore' ? hunkL1.amount : 10;
  if (hunkL1 !== undefined) {
    prompts.push({
      id: `ability-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: abilityText('turnStartDamageForExplore'),
      options: ['Take 10 Damage for +1 Explore', 'Decline'],
      payload: { kind: 'turnStartDamageForExplore', amount: String(hunkAmount) },
    });
  }

  // Ada Wong (Outbreak) L2: reveal any number of action cards for +1 card each.
  if (abilities.some(a => a.kind === 'turnStartRevealActionsForCards') && player.hand.length > 0) {
    prompts.push({
      id: `ability-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: abilityText('turnStartRevealActionsForCards'),
      options: [...player.hand, 'DONE'],
      payload: { kind: 'turnStartRevealActionsForCards', count: '0' },
    });
  }

  // Rebecca Chambers (Outbreak) L1: discard any number of cards from hand to
  // decrease her Infection Level by 1 per card discarded.
  if (abilities.some(a => a.kind === 'turnStartDiscardForInfection') && player.hand.length > 0) {
    prompts.push({
      id: `ability-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: abilityText('rebeccaDiscardForInfection'),
      options: [...player.hand, 'DONE'],
      payload: { kind: 'rebeccaDiscardForInfection', count: '0' },
    });
  }

  // Luis Sera L1: optional +1 card if discard pile has <= 10 cards.
  if (abilities.some(a => a.kind === 'optionalPlusOneCardWithDiscardCondition')) {
    if (player.discard.length <= 10) {
      prompts.push({
        id: `ability-${player.seat}-v${newVersion}`,
        seat: player.seat,
        text: abilityText('luisPlusOneCard'),
        options: ['Yes', 'No'],
        payload: { kind: 'luisPlusOneCard' },
      });
    }
  }

  // Wesker (Nightmare) L1: at turn start, if exactly one other player's char has <= threshold HP, may +1 card.
  const weskerL1 = abilities.find(a => a.kind === 'plusOneCardAtTurnStartIfSingleLowHpPlayer') as { hpThreshold: number } | undefined;
  if (weskerL1 !== undefined) {
    const lowHpOthers = state.seats.filter(s => s.seat !== player.seat && !s.dead && s.hp <= weskerL1.hpThreshold);
    if (lowHpOthers.length === 1) {
      prompts.push({
        id: `ability-${player.seat}-v${newVersion}`,
        seat: player.seat,
        text: abilityText('weskerPlusOneCard'),
        options: ['Yes', 'No'],
        payload: { kind: 'weskerPlusOneCard' },
      });
    }
  }

  // Sergei L1: optional self-damage for +10 damage this turn.
  if (abilities.some(a => a.kind === 'optionalSelfDamageForDamageThisTurn')) {
    const ab = abilities.find(a => a.kind === 'optionalSelfDamageForDamageThisTurn')!;
    prompts.push({
      id: `ability-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: abilityText('sergeiSelfDamage'),
      options: [`Take ${ab.damage} damage for +${ab.amount} damage`, 'Decline'],
      payload: { kind: 'sergeiSelfDamage' },
    });
  }

  // Josh Stone L2: at turn start, if at max HP, may move one weapon from discard to hand.
  if (
    abilities.some(a => a.kind === 'weaponFromDiscardToHandAtTurnStartIfMaxHp') &&
    player.hp === player.maxHp
  ) {
    const weaponsInDiscard = player.discard.filter(id => {
      const ci = state.cards[id];
      const cd = ci ? state.cardDefs[ci.cardId] : undefined;
      return cd?.type === 'weapon';
    });
    if (weaponsInDiscard.length > 0) {
      prompts.push({
        id: `ability-${player.seat}-v${newVersion}`,
        seat: player.seat,
        text: abilityText('recoverWeaponFromDiscardToHand'),
        options: [...weaponsInDiscard, 'Decline'],
        payload: { kind: 'recoverWeaponFromDiscardToHand' },
      });
    }
  }

  // CH-033 Zombie C: at the beginning of your turn, may move one infection card
  // from hand to the bottom of the Infection Deck, then take the top card of
  // the Infection Deck into hand.
  if (abilities.some(a => a.kind === 'zombieCTurnStartInfectionSwap')) {
    const infectionInHand = player.hand.filter(id => state.cards[id]?.cardId.startsWith('in-'));
    if (infectionInHand.length > 0 && (state.infectionDeck?.length ?? 0) > 0) {
      prompts.push({
        id: `ability-${player.seat}-v${newVersion}`,
        seat: player.seat,
        text: abilityText('zombieCTurnStartInfectionSwap'),
        options: [...infectionInHand, 'Decline'],
        payload: { kind: 'zombieCTurnStartInfectionSwap' },
      });
    }
  }

  // CH-046 Claire Redfield (Mercenaries) L1: at turn start, may get -1 Buy for
  // -amount Ammo Requirement on all weapons this turn.
  const claireBuy = abilities.find(a => a.kind === 'turnStartBuyForAmmoDiscount');
  if (claireBuy !== undefined && claireBuy.kind === 'turnStartBuyForAmmoDiscount') {
    prompts.push({
      id: `claire-buy-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: abilityText('claireBuyForAmmo'),
      options: ['Yes', 'No'],
      payload: { kind: 'claireBuyForAmmo', amount: String(claireBuy.amount) },
    });
  }

  // CR-001 Claire Redfield L2 (SPECIALIST): at turn start, may get
  // +actions Actions and -buy Buy.
  const specialist = abilities.find(a => a.kind === 'turnStartActionsForBuy');
  if (specialist !== undefined && specialist.kind === 'turnStartActionsForBuy') {
    prompts.push({
      id: `specialist-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: abilityText('specialistActionsForBuy'),
      options: ['Yes', 'No'],
      payload: { kind: 'specialistActionsForBuy', actions: String(specialist.actions), buy: String(specialist.buy) },
    });
  }

  // RC-001 Rebecca Chambers L1 (1/1) and fr-001 Francis L2 (2/2): at turn
  // start, may draw N cards then discard N.
  if (abilities.some(a => a.kind === 'turnStartDrawThenDiscardCard')) {
    const dd = abilities.find(a => a.kind === 'turnStartDrawThenDiscardCard');
    const drawN = dd?.kind === 'turnStartDrawThenDiscardCard' ? (dd.draw ?? 1) : 1;
    const discardN = dd?.kind === 'turnStartDrawThenDiscardCard' ? (dd.discard ?? 1) : 1;
    prompts.push({
      id: `ability-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: `At the beginning of your turn, you can get +${drawN} card${drawN === 1 ? '' : 's'}, and if you do, discard ${discardN} card${discardN === 1 ? '' : 's'}.`,
      options: ['Draw & Discard', 'Pass'],
      payload: { kind: 'rebeccaTurnStartDrawAndDiscard', draw: String(drawN), discard: String(discardN) },
    });
  }

  // CH-000 Rachael Foley L1: at turn start, may get +1 Explore — and if she
  // does, she must Explore at least twice this turn.
  if (abilities.some(a => a.kind === 'turnStartPlusExploreRequiresTwoExplores')) {
    prompts.push({
      // Distinct id: several turn-start abilities share the generic
      // `ability-<seat>-v<version>` id, and two prompts with the same id would
      // collide (chooseOption removes EVERY prompt with that id).
      id: `rachael-explore-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: abilityText('turnStartPlusExploreRequiresTwoExplores'),
      options: ['Gain +1 Explore', 'Decline'],
      payload: { kind: 'turnStartPlusExploreRequiresTwoExplores' },
    });
  }

  // B4M-CH-009 Chris: at turn start, may get +1 Explore and +amount Damage
  // this turn - and if he does, he must Explore at least twice this turn.
  const chris009 = abilities.find(a => a.kind === 'turnStartPlusExploreRequiresTwoExploresAndDamage');
  if (chris009 !== undefined && chris009.kind === 'turnStartPlusExploreRequiresTwoExploresAndDamage') {
    prompts.push({
      id: `chris009-explore-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: abilityText('turnStartPlusExploreRequiresTwoExploresAndDamage'),
      options: ['Gain +1 Explore', 'Decline'],
      payload: { kind: 'chris009ExploreDamage', amount: String(chris009.amount) },
    });
  }

  return prompts;
}

export function setup(setup: GameSetup, cards: ReadonlyArray<CardDef>, piles: ReadonlyArray<{ pileId: string; cardIds: readonly string[]; topFirst?: boolean }>, mansionCards?: ReadonlyArray<{ cardId: string; count: number }>, winInfectedCardId?: string, b4m?: B4mScenarioDef): GameState {
  // Speed Mini-Game (RE5 Mercenaries Game Mode 3): a self-contained 2-player
  // race that uses none of the character/resource/mansion machinery below.
  if (isSpeedMiniScenario(setup.scenario) || setup.speedMiniMode === true) {
    return buildSpeedGameState(setup);
  }
  const defsById = new Map(cards.map(c => [c.id, c]));
  const cardDefs: Record<string, CardDef> = {};
  for (const c of cards) cardDefs[c.id] = c;

  const instances: Record<string, CardInstance> = {};
  const register = (instanceId: string, cardId: string, zone: CardZone, pileId?: string): void => {
    instances[instanceId] = {
      instanceId,
      cardId,
      location: pileId !== undefined && zone === 'marketPile'
        ? { zone, index: 0, pileId }
        : { zone, index: 0 },
    };
  };

  let rng = makeRng(setup.seed);
  const rngShuffle = (items: readonly string[]): readonly string[] => {
    const r = shuffle(rng, items);
    rng = r.rng;
    return r.value;
  };

  // Outbreak: Infected Character cards (Zombie A/B/C) are NOT selectable — they
  // only ever enter play through the infection-counter reanimation rule. They
  // are still resolved when named explicitly (resolveCharacterDef below finds
  // them in ALL_CARDS), so such a seat plays under the Infected Character rules.
  const characterIds = cards.filter(isSelectableCharacter).map(c => c.id);
  /**
   * A MANUAL pick may name ANY expansion's character, including one outside this
   * scenario's card list (Manny ruling 2026-11-23). The lobby offers the whole
   * pool while Random still draws only from `cards`, so an out-of-pool id has to
   * be resolved here — otherwise the seat silently gets the generic 100-HP card
   * with no abilities (the old "legacy lenient behavior" path).
   */
  const resolveCharacterDef = (id: string | undefined): CardDef | undefined => {
    if (id === undefined) return undefined;
    const inPool = defsById.get(id);
    if (inPool !== undefined) return inPool;
    const extra = [...ALL_CARDS, ...CUSTOM_CARDS].find(c => c.id === id && c.type === 'character');
    if (extra !== undefined) {
      defsById.set(extra.id, extra);
      cardDefs[extra.id] = extra;
    }
    return extra;
  };
  // Outbreak mode: infection levels, the Infection Deck and Infected Characters.
  const outbreakMode = setup.outbreakMode === true || isOutbreakScenario(setup.scenario);
  // Booklet Skill System scenarios always run the draft, toggle or not.
  const skillSystemOn = setup.skillSystem === true || isSkillSystemScenario(setup.scenario);
  // INFECTION game mode turns on the same infection rules (levels, the
  // face-down Infection Deck, turn-start/end-of-turn draws) WITHOUT the
  // Outbreak win condition — see GameSetup.infectionMode.
  const infectionMode = outbreakMode || setup.infectionMode === true;
  // Versus Mode (Premier rulebook p.18-20). Turned on by the dedicated Versus
  // scenarios or by the toggle on any supported (non-Back-For-More) scenario.
  // Versus takes precedence over Mercenary: the two modes are mutually
  // exclusive, and a Versus game never builds a Mansion.
  const versusMode = isVersusScenario(setup.scenario)
    || (setup.versusMode === true && b4m === undefined);
  // Premier Mercenary Mode (rulebook p.10). Back For More has its own Mercenary
  // branch and must never be treated as Premier. Versus suppresses it.
  const premierMercenaryMode = !versusMode && b4m === undefined
    && (setup.mercenaryMode === true || isMercenaryScenario(setup.scenario));
  // Characters are unique per game (user ruling): each seat gets its own
  // character card. Random picks draw from the remaining pool (no
  // replacement), and explicit picks consume their slot — a duplicate
  // explicit character that another seat already claimed is a setup error.
  // Out-of-pool picks never enter `remainingCharacters`, so their duplicates
  // are tracked separately.
  const remainingCharacters = [...characterIds];
  const claimedCharacters = new Set<string>();
  const claimedPartners = new Set<string>();

  // Every known CHARACTER def, used by "a random character NAMED X becomes
  // your Partner" setup effects (cu-006 Ashley -> Leon S. Kennedy). The
  // scenario pool is smaller than this on purpose: the card may fetch any
  // printing, including one the room did not deal.
  const allCharacterDefs = new Map<string, CardDef>();
  for (const c of [...cards, ...ALL_CARDS, ...CUSTOM_CARDS]) {
    if (c.type === 'character') allCharacterDefs.set(c.id, c);
  }

  // Fan Ada Wong promo (CH-006C) L1: her setup Crossbow is resolved after the
  // Resource Area piles are built, so remember which seats control her.
  const adaCrossbowSeats: number[] = [];

  const seats: PlayerState[] = setup.players.map((p, i) => {
    let characterCardId = p.characterCardId || undefined;
    if (characterCardId !== undefined) resolveCharacterDef(characterCardId);
    if (characterCardId === undefined) {
      if (remainingCharacters.length === 0) {
        throw new Error(`not enough unique characters for ${setup.players.length} players`);
      }
      const pick = nextInt(rng, remainingCharacters.length);
      rng = pick.rng;
      characterCardId = remainingCharacters[pick.value] as string;
      remainingCharacters.splice(pick.value, 1);
    } else if (remainingCharacters.includes(characterCardId)) {
      // Explicit pick: remove it from the pool so later random picks cannot
      // collide with it.
      remainingCharacters.splice(remainingCharacters.indexOf(characterCardId), 1);
    } else if (claimedCharacters.has(characterCardId) || characterIds.includes(characterCardId)) {
      // Either an out-of-pool character a previous seat already named, or a
      // known character an earlier seat already claimed.
      throw new Error(`character ${characterCardId} already assigned to another player`);
    }
    claimedCharacters.add(characterCardId);
    characterCardId = characterCardId ?? '';
    const def = defsById.get(characterCardId);
    const maxHp = def?.maxHp ?? 100;
    const characterInstanceId = `${characterCardId}#${i + 1}`;
    register(characterInstanceId, characterCardId, 'hand');

    // Partner (Alliance): assign a partner character to this seat when
    // partnerMode is on or an explicit partnerCharacterId is provided.
    let partnerInstanceId: string | undefined;
    let partnerCardId: string | undefined;
    // cu-006 Ashley: the card itself hands her a Partner, so it overrides both
    // the room's Partner Modification setting and any manual partner pick.
    const namedPartnerAbility = (def?.abilities ?? []).find(a => a.kind === 'setupNamedPartner');
    const wantPartner = setup.partnerMode === true || !!p.partnerCharacterId || namedPartnerAbility !== undefined;
    if (wantPartner) {
      if (namedPartnerAbility !== undefined && namedPartnerAbility.kind === 'setupNamedPartner') {
        // Every printing whose name matches exactly is eligible (the database
        // has three "Leon S. Kennedy" cards). Prefer one no other seat already
        // controls; if they are all in play the card still grants a Partner.
        const matches = [...allCharacterDefs.values()].filter(c =>
          c.name === namedPartnerAbility.name && c.infectedCharacter !== true && canBePartner(c));
        const free = matches.filter(c => !claimedCharacters.has(c.id) && !claimedPartners.has(c.id) && c.id !== characterCardId);
        const partnerPool = free.length > 0 ? free : matches;
        if (partnerPool.length === 0) {
          throw new Error(`no character named ${namedPartnerAbility.name} can be this seat's partner`);
        }
        const pick = nextInt(rng, partnerPool.length);
        rng = pick.rng;
        partnerCardId = (partnerPool[pick.value] as CardDef).id;
        resolveCharacterDef(partnerCardId);
        if (remainingCharacters.includes(partnerCardId)) {
          remainingCharacters.splice(remainingCharacters.indexOf(partnerCardId), 1);
        }
      } else {
        partnerCardId = p.partnerCharacterId || undefined;
        // A manual pick may name an out-of-pool character, so resolve its def
        // before the partner-eligibility check below.
        if (partnerCardId !== undefined) resolveCharacterDef(partnerCardId);
        // A character that cannot receive attachments (Chris L1) can only ever
        // be a Main character — never a Partner.
        if (partnerCardId !== undefined && !canBePartner(defsById.get(partnerCardId))) {
          throw new Error(`character ${partnerCardId} cannot be a partner`);
        }
        if (partnerCardId === undefined) {
          // Random partners draw from the pool minus main-only characters.
          const partnerPool = remainingCharacters.filter(id => canBePartner(defsById.get(id)));
          if (partnerPool.length === 0) {
            throw new Error(`not enough unique characters for partner of seat ${i}`);
          }
          const pick = nextInt(rng, partnerPool.length);
          rng = pick.rng;
          partnerCardId = partnerPool[pick.value] as string;
          remainingCharacters.splice(remainingCharacters.indexOf(partnerCardId), 1);
        } else if (remainingCharacters.includes(partnerCardId)) {
          remainingCharacters.splice(remainingCharacters.indexOf(partnerCardId), 1);
        } else if (claimedPartners.has(partnerCardId) || characterIds.includes(partnerCardId)) {
          throw new Error(`character ${partnerCardId} already assigned to another player/partner`);
        }
      }
      if (partnerCardId !== undefined) claimedPartners.add(partnerCardId);
      partnerCardId = partnerCardId ?? '';
      const partnerInstanceIdStr = `${partnerCardId}#p${i + 1}`;
      partnerInstanceId = partnerInstanceIdStr;
      register(partnerInstanceIdStr, partnerCardId, 'hand');
    }

    // Starting deck: either custom character-specific inventory (from RESchar.pdf)
    // or the default rulebook starter (7x Ammo x10, 1x Handgun, 2x Combat Knife).
    // Premier Mercenary Mode ALWAYS uses the p.10 inventories for the ten
    // Premier Characters, regardless of the Custom Starting Inventories toggle.
    const premierMercEntry = premierMercenaryMode
      ? getPremierMercenaryStartingInventory(characterCardId)
      : undefined;
    const useCustomInventory = setup.customStartingInventories === true;
    const customEntry = premierMercEntry
      ?? (useCustomInventory ? getCustomStartingInventory(characterCardId) : undefined);
    const customUsesMercAmmo = premierMercEntry === undefined
      && useCustomInventory
      && usesMercenariesAmmoForCustomInventory(characterCardId);

    // Mercenaries Basic Resources: prefer the Mercenaries printings of the basic
    // three cards (am-005/we-049/we-050) so the opening deck matches the
    // swapped Resource Area. For custom inventories with Mercenaries ammo,
    // we also prefer Mercenaries ammo cards.
    const mercBasic = setup.mercenariesBasicResources === true || customUsesMercAmmo || scenarioUsesMercenariesBasics(setup.scenario);
    const mercBasicId = (pileId: string): string | undefined => MERCENARIES_BASIC_RESOURCES[pileId]?.[0];
    const pickBasic = (pileId: string, byStats: () => CardDef | undefined): CardDef | undefined =>
      (mercBasic ? cards.find(c => c.id === mercBasicId(pileId)) : undefined) ?? byStats();

    const deckCards: string[] = [];
    const deckId = (cardId: string, n: number): string => `${cardId}#s${i + 1}_${n}`;

    if (customEntry) {
      // Custom character-specific starting inventory from RESchar.pdf (or the
      // Premier Mercenary p.10 table, which uses real Premier card ids).
      for (const { cardId, count } of customEntry.cards) {
        // For CH-044..CH-051, use Mercenaries ammo cards instead of standard
        let finalCardId = cardId;
        if (customUsesMercAmmo && (cardId === 'am-010' || cardId === 'am-020')) {
          const mercAmmoId = mercBasicId(cardId === 'am-010' ? 'am10' : 'am20');
          if (mercAmmoId) finalCardId = mercAmmoId;
        }
        const finalDef = cards.find(c => c.id === finalCardId);
        if (finalDef === undefined) {
          throw new Error(`Custom starting inventory: unknown card ${finalCardId} for character ${characterCardId}`);
        }
        for (let j = 0; j < count; j++) {
          const id = deckId(finalCardId, j + 1);
          deckCards.push(id);
          register(id, finalCardId, 'hand');
        }
      }
    } else {
      // Default rulebook starter: 7x Ammo x10, 1x Handgun, 2x Combat Knife
      const ammoDef = pickBasic('am10', () => cards.find(c => c.type === 'ammunition' && c.bonuses?.ammo === 10 && c.bonuses?.gold === 10));
      const handgunDef = pickBasic('hg', () => cards.find(c => c.type === 'weapon' && c.cost === 20 && c.ammoReq === 20 && c.damage === 10));
      const knifeDef = pickBasic('kn', () => cards.find(c => c.type === 'weapon' && c.cost === 0 && c.ammoReq === 0 && c.damage === 5));
      const ammoId = ammoDef?.id ?? '';
      const handgunId = handgunDef?.id ?? '';
      const knifeId = knifeDef?.id ?? '';
      if (ammoId !== '') {
        for (let j = 0; j < 7; j++) {
          const id = deckId(ammoId, j + 1);
          deckCards.push(id);
          register(id, ammoId, 'hand');
        }
      }
      if (handgunId !== '') {
        const id = deckId(handgunId, 1);
        deckCards.push(id);
        register(id, handgunId, 'hand');
      }
      if (knifeId !== '') {
        for (let j = 0; j < 2; j++) {
          const id = deckId(knifeId, j + 1);
          deckCards.push(id);
          register(id, knifeId, 'hand');
        }
      }
    }

    const inventory = rngShuffle(deckCards);

    // B4M-CH-005 L1: "At the start of the game, shuffle 1 'Stun Rod' into your
    // Inventory." She only has to be IN the game — Main or Partner.
    const wantsStunRod = characterCardId === 'b4m-ch-005' || partnerCardId === 'b4m-ch-005';
    let stunRodInstanceId: string | undefined;
    if (wantsStunRod && defsById.get('we-028') !== undefined) {
      stunRodInstanceId = 'we-028#b4m';
      let suffix = 1;
      while (instances[stunRodInstanceId] !== undefined) stunRodInstanceId = `we-028#b4m${suffix++}`;
      register(stunRodInstanceId, 'we-028', 'inventory');
    }
    const inventoryWithStunRod = stunRodInstanceId === undefined
      ? inventory
      : rngShuffle([...inventory, stunRodInstanceId]);

    // Fan Ada Wong promo (CH-006C) L1: she starts with a Crossbow shuffled
    // into her Inventory. The physical card is picked once the market piles
    // exist (below), so only record the seat here.
    if (characterCardId === 'ch-006c' || partnerCardId === 'ch-006c') {
      adaCrossbowSeats.push(i);
    }

    return {
      seat: i,
      name: p.name,
      controller: p.controller,
      ...(p.botLevel !== undefined ? { botLevel: p.botLevel } : {}),
      characterInstanceId,
      ...(partnerInstanceId !== undefined ? { partnerInstanceId } : {}),
      // Back For More CS-008 Defense Lv.2: +20 Maximum Health (Requirement 0,
      // so it is always active while owned). Bought between Chapters only.
      hp: maxHp + (setup.campaignSkills?.[i]?.includes('b4m-cs-008') ? 20 : 0),
      maxHp: maxHp + (setup.campaignSkills?.[i]?.includes('b4m-cs-008') ? 20 : 0),
      ...(partnerInstanceId !== undefined ? { partnerHp: (defsById.get(partnerInstanceId!.split('#')[0]!)?.maxHp ?? 100), partnerMaxHp: (defsById.get(partnerInstanceId!.split('#')[0]!)?.maxHp ?? 100) } : {}),
      decorations: 0,
      // Back For More Campaign: Skills bought between Chapters persist here.
      ...(setup.campaignSkills?.[i] !== undefined ? { campaignSkills: setup.campaignSkills[i] } : {}),
      // Chris (and any level1At: 0 character) starts with their L1 ability
      // active; everyone else starts at level 0 until their first decoration.
      level: levelForDecorations(def?.level1At, def?.level2At, 0),
      turnAmmo: 0,
      turnGold: 0,
      actionsLeft: 1,
      buysLeft: 1,
      exploresLeft: 1,
      weaponDamageBonusThisTurn: 0,
      damageMultiplierThisTurn: undefined,
...(infectionMode ? { infectionCards: [] as string[], isInfectedCharacter: def?.infectedCharacter === true, exploredOrAttackedThisTurn: false } : {}),
    gainedThisTurn: [],
      damagePerAdditionalActionThisTurn: 0,
      attached: [],
      inventory: inventoryWithStunRod,
      hand: [],
      discard: [],
      playArea: [],
      downed: false,
      dead: false,
    };
  });

  const drawnHands: PlayerState[] = seats.map(seat => {
    const d = draw({ deck: seat.inventory, discard: [], reshuffledDiscard: [], count: 5 });
    return { ...seat, inventory: d.deck, hand: d.hand };
  });

  // Mansion: infected + token + Yellow Herb (plusMaxHp20 item — id-independent)
  const isMansionCard = (c: CardDef): boolean =>
    c.type === 'infected' || c.type === 'token' || (c.type === 'item' && (c.itemEffects?.some(e => e.kind === 'plusMaxHp') ?? false));
  // Custom card line (MX-001..): present in `cards` only when the room
  // enabled it, and always appended to the Mansion (custom cards are
  // mansion-only — they are never dealt into the market).
  // Custom EVENT cards (ev-001 Zombie Grab) live in the Mansion too, even though
  // isMansionCard() only covers the official set's card types.
  const isCustomMansionCard = (c: CardDef): boolean => {
    // Definition-only dependencies (BFMM-001 -> MA-SNK) are available to the
    // card that summons them but are never dealt as ordinary Mansion cards.
    if (c.definitionOnly === true) return false;
    // CE mode owns the CE-001..CE-012 cards: `setup` below picks a random subset
    // of them for the Mansion, so the picker-driven pass must not add all twelve.
    if (setup.ceMode === true && CE_CARD_IDS.includes(c.id)) return false;
    return c.set === 'custom' && (c.mansion === true || isMansionCard(c) || c.type === 'event');
  };
  // Back For More lists every Mansion card explicitly (split lists or the
  // Classic Mansion list), so the generic "all custom Mansion cards" sweep must
  // not run for B4M scenarios — it would add every B4M Infected a second time.
  const customMansion = b4m === undefined ? cards.filter(isCustomMansionCard) : [];
  let mansionDeck: readonly string[];
  // Back For More state seeded by the split-Mansion branch below.
  let b4mMansionState: import('../types').B4mMansionState | undefined;
  let b4mActiveLocation: import('../types').B4mActiveLocationState | undefined;
  let b4mRoundState: import('../types').B4mRoundState | undefined;
  let b4mCivilians: readonly import('../types').B4mCivilianState[] | undefined;
  let b4mGroups: readonly (readonly number[])[] | undefined;
  let b4mMercenaryState: import('../types').B4mMercenaryState | undefined;
  let b4mSupplyIds: readonly string[] = [];

  if (b4m?.mansion !== undefined) {
    const m = b4m.mansion;
    const tagList = (list: ReadonlyArray<{ cardId: string; count: number }>, tag: string, zone: CardZone = 'mansionDeck'): string[] => {
      const out: string[] = [];
      for (const { cardId, count } of list) {
        const def = defsById.get(cardId);
        if (def === undefined) continue;
        for (let j = 0; j < count; j++) {
          const id = `${cardId}#${tag}${j + 1}`;
          out.push(id);
          register(id, cardId, zone);
        }
      }
      return out;
    };
    // Basic Infected scale with Player count and join the Core before the split.
    const coreIds = tagList(m.core, 'core');
    if (m.basicInfected !== undefined && defsById.get(m.basicInfected) !== undefined) {
      const n = b4mBasicInfectedCount(setup.players.length);
      for (let j = 0; j < n; j++) {
        const id = `${m.basicInfected}#basic${j + 1}`;
        coreIds.push(id);
        register(id, m.basicInfected, 'mansionDeck');
      }
    }
    const shuffledCore = rngShuffle(coreIds);
    const half = Math.ceil(shuffledCore.length / 2);
    const stackA = rngShuffle([...tagList(m.partA, 'a'), ...shuffledCore.slice(0, half)]);
    const stackB = rngShuffle([...tagList(m.partB, 'b'), ...shuffledCore.slice(half)]);
    // Location B sits face down at the A/B boundary.
    const locationBId = `${m.locationB}#locB1`;
    register(locationBId, m.locationB, 'mansionDeck');
    mansionDeck = [...stackA, locationBId, ...stackB];
    // Location A starts face up next to the Mansion.
    const locationAId = `${m.locationA}#locA1`;
    register(locationAId, m.locationA, 'supply');
    b4mActiveLocation = { instanceId: locationAId, cardId: m.locationA, counters: {} };
    // LO-023 Aircraft Carrier: "At the start of the Game, Players divide
    // themselves into 2 groups as evenly as possible." Seat order, first group
    // gets the odd seat.
    if (m.locationA === 'b4m-lo-023') {
      const seats = setup.players.map((_, i) => i);
      const half = Math.ceil(seats.length / 2);
      b4mGroups = [seats.slice(0, half), seats.slice(half)];
    }
    // LO-009 Tower Blocks: "At the start of the Game, put 4 Civilian
    // Characters from outside the Game next to this Location." They are
    // virtual tokens (the physical CH-024/025 copies stay in the Side pile).
    if (m.locationA === 'b4m-lo-009') {
      const civHp = defsById.get('b4m-ch-024')?.maxHp ?? 50;
      b4mCivilians = ['b4m-ch-024', 'b4m-ch-024', 'b4m-ch-025', 'b4m-ch-025'].map(sourceCardId => ({
        locationInstanceId: locationAId,
        hp: civHp,
        rescued: false,
        sourceCardId,
      }));
    }
    // Side cards stay outside the Mansion until a card effect asks for them.
    const sideIds = tagList(m.side ?? [], 'side', 'supply');
    b4mSupplyIds = [locationAId, ...sideIds];
    b4mMansionState = {
      phase: 'partA',
      locationA: locationAId,
      locationB: locationBId,
      side: sideIds,
    };
    // LO-019 Crypt: "At the start of the Game, put 1 \"Twisted Puzzles\" Event on
    // the top of the Mansion."
    if (m.locationA === 'b4m-lo-019') {
      const twisted = sideIds.find(id => (defsById.get(instances[id]?.cardId ?? '')?.name ?? '') === 'Twisted Puzzles');
      if (twisted !== undefined) {
        register(twisted, instances[twisted]!.cardId, 'mansionDeck');
        mansionDeck = [twisted, ...mansionDeck];
        b4mSupplyIds = [locationAId, ...sideIds.filter(id => id !== twisted)];
        b4mMansionState = { ...b4mMansionState, side: sideIds.filter(id => id !== twisted) };
      }
    }
    const safeRounds = setup.safeRounds ?? (setup.easyMode === true ? 4 : b4m.safeRounds);
    b4mRoundState = {
      number: 1,
      safeRounds,
      mandatoryFrom: safeRounds + 1,
      exploredThisTurn: [],
      startTurnNumber: 1,
    };
  } else {
  const mansionIds: string[] = [];
  // Card ids already committed to the Mansion by either branch below. The
  // INFECTION game mode consults this so it never doubles the Outbreak
  // scenario's own copies.
  const mansionCardIds = new Set<string>();
  let flatMansion = versusMode ? [] : (mansionCards ?? b4m?.mansionList);
  // Mercenaries difficulty mansion (RE5 rulebook pp.10-11 / Booklet v2 p.3):
  // the lobby selector swaps the scenario's Mercenaries mansion for one of the
  // three curated presets (The Cult / Tribal Technology / Majini Rock). It is a
  // whole-deck replacement, applied before the Mercenary Mode modification so
  // the Bonus cards still join in Mercenary Mode.
  if (setup.mercenaryDifficulty !== undefined && !versusMode && b4m === undefined) {
    flatMansion = mercenaryDifficultyMansionFor(setup.mercenaryDifficulty);
  }
  // Premier Mercenary Mode: replace the Story Mansion cards the rulebook
  // removes with the Bonus cards (MA-018..MA-021). Also applies when the toggle
  // is used on an arbitrary Story/Outbreak scenario.
  if (premierMercenaryMode) flatMansion = mercenaryMansionFor(flatMansion);
  if (flatMansion !== undefined) {
    for (const mc of flatMansion) {
      const c = defsById.get(mc.cardId);
      if (c === undefined) continue;
      mansionCardIds.add(c.id);
      for (let j = 0; j < mc.count; j++) {
        const id = `${c.id}#${j + 1}`;
        mansionIds.push(id);
        register(id, c.id, 'mansionDeck');
      }
    }
    // Mutation Mayhem: draw the random JM/CM Mutation slots from the game RNG
    // so the Mansion is same-seed deterministic. Only for the built-in list —
    // an explicit `mansionCards` override (tests) supplies its own contents.
    if (mansionCards === undefined && b4m?.randomMutations !== undefined) {
      for (const slot of b4m.randomMutations) {
        const picked = rngShuffle(b4mMutationPool(cards, slot.band)).slice(0, slot.count);
        const perCard = new Map<string, number>();
        for (const cardId of picked) perCard.set(cardId, (perCard.get(cardId) ?? 0) + 1);
        for (const [cardId, count] of perCard) {
          const c = defsById.get(cardId);
          if (c === undefined) continue;
          mansionCardIds.add(c.id);
          for (let j = 0; j < count; j++) {
            const id = `${c.id}#rand${j + 1}`;
            if (instances[id] !== undefined) continue;
            mansionIds.push(id);
            register(id, c.id, 'mansionDeck');
          }
        }
      }
    }
  } else {
    for (const c of cards) {
      if (c.set === 'custom' || c.definitionOnly === true) continue;
      if (!isMansionCard(c)) continue;
      mansionCardIds.add(c.id);
      for (let j = 0; j < c.copies; j++) {
        const id = `${c.id}#${j + 1}`;
        mansionIds.push(id);
        register(id, c.id, 'mansionDeck');
      }
    }
  }
  // Mercenary Mode (B4M p.24-25 / Premier p.10): teams, Combo Piles and the
  // shared turn pool.
  if (b4m?.mode === 'mercenary') {
    b4mMercenaryState = b4mMercenarySetup(setup.players.length, { mode: 'b4m' });
  } else if (premierMercenaryMode) {
    b4mMercenaryState = b4mMercenarySetup(setup.players.length, {
      mode: 'premier',
      teamMode: setup.mercenaryTeamMode,
      seatTeams: setup.mercenarySeatTeams,
    });
  }
  // INFECTION game mode: the Outbreak mansion cards join ANY scenario's
  // Mansion deck. The '#inf' suffix keeps these instances distinct from
  // any same-numbered copy a scenario already listed.
  if (setup.infectionMode === true && !versusMode) {
    for (const mc of OUTBREAK_MANSION) {
      const c = defsById.get(mc.cardId);
      if (c === undefined || mansionCardIds.has(c.id)) continue;
      mansionCardIds.add(c.id);
      for (let j = 0; j < mc.count; j++) {
        const id = `${c.id}#inf${j + 1}`;
        if (instances[id] !== undefined) continue;
        mansionIds.push(id);
        register(id, c.id, 'mansionDeck');
      }
    }
  }
  // The count for a scaling card (mansionScaleDivisor, e.g. BFMM-001 Item
  // Crate: one per 10 Mansion cards) is floor(size/10) of the deck BEFORE any
  // custom card's own copies join — so the crates scale with the scenario and
  // never inflate each other's count.
  const mansionSizeBeforeCustom = mansionIds.length;
  for (const c of (versusMode ? [] : customMansion)) {
    const copies = c.mansionScaleDivisor !== undefined
      ? Math.floor(mansionSizeBeforeCustom / c.mansionScaleDivisor)
      : c.copies;
    for (let j = 0; j < copies; j++) {
      const id = `${c.id}#${j + 1}`;
      mansionIds.push(id);
      register(id, c.id, 'mansionDeck');
    }
  }
  // "The House with a Clock in Its Walls": X = ceil(Mansion size / 15) random
  // Locations hide in the Mansion deck (X is computed BEFORE they are added).
  // Shuffle until no two Locations are adjacent; a deterministic interleave
  // is the fallback (X <= ceil(N/15) always leaves enough gaps).
  const clockPool = setup.clockMode === true && !versusMode ? cards.filter(c => c.type === 'location') : [];
  const clockWant = Math.min(Math.ceil(mansionIds.length / 15), clockPool.length);
  const clockPicked = clockWant > 0 ? rngShuffle(clockPool.map(c => c.id)).slice(0, clockWant) : [];
  const clockIds = clockPicked.map(cardId => {
    const id = `${cardId}#clock1`;
    register(id, cardId, 'mansionDeck');
    return id;
  });
  // CE mode: X = floor(Mansion size / 10) random CE-001..CE-012 event cards join
  // the Mansion deck. X is computed BEFORE they are added, exactly like the
  // Clock mode above, so the two options do not inflate each other's count.
  const cePool = setup.ceMode === true && !versusMode ? CE_CARD_IDS.filter(id => defsById.has(id)) : [];
  const ceWant = Math.min(Math.floor(mansionIds.length / 10), cePool.length);
  const cePicked = ceWant > 0 ? rngShuffle(cePool).slice(0, ceWant) : [];
  const ceIds = cePicked.map(cardId => {
    const id = `${cardId}#ce1`;
    register(id, cardId, 'mansionDeck');
    return id;
  });
  if (clockIds.length > 0 || ceIds.length > 0) {
    const all = [...mansionIds, ...clockIds, ...ceIds];
    const clockSet = new Set(clockIds);
    const ceSet = new Set(ceIds);
    // "no two CE cards in sequential order" = never two of them in adjacent
    // slots; the Clock mode applies the same rule to Locations.
    const adjacent = (ids: readonly string[]): boolean =>
      ids.some((id, i) => i > 0
        && ((ceSet.has(id) && ceSet.has(ids[i - 1]!))
          || (clockSet.has(id) && clockSet.has(ids[i - 1]!))));
    let shuffled = rngShuffle(all);
    let tries = 0;
    while (adjacent(shuffled) && tries < 100) {
      shuffled = rngShuffle(all);
      tries += 1;
    }
    if (adjacent(shuffled)) {
      // Deterministic interleave fallback: alternate plain cards and special
      // ones. X <= floor(N/10) (CE) / ceil(N/15) (Clock) always leaves gaps.
      const spread = new Set([...clockIds, ...ceIds]);
      const non = shuffled.filter(id => !spread.has(id));
      const specials = shuffled.filter(id => spread.has(id));
      const out: string[] = [];
      let si = 0;
      for (const nid of non) {
        out.push(nid);
        if (si < specials.length) { out.push(specials[si]!); si += 1; }
      }
      while (si < specials.length) { out.push(specials[si]!); si += 1; }
      shuffled = out;
    }
    mansionDeck = shuffled;
  } else {
    mansionDeck = rngShuffle(mansionIds);
  }
  }

  // Market piles
  const marketPiles: Record<string, { pileId: string; cards: readonly string[] }> = {};
  // LO-003 / LO-017 move Key Items from the Side pile (when a scenario lists
  // them there) into the Weapon Resource Piles; fresh copies come from outside
  // the game when the Side has none left (LO-017's scenario).
  const shuffleKeyItemsIntoPiles = b4mActiveLocation?.cardId === 'b4m-lo-003' || b4mActiveLocation?.cardId === 'b4m-lo-017';
  const takeSideKeyItem = (): string | undefined => {
    const side = b4mMansionState?.side ?? [];
    const id = side.find(sid => instances[sid]?.cardId === 'b4m-it-003');
    if (id === undefined) return undefined;
    b4mMansionState = { ...b4mMansionState!, side: side.filter(sid => sid !== id) };
    b4mSupplyIds = b4mSupplyIds.filter(sid => sid !== id);
    return id;
  };
  for (const pileSpec of piles) {
    const ids: string[] = [];
    for (const cardId of pileSpec.cardIds) {
      const def = defsById.get(cardId);
      if (def === undefined) continue;
      for (let j = 0; j < def.copies; j++) {
        // The same card may legitimately be listed by more than one pile
        // (a themed pile plus a combined pile, or two scenarios merged into
        // one super-scenario). Each pile needs its OWN physical copies:
        // reusing the id would place a single instance in two piles at
        // once, and buying from either pile would move the same card.
        const plain = `${cardId}#${j + 1}`;
        const owner = instances[plain];
        const id = owner !== undefined && owner.location.zone === 'marketPile' && owner.location.pileId !== pileSpec.pileId
          ? `${cardId}#${pileSpec.pileId}-${j + 1}`
          : plain;
        ids.push(id);
        register(id, cardId, 'marketPile', pileSpec.pileId);
      }
    }
    // Back For More LO-003 / LO-017: "At the start of the Game, shuffle 1
    // \"Key Item\" card into each Weapon Resource Pile." Weapon piles are the
    // ones holding Weapon cards.
    if (shuffleKeyItemsIntoPiles
      && defsById.get('b4m-it-003') !== undefined
      && pileSpec.cardIds.some(cid => defsById.get(cid)?.type === 'weapon')) {
      const keyItemId = takeSideKeyItem() ?? `b4m-it-003#key-${pileSpec.pileId}`;
      ids.push(keyItemId);
      register(keyItemId, 'b4m-it-003', 'marketPile', pileSpec.pileId);
    }
    // Back For More: "&" and "+" piles are shuffled together, then the FIRST
    // listed Resource / Basic Resource is put back on top (rulebook p.21).
    const shuffled = [...rngShuffle(ids)];
    if (pileSpec.topFirst === true && shuffled.length > 1) {
      const firstCardId = pileSpec.cardIds[0];
      const topIndex = shuffled.findIndex(id => instances[id]?.cardId === firstCardId);
      if (topIndex > 0) {
        const [top] = shuffled.splice(topIndex, 1);
        if (top !== undefined) shuffled.unshift(top);
      }
    }
    marketPiles[pileSpec.pileId] = { pileId: pileSpec.pileId, cards: shuffled };
  }

  // Fan Ada Wong promo (CH-006C) L1: "At the beginning of the game, shuffle a
  // 'Crossbow' Weapon from the Resource Area or from outside the game into
  // your Inventory." The Resource Area is only built now, so resolve it here.
  // A Crossbow already face-up in a pile is taken from there; when the room
  // has none, one is created from outside the game (its def rides along as a
  // dependency). The card then joins the deck below the opening hand.
  for (const seatIndex of adaCrossbowSeats) {
    let crossbowId: string | undefined;
    for (const pile of Object.values(marketPiles)) {
      const idx = pile.cards.findIndex(id => cardDefs[instances[id]?.cardId ?? '']?.name === 'Crossbow');
      if (idx < 0) continue;
      crossbowId = pile.cards[idx];
      marketPiles[pile.pileId] = {
        ...pile,
        cards: [...pile.cards.slice(0, idx), ...pile.cards.slice(idx + 1)],
      };
      break;
    }
    const crossbowDef = cards.find(c => c.type === 'weapon' && c.name === 'Crossbow');
    if (crossbowId !== undefined) {
      instances[crossbowId] = {
        ...instances[crossbowId]!,
        location: { zone: 'inventory', index: 0, seat: seatIndex },
      };
    } else if (crossbowDef !== undefined) {
      crossbowId = `${crossbowDef.id}#ada${seatIndex + 1}`;
      let suffix = 1;
      while (instances[crossbowId] !== undefined) {
        crossbowId = `${crossbowDef.id}#ada${seatIndex + 1}_${suffix++}`;
      }
      register(crossbowId, crossbowDef.id, 'inventory');
      instances[crossbowId] = {
        ...instances[crossbowId]!,
        location: { zone: 'inventory', index: 0, seat: seatIndex },
      };
    }
    if (crossbowId === undefined) continue;
    const target = drawnHands[seatIndex];
    if (target === undefined) continue;
    drawnHands[seatIndex] = { ...target, inventory: rngShuffle([...target.inventory, crossbowId]) };
  }

  // Outbreak: the Infection Deck (face down above the Mansion).
  let infectionDeck: readonly string[] = [];
  if (infectionMode) {
    const infectionIds: string[] = [];
    for (const c of cards) {
      if (c.id.startsWith('in-')) {
        for (let j = 0; j < c.copies; j++) {
          const id = `${c.id}#${j + 1}`;
          infectionIds.push(id);
          register(id, c.id, 'infectionDeck');
        }
      }
    }
    infectionDeck = rngShuffle(infectionIds);
  }

  // Mercenaries Skill System: build the 30-card Skill deck (one copy each),
  // shuffle it, and deal 5 cards to each seat. The pass-left draft then runs
  // as a sequence of chooseOption prompts (see engine/skill.ts).
  const skillDefs = skillSystemOn ? skillCardDefs(cards) : [];
  const skillIds: string[] = [];
  for (const def of skillDefs) {
    for (let j = 0; j < def.copies; j++) {
      const id = `${def.id}#${j + 1}`;
      skillIds.push(id);
      register(id, def.id, 'skillArea');
    }
  }
  const shuffledSkills: readonly string[] = skillIds.length > 0 ? rngShuffle(skillIds) : [];

  // Unofficial Expansion: the shared counter supply (EX-009 Poison). Counter
  // cards are never in the market or the Mansion — they live here until an
  // Infected effect attaches one to a Character, and return here when that
  // Character dies ("return this card to the Resource Area").
  const counterDefs = cards.filter(c => c.type === 'counter');
  const supplyIds: string[] = [];
  // Back For More: Location A and Side cards are already registered in the
  // supply zone; list them there so zone bookkeeping sees them.
  supplyIds.push(...b4mSupplyIds);
  for (const def of counterDefs) {
    for (let j = 0; j < def.copies; j++) {
      const id = `${def.id}#${j + 1}`;
      supplyIds.push(id);
      register(id, def.id, 'supply');
    }
  }

  // Fan Locations: every location def in the pool is shuffled into the
  // face-down location deck (custom line only, and OPT-IN via locationsMode).
  const locationDefs = setup.locationsMode === true ? cards.filter(c => c.type === 'location') : [];
  const locationIds: string[] = [];
  for (const def of locationDefs) {
    for (let j = 0; j < (def.copies ?? 1); j++) {
      const id = `${def.id}#loc${j + 1}`;
      locationIds.push(id);
      register(id, def.id, 'supply');
    }
  }
  const shuffledLocations = locationIds.length > 0 ? rngShuffle(locationIds) : [];

  // Fall of the House of Usher (opt-in game mode): 3 RANDOM fan Locations
  // start face-up in play — no location deck, no On Reveal effects. The rooms
  // are already set up: GLOBAL effects are live for everyone, invest effects
  // still need cubes, 1X uses still cost gold + a Buy. revealedBy -1 = no
  // revealer, so revealer-scoped On Reveal grants (Large Library's draw)
  // never apply.
  const usherPool = setup.usherMode === true ? cards.filter(c => c.type === 'location') : [];
  const usherPicked = usherPool.length > 0 ? rngShuffle(usherPool.map(c => c.id)).slice(0, 3) : [];
  const usherLocations = usherPicked.map(cardId => {
    const id = `${cardId}#usher1`;
    register(id, cardId, 'supply');
    return { instanceId: id, cubes: {} as Readonly<Record<number, number>>, revealedBy: -1 };
  });

  let baseState: GameState = {
    version: 1,
    seed: setup.seed,
    rngState: rng.s,
    phase: 'main',
    activeSeat: 0,
    turnNumber: 1,
    seats: drawnHands,
    marketPiles,
    // Recorded pile membership so a card whose home pile has been depleted
    // can still find its way back (see marketPileIdFor).
    marketPileCardIds: Object.fromEntries(piles.map(p => [p.pileId, [...p.cardIds]])),
    mansionDeck,
    ...(shuffledLocations.length > 0 ? { locationDeck: shuffledLocations } : {}),
    ...(shuffledLocations.length > 0 || usherLocations.length > 0 ? { locations: usherLocations } : {}),
    removed: [],
    cards: instances,
    cardDefs,
    // Custom item CIT-001 Storage Box: the shared storage deck starts empty.
    storage: [],
    prompts: [],
    winners: [],
    log: [],
    ...(infectionMode ? { infectionDeck } : {}),
    ...(outbreakMode ? { endInfectedCardId: 'ma-041' } : {}),
    ...(b4m?.boss !== undefined ? { endInfectedCardId: b4m.boss } : {}),
    ...(!outbreakMode && b4m?.boss === undefined && winInfectedCardId !== undefined ? { endInfectedCardId: winInfectedCardId } : {}),
    // Mercenaries difficulty mansion: the presets carry no Uroboros Aheri, so
    // the Story Mode win condition falls back to their BOSS, Red Executioner
    // (RE5 rulebook p.11), when the scenario has no explicit win Infected. In
    // Mercenary Mode the shared-clock end rules ignore the boss, and Versus has
    // no Mansion, so it is only set for Story Mode.
    ...(setup.mercenaryDifficulty !== undefined && !versusMode && !outbreakMode && b4m?.boss === undefined && !premierMercenaryMode && winInfectedCardId === undefined ? { endInfectedCardId: 'ma-078' } : {}),
    supply: supplyIds,
    mansionAttachments: [],
    mansionAttachmentMode: setup.mansionAttachmentMode ?? 1,
    attachmentTrashCounts: {},
    ...(b4mRoundState !== undefined ? { b4mRound: b4mRoundState } : {}),
    ...(b4mMansionState !== undefined ? { b4mMansion: b4mMansionState } : {}),
    ...(b4mActiveLocation !== undefined ? { b4mActiveLocation } : {}),
    ...(b4mCivilians !== undefined ? { b4mCivilians } : {}),
    ...(b4mGroups !== undefined ? { b4mGroups } : {}),
    ...(b4mMercenaryState !== undefined ? { b4mMercenary: b4mMercenaryState } : {}),
    ...(b4mRoundState !== undefined ? { b4mCountdown: [] } : {}),
    ...(b4mRoundState !== undefined ? { b4mEasyMode: setup.easyMode === true } : {}),
    ...(b4mRoundState !== undefined && setup.campaignPoints !== undefined ? { b4mCampaignPoints: setup.campaignPoints } : {}),
    ...(versusMode ? { versusMode: true } : {}),
  };

  // Usher mode deals Locations face-up at setup, so their Setup effects (XP
  // pools) fire here just as they would on a normal reveal.
  for (const loc of usherLocations) {
    baseState = applySetupEffects(baseState, loc.instanceId);
  }

  // Turn 1 has to go through startTurn just like every later turn: it is what
  // applies the turn-start pools (CR-001's +1 Buy, Carlos's Gold, Ada's
  // +1 Action, Wesker's forced Explore, skill ammo/gold) and fires the
  // beginning-of-turn ability prompts. Without it the opening turn ran on the
  // raw setup pools and silently ignored all of those.
  if (!skillSystemOn) {
    return startTurn(baseState);
  }

  // Safety net: the Skill System is a Game Modification that needs its own
  // cards. If the caller did not include them the draft would deal empty hands
  // and the game would deadlock in the skillDraft phase with nothing to answer.
  if (skillIds.length === 0) {
    return baseState;
  }

  const seatCount = drawnHands.length;
  const hands = {} as Record<number, string[]>;
  let offset = 0;
  for (let s = 0; s < seatCount; s++) {
    hands[s] = shuffledSkills.slice(offset, offset + 5);
    offset += 5;
  }
  const emptyRecords = (): Record<number, string[]> =>
    Object.fromEntries(Array.from({ length: seatCount }, (_, i) => [i, []]));
  const draft: SkillDraftState = {
    deck: shuffledSkills.slice(offset),
    hands,
    kept: emptyRecords(),
    pendingPass: emptyRecords(),
    round: 0,
    pickSeat: 0,
    step: 'pick',
    keepSeat: 0,
    keepPicks: 0,
    final: emptyRecords(),
    // Partner Modification: 1 Skill per Character, so 2 kept instead of 3.
    keepTarget: setup.partnerMode === true ? 2 : 3,
  };
  const draftState: GameState = {
    ...baseState,
    phase: 'skillDraft',
    skillSystem: true,
    skillDeck: draft.deck,
    skillDraft: draft,
  };
  const prompt = draftPrompt(draftState);
  return prompt === undefined ? draftState : { ...draftState, prompts: [prompt] };
}

/**
 * Turns are produced here, so this is the second prompt choke point (with
 * applyAction): turn-start builders add prompts too, and an empty option
 * list would deadlock the seat behind the prompt gate.
 */
export function startTurn(state: GameState): GameState {
  // B4M-CH-004 L2: record the Characters healed by the turn-start recovery
  // (most heals land here), on top of whatever the actions tracked.
  // EX-009: a lethal poison tick flips the active Character face-down here —
  // its counters return to the shared supply on that transition. Trashed
  // cards from turn-start effects likewise return to their home piles.
  const turned = returnTrashedCardsToPiles(state, returnCountersForNewlyDowned(state, startTurnInternal(state)));
  return applyHealTracking(state, dropEmptyPrompts(turned));
}

/**
 * Start the next seat's turn when the action that just resolved really ended
 * a turn (advanceTurn bumps the turn number) and nothing is still pending.
 *
 * Keying auto-start on `action.type === 'endTurn'` was wrong: an end-of-turn
 * CHOICE (AM-007 Ammo x30, CW-025 Elephant Killer, PR-002 Jill's skip) holds
 * the turn open, and the later `chooseOption` that advances the seat was never
 * followed by startTurn. The next seat then played on the ending seat's stale
 * per-turn snapshot (leftover `trashAtEndOfTurn` re-trashed a card it no
 * longer owned). postTurnTrashChoose is unaffected: its turn number was
 * already bumped by the endTurn action, and applyAction starts it in place.
 */
export function startTurnIfReady(before: GameState, after: GameState): GameState {
  if (after.turnNumber === before.turnNumber) return after;
  if (after.prompts.length > 0 || after.pendingEndPhaseSeat !== undefined) return after;
  return startTurn(after);
}

function startTurnInternal(state: GameState): GameState {
  if (state.phase !== 'main') {
    return state;
  }

  // CS-003 Blitz Play removes itself once the seat reaches 6 Decorations.
  state = b4mCampaignSkillCleanup(state, state.activeSeat);

  // A round = one turn for every living player; it ends when the turn circles
  // back to the first living seat (Manny's definition, 2026-11-15). The B4M
  // Chris cards gate some abilities on the round, so their once-per-round
  // flags are cleared here for EVERY seat.
  const aliveSeatsNow = state.seats.filter(isTurnEligible).map(s => s.seat);
  const firstAliveSeat = aliveSeatsNow.length > 0 ? Math.min(...aliveSeatsNow) : state.activeSeat;
  if (state.activeSeat === firstAliveSeat) {
    state = {
      ...state,
      infectedDamageThisRound: undefined,
      seats: state.seats.map(s => (s.roundUsedAbilities === undefined ? s : { ...s, roundUsedAbilities: undefined })),
    };
  }

  // Back For More Co-Op: roll the Round over and tick the Countdown Area.
  state = b4mTurnStart(state);

  // EV-002 Nemesis Pursuit's infected buff lasts "this turn" only — a new turn
  // clears it.
  if (state.infectedBuffThisTurn !== undefined) {
    state = { ...state, infectedBuffThisTurn: undefined };
  }

  // AH-001 Abandon All Hope: the boss shuffle flag lasts "this turn" only.
  if (state.storyModeBossShuffleActive !== undefined) {
    state = { ...state, storyModeBossShuffleActive: undefined };
  }

  // CE-004 Survival Horror: clear the rolled flag so it can fire next turn.
  if (state.survivalHorrorRolledThisTurn !== undefined) {
    state = { ...state, survivalHorrorRolledThisTurn: undefined };
  }

  // Clear the start-of-turn abilities used flag so they can fire next turn.
  if (state.usedStartOfTurnAbilities !== undefined) {
    state = { ...state, usedStartOfTurnAbilities: undefined };
  }

  // B4M-CH-004 L2: the "healed this turn" list is turn-scoped.
  if (state.healedCharactersThisTurn !== undefined) {
    state = { ...state, healedCharactersThisTurn: undefined };
  }

  // TUA-001 Tyrant Ultimate Abyss: clear disabled weapon types so they reset next turn.
  if (state.disabledWeaponTypesThisTurn !== undefined) {
    state = { ...state, disabledWeaponTypesThisTurn: undefined };
  }

  // Unofficial Expansion: EX-009 Poison deals its damage at the beginning of
  // the attached Character's turn, before anything else. Reaching 0 Health
  // downs the Character, which skips the rest of this turn; it revives (at
  // -20 max Health) at the start of its NEXT turn via the normal downed path.
  let player = state.seats[state.activeSeat] as PlayerState;
  const poison = poisonDamageAtTurnStart(state, player);
  if (poison > 0 && !player.downed && !player.dead) {
    const newHp = player.hp - poison;
    if (newHp <= 0) {
      let poisonRng = state.rngState;
      const flipResult = flipDown(
        {
          hp: player.hp,
          maxHp: player.maxHp,
          decorations: player.decorations,
          level: player.level,
          downed: player.downed,
          dead: player.dead,
          hand: player.hand,
          discard: player.discard,
          inventory: player.inventory,
        },
        (items) => {
          const r = shuffle(makeRng(poisonRng), items);
          poisonRng = r.rng.s;
          return r.value;
        },
      );
      const downedState: GameState = {
        ...state,
        rngState: poisonRng,
        seats: state.seats.map(x => (x.seat === player.seat
          ? { ...player, hp: 0, downed: flipResult.downed, hand: flipResult.hand, discard: flipResult.discard, inventory: flipResult.inventory }
          : x)),
      };
      // The Character is face down: its turn ends here (no revive yet).
      const aliveSeats = downedState.seats.map((s, i) => (isTurnEligible(s) ? i : -1)).filter(i => i >= 0);
      const ctx = advanceTurn({
        seatCount: downedState.seats.length,
        activeSeat: downedState.activeSeat,
        turnNumber: downedState.turnNumber,
        aliveSeats,
        order: b4mTurnOrder(downedState),
      });
      return {
        ...downedState,
        version: downedState.version + 1,
        activeSeat: ctx.activeSeat,
        turnNumber: ctx.turnNumber,
      };
    }
    if (newHp !== player.hp) {
      state = {
        ...state,
        seats: state.seats.map(x => (x.seat === player.seat ? { ...x, hp: newHp } : x)),
      };
      player = state.seats[state.activeSeat] as PlayerState;
    }
  }

  const charInst = state.cards[player.characterInstanceId];
  const charDef = charInst === undefined ? undefined : state.cardDefs[charInst.cardId];

  // Outbreak: a Character who died of the Infection reanimates as a random
  // Infected Character (Zombie A/B/C), keeping its Decorations.
  if (player.pendingReanimate === true) {
    const zombieIds = [...INFECTED_CHARACTER_IDS];
    const pick = nextInt(makeRng(state.rngState), zombieIds.length);
    const zombieId = zombieIds[pick.value] ?? 'ch-031';
    // INFECTION mode on a base scenario never pools the Outbreak zombie
    // characters (ch-031..033) — resolve the def from the Outbreak data and
    // register it so the reanimated seat actually plays as the zombie (full
    // maxHp + the zombie ability kinds), exactly like setup's out-of-pool
    // resolveCharacterDef fallback.
    const zDef = state.cardDefs[zombieId]
      ?? OUTBREAK_CARDS.find(c => c.id === zombieId);
    const zMaxHp = zDef?.maxHp ?? 100;
    const instanceId = `${zombieId}#${player.seat + 1}`;
    // Fold EVERY zone into the draw: while this seat was dead-but-pending,
    // effects may still have granted it cards (hand/playArea/discard strays) —
    // reading only `inventory` dropped them, leaking registered instances
    // with no zone (soak conservation failure, outbreak reanimation).
    // NOTE: `infectionCards` too — while this seat was dead-but-pending,
    // effects could still grant it Infection counters (gainInfections does not
    // check dead/pending), so by conversion time they live on the seat, not in
    // `inventory`. Omitting them leaked registered instances with no zone
    // (outbreak soak conservation failure) — same bug class as the previous
    // hand/playArea-stray fold, one zone later.
    const d = drawWithReshuffle({
      deck: [...player.inventory, ...player.hand, ...player.playArea, ...player.discard, ...(player.infectionCards ?? [])],
      discard: [],
      count: 5,
      rngState: pick.rng.s,
    });
    // Rulebook: "Remove your Character card from the Game, along with all
    // non-Infected cards that were attached to that Character." Infected
    // attachments stay attached to the reanimated Character (and keep their
    // Decorations); the rest leave the game.
    const attachedInfected = player.attached.filter(id => state.cardDefs[state.cards[id]?.cardId ?? '']?.type === 'infected');
    const attachedRemoved = player.attached.filter(id => state.cardDefs[state.cards[id]?.cardId ?? '']?.type !== 'infected');
    const newPlayer: PlayerState = {
      ...player,
      characterInstanceId: instanceId,
      hp: zMaxHp,
      maxHp: zMaxHp,
      // Infected Characters derive their level from Decorations like any other
      // Character (Zombie A/B/C gate at 0, so they always have their ability).
      level: levelForDecorations(zDef?.level1At, zDef?.level2At, player.decorations),
      dead: false,
      downed: false,
      isInfectedCharacter: true,
      pendingReanimate: undefined,
      hand: d.hand,
      inventory: d.deck,
      discard: d.discard,
      playArea: [],
      attached: attachedInfected,
      infectionCards: [],
      turnAmmo: 0,
      turnGold: 0,
      actionsLeft: 0,
      buysLeft: 0,
      exploresLeft: 1,
      exploredOrAttackedThisTurn: false,
      gainedCardsGoToHand: false,
    };
    const defsToKeep = zDef !== undefined && state.cardDefs[zombieId] === undefined
      ? { ...state.cardDefs, [zombieId]: zDef }
      : state.cardDefs;
    return {
      ...state,
      rngState: d.rngState,
      cardDefs: defsToKeep,
      cards: {
        ...state.cards,
        [instanceId]: { instanceId, cardId: zombieId, location: { zone: 'hand' as CardZone, index: 0 } },
      },
      seats: state.seats.map(s => (s.seat === player.seat ? newPlayer : s)),
      removed: [...state.removed, ...attachedRemoved],
    };
  }

  // AC-030 Returned Favor: at the beginning of your turn, if this card is
  // attached to your character, you get +1 card, then discard this card.
  if (player.attached.some(id => state.cards[id]?.cardId === 'ac-030')) {
    const d = drawWithReshuffle({ deck: player.inventory, discard: player.discard, count: 1, rngState: state.rngState });
    const discarded = player.attached.filter(id => state.cards[id]?.cardId === 'ac-030');
    const remaining = player.attached.filter(id => state.cards[id]?.cardId !== 'ac-030');
    return startTurn({
      ...state,
      rngState: d.rngState,
      seats: state.seats.map(s => (s.seat === player.seat
        ? { ...s, attached: remaining, hand: [...s.hand, ...d.hand], inventory: d.deck, discard: [...d.discard, ...discarded] }
        : s)),
    });
  }

  if (player.downed && state.versusMode === true) {
    // Versus defeat recovery: the Character was already shuffled and drew a
    // fresh Hand of 5 when it was Defeated. On its next turn it only flips
    // face up (at full Health, no Maximum-Health loss) and passes.
    // A downing that did not come from an attack (e.g. EX-009 Poison) never
    // shuffled or drew, so deal a fresh Hand when the hand is empty.
    const strayPlayArea = [...player.playArea];
    const baseInventory = [...player.inventory, ...strayPlayArea];
    const drawn = player.hand.length === 0
      ? drawWithReshuffle({ deck: baseInventory, discard: player.discard, count: 5, rngState: state.rngState })
      : { hand: player.hand, deck: baseInventory, discard: player.discard, rngState: state.rngState };
    const revivedPlayer: PlayerState = {
      ...player,
      hp: player.maxHp,
      downed: false,
      dead: false,
      hand: drawn.hand,
      inventory: drawn.deck,
      discard: drawn.discard,
      playArea: [],
      turnAmmo: 0,
      turnGold: 0,
      actionsLeft: 0,
      buysLeft: 0,
      exploresLeft: 0,
      weaponDamageBonusThisTurn: 0,
      exploredOrAttackedThisTurn: false,
      targetedBy: undefined,
    };
    const aliveSeats = state.seats.map((s, i) => (isTurnEligible(s) ? i : -1)).filter(i => i >= 0);
    const ctx = advanceTurn({
      seatCount: state.seats.length,
      activeSeat: state.activeSeat,
      turnNumber: state.turnNumber,
      aliveSeats,
      order: b4mTurnOrder(state),
    });
    return {
      ...state,
      version: state.version + 1,
      rngState: drawn.rngState,
      seats: state.seats.map((s, i) => (i === state.activeSeat ? revivedPlayer : s)),
      activeSeat: ctx.activeSeat,
      turnNumber: ctx.turnNumber,
    };
  }

  if (player.downed) {
    // b4m-ch-019 Ada L1: a Maximum-Health reduction of 20 becomes 10.
    const downedDef = state.cardDefs[state.cards[player.characterInstanceId]?.cardId ?? ''];
    const halveMax = halveMaxHpReduction(abilitiesForLevel(downedDef?.abilities, player.level));
    const ch = revive({
      hp: player.hp,
      maxHp: player.maxHp,
      decorations: player.decorations,
      level: player.level,
      downed: player.downed,
      dead: player.dead,
      hand: player.hand,
      discard: player.discard,
      inventory: player.inventory,
    }, halveMax ? 10 : 20);

    // A downed character should hold no cards (flipDown merged hand + discard
    // into the inventory), but an effect may still have given them some. Fold
    // any stray hand back into the discard BEFORE redrawing — otherwise the
    // `hand: d.hand` assignment below silently destroys those cards.
    // The draw must also reshuffle (rulebook: draw 5, reshuffling the discard
    // into the inventory when it runs short) — a plain `draw` left a downed
    // character with fewer than 5 cards whenever the inventory was low.
    const d = drawWithReshuffle({
      deck: ch.inventory,
      // Armed Proximity Bombs / held Bombs sitting in the Play Area are folded
      // back into the reshuffle too — the revive below clears the Play Area,
      // and leaving them there would orphan the instances.
      discard: [...ch.discard, ...ch.hand, ...player.playArea.filter(id =>
        player.heldWeaponTurns?.[id] !== undefined
        || (state.cardDefs[state.cards[id]?.cardId ?? '']?.weaponEffects ?? []).some(e => e.kind === 'proximityBombTrap'))],
      count: 5,
      rngState: state.rngState,
    });

    const revivedPlayer: PlayerState = {
      ...player,
      hp: ch.hp,
      maxHp: ch.maxHp,
      downed: ch.downed,
      dead: ch.dead,
      ...(ch.dead ? { counters: [] } : {}),
      hand: d.hand,
      inventory: d.deck,
      discard: d.discard,
      playArea: [],
      turnAmmo: 0,
      turnGold: 0,
      actionsLeft: 1,
      buysLeft: 1,
      exploresLeft: 1,
      weaponDamageBonusThisTurn: 0,
      damageMultiplierThisTurn: undefined,
      b4mWeaponTagBonusesThisTurn: undefined,
      gainedThisTurn: [],
      gainedCardsGoToHand: false,
      damagePerAdditionalActionThisTurn: 0,
      // CAC-015 / CW-034 / CW-035: per-turn weapon effects.
      weaponsGainedGoToPlayArea: undefined,
      firstWeaponToPlayAreaInstanceId: undefined,
      firstWeaponToPlayAreaBonus: undefined,
      armedCrossbowInstanceId: undefined,
      scopedMagnumXp: undefined,
    arklayArmed: undefined,
    firstExploreDamageBonus: undefined,
    locationUsesThisTurn: [],
      ...(terraceInvested(state, 0) ? { freeActionPlayAvailable: true } : { freeActionPlayAvailable: undefined }),
      pendingFreeActionInstanceId: undefined,
    pendingRepeatInstanceId: undefined,
    cac005HealUsedThisTurn: undefined,
    nextItemToHand: undefined,
    setAsideActionInstanceId: undefined,
      mustExplore: false,
      actionsDiscardedThisTurn: 0,
      pendingKeepEndOfTurn: undefined,
      // Off-turn targeting notices are consumed: the seat's own turn has begun.
      targetedBy: undefined,
      // Rachael Foley L1: a downed (skipped) turn clears the Explore debt.
      exploresRequiredThisTurn: undefined,
      skipRewardPending: false,
      healedFirstTimeThisTurn: false,
      // pendingHerbHeal intentionally preserved: a skipped (downed) turn does
      // not consume the Yellow Herb heal debt.
    };

    // FCH-003 Richard Aiken L1: "After being fatally wounded, you do not need
    // to skip your next turn." The rulebook's skip is delivered right here —
    // the advanceTurn below passes play on without letting the revived
    // character act. Richard instead takes the recovery turn: keep him active
    // and fall through to the standard turn build below with the revived
    // player (a dead Richard still passes, exactly like everyone else).
    if (!revivedPlayer.dead && seatAbilities(state, player.seat).some(a => a.kind === 'noTurnSkipAfterDowned')) {
      player = revivedPlayer;
    } else {
      const aliveSeats = state.seats.map((s, i) => (isTurnEligible(s) ? i : -1)).filter(i => i >= 0);
      const ctx = advanceTurn({
        seatCount: state.seats.length,
        activeSeat: state.activeSeat,
        turnNumber: state.turnNumber,
        aliveSeats,
        order: b4mTurnOrder(state),
      });

      // Unofficial Expansion: a Character who dies returns its counters to the
      // shared supply ("return this card to the Resource Area").
      const deathState = ch.dead ? returnCountersToSupply(state, player.seat) : state;

      return {
        ...deathState,
        version: state.version + 1,
        rngState: d.rngState,
        seats: deathState.seats.map((s, i) => (i === state.activeSeat ? revivedPlayer : s)),
        activeSeat: ctx.activeSeat,
        turnNumber: ctx.turnNumber,
      };
    }
  }

  // Yellow Herb: heal owed from a herb attached on a previous turn applies at
  // the start of this (real) turn. Capped at max HP, then the debt is cleared.
  const herbHeal = player.pendingHerbHeal ?? 0;

  // AC-020 Cornered: if 2+ Cornered attached to partner at turn start, trash them.
  const corneredAttached = (player.partnerAttached ?? []).filter(id => {
    const ci = state.cards[id];
    const cd = ci ? state.cardDefs[ci.cardId] : undefined;
    return cd?.id === 'ac-020';
  });
  let partnerAttached = player.partnerAttached ?? [];
  if (corneredAttached.length >= 2) {
    // remove first two
    let removed = 0;
    partnerAttached = partnerAttached.filter(id => {
        const ci = state.cards[id];
        const cd = ci ? state.cardDefs[ci.cardId] : undefined;
        if (cd?.id === 'ac-020' && removed < 2) { removed++; return false; }
        return true;
      });
    }

    // AC-013 Partners: +1 action if a Partners card is attached to partner at turn start.
    const partnersAttachedAtTurnStart = (player.partnerAttached ?? []).some(id => {
    const ci = state.cards[id];
    const cd = ci ? state.cardDefs[ci.cardId] : undefined;
    return cd?.id === 'ac-013';
  });

  // CQ-001 Close Quarters Combat: at the beginning of your turn, if this card
  // is attached to your Character, Discard this card.
  const cqAttached = (player.attached ?? []).filter(id => {
    const ci = state.cards[id];
    const cd = ci ? state.cardDefs[ci.cardId] : undefined;
    return cd?.id === 'cq-001';
  });
  const cqDiscard = cqAttached.length > 0 ? cqAttached : [];
  const attachedAfterCq = (player.attached ?? []).filter(id => !cqDiscard.includes(id));

  // AC-000 Martial Arts (option 2): at the beginning of your turn, if this card
  // is attached to your Character, Knife and Melee Weapons deal double Damage
  // this turn, then Discard this card.
  const maAttached = attachedAfterCq.filter(id => {
    const ci = state.cards[id];
    const cd = ci ? state.cardDefs[ci.cardId] : undefined;
    return cd?.id === 'ac-000';
  });
  const maDiscard = maAttached.length > 0 ? maAttached : [];
  const attachedAfterMa = attachedAfterCq.filter(id => !maDiscard.includes(id));
  const maDoubleDamage = maAttached.length > 0;


  const skillTurn = turnStartSkillEffects(state, player.seat);

  // Alliance Partner Modification: the Partner is a second Character under the
  // player's control, so its abilities are the seat's too. Self-healing is the
  // exception — `healAtTurnStart` restores that Character's OWN Health, so the
  // Partner's recovery goes to partnerHp, not the Main's.
  const mainAbils = abilitiesForLevel(charDef?.abilities, player.level);
  const seatAbils = seatAbilities(state, player.seat);
  const partnerAbils = partnerAbilities(state, player.seat);

  // CH-044 Jack Krauser (Mercenaries) L1: at the beginning of your turn, if you
  // have the lowest Decorations among all Players (ties count), Jack deals an
  // additional 10 Damage during this turn.
  const krauserAbility = seatAbils
    .find(a => a.kind === 'turnStartLowestDecorationsDamage');
  const krauserBonus = (() => {
    if (krauserAbility === undefined || krauserAbility.kind !== 'turnStartLowestDecorationsDamage') return 0;
    const alive = state.seats.filter(x => !x.dead);
    if (alive.length === 0) return 0;
    const min = Math.min(...alive.map(x => x.decorations));
    return player.decorations <= min ? krauserAbility.amount : 0;
  })();

  // Mansion attachment turn-start bonuses (Save Room: heal 10, +10 ammo)
  const attBonuses = mansionAttachmentTurnStartBonuses(state);

  // B4M-CH-006 L1: heal at turn start, but if she is already at FULL Health
  // she gets +amount Damage this turn INSTEAD (no heal).
  const healOrElseAbility = mainAbils.find(a => a.kind === 'healAtTurnStartOrElseDamageThisTurn');
  const healOrElse: { heal: number; bonus: number } =
    healOrElseAbility !== undefined && healOrElseAbility.kind === 'healAtTurnStartOrElseDamageThisTurn'
      ? (player.hp >= player.maxHp
        ? { heal: 0, bonus: healOrElseAbility.amount }
        : { heal: healOrElseAbility.heal, bonus: 0 })
      : { heal: 0, bonus: 0 };

  // CI-010 James Marcus: a player nominated on reveal must spend their WHOLE
  // Explore pool this turn, so the debt is seeded from the pool granted here.
  // MA-093 Siege's following Round grants every Player +1 Explore.
  const b4mSiegeNow = state.b4mRound?.number;
  const b4mSiegeExploreBonus = state.b4mSiege !== undefined && state.b4mSiege.exploreRound === b4mSiegeNow ? 1 : 0;
  const b4mSiegeBuyBonus = state.b4mSiege !== undefined && state.b4mSiege.buyRound === b4mSiegeNow ? 1 : 0;
  const exploresLeftAtTurnStart = (player.isInfectedCharacter === true
    ? 1
    : (player.skipNextTurn ? 0 :
      (player.mustExplore === true ? 2 : 1) +
      (seatAbils.some(a => a.kind === 'extraExploreAtTurnStart') ? 1 : 0) + skillTurn.explores + infectedHordeBonus(state).explores)) +
      b4mSiegeExploreBonus;

  // CW-032 Combat Knife w/ Chain: a copy sitting in the Discard Pile at the
  // beginning of your turn moves straight to your Hand.
  const chainedFromDiscard = player.discard.filter(id => {
    const ci = state.cards[id];
    const cd = ci === undefined ? undefined : state.cardDefs[ci.cardId];
    return cd?.type === 'weapon'
      && (cd.weaponEffects ?? []).some(e => e.kind === 'moveFromDiscardToHandAtTurnStart');
  });
  const chainedSet = new Set(chainedFromDiscard);
  const newPlayer: PlayerState = {
    ...player,
    partnerAttached,
    attached: attachedAfterMa,
    hand: [...player.hand, ...chainedFromDiscard],
    discard: [...player.discard.filter(id => !chainedSet.has(id)), ...cqDiscard, ...maDiscard],
    hp: Math.min(player.hp + herbHeal + healAtTurnStart(mainAbils) + healOrElse.heal + skillTurn.heal + attBonuses.heal, player.maxHp),
    // AC-000 Martial Arts (option 2): Knife and Melee Weapons deal double Damage this turn.
    ...(maDoubleDamage ? { damageMultiplierThisTurn: 2 } : {}),
    // The Partner's own recovery (Steve Burnside L1 and the like) restores the
    // Partner's separate Health, never the Main Character's.
    ...(player.partnerInstanceId !== undefined
      ? {
          partnerHp: Math.min(
            (player.partnerHp ?? player.hp) + healAtTurnStart(partnerAbils),
            player.partnerMaxHp ?? player.maxHp,
          ),
        }
      : {}),
    pendingHerbHeal: 0,
    turnAmmo: skillTurn.ammo + attBonuses.ammo,
    turnGold: ((herbHeal > 0 && seatAbils.some(a => a.kind === 'goldOnFirstHealThisTurn'))
      ? (seatAbils.find(a => a.kind === 'goldOnFirstHealThisTurn') as { amount: number }).amount
      : 0) +
      (seatAbils.some(a => a.kind === 'goldAtTurnStart')
        ? (seatAbils.find(a => a.kind === 'goldAtTurnStart') as { amount: number }).amount
        : 0) + skillTurn.gold +
      // LO-009 Tower Blocks: +10 Gold per rescued Civilian on the turn after
      // the next Location is Revealed (a skipped turn loses it, like Actions).
      (player.skipNextTurn ? 0 : (player.bonusGoldAtTurnStart ?? 0)),
    healedFirstTimeThisTurn: herbHeal > 0 && seatAbils.some(a => a.kind === 'goldOnFirstHealThisTurn'),
    actionsLeft: (() => {
      const base = (player.skipNextTurn || player.noActionsNextTurn) ? 0 : 1 + (partnersAttachedAtTurnStart ? 1 : 0);
      // IN-001 Claw caps the Actions available next turn.
      let capped = player.actionsCapNextTurn !== undefined ? Math.min(base, player.actionsCapNextTurn) : base;
      // Ada Wong (Outbreak CH-027) L1: +1 Action at turn start when Health is
      // at or below the threshold.
      const adaBonus = seatAbils
        .filter(a => a.kind === 'turnStartActionIfHpAtMost' && player.hp <= a.threshold).length;
      // cu-006 Ashley L2: +amount Action at the beginning of her turn.
      const turnStartActionBonus = seatAbils
        .reduce((sum, a) => sum + (a.kind === 'turnStartPlusAction' ? a.amount : 0), 0);
      // Final Action: cap actions at N (overrides other caps if lower).
      const faCap = finalActionBonus(state).actionsCap;
      if (faCap > 0) capped = Math.min(capped, faCap);
      // b4m-ch-002 Jake L1: banked Actions from another player are added at
      // the start of this seat's next turn (a skipped turn loses them).
      const delayedActionBonus = player.skipNextTurn ? 0 : (player.bonusActionsAtTurnStart ?? 0);
      return capped + adaBonus + turnStartActionBonus + delayedActionBonus;
    })(),
    // CR-001 Claire Redfield L1 (TACTICIAN): flat +amount Buy.
    // MA-093 Siege grants +1 Buy during the Round it starts.
    buysLeft: 1 + plusBuyBonus(seatAbils) + b4mSiegeBuyBonus,
    // Wesker L2: the targeted player gets +1 Explore and must Explore this turn
    // (validate blocks endTurn until then; exploring clears the obligation).
    // PR-001 Chris L2: +1 Explore at the beginning of the turn (stacks).
    // Infected Horde: +N explores at turn start.
    exploresLeft: exploresLeftAtTurnStart,
    // Mansion attachment: mustExploreIfAble (Close Combat) — all players must
    // Explore if able. Set the flag so validate blocks endTurn until explored.
    // Infected Horde: must explore or take damage.
    mustExplore: player.mustExplore === true || hasMansionAttachmentEffect(state, 'mustExploreIfAble') || infectedHordeBonus(state).damage > 0,
    // B4M-CH-008 Chris L1: +10 Damage this turn once an Infected has dealt
    // Damage this round (+20 instead while a Character is face down).
    // B4M-CH-006 Sherry L1: +10 Damage this turn instead when she was already
    // at full Health at the beginning of the turn.
    weaponDamageBonusThisTurn: skillTurn.damageThisTurn + krauserBonus + chrisL1TurnDamageBonus(state, player.seat) + healOrElse.bonus,
    damageMultiplierThisTurn: undefined,
    ...(player.isInfectedCharacter === true
      ? {
          // Infected Characters (rulebook): 0 Buys, 0 Actions, 1 Explore,
          // no Weapons/Items, cannot change their Infection Level.
          actionsLeft: 0,
          buysLeft: 0,
          exploresLeft: 1,
        }
      : {}),
    exploredOrAttackedThisTurn: false,
    gainedThisTurn: [],
      gainedCardsGoToHand: false,
      damagePerAdditionalActionThisTurn: 0,
    desperateForcesTypes: undefined,
    chrisAmmoDiscountTypes: undefined,
    pendingSkillEffects: undefined,
    skillAmmoDiscountTypes: undefined,
    // Rachael Foley L1: the "must Explore at least twice" debt is per-turn, so
    // it is cleared here; the turn-start prompt may set it again.
    // CI-010 James Marcus: a player nominated on reveal must use ALL their
    // Explores this turn — the debt equals the pool just granted above.
    exploresRequiredThisTurn: player.mustUseAllExploresNextTurn ? exploresLeftAtTurnStart : undefined,
    mustUseAllExploresNextTurn: undefined,
    // Jill Valentine (Mercenaries) L1: the targeted player's weapons cost
    // +amount Ammo THIS turn (the "next turn" the ability named).
    ammoReqIncreaseThisTurn: player.ammoReqIncreaseNextTurn,
    ammoReqIncreaseNextTurn: undefined,
    // b4m-ch-002 Jake L1: the banked Action was just granted above.
    bonusActionsAtTurnStart: undefined,
    bonusGoldAtTurnStart: undefined,
    actionsDiscardedThisTurn: 0,
    pendingKeepEndOfTurn: undefined,
    // Off-turn targeting notices live through the seat's own turn (they clear
    // at TURN END in the endTurn action) — in bot games the client only sees a
    // snapshot after the bot stretch ends at this seat's turn start, so a here
    // clear would wipe the alert before it was ever rendered.
    allWeaponsAmmoDiscountThisTurn: undefined,
    weaponDamageBonusById: undefined,
    extraWeaponTags: undefined,
    // CH-023 David King L2: the park marker is per-explore; drop any leftover.
    davidKnifePending: undefined,
    exploreChoicePending: undefined,
    // cu-004 Ashley Graham: the park marker is per-explore and her L2
    // immunity lasts until the end of the turn it was earned on.
    ashleyExplorePending: undefined,
    ashleyImmuneTo: undefined,
    trashAtEndOfTurn: undefined,
    usedWeaponEffectsThisTurn: undefined,
    // B4M-CH-005 L1: the Stun Rod charge lasts "this turn" only.
    stunRodCharged: undefined,
    // B4M-WE-009/010: tag buffs granted by weapons used last turn expire here.
    b4mWeaponTagBonusesThisTurn: undefined,
    // CH-017 L2 / b4m-ch-011 L1: the reveal-time +10 lasts this turn only.
    helenaRevealBonus: undefined,
    // CAC-015 / CW-034 / CW-035: per-turn weapon effects.
    weaponsGainedGoToPlayArea: undefined,
    firstWeaponToPlayAreaInstanceId: undefined,
    firstWeaponToPlayAreaBonus: undefined,
    armedCrossbowInstanceId: undefined,
    scopedMagnumXp: undefined,
    arklayArmed: undefined,
    firstExploreDamageBonus: undefined,
    locationUsesThisTurn: [],
    pendingFreeActionInstanceId: undefined,
    pendingRepeatInstanceId: undefined,
    cac005HealUsedThisTurn: undefined,
    nextItemToHand: undefined,
    setAsideActionInstanceId: undefined,
    // AM-006: "this type of effect can only be applied once during your turn".
    ammoX10UpgradeUsedThisTurn: undefined,
    pendingEndOfTurnDraws: undefined,
    pendingBackstab: undefined,
    pendingCoupDeGrace: undefined,
    skipNextTurn: undefined,
    noActionsNextTurn: undefined,
    // MA-019/027: a clause armed for this seat's NEXT turn starts blocking
    // Action-card plays only now, and stays armed through the whole turn.
    b4mNoActionCardsThisTurn: player.b4mNoActionCardsNextTurn === true,
    b4mNoActionCardsNextTurn: undefined,
    // MA-048 Ustanak (Cage): same promotion for the Weapon-card lock.
    b4mNoWeaponCardsThisTurn: player.b4mNoWeaponCardsNextTurn === true,
    b4mNoWeaponCardsNextTurn: undefined,
    actionsCapNextTurn: undefined,
    cannotAttackSeatNextTurn: undefined,
    // Weapons that stay in play across turns survive the Play Area wipe:
    // B4M-WE-025 Remote Bombs held into this turn, and CW-037 Proximity
    // Bombs ("at end of turn this card stays in play") armed and untriggered.
    playArea: player.playArea.filter(id =>
      player.heldWeaponTurns?.[id] !== undefined
      || (state.cardDefs[state.cards[id]?.cardId ?? '']?.weaponEffects ?? []).some(e => e.kind === 'proximityBombTrap')),
  };

  // PR-002 Jill super turn (designer ruling): the +5 cards are drawn at the
  // beginning of the rewarded turn, on top of its normal 5 — 10 cards, and
  // +1 Buy/Action/Explore on top of the turn's normal 1/1/1.
  let turnPlayer: PlayerState = newPlayer;
  let nextRng = state.rngState;
  if (player.skipRewardPending === true) {
    // Base turn draw (5) if the hand is empty (skip clears it), plus the
    // skip reward bonus draw (5) = up to 10 cards total.
    let baseHand: readonly string[] = newPlayer.hand;
    let baseDeck: readonly string[] = newPlayer.inventory;
    let baseDiscard: readonly string[] = newPlayer.discard;
    let rng = state.rngState;
    if (newPlayer.hand.length === 0) {
      const base = drawWithReshuffle({
        deck: newPlayer.inventory,
        discard: newPlayer.discard,
        count: 5,
        rngState: state.rngState,
      });
      baseHand = base.hand;
      baseDeck = base.deck;
      baseDiscard = base.discard;
      rng = base.rngState;
    }
    const bonus = drawWithReshuffle({
      deck: baseDeck,
      discard: baseDiscard,
      count: 5,
      rngState: rng,
    });
    nextRng = bonus.rngState;
    turnPlayer = {
      ...newPlayer,
      hand: [...baseHand, ...bonus.hand],
      inventory: bonus.deck,
      discard: bonus.discard,
      actionsLeft: newPlayer.actionsLeft + 1,
      buysLeft: newPlayer.buysLeft + 1,
      exploresLeft: newPlayer.exploresLeft + 1,
      skipRewardPending: false,
    };
  }

  // Outbreak turn-start effects.
  // Jill Valentine (CH-025) L1: decrease her Infection Level by 1 (the
  // face-up Infection goes to the bottom of the Infection Deck).
  let turnInfectionDeck = state.infectionDeck ?? [];
  let infectionDecreased = false;
  if (
    turnPlayer.infectionCards !== undefined && turnPlayer.infectionCards.length > 0 &&
    seatAbilities(state, turnPlayer.seat).some(a => a.kind === 'turnStartDecreaseInfection')
  ) {
    const removedInfection = turnPlayer.infectionCards[turnPlayer.infectionCards.length - 1] as string;
    turnPlayer = { ...turnPlayer, infectionCards: turnPlayer.infectionCards.slice(0, -1) };
    turnInfectionDeck = [...turnInfectionDeck, removedInfection];
    infectionDecreased = true;
  }
  // Rebecca Chambers (CH-029) L2: another character's Infection Level
  // decreasing gives her +1 card.
  // Kept separate from state.seats so the final return below preserves the
  // other seats' draws (Rebecca L2 draws for seats other than the active one).
  let turnSeats: readonly PlayerState[] = state.seats;
  if (infectionDecreased) {
    const withDraws = applyInfectionDecreaseDraws(
      { ...state, seats: turnSeats.map((s, i) => (i === state.activeSeat ? turnPlayer : s)) },
      player.seat,
    );
    turnPlayer = withDraws.seats[state.activeSeat] as PlayerState;
    turnSeats = withDraws.seats;
    nextRng = withDraws.rngState;
  }
  // Excella Gionne (CH-021) L2: +3 cards at turn start at Infection Level 8+.
  let excellaDraw = 0;
  for (const a of seatAbilities(state, turnPlayer.seat)) {
    if (a.kind === 'turnStartCardsIfInfectionAtLeast' && (turnPlayer.infectionCards?.length ?? 0) >= a.threshold) {
      excellaDraw += a.amount;
    }
  }
  if (excellaDraw > 0) {
    const d = drawWithReshuffle({ deck: turnPlayer.inventory, discard: turnPlayer.discard, count: excellaDraw, rngState: nextRng });
    turnPlayer = { ...turnPlayer, hand: [...turnPlayer.hand, ...d.hand], inventory: d.deck, discard: d.discard };
    nextRng = d.rngState;
  }

  // b4m-ch-020 Ada L2: at turn start, at 40 or less Health she draws +1 card
  // and deals +10 Damage this turn.
  for (const a of seatAbilities(state, turnPlayer.seat)) {
    if (a.kind !== 'turnStartCardsAndDamageIfHpAtMost' || turnPlayer.hp > a.hpThreshold) continue;
    if (a.cards > 0) {
      const d = drawWithReshuffle({
        deck: turnPlayer.inventory,
        discard: turnPlayer.discard,
        count: a.cards,
        rngState: nextRng,
      });
      turnPlayer = { ...turnPlayer, hand: [...turnPlayer.hand, ...d.hand], inventory: d.deck, discard: d.discard };
      nextRng = d.rngState;
    }
    turnPlayer = {
      ...turnPlayer,
      weaponDamageBonusThisTurn: turnPlayer.weaponDamageBonusThisTurn + a.amount,
    };
  }

  // Mural Corridor (loc-028): +1 card per investment cube at turn start.
  // The stow choice (hand -> Inventory top, in pick order) prompts below.
  const muralN = muralCubes(state, player.seat);
  if (muralN > 0 && !turnPlayer.dead) {
    const md = drawWithReshuffle({ deck: turnPlayer.inventory, discard: turnPlayer.discard, count: muralN, rngState: nextRng });
    nextRng = md.rngState;
    turnPlayer = { ...turnPlayer, hand: [...turnPlayer.hand, ...md.hand], inventory: md.deck, discard: md.discard };
  }

  // "At beginning of your turn, may ..." character abilities prompt here —
  // before anything else can be played (the prompt-immediate gate blocks
  // other actions while it is open).
  const newVersion = state.version + 1;
  const abilityPrompts = turnStartAbilityPrompts(state, turnPlayer, newVersion);
  // Mercenaries Skill System: turn-start "can" Skills (SK-029 reveal Pistols).
  const skillPrompts = state.skillSystem === true ? turnStartSkillPrompts(state, player.seat, newVersion) : [];
  // CV-001 Cover-up: at the beginning of ANY player's turn, every player
  // holding one in hand may trash it to peek at the top Mansion card and
  // optionally move it to the bottom. The prompt is addressed to the HOLDER
  // (who can be the active player or another seat — chooseOption does not
  // gate on the active seat). Dead/downed players cannot answer a prompt.
  const coverUpPrompts: Prompt[] = [];
  for (const s of state.seats) {
    if (s.dead || s.downed) continue;
    for (const handId of s.hand) {
      const inst = state.cards[handId];
      if (inst === undefined) continue;
      const def = state.cardDefs[inst.cardId];
      if (def === undefined) continue;
      const isCoverUp = (def.actionEffects ?? []).some(e => e.kind === 'trashFromHandAtTurnStartPeekMansionTop');
      if (!isCoverUp) continue;
      // One pending offer per held copy: a second turn start must not stack
      // two prompts for the same instance (dropEmptyPrompts only removes
      // zero-option prompts; an unanswered offer would duplicate).
      const alreadyOffered = state.prompts.some(p =>
        p.payload?.kind === 'coverUpTrash' && p.payload?.instanceId === handId);
      if (alreadyOffered) continue;
      coverUpPrompts.push({
        id: `coverup-${s.seat}-v${newVersion}`,
        seat: s.seat,
        text: `Trash this card from your hand to look at the top of the Mansion? (${def.name})`,
        options: ['Trash', 'Decline'],
        payload: { kind: 'coverUpTrash', instanceId: handId },
      });
    }
  }
  // Fan Location (Underground Passage): a card set aside last turn is
  // played automatically at the start of this one — no Action spent.
  const setAsideId = (state.seats[state.activeSeat] as PlayerState | undefined)?.setAsideActionInstanceId;
  if (setAsideId !== undefined) {
    const def = state.cardDefs[state.cards[setAsideId]?.cardId ?? ''];
    if (def !== undefined && def.type === 'action') {
      const played = withBonusesAndDraws(
        { ...turnPlayer, playArea: [...turnPlayer.playArea, setAsideId] },
        def,
        nextRng,
      );
      turnPlayer = { ...played.player, setAsideActionInstanceId: undefined };
      nextRng = played.rngState;
    }
  }

  // CAC-010 Onslaught: at the beginning of the turn, an attached copy applies
  // its bonus icons, grants +amount Damage this turn, then is discarded.
  const onslaughtIds = turnPlayer.attached.filter(id => {
    const cardId = state.cardDefs[state.cards[id]?.cardId ?? '']?.id;
    return cardId === 'cac-010' || cardId === 'b4m-ac-010';
  });
  if (onslaughtIds.length > 0) {
    let op = turnPlayer;
    let orng = nextRng;
    for (const id of onslaughtIds) {
      const oDef = state.cardDefs[state.cards[id]?.cardId ?? ''];
      const amount = (oDef?.actionEffects ?? []).find(e => e.kind === 'attachToCharacterAndBeginTurnBonus') as
        { amount: number } | undefined;
      const ob = oDef === undefined ? { cards: 0, gold: 0, ammo: 0, buys: 0, actions: 0, explores: 0 } : sumBonuses([oDef]);
      const pools = applyBonusPools({
        turnAmmo: op.turnAmmo, turnGold: op.turnGold, actionsLeft: op.actionsLeft,
        buysLeft: op.buysLeft, exploresLeft: op.exploresLeft,
      }, ob);
      let oh = op.hand;
      let oi = op.inventory;
      let od = op.discard;
      if (pools.draws > 0 && (oi.length > 0 || od.length > 0)) {
        const d = drawWithReshuffle({ deck: oi, discard: od, count: pools.draws, rngState: orng });
        oh = [...oh, ...d.hand]; oi = d.deck; od = d.discard; orng = d.rngState;
      }
      op = {
        ...op,
        hand: oh,
        inventory: oi,
        discard: [...od, id],
        attached: op.attached.filter(x => x !== id),
        turnAmmo: pools.pools.turnAmmo,
        turnGold: pools.pools.turnGold,
        actionsLeft: pools.pools.actionsLeft,
        buysLeft: pools.pools.buysLeft,
        exploresLeft: pools.pools.exploresLeft,
        weaponDamageBonusThisTurn: op.weaponDamageBonusThisTurn + (amount?.amount ?? 0),
      };
    }
    nextRng = orng;
    turnPlayer = op;
    turnSeats = turnSeats.map(x => (x.seat === player.seat ? op : x));
  }

  // CH-018: during your turn, if her Health is at or below the threshold, she
  // may get +1 card (once per turn). Gated on the turn number so it cannot
  // refresh mid-turn.
  if (helenaLowHpDrawAvailable(state, player.seat)
    && (Number(player.roundUsedAbilities?.drawOncePerTurnIfHpAtMost ?? 0)) < state.turnNumber) {
    abilityPrompts.push({
      id: `helena-lowhp-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: 'Helena Harper: get +1 card?',
      options: ['Draw +1 card', 'Decline'],
      payload: { kind: 'helenaLowHpDrawChoice' },
    });
  }

  // Mural Corridor: stow the same number of hand cards onto the Inventory
  // top, chosen in pick order (fewer if the hand runs short).
  const muralStow = Math.min(muralN, turnPlayer.hand.length);
  if (muralStow > 0) {
    abilityPrompts.push({
      id: `mural-stow-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: `Mural Corridor: put ${muralStow} card(s) from your hand on top of your Inventory, in the order you pick them.`,
      options: [...turnPlayer.hand],
      payload: { kind: 'muralStowChoose', needed: String(muralStow), picked: '' },
    });
  }

  // Researcher's Private Room (loc-031): choose +1 Buy or +1 Explore.
  if (researcherInvested(state, player.seat) && !turnPlayer.dead && !turnPlayer.downed) {
    abilityPrompts.push({
      id: `researcher-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: "Researcher's Private Room: +1 Buy or +1 Explore?",
      options: ['+1 Buy', '+1 Explore'],
      payload: { kind: 'researchersBuyOrExplore' },
    });
  }

  // Small Dining Room (loc-033): may discard a card for XP.
  const diningGain = diningXp(state, player.seat);
  if (diningGain !== undefined && turnPlayer.hand.length > 0 && !turnPlayer.dead && !turnPlayer.downed) {
    abilityPrompts.push({
      id: `dining-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: `Small Dining Room: discard a card to gain ${diningGain} XP?`,
      options: [...turnPlayer.hand, 'Decline'],
      payload: { kind: 'diningDiscardForXp', xp: String(diningGain) },
    });
  }

  // Shed (loc-032): discard any number of Ammo x10 from hand, draw that many.
  if (shedInvested(state, player.seat) && !turnPlayer.dead && !turnPlayer.downed) {
    const ammoInHand = turnPlayer.hand.filter(id => state.cards[id]?.cardId === 'am-001');
    if (ammoInHand.length > 0) {
      abilityPrompts.push({
        id: `shed-${player.seat}-v${newVersion}`,
        seat: player.seat,
        text: 'Shed: discard Ammo x10 cards to draw that many (pick any number, then Done).',
        options: [...ammoInHand, 'Done'],
        payload: { kind: 'shedAmmoChoose', picked: '', repeated: '0' },
      });
    }
  }

  // Tea Room (loc-035): once per turn, remove 1 cube to draw 2, or 2 for a skill.
  const teaCubes = teaRoomCubes(state, player.seat);
  if (teaRoomInvested(state, player.seat) && teaCubes >= 1 && !turnPlayer.dead && !turnPlayer.downed) {
    const teaOptions: string[] = [];
    if (teaCubes >= 1) teaOptions.push('Draw 2 (remove 1)');
    if (teaCubes >= 2) teaOptions.push('Gain skill (remove 2)');
    teaOptions.push('Decline');
    abilityPrompts.push({
      id: `tea-${player.seat}-v${newVersion}`,
      seat: player.seat,
      text: 'Tea Room: remove an investment to draw 2 cards, or two to gain a skill?',
      options: teaOptions,
      payload: { kind: 'teaRoomChoice' },
    });
  }

  // cch-001 Allyson L1: at the start of her turn she gets +count cards, on
  // top of the normal end-of-turn refill hand.
  const startDraw = mainAbils.find(a => a.kind === 'turnStartDrawCards');
  if (
    startDraw !== undefined && startDraw.kind === 'turnStartDrawCards' &&
    !turnPlayer.dead && !turnPlayer.downed
  ) {
    const sd = drawWithReshuffle({
      deck: turnPlayer.inventory,
      discard: turnPlayer.discard,
      count: startDraw.count,
      rngState: nextRng,
    });
    nextRng = sd.rngState;
    turnPlayer = {
      ...turnPlayer,
      hand: [...turnPlayer.hand, ...sd.hand],
      inventory: sd.deck,
      discard: sd.discard,
    };
  }

  // Stuffed Deer Room (loc-037): reveal the top Inventory card; if it is an
  // action, arm a free auto-play (the applyAction wrapper plays it, no Action).
  let stuffedPendingId: string | undefined;
  let stuffedHand = turnPlayer.hand;
  let stuffedInv = turnPlayer.inventory;
  if (stuffedDeerInvested(state, player.seat) && !turnPlayer.dead && !turnPlayer.downed) {
    const top = turnPlayer.inventory[0];
    if (top !== undefined && state.cardDefs[state.cards[top]?.cardId ?? '']?.type === 'action') {
      stuffedPendingId = top;
      stuffedHand = [...turnPlayer.hand, top];
      stuffedInv = turnPlayer.inventory.slice(1);
    }
  }

  // Fan Ada Wong promo (CH-006C) L2: at the beginning of her turn, every other
  // living player trashes the top card of their Inventory.
  let removedAfterTrash: readonly string[] = state.removed;
  if (seatAbilities(state, turnPlayer.seat).some(a => a.kind === 'turnStartOtherPlayersTrashInventoryTop')) {
    const trashed: string[] = [];
    turnSeats = turnSeats.map(s => {
      if (s.seat === turnPlayer.seat || s.dead || s.downed) return s;
      const top = s.inventory[0];
      if (top === undefined) return s;
      trashed.push(top);
      return { ...s, inventory: s.inventory.slice(1) };
    });
    if (trashed.length > 0) removedAfterTrash = [...removedAfterTrash, ...trashed];
  }

  const turnStartPrompts = [...abilityPrompts, ...skillPrompts, ...coverUpPrompts];

  // Aya Brea (ch-006a / ch-006b) L2: "Once, on your turn, you can use an ability
  // of another character on the table." The latch is set during the turn and
  // cleared at the boundary (see the per-turn resets in the return below).

  return {
      ...state,
      version: newVersion,
      rngState: nextRng,
      removed: removedAfterTrash,
      seats: turnSeats.map((s, i) => {
        // The Terrace free play refreshes for EVERY investor at the turn boundary.
        const refresh = terraceInvested(state, s.seat)
          ? { freeActionPlayAvailable: true }
          : { freeActionPlayAvailable: undefined };
        if (i === state.activeSeat) {
          return {
            ...turnPlayer,
            ...refresh,
            hand: stuffedHand,
            inventory: stuffedInv,
            pendingStuffedDeerPlayId: stuffedPendingId,
            // Taxidermy Room (loc-039): +Action at turn start.
            actionsLeft: turnPlayer.actionsLeft + taxidermyActionBonus(state, player.seat),
            // Taxidermy reveal block expires at the turn boundary.
            blockedActionPlaysThisTurn: undefined,
            // Batch 11: per-turn counters reset for the seat whose turn starts.
            infectionsGainedThisTurn: 0,
            weaponTypesUsedThisTurn: [],
            // Aya Brea L2: the borrow grant and its once-per-turn latch expire
            // at the boundary; a new turn may borrow again.
            borrowedAbilityFrom: undefined,
            usedAnotherCharacterThisTurn: undefined,
          };
        }
        return { ...s, ...refresh };
      }),
      prompts: turnStartPrompts.length > 0 ? [...state.prompts, ...turnStartPrompts] : state.prompts,
      // Fan Location (Mirror Corridor): the Health reduction lasts one turn.
      infectedHpReductionThisTurn: undefined,
      // Fan Location (Attic Landing): the Health bonus lasts one turn.
      infectedHpBonusThisTurn: undefined,
      // Fan Location (Bedroom): the reveal block lasts one turn.
      mansionRevealBlockedSeat: undefined,
      // Suspended Ceiling Room (loc-038): the health-loss cap lasts one turn.
      healthLossCapThisTurn: undefined,
      // Greenhouse (loc-042): an unused first-explore bonus expires at the boundary.
      greenhouseDamageBonus: undefined,
      ...(state.infectionDeck !== undefined ? { infectionDeck: turnInfectionDeck } : {}),
    };
}

/** Fan Location (Terrace): the investor's free play of the first action card
 *  gained from a market pile refreshes at the start of each of their turns. */
function terraceInvested(state: GameState, seat: number): boolean {
  for (const loc of revealedLocations(state)) {
    if ((loc.cubes[seat] ?? 0) <= 0) continue;
    if ((loc.def.locationInvestEffects ?? []).some(e => e.kind === 'ongoingFreePlayFirstActionGained')) return true;
  }
  return false;
}

/** The seat playing FCH-008 Sherry Birkin, if any. */
export function sherrySeat(state: GameState): number | undefined {
  for (const seat of state.seats) {
    const inst = state.cards[seat.characterInstanceId];
    if (inst !== undefined && inst.cardId === 'fch-008') return seat.seat;
  }
  return undefined;
}

export function checkWin(state: GameState): { gameOver: boolean; winners: readonly number[]; endReason?: 'uroborosDefeated' | 'allPlayersDead' | 'allInfected' | 'scenarioInfectedDefeated' | 'sherryLastAlive' | 'coopBossDefeated' | 'coopPermanentDefeat' | 'mercenaryScore' | 'versusVictory' | 'speedMini' } {
  if (state.speedMini !== undefined) return speedWin(state);
  const base = checkWinBase(state);
  if (!base.gameOver) return base;
  // Storeroom (loc-030): each living investor gets one final extra turn after
  // the base game ends. Hold the game open until every investor has taken it
  // (recorded in the applyAction wrapper when their turn ends).
  const taken = new Set(state.storeroomFinalTurnsTaken ?? []);
  const owed = storeroomInvestors(state).filter(seat => {
    const p = state.seats[seat];
    return p !== undefined && !p.dead && !taken.has(seat);
  });
  if (owed.length > 0) return { gameOver: false, winners: [] };
  return base;
}

export function checkWinBase(state: GameState): { gameOver: boolean; winners: readonly number[]; endReason?: 'uroborosDefeated' | 'allPlayersDead' | 'allInfected' | 'scenarioInfectedDefeated' | 'sherryLastAlive' | 'coopBossDefeated' | 'coopPermanentDefeat' | 'mercenaryScore' | 'versusVictory' | 'speedMini' } {
  // Speed Mini-Game: ends when a player empties their cards (R8) or both Mansions
  // are exhausted (R9); the winner is the higher score (null = tie).
  if (state.speedMini !== undefined) return speedWin(state);
  // Versus Mode: the first Character to 3 Decorations wins immediately. There
  // is no Mansion/boss ending and no permanent death, so none of the Story/
  // Outbreak conditions below apply.
  if (state.versusMode === true) {
    const winners = state.seats
      .filter(seat => seat.decorations >= 3)
      .map(seat => seat.seat)
      .sort((a, b) => a - b);
    return winners.length > 0
      ? { gameOver: true, winners, endReason: 'versusVictory' }
      : { gameOver: false, winners: [] };
  }
  // Back For More Mercenary Mode (B4M p.24-25): the game ends when the shared
  // turn pool empties, the Mansion empties, or a Team is wiped out; the
  // highest Combo total wins (tie: most Health). Defeating a BOSS never ends a
  // solo Mercenary game, so `endInfectedCardId` is deliberately ignored.
  if (state.b4mMercenary !== undefined) {
    const merc = b4mMercenaryCheckWin(state);
    if (merc.gameOver) {
      return { gameOver: true, winners: merc.winners, endReason: 'mercenaryScore' };
    }
    return { gameOver: false, winners: [] };
  }
  // Back For More Co-Op (B4M p.26): the team shares one outcome. Defeating the
  // BOSS wins for every surviving seat; ANY Character being Permanently
  // Defeated loses the Chapter (unless an active Location says the remaining
  // players continue, e.g. LO-012 Abyssal Lab).
  if (state.b4mRound !== undefined) {
    // LO-003/017/019: a Key Item threshold said "All Players lose the Game".
    if (state.b4mForcedLoss === true) {
      return { gameOver: true, winners: [], endReason: 'coopPermanentDefeat' };
    }
    if (state.endInfectedCardId !== undefined) {
      const bossDefeated = state.seats.some(seat =>
        seat.attached.some(instanceId => state.cards[instanceId]?.cardId === state.endInfectedCardId),
      );
      if (bossDefeated) {
        const survivors = state.seats.filter(seat => !seat.dead).map(seat => seat.seat);
        return { gameOver: true, winners: survivors, endReason: 'coopBossDefeated' };
      }
    }
    const allDead = state.seats.every(seat => seat.dead);
    // LO-009 Tower Blocks: "When all Civilian Characters are Defeated, all
    // Players Lose the Game." Rescued Civilians are removed from the game
    // (not Defeated), so they keep the team alive.
    const civilians = state.b4mCivilians ?? [];
    if (civilians.length > 0 && civilians.every(c => !c.rescued && c.hp <= 0)) {
      return { gameOver: true, winners: [], endReason: 'coopPermanentDefeat' };
    }
    const continueAfterDefeat = state.b4mActiveLocation?.cardId === 'b4m-lo-012';
    if (allDead || (state.seats.some(seat => seat.dead) && !continueAfterDefeat)) {
      return { gameOver: true, winners: [], endReason: 'coopPermanentDefeat' };
    }
    return { gameOver: false, winners: [] };
  }
  // Scenario trigger (Outbreak: Tyrant T-002) - ends the game as soon as that
  // Infected is Defeated and attached to a Character.
  if (state.endInfectedCardId !== undefined) {
    const defeated = state.seats.some(seat =>
      seat.attached.some(instanceId => state.cards[instanceId]?.cardId === state.endInfectedCardId),
    );
    if (defeated) {
      const ranked = state.seats
        .map((seat, i) => ({ index: i, decorations: scoreTotal(state, seat.seat), hp: seat.hp }))
        .sort((a, b) => b.decorations - a.decorations || b.hp - a.hp);
      const top = ranked[0];
      const winners = (top === undefined ? [] : ranked
        .filter((w) => w.decorations === top.decorations && w.hp === top.hp)
        .map(w => w.index)
        .sort((a, b) => a - b));
      return { gameOver: true, winners, endReason: 'scenarioInfectedDefeated' };
    }
  }
  const uroborosDefeated = state.seats.some(seat =>
    seat.attached.some(instanceId => {
      const inst = state.cards[instanceId];
      if (inst === undefined) return false;
      const cardDef = state.cardDefs[inst.cardId];
      return cardDef?.infectedEffects?.some(effect => effect.kind === 'shuffleBackIfNotDefeated') ?? false;
    }),
  );

  if (uroborosDefeated) {
    const ranked = state.seats
      .map((seat, i) => ({ index: i, decorations: scoreTotal(state, seat.seat), hp: seat.hp }))
      .sort((a, b) => b.decorations - a.decorations || b.hp - a.hp);
    const top = ranked[0];
    const winners = (top === undefined ? [] : ranked
      .filter((w) => w.decorations === top.decorations && w.hp === top.hp)
      .map(w => w.index)
      .sort((a, b) => a - b));

    return { gameOver: true, winners, endReason: 'uroborosDefeated' };
  }

  // Outbreak rulebook (Game End): "If every Player's Character is either
  // Permanently Defeated and/or is an Infected Character, the game ends, and
  // all Players total up their Decorations." Infected Characters cannot
  // Explore the Mansion or attack each other, so once every seat has
  // reanimated there is no legal way to progress. A dead seat still waiting
  // to reanimate is NOT out yet — its zombie turn returns it to play.
  const allPermanentlyOut = state.seats.every(seat =>
    seat.isInfectedCharacter === true
    || (seat.dead && seat.pendingReanimate !== true));
  if (allPermanentlyOut) {
    // Plain all-dead is the existing "no one survived" ending with no winner.
    if (!state.seats.some(seat => seat.isInfectedCharacter === true)) {
      return { gameOver: true, winners: [], endReason: 'allPlayersDead' };
    }
    // Every survivor is an Infected Character: rank by Decorations, Health
    // breaking an exact tie (the Outbreak end conditions all rank this way).
    const ranked = state.seats
      .map((seat, i) => ({ index: i, decorations: scoreTotal(state, seat.seat), hp: seat.hp }))
      .sort((a, b) => b.decorations - a.decorations || b.hp - a.hp);
    const top = ranked[0];
    const winners = (top === undefined ? [] : ranked
      .filter(w => w.decorations === top.decorations && w.hp === top.hp)
      .map(w => w.index)
      .sort((a, b) => a - b));
    return { gameOver: true, winners, endReason: 'allInfected' };
  }

  // FCH-008 Sherry Birkin: when she is the LAST living Character the
  // match ends at once, and the Decorations ranking decides the winner
  // (Health breaks an exact tie, matching the other end conditions).
  const living = state.seats.filter(seat => !seat.dead);
  if (living.length === 1 && sherrySeat(state) === living[0]?.seat) {
    // Purely Decorations: no Health tiebreak (a dead seat must not edge out
    // the living Character on HP), and an exact tie is a SHARED victory.
    const ranked = state.seats
      .map((seat, i) => ({ index: i, decorations: scoreTotal(state, seat.seat) }))
      .sort((a, b) => b.decorations - a.decorations || a.index - b.index);
    const top = ranked[0];
    const winners = (top === undefined ? [] : ranked
      .filter((w) => w.decorations === top.decorations)
      .map(w => w.index)
      .sort((a, b) => a - b));
    return { gameOver: true, winners, endReason: 'sherryLastAlive' };
  }

  return { gameOver: false, winners: [] };
}