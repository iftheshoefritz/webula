// The practice table while offline (#1053): a deck that is not available offline shows the
// offline decks instead of the table, and Load deck shows them with no session or Drive request.
let mockSearchParamsValue = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => mockSearchParamsValue,
}));

jest.mock('../../../hooks/useDataFetching', () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock('../../../app/decks/deckBuilderUtils', () => ({
  ...jest.requireActual('../../../app/decks/deckBuilderUtils'),
  deckFromTsv: jest.fn(),
  extractDrawDeck: jest.fn(),
  shuffleArray: jest.fn((arr) => arr),
}));

jest.mock('next-auth/react', () => ({
  getSession: jest.fn(),
  signIn: jest.fn(),
}));

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

jest.mock('react-icons/fa', () => ({
  FaPlay: () => null,
  FaLayerGroup: () => null,
  FaMobileAlt: () => null,
  FaForward: () => null,
  FaTrash: () => null,
  FaFolder: () => null,
  FaFolderOpen: () => null,
  FaFolderPlus: () => null,
  FaSignInAlt: () => null,
  FaEdit: () => null,
  FaCheck: () => null,
  FaTimes: () => null,
  FaArrowLeft: () => null,
  FaExchangeAlt: () => null,
  FaRobot: () => null,
}));

jest.mock('next/link', () => {
  return function MockLink({ children, href }: { children: React.ReactNode; href: string }) {
    return <a href={href}>{children}</a>;
  };
});

import React from 'react';
import { render, screen, act, fireEvent, within } from '@testing-library/react';
import { getSession } from 'next-auth/react';
import PracticeDrawPage from '../../../app/decks/practice/PracticeTable';
import useDataFetching from '../../../hooks/useDataFetching';
import { extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { OFFLINE_DECKS_KEY, OfflineDeck } from '../../../app/decks/practice/offlineDecks';
import { fingerprint } from '../../../app/decks/practice/savedGame';
import { cardImageUrl } from '../../../lib/cardImageUrl';

const makeCards = (n: number, prefix: string) =>
  Array.from({ length: n }, (_, i) => ({
    collectorsinfo: `${prefix}${String(i + 1).padStart(3, '0')}`,
    originalName: `Card ${prefix}${i + 1}`,
    type: 'equipment',
    name: `card ${prefix}${i + 1}`,
    imagefile: `card_${prefix}${i + 1}`,
    pile: 'drawDeck',
    count: 1,
  }));

const deckOf = (cards: ReturnType<typeof makeCards>) => Object.fromEntries(cards.map((c) => [c.collectorsinfo, { count: 1, row: c }]));

const builderCards = makeCards(10, '1U');
const builderDeck = deckOf(builderCards);
const offlineCards = makeCards(20, '9R');
const offlineDeck = deckOf(offlineCards);

const recordOf = (deck: ReturnType<typeof deckOf>, name: string): OfflineDeck => ({
  fingerprint: fingerprint(deck),
  name,
  deck,
  urls: [],
  bytes: 2048,
  dataVersion: '',
  savedAt: '2026-10-09T00:00:00.000Z',
});

let fetchMock: jest.Mock;

const setOnline = (value: boolean) => {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => value });
};

const renderPage = async () => {
  await act(async () => {
    render(<PracticeDrawPage />);
  });
};

const drawPileCount = () => document.querySelector('[data-testid="draw-pile"]')?.getAttribute('data-pile-count');

describe('the practice table while offline (#1053)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('currentDeck', JSON.stringify(builderDeck));
    setOnline(false);

    (useDataFetching as jest.Mock).mockReturnValue({ data: [], loading: false });
    (extractDrawDeck as jest.Mock).mockImplementation((deck) => Object.values(deck).map((entry) => (entry as { row: unknown }).row));
    (getSession as jest.Mock).mockResolvedValue(null);
    fetchMock = jest.fn(() => Promise.reject(new TypeError('Failed to fetch')));
    global.fetch = fetchMock as unknown as typeof fetch;

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: jest.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      })),
    });
  });

  afterAll(() => setOnline(true));

  it('shows the not-available message and the offline decks for a deck not in the record', async () => {
    localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([recordOf(offlineDeck, 'Offline deck')]));
    await renderPage();

    expect(screen.getByText('This deck is not available offline.')).toBeInTheDocument();
    expect(document.querySelector('[data-testid="draw-pile"]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Play Offline deck' })).toBeInTheDocument();
  });

  it('deals the offline deck chosen from the message', async () => {
    localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([recordOf(offlineDeck, 'Offline deck')]));
    await renderPage();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Play Offline deck' }));
    });

    expect(screen.queryByText('This deck is not available offline.')).not.toBeInTheDocument();
    // 20 cards: a new game deals no hand (#1115).
    expect(drawPileCount()).toBe('20');
  });

  it('names the deck and offers its older offline version first when the builder edited it (#2285)', async () => {
    localStorage.setItem('deckFile', JSON.stringify({ id: 'drive-k', name: 'My Klingons' }));
    localStorage.setItem('deckTitle', JSON.stringify('My Klingons'));
    localStorage.setItem(
      OFFLINE_DECKS_KEY,
      JSON.stringify([recordOf(builderDeck, 'Another deck'), { ...recordOf(offlineDeck, 'My Klingons'), driveFileId: 'drive-k' }]),
    );
    // The builder's deck now differs from both records.
    localStorage.setItem('currentDeck', JSON.stringify(deckOf(makeCards(5, '2U'))));
    await renderPage();

    expect(screen.getByText('The current version of My Klingons is not available offline.')).toBeInTheDocument();
    expect(screen.getByText('You can play the offline version, which may be older.')).toBeInTheDocument();
    expect(screen.queryByText('This deck is not available offline.')).not.toBeInTheDocument();
    const plays = screen.getAllByRole('button', { name: /^Play / });
    expect(plays.map((b) => b.getAttribute('aria-label'))).toEqual(['Play My Klingons', 'Play Another deck']);

    await act(async () => {
      fireEvent.click(plays[0]);
    });
    expect(drawPileCount()).toBe('20');
  });

  it('matches a record with no Drive file by the name it was made under, not the builder title (#2285)', async () => {
    // Make available offline names the record from `deckFile.name`; the builder's title has moved on.
    localStorage.setItem('deckFile', JSON.stringify({ id: null, name: 'Local Klingons' }));
    localStorage.setItem('deckTitle', JSON.stringify('Local Klingons v2'));
    localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([recordOf(offlineDeck, 'Local Klingons')]));
    localStorage.setItem('currentDeck', JSON.stringify(deckOf(makeCards(5, '2U'))));
    await renderPage();

    expect(screen.getByText('The current version of Local Klingons is not available offline.')).toBeInTheDocument();
  });

  it("keeps the generic text when no record stands for the builder's deck (#2285)", async () => {
    localStorage.setItem('deckFile', JSON.stringify({ id: 'drive-k', name: 'My Klingons' }));
    localStorage.setItem('deckTitle', JSON.stringify('My Klingons'));
    localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([recordOf(offlineDeck, 'My Klingons')]));
    await renderPage();

    expect(screen.getByText('This deck is not available offline.')).toBeInTheDocument();
    expect(screen.queryByText(/The current version of/)).not.toBeInTheDocument();
  });

  it('renders the table for a deck in the record', async () => {
    localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([recordOf(builderDeck, 'My deck')]));
    await renderPage();

    expect(screen.queryByText('This deck is not available offline.')).not.toBeInTheDocument();
    expect(drawPileCount()).toBe('10');
  });

  it('renders the table online for a deck not in the record', async () => {
    setOnline(true);
    await renderPage();

    expect(screen.queryByText('This deck is not available offline.')).not.toBeInTheDocument();
    expect(drawPileCount()).toBe('10');
  });

  it('keeps the table of a game dealt online when the connection drops', async () => {
    setOnline(true);
    await renderPage();
    setOnline(false);
    await act(async () => {
      window.dispatchEvent(new Event('offline'));
    });

    expect(screen.queryByText('This deck is not available offline.')).not.toBeInTheDocument();
    expect(drawPileCount()).toBe('10');
  });

  it('Load deck shows the offline message and decks, and calls neither getSession nor /api/drive', async () => {
    localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([recordOf(builderDeck, 'My deck'), recordOf(offlineDeck, 'Offline deck')]));
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    await renderPage();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Load deck' }));
    });

    expect(screen.getByText('You are offline — Google Drive is not available.')).toBeInTheDocument();
    expect(screen.queryByText('Your decks')).not.toBeInTheDocument();
    expect(getSession).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining('/api/drive'), expect.anything());

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Play Offline deck' }));
    });

    expect(screen.queryByTestId('offline-deck-picker')).not.toBeInTheDocument();
    expect(drawPileCount()).toBe('20');
  });

  it('Load deck opens the offline decks in the shared Drive picker shell, which closes with × and the backdrop (#1110)', async () => {
    localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([recordOf(offlineDeck, 'Offline deck')]));
    await renderPage();
    const openPicker = async () => {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Load deck' }));
      });
    };

    await openPicker();
    const picker = screen.getByRole('dialog', { name: 'Load deck' });
    expect(picker).toHaveAttribute('data-testid', 'offline-deck-picker');
    expect(within(picker).getByText('Load deck')).toBeInTheDocument();
    const row = within(within(picker).getByTestId('offline-deck-choices')).getByTitle('Offline deck').closest('li')!;
    expect(row).toHaveTextContent(/\d+(\.\d+)? (B|KB|MB)/);
    expect(within(row).getByRole('button', { name: 'Play Offline deck' })).toBeInTheDocument();

    fireEvent.click(within(picker).getByRole('button', { name: 'Close panel' }));
    expect(screen.queryByTestId('offline-deck-picker')).not.toBeInTheDocument();

    // Load deck closed the splash menu; open it again from the menu button.
    fireEvent.click(screen.getByRole('button', { name: 'Game menu' }));
    await openPicker();
    fireEvent.click(screen.getByRole('button', { name: 'Close Load deck' }));
    expect(screen.queryByTestId('offline-deck-picker')).not.toBeInTheDocument();
  });

  // Each record offers a plain game and a bot game with any downloaded bot pile (#2120).
  describe('Play with text cards (#2299)', () => {
    // The card data is cached, and the cache holds 3 of the builder deck's 10 images.
    beforeEach(() => {
      (useDataFetching as jest.Mock).mockReturnValue({ data: [...builderCards, ...offlineCards], loading: false });
      const held = new Set(builderCards.slice(0, 3).map((c) => cardImageUrl(c)));
      (global as any).caches = {
        open: jest.fn(async () => ({ match: jest.fn(async (url: string) => (held.has(url) ? {} : undefined)) })),
      };
    });

    afterEach(() => {
      delete (global as any).caches;
    });

    it('offers the dealt deck with the count of its missing images, and opens the table for this deal', async () => {
      localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([recordOf(offlineDeck, 'Offline deck')]));
      await renderPage();

      expect(screen.getByText('This deck is not available offline.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Play Offline deck' })).toBeInTheDocument();
      expect(screen.getByTestId('text-card-count')).toHaveTextContent('7 cards will show as text');

      await act(async () => {
        fireEvent.click(screen.getByTestId('play-with-text-cards'));
      });
      expect(screen.queryByTestId('deck-not-offline')).not.toBeInTheDocument();
      expect(drawPileCount()).toBe('10');

      // The choice holds for this deal only: Reset deals again and offers it again.
      jest.spyOn(window, 'confirm').mockReturnValue(true);
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
      });
      expect(screen.getByTestId('deck-not-offline')).toBeInTheDocument();
      expect(screen.getByTestId('play-with-text-cards')).toBeInTheDocument();
    });

    it('keeps the block with no card data', async () => {
      (useDataFetching as jest.Mock).mockReturnValue({ data: [], loading: false });
      await renderPage();

      expect(screen.getByTestId('deck-not-offline')).toBeInTheDocument();
      expect(screen.queryByTestId('play-with-text-cards')).not.toBeInTheDocument();
    });

    it('offers nothing online', async () => {
      setOnline(true);
      await renderPage();

      expect(screen.queryByTestId('play-with-text-cards')).not.toBeInTheDocument();
      expect(drawPileCount()).toBe('10');
    });

    it("plays a record's pending edit with text cards and leaves the record unchanged", async () => {
      const edited = deckOf(makeCards(5, '3U'));
      const record = { ...recordOf(offlineDeck, 'Offline deck'), pendingEdit: { name: 'Offline deck II', deck: edited, savedAt: 'x' } };
      localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([record]));
      const stored = localStorage.getItem(OFFLINE_DECKS_KEY);
      await renderPage();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Play the edit of Offline deck with text cards' }));
      });

      expect(screen.queryByTestId('deck-not-offline')).not.toBeInTheDocument();
      expect(drawPileCount()).toBe('5');
      expect(localStorage.getItem(OFFLINE_DECKS_KEY)).toBe(stored);
    });
  });

  describe('the choice of a plain game or a bot game (#2120)', () => {
    const botPile = { id: 'beginner-pile', name: 'Beginner pile', affiliations: ['Federation'] };
    const dilemmas = (prefix: string) => deckOf(makeCards(2, prefix).map((c) => ({ ...c, type: 'dilemma', pile: 'dilemmaPile' })));
    const beginnerPile = { id: 'beginner-pile', name: 'Beginner pile', botPile, dilemmas: dilemmas('7B') };
    const chulaPile = { id: 'chula', name: 'Chula', dilemmas: dilemmas('7C') };
    const botGameText = async () => {
      if (!screen.queryByTestId('game-menu-bot-game')) {
        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'Game menu' }));
        });
      }
      return screen.queryByTestId('game-menu-bot-game')?.textContent ?? null;
    };
    const click = async (name: string) => {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name }));
      });
    };

    it('deals the plain game of a record with bot piles from the not-available list', async () => {
      localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([{ ...recordOf(offlineDeck, 'Offline deck'), botPiles: [beginnerPile] }]));
      await renderPage();
      await click('Play Offline deck');

      expect(drawPileCount()).toBe('20');
      expect(await botGameText()).toBeNull();
    });

    it('lists only the downloaded bot piles, and a pick deals a bot game with that pile', async () => {
      localStorage.setItem(
        OFFLINE_DECKS_KEY,
        JSON.stringify([
          { ...recordOf(offlineDeck, 'Offline deck'), botPiles: [beginnerPile] },
          { ...recordOf(deckOf(makeCards(5, '5X')), 'Other deck'), botPiles: [chulaPile] },
        ]),
      );
      await renderPage();
      await click('Play Offline deck against the bot');

      const list = screen.getByTestId('offline-deck-bot-pile');
      expect(
        within(list)
          .getAllByRole('button')
          .map((b) => b.getAttribute('data-testid')),
      ).toEqual(['bot-pile-chula', 'bot-pile-beginner-pile']);
      await act(async () => {
        fireEvent.click(screen.getByTestId('bot-pile-beginner-pile'));
      });
      expect(await botGameText()).toBe('Offline deck vs the bot (Beginner pile)');
    });

    it('goes Back from the bot piles to the decks', async () => {
      localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([{ ...recordOf(offlineDeck, 'Offline deck'), botPiles: [chulaPile] }]));
      await renderPage();
      await click('Play Offline deck against the bot');
      await click('Back');
      expect(screen.getByTestId('offline-deck-choices')).toBeInTheDocument();
    });

    it('deals a bot game with the Chula pile from Load deck', async () => {
      localStorage.setItem(
        OFFLINE_DECKS_KEY,
        JSON.stringify([recordOf(builderDeck, 'My deck'), { ...recordOf(offlineDeck, 'Offline deck'), botPiles: [chulaPile] }]),
      );
      jest.spyOn(window, 'confirm').mockReturnValue(true);
      await renderPage();
      await click('Load deck');
      await click('Play Offline deck against the bot');
      await act(async () => {
        fireEvent.click(screen.getByTestId('bot-pile-chula'));
      });

      expect(await botGameText()).toBe('Offline deck vs the bot (Chula)');
    });

    it('shows no bot button when no record holds a bot pile', async () => {
      localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([recordOf(offlineDeck, 'Offline deck')]));
      await renderPage();

      expect(screen.getByRole('button', { name: 'Play Offline deck' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Play Offline deck against the bot' })).not.toBeInTheDocument();
    });

    it('offers only the bot game of a #2119 record made during a bot game', async () => {
      localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([{ ...recordOf(offlineDeck, 'Offline deck'), opponent: 'bot', botPile }]));
      await renderPage();

      expect(screen.queryByRole('button', { name: 'Play Offline deck' })).not.toBeInTheDocument();
      await click('Play Offline deck against the bot');
      await act(async () => {
        fireEvent.click(screen.getByTestId('bot-pile-beginner-pile'));
      });
      expect(await botGameText()).toBe('Offline deck vs the bot (Beginner pile)');
    });
  });
});
