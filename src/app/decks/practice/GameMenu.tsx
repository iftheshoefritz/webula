import { useState } from 'react';
import { useEscapeLayer } from './useEscapeLayer';
import { DeckList } from '../../../types';
import PlaytestSignInHint from '../../../components/PlaytestSignInHint';
import type { BotPileInfo } from '../../../lib/dilemmaBot/botPiles';
import { LAYER_MENU_BUTTON, LAYER_MENU_BUTTON_OPEN, LAYER_MENU_SPLASH } from '../../../lib/layers';
import { useOfflineDecks, type OfflineDeck } from './offlineDecks';
import { OfflineMenuView, offlineItemLabel, settingsItemLabel } from './OfflineMenuView';
import { turnCounters } from './game/record/facts';
import { SAFE_INSET_CSS, safeAreaMargins } from './useSafeAreaInsets';
import { useFullscreen } from './useFullscreen';
import type { ServiceWorkerUpdate } from './useServiceWorker';
import { FullscreenIcon, GameLogIcon, MenuIcon, RedoIcon, UndoIcon } from './practiceIcons';
import { CONTROLS_COLUMN_WIDTH } from './TurnScoreColumn';

// A home for the controls that act on the whole game rather than one zone (#722): Reset, and
// Load deck (#780), which opens the Drive picker. Reset throws away the current game, so it
// confirms first via `window.confirm`, the same confirm-before-destroy pattern
// the deck builder's Drive picker (`DrivePickerModal`) already uses for a delete elsewhere in the app, rather than a custom dialog
// built just for this one destructive action. Settings & help (#1437) opens a sub-view of the
// splash in place of the item list, with Controls and Offline, and Offline (#1052, #1087) opens a
// sub-view of its own, `OfflineMenuView`. Escape and Back each go up one level: Offline, then
// Settings & help, then the item list, and Escape in the item list closes the splash.
//
// The rule for a new item (#1437): the top level holds Continue, the items a player uses during or
// between games (the deck and the game itself), and one entry, Settings & help, for everything
// else. A new item goes into Settings & help unless the player needs it in most sessions. In
// landscape the top level is a grid of two columns (#1087), so the menu fits the about 320-340 px
// a phone's browser bars leave, and every row of it is full: Continue and Settings & help span
// both columns, and the other items come in pairs, with the items that throw the game away last
// (Edit current deck and Reset). In portrait the one column keeps the same order. A sub-view opens
// in place of the item list and ends with Back. The bot game line and the update prompt show on
// the top level only.
//
// The menu opens on every load of the table (#781), so a new player sees it. It is a splash
// screen over the whole page (#896): it covers the table, so a press on the table no longer
// closes it. Continue (or Escape) closes it and shows the table. The menu button stays above the
// splash, so the player can open the splash again during a game.
//
// The splash sits above everything the table draws: the pile count badges, the open hand and the
// card list panel. At `z-40` the badges drew over the splash and took presses through it. The menu
// button rises above the splash only while it is open, so a closed menu's button stays under a
// card list panel as before. `src/lib/layers.ts` holds the order of every layer (#897).
//
// The fullscreen button (#921) sits under the menu button, in the same corner, so it adds no width
// to the bottom row. It puts the game layer into fullscreen, so every overlay above, which portals
// into the game layer, still shows. Where the browser has no Fullscreen API for a `<div>`, such as
// iPhone Safari, it shows how to add the app to the home screen instead (#1127), and it is hidden
// in an app already added to the home screen that has no Fullscreen API either.
//
// The undo button (#1194) sits under those two. It takes back the player action of the last log
// entry, and its label names that entry. It is disabled while the log is empty.
//
// The game log button (#1399) sits under the undo button, in a row of its own. It opens the game
// log, and closes the splash first if the splash is open. It was an item of the splash before.
//
// In fullscreen on an iPad the browser draws its own close X and shrink button over the top-left
// corner, so the column moves down below them, all four buttons together (#1207). Everywhere else
// it stays at `top-2`, in and out of fullscreen.
const SPLASH_ITEM_CLASS =
  'block w-full rounded-md border border-white/10 bg-bg-secondary px-6 py-2.5 text-center text-base text-text-secondary hover:bg-white/[0.1] hover:text-text-primary';

export function GameMenu({
  open,
  onToggle,
  onClose,
  onReset,
  onLoadDeck,
  onEditDeck,
  editDeckDisabled,
  onDecklist,
  onGameLog,
  onControls,
  onHomeScreenHelp,
  fullscreen,
  deck,
  deckName,
  deckDriveFileId,
  onEditOfflineDeck,
  offline,
  update,
  undoLabel,
  onUndo,
  redoLabel,
  onRedo,
  undoRedoRow,
  turnScoreColumn,
  turnCounters,
  onToggleTurnCounters,
  cardText,
  onToggleCardText,
  resolveEvents,
  onToggleResolveEvents,
  checkRules,
  onToggleCheckRules,
  pileCarousel,
  onTogglePileCarousel,
  leanIn,
  onToggleLeanIn,
  botGame,
  botPile,
  plainDeck,
  botPileName,
  touch,
}: {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onReset: () => void;
  onLoadDeck: () => void;
  onEditDeck: () => void;
  // Offline the deck builder does not load, so Edit current deck is disabled (#1407).
  editDeckDisabled: boolean;
  onDecklist: () => void;
  onGameLog: () => void;
  onControls: () => void;
  onHomeScreenHelp: () => void;
  fullscreen: ReturnType<typeof useFullscreen>;
  deck: DeckList;
  deckName: string;
  // The Drive file that stands for the dealt deck, kept by Make available offline (#2276).
  deckDriveFileId?: string;
  // The Edit action of an offline deck's row (#2276); absent offline, where the builder's Save of the
  // record is not built yet (#2277).
  onEditOfflineDeck?: (record: OfflineDeck) => void;
  offline: ReturnType<typeof useOfflineDecks>;
  update: ServiceWorkerUpdate;
  // "Undo: <the last entry>", or null while the log is empty.
  undoLabel: string | null;
  onUndo: () => void;
  // "Redo: <the entry it does again>", or null while nothing is undone (#1403).
  redoLabel: string | null;
  onRedo: () => void;
  // Redo beside undo, in one row, on the full touch table, so the turn and score column below keeps
  // its place (#1403). Elsewhere redo sits under undo: the attempt layout keeps only
  // `MENU_BUTTON_GUTTER` left of the table, where a row of two would cover the first mission, and the
  // desktop keeps the look of #1403, with the turn and score column below five buttons (#1451).
  undoRedoRow: boolean;
  // The turn and score column shows below the corner buttons, on the full table of either device
  // (#1451): the corner column then takes its width, so both share one centre line (#1447).
  turnScoreColumn: boolean;
  // The counter of the turn's counters (#1607), a setting of the device, off by default.
  turnCounters: boolean;
  onToggleTurnCounters: () => void;
  // "Apply card text to attributes" (#1668), a setting of the device, off by default: the range and
  // span models of the moves.
  cardText: boolean;
  onToggleCardText: () => void;
  // The setting "Resolve events in a panel" (#1727).
  resolveEvents: boolean;
  onToggleResolveEvents: () => void;
  // The setting "Check uniqueness and limits" (#1821).
  checkRules: boolean;
  onToggleCheckRules: () => void;
  // The setting "Choose cards in a carousel" (#1899): a crew, an away team and a choice open in the carousel.
  // The draw deck, the dilemma pile and the discard pile open it whatever the setting (#2061).
  pileCarousel: boolean;
  onTogglePileCarousel: () => void;
  // The setting "Lean in on a mission" (#2246), the camera over the table.
  leanIn?: boolean;
  onToggleLeanIn?: () => void;
  // A game against the dilemma bot (#1289), and the name of the bot's pile (#1520).
  botGame: boolean;
  // The bot game's pile, absent for the Chula pile: Make available offline keeps it (#2119).
  botPile?: BotPileInfo;
  // The dealt deck with the deck's own dilemmas in a bot game, null when the page does not know
  // them: Make available offline keeps it, so the record offers a plain game too (#2120).
  plainDeck: DeckList | null;
  botPileName: string;
  // The touch layout, whose corner buttons take the round look of the iPadOS close button (#1394).
  touch: boolean;
}) {
  const [view, setView] = useState<'items' | 'settings' | 'offline'>('items');
  // On the desktop full table every corner button takes the size of the next-turn button below it,
  // the full width of the column and `h-7` (#1497), so the column has one width; `controlsColumnTop`
  // counts them at `DESKTOP_CORNER_BUTTON`. Touch keeps the round 24 px buttons, and the attempt
  // layout, with only `MENU_BUTTON_GUTTER` left of the attempt body, the small icons.
  const wideButtons = !touch && turnScoreColumn;
  const cornerButton = touch ? 'btn-system w-6 h-6 text-xs' : wideButtons ? 'btn-icon w-full h-7' : 'btn-icon btn-icon-sm';
  // The splash opens on the item list every time: the view goes back to the list when it closes,
  // adjusted during render on the change of `open`.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) setView('items');
  }

  useEscapeLayer(() => {
    if (view === 'offline') setView('settings');
    else if (view === 'settings') setView('items');
    else onClose();
  }, open);

  return (
    <>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Game menu"
          data-testid="game-menu-splash"
          className={`fixed inset-0 ${LAYER_MENU_SPLASH} flex flex-col items-center justify-center bg-[#131713]/95 px-8`}
          // Clear of the safe-area insets (#1384): the backdrop stays full-bleed, the items move in.
          style={{
            paddingTop: SAFE_INSET_CSS.top,
            paddingRight: `calc(2rem + ${SAFE_INSET_CSS.right})`,
            paddingBottom: SAFE_INSET_CSS.bottom,
            paddingLeft: `calc(2rem + ${SAFE_INSET_CSS.left})`,
          }}
        >
          {view === 'offline' ? (
            <div className="flex max-h-full w-full max-w-[16rem] flex-col gap-2 overflow-y-auto landscape:max-w-[24rem]">
              <OfflineMenuView
                deck={deck}
                deckName={deckName}
                driveFileId={deckDriveFileId}
                onEdit={onEditOfflineDeck}
                botGame={botGame ? { opponent: 'bot', botPile, plainDeck } : undefined}
                offline={offline}
                itemClassName={SPLASH_ITEM_CLASS}
                onBack={() => setView('settings')}
              />
            </div>
          ) : view === 'settings' ? (
            <div data-testid="game-menu-settings" className="flex max-h-full w-full max-w-[16rem] flex-col gap-2 overflow-y-auto">
              <button type="button" onClick={onControls} className={SPLASH_ITEM_CLASS}>
                Controls
              </button>
              <button
                type="button"
                onClick={onToggleTurnCounters}
                aria-pressed={turnCounters}
                data-testid="game-menu-turn-counters"
                className={SPLASH_ITEM_CLASS}
              >
                Counters: {turnCounters ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={onToggleCardText}
                aria-pressed={cardText}
                data-testid="game-menu-card-text-attributes"
                className={SPLASH_ITEM_CLASS}
              >
                Apply card text to attributes: {cardText ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={onToggleResolveEvents}
                aria-pressed={resolveEvents}
                data-testid="game-menu-resolve-events"
                className={SPLASH_ITEM_CLASS}
              >
                Resolve events in a panel: {resolveEvents ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={onToggleCheckRules}
                aria-pressed={checkRules}
                data-testid="game-menu-check-rules"
                className={SPLASH_ITEM_CLASS}
              >
                Check uniqueness and limits: {checkRules ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={onTogglePileCarousel}
                aria-pressed={pileCarousel}
                data-testid="game-menu-pile-carousel"
                className={SPLASH_ITEM_CLASS}
              >
                Choose cards in a carousel: {pileCarousel ? 'On' : 'Off'}
              </button>
              {/* #2250: the leaned table opens the crews, the away teams and a dilemma's choice in the
                  carousel, so the lean needs the carousel. Off while the carousel is off; the stored
                  setting stays, so turning the carousel back on restores it. */}
              <button
                type="button"
                onClick={onToggleLeanIn}
                disabled={!pileCarousel}
                aria-pressed={!!leanIn && pileCarousel}
                data-testid="game-menu-lean-in"
                className={`${SPLASH_ITEM_CLASS} disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                Lean in on a mission: {leanIn && pileCarousel ? 'On' : 'Off'}
                {!pileCarousel && (
                  <span data-testid="game-menu-lean-in-note" className="block text-xs font-normal">
                    Needs Choose cards in a carousel
                  </span>
                )}
              </button>
              <button type="button" onClick={() => setView('offline')} className={SPLASH_ITEM_CLASS}>
                {offlineItemLabel(offline.progress)}
              </button>
              <button type="button" onClick={() => setView('items')} className={SPLASH_ITEM_CLASS}>
                Back
              </button>
            </div>
          ) : (
            <div className="grid w-full max-w-[16rem] grid-cols-1 gap-2 landscape:max-w-[28rem] landscape:grid-cols-2">
              {botGame && (
                <p data-testid="game-menu-bot-game" className="text-center text-sm text-text-secondary landscape:col-span-2">
                  {deckName} vs the bot ({botPileName})
                </p>
              )}
              {update.updateReady && (
                <div
                  role="status"
                  data-testid="update-prompt"
                  className="flex items-center gap-2 rounded-md border border-accent/50 bg-bg-secondary px-3 py-2 text-sm text-text-primary landscape:col-span-2"
                >
                  <span className="flex-1">A new version of Webula is available</span>
                  <button
                    type="button"
                    onClick={update.reload}
                    disabled={update.reloading}
                    className="btn-primary inline-flex items-center gap-1.5 disabled:cursor-wait disabled:opacity-70"
                  >
                    {update.reloading ? (
                      <>
                        <span
                          aria-hidden="true"
                          data-testid="update-reload-spinner"
                          className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
                        />
                        Reloading…
                      </>
                    ) : (
                      'Reload'
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={update.dismiss}
                    disabled={update.reloading}
                    className="rounded-md px-2 py-1.5 text-sm text-text-secondary hover:text-text-primary disabled:cursor-wait disabled:opacity-50"
                  >
                    Dismiss
                  </button>
                </div>
              )}
              {/* A playtester's device, signed out (#1660). */}
              <PlaytestSignInHint className="justify-center rounded-md border border-amber-700 bg-amber-900/60 px-3 py-2 text-center text-sm text-amber-100 landscape:col-span-2" />
              <button type="button" onClick={onClose} className={`${SPLASH_ITEM_CLASS} landscape:col-span-2`}>
                Continue
              </button>
              <button type="button" onClick={onDecklist} className={SPLASH_ITEM_CLASS}>
                Decklist
              </button>
              <button type="button" onClick={onLoadDeck} className={SPLASH_ITEM_CLASS}>
                Load deck
              </button>
              <button
                type="button"
                onClick={onEditDeck}
                disabled={editDeckDisabled}
                data-testid="game-menu-edit-deck"
                className={`${SPLASH_ITEM_CLASS} disabled:cursor-not-allowed disabled:opacity-40`}
              >
                Edit current deck
              </button>
              <button type="button" onClick={onReset} className={SPLASH_ITEM_CLASS}>
                Reset
              </button>
              <button
                type="button"
                onClick={() => setView('settings')}
                data-testid="game-menu-settings-item"
                className={`${SPLASH_ITEM_CLASS} landscape:col-span-2`}
              >
                {settingsItemLabel(offline.progress)}
              </button>
            </div>
          )}
        </div>
      )}
      <div
        data-testid="corner-buttons"
        className={`absolute ${
          fullscreen.isFullscreen && fullscreen.systemControlsInset ? 'top-14' : 'top-2'
        } left-2 flex flex-col items-center gap-1 ${
          turnScoreColumn ? 'pointer-events-none *:pointer-events-auto' : ''
        } ${open ? LAYER_MENU_BUTTON_OPEN : LAYER_MENU_BUTTON}`}
        // On the full table the column is as wide as the turn and score column below it, and
        // `items-center` centres every button and the undo and redo row on the centre line of that
        // column (#1447, #1451); its empty sides take no taps. On a desktop the buttons fill that
        // width, as the next-turn button does (#1497). In the attempt layout it is as wide as its
        // widest child.
        // Below the top safe-area inset and right of the left one (#1384), on top of `top-14`.
        style={{
          ...(turnScoreColumn ? { width: CONTROLS_COLUMN_WIDTH } : {}),
          ...safeAreaMargins('top', 'left'),
        }}
      >
        <button
          type="button"
          onClick={onToggle}
          aria-label="Game menu"
          aria-expanded={open}
          aria-describedby={update.updateReady ? 'update-dot' : undefined}
          className={`${cornerButton} relative`}
        >
          <MenuIcon />
          {/* A new build has taken control (#1104): the prompt waits in the menu, so it never covers the table. */}
          {update.updateReady && (
            <span
              id="update-dot"
              data-testid="update-dot"
              className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-accent-light ring-2 ring-[#131713]"
            >
              <span className="sr-only">A new version is available</span>
            </span>
          )}
        </button>
        {/* In fullscreen on iPadOS the system's close X exits, so the table shows no second control (#1394). */}
        {fullscreen.mode !== 'none' && !fullscreen.systemExitControl && (
          <button
            type="button"
            onClick={fullscreen.mode === 'fullscreen' ? fullscreen.toggle : onHomeScreenHelp}
            aria-label={
              fullscreen.mode === 'homeScreen'
                ? 'How to add to the home screen'
                : fullscreen.isFullscreen
                  ? 'Exit fullscreen'
                  : 'Enter fullscreen'
            }
            aria-pressed={fullscreen.mode === 'fullscreen' ? fullscreen.isFullscreen : undefined}
            data-testid="fullscreen-button"
            className={cornerButton}
          >
            <FullscreenIcon exit={fullscreen.isFullscreen} />
          </button>
        )}
        <div data-testid="undo-redo" className={`flex gap-1 ${undoRedoRow ? 'flex-row' : 'flex-col'} ${wideButtons ? 'self-stretch' : ''}`}>
          <button
            type="button"
            onClick={onUndo}
            disabled={!undoLabel}
            aria-label={undoLabel ?? 'Undo'}
            title={undoLabel ?? 'Nothing to undo'}
            data-testid="undo-button"
            className={`${cornerButton} disabled:cursor-default disabled:opacity-40`}
          >
            <UndoIcon />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!redoLabel}
            aria-label={redoLabel ?? 'Redo'}
            title={redoLabel ?? 'Nothing to redo'}
            data-testid="redo-button"
            className={`${cornerButton} disabled:cursor-default disabled:opacity-40`}
          >
            <RedoIcon />
          </button>
        </div>
        <button
          type="button"
          onClick={onGameLog}
          aria-label="Game log"
          title="Game log"
          data-testid="game-log-button"
          className={cornerButton}
        >
          <GameLogIcon />
        </button>
      </div>
    </>
  );
}
