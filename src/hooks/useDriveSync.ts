import { useEffect, useRef, useState } from 'react';
import posthog from 'posthog-js';
import { getSession, signIn } from 'next-auth/react';
import useLocalStorage from './useLocalStorage';
import { UploadedFile } from '../components/DeckUploader';
import { buildBulkImportPayloads, deckFromTsv, lackeyText } from '../app/decks/deckBuilderUtils';
import type { DeckPile } from '../app/decks/deckBuilderUtils';
import { CardDef } from '../types';
import type { CardData } from '../lib/loadCards';
import { DRIVE_MODIFIED_TIME_HEADER, FOLDER_MIME_TYPE } from '../app/api/drive/mimeTypes';
import {
  PENDING_DRIVE_SAVES_KEY,
  pendingSaveKey,
  readPendingSaves,
  withPendingConflict,
  withPendingSave,
  withoutPendingSaves,
} from '../lib/pendingDriveSaves';
import type { PendingDriveSave } from '../lib/pendingDriveSaves';
import { fetchChampionshipDecks, groupChampionshipDecks, visibleChampionshipDecks } from '../lib/championshipDecks';
import type { ChampionshipDeck } from '../lib/championshipDecks';
import { fetchBeginnerDecks, visibleBeginnerDecks } from '../lib/beginnerDecks';
import type { BeginnerDeck } from '../lib/beginnerDecks';
import { fetchPublicDeckText, findPublicDeck, isPublicDeckId } from '../lib/publicDecks';
import {
  moveOfflineDeckDriveFile,
  readOfflineDecks,
  replaceOfflineDeck,
  setPendingOfflineEdit,
  useOfflineDecks,
} from '../app/decks/practice/offlineDecks';
import type { CompletedOfflineEdit, OfflineDeck } from '../app/decks/practice/offlineDecks';
import {
  championshipFilterEmail,
  rememberSessionEmail,
  rememberedSessionEmail,
  warmPublicDecks,
  whenControlled,
} from '../lib/publicDecksOffline';
import { isBrowserOnline, useOnline } from '../app/decks/practice/useOnline';

export interface Session {
  accessToken: string;
  session: { user: { name: string; email: string } };
  user: { name: string; email: string };
  expires: string;
  hasDriveScope?: boolean;
  /** The Google refresh failed (#1660): Drive needs a new sign-in, and `hasDriveScope` is false. */
  driveAccessExpired?: boolean;
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType?: string;
  parents?: string[];
}

interface UseDriveSyncParams {
  data: CardData[];
  deckTitle: string;
  createLackeyTSV: () => string;
  handleFileLoad: (name: string, contents: string, piles?: DeckPile[]) => void;
  /** The load of useDeckState that a render may call: it only sets state. */
  loadDeckInRender: (name: string, contents: string) => void;
  clearDirty: () => void;
  deckIsEmpty: boolean;
  /** False while the playtest cards of a playtester are on their way (#1615): `data` changes again then. */
  dataComplete?: boolean;
  /** Sets the deck builder's title: a save under another title after a Drive conflict (#2255). */
  setDeckTitle?: (title: string) => void;
}

export const DRIVE_SCOPE_AUTH_PARAMS = {
  scope: 'openid profile email https://www.googleapis.com/auth/drive.appdata',
  include_granted_scopes: 'true',
};

// The practice table's Edit current deck (#1407) opens a deck that no file stands for with
// `?editDeck=1`, and leaves its `{ name, contents }` in sessionStorage under this key for one read.
// An offline record's Edit (#2276) adds the record's fingerprint and its Drive file id: the deck
// loads linked to both, so a Save writes the Drive file and replaces the record. Offline (#2277) the
// Save keeps the edit pending on the record, beside the pending Drive save, and the builder's
// `useOfflineDecks` completes it online, then links the builder to the new record.
export const EDIT_DECK_PARAM = 'editDeck';
export const EDIT_DECK_HANDOFF_KEY = 'editDeckHandoff';

export interface EditDeckHandoff {
  name: string;
  contents: string;
  driveFileId?: string;
  offlineFingerprint?: string;
}

// The `?driveFile=<id>&name=<name>` parameters (#1111) open one Drive deck, the Edit button of the
// practice table's Load deck picker, and `?editDeck=1` the deck of the handoff (#1407). They are
// removed from the URL and any other parameter stays.
export function urlWithoutDriveFileParams(location: { pathname: string; search: string; hash: string }) {
  const params = new URLSearchParams(location.search);
  params.delete('driveFile');
  params.delete('name');
  params.delete(EDIT_DECK_PARAM);
  const query = params.toString();
  return `${location.pathname}${query ? `?${query}` : ''}${location.hash}`;
}

// The deck builder's Save target. `source` is the trekcc.org page of a loaded Championship deck (#1310).
export interface DeckFileRecord {
  id: string | null;
  name: string;
  source?: string;
  /** The Drive file's `modifiedTime` when the deck was loaded or last saved (#2255). */
  modifiedTime?: string;
  /**
   * The fingerprint of the offline record the builder edits (#2276): a Save replaces that record.
   * Only the Edit of an offline record sets it; every other load, a new deck and a Save As clear it.
   */
  offlineFingerprint?: string;
}

// Takes the handoff of Edit current deck out of sessionStorage, so it is used once; null when there
// is none or it is not a `{ name, contents }` of strings. A Drive id or a fingerprint that is not a
// string is dropped.
function takeEditDeckHandoff(): EditDeckHandoff | null {
  try {
    const raw = window.sessionStorage.getItem(EDIT_DECK_HANDOFF_KEY);
    window.sessionStorage.removeItem(EDIT_DECK_HANDOFF_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (typeof parsed?.name !== 'string' || typeof parsed?.contents !== 'string') return null;
    return {
      name: parsed.name,
      contents: parsed.contents,
      ...(typeof parsed.driveFileId === 'string' && parsed.driveFileId ? { driveFileId: parsed.driveFileId } : {}),
      ...(typeof parsed.offlineFingerprint === 'string' ? { offlineFingerprint: parsed.offlineFingerprint } : {}),
    };
  } catch {
    return null;
  }
}

// The `modifiedTime` header of a Drive deck's answer, when the route sent one (#2255).
function modifiedTimeOf(response: Response): string | undefined {
  return response.headers?.get?.(DRIVE_MODIFIED_TIME_HEADER) ?? undefined;
}

// A deck's text: a public deck from its folder under `public/`, any other id from Drive, with the
// Drive file's `modifiedTime`.
async function fetchDeckText(id: string): Promise<{ contents: string; modifiedTime?: string }> {
  if (isPublicDeckId(id)) return { contents: await fetchPublicDeckText(id) };
  const response = await fetch(`/api/drive/${id}`, { method: 'GET', credentials: 'include' });
  return { contents: await response.json(), modifiedTime: modifiedTimeOf(response) };
}

// Whether the Drive file of a pending save changed since the deck was loaded (#2255): 'unknown'
// when the save has no `modifiedTime` to compare or the request fails.
async function driveCopyChanged(save: PendingDriveSave): Promise<'changed' | 'same' | 'unknown'> {
  if (!save.driveId || !save.driveModifiedTime) return 'unknown';
  try {
    const response = await fetch(`/api/drive/${encodeURIComponent(save.driveId)}?fields=modifiedTime`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!response.ok) return 'unknown';
    const json = await response.json();
    if (typeof json?.modifiedTime !== 'string') return 'unknown';
    return json.modifiedTime === save.driveModifiedTime ? 'same' : 'changed';
  } catch {
    return 'unknown';
  }
}

// The NextAuth session, or null when there is none, it expired, or the browser is offline.
async function readSession(): Promise<Session | null> {
  try {
    const session = (await getSession()) as Session | null;
    return session && new Date() > new Date(session.expires) ? null : session;
  } catch {
    return null;
  }
}

export function useDriveSync({
  data,
  deckTitle,
  createLackeyTSV,
  handleFileLoad,
  loadDeckInRender,
  clearDirty,
  deckIsEmpty,
  dataComplete = true,
  setDeckTitle,
}: UseDriveSyncParams) {
  const [deckFile, setDeckFile] = useLocalStorage<DeckFileRecord>('deckFile', { id: null, name: 'My deck' });
  // The saves made offline that wait for Drive (#2255); `src/lib/pendingDriveSaves.ts` holds the rules.
  const [pendingSaves, setPendingSaves] = useLocalStorage<PendingDriveSave[]>(PENDING_DRIVE_SAVES_KEY, []);
  // The last Save was offline: the deck is in the browser and goes to Drive when online.
  const [savedOffline, setSavedOffline] = useState(false);
  // The Drive copy of the deck changed since it was loaded: the next Save asks first (#2255).
  const [driveConflict, setDriveConflict] = useState(false);
  // The Drive file whose conflicting pending save a save under another title replaces.
  const conflictSourceId = useRef<string | null>(null);
  // The offline record of that deck (#2277): its Drive id moves to the new file.
  const conflictOfflineFingerprint = useRef<string | null>(null);
  const syncing = useRef(false);
  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [showDrivePicker, setShowDrivePicker] = useState(false);
  const [showSaveAsDialog, setShowSaveAsDialog] = useState(false);
  const [drivePickerMode, setDrivePickerMode] = useState<'load' | 'compare'>('load');
  // The offline decks the load picker lists (#2276), read when it opens.
  const [offlineDecks, setOfflineDecks] = useState<OfflineDeck[]>([]);
  const [browsedFolder, setBrowsedFolder] = useState<DriveFile | null>(null);
  const [loadingFromGDrive, setLoadingFromGDrive] = useState(false);
  const [compareDeckRows, setCompareDeckRows] = useState<CardDef[]>([]);
  const [compareDeckName, setCompareDeckName] = useState<string | null>(null);
  const [savingToGDrive, setSavingToGDrive] = useState(false);
  const [savedRecently, setSavedRecently] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // A short note for an action that needs the network, shown where the save feedback shows (#2256).
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [bulkImportPending, setBulkImportPending] = useState<UploadedFile[] | null>(null);
  const [showBulkSaveAsDialog, setShowBulkSaveAsDialog] = useState(false);
  const [bulkImportStatus, setBulkImportStatus] = useState<'idle' | 'saving' | 'done'>('idle');
  const [bulkImportResults, setBulkImportResults] = useState<{ title: string; status: 'created' | 'updated' | 'failed'; error?: string }[]>(
    [],
  );
  const [bulkImportSkipped, setBulkImportSkipped] = useState<{ name: string; error: string }[]>([]);
  const [bulkImportError, setBulkImportError] = useState<string | null>(null);
  // A Drive deck the URL asked for (#1111). It waits for the card data, as a `?share=` deck does,
  // because handleFileLoad parses it against `data`. A public deck or the copy of Edit current deck
  // (#1407) has a null id: it loads linked to no Drive file, so a Save opens Save As.
  const [pendingDriveFile, setPendingDriveFile] = useState<{
    id: string | null;
    name: string;
    contents: string;
    source?: string;
    modifiedTime?: string;
    offlineFingerprint?: string;
  } | null>(null);
  const [pendingDriveWarning, setPendingDriveWarning] = useState(false);
  // The index rows the API route gave, and the email they were fetched for (#1327).
  const [fetchedChampionshipDecks, setFetchedChampionshipDecks] = useState<{ email: string; decks: ChampionshipDeck[] } | null>(null);
  const online = useOnline();
  // The email of the last online session, read once the session is known (#2256).
  const [rememberedEmail, setRememberedEmail] = useState('');
  const championshipEmail = championshipFilterEmail(session?.user?.email ?? '', online, rememberedEmail);

  // The "Championship decks" folder shows to every user, a signed-out user too, when it holds a deck
  // that `visibleChampionshipDecks` lets the user see (#1327). The route filters the index already;
  // the filter here is a second line. Rows fetched for another email do not show.
  const championshipDecks =
    fetchedChampionshipDecks?.email === championshipEmail
      ? visibleChampionshipDecks(fetchedChampionshipDecks.decks, championshipEmail)
      : [];
  const showChampionshipDecks = championshipDecks.length > 0;

  // The index is fetched only when the folder can show: the picker is open. It is fetched again
  // when the signed-in email changes.
  useEffect(() => {
    if (!showDrivePicker || fetchedChampionshipDecks?.email === championshipEmail) return;
    fetchChampionshipDecks(championshipEmail)
      .then((decks) => setFetchedChampionshipDecks({ email: championshipEmail, decks }))
      .catch(() => {
        // The folder stays hidden, and the Drive files still list.
      });
  }, [showDrivePicker, championshipEmail, fetchedChampionshipDecks?.email]);

  // The "Beginner decks" folder shows to every user, a signed-out user too (#1323, #1387), when it
  // holds a deck that `visibleBeginnerDecks` lets the user see.
  const [allBeginnerDecks, setAllBeginnerDecks] = useState<BeginnerDeck[]>([]);
  const beginnerDecks = visibleBeginnerDecks(allBeginnerDecks, session?.user?.email);
  const showBeginnerDecks = beginnerDecks.length > 0;

  // The index is a static file that does not depend on the user, so it is fetched once, when the
  // picker first opens.
  useEffect(() => {
    if (!showDrivePicker || allBeginnerDecks.length > 0) return;
    fetchBeginnerDecks()
      .then(setAllBeginnerDecks)
      .catch(() => {
        // The folder stays hidden, and the Drive files still list.
      });
  }, [showDrivePicker, allBeginnerDecks.length]);

  // A pending edit of the linked offline record completed (#2277): the next Save replaces the new one.
  const relinkOfflineDeck = ({ from, record }: CompletedOfflineEdit) => {
    setDeckFile((prev) => (prev?.offlineFingerprint === from ? { ...prev, offlineFingerprint: record.fingerprint } : prev));
  };
  useOfflineDecks(data, relinkOfflineDeck);

  // Writes each pending save that has a Drive id, when the browser is online with a session (#2255).
  // A save whose Drive file changed is kept and marked a conflict; a save with no id waits for the
  // player's next Save, which opens Save As. An entry is removed only on an OK answer.
  const syncPendingSaves = async (activeSession: Session | null) => {
    if (!activeSession || !isBrowserOnline() || syncing.current) return;
    syncing.current = true;
    try {
      for (const save of readPendingSaves()) {
        if (!save.driveId || save.conflict) continue;
        const key = pendingSaveKey(save);
        if ((await driveCopyChanged(save)) === 'changed') {
          setPendingSaves((prev) => withPendingConflict(prev, key));
          continue;
        }
        try {
          const response = await fetch(`/api/drive/${save.driveId}`, {
            method: 'PUT',
            credentials: 'include',
            body: JSON.stringify({ fileName: save.title, content: save.contents }),
          });
          const json = await response.json().catch(() => null);
          if (!response.ok) {
            setSaveError('Save failed');
            continue;
          }
          setPendingSaves((prev) => withoutPendingSaves(prev, [key]));
          const modifiedTime = typeof json?.modifiedTime === 'string' ? json.modifiedTime : undefined;
          setDeckFile((prev) => (prev?.id === save.driveId && modifiedTime ? { ...prev, modifiedTime } : prev));
          setSavedOffline(false);
        } catch {
          setSaveError('Save failed');
        }
      }
    } finally {
      syncing.current = false;
    }
  };

  // Back online: the session is read again, since an offline `getSession()` gave none, and the
  // pending saves go to Drive.
  useEffect(() => {
    const handleOnline = () => {
      void readSession().then((resolvedSession) => {
        setSession(resolvedSession);
        return syncPendingSaves(resolvedSession);
      });
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
    // Once, on mount, as the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    (async () => {
      const resolvedSession = await readSession();
      setSession(resolvedSession);
      // Online, the session is the truth, a signed-out one too; offline, `getSession()` fails, so the
      // email of the last online session stands in for the Championship filter (#2256).
      if (isBrowserOnline()) {
        rememberSessionEmail(resolvedSession?.user?.email ?? '');
        // An online visit fetches every public deck the user may see through the worker, so each
        // opens offline later without having been opened before. It runs after the session is
        // known, so the Championship index the worker stores is the signed-in user's.
        void whenControlled().then(() => {
          if (isBrowserOnline()) void warmPublicDecks();
        });
      }
      setRememberedEmail(rememberedSessionEmail());
      void syncPendingSaves(resolvedSession);

      const params = new URLSearchParams(window.location.search);
      const driveFileId = params.get('driveFile');
      if (driveFileId) {
        const name = params.get('name') || 'My deck';
        window.history.replaceState({}, '', urlWithoutDriveFileParams(window.location));
        if (isPublicDeckId(driveFileId)) {
          // A public deck needs no session (#1407). It loads as the picker loads it, under its
          // title and with its trekcc.org page when the index is in.
          try {
            const contents = await fetchPublicDeckText(driveFileId);
            const email = resolvedSession?.user?.email ?? '';
            const [championship, beginner] = await Promise.all([
              fetchChampionshipDecks(email).catch(() => []),
              fetchBeginnerDecks().catch(() => []),
            ]);
            const deck = findPublicDeck(driveFileId, championship, beginner);
            setPendingDriveFile({ id: null, name: deck?.title ?? name, contents, source: deck?.source });
          } catch {
            // A deck that does not load leaves the deck builder as it was.
          }
        } else if (resolvedSession) {
          try {
            const response = await fetch(`/api/drive/${encodeURIComponent(driveFileId)}`, { method: 'GET', credentials: 'include' });
            if (response.ok) {
              const contents = await response.json();
              if (typeof contents === 'string') {
                setPendingDriveFile({ id: driveFileId, name, contents, modifiedTime: modifiedTimeOf(response) });
              }
            }
          } catch {
            // A deck that does not load leaves the deck builder as it was.
          }
        }
        return;
      }
      if (params.has(EDIT_DECK_PARAM)) {
        window.history.replaceState({}, '', urlWithoutDriveFileParams(window.location));
        const handoff = takeEditDeckHandoff();
        if (handoff) {
          const { driveFileId: handoffDriveId, ...rest } = handoff;
          setPendingDriveFile({ id: handoffDriveId ?? null, ...rest });
        }
        return;
      }
      if (params.get('openPicker') === 'true') {
        window.history.replaceState({}, '', '/decks');
        if (params.get('pickerMode') === 'compare') {
          setDrivePickerMode('compare');
        }
        setOfflineDecks(readOfflineDecks());
        setShowDrivePicker(true);
        if (resolvedSession) {
          setLoadingFromGDrive(true);
          const response = await fetch('/api/drive?includeFolders=true', { method: 'GET', credentials: 'include' });
          const json = await response.json();
          setDriveFiles(json.files);
          setLoadingFromGDrive(false);
        }
      }
    })();
    // Once, on mount: `syncPendingSaves` reads the latest saves from localStorage itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The deck file of a pending deck. A public deck keeps its trekcc.org page.
  const pendingDeckFile = (file: NonNullable<typeof pendingDriveFile>): DeckFileRecord => ({
    id: file.id,
    name: file.name,
    ...(file.source ? { source: file.source } : {}),
    ...(file.modifiedTime ? { modifiedTime: file.modifiedTime } : {}),
    ...(file.offlineFingerprint !== undefined ? { offlineFingerprint: file.offlineFingerprint } : {}),
  });

  // handleFileLoad clears the source of the old deck file, so the new deck file is set after it.
  const loadPendingDriveFile = (file: NonNullable<typeof pendingDriveFile>) => {
    handleFileLoad(file.name, file.contents);
    setDeckFile(pendingDeckFile(file));
  };

  // Once the card data is in, the deck loads in render when the deck builder is empty or holds that
  // same Drive file, and asks first otherwise. The decision is made once for each deck and `data`,
  // and only once the playtest cards have settled, so a deck that names one keeps it (#1615).
  const [decidedDriveFile, setDecidedDriveFile] = useState<{ file: typeof pendingDriveFile; data: CardData[] } | null>(null);
  if (
    pendingDriveFile &&
    data.length > 0 &&
    dataComplete &&
    (decidedDriveFile?.file !== pendingDriveFile || decidedDriveFile.data !== data)
  ) {
    setDecidedDriveFile({ file: pendingDriveFile, data });
    // A deck with no file is never the deck builder's own file, so it asks first unless the builder is empty.
    if (deckIsEmpty || (pendingDriveFile.id !== null && deckFile?.id === pendingDriveFile.id)) {
      // The new deck file replaces the old one whole, source too, so the deck needs no onFullLoad.
      setDeckFile(pendingDeckFile(pendingDriveFile));
      loadDeckInRender(pendingDriveFile.name, pendingDriveFile.contents);
      setPendingDriveFile(null);
    } else {
      setPendingDriveWarning(true);
    }
  }

  const confirmPendingDriveFile = () => {
    if (pendingDriveFile) loadPendingDriveFile(pendingDriveFile);
    setPendingDriveFile(null);
    setPendingDriveWarning(false);
  };

  const cancelPendingDriveFile = () => {
    setPendingDriveFile(null);
    setPendingDriveWarning(false);
  };

  const resetDeckFile = () => {
    setDeckFile({ id: null, name: 'My deck' });
  };

  // A deck that replaces the current one drops the trekcc.org link of a Championship deck, and the
  // link to an offline record (#2276).
  const clearDeckSource = () => {
    setDeckFile((prev) => {
      if (prev?.source) return { id: prev.id, name: prev.name };
      if (prev?.offlineFingerprint === undefined) return prev;
      const { offlineFingerprint: _dropped, ...rest } = prev;
      return rest;
    });
  };

  // A single selected file keeps today's behaviour (load into the builder). Selecting more
  // than one file at once skips the builder entirely and saves each one straight to Drive.
  const handleFilesLoad = (files: UploadedFile[]) => {
    if (files.length <= 1) {
      const file = files[0];
      if (file) handleFileLoad(file.name, file.content);
      return;
    }
    posthog.capture('deckBuilder.bulkImportFromDisk.start', { fileCount: files.length });
    if (!isBrowserOnline()) {
      showOfflineNotice('Not available offline: an import of more than one deck saves to Google Drive.');
      return;
    }
    if (!session) {
      signIn('google', { callbackUrl: '/decks' }, DRIVE_SCOPE_AUTH_PARAMS);
      return;
    }
    startBulkImport(files);
  };

  const startBulkImport = async (files: UploadedFile[]) => {
    setBulkImportPending(files);
    setShowBulkSaveAsDialog(true);
    setLoadingFromGDrive(true);
    const response = await fetch('/api/drive?includeFolders=true', { method: 'GET', credentials: 'include' });
    const json = await response.json();
    setDriveFiles(json.files);
    setLoadingFromGDrive(false);
  };

  const cancelBulkSaveAs = () => {
    setShowBulkSaveAsDialog(false);
    setBulkImportPending(null);
  };

  const requestDriveSignInForBulkImport = () => {
    signIn('google', { callbackUrl: '/decks' }, DRIVE_SCOPE_AUTH_PARAMS);
  };

  const confirmBulkSaveAs = async (targetParentId: string) => {
    setShowBulkSaveAsDialog(false);
    const files = bulkImportPending;
    setBulkImportPending(null);
    if (!files) return;

    const { payloads, failures } = buildBulkImportPayloads(files, data);
    setBulkImportSkipped(failures);
    setBulkImportResults([]);
    setBulkImportError(null);

    if (payloads.length === 0) {
      setBulkImportStatus('done');
      return;
    }

    setBulkImportStatus('saving');
    try {
      const response = await fetch('/api/drive/bulk', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decks: payloads, targetParentId }),
      });

      if (!response.ok) {
        const json = await response.json().catch(() => null);
        if (json?.error === 'drive_scope_missing') {
          setBulkImportStatus('idle');
          requestDriveSignInForBulkImport();
          return;
        }
        throw new Error(json?.error || 'Import failed');
      }

      // The route streams one NDJSON line per deck result as it finishes, so results are
      // read incrementally and appended live instead of waiting for a single JSON body.
      const reader = response.body?.getReader();
      if (!reader) throw new Error('Import failed');
      const decoder = new TextDecoder();
      let buffer = '';
      let scopeMissing = false;

      while (true) {
        const { done, value } = await reader.read();
        if (value) buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          const parsed = JSON.parse(line);
          if (parsed?.error === 'drive_scope_missing') {
            scopeMissing = true;
            break;
          }
          setBulkImportResults((prev) => [...prev, parsed]);
        }
        if (scopeMissing || done) break;
      }

      if (scopeMissing) {
        setBulkImportStatus('idle');
        requestDriveSignInForBulkImport();
        return;
      }
      setBulkImportStatus('done');
      posthog.capture('deckBuilder.bulkImportFromDisk.finish', { fileCount: files.length });
    } catch (err: any) {
      setBulkImportError(err?.message || 'Import failed');
      setBulkImportStatus('done');
    }
  };

  const closeBulkImportResults = () => {
    setBulkImportStatus('idle');
    setBulkImportResults([]);
    setBulkImportSkipped([]);
    setBulkImportError(null);
  };

  const fetchDriveFile = async (driveFile: { id: string; name: string }, piles?: DeckPile[]) => {
    posthog.capture('deckBuilder.driveFileLoad.start');
    setLoadingFromGDrive(true);
    const { contents, modifiedTime } = await fetchDeckText(driveFile.id);

    if (isPublicDeckId(driveFile.id)) {
      // A public deck has no Drive file, so Save opens Save As (#1310, #1323).
      const deck = findPublicDeck(driveFile.id, championshipDecks, allBeginnerDecks);
      const name = deck ? deck.title : driveFile.name;
      handleFileLoad(name, contents, piles);
      if (!piles) setDeckFile({ id: null, name, source: deck?.source });
    } else {
      handleFileLoad(driveFile.name, contents, piles);
      if (!piles) setDeckFile({ id: driveFile.id, name: driveFile.name, ...(modifiedTime ? { modifiedTime } : {}) });
    }
    setLoadingFromGDrive(false);
    setShowDrivePicker(false);
    posthog.capture('deckBuilder.driveFileLoad.end');
  };

  const fetchCompareDriveFile = async (driveFile: { id: string; name: string }) => {
    posthog.capture('deckBuilder.compareDeckLoad.start');
    setLoadingFromGDrive(true);
    const { contents } = await fetchDeckText(driveFile.id);
    const incoming = deckFromTsv(contents, data);
    const rows = Object.keys(incoming)
      .map((collectorsinfo) => incoming[collectorsinfo].row)
      .filter((row) => row.count > 0);
    setCompareDeckRows(rows);
    // A public deck compares under its title (#1311, #1323).
    const deck = findPublicDeck(driveFile.id, championshipDecks, allBeginnerDecks);
    setCompareDeckName(deck ? deck.title : driveFile.name);
    setLoadingFromGDrive(false);
    setShowDrivePicker(false);
    posthog.capture('deckBuilder.compareDeckLoad.end');
  };

  const clearCompareDeck = () => {
    setCompareDeckRows([]);
    setCompareDeckName(null);
  };

  const deleteDriveFile = async (file: { id: string }) => {
    posthog.capture('deckBuilder.driveFileDelete.start');
    setDriveFiles(driveFiles.filter((f: DriveFile) => f.id !== file.id && !f.parents?.includes(file.id)));
    await fetch(`/api/drive/${file.id}`, { method: 'DELETE', credentials: 'include' });
    posthog.capture('deckBuilder.driveFileDelete.end');
  };

  const createDriveFolder = async (name: string) => {
    posthog.capture('deckBuilder.driveFolderCreate.start');
    const response = await fetch('/api/drive', {
      method: 'POST',
      credentials: 'include',
      body: JSON.stringify({ folderName: name }),
    });
    const json = await response.json();
    if (json?.file?.id) {
      setDriveFiles((prev) => [...prev, { id: json.file.id, name, mimeType: FOLDER_MIME_TYPE, parents: ['appDataFolder'] }]);
    }
    posthog.capture('deckBuilder.driveFolderCreate.end');
  };

  const moveDriveFile = async (file: DriveFile, targetParentId: string) => {
    posthog.capture('deckBuilder.driveFileMove.start');
    const currentParentId = file.parents?.[0] ?? 'appDataFolder';
    if (currentParentId === targetParentId) return;
    const response = await fetch(`/api/drive/${file.id}`, {
      method: 'PUT',
      credentials: 'include',
      body: JSON.stringify({ targetParentId, currentParentId }),
    });
    const json = await response.json();
    setDriveFiles((prev) => prev.map((f: DriveFile) => (f.id === file.id ? { ...f, parents: json.parents ?? [targetParentId] } : f)));
    posthog.capture('deckBuilder.driveFileMove.end');
  };

  const renameDriveFile = async (file: { id: string }, newName: string) => {
    posthog.capture('deckBuilder.driveFileRename.start');
    setDriveFiles((prev) => prev.map((f: DriveFile) => (f.id === file.id ? { ...f, name: newName } : f)));
    await fetch(`/api/drive/${file.id}`, {
      method: 'PUT',
      credentials: 'include',
      body: JSON.stringify({ fileName: newName }),
    });
    posthog.capture('deckBuilder.driveFileRename.end');
  };

  const showOfflineNotice = (notice: string) => {
    setOfflineNotice(notice);
    setTimeout(() => setOfflineNotice((current) => (current === notice ? null : current)), 5000);
  };

  const showSavedFeedback = () => {
    setSavedRecently(true);
    setSaveError(null);
    clearDirty();
    setTimeout(() => setSavedRecently(false), 2000);
  };

  // Performs the actual Drive write. targetParentId is only meaningful on create (no
  // deckFile.id yet) and comes from the Save As dialog; updates always write in place.
  const performDriveSave = async (targetParentId?: string) => {
    setSavingToGDrive(true);
    setSaveError(null);
    try {
      let response: Response | null = null;
      if (deckFile?.id) {
        response = await fetch(`/api/drive/${deckFile.id}`, {
          method: 'PUT',
          credentials: 'include',
          body: JSON.stringify({ fileName: deckTitle, content: createLackeyTSV() }),
        });
      } else {
        response = await fetch('/api/drive', {
          method: 'POST',
          credentials: 'include',
          body: JSON.stringify({ fileName: deckTitle, content: createLackeyTSV(), targetParentId }),
        });
      }
      const json = await response.json();
      if (!response.ok) {
        if (json?.error === 'drive_scope_missing') {
          signIn('google', { callbackUrl: '/decks' }, DRIVE_SCOPE_AUTH_PARAMS);
          return;
        }
        setSaveError('Save failed');
      } else {
        const modifiedTime = json?.file?.modifiedTime ?? json?.modifiedTime;
        const version = typeof modifiedTime === 'string' ? { modifiedTime } : {};
        // A new file is a Save As: a plain deck, not linked to an offline record (#2276). The Save As
        // of a Drive conflict keeps the record, which moves to the new file (#2277).
        const newFileId: string | undefined = json?.file?.id;
        const movedFingerprint = newFileId && conflictSourceId.current ? conflictOfflineFingerprint.current : null;
        conflictOfflineFingerprint.current = null;
        const offlineFingerprint = newFileId ? (movedFingerprint ?? undefined) : deckFile?.offlineFingerprint;
        if (newFileId) {
          if (movedFingerprint) moveOfflineDeckDriveFile(movedFingerprint, newFileId);
          setDeckFile({
            id: newFileId,
            name: deckTitle,
            ...version,
            ...(movedFingerprint ? { offlineFingerprint: movedFingerprint } : {}),
          });
        } else if (deckFile?.id) {
          setDeckFile({ id: deckFile.id, name: deckTitle, ...version, ...(offlineFingerprint ? { offlineFingerprint } : {}) });
        }
        // The deck is in Drive now: its pending save, and the conflicting one it replaced, go (#2255).
        const written = [pendingSaveKey({ driveId: deckFile?.id ?? null, title: deckTitle })];
        if (conflictSourceId.current) written.push(pendingSaveKey({ driveId: conflictSourceId.current, title: '' }));
        conflictSourceId.current = null;
        setPendingSaves((prev) => withoutPendingSaves(prev, written));
        showSavedFeedback();
        if (offlineFingerprint) await replaceLinkedOfflineDeck(offlineFingerprint);
      }
    } catch {
      setSaveError('Save failed');
    } finally {
      setSavingToGDrive(false);
    }
  };

  // Replaces the offline record the builder edits with the deck as saved (#2276), then links the
  // builder to the new record. A failed download keeps the old record and the old link, and says
  // which cards it missed; the edit stays pending on the record, for the next online load (#2277).
  // A record that was removed meanwhile drops the link.
  const replaceLinkedOfflineDeck = async (oldFingerprint: string) => {
    const deck = deckFromTsv(createLackeyTSV(), data);
    const result = await replaceOfflineDeck(oldFingerprint, deckTitle, deck, data);
    if (result.replaced) {
      relinkOfflineDeck({ from: oldFingerprint, record: result.record });
    } else if ('failed' in result) {
      setPendingOfflineEdit(oldFingerprint, deckTitle, deck);
      const names = result.failed.map((f) => f.name).join(', ');
      setSaveError(`The offline copy was not updated: ${names} did not download.`);
    } else {
      unlinkOfflineDeck(oldFingerprint);
    }
  };

  const unlinkOfflineDeck = (oldFingerprint: string) => {
    setDeckFile((prev) => {
      if (prev?.offlineFingerprint !== oldFingerprint) return prev;
      const { offlineFingerprint: _dropped, ...rest } = prev;
      return rest;
    });
  };

  // The offline Save of an edited offline record (#2277): the record stays as it was, so it stays
  // playable, and keeps the edit until its images download online.
  const saveOfflineEdit = (offlineFingerprint: string) => {
    const record = setPendingOfflineEdit(offlineFingerprint, deckTitle, deckFromTsv(createLackeyTSV(), data));
    if (!record) unlinkOfflineDeck(offlineFingerprint);
  };

  // The Save of an offline record with no Drive file (#2276): it replaces the record only.
  const saveOfflineRecordOnly = async (offlineFingerprint: string) => {
    setSavingToGDrive(true);
    try {
      setDeckFile((prev) => ({ ...prev, name: deckTitle }));
      showSavedFeedback();
      await replaceLinkedOfflineDeck(offlineFingerprint);
    } finally {
      setSavingToGDrive(false);
    }
  };

  // Saving a deck that has never been written to Drive (no deckFile.id) opens the Save As
  // dialog to choose a destination folder first, the same pattern desktop apps use for an
  // unsaved document. Saving an already-saved deck updates it in place with no prompt.
  const openSaveAs = async () => {
    setShowSaveAsDialog(true);
    setLoadingFromGDrive(true);
    const response = await fetch('/api/drive?includeFolders=true', { method: 'GET', credentials: 'include' });
    const json = await response.json();
    setDriveFiles(json.files);
    setLoadingFromGDrive(false);
  };

  // Offline, Save keeps the deck as a pending Drive save, one per deck (#2255): no sign-in and no
  // Save As, which both need the network.
  const saveOffline = () => {
    const driveId = deckFile?.id ?? null;
    const existing = pendingSaves.find((s) => pendingSaveKey(s) === pendingSaveKey({ driveId, title: deckTitle }));
    const modifiedTime = existing?.driveModifiedTime ?? (driveId ? deckFile?.modifiedTime : undefined);
    setPendingSaves((prev) =>
      withPendingSave(prev, {
        driveId,
        title: deckTitle,
        contents: createLackeyTSV(),
        savedAt: Date.now(),
        ...(modifiedTime ? { driveModifiedTime: modifiedTime } : {}),
        ...(existing?.conflict ? { conflict: true } : {}),
      }),
    );
    setSaveError(null);
    setSavedOffline(true);
    clearDirty();
  };

  // Saving a deck that has never been written to Drive (no deckFile.id) opens the Save As
  // dialog to choose a destination folder first, the same pattern desktop apps use for an
  // unsaved document. Saving an already-saved deck updates it in place with no prompt.
  const writeToDrive = async () => {
    if (savingToGDrive) return;
    // Offline there is no Drive and no sign-in (#2256): the Save waits in this browser as a pending
    // Drive save (#2255). A public deck keeps its null id, so the next online Save opens Save As and
    // never replaces a Drive file.
    // An offline record keeps the edit too (#2277); one with no Drive file needs no Drive save.
    if (!isBrowserOnline()) {
      if (deckTitle.length === 0) {
        window.alert('please enter a deck name!');
        return;
      }
      const offlineFingerprint = deckFile?.offlineFingerprint;
      if (deckFile?.id || !offlineFingerprint) saveOffline();
      if (offlineFingerprint) {
        saveOfflineEdit(offlineFingerprint);
        setSaveError(null);
        setSavedOffline(true);
        clearDirty();
      }
      return;
    }
    setSavedOffline(false);
    // An offline record with no Drive file saves into the record, with no sign-in (#2276).
    if (!deckFile?.id && deckFile?.offlineFingerprint) {
      if (deckTitle.length === 0) {
        window.alert('please enter a deck name!');
        return;
      }
      await saveOfflineRecordOnly(deckFile.offlineFingerprint);
      return;
    }
    if (!session) {
      signIn('google', { callbackUrl: '/decks' }, DRIVE_SCOPE_AUTH_PARAMS);
      return;
    }
    if (deckTitle.length === 0) {
      window.alert('please enter a deck name!');
      return;
    }
    if (!deckFile?.id) {
      await openSaveAs();
      return;
    }
    // A pending save of this deck whose Drive file changed asks first (#2255).
    const pending = pendingSaves.find((s) => s.driveId === deckFile.id);
    if (pending && (pending.conflict || (await driveCopyChanged(pending)) === 'changed')) {
      if (!pending.conflict) setPendingSaves((prev) => withPendingConflict(prev, pendingSaveKey(pending)));
      setDriveConflict(true);
      return;
    }
    await performDriveSave();
  };

  const confirmSaveAs = async (targetParentId: string) => {
    setShowSaveAsDialog(false);
    await performDriveSave(targetParentId);
  };

  const cancelSaveAs = () => {
    setShowSaveAsDialog(false);
    conflictSourceId.current = null;
    conflictOfflineFingerprint.current = null;
  };

  // The answers to a Drive conflict (#2255): write over the Drive copy, or save the deck as a new
  // Drive file under another title, which leaves the Drive copy as it is.
  const overwriteDriveCopy = async () => {
    setDriveConflict(false);
    await performDriveSave();
  };

  const saveConflictUnderTitle = async (title: string) => {
    setDriveConflict(false);
    conflictSourceId.current = deckFile?.id ?? null;
    conflictOfflineFingerprint.current = deckFile?.offlineFingerprint ?? null;
    setDeckTitle?.(title);
    setDeckFile({ id: null, name: title });
    await openSaveAs();
  };

  const cancelDriveConflict = () => {
    setDriveConflict(false);
  };

  // Reopens a deck saved offline (#2255), linked to its Drive file when it has one.
  const loadPendingSave = (save: PendingDriveSave) => {
    handleFileLoad(save.title, save.contents);
    setDeckFile({
      id: save.driveId,
      name: save.title,
      ...(save.driveModifiedTime ? { modifiedTime: save.driveModifiedTime } : {}),
    });
    setShowDrivePicker(false);
  };

  // Opens an offline record for edit from the load picker (#2276), linked to the record and to its
  // Drive file when it has one.
  // A record with a pending edit opens the edit (#2277).
  const loadOfflineDeck = (record: OfflineDeck) => {
    const { name, deck } = record.pendingEdit ?? record;
    handleFileLoad(name, lackeyText(deck));
    setDeckFile({
      id: record.driveFileId ?? null,
      name,
      offlineFingerprint: record.fingerprint,
    });
    setShowDrivePicker(false);
  };

  const openDrivePicker = async (mode: 'load' | 'compare') => {
    setDrivePickerMode(mode);
    setOfflineDecks(readOfflineDecks());
    setShowDrivePicker(true);
    setBrowsedFolder(null);
    // Offline the picker lists no Drive files: it says Drive is not available (#2255).
    if (session && isBrowserOnline()) {
      setLoadingFromGDrive(true);
      const response = await fetch('/api/drive?includeFolders=true', { method: 'GET', credentials: 'include' });
      const json = await response.json();
      setDriveFiles(json.files);
      setLoadingFromGDrive(false);
    }
  };

  const openDeckPicker = () => openDrivePicker('load');
  const openComparePicker = () => openDrivePicker('compare');

  const closeDrivePicker = () => {
    setShowDrivePicker(false);
    setBrowsedFolder(null);
  };

  return {
    session,
    deckFile,
    resetDeckFile,
    clearDeckSource,
    driveFiles,
    showChampionshipDecks,
    championshipEvents: groupChampionshipDecks(championshipDecks),
    showBeginnerDecks,
    beginnerDecks,
    showDrivePicker,
    drivePickerMode,
    browsedFolder,
    setBrowsedFolder,
    loadingFromGDrive,
    compareDeckRows,
    compareDeckName,
    savingToGDrive,
    savedRecently,
    savedOffline,
    saveError,
    offlineNotice,
    showSaveAsDialog,
    pendingSaves,
    loadPendingSave,
    loadOfflineDeck,
    offlineDecks,
    driveConflict,
    overwriteDriveCopy,
    saveConflictUnderTitle,
    cancelDriveConflict,
    fetchDriveFile,
    fetchCompareDriveFile,
    clearCompareDeck,
    deleteDriveFile,
    createDriveFolder,
    moveDriveFile,
    renameDriveFile,
    writeToDrive,
    confirmSaveAs,
    cancelSaveAs,
    openDrivePicker,
    openDeckPicker,
    openComparePicker,
    closeDrivePicker,
    handleFilesLoad,
    bulkImportPending,
    showBulkSaveAsDialog,
    bulkImportStatus,
    bulkImportResults,
    bulkImportSkipped,
    bulkImportError,
    cancelBulkSaveAs,
    requestDriveSignInForBulkImport,
    confirmBulkSaveAs,
    closeBulkImportResults,
    pendingDriveWarning,
    pendingDriveFileName: pendingDriveFile?.name ?? null,
    confirmPendingDriveFile,
    cancelPendingDriveFile,
  };
}

export default useDriveSync;
