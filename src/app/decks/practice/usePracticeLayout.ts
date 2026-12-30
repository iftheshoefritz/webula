import { useState, useRef } from 'react';
import { useSafeAreaInsets } from '../../../hooks/useSafeAreaInsets';
import {
  useTableScale,
  useMissionScale,
  computeBottomRowScale,
  useShipRowCount,
  useAttemptLayout,
  DESKTOP_RESERVED_SHIP_ROWS,
  TOUCH_RESERVED_SHIP_ROWS,
} from './tableScale';
import { useFullscreen } from './useFullscreen';
import { useToolbarScrollRoom } from './toolbarScrollRoom';
import { useFinePointer } from '../../../hooks/useFinePointer';
import { viewerCardSize } from './viewerCardSize';
import { usePanelBottomInset } from './panelBottomInset';
import { useElementWidth, useElementHeight, flatRowWidths } from './flatRowWidths';
import { controlsColumnTop } from './TurnScoreColumn';
import { shipRowLineHeight, SHIP_ROW_GAP, shipsPerRow, missionColumnHeight } from './MissionRow';
import { attemptViewKey } from './attempt';
import { CardInstance, TableState } from './tableReducer';
import type { Dispatch, SetStateAction } from 'react';

// The height of a mission column with the ship rows `useMissionScale` reserves, on a desktop (#992)
// and on a touch screen. Defined once at module level, so the hook's effect does not run again on
// every render.
const desktopMissionColumnHeight = (scale: number): number => missionColumnHeight(scale, true, DESKTOP_RESERVED_SHIP_ROWS);
const touchMissionColumnHeight = (scale: number): number => missionColumnHeight(scale, false, TOUCH_RESERVED_SHIP_ROWS);

// The layout and the scale of the practice table (#2225): the safe-area insets, the table scale, the mission scale,
// the bottom row's scale, the widths of the core and the brig, the ship rows, and the attempt view with View full
// table. It holds page state and measures the page; it holds no game rule.
export interface PracticeLayoutArgs {
  table: TableState;
  openHand: 'hand' | 'dilemmaHand' | null;
  setOpenHand: Dispatch<SetStateAction<'hand' | 'dilemmaHand' | null>>;
  setDismissedBotLabels: Dispatch<SetStateAction<ReadonlySet<string>>>;
  // The setting "Lean in on a mission" (#2246): with it on, the attempt shows on the leaned table (#2247)
  // instead of the flat attempt layout.
  leanInOn: boolean;
}

export function usePracticeLayout({ table, openHand, setOpenHand, setDismissedBotLabels, leanInOn }: PracticeLayoutArgs) {
  const { missions, core, brig } = table;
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
  // layout share it, so the full table does not resize the row.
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
    finePointer,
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
  // The full table during an attempt. Page state, not part of the save: the attempt the player chose the full table
  // for, by its identity (#1189), so a change of phase or a draw keeps the full table, and a new
  // attempt, a restored game, or a reload opens in the attempt layout.
  const attemptKey = attemptViewKey(table.attempt);
  const [fullTableFor, setFullTableFor] = useState<string | null>(null);
  // The choice is cleared when the attempt ends, so a new attempt at the same mission and ship opens
  // in the attempt layout. Adjusted during render on the change of `attemptKey`.
  const [prevAttemptKey, setPrevAttemptKey] = useState(attemptKey);
  if (attemptKey !== prevAttemptKey) {
    setPrevAttemptKey(attemptKey);
    if (!attemptKey) setFullTableFor(null);
    setDismissedBotLabels(new Set());
  }
  // The attempt view shows in one of two modes (#2247): the flat attempt layout with the lean setting
  // off (`attemptLayoutShows`), or the leaned table with it on (`attemptLeaned`), where the table stays
  // mounted and the camera leans in on the attempted mission. The flat layout alone has the row of the
  // attempting personnel, its sizes, the parked mode and the full-table hold.
  const attemptViewShows = attemptKey !== null && fullTableFor !== attemptKey;
  const attemptLayoutShows = attemptViewShows && !leanInOn;
  const attemptLeaned = attemptViewShows && leanInOn;
  // Issue #1342: a drag from the row of the attempting personnel that holds over the eye button
  // switches to the full table mid-drag. The attempt layout then stays mounted, parked, until that
  // drag ends: hidden, with only the row, so the node the press started on stays in the document
  // (WebKit sends a touch's events to it, as `CardHand` explains) and no droppable mounts twice.
  const [parkedFor, setParkedFor] = useState<string | null>(null);
  const attemptLayoutParked = !attemptViewShows && parkedFor !== null && parkedFor === attemptKey;
  const viewFullTableTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The dilemma hand shows only in the dilemma choice of the attempt view, flat or leaned (#1223, #2247):
  // the full table has no dilemma hand and no tap to draw a dilemma.
  const dilemmaHandShows = attemptViewShows && table.attempt?.phase === 'choose';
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
    table.attempt ? (missions[table.attempt.missionIndex]?.ships.length ?? 0) : 0,
    attemptPersonnelCards ? { count: attemptPersonnelCards.length, space: table.attempt?.shipId !== undefined } : undefined,
    (table.attempt ? (missions[table.attempt.missionIndex]?.mission?.placedOn?.length ?? 0) : 0) > 0,
    desktopMissionColumnHeight,
    touchMissionColumnHeight,
    safeAreaSides,
  );
  // The panels (`usePracticePanels.ts`).

  return {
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
  };
}
