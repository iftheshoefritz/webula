jest.mock('posthog-js', () => ({
  __esModule: true,
  default: { capture: jest.fn(), init: jest.fn() },
}));

import { act, renderHook, waitFor } from '@testing-library/react';
import {
  CARD_BACK_URL,
  CARD_DATA_URL,
  OFFLINE_CACHE_NAME,
  OFFLINE_DECKS_KEY,
  OfflineDeck,
  PLAYTEST_CARDS_URL,
  addOfflineDeck,
  completePendingEdits,
  deckUrls,
  downloadUrls,
  findOfflineDeck,
  makeDeckOffline,
  missingImageUrls,
  offlineBotPiles,
  offlineFingerprints,
  OFFLINE_REFRESH_CACHE_NAME,
  readOfflineDecks,
  refreshOfflineDecks,
  removeOfflineDeck,
  replaceOfflineDeck,
  setPendingOfflineEdit,
  useOfflineDecks,
} from '../../../app/decks/practice/offlineDecks';
import { fingerprint } from '../../../app/decks/practice/savedGame';
import { cardImageUrl, setPlaytestImageVersions } from '../../../lib/cardImageUrl';
import { DeckList } from '../../../types';
import { mergeDeckPiles } from '../../../app/decks/deckBuilderUtils';
import { chulaPileDeck } from '../../../lib/dilemmaBot/chulaPile';
import { OPPONENT_DILEMMAS, collectorsKey } from '../../../lib/dilemmaBot/opponentPile';
import type { BotPileInfo } from '../../../lib/dilemmaBot/botPiles';

const row = (key: string, extra: Record<string, any> = {}) => ({
  collectorsinfo: key,
  originalName: `Card ${key}`,
  imagefile: `img-${key}`,
  ...extra,
});

const deckOf = (...rows: any[]): DeckList => Object.fromEntries(rows.map((r) => [r.collectorsinfo, { row: r, count: 1 }]));

// A Cache Storage stand-in: a map from URL to a response-like object.
const mockCaches = () => {
  const store = new Map<string, any>();
  const cache = {
    match: jest.fn(async (url: string) => store.get(url)),
    put: jest.fn(async (url: string, response: any) => {
      store.set(url, response);
    }),
    delete: jest.fn(async (url: string) => store.delete(url)),
  };
  (global as any).caches = { open: jest.fn(async () => cache) };
  return { store, cache };
};

const response = (bytes: number, headers: Record<string, string> = {}) => ({
  ok: true,
  status: 200,
  headers: { get: (name: string) => ({ 'Content-Length': String(bytes), ...headers })[name] ?? null },
});

const record = (deck: DeckList, urls: string[], name = 'Deck'): OfflineDeck => ({
  fingerprint: fingerprint(deck),
  name,
  deck,
  urls,
  bytes: 0,
  dataVersion: '',
  savedAt: '2026-01-01T00:00:00.000Z',
});

beforeEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
});

afterEach(() => {
  delete (global as any).caches;
});

describe('deckUrls', () => {
  it('lists each front, each back, the card back and the data file, with no duplicates', () => {
    const deck = deckOf(row('1', { backimagefile: 'back-1' }), row('2', { backimagefile: '' }), row('3', { imagefile: 'img-2' }));
    const urls = deckUrls(deck, []);
    expect(urls.sort()).toEqual(
      ['/cardimages/img-1.jpg', '/cardimages/back-1.jpg', '/cardimages/img-2.jpg', CARD_BACK_URL, CARD_DATA_URL].sort(),
    );
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('fills the back of a mission saved before #765 from the card data', () => {
    const deck = deckOf(row('m', { imagefile: 'mission-front' }));
    const data = [{ imagefile: 'mission-front', backimagefile: 'mission-back' }];
    expect(deckUrls(deck, data)).toContain('/cardimages/mission-back.jpg');
  });

  it('leaves out a card with no copies', () => {
    const deck: DeckList = { a: { row: row('a'), count: 0 } };
    expect(deckUrls(deck, [])).toEqual([CARD_BACK_URL, CARD_DATA_URL]);
  });
});

// An invented playtest card (#1615): no playtest card is ever committed.
const testGadget = row('PT-9004A', { originalName: 'Test Gadget', imagefile: '9004A', set: 'testseta' });

describe('deckUrls of a deck with a playtest card (#1615)', () => {
  beforeEach(() => setPlaytestImageVersions(new Map([['testseta', 7]])));
  afterEach(() => setPlaytestImageVersions(new Map()));

  it('lists the image of the playtest card and the playtest cards', () => {
    const urls = deckUrls(deckOf(row('1'), testGadget), []);
    expect(cardImageUrl(testGadget)).toBe('/api/playtest/images/testseta/9004A.jpg?v=7');
    expect(urls.sort()).toEqual(
      ['/cardimages/img-1.jpg', '/api/playtest/images/testseta/9004A.jpg?v=7', CARD_BACK_URL, CARD_DATA_URL, PLAYTEST_CARDS_URL].sort(),
    );
  });

  it('gives a deck of real cards the list it had before', () => {
    expect(deckUrls(deckOf(row('1')), [])).toEqual(['/cardimages/img-1.jpg', CARD_BACK_URL, CARD_DATA_URL]);
  });

  it('names the playtest card and the playtest cards when they fail', async () => {
    mockCaches();
    global.fetch = jest.fn(async (url: string) =>
      url.startsWith('/api/playtest/') ? { ...response(0), ok: false, status: 502 } : response(10),
    ) as any;

    const result = await makeDeckOffline('Playtest deck', deckOf(row('1'), testGadget), []);

    expect(result).toEqual({
      offline: false,
      failed: [
        { url: '/api/playtest/images/testseta/9004A.jpg?v=7', name: 'Test Gadget' },
        { url: PLAYTEST_CARDS_URL, name: 'Playtest cards' },
      ],
    });
  });
});

describe('the record of offline decks', () => {
  it('adds a deck and finds it by the fingerprint of an equal DeckList', () => {
    const deck = deckOf(row('1'), row('2'));
    addOfflineDeck(record(deck, ['/a']));
    expect(readOfflineDecks()).toHaveLength(1);
    // A copy with the keys in another order is the same deck.
    expect(findOfflineDeck(deckOf(row('2'), row('1')))?.name).toBe('Deck');
    expect(findOfflineDeck(deckOf(row('3')))).toBeUndefined();
  });

  it('replaces the record of a deck added again', () => {
    const deck = deckOf(row('1'));
    addOfflineDeck(record(deck, [], 'Old'));
    addOfflineDeck(record(deck, [], 'New'));
    expect(readOfflineDecks().map((d) => d.name)).toEqual(['New']);
  });

  it('reads a broken record as no decks', () => {
    localStorage.setItem(OFFLINE_DECKS_KEY, '{not json');
    expect(readOfflineDecks()).toEqual([]);
  });

  it('removes a deck and keeps in the cache the URLs another offline deck needs', async () => {
    const { store, cache } = mockCaches();
    ['/shared', '/only-a', '/only-b'].forEach((url) => store.set(url, response(1)));
    const a = deckOf(row('a'));
    const b = deckOf(row('b'));
    addOfflineDeck(record(a, ['/shared', '/only-a']));
    addOfflineDeck(record(b, ['/shared', '/only-b']));

    const kept = await removeOfflineDeck(a);

    expect(kept.map((d) => d.fingerprint)).toEqual([fingerprint(b)]);
    expect(findOfflineDeck(a)).toBeUndefined();
    expect(cache.delete).toHaveBeenCalledTimes(1);
    expect(Array.from(store.keys()).sort()).toEqual(['/only-b', '/shared']);
  });

  it('leaves the card data in the cache when the last offline deck goes (#2253)', async () => {
    const { store } = mockCaches();
    [CARD_DATA_URL, '/only-a'].forEach((url) => store.set(url, response(1)));
    const a = deckOf(row('a'));
    addOfflineDeck(record(a, [CARD_DATA_URL, '/only-a']));

    expect(await removeOfflineDeck(a)).toEqual([]);

    expect(Array.from(store.keys())).toEqual([CARD_DATA_URL]);
  });
});

describe('the download', () => {
  it('caches each URL and reports progress', async () => {
    const { store } = mockCaches();
    global.fetch = jest.fn(async () => response(100)) as any;
    const onProgress = jest.fn();

    const result = await downloadUrls(['/a', '/b', '/c'], onProgress);

    expect(result).toEqual({ bytes: 300, failed: [] });
    expect(store.size).toBe(3);
    expect(onProgress).toHaveBeenLastCalledWith({ done: 3, total: 3, bytes: 300 });
    expect(onProgress.mock.calls.map(([p]) => p.done)).toEqual([0, 1, 2, 3]);
  });

  it('skips a URL that is already cached', async () => {
    const { store } = mockCaches();
    store.set('/a', response(50));
    global.fetch = jest.fn(async () => response(100)) as any;

    const result = await downloadUrls(['/a', '/b']);

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith('/b');
    expect(result.bytes).toBe(150);
  });

  it('leaves a deck not offline when a URL fails, and a retry fetches only that URL', async () => {
    const { store } = mockCaches();
    const deck = deckOf(row('1'), row('2'));
    const failing = '/cardimages/img-2.jpg';
    global.fetch = jest.fn(async (url: string) => {
      if (url === failing) throw new TypeError('Failed to fetch');
      return response(10, url === CARD_DATA_URL ? { ETag: '"v1"' } : {});
    }) as any;

    const first = await makeDeckOffline('My deck', deck, []);

    expect(first).toEqual({ offline: false, failed: [{ url: failing, name: 'Card 2' }] });
    expect(findOfflineDeck(deck)).toBeUndefined();
    expect(store.has(failing)).toBe(false);
    expect(store.size).toBe(3);

    (global.fetch as jest.Mock).mockClear();
    (global.fetch as jest.Mock).mockImplementation(async () => response(10));
    const retry = await makeDeckOffline('My deck', deck, []);

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(failing);
    expect(retry.offline).toBe(true);
    const saved = findOfflineDeck(deck);
    expect(saved).toMatchObject({ name: 'My deck', bytes: 40, dataVersion: '"v1"', deck });
    expect(saved?.urls).toHaveLength(4);
  });

  it('reports a response that is not ok as failed', async () => {
    mockCaches();
    global.fetch = jest.fn(async () => ({ ...response(0), ok: false, status: 404 })) as any;
    expect((await downloadUrls(['/a'])).failed).toEqual(['/a']);
  });

  it('reports every URL as failed when there is no Cache Storage', async () => {
    global.fetch = jest.fn() as any;
    expect(await downloadUrls(['/a'])).toEqual({ bytes: 0, failed: ['/a'] });
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe('useOfflineDecks', () => {
  it('makes a deck offline, then removes it', async () => {
    mockCaches();
    global.fetch = jest.fn(async () => response(5)) as any;
    const deck = deckOf(row('1'));
    const { result } = renderHook(() => useOfflineDecks([]));

    await act(async () => {
      await result.current.makeOffline('My deck', deck);
    });
    expect(result.current.decks).toHaveLength(1);
    expect(result.current.isOffline(deck)).toBe(true);
    expect(result.current.progress).toBeNull();

    await act(async () => {
      await result.current.remove(deck);
    });
    expect(result.current.decks).toEqual([]);
    expect(result.current.isOffline(deck)).toBe(false);
  });

  it('keeps the failed cards of the last download', async () => {
    mockCaches();
    global.fetch = jest.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as any;
    const { result } = renderHook(() => useOfflineDecks([]));

    await act(async () => {
      await result.current.makeOffline('My deck', deckOf(row('1')));
    });
    expect(result.current.failed.map((f) => f.name).sort()).toEqual(['Card 1', 'Card back', 'Card data']);
    expect(result.current.decks).toEqual([]);
  });
});

// Cache Storage with one cache per name, so a test can tell the offline cache from the cache a
// refresh downloads into.
const mockCacheStorage = () => {
  const stores = new Map<string, Map<string, any>>();
  const storeOf = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    return stores.get(name)!;
  };
  const cacheOf = (name: string) => {
    const store = storeOf(name);
    return {
      match: jest.fn(async (url: string) => store.get(url)),
      put: jest.fn(async (url: string, r: any) => {
        store.set(url, r);
      }),
      delete: jest.fn(async (url: string) => store.delete(url)),
    };
  };
  (global as any).caches = {
    open: jest.fn(async (name: string) => cacheOf(name)),
    delete: jest.fn(async (name: string) => stores.delete(name)),
  };
  return { offline: storeOf(OFFLINE_CACHE_NAME), stores };
};

const fetchedUrls = () => (global.fetch as jest.Mock).mock.calls.filter(([, init]) => init?.method !== 'HEAD').map(([url]) => url);

describe('the refresh when the card data changes', () => {
  const deckA = deckOf(row('1'));
  const deckB = deckOf(row('2'));
  const urlsA = ['/cardimages/img-1.jpg', CARD_BACK_URL, CARD_DATA_URL];
  const urlsB = ['/cardimages/img-2.jpg', CARD_BACK_URL, CARD_DATA_URL];
  const allUrls = ['/cardimages/img-1.jpg', '/cardimages/img-2.jpg', CARD_BACK_URL, CARD_DATA_URL];

  // Two offline decks made with the card data `"v1"`, with their old copies cached.
  const setUp = () => {
    const caches = mockCacheStorage();
    allUrls.forEach((url) => caches.offline.set(url, { ...response(1), old: true }));
    addOfflineDeck({ ...record(deckA, urlsA, 'A'), dataVersion: '"v1"' });
    addOfflineDeck({ ...record(deckB, urlsB, 'B'), dataVersion: '"v1"' });
    return caches;
  };

  const server = (version: string, fail: (url: string) => boolean = () => false) =>
    jest.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'HEAD') return response(0, { ETag: version });
      if (fail(url)) throw new TypeError('Failed to fetch');
      return { ...response(10, { ETag: version }), fresh: url };
    }) as any;

  it('re-downloads every URL of every offline deck and records the new version', async () => {
    const { offline, stores } = setUp();
    global.fetch = server('"v2"');
    const onProgress = jest.fn();

    const result = await refreshOfflineDecks(onProgress);

    expect(result.refreshed).toBe(true);
    expect(
      fetchedUrls()
        .map((url: string) => url.split('?')[0])
        .sort(),
    ).toEqual([...allUrls].sort());
    // The query keeps the service worker from answering out of the offline cache.
    fetchedUrls().forEach((url: string) => expect(url).toContain('?v='));
    allUrls.forEach((url) => {
      expect(offline.get(url).old).toBeUndefined();
      expect(offline.get(url).fresh).toContain(url);
    });
    expect(readOfflineDecks().map((d) => [d.name, d.dataVersion, d.bytes])).toEqual([
      ['A', '"v2"', 30],
      ['B', '"v2"', 30],
    ]);
    expect(onProgress).toHaveBeenLastCalledWith({ done: 4, total: 4, bytes: 40 });
    expect(stores.has(OFFLINE_REFRESH_CACHE_NAME)).toBe(false);
  });

  it('keeps the cached playtest cards and images of a deck with a playtest card (#1615)', async () => {
    const { offline } = setUp();
    const playtestUrls = ['/api/playtest/images/testseta/9004A.jpg?v=7', PLAYTEST_CARDS_URL];
    playtestUrls.forEach((url) => offline.set(url, { ...response(5), old: true }));
    const deckC = deckOf(row('1'), testGadget);
    addOfflineDeck({ ...record(deckC, [...urlsA, ...playtestUrls], 'C'), dataVersion: '"v1"' });
    global.fetch = server('"v2"');

    const result = await refreshOfflineDecks();

    expect(result.refreshed).toBe(true);
    fetchedUrls().forEach((url: string) => expect(url.startsWith('/api/playtest/')).toBe(false));
    playtestUrls.forEach((url) => expect(offline.get(url).old).toBe(true));
    expect(readOfflineDecks().map((d) => [d.name, d.dataVersion, d.bytes])).toEqual([
      ['A', '"v2"', 30],
      ['B', '"v2"', 30],
      ['C', '"v2"', 40],
    ]);
  });

  it('downloads nothing when the version has not changed', async () => {
    const { offline } = setUp();
    global.fetch = server('"v1"');

    const result = await refreshOfflineDecks();

    expect(result).toEqual({ refreshed: false, reason: 'up-to-date' });
    expect(fetchedUrls()).toEqual([]);
    allUrls.forEach((url) => expect(offline.get(url).old).toBe(true));
  });

  it('downloads nothing when the server names no version or cannot be reached', async () => {
    setUp();
    global.fetch = jest.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as any;

    expect(await refreshOfflineDecks()).toEqual({ refreshed: false, reason: 'unknown-version' });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the old copies and the old version when the refresh fails half way', async () => {
    const { offline, stores } = setUp();
    global.fetch = server('"v2"', (url) => url.startsWith('/cardimages/img-2.jpg'));

    const result = await refreshOfflineDecks();

    expect(result).toEqual({ refreshed: false, reason: 'failed', failed: ['/cardimages/img-2.jpg'] });
    allUrls.forEach((url) => expect(offline.get(url).old).toBe(true));
    expect(readOfflineDecks().map((d) => d.dataVersion)).toEqual(['"v1"', '"v1"']);
    expect(stores.has(OFFLINE_REFRESH_CACHE_NAME)).toBe(false);
  });

  it('does nothing with no offline decks', async () => {
    mockCacheStorage();
    global.fetch = jest.fn() as any;
    expect(await refreshOfflineDecks()).toEqual({ refreshed: false, reason: 'no-decks' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('runs on load in useOfflineDecks and shows the new version', async () => {
    setUp();
    global.fetch = server('"v2"');
    const { result } = renderHook(() => useOfflineDecks([]));

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(result.current.decks.map((d) => d.dataVersion)).toEqual(['"v2"', '"v2"']);
    expect(result.current.refreshing).toBe(false);
    expect(result.current.progress).toBeNull();
  });
});

// A record keeps the plain deck and the bot piles downloaded with it (#2120).
describe('the bot piles of an offline deck (#2120)', () => {
  const botPile: BotPileInfo = {
    id: 'beginner-pile',
    name: 'Beginner pile',
    affiliations: ['Federation'],
    missions: { planet: 2, space: 3 },
    songCards: 0,
  };
  const playerDeck = deckOf(row('m1', { type: 'mission' }), row('p1', { type: 'personnel' }), row('d1', { type: 'dilemma' }));
  const beginnerDilemmas = deckOf(row('b1', { type: 'dilemma' }));
  const chulaDilemmas = deckOf(row('c1', { type: 'dilemma' }));
  const botDeck = (dilemmas: DeckList) => mergeDeckPiles(playerDeck, dilemmas, ['dilemmaPile']);

  const download = async (deck: DeckList, botGame?: { opponent: 'bot'; botPile?: BotPileInfo; plainDeck?: DeckList | null }) => {
    mockCaches();
    global.fetch = jest.fn(async () => response(10)) as any;
    return makeDeckOffline('My deck', deck, [], undefined, botGame);
  };

  it('stores the plain deck and the pile of a bot game, and caches both piles', async () => {
    const result = await download(botDeck(beginnerDilemmas), { opponent: 'bot', botPile, plainDeck: playerDeck });
    const saved = findOfflineDeck(playerDeck)!;
    expect(saved.deck).toEqual(playerDeck);
    expect(saved.botOnly).toBeUndefined();
    expect(saved.botPiles).toEqual([{ id: 'beginner-pile', name: 'Beginner pile', botPile, dilemmas: beginnerDilemmas }]);
    expect(result.offline && result.record.urls).toEqual(expect.arrayContaining([cardImageUrl(row('d1')), cardImageUrl(row('b1'))]));
  });

  it('stores the Chula pile with no botPile', async () => {
    await download(botDeck(chulaDilemmas), { opponent: 'bot', plainDeck: playerDeck });
    expect(findOfflineDeck(playerDeck)!.botPiles).toEqual([{ id: 'chula', name: 'Chula', dilemmas: chulaDilemmas }]);
  });

  it('keeps the earlier bot piles when the deck is made available again', async () => {
    await download(botDeck(beginnerDilemmas), { opponent: 'bot', botPile, plainDeck: playerDeck });
    await download(botDeck(chulaDilemmas), { opponent: 'bot', plainDeck: playerDeck });
    await download(playerDeck);
    expect(readOfflineDecks()).toHaveLength(1);
    expect(findOfflineDeck(playerDeck)!.botPiles!.map((p) => p.id)).toEqual(['beginner-pile', 'chula']);
  });

  it('stores a plain game with no bot piles', async () => {
    await download(playerDeck);
    const saved = findOfflineDeck(playerDeck)!;
    expect('botPiles' in saved).toBe(false);
    expect('botOnly' in saved).toBe(false);
  });

  it('stores a bot game with no known plain deck as a bot-only record of the dealt deck', async () => {
    const dealt = botDeck(beginnerDilemmas);
    await download(dealt, { opponent: 'bot', botPile, plainDeck: null });
    const saved = findOfflineDeck(dealt)!;
    expect(saved.botOnly).toBe(true);
    expect(saved.botPiles!.map((p) => p.id)).toEqual(['beginner-pile']);
  });

  it('drops a bot-only record once a full record deals its bot game', async () => {
    const dealt = botDeck(beginnerDilemmas);
    await download(dealt, { opponent: 'bot', botPile, plainDeck: null });
    await download(dealt, { opponent: 'bot', botPile, plainDeck: playerDeck });
    expect(readOfflineDecks().map((d) => d.fingerprint)).toEqual([fingerprint(playerDeck)]);
  });

  it('reads a #2119 bot record as a bot-only record with its pile, and a malformed pile as Chula', () => {
    const a = botDeck(beginnerDilemmas);
    const b = deckOf(row('b'));
    const c = botDeck(chulaDilemmas);
    localStorage.setItem(
      OFFLINE_DECKS_KEY,
      JSON.stringify([
        { ...record(a, []), opponent: 'bot', botPile },
        { ...record(b, []), opponent: 'human', botPile },
        { ...record(c, []), opponent: 'bot', botPile: { id: 3 } },
      ]),
    );
    const [ra, rb, rc] = readOfflineDecks();
    expect(ra.botOnly).toBe(true);
    expect(ra.botPiles).toEqual([{ id: 'beginner-pile', name: 'Beginner pile', botPile, dilemmas: beginnerDilemmas }]);
    expect('opponent' in ra).toBe(false);
    expect('botPiles' in rb).toBe(false);
    expect('opponent' in rb).toBe(false);
    expect(rc.botPiles).toEqual([{ id: 'chula', name: 'Chula', dilemmas: chulaDilemmas }]);
  });

  it('drops a bot pile entry that is not a pile', () => {
    localStorage.setItem(
      OFFLINE_DECKS_KEY,
      JSON.stringify([{ ...record(playerDeck, []), botPiles: [{ id: 'x' }, { id: 'chula', name: 'Chula', dilemmas: chulaDilemmas }] }]),
    );
    expect(readOfflineDecks()[0].botPiles!.map((p) => p.id)).toEqual(['chula']);
  });

  it('shares the bot piles of every record, Chula first', () => {
    const other = deckOf(row('m2', { type: 'mission' }));
    const piles = offlineBotPiles([
      { ...record(playerDeck, []), botPiles: [{ id: 'beginner-pile', name: 'Beginner pile', botPile, dilemmas: beginnerDilemmas }] },
      { ...record(other, []), botPiles: [{ id: 'chula', name: 'Chula', dilemmas: chulaDilemmas }] },
    ]);
    expect(piles.map((p) => p.id)).toEqual(['chula', 'beginner-pile']);
  });

  it('counts a deck offline as plain, or with any downloaded pile, but not with another pile', () => {
    const other = deckOf(row('m2', { type: 'mission' }));
    const keys = offlineFingerprints([
      record(playerDeck, []),
      { ...record(other, []), botPiles: [{ id: 'chula', name: 'Chula', dilemmas: chulaDilemmas }] },
    ]);
    expect(keys.has(fingerprint(playerDeck))).toBe(true);
    expect(keys.has(fingerprint(botDeck(chulaDilemmas)))).toBe(true);
    expect(keys.has(fingerprint(botDeck(beginnerDilemmas)))).toBe(false);
  });

  it('keeps a bot pile image while another record holds that pile', async () => {
    const other = deckOf(row('m2', { type: 'mission' }));
    const pileUrl = cardImageUrl(row('c1'));
    const { store } = mockCaches();
    store.set(pileUrl, response(1));
    addOfflineDeck({ ...record(playerDeck, [pileUrl]), botPiles: [{ id: 'chula', name: 'Chula', dilemmas: chulaDilemmas }] });
    addOfflineDeck({ ...record(other, [pileUrl]), botPiles: [{ id: 'chula', name: 'Chula', dilemmas: chulaDilemmas }] });
    await removeOfflineDeck(playerDeck);
    expect(store.has(pileUrl)).toBe(true);
  });

  it('lists the image of every dilemma of the Chula pile merged into the deck', () => {
    const data = OPPONENT_DILEMMAS.map((d, i) => ({
      collectorsinfo: collectorsKey(d.collectorsInfo),
      originalName: d.title,
      type: 'dilemma',
      imagefile: `chula-${i}`,
    }));
    const pile = chulaPileDeck(data);
    const urls = deckUrls(mergeDeckPiles(playerDeck, pile, ['dilemmaPile']), data);
    expect(Object.keys(pile)).toHaveLength(data.length);
    data.forEach((r) => expect(urls).toContain(cardImageUrl(r)));
    // The player's own dilemma pile is replaced by the bot's.
    expect(urls).not.toContain(cardImageUrl(row('d1')));
  });

  it('lists the image of every dilemma of a beginner pile merged into the deck', () => {
    const pile = deckOf(row('b1', { type: 'dilemma' }), row('b2', { type: 'dilemma' }));
    const urls = deckUrls(mergeDeckPiles(playerDeck, pile, ['dilemmaPile']), []);
    expect(urls).toEqual(expect.arrayContaining([cardImageUrl(row('b1')), cardImageUrl(row('b2'))]));
  });
});

describe('the Drive file of an offline deck (#2276)', () => {
  const deck = deckOf(row('1'), row('2'));

  it('keeps a string Drive id and drops anything else', () => {
    localStorage.setItem(
      OFFLINE_DECKS_KEY,
      JSON.stringify([
        { ...record(deck, []), driveFileId: 'drive-1' },
        { ...record(deckOf(row('3')), []), driveFileId: 42 },
        record(deckOf(row('4')), []),
      ]),
    );
    const [withId, withNumber, old] = readOfflineDecks();
    expect(withId.driveFileId).toBe('drive-1');
    expect(withNumber).not.toHaveProperty('driveFileId');
    expect(old).not.toHaveProperty('driveFileId');
  });

  it('stores the Drive id given to Make available offline', async () => {
    mockCaches();
    global.fetch = jest.fn(async () => response(10)) as any;
    await makeDeckOffline('My deck', deck, [], undefined, undefined, 'drive-1');
    expect(findOfflineDeck(deck)?.driveFileId).toBe('drive-1');
  });

  it('carries the Drive id of the record over when the deck is made available again', async () => {
    mockCaches();
    global.fetch = jest.fn(async () => response(10)) as any;
    addOfflineDeck({ ...record(deck, []), driveFileId: 'drive-1' });
    await makeDeckOffline('My deck', deck, []);
    expect(findOfflineDeck(deck)?.driveFileId).toBe('drive-1');
  });
});

describe('replaceOfflineDeck (#2276)', () => {
  const oldDeck = deckOf(row('1'), row('2'));
  const newDeck = deckOf(row('1'), row('3'));
  const otherDeck = deckOf(row('2'));
  const url = (key: string) => `/cardimages/img-${key}.jpg`;

  const setUp = () => {
    const { store } = mockCaches();
    [url('1'), url('2'), CARD_BACK_URL, CARD_DATA_URL].forEach((u) => store.set(u, response(10)));
    const old = { ...record(oldDeck, [url('1'), url('2'), CARD_BACK_URL, CARD_DATA_URL], 'Old'), driveFileId: 'drive-1' };
    addOfflineDeck(old);
    return { store, old };
  };

  it('only renames the record when the cards did not change', async () => {
    setUp();
    global.fetch = jest.fn() as any;
    const result = await replaceOfflineDeck(fingerprint(oldDeck), 'New name', oldDeck, []);
    expect(result.replaced).toBe(true);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(readOfflineDecks()).toEqual([
      expect.objectContaining({ fingerprint: fingerprint(oldDeck), name: 'New name', driveFileId: 'drive-1' }),
    ]);
  });

  it('writes the new record, drops the old one and deletes only the URLs no other record lists', async () => {
    const { store } = setUp();
    addOfflineDeck(record(otherDeck, [url('2'), CARD_BACK_URL, CARD_DATA_URL], 'Other'));
    global.fetch = jest.fn(async () => response(10)) as any;

    const result = await replaceOfflineDeck(fingerprint(oldDeck), 'Edited', newDeck, []);

    expect(result.replaced).toBe(true);
    expect(global.fetch).toHaveBeenCalledWith(url('3'));
    const decks = readOfflineDecks();
    expect(decks.map((d) => d.name)).toEqual(['Other', 'Edited']);
    expect(decks[1]).toMatchObject({ fingerprint: fingerprint(newDeck), driveFileId: 'drive-1', deck: newDeck });
    expect(store.has(url('3'))).toBe(true);
    // Card 2 left the edited deck, but the other record lists it.
    expect(store.has(url('2'))).toBe(true);
  });

  it('deletes a URL that only the old deck used', async () => {
    const { store } = setUp();
    global.fetch = jest.fn(async () => response(10)) as any;
    await replaceOfflineDeck(fingerprint(oldDeck), 'Edited', newDeck, []);
    expect(store.has(url('2'))).toBe(false);
    expect(store.has(url('1'))).toBe(true);
    expect(store.has(CARD_DATA_URL)).toBe(true);
  });

  it('keeps the bot piles of the record', async () => {
    setUp();
    const piles = [{ id: 'chula', name: 'Chula', dilemmas: deckOf(row('c1', { type: 'dilemma' })) }];
    addOfflineDeck({ ...readOfflineDecks()[0], botPiles: piles });
    global.fetch = jest.fn(async () => response(10)) as any;
    await replaceOfflineDeck(fingerprint(oldDeck), 'Edited', newDeck, []);
    const [replaced] = readOfflineDecks();
    expect(replaced.botPiles?.map((p) => p.id)).toEqual(['chula']);
    expect(replaced.urls).toContain(url('c1'));
  });

  it('leaves the old record as it was when a URL fails', async () => {
    const { store, old } = setUp();
    global.fetch = jest.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as any;

    const result = await replaceOfflineDeck(fingerprint(oldDeck), 'Edited', newDeck, []);

    expect(result).toEqual({ replaced: false, failed: [{ url: url('3'), name: 'Card 3' }] });
    expect(readOfflineDecks()).toEqual([old]);
    expect(store.has(url('2'))).toBe(true);
  });

  it('replaces nothing when the record is gone', async () => {
    mockCaches();
    expect(await replaceOfflineDeck(fingerprint(oldDeck), 'Edited', newDeck, [])).toEqual({ replaced: false, missing: true });
    expect(readOfflineDecks()).toEqual([]);
  });
});

describe('the pending edit of an offline deck (#2277)', () => {
  const oldDeck = deckOf(row('1'), row('2'));
  const newDeck = deckOf(row('1'), row('3'));
  const url = (key: string) => `/cardimages/img-${key}.jpg`;
  const oldUrls = [url('1'), url('2'), CARD_BACK_URL, CARD_DATA_URL];
  const offlineFetch = () => {
    global.fetch = jest.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as any;
  };

  const setUp = () => {
    const { store } = mockCaches();
    oldUrls.forEach((u) => store.set(u, response(10)));
    const old = { ...record(oldDeck, oldUrls, 'Old'), driveFileId: 'drive-1' };
    addOfflineDeck(old);
    return { store, old };
  };

  it('keeps the old record as it was and stores the edit with it', () => {
    const { old } = setUp();
    const written = setPendingOfflineEdit(old.fingerprint, 'Edited', newDeck);
    const [stored] = readOfflineDecks();
    expect(written).toEqual(stored);
    const { pendingEdit, ...rest } = stored;
    expect(rest).toEqual(old);
    expect(pendingEdit).toEqual({ name: 'Edited', deck: newDeck, savedAt: expect.any(String) });
  });

  it('replaces an earlier pending edit with a second one', () => {
    const { old } = setUp();
    setPendingOfflineEdit(old.fingerprint, 'First', newDeck);
    setPendingOfflineEdit(old.fingerprint, 'Second', deckOf(row('4')));
    expect(readOfflineDecks()[0].pendingEdit).toMatchObject({ name: 'Second', deck: deckOf(row('4')) });
  });

  it('renames the record at once for an edit of the name alone', () => {
    const { old } = setUp();
    setPendingOfflineEdit(old.fingerprint, 'First', newDeck);
    setPendingOfflineEdit(old.fingerprint, 'Renamed', oldDeck);
    expect(readOfflineDecks()).toEqual([{ ...old, name: 'Renamed' }]);
  });

  it('stores nothing for a record that is gone', () => {
    mockCaches();
    expect(setPendingOfflineEdit(fingerprint(oldDeck), 'Edited', newDeck)).toBeNull();
    expect(readOfflineDecks()).toEqual([]);
  });

  it('drops a pending edit that is not one', () => {
    const { old } = setUp();
    localStorage.setItem(OFFLINE_DECKS_KEY, JSON.stringify([{ ...old, pendingEdit: { name: 3 } }]));
    expect(readOfflineDecks()).toEqual([old]);
  });

  it('removes the pending edit with the record', async () => {
    const { old } = setUp();
    setPendingOfflineEdit(old.fingerprint, 'Edited', newDeck);
    await removeOfflineDeck(oldDeck);
    expect(readOfflineDecks()).toEqual([]);
  });

  it('leaves the edit pending while an image fails, and completes it online', async () => {
    const { store, old } = setUp();
    setPendingOfflineEdit(old.fingerprint, 'Edited', newDeck);
    offlineFetch();
    expect(await completePendingEdits([])).toEqual([]);
    expect(readOfflineDecks()[0]).toMatchObject({ fingerprint: old.fingerprint, deck: oldDeck, pendingEdit: { name: 'Edited' } });

    global.fetch = jest.fn(async () => response(10)) as any;
    const completed = await completePendingEdits([]);

    expect(completed).toEqual([{ from: old.fingerprint, record: expect.objectContaining({ fingerprint: fingerprint(newDeck) }) }]);
    const decks = readOfflineDecks();
    expect(decks).toEqual([
      expect.objectContaining({ fingerprint: fingerprint(newDeck), name: 'Edited', deck: newDeck, driveFileId: 'drive-1' }),
    ]);
    expect(decks[0].pendingEdit).toBeUndefined();
    // The image no record needs any more is gone from the cache.
    expect(store.has(url('2'))).toBe(false);
    expect(store.has(url('3'))).toBe(true);
  });

  it('keeps a pending edit saved while the replace downloaded', async () => {
    const { old } = setUp();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    global.fetch = jest.fn(async () => {
      await gate;
      return response(10);
    }) as any;
    const replacing = replaceOfflineDeck(old.fingerprint, 'Edited', newDeck, []);
    await new Promise((resolve) => setTimeout(resolve, 0));
    setPendingOfflineEdit(old.fingerprint, 'Later', deckOf(row('4')));
    release();
    await replacing;
    expect(readOfflineDecks()).toEqual([
      expect.objectContaining({ fingerprint: fingerprint(newDeck), pendingEdit: expect.objectContaining({ name: 'Later' }) }),
    ]);
  });

  it('does not bring back a record removed while the replace downloaded', async () => {
    const { store, old } = setUp();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    global.fetch = jest.fn(async () => {
      await gate;
      return response(10);
    }) as any;
    const replacing = replaceOfflineDeck(old.fingerprint, 'Edited', newDeck, []);
    await new Promise((resolve) => setTimeout(resolve, 0));
    // Another page removes the record.
    localStorage.setItem(OFFLINE_DECKS_KEY, '[]');
    release();
    expect(await replacing).toEqual({ replaced: false, missing: true });
    expect(readOfflineDecks()).toEqual([]);
    expect(store.has(url('3'))).toBe(false);
  });

  it('runs a refresh and a replace that overlap one after the other, and loses neither', async () => {
    const caches = mockCacheStorage();
    const deckB = deckOf(row('5'));
    const urlsB = [url('5'), CARD_BACK_URL, CARD_DATA_URL];
    [...oldUrls, url('5')].forEach((u) => caches.offline.set(u, response(1, { ETag: '"v1"' })));
    addOfflineDeck({ ...record(oldDeck, oldUrls, 'Old'), dataVersion: '"v1"' });
    addOfflineDeck({ ...record(deckB, urlsB, 'B'), dataVersion: '"v1"' });
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    global.fetch = jest.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'HEAD') {
        await gate;
        return response(0, { ETag: '"v2"' });
      }
      return response(10, { ETag: '"v2"' });
    }) as any;

    const refreshing = refreshOfflineDecks();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const replacing = replaceOfflineDeck(fingerprint(oldDeck), 'Edited', newDeck, []);
    await new Promise((resolve) => setTimeout(resolve, 0));
    // The replace waits for the refresh: no image of it has been fetched yet.
    expect(fetchedUrls()).toEqual([]);
    release();
    const [refreshed, replaced] = await Promise.all([refreshing, replacing]);

    expect(refreshed.refreshed).toBe(true);
    expect(replaced.replaced).toBe(true);
    const decks = readOfflineDecks();
    expect(decks.map((d) => d.name).sort()).toEqual(['B', 'Edited']);
    expect(decks.find((d) => d.name === 'B')).toMatchObject({ dataVersion: '"v2"' });
    expect(decks.find((d) => d.name === 'Edited')).toMatchObject({ fingerprint: fingerprint(newDeck), dataVersion: '"v2"' });
    // The image only the old deck used is gone, and the refresh did not put it back.
    expect(caches.offline.has(url('2'))).toBe(false);
    expect(caches.offline.has(url('3'))).toBe(true);
  });

  it('completes a pending edit on load once the card data is in, and says so', async () => {
    const { old } = setUp();
    setPendingOfflineEdit(old.fingerprint, 'Edited', newDeck);
    global.fetch = jest.fn(async (_url: string, init?: RequestInit) => (init?.method === 'HEAD' ? response(0) : response(10))) as any;
    const onEditCompleted = jest.fn();
    const { result, rerender } = renderHook(({ data }) => useOfflineDecks(data, onEditCompleted), {
      initialProps: { data: [] as any[] },
    });
    await act(async () => {});
    expect(readOfflineDecks()[0].pendingEdit).toBeDefined();

    rerender({ data: [{ imagefile: 'unrelated' }] });

    await waitFor(() =>
      expect(onEditCompleted).toHaveBeenCalledWith({
        from: old.fingerprint,
        record: expect.objectContaining({ fingerprint: fingerprint(newDeck) }),
      }),
    );
    expect(result.current.decks).toEqual([expect.objectContaining({ fingerprint: fingerprint(newDeck), name: 'Edited' })]);
  });
});

describe('missingImageUrls (#2299)', () => {
  it('returns the card images of the deck the cache does not hold, images only', async () => {
    const { store } = mockCaches();
    const deck = deckOf(row('1', { backimagefile: 'back-1' }), row('2'), row('3'));
    const front1 = cardImageUrl(deck['1'].row);
    const back1 = cardImageUrl(deck['1'].row, 'back');
    const front2 = cardImageUrl(deck['2'].row);
    const front3 = cardImageUrl(deck['3'].row);
    [front1, front3].forEach((url) => store.set(url, response(1)));

    expect((await missingImageUrls(deck, [])).sort()).toEqual([back1, front2].sort());
  });

  it('does not count the card data or the card back, held or not', async () => {
    mockCaches();
    const deck = deckOf(row('1'));
    const urls = await missingImageUrls(deck, []);
    expect(urls).toEqual([cardImageUrl(deck['1'].row)]);
    expect(urls).not.toContain(CARD_DATA_URL);
    expect(urls).not.toContain(CARD_BACK_URL);
  });

  it('counts every image as missing with no Cache Storage', async () => {
    const deck = deckOf(row('1'), row('2'));
    expect(await missingImageUrls(deck, [])).toHaveLength(2);
  });
});
