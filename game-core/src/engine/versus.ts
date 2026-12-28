import type { GameState, PlayerState, Prompt } from '../types';
import { drawWithReshuffle } from './deck';
import { makeRng, shuffle } from '../util/rng';

/**
 * Versus Mode (Premier rulebook p.20-21, Game Mode 3).
 *
 * - There is no Mansion: an Explore is spent Attacking another Character.
 * - A Character reduced to 0 Health is DEFEATED, not killed. The attacker gains
 *   1 Decoration, looks through the defeated player's Inventory, Hand and
 *   Discard Pile, and may take one Weapon, adding it to their own Discard Pile.
 * - The defeated player then shuffles their Hand and Discard Pile into their
 *   Inventory, draws a fresh Hand of 5, and turns face down (a face-down
 *   Character cannot be attacked). On their next turn they only flip up and
 *   pass.
 * - First Character to 3 Decorations wins.
 * - Levelling: a SINGLE Decoration gains a Level (1 -> L1, 2+ -> L2).
 */

/** Versus levelling: one Decoration per tier, regardless of the card's gates. */
export function versusLevel(decorations: number): 0 | 1 | 2 {
  if (decorations >= 2) return 2;
  if (decorations >= 1) return 1;
  return 0;
}

/** Decorations needed to win a Versus game. */
export const VERSUS_WIN_DECORATIONS = 3;

function isWeapon(state: GameState, instanceId: string): boolean {
  const inst = state.cards[instanceId];
  if (inst === undefined) return false;
  return state.cardDefs[inst.cardId]?.type === 'weapon';
}

/**
 * Finish a Versus defeat: shuffle the defender's Hand, Discard Pile and any
 * stray Play Area cards into the Inventory (the rulebook names Hand + Discard;
 * Play Area cards are the same player's cards at the moment of defeat, so they
 * must not be lost) and deal the fresh Hand of 5. The Character is already
 * face down by this point.
 */
function finishDefenderReset(state: GameState, defenderSeat: number): GameState {
  const defender = state.seats[defenderSeat];
  if (defender === undefined) return state;
  const pool = [
    ...defender.inventory,
    ...defender.hand,
    ...defender.discard,
    ...defender.playArea,
  ];
  const shuffled = shuffle(makeRng(state.rngState), pool);
  const d = drawWithReshuffle({
    deck: shuffled.value,
    discard: [],
    count: 5,
    rngState: shuffled.rng.s,
  });
  return {
    ...state,
    rngState: d.rngState,
    seats: state.seats.map(s => (s.seat === defenderSeat
      ? {
          ...s,
          hp: 0,
          downed: true,
          dead: false,
          hand: d.hand,
          inventory: d.deck,
          discard: [],
          playArea: [],
        }
      : s)),
  };
}

/**
 * Award the Decoration and flip the defender face down. The optional loot
 * prompt is raised before the shuffle/draw, matching the rulebook order; the
 * defender's zones are left intact until the prompt resolves. When there is
 * nothing to take (or the game has just been won) the reset happens here.
 */
export function applyVersusDefeat(
  state: GameState,
  attackerSeat: number,
  defenderSeat: number,
): GameState {
  if (state.versusMode !== true) return state;
  const attacker = state.seats[attackerSeat];
  const defender = state.seats[defenderSeat];
  if (attacker === undefined || defender === undefined) return state;
  if (attackerSeat === defenderSeat || defender.dead || defender.downed) return state;
  // Infected Characters keep Outbreak's permanent-death semantics.
  if (defender.isInfectedCharacter === true) return state;

  const decorations = attacker.decorations + 1;
  const attackerAfter: PlayerState = {
    ...attacker,
    decorations,
    level: versusLevel(decorations),
  };
  let out: GameState = {
    ...state,
    seats: state.seats.map(s => (s.seat === attackerSeat ? attackerAfter : s)),
  };
  // Flip face down immediately: a face-down Character cannot be Attacked while
  // the attacker decides what to loot.
  out = {
    ...out,
    seats: out.seats.map(s => (s.seat === defenderSeat
      ? {
          ...s,
          hp: 0,
          downed: true,
          dead: false,
          turnAmmo: 0,
          turnGold: 0,
          actionsLeft: 0,
          buysLeft: 0,
          exploresLeft: 0,
          weaponDamageBonusThisTurn: 0,
          perWeaponDamageBonusThisTurn: 0,
        }
      : s)),
  };

  const won = decorations >= VERSUS_WIN_DECORATIONS;
  // The rulebook limits the loot to Weapons in the Inventory, Hand or Discard
  // Pile (never the Play Area).
  const weaponChoices = [
    ...defender.inventory,
    ...defender.hand,
    ...defender.discard,
  ].filter(id => isWeapon(state, id));

  if (!won && weaponChoices.length > 0) {
    const prompt: Prompt = {
      id: `versusLoot-${attackerSeat}-${defenderSeat}-v${state.version}`,
      seat: attackerSeat,
      text: `${defender.name}'s Character was Defeated. Take a Weapon from their Inventory, Hand, or Discard Pile?`,
      options: [...weaponChoices, 'Decline'],
      payload: { kind: 'versusLoot', defenderSeat },
    };
    return { ...out, prompts: [...out.prompts, prompt] };
  }
  return finishDefenderReset(out, defenderSeat);
}

/**
 * Resolve the attacker's optional loot choice, then deal the defeated player
 * their new Hand. `chosenId` equal to 'Decline' (or an unknown card) skips the
 * take.
 */
export function resolveVersusLoot(
  state: GameState,
  attackerSeat: number,
  defenderSeat: number,
  chosenId: string | undefined,
): GameState {
  const attacker = state.seats[attackerSeat];
  const defender = state.seats[defenderSeat];
  if (attacker === undefined || defender === undefined) return state;
  let out = state;
  const take = chosenId !== undefined && chosenId !== 'Decline';
  if (take) {
    const inInventory = defender.inventory.includes(chosenId);
    const inHand = defender.hand.includes(chosenId);
    const inDiscard = defender.discard.includes(chosenId);
    if (inInventory || inHand || inDiscard) {
      out = {
        ...state,
        seats: state.seats.map(s => {
          if (s.seat === defenderSeat) {
            return {
              ...s,
              inventory: s.inventory.filter(id => id !== chosenId),
              hand: s.hand.filter(id => id !== chosenId),
              discard: s.discard.filter(id => id !== chosenId),
            };
          }
          if (s.seat === attackerSeat) {
            return { ...s, discard: [...s.discard, chosenId] };
          }
          return s;
        }),
      };
    }
  }
  return finishDefenderReset(out, defenderSeat);
}