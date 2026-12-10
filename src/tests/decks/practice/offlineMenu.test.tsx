jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

// One stable array: a fresh `data` each render would rerun the page's deck load forever.
const mockData: unknown[] = [];
jest.mock('../../../hooks/useDataFetching', () => ({
  __esModule: true,
  default: () => ({ data: mockData, loading: false }),
}));

jest.mock('../../../app/decks/deckBuilderUtils', () => ({
  ...jest.requireActual('../../../app/decks/deckBuilderUtils'),
  shuffleArray: jest.fn((arr) => arr),
}));

jest.mock('react-icons/fa', () => ({
  FaLayerGroup: () => null,
  FaMobileAlt: () => null,
  FaForward: () => null,
}));

jest.mock('next/link', () => {
  return function MockLink({ children, href }: { children: React.ReactNode; href: string }) {
    return <a href={href}>{children}</a>;
  };
});

jest.mock('../../../app/decks/practice/editCurrentDeck', () => ({
  ...jest.requireActual('../../../app/decks/practice/editCurrentDeck'),
  navigateTo: jest.fn(),
}));

// The store of #1050 is mocked: these tests cover the menu, not the cache. The mock hook keeps
// the same state as `useOfflineDecks`, and calls the mocked download and remove.
const mockMakeDeckOffline = jest.fn();
const mockRemoveOfflineDeck = jest.fn();
let mockRecord: any[] = [];
jest.mock('../../../app/decks/practice/offlineDecks', () => {
  const { useState } = jest.requireActual('react');
  const { fingerprint } = jest.requireActual('../../../app/decks/practice/savedGame');
  return {
    PENDING_EDIT_LABEL: jest.requireActual('../../../app/decks/practice/offlineDecks').PENDING_EDIT_LABEL,
    // The count of the images a pending edit misses (#2299): 2 for any deck.
    useMissingImageCount: (deck: unknown) => (deck ? 2 : null),
    useOfflineDecks: () => {
      const [decks, setDecks] = useState(() => mockRecord);
      const [progress, setProgress] = useState(null);
      const [failed, setFailed] = useState([]);
      const makeOffline = async (name: string, deck: unknown, botGame?: unknown, driveFileId?: string) => {
        setFailed([]);
        setProgress({ done: 0, total: 0, bytes: 0 });
        try {
          const result = await mockMakeDeckOffline(name, deck, [], setProgress, botGame, driveFileId);
          if (!result.offline) setFailed(result.failed);
          setDecks(mockRecord);
          return result;
        } finally {
          setProgress(null);
        }
      };
      const remove = async (deck: unknown) => setDecks(await mockRemoveOfflineDeck(deck));
      const isOffline = (deck: any) => decks.some((d: any) => d.fingerprint === fingerprint(deck));
      return { decks, progress, refreshing: false, failed, makeOffline, remove, isOffline, data: [] };
    },
  };
});

import React from 'react';
import { render, screen, act, fireEvent, within, cleanup } from '@testing-library/react';
import PracticeDrawPage from '../../../app/decks/practice/PracticeTable';
import { fingerprint } from '../../../app/decks/practice/savedGame';
import { navigateTo } from '../../../app/decks/practice/editCurrentDeck';
import { EDIT_DECK_HANDOFF_KEY } from '../../../hooks/useDriveSync';
import { lackeyText } from '../../../app/decks/deckBuilderUtils';

const row = (collectorsinfo: string, originalName: string, type: string) => ({
  collectorsinfo,
  originalName,
  name: originalName.toLowerCase(),
  type,
  imagefile: collectorsinfo,
});

const deck = {
  '1M001': { count: 1, row: row('1M001', 'Test Mission', 'mission') },
  '1D001': { count: 2, row: row('1D001', 'Test Dilemma', 'dilemma') },
  '1P001': { count: 3, row: row('1P001', 'Test Personnel', 'personnel') },
};

const recordOf = (name: string, bytes: number) => ({
  fingerprint: fingerprint(deck as any),
  name,
  deck,
  urls: ['/cardimages/1M001.jpg'],
  bytes,
  dataVersion: '',
  savedAt: '2026-10-09T00:00:00.000Z',
});

describe('the offline items of the game menu (#1052)', () => {
  const persist = jest.fn().mockResolvedValue(true);
  const estimate = jest.fn().mockResolvedValue({ usage: 2 * 1024 * 1024, quota: 100 * 1024 * 1024 });

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('currentDeck', JSON.stringify(deck));
    localStorage.setItem('deckFile', JSON.stringify({ id: null, name: 'Borg Rush' }));
    mockRecord = [];
    mockMakeDeckOffline.mockReset();
    mockRemoveOfflineDeck.mockReset();
    persist.mockClear();
    estimate.mockClear();
    Object.defineProperty(navigator, 'storage', { configurable: true, value: { persist, estimate } });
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

  // Opens the Offline sub-view from the item list, through Settings & help (#1437).
  const openOffline = async () => {
    fireEvent.click(screen.getByRole('button', { name: /^Settings & help/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Offline/ }));
    });
  };

  // Renders the page and opens the Offline sub-view of the splash (#1087).
  const renderPage = async () => {
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    await openOffline();
  };

  it('opens a sub-view with Make available offline and the offline decks from one Offline item', async () => {
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    expect(screen.queryByRole('button', { name: 'Make available offline' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Offline decks' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Offline' })).not.toBeInTheDocument();

    await openOffline();
    expect(screen.getByRole('button', { name: 'Make available offline' })).toBeEnabled();
    expect(screen.getByTestId('offline-decks-list')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
  });

  it('goes up one level on Back: Offline, then Settings & help, then the item list (#1437)', async () => {
    await renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByTestId('game-menu-settings')).toBeInTheDocument();
    expect(screen.queryByTestId('offline-decks-list')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.queryByTestId('game-menu-settings')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
  });

  it('goes up one level on Escape, and Escape on the item list closes the splash (#1437)', async () => {
    await renderPage();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('game-menu-settings')).toBeInTheDocument();
    expect(screen.queryByTestId('offline-decks-list')).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('game-menu-splash')).toBeInTheDocument();
    expect(screen.queryByTestId('game-menu-settings')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('game-menu-splash')).not.toBeInTheDocument();
  });

  it('reopens on the item list after it closed in the Settings & help sub-view', async () => {
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Settings & help' }));
    expect(screen.getByTestId('game-menu-settings')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Game menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Game menu' }));
    expect(screen.queryByTestId('game-menu-settings')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
  });

  it('reopens on the item list after it closed in the Offline sub-view', async () => {
    await renderPage();
    expect(screen.getByTestId('offline-decks-list')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Game menu' }));
    expect(screen.queryByTestId('game-menu-splash')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Game menu' }));
    expect(screen.getByTestId('game-menu-splash')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
    expect(screen.queryByTestId('offline-decks-list')).not.toBeInTheDocument();
  });

  it('keeps a download counting after Back, and shows the count on the Offline item and on Settings & help', async () => {
    let report: (p: { done: number; total: number; bytes: number }) => void = () => {};
    mockMakeDeckOffline.mockImplementation((_name, _d, _data, onProgress) => {
      report = onProgress;
      onProgress({ done: 3, total: 10, bytes: 2048 });
      return new Promise(() => {});
    });
    await renderPage();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Make available offline' }));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: 'Offline · 3 / 10' })).toBeInTheDocument();

    await act(async () => {
      report({ done: 7, total: 10, bytes: 4096 });
    });
    expect(screen.getByRole('button', { name: 'Offline · 7 / 10' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: 'Settings & help · 7 / 10' })).toBeInTheDocument();
  });

  it('shows the progress, names the deck from deckFile, and then reads Available offline', async () => {
    let finish: (value: unknown) => void = () => {};
    mockMakeDeckOffline.mockImplementation((name, d, _data, onProgress) => {
      onProgress({ done: 3, total: 10, bytes: 2048 });
      return new Promise((resolve) => {
        finish = () => {
          mockRecord = [recordOf(name, 4096)];
          resolve({ offline: true, record: mockRecord[0] });
        };
      });
    });
    await renderPage();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Make available offline' }));
    });
    expect(mockMakeDeckOffline.mock.calls[0][0]).toBe('Borg Rush');
    expect(mockMakeDeckOffline.mock.calls[0][1]).toEqual(deck);
    expect(screen.getByTestId('offline-progress')).toHaveTextContent('3 / 10 cards · 2.0 KB');
    expect(persist).toHaveBeenCalledTimes(1);

    await act(async () => {
      finish(undefined);
    });
    expect(screen.queryByTestId('offline-progress')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Available offline ✓' })).toBeDisabled();
  });

  it('lists the cards of a failed download and retries', async () => {
    mockMakeDeckOffline.mockResolvedValueOnce({
      offline: false,
      failed: [{ url: '/cardimages/1P001.jpg', name: 'Test Personnel' }],
    });
    await renderPage();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Make available offline' }));
    });
    const failed = screen.getByTestId('offline-failed');
    expect(within(failed).getByText('Test Personnel')).toBeInTheDocument();

    mockMakeDeckOffline.mockImplementationOnce(async (name) => {
      mockRecord = [recordOf(name, 100)];
      return { offline: true, record: mockRecord[0] };
    });
    await act(async () => {
      fireEvent.click(within(failed).getByRole('button', { name: 'Retry' }));
    });
    expect(mockMakeDeckOffline).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('offline-failed')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Available offline ✓' })).toBeDisabled();
  });

  it('lists the offline decks with their size and the storage use, and removes one', async () => {
    mockRecord = [recordOf('Borg Rush', 3 * 1024 * 1024)];
    mockRemoveOfflineDeck.mockImplementation(async () => {
      mockRecord = [];
      return [];
    });
    await renderPage();
    expect(screen.getByRole('button', { name: 'Available offline ✓' })).toBeDisabled();

    const list = screen.getByTestId('offline-decks-list');
    expect(within(list).getByText(/Borg Rush/)).toBeInTheDocument();
    expect(within(list).getByText(/3\.0 MB/)).toBeInTheDocument();
    expect(screen.getByTestId('offline-storage')).toHaveTextContent('Storage used: 2.0 MB of 100.0 MB');

    await act(async () => {
      fireEvent.click(within(list).getByRole('button', { name: 'Remove Borg Rush' }));
    });
    expect(mockRemoveOfflineDeck).toHaveBeenCalledWith(deck);
    expect(within(list).queryByText(/Borg Rush/)).not.toBeInTheDocument();
    expect(within(list).getByText('No offline decks yet.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Make available offline' })).toBeEnabled();
  });

  // The record keeps the table's bot game (#2119): a plain game passes none.
  it('passes no bot game of a plain game to the download', async () => {
    mockMakeDeckOffline.mockResolvedValue({ offline: false, failed: [] });
    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Make available offline' }));
    });
    expect(mockMakeDeckOffline.mock.calls[0][4]).toBeUndefined();
  });

  it('passes the bot game and its pile of a saved bot game to the download', async () => {
    mockMakeDeckOffline.mockResolvedValue({ offline: false, failed: [] });
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    // The game is saved; make the save a bot game against a beginner pile, and load it again.
    const key = Object.keys(localStorage).find((k) => k.startsWith('practiceGame'))!;
    const save = JSON.parse(localStorage.getItem(key)!);
    const botPile = { id: 'beginner-pile', name: 'Beginner pile', affiliations: ['Federation'] };
    save.table = { ...save.table, opponent: 'bot', botPile };
    localStorage.setItem(key, JSON.stringify(save));
    cleanup();
    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Make available offline' }));
    });
    expect(mockMakeDeckOffline.mock.calls[0][4]).toEqual({ opponent: 'bot', botPile, plainDeck: null });
  });

  // A save of a bot game keeps the deck's own dilemmas (#2120), and the download gets them.
  it('passes the plain deck of a saved bot game to the download', async () => {
    mockMakeDeckOffline.mockResolvedValue({ offline: false, failed: [] });
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    const key = Object.keys(localStorage).find((k) => k.startsWith('practiceGame'))!;
    const save = JSON.parse(localStorage.getItem(key)!);
    save.table = { ...save.table, opponent: 'bot' };
    save.plainDeck = save.dealtDeck;
    localStorage.setItem(key, JSON.stringify(save));
    cleanup();
    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Make available offline' }));
    });
    expect(mockMakeDeckOffline.mock.calls[0][4]).toEqual({ opponent: 'bot', plainDeck: save.dealtDeck });
  });
});

describe('the Edit action of an offline deck (#2276)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('currentDeck', JSON.stringify(deck));
    localStorage.setItem('deckFile', JSON.stringify({ id: 'drive-9', name: 'Borg Rush' }));
    mockRecord = [];
    mockMakeDeckOffline.mockReset();
    (navigateTo as jest.Mock).mockClear();
    Object.defineProperty(navigator, 'storage', { configurable: true, value: { estimate: jest.fn().mockResolvedValue(null) } });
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

  afterEach(cleanup);

  const renderOffline = async () => {
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    fireEvent.click(screen.getByRole('button', { name: /^Settings & help/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Offline/ }));
    });
  };

  it('opens the record in the builder under its name, linked to its Drive file and fingerprint', async () => {
    mockRecord = [{ ...recordOf('Borg Rush', 10), driveFileId: 'drive-1' }];
    await renderOffline();

    fireEvent.click(screen.getByRole('button', { name: 'Edit Borg Rush' }));

    expect(navigateTo).toHaveBeenCalledWith('/decks?editDeck=1');
    expect(JSON.parse(sessionStorage.getItem(EDIT_DECK_HANDOFF_KEY) ?? 'null')).toEqual({
      name: 'Borg Rush',
      contents: lackeyText(deck as any),
      driveFileId: 'drive-1',
      offlineFingerprint: fingerprint(deck as any),
    });
  });

  it('opens the pending edit of a record offline, and says the edit waits (#2277)', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    const edited = { ...deck, '1P002': { count: 1, row: row('1P002', 'Other Personnel', 'personnel') } };
    mockRecord = [{ ...recordOf('Borg Rush', 10), pendingEdit: { name: 'Borg Rush II', deck: edited, savedAt: 'x' } }];
    try {
      await renderOffline();
      expect(screen.getByTestId('offline-pending-edit')).toHaveTextContent('Edited — downloads when online');
      expect(screen.getByTestId('offline-pending-images')).toHaveTextContent('2 images to download');

      fireEvent.click(screen.getByRole('button', { name: 'Edit Borg Rush' }));

      expect(navigateTo).toHaveBeenCalledWith('/decks?editDeck=1');
      expect(JSON.parse(sessionStorage.getItem(EDIT_DECK_HANDOFF_KEY) ?? 'null')).toEqual({
        name: 'Borg Rush II',
        contents: lackeyText(edited as any),
        offlineFingerprint: fingerprint(deck as any),
      });
    } finally {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    }
  });

  it('offers no Edit for a bot-only record', async () => {
    mockRecord = [{ ...recordOf('Bot deck', 10), botOnly: true }];
    await renderOffline();
    expect(screen.getByRole('button', { name: 'Remove Bot deck' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Bot deck' })).not.toBeInTheDocument();
  });

  it("keeps the builder's Drive file when the builder's deck is made available offline", async () => {
    mockMakeDeckOffline.mockResolvedValue({ offline: true, record: recordOf('Borg Rush', 10) });
    await renderOffline();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Make available offline' }));
    });
    expect(mockMakeDeckOffline).toHaveBeenCalledWith('Borg Rush', expect.anything(), [], expect.any(Function), undefined, 'drive-9');
  });
});
