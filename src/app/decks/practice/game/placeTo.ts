// The destinations of the verb place that other modules share (#3231): the headquarters destinations
// (`headquartersDestinationsOf`), which a completion and an exchange read too, the hand's candidates of a place, which an
// offer checks (`game/pending.ts`), the ship a place to a ship row placed (`placedShipIdOf`, `game/combat.ts`), the ships
// a personnel may be placed aboard at a mission (`shipsThereFor`, `placeWaitsForShip`, `uses.ts`), the reveal snapshot of
// a joined personnel (`withJoinedFacing`), the dilemmas a reveal may place beneath a mission (`revealedBeneathCandidates`,
// the reveal's half), and the destinations of a download (`placeDownloaded`, `downloadHeadquartersTakes`, `aboardShipOf`,
// the download's half). It is no kind's half: the game half of `place` is the folder `game/instructions/place/`, which
// imports these, and no other half imports that folder.

import { cardDisplayName } from '../../../../lib/cardCount';
import { cardTitleOf, rowCardTitleOf } from '../../../../lib/cardTitle';
import {
  type AboardShipTo,
  discardableFromHand,
  downloadTakes,
  type DownloadTo,
  type HeadquartersTo,
  type Instruction,
  type PlaceInstruction,
  type PlaceTo,
  type RevealedThisWayOf,
  unchosenTypeTakes,
} from '../../../../lib/effectSteps';
import { headquartersPlacementMissionsOf, headquartersPlacementsOf } from '../../../../lib/modifiers';
import { printedCost } from '../../../../lib/playCost';
import { hqRowOf, reportsToMatches } from '../../../../lib/reportsToOptions';
import { commanderInPlayOf } from '../playRules';
import { type CardInstance, findInstanceAnywhere, type TableAction, type TableState } from '../tableReducer';
import { tableViewOf } from '../tableView';
import { moveCards } from './move';
import type { EffectStepRecord, RecordEntry } from './record/entries';
import { cardName, missionName } from './record/entryFor';
import { selectedCardsOf } from './select';
import { BACK_INTO_THE_DRAW_DECK, INTO_THE_HAND } from './download';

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
export const hqOptsOf = (to: HeadquartersTo) => ({ whereTheyCouldBePlayed: to.whereCouldBePlayed, titled: to.titled, anyType: to.anyType });

/** The ship the last place of `yourShip` among an effect's records placed (#2674), by id; none with no such place. */
export const placedShipIdOf = (records: readonly EffectStepRecord[]): string | undefined =>
  records.flatMap((r) => (r.step === 'place' && 'shipId' in r && typeof r.shipId === 'string' ? [r.shipId] : [])).at(-1);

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
export const titledMissionOf = (table: TableState, title: string): number =>
  table.missions.findIndex((m) => !!m.mission?.card && rowCardTitleOf(m.mission.card) === title.toLowerCase());

/**
 * Whether a download to `to` may take `card` of the draw deck for its destination (#2698): one "at your headquarters
 * mission where that personnel could be played" only with such a destination (`headquartersDestinationsOf`); any other
 * destination, always.
 */
export const downloadHeadquartersTakes = (table: TableState, to: DownloadTo, card: CardInstance): boolean =>
  to.kind !== 'headquarters' || headquartersDestinationsOf(table, [card], hqOptsOf(to)).length > 0;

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
