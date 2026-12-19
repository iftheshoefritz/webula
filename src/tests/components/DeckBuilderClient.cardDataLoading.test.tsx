// The deck builder fetches the card data on the client (#2253). While it loads, nothing resolves a
// deck by name against an empty list, so no load reports its cards missing; once it arrives, the
// deck resolves.

// ── Mocks (must precede imports) ────────────────────────────────────────────

jest.mock('posthog-js', () => ({ capture: jest.fn(), identify: jest.fn(), init: jest.fn() }));

let mockSearchParamsValue = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => mockSearchParamsValue,
}));

jest.mock('next-auth/react', () => ({
  getSession: jest.fn().mockResolvedValue(null),
  signIn: jest.fn(),
}));

jest.mock('d3', () => ({
  tsvParse: (text: string) => {
    const lines = text.split('\n').filter(Boolean);
    if (lines.length < 2) return [];
    const headers = lines[0].split('\t');
    return lines.slice(1).map((line) => {
      const values = line.split('\t');
      return Object.fromEntries(headers.map((h, i) => [h, values[i] ?? '']));
    });
  },
}));

jest.mock('react-icons/fa', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-tooltip', () => ({ Tooltip: () => null }));
jest.mock('../../hooks/useFilterData', () => ({ __esModule: true, default: jest.fn().mockReturnValue([]) }));
jest.mock('../../components/SearchResults', () => () => null);
jest.mock('../../components/SearchBar', () => () => null);
jest.mock('../../components/SearchPills', () => () => null);
jest.mock('../../components/Help', () => () => null);
jest.mock('../../components/SkillsChart', () => () => null);
jest.mock('../../components/PileAggregateCostChart', () => () => null);
jest.mock('../../components/IconPill', () => () => null);
jest.mock('../../components/DrivePickerModal', () => ({ DrivePickerModal: () => null }));
jest.mock(
  'next/link',
  () =>
    function MockLink({ children, href }: { children: React.ReactNode; href: string }) {
      return <a href={href}>{children}</a>;
    },
);

// Each pile lists the names of its cards.
jest.mock(
  '../../components/DeckListPile',
  () =>
    function MockPile({ pileName, cardsForPile }: { pileName: string; cardsForPile: { originalName: string; count: number }[] }) {
      return <div data-testid={`pile-${pileName}`}>{cardsForPile.map((r) => `${r.count} ${r.originalName}`).join(', ')}</div>;
    },
);

// The upload of one file, as the uploader hands it over.
let mockUpload: ((files: { name: string; content: string }[]) => void) | null = null;
jest.mock(
  '../../components/DeckUploader',
  () =>
    function MockUploader({ onFilesLoad }: { onFilesLoad: (files: { name: string; content: string }[]) => void }) {
      mockUpload = onFilesLoad;
      return null;
    },
);

// ── Imports ──────────────────────────────────────────────────────────────────

import React from 'react';
import { render, act, screen, fireEvent } from '@testing-library/react';
import DeckBuilderClient from '../../components/DeckBuilderClient';
import { resetCardDataForTests } from '../../hooks/useCardData';
import { CARD_DATA_URL } from '../../app/decks/practice/offlineCache';

const TSV = [
  ['Name', 'Title', 'Subtitle', 'CollectorsInfo', 'Type', 'Keywords', 'ImageFile', 'Mission', 'DilemmaType', 'Unique'].join('\t'),
  // The first card of the fixture deck, `PRACTICE_DECK_TSV`.
  ['Tricorder', 'Tricorder', '', '1C001', 'Equipment', '', 'tricorder', '', '', 'N'].join('\t'),
  ['Invented Officer', 'Invented Officer', '', '1R002', 'Personnel', '', 'officer', '', '', 'Y'].join('\t'),
].join('\n');

// The card data answers when the test says so; every other request answers an empty list.
let releaseCardData: () => void = () => {};
const mockFetch = () => {
  const cardData = new Promise<{ ok: boolean; text: () => Promise<string> }>((resolve) => {
    releaseCardData = () => resolve({ ok: true, text: async () => TSV });
  });
  global.fetch = jest.fn((url: string) =>
    url === CARD_DATA_URL ? cardData : Promise.resolve({ ok: true, json: async () => [] }),
  ) as unknown as typeof fetch;
};

// The deck builder draws the desktop and the mobile layout, so each element shows twice.
const drawPile = () => screen.getAllByTestId('pile-Draw')[0].textContent;
const notice = () => screen.queryAllByTestId('card-data-notice')[0]?.textContent ?? null;
const missingWarning = () => screen.queryAllByTestId('deck-missing-cards-warning')[0] ?? null;

// The note shows in the search panel.
const openSearch = () => fireEvent.click(screen.getAllByRole('button', { name: 'Search' })[0]);

const arrive = async () => {
  await act(async () => {
    releaseCardData();
  });
  await act(async () => {});
};

describe('DeckBuilderClient – the card data loads on the client (#2253)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    resetCardDataForTests();
    mockSearchParamsValue = new URLSearchParams();
    mockUpload = null;
    mockFetch();
  });

  it('says the cards are loading, and drops the note once they arrive', async () => {
    await act(async () => {
      render(<DeckBuilderClient />);
    });
    openSearch();
    expect(notice()).toContain('Loading the cards');
    await arrive();
    expect(notice()).toBeNull();
  });

  it('says the card data is not available when the fetch fails', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch')) as unknown as typeof fetch;
    await act(async () => {
      render(<DeckBuilderClient />);
    });
    await act(async () => {});
    openSearch();
    expect(notice()).toContain('not available');
  });

  it('keeps the localStorage deck while the data loads, with no missing-cards notice', async () => {
    localStorage.setItem(
      'currentDeck',
      JSON.stringify({
        '1R002': {
          count: 2,
          row: { collectorsinfo: '1R002', originalName: 'Invented Officer', type: 'personnel', count: 2, pile: 'drawDeck' },
        },
      }),
    );
    await act(async () => {
      render(<DeckBuilderClient />);
    });
    expect(drawPile()).toBe('2 Invented Officer');
    expect(missingWarning()).toBeNull();
    await arrive();
    expect(drawPile()).toBe('2 Invented Officer');
    expect(missingWarning()).toBeNull();
  });

  it('builds the ?fixture=1 deck once the data arrives, not before', async () => {
    mockSearchParamsValue = new URLSearchParams('fixture=1');
    await act(async () => {
      render(<DeckBuilderClient />);
    });
    expect(drawPile()).toBe('');
    expect(missingWarning()).toBeNull();
    await arrive();
    expect(drawPile()).toBe('1 Tricorder');
  });

  it('holds an upload made while the data loads, and resolves it once the data arrives', async () => {
    await act(async () => {
      render(<DeckBuilderClient />);
    });
    await act(async () => {
      mockUpload!([{ name: 'Uploaded.txt', content: 'Deck:\n3\tInvented Officer' }]);
    });
    expect(missingWarning()).toBeNull();
    expect(drawPile()).toBe('');
    await arrive();
    expect(missingWarning()).toBeNull();
    expect(drawPile()).toBe('3 Invented Officer');
  });
});
