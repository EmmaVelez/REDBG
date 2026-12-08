import { useState } from 'react';
import { useGameStore } from '../store';
import { ALL_CARDS, CUSTOM_CARDS, isSelectableCharacter } from '@re/game-core';
import type { CardDef } from '@re/game-core';
import { CardView } from './CardView';

/** Hand-sized card width matching the action bar hand cards (80px). */
const CARD_REFERENCE_WIDTH = 80;

/** CardReference page — all implemented cards grouped by type in collapsible sections. */
export function CardReference(): JSX.Element {
  const { room, setViewMode } = useGameStore();
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});

  // Collect all cards from all sources
  const allCards: CardDef[] = [...ALL_CARDS, ...CUSTOM_CARDS];

  // Filter to only cards that are actually implemented (have a type)
  const implementedCards = allCards.filter(c => c.type !== undefined);

  // Group cards by type
  const cardsByType = new Map<string, CardDef[]>();
  for (const card of implementedCards) {
    const type = card.type ?? 'unknown';
    const list = cardsByType.get(type) ?? [];
    list.push(card);
    cardsByType.set(type, list);
  }

  // Sort types for consistent display order
  const typeOrder = ['character', 'weapon', 'ammunition', 'item', 'action', 'event', 'infected', 'token', 'skill', 'location', 'counter', 'unknown'];
  const sortedTypes = [...cardsByType.keys()].sort((a, b) => {
    const ai = typeOrder.indexOf(a);
    const bi = typeOrder.indexOf(b);
    if (ai !== -1 && bi !== -1) return ai - bi;
    if (ai !== -1) return -1;
    if (bi !== -1) return 1;
    return a.localeCompare(b);
  });

  // Pretty type labels
  const typeLabels: Record<string, string> = {
    character: '👤 Characters',
    weapon: '⚔️ Weapons',
    ammunition: '🔫 Ammunition',
    item: '🧪 Items',
    action: '📜 Actions',
    event: '🎭 Events',
    infected: '🧟 Infected',
    token: '🏷️ Tokens',
    skill: '🎖️ Skills',
    location: '🏠 Locations',
    counter: '🔘 Counters',
    unknown: '❓ Unknown',
  };

  const toggleSection = (type: string) => {
    setExpandedSections(prev => ({ ...prev, [type]: !prev[type] }));
  };

  return (
    <div className="card-reference-page">
      <header className="card-reference-header">
        <button className="btn-back" onClick={() => setViewMode('lobby')}>
          ← Back to Lobby
        </button>
        <h1>Card Reference</h1>
        <p className="card-reference-hint">
          All implemented cards. Hover (desktop) or long-press (touch) for full-size card with art.
        </p>
      </header>

      <div className="card-reference-content">
        {sortedTypes.map(type => {
          const cards = cardsByType.get(type) ?? [];
          if (cards.length === 0) return null;
          const isExpanded = expandedSections[type] ?? true;
          return (
            <details
              key={type}
              className="card-reference-section"
              open={isExpanded}
              onToggle={() => toggleSection(type)}
            >
              <summary className="card-reference-section-title">
                <span>{typeLabels[type] ?? type}</span>
                <span className="card-count">{cards.length} cards</span>
              </summary>
              <div className="card-reference-grid">
                {cards
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map(card => (
                    <div
                      key={card.id}
                      className="card-reference-card"
                      style={{ width: CARD_REFERENCE_WIDTH, aspectRatio: '5 / 7' }}
                    >
                      <div className="card-reference-card-id">{card.id}</div>
                      <CardView
                        def={card}
                        compact={false}
                        artOnly={true}
                        decorations={card.type === 'character' ? 0 : undefined}
                        hp={card.type === 'character' ? card.maxHp : undefined}
                        maxHp={card.type === 'character' ? card.maxHp : undefined}
                      />
                    </div>
                  ))}
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}