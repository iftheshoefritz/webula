'use client';

import React, { Suspense, useEffect, useEffectEvent, useMemo, useReducer, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { DndContext, DragOverlay } from '@dnd-kit/core';
import { collisionDetection } from './collisionDetection';
import { PlayTarget } from './PlayTarget';
import { removesItselfFromGame, resolvesThenCore } from '../../../lib/playCost';
import { FaLayerGroup, FaTimes } from 'react-icons/fa';
import { missingCardsMessage } from '../deckBuilderUtils';
import useDataFetching from '../../../hooks/useDataFetching';
import { usePlaytestCards, useWithPlaytestCards } from '../../../hooks/usePlaytestCards';
import PlaytestSignInHint from '../../../components/PlaytestSignInHint';
import { useCompleteData } from './useCompleteData';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { CHULA_BOT_PILE_NAME } from '../../../lib/dilemmaBot/botPiles';
import { cardDisplayName } from '../../../lib/cardCount';
import { cardTitleOf } from '../../../lib/cardTitle';
import { LAYER_FULLSCREEN_RESTORE, LAYER_LOAD_WARNING } from '../../../lib/layers';
import { PracticeDeckPicker } from './PracticeDeckPicker';
import { OfflineDeckList, OfflineDeckPicker } from './OfflineDeckPicker';
import {
  Attempt,
  AttemptPhase,
  nextSegmentOf,
  CardInstance,
  TableAction,
  TableZone,
  findInstanceAnywhere,
  replacePickOptionsOf,
  resolvableSnapshot,
  selectAgainEventOf,
  revealOfferOf,
  initialTableState,
  resolvingTop,
  tableReducer,
} from './tableReducer';
import CardHand from './CardHand';
import MissionRow, { missionSlotWidth, underMissionHeadroom } from './MissionRow';
import CardPreview from './CardPreview';
import DecklistPanel from './DecklistPanel';
import GameLogPanel from './GameLogPanel';
import { ChargeChip, ResolvingCharge, TurnCountersList, type ChargeChipProps } from './TurnCounters';
import { MissionSpendProvider, type MissionSpendOffer } from './MissionSpendContext';
import { MissionSpendPicker } from './MissionSpendPicker';
import { spendLabelOf, spendShortOf } from './missionSpends';
import { PersonnelChoiceCarouselPanel, PersonnelChoicePanel } from './PersonnelChoicePanel';
import { isDownloadChoice } from '../../../lib/costModels/model';
import { DownloadChoiceCarousel, DownloadChoicePanel } from './DownloadChoicePanel';
import { CompletionEffectPanel } from './CompletionEffectPanel';
import { CompletionCoverPanel } from './CompletionCoverPanel';
import { asksForCover } from './completionCover';
import { attemptCompletionRefusedOf, completionBatch, completionEffectOf, flipActions } from './completionEffects';
import { personnelCandidateGroups } from './personnelChoice';
import {
  dilemmasBeneathMissionsTitles,
  nameableCardTitles,
  nameableCardWhat,
  nameableDilemmaTitles,
  nameableRegions,
} from './dilemmaTitles';
import { DilemmaNamePicker } from './DilemmaNamePicker';
import { NamedCardProvider, type NamedCards } from './NamedCardContext';
import useSetting from '../../../hooks/useSetting';
import { SETTINGS, settingInEffect } from '../../../lib/settings';
import { attemptWarningsOf } from './attemptRules';
import { ruleWarningText } from './playRules';
import { AttemptDialog } from './AttemptPanel';
import { useBotAttemptStart } from './useBotAttemptStart';
import ActionMenu from './ActionMenu';
import AttemptLayout, { AttemptStrip, type AttemptStripProps } from './AttemptLayout';
import { type BotRowMarks } from './AttemptPersonnelRow';
import {
  AttemptMoveDestination,
  AttemptPanel,
  attemptDefaults,
  attemptMissionRulesOf,
  attemptMoveDestinations,
  canAttempt,
  attemptModifiersText,
  attemptDonePromptText,
  attemptDoneFailsWithStop,
  ATTEMPT_FAIL_CONFIRM,
  botLabelOf,
  botResolveOf,
  faceSelectionChangesOf,
  coverChoiceOf,
} from './attempt';
import ControlsPanel from './ControlsPanel';
import HomeScreenHelp from './HomeScreenHelp';
import Button from '../../../components/Button';
import { FullscreenIcon } from './practiceIcons';
import { useTableConfirm } from './TableConfirm';
import { practiceFixtureOf } from './practiceFixtures';
import { useDeckLoad } from './useDeckLoad';
import { useMissingImageCount } from './offlineDecks';
import { DOWNLOAD_HAND, usePracticePanels, type DownloadPile } from './usePracticePanels';
import { usePracticeDrag } from './usePracticeDrag';
import { usePracticeLayout } from './usePracticeLayout';
import { useFloatingCharge, useTurnControls } from './useTurnControls';
import { useEffectStages } from './useEffectStages';
import { useEffectOffers } from './useEffectOffers';
import { splitFacingAbilities } from './facingAbilities';
import { practiceGameKey, usePracticeSave } from './usePracticeSave';
import { gameReducer } from './game/gameReducer';
import { withShuffleOrders } from './game/withShuffleOrders';
import { missionSpendOffersOf } from './game/effectSteps';
import { costUseAvailable } from './game/costs';
import { pendingPlayEffectOf, botRedrawUseOf, playWindowOpen } from './game/pending';
import { resolvingDriverOf } from './game/effectInProgress';
import { orderCancellable } from './game/uses';
import { actionCharged, actionWarned, GameAction, initialGameState, resolvedRemoveFromGameAction, actionReveal } from './game/state';
import { resolvingRespondedExitOf } from './game/resolve';
import { ChargeTarget } from './game/record/entries';
import { entryCharges, gameCompletionsOf, pendingDiscountsOf, turnCharges, turnCounters } from './game/record/facts';
import { logEntryText } from './gameLogText';
import {
  botDrawHeldBy,
  botDrawWaiting,
  botResolveOffersOf,
  botStartSplits,
  dilemmaPreventionOf,
  stepHeldBy,
  type TriggerOffer,
} from './triggers';
import { triggerUseNeedsPick } from './triggerUsePick';
import { RevealEventsOffer, TriggerOffers } from './TriggerOffers';
import { markableOnItsCard } from './triggerMarks';
import { playConditionView, playModelOf } from '../../../lib/playModels';
import { costNeedsPick } from '../../../lib/costSteps';
import { windowOf } from '../../../lib/attemptAbilities';
import { targetsChosenPersonnel } from './attemptAbilities';
import { nameCardTitles, OrderCard, orderCardsOf } from './orders';
import { handHasNoneFor, type NameCardOf, type NameCardInstruction } from '../../../lib/effectSteps';
import { CardHoldProvider, PreviewSide, previewCardSelector, swallowClickOf } from './useCardHold';
import { PlaceOnHoldProvider } from './PlaceOnHoldContext';
import { flatRowMaxOffset } from './flatRowWidths';
import { useTableSensors } from './panelScrollSensor';
import CountBadge from './CountBadge';
import DragCostBadge from './DragCostBadge';
import DragNotPlayableSign, { dragNotPlayable } from './DragNotPlayableSign';
import CardListPanel from './CardListPanel';
import PileCarousel from './PileCarousel';
import FlatCardRow from './FlatCardRow';
import { PILE_CARD_BORDER_STYLE } from './TableCard';
import {
  DESKTOP_FULL_TABLE_RESERVE,
  MENU_BUTTON_GUTTER,
  TOUCH_CONTROLS_COLUMN,
  desktopMissionSlotBudget,
  leanedStackSizes,
  turnScoreColumnLayout,
} from './tableScale';
import { type SafeAreaInsets, safeAreaMargins } from '../../../hooks/useSafeAreaInsets';
import { DraggedCardTypeProvider, PlayPlacesProvider } from './DraggedCardTypeContext';
import { RangeUsedProvider } from './RangeUsedContext';
import { TableCardUse, TableCardUseProvider } from './TableCardUseContext';
import { HandPlayableProvider } from './HandPlayableContext';
import { handPlayableOf } from './handPlayable';
import { shipRangesOnTable } from './shipRange';
import { attributesOnTableOf } from './attributesOnTable';
import { missionPointsOnTableOf } from './tableView';
import { botResolveStepOf } from './resolvePress';
import { LandedZoneProvider } from './LandedZoneContext';
import { TABLE_3D_CLASS } from './table3d';
import { ResolvingMini, ResolvingPanel, type ResolveStep } from './ResolvingPanel';
import { DiscardPrompt, ResolveCandidates, ResolveChoiceCarousel, ResolvePrompt, handPickLabelOf } from './ResolvePrompt';
import { createCenterOnPointerModifier } from './centerOnPointer';
import { TapDebugOverlay, useDebugTaps } from './TapDebugOverlay';
import { useServiceWorker } from './useServiceWorker';
import { cardImageUrl } from '../../../lib/cardImageUrl';
import CardImage from '../../../components/CardImage';
import { DRAW_PILE_BOTTOM_DROPPABLE_ID, DRAW_PILE_TOP_DROPPABLE_ID } from './pileDropIds';
import { TurnScoreColumn } from './TurnScoreColumn';
import { GameMenu } from './GameMenu';
import { DilemmaPileButton, DiscardPile, DrawPileButton, PileControls, TablePlane } from './PracticePiles';
import { DilemmaStackFaceUp, DilemmaStackPile } from './DilemmaStack';
import { RotateDeviceOverlay } from './RotateDeviceOverlay';
import { RemeasureDroppables } from './RemeasureDroppables';
import { leanStackSlot, useLeanCamera } from './useLeanCamera';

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

// The localStorage keys of the practice settings, whose entries `src/lib/settings.ts` holds.
export const RESOLVE_EVENTS_KEY = SETTINGS.resolveEvents.key;
export const CHECK_RULES_KEY = SETTINGS.checkRules.key;
export const PILE_CAROUSEL_KEY = SETTINGS.pileCarousel.key;

// The deck each hand's "→ top" and "→ bottom" buttons send its selected cards to (#994).
const HAND_DECK = { hand: 'drawDeck', dilemmaHand: 'dilemmaPile' } as const;

// A card of an away team is face down by default, so its preview shows no "Face down" badge (#964).
const isAwayTeamZone = (zone: TableZone): boolean => typeof zone === 'object' && zone.zone === 'missionPile' && zone.pile === 'awayTeam';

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
const playNameStepOf = (c: CardInstance): NameCardInstruction | undefined => {
  const model = c.card ? playModelOf(cardDisplayName(c.card)) : undefined;
  return model?.steps.find((s): s is NameCardInstruction => s.kind === 'nameCard');
};

function PracticeDrawContent() {
  const searchParams = useSearchParams();
  const fixture = searchParams.get('fixture');
  // The fixture of `?fixture=<name>` (`practiceFixtures.ts`), whose comments say what each one deals.
  const practiceFixture = practiceFixtureOf(fixture);
  const isFixture = practiceFixture !== null;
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
  // The top card of the resolving zone (#2594), whose effect runs; the panel and the chip show it. An interrupt its order
  // or trigger drives (#2595) shows in that order's or trigger's panel instead, which is built the same (#2659). While the
  // responses to the card's play stand (#2596), the trigger offers show in its place: its text has not resolved yet.
  const resolvingCard = resolvingDriverOf(table) || playWindowOpen(game) ? null : resolvingTop(table);
  // A response put the resolving event in the hand instead of destroying it (#2960, Sarin Charmer).
  const resolvingToHand = !!resolvingCard && resolvingRespondedExitOf(table, resolvingCard.id) === 'hand';
  // Every shuffle result is chosen here, before the dispatch, and the action carries it (#1401), so
  // `tableReducer` calls no random function and a saved undo or redo step holds the same order.
  // Whether a played event that resolves goes to the resolving zone (#1727); the Play target reads it.
  const [resolveEventsOn, setResolveEventsOn] = useSetting('resolveEvents');
  // Whether a play or a placement checks uniqueness and the limits per mission and per ship (#1821). It
  // joins each action in `withShuffleOrders`, so the reducer reads no storage; it blocks no move.
  const [checkRulesOn, setCheckRulesOn] = useSetting('checkRules');
  const [pileCarouselOn, setPileCarouselOn] = useSetting('pileCarousel');
  const [leanInStored, setLeanInOn] = useSetting('leanIn');
  const practiceSettings = { resolveEvents: resolveEventsOn, checkRules: checkRulesOn, pileCarousel: pileCarouselOn, leanIn: leanInStored };
  const practiceSettingSetters = {
    resolveEvents: setResolveEventsOn,
    checkRules: setCheckRulesOn,
    pileCarousel: setPileCarouselOn,
    leanIn: setLeanInOn,
  };
  // #2250: the lean is in effect only with the carousel on, which opens its crews, away teams and choices.
  const leanInOn = settingInEffect('leanIn', practiceSettings);
  // The end of each move of the camera, so dnd-kit measures the droppables where they stopped.
  const [leanMoves, setLeanMoves] = useState(0);
  const [countersListOpen, setCountersListOpen] = useState(false);
  // The key of the facing ability of a personnel in the attempt row whose picks are open (#3117), or null.
  const [rowAbilityOpen, setRowAbilityOpen] = useState<string | null>(null);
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
  // The interrupt of several orders dropped on the Play target (#2659, Signs of Sentience), while the panel offers the
  // choice of its order.
  const [orderPickId, setOrderPickId] = useState<string | null>(null);
  // What a `nameCard` step names (#2024, #1789), "a dilemma", and the titles its picker offers.
  // `sourceId` is the card that names it, for "one of your unique personnel present" (#3054).
  const nameCardOptionsOf = (of: NameCardOf, sourceId?: string): { what: string; titles: string[] } =>
    of.kind === 'dilemma'
      ? { what: 'a dilemma', titles: nameableDilemmaTitles(table, data) }
      : of.kind === 'cardTitle'
        ? { what: nameableCardWhat(of.types), titles: nameableCardTitles(table, data, of.types) }
        : of.kind === 'beneathYourMissions'
          ? { what: 'a dilemma beneath one of your missions', titles: dilemmasBeneathMissionsTitles(table) }
          : of.kind === 'region'
            ? { what: 'a region', titles: nameableRegions() }
            : { what: of.text, titles: nameCardTitles(table, of, sourceId) };
  // The picker of a mission spend's choice (#1754, #2098), open with the slot it spends at.
  const [spendPickerSlot, setSpendPickerSlot] = useState<number | null>(null);
  // Whether the use of `id` on the charge at `target` is a reveal of the top of the draw deck (#1763).
  const revealTopUse = (target: ChargeTarget, id: string): boolean =>
    entryCharges(game.log, target.entry)
      .find((c) => c.target.move === target.move && c.target.card === target.card)
      ?.uses?.some((u) => u.id === id && u.effect === 'revealTop' && !u.used) ?? false;
  const dispatch = (action: GameAction) => {
    const chosen = withShuffleOrders(table, action, game.log, checkRulesOn);
    if (actionCharged(chosen) || (actionWarned(chosen) && chosen.type !== 'effectStep')) setChargeChip({ entry: game.log.length });
    // The Enterprise's play aboard itself (#1811) is charged inside the play's own entry, or a new one after a
    // correction, so the chip shows both plays.
    else if (chosen.type === 'effectStep' && !resolvingCard) {
      const pending = pendingPlayEffectOf(game);
      if (pending?.stage.steps.some((st) => st.kind === 'download' && !!st.play))
        setChargeChip({ entry: pending.target.entry === game.log.length - 1 ? pending.target.entry : game.log.length });
    } else if (['undo', 'redo', 'reset', 'resetWithPiles', 'restore'].includes(action.type)) setChargeChip(null);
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
  // choice. Page state: the mission stays not complete until Confirm or Skip. `completion`: the completion action with
  // the cover the cover step confirmed (#2269), which the panel's batch carries.
  const [completionPanel, setCompletionPanel] = useState<{ missionIndex: number; completion?: TableAction } | null>(null);
  // The cover step of a completion (#2269): the mission slot whose completion waits on its cover. It opens before
  // anything is dispatched, only when a row on the table reads the cover (`completionReadsCover`).
  const [coverStep, setCoverStep] = useState<number | null>(null);
  // The one in-page confirm of the table (#1473), and its notice (#3186), rendered inside the game layer.
  const { confirm, notice, dialog: confirmDialog } = useTableConfirm();
  // A completion the mission forbids in the attempt in progress there (#2825): refused, and the player told why. The
  // strip shows it too, and Attempt done fails the attempt, whose log entry quotes the clause. The reason shows in
  // the table's notice (#3186), not `window.alert`, which takes the table out of fullscreen on iPadOS.
  const refuseCompletion = (missionIndex: number): boolean => {
    const refused = !table.missions[missionIndex]?.completed && attemptCompletionRefusedOf(table, missionIndex);
    if (refused) void notice(`Cannot complete: ${refused}`);
    return !!refused;
  };
  // A completion of a mission with an effect on the player's cards (#1757): Gateway flips at once, every
  // other effect opens its panel. Marking a mission not complete, or one with no effect, is as before.
  // `completion` replaces the plain completion action: the one the cover step confirmed.
  const completeWith = (missionIndex: number, completed: boolean, completion?: TableAction) => {
    if (completed && refuseCompletion(missionIndex)) return;
    const plain: TableAction = completion ?? { type: 'setMissionCompleted', missionIndex, completed };
    const effect = completed && !table.missions[missionIndex]?.completed ? completionEffectOf(table, missionIndex) : undefined;
    if (!effect) {
      dispatch(plain);
      return;
    }
    if (effect.kind === 'flip') {
      const flip = flipActions(table, missionIndex);
      dispatch(flip.length ? completionBatch(missionIndex, flip, plain) : plain);
      return;
    }
    setCompletionPanel({ missionIndex, completion });
  };
  const setMissionCompleted = (missionIndex: number, completed: boolean) => {
    if (completed && refuseCompletion(missionIndex)) return;
    if (completed && !table.missions[missionIndex]?.completed && asksForCover(table, missionIndex)) {
      setCoverStep(missionIndex);
      return;
    }
    completeWith(missionIndex, completed);
  };
  const { drawDeck, hand, discard, core, brig, dilemmaPile, dilemmaHand, dilemmaStack, missions, turn, score } = table;
  // Whether the table holds no deck (#949): null until the first deal or restore has run, so the
  // splash does not show its Load-deck-only list while a fixture's cards or the save still load.
  const [deckEmpty, setDeckEmpty] = useState<boolean | null>(null);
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
      attributesOnTableOf({
        missions: table.missions,
        core: table.core,
        hand: table.hand,
        discard: table.discard,
        brig: table.brig,
        score: table.score,
        rangeUsed: table.rangeUsed,
        attempt: table.attempt,
        // The changes until the end of the turn (#2398, #2557), which the bands show too.
        turnTimed: table.turnTimed,
        // The order of the completed missions (#2968), which Columbia's and Travis Mayweather's rows read.
        completions: table.completions,
      }),
    [
      table.missions,
      table.core,
      table.hand,
      table.discard,
      table.brig,
      table.score,
      table.rangeUsed,
      table.attempt,
      table.turnTimed,
      table.completions,
    ],
  );
  const rangeUsedInfo = useMemo(
    () => ({
      used: table.rangeUsed,
      ranges: shipRangesOnTable(
        {
          missions: table.missions,
          discard: table.discard,
          core: table.core,
          brig: table.brig,
          hand: table.hand,
          completions: table.completions,
        },
        table.rangeUsed,
      ),
      attributes: attributesOnTable,
      // The current points of the missions (#2926), for their point boxes.
      missionPoints: missionPointsOnTableOf({
        missions: table.missions,
        core: table.core,
        hand: table.hand,
        discard: table.discard,
        brig: table.brig,
        attempt: table.attempt,
      }),
    }),
    [
      table.missions,
      table.discard,
      table.core,
      table.brig,
      table.hand,
      table.attempt,
      table.rangeUsed,
      table.completions,
      attributesOnTable,
    ],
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
    [],
  );
  // The server render, and a browser with no `matchMedia`, count as landscape.
  const isPortrait = useMediaQuery('(orientation: portrait)', false);
  // The game menu (#722): open on every load (#781), so a new player finds the game controls.
  // Nothing is stored; the first press outside the menu closes it. `menu=0` in the URL starts
  // it closed (#1028), so a browser check's first drag is not covered by the splash. It is read
  // in the initial state, not in an effect, so the splash never shows for one frame. `controls=1`
  // (#1088) starts it closed too, so the shared link shows the Controls panel over the table.
  const [gameMenuOpen, setGameMenuOpen] = useState(() => searchParams.get('menu') !== '0' && searchParams.get('controls') !== '1');
  // Only one hand opens at a time (#604), so one value names the open hand rather than one
  // boolean per hand.
  const [openHand, setOpenHand] = useState<'hand' | 'dilemmaHand' | null>(null);
  // How many times each pile's Shuffle button has run, the `key` that restarts its animation (#786).
  const [shuffleCounts, setShuffleCounts] = useState({ drawDeck: 0, dilemmaPile: 0 });
  const bumpShuffleCount = (location: DownloadPile) => setShuffleCounts((counts) => ({ ...counts, [location]: counts[location] + 1 }));
  const shufflePile = (location: DownloadPile) => {
    dispatch({ type: 'shuffle', location });
    bumpShuffleCount(location);
  };
  // Issue #1519: the card ids whose bot label the player dismissed, for the rest of the attempt. Page
  // state, not part of the save, so a reload shows the labels again.
  const [dismissedBotLabels, setDismissedBotLabels] = useState<ReadonlySet<string>>(() => new Set());
  // The layout and the scale (`usePracticeLayout.ts`).
  const {
    gameLayer,
    setGameLayer,
    safeArea,
    safeAreaSides,
    scale,
    fullscreen,
    finePointer,
    viewerCardWidth,
    viewerCardHeight,
    bottomRow,
    setBottomRow,
    panelBottom,
    setFlatRows,
    setMissionRows,
    missionScale,
    gameLayerWidth,
    gameLayerHeight,
    bottomRowScale,
    flatWidths,
    turnScoreTop,
    shipRows,
    attemptKey,
    setFullTableFor,
    attemptViewShows,
    attemptLayoutShows,
    attemptLeaned,
    setParkedFor,
    attemptLayoutParked,
    viewFullTableTimerRef,
    dilemmaHandShows,
    attemptPersonnelCards,
    setAttemptLayoutEl,
    setAttemptStrip,
    attemptSizes,
  } = usePracticeLayout({ table, openHand, setOpenHand, setDismissedBotLabels, leanInOn });
  // Issue #1519: in a bot game's facing phase, the revealed top card of the dilemma stack shows the
  // bot's choice for it. Worked out once per revealed top card, from the table as it stands when the
  // card is revealed, so a stop made while resolving it leaves the label alone. A change of who makes its
  // selections (#2435, Overrun, Rousing Reminiscence) works it out again, as the Resolve reads the change.
  const botLabelCardId =
    table.attempt?.botDraw !== undefined && table.attempt.phase === 'face' && dilemmaStack[0]?.face === 'up' ? dilemmaStack[0].id : null;
  const botLabelSelections = botLabelCardId ? faceSelectionChangesOf(table, botLabelCardId).join(',') : '';
  const [botLabel, setBotLabel] = useState<{ id: string; selections: string; text: string | null } | null>(null);
  if ((botLabel?.id ?? null) !== botLabelCardId || (botLabel?.selections ?? '') !== botLabelSelections) {
    setBotLabel(
      botLabelCardId && table.attempt
        ? {
            id: botLabelCardId,
            selections: botLabelSelections,
            text: botLabelOf(table),
          }
        : null,
    );
  }
  const botLabelText = botLabel && !dismissedBotLabels.has(botLabel.id) ? botLabel.text : null;
  // The stages of the effect in progress (`useEffectStages.ts`) and the offers the player may take
  // (`useEffectOffers.ts`).
  const {
    pendingPlay,
    pendingOrder,
    pendingTrigger,
    resolvingCollapsed,
    setResolvingCollapsed,
    resolvingStep,
    promptStep,
    promptKind,
    promptInCarousel,
    resolveChoice,
    setResolveChoice,
    handPromptStep,
    handOffered,
    handPicks,
    toggleHandPick,
    confirmExchangeHand,
    discardExcess,
    setDiscardChoice,
    setDiscardPromptClosed,
    discardPromptShows,
    discardPicks,
    toggleDiscardPick,
    playedStep,
    orderStep,
    triggerStep,
  } = useEffectStages({ table, game, data, dispatch, nameCardOptionsOf, setOpenHand, pileCarouselOn });
  const {
    triggerOffers,
    triggerWindow,
    setTriggerChoice,
    choosingTrigger,
    triggerCostStep,
    endOfTurn,
    endOfTurnOffer,
    availableOrders,
    setOrderChoice,
    choosingOrder,
    orderCostStep,
    abilityOffers,
    setAbilityChoice,
    choosingAbility,
    choosingAbilityInstance,
    abilityCostStep,
    facingAbilities,
    takeStripAbility,
    examineStep,
    examineSource,
    closeExamine,
  } = useEffectOffers({ table, game, dispatch });
  // The step of the resolving event's resolve model (#1739), derived from the log, so an undo and a reload
  // agree: These Are The Voyages and Miracle Working draw free, then put cards of the hand on the bottom.
  // The download choice the picker is for (#1762), read from the log, so an undo that takes the play away
  // closes the picker.
  const downloadChoiceOffer = (() => {
    if (!downloadChoice) return null;
    const charge = entryCharges(game.log, downloadChoice.target.entry).find(
      (c) => c.target.move === downloadChoice.target.move && c.target.card === downloadChoice.target.card,
    );
    const choice = charge?.source?.choice;
    return charge && !charge.choiceTaken && charge.source?.title === downloadChoice.source && isDownloadChoice(choice) ? choice : null;
  })();
  // The camera over the table (#2246). With the setting on, an attempt leans it in on the attempted
  // mission (#2247), and the eye button or the attempt's end takes it back to rest. With no attempt
  // view, `?lean=<mission index>` aims it too, a dev hook.
  const leanParam = searchParams.get('lean');
  const leanDevSlot =
    leanInOn && process.env.NODE_ENV !== 'production' && leanParam !== null && /^\d+$/.test(leanParam) ? Number(leanParam) : null;
  const leanSlot = attemptLeaned && table.attempt ? table.attempt.missionIndex : attemptViewShows ? null : leanDevSlot;
  const leanCamera = useLeanCamera({
    slotIndex: leanSlot,
    missions,
    gameLayer,
    hingeBox: bottomRow,
    deps: [scale, missionScale, shipRows, flatWidths, bottomRowScale, gameLayerWidth, gameLayerHeight],
  });
  const camera = leanInOn ? leanCamera : undefined;
  const panels = usePracticePanels({ pileCarouselOn, attemptViewShows, setGameMenuOpen, table });
  const {
    openReveal,
    setOpenReveal,
    openPile,
    setOpenPile,
    openFlatLocation,
    setOpenFlatLocation,
    carouselPile,
    setOpenCrewShipId,
    setOpenPlacedOnTargetId,
    openPlacedOnGroup,
    openShipRowMissionIndex,
    setOpenShipRowMissionIndex,
    selectedCardIds,
    setSelectedCardIds,
    decklistOpen,
    setDecklistOpen,
    gameLogOpen,
    setGameLogOpen,
    handleDecklistClick,
    handleGameLogClick,
    handleShipClick,
    openOnlyMissionPile,
    openOnlyFlatZone,
    openOnlyShipRowPanel,
    openOnlyPlacedOnPanel,
    openOnlyRevealPanel,
    openChoice,
    setOpenChoice,
    openOnlyChoice,
    revealFrom,
    openCrewShip,
    openPlacedOnTarget,
    openPanelCards,
  } = panels;

  // Issue #1589: the Resolve of the same revealed card, from the reveal snapshot and the live table, so
  // its preview follows what the player does by hand. A press plays the roll the reveal kept (#1628), so it
  // does what the preview names, and dispatches one `resolveDilemma`, even with no changes, so the
  // snapshot turns resolved. No Resolve, no preview and no button: the player resolves by hand, and since
  // #2412 a chip says so and why, while the snapshot is the top card's and unresolved. A stale snapshot shows nothing.
  // Issue #1593: where the player chooses, the row selection is the choice, so the Resolve follows it too,
  // and stays pending, its button disabled, until the choice is made. A selection triggers nothing else.
  // Issue #1761: a whole-dilemma prevent row may prevent and overcome the revealed card, from the
  // table and the log, and the Resolve then has no effect. Since #2140 a prevent row's use or its standing
  // mandatory offer (`revealedPreventionOf`).
  const prevented = useMemo(
    () => (botLabelCardId ? dilemmaPreventionOf({ table, log: game.log }) : null),
    [botLabelCardId, table, game.log],
  );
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
  const botResolveByHand =
    botLabelCardId && botResolve && !botResolve.resolvable && resolvableSnapshot(table, botLabelCardId) ? botResolve.reason : null;
  // Issue #3138: a press of Resolve declines the optional offers of 3.g (#2185), or of an "about to" moment, as Pass does;
  // only a mandatory one holds it, and the stack names it in the words of the turn button.
  // Issue #3309: the revealed dilemma's own reveal offer (`revealOfferOf`) holds it too, until the player destroys or skips.
  const revealOffer = botLabelCardId ? revealOfferOf(table) : undefined;
  const resolveHeldBy = useMemo(() => {
    const held = botLabelCardId ? stepHeldBy(game, botResolveOffersOf) : null;
    if (held) return `Resolve ${held.name} first`;
    return botLabelCardId && revealOfferOf(game.table) ? 'Destroy or skip the events first' : null;
  }, [botLabelCardId, game]);
  const botResolvePending = !!(botResolve?.resolvable && botResolve.pending);
  const botResolved = !!table.attempt?.revealSnapshot?.resolved && table.attempt.revealSnapshot.dilemmaId === botLabelCardId;
  // Lying in Wait's exclusion (#2690): the label of the reveal guessed the player's exclusion, so the Resolve's label,
  // the bot's choice from the rest of the player's own exclusion, takes its place, and none shows until it is made.
  const shownBotLabel =
    botLabelText !== null && botLabelSelections.split(',').includes('excludeThenBotChooses') && botResolve?.resolvable && !botResolved
      ? botResolve.pending
        ? null
        : (botResolve.label ?? botLabelText)
      : botLabelText;
  // Issue #1629: while the revealed top card is unresolved, the row marks the personnel of the roll its
  // reveal kept, and those who met its check. Gone once it is resolved or the next card is on top.
  const botRowMarks = useMemo((): BotRowMarks | null => {
    const snapshot = table.attempt?.revealSnapshot;
    if (
      !botLabelCardId ||
      !snapshot ||
      snapshot.dilemmaId !== botLabelCardId ||
      snapshot.resolved ||
      !snapshot.picks?.length ||
      prevented ||
      (botResolve?.resolvable && botResolve.returned)
    )
      return null;
    const checks = botResolve?.resolvable ? (botResolve.steps?.checks ?? []) : [];
    return {
      selected: [...new Set(snapshot.picks.flat())],
      met: [...new Set(checks.filter((c) => !c.subject).flatMap((c) => c.met))],
    };
  }, [botLabelCardId, table.attempt?.revealSnapshot, botResolve, prevented]);
  // Issue #2250: in the leaned attempt, where no personnel row shows, a tap on the preview of a Resolve that waits for
  // the player's choice opens the eligible personnel in the carousel. The set is the bare Resolve's, with no
  // selection, so the cards stay while the player selects. The carousel closes when the choice it serves is gone.
  const bareChoiceCandidates = useMemo(() => {
    if (!botLabelCardId || !attemptLeaned || !pileCarouselOn || botResolved) return null;
    const bare = botResolveOf(table, undefined, [], prevented);
    // A choice the player may decline (#3310) has its candidates with no pending.
    return bare.resolvable && bare.candidates?.length ? bare.candidates : null;
  }, [botLabelCardId, attemptLeaned, pileCarouselOn, botResolved, table, prevented]);
  const chooseFromPreview =
    bareChoiceCandidates && botLabelCardId && botResolvePreview && botResolve?.resolvable && (botResolve.pending || botResolve.candidates)
      ? () => openOnlyChoice({ dilemmaId: botLabelCardId, title: botResolvePreview, ids: bareChoiceCandidates })
      : undefined;
  if (openChoice && (!bareChoiceCandidates || openChoice.dilemmaId !== botLabelCardId)) setOpenChoice(null);
  // Issue #1847: Let's Try That Again in the core rolls the kept selection again, and Dessert Disaster in
  // the hand swaps a selected personnel with no staffing icon for a [Stf] one, while the row marks show; a personnel
  // such as Weyoun "Defective" Clone swaps a pick for himself (#2917).
  const selectAgainEvent = botRowMarks ? selectAgainEventOf(table) : undefined;
  const replaceOptions = botRowMarks ? replacePickOptionsOf(table) : [];
  const pickName = (id: string) => cardDisplayName(findInstanceAnywhere(table, id)?.instance.card);
  const replacePicks = replaceOptions.flatMap(({ cardId, from, to }) =>
    from.flatMap((f) =>
      to.map((t) => ({ cardId, source: pickName(cardId), from: f, to: t, text: `Replace ${pickName(f)} with ${pickName(t)}` })),
    ),
  );
  // One press applies the dilemma's actions from the snapshot's progress (#2059) to the first moment with a facing
  // offer, or to the end (#2070).
  const resolveRevealedDilemma = () => {
    if (resolveHeldBy) return;
    const pressed = botResolveStepOf(game, selectedCardIds, dilemmaPreventionOf(game))?.press;
    if (pressed) dispatch(pressed);
  };

  // A touch or pen press in a scrolling card list panel splits a scroll from a drag (#788); every
  // other press drags as before. `panelScrollSensor.ts` explains why it is one sensor.
  const sensors = useTableSensors();
  // Keeps the centre of the drag overlay under the pointer, whatever the size of the source card (#955).
  const overlayModifiers = useMemo(() => [createCenterOnPointerModifier()], []);

  // The deck dealt now and its loads (`useDeckLoad.ts`), and the save of the game (`usePracticeSave.ts`).
  const deckLoad = useDeckLoad({
    searchParams,
    practiceFixture,
    gameKey,
    loading,
    data,
    completeData,
    table,
    dispatch,
    dispatchGame,
    setDeckEmpty,
    setGameMenuOpen,
    setOpenHand,
    confirm,
  });
  const {
    botGame,
    botPile,
    plainDeck,
    dealtDeck,
    missingCards,
    setMissingCards,
    drive,
    botPiles,
    offlineDecks,
    online,
    initDeck,
    handleLoadDeckClick,
    handleEditDeckClick,
    editOfflineDeck,
    editDeckWorksOffline,
    dealtDriveFileId,
    loadDriveDilemmas,
    playDriveBot,
    canKeepCurrentMissionsAndDraw,
    playOfflineDeck,
    playPendingEdit,
    deckNotOffline,
    textCardsOffered,
    playWithTextCards,
    olderOfflineRecord,
    dealtDeckName,
  } = deckLoad;
  const olderRecord = olderOfflineRecord();
  // The cards of the dealt deck that Play with text cards would show as text (#2299).
  const textCardCount = useMissingImageCount(deckNotOffline && textCardsOffered ? dealtDeck : null, data);
  usePracticeSave({ practiceFixture, gameKey, isReset, loading, publicData, data, game, table, dispatch, setDeckEmpty, deckLoad });
  // The attempt popup (#1163): the panel whose Attempt button opened it, or null when closed.
  const [attemptPopup, setAttemptPopup] = useState<AttemptPanel | null>(null);
  // The Controls panel (#1088). `controls=1` in the URL opens it on load, so it has a link to share.
  const [controlsOpen, setControlsOpen] = useState(() => searchParams.get('controls') === '1');
  const [homeScreenHelpOpen, setHomeScreenHelpOpen] = useState(false);

  useEffect(() => {
    screen.orientation?.lock?.('landscape')?.catch(() => {});
    return () => {
      screen.orientation?.unlock?.();
    };
  }, []);

  // The game menu's Reset item (#722): closes the menu, confirms since it throws away the
  // current game, and starts a new one the same way a fresh page load does.
  const handleResetClick = async () => {
    setGameMenuOpen(false);
    if (await confirm('Reset the game? This will throw away the current game.', 'Reset')) {
      initDeck();
    }
  };

  // The game menu's Controls item (#1088): closes the menu and opens the Controls panel.
  const handleControlsClick = () => {
    setGameMenuOpen(false);
    setControlsOpen(true);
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

  // The turn, the score and the charges (`useTurnControls.ts`).
  const {
    chargeChip,
    setChargeChip,
    turnBlockedBy,
    turnWarning,
    nextTurn,
    adjustScore,
    currentCounters,
    chipCharges,
    chipWarnings,
    chargeShown,
    correctCharge,
    raiseLimit,
    cardUseHandlers,
    deckDiscardHandlers,
  } = useTurnControls({ table, game, dispatch, pendingPlay, pendingOrder, pendingTrigger, endOfTurnOffer });

  // panel, where a tap names it again (`playNameStepOf`).
  const renaming = renamingId ? findInstanceAnywhere(table, renamingId)?.instance : undefined;
  const renamingStep = renaming ? playNameStepOf(renaming) : undefined;
  const namedCards: NamedCards = {
    ids: new Set(missions.flatMap((m) => (m.mission?.placedOn ?? []).filter((c) => playNameStepOf(c)).map((c) => c.id))),
    onName: setRenamingId,
    // Issue #2024: the name an order's `nameCard` step keeps on its card, shown on the card.
    shown: new Set(
      orderCardsOf(table)
        .filter((o) => o.instance.named && o.model.steps.some((st) => st.kind === 'nameCard'))
        .map((o) => o.instance.id),
    ),
  };
  const tableCardUses = new Map<string, TableCardUse>();
  if (table.segment === 'playAndDraw') {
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
  const closeForOrder = () => {
    // An interrupt's order is used from the hand (#2402): the fan closes, so it covers neither the pick nor the steps.
    setOpenHand(null);
    setOpenPile(null);
    setOpenFlatLocation(null);
    setOpenCrewShipId(null);
    setOpenShipRowMissionIndex(null);
    setOpenPlacedOnTargetId(null);
    setSelectedCardIds([]);
  };
  const startOrder = (o: OrderCard) => {
    closeForOrder();
    if (costNeedsPick(o.model.cost)) setOrderChoice({ id: o.instance.id, index: o.model.index, picks: [] });
    else dispatch({ type: 'useOrder', id: o.instance.id, order: o.model.index });
  };
  // The orders of the cards (#1866), in the orders segment only. A card with several available orders (#2023, Seven
  // of Nine Efficient Analyst) shows a badge for each, numbered in the order of its text.
  // An interrupt shows none (#2659): it is played as an event is, by a drag onto the Play target, which uses its order
  // (`playInterruptOrder`). A card in play keeps its badge.
  const ordersByCard = new Map<string, OrderCard[]>();
  for (const o of availableOrders) ordersByCard.set(o.instance.id, [...(ordersByCard.get(o.instance.id) ?? []), o]);
  const orderPlayableIds = new Set(availableOrders.filter((o) => o.instance.card.type === 'interrupt').map((o) => o.instance.id));
  // The hand cards the player can play now (#2998), read from the same offers as the Play target and the badges.
  const handPlayable = handPlayableOf({
    table: game.table,
    log: game.log,
    resolveEvents: resolveEventsOn,
    checkRules: checkRulesOn,
    orderPlayableIds,
    abilityOffers,
    triggerWindow,
  });
  // The drop of an interrupt on the Play target: its one order starts as the badge's did; with several (Signs of
  // Sentience), the panel first offers the choice of one.
  const playInterruptOrder = (id: string) => {
    const orders = ordersByCard.get(id) ?? [];
    if (orders.length === 1) startOrder(orders[0]);
    else if (orders.length > 1) {
      closeForOrder();
      setOrderPickId(id);
    }
  };
  const orderPickOrders = orderPickId ? (ordersByCard.get(orderPickId) ?? []) : [];
  const orderPickStep: ResolveStep | undefined =
    orderPickOrders.length > 1
      ? {
          step: 'chooseOne',
          options: orderPickOrders.map((o) => o.model.text),
          onChoose: (i) => {
            setOrderPickId(null);
            startOrder(orderPickOrders[i]);
          },
        }
      : undefined;
  // The same of the trigger taken (#2595), and whether it may end: a first step that is no "may" (Li Nalas's discard) has
  // no Skip; with an empty hand Done ends it.
  const triggerResolving = !!pendingTrigger?.instance && table.resolving.some((c) => c.id === pendingTrigger.instance?.id);
  const triggerEndable =
    !!pendingTrigger &&
    (pendingTrigger.steps.length > 0 || pendingTrigger.stage.may || handHasNoneFor(pendingTrigger.stage.lead, table.hand));
  // Whether the order in progress drives the interrupt it played, in the resolving zone (#2595), and its condition line.
  const orderResolving = !!pendingOrder && table.resolving.some((c) => c.id === pendingOrder.id);
  const orderCondition = pendingOrder?.condition ? playConditionView(pendingOrder.model, pendingOrder.condition) : null;
  for (const [id, orders] of ordersByCard) {
    if (tableCardUses.has(id) || orderPlayableIds.has(id)) continue;
    const uses = orders.map((o) => ({
      label: `Order of ${o.name}: ${o.model.text}`,
      short: orders.length > 1 ? `Order ${o.model.index + 1}` : 'Order',
      onUse: () => startOrder(o),
    }));
    tableCardUses.set(id, { ...uses[0], ...(uses.length > 1 ? { more: uses.slice(1) } : {}) });
  }

  // The facing ability of a personnel in the attempt row is used from its card there (#3117), and every other from the
  // dilemma stack, which has them all while no row shows (the leaned attempt).
  const { row: rowAbilities, stack: stackAbilities } = splitFacingAbilities(
    facingAbilities,
    attemptLayoutShows ? (attemptPersonnelCards ?? []) : [],
  );
  // Puts the uses before those the card has already, each a badge.
  const addCardUses = (id: string, uses: Omit<TableCardUse, 'more'>[]) => {
    const { more = [], ...first } = tableCardUses.get(id) ?? {};
    const all = [...uses, ...('label' in first ? [first as TableCardUse] : []), ...more];
    tableCardUses.set(id, { ...all[0], ...(all.length > 1 ? { more: all.slice(1) } : {}) });
  };
  for (const [id, uses] of rowAbilities)
    addCardUses(
      id,
      uses.map((ability, i) => ({
        label: ability.title,
        short: uses.length > 1 ? `Use ${i + 1}` : 'Use',
        onUse: () => setRowAbilityOpen(ability.key),
      })),
    );
  // Every offer shows in the stack of trigger offers (#3137), and on its card too when it is markable there (#3279, `triggerMarks.ts`).
  const takeTrigger = (offer: TriggerOffer) =>
    triggerUseNeedsPick(offer, table) ? setTriggerChoice({ target: offer.target }) : dispatch({ type: 'useTrigger', target: offer.target });
  const windowOffers = triggerWindow?.offers ?? [];
  for (const offer of windowOffers) {
    if (!offer.source || !markableOnItsCard(table, offer)) continue;
    addCardUses(offer.source.id, [{ label: `${offer.name}: ${offer.row.text}`, short: 'Use', onUse: () => takeTrigger(offer) }]);
  }
  const openRowAbility = [...rowAbilities.values()].flat().find((ability) => ability.key === rowAbilityOpen);

  // The spends of counters the missions allow (#1754, #2098), in both counter modes, from the offers of
  // `missionSpendOffersOf`. The mission card shows each as a button. A press spends at once, or, when a step
  // needs a choice, opens the picker of its candidates.
  const spendOffers = missionSpendOffersOf(game.table, game.log);
  const missionSpendOffers = new Map<number, MissionSpendOffer>();
  for (const offer of spendOffers) {
    // A card placed on a ship (#3284, Chaotic Space) shows its spend as the amber icon of a use, with the counters it
    // costs: on the ship on the table, which shows with every setting, and on the card itself in the grid panel's list of
    // the ship's cards. Copies of one card on one ship do the same, so the ship shows one icon for them.
    if (offer.placed) {
      const { id: card, card: name, ship, shipId } = offer.placed;
      const use = {
        label: `${name} on ${ship}: spend ${offer.spend.counters} counters to remove it from the game`,
        short: `Spend ${offer.spend.counters}`,
        counters: offer.spend.counters,
        onUse: () => dispatch({ type: 'missionSpend', slot: offer.slot, card }),
      };
      addCardUses(card, [use]);
      const onShip = tableCardUses.get(shipId);
      if (onShip?.label !== use.label && !onShip?.more?.some((u) => u.label === use.label)) addCardUses(shipId, [use]);
      continue;
    }
    missionSpendOffers.set(offer.slot, {
      label: `${cardDisplayName(missions[offer.slot].mission!.card)}: ${spendLabelOf(offer.spend)}`,
      short: spendShortOf(offer.spend),
      counters: offer.spend.counters,
      onPress: () => (offer.candidates ? setSpendPickerSlot(offer.slot) : dispatch({ type: 'missionSpend', slot: offer.slot })),
    });
  }
  const spendPicker =
    spendPickerSlot !== null ? spendOffers.find((o) => !o.placed && o.slot === spendPickerSlot && o.candidates) : undefined;
  // The offer that a play the charge chip shows enabled, which the chip offers too.
  const chipSpend = chargeChip ? spendOffers.find((o) => o.entries.includes(chargeChip.entry)) : undefined;
  const chipSpendOffer = chipSpend ? missionSpendOffers.get(chipSpend.slot) : undefined;
  // The charge's props, for the floating chip or the row of the resolving panel (#3106).
  const chargeProps: ChargeChipProps = {
    charges: chipCharges,
    warnings: chipWarnings,
    onCorrect: (target, cost, source, count) => {
      correctCharge(target, cost, source, count);
      // A correction through the chip keeps it up for its full time again.
      setChargeChip((chip) => (chip ? { ...chip } : chip));
    },
    onRaiseLimit: (target, delta, source) => {
      raiseLimit(target, delta, source);
      setChargeChip((chip) => (chip ? { ...chip } : chip));
    },
    onChoosePersonnel: (target, source) => {
      setPersonnelChoice({ target, source });
      setChargeChip(null);
    },
    onChooseDownload: (target, source) => {
      setDownloadChoice({ target, source });
      setChargeChip(null);
    },
    onNameDilemma: (target, source, cost) => {
      setDilemmaNaming({ target, source, cost });
      setChargeChip(null);
    },
    uses: {
      ...cardUseHandlers,
      onUse: (target, id) => {
        cardUseHandlers.onUse(target, id);
        setChargeChip((chip) => (chip ? { ...chip } : chip));
      },
    },
    deckDiscard: {
      ...deckDiscardHandlers,
      onDiscard: (target, source) => {
        deckDiscardHandlers.onDiscard(target, source);
        setChargeChip((chip) => (chip ? { ...chip } : chip));
      },
    },
    missionSpend: chipSpendOffer
      ? { label: chipSpendOffer.label, short: chipSpendOffer.short, onSpend: chipSpendOffer.onPress }
      : undefined,
  };
  // The render condition of each resolving panel below, in the order they render, so the last one shown is on top.
  // The charge moves into the top one while any shows (#3106): the floating chip would cover its first line.
  const resolvingPanelShows = !!resolvingCard && !resolvingCollapsed && !promptKind;
  const playedPanelShows = !!pendingPlay && !resolvingCollapsed && promptKind !== 'played';
  const orderCostPanelShows = !!choosingOrder && !!orderCostStep;
  const abilityCostPanelShows = !!choosingAbility && !!choosingAbilityInstance && !!abilityCostStep;
  const examinePanelShows = !!examineStep && !!examineSource;
  const triggerCostPanelShows = !!choosingTrigger?.source && !!triggerCostStep;
  const orderPickPanelShows = !!orderPickId && !!orderPickStep && !choosingOrder && !pendingOrder;
  const orderPanelShows = !!pendingOrder && !resolvingCollapsed;
  const triggerPanelShows = !!pendingTrigger?.instance && !resolvingCollapsed && promptKind !== 'trigger';
  const panelsShown = [
    resolvingPanelShows,
    playedPanelShows,
    orderCostPanelShows,
    abilityCostPanelShows,
    examinePanelShows,
    triggerCostPanelShows,
    orderPickPanelShows,
    orderPanelShows,
    triggerPanelShows,
  ];
  const topPanel = panelsShown.lastIndexOf(true);
  // The floating chip shows for its 5 seconds, and only with no panel open; the row stays with its panel (#3110).
  const floatingCharge = useFloatingCharge({
    chargeChip,
    setChargeChip,
    panelOpen: topPanel !== -1,
    inProgress: !!resolvingCard || !!pendingPlay || !!pendingOrder || !!pendingTrigger,
  });
  const chargeChipShown = chargeShown && floatingCharge;
  // The charge row for the panel at `index` of `panelsShown`, only the top one's.
  const panelCharge = (index: number) => (chargeShown && index === topPanel ? <ResolvingCharge {...chargeProps} /> : undefined);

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
      actions: [...ids.map((id): TableAction => ({ type: 'move', id, to: DOWNLOAD_HAND[pile] })), { type: 'shuffle', location: pile }],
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

  // The drag and drop (`usePracticeDrag.ts`).
  const {
    draggingInstance,
    playTargetAt,
    draggingShowsBack,
    draggingGroup,
    landedZones,
    placeOnHold,
    viewFullTableHoldEnabled,
    handleDragOver,
    handleDragStart,
    resolvingIsRecalled,
    playEligible,
    dragPlaces,
    handleDragMove,
    closePanelsAfterDrag,
    handleDragEnd,
    markLanded,
    handleDragCancel,
    dragFromOrderedPanel,
    orderedPanelCollisionDetection,
    dragCost,
  } = usePracticeDrag({
    table,
    game,
    dispatch,
    resolveEventsOn,
    attemptKey,
    attemptLayoutShows,
    attemptPersonnelCards,
    viewFullTableTimerRef,
    setFullTableFor,
    setParkedFor,
    draggingRef,
    closePreviews,
    openHand,
    setOpenHand,
    bottomRow,
    panels,
    orderPlayableIds,
    onPlayOrder: playInterruptOrder,
  });
  // The ids of the cards the drag carries, which the closed fan of their hand leaves out (#3233).
  const draggingIds = useMemo(() => draggingGroup.map((instance) => instance.id), [draggingGroup]);

  const isEmpty = deckEmpty !== false;
  // No deck on the table (#949): the splash holds the player, with Load deck alone, and shows
  // again whenever no picker covers it, so no way out of it leads to an empty table.
  const noDeck = deckEmpty === true;
  const menuShown = gameMenuOpen || (noDeck && !drive.showPicker);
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
  // The Attempt button of the open away team or crew panel (#1163), given only where `canAttempt` says yes.
  const attemptFrom = (panel: AttemptPanel) => (canAttempt(table, panel) ? () => setAttemptPopup(panel) : undefined);
  // The actions of the open crew and of the open mission pile (#3132): one set each, passed to whichever view the
  // setting "Choose cards in a carousel" opens, the grid panel or the carousel, so the two cannot be wired differently.
  const crewActionHandlers = openCrewShip && {
    onSetStopped: setStoppedForSelection,
    onDiscard: discardSelection,
    onAttempt: attemptFrom({ kind: 'crew', shipId: openCrewShip.id }),
    onShuffle: () => dispatch({ type: 'shuffle', location: { zone: 'crew', shipId: openCrewShip.id } }),
  };
  const missionPileActionHandlers = openPile && {
    onSetStopped: setStoppedForSelection,
    onFlip: flipSelection,
    onDiscard: discardSelection,
    onAttempt: openPile.pile === 'awayTeam' ? attemptFrom({ kind: 'awayTeam', missionIndex: openPile.missionIndex }) : undefined,
    onShuffle: () =>
      dispatch({ type: 'shuffle', location: { zone: 'missionPile', missionIndex: openPile.missionIndex, pile: openPile.pile } }),
  };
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
    botRedrawUseOf(game)?.row ?? null,
    gameCompletionsOf(game.log, table),
  );
  // A split Start (#2151): the attempt waits in step 2.a while a response is offered, and the bot draws as soon as
  // the last one is used, skipped or passed. Only an action that adds to the log draws, so an undo back into the
  // window waits for the strip's Bot draws.
  const botDrawReady = botDrawWaiting(game) && !botStart.choosing;
  // Issue #3138: an optional offer of 1.b or 2.a never holds the draw. The strip's Bot draws goes on, and its draw
  // declines them (`declinedStepState`); a mandatory one holds it, and the button names it.
  const botDrawGoes = botDrawWaiting(game, true) && !botStart.choosing;
  const botDrawHeld = botStart.choosing ? null : botDrawHeldBy(game);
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
  if (isPortrait) {
    return <RotateDeviceOverlay />;
  }

  // The strip of the attempt (#1164), the same in the flat attempt layout and on the leaned table (#2247).
  const attemptStripProps = (attempt: Attempt): AttemptStripProps => ({
    viewFullTableHoldEnabled,
    modifiersText: attemptModifiersText(table),
    donePrompt: attemptDonePromptText(table),
    completionRefused: attemptCompletionRefusedOf(table, attempt.missionIndex),
    abilities: abilityOffers
      .filter((o) => windowOf(o.ability) !== 'facingDilemma')
      .map((o) => ({
        key: `${o.id}:${o.ability.index}:${o.targetId}`,
        cardId: o.id,
        // A chosen personnel (#2401, an interrupt's): one button each, which names it.
        label: `${o.name.split(' ')[0]}: ${o.ability.label}${o.targetId !== o.id && targetsChosenPersonnel(o.ability) ? ` (${o.targetName.split(' ')[0]})` : ''}`,
        title: `${o.name}: ${o.ability.text}`,
        onUse: () => takeStripAbility(o),
      })),
    attempt,
    slot: missions[attempt.missionIndex],
    onViewFullTable: () => setFullTableFor(attemptKey),
    onEndAttempt: async () => {
      if (attemptDoneFailsWithStop(table) && !(await confirm(ATTEMPT_FAIL_CONFIRM, 'Fail attempt'))) return;
      dispatch({ type: 'endAttempt' });
    },
    canDrawDilemma: dilemmaPile.length > 0,
    onDrawDilemma: drawChoiceDilemma,
    onBotDraw: botDrawGoes ? () => botStart.draw() : undefined,
    botDrawHeldBy: botDrawHeld ? `Resolve ${botDrawHeld.name} first` : null,
    onSetPhase: setAttemptPhase,
  });

  const missionSlotBudget = desktopMissionSlotBudget(gameLayerWidth, safeAreaSides, DESKTOP_FULL_TABLE_RESERVE);
  // The stack on the leaned table (#2247): as tall as the mission card, on a slot as wide as a mission's.
  const leanedStack = leanedStackSizes(missionScale, finePointer, missionSlotWidth(missionScale, finePointer, missionSlotBudget));
  // The dilemma stack of the attempt (#1170): face up in the choice, the pile in the facing. The flat
  // attempt layout and the leaned table (#2247) draw the same element; only its sizes differ.
  const attemptDilemmaStack = (
    face: { stackWidth: number; stackHeight: number; stackCardWidth: number },
    choice: { stackWidth: number; stackHeight: number; stackCardWidth: number; stackCardHeight: number; stackWholeCards: boolean },
  ) =>
    table.attempt?.phase === 'choose' ? (
      <DilemmaStackFaceUp
        stack={dilemmaStack}
        onOpen={() => openOnlyFlatZone('dilemmaStack')}
        width={choice.stackWidth}
        height={choice.stackHeight}
        cardWidth={choice.stackCardWidth}
        cardHeight={choice.stackCardHeight}
        wholeCards={choice.stackWholeCards}
      />
    ) : (
      <DilemmaStackPile
        stack={dilemmaStack}
        onOpen={() => openOnlyFlatZone('dilemmaStack')}
        onReveal={() => dispatch({ type: 'flip', id: dilemmaStack[0].id })}
        // #1536: in a bot game the empty stack of `'face'` shows its outline.
        visible={dilemmaStackVisible || table.opponent === 'bot'}
        choseNone={!!table.attempt?.botChoseNone}
        width={face.stackWidth}
        height={face.stackHeight}
        cardWidth={face.stackCardWidth}
        botLabel={prevented || (botResolve?.resolvable && botResolve.returned) ? null : shownBotLabel}
        onDismissBotLabel={() => {
          if (botLabel) setDismissedBotLabels((ids) => new Set(ids).add(botLabel.id));
        }}
        resolvePreview={botResolvePreview}
        resolveByHand={botResolveByHand}
        resolved={botResolved}
        resolvePending={botResolvePending}
        resolveHeldBy={resolveHeldBy}
        onResolve={resolveRevealedDilemma}
        onChoose={chooseFromPreview}
        selectAgain={selectAgainEvent ? cardDisplayName(selectAgainEvent.card) : null}
        onSelectAgain={() => selectAgainEvent && dispatch({ type: 'selectAgain', eventId: selectAgainEvent.id })}
        replacePicks={replacePicks}
        onReplacePick={(cardId, from, to) => dispatch({ type: 'replacePick', cardId, from, to })}
        abilities={stackAbilities}
      />
    );

  return (
    <>
      {openRowAbility && (
        <ActionMenu
          title={openRowAbility.title}
          label={`Use ${openRowAbility.name}`}
          closeLabel={`Close the picks of ${openRowAbility.name}`}
          testId="attempt-row-ability-picks"
          actions={openRowAbility.picks.map((pick) => ({
            key: pick.key,
            text: pick.text,
            testId: 'attempt-row-ability-pick',
            onTake: pick.onPick,
          }))}
          onClose={() => setRowAbilityOpen(null)}
        />
      )}
      {/* Scroll room only. Mobile Safari hides its toolbar when the document scrolls, and keeps it
          hidden only while the document is taller than the toolbar-hidden viewport (100lvh). An
          app added to the home screen has no toolbar, and a scrolled document there takes a tap
          above the finger, so it gets no spacer (#1155). */}
      {fullscreen.standalone !== true && <div aria-hidden="true" data-testid="practice-scroll-spacer" className="h-[calc(100lvh+120px)]" />}
      {debugTaps && <TapDebugOverlay standalone={fullscreen.standalone} />}

      {/* Game layer: fixed inset-0 always fills the visible area as the toolbar shows and hides */}
      <div
        ref={setGameLayer}
        data-testid="practice-game-layer"
        className={`fixed inset-0 bg-gradient-page ${TABLE_3D_CLASS} font-body text-text-primary flex flex-col`}
      >
        {/* The one tap back to fullscreen after a sign-in or a reload ended it (#1473), above the Load deck
            picker that the sign-in opens on return. The tap is the gesture `requestFullscreen` needs. */}
        {fullscreen.restoreOffered && (
          <div
            className={`fixed top-2 inset-x-0 ${LAYER_FULLSCREEN_RESTORE} flex justify-center px-4 pointer-events-none`}
            style={safeAreaMargins('top', 'left', 'right')}
          >
            <div
              role="status"
              data-testid="fullscreen-restore"
              className="pointer-events-auto bg-bg-secondary border border-white/10 text-2xs rounded-md px-3 py-2 shadow-xl flex items-center gap-3"
            >
              <Button variant="primary" size="sm" onClick={fullscreen.toggle} className="gap-1.5">
                <FullscreenIcon exit={false} />
                Back to fullscreen
              </Button>
              <button type="button" onClick={fullscreen.dismissRestore} className="text-text-muted hover:text-white" aria-label="Dismiss">
                <FaTimes />
              </button>
            </div>
          </div>
        )}
        {confirmDialog}
        {/* The warning of a Load deck that dropped cards the card data does not have (#1616). */}
        {missingCards > 0 && (
          <div
            className={`fixed top-2 inset-x-0 ${LAYER_LOAD_WARNING} flex justify-center px-4 pointer-events-none`}
            style={safeAreaMargins('top', 'left', 'right')}
          >
            <div
              role="status"
              data-testid="deck-missing-cards-warning"
              className="pointer-events-auto bg-amber-900/90 border border-amber-700 text-amber-100 text-2xs rounded-md px-4 py-2 shadow-xl flex items-center gap-3"
            >
              <span>{missingCardsMessage(missingCards)}</span>
              <PlaytestSignInHint />
              <button type="button" onClick={() => setMissingCards(0)} className="text-amber-200 hover:text-white" aria-label="Dismiss">
                <FaTimes />
              </button>
            </div>
          </div>
        )}
        {/* The home for whole-game controls (#722): Reset and Load deck (#780). Rendered outside the
            isEmpty/!isEmpty split below so it's there in both states. */}
        <GameMenu
          open={menuShown}
          noDeck={noDeck}
          onToggle={() => !noDeck && setGameMenuOpen((open) => !open)}
          onClose={() => setGameMenuOpen(false)}
          onReset={handleResetClick}
          onLoadDeck={handleLoadDeckClick}
          onEditDeck={handleEditDeckClick}
          editDeckDisabled={!online && !editDeckWorksOffline}
          onDecklist={handleDecklistClick}
          onGameLog={noDeck ? () => {} : handleGameLogClick}
          onControls={handleControlsClick}
          onHomeScreenHelp={() => {
            setGameMenuOpen(false);
            setHomeScreenHelpOpen(true);
          }}
          fullscreen={fullscreen}
          deck={dealtDeck}
          deckName={dealtDeckName()}
          deckDriveFileId={dealtDriveFileId()}
          onEditOfflineDeck={editOfflineDeck}
          offline={offlineDecks}
          update={serviceWorkerUpdate}
          undoLabel={lastLogEntry ? `Undo: ${logEntryText(lastLogEntry)}` : null}
          onUndo={handleUndo}
          redoLabel={nextRedo ? `Redo: ${logEntryText(nextRedo.entry)}` : null}
          onRedo={handleRedo}
          undoRedoRow={!finePointer && !attemptViewShows}
          turnScoreColumn={!attemptViewShows}
          settings={practiceSettings}
          onToggleSetting={(id) => practiceSettingSetters[id]((on) => !on)}
          botGame={table.opponent === 'bot'}
          botPile={table.botPile}
          plainDeck={plainDeck}
          botPileName={table.botPile?.name ?? CHULA_BOT_PILE_NAME}
          touch={!finePointer}
        />
        {decklistOpen && <DecklistPanel deck={dealtDeck} onClose={() => setDecklistOpen(false)} />}
        {gameLogOpen && <GameLogPanel log={game.log} onClose={() => setGameLogOpen(false)} />}
        {chargeChipShown && chargeChip && (
          <ChargeChip
            {...chargeProps}
            open={!!chargeChip.open}
            escapeActive={!menuShown}
            onOpen={() => setChargeChip((chip) => (chip ? { ...chip, open: true } : chip))}
            onClose={() => setChargeChip((chip) => (chip ? { entry: chip.entry } : chip))}
          />
        )}
        {countersListOpen && (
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
        {coverStep !== null && coverChoiceOf(table, coverStep) && (
          <CompletionCoverPanel
            table={table}
            missionIndex={coverStep}
            choice={coverChoiceOf(table, coverStep)!}
            onConfirm={(completion) => {
              setCoverStep(null);
              completeWith(coverStep, true, completion);
            }}
            onClose={() => setCoverStep(null)}
          />
        )}
        {completionPanel !== null && completionEffectOf(table, completionPanel.missionIndex) && (
          <CompletionEffectPanel
            table={table}
            missionIndex={completionPanel.missionIndex}
            effect={completionEffectOf(table, completionPanel.missionIndex)!}
            onComplete={(actions) => {
              if (refuseCompletion(completionPanel.missionIndex)) {
                setCompletionPanel(null);
                return;
              }
              const completion = completionPanel.completion ?? {
                type: 'setMissionCompleted',
                missionIndex: completionPanel.missionIndex,
                completed: true,
              };
              dispatch(actions.length ? completionBatch(completionPanel.missionIndex, actions, completion) : completion);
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
              dispatch({
                type: 'correctCharge',
                target: dilemmaNaming.target,
                cost: dilemmaNaming.cost,
                source: dilemmaNaming.source,
                named,
              });
              setDilemmaNaming(null);
            }}
            onClose={() => setDilemmaNaming(null)}
          />
        )}
        {renaming && renamingStep && !dilemmaNaming && (
          <DilemmaNamePicker
            title={cardDisplayName(renaming.card)}
            heading={`${cardTitleOf(cardDisplayName(renaming.card))}: name ${nameCardOptionsOf(renamingStep.of, renaming.id).what}`}
            titles={nameCardOptionsOf(renamingStep.of, renaming.id).titles}
            onChoose={(named) => {
              dispatch({ type: 'setNamed', id: renaming.id, named });
              setRenamingId(null);
            }}
            onClose={() => setRenamingId(null)}
          />
        )}
        {/* Common Purpose's choice (#1712): in the carousel's choice mode while the carousel is on (#2381). */}
        {personnelChoice && pileCarouselOn && (
          <PersonnelChoiceCarouselPanel
            title={personnelChoice.source}
            groups={personnelCandidateGroups(table)}
            onConfirm={(ids) => {
              dispatch({ type: 'choosePersonnel', ids, ...personnelChoice });
              setPersonnelChoice(null);
            }}
            onClose={() => setPersonnelChoice(null)}
            hidden={draggingInstance !== null}
            escapeActive={!menuShown}
          />
        )}
        {personnelChoice && !pileCarouselOn && (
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
        {/* #2382: with the carousel on and a match in the draw deck, the download choice is made in its choice mode. */}
        {downloadChoiceOffer &&
          downloadChoice &&
          (() => {
            const cards = table.drawDeck.filter((c) => c.card?.type === downloadChoiceOffer.download);
            const onConfirm = (ids: string[]) => {
              dispatch({ type: 'downloadForCharge', ids, ...downloadChoice });
              setDownloadChoice(null);
            };
            return pileCarouselOn && cards.length > 0 ? (
              <DownloadChoiceCarousel
                title={downloadChoice.source}
                cards={cards}
                max={downloadChoiceOffer.max}
                discount={downloadChoiceOffer.discount}
                escapeActive={!menuShown}
                onConfirm={onConfirm}
                onClose={() => setDownloadChoice(null)}
              />
            ) : (
              <DownloadChoicePanel
                title={downloadChoice.source}
                label={downloadChoiceOffer.label}
                cards={cards}
                max={downloadChoiceOffer.max}
                discount={downloadChoiceOffer.discount}
                onConfirm={onConfirm}
                onClose={() => setDownloadChoice(null)}
              />
            );
          })()}
        {attemptDefaultsOpen && (
          <AttemptDialog
            mission={cardDisplayName(missions[attemptDefaultsOpen.missionIndex].mission!.card)}
            personnel={attemptDefaultsOpen.personnel}
            subtract={attemptDefaultsOpen.subtract}
            rules={attemptRulesOpen ?? undefined}
            bot={table.opponent === 'bot'}
            choosing={botStart.choosing}
            warningsFor={
              checkRulesOn && table.opponent !== 'bot'
                ? (personnel) =>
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
                const begin = {
                  type: 'startAttempt' as const,
                  ...attemptDefaultsOpen,
                  personnel,
                  subtract,
                  ...bot,
                  ...mission,
                };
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
            onPlayEdit={(record) => playPendingEdit(record, true)}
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
          <div data-testid="deck-not-offline" className="flex flex-col items-center justify-center flex-1 gap-3 p-8 text-text-muted">
            {olderRecord ? (
              // The builder edited the deck after it was made available offline (#2285).
              <>
                <p className="text-sm text-text-primary">The current version of {olderRecord.name} is not available offline.</p>
                <p className="text-2xs">You can play the offline version, which may be older.</p>
              </>
            ) : (
              <>
                <p className="text-sm text-text-primary">This deck is not available offline.</p>
                <p className="text-2xs">Choose a deck that is available offline to play instead.</p>
              </>
            )}
            <div className="w-full max-w-sm">
              <OfflineDeckList
                decks={olderRecord ? [olderRecord, ...offlineDecks.decks.filter((d) => d !== olderRecord)] : offlineDecks.decks}
                botPiles={offlineDecks.botPiles}
                onChoose={(record, pile) => playOfflineDeck(record, false, pile)}
                onPlayEdit={(record) => playPendingEdit(record, false)}
              />
            </div>
            {textCardsOffered && (
              // After the offline decks (#2299): the dealt deck itself, its cards with no cached image as text.
              <div className="flex flex-col items-center gap-1">
                <button type="button" data-testid="play-with-text-cards" className="btn-icon" onClick={playWithTextCards}>
                  Play with text cards
                </button>
                {textCardCount !== null && (
                  <p data-testid="text-card-count" className="text-2xs">
                    {textCardCount === 1 ? '1 card will show as text' : `${textCardCount} cards will show as text`}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {!deckNotOffline && isEmpty && (
          <div className="flex flex-col items-center justify-center flex-1 text-text-muted gap-2 p-8">
            <FaLayerGroup className="text-4xl" />
            <p className="text-sm">No draw cards in deck.</p>
            <p className="text-2xs">Add cards to your draw deck in the deck builder, then come back here.</p>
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
                          <HandPlayableProvider value={handPlayable}>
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
                                      {...attemptStripProps(table.attempt)}
                                      sizes={attemptSizes}
                                      personnelCount={attemptPersonnelCards?.length ?? 0}
                                      desktop={finePointer}
                                      layoutRef={setAttemptLayoutEl}
                                      stripRef={setAttemptStrip}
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
                                      dilemmaStack={attemptDilemmaStack(attemptSizes, attemptSizes.choice)}
                                    />
                                  ) : null}
                                  {attemptLayoutParked && (
                                    <RemeasureDroppables sizes={[scale, missionScale, shipRows, flatWidths, panelBottom, bottomRowScale]} />
                                  )}
                                  {camera && <RemeasureDroppables sizes={[camera, leanMoves]} />}
                                  {/* The strip of the leaned attempt (#2247): flat, over the top of the table, out of flow in
                  the band `useLeanCamera` keeps for it, so the mission row keeps its layout. */}
                                  {attemptLeaned && table.attempt && (
                                    <div className="relative z-40 h-0">
                                      <div className="absolute inset-x-0 top-0">
                                        <AttemptStrip {...attemptStripProps(table.attempt)} />
                                      </div>
                                    </div>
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
                                        <TablePlane
                                          testId="tilted-board"
                                          hingeBox={bottomRow}
                                          mat
                                          matTop={underMissionHeadroom(missionScale, finePointer)}
                                          camera={camera}
                                          onMoved={() => setLeanMoves((n) => n + 1)}
                                        >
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
                                            slotBudget={missionSlotBudget}
                                            leaned={
                                              attemptLeaned && table.attempt
                                                ? {
                                                    missionIndex: table.attempt.missionIndex,
                                                    stackSlot: leanStackSlot(table.attempt.missionIndex, missions.length),
                                                    stack: attemptDilemmaStack(leanedStack.face, leanedStack.choice),
                                                    awayTeam: table.attempt.shipId === undefined,
                                                  }
                                                : undefined
                                            }
                                          />
                                        </TablePlane>
                                      </div>
                                      {/* The whole leaned attempt is one order of the orders segment, so the turn column hides
                  (#2247); the row keeps its left padding, so the table does not reflow under the camera. */}
                                      {!attemptLeaned && (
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
                                      )}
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
                                    <TablePlane
                                      testId="tilted-bottom-row"
                                      hingeBox={bottomRow}
                                      enabled={!attemptLayoutShows}
                                      camera={camera}
                                      className="flex-1 min-w-0 flex flex-row items-end gap-2"
                                    >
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
                                      <div
                                        ref={setFlatRows}
                                        data-testid="flat-rows"
                                        className="flex-1 min-w-0 flex flex-row items-end gap-2"
                                      >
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
                                    draggedIds={draggingIds}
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
                                      handPromptStep
                                        ? {
                                            ids: handPicks,
                                            onToggle: toggleHandPick,
                                            offers: handOffered,
                                            label: handPickLabelOf(handPromptStep),
                                          }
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
                                      draggedIds={draggingIds}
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
                                  {openPile && carouselPile !== 'awayTeam' && (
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
                                      {...missionPileActionHandlers}
                                      hidden={draggingInstance !== null}
                                      cardWidth={viewerCardWidth}
                                      cardHeight={viewerCardHeight}
                                      // #1071: on a phone or a tablet the crew and away team grids show the art crop.
                                      artCrop={!finePointer}
                                      bottomInset={panelBottom}
                                    />
                                  )}

                                  {/* #1899, #1900, #1901, #2061: the search of the draw deck, the dilemma pile and the
                  discard pile is a carousel with each pile's own actions, and Top and Bottom for the two
                  decks. The discard pile shows its newest card first. */}
                                  {(carouselPile === 'drawDeck' || carouselPile === 'dilemmaPile' || carouselPile === 'discard') && (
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
                                  {/* #2249: with the setting on, a ship's crew and a mission's away team show in the carousel
                  too, with the actions of their panels (#3132) and without the ship's own section. */}
                                  {carouselPile === 'crew' && openCrewShip && (
                                    <PileCarousel
                                      pile="crew"
                                      cards={openPanelCards ?? []}
                                      onClose={() => {
                                        setOpenCrewShipId(null);
                                        setSelectedCardIds([]);
                                      }}
                                      selectedIds={selectedCardIds}
                                      onToggleSelect={toggleCardSelection}
                                      onSelectIds={setSelectedCardIds}
                                      {...crewActionHandlers}
                                      hidden={draggingInstance !== null}
                                    />
                                  )}
                                  {/* #2250: the faced dilemma's choice: the eligible personnel, titled with the Resolve preview, with no
                  action. A close keeps the selection, which the Resolve reads as the choice. */}
                                  {carouselPile === 'dilemmaChoice' && openChoice && (
                                    <PileCarousel
                                      pile="dilemmaChoice"
                                      title={openChoice.title}
                                      cards={openPanelCards ?? []}
                                      onClose={() => setOpenChoice(null)}
                                      selectedIds={selectedCardIds}
                                      onToggleSelect={toggleCardSelection}
                                      onSelectIds={setSelectedCardIds}
                                      hidden={draggingInstance !== null}
                                    />
                                  )}
                                  {carouselPile === 'awayTeam' && openPile && (
                                    <PileCarousel
                                      pile="awayTeam"
                                      cards={openPanelCards ?? []}
                                      onClose={() => {
                                        setOpenPile(null);
                                        setSelectedCardIds([]);
                                      }}
                                      selectedIds={selectedCardIds}
                                      onToggleSelect={toggleCardSelection}
                                      onSelectIds={setSelectedCardIds}
                                      {...missionPileActionHandlers}
                                      hidden={draggingInstance !== null}
                                    />
                                  )}
                                  {/* The core's, the brig's or the dilemma stack's own card list panel (#640), opened
                  by tapping a card already sitting in that zone. The three piles open the carousel
                  above, so `carouselPile` names them and this panel never shows them. */}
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
                                      onSetStopped={setStoppedForSelection}
                                      onDiscard={discardSelection}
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
                                  {openCrewShip && carouselPile !== 'crew' && (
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
                                      {...crewActionHandlers}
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
                                {/* The resolving event (#1728): the panel, with the charge as its row (#3106), below the splash, or its small
                card, inside the DndContext and the hold provider, so its card drags and previews.
                Resolved → Discard is a plain move; Resolved → Remove from game (#1730) is that move and the
                discard pile's Remove from game, in one batch; Cancel refunds the play. */}
                                {resolvingPanelShows && resolvingCard && (
                                  <ResolvingPanel
                                    charge={panelCharge(0)}
                                    carouselOn={pileCarouselOn}
                                    instance={resolvingCard}
                                    count={table.resolving.length}
                                    hidden={draggingInstance !== null}
                                    escapeActive={!menuShown}
                                    onCore={
                                      resolvesThenCore(resolvingCard.card)
                                        ? () => resolvingCard && dispatch({ type: 'move', id: resolvingCard.id, to: 'core' })
                                        : undefined
                                    }
                                    onDiscard={
                                      resolvingIsRecalled || resolvesThenCore(resolvingCard.card) || resolvingToHand
                                        ? undefined
                                        : () => resolvingCard && dispatch({ type: 'move', id: resolvingCard.id, to: 'discard' })
                                    }
                                    onHand={
                                      resolvingToHand && !resolvingIsRecalled
                                        ? () => resolvingCard && dispatch({ type: 'move', id: resolvingCard.id, to: 'hand' })
                                        : undefined
                                    }
                                    onRemoveFromGame={
                                      (removesItselfFromGame(resolvingCard.card) && !resolvesThenCore(resolvingCard.card)) ||
                                      resolvingIsRecalled
                                        ? () => resolvingCard && dispatch(resolvedRemoveFromGameAction(resolvingCard.id))
                                        : undefined
                                    }
                                    onCancel={() => dispatch({ type: 'cancelResolving' })}
                                    onViewTable={() => setResolvingCollapsed(true)}
                                    step={resolvingStep}
                                  />
                                )}
                                {resolvingCard && (resolvingCollapsed || !!promptKind) && (
                                  <ResolvingMini
                                    instance={resolvingCard}
                                    count={table.resolving.length}
                                    raised={promptKind === 'resolving'}
                                    onOpen={() => setResolvingCollapsed(false)}
                                  />
                                )}
                                {/* #2380, #2464: with the carousel on, the draw step of These Are The Voyages, the download and the
                exchange's table side choose in the carousel's choice mode, over the small card, with no panel; Close and
                Escape collapse it with the picks kept, and a tap on the small card reopens it. */}
                                {promptStep &&
                                  promptInCarousel &&
                                  (promptStep.step === 'draw' || promptStep.step === 'download' || promptStep.step === 'exchange') &&
                                  !resolvingCollapsed && (
                                    <ResolveChoiceCarousel
                                      step={promptStep}
                                      picks={resolveChoice}
                                      hidden={draggingInstance !== null}
                                      escapeActive={!menuShown}
                                      onPicks={setResolveChoice}
                                      onCollapse={() => setResolvingCollapsed(true)}
                                      onCancel={promptKind === 'resolving' ? () => dispatch({ type: 'cancelResolving' }) : undefined}
                                    />
                                  )}
                                {/* The prompt of #1870, in place of the panel for a card that opts in (#2463): Escape collapses it to the
                small card, which a tap opens again with the picks kept. An event's Cancel shows where its panel's does;
                a played card or a trigger has Skip on a "may" stage. */}
                                {promptStep && promptStep.step !== 'download' && !promptInCarousel && !resolvingCollapsed && (
                                  <>
                                    <ResolvePrompt
                                      step={promptStep}
                                      picks={handPromptStep ? handPicks : resolveChoice}
                                      hidden={draggingInstance !== null}
                                      escapeActive={!menuShown}
                                      onCollapse={() => setResolvingCollapsed(true)}
                                      onCancel={
                                        promptKind === 'resolving' && promptStep.step !== 'bottom'
                                          ? () => dispatch({ type: 'cancelResolving' })
                                          : undefined
                                      }
                                      onSkip={
                                        (promptKind === 'played' && pendingPlay?.stage.may) ||
                                        (promptKind === 'trigger' && pendingTrigger?.stage.may)
                                          ? () => dispatch({ type: 'effectSkip' })
                                          : undefined
                                      }
                                      onExchangeHand={confirmExchangeHand}
                                    />
                                    {promptStep.step === 'draw' && promptStep.fixed === undefined && (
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
                                    hidden={draggingInstance !== null}
                                    escapeActive={!menuShown}
                                    onDiscard={(ids) => {
                                      const actions: Extract<TableAction, { type: 'move' }>[] = ids.map((id) => ({
                                        type: 'move',
                                        id,
                                        to: 'discard',
                                      }));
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
                                {playedPanelShows && pendingPlay && (
                                  <ResolvingPanel
                                    charge={panelCharge(1)}
                                    carouselOn={pileCarouselOn}
                                    instance={pendingPlay.instance}
                                    hidden={draggingInstance !== null}
                                    escapeActive={!menuShown}
                                    onViewTable={() => setResolvingCollapsed(true)}
                                    step={playedStep}
                                    played={{
                                      condition: pendingPlay.condition ? playConditionView(pendingPlay.model, pendingPlay.condition) : null,
                                      started: pendingPlay.steps.length > 0,
                                      // A first step that is no "may" (#1808) has no Skip; with no card of the hand to take Done ends it.
                                      endable:
                                        pendingPlay.steps.length > 0 ||
                                        pendingPlay.stage.may ||
                                        handHasNoneFor(pendingPlay.stage.lead, table.hand),
                                      skippable: pendingPlay.stage.may,
                                      onEnd: () => dispatch({ type: 'effectSkip' }),
                                    }}
                                  />
                                )}
                                {pendingPlay && (resolvingCollapsed || promptKind === 'played') && (
                                  <ResolvingMini
                                    instance={pendingPlay.instance}
                                    played
                                    raised={promptKind === 'played'}
                                    onOpen={() => setResolvingCollapsed(false)}
                                  />
                                )}
                                {/* An order (#1866): the pick of its cost first, with Cancel, then the order in progress, with Skip or Done. */}
                                {orderCostPanelShows && choosingOrder && orderCostStep && (
                                  <ResolvingPanel
                                    charge={panelCharge(2)}
                                    carouselOn={pileCarouselOn}
                                    instance={choosingOrder.instance}
                                    hidden={draggingInstance !== null}
                                    escapeActive={!menuShown}
                                    onCancel={() => setOrderChoice(null)}
                                    onViewTable={() => setOrderChoice(null)}
                                    step={orderCostStep}
                                    played={{
                                      condition: null,
                                      started: false,
                                      endable: false,
                                      skippable: false,
                                      onEnd: () => setOrderChoice(null),
                                    }}
                                  />
                                )}
                                {/* A "while facing a dilemma" ability (#1959): the pick of its cost, with Cancel; the use then needs no panel. */}
                                {abilityCostPanelShows && choosingAbilityInstance && abilityCostStep && (
                                  <ResolvingPanel
                                    charge={panelCharge(3)}
                                    carouselOn={pileCarouselOn}
                                    instance={choosingAbilityInstance}
                                    hidden={draggingInstance !== null}
                                    escapeActive={!menuShown}
                                    onCancel={() => setAbilityChoice(null)}
                                    onViewTable={() => setAbilityChoice(null)}
                                    step={abilityCostStep}
                                    played={{
                                      condition: null,
                                      started: false,
                                      endable: false,
                                      skippable: false,
                                      onEnd: () => setAbilityChoice(null),
                                    }}
                                  />
                                )}
                                {/* The examine of the top card of the dilemma stack (#2194): the card, to the player alone, until Done. */}
                                {examinePanelShows && examineStep && examineSource && (
                                  <ResolvingPanel
                                    charge={panelCharge(4)}
                                    carouselOn={pileCarouselOn}
                                    instance={examineSource}
                                    hidden={draggingInstance !== null}
                                    escapeActive={!menuShown}
                                    onViewTable={closeExamine}
                                    step={examineStep}
                                    played={{
                                      condition: null,
                                      started: false,
                                      endable: false,
                                      skippable: false,
                                      onEnd: closeExamine,
                                    }}
                                  />
                                )}
                                {/* A trigger's use that asks for cards first (#2093): the pick of its cost, then of the personnel, with Cancel. */}
                                {triggerCostPanelShows && choosingTrigger?.source && triggerCostStep && (
                                  <ResolvingPanel
                                    charge={panelCharge(5)}
                                    carouselOn={pileCarouselOn}
                                    instance={choosingTrigger.source}
                                    hidden={draggingInstance !== null}
                                    escapeActive={!menuShown}
                                    onCancel={() => setTriggerChoice(null)}
                                    onViewTable={() => setTriggerChoice(null)}
                                    step={triggerCostStep}
                                    played={{
                                      condition: null,
                                      started: false,
                                      endable: false,
                                      skippable: false,
                                      onEnd: () => setTriggerChoice(null),
                                    }}
                                  />
                                )}
                                {/* The pick of the order of an interrupt of several (#2659), dropped on the Play target. */}
                                {orderPickPanelShows && orderPickStep && (
                                  <ResolvingPanel
                                    charge={panelCharge(6)}
                                    carouselOn={pileCarouselOn}
                                    instance={orderPickOrders[0].instance}
                                    hidden={draggingInstance !== null}
                                    escapeActive={!menuShown}
                                    onCancel={() => setOrderPickId(null)}
                                    onViewTable={() => setOrderPickId(null)}
                                    step={orderPickStep}
                                    played={{
                                      condition: null,
                                      started: false,
                                      endable: false,
                                      skippable: false,
                                      onEnd: () => setOrderPickId(null),
                                    }}
                                  />
                                )}
                                {/* The order in progress (#1866), in the panel of a resolving event (#2659). The interrupt it played
                is the resolving card: Resolved → Discard (or → Remove from game) ends the order, as an event's play ends.
                A card in play stays where it is, so its button reads Resolved. Cancel shows before the first step and
                takes back the use, its cost and the play of the interrupt. */}
                                {orderPanelShows && pendingOrder && (
                                  <ResolvingPanel
                                    charge={panelCharge(7)}
                                    carouselOn={pileCarouselOn}
                                    instance={pendingOrder.instance}
                                    count={orderResolving ? table.resolving.length : 1}
                                    hidden={draggingInstance !== null}
                                    escapeActive={!menuShown}
                                    onViewTable={() => setResolvingCollapsed(true)}
                                    onCancel={orderCancellable(game) ? () => dispatch({ type: 'cancelOrder' }) : undefined}
                                    step={orderStep}
                                    {...(orderResolving
                                      ? {
                                          condition: orderCondition,
                                          ...(pendingOrder.model.removeFromGame
                                            ? { onRemoveFromGame: () => dispatch({ type: 'effectSkip' }) }
                                            : pendingOrder.model.toDeckBottom
                                              ? { onDeckBottom: () => dispatch({ type: 'effectSkip' }) }
                                              : { onDiscard: () => dispatch({ type: 'effectSkip' }) }),
                                        }
                                      : {
                                          played: {
                                            condition: orderCondition,
                                            started: pendingOrder.steps.length > 0,
                                            endable: true,
                                            skippable: true,
                                            endLabel: 'Resolved',
                                            onEnd: () => dispatch({ type: 'effectSkip' }),
                                          },
                                        })}
                                  />
                                )}
                                {pendingOrder && resolvingCollapsed && (
                                  <ResolvingMini
                                    instance={pendingOrder.instance}
                                    played={!orderResolving}
                                    count={orderResolving ? table.resolving.length : 1}
                                    onOpen={() => setResolvingCollapsed(false)}
                                  />
                                )}
                                {/* A trigger taken (#1904): its source card and the step, with Skip or Done. */}
                                {/* An interrupt the trigger played (#2595) shows as a resolving event's (#2659), with Resolved → Discard. */}
                                {triggerPanelShows && pendingTrigger?.instance && (
                                  <ResolvingPanel
                                    charge={panelCharge(8)}
                                    carouselOn={pileCarouselOn}
                                    instance={pendingTrigger.instance}
                                    count={triggerResolving ? table.resolving.length : 1}
                                    hidden={draggingInstance !== null}
                                    escapeActive={!menuShown}
                                    onViewTable={() => setResolvingCollapsed(true)}
                                    step={triggerStep}
                                    {...(triggerResolving
                                      ? triggerEndable
                                        ? pendingTrigger.row.removeFromGame
                                          ? { onRemoveFromGame: () => dispatch({ type: 'effectSkip' }) }
                                          : { onDiscard: () => dispatch({ type: 'effectSkip' }) }
                                        : {}
                                      : {
                                          played: {
                                            condition: null,
                                            started: pendingTrigger.steps.length > 0,
                                            endable: triggerEndable,
                                            skippable: pendingTrigger.stage.may,
                                            onEnd: () => dispatch({ type: 'effectSkip' }),
                                          },
                                        })}
                                  />
                                )}
                                {pendingTrigger?.instance && (resolvingCollapsed || promptKind === 'trigger') && (
                                  <ResolvingMini
                                    instance={pendingTrigger.instance}
                                    played={!triggerResolving}
                                    count={triggerResolving ? table.resolving.length : 1}
                                    raised={promptKind === 'trigger'}
                                    onOpen={() => setResolvingCollapsed(false)}
                                  />
                                )}
                                {/* The trigger offers of the last action (#1904), a stack of card images above the dilemma pile (#3137). */}
                                <TriggerOffers
                                  offers={windowOffers}
                                  playing={(table.heldPlay?.moves ?? []).map((m) => pickName(m.id))}
                                  waiting={triggerOffers.length - (triggerWindow?.offers.length ?? 0)}
                                  passable={!!triggerWindow?.pass.length}
                                  onPass={() => dispatch({ type: 'passTriggers' })}
                                  hidden={draggingInstance !== null}
                                  escapeActive={!menuShown}
                                  onUse={takeTrigger}
                                  onSkip={(offer) => dispatch({ type: 'skipTrigger', target: offer.target })}
                                />
                                {/* The revealed dilemma's own reveal offer (#3309), after the trigger offers of its reveal. */}
                                {revealOffer && !windowOffers.length && (
                                  <RevealEventsOffer
                                    key={revealOffer.dilemmaId}
                                    dilemma={findInstanceAnywhere(table, revealOffer.dilemmaId)!.instance}
                                    events={revealOffer.events}
                                    hidden={draggingInstance !== null}
                                    escapeActive={!menuShown}
                                    onDestroy={(ids) => dispatch({ type: 'destroyRevealEvents', ids })}
                                  />
                                )}
                              </MissionSpendProvider>
                            </NamedCardProvider>
                          </HandPlayableProvider>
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
                  <CardImage
                    row={draggingShowsBack ? null : draggingInstance.card}
                    src={draggingShowsBack ? '/cardimages/cardback.jpg' : cardImageUrl(draggingInstance.card)}
                    width={120}
                    height={167}
                    alt={draggingShowsBack ? 'Face-down card' : cardDisplayName(draggingInstance.card)}
                    className="rounded-md shadow-md w-14 h-auto"
                    style={PILE_CARD_BORDER_STYLE}
                  />
                  {/* #3235: a no entry sign when a hand card of the drag cannot be played now. The drop still lands. */}
                  {dragNotPlayable([draggingInstance.id, ...draggingIds], handPlayable) && <DragNotPlayableSign />}
                  {/* Shows how many cards this drag carries (#677), for a multi-select drag. */}
                  {draggingGroup.length > 1 && <CountBadge count={draggingGroup.length} />}
                  {/* #1839: the expected cost of a drop here that plays. */}
                  {dragCost && <DragCostBadge cost={dragCost.cost} sources={dragCost.sources} counters={currentCounters} />}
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
