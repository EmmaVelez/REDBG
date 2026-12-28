/**
 * @re/game-core — shared type contract (v2, aligned with the official Premier
 * Edition rulebook — see docs/rules/RULES-DIGEST.md).
 *
 * This file is THE contract every module conforms to. It is maintained by the
 * orchestrator; coder tasks must not edit it unless the task spec says so.
 *
 * Design principles:
 * - GameState is immutable-by-convention: the engine reducer returns a NEW state.
 * - Every state mutation is expressed as an Action, validated before applying.
 * - The action log + initial seed fully determine a game (replay/determinism).
 * - Scope: Story Mode, "First Timer" scenario. Other modes must stay addable
 *   (setup config + win-condition strategy) but are out of scope for v1.
 */

// Type-only import (erased at runtime — no circular dependency): the Speed
// Mini-Game keeps its own self-contained state machine in engine/speedMiniGame.
import type { SpeedGameState } from './engine/speedMiniGame';

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

export type CardType =
  | "character"
  | "weapon"
  | "ammunition"
  | "item"
  | "action"
  | "token"      // Mansion-only cases (Rocket Launcher Case, Gatling Gun Case)
  | "infected"  // Mansion-only creatures
  | "event"     // Mansion-only events
  | "skill"     // Mercenaries Skill System (SK-001..SK-030)
  | "location"  // Fan "Locations" line: GLOBAL / 1X / investment room cards
  | "campaignSkill" // Back For More: Campaign Skill Cards (CS-001..CS-030)
  | "b4mLocation"   // Back For More: chapter Location cards (LO-001..LO-024)
  | "counter";  // Unofficial Expansion: shared-supply counters (Poison)

/** Zones a card instance can live in. */
export type CardZone =
  | "marketPile"   // a Resource Area pile (pileId identifies which)
  | "mansionDeck"  // face-down Mansion deck (top = index 0)
  | "hand"
  | "playArea"     // in front of a player this turn (played cards)
  | "attached"     // attached under a Character (defeated Infected trophies)
  | "inventory"    // player's deck (top = index 0)
  | "discard"
  | "infectionDeck" // Outbreak: face-down Infection Deck
  | "skillArea" // Mercenaries: Skill cards in a player's Skill Area
  | "supply"      // Unofficial Expansion: shared counter supply by the board
  | "storage"     // Custom item CIT-001 Storage Box: shared face-down storage deck
  | "removed";     // removed from the game

export interface CardLocation {
  readonly zone: CardZone;
  /** Index within the zone's list (0 = top for decks/piles). */
  readonly index: number;
  /** Owning seat, when the zone belongs to a player. */
  readonly seat?: number;
  /** Market pile id, when zone === "marketPile". */
  readonly pileId?: string;
}

/** Bonus icons printed on cards (granted for the turn when played). */
export interface CardBonuses {
  readonly cards?: number;     // +X Card(s): draw X
  readonly gold?: number;      // +X Gold
  readonly ammo?: number;      // +X Ammo
  readonly buys?: number;      // +X Buy(s)
  readonly actions?: number;   // +X Action(s)
  readonly explores?: number;  // +X Explore
}

/** Back For More Assist (p.27): a card's alternate effect, usable only on
 *  ANOTHER Player's turn to help the exploring Character. */
export interface AssistEffect {
  /** The only printed timing in the expansion is "when an Infected is
   *  Revealed"; kept explicit so later printings can add windows. */
  readonly when: 'infectedRevealed';
  /** Cost paid from the user's Hand. */
  readonly cost: 'trashSelf' | 'discardSelf';
  readonly effect: AssistOutcome;
}

export type AssistOutcome =
  /** AC-003 Assault or Assist: bottom the Infected if it is tougher than the
   *  exploring Character. */
  | { readonly kind: 'bottomRevealedIfTougher' }
  /** AC-017 Last Stand: put the revealed Infected on top of the Mansion. */
  | { readonly kind: 'topRevealedNoDamage' }
  /** WE-016 Combat Gloves / WE-019 Crossbow: +Damage this explore. */
  | { readonly kind: 'explorePlusDamage'; readonly amount: number };

/** Static card definition (the card database entry). */
export interface CardDef {
  /** Stable unique id matching the printed card number, e.g. "we-009". */
  readonly id: string;
  readonly name: string;
  readonly type: CardType;
  readonly set: 'premier' | 'promo' | 'alliance' | 'nightmare' | 'outbreak' | 'mercenaries' | 'custom';
  /** The code printed on the physical card when it differs from `id` (fan
   *  cards whose printed code collides with an official card, e.g. cch-002
   *  prints CH-001). */
  readonly printedCode?: string;
  /** Human-readable rules text (for UI + reference). */
  readonly text: string;
  /** Copies of this card in the game (used when building piles). */
  readonly copies: number;

  /** Cost to Buy from the Resource Area (Gold). Absent = not purchasable. */
  readonly cost?: number;

  /** Marked as a Mansion card: placed in the Mansion deck when the card is
   *  added to a game (custom cards are always included in the Mansion deck
   *  if they have this flag set). */
  readonly mansion?: boolean;

  /** When the card joins the Mansion deck, add floor(deck size / N) copies
   *  instead of `copies` (N = this value, e.g. 10 = one copy per 10 Mansion
   *  cards, computed on the deck BEFORE this card's own copies are added).
   *  BFMM-001 Item Crate: one Crate per 10 Mansion cards. */
  readonly mansionScaleDivisor?: number;

  /** Bonus icons (ammunition, some actions/weapons). */
  readonly bonuses?: CardBonuses;
  /** Extra printed abilities for Ammunition cards (Mercenaries AM-005..007).
   *  Distinct from `bonuses`, which fire on PLAY. */
  readonly ammoEffects?: readonly AmmoEffect[];
  /** Other cards this one needs in the def pool to function. `cardsForScenario`
   *  pulls these in even when the room only ticked this card. A fan card may
   *  name an OFFICIAL card here (B4M-CH-005 -> we-028 Stun Rod). */
  readonly dependencies?: readonly string[];
  /** Subset of `dependencies` that is needed ONLY as a definition. The card is
   *  pulled into the def pool but setup must not deal it as an ordinary card —
   *  e.g. BFMM-001's MA-SNK is summoned by the Crate, never dealt at setup. */
  readonly definitionOnlyDependencies?: readonly string[];
  /** Set by `cardsForScenario` on a card that was pulled in ONLY because
   *  another card depends on its definition. The definition must exist, but
   *  setup must not add the card to the Mansion deck/market on its own. */
  readonly definitionOnly?: boolean;

  // -- weapon --
  /** Ammo required to use this weapon when Exploring. 0 = free (knives). */
  readonly ammoReq?: number;
  /** Damage this weapon contributes to an Explore. */
  readonly damage?: number;
  /** Machine-readable effect keys the engine interprets (see WeaponEffect). */
  readonly weaponEffects?: readonly WeaponEffect[];
  /** Ammo cap for X-machine-gun weapons (max ammo assignable). */
  readonly ammoCap?: number;
  /** X-weapon: ammo assigned = damage. */
  readonly xAmmo?: boolean;
  /** B4M-MA-086 Mounted Turret: an Event that is put into the Play Area when
   *  Revealed and may be used from there as a Weapon each turn. It is never
   *  discarded at end of turn, and leaves the game after the turn it is used. */
  readonly playAreaWeapon?: boolean;
  /** Rulebook: "This card cannot be attached to characters." The engine
   *  refuses to attach it (WE-030 Hand Cannon). */
  readonly cannotAttach?: boolean;
  readonly weaponTags?: readonly WeaponTag[]; // e.g. "explosive" (Jill synergy)
  /** Weapon category type (e.g. "handgun", "shotgun") — used by Desperate Forces (AC-022). */
  readonly weaponType?: string;

  // -- infected --
  readonly hp?: number;
  /** Damage dealt to the exploring Character when NOT defeated. */
  readonly attack?: number;
  /** Decorations awarded when defeated. */
  readonly decorations?: number;
  /** Machine-readable effect keys (see InfectedEffect). */
  readonly infectedEffects?: readonly InfectedEffect[];
  /** Las Plagas infected flag (Alliance). */
  readonly plagas?: boolean;

  // -- character --
    /** Starting AND maximum Health at Level 1. */
    readonly maxHp?: number;
    /** Outbreak: base Damage this Character deals when Attacking (Infected
     *  Characters). 0 when absent (rulebook: all characters have base
     *  Damage 0 if not shown otherwise). */
    readonly baseDamage?: number;
    /** Decorations needed to reach Level 2. */
    readonly level2At?: number;
    /** Decorations needed to reach Level 1 (default 0; Krauser requires 1). */
    readonly level1At?: number;
  /** Outbreak: this Character card is an INFECTED Character (Zombie A/B/C).
   *  Such cards are never in the manual selection pool — they only enter play
   *  through the infection-counter reanimation rule — and a seat that somehow
   *  starts on one plays under the Infected Character rules. */
  readonly infectedCharacter?: boolean;
  /** Ability text per level (level 1 first). */
  readonly levels?: ReadonlyArray<{ readonly level: number; readonly text: string }>;
  /** Machine-readable ability keys (see CharacterAbility). */
  readonly abilities?: readonly CharacterAbility[];

  // -- item / action / token: machine-readable effects --
  readonly itemEffects?: readonly ItemEffect[];
  readonly actionEffects?: readonly ActionEffect[];
  readonly tokenEffects?: readonly TokenEffect[];

  // -- location (fan "Locations" line) --
  /** GLOBAL = active for everyone on reveal; 1X = a one-shot buy; otherwise
   *  INVEST: a player spends a Buy + gold to place an investment cube. */
  readonly locationKind?: 'global' | 'onex' | 'invest';
  /** Investment price(s), left to right: the 1st cube costs costs[0], the 2nd
   *  costs costs[1]. Absent on GLOBAL and 1X cards. */
  readonly locationCosts?: readonly number[];
  /** 1X: the gold cost of one use. */
  readonly locationCost?: number;
  /** 1X locations: how many times per turn this seat may pay for it. */
  readonly locationMaxPerTurn?: number;
  /** Machine-readable "On Reveal" effect (fires when the card is revealed). */
  readonly locationRevealEffects?: readonly LocationEffect[];
  /** Machine-readable "When scoring" effect (feeds the end-game ranking). */
  readonly locationScoreEffects?: readonly LocationScoreEffect[];
  readonly locationSetupEffects?: readonly LocationSetupEffect[];
  /** Ongoing investment effects, unlocked per cube (GLOBAL cards use these
   *  with no cubes). */
  readonly locationInvestEffects?: readonly LocationEffect[];
  /** A location may carry several investment levels (one per price). */
  readonly locationLevels?: ReadonlyArray<{ readonly cubes: number; readonly text: string }>;

  // -- skill (Mercenaries Skill System) --
  /** XP that must sit on this Skill before its effect is usable. */
  readonly skillXp?: number;
  /** Skill family name, e.g. "Extension" (grouping/display). */
  readonly skillFamily?: string;
  /** Skill level 1-3. */
  readonly skillLevel?: number;
  /** Machine-readable effect keys (see SkillEffect). */
  readonly skillEffects?: readonly SkillEffect[];

  // -- Back For More: Campaign Skills + Assist --
  /** Campaign Skill: printed Skill Point Cost. */
  readonly skillPointCost?: number;
  /** Campaign Skill: the shield badge a Character must reach before the
   *  effect is active (checked against total attached Decorations). */
  readonly decorationRequirement?: number;
  /** Assist: an effect usable only on another Player's turn (B4M p.27). */
  readonly assist?: AssistEffect;

  // -- counter (Unofficial Expansion) --
  /** Machine-readable effect keys (see CounterEffect). */
  readonly counterEffects?: readonly CounterEffect[];

  /** Attachment event cards: mode 1 = single attachment (new replaces old),
   *  mode 2 = multiple attachments allowed. */
  readonly attachmentMode?: 1 | 2;
  /** Machine-readable effect keys for attachment cards (see AttachmentEffect). */
  readonly attachmentEffects?: readonly AttachmentEffect[];
}

/**
 * Machine-readable effects. The engine switches on these keys; card `text`
 * is only for display. Effects requiring choices resolve via Prompt.
 */
export type WeaponTag = "explosive" | "melee" | "gun" | "pistol" | "magnum" | "rifle" | "knife" | "shotgun" | "machineGun";

export type WeaponEffect =
  | {readonly kind: "plusDamagePerExtraWeapon"; readonly amount: number}   // Burst-Fire Handgun: +X when using multiple weapons
  | {readonly kind: "plusDamageIfAmmoAbove"; readonly threshold: number; readonly amount: number} // Full-Bore MG: +X if ammo > N
  | {readonly kind: "grantExplores"; readonly amount: number}             // Pump-Action/Trio Shotguns
  | {readonly kind: "instantKillAtOrBelowHp"; readonly hp: number}        // Automatic/Auto Shotguns  
  | {readonly kind: "plusDamagePerActionPlayedThisTurn"; readonly amount: number} // Semi-Automatic Rifle
  | {readonly kind: "plusDamageIfSelfHpAtLeast"; readonly hp: number; readonly amount: number} // Submission
  // Gatling Gun (we-007) is an `xAmmo` weapon instead: its damage IS the Ammo
  // the player allocates, so it has no static damage effect.
  | {readonly kind: "revealTopOfInventoryCostGate"; readonly threshold: number; readonly amount: number} // Bolt-Action Rifle
  | {readonly kind: "plusDamagePerKnifeUsed"; readonly amount: number}    // Survival Knife
  | {readonly kind: "plusDamageWhenUsingMultipleWeapons"; readonly amount: number} // Burst-Fire Handgun Alliance
  | {readonly kind: "plusDamagePerOtherKnifeUsedThisTurn"; readonly amount: number} // Survival Knife Alliance
  | { readonly kind: "gainCardsAndActions"; readonly cards: number; readonly actions: number } // Silver Ghost/Punisher
  | { readonly kind: "plusDamagePerAmmoInPlayArea"; readonly amount: number } // Mine Thrower
  | { readonly kind: "plusDamageIfInventoryAtLeast"; readonly threshold: number; readonly amount: number } // Broken Butterfly
  | { readonly kind: "choosePlayerDiscard"; readonly count: number } // Single Shot Rifle
  | { readonly kind: "allNonExploringPlayersDiscard"; readonly count: number } // Special Ops Rifle
  | { readonly kind: "gainGoldThisTurn"; readonly amount: number } // Machine Pistol
  | { readonly kind: "plusDamagePerWeaponTagInDiscard"; readonly tag: WeaponTag; readonly amount: number } // Gangster's Machine Gun
  | { readonly kind: "grantExploreAndSuppressLowHpInfected"; readonly hpThreshold: number; readonly trashAfterUse: boolean; /** B4M-WE-011/013: how many low-HP Infected are suppressed (omitted = ALL, the Flashbang). */ readonly count?: number } // Flashbang
  | { readonly kind: "plusDamagePerInfectedBattled"; readonly amount: number } // Incendiary Grenade
  | { readonly kind: "plusDamagePerNonItemGainedThisTurn"; readonly amount: number } // WE-026 Standard Sidearm
  | { readonly kind: "plusDamagePerCardGainedThisTurn"; readonly amount: number } // WE-027 Samurai Edge
  | { readonly kind: "moveLowHpInfectedToMansionTop"; readonly hpThreshold: number } // WE-028 Stun Rod
  | { readonly kind: "plusDamageIfNightTime"; readonly amount: number }
  | { readonly kind: "trashAfterUse" } // WE-031 Night Scope Rocket Launcher
  // --- Mercenaries weapons (WE-043..WE-050) ---
  | { readonly kind: "payAmmoForDamage"; readonly ammoCost: number; readonly amount: number } // WE-043 Ibex Standard: pay N Ammo -> +amount damage this turn
  | { readonly kind: "onDefeatMoveDiscardOrHandToPlayerDiscard" } // WE-044 Custom Pump-Action Shotgun
  | { readonly kind: "onDefeatGainXp"; readonly amount: number } // WE-045 Custom Full-Bore Machine Gun
  | { readonly kind: "removeXpForDamage"; readonly perXp: number } // WE-046 Custom Lightning Hawk
  | { readonly kind: "plusDamageIfCharacterXpAtLeast"; readonly threshold: number; readonly amount: number } // WE-047 Custom Bolt-Action Rifle
  | { readonly kind: "plusDamageIfNoActionsInPlayArea"; readonly amount: number } // WE-048 Hunting Bow
  | { readonly kind: "cannotPlayActionsWhileInPlayArea" } // WE-048 Hunting Bow
  | { readonly kind: "selfPlusDamageTrashAtTurnEnd"; readonly amount: number } // WE-049 Custom Standard Sidearm
  | { readonly kind: "onDefeatOptionalGoldTrashAtTurnEnd"; readonly amount: number } // WE-050 Reliable Blade
  // --- Outbreak / Premiere rules-text gaps ---
  | { readonly kind: "explosivesToDiscardInsteadOfTrash" } // WE-018/we-018g Grenade Launcher
  | { readonly kind: "revealFromMansionBottom" } // WE-019 Telescopic Sight Rifle
  | { readonly kind: "revealFromMansionTopOrBottom" } // B4M-WE-015 Anti-Materiel Rifle: choose top or bottom
  | { readonly kind: "discardPistolsForDamage"; readonly amount: number } // WE-025 Blowback Pistol
  | { readonly kind: "trashAmmoFromPlayAreaOnUse"; readonly count: number } // WE-030 Hand Cannon
  // --- Unofficial Expansion (EX-002 Special Rocket Launcher) ---
  | { readonly kind: "attachOnGainDefeatInfectedAtOrAboveHp"; readonly hp: number } // EX-002: attach on gain; auto-defeat the next Infected with hp >= N revealed while exploring, then remove
  // --- Custom weapons (CW-005..) ---
  | { readonly kind: "plusDamageIfRevealedInfectedHpAtLeast"; readonly threshold: number; readonly amount: number } // CW-005 Combat Knife: +N damage when infected with >= threshold HP is revealed
  | { readonly kind: "optionalSelfDamageForDamageAndType"; readonly damage: number; readonly amount: number; readonly type: WeaponTag } // CW-013 Pump-Action: take N damage to gain +amount damage and the type
  | { readonly kind: "playFromDiscardOnExplore" } // CW-006 Kukri: may play from discard when exploring
  // --- Custom melee weapons (CW-022..) ---
  | { readonly kind: "plusDamagePerOtherMeleeUsedThisTurn"; readonly amount: number } // CW-024 Haymaker: +N damage per other Melee weapon used this turn
  | { readonly kind: "discardInventoryUntilMeleeWeapon" } // CW-023 Combo Punch: discard from inventory top until a Melee weapon is discarded, move it to hand
  | { readonly kind: "gainCardsThisTurn"; readonly amount: number } // CW-022 High Kick: +N cards this turn when used
  // --- Zombicide-style fan weapon set (CW-025..CW-033) ---
  | { readonly kind: "recallToInventoryTopAtTurnEnd" } // CW-025 Elephant Killer: unused at end of turn -> top of Inventory
  | { readonly kind: "usableTwicePerTurn" } // CW-026 Low Recoil Revolver: this Weapon can be used twice
  | { readonly kind: "plusDamagePerAdditionalInfectedBattled"; readonly amount: number } // CW-027: +N per Infected beyond the first
  | { readonly kind: "armLauncherForAllRevealed"; readonly amount: number } // CW-028: mode - deal N to all Revealed, no weapon Damage
  | { readonly kind: "trashAmmoFromPlayForDamage" } // CW-029 Sawed-Off Double Barrel: trash 1 Ammo from play -> +X damage
  | { readonly kind: "dealDamageToTwoInfected" } // CW-030 Akimbo Flintlock Pistols: its Damage to two different Infected
  | { readonly kind: "plusDamageIfInfectedBattledAtLeast"; readonly threshold: number; readonly amount: number } // CW-031: +N when Battling `threshold`+ Infected
  | { readonly kind: "moveFromDiscardToHandAtTurnStart" } // CW-032 Combat Knife w/ Chain: recycle from Discard at turn start
  | { readonly kind: "cannotUseWithNonExplosiveWeapons" } // CW-033 Semi-Auto Sniper Rifle: no other non-Explosive weapon
  // --- Fan "JP 2025" weapon set (CW-034..) ---
  | { readonly kind: "armedCoinFlipDefeatNextInfected" } // CW-034 Crossbow: the next Infected Revealed this turn is coin-flipped; heads = defeated + 1 Explore
  | { readonly kind: "payXpForFirstRevealedBuff" } // CW-035 Scoped Colt Anaconda: pay XP before Exploring; the first Infected Revealed gets +1 Decoration, +5 Health, +5 Damage per XP
  | { readonly kind: "holdInsteadOfUseThisTurn" } // B4M-WE-025 Remote Bomb: put it into the Play Area unused; it survives the end of the turn and must be used next turn
  | { readonly kind: "proximityBombTrap"; readonly amount: number } // CW-037 Proximity Bomb: placed in the Play Area (via playWeapon) instead of being used; stays in play at end of turn until the next trigger — owner's Explore Reveals an Infected, or owner is Attacked — then deals `amount` damage and is trashed
  | { readonly kind: "onDefeatDrawCardAtEndOfTurn"; readonly count: number } // B4M-WE-008P Albert 01-R: Defeat an Infected with it -> draw N extra cards at end of turn
  // --- Back For More weapons ---
  | { readonly kind: "plusDamageIfMultiplePistols"; readonly amount: number } // B4M-WE-006 Wing Shooter: +N while using more than one Pistol
  | { readonly kind: "buffOtherWeaponsByTagThisTurn"; readonly tag: WeaponTag; readonly amount: number } // B4M-WE-009/010: other "Knife"/"Explosive" Weapons get +N this turn
  | { readonly kind: "onDefeatGainGoldThisTurn"; readonly amount: number } // B4M-WE-008 Assault Rifle FST: Defeat 1+ Infected -> +N Gold this turn
  | { readonly kind: "optionalBottomRevealedLowHpInfected"; readonly hpThreshold: number } // B4M-WE-021 Flash Grenades: may put a Revealed Infected at or below N Health on the bottom of the Mansion

export type InfectedEffect =
  | { readonly kind: "shuffleBackIfNotDefeated" }                            // Uroboros Aheri
  | { readonly kind: "skipNextTurnOfAPlayerOnDefeat" }                       // Executioner: on defeat, attacker chooses a player (Prompt) who skips their next turn
  | { readonly kind: "noActionsNextTurnOfAPlayerOnDefeat" }                  // Zombie (Female): on defeat, choose a player (Prompt); they can't play Actions next turn
  | { readonly kind: "plusDamagePerFull10AmmoOfAttacker"; readonly amount: number } // Gatling Gun Majini: +5 per full 10 Ammo
  | { readonly kind: "trashHighestCostAttachedOnPartnerIfNotExactDefeat" } // MA-036 Reaper
  | { readonly kind: "plusHpAndDamagePerAttachedInfected"; readonly amount: number } // MA-035 Los Illuminados Monk
  | { readonly kind: "mustExploreNextTurnOnDefeat" } // MA-030 Cephalo
  | { readonly kind: "buffOtherRevealedInfected"; readonly hp: number; readonly damage: number } // MA-029 Albert Wesker
  | { readonly kind: "onKillGainAmmoX10ToMostDecorated"; readonly count: number } // MA-025 Duvalia
  | { readonly kind: "plusHpIfAttackedWithAnotherInfected"; readonly amount: number } // MA-023 Infected Bat
  | { readonly kind: "onNotDefeatedGainAmmoAndShuffle"; readonly base: number; readonly perLevel: number } // Osmund Saddler
  | { readonly kind: "extraTurnOnDefeat" } // Bitores Mendez
  | { readonly kind: "onRevealWeaponDamagePenalty"; readonly amount: number } // Regenerator
  | { readonly kind: "onDefeatGainTopResourceCard" } // Jack Krauser
  | { readonly kind: "onRevealDamageToExploringCharacters"; readonly base: number; readonly perInventoryCard: number } // Militia Rocket Launcher
  | { readonly kind: "cannotBeDefeatedIfActionsAtLeast"; readonly count: number } // Novistador
  | { readonly kind: "onDefeatGainGoldAndBuy"; readonly gold: number; readonly buys: number } // Zombie Security Guard
  | { readonly kind: "cannotBeDefeatedIfInventoryAtMost"; readonly count: number } // Verdugo
  | { readonly kind: "cannotBeDefeatedIfAmmoX10InDiscard" } // CI-009 Rachael Foley (Ooze): an "Ammo x10" in the exploring player's Discard Pile makes it undefeatable this battle
  | { readonly kind: "onDefeatHealExploring"; readonly amount: number } // Ivy
  | { readonly kind: "onRevealBonusDamageIfCharacterDamaged"; readonly threshold: number; readonly amount: number } // Neptune
  | { readonly kind: "mostDecoratedLowersMaxHp"; readonly amount: number } // Hunter
  | { readonly kind: "onRevealHealthPenaltyIfMultipleWeapons"; readonly count: number; readonly amount: number } // Cerberus
  // --- Outbreak (MA-041..MA-053) ---
  | { readonly kind: "onRevealInfectionIncrease"; readonly threshold: number; readonly lowAmount: number; readonly highAmount: number } // MA-042 Yawn
  | { readonly kind: "onRevealAllInfectionIncrease"; readonly amount: number } // MA-043 Nemesis (2nd form)
  | { readonly kind: "onNotDefeatedInfectionIncrease"; readonly amount: number; readonly perLevel: number } // MA-041 Tyrant T-002, MA-046 Web Spinner
  | { readonly kind: "onNotDefeatedShuffleBack" } // MA-041 Tyrant T-002
  | { readonly kind: "onDefeatInfectionIncrease"; readonly amount: number; readonly toMansionBottom: boolean } // MA-053 Lisa Trevor
  // --- Mercenaries infected (MA-073..MA-098) ---
  | { readonly kind: "onDefeatChoosePlayerGainAmmoX10"; readonly count: number } // MA-073 Town Majini
  | { readonly kind: "onDefeatChoosePlayerTrashHandForAmmoX10" } // MA-074 Town Majini (Shovel)
  | { readonly kind: "onNotDefeatedReduceAllMaxHpIfPilesBelow"; readonly pileThreshold: number; readonly amount: number } // MA-075 Giant Majini
  | { readonly kind: "onRevealEachPlayerRemovesSkillXp"; readonly amount: number } // MA-076 Base Majini (Gun)
  | { readonly kind: "zeroDecorationsInComboPile" } // MA-077 Chicken (dormant: no Combo Pile in Story Mode)
  | { readonly kind: "onNotDefeatedMoveHighestDecorationAttachedToBottomThenShuffle" } // MA-078 Red Executioner
  | { readonly kind: "onNotDefeatedExploringPlayerGainsAmmoX10"; readonly count: number } // MA-079 Big Man Majini
  | { readonly kind: "onRevealLowestDecorationPlayersMoveDiscardToHighest"; readonly count: number } // MA-080 Chainsaw Majini
  | { readonly kind: "onRevealZeroDamageOfLowestAmmoReqWeapon" } // MA-081 Los Illuminados (Shield)
  | { readonly kind: "onNotDefeatedTrashTopInventory"; readonly count: number } // MA-082 J.J.
  | { readonly kind: "onRevealPlusHpPerSameNameAttached"; readonly amount: number } // MA-083 Los Ganados (Male)
  | { readonly kind: "onRevealPlusHpPerAttachedToExploring"; readonly amount: number } // MA-084 Los Ganados (Female)
  | { readonly kind: "onRevealDamagePenaltyIfCharacterXpAtLeast"; readonly threshold: number; readonly amount: number } // MA-085 Adjule
  | { readonly kind: "onRevealEachPlayerPassesHandCardLeft"; readonly count: number } // MA-086 Los Illuminados (Scythe)
  | { readonly kind: "onDefeatMoveResourceCardToOpponentDiscard" } // MA-088 Tribal Majini (Bow)
  | { readonly kind: "onRevealEachPlayerRemovesResourcePileTop" } // MA-089 / MA-091
  | { readonly kind: "onNotDefeatedTrashUsedWeaponCostAtMost"; readonly maxCost: number } // MA-090 Tribal Majini (Shield)
  | { readonly kind: "onRevealAllPlayersGainLowestCostResource" } // MA-092 Town Majini (Motorcycle)
  | { readonly kind: "onDefeatDrawCardAtEndOfTurn"; readonly count: number } // MA-093 Los Ganados (Handscythe)
  | { readonly kind: "onDefeatTrashCardFromAnyDiscard" } // MA-094 Los Ganados (Pitchfork)
  | { readonly kind: "onDefeatGiveDamageToAnyCharacter"; readonly amount: number } // MA-096 Los Illuminados (Bow)
  | { readonly kind: "onDefeatMoveHandOrDiscardToPlayerDiscard" } // MA-098 Base Majini (Shield)
  // --- Outbreak rules-text gaps (MA-045..MA-049) ---
  | { readonly kind: "onRevealFlatDamageToExploringCharacters"; readonly amount: number } // MA-045 Wasp
  | { readonly kind: "reduceLevel2DecorationRequirement"; readonly amount: number } // MA-047 Reinforced Zombie
  | { readonly kind: "onRevealBonusIfZombieAttached"; readonly hp: number; readonly damage: number } // MA-048 Crimson Head
  | { readonly kind: "onRevealZeroAmmoWeaponsDealNoDamage" } // MA-049 Reinforced Licker
  // --- Custom card line (MX-001..) ---
  | { readonly kind: "onNotDefeatedInsertIntoMansionAt"; readonly position: number } // MX-001 Mr. X
  | { readonly kind: "onRevealRevealNextMansionCard" } // CI-002 Infected Crow: reveal the next Mansion card; an Infected joins the battle, anything else is shuffled back
  | { readonly kind: "onRevealFlatDamageToNonExploringCharacters"; readonly amount: number } // MA-025 NYX
  // --- Custom card line: CI-009 / MA-000 (Rachael Foley) ---
  | { readonly kind: "onRevealDamageReductionPerAmmoX10InDiscard"; readonly amount: number } // CI-009: takes `amount` less damage per "Ammo x10" in the exploring player's discard pile
  | { readonly kind: "onDefeatShuffleCardIntoMansion"; readonly cardId: string } // CI-009: on defeat, shuffle a fresh copy of `cardId` into the Mansion
  | { readonly kind: "onRevealRollD6ForEffect" } // TUA-001 Tyrant Ultimate Abyss: roll d6 on reveal for random effect
  // --- Custom card line: CI-001 / CI-003 (Oscar, Saddler) ---
  | { readonly kind: "onNotDefeatedTrashHighestDamageUsedWeapons" } // CI-001 Oscar: on not-defeated, trash the highest-Damage Weapon(s) the exploring Character is using
  | { readonly kind: "onRevealEachPlayerGainsAmmoX10"; readonly count: number } // CI-003 Saddler (First Encounter): on reveal, every player gains `count` "Ammo x10"
  // --- Custom card line: CI-010 / CI-011 (James Marcus, Queen Leech) ---
  | { readonly kind: "onRevealChoosePlayerMustUseAllExploresNextTurn" } // CI-010: on reveal the exploring player picks a player who must spend their whole Explore pool next turn
  | { readonly kind: "onRevealHpEqualsExploringCharacterMaxHp" } // CI-011: its Health IS the leading exploring Character's Maximum Health
  // --- Unofficial Expansion (EX-006/EX-008) ---
  | { readonly kind: "onNotDefeatedAttachCounter"; readonly counterCardId: string } // EX-006 Web Spinner / EX-008 Yawn: attach a Poison counter to the exploring Character
  // --- Back For More (B4M-MA-015..067) ---
  | { readonly kind: "damageReductionFromTag"; readonly tag: WeaponTag; readonly amount: number } // takes N less Damage from Weapons carrying `tag`
  | { readonly kind: "damageBonusFromTag"; readonly tag: WeaponTag; readonly amount: number } // takes N more Damage from Weapons carrying `tag`
  | { readonly kind: "onRevealDamageToAllCharacters"; readonly amount: number } // MA-038CM / MA-041 / MA-045
  | { readonly kind: "onRevealDamageToAllCharactersFirstPlayer"; readonly base: number; readonly first: number } // MA-041 Rasklapanje (Legs): 20 instead of 10 when the explorer goes first this Round
  | { readonly kind: "onRevealDamageMostDecorations"; readonly amount: number } // MA-047 Ustanak (Rocket): Damage to the Character with the most Decorations
  | { readonly kind: "onNotDefeatedDamageToNonExploring"; readonly amount: number } // MA-049 Ustanak (Rocket Launcher): Damage to each non-Exploring Character
  | { readonly kind: "plusHpAndDamagePerAttachedNamed"; readonly nameIncludes: string; readonly amount: number; readonly divisor?: number } // MA-016 / MA-070: +N HP and Damage per `divisor` attached Infected whose name contains the text
  | { readonly kind: "onRevealPlusAttackIfLastPlayer"; readonly amount: number } // MA-042 Rasklapanje (Body): +N Damage when its explorer goes last this Round
  | { readonly kind: "onRevealNextPlayerNoActionCards" } // MA-019 / MA-027: the next Player cannot play Action cards next turn
  | { readonly kind: "onRevealRandomPlayerDiscardsHandCard" } // MA-034: a random Player discards a card from their Hand
  | { readonly kind: "onRevealEachPlayerPassesHandCardRight" } // MA-058: each Player passes a card to the Player on their right
  | { readonly kind: "onRevealAllPlayersGainKnife"; readonly cardId: string } // MA-066: every Player Gains 1 Knife Weapon
  | { readonly kind: "onRevealAllPlayersGainLowestCostWeapon" } // MA-071: every Player Gains the cheapest Weapon in the Resource Area
  | { readonly kind: "onRevealRemoveRandomWeaponPileTop" } // MA-020 / MA-049: remove the top card of a random Weapon Resource pile from the game
  | { readonly kind: "onNotDefeatedGainKnife"; readonly cardId: string } // MA-055: when not Defeated, Gain 1 Knife Weapon
  | { readonly kind: "onRevealZeroDamageHighestDamageWeapon" } // MA-037CM: lower the Damage of 1 used Weapon to 0 this turn
  | { readonly kind: "onNotDefeatedRandomPlayerNoWeaponCards" } // MA-048 Ustanak (Cage): a random Player cannot play Weapon cards next turn; trashing an ASSIST card prevents it
  | { readonly kind: "onRevealRemoveCarlaSporesShuffleIntoMansion" } // MA-082: remove every "Carla Spore" attached to a Character and shuffle them into the Mansion
| { readonly kind: "onRevealRandomTurnOrderNextRound" } // MA-006: the next Round plays in a random seat order
| { readonly kind: "onNotDefeatedTrashMansionTop"; readonly amount: number } // MA-050: remove the top N cards of the Mansion
  // --- Back For More infected effects with no earlier engine analogue ---
  | { readonly kind: "onNotDefeatedDamageToAllCharacters"; readonly amount: number } // MA-012/017/064/074/077/081: Damage every Character
  | { readonly kind: "onNotDefeatedDamageToLowestHealth"; readonly amount: number } // MA-030JM/063: Damage the Character with the lowest Health
  | { readonly kind: "onNotDefeatedDamagePerActionInPlayArea"; readonly amount: number } // MA-028JM: N Damage per Action in the explorer's Play Area
  | { readonly kind: "onNotDefeatedTrashUsedWeapon" } // MA-046 Ustanak (Drill): Trash 1 Weapon in the explorer's Play Area
  | { readonly kind: "onNotDefeatedReturnAttachedHandsToBottom" } // MA-043 Rasklapanje: put 1 attached "Rasklapanje (Hands)" on the Mansion bottom
  | { readonly kind: "onNotDefeatedAllPlayersActionsCap"; readonly cap: number } // MA-024JM: each Player uses at most N Actions next turn
  | { readonly kind: "onDefeatGainKeyItem" } // MA-009/061: Gain 1 "Key Item" from outside the Game
  | { readonly kind: "onDefeatShuffleResourcePile" } // MA-010: shuffle a Resource Pile

export type ItemEffect =
  | { readonly kind: "healFixed20OrTrashWithSecondFor60" }                   // Green Herb
  | { readonly kind: "healToFull" }                                          // First Aid Spray
  | { readonly kind: "healSelfAndPartnerToFull" }                            // Red Herb IT-004
  | { readonly kind: "plusMaxHp"; readonly amount: number }                  // Yellow Herb (Mansion only): +amount max HP
  | { readonly kind: "attachThenRemoveForCardsAndGold"; readonly cards: number; readonly gold: number } // Treasure Map
  | { readonly kind: "gainGoldAndBuyThenRemove"; readonly gold: number; readonly buys: number; readonly cards?: number; readonly explores?: number } // Hidden Treasure / old Item Crate
  | { readonly kind: "itemCrateD6"; readonly prizes: readonly [string, string, string, string, string]; readonly snakeCardId: string } // BFMM-001 Item Crate (D6 table)

  // --- Outbreak items (MA-054o..MA-055o) ---
  | { readonly kind: "attachAndPreventDamageByMovingToMansionBottom" } // MA-054o Kevlar Jacket
  | { readonly kind: "antivirusReduceInfectionOrRemove"; readonly threshold: number; readonly amount: number } // MA-055o Antivirus
  // --- Unofficial Expansion (EX-007 Blue Herb) ---
  | { readonly kind: "returnToMarketAndRemoveCounters" } // EX-007: return this card to its own market pile; remove all Poison counters from your Characters
  | { readonly kind: "gainWeaponFromMarket"; readonly costLimit: number } // Antique Coin IT-000: gain one weapon from the Resource Area with cost <= Antique Coin's cost
  // --- Custom item CIT-001 Storage Box ---
  | { readonly kind: "storageBox" } // CIT-001: move any number of hand cards into the shared storage deck, shuffle it, then allow drawing from it next turn; may add a Rocket Launcher when the deck is large enough
  // --- Custom item CIT-003 Enhanced Ammo ---
  | { readonly kind: "doubleWeaponDamageThisTurn" } // CIT-003: choose one Weapon you have; it deals double Damage this turn (adds its printed Damage again via weaponDamageBonusById)

export type ActionEffect =
  | { readonly kind: "allWeaponsPlusDamageThisTurn"; readonly amount: number } // Deadly Aim: +10 to EACH Weapon used this turn
  | { readonly kind: "characterPlusDamageThisTurn"; readonly amount: number } // Melee (ac-046): flat +10 Damage this turn
  | { readonly kind: "recoverWeaponFromDiscardToHand" }                      // Reload (choice via Prompt)
  | { readonly kind: "moveHandCardToTopOfInventory" }                        // Umbrella Corp (choice via Prompt)
  | { readonly kind: "trashHandCard" }                                       // Ominous Battle (choice via Prompt)
  | { readonly kind: "negateWeaponCost40OrLessFromHand" }                    // Struggle for Survival (reactive)
  | { readonly kind: "lookAtMansionTop"; readonly count: number }           // Mansion Foyer style peek (Prompt ordering)
  | { readonly kind: "trashFromHandAtTurnStartPeekMansionTop" }   // CV-001 Cover-up: may trash from hand at any turn start to peek the Mansion top and move it to the bottom
  | { readonly kind: "trashUpToTwoFromDiscard" }                             // Shattered Memories (multi-choice)
  | { readonly kind: "upgradeAmmoBy30Gold" }                                 // Item Management: trash 1 Ammo from hand, gain one worth 30 Gold more
  | { readonly kind: "stealRevealedWeaponsFromOpponentsTopCards" }          // Master of Unlocking
  | { readonly kind: "prl412RevealAndAutoDefeatOrShuffle" } // P.R.L. 412
  // Nightmare action card stubs (NIGHTMARE_ACTION_EFFECTS.md)
  | { readonly kind: "gainAmmo"; readonly amount: number }
  | { readonly kind: "onExploreWeaponDamagePerDiscardCard"; readonly amount: number }
  | { readonly kind: "gainGoldAndAmmoPerInventoryCard"; readonly gold: number; readonly ammo: number }
  | { readonly kind: "discardInventoryUntilWeaponToHand" }
  | { readonly kind: "lookAtTopInventory"; readonly count: number }
  | { readonly kind: "trashOneOfLooked" }
  | { readonly kind: "returnRestTopOrBottomInAnyOrder" }
  | { readonly kind: "drawCardsPerInventoryDivisor"; readonly divisor: number }
  | { readonly kind: "gainCards"; readonly count: number }
  | { readonly kind: "discardInventory" }
  | { readonly kind: "chooseOtherPlayerRevealHand" }
  | { readonly kind: "chooseActionCardCostAtMost"; readonly maxCost: number }
  | { readonly kind: "discardChosen" }
  | { readonly kind: "copyBonusesAndEffectsTwice" }
  | { readonly kind: "gainActions"; readonly count: number }
  | { readonly kind: "gainAction"; readonly amount: number }
  | { readonly kind: "moveCardsFromDiscardToTopInventory"; readonly count: number; readonly owner: string }
  | { readonly kind: "damageCharacter"; readonly amount: number }
  | { readonly kind: "unlimitedActionsThisTurn" }
  | { readonly kind: "damagePerAdditionalAction"; readonly amount: number }
  | { readonly kind: "attachToCharacter" }
  /** CAC-010 Onslaught: attach, then at the start of the turn apply this
   *  card's bonus icons, deal +amount Damage this turn, then discard. */
  | { readonly kind: "attachToCharacterAndBeginTurnBonus"; readonly amount: number }
  /** CAC-005 Combat Medic: the first time you Gain a card this turn, you
   *  may Heal a Character by `amount`. */
  | { readonly kind: "healOnFirstGainThisTurn"; readonly amount: number }
  /** CAC-001 Can't Let Go: trash up to `max` from hand or discard; if the
   *  discard is empty afterwards, trash this card and gain `draw` cards. */
  | { readonly kind: "trashUpToFromHandOrDiscard"; readonly max: number; readonly draw: number }
  /** CAC-008 Gather Intel: +amount Damage per `per` Infected attached. */
  | { readonly kind: "weaponDamagePerAttachedInfected"; readonly amount: number; readonly per: number }
  /** CAC-009 Welcome to the Club: flat +amount, or +highAmount while
   *  battling an Infected with at least `hpThreshold` Health. */
  | { readonly kind: "allWeaponsDamageThisTurn"; readonly amount: number; readonly highAmount?: number; readonly hpThreshold?: number }
  /** CAC-004 Resupply: the next Item gained this turn goes to Hand. */
  | { readonly kind: "nextItemGoesToHand" }
  | { readonly kind: "beginTurnTrashIfHealthAtMost"; readonly threshold: number }
  | { readonly kind: "elseDamageAndDraw"; readonly damage: number; readonly cards: number }
  | { readonly kind: "powerOfTVirus" } // AC-023
  | { readonly kind: "iHaveThis" } // AC-024
  | { readonly kind: "weskersSecret" } // AC-025
  | { readonly kind: "injection" } // AC-026
  | { readonly kind: "byAnyMeansNecessary" } // AC-027
  | { readonly kind: "higherPriorities" } // AC-028
  | { readonly kind: "returnedFavor" } // AC-030
  | { readonly kind: "partingWays" } // AC-029
  | { readonly kind: "gatheringDarkness" } // AC-031
  | { readonly kind: "gainedCardsGoToHand" } // AC-021 Gathering Forces: gains route to hand this turn
  // --- Outbreak infection cards (IN-001..IN-007) ---
  | { readonly kind: "infectionActionsNextTurn"; readonly actions: number } // IN-001 Claw
  | { readonly kind: "virulentFrenzy" } // IN-002
  | { readonly kind: "bileVomit" } // IN-003
  | { readonly kind: "sloughArmor"; readonly amount: number } // IN-004 (reactive)
  | { readonly kind: "drag" } // IN-005
  | { readonly kind: "devour"; readonly heal: number } // IN-006
  | { readonly kind: "infectionIncrease"; readonly amount: number } // IN-007
  // --- Mercenaries actions (AC-042..AC-051) ---
  | { readonly kind: "reactiveFightOrFlight" } // AC-042: on reveal, trash from hand to move the Infected to the Mansion bottom
  | { readonly kind: "choosePlayerDiscardWeaponForDamage" } // AC-043 The Mercenaries
  | { readonly kind: "discardTwoThenTrashOneFromHand" } // AC-044 Boundless Battlefield
  | { readonly kind: "choosePlayerForCoupDeGrace"; readonly perXp: number; readonly maxAmount: number } // AC-045 Coup de Grâce
  | { readonly kind: "choosePlayerForBackstab" } // AC-048 Backstab
  | { readonly kind: "trashTwoFromHandForGoldIfSameType"; readonly amount: number } // AC-047 Anticipation
  | { readonly kind: "moveHandToInventoryBottomAndDraw" } // AC-049 Battle Hardened
  | { readonly kind: "removeXpForCard" } // AC-049 Battle Hardened (optional second half)
  | { readonly kind: "reactiveResuscitate" } // AC-050: on lethal damage, trash to set the Character's Health to 10
  | { readonly kind: "discardInventoryUntilWeaponForDamage"; readonly amount: number } // AC-051 Tear Gas
  // --- Custom actions ---
  | { readonly kind: "storyModeBossShuffleToTop10" } // AH-001 Abandon All Hope: during this turn, if Boss revealed & not defeated, can shuffle to top 10
  | { readonly kind: "attachAndRestrictWeapons"; readonly maxNonMelee: number } // CQ-001 Close Quarters Combat: attach, restrict non-Melee/Knife weapons, +1 card on Melee/Knife play, discard at turn start
  | { readonly kind: "lookAtMansionTop3AndReorder" } // AC-003 The Ecliptic Express: look at top 3 mansion, reorder, must explore
  | { readonly kind: "rollD6ForDamageEffect" } // AC-003 Unknown Odds: roll d6 for damage/heal effect
  | { readonly kind: "otherPlayersDrawCard" } // AC-003 Member of S.T.A.R.S: every other player draws +1 card
  | { readonly kind: "martialArtsChoice" } // AC-000 Martial Arts: choose +10 damage to Knife/Melee this turn OR attach for double damage at turn start
  | { readonly kind: "tacticalAdvanceChooseType" } // AC-003 Tactical Advance: choose weapon type for +5 damage (+10 for Melee/Knife)
  | { readonly kind: "mysteriousFindRoll" } // AC-003 Mysterious Find: roll d6 for cards/ammo/gold
  // --- Fan "JP 2025" action set (CAC-003..) ---
  | { readonly kind: "choosePlayerDrawCard" } // CAC-014 Global Battle: another player gets +1 card (Prompt)
  | { readonly kind: "weaponsGainedGoToPlayArea" } // CAC-015 This Shit Ends Now!: gains route to the Play Area; first gets +10 Damage
  | { readonly kind: "discardSelfFromPlayForWeaponFromDiscard" } // CAC-016 Take Them Down!: discard this Action from the Play Area -> move 1 Weapon from Discard to Hand
  | { readonly kind: "endOfTurnPeekAndGiveHand" } // CAC-013 From Bad to Worse: at end of turn, look at another Player's Hand, they Discard 1, this card goes into their Hand
  | { readonly kind: "trashHandAndDiscardForMarketCard" } // CAC-003 Change of Outfit: trash 1 from hand + 1 from discard, gain a Resource Area card up to the combined cost
  // --- B4M actions still needing bespoke handling ---
  | { readonly kind: "trashHandThenOptionalShufflePile" } // AC-002 Fateful Encounter: trash 1 from hand, then may shuffle a Resource Pile
  | { readonly kind: "trashHandGainActionIfCostAboveZero" } // AC-007 Destroy The Evidence: trash 1 from hand; +1 Action if it cost more than 0
  | { readonly kind: "gainActionAndExploreMustUseAll" } // AC-011 High-Speed Chase: +1 Action and +1 Explore, then must use all Explores
  | { readonly kind: "moveOtherPlayerDiscardToInventoryTop" } // AC-012 Pursue And Evade: move 1 card from another Player's discard to the top of their Inventory (once per turn)
  | { readonly kind: "hunnigansResearch" } // AC-006 Hunnigan's Research: 3-way choice (peek Inventory / end-of-turn Mansion peek / shuffle a pile)

/**
 * Fan "Locations" line effects.
 *
 * Three card kinds share these:
 *  - GLOBAL: `reveal` fires for everyone when the card is revealed; `score`
 *    feeds the end-game ranking; `ongoing` is always active while revealed.
 *  - 1X: `once` fires on each paid use (a Buy + gold, repeatable while gold and
 *    Buys last, unless `oncePerTurn`).
 *  - INVEST: `ongoing` is active while the seat has at least one cube; the
 *    effect may declare `cubes` to require a deeper investment.
 */
export type LocationEffect =
  // --- reveal ---
  | { readonly kind: 'revealGainHealth'; readonly amount: number }
  | { readonly kind: 'revealTurnTopMansionCardFaceUp' }
  | { readonly kind: 'revealEachOtherPlayerRevealsHandAndDiscard' }
  | { readonly kind: 'revealEachOtherPlayerMayDrawAndGainXp' }
  | { readonly kind: 'revealLoseHealth'; readonly amount: number }
  /** Lounge: the revealing seat's top attached Infected and all its counters
   *  leave play (removed from the game). */
  | { readonly kind: 'revealRemoveInfectionAndCounters' }
  /** Mirror Corridor: Infected revealed THIS turn get −amount Health, min 5. */
  | { readonly kind: 'revealInfectedHpReductionThisTurn'; readonly amount: number; readonly min: number }
  /** Terrace: every living player may take one item from the Resource Area. */
  | { readonly kind: 'revealEachPlayerMayGainItem' }
  /** Tiger Statue Room: every living player may discard a card for 1 XP. */
  | { readonly kind: 'revealEachPlayerMayDiscardForXp'; readonly xp: number }
  /** Trevor's Tomb: every living player may pay XP to remove one of their own infections. */
  | { readonly kind: 'revealEachPlayerMayPayXpToRemoveInfection'; readonly xp: number }
  /** Attic Landing: Infected revealed this turn get +amount Health. */
  | { readonly kind: 'revealInfectedHpBonusThisTurn'; readonly amount: number }
  /** Attic Landing: Infected revealed this turn get +amount Health. */
  | { readonly kind: 'revealInfectedHpBonusThisTurn'; readonly amount: number }
  // --- ongoing / investment ---
  | { readonly kind: 'ongoingGainHealthOnReveal'; readonly amount: number }
  | { readonly kind: 'ongoingTrashOnSecondCardGain' }
  /** Lord Spencer's Study: the investor gains 1 XP whenever they trash a card. */
  | { readonly kind: 'ongoingGainXpOnTrash'; readonly amount: number }
  /** Terrace: the first action card the investor gains from a market pile each
   *  turn may be played straight away (spends 1 Action). */
  | { readonly kind: 'ongoingFreePlayFirstActionGained' }
  /** Tiger Statue Room: cards cost `amount` less gold on the investor's turn. */
  | { readonly kind: 'ongoingBuyCostReduction'; readonly amount: number }
  | { readonly kind: 'ongoingRepeatFirstActionPlayed' }
  | { readonly kind: 'ongoingDrawAtTurnEnd'; readonly count: number; /** GLOBAL cards: 'revealer' limits this to the seat that revealed it. */
    readonly scope?: 'all' | 'revealer' }
  // --- 1X (paid use) ---
  | { readonly kind: 'onexGainAmmoAndDamagePerCardGained'; readonly ammo: number; readonly damage: number }
  /** Underground Passage: this 1X is the trash-and-upgrade chain. */
  | { readonly kind: 'passageUpgrade' }
  /** Armor Room: look through the discard, take one ammo + one action + one
   *  weapon onto the TOP of the Inventory, and gain `xp` XP. */
  | { readonly kind: 'onexLookThroughDiscard'; readonly xp: number }
  /** Attic Landing: +1 Buy and gain a `ammo` ammo card. */
  | { readonly kind: 'onexGainBuyAndAmmo'; readonly ammo: number }
  /** Attic: trash an action from hand, gain an action costing up to `maxCost`. */
  | { readonly kind: 'atticUpgrade'; readonly maxCost: number }
  /** Art Supply Room: after this turn, fold Inventory + discard into hand,
   *  trash up to `trash` cards, shuffle the hand into the Inventory, draw `draw`. */
  | { readonly kind: 'postTurnCleanup'; readonly trash: number; readonly draw: number }
  /** Bar: this 1X puts an XP token on a Resource Area pile. */
  | { readonly kind: 'onexAddXpTokenToPile' }
  /** Bedroom: the revealing seat may not reveal Mansion cards this turn. */
  | { readonly kind: 'revealBlockMansionRevealThisTurn' }
  /** Bedroom: gain `ammoCount` Ammo x`ammo` cards, then choose a card up to `maxCost`. */
  | { readonly kind: 'onexGainAmmoAndChooseCard'; readonly ammo: number; readonly ammoCount: number; readonly maxCost: number }
  /** Corridor: if Inventory + discard empty, gain 3 Ammo x30 OR draw 2 skills keep 1. */
  | { readonly kind: 'onexCorridor' }
  /** Costume Room: gain 2 infections, +1 XP / +10 ammo per infection gained this turn, +1 explore. */
  | { readonly kind: 'onexCostumeRoom' }
  /** Courtyard: reveal top 2 of a chosen mansion deck, auto-defeat Infected, choose events. */
  | { readonly kind: 'onexCourtyard' }
  /** Dining Hall: using this 1X takes all the XP stored on the card. */
  | { readonly kind: 'onexDiningHallTakeXp' }
  /** Parlor: after a buy that gained a card, may pay `gold` to gain a random skill. */
  | { readonly kind: 'ongoingParlorSkillOnBuy'; readonly gold: number }
  /** Passage to the Shed: when you trash a card, may spend `xp` to trash a hand/discard card. */
  | { readonly kind: 'ongoingXpTrashOnTrash'; readonly xp: number }
  /** Pillar Corridor: when you shuffle, may pick one of the shuffled cards to go on top. */
  | { readonly kind: 'ongoingPickTopOnShuffle' }
  /** Reading Room: may forfeit a buy to look at the top of the Mansion deck. */
  | { readonly kind: 'ongoingBuyForMansionPeek' }
  /** Mural Corridor: turn start +1 draw per cube, then stow that many hand cards onto the Inventory top. */
  | { readonly kind: 'ongoingMuralDrawAndStow' }
  /** On Reveal: the revealing player gains `amount` Infection. */
  | { readonly kind: 'revealGainInfection'; readonly amount: number }
  // --- Fan Locations batch 11 (loc-046..048, from Manny's scans 2026-11-20) ---
  | { readonly kind: 'onexGainInfectionThenTrash' } // loc-046 Birdcage Corridor 1X use: gain an infection; if you do, trash a hand card
  | { readonly kind: 'onexFirstExploreDamagePer10Cost'; readonly per10: number } // loc-046: +per10 damage per 10 of the location cost, first explore this turn
  | { readonly kind: 'onexGainHealthOrRemoveInfection'; readonly health: number } // loc-047 Boiler Storage Area 1X use
  | { readonly kind: 'onexCemeteryCosts'; readonly hp: number; readonly ammo: number } // loc-048 Cemetery 1X use
  | { readonly kind: 'revealEachOtherPlayerMayGainActionAtMost'; readonly maxCost: number } // loc-047 reveal
  | { readonly kind: 'revealInventoryTopPeek' } // loc-048 reveal
  /** On Reveal: every OTHER player gains `amount` Infection. */
  | { readonly kind: 'revealEachOtherPlayerGainsInfection'; readonly amount: number }
  /** Statue Corridor: gold-icon action cards cost no actions to play. */
  | { readonly kind: 'ongoingFreeGoldActions' }
  /** Storeroom: remove a cube to reorder a weapon pile's top before buying. */
  | { readonly kind: 'ongoingStoreroomRearrange' }
  /** Storeroom: an extra turn after the game ends while invested. */
  | { readonly kind: 'ongoingStoreroomFinalTurn' }
  /** Researcher's Private Room: turn start choose +1 buy or +1 explore. */
  | { readonly kind: 'ongoingTurnStartBuyOrExplore' }
  /** Shed: turn start discard ammo x10 to draw, spend 1 XP to repeat once. */
  | { readonly kind: 'ongoingShedAmmoDraw' }
  /** Small Dining Room: turn start may discard a card for `xp` XP. */
  | { readonly kind: 'ongoingTurnStartDiscardForXp'; readonly xp: number }
  /** Stairway: on gaining an action card, spend 1 XP to reveal + free-invest a room. */
  | { readonly kind: 'ongoingStairwayOnActionGain' }
  /** On Reveal: the revealing player loses `amount` XP. */
  | { readonly kind: 'revealLoseXp'; readonly amount: number }
  /** On Reveal: every OTHER player loses `amount` XP. */
  | { readonly kind: 'revealEachOtherPlayerLosesXp'; readonly amount: number }
  /** Tea Room: turn start once remove 1 cube to draw 2, or 2 cubes for a skill. */
  | { readonly kind: 'ongoingTeaRoomTurnStart' }
  /** Stuffed Deer Room: turn start reveal top Inventory; if action, play free. */
  | { readonly kind: 'ongoingStuffedDeerTurnStart' }
  /** Suspended Ceiling Room: when another player defeats an Infected, draw 1. */
  | { readonly kind: 'ongoingDrawOnOtherDefeat' }
  /** Taxidermy Room: turn start +`amount` Action. */
  | { readonly kind: 'ongoingTurnStartPlusAction'; readonly amount: number }
  /** On Reveal: every living player gains `amount` Gold. */
  | { readonly kind: 'revealGainGold'; readonly amount: number }
  /** On Reveal: the revealer cannot lose more than `cap` health this turn. */
  | { readonly kind: 'revealHealthLossCapThisTurn'; readonly cap: number }
  /** On Reveal: the revealer cannot play more action cards this turn. */
  | { readonly kind: 'revealBlockActionPlaysThisTurn' }
  /** Garden: post-buy with 30+ gold left, spend 1 XP to give/remove an Infection. */
  | { readonly kind: 'ongoingGardenOnBuy' }
  /** Greenhouse: forfeit a buy + spend 1 card XP for +20 first-explore damage. */
  | { readonly kind: 'ongoingGreenhouseForfeit' }
  /** Helipad Lookout: on defeat spend 1 card XP for +30 gold or a skill+infection. */
  | { readonly kind: 'ongoingHelipadOnDefeat' }
  /** Exhibition Room: buying an action/weapon moves its pile XP to this card. */
  | { readonly kind: 'ongoingExhibitionBuyMoveXp' }
  /** Exhibition Room: taking >20 explore damage takes all this card's XP. */
  | { readonly kind: 'ongoingExhibitionDamageTakeXp' }
  /** On Reveal: every OTHER player may discard their hand and draw `draw`. */
  | { readonly kind: 'revealEachOtherPlayerMayDiscardAndDraw'; readonly draw: number }
  /** Elevator Room: once a turn, discard an action for 1 card XP + 20 gold + 20 ammo. */
  | { readonly kind: 'ongoingElevatorDiscard' }
  /** Entrance Hall: buying a weapon of a type used this turn gains 1 card XP. */
  | { readonly kind: 'ongoingEntranceHallWeaponBuy' }
  /** Dining Hall: when anyone gains an ammo, move 1 XP from its pile to this card. */
  | { readonly kind: 'ongoingDiningHallAmmoGain' }
  /** Costume Room On Reveal: you may trash a discard card; if you do, others may too. */
  | { readonly kind: 'revealCostumeRoomTrash' };

/** "When scoring" effects: converted into Decorations at game end. */
export type LocationScoreEffect =
  | { readonly kind: 'scorePerAmmoSet'; readonly perSet: number }
  | { readonly kind: 'scorePerWeaponTypeMajority'; readonly perType: number }
  | { readonly kind: 'scorePerXp'; readonly perXp: number }
  | { readonly kind: 'scorePerDistinctInventoryName'; readonly perName: number }
  | { readonly kind: 'scorePerDuplicateActionName'; readonly perName: number }
  | { readonly kind: 'scorePerActionCard'; readonly perCard: number }
  /** Firearms Room: -1 decoration per ammo card other than 10 ammo. */
  | { readonly kind: 'scorePenaltyPerNon10Ammo'; readonly perCard: number }
  /** Hidden Library: +decorations if 4 knives OR 4 pistols OR 10 ammo-x10 cards. */
  | { readonly kind: 'scoreHiddenLibrary'; readonly decorations: number }
  | { readonly kind: 'scoreLowHpInfectedWorth'; readonly hpThreshold: number; readonly decorations: number }
  /** Lounge: per card the seat holds that came from a now-empty supply pile. */
  | { readonly kind: 'scorePerCardFromEmptyPile'; readonly perCard: number }
  /** Mansion Bathroom: per copy of the 2nd most common weapon card name held. */
  | { readonly kind: 'scorePerCopyOfSecondMostCommonWeapon'; readonly perCopy: number }
  /** Materials Room: −1 per Inventory card beyond `freeCards` (a penalty). */
  | { readonly kind: 'scorePenaltyPerInventoryOver'; readonly freeCards: number; readonly perCard: number }
  /** Mirror Corridor: −1 per Inventory card the seat holds exactly one copy of. */
  | { readonly kind: 'scorePenaltyPerSingletonInInventory'; readonly perCard: number };

/** "Setup" effects: applied when the Location enters play (revealed, or dealt
 *  face-up in Usher mode). They seed XP pools, not On Reveal triggers. */
export type LocationSetupEffect =
  /** Greenhouse / Helipad Lookout: add `perPlayer` XP per player to this card. */
  | { readonly kind: 'setupAddXpPerPlayer'; readonly perPlayer: number }
  /** Exhibition Room: put 1 XP token on every action and weapon supply pile. */
  | { readonly kind: 'setupXpOnActionWeaponPiles' }
  /** Dining Hall: put `perPile` XP tokens on every ammunition supply pile. */
  | { readonly kind: 'setupXpOnAmmoPiles'; readonly perPile: number };

export type TokenEffect =
  | { readonly kind: "gainWeaponAndTrashToken"; readonly weaponCardId: string } // Rocket Launcher Case -> we-008, Gatling Gun Case -> we-007
  // --- Unofficial Expansion (EX-001/003/004) ---
  | { readonly kind: "gainCardAndRemoveToken"; readonly cardId: string } // EX-001 -> ex-002, EX-004 -> ex-005
  | { readonly kind: "gainAnyWeaponAndRemoveToken" }; // EX-003: choose any weapon from the Resource Area

/** Ammunition card effects (Mercenaries AM-005..AM-007). The basic ammo bonus
 *  icons still fire on PLAY (`bonuses`); these are the extra printed abilities. */
export type AmmoEffect =
  /** AM-005: "When you Trash this card, you get +10 Gold during this turn." */
  | { readonly kind: "gainGoldWhenTrashed"; readonly amount: number }
  /** AM-006: "When you Defeat an Infected, if this Ammunition is in your Play
   *  Area, you can Trash it and gain 1 'Ammo x30'. This type of effect can only
   *  be applied once during your turn." */
  | { readonly kind: "onDefeatTrashForAmmoX30" }
  /** AM-007: "At the end of your turn, if this card is in your Play Area and
   *  you did not Explore during this turn, you can move this Ammunition to the
   *  top of your Inventory." */
  | { readonly kind: "recycleToInventoryTopAtTurnEndIfDidNotExplore" };

/** Unofficial Expansion counters — cards kept in the shared board supply and
 *  attached to a Character (Poison). Max one of each counter per Character. */
export type CounterEffect =
  | { readonly kind: "damageAtTurnStart"; readonly amount: number }; // EX-009 Poison: 5 damage at the start of the attached Character's turns

/** Mansion attachment event effects — ongoing rules applied while the card
 *  is attached to the mansion. Trigger points are handled by the engine. */
export type AttachmentEffect =
  | { readonly kind: "trashTopInventoryAtTurnEnd"; readonly count: number; readonly removeAfter: number } // Rampage: trash top inventory card at end of each player's turn; remove after N trashes
  | { readonly kind: "plusDamageForWeaponTag"; readonly tag: WeaponTag; readonly amount: number } // Close Combat: Knife +10, Melee +5
  | { readonly kind: "mustExploreIfAble" } // Close Combat: all players must Explore if able
  | { readonly kind: "healAndAmmoAtTurnStart"; readonly heal: number; readonly ammo: number } // Save Room: heal 10, +10 ammo at turn start
  | { readonly kind: "freePistolTrashAtEnd" } // Low on Ammo: pistols cost 0 ammo but are trashed at end of turn
  | { readonly kind: "reduceAmmoBonus"; readonly amount: number } // Low on Ammo: ammunition cards grant N less ammo
  | { readonly kind: "trashDiscardOnInfectedDefeat" } // Ecliptic Express: when defeating an infected, may trash a discard card
  | { readonly kind: "plusExploreAndMustExploreOrDamage"; readonly explores: number; readonly damage: number } // Infected Horde: +N explore, must explore or take N damage
  | { readonly kind: "actionsCapAndRemoveOnDowned"; readonly actions: number } // Final Action: cap actions at N, remove when character loses all health
  | { readonly kind: "plusHpForLowHpInfected"; readonly hpThreshold: number; readonly bonus: number } // Virus Mutates: infected with <=N hp get +bonus hp
  | { readonly kind: "bonusXpPerExplore"; readonly amount: number } // Virus Mutates: players gain N extra XP for exploring
  | { readonly kind: "shotgunTwicePerTurn" } // The Maze: shotgun weapons can be used twice per turn
  | { readonly kind: "damagePenaltyForMultipleActions"; readonly actions: number; readonly penalty: number } // The Maze: if play area has >N actions, weapons get -penalty damage
  | { readonly kind: "survivalHorrorDieRoll" } // Survival Horror: before exploring, roll d6 and apply result
  | { readonly kind: "shortSupplysHealPrevention" } // Short Supplys: prevent half healing (rounded down), deal that much extra damage
;

/**
 * Mercenaries Skill System effects. A Skill is active once the XP on it reaches
 * its `skillXp`; effects with "can" in the card text are MANUAL (once per turn),
 * the rest are passive/triggered. The engine switches on these kinds.
 */
export type SkillEffect =
  | { readonly kind: "extensionAmmoAtTurnStart"; readonly infectedAttached: number; readonly decorations: number; readonly amount: number } // SK-001
  | { readonly kind: "extensionDamageAndHealAtTurnStart"; readonly infectedAttached: number; readonly decorations: number; readonly damage: number; readonly heal: number } // SK-002
  | { readonly kind: "extensionExploreAtTurnStart"; readonly infectedAttached: number; readonly decorations: number } // SK-003
  | { readonly kind: "healAmountBonus"; readonly amount: number } // SK-004
  | { readonly kind: "healTrashFromDiscard" } // SK-005
  | { readonly kind: "healAtTurnStartOrElseExplore"; readonly heal: number } // SK-006
  | { readonly kind: "lethalDamageReplacement"; readonly amount: number } // SK-007
  | { readonly kind: "negateDamageRemoveXp" } // SK-008 (manual)
  | { readonly kind: "copyActivatedSkills" } // SK-009
  | { readonly kind: "negateInfectedEffectRemoveXp" } // SK-010 (manual/reactive)
  | { readonly kind: "damageReduction"; readonly amount: number } // SK-011
  | { readonly kind: "redirectInfectedEffectRemoveXp" } // SK-012 (manual/reactive)
  | { readonly kind: "selfDamageForCardsAndAction"; readonly damage: number; readonly cards: number; readonly actions: number } // SK-013 (manual)
  | { readonly kind: "selfDamageForTrashDiscard"; readonly damage: number; readonly count: number } // SK-014 (manual)
  | { readonly kind: "exploreBonusDamagePerCharacterDamage" } // SK-015 (manual, explore)
  | { readonly kind: "trashAmmoForAmmo"; readonly maxCost: number } // SK-016 (manual)
  | { readonly kind: "turnStartGoldAndAmmo"; readonly gold: number; readonly ammo: number } // SK-017
  | { readonly kind: "movePlayAreaWeaponToInventoryTop" } // SK-018 (manual)
  | { readonly kind: "nameWeaponTypeAmmoDiscount"; readonly amount: number } // SK-019 (manual)
  | { readonly kind: "exploreAllWeaponsPlusDamage"; readonly amount: number } // SK-020
  | { readonly kind: "exploreDuplicateWeaponEffect" } // SK-021 (manual, explore)
  | { readonly kind: "giantKillingReduceDamage"; readonly hpThreshold: number } // SK-022
  | { readonly kind: "giantKillingPlusDamage"; readonly hpThreshold: number; readonly amount: number } // SK-023 (manual, explore)
  | { readonly kind: "giantKillingAllWeaponsPlusDamage"; readonly hpThreshold: number; readonly amount: number } // SK-024 (manual, explore)
  | { readonly kind: "xpOnDefeatHighDecoration"; readonly decorations: number } // SK-025
  | { readonly kind: "removeXpForTrashHand" } // SK-026 (manual)
  | { readonly kind: "removeXpForWeaponDamage"; readonly perXp: number } // SK-027 (manual, explore)
  | { readonly kind: "pistolAmmoDiscount"; readonly amount: number } // SK-028
  | { readonly kind: "revealPistolsForExplore"; readonly count: number } // SK-029 (manual, turn start)
  | { readonly kind: "explorePistolPlusDamage"; readonly amount: number } // SK-030
  | { readonly kind: "exploreExplosivePlusDamage"; readonly amount: number } // SK-034 Bomber LV.1: +amount to "Explosive" weapons on Explore
  | { readonly kind: "explosiveExtraUse"; readonly count: number } // SK-035 Bomber LV.2: "Explosive" weapons can be used `count` more time(s) before being Trashed
  | { readonly kind: "exploreExplosiveDamageToAllRevealed" }; // SK-036 Bomber LV.3: "Explosive" weapons deal damage to all Revealed Infected

export type CharacterAbility =
  | { readonly kind: "weaponPlusDamagePerInfectedFought"; readonly amount: number; readonly level: 1 | 2 } // Chris L1: +5 per Infected being fought
  | { readonly kind: "noHealingNoNonInfectedAttach"; readonly level: 1 | 2 }                              // Chris restriction
  | { readonly kind: "explosivesGoToDiscardInsteadOfTrash"; readonly level: 1 | 2 }                       // Jill L2
  /** Fan character (Leon, JP print): once per round, when another Player
   *  trashes a card, put that card into your Hand. */
  | { readonly kind: "takeTrashedCardFromOtherPlayerOncePerRound"; readonly level: 1 | 2 }
  | { readonly kind: "explosivesPlusDamage"; readonly amount: number; readonly level: 1 | 2 }             // Jill L1: +amount per Explosive weapon used
  | { readonly kind: "weaponTagPlusDamage"; readonly tag: WeaponTag; readonly amount: number; readonly level: 1 | 2 } // Barry L2 magnums +20 dmg, Krauser L2 knives +5 dmg
  | { readonly kind: "ammoReqReduction"; readonly tag: WeaponTag; readonly amount: number; readonly level: 1 | 2 }     // Leon L1 pistols -10 ammoReq, Sheva L2 rifles -20 ammoReq
  | { readonly kind: "ammunitionBonus"; readonly ammoAmount: number; readonly goldAmount: number; readonly level: 1 | 2 } // Claire: +10 Ammo (L1) / +10 Gold (L2) per Ammo card
  | { readonly kind: "exploreGoldBonus"; readonly amount: number; readonly level: 1 | 2 }                 // Wesker L1: +Gold that turn whenever he Explores
  | { readonly kind: "actionBonus"; readonly amount: number; readonly level: 1 | 2 }                       // Ada L2: buys -> actions, action cards worth more
  | { readonly kind: "trashEffectBonus"; readonly amount: number; readonly level: 1 | 2 }                  // Rebecca L2: trash actions/effects worth more
    | { readonly kind: "gainKnifeAtTurnStart"; readonly level: 1 | 2 }                                       // Krauser L1: at beginning of turn, may gain 1 Knife weapon
    | { readonly kind: "exchangeHandWithInventoryTop"; readonly level: 1 | 2 }                               // Sheva L1: exchange 1 hand card with top of Inventory
    | { readonly kind: "plusDamageThisTurn"; readonly amount: number; readonly level: 1 | 2 }                // Barry L1: one weapon +5 damage this turn (once per turn)
    | { readonly kind: "revealMansionTopNoEffect"; readonly level: 1 | 2 }                                   // Ada L1: peek the Mansion top without engaging
    | { readonly kind: "trashFromHandAtWill"; readonly level: 1 | 2 }                                        // Rebecca L2: trash a card from hand whenever you please
  | { readonly kind: "pistolsTwicePerTurn"; readonly level: 1 | 2 }                                          // Leon L2: pistol weapons can be used twice per turn
  | { readonly kind: "exchangeBuyForAction"; readonly level: 1 | 2 }                                         // Ada L2: exchange your Buy for an additional Action
  | { readonly kind: "forceExploreOtherPlayer"; readonly level: 1 | 2 }                                      // Wesker L2: choose a player; +1 Explore and must Explore next turn
  | { readonly kind: "trashRedirectToPlayerDiscard"; readonly level: 1 | 2 }                                 // Rebecca L1: cards you trash via effects may go to other players' discard piles
  | { readonly kind: "infectedDamageReduction"; readonly amount: number; readonly level: 1 | 2 }             // PR-001 Chris L1: Infected deal -amount damage to him
  | { readonly kind: "weaponDamageReduction"; readonly amount: number; readonly level: 1 | 2 }               // PR-001 Chris L2: Weapons deal -amount damage to him (dormant until PvP exists)
  | { readonly kind: "extraExploreAtTurnStart"; readonly level: 1 | 2 }                                      // PR-001 Chris L2: +1 Explore at the beginning of the turn
  | { readonly kind: "exploreDamagePerPlayerWithBigHand"; readonly amount: number; readonly threshold: number; readonly level: 1 | 2 }   // PR-009 Rebecca L2: +amount per player with >threshold cards in hand while exploring
  | { readonly kind: "revealHighHpInfectedBonusDamage"; readonly amount: number; readonly threshold: number; readonly level: 1 | 2 }   // CH-034 Chris Nightmare: +amount damage this turn when revealing infected with HP >= threshold
  | { readonly kind: "revealHandForDamageIfTwoTypes"; readonly amount: number; readonly level: 1 | 2 }       // PR-010 Hunk L1: reveal hand; if >=2 different types, +amount damage this turn
  | { readonly kind: "exploreBonusIfActionsInPlayArea"; readonly amount: number; readonly minActions: number; readonly level: 1 | 2 }     // PR-010 Hunk L2: +amount explore damage with >=minActions actions in play area
  | { readonly kind: "skipTurnForSuperNextTurn"; readonly level: 1 | 2 }                                     // PR-002 Jill: skip turn & discard hand -> next turn +5 cards/+1 Buy/Action/Explore
  | { readonly kind: "giveOneCardToPlayerThenMaybeAnother"; readonly level: 1 | 2 }                          // PR-009 Rebecca L1: another player +1 card; if so, a player +1 card
  | { readonly kind: "giveOneCardToPlayerThenMaybeAnother"; readonly level: 1 | 2 }                          // PR-009 Rebecca L1: another player +1 card; if so, a player +1 card
  | { readonly kind: "damageRedirectToPartner"; readonly level: 1 | 2 }                                 // HUNK (Alliance) L1: takes damage for partner and redirects it to them
    | { readonly kind: "singleWeaponLimiter"; readonly level: 1 | 2 }                                   // Jack L1: can't use >1 weapon while limitation is active
      | { readonly kind: "generic"; readonly level: 1 | 2 }                                                  // fallback: text-only ability, engine treats as no-op (v1)
  | { readonly kind: "optionalSelfDamageForDamageThisTurn"; readonly damage: number; readonly amount: number; readonly level: 1 | 2 } // Sergei L1
  | { readonly kind: "exploreOnInfectedDefeat"; readonly amount: number; readonly level: 1 | 2 }            // Sergei L2
  | { readonly kind: "optionalPlusOneCardWithDiscardCondition"; readonly level: 1 | 2 }                    // Luis Sera L1
  | { readonly kind: "onDefeatMoveDiscardToInventoryBottom"; readonly level: 1 | 2 }                      // Luis Sera L2
  | { readonly kind: "goldOnFirstHealThisTurn"; readonly amount: number; readonly level: 1 | 2 }         // Josh Stone L1
  | { readonly kind: "weaponFromDiscardToHandAtTurnStartIfMaxHp"; readonly level: 1 | 2 }               // Josh Stone L2
  | { readonly kind: "weaponBuyCostReduction"; readonly amount: number; readonly tag?: WeaponTag; readonly level: 1 | 2 } // Mikhail Victor L1, Billy L1 (tag-scoped): weapons cost amount less to buy
  | { readonly kind: "differentWeaponTypesDamageBonus"; readonly amount: number; readonly level: 1 | 2 }  // Mikhail Victor L2: while using weapons of different types, +amount damage
  | { readonly kind: "goldAtTurnStart"; readonly amount: number; readonly level: 1 | 2 }                      // Carlos Oliveira (Nightmare) L1: at turn start +amount gold
  | { readonly kind: "exploreOnBuyCardCostAtLeast"; readonly threshold: number; readonly amount: number; readonly level: 1 | 2 } // Carlos Oliveira (Nightmare) L2: on buy card cost >= threshold, +amount explore
  | { readonly kind: "trashCardFromDiscardOnInfectedDefeat"; readonly level: 1 | 2 } // Mysterious Mask (Nightmare) L1: on defeat infected, may trash a card from discard
  | { readonly kind: "discardActionCardFromHandForPlusTwoCards"; readonly level: 1 | 2 } // Mysterious Mask (Nightmare) L2: during turn, may discard one action card from hand for +2 cards
  | { readonly kind: "plusOneCardAtTurnStartIfSingleLowHpPlayer"; readonly hpThreshold: number; readonly level: 1 | 2 } // Albert Wesker (Nightmare) L1: at turn start, if only one other player's character has <=hpThreshold HP, may +1 card
  | { readonly kind: "choosePlayerToDiscardOneCardDuringTurn"; readonly level: 1 | 2 } // Albert Wesker (Nightmare) L2: during turn, may choose that player to discard one card
  | { readonly kind: "trashCardFromDiscardGainCardCostingUpTo20MoreOnInfectedDefeat"; readonly level: 1 | 2 } // Leon S. Kennedy (Nightmare) L1: on defeat infected, may trash card from discard then gain card costing up to 20 more
  | { readonly kind: "plusOneCardOnGainCard"; readonly level: 1 | 2 } // Leon S. Kennedy (Nightmare) L2: on gain card, +1 card
  | { readonly kind: "cardsOnDamageTakenDuringTurn"; readonly amount: number; readonly level: 1 | 2 } // Ada Wong (Nightmare) L1: during turn, if Ada takes damage, +amount cards
  | { readonly kind: "setHpToOnLethal"; readonly amount: number; readonly level: 1 | 2 } // Ada Wong (Nightmare) L2: when HP would be reduced to 0 or less, set to amount instead
  | { readonly kind: "discardCardToInventoryBottom"; readonly level: 1 | 2 } // Leon S. Kennedy (Alliance) L1: during turn, move one discard card to the bottom of the inventory
  | { readonly kind: "inventoryBottomToTop"; readonly level: 1 | 2 } // Leon S. Kennedy (Alliance) L2: during turn, move the bottom card of the inventory to the top
  | { readonly kind: "gainAmmoX10ForGold"; readonly amount: number; readonly level: 1 | 2 } // Billy Coen (Alliance) L1: during turn, gain one Ammo x10 and get +amount gold
  | { readonly kind: "discardToHandIfTenPlus"; readonly threshold: number; readonly level: 1 | 2 } // Billy Coen (Alliance) L2: during turn, if discard >= threshold, move one discard card to hand
  | { readonly kind: "plusDamagePerCardInHand"; readonly amount: number; readonly level: 1 | 2 } // Jack Krauser (Alliance) L2: +amount damage for every card in his hand
  | { readonly kind: "healAtTurnStart"; readonly amount: number; readonly level: 1 | 2 } // Steve Burnside (Alliance) L1: recover amount HP at the start of each turn
  | { readonly kind: "discardCardForHealAndDamage"; readonly cardId: string; readonly heal: number; readonly damage: number; readonly level: 1 | 2 } // Steve Burnside (Alliance) L2: discard the named card from hand -> heal and +damage this turn
  | { readonly kind: "singleWeaponAmmoDiscount"; readonly amount: number; readonly level: 1 | 2 } // Chris Redfield (Alliance) L1: -amount ammo requirement when using exactly one weapon
  | { readonly kind: "chosenWeaponTypeAmmoDiscount"; readonly amount: number; readonly level: 1 | 2 } // Chris Redfield (Alliance) L2: -amount ammo requirement for a chosen weapon type
  | { readonly kind: "partnerAttachedCountDamageBonus"; readonly amount: number; readonly threshold: number; readonly level: 1 | 2 } // Jill Valentine (Alliance) L1: +amount damage when exploring if her partner has <= threshold cards attached
  | { readonly kind: "offTurnFlashGrenadeLasPlagas"; readonly level: 1 | 2 } // Jill Valentine (Alliance) L2: on an opponent's Las Plagas reveal, may trash a Flash Grenade to defeat it
  | { readonly kind: "weaponCostCap"; readonly maxCost: number; readonly level: 1 | 2 } // Josh Stone (Alliance) L1: cannot use weapons costing maxCost or more
  | { readonly kind: "partnerAttachCapBonus"; readonly amount: number; readonly level: 1 | 2 } // Josh Stone (Alliance) L2: partner may attach amount extra cards
  | { readonly kind: "herbTrashDamageBonus"; readonly amount: number; readonly level: 1 | 2 } // Claire Redfield (Alliance) L1: +amount damage this turn when a Green/Red Herb is trashed
  | { readonly kind: "doubleDamageOnBothHerbs"; readonly level: 1 | 2 } // Claire Redfield (Alliance) L2: double all damage this turn when a Green and a Red Herb are both trashed
  | { readonly kind: "perfectExploreReward"; readonly level: 1 | 2 } // Carlos Oliveira (Alliance) L2: on a perfect explore (damage == health), take one discard card to hand
  // --- Custom character: Albert Wesker (AW-001) ---
  | { readonly kind: "drawOncePerTurnIfDamaged"; readonly level: 0 | 1 | 2 } // AW-001 Albert Wesker L0: once per turn, if HP < maxHP, draw +1 card
  | { readonly kind: "allDamageReduction"; readonly amount: number; readonly level: 1 | 2 } // AW-001 Albert Wesker L1: all damage received reduced by amount
  | { readonly kind: "exploreDamageIfHpAtMost"; readonly amount: number; readonly hpThreshold: number; readonly level: 1 | 2 } // AW-001 Albert Wesker L2: when exploring, if HP <= threshold, +amount damage this turn
  // --- Outbreak characters ---
  | { readonly kind: "plusDamageIfTwoOrMoreWeapons"; readonly amount: number; readonly threshold: number; readonly level: 1 | 2 } // Mark Wilkins L1
  | { readonly kind: "exploreBonusIfAmmoAbove"; readonly amount: number; readonly threshold: number; readonly level: 1 | 2 } // Chris Redfield (Outbreak) L2
  | { readonly kind: "turnStartActionIfHpAtMost"; readonly threshold: number; readonly level: 1 | 2 } // Ada Wong (Outbreak) L1
  | { readonly kind: "baseDamageBonusIfHpAtMost"; readonly amount: number; readonly threshold: number; readonly level: 1 | 2 } // HUNK (Outbreak) L2
  | { readonly kind: "discardAnyForAmmo"; readonly amount: number; readonly level: 1 | 2 } // Chris Redfield (Outbreak) L1
  | { readonly kind: "turnStartDecreaseInfection"; readonly level: 1 | 2 } // Jill Valentine (Outbreak) L1
  | { readonly kind: "immuneToInfectionAtLevelZero"; readonly level: 1 | 2 } // Jill Valentine (Outbreak) L2
  | { readonly kind: "gainInfectionForGold"; readonly amount: number; readonly level: 1 | 2 } // Excella Gionne (Outbreak) L1
  | { readonly kind: "turnStartCardsIfInfectionAtLeast"; readonly amount: number; readonly threshold: number; readonly level: 1 | 2 } // Excella Gionne (Outbreak) L2
  | { readonly kind: "turnStartDamageForExplore"; readonly amount: number; readonly level: 1 | 2 } // HUNK (Outbreak) L1
  | { readonly kind: "turnStartRevealActionsForCards"; readonly level: 1 | 2 } // Ada Wong (Outbreak) L2
  | { readonly kind: "moveHandCardToTopOfInventory"; readonly level: 1 | 2 } // Leon S. Kennedy (Outbreak) L1
  | { readonly kind: "discardForActionFromDiscard"; readonly level: 1 | 2 } // Leon S. Kennedy (Outbreak) L2
  | { readonly kind: "gainSpecificWeaponIntoInventory"; readonly cardId: string; readonly level: 1 | 2 } // Kevin Ryman (Outbreak) L1
  | { readonly kind: "movePlayAreaWeaponToInventoryTop"; readonly tag: string; readonly level: 1 | 2 } // Kevin Ryman (Outbreak) L2
  | { readonly kind: "discardWeaponToCopyEffects"; readonly level: 1 | 2 } // David King (Outbreak) L1
  | { readonly kind: "knifeFromDiscardForExplore"; readonly level: 1 | 2 } // David King (Outbreak) L2
  | { readonly kind: "turnStartDiscardForInfection"; readonly level: 1 | 2 } // Rebecca Chambers (Outbreak) L1
  | { readonly kind: "drawWhenOtherInfectionDecreases"; readonly level: 1 | 2 } // Rebecca Chambers (Outbreak) L2
  // Outbreak Infected Characters (reanimated players)
  | { readonly kind: "zombieAAoEOnAttack"; readonly amount: number; readonly level: 1 | 2 } // CH-031 Zombie A: other non-infected characters take damage when it attacks
  | { readonly kind: "zombieBInfectionIncrease"; readonly level: 1 | 2 } // CH-032 Zombie B: trash an infection card to raise a character's level by 1 more
  | { readonly kind: "zombieCTurnStartInfectionSwap"; readonly level: 1 | 2 } // CH-033 Zombie C: swap a hand infection card with the top of the Infection Deck
  // --- Mercenaries characters (CH-044..CH-051) ---
  | { readonly kind: "turnStartLowestDecorationsDamage"; readonly amount: number; readonly level: 1 | 2 } // CH-044 Jack Krauser: +amount damage this turn when tied for lowest Decorations
  | { readonly kind: "damageReductionForAmmo"; readonly amount: number; readonly level: 1 | 2 } // CH-045 HUNK: -amount damage taken; when he takes damage, gain 1 "Ammo x10"
  | { readonly kind: "turnStartBuyForAmmoDiscount"; readonly amount: number; readonly level: 1 | 2 } // CH-046 Claire: -1 Buy -> all weapons -amount Ammo this turn
  | { readonly kind: "onDefeatTrashFromDiscardOrHand"; readonly level: 1 | 2 } // CH-047 Chris: on defeat, may Trash 1 card from Discard or Hand
  | { readonly kind: "choosePlayerIncreaseAmmoReqNextTurn"; readonly amount: number; readonly level: 1 | 2 } // CH-048 Jill: a player's weapons cost +amount Ammo next turn
  | { readonly kind: "exploreDamageReductionPerHandCard"; readonly amount: number; readonly level: 1 | 2 } // CH-049 Wesker: while exploring, -amount damage per card in hand
  | { readonly kind: "buyRedirectToPlayerDiscard"; readonly level: 1 | 2 } // CH-050 Rebecca: on buy, may move the bought card to another player's discard
  | { readonly kind: "onDefeatChainLowerHp"; readonly hpThreshold: number; readonly level: 1 | 2 } // CH-051 Barry: chain-defeat lower-HP infected from the Mansion top
  // --- Custom characters (CU-001..) ---
  | { readonly kind: "revealInventoryTopForAction"; readonly level: 1 | 2 } // CU-001 Ricardo Irving L1: reveal the top of your Inventory; an Action there moves to your hand
  | { readonly kind: "damageReductionAndGiveDamage"; readonly threshold: number; readonly reduction: number; readonly give: number; readonly level: 1 | 2 } // CU-001 Ricardo Irving L2
  | { readonly kind: "weaponTagPlusDamagePerInfectedBattled"; readonly tag: WeaponTag; readonly amount: number; readonly level: 1 | 2 } // CU-002 Parker Luciani L2: each Shotgun +amount per Infected battled
  | { readonly kind: "gainMarketWeaponWithTagDuringTurn"; readonly tag: WeaponTag; readonly damageBonus?: number; readonly level: 1 | 2 } // CU-003 Quint Cetcham L1 / B4M-CH-003 Jake Muller L1: during your turn, may gain 1 weapon with that tag from a market pile top; `damageBonus` (Jake) also gives your Weapons +N Damage this turn
  | { readonly kind: "gainAmmoOrItemFromResourceArea"; readonly level: 1 | 2 } // CH-006D Sherry Birkin L2: once per turn, gain 1 ammo or item card of your choice from the top of a Resource Area pile
  | { readonly kind: "peekHandDiscardChosenCard"; readonly level: 1 | 2 } // CU-003 Quint Cetcham L2: during your turn, look at another Player's Hand and Discard a card you choose
  // --- Fan characters (LK-001..) ---
  | { readonly kind: "plusDamagePerPistolUsed"; readonly amount: number; readonly threshold: number; readonly level: 1 | 2 } // LK-001 Leon L1: +amount per pistol when using threshold+ pistols
  | { readonly kind: "playAreaCardsArePistols"; readonly level: 1 | 2 } // LK-001 Leon L2: all cards in your play area are also labeled as pistol
  | { readonly kind: "plusBuyPassive"; readonly amount: number; readonly level: 1 | 2 } // CR-001 Claire L1: +amount Buy
  | { readonly kind: "turnStartActionsForBuy"; readonly actions: number; readonly buy: number; readonly level: 1 | 2 } // CR-001 Claire L2: at turn start, may get +actions Actions and -buy Buy
  | { readonly kind: "healOnDefeatWithWeaponTag"; readonly tag: WeaponTag; readonly heal: number; readonly level: 1 | 2 } // CC-001 Claire L2: heal when defeating an Infected with a weapon of that tag
  // --- Fan characters (FCH-008..) ---
  | { readonly kind: "cannotUseWeapons"; readonly level: 1 | 2 } // FCH-008 Sherry: she cannot use Weapons
  | { readonly kind: "forceAllyExploreWithSupport"; readonly level: 1 | 2 } // FCH-008 Sherry: once per turn, force another Player to Explore with her
  | { readonly kind: "cannotBePartner"; readonly level: 1 | 2 } // FCH-008 Sherry: she can only ever be a Main character
  // --- Fan characters (RC-001..) ---
  | { readonly kind: "turnStartDrawThenDiscardCard"; readonly draw?: number; readonly discard?: number; readonly level: 1 | 2 } // RC-001 Rebecca L1 (1/1) / fr-001 Francis L2 (2/2): at turn start, may draw N and discard N
  // --- Custom characters fr-001 (Francis) / lo-001 (Louis) ---
  | { readonly kind: "plusDamageIfEmptyHand"; readonly amount: number; readonly level: 1 | 2 } // fr-001 L1: no cards in hand -> one weapon gets +amount (flat explore bonus)
  | { readonly kind: "moveMansionBottomToTop"; readonly level: 1 | 2 } // lo-001 L1: manual once/turn — move the Mansion's bottom card to the top
  // --- Custom characters zo-001 (Zoey) / bo-001 (Bill Overbeck) ---
  | { readonly kind: "cannotUseWeaponTag"; readonly tag: WeaponTag; readonly level: 1 | 2 } // zo-001 L1: never able to use weapons with this tag (shotgun)
  | { readonly kind: "extraDamageTakenWhenNotDefeated"; readonly amount: number; readonly level: 1 | 2 } // bo-001 L1: +amount damage taken when an explore does not defeat the Infected
  | { readonly kind: "plusDamagePerUnusedAction"; readonly amount: number; readonly level: 1 | 2 } // bo-001 L2: +amount Damage for every unused Action during the turn
  | { readonly kind: "goldWhenDiscardingAtTurnStart"; readonly amount: number; readonly level: 1 | 2 } // RC-001 Rebecca L2: when discarding due to card effect during turn, gain +amount gold
  | { readonly kind: "healIfDidNotExplore"; readonly amount: number; readonly level: 1 | 2 } // RC-002 Rebecca L1: if didn't explore this turn, heal N at end of turn
  | { readonly kind: "plusDamageForWeaponTag"; readonly tag: WeaponTag; readonly amount: number; readonly level: 1 | 2 } // RC-002 Rebecca L2: Machine Gun weapons get +N damage
  | { readonly kind: "drawFromInventoryOncePerTurn"; readonly level: 1 | 2 } // FCH-001 Carlos L1: once per turn, draw from inventory; weapon/ammo to hand, else discard
  | { readonly kind: "searchDiscardForAmmoAtTurnStart"; readonly level: 1 | 2 } // FCH-001 Carlos L2: at turn start, search discard for an Ammo card to hand
  | { readonly kind: "plusDamageForWeaponTagIfAmmoAbove"; readonly tag: WeaponTag; readonly threshold: number; readonly amount: number; readonly level: 1 | 2 } // FCH-002 HUNK L2: +amount to tag weapons while turn Ammo > threshold
  // --- Fan characters (CC-002 Javier / FCH-003 Richard / FCH-007 Jill S.T.A.R.S., 2026-11-25) ---
  | { readonly kind: "revealWeaponTagFromHandForCards"; readonly tag: WeaponTag; readonly amount: number; readonly level: 1 | 2 } // CC-002 Javier Hidalgo L1: manual, once/turn — reveal a tag Weapon from hand (it stays there) for +amount cards
  | { readonly kind: "noTurnSkipAfterDowned"; readonly level: 1 | 2 } // FCH-003 Richard Aiken L1: do not skip the recovery turn after being fatally wounded
  | { readonly kind: "fatalWoundDamageReduction"; readonly amount: number; readonly level: 1 | 2 } // FCH-003 Richard Aiken L2: the fatally wounding attack deals `amount` less damage
  | { readonly kind: "explorePeekInventoryTopTakeWeapon"; readonly level: 1 | 2 } // FCH-007 Jill Valentine (S.T.A.R.S.) L2: when she explores, she may look at ANOTHER player's top Inventory card; a Weapon may be taken
  // --- Fan character CC-003 Svetlana Belikova ---
  | { readonly kind: "damageReductionForXp"; readonly amount: number; readonly level: 1 | 2 } // CC-003 Svetlana L1: remove 1 XP to reduce incoming Damage by amount (held choice)
  | { readonly kind: "xpForPlusDamageThisTurn"; readonly amount: number; readonly level: 1 | 2 } // CC-003 Svetlana L2: remove 1 XP for +amount Damage this turn (repeatable)
  // --- Fan characters (JM-001..) ---
  | { readonly kind: "trashTopFromDiscardOnBigHit"; readonly threshold: number; readonly count: number; readonly level: 1 | 2 } // JM-001 Jake Muller L1: when he takes more than `threshold` Damage, Trash the top `count` cards of his Discard Pile
  | { readonly kind: "plusDecorationOnDefeatHighHp"; readonly threshold: number; readonly amount: number; readonly level: 1 | 2 } // JM-001 Jake Muller L2: +amount Decorations for each Infected with more than `threshold` Health he defeats
  // --- Fan characters (CH-000..) ---
  | { readonly kind: "turnStartPlusExploreRequiresTwoExplores"; readonly level: 1 | 2 } // CH-000 Rachael Foley L1: turn-start choice of +1 Explore, owing 2 Explores this turn
  | { readonly kind: "exploreDamageIfNoPartnerLowHp"; readonly amount: number; readonly hpThreshold: number; readonly level: 1 | 2 } // CH-000 Rachael Foley L2: on Explore, +amount damage this turn when she has no Partner and Health <= hpThreshold
  // --- Fan characters (B4M-CH-007..009: Chris Redfield prints) ---
  | { readonly kind: "infectedDamageReductionOncePerRoundGainAmmo"; readonly amount: number; readonly level: 1 | 2 } // B4M-CH-007 Chris L1: once per round, the first Infected Damage he takes on his turn is lowered by amount; he gains one "Ammo x10"
  | { readonly kind: "drawCardOnTrashOncePerTurn"; readonly level: 1 | 2 } // B4M-CH-007 Chris L2: once during your turn, when you Trash a card, get +1 card
  | { readonly kind: "turnDamageIfInfectedDealtDamageThisRound"; readonly amount: number; readonly downedAmount: number; readonly level: 1 | 2 } // B4M-CH-008 Chris L1: +amount Damage this turn once an Infected has dealt Damage this round; +downedAmount instead while a Character is face down
  | { readonly kind: "notDefeatedInfectedToMansionTopOncePerRound"; readonly level: 1 | 2 } // B4M-CH-008 Chris L2: once per round, an Infected that is not Defeated on his turn goes on top of the Mansion
  | { readonly kind: "turnStartPlusExploreRequiresTwoExploresAndDamage"; readonly amount: number; readonly level: 1 | 2 } // B4M-CH-009 Chris: turn-start choice of +1 Explore and +amount Damage, owing 2 Explores this turn
  // --- Fan characters (B4M-CH-004..006, Sherry Birkin) ---
  | { readonly kind: "damagePerCharacterHealedThisTurn"; readonly amount: number; readonly level: 1 | 2 } // B4M-CH-004 L2: +amount Damage per Character healed this turn
  | { readonly kind: "stunRodCharge"; readonly amount: number; readonly level: 1 | 2 } // B4M-CH-005 L1: pay 1 Action; this turn her Stun Rod explores get +amount Damage
  | { readonly kind: "exploreBonusIfFullHp"; readonly amount: number; readonly level: 1 | 2 } // B4M-CH-005 L2: on Explore, +amount Damage this turn while she is at full Health
  | { readonly kind: "healAtTurnStartOrElseDamageThisTurn"; readonly heal: number; readonly amount: number; readonly level: 1 | 2 } // B4M-CH-006 L1: heal at turn start, or +amount Damage if already full
  // --- Official custom print ch-005q (Jill Valentine, tactical costume) ---
  | { readonly kind: "plusDamagePerActionDiscardedThisTurn"; readonly amount: number; readonly level: 1 | 2 } // ch-005q L1: +amount Damage per Action card SHE discards this turn (played ones don't count)
  | { readonly kind: "endOfTurnKeepUpToAndDrawTo"; readonly keep: number; readonly handSize: number; readonly level: 1 | 2 } // ch-005q L2: end of turn keep up to N hand cards, draw back to hand size
  // --- Custom official print (ch-005p, Jill Valentine Pirate) ---
  | { readonly kind: "plusDamageForWeaponTags"; readonly tags: readonly WeaponTag[]; readonly amount: number; readonly level: 1 | 2 } // ch-005p Jill Valentine L1: all "Pistol" and "Machine Gun" Weapons get +N Damage
  | { readonly kind: "trashCardToNegateDamage"; readonly level: 1 | 2 } // ch-005p Jill Valentine L2
  // --- Fan characters: Helena Harper (JP 2025, CH-016/017/018) ---
  /** CH-016 L1: attach a card from hand to her face down; a previously
   *  attached card moves to hand. */
  | { readonly kind: "attachCardFaceDownToCharacter"; readonly level: 1 | 2 }
  /** CH-017 L2: once per round, when an Infected with 50+ Health is
   *  revealed, may discard a card for +amount Damage this turn. */
  | { readonly kind: "revealHighHpDiscardForDamage"; readonly amount: number; readonly threshold: number; readonly level: 1 | 2 }
  /** b4m-ch-011 Piers Nivans L1: once per round, when an Infected is
   *  revealed, may discard a Weapon from hand for +amount Damage this turn. */
  | { readonly kind: "revealDiscardWeaponForDamage"; readonly amount: number; readonly level: 1 | 2 }
  /** CH-018: during your turn, if her Health is at most `hpThreshold`,
   *  you may get +1 card (once per turn). */
  | { readonly kind: "drawOncePerTurnIfHpAtMost"; readonly hpThreshold: number; readonly level: 1 | 2 }
  /** b4m-ch-011 Piers Nivans L2: during your turn, while your Inventory has
   *  at least `count` cards, you may get +1 card (once per turn). */
  | { readonly kind: "drawOncePerTurnIfInventoryAtLeast"; readonly count: number; readonly level: 1 | 2 }
  /** b4m-ch-010 Piers Nivans L1: at the end of your turn, look at the top
   *  `count` cards of the Mansion (only the top card when there are at most
   *  `smallPlayerCount` Players). */
  | { readonly kind: "endOfTurnLookAtMansionTop"; readonly count: number; readonly smallPlayerCount: number; readonly level: 1 | 2 }
  /** b4m-ch-002 Jake Muller L1: during your turn, spend 1 Action to get
   *  +1 card and give another Player +1 Action at the start of their next turn. */
  | { readonly kind: "spendActionDrawOneAndGrantActionNextTurn"; readonly level: 1 | 2 }
  /** b4m-ch-002 Jake Muller L2: during your turn, move 1 "Melee" Weapon from
   *  your Discard Pile to your Hand (once per turn). */
  | { readonly kind: "meleeWeaponFromDiscardToHand"; readonly level: 1 | 2 }
  /** CH-016 L2: when you Defeat an Infected, choose a Player; they get +1 card. */
  | { readonly kind: "choosePlayerOnDefeatForCard"; readonly level: 1 | 2 } // ch-005p Jill Valentine L2: when she would take any Damage, may Trash 1 card to negate the Damage
  // --- Promo characters (PR-003..PR-008) ---
  /** PR-003 George Hamilton L1: trash a Herb from hand -> Green: +1 Action, Red: +1 Explore. */
  | { readonly kind: "herbTrashForActionOrExplore"; readonly level: 1 | 2 }
  /** PR-003 L2: at turn start, reveal X Herbs from hand and draw X cards. */
  | { readonly kind: "revealHerbsForCards"; readonly level: 1 | 2 }
  /** PR-004 Jim Chapman L1: on Explore, flip a coin; heads doubles one weapon's
   *  damage this turn, tails he takes `amount` damage. */
  | { readonly kind: "coinFlipOnExplore"; readonly amount: number; readonly level: 1 | 2 }
  /** PR-004 L2: during your turn, when an Infected is revealed, gain `ammo`
   *  Ammo x10 and move every revealed Infected to the bottom of the Mansion. */
  | { readonly kind: "onInfectedRevealedAmmoBottom"; readonly ammo: number; readonly level: 1 | 2 }
  /** cu-004 Ashley Graham L1: on Explore, if the first Mansion card revealed
   *  is an Infected, she may receive `amount` Damage to put that Infected at
   *  the bottom of the Mansion, then reveal the next card instead. */
  | { readonly kind: "ashleyBottomInfectedOnExplore"; readonly amount: number; readonly level: 1 | 2 }
  /** cu-004 Ashley Graham L2: until the end of this turn, she is immune to
   *  the effects of an Infected type she sent to the bottom this turn. */
  | { readonly kind: "ashleyImmuneToBottomedInfectedThisTurn"; readonly level: 1 | 2 }
  /** cu-005 Ashley Graham (Resolute) L1: while exploring, she only takes 5
   *  damage from each undefeated Infected; all of her Weapons get -10 Damage. */
  | { readonly kind: "ashleyResoluteDamageReduction"; readonly level: 1 | 2 }
  /** cu-005 Ashley Graham (Resolute) L2: for every two Infected revealed
   *  during an Explore, she may put one at the bottom of the Mansion. */
  | { readonly kind: "ashleyResoluteBottomInfectedPerTwo"; readonly level: 1 | 2 }
  /** cu-006 Ashley Graham L1: at the start of the game, a random CHARACTER
   *  with this exact name becomes her Partner (whether or not the room enabled
   *  Partner Modification). */
  | { readonly kind: "setupNamedPartner"; readonly name: string; readonly level: 1 | 2 }
  /** Fan Ada Wong promo (CH-006C) L1: at the beginning of the game, shuffle a
   *  Weapon named `name` from the Resource Area (or from outside the game)
   *  into this seat's Inventory. */
  | { readonly kind: "setupShuffleNamedWeaponIntoInventory"; readonly name: string; readonly level: 1 | 2 }
  /** cu-006 Ashley Graham L1: Damage done to her Partner is split evenly with
   *  her (the Partner rounds up, Ashley rounds down), like Sherry's forced
   *  explore. Applies at every partner-damage site. */
  | { readonly kind: "splitPartnerDamageWithMain"; readonly level: 1 | 2 }
  /** cu-006 Ashley Graham L2: at the beginning of her turn, +amount Action. */
  | { readonly kind: "turnStartPlusAction"; readonly amount: number; readonly level: 1 | 2 }
  /** cch-001 Allyson L1: at the end of her turn, after the normal hand refill
   *  (draw to 5), draws +count more cards, before the end-of-turn damage is
   *  calculated. */
  | { readonly kind: "endOfTurnDrawCards"; readonly count: number; readonly level: 1 | 2 }
  /** cch-002 Alfred Ashford L1: when another player explores, after all
   *  mansion cards are revealed, Alfred may send one revealed card to the
   *  bottom of the mansion deck; the next card is treated as revealed
   *  instead (the explore re-dispatches and draws it). */
  | { readonly kind: "alfredBottomRevealedMansionCard"; readonly level: 1 }
  /** cch-002 Alfred Ashford L2: when another player explores, after all
   *  mansion cards are revealed, Alfred may force the explorer to reveal an
   *  additional mansion card. */
  | { readonly kind: "alfredForceAdditionalReveal"; readonly level: 1 | 2 }
  /** Fan Ada Wong promo (CH-006C) L2: at the beginning of her turn, every other
   *  living player trashes the top card of their Inventory. */
  | { readonly kind: "turnStartOtherPlayersTrashInventoryTop"; readonly level: 1 | 2 }
  /** cch-001 Allyson L1: at the end of her turn she takes `amount` Damage per
   *  card in her Discard Pile, counted BEFORE the end-of-turn discard. */
  | { readonly kind: "endOfTurnDamagePerDiscardCard"; readonly amount: number; readonly level: 1 | 2 }
  /** cch-001 Allyson L2: during her explores she deals additional Damage equal
   *  to the difference between her printed starting Health and current Health. */
  | { readonly kind: "exploreDamagePerMissingStartingHp"; readonly level: 1 | 2 }
  /** PR-005 Albert Wesker L1: during your turn, if his Maximum Health is at most
   *  `hpThreshold`, get +1 card (once per turn). */
  | { readonly kind: "drawOncePerTurnIfMaxHpAtMost"; readonly hpThreshold: number; readonly level: 1 | 2 }
  /** PR-005 L2: same gate, grants +1 Explore instead. */
  | { readonly kind: "exploreOncePerTurnIfMaxHpAtMost"; readonly hpThreshold: number; readonly level: 1 | 2 }
  /** PR-006 Yoko Suzuki L2: when her Health would drop to 0 or less, reduce her
   *  Maximum Health by `amount` and Heal her to full instead. */
  | { readonly kind: "lethalReduceMaxHpHealFull"; readonly amount: number; readonly level: 1 | 2 }
  /** PR-007 Alyssa Ashcroft L1: on Explore with exactly one Weapon, pay
   *  `ammoCost` Ammo for +`amount` Damage this turn. */
  | { readonly kind: "payAmmoSingleWeaponExploreBonus"; readonly ammoCost: number; readonly amount: number; readonly level: 1 | 2 }
  /** PR-007 L2: name a card type, reveal the top of the Inventory; on a match
   *  draw it and get +1 Explore this turn. */
  | { readonly kind: "nameTypeRevealInventoryTop"; readonly level: 1 | 2 }
  /** PR-008 Cindy Lennox L1: whenever you Gain a Herb card, +1 Buy this turn. */
  | { readonly kind: "buyOnHerbGain"; readonly level: 1 | 2 }
  /** PR-008 L2: at turn start, if at full Health, +`amount` Damage this turn. */
  | { readonly kind: "fullHpDamageBonusAtTurnStart"; readonly amount: number; readonly level: 1 | 2 }
  /** b4m-ch-012 Piers Nivans L1: Ammunition cards cost `amount` less to Buy. */
  | { readonly kind: "ammoBuyCostReduction"; readonly amount: number; readonly level: 1 | 2 }
  /** b4m-ch-012 Piers Nivans L1: during your turn, when you Buy Ammunition,
   *  get +1 Buy this turn (the printed "can" is always taken — there is no
   *  downside). Applies to every purchase path, including the Bar's XP buy. */
  | { readonly kind: "buyOnAmmoBuy"; readonly level: 1 | 2 }
  // --- Fan characters (JP prints, CH-006): Excella Gionne / Aya Brea ---
  /** ch-006e Excella Gionne L1: once per turn, Trash 1 Ammunition from hand to
   *  Gain another Ammunition costing up to `amount` Gold more than the trashed
   *  one. Manual trigger, resolves through chooseOption. */
  | { readonly kind: "trashAmmoForAmmoUpTo30More"; readonly amount: number; readonly level: 1 | 2 }
  /** ch-006e Excella Gionne L2: during your turn, Discard `cardId` from hand to
   *  peek the top of the Mansion and deal +`damage` this turn. */
  | { readonly kind: "discardCardForPeekMansionTopAndDamage"; readonly cardId: string; readonly damage: number; readonly level: 1 | 2 }
  /** ch-006a Aya Brea L1: when she attacks with a weapon carrying EVERY tag in
   *  `tags`, that attack deals +`amount` Damage. Passive, applied per-weapon in
   *  the shared explore damage expression. */
  | { readonly kind: "plusDamageWithRifleAndKnife"; readonly tags: readonly WeaponTag[]; readonly amount: number; readonly level: 1 | 2 }
  /** ch-006b Aya Brea L1: while battling more than one Infected, +`amount`
   *  Damage for each character in the game. Passive, scaled by the explore's
   *  Infected count and the living-player count. */
  | { readonly kind: "plusDamagePerMultiExplorePerPlayer"; readonly amount: number; readonly level: 1 | 2 }
  /** ch-006a / ch-006b Aya Brea L2: once per turn, on your turn, use ONE legal
   *  manual ability belonging to ANOTHER character on the table. */
  | { readonly kind: "useAnotherCharactersAbility"; readonly level: 1 | 2 }
  // --- Back For More character prints (CH-001/013/014/019..023) ---
  /** b4m-ch-001 Jake L2: while exploring with a Weapon whose printed Ammo
   *  Requirement is 0, Jake deals +`amount` Damage this turn. */
  | { readonly kind: "exploreBonusIfZeroAmmoWeapon"; readonly amount: number; readonly level: 1 | 2 }
  /** b4m-ch-001 Jake L1: once per turn before exploring, another Player may
   *  discard a card with a Gold Bonus icon; if they do, Jake deals +`amount`
   *  Damage this turn. */
  | { readonly kind: "jakeGoldDiscardForDamage"; readonly amount: number; readonly level: 1 | 2 }
  /** b4m-ch-013 Leon L2: exploring with `threshold`+ "Pistol" Weapons lowers
   *  the total Ammo Requirement by `ammoDiscount` and deals +`amount` Damage. */
  | { readonly kind: "pistolsExploreAmmoDiscountAndDamage"; readonly threshold: number; readonly ammoDiscount: number; readonly amount: number; readonly level: 1 | 2 }
  /** b4m-ch-014 Leon L1: when you gain an Item or Ammunition, you may put it on
   *  top of another Player's Inventory instead of into your Discard Pile. */
  | { readonly kind: "gainItemOrAmmoToOtherInventoryOnGain"; readonly level: 1 | 2 }
  /** b4m-ch-014 Leon L2: once per round, an Infected Damage he takes is lowered
   *  by `amount`; in that case Leon takes `selfDamage` Damage. */
  | { readonly kind: "infectedDamageReductionOncePerRoundSelfDamage"; readonly amount: number; readonly selfDamage: number; readonly level: 1 | 2 }
  /** b4m-ch-019 Ada L1: when Ada's Maximum Health would be reduced by 20,
   *  reduce it by 10 instead (the downed/recovery path). */
  | { readonly kind: "halveMaxHpReduction"; readonly level: 1 | 2 }
  /** b4m-ch-019 Ada L2: once per turn while at full Health, give "Bow" Weapons
   *  +`amount` Damage this turn and peek the top of the Mansion. */
  | { readonly kind: "fullHpBowBuffAndMansionPeek"; readonly amount: number; readonly level: 1 | 2 }
  /** b4m-ch-020 Ada L1: once per turn, look at the top card of any Player's
   *  Inventory and discard it. */
  | { readonly kind: "peekAnyInventoryTopDiscard"; readonly level: 1 | 2 }
  /** b4m-ch-020 Ada L2: at turn start, if Health is at most `hpThreshold`,
   *  draw `cards` and deal +`amount` Damage this turn. */
  | { readonly kind: "turnStartCardsAndDamageIfHpAtMost"; readonly hpThreshold: number; readonly cards: number; readonly amount: number; readonly level: 1 | 2 }
  /** b4m-ch-021 Ada: name a card type and reveal the top of the Inventory;
   *  if the revealed card matches the named type, draw it and grant +1 Buy this turn. */
  | { readonly kind: "nameTypeRevealInventoryTopBuy"; readonly level: 1 | 2 }
  /** b4m-ch-022 Agent L1: cards of the chosen type cost `amount` less to buy. */
  | { readonly kind: "chosenCardTypeBuyDiscount"; readonly amount: number; readonly level: 1 | 2 }
  /** b4m-ch-022 Agent L2: exploring with a "Knife" and the chosen Weapon type
   *  deals +`amount` Damage this turn. */
  | { readonly kind: "knifeAndChosenWeaponTypeBonus"; readonly amount: number; readonly level: 1 | 2 }
  /** b4m-ch-023 Carla L1: when she would Defeat an Infected, she may remove it
   *  from the game instead and deal `amount` Damage to any Character. */
  | { readonly kind: "removeDefeatedInfectedFromGameForDamage"; readonly amount: number; readonly level: 1 | 2 }


// ---------------------------------------------------------------------------
// Card instances
// ---------------------------------------------------------------------------

/** A concrete card instance in a game. */
export interface CardInstance {
  /** Unique instance id, e.g. "we-009#3". */
  readonly instanceId: string;
  readonly cardId: string;
  readonly location: CardLocation;
  /** Mercenaries: XP currently moved onto this Skill card. */
  readonly xp?: number;
}

// ---------------------------------------------------------------------------
// Market piles
// ---------------------------------------------------------------------------

/**
 * A Resource Area pile: face-up stack; Buy takes the TOP card. Combined piles
 * (e.g. Handgun + Burst-Fire Handgun) are pre-shuffled into one pile at setup.
 */
export interface MarketPile {
  readonly pileId: string;
  /** Instance ids, top = index 0. */
  readonly cards: readonly string[];
}

// ---------------------------------------------------------------------------
// Players & seats
// ---------------------------------------------------------------------------
export type TargetReason =
  | 'forcedExplore'          // FCH-008 Sherry: forced the target to Explore with her right now
  | 'mustExploreNextTurn'    // Wesker L2 / MA-030 Cephalo: the target must Explore on their next turn
  | 'mustUseAllExploresNextTurn' // CI-010 James Marcus: the target must spend their WHOLE Explore pool next turn
  | 'backstab'               // AC-048 Backstab: the target loses 1 XP from a Skill to the attacker
  | 'ammoReqNextTurn'        // CH-048 Jill (Mercenaries): the target's weapons cost more Ammo next turn
  | 'revealHand';            // Mind Control: the target's hand was revealed

/** One off-turn targeting event, recorded on the TARGET's seat so their
 *  client can announce it ("Sherry Birkin is forcing you to explore"). */
export interface TargetedNotice {
  /** Seat of the player / effect that targeted them. */
  readonly seat: number;
  readonly reason: TargetReason;
}


export interface PlayerState {
  readonly seat: number;
  readonly name: string;
  readonly controller: "human" | "bot";
  readonly botLevel?: number;

  /** The Character card instance this player controls. */
  readonly characterInstanceId: string;
  readonly hp: number;
  readonly maxHp: number;
  /** Persistent victory currency. */
    readonly decorations: number;
    /** Highest tier unlocked: 0 = below L1 gate, 1 = L1, 2 = L2 (per-card gates). */
    readonly level: 0 | 1 | 2;

  /** Back For More Campaign Skills purchased for this seat (CS-* card ids).
   *  They stay attached across the campaign's Chapters. */
  readonly campaignSkills?: readonly string[];

  /** Per-turn resource pools (reset at turn start; granted by played cards). */
  readonly turnAmmo: number;
  readonly turnGold: number;
  readonly actionsLeft: number;
  readonly buysLeft: number;
  readonly exploresLeft: number;
  /** Temporary per-turn combat bonus (flat, added once per Explore). */
  readonly weaponDamageBonusThisTurn: number;
  /** Per-Weapon-Used per-turn combat bonus (Deadly Aim: +amount for EACH
   *  Weapon used in an Explore). Optional for older saved/test states. */
  readonly perWeaponDamageBonusThisTurn?: number;
  /** B4M-AC-012: turn number on which this Player played "Pursue And Evade". */
  readonly b4mPursueUsedTurn?: number;
  /** B4M-AC-006: this Player chose the end-of-turn Mansion peek on `turnNumber`. */
  readonly b4mEndOfTurnMansionPeekTurn?: number;
  /** B4M-WE-008: turn number on which this Player already took the on-Defeat Gold. */
  readonly b4mOnDefeatGoldTurn?: number;
  /** B4M CS-007 Defense Lv.1: turn number in which the first-damage -10 was used. */
  readonly b4mDefenseUsedTurn?: number;
  /** B4M CS-020 Pharmacist: turn number in which an Item healed this Character. */
  readonly b4mItemHealedTurn?: number;
  /** B4M CS-004 Breakout: the once-per-game "flip face down" has been used. */
  readonly b4mBreakoutUsed?: boolean;
  /** AC-000 Martial Arts: +10 damage to Knife/Melee weapons this turn (option 1). */
  readonly knifeMeleeDamageBonusThisTurn?: number;
  /** b4m-ch-022 Agent L1: card type chosen when he became Level 1. */
  readonly agentCardType?: string;
  /** b4m-ch-022 Agent L2: Weapon type chosen when he became Level 2. */
  readonly agentWeaponType?: string;
  /** AC-003 Tactical Advance: chosen weapon type for bonus damage this turn. */
  readonly tacticalAdvanceType?: string;
  /** AC-003 Tactical Advance: bonus damage amount for chosen type. */
  readonly tacticalAdvanceBonus?: number;
  /** Claire Redfield (Alliance) L2: multiplies all damage dealt this turn. */
  readonly damageMultiplierThisTurn?: number;
  /** Vengeful Intention etc: damage added per additional action played this turn. */
  readonly damagePerAdditionalActionThisTurn?: number;
  /** AC-022 Desperate Forces: chosen weapon types get +10 damage this turn. */
  readonly desperateForcesTypes?: readonly string[];
  /** Chris Redfield (Alliance) L2: weapon types with a reduced ammo requirement this turn. */
  readonly chrisAmmoDiscountTypes?: readonly string[];
  /** Skip the next turn entirely (Executioner). */
  readonly skipNextTurn?: boolean;
  /** Cannot play Actions next turn (Zombie Female). */
  readonly noActionsNextTurn?: boolean;
  /** MA-019/027: the next Player cannot play Action CARDS during their next
   *  turn (they keep their Action token; only Action-card plays are blocked).
   *  Armed here, moved to `b4mNoActionCardsThisTurn` when that turn starts. */
  readonly b4mNoActionCardsNextTurn?: boolean;
  /** MA-019/027: Action-card plays are blocked for the whole current turn.
   *  Cleared when this seat's turn ends. */
  readonly b4mNoActionCardsThisTurn?: boolean;
  /** MA-048 Ustanak (Cage): the chosen Player cannot play Weapon cards during
   *  their next turn. Armed here, moved to `b4mNoWeaponCardsThisTurn` at that
   *  turn's start. An ASSIST card trashed during the reveal window cancels it. */
  readonly b4mNoWeaponCardsNextTurn?: boolean;
  /** MA-048: Weapon-card plays/uses are blocked for the whole current turn. */
  readonly b4mNoWeaponCardsThisTurn?: boolean;
  readonly extraTurnPending?: boolean;
  /** Wesker L2: this player must Explore on their current turn (grants +1
   *  Explore at turn start; blocks endTurn until at least one explore). */
  readonly mustExplore?: boolean;
  /** Rachael Foley (CH-000) L1: Explores still owed THIS turn. Set to 2 when
   *  she takes the turn-start +1 Explore; each explore decrements it; endTurn
   *  is blocked while it is > 0 and the seat can still explore. */
  readonly exploresRequiredThisTurn?: number;
  /** CI-010 James Marcus: this player was nominated on reveal and must spend
   *  their WHOLE Explore pool on their next turn. Consumed at that turn's
   *  start, where it becomes `exploresRequiredThisTurn = exploresLeft`. */
  readonly mustUseAllExploresNextTurn?: boolean;
  /** B4M Chris cards: once-per-round ability keys already used this
   *  round. Cleared for every seat when the turn circles back to the
   *  first living player (a new round). */
  /** Once-per-round / once-per-turn latches. A number value means
   *  "used on this turn number" (see drawOncePerTurnIfHpAtMost). */
  readonly roundUsedAbilities?: Readonly<Record<string, boolean | number>>;
  /** Off-turn targeting notices: who used a card or ability against this seat
   *  while it was NOT their turn (now rendered as a board banner so the
   *  viewing player knows they were targeted). Cleared at the start of the
   *  seat's own turn. */
  readonly targetedBy?: readonly TargetedNotice[];
  /** Yellow Herb: amount of max-HP-heal owed at the start of this player's
   *  NEXT real turn (fallen from a herb attached via Explore gain). */
  readonly pendingHerbHeal?: number;
  /** Josh Stone L1: whether the first heal this turn has already fired. */
  readonly healedFirstTimeThisTurn?: boolean;
  /** PR-002 Jill: set when she skips a turn; her NEXT turn start grants the
   *  super-turn bonuses (+5 cards, +1 Buy/Action/Explore) and clears it. */
  readonly skipRewardPending?: boolean;
  /** b4m-ch-002 Jake L1: +N Actions granted by another player at the start
   *  of this seat's next turn. Consumed by startTurn. */
  readonly bonusActionsAtTurnStart?: number;
  /** LO-009 Tower Blocks: +N Gold granted at the start of this seat's next
   *  turn (10 per Civilian rescued when the Location was replaced). Consumed
   *  by startTurn. */
  readonly bonusGoldAtTurnStart?: number;

  /** Instance ids of defeated Infected attached under the Character (trophies). */
  readonly attached: readonly string[];

  /** Unofficial Expansion: counter instances attached to this Character
   *  (Poison). Kept separate from `attached` so trophy/Decoration math is
   *  untouched; max one of each counter per Character. */
  readonly counters?: readonly string[];

  /** Partner character instance id, if any. */
  readonly partnerInstanceId?: string;
  /** Cards attached to the partner (max 2 unless stated). */
  readonly partnerAttached?: readonly string[];
  /** PR-006 Yoko Suzuki L1 / CH-016: the id of the card THIS EFFECT attached
   *  face down. `attached` also holds trophies and partner attachments, so the
   *  effect must track its own card rather than assume a slot. */
  readonly faceDownAttachedId?: string;
  /** Whether partner leads exploration this turn (shared explore). */
  readonly partnerLeading?: boolean;
  /** Partner health, tracked separately from main character. */
  readonly partnerHp?: number;
  readonly partnerMaxHp?: number;
  readonly inventory: readonly string[]; // deck, top = index 0
  readonly hand: readonly string[];
  readonly discard: readonly string[];
  readonly playArea: readonly string[];
  /** Instance ids of cards gained this turn (for WE-026 etc.). */
  readonly gainedThisTurn?: readonly string[];
  /** AC-021 Gathering Forces: cards gained this turn go to hand, not discard.
   *  Set when the card is played; cleared at the start of the next turn. */
  readonly gainedCardsGoToHand?: boolean;

  /** Outbreak: the face-up Infection cards next to this Character. The
   *  Infection Level IS the number of these cards (rulebook). */
  readonly infectionCards?: readonly string[];
  /** Outbreak: this seat has reanimated as an Infected Character. */
  readonly isInfectedCharacter?: boolean;
  /** Outbreak: the Character died of the Infection and will reanimate as an
   *  Infected Character when its next turn comes around. */
  readonly pendingReanimate?: boolean;
  /** Outbreak IN-001 Claw: cap on Actions next turn (default 1). */
  readonly actionsCapNextTurn?: number;
  /** Outbreak IN-005 Drag: this seat may not Attack the named seat next turn. */
  readonly cannotAttackSeatNextTurn?: number;
  /** Outbreak David King L1: effect text copied from a discarded weapon onto
   *  another weapon, for this turn's explore. */
  readonly copiedWeaponEffects?: { readonly instanceId: string; readonly effects: readonly WeaponEffect[] };
  /** Outbreak: this seat Explored the Mansion or Attacked an Infected
   *  Character this turn (suppresses the end-of-turn Infection increase). */
  readonly exploredOrAttackedThisTurn?: boolean;
  /** Face-down (recovering): revives on own turn with -20 maxHp, skips it. */
  readonly downed: boolean;
  /** Permanently dead (maxHp reached 0). */
  readonly dead: boolean;

  /** Mercenaries Skill System: XP on the Character (moved onto Skills to activate them). */
  readonly xp?: number;
  /** Mercenaries Skill System: Skill cards in the Skill Area (instance ids. */
  readonly skills?: readonly string[];
  /** Mercenaries + Partner Modification: the single Skill assigned to the
   *  partner Character ("each Character a Player controls can only have 1
   *  Skill"). Absent when the partner holds no Skill or partner mode is off. */
  readonly partnerSkillId?: string;
  /** Mercenaries: explore-time "can" Skills declared this turn (consumed by the
   *  next explore, then cleared). */
  readonly pendingSkillEffects?: readonly PendingSkillEffect[];
  /** Mercenaries: weapon types chosen via Weapon Master LV.1 this turn. */
  readonly skillAmmoDiscountTypes?: readonly string[];

  // --- Mercenaries expansion (characters / weapons / actions) ---
  /** Claire Redfield (Mercenaries) L1: all weapons require this much less
   *  Ammo this turn (bought with -1 Buy at turn start). */
  readonly allWeaponsAmmoDiscountThisTurn?: number;
  /** Jill Valentine (Mercenaries) L1: this player's weapons require this much
   *  MORE Ammo on their NEXT turn (set by another player's ability). */
  readonly ammoReqIncreaseNextTurn?: number;
  /** Jill Valentine (Mercenaries) L1: the increase in force for THIS turn
   *  (derived from ammoReqIncreaseNextTurn at turn start, then cleared). */
  readonly ammoReqIncreaseThisTurn?: number;
  /** ch-005q Jill L1: Action cards THIS seat discarded this turn (diff-counted
   *  per action; played cards go to the play area and never count). Reset at
   *  turn start. Damage = ability amount x this count. */
  readonly actionsDiscardedThisTurn?: number;
  /** ch-005q Jill L2: the card instances she chose to keep while the end-of-
   *  turn retention prompt is open; undefined = prompt not raised yet. */
  readonly pendingKeepEndOfTurn?: readonly string[];
  /** Per-weapon damage bonuses this turn (Ibex Standard, Lightning Hawk,
   *  Custom Standard Sidearm, Coup de Grâce, ...). Keyed by instance id. */
  readonly weaponDamageBonusById?: Readonly<Record<string, number>>;
  /** Extra weapon TYPE tags granted for this turn, keyed by instance id.
   *  CW-013 Pump-Action Shotgun's "this Weapon gains the type Melee". Cleared
   *  at turn start. */
  readonly extraWeaponTags?: Readonly<Record<string, readonly string[]>>;
  /** Weapons that will be Trashed at the end of this turn (Custom Standard
   *  Sidearm, Reliable Blade). */
  readonly trashAtEndOfTurn?: readonly string[];
  /** B4M-WE-025 Remote Bomb: instance ids put into the Play Area unused, mapped
   *  to the turn number they were held on. They are NOT discarded at the end
   *  of that turn and must be used in an Explore on the following turn. */
  readonly heldWeaponTurns?: Readonly<Record<string, number>>;
  /** Weapon instances whose manual ("can") effect already fired this turn. */
  readonly usedWeaponEffectsThisTurn?: readonly string[];
  /** CW-028 Machine Gun w/ Launcher: the instance armed this turn for the
   *  "deal N to all Revealed Infected, no weapon Damage" mode. Cleared at the
   *  start of the next turn. */
  readonly armedLauncherInstanceId?: string;
  /** MA-093 Los Ganados (Handscythe): extra cards drawn at end of turn. */
  readonly pendingEndOfTurnDraws?: number;
  /** CAC-005 Combat Medic: the first-gain heal has been used this turn. */
  readonly cac005HealUsedThisTurn?: boolean;
  /** CAC-004 Resupply: the next Item gain routes to Hand this turn. */
  readonly nextItemToHand?: boolean;
  /** CIT-001 Storage Box: the player has played the box and may allocate the
   *  next end-of-turn refill draw between Inventory and the shared storage
   *  deck. The allocation prompt is raised by applyEndOfTurn. */
  readonly storageDrawPending?: boolean;
  /** CIT-001 Storage Box: the chosen number of cards to draw from storage for
   *  the current end-of-turn refill. `undefined` = not answered yet (raise the
   *  prompt); 0 is a valid "all Inventory" answer. */
  readonly pendingStorageDrawCount?: number;
  /** Reveal-time damage bonus armed for this explore (CH-017 L2 Helena and
   *  b4m-ch-011 Piers: discard at reveal for +10). -1 means "offered,
   *  awaiting an answer"; reset at turn start. */
  readonly helenaRevealBonus?: number;
  /** CH-023 David King L2: true while his Discard-Pile Knife window is open or
   *  its answer is being applied, so the parked explore is not re-offered. */
  readonly davidKnifePending?: boolean;
  /** True while a pre-reveal explore park (PR-004 / PR-007) is open or being
   *  applied, so the parked explore cannot re-offer. */
  readonly exploreChoicePending?: boolean;
  /** CE-008 Low on Ammo: the seat's answer for the current Explore. `undefined`
   *  means "not answered yet" (the park is raised when a Pistol is used);
   *  'paid' pays the printed Ammo and keeps the Pistols, 'free' pays 0 Ammo but
   *  Trashes the used Pistols at end of turn. Cleared when the Explore resolves. */
  readonly lowOnAmmoChoice?: 'free' | 'paid';
  /** cu-004 Ashley Graham L1: true while her pre-reveal park is open or being
   *  applied, so one Explore cannot re-offer (a later Explore can). */
  readonly ashleyExplorePending?: boolean;
  /** cu-004 Ashley Graham L2: Infected card ids sent to the bottom this turn,
   *  mapped to the turn number they were bottomed on. Immunity is checked
   *  against the CURRENT turn number, so it expires at the end of that turn
   *  even though the record lingers until the next turn start clears it. */
  readonly ashleyImmuneTo?: Readonly<Record<string, number>>;

  /** AC-048 Backstab: the chosen target player, resolved on the next explore. */
  readonly pendingBackstab?: { readonly targetSeat: number };
  /** AC-045 Coup de Grâce: the chosen weapon + bonus for this turn's explores. */
  readonly pendingCoupDeGrace?: { readonly weaponInstanceId: string; readonly amount: number };
  /** AM-006: the "Trash this Ammunition to gain 1 Ammo x10" on-defeat effect
   *  has already been used this turn ("this type of effect can only be applied
   *  once during your turn"). Cleared at the start of the player's next turn. */
  readonly ammoX10UpgradeUsedThisTurn?: boolean;
  /** End-of-turn recall choices (AM-007 Ammo x30, CW-025 Elephant Killer):
   *  copies this seat DECLINED to recycle at the end of this turn. Without it
   *  the end-of-turn prompt re-offers the same card forever. */
  readonly recallDeclined?: readonly string[];
  /** B4M-CH-005 L1: the "pay 1 Action to charge" Stun Rod effect is active for
   *  the rest of this turn (her Stun Rod explores get +10 Damage). */
  readonly stunRodCharged?: boolean;
  /** CAC-015 This Shit Ends Now!: while set, Weapons GAINED this turn go into
   *  the Play Area instead of the discard. Cleared at the start of the next turn. */
  readonly weaponsGainedGoToPlayArea?: boolean;
  /** CAC-015: the instance id of the first Weapon routed to the Play Area by
   *  that effect — it gets +amount Damage this turn. */
  readonly firstWeaponToPlayAreaInstanceId?: string;
  /** CAC-015: the +Damage amount for `firstWeaponToPlayAreaInstanceId`. */
  readonly firstWeaponToPlayAreaBonus?: number;
  /** CW-034 Crossbow: armed this turn. The NEXT Infected Revealed is
   *  coin-flipped — heads defeats it immediately and grants +1 Explore. */
  readonly armedCrossbowInstanceId?: string;
  /** CW-035 Scoped Colt Anaconda: XP paid this turn, buffing the first Infected
   *  Revealed (+1 Decoration, +5 Health, +5 Damage per XP). */
  readonly scopedMagnumXp?: number;
  /** CAC-013 From Bad to Worse: the pending end-of-turn target choice. */
  readonly pendingFromBadToWorse?: { readonly step: 'choosePlayer' | 'targetDiscards'; readonly actionInstanceId: string; readonly targetSeat?: number };
  /** CAC-003 Change of Outfit: the two cards chosen to trash, awaiting the
   *  Resource Area gain. `handId` comes from the hand, `discardId` from the
   *  Discard Pile. */
  readonly pendingChangeOfOutfit?: { readonly handId: string; readonly discardId: string };
  /** Back For More Assist (WE-016 Combat Gloves / WE-019 Crossbow): extra
   *  Damage granted to THIS Explore by another Player's Assist. Consumed and
   *  cleared when the parked Explore completes. */
  readonly b4mAssistBonusDamage?: number;
  /** Back For More Assist: true while the Assist window is open (or its
   *  answer is re-dispatching the parked Explore), so the window cannot open
   *  again for the same Explore. */
  readonly b4mAssistPending?: boolean;
  /** B4M-WE-021 Flash Grenades: the Revealed Infected this Explore should be
   *  put on the bottom of the Mansion instead of being battled. Set by the
   *  answer to the pre-battle prompt and consumed by the re-dispatched Explore. */
  readonly b4mFlashGrenadeBottom?: string;
  /** B4M-WE-021 Flash Grenades: set when the Player declined the choice, so the
   *  re-dispatched Explore does not offer it again. */
  readonly b4mFlashGrenadeSkip?: boolean;
  /** B4M-WE-015 Anti-Materiel Rifle: the seat's top/bottom reveal choice for
   *  the Explore being re-dispatched (true = bottom). Cleared once the reveal
   *  has been drawn. */
  readonly b4mRevealFromBottomChoice?: boolean;
  /** B4M-MA-093 Siege: Explores this seat has taken this Round. The following
   *  Round requires two Explores, so the plain "explored" seat list is not
   *  enough. */
  readonly b4mExploredThisRound?: number;
  /** B4M-MA-092 Enhanced C-Virus is attached to this Character; it cannot use
   *  Weapons for the rest of the Chapter. */
  readonly b4mCannotUseWeapons?: boolean;
  /** B4M-MA-093 Siege: the turn number whose end-of-turn Discard → Inventory
   *  offer this seat already answered, so it is not raised twice. */
  readonly b4mSiegeShuffledTurn?: number;
  /** B4M-WE-009/010: tag-scoped Damage buffs granted by a Weapon used this
   *  turn. Each entry is applied to OTHER Weapons carrying `tag` for the rest
   *  of the turn (the same-batch case is handled directly by `computeDamage`).
   *  Cleared at the seat's next turn start. */
  readonly b4mWeaponTagBonusesThisTurn?: readonly {
    readonly tag: WeaponTag;
    readonly amount: number;
    readonly sourceInstanceId: string;
  }[];
  /** CS-029 Team Up: the Round number in which the seat already drew its free
   *  card for using an Assist (undefined = not yet this game). */
  readonly b4mAssistDrawRound?: number;
  /** LO-004 Crash Site: true while the Explosive reaction window is open (or
   *  its answer is re-dispatching the parked Explore). */
  readonly b4mExplosivePending?: boolean;
  /** LO-019 Tall Oaks - Crypt: true while the pre-reveal guess window is open
   *  (or its answer is re-dispatching the parked Explore). */
  readonly b4mGuessPending?: boolean;
  /** LO-019: the number the Player guessed for the Explore currently being
   *  resolved (consumed by the post-action guess check). */
  readonly b4mPendingGuess?: number;
  /** Back For More Co-Op allocation: the revealed indices the exploring
   *  Player chose to Defeat with the pooled Damage. Set by the prompt answer
   *  and consumed by the re-dispatched Explore. */
  readonly b4mAllocationChoice?: readonly number[];
  /** Back For More Co-Op allocation: true while the prompt answer is
   *  re-dispatching the parked Explore, so neither the allocation prompt nor
   *  the Assist window opens again for the same Explore. */
  readonly b4mAllocationPending?: boolean;
  /** MA-037CM Napad (CM): the used Weapon the exploring Player chose to lower
   *  to 0 Damage this turn (consumed by the re-dispatched Explore). */
  readonly b4mZeroWeaponChoice?: string;
  /** MA-092 Enhanced C-Virus: the Character the exploring Player chose to
   *  attach it to (consumed by the re-dispatched Explore). */
  readonly b4mCvirusTargetSeat?: number;
  /** MA-092 Enhanced C-Virus: true while its pre-Explore Trash window is open
   *  (or its answer is re-dispatching the parked Explore). */
  readonly b4mCvirusTrashPending?: boolean;
  /** b4m-ch-001 Jake L1: true while his pre-Explore Gold-discard window is
   *  open (or its answer is re-dispatching the Explore). */
  readonly b4mJakeGoldPending?: boolean;
  /** b4m-ch-023 Carla L1: the Character that takes 10 Damage when the pre-
   *  defeat removal is accepted. Undefined = not answered yet; -1 = the Player
   *  chose to leave the normal defeat (so the window does not re-open). */
  readonly b4mCarlaRemoveTargetSeat?: number;
  /** b4m-ch-019 Ada L2: true while her pre-Reveal Mansion peek is open (or its
   *  answer is re-dispatching the parked Explore). */
  readonly b4mAdaPeekPending?: boolean;
  /** LOC-002 Arklay Laboratory: its "+10 damage per card gained this turn on
   *  the first explore" is armed once the ammo is actually gained. Cleared at
   *  turn start and after the explore that consumes it. */
  readonly arklayArmed?: boolean;
  /** loc-046 Birdcage Corridor: +Damage for the FIRST explore this turn
   *  (armed by onexFirstExploreDamagePer10Cost, consumed and cleared by that
   *  explore, also cleared at turn start). */
  readonly firstExploreDamageBonus?: number;
  /** Fan Locations (1X): which location instances this seat has already paid
   *  for this turn — enforces a card's "Max: once per turn". */
  readonly locationUsesThisTurn?: readonly string[];
  /** Fan Location (Terrace): the free play of the first action card gained
   *  from a market pile is still unused this turn. */
  readonly freeActionPlayAvailable?: boolean;
  /** Taxidermy Room (loc-039): the revealer may not play action cards for the
   *  rest of this turn (cleared at the next turn boundary). */
  readonly blockedActionPlaysThisTurn?: boolean;
  /** Stuffed Deer Room (loc-037): a revealed top-Inventory action card armed
   *  for a free auto-play (no Action). Consumed by the applyAction wrapper. */
  readonly pendingStuffedDeerPlayId?: string;
  /** Costume Room (loc-047): infections gained this turn (cleared at turn start). */
  readonly infectionsGainedThisTurn?: number;
  /** Entrance Hall (loc-051): weapon card ids used this turn (cleared at turn start). */
  readonly weaponTypesUsedThisTurn?: readonly string[];
  /** Elevator Room (loc-050): the once-per-turn discard has been used. */
  readonly elevatorUsedThisTurn?: boolean;
  /** Aya Brea (ch-006a / ch-006b) L2: "use an ability of another character" has
   *  already been spent this turn (cleared at the start of the next turn). */
  readonly usedAnotherCharacterThisTurn?: boolean;
  /** Aya Brea L2 grant: while set, this seat may activate ONE manual ability
   *  belonging to a character named in the list. Consumed by that activation and
   *  cleared at the turn boundary. */
  readonly borrowedAbilityFrom?: readonly string[];
  /** Fan Location (Terrace): an action card just bought that should be
   *  played immediately and for free. Consumed by applyAction. */
  readonly pendingFreeActionInstanceId?: string;
  /** Fan Location (Trevor's Tomb): the first action card played this turn
   *  still has its free repeat outstanding. */
  readonly pendingRepeatInstanceId?: string;
  /** Fan Location (Underground Passage): an action card set aside to be
   *  played automatically at the start of the seat's next turn. */
  readonly setAsideActionInstanceId?: string;
}

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------

export type Phase =
  | "setup"
  | "skillDraft" // Mercenaries: opening Skill draft (pick 1 / pass left x5, keep 3)
  | "main"       // active player spends Action/Buy/Explore tokens in any order
  | "turnEnd"    // discard play area + hand, draw 5
  | "gameOver";

/** Mercenaries: an explore-time "can" Skill declared before the explore and
 *  consumed by it (Giant Killing LV.2/3, Reversal LV.3, Weapon Master LV.3,
 *  Maximizer LV.3). */
export type PendingSkillEffect =
  | { readonly kind: 'giantKillingPlusDamage'; readonly amount: number }
  | { readonly kind: 'giantKillingAllWeaponsPlusDamage'; readonly amount: number }
  | { readonly kind: 'reversalBonusPerCharacterDamage' }
  | { readonly kind: 'duplicateWeaponEffect'; readonly weaponInstanceId: string }
  | { readonly kind: 'removeXpForWeaponDamage'; readonly weaponInstanceId: string; readonly amount: number }
  // Reactive Mercenaries Skills (SK-008 Luck LV.2, SK-010 Toughness LV.1,
  // SK-012 Toughness LV.3). The engine cannot interrupt a resolved combat, so
  // these are DECLARED during the player's turn (useSkill) and consumed by the
  // next qualifying event; the Skill's XP is removed when the reaction fires.
  | { readonly kind: 'negateNextDamage'; readonly skillInstanceId: string }
  | { readonly kind: 'negateNextInfectedEffect'; readonly skillInstanceId: string }
  | { readonly kind: 'redirectNextInfectedEffect'; readonly skillInstanceId: string; readonly targetSeat: number };

/** Mercenaries opening draft: 5 cards each, pick 1 and pass left for 5 rounds,
 *  then keep 3 of the 5 chosen. Driven entirely by chooseOption prompts. */
export interface SkillDraftState {
  /** Face-down Skill cards not yet dealt. */
  readonly deck: readonly string[];
  /** Current hand per seat (the cards being drafted this round). */
  readonly hands: Readonly<Record<number, readonly string[]>>;
  /** Cards each seat has chosen so far. */
  readonly kept: Readonly<Record<number, readonly string[]>>;
  /** Cards each seat will pass left at the end of the round. */
  readonly pendingPass: Readonly<Record<number, readonly string[]>>;
  /** 0-based round (0..4); each round the hands shrink by one. */
  readonly round: number;
  /** Seat whose pick is pending. */
  readonly pickSeat: number;
  /** 'pick' = pick 1 of hand; 'keep' = keep 3 of the 5 chosen. */
  readonly step: 'pick' | 'keep';
  /** Seat whose keep-pick is pending. */
  readonly keepSeat: number;
  /** How many cards the current keep seat has already kept (0..keepTarget). */
  readonly keepPicks: number;
  /** Final kept cards per seat (filled during the keep step). */
  readonly final: Readonly<Record<number, readonly string[]>>;
  /** Cards to keep: 3 normally, 2 with the Partner Modification ("each
   *  Character a Player controls can only have 1 Skill"). */
  readonly keepTarget: number;
}

// ---------------------------------------------------------------------------
// Back For More: Co-Op Campaign state
// ---------------------------------------------------------------------------

/** Co-Op Story Mode round tracker (B4M p.26). */
export interface B4mRoundState {
  /** 1-based Round number. */
  readonly number: number;
  /** First N Rounds allow skipping Explore (2; 4 in Easy Mode). */
  readonly safeRounds: number;
  /** Round from which every Player must Explore at least once (safeRounds + 1). */
  readonly mandatoryFrom: number;
  /** Seats that have Explored this Round. */
  readonly exploredThisTurn: readonly number[];
  /** turnNumber that started this Round (used to detect the wrap-around). */
  readonly startTurnNumber: number;
  /** Seat order for this Round. `undefined` = ascending seat order (the
   *  default). MA-006 shuffles it for the Round after it is Revealed. */
  readonly order?: readonly number[];
}

/** The split Mansion structure from B4M p.28. `mansionDeck` stays the flat,
 *  authoritative top-to-bottom list; this records the chapter structure and
 *  the side/removed cards around it. */
export interface B4mMansionState {
  readonly phase: 'partA' | 'locationB' | 'partB' | 'finalBattle';
  /** Instance id of the face-up Location A (registered in `cards`). */
  readonly locationA?: string;
  /** Instance id of the still face-down Location B (until it is revealed). */
  readonly locationB?: string;
  /** Side cards live outside the Mansion until an effect asks for them. */
  readonly side: readonly string[];
  /** LO-006 "remove the Mansion from the game". */
  readonly removedMansion?: boolean;
}

/** The Location card currently face up next to the Mansion. */
export interface B4mActiveLocationState {
  readonly instanceId: string;
  readonly cardId: string;
  /** Location counters (Flood / Corrupted / …) keyed by counter name. */
  readonly counters: Readonly<Record<string, number>>;
}

/** One card in the Countdown Area (B4M p.29). */
export interface B4mCountdownEntry {
  readonly instanceId: string;
  readonly cardId: string;
  readonly timeCounters: number;
  /** Damage already marked on the card; persists between turns. */
  readonly damage: number;
  /** True once its Time Counters hit 0 and it joined a battle. */
  readonly revealed: boolean;
  /** Final Battle BOSSes return to the Countdown Area when not Defeated;
   *  this remembers how many Time Counters the previous return used (LO-006
   *  puts Ustanak back with one fewer each time). */
  readonly returnCounters?: number;
}

/** Mercenary Mode team composition (Premier rulebook p.10 / B4M p.24). */
export type MercenaryTeamMode = 'ffa' | '2v2' | '1v3';

/** Mercenaries difficulty mansion (RE5 rulebook pp.10-11 / Scenario Booklet
 *  v2 p.3): a curated alternative to the full Mercenaries mansion. "The Cult"
 *  is Easy, "Tribal Technology" Normal, "Majini Rock" Hard. Each ends the Story
 *  Mode game when its BOSS, Red Executioner (MA-078), is Defeated. */
export type MercenaryDifficulty = 'theCult' | 'tribalTechnology' | 'majiniRock';

/** One Mercenary Mode team (B4M p.24-25). */
export interface B4mMercenaryTeam {
  /** Seats on this team, in seat order. */
  readonly seats: readonly number[];
  /** Instance ids of the cards sitting in this Team's Combo Pile. */
  readonly comboPile: readonly string[];
  /** Accumulated Combo score (Σ printed Decorations × card count per Round). */
  readonly score: number;
  /** Did this Team Defeat at least one Infected during the current Round? */
  readonly defeatedThisRound: boolean;
}

/** Mercenary Mode tracker: teams, Combo Piles and the shared turn pool. */
export interface B4mMercenaryState {
  /** Which rulebook the mode follows: Back For More or Premier. */
  readonly mode?: 'b4m' | 'premier';
  readonly teams: readonly B4mMercenaryTeam[];
  /** Turns left in the shared pool (7 × Players B4M; 15 Premier). */
  readonly turnsRemaining: number;
  /** Turns the table started with (before Time Bonus cards). */
  readonly initialTurns: number;
  /** Extra turns granted by Time Bonus cards (informational). */
  readonly bonusTurns: number;
}

/** Civilian tokens created by LO-009 / LO-014. */
export interface B4mCivilianState {
  readonly locationInstanceId: string;
  readonly hp: number;
  readonly rescued: boolean;
  readonly sourceCardId: string;
}

/**
 * Back For More ASSIST window (B4M p.27). An Explore is parked before it
 * spends anything, because another Player may use an ASSIST card when the
 * first Infected is Revealed. `queue` holds the other seats still to be
 * offered, in seat order; eligible cards are the front seat's Assist cards.
 */
/** LO-004 Crash Site: when a Character Explores, one other Player may discard
 *  a hand card and remove an Explosive in the Resource Area from the game to
 *  make the explorer take 10 Damage and deal +10 Damage this turn. */
export interface B4mExplosiveAsk {
  readonly exploreSeat: number;
  readonly action: Extract<Action, { type: 'explore' }>;
  /** Other seats still to be offered, in seat order. */
  readonly queue: readonly number[];
}

/** LO-019 Tall Oaks - Crypt: the Explore is parked while the exploring Player
 *  guesses the total Decorations of the card(s) about to be Revealed. */
export interface B4mGuessAsk {
  readonly exploreSeat: number;
  readonly action: Extract<Action, { type: 'explore' }>;
}

/** B4M-WE-021 Flash Grenades: the Explore is parked while the exploring Player
 *  decides whether to put the Revealed Infected (still on top / undrawn) on
 *  the bottom of the Mansion instead of battling it. */
export interface B4mFlashGrenadeAsk {
  readonly exploreSeat: number;
  readonly action: Extract<Action, { type: 'explore' }>;
  readonly infectedInstanceId: string;
}

/** B4M-WE-015 Anti-Materiel Rifle: the Explore is parked while the exploring
 *  Player chooses to Reveal from the top or the bottom of the Mansion. */
export interface B4mRevealDirectionAsk {
  readonly exploreSeat: number;
  readonly action: Extract<Action, { type: 'explore' }>;
}

/** b4m-ch-019 Ada L2: at full Health, exploring with a Bow parks the Explore
 *  so she can look at the Mansion's top card and leave it or move it one card
 *  down before the Reveal. */
export interface B4mAdaPeekAsk {
  readonly exploreSeat: number;
  readonly action: Extract<Action, { type: 'explore' }>;
}

export interface B4mAssistAsk {
  /** The seat whose turn / Explore this is (the Assist user must be another). */
  readonly exploreSeat: number;
  /** The parked Explore action, re-dispatched once every seat has answered. */
  readonly action: Extract<Action, { type: 'explore' }>;
  /** The Mansion Infected that triggered the window (still on top / undrawn). */
  readonly infectedInstanceId: string;
  /** Other seats still to be offered, in seat order. */
  readonly queue: readonly number[];
  /** Accumulated +Damage from accepted WE-016 / WE-019 Assists. */
  readonly bonusDamage: number;
}

/** One revealed Infected in the Back For More Co-Op allocation prompt. */
export interface B4mAllocationChoiceTarget {
  readonly index: number;
  readonly cardId: string;
  readonly hp: number;
  readonly attack: number;
  readonly cannotDefeat: boolean;
  readonly splashDefeated: boolean;
}

/**
 * Transient result of the throwaway "preview" Explore that computes the
 * allocation choices before the real Explore runs. Never persisted: the
 * engine strips it from the state it returns.
 */
export interface B4mAllocationPreview {
  readonly needed: boolean;
  readonly damage: number;
  readonly targets: readonly B4mAllocationChoiceTarget[];
  /** Feasible Defeat sets (revealed indices), best first; `[]` = Defeat none. */
  readonly options: readonly (readonly number[])[];
}

/** One selectable allocation in the Co-Op multiple-Infected prompt. */
export interface B4mAllocationChoice {
  readonly label: string;
  readonly indices: readonly number[];
}

/**
 * Back For More Co-Op multiple-Infected allocation (B4M p.26). The pooled
 * Damage can Defeat only some of the revealed Infected, so the exploring
 * Player chooses which ones; the parked Explore is then re-dispatched with
 * `PlayerState.b4mAllocationChoice` set.
 */
export interface B4mAllocationAsk {
  /** The seat whose Explore is parked (it answers the prompt). */
  readonly exploreSeat: number;
  /** The parked Explore action, re-dispatched once the choice is made. */
  readonly action: Extract<Action, { type: 'explore' }>;
  readonly choices: readonly B4mAllocationChoice[];
}

/**
 * MA-037CM Napad (CM): "lower the Damage of 1 Weapon the Exploring Character
 * is using to 0 during this turn." The Explore is parked after the Reveal is
 * known but before the battle math, and re-dispatched with
 * `PlayerState.b4mZeroWeaponChoice` set.
 */
export interface B4mZeroWeaponAsk {
  readonly exploreSeat: number;
  readonly action: Extract<Action, { type: 'explore' }>;
  /** The used Weapon instances the Player may choose from. */
  readonly weapons: readonly string[];
}

/** Transient result of the throwaway preview run that detects MA-037CM. */
export interface B4mZeroWeaponPreview {
  readonly weapons: readonly string[];
}

/**
 * MA-092 Enhanced C-Virus: "1 Player must attach it to their Character."
 * The Explore is parked once the Reveal is known and re-dispatched with
 * `PlayerState.b4mCvirusTargetSeat` set.
 */
export interface B4mCvirusAsk {
  readonly exploreSeat: number;
  readonly action: Extract<Action, { type: 'explore' }>;
  /** Every seated Character, including Permanently Defeated ones. */
  readonly seats: readonly number[];
}

/** Transient result of the throwaway preview run that detects MA-092. */
export interface B4mCvirusPreview {
  readonly seats: readonly number[];
}

/** MA-092 Enhanced C-Virus: the carrier's pre-Explore Trash window parks the
 *  Explore until the Trash choice is made (the bonus applies to this Explore). */
export interface B4mCvirusTrashAsk {
  readonly exploreSeat: number;
  readonly action: Extract<Action, { type: 'explore' }>;
}

/** b4m-ch-001 Jake L1: before Jake Explores, another Player may discard a
 *  Gold-icon card for +10 Damage this turn. The Explore parks until the second
 *  Player answers; the choice repeats on every Jake Explore. */
export interface B4mJakeGoldAsk {
  readonly exploreSeat: number;
  readonly action: Extract<Action, { type: 'explore' }>;
}

/** b4m-ch-023 Carla L1: before a defeated Infected resolves its on-defeat
 *  abilities, Carla chooses to remove it from the game (then deal 10 Damage to
 *  a Character) or leave the normal defeat. */
export interface B4mCarlaAsk {
  readonly exploreSeat: number;
  readonly action: Extract<Action, { type: 'explore' }>;
}

/** Transient result of the throwaway preview run that detects a defeat Carla
 *  could turn into a removal. Never persisted. */
export interface B4mCarlaPreview {
  readonly defeatedIds: readonly string[];
}

export interface GameState {
  /** Bumped on every applied action; used for sync/optimistic UI. */
  readonly version: number;
  readonly seed: number;
  /** Monotonic RNG state (seeded; advanced by every random draw). */
  readonly rngState: number;

  readonly phase: Phase;
  readonly activeSeat: number;
  readonly turnNumber: number;

  readonly seats: readonly PlayerState[];

  /** Resource Area: fixed piles keyed by pileId (18 in First Timer). */
  readonly marketPiles: Readonly<Record<string, MarketPile>>;

  /** Pile membership recorded at setup (pileId -> card ids in its spec).
   *  Lets a trashed/played card find its home pile even when that pile is
   *  currently empty — a contents scan alone loses it. Optional so
   *  hand-built states keep working via the contents scan alone. */
  readonly marketPileCardIds?: Readonly<Record<string, readonly string[]>>;

  /** Mansion deck, top = index 0 (Infected + tokens + Yellow Herbs). Cards
   *  sent to the bottom are appended to the END of this same list. */
  readonly mansionDeck: readonly string[];

  /** Fan "Locations": face-down location deck, top = index 0. A location on
   *  top is revealed (flipped face-up) the next time the Mansion is explored;
   *  its On Reveal effect fires at that moment. */
  readonly locationDeck?: readonly string[];

  /** Custom item CIT-001 Storage Box: the shared face-down storage deck.
   *  Top = index 0 (same convention as the other decks). It starts empty and
   *  is fed by the Storage Box; any player may draw from it while the box is
   *  active for them. */
  readonly storage?: readonly string[];

  /** Mirror Corridor (fan Location): Infected revealed while this is set have
   *  their Health reduced to `max(min, hp − amount)`, for THIS turn only. */
  readonly infectedHpReductionThisTurn?: { readonly amount: number; readonly min: number };
  /** Fan Location (Attic Landing): Infected revealed this turn get +amount Health. */
  readonly infectedHpBonusThisTurn?: number;
  /** END-OF-TURN PHASE: the seat that must resolve its post-turn choice
   *  before the next turn starts (Art Supply Room's trash). */
  readonly pendingEndPhaseSeat?: number;
  /** Cards the seat has already chosen to trash in this phase. */
  readonly postTurnTrashIds?: readonly string[];
  /** Fan Location (Bar): Resource Area piles carrying an XP token. */
  readonly xpTokens?: readonly string[];
  /** Storeroom (loc-030): investors who have taken their final extra turn
   *  after the base game ended (the game holds open until all are recorded). */
  readonly storeroomFinalTurnsTaken?: readonly number[];
  /** Suspended Ceiling Room (loc-038): the revealer's per-turn health-loss cap
   *  (baseline HP at reveal; cumulative loss clamped to `cap`). */
  readonly healthLossCapThisTurn?: { readonly seat: number; readonly baseline: number; readonly cap: number };
  /** Batch 10: XP stored ON location cards (Greenhouse/Helipad/Exhibition),
   *  keyed by location instance id. Seeded by Setup effects on reveal. */
  readonly locationXp?: Readonly<Record<string, number>>;
  /** Dining Hall (loc-049): XP tokens stored on supply piles, keyed by pile id
   *  (a count, unlike the presence-only xpTokens). */
  readonly pileXp?: Readonly<Record<string, number>>;
  /** Greenhouse (loc-042): +damage armed for the seat's FIRST explore this turn. */
  readonly greenhouseDamageBonus?: { readonly seat: number; readonly amount: number };
  /** Fan Location (Bedroom): the seat that may not reveal Mansion cards
   *  this turn (the card says "You", so it is seat-scoped). */
  readonly mansionRevealBlockedSeat?: number;

  /** Revealed locations, in reveal order. `cubes` maps seat -> number of
   *  investment cubes on that card (GLOBAL / 1X cards carry none). */
  readonly locations?: ReadonlyArray<{
    readonly instanceId: string;
    readonly cubes: Readonly<Record<number, number>>;
    /** Seat that revealed it — GLOBAL cards may scope an effect to this seat. */
    readonly revealedBy?: number;
  }>;

  /** Removed-from-game cards. */
  readonly removed: readonly string[];

  /** Transient within-action marker: instance ids an effect explicitly
   *  removed from the game (e.g. MA-020/MA-089 pile-top removals). The
   *  trash-to-pile choke point skips these and clears the field, so an
   *  explicit removal is never "helpfully" returned to its pile. */
  readonly explicitlyRemovedIds?: readonly string[];

  /** EV-002 Nemesis Pursuit: while set, every Infected battled this turn gets
   *  +hp Health and +attack Damage. Set when the event is revealed, cleared at
   *  the start of the next turn. */
  readonly infectedBuffThisTurn?: {
    readonly hp: number;
    readonly attack: number;
  };

  /** AH-001 Abandon All Hope: when true, if the Boss (endInfectedCardId) is
   *  revealed while Exploring and not Defeated, player can shuffle it into
   *  top 10 of Mansion instead of normal disposition. Cleared at turn end. */
  readonly storyModeBossShuffleActive?: boolean;

  /** CE-004 Survival Horror: true when the d6 has been rolled this turn.
   *  Prevents re-rolling when the explore action is re-dispatched after the
   *  prompt is resolved. Cleared at turn start. */
  readonly survivalHorrorRolledThisTurn?: boolean;

  /** TUA-001 Tyrant Ultimate Abyss: weapon types disabled this turn (set by
   *  the d6 roll on reveal). Cleared at turn start. */
  readonly disabledWeaponTypesThisTurn?: ReadonlyArray<string>;

  /** Track which start-of-turn abilities have been used this turn.
   *  Key: ability kind string (e.g. 'turnStartDrawThenDiscardCard').
   *  Prevents the same ability from being used again via the action button.
   *  Cleared at turn start. */
  readonly usedStartOfTurnAbilities?: Readonly<Record<string, boolean>>;

  /** B4M CH-008 Chris L1: an Infected has dealt Damage since the round
   *  began (the turn circled back to the first living player). Cleared at
   *  each new round. */
  readonly infectedDamageThisRound?: boolean;

  /** B4M-CH-004 L2: the Characters healed so far THIS turn, keyed
   *  `<seat>:<main|partner>` so a Character healed twice still counts once.
   *  Tracked by diffing Health before/after an action and at turn start.
   *  Cleared at turn start. */
  readonly healedCharactersThisTurn?: readonly string[];

  /** Unofficial Expansion: the shared counter supply by the board (instance
   *  ids). A counter cycles between here and a Character's `counters`; when
   *  the Character dies it returns here ("return to the Resource Area"). */
  readonly supply?: readonly string[];

  /** Mansion attachment event cards currently active (instance ids). Mode 1
   *  holds at most 1 card (new replaces old); mode 2 allows multiple. */
  readonly mansionAttachments?: readonly string[];
  /** Mansion attachment mode: 1 = single (new replaces old), 2 = multiple allowed.
   *  Set from room config; overrides per-card attachmentMode. */
  readonly mansionAttachmentMode?: 1 | 2;
  /** Per-attachment trash counters (for effects like Rampage that remove
   *  themselves after trashing N cards). Keyed by attachment instance id. */
  readonly attachmentTrashCounts?: Readonly<Record<string, number>>;

  /** Outbreak: the Infection Deck (face down above the Mansion). */
  readonly infectionDeck?: readonly string[];
  /** Scenario win trigger: the game ends when this Infected is Defeated
   *  (Outbreak: Tyrant T-002, ma-041). */
  readonly endInfectedCardId?: string;

  /** Versus Mode (Game Mode 3): no Mansion; an Explore is spent Attacking
   *  another Character. A defeat awards 1 Decoration and the defeated
   *  Character is flipped face down (no permanent death); 3 Decorations win. */
  readonly versusMode?: boolean;

  /** Speed Mini-Game (RE5 Mercenaries Game Mode 3, rulebook pp.33-35). When
   *  present, the game is the self-contained 2-player Speed race: this sub-
   *  structure holds ALL mini-game state (its own cards/players/stacks) and the
   *  main seats/cards/mansion are unused stubs. applyAction/validate/checkWin/
   *  enumerate branch on it; the rest of the turn machinery is bypassed. */
  readonly speedMini?: SpeedGameState;

  /** Every card instance, keyed by instanceId. */
  readonly cards: Readonly<Record<string, CardInstance>>;

  /** Card database, keyed by cardId — the static defs the engine reads
   *  (cost, damage, ammoReq, effects). Populated at setup from the card
   *  data; kept in state so validate/apply are self-contained. */
  readonly cardDefs: Readonly<Record<string, CardDef>>;

  /** Decisions awaiting a player (targeting, optional effects). */
  readonly prompts: readonly Prompt[];

  /** Winner seat(s) once phase === "gameOver". */
  readonly winners: readonly number[];
  readonly endReason?: "uroborosDefeated" | "allPlayersDead" | "allInfected" | "sherryLastAlive" | "scenarioInfectedDefeated" | "coopBossDefeated" | "coopPermanentDefeat" | "mercenaryScore" | "versusVictory" | "speedMini";

  /** Reactive trash window (AC-018, Jill L2, AC-042): pending off-turn reaction. */
  readonly reactiveTrashWindow?: {
    readonly kind: 'uroborosInjection' | 'jillFlashGrenade' | 'fightOrFlight' | 'cw013SelfDamage' | 'b4mBreakout' | 'alfredAshford';
    readonly triggeringSeat: number;
    readonly revealedInstanceId: string;
  };
  /** AC-050 Resuscitate: a Character was saved from a lethal hit and is at 10
   *  HP pending a Resuscitate holder's decision; `downSnapshot` is the state to
   *  restore if nobody trashes the card. */
  readonly pendingResuscitate?: {
    readonly seat: number;
  };
  /** Flash Grenade reactive defeat: instance ID of infected defeated by Flash Grenade. */
  readonly flashGrenadeDefeatedInstanceId?: string;
  /** Pending explore awaiting reactive responses (Las Plagas Flash Grenade). */
  readonly pendingExplore?: {
    readonly seat: number;
    readonly revealedInstanceId: string;
    readonly outcome: 'defeated' | 'notDefeated';
    readonly decorations: number;
    /** Decorations gained from the defeated Infected (applied on resolution). */
    readonly decorationDelta: number;
    readonly damageTaken: number;
    readonly newPlayer: PlayerState;
    readonly mansionDeck: readonly string[];
    readonly rngState: number;
    /** AC-042 Fight or Flight: the exploring player's pre-explore state, used to
     *  cancel the explore when the revealed Infected is stronger. */
    readonly prePlayer?: PlayerState;
    /** AC-042: the exploring Character's Health at reveal time. When the
     *  revealed Infected's Health exceeds this, the explore is cancelled. */
    readonly revealHpThreshold?: number;
    /** The weapons the exploring player used, so a deferred resolution can
     *  still apply "on defeat with weapon tag" abilities. */
    readonly weaponIds?: readonly string[];
    /** The exact arguments the explore was resolved with. A deferred explore
     *  must be able to RE-RESOLVE — AC-018 Uroboros Injection changes the
     *  revealed Infected's Health by +20, which can flip the outcome. */
    readonly exploreParams?: import('./engine/explore').ExploreParams;
    /** True when the explore was an unconditional auto-defeat (Rocket
     *  Launcher / Crossbow). A re-resolve must not flip that. */
    readonly autoDefeat?: boolean;
    /** cch-002 Alfred Ashford: stage mask (1 = L1 used, 2 = L2 used) for the
     *  explore chain currently deferred; carried across re-dispatches via
     *  `alfredExploreStages` below. */
    readonly alfredStagesDone?: number;
    /** cch-002 Alfred Ashford: who led the deferred explore, for re-dispatch. */
    readonly alfredLeader?: 'main' | 'partner';
  };
  /** cch-002 Alfred Ashford: stages already used by an explore chain that is
   *  being re-dispatched after Alfred's window. Keyed by the log seq the
   *  re-dispatched explore will receive, so a stale value left on a completed
   *  state is ignored by later, unrelated explores. */
  readonly alfredExploreStages?: {
    readonly afterSeq: number;
    readonly mask: number;
  };
  /** cch-002 Alfred Ashford (multi-explore): the explore is parked after all
   *  mansion cards are revealed (expansion loop complete) but before any
   *  reveal effects or battle math, on the pre-explore snapshot. Answering
   *  re-dispatches the parked explore (L1: chosen card bottomed first; L2:
   *  exploreCount + 1), so the reveal sequence replays deterministically. */
  readonly alfredMultiExplore?: {
    readonly seat: number;
    readonly alfredSeat: number;
    readonly weaponIds: readonly string[];
    readonly exploreCount: number;
    readonly leader?: 'main' | 'partner';
    readonly revealedIds: readonly string[];
    readonly stagesDone: number;
  };
  /** CH-023 David King L2: an explore PARKED while his Discard-Pile Knife window
   *  is open. The answer handler re-dispatches `action`, so the extra weapon is
   *  part of the same combat (same pre-reveal park shape as CH-017 Helena). */
  readonly davidKnifeAsk?: {
    readonly seat: number;
    readonly action: Action;
  };
  /** Pre-reveal explore parks shared by PR-004 Jim Chapman L1 (coin flip) and
   *  PR-007 Alyssa Ashcroft L1 (pay Ammo for +damage): both change THAT combat,
   *  so the explore must be decided before it resolves. CE-008 Low on Ammo also
   *  parks (free Pistols vs paying) because the answer changes the Ammo spent
   *  and the end-of-turn Trash list. */
  readonly exploreChoiceAsk?: {
    readonly seat: number;
    readonly action: Action;
    readonly kind: 'jimCoinFlip' | 'alyssaPayAmmo' | 'lowOnAmmo';
  };
  /** cu-004 Ashley Graham L1: an Explore PARKED while her "receive 10 Damage
   *  to bottom the revealed Infected" window is open. The answer handler
   *  bottoms the card (or not) and re-dispatches `action`, so the next card
   *  becomes this Explore's reveal. */
  readonly ashleyAsk?: {
    readonly seat: number;
    readonly action: Action;
  };
  /** PR-006 Yoko Suzuki L2: a lethal hit was substituted, so the end-of-action
   *  hook lowers this seat's Maximum Health and heals it to full. Recorded here
   *  because damage sites rebuild the seat from a pre-damage snapshot and would
   *  otherwise drop the new Maximum Health. */
  readonly lethalSubstitution?: {
    readonly seat: number;
    readonly maxHp: number;
  };
  readonly log: readonly LoggedAction[];

  /** Mercenaries Skill System: master toggle for this game. */
  readonly skillSystem?: boolean;
  /** Mercenaries: face-down Skill deck remaining in the opening draft. */
  readonly skillDeck?: readonly string[];
  /** Mercenaries: the opening draft in progress (phase === "skillDraft"). */
  readonly skillDraft?: SkillDraftState;

  // -- Back For More: Co-Op campaign --------------------------------------
  /** Present only for Back For More scenarios. Round/safe-round tracking. */
  readonly b4mRound?: B4mRoundState;
  /** MA-006 J'avo Militia (Rifle): the next Round shuffles its turn order. */
  readonly b4mRandomTurnNextRound?: boolean;
  /** The split Mansion structure + Side pile. */
  readonly b4mMansion?: B4mMansionState;
  /** The Location card currently face up next to the Mansion. */
  readonly b4mActiveLocation?: B4mActiveLocationState;
  /** Countdown Area cards, top = index 0. */
  readonly b4mCountdown?: readonly B4mCountdownEntry[];
  /** Civilian tokens created by Location cards. */
  readonly b4mCivilians?: readonly B4mCivilianState[];
  /** Mercenary Mode teams / Combo Piles / turn pool. */
  readonly b4mMercenary?: B4mMercenaryState;
  /** A Location's "all Players lose the Game" clause fired (LO-003/017/019
   *  Key Item thresholds). Checked by `checkWinBase`. */
  readonly b4mForcedLoss?: boolean;
  /** LO-023 Aircraft Carrier: the two groups fixed at setup. Assist effects
   *  cannot cross group boundaries. */
  readonly b4mGroups?: readonly (readonly number[])[];
  /** Campaign points banked by each seat (Skills bought between Chapters). */
  readonly b4mCampaignPoints?: Readonly<Record<number, number>>;
  /** True while the current chapter is in Easy Mode (4 safe Rounds). */
  readonly b4mEasyMode?: boolean;
  /** Cards removed by Location / Side effects for the rest of the chapter. */
  readonly b4mRemoved?: readonly string[];
  /** Set once a Chapter 3 Location has summoned its Final Battle BOSS, so the
   *  trigger cannot fire twice. */
  readonly b4mLocationBossSpawned?: string;
  /** LO-015 Family Catacombs: Zombies get +10 Damage until this turn number
   *  (exclusive). Set by a not-Defeated Shrieker. */
  readonly b4mZombieAttackBonusUntilTurn?: number;
  /** B4M-MA-093 Siege: the Round numbers it modifies. That Round grants +1
   *  Buy and waives the mandatory Explore; the following Round grants +1
   *  Explore and requires two. `startRoundTurn` is the turn whose start
   *  begins the Siege Round ("at the end of this turn, start a new Round"),
   *  so the Round rolls over even when the reveal did not happen on the last
   *  seat of the current Round. See b4mApplySiege / b4mTurnStart. */
  readonly b4mSiege?: {
    readonly noMandatoryRound: number;
    readonly buyRound: number;
    readonly exploreRound: number;
    readonly doubleMandatoryRound: number;
    readonly startRoundTurn?: number;
  };
  /** Back For More ASSIST window: an Explore parked awaiting another
   *  Player's `when: 'infectedRevealed'` Assist (B4M p.27). */
  readonly b4mAssistAsk?: B4mAssistAsk;
  /** LO-004 Crash Site: the Explore parked awaiting another Player's optional
   *  Explosive reaction. */
  readonly b4mExplosiveAsk?: B4mExplosiveAsk;
  /** LO-004 Crash Site: the turn number that already used the once-per-turn
   *  reaction. */
  readonly b4mExplosiveUsedTurn?: number;
  /** LO-019 Tall Oaks - Crypt: the Explore parked while the exploring Player
   *  guesses the Decorations of the reveal. */
  readonly b4mGuessAsk?: B4mGuessAsk;
  /** B4M-WE-021 Flash Grenades: the single-card Explore parked while the
   *  exploring Player decides whether to put the Revealed Infected on the
   *  bottom of the Mansion instead of battling it. */
  readonly b4mFlashGrenadeAsk?: B4mFlashGrenadeAsk;
  /** B4M-WE-015 Anti-Materiel Rifle: the Explore parked while the exploring
   *  Player chooses the top or bottom of the Mansion. */
  readonly b4mRevealDirectionAsk?: B4mRevealDirectionAsk;
  /** LO-019: every guess since the previously Revealed Event was correct. */
  readonly b4mGuessAllCorrect?: boolean;
  /** LO-002 / LO-017: the Round number in which a Player last shuffled a
   *  Resource Pile (once per Round). */
  readonly b4mPileShuffledRound?: number;
  /** Back For More Co-Op allocation prompt: the Explore is parked until the
   *  exploring Player chooses which revealed Infected the pooled Damage
   *  Defeats (B4M p.26). */
  readonly b4mAllocationAsk?: B4mAllocationAsk;
  /** MA-037CM: the Explore is parked while the exploring Player picks the
   *  Weapon whose Damage drops to 0 for this turn. */
  readonly b4mZeroWeaponAsk?: B4mZeroWeaponAsk;
  /** Transient: set only on the throwaway state passed to the preview run so it
   *  stops once MA-037CM is known to be part of the Reveal. */
  readonly b4mZeroWeaponPreviewMode?: boolean;
  /** Transient: the preview run's weapon list, read and discarded by the
   *  caller. Never persisted. */
  readonly b4mZeroWeaponPreview?: B4mZeroWeaponPreview;
  /** MA-092: the Explore is parked while the exploring Player chooses which
   *  Character the Enhanced C-Virus attaches to. */
  readonly b4mCvirusAsk?: B4mCvirusAsk;
  /** Transient: set only on the throwaway preview run so it stops once MA-092
   *  is known to be part of the Reveal. */
  readonly b4mCvirusPreviewMode?: boolean;
  /** Transient: the preview run's seat list, read and discarded by the caller.
   *  Never persisted. */
  readonly b4mCvirusPreview?: B4mCvirusPreview;
  /** MA-092: the carrier's pre-Explore Trash window parks the Explore. */
  readonly b4mCvirusTrashAsk?: B4mCvirusTrashAsk;
  /** b4m-ch-001 Jake L1: the pre-Explore Gold-discard window parks the Explore. */
  readonly b4mJakeGoldAsk?: B4mJakeGoldAsk;
  /** b4m-ch-019 Ada L2: the pre-Reveal Bow peek parks the Explore. */
  readonly b4mAdaPeekAsk?: B4mAdaPeekAsk;
  /** b4m-ch-023 Carla L1: the pre-defeat removal choice parks the Explore. */
  readonly b4mCarlaAsk?: B4mCarlaAsk;
  /** Transient: set only on the throwaway preview run so it stops once the
   *  Explore is known to Defeat an Infected Carla could remove. */
  readonly b4mCarlaPreviewMode?: boolean;
  /** Transient: the preview run's defeated ids, read and discarded by the
   *  caller. Never persisted. */
  readonly b4mCarlaPreview?: B4mCarlaPreview;
  /** Transient: set only on the throwaway state passed to the preview run of
   *  an Explore, so it stops at the allocation point instead of resolving. */
  readonly b4mAllocationPreviewMode?: boolean;
  /** Transient: the preview run's allocation data, read and discarded by the
   *  caller. Never persisted. */
  readonly b4mAllocationPreview?: B4mAllocationPreview;
}

/** Where an ability/effect revealed a card from, for the client's reveal overlay. */
export type CardRevealPile =
  | 'mansion'
  | 'inventory'
  | 'hand'
  | 'discard'
  | 'market'
  | 'deck';

/**
 * ENGINE-FILLED: one card an ability or effect revealed during an action.
 *
 * Attached to the action's log entry so the client can pause and show the
 * card. A peek (Ada's Mansion look, the PDA, Master of Unlocking, …) leaves
 * the card in its pile, so there is NO zone diff for the client to observe —
 * the engine has to hand the reveal over explicitly.
 */
export interface CardReveal {
  readonly instanceId: string;
  readonly pile: CardRevealPile;
  /** Seat whose pile the card came from (defaults to the acting seat). */
  readonly ownerSeat?: number;
}

export interface LoggedAction {
  readonly seq: number;
  readonly action: Action;
  /** ENGINE-FILLED, never client-sent: cards this action revealed through an
   *  ability or effect. Absent on logs written before this field existed. */
  readonly reveals?: readonly CardReveal[];
}

/**
 * ENGINE-FILLED: the resolved outcome of an Outbreak attack, recorded on the
 * logged `attack` action so the client can show the same battle-line reveal it
 * uses for an explore (attacker party + cards used + the target Character).
 */
export interface AttackResult {
  /** Health the target actually lost to this hit. */
  readonly damage: number;
  /** Target Health after the hit (pre-hit while a damage-reduction prompt is
   *  still open — the amount is held until the choice is answered). */
  readonly targetHp: number;
  readonly targetMaxHp: number;
  /** True when the hit reduced the target to 0 Health (a normal Character is
   *  downed; an Infected Character is killed permanently). */
  readonly targetDefeated: boolean;
  /** Damage the attacker took back from a surviving Infected Character. */
  readonly counterDamage: number;
  /** The single Weapon of a legacy one-Weapon attack (`weaponInstanceId`).
   *  New attacks record the full list in `usedWeaponIds`. */
  readonly usedWeaponId?: string;
  /** Every Weapon selected for this attack, in use order (an explore-style
   *  attack can use several). Infected attackers list their Infection cards
   *  through `usedInfectionCardIds` instead. */
  readonly usedWeaponIds?: readonly string[];
  /** Infection cards an Infected attacker spent on this attack (all at once). */
  readonly usedInfectionCardIds?: readonly string[];
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export type Action = 
  | { readonly type: "startGame"; readonly setup: GameSetup } 
  | { readonly type: "playActionCard"; readonly seat: number; readonly instanceId: string; readonly isFreeRepeat?: boolean; readonly isFreePlay?: boolean }
  | { readonly type: "playItem"; readonly seat: number; readonly instanceId: string; readonly healTarget?: "main" | "partner" }
  | { readonly type: "playAmmo"; readonly seat: number; readonly instanceId: string } 
  | { readonly type: "explore"; readonly seat: number; readonly weapons: readonly string[]; readonly exploreCount: number; readonly ammoByWeapon?: Readonly<Record<string, number>>; readonly discardedPistols?: readonly string[]; readonly leader?: "main" | "partner"; /** FCH-008 Sherry: the seat whose ability forced this explore (absent for a normal explore). */ readonly forcedBy?: number; /** ENGINE-FILLED, never client-sent: the instance ids this explore revealed, in reveal order. A CI-002 Crow chain or a MA-039 / MA-072 expansion reveals more cards than `exploreCount`, and the client cannot recover the extra ones from the deck diff — returned cards are shuffled back in, so they look like ordinary deck cards. Absent on logs written before this field existed (the client falls back to the top-`exploreCount` prefix). */ readonly revealedInstanceIds?: readonly string[] }
  /** Outbreak: spend 1 Explore to Attack another Character (instead of
   *  revealing the Mansion). Resolves exactly like an explore — the attacker
   *  selects any legal Weapon set (`weapons`, `ammoByWeapon`,
   *  `discardedPistols`) and pays the ability-aware Ammo Requirement. Infected
   *  attackers instead select Infection cards (`infectionCardIds`) as their
   *  "Weapons" and deal them all at once, plus their base Damage.
   *  `weaponInstanceId` is the legacy single-Weapon form, still accepted.
   */
  | { readonly type: "attack"; readonly seat: number; readonly targetSeat: number; readonly weapons?: readonly string[]; readonly ammoByWeapon?: Readonly<Record<string, number>>; readonly discardedPistols?: readonly string[]; readonly leader?: "main" | "partner"; readonly weaponInstanceId?: string; readonly infectionCardIds?: readonly string[]; /** ENGINE-FILLED, never client-sent: the resolved hit, for the client's battle reveal. */ readonly attackResult?: AttackResult }
    | { readonly type: "playWeapon"; readonly seat: number; readonly instanceId: string } // move weapon from hand to play area for later explore
  | { readonly type: "buy"; readonly seat: number; readonly pileId: string; readonly instanceId?: string }
  | { readonly type: "useCharacterAbility"; readonly seat: number; readonly abilityIndex: number; readonly character?: "main" | "partner"; /** Aya Brea L2: the id of the OTHER character whose ability this seat is borrowing. */
    readonly borrowedFrom?: string }
  | { readonly type: "attachToPartner"; readonly seat: number; readonly instanceId: string; readonly replaceIndex?: 0 | 1 }
  /** Alliance: human seats get ONE guided action that raises a card prompt (and,
   *  when the Partner is full, a slot prompt) instead of a button per legal card.
   *  Bots keep the direct `attachToPartner` actions. */
  | { readonly type: "attachToPartnerStart"; readonly seat: number }
  | { readonly type: "chooseExploreLeader"; readonly seat: number; readonly leader: "main" | "partner" }
  | { readonly type: "endTurn"; readonly seat: number }
  /** Mercenaries: activate a manual ("can") weapon effect (free action). */
  | { readonly type: "useWeaponAbility"; readonly seat: number; readonly instanceId: string }
  /** Fan action CAC-016 Take Them Down!: discard this Action from the Play
   *  Area to move 1 Weapon from the Discard Pile to the Hand (free action). */
  | { readonly type: "useActionAbility"; readonly seat: number; readonly instanceId: string }
  /** Fan weapon CW-035 Scoped Colt Anaconda: pay N XP before Exploring to buff
   *  the first Infected Revealed this turn (free action). */
  | { readonly type: "usePreExploreXpAbility"; readonly seat: number; readonly instanceId: string; readonly amount: number }
  /** Fan Locations: invest in a GLOBAL-less location (spend 1 Buy + gold, place
   *  an investment cube). */
  | { readonly type: "investLocation"; readonly seat: number; readonly instanceId: string }
  | { readonly type: "readingRoomPeek"; readonly seat: number }
  | { readonly type: "storeroomRearrangeStart"; readonly seat: number }
  | { readonly type: "forfeitBuy"; readonly seat: number }
  /** Back For More LO-002 / LO-017: shuffle 1 Resource Area pile (free action,
   *  once per Round while the Location allows it). */
  | { readonly type: "b4mShufflePile"; readonly seat: number; readonly pileId: string }
  /** B4M CS-022 Quick Reload: discard a hand card, then take an Ammunition card
   *  from the Discard Pile. Free action during the seat's own turn. */
  | { readonly type: "b4mQuickReload"; readonly seat: number; readonly instanceId: string }
  | { readonly type: "elevatorDiscardStart"; readonly seat: number }
  | { readonly type: "courtyardStart"; readonly seat: number }
  /** Fan Locations: pay a 1X location's cost for a one-shot effect. */
  | { readonly type: "useLocation"; readonly seat: number; readonly instanceId: string }
  /** Fan Location (Underground Passage): start the trash-and-upgrade chain. */
  | { readonly type: "passageStart"; readonly seat: number }
  /** Fan Location (Underground Passage): the action to trash. */
  | { readonly type: "passageChooseAction"; readonly seat: number; readonly instanceId: string }
  /** Fan Location (Underground Passage): the replacement to set aside. */
  | { readonly type: "passageChooseGain"; readonly seat: number; readonly instanceId: string }
  /** Fan Location (Attic): trash an action from hand for a better one. */
  | { readonly type: "atticStart"; readonly seat: number }
  | { readonly type: "atticChooseAction"; readonly seat: number; readonly instanceId: string }
  | { readonly type: "atticChooseGain"; readonly seat: number; readonly instanceId: string }
  /** END-OF-TURN PHASE: pick one more card to trash, or finish. */
  | { readonly type: "postTurnTrashChoose"; readonly seat: number; readonly instanceId: string }
  /** CH-016 L1: attach a hand card to the Character face down. */
  | { readonly type: "attachCardFaceDown"; readonly seat: number; readonly instanceId: string }
  /** CH-017 L2: the reveal-time discard choice. */
  | { readonly type: "helenaRevealChoice"; readonly seat: number; readonly instanceId: string }
  /** Mercenaries: move XP from the Character onto one of its Skills (free action). */
  | { readonly type: "moveXp"; readonly seat: number; readonly skillInstanceId: string; readonly amount: number }
  /** Mercenaries: activate a manual ("can") Skill effect (free action, once per turn). */
  | { readonly type: "useSkill"; readonly seat: number; readonly skillInstanceId: string }
  | { readonly type: "removeAttachedItem"; readonly seat: number; readonly instanceId: string } 
  | { readonly type: "chooseOption"; readonly seat: number; readonly promptId: string; readonly option: number }
  /** Outbreak/Mercenaries: supplementary log entry emitted by applyOutbreakHooks — records which mansion card was revealed during an explore. */
  | { readonly type: "exploreReveal"; readonly seat: number; readonly instanceId: string; readonly name: string;
    /** How the fight resolved, for the log: defeated / removed / not defeated. */
    readonly outcome?: "defeated" | "removed" | "notDefeated";
    /** Damage the EXPLORING seat took from this reveal (0 when defeated). */
    readonly damageTaken?: number }
  /** Speed Mini-Game (RE5 Mercenaries Game Mode 3): Defeat a revealed Infected in
   *  one of the two shared Mansions using 1-2 Weapons + Ammo from Hand. Only legal
   *  when state.speedMini is present; either seat may act at any time (R2). */
  | { readonly type: "speedAttack"; readonly seat: number; readonly targetStack: 0 | 1; readonly weapons: readonly string[]; readonly ammo: readonly string[] }
  /** Speed Mini-Game: shuffle Hand + Discard into Inventory and draw a new Hand (R6). */
  | { readonly type: "speedMulligan"; readonly seat: number }
  /** Speed Mini-Game: gain a Reload Counter (+30 Ammo on the next Weapon) (R7). */
  | { readonly type: "speedReload"; readonly seat: number };


export interface GameSetup {
  readonly seed: number;
  readonly players: ReadonlyArray<{
    readonly name: string;
    readonly controller: "human" | "bot";
    readonly botLevel?: number;
    /** Chosen character cardId; if omitted the engine deals randomly from the 10. */
    readonly characterCardId?: string;
    /** Partner character cardId (Alliance). */
    readonly partnerCharacterId?: string;
  }>;
  /** Scenario config (defaults to First Timer Story Mode). */
  readonly scenario?: string;
  /** Outbreak mode: infection levels, the Infection Deck and Infected
   *  Characters. Implied by scenario === 'outbreak'. */
  readonly outbreakMode?: boolean;
  /** Enable Partner Modification rules (Alliance expansion). */
  readonly partnerMode?: boolean;
  /** Enable the Mercenaries Skill System (Skill cards, XP, draft). */
  readonly skillSystem?: boolean;
  /** Mansion attachment mode: 1 = single (new replaces old), 2 = multiple allowed. */
  readonly mansionAttachmentMode?: 1 | 2;
  /** Mercenaries Basic Resources: the starting deck uses the Mercenaries printings
   *  (am-005 / we-049 / we-050), matching the swapped Resource Area. */
  readonly mercenariesBasicResources?: boolean;
  /** Fan Locations: deal the location cards into the face-down location deck
   *  on top of the Mansion. Opt-in — the user introduces the rule separately. */
  readonly locationsMode?: boolean;
  /** Fall of the House of Usher: 3 RANDOM fan Locations start face-up in play
   *  at setup — no location deck, no On Reveal effects. GLOBAL effects are
   *  live for everyone; invest effects still need cubes, 1X uses still cost
   *  gold + a Buy. Opt-in game mode. */
  readonly usherMode?: boolean;
  /** The House with a Clock in Its Walls: ceil(Mansion size / 15) random
   *  Locations hide in the Mansion deck (never adjacent at setup). An Explore
   *  that draws one puts it into play immediately (standard On Reveal) and
   *  reveals the next card instead — Locations never consume Explore slots. */
  readonly clockMode?: boolean;
  /** CE mode: floor(Mansion size / 10) random CE-001..CE-012 event cards are
   *  shuffled into the Mansion deck, never two of them adjacent. Opt-in. */
  readonly ceMode?: boolean;
  /** INFECTION opt-in game mode (Manny ruling 2026-11-23): the Outbreak
   *  mansion cards (MA-041..MA-057), the AC-023/AC-026/AC-027 action piles
   *  and the face-down Infection Deck join ANY scenario. Unlike Outbreak
   *  itself it does NOT make MA-041 the win condition — the scenario keeps
   *  its normal win rule.
   *  Implied by nothing; the lobby checkbox is the only switch. */
  readonly infectionMode?: boolean;
  /** Custom Starting Inventories: players start with character-specific
   *  10-card inventories (from RESchar.pdf) instead of the default
   *  7x Ammo x10 + 1x Handgun + 2x Combat Knife. For CH-044 through CH-051
   *  Mercenaries ammo cards are used. Characters without a custom entry
   *  fall back to the default inventory. */
  readonly customStartingInventories?: boolean;
  /** Versus Mode (Game Mode 3): PvP, no Mansion. An Explore is spent Attacking
   *  another Character; a defeat awards the attacker 1 Decoration; 3
   *  Decorations win. Enabled automatically by the three Versus scenarios and
   *  usable as a toggle on any Story/Mercenary/Outbreak scenario. */
  readonly versusMode?: boolean;
  /** Premier Mercenary Mode: teams, Combo Piles, a 15-turn shared clock and
   *  the Mercenary Mansion modification. Enabled automatically by the three
   *  Mercenary scenarios; also usable as a toggle on any Story/Outbreak game. */
  readonly mercenaryMode?: boolean;
  /** Mercenary Mode team composition. Ignored unless `mercenaryMode` is on. */
  readonly mercenaryTeamMode?: MercenaryTeamMode;
  /** Explicit team index per setup seat (index = 0-based seat). Chosen in the
   *  lobby; when omitted, teams are derived from `mercenaryTeamMode`. */
  readonly mercenarySeatTeams?: ReadonlyArray<number>;
  /** Mercenaries difficulty mansion (RE5 rulebook pp.10-11 / Scenario Booklet
   *  v2 p.3): replaces the scenario's Mercenaries mansion with "The Cult"
   *  (Easy, 26 cards), "Tribal Technology" (Normal, 30) or "Majini Rock"
   *  (Hard, 30). In Story Mode the game ends when Red Executioner (MA-078) is
   *  Defeated; in Mercenary Mode the Bonus cards join the preset and the
   *  shared-clock end rules apply. Offered for scenarios that play with the
   *  Mercenaries mansion (`supportsMercenaryDifficulty`). */
  readonly mercenaryDifficulty?: MercenaryDifficulty;
  /** Speed Mini-Game (RE5 Mercenaries Game Mode 3): a fast 2-player race with no
   *  Characters/Resource Area/Buy phase. Implied by scenario === 'speedMini';
   *  this explicit flag also forces it on any setup. Requires exactly 2 players. */
  readonly speedMiniMode?: boolean;
  /** Back For More: the campaign chapter scenario id ('b4m-jake-1', …).
   *  Enables the Co-Op campaign rules (split Mansion, Countdown, Locations,
   *  mandatory Explore, shared defeat/win). */
  readonly campaign?: string;
  /** Back For More Easy Mode: 4 safe Rounds instead of 2. */
  readonly easyMode?: boolean;
  /** Override the safe-Round count (defaults to 2, or 4 in Easy Mode). */
  readonly safeRounds?: number;
  /** Back For More Campaign: Skills already bought, keyed by seat. They stay
   *  attached across Chapters; effects gate on `decorationRequirement`. */
  readonly campaignSkills?: Readonly<Record<number, readonly string[]>>;
  /** Back For More Campaign: banked Skill points carried into this Chapter. */
  readonly campaignPoints?: Readonly<Record<number, number>>;
}

/**
 * When a played card requires a decision, the engine parks a Prompt in state;
 * clients answer with chooseOption.
 */
export interface Prompt {
  readonly id: string;
  readonly seat: number;
  readonly text: string;
  readonly options: readonly string[];
  /** Machine-readable data the reducer needs to resolve this prompt
     *  (e.g. which card instance to move/trash). Optional. */
    readonly payload?: Readonly<Record<string, string | number>>;
}

// ---------------------------------------------------------------------------
// Engine surface (implemented by modules in later tasks)
// ---------------------------------------------------------------------------

export type ValidationResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string };

export interface Engine {
  /** Build the initial state from a GameSetup. */
  setup(setup: GameSetup): GameState;
  /** Validate an action against the state WITHOUT applying it. */
  validate(state: GameState, action: Action): ValidationResult;
  /** Apply a validated action; returns a NEW state (throws on invalid). */
  apply(state: GameState, action: Action): GameState;
  /** Every action currently legal for `seat` (used by AI + client UI). */
  legalActions(state: GameState, seat: number): readonly Action[];
  /** Prompts awaiting an answer in this state. */
  prompts(state: GameState): readonly Prompt[];
}

/** State view sanitized for one seat (hides other hands/inventory contents). */
export interface PlayerView {
  readonly seat: number;
  readonly state: GameState;
}
