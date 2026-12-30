'use client';

import React, { useMemo, useState } from 'react';
import CardPreviewModal from './CardPreviewModal';
import { cardImageUrl } from '../lib/cardImageUrl';

interface ComparedDeck {
  id: string;
  name: string;
  rows: any[];
}

interface CardsInCommonTableProps {
  decks: ComparedDeck[];
  filterFunction?: (row: any) => boolean;
}

interface CardsInCommonRow {
  name: string;
  // The card row whose image a tap on the name shows (#493).
  card: any;
  countsByDeckId: Record<string, number>;
  numDecks: number;
}

type SortKey = 'name' | 'numDecks' | string;

export function aggregateCardsInCommon(decks: ComparedDeck[], filterFunction: (row: any) => boolean = () => true): CardsInCommonRow[] {
  const countsByName = new Map<string, Record<string, number>>();
  // The rows group by name, so different versions of a card merge into one row; the preview shows
  // the first version met (#493).
  const cardByName = new Map<string, any>();

  decks.forEach((deck) => {
    deck.rows.filter(filterFunction).forEach((row) => {
      const name = row.name;
      const countsByDeckId = countsByName.get(name) ?? {};
      countsByDeckId[deck.id] = (countsByDeckId[deck.id] ?? 0) + (row.count ?? 0);
      countsByName.set(name, countsByDeckId);
      if (!cardByName.has(name)) cardByName.set(name, row);
    });
  });

  return Array.from(countsByName.entries()).map(([name, countsByDeckId]) => ({
    name,
    card: cardByName.get(name),
    countsByDeckId,
    numDecks: decks.filter((deck) => (countsByDeckId[deck.id] ?? 0) > 0).length,
  }));
}

export default function CardsInCommonTable({ decks, filterFunction }: CardsInCommonTableProps) {
  const rows = useMemo(() => aggregateCardsInCommon(decks, filterFunction), [decks, filterFunction]);

  const maxThreshold = Math.max(decks.length, 1);
  // `null` means the user hasn't touched the stepper yet, so the threshold tracks
  // the current deck count.
  const [threshold, setThreshold] = useState<number | null>(null);
  const effectiveThreshold = useMemo(() => {
    if (threshold === null) return maxThreshold;
    return Math.min(Math.max(threshold, 1), maxThreshold);
  }, [threshold, maxThreshold]);

  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [selected, setSelected] = useState<CardsInCommonRow | null>(null);

  const filteredRows = useMemo(() => rows.filter((row) => row.numDecks > effectiveThreshold), [rows, effectiveThreshold]);

  const sortedRows = useMemo(() => {
    if (!sortKey) return filteredRows;

    const direction = sortDirection === 'asc' ? 1 : -1;
    return [...filteredRows].sort((a, b) => {
      if (sortKey === 'name') {
        return a.name.localeCompare(b.name) * direction;
      }
      if (sortKey === 'numDecks') {
        return (a.numDecks - b.numDecks) * direction || a.name.localeCompare(b.name);
      }
      const countA = a.countsByDeckId[sortKey] ?? 0;
      const countB = b.countsByDeckId[sortKey] ?? 0;
      return (countA - countB) * direction || a.name.localeCompare(b.name);
    });
  }, [filteredRows, sortKey, sortDirection]);

  const handleHeaderClick = (key: SortKey) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDirection('desc');
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-2xs text-text-secondary">
        Appearing in more than
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setThreshold(Math.max(effectiveThreshold - 1, 1))}
            className="btn-icon btn-icon-sm"
            aria-label="Decrease appearing in more than threshold"
          >
            &minus;
          </button>
          <span className="font-mono text-sm min-w-[2ch] text-center" aria-label="Appearing in more than">
            {effectiveThreshold}
          </span>
          <button
            type="button"
            onClick={() => setThreshold(Math.min(effectiveThreshold + 1, maxThreshold))}
            className="btn-icon btn-icon-sm"
            aria-label="Increase appearing in more than threshold"
          >
            +
          </button>
        </div>
        decks
      </div>
      <table className="text-2xs w-full">
        <thead>
          <tr>
            <th className="text-left text-text-secondary font-normal py-1 pr-4">
              <button type="button" onClick={() => handleHeaderClick('name')} className="hover:text-text-primary">
                Card
                {sortKey === 'name' && (sortDirection === 'desc' ? ' \u2193' : ' \u2191')}
              </button>
            </th>
            {decks.map((deck) => (
              <th key={deck.id} className="text-right text-text-secondary font-normal py-1 px-2">
                <button type="button" onClick={() => handleHeaderClick(deck.id)} className="hover:text-text-primary">
                  {deck.name}
                  {sortKey === deck.id && (sortDirection === 'desc' ? ' \u2193' : ' \u2191')}
                </button>
              </th>
            ))}
            <th className="text-right text-text-secondary font-normal py-1 px-2">
              <button type="button" onClick={() => handleHeaderClick('numDecks')} className="hover:text-text-primary">
                # decks
                {sortKey === 'numDecks' && (sortDirection === 'desc' ? ' \u2193' : ' \u2191')}
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((row) => (
            <tr key={row.name} className="group border-t border-white/10">
              <td className="text-text-primary py-1 pr-4 rounded-l transition-colors group-hover:bg-white/[0.04]">
                <button type="button" onClick={() => setSelected(row)} className="text-left hover:underline">
                  {row.name}
                </button>
              </td>
              {decks.map((deck) => (
                <td key={deck.id} className="text-right text-text-secondary py-1 px-2 transition-colors group-hover:bg-white/[0.04]">
                  {row.countsByDeckId[deck.id] ?? 0}
                </td>
              ))}
              <td className="text-right text-text-secondary py-1 px-2 rounded-r transition-colors group-hover:bg-white/[0.04]">
                {row.numDecks}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {selected && (
        <CardPreviewModal
          imageSrc={cardImageUrl(selected.card)}
          name={selected.name}
          row={selected.card}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
