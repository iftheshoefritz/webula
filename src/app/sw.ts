// The service worker of the app (#1051, part 2 of #1047; #2254). `@serwist/next` builds it into
// `public/sw.js` at `yarn build`, with the precache manifest of the build in `self.__SW_MANIFEST`.
// The search (`/`), the deck builder (`/decks`) and the practice table register it
// (`useRegisterServiceWorker`), and `yarn dev` builds no worker.
//
// The rules, in order:
// - The precache holds the build's `_next/static` chunks, the HTML of `/`, `/decks` and
//   `/decks/practice` (`SHELL_PATHS`), and `CardMissing.jpg` (`next.config.mjs` keeps every other
//   file out of it, the rest of `public/cardimages` above all).
// - A navigation to one of those pages goes to the network first, and falls back to the HTML of
//   the page when the network fails or takes longer than 3 s: this build's shell cache, then this
//   build's precache. Every query of a page maps to the page (`shellPathOf`). Other routes have no
//   offline fallback.
// - `CardMissing.jpg` comes from the precache, so a card image that fails offline shows it. Other
//   `/cardimages/*` come from the offline deck cache of `offlineDecks.ts` when it holds them, and
//   from the network otherwise. Nothing stores an image the player only looked at.
// - The card data (#2253) goes to the network first, for 3 s, and falls back to its one copy in the
//   offline deck cache. The worker stores the answer there under the plain URL, and only when its
//   version (`cardDataChanged`) differs from the stored copy. A request with a query, the `?v=` of
//   `refreshOfflineDecks`, goes to the network and is not stored. A worker that finds no stored copy
//   when it activates fetches one (#2254): the first visit's page asked for the data before the
//   worker controlled it, and that visit alone must make the search work offline.
// - A playtester's `/api/playtest/` (#1615): an image comes from the offline deck cache when it
//   holds it, as `/cardimages/*` does, since its URL names the version of its upload. The cards go
//   to the network first, so an online playtester sees every new upload, and come from the offline
//   deck cache only when the fetch fails. A 404 (signed out, no longer a playtester) is an answer.
// - The public decks (#2256), `/beginner-decks/*` and `/api/championship-decks` with its files, go to
//   the network first and fall back to a cache of their last answers (`PUBLIC_DECKS_CACHE_NAME`).
//   The deck builder fetches them all on an online visit to `/decks`. A new Championship index drops
//   the cached files it no longer lists (`staleChampionshipFiles`).
// - Google Fonts are stale-while-revalidate into a small cache.
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist';
import { ExpirationPlugin, NetworkFirst, Serwist, StaleWhileRevalidate } from 'serwist';
import {
  CARD_DATA_URL,
  CARD_IMAGES_PATH,
  CARD_MISSING_URL,
  CHAMPIONSHIP_DECKS_INDEX_URL,
  OFFLINE_CACHE_NAME,
  PLAYTEST_API_PATH,
  PLAYTEST_CARDS_URL,
  PUBLIC_DECKS_CACHE_NAME,
  SHELL_PATHS,
  cardDataChanged,
  isPublicDeckPath,
  shellPathOf,
  staleChampionshipFiles,
} from './decks/practice/offlineCache';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// The name of the practice table's first shell cache, kept so the activate below still drops the
// caches of the builds before #2254.
const SHELL_CACHE_PREFIX = 'webula-practice-shell-';
// How long a navigation to a page of `SHELL_PATHS` waits for the network before it takes the cache.
const NAVIGATION_TIMEOUT_SECONDS = 3;
// How long a request for the card data waits for the network before it takes the stored copy.
const CARD_DATA_TIMEOUT_MS = 3000;
const FONTS_CACHE_NAME = 'webula-fonts';
const FONT_ORIGINS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

const manifest = self.__SW_MANIFEST ?? [];

// The HTML of a navigation is kept per build: an old page asks for chunks the new precache no
// longer holds. The revision of the pages in the manifest names the build.
const shellEntry = manifest.find(
  (entry): entry is PrecacheEntry => typeof entry !== 'string' && SHELL_PATHS.includes(entry.url),
);
const shellCacheName = `${SHELL_CACHE_PREFIX}${shellEntry?.revision ?? 'none'}`;

// The page of a navigation from this build's precache.
const precachedShell = (request: Request) => {
  const path = shellPathOf(request.url);
  return path ? serwist.matchPrecache(path) : Promise.resolve(undefined);
};

// The card data from the network, stored when its version changed; the stored copy when the network
// fails, answers an error or takes longer than the timeout. The store goes on after a timeout.
async function cardDataResponse(request: Request): Promise<Response> {
  const cache = await caches.open(OFFLINE_CACHE_NAME);
  const network = fetch(request).then(async (response) => {
    if (response.ok) {
      const stored = await cache.match(CARD_DATA_URL, { ignoreVary: true });
      if (cardDataChanged(response.headers, stored?.headers)) {
        await cache.put(CARD_DATA_URL, response.clone()).catch(() => undefined);
      }
    }
    return response;
  });
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), CARD_DATA_TIMEOUT_MS));
  const first = await Promise.race([network.catch(() => null), timeout]);
  if (first?.ok) return first;
  const cached = await cache.match(CARD_DATA_URL, { ignoreVary: true });
  if (cached) return cached;
  return first ?? network;
}

// Drops the cached Championship deck files that a new index does not list.
async function dropStaleChampionshipFiles(cache: Cache, index: Response): Promise<void> {
  const rows: unknown = await index.json();
  if (!Array.isArray(rows)) return;
  const files = rows.map((row) => (row as { file?: unknown })?.file).filter((file): file is string => typeof file === 'string');
  const requests = await cache.keys();
  const stale = new Set(staleChampionshipFiles(requests.map((request) => new URL(request.url).pathname), files));
  await Promise.all(
    requests.filter((request) => stale.has(new URL(request.url).pathname)).map((request) => cache.delete(request)),
  );
}

// A public deck or index from the network, stored when it answers OK; the stored answer when the
// network fails. An error answer, such as the 404 of a deck the user may not see, is not stored.
async function publicDeckResponse(request: Request): Promise<Response> {
  const cache = await caches.open(PUBLIC_DECKS_CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone()).catch(() => undefined);
      if (new URL(request.url).pathname === CHAMPIONSHIP_DECKS_INDEX_URL) {
        await dropStaleChampionshipFiles(cache, response.clone()).catch(() => undefined);
      }
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreVary: true, ignoreSearch: true });
    if (cached) return cached;
    throw error;
  }
}

const serwist = new Serwist({
  precacheEntries: manifest,
  precacheOptions: { cleanupOutdatedCaches: true },
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: [
    {
      matcher: ({ request, url, sameOrigin }) =>
        sameOrigin && request.mode === 'navigate' && shellPathOf(url) !== null,
      handler: new NetworkFirst({
        cacheName: shellCacheName,
        plugins: [
          // `?q=`, `?fixture=1` and every other query load the same page, so one entry per page
          // serves them all.
          { cacheKeyWillBeUsed: async ({ request }) => shellPathOf(request.url) ?? request.url },
          // The cache of the navigations is empty until the first one; the precache has the page
          // from the install. Both caches belong to this build, so the fallback never pairs the
          // HTML of an old build with the chunks of this one.
          {
            cachedResponseWillBeUsed: async ({ request, cachedResponse }) =>
              cachedResponse ?? (await precachedShell(request)),
          },
          { handlerDidError: async ({ request }) => precachedShell(request) },
        ],
        // A slow network falls back to the cached page of this build (#1134). The first navigation
        // after an update, the Reload of the update prompt, finds the shell cache empty, so the
        // plugin above serves the precache.
        networkTimeoutSeconds: NAVIGATION_TIMEOUT_SECONDS,
      }),
    },
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname === CARD_DATA_URL,
      handler: async ({ request }) =>
        new URL(request.url).search || request.method !== 'GET' ? fetch(request) : cardDataResponse(request),
    },
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname === CARD_MISSING_URL,
      handler: async ({ request }) => (await serwist.matchPrecache(CARD_MISSING_URL)) ?? fetch(request),
    },
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith(CARD_IMAGES_PATH),
      handler: async ({ request }) =>
        (await caches.match(request, { cacheName: OFFLINE_CACHE_NAME, ignoreVary: true })) ??
        fetch(request),
    },
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname === PLAYTEST_CARDS_URL,
      handler: async ({ request }) => {
        try {
          return await fetch(request);
        } catch (error) {
          const cached = await caches.match(request, { cacheName: OFFLINE_CACHE_NAME, ignoreVary: true });
          if (cached) return cached;
          throw error;
        }
      },
    },
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith(PLAYTEST_API_PATH),
      handler: async ({ request }) =>
        (await caches.match(request, { cacheName: OFFLINE_CACHE_NAME, ignoreVary: true })) ??
        fetch(request),
    },
    {
      matcher: ({ request, url, sameOrigin }) =>
        sameOrigin && request.method === 'GET' && isPublicDeckPath(url.pathname),
      handler: async ({ request }) => publicDeckResponse(request),
    },
    {
      matcher: ({ url }) => FONT_ORIGINS.includes(url.origin),
      handler: new StaleWhileRevalidate({
        cacheName: FONTS_CACHE_NAME,
        plugins: [new ExpirationPlugin({ maxEntries: 30 })],
      }),
    },
  ],
});

// The first copy of the card data, when there is none.
async function storeFirstCardData(): Promise<void> {
  const cache = await caches.open(OFFLINE_CACHE_NAME);
  if (await cache.match(CARD_DATA_URL, { ignoreVary: true })) return;
  const response = await fetch(CARD_DATA_URL);
  if (response.ok) await cache.put(CARD_DATA_URL, response);
}

// A new build drops the HTML the navigations of the old build cached.
self.addEventListener('activate', (event) => {
  event.waitUntil(storeFirstCardData().catch(() => undefined));
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(SHELL_CACHE_PREFIX) && name !== shellCacheName)
            .map((name) => caches.delete(name)),
        ),
      ),
  );
});

serwist.addEventListeners();
