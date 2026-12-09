// The names the page and the service worker share (#1051). The page writes the offline decks into
// this cache (`offlineDecks.ts`), and the worker (`src/app/sw.ts`) reads them from it by URL. This
// module imports nothing, so the worker bundle stays free of React and the deck helpers.

export const OFFLINE_CACHE_NAME = 'webula-offline-v1';
export const CARD_DATA_URL = '/cards_with_processed_columns.txt';
export const CARD_BACK_URL = '/cardimages/cardback.jpg';
export const CARD_IMAGES_PATH = '/cardimages/';
// The image a card image falls back to (`showCardMissing`). It is the only image in the precache
// (#2254), so a card image that fails offline shows it and not a broken image.
export const CARD_MISSING_URL = '/cardimages/CardMissing.jpg';
// A playtester's playtest cards and their images (#1615). The worker answers the images from the
// offline cache first, and the cards from the network first, with the cached copy when it fails.
export const PLAYTEST_API_PATH = '/api/playtest/';
export const PLAYTEST_CARDS_URL = '/api/playtest/cards';

// The pages the worker serves offline (#2254). Each is a precache entry of the build
// (`next.config.mjs`) and a key of the build's shell cache.
export const SHELL_PATHS: readonly string[] = ['/', '/decks', '/decks/practice'];

// The key of a navigation in the shell cache: its path, for every query (`?q=`, `?fixture=1`), or
// null for a page the worker does not serve offline.
export const shellPathOf = (url: string | URL): string | null => {
  const { pathname } = new URL(url, 'http://localhost');
  return SHELL_PATHS.includes(pathname) ? pathname : null;
};

// The version of the card data in a set of headers: the ETag, else the Last-Modified, else ''.
export const versionOf = (headers: Headers | undefined): string =>
  headers?.get('ETag') ?? headers?.get('Last-Modified') ?? '';

// Whether a fresh answer for the card data replaces the stored copy (#2253). The worker keeps one
// copy under the plain URL and writes it only when the version changed, so a deploy with the same
// file stores nothing. An answer with no version, or no stored copy, is stored.
export const cardDataChanged = (fresh: Headers, stored: Headers | undefined): boolean => {
  if (!stored) return true;
  const version = versionOf(fresh);
  return version === '' || version !== versionOf(stored);
};
