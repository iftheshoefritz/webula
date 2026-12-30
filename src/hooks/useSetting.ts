import useLocalStorage from './useLocalStorage';
import { SETTINGS, type SettingEntry, type SettingId, type SettingValues } from '../lib/settings';

/** A setting of `src/lib/settings.ts`, read and written in its stored form; the server snapshot is its default. */
export default function useSetting<Id extends SettingId>(id: Id) {
  const entry = SETTINGS[id] as SettingEntry<SettingValues[Id]>;
  return useLocalStorage<SettingValues[Id]>(entry.key, entry.defaultValue, entry);
}
