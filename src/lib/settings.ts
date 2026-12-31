// Every setting a player chooses, one entry each (#3187, part of #1463). A setting is kept per
// browser in localStorage, and React code reads and writes it through `useSetting(id)`
// (`src/hooks/useSetting.ts`), which shares the store of `useLocalStorage`: a write re-renders every
// other reader of the key, in this tab and in other tabs. No other module names a setting's key.
//
// The rules of an entry:
// - The key and the stored form are today's, byte for byte, so nobody's choice resets: most
//   settings hold JSON, the start page holds a bare string (`decks`), and analytics consent holds a
//   bare `true` or `false`. `encode` gives null for the value that removes the key: no start page,
//   and consent not answered yet, which the consent banner reads as a missing key.
// - A stored value that does not decode, or that `isValid` rejects, reads as the default.
// - The server snapshot is the default (#1456), so nothing draws a stored setting in the first frame.
// - `enabledWhen` names a boolean setting this one needs. While that one is off this one is not in
//   effect and its control is disabled, but its stored value stays, so turning the other on again
//   restores it.
// - `options` lists the choices of a setting that is not a plain on or off, with their labels, in
//   the order the page `/settings` shows them. A boolean setting with none is a toggle there.
//
// The page `/settings` (#3188) renders every entry, group by group in the order of `SETTING_GROUPS`,
// so a new entry shows there with no change to the page.
//
// This module imports no React and nothing of the practice table, so any page can import it.
// `tableReducer` and `game/` import nothing from it: the table stamps a setting onto the action.

export type SettingGroup = 'search' | 'start' | 'practice' | 'privacy';

// The groups of the page `/settings`, in its order, with their headings.
export const SETTING_GROUPS: readonly { id: SettingGroup; label: string }[] = [
  { id: 'search', label: 'Search' },
  { id: 'start', label: 'Start page' },
  { id: 'practice', label: 'Practice table' },
  { id: 'privacy', label: 'Privacy' },
];

export type SearchViewMode = 'image' | 'list';

// The start page a visitor chose on the splash of `/` (#1406); `startPage.ts` holds its rules.
export type StartPage = 'search' | 'decks' | 'practice';

export const START_PAGES: readonly StartPage[] = ['search', 'decks', 'practice'];

export function isStartPage(value: unknown): value is StartPage {
  return typeof value === 'string' && (START_PAGES as readonly string[]).includes(value);
}

export interface SettingValues {
  searchView: SearchViewMode;
  startPage: StartPage | null;
  // Null while the visitor has not answered the consent banner.
  analyticsConsent: boolean | null;
  resolveEvents: boolean;
  checkRules: boolean;
  pileCarousel: boolean;
  leanIn: boolean;
}

export type SettingId = keyof SettingValues;

// The settings whose value is a plain on or off.
export type BooleanSettingId = { [Id in SettingId]: SettingValues[Id] extends boolean ? Id : never }[SettingId];

export interface SettingEntry<T> {
  id: SettingId;
  key: string;
  defaultValue: T;
  isValid: (value: unknown) => value is T;
  // The stored string to a value; it may throw, which reads as the default.
  decode: (raw: string) => unknown;
  // The value to its stored string, or null to remove the key.
  encode: (value: T) => string | null;
  label: string;
  group: SettingGroup;
  // The test id of the setting's control in the game menu's Settings & help.
  testId?: string;
  enabledWhen?: BooleanSettingId;
  options?: readonly SettingOption<T>[];
}

export interface SettingOption<T> {
  value: T;
  label: string;
}

const decodeJson = (raw: string): unknown => JSON.parse(raw);
const encodeJson = (value: unknown): string => JSON.stringify(value);
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

function practiceToggle(
  id: BooleanSettingId,
  key: string,
  label: string,
  defaultValue: boolean,
  testId: string,
  enabledWhen?: BooleanSettingId,
): SettingEntry<boolean> {
  return {
    id,
    key,
    defaultValue,
    isValid: isBoolean,
    decode: decodeJson,
    encode: encodeJson,
    label,
    group: 'practice',
    testId,
    enabledWhen,
  };
}

// The order of the practice entries is the order of the toggles in Settings & help.
export const SETTINGS: { readonly [Id in SettingId]: SettingEntry<SettingValues[Id]> } = {
  // The view of the search results, shared by `/` and `/decks`. The v2 key reset every user to the
  // list once (#1453): the old `search-view-mode` held the default that `useLocalStorage` wrote on
  // mount before #1456, not a choice, so it stays unread.
  searchView: {
    id: 'searchView',
    key: 'search-view-mode-v2',
    defaultValue: 'list',
    isValid: (value): value is SearchViewMode => value === 'list' || value === 'image',
    decode: decodeJson,
    encode: encodeJson,
    label: 'Search results',
    group: 'search',
    options: [
      { value: 'list', label: 'List' },
      { value: 'image', label: 'Images' },
    ],
  },
  startPage: {
    id: 'startPage',
    key: 'startPage',
    defaultValue: null,
    isValid: (value): value is StartPage | null => value === null || isStartPage(value),
    decode: (raw) => raw,
    encode: (page) => page,
    label: 'Start page',
    group: 'start',
    // None shows the splash of `/`.
    options: [
      { value: null, label: 'None' },
      { value: 'search', label: 'Search' },
      { value: 'decks', label: 'Deck builder' },
      { value: 'practice', label: 'Practice' },
    ],
  },
  analyticsConsent: {
    id: 'analyticsConsent',
    key: 'analytics_consent',
    defaultValue: null,
    isValid: (value): value is boolean | null => value === null || isBoolean(value),
    decode: (raw) => (raw === 'true' ? true : raw === 'false' ? false : raw),
    encode: (consent) => (consent === null ? null : String(consent)),
    label: 'Analytics',
    group: 'privacy',
    // No option gives "not answered": only the reset of the group does, and it never turns analytics on.
    options: [
      { value: true, label: 'Accept' },
      { value: false, label: 'Decline' },
    ],
  },
  // Whether a played event that resolves goes to the resolving zone (#1727).
  resolveEvents: practiceToggle(
    'resolveEvents',
    'practice-resolve-events',
    'Resolve events automatically',
    false,
    'game-menu-resolve-events',
  ),
  // Whether a play or a placement checks uniqueness and the limits per mission and per ship (#1821).
  checkRules: practiceToggle('checkRules', 'practice-check-rules', 'Check uniqueness and limits', false, 'game-menu-check-rules'),
  // A dilemma's choice, a crew, an away team and a resolution's choices open in the carousel in place
  // of the grid (#1899), on by default (#2061). The draw deck, the dilemma pile and the discard pile
  // always open `PileCarousel`.
  pileCarousel: practiceToggle('pileCarousel', 'practice-pile-carousel', 'Choose cards in a carousel', true, 'game-menu-pile-carousel'),
  // The camera over the table (#2246). The leaned table opens the crews, the away teams and a
  // dilemma's choice in the carousel, so the lean needs the carousel (#2250).
  leanIn: practiceToggle('leanIn', 'practice-lean-in', 'Lean in on a mission', false, 'game-menu-lean-in', 'pileCarousel'),
};

export const SETTING_IDS = Object.keys(SETTINGS) as SettingId[];

/** The entries of `group`, in the order of `SETTINGS`. */
export function settingsInGroup(group: SettingGroup): SettingEntry<unknown>[] {
  return SETTING_IDS.map((id) => SETTINGS[id] as SettingEntry<unknown>).filter((entry) => entry.group === group);
}

// Every practice setting is a toggle.
export const PRACTICE_SETTING_IDS = settingsInGroup('practice').map((entry) => entry.id as BooleanSettingId);

/** Whether the setting `enabledWhen` names is on, or true when it names none. */
export function settingEnabled(id: SettingId, values: Partial<SettingValues>): boolean {
  const condition = SETTINGS[id].enabledWhen;
  return !condition || values[condition] === true;
}

/** Whether a toggle is on and in effect: stored on, and enabled. */
export function settingInEffect(id: BooleanSettingId, values: Partial<SettingValues>): boolean {
  return values[id] === true && settingEnabled(id, values);
}

/** The stored value of `id`, or its default; outside React, where no reader re-renders. */
export function readSetting<Id extends SettingId>(id: Id): SettingValues[Id] {
  const entry = SETTINGS[id] as SettingEntry<SettingValues[Id]>;
  try {
    const raw = localStorage.getItem(entry.key);
    if (!raw) return entry.defaultValue;
    const value = entry.decode(raw);
    return entry.isValid(value) ? value : entry.defaultValue;
  } catch {
    // Bad stored JSON, or a browser that blocks localStorage.
    return entry.defaultValue;
  }
}

/** Stores `value` outside React; a `useSetting` reader of this tab sees it on its next render. */
export function writeSetting<Id extends SettingId>(id: Id, value: SettingValues[Id]): void {
  const entry = SETTINGS[id] as SettingEntry<SettingValues[Id]>;
  try {
    const raw = entry.encode(value);
    if (raw === null) localStorage.removeItem(entry.key);
    else localStorage.setItem(entry.key, raw);
  } catch {
    // A browser that blocks localStorage remembers nothing.
  }
}
