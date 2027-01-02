// The place of cards from one ship's crew aboard another ship (`shipToShip`, #3275): Central Plexus' cards aboard your
// ship placed aboard another ship you command, at any mission, of the game half of `place` (`game/instructions/place/`):
// its run and its prompt. It writes `atHeadquarters` (`hand.ts`) and owns no record.

import { cardDisplayName } from '../../../../../../lib/cardCount';
import { downloadTakes, type PlaceInstruction, type ShipToShipOf } from '../../../../../../lib/effectSteps';
import type { ResolveStep } from '../../../ResolvingPanel';
import type { CardInstance, TableState } from '../../../tableReducer';
import { moveCards } from '../../move';
import { cardName, missionName } from '../../record/entryFor';
import type { PromptContext } from '../stage';
import type { PlaceArgs, PlaceRan } from './run';

/** The player's ships, each with the slot of its mission, in slot order. */
const shipsOf = (table: TableState): { ship: CardInstance; missionIndex: number }[] =>
  table.missions.flatMap((slot, missionIndex) => slot.ships.map((ship) => ({ ship, missionIndex })));

/**
 * The cards a `shipToShip` place may take aboard the ship `shipId` (#3275): those of the crews of the player's other
 * ships that pass the test of one of the limits, and no stopped one: "You cannot use another card's text to affect one of
 * your stopped personnel or ships." (Glossary › stopped, p. 20). Equipment does not become stopped.
 */
export const shipToShipCandidates = (table: TableState, of: ShipToShipOf, shipId: string): CardInstance[] =>
  shipsOf(table)
    .filter((s) => s.ship.id !== shipId)
    .flatMap((s) => s.ship.crew ?? [])
    .filter((c) => !c.stopped && of.limits.some((l) => downloadTakes({ test: l.test }, c.card)));

/** The ships a `shipToShip` place may put cards aboard (#3275): each ship of the player's with a candidate aboard another. */
export const shipToShipTargets = (table: TableState, of: ShipToShipOf): { ship: CardInstance; missionIndex: number }[] =>
  shipsOf(table).filter((s) => shipToShipCandidates(table, of, s.ship.id).length > 0);

/**
 * Whether `ids` is a pick a `shipToShip` place allows aboard `shipId` (#3275): distinct candidates, all of one ship's
 * crew, with at most `max` of each limit's test.
 */
export function shipToShipAccepts(table: TableState, of: ShipToShipOf, shipId: string, ids: readonly unknown[]): boolean {
  if (new Set(ids).size !== ids.length) return false;
  const candidates = shipToShipCandidates(table, of, shipId);
  const picked = ids.map((id) => candidates.find((c) => c.id === id));
  if (picked.some((c) => !c)) return false;
  const sources = new Set(ids.map((id) => shipsOf(table).find((s) => (s.ship.crew ?? []).some((c) => c.id === id))?.ship.id));
  if (sources.size > 1) return false;
  return of.limits.every((l) => picked.filter((c) => downloadTakes({ test: l.test }, c!.card)).length <= l.max);
}

/**
 * A place of cards from one ship aboard another (`shipToShip`, #3275): the table after it and its record (`runPlace`),
 * or null for another pair or a pick it does not allow.
 */
export function runShipToShipPlace(args: PlaceArgs): PlaceRan | null {
  const { table, step, pick, pair } = args;
  if (pair !== 'shipToShip>aboardOtherShip' || step.of.kind !== 'shipToShip') return null;
  // Central Plexus (#3275): the cards the player picks from one ship's crew, aboard the ship the player picks (`at`). A
  // place, so neither ship uses Range and no cost is paid (Glossary › play and place, p. 18). None picked, none moves.
  if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
  const none = { table, record: { step: 'atHeadquarters' as const, cards: [], from: 'play' as const } };
  const shipId = pick.at?.shipId;
  if (!pick.ids.length && (shipId === undefined || !shipToShipTargets(table, step.of).length)) return none;
  const target = shipToShipTargets(table, step.of).find((t) => t.ship.id === shipId);
  if (!target || typeof shipId !== 'string' || !shipToShipAccepts(table, step.of, shipId, pick.ids)) return null;
  const ids = pick.ids as string[];
  const moved = ids.length ? moveCards(table, ids, { to: { zone: 'crew', shipId } }) : table;
  if (!moved) return null;
  return {
    table: moved,
    record: {
      step: 'atHeadquarters',
      cards: ids.map((id) => cardName(table, id)),
      from: 'play',
      ship: cardName(table, shipId),
      mission: missionName(table, target.missionIndex),
    },
  };
}

/**
 * The prompt of a place from one ship aboard another (#3275): a chip for each ship the cards may go aboard, then the
 * cards of the other ships' crews, which `accepts` holds to one ship and to each limit; with no such ship, a confirm
 * that places none.
 */
export function shipToShipPrompt(step: PlaceInstruction, ctx: PromptContext): ResolveStep | undefined {
  const { table, send, optionPick, setOptionPick } = ctx;
  if (step.of.kind !== 'shipToShip') return undefined;
  const of = step.of;
  const targets = shipToShipTargets(table, of);
  const chosen = optionPick !== undefined && targets[optionPick] ? optionPick : 0;
  const at = targets[chosen];
  const shipText = (t: (typeof targets)[number]) =>
    `${cardDisplayName(t.ship.card!)} at ${cardDisplayName(table.missions[t.missionIndex].mission?.card ?? {})}`;
  if (!at)
    return {
      step: 'orderCost',
      task: `Place ${of.text} aboard another ship: no ship of yours has them aboard`,
      action: 'Place none',
      count: 0,
      noPick: true,
      cards: [],
      onPay: () => send({ ids: [] }),
    };
  const cards = shipToShipCandidates(table, of, at.ship.id);
  return {
    step: 'orderCost',
    task: `Place ${of.text} from one ship of yours aboard ${shipText(at)}`,
    action: 'Place',
    count: cards.length,
    upTo: true,
    cards,
    accepts: (ids) => shipToShipAccepts(table, of, at.ship.id, ids),
    ...(targets.length > 1
      ? { options: targets.map((t, i) => ({ text: `Aboard ${shipText(t)}`, chosen: i === chosen, onChoose: () => setOptionPick(i) })) }
      : {}),
    onPay: (ids) => {
      setOptionPick(undefined);
      send({ ids, shipId: at.ship.id });
    },
  };
}
