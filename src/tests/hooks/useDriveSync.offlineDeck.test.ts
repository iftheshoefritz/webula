jest.mock('posthog-js', () => ({ capture: jest.fn() }));
jest.mock('next-auth/react', () => ({
  getSession: jest.fn(),
  signIn: jest.fn(),
}));

import { act, renderHook, waitFor } from '@testing-library/react';
import { getSession, signIn } from 'next-auth/react';
import { useDeckState } from '../../hooks/useDeckState';
import { EDIT_DECK_HANDOFF_KEY, useDriveSync } from '../../hooks/useDriveSync';
import { deckFromTsv, lackeyText } from '../../app/decks/deckBuilderUtils';
import { OFFLINE_DECKS_KEY, readOfflineDecks, type OfflineDeck } from '../../app/decks/practice/offlineDecks';
import { fingerprint } from '../../app/decks/practice/savedGame';
import { PENDING_DRIVE_SAVES_KEY } from '../../lib/pendingDriveSaves';
import { makeCardData } from '../fixtures/makeCardData';
import type { CardDef } from '../../types';

// Edit an offline deck online, linked to its Drive file (#2276).

const data = [
  makeCardData({ collectorsinfo: '1M1', name: 'mission one', type: 'mission', originalName: 'Mission One', imagefile: 'm1' }),
  makeCardData({ collectorsinfo: '1E1', name: 'event one', type: 'event', originalName: 'Event One', imagefile: 'e1' }),
  makeCardData({ collectorsinfo: '1E2', name: 'event two', type: 'event', originalName: 'Event Two', imagefile: 'e2' }),
];

const SESSION = {
  user: { name: 'U', email: 'user@example.com' },
  expires: '2999-01-01T00:00:00Z',
  hasDriveScope: true,
};

const TSV = 'Deck:\n1\tEvent One\nMissions:\n1\tMission One';
const recordDeck = deckFromTsv(TSV, data);
const RECORD: OfflineDeck = {
  fingerprint: fingerprint(recordDeck),
  name: 'Klingons',
  deck: recordDeck,
  urls: [],
  bytes: 0,
  dataVersion: '',
  savedAt: '2026-01-01T00:00:00.000Z',
  driveFileId: 'drive-1',
};

function useBuilder() {
  const deck = useDeckState({ data, isFixture: false, onFullLoad: () => drive.clearDeckSource() });
  const drive = useDriveSync({
    data,
    deckTitle: deck.deckTitle,
    createLackeyTSV: () => lackeyText(deck.currentDeck),
    handleFileLoad: deck.handleFileLoad,
    loadDeckInRender: deck.loadDeckInRender,
    clearDirty: deck.clearDirty,
    deckIsEmpty: Object.keys(deck.currentDeck).length === 0,
    setDeckTitle: deck.setDeckTitle,
  });
  return { deck, drive };
}

const ok = (json: unknown) => Promise.resolve({ ok: true, json: () => Promise.resolve(json) });
const image = () => Promise.resolve({ ok: true, status: 200, headers: { get: () => '10' } });

const driveCalls = (fetchMock: jest.Mock, method: string) =>
  fetchMock.mock.calls.filter(([url, init]) => String(url).startsWith('/api/drive') && (init?.method ?? 'GET') === method);

describe('useDriveSync – an offline deck (#2276)', () => {
  let fetchMock: jest.Mock;

  beforeAll(() => {
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => true });
  });

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    jest.clearAllMocks();
    window.history.replaceState({}, '', '/decks');
    (getSession as jest.Mock).mockResolvedValue(SESSION);
    const store = new Map<string, unknown>();
    (global as any).caches = {
      open: jest.fn(async () => ({
        match: jest.fn(async (url: string) => store.get(url)),
        put: jest.fn(async (url: string, response: unknown) => {
          store.set(url, response);
        }),
        delete: jest.fn(async (url: string) => store.delete(url)),
      })),
    };
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (!String(url).startsWith('/api/drive')) return image();
      if (init?.method === 'PUT') return ok({ id: 'drive-1', modifiedTime: 't2' });
      if (init?.method === 'POST') return ok({ file: { id: 'new-id', modifiedTime: 't3' } });
      return ok({ files: [] });
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([RECORD]));
  });

  afterEach(() => {
    delete (global as any).caches;
  });

  // Opens the record as the practice table's Edit does: the handoff and `?editDeck=1`.
  const openFromHandoff = async (handoff: object) => {
    sessionStorage.setItem(EDIT_DECK_HANDOFF_KEY, JSON.stringify(handoff));
    window.history.replaceState({}, '', '/decks?editDeck=1');
    const hook = renderHook(() => useBuilder());
    await waitFor(() => expect(hook.result.current.deck.deckTitle).toBe('Klingons'));
    return hook;
  };

  it('loads the handoff under the record name, linked to the Drive file and the record', async () => {
    const { result } = await openFromHandoff({
      name: 'Klingons',
      contents: TSV,
      driveFileId: 'drive-1',
      offlineFingerprint: RECORD.fingerprint,
    });
    expect(Object.keys(result.current.deck.currentDeck).sort()).toEqual(['1E1', '1M1']);
    expect(result.current.drive.deckFile).toEqual({ id: 'drive-1', name: 'Klingons', offlineFingerprint: RECORD.fingerprint });
  });

  it('writes the Drive file, then replaces the record and links to the new one', async () => {
    const { result } = await openFromHandoff({
      name: 'Klingons',
      contents: TSV,
      driveFileId: 'drive-1',
      offlineFingerprint: RECORD.fingerprint,
    });
    await waitFor(() => expect(result.current.drive.session).not.toBeNull());
    act(() => {
      result.current.deck.incrementIncluded(data[2] as unknown as CardDef);
    });

    await act(async () => {
      await result.current.drive.writeToDrive();
    });

    const puts = driveCalls(fetchMock, 'PUT');
    expect(puts).toHaveLength(1);
    expect(puts[0][0]).toBe('/api/drive/drive-1');
    const newKey = fingerprint(result.current.deck.currentDeck);
    expect(readOfflineDecks()).toEqual([expect.objectContaining({ fingerprint: newKey, name: 'Klingons', driveFileId: 'drive-1' })]);
    expect(result.current.drive.deckFile).toEqual({ id: 'drive-1', name: 'Klingons', modifiedTime: 't2', offlineFingerprint: newKey });
  });

  it('saves a record with no Drive file into the record only, with no sign-in', async () => {
    (getSession as jest.Mock).mockResolvedValue(null);
    const { result } = await openFromHandoff({ name: 'Klingons', contents: TSV, offlineFingerprint: RECORD.fingerprint });
    expect(result.current.drive.deckFile.id).toBeNull();
    act(() => {
      result.current.deck.setDeckTitle('Klingons II');
    });

    await act(async () => {
      await result.current.drive.writeToDrive();
    });

    expect(signIn).not.toHaveBeenCalled();
    expect(driveCalls(fetchMock, 'PUT')).toEqual([]);
    expect(driveCalls(fetchMock, 'POST')).toEqual([]);
    expect(readOfflineDecks()).toEqual([expect.objectContaining({ fingerprint: RECORD.fingerprint, name: 'Klingons II' })]);
  });

  it('keeps the old record, with the edit pending, and says so when an image fails', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (!String(url).startsWith('/api/drive')) return Promise.reject(new TypeError('Failed to fetch'));
      return init?.method === 'PUT' ? ok({ id: 'drive-1', modifiedTime: 't2' }) : ok({ files: [] });
    });
    const { result } = await openFromHandoff({
      name: 'Klingons',
      contents: TSV,
      driveFileId: 'drive-1',
      offlineFingerprint: RECORD.fingerprint,
    });
    await waitFor(() => expect(result.current.drive.session).not.toBeNull());
    act(() => {
      result.current.deck.incrementIncluded(data[2] as unknown as CardDef);
    });

    await act(async () => {
      await result.current.drive.writeToDrive();
    });

    expect(driveCalls(fetchMock, 'PUT')).toHaveLength(1);
    const { pendingEdit, ...kept } = readOfflineDecks()[0];
    expect(kept).toEqual(RECORD);
    expect(pendingEdit).toMatchObject({ name: 'Klingons', deck: result.current.deck.currentDeck });
    expect(result.current.drive.saveError).toMatch(/offline copy was not updated/);
    expect(result.current.drive.deckFile.offlineFingerprint).toBe(RECORD.fingerprint);
  });

  it('opens a record from the load picker, linked to it', async () => {
    const { result } = renderHook(() => useBuilder());
    await waitFor(() => expect(result.current.drive.session).not.toBeNull());
    await act(async () => {
      await result.current.drive.openDeckPicker();
    });
    expect(result.current.drive.offlineDecks).toEqual([RECORD]);

    act(() => {
      result.current.drive.loadOfflineDeck(result.current.drive.offlineDecks[0]);
    });

    expect(result.current.deck.deckTitle).toBe('Klingons');
    expect(result.current.drive.deckFile).toEqual({ id: 'drive-1', name: 'Klingons', offlineFingerprint: RECORD.fingerprint });
    expect(result.current.drive.showDrivePicker).toBe(false);
  });

  it('drops the link on another load', async () => {
    const { result } = await openFromHandoff({
      name: 'Klingons',
      contents: TSV,
      driveFileId: 'drive-1',
      offlineFingerprint: RECORD.fingerprint,
    });
    act(() => {
      result.current.deck.handleFileLoad('From disk', TSV);
    });
    expect(result.current.drive.deckFile).not.toHaveProperty('offlineFingerprint');
  });

  it('moves the record to the new file of a conflict Save As (#2277)', async () => {
    localStorage.setItem(
      PENDING_DRIVE_SAVES_KEY,
      JSON.stringify([{ driveId: 'drive-1', title: 'Klingons', contents: TSV, savedAt: 1, driveModifiedTime: 't1', conflict: true }]),
    );
    const { result } = await openFromHandoff({
      name: 'Klingons',
      contents: TSV,
      driveFileId: 'drive-1',
      offlineFingerprint: RECORD.fingerprint,
    });
    await waitFor(() => expect(result.current.drive.session).not.toBeNull());
    act(() => {
      result.current.deck.incrementIncluded(data[2] as unknown as CardDef);
    });
    await act(async () => {
      await result.current.drive.writeToDrive();
    });
    expect(result.current.drive.driveConflict).toBe(true);

    await act(async () => {
      await result.current.drive.saveConflictUnderTitle('Klingons B');
    });
    await act(async () => {
      await result.current.drive.confirmSaveAs('appDataFolder');
    });

    expect(driveCalls(fetchMock, 'POST')).toHaveLength(1);
    const newKey = fingerprint(result.current.deck.currentDeck);
    expect(readOfflineDecks()).toEqual([expect.objectContaining({ fingerprint: newKey, name: 'Klingons B', driveFileId: 'new-id' })]);
    expect(result.current.drive.deckFile).toEqual({ id: 'new-id', name: 'Klingons B', modifiedTime: 't3', offlineFingerprint: newKey });
  });
});

describe('useDriveSync – an offline deck edited offline (#2277)', () => {
  let online = false;
  let fetchMock: jest.Mock;

  beforeAll(() => {
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online });
  });

  beforeEach(() => {
    online = false;
    localStorage.clear();
    sessionStorage.clear();
    jest.clearAllMocks();
    window.history.replaceState({}, '', '/decks');
    (getSession as jest.Mock).mockRejectedValue(new TypeError('Failed to fetch'));
    const store = new Map<string, unknown>();
    (global as any).caches = {
      open: jest.fn(async () => ({
        match: jest.fn(async (url: string) => store.get(url)),
        put: jest.fn(async (url: string, response: unknown) => {
          store.set(url, response);
        }),
        delete: jest.fn(async (url: string) => store.delete(url)),
      })),
      delete: jest.fn(async () => true),
    };
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (!online) return Promise.reject(new TypeError('Failed to fetch'));
      if (init?.method === 'HEAD') return Promise.resolve({ ok: true, headers: { get: () => null } });
      if (!String(url).startsWith('/api/drive')) return image();
      if (init?.method === 'PUT') return ok({ id: 'drive-1', modifiedTime: 't2' });
      return ok({ files: [] });
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([RECORD]));
  });

  afterEach(() => {
    delete (global as any).caches;
  });

  const openOffline = async () => {
    sessionStorage.setItem(
      EDIT_DECK_HANDOFF_KEY,
      JSON.stringify({ name: 'Klingons', contents: TSV, driveFileId: 'drive-1', offlineFingerprint: RECORD.fingerprint }),
    );
    window.history.replaceState({}, '', '/decks?editDeck=1');
    const hook = renderHook(() => useBuilder());
    await waitFor(() => expect(hook.result.current.deck.deckTitle).toBe('Klingons'));
    return hook;
  };

  it('keeps the old record and the edit beside the pending Drive save', async () => {
    const { result } = await openOffline();
    act(() => {
      result.current.deck.incrementIncluded(data[2] as unknown as CardDef);
    });

    await act(async () => {
      await result.current.drive.writeToDrive();
    });

    const [stored] = readOfflineDecks();
    expect(stored.fingerprint).toBe(RECORD.fingerprint);
    expect(stored.deck).toEqual(RECORD.deck);
    expect(stored.pendingEdit).toMatchObject({ name: 'Klingons', deck: result.current.deck.currentDeck });
    expect(result.current.drive.pendingSaves).toEqual([expect.objectContaining({ driveId: 'drive-1', title: 'Klingons' })]);
    expect(result.current.drive.savedOffline).toBe(true);
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method !== 'HEAD')).toEqual([]);
  });

  it('keeps no Drive save for a record with no Drive file', async () => {
    sessionStorage.setItem(
      EDIT_DECK_HANDOFF_KEY,
      JSON.stringify({ name: 'Klingons', contents: TSV, offlineFingerprint: RECORD.fingerprint }),
    );
    window.history.replaceState({}, '', '/decks?editDeck=1');
    const { result } = renderHook(() => useBuilder());
    await waitFor(() => expect(result.current.deck.deckTitle).toBe('Klingons'));
    act(() => {
      result.current.deck.incrementIncluded(data[2] as unknown as CardDef);
    });

    await act(async () => {
      await result.current.drive.writeToDrive();
    });

    expect(readOfflineDecks()[0].pendingEdit).toBeDefined();
    expect(result.current.drive.pendingSaves).toEqual([]);
  });

  it('completes the edit back online and links the builder to the new record', async () => {
    const { result } = await openOffline();
    act(() => {
      result.current.deck.incrementIncluded(data[2] as unknown as CardDef);
    });
    await act(async () => {
      await result.current.drive.writeToDrive();
    });
    const newKey = fingerprint(result.current.deck.currentDeck);

    online = true;
    (getSession as jest.Mock).mockResolvedValue(SESSION);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() =>
      expect(readOfflineDecks()).toEqual([
        expect.objectContaining({ fingerprint: newKey, name: 'Klingons', driveFileId: 'drive-1', deck: result.current.deck.currentDeck }),
      ]),
    );
    expect(readOfflineDecks()[0].pendingEdit).toBeUndefined();
    await waitFor(() => expect(result.current.drive.deckFile.offlineFingerprint).toBe(newKey));
  });

  it('opens the pending edit of a record from the load picker', async () => {
    const edited = deckFromTsv('Deck:\n1\tEvent One\n1\tEvent Two\nMissions:\n1\tMission One', data);
    localStorage.setItem(
      OFFLINE_DECKS_KEY,
      JSON.stringify([{ ...RECORD, pendingEdit: { name: 'Klingons II', deck: edited, savedAt: 'x' } }]),
    );
    const { result } = renderHook(() => useBuilder());
    await act(async () => {
      await result.current.drive.openDeckPicker();
    });

    act(() => {
      result.current.drive.loadOfflineDeck(result.current.drive.offlineDecks[0]);
    });

    expect(result.current.deck.deckTitle).toBe('Klingons II');
    expect(Object.keys(result.current.deck.currentDeck).sort()).toEqual(['1E1', '1E2', '1M1']);
    expect(result.current.drive.deckFile).toEqual({ id: 'drive-1', name: 'Klingons II', offlineFingerprint: RECORD.fingerprint });
  });
});
