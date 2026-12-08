# SPEC — Ashley Graham (cu-004, print CU-001)

Fan CHARACTER card. Printed code `CU-001` already belongs to Ricardo Irving
(`cu-001`), so Ashley is `cu-004` in the `cu-` family; art is
`CARD-ART/CU-004.png`. Health 60. Gates read from the shield emblems and
confirmed by Manny: Level 1 at **0** Decorations (she starts at Level 1),
Level 2 at **6**.

Rules text (verbatim from the print):

- L1: "If Ashley explores during this turn, reveal one card from the Mansion
  deck. If it is an Infected, she may receive 10 damage and put that Infected
  at the bottom of the Mansion deck, then reveal the next card."
- L2: "When Ashley sends an Infected to the bottom of the Mansion deck, she
  is immune to that Infected's effects."

Rulings (Manny, via clarify):

- L2 immunity lasts **only until the end of this turn**.
- L1 offers on **every** Explore (not once per turn); in a multi-explore it
  applies to the first revealed Infected (first card of the batch), once.
- Flow (revised): the reveal screen shows the card BEFORE the prompt; the
  prompt runs on the explore screen. Infected on-reveal abilities trigger
  until her Level 2 is unlocked — at L1 only, accepting still fires the
  bottomed Infected's on-reveal effects once; at L2 she is immune and none
  of them fire. Accepting sends the initial Infected to the bottom and the
  next Mansion card is revealed in the same reveal flow.
- Weapons do not count as used until after the fight that actually
  happens: at the prompt the weapon is still in hand, its Ammo unspent,
  `weaponUsesThisTurn`/`remainingWeaponUses` (client picker) still show
  the full use, no weapon tag is recorded, and the seat is not marked
  explored. The parked log entry's weapons are stripped, and the
  wrapper hooks keyed on the explore action (`applyWeaponTypeTracking`,
  `applyOutbreakHooks`) skip a dispatch whose final state still has
  `ashleyAsk` set. The re-dispatched explore counts the weapon once.

## Engine semantics

Ability kinds (`types.ts` `CharacterAbility`):

- `ashleyBottomInfectedOnExplore { amount: 10 }` (level 1)
- `ashleyImmuneToBottomedInfectedThisTurn` (level 2)

L1 is a reveal-first PARK in the `explore` case of `actions.ts`, gated on
the LEADING character's abilities (`leaderAbilities`), so a leading Partner
Ashley also triggers:

- Before anything is spent, peek the first real Mansion card (skipping
  Clock-mode Locations). If it is an Infected and another card follows it,
  park the explore: store `GameState.ashleyAsk = { seat, action }`, arm
  `PlayerState.ashleyExplorePending`, raise prompt kind
  `ashleyExploreChoice` (options: `Receive 10 Damage`, `Decline`; payload
  `instanceId` = offered instance, `amount`). The peeked card is recorded on
  the explore's log entry via `recordExploreReveals` (and the park return
  spreads `nextBase`, unlike the Helena/David parks) so the reveal screen
  shows it before the prompt; the logged weapons are stripped so the
  log-scan weapon-use counters do not count the parked attempt.
- Resolution is through `chooseOption` (no new action type):
  - Decline → re-dispatch the parked explore unchanged (the card is drawn,
    its on-reveal effects and battle resolve normally).
  - Accept → at L1 only, fire the bottomed Infected's on-reveal effects
    once (MA-037/MA-031, Toughness reaction, mercenaries/nightmare/
    outbreak reveal fx, James Marcus, Saddler, TUA — battle-only results
    are moot); at L2 none of it fires. Then move the offered instance to
    the bottom of the Mansion deck (`sendToBottom` on the deck without
    it), settle 10 Damage on the leading character via
    `settleHeldDamageLoss` (partner-led → `partnerHp`; lethal →
    downed/removed and NO re-dispatch), then re-dispatch the parked
    explore so the next card is revealed in the same reveal flow. If the
    reveal effects raised prompts for Ashley's seat, a one-option
    `ashleyResumeExplore` prompt parks the re-dispatch behind them.
- `ashleyExplorePending` stays armed through the re-dispatch and is cleared
  in the explore tail once `ashleyAsk` is gone (beside the David/Jim parks);
  also cleared at turn start. One offer per Explore action; the next
  separate Explore offers again. The ally (forced) explore path is not
  parked — same documented limitation as other pre-reveal parks.

L2: on an accepted bottom, if the leader has the L2 kind, record
`PlayerState.ashleyImmuneTo[cardId] = state.turnNumber`. The predicate
`ashleyImmuneToInfected(state, seat, cardId)` (abilities.ts) is true only
while the stamp equals the current turn number, so immunity expires at the
end of that turn (next `startTurn` advances the turn number) and the record
is cleared at turn start. Applied like the Mercenaries Toughness negation:

- single explore: OR-ed into `infectedEffectNegated` (gates reveal effects,
  defeat/not-defeated infected effects, James Marcus / Saddler / TUA hooks);
- multi-explore: adds the instance to `negatedIds` and gates that card's
  reveal effects;
- MA-037's hard-coded "each character takes 10" blocks (single + multi) skip
  an immune seat.

Basic attack damage from a later battle with the same Infected type is NOT
negated — only its effects.
