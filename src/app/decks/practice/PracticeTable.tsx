'use client';

import React, {
  Fragment,
  Suspense,
  useEffect,
  useEffectEvent,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CollisionDetection,
  DndContext,
  DragEndEvent,
  DragMoveEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  useDndContext,
  useDraggable,
  useDroppable,
} from '@dnd-kit/core';
import { collisionDetection } from './collisionDetection';
import { PLAY_TARGET_ID, playTargetEligible, playTargetLine } from './playTargetRules';
import { costFactsOf } from './costFacts';
import { PlayTarget } from './PlayTarget';
import { recallRefused, removesItselfFromGame, resolvesOnPlay, resolvesThenCore } from '../../../lib/playCost';
import { useEscapeLayer } from './useEscapeLayer';
import { FaLayerGroup, FaMobileAlt, FaForward, FaTimes } from 'react-icons/fa';
import {
  cardPileFor,
  deckFromTsv,
  extractDrawDeck,
  extractDilemmas,
  extractMissions,
  isDeckEmpty,
  mergeDeckPiles,
  missingCardsMessage,
  missingCardsOf,
  missingInPiles,
  shuffleArray,
  withBackImageFiles,
} from '../deckBuilderUtils';
import { DeckList } from '../../../types';
import useDataFetching from '../../../hooks/useDataFetching';
import { usePlaytestCards, useWithPlaytestCards } from '../../../hooks/usePlaytestCards';
import PlaytestSignInHint from '../../../components/PlaytestSignInHint';
import { useCompleteData } from './useCompleteData';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import {
  PRACTICE_ATTRIBUTES_CORE,
  PRACTICE_ATTRIBUTES_TSV,
  PRACTICE_ATTRIBUTES_STORIL_TSV,
  PRACTICE_COMPLETION_TSV,
  PRACTICE_SET67_TSV,
  PRACTICE_KMTAR_HAND,
  PRACTICE_DISSIDENT_CORE,
  PRACTICE_DISSIDENT_DRAW_TOP,
  PRACTICE_DISSIDENT_HAND,
  PRACTICE_DISSIDENT_TSV,
  PRACTICE_ORDERS_CORE,
  PRACTICE_ORDERS_CORE_DILEMMA,
  PRACTICE_ORDERS_DISCARD,
  PRACTICE_ORDERS_CREW,
  PRACTICE_ORDERS_HAND,
  PRACTICE_ORDERS_CREW_LATE,
  PRACTICE_ORDERS_DRAW_TOP,
  PRACTICE_ORDERS_ON_SHIP_TSV,
  PRACTICE_ORDERS_TSV,
  PRACTICE_TRIGGERS_CORE,
  PRACTICE_TRIGGERS_CREW,
  PRACTICE_TRIGGERS_HAND,
  PRACTICE_ATTEMPT_TRIAL_TSV,
  PRACTICE_ATTEMPT_TRIAL_CORE,
  PRACTICE_ABOUT_TO_FAIL_TSV,
  PRACTICE_ABOUT_TO_FAIL_CREW,
  PRACTICE_ABOUT_TO_FAIL_DECK_TSV,
  PRACTICE_TRIGGERS_SHIP,
  PRACTICE_TRIGGERS_SHIP_SLOT,
  PRACTICE_TRIGGERS_TSV,
  PRACTICE_UNIQUE_DISCARDED,
  PRACTICE_UNIQUE_HAND,
  PRACTICE_UNIQUE_IN_PLAY,
  PRACTICE_UNIQUE_TSV,
  PRACTICE_DOWNLOADS_DRAW_TOP,
  PRACTICE_DOWNLOADS_HAND,
  PRACTICE_DOWNLOADS_TSV,
  PRACTICE_60S_CORE,
  PRACTICE_60S_DRAW_TOP,
  PRACTICE_60S_HAND,
  PRACTICE_60S_TSV,
  PRACTICE_PERMISSIONS_CORE,
  PRACTICE_PERMISSIONS_HAND,
  PRACTICE_PERMISSIONS_TSV,
  PRACTICE_RECALL_TSV,
  PRACTICE_KMTAR_TSV,
  PRACTICE_TAIN_HAND,
  PRACTICE_TAIN_TSV,
  PRACTICE_MISSIONS_HAND,
  PRACTICE_MISSIONS_TSV,
  PRACTICE_TURNSTART_TSV,
  PRACTICE_PLAYABLE_CREW,
  PRACTICE_PLAYABLE_DAMAGE_TSV,
  PRACTICE_PLAYABLE_HAND,
  PRACTICE_PLAYABLE_DAMAGED_SHIP,
  PRACTICE_PLAYABLE_ON_DAMAGED_SHIP,
  PRACTICE_PLAYABLE_ON_SHIP,
  PRACTICE_PLAYABLE_SHIP,
  PRACTICE_PLAYABLE_SHIP_SLOT,
  PRACTICE_PLAYABLE_TSV,
  PRACTICE_BOT_COSTS_TSV,
  PRACTICE_BOT_ORDERS_TSV,
  PRACTICE_BOT_ROADBLOCK_TSV,
  PRACTICE_BOT_SELECT_AGAIN_TSV,
  PRACTICE_BOT_DRILLS_TSV,
  PRACTICE_BOT_RESPONSES_TSV,
  BOT_RESPONSES_CREW,
  PRACTICE_BOT_REPLACE_TSV,
  BOT_REPLACE_CREW,
  BOT_REPLACE_DISCARD,
  PRACTICE_BOT_DAMAR_TSV,
  BOT_DAMAR_CREW,
  BOT_INTERRUPTS_CREW,
  PRACTICE_BOT_INTERRUPTS_TSV,
  SECURITY_DRILLS_TITLE,
  SELECT_AGAIN_FIXTURE_TITLE,
  PRACTICE_COSTS_CREW,
  PRACTICE_COSTS_TSV,
  PRACTICE_COSTS_CORE,
  PRACTICE_COSTS_LATE_HAND,
  RESOLVING_FIXTURE_EVENT,
  PRACTICE_DECK_TSV,
} from '../../../lib/practiceDeck';
import { chulaPileDeck } from '../../../lib/dilemmaBot/chulaPile';
import { CHULA_BOT_PILE_ID, CHULA_BOT_PILE_NAME, botPileDeckOf } from '../../../lib/dilemmaBot/botPiles';
import type { BotPileChoice, BotPileInfo } from '../../../lib/dilemmaBot/botPiles';
import { useBotPiles } from './useBotPiles';
import { collectorsKey } from '../../../lib/dilemmaBot/opponentPile';
import { cardDisplayName } from '../../../lib/cardCount';
import { cardTitleOf } from '../../../lib/cardTitle';
import { LAYER_LOAD_WARNING, LAYER_MENU_BUTTON, LAYER_MENU_BUTTON_OPEN, LAYER_MENU_SPLASH } from '../../../lib/layers';
import { PracticeDeckPicker } from './PracticeDeckPicker';
import type { MissionsAndDrawSource } from './PracticeDeckPicker';
import { usePracticeDrive } from './usePracticeDrive';
import { editDeckDestination, navigateTo } from './editCurrentDeck';
import { EDIT_DECK_HANDOFF_KEY } from '../../../hooks/useDriveSync';
import { botGameDeck, useOfflineDecks } from './offlineDecks';
import { OfflineMenuView, offlineItemLabel, settingsItemLabel } from './OfflineMenuView';
import { OfflineDeckList, OfflineDeckPicker } from './OfflineDeckPicker';
import { isBrowserOnline, useOnline } from './useOnline';
import type { OfflineBotPile, OfflineDeck } from './offlineDecks';
import {
  AttemptPhase,
  nextSegmentOf,
  HAND_LIMIT,
  TurnSegment,
  CardInstance,
  MissionPileName,
  MoveTarget,
  SCORE_MAX,
  SCORE_MIN,
  SCORE_STEP,
  ReorderZone,
  TableAction,
  TableState,
  TableZone,
  Zone,
  createCardInstances,
  findInstanceAnywhere,
  replacePickOptionsOf,
  selectAgainEventOf,
  initialTableState,
  seedInstanceIds,
  tableReducer,
  FIXTURE_SHIP_SLOT,
} from './tableReducer';
import { fromSavedGame, toSavedGame, toSavedHistory } from './savedGame';
import { savedHistoryKey, writeSavedHistory } from './gameHistory';
import CardHand from './CardHand';
import MissionRow, {
  DilemmaIcon,
  SHIP_ROW_GAP,
  missionIndexFromDropId,
  missionColumnHeight,
  missionHalfFromDropId,
  PlacedOnGroup,
  placedOnGroupOf,
  shipIdFromCrewDropId,
  shipRowLineHeight,
  shipsPerRow,
  underMissionHeadroom,
} from './MissionRow';
import CardPreview from './CardPreview';
import DecklistPanel from './DecklistPanel';
import GameLogPanel from './GameLogPanel';
import { CHARGE_CHIP_MS, ChargeChip, TurnCounterButton, TurnCountersList, type DeckDiscardHandlers, type UseHandlers } from './TurnCounters';
import { MissionSpendProvider, type MissionSpendOffer } from './MissionSpendContext';
import { MissionSpendPicker } from './MissionSpendPicker';
import { spendLabelOf, spendShortOf } from './missionSpends';
import { PersonnelChoicePanel } from './PersonnelChoicePanel';
import { isDownloadChoice } from '../../../lib/costModels/model';
import { DownloadChoicePanel } from './DownloadChoicePanel';
import { CompletionEffectPanel } from './CompletionEffectPanel';
import { completionBatch, completionEffectOf, flipActions } from './completionEffects';
import { downloadCopyOf, exchangeCandidatesOf, exchangeMatches, personnelCandidateGroups } from './personnelChoice';
import { nameableCardTitles, nameableDilemmaTitles } from './dilemmaTitles';
import { DilemmaNamePicker } from './DilemmaNamePicker';
import { NamedCardProvider, type NamedCards } from './NamedCardContext';
import useLocalStorage from '../../../hooks/useLocalStorage';
import { attemptWarningsOf } from './attemptRules';
import { ruleWarningText } from './playRules';
import { AttemptDialog } from './AttemptPanel';
import { useBotAttemptStart } from './useBotAttemptStart';
import AttemptLayout, { VIEW_FULL_TABLE_HOLD_ID } from './AttemptLayout';
import { missionIndexFromAttemptAwayTeamDropId, shipIdFromAttemptCrewDropId, type BotRowMarks } from './AttemptPersonnelRow';
import {
  AttemptMoveDestination,
  AttemptPanel,
  attemptDefaults,
  attemptMissionRulesOf,
  attemptMoveDestinations,
  attemptViewKey,
  canAttempt,
  fixtureAttempt,
  fixtureAttemptPlacedOn,
  fixtureAttemptStack,
  fixtureBotLabelAttempt,
  BOT_REVEAL_FIXTURES,
  attemptModifiersText,
  attemptDonePromptText,
  attemptDoneFailsWithStop,
  ATTEMPT_FAIL_CONFIRM,
  botLabelOf,
  botResolveOf,
} from './attempt';
import ControlsPanel from './ControlsPanel';
import HomeScreenHelp from './HomeScreenHelp';
import { commandsPersonnel, actionCharged, actionWarned, entryRuleWarnings, missionSpendOffersOf, ChargeTarget, costUseAvailable, entryCharges, GameAction, gameReducer, initialGameState, pendingDiscountsOf, resolvedRemoveFromGameAction, tableLimits, turnCharges, turnCounters, TurnCounters, withShuffleOrders, actionReveal, resolveStageOf, type EffectStepInput, type PendingPlayEffect, resolvingRecalled, pendingPlayEffectOf, downloadPlaceShipsOf, availableOrdersOf, pendingOrderOf, pendingTriggerOf, unchosenCandidatesOf, triggerUnstopCandidatesOf, botRedrawUseOf } from './gameLog';
import { logEntryText } from './gameLogText';
import { responseWindowOf } from './responseWindow';
import { aboutToFaceTriggersOf, botDrawWaiting, botStartSplits, dilemmaPreventionOf, endOfTurnOffered, pendingTriggersOf, sameTriggerTarget } from './triggers';
import { triggerUseNeedsPick, triggerUseStepOf, type TriggerUsePick } from './triggerUsePick';
import { TriggerOffers } from './TriggerOffers';
import { playConditionLine, playModelOf } from '../../../lib/playModels';
import { costNeedsPick, costOptionsOf, costPickCount, OrderCostPart, pickPartsOf } from '../../../lib/orderModels';
import { gainsSkill, replaceStepOf, windowOf } from '../../../lib/attemptAbilities';
import { chooseAffiliationOptions, chooseSkillCardOf, chooseSkillOptions, nameCardTitles, costCandidates, discardPileCards, destroyEventCandidates, OrderCard, orderCardsOf, orderCostCandidates, payableCostOptions, placeShipMissionsOf, removableDilemmasOf, removeDamageCandidates, removeDamageShipsOf, completedMissionSlots, revealedDilemmasOf, shipAboardOf, unstopCandidates, fromDiscardCandidates } from './orders';
import { discardableFromHand, downloadMost, downloadTakes, drawWanted, EffectStage, examineCount, examineTakeMax, examineTakeMin, examineTakes, handCount, pairedPickFits, stepOf, type NameCardOf, type NameCardStep } from '../../../lib/effectSteps';
import {
  CardHoldProvider,
  NO_CALLOUT_STYLE,
  PLACE_ON_HOLD_MS,
  PreviewSide,
  previewCardSelector,
  swallowClickOf,
  useCardHold,
} from './useCardHold';
import { NO_PLACE_ON_HOLD, PlaceOnHold, PlaceOnHoldProvider } from './PlaceOnHoldContext';
import { flatRowMaxOffset, flatRowWidths, pileCardSize, useElementHeight, useElementWidth } from './flatRowWidths';
import { useTableSensors } from './panelScrollSensor';
import CountBadge from './CountBadge';
import CardListPanel, { PanelLocation, RevealIcon, ShuffleIcon } from './CardListPanel';
import PileCarousel, { CarouselPile } from './PileCarousel';
import FlatCardRow, { targetIdFromOnDropId } from './FlatCardRow';
import { PILE_CARD_BORDER_STYLE, RemovedFromGameLabel, STOPPED_IMAGE_CLASSNAME, cardBorderStyle, SMALL_CARD_WIDTH, TableCardImage } from './TableCard';
import {
  DESKTOP_RESERVED_SHIP_ROWS,
  TOUCH_RESERVED_SHIP_ROWS,
  ATTEMPT_STACK_LABEL_HEIGHT,
  DESKTOP_FULL_TABLE_RESERVE,
  MENU_BUTTON_GUTTER,
  TOUCH_CONTROLS_COLUMN,
  computeBottomRowScale,
  desktopMissionSlotBudget,
  useAttemptLayout,
  useMissionScale,
  useShipRowCount,
  useTableScale,
  turnScoreColumnLayout,
  type TurnScoreColumnLayout,
} from './tableScale';
import { usePanelBottomInset } from './panelBottomInset';
import { useToolbarScrollRoom } from './toolbarScrollRoom';
import { viewerCardSize } from './viewerCardSize';
import { useFinePointer } from './useFinePointer';
import { SAFE_INSET_CSS, type SafeAreaInsets, safeAreaMargins, useSafeAreaInsets } from './useSafeAreaInsets';
import { offsetFor } from './overlapOffset';
import { DraggedCardTypeProvider, PlayPlacesProvider, useDraggedCardType } from './DraggedCardTypeContext';
import { RangeUsedProvider } from './RangeUsedContext';
import { TableCardUse, TableCardUseProvider } from './TableCardUseContext';
import { shipRangesOnTable } from './shipRange';
import { attributesOnTableOf } from './attributesOnTable';
import { attemptAbilitiesOf, attemptingGroupOf, facingDilemmaOffersOf, gainSkillOptionsOf, replaceOptionsOf, type AttemptAbilityOffer } from './attemptAbilities';
import { botResolveStepOf } from './resolvePress';
import { LANDED_CUE_MS, LandedRing, LandedZoneProvider, LandedZones, useLandedNonce } from './LandedZoneContext';
import { landedZoneKey } from './landedZoneKey';
import { dragPlayPlaces, highlightClassName, highlightState, ZoneKind } from './zoneAccepts';
import { playPlacesOf } from './playPlaces';
import { PILE_CARD_EDGE, pileCastShadow, pileDepth, pileLayers } from './pileDepth';
import { TABLE_3D_CLASS, layoutPosition, planeTiltStyle, type Point } from './table3d';
import { isReleaseInCancelRadius, PressGeometry, pressGeometryFrom } from './releaseCancel';
import { cardIdOfDraggable } from './panelDragId';
import { ResolveStep, ResolvingMini, ResolvingPanel } from './ResolvingPanel';
import { DiscardPrompt, ResolveCandidates, ResolvePrompt, presentationOf } from './ResolvePrompt';
import { resolveModelOf } from '../../../lib/resolveModels';
import {
  DILEMMA_STACK_CHOICE_END_LABELS,
  DILEMMA_STACK_ROW_END,
  dilemmaStackRowInsertPoint,
  dilemmaStackRowSlotId,
  dilemmaStackRowTarget,
} from './dilemmaStackInsert';
import { createCenterOnPointerModifier } from './centerOnPointer';
import { useFullscreen } from './useFullscreen';
import { TapDebugOverlay, useDebugTaps } from './TapDebugOverlay';
import { useServiceWorker, type ServiceWorkerUpdate } from './useServiceWorker';
import { cardImageUrl, showCardMissing } from '../../../lib/cardImageUrl';

// A plain inline hamburger icon (#722), not react-icons: see `DownloadIcon`'s comment below for
// why a react-icons import here would need every test mock of `react-icons/fa` in this file's own
// tests, and every other test that renders this page, updated too.
function MenuIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      className="w-4 h-4"
      aria-hidden="true"
    >
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  );
}

// The four corners of a frame: pointing out to go into fullscreen, pointing in to leave it (#921).
function FullscreenIcon({ exit }: { exit: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-4 h-4"
      aria-hidden="true"
    >
      {exit ? (
        <path d="M8 3v5H3M16 3v5h5M8 21v-5H3M16 21v-5h5" />
      ) : (
        <path d="M3 8V3h5M21 8V3h-5M3 16v5h5M21 16v5h-5" />
      )}
    </svg>
  );
}

// A curved arrow back to the left: the undo button (#1194).
function UndoIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-4 h-4"
      aria-hidden="true"
    >
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  );
}

// The undo arrow, mirrored: the redo button (#1403).
function RedoIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-4 h-4"
      aria-hidden="true"
    >
      <path d="m15 14 5-5-5-5" />
      <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
    </svg>
  );
}

// A page with a folded corner and lines of text: the game log button (#1399, #1448). An inline
// SVG, not react-icons, for the reason in `DownloadIcon`'s comment below.
function GameLogIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-4 h-4"
      aria-hidden="true"
      data-testid="game-log-icon"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="16" y2="17" />
      <line x1="8" y1="9" x2="10" y2="9" />
    </svg>
  );
}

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

function GameMenu({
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
  // The setting "Search piles in a carousel" (#1899).
  pileCarousel: boolean;
  onTogglePileCarousel: () => void;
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
  const cornerButton = touch
    ? 'btn-system w-6 h-6 text-xs'
    : wideButtons
      ? 'btn-icon w-full h-7'
      : 'btn-icon btn-icon-sm';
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
                botGame={botGame ? { opponent: 'bot', botPile, plainDeck } : undefined}
                offline={offline}
                itemClassName={SPLASH_ITEM_CLASS}
                onBack={() => setView('settings')}
              />
            </div>
          ) : view === 'settings' ? (
            <div
              data-testid="game-menu-settings"
              className="flex max-h-full w-full max-w-[16rem] flex-col gap-2 overflow-y-auto"
            >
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
                Search piles in a carousel: {pileCarousel ? 'On' : 'Off'}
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
        <div
          data-testid="undo-redo"
          className={`flex gap-1 ${undoRedoRow ? 'flex-row' : 'flex-col'} ${wideButtons ? 'self-stretch' : ''}`}
        >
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

// Issue #1337: the turn and score controls of the full table, in the column left of the mission row
// (`TOUCH_CONTROLS_COLUMN`), below the corner buttons: the turn over the next-turn button, then the
// score over minus and plus. A desktop shows the same column, in the look of its corner buttons
// (#1451). They are table content, not part of `corner-buttons`, so a card list
// panel and the hand arc cover them as they covered the counters of the bottom row. Each control has
// a row of its own (#1790): the next-turn button, the segments of the turn as a marked list, the
// counter of the turn, the score, and minus and plus; `turnScoreColumnLayout` sizes the rows from the
// free height, may hide the labels, and in fullscreen on iPadOS may go compact.
// The content column's `p-4`, grown by the safe-area insets (#1383, #1384): only the sides with an
// inset get an inline padding, so the DOM is unchanged where every inset is 0.
function contentPadding(insets: SafeAreaInsets): React.CSSProperties | undefined {
  const style: React.CSSProperties = {};
  if (insets.top > 0) style.paddingTop = `calc(1rem + ${insets.top}px)`;
  if (insets.right > 0) style.paddingRight = `calc(1rem + ${insets.right}px)`;
  if (insets.bottom > 0) style.paddingBottom = `calc(1rem + ${insets.bottom}px)`;
  if (insets.left > 0) style.paddingLeft = `calc(1rem + ${insets.left}px)`;
  return Object.keys(style).length > 0 ? style : undefined;
}

// The left edge of the column, `left-2`, and its width, which stops 4 px short of the mission row.
const CONTROLS_COLUMN_LEFT = 8; // px
const CONTROLS_COLUMN_WIDTH = 16 + TOUCH_CONTROLS_COLUMN - CONTROLS_COLUMN_LEFT - 4; // px
// Below the corner buttons (24 px each, 4 px apart) at `top-2`, or at `top-14` with the inset, and
// 8 px clear of them. The column counts four buttons (#1399), or three in fullscreen on iPadOS, where the
// system's close X stands in for the fullscreen button (#1394). A desktop stacks redo under undo, so it
// counts five (#1451), each as tall as the next-turn button, 28 px (`h-7`, #1497). A column with no fullscreen button
// still counts four, so the turn and score do not jump when the button shows after hydration. Like the corner buttons, the column moves in by the top and the left safe-area insets (#1384).
const CORNER_BUTTON = 24; // px, `w-6 h-6` on touch
const DESKTOP_CORNER_BUTTON = 28; // px, `h-7` on the desktop full table
const CORNER_BUTTON_GAP = 4; // px
function controlsColumnTop(cornerButtons: number, systemControlsInset: boolean, desktop: boolean): number {
  const height = desktop ? DESKTOP_CORNER_BUTTON : CORNER_BUTTON;
  const buttons = cornerButtons * height + (cornerButtons - 1) * CORNER_BUTTON_GAP;
  return (systemControlsInset ? 56 : 8) + buttons + 8;
}

// The short names of the segments of a turn in the column (#1605), and what a tap of the next-turn
// button does from each.
const TURN_SEGMENT_NAMES: Record<TurnSegment, string> = { playAndDraw: 'Play', orders: 'Orders', discard: 'Discard' };
// The order of the segment list (#1790).
const TURN_SEGMENTS: TurnSegment[] = ['playAndDraw', 'orders', 'discard'];
const ADVANCE_LABELS: Record<ReturnType<typeof nextSegmentOf>, string> = {
  playAndDraw: 'Next turn',
  orders: 'Go to orders',
  discard: 'Go to discard',
  nextTurn: 'Next turn',
};

function TurnScoreColumn({
  turn,
  segment,
  next,
  score,
  onNextTurn,
  onAdjustScore,
  layout,
  top,
  touch,
  counters,
  onOpenCounters,
  blockedBy = null,
  warning = null,
  openingHand = null,
}: {
  turn: number;
  segment: TurnSegment;
  // `nextSegmentOf` the table: what a tap of the next-turn button does.
  next: ReturnType<typeof nextSegmentOf>;
  score: number;
  onNextTurn: () => void;
  onAdjustScore: (delta: number) => void;
  // `turnScoreColumnLayout`.
  layout: TurnScoreColumnLayout;
  // `controlsColumnTop`.
  top: number;
  // The round `btn-system` look of the touch corner buttons, or the desktop's `btn-icon` (#1451).
  touch: boolean;
  // The counters of the turn (#1607), or null while the game menu's setting is off.
  counters: TurnCounters | null;
  onOpenCounters: () => void;
  // What holds the turn (#1728): "Resolve These Are The Voyages first" while an event resolves, or null.
  blockedBy?: string | null;
  // What the turn should wait for but does not (#1946): "Resolve Storil Courageous Captain first" while an end-of-turn
  // trigger is offered. Unlike `blockedBy`, it leaves the button enabled. Null otherwise.
  warning?: string | null;
  // Before the first turn (#1736): the "Draw 7" button takes the place of the turn controls. `empty`
  // disables it on an empty draw deck. Null once the opening hand is drawn.
  openingHand?: { onDraw: () => void; empty: boolean } | null;
}) {
  const { compact, tapRow, listRow, tapText, listText, numberLine } = layout;
  const label = layout.labels ? 'block text-[10px] uppercase tracking-wide leading-3 text-text-muted' : 'sr-only';
  const number = compact ? 'text-sm font-semibold' : 'text-lg font-semibold';
  const look = touch ? 'btn-system' : 'btn-icon';
  const button = `${look} w-full disabled:opacity-50 disabled:cursor-not-allowed`;
  const tapStyle: React.CSSProperties = { height: tapRow, fontSize: tapText };
  return (
    <div
      data-testid="turn-score-column"
      className="absolute flex flex-col gap-2"
      style={{
        left: CONTROLS_COLUMN_LEFT,
        top,
        width: CONTROLS_COLUMN_WIDTH,
        ...safeAreaMargins('top', 'left'),
      }}
    >
      {/* One button shows the turn and advances it (#1449), through the segments of the turn (#1605).
          The visible label sits above it, and `turn-counter` keeps a screen-reader "Turn" of its own,
          so its text still reads "Turn N". The segment list and the counter's row show under it, each
          on rows of their own (#1790), in compact too. */}
      {openingHand ? (
        // The opening hand (#1736): one free draw of 7 in place of the turn block, as tall as it, so
        // the score below does not move.
        <div className="flex flex-col items-center gap-1">
          <span className={label} aria-hidden="true">
            Hand
          </span>
          <button
            data-testid="draw-opening-hand"
            className={`${button} font-semibold text-text-primary`}
            style={tapStyle}
            onClick={openingHand.onDraw}
            disabled={openingHand.empty}
            title="Draw the opening hand of 7 cards, at no cost"
          >
            Draw 7
          </button>
          {/* The segment list and the counter's row, `gap-1` apart. */}
          <div style={{ height: 3 * listRow + 4 + tapRow }} aria-hidden="true" />
        </div>
      ) : (
        <div className="flex flex-col items-center gap-1">
          <span className={label} aria-hidden="true">
            Turn
          </span>
          <button
            className={`${button} flex items-center justify-center gap-1`}
            style={tapStyle}
            onClick={onNextTurn}
            disabled={!!blockedBy}
            aria-label={blockedBy ?? warning ?? ADVANCE_LABELS[next]}
            title={blockedBy ?? warning ?? ADVANCE_LABELS[next]}
          >
            <span data-testid="turn-counter" className="text-text-primary">
              <span className="sr-only">Turn </span>
              <span className="font-semibold" style={{ fontSize: tapText + 2 }}>
                {turn}
              </span>
            </span>
            <FaForward className="shrink-0" />
          </button>
          {/* The segments of the turn, one row each, the current one marked (#1790). The list is no
              control: the next-turn button advances the segment. `turn-segment` is the current row. The
              counter of the turn (#1607), "0/7" alone, sits under Play, indented (#1848), since its
              counters are spent in play and draw; its label and the list name the grants. With Counters
              off its row stays empty. In Orders and Discard the row is gone (#1873), so Orders and
              Discard move up under Play, and a spacer below the list takes its height and margin, so
              the score does not move. */}
          <ol data-testid="turn-segment-list" className="flex w-full flex-col" aria-label="Segments of the turn">
            {TURN_SEGMENTS.map((s) => {
              const current = s === segment;
              return (
                <li
                  key={s}
                  data-testid={current ? 'turn-segment' : undefined}
                  data-segment={s}
                  aria-current={current ? 'step' : undefined}
                  className="flex w-full flex-col"
                >
                  <span
                    data-testid="turn-segment-name"
                    className={`flex w-full items-center justify-center rounded ${
                      current ? 'bg-white/15 font-semibold text-text-primary' : 'text-text-muted'
                    }`}
                    style={{ height: listRow, fontSize: listText }}
                  >
                    {TURN_SEGMENT_NAMES[s]}
                  </span>
                  {s === 'playAndDraw' && segment === 'playAndDraw' && (
                    <div
                      data-testid="turn-counters-row"
                      className="flex w-full pl-1.5"
                      style={{ height: tapRow, marginTop: 2, marginBottom: 2 }}
                    >
                      {counters && (
                        <TurnCounterButton
                          counters={counters}
                          className={look}
                          style={tapStyle}
                          onOpen={onOpenCounters}
                        />
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          {/* The counter's row and its 4 px of margin: `gap-1` gives the 4 px. */}
          {segment !== 'playAndDraw' && (
            <div data-testid="turn-counters-spacer" style={{ height: tapRow }} aria-hidden="true" />
          )}
        </div>
      )}
      <div className="flex flex-col items-center gap-1">
        <div data-testid="score-counter" className="text-center text-text-primary">
          <span className={label}>Score</span>{' '}
          <span className={number} style={{ lineHeight: `${numberLine}px` }}>
            {score}
          </span>
        </div>
        <div className="flex w-full items-center gap-1">
          <button
            className={button}
            style={tapStyle}
            onClick={() => onAdjustScore(-SCORE_STEP)}
            disabled={score <= SCORE_MIN}
            aria-label="Decrease score"
          >
            -
          </button>
          <button
            className={button}
            style={tapStyle}
            onClick={() => onAdjustScore(SCORE_STEP)}
            disabled={score >= SCORE_MAX}
            aria-label="Increase score"
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}

// The localStorage key of the counter's setting (#1607).
export const TURN_COUNTERS_KEY = 'practice-turn-counters';

// The localStorage key of the setting "Apply card text to attributes" (#1668).
export const CARD_TEXT_ATTRIBUTES_KEY = 'practice-card-text-attributes';

// The localStorage key of the setting "Resolve events in a panel" (#1727).
export const RESOLVE_EVENTS_KEY = 'practice-resolve-events';

// The localStorage key of the setting "Check uniqueness and limits" (#1821).
export const CHECK_RULES_KEY = 'practice-check-rules';

// The localStorage key of the setting "Search piles in a carousel" (#1899): the draw deck's
// Download control opens `PileCarousel` in place of the grid of `CardListPanel`.
export const PILE_CAROUSEL_KEY = 'practice-pile-carousel';

function RotateDeviceOverlay() {
  return (
    <div className="fixed inset-0 z-50 bg-[#131713] flex flex-col items-center justify-center gap-4 text-text-primary">
      <FaMobileAlt className="text-6xl text-text-muted" style={{ transform: 'rotate(90deg)' }} />
      <p className="text-xl font-display font-medium">Rotate your device</p>
      <p className="text-sm text-text-muted text-center px-8">
        Rotate your device to landscape to use Practice Draw
      </p>
    </div>
  );
}

const DISCARD_DROPPABLE_ID = 'discard';

// Flat, top-level drop zones (#603 adds the core and the brig alongside the discard pile; #644
// adds the hand and the dilemma hand): each one's `useDroppable` id is just its own zone name
// (`FlatCardRow`, `DiscardPile`, `CardHand`'s closed row), so a drop on any of them dispatches
// the same `move` straight to that zone, for any card type — the zone rules in `zoneAccepts.ts`
// are advisory highlights only, same as every other flat zone here. The dilemma pile is a flat
// zone too, but not one of these: it has two drop targets of its own, the top half and the
// bottom half of `DilemmaPileButton`, handled separately below (#607) — it replaces the single
// whole-card `dilemmaPile` droppable #605 added, which only ever appended to the bottom.
// #630: the dilemma stack joins this list too — a single whole-card droppable, appending to the
// bottom, the same as the other zones here, unlike the dilemma pile's own top/bottom halves.
// #1369: the dilemma stack is the one zone of this list whose rule is not advisory: like the ship
// row (#886), it takes only a dilemma, so its highlight and its routing agree.
const FLAT_DROP_ZONES: readonly Zone[] = [DISCARD_DROPPABLE_ID, 'core', 'brig', 'hand', 'dilemmaHand', 'dilemmaStack'];

// The dilemma pile's two drop targets (#607): a drop on the top half puts the card first in
// `dilemmaPile` (drawn next); a drop on the bottom half puts it last, matching the pile's older,
// single-droppable behaviour. Both ids follow the kebab-case pattern `missionHalfDropId`/
// `shipRowDropId` already use.
const DILEMMA_PILE_TOP_DROPPABLE_ID = 'dilemma-pile-top';
const DILEMMA_PILE_BOTTOM_DROPPABLE_ID = 'dilemma-pile-bottom';

// The draw deck's own two drop targets (#743), the same top/bottom split as the dilemma pile
// above: a drop on the top half puts the card first in `drawDeck` (drawn next), the bottom half
// puts it last. Unlike the dilemma pile, the draw deck accepts every card type, not only one.
const DRAW_PILE_TOP_DROPPABLE_ID = 'draw-pile-top';
const DRAW_PILE_BOTTOM_DROPPABLE_ID = 'draw-pile-bottom';

function dilemmaPileHalfFromDropId(id: string): 'top' | 'bottom' | null {
  if (id === DILEMMA_PILE_TOP_DROPPABLE_ID) return 'top';
  if (id === DILEMMA_PILE_BOTTOM_DROPPABLE_ID) return 'bottom';
  return null;
}

function drawPileHalfFromDropId(id: string): 'top' | 'bottom' | null {
  if (id === DRAW_PILE_TOP_DROPPABLE_ID) return 'top';
  if (id === DRAW_PILE_BOTTOM_DROPPABLE_ID) return 'bottom';
  return null;
}

// Resolves a single dropped card's destination, the same routing `handleDragEnd` always used,
// pulled out into its own function so a multi-card drag (#677) can run it once per card in the
// dragged group, each keyed off that card's own type rather than one shared "the dragged card" —
// a mixed-type group (say, a ship dropped on a mission alongside personnel) still sends the ship
// to the ship row and the personnel to the personnel pile, same as dragging each one on its own.
// Returns null for a card the drop target does not accept (matching the old early-return-less
// fallthrough): that card stays where it was.
function computeMoveTargetForInstance(
  over: DragEndEvent['over'],
  instance: CardInstance,
  table: TableState,
  armedTargetId: string | null = null
): MoveTarget | null {
  if (!over) return null;

  // The Play target (#1729) plays an event that resolves at once into the resolving zone, and a core event
  // with a "When you play this event" clause (#1796) too.
  // A Recall play the table refuses (#1764), Vidiian Organ Bank with fewer than two completed missions,
  // makes no move: the card stays in the discard pile.
  if (over.id === PLAY_TARGET_ID) {
    if (!resolvesOnPlay(instance.card)) return resolvesThenCore(instance.card) ? 'resolving' : null;
    const fromDiscard = table.discard.some((c) => c.id === instance.id) && !instance.removedFromGame;
    return fromDiscard && recallRefused('discard', 'resolving', instance.card, costFactsOf(table)) ? null : 'resolving';
  }

  if (FLAT_DROP_ZONES.includes(String(over.id) as Zone)) {
    if (over.id === 'dilemmaStack' && instance.card.type !== 'dilemma') return null;
    return over.id as Zone;
  }

  if (dilemmaPileHalfFromDropId(String(over.id))) {
    return 'dilemmaPile';
  }

  if (drawPileHalfFromDropId(String(over.id))) {
    return 'drawDeck';
  }

  // A drop on a card in the core or the brig places the card on it (#810), once a hold over that
  // card has armed it (#1029). Any other drop on the card, and a drop of a card on its own
  // droppable, such as one the pointer barely moved, goes to the zone the card sits in, the same
  // as a drop on that zone off any card.
  const targetId = targetIdFromOnDropId(String(over.id));
  if (targetId) {
    if (targetId === instance.id || targetId !== armedTargetId) {
      const targetLocation = findInstanceAnywhere(table, targetId);
      return targetLocation && typeof targetLocation.zone === 'string' && targetLocation.zone !== 'missions'
        ? targetLocation.zone
        : null;
    }
    return { zone: 'on', targetId };
  }

  // A personnel or an equipment dropped on a ship boards its crew (#893): the rules have no place
  // "on a ship" for either. Any other card dropped on the ship is placed on it (#812), the same as
  // a drop on a card in the core or the brig (#810).
  // The rows of the attempting personnel (#1165) route as the target each one stands for: the crew
  // row as the ship's art, the away team row as the mission's bottom half.
  const shipId = shipIdFromAttemptCrewDropId(String(over.id)) ?? shipIdFromCrewDropId(String(over.id));
  if (shipId) {
    if (instance.card.type === 'ship') {
      // A ship dropped on a ship is neither crew nor placed on it (#668): the ship already on the
      // row covers almost the whole row, so a second ship's drop lands here instead of on the row
      // itself. Route it to that same ship's own row, the row the drop was clearly aimed at,
      // instead of leaving the dragged ship stuck where it started.
      const shipLocation = findInstanceAnywhere(table, shipId);
      if (shipLocation && typeof shipLocation.zone === 'object' && shipLocation.zone.zone === 'shipRow') {
        return { zone: 'shipRow', missionIndex: shipLocation.zone.missionIndex };
      }
      return null;
    }
    if (instance.card.type === 'personnel' || instance.card.type === 'equipment') {
      return { zone: 'crew', shipId };
    }
    return { zone: 'on', targetId: shipId };
  }

  const awayTeamIndex = missionIndexFromAttemptAwayTeamDropId(String(over.id));
  const missionIndex = awayTeamIndex ?? missionIndexFromDropId(String(over.id));
  if (missionIndex !== null) {
    if (instance.card.type === 'ship') {
      return { zone: 'shipRow', missionIndex };
    }
    // The ship row holds ships (#886), the same rule `ZONE_ACCEPTS` highlights: any other card
    // dropped on the bare row, off any ship, stays where it was.
    const half = awayTeamIndex !== null ? 'on' : missionHalfFromDropId(String(over.id));
    if (!half) return null;
    if (instance.card.type === 'dilemma') {
      // A dilemma dropped on the top half of a mission card is placed on it (#871). Dropped on the
      // bottom half, or on a slot with no mission card, it lands under that mission (#606, #733),
      // whatever zone it came from.
      const mission = table.missions[missionIndex]?.mission;
      if (half === 'on' && mission) {
        return { zone: 'on', targetId: mission.id };
      }
      return { zone: 'missionPile', missionIndex, pile: 'underMission' };
    }
    // A personnel or an equipment dropped on the mission card (#870) files into the mission's
    // away team.
    if (instance.card.type === 'personnel' || instance.card.type === 'equipment') {
      return { zone: 'missionPile', missionIndex, pile: 'awayTeam' };
    }
    // Any other card dropped on the mission is placed on the mission card (#813): the cards on it
    // are the events at that mission, so a slot has no event pile.
    const mission = table.missions[missionIndex]?.mission;
    if (mission) return { zone: 'on', targetId: mission.id };
  }

  return null;
}

// The zones whose panel `openFlatLocation` tracks: the core and the brig (#640), the draw deck and the
// dilemma pile (#690), the dilemma stack (#733), and the discard pile (#782).
type FlatPanelLocation = 'core' | 'brig' | 'drawDeck' | 'dilemmaPile' | 'dilemmaStack' | 'discard';

// The two piles whose panel has a Download button (#827), each with the hand its cards go to.
// The same two piles are the ones the table's Shuffle buttons shuffle (`shufflePile`).
const DOWNLOAD_HAND = { drawDeck: 'hand', dilemmaPile: 'dilemmaHand' } as const;
type DownloadPile = keyof typeof DOWNLOAD_HAND;
// The deck each hand's "→ top" and "→ bottom" buttons send its selected cards to (#994).
const HAND_DECK = { hand: 'drawDeck', dilemmaHand: 'dilemmaPile' } as const;
const isDownloadPile = (location: FlatPanelLocation): location is DownloadPile => location in DOWNLOAD_HAND;

// One part of the tilted table (`table3d.ts`): the board of missions and ships, or the bottom row.
// Both take the same tilt about the same hinge, the middle of the bottom edge of `hingeBox` (the
// bottom row's measured box), so they lie in one plane. The element sits inside its part's measured
// box, so the sizes of the table do not change. `mat` draws the playmat in the plane behind it, from
// `matTop` px above it down past the bottom row, across the bottom row's width: the bottom row,
// a later stacking context, paints over it. With `enabled` false, as in the attempt layout, the part
// draws flat.
function TablePlane({
  hingeBox,
  enabled = true,
  mat = false,
  matTop = 0,
  className,
  testId,
  children,
}: {
  hingeBox: HTMLElement | null;
  enabled?: boolean;
  mat?: boolean;
  matTop?: number;
  className?: string;
  testId: string;
  children: React.ReactNode;
}) {
  const on = enabled;
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [geometry, setGeometry] = useState<{ hinge: Point; pos: Point; width: number; height: number; row: { left: number; right: number } } | null>(null);
  useEffect(() => {
    if (!on || !el || !hingeBox) return;
    const measure = () => {
      const row = hingeBox.getBoundingClientRect();
      const padLeft = parseFloat(getComputedStyle(hingeBox).paddingLeft) || 0;
      setGeometry({
        hinge: { x: (row.left + padLeft + row.right) / 2, y: row.bottom },
        pos: layoutPosition(el),
        width: el.offsetWidth,
        height: el.offsetHeight,
        row: { left: row.left + padLeft, right: row.right },
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(hingeBox);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [on, el, hingeBox]);
  if (!on) return <div className={className}>{children}</div>;
  const style = geometry ? planeTiltStyle(geometry.hinge, geometry.pos.x, geometry.pos.y) : undefined;
  return (
    <div ref={setEl} data-testid={testId} className={`relative ${className ?? ''}`} style={style}>
      {mat && geometry && (
        <div
          aria-hidden="true"
          data-testid="board-mat"
          className="board-mat pointer-events-none absolute -z-10 rounded-2xl"
          style={{
            top: -(matTop + 8),
            bottom: -(geometry.hinge.y - (geometry.pos.y + geometry.height) + 8),
            left: Math.min(0, geometry.row.left - geometry.pos.x) - 8,
            right: Math.min(0, geometry.pos.x + geometry.width - geometry.row.right) - 8,
          }}
        />
      )}
      {children}
    </div>
  );
}

// The cards of a pile under its top card (`pileDepth.ts`): each a real card of the game, a little
// lower and askew, so the pile looks as thick as it is. A face-down pile shows card backs, and the
// discard pile the faces of its own cards under the top one (`faces`, from the top down). They sit
// behind the top card in the pile's own box. The card back has its own black border, so only a
// face takes the table's border (`cardBorderStyle`). They sit with no pointer events, so they change no drop target,
// no drag and no size. An empty pile draws nothing.
function PileDepth({ count, rowScale, faces }: { count: number; rowScale: number; faces?: string[] }) {
  const layers = pileLayers(count, rowScale);
  if (layers.length === 0) return null;
  const cardWidth = pileCardSize(rowScale).width;
  // Spread the faces over the layers, so the bottom layer shows the pile's bottom card.
  const faceOf = (k: number) =>
    faces && faces.length > 0
      ? faces[Math.min(faces.length - 1, Math.round((k * (faces.length - 1)) / Math.max(1, layers.length - 1)))]
      : '/cardimages/cardback.jpg';
  return (
    <div aria-hidden="true" data-testid="pile-depth" data-depth={pileDepth(count, rowScale)} data-layers={layers.length} className="pointer-events-none absolute inset-0">
      {/* The bottom card first, so each card above it paints over it. */}
      {layers
        .map((layer, k) => (
          <img
            key={k}
            src={faceOf(k)}
            onError={showCardMissing}
            alt=""
            draggable={false}
            className="absolute inset-0 w-full h-full rounded-lg object-cover"
            style={{
              ...(faces ? cardBorderStyle(cardWidth) : {}),
              transform: `translate(${layer.x}px, ${layer.y}px) rotate(${layer.rotate}deg)`,
              filter: `brightness(${layer.brightness})`,
              boxShadow: k === layers.length - 1 ? `${PILE_CARD_EDGE}, ${pileCastShadow(count, rowScale)}` : PILE_CARD_EDGE,
            }}
          />
        ))
        .reverse()}
    </div>
  );
}

// A pile stands on the table: its bottom card sits on the bottom row's baseline, level with the
// bottoms of the cards in the core and the brig, and its top card rises by the pile's height
// (`pileDepth`). The pile's box keeps its place in the row; its contents (the cards under the top,
// the top card, its drop halves, its drag and its count) move up together, so a drop aims at the
// top card where it shows. An empty pile does not move.
function usePileLift(count: number, rowScale: number): React.CSSProperties | undefined {
  const depth = pileDepth(count, rowScale);
  return depth > 0 ? { transform: `translateY(${-depth}px)` } : undefined;
}

// The discard pile's top card, draggable off the pile (#606 review): a dilemma dragged from here
// onto a mission card lands under that mission, since its source is not the dilemma hand (see
// `handleDragEnd`'s dilemma routing below). A separate component, mounted only while a top card
// exists, keeps `useDraggable`'s hook call (and so its registration order, which the mock
// `@dnd-kit/core` in the test suite relies on) tied to the card's own presence, the same as
// `CardListPanelCard` and `CardHand`'s cards.
// A tap on it opens the discard pile's own panel (#782), which lists every card in the pile.
// The pile shows no count badge (#1937): a real player cannot see how many cards a pile holds.
// The panel's title shows the count, and a drop shows `DiscardPile`'s `LandedRing`.
function DiscardPileCard({
  topCard,
  onOpen,
  rowScale,
}: {
  topCard: CardInstance;
  onOpen: () => void;
  rowScale: number;
}) {
  const cardWidth = pileCardSize(rowScale).width;
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: topCard.id });

  return (
    <div
      ref={setNodeRef}
      data-card-id={topCard.id}
      className="relative touch-none"
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        opacity: isDragging ? 0.5 : 1,
      }}
      onClick={onOpen}
      {...attributes}
      {...listeners}
    >
      <img
        src={cardImageUrl(topCard.card)}
        onError={showCardMissing}
        width={120}
        height={167}
        alt="Discard pile"
        className={`rounded-lg shadow-lg h-auto ${topCard.removedFromGame ? STOPPED_IMAGE_CLASSNAME : ''}`}
        style={{ ...cardBorderStyle(cardWidth), width: cardWidth }}
      />
      {/* A top card removed from the game (#1564) shows the look of the panel's card. */}
      {topCard.removedFromGame && <RemovedFromGameLabel />}
    </div>
  );
}

function DiscardPile({
  topCard,
  count,
  under = [],
  onOpen,
  rowScale = 1,
}: {
  topCard: CardInstance | undefined;
  count: number;
  // The cards under the top card, from the top down: the 3D pile shows their faces.
  under?: CardInstance[];
  onOpen: () => void;
  // The bottom-row scale (`computeBottomRowScale`, #1465).
  rowScale?: number;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: DISCARD_DROPPABLE_ID });
  const draggedType = useDraggedCardType();
  const highlight = highlightState('discard', draggedType, isOver);
  const landedNonce = useLandedNonce('discard');
  const lift = usePileLift(count, rowScale);

  // A ring shows that the discard pile accepts the card under the pointer (`isOver`), or accepts
  // the dragged card's type generally (`valid`, #608).
  return (
    <div
      ref={setNodeRef}
      data-zone="discard"
      data-highlight={highlight}
      data-landed={landedNonce !== null || undefined}
      className={`relative flex flex-col items-center gap-1 rounded-lg ${highlightClassName(highlight)}`}
    >
      <LandedRing nonce={landedNonce} />
      {topCard ? (
        <div data-testid="pile-lift" className="relative" style={lift}>
          <div className="pointer-events-none absolute inset-0">
            <PileDepth count={count} rowScale={rowScale} faces={under.map((c) => cardImageUrl(c.card))} />
          </div>
          <DiscardPileCard topCard={topCard} onOpen={onOpen} rowScale={rowScale} />
        </div>
      ) : (
        <div
          style={pileCardSize(rowScale)}
          className="rounded-lg border-2 border-dashed border-white/20 flex items-center justify-center text-text-muted text-[10px] text-center leading-tight px-1"
        >
          Discard
        </div>
      )}
    </div>
  );
}

// One half of a pile's two drop targets — the dilemma pile's (#607) or the draw deck's (#743):
// the top half puts a dropped card first in the pile (drawn next), the bottom half puts it last.
// Each half is its own `<button>`, the same sibling-not-nested pattern `PileBadge`
// (`MissionRow.tsx`) already uses to combine a tap control and a droppable without nesting one
// button inside another — here the two halves sit as absolutely positioned siblings over the
// shared, non-interactive card art in `DilemmaPileButton`/`DrawPileButton` below, each covering
// exactly half its height and the full width, so both halves together cover the whole card and
// neither changes the card's footprint. A tap on either half draws, same as tapping anywhere on
// the old single button; `disabled` here only stops the tap (`useDroppable`'s geometry, and so a
// drop, works on a disabled button same as an enabled one, #607 review). With no `onDraw` (the
// dilemma pile, #1223) a tap draws nothing, and the half is only a drop target.
function PileHalf({
  dropId,
  label,
  position,
  count,
  onDraw,
  showLabel,
  zoneKind,
  pileName,
}: {
  dropId: string;
  label: string;
  position: 'top' | 'bottom';
  count: number;
  onDraw?: () => void;
  showLabel: boolean;
  zoneKind: ZoneKind;
  pileName: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: dropId });
  const draggedType = useDraggedCardType();
  const highlight = highlightState(zoneKind, draggedType, isOver);

  return (
    <button
      ref={setNodeRef}
      data-zone={dropId}
      data-highlight={highlight}
      onClick={onDraw}
      disabled={count === 0}
      aria-label={onDraw ? `${pileName} ${position}, tap to draw` : `${pileName} ${position}`}
      className={`absolute inset-x-0 ${position === 'top' ? 'top-0' : 'bottom-0'} h-1/2 focus:outline-hidden disabled:cursor-not-allowed ${highlightClassName(
        highlight
      )} ${position === 'top' ? 'rounded-t-lg' : 'rounded-b-lg'}`}
    >
      {showLabel && isOver && (
        <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-white bg-black/60 rounded">
          {label}
        </span>
      )}
    </button>
  );
}

// A plain inline magnifying-glass icon (#690), not react-icons: every test that renders this
// page mocks `react-icons/fa` with an explicit list of the icons this file imports, so a new
// react-icons import here would need every one of those mocks updated too — the same reasoning
// `CardListPanel.tsx`'s own `ShuffleIcon` documents.
// The glyph fills the same 2–22 box, centred on 12, as `ShuffleIcon`'s (#901): the two sit side
// by side above each pile, and a smaller, off-centre magnifier made the pair look unequal.
function DownloadIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-3 h-3"
      aria-hidden="true"
    >
      <circle cx="10" cy="10" r="7" />
      <line x1="21" y1="21" x2="15" y2="15" />
    </svg>
  );
}

// A download trigger for the draw pile or the dilemma pile (#690): opens that pile's own
// `CardListPanel` so the player can look through every card in it — face up, in its existing order —
// and drag one straight into hand, or select several and press the panel's Download button (#827),
// without drawing through the rest of the pile. Kept apart from
// the pile's own tap-to-draw click (`onClick` on the draw-pile button, `DilemmaPileButton`'s two
// drop/draw halves), rather than layered on top of the pile art, so it never steals a tap meant
// for drawing, or a drop meant for the dilemma pile's top/bottom halves — the same
// "control sits beside the card, not nested on top of it" reasoning `PileBadge`/`ShipCrewBadge`
// (`MissionRow.tsx`) already follow. Disabled, like the pile's own draw control, once the pile is
// empty: there is nothing left to download.
// The three buttons of `PileControls` overlap the pile's edge, so they are opaque (#1077): the
// tint of `.btn-icon` would let the card back show through. The hover colour is opaque too,
// because `.btn-icon:hover` would otherwise paint its own translucent tint over the rest colour.
const PILE_CONTROL_CLASS = 'btn-icon btn-icon-sm bg-bg-raised hover:bg-[#323832]';

function DownloadPileButton({ label, count, onOpen }: { label: string; count: number; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={count === 0}
      aria-label={`Download from the ${label}`}
      className={`${PILE_CONTROL_CLASS} disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      <DownloadIcon />
    </button>
  );
}

// The three controls of the draw deck or the dilemma pile (#1070): Shuffle, Download and the eye
// that opens the reveal panel of the pile's top cards, from top to bottom. They stand in a column
// that overlaps the pile's left edge by a third of a button (`-mr-2`), rather than in a row
// above the pile: three buttons in a row do not fit above a pile at the narrowest phone width.
// The column is a sibling of the pile, not a child of its draggable or its drop halves, and
// `z-10` paints it above them, so a tap on a button never draws and never starts a drag (the
// same "control beside, not nested" rule `DownloadPileButton` follows). The buttons are opaque
// (`PILE_CONTROL_CLASS`, #1077), so the card back under the overlap does not show through them.
function PileControls({
  label,
  shuffleLabel,
  count,
  onShuffle,
  onDownload,
  onReveal,
}: {
  label: string;
  shuffleLabel: string;
  count: number;
  onShuffle: () => void;
  onDownload: () => void;
  onReveal: () => void;
}) {
  return (
    <div data-testid="pile-controls" className="relative z-10 -mr-2 flex flex-col gap-1">
      <button className={PILE_CONTROL_CLASS} onClick={onShuffle} aria-label={shuffleLabel}>
        <ShuffleIcon />
      </button>
      <DownloadPileButton label={label} count={count} onOpen={onDownload} />
      {/* A tap opens the reveal panel and draws nothing. Disabled, like Download, once the pile
          is empty. */}
      <button
        type="button"
        onClick={onReveal}
        disabled={count === 0}
        aria-label={`Reveal the ${label}`}
        className={`${PILE_CONTROL_CLASS} disabled:opacity-50 disabled:cursor-not-allowed`}
      >
        <RevealIcon className="w-3 h-3" />
      </button>
    </div>
  );
}

// The face-down card art of the draw pile or the dilemma pile, animated when the pile's Shuffle
// button runs (#786): a shuffle changes nothing visible, so without it the player cannot tell
// the tap did anything. `shuffleCount` is the `key`, so each tap remounts the wrapper and
// restarts the animation rather than queueing one. The wrapper is absolutely positioned and
// animates only `transform` (or, under `prefers-reduced-motion`, a still ring), so the pile keeps
// its size and position, and `pointer-events-none` leaves every tap and drop to the `PileHalf`s.
function PileArt({ alt, shuffleCount, cardWidth }: { alt: string; shuffleCount: number; cardWidth: number }) {
  return (
    <div
      key={shuffleCount}
      data-testid="pile-art"
      data-shuffled={shuffleCount > 0 ? 'true' : undefined}
      className={`pointer-events-none absolute inset-0 rounded-lg ${
        shuffleCount > 0 ? 'motion-safe:animate-pile-shuffle motion-reduce:animate-pile-shuffle-ring' : ''
      }`}
    >
      <img
        src="/cardimages/cardback.jpg"
        width={120}
        height={167}
        alt={alt}
        className="rounded-lg shadow-lg group-hover:shadow-accent/30 transition-shadow w-full h-full object-cover"
        style={cardBorderStyle(cardWidth)}
      />
    </div>
  );
}

// A card of an away team is face down by default, so its preview shows no "Face down" badge (#964).
const isAwayTeamZone = (zone: TableZone): boolean =>
  typeof zone === 'object' && zone.zone === 'missionPile' && zone.pile === 'awayTeam';

// The top card of the draw pile or the dilemma pile, draggable off the pile art (#814), the same
// "mounted only while a top card exists" pattern `DiscardPileCard` above uses. The two `PileHalf`
// buttons cover the whole art, so this component wraps them rather than sitting under them: a
// press on either half bubbles up to the drag listeners here, while the half still gets its own
// tap (the `PointerSensor`'s 8 px activation constraint starts no drag for a tap) and its own drop
// (dnd-kit finds a droppable by its rect, not by a pointer event). The node takes no transform:
// the `DragOverlay` carries the pile's card back under the pointer instead (`showBack`), since
// the card is face down.
function PileTopCardDrag({ topCard, children }: { topCard: CardInstance; children: React.ReactNode }) {
  const { listeners, setNodeRef } = useDraggable({ id: topCard.id, data: { showBack: true } });

  return (
    <div ref={setNodeRef} data-card-id={topCard.id} className="absolute inset-0 touch-none" {...listeners}>
      {children}
    </div>
  );
}

// The dilemma pile (#604): a tap draws its top card into the dilemma hand. It is also a drop
// target: dropping any card on its top half puts it first in the pile (drawn next), dropping on
// its bottom half puts it last (#607, replacing #605's single whole-card droppable, which only
// ever appended to the bottom). Only a dragged dilemma shows the "Top"/"Bottom" label; a drop of
// any other card type is still accepted on either half (the same advisory-zone convention every
// other flat zone follows), with only the generic `isOver` ring.
// The pile shows no count badge (#1937): a real player cannot see how many cards a pile holds. The
// panel's title shows the count when the player opens the pile, and a drop shows the `LandedRing`.
// The wrapper's `data-pile-count` still holds the pile's size, so `scripts/practice_drag.sh` can
// tell a card dropped to the bottom of the pile, which leaves the DOM, from one that went nowhere
// (#1025). `DrawPileButton` does the same.
function DilemmaPileButton({
  count,
  topCard,
  showPositionLabel,
  shuffleCount,
  rowScale = 1,
}: {
  count: number;
  topCard: CardInstance | undefined;
  showPositionLabel: boolean;
  shuffleCount: number;
  // The bottom-row scale (`computeBottomRowScale`, #1465).
  rowScale?: number;
}) {
  const size = pileCardSize(rowScale);
  const landedNonce = useLandedNonce('dilemmaPile');
  const lift = usePileLift(count, rowScale);
  const halves = (
    <>
      <PileHalf
        dropId={DILEMMA_PILE_TOP_DROPPABLE_ID}
        label="Top"
        position="top"
        count={count}
        showLabel={showPositionLabel}
        zoneKind="dilemmaPile"
        pileName="Dilemma pile"
      />
      <PileHalf
        dropId={DILEMMA_PILE_BOTTOM_DROPPABLE_ID}
        label="Bottom"
        position="bottom"
        count={count}
        showLabel={showPositionLabel}
        zoneKind="dilemmaPile"
        pileName="Dilemma pile"
      />
    </>
  );
  return (
    <div
      className={`relative rounded-lg group ${count === 0 ? 'opacity-50' : ''}`}
      style={size} data-testid="dilemma-pile"
      data-pile-count={count}
      data-landed={landedNonce !== null || undefined}
    >
      <LandedRing nonce={landedNonce} />
      <div data-testid="pile-lift" className="absolute inset-0" style={lift}>
      {count > 0 ? (
        <>
          <PileDepth count={count} rowScale={rowScale} />
          <PileArt alt="Face-down dilemma pile" shuffleCount={shuffleCount} cardWidth={size.width} />
        </>
      ) : (
        <div className="pointer-events-none w-full h-full rounded-lg border-2 border-dashed border-white/20 flex items-center justify-center text-text-muted text-[10px] text-center leading-tight px-1">
          Dilemma
        </div>
      )}

      {topCard ? <PileTopCardDrag topCard={topCard}>{halves}</PileTopCardDrag> : halves}
      </div>
    </div>
  );
}

// The draw pile (#743): the same top/bottom drop-half split the dilemma pile above uses, wired
// to the `pile` zone rather than `dilemmaPile`. Unlike the dilemma pile, the draw pile accepts
// every card type — so `showPositionLabel` gates only on whether any drag is in progress at all,
// not on the dragged card's type, and the halves' zone kind (`zoneAccepts.ts`) accepts every
// type too. A tap on either half still draws, same as the single button this replaces. Like the
// dilemma pile, it shows no count badge (#1937) and keeps `data-pile-count`.
function DrawPileButton({
  count,
  topCard,
  onDraw,
  showPositionLabel,
  shuffleCount,
  rowScale = 1,
}: {
  count: number;
  topCard: CardInstance | undefined;
  onDraw: () => void;
  showPositionLabel: boolean;
  shuffleCount: number;
  // The bottom-row scale (`computeBottomRowScale`, #1465).
  rowScale?: number;
}) {
  const size = pileCardSize(rowScale);
  const landedNonce = useLandedNonce('drawDeck');
  const lift = usePileLift(count, rowScale);
  const halves = (
    <>
      <PileHalf
        dropId={DRAW_PILE_TOP_DROPPABLE_ID}
        label="Top"
        position="top"
        count={count}
        onDraw={onDraw}
        showLabel={showPositionLabel}
        zoneKind="drawDeck"
        pileName="Draw deck"
      />
      <PileHalf
        dropId={DRAW_PILE_BOTTOM_DROPPABLE_ID}
        label="Bottom"
        position="bottom"
        count={count}
        onDraw={onDraw}
        showLabel={showPositionLabel}
        zoneKind="drawDeck"
        pileName="Draw deck"
      />
    </>
  );
  return (
    <div
      className={`relative rounded-lg group ${count === 0 ? 'opacity-50' : ''}`}
      style={size}
      data-testid="draw-pile"
      data-pile-count={count}
      data-landed={landedNonce !== null || undefined}
    >
      <LandedRing nonce={landedNonce} />
      <div data-testid="pile-lift" className="absolute inset-0" style={lift}>
      {count > 0 ? (
        <>
          <PileDepth count={count} rowScale={rowScale} />
          <PileArt alt="Face-down draw deck" shuffleCount={shuffleCount} cardWidth={size.width} />
        </>
      ) : (
        <div className="pointer-events-none w-full h-full rounded-lg border-2 border-dashed border-white/20 flex items-center justify-center text-text-muted text-xs">
          Empty
        </div>
      )}

      {topCard ? <PileTopCardDrag topCard={topCard}>{halves}</PileTopCardDrag> : halves}
      </div>
    </div>
  );
}

// The dilemma stack's own top card, revealed one at a time (#751): once its own `flip` (the
// existing per-card action, unchanged) turns it face up, it shows its own art in place of the
// generic card back, right there on the table, and becomes draggable straight off the stack —
// the same "the pile's top card is a small component of its own, mounted only while a top card
// exists" pattern `DiscardPileCard` above already uses, so `useDraggable`'s own registration (and
// so the mock `@dnd-kit/core` the test suite relies on) only happens while a revealed card is
// actually there to drag. The button also keeps the zone's own tap-to-open working, the same
// `onClick` alongside `useDraggable`'s own listeners `CardListPanelCard` (`CardListPanel.tsx`) already
// combines on one element — a plain tap still opens the full stack panel; a drag pulls just this
// one card out.
function DilemmaStackTopCard({
  topCard,
  count,
  onOpen,
  zIndex,
  cardWidth,
  left = 0,
  cropHeight,
  wholeHeight,
}: {
  topCard: CardInstance;
  count: number;
  onOpen: () => void;
  zIndex: number;
  cardWidth: number;
  // The face-up stack of the dilemma choice (#1190) draws every card this way, side by side.
  left?: number;
  // The face-up stack of the dilemma choice draws each card as the art crop of a table card, this
  // tall (#1221), on touch. The fan's revealed top card, and the choice stack with a fine pointer
  // (#1498), leave it out and show the whole card.
  cropHeight?: number;
  // The whole card's height, where it must match another card exactly: the choice stack with a
  // fine pointer is the mission card's size (#1505). Left out, the image keeps its own ratio.
  wholeHeight?: number;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: topCard.id });
  // A revealed card previews like any other face-up card on the table: a mouse hover or a press
  // and hold (#989).
  const holdListeners = useCardHold(topCard.id, listeners);

  return (
    <button
      type="button"
      ref={setNodeRef}
      data-card-id={topCard.id}
      onClick={onOpen}
      aria-label={dilemmaStackLabel(count)}
      style={{
        ...NO_CALLOUT_STYLE,
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        opacity: isDragging ? 0.5 : 1,
        bottom: 0,
        left,
        zIndex,
      }}
      {...attributes}
      {...holdListeners}
      className={`absolute ${cropHeight === undefined ? 'rounded-lg' : 'rounded-md'} focus:outline-hidden touch-none`}
    >
      {cropHeight === undefined ? (
        <img
          draggable={false}
          src={cardImageUrl(topCard.card)}
          onError={showCardMissing}
          width={120}
          height={167}
          alt={cardDisplayName(topCard.card)}
          className={`pointer-events-none rounded-lg shadow-lg ${wholeHeight === undefined ? 'h-auto' : 'object-cover'}`}
          style={{ ...NO_CALLOUT_STYLE, ...cardBorderStyle(cardWidth), width: cardWidth, height: wholeHeight }}
        />
      ) : (
        <div className="pointer-events-none shadow-lg rounded-md" style={{ width: cardWidth }}>
          <TableCardImage instance={topCard} width={cardWidth} height={cropHeight} />
        </div>
      )}
    </button>
  );
}

// The dilemma stack (#630): a single flat drop target — no top/bottom split, since a drop always
// appends at the bottom, and the first dilemma dropped (index 0) is the first revealed. Sits in
// its own reserved column to the right of the mission row (`computeTableScale`,
// `tableScale.ts`); a tap opens its own `CardListPanel`, listing the stack in that same order. Its
// `DilemmaIcon` badge (`MissionRow.tsx`, exported for exactly this once #733 took the stack out
// of the mission slots) marks it apart from the flat dilemma pile, which looks the same otherwise
// (a face-down cardback with a count).
//
// #751: a separate "reveal" control, a small corner overlay sibling of the tap-to-open button —
// the same "a control sits beside the card, not nested inside its own button" convention
// `CardListPanelCard`'s selection checkbox (`CardListPanel.tsx`) already follows for a corner overlay
// specifically — turns the top card face up in place via the existing `flip` action, one card at
// a time; the card below stays face down until revealed in its own turn. Only shown while there
// is a face-down top card to reveal; once revealed, `DilemmaStackTopCard` above takes over the
// zone's own art and becomes the drag source, and the button hides since there's nothing left for
// it to do until the next card needs revealing. Do not confuse this with the whole-stack
// `CardListPanel` open above: that already shows every card in the stack face up, unconditionally,
// for a reorder — this reveals only the current top card, on the table itself, unchanged from
// this issue's own scope.
//
// #742: hidden (kept in the DOM, `visibility: hidden`, so its width never moves the columns beside
// it) whenever it isn't useful — the stack is empty, the dilemma hand is closed, and no dilemma is
// being dragged — and shown again the moment any one of those stops being true, the same
// `visibility`/`pointerEvents` pattern the closed hand's own fan uses (`CardHand.tsx`).
// `visibility: hidden` alone already keeps it out of the accessibility tree, so no separate
// `aria-hidden` is needed.
//
// #1208: the stack of the facing phase draws as a row as wide as `computeAttemptLayout` gives it
// (`stackWidth`), as tall as the mission card. `dilemmaStack[0]`, the dilemma being faced, sits on
// the left and in front, a whole card; each later card sits face down to its right, one layer
// further back, overlapped to fit (`offsetFor`). The zone is the top card and at most a fifth of
// its width more (#1218), so the cards behind it show as slivers. It keeps the one
// `dilemmaStack` drop target: nothing reorders the stack in this phase, so it has no slots.
//
// #1190: this row is the stack of the facing phase only. In the dilemma choice every card is face
// up, and `DilemmaStackFaceUp` below draws the stack instead, with a drop target per card.

// The height of a mission column with the ship rows `useMissionScale` reserves, on a desktop (#992)
// and on a touch screen. Defined once at module level, so the hook's effect does not run again on
// every render.
const desktopMissionColumnHeight = (scale: number): number =>
  missionColumnHeight(scale, true, DESKTOP_RESERVED_SHIP_ROWS);
const touchMissionColumnHeight = (scale: number): number =>
  missionColumnHeight(scale, false, TOUCH_RESERVED_SHIP_ROWS);

// Measures every droppable again while the attempt layout is parked (#1342). The full table mounts
// mid-drag, and dnd-kit measures each droppable as it registers, before the mission scale and the
// bottom row size themselves, so it measures again on each change of the sizes, a frame after it
// commits.
function RemeasureDroppables({ sizes }: { sizes: unknown[] }) {
  const { measureDroppableContainers } = useDndContext();
  const key = JSON.stringify(sizes);
  useEffect(() => {
    const frame = requestAnimationFrame(() => measureDroppableContainers([]));
    return () => cancelAnimationFrame(frame);
  }, [key, measureDroppableContainers]);
  return null;
}

// The parts that make the dilemma stack a drop target, shared by the facing phase's fan and the
// face-up stack of the dilemma choice (#1190). Only one of the two is mounted at a time, so
// `dilemmaStack` stays one droppable.
function useDilemmaStackZone(overARowSlot = false) {
  const { setNodeRef, isOver } = useDroppable({ id: 'dilemmaStack' });
  const draggedType = useDraggedCardType();
  const highlight = highlightState('dilemmaStack', draggedType, isOver || overARowSlot);
  const landedNonce = useLandedNonce('dilemmaStack');
  return { setNodeRef, highlight, landedNonce };
}

// How far above the bottom edge of a dilemma the bot label sits: just above the text box (#1519).
const BOT_LABEL_BOTTOM = 0.45;

const dilemmaStackLabel = (count: number, choseNone = false) =>
  choseNone && count === 0
    ? 'Dilemma stack, no dilemmas chosen, tap to open'
    : `Dilemma stack, ${count} card${count === 1 ? '' : 's'}, tap to open`;

function DilemmaStackPile({
  stack,
  onOpen,
  onReveal,
  visible,
  width,
  height,
  cardWidth,
  botLabel = null,
  onDismissBotLabel,
  resolvePreview = null,
  resolved = false,
  resolvePending = false,
  onResolve,
  selectAgain = null,
  onSelectAgain,
  replacePicks = [],
  onReplacePick,
  abilities = [],
  choseNone = false,
}: {
  stack: CardInstance[];
  onOpen: () => void;
  onReveal: () => void;
  visible: boolean;
  // The bot chose no dilemmas at Start (#1536): the empty outline reads "No dilemmas chosen".
  choseNone?: boolean;
  // The sizes of `computeAttemptLayout` (#1208): the zone, and one whole card.
  width: number;
  height: number;
  cardWidth: number;
  // The bot's choice for the revealed top card, in a bot game (#1519), or null for none.
  botLabel?: string | null;
  onDismissBotLabel?: () => void;
  // The preview of the bot's Resolve of the revealed top card (#1589), or null for no Resolve, and
  // whether it is done. The button reads "Resolved", disabled, until the next card is revealed.
  resolvePreview?: string | null;
  resolved?: boolean;
  // The player's choice is not made yet (#1593): the preview reads the task, and the button is disabled.
  resolvePending?: boolean;
  onResolve?: () => void;
  // Let's Try That Again in the core (#1847): its name, or null when it cannot select again.
  selectAgain?: string | null;
  onSelectAgain?: () => void;
  // Dessert Disaster's swaps (#1847): each selected personnel and [Stf] personnel it may put in its place.
  replacePicks?: { from: string; to: string; text: string }[];
  onReplacePick?: (from: string, to: string) => void;
  // The "while facing a dilemma" abilities of the core (#1959), Security Drills: each card's button, and its picks of
  // a personnel and a skill. The page offers them only while the revealed dilemma is unresolved.
  abilities?: { key: string; name: string; title: string; picks: { key: string; text: string; onPick: () => void }[] }[];
}) {
  const { setNodeRef, highlight, landedNonce } = useDilemmaStackZone();
  // The list of Dessert Disaster's swaps, open or closed. A new snapshot has its own swaps.
  const [replaceOpen, setReplaceOpen] = useState(false);
  // The key of the ability whose picks are open, or null.
  const [abilityOpen, setAbilityOpen] = useState<string | null>(null);
  const count = stack.length;
  const topCard = stack[0];
  const revealed = topCard?.face === 'up';
  const offset = offsetFor(count, cardWidth, width, cardWidth);
  // The bot label hides during a drag, so it never floats where the dragged top card was.
  const dragActive = useDraggedCardType() !== null;

  return (
    <div
      ref={setNodeRef}
      data-zone="dilemmaStack"
      data-highlight={highlight}
      data-landed={landedNonce !== null || undefined}
      style={{ width, height, visibility: visible ? 'visible' : 'hidden', pointerEvents: visible ? 'auto' : 'none' }}
      className={`relative rounded-lg ${highlightClassName(highlight)}`}
    >
      <LandedRing nonce={landedNonce} />
      {/* Covers the whole box underneath the row (below), so a tap anywhere the row doesn't
          cover still opens the panel. Once the top card is revealed, `DilemmaStackTopCard`
          below carries the same label as the control the player actually sees and taps, so this
          one is hidden from the accessibility tree — it stays clickable for the row's own
          non-interactive back-card area, just not separately announced. */}
      <button
        type="button"
        onClick={onOpen}
        aria-label={dilemmaStackLabel(count, choseNone)}
        aria-hidden={revealed || undefined}
        tabIndex={revealed ? -1 : undefined}
        className="absolute inset-0 w-full h-full rounded-lg focus:outline-hidden"
      >
        {count === 0 && (
          <div className="pointer-events-none w-full h-full rounded-lg border-2 border-dashed border-white/20 flex items-center justify-center text-text-muted text-[10px] text-center leading-tight px-1">
            {choseNone ? 'No dilemmas chosen' : 'Dilemma stack'}
          </div>
        )}
      </button>
      {stack.map((card, i) =>
        i === 0 && revealed ? (
          <DilemmaStackTopCard key={card.id} topCard={card} count={count} onOpen={onOpen} zIndex={count - i} cardWidth={cardWidth} />
        ) : (
          <img
            key={card.id}
            data-card-id={card.id}
            src="/cardimages/cardback.jpg"
            width={120}
            height={167}
            alt={i === 0 ? 'Face-down dilemma stack' : ''}
            className="pointer-events-none absolute bottom-0 rounded-lg shadow-lg h-auto"
            style={{ ...cardBorderStyle(cardWidth), width: cardWidth, left: i * offset, zIndex: count - i }}
          />
        )
      )}
      <span className="absolute -top-1 -right-1 flex items-center gap-0.5 rounded-full bg-black/50 px-1 text-text-primary leading-none pointer-events-none" style={{ height: 14, zIndex: count + 1 }}>
        <DilemmaIcon />
        {count > 0 && <span className="text-[8px] font-bold">{count}</span>}
      </span>
      {/* #1519: the bot's choice for the dilemma faced, on the right of the card's art, above its
          text box. A sibling painted above the top card, so a tap dismisses it and never reaches
          the card: no panel, no drag, no preview. Hidden while the top card drags. */}
      {revealed && botLabel && !dragActive && (
        <button
          type="button"
          data-testid="dilemma-bot-label"
          onClick={onDismissBotLabel}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          aria-label={`Bot's choice: ${botLabel}, tap to dismiss`}
          title="Tap to dismiss"
          className="absolute rounded-md bg-black/90 ring-1 ring-white/70 shadow-md px-1 py-0.5 text-left text-[9px] font-semibold leading-tight text-text-primary focus:outline-hidden"
          style={{
            ...NO_CALLOUT_STYLE,
            right: Math.max(0, width - cardWidth) + 3,
            bottom: Math.round(cardWidth * 1.39 * BOT_LABEL_BOTTOM),
            maxWidth: Math.max(40, cardWidth * 0.8),
            zIndex: count + 2,
          }}
        >
          {botLabel}
        </button>
      )}
      {/* #1589: the Resolve's preview and its button, over the text box of the top card, below the bot
          label. Siblings painted above the top card, with the label's guards, so a tap never starts a
          drag or opens the panel. Hidden while the top card drags. */}
      {revealed && (resolvePreview || abilities.length > 0) && !dragActive && (
        <div
          className="absolute flex flex-col items-start gap-0.5"
          style={{ left: 3, bottom: 3, maxWidth: Math.max(40, cardWidth - 6), zIndex: count + 2 }}
        >
          {resolvePreview && (
          <>
          <span
            data-testid="dilemma-resolve-preview"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            className="rounded-md bg-black/90 ring-1 ring-white/40 px-1 py-0.5 text-[9px] leading-tight text-text-primary"
            style={NO_CALLOUT_STYLE}
          >
            {resolvePreview}
          </span>
          <button
            type="button"
            data-testid="dilemma-resolve"
            onClick={onResolve}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            disabled={resolved || resolvePending}
            aria-label={resolved ? 'Resolved' : `Resolve: ${resolvePreview}`}
            className="rounded-md bg-accent ring-1 ring-white/70 shadow-md px-1.5 py-0.5 text-[9px] font-semibold leading-tight text-white disabled:bg-black/80 disabled:text-text-muted focus:outline-hidden"
            style={NO_CALLOUT_STYLE}
          >
            {resolved ? 'Resolved' : 'Resolve'}
          </button>
          </>
          )}
          {!resolved &&
            abilities.map((ability) => (
              <Fragment key={ability.key}>
                <button
                  type="button"
                  data-testid="dilemma-ability"
                  aria-expanded={abilityOpen === ability.key}
                  title={ability.title}
                  onClick={() => setAbilityOpen((open) => (open === ability.key ? null : ability.key))}
                  onPointerDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  className="rounded-md bg-black/90 ring-1 ring-white/70 shadow-md px-1.5 py-0.5 text-[9px] font-semibold leading-tight text-text-primary focus:outline-hidden"
                  style={NO_CALLOUT_STYLE}
                >
                  {ability.name}
                </button>
                {abilityOpen === ability.key &&
                  ability.picks.map((pick) => (
                    <button
                      key={pick.key}
                      type="button"
                      data-testid="dilemma-ability-pick"
                      onClick={() => {
                        setAbilityOpen(null);
                        pick.onPick();
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      className="rounded-md bg-black/90 ring-1 ring-white/40 px-1 py-0.5 text-left text-[9px] leading-tight text-text-primary focus:outline-hidden"
                      style={NO_CALLOUT_STYLE}
                    >
                      {pick.text}
                    </button>
                  ))}
              </Fragment>
            ))}
          {selectAgain && !resolved && (
            <button
              type="button"
              data-testid="dilemma-select-again"
              onClick={onSelectAgain}
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              aria-label={`${selectAgain}: select again`}
              title="Destroy it to ignore the results and select again"
              className="rounded-md bg-black/90 ring-1 ring-white/70 shadow-md px-1.5 py-0.5 text-[9px] font-semibold leading-tight text-text-primary focus:outline-hidden"
              style={NO_CALLOUT_STYLE}
            >
              Select again
            </button>
          )}
          {replacePicks.length > 0 && !resolved && (
            <>
              <button
                type="button"
                data-testid="dilemma-replace-pick"
                aria-expanded={replaceOpen}
                onClick={() => setReplaceOpen((open) => !open)}
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                className="rounded-md bg-black/90 ring-1 ring-white/70 shadow-md px-1.5 py-0.5 text-[9px] font-semibold leading-tight text-text-primary focus:outline-hidden"
                style={NO_CALLOUT_STYLE}
              >
                Dessert Disaster
              </button>
              {replaceOpen &&
                replacePicks.map((choice) => (
                  <button
                    key={`${choice.from}-${choice.to}`}
                    type="button"
                    data-testid="dilemma-replace-pick-choice"
                    data-from={choice.from}
                    data-to={choice.to}
                    onClick={() => {
                      setReplaceOpen(false);
                      onReplacePick?.(choice.from, choice.to);
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="rounded-md bg-black/90 ring-1 ring-white/40 px-1 py-0.5 text-left text-[9px] leading-tight text-text-primary focus:outline-hidden"
                    style={NO_CALLOUT_STYLE}
                  >
                    {choice.text}
                  </button>
                ))}
            </>
          )}
        </div>
      )}
      {/* #1080: 24 px, the size of the pile buttons, with an opaque fill and a solid ring so it
          reads against the card back. A sibling of the tap-to-open button, painted above it, so a
          tap here flips the top card and never opens the panel. */}
      {count > 0 && !revealed && (
        <button
          type="button"
          onClick={onReveal}
          aria-label="Reveal top dilemma"
          className="absolute -bottom-1 -left-1 w-6 h-6 rounded-full bg-black/90 border border-white shadow-md flex items-center justify-center text-text-primary focus:outline-hidden"
          style={{ zIndex: count + 1 }}
        >
          <RevealIcon className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

// Issue #1190: the dilemma stack of the dilemma choice (`Attempt.phase === 'choose'`), in the
// middle of the attempt layout. Every card shows its own face as the art crop of a table card
// (#1221), the crop of the placed-on column, left to right in stack order, the
// first dilemma faced first, edge to edge while they fit the width and overlapped past that, a
// later card on top. Each card previews on a hold or a hover, opens the stack's panel on a tap, and
// drags off the stack, as the revealed top card of the fan does. The zone shows even when it is
// empty: `dilemmaStackVisible` (#742) applies only to the fan.
//
// #1204: a line above the cards labels the two ends, "First" and "Last", and each card
// is a drop target of its own (`DilemmaStackRowSlot`), so a drop puts a dilemma between two cards.
// A marker shows where, from the same rule the drop reads (`dilemmaStackRowInsertPoint`), as the
// marker of the stack's panel does (#956).
function DilemmaStackFaceUp({
  stack,
  onOpen,
  width,
  height,
  cardWidth,
  cardHeight,
  wholeCards,
}: {
  stack: CardInstance[];
  onOpen: () => void;
  width: number;
  height: number;
  cardWidth: number;
  cardHeight: number;
  // With a fine pointer each card is the whole card, frame, cost and game text (#1498); on touch
  // the art crop of a table card (#1221).
  wholeCards: boolean;
}) {
  const { active, over } = useDndContext();
  const overId = over ? String(over.id) : null;
  const { setNodeRef, highlight, landedNonce } = useDilemmaStackZone(dilemmaStackRowTarget(overId) !== null);
  const draggedType = useDraggedCardType();
  const count = stack.length;
  const offset = offsetFor(count, cardWidth, width, cardWidth);
  const insert =
    draggedType === 'dilemma'
      ? dilemmaStackRowInsertPoint(
          stack.map((card) => card.id),
          active ? cardIdOfDraggable(active.id) : null,
          overId
        )
      : null;
  const markLeft = insert === null ? 0 : insert.boundary >= count ? (count - 1) * offset + cardWidth : insert.boundary * offset;

  return (
    <div
      ref={setNodeRef}
      data-zone="dilemmaStack"
      data-highlight={highlight}
      data-landed={landedNonce !== null || undefined}
      style={{ width, height }}
      className={`relative rounded-lg ${highlightClassName(highlight)}`}
    >
      <LandedRing nonce={landedNonce} />
      {/* Covers the space the cards leave, so a tap there opens the panel too. Each card carries
          the same label, so this one is hidden from the accessibility tree once a card shows. */}
      <button
        type="button"
        onClick={onOpen}
        aria-label={dilemmaStackLabel(count)}
        aria-hidden={count > 0 || undefined}
        tabIndex={count > 0 ? -1 : undefined}
        className="absolute inset-0 w-full h-full rounded-lg focus:outline-hidden"
      >
        {count === 0 && (
          <div className="pointer-events-none w-full h-full rounded-lg border-2 border-dashed border-white/20 flex items-center justify-center text-text-muted text-[10px] text-center leading-tight px-1">
            Dilemma stack
          </div>
        )}
      </button>
      {count > 0 && (
        // The right label keeps clear of the count badge in the corner. With whole cards the line
        // sits above the zone, in the band above the body, so the cards fill the zone's height and
        // their top is level with the mission card's (#1505); on touch it sits inside the zone.
        <div
          data-testid="dilemma-stack-end-labels"
          className="absolute left-0 right-0 flex flex-row justify-between items-center pr-7 pointer-events-none text-[10px] font-bold uppercase tracking-wide text-text-secondary leading-none whitespace-nowrap"
          style={{ top: wholeCards ? -ATTEMPT_STACK_LABEL_HEIGHT : 0, height: ATTEMPT_STACK_LABEL_HEIGHT }}
        >
          <span>{DILEMMA_STACK_CHOICE_END_LABELS.first}</span>
          <span>{DILEMMA_STACK_CHOICE_END_LABELS.last}</span>
        </div>
      )}
      {stack.map((card, i) => (
        <DilemmaStackTopCard
          key={card.id}
          topCard={card}
          count={count}
          onOpen={onOpen}
          zIndex={i + 1}
          cardWidth={cardWidth}
          left={i * offset}
          cropHeight={wholeCards ? undefined : cardHeight}
          wholeHeight={wholeCards ? cardHeight : undefined}
        />
      ))}
      {/* The drop targets: the part of each card no later card covers, and the last card split in
          two halves, the right one the end of the stack. */}
      {stack.map((card, i) => (
        <DilemmaStackRowSlot
          key={card.id}
          id={dilemmaStackRowSlotId(card.id)}
          left={i * offset}
          width={i === count - 1 ? cardWidth / 2 : offset}
        />
      ))}
      {count > 0 && (
        <DilemmaStackRowSlot id={DILEMMA_STACK_ROW_END} left={(count - 1) * offset + cardWidth / 2} width={cardWidth / 2} />
      )}
      {insert && (
        <div
          data-testid="dilemma-stack-insert-indicator"
          data-slot={insert.slot}
          aria-hidden="true"
          className="absolute bottom-0 w-1 -translate-x-1/2 rounded-full bg-accent pointer-events-none"
          style={{ left: markLeft, height: cardHeight, zIndex: count + 2 }}
        />
      )}
      <span className="absolute -top-1 -right-1 flex items-center gap-0.5 rounded-full bg-black/50 px-1 text-text-primary leading-none pointer-events-none" style={{ height: 14, zIndex: count + 1 }}>
        <DilemmaIcon />
        {count > 0 && <span className="text-[8px] font-bold">{count}</span>}
      </span>
    </div>
  );
}

// One drop target of the face-up row (#1204). It takes no pointer events, so a press still
// reaches the card under it; dnd-kit finds it by its rect.
function DilemmaStackRowSlot({ id, left, width }: { id: string; left: number; width: number }) {
  const { setNodeRef } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      data-zone={id}
      aria-hidden="true"
      className="absolute top-0 bottom-0 pointer-events-none"
      style={{ left, width }}
    />
  );
}

// The localStorage key of the saved practice game (#976). A fixture route keeps its game under
// its own key, so a fixture visit never overwrites the player's game.
const PRACTICE_GAME_KEY = 'practiceGame';
const practiceGameKey = (fixture: string | null) => (fixture ? `${PRACTICE_GAME_KEY}:fixture=${fixture}` : PRACTICE_GAME_KEY);

// Issue #1125: the open hand draws as an arc between the draw deck and the dilemma pile. The
// open dilemma hand draws as the same arc, in the same gap (#1150).
const HAND_ARC_BETWEEN = { left: '[data-testid="draw-pile"]', right: '[data-testid="dilemma-pile-group"]' };
// Issue #1489: each closed hand is a small fan on the box of the core and the brig, the dilemma hand
// at its right end, and the hand at its left end in the dilemma choice and in the middle of the
// screen elsewhere (#1496).
const CLOSED_FAN_ANCHOR = '[data-testid="flat-rows"]';
// The content column's `p-4`.
const CONTENT_PADDING = 16; // px

// The `nameCard` step of a card's "when you play" effect (#1789), or undefined: a placed card with one shows its name
// badge in a card list panel, where a tap names it again.
const playNameStepOf = (c: CardInstance): NameCardStep | undefined => {
  const model = c.card ? playModelOf(cardDisplayName(c.card)) : undefined;
  return model?.steps.find((s): s is NameCardStep => s.kind === 'nameCard');
};

function PracticeDrawContent() {
  const searchParams = useSearchParams();
  const fixture = searchParams.get('fixture');
  // Each fixture deals the same table on every load and keeps its game under
  // `practiceGame:fixture=<value>` (`practiceGameKey`); `?reset=1` deals it again.
  // `?fixture=1` deals a plain new game: the missions, no hand (#1115), and the rest of the deck in
  // the draw deck and the dilemma pile; the brig, the core, the dilemma stack and the ship rows are
  // empty, and the turn column shows "Draw 7" (`draw-opening-hand`).
  // `?fixture=piles` (#802) deals the same fixture deck as `?fixture=1`, then places a big
  // away team and a crewed ship, for the card list panel checks (`resetWithPiles`). In deck order, with
  // no shuffle: mission 0, Moab IV, a planet mission, holds the away team of 20; mission 1, Angel I, a
  // planet mission, has an empty ship row (`practice_drag.sh card-39 ship-row-1` puts a ship there);
  // mission 2, Bilana System, a space mission, holds the ship with a crew of 12, one event placed on it
  // and 3 dilemmas under it, shown as slivers. The brig holds 2 personnel, the core 4 events, and the
  // dilemma stack is empty. The hand of 7 (`FIXTURE_HAND`): the Tricorder (`card-1`), two events
  // (`card-7`, `card-8`), two interrupts (`card-9`, `card-10`) and two ships (`card-39`, `card-40`).
  const isPilesFixture = fixture === 'piles';
  // `?fixture=costs` (#1654) deals the piles table with the cards of the cost models added: Borg
  // Nanoprobes, Goran and the cards of the later models in the hand, and a Borg in the ship's crew
  // (`PRACTICE_COSTS_TSV`, `PRACTICE_COSTS_LATE_HAND`). The cards of the piles deal keep their ids.
  // `?fixture=resolving` (#1728) deals the costs table with These Are The Voyages already resolving:
  // moved from the hand into the resolving zone, charged 1 and logged "Played These Are The Voyages
  // (cost 1)", so the page opens on its resolve prompt.
  const isResolvingFixture = fixture === 'resolving';
  // `?fixture=recall` (#1764) deals the costs table with Miracle Working and Vidiian Organ Bank in the
  // discard pile, with the last ids (`PRACTICE_RECALL_TSV`, `extraDiscard`). Open the discard pile's panel
  // and drag one up to the Play target: Miracle Working plays at cost 2; Vidiian Organ Bank is refused
  // until two missions are complete (`mission-toggle-<i>`), then plays at cost 1.
  const isRecallFixture = fixture === 'recall';
  const isCostsFixture = fixture === 'costs' || isResolvingFixture || isRecallFixture;
  // `?fixture=attributes` (#1666) deals the piles table with a [TN] personnel in the ship's crew and
  // Dark Dissension in the core, for the arrows of the attribute bands (`PRACTICE_ATTRIBUTES_TSV`, and
  // Storil after Kira, `PRACTICE_ATTRIBUTES_STORIL_TSV`). With "Apply card text to attributes" on, Kira's
  // band in the crew panel shows Integrity with a red down arrow and Cunning with a green up arrow, and the
  // ship's band its Range +1 (Soliton Wave) with a green up arrow.
  const isAttributesFixture = fixture === 'attributes';
  // `?fixture=completion` (#1757) deals the piles table with the five missions whose completion acts on the
  // player's cards, and Population 9 Billion - All Borg in the draw deck (`PRACTICE_COMPLETION_TSV`). It has
  // no headquarters.
  const isCompletionFixture = fixture === 'completion';
  // `?fixture=set67` (#1828) deals the piles table with Cheron, Caldos IV and Crescent Nebula, the missions of set 67.
  const isSet67Fixture = fixture === 'set67';
  // `?fixture=missions` (#1754) deals the piles table with the two missions whose text spends counters in slots 0
  // and 1, a [TOS] personnel at the end of the hand, and two personnel the slot-1 mission downloads
  // (`PRACTICE_MISSIONS_TSV`, which names them): Bilana System stays in slot 2, with Metron Arena and Curnab Sector
  // after it, and a play of Robert Tomlinson into the slot-0 away team offers that mission's spend.
  const isMissionsFixture = fixture === 'missions';
  // `?fixture=turnstart` (#2162) deals a plain new game, as `?fixture=1` does, of `PRACTICE_TURNSTART_TSV` and in its
  // order, with no shuffle of the draw deck or the dilemma pile, so Draw 7 deals the same hand every time. Its
  // missions are Ceti Alpha V Forge Settlement, Boreth Place of Questions and Qo'noS Heart of the Empire, then
  // Ferenginar Financial Hub and Kreetassa Perform Intricate Ritual (#2175); To Rule in Hell and Kahless are the last
  // two cards of the draw deck, Felicium above them, the Rituals Alvera Tree Ritual and Klingon Tea Ceremony above
  // Felicium, and Levin (#2148) the top card. Draw 7 deals Levin into the hand and offers the Forge Settlement, Boreth,
  // Kreetassa and Levin chips; Use on Forge Settlement asks for a discard and puts To Rule in Hell in the hand; Use on
  // Levin discards him and downloads Felicium; Use on Kreetassa downloads up to both Rituals, the first picked into the
  // core and the other to the discard pile; after Next turn the Forge Settlement chip shows again and Boreth's,
  // Kreetassa's and Levin's, of the first turn only, do not.
  const isTurnStartFixture = fixture === 'turnstart';
  // `?fixture=playable` (#1856) deals the piles table with Earth Cradle of the Federation on the crewed ship's
  // slot, a [Rom] ship on another, and four cards at the end of the hand, for the play-place highlight
  // (`PRACTICE_PLAYABLE_TSV`). A drag of Deanna Troi glows on `mission-on-2` and the Relativity's crew, Tomek
  // on Haakona's crew, the Reliant on `ship-row-2`; Shuttlepod One, with no Enterprise, shows the plain highlight.
  // Two ships are damaged (#2188, `PRACTICE_PLAYABLE_DAMAGE_TSV`): in the discard segment the "Damage" chip shows for
  // U.S.S. Galaxy at Earth, a headquarters, and not for Haakona at Metron Arena. Tosk Noble Prey in the Relativity's
  // crew (#2189) offers his mandatory "lose 5 points" there too, with no Skip.
  const isPlayableFixture = fixture === 'playable';
  // `?fixture=kmtar` (#1762) deals the piles table with five missions whose non-headquarters ones require
  // Diplomacy, and K'mtar at the end of the hand, so a play of him offers the download (`PRACTICE_KMTAR_TSV`).
  // The three events it adds to the draw deck shift the ids after them.
  const isKmtarFixture = fixture === 'kmtar';
  // `?fixture=tain` (#1800) deals the piles table with five missions whose non-headquarters ones require
  // Intelligence, and Enabran Tain "Retired" Spymaster at the end of the hand, for his "when you play" effect,
  // with its condition met, and after him the cards of `PRACTICE_TAIN_HAND`. The piles cards keep their ids.
  const isTainFixture = fixture === 'tain';
  // `?fixture=dissident` (#1763) deals the piles table with The New Resistance in the core, a Dissident at the
  // end of the hand and another on top of the draw deck (`PRACTICE_DISSIDENT_TSV`, `extraDrawTop`): a play of
  // Leeta, of cost 0, offers the reveal, and Damar then plays at cost 1. Her play also opens her "when you
  // play" discard step (#1808).
  const isDissidentFixture = fixture === 'dissident';
  // `?fixture=orders` (#1866) deals the piles table with three events with an order in the core, Damar and a [Fer]
  // personnel in the crew at Bilana System, and a [Car] ship at the end of the hand, and Renewal Scroll in the
  // core with Kira Nerys The Intendant in the discard pile, Foresight in the core with Seven of Nine Efficient
  // Analyst and a [Bor] personnel in the crew (#2017), Borg Nanoprobes in the crew with Limited Welcome, a dilemma,
  // at the end of the core (#2013), and Three of Nine Tactician Drone (#2015) in that crew (`PRACTICE_ORDERS_TSV`).
  // After "Go to orders" the core cards, and Damar, Seven, Borg Nanoprobes, Three of Nine and Two of Nine in the crew
  // panel, show the "Order" badge. For #2020, Furel Resistance Scout, two Bajoran Resistance personnel and a
  // Genetically Enhanced one follow in the crew, and They're Still Coming Through! ends the core: their orders lose 5
  // points, so they show no "Order" badge until the score is above 0. B'Elanna Torres Straightforward Engineer (#2019)
  // follows them, and the ship holds, after the piles deal's placed event, Crippling Attack and Pierce Their Defenses
  // (`PRACTICE_ORDERS_ON_SHIP_TSV`): her order offers those two Damage cards. Dukat (#2016) follows her, and Two of
  // Nine Transtator Drone follows, before Sulan (#2022): his order chooses one of three effects (#2018).
  // Seven's second order (#2023) exchanges a card of the hand with the top card of the draw deck.
  // For #2024, Data From the City of Rateg and Roger Korby follow Two of Nine in the crew; their orders name a card,
  // which shows "Named: …" on the card in the crew panel.
  // For #2021, Geordi La Forge Battleship Engineer and Brunt FCA Liquidator follow Korby in the crew: their orders return
  // them to hand, Geordi's to place the ship at another mission, Brunt's to destroy an event.
  const isOrdersFixture = fixture === 'orders';
  // `?fixture=triggers` (#1904) deals the piles table with VIP Welcome in the core, Enrique Muniz in the crew at
  // Bilana System, U.S.S. Enterprise-E Federation Envoy on the ship row of Moab IV, and a [DS9] Cardassian in hand
  // (`PRACTICE_TRIGGERS_TSV`). A double-tap on Moab IV offers the Envoy's score (`trigger-offer`); a play of Garak
  // offers VIP Welcome's draw and Enrique's.
  const isTriggersFixture = fixture === 'triggers';
  // `?fixture=unique` (#1821) deals the piles table with a second copy of a unique personnel in play, of one in
  // the discard pile, and two copies each of a "(limit one per mission)" and a "(limit one per ship)" event
  // (`PRACTICE_UNIQUE_TSV`). With "Check uniqueness and limits" on, a play of the second Yarka warns, the second
  // Vina does not, the second Roadblock or Leader warns on the mission card or ship that holds the first, and
  // Julian Bashir Medical Staffer warns, since Julian Bashir Nostalgic Doctor of the same card title is in play (#1944).
  const isUniqueFixture = fixture === 'unique';
  // `?fixture=downloads` (#1810) deals the piles table with Opaka Kai of Bajor and Jean-Luc Picard Vintner at the
  // end of the hand, whose plays download into hand, and two [Baj] personnel on top of the draw deck, then the
  // rest of `PRACTICE_DOWNLOADS_TSV`; the draw deck holds [TNG] personnel for Picard. Play Jem'Hadar Attack Ship
  // before Gelnon. The piles cards keep their ids.
  const isDownloadsFixture = fixture === 'downloads';
  // `?fixture=60s` (#1826) deals the piles table with Blue Skies in the core, and Tavana, Qartum, The Crossing and a
  // Federation personnel at the end of the hand, and their downloads on top of the draw deck (`PRACTICE_60S_TSV`).
  // The counters read "capped at 7 (Blue Skies)".
  const is60sFixture = fixture === '60s';
  // `?fixture=permissions` (#1916) deals the piles table with Particle 010 at the end of the hand and Rule of
  // Acquisition #6 in the core, for the warnings of a play requirement and of a spend of counters to draw
  // (`PRACTICE_PERMISSIONS_TSV`). With "Check uniqueness and limits" on, a play of Particle 010 into the core
  // shows a `charge-warning` with `data-rule="playRequirement"`, and a draw from the draw deck one with
  // `data-rule="spendToDraw"`. With no Ba'ku Planet in play, a drag of Anij makes no slot glow, and her play
  // warns with `data-rule="playPlace"`.
  const isPermissionsFixture = fixture === 'permissions';
  // `?fixture=attempt` (#1169) deals the piles table, the same cards and ids, then starts an attempt at
  // Bilana System with the crewed ship and the popup's defaults: the 12 unstopped crew less the 3
  // dilemmas under the mission, so the strip reads "draw/spend 9". Before that it places 4 cards on
  // Bilana System, face up (`fixtureAttemptPlacedOn`): 2 dilemmas of the pile, then 2 events of the
  // core. It then switches to the facing phase, one phase entry in the log, and moves the top 4
  // dilemmas of the pile into the stack, face down (`fixtureAttemptStack`).
  // `?fixture=attempt-choose` (#1189) places the same cards and starts the same attempt, and stops in
  // the dilemma choice: phase `'choose'`, `drawn` 0, an empty stack and an empty dilemma hand.
  // `?fixture=attempt-trial` (#2170) deals the `?fixture=attempt` table with The Trial Never Ended at the end of the
  // core (`PRACTICE_ATTEMPT_TRIAL_TSV`), for the "about to be overcome" offer of a solo attempt.
  // `?fixture=about-to-fail` (#2196) deals the piles table with Archer IV in place of Moab IV and Five of Twelve in its
  // away team (`PRACTICE_ABOUT_TO_FAIL_TSV`), and starts that away team's attempt there in the facing phase, with the
  // same stack and no placed cards, for the pending fail of Attempt done and its offers.
  const isAttemptTrialFixture = fixture === 'attempt-trial';
  const isAboutToFailFixture = fixture === 'about-to-fail';
  const attemptFixturePhase: AttemptPhase | null =
    fixture === 'attempt' || isAttemptTrialFixture || isAboutToFailFixture ? 'face' : fixture === 'attempt-choose' ? 'choose' : null;
  const isAttemptFixture = attemptFixturePhase !== null;
  // `?fixture=bot` (#1289) deals the piles table as a bot game (`opponent: 'bot'`), with the Chula pile
  // (`chulaPileDeck`) in place of the deck's dilemmas, in pile order, so the 3 dilemmas under Bilana
  // System are Chula dilemmas. It has no `botPile`, so it plays the Chula pile. The game menu shows
  // "<deck> vs the bot (<pile>)" (`game-menu-bot-game`), and Reset deals a bot game again.
  // `?fixture=bot-label` (#1519) deals the same bot table with a Well-Prepared Defenses in the dilemma
  // pile, and starts a bot attempt whose facing stack has it on top, revealed, for the bot's label.
  // `?fixture=bot-resolve-noeffect` (#1589) does the same with a Conflict of Interests, for "No effect",
  // and `?fixture=bot-resolve-choice` (#1593) with a Covert Extraction, for the player's choice, and
  // `?fixture=bot-resolve-pattern` (#1594) with A Pattern of Lies, whose roll the reveal keeps, and
  // `?fixture=bot-resolve-becalmed` (#1628) with Becalmed, whose roll and check the preview names.
  const botRevealFixture = fixture && Object.hasOwn(BOT_REVEAL_FIXTURES, fixture) ? BOT_REVEAL_FIXTURES[fixture] : null;
  // `?fixture=bot-costs` (#1738) deals the `?fixture=bot` table with Ptol at the end of the hand. His play
  // reveals the top four of the bot's dilemma pile, costs 5 less the dual dilemmas among them, and puts the
  // four on the bottom in one `batch`; the page opens the dilemma pile's reveal panel at the bottom on them.
  // `?fixture=bot-roadblock` (#1789) deals it with Self-Replicating Roadblock at the end of the hand instead.
  // `?fixture=bot-orders` (#2026) deals it with Krim and Joachim in the crew, Moab IV completed, a Chula dilemma beneath
  // it and its copy on top of the bot's pile, and a score of 5 (`PRACTICE_BOT_ORDERS_TSV` says why).
  const botExtraTsv = fixture === 'bot-costs' ? PRACTICE_BOT_COSTS_TSV : fixture === 'bot-orders' ? PRACTICE_BOT_ORDERS_TSV : fixture === 'bot-roadblock' ? PRACTICE_BOT_ROADBLOCK_TSV : fixture === 'bot-select-again' ? PRACTICE_BOT_SELECT_AGAIN_TSV : fixture === 'bot-drills' ? PRACTICE_BOT_DRILLS_TSV : fixture === 'bot-responses' ? `${PRACTICE_BOT_RESPONSES_TSV}\n${PRACTICE_BOT_INTERRUPTS_TSV}\n${PRACTICE_BOT_REPLACE_TSV}` : fixture === 'bot-damar' ? PRACTICE_BOT_DAMAR_TSV : null;
  const isBotCostsFixture = botExtraTsv !== null;
  const isBotFixture = fixture === 'bot' || isBotCostsFixture || botRevealFixture !== null;
  const isFixture =
    fixture === '1' ||
    isPilesFixture ||
    isCostsFixture ||
    isAttributesFixture ||
    isCompletionFixture ||
    isSet67Fixture ||
    isMissionsFixture ||
    isTurnStartFixture ||
    isPlayableFixture ||
    isKmtarFixture ||
    isTainFixture ||
    isDissidentFixture ||
    isOrdersFixture ||
    isTriggersFixture ||
    isUniqueFixture ||
    isDownloadsFixture ||
    is60sFixture ||
    isPermissionsFixture ||
    isAttemptFixture ||
    isBotFixture;
  const gameKey = practiceGameKey(isFixture ? fixture : null);
  // `?reset=1` deals a new game instead of the saved one, and the new game replaces the save.
  // Browser checks use it with `?fixture=1` to start from the same table every time.
  const isReset = searchParams.get('reset') === '1';
  const debugTaps = useDebugTaps(searchParams.get('debugTaps'));
  const { data: publicData, loading } = useDataFetching();
  // A playtester's playtest cards join the public cards when they arrive (#1615). A deck resolved by
  // name awaits `completeData`, so it waits for them; the deal effect runs on `publicData` only.
  // The rows stay `any[]`, as `useDataFetching` gives them.
  const data: any[] = useWithPlaytestCards(publicData);
  const playtestSettled = usePlaytestCards().settled;
  const completeData = useCompleteData(data, !loading && playtestSettled);
  const serviceWorkerUpdate = useServiceWorker();
  // The table and its game log (#1065). `gameReducer` runs `tableReducer` and records one log
  // entry per player action, so a handler whose action moves several cards dispatches one `batch`.
  const [game, dispatchGame] = useReducer(gameReducer, initialTableState, initialGameState);
  const table = game.table;
  // Every shuffle result is chosen here, before the dispatch, and the action carries it (#1401), so
  // `tableReducer` calls no random function and a saved undo or redo step holds the same order.
  // The counter of the turn's counters (#1607) is a setting of the device, not of the saved game.
  const [turnCountersOn, setTurnCountersOn] = useLocalStorage<boolean>(TURN_COUNTERS_KEY, false);
  // "Apply card text to attributes" (#1668) is a setting of the device too. It joins each move in
  // `withShuffleOrders`, so the range a move used never changes with it.
  const [cardTextOn, setCardTextOn] = useLocalStorage<boolean>(CARD_TEXT_ATTRIBUTES_KEY, false);
  // Whether a played event that resolves goes to the resolving zone (#1727); the Play target reads it.
  const [resolveEventsOn, setResolveEventsOn] = useLocalStorage<boolean>(RESOLVE_EVENTS_KEY, false);
  // Whether a play or a placement checks uniqueness and the limits per mission and per ship (#1821). It
  // joins each action in `withShuffleOrders`, so the reducer reads no storage; it blocks no move.
  const [checkRulesOn, setCheckRulesOn] = useLocalStorage<boolean>(CHECK_RULES_KEY, false);
  const [pileCarouselOn, setPileCarouselOn] = useLocalStorage<boolean>(PILE_CAROUSEL_KEY, false);
  // The brief chip of the last charge: the index of its entry in the log. It is page state, so a
  // reload does not bring it back. A newer charge replaces it, undo and redo remove it, and it shows
  // only while its entry is of the current turn, so the next turn removes it too.
  const [chargeChip, setChargeChip] = useState<{ entry: number } | null>(null);
  const [countersListOpen, setCountersListOpen] = useState(false);
  // The picker of a choice of personnel (#1712): the charge that offered it and the model's title. It
  // is page state, and the chip's timer does not close it: it stays open until Confirm or Cancel.
  const [personnelChoice, setPersonnelChoice] = useState<{ target: ChargeTarget; source: string } | null>(null);
  // The charge whose download choice (#1762, K'mtar) the picker is for.
  const [downloadChoice, setDownloadChoice] = useState<{ target: ChargeTarget; source: string } | null>(null);
  // A `nameDilemma` cost choice, "+2: name a dilemma" (#1761): the charge, the model and the cost the choice sets,
  // while the picker of a title is open.
  const [dilemmaNaming, setDilemmaNaming] = useState<{ target: ChargeTarget; source: string; cost: number } | null>(null);
  // The card a tap on its name badge in a panel opens the picker for (#1789): a placed card whose play names a card.
  const [renamingId, setRenamingId] = useState<string | null>(null);
  // What a `nameCard` step names (#2024, #1789), "a dilemma", and the titles its picker offers.
  const nameCardOptionsOf = (of: NameCardOf): { what: string; titles: string[] } =>
    of.kind === 'dilemma'
      ? { what: 'a dilemma', titles: nameableDilemmaTitles(table, data) }
      : of.kind === 'dilemmaOrEvent'
        ? { what: 'a dilemma or an event', titles: nameableCardTitles(table, data) }
        : of.kind === 'personnel'
          ? { what: 'a personnel', titles: nameableCardTitles(table, data, 'personnel') }
          : { what: of.text, titles: nameCardTitles(table, of) };
  // The picker of a mission spend's choice (#1754, #2098), open with the slot it spends at.
  const [spendPickerSlot, setSpendPickerSlot] = useState<number | null>(null);
  // `play` marks the panel a play opened on the cards it revealed (#1738).
  const [openReveal, setOpenReveal] = useState<{ pile: DownloadPile; end: 'top' | 'bottom'; ids: string[]; play?: true } | null>(
    null
  );
  // Whether the use of `id` on the charge at `target` is a reveal of the top of the draw deck (#1763).
  const revealTopUse = (target: ChargeTarget, id: string): boolean =>
    entryCharges(game.log, target.entry)
      .find((c) => c.target.move === target.move && c.target.card === target.card)
      ?.uses?.some((u) => u.id === id && u.effect === 'revealTop' && !u.used) ?? false;
  const dispatch = (action: GameAction) => {
    const chosen = withShuffleOrders(table, action, game.log, cardTextOn, checkRulesOn);
    if (actionCharged(chosen) || (actionWarned(chosen) && chosen.type !== 'effectStep')) setChargeChip({ entry: game.log.length });
    // The Enterprise's play aboard itself (#1811) is charged inside the play's own entry, or a new one after a
    // correction, so the chip shows both plays.
    else if (chosen.type === 'effectStep' && !table.resolving) {
      const pending = pendingPlayEffectOf(game);
      if (pending?.stage.steps.some((st) => st.kind === 'download' && st.to.kind === 'playAboardThis'))
        setChargeChip({ entry: pending.target.entry === game.log.length - 1 ? pending.target.entry : game.log.length });
    }
    else if (['undo', 'redo', 'reset', 'resetWithPiles', 'restore'].includes(action.type)) setChargeChip(null);
    // A play that reveals the opponent's dilemma pile (#1738) opens the reveal panel at the bottom of the
    // pile, on the cards it put there, where the player orders them. The panel draws over every other
    // one. An undo or a new game closes that panel, since the cards are no longer at the bottom.
    const revealed = actionReveal(chosen);
    // The New Resistance's reveal (#1763) opens the draw deck's reveal panel on its top card, from which the
    // player drags a revealed Dissident to the table.
    const deckTop = action.type === 'useCard' && revealTopUse(action.target, action.id) ? table.drawDeck[0] : undefined;
    if (revealed.length) setOpenReveal({ pile: 'dilemmaPile', end: 'bottom', ids: revealed, play: true });
    else if (deckTop) setOpenReveal({ pile: 'drawDeck', end: 'top', ids: [deckTop.id], play: true });
    else if (['undo', 'redo', 'reset', 'resetWithPiles', 'restore'].includes(action.type)) {
      setOpenReveal((reveal) => (reveal?.play ? null : reveal));
    }
    dispatchGame(chosen);
  };
  // The panel of a completion effect (#1757): the mission slot whose completion waits on the player's
  // choice. Page state: the mission stays not complete until Confirm or Skip.
  const [completionPanel, setCompletionPanel] = useState<number | null>(null);
  // A completion of a mission with an effect on the player's cards (#1757): Gateway flips at once, every
  // other effect opens its panel. Marking a mission not complete, or one with no effect, is as before.
  const setMissionCompleted = (missionIndex: number, completed: boolean) => {
    const effect = completed && !table.missions[missionIndex]?.completed ? completionEffectOf(table, missionIndex) : undefined;
    if (!effect) {
      dispatch({ type: 'setMissionCompleted', missionIndex, completed });
      return;
    }
    if (effect.kind === 'flip') {
      const flip = flipActions(table, missionIndex);
      dispatch(flip.length ? completionBatch(missionIndex, flip) : { type: 'setMissionCompleted', missionIndex, completed });
      return;
    }
    setCompletionPanel(missionIndex);
  };
  useEffect(() => {
    if (!chargeChip) return;
    const timer = setTimeout(() => setChargeChip(null), CHARGE_CHIP_MS);
    return () => clearTimeout(timer);
  }, [chargeChip]);
  const { drawDeck, hand, discard, core, brig, dilemmaPile, dilemmaHand, dilemmaStack, missions, turn, score } = table;
  const [deckEmpty, setDeckEmpty] = useState(true);
  // The card a press and hold shows in the preview, while the pointer stays down. The preview
  // exists only for a hold: a tap never opens it. A hold never touches `openCrewShipId`: a hold
  // on a ship does not open its crew panel, and a hold on a crew card leaves that panel open.
  const [heldCardId, setHeldCardId] = useState<string | null>(null);
  // The card a mouse rests on (#766), after `HOVER_DELAY_MS`. Kept apart from `heldCardId`, so
  // the release of a mouse hold on a hovered card leaves the preview up until the pointer leaves.
  // The preview shows the held card first, and the hovered card otherwise.
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  // The edge each preview takes, away from the press or hover point (#879).
  const [heldSide, setHeldSide] = useState<PreviewSide>('right');
  const [hoveredSide, setHoveredSide] = useState<PreviewSide>('right');
  // Read by `startHover`, which is memoized: a hover never starts during a drag.
  const draggingRef = useRef(false);
  // The press point and the pressed card's rectangle, recorded at drag start (#774). Read only by
  // `handleDragEnd`, so a ref: it must not cause a render.
  const pressRef = useRef<PressGeometry | null>(null);
  // The last place the pointer was seen, for the check that a hovered card is still under it.
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      pointerRef.current = { x: event.clientX, y: event.clientY };
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  // The range each ship used this turn and its Range on the table (#1635), for the pill of its card.
  // The attributes on the table that differ from the printed ones (#1666), for the arrows of the bands.
  const attributesOnTable = useMemo(
    () =>
      attributesOnTableOf(
        {
          missions: table.missions,
          core: table.core,
          hand: table.hand,
          discard: table.discard,
          brig: table.brig,
          score: table.score,
          rangeUsed: table.rangeUsed,
          attempt: table.attempt,
        },
        cardTextOn
      ),
    [table.missions, table.core, table.hand, table.discard, table.brig, table.score, table.rangeUsed, table.attempt, cardTextOn]
  );
  const rangeUsedInfo = useMemo(
    () => ({
      used: table.rangeUsed,
      ranges: shipRangesOnTable(
        { missions: table.missions, discard: table.discard, core: table.core, brig: table.brig, hand: table.hand },
        table.rangeUsed,
        cardTextOn
      ),
      attributes: attributesOnTable,
    }),
    [table.missions, table.discard, table.core, table.brig, table.hand, table.rangeUsed, cardTextOn, attributesOnTable]
  );
  const cardHold = useMemo(
    () => ({
      startHold: (id: string, side: PreviewSide) => {
        setHeldCardId(id);
        setHeldSide(side);
      },
      endHold: () => setHeldCardId(null),
      startHover: (id: string, side: PreviewSide) => {
        if (draggingRef.current) return;
        setHoveredCardId(id);
        setHoveredSide(side);
      },
      endHover: (id: string) => setHoveredCardId((current) => (current === id ? null : current)),
    }),
    []
  );
  // The server render, and a browser with no `matchMedia`, count as landscape.
  const isPortrait = useMediaQuery('(orientation: portrait)', false);
  // The game menu (#722): open on every load (#781), so a new player finds the game controls.
  // Nothing is stored; the first press outside the menu closes it. `menu=0` in the URL starts
  // it closed (#1028), so a browser check's first drag is not covered by the splash. It is read
  // in the initial state, not in an effect, so the splash never shows for one frame. `controls=1`
  // (#1088) starts it closed too, so the shared link shows the Controls panel over the table.
  const [gameMenuOpen, setGameMenuOpen] = useState(
    () => searchParams.get('menu') !== '0' && searchParams.get('controls') !== '1'
  );
  // Only one hand opens at a time (#604), so one value names the open hand rather than one
  // boolean per hand.
  const [openHand, setOpenHand] = useState<'hand' | 'dilemmaHand' | null>(null);
  // How many times each pile's Shuffle button has run, the `key` that restarts its animation (#786).
  const [shuffleCounts, setShuffleCounts] = useState({ drawDeck: 0, dilemmaPile: 0 });
  const bumpShuffleCount = (location: DownloadPile) =>
    setShuffleCounts((counts) => ({ ...counts, [location]: counts[location] + 1 }));
  const shufflePile = (location: DownloadPile) => {
    dispatch({ type: 'shuffle', location });
    bumpShuffleCount(location);
  };
  const [draggingInstance, setDraggingInstance] = useState<CardInstance | null>(null);
  // The line of the Play target (#1729) while the pointer is above it during a drag that may play,
  // else null. A line, not the pointer, so the page renders only when the pointer crosses it.
  const [playTargetAt, setPlayTargetAt] = useState<number | null>(null);
  // Whether the `DragOverlay` shows the card back rather than the card (#814).
  const [draggingShowsBack, setDraggingShowsBack] = useState(false);
  // The full set of cards this drag moves together (#677): normally just `draggingInstance`
  // itself, but the whole current selection, in the open panel's own order, when the touched
  // card is part of it. `draggingInstance` stays the single card the pointer actually touched —
  // used for the overlay's type context and the "hide the preview/panel during a drag" checks,
  // unchanged from before — while this array drives `handleDragEnd`'s per-card move dispatch and
  // the overlay's card count.
  const [draggingGroup, setDraggingGroup] = useState<CardInstance[]>([]);
  // The zones the last drop moved a card into (#778), each of which plays the landed cue until a
  // timer clears them. A newer drop replaces them at once, with a new nonce to restart the cue.
  const [landedZones, setLandedZones] = useState<LandedZones | null>(null);
  const landedNonceRef = useRef(0);
  const landedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The hold over one card in the core or the brig that places the dragged card on it (#1029).
  // `placeOnHoldRef` mirrors the state, so `handleDragOver` and `handleDragEnd` read the latest
  // value whichever render they were made in.
  const [placeOnHold, setPlaceOnHoldState] = useState<PlaceOnHold>(NO_PLACE_ON_HOLD);
  const placeOnHoldRef = useRef<PlaceOnHold>(NO_PLACE_ON_HOLD);
  const placeOnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [gameLayer, setGameLayer] = useState<HTMLDivElement | null>(null);
  // Issue #717: grows the mission cards, the ship cards, and every card-list-panel card grid past
  // their base pixel size once the game layer (which already tracks the browser's toolbar
  // showing/hiding, `fixed inset-0`) measures more room than the baseline they were tuned
  // against. `viewerCardWidth`/`viewerCardHeight` feed every `CardListPanel` and `CardHand` below; `MissionRow`
  // derives its own ship-row sizes from the same `scale`.
  // Issue #1383: the practice route draws under the home indicator (`viewport-fit=cover`), so the
  // bottom row rises by the bottom safe-area inset, and the table scale measures the safe height.
  // Every inset is 0 off an iPhone.
  const safeArea = useSafeAreaInsets();
  // Issue #1384: the content column pads itself by the side insets too, so every width the scale
  // math works with is the game layer's less both of them.
  const safeAreaSides = safeArea.left + safeArea.right;
  const scale = useTableScale(gameLayer, safeArea.bottom, safeAreaSides);
  const fullscreen = useFullscreen(gameLayer);
  // #1068: keeps room to scroll the browser's toolbar away again after it comes back. In an app
  // added to the home screen it pins the document's scroll at 0 instead (#1155).
  useToolbarScrollRoom(gameLayer, fullscreen.standalone);
  // Every viewer (a card list panel, the open fan) draws its card at 1.5x the table card (#802),
  // up to a fixed width on a desktop (#946).
  const finePointer = useFinePointer();
  const { width: viewerCardWidth, height: viewerCardHeight } = viewerCardSize(scale, finePointer);
  // Issue #828: every card list panel anchors its bottom just above the bottom row.
  const [bottomRow, setBottomRow] = useState<HTMLDivElement | null>(null);
  const panelBottom = usePanelBottomInset(gameLayer, bottomRow);
  // Issue #1029: the core and the brig grow into the free space of the bottom row.
  const [flatRows, setFlatRows] = useState<HTMLDivElement | null>(null);
  const flatRowsWidth = useElementWidth(flatRows);
  // Issue #930: the ship rows take a second and a third row of ships when the gap between the
  // mission rows and the bottom row has room for them.
  const [missionRows, setMissionRows] = useState<HTMLDivElement | null>(null);
  // Issue #992: on a desktop the missions and the ships show the whole card, and grow into a large
  // gap above the bottom row. A phone or a tablet keeps the art crop, and grows it into that gap
  // the same way, never below the table scale.
  const missionScale = useMissionScale(
    finePointer,
    scale,
    gameLayer,
    missionRows,
    bottomRow,
    desktopMissionColumnHeight,
    touchMissionColumnHeight,
    safeAreaSides,
  );
  // Issue #1060: every desktop mission slot reserves the width of a turned mission, as far as the
  // width of the table allows.
  const gameLayerWidth = useElementWidth(gameLayer);
  // Issue #1395: the room of the touch turn and score column, from the top of the game layer down
  // to the top of the bottom row.
  const gameLayerHeight = useElementHeight(gameLayer);
  // Issue #1465: the bottom row grows on a large screen, up to a cap. The full table and the attempt
  // layout share it, so View full table does not resize the row.
  const bottomRowScale = computeBottomRowScale({
    gameLayerWidth,
    gameLayerHeight,
    tableScale: scale,
    desktop: finePointer,
    columnHeight: finePointer ? desktopMissionColumnHeight : touchMissionColumnHeight,
    insetTop: safeArea.top,
    insetBottom: safeArea.bottom,
    insetSides: safeAreaSides,
  });
  const flatWidths = flatRowWidths(flatRowsWidth, core.length, brig.length, bottomRowScale);
  const turnScoreTop = controlsColumnTop(
    (fullscreen.systemExitControl ? 3 : 4) + (finePointer ? 1 : 0),
    fullscreen.isFullscreen && fullscreen.systemControlsInset,
    finePointer
  );
  const shipRows = useShipRowCount(
    missionRows,
    bottomRow,
    shipRowLineHeight(missionScale, finePointer),
    SHIP_ROW_GAP,
    Math.max(0, ...missions.map((slot) => slot.ships.length)),
    shipsPerRow(missionScale),
  );
  // Issue #1164: an attempt in progress shows the attempt layout in place of the mission row, until
  // View full table. Page state, not part of the save: the attempt the player chose the full table
  // for, by its identity (#1189), so a change of phase or a draw keeps the full table, and a new
  // attempt, a restored game, or a reload opens in the attempt layout.
  const attemptKey = attemptViewKey(table.attempt);
  const [fullTableFor, setFullTableFor] = useState<string | null>(null);
  // The choice is cleared when the attempt ends, so a new attempt at the same mission and ship opens
  // in the attempt layout. Adjusted during render on the change of `attemptKey`.
  // Issue #1519: the card ids whose bot label the player dismissed, for the rest of the attempt. Page
  // state, not part of the save, so a reload shows the labels again.
  const [dismissedBotLabels, setDismissedBotLabels] = useState<ReadonlySet<string>>(() => new Set());
  const [prevAttemptKey, setPrevAttemptKey] = useState(attemptKey);
  if (attemptKey !== prevAttemptKey) {
    setPrevAttemptKey(attemptKey);
    if (!attemptKey) setFullTableFor(null);
    setDismissedBotLabels(new Set());
  }
  // Issue #1519: in a bot game's facing phase, the revealed top card of the dilemma stack shows the
  // bot's choice for it. Worked out once per revealed top card, from the table as it stands when the
  // card is revealed, so a stop made while resolving it leaves the label alone.
  const botLabelCardId =
    table.attempt?.botDraw !== undefined && table.attempt.phase === 'face' && dilemmaStack[0]?.face === 'up'
      ? dilemmaStack[0].id
      : null;
  const [botLabel, setBotLabel] = useState<{ id: string; text: string | null } | null>(null);
  if ((botLabel?.id ?? null) !== botLabelCardId) {
    setBotLabel(
      botLabelCardId && table.attempt
        ? {
            id: botLabelCardId,
            text: botLabelOf(table),
          }
        : null,
    );
  }
  const botLabelText = botLabel && !dismissedBotLabels.has(botLabel.id) ? botLabel.text : null;
  const attemptLayoutShows = attemptKey !== null && fullTableFor !== attemptKey;
  // Issue #1728: the resolving event shows in the modal panel, or after View table or Escape as a small
  // card. Page state, not part of the save: an event that starts resolving, a restore, a reload and an
  // undo that brings the event back all open the panel. Adjusted during render on the change of the id.
  // The subject is the card whose play text is resolving: the event, or else the personnel or ship whose
  // "when you play" effect is pending (#1800), derived from the log.
  const pendingPlay = table.resolving ? null : pendingPlayEffectOf(game);
  // The order in progress (#1866), the panel's third subject, derived from the log.
  const pendingOrder = table.resolving ? null : pendingOrderOf(game);
  // A trigger taken whose stages need input (#1904), the panel's fourth subject, derived from the log; and the
  // offers of the last action, which wait while any subject is in progress.
  const pendingTrigger = table.resolving ? null : pendingTriggerOf(game);
  const triggerOffers = pendingTriggersOf(game);
  // The response window of those offers (#2006): the ones the player may take now, and whether Pass ends it.
  const triggerWindow = responseWindowOf(triggerOffers);
  // The picks of a trigger's use that asks for cards first (#2093): a discard from hand, a personnel to prevent for.
  // The pick ends when its offer leaves the window.
  const [triggerChoice, setTriggerChoice] = useState<TriggerUsePick | null>(null);
  const choosingTrigger = triggerChoice ? (triggerWindow?.offers.find((o) => sameTriggerTarget(o.target, triggerChoice.target)) ?? null) : null;
  const triggerCostStep: ResolveStep | undefined =
    triggerChoice && choosingTrigger
      ? triggerUseStepOf(choosingTrigger, table, triggerChoice, setTriggerChoice, (action) => {
          setTriggerChoice(null);
          dispatch(action);
        })
      : undefined;
  // An end-of-turn offer (#1946, #2188): a delayed kill set up this turn, a row or a rule's offer at the end of the
  // turn, takes the turn through discard; offered there, it makes the next-turn button warn, and the turn can still end
  // with it unused.
  const endOfTurn = endOfTurnOffered(game);
  const endOfTurnOffer = triggerOffers.find((o) => o.event.kind === 'turnEnding');
  const resolvingId =
    table.resolving?.id ??
    (pendingPlay
      ? `played-${pendingPlay.target.entry}-${pendingPlay.target.move}-${pendingPlay.target.card}`
      : pendingOrder
        ? `order-${pendingOrder.entry}`
        : pendingTrigger
          ? `trigger-${pendingTrigger.entry}`
          : null);
  const [resolvingCollapsed, setResolvingCollapsed] = useState(false);
  // The orders the table offers (#1866), and the one whose cost the player is choosing, page state: an order whose
  // cost takes a pick (a discard, a stop, a card present) shows that pick in the panel before it is used.
  const availableOrders = availableOrdersOf(game);
  // A cost of several parts (#2012) shows one pick per part that takes one, in order: `picks` holds those made.
  // `option` is the option chosen of a part with options (#2016).
  const [orderChoice, setOrderChoice] = useState<{ id: string; index: number; picks: string[][]; option?: number } | null>(null);
  const choosingOrder = orderChoice
    ? (availableOrders.find((o) => o.instance.id === orderChoice.id && o.model.index === orderChoice.index) ?? null)
    : null;
  const [prevResolvingId, setPrevResolvingId] = useState(resolvingId);
  if (resolvingId !== prevResolvingId) {
    setPrevResolvingId(resolvingId);
    setResolvingCollapsed(false);
  }
  // The step of the resolving event's resolve model (#1739), derived from the log, so an undo and a reload
  // agree: These Are The Voyages and Miracle Working draw free, then put cards of the hand on the bottom.
  // The download choice the picker is for (#1762), read from the log, so an undo that takes the play away
  // closes the picker.
  const downloadChoiceOffer = (() => {
    if (!downloadChoice) return null;
    const charge = entryCharges(game.log, downloadChoice.target.entry).find(
      (c) => c.target.move === downloadChoice.target.move && c.target.card === downloadChoice.target.card
    );
    const choice = charge?.source?.choice;
    return charge && !charge.choiceTaken && charge.source?.title === downloadChoice.source && isDownloadChoice(choice) ? choice : null;
  })();
  // The panel of a stage of an effect (#1863), the resolving event's or the pending "when you play" effect's: one
  // builder for both, by the kind of the stage's first step, each dispatching the one `effectStep` action.
  const anyMissionCompleted = table.missions.some((s) => s.completed === true);
  // `sourceId` is the card whose ability the stage is, for a step that reads it (#1837, an order's choice).
  const stageView = (stage: EffectStage, played: PendingPlayEffect | null, sourceId?: string): ResolveStep | undefined => {
    const step = stage.lead;
    const send = (input: EffectStepInput) => dispatch({ type: 'effectStep', ...input });
    switch (step.kind) {
      case 'draw':
        if (step.count.kind === 'upTo')
          return { step: 'drawUpTo', max: step.count.count, deck: table.drawDeck.length, onDraw: (count) => send({ count }) };
        if (step.count.kind === 'personnelCost')
          return {
            step: 'draw',
            groups: personnelCandidateGroups(table),
            onDraw: (personnelId) => send(personnelId ? { personnelId } : {}),
          };
        return { step: 'draw', groups: [], fixed: drawWanted(step.count, { anyCompleted: anyMissionCompleted }) ?? 0, onDraw: () => send({}) };
      case 'discardFromHand': {
        // A discard of one card to draw (#1745): Downfallen Civilization draws 3 while no mission slot is completed.
        const drawAfter = stepOf(stage.steps.slice(1), 'draw');
        if (drawAfter && step.count === 1)
          return {
            step: 'discardDraw',
            draw: drawWanted(drawAfter.count, { anyCompleted: anyMissionCompleted }) ?? 0,
            hand: table.hand,
            onDiscardDraw: (id) => send({ ids: [id] }),
          };
        // A discard with a test (#1904, Six of Ten) lists only the cards of the hand that pass it.
        const hand = discardableFromHand(step, table.hand);
        return { step: 'discardFromHand', count: handCount(step, hand.length), hand, onDiscard: (ids) => send({ ids }) };
      }
      case 'bottomFromHand':
        return { step: 'bottom', count: handCount(step, table.hand.length), hand: table.hand, onPlace: (ids) => send({ ids }) };
      case 'examine': {
        // The examine of #1809: the top of the draw deck, which stays there until the button.
        const examined = table.drawDeck.slice(0, examineCount(step, table.drawDeck.length));
        const max = examineTakeMax(step, costFactsOf(table, []));
        // An examine that puts the cards back (#2017) has a panel of its own.
        if (step.rest !== 'bottomOrdered')
          return { step: 'examineReplace', examined, rest: step.rest, onApply: (top: string[], bottom: string[]) => send({ take: [], top, bottom }) };
        return {
          step: 'examineTake',
          examined,
          min: examineTakeMin(step, examined.map((c) => c.card), max),
          max,
          takes: (c: CardInstance) => examineTakes(step, c.card),
          ...(step.testText ? { testText: step.testText } : {}),
          onApply: (take: string[], bottom: string[]) => send({ take, bottom }),
        };
      }
      case 'download': {
        if (step.of.kind === 'copyOfCommanded')
          return {
            step: 'download',
            groups: personnelCandidateGroups(table),
            // Second Edition (#1746): the personnel with a copy in the draw deck.
            available: (id) => downloadCopyOf(table, id) !== null,
            onDownload: (personnelId) => send({ personnelId }),
          };
        // The download of #1810: the cards of the draw deck that pass the step's test, in deck order. A download to
        // a place (#1811) takes one card, and the ship it goes aboard, the played card's mission first.
        const of = step.of;
        const to = step.to;
        const max =
          to.kind === 'hand' || to.kind === 'coreAndDiscard' ? downloadMost(step.upTo, { completed: table.missions.filter((s) => s.completed === true).length }) : 1;
        return {
          step: 'downloadCards',
          cards: table.drawDeck.filter((c) => downloadTakes(of, c.card)),
          max,
          testText: of.testText,
          // A counted download with nothing to count (#2022): no card may be taken, and the player ends the stage.
          ...(max === 0 ? { noneText: 'You command no completed mission: nothing to download.' } : {}),
          ...(to.kind === 'hand'
            ? {}
            : {
                placeText:
                  to.kind === 'drawDeckTop'
                    ? 'then place it on top of your draw deck'
                    : to.kind === 'playAboardThis'
                      ? `and play it at cost −${to.discount} aboard this ship`
                      : to.kind === 'thisAwayTeam'
                        ? 'and place it on this planet'
                        : to.kind === 'onThis'
                          ? 'and place it on this card'
                        : to.kind === 'coreAndDiscard'
                          ? 'then place the first you pick in your core and discard the other'
                        : `and place it aboard ${to.text}`,
              }),
          ...(to.kind === 'hand' || to.kind === 'drawDeckTop' || to.kind === 'thisAwayTeam' || to.kind === 'onThis' || to.kind === 'coreAndDiscard' || !played
            ? {}
            : { ships: downloadPlaceShipsOf(table, played, to) }),
          onDownload: (ids: string[], shipId?: string) => send({ ids, ...(shipId ? { shipId } : {}) }),
        };
      }
      case 'score':
        return { step: 'score', points: step.points, onScore: () => send({}) };
      case 'chooseSkill': {
        // Renewal Scroll (#1837): a skill of the card the order placed on its card.
        if (!sourceId) return undefined;
        const card = chooseSkillCardOf(table, sourceId);
        return { step: 'chooseSkill', ...(card ? { card } : {}), skills: chooseSkillOptions(table, sourceId, step), onChoose: (skill) => send({ skill }) };
      }
      case 'chooseAffiliation': {
        // Mitena Haro Planted Observer (#2025): the affiliations of which the player commands three personnel.
        if (!sourceId) return undefined;
        const current = findInstanceAnywhere(table, sourceId)?.instance.keptAffiliation;
        return {
          step: 'chooseAffiliation',
          affiliations: chooseAffiliationOptions(table, step),
          ...(current ? { current } : {}),
          onChoose: (affiliation) => send(affiliation ? { affiliation } : {}),
        };
      }
      case 'chooseOne':
        // Two of Nine Transtator Drone (#2018): the options as buttons; the pick opens the option's first stage.
        return { step: 'chooseOne', options: step.options.map((o) => o.text), onChoose: (option) => send({ option }) };
      case 'removeDamage': {
        // B'Elanna Torres Straightforward Engineer (#2019): a Damage card on the ship the order's card is aboard. A
        // trigger's (#2188): on the ship of the removal of damage at a headquarters, or on a ship at its mission.
        const holder = sourceId ?? pendingTrigger?.target.source;
        if (!holder) return undefined;
        return { step: 'removeDamage', ships: removeDamageShipsOf(table, holder, step), cards: removeDamageCandidates(table, holder, step), onRemove: (ids) => send({ ids }) };
      }
      case 'nameCard':
        // Data From the City of Rateg, Roger Korby (#2024): a dilemma title, or a personnel the player commands; the
        // play of an event on a mission card (#1789): a dilemma or an event.
        return { step: 'nameCard', ...nameCardOptionsOf(step.of), onName: (name) => send({ name }) };
      case 'takeNamedDilemmas':
        // Krim Thoughtful Tactician (#2026): a dilemma of the bot's, and the completed mission its copies go beneath.
        return {
          step: 'takeDilemmas',
          titles: nameableDilemmaTitles(table, data),
          missions: completedMissionSlots(table).map((index) => ({ index, mission: table.missions[index].mission! })),
          onTake: (name, missionIndex) => send({ name, ...(missionIndex === undefined ? {} : { missionIndex }) }),
        };
      case 'revealRemoveDilemmas': {
        // Joachim Sensible Challenger (#2026): the top of the bot's dilemma pile, and the ones removed from the game.
        const { revealed, removed } = revealedDilemmasOf(table);
        return { step: 'revealDilemmas', revealed, removed, onContinue: () => send({}) };
      }
      case 'unchosenOnThis': {
        // Storage Compartment, Heightened Perception (#2177): the event's unchosen dilemmas still on the pile.
        if (!pendingTrigger) return undefined;
        const cards = unchosenCandidatesOf(game, pendingTrigger);
        const count = step.upTo === 'any' ? cards.length : step.upTo;
        const task = step.upTo === 'any' ? `Place any ${step.testText} on this event` : `Place up to ${step.upTo} ${step.testText} on this event`;
        return { step: 'orderCost', task, action: 'Place', count, upTo: true, cards, onPay: (ids) => send({ ids }) };
      }
      case 'examineUnchosen':
        // Cold Calculations (#2177): the event's unchosen dilemmas, shown and left where they are.
        if (!pendingTrigger) return undefined;
        return { step: 'examineDilemmas', cards: unchosenCandidatesOf(game, pendingTrigger), onContinue: () => send({}) };
      case 'fromDiscardToDeck': {
        // Three of Nine Tactician Drone (#2015): up to `upTo` cards of the discard pile, shuffled into the draw deck.
        if (step.to !== 'hand') return { step: 'fromDiscard', max: step.upTo, cards: discardPileCards(table), onTake: (ids) => send({ ids }) };
        // U.S.S. Phoenix (#2197): a card of the test into the hand, one while one is there.
        const cards = fromDiscardCandidates(table, step);
        return {
          step: 'orderCost',
          task: `Take ${step.upTo === 1 ? 'a' : `up to ${step.upTo}`} ${step.testText ?? 'card'} from your discard pile into hand`,
          action: 'Take',
          count: step.upTo,
          ...(cards.length ? {} : { upTo: true as const }),
          cards,
          onPay: (ids) => send({ ids }),
        };
      }
      case 'destroyEvent':
        // "Destroy an event." (#2014): an event in the core or placed on a mission card, or none.
        return { step: 'destroyEvent', events: destroyEventCandidates(table), onDestroy: (id) => send({ ids: id ? [id] : [] }) };
      case 'exchangeTop':
        // Seven of Nine Efficient Analyst (#2023): a hand card for the top card of the draw deck, or none.
        return { step: 'exchangeTop', hand: table.hand, deck: table.drawDeck.length, onExchange: (id) => send(id ? { handId: id } : {}) };
      case 'removeDilemma':
        // Borg Nanoprobes (#2013): a dilemma with no card on it, in the core or on a mission card.
        return { step: 'removeDilemma', cards: removableDilemmasOf(table), onRemove: (id) => send({ ids: [id] }) };
      case 'placeShip': {
        // Geordi La Forge Battleship Engineer (#2021): the ship his cost recorded, to a mission the player picks.
        const shipId = pendingOrder?.ship;
        const ship = shipId ? table.missions.flatMap((s) => s.ships).find((c) => c.id === shipId) : undefined;
        const missions = placeShipMissionsOf(table, step, shipId).map((index) => ({ index, mission: table.missions[index].mission! }));
        return {
          step: 'placeShip',
          ...(ship ? { ship } : {}),
          atText: step.atText,
          missions,
          onPlace: (missionIndex) => send(missionIndex === undefined ? {} : { missionIndex }),
        };
      }
      case 'exchange':
        return {
          step: 'exchange',
          // Vidiian Organ Bank (#1765): a [Vid] personnel of the hand and an unstopped one on the table.
          ...exchangeCandidatesOf(table, step.affiliation),
          onExchange: (handId, tableId) => send({ handId, tableId }),
          // The Crossing (#1826): two personnel of the same affiliation, the replaced one to the discard pile.
          ...(step.affiliation === undefined
            ? {
                replace: {
                  matches: (handId: string, tableId: string) => {
                    const hand = table.hand.find((c) => c.id === handId);
                    const onTable = personnelCandidateGroups(table)
                      .flatMap((g) => g.cards)
                      .find((c) => c.id === tableId);
                    return !!hand && !!onTable && exchangeMatches(hand, onTable.card);
                  },
                },
              }
            : {}),
        };
      case 'unstop': {
        // Furel Resistance Scout (#2020): the stopped personnel that pass the test, from none to `upTo` of them. A
        // trigger's (#2197) reads the place its use recorded; Fel Hands-on's two groups must be of one size.
        const cards = sourceId ? unstopCandidates(table, step, sourceId) : pendingTrigger ? triggerUnstopCandidatesOf(game, pendingTrigger, step) : null;
        if (!cards) return undefined;
        const byId = new Map(cards.map((c) => [c.id, c]));
        return {
          step: 'orderCost',
          task: step.pairedWith ? `Unstop up to ${step.upTo} ${step.testText} and as many ${step.pairedWith.testText}` : `Unstop up to ${step.upTo} ${step.testText}`,
          action: 'Unstop',
          count: step.pairedWith ? step.upTo * 2 : step.upTo,
          upTo: true,
          cards,
          ...(step.pairedWith ? { accepts: (ids: string[]) => pairedPickFits(step, ids.map((id) => byId.get(id)?.card)) } : {}),
          onPay: (ids) => send({ ids }),
        };
      }
      case 'drawToSpend':
        // I Don't Like to Lose (#2152): k off the attempt's draw and onto its spend.
        return { step: 'drawToSpend', max: step.upTo, draw: table.attempt?.draw ?? 0, onApply: (count) => send({ count }) };
      case 'searchDilemmaPile':
        // Not Easily Avoided (#2152): a dilemma of the pile to its top, the rest shuffled.
        return { step: 'searchDilemmaPile', cards: table.dilemmaPile, onChoose: (id) => send({ ids: id ? [id] : [] }) };
      case 'changeSpend':
        // Temporal Delineation (#2152): a "may" spend of its own stage, with the condition it names.
        if (!step.may) return undefined;
        return {
          step: 'attemptChange',
          text: step.text ?? `Spend ${step.n} extra`,
          action: `Spend +${step.n}`,
          ...(step.ifCommands && !commandsPersonnel(table, step.ifCommands) ? { blocked: 'You command no such personnel.' } : {}),
          onApply: () => send({}),
        };
      case 'shuffle': {
        // Briori Sector (#2175): a "may" shuffle of the hand, with the draw after it, refused while the hand holds an
        // interrupt. The panel of a "may" change serves it.
        if (!step.may) return undefined;
        const holds = step.unlessHandHolds;
        return {
          step: 'attemptChange',
          text: step.text ?? 'Shuffle your hand into your deck',
          action: 'Shuffle',
          ...(holds && table.hand.some((c) => String(c.card?.type ?? '').toLowerCase() === holds) ? { blocked: `You revealed an ${holds}.` } : {}),
          onApply: () => send({}),
        };
      }
      case 'revealHand':
      case 'discardTop':
      case 'changeDraw':
        return undefined;
    }
  };
  const resolveStage = table.resolving ? resolveStageOf(game) : null;
  const resolveModel = table.resolving ? resolveModelOf(cardDisplayName(table.resolving.card)) : undefined;
  const resolvingStep: ResolveStep | undefined = resolveStage ? stageView(resolveStage, null) : undefined;
  // Issue #1870: These Are The Voyages resolves in the prompt, with no panel (`presentationOf`). The picks are
  // `resolveChoice`, page state of their own in tap order, never `selectedCardIds`: the one personnel of the draw
  // step, or the cards of the hand of the bottom step. They clear on every change of the resolving card or of the
  // step (an undo of the draw goes back to the draw step), and the bottom step opens the hand arc once there.
  const promptStep =
    presentationOf(resolveModel, resolvingStep) === 'prompt' && (resolvingStep?.step === 'draw' || resolvingStep?.step === 'bottom')
      ? resolvingStep
      : undefined;
  const [resolveChoice, setResolveChoice] = useState<string[]>([]);
  const resolveChoiceKey = `${resolvingId}:${resolveStage?.index ?? ''}`;
  const [prevResolveChoiceKey, setPrevResolveChoiceKey] = useState(resolveChoiceKey);
  if (resolveChoiceKey !== prevResolveChoiceKey) {
    setPrevResolveChoiceKey(resolveChoiceKey);
    setResolveChoice([]);
    if (promptStep?.step === 'bottom') setOpenHand('hand');
  }
  // The picks of the bottom step still in the hand, in tap order.
  const bottomPicks = promptStep?.step === 'bottom' ? resolveChoice.filter((id) => table.hand.some((c) => c.id === id)) : [];
  const toggleBottomPick = (id: string) => {
    if (promptStep?.step !== 'bottom') return;
    const max = promptStep.count;
    setResolveChoice((ids) => {
      const live = ids.filter((i) => table.hand.some((c) => c.id === i));
      return live.includes(id) ? live.filter((i) => i !== id) : live.length < max ? [...live, id] : live;
    });
  };
  // Issue #1928: the discard segment asks for the cards over the hand limit in the hand arc, with the prompt of
  // #1870. It opens by itself each time the turn enters the segment with an excess, and opens the hand arc there;
  // Cancel or Escape closes it for the rest of the segment. Discard moves the picks to the discard pile in one
  // `batch`, one entry and one undo, and never advances the turn: with no excess left the prompt hides, and an undo
  // of the discard brings it back. It waits while an event resolves in its own prompt.
  const discardExcess = table.segment === 'discard' ? Math.max(0, table.hand.length - HAND_LIMIT) : 0;
  const discardKey = `${table.turn}:${table.segment}`;
  const [prevDiscardKey, setPrevDiscardKey] = useState(discardKey);
  const [discardChoice, setDiscardChoice] = useState<string[]>([]);
  const [discardPromptClosed, setDiscardPromptClosed] = useState(false);
  if (discardKey !== prevDiscardKey) {
    setPrevDiscardKey(discardKey);
    setDiscardChoice([]);
    setDiscardPromptClosed(false);
    if (discardExcess > 0) setOpenHand('hand');
  }
  const discardPromptShows = discardExcess > 0 && !discardPromptClosed && !promptStep;
  const discardPicks = discardPromptShows ? discardChoice.filter((id) => table.hand.some((c) => c.id === id)) : [];
  const toggleDiscardPick = (id: string) =>
    setDiscardChoice((ids) => {
      const live = ids.filter((i) => table.hand.some((c) => c.id === i));
      return live.includes(id) ? live.filter((i) => i !== id) : live.length < discardExcess ? [...live, id] : live;
    });
  // The stage of the pending "when you play" effect (#1800), derived from the log, each amending the play's entry.
  const playedStep: ResolveStep | undefined = pendingPlay ? stageView(pendingPlay.stage, pendingPlay) : undefined;
  // The stage of the order in progress (#1866), each amending the order's entry, and the pick of an order's cost.
  const orderStep: ResolveStep | undefined = pendingOrder ? stageView(pendingOrder.stage, null, pendingOrder.id) : undefined;
  // The stage of the trigger in progress (#1904), each amending the trigger's entry.
  const triggerStep: ResolveStep | undefined = pendingTrigger ? stageView(pendingTrigger.stage, null) : undefined;
  const orderCostPart = choosingOrder && orderChoice ? pickPartsOf(choosingOrder.model.cost)[orderChoice.picks.length] : undefined;
  const orderOffered = choosingOrder && orderCostPart ? payableCostOptions(table, orderCostPart, choosingOrder.instance.id, choosingOrder.group) : [];
  const orderOption = offeredOption(orderOffered, orderChoice?.option);
  const orderCostStep: ResolveStep | undefined =
    choosingOrder && orderChoice && orderCostPart
      ? {
          step: 'orderCost',
          ...orderCostWords(orderCostPart, orderOption),
          count: costPickCount(orderCostPart, orderOption),
          cards: withoutPicked(orderCostCandidates(table, choosingOrder, orderCostPart, orderOption), orderChoice.picks),
          ...costOptionChips(orderCostPart, orderOffered, orderOption, (option) => setOrderChoice({ ...orderChoice, option })),
          onPay: (ids) => {
            const picks = [...orderChoice.picks, ids];
            if (picks.length < pickPartsOf(choosingOrder.model.cost).length) return setOrderChoice({ ...orderChoice, picks });
            setOrderChoice(null);
            dispatch({
              type: 'useOrder',
              id: choosingOrder.instance.id,
              order: choosingOrder.model.index,
              ...(picks.length === 1 ? { ids } : { picks }),
              ...(orderOption !== undefined ? { option: orderOption } : {}),
            });
          },
        }
      : undefined;
  // The attempt abilities of the table (#1835). A "while facing a dilemma" one (#1959, Security Drills) is offered on
  // the revealed dilemma, not on the strip: one pick per personnel, and per skill it has for a `gainSkill` step. A
  // pick whose cost takes a card shows that pick in the panel first, as an order's does; page state, not saved.
  const abilityOffers = attemptAbilitiesOf(game);
  type AbilityUse = { id: string; index: number; targetId: string; skill?: string; replacementId?: string };
  const [abilityChoice, setAbilityChoice] = useState<AbilityUse | null>(null);
  // The picks made of an ability's cost of several parts (#2012), and the option of a part with options (#2016), as an
  // order's.
  const [abilityPicks, setAbilityPicks] = useState<string[][]>([]);
  const [abilityOption, setAbilityOption] = useState<number | undefined>(undefined);
  const offerOf = (use: AbilityUse): AttemptAbilityOffer | undefined =>
    abilityOffers.find(
      (o) =>
        o.id === use.id &&
        o.ability.index === use.index &&
        o.targetId === use.targetId &&
        (use.skill === undefined || gainSkillOptionsOf(table, o.targetId).includes(use.skill)),
    );
  const choosingAbility = abilityChoice ? (offerOf(abilityChoice) ?? null) : null;
  const choosingAbilityInstance = choosingAbility ? findInstanceAnywhere(table, choosingAbility.id)?.instance : undefined;
  const dispatchAbility = (use: AbilityUse) => dispatch({ type: 'useAttemptAbility', ...use });
  const startAbility = (o: AttemptAbilityOffer, use: AbilityUse) => {
    if (o.ability.cost && costNeedsPick(o.ability.cost)) {
      setAbilityChoice(use);
      setAbilityPicks([]);
      setAbilityOption(undefined);
    } else dispatchAbility(use);
  };
  const abilityCost = choosingAbility?.ability.cost;
  const abilityCostPart = abilityCost ? pickPartsOf(abilityCost)[abilityPicks.length] : undefined;
  const abilityGroup = attemptingGroupOf(table)?.cards;
  const abilityOffered = choosingAbility && abilityCostPart ? payableCostOptions(table, abilityCostPart, choosingAbility.id, abilityGroup) : [];
  const abilityCostOption = offeredOption(abilityOffered, abilityOption);
  const abilityCostStep: ResolveStep | undefined =
    abilityChoice && choosingAbility && abilityCost && abilityCostPart
      ? {
          step: 'orderCost',
          ...orderCostWords(abilityCostPart, abilityCostOption),
          count: costPickCount(abilityCostPart, abilityCostOption),
          cards: withoutPicked(costCandidates(table, abilityCostPart, choosingAbility.id, abilityGroup, abilityCostOption), abilityPicks),
          ...costOptionChips(abilityCostPart, abilityOffered, abilityCostOption, setAbilityOption),
          onPay: (ids) => {
            const picks = [...abilityPicks, ids];
            if (picks.length < pickPartsOf(abilityCost).length) return setAbilityPicks(picks);
            setAbilityChoice(null);
            setAbilityPicks([]);
            setAbilityOption(undefined);
            dispatch({
              type: 'useAttemptAbility',
              ...abilityChoice,
              ...(picks.length === 1 ? { ids } : { picks }),
              ...(abilityCostOption !== undefined ? { option: abilityCostOption } : {}),
            });
          },
        }
      : undefined;
  const facingAbilities = (() => {
    const byCard = new Map<string, { key: string; name: string; title: string; picks: { key: string; text: string; onPick: () => void }[] }>();
    for (const o of facingDilemmaOffersOf(game)) {
      const key = `${o.id}:${o.ability.index}`;
      const entry = byCard.get(key) ?? { key, name: o.name, title: `${o.name}: ${o.ability.text}`, picks: [] };
      byCard.set(key, entry);
      const base = { id: o.id, index: o.ability.index, targetId: o.targetId };
      // A `replace` (#2085): one pick per card of the discard pile that may take the target's place.
      const replace = replaceStepOf(o.ability);
      const uses: { use: AbilityUse; text: string }[] = gainsSkill(o.ability)
        ? gainSkillOptionsOf(table, o.targetId).map((skill) => ({ use: { ...base, skill }, text: `${o.targetName} gains ${skill}` }))
        : replace
          ? replaceOptionsOf(table, replace).map((r) => ({
              use: { ...base, replacementId: r.id },
              text: `Replace ${o.targetName} with ${r.card ? cardDisplayName(r.card) : r.id}`,
            }))
          : [{ use: base, text: `${o.targetName}: ${o.ability.label}` }];
      for (const { use, text } of uses) entry.picks.push({ key: `${o.targetId}:${use.skill ?? ''}:${use.replacementId ?? ''}`, text, onPick: () => startAbility(o, use) });
    }
    return [...byCard.values()].filter((a) => a.picks.length > 0);
  })();
  // Issue #1342: a drag from the row of the attempting personnel that holds over View full table
  // switches to the full table mid-drag. The attempt layout then stays mounted, parked, until that
  // drag ends: hidden, with only the row, so the node the press started on stays in the document
  // (WebKit sends a touch's events to it, as `CardHand` explains) and no droppable mounts twice.
  const [parkedFor, setParkedFor] = useState<string | null>(null);
  const attemptLayoutParked = !attemptLayoutShows && parkedFor !== null && parkedFor === attemptKey;
  const viewFullTableTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The dilemma hand shows only in the dilemma choice of the attempt layout (#1223): the full table
  // has no dilemma hand and no tap to draw a dilemma.
  const dilemmaHandShows = attemptLayoutShows && table.attempt?.phase === 'choose';
  // The dilemma hand closes for good when it stops showing, adjusted during render on the change.
  const [prevDilemmaHandShows, setPrevDilemmaHandShows] = useState(dilemmaHandShows);
  if (dilemmaHandShows !== prevDilemmaHandShows) {
    setPrevDilemmaHandShows(dilemmaHandShows);
    if (!dilemmaHandShows && openHand === 'dilemmaHand') setOpenHand(null);
  }
  // The cards of the row of the attempting personnel (#1165): the away team at a planet mission,
  // the crew of the attempting ship at a space mission. Null with no attempt, or no attempt layout.
  const attemptPersonnelCards: CardInstance[] | null = (() => {
    if (!attemptLayoutShows || !table.attempt) return null;
    const slot = missions[table.attempt.missionIndex];
    if (!slot) return null;
    if (table.attempt.shipId === undefined) return slot.awayTeam;
    return slot.ships.find((ship) => ship.id === table.attempt?.shipId)?.crew ?? [];
  })();
  const [attemptLayoutEl, setAttemptLayoutEl] = useState<HTMLDivElement | null>(null);
  const [attemptStrip, setAttemptStrip] = useState<HTMLDivElement | null>(null);
  const attemptSizes = useAttemptLayout(
    finePointer,
    scale,
    gameLayer,
    attemptLayoutShows ? attemptLayoutEl : null,
    attemptLayoutShows ? attemptStrip : null,
    bottomRow,
    table.attempt ? missions[table.attempt.missionIndex]?.ships.length ?? 0 : 0,
    attemptPersonnelCards ? { count: attemptPersonnelCards.length, space: table.attempt?.shipId !== undefined } : undefined,
    (table.attempt ? missions[table.attempt.missionIndex]?.mission?.placedOn?.length ?? 0 : 0) > 0,
    desktopMissionColumnHeight,
    touchMissionColumnHeight,
    safeAreaSides,
  );
  const [openPile, setOpenPile] = useState<{ missionIndex: number; pile: MissionPileName } | null>(null);
  // Which of the core's/the brig's own card list panel (#640), or the draw pile's/the dilemma pile's
  // own download panel (#690), is open, if any — only one at a time. Tracked the same way
  // `openPile` tracks a mission's open pile: a piece of UI state with no effect on the table.
  const [openFlatLocation, setOpenFlatLocation] = useState<FlatPanelLocation | null>(null);
  // The pile whose search shows as a carousel (#1899, #1900, #1901), or null for the grid panel.
  const carouselPile: CarouselPile | null =
    pileCarouselOn && (openFlatLocation === 'drawDeck' || openFlatLocation === 'dilemmaPile' || openFlatLocation === 'discard')
      ? openFlatLocation
      : null;
  // The dilemma stack mounts only in the attempt layout (#1170), so its panel closes with it,
  // adjusted during render on the change of `attemptLayoutShows`.
  const [prevAttemptLayoutShows, setPrevAttemptLayoutShows] = useState(attemptLayoutShows);
  if (attemptLayoutShows !== prevAttemptLayoutShows) {
    setPrevAttemptLayoutShows(attemptLayoutShows);
    if (!attemptLayoutShows && openFlatLocation === 'dilemmaStack') setOpenFlatLocation(null);
  }
  // Which ship's crew panel (#664) is open, if any, named by the ship's own instance id (not a
  // mission index, since a ship stays reachable by its own id regardless of which mission's ship
  // row currently holds it — the same reasoning `crewDropId` already follows). Tracked the same
  // way as `openPile`/`openFlatLocation`: a piece of UI state with no effect on the table. A tap on a
  // ship (`handleShipClick` below) opens it.
  const [openCrewShipId, setOpenCrewShipId] = useState<string | null>(null);
  // Whose panel of placed cards (#810) is open, if any, named by that card's own instance id, the same way
  // `openCrewShipId` names a ship. A tap on a card in the core or the brig with cards on it opens it.
  const [openPlacedOnTargetId, setOpenPlacedOnTargetId] = useState<string | null>(null);
  // The group a mission card's badge opened (#1081): only its events or only its dilemmas. Null for
  // a core or brig card, whose panel shows every card placed on it.
  const [openPlacedOnGroup, setOpenPlacedOnGroup] = useState<PlacedOnGroup | null>(null);
  // Which mission's ship-row list panel (#713) is open, if any, named by mission index the same
  // way `openPile` is — only one at a time, tracked the same way as the other three panels
  // below. Opened once a mission's ship row holds more ships than fit without overlap
  // (`MissionRow.tsx`'s `ShipRow`), so every ship on that row stays reachable for a tap and a
  // drag, not just the one on top.
  const [openShipRowMissionIndex, setOpenShipRowMissionIndex] = useState<number | null>(null);
  // The open reveal panel of the draw deck's or the dilemma pile's top or bottom cards (#1070,
  // #1078), if any: the pile, the end of the pile shown, and the ids of the cards revealed so far
  // from that end. The panel shows one end at a time. UI state like the panels above, never saved,
  // and cleared on every close, so the next open starts empty. The panel lists the pile's cards
  // whose ids are here, in pile order, read from the pile on every render. A plain count would
  // show cards the player never revealed once a card goes to the bottom.
  // The cards checked in the currently open card list panel (#677), by id. UI state, scoped to
  // whichever panel is open — only one panel is ever open at a time — and cleared whenever a
  // panel closes, the same as the panels themselves.
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);

  // Issue #1589: the Resolve of the same revealed card, from the reveal snapshot and the live table, so
  // its preview follows what the player does by hand. A press plays the roll the reveal kept (#1628), so it
  // does what the preview names, and dispatches one `resolveDilemma`, even with no changes, so the
  // snapshot turns resolved. No Resolve, no preview and no button: the player resolves by hand.
  // Issue #1593: where the player chooses, the row selection is the choice, so the Resolve follows it too,
  // and stays pending, its button disabled, until the choice is made. A selection triggers nothing else.
  // Issue #1761: a whole-dilemma prevent row may prevent and overcome the revealed card, from the
  // table and the log, and the Resolve then has no effect. Since #2140 a prevent row's use or its standing
  // mandatory offer (`revealedPreventionOf`).
  const prevented = useMemo(() => (botLabelCardId ? dilemmaPreventionOf({ table, log: game.log }) : null), [botLabelCardId, table, game.log]);
  const botResolve = useMemo(
    () => (botLabelCardId ? botResolveOf(table, undefined, selectedCardIds, prevented) : null),
    [botLabelCardId, table, selectedCardIds, prevented],
  );
  // Issue #2070: the press stops at the first moment between the dilemma's actions with a "While ... facing a dilemma"
  // offer, and the preview then reads "Next: " and what the press applies.
  const botResolveStep = useMemo(
    () => (botLabelCardId ? botResolveStepOf(game, selectedCardIds, prevented) : null),
    [botLabelCardId, game, selectedCardIds, prevented],
  );
  const botResolvePreview = botResolve?.resolvable ? (botResolveStep?.preview ?? botResolve.preview) : null;
  // Issue #2185: the Resolve waits while a "When … about to face" offer of step 3.g stands, as its first action ends them.
  const aboutToFaceWaiting = useMemo(() => !!botLabelCardId && aboutToFaceTriggersOf(game).length > 0, [botLabelCardId, game]);
  const botResolvePending = !!(botResolve?.resolvable && botResolve.pending) || aboutToFaceWaiting;
  const botResolved = !!table.attempt?.revealSnapshot?.resolved && table.attempt.revealSnapshot.dilemmaId === botLabelCardId;
  // Issue #1629: while the revealed top card is unresolved, the row marks the personnel of the roll its
  // reveal kept, and those who met its check. Gone once it is resolved or the next card is on top.
  const botRowMarks = useMemo((): BotRowMarks | null => {
    const snapshot = table.attempt?.revealSnapshot;
    if (!botLabelCardId || !snapshot || snapshot.dilemmaId !== botLabelCardId || snapshot.resolved || !snapshot.picks?.length || prevented || (botResolve?.resolvable && botResolve.returned)) return null;
    const checks = botResolve?.resolvable ? (botResolve.steps?.checks ?? []) : [];
    return {
      selected: [...new Set(snapshot.picks.flat())],
      met: [...new Set(checks.filter((c) => !c.subject).flatMap((c) => c.met))],
    };
  }, [botLabelCardId, table.attempt?.revealSnapshot, botResolve, prevented]);
  // Issue #1847: Let's Try That Again in the core rolls the kept selection again, and Dessert Disaster in
  // the hand swaps a selected personnel with no staffing icon for a [Stf] one, while the row marks show.
  const selectAgainEvent = botRowMarks ? selectAgainEventOf(table) : undefined;
  const replaceOptions = botRowMarks ? replacePickOptionsOf(table) : null;
  const pickName = (id: string) => cardDisplayName(findInstanceAnywhere(table, id)?.instance.card);
  const replacePicks = (replaceOptions?.from ?? []).flatMap((from) =>
    replaceOptions!.to.map((to) => ({ from, to, text: `Replace ${pickName(from)} with ${pickName(to)}` }))
  );
  // One press applies the dilemma's actions from the snapshot's progress (#2059) to the first moment with a facing
  // offer, or to the end (#2070).
  const resolveRevealedDilemma = () => {
    if (aboutToFaceWaiting) return;
    const pressed = botResolveStepOf(game, selectedCardIds, dilemmaPreventionOf(game))?.press;
    if (pressed) dispatch(pressed);
  };

  // A touch or pen press in a scrolling card list panel splits a scroll from a drag (#788); every
  // other press drags as before. `panelScrollSensor.ts` explains why it is one sensor.
  const sensors = useTableSensors();
  // Keeps the centre of the drag overlay under the pointer, whatever the size of the source card (#955).
  const overlayModifiers = useMemo(() => [createCenterOnPointerModifier()], []);

  // A deck loaded from Drive (#780). Once set, Reset deals it again instead of the builder's
  // currentDeck. It is kept in page state only: localStorage.currentDeck is the deck builder's
  // working copy and may hold unsaved edits.
  const [loadedDeck, setLoadedDeck] = useState<DeckList | null>(null);
  // Whether the game dealt now is a bot game (#1289), and the bot's pile when it is not Chula
  // (#1520), so Reset of `loadedDeck` deals the same bot game again. A bot game's `loadedDeck` already
  // holds the bot's pile. Every deal sets both.
  const [botGame, setBotGame] = useState(false);
  const [botPile, setBotPile] = useState<BotPileInfo | undefined>(undefined);
  // In a bot game, the deck with its own dilemmas in place of the bot's pile (#2120), so Make
  // available offline keeps a plain game too. Null in a plain game, and in a bot game whose own
  // dilemmas the page does not know (a fixture, a save from before #2120). `dealDeck` clears it for
  // a plain game; the bot deals set it after `dealDeck`, and Reset keeps it.
  const [plainDeck, setPlainDeck] = useState<DeckList | null>(null);
  // The deck as it was dealt (#779), for the game menu's read-only Decklist panel. Every deal
  // goes through `dealDeck`, so this holds the fixture deck, the builder's deck, or a deck loaded
  // from Drive, whichever the table plays now.
  const [dealtDeck, setDealtDeck] = useState<DeckList>({});
  // The Drive file of `loadedDeck`, kept in the save (#976).
  const [driveFileId, setDriveFileId] = useState<string | undefined>(undefined);
  // The Drive file of the dilemmas, when a two-step load takes them from another deck (#1114).
  // Then `driveFileId` is the file of the missions and draw deck.
  const [dilemmaDriveFileId, setDilemmaDriveFileId] = useState<string | undefined>(undefined);
  // The Drive file name of `loadedDeck`, the name of the deck when it is made offline (#1052).
  // A Drive game restored from the save has no name, so it falls back to "Drive deck".
  const [driveFileName, setDriveFileName] = useState<string | undefined>(undefined);
  // The cards the last Load deck dropped because the card data has none of that name (#1616), for
  // the warning over the table. Page state: a reload forgets it.
  const [missingCards, setMissingCards] = useState(0);
  // Set by the first deal or restore (#976). Until then `table` is the empty
  // `initialTableState`, which must not overwrite a valid save.
  const saveReadyRef = useRef(false);
  // Set once a saved game is restored, so the later `data` load does not deal over it.
  const restoredRef = useRef(false);
  // How many undo steps the last write of the history kept after a full quota (#1401), so the next
  // write does not start with one that fails.
  const historyLimitRef = useRef(Infinity);
  const [decklistOpen, setDecklistOpen] = useState(false);
  const [gameLogOpen, setGameLogOpen] = useState(false);
  // The attempt popup (#1163): the panel whose Attempt button opened it, or null when closed.
  const [attemptPopup, setAttemptPopup] = useState<AttemptPanel | null>(null);
  // The Controls panel (#1088). `controls=1` in the URL opens it on load, so it has a link to share.
  const [controlsOpen, setControlsOpen] = useState(() => searchParams.get('controls') === '1');
  const [homeScreenHelpOpen, setHomeScreenHelpOpen] = useState(false);
  const drive = usePracticeDrive();
  const botPiles = useBotPiles(drive.beginnerDecks, drive.championshipEvents);
  const offlineDecks = useOfflineDecks(data);
  const online = useOnline();
  // Set by each deal or restore (#1053): whether the browser was offline then. Only a deck dealt
  // or restored offline can be gated, so a game in progress stays on the table when the connection
  // drops, since its images are already loaded.
  const [dealtOffline, setDealtOffline] = useState(false);

  // Deals a new game from a deck. The fixture, currentDeck, and Drive loads all go through here.
  // The `?fixture=piles` deal (#802) keeps the deck order, so it places the same cards every time.
  // The fixture deck holds 27 personnel, fewer than the 20 + 12 + 2 that deal places (away team,
  // crew, brig), so it deals a second copy of the deck's personnel too, each copy its own instance.
  // The piles deal keeps the dilemmas in deck order too (#1024), so the same dilemmas go under the
  // mission every time.
  // The `?fixture=attempt` deal (#1169) then starts the attempt the popup's Start would, with its
  // default numbers, and moves the top dilemmas of the pile into the dilemma stack (#1170), as one
  // player action and so one log entry, of cards the player did not see. `tableReducer` is pure and `resetWithPiles` ignores the state it gets, so a
  // second run of the deal gives the table the page gets, and with it the ship's instance id.
  // A bot game (#1289) gets a deck that already holds the bot's pile, `opponent: 'bot'`, and the
  // pile's `botPile` unless it is the Chula pile (#1520).
  const dealDeck = (
    deck: DeckList,
    fixturePiles = false,
    fixtureAttemptPhase: AttemptPhase | null = null,
    opponent?: 'bot',
    botRevealTitle: string | null = null,
    dealtBotPile?: BotPileInfo
  ) => {
    // The cards `?fixture=costs` adds (#1654), dealt to the hand and the crew and not to the piles deal,
    // or those of `?fixture=attributes` (#1666), dealt to the crew and the core.
    const extras: {
      hand: any[];
      crew: any[];
      core: any[];
      lateHand: any[];
      drawTop?: any[];
      discard?: any[];
      ships?: { slot: number; row: any; placedOn?: any[] }[];
      placedOnShip?: any[];
    } | null = fixturePiles
      ? isCostsFixture
        ? costsFixtureExtras()
        : isAttributesFixture
          ? attributesFixtureExtras()
          : isBotCostsFixture
            ? botCostsFixtureExtras()
            : isMissionsFixture
              ? missionsFixtureExtras()
              : isPlayableFixture
                ? playableFixtureExtras()
              : isKmtarFixture
                ? kmtarFixtureExtras()
                : isTainFixture
                  ? tainFixtureExtras()
                : isDissidentFixture
                  ? dissidentFixtureExtras()
                  : isOrdersFixture
                    ? ordersFixtureExtras()
                  : isTriggersFixture
                    ? triggersFixtureExtras()
                  : isUniqueFixture
                    ? uniqueFixtureExtras()
                  : isDownloadsFixture
                    ? downloadsFixtureExtras()
                    : is60sFixture
                      ? sixtySFixtureExtras()
                      : isPermissionsFixture
                        ? permissionsFixtureExtras()
                        : isAttemptTrialFixture
                          ? attemptTrialFixtureExtras()
                          : isAboutToFailFixture
                            ? aboutToFailFixtureExtras()
                            : null
      : null;
    const extraKeys = new Set(
      extras
        ? [
            ...extras.hand,
            ...extras.crew,
            ...extras.core,
            ...extras.lateHand,
            ...(extras.drawTop ?? []),
            ...(extras.discard ?? []),
            ...(extras.ships ?? []).flatMap((s) => [s.row, ...(s.placedOn ?? [])]),
            ...(extras.placedOnShip ?? []),
          ].map((c: any) => c.collectorsinfo)
        : []
    );
    // The cards placed on the ship (#2019), or on an extra ship (#2188), are in the deck, so a reload restores them,
    // but in no pile.
    const placedOnShipKeys = new Set(
      [...(extras?.placedOnShip ?? []), ...(extras?.ships ?? []).flatMap((s) => s.placedOn ?? [])].map((c: any) => c.collectorsinfo)
    );
    const cards = extractDrawDeck(deck).filter((c: any) => !extraKeys.has(c.collectorsinfo));
    // The extra cards' instances, made after the deal's own, so the ids of every other card are those of
    // the piles deal, and in this order, so the hand's late cards (#1727) take ids after the core's.
    const extraInstances = () => {
      if (!extras || !fixturePiles) return {};
      const hand = createCardInstances(extras.hand);
      const crew = createCardInstances(extras.crew);
      const core = createCardInstances(extras.core);
      return {
        extraHand: [...hand, ...createCardInstances(extras.lateHand)],
        extraCrew: crew,
        ...(core.length ? { extraCore: core } : {}),
        ...(extras.drawTop?.length ? { extraDrawTop: createCardInstances(extras.drawTop) } : {}),
        // Last of all (#1764), so every other card keeps the id of the costs deal.
        ...(extras.discard?.length ? { extraDiscard: createCardInstances(extras.discard) } : {}),
        ...(extras.ships?.length
          ? {
              // A ship's placed cards (#2188) take the ids after its own, face up like those of the crewed ship.
              extraShips: extras.ships.map(({ slot, row, placedOn }) => {
                const ship = createCardInstances([row])[0];
                return { slot, ship: placedOn?.length ? { ...ship, placedOn: createCardInstances(placedOn, 'up') } : ship };
              }),
            }
          : {}),
        // After the ships (#2019), so every other card keeps its id.
        ...(extras.placedOnShip?.length ? { extraPlacedOnShip: createCardInstances(extras.placedOnShip) } : {}),
      };
    };
    const deal: TableAction = {
      type: fixturePiles ? 'resetWithPiles' : 'reset',
      cards: createCardInstances(
        fixturePiles
          ? [...cards, ...cards.filter((c: any) => c.type === 'personnel')]
          : isTurnStartFixture
            ? cards
            : shuffleArray(cards)
      ),
      // A deck saved before #765 has no `backimagefile` on its missions, so it comes from `data`.
      missions: createCardInstances(withBackImageFiles(extractMissions(deck), data), 'up'),
      dilemmas: createCardInstances(
        fixturePiles
          ? extractDilemmas(deck).filter((c: any) => !placedOnShipKeys.has(c.collectorsinfo))
          : isTurnStartFixture
            ? extractDilemmas(deck)
            : shuffleArray(extractDilemmas(deck))
      ),
      ...(opponent ? { opponent } : {}),
      ...(opponent && dealtBotPile ? { botPile: dealtBotPile } : {}),
      // Last, so the ids of every other card are those of the piles deal.
      ...extraInstances(),
    };
    dispatch(deal);
    const botDealt = botRevealTitle ? tableReducer(initialTableState, deal) : null;
    const botLabel = botDealt && botRevealTitle ? fixtureBotLabelAttempt(botDealt, botRevealTitle, botRevealFixture?.spend, botRevealFixture?.awayTeamSlot) : null;
    if (botDealt && botLabel) {
      const phase: TableAction = { type: 'setAttemptPhase', phase: 'face' };
      dispatch(botLabel.start);
      dispatch(phase);
      dispatch({ type: 'batch', actions: botLabel.stack, unseen: true });
      // The flip rolls a dilemma's selection before the player's choice from the table it reveals in
      // (#1594), and `table` is still this render's, so it gets the table these actions leave.
      const beforeFlip = [botLabel.start, phase, ...botLabel.stack].reduce(tableReducer, botDealt);
      dispatchGame(withShuffleOrders(beforeFlip, { type: 'flip', id: botLabel.revealId }));
    }
    if (fixtureAttemptPhase) {
      let dealt = tableReducer(initialTableState, deal);
      // `?fixture=about-to-fail` (#2196): Five of Twelve, dealt at the end of the crew, joins the away team at Archer IV,
      // and that away team attempts it.
      const joins: TableAction[] = isAboutToFailFixture
        ? (dealt.missions[FIXTURE_SHIP_SLOT]?.ships[0]?.crew ?? [])
            .filter((c) => PRACTICE_ABOUT_TO_FAIL_CREW.includes(c.card?.originalName))
            .map((c) => ({ type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }))
        : [];
      if (joins.length) {
        dispatch({ type: 'batch', actions: joins, unseen: true });
        dealt = joins.reduce(tableReducer, dealt);
      }
      const start = fixtureAttempt(dealt, isAboutToFailFixture ? 0 : undefined);
      if (start) {
        dispatch(start);
        // Dilemmas and events on the attempted mission, for its column of placed cards (#1180).
        if (!isAboutToFailFixture) dispatch({ type: 'batch', actions: fixtureAttemptPlacedOn(dealt), unseen: true });
        // The attempt starts in the choice phase, where the stack is face up, so the facing fixture
        // switches phase first and its stack lands face down (#1189).
        if (fixtureAttemptPhase === 'face') {
          dispatch({ type: 'setAttemptPhase', phase: 'face' });
          dispatch({ type: 'batch', actions: fixtureAttemptStack(dealt), unseen: true });
        }
      }
    }
    // `?fixture=bot-orders` (#2026): the first Chula title with three copies in the pile, one copy beneath Moab IV and
    // one on top of the pile, Moab IV completed and a score of 5.
    if (fixturePiles && fixture === 'bot-orders') {
      const dealt = tableReducer(initialTableState, deal);
      const titleOf = (c: CardInstance) => cardTitleOf(cardDisplayName(c.card));
      const copies = dealt.dilemmaPile.find((c) => dealt.dilemmaPile.filter((d) => titleOf(d) === titleOf(c)).length >= 3);
      const [under, top] = copies ? dealt.dilemmaPile.filter((d) => titleOf(d) === titleOf(copies)) : [];
      if (under && top)
        dispatch({
          type: 'batch',
          unseen: true,
          actions: [
            { type: 'move', id: under.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'underMission' } },
            { type: 'move', id: top.id, to: 'dilemmaPile', position: 'top' },
            { type: 'setMissionCompleted', missionIndex: 0, completed: true },
            { type: 'adjustScore', delta: 5 },
          ],
        });
    }
    // `?fixture=resolving` (#1728): These Are The Voyages moves from the hand into the resolving zone, a
    // play charged and logged as any play is. `table` is still this render's, so it reads the dealt table.
    if (fixturePiles && isResolvingFixture) {
      const dealt = tableReducer(initialTableState, deal);
      const event = dealt.hand.find((c) => c.card?.originalName === RESOLVING_FIXTURE_EVENT);
      if (event) dispatchGame(withShuffleOrders(dealt, { type: 'move', id: event.id, to: 'resolving' }, [], cardTextOn));
    }
    setDeckEmpty(isDeckEmpty(deck));
    setDealtDeck(deck);
    setBotGame(opponent === 'bot');
    setBotPile(opponent === 'bot' ? dealtBotPile : undefined);
    if (opponent !== 'bot') setPlainDeck(null);
    setDealtOffline(!isBrowserOnline());
    setOpenHand(null);
    saveReadyRef.current = true;
  };

  // The deck of the fixture route, which the deal and the restore share. The bot fixture's holds the
  // Chula pile in place of the fixture deck's dilemmas (#1289).
  // The cards `?fixture=costs` adds (#1654), split into the hand's, the crew's and the core's (#1713).
  const costsFixtureExtras = () => {
    const rows = extractDrawDeck(deckFromTsv(PRACTICE_COSTS_TSV, data));
    const crew = (row: any) => row.originalName === PRACTICE_COSTS_CREW;
    const core = (row: any) => row.originalName === PRACTICE_COSTS_CORE;
    const late = (row: any) => PRACTICE_COSTS_LATE_HAND.includes(row.originalName);
    return {
      hand: rows.filter((r) => !crew(r) && !core(r) && !late(r)),
      crew: rows.filter(crew),
      core: rows.filter(core),
      // The hand's last cards (#1727), in the order of `PRACTICE_COSTS_LATE_HAND`.
      lateHand: PRACTICE_COSTS_LATE_HAND.flatMap((name) => rows.filter((r) => r.originalName === name)),
      ...(isRecallFixture ? { discard: extractDrawDeck(deckFromTsv(PRACTICE_RECALL_TSV, data)) } : {}),
    };
  };
  // The cards `?fixture=attributes` adds (#1666), split into the crew's and the core's.
  const attributesFixtureExtras = () => {
    const rows = extractDrawDeck(deckFromTsv(`${PRACTICE_ATTRIBUTES_TSV}\n${PRACTICE_ATTRIBUTES_STORIL_TSV}`, data));
    const core = (row: any) => PRACTICE_ATTRIBUTES_CORE.includes(row.originalName);
    return {
      hand: [] as any[],
      crew: rows.filter((r) => !core(r)),
      core: PRACTICE_ATTRIBUTES_CORE.flatMap((name) => rows.filter((r) => r.originalName === name)),
      lateHand: [] as any[],
    };
  };
  // The card `?fixture=missions` adds to the end of the hand (#1754): Robert Tomlinson, a [TOS] personnel.
  const missionsFixtureExtras = () => ({
    hand: [] as any[],
    crew: [] as any[],
    core: [] as any[],
    lateHand: extractDrawDeck(deckFromTsv(PRACTICE_MISSIONS_TSV, data)).filter((r: any) => r.originalName === PRACTICE_MISSIONS_HAND),
  });
  // The cards `?fixture=playable` adds (#1856): a [TOS] personnel and Tosk (#2189) to the crew, a [Rom] ship on a ship row, and
  // four cards at the end of the hand; and for damage (#2188) a [Fed] ship on Earth's ship row, and Damage cards on it
  // and on the [Rom] ship.
  const playableFixtureExtras = () => {
    const deck = { ...deckFromTsv(PRACTICE_PLAYABLE_TSV, data), ...deckFromTsv(PRACTICE_PLAYABLE_DAMAGE_TSV, data) };
    const rows = [...extractDrawDeck(deck), ...extractDilemmas(deck)];
    const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
    return {
      hand: [] as any[],
      crew: named(PRACTICE_PLAYABLE_CREW),
      core: [] as any[],
      lateHand: named(PRACTICE_PLAYABLE_HAND),
      ships: [
        ...named([PRACTICE_PLAYABLE_SHIP]).map((row) => ({ slot: PRACTICE_PLAYABLE_SHIP_SLOT, row, placedOn: named(PRACTICE_PLAYABLE_ON_SHIP) })),
        ...named([PRACTICE_PLAYABLE_DAMAGED_SHIP]).map((row) => ({ slot: FIXTURE_SHIP_SLOT, row, placedOn: named(PRACTICE_PLAYABLE_ON_DAMAGED_SHIP) })),
      ],
    };
  };
  // The card `?fixture=kmtar` adds to the end of the hand (#1762): K'mtar.
  const kmtarFixtureExtras = () => ({
    hand: [] as any[],
    crew: [] as any[],
    core: [] as any[],
    lateHand: extractDrawDeck(deckFromTsv(PRACTICE_KMTAR_TSV, data)).filter((r: any) => r.originalName === PRACTICE_KMTAR_HAND),
  });
  // The cards `?fixture=tain` adds to the end of the hand (#1800): Enabran Tain "Retired" Spymaster, then the
  // three personnel that examine the top of the draw deck (#1809).
  const tainFixtureExtras = () => {
    const rows = extractDrawDeck(deckFromTsv(PRACTICE_TAIN_TSV, data));
    return {
      hand: [] as any[],
      crew: [] as any[],
      core: [] as any[],
      lateHand: PRACTICE_TAIN_HAND.flatMap((name) => rows.filter((r: any) => r.originalName === name)),
    };
  };
  // The cards `?fixture=dissident` adds (#1763): The New Resistance to the core, Leeta to the end of the hand,
  // and Damar on top of the draw deck.
  const dissidentFixtureExtras = () => {
    const rows = extractDrawDeck(deckFromTsv(PRACTICE_DISSIDENT_TSV, data));
    const named = (name: string) => rows.filter((r: any) => r.originalName === name);
    return {
      hand: [] as any[],
      crew: [] as any[],
      core: named(PRACTICE_DISSIDENT_CORE),
      lateHand: named(PRACTICE_DISSIDENT_HAND),
      drawTop: named(PRACTICE_DISSIDENT_DRAW_TOP),
    };
  };
  // The cards `?fixture=permissions` adds (#1916): Rule of Acquisition #6 to the core, Particle 010 to the end of the hand.
  const permissionsFixtureExtras = () => {
    const rows = extractDrawDeck(deckFromTsv(PRACTICE_PERMISSIONS_TSV, data));
    const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
    return { hand: [] as any[], crew: [] as any[], core: named(PRACTICE_PERMISSIONS_CORE), lateHand: named(PRACTICE_PERMISSIONS_HAND) };
  };
  // The cards `?fixture=orders` adds (#1866): the order events and a dilemma (#2013) to the core, twelve personnel
  // and an equipment to the crew, two Damage cards on its ship (#2019), two ships and a personnel to the end of the
  // hand (#2016). Geordi La Forge and Brunt (#2021) follow in the crew. Sulan (#2022) ends the crew, and a Capture and
  // a Punishment interrupt go on top of the draw deck.
  const ordersFixtureExtras = () => {
    const deck = deckFromTsv(PRACTICE_ORDERS_TSV, data);
    const rows = extractDrawDeck(deck);
    const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
    return {
      hand: [] as any[],
      crew: named([...PRACTICE_ORDERS_CREW, ...PRACTICE_ORDERS_CREW_LATE]),
      core: [...named(PRACTICE_ORDERS_CORE), ...extractDilemmas(deck).filter((r: any) => r.originalName === PRACTICE_ORDERS_CORE_DILEMMA)],
      lateHand: named(PRACTICE_ORDERS_HAND),
      discard: named(PRACTICE_ORDERS_DISCARD),
      drawTop: named(PRACTICE_ORDERS_DRAW_TOP),
      // Part of the dealt deck (#2019), so a save names them, but kept out of its piles by the deal.
      placedOnShip: [...extractDilemmas(deckFromTsv(PRACTICE_ORDERS_ON_SHIP_TSV, data)), ...extractDrawDeck(deckFromTsv(PRACTICE_ORDERS_ON_SHIP_TSV, data))],
    };
  };
  // The cards `?fixture=triggers` adds (#1904): an event to the core, a personnel to the crew, a ship to the ship row
  // of Moab IV, a personnel to the end of the hand.
  // The card `?fixture=attempt-trial` adds (#2170): The Trial Never Ended at the end of the core.
  const attemptTrialFixtureExtras = () => {
    const rows = extractDrawDeck(deckFromTsv(PRACTICE_ATTEMPT_TRIAL_TSV, data));
    return { hand: [] as any[], crew: [] as any[], core: rows.filter((r: any) => PRACTICE_ATTEMPT_TRIAL_CORE.includes(r.originalName)), lateHand: [] as any[] };
  };
  // The card `?fixture=about-to-fail` adds (#2196): Five of Twelve at the end of the crew; the deal moves him to the away team.
  const aboutToFailFixtureExtras = () => {
    const rows = extractDrawDeck(deckFromTsv(PRACTICE_ABOUT_TO_FAIL_TSV, data));
    return { hand: [] as any[], crew: rows.filter((r: any) => PRACTICE_ABOUT_TO_FAIL_CREW.includes(r.originalName)), core: [] as any[], lateHand: [] as any[] };
  };
  const triggersFixtureExtras = () => {
    const rows = extractDrawDeck(deckFromTsv(PRACTICE_TRIGGERS_TSV, data));
    const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
    return {
      hand: [] as any[],
      crew: named(PRACTICE_TRIGGERS_CREW),
      core: named(PRACTICE_TRIGGERS_CORE),
      lateHand: named(PRACTICE_TRIGGERS_HAND),
      ships: named([PRACTICE_TRIGGERS_SHIP]).map((row) => ({ slot: PRACTICE_TRIGGERS_SHIP_SLOT, row })),
    };
  };
  // The cards `?fixture=unique` adds (#1821): one Yarka to the crew at Bilana System, one Vina to the discard
  // pile, and the other copies to the end of the hand.
  const uniqueFixtureExtras = () => {
    const rows = extractDrawDeck(deckFromTsv(PRACTICE_UNIQUE_TSV, data));
    const first = (name: string) => rows.filter((r: any) => r.originalName === name).slice(0, 1);
    const crew = first(PRACTICE_UNIQUE_IN_PLAY);
    const discard = first(PRACTICE_UNIQUE_DISCARDED);
    return {
      hand: [] as any[],
      crew,
      core: [] as any[],
      lateHand: PRACTICE_UNIQUE_HAND.flatMap((name) => rows.filter((r: any) => r.originalName === name && !crew.includes(r) && !discard.includes(r))),
      discard,
    };
  };
  // The cards `?fixture=downloads` adds (#1810): Opaka and Picard to the end of the hand, and two [Baj] personnel
  // on top of the draw deck.
  const downloadsFixtureExtras = () => {
    const rows = extractDrawDeck(deckFromTsv(PRACTICE_DOWNLOADS_TSV, data));
    const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
    return {
      hand: [] as any[],
      crew: [] as any[],
      core: [] as any[],
      lateHand: named(PRACTICE_DOWNLOADS_HAND),
      drawTop: named(PRACTICE_DOWNLOADS_DRAW_TOP),
    };
  };
  // The cards `?fixture=60s` adds (#1826): Blue Skies to the core, four cards to the end of the hand, and two on
  // top of the draw deck.
  const sixtySFixtureExtras = () => {
    const rows = extractDrawDeck(deckFromTsv(PRACTICE_60S_TSV, data));
    const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
    return {
      hand: [] as any[],
      crew: [] as any[],
      core: named(PRACTICE_60S_CORE),
      lateHand: named(PRACTICE_60S_HAND),
      drawTop: named(PRACTICE_60S_DRAW_TOP),
    };
  };
  // The card `?fixture=bot-costs` adds (#1738): Ptol, at the end of the hand.
  // `?fixture=bot-select-again` (#1847): Let's Try That Again at the end of the core, Dessert Disaster at
  // the end of the hand. `?fixture=bot-drills` (#1959): Security Drills at the end of the core.
  // `?fixture=bot-responses` (#2093): Relam, Revised Chakotay, Shran (#2166) and Lore (#2167) at the end of the crew too, then Rusot (#2083),
  // then Mardel, the Borg Queen and a Drone (#2085), and a Drone in the discard pile.
  // `?fixture=bot-damar` (#2152): Damar Useful Adjutant at the end of the crew, for a 2.a offer of a bot attempt.
  const botCostsFixtureExtras = () => {
    const rows = extractDrawDeck(deckFromTsv(botExtraTsv ?? '', data));
    const inCore = (r: any) => r.originalName === SELECT_AGAIN_FIXTURE_TITLE || r.originalName === SECURITY_DRILLS_TITLE;
    if (fixture === 'bot-orders') return { hand: [] as any[], crew: rows, core: [] as any[], lateHand: [] as any[] };
    const inCrew = (r: any) =>
      (fixture === 'bot-responses' && [...BOT_RESPONSES_CREW, ...BOT_INTERRUPTS_CREW, ...BOT_REPLACE_CREW].includes(r.originalName)) ||
      (fixture === 'bot-damar' && BOT_DAMAR_CREW.includes(r.originalName));
    const inDiscard = (r: any) => fixture === 'bot-responses' && BOT_REPLACE_DISCARD.includes(r.originalName);
    return {
      hand: [] as any[],
      crew: rows.filter(inCrew),
      core: rows.filter(inCore),
      lateHand: rows.filter((r: any) => !inCore(r) && !inCrew(r) && !inDiscard(r)),
      discard: rows.filter(inDiscard),
    };
  };
  const fixtureDeck = (): DeckList => {
    if (isCompletionFixture) return deckFromTsv(PRACTICE_COMPLETION_TSV, data);
    if (isSet67Fixture) return deckFromTsv(PRACTICE_SET67_TSV, data);
    if (isMissionsFixture) return deckFromTsv(PRACTICE_MISSIONS_TSV, data);
    if (isTurnStartFixture) return deckFromTsv(PRACTICE_TURNSTART_TSV, data);
    if (isPlayableFixture) return { ...deckFromTsv(PRACTICE_PLAYABLE_TSV, data), ...deckFromTsv(PRACTICE_PLAYABLE_DAMAGE_TSV, data) };
    if (isKmtarFixture) return deckFromTsv(PRACTICE_KMTAR_TSV, data);
    if (isTainFixture) return deckFromTsv(PRACTICE_TAIN_TSV, data);
    if (isAboutToFailFixture) return { ...deckFromTsv(PRACTICE_ABOUT_TO_FAIL_DECK_TSV, data), ...deckFromTsv(PRACTICE_ABOUT_TO_FAIL_TSV, data) };
    const deck = deckFromTsv(PRACTICE_DECK_TSV, data);
    if (isRecallFixture) return { ...deck, ...deckFromTsv(PRACTICE_COSTS_TSV, data), ...deckFromTsv('1\tMiracle Working', data) };
    if (isCostsFixture) return { ...deck, ...deckFromTsv(PRACTICE_COSTS_TSV, data) };
    if (isAttributesFixture) return { ...deck, ...deckFromTsv(`${PRACTICE_ATTRIBUTES_TSV}\n${PRACTICE_ATTRIBUTES_STORIL_TSV}`, data) };
    if (isDissidentFixture) return { ...deck, ...deckFromTsv(PRACTICE_DISSIDENT_TSV, data) };
    if (isOrdersFixture) return { ...deck, ...deckFromTsv(PRACTICE_ORDERS_TSV, data), ...deckFromTsv(PRACTICE_ORDERS_ON_SHIP_TSV, data) };
    if (isTriggersFixture) return { ...deck, ...deckFromTsv(PRACTICE_TRIGGERS_TSV, data) };
    if (isAttemptTrialFixture) return { ...deck, ...deckFromTsv(PRACTICE_ATTEMPT_TRIAL_TSV, data) };
    if (isUniqueFixture) return { ...deck, ...deckFromTsv(PRACTICE_UNIQUE_TSV, data) };
    if (isDownloadsFixture) return { ...deck, ...deckFromTsv(PRACTICE_DOWNLOADS_TSV, data) };
    if (is60sFixture) return { ...deck, ...deckFromTsv(PRACTICE_60S_TSV, data) };
    if (isPermissionsFixture) return { ...deck, ...deckFromTsv(PRACTICE_PERMISSIONS_TSV, data) };
    if (!isBotFixture) return deck;
    const botDeck = {
      ...mergeDeckPiles(deck, chulaPileDeck(data), ['dilemmaPile']),
      ...(botExtraTsv ? deckFromTsv(botExtraTsv, data) : {}),
    };
    // The dilemma a revealing bot fixture adds, by its collector's info as `parseCardData` stores it.
    const labelled = botRevealFixture
      ? data.find((row: any) => row.collectorsinfo === collectorsKey(botRevealFixture.collectorsInfo))
      : undefined;
    // The fixture's second dilemma (#1598), when it has one.
    const next = botRevealFixture?.next
      ? data.find((row: any) => row.collectorsinfo === collectorsKey(botRevealFixture.next!.collectorsInfo))
      : undefined;
    // The fixture's dilemma on the attempted mission (#2169), when it has one.
    const placed = botRevealFixture?.placed
      ? data.find((row: any) => row.collectorsinfo === collectorsKey(botRevealFixture.placed!.collectorsInfo))
      : undefined;
    const dealt: DeckList = {
      ...botDeck,
      ...(labelled ? { [labelled.collectorsinfo]: { count: 1, row: { ...labelled, count: 1, pile: 'dilemmaPile' } } } : {}),
      ...(next ? { [next.collectorsinfo]: { count: 1, row: { ...next, count: 1, pile: 'dilemmaPile' } } } : {}),
      ...(placed ? { [placed.collectorsinfo]: { count: 1, row: { ...placed, count: 1, pile: 'dilemmaPile' } } } : {}),
    };
    // The fixture's mission (#1760) takes the place of the attempted slot's, in deck order.
    const mission = botRevealFixture?.mission
      ? data.find((row: any) => row.collectorsinfo === collectorsKey(botRevealFixture.mission!))
      : undefined;
    if (!mission) return dealt;
    let slot = 0;
    return Object.fromEntries(
      Object.entries(dealt).map(([key, entry]) =>
        cardPileFor(entry.row) === 'mission' && slot++ === (botRevealFixture?.awayTeamSlot ?? FIXTURE_SHIP_SLOT)
          ? [mission.collectorsinfo, { count: 1, row: { ...mission, count: 1, pile: 'mission' } }]
          : [key, entry]
      )
    );
  };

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
        currentDeck = fixtureDeck();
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
      setPlainDeck(restored.table.opponent === 'bot' ? restored.plainDeck ?? null : null);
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

  const initDeck = () => {
    if (loadedDeck) {
      dealDeck(loadedDeck, false, null, botGame ? 'bot' : undefined, null, botPile);
      return;
    }

    if (isFixture) {
      if (loading || data.length === 0) return;
      dealDeck(
        fixtureDeck(),
        isPilesFixture ||
          isCostsFixture ||
          isAttributesFixture ||
          isCompletionFixture ||
          isSet67Fixture ||
          isMissionsFixture ||
          isPlayableFixture ||
          isKmtarFixture ||
          isTainFixture ||
          isDissidentFixture ||
          isOrdersFixture ||
          isTriggersFixture ||
          isUniqueFixture ||
          isDownloadsFixture ||
          is60sFixture ||
          isPermissionsFixture ||
          isAttemptFixture ||
          isBotFixture,
        attemptFixturePhase,
        isBotFixture ? 'bot' : undefined,
        botRevealFixture?.title ?? null
      );
      return;
    }

    try {
      const raw = localStorage.getItem('currentDeck');
      if (!raw) return;
      const deck: DeckList = JSON.parse(raw);
      dealDeck(deck);
    } catch {
      // silently ignore parse errors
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
      historyLimitRef.current
    );
  }, [table, game, dealtDeck, loadedDeck, driveFileId, dilemmaDriveFileId, driveFileName, plainDeck, gameKey]);

  useEffect(() => {
    screen.orientation?.lock?.('landscape')?.catch(() => {});
    return () => {
      screen.orientation?.unlock?.();
    };
  }, []);

  // The game menu's Reset item (#722): closes the menu, confirms since it throws away the
  // current game, and starts a new one the same way a fresh page load does.
  const handleResetClick = () => {
    setGameMenuOpen(false);
    if (window.confirm('Reset the game? This will throw away the current game.')) {
      initDeck();
    }
  };

  // The game menu's Decklist item (#779): closes the menu and opens the read-only deck list.
  const handleDecklistClick = () => {
    setGameMenuOpen(false);
    setDecklistOpen(true);
  };

  // The game log button of the corner column (#1065, #1399): closes the menu, if it is open, and
  // opens the log.
  const handleGameLogClick = () => {
    setGameMenuOpen(false);
    setGameLogOpen(true);
  };

  // The game menu's Controls item (#1088): closes the menu and opens the Controls panel.
  const handleControlsClick = () => {
    setGameMenuOpen(false);
    setControlsOpen(true);
  };

  // A Google sign-in that started from Load deck comes back with `?openPicker=true` (#980). The
  // table opens the picker, and drops the parameter so a reload does not open it again.
  useEffect(() => {
    if (searchParams.get('openPicker') !== 'true') return;
    const url = new URL(window.location.href);
    url.searchParams.delete('openPicker');
    window.history.replaceState({}, '', url.pathname + url.search);
    drive.openPicker();
  }, []);

  // The game menu's Load deck item (#780): closes the menu and opens the Drive picker.
  const handleLoadDeckClick = () => {
    setGameMenuOpen(false);
    drive.openPicker();
  };

  // The game menu's Edit current deck (#1407): closes the menu, confirms, drops the saved game so the
  // next visit of the table deals the edited deck, and opens the dealt deck in the deck builder, in
  // the same tab. A Drive deck with no session signs in first and comes back to the builder.
  const handleEditDeckClick = () => {
    setGameMenuOpen(false);
    if (!window.confirm('Edit this deck? This will throw away the current game.')) return;
    const destination = editDeckDestination({
      isFixture,
      loaded: loadedDeck !== null,
      driveFileId,
      dilemmaDriveFileId,
      driveFileName,
      botGame: table.opponent === 'bot',
      dealtDeck,
      deckName: dealtDeckName(),
    });
    saveReadyRef.current = false;
    try {
      localStorage.removeItem(gameKey);
      localStorage.removeItem(savedHistoryKey(gameKey));
      if (destination.kind === 'copy') {
        sessionStorage.setItem(EDIT_DECK_HANDOFF_KEY, JSON.stringify({ name: destination.name, contents: destination.contents }));
      }
    } catch {
      // the builder opens without the copy
    }
    if (destination.kind === 'link' && destination.needsDrive) drive.openWithDrive(destination.href);
    else navigateTo(destination.href);
  };

  // The base deck of the picker's step 2 (#1114, #1290): the missions and draw deck of a Drive deck,
  // or of the deck dealt now. Confirms first, since a load throws away the current game, and gives
  // null when the player declines or the fetch fails.
  const confirmAndFetchBaseDeck = async (
    source: MissionsAndDrawSource
  ): Promise<{ deck: DeckList; fileId: string | undefined; name: string; missing: number; missingOfMissionsAndDraw: number } | null> => {
    if (!window.confirm('Load this deck? This will throw away the current game.')) return null;
    if (source.kind === 'current') {
      return { deck: dealtDeck, fileId: loadedDeck ? driveFileId : undefined, name: dealtDeckName(), missing: 0, missingOfMissionsAndDraw: 0 };
    }
    const tsv = await drive.fetchDeckTsv(source.file);
    if (tsv === null) return null;
    const cards = await completeData();
    const parsed = missingCardsOf(tsv, cards);
    return {
      deck: deckFromTsv(tsv, cards),
      fileId: source.file.id,
      name: source.file.name,
      missing: parsed.missing,
      missingOfMissionsAndDraw: missingInPiles(parsed, ['mission', 'drawDeck']),
    };
  };

  // The picker's step 2 (#1114): the missions and draw deck of step 1 with the dilemmas of a Drive
  // deck, the step-1 deck's own too, which deals that whole deck (#1290). Confirms once, then deals
  // the combined deck, which Reset deals again and the save keeps as a Drive game.
  const loadDriveDilemmas = async (source: MissionsAndDrawSource, dilemmaFile: { id: string; name: string }) => {
    const base = await confirmAndFetchBaseDeck(source);
    if (base === null) return;
    const sameDeck = source.kind === 'drive' && source.file.id === dilemmaFile.id;
    let deck = base.deck;
    let missing = base.missing;
    if (!sameDeck) {
      const dilemmaTsv = await drive.fetchDeckTsv(dilemmaFile);
      if (dilemmaTsv === null) return;
      const cards = await completeData();
      deck = mergeDeckPiles(base.deck, deckFromTsv(dilemmaTsv, cards), ['dilemmaPile']);
      missing = base.missingOfMissionsAndDraw + missingInPiles(missingCardsOf(dilemmaTsv, cards), ['dilemmaPile']);
    }
    setLoadedDeck(deck);
    setDriveFileId(base.fileId);
    setDilemmaDriveFileId(sameDeck ? undefined : dilemmaFile.id);
    setDriveFileName(sameDeck ? base.name : `${base.name} + ${dilemmaFile.name} dilemmas`);
    dealDeck(deck);
    setMissingCards(missing);
    drive.closePicker();
  };

  // Step 2's Play against the bot (#1290): the missions and draw deck of step 1 with the bot's pile
  // the player chose (#1520) as the dilemma pile, and the bot-game flag of #1289. The Chula pile, or
  // the dilemmas of a beginner or Championship deck less the titles the bot ignores, with the
  // affiliations of that deck's personnel. The name stays the base deck's, since the game menu adds
  // "vs the bot" and the pile itself.
  const playDriveBot = async (source: MissionsAndDrawSource, choice: BotPileChoice) => {
    const base = await confirmAndFetchBaseDeck(source);
    if (base === null) return;
    let pile = chulaPileDeck(data);
    let pileInfo: BotPileInfo | undefined;
    let missing = base.missingOfMissionsAndDraw;
    if (choice.id !== CHULA_BOT_PILE_ID) {
      const text = botPiles.textOf(choice.id) ?? (await drive.fetchDeckTsv({ id: choice.id }));
      if (text === null) return;
      missing += missingInPiles(missingCardsOf(text, data), ['dilemmaPile']);
      const chosen = botPileDeckOf(text, deckFromTsv(text, data), data);
      pile = chosen.pile;
      pileInfo = {
        id: choice.id,
        name: choice.name,
        affiliations: chosen.affiliations,
        ...(chosen.triggers.length ? { triggers: chosen.triggers } : {}),
        missions: chosen.missions,
        songCards: chosen.songCards,
      };
    }
    const deck = mergeDeckPiles(base.deck, pile, ['dilemmaPile']);
    // The deck's own dilemmas (#2120): those of the base deck, unless the base is the deck dealt now
    // in a bot game, whose dilemma pile is the last bot pile; then the own dilemmas carry over.
    const plain = source.kind === 'current' && botGame ? plainDeck : base.deck;
    setLoadedDeck(deck);
    setDriveFileId(base.fileId);
    setDilemmaDriveFileId(undefined);
    setDriveFileName(base.name);
    dealDeck(deck, false, null, 'bot', null, pileInfo);
    setPlainDeck(plain);
    setMissingCards(missing);
    drive.closePicker();
  };

  // "Keep the current missions and draw deck" needs a dealt deck with a mission or a draw card.
  const canKeepCurrentMissionsAndDraw = Object.values(dealtDeck).some(
    (entry) => (entry?.count ?? 0) > 0 && entry?.row && cardPileFor(entry.row) !== 'dilemmaPile'
  );

  // An offline deck chosen from the not-available message or from Load deck while offline (#1053).
  // It deals the same way a Drive load does, so Reset deals it again, and the save keeps it as a
  // Drive game with no file, which restores it with no Drive call. With a downloaded bot pile it
  // deals a bot game with that pile, as `playDriveBot` does (#2120), and keeps the record's own
  // dilemmas for a later Make available offline.
  const playOfflineDeck = (record: OfflineDeck, confirmFirst: boolean, pile?: OfflineBotPile) => {
    if (confirmFirst && !window.confirm('Load this deck? This will throw away the current game.')) return;
    const deck = pile ? botGameDeck(record, pile) : record.deck;
    setLoadedDeck(deck);
    setDriveFileId(undefined);
    setDilemmaDriveFileId(undefined);
    setDriveFileName(record.name);
    if (pile) {
      dealDeck(deck, false, null, 'bot', null, pile.botPile);
      setPlainDeck(record.botOnly ? null : record.deck);
    } else {
      dealDeck(deck);
    }
    setMissingCards(0);
    drive.closePicker();
  };

  // Offline, a deck that is not in the offline record would show a table of broken images, so the
  // page shows the offline decks instead (#1053). A fixture route is a test path and is exempt.
  const deckNotOffline =
    !online && dealtOffline && !isFixture && !isDeckEmpty(dealtDeck) && !offlineDecks.isOffline(dealtDeck);

  // The name of the dealt deck, for Make available offline (#1052): the Drive file name for a Drive
  // load, and the deck builder's `deckFile.name` (written by `useDriveSync`) for the builder deck.
  const dealtDeckName = (): string => {
    if (loadedDeck) return driveFileName ?? 'Drive deck';
    if (isFixture) return 'Practice fixture deck';
    try {
      const raw = localStorage.getItem('deckFile');
      const name = raw ? JSON.parse(raw)?.name : undefined;
      return typeof name === 'string' && name.trim() ? name : 'My deck';
    } catch {
      return 'My deck';
    }
  };

  const drawOne = () => {
    dispatch({ type: 'drawCard', from: 'drawDeck', to: 'hand' });
  };

  // The Draw dilemma button of the dilemma choice (#1191): the counted draw of #1189, which adds 1 to
  // `attempt.drawn`, and then the dilemma hand opens as its arc, so the card drawn can go to the stack.
  const drawChoiceDilemma = () => {
    dispatch({ type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand', counted: true });
    setOpenHand('dilemmaHand');
  };

  // The phase button of the attempt strip (#1192). Facing the dilemmas sends the dilemma hand to the
  // pile, so its arc closes too; going back to the choice leaves the hand as it is.
  const setAttemptPhase = (phase: AttemptPhase) => {
    dispatch({ type: 'setAttemptPhase', phase });
    if (phase === 'face') setOpenHand(null);
  };

  // Moves the turn to its next segment, or at the end of the turn raises the turn counter by one and
  // unstops every stopped personnel card on the table (#718, #1605).
  // The turn waits while an event resolves (#1728): the reducer ignores the action then too.
  // A pending "when you play" effect holds it too (#1800).
  const turnBlockedBy = table.resolving
    ? `Resolve ${cardDisplayName(table.resolving.card)} first`
    : pendingPlay
      ? `Resolve ${pendingPlay.name} first`
      : pendingOrder
        ? `Resolve ${pendingOrder.name} first`
        : pendingTrigger
          ? `Resolve ${pendingTrigger.name} first`
          : null;
  const turnWarning = endOfTurnOffer ? `Resolve ${endOfTurnOffer.name} first` : null;
  const nextTurn = () => {
    if (turnBlockedBy) return;
    dispatch({ type: 'advanceSegment' });
  };

  // Changes the score counter by SCORE_STEP points (#719), clamped by the reducer to the
  // 0-140 range.
  const adjustScore = (delta: number) => {
    dispatch({ type: 'adjustScore', delta });
  };

  // The counters of the turn (#1607), derived from the log, and the corrections of its charges.
  const currentLimits = turnCountersOn ? tableLimits(table) : null;
  const currentCounters = currentLimits
    ? turnCounters(game.log, turn, currentLimits.grants, currentLimits.caps, currentLimits.choices)
    : null;
  const chipCharges =
    chargeChip && game.log[chargeChip.entry]?.turn === turn ? entryCharges(game.log, chargeChip.entry) : [];
  // The warnings of the play rules the chip's entry broke (#1821): they show with Counters on or off.
  const chipWarnings = chargeChip && game.log[chargeChip.entry]?.turn === turn ? entryRuleWarnings(game.log[chargeChip.entry]) : [];
  const chargeChipShown = (turnCountersOn && chipCharges.length > 0) || chipWarnings.length > 0;
  // `source` names the model whose choice the player took (#1654), and `count` the count of a counted
  // choice (#1695).
  const correctCharge = (target: ChargeTarget, cost: number, source?: string, count?: number) =>
    dispatch({ type: 'correctCharge', target, cost, ...(source ? { source } : {}), ...(count !== undefined ? { count } : {}) });
  // A model's choice that raises the turn's limit (#1655), "Tricia Jenkins".
  const raiseLimit = (target: ChargeTarget, delta: number, source: string) =>
    dispatch({ type: 'adjustCounterLimit', delta, source, target });
  // A use of a card on the table for a play (#1713), Delivery Boy's, from the chip, the list or the card.
  const cardUseHandlers: UseHandlers = {
    onUse: (target, id) => dispatch({ type: 'useCard', target, id }),
    available: (use) => costUseAvailable(table, use, game.log),
  };
  // A choice that discards the top of the draw deck (#1744), Type III Galor's, from the chip or the list.
  const deckDiscardHandlers: DeckDiscardHandlers = {
    onDiscard: (target, source) => dispatch({ type: 'discardForCharge', target, source }),
    deckCount: table.drawDeck.length,
  };
  // The cards that offer a use for a charge of this turn's play and draw (#1713), each for the latest
  // charge it can still serve, so its badge takes that one.
  // Issue #1789: the play of a card placed on a mission card whose "when you play" effect names a card asks for the
  // name through its `nameCard` step. Each such card on a mission card shows its name, or "Name a card", in the
  // panel, where a tap names it again (`playNameStepOf`).
  const renaming = renamingId ? findInstanceAnywhere(table, renamingId)?.instance : undefined;
  const renamingStep = renaming ? playNameStepOf(renaming) : undefined;
  const namedCards: NamedCards = {
    ids: new Set(missions.flatMap((m) => (m.mission?.placedOn ?? []).filter((c) => playNameStepOf(c)).map((c) => c.id))),
    onName: setRenamingId,
    // Issue #2024: the name an order's `nameCard` step keeps on its card, shown on the card.
    shown: new Set(orderCardsOf(table).filter((o) => o.instance.named && o.model.steps.some((st) => st.kind === 'nameCard')).map((o) => o.instance.id)),
  };
  const tableCardUses = new Map<string, TableCardUse>();
  if (turnCountersOn && table.segment === 'playAndDraw') {
    for (const charge of [...turnCharges(game.log, turn)].reverse()) {
      for (const use of charge.uses ?? []) {
        if (use.used || tableCardUses.has(use.id) || !costUseAvailable(table, use, game.log)) continue;
        tableCardUses.set(use.id, {
          label: `${use.label} on ${charge.card ?? 'a card'}`,
          onUse: () => cardUseHandlers.onUse(charge.target, use.id),
        });
      }
    }
  }
  // The use of an order (#1866). One used from a card list panel (a crew, a mission's away team) closes the panel first
  // (#2038): a card list panel stands above the resolving panel (z-150 against z-147), so its cards would cover the
  // order's cost pick and its steps. The panel holds no part of the order: its cost and steps show their own cards.
  const startOrder = (o: OrderCard) => {
    setOpenPile(null);
    setOpenFlatLocation(null);
    setOpenCrewShipId(null);
    setOpenShipRowMissionIndex(null);
    setOpenPlacedOnTargetId(null);
    setSelectedCardIds([]);
    if (costNeedsPick(o.model.cost)) setOrderChoice({ id: o.instance.id, index: o.model.index, picks: [] });
    else dispatch({ type: 'useOrder', id: o.instance.id, order: o.model.index });
  };
  // The orders of the cards (#1866), in the orders segment only. A card with several available orders (#2023, Seven
  // of Nine Efficient Analyst) shows a badge for each, numbered in the order of its text.
  const ordersByCard = new Map<string, OrderCard[]>();
  for (const o of availableOrders) ordersByCard.set(o.instance.id, [...(ordersByCard.get(o.instance.id) ?? []), o]);
  for (const [id, orders] of ordersByCard) {
    if (tableCardUses.has(id)) continue;
    const uses = orders.map((o) => ({
      label: `Order of ${o.name}: ${o.model.text}`,
      short: orders.length > 1 ? `Order ${o.model.index + 1}` : 'Order',
      onUse: () => startOrder(o),
    }));
    tableCardUses.set(id, { ...uses[0], ...(uses.length > 1 ? { more: uses.slice(1) } : {}) });
  }

  // The spends of counters the missions allow (#1754, #2098), in both counter modes, from the offers of
  // `missionSpendOffersOf`. The mission card shows each as a button. A press spends at once, or, when a step
  // needs a choice, opens the picker of its candidates.
  const spendOffers = missionSpendOffersOf(game.table, game.log);
  const missionSpendOffers = new Map<number, MissionSpendOffer>();
  for (const offer of spendOffers) {
    missionSpendOffers.set(offer.slot, {
      label: `${cardDisplayName(missions[offer.slot].mission!.card)}: ${spendLabelOf(offer.spend)}`,
      short: spendShortOf(offer.spend),
      onPress: () => (offer.candidates ? setSpendPickerSlot(offer.slot) : dispatch({ type: 'missionSpend', slot: offer.slot })),
    });
  }
  const spendPicker = spendPickerSlot !== null ? spendOffers.find((o) => o.slot === spendPickerSlot && o.candidates) : undefined;
  // The offer that a play the charge chip shows enabled, which the chip offers too.
  const chipSpend = chargeChip ? spendOffers.find((o) => o.entries.includes(chargeChip.entry)) : undefined;

  const toggleCardSelection = (id: string) => {
    setSelectedCardIds((ids) => (ids.includes(id) ? ids.filter((cardId) => cardId !== id) : [...ids, id]));
  };

  // Sets `stopped` to one explicit value on every id in `ids` (#681's card list panel button). Keeps the selection afterward,
  // so the player can drag the same cards next, same as any other tap on the panel's checkboxes.
  const setStoppedForSelection = (ids: string[], stopped: boolean) => {
    dispatch({ type: 'setStopped', ids, stopped });
  };

  // The discard pile panel's Remove from game button (#1564). Keeps the selection, as Stop does.
  const setRemovedFromGameForSelection = (ids: string[], removedFromGame: boolean) => {
    dispatch({ type: 'setRemovedFromGame', ids, removedFromGame });
  };

  // Turns each id over on its own (#762's card list panel Flip button): one `flip` per card, so a
  // mixed selection stays mixed, inverted. Keeps the selection afterward, as with Stop.
  const flipSelection = (ids: string[]) => {
    dispatch({ type: 'batch', actions: ids.map((id) => ({ type: 'flip', id })) });
  };

  // Moves every id to the discard pile, in the given order (#787's card list panel Discard button), with
  // the same `move` action a drop on the discard pile dispatches, so each card takes the discard
  // pile's face. The panel stays open, or closes when its zone runs empty, by the same rule a drag
  // out of it follows (`closePanelsAfterDrag`). The selection clears either way.
  const discardSelection = (ids: string[]) => {
    const origin = ids.length > 0 ? findInstanceAnywhere(table, ids[0]) : null;
    const actions: TableAction[] = ids.map((id) => ({ type: 'move', id, to: 'discard' }));
    dispatch({ type: 'batch', actions });
    const nextTable = actions.reduce((state, action) => tableReducer(state, action), table);
    closePanelsAfterDrag(origin, nextTable);
    setSelectedCardIds([]);
  };

  // Moves every id from a pile into its matching hand, in the given order (#827's card list panel
  // Download button), then closes the panel, clears the selection, and shuffles the pile. The
  // moves dispatch before the shuffle, so the shuffle covers only the cards left in the pile.
  // `openHand` is not touched: the hand stays open or closed, and its badge count rises.
  const downloadSelection = (pile: DownloadPile, ids: string[]) => {
    // One player action, so one batch and one log entry (#1065): the moves, then the shuffle.
    dispatch({
      type: 'batch',
      actions: [
        ...ids.map((id): TableAction => ({ type: 'move', id, to: DOWNLOAD_HAND[pile] })),
        { type: 'shuffle', location: pile },
      ],
    });
    setOpenFlatLocation(null);
    setSelectedCardIds([]);
    bumpShuffleCount(pile);
  };

  // Sends cards to the top or the bottom of a deck, keeping their order: a 'top' send dispatches
  // them in reverse, as a 'top' drop does (#677). Shared by the hands (#994) and the reveal panel
  // (#1070).
  const sendCardsToDeck = (deck: DownloadPile, ids: string[], position: 'top' | 'bottom') => {
    const ordered = position === 'top' ? [...ids].reverse() : ids;
    const actions: Extract<TableAction, { type: 'move' }>[] = ordered.map((id) => ({ type: 'move', id, to: deck, position }));
    dispatch({ type: 'batch', actions });
    markLanded(actions);
  };

  // Sends the selected cards of an open hand to the top or the bottom of its deck (#994), with the
  // same `move` a drop on a half of that deck dispatches: the draw deck for the hand, the dilemma
  // pile for the dilemma hand. The cards keep the order of the hand, so a 'top' send dispatches
  // them in reverse, as a 'top' drop does (#677). The hand closes once it runs empty, and the
  // selection clears either way.
  const sendHandSelectionToDeck = (hand: 'hand' | 'dilemmaHand', position: 'top' | 'bottom') => {
    const ids = table[hand].filter((c) => selectedCardIds.includes(c.id)).map((c) => c.id);
    sendCardsToDeck(HAND_DECK[hand], ids, position);
    if (table[hand].length === ids.length) setOpenHand(null);
    setSelectedCardIds([]);
  };

  // Moves the selected cards of the attempt row to a destination of its Move to… list (#1341), in
  // row order, with the `move` a drop there dispatches, as one batch: one log entry, one undo. The
  // selection is shared by the whole table, so only the ids in the row move. The top of the draw
  // deck goes through `sendCardsToDeck`, which keeps the row's order there.
  const moveAttemptSelection = (destination: AttemptMoveDestination) => {
    const ids = (attemptPersonnelCards ?? []).filter((c) => selectedCardIds.includes(c.id)).map((c) => c.id);
    if (ids.length === 0) return;
    if (destination.to === 'drawDeck' && destination.position) {
      sendCardsToDeck('drawDeck', ids, destination.position);
    } else {
      const actions: Extract<TableAction, { type: 'move' }>[] = ids.map((id) => ({ type: 'move', id, to: destination.to }));
      dispatch({ type: 'batch', actions });
      markLanded(actions);
    }
    setSelectedCardIds([]);
  };

  // A tap on a ship opens its crew panel, which shows the ship in its own section above the
  // crew (#832). A ship with no crew opens the panel too, with an empty crew area.
  const handleShipClick = (shipId: string) => {
    if (findInstanceAnywhere(table, shipId)) {
      openOnlyCrewPanel(shipId);
    } else {
      setOpenCrewShipId(null);
    }
  };

  // #711: `openPile`, `openFlatLocation`, `openCrewShipId`, and, since #713, `openShipRowMissionIndex`
  // each open a panel, but none of them used to clear the others, so tapping a second panel open
  // (e.g. a core/brig card while a mission's card list panel is still open) left two of these set at
  // once. `openPanelCards`, below, only reads one of them at a time — whichever this file checks
  // first — so the second panel rendered showed the first panel's cards until it was closed and
  // reopened. These four helpers are the only way any of the four states is ever set to a
  // non-null value, so routing every "open a panel" call through one of them, each clearing the
  // other three first, restores the invariant the comments elsewhere in this file already
  // claimed.
  const openOnlyMissionPile = (missionIndex: number, pile: MissionPileName) => {
    setOpenFlatLocation(null);
    setOpenCrewShipId(null);
    setOpenShipRowMissionIndex(null);
    setOpenPlacedOnTargetId(null);
    setOpenReveal(null);
    setSelectedCardIds([]);
    setOpenPile({ missionIndex, pile });
  };

  const openOnlyFlatZone = (zone: FlatPanelLocation) => {
    setOpenPile(null);
    setOpenCrewShipId(null);
    setOpenShipRowMissionIndex(null);
    setOpenPlacedOnTargetId(null);
    setOpenReveal(null);
    setSelectedCardIds([]);
    setOpenFlatLocation(zone);
  };

  const openOnlyCrewPanel = (shipId: string) => {
    setOpenPile(null);
    setOpenFlatLocation(null);
    setOpenShipRowMissionIndex(null);
    setOpenPlacedOnTargetId(null);
    setOpenReveal(null);
    setSelectedCardIds([]);
    setOpenCrewShipId(shipId);
  };

  const openOnlyShipRowPanel = (missionIndex: number) => {
    setOpenPile(null);
    setOpenFlatLocation(null);
    setOpenCrewShipId(null);
    setOpenPlacedOnTargetId(null);
    setOpenReveal(null);
    setSelectedCardIds([]);
    setOpenShipRowMissionIndex(missionIndex);
  };

  const openOnlyPlacedOnPanel = (targetId: string, group?: PlacedOnGroup) => {
    setOpenPile(null);
    setOpenFlatLocation(null);
    setOpenCrewShipId(null);
    setOpenShipRowMissionIndex(null);
    setOpenReveal(null);
    setSelectedCardIds([]);
    setOpenPlacedOnGroup(group ?? null);
    setOpenPlacedOnTargetId(targetId);
  };

  const openOnlyRevealPanel = (pile: DownloadPile) => {
    setOpenPile(null);
    setOpenFlatLocation(null);
    setOpenCrewShipId(null);
    setOpenShipRowMissionIndex(null);
    setOpenPlacedOnTargetId(null);
    setSelectedCardIds([]);
    setOpenReveal({ pile, end: 'top', ids: [] });
  };

  // "Reveal top" and "Reveal bottom" (#1070, #1078): add the card nearest that end of the pile not
  // yet revealed. Nothing moves. A tap for the other end first forgets the cards revealed so far,
  // so the revealed cards are always one run at one end of the pile.
  const revealFrom = (end: 'top' | 'bottom') => {
    if (!openReveal) return;
    const ids = end === openReveal.end ? openReveal.ids : [];
    const pile = table[openReveal.pile];
    const next = (end === 'top' ? pile : [...pile].reverse()).find((c) => !ids.includes(c.id));
    if (next) setOpenReveal({ ...openReveal, end, ids: [...ids, next.id] });
  };

  // The reveal panel's Top and Bottom (#1070), the same send the hands' buttons make. A card sent
  // to the end the panel shows stays revealed, in its new place. A card sent to the other end is
  // no longer one of the cards at this end, so it leaves the panel (#1078).
  const sendRevealSelectionToDeck = (ids: string[], position: 'top' | 'bottom') => {
    if (!openReveal) return;
    sendCardsToDeck(openReveal.pile, ids, position);
    if (position !== openReveal.end) setOpenReveal({ ...openReveal, ids: openReveal.ids.filter((id) => !ids.includes(id)) });
    setSelectedCardIds([]);
  };

  // A drag ends a press and hold (#763), and hides a hover preview (#766). Called at the drag's
  // start and again at its end, on every branch (#776): a preview that came back during the drag
  // (a hold whose release never reached `window`) must not outlive it.
  const closePreviews = () => {
    setHeldCardId(null);
    setHoveredCardId(null);
  };

  const setPlaceOnHold = (next: PlaceOnHold) => {
    placeOnHoldRef.current = next;
    setPlaceOnHoldState(next);
  };

  const clearPlaceOnHold = () => {
    if (placeOnTimerRef.current) clearTimeout(placeOnTimerRef.current);
    placeOnTimerRef.current = null;
    if (placeOnHoldRef.current !== NO_PLACE_ON_HOLD) setPlaceOnHold(NO_PLACE_ON_HOLD);
  };

  const clearViewFullTableHold = () => {
    if (viewFullTableTimerRef.current) clearTimeout(viewFullTableTimerRef.current);
    viewFullTableTimerRef.current = null;
  };

  // The hold over View full table (#1342) is open to a drag from the row of the attempting
  // personnel, in the facing phase only.
  const viewFullTableHoldEnabled =
    attemptLayoutShows &&
    table.attempt?.phase === 'face' &&
    draggingInstance !== null &&
    (attemptPersonnelCards?.some((c) => c.id === draggingInstance.id) ?? false);

  // The pointer moved onto a new drop target (#1029). Over a card in the core or the brig, other
  // than the dragged card, a timer starts, and after `PLACE_ON_HOLD_MS` it arms that card. Any
  // change of target clears the timer and the armed card, so a drop then goes to the zone again.
  const handleDragOver = (event: DragOverEvent) => {
    // Over View full table (#1342), a timer of `PLACE_ON_HOLD_MS` switches to the full table and
    // parks the attempt layout; any other target clears it. The button unmounts with the switch,
    // and the new target that dnd-kit then reports clears nothing that still runs.
    if (viewFullTableHoldEnabled && event.over?.id === VIEW_FULL_TABLE_HOLD_ID) {
      if (!viewFullTableTimerRef.current) {
        const key = attemptKey;
        viewFullTableTimerRef.current = setTimeout(() => {
          viewFullTableTimerRef.current = null;
          if (!draggingRef.current || !key) return;
          setParkedFor(key);
          setFullTableFor(key);
        }, PLACE_ON_HOLD_MS);
      }
    } else {
      clearViewFullTableHold();
    }
    const targetId = event.over ? targetIdFromOnDropId(String(event.over.id)) : null;
    if (targetId === placeOnHoldRef.current.overTargetId) return;
    clearPlaceOnHold();
    if (!targetId || targetId === cardIdOfDraggable(event.active.id)) return;
    setPlaceOnHold({ overTargetId: targetId, armedTargetId: null });
    placeOnTimerRef.current = setTimeout(() => {
      placeOnTimerRef.current = null;
      setPlaceOnHold({ overTargetId: targetId, armedTargetId: targetId });
    }, PLACE_ON_HOLD_MS);
  };

  useEffect(
    () => () => {
      if (placeOnTimerRef.current) clearTimeout(placeOnTimerRef.current);
      if (viewFullTableTimerRef.current) clearTimeout(viewFullTableTimerRef.current);
    },
    []
  );

  const handleDragStart = (event: DragStartEvent) => {
    const id = cardIdOfDraggable(event.active.id);
    closePreviews();
    clearPlaceOnHold();
    draggingRef.current = true;
    // The press point, read from the activator event, so the release can be measured against it
    // (#774, #825).
    pressRef.current = pressGeometryFrom(event.activatorEvent);
    // A drag can start from the open hand or from a ship already on a mission's ship row
    // (#599); `findInstanceAnywhere` locates a card regardless of which one it is.
    const found = findInstanceAnywhere(table, id);
    if (!found) {
      draggingRef.current = false;
      return;
    }
    if (found.zone === 'hand' || found.zone === 'dilemmaHand') {
      // A drag from an open hand closes it at once; the DragOverlay carries the card under
      // the pointer for the rest of the drag, so the source card can stay put in the (now
      // closed) hand with no jump.
      setOpenHand(null);
    }
    setDraggingInstance(found.instance);
    // A drag off the draw pile's or the dilemma pile's art (#814) carries the card face down.
    setDraggingShowsBack(event.active.data?.current?.showBack === true);

    // A drag of a card selected in the open card list panel, or in the open hand it started from
    // (#691), moves the whole selection together, in that zone's own display order (#677); a
    // drag of a card that is not selected moves only that one card, as before, even while the
    // zone holds an unrelated selection. Only one of these can ever apply to a given drag: a
    // drag starts either from an open hand or from an open panel, never both.
    // With no panel open, a drag from the row of the attempting personnel (#1165) moves its
    // selection the same way.
    const groupSource =
      found.zone === 'hand'
        ? hand
        : found.zone === 'dilemmaHand'
          ? dilemmaHand
          : openPanelCards ?? (attemptPersonnelCards?.some((c) => c.id === id) ? attemptPersonnelCards : null);
    setDraggingGroup(
      groupSource && selectedCardIds.includes(id)
        ? groupSource.filter((c) => selectedCardIds.includes(c.id))
        : [found.instance]
    );
  };

  // Whether the resolving event was recalled from the discard pile (#1764): its panel then removes it from
  // the game and offers no Resolved → Discard.
  const resolvingIsRecalled = resolvingRecalled(game);

  // Whether this drag may show the Play target (#1729), wherever the pointer is.
  const playEligible =
    draggingInstance !== null &&
    playTargetEligible({
      resolveEvents: resolveEventsOn,
      table,
      group: draggingGroup,
      fromHand: hand.some((c) => c.id === draggingInstance.id),
      fromDiscard: table.discard.some((c) => c.id === draggingInstance.id),
    });

  // Where the dragged card may be played (#1856): only for one card from the hand in play and draw, and
  // null when the model names no place, so the highlight stays as before. The table does not change
  // mid-drag, so it is computed once a drag.
  const dragPlaces = useMemo(() => {
    if (!draggingInstance || table.segment !== 'playAndDraw') return null;
    if (draggingGroup.length > 1 || !table.hand.some((c) => c.id === draggingInstance.id)) return null;
    return dragPlayPlaces(playPlacesOf(draggingInstance.card, table));
  }, [draggingInstance, draggingGroup, table]);

  // The pointer is the press point plus the drag's delta. The line is the higher of the bottom row's
  // top and the closed hand fan's top, less `PLAY_TARGET_MARGIN`, read on each move: the fan shows
  // only once the drag has closed the open hand.
  const handleDragMove = (event: DragMoveEvent) => {
    const press = pressRef.current;
    let next: number | null = null;
    if (playEligible && press) {
      const fan = document.querySelector('[data-testid="hand-closed-fan"]')?.getBoundingClientRect();
      const line = playTargetLine([bottomRow?.getBoundingClientRect().top, fan && fan.height > 0 ? fan.top : null]);
      if (line !== null && press.y + event.delta.y < line) next = line;
    }
    if (next !== playTargetAt) setPlayTargetAt(next);
  };

  // Closes a card list panel after a drag ends, unless the drag started from a card inside that very
  // panel and the panel still holds a card after the drop (#675): the player can then drag the
  // next card out with no extra tap. A drag that did not start from a given panel still closes
  // it, the same as before this change — including a panel that merely happened to be open while
  // a drag started somewhere else entirely. `dragOrigin` is the dragged card's zone before the
  // drop (found while `table` still holds its pre-drop state, in `handleDragEnd`/
  // `handleDragCancel` below); `nextTable` is `table` after the drop's move applies (or `table`
  // itself, unchanged, for a drag that dispatched no move at all, including a cancelled drag and a
  // release within the cancel radius of the press point, #774).
  const closePanelsAfterDrag = (
    dragOrigin: { instance: CardInstance; zone: TableZone } | null,
    nextTable: TableState
  ) => {
    const zone = dragOrigin?.zone;
    // Tracks whether this call closes any panel, so the selection (#677), scoped to whichever
    // panel is open, clears along with it — the same "clear it when the panel closes" rule a
    // tap on the panel's own close button follows below, in the JSX.
    let closedAPanel = false;

    if (openPile) {
      const isDragOrigin =
        typeof zone === 'object' &&
        zone.zone === 'missionPile' &&
        zone.missionIndex === openPile.missionIndex &&
        zone.pile === openPile.pile;
      const stillHasCards = nextTable.missions[openPile.missionIndex][openPile.pile].length > 0;
      if (!isDragOrigin || !stillHasCards) {
        setOpenPile(null);
        closedAPanel = true;
      }
    }

    if (openFlatLocation) {
      const isDragOrigin = zone === openFlatLocation;
      const stillHasCards = nextTable[openFlatLocation].length > 0;
      if (!isDragOrigin || !stillHasCards) {
        setOpenFlatLocation(null);
        closedAPanel = true;
      }
    }

    if (openReveal) {
      const isDragOrigin = zone === openReveal.pile;
      const stillHasCards = nextTable[openReveal.pile].some((c) => openReveal.ids.includes(c.id));
      if (!isDragOrigin || !stillHasCards) {
        setOpenReveal(null);
        closedAPanel = true;
      }
    }

    if (openCrewShipId) {
      // The panel also shows the cards placed on the ship (#957), and a drag of one of them starts
      // from this panel too (#963).
      const isDragOrigin =
        typeof zone === 'object' &&
        ((zone.zone === 'crew' && zone.shipId === openCrewShipId) ||
          (zone.zone === 'on' && zone.targetId === openCrewShipId));
      // The panel shows the ship too (#832), so it stays open after the last crew member
      // leaves, as long as the ship itself is still on the table.
      const shipStillThere = !!findInstanceAnywhere(nextTable, openCrewShipId);
      if (!isDragOrigin || !shipStillThere) {
        setOpenCrewShipId(null);
        closedAPanel = true;
      }
    }

    if (openPlacedOnTargetId) {
      const isDragOrigin = typeof zone === 'object' && zone.zone === 'on' && zone.targetId === openPlacedOnTargetId;
      // The panel shows the host card too (#881), so it stays open after the last placed card
      // leaves, as long as the host card itself is still on the table.
      const hostStillThere = !!findInstanceAnywhere(nextTable, openPlacedOnTargetId);
      if (!isDragOrigin || !hostStillThere) {
        setOpenPlacedOnTargetId(null);
        closedAPanel = true;
      }
    }

    if (openShipRowMissionIndex !== null) {
      const isDragOrigin =
        typeof zone === 'object' && zone.zone === 'shipRow' && zone.missionIndex === openShipRowMissionIndex;
      const stillHasCards = nextTable.missions[openShipRowMissionIndex].ships.length > 0;
      if (!isDragOrigin || !stillHasCards) {
        setOpenShipRowMissionIndex(null);
        closedAPanel = true;
      }
    }

    // The open hand and the open dilemma hand (#740). Unlike the four panels above,
    // `handleDragStart` already closes whichever hand a drag starts from, before the drop, so
    // the `DragOverlay` can carry the card without the fan jumping underneath it — by the time
    // this function runs, `openHand` already reads `null` for that case. So the reopen check
    // below reads `zone` (the drag's pre-drop origin) rather than `openHand`, and reopens the
    // hand the drag came from if it still holds a card. A hand left open through a drag that
    // started elsewhere (e.g. an open card list panel, per the issue's acceptance check) still
    // closes, the same as the four panels above.
    if (zone === 'hand' || zone === 'dilemmaHand') {
      if (nextTable[zone].length > 0) {
        setOpenHand(zone);
      } else {
        closedAPanel = true;
      }
    } else if (openHand) {
      setOpenHand(null);
      closedAPanel = true;
    }

    if (closedAPanel) setSelectedCardIds([]);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    closePreviews();
    const { active, over } = event;
    const id = cardIdOfDraggable(active.id);
    // The dragged card's zone before the drop, read while `table` still holds its pre-drop
    // state — used below both for the dilemma pile's from-hand routing and to decide, in
    // `closePanelsAfterDrag`, whether this drag started from an open panel (#675).
    const dragOrigin = findInstanceAnywhere(table, id);
    const press = pressRef.current;
    pressRef.current = null;
    const { armedTargetId } = placeOnHoldRef.current;
    clearPlaceOnHold();
    clearViewFullTableHold();
    setParkedFor(null);
    // A release still within the cancel radius of the press point is not a choice of a
    // target (#774, #825): the drag cancels before anything else runs, so no card moves, and the hand
    // or the panel it started from opens again.
    if (isReleaseInCancelRadius(press, event.delta)) {
      cancelDrag(dragOrigin);
      return;
    }
    // The full group this drag moves (#677): `draggingGroup` if `handleDragStart` built one
    // (it always does, for any drag that found a card), falling back to just the touched card
    // for a drag that somehow never set it (defensive only; `dragOrigin` covers the same case
    // `handleDragStart`'s own `findInstanceAnywhere` lookup would).
    const group = draggingGroup.length > 0 ? draggingGroup : dragOrigin ? [dragOrigin.instance] : [];
    setDraggingInstance(null);
    setPlayTargetAt(null);
    draggingRef.current = false;
    setDraggingGroup([]);
    // An open card list panel (#602), including the core's/the brig's own panel (#640) and a ship's
    // crew panel (#664), closes after a drag, unless the drag started from a card inside it and
    // it still holds a card after the drop (#675).

    // A drop inside the dilemma stack's own popup, on top of another card still in the stack,
    // reorders the stack instead of moving the card out of its zone (#632). The dragged card's
    // origin has to be the stack itself, and the drop has to land on another card that is still
    // in the stack — only a drag that started from this same open popup can ever land on a stack
    // card's own id (`CardListPanelCard`'s `reorderable` droppable), so this cannot misfire against
    // an unrelated drag. Returning here skips the "card left its panel" side effects a real
    // move-out triggers below (`closePanelsAfterDrag`, clearing `selectedCardIds`), since the
    // card never leaves the zone it was selected in.
    // The reveal panel (#1070) reorders its pile the same way: its cards are the top of the pile,
    // so a move between two of them moves no unrevealed card. The stack reorders only in the
    // dilemma choice (#1209): in the facing phase `orderedPanel` is null for its panel.
    if (over && orderedPanel && dragOrigin?.zone === orderedPanel.zone) {
      const overId = String(over.id);
      if (overId !== id && orderedPanel.cards.some((c) => c.id === overId)) {
        dispatch({ type: 'reorder', zone: orderedPanel.zone, id, overId });
        return;
      }
    }

    // A drop on a card of the face-up row of the dilemma choice (#1204), or on its end. The row's
    // targets exist only while it shows. A card of the stack moves to the marked place, as the
    // reorder of the panel above does. A card from anywhere else enters the stack at the marked
    // place below, through the plain move to `dilemmaStack` and a reorder after it.
    const rowTarget = over ? dilemmaStackRowTarget(String(over.id)) : null;
    const rowInsert = rowTarget
      ? dilemmaStackRowInsertPoint(
          dilemmaStack.map((c) => c.id),
          id,
          String(over!.id)
        )
      : null;
    if (rowTarget && dragOrigin?.zone === 'dilemmaStack') {
      if (rowInsert) dispatch({ type: 'reorder', zone: 'dilemmaStack', id, overId: dilemmaStack[rowInsert.slot].id });
      return;
    }

    // A drop on the dilemma pile's or the draw pile's top half (#607, #743) puts the group first
    // in the pile, in front of its existing cards; the bottom half (the default, `position`
    // undefined) puts it last. This branch does not depend on a dragged card's type
    // (`computeMoveTargetForInstance`), so it resolves the same way for every card in the group.
    // Dispatching one `move` per card, in the group's own order, keeps that order in the
    // destination for the default, appending case: each dispatch adds its card after the ones
    // already there. A 'top' drop reverses the dispatch order instead, since a repeated prepend
    // would otherwise reverse the group (#677).
    const position = over
      ? dilemmaPileHalfFromDropId(String(over.id)) ?? drawPileHalfFromDropId(String(over.id)) ?? undefined
      : undefined;
    const orderedGroup = position === 'top' ? [...group].reverse() : group;

    // Each card in the group resolves its own target and, per #677's spec, a card the drop
    // target does not accept is simply left out here — it stays in its panel, same as a lone
    // card dropped somewhere it does not fit already did.
    const actions: Extract<TableAction, { type: 'move' }>[] = [];
    const targetOver = rowTarget ? { ...over!, id: 'dilemmaStack' } : over;
    orderedGroup.forEach((instance) => {
      const routed = computeMoveTargetForInstance(targetOver, instance, table, armedTargetId);
      // A drop on the core of a core event with a "When you play this event" clause (#1796) plays it into
      // the resolving zone, as a drop on the Play target does, whenever that target may show.
      const target = routed === 'core' && playEligible && resolvesThenCore(instance.card) ? 'resolving' : routed;
      if (target) actions.push({ type: 'move', id: instance.id, to: target, position });
    });
    // Each move appends its card to the stack. A reorder onto the card that sat at the marked place
    // then puts it right before that card, so the group keeps its order there (#1204).
    const beforeId = rowInsert ? dilemmaStack[rowInsert.boundary]?.id : undefined;
    const reorders: TableAction[] = beforeId
      ? actions.map((action) => ({ type: 'reorder', zone: 'dilemmaStack', id: action.id, overId: beforeId }))
      : [];

    // One batch applies every card's own action through `tableReducer` in order, so it reaches
    // the same end state `tableReducer`, replayed below, predicts, and makes one log entry
    // (#1065). A drag that showed the card back logs its cards as unseen.
    if (actions.length > 0) dispatch({ type: 'batch', actions: [...actions, ...reorders], unseen: draggingShowsBack });
    markLanded(actions);

    // `tableReducer` is a pure function (#675): replaying the same actions here, on the side,
    // predicts the drop's outcome without waiting for the dispatches to reach the next render —
    // `closePanelsAfterDrag` needs that outcome now, to decide whether an open panel still holds
    // a card. A drag that dispatched no move (nothing was over a valid drop target, for every
    // card in the group) leaves `table` itself as the outcome: nothing moved, so nothing in any
    // panel changed either.
    const nextTable = [...actions, ...reorders].reduce((state, action) => tableReducer(state, action), table);

    // A card that actually moved is no longer in the panel it was selected in, so it drops out
    // of the selection (#677); a card the drop target did not accept stays selected, same as it
    // stays in the panel. `closePanelsAfterDrag`, below, may clear the selection entirely on top
    // of this, if the panel it belonged to closed.
    if (actions.length > 0) {
      const movedIds = new Set(actions.map((action) => action.id));
      setSelectedCardIds((ids) => ids.filter((cardId) => !movedIds.has(cardId)));
      // A revealed card that moved, even within its own pile, is no longer one of the revealed
      // top cards (#1070).
      setOpenReveal((reveal) => reveal && { ...reveal, ids: reveal.ids.filter((cardId) => !movedIds.has(cardId)) });
    }

    closePanelsAfterDrag(dragOrigin, nextTable);
  };

  // Plays the landed cue (#778) on every distinct zone the drop moved a card into. A drop that
  // moved nothing leaves the current cue alone.
  const markLanded = (actions: Extract<TableAction, { type: 'move' }>[]) => {
    if (actions.length === 0) return;
    landedNonceRef.current += 1;
    setLandedZones({ keys: new Set(actions.map((action) => landedZoneKey(action.to))), nonce: landedNonceRef.current });
    if (landedTimerRef.current) clearTimeout(landedTimerRef.current);
    landedTimerRef.current = setTimeout(() => {
      landedTimerRef.current = null;
      setLandedZones(null);
    }, LANDED_CUE_MS);
  };

  useEffect(
    () => () => {
      if (landedTimerRef.current) clearTimeout(landedTimerRef.current);
    },
    []
  );

  // The browser can cancel a touch drag (a pointercancel or a resize), and a release inside the
  // cancel radius of the press point cancels one too (#774). Clear the overlay then. No move
  // ever dispatches for a cancelled drag, so `table` itself is already the outcome
  // `closePanelsAfterDrag` needs (#675): the panel the drag started from, if any, still holds
  // every card it held before the drag, so it stays open, and the hand it started from reopens.
  const cancelDrag = (dragOrigin: { instance: CardInstance; zone: TableZone } | null) => {
    setDraggingInstance(null);
    setPlayTargetAt(null);
    draggingRef.current = false;
    setDraggingGroup([]);
    closePanelsAfterDrag(dragOrigin, table);
  };

  const handleDragCancel = () => {
    closePreviews();
    clearPlaceOnHold();
    clearViewFullTableHold();
    setParkedFor(null);
    pressRef.current = null;
    cancelDrag(draggingInstance ? findInstanceAnywhere(table, draggingInstance.id) : null);
  };

  const isEmpty = deckEmpty;
  // #742: the dilemma stack zone is only useful once one of these is true — it holds a card, or a
  // dilemma is being dragged right now (so it's a valid drop target mid-drag, the same
  // `draggingInstance` check the dilemma pile's own top/bottom split already uses for
  // `showPositionLabel`). The face-up stack of the dilemma choice (#1190) ignores it and always
  // shows, and the dilemma hand shows only there (#1223).
  const dilemmaStackVisible = dilemmaStack.length > 0 || draggingInstance?.card.type === 'dilemma';
  const previewCardId = heldCardId ?? hoveredCardId;
  const held = previewCardId ? findInstanceAnywhere(table, previewCardId) : null;
  // A hover ends when its card moves away from the pointer (#784): a card that a table change
  // moves out from under a still pointer sends no `pointerleave`. Checked after every render, so
  // after every move of a card, against the last place the pointer was seen. The preview takes
  // no pointer events, so `elementFromPoint` sees the table under it.
  useEffect(() => {
    const point = pointerRef.current;
    if (!hoveredCardId || !point || typeof document.elementFromPoint !== 'function') return;
    const under = document.elementFromPoint(point.x, point.y);
    if (!under?.closest(previewCardSelector(hoveredCardId))) setHoveredCardId(null);
  });
  // A press anywhere closes the preview, and does nothing else (#784): it does not select a card,
  // open a panel, start a hold or start a drag, and its click is swallowed. The listener is on
  // `window` in the capture phase, so it runs before the table's own handlers and dnd-kit's. A
  // press on the card a mouse hovers is the exception: that press acts on the card it previews.
  useEffect(() => {
    if (!previewCardId || draggingInstance) return;
    const onPress = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!heldCardId && hoveredCardId && target?.closest(previewCardSelector(hoveredCardId))) return;
      event.stopPropagation();
      event.preventDefault();
      swallowClickOf(event);
      setHeldCardId(null);
      setHoveredCardId(null);
    };
    window.addEventListener('pointerdown', onPress, true);
    return () => window.removeEventListener('pointerdown', onPress, true);
  }, [previewCardId, heldCardId, hoveredCardId, draggingInstance]);
  const openCrewShip = openCrewShipId ? findInstanceAnywhere(table, openCrewShipId)?.instance : null;
  // The Attempt button of the open away team or crew panel (#1163), given only where `canAttempt` says yes.
  const attemptFrom = (panel: AttemptPanel) => (canAttempt(table, panel) ? () => setAttemptPopup(panel) : undefined);
  const attemptDefaultsOpen = attemptPopup ? attemptDefaults(table, attemptPopup) : null;
  const attemptRulesOpen = attemptPopup ? attemptMissionRulesOf(table, attemptPopup) : null;
  // The popup's Start closes it and every panel, and clears the selection.
  const closeAfterStart = () => {
    setAttemptPopup(null);
    setOpenPile(null);
    setOpenCrewShipId(null);
    setSelectedCardIds([]);
  };
  // Start in a bot game (#1299): the bot draws and chooses its stack, then one `botAttempt` starts
  // the attempt in `'face'`. While it chooses, the popup stays open and undo does nothing.
  const botStart = useBotAttemptStart(
    table,
    (action) => {
      dispatch(action);
      closeAfterStart();
    },
    cardTextOn,
    botRedrawUseOf(game)?.row ?? null
  );
  // A split Start (#2151): the attempt waits in step 2.a while a response is offered, and the bot draws as soon as
  // the last one is used, skipped or passed. Only an action that adds to the log draws, so an undo back into the
  // window waits for the strip's Bot draws.
  const botDrawReady = botDrawWaiting(game) && !botStart.choosing;
  const botDrawLogLength = useRef(game.log.length);
  useEffect(() => {
    const grew = game.log.length > botDrawLogLength.current;
    botDrawLogLength.current = game.log.length;
    if (botDrawReady && grew) botStart.draw();
  }, [botDrawReady, game.log.length, botStart]);
  // The undo button and Ctrl/Cmd+Z (#1194): the table goes back to the snapshot of the last log
  // entry, and the entry leaves the log. A panel, a hand or a selection may point at cards the
  // undone table holds elsewhere, so every one of them closes, as after a drag from outside them.
  // Nothing is undone while the bot chooses its stack (#1299): its reply needs the table it drew from.
  // A restored log can have fewer snapshots than entries (#1400, #1401): a save from before #1401 has
  // none, and a full quota keeps only the newest. So the button follows `game.undo` and not the log.
  const lastLogEntry = game.undo.length && game.log.length ? game.log[game.log.length - 1] : null;
  const handleUndo = () => {
    if (draggingRef.current || botStart.choosing || !game.undo.length) return;
    closePanelsAfterDrag(null, game.undo[game.undo.length - 1]);
    setSelectedCardIds([]);
    dispatch({ type: 'undo' });
  };
  // The redo button, Ctrl/Cmd+Shift+Z and Ctrl+Y (#1403): the table goes back to the table the last
  // undone action left, never a new run of it, so a redone shuffle keeps its order, and the entry
  // comes back to the log. It closes the panels as undo does.
  const nextRedo = game.redo.length ? game.redo[game.redo.length - 1] : null;
  const handleRedo = () => {
    if (draggingRef.current || botStart.choosing || !nextRedo) return;
    closePanelsAfterDrag(null, nextRedo.table);
    setSelectedCardIds([]);
    dispatch({ type: 'redo' });
  };
  const undoFromKeyboard = useEffectEvent(() => handleUndo());
  const redoFromKeyboard = useEffectEvent(() => handleRedo());
  useEffect(() => {
    if (!finePointer) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey) return;
      const key = event.key.toLowerCase();
      const undo = key === 'z' && (event.ctrlKey || event.metaKey) && !event.shiftKey;
      // Cmd+Y is left alone: Safari and Chrome on macOS use it for the history.
      const redo = (key === 'z' && (event.ctrlKey || event.metaKey) && event.shiftKey) || (key === 'y' && event.ctrlKey);
      if (!undo && !redo) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      if (undo) undoFromKeyboard();
      else redoFromKeyboard();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finePointer]);
  const openPlacedOnTarget = openPlacedOnTargetId ? findInstanceAnywhere(table, openPlacedOnTargetId)?.instance : null;
  // The cards of whichever card list panel is currently open, if any — only one panel is ever open
  // at a time. Used both to build a multi-select drag's group (`handleDragStart`) and to pass
  // the right card list to whichever `<CardListPanel>` below is rendered.
  // The reveal panel's cards (#1070): the pile's revealed cards, in pile order.
  const revealedCards = openReveal ? table[openReveal.pile].filter((c) => openReveal.ids.includes(c.id)) : null;
  const openPanelCards: CardInstance[] | null = revealedCards
    ? revealedCards
    : openPile
    ? missions[openPile.missionIndex][openPile.pile]
    : openFlatLocation
    ? openFlatLocation === 'core'
      ? core
      : openFlatLocation === 'brig'
      ? brig
      : openFlatLocation === 'drawDeck'
      ? drawDeck
      : openFlatLocation === 'dilemmaPile'
      ? dilemmaPile
      : openFlatLocation === 'discard'
      ? discard
      : dilemmaStack
    : openCrewShip
    ? openCrewShip.crew ?? []
    : openPlacedOnTarget
    ? (openPlacedOnTarget.placedOn ?? []).filter((c) => !openPlacedOnGroup || placedOnGroupOf(c) === openPlacedOnGroup)
    : openShipRowMissionIndex !== null
    ? missions[openShipRowMissionIndex].ships
    : null;
  // A drag that started from a card inside the dilemma stack's own popup (#632's reorder) needs
  // that popup to stay on screen for the rest of the drag: the card the player is aiming at, a
  // neighbour still in the stack, is inside the popup too, so hiding it (the same
  // `hidden={draggingInstance !== null}` every other panel below still uses, `CardListPanel`'s own
  // #598/#611 convention) leaves nothing for the player to aim at. `table` still holds the
  // dragged card in `dilemmaStack` for the whole drag — the reorder/move dispatch only runs at
  // the drop, in `handleDragEnd` — so re-deriving the drag's origin zone here, the same way
  // `dragOrigin` does inside `handleDragEnd` itself, reliably answers "did this drag start in the
  // stack popup" for as long as the drag runs, including one that ends by dropping the card
  // somewhere else entirely (the dilemma hand, a mission): that drop still moves the card, same
  // as before this popup started staying visible for it.
  // The reveal panel of a pile's top cards (#1070) is the other ordered panel, and works the same
  // way. `orderedPanel` names whichever of the two is open: its zone, its cards and its location.
  // The stack's panel counts only in the dilemma choice (#1209): in the facing phase nothing
  // reorders the stack, so its panel hides during a drag like every other flat panel.
  const orderedPanel: { zone: ReorderZone; cards: CardInstance[]; location: PanelLocation } | null =
    openReveal && revealedCards
      ? { zone: openReveal.pile, cards: revealedCards, location: `${openReveal.pile}Reveal` }
      : openFlatLocation === 'dilemmaStack' && table.attempt?.phase === 'choose'
      ? { zone: 'dilemmaStack', cards: dilemmaStack, location: 'dilemmaStack' }
      : null;
  const dragFromOrderedPanel =
    draggingInstance !== null &&
    orderedPanel !== null &&
    findInstanceAnywhere(table, draggingInstance.id)?.zone === orderedPanel.zone;

  // Keeping the popup visible mid-drag (above) is not enough on its own: dnd-kit's collision
  // detection ranks droppables purely by their on-screen rects, oblivious to which element paints
  // on top, so a stack card's own reorder droppable can lose to a mission's `ship-row-<n>` zone
  // that happens to overlap it at a short viewport (#632's review, 568x320). Restricting the
  // candidate droppables by whether the pointer is inside the popup's own row fixes this without
  // touching every other drag on the table: inside the popup, only the stack cards' reorder
  // droppables can win, so a drop there always reorders; outside it, the stack cards are excluded
  // so a drop still reaches whatever zone is under the pointer, same as before this popup started
  // staying open (dnd-kit only reports a stack card as a candidate at all when the pointer is
  // already over its own rect, which only happens inside the popup, so this exclusion never hides
  // a legitimate target elsewhere on the table).
  const orderedPanelCollisionDetection: CollisionDetection = (args) => {
    if (!dragFromOrderedPanel || !orderedPanel) return collisionDetection(args);
    const panelEl = document.querySelector(`[data-testid="card-list-panel-${orderedPanel.location}"]`);
    const panelRect = panelEl?.getBoundingClientRect();
    const pointer = args.pointerCoordinates;
    const insidePanel =
      !!panelRect &&
      !!pointer &&
      pointer.x >= panelRect.left &&
      pointer.x <= panelRect.right &&
      pointer.y >= panelRect.top &&
      pointer.y <= panelRect.bottom;
    const stackCardIds = new Set(orderedPanel.cards.map((c) => c.id));
    const droppableContainers = args.droppableContainers.filter((container) =>
      insidePanel ? stackCardIds.has(String(container.id)) : !stackCardIds.has(String(container.id))
    );
    return collisionDetection({ ...args, droppableContainers });
  };

  if (isPortrait) {
    return <RotateDeviceOverlay />;
  }

  return (
    <>
      {/* Scroll room only. Mobile Safari hides its toolbar when the document scrolls, and keeps it
          hidden only while the document is taller than the toolbar-hidden viewport (100lvh). An
          app added to the home screen has no toolbar, and a scrolled document there takes a tap
          above the finger, so it gets no spacer (#1155). */}
      {fullscreen.standalone !== true && (
        <div aria-hidden="true" data-testid="practice-scroll-spacer" className="h-[calc(100lvh+120px)]" />
      )}
      {debugTaps && <TapDebugOverlay standalone={fullscreen.standalone} />}

      {/* Game layer: fixed inset-0 always fills the visible area as the toolbar shows and hides */}
      <div ref={setGameLayer} data-testid="practice-game-layer" className={`fixed inset-0 bg-gradient-page ${TABLE_3D_CLASS} font-body text-text-primary flex flex-col`}>
        {/* The warning of a Load deck that dropped cards the card data does not have (#1616). */}
        {missingCards > 0 && (
          <div
            className={`fixed top-2 inset-x-0 ${LAYER_LOAD_WARNING} flex justify-center px-4 pointer-events-none`}
            style={safeAreaMargins('top', 'left', 'right')}
          >
            <div
              role="status"
              data-testid="deck-missing-cards-warning"
              className="pointer-events-auto bg-amber-900/90 border border-amber-700 text-amber-100 text-sm rounded-lg px-4 py-2 shadow-xl flex items-center gap-3"
            >
              <span>{missingCardsMessage(missingCards)}</span>
              <PlaytestSignInHint />
              <button
                type="button"
                onClick={() => setMissingCards(0)}
                className="text-amber-200 hover:text-white"
                aria-label="Dismiss"
              >
                <FaTimes />
              </button>
            </div>
          </div>
        )}
        {/* The home for whole-game controls (#722): Reset and Load deck (#780). Rendered outside the
            isEmpty/!isEmpty split below so it's there in both states. */}
        <GameMenu
          open={gameMenuOpen}
          onToggle={() => setGameMenuOpen((open) => !open)}
          onClose={() => setGameMenuOpen(false)}
          onReset={handleResetClick}
          onLoadDeck={handleLoadDeckClick}
          onEditDeck={handleEditDeckClick}
          editDeckDisabled={!online}
          onDecklist={handleDecklistClick}
          onGameLog={handleGameLogClick}
          onControls={handleControlsClick}
          onHomeScreenHelp={() => {
            setGameMenuOpen(false);
            setHomeScreenHelpOpen(true);
          }}
          fullscreen={fullscreen}
          deck={dealtDeck}
          deckName={dealtDeckName()}
          offline={offlineDecks}
          update={serviceWorkerUpdate}
          undoLabel={lastLogEntry ? `Undo: ${logEntryText(lastLogEntry)}` : null}
          onUndo={handleUndo}
          redoLabel={nextRedo ? `Redo: ${logEntryText(nextRedo.entry)}` : null}
          onRedo={handleRedo}
          undoRedoRow={!finePointer && !attemptLayoutShows}
          turnScoreColumn={!attemptLayoutShows}
          turnCounters={turnCountersOn}
          onToggleTurnCounters={() => setTurnCountersOn((on) => !on)}
          cardText={cardTextOn}
          onToggleCardText={() => setCardTextOn((on) => !on)}
          resolveEvents={resolveEventsOn}
          onToggleResolveEvents={() => setResolveEventsOn((on) => !on)}
          checkRules={checkRulesOn}
          onToggleCheckRules={() => setCheckRulesOn((on) => !on)}
          pileCarousel={pileCarouselOn}
          onTogglePileCarousel={() => setPileCarouselOn((on) => !on)}
          botGame={table.opponent === 'bot'}
          botPile={table.botPile}
          plainDeck={plainDeck}
          botPileName={table.botPile?.name ?? CHULA_BOT_PILE_NAME}
          touch={!finePointer}
        />
        {decklistOpen && <DecklistPanel deck={dealtDeck} onClose={() => setDecklistOpen(false)} />}
        {gameLogOpen && <GameLogPanel log={game.log} onClose={() => setGameLogOpen(false)} />}
        {chargeChipShown && (
          <ChargeChip
            charges={turnCountersOn ? chipCharges : []}
            warnings={chipWarnings}
            onCorrect={(target, cost, source, count) => {
              correctCharge(target, cost, source, count);
              // A correction through the chip keeps it up for its full time again.
              setChargeChip((chip) => (chip ? { ...chip } : chip));
            }}
            onRaiseLimit={(target, delta, source) => {
              raiseLimit(target, delta, source);
              setChargeChip((chip) => (chip ? { ...chip } : chip));
            }}
            onChoosePersonnel={(target, source) => {
              setPersonnelChoice({ target, source });
              setChargeChip(null);
            }}
            onChooseDownload={(target, source) => {
              setDownloadChoice({ target, source });
              setChargeChip(null);
            }}
            onNameDilemma={(target, source, cost) => {
              setDilemmaNaming({ target, source, cost });
              setChargeChip(null);
            }}
            uses={{
              ...cardUseHandlers,
              onUse: (target, id) => {
                cardUseHandlers.onUse(target, id);
                setChargeChip((chip) => (chip ? { ...chip } : chip));
              },
            }}
            deckDiscard={{
              ...deckDiscardHandlers,
              onDiscard: (target, source) => {
                deckDiscardHandlers.onDiscard(target, source);
                setChargeChip((chip) => (chip ? { ...chip } : chip));
              },
            }}
            missionSpend={
              chipSpend
                ? { label: missionSpendOffers.get(chipSpend.slot)!.label, short: missionSpendOffers.get(chipSpend.slot)!.short, onSpend: missionSpendOffers.get(chipSpend.slot)!.onPress }
                : undefined
            }
          />
        )}
        {turnCountersOn && countersListOpen && currentCounters && (
          <TurnCountersList
            charges={turnCharges(game.log, turn)}
            counters={currentCounters}
            onCorrect={correctCharge}
            onRaiseLimit={raiseLimit}
            onChoosePersonnel={(target, source) => {
              setPersonnelChoice({ target, source });
              setCountersListOpen(false);
            }}
            onChooseDownload={(target, source) => {
              setDownloadChoice({ target, source });
              setCountersListOpen(false);
            }}
            onNameDilemma={(target, source, cost) => {
              setDilemmaNaming({ target, source, cost });
              setCountersListOpen(false);
            }}
            uses={cardUseHandlers}
            deckDiscard={deckDiscardHandlers}
            onAdjustLimit={(delta) => dispatch({ type: 'adjustCounterLimit', delta })}
            onTurnChoice={(delta, source) => dispatch({ type: 'adjustCounterLimit', delta, source })}
            pending={pendingDiscountsOf(game.log, turn)}
            onDismiss={(target) => dispatch({ type: 'dismissDiscount', target })}
            onClose={() => setCountersListOpen(false)}
          />
        )}
        {completionPanel !== null && completionEffectOf(table, completionPanel) && (
          <CompletionEffectPanel
            table={table}
            missionIndex={completionPanel}
            effect={completionEffectOf(table, completionPanel)!}
            onComplete={(actions) => {
              dispatch(
                actions.length
                  ? completionBatch(completionPanel, actions)
                  : { type: 'setMissionCompleted', missionIndex: completionPanel, completed: true }
              );
              setCompletionPanel(null);
            }}
            onClose={() => setCompletionPanel(null)}
          />
        )}
        {spendPicker?.candidates && (
          <MissionSpendPicker
            title={cardDisplayName(missions[spendPicker.slot].mission!.card)}
            counters={spendPicker.spend.counters}
            choices={spendPicker.candidates}
            onChoose={(id) => {
              dispatch({ type: 'missionSpend', slot: spendPicker.slot, ids: [id] });
              setSpendPickerSlot(null);
            }}
            onClose={() => setSpendPickerSlot(null)}
          />
        )}
        {dilemmaNaming && (
          <DilemmaNamePicker
            title={dilemmaNaming.source}
            titles={nameableDilemmaTitles(table, data)}
            onChoose={(named) => {
              dispatch({ type: 'correctCharge', target: dilemmaNaming.target, cost: dilemmaNaming.cost, source: dilemmaNaming.source, named });
              setDilemmaNaming(null);
            }}
            onClose={() => setDilemmaNaming(null)}
          />
        )}
        {renaming && renamingStep && !dilemmaNaming && (
          <DilemmaNamePicker
            title={cardDisplayName(renaming.card)}
            heading={`${cardTitleOf(cardDisplayName(renaming.card))}: name ${nameCardOptionsOf(renamingStep.of).what}`}
            titles={nameCardOptionsOf(renamingStep.of).titles}
            onChoose={(named) => {
              dispatch({ type: 'setNamed', id: renaming.id, named });
              setRenamingId(null);
            }}
            onClose={() => setRenamingId(null)}
          />
        )}
        {personnelChoice && (
          <PersonnelChoicePanel
            title={personnelChoice.source}
            groups={personnelCandidateGroups(table)}
            onConfirm={(ids) => {
              dispatch({ type: 'choosePersonnel', ids, ...personnelChoice });
              setPersonnelChoice(null);
            }}
            onClose={() => setPersonnelChoice(null)}
          />
        )}
        {downloadChoiceOffer && downloadChoice && (
          <DownloadChoicePanel
            title={downloadChoice.source}
            label={downloadChoiceOffer.label}
            cards={table.drawDeck.filter((c) => c.card?.type === downloadChoiceOffer.download)}
            max={downloadChoiceOffer.max}
            discount={downloadChoiceOffer.discount}
            onConfirm={(ids) => {
              dispatch({ type: 'downloadForCharge', ids, ...downloadChoice });
              setDownloadChoice(null);
            }}
            onClose={() => setDownloadChoice(null)}
          />
        )}
        {attemptDefaultsOpen && (
          <AttemptDialog
            mission={cardDisplayName(missions[attemptDefaultsOpen.missionIndex].mission!.card)}
            personnel={attemptDefaultsOpen.personnel}
            subtract={attemptDefaultsOpen.subtract}
            rules={attemptRulesOpen ?? undefined}
            bot={table.opponent === 'bot'}
            choosing={botStart.choosing}
            warningsFor={
              checkRulesOn && table.opponent !== 'bot' ? (personnel) =>
                    attemptWarningsOf(table, { ...attemptDefaultsOpen, personnel }).map((w) => ({ rule: w.rule, text: ruleWarningText(w) }))
                : undefined
            }
            onCancel={() => {
              botStart.cancel();
              setAttemptPopup(null);
            }}
            onStart={(personnel, subtract, bot, mission) => {
              if (bot && table.opponent === 'bot') {
                // With a 2.a response on the table (#2151), the start alone, and the bot draws after it.
                const begin = { type: 'startAttempt' as const, ...attemptDefaultsOpen, personnel, subtract, ...bot, ...mission, ...(cardTextOn ? { cardText: true as const } : {}) };
                if (botStartSplits(game, begin)) {
                  dispatch({ ...begin, botSplit: true });
                  closeAfterStart();
                  return;
                }
                botStart.start({ ...attemptDefaultsOpen, personnel, subtract, ...bot, ...mission });
                return;
              }
              dispatch({ type: 'startAttempt', ...attemptDefaultsOpen, personnel, subtract, ...bot, ...mission });
              closeAfterStart();
            }}
          />
        )}
        {controlsOpen && <ControlsPanel onClose={() => setControlsOpen(false)} />}
        {homeScreenHelpOpen && <HomeScreenHelp onClose={() => setHomeScreenHelpOpen(false)} />}

        {drive.showPicker && !online && (
          <OfflineDeckPicker
            decks={offlineDecks.decks}
            botPiles={offlineDecks.botPiles}
            onChoose={(record, pile) => playOfflineDeck(record, true, pile)}
            onClose={drive.closePicker}
          />
        )}

        {drive.showPicker && online && (
          <PracticeDeckPicker
            driveFiles={drive.driveFiles}
            onLoadDilemmas={loadDriveDilemmas}
            onPlayBot={playDriveBot}
            botPiles={botPiles.choices}
            botPilesLoading={botPiles.loading}
            onOpenBotPiles={botPiles.load}
            canKeepCurrent={canKeepCurrentMissionsAndDraw}
            championshipEvents={drive.championshipEvents}
            beginnerDecks={drive.beginnerDecks}
            inProgress={drive.loading}
            onClose={drive.closePicker}
            isSignedIn={!!drive.session}
            hasDriveScope={drive.session?.hasDriveScope ?? false}
            driveAccessExpired={drive.session?.driveAccessExpired ?? false}
            onSignIn={drive.signInToDrive}
            browsedFolder={drive.browsedFolder}
            onBrowseFolder={drive.setBrowsedFolder}
          />
        )}

        {deckNotOffline && (
          <div
            data-testid="deck-not-offline"
            className="flex flex-col items-center justify-center flex-1 gap-3 p-8 text-text-muted"
          >
            <p className="text-lg text-text-primary">This deck is not available offline.</p>
            <p className="text-sm">Choose a deck that is available offline to play instead.</p>
            <div className="w-full max-w-sm">
              <OfflineDeckList
                decks={offlineDecks.decks}
                botPiles={offlineDecks.botPiles}
                onChoose={(record, pile) => playOfflineDeck(record, false, pile)}
              />
            </div>
          </div>
        )}

        {!deckNotOffline && isEmpty && (
          <div className="flex flex-col items-center justify-center flex-1 text-text-muted gap-2 p-8">
            <FaLayerGroup className="text-4xl" />
            <p className="text-lg">No draw cards in deck.</p>
            <p className="text-sm">Add cards to your draw deck in the deck builder, then come back here.</p>
            <Link href="/decks" className="mt-4 btn-icon">
              Go to Deck Builder
            </Link>
          </div>
        )}

        {!deckNotOffline && !isEmpty && (
          <DndContext
            sensors={sensors}
            // A ship's own crew drop zone (`crew-<shipId>`) sits nested inside its ship row's
            // drop zone (`ship-row-<idx>`), which is larger, which itself sits inside its
            // mission column. dnd-kit's default collision detection (`rectIntersection`) ranks
            // the droppable with the greatest overlap ratio first, which is usually one of the
            // bigger enclosing zones, not the smaller one nested inside it — so a personnel or
            // equipment card dropped on a ship would file into the mission's personnel pile
            // instead of boarding (#645). `collisionDetection` re-ranks the same overlap set by
            // area instead, smallest first, so the most-nested zone the dragged card touches
            // always wins.
            collisionDetection={orderedPanelCollisionDetection}
            onDragStart={handleDragStart}
            onDragMove={handleDragMove}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
          >
            {/* The dragged card's type, shared with every drop zone so each one can show its own
                highlight during a drag (#608). `draggingInstance` already tracks it for the drag
                overlay below. */}
            <DraggedCardTypeProvider value={draggingInstance?.card.type ?? null}>
            <PlayPlacesProvider value={dragPlaces}>
            <LandedZoneProvider value={landedZones}>
            <CardHoldProvider value={cardHold}>
            <PlaceOnHoldProvider value={placeOnHold}>
            <RangeUsedProvider value={rangeUsedInfo}>
            <TableCardUseProvider value={tableCardUses}>
            <NamedCardProvider value={namedCards}>
            <MissionSpendProvider value={missionSpendOffers}>
            {/* Each padding grows by the safe-area inset of its side (#1383, #1384), so the bottom
                row clears the home indicator, the table clears the notch, and the background stays
                full-bleed under both. The scale hooks read the bottom padding from the computed
                style, and get the side insets as numbers. */}
            <div className="flex flex-col flex-1 p-4" style={contentPadding(safeArea)}>
              {/* The attempt layout (#1164) in place of the mission row while an attempt is in
                  progress. Only one of the two is mounted, so each droppable is mounted once: the
                  parked attempt layout of #1342 mounts only the row, with its droppable disabled. */}
              {(attemptLayoutShows || attemptLayoutParked) && table.attempt ? (
                <AttemptLayout
                  parked={!attemptLayoutShows}
                  viewFullTableHoldEnabled={viewFullTableHoldEnabled}
                  modifiersText={attemptModifiersText(table)}
                  donePrompt={attemptDonePromptText(table)}
                  abilities={abilityOffers.filter((o) => windowOf(o.ability) !== 'facingDilemma').map((o) => ({
                    key: `${o.id}:${o.ability.index}:${o.targetId}`,
                    cardId: o.id,
                    label: `${o.name.split(' ')[0]}: ${o.ability.label}`,
                    title: `${o.name}: ${o.ability.text}`,
                    onUse: () => dispatch({ type: 'useAttemptAbility', id: o.id, index: o.ability.index, targetId: o.targetId }),
                  }))}
                  attempt={table.attempt}
                  slot={missions[table.attempt.missionIndex]}
                  sizes={attemptSizes}
                  personnelCount={attemptPersonnelCards?.length ?? 0}
                  desktop={finePointer}
                  layoutRef={setAttemptLayoutEl}
                  stripRef={setAttemptStrip}
                  onViewFullTable={() => setFullTableFor(attemptKey)}
                  onEndAttempt={() => {
                    if (attemptDoneFailsWithStop(table) && !window.confirm(ATTEMPT_FAIL_CONFIRM)) return;
                    dispatch({ type: 'endAttempt' });
                  }}
                  onOpenPile={(missionIndex, pile) => openOnlyMissionPile(missionIndex, pile)}
                  onShipClick={handleShipClick}
                  onOpenShipRow={(missionIndex) => openOnlyShipRowPanel(missionIndex)}
                  onOpenPlacedOn={openOnlyPlacedOnPanel}
                  onFlipMission={(id) => dispatch({ type: 'flipMission', id })}
                  onSetMissionCompleted={setMissionCompleted}
                  selectedIds={selectedCardIds}
                  botMarks={botRowMarks}
                  onToggleSelect={toggleCardSelection}
                  onSelectIds={setSelectedCardIds}
                  onSetStopped={setStoppedForSelection}
                  onShuffle={(location) => dispatch({ type: 'shuffle', location })}
                  moveDestinations={attemptMoveDestinations(table)}
                  onMoveSelection={moveAttemptSelection}
                  canDrawDilemma={dilemmaPile.length > 0}
                  onDrawDilemma={drawChoiceDilemma}
                  onBotDraw={botDrawReady ? () => botStart.draw() : undefined}
                  onSetPhase={setAttemptPhase}
                  dilemmaStack={
                    table.attempt.phase === 'choose' ? (
                      <DilemmaStackFaceUp
                        stack={dilemmaStack}
                        onOpen={() => openOnlyFlatZone('dilemmaStack')}
                        width={attemptSizes.choice.stackWidth}
                        height={attemptSizes.choice.stackHeight}
                        cardWidth={attemptSizes.choice.stackCardWidth}
                        cardHeight={attemptSizes.choice.stackCardHeight}
                        wholeCards={attemptSizes.choice.stackWholeCards}
                      />
                    ) : (
                    <DilemmaStackPile
                      stack={dilemmaStack}
                      onOpen={() => openOnlyFlatZone('dilemmaStack')}
                      onReveal={() => dispatch({ type: 'flip', id: dilemmaStack[0].id })}
                      // #1536: in a bot game the empty stack of `'face'` shows its outline.
                      visible={dilemmaStackVisible || table.opponent === 'bot'}
                      choseNone={!!table.attempt.botChoseNone}
                      width={attemptSizes.stackWidth}
                      height={attemptSizes.stackHeight}
                      cardWidth={attemptSizes.stackCardWidth}
                      botLabel={prevented || (botResolve?.resolvable && botResolve.returned) ? null : botLabelText}
                      onDismissBotLabel={() => {
                        if (botLabel) setDismissedBotLabels((ids) => new Set(ids).add(botLabel.id));
                      }}
                      resolvePreview={botResolvePreview}
                      resolved={botResolved}
                      resolvePending={botResolvePending}
                      onResolve={resolveRevealedDilemma}
                      selectAgain={selectAgainEvent ? cardDisplayName(selectAgainEvent.card) : null}
                      onSelectAgain={() => selectAgainEvent && dispatch({ type: 'selectAgain', eventId: selectAgainEvent.id })}
                      replacePicks={replacePicks}
                      onReplacePick={(from, to) => replaceOptions && dispatch({ type: 'replacePick', cardId: replaceOptions.cardId, from, to })}
                      abilities={facingAbilities}
                    />
                    )
                  }
                />
              ) : null}
              {attemptLayoutParked && (
                <RemeasureDroppables sizes={[scale, missionScale, shipRows, flatWidths, panelBottom, bottomRowScale]} />
              )}
              {!attemptLayoutShows && (
                <>
              {/* Mission row: 5 positional slots dealt face up on a new game and on reset (#597),
                  across the full width. The dilemma stack lives only in the attempt layout
                  (#1170), so the full table shows none, during an attempt too. The row moves
                  down once the dilemmas under a mission poke out past the padding above it (#968). */}
              <div
                ref={setMissionRows}
                className="flex flex-row gap-2 justify-center items-start"
                style={{
                  paddingTop: underMissionHeadroom(missionScale, finePointer),
                  // The row keeps the column left of it free for the turn and score controls
                  // (#1337, #1451), the reservation `useMissionScale` sized the row for.
                  paddingLeft: TOUCH_CONTROLS_COLUMN,
                  paddingRight: MENU_BUTTON_GUTTER,
                }}
              >
                <TablePlane testId="tilted-board" hingeBox={bottomRow} mat matTop={underMissionHeadroom(missionScale, finePointer)}>
                <MissionRow
                  missions={missions}
                  onOpenPile={(missionIndex, pile) => openOnlyMissionPile(missionIndex, pile)}
                  onShipClick={handleShipClick}
                  onOpenShipRow={(missionIndex) => openOnlyShipRowPanel(missionIndex)}
                  onOpenPlacedOn={openOnlyPlacedOnPanel}
                  onFlipMission={(id) => dispatch({ type: 'flipMission', id })}
                  onSetMissionCompleted={setMissionCompleted}
                  attempt={table.attempt}
                  onBackToAttempt={() => setFullTableFor(null)}
                  scale={missionScale}
                  shipRows={shipRows}
                  desktop={finePointer}
                  slotBudget={desktopMissionSlotBudget(gameLayerWidth, safeAreaSides, DESKTOP_FULL_TABLE_RESERVE)}
                />
                </TablePlane>
              </div>
              <TurnScoreColumn
                turn={turn}
                segment={table.segment}
                next={nextSegmentOf(table, endOfTurn)}
                score={score}
                onNextTurn={nextTurn}
                onAdjustScore={adjustScore}
                layout={turnScoreColumnLayout({
                  systemControls: fullscreen.isFullscreen && fullscreen.systemControlsInset,
                  top: turnScoreTop + safeArea.top,
                  // The column reaches the bottom edge, since the closed hand left the bottom row (#1489).
                  roomBottom: gameLayerHeight > 0 ? gameLayerHeight - safeArea.bottom - CONTENT_PADDING : 0,
                })}
                top={turnScoreTop}
                touch={!finePointer}
                counters={currentCounters}
                onOpenCounters={() => setCountersListOpen(true)}
                blockedBy={turnBlockedBy}
                warning={turnWarning}
                openingHand={
                  table.openingHand === 'pending'
                    ? { onDraw: () => dispatch({ type: 'drawOpeningHand' }), empty: table.drawDeck.length === 0 }
                    : null
                }
              />
                </>
              )}

              {/* Bottom row, anchored to the bottom. From left to right: discard pile, draw pile,
                  core, brig. The dilemma pile is the rightmost zone, at the right edge. The row
                  starts right of the left column (`TOUCH_CONTROLS_COLUMN`), as the mission row does,
                  so the column runs down to the bottom edge, and the closed hands are small fans on
                  top of the core and the brig that take no width here (#1489). The
                  push-below-the-viewport offset (#130, #636) is gone entirely now (#682): every
                  zone here fits the table's own height, so `items-end` alone aligns every zone's
                  bottom edge to this row's own bottom edge, the same edge core and the brig
                  already used. */}
              <div
                ref={setBottomRow}
                className="mt-auto flex flex-row items-end"
                style={{ paddingLeft: TOUCH_CONTROLS_COLUMN }}
              >
                {/* The bottom row lies on the tilted table with the board (`TablePlane`), but not in
                    the attempt layout, whose board stays flat. */}
                <TablePlane testId="tilted-bottom-row" hingeBox={bottomRow} enabled={!attemptLayoutShows} className="flex-1 min-w-0 flex flex-row items-end gap-2">
                <div className="flex flex-row items-end gap-2">
                  <div className="flex flex-col items-center gap-1">
                    <DiscardPile
                      topCard={discard[discard.length - 1]}
                      count={discard.length}
                      under={discard.slice(0, -1).reverse()}
                      onOpen={() => openOnlyFlatZone('discard')}
                      rowScale={bottomRowScale}
                    />
                  </div>

                  {/* The draw deck, with its Shuffle, Download (#690) and reveal (#1070) buttons
                      stacked over its left edge (`PileControls`). The turn and score controls sit in
                      the column left of the missions on either device (#1337, #1451). */}
                  <div className="flex flex-row items-end">
                    <PileControls
                      label="draw deck"
                      shuffleLabel="Shuffle"
                      count={drawDeck.length}
                      onShuffle={() => shufflePile('drawDeck')}
                      onDownload={() => openOnlyFlatZone('drawDeck')}
                      onReveal={() => openOnlyRevealPanel('drawDeck')}
                    />
                    <div data-testid="draw-deck-column" className="flex flex-col items-center gap-1">
                      {/* The draw deck (#743): the same top/bottom drop-half split as the dilemma
                          pile, so a card dragged from any zone can be filed back in at either
                          end of the deck, not only drawn from the top. */}
                      <DrawPileButton
                        count={drawDeck.length}
                        topCard={drawDeck[0]}
                        onDraw={drawOne}
                        showPositionLabel={draggingInstance !== null}
                        shuffleCount={shuffleCounts.drawDeck}
                        rowScale={bottomRowScale}
                      />
                    </div>
                  </div>

                </div>

                {/* The core and the brig share the bottom row's free space (#1029), measured
                    here, and grow into it as cards are added. */}
                <div ref={setFlatRows} data-testid="flat-rows" className="flex-1 min-w-0 flex flex-row items-end gap-2">
                {/* Core: any card, usually events (#603). A tap on a card opens the core's own
                    card list panel (#640). */}
                <FlatCardRow
                  zone="core"
                  label="Core"
                  cards={core}
                  maxWidth={flatWidths.core}
                  maxOffset={flatRowMaxOffset(bottomRowScale)}
                  rowScale={bottomRowScale}
                  onOpen={() => openOnlyFlatZone('core')}
                  onOpenPlacedOn={openOnlyPlacedOnPanel}
                />

                {/* Brig: captured personnel, though the zone accepts any card type (#603). A tap
                    on a card opens the brig's own card list panel (#640). */}
                <FlatCardRow
                  zone="brig"
                  label="Brig"
                  cards={brig}
                  maxWidth={flatWidths.brig}
                  maxOffset={flatRowMaxOffset(bottomRowScale)}
                  rowScale={bottomRowScale}
                  onOpen={() => openOnlyFlatZone('brig')}
                  onOpenPlacedOn={openOnlyPlacedOnPanel}
                />
                </div>

                {/* The dilemma pile stays the rightmost zone. */}
                <div className="ml-auto flex flex-row items-end gap-2">
                  {/* Dilemma pile, with the same stacked buttons as the draw deck (#1070). The
                      Shuffle button has its own accessible name, so it is told apart from the
                      draw deck's "Shuffle" button (#785). The arc of either open hand ends at the
                      left edge of this group, its buttons included (#1125, #1150). */}
                  <div data-testid="dilemma-pile-group" className="flex flex-row items-end">
                    <PileControls
                      label="dilemma pile"
                      shuffleLabel="Shuffle dilemma pile"
                      count={dilemmaPile.length}
                      onShuffle={() => shufflePile('dilemmaPile')}
                      onDownload={() => openOnlyFlatZone('dilemmaPile')}
                      onReveal={() => openOnlyRevealPanel('dilemmaPile')}
                    />
                    <DilemmaPileButton
                      count={dilemmaPile.length}
                      topCard={dilemmaPile[0]}
                      showPositionLabel={draggingInstance?.card.type === 'dilemma'}
                      shuffleCount={shuffleCounts.dilemmaPile}
                      rowScale={bottomRowScale}
                    />
                  </div>
                </div>
                </TablePlane>
              </div>

              {/* The two hands (#1489). Each draws its closed fan and its open arc in the game layer,
                  so neither takes a place in the bottom row. The dilemma hand shows only in the
                  dilemma choice (#1223), and there even with no cards (#631), as a drop target for a
                  dilemma dragged back from the stack. */}
              {/* Hand. `selectedIds`/`onToggleSelect` let the player select more than one
                  card here and drag them together (#691), the same as a card list panel (#677);
                  closing the hand clears the selection. */}
              <CardHand
                instances={hand}
                open={openHand === 'hand'}
                onOpen={() => {
                  // One open hand at a time (#1489): opening it from the other hand's arc closes that one.
                  if (openHand === 'dilemmaHand') setSelectedCardIds([]);
                  setOpenHand('hand');
                }}
                onClose={() => {
                  setOpenHand(null);
                  setSelectedCardIds([]);
                }}
                dragging={draggingInstance !== null}
                portalContainer={gameLayer}
                passthroughZone={[
                  DRAW_PILE_TOP_DROPPABLE_ID,
                  DRAW_PILE_BOTTOM_DROPPABLE_ID,
                  'attempt-draw-dilemma',
                  // A tap on the closed dilemma hand opens it in place of this hand (#1489).
                  'dilemmaHand',
                ]}
                selectedIds={selectedCardIds}
                onToggleSelect={toggleCardSelection}
                onSelectIds={setSelectedCardIds}
                onSendSelected={(position) => sendHandSelectionToDeck('hand', position)}
                openCardWidth={viewerCardWidth}
                bottomInset={panelBottom}
                arcBetween={HAND_ARC_BETWEEN}
                finePointer={finePointer}
                safeAreaBottom={safeArea.bottom}
                rowScale={bottomRowScale}
                closedFanAnchor={CLOSED_FAN_ANCHOR}
                // Only the dilemma choice shows the dilemma hand, at the right end of the core and
                // brig box, so only there the hand keeps the left end; elsewhere it sits in the
                // middle of the screen (#1496).
                closedFanSide={dilemmaHandShows ? 'left' : 'center'}
                choice={
                  promptStep?.step === 'bottom'
                    ? { ids: bottomPicks, onToggle: toggleBottomPick }
                    : discardPromptShows
                      ? { ids: discardPicks, onToggle: toggleDiscardPick }
                      : undefined
                }
              />
              {dilemmaHandShows && (
                <CardHand
                  instances={dilemmaHand}
                  open={openHand === 'dilemmaHand'}
                  onOpen={() => {
                    if (openHand === 'hand') setSelectedCardIds([]);
                    setOpenHand('dilemmaHand');
                  }}
                  onClose={() => {
                    setOpenHand(null);
                    setSelectedCardIds([]);
                  }}
                  dragging={draggingInstance !== null}
                  portalContainer={gameLayer}
                  zone="dilemmaHand"
                  label="dilemma hand"
                  openCardWidth={viewerCardWidth}
                  bottomInset={panelBottom}
                  passthroughZone={[
                    DRAW_PILE_TOP_DROPPABLE_ID,
                    DRAW_PILE_BOTTOM_DROPPABLE_ID,
                    'attempt-draw-dilemma',
                    'hand',
                  ]}
                  selectedIds={selectedCardIds}
                  onToggleSelect={toggleCardSelection}
                  onSelectIds={setSelectedCardIds}
                  onSendSelected={(position) => sendHandSelectionToDeck('dilemmaHand', position)}
                  deckLabel="dilemma pile"
                  arcBetween={HAND_ARC_BETWEEN}
                  finePointer={finePointer}
                  safeAreaBottom={safeArea.bottom}
                  rowScale={bottomRowScale}
                  closedFanAnchor={CLOSED_FAN_ANCHOR}
                  closedFanSide="right"
                />
              )}

              {/* The large card preview, shown only while a card is held (`useCardHold`). It is
                  read-only and takes no pointer events. `hidden` hides it during a drag. A hover preview
                  does not dim the table (#985). */}
              {held && (
                <CardPreview
                  instance={held.instance}
                  hidden={draggingInstance !== null}
                  side={heldCardId ? heldSide : hoveredSide}
                  markFaceDown={!isAwayTeamZone(held.zone)}
                  dim={heldCardId !== null}
                />
              )}

              {/* A mission's personnel or event card list panel (#602), opened by tapping its badge.
                  `selectedIds`/`onToggleSelect` let the player select more than one card here and
                  drag them together (#677); closing the panel clears the selection. */}
              {openPile && (
                <CardListPanel
                  location={openPile.pile}
                  cards={openPanelCards ?? []}
                  onClose={() => {
                    setOpenPile(null);
                    setSelectedCardIds([]);
                  }}
                  selectedIds={selectedCardIds}
                  onToggleSelect={toggleCardSelection}
                  onSelectIds={setSelectedCardIds}
                  onShuffle={() =>
                    dispatch({
                      type: 'shuffle',
                      location: { zone: 'missionPile', missionIndex: openPile.missionIndex, pile: openPile.pile },
                    })
                  }
                  onSetStopped={setStoppedForSelection}
                  onFlip={flipSelection}
                  onDiscard={discardSelection}
                  onAttempt={
                    openPile.pile === 'awayTeam'
                      ? attemptFrom({ kind: 'awayTeam', missionIndex: openPile.missionIndex })
                      : undefined
                  }
                  hidden={draggingInstance !== null}
                  cardWidth={viewerCardWidth}
                  cardHeight={viewerCardHeight}
                  // #1071: on a phone or a tablet the crew and away team grids show the art crop.
                  artCrop={!finePointer}
                  bottomInset={panelBottom}
                />
              )}

              {/* The core's or the brig's own card list panel (#640), opened by tapping a card
                  already sitting in that zone; or the draw pile's/the dilemma pile's own download
                  panel (#690), opened by the new download control beside each one. */}
              {/* #1899, #1900, #1901: with "Search piles in a carousel" on, the search of the draw
                  deck, the dilemma pile and the discard pile is a carousel with each panel's own
                  actions, and Top and Bottom for the two decks. The discard pile shows its newest card
                  first. */}
              {carouselPile && (
                <PileCarousel
                  pile={carouselPile}
                  cards={carouselPile === 'discard' ? [...(openPanelCards ?? [])].reverse() : (openPanelCards ?? [])}
                  onClose={() => {
                    setOpenFlatLocation(null);
                    setSelectedCardIds([]);
                  }}
                  selectedIds={selectedCardIds}
                  onToggleSelect={toggleCardSelection}
                  onSelectIds={setSelectedCardIds}
                  onShuffle={
                    carouselPile === 'discard' ? undefined : () => dispatch({ type: 'shuffle', location: carouselPile })
                  }
                  // The dilemma pile's Download moves cards into the dilemma hand, so it is offered only
                  // while the dilemma hand shows (#1223), as in the panel.
                  onDownload={
                    carouselPile === 'drawDeck' || (carouselPile === 'dilemmaPile' && dilemmaHandShows)
                      ? (ids) => downloadSelection(carouselPile, ids)
                      : undefined
                  }
                  onDiscard={carouselPile === 'discard' ? undefined : discardSelection}
                  onSendToDeck={
                    carouselPile === 'discard'
                      ? undefined
                      : (ids, position) => {
                          sendCardsToDeck(carouselPile, ids, position);
                          setSelectedCardIds([]);
                        }
                  }
                  onSetRemovedFromGame={carouselPile === 'discard' ? setRemovedFromGameForSelection : undefined}
                  hidden={draggingInstance !== null}
                />
              )}
              {openFlatLocation && !carouselPile && (
                <CardListPanel
                  location={openFlatLocation}
                  cards={openPanelCards ?? []}
                  choosingDilemmas={table.attempt?.phase === 'choose'}
                  onClose={() => {
                    setOpenFlatLocation(null);
                    setSelectedCardIds([]);
                  }}
                  selectedIds={selectedCardIds}
                  onToggleSelect={toggleCardSelection}
                  onSelectIds={setSelectedCardIds}
                  // In the facing phase nothing reorders the dilemma stack, Shuffle neither (#1209).
                  onShuffle={
                    openFlatLocation === 'discard' ||
                    (openFlatLocation === 'dilemmaStack' && table.attempt?.phase !== 'choose')
                      ? undefined
                      : () => dispatch({ type: 'shuffle', location: openFlatLocation })
                  }
                  // A card in a deck pile is never stopped (#902), so the draw deck's and the dilemma
                  // pile's panels get no Stop button, and neither does the discard's.
                  onSetStopped={
                    openFlatLocation === 'discard' || isDownloadPile(openFlatLocation)
                      ? undefined
                      : setStoppedForSelection
                  }
                  onDiscard={openFlatLocation === 'discard' ? undefined : discardSelection}
                  onSetRemovedFromGame={openFlatLocation === 'discard' ? setRemovedFromGameForSelection : undefined}
                  // The dilemma pile's Download moves cards into the dilemma hand, so it is offered only
                  // while the dilemma hand shows (#1223).
                  onDownload={
                    isDownloadPile(openFlatLocation) && (openFlatLocation === 'drawDeck' || dilemmaHandShows)
                      ? (ids) => downloadSelection(openFlatLocation, ids)
                      : undefined
                  }
                  hidden={draggingInstance !== null && !dragFromOrderedPanel}
                  cardWidth={viewerCardWidth}
                  cardHeight={viewerCardHeight}
                  bottomInset={panelBottom}
                />
              )}

              {/* The reveal panel of the draw deck's or the dilemma pile's top or bottom cards (#1070,
                  #1078), opened by the eye beside the pile. It starts empty, and "Reveal top" or
                  "Reveal bottom" adds the next card from that end. Closing it forgets what was revealed. No Shuffle, no Discard, no
                  Download: only Top and Bottom act on the selection. */}
              {openReveal && (
                <CardListPanel
                  location={`${openReveal.pile}Reveal`}
                  cards={openPanelCards ?? []}
                  onClose={() => {
                    setOpenReveal(null);
                    setSelectedCardIds([]);
                  }}
                  selectedIds={selectedCardIds}
                  onToggleSelect={toggleCardSelection}
                  onSelectIds={setSelectedCardIds}
                  revealEnd={openReveal.end}
                  onReveal={revealFrom}
                  // The button for the end shown is enabled while a card is left unrevealed; the
                  // other end's button, while the pile has a card, since its tap starts over.
                  canRevealTop={
                    openReveal.end === 'top'
                      ? table[openReveal.pile].some((c) => !openReveal.ids.includes(c.id))
                      : table[openReveal.pile].length > 0
                  }
                  canRevealBottom={
                    openReveal.end === 'bottom'
                      ? table[openReveal.pile].some((c) => !openReveal.ids.includes(c.id))
                      : table[openReveal.pile].length > 0
                  }
                  onSendToDeck={sendRevealSelectionToDeck}
                  hidden={draggingInstance !== null && !dragFromOrderedPanel}
                  cardWidth={viewerCardWidth}
                  cardHeight={viewerCardHeight}
                  bottomInset={panelBottom}
                />
              )}

              {/* A ship's crew panel: opened by a tap on a ship (`handleShipClick`). It shows
                  the ship in its own section above the crew (#832). */}
              {openCrewShip && (
                <CardListPanel
                  location="crew"
                  cards={openPanelCards ?? []}
                  host={openCrewShip}
                  onClose={() => {
                    setOpenCrewShipId(null);
                    setSelectedCardIds([]);
                  }}
                  selectedIds={selectedCardIds}
                  onToggleSelect={toggleCardSelection}
                  onSelectIds={setSelectedCardIds}
                  onShuffle={() => dispatch({ type: 'shuffle', location: { zone: 'crew', shipId: openCrewShip.id } })}
                  onSetStopped={setStoppedForSelection}
                  onDiscard={discardSelection}
                  onAttempt={attemptFrom({ kind: 'crew', shipId: openCrewShip.id })}
                  hidden={draggingInstance !== null}
                  cardWidth={viewerCardWidth}
                  cardHeight={viewerCardHeight}
                  // #1071: on a phone or a tablet the crew and away team grids show the art crop.
                  artCrop={!finePointer}
                  bottomInset={panelBottom}
                />
              )}

              {/* The cards placed on a card (#810): opened by a tap on a card in the core or the
                  brig with cards on it, or by a tap on a mission card's counter of the cards on it
                  (#813). A mission card has two counters (#1081), one of its events and one of its
                  dilemmas, and each opens only its own group, with a title of its own. A ship has no second tap region (#963): the cards on a ship show in its
                  crew panel, as tiny cards below the ship, and leave the ship by a drag out of
                  there. A placed card leaves a card by a drag out of here.
                  No Shuffle: `shuffle` has no location for the placed cards. */}
              {openPlacedOnTarget && (
                <CardListPanel
                  location={
                    openPlacedOnGroup === 'events' ? 'onEvents' : openPlacedOnGroup === 'dilemmas' ? 'onDilemmas' : 'on'
                  }
                  cards={openPanelCards ?? []}
                  host={openPlacedOnTarget}
                  onClose={() => {
                    setOpenPlacedOnTargetId(null);
                    setSelectedCardIds([]);
                  }}
                  selectedIds={selectedCardIds}
                  onToggleSelect={toggleCardSelection}
                  onSelectIds={setSelectedCardIds}
                  onSetStopped={setStoppedForSelection}
                  onDiscard={discardSelection}
                  hidden={draggingInstance !== null}
                  cardWidth={viewerCardWidth}
                  cardHeight={viewerCardHeight}
                  bottomInset={panelBottom}
                />
              )}

              {/* A mission's ship-row list panel (#713): opened by a tap on any ship once that
                  row holds more ships than fit without overlap (`ShipRow`), listing every ship on
                  it individually. A tap on a ship here selects it, the same as a tap inside any
                  other panel — it does not open a crew panel, since a second panel would break
                  the one-panel-at-a-time invariant of #711. */}
              {openShipRowMissionIndex !== null && (
                <CardListPanel
                  location="shipRow"
                  cards={openPanelCards ?? []}
                  onClose={() => {
                    setOpenShipRowMissionIndex(null);
                    setSelectedCardIds([]);
                  }}
                  selectedIds={selectedCardIds}
                  onToggleSelect={toggleCardSelection}
                  onSelectIds={setSelectedCardIds}
                  onShuffle={() =>
                    dispatch({ type: 'shuffle', location: { zone: 'shipRow', missionIndex: openShipRowMissionIndex } })
                  }
                  onSetStopped={setStoppedForSelection}
                  onDiscard={discardSelection}
                  hidden={draggingInstance !== null}
                  cardWidth={viewerCardWidth}
                  cardHeight={viewerCardHeight}
                  bottomInset={panelBottom}
                />
              )}
            </div>
            {/* The Play target (#1729), only while the pointer is above its line. */}
            {playEligible && playTargetAt !== null && <PlayTarget line={playTargetAt} container={gameLayer} />}
            {/* The resolving event (#1728): the panel, below the charge chip and the splash, or its small
                card, inside the DndContext and the hold provider, so its card drags and previews.
                Resolved → Discard is a plain move; Resolved → Remove from game (#1730) is that move and the
                discard pile's Remove from game, in one batch; Cancel refunds the play. */}
            {table.resolving && !resolvingCollapsed && !promptStep && (
              <ResolvingPanel
                instance={table.resolving}
                hidden={draggingInstance !== null}
                escapeActive={!gameMenuOpen}
                onCore={
                  resolvesThenCore(table.resolving.card)
                    ? () => table.resolving && dispatch({ type: 'move', id: table.resolving.id, to: 'core' })
                    : undefined
                }
                onDiscard={
                  resolvingIsRecalled || resolvesThenCore(table.resolving.card) ? undefined : () => table.resolving && dispatch({ type: 'move', id: table.resolving.id, to: 'discard' })
                }
                onRemoveFromGame={
                  (removesItselfFromGame(table.resolving.card) && !resolvesThenCore(table.resolving.card)) || resolvingIsRecalled
                    ? () => table.resolving && dispatch(resolvedRemoveFromGameAction(table.resolving.id))
                    : undefined
                }
                onCancel={() => dispatch({ type: 'cancelResolving' })}
                onViewTable={() => setResolvingCollapsed(true)}
                step={resolvingStep}
              />
            )}
            {table.resolving && (resolvingCollapsed || promptStep) && (
              <ResolvingMini instance={table.resolving} raised={!!promptStep} onOpen={() => setResolvingCollapsed(false)} />
            )}
            {/* The prompt of #1870, in place of the panel for These Are The Voyages: Escape collapses it to the
                small card, which a tap opens again with the picks kept. */}
            {table.resolving && promptStep && !resolvingCollapsed && (
              <>
                <ResolvePrompt
                  step={promptStep}
                  picks={promptStep.step === 'bottom' ? bottomPicks : resolveChoice}
                  chipShown={chargeChipShown}
                  hidden={draggingInstance !== null}
                  escapeActive={!gameMenuOpen}
                  onCollapse={() => setResolvingCollapsed(true)}
                  onCancel={() => dispatch({ type: 'cancelResolving' })}
                />
                {promptStep.step === 'draw' && (
                  <ResolveCandidates
                    step={promptStep}
                    picked={resolveChoice[0] ?? null}
                    bottom={panelBottom}
                    hidden={draggingInstance !== null}
                    onPick={(id) => setResolveChoice([id])}
                  />
                )}
              </>
            )}
            {/* The discard segment's prompt (#1928): the excess cards, picked in the hand arc. */}
            {discardPromptShows && (
              <DiscardPrompt
                count={discardExcess}
                picks={discardPicks}
                chipShown={chargeChipShown}
                hidden={draggingInstance !== null}
                escapeActive={!gameMenuOpen}
                onDiscard={(ids) => {
                  const actions: Extract<TableAction, { type: 'move' }>[] = ids.map((id) => ({ type: 'move', id, to: 'discard' }));
                  dispatch({ type: 'batch', actions });
                  markLanded(actions);
                  setDiscardChoice([]);
                  setOpenHand(null);
                }}
                onCancel={() => {
                  setDiscardPromptClosed(true);
                  setDiscardChoice([]);
                }}
              />
            )}
            {/* The played card of a pending "when you play" effect (#1800): Done or Skip, and no Cancel. */}
            {pendingPlay && !resolvingCollapsed && (
              <ResolvingPanel
                instance={pendingPlay.instance}
                hidden={draggingInstance !== null}
                escapeActive={!gameMenuOpen}
                onViewTable={() => setResolvingCollapsed(true)}
                step={playedStep}
                played={{
                  text: pendingPlay.model.text,
                  condition: pendingPlay.condition ? playConditionLine(pendingPlay.model, pendingPlay.condition) : null,
                  started: pendingPlay.steps.length > 0,
                  // A first step that is no "may" (#1808) has no Skip; with an empty hand Done ends it.
                  endable: pendingPlay.steps.length > 0 || pendingPlay.stage.may || table.hand.length === 0,
                  skippable: pendingPlay.stage.may,
                  onEnd: () => dispatch({ type: 'effectSkip' }),
                }}
              />
            )}
            {pendingPlay && resolvingCollapsed && (
              <ResolvingMini instance={pendingPlay.instance} played onOpen={() => setResolvingCollapsed(false)} />
            )}
            {/* An order (#1866): the pick of its cost first, with Cancel, then the order in progress, with Skip or Done. */}
            {choosingOrder && orderCostStep && (
              <ResolvingPanel
                instance={choosingOrder.instance}
                hidden={draggingInstance !== null}
                escapeActive={!gameMenuOpen}
                onCancel={() => setOrderChoice(null)}
                onViewTable={() => setOrderChoice(null)}
                step={orderCostStep}
                played={{
                  text: choosingOrder.model.text,
                  condition: null,
                  started: false,
                  endable: false,
                  skippable: false,
                  onEnd: () => setOrderChoice(null),
                }}
              />
            )}
            {/* A "while facing a dilemma" ability (#1959): the pick of its cost, with Cancel; the use then needs no panel. */}
            {choosingAbility && choosingAbilityInstance && abilityCostStep && (
              <ResolvingPanel
                instance={choosingAbilityInstance}
                hidden={draggingInstance !== null}
                escapeActive={!gameMenuOpen}
                onCancel={() => setAbilityChoice(null)}
                onViewTable={() => setAbilityChoice(null)}
                step={abilityCostStep}
                played={{
                  text: choosingAbility.ability.text,
                  condition: null,
                  started: false,
                  endable: false,
                  skippable: false,
                  onEnd: () => setAbilityChoice(null),
                }}
              />
            )}
            {/* A trigger's use that asks for cards first (#2093): the pick of its cost, then of the personnel, with Cancel. */}
            {choosingTrigger?.source && triggerCostStep && (
              <ResolvingPanel
                instance={choosingTrigger.source}
                hidden={draggingInstance !== null}
                escapeActive={!gameMenuOpen}
                onCancel={() => setTriggerChoice(null)}
                onViewTable={() => setTriggerChoice(null)}
                step={triggerCostStep}
                played={{
                  text: choosingTrigger.row.text,
                  condition: null,
                  started: false,
                  endable: false,
                  skippable: false,
                  onEnd: () => setTriggerChoice(null),
                }}
              />
            )}
            {pendingOrder && !resolvingCollapsed && (
              <ResolvingPanel
                instance={pendingOrder.instance}
                hidden={draggingInstance !== null}
                escapeActive={!gameMenuOpen}
                onViewTable={() => setResolvingCollapsed(true)}
                step={orderStep}
                played={{
                  text: pendingOrder.model.text,
                  condition: pendingOrder.condition ? playConditionLine(pendingOrder.model, pendingOrder.condition) : null,
                  started: pendingOrder.steps.length > 0,
                  endable: true,
                  skippable: true,
                  onEnd: () => dispatch({ type: 'effectSkip' }),
                }}
              />
            )}
            {pendingOrder && resolvingCollapsed && (
              <ResolvingMini instance={pendingOrder.instance} played onOpen={() => setResolvingCollapsed(false)} />
            )}
            {/* A trigger taken (#1904): its source card, the trigger's text and the step, with Skip or Done. */}
            {pendingTrigger?.instance && !resolvingCollapsed && (
              <ResolvingPanel
                instance={pendingTrigger.instance}
                hidden={draggingInstance !== null}
                escapeActive={!gameMenuOpen}
                onViewTable={() => setResolvingCollapsed(true)}
                step={triggerStep}
                played={{
                  text: pendingTrigger.row.text,
                  condition: null,
                  started: pendingTrigger.steps.length > 0,
                  // A first step that is no "may" (Li Nalas's discard) has no Skip; with an empty hand Done ends it.
                  endable: pendingTrigger.steps.length > 0 || pendingTrigger.stage.may || table.hand.length === 0,
                  skippable: pendingTrigger.stage.may,
                  onEnd: () => dispatch({ type: 'effectSkip' }),
                }}
              />
            )}
            {pendingTrigger?.instance && resolvingCollapsed && (
              <ResolvingMini instance={pendingTrigger.instance} played onOpen={() => setResolvingCollapsed(false)} />
            )}
            {/* The trigger offers of the last action (#1904), below the charge chip. */}
            <TriggerOffers
              offers={triggerWindow?.offers ?? []}
              waiting={triggerOffers.length - (triggerWindow?.offers.length ?? 0)}
              passable={(triggerWindow?.pass.length ?? 0) > 0}
              onPass={() => dispatch({ type: 'passTriggers' })}
              chipShown={chargeChipShown}
              hidden={draggingInstance !== null}
              escapeActive={!gameMenuOpen}
              onUse={(offer) =>
                triggerUseNeedsPick(offer, table) ? setTriggerChoice({ target: offer.target }) : dispatch({ type: 'useTrigger', target: offer.target })
              }
              onSkip={(offer) => dispatch({ type: 'skipTrigger', target: offer.target })}
            />
            </MissionSpendProvider>
            </NamedCardProvider>
            </TableCardUseProvider>
            </RangeUsedProvider>
            </PlaceOnHoldProvider>
            </CardHoldProvider>
            </LandedZoneProvider>
            </PlayPlacesProvider>
            </DraggedCardTypeProvider>

            <DragOverlay modifiers={overlayModifiers}>
              {draggingInstance && (
                // dnd-kit measures this, the overlay's only child, as `overlayNodeRect`, and its
                // wrapper is the size of the source card. `w-fit` keeps this box the size of the
                // card image, so `centerOnPointer` centres the image, not the source card's width (#955).
                // The `data-testid` lets `scripts/watch_landed.sh` see the overlay come and go (#1036).
                <div data-testid="drag-overlay-card" className="relative w-fit">
                  <img
                    src={draggingShowsBack ? '/cardimages/cardback.jpg' : cardImageUrl(draggingInstance.card)}
                    width={120}
                    height={167}
                    alt={draggingShowsBack ? 'Face-down card' : cardDisplayName(draggingInstance.card)}
                    className="rounded-lg shadow-md w-14 h-auto"
                    style={PILE_CARD_BORDER_STYLE}
                  />
                  {/* Shows how many cards this drag carries (#677), for a multi-select drag. */}
                  {draggingGroup.length > 1 && <CountBadge count={draggingGroup.length} />}
                </div>
              )}
            </DragOverlay>
          </DndContext>
        )}
      </div>
    </>
  );
}

export default function PracticeTable() {
  return (
    <Suspense>
      <PracticeDrawContent />
    </Suspense>
  );
}

// The cards a later part of a cost of several parts may pick (#2012): never one an earlier part picked. The reducer
// reads each part's candidates on the table the earlier parts left.
function withoutPicked(cards: CardInstance[], picks: string[][]): CardInstance[] {
  const picked = new Set(picks.flat());
  return cards.filter((c) => !picked.has(c.id));
}

// The option of a part with options the pick uses (#2016): the one the player chose, while the hand can pay it, or the
// only one it can pay. Undefined while the player has still to choose, or for a part with no options.
function offeredOption(offered: number[], chosen: number | undefined): number | undefined {
  if (chosen !== undefined && offered.includes(chosen)) return chosen;
  return offered.length === 1 ? offered[0] : undefined;
}

// The chips of the options of a part with options (#2016), only those the hand can pay; none for any other part.
function costOptionChips(
  cost: OrderCostPart,
  offered: number[],
  option: number | undefined,
  choose: (option: number) => void,
): { options?: { text: string; chosen: boolean; onChoose: () => void }[] } {
  const options = costOptionsOf(cost);
  if (!options.length) return {};
  return { options: offered.map((i) => ({ text: options[i].text, chosen: i === option, onChoose: () => choose(i) })) };
}

// The words of the pick of a part of an order's cost (#1866): the task and the button. A part with options (#2016)
// names the chosen option, or every option while none is chosen.
function orderCostWords(cost: OrderCostPart, option?: number): { task: string; action: string } {
  if (cost.kind === 'discardFromHand') return { task: `Discard ${cost.count === 1 ? cost.text : `${cost.count} × ${cost.text}`} from your hand`, action: 'Discard' };
  if (cost.kind === 'discardFromHandChoice') {
    const chosen = option === undefined ? undefined : cost.options[option];
    return { task: `Discard ${chosen ? chosen.text : cost.options.map((o) => o.text).join(' or ')} from your hand`, action: 'Discard' };
  }
  if (cost.kind === 'stopPersonnel') return { task: `Stop ${cost.text}`, action: 'Stop' };
  if (cost.kind === 'placeFromHandOnBottom')
    return { task: `Place ${cost.text} from your hand on the bottom of your draw deck`, action: 'Place on bottom' };
  if (cost.kind === 'placePresentOnBottom') return { task: `Place ${cost.text} on the bottom of your draw deck`, action: 'Place on bottom' };
  if (cost.kind === 'placeFromDiscardOnThis' || cost.kind === 'placeFromHandOnThis') return { task: `Place ${cost.text} on this card`, action: 'Place' };
  if (cost.kind === 'destroyThis') return { task: 'Destroy this card', action: 'Destroy' };
  return { task: '', action: 'Use' };
}
