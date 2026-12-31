import { useCallback, useReducer, useRef, useState, useSyncExternalStore } from 'react';

// A value kept in localStorage, read through useSyncExternalStore (#1456). The server snapshot is
// the default, so the hydrating render draws what the server drew, and the stored value follows
// once hydration commits. A client-only render reads the stored value at once.

const listeners = new Map<string, Set<() => void>>();
// The parsed value of each key, against the raw string it came from, so a snapshot keeps its
// identity while the stored string does not change.
const parsed = new Map<string, { raw: string; value: unknown }>();

function notify(key: string, except: (() => void) | null) {
  listeners.get(key)?.forEach((listener) => {
    if (listener !== except) listener();
  });
}

function subscribeKey(key: string, listener: () => void) {
  let keyListeners = listeners.get(key);
  if (!keyListeners) {
    keyListeners = new Set();
    listeners.set(key, keyListeners);
  }
  keyListeners.add(listener);
  // A write from another tab.
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    keyListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

// How a value is stored: JSON unless the caller gives its own (a setting of `src/lib/settings.ts`).
// `decode` may throw, and a value `isValid` rejects reads as the default. `encode` gives null to
// remove the key. Every reader of one key uses one codec, since the parsed cache is per key.
export interface StorageCodec<T> {
  decode: (raw: string) => unknown;
  encode: (value: T) => string | null;
  isValid: (value: unknown) => value is T;
}

const JSON_CODEC: StorageCodec<unknown> = {
  decode: (raw) => JSON.parse(raw),
  encode: (value) => JSON.stringify(value),
  isValid: (value): value is unknown => true,
};

function readStored<T>(key: string, defaultValue: T, codec: StorageCodec<T>): T {
  const raw = localStorage.getItem(key);
  if (!raw) return defaultValue;
  const cached = parsed.get(key);
  let value: unknown;
  if (cached && cached.raw === raw) value = cached.value;
  else {
    try {
      value = codec.decode(raw);
    } catch {
      // Bad stored JSON gives the default.
      return defaultValue;
    }
    parsed.set(key, { raw, value });
  }
  return codec.isValid(value) ? value : defaultValue;
}

function store<T>(key: string, value: T, codec: StorageCodec<T>) {
  const raw = codec.encode(value);
  if (raw === null) {
    localStorage.removeItem(key);
    parsed.delete(key);
  } else {
    localStorage.setItem(key, raw);
    parsed.set(key, { raw, value });
  }
}

/** Stores `value` from outside a reader, and re-renders every reader of `key` in this tab. */
export function writeLocalStorage<T>(key: string, value: T, codec: StorageCodec<T>): void {
  store(key, value, codec);
  notify(key, null);
}

const subscribeNothing = () => () => {};

/** False in the server render and the hydrating render, true from then on. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}

function useLocalStorage<T>(
  key: string,
  defaultValue: T,
  codec: StorageCodec<T> = JSON_CODEC as StorageCodec<T>,
): [T, React.Dispatch<React.SetStateAction<T>>] {
  // The first default and codec stay, so a caller may pass fresh objects on every render.
  const [initialDefault] = useState(defaultValue);
  const [initialCodec] = useState(codec);

  // The setter re-renders its own instance through a state update, which React allows during a
  // render (`useDriveSync` sets `deckFile` in render), and notifies only the other instances.
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const ownListener = useRef<(() => void) | null>(null);
  const subscribe = useCallback(
    (listener: () => void) => {
      ownListener.current = listener;
      return subscribeKey(key, listener);
    },
    [key],
  );
  const getSnapshot = useCallback(() => readStored(key, initialDefault, initialCodec), [key, initialDefault, initialCodec]);
  const getServerSnapshot = useCallback(() => initialDefault, [initialDefault]);
  const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // The only write: a default the user never changed stays unwritten, and nothing writes the
  // default over a stored value on load.
  const setValue = useCallback<React.Dispatch<React.SetStateAction<T>>>(
    (action) => {
      const previous = readStored(key, initialDefault, initialCodec);
      const next = typeof action === 'function' ? (action as (prev: T) => T)(previous) : action;
      store(key, next, initialCodec);
      rerender();
      notify(key, ownListener.current);
    },
    [key, initialDefault, initialCodec],
  );

  return [value, setValue];
}

export default useLocalStorage;
