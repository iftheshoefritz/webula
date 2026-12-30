import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import posthog from 'posthog-js';
import useLocalStorage, { useHydrated } from './useLocalStorage';
import {
  aboveMinimumCount,
  belowMaximumCount,
  brokenMissionRules,
  MAX_COPIES_PER_TITLE,
  deckFromTsv,
  deckFromTsvWithMissing,
  decrementedRow,
  findExistingOrUseRow,
  incrementedRow,
  mergeDeckPiles,
  missingInPiles,
  printedTitleOf,
  titleCountFor,
  titlesOverLimit,
  withCurrentPiles,
} from '../app/decks/deckBuilderUtils';
import type { DeckPile } from '../app/decks/deckBuilderUtils';
import { CardDef, DeckList } from '../types';
import type { CardData } from '../lib/loadCards';
import { PRACTICE_DECK_TSV } from '../lib/practiceDeck';

interface UseDeckStateParams {
  data: CardData[];
  /** False while the card data is on its way (#2253): a deck resolved by name waits for it. */
  dataComplete?: boolean;
  isFixture: boolean;
  /** Called on every load that replaces the whole deck: a Drive file, a file upload, a shared deck. */
  onFullLoad?: () => void;
}

export function useDeckState({ data, dataComplete = true, isFixture, onFullLoad }: UseDeckStateParams) {
  const [localCurrentDeck, setLocalCurrentDeck] = useLocalStorage<DeckList>('currentDeck', {});
  const [fixtureCurrentDeck, setFixtureCurrentDeck] = useState<DeckList>({});
  // A deck saved before #837 holds the old pile values, so compute each pile again on load.
  const storedCurrentDeck = useMemo(() => withCurrentPiles(localCurrentDeck), [localCurrentDeck]);
  const currentDeck = isFixture ? fixtureCurrentDeck : storedCurrentDeck;
  const setCurrentDeck = isFixture ? setFixtureCurrentDeck : setLocalCurrentDeck;
  const [deckTitle, setDeckTitle] = useLocalStorage<string>('deckTitle', '');
  // Per-mission chosen OR branch index (0-based). Absent = all branches included (conservative default).
  const [missionBranchSelections, setMissionBranchSelections] = useLocalStorage<Record<string, number | null>>(
    'missionBranchSelections',
    {},
  );
  const [isDirty, setIsDirty] = useState(false);
  const isFirstRender = useRef(true);
  // The stored deck and title replace the defaults in the commit where `hydrated` turns true
  // (#1456). That switch is not a change of the user's.
  const hydrated = useHydrated();
  const hydratedAtLastCommit = useRef(hydrated);

  useEffect(() => {
    const justHydrated = hydrated && !hydratedAtLastCommit.current;
    hydratedAtLastCommit.current = hydrated;
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (justHydrated) return;
    setIsDirty(true);
  }, [currentDeck, deckTitle, hydrated]);

  // The fixture deck is built in render from the card data, once for each `data`. It can still be
  // edited through setCurrentDeck, and an edit lasts until `data` changes.
  const [fixtureDeckData, setFixtureDeckData] = useState<CardData[] | null>(null);
  if (isFixture && dataComplete && data.length > 0 && data !== fixtureDeckData) {
    setFixtureDeckData(data);
    setFixtureCurrentDeck(deckFromTsv(PRACTICE_DECK_TSV, data));
  }

  // The cards the last load dropped because the card data has none of that name (#1616), for the
  // warning. Every load sets it, so a clean load clears the warning of an older one.
  const [missingCards, setMissingCards] = useState(0);

  // Sets the state of a load and nothing more.
  const setLoadedDeck = (name: string, contents: string, piles?: DeckPile[]) => {
    const parsed = deckFromTsvWithMissing(contents, data);
    const incoming = parsed.deck;
    setMissingCards(missingInPiles(parsed, piles));
    const next = piles ? mergeDeckPiles(currentDeck, incoming, piles) : incoming;
    setCurrentDeck(next);
    if (name && !piles) {
      setDeckTitle(name.replace('.txt', ''));
      setMissionBranchSelections({});
    }
  };

  // A load the user starts before the card data is in, an upload or a picker load (#2253), waits for
  // it here and is parsed in render once it arrives. The old deck's source is cleared at once.
  const [deferredLoad, setDeferredLoad] = useState<{ name: string; contents: string; piles?: DeckPile[] } | null>(null);
  if (deferredLoad && dataComplete) {
    setDeferredLoad(null);
    setLoadedDeck(deferredLoad.name, deferredLoad.contents, deferredLoad.piles);
  }

  const handleFileLoad = (name: string, contents: string, piles?: DeckPile[]) => {
    posthog.capture('deckBuilder.handleFileLoad.start');
    if (dataComplete) setLoadedDeck(name, contents, piles);
    else setDeferredLoad({ name, contents, piles });
    if (!piles) onFullLoad?.();
    posthog.capture('deckBuilder.handleFileLoad.finish', { lines: Object.keys(currentDeck).length });
  };

  // A load that a render makes: a `?share=` deck or a `?driveFile=` deck once the card data is in.
  // It only sets state, so it neither reports nor calls onFullLoad; the caller clears the deck's
  // source itself. The report waits for the load to commit, in the effect below, so a render that
  // runs twice or is thrown away reports nothing extra.
  const [renderLoad, setRenderLoad] = useState<{ lines: number } | null>(null);
  const loadDeckInRender = (name: string, contents: string) => {
    setLoadedDeck(name, contents);
    setRenderLoad({ lines: Object.keys(currentDeck).length });
  };

  useEffect(() => {
    if (!renderLoad) return;
    posthog.capture('deckBuilder.handleFileLoad.start');
    posthog.capture('deckBuilder.handleFileLoad.finish', { lines: renderLoad.lines });
  }, [renderLoad]);

  // The title whose fourth copy the last add refused (#1972), for the notice.
  const [titleLimitNotice, setTitleLimitNotice] = useState<string | null>(null);

  // The titles over the limit, derived from the deck so that every load is flagged the same way and
  // the flag clears when the user removes copies (#1972). A deck over the limit still loads.
  const overLimitTitles = useMemo(() => titlesOverLimit(currentDeck, data), [currentDeck, data]);

  // The missions' own deck rules that the mission pile breaks (#3098), derived the same way.
  const brokenRules = useMemo(() => brokenMissionRules(currentDeck), [currentDeck]);

  const incrementIncluded = useCallback(
    (row: CardDef) => {
      if (!belowMaximumCount({ count: titleCountFor(currentDeck, row, data) }, MAX_COPIES_PER_TITLE)) {
        setTitleLimitNotice(printedTitleOf(row, data));
        return;
      }
      setTitleLimitNotice(null);
      const currentRow = findExistingOrUseRow(currentDeck, row);
      const newRow = incrementedRow(currentRow);
      setCurrentDeck((prevState) => ({
        ...prevState,
        [row.collectorsinfo]: {
          count: newRow.count,
          row: newRow,
        },
      }));
    },
    [currentDeck, setCurrentDeck, data],
  );

  const decrementIncluded = useCallback(
    (event: any, row: CardDef) => {
      event.preventDefault();
      if (aboveMinimumCount(currentDeck[row.collectorsinfo])) {
        const newRow = decrementedRow(currentDeck[row.collectorsinfo].row);
        setCurrentDeck((prevState) => ({
          ...prevState,
          [row.collectorsinfo]: {
            count: newRow.count,
            row: newRow,
          },
        }));
      }
    },
    [currentDeck, setCurrentDeck],
  );

  // deckFile is owned by useDriveSync, so clearDeck takes the Drive reset as a callback
  // rather than reaching into Drive state directly.
  const clearDeck = (resetDeckFile: () => void) => {
    const message = isDirty
      ? 'You have unsaved changes. This will start a new deck. Your saved decks are not affected. Are you sure?'
      : 'This will start a new deck. Your saved decks are not affected. Are you sure?';
    if (!window.confirm(message)) return;
    setCurrentDeck({});
    setDeckTitle('');
    resetDeckFile();
    setMissionBranchSelections({});
  };

  const clearDirty = () => setIsDirty(false);

  return {
    currentDeck,
    setCurrentDeck,
    deckTitle,
    setDeckTitle,
    missionBranchSelections,
    setMissionBranchSelections,
    isDirty,
    clearDirty,
    incrementIncluded,
    decrementIncluded,
    clearDeck,
    handleFileLoad,
    loadDeckInRender,
    missingCards,
    dismissMissingCards: () => setMissingCards(0),
    titleLimitNotice,
    dismissTitleLimitNotice: () => setTitleLimitNotice(null),
    overLimitTitles,
    brokenRules,
  };
}

export default useDeckState;
