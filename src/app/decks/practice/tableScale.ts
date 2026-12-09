'use client';

// Issue #717: when the player scrolls up on this page, the browser's own toolbar hides and the
// game layer (`page.tsx`'s `gameLayer` ref, `fixed inset-0`) grows to fill the extra visible
// height. Before this issue, only the enlarged card preview (`CardPreview.tsx`) used that extra
// room; the mission cards, the ship cards, the under-mission pile stack, and every card-list-panel
// card grid stayed at a fixed pixel size, leaving the freed-up space blank.
//
// `useTableScale` turns the game layer's own live size into a single number, 1 at the baseline
// size those fixed pixel constants were tuned against, and larger once there's more room than
// that. Every constant this issue grows (`TableCard.tsx`'s `TABLE_CARD_WIDTH`/
// `TABLE_CARD_ART_HEIGHT`, `MissionRow.tsx`'s ship-row sizes, `CardListPanel.tsx`'s card grid) is
// multiplied by this same scale, so they all grow in proportion to each other. The viewers (a pile
// panel and the open fan) draw their cards at `VIEWER_CARD_SCALE` times that (#802, `viewerCardSize.ts`).
//
// A `ResizeObserver` on the game layer, the same pattern `CardSearchClient.tsx` already uses for
// a live element size, catches a toolbar hide/show; neither a `matchMedia` query nor a one-off
// `window.innerHeight` read fires for that.

import { useEffect, useState } from 'react';
import { MISSION_SLOTS } from './tableReducer';
import { TABLE_CARD_ART_HEIGHT, TABLE_CARD_WIDTH, fullCardHeight } from './TableCard';
import {
  MISSION_COLUMN_GAP,
  SHIP_ROW_GAP,
  badgeStripHeight,
  missionCardHeight,
  shipCardWidth,
  shipRowLineHeight,
  shipRowWidth,
  shipsPerRow,
  underMissionStackRoom,
} from './MissionRow';
import { viewerCardSize } from './viewerCardSize';
import { PILE_CARD_HEIGHT } from './flatRowWidths';

// The 568x320 viewport the fixed pixel card sizes below were tuned against (see
// `MissionRow.tsx`'s `BADGE_STRIP_HEIGHT_BASE` comment) — scale 1 at this height, larger once the
// game layer measures taller than it.
const BASELINE_HEIGHT = 320; // px

// The smallest screen the practice table supports: an iPhone SE (2nd generation) in landscape.
// It was the first-generation iPhone SE, 568x320, the baseline above, until the cards needed
// more room. The baseline stays at 320 px so every card keeps its size: at the minimum screen the
// table draws at a scale of about 1.17, and a size that must fit the minimum screen is checked at
// that scale, not at 1.
export const MIN_SCREEN = { width: 667, height: 375 } as const; // CSS px

// The space around the five mission columns that stays fixed regardless of scale: `page.tsx`'s
// own `p-4` padding on both sides of the game layer's content (32px), and `MissionRow.tsx`'s own
// `gap-2` between the five columns (8px, four gaps).
const CONTENT_PADDING = 32; // px, both sides combined
const MISSION_ROW_GAP = 8; // px

// Pure function, so the scale math can be tested with plain numbers rather than a real
// `ResizeObserver` (jsdom has none; `jest.setup.ts` stubs it out as a no-op).
//
// The scale is bounded by height (how much taller than the baseline the game layer measures) and
// by width (the five mission columns, at that scale, must still fit the available width) — the
// smaller of the two wins, since the freed-up space this issue targets is vertical, not
// horizontal: a wide-but-short viewport must not grow past what its width allows just because
// its height ratio alone would allow more. The result never drops below 1: a shorter-than-
// baseline game layer (the toolbar showing) keeps today's fixed sizes rather than shrinking them
// further.
// Issue #630: the dilemma stack sits in a reserved column to the right of the five mission
// columns, so the width budget reserves one more column and one more gap for it — 6 columns and
// 5 gaps, not 5 and 4.
// Issue #1383: the height is the safe height, the game layer's minus the bottom safe-area inset,
// since the bottom row rises by that inset. At an inset of 0 the scale is as before.
// Issue #1384: the width is the safe width too, the game layer's minus `insetSides`, the left and
// the right safe-area insets together, since the content column pads itself by them.
export function computeTableScale(gameLayerWidth: number, gameLayerHeight: number, insetBottom = 0, insetSides = 0): number {
  const heightScale = (gameLayerHeight - insetBottom) / BASELINE_HEIGHT;
  const availableWidth = gameLayerWidth - insetSides - CONTENT_PADDING - MISSION_ROW_GAP * MISSION_SLOTS;
  const widthScale = availableWidth / (TABLE_CARD_WIDTH * (MISSION_SLOTS + 1));
  return Math.max(1, Math.min(heightScale, widthScale));
}

export function useTableScale(gameLayer: HTMLElement | null, insetBottom = 0, insetSides = 0): number {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (!gameLayer) return;
    const measure = () =>
      setScale(computeTableScale(gameLayer.clientWidth, gameLayer.clientHeight, insetBottom, insetSides));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(gameLayer);
    return () => observer.disconnect();
  }, [gameLayer, insetBottom, insetSides]);

  return scale;
}

// Issue #930: a mission's ship row packs every ship into one row, and a third ship overlaps the
// others (#713). When the table has spare height, the ship row takes a second row of ships, and a
// third, instead of overlapping more. The spare height is the gap the player sees between the
// mission rows and the bottom row once the browser's toolbar hides: `useShipRowCount` measures it,
// rather than deriving it from the table scale.
//
// One more row costs one ship card's art height (`MissionRow.tsx`'s scaled
// `SMALL_CARD_ART_HEIGHT`) plus the gap between two rows, so the count is 1 plus as many of those
// as fit the free height, capped at `MAX_SHIP_ROWS`. Pure, the same as `computeTableScale`, so
// plain numbers can test it. A negative free height (the table already overflows) keeps 1 row.
export const MAX_SHIP_ROWS = 3;

export function computeShipRowCount(freeHeight: number, rowHeight: number, rowGap: number): number {
  const extraRows = Math.floor(freeHeight / (rowHeight + rowGap));
  return Math.max(1, Math.min(MAX_SHIP_ROWS, 1 + extraRows));
}

// Measures the free height, from the bottom of the mission rows to the top of the bottom row, with
// a `ResizeObserver`, the same pattern `usePanelBottomInset` (`panelBottomInset.ts`) uses. The
// extra rows the tallest ship row already shows (its `maxShips` at `perRow` a row) take up part of
// that gap, so their height is added back: the free height is the gap a single row would leave,
// and the count does not flip back and forth as the rows it grants fill the gap. Before both
// elements are mounted, and in jsdom, which has no layout, it returns 1.
export function useShipRowCount(
  missionRows: HTMLElement | null,
  bottomRow: HTMLElement | null,
  rowHeight: number,
  rowGap: number,
  maxShips: number,
  perRow: number,
): number {
  const [rows, setRows] = useState(1);
  const usedRows = Math.max(1, Math.min(rows, Math.ceil(maxShips / perRow)));

  useEffect(() => {
    if (!missionRows || !bottomRow) return;
    const measure = () => {
      const gap = bottomRow.getBoundingClientRect().top - missionRows.getBoundingClientRect().bottom;
      const freeHeight = gap + (usedRows - 1) * (rowHeight + rowGap);
      setRows(computeShipRowCount(freeHeight, rowHeight, rowGap));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(missionRows);
    observer.observe(bottomRow);
    if (missionRows.parentElement) observer.observe(missionRows.parentElement);
    return () => observer.disconnect();
  }, [missionRows, bottomRow, rowHeight, rowGap, usedRows]);

  return rows;
}

// Issue #992: on a desktop (`useFinePointer`, #946) the mission and ship cards show the whole card
// (`MissionRow.tsx`), and when the table has a large gap above the bottom row they grow past the
// table scale too. `computeDesktopTableScale` returns the scale `MissionRow` draws at: the largest
// one at which a mission column with `DESKTOP_RESERVED_SHIP_ROWS` rows of ships fits the height
// above the bottom row, and at which the five mission columns fit the width. The dilemma stack
// lives only in the attempt layout (#1170), so the mission row gives it no width. It is never below 1. The ship rows past the reserved ones still come from
// `useShipRowCount`, which measures the gap that is left.
export const DESKTOP_RESERVED_SHIP_ROWS = 2;

// Issue #1060: a completed mission turns 90°, and on a desktop the turned card is as wide as the
// whole card is tall. Every desktop mission slot reserves that width, `fullCardHeight` of the card
// width, all the time, so completing a mission moves nothing. The width budget divides by the
// wider slot, not by `TABLE_CARD_WIDTH`, so a width-bound desktop draws its missions smaller than a
// slot of the card's own width would. A desktop too narrow for the wider slots at scale 1 gets the
// slot width that fits, `desktopMissionSlotBudget`, down to the card width (`missionSlotWidth`,
// `MissionRow.tsx`), and the turned card shrinks to fit it.
// The row has a gap between each two of the five slots, and none after the last. `insetSides` is
// the left and the right safe-area insets together (#1384). `sideReserve` is the width the row keeps
// free past the content padding: `DESKTOP_FULL_TABLE_RESERVE` on the full table, where the turn and
// score column sits left of the row (#1451), and 0 in the attempt layout, which has no column.
export function desktopMissionSlotBudget(gameLayerWidth: number, insetSides = 0, sideReserve = 0): number {
  const availableWidth =
    gameLayerWidth - insetSides - CONTENT_PADDING - sideReserve - MISSION_ROW_GAP * (MISSION_SLOTS - 1);
  return availableWidth / MISSION_SLOTS;
}

export function computeDesktopTableScale(
  gameLayerWidth: number,
  availableHeight: number,
  columnHeight: (scale: number) => number,
  insetSides = 0,
  sideReserve = 0,
): number {
  const widthScale =
    desktopMissionSlotBudget(gameLayerWidth, insetSides, sideReserve) / fullCardHeight(TABLE_CARD_WIDTH);
  return fitColumnScale(widthScale, availableHeight, columnHeight);
}

// The touch layout grows its missions and ships the same way, now that the minimum screen,
// 667x375, leaves a gap above the bottom row at the table scale (`MIN_SCREEN`). A touch mission
// slot is the card's own width, the art crop, so the width budget is five card widths and the four
// gaps between them (#1170). The result never drops below the table
// scale: the gap only ever makes the missions and the ships larger than the rest of the table.
export const TOUCH_RESERVED_SHIP_ROWS = 2;
// The game menu and fullscreen buttons sit in the top left corner, over the table (`left-2`, 24 px
// wide, so they end 32 px in). The mission row is centred, so a row that keeps its left edge 4 px
// clear of them leaves this much more than the content padding free on each side. Both the buttons
// and the content padding move in by the safe-area inset of their side (#1384), so the gutter is
// measured from the content edge and stays a constant.
export const MENU_BUTTON_GUTTER = 20; // px, each side
// Issue #1337: on the full touch table the turn and score controls sit in a column left of the
// mission row, below the corner buttons. The row reserves this much past the content padding on its
// left, in place of `MENU_BUTTON_GUTTER`, and keeps the gutter on its right, so it is offset right of
// centre. At the minimum screen the width bound is then still a 105 px mission, the size the
// height-bound row drew at before the counters left the bottom row. A desktop shows the same column
// on its full table and keeps the same two reserves (#1451), `DESKTOP_FULL_TABLE_RESERVE`.
export const TOUCH_CONTROLS_COLUMN = 56; // px
export const DESKTOP_FULL_TABLE_RESERVE = TOUCH_CONTROLS_COLUMN + MENU_BUTTON_GUTTER; // px

// `leftReserve` is the space kept left of the row past the content padding: `MENU_BUTTON_GUTTER`, or
// `TOUCH_CONTROLS_COLUMN` on the full touch table. `insetSides` is the left and the right safe-area
// insets together (#1384): the content padding, and so both reserves, move in by them.
export function computeTouchMissionScale(
  gameLayerWidth: number,
  availableHeight: number,
  columnHeight: (scale: number) => number,
  tableScale: number,
  leftReserve: number = MENU_BUTTON_GUTTER,
  insetSides = 0,
): number {
  const widthScale = touchMissionWidthScale(gameLayerWidth, leftReserve, insetSides);
  return Math.max(tableScale, fitColumnScale(widthScale, availableHeight, columnHeight));
}

// The scale at which the five touch mission slots, art crops, fill the width.
function touchMissionWidthScale(gameLayerWidth: number, leftReserve: number, insetSides: number): number {
  const availableWidth =
    gameLayerWidth -
    insetSides -
    CONTENT_PADDING -
    leftReserve -
    MENU_BUTTON_GUTTER -
    MISSION_ROW_GAP * (MISSION_SLOTS - 1);
  return availableWidth / MISSION_SLOTS / TABLE_CARD_WIDTH;
}

// Issue #1465: on a large screen the bottom row (the discard, the draw deck, the hands, the core,
// the brig and the dilemma pile) draws its cards larger, by one bottom-row scale, from 1 up to
// `BOTTOM_ROW_SCALE_CAP`, a pile card of at most 98x140 px. The size of the screen decides it, not
// the pointer, so a large touch screen grows too:
// - the ramp, half the table scale, starts the growth at a table 640 px tall, so no phone grows,
//   and the minimum screen, at a table scale of about 1.17, stays at 1;
// - the guard keeps the row out of the height the missions need: the row grows only as far as the
//   mission column, at the scale the width of the mission row allows, still fits above it. Where the
//   missions are bound by the height, a short and very wide screen, the row stays at 1.
// The guard reads no measure of the row or of the missions: `useMissionScale` sizes the missions
// from the row's measured height, so a row sized from the missions' measure would feed back.
// The height is the game layer's less the content padding and the top and bottom safe-area insets,
// as the content column pads itself by them; `insetSides` is the left and the right insets together.
export const BOTTOM_ROW_SCALE_CAP = 1.75;

export function computeBottomRowScale({
  gameLayerWidth,
  gameLayerHeight,
  tableScale,
  desktop,
  columnHeight,
  insetTop = 0,
  insetBottom = 0,
  insetSides = 0,
}: {
  gameLayerWidth: number;
  gameLayerHeight: number;
  tableScale: number;
  desktop: boolean;
  // `missionColumnHeight` with the ship rows `useMissionScale` reserves on that device.
  columnHeight: (scale: number) => number;
  insetTop?: number;
  insetBottom?: number;
  insetSides?: number;
}): number {
  const missionScale = desktop
    ? Math.max(
        1,
        desktopMissionSlotBudget(gameLayerWidth, insetSides, DESKTOP_FULL_TABLE_RESERVE) /
          fullCardHeight(TABLE_CARD_WIDTH),
      )
    : Math.max(tableScale, touchMissionWidthScale(gameLayerWidth, TOUCH_CONTROLS_COLUMN, insetSides));
  const room = gameLayerHeight - insetTop - insetBottom - CONTENT_PADDING - columnHeight(missionScale);
  const guard = room / PILE_CARD_HEIGHT;
  return Math.max(1, Math.min(BOTTOM_ROW_SCALE_CAP, tableScale / 2, guard));
}

// The largest scale, up to `widthScale`, at which `columnHeight` fits `availableHeight`, and never
// below 1.
export function fitColumnScale(
  widthScale: number,
  availableHeight: number,
  columnHeight: (scale: number) => number,
): number {
  if (widthScale <= 1 || columnHeight(1) >= availableHeight) return 1;
  // The column height only grows with the scale, so a bisection finds the largest scale that fits.
  let low = 1;
  let high = widthScale;
  if (columnHeight(high) <= availableHeight) return high;
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2;
    if (columnHeight(mid) <= availableHeight) low = mid;
    else high = mid;
  }
  return low;
}

// Measures the height above the bottom row, from the top of the mission rows to the top of the
// bottom row, the same elements `useShipRowCount` measures. It reads the bottom row's own height
// rather than its top, so a mission row taller than the table does not push the bottom row down
// and feed back into the measure. Returns the scale the missions and the ships draw at: the desktop
// scale (#992) on a desktop, the touch mission scale on a touch screen, and `scale` before the
// elements mount.
export function useMissionScale(
  desktop: boolean,
  scale: number,
  gameLayer: HTMLElement | null,
  missionRows: HTMLElement | null,
  bottomRow: HTMLElement | null,
  desktopColumnHeight: (scale: number) => number,
  touchColumnHeight: (scale: number) => number,
  // The left and the right safe-area insets together (#1384).
  insetSides = 0,
): number {
  // The measure, with the elements it was measured for: when an element unmounts and a new one
  // mounts, the first render uses `scale` and not the measure of the old elements.
  const [measured, setMeasured] = useState<{ value: number; elements: readonly HTMLElement[] } | null>(null);

  useEffect(() => {
    if (!gameLayer || !missionRows || !bottomRow) return;
    const elements = [gameLayer, missionRows, bottomRow];
    const measure = () => {
      const content = missionRows.parentElement ?? gameLayer;
      const paddingBottom = parseFloat(getComputedStyle(content).paddingBottom) || 0;
      const availableHeight =
        gameLayer.getBoundingClientRect().bottom -
        paddingBottom -
        bottomRow.getBoundingClientRect().height -
        missionRows.getBoundingClientRect().top;
      setMeasured({
        value: desktop
          ? computeDesktopTableScale(
              gameLayer.clientWidth,
              availableHeight,
              desktopColumnHeight,
              insetSides,
              DESKTOP_FULL_TABLE_RESERVE,
            )
          : computeTouchMissionScale(
              gameLayer.clientWidth,
              availableHeight,
              touchColumnHeight,
              scale,
              TOUCH_CONTROLS_COLUMN,
              insetSides,
            ),
        elements,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(gameLayer);
    observer.observe(bottomRow);
    return () => observer.disconnect();
  }, [desktop, scale, gameLayer, missionRows, bottomRow, desktopColumnHeight, touchColumnHeight, insetSides]);

  return measured && measuredFor(measured.elements, [gameLayer, missionRows, bottomRow]) ? measured.value : scale;
}

// True when a measure taken for `measured` still belongs to the `current` elements, all mounted.
function measuredFor(measured: readonly HTMLElement[], current: readonly (HTMLElement | null)[]): boolean {
  return measured.length === current.length && current.every((element, i) => element !== null && element === measured[i]);
}

// Issue #1164: the attempt layout. While an attempt is in progress the table shows, in place of the
// mission row, a strip across the top and, below it, the attempted mission, the ships and the away
// team at it, and the dilemma stack, left to right, above the bottom row.
//
// The strip is as tall as the game menu and fullscreen buttons reach below the content padding
// (`top-2`, two 24 px buttons and a 4 px gap, so they end 60 px down, 44 px below the 16 px padding),
// so the body below it is clear of them, and its contents start right of `MENU_BUTTON_GUTTER`.
export const ATTEMPT_STRIP_HEIGHT = 44; // px
export const ATTEMPT_STRIP_GUTTER = MENU_BUTTON_GUTTER;
// The gap between the strip and the body, and between the body's three columns (Tailwind's `gap-2`).
export const ATTEMPT_GAP = 8; // px

export interface AttemptLayoutSizes {
  // The scale of the mission card, drawn whole, and of its badge strip.
  missionScale: number;
  // The scale of the ships, and the rows they fill.
  shipScale: number;
  shipRows: number;
  // The width of the middle column: the away team row, and the ships. At a space mission it is the
  // ships column, the gap and the crew row (#1177). It takes all the width the mission and the stack
  // leave (#1365).
  shipsWidth: number;
  // The width of the ship rows: the whole middle column, or, at a space mission, its widest row of
  // ships, with the crew row beside it (#1165, #1177, #1365).
  shipRowsWidth: number;
  // The area of the attempting personnel (#1165, #1205, #1218): the width of one crop, the crops of a
  // row, the rows it shows at least in part (the rest scroll), and its width and height.
  personnelCardWidth: number;
  personnelColumns: number;
  personnelVisibleRows: number;
  personnelWidth: number;
  personnelHeight: number;
  // The line of the area's buttons sits in the band above the body, so the area's top is level
  // with the mission card's (#1376), or, false, above the area, in its column.
  personnelButtonsInBand: boolean;
  // The column of the cards placed on the mission (#1180), right of the mission card, or 0 with
  // nothing placed on it.
  placedOnWidth: number;
  // The dilemma stack of the facing phase (#1208, #1218): the zone's width, one whole card and the
  // slivers of the cards behind it (`attemptFacingStackSize`), its height, and the card's width.
  stackWidth: number;
  stackHeight: number;
  stackCardWidth: number;
  // The height every column of the body fits, in both phases (#1203): `attemptColumnHeight`.
  columnHeight: number;
}

// Issue #1180: in the attempt layout the cards placed on the attempted mission show in a column to
// the right of the mission card, as tall as the card: the dilemmas in a block above, the events in
// a block below, each card as the art crop of a table card as wide as the column. It is as wide as
// a ship at the floor scale, and takes its width from the middle column's slack first.
export const ATTEMPT_PLACED_ON_BLOCK_GAP = 4; // px, between the two blocks
export const attemptPlacedOnWidth = (floor: number): number => shipCardWidth(floor);

export interface AttemptPlacedOnBlock {
  // The block's height, the height of one art crop, and the step from one card's top to the next.
  height: number;
  cardHeight: number;
  step: number;
}

// The blocks of the column, `height` tall with cards `cardWidth` wide: a group with cards gets the
// whole height when the other has none, and half of it, less half the gap, when both have cards.
// Every card shows, in `placedOn` order, overlapped to fit: the step never exceeds a card's height.
export function attemptPlacedOnBlocks(
  dilemmaCount: number,
  eventCount: number,
  height: number,
  cardWidth: number,
): { dilemmas: AttemptPlacedOnBlock | null; events: AttemptPlacedOnBlock | null } {
  const both = dilemmaCount > 0 && eventCount > 0;
  const blockHeight = Math.max(1, Math.floor(both ? (height - ATTEMPT_PLACED_ON_BLOCK_GAP) / 2 : height));
  const block = (count: number): AttemptPlacedOnBlock | null => {
    if (count === 0) return null;
    const cardHeight = Math.max(1, Math.min(blockHeight, Math.round((cardWidth * TABLE_CARD_ART_HEIGHT) / TABLE_CARD_WIDTH)));
    const step = count > 1 ? Math.min(cardHeight, Math.floor((blockHeight - cardHeight) / (count - 1))) : 0;
    return { height: blockHeight, cardHeight, step };
  };
  return { dilemmas: block(dilemmaCount), events: block(eventCount) };
}

// Issue #1165: the attempting personnel show in the middle column, the away team at a planet
// mission in place of the away team badge, and the crew of the attempting ship beside the ships at
// a space mission. Issue #1205: each card is the art crop of a table card, the personnel format of
// #1176, side by side with no overlap, in as many rows as the cards need, and the rows past the
// height scroll.
//
// Issue #1218: each card is as wide as a card of the crew panel on the full table
// (`viewerCardSize`), drawn as the art crop on a desktop too, with the 8 px gap of the panel's grid.
// It fills the height it has, not only whole rows, and when the cards do not all fit it shows at
// least a quarter of a card of the second row, so the player sees that it scrolls. The cards shrink
// below the crew panel's width only for that peek, or where the width runs out.
//
// Issue #1365: the area takes all the width the mission, the ships and the stack leave, even with
// fewer cards, so it does not jump when one joins or leaves, and a row holds as many cards as fit
// it, never fewer than `ATTEMPT_PERSONNEL_COLUMNS`. The mission's scale still keeps room for 3.
export const ATTEMPT_PERSONNEL_COLUMNS = 3;
export const ATTEMPT_PERSONNEL_GAP = 8; // px, the crew panel's `gap-2`
// The part of a card of the second row the area shows at least, when the cards do not all fit.
export const ATTEMPT_PERSONNEL_PEEK = 0.25;
// The area keeps no column for a scrollbar (#1544): it hides its native scrollbar, and the page
// draws its thumb over the right edge of the cards (`ScrollIndicator.tsx`), so the area keeps its
// width when it starts to scroll.
// The width the facing stack keeps right of its top card for the slivers of the cards behind it,
// and the most the stack may be, as a multiple of its top card's width (#1218).
export const ATTEMPT_STACK_SLIVER_ROOM = 12; // px
export const ATTEMPT_STACK_MAX_WIDTH_FACTOR = 1.2;
// The line of the row's Stop, Unstop, Stop all, Shuffle and Move to… buttons (#1218). It sits in
// the band above the facing body, its top level with the top of the band, the top of a full stack
// of slivers above the mission (#1543), so the first row of cards is level with the mission and the
// stack (#1376); where that band is shorter than the line, it sits above the cards instead
// (`attemptPersonnelButtonsInBand`).
export const ATTEMPT_PERSONNEL_BUTTONS_HEIGHT = 18; // px

// The band above the attempt body, in both phases: the room for the slivers of the dilemmas under
// the attempted mission. On touch that is the full stack of slivers, `underMissionStackRoom`, 20 px
// at scale 1 and 24 px at the minimum screen. On a desktop the slivers are half as tall (#1504), and
// the band is never shorter than the line of the personnel row's buttons, so the line keeps its
// place in it: 18 px at scale 1, where the halved stack is 10. The line's top is the band's top
// (#1543), and any band height past the line is empty space between the line and the cards.
export const attemptBandHeight = (missionScale: number, desktop = false): number =>
  desktop
    ? Math.max(ATTEMPT_PERSONNEL_BUTTONS_HEIGHT, underMissionStackRoom(missionScale, true, true))
    : underMissionStackRoom(missionScale, true);

// Whether the line of the row's buttons fits the band above the facing body at `missionScale`
// (#1376), `attemptBandHeight`: always on a desktop, and on touch from scale 1 up.
export const attemptPersonnelButtonsInBand = (missionScale: number, desktop = false): boolean =>
  attemptBandHeight(missionScale, desktop) >= ATTEMPT_PERSONNEL_BUTTONS_HEIGHT;

export interface AttemptPersonnel {
  // The cards of the away team or of the crew, the equipment too.
  count: number;
  // An attempt at a space mission, with a ship: the row is the crew, beside the ships.
  space: boolean;
}

// The height of the art crop of a table card `cardWidth` wide.
export const attemptPersonnelCropHeight = (cardWidth: number): number =>
  Math.round((cardWidth * TABLE_CARD_ART_HEIGHT) / TABLE_CARD_WIDTH);

// The height of `rows` whole rows of crops `cardWidth` wide.
export const attemptPersonnelHeight = (cardWidth: number, rows: number): number =>
  Math.max(0, rows * attemptPersonnelCropHeight(cardWidth) + (rows - 1) * ATTEMPT_PERSONNEL_GAP);

// The width of an area of `columns` crops `cardWidth` wide and their gaps.
export const attemptPersonnelWidth = (cardWidth: number, columns = ATTEMPT_PERSONNEL_COLUMNS): number =>
  columns * cardWidth + (columns - 1) * ATTEMPT_PERSONNEL_GAP;

// The crops `cardWidth` wide a row of an area `room` px across holds, never fewer than 3 (#1365).
export const attemptPersonnelColumnsFit = (room: number, cardWidth: number): number =>
  Math.max(
    ATTEMPT_PERSONNEL_COLUMNS,
    Math.floor((room + ATTEMPT_PERSONNEL_GAP) / (cardWidth + ATTEMPT_PERSONNEL_GAP)),
  );

// The widest crop whose area fits `room` px across.
export const attemptPersonnelWidthFit = (room: number): number =>
  Math.floor(
    (room - (ATTEMPT_PERSONNEL_COLUMNS - 1) * ATTEMPT_PERSONNEL_GAP) / ATTEMPT_PERSONNEL_COLUMNS,
  );

// The height `count` crops `cardWidth` wide, `columns` to a row, need: one row, and when they need
// more than one, the gap and the peek of the second row too.
export function attemptPersonnelNeededHeight(count: number, cardWidth: number, columns = ATTEMPT_PERSONNEL_COLUMNS): number {
  const crop = attemptPersonnelCropHeight(cardWidth);
  return count > columns ? crop + ATTEMPT_PERSONNEL_GAP + ATTEMPT_PERSONNEL_PEEK * crop : crop;
}

// The widest crop, up to `maxWidth`, at which `count` cards, `columns` to a row, fit `heightRoom`
// px down (`attemptPersonnelNeededHeight`).
export function attemptPersonnelCardWidth(
  count: number,
  heightRoom: number,
  maxWidth: number,
  columns = ATTEMPT_PERSONNEL_COLUMNS,
): number {
  const peek = count > columns;
  const needed = (width: number): number => attemptPersonnelNeededHeight(count, width, columns);
  let width = Math.max(1, Math.floor(maxWidth));
  const cropRoom = peek ? (heightRoom - ATTEMPT_PERSONNEL_GAP) / (1 + ATTEMPT_PERSONNEL_PEEK) : heightRoom;
  width = Math.max(1, Math.min(width, Math.floor((Math.max(0, cropRoom) * TABLE_CARD_WIDTH) / TABLE_CARD_ART_HEIGHT)));
  // The crop height rounds, so step down past a rounding that left it a pixel too tall.
  while (width > 1 && needed(width) > heightRoom) width -= 1;
  return width;
}

export interface AttemptPersonnelGrid {
  // The cards of one row, and the rows the area shows, at least in part; the rest scroll.
  columns: number;
  visibleRows: number;
  // The area's width, the scrollbar too, and its height.
  width: number;
  height: number;
}

// The widest crop, up to `maxWidth`, and the crops of a row, of `count` cards in an area `room` px
// across and `heightRoom` px down (#1365): as many to a row as fit the room, never fewer than 3,
// and the peek of a second row only when the cards need one at that many to a row. A narrower crop
// may fit more to a row, and so need no second row, so the two settle together, from the widest
// crop down.
export function attemptPersonnelFit(
  count: number,
  heightRoom: number,
  maxWidth: number,
  room: number,
): { cardWidth: number; columns: number } {
  let width = Math.max(1, Math.min(Math.floor(maxWidth), attemptPersonnelWidthFit(room)));
  while (width > 1 && attemptPersonnelNeededHeight(count, width, attemptPersonnelColumnsFit(room, width)) > heightRoom) {
    width -= 1;
  }
  return { cardWidth: width, columns: attemptPersonnelColumnsFit(room, width) };
}

// The grid of `count` crops `cardWidth` wide, `columns` to a row, in an area `width` px across, 3
// crops' worth by default, that may take `heightRoom` px down (#1218): as tall as its rows or as the
// room, whichever is less.
export function attemptPersonnelGrid(
  count: number,
  cardWidth: number,
  heightRoom: number,
  columns = ATTEMPT_PERSONNEL_COLUMNS,
  width = attemptPersonnelWidth(cardWidth, columns),
): AttemptPersonnelGrid {
  const rows = Math.max(1, Math.ceil(count / columns));
  const height = Math.max(0, Math.min(attemptPersonnelHeight(cardWidth, rows), Math.floor(heightRoom)));
  const step = attemptPersonnelCropHeight(cardWidth) + ATTEMPT_PERSONNEL_GAP;
  return {
    columns,
    visibleRows: Math.min(rows, Math.max(1, Math.ceil((height + ATTEMPT_PERSONNEL_GAP) / step))),
    width,
    height,
  };
}

// The dilemma stack of the facing phase (#1208, #1218): its top card is a whole card as tall as the
// mission card, or as the column when that is shorter, and the cards behind it show as slivers to
// its right, so the zone is at most `ATTEMPT_STACK_MAX_WIDTH_FACTOR` times as wide as the card. Like
// the mission, it never draws smaller than at `ATTEMPT_MIN_SCALE`, which a real screen never
// reaches: a height that small, such as the zero rects of jsdom, is left to the body's clip.
export const attemptStackSliverRoom = (cardWidth: number): number =>
  Math.min(ATTEMPT_STACK_SLIVER_ROOM, Math.floor(cardWidth * (ATTEMPT_STACK_MAX_WIDTH_FACTOR - 1)));

export function attemptFacingStackSize(
  missionScale: number,
  columnHeight: number,
): { stackWidth: number; stackHeight: number; stackCardWidth: number } {
  const stackHeight = Math.max(
    missionCardHeight(ATTEMPT_MIN_SCALE, true),
    Math.min(missionCardHeight(missionScale, true), Math.floor(columnHeight)),
  );
  const stackCardWidth = Math.max(1, Math.floor((stackHeight * 120) / 167));
  return { stackWidth: stackCardWidth + attemptStackSliverRoom(stackCardWidth), stackHeight, stackCardWidth };
}

// The height of the attempted mission's column at a scale: room for the slivers of the dilemmas
// under it, the whole card, and the height the badge strip of the placed-on counters took below it.
// The counters sit on the card since #1494, but the column keeps that room, so the attempted
// mission, and the personnel and the stack sized around it (#1365, #1376), keep their sizes.
export const attemptMissionColumnHeight = (scale: number, desktop = false): number =>
  attemptBandHeight(scale, desktop) + missionCardHeight(scale, true) + MISSION_COLUMN_GAP + badgeStripHeight(scale);

// The largest scale, up to `widthScale`, at which the attempted mission's column fits
// `availableHeight`. Unlike `fitColumnScale` it has no floor of 1 (#1203): on a screen too short for
// the whole card, the mission shrinks below the table scale rather than push the bottom row down.
// It stops at `ATTEMPT_MIN_SCALE`, which a real screen never reaches: a height that small, such as
// the zero rects of jsdom, is left to the body's clip.
export const ATTEMPT_MIN_SCALE = 0.5;
export function attemptHeightScale(widthScale: number, availableHeight: number, desktop = false): number {
  if (widthScale <= ATTEMPT_MIN_SCALE || attemptMissionColumnHeight(ATTEMPT_MIN_SCALE, desktop) >= availableHeight) {
    return ATTEMPT_MIN_SCALE;
  }
  if (attemptMissionColumnHeight(widthScale, desktop) <= availableHeight) return widthScale;
  let low = ATTEMPT_MIN_SCALE;
  let high = widthScale;
  for (let i = 0; i < 30; i++) {
    const mid = (low + high) / 2;
    if (attemptMissionColumnHeight(mid, desktop) <= availableHeight) low = mid;
    else high = mid;
  }
  return low;
}

// The one height budget of the attempt body (#1203). The body's top padding, the room for the
// slivers above the mission, sits above every column, so each column, the mission's aside, fits
// what is left of `availableHeight` below it. `missionScale` is the largest the mission can draw at,
// so the budget holds at the scale it does draw at too.
export const attemptColumnHeight = (availableHeight: number, missionScale: number, desktop = false): number =>
  availableHeight - attemptBandHeight(missionScale, desktop);

// Pure, like `computeTouchMissionScale`. `availableHeight` runs from the bottom of the strip to the
// top of the bottom row, less the gap below the strip. `floorScale` is the scale the missions draw
// at on the normal table, capped by `attemptFloorScale`: neither the mission nor the ships draw
// smaller than that, unless the whole mission card does not fit the height at it (#1203).
// `panelCardWidth` is the width of a card of the crew panel on the full table (`viewerCardSize`).
//
// The mission card grows, as far as the height allows, into the width left once the middle column
// keeps room for 2 ships at the floor scale and for the area of the attempting personnel at its
// target size, 3 cards of the crew panel's width, or less where the height cannot show them with
// the peek of a second row (#1218). The dilemma stack is one whole card and the slivers of the cards
// behind it, as wide as its height makes it, so it grows with the mission. The mission therefore
// stops growing where its growth would take the width the personnel need. Where the floor leaves
// too little width for the target, the personnel cards shrink to the width there is, and keep 3 to a
// row. With no `personnel`, the middle column holds the away team badge and the ships only.
//
// The middle column then takes what its personnel area and 2 ships at the floor scale need, and the
// ships grow in it until they no longer fit with no overlap in the rows the height has room for,
// never past the mission's scale.
//
// At a space mission (#1177) the ships grow in a column as wide as the mission, 2 to a row as under
// a mission on the table, and the crew row stands beside them. The mission's scale reserves that
// column and the away team badge above it, as before #1365, so it and the dilemma choice do not
// change; the facing body then draws no badge (#1365), and the column narrows to its widest row.
//
// Once the mission is fixed, the personnel area takes all the width the mission, the ships and the
// stack leave, with as many cards to a row as fit (#1365), so the body fills the row from the strip's
// gutter on the left to the content padding on the right.
//
// The personnel area takes the height its column keeps for it, and the rest scroll. At a planet
// mission that is the whole column but one line of ships, so the bottom row stays where #1203 put
// it. The line of its buttons sits in the band above the body, so the first row of cards is level
// with the top of the mission and of the stack (#1376), and the area takes the line's height too.
// The floor of the attempt layout: the scale the missions draw at on the normal table, unless the
// whole mission card is too tall for `availableHeight` at that scale, and then the largest scale at
// which it fits, never below the table scale unless the card does not fit at the table scale either
// (#1203). The mission row gives the dilemma stack no width (#1170), so on a short screen, the
// minimum one too, its missions draw at a scale at which the whole card does not fit below the strip.
export function attemptFloorScale(
  missionScale: number,
  availableHeight: number,
  tableScale: number,
  desktop = false,
): number {
  const columnHeight = (scale: number) => attemptMissionColumnHeight(scale, desktop);
  return Math.min(
    Math.max(tableScale, fitColumnScale(missionScale, availableHeight, columnHeight)),
    attemptHeightScale(Math.max(missionScale, tableScale), availableHeight, desktop),
  );
}

export function computeAttemptLayout(
  gameLayerWidth: number,
  availableHeight: number,
  desktop: boolean,
  shipCount: number,
  floorScale: number,
  personnel?: AttemptPersonnel,
  placedOn = false,
  panelCardWidth = viewerCardSize(1, desktop).width,
): AttemptLayoutSizes {
  // The height wins over the floor: the mission never draws taller than the height, nor the ships
  // and the personnel larger than the mission (#1203).
  const heightScale = attemptHeightScale(gameLayerWidth / TABLE_CARD_WIDTH, availableHeight, desktop);
  const floor = Math.min(Math.max(1, floorScale), heightScale);
  const columnHeight = attemptColumnHeight(availableHeight, heightScale, desktop);
  // The column of the placed cards (#1180) and its gap come off the width first. The mission is
  // bounded by the height or by the width, whichever is less, so this takes the middle column's
  // slack, and shrinks the mission, never below the floor, only when the slack runs out.
  const placedOnWidth = placedOn ? attemptPlacedOnWidth(floor) : 0;
  // The width of the mission, the middle column and the dilemma stack.
  const availableWidth =
    gameLayerWidth -
    CONTENT_PADDING -
    MENU_BUTTON_GUTTER -
    2 * ATTEMPT_GAP -
    (placedOnWidth > 0 ? placedOnWidth + ATTEMPT_GAP : 0);
  const minShipsWidth = shipRowWidth(floor, 2);
  const space = personnel?.space ?? false;
  const count = personnel?.count ?? 0;

  // The height that reserves the mission's scale (#1218): the area below the line of its buttons,
  // and at a space mission below the away team badge too, as before #1365 and #1376, so
  // `missionScale` and the dilemma choice that takes it do not change. The area itself draws in
  // `gridHeightRoom` below, which the line and the badge no longer take. Keep the two apart.
  const buttonsRoom = SHIP_ROW_GAP + ATTEMPT_PERSONNEL_BUTTONS_HEIGHT;
  const personnelHeightRoom = space
    ? columnHeight - badgeStripHeight(floor) - MISSION_COLUMN_GAP - buttonsRoom
    : columnHeight - MISSION_COLUMN_GAP - shipRowLineHeight(floor, desktop) - buttonsRoom;
  const targetPersonnelWidth = personnel
    ? attemptPersonnelWidth(attemptPersonnelCardWidth(count, personnelHeightRoom, panelCardWidth))
    : 0;

  // The width the mission, the middle column and the stack take at a scale. It only grows with the
  // scale, so a bisection finds the largest scale whose width fits.
  const usedWidth = (scale: number): number => {
    const missionWidth = Math.round(TABLE_CARD_WIDTH * scale);
    const middleWidth = !personnel
      ? minShipsWidth
      : space
        ? missionWidth + ATTEMPT_GAP + targetPersonnelWidth
        : Math.max(minShipsWidth, targetPersonnelWidth);
    return missionWidth + middleWidth + attemptFacingStackSize(scale, columnHeight).stackWidth;
  };
  let missionWidthScale = 0;
  let high = gameLayerWidth / TABLE_CARD_WIDTH;
  if (usedWidth(high) <= availableWidth) missionWidthScale = high;
  else {
    for (let i = 0; i < 30; i++) {
      const mid = (missionWidthScale + high) / 2;
      if (usedWidth(mid) <= availableWidth) missionWidthScale = mid;
      else high = mid;
    }
  }
  const missionScale = Math.min(
    heightScale,
    Math.max(floor, fitColumnScale(missionWidthScale, availableHeight, (scale) => attemptMissionColumnHeight(scale, desktop))),
  );
  const missionWidth = Math.round(TABLE_CARD_WIDTH * missionScale);
  const { stackWidth, stackHeight, stackCardWidth } = attemptFacingStackSize(missionScale, columnHeight);
  // The line of the area's buttons sits in the band above the body (#1376), so the area starts at
  // the top of the column, level with the mission card, and takes the line's height too. Where the
  // band is too short for the line, the line sits above the area, in the column, as before.
  const personnelButtonsInBand = attemptPersonnelButtonsInBand(missionScale, desktop);
  const gridButtonsRoom = personnelButtonsInBand ? 0 : buttonsRoom;
  // The middle column ends `ATTEMPT_GAP` above the bottom row (#1543), so neither the personnel nor
  // the ships touch the core and the brig. The mission and the stack keep the whole column.
  const middleHeight = columnHeight - ATTEMPT_GAP;
  const gridHeightRoom = space
    ? middleHeight - gridButtonsRoom
    : middleHeight - MISSION_COLUMN_GAP - shipRowLineHeight(floor, desktop) - gridButtonsRoom;

  // The rows of ships that fit below what sits above them in the middle column: the row of the away
  // team and its buttons at a planet mission, nothing at a space mission (#1365), where the ships
  // stand beside the crew, and the away team badge with no personnel. The layout always draws at
  // least 1 row, and a larger scale must fit its line too, since the area may leave room for only
  // one line at the floor.
  const linesFitting = (scale: number, aboveShips: number | null, rowsWidth: number) => {
    const free = aboveShips === null ? middleHeight : middleHeight - aboveShips - MISSION_COLUMN_GAP;
    const line = shipRowLineHeight(scale, desktop);
    const lines = Math.floor((free + SHIP_ROW_GAP) / (line + SHIP_ROW_GAP));
    const rowsNeeded = Math.max(1, Math.ceil(shipCount / shipsPerRow(scale, rowsWidth)));
    return { lines, rowsNeeded };
  };
  // The ships grow from the floor until they no longer fit with no overlap in the rows there is
  // room for, never past the mission's scale.
  const fitShips = (aboveShips: number | null, rowsWidth: number): { shipScale: number; shipRows: number } => {
    const fits = (scale: number): boolean => {
      const { lines, rowsNeeded } = linesFitting(scale, aboveShips, rowsWidth);
      return shipCardWidth(scale) <= rowsWidth && rowsNeeded <= lines;
    };
    let shipScale = floor;
    if (missionScale > floor && fits(floor)) {
      if (fits(missionScale)) shipScale = missionScale;
      else {
        let low = floor;
        let high = missionScale;
        for (let i = 0; i < 20; i++) {
          const mid = (low + high) / 2;
          if (fits(mid)) low = mid;
          else high = mid;
        }
        shipScale = low;
      }
    }
    const { lines, rowsNeeded } = linesFitting(shipScale, aboveShips, rowsWidth);
    return { shipScale, shipRows: Math.min(rowsNeeded, Math.max(1, lines)) };
  };

  // The width the mission, its placed-on column and the stack leave for the middle column.
  const middleRoom = Math.floor(availableWidth - missionWidth - stackWidth);
  let ships: { shipScale: number; shipRows: number };
  let shipsWidth: number;
  let shipRowsWidth: number;
  let grid: AttemptPersonnelGrid;
  let personnelCardWidth: number;
  if (space) {
    // A space mission (#1365): no away team badge above the ships, so the ships and the crew take
    // the whole height. The ships grow in a column as wide as the mission, 2 to a row (#1177), and
    // the column then narrows to its widest row, so the crew takes every pixel the ships leave.
    ships = fitShips(null, missionWidth);
    const perRow = Math.min(Math.max(1, shipCount), shipsPerRow(ships.shipScale, missionWidth));
    shipRowsWidth = Math.min(missionWidth, shipRowWidth(ships.shipScale, perRow));
    const personnelRoom = Math.max(0, middleRoom - shipRowsWidth - ATTEMPT_GAP);
    const fit = attemptPersonnelFit(count, gridHeightRoom, panelCardWidth, personnelRoom);
    personnelCardWidth = fit.cardWidth;
    grid = attemptPersonnelGrid(count, personnelCardWidth, gridHeightRoom, fit.columns, personnelRoom);
    shipsWidth = shipRowsWidth + ATTEMPT_GAP + grid.width;
  } else if (personnel) {
    // A planet mission: the away team row takes the whole middle column, above the ships (#1365).
    const fit = attemptPersonnelFit(count, gridHeightRoom, panelCardWidth, middleRoom);
    personnelCardWidth = fit.cardWidth;
    grid = attemptPersonnelGrid(count, personnelCardWidth, gridHeightRoom, fit.columns, Math.max(0, middleRoom));
    shipsWidth = Math.max(minShipsWidth, grid.width);
    shipRowsWidth = shipsWidth;
    ships = fitShips(grid.height + gridButtonsRoom, shipRowsWidth);
  } else {
    personnelCardWidth = attemptPersonnelCardWidth(0, personnelHeightRoom, panelCardWidth);
    grid = { columns: 0, visibleRows: 0, width: 0, height: 0 };
    shipsWidth = minShipsWidth;
    shipRowsWidth = shipsWidth;
    ships = fitShips(badgeStripHeight(missionScale), shipRowsWidth);
  }
  const personnelWidth = grid.width;
  const { shipScale, shipRows } = ships;
  return {
    missionScale,
    shipScale,
    shipRows,
    shipsWidth,
    shipRowsWidth,
    personnelCardWidth,
    personnelColumns: grid.columns,
    personnelVisibleRows: grid.visibleRows,
    personnelWidth,
    personnelHeight: grid.height,
    personnelButtonsInBand,
    placedOnWidth,
    stackWidth,
    stackHeight,
    stackCardWidth,
    columnHeight,
  };
}

// Issue #1190: the layout of the dilemma choice (`Attempt.phase === 'choose'`, #1189). Left to
// right: the mission, at exactly the facing phase's scale, so it does not move when the phase
// changes; the dilemma stack, face up, every card readable; and a right column with the attempting
// personnel as one face-down pile, above the ships of the mission's ship row, one ship wide. At a
// planet mission the pile is the size of a stack card, and the ships stand right of it (#1222). The
// stack takes the width the middle column and the facing stack take in the facing phase.
// The line of the end labels above the cards of the choice phase's stack (#1204), in px.
export const ATTEMPT_STACK_LABEL_HEIGHT = 14;
// The empty space outside each end of the choice phase's stack, the "First" end and the
// "Last" end, on top of `ATTEMPT_GAP` (#1220), in px. It comes out of the stack's width.
export const ATTEMPT_STACK_SIDE_GAP = 16;

export interface AttemptChoiceSizes {
  // The scale of the mission card: the facing phase's `missionScale`.
  missionScale: number;
  // The face-up stack: the zone's width and height, less the space outside each end
  // (`ATTEMPT_STACK_SIDE_GAP`, #1220), and the width and height of one card in it,
  // drawn as the art crop of a table card (#1221) on touch, and as the whole card with a fine
  // pointer (`stackWholeCards`, #1498). On touch the cards sit below the line of the end labels
  // (`ATTEMPT_STACK_LABEL_HEIGHT`, #1204), inside the zone, 3 edge to edge; with a fine pointer each
  // card is the mission card's size and fills the zone's height, and the line sits above the zone,
  // in the band above the body (#1505). The cards sit edge to edge while they fit, and overlap past that.
  stackWidth: number;
  stackHeight: number;
  stackCardWidth: number;
  stackCardHeight: number;
  stackWholeCards: boolean;
  // The right part: its whole width, the face-down pile's card, and the ships, one to a row, in a
  // column `shipColumnWidth` wide. At a planet mission (#1222) the pile is the whole card back,
  // exactly as wide and as tall as the mission card and level with it (#1493), and the ship column
  // stands right of it. A space mission has no pile (#1235): the player knows the
  // crew is on the ship, whose crew badge shows the count, so the right part is the ship column alone
  // and the pile's sizes are 0.
  rightWidth: number;
  pileCardWidth: number;
  pileCardHeight: number;
  // Whether the right part shows the pile: a planet mission only (#1235).
  hasPile: boolean;
  shipColumnWidth: number;
  shipScale: number;
  shipRows: number;
}

// The art crop of one card of the choice phase's stack (#1221): as tall as the zone below the line
// of the end labels, in the crop ratio of the placed-on column and the personnel rows, and no wider
// than the zone.
export function attemptStackCropSize(stackHeight: number, stackWidth: number): { stackCardWidth: number; stackCardHeight: number } {
  const heightRoom = Math.max(0, stackHeight - ATTEMPT_STACK_LABEL_HEIGHT);
  const stackCardWidth = Math.max(1, Math.min(stackWidth, Math.floor((heightRoom * TABLE_CARD_WIDTH) / TABLE_CARD_ART_HEIGHT)));
  const stackCardHeight = Math.max(1, Math.min(heightRoom, attemptPersonnelCropHeight(stackCardWidth)));
  return { stackCardWidth, stackCardHeight };
}

// Issue #1498: one whole card of the choice phase's stack, with a fine pointer. Since #1505 it is
// exactly the mission card at `missionScale`, as wide and as tall, like the face-down pile (#1493):
// the line of the end labels sits above the zone, in the band above the body, and the cards overlap
// past the zone's width rather than shrink.
export function attemptStackWholeSize(missionScale: number): { stackCardWidth: number; stackCardHeight: number } {
  return {
    stackCardWidth: Math.round(TABLE_CARD_WIDTH * missionScale),
    stackCardHeight: missionCardHeight(missionScale, true),
  };
}

// The card of the choice phase's stack: the whole mission-sized card with a fine pointer (#1498,
// #1505), an art crop on touch (#1221).
function attemptStackCardSize(desktop: boolean, missionScale: number, stackHeight: number, stackWidth: number) {
  return desktop ? attemptStackWholeSize(missionScale) : attemptStackCropSize(stackHeight, stackWidth);
}

// The dilemma stack on the leaned table (#2247), on the slot beside the attempted mission: as tall as
// the mission card there, the art crop on touch and the whole card with a fine pointer
// (`missionCardHeight`). The facing pile takes its widths from that height as
// `attemptFacingStackSize` does; the face-up stack of the choice is one slot wide, its cards
// overlapped to fit, as `attemptStackCardSize` sizes them.
export function leanedStackSizes(
  missionScale: number,
  desktop: boolean,
  slotWidth: number,
): {
  face: { stackWidth: number; stackHeight: number; stackCardWidth: number };
  choice: { stackWidth: number; stackHeight: number; stackCardWidth: number; stackCardHeight: number; stackWholeCards: boolean };
} {
  const stackHeight = missionCardHeight(missionScale, desktop);
  const faceCardWidth = Math.max(1, Math.floor((stackHeight * 120) / 167));
  const { stackCardWidth, stackCardHeight } = desktop
    ? attemptStackWholeSize(missionScale)
    : attemptStackCropSize(stackHeight, slotWidth);
  return {
    face: { stackWidth: faceCardWidth + attemptStackSliverRoom(faceCardWidth), stackHeight, stackCardWidth: faceCardWidth },
    choice: { stackWidth: Math.max(stackCardWidth, slotWidth), stackHeight, stackCardWidth, stackCardHeight, stackWholeCards: desktop },
  };
}

// Pure, like `computeAttemptLayout`, with the same inputs, and the facing sizes for them, whose
// `missionScale` and `columnHeight` it keeps.
export function computeAttemptChoiceLayout(
  gameLayerWidth: number,
  availableHeight: number,
  desktop: boolean,
  shipCount: number,
  floorScale: number,
  face: AttemptLayoutSizes,
  // Whether the attempt is at a space mission; at a planet mission the pile is a card back the size of the mission card (#1493).
  space: boolean,
): AttemptChoiceSizes {
  const { missionScale, columnHeight } = face;
  const floor = Math.min(Math.max(1, floorScale), missionScale);
  const missionWidth = Math.round(TABLE_CARD_WIDTH * missionScale);
  // The column of the placed cards (#1180) keeps the facing phase's width, and the stack gives it up.
  const placedOnRoom = face.placedOnWidth > 0 ? face.placedOnWidth + ATTEMPT_GAP : 0;
  // The space outside both ends of the stack (#1220) comes out of the stack's width.
  const availableWidth =
    gameLayerWidth - CONTENT_PADDING - MENU_BUTTON_GUTTER - 2 * ATTEMPT_GAP - 2 * ATTEMPT_STACK_SIDE_GAP - placedOnRoom;

  const shipLine = shipRowLineHeight(floor, desktop);
  const stackHeight = missionCardHeight(missionScale, true);

  if (!space) {
    // A planet mission (#1222): the pile is the whole card back, as wide and as tall as the mission
    // card (#1493), and the ships stand in a column of their own right of it, one ship wide,
    // top-aligned, in the rows that fit the whole height. The stack takes the width that is left. On
    // touch its cards take their width from the height, no wider than lets 3 of them sit edge to
    // edge; with a fine pointer they are the mission card's size (#1505).
    const shipColumnWidth = shipRowWidth(floor, 1);
    const pileCardWidth = missionWidth;
    const pileCardHeight = stackHeight;
    const rightWidth = pileCardWidth + ATTEMPT_GAP + shipColumnWidth;
    const stackRoom = Math.max(1, Math.floor(availableWidth - missionWidth - rightWidth));
    const { stackCardWidth, stackCardHeight } = attemptStackCardSize(desktop, missionScale, stackHeight, Math.max(1, Math.floor(stackRoom / 3)));
    const rowsFitting = Math.max(1, Math.floor((columnHeight + SHIP_ROW_GAP) / (shipLine + SHIP_ROW_GAP)));
    const rowsNeeded = Math.max(1, Math.ceil(shipCount / shipsPerRow(floor, shipColumnWidth)));
    return {
      missionScale,
      stackWidth: Math.max(stackCardWidth, stackRoom),
      stackHeight,
      stackCardWidth,
      stackCardHeight,
      stackWholeCards: desktop,
      rightWidth,
      pileCardWidth,
      pileCardHeight,
      hasPile: true,
      shipColumnWidth,
      shipScale: floor,
      shipRows: Math.min(rowsNeeded, rowsFitting),
    };
  }

  // A space mission: no pile (#1235). The right column holds only the ships, one to a row, in the
  // rows that fit the whole height.
  const rightWidth = shipRowWidth(floor, 1);
  const rowsFitting = Math.max(1, Math.floor((columnHeight + SHIP_ROW_GAP) / (shipLine + SHIP_ROW_GAP)));
  const rowsNeeded = Math.max(1, Math.ceil(shipCount / shipsPerRow(floor, rightWidth)));

  // The stack: every width the mission, the right column and the space outside its ends leave, as tall as the mission card. Its
  // cards are art crops (#1221) that take the height the line of the end labels leaves, no wider than
  // lets 3 of them sit edge to edge (#1220), or with a fine pointer whole cards the mission card's size (#1498, #1505).
  const stackWidth = Math.max(1, Math.floor(availableWidth - missionWidth - rightWidth));
  const { stackCardWidth, stackCardHeight } = attemptStackCardSize(desktop, missionScale, stackHeight, Math.max(1, Math.floor(stackWidth / 3)));
  return {
    missionScale,
    stackWidth: Math.max(stackCardWidth, stackWidth),
    stackHeight,
    stackCardWidth,
    stackCardHeight,
    stackWholeCards: desktop,
    rightWidth,
    pileCardWidth: 0,
    pileCardHeight: 0,
    hasPile: false,
    shipColumnWidth: rightWidth,
    shipScale: floor,
    shipRows: Math.min(rowsNeeded, rowsFitting),
  };
}

// Measures the attempt layout with a `ResizeObserver`, the same way `useMissionScale` measures the
// mission row: the available height runs from the bottom of the strip to the top of the bottom row.
// The floor is the scale the mission row would draw at in the same space, from the top of the
// layout. Before the elements mount, and in jsdom, it returns the sizes at `scale`. It returns the
// sizes of both phases (#1190), so a change of phase needs no new measure.
export type AttemptSizes = AttemptLayoutSizes & { choice: AttemptChoiceSizes };

export function useAttemptLayout(
  desktop: boolean,
  scale: number,
  gameLayer: HTMLElement | null,
  layout: HTMLElement | null,
  strip: HTMLElement | null,
  bottomRow: HTMLElement | null,
  shipCount: number,
  personnel: AttemptPersonnel | undefined,
  // Whether any card is placed on the attempted mission, which gives it the column (#1180).
  placedOn: boolean,
  desktopColumnHeight: (scale: number) => number,
  touchColumnHeight: (scale: number) => number,
  // The left and the right safe-area insets together (#1384): the pure functions get the safe width.
  insetSides = 0,
): AttemptSizes {
  // The measure, with the elements it was measured for, as in `useMissionScale`: the attempt layout
  // mounts many times in one game, and each mount starts from the fallback.
  const [measured, setMeasured] = useState<{ value: AttemptSizes; elements: readonly HTMLElement[] } | null>(null);
  const personnelCount = personnel?.count;
  const personnelSpace = personnel?.space;

  useEffect(() => {
    const personnel =
      personnelCount === undefined ? undefined : { count: personnelCount, space: personnelSpace ?? false };
    if (!gameLayer || !layout || !strip || !bottomRow) return;
    const elements = [gameLayer, layout, strip, bottomRow];
    const measure = () => {
      const content = layout.parentElement ?? gameLayer;
      const paddingBottom = parseFloat(getComputedStyle(content).paddingBottom) || 0;
      const bodyBottom = gameLayer.getBoundingClientRect().bottom - paddingBottom - bottomRow.getBoundingClientRect().height;
      const tableHeight = bodyBottom - layout.getBoundingClientRect().top;
      const safeWidth = gameLayer.clientWidth - insetSides;
      const missionScale = desktop
        ? computeDesktopTableScale(safeWidth, tableHeight, desktopColumnHeight)
        : computeTouchMissionScale(safeWidth, tableHeight, touchColumnHeight, scale);
      const availableHeight = bodyBottom - strip.getBoundingClientRect().bottom - ATTEMPT_GAP;
      const floor = attemptFloorScale(missionScale, availableHeight, desktop ? 1 : scale, desktop);
      const face = computeAttemptLayout(
        safeWidth,
        availableHeight,
        desktop,
        shipCount,
        floor,
        personnel,
        placedOn,
        viewerCardSize(scale, desktop).width,
      );
      const choice = computeAttemptChoiceLayout(
        safeWidth,
        availableHeight,
        desktop,
        shipCount,
        floor,
        face,
        personnel?.space ?? false,
      );
      setMeasured({ value: { ...face, choice }, elements });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(gameLayer);
    observer.observe(bottomRow);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [
    desktop,
    scale,
    gameLayer,
    layout,
    strip,
    bottomRow,
    shipCount,
    personnelCount,
    personnelSpace,
    placedOn,
    desktopColumnHeight,
    touchColumnHeight,
    insetSides,
  ]);

  if (measured && measuredFor(measured.elements, [gameLayer, layout, strip, bottomRow])) return measured.value;
  // Before the measure, and in jsdom: the sizes at `scale`, with the personnel area 3 crew panel
  // cards wide and tall enough for all of them (#1218), and at a space mission a ships column as
  // wide as its one row of ships (#1365).
  const fallbackCardWidth = viewerCardSize(scale, desktop).width;
  const fallbackGrid = personnel
    ? attemptPersonnelGrid(personnel.count, fallbackCardWidth, Infinity)
    : { columns: 0, visibleRows: 0, width: 0, height: 0 };
  const personnelWidth = fallbackGrid.width;
  const shipRowsWidth = personnel?.space
    ? Math.min(Math.round(TABLE_CARD_WIDTH * scale), shipRowWidth(scale, Math.max(1, Math.min(shipCount, shipsPerRow(scale)))))
    : Math.max(shipRowWidth(scale, 2), personnelWidth);
  const shipsWidth = personnel?.space ? shipRowsWidth + ATTEMPT_GAP + personnelWidth : shipRowsWidth;
  const stackHeight = missionCardHeight(scale, true);
  const { stackCardWidth, stackCardHeight } = attemptStackCardSize(desktop, scale, stackHeight, Infinity);
  const facingStack = attemptFacingStackSize(scale, Infinity);
  return {
    columnHeight: Infinity,
    missionScale: scale,
    shipScale: scale,
    shipRows: 1,
    shipsWidth,
    shipRowsWidth,
    personnelCardWidth: fallbackCardWidth,
    personnelColumns: fallbackGrid.columns,
    personnelVisibleRows: fallbackGrid.visibleRows,
    personnelWidth,
    personnelHeight: fallbackGrid.height,
    personnelButtonsInBand: attemptPersonnelButtonsInBand(scale, desktop),
    placedOnWidth: placedOn ? attemptPlacedOnWidth(scale) : 0,
    ...facingStack,
    choice: {
      missionScale: scale,
      stackWidth: 3 * stackCardWidth,
      stackHeight,
      stackCardWidth,
      stackCardHeight,
      stackWholeCards: desktop,
      ...(personnel?.space
        ? {
            rightWidth: shipRowWidth(scale, 1),
            pileCardWidth: 0,
            pileCardHeight: 0,
            hasPile: false,
            shipColumnWidth: shipRowWidth(scale, 1),
          }
        : {
            rightWidth: Math.round(TABLE_CARD_WIDTH * scale) + ATTEMPT_GAP + shipRowWidth(scale, 1),
            pileCardWidth: Math.round(TABLE_CARD_WIDTH * scale),
            pileCardHeight: stackHeight,
            hasPile: true,
            shipColumnWidth: shipRowWidth(scale, 1),
          }),
      shipScale: scale,
      shipRows: 1,
    },
  };
}

// The layout of the turn and score column (#1395, #1790). From the top, each control on a row of its
// own: the turn group, a label line (`leading-3`), the next-turn button that shows the turn number
// (#1449), the segments of the turn as a marked list of three rows (#1605, #1790) with the row of the
// turn's counter (#1607) between Play and Orders, 2 px above and below it (#1848), which the column
// keeps whether the counter shows or not, so the score does not move; then, `gap-2` below, the score group, a label line, a number line (`leading-6`) and one
// row of minus and plus. Inside each group the rows sit `gap-1` apart, the list's rows edge to edge.
// The tap rows (the next-turn button, the counter, minus and plus) are the largest between 32 and 44
// px for which the column, and `TURN_SCORE_COLUMN_CLEARANCE` under it, fits above `roomBottom`, and a
// list row grows with them, 18 px at 32 and 25 at 44. At the floor with its labels the column is
// 12 + 4 + 32 + 4 + 3×18 + 4 + 32 + 8 + 12 + 24 + 4 + 32 = 222 px: at 667×375 on touch it starts at
// 124 and the room ends at 375 − 16 = 359, so 227 px are free and it fits. Where even that does not
// fit, the labels go first, and only then, in fullscreen on iPadOS, the compact look.
const TURN_SCORE_LABEL_LINE = 12; // px
const TURN_SCORE_ROW_GAP = 4; // px, `gap-1`
const TURN_SCORE_GROUP_GAP = 8; // px, `gap-2`
const TURN_SCORE_NUMBER_LINE = 24; // px, `leading-6`
const TURN_SCORE_COMPACT_NUMBER_LINE = 20; // px, `leading-5`
export const TURN_SCORE_TAP_ROW_MIN = 32; // px
export const TURN_SCORE_TAP_ROW_MAX = 44; // px
// The compact look: today's `h-6` buttons and 14 px list rows.
const TURN_SCORE_COMPACT_TAP_ROW = 24; // px
const TURN_SCORE_COMPACT_LIST_ROW = 14; // px
// The clearance between the column and the bottom row, the gap under the corner buttons.
export const TURN_SCORE_COLUMN_CLEARANCE = 8; // px

export interface TurnScoreColumnLayout {
  // The compact look of fullscreen on iPadOS: no labels, smaller rows.
  compact: boolean;
  // The "Turn" and "Score" labels above the groups.
  labels: boolean;
  // The height of the next-turn button, the counter's row, and the row of minus and plus.
  tapRow: number;
  // The height of each row of the segment list.
  listRow: number;
  // The text of the tap rows and of the list, in px, at least 12.
  tapText: number;
  listText: number;
  // The score's number line.
  numberLine: number;
}

function turnScoreLayoutAt(tapRow: number, labels: boolean): TurnScoreColumnLayout {
  const listRow = Math.round((tapRow * 9) / 16);
  return {
    compact: false,
    labels,
    tapRow,
    listRow,
    tapText: tapRow >= 40 ? 14 : 12,
    listText: listRow >= 22 ? 13 : 12,
    numberLine: TURN_SCORE_NUMBER_LINE,
  };
}

const TURN_SCORE_COMPACT_LAYOUT: TurnScoreColumnLayout = {
  compact: true,
  labels: false,
  tapRow: TURN_SCORE_COMPACT_TAP_ROW,
  listRow: TURN_SCORE_COMPACT_LIST_ROW,
  tapText: 12,
  listText: 12,
  numberLine: TURN_SCORE_COMPACT_NUMBER_LINE,
};

// The height of the column drawn with `layout`.
export function turnScoreColumnHeight(layout: TurnScoreColumnLayout): number {
  const label = layout.labels ? TURN_SCORE_LABEL_LINE : 0;
  const turnGroup =
    (layout.labels ? label + TURN_SCORE_ROW_GAP : 0) +
    layout.tapRow + TURN_SCORE_ROW_GAP + 3 * layout.listRow + TURN_SCORE_ROW_GAP + layout.tapRow;
  const scoreGroup = label + layout.numberLine + TURN_SCORE_ROW_GAP + layout.tapRow;
  return turnGroup + TURN_SCORE_GROUP_GAP + scoreGroup;
}

// `top` and `roomBottom` are measured from the top of the game layer, `top` with the top inset. The
// column may run to the bottom edge, since the bottom row starts right of it (#1489). A `roomBottom`
// of 0 or less is not measured yet (jsdom, the first render) and gets the floor with its labels, so
// no iPad flashes the compact look on entry. Only with the iPadOS system controls (`systemControls`)
// does a column that does not fit go compact; elsewhere it keeps the floor, with no labels.
export function turnScoreColumnLayout({
  systemControls,
  top,
  roomBottom,
}: {
  systemControls: boolean;
  top: number;
  roomBottom: number;
}): TurnScoreColumnLayout {
  if (roomBottom <= 0) return turnScoreLayoutAt(TURN_SCORE_TAP_ROW_MIN, true);
  const fits = (layout: TurnScoreColumnLayout) =>
    top + turnScoreColumnHeight(layout) + TURN_SCORE_COLUMN_CLEARANCE <= roomBottom;
  for (let tapRow = TURN_SCORE_TAP_ROW_MAX; tapRow >= TURN_SCORE_TAP_ROW_MIN; tapRow--) {
    const layout = turnScoreLayoutAt(tapRow, true);
    if (fits(layout)) return layout;
  }
  const unlabelled = turnScoreLayoutAt(TURN_SCORE_TAP_ROW_MIN, false);
  if (fits(unlabelled) || !systemControls) return unlabelled;
  return TURN_SCORE_COMPACT_LAYOUT;
}
