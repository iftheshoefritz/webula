// The public decks offline (#2256). The service worker keeps the last answer of each Beginner Deck
// and Championship deck, and of both indexes (`src/app/sw.ts`); this module fills that cache and
// keeps the email the Championship filter needs offline.

import { CHAMPIONSHIP_DECKS_INDEX_URL } from '../app/decks/practice/offlineCache';
import { publicDeckFileUrl } from './publicDeckFolder';

// The email of the last session the deck builder saw online, '' for a signed-out visit.
export const LAST_SESSION_EMAIL_KEY = 'lastSessionEmail';

export function rememberSessionEmail(email: string): void {
  try {
    localStorage.setItem(LAST_SESSION_EMAIL_KEY, email);
  } catch {
    // A browser that stores nothing filters offline as a signed-out user.
  }
}

export function rememberedSessionEmail(): string {
  try {
    return localStorage.getItem(LAST_SESSION_EMAIL_KEY) ?? '';
  } catch {
    return '';
  }
}

// The email the Championship filter uses. Offline `getSession()` fails, so there is no session: the
// email of the last online session stands in, and an early-access user still sees the
// `authorizedUse: false` decks the cached index holds. Online, the session alone counts.
export const championshipFilterEmail = (sessionEmail: string, online: boolean, remembered: string): string =>
  sessionEmail || (online ? '' : remembered);

const PUBLIC_DECK_FOLDERS = [
  { index: '/beginner-decks/index.json', folder: '/beginner-decks' },
  { index: CHAMPIONSHIP_DECKS_INDEX_URL, folder: CHAMPIONSHIP_DECKS_INDEX_URL },
];

// Fetches both indexes and every file each lists, through the worker, which stores each answer. The
// Championship index route answers with the decks the caller may see, so only those are stored.
// A failed fetch is skipped: the next online visit tries again.
export async function warmPublicDecks(): Promise<void> {
  await Promise.all(
    PUBLIC_DECK_FOLDERS.map(async ({ index, folder }) => {
      try {
        const response = await fetch(index);
        if (!response.ok) return;
        const rows: unknown = await response.json();
        if (!Array.isArray(rows)) return;
        const files = rows.map((row) => (row as { file?: unknown })?.file).filter((file): file is string => typeof file === 'string');
        await Promise.all(files.map((file) => fetch(publicDeckFileUrl(folder, file)).catch(() => undefined)));
      } catch {
        // The folder stays as the cache holds it.
      }
    }),
  );
}

// Resolves once a service worker controls the page, so the fetches of `warmPublicDecks` go through
// it; never resolves where no worker registers, such as under `yarn dev`. On the first visit the
// worker takes control a moment after the page loads (`clientsClaim`).
export function whenControlled(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const container = navigator.serviceWorker;
    if (container.controller) {
      resolve();
      return;
    }
    container.addEventListener('controllerchange', () => resolve(), { once: true });
  });
}
