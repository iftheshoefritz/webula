import { useRef, useState, useEffect, useMemo } from 'react';
import { PressGeometry, pressGeometryFrom, isReleaseInCancelRadius } from './releaseCancel';
import { CardInstance, findInstanceAnywhere, TableZone, TableState, TableAction, tableReducer, MoveTarget } from './tableReducer';
import { LandedZones, LANDED_CUE_MS } from './LandedZoneContext';
import { PlaceOnHold, NO_PLACE_ON_HOLD } from './PlaceOnHoldContext';
import { DragOverEvent, DragStartEvent, DragMoveEvent, DragEndEvent, CollisionDetection, UniqueIdentifier } from '@dnd-kit/core';
import { VIEW_FULL_TABLE_HOLD_ID } from './AttemptLayout';
import { PLACE_ON_HOLD_MS } from './useCardHold';
import { targetIdFromOnDropId } from './FlatCardRow';
import { cardIdOfDraggable } from './panelDragId';
import { resolvingRecalled } from './game/resolve';
import { playTargetEligible, playTargetLine } from './playTargetRules';
import { dragPlayPlaces } from './zoneAccepts';
import { playPlacesOf } from './playPlaces';
import { dilemmaStackRowTarget, dilemmaStackRowInsertPoint } from './dilemmaStackInsert';
import { dilemmaPileHalfFromDropId, drawPileHalfFromDropId } from './pileDropIds';
import { resolvesThenCore } from '../../../lib/playCost';
import { landedZoneKey } from './landedZoneKey';
import { collisionDetection } from './collisionDetection';
import { GameAction } from './game/state';
import { dropCharges } from './game/withShuffleOrders';
import { PLAY_TARGET_ID } from './playTargetRules';
import { Zone } from './tableReducer';
import { costFactsOf } from './costFacts';
import { missionHalfFromDropId, missionIndexFromDropId, shipIdFromCrewDropId } from './MissionRow';
import { missionIndexFromAttemptAwayTeamDropId, shipIdFromAttemptCrewDropId } from './AttemptPersonnelRow';
import { recallRefused, resolvesOnPlay } from '../../../lib/playCost';
import { DISCARD_DROPPABLE_ID } from './pileDropIds';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { GameState } from './game/state';
import type { PracticePanels } from './usePracticePanels';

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

// Resolves a single dropped card's destination, the same routing `handleDragEnd` always used,
// pulled out into its own function so a multi-card drag (#677) can run it once per card in the
// dragged group, each keyed off that card's own type rather than one shared "the dragged card" —
// a mixed-type group (say, a ship dropped on a mission alongside personnel) still sends the ship
// to the ship row and the personnel to the personnel pile, same as dragging each one on its own.
// Returns null for a card the drop target does not accept (matching the old early-return-less
// fallthrough): that card stays where it was.
function computeMoveTargetForInstance(
  over: DropOver,
  instance: CardInstance,
  table: TableState,
  armedTargetId: string | null = null,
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
      return targetLocation && typeof targetLocation.zone === 'string' && targetLocation.zone !== 'missions' ? targetLocation.zone : null;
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

// The `over` of a drop: only its id routes the drop.
type DropOver = { id: UniqueIdentifier } | null;

// The moves a drop of `group` on `over` dispatches, and the reorders after them (#1839): the routing of
// `handleDragEnd`, pulled out so the expected cost of the drag (`dropCharges`) prices the very moves the drop
// would make, the core → resolving turn and the armed place-on included. A drop of a card of the stack on the
// face-up row of the dilemma choice reorders the stack instead; `handleDragEnd` handles it before this runs.
export function dropMovesOf({
  over,
  id,
  group,
  table,
  armedTargetId,
  playEligible,
}: {
  over: DropOver;
  // The card the pointer touched.
  id: string;
  group: CardInstance[];
  table: TableState;
  armedTargetId: string | null;
  playEligible: boolean;
}): { actions: Extract<TableAction, { type: 'move' }>[]; reorders: TableAction[] } {
  const { dilemmaStack } = table;
  // A drop on a card of the face-up row of the dilemma choice (#1204), or on its end: a card from anywhere
  // but the stack enters the stack at the marked place, through the plain move to `dilemmaStack` and a
  // reorder after it.
  const rowTarget = over ? dilemmaStackRowTarget(String(over.id)) : null;
  const rowInsert = rowTarget
    ? dilemmaStackRowInsertPoint(
        dilemmaStack.map((c) => c.id),
        id,
        String(over!.id),
      )
    : null;

  // A drop on the dilemma pile's or the draw pile's top half (#607, #743) puts the group first
  // in the pile, in front of its existing cards; the bottom half (the default, `position`
  // undefined) puts it last. This branch does not depend on a dragged card's type
  // (`computeMoveTargetForInstance`), so it resolves the same way for every card in the group.
  // Dispatching one `move` per card, in the group's own order, keeps that order in the
  // destination for the default, appending case: each dispatch adds its card after the ones
  // already there. A 'top' drop reverses the dispatch order instead, since a repeated prepend
  // would otherwise reverse the group (#677).
  const position = over ? (dilemmaPileHalfFromDropId(String(over.id)) ?? drawPileHalfFromDropId(String(over.id)) ?? undefined) : undefined;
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

  return { actions, reorders };
}

// The drag and drop of the practice table (#2224): the drag state, the drop routing, the drag handlers, the landed
// cue, the hold that places a card on a core or brig card, and the collision detection of an ordered panel. It
// holds page state and calls the game model; the panels it closes after a drag are `usePracticePanels`'.
export interface PracticeDragArgs {
  table: TableState;
  game: GameState;
  dispatch: (action: GameAction) => void;
  resolveEventsOn: boolean;
  attemptKey: string | null;
  attemptLayoutShows: boolean;
  attemptPersonnelCards: CardInstance[] | null;
  viewFullTableTimerRef: RefObject<ReturnType<typeof setTimeout> | null>;
  setFullTableFor: Dispatch<SetStateAction<string | null>>;
  setParkedFor: Dispatch<SetStateAction<string | null>>;
  draggingRef: RefObject<boolean>;
  closePreviews: () => void;
  openHand: 'hand' | 'dilemmaHand' | null;
  setOpenHand: Dispatch<SetStateAction<'hand' | 'dilemmaHand' | null>>;
  bottomRow: HTMLDivElement | null;
  panels: PracticePanels;
  // The interrupts whose order the table offers (#2659): a drop of one on the Play target uses its order by `onPlayOrder`.
  orderPlayableIds?: ReadonlySet<string>;
  onPlayOrder?: (id: string) => void;
}

export function usePracticeDrag({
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
  onPlayOrder,
}: PracticeDragArgs) {
  const { hand, dilemmaHand, dilemmaStack } = table;
  const {
    openReveal,
    setOpenReveal,
    openPile,
    setOpenPile,
    openFlatLocation,
    setOpenFlatLocation,
    openCrewShipId,
    setOpenCrewShipId,
    openPlacedOnTargetId,
    setOpenPlacedOnTargetId,
    openShipRowMissionIndex,
    setOpenShipRowMissionIndex,
    selectedCardIds,
    setSelectedCardIds,
    openPanelCards,
    orderedPanel,
  } = panels;
  // The press point and the pressed card's rectangle, recorded at drag start (#774). Read only by
  // `handleDragEnd`, so a ref: it must not cause a render.
  const pressRef = useRef<PressGeometry | null>(null);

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
  // The id of the drop target under the pointer (#1839), for the expected cost of the drop. dnd-kit reports a
  // change of target only, so the cost is priced when the target changes, not on every pointer move.
  const [overId, setOverId] = useState<string | null>(null);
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

  // The hold over the eye button (#1342) is open to a drag from the row of the attempting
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
    setOverId(event.over ? String(event.over.id) : null);
    // Over the eye button (#1342), a timer of `PLACE_ON_HOLD_MS` switches to the full table and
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
    [viewFullTableTimerRef],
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
          : (openPanelCards ?? (attemptPersonnelCards?.some((c) => c.id === id) ? attemptPersonnelCards : null));
    setDraggingGroup(
      groupSource && selectedCardIds.includes(id) ? groupSource.filter((c) => selectedCardIds.includes(c.id)) : [found.instance],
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
      orderPlayable: orderPlayableIds?.has(draggingInstance.id) ?? false,
    });

  // Where the dragged card may be played (#1856): only for one card from the hand in play and draw, and
  // null when the model names no place, so the highlight stays as before. The table does not change
  // mid-drag, so it is computed once a drag.
  const dragPlaces = useMemo(() => {
    if (!draggingInstance || table.segment !== 'playAndDraw') return null;
    if (draggingGroup.length > 1 || !table.hand.some((c) => c.id === draggingInstance.id)) return null;
    return dragPlayPlaces(playPlacesOf(draggingInstance.card, table));
  }, [draggingInstance, draggingGroup, table]);

  // The expected cost of a drop where the pointer now is (#1839): the sum of the charges of the plays the drop would
  // make, by the drop's own routing (`dropMovesOf`) and the dispatch's own pricing (`dropCharges`), so it is the cost
  // the charge chip then shows. Null when the drop makes no play: a draw, a pile, a refused drop, no target, any
  // segment but play and draw. An interrupt dropped on the Play target uses its order, which prices it, so it shows
  // none. Priced again when the target changes or the place-on hold arms, since the armed card changes the route.
  const armedTargetId = placeOnHold.armedTargetId;
  const dragCost = useMemo(() => {
    if (!draggingInstance || !overId || table.segment !== 'playAndDraw') return null;
    const group = draggingGroup.length > 0 ? draggingGroup : [draggingInstance];
    if (overId === PLAY_TARGET_ID && group.length === 1 && orderPlayableIds?.has(group[0].id)) return null;
    const { actions } = dropMovesOf({ over: { id: overId }, id: draggingInstance.id, group, table, armedTargetId, playEligible });
    const charges = dropCharges(table, actions, game.log);
    if (charges.length === 0) return null;
    return {
      cost: charges.reduce((sum, c) => sum + c.cost, 0),
      sources: charges.flatMap((c) => (c.source ? [c.source] : [])),
    };
  }, [draggingInstance, draggingGroup, overId, armedTargetId, playEligible, table, game.log, orderPlayableIds]);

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
  // One exception (#1918): a drop that plays a card into the resolving zone, such as a Recall event of the discard pile,
  // closes the pile it came from too. `startedResolve` is that fact, so the resolving panel or prompt is on top.
  const closePanelsAfterDrag = (
    dragOrigin: { instance: CardInstance; zone: TableZone } | null,
    nextTable: TableState,
    startedResolve = false,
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
      if (!isDragOrigin || !stillHasCards || startedResolve) {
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
        ((zone.zone === 'crew' && zone.shipId === openCrewShipId) || (zone.zone === 'on' && zone.targetId === openCrewShipId));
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
      const isDragOrigin = typeof zone === 'object' && zone.zone === 'shipRow' && zone.missionIndex === openShipRowMissionIndex;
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
    setOverId(null);
    draggingRef.current = false;
    setDraggingGroup([]);
    // An interrupt dropped on the Play target uses its order (#2659), never a plain move into the zone: the use pays the
    // cost, logs it and plays the interrupt there with the order as its driver.
    if (over?.id === PLAY_TARGET_ID && group.length === 1 && orderPlayableIds?.has(group[0].id) && onPlayOrder) {
      onPlayOrder(group[0].id);
      return;
    }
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
          String(over!.id),
        )
      : null;
    if (rowTarget && dragOrigin?.zone === 'dilemmaStack') {
      if (rowInsert) dispatch({ type: 'reorder', zone: 'dilemmaStack', id, overId: dilemmaStack[rowInsert.slot].id });
      return;
    }

    const { actions, reorders } = dropMovesOf({ over, id, group, table, armedTargetId, playEligible });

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

    closePanelsAfterDrag(
      dragOrigin,
      nextTable,
      actions.some((action) => action.to === 'resolving'),
    );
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
    [],
  );

  // The browser can cancel a touch drag (a pointercancel or a resize), and a release inside the
  // cancel radius of the press point cancels one too (#774). Clear the overlay then. No move
  // ever dispatches for a cancelled drag, so `table` itself is already the outcome
  // `closePanelsAfterDrag` needs (#675): the panel the drag started from, if any, still holds
  // every card it held before the drag, so it stays open, and the hand it started from reopens.
  const cancelDrag = (dragOrigin: { instance: CardInstance; zone: TableZone } | null) => {
    setDraggingInstance(null);
    setPlayTargetAt(null);
    setOverId(null);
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

  const dragFromOrderedPanel =
    draggingInstance !== null && orderedPanel !== null && findInstanceAnywhere(table, draggingInstance.id)?.zone === orderedPanel.zone;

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
      insidePanel ? stackCardIds.has(String(container.id)) : !stackCardIds.has(String(container.id)),
    );
    return collisionDetection({ ...args, droppableContainers });
  };

  return {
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
    dragCost,
    handleDragMove,
    closePanelsAfterDrag,
    handleDragEnd,
    markLanded,
    handleDragCancel,
    dragFromOrderedPanel,
    orderedPanelCollisionDetection,
  };
}
