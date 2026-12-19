jest.mock('posthog-js', () => ({ capture: jest.fn() }));
jest.mock('next-auth/react', () => ({
  getSession: jest.fn(),
  signIn: jest.fn(),
}));

import { act, renderHook, waitFor } from '@testing-library/react';
import { getSession, signIn } from 'next-auth/react';
import { useDeckState } from '../../hooks/useDeckState';
import { useDriveSync } from '../../hooks/useDriveSync';
import { resetChampionshipDecksCache } from '../../lib/championshipDecks';
import { makeCardData } from '../fixtures/makeCardData';

const data = [
  makeCardData({ collectorsinfo: '1M1', name: 'mission one', type: 'mission', originalName: 'Mission One' }),
  makeCardData({ collectorsinfo: '1M2', name: 'mission two', type: 'mission', originalName: 'Mission Two' }),
  makeCardData({ collectorsinfo: '1E1', name: 'event one', type: 'event', originalName: 'Event One' }),
];

const ledos = {
  event: '2026 Worlds Day One',
  tournamentId: 13424,
  deckId: 54412,
  deckName: 'Common Ledos Deck',
  player: 'Michael Van Breemen',
  file: '2026 Worlds Day One - Common Ledos Deck - Michael Van Breemen.txt',
  source: 'https://www.trekcc.org/decklists/?mode=viewdeck&deckID=54412',
  authorizedUse: false,
};
const ledosId = `championship:${ledos.file}`;
const ledosTitle = 'Common Ledos Deck - Michael Van Breemen - 2026 Worlds Day One';

const CHAMPIONSHIP_TSV = 'Deck:\n1\tEvent One\nMissions:\n1\tMission One';
const DRIVE_TSV = 'Missions:\n1\tMission Two';

// The deck builder's wiring of the two hooks, as DeckBuilderClient does it.
function useBuilder() {
  const deck = useDeckState({
    data,
    isFixture: false,
    onFullLoad: () => drive.clearDeckSource(),
  });
  const drive = useDriveSync({
    data,
    deckTitle: deck.deckTitle,
    createLackeyTSV: () => '',
    handleFileLoad: deck.handleFileLoad,
    loadDeckInRender: deck.loadDeckInRender,
    clearDirty: deck.clearDirty,
    deckIsEmpty: Object.keys(deck.currentDeck).length === 0,
  });
  return { deck, drive };
}

describe('useDriveSync – loading a Championship deck (#1310)', () => {
  const savedEnv = process.env.NEXT_PUBLIC_EARLY_ACCESS_EMAILS;

  beforeEach(() => {
    localStorage.clear();
    resetChampionshipDecksCache();
    process.env.NEXT_PUBLIC_EARLY_ACCESS_EMAILS = 'early@example.com';
    (getSession as jest.Mock).mockResolvedValue({
      user: { name: 'E', email: 'early@example.com' },
      expires: '2999-01-01T00:00:00Z',
      hasDriveScope: true,
    });
    global.fetch = jest.fn((url: string) => {
      if (url === '/api/championship-decks') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve([ledos]) });
      }
      if (url === `/api/championship-decks/${encodeURIComponent(ledos.file)}`) {
        return Promise.resolve({ ok: true, text: () => Promise.resolve(CHAMPIONSHIP_TSV) });
      }
      if (url.startsWith('/api/drive/')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve(DRIVE_TSV) });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ files: [] }) });
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_EARLY_ACCESS_EMAILS = savedEnv;
  });

  async function openPickerWithDecks() {
    const hook = renderHook(() => useBuilder());
    await waitFor(() => expect(hook.result.current.drive.session).not.toBeNull());
    await act(async () => {
      await hook.result.current.drive.openDeckPicker();
    });
    await waitFor(() => expect(hook.result.current.drive.championshipEvents).toHaveLength(1));
    expect(hook.result.current.drive.showChampionshipDecks).toBe(true);
    return hook;
  }

  it('a full load sets the title, a deckFile with no id, and the source', async () => {
    const { result } = await openPickerWithDecks();
    await act(async () => {
      await result.current.drive.fetchDriveFile({ id: ledosId, name: ledosTitle });
    });
    expect(result.current.deck.deckTitle).toBe(ledosTitle);
    expect(result.current.drive.deckFile).toEqual({ id: null, name: ledosTitle, source: ledos.source });
    expect(Object.keys(result.current.deck.currentDeck).sort()).toEqual(['1E1', '1M1']);
    expect(result.current.drive.showDrivePicker).toBe(false);
  });

  it('a pile load merges the pile and leaves the title and deckFile alone', async () => {
    const { result } = await openPickerWithDecks();
    await act(async () => {
      await result.current.drive.fetchDriveFile({ id: 'drive-1', name: 'Drive Deck.txt' });
    });
    await act(async () => {
      await result.current.drive.fetchDriveFile({ id: ledosId, name: ledosTitle }, ['mission']);
    });
    expect(result.current.deck.deckTitle).toBe('Drive Deck');
    expect(result.current.drive.deckFile).toEqual({ id: 'drive-1', name: 'Drive Deck.txt' });
    expect(Object.keys(result.current.deck.currentDeck)).toEqual(['1M1']);
  });

  it('a later Drive load or upload clears the source', async () => {
    const { result } = await openPickerWithDecks();
    await act(async () => {
      await result.current.drive.fetchDriveFile({ id: ledosId, name: ledosTitle });
    });
    await act(async () => {
      await result.current.drive.fetchDriveFile({ id: 'drive-1', name: 'Drive Deck.txt' });
    });
    expect(result.current.drive.deckFile).toEqual({ id: 'drive-1', name: 'Drive Deck.txt' });

    await act(async () => {
      await result.current.drive.fetchDriveFile({ id: ledosId, name: ledosTitle });
    });
    expect(result.current.drive.deckFile.source).toBe(ledos.source);
    act(() => {
      result.current.drive.handleFilesLoad([{ name: 'upload.txt', content: DRIVE_TSV }]);
    });
    expect(result.current.drive.deckFile).toEqual({ id: null, name: ledosTitle });
    expect(result.current.deck.deckTitle).toBe('upload');
  });

  it('shows a user who is not on the list only the authorizedUse decks (#1327)', async () => {
    process.env.NEXT_PUBLIC_EARLY_ACCESS_EMAILS = 'someone-else@example.com';
    const { result } = renderHook(() => useBuilder());
    await waitFor(() => expect(result.current.drive.session).not.toBeNull());
    await act(async () => {
      await result.current.drive.openDeckPicker();
    });
    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith('/api/championship-decks'));
    // The route answers with the hidden deck too; the client filter is a second line.
    expect(result.current.drive.showChampionshipDecks).toBe(false);
    expect(result.current.drive.championshipEvents).toEqual([]);
  });

  it('shows a signed-out user the authorizedUse decks, and loads one (#1327)', async () => {
    (getSession as jest.Mock).mockResolvedValue(null);
    const permitted = { ...ledos, authorizedUse: true };
    const { result } = renderHook(() => useBuilder());
    (global.fetch as jest.Mock).mockImplementation((url: string) => {
      if (url === '/api/championship-decks') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve([permitted]) });
      }
      if (url === `/api/championship-decks/${encodeURIComponent(ledos.file)}`) {
        return Promise.resolve({ ok: true, text: () => Promise.resolve(CHAMPIONSHIP_TSV) });
      }
      return Promise.reject(new Error(`unexpected ${url}`));
    });
    await act(async () => {
      await result.current.drive.openDeckPicker();
    });
    await waitFor(() => expect(result.current.drive.showChampionshipDecks).toBe(true));
    expect(result.current.drive.championshipEvents).toEqual([{ event: ledos.event, decks: [permitted] }]);
    await act(async () => {
      await result.current.drive.fetchDriveFile({ id: ledosId, name: ledosTitle });
    });
    expect(result.current.deck.deckTitle).toBe(ledosTitle);
  });
});

describe('useDriveSync – comparing a Championship deck (#1311)', () => {
  const savedEnv = process.env.NEXT_PUBLIC_EARLY_ACCESS_EMAILS;

  beforeEach(() => {
    localStorage.clear();
    resetChampionshipDecksCache();
    process.env.NEXT_PUBLIC_EARLY_ACCESS_EMAILS = 'early@example.com';
    (getSession as jest.Mock).mockResolvedValue({
      user: { name: 'E', email: 'early@example.com' },
      expires: '2999-01-01T00:00:00Z',
      hasDriveScope: true,
    });
    global.fetch = jest.fn((url: string) => {
      if (url === '/api/championship-decks') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve([ledos]) });
      }
      if (url === `/api/championship-decks/${encodeURIComponent(ledos.file)}`) {
        return Promise.resolve({ ok: true, text: () => Promise.resolve(CHAMPIONSHIP_TSV) });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ files: [] }) });
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_EARLY_ACCESS_EMAILS = savedEnv;
  });

  it('fetches the index in compare mode, and sets the compare deck under its title', async () => {
    const { result } = renderHook(() => useBuilder());
    await waitFor(() => expect(result.current.drive.session).not.toBeNull());
    await act(async () => {
      await result.current.drive.openComparePicker();
    });
    await waitFor(() => expect(result.current.drive.championshipEvents).toHaveLength(1));
    await act(async () => {
      await result.current.drive.fetchCompareDriveFile({ id: ledosId, name: 'ignored' });
    });
    expect(result.current.drive.compareDeckName).toBe(ledosTitle);
    expect(result.current.drive.compareDeckRows.map((row) => row.collectorsinfo).sort()).toEqual(['1E1', '1M1']);
    expect(result.current.deck.deckTitle).not.toBe(ledosTitle);
    expect(result.current.drive.showDrivePicker).toBe(false);
  });
});

describe('useDriveSync – offline (#2256)', () => {
  const savedEnv = process.env.NEXT_PUBLIC_EARLY_ACCESS_EMAILS;
  const setOnline = (value: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value });

  beforeEach(() => {
    localStorage.clear();
    resetChampionshipDecksCache();
    process.env.NEXT_PUBLIC_EARLY_ACCESS_EMAILS = 'early@example.com';
    global.fetch = jest.fn((url: string) => {
      if (url === '/api/championship-decks') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve([ledos]) });
      }
      return Promise.reject(new Error(`unexpected ${url}`));
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_EARLY_ACCESS_EMAILS = savedEnv;
    setOnline(true);
  });

  it('remembers the email of an online session', async () => {
    (getSession as jest.Mock).mockResolvedValue({
      user: { name: 'E', email: 'early@example.com' },
      expires: '2999-01-01T00:00:00Z',
    });
    const { result } = renderHook(() => useBuilder());
    await waitFor(() => expect(result.current.drive.session).not.toBeNull());
    expect(localStorage.getItem('lastSessionEmail')).toBe('early@example.com');
  });

  it('the Championship filter uses the remembered email when there is no session offline', async () => {
    localStorage.setItem('lastSessionEmail', 'early@example.com');
    setOnline(false);
    (getSession as jest.Mock).mockResolvedValue(null);
    const { result } = renderHook(() => useBuilder());
    await act(async () => {
      await result.current.drive.openDeckPicker();
    });
    await waitFor(() => expect(result.current.drive.showChampionshipDecks).toBe(true));
    expect(result.current.drive.championshipEvents).toEqual([{ event: ledos.event, decks: [ledos] }]);
    // Offline the remembered email is kept, not overwritten by the missing session.
    expect(localStorage.getItem('lastSessionEmail')).toBe('early@example.com');
  });

  it('a signed-out remembered session sees no authorizedUse: false deck offline', async () => {
    localStorage.setItem('lastSessionEmail', '');
    setOnline(false);
    (getSession as jest.Mock).mockResolvedValue(null);
    const { result } = renderHook(() => useBuilder());
    await act(async () => {
      await result.current.drive.openDeckPicker();
    });
    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith('/api/championship-decks'));
    expect(result.current.drive.showChampionshipDecks).toBe(false);
  });

  it('Save offline keeps a public deck as a pending Drive save under its title, with no sign-in and no Drive call', async () => {
    setOnline(false);
    (getSession as jest.Mock).mockResolvedValue(null);
    const { result } = renderHook(() => useBuilder());
    await waitFor(() => expect(getSession).toHaveBeenCalled());
    act(() => {
      result.current.deck.setDeckTitle('My new title');
    });
    await act(async () => {
      await result.current.drive.writeToDrive();
    });
    expect(signIn).not.toHaveBeenCalled();
    expect((global.fetch as jest.Mock).mock.calls.some(([url]) => String(url).startsWith('/api/drive'))).toBe(false);
    // A public deck has no Drive id, so the pending save (#2255) opens Save As on the next online Save.
    expect(result.current.drive.pendingSaves).toEqual([expect.objectContaining({ driveId: null, title: 'My new title' })]);
    expect(result.current.drive.savedOffline).toBe(true);
  });
});
