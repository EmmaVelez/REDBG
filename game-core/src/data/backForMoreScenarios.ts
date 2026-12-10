/**
 * Back For More — scenario definitions.
 *
 * The 12 Co-Op campaign Chapters (4 campaigns x 3 Chapters), plus the three
 * Classic Mansion setups the expansion adds. Everything here is data: the
 * engine (`setup`) turns a definition into a real split Mansion, Resource Area
 * and Co-Op state.
 *
 * Card ids use the `b4m-` prefix family from `backForMore.ts`. Printed codes
 * are in the comments so the lists can be checked against the rulebook.
 */

import type { CardDef } from '../types';

/** One "N copies of card X" entry in a Mansion / Side list. */
export interface B4mCardCount {
  readonly cardId: string;
  readonly count: number;
}

/** The two Resource Area configurations (B4M p.21). */
export type B4mResourceSetupId = 'javoHunter' | 'zombieHunter';

/** A split campaign Mansion (B4M p.28). */
export interface B4mSplitMansion {
  readonly core: ReadonlyArray<B4mCardCount>;
  readonly partA: ReadonlyArray<B4mCardCount>;
  readonly partB: ReadonlyArray<B4mCardCount>;
  /** Cards kept on-hand for other effects; never shuffled into the Mansion. */
  readonly side?: ReadonlyArray<B4mCardCount>;
  /** Face-up Location A (b4m-lo-*). */
  readonly locationA: string;
  /** Face-down Location B (b4m-lo-*), revealed at the A/B boundary. */
  readonly locationB: string;
  /** The Basic Infected whose count scales with Player count (2-6). */
  readonly basicInfected?: string;
}

/** Decoration bands used by Mutation Mayhem's random slots. */
export type B4mMutationBand = 2 | 3 | '4-5';

export interface B4mRandomMutationSlot {
  readonly band: B4mMutationBand;
  readonly count: number;
}

export interface B4mScenarioDef {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly mode: 'coop' | 'classic' | 'mercenary';
  readonly campaign?: 'jake' | 'chris' | 'leon' | 'ada';
  readonly chapter?: 1 | 2 | 3;
  readonly resourceSetup: B4mResourceSetupId;
  /** Split Mansion for Co-Op campaign Chapters. */
  readonly mansion?: B4mSplitMansion;
  /** Flat Mansion for Classics (and the intro). */
  readonly mansionList?: ReadonlyArray<B4mCardCount>;
  /** Random Mutation slots (Mutation Mayhem): drawn from the JM/CM pool. */
  readonly randomMutations?: ReadonlyArray<B4mRandomMutationSlot>;
  /** The Infected whose defeat wins the game (Final Battle cards included). */
  readonly boss?: string;
  /** Safe Rounds before Explore becomes mandatory (0 = no Co-Op rule). */
  readonly safeRounds: number;
  /** Chapter-specific additions to the Resource Area (e.g. Leon 3 Rocket Launcher). */
  readonly extraResourceCards?: ReadonlyArray<{
    readonly pileKey: string;
    readonly cardIds: readonly string[];
  }>;
}

/** A Resource Area pile. `topFirst` keeps the FIRST listed card on top after
 *  the pile is shuffled (rulebook: the first Resource / Basic Resource stays
 *  on top at the start of the game). */
export interface B4mPileSpec {
  readonly pileId: string;
  readonly cardIds: readonly string[];
  readonly topFirst?: boolean;
}

interface B4mResourceSetup {
  readonly actions: ReadonlyArray<string>;
  /** "+" weapon shuffled under the Standard Combat Knife. */
  readonly knifePlus?: string;
  /** "+" weapon shuffled under the Standard Sidearm 909. */
  readonly pistolPlus?: string;
  readonly weaponPiles: ReadonlyArray<{ readonly key: string; readonly cardIds: readonly string[] }>;
}

const C = (cardId: string, count: number): B4mCardCount => ({ cardId, count });

/* ------------------------------------------------------------------------- */
/* Resource setups                                                            */
/* ------------------------------------------------------------------------- */

const RESOURCE_SETUPS: Readonly<Record<B4mResourceSetupId, B4mResourceSetup>> = {
  // J'avo Hunter (Jake / Chris)
  javoHunter: {
    actions: [
      'b4m-ac-002', // Fateful Encounter
      'b4m-ac-003', // Assault or Assist
      'b4m-ac-005', // Combat Medic
      'b4m-ac-008', // Gather Intel
      'b4m-ac-011', // High-Speed Chase
      'b4m-ac-014', // Global Battle
      'b4m-ac-015', // This Shit Ends Now!
    ],
    knifePlus: 'b4m-we-002', // Survival Knife +
    pistolPlus: 'b4m-we-004', // Triple Shot +
    weaponPiles: [
      { key: 'rifle', cardIds: ['b4m-we-008', 'b4m-we-010'] },     // Assault Rifle FST & Bear Commander
      { key: 'shotgun', cardIds: ['b4m-we-011', 'b4m-we-012'] },   // Shotgun & Assault Shotgun
      { key: 'sniper', cardIds: ['b4m-we-014', 'b4m-we-015'] },    // Sniper Rifle & Anti-Materiel Rifle
      { key: 'melee', cardIds: ['b4m-we-016', 'b4m-we-017'] },     // Combat Gloves & Survival Gloves
      { key: 'explosive', cardIds: ['b4m-we-022', 'b4m-we-024'] }, // Hand Grenades & Grenade Launcher
    ],
  },
  // Zombie Hunter (Leon)
  zombieHunter: {
    actions: [
      'b4m-ac-001', // Can't Let Go
      'b4m-ac-003', // Assault or Assist
      'b4m-ac-007', // Destroy The Evidence
      'b4m-ac-009', // Welcome to the Club
      'b4m-ac-012', // Pursue And Evade
      'b4m-ac-014', // Global Battle
      'b4m-ac-017', // Last Stand
    ],
    knifePlus: 'b4m-we-002', // Survival Knife +
    pistolPlus: 'b4m-we-006', // Wing Shooter +
    weaponPiles: [
      { key: 'rifle', cardIds: ['b4m-we-008', 'b4m-we-009'] },       // Assault Rifle FST & Assault Rifle RN
      { key: 'shotgun', cardIds: ['b4m-we-011', 'b4m-we-013'] },     // Shotgun & Hydra
      { key: 'sniper', cardIds: ['b4m-we-014', 'b4m-we-015'] },      // Sniper Rifle & Anti-Materiel Rifle
      { key: 'bow', cardIds: ['b4m-we-019', 'b4m-we-020'] },         // Crossbow & Crossbow - Pipe Bomb
      { key: 'explosive', cardIds: ['b4m-we-023', 'b4m-we-025'] },   // Incendiary Grenades & Remote Bomb
    ],
  },
  // Ada's Story uses the Zombie Hunter setup (rulebook p.21 + each Ada
  // Chapter's "Resources: Zombie Hunter" line); there is no third setup.
};

/**
 * Build the Resource Area for a Back For More scenario: the Basic Resources
 * every game uses, plus the setup's Action piles and combined Weapon piles.
 * "+" weapons sit under their basic resource (basic on top).
 */
export function b4mResourcePiles(def: B4mScenarioDef): ReadonlyArray<B4mPileSpec> {
  const setup = RESOURCE_SETUPS[def.resourceSetup];
  const piles: B4mPileSpec[] = [
    { pileId: 'b4m-am10', cardIds: ['b4m-am-001'] },
    { pileId: 'b4m-am20', cardIds: ['b4m-am-002'] },
    { pileId: 'b4m-am30', cardIds: ['b4m-am-003'] },
    // Green Herb & First Aid Spray share one pile (Herb on top).
    { pileId: 'b4m-herb', cardIds: ['b4m-it-001', 'b4m-it-002'], topFirst: true },
    // Standard Combat Knife (x10) with the "+" Knife underneath.
    {
      pileId: 'b4m-knife',
      cardIds: setup.knifePlus === undefined ? ['b4m-we-001'] : ['b4m-we-001', setup.knifePlus],
      topFirst: true,
    },
    // Standard Sidearm 909 (x6) with the "+" Pistol underneath.
    {
      pileId: 'b4m-pistol',
      cardIds: setup.pistolPlus === undefined ? ['b4m-we-003'] : ['b4m-we-003', setup.pistolPlus],
      topFirst: true,
    },
  ];
  for (const actionId of setup.actions) {
    piles.push({ pileId: actionId, cardIds: [actionId] });
  }
  for (const weaponPile of setup.weaponPiles) {
    const cardIds = [...weaponPile.cardIds];
    for (const extra of def.extraResourceCards ?? []) {
      if (extra.pileKey === weaponPile.key) {
        for (const id of extra.cardIds) if (!cardIds.includes(id)) cardIds.push(id);
      }
    }
    piles.push({ pileId: `b4m-w-${weaponPile.key}`, cardIds, topFirst: true });
  }
  return piles;
}

/* ------------------------------------------------------------------------- */
/* The 12 campaign Chapters                                                   */
/* ------------------------------------------------------------------------- */

/**
 * Basic Infected copies for a game (B4M p.27): "2-6" means 2 copies at one
 * Player, +2 per additional Player, capped at 6.
 */
export function b4mBasicInfectedCount(players: number): number {
  return Math.min(2 + 2 * Math.max(players - 1, 0), 6);
}

const B4M_BASE_SCENARIOS: ReadonlyArray<B4mScenarioDef> = [
  // -- Campaign 1: Jake's Story ------------------------------------------
  {
    id: 'b4mJake1',
    name: "Jake 1 — Edonia",
    description: "Jake's Story, Chapter 1. J'avo Hunter resources; Edonia City Center leads to the Mountain and Ustanak (Drill).",
    mode: 'coop',
    campaign: 'jake',
    chapter: 1,
    resourceSetup: 'javoHunter',
    mansion: {
      core: [
        C('b4m-ma-004', 3), // J'avo Militia (Machine Gun)
        C('b4m-ma-024jm', 1), // Glava-Dim (JM)
        C('b4m-ma-006', 2), // J'avo Militia (Rifle)
        C('b4m-ma-007', 2), // J'avo Militia (Rocket)
        C('b4m-ma-026', 1), // Glava-Begunats (JM)
        C('b4m-ma-028jm', 1), // Noga-Oklop (JM)
        C('b4m-ma-033jm', 1), // Glava-Smech (JM)
        C('b4m-ma-083', 1), // Telo-Magla (JM)
        C('b4m-ma-085', 2), // Item Crate
      ],
      partA: [
        C('b4m-ma-003', 3), // J'avo Militia (Knife)
        C('b4m-ma-008', 2), // Ogroman
        C('b4m-ma-086', 1), // Mounted Turret
      ],
      partB: [
        C('b4m-ma-005', 2), // Oko
        C('b4m-ma-036cm', 2), // Mesec (CM)
        C('b4m-ma-044', 1), // Ustanak (Claw)
        C('b4m-ma-045', 1), // Ustanak (Cannon)
        C('b4m-ma-046', 1), // Ustanak (Drill) [BOSS]
        C('b4m-ma-087', 1), // Run!
      ],
      locationA: 'b4m-lo-001', // Edonia - City Center
      locationB: 'b4m-lo-002', // Edonia - Mountain
      basicInfected: 'b4m-ma-001', // J'avo
    },
    boss: 'b4m-ma-046',
    safeRounds: 2,
  },
  {
    id: 'b4mJake2',
    name: 'Jake 2 — Lanshiang',
    description: "Jake's Story, Chapter 2. Lanshiang Test Facility to the Crash Site; Ustanak (Cage) waits with 8 Key Items on the Side.",
    mode: 'coop',
    campaign: 'jake',
    chapter: 2,
    resourceSetup: 'javoHunter',
    mansion: {
      core: [
        C('b4m-ma-012', 2), // J'avo Gangster (Uzi)
        C('b4m-ma-024jm', 1), // Glava-Dim (JM)
        C('b4m-ma-013', 3), // J'avo Gangster (Machine Gun)
        C('b4m-ma-023jm', 2), // Noga-Let (JM)
        C('b4m-ma-025jm', 1), // Telo-Eksplozija (JM)
        C('b4m-ma-027jm', 1), // Glava-Sluz (JM)
        C('b4m-ma-029jm', 1), // Noga-Skakanje (JM)
        C('b4m-ma-031jm', 1), // Ruka-Bedem (JM)
        C('b4m-ma-032jm', 1), // Telo-Krljust (JM)
        C('b4m-ma-038cm', 3), // Strelac (CM)
        C('b4m-ma-083', 1), // Telo-Magla (JM)
        C('b4m-ma-085', 2), // Item Crate
      ],
      partA: [
        C('b4m-ma-010', 3), // J'avo Gangster (Stun Rod)
        C('b4m-ma-009', 1), // J'avo Gangster (Guard)
      ],
      partB: [
        C('b4m-ma-044', 2), // Ustanak (Claw)
        C('b4m-ma-047', 2), // Ustanak (Blaster)
        C('b4m-ma-048', 1), // Ustanak (Cage) [BOSS]
        C('b4m-ma-087', 1), // Run!
        C('b4m-ma-088', 1), // Explosive Barrel
      ],
      side: [C('b4m-it-003', 8)], // Key Item
      locationA: 'b4m-lo-003', // Lanshiang - Test Facility
      locationB: 'b4m-lo-004', // Lanshiang - Crash Site
      basicInfected: 'b4m-ma-001',
    },
    boss: 'b4m-ma-048',
    safeRounds: 2,
  },
  {
    id: 'b4mJake3',
    name: 'Jake 3 — Neo Umbrella',
    description: "Jake's Story, Chapter 3. Deep Sea Base to the Power Plant; LO-006 summons Ustanak (FINAL BATTLE) once three Ustanaks fall.",
    mode: 'coop',
    campaign: 'jake',
    chapter: 3,
    resourceSetup: 'javoHunter',
    mansion: {
      core: [
        C('b4m-ma-018', 1), // N.U. Telo-Eksplozija (JM)
        C('b4m-ma-083', 1), // Telo-Magla (JM)
        C('b4m-ma-085', 1), // Item Crate
      ],
      partA: [
        C('b4m-ma-040', 3), // Rasklapanje (Hands)
        C('b4m-ma-041', 3), // Rasklapanje (Legs)
        C('b4m-ma-042', 3), // Rasklapanje (Body)
        C('b4m-ma-089', 1), // Environmental Kill
      ],
      partB: [
        C('b4m-ma-014', 2), // Neo Umbrella J'avo
        C('b4m-ma-015', 2), // N.U. J'avo (Blade)
        C('b4m-ma-017', 2), // N.U. J'avo (Machine Gun)
        C('b4m-ma-019', 1), // N.U. Noga-Oklop (JM)
        C('b4m-ma-021', 1), // N.U. Ruka-Srp (JM)
        C('b4m-ma-020', 1), // N.U. Begunats-Oklop (JM)
        C('b4m-ma-022', 1), // N.U. Smech-Oklop (JM)
        C('b4m-ma-044', 1), // Ustanak (Claw)
        C('b4m-ma-049', 1), // Ustanak (Chain)
        C('b4m-ma-050', 1), // Ustanak (Melee)
        C('b4m-ma-087', 1), // Run!
      ],
      side: [C('b4m-ma-051', 1)], // Ustanak (FINAL BATTLE) [BOSS]
      locationA: 'b4m-lo-005', // Neo Umbrella - Deep Sea Base
      locationB: 'b4m-lo-006', // Neo Umbrella - Power Plant
      basicInfected: 'b4m-ma-001',
    },
    boss: 'b4m-ma-051',
    safeRounds: 2,
  },

  // -- Campaign 2: Chris's Story -----------------------------------------
  {
    id: 'b4mChris1',
    name: 'Chris 1 — Edonia',
    description: "Chris's Story, Chapter 1. Edonia Bridge to City Hall; Napad Horde is the BOSS.",
    mode: 'coop',
    campaign: 'chris',
    chapter: 1,
    resourceSetup: 'javoHunter',
    mansion: {
      core: [
        C('b4m-ma-002', 1), // Chrysalid
        C('b4m-ma-004', 3), // J'avo Militia (Machine Gun)
        C('b4m-ma-024jm', 2), // Glava-Dim (JM)
        C('b4m-ma-006', 2), // J'avo Militia (Rifle)
        C('b4m-ma-007', 2), // J'avo Militia (Rocket)
        C('b4m-ma-025jm', 1), // Telo-Eksplozija (JM)
        C('b4m-ma-026', 1), // Glava-Begunats (JM)
        C('b4m-ma-027jm', 1), // Glava-Sluz (JM)
        C('b4m-ma-031jm', 1), // Ruka-Bedem (JM)
        C('b4m-ma-032jm', 1), // Telo-Krljust (JM)
        C('b4m-ma-083', 1), // Telo-Magla (JM)
        C('b4m-ma-085', 2), // Item Crate
      ],
      partA: [
        C('b4m-ma-003', 3), // J'avo Militia (Knife)
        C('b4m-ma-090', 1), // Tank Blockade
      ],
      partB: [
        C('b4m-ma-008', 1), // Ogroman
        C('b4m-ma-038cm', 2), // Strelac (CM)
        C('b4m-ma-037cm', 1), // Napad (CM)
        C('b4m-ma-052', 1), // Napad Horde [BOSS]
        C('b4m-ma-086', 1), // Mounted Turret
      ],
      locationA: 'b4m-lo-007', // Edonia - Bridge
      locationB: 'b4m-lo-008', // Edonia - City Hall
      basicInfected: 'b4m-ma-001',
      // "All spare Complete Mutation Infected" (3 copies each; subtract the
      // CM cards already used by this Mansion).
      side: [
        C('b4m-ma-036cm', 3),
        C('b4m-ma-037cm', 2),
        C('b4m-ma-038cm', 1),
        C('b4m-ma-039cm', 3),
      ],
    },
    boss: 'b4m-ma-052',
    safeRounds: 2,
  },
  {
    id: 'b4mChris2',
    name: 'Chris 2 — Lanshiang',
    description: "Chris's Story, Chapter 2. Tower Blocks to the Walled City; Iluzija is the BOSS.",
    mode: 'coop',
    campaign: 'chris',
    chapter: 2,
    resourceSetup: 'javoHunter',
    mansion: {
      core: [
        C('b4m-ma-002', 1), // Chrysalid
        C('b4m-ma-012', 2), // J'avo Gangster (Uzi)
        C('b4m-ma-013', 3), // J'avo Gangster (Machine Gun)
        C('b4m-ma-023jm', 2), // Noga-Let (JM)
        C('b4m-ma-027jm', 1), // Glava-Sluz (JM)
        C('b4m-ma-028jm', 1), // Noga-Oklop (JM)
        C('b4m-ma-034jm', 1), // Ruka-Hvatanje (JM)
        C('b4m-ma-035jm', 1), // Ruka-Srp (JM)
        C('b4m-ma-083', 1), // Telo-Magla (JM)
        C('b4m-ma-085', 2), // Item Crate
      ],
      partA: [
        C('b4m-ma-011', 3), // J'avo Gangster (Sword)
        C('b4m-ma-030jm', 2), // Noga-Trchanje (JM)
      ],
      partB: [
        C('b4m-ma-029jm', 2), // Noga-Skakanje (JM)
        C('b4m-ma-037cm', 1), // Napad (CM)
        C('b4m-ma-039cm', 1), // Gnezdo (CM)
        C('b4m-ma-053', 1), // Iluzija [BOSS]
        C('b4m-ma-091', 1), // Aerial Assault
      ],
      side: [
        C('b4m-ch-024', 2), // Civilian
        C('b4m-ch-025', 2), // Civilian
        C('b4m-ma-036cm', 3), // spare Complete Mutation
        C('b4m-ma-037cm', 2),
        C('b4m-ma-038cm', 3),
        C('b4m-ma-039cm', 2),
      ],
      locationA: 'b4m-lo-009', // Lanshiang - Tower Blocks
      locationB: 'b4m-lo-010', // Lanshiang - Walled City
      basicInfected: 'b4m-ma-001',
    },
    boss: 'b4m-ma-053',
    safeRounds: 2,
  },
  {
    id: 'b4mChris3',
    name: 'Chris 3 — Neo Umbrella',
    description: "Chris's Story, Chapter 3. Hangar Bay to the Abyssal Lab; defeating Haos spawns Haos (FINAL BATTLE).",
    mode: 'coop',
    campaign: 'chris',
    chapter: 3,
    resourceSetup: 'javoHunter',
    mansion: {
      core: [
        C('b4m-ma-002', 1), // Chrysalid
        C('b4m-ma-015', 3), // N.U. J'avo (Blade)
        C('b4m-ma-018', 1), // N.U. Telo-Eksplozija (JM)
        C('b4m-ma-016', 3), // N.U. J'avo (Green Eyes)
        C('b4m-ma-017', 3), // N.U. J'avo (Machine Gun)
        C('b4m-ma-019', 3), // N.U. Noga-Oklop (JM)
        C('b4m-ma-021', 2), // N.U. Ruka-Srp (JM)
        C('b4m-ma-020', 2), // N.U. Begunats-Oklop (JM)
        C('b4m-ma-083', 1), // Telo-Magla (JM)
        C('b4m-ma-085', 2), // Item Crate
      ],
      partA: [
        C('b4m-ma-014', 3), // Neo Umbrella J'avo
      ],
      partB: [
        C('b4m-ma-037cm', 1), // Napad (CM)
        C('b4m-ma-039cm', 1), // Gnezdo (CM)
        C('b4m-ma-022', 2), // N.U. Smech-Oklop (JM)
        C('b4m-ma-054', 1), // Haos
      ],
      side: [
        C('b4m-ma-092', 1), // Enhanced C-Virus
        C('b4m-ma-055', 3), // Haos Heart
        C('b4m-ma-056', 1), // Haos (FINAL BATTLE) [BOSS]
        C('b4m-ma-036cm', 3), // spare Complete Mutation
        C('b4m-ma-037cm', 2),
        C('b4m-ma-038cm', 3),
        C('b4m-ma-039cm', 2),
      ],
      locationA: 'b4m-lo-011', // Neo Umbrella - Hangar Bay
      locationB: 'b4m-lo-012', // Neo Umbrella - Abyssal Lab
      basicInfected: 'b4m-ma-001',
    },
    boss: 'b4m-ma-056',
    safeRounds: 2,
  },

  // -- Campaign 3: Leon's Story ------------------------------------------
  {
    id: 'b4mLeon1',
    name: 'Leon 1 — Tall Oaks',
    description: "Leon's Story, Chapter 1. Ivy University to the Cathedral; Lepotica is the BOSS.",
    mode: 'coop',
    campaign: 'leon',
    chapter: 1,
    resourceSetup: 'zombieHunter',
    mansion: {
      core: [
        C('b4m-ma-058', 3), // C-Virus Zombie Dog
        C('b4m-ma-063', 3), // C-Virus Zombie (Axe)
        C('b4m-ma-065', 3), // C-Virus Zombie Horde
        C('b4m-ma-068', 2), // C-Virus Zombie Cop
        C('b4m-ma-069', 1), // Shrieker
        C('b4m-ma-070', 1), // Bloodshot
        C('b4m-ma-072', 1), // Whopper
        C('b4m-ma-084', 1), // Snake
        C('b4m-ma-085', 2), // Item Crate
      ],
      partA: [
        C('b4m-ma-060', 3), // C-Virus Zombie (Frenzied)
        C('b4m-ma-093', 1), // Siege
      ],
      partB: [
        C('b4m-ma-059', 3), // C-Virus Zombie (Exhumed)
        C('b4m-ma-069', 1), // Shrieker
        C('b4m-ma-070', 1), // Bloodshot
        C('b4m-ma-074', 1), // Lepotica [BOSS]
      ],
      side: [
        C('b4m-ma-094', 1), // Viral Gas Cloud
        C('b4m-ch-024', 2), // Civilian
        C('b4m-ch-025', 2), // Civilian
      ],
      locationA: 'b4m-lo-013', // Tall Oaks - Ivy University
      locationB: 'b4m-lo-014', // Tall Oaks - Cathedral
      basicInfected: 'b4m-ma-057', // C-Virus Zombie
    },
    boss: 'b4m-ma-074',
    safeRounds: 2,
  },
  {
    id: 'b4mLeon2',
    name: 'Leon 2 — Tall Oaks',
    description: "Leon's Story, Chapter 2. Family Catacombs to the Flooded Caves; Brzak is the BOSS.",
    mode: 'coop',
    campaign: 'leon',
    chapter: 2,
    resourceSetup: 'zombieHunter',
    mansion: {
      core: [
        C('b4m-ma-058', 3), // C-Virus Zombie Dog
        C('b4m-ma-062', 3), // C-Virus Zombie (Ancient Axe)
        C('b4m-ma-064', 3), // C-Virus Zombie (Dynamite)
        C('b4m-ma-069', 2), // Shrieker
        C('b4m-ma-070', 2), // Bloodshot
        C('b4m-ma-084', 1), // Snake
        C('b4m-ma-085', 2), // Item Crate
      ],
      partA: [
        C('b4m-ma-059', 3), // C-Virus Zombie (Exhumed)
        C('b4m-ma-073', 1), // Deborah Harper
      ],
      partB: [
        C('b4m-ma-067', 3), // C-Virus Zombie (Armoured)
        C('b4m-ma-072', 1), // Whopper
        C('b4m-ma-075', 1), // Brzak [BOSS]
        C('b4m-ma-088', 1), // Explosive Barrel
      ],
      locationA: 'b4m-lo-015', // Tall Oaks - Family Catacombs
      locationB: 'b4m-lo-016', // Tall Oaks - Flooded Caves
      basicInfected: 'b4m-ma-057',
    },
    boss: 'b4m-ma-075',
    safeRounds: 2,
  },
  {
    id: 'b4mLeon3',
    name: 'Leon 3 — Lanshiang',
    description: "Leon's Story, Chapter 3. Outdoor Market to Quad Tower; three Simmons fall before Derek Simmons (FINAL BATTLE).",
    mode: 'coop',
    campaign: 'leon',
    chapter: 3,
    resourceSetup: 'zombieHunter',
    extraResourceCards: [{ pileKey: 'explosive', cardIds: ['b4m-we-026'] }], // Rocket Launcher
    mansion: {
      core: [
        C('b4m-ma-084', 1), // Snake
        C('b4m-ma-085', 2), // Item Crate
        C('b4m-ma-088', 1), // Explosive Barrel
      ],
      partA: [
        C('b4m-ma-040', 3), // Rasklapanje (Hands)
        C('b4m-ma-041', 3), // Rasklapanje (Legs)
        C('b4m-ma-042', 3), // Rasklapanje (Body)
        C('b4m-ma-089', 1), // Environmental Kill
      ],
      partB: [
        C('b4m-ma-060', 3), // C-Virus Zombie (Frenzied)
        C('b4m-ma-066', 2), // C-Virus Zombie (Knives)
        C('b4m-ma-063', 2), // C-Virus Zombie (Axe)
        C('b4m-ma-068', 2), // C-Virus Zombie Cop
        C('b4m-ma-071', 2), // C-Virus Zombie (BSAA)
        C('b4m-ma-076', 1), // Derek Simmons (Beast)
        C('b4m-ma-077', 1), // Derek Simmons (Centaur)
        C('b4m-ma-078', 1), // Derek Simmons (Dinosaur)
        C('b4m-ma-095', 1), // Rapid Mutation
        C('b4m-ma-094', 1), // Viral Gas Cloud
      ],
      side: [
        C('b4m-ma-096', 1), // Lightning Rod
        C('b4m-ma-079', 1), // Derek Simmons (FINAL BATTLE) [BOSS]
      ],
      locationA: 'b4m-lo-017', // Lanshiang - Outdoor Market
      locationB: 'b4m-lo-018', // Lanshiang - Quad Tower
      basicInfected: 'b4m-ma-057',
    },
    boss: 'b4m-ma-079',
    safeRounds: 2,
  },

  // -- Campaign 4: Ada's Story -------------------------------------------
  {
    id: 'b4mAda1',
    name: "Ada 1 — Tall Oaks",
    description: "Ada's Story, Chapter 1. The Crypt to the Underground Lab; Napad Horde is the BOSS.",
    mode: 'coop',
    campaign: 'ada',
    chapter: 1,
    resourceSetup: 'zombieHunter',
    mansion: {
      core: [
        C('b4m-ma-058', 2), // C-Virus Zombie Dog
        C('b4m-ma-062', 3), // C-Virus Zombie (Ancient Axe)
        C('b4m-ma-064', 3), // C-Virus Zombie (Dynamite)
        C('b4m-ma-067', 3), // C-Virus Zombie (Armoured)
        C('b4m-ma-069', 2), // Shrieker
        C('b4m-ma-070', 2), // Bloodshot
        C('b4m-ma-084', 1), // Snake
        C('b4m-ma-085', 2), // Item Crate
      ],
      partA: [
        C('b4m-ma-059', 3), // C-Virus Zombie (Exhumed)
        C('b4m-ma-061', 1), // C-Virus Zombie (Red Hood)
      ],
      partB: [
        C('b4m-ma-065', 2), // C-Virus Zombie Horde
        C('b4m-ma-037cm', 1), // Napad (CM)
        C('b4m-ma-072', 1), // Whopper
        C('b4m-ma-052', 1), // Napad Horde [BOSS]
      ],
      side: [
        C('b4m-ma-037cm', 2), // Napad (CM)
        C('b4m-ma-097', 1), // Twisted Puzzles
      ],
      locationA: 'b4m-lo-019', // Tall Oaks - Crypt
      locationB: 'b4m-lo-020', // Tall Oaks - Underground Lab
      basicInfected: 'b4m-ma-057',
    },
    boss: 'b4m-ma-052',
    safeRounds: 2,
  },
  {
    id: 'b4mAda2',
    name: 'Ada 2 — Lanshiang',
    description: "Ada's Story, Chapter 2. City Streets to the Harbour; Ubistvo is the BOSS.",
    mode: 'coop',
    campaign: 'ada',
    chapter: 2,
    resourceSetup: 'zombieHunter',
    mansion: {
      core: [
        C('b4m-ma-011', 3), // J'avo Gangster (Sword)
        C('b4m-ma-066', 2), // C-Virus Zombie (Knives)
        C('b4m-ma-023jm', 1), // Noga-Let (JM)
        C('b4m-ma-024jm', 1), // Glava-Dim (JM)
        C('b4m-ma-026', 1), // Glava-Begunats (JM)
        C('b4m-ma-027jm', 1), // Glava-Sluz (JM)
        C('b4m-ma-029jm', 1), // Noga-Skakanje (JM)
        C('b4m-ma-031jm', 1), // Ruka-Bedem (JM)
        C('b4m-ma-083', 1), // Telo-Magla (JM)
        C('b4m-ma-085', 2), // Item Crate
        C('b4m-ma-088', 1), // Explosive Barrel
      ],
      partA: [
        C('b4m-ma-060', 3), // C-Virus Zombie (Frenzied)
        C('b4m-ma-065', 3), // C-Virus Zombie Horde
      ],
      partB: [
        C('b4m-ma-033jm', 1), // Glava-Smech (JM)
        C('b4m-ma-034jm', 1), // Ruka-Hvatanje (JM)
        C('b4m-ma-035jm', 1), // Ruka-Srp (JM)
        C('b4m-ma-038cm', 2), // Strelac (CM)
        C('b4m-ma-080', 1), // Ubistvo [BOSS]
      ],
      side: [C('b4m-ma-087', 1)], // Run!
      locationA: 'b4m-lo-021', // Lanshiang - City Streets
      locationB: 'b4m-lo-022', // Lanshiang - Harbour
      basicInfected: 'b4m-ma-057',
    },
    boss: 'b4m-ma-080',
    safeRounds: 2,
  },
  {
    id: 'b4mAda3',
    name: "Ada 3 — Neo Umbrella",
    description: "Ada's Story, Chapter 3. Aircraft Carrier to the Corrupted Ship; 8 Carla Spores feed Carla Radames (FINAL BATTLE).",
    mode: 'coop',
    campaign: 'ada',
    chapter: 3,
    resourceSetup: 'zombieHunter',
    mansion: {
      core: [
        C('b4m-ma-015', 2), // N.U. J'avo (Blade)
        C('b4m-ma-016', 1), // N.U. J'avo (Green Eyes)
        C('b4m-ma-018', 1), // N.U. Telo-Eksplozija (JM)
        C('b4m-ma-019', 1), // N.U. Noga-Oklop (JM)
        C('b4m-ma-020', 1), // N.U. Begunats-Oklop (JM)
        C('b4m-ma-021', 1), // N.U. Ruka-Srp (JM)
        C('b4m-ma-022', 1), // N.U. Smech-Oklop (JM)
        C('b4m-ma-039cm', 1), // Gnezdo (CM)
        C('b4m-ma-083', 1), // Telo-Magla (JM)
        C('b4m-ma-085', 2), // Item Crate
        C('b4m-ma-088', 1), // Explosive Barrel
      ],
      partA: [
        C('b4m-ma-014', 3), // Neo Umbrella J'avo
        C('b4m-ma-017', 3), // N.U. J'avo (Machine Gun)
      ],
      partB: [
        C('b4m-ma-081', 8), // Carla Spore
      ],
      side: [
        C('b4m-ma-082', 1), // Carla Radames (FINAL BATTLE) [BOSS]
        C('b4m-ma-036cm', 3), // spare Complete Mutation
        C('b4m-ma-037cm', 3),
        C('b4m-ma-038cm', 3),
        C('b4m-ma-039cm', 2),
      ],
      locationA: 'b4m-lo-023', // Neo Umbrella - Aircraft Carrier
      locationB: 'b4m-lo-024', // Neo Umbrella - Corrupted Ship
      basicInfected: 'b4m-ma-001', // J'avo
    },
    boss: 'b4m-ma-082',
    safeRounds: 2,
  },

  // -- Classic Mansion setups (p.22-23) -----------------------------------
  {
    id: 'b4mZombieApocalypse',
    name: 'Zombie Apocalypse',
    description: 'Classic Back For More Mansion (Normal). C-Virus Zombies and Lepotica.',
    mode: 'classic',
    resourceSetup: 'zombieHunter',
    mansionList: [
      C('b4m-ma-057', 3), // C-Virus Zombie
      C('b4m-ma-058', 3), // C-Virus Zombie Dog
      C('b4m-ma-059', 2), // C-Virus Zombie (Exhumed)
      C('b4m-ma-060', 3), // C-Virus Zombie (Frenzied)
      C('b4m-ma-062', 3), // C-Virus Zombie (Ancient Axe)
      C('b4m-ma-064', 2), // C-Virus Zombie (Dynamite)
      C('b4m-ma-065', 2), // C-Virus Zombie Horde
      C('b4m-ma-068', 2), // C-Virus Zombie Cop
      C('b4m-ma-069', 2), // Shrieker
      C('b4m-ma-070', 2), // Bloodshot
      C('b4m-ma-072', 1), // Whopper
      C('b4m-ma-084', 1), // Snake
      C('b4m-ma-085', 2), // Item Crate
      C('b4m-ma-094', 1), // Viral Gas Cloud
      C('b4m-ma-074', 1), // Lepotica [BOSS]
    ],
    boss: 'b4m-ma-074',
    safeRounds: 0,
  },
  {
    id: 'b4mNeoUmbrella',
    name: 'Neo Umbrella',
    description: 'Classic Back For More Mansion (Hard). J\'avo and Neo Umbrella forces with Iluzija.',
    mode: 'classic',
    resourceSetup: 'javoHunter',
    mansionList: [
      C('b4m-ma-040', 2), // Rasklapanje (Hands)
      C('b4m-ma-014', 3), // Neo Umbrella J'avo
      C('b4m-ma-015', 3), // N.U. J'avo (Blade)
      C('b4m-ma-016', 3), // N.U. J'avo (Green Eyes)
      C('b4m-ma-017', 3), // N.U. J'avo (Machine Gun)
      C('b4m-ma-018', 2), // N.U. Telo-Eksplozija (JM)
      C('b4m-ma-019', 2), // N.U. Noga-Oklop (JM)
      C('b4m-ma-020', 2), // N.U. Begunats-Oklop (JM)
      C('b4m-ma-021', 2), // N.U. Ruka-Srp (JM)
      C('b4m-ma-043', 1), // Rasklapanje
      C('b4m-ma-039cm', 1), // Gnezdo (CM)
      C('b4m-ma-044', 1), // Ustanak (Claw)
      C('b4m-ma-083', 1), // Telo-Magla (JM)
      C('b4m-ma-085', 2), // Item Crate
      C('b4m-ma-088', 1), // Explosive Barrel
      C('b4m-ma-053', 1), // Iluzija [BOSS]
    ],
    boss: 'b4m-ma-053',
    safeRounds: 0,
  },
  {
    id: 'b4mMutationMayhem',
    name: 'Mutation Mayhem',
    description: 'Classic Back For More Mansion (Varied). J\'avo Militia and Gangsters with Ubistvo, plus random 2 / 3 / 4-5 Decoration Mutation slots.',
    mode: 'classic',
    resourceSetup: 'javoHunter',
    mansionList: [
      C('b4m-ma-003', 3), // J'avo Militia (Knife)
      C('b4m-ma-004', 3), // J'avo Militia (Machine Gun)
      C('b4m-ma-010', 2), // J'avo Gangster (Stun Rod)
      C('b4m-ma-011', 2), // J'avo Gangster (Sword)
      C('b4m-ma-083', 1), // Telo-Magla (JM)
      C('b4m-ma-085', 2), // Item Crate
      C('b4m-ma-080', 1), // Ubistvo [BOSS]
    ],
    // Group every JM/CM Mutation by Decoration, shuffle each pile, draw that
    // many. Resolved in `setup` from the game RNG (deterministic per seed).
    randomMutations: [
      { band: 2, count: 6 },
      { band: 3, count: 6 },
      { band: '4-5', count: 4 },
    ],
    boss: 'b4m-ma-080',
    safeRounds: 0,
  },
];

/** The five extra cards every Mercenary Mansion adds (B4M p.24). */
const B4M_MERCENARY_ADDITIONS: ReadonlyArray<B4mCardCount> = [
  C('b4m-ma-098', 2), // Combo Bonus
  C('b4m-ma-099', 1), // Time Bonus +1
  C('b4m-ma-100', 1), // Time Bonus +2
  C('b4m-ma-101', 1), // Time Bonus +3
];

/**
 * Mercenary Mode reuses a Classic Mansion setup plus the Combo / Time Bonus
 * cards (B4M p.24-25). One Mercenary scenario is derived from each Classic
 * Mansion so the lobby can pick the same three battlefields.
 */
export const B4M_MERCENARY_SCENARIOS: ReadonlyArray<B4mScenarioDef> = B4M_BASE_SCENARIOS
  .filter(def => def.mode === 'classic')
  .map(def => ({
    ...def,
    id: `${def.id}Merc`,
    name: `${def.name} (Mercenaries)`,
    description: `Mercenary Mode on the ${def.name} Classic Mansion. Team Combo scoring, 7 turns per Player plus Time Bonuses.`,
    mode: 'mercenary' as const,
    mansionList: [...(def.mansionList ?? []), ...B4M_MERCENARY_ADDITIONS],
  }));

export const B4M_SCENARIOS: ReadonlyArray<B4mScenarioDef> = [
  ...B4M_BASE_SCENARIOS,
  ...B4M_MERCENARY_SCENARIOS,
];

const BY_ID: ReadonlyMap<string, B4mScenarioDef> = new Map(B4M_SCENARIOS.map(s => [s.id, s]));

export const B4M_SCENARIO_IDS: ReadonlyArray<string> = B4M_SCENARIOS.map(s => s.id);

export function b4mScenario(id: string): B4mScenarioDef | undefined {
  return BY_ID.get(id);
}

export function isB4mScenario(id: string): boolean {
  return BY_ID.has(id);
}

/* ------------------------------------------------------------------------- */
/* Campaign progression                                                       */
/* ------------------------------------------------------------------------- */

export type B4mCampaignId = 'jake' | 'chris' | 'leon' | 'ada';

/** The four Co-Op campaigns, in rulebook order. */
export const B4M_CAMPAIGN_IDS: ReadonlyArray<B4mCampaignId> = ['jake', 'chris', 'leon', 'ada'];

export const B4M_CAMPAIGN_NAMES: Readonly<Record<B4mCampaignId, string>> = {
  jake: "Jake's Story",
  chris: "Chris's Story",
  leon: "Leon's Story",
  ada: "Ada's Story",
};

/** Every campaign has exactly three Chapters. */
export const B4M_CHAPTERS = 3;

export interface B4mCampaignChapter {
  readonly chapter: 1 | 2 | 3;
  readonly scenario: string;
  readonly name: string;
}

export interface B4mCampaign {
  readonly id: B4mCampaignId;
  readonly name: string;
  readonly chapters: ReadonlyArray<B4mCampaignChapter>;
}

/** All 12 campaign Chapters, grouped by campaign and ordered. */
export const B4M_CAMPAIGNS: ReadonlyArray<B4mCampaign> = B4M_CAMPAIGN_IDS.map(id => ({
  id,
  name: B4M_CAMPAIGN_NAMES[id],
  chapters: B4M_BASE_SCENARIOS
    .filter(s => s.mode === 'coop' && s.campaign === id && s.chapter !== undefined)
    .sort((a, b) => (a.chapter ?? 0) - (b.chapter ?? 0))
    .map(s => ({ chapter: s.chapter as 1 | 2 | 3, scenario: s.id, name: s.name })),
}));

export function b4mCampaignOfScenario(id: string): B4mCampaignId | undefined {
  return BY_ID.get(id)?.campaign;
}

export function b4mChapterOfScenario(id: string): 1 | 2 | 3 | undefined {
  return BY_ID.get(id)?.chapter;
}

/** The campaign Chapter scenario for 1..3, or undefined off-campaign. */
export function b4mScenarioForChapter(campaign: string, chapter: number): string | undefined {
  return B4M_BASE_SCENARIOS.find(
    s => s.mode === 'coop' && s.campaign === campaign && s.chapter === chapter,
  )?.id;
}

/** The next Co-Op Chapter, or undefined for Chapter 3 / non-campaign scenarios. */
export function b4mNextChapterScenario(id: string): string | undefined {
  const def = BY_ID.get(id);
  if (def?.campaign === undefined || def.chapter === undefined) return undefined;
  if (def.chapter >= B4M_CHAPTERS) return undefined;
  return b4mScenarioForChapter(def.campaign, def.chapter + 1);
}

/** Display label for a campaign id ("Jake's Story"), or the raw id. */
export function b4mCampaignName(campaign: string): string {
  return B4M_CAMPAIGN_NAMES[campaign as B4mCampaignId] ?? campaign;
}

/** True when the effect data needs the B4M cards in the game pool. */
export function isB4mCard(def: CardDef): boolean {
  return def.id.startsWith('b4m-');
}

/**
 * Decoration band of a JM/CM Mutation, or `undefined` for any other card.
 * Mutation Mayhem groups "all JM/CM Infected" into 2 / 3 / 4-5 Decoration
 * piles, so only cards whose id carries the `jm` / `cm` suffix join a pool.
 */
export function b4mMutationBand(def: CardDef): B4mMutationBand | undefined {
  if (def.type !== 'infected' || !/(jm|cm)$/.test(def.id)) return undefined;
  const decorations = def.decorations ?? 0;
  if (decorations === 2) return 2;
  if (decorations === 3) return 3;
  if (decorations === 4 || decorations === 5) return '4-5';
  return undefined;
}

/** Every physical copy in one Decoration band, ready to shuffle. */
export function b4mMutationPool(
  cards: ReadonlyArray<CardDef>,
  band: B4mMutationBand,
): string[] {
  const pool: string[] = [];
  for (const def of cards) {
    if (b4mMutationBand(def) !== band) continue;
    for (let i = 0; i < (def.copies ?? 1); i++) pool.push(def.id);
  }
  return pool;
}