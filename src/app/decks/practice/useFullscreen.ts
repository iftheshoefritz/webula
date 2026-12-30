import { useCallback, useEffect, useSyncExternalStore } from 'react';

// The Fullscreen API with Safari's prefixed names (#921). iPadOS Safari and older desktop Safari
// only have the `webkit` names. iPhone Safari has neither for a `<div>`, so `enabled` is false
// there, and the button shows how to add the app to the home screen instead (#1127).
type WebkitDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type WebkitElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

function fullscreenEnabled(element: HTMLElement | null): boolean {
  const doc = document as WebkitDocument;
  if (!doc.fullscreenEnabled && !doc.webkitFullscreenEnabled) return false;
  if (!element) return false;
  const el = element as WebkitElement;
  return typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function';
}

// True when the page runs as an app added to the home screen (#1127). iOS Safari reports it with
// `navigator.standalone` as well as the media query. The manifest asks for `fullscreen`, which iOS
// opens as `standalone` and other browsers may report as asked (#1155).
export function runsStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone) return true;
  if (typeof window.matchMedia !== 'function') return false;
  return ['(display-mode: standalone)', '(display-mode: fullscreen)'].some((query) => Boolean(window.matchMedia(query)?.matches));
}

// True on iOS and iPadOS (#1127). iPadOS Safari reports a Mac, so a Mac with touch points counts.
export function runsOnIos(userAgent: string, maxTouchPoints = 0): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

// True where the browser draws its own fullscreen controls, a close X and a shrink button, over the
// top-left corner of a fullscreen element (#1207): iPadOS, in every browser, since all run WebKit.
// The page cannot move them, so the corner column moves below them while the table is fullscreen.
// iPhone has no element fullscreen for a `<div>`, so it never gets that far.
// iPadOS Safari also leaves fullscreen on a quick swipe down anywhere on the page (#1474). WebKit's
// swipe-down exit reads no scroll position, `overscroll-behavior`, `touch-action` or
// `preventDefault()`, so no CSS or scroll trick prevents it: https://bugs.webkit.org/show_bug.cgi?id=206855
// and https://bugs.webkit.org/show_bug.cgi?id=227387. The home-screen app has no such swipe.
export function drawsSystemFullscreenControls(): boolean {
  return runsOnIos(navigator.userAgent, navigator.maxTouchPoints);
}

// What the fullscreen button does (#1127): `fullscreen` toggles fullscreen, `homeScreen` shows how
// to add the app to the home screen, and `none` hides the button. An installed app with no
// Fullscreen API hides it, because it already shows no browser bars.
export type FullscreenButtonMode = 'none' | 'fullscreen' | 'homeScreen';

function fullscreenElement(): Element | null {
  const doc = document as WebkitDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

// Puts `element` into fullscreen and takes it out again. `isFullscreen` follows
// `fullscreenchange`, so it is right after the player leaves with Escape or a system gesture too.
const subscribeNothing = () => () => {};

const subscribeFullscreenChange = (onChange: () => void) => {
  document.addEventListener('fullscreenchange', onChange);
  document.addEventListener('webkitfullscreenchange', onChange);
  return () => {
    document.removeEventListener('fullscreenchange', onChange);
    document.removeEventListener('webkitfullscreenchange', onChange);
  };
};

// The one tap back to fullscreen after a navigation (#1473). A navigation ends element fullscreen, a sign-in to
// Google Drive or a reload of the table (the update prompt's Reload, the browser's own), and `requestFullscreen`
// needs a tap, so the page cannot go back by itself. Just before such a navigation the table writes this flag in
// sessionStorage, which survives a reload and the same-tab Google round trip. The next table reads and clears it
// once, and then offers one control that puts the table back.
export const FULLSCREEN_RESTORE_KEY = 'practiceFullscreenRestore';

// Writes the flag when the table is fullscreen now. The table's game layer is the one element of the page that
// goes fullscreen.
export function rememberFullscreen(): void {
  if (!fullscreenElement()) return;
  try {
    sessionStorage.setItem(FULLSCREEN_RESTORE_KEY, '1');
  } catch {
    // no offer after the navigation
  }
}

// Whether the offer stands: null until the first read, which takes the flag out of sessionStorage, so a later
// load offers nothing unless the table writes the flag again.
let restoreOffer: boolean | null = null;
const restoreListeners = new Set<() => void>();

function readRestoreOffer(): boolean {
  if (restoreOffer === null) {
    try {
      restoreOffer = sessionStorage.getItem(FULLSCREEN_RESTORE_KEY) === '1';
      sessionStorage.removeItem(FULLSCREEN_RESTORE_KEY);
    } catch {
      restoreOffer = false;
    }
  }
  return restoreOffer;
}

function endRestoreOffer(): void {
  if (restoreOffer === false) return;
  restoreOffer = false;
  restoreListeners.forEach((listener) => listener());
}

const subscribeRestoreOffer = (onChange: () => void) => {
  restoreListeners.add(onChange);
  return () => {
    restoreListeners.delete(onChange);
  };
};

// A test loads the table again in the same module, so it reads the flag again.
export function resetRestoreOfferForTests(): void {
  restoreOffer = null;
}

export function useFullscreen(element: HTMLElement | null) {
  // False on the server and through hydration, so the pre-rendered page has no button.
  const enabled = useSyncExternalStore(
    subscribeNothing,
    useCallback(() => fullscreenEnabled(element), [element]),
    () => false,
  );
  // Unknown until the element mounts, so the button does not show the wrong mode for a render.
  const standalone = useSyncExternalStore<boolean | null>(
    subscribeNothing,
    useCallback(() => (element ? runsStandalone() : null), [element]),
    () => null,
  );
  const isFullscreen = useSyncExternalStore(
    subscribeFullscreenChange,
    useCallback(() => element !== null && fullscreenElement() === element, [element]),
    () => false,
  );
  // False on the server and through hydration too, so the pre-rendered page matches (#1207).
  const systemControlsInset = useSyncExternalStore(subscribeNothing, drawsSystemFullscreenControls, () => false);

  // Read after hydration, like the values above, so the pre-rendered page matches.
  const restorePending = useSyncExternalStore(subscribeRestoreOffer, readRestoreOffer, () => false);

  // The browser's own reload (#1473), best effort: on iPadOS the element may have left fullscreen before
  // `pagehide` fires, and then only the sign-in and the update prompt's Reload write the flag.
  useEffect(() => {
    if (!element) return;
    const onPageHide = () => {
      if (fullscreenElement() === element) rememberFullscreen();
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [element]);

  // Fullscreen entered another way, such as the fullscreen button, ends the offer too.
  useEffect(() => {
    if (isFullscreen) endRestoreOffer();
  }, [isFullscreen]);

  const toggle = useCallback(() => {
    endRestoreOffer();
    if (!element) return;
    const doc = document as WebkitDocument;
    // A rejected promise (no user gesture, a permissions policy) leaves the state as it was.
    const ignore = (result: Promise<void> | void) => {
      if (result instanceof Promise) result.catch(() => {});
    };
    if (fullscreenElement()) {
      if (doc.exitFullscreen) ignore(doc.exitFullscreen());
      else if (doc.webkitExitFullscreen) ignore(doc.webkitExitFullscreen());
      return;
    }
    const el = element as WebkitElement;
    if (el.requestFullscreen) ignore(el.requestFullscreen());
    else if (el.webkitRequestFullscreen) ignore(el.webkitRequestFullscreen());
  }, [element]);

  const mode: FullscreenButtonMode = enabled ? 'fullscreen' : standalone === false ? 'homeScreen' : 'none';

  // True while the system's own close X is the way out of fullscreen (#1394): iPadOS draws it over
  // the fullscreen table, so the table's "Exit fullscreen" button would only repeat it.
  const systemExitControl = mode === 'fullscreen' && isFullscreen && systemControlsInset;

  // The one control back to fullscreen after a navigation that ended it (#1473): its tap is the gesture
  // `requestFullscreen` needs.
  const restoreOffered = restorePending && mode === 'fullscreen' && !isFullscreen;

  return {
    enabled,
    mode,
    standalone,
    isFullscreen,
    systemControlsInset,
    systemExitControl,
    toggle,
    restoreOffered,
    dismissRestore: endRestoreOffer,
  };
}
