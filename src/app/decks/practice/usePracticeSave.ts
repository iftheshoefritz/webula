import { useRef, useEffect } from 'react';
import { DeckList } from '../../../types';
import { fromSavedGame, toSavedGame, toSavedHistory } from './savedGame';
import { savedHistoryKey, writeSavedHistory } from './gameHistory';
import { seedInstanceIds, initialTableState, TableState } from './tableReducer';
import { isBrowserOnline } from './useOnline';
import { isDeckEmpty } from '../deckBuilderUtils';
import type { Dispatch, SetStateAction } from 'react';
import type { GameAction, GameState } from './game/state';
import type { PracticeFixture } from './practiceFixtures';
import type { DeckLoad } from './useDeckLoad';

// The localStorage key of the saved practice game (#976). A fixture route keeps its game under
// its own key, so a fixture visit never overwrites the player's game.
const PRACTICE_GAME_KEY = 'practiceGame';
export const practiceGameKey = (fixture: string | null) => (fixture ? `${PRACTICE_GAME_KEY}:fixture=${fixture}` : PRACTICE_GAME_KEY);

// Drops the game saved under `gameKey` and its histories, so the next visit of the table deals again (#1407).
// It throws as `localStorage` does; the caller catches.
export function dropSavedGame(gameKey: string) {
  localStorage.removeItem(gameKey);
  localStorage.removeItem(savedHistoryKey(gameKey));
}

// The save of the practice game (#2223): the restore of the saved game on the first run, the deal when there is
// none, and the write of the game, its log and its histories after every change. It holds page state and calls
// the game model; the deck it deals and saves is `useDeckLoad`'s.
export interface PracticeSaveArgs {
  practiceFixture: PracticeFixture | null;
  gameKey: string;
  isReset: boolean;
  loading: boolean;
  publicData: any[];
  data: any[];
  game: GameState;
  table: TableState;
  dispatch: (action: GameAction) => void;
  setDeckEmpty: Dispatch<SetStateAction<boolean | null>>;
  deckLoad: DeckLoad;
}

export function usePracticeSave({
  practiceFixture,
  gameKey,
  isReset,
  loading,
  publicData,
  data,
  game,
  table,
  dispatch,
  setDeckEmpty,
  deckLoad,
}: PracticeSaveArgs) {
  const isFixture = practiceFixture !== null;
  const {
    loadedDeck,
    setLoadedDeck,
    setBotGame,
    setBotPile,
    plainDeck,
    setPlainDeck,
    dealtDeck,
    setDealtDeck,
    driveFileId,
    setDriveFileId,
    dilemmaDriveFileId,
    setDilemmaDriveFileId,
    driveFileName,
    setDriveFileName,
    saveReadyRef,
    setDealtOffline,
    initDeck,
  } = deckLoad;
  // Set once a saved game is restored, so the later `data` load does not deal over it.
  const restoredRef = useRef(false);
  // How many undo steps the last write of the history kept after a full quota (#1401), so the next
  // write does not start with one that fails.
  const historyLimitRef = useRef(Infinity);

  // Restores the game saved under `gameKey` (#976). Returns false when there is none, or
  // when `fromSavedGame` drops it, for example after an edit of the deck in the deck builder.
  // A fixture save is compared with the fixture deck, so it needs `data`.
  const restoreSavedGame = (): boolean => {
    try {
      if (isFixture && (loading || data.length === 0)) return false;
      const raw = localStorage.getItem(gameKey);
      if (!raw) return false;
      let currentDeck: DeckList;
      if (isFixture) {
        currentDeck = practiceFixture.deck(data);
      } else {
        const currentRaw = localStorage.getItem('currentDeck');
        currentDeck = currentRaw ? JSON.parse(currentRaw) : {};
      }
      const restored = fromSavedGame(raw, currentDeck, localStorage.getItem(savedHistoryKey(gameKey)));
      if (!restored) return false;
      seedInstanceIds(restored.maxInstanceId);
      dispatch({ type: 'restore', state: restored.table, log: restored.log, undo: restored.undo, redo: restored.redo });
      setDealtDeck(restored.dealtDeck);
      setBotGame(restored.table.opponent === 'bot');
      setBotPile(restored.table.botPile);
      setPlainDeck(restored.table.opponent === 'bot' ? (restored.plainDeck ?? null) : null);
      setDealtOffline(!isBrowserOnline());
      setDeckEmpty(isDeckEmpty(restored.dealtDeck));
      if (restored.source === 'drive') {
        setLoadedDeck(restored.dealtDeck);
        setDriveFileId(restored.driveFileId);
        setDilemmaDriveFileId(restored.dilemmaDriveFileId);
        setDriveFileName(restored.driveFileName);
      }
      saveReadyRef.current = true;
      return true;
    } catch {
      return false;
    }
  };

  // The first run restores the saved game when there is one (#976), and a restored game is never
  // dealt over by the later run that `data` starts. A fixture route restores only once `data` is
  // there. `?reset=1` skips the restore. It runs on the public cards alone: the playtest cards that
  // join later (#1615) never deal a game in progress again, and no fixture holds one.
  useEffect(() => {
    if (restoredRef.current) return;
    if (!isReset && !saveReadyRef.current && restoreSavedGame()) {
      restoredRef.current = true;
      return;
    }
    initDeck();
  }, [publicData]);

  // Writes the game and its log (#1400) after every change of the table (#976), and then the undo and
  // redo histories under a key of their own (#1401). A failed write (quota, private browsing) is
  // ignored, so play goes on, and a full quota trims the history, never the table save. The first deal or restore sets `saveReadyRef` in the
  // same commit as its dispatch, so this effect still sees the empty `initialTableState` there,
  // and that table must not overwrite the save (#1005). The write waits for the next render.
  useEffect(() => {
    if (!saveReadyRef.current || table === initialTableState) return;
    try {
      const save = loadedDeck
        ? toSavedGame(table, dealtDeck, 'drive', driveFileId, dilemmaDriveFileId, game.log, driveFileName, plainDeck)
        : toSavedGame(table, dealtDeck, 'builder', undefined, undefined, game.log);
      localStorage.setItem(gameKey, JSON.stringify(save));
    } catch {
      // keep playing without a save
      return;
    }
    const historyKey = savedHistoryKey(gameKey);
    historyLimitRef.current = writeSavedHistory(
      game,
      (keepUndo, keepRedo) => toSavedHistory(game, dealtDeck, keepUndo, keepRedo),
      (json) => localStorage.setItem(historyKey, json),
      () => localStorage.removeItem(historyKey),
      historyLimitRef.current,
    );
  }, [table, game, dealtDeck, loadedDeck, driveFileId, dilemmaDriveFileId, driveFileName, plainDeck, gameKey, saveReadyRef]);
}
