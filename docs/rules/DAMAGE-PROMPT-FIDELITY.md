# "You can / may" Damage-Prompt Fidelity — Rulings & Implementation

Status: **implemented** (2026-12-13). Follow-up to the 5-set completeness audit.

The rulebook phrases several damage reductions as optional — *"you can lower that
Damage…"*, *"you may lower that damage…"*. An optional reduction must be offered
as a **choice**, never folded in silently. This note records where the engine now
offers those choices and the two edge cases that are documented as rulings.

## The hold-and-settle pattern

Optional damage reductions use a shared mechanism (already proven on the explore
path and by Jill's trash-to-negate):

1. **Hold** the Character at its pre-damage Health (do not subtract yet).
2. **Queue** a prompt (`queueHunkReductionPrompt` / `queueWeskerReductionPrompt` /
   `queueChrisL1ReductionPrompt` / …) carrying `loss`, `amount`, `leader`.
3. On answer, the resolver applies the **reduced** loss (Accept) or the **full**
   loss (Decline) via `settleHeldDamageLoss`, paying any printed cost/benefit
   (HUNK / Chris gain 1 "Ammo x10" on Accept). A lethal result downs a Main,
   removes a leading Partner, kills an Infected Character, or — in Versus, when a
   `killerSeat` is recorded — scores the attacker's Decoration.

While a window is open the seat still has full Health, so a Decline can still down
it (the hold never hides a lethal hit). Held damage leaves Health unchanged, so the
post-action damage-diff hook never double-counts it.

## CH-045 HUNK (Mercenaries) — "any Damage"

*"When Hunk would take any Damage, you can lower that Damage by 20. In that case,
Gain 1 'Ammo x10'."* Unlike Wesker/Chris/Leon/Jill (explore-scoped), HUNK applies to
**every** damage source. It used to be auto-applied silently on the non-explore
sites (and the printed Ammo gain was skipped or paid inconsistently). It is now a
held choice everywhere:

| Site | Where | Before | After |
|------|-------|--------|-------|
| Explore (single + multi) | `actions.ts` explore reducers | already a choice | unchanged |
| `dealDamageToCharacter` (traps, B4M area damage, explosives, off-turn hits; 7 callers) | `mercenaries.ts` | silent −20, no Ammo | held choice + Ammo on Accept |
| MA-037 / MA-031 on-Reveal AoE (multi-explore, single-explore, Ada L1 reveal — 6 loops) | `actions.ts` via `dealRevealAoeDamage` | silent −20, no Ammo | held choice + Ammo on Accept |
| Attack path (Versus) | `actions.ts` attack reducer | no reduction; retroactive Ammo | held choice + Ammo; `killerSeat` recorded so a declined lethal hit scores the Decoration |
| Location `revealLoseHealth` | `locations.ts` | full loss, no choice | held choice (others lose Health directly as before) |

`dealRevealAoeDamage` is the reveal-loop variant: it offers the HUNK hold but keeps
the reveal block's existing disposition (Ricardo reduction then a direct Health
write, **without** the flip-down-on-lethal step, which the reveal block leaves to
the post-action choke point).

**Mutual exclusivity.** `characterAbilities` is Main-only, and HUNK (ch-045),
Ricardo (cu-001) and Jake (JM-001) are different Main Characters, so a seat never
carries two of them. In particular a held HUNK seat never also carries Jake's
big-hit trigger, so MA-031's `applyTrashTopFromDiscardOnBigHit(…, 40)` is safe to
call unconditionally (no-op for HUNK, fires on the full 40 for Jake).

**Retroactive Ammo grant removed.** The old post-action hook
(`applyDamageTakenHooks`) paid HUNK 1 Ammo whenever his Health dropped without an
open window — a compensation for the silent auto-−20. Now that every site holds and
the resolver pays the Ammo on Accept, that automatic grant is gone (it paid the
Ammo even where the −20 was applied silently or not at all).

## Documented rulings / limitations (edge cases)

These two are left as-is deliberately: a clean hold conflicts with an existing
flow rule, and reworking that flow would risk the core turn/damage machinery for a
rare combination. They are recorded here rather than silently "fixed".

- **EX-009 Poison at turn start (`game.ts` `startTurnInternal`).** Poison deals its
  damage *"at the beginning of the turn, before anything else"*; reaching 0 Health
  downs the Character and **skips the rest of the turn**. Offering HUNK a held
  choice here would defer turn setup and break the down-skips-turn / revive flow.
  Ruling: poison resolves immediately in full; HUNK's optional −20 is **not**
  offered at turn-start poison. (Poison never ran through the post-action Ammo
  hook, so removing that grant does not change it.)
- **CH-015 Hunk (Alliance) lethal redirect.** *"When Hunk would take any damage,
  you can give that damage to your Partner instead."* This is offered retroactively
  from the post-action diff hook (damage lands first, then the choice). A hit that
  **downed** him is not offered (`!seat.downed` guard) because the down has already
  been applied; un-downing to redirect is not modelled. Ruling: the redirect is
  offered for non-lethal hits only. (This is a different ability from ch-045's
  reduction and is unchanged.)

## Tests

- `engine/hunkDamageReduction.test.ts` — explore hold (pre-existing).
- `engine/hunkNonExploreDamage.test.ts` — non-explore `dealDamageToCharacter` hold:
  hold / Accept (+Ammo) / Decline / lethal-decline downs / lethal-accept survives /
  downed skips / non-HUNK takes the hit directly.
- Full suite + conservation soak validate the AoE / attack / locations conversions
  and the grant removal.
