// The offline decks of the practice table (#1050, part 1 of #1047). A deck made available
// offline has its card images and the card data in one Cache Storage cache, and a record in
// localStorage that holds the deck itself, so an offline player can pick it with no Drive.
//
// The helpers here need no React. `useOfflineDecks` at the bottom wraps them for the page.
//
// A record made from a Drive deck keeps its Drive file id (#2276), so the deck builder can open
// the record for edit linked to that file. A Save of the edited deck online writes the Drive file
// first, then `replaceOfflineDeck` replaces the record: a new fingerprint downloads the new cards
// and drops the URLs only the old deck used; the same fingerprint only renames the record. A
// failed download leaves the old record as it was. A Save As makes a plain deck and leaves the
// record alone. Offline editing is #2277.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DeckList } from '../../../types';
import { cardPileFor, mergeDeckPiles, withBackImageFiles } from '../deckBuilderUtils';
import { fingerprint, isValidBotPile } from './savedGame';
import { CHULA_BOT_PILE, migratedBotPile } from '../../../lib/dilemmaBot/botPiles';
import type { BotPileInfo } from '../../../lib/dilemmaBot/botPiles';
import {
  CARD_BACK_URL,
  CARD_DATA_URL,
  OFFLINE_CACHE_NAME,
  PLAYTEST_API_PATH,
  PLAYTEST_CARDS_URL,
  versionOf,
} from './offlineCache';
import { cardImageUrl, isPlaytestCard } from '../../../lib/cardImageUrl';

export { CARD_BACK_URL, CARD_DATA_URL, OFFLINE_CACHE_NAME, PLAYTEST_CARDS_URL };

export const OFFLINE_DECKS_KEY = 'practiceOfflineDecks';
const DOWNLOAD_CONCURRENCY = 4;

// A bot pile downloaded with a record (#2120): the choice's id and name, the table's `botPile`
// (absent for the Chula pile, which the table models as a bot game with no `botPile`), and the
// pile's dilemmas. Offline, the bot list holds the piles of every record (`offlineBotPiles`).
export interface OfflineBotPile {
  id: string;
  name: string;
  botPile?: BotPileInfo;
  dilemmas: DeckList;
}

// A record offers a plain game of `deck` and a bot game with each downloaded bot pile; the player
// chooses (#2120). `deck` is the plain deck: missions, draw deck and the deck's own dilemmas, and
// `fingerprint` is its fingerprint. `urls` covers `deck` and every pile of `botPiles`.
//
// A record whose own dilemmas are unknown has `botOnly: true` and offers only its bot piles; its
// `deck` is the dealt bot game. A record of #2119 made during a bot game reads this way, and so
// does one made during a bot game the page dealt with no plain deck, such as a fixture.
export interface OfflineDeck {
  fingerprint: string;
  name: string;
  deck: DeckList;
  urls: string[];
  bytes: number;
  // The ETag or Last-Modified of the card data file the deck was made with, '' when unknown.
  dataVersion: string;
  savedAt: string;
  botPiles?: OfflineBotPile[];
  botOnly?: true;
  // The Drive file that stands for `deck` (#2276), absent for a deck with no file of its own.
  driveFileId?: string;
}

// The table's bot game at the time of the download: its `botPile`, and `plainDeck`, the dealt
// deck's missions and draw deck with the deck's own dilemmas, when the page knows them.
export interface OfflineBotGame {
  opponent: 'bot';
  botPile?: BotPileInfo;
  plainDeck?: DeckList | null;
}

export interface DownloadProgress {
  done: number;
  total: number;
  bytes: number;
}

export interface FailedUrl {
  url: string;
  name: string;
}

export type MakeOfflineResult =
  | { offline: true; record: OfflineDeck }
  | { offline: false; failed: FailedUrl[] };


// Every URL the deck needs offline, with no duplicates: each front, each back (filled from
// `data` for a mission of a deck saved before #765), the card back and the card data file. A deck
// with a playtest card needs the playtest cards too (#1615), so an offline load merges them.
export function deckUrls(deck: DeckList, data: any[]): string[] {
  const rows = withBackImageFiles(
    Object.values(deck).filter((entry) => (entry?.count ?? 0) > 0).map((entry) => entry.row),
    data,
  );
  const urls = new Set<string>();
  rows.forEach((row) => {
    if (row?.imagefile) urls.add(cardImageUrl(row));
    if (row?.backimagefile) urls.add(cardImageUrl(row, 'back'));
  });
  urls.add(CARD_BACK_URL);
  urls.add(CARD_DATA_URL);
  if (rows.some(isPlaytestCard)) urls.add(PLAYTEST_CARDS_URL);
  return Array.from(urls);
}

// The card name for each URL of the deck, so a failed download can name the cards it misses.
const urlNames = (deck: DeckList, data: any[]): Map<string, string> => {
  const names = new Map<string, string>([
    [CARD_BACK_URL, 'Card back'],
    [CARD_DATA_URL, 'Card data'],
    [PLAYTEST_CARDS_URL, 'Playtest cards'],
  ]);
  withBackImageFiles(Object.values(deck).map((entry) => entry.row), data).forEach((row) => {
    const name = row?.originalName ?? row?.name ?? row?.imagefile;
    if (row?.imagefile) names.set(cardImageUrl(row), name);
    if (row?.backimagefile) names.set(cardImageUrl(row, 'back'), `${name} (back)`);
  });
  return names;
};

// The dilemmas of a deck: the entries of its dilemma pile.
export const dilemmasOf = (deck: DeckList): DeckList =>
  Object.fromEntries(Object.entries(deck).filter(([, entry]) => entry?.row && cardPileFor(entry.row) === 'dilemmaPile'));

const isObject = (value: unknown): value is Record<string, any> => typeof value === 'object' && value !== null;

// The entry of a bot pile: the Chula pile when `botPile` is absent.
const botPileEntry = (botPile: BotPileInfo | undefined, dilemmas: DeckList): OfflineBotPile =>
  botPile
    ? { id: botPile.id, name: botPile.name, botPile, dilemmas }
    : { id: CHULA_BOT_PILE.id, name: CHULA_BOT_PILE.name, dilemmas };

// A bot pile entry is untrusted JSON: one with no id, name or dilemmas is dropped, and a `botPile`
// that fails the saved game's shape check makes the entry the Chula pile, as a save does.
const validBotPile = (entry: unknown): OfflineBotPile | null => {
  if (!isObject(entry) || typeof entry.id !== 'string' || typeof entry.name !== 'string' || !isObject(entry.dilemmas)) {
    return null;
  }
  const dilemmas = entry.dilemmas as DeckList;
  if (entry.botPile !== undefined && isValidBotPile(entry.botPile)) {
    return botPileEntry(migratedBotPile(entry.botPile as BotPileInfo), dilemmas);
  }
  return botPileEntry(undefined, dilemmas);
};

// A record is untrusted JSON. A record of #2119 made during a bot game (`opponent: 'bot'` and an
// optional `botPile`) holds the bot's dilemmas in place of the deck's own, so it reads as a bot-only
// record with that pile. A record of #2119 made during a plain game is already in this shape.
const withValidBotPiles = (record: OfflineDeck): OfflineDeck => {
  if (!isObject(record)) return record;
  const { opponent, botPile, botPiles, botOnly, driveFileId, ...rest } =
    record as OfflineDeck & { opponent?: unknown; botPile?: unknown };
  if (opponent === 'bot') {
    const legacyPile = isValidBotPile(botPile) ? migratedBotPile(botPile as BotPileInfo) : undefined;
    return { ...rest, botOnly: true, botPiles: [botPileEntry(legacyPile, isObject(rest.deck) ? dilemmasOf(rest.deck) : {})] };
  }
  const piles = Array.isArray(botPiles) ? botPiles.map(validBotPile).filter((p): p is OfflineBotPile => p !== null) : [];
  return {
    ...rest,
    ...(typeof driveFileId === 'string' && driveFileId ? { driveFileId } : {}),
    ...(piles.length > 0 ? { botPiles: piles } : {}),
    ...(botOnly === true && piles.length > 0 ? { botOnly: true as const } : {}),
  };
};

// The bot game of a record with one of its piles: the record's missions and draw deck with the
// pile as the dilemma pile, as `playDriveBot` deals it.
export const botGameDeck = (record: OfflineDeck, pile: OfflineBotPile): DeckList =>
  mergeDeckPiles(record.deck, pile.dilemmas, ['dilemmaPile']);

// The bot piles offline, shared by every record (#2120): one per id, the Chula pile first, then
// the rest by name. A pile leaves the list once no record holds it.
export function offlineBotPiles(decks: OfflineDeck[]): OfflineBotPile[] {
  const byId = new Map<string, OfflineBotPile>();
  decks.forEach((d) => (d.botPiles ?? []).forEach((p) => {
    if (!byId.has(p.id)) byId.set(p.id, p);
  }));
  return Array.from(byId.values()).sort((a, b) =>
    a.id === CHULA_BOT_PILE.id ? -1 : b.id === CHULA_BOT_PILE.id ? 1 : a.name.localeCompare(b.name),
  );
}

// The fingerprints of every game the records can deal offline: each record's plain deck (or a
// bot-only record's dealt deck), and each record's missions and draw deck with each shared bot pile, so a saved bot
// game resumes offline (#2119) when its pile was downloaded with any record.
export function offlineFingerprints(decks: OfflineDeck[]): Set<string> {
  const piles = offlineBotPiles(decks);
  const keys = new Set<string>();
  decks.forEach((d) => {
    keys.add(d.fingerprint);
    piles.forEach((p) => keys.add(fingerprint(botGameDeck(d, p))));
  });
  return keys;
}

// The record. Every localStorage access is in a try/catch, as the saved game's is (#976).
export function readOfflineDecks(): OfflineDeck[] {
  try {
    const raw = localStorage.getItem(OFFLINE_DECKS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(withValidBotPiles) : [];
  } catch {
    return [];
  }
}

export function writeOfflineDecks(decks: OfflineDeck[]): void {
  try {
    localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify(decks));
  } catch {
    // A full or blocked localStorage keeps the old record.
  }
}

// Adds the deck, or replaces the record of a deck with the same fingerprint.
export function addOfflineDeck(record: OfflineDeck): OfflineDeck[] {
  const decks = [...readOfflineDecks().filter((d) => d.fingerprint !== record.fingerprint), record];
  writeOfflineDecks(decks);
  return decks;
}

export function findOfflineDeck(deck: DeckList): OfflineDeck | undefined {
  const key = fingerprint(deck);
  return readOfflineDecks().find((d) => d.fingerprint === key);
}

const openCache = async (): Promise<Cache | null> => {
  try {
    return typeof caches === 'undefined' ? null : await caches.open(OFFLINE_CACHE_NAME);
  } catch {
    return null;
  }
};

// Drops the deck's record, then deletes from the cache only the URLs no other offline deck needs.
// The card data stays (#2253): the search and the deck builder read the same copy offline.
export async function removeOfflineDeck(deck: DeckList): Promise<OfflineDeck[]> {
  const key = fingerprint(deck);
  const all = readOfflineDecks();
  const removed = all.find((d) => d.fingerprint === key);
  const kept = all.filter((d) => d.fingerprint !== key);
  writeOfflineDecks(kept);
  if (removed) await deleteUnusedUrls(removed.urls, kept);
  return kept;
}

// Deletes from the cache each of `urls` that no record of `kept` lists. The card data stays.
async function deleteUnusedUrls(urls: string[], kept: OfflineDeck[]): Promise<void> {
  const stillNeeded = new Set([CARD_DATA_URL, ...kept.flatMap((d) => d.urls)]);
  const cache = await openCache();
  if (cache) {
    await Promise.all(urls.filter((url) => !stillNeeded.has(url)).map((url) => cache.delete(url).catch(() => false)));
  }
}

const responseBytes = async (response: Response): Promise<number> => {
  const length = Number(response.headers?.get('Content-Length'));
  if (Number.isFinite(length) && length > 0) return length;
  try {
    return (await response.clone().blob()).size;
  } catch {
    return 0;
  }
};

// Fetches each URL into `cache`, a few at a time. A URL already in the cache is not fetched again,
// so decks share bytes and a retry fetches only what is missing. A failed URL does not stop the
// rest; it is returned in `failed`. `sizes` holds the bytes of each URL that is now cached.
async function downloadInto(
  cache: Cache,
  urls: string[],
  onProgress?: (progress: DownloadProgress) => void,
  fetchUrl: (url: string) => Promise<Response> = (url) => fetch(url),
): Promise<{ bytes: number; failed: string[]; sizes: Map<string, number> }> {
  const failed: string[] = [];
  const sizes = new Map<string, number>();
  let bytes = 0;
  let done = 0;
  let next = 0;
  const report = () => onProgress?.({ done, total: urls.length, bytes });

  const fetchOne = async (url: string) => {
    try {
      // `bytes += await …` would read `bytes` before the await and lose the other workers' sums.
      const cached = await cache.match(url);
      if (cached) {
        const size = await responseBytes(cached);
        sizes.set(url, size);
        bytes += size;
        return;
      }
      const response = await fetchUrl(url);
      if (!response.ok) throw new Error(`${response.status}`);
      const size = await responseBytes(response);
      await cache.put(url, response);
      sizes.set(url, size);
      bytes += size;
    } catch {
      failed.push(url);
    }
  };

  const worker = async () => {
    while (next < urls.length) {
      const url = urls[next++];
      await fetchOne(url);
      done += 1;
      report();
    }
  };

  report();
  await Promise.all(Array.from({ length: Math.min(DOWNLOAD_CONCURRENCY, urls.length) }, worker));
  return { bytes, failed: urls.filter((url) => failed.includes(url)), sizes };
}

// Fetches each URL into the offline cache. `bytes` counts every URL of the list, cached before or
// now.
export async function downloadUrls(
  urls: string[],
  onProgress?: (progress: DownloadProgress) => void,
): Promise<{ bytes: number; failed: string[] }> {
  const cache = await openCache();
  if (!cache) return { bytes: 0, failed: [...urls] };
  const { bytes, failed } = await downloadInto(cache, urls, onProgress);
  return { bytes, failed };
}

const isPlaytestUrl = (url: string): boolean => url.startsWith(PLAYTEST_API_PATH);

const cachedDataVersion = async (): Promise<string> => {
  const cache = await openCache();
  const response = cache ? await cache.match(CARD_DATA_URL) : undefined;
  return versionOf(response?.headers);
};

// The version of the card data the server has now, '' when the server cannot be reached or names
// none. A HEAD request never matches the offline cache (`Cache.match` ignores every method but
// GET), so the service worker sends it on to the network.
export async function fetchLiveDataVersion(): Promise<string> {
  try {
    const response = await fetch(CARD_DATA_URL, { method: 'HEAD', cache: 'no-store' });
    return response.ok ? versionOf(response.headers) : '';
  } catch {
    return '';
  }
}

// The download of a refresh goes into this cache first, so the offline cache keeps the old copy
// until every new one is in (#1054).
export const OFFLINE_REFRESH_CACHE_NAME = `${OFFLINE_CACHE_NAME}-refresh`;

export type RefreshResult =
  | { refreshed: false; reason: 'no-decks' | 'unknown-version' | 'up-to-date' | 'no-cache' }
  | { refreshed: false; reason: 'failed'; failed: string[] }
  | { refreshed: true; decks: OfflineDeck[]; dataVersion: string };

// When the card data on the server differs from the one an offline deck was made with, downloads
// the data file and every URL of every offline deck again (#1054, part 5 of #1047). An image file
// is rewritten under the same name, so the new copy replaces the old one by URL.
//
// The new copies go into a separate cache, and only once every URL is in do they replace the old
// ones and the record takes the new version. A refresh that fails, or a player who goes offline in
// the middle of it, leaves the old copies and the old version in place, so the next online load
// tries again.
export async function refreshOfflineDecks(
  onProgress?: (progress: DownloadProgress) => void,
): Promise<RefreshResult> {
  const decks = readOfflineDecks();
  if (decks.length === 0) return { refreshed: false, reason: 'no-decks' };
  const live = await fetchLiveDataVersion();
  if (!live) return { refreshed: false, reason: 'unknown-version' };
  if (decks.every((d) => d.dataVersion === live)) return { refreshed: false, reason: 'up-to-date' };

  const cache = await openCache();
  if (!cache) return { refreshed: false, reason: 'no-cache' };
  let staging: Cache;
  try {
    await caches.delete(OFFLINE_REFRESH_CACHE_NAME);
    staging = await caches.open(OFFLINE_REFRESH_CACHE_NAME);
  } catch {
    return { refreshed: false, reason: 'no-cache' };
  }

  // The playtest cards and their images are not refetched (#1615): an image URL names the version of
  // its upload, and new cards would name images the cache does not hold. Make available offline
  // again takes a new upload.
  const keptUrls = new Set(decks.flatMap((d) => d.urls).filter(isPlaytestUrl));
  const urls = Array.from(new Set([CARD_DATA_URL, ...decks.flatMap((d) => d.urls)])).filter((url) => !keptUrls.has(url));
  // The service worker answers a GET of a cached URL from the offline cache. A query it has never
  // seen does not match, so the worker sends the request to the network, and the response is
  // stored under the plain URL.
  const stamp = encodeURIComponent(live);
  const { failed, sizes } = await downloadInto(staging, urls, onProgress, (url) =>
    fetch(`${url}?v=${stamp}`, { cache: 'no-store' }),
  );
  if (failed.length > 0) {
    await caches.delete(OFFLINE_REFRESH_CACHE_NAME).catch(() => false);
    return { refreshed: false, reason: 'failed', failed };
  }

  try {
    for (const url of urls) {
      const response = await staging.match(url);
      if (response) await cache.put(url, response);
    }
  } catch {
    // A full cache keeps the old record, so the next online load copies again.
    await caches.delete(OFFLINE_REFRESH_CACHE_NAME).catch(() => false);
    return { refreshed: false, reason: 'failed', failed: [] };
  }
  await caches.delete(OFFLINE_REFRESH_CACHE_NAME).catch(() => false);
  for (const url of keptUrls) {
    const response = await cache.match(url).catch(() => undefined);
    sizes.set(url, response ? await responseBytes(response) : 0);
  }

  // A deck added or removed while the refresh ran keeps its own record.
  const refreshed = new Set([...urls, ...keptUrls]);
  const updated = readOfflineDecks().map((d) =>
    d.urls.every((url) => refreshed.has(url))
      ? {
          ...d,
          dataVersion: live,
          bytes: d.urls.reduce((sum, url) => sum + (sizes.get(url) ?? 0), 0),
        }
      : d,
  );
  writeOfflineDecks(updated);
  return { refreshed: true, decks: updated, dataVersion: live };
}

// Downloads every URL of the deck and records the deck offline only when all of them are cached.
// Otherwise it returns the failed URLs with their card names, and calling it again fetches only
// those. `deck` is the dealt deck. `botGame` is the table's bot game at the time of the download,
// absent for a plain game: the record then keeps the plain deck and adds the bot's pile to the
// piles the record already holds (#2120). With no plain deck the record is bot-only.
// `driveFileId` is the Drive file that stands for the plain deck (#2276); a record of the same
// fingerprint keeps its own when the table names none.
export async function makeDeckOffline(
  name: string,
  deck: DeckList,
  data: any[],
  onProgress?: (progress: DownloadProgress) => void,
  botGame?: OfflineBotGame,
  driveFileId?: string,
): Promise<MakeOfflineResult> {
  const plainDeck = botGame ? botGame.plainDeck ?? null : deck;
  const recordDeck = plainDeck ?? deck;
  const key = fingerprint(recordDeck);
  const existing = readOfflineDecks().find((d) => d.fingerprint === key);
  const newPile = botGame ? botPileEntry(botGame.botPile, dilemmasOf(deck)) : null;
  const botPiles = [
    ...(existing?.botPiles ?? []).filter((p) => p.id !== newPile?.id),
    ...(newPile ? [newPile] : []),
  ];
  const decks = [recordDeck, ...botPiles.map((p) => p.dilemmas)];
  const urls = Array.from(new Set(decks.flatMap((d) => deckUrls(d, data))));
  const { bytes, failed } = await downloadUrls(urls, onProgress);
  if (failed.length > 0) {
    const names = new Map(decks.flatMap((d) => Array.from(urlNames(d, data))));
    return { offline: false, failed: failed.map((url) => ({ url, name: names.get(url) ?? url })) };
  }
  const fileId = plainDeck ? driveFileId ?? existing?.driveFileId : undefined;
  const record: OfflineDeck = {
    fingerprint: key,
    name,
    deck: recordDeck,
    urls,
    bytes,
    dataVersion: await cachedDataVersion(),
    savedAt: new Date().toISOString(),
    ...(botPiles.length > 0 ? { botPiles } : {}),
    ...(plainDeck ? {} : { botOnly: true as const }),
    ...(fileId ? { driveFileId: fileId } : {}),
  };
  const all = addOfflineDeck(record);
  // A bot-only record whose bot game the new record now deals, a record of #2119 for one, goes:
  // the new record holds every card of it, so no cached URL is dropped.
  if (plainDeck) {
    const covered = new Set(botPiles.map((p) => fingerprint(botGameDeck(record, p))));
    const kept = all.filter((d) => !(d.botOnly && covered.has(d.fingerprint)));
    if (kept.length !== all.length) writeOfflineDecks(kept);
  }
  return { offline: true, record };
}

export type ReplaceOfflineResult =
  | { replaced: true; record: OfflineDeck }
  | { replaced: false; failed: FailedUrl[] }
  // No plain record has the old fingerprint: it was removed, so there is nothing to replace.
  | { replaced: false; missing: true };

// The Save of an edited offline deck (#2276): replaces the record of `oldFingerprint` with `deck`
// under `name`. The same fingerprint only renames the record. Otherwise it downloads the new deck
// and the record's bot piles, and only when every URL is in writes the new record, with the old
// Drive id and bot piles, drops the old one, and deletes the URLs no remaining record lists. A
// failed URL leaves the old record as it was. A record of the new deck that was there already is
// replaced too.
export async function replaceOfflineDeck(
  oldFingerprint: string,
  name: string,
  deck: DeckList,
  data: any[],
  onProgress?: (progress: DownloadProgress) => void,
): Promise<ReplaceOfflineResult> {
  const old = readOfflineDecks().find((d) => d.fingerprint === oldFingerprint && !d.botOnly);
  if (!old) return { replaced: false, missing: true };
  const key = fingerprint(deck);
  if (key === oldFingerprint) {
    const record = { ...old, name };
    writeOfflineDecks(readOfflineDecks().map((d) => (d.fingerprint === oldFingerprint ? record : d)));
    return { replaced: true, record };
  }
  const botPiles = old.botPiles ?? [];
  const decks = [deck, ...botPiles.map((p) => p.dilemmas)];
  const urls = Array.from(new Set(decks.flatMap((d) => deckUrls(d, data))));
  const { bytes, failed } = await downloadUrls(urls, onProgress);
  if (failed.length > 0) {
    const names = new Map(decks.flatMap((d) => Array.from(urlNames(d, data))));
    return { replaced: false, failed: failed.map((url) => ({ url, name: names.get(url) ?? url })) };
  }
  const record: OfflineDeck = {
    fingerprint: key,
    name,
    deck,
    urls,
    bytes,
    dataVersion: await cachedDataVersion(),
    savedAt: new Date().toISOString(),
    ...(botPiles.length > 0 ? { botPiles } : {}),
    ...(old.driveFileId ? { driveFileId: old.driveFileId } : {}),
  };
  // Read again: a refresh or a download on another page may have written meanwhile.
  const all = readOfflineDecks();
  const dropped = all.filter((d) => d.fingerprint === oldFingerprint || d.fingerprint === key);
  const kept = [...all.filter((d) => d.fingerprint !== oldFingerprint && d.fingerprint !== key), record];
  writeOfflineDecks(kept);
  await deleteUnusedUrls(dropped.flatMap((d) => d.urls), kept);
  return { replaced: true, record };
}

// The page's view of the offline decks: the record, the progress of a running download, and the
// cards that failed in the last one. Online, on load and when the network comes back, it refreshes
// the offline decks whose card data is out of date (#1054); `refreshing` is true while it does.
export function useOfflineDecks(data: any[]) {
  const [decks, setDecks] = useState<OfflineDeck[]>(() => readOfflineDecks());
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [failed, setFailed] = useState<FailedUrl[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  // One download at a time: a refresh and a Make available offline share `progress`.
  const busyRef = useRef(false);

  const refresh = useCallback(async () => {
    if (busyRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    busyRef.current = true;
    try {
      const result = await refreshOfflineDecks((p) => {
        setRefreshing(true);
        setProgress(p);
      });
      if (result.refreshed) setDecks(result.decks);
    } finally {
      busyRef.current = false;
      setRefreshing(false);
      setProgress(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onOnline = () => void refresh();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [refresh]);

  const makeOffline = useCallback(
    async (name: string, deck: DeckList, botGame?: OfflineBotGame, driveFileId?: string): Promise<MakeOfflineResult> => {
      busyRef.current = true;
      setFailed([]);
      setProgress({ done: 0, total: 0, bytes: 0 });
      try {
        const result = await makeDeckOffline(name, deck, data, setProgress, botGame, driveFileId);
        if (!result.offline) setFailed(result.failed);
        setDecks(readOfflineDecks());
        return result;
      } finally {
        busyRef.current = false;
        setProgress(null);
      }
    },
    [data],
  );

  const remove = useCallback(async (deck: DeckList) => {
    setDecks(await removeOfflineDeck(deck));
  }, []);

  const playable = useMemo(() => offlineFingerprints(decks), [decks]);
  const isOffline = useCallback((deck: DeckList) => playable.has(fingerprint(deck)), [playable]);
  const botPiles = useMemo(() => offlineBotPiles(decks), [decks]);

  return { decks, botPiles, progress, refreshing, failed, makeOffline, remove, isOffline };
}
