// The column of the turn and the score (#1605), under the corner buttons, and the constants that place
// the controls column.

import React from 'react';
import { FaForward } from 'react-icons/fa';
import { nextSegmentOf, TurnSegment, SCORE_MAX, SCORE_MIN, SCORE_STEP } from './tableReducer';
import { TurnCounterButton } from './TurnCounters';
import { TurnCounters } from './game/record/facts';
import { TOUCH_CONTROLS_COLUMN, type TurnScoreColumnLayout } from './tableScale';
import { safeAreaMargins } from './useSafeAreaInsets';

// The left edge of the column, `left-2`, and its width, which stops 4 px short of the mission row.
const CONTROLS_COLUMN_LEFT = 8; // px
export const CONTROLS_COLUMN_WIDTH = 16 + TOUCH_CONTROLS_COLUMN - CONTROLS_COLUMN_LEFT - 4; // px
// Below the corner buttons (24 px each, 4 px apart) at `top-2`, or at `top-14` with the inset, and
// 8 px clear of them. The column counts four buttons (#1399), or three in fullscreen on iPadOS, where the
// system's close X stands in for the fullscreen button (#1394). A desktop stacks redo under undo, so it
// counts five (#1451), each as tall as the next-turn button, 28 px (`h-7`, #1497). A column with no fullscreen button
// still counts four, so the turn and score do not jump when the button shows after hydration. Like the corner buttons, the column moves in by the top and the left safe-area insets (#1384).
const CORNER_BUTTON = 24; // px, `w-6 h-6` on touch
const DESKTOP_CORNER_BUTTON = 28; // px, `h-7` on the desktop full table
const CORNER_BUTTON_GAP = 4; // px
export function controlsColumnTop(cornerButtons: number, systemControlsInset: boolean, desktop: boolean): number {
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

export function TurnScoreColumn({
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
