import { useEffect } from 'react';
import { isBrowserOnline } from '../app/decks/practice/useOnline';

// Registers the service worker of `src/app/sw.ts` (#1051, #2254). The search (`CardSearchClient`),
// the deck builder (`DeckBuilderClient`) and the practice table (`useServiceWorker`) call it, so a
// first online visit to any of the three pages installs the worker that serves all three offline.
// The root layout does not, so the other pages run with no worker of their own.
//
// `@serwist/next` sets `window.serwist` in a production build. Under `yarn dev` it builds no worker
// and leaves `window.serwist` unset, so nothing registers.
//
// A page that stays open, such as the Home Screen app on an iPhone that resumes the same page,
// makes no navigation, so the browser never checks for a new `sw.js` (#1104). Each time the page
// comes back to the foreground while online, it asks the registration to check. The new worker
// takes control at once (`skipWaiting`, `clientsClaim`).
export function useRegisterServiceWorker(): void {
  useEffect(() => {
    if (!('serviceWorker' in navigator) || window.serwist === undefined) return;
    const container = navigator.serviceWorker;
    void window.serwist.register();

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible' || !isBrowserOnline()) return;
      container
        .getRegistration()
        .then((registration) => registration?.update())
        .catch(() => {});
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);
}
