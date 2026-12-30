import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterServiceWorker } from '../../../hooks/useRegisterServiceWorker';
import { reloadPage } from './reloadPage';
import { rememberFullscreen } from './useFullscreen';
import { isBrowserOnline } from './useOnline';

// The practice table's service worker (#1051): `useRegisterServiceWorker` registers it and checks
// for a new build when the page comes back (#1104), as on the search and the deck builder. The new
// worker takes control at once (`skipWaiting`, `clientsClaim`), and the practice table then offers
// a reload: it never reloads on its own, since the table saves to localStorage (#976) and a reload
// the player chooses restores the game. A `controllerchange` on a page that had no controller is the first
// install, not an update, so it offers nothing.
export interface ServiceWorkerUpdate {
  // A new build has taken control of the page, and the player has not dismissed the prompt.
  updateReady: boolean;
  // The player tapped Reload, and the page has not gone yet (#1134). The new page may take a while
  // to come, so the prompt says the tap was taken, and a second tap does nothing.
  reloading: boolean;
  reload: () => void;
  dismiss: () => void;
}

export function useServiceWorker(): ServiceWorkerUpdate {
  const [updateReady, setUpdateReady] = useState(false);
  const [reloading, setReloading] = useState(false);
  const reloadingRef = useRef(false);

  useRegisterServiceWorker();

  useEffect(() => {
    if (!('serviceWorker' in navigator) || window.serwist === undefined) return;
    const container = navigator.serviceWorker;

    let hadController = container.controller != null;
    const handleControllerChange = () => {
      if (hadController && isBrowserOnline()) setUpdateReady(true);
      hadController = container.controller != null;
    };
    container.addEventListener('controllerchange', handleControllerChange);
    return () => container.removeEventListener('controllerchange', handleControllerChange);
  }, []);

  // A later build fires its own `controllerchange`, so the prompt comes back only for that one.
  const dismiss = useCallback(() => setUpdateReady(false), []);

  // A ref, not the state, guards the second tap: two taps before the next render both see the old
  // state.
  const reload = useCallback(() => {
    if (reloadingRef.current) return;
    reloadingRef.current = true;
    setReloading(true);
    // The reload ends fullscreen; the table offers it back after the reload (#1473).
    rememberFullscreen();
    reloadPage();
  }, []);

  return { updateReady, reloading, reload, dismiss };
}
