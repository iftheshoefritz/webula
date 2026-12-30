import useSetting from './useSetting';
import { SETTINGS } from '../lib/settings';

export type { SearchViewMode } from '../lib/settings';

export const SEARCH_VIEW_MODE_KEY = SETTINGS.searchView.key;

/** The view of the search results, shared by `/` and `/decks`: the text list unless chosen otherwise. */
export default function useSearchViewMode() {
  return useSetting('searchView');
}
