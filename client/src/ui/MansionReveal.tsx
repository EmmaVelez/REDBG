import type { JSX } from 'react';
import type { CardDef, GameState, Prompt } from '@re/game-core';
import { CardView } from './CardView';
import { CardBack } from './CardBack';
import { cardArtUrl } from './cardArt';
import { optionLabel } from './promptLabels';
import { ExploreRevealGroup } from './anims';

/**
 * Mansion-door reveal: shown after the owner explores and the fight resolves,
 * pausing the table until the player reads the revealed card and clicks
 * Continue. The engine resolves combat atomically, so the reveal renders from
 * the outcome (attached / escaped / taken).
 *
 * The panel is a BATTLE LINE, left to right: the exploring player's character
 * and Partner cards, the Weapons that were used, and the revealed card on the
 * right. A multi-explore reveals several cards in one action — the panel
 * shows ALL cards side by side.
 *
 * NON-Infected reveals (items, tokens, events with a Take/Send-to-bottom
 * choice) park the card in limbo and open a prompt. Those prompts render INSIDE
 * this panel - the overlay would otherwise cover the ActionBar they used to
 * live in - and the panel LOCKS (Continue disabled) until every one is answered.
 */

/** One of the exploring player's character cards, as shown beside the weapons. */
export interface RevealPartyMember {
  readonly def: CardDef;
  /** True when this character led the explore (it is the one that took the hit). */
  readonly leader: boolean;
  readonly hp?: number;
  readonly maxHp?: number;
  readonly decorations?: number;
  /** Purple health gauge: this character is carrying a counter (Poison). */
  readonly poisoned?: boolean;
}

export interface MansionRevealProps {
  /** Single card for attacks or legacy single-card explores. */
  readonly def?: CardDef;
  /** Multiple cards for multi-card explores. */
  readonly defs?: readonly CardDef[];
  /** Full explore group data for multi-card reveals. */
  readonly group?: ExploreRevealGroup;
  readonly resultText: string;
  /** Total damage the exploring player dealt with this attack. */
  readonly damage: number;
  /** Effective Health of the revealed Infected, when it is not the printed
   *  value (CI-011 Queen Leech's Health equals the leader's Max Health). */
  readonly hp?: number;
  /** Weapon definitions the exploring player used for this attack. */
  readonly weapons?: readonly CardDef[];
  /** "Your damage" for the exploring player; "Damage dealt" for someone
   *  watching a forced explore (FCH-008 Sherry). */
  /** Who explored: "Your explore" / "Ada's explore". Serves as the panel header. */
  readonly explorerName?: string;
  /** True when this card starts a DIFFERENT explorer's reveal block. */
  readonly explorerChanged?: boolean;
  readonly damageLabel?: string;
  /** Attribution for a forced explore (FCH-008 Sherry): "X forced you to
   *  Explore!" for the target, "You forced X to Explore!" for Sherry. */
  readonly forcedByLabel?: string;
  /** The exploring player's character + Partner, LEFT of the weapons. */
  readonly party?: readonly RevealPartyMember[];
  /** 0-based position of this card in a multi-card reveal (legacy). */
  readonly index?: number;
  /** How many cards this explore revealed (legacy). */
  readonly total?: number;
  /** Prompts the revealed card left open for the exploring seat. */
  readonly prompts?: readonly Prompt[];
  /** The game state, for resolving prompt option labels. */
  readonly state?: GameState;
  readonly onChooseOption?: (promptId: string, option: number) => void;
  readonly onContinue: () => void;
  /** Explore (default) or PvP attack: an attack has no Mansion card, so the
   *  right-hand card is the target Character and the panel reads as a battle. */
  readonly kind?: 'explore' | 'attack';
  /** Target Character Health for an attack. Characters track current and max
   *  Health separately (an Infected's `hp` is its printed Health). */
  readonly targetHp?: number;
  readonly targetMaxHp?: number;
  readonly targetDefeated?: boolean;
  /** Label for the card row beside the party ("Weapons used:" by default;
   *  "Infection cards:" when an Infected Character attacks). */
  readonly usedCardsLabel?: string;
}

/** One of the exploring player's character cards, as shown beside the weapons. */
export interface RevealPartyMember {
  readonly def: CardDef;
  /** True when this character led the explore (it is the one that took the hit). */
  readonly leader: boolean;
  readonly hp?: number;
  readonly maxHp?: number;
  readonly decorations?: number;
  /** Purple health gauge: this character is carrying a counter (Poison). */
  readonly poisoned?: boolean;
}

export function MansionReveal({
  def,
  defs,
  group,
  resultText,
  damage,
  hp,
  weapons,
  explorerName,
  explorerChanged = false,
  damageLabel = 'Your damage',
  forcedByLabel,
  party,
  index = 0,
  total = 1,
  prompts,
  state,
  onChooseOption,
  onContinue,
  kind = 'explore',
  targetHp,
  targetMaxHp,
  targetDefeated = false,
  usedCardsLabel = 'Weapons used:',
}: MansionRevealProps): JSX.Element {
  // For multi-card explores, use the first card as the "main" card for type checks
  const mainDef = defs && defs.length > 0 ? defs[0] : def;
  const isInfected = mainDef?.type === 'infected';
  const isAttack = kind === 'attack';
  const isMultiCard = defs !== undefined && defs.length > 1;
  const art = mainDef ? cardArtUrl(mainDef.id) : undefined;
  const isLast = index >= total - 1;
  const locked = prompts !== undefined && prompts.length > 0;
  const title = isAttack
    ? (targetDefeated ? 'The strike lands…' : 'Attack!')
    : (isInfected ? 'The door creaks open…' : 'You found something…');

  return (
    <div className="mansion-door-backdrop" data-mansion-door>
      <div className="mansion-door-panel" data-reveal-type={mainDef?.type ?? 'unknown'} data-reveal-kind={kind}>
        {explorerName !== undefined && explorerName !== '' && (
          <div className="mansion-door-explorer" data-reveal-explorer={explorerName}>{explorerName}</div>
        )}
        {explorerChanged && <div className="mansion-door-divider" data-reveal-divider />}
        <span className="mansion-door-title">{title}</span>
        {forcedByLabel !== undefined && forcedByLabel !== '' && (
          <div className="mansion-door-forced" data-forced-by>{forcedByLabel}</div>
        )}
        <div className="mansion-door-damage">{damageLabel}: <strong>{damage}</strong></div>
        <div className="mansion-door-battle">
          {party !== undefined && party.length > 0 && (
            <div className="mansion-door-party" data-reveal-party>
              {party.map((m, i) => {
                // Damage flashes only when combat occurred AND this character's HP is below max — the party snapshot comes from post-combat state so we compare against maxHp.
                const wasHit = damage > 0 && m.hp !== undefined && m.maxHp !== undefined && m.hp < m.maxHp;
                return (
                  <div
                    className={`mansion-door-party-member${m.leader ? ' is-leader' : ''}${wasHit ? ' has-damage' : ''}`}
                    key={`${m.def.id}-${i}`}
                    data-leader={m.leader || undefined}
                    data-damaged={wasHit || undefined}
                  >
                    <CardView
                      def={m.def}
                      compact
                      artOnly
                      hp={m.hp}
                      maxHp={m.maxHp}
                      decorations={m.decorations}
                      poisoned={m.poisoned}
                    />
                    {m.leader && <span className="mansion-door-leader-tag">LED</span>}
                  </div>
                );
              })}
            </div>
          )}
          {weapons !== undefined && weapons.length > 0 && (
            <div className="mansion-door-weapons" data-reveal-weapons>
              <span className="mansion-door-weapons-label">{usedCardsLabel}</span>
              <div className="mansion-door-weapons-row">
                {weapons.map((w, i) => (
                  <div className="mansion-door-weapon" key={`${w.id}-${i}`}>
                    <CardView def={w} compact />
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* Revealed cards: single card (attack/legacy) or multiple cards (multi-explore) */}
          <div className="mansion-door-cards" data-reveal-cards>
            {defs && defs.length > 1 ? (
              // Multi-card explore: show all cards side by side
              defs.map((cardDef, i) => (
                <div
                  key={`${cardDef.id}-${i}`}
                  className={`mansion-door-card${cardDef.type === 'infected' && damage > 0 ? ' has-defeated-infected' : ''}`}
                >
                  <div className="mansion-door-flip">
                    <div className="mansion-door-face">
                      <div
                        className="mansion-door-art"
                        style={cardArtUrl(cardDef.id) !== undefined ? { backgroundImage: `url(${cardArtUrl(cardDef.id)})` } : undefined}
                      />
                      <CardView
                        def={cardDef}
                        hideCost
                        hp={hp}
                        maxHp={hp}
                      />
                    </div>
                    <div className="mansion-door-back">
                      <CardBack />
                    </div>
                  </div>
                  <div className="mansion-door-dmg-flash" />
                </div>
              ))
            ) : (
              // Single card (attack or legacy single-card explore)
              (() => {
                const singleDef = defs?.[0] ?? def!;
                const singleArt = singleDef ? cardArtUrl(singleDef.id) : undefined;
                const singleIsInfected = singleDef?.type === 'infected';
                return (
                  <div
                    className={`mansion-door-card${singleIsInfected && damage > 0 ? ' has-defeated-infected' : ''}${isAttack && targetDefeated ? ' has-defeated-target' : ''}`}
                    key={`${singleDef.id ?? 'unknown'}-${index}`}
                  >
                    <div className="mansion-door-flip">
                      <div className="mansion-door-face">
                        <div
                          className="mansion-door-art"
                          style={singleArt !== undefined ? { backgroundImage: `url(${singleArt})` } : undefined}
                        />
                        <CardView
                          def={singleDef}
                          hideCost
                          hp={isAttack ? targetHp ?? hp : hp}
                          maxHp={isAttack ? targetMaxHp ?? hp : hp}
                        />
                      </div>
                      <div className="mansion-door-back">
                        <CardBack />
                      </div>
                    </div>
                    <div className="mansion-door-dmg-flash" />
                  </div>
                )
              })()
            )}
          </div>
        </div>
        <span className="mansion-door-result">{resultText}</span>
        {locked && (
          <div className="mansion-door-prompts" data-reveal-prompts={prompts.length}>
            {prompts.map((p, promptIndex) => (
              <div className="mansion-door-prompt" key={p.id} data-prompt={p.id} data-prompt-index={promptIndex}>
                <span className="mansion-door-prompt-text">{p.text}</span>
                <div className="mansion-door-prompt-options">
                  {p.options.map((opt, i) => (
                    <button
                      type="button"
                      key={i}
                      data-option={i}
                      onClick={() => onChooseOption?.(p.id, i)}
                    >
                      {state !== undefined ? optionLabel(state, opt, p.payload?.kind) : opt}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        <span className="mansion-door-result mansion-door-lock" data-reveal-locked={locked || undefined}>
          {locked ? 'Answer the choice above to continue.' : ''}
        </span>
        {total > 1 && (
          <span className="mansion-door-progress" data-reveal-progress>
            {index + 1} / {total}
          </span>
        )}
        <button
          type="button"
          className="mansion-door-continue btn-primary"
          onClick={onContinue}
          disabled={locked}
          data-reveal-locked={locked || undefined}
        >
          {isLast ? 'Continue' : 'Next'}
        </button>
      </div>
    </div>
  );
}

