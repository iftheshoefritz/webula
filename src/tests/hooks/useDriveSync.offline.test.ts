jest.mock('posthog-js', () => ({ capture: jest.fn() }));
jest.mock('next-auth/react', () => ({
  getSession: jest.fn(),
  signIn: jest.fn(),
}));

import { act, renderHook, waitFor } from '@testing-library/react';
import { getSession, signIn } from 'next-auth/react';
import { useDeckState } from '../../hooks/useDeckState';
import { useDriveSync } from '../../hooks/useDriveSync';
import { lackeyText } from '../../app/decks/deckBuilderUtils';
import { PENDING_DRIVE_SAVES_KEY } from '../../lib/pendingDriveSaves';
import type { PendingDriveSave } from '../../lib/pendingDriveSaves';
import { makeCardData } from '../fixtures/makeCardData';
import type { CardDef } from '../../types';

// Save offline, to Google Drive when online (#2255).

const data = [
  makeCardData({ collectorsinfo: '1M1', name: 'mission one', type: 'mission', originalName: 'Mission One' }),
  makeCardData({ collectorsinfo: '1E1', name: 'event one', type: 'event', originalName: 'Event One' }),
];

const SESSION = {
  user: { name: 'U', email: 'user@example.com' },
  expires: '2999-01-01T00:00:00Z',
  hasDriveScope: true,
};

let online = true;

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

const stored = (): PendingDriveSave[] => JSON.parse(localStorage.getItem(PENDING_DRIVE_SAVES_KEY) ?? '[]');
const store = (saves: PendingDriveSave[]) => localStorage.setItem(PENDING_DRIVE_SAVES_KEY, JSON.stringify(saves));

const driveCalls = (fetchMock: jest.Mock, method?: string) =>
  fetchMock.mock.calls.filter(([url, init]) => String(url).startsWith('/api/drive') && (!method || (init?.method ?? 'GET') === method));

const ok = (json: unknown) => Promise.resolve({ ok: true, json: () => Promise.resolve(json) });
const failed = () => Promise.resolve({ ok: false, json: () => Promise.resolve({ error: 'Google API error' }) });

describe('useDriveSync – offline saves (#2255)', () => {
  let fetchMock: jest.Mock;

  beforeAll(() => {
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online });
  });

  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
    online = true;
    (getSession as jest.Mock).mockResolvedValue(SESSION);
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (url.endsWith('?fields=modifiedTime')) return ok({ modifiedTime: 't1' });
      if (init?.method === 'PUT') return ok({ id: 'drive-1', modifiedTime: 't2' });
      if (init?.method === 'POST') return ok({ file: { id: 'new-id', modifiedTime: 't3' } });
      return ok({ files: [] });
    });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  describe('offline', () => {
    beforeEach(() => {
      online = false;
      (getSession as jest.Mock).mockRejectedValue(new TypeError('Failed to fetch'));
    });

    it('records a pending save of a Drive deck and calls neither signIn nor /api/drive', async () => {
      localStorage.setItem('deckFile', JSON.stringify({ id: 'drive-1', name: 'Klingons', modifiedTime: 't1' }));
      const { result } = renderHook(() => useBuilder());
      await waitFor(() => expect(getSession).toHaveBeenCalled());
      act(() => {
        result.current.deck.setDeckTitle('Klingons');
        result.current.deck.incrementIncluded(data[1] as unknown as CardDef);
      });

      await act(async () => {
        await result.current.drive.writeToDrive();
      });

      expect(signIn).not.toHaveBeenCalled();
      expect(driveCalls(fetchMock)).toEqual([]);
      expect(stored()).toEqual([
        expect.objectContaining({
          driveId: 'drive-1',
          title: 'Klingons',
          contents: lackeyText(result.current.deck.currentDeck),
          driveModifiedTime: 't1',
        }),
      ]);
      expect(result.current.drive.savedOffline).toBe(true);
      expect(result.current.drive.pendingSaves).toHaveLength(1);
    });

    it('keeps one pending save per deck: by Drive id, or by title with none', async () => {
      const { result } = renderHook(() => useBuilder());
      await waitFor(() => expect(getSession).toHaveBeenCalled());
      act(() => {
        result.current.deck.setDeckTitle('First');
      });
      await act(async () => {
        await result.current.drive.writeToDrive();
      });
      await act(async () => {
        await result.current.drive.writeToDrive();
      });
      act(() => {
        result.current.deck.setDeckTitle('Second');
      });
      await act(async () => {
        await result.current.drive.writeToDrive();
      });

      expect(stored().map((s) => [s.driveId, s.title])).toEqual([
        [null, 'First'],
        [null, 'Second'],
      ]);
      expect(driveCalls(fetchMock)).toEqual([]);
    });

    it('reopens a pending save from the list', async () => {
      store([{ driveId: 'drive-1', title: 'Klingons', contents: 'Deck:\n1\tEvent One', savedAt: 1, driveModifiedTime: 't1' }]);
      const { result } = renderHook(() => useBuilder());
      await waitFor(() => expect(getSession).toHaveBeenCalled());
      act(() => {
        result.current.drive.loadPendingSave(result.current.drive.pendingSaves[0]);
      });
      expect(result.current.deck.deckTitle).toBe('Klingons');
      expect(Object.keys(result.current.deck.currentDeck)).toEqual(['1E1']);
      expect(result.current.drive.deckFile).toEqual({ id: 'drive-1', name: 'Klingons', modifiedTime: 't1' });
    });
  });

  describe('online with a session', () => {
    it('writes a pending save with an id as one PUT and clears it on OK', async () => {
      store([{ driveId: 'drive-1', title: 'Klingons', contents: 'TSV', savedAt: 1, driveModifiedTime: 't1' }]);
      renderHook(() => useBuilder());
      await waitFor(() => expect(stored()).toEqual([]));
      const puts = driveCalls(fetchMock, 'PUT');
      expect(puts).toHaveLength(1);
      expect(puts[0][0]).toBe('/api/drive/drive-1');
      expect(JSON.parse(puts[0][1].body)).toEqual({ fileName: 'Klingons', content: 'TSV' });
      expect(driveCalls(fetchMock, 'POST')).toEqual([]);
    });

    it('keeps the pending save when Drive does not answer OK', async () => {
      fetchMock.mockImplementation((url: string, init?: RequestInit) =>
        url.endsWith('?fields=modifiedTime') ? ok({ modifiedTime: 't1' }) : init?.method === 'PUT' ? failed() : ok({ files: [] }),
      );
      store([{ driveId: 'drive-1', title: 'Klingons', contents: 'TSV', savedAt: 1, driveModifiedTime: 't1' }]);
      const { result } = renderHook(() => useBuilder());
      await waitFor(() => expect(result.current.drive.saveError).toBe('Save failed'));
      expect(driveCalls(fetchMock, 'PUT')).toHaveLength(1);
      expect(stored()).toHaveLength(1);
    });

    it('does not write a save whose Drive file changed, and asks on the next Save', async () => {
      fetchMock.mockImplementation((url: string, init?: RequestInit) => {
        if (url.endsWith('?fields=modifiedTime')) return ok({ modifiedTime: 'changed' });
        if (init?.method === 'PUT') return ok({ id: 'drive-1', modifiedTime: 't9' });
        return ok({ files: [] });
      });
      localStorage.setItem('deckFile', JSON.stringify({ id: 'drive-1', name: 'Klingons', modifiedTime: 't1' }));
      localStorage.setItem('deckTitle', JSON.stringify('Klingons'));
      store([{ driveId: 'drive-1', title: 'Klingons', contents: 'TSV', savedAt: 1, driveModifiedTime: 't1' }]);
      const { result } = renderHook(() => useBuilder());
      await waitFor(() => expect(stored()[0]?.conflict).toBe(true));
      expect(driveCalls(fetchMock, 'PUT')).toEqual([]);

      await act(async () => {
        await result.current.drive.writeToDrive();
      });
      expect(result.current.drive.driveConflict).toBe(true);
      expect(driveCalls(fetchMock, 'PUT')).toEqual([]);

      await act(async () => {
        await result.current.drive.overwriteDriveCopy();
      });
      expect(driveCalls(fetchMock, 'PUT')).toHaveLength(1);
      expect(stored()).toEqual([]);
      expect(result.current.drive.deckFile).toEqual({ id: 'drive-1', name: 'Klingons', modifiedTime: 't9' });
    });

    it('saves a conflicting deck under another title as a new Drive file', async () => {
      localStorage.setItem('deckFile', JSON.stringify({ id: 'drive-1', name: 'Klingons', modifiedTime: 't1' }));
      localStorage.setItem('deckTitle', JSON.stringify('Klingons'));
      store([{ driveId: 'drive-1', title: 'Klingons', contents: 'TSV', savedAt: 1, driveModifiedTime: 't1', conflict: true }]);
      const { result } = renderHook(() => useBuilder());
      await waitFor(() => expect(result.current.drive.session).not.toBeNull());
      await act(async () => {
        await result.current.drive.writeToDrive();
      });
      expect(result.current.drive.driveConflict).toBe(true);

      await act(async () => {
        await result.current.drive.saveConflictUnderTitle('Klingons (offline copy)');
      });
      expect(result.current.drive.showSaveAsDialog).toBe(true);
      await act(async () => {
        await result.current.drive.confirmSaveAs('appDataFolder');
      });

      expect(driveCalls(fetchMock, 'PUT')).toEqual([]);
      const posts = driveCalls(fetchMock, 'POST');
      expect(posts).toHaveLength(1);
      expect(JSON.parse(posts[0][1].body)).toEqual(expect.objectContaining({ fileName: 'Klingons (offline copy)' }));
      expect(stored()).toEqual([]);
      expect(result.current.drive.deckFile).toEqual({ id: 'new-id', name: 'Klingons (offline copy)', modifiedTime: 't3' });
    });

    it('leaves a pending save with no id to the next Save, which opens Save As and POSTs', async () => {
      localStorage.setItem('deckTitle', JSON.stringify('New deck'));
      store([{ driveId: null, title: 'New deck', contents: 'TSV', savedAt: 1 }]);
      const { result } = renderHook(() => useBuilder());
      await waitFor(() => expect(result.current.drive.session).not.toBeNull());
      await act(async () => {});
      expect(driveCalls(fetchMock, 'POST')).toEqual([]);
      expect(stored()).toHaveLength(1);

      await act(async () => {
        await result.current.drive.writeToDrive();
      });
      expect(result.current.drive.showSaveAsDialog).toBe(true);
      await act(async () => {
        await result.current.drive.confirmSaveAs('folder-1');
      });

      const posts = driveCalls(fetchMock, 'POST');
      expect(posts).toHaveLength(1);
      expect(JSON.parse(posts[0][1].body)).toEqual(expect.objectContaining({ fileName: 'New deck', targetParentId: 'folder-1' }));
      expect(stored()).toEqual([]);
    });

    it('reads the session again and writes the pending saves when the browser comes online', async () => {
      online = false;
      (getSession as jest.Mock).mockRejectedValueOnce(new TypeError('Failed to fetch'));
      store([{ driveId: 'drive-1', title: 'Klingons', contents: 'TSV', savedAt: 1 }]);
      const { result } = renderHook(() => useBuilder());
      await waitFor(() => expect(getSession).toHaveBeenCalledTimes(1));
      expect(result.current.drive.session).toBeNull();

      online = true;
      act(() => {
        window.dispatchEvent(new Event('online'));
      });

      await waitFor(() => expect(stored()).toEqual([]));
      expect(getSession).toHaveBeenCalledTimes(2);
      expect(result.current.drive.session).not.toBeNull();
      expect(driveCalls(fetchMock, 'PUT')).toHaveLength(1);
    });

    it('keeps the pending saves when there is no session', async () => {
      (getSession as jest.Mock).mockResolvedValue(null);
      store([{ driveId: 'drive-1', title: 'Klingons', contents: 'TSV', savedAt: 1 }]);
      renderHook(() => useBuilder());
      await waitFor(() => expect(getSession).toHaveBeenCalled());
      await act(async () => {});
      expect(driveCalls(fetchMock)).toEqual([]);
      expect(stored()).toHaveLength(1);
    });
  });
});
