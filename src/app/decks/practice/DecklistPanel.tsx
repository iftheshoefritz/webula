import React from 'react';
import { DeckList } from '../../../types';
import { LAYER_CARD_PREVIEW } from '../../../lib/layers';
import Dialog from '../../../components/Dialog';
import DeckListItem from '../../../components/DeckListItem';
import { cardImageUrl } from '../../../lib/cardImageUrl';
import { cardPileFor, DeckPile } from '../deckBuilderUtils';

const PILES: { pile: DeckPile; title: string }[] = [
  { pile: 'mission', title: 'Missions' },
  { pile: 'dilemmaPile', title: 'Dilemmas' },
  { pile: 'drawDeck', title: 'Draw' },
];

type DecklistEntry = {
  key: string;
  name: string;
  originalTitle?: string;
  originalSubtitle?: string;
  count: number;
  imageSrc: string;
  unique: boolean;
};

// The deck as loaded, grouped by pile (#779), sorted by name within each pile.
export function decklistByPile(deck: DeckList): Record<DeckPile, DecklistEntry[]> {
  const result: Record<DeckPile, DecklistEntry[]> = { mission: [], dilemmaPile: [], drawDeck: [] };
  for (const [key, entry] of Object.entries(deck)) {
    if (!entry?.row || !(entry.count > 0)) continue;
    result[cardPileFor(entry.row)].push({
      key,
      name: entry.row.originalName ?? entry.row.name,
      originalTitle: entry.row.originalTitle,
      originalSubtitle: entry.row.originalSubtitle,
      count: entry.count,
      imageSrc: cardImageUrl(entry.row),
      unique: entry.row.unique === 'y',
    });
  }
  for (const pile of Object.keys(result) as DeckPile[]) {
    result[pile].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }
  return result;
}

// A read-only list of every card of the loaded deck (#779), opened from the game menu. It shows
// the deck as loaded, not where each card is now. Each row is the deck builder's `DeckListItem`
// without its plus and minus buttons (#899), so a hover or a tap on a name shows the card image
// and changes nothing; a tap outside the panel (the backdrop) or Escape closes it, the same
// convention the game menu follows.
export default function DecklistPanel({ deck, onClose }: { deck: DeckList; onClose: () => void }) {
  const byPile = decklistByPile(deck);
  return (
    // No title (#898): the X stands alone on the header line, and the dialog keeps its name through its label.
    <Dialog onClose={onClose} label="Decklist" backdropLabel="Close decklist" maxWidth="24rem" bodyTestId="decklist-scroll">
      {PILES.map(({ pile, title }) => {
        const entries = byPile[pile];
        const total = entries.reduce((sum, e) => sum + e.count, 0);
        return (
          <section key={pile} data-testid={`decklist-${pile}`} className="mb-3 last:mb-0">
            <h3 className="text-3xs uppercase tracking-[0.08em] text-text-muted">
              {title} ({total})
            </h3>
            {entries.length === 0 ? (
              <p className="py-1 text-2xs text-text-muted">None</p>
            ) : (
              <ul className="divide-y divide-solid divide-white/[0.06]">
                {entries.map((e) => (
                  <DeckListItem
                    key={e.key}
                    collectorsinfo={e.key}
                    count={e.count}
                    name={e.name}
                    originalTitle={e.originalTitle}
                    originalSubtitle={e.originalSubtitle}
                    imageSrc={e.imageSrc}
                    unique={e.unique}
                    previewLayer={LAYER_CARD_PREVIEW}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </Dialog>
  );
}
