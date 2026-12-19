'use client';
// The public card data of `/` and `/decks`, fetched on the client (#2253, part 1 of #2211). The
// pages no longer pass the rows in their HTML, which changed with every build: the client fetches
// `CARD_DATA_URL`, the URL the practice table reads too, so the service worker keeps one copy of
// it for all three pages. `parseCardData` gives the same rows `loadCards()` gave on the server; it
// loads, and d3 with it, with the data.
import { useEffect, useState } from 'react';
import type { CardData } from '../lib/parseCardData';
import { CARD_DATA_URL } from '../app/decks/practice/offlineCache';

export interface CardDataSet {
  data: CardData[];
  columns: string[];
}

// `unavailable`: the fetch failed or answered an error, offline with no stored copy above all.
export type CardDataState = { status: 'loading' } | ({ status: 'loaded' } & CardDataSet) | { status: 'unavailable' };

const LOADING: CardDataState = { status: 'loading' };
const UNAVAILABLE: CardDataState = { status: 'unavailable' };

// The rows of the card data, or null when they cannot be had.
export async function fetchCardData(): Promise<CardDataSet | null> {
  try {
    const response = await fetch(CARD_DATA_URL);
    if (!response.ok) return null;
    const text = await response.text();
    const { parseCardData } = await import('../lib/parseCardData');
    return parseCardData(text);
  } catch {
    return null;
  }
}

// One load per page: a soft navigation between `/` and `/decks` keeps the parsed rows. A failed
// load is not kept, so the next mount tries again.
let loaded: Promise<CardDataSet | null> | null = null;
function loadCardData(): Promise<CardDataSet | null> {
  if (!loaded) {
    loaded = fetchCardData().then((set) => {
      if (!set) loaded = null;
      return set;
    });
  }
  return loaded;
}

// For the tests: forget the loaded rows.
export function resetCardDataForTests() {
  loaded = null;
}

// The card data of the page. `given` stands in for the fetch, for a test that hands the rows over.
export function useCardData(given?: CardDataSet): CardDataState {
  const [state, setState] = useState<CardDataState>(LOADING);
  const fetching = !given;

  useEffect(() => {
    if (!fetching) return;
    let cancelled = false;
    loadCardData().then((set) => {
      if (!cancelled) setState(set ? { status: 'loaded', ...set } : UNAVAILABLE);
    });
    return () => {
      cancelled = true;
    };
  }, [fetching]);

  return given ? { status: 'loaded', ...given } : state;
}

export const NO_CARDS: CardData[] = [];
export const NO_COLUMNS: string[] = [];

// The note in place of the results while the card data is not there.
export function cardDataNotice(state: CardDataState): string | null {
  if (state.status === 'loading') return 'Loading the cards…';
  if (state.status === 'unavailable') return 'The card data is not available. It needs one online visit to this site.';
  return null;
}
