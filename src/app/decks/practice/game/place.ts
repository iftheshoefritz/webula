// The verb place of the shared interpreter (#2316, Glossary › play and place, p. 18): "When you "place" a card somewhere
// in play … you have not "played" that card." The cards of the row's selector (`PlaceOf`) go to its destination
// (`PlaceTo`) through the move primitive (`moveCards`). With no card, or no destination, the place has no effect
// (Glossary › actions › Effects, p. 15), and its record says so.
//
// The record keeps the shape each one-card kind wrote before the verb, so a saved game's log, its events and its
// replays read the same: `beneath` (the trigger's own card beneath the player's mission of a card title, #2190,
// Oo-mox), `overcomeToPile` (the trigger's overcome dilemma to the bottom of the dilemma pile, #2166, Shran In
// Archer's Debt), `topOnThis` (the top of the draw deck on the trigger's card, #2190, Rule of Acquisition #102, Learning
// Curve), `unchosenOnThis` (the unchosen dilemmas the player picks on the trigger's card, #2177, Storage Compartment,
// Heightened Perception) and `fromBotBrig` (one personnel of the bot's brig for each user of the cover, aboard the
// player's ship at the trigger's mission, #2283, #2318, Akritirian Detention Facility) and `place` (the ship an order's
// cost recorded to the ship row of a mission the player picks, #2021, #2347, Geordi La Forge Battleship Engineer, the
// one-card kind `placeShip`), `bottom` (the cards of the hand the player picks to the bottom of the draw deck, #2354,
// Miracle Working, Optimism, the one-card kind `bottomFromHand`) and `fromDiscard` (the cards of the discard pile the
// player picks into the draw deck, #2015, Three of Nine Tactician Drone, or on its top with `to: 'deckTop'`, #2190,
// Duranja, #2359, the kind `fromDiscardToDeck` wrote, or on its bottom with `to: 'deckBottom'`, #2402, Old Feelings).
// `handOnThis` (the cards of the hand the player picks on the ability's own card in the core, #2516, Watch Dog) is the
// one shape the verb wrote first. A pair with no record shape is not modelled yet, and its stage is refused.
// `cardsBeneath` (the cards of the hand or of the top of the draw deck beneath the player's mission of a card title,
// #2909, Obol, Kol) is the record of a place with no one-card kind before it.
// `placedEventsOf` (`gameEvents.ts`) reads these records back as the place event.
//
// A download (#2320) puts its cards at the same destinations, `PlaceTo`: `placeDownloaded` moves one downloaded card to
// one of them, and the download's own record names where it went.

import { cardDisplayName } from '../../../../lib/cardCount';
import { cardTitleOf, rowCardTitleOf } from '../../../../lib/cardTitle';
import {
  discardableFromHand,
  downloadTakes,
  handCount,
  unchosenTypeTakes,
  type AboardShipTo,
  type AtOneMissionOf,
  type HeadquartersTo,
  type PickedFromSourceOf,
  type RevealedThisWayOf,
  type Instruction,
  type PlaceInstruction,
  type DownloadTo,
  type PlaceTo,
  equallySplit,
} from '../../../../lib/effectSteps';
import { headquartersPlacementMissionsOf, headquartersPlacementsOf } from '../../../../lib/modifiers';
import { printedCost } from '../../../../lib/playCost';
import { hqRowOf, reportsToMatches } from '../../../../lib/reportsToOptions';
import { commanderInPlayOf } from '../playRules';
import { findInstanceAnywhere, tableReducer, type CardInstance, type TableAction, type TableState } from '../tableReducer';
import { tableViewOf } from '../tableView';
import type { EffectRecordStepName, EffectStepRecord, RecordEntry } from './record/entries';
import { cardName, missionName } from './record/entryFor';
import { BACK_INTO_THE_DRAW_DECK, INTO_THE_HAND } from './download';
import { moveCards } from './move';
import { missionOfCard } from '../orders';
import { finishResolving } from './resolve';
import { withResolvingInProgress } from './effectInProgress';
import { selectedCardsOf, sourceCardsOf } from './select';

/** The name a record gives a place stage: the shape its selector and destination wrote before the verb. */
export const placeRecordName = (
  step: PlaceInstruction,
): Extract<
  EffectRecordStepName,
  | 'beneath'
  | 'overcomeToPile'
  | 'topOnThis'
  | 'handOnThis'
  | 'unchosenOnThis'
  | 'fromBotBrig'
  | 'place'
  | 'bottom'
  | 'fromDiscard'
  | 'atHeadquarters'
  | 'inPlayOnThis'
  | 'inPlayToDiscard'
  | 'inPlayToDeck'
  | 'dilemmasBeneath'
  | 'cardsBeneath'
> =>
  step.of.kind === 'pickedFromSource' && step.to.kind === 'shipRow'
    ? 'place'
    : step.of.kind === 'pickedFromSource' && step.to.kind === 'discardPile'
      ? 'inPlayToDiscard'
      : step.of.kind === 'fromHand' && step.to.kind === 'onThis'
        ? 'handOnThis'
        : (step.of.kind === 'fromHand' || step.of.kind === 'drawDeckTop') && step.to.kind === 'beneathMission' && 'title' in step.to
          ? 'cardsBeneath'
          : step.to.kind === 'beneathEventMission' || step.of.kind === 'dilemmaPileTop'
            ? 'dilemmasBeneath'
            : step.of.kind === 'selected' && step.to.kind !== 'headquarters' && step.to.kind !== 'aboardShipThere'
              ? step.to.kind === 'discardPile'
                ? 'inPlayToDiscard'
                : step.to.kind === 'drawDeck' || step.to.kind === 'drawDeckBottom'
                  ? 'inPlayToDeck'
                  : 'inPlayOnThis'
              : step.to.kind === 'headquarters' ||
                  step.to.kind === 'aboardShipThere' ||
                  (step.of.kind === 'fromHand' && (step.to.kind === 'aboardShip' || step.to.kind === 'aboardThis')) ||
                  (step.of.kind === 'pickedFromSource' && (step.to.kind === 'aboardShip' || step.to.kind === 'presentWithThis'))
                ? 'atHeadquarters'
                : step.of.kind === 'pickedFromSource' || step.of.kind === 'placedShipCrew'
                  ? 'fromDiscard'
                  : step.to.kind === 'shipRow'
                    ? 'place'
                    : step.to.kind === 'drawDeckBottom' || (step.of.kind === 'fromHand' && step.to.kind === 'drawDeckTop')
                      ? 'bottom'
                      : step.to.kind === 'beneathMission'
                        ? 'beneath'
                        : step.to.kind === 'dilemmaPileBottom'
                          ? 'overcomeToPile'
                          : step.to.kind === 'aboardShipHere'
                            ? 'fromBotBrig'
                            : step.of.kind === 'unchosenDilemmas'
                              ? 'unchosenOnThis'
                              : 'topOnThis';

/**
 * A destination of a place "on/at your headquarters mission" (#2487): the away team of a headquarters mission the player
 * commands, or of a mission a replacement row allows (#2959, To Rule in Hell's "this mission"), or the crew of a ship
 * that a replacement row allows (`hqPlacement`, Finding Our Way's [Voy] ship).
 */
export type HeadquartersDestination = { kind: 'headquarters'; missionIndex: number } | { kind: 'aboard'; shipId: string };

/**
 * The destinations a place of `cards` "on/at your headquarters mission" may use (#2487), the one resolver of that
 * destination: each headquarters mission the player commands, then each other mission a replacement row of a card in
 * play allows for every card of `cards` (`headquartersPlacementMissionsOf`, #2959), then each of the player's ships that
 * a replacement row allows for every card of `cards` (`headquartersPlacementsOf`), each once. None: the place has no effect
 * (Glossary › actions › Effects, p. 15). With `whereTheyCouldBePlayed`, Starbase 718's "where they could be played", a
 * headquarters only where every card could be played (`reportsToMatches`). That test applies to the headquarters alone:
 * the replacement takes the place of the one named, and a deck that plays Finding Our Way commands no headquarters to
 * test against, so a ship takes any card.
 */
export function headquartersDestinationsOf(
  table: TableState,
  cards: CardInstance[],
  opts: { whereTheyCouldBePlayed?: boolean; titled?: string; anyType?: boolean } = {},
): HeadquartersDestination[] {
  // A mission of a card title of any type (#2958, Tajor's "on your {Cardassia Prime}").
  const anyType = !!opts.anyType && opts.titled !== undefined;
  const headquarters = table.missions.flatMap((slot, missionIndex): HeadquartersDestination[] => {
    const card = slot.mission?.card;
    if (!card || (!anyType && String(card.missiontype ?? '').toLowerCase() !== 'h')) return [];
    const match = cardTitleOf(String(cardDisplayName(card) ?? '')).toLowerCase();
    if (opts.titled !== undefined && rowCardTitleOf(card) !== opts.titled.toLowerCase()) return [];
    const fits = !opts.whereTheyCouldBePlayed || cards.every((p) => p.card && reportsToMatches(hqRowOf(p.card), match));
    return fits ? [{ kind: 'headquarters', missionIndex }] : [];
  });
  if (anyType) return headquarters;
  const types = [...new Set(cards.map((c) => String(c.card?.type ?? '').toLowerCase()))];
  const view = types.length ? tableViewOf(table) : null;
  const allows = types.map((type) => (view ? headquartersPlacementsOf(view, type) : []));
  const ships = table.missions.flatMap((slot) =>
    slot.ships.filter((ship) => allows.every((rows) => rows.some((r) => downloadTakes({ test: r.aboard }, ship.card)))),
  );
  // A mission a replacement row allows for every card of `cards` (#2959, To Rule in Hell's "that personnel may be placed
  // at this mission"), into its away team as a headquarters', after the headquarters. A ship goes to a ship row, which
  // these destinations are not: `placeShipMissionsOf` reads its own.
  const [first, ...rest] = view && !types.includes('ship') ? types.map((type) => headquartersPlacementMissionsOf(view, type)) : [];
  const here = (first ?? []).filter(
    (i) => rest.every((m) => m.includes(i)) && !headquarters.some((d) => d.kind === 'headquarters' && d.missionIndex === i),
  );
  return [
    ...headquarters,
    ...here.map((missionIndex): HeadquartersDestination => ({ kind: 'headquarters', missionIndex })),
    ...(types.length ? ships.map((ship): HeadquartersDestination => ({ kind: 'aboard', shipId: ship.id })) : []),
  ];
}

/** The options of `headquartersDestinationsOf` a headquarters destination names (#2547, #2878). */
const hqOptsOf = (to: HeadquartersTo) => ({ whereTheyCouldBePlayed: to.whereCouldBePlayed, titled: to.titled, anyType: to.anyType });

/**
 * The personnel a place of `placedShipCrew` may take (#2674, Warp Speed Transfer): the unstopped personnel aboard the
 * ship `shipId`, the one the effect placed; none with no such ship.
 */
export const placedShipCrewCandidates = (table: TableState, shipId: string | undefined): CardInstance[] =>
  shipId === undefined
    ? []
    : (table.missions.flatMap((slot) => slot.ships).find((ship) => ship.id === shipId)?.crew ?? []).filter(
        (c) => String(c.card?.type ?? '').toLowerCase() === 'personnel' && !c.stopped,
      );

/** The ship the last place of `yourShip` among an effect's records placed (#2674), by id; none with no such place. */
export const placedShipIdOf = (records: readonly EffectStepRecord[]): string | undefined =>
  records.flatMap((r) => (r.step === 'place' && 'shipId' in r && typeof r.shipId === 'string' ? [r.shipId] : [])).at(-1);

/** The cards the draws of `records` drew (#2916): a draw stage's lead and the draws after a stage's lead. */
export const drawnCountOf = (records: readonly EffectStepRecord[]): number =>
  records.reduce((sum, r) => sum + (r.step === 'draw' && 'count' in r ? r.count : 0) + (r.drew ?? 0), 0);

/**
 * A place of `fromHand` with `perDrawn` (#2916, Jadzia Dax's "then place the same number of cards from hand on the
 * bottom of your deck") with its count read from the effect's records so far; any other instruction as it is.
 */
export const withDrawnCount = <S extends Instruction>(step: S, records: () => readonly EffectStepRecord[]): S =>
  step.kind === 'place' && step.of.kind === 'fromHand' && step.of.perDrawn
    ? { ...step, of: { ...step.of, count: drawnCountOf(records()) } }
    : step;

/** The moves that place `ids` at a headquarters destination (#2487): into the away team, or aboard the ship. */
export const placeAtHeadquartersActions = (ids: string[], to: HeadquartersDestination): TableAction[] =>
  ids.map((id) => ({
    type: 'move',
    id,
    to:
      to.kind === 'headquarters'
        ? { zone: 'missionPile', missionIndex: to.missionIndex, pile: 'awayTeam' }
        : { zone: 'crew', shipId: to.shipId },
  }));

/**
 * The cards of the hand a place of `fromHand` may take (#2354): those that pass its test. On a headquarters mission
 * (#2547), only those with a destination there (`headquartersDestinationsOf`), so Common Ground offers no personnel that
 * no headquarters admits.
 */
export const handPlaceCandidates = (table: TableState, step: PlaceInstruction): CardInstance[] => {
  if (step.of.kind !== 'fromHand') return [];
  const cards = discardableFromHand(step.of, table.hand);
  const to = step.to;
  if (to.kind === 'aboardShip') return aboardShipOf(table, to) ? cards : [];
  // Obol (#2909): "beneath your Ferenginar", none with no mission of that title.
  if (to.kind === 'beneathMission' && 'title' in to) return titledMissionOf(table, to.title) >= 0 ? cards : [];
  return to.kind === 'headquarters' ? cards.filter((c) => headquartersDestinationsOf(table, [c], hqOptsOf(to)).length > 0) : cards;
};

/**
 * The ship a place "aboard your {U.S.S. Equinox}" boards (#2605, `AboardShipTo` with `titled`): the player's first ship of
 * that card title, any subtitle, in slot order; or (#2910) "aboard your Temporal ship", the first ship of the `keyword`.
 * None for a place of an affiliation's ship, a download's pick.
 */
export function aboardShipOf(table: TableState, to: AboardShipTo): CardInstance | undefined {
  const ships = table.missions.flatMap((slot) => slot.ships);
  if (to.keyword !== undefined) return ships.find((c) => downloadTakes({ test: [{ types: ['ship'], keywords: [to.keyword!] }] }, c.card));
  const title = to.titled?.toLowerCase();
  return title === undefined ? undefined : ships.find((c) => rowCardTitleOf(c.card) === title);
}

/** The slot of the player's first mission of the card title `title`, any subtitle (#2190, #2909); -1 with none. */
const titledMissionOf = (table: TableState, title: string): number =>
  table.missions.findIndex((m) => !!m.mission?.card && rowCardTitleOf(m.mission.card) === title.toLowerCase());

/**
 * "You now command that personnel" (#2605, `PlaceInstruction.takesCommand`): each card of `ids` in an away team or a crew gets
 * the player as its commander, so `commanderOf` reads the player for a card the bot owns.
 */
function commandedByPlayer(table: TableState, ids: readonly string[]): TableState {
  const take = (c: CardInstance): CardInstance => (ids.includes(c.id) ? { ...c, commander: 'player' } : c);
  return {
    ...table,
    missions: table.missions.map((slot) => ({
      ...slot,
      awayTeam: slot.awayTeam.map(take),
      ships: slot.ships.map((sh) => (sh.crew ? { ...sh, crew: sh.crew.map(take) } : sh)),
    })),
  };
}
/**
 * Whether a download to `to` may take `card` of the draw deck for its destination (#2698): one "at your headquarters
 * mission where that personnel could be played" only with such a destination (`headquartersDestinationsOf`); any other
 * destination, always.
 */
export const downloadHeadquartersTakes = (table: TableState, to: DownloadTo, card: CardInstance): boolean =>
  to.kind !== 'headquarters' || headquartersDestinationsOf(table, [card], hqOptsOf(to)).length > 0;
/**
 * The cards a place of `pickedFromSource` may take (#2359): those of its source, then those of `orFrom`. To a headquarters
 * "where they could be played" (#2903, Lojal Investigative Ambassador), only those with such a headquarters. With
 * `otherThanCostDiscarded` (#2910), never a card of `costDiscarded`, the ids the effect's cost discarded. `sourceId` is the
 * ability's own card, for a source that reads its mission (#3061).
 */
export const pickedFromSourceCandidates = (
  table: TableState,
  of: PickedFromSourceOf,
  to?: PlaceInstruction['to'],
  costDiscarded: readonly string[] = [],
  sourceId?: string,
): CardInstance[] => {
  const cards = [...sourceCardsOf(table, of.source, sourceId), ...(of.orFrom ? sourceCardsOf(table, of.orFrom, sourceId) : [])];
  // A test (#2401) reads the printed card, and "you do not command" the card titles of the player's personnel.
  const commanded = of.notCommanded ? new Set(commandedPersonnelOf(table).map((c) => rowCardTitleOf(c.card!))) : null;
  return cards.filter(
    (c) =>
      (!of.test || downloadTakes({ test: of.test }, c.card)) &&
      (!commanded || !c.card || !commanded.has(rowCardTitleOf(c.card))) &&
      (!of.otherThanCostDiscarded || !costDiscarded.includes(c.id)) &&
      (to?.kind !== 'aboardShip' || !!aboardShipOf(table, to)) &&
      (to?.kind !== 'headquarters' || !to.whereCouldBePlayed || headquartersDestinationsOf(table, [c], hqOptsOf(to)).length > 0),
  );
};

/** The player's personnel on the table: of the away teams and the crews. */
const commandedPersonnelOf = (table: TableState): CardInstance[] =>
  table.missions
    .flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((s) => s.crew ?? [])])
    .filter((c) => !!c.card && String(c.card.type ?? '').toLowerCase() === 'personnel');

/**
 * Where an `atOneMission` place may put its cards (#2623, Invasive Transporters): each ship of the player's, by slot, and
 * with a destination that beams down (`orDown`, #3056) each planet or headquarters mission with no `ship`, each with a
 * card at its mission that the place may take (`atOneMissionCandidates`). With `here` (#3056), only the mission the card
 * `sourceId` is at.
 */
export const atOneMissionShips = (
  table: TableState,
  of: AtOneMissionOf,
  to?: PlaceInstruction['to'],
  sourceId?: string,
): { missionIndex: number; ship?: CardInstance }[] => {
  const here = of.here ? (sourceId === undefined ? undefined : missionOfCard(table, sourceId)) : null;
  const down = to?.kind === 'aboardShipThere' && !!to.orDown;
  return table.missions.flatMap((slot, missionIndex) =>
    here !== null && here !== missionIndex
      ? []
      : [
          ...slot.ships.map((ship): { missionIndex: number; ship?: CardInstance } => ({ missionIndex, ship })),
          ...(down && beamsDownTo(slot) ? [{ missionIndex }] : []),
        ].filter((t) => atOneMissionCandidates(table, of, missionIndex, t.ship?.id).length > 0),
  );
};

/** Whether a slot's mission is one a beam may put cards down on (#3056): a planet or headquarters mission. */
const beamsDownTo = (slot: TableState['missions'][number]): boolean => {
  const card = slot.mission?.card;
  const type = String(card?.missiontype ?? card?.mission ?? '').toLowerCase();
  return type === 'p' || type === 'h';
};

/**
 * The cards an `atOneMission` place may put aboard the ship `shipId` at the slot `missionIndex` (#2623): those of the
 * slot's away team and of the crews of its other ships that pass the test, personnel and equipment, stopped or not, or
 * with `stopped` (#3056) stopped only. None when the ship is not at that slot. With no `shipId`, a beam down (#3056):
 * the crews of the slot's ships, none at a space mission.
 */
export function atOneMissionCandidates(
  table: TableState,
  of: AtOneMissionOf,
  missionIndex: number,
  shipId: string | undefined,
): CardInstance[] {
  const slot = table.missions[missionIndex];
  if (!slot) return [];
  if (shipId === undefined ? !beamsDownTo(slot) : !slot.ships.some((s) => s.id === shipId)) return [];
  const there = [...(shipId === undefined ? [] : slot.awayTeam), ...slot.ships.filter((s) => s.id !== shipId).flatMap((s) => s.crew ?? [])];
  return there.filter((c) => downloadTakes({ test: of.test }, c.card) && (!of.stopped || !!c.stopped));
}

/** Where a card joins the attempt in progress (#2401): the attempting ship's crew, or the attempted mission's away team. */
function attemptGroupZone(
  table: TableState,
): { zone: 'crew'; shipId: string } | { zone: 'missionPile'; missionIndex: number; pile: 'awayTeam' } | null {
  const attempt = table.attempt;
  if (!attempt || !table.missions[attempt.missionIndex]) return null;
  return attempt.shipId !== undefined
    ? { zone: 'crew', shipId: attempt.shipId }
    : { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'awayTeam' };
}

/**
 * The player's pick of a place whose selector waits for one (`placeNeedsNoPick`): the ids sent, and the cards it may
 * take; or, for the cost's ship (#2347), the ship the cost recorded, the mission slots it may go to
 * (`placeShipMissionsOf`) and the slot sent.
 */
export type PlacePick =
  | { ids: unknown; candidates: CardInstance[]; at?: { missionIndex?: unknown; shipId?: unknown }; fromShip?: string }
  | { ship: string | undefined; missions: number[]; missionIndex: unknown }
  | { beneath: number[]; missionIndex: unknown };

/**
 * Runs a place stage on `table`: the table after it and its record, or null when the stage does not fit. `used` is the
 * trigger entry of a trigger's stage, which names the event's dilemma; `source` is the trigger's own card, none for
 * another subject. `pick` is the player's pick of the unchosen dilemmas, among the candidates of `unchosenCandidatesOf`
 * (`game/pending.ts`).
 */
/**
 * The cards `ids` onto the top of the draw deck in that order, the first on top (#2569): each moved to the top in turn,
 * the last first. Null when a move does not happen.
 */
export function placeOnDrawDeckTop(table: TableState, ids: readonly string[]): TableState | null {
  let next: TableState | null = table;
  for (const id of [...ids].reverse()) {
    next = next && moveCards(next, [id], { to: 'drawDeck', position: 'top' });
    if (!next) return null;
  }
  return next;
}

/**
 * The ships a `selected` place `aboardShipThere` may put its personnel aboard (#2881, Emergency Transport Unit's "your
 * ship at this mission"): each ship the player commands at the mission he or she is at, another than the one he or she is
 * aboard first. The player picks when there are several (`placeWaitsForShip`).
 */
export function shipsThereFor(table: TableState, id: string | undefined): { missionIndex: number; ship: CardInstance }[] {
  const holds = (ship: CardInstance) => !!ship.crew?.some((c) => c.id === id);
  const missionIndex = table.missions.findIndex((m) => m.awayTeam.some((c) => c.id === id) || m.ships.some(holds));
  const ships = (table.missions[missionIndex]?.ships ?? []).filter((s) => !s.notInPlay && commanderInPlayOf(s) === 'player');
  return [...ships.filter((s) => !holds(s)), ...ships.filter(holds)].map((ship) => ({ missionIndex, ship }));
}

/** Whether a place with no pick of its cards waits for the player's pick of a ship (#2881, `shipsThereFor`). */
export const placeWaitsForShip = (table: TableState, step: Instruction, used: RecordEntry | undefined): boolean =>
  step.kind === 'place' &&
  step.of.kind === 'selected' &&
  step.to.kind === 'aboardShipThere' &&
  shipsThereFor(table, selectedCardsOf(step.of.of, used, table)[0]).length > 1;

/**
 * The table with `ids`, personnel who joined the attempt while its dilemma is faced (#2982), added to the reveal
 * snapshot's group, so they face that dilemma: its later actions and the Resolve read them. The kept roll of a random
 * selection stays, as it was made over the group at the reveal. The table as it is with no unresolved snapshot.
 */
export function withJoinedFacing(table: TableState, ids: readonly string[]): TableState {
  const attempt = table.attempt;
  const snapshot = attempt?.revealSnapshot;
  if (!attempt || !snapshot || snapshot.resolved) return table;
  const joined = ids.filter((id) => !snapshot.personnel.some((p) => p.id === id)).map((id) => ({ id, stopped: false }));
  // One that was there but stopped at the reveal (#3018) faces the dilemma now.
  const rejoined = snapshot.personnel.some((p) => p.stopped && ids.includes(p.id));
  if (!joined.length && !rejoined) return table;
  const personnel = [...snapshot.personnel.map((p) => (p.stopped && ids.includes(p.id) ? { ...p, stopped: false } : p)), ...joined];
  return { ...table, attempt: { ...attempt, revealSnapshot: { ...snapshot, personnel } } };
}

export function runPlace(
  table: TableState,
  used: RecordEntry | undefined,
  source: string | undefined,
  step: PlaceInstruction,
  pick?: PlacePick,
  picks = 0,
): { table: TableState; record: EffectStepRecord } | null {
  const pair = `${step.of.kind}>${step.to.kind}`;
  if (pair === 'thisCard>beneathMission' && step.to.kind === 'beneathMission' && 'title' in step.to) {
    // Oo-mox: the trigger's card, while in the core, beneath the first slot of the player's mission of that title.
    if (source === undefined) return null;
    const slot = titledMissionOf(table, step.to.title);
    const moved =
      slot >= 0 && table.core.some((c) => c.id === source)
        ? moveCards(table, [source], { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' } })
        : null;
    return {
      table: moved ?? table,
      record: { step: 'beneath', card: cardName(table, source), ...(moved ? { mission: missionName(table, slot) } : {}) },
    };
  }
  if (pair === 'thisCard>drawDeck') {
    // Historical Monitor (#2697): "shuffle this interrupt into your deck", the interrupt the order played. It leaves the
    // resolving zone for the discard pile ("which you destroy (place in your discard pile) after you play it", Types of
    // Cards › Interrupt, p. 5), then goes into the draw deck, which the row's `shuffle` after it shuffles. Gone from
    // both, or removed from the game, it stays.
    if (source === undefined) return null;
    const left = table.resolving.some((c) => c.id === source) ? finishResolving(table, source, false) : table;
    const here = left.discard.some((c) => c.id === source && !c.removedFromGame);
    const moved = here ? moveCards(left, [source], { to: 'drawDeck' }) : left;
    if (!moved) return null;
    return { table: moved, record: { step: 'fromDiscard', cards: here ? [cardName(table, source)] : [] } };
  }
  if (pair === 'overcomeDilemma>dilemmaPileBottom') {
    // Shran In Archer's Debt: the dilemma the trigger's event named, while it is beneath a mission. Elsewhere it stays.
    const id = used?.kind === 'triggerUsed' ? used.eventDilemma : undefined;
    const slot = id === undefined ? -1 : table.missions.findIndex((m) => m.underMission.some((c) => c.id === id));
    const moved = slot >= 0 ? moveCards(table, [id!], { to: 'dilemmaPile', position: 'bottom' }) : null;
    return {
      table: moved ?? table,
      record: { step: 'overcomeToPile', ...(moved ? { card: cardName(table, id!), mission: missionName(table, slot) } : {}) },
    };
  }
  if (pair === 'overcomeDilemma>beneathMission') {
    // Playing by the Rules (#2491): the dilemma the trigger's event named, while it is the face-up top card of the
    // stack, beneath the picked mission instead of its return to the dilemma pile. Its Resolve ends there, so its
    // snapshot is resolved and the press moves it no more. With no dilemma or no mission it stays, and returns.
    if (!pick || !('beneath' in pick)) return null;
    const { beneath, missionIndex } = pick;
    const id = used?.kind === 'triggerUsed' ? used.eventDilemma : undefined;
    const top = table.dilemmaStack[0];
    if (id === undefined) return null;
    if (top?.id !== id || top.face !== 'up' || !beneath.length)
      return missionIndex === undefined ? { table, record: { step: 'beneath', card: cardName(table, id) } } : null;
    if (typeof missionIndex !== 'number' || !beneath.includes(missionIndex)) return null;
    const moved = moveCards(table, [id], { to: { zone: 'missionPile', missionIndex, pile: 'underMission' } });
    if (!moved) return null;
    const attempt = moved.attempt;
    const snapshot = attempt?.revealSnapshot;
    const placed =
      attempt && snapshot?.dilemmaId === id && !snapshot.resolved
        ? { ...moved, attempt: { ...attempt, revealSnapshot: { ...snapshot, resolved: true as const } } }
        : moved;
    return { table: placed, record: { step: 'beneath', card: cardName(table, id), mission: missionName(table, missionIndex) } };
  }
  if (pair === 'fromSource>aboardShipHere' && step.of.kind === 'fromSource' && step.to.kind === 'aboardShipHere') {
    // Akritirian Detention Facility: the first cards of the bot's brig, one for each user of the cover, aboard the ship a
    // preferred card is aboard at the trigger's mission, its own mission card, else the first ship there.
    if (source === undefined) return null;
    const prefer = selectedCardsOf(step.to.prefer, used, table);
    const ships = table.missions.find((m) => m.mission?.id === source)?.ships ?? [];
    const ship = ships.find((sh) => prefer.some((id) => sh.crew?.some((c) => c.id === id))) ?? ships[0];
    const ids = ship
      ? sourceCardsOf(table, step.of.source)
          .slice(0, step.of.onePer ? selectedCardsOf(step.of.onePer, used, table).length : picks)
          .map((c) => c.id)
      : [];
    const moved = ids.length ? moveCards(table, ids, { to: { zone: 'crew', shipId: ship!.id } }) : null;
    return {
      table: moved ?? table,
      record: {
        step: 'fromBotBrig',
        cards: moved ? ids.map((id) => cardName(table, id)) : [],
        ...(moved ? { ship: cardName(table, ship!.id) } : {}),
      },
    };
  }
  if (pair === 'dilemmaPileTop>beneathEventMission' && step.of.kind === 'dilemmaPileTop') {
    // A British Tar (#2644): the top of the dilemma pile, face up, beneath the mission of the trigger's event, as the use
    // recorded it, turned face up. A short pile places what it holds; with no mission there, none.
    const slot = used?.kind === 'triggerUsed' ? used.eventMission : undefined;
    const ids = slot !== undefined && table.missions[slot]?.mission ? table.dilemmaPile.slice(0, step.of.count).map((c) => c.id) : [];
    const moved = ids.length
      ? moveCards(table, ids, { to: { zone: 'missionPile', missionIndex: slot!, pile: 'underMission' }, face: 'up' })
      : table;
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'dilemmasBeneath',
        cards: ids.map((id) => cardName(table, id)),
        ...(ids.length ? { mission: missionName(table, slot!) } : {}),
      },
    };
  }
  if (
    pair === 'dilemmaPileTop>beneathMission' &&
    step.of.kind === 'dilemmaPileTop' &&
    step.to.kind === 'beneathMission' &&
    'title' in step.to
  ) {
    // (#2839) "place the top card of the opponent on your left's dilemma pile beneath this mission": the top `count` cards,
    // face up, beneath the first slot of the player's mission of that card title, with no pick, as Kol's place of the draw
    // deck. A placed dilemma is overcome (Glossary › dilemmas, p. 17). With no such mission, or an empty pile, nothing
    // moves (Glossary › actions › Effects, p. 15).
    const slot = titledMissionOf(table, step.to.title);
    const ids = slot >= 0 ? table.dilemmaPile.slice(0, step.of.count).map((c) => c.id) : [];
    const moved = ids.length
      ? moveCards(table, ids, { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' }, face: 'up' })
      : table;
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'dilemmasBeneath',
        cards: ids.map((id) => cardName(table, id)),
        ...(ids.length ? { mission: missionName(table, slot) } : {}),
      },
    };
  }
  if (pair === 'dilemmaPileTop>beneathMission' && step.of.kind === 'dilemmaPileTop') {
    // Ja'chuq (#2734): the top of the dilemma pile, face up, beneath the mission the player picks. "A dilemma being placed
    // beneath a mission for any reason is being overcome" (Glossary › dilemmas, p. 17). An empty pile places none, and
    // needs no mission (Glossary › actions › Effects, p. 15).
    if (!pick || !('beneath' in pick)) return null;
    const { beneath, missionIndex } = pick;
    const ids = table.dilemmaPile.slice(0, step.of.count).map((c) => c.id);
    if (!ids.length || !beneath.length)
      return missionIndex === undefined ? { table, record: { step: 'dilemmasBeneath', cards: [] } } : null;
    if (typeof missionIndex !== 'number' || !beneath.includes(missionIndex)) return null;
    const moved = moveCards(table, ids, { to: { zone: 'missionPile', missionIndex, pile: 'underMission' }, face: 'up' });
    if (!moved) return null;
    return {
      table: moved,
      record: { step: 'dilemmasBeneath', cards: ids.map((id) => cardName(table, id)), mission: missionName(table, missionIndex) },
    };
  }
  if (pair === 'drawDeckTop>drawDeckBottom' && step.of.kind === 'drawDeckTop') {
    // Vendetta (#2554): the top of the draw deck to its bottom, as the draw deck holds; the record counts them, as a place
    // of the hand on the bottom does.
    const ids = table.drawDeck.slice(0, step.of.count).map((c) => c.id);
    const moved = ids.length ? moveCards(table, ids, { to: 'drawDeck', position: 'bottom' }) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'bottom', count: ids.length } };
  }
  if (pair === 'drawDeckTop>onThis' && step.of.kind === 'drawDeckTop') {
    // Rule of Acquisition #102, Learning Curve: the top of the draw deck, one card at a time, onto the trigger's card in
    // the core. A card no longer in the core takes none; a short draw deck places what it holds.
    if (source === undefined) return null;
    let next = table;
    const placed: string[] = [];
    while (placed.length < step.of.count && next.drawDeck.length && next.core.some((c) => c.id === source)) {
      const top = next.drawDeck[0];
      const moved = moveCards(next, [top.id], { to: { zone: 'on', targetId: source } });
      if (!moved) break;
      next = moved;
      placed.push(cardName(table, top.id));
    }
    return { table: next, record: { step: 'topOnThis', cards: placed } };
  }
  if (pair === 'costShip>shipRow' || pair === 'yourShip>shipRow') {
    // Geordi La Forge Battleship Engineer (#2021), Exceed Engine Output's picked ship (#2559): the ship, with its crew and the cards on it, to the ship row of the
    // picked mission. A placement is no move, so the ship's used Range stays as it was. With no ship or no mission the
    // stage takes no mission and places nothing.
    if (!pick || !('ship' in pick)) return null;
    const { ship, missions, missionIndex } = pick;
    if (!ship || !missions.length) return missionIndex === undefined ? { table, record: { step: 'place' } } : null;
    if (typeof missionIndex !== 'number' || !missions.includes(missionIndex)) return null;
    const moved = moveCards(table, [ship], { to: { zone: 'shipRow', missionIndex } });
    if (!moved) return null;
    const placed: TableState = { ...moved };
    if (table.rangeUsed) placed.rangeUsed = table.rangeUsed;
    else delete placed.rangeUsed;
    // A ship of `yourShip` (#2674): its id too, for a place of its crew in a later stage (`placedShipCrew`).
    return {
      table: placed,
      record: {
        step: 'place',
        ship: cardName(table, ship),
        mission: cardName(placed, placed.missions[missionIndex].mission!.id),
        ...(pair === 'yourShip>shipRow' ? { shipId: ship } : {}),
      },
    };
  }
  if (pair === 'atOneMission>aboardShipThere' && step.of.kind === 'atOneMission') {
    // Invasive Transporters, Dimensional Shifting (#2623): the cards the player picks at one mission, any number of
    // them, aboard the ship the player picks there (`at`). A place, so no Range is used and no cost paid (Glossary › play
    // and place, p. 18). With no such ship, or none picked, nothing moves.
    // Robin Lefler Mission Specialist (#3056): the verb beam, the stopped personnel at the order's mission aboard a ship
    // there, or down to the mission with no ship picked (`orDown`).
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const { missionIndex, shipId } = pick.at ?? {};
    const none = { table, record: { step: 'atHeadquarters' as const, cards: [], from: 'play' as const } };
    const targets = atOneMissionShips(table, step.of, step.to, source);
    if (!targets.length) return missionIndex === undefined && !pick.ids.length ? none : null;
    if (typeof missionIndex !== 'number' || (shipId !== undefined && typeof shipId !== 'string')) return null;
    if (!targets.some((t) => t.missionIndex === missionIndex && t.ship?.id === shipId)) return null;
    const candidates = atOneMissionCandidates(table, step.of, missionIndex, shipId);
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || !ids.every((id) => candidates.some((c) => c.id === id))) return null;
    const moved = ids.length
      ? moveCards(table, ids as string[], {
          to: shipId === undefined ? { zone: 'missionPile', missionIndex, pile: 'awayTeam' } : { zone: 'crew', shipId },
        })
      : table;
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'atHeadquarters',
        cards: (ids as string[]).map((id) => cardName(table, id)),
        from: 'play',
        ...(shipId === undefined ? {} : { ship: cardName(table, shipId) }),
        mission: missionName(table, missionIndex),
      },
    };
  }
  if (pair === 'drawDeckTop>beneathMission' && step.of.kind === 'drawDeckTop' && step.to.kind === 'beneathMission' && 'title' in step.to) {
    // Kol (#2909): "place the top card of your deck beneath your {Ferenginar}", the top `count` cards beneath the first
    // slot of the player's mission of that card title, as Oo-mox's place. With no such mission, or an empty draw deck,
    // nothing moves (Glossary › actions › Effects, p. 15).
    const slot = titledMissionOf(table, step.to.title);
    const ids = slot >= 0 ? table.drawDeck.slice(0, step.of.count).map((c) => c.id) : [];
    const moved = ids.length ? moveCards(table, ids, { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' } }) : table;
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'cardsBeneath',
        cards: ids.map((id) => cardName(table, id)),
        ...(slot >= 0 ? { mission: missionName(table, slot) } : {}),
      },
    };
  }
  if (pair === 'fromHand>beneathMission' && step.of.kind === 'fromHand' && step.to.kind === 'beneathMission' && 'title' in step.to) {
    // Obol (#2909): "place a card from hand beneath your Ferenginar", the cards the player picks, 0 to `count` with
    // `upTo`, beneath the first slot of the player's mission of that card title. With none, the hand offers no candidate
    // and the place has no effect (Glossary › actions › Effects, p. 15).
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const n = handCount(step.of, pick.candidates.length);
    if (ids.length !== pick.ids.length || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    if (step.of.upTo ? ids.length > n : ids.length !== n) return null;
    const slot = titledMissionOf(table, step.to.title);
    const picked = slot >= 0 ? (ids as string[]) : [];
    const moved = picked.length
      ? moveCards(table, picked, { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' } })
      : table;
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'cardsBeneath',
        cards: picked.map((id) => cardName(table, id)),
        ...(slot >= 0 ? { mission: missionName(table, slot) } : {}),
      },
    };
  }
  if (pair === 'fromHand>drawDeckTop' && step.of.kind === 'fromHand') {
    // William Gardner (#2909): "place a card from hand on top of its owner's deck", the cards the player picks, `count`
    // of them or the whole hand when it holds fewer, the first picked on top. The hand's cards are the player's own.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const n = handCount(step.of, pick.candidates.length);
    if (ids.length !== pick.ids.length || ids.length !== n || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    const moved = n ? placeOnDrawDeckTop(table, ids as string[]) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'bottom', count: n, top: true } };
  }
  if (pair === 'fromHand>aboardThis' && step.of.kind === 'fromHand') {
    // U.S.S. Voyager Home Away From Home, U.S.S. Bellerophon Conference Host (#2909): "When you play this ship, you may
    // place … from your hand aboard this ship", the cards the player picks, 0 to `count` with `upTo`, into the crew of
    // the played ship. A place is no play (Glossary › play and place, p. 18): no cost. With the ship gone, nothing moves.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const n = handCount(step.of, pick.candidates.length);
    if (ids.length !== pick.ids.length || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    if (step.of.upTo ? ids.length > n : ids.length !== n) return null;
    const ship = source === undefined ? undefined : table.missions.flatMap((slot) => slot.ships).find((c) => c.id === source);
    if (!ids.length || !ship) return { table, record: { step: 'atHeadquarters', cards: [] } };
    const picked = ids as string[];
    const moved = moveCards(table, picked, { to: { zone: 'crew', shipId: ship.id } });
    if (!moved) return null;
    return {
      table: moved,
      record: { step: 'atHeadquarters', cards: picked.map((id) => cardName(table, id)), ship: cardName(table, ship.id) },
    };
  }
  if (pair === 'fromHand>drawDeckBottom' && step.of.kind === 'fromHand') {
    // Miracle Working, Optimism (#2354): the cards of the hand the player picks, `count` of them or the whole hand when
    // it holds fewer, one after another to the bottom of the draw deck, so the last picked is at the very bottom.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const n = handCount(step.of, pick.candidates.length);
    if (ids.length !== pick.ids.length || ids.length !== n || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    const moved = n ? moveCards(table, ids as string[], { to: 'drawDeck', position: 'bottom' }) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'bottom', count: n } };
  }
  if (pair === 'fromHand>onThis' && step.of.kind === 'fromHand') {
    // Watch Dog (#2516): "Order - Place an interrupt from hand on this event." The cards of the hand the player picks,
    // `count` of them or all that pass the test when fewer do, onto the order's card while it is in the core: its
    // `placedOn`. Glossary › play and place (p. 18): "If a card you place on an event comes from anywhere under a player's
    // command, it remains under that player's command", and it is not played. A pick of none places none.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const n = handCount(step.of, pick.candidates.length);
    if (ids.length !== pick.ids.length || ids.length !== n || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    if (!n) return { table, record: { step: 'handOnThis', cards: [] } };
    if (source === undefined || !table.core.some((c) => c.id === source)) return null;
    const moved = moveCards(table, ids as string[], { to: { zone: 'on', targetId: source } });
    if (!moved) return null;
    return {
      table: moved,
      record: { step: 'handOnThis', cards: (ids as string[]).map((id) => cardName(table, id)), on: cardName(table, source) },
    };
  }
  if (pair === 'selected>onThis' && step.of.kind === 'selected') {
    // Holding Cell (#2696): each card of the selector, the copies of the named personnel the player commands, stopped
    // ones too, onto the ability's own card while it is in the core: its `placedOn`, with no pick. A personnel's
    // equipment stays where it was, and a crew stays aboard its ship. With no card, the place has no effect.
    if (source === undefined || !table.core.some((c) => c.id === source)) return { table, record: { step: 'inPlayOnThis', cards: [] } };
    const ids = selectedCardsOf(step.of.of, used, table, source);
    if (!ids.length) return { table, record: { step: 'inPlayOnThis', cards: [] } };
    const moved = moveCards(table, ids, { to: { zone: 'on', targetId: source } });
    if (!moved) return null;
    return { table: moved, record: { step: 'inPlayOnThis', cards: ids.map((id) => cardName(table, id)), on: cardName(table, source) } };
  }
  if (pair === 'selected>discardPile' && step.of.kind === 'selected') {
    // Genesis Planet (#2857): each card of the selector, the away team on the planet, stopped ones too, into "their
    // owner's discard pile", with no pick. "Place" is no kill and no destroy. With no card, the place moves nothing.
    const ids = selectedCardsOf(step.of.of, used, table, source);
    const moved = ids.length ? moveCards(table, ids, { to: 'discard' }) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'inPlayToDiscard', cards: ids.map((id) => cardName(table, id)) } };
  }
  if (pair === 'selected>drawDeck' && step.of.kind === 'selected') {
    // Katherine Pulaski Chief Medical Officer (#2880): each personnel of the selector still in an away team or a crew into
    // the draw deck, with no pick, which the row's `shuffle` after it shuffles. With none there, the place moves nothing.
    const groups = table.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((sh) => sh.crew ?? [])]);
    const ids = selectedCardsOf(step.of.of, used, table, source).filter((id) => groups.some((c) => c.id === id));
    const moved = ids.length ? moveCards(table, ids, { to: 'drawDeck' }) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'inPlayToDeck', cards: ids.map((id) => cardName(table, id)) } };
  }
  if (pair === 'selected>drawDeckBottom' && step.of.kind === 'selected') {
    // Eleven of Eighteen Augmentation Drone (#2950): the interrupt of the trigger's `played` event, the one the use named
    // (`eventSubject`), on the bottom of the draw deck. While it resolves it is marked to go there when its resolve ends
    // (`ResolvingInProgress.toDeckBottom`), in place of the discard pile, so its text still resolves; once in the discard
    // pile, it goes there now. Gone from both, or removed from the game, it stays.
    let next = table;
    const placed: string[] = [];
    for (const id of selectedCardsOf(step.of.of, used, table, source)) {
      if (next.resolving.some((c) => c.id === id)) {
        const records = next.effect?.resolving ?? [];
        const marked = records.some((r) => r.id === id)
          ? records.map((r) => (r.id === id ? { ...r, toDeckBottom: true as const } : r))
          : [...records, { id, steps: [], toDeckBottom: true as const }];
        next = withResolvingInProgress(next, marked);
        placed.push(id);
      } else if (next.discard.some((c) => c.id === id && !c.removedFromGame)) {
        const moved = moveCards(next, [id], { to: 'drawDeck', position: 'bottom' });
        if (!moved) return null;
        next = moved;
        placed.push(id);
      }
    }
    return { table: next, record: { step: 'inPlayToDeck', cards: placed.map((id) => cardName(table, id)), bottom: true } };
  }
  if (pair === 'selected>headquarters' && step.of.kind === 'selected' && step.to.kind === 'headquarters') {
    // Phlox Alien Physiologist (#2881): the personnel of the trigger's event the use named (`eventSubject`), out of the
    // group he or she is in, on the first headquarters destination that admits him or her (`headquartersDestinationsOf`), as Common
    // Ground's place from hand goes to the first. A place, not a play: no cost. With no destination nothing moves.
    // Medical Teams (#2959): the personnel that were on the destroyed event (`wasOnThis`), out of the discard pile.
    const ids = selectedCardsOf(step.of.of, used, table, source);
    const cards = ids.flatMap((id) => findInstanceAnywhere(table, id)?.instance ?? []);
    const from = ids.length && ids.every((id) => table.discard.some((c) => c.id === id)) ? 'discardPile' : 'play';
    const [to] = cards.length ? headquartersDestinationsOf(table, cards, hqOptsOf(step.to)) : [];
    if (!to) return { table, record: { step: 'atHeadquarters', cards: [], from } };
    const moved = moveCards(table, ids, {
      to:
        to.kind === 'headquarters'
          ? { zone: 'missionPile', missionIndex: to.missionIndex, pile: 'awayTeam' }
          : { zone: 'crew', shipId: to.shipId },
    });
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'atHeadquarters',
        cards: ids.map((id) => cardName(table, id)),
        from,
        ...(to.kind === 'headquarters' ? { mission: missionName(table, to.missionIndex) } : { ship: cardName(table, to.shipId) }),
      },
    };
  }
  if (pair === 'selected>aboardShipThere' && step.of.kind === 'selected') {
    // Emergency Transport Unit (#2881): the personnel of the trigger's event the use named, aboard a ship the player
    // commands at the mission he or she is at (`shipsThereFor`): the one there, or the player's pick of several (`at`).
    // A place, so no Range is used (Glossary › play and place, p. 18). With no such ship nothing moves.
    const [id] = selectedCardsOf(step.of.of, used, table, source);
    const ships = shipsThereFor(table, id);
    if (!ships.length) return { table, record: { step: 'atHeadquarters', cards: [], from: 'play' } };
    const shipId = pick && 'ids' in pick ? pick.at?.shipId : undefined;
    const to = shipId === undefined && ships.length === 1 ? ships[0] : ships.find((s) => s.ship.id === shipId);
    if (!to) return null;
    const aboard = to.ship.crew?.some((c) => c.id === id);
    const moved = aboard ? table : moveCards(table, [id], { to: { zone: 'crew', shipId: to.ship.id } });
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'atHeadquarters',
        cards: [cardName(table, id)],
        from: 'play',
        ship: cardName(table, to.ship.id),
        mission: missionName(table, to.missionIndex),
      },
    };
  }
  if (pair === 'fromSource>headquarters' && step.of.kind === 'fromSource') {
    // Rescue Captives (#2548): the first cards of the source, one for each card the discard before it took (`picks`),
    // on the headquarters destination the player picks (`at`), the first by default. With no destination nothing moves.
    const count = step.of.onePer ? selectedCardsOf(step.of.onePer, used, table).length : picks;
    const cards = sourceCardsOf(table, step.of.source).slice(0, count);
    const destinations = cards.length ? headquartersDestinationsOf(table, cards) : [];
    const at = pick && 'ids' in pick ? pick.at : undefined;
    const to =
      at?.missionIndex !== undefined
        ? destinations.find((d) => d.kind === 'headquarters' && d.missionIndex === at.missionIndex)
        : at?.shipId !== undefined
          ? destinations.find((d) => d.kind === 'aboard' && d.shipId === at.shipId)
          : destinations[0];
    if (!to)
      return at?.missionIndex !== undefined || at?.shipId !== undefined ? null : { table, record: { step: 'atHeadquarters', cards: [] } };
    const ids = cards.map((c) => c.id);
    const moved = moveCards(table, ids, {
      to:
        to.kind === 'headquarters'
          ? { zone: 'missionPile', missionIndex: to.missionIndex, pile: 'awayTeam' }
          : { zone: 'crew', shipId: to.shipId },
    });
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'atHeadquarters',
        cards: ids.map((id) => cardName(table, id)),
        ...(to.kind === 'headquarters' ? { mission: missionName(table, to.missionIndex) } : { ship: cardName(table, to.shipId) }),
      },
    };
  }
  if (pair === 'fromHand>headquarters' && step.of.kind === 'fromHand' && step.to.kind === 'headquarters') {
    // Common Ground (#2547): the card of the hand the player picks, 0 to `count` with `upTo`, on the headquarters
    // destination the player picks (`at`), the first by default. A place, not a play: no cost, and no `played` event.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const n = handCount(step.of, pick.candidates.length);
    if (ids.length !== pick.ids.length || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    if (step.of.upTo ? ids.length > n : ids.length !== n) return null;
    if (!ids.length) return { table, record: { step: 'atHeadquarters', cards: [] } };
    const picked = ids as string[];
    const cards = picked.map((id) => table.hand.find((c) => c.id === id)!);
    const destinations = headquartersDestinationsOf(table, cards, hqOptsOf(step.to));
    const at = pick.at;
    const to =
      at?.missionIndex !== undefined
        ? destinations.find((d) => d.kind === 'headquarters' && d.missionIndex === at.missionIndex)
        : at?.shipId !== undefined
          ? destinations.find((d) => d.kind === 'aboard' && d.shipId === at.shipId)
          : destinations[0];
    if (!to) return null;
    const moved = moveCards(table, picked, {
      to:
        to.kind === 'headquarters'
          ? { zone: 'missionPile', missionIndex: to.missionIndex, pile: 'awayTeam' }
          : { zone: 'crew', shipId: to.shipId },
    });
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'atHeadquarters',
        cards: picked.map((id) => cardName(table, id)),
        ...(to.kind === 'headquarters' ? { mission: missionName(table, to.missionIndex) } : { ship: cardName(table, to.shipId) }),
      },
    };
  }
  if (pair === 'fromHand>aboardShip' && step.of.kind === 'fromHand' && step.to.kind === 'aboardShip') {
    // Forcing Their Way (#2605): the card of the hand the player picks, aboard the player's ship of the card title. With
    // no such ship the hand offers no candidate, and the place has no effect (Glossary › actions › Effects, p. 15).
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const n = handCount(step.of, pick.candidates.length);
    if (ids.length !== pick.ids.length || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    if (step.of.upTo ? ids.length > n : ids.length !== n) return null;
    const ship = aboardShipOf(table, step.to);
    if (!ids.length || !ship) return { table, record: { step: 'atHeadquarters', cards: [] } };
    const picked = ids as string[];
    const moved = moveCards(table, picked, { to: { zone: 'crew', shipId: ship.id } });
    if (!moved) return null;
    return {
      table: moved,
      record: { step: 'atHeadquarters', cards: picked.map((id) => cardName(table, id)), ship: cardName(table, ship.id) },
    };
  }
  if (
    (pair === 'pickedFromSource>drawDeck' || pair === 'pickedFromSource>drawDeckTop' || pair === 'pickedFromSource>drawDeckBottom') &&
    step.of.kind === 'pickedFromSource'
  ) {
    // Three of Nine Tactician Drone (#2015): 0 to `upTo` picked cards into the draw deck, which the row's `shuffle` after
    // it shuffles. Duranja (#2190): on top of the draw deck, with no shuffle. A pick of 0 places none.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length > step.of.upTo || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
      return null;
    // Symbol of Devotion (#2619): exactly `upTo`, or each candidate when fewer; with none the place has no effect.
    if (step.of.exactly && ids.length !== Math.min(step.of.upTo, pick.candidates.length)) return null;
    const picked = ids as string[];
    // Lasting Peace (#2620): as many of the one kind as of the other.
    if (
      !equallySplit(
        step.of,
        pick.candidates.filter((c) => picked.includes(c.id)),
      )
    )
      return null;
    // Old Feelings, Signs of Sentience (#2402): on the bottom of the draw deck.
    const position =
      step.to.kind === 'drawDeckTop'
        ? { position: 'top' as const }
        : step.to.kind === 'drawDeckBottom'
          ? { position: 'bottom' as const }
          : {};
    const moved = moveCards(table, picked, { to: 'drawDeck', ...position });
    if (!moved) return null;
    // Kira Nerys's source (#2264, #2318), the bot's brig, is named apart from the discard pile's cards.
    const fromBrig = picked.filter((id) => table.botBrig.some((c) => c.id === id));
    return {
      table: moved,
      record: {
        step: 'fromDiscard',
        cards: picked.map((id) => cardName(table, id)),
        ...(step.to.kind === 'drawDeckTop'
          ? { to: 'deckTop' as const }
          : step.to.kind === 'drawDeckBottom'
            ? { to: 'deckBottom' as const }
            : {}),
        ...(fromBrig.length ? { fromBotBrig: fromBrig.map((id) => cardName(table, id)) } : {}),
        // Lustful Distraction (#2403): an event from play, not from the discard pile; Symbol of Devotion (#2619): a personnel.
        ...(step.of.source.kind === 'eventsInPlay' || step.of.source.kind === 'commandedPersonnel' ? { fromPlay: true as const } : {}),
      },
    };
  }
  if (pair === 'pickedFromSource>discardPile' && step.of.kind === 'pickedFromSource') {
    // Beta Cassius, Cardassian Outskirts (#2822): the picked cards in play into "their owner's discard pile", exactly
    // `upTo` or 0 to `upTo`. With no candidate the place has no effect (Glossary › actions › Effects, p. 15).
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as string[])];
    const most = Math.min(step.of.upTo, pick.candidates.length);
    if (ids.length !== pick.ids.length || ids.length > most || (step.of.exactly && ids.length !== most)) return null;
    if (!ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    const moved = ids.length ? moveCards(table, ids, { to: 'discard' }) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'inPlayToDiscard', cards: ids.map((id) => cardName(table, id)) } };
  }
  if (pair === 'pickedFromSource>aboardShip' && step.of.kind === 'pickedFromSource' && step.to.kind === 'aboardShip') {
    // Juel Ducane Above Reproach (#2910): 0 to `upTo` cards of the source the player picks, aboard the player's ship of
    // `AboardShipTo` (`aboardShipOf`). With no such ship the candidates are none (`pickedFromSourceCandidates`), and the
    // place has no effect (Glossary › actions › Effects, p. 15).
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length > step.of.upTo || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
      return null;
    const ship = aboardShipOf(table, step.to);
    const from = step.of.source.kind === 'discardPile' ? ({ from: 'discardPile' } as const) : {};
    if (!ids.length || !ship) return { table, record: { step: 'atHeadquarters', cards: [], ...from } };
    const picked = ids as string[];
    const moved = moveCards(table, picked, { to: { zone: 'crew', shipId: ship.id } });
    if (!moved) return null;
    return {
      table: moved,
      record: { step: 'atHeadquarters', cards: picked.map((id) => cardName(table, id)), ...from, ship: cardName(table, ship.id) },
    };
  }
  if (pair === 'pickedFromSource>presentWithThis' && step.of.kind === 'pickedFromSource') {
    // Markus Forbes Extraction Specialist (#3055): one to `upTo` cards of the source the player picks while it holds one,
    // into the away team or crew of the ability's own card, "present with this personnel". With no card, or the ability's
    // card in no away team or crew, nothing moves (Glossary › actions › Effects, p. 15).
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length > step.of.upTo || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
      return null;
    const at = source === undefined ? null : findInstanceAnywhere(table, source);
    const group = at && typeof at.zone === 'object' && (at.zone.zone === 'crew' || at.zone.zone === 'missionPile') ? at.zone : null;
    const from = step.of.source.kind === 'brig' ? ({ from: 'brig' } as const) : {};
    if (!ids.length && group && pick.candidates.length) return null;
    if (!ids.length || !group) return { table, record: { step: 'atHeadquarters', cards: [], ...from } };
    const picked = ids as string[];
    const moved = moveCards(table, picked, { to: group });
    if (!moved) return null;
    const slot =
      group.zone === 'missionPile' ? group.missionIndex : table.missions.findIndex((m) => m.ships.some((s) => s.id === group.shipId));
    return {
      table: moved,
      record: {
        step: 'atHeadquarters',
        cards: picked.map((id) => cardName(table, id)),
        ...from,
        ...(group.zone === 'crew' ? { ship: cardName(table, group.shipId) } : {}),
        ...(slot >= 0 ? { mission: missionName(table, slot) } : {}),
      },
    };
  }
  if (pair === 'pickedFromSource>shipRow' && step.of.kind === 'pickedFromSource' && step.to.kind === 'shipRow' && step.to.here) {
    // Joaquin Superhuman Lieutenant (#3056): "take a ship from your discard pile and place it at this mission", 0 to
    // `upTo` ships the player picks, on the ship row of the mission the order's own card is at. A place, so the ship is
    // not played and no cost is paid (Glossary › play and place, p. 18). With `becomes`, "(it becomes [NA])", the
    // affiliation is kept on it. With no card or no such mission the place has no effect (Glossary › actions › Effects,
    // p. 15).
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length > step.of.upTo || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
      return null;
    const slot = source === undefined ? undefined : missionOfCard(table, source);
    if (!ids.length || slot === undefined || !table.missions[slot].mission) return { table, record: { step: 'place' } };
    const picked = ids as string[];
    const moved = moveCards(table, picked, { to: { zone: 'shipRow', missionIndex: slot } });
    if (!moved) return null;
    const becomes = step.becomes;
    const kept = becomes
      ? picked.reduce((t, id) => tableReducer(t, { type: 'setKeptAffiliation', id, affiliation: becomes }), moved)
      : moved;
    return {
      table: kept,
      record: {
        step: 'place',
        ship: cardName(table, picked[0]),
        mission: missionName(table, slot),
        shipId: picked[0],
        ...(becomes ? { becomes } : {}),
      },
    };
  }
  if (pair === 'pickedFromSource>headquarters' && step.of.kind === 'pickedFromSource' && step.to.kind === 'headquarters') {
    // Ambitious Intellect (#2637): "Place a captive you command on your headquarters mission." The card of the source the
    // player picks, one to `upTo` while the source holds one, on the headquarters destination the player picks (`at`),
    // the first by default. With no card or no destination the place has no effect (Glossary › actions › Effects, p. 15).
    const from = step.of.source.kind === 'brig' ? ({ from: 'brig' } as const) : {};
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length > step.of.upTo || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
      return null;
    if (!ids.length) return pick.candidates.length ? null : { table, record: { step: 'atHeadquarters', cards: [], ...from } };
    const picked = ids as string[];
    const cards = picked.map((id) => pick.candidates.find((c) => c.id === id)!);
    const destinations = headquartersDestinationsOf(table, cards, hqOptsOf(step.to));
    const at = pick.at;
    const to =
      at?.missionIndex !== undefined
        ? destinations.find((d) => d.kind === 'headquarters' && d.missionIndex === at.missionIndex)
        : at?.shipId !== undefined
          ? destinations.find((d) => d.kind === 'aboard' && d.shipId === at.shipId)
          : destinations[0];
    if (!to)
      return at?.missionIndex !== undefined || at?.shipId !== undefined
        ? null
        : { table, record: { step: 'atHeadquarters', cards: [], ...from } };
    const moved = moveCards(table, picked, {
      to:
        to.kind === 'headquarters'
          ? { zone: 'missionPile', missionIndex: to.missionIndex, pile: 'awayTeam' }
          : { zone: 'crew', shipId: to.shipId },
    });
    if (!moved) return null;
    return {
      // Condition Captive (#2605): "You now command that personnel."
      table: step.takesCommand ? commandedByPlayer(moved, picked) : moved,
      record: {
        step: 'atHeadquarters',
        cards: picked.map((id) => cardName(table, id)),
        ...from,
        ...(to.kind === 'headquarters' ? { mission: missionName(table, to.missionIndex) } : { ship: cardName(table, to.shipId) }),
      },
    };
  }
  if (pair === 'pickedFromSource>dilemmaPileBottom' && step.of.kind === 'pickedFromSource') {
    // Second Breakfast (#2657): 0 to `upTo` of the drawn dilemmas back to the bottom of the dilemma pile, face up, where
    // 2.d puts the dilemmas not chosen ("places the rest face up on the bottom of the dilemma pile", Glossary ›
    // attempting missions, p. 16), in the order picked. A pick of 0 places none.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length > step.of.upTo || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
      return null;
    // Sarek Logical Being (#2912): exactly one while one is there; with none the place has no effect.
    if (step.of.exactly && ids.length !== Math.min(step.of.upTo, pick.candidates.length)) return null;
    const picked = ids as string[];
    const moved = picked.length ? moveCards(table, picked, { to: 'dilemmaPile', position: 'bottom' }) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'fromDiscard', cards: picked.map((id) => cardName(table, id)), to: 'dilemmaPileBottom' } };
  }
  if (pair === 'pickedFromSource>joinsAttempt' && step.of.kind === 'pickedFromSource') {
    // Accession (#2401): 0 to `upTo` picked cards of the discard pile into the attempting group, so they join the
    // attempt in progress. With no attempt nothing moves. A pick of 0 places none.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length > step.of.upTo || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
      return null;
    const zone = attemptGroupZone(table);
    const picked = zone ? (ids as string[]) : [];
    const moved = picked.length ? moveCards(table, picked, { to: zone! }) : table;
    if (!moved) return null;
    // Surprise Audit (#2600): from beneath a mission of a title, which the record names for the log.
    const beneath = step.of.source.kind === 'beneathMission' ? { fromBeneath: step.of.source.title } : {};
    return { table: moved, record: { step: 'fromDiscard', cards: picked.map((id) => cardName(table, id)), to: 'attempt', ...beneath } };
  }
  if (pair === 'thisCard>joinsAttempt') {
    // Jeremiah Hayes Diligent Major (#2982): the trigger's own personnel, in an away team or a crew at another mission,
    // into the attempting group, so he joins the attempt in progress. With no attempt, or the card in no other group,
    // nothing moves. The record names the mission he left.
    if (source === undefined) return null;
    const zone = attemptGroupZone(table);
    const from = table.missions.findIndex(
      (m) => m.awayTeam.some((c) => c.id === source) || m.ships.some((s) => s.crew?.some((c) => c.id === source)),
    );
    const here = !!zone && from >= 0 && from !== table.attempt?.missionIndex;
    const moved = here ? moveCards(table, [source], { to: zone! }) : table;
    if (!moved) return null;
    return {
      table: here ? withJoinedFacing(moved, [source]) : moved,
      record: {
        step: 'fromDiscard',
        cards: here ? [cardName(table, source)] : [],
        to: 'attempt',
        fromMission: from >= 0 ? missionName(table, from) : '',
      },
    };
  }
  if (pair === 'placedShipCrew>joinsAttempt') {
    // Warp Speed Transfer (#2674): the one personnel the player picks from the crew of the placed ship, aboard the ship
    // attempting the mission, so "That personnel joins the mission attempt". With no candidate, or no attempt, nothing
    // moves.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length !== Math.min(1, pick.candidates.length)) return null;
    if (!ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    const zone = attemptGroupZone(table);
    const picked = zone ? (ids as string[]) : [];
    // The ship's name for the log, "" with no ship placed.
    const fromShip = pick.fromShip ? cardName(table, pick.fromShip) : '';
    const moved = picked.length ? moveCards(table, picked, { to: zone! }) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'fromDiscard', cards: picked.map((id) => cardName(table, id)), to: 'attempt', fromShip } };
  }
  if (pair === 'unchosenDilemmas>onThis' && step.of.kind === 'unchosenDilemmas') {
    // Storage Compartment, Heightened Perception: the picked unchosen dilemmas, from the dilemma pile onto the trigger's
    // card, which must still be in the core. A pick of 0 places none.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const max = step.of.upTo === 'any' ? pick.candidates.length : step.of.upTo;
    if (ids.length !== pick.ids.length || ids.length > max || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    const picked = ids as string[];
    if (!picked.length) return { table, record: { step: 'unchosenOnThis', cards: [] } };
    if (source === undefined || !table.core.some((c) => c.id === source)) return null;
    const moved = moveCards(table, picked, { to: { zone: 'on', targetId: source } });
    if (!moved) return null;
    return { table: moved, record: { step: 'unchosenOnThis', cards: picked.map((id) => cardName(table, id)) } };
  }
  return null;
}

/**
 * The cards of `revealed` a place of the cards revealed this way (`of`) puts beneath the mission at `missionIndex`
 * (#2548): with `couldBeFacedThere`, the dilemmas that could be faced there, of the mission's type or dual
 * (`unchosenTypeTakes`), none at a headquarters mission; with `maxCost` (#2841), only those of that printed cost or less.
 * Only the dilemmas still on the dilemma pile, and none with no mission.
 */
export function revealedBeneathCandidates(
  table: TableState,
  revealed: CardInstance[],
  missionIndex: number | undefined,
  of: RevealedThisWayOf,
): CardInstance[] {
  const card = missionIndex === undefined ? undefined : table.missions[missionIndex]?.mission?.card;
  if (!card) return [];
  const type = String(card.missiontype ?? '').toLowerCase();
  const dilemmaTypes = type === 'p' ? (['planet'] as const) : type === 's' ? (['space'] as const) : null;
  if (of.couldBeFacedThere && !dilemmaTypes) return [];
  return revealed.filter(
    (c) =>
      table.dilemmaPile.some((p) => p.id === c.id) &&
      String(c.card?.type ?? '').toLowerCase() === 'dilemma' &&
      (!of.couldBeFacedThere || unchosenTypeTakes({ dilemmaTypes: [...dilemmaTypes!] }, c.card)) &&
      (of.maxCost === undefined || printedCost(c.card) <= of.maxCost),
  );
}

/**
 * Field Studies (#2548): "Place face up beneath that mission any dilemmas that could be faced there." The cards
 * revealed this way that `of` takes (`revealedBeneathCandidates`), here those that could be faced at the mission the
 * player picks among `missions` (`placeBeneathMissionsOf`), the first by default, move beneath it; the rest stay on the
 * dilemma pile, in the order they were. With no mission, none moves. Null when the pick is no candidate. The reveal's
 * record names the cards and the mission.
 */
export function placeRevealedBeneath(
  table: TableState,
  revealed: CardInstance[],
  missions: number[],
  missionIndex: unknown,
  of: RevealedThisWayOf,
): { table: TableState; cards: string[]; mission?: string } | null {
  if (missionIndex !== undefined && (typeof missionIndex !== 'number' || !missions.includes(missionIndex))) return null;
  const slot = missionIndex ?? missions[0];
  const cards = revealedBeneathCandidates(table, revealed, slot, of);
  if (slot === undefined) return { table, cards: [] };
  const moved = cards.length
    ? moveCards(
        table,
        cards.map((c) => c.id),
        { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' }, face: 'up' },
      )
    : table;
  if (!moved) return null;
  return { table: moved, cards: cards.map((c) => cardName(table, c.id)), mission: missionName(table, slot) };
}

/**
 * Moves the downloaded card `id` to the place destination `to` (#2320), `holder` the trigger's own card: the table
 * after it and the words of the download's record, "in the core", or null when the destination is not there or not one
 * a download takes here. `onThis`: on the holder, wherever it is on the table (#2153); `presentWithThis`: into the
 * holder's away team or crew (#2264); `beneathMission` of a card title (#2538, Quark's Advice): beneath the first slot of
 * the player's mission of that title, as Oo-mox's place, and none without one; `hand`: a route of an `each` download
 * (#2538, Call of the Nagus's "place the other personnel in your hand").
 */
export function placeDownloaded(
  table: TableState,
  id: string,
  to: PlaceTo | { kind: 'hand' },
  holder: string | undefined,
): { table: TableState; placed: string; shipId?: string } | null {
  const at = holder === undefined ? null : findInstanceAnywhere(table, holder);
  const moved = (next: TableState | null, placed: string) => (next ? { table: next, placed } : null);
  switch (to.kind) {
    case 'core':
      return moved(moveCards(table, [id], { to: 'core' }), 'in the core');
    case 'discardPile':
      return moved(moveCards(table, [id], { to: 'discard' }), 'in the discard pile');
    case 'hand':
      return moved(moveCards(table, [id], { to: 'hand' }), INTO_THE_HAND);
    // One-Upsmanship (#2603): "then shuffle that card … into their owners' decks", with the stage's shuffle after it.
    case 'drawDeck':
      return moved(moveCards(table, [id], { to: 'drawDeck' }), BACK_INTO_THE_DRAW_DECK);
    case 'beneathMission': {
      if (!('title' in to)) return null;
      const title = to.title.toLowerCase();
      const slot = table.missions.findIndex((m) => !!m.mission?.card && rowCardTitleOf(m.mission.card) === title);
      return slot < 0
        ? null
        : moved(
            moveCards(table, [id], { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' } }),
            `beneath ${missionName(table, slot)}`,
          );
    }
    case 'onThis':
      return at
        ? moved(moveCards(table, [id], { to: { zone: 'on', targetId: at.instance.id } }), `on ${cardName(table, at.instance.id)}`)
        : null;
    // A Royal Welcome (#2698): "place him or her at your headquarters mission where that personnel could be played", the
    // first destination of `headquartersDestinationsOf`; with none the download is refused, and its candidates are only
    // the cards that have one (`downloadHeadquartersTakes`).
    case 'headquarters': {
      const card = table.drawDeck.find((c) => c.id === id);
      const [dest] = card ? headquartersDestinationsOf(table, [card], hqOptsOf(to)) : [];
      if (!dest) return null;
      return dest.kind === 'headquarters'
        ? moved(
            moveCards(table, [id], { to: { zone: 'missionPile', missionIndex: dest.missionIndex, pile: 'awayTeam' } }),
            `at ${missionName(table, dest.missionIndex)}`,
          )
        : moved(moveCards(table, [id], { to: { zone: 'crew', shipId: dest.shipId } }), `aboard ${cardName(table, dest.shipId)}`);
    }
    // Sector 21396 Commandeer Prototype (#2823): "place it here", the ship row of the trigger's own mission.
    case 'shipRow': {
      const slot = to.here ? table.missions.findIndex((m) => m.mission?.id === holder) : -1;
      if (slot < 0) return null;
      const next = moveCards(table, [id], { to: { zone: 'shipRow', missionIndex: slot } });
      return next ? { table: next, placed: `at ${missionName(table, slot)}`, shipId: id } : null;
    }
    case 'presentWithThis': {
      const group = at && typeof at.zone === 'object' && (at.zone.zone === 'crew' || at.zone.zone === 'missionPile') ? at.zone : null;
      return group ? moved(moveCards(table, [id], { to: group }), `present with ${cardName(table, at!.instance.id)}`) : null;
    }
    default:
      return null;
  }
}
