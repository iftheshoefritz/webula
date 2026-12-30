'use client';

// The attempt layout (#1164): while a mission attempt is in progress (#1163), the table shows this in
// place of the mission row. A strip across the top holds the status, draw/spend N, the eye button
// ("View the full table") and Attempt done. Below it, left to right: the attempted mission, larger than on the table and
// drawn whole, with everything its card does on the table (`MissionCard`); the away team badge and
// every ship on the mission's ship row; and the dilemma stack. The bottom row stays below, unchanged.
//
// Every drop target keeps the id it has on the table (`mission-on-<i>`, `mission-under-<i>`,
// `ship-row-<i>`, `crew-<id>`, `dilemmaStack`), with `<i>` the mission's own slot index, so the
// collision detection and the drop routing need no change. `PracticeTable` mounts either this or the
// mission row, never both, so each droppable is mounted once. The other missions are not mounted.
//
// The middle column holds the row of the attempting personnel (#1165, `AttemptPersonnelRow`): at a
// planet mission the away team, in place of the away team badge, above the ships; at a space
// mission the crew of the attempting ship, beside the ships, with the away team badge above them.
// At a space mission the ships sit in a column exactly as wide as the mission, 2 to a row (#1177).
// The row is a droppable of its own, `attempt-away-team-<i>` or `attempt-crew-<id>`. At a space
// mission the away team badge sits outside the reach of the mission's bottom half, so a drop on it
// lands on no droppable; a drop on the bottom half of the mission card still joins the away team.
//
// The dilemma choice (#1190, `attempt.phase === 'choose'`) draws a body of its own: the mission at
// the same scale; the dilemma stack, face up and as wide as the width allows, in the middle; and on
// the right the ships, one to a row. At a planet mission (#1222) the attempting personnel show there
// too, as one face-down pile with a count (`attempt-personnel-pile`), the whole card back as wide and as
// tall as the mission card and level with it (#1493), with the ships in a column right of it. A space
// mission has no pile (#1235): the player knows the crew is on the ship, whose crew badge shows the count.
// The pile (`AttemptPersonnelPile`, which the leaned attempt draws on the mission card, #2248) is not
// a drop target here and previews nothing; the row of the
// personnel, its buttons and its droppable are not mounted, nor is the away team badge.
//
// The cards placed on the attempted mission (#1180) show in a column right of the mission card, as
// tall as the card (`AttemptPlacedOnColumn`): the dilemmas in a block above, the events below, every
// card as an art crop, overlapped to fit. The card then draws no strips; its badges stay. The column
// is not a droppable and has no `data-zone`, and its cards have no `data-card-id`: the bottom half of
// the mission card, `mission-on-<i>`, reaches over it, so a drop on it is a drop on the mission card.
// A tap on a block opens that group's panel, and a hold on a card previews it. With nothing placed
// on the mission there is no column, and it takes no width.
//
// In the dilemma choice the strip also holds the Draw dilemma button and the count of the dilemmas
// drawn (#1191, `AttemptDrawDilemma`). The strip sits at the top, so the open dilemma hand arc,
// which rises from the bottom edge, never covers the button.
//
// The whole strip is the full-table hold target during a drag from the row of the attempting
// personnel in the facing phase (#1342, #1368: the button alone was too small to land a drag on): a
// droppable of its own, `VIEW_FULL_TABLE_HOLD_ID`, that no drop route takes, so a release on it moves
// nothing, and a hold of `PLACE_ON_HOLD_MS` on it switches to the full table mid-drag
// (`PracticeTable`). `collisionDetection` reaches it only with the pointer inside the strip. It has no `data-zone`. The switch parks this layout until the drag
// ends (`parked`): out of flow, hidden and with no pointer events, it keeps only the row at its
// place in the tree, so the card the press started on stays in the document, and renders none of
// its other droppables, since the full table mounts the same ids; the row's droppable is disabled.

import { ReactNode, useCallback } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { highlightClassName } from './zoneAccepts';
import type { AttemptMoveDestination } from './attempt';
import AttemptPersonnelPile from './AttemptPersonnelPile';
import type { Attempt, AttemptPhase, CardInstance, MissionPileName, MissionSlot, ShuffleLocation } from './tableReducer';
import { drawSpendText } from './drawSpend';
import {
  MISSION_COLUMN_GAP,
  MissionCard,
  PLACED_ON_GROUP,
  PlacedOnGroup,
  DilemmaIcon,
  ShipRow,
  crewDropId,
  missionCardHeight,
  missionPileDropId,
  placedOnGroupOf,
} from './MissionRow';
import { TABLE_CARD_WIDTH, TableCardImage } from './TableCard';
import {
  ATTEMPT_GAP,
  ATTEMPT_PLACED_ON_BLOCK_GAP,
  attemptBandHeight,
  ATTEMPT_STACK_SIDE_GAP,
  ATTEMPT_STRIP_GUTTER,
  ATTEMPT_STRIP_HEIGHT,
  AttemptPlacedOnBlock,
  AttemptSizes,
  attemptPlacedOnBlocks,
} from './tableScale';
import { NO_CALLOUT_STYLE, useCardHold } from './useCardHold';
import { cardDisplayName } from '../../../lib/cardCount';
import AttemptPersonnelRow, { attemptAwayTeamDropId, attemptCrewDropId, type BotRowMarks } from './AttemptPersonnelRow';

import { VIEW_FULL_TABLE_HOLD_ID } from './viewFullTableHold';
import ViewTableButton from './ViewTableButton';
import Button from '../../../components/Button';
import IconText from '../../../components/IconText';

export { VIEW_FULL_TABLE_HOLD_ID };

/** One attempt ability's button (#1835): the card's id, its words, its clause, and its use. */
export interface AttemptAbilityButton {
  key: string;
  cardId: string;
  label: string;
  title: string;
  onUse: () => void;
}

export default function AttemptLayout({
  parked = false,
  viewFullTableHoldEnabled = false,
  modifiersText = '',
  donePrompt = null,
  completionRefused,
  abilities = [],
  attempt,
  slot,
  sizes,
  personnelCount,
  desktop,
  dilemmaStack,
  layoutRef,
  stripRef,
  onViewFullTable,
  onEndAttempt,
  onOpenPile,
  onShipClick,
  onOpenShipRow,
  onOpenPlacedOn,
  onFlipMission,
  onSetMissionCompleted,
  selectedIds,
  botMarks = null,
  onToggleSelect,
  onSelectIds,
  onSetStopped,
  onShuffle,
  moveDestinations,
  onMoveSelection,
  canDrawDilemma,
  onDrawDilemma,
  onBotDraw,
  botDrawHeldBy,
  onSetPhase,
}: {
  // Parked for the rest of a drag after the hold over the eye button (#1342): hidden, with only
  // the row of the attempting personnel mounted.
  parked?: boolean;
  // A drag from the row runs in the facing phase, so the strip takes the full-table hold
  // (#1342, #1368).
  viewFullTableHoldEnabled?: boolean;
  // The active modifiers of a bot attempt in `'face'` (#1598), `attemptModifiersText`; '' shows no line.
  modifiersText?: string;
  // The prompt by Done (#1600, #1760, `attemptDonePromptText`), "No one left" or "Stack overcome": Done is
  // emphasised, with the prompt. Null: none.
  donePrompt?: string | null;
  // The clause that forbids the completion of the attempted mission (#2825, `attemptCompletionRefusedOf`). Absent: none.
  completionRefused?: string;
  // The attempt abilities the table offers (#1835), one button each: "Storil: Weapons +5".
  abilities?: AttemptAbilityButton[];
  attempt: Attempt;
  slot: MissionSlot;
  sizes: AttemptSizes;
  // The cards of the away team or of the attempting ship's crew: the count of the face-down pile
  // of the dilemma choice (#1190).
  personnelCount: number;
  desktop: boolean;
  // The dilemma stack, sized by the caller, which owns it on the normal table too.
  dilemmaStack: ReactNode;
  layoutRef: (element: HTMLDivElement | null) => void;
  stripRef: (element: HTMLDivElement | null) => void;
  onViewFullTable: () => void;
  onEndAttempt: () => void;
  onOpenPile: (missionIndex: number, pile: MissionPileName) => void;
  onShipClick: (shipId: string) => void;
  onOpenShipRow: (missionIndex: number) => void;
  onOpenPlacedOn: (targetId: string, group?: PlacedOnGroup) => void;
  onFlipMission: (missionId: string) => void;
  onSetMissionCompleted: (missionIndex: number, completed: boolean) => void;
  // The selection of the row's cards (#1165), the same one a card list panel uses.
  selectedIds: string[];
  // The marks of the revealed dilemma's random selection on the row (#1629).
  botMarks?: BotRowMarks | null;
  onToggleSelect: (id: string) => void;
  onSelectIds: (ids: string[]) => void;
  onSetStopped: (ids: string[], stopped: boolean) => void;
  // The row's Shuffle (#1179): the crew of the attempting ship, or the away team of the mission.
  onShuffle: (location: ShuffleLocation) => void;
  // The row's Move to… (#1341): the destinations of `attemptMoveDestinations`, and the move of the
  // row's selected cards to one of them.
  moveDestinations: AttemptMoveDestination[];
  onMoveSelection: (destination: AttemptMoveDestination) => void;
  // The Draw dilemma button of the dilemma choice (#1191): false while the dilemma pile is empty.
  canDrawDilemma: boolean;
  onDrawDilemma: () => void;
  // A bot game's attempt that waits in step 2.a (#2151): the bot's draw. The page draws at once after the last
  // response; the button is there for an undo that lands back in the window, and, while optional responses of 1.b or
  // 2.a stand, to go on: the draw declines them (#3138).
  onBotDraw?: () => void;
  // A mandatory response of 1.b or 2.a holds the bot's draw (#3138): "Resolve <card> first", on the disabled button.
  botDrawHeldBy?: string | null;
  // The phase button of the strip (#1192): Face dilemmas in the choice, Back to choosing in the facing.
  onSetPhase: (phase: AttemptPhase) => void;
}) {
  const { missionIndex } = attempt;
  const {
    missionScale,
    shipScale,
    shipRows,
    shipsWidth,
    shipRowsWidth,
    personnelCardWidth,
    personnelColumns,
    personnelWidth,
    personnelHeight,
    personnelButtonsInBand,
    placedOnWidth,
  } = sizes;
  const missionWidth = Math.round(TABLE_CARD_WIDTH * missionScale);
  const ship = attempt.shipId ? slot.ships.find((s) => s.id === attempt.shipId) : undefined;
  const placedOn = slot.mission?.placedOn ?? [];
  const placedOnColumn = slot.mission && placedOn.length > 0 && placedOnWidth > 0 ? { gap: ATTEMPT_GAP, width: placedOnWidth } : undefined;
  const missionCard = (
    <div className="flex flex-col items-center" style={{ width: missionWidth, gap: MISSION_COLUMN_GAP }}>
      <MissionCard
        missionIndex={missionIndex}
        slot={slot}
        onOpenPile={onOpenPile}
        onOpenPlacedOn={onOpenPlacedOn}
        onFlipMission={onFlipMission}
        onSetMissionCompleted={onSetMissionCompleted}
        scale={missionScale}
        uncropped
        slotWidth={missionWidth}
        showAwayTeam={false}
        placedOnColumn={placedOnColumn}
        facing={attempt.phase === 'face'}
        halfSlivers={desktop}
      />
    </div>
  );
  const missionColumn =
    slot.mission && placedOnColumn ? (
      <div className="flex flex-row items-start" style={{ gap: ATTEMPT_GAP }}>
        {missionCard}
        <AttemptPlacedOnColumn
          missionIndex={missionIndex}
          mission={slot.mission}
          cards={placedOn}
          width={placedOnColumn.width}
          height={missionCardHeight(missionScale, true)}
          onOpen={(group) => onOpenPlacedOn(slot.mission!.id, group)}
        />
      </div>
    ) : (
      missionCard
    );
  const ships = (
    <ShipRow
      missionIndex={missionIndex}
      ships={slot.ships}
      onShipClick={onShipClick}
      onOpenShipRow={onOpenShipRow}
      columnWidth={shipRowsWidth}
      scale={shipScale}
      availableRows={shipRows}
      desktop={desktop}
    />
  );

  const { choice } = sizes;
  const choiceBody = (
    <div
      data-testid="attempt-body"
      className="flex min-h-0 flex-row justify-center items-start overflow-y-clip"
      style={{ gap: ATTEMPT_GAP, paddingTop: attemptBandHeight(missionScale, desktop) }}
    >
      {missionColumn}
      {/* The empty space outside the "First" and "Last" ends of the stack (#1220), outside
          its drop zone. */}
      <div
        data-testid="attempt-stack-margin"
        className="flex-none"
        style={{ marginLeft: ATTEMPT_STACK_SIDE_GAP, marginRight: ATTEMPT_STACK_SIDE_GAP }}
      >
        {dilemmaStack}
      </div>
      <div
        data-testid="attempt-ships"
        className={`flex ${choice.hasPile ? 'flex-row items-start' : 'flex-col items-center'}`}
        style={{ width: choice.rightWidth, gap: ATTEMPT_GAP }}
      >
        {/* At a planet mission (#1222) the pile is the whole card back, as wide and as tall as the
            mission card and level with it (#1493). A space mission has no pile (#1235): the ship's
            crew badge shows the count. */}
        {choice.hasPile && <AttemptPersonnelPile count={personnelCount} width={choice.pileCardWidth} height={choice.pileCardHeight} />}
        <ShipRow
          missionIndex={missionIndex}
          ships={slot.ships}
          onShipClick={onShipClick}
          onOpenShipRow={onOpenShipRow}
          columnWidth={choice.shipColumnWidth}
          scale={choice.shipScale}
          availableRows={choice.shipRows}
          desktop={desktop}
        />
      </div>
    </div>
  );

  return (
    // `min-h-0` and the bodies' `overflow-y-clip` are a safety net (#1203): the sizes fit the height
    // above the bottom row (`attemptColumnHeight`), and should a column still be too tall, the body
    // clips it rather than push the bottom row off the screen.
    <div
      ref={layoutRef}
      data-testid={parked ? 'attempt-layout-parked' : 'attempt-layout'}
      aria-hidden={parked || undefined}
      className={`flex min-h-0 flex-col ${parked ? 'invisible pointer-events-none fixed left-0 top-0' : ''}`}
      style={{ gap: ATTEMPT_GAP }}
    >
      {parked ? null : (
        <AttemptStrip
          viewFullTableHoldEnabled={viewFullTableHoldEnabled}
          modifiersText={modifiersText}
          donePrompt={donePrompt}
          completionRefused={completionRefused}
          abilities={abilities}
          attempt={attempt}
          slot={slot}
          stripRef={stripRef}
          onViewFullTable={onViewFullTable}
          onEndAttempt={onEndAttempt}
          canDrawDilemma={canDrawDilemma}
          onDrawDilemma={onDrawDilemma}
          onBotDraw={onBotDraw}
          botDrawHeldBy={botDrawHeldBy}
          onSetPhase={onSetPhase}
        />
      )}

      {attempt.phase === 'choose' ? (
        choiceBody
      ) : (
        // The facing body fills the row (#1365): the mission lines up with the strip on the left, the
        // stack ends at the content padding on the right, and the middle column takes the rest.
        <div
          data-testid="attempt-body"
          className="flex min-h-0 flex-row justify-start items-start overflow-y-clip"
          style={{ gap: ATTEMPT_GAP, paddingTop: attemptBandHeight(missionScale, desktop), marginLeft: ATTEMPT_STRIP_GUTTER }}
        >
          {parked ? null : missionColumn}
          <div data-testid="attempt-ships" className="flex flex-col items-center" style={{ width: shipsWidth, gap: MISSION_COLUMN_GAP }}>
            {attempt.shipId ? (
              // A space mission shows no away team badge above the ships (#1365): Move to… and View
              // full table reach the away team.
              <>
                <div className="flex flex-row items-start" style={{ gap: ATTEMPT_GAP }}>
                  <div style={{ width: shipRowsWidth }}>{parked ? null : ships}</div>
                  {ship && (
                    <AttemptPersonnelRow
                      disabled={parked}
                      dropId={attemptCrewDropId(ship.id)}
                      landedKey={crewDropId(ship.id)}
                      kind="ship"
                      label={`Crew of ${cardDisplayName(ship.card)}`}
                      cards={ship.crew ?? []}
                      cardWidth={personnelCardWidth}
                      columns={personnelColumns}
                      width={personnelWidth}
                      height={personnelHeight}
                      buttonsInBand={personnelButtonsInBand}
                      bandHeight={attemptBandHeight(missionScale, desktop)}
                      selectedIds={selectedIds}
                      botMarks={botMarks}
                      onToggleSelect={onToggleSelect}
                      onSelectIds={onSelectIds}
                      onSetStopped={onSetStopped}
                      onShuffle={() => onShuffle({ zone: 'crew', shipId: ship.id })}
                      moveDestinations={moveDestinations}
                      onMoveSelection={onMoveSelection}
                    />
                  )}
                </div>
              </>
            ) : (
              <>
                <AttemptPersonnelRow
                  disabled={parked}
                  dropId={attemptAwayTeamDropId(missionIndex)}
                  landedKey={missionPileDropId(missionIndex, 'awayTeam')}
                  kind="mission"
                  label="Away team"
                  cards={slot.awayTeam}
                  cardWidth={personnelCardWidth}
                  columns={personnelColumns}
                  width={personnelWidth}
                  height={personnelHeight}
                  buttonsInBand={personnelButtonsInBand}
                  bandHeight={attemptBandHeight(missionScale, desktop)}
                  selectedIds={selectedIds}
                  botMarks={botMarks}
                  onToggleSelect={onToggleSelect}
                  onSelectIds={onSelectIds}
                  onSetStopped={onSetStopped}
                  onShuffle={() => onShuffle({ zone: 'missionPile', missionIndex, pile: 'awayTeam' })}
                  moveDestinations={moveDestinations}
                  onMoveSelection={onMoveSelection}
                />
                {parked ? null : ships}
              </>
            )}
          </div>
          {parked ? null : dilemmaStack}
        </div>
      )}
    </div>
  );
}

export interface AttemptStripProps {
  viewFullTableHoldEnabled?: boolean;
  modifiersText?: string;
  donePrompt?: string | null;
  completionRefused?: string;
  abilities?: AttemptAbilityButton[];
  attempt: Attempt;
  slot: MissionSlot;
  stripRef?: (element: HTMLDivElement | null) => void;
  onViewFullTable: () => void;
  onEndAttempt: () => void;
  canDrawDilemma: boolean;
  onDrawDilemma: () => void;
  onBotDraw?: () => void;
  botDrawHeldBy?: string | null;
  onSetPhase: (phase: AttemptPhase) => void;
}

// The strip across the top of an attempt (#1164): the flat attempt layout draws it above its body,
// and the leaned table (#2247) draws the same strip, flat, over the top of the table.
export function AttemptStrip({
  viewFullTableHoldEnabled = false,
  modifiersText = '',
  donePrompt = null,
  completionRefused,
  abilities = [],
  attempt,
  slot,
  stripRef,
  onViewFullTable,
  onEndAttempt,
  canDrawDilemma,
  onDrawDilemma,
  onBotDraw,
  botDrawHeldBy,
  onSetPhase,
}: AttemptStripProps) {
  const missionName = slot.mission ? cardDisplayName(slot.mission.card) : 'Mission';
  const ship = attempt.shipId ? slot.ships.find((s) => s.id === attempt.shipId) : undefined;
  // Only a bot game's attempt has the bot's numbers (#1291). The bot draws and chooses at Start
  // (#1299), or after the 2.a responses (#2151), so its strip has no Draw dilemma, no drawn count and no phase button.
  const botGame = attempt.botDraw !== undefined;
  // The full-table hold (#1342) covers the whole strip (#1368). During a drag that may take it,
  // the strip shows the table's rings: `valid`, and `over` while the pointer is on it. Every other
  // drag never sees its droppable.
  const { setNodeRef: setHoldRef, isOver: holdOver } = useDroppable({
    id: VIEW_FULL_TABLE_HOLD_ID,
    disabled: !viewFullTableHoldEnabled,
  });
  const stripHighlight = viewFullTableHoldEnabled ? (holdOver ? 'over' : 'valid') : undefined;
  const setStripRef = useCallback(
    (element: HTMLDivElement | null) => {
      setHoldRef(element);
      stripRef?.(element);
    },
    [setHoldRef, stripRef],
  );
  return (
    <div
      ref={setStripRef}
      data-testid="attempt-strip"
      className={`flex flex-row items-center gap-1 rounded bg-black/40 px-2 text-text-primary ${highlightClassName(stripHighlight)}`}
      style={{ height: ATTEMPT_STRIP_HEIGHT, marginLeft: ATTEMPT_STRIP_GUTTER }}
    >
      <span data-testid="attempt-status" className="min-w-0 shrink-[1000] truncate text-3xs">
        Attempting {missionName}
        {ship && ` with ${cardDisplayName(ship.card)}`}
      </span>
      <span data-testid="attempt-draw-spend" className="whitespace-nowrap text-2xs font-bold">
        {drawSpendText(attempt.draw, attempt.spend)}
      </span>
      {modifiersText && (
        <span data-testid="attempt-modifiers" title={modifiersText} className="max-w-[40%] shrink-0 truncate text-3xs text-amber-300">
          <IconText text={modifiersText} />
        </span>
      )}
      {/* A completion the mission forbids (#2825): the attempt cannot complete it, and Done fails it. The clause says why. */}
      {completionRefused && (
        <span
          data-testid="attempt-completion-refused"
          title={completionRefused}
          aria-label={`Cannot complete: ${completionRefused}`}
          className="shrink-0 whitespace-nowrap text-3xs text-red-300"
        >
          Cannot complete
        </span>
      )}
      {/* One button per personnel an ability may name can fill the strip many times over (#3019): they scroll in a box of
          their own, so the attempt's buttons after them stay on the screen. The mission's name gives way first. */}
      {abilities.length > 0 && (
        <div data-testid="attempt-abilities" className="flex min-w-0 flex-row gap-1 overflow-x-auto">
          {abilities.map((a) => (
            <button
              key={a.key}
              type="button"
              data-testid="attempt-ability"
              data-source-id={a.cardId}
              title={a.title}
              onClick={a.onUse}
              className="btn-primary shrink-0 whitespace-nowrap !px-2 !py-1 text-3xs"
            >
              <IconText text={a.label} />
            </button>
          ))}
        </div>
      )}
      {!botGame && attempt.phase === 'choose' && <AttemptDrawDilemma attempt={attempt} canDraw={canDrawDilemma} onDraw={onDrawDilemma} />}
      <div className="ml-auto flex shrink-0 flex-row items-center gap-1">
        {botGame ? null : attempt.phase === 'choose' ? (
          <button
            type="button"
            data-testid="attempt-face-dilemmas"
            onClick={() => onSetPhase('face')}
            className="btn-primary whitespace-nowrap !px-2 !py-1 text-3xs"
          >
            Face dilemmas
          </button>
        ) : (
          <button
            type="button"
            data-testid="attempt-back-to-choosing"
            onClick={() => onSetPhase('choose')}
            className="btn-primary bg-none bg-white/[0.05] whitespace-nowrap !px-2 !py-1 text-3xs"
          >
            Back to choosing
          </button>
        )}
        <ViewTableButton testId="attempt-view-full-table" label="View the full table" onClick={onViewFullTable} />
        {/* Next to Attempt done, after the eye button (#3138): the trigger offers' stack at the top centre covers the rest of
            the strip at 667×375, and the button shows while optional offers stand. */}
        {botGame && attempt.phase === 'choose' && (onBotDraw || botDrawHeldBy) && (
          <Button
            variant="primary"
            size="sm"
            data-testid="attempt-bot-draw"
            onClick={onBotDraw}
            disabled={!!botDrawHeldBy}
            aria-label={botDrawHeldBy ?? undefined}
            className="shrink-0 whitespace-nowrap"
          >
            {botDrawHeldBy ? `Bot draws: ${botDrawHeldBy}` : 'Bot draws'}
          </Button>
        )}
        {donePrompt && (
          <span data-testid="attempt-done-prompt" className="self-center whitespace-nowrap text-3xs font-bold text-amber-300">
            <IconText text={donePrompt} />
          </span>
        )}
        <button
          type="button"
          data-testid="attempt-done"
          onClick={onEndAttempt}
          className={`btn-primary whitespace-nowrap !px-2 !py-1 text-3xs ${donePrompt ? 'ring-2 ring-amber-300 motion-safe:animate-pulse' : ''}`}
        >
          Attempt done
        </button>
      </div>
    </div>
  );
}

export const attemptPlacedOnTestId = (missionIndex: number): string => `attempt-placed-on-${missionIndex}`;

// The column of the cards placed on the attempted mission (#1180): the dilemmas above, the events
// below, each group a block of its own that a tap opens as that group's panel.
function AttemptPlacedOnColumn({
  missionIndex,
  mission,
  cards,
  width,
  height,
  onOpen,
}: {
  missionIndex: number;
  mission: CardInstance;
  cards: CardInstance[];
  width: number;
  height: number;
  onOpen: (group: PlacedOnGroup) => void;
}) {
  const dilemmas = cards.filter((c) => placedOnGroupOf(c) === 'dilemmas');
  const events = cards.filter((c) => placedOnGroupOf(c) === 'events');
  const blocks = attemptPlacedOnBlocks(dilemmas.length, events.length, height, width);
  const name = cardDisplayName(mission.card);
  return (
    <div
      data-testid={attemptPlacedOnTestId(missionIndex)}
      aria-label={`The cards placed on ${name}`}
      className="flex flex-col"
      style={{ width, height, gap: ATTEMPT_PLACED_ON_BLOCK_GAP }}
    >
      {(
        [
          ['dilemmas', dilemmas, blocks.dilemmas],
          ['events', events, blocks.events],
        ] as const
      ).map(([group, groupCards, block]) =>
        block ? (
          <AttemptPlacedOnBlockView
            key={group}
            missionIndex={missionIndex}
            group={group}
            name={name}
            cards={groupCards}
            block={block}
            width={width}
            onOpen={() => onOpen(group)}
          />
        ) : null,
      )}
    </div>
  );
}

function AttemptPlacedOnBlockView({
  missionIndex,
  group,
  name,
  cards,
  block,
  width,
  onOpen,
}: {
  missionIndex: number;
  group: PlacedOnGroup;
  name: string;
  cards: CardInstance[];
  block: AttemptPlacedOnBlock;
  width: number;
  onOpen: () => void;
}) {
  const { noun } = PLACED_ON_GROUP[group];
  return (
    <div
      data-testid={`attempt-placed-on-${group}-${missionIndex}`}
      aria-label={`The ${noun}s placed on ${name}: ${cards.map((c) => cardDisplayName(c.card)).join(', ')}`}
      className="relative touch-manipulation cursor-pointer"
      style={{ ...NO_CALLOUT_STYLE, height: block.height }}
      onClick={onOpen}
    >
      {cards.map((card, i) => (
        <AttemptPlacedOnCard key={card.id} card={card} top={i * block.step} zIndex={i + 1} width={width} height={block.cardHeight} />
      ))}
    </div>
  );
}

// A card of the column: the art crop of a table card, and a hold previews it, as on a strip (#1099).
function AttemptPlacedOnCard({
  card,
  top,
  zIndex,
  width,
  height,
}: {
  card: CardInstance;
  top: number;
  zIndex: number;
  width: number;
  height: number;
}) {
  const holdListeners = useCardHold(card.id);
  return (
    <div data-testid="attempt-placed-on-card" className="absolute inset-x-0" style={{ top, zIndex }} {...holdListeners}>
      <TableCardImage instance={card} width={width} height={height} className="rounded-sm" />
    </div>
  );
}

// The Draw dilemma button and the count beside it (#1191), one group, so that a phase button can sit
// beside it later. Each tap draws one dilemma into the dilemma hand as the counted choice-phase draw
// (#1189); the button is disabled only while the dilemma pile is empty, as Reveal top is (#1078), and
// never at N. The count goes on past N, in amber once it does.
export function AttemptDrawDilemma({ attempt, canDraw, onDraw }: { attempt: Attempt; canDraw: boolean; onDraw: () => void }) {
  // Every attempt keeps its own draw (#1759): N, or N changed by the attempted mission.
  const n = attempt.draw;
  const over = attempt.drawn > n;
  return (
    <div className="flex shrink-0 flex-row items-center gap-1">
      <button
        type="button"
        data-testid="attempt-draw-dilemma"
        onClick={onDraw}
        disabled={!canDraw}
        className="btn-primary whitespace-nowrap flex items-center justify-center gap-1 !px-2 !py-1 text-2xs font-bold disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <DilemmaIcon className="w-4 h-4" />
        Draw dilemma
      </button>
      <span
        data-testid="attempt-drawn-count"
        data-over={over ? 'true' : undefined}
        className={`whitespace-nowrap text-2xs font-bold ${over ? 'text-amber-400' : ''}`}
      >
        Drawn {attempt.drawn} of {n}
      </span>
    </div>
  );
}
