// The game menu's Load deck item (#780): opens the Drive picker, and deals a new game from the
// chosen deck after a confirm.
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
}));

jest.mock('next/link', () => {
  return function MockLink({ children, href }: { children: React.ReactNode; href: string }) {
    return <a href={href}>{children}</a>;
  };
});

import React from 'react';
import { render, screen, act, fireEvent, within } from '@testing-library/react';
import { getSession, signIn } from 'next-auth/react';
import PracticeDrawPage from '../../../app/decks/practice/PracticeTable';
import useDataFetching from '../../../hooks/useDataFetching';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { PRACTICE_DECK_TSV } from '../../../lib/practiceDeck';
import { answerTableConfirm } from '../../fixtures/tableConfirm';
import { FULLSCREEN_RESTORE_KEY, resetRestoreOfferForTests } from '../../../app/decks/practice/useFullscreen';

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

// The builder's deck holds 10 cards and the Drive deck 20. A deal deals no hand and leaves every card
// in the draw deck (#1115).
const builderCards = makeCards(10, '1U');
const builderDeck = deckOf(builderCards);
const driveCards = makeCards(20, '9R');
const driveDeck = deckOf(driveCards);

const session = { expires: new Date(Date.now() + 3600_000).toISOString(), hasDriveScope: true };
const driveFile = { id: 'file-1', name: 'My Drive deck' };

let fetchMock: jest.Mock;

const drawPileCount = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /^download from the draw deck$/i }));
  });
  // The carousel (#2061) draws only the cards near the middle, so the count comes from its title.
  const count = parseInt(screen.getByTestId('pile-size').textContent ?? '', 10);
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /^close draw deck$/i }));
  });
  return count;
};

const renderPage = async () => {
  await act(async () => {
    render(<PracticeDrawPage />);
  });
};

const openPicker = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Load deck' }));
  });
};

// A whole deck loads in two steps (#1290): Missions + draw on the deck, then Dilemmas on the same deck.
const loadWholeDeck = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Load the missions and draw deck of My Drive deck' }));
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Load the dilemmas of My Drive deck' }));
  });
};

describe('Load deck in the practice game menu (#780)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSearchParamsValue = new URLSearchParams();
    localStorage.clear();
    localStorage.setItem('currentDeck', JSON.stringify(builderDeck));

    (useDataFetching as jest.Mock).mockReturnValue({ data: builderCards, loading: false });
    (deckFromTsv as jest.Mock).mockReturnValue(driveDeck);
    (extractDrawDeck as jest.Mock).mockImplementation((deck) => Object.values(deck).map((entry) => (entry as { row: unknown }).row));
    (getSession as jest.Mock).mockResolvedValue(null);

    fetchMock = jest.fn((url: string) => {
      if (url.startsWith('/api/drive?')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ files: [driveFile] }) });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve('drive deck tsv') });
    });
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

  it('has a Load deck item that closes the menu and opens the picker', async () => {
    await renderPage();

    await openPicker();

    expect(screen.getByRole('button', { name: 'Game menu' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Your decks')).toBeInTheDocument();
  });

  it('shows the sign-in button when signed out, and fetches no file list', async () => {
    await renderPage();

    await openPicker();

    const signInButton = screen.getByRole('button', { name: /sign in with google to load drive decks/i });
    // The folder indexes load signed out too (#1389), but no Drive list.
    expect(fetchMock.mock.calls.some(([url]) => String(url).startsWith('/api/drive'))).toBe(false);

    fireEvent.click(signInButton);
    expect(signIn).toHaveBeenCalledWith(
      'google',
      { callbackUrl: '/decks/practice?openPicker=true' },
      expect.objectContaining({ scope: expect.stringContaining('drive.appdata') }),
    );
  });

  it('opens the picker after a sign-in that started from Load deck (#980)', async () => {
    (getSession as jest.Mock).mockResolvedValue(session);
    mockSearchParamsValue = new URLSearchParams('openPicker=true');
    window.history.replaceState({}, '', '/decks/practice?openPicker=true');
    await renderPage();

    expect(screen.getByText('Your decks')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Load the missions and draw deck of My Drive deck' })).toBeInTheDocument();
    expect(window.location.search).toBe('');
  });

  it('does not open the picker on a normal load (#980)', async () => {
    await renderPage();

    expect(screen.queryByText('Your decks')).not.toBeInTheDocument();
    expect(getSession).not.toHaveBeenCalled();
  });

  it('deals the chosen deck after a confirm, closes the picker, and Reset deals it again', async () => {
    (getSession as jest.Mock).mockResolvedValue(session);
    answerTableConfirm(true);
    await renderPage();
    expect(await drawPileCount()).toBe(10);

    await openPicker();
    await loadWholeDeck();

    expect(fetchMock).toHaveBeenCalledWith('/api/drive/file-1', expect.objectContaining({ method: 'GET' }));
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/drive/file-1')).toHaveLength(1);
    expect(deckFromTsv).toHaveBeenCalledWith('drive deck tsv', builderCards);
    expect(screen.queryByText('Your decks')).not.toBeInTheDocument();
    expect(await drawPileCount()).toBe(20);

    // Reset deals the loaded deck again, and the builder's deck stays as it was.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Game menu' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    });
    expect(await drawPileCount()).toBe(20);
    expect(localStorage.getItem('currentDeck')).toBe(JSON.stringify(builderDeck));
  });

  it('keeps the game when the confirm is cancelled', async () => {
    (getSession as jest.Mock).mockResolvedValue(session);
    answerTableConfirm(false);
    await renderPage();

    await openPicker();
    await loadWholeDeck();

    expect(fetchMock).not.toHaveBeenCalledWith('/api/drive/file-1', expect.anything());
    expect(screen.getByText('Dilemmas for My Drive deck')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    });
    expect(screen.queryByText('Dilemmas for My Drive deck')).not.toBeInTheDocument();
    expect(await drawPileCount()).toBe(10);
  });

  // #1473: the in-page confirm renders inside the game layer, the element in fullscreen, so it shows there, and a
  // native dialog does not take the table out of fullscreen on iPadOS.
  it('confirms Reset in the game layer, where Cancel keeps the game', async () => {
    await renderPage();
    const layer = screen.getByTestId('practice-game-layer');
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: layer });
    try {
      // The game menu's splash shows on load.
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
      });
      const dialog = screen.getByTestId('table-confirm');
      expect(layer).toContainElement(dialog);
      expect(dialog).toHaveTextContent('Reset the game? This will throw away the current game.');

      await act(async () => {
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      });
      expect(screen.queryByTestId('table-confirm')).not.toBeInTheDocument();
      expect(await drawPileCount()).toBe(10);
    } finally {
      delete (document as unknown as Record<string, unknown>).fullscreenElement;
    }
  });

  // #1473: a sign-in or a reload that ended fullscreen leaves a flag, and the table offers one tap back.
  it('offers one tap back to fullscreen after a navigation that ended it', async () => {
    const requestFullscreen = jest.fn(() => Promise.resolve());
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
    HTMLElement.prototype.requestFullscreen = requestFullscreen;
    sessionStorage.setItem(FULLSCREEN_RESTORE_KEY, '1');
    resetRestoreOfferForTests();
    try {
      await renderPage();
      const restore = screen.getByTestId('fullscreen-restore');
      expect(screen.getByTestId('practice-game-layer')).toContainElement(restore);

      await act(async () => {
        fireEvent.click(within(restore).getByRole('button', { name: 'Back to fullscreen' }));
      });
      expect(requestFullscreen).toHaveBeenCalledTimes(1);
      expect(requestFullscreen.mock.contexts[0]).toBe(screen.getByTestId('practice-game-layer'));
      expect(screen.queryByTestId('fullscreen-restore')).not.toBeInTheDocument();
      expect(sessionStorage.getItem(FULLSCREEN_RESTORE_KEY)).toBeNull();
    } finally {
      delete (document as unknown as Record<string, unknown>).fullscreenEnabled;
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).requestFullscreen;
      sessionStorage.clear();
    }
  });

  it('offers no way back to fullscreen on a plain load', async () => {
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
    HTMLElement.prototype.requestFullscreen = jest.fn(() => Promise.resolve());
    resetRestoreOfferForTests();
    try {
      await renderPage();
      expect(screen.queryByTestId('fullscreen-restore')).not.toBeInTheDocument();
    } finally {
      delete (document as unknown as Record<string, unknown>).fullscreenEnabled;
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).requestFullscreen;
    }
  });

  it('keeps the game when the deck fetch fails', async () => {
    (getSession as jest.Mock).mockResolvedValue(session);
    answerTableConfirm(true);
    fetchMock.mockImplementation((url: string) =>
      url.startsWith('/api/drive?')
        ? Promise.resolve({ ok: true, json: () => Promise.resolve({ files: [driveFile] }) })
        : Promise.resolve({ ok: false, status: 401, json: () => Promise.resolve({}) }),
    );
    await renderPage();

    await openPicker();
    await loadWholeDeck();

    expect(deckFromTsv).not.toHaveBeenCalled();
    expect(await drawPileCount()).toBe(10);
  });

  it('still deals the fixture deck with ?fixture=1', async () => {
    mockSearchParamsValue = new URLSearchParams('fixture=1');
    await renderPage();

    expect(deckFromTsv).toHaveBeenCalledWith(PRACTICE_DECK_TSV, builderCards);
    expect(getSession).not.toHaveBeenCalled();
  });
});

// With no deck on the table (#949) the splash shows Load deck alone, and nothing closes it but a
// deck: the picker covers it, and a picker closed with no deck dealt brings it back.
describe('the game menu with no deck on the table (#949)', () => {
  const splashItems = () =>
    within(screen.getByTestId('game-menu-splash'))
      .getAllByRole('button')
      .map((b) => b.textContent);

  beforeEach(() => {
    jest.clearAllMocks();
    mockSearchParamsValue = new URLSearchParams();
    localStorage.clear();

    (useDataFetching as jest.Mock).mockReturnValue({ data: builderCards, loading: false });
    (deckFromTsv as jest.Mock).mockReturnValue(driveDeck);
    (extractDrawDeck as jest.Mock).mockImplementation((deck) => Object.values(deck).map((entry) => (entry as { row: unknown }).row));
    (getSession as jest.Mock).mockResolvedValue(null);

    fetchMock = jest.fn((url: string) => {
      if (url.startsWith('/api/drive?')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ files: [driveFile] }) });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve('drive deck tsv') });
    });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('shows Load deck alone, and neither Escape, the menu button nor the game log button closes it', async () => {
    await renderPage();

    expect(splashItems()).toEqual(['Load deck']);

    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(screen.getByTestId('game-menu-splash')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Game menu' }));
    });
    expect(screen.getByTestId('game-menu-splash')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Game menu' })).toHaveAttribute('aria-expanded', 'true');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Game log' }));
    });
    expect(screen.getByTestId('game-menu-splash')).toBeInTheDocument();
  });

  it('shows Load deck alone when currentDeck does not parse', async () => {
    localStorage.setItem('currentDeck', '{not json');
    await renderPage();

    expect(splashItems()).toEqual(['Load deck']);
  });

  it('hides the splash under the picker, and shows it again when the picker closes with no deck', async () => {
    await renderPage();

    await openPicker();
    expect(screen.queryByTestId('game-menu-splash')).not.toBeInTheDocument();
    expect(screen.getByText('Your decks')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    });
    expect(screen.queryByText('Your decks')).not.toBeInTheDocument();
    expect(splashItems()).toEqual(['Load deck']);
  });

  it('deals a deck picked in the picker, and then the splash has all its items', async () => {
    (getSession as jest.Mock).mockResolvedValue(session);
    answerTableConfirm(true);
    await renderPage();

    await openPicker();
    await loadWholeDeck();

    expect(screen.queryByTestId('game-menu-splash')).not.toBeInTheDocument();
    expect(await drawPileCount()).toBe(20);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Game menu' }));
    });
    expect(splashItems()).toEqual(['Continue', 'Decklist', 'Load deck', 'Edit current deck', 'Reset', 'Settings & help']);
  });

  it('shows the full list on a fixture route while the cards still load', async () => {
    mockSearchParamsValue = new URLSearchParams('fixture=1');
    (useDataFetching as jest.Mock).mockReturnValue({ data: [], loading: true });
    await renderPage();

    expect(splashItems()).toEqual(['Continue', 'Decklist', 'Load deck', 'Edit current deck', 'Reset', 'Settings & help']);
  });
});
