// The verb place of the shared interpreter (#2316, Glossary › play and place, p. 18): "When you "place" a card somewhere
// in play … you have not "played" that card." The cards of the row's selector (`PlaceOf`) go to its destination
// (`PlaceTo`) through the move primitive (`moveCards`). With no card, or no destination, the place has no effect
// (Glossary › actions › Effects, p. 15), and its record says so.
//
// The record keeps the shape each one-card kind wrote before the verb, so a saved game's log, its events and its
// replays read the same: `beneath` (the trigger's own card beneath the player's mission of a card title, #2190,
// Oo-mox), `overcomeToPile` (the trigger's overcome dilemma to the bottom of the dilemma pile, #2166, Shran In
// Archer's Debt) and `fromBotBrig` (one personnel of the bot's brig for each user of the cover, aboard the player's
// ship at the trigger's mission, #2283, #2318, Akritirian Detention Facility). A pair with no record shape is not
// modelled yet, and its stage is refused. `placedEventsOf` (`gameEvents.ts`) reads these records back as the place
// event.

import { rowCardTitleOf } from '../../../../lib/cardTitle';
import type { PlaceStep } from '../../../../lib/effectSteps';
import type { TableState } from '../tableReducer';
import type { EffectRecordStepName, EffectStepRecord, RecordEntry } from './record/entries';
import { cardName, missionName } from './record/entryFor';
import { moveCards } from './move';
import { selectedCardsOf, sourceCardsOf } from './select';

/** The name a record gives a place stage: the shape its selector and destination wrote before the verb. */
export const placeRecordName = (step: PlaceStep): Extract<EffectRecordStepName, 'beneath' | 'overcomeToPile' | 'fromBotBrig'> =>
  step.to.kind === 'beneathMission' ? 'beneath' : step.to.kind === 'aboardShipHere' ? 'fromBotBrig' : 'overcomeToPile';

/**
 * Runs a place stage on `table`: the table after it and its record, or null when the stage does not fit. `used` is the
 * trigger entry of a trigger's stage, which names the event's dilemma; `source` is the trigger's own card, none for
 * another subject.
 */
export function runPlace(
  table: TableState,
  used: RecordEntry | undefined,
  source: string | undefined,
  step: PlaceStep
): { table: TableState; record: EffectStepRecord } | null {
  const pair = `${step.of.kind}>${step.to.kind}`;
  if (pair === 'thisCard>beneathMission' && step.to.kind === 'beneathMission') {
    // Oo-mox: the trigger's card, while in the core, beneath the first slot of the player's mission of that title.
    if (source === undefined) return null;
    const title = step.to.title.toLowerCase();
    const slot = table.missions.findIndex((m) => !!m.mission?.card && rowCardTitleOf(m.mission.card) === title);
    const moved =
      slot >= 0 && table.core.some((c) => c.id === source)
        ? moveCards(table, [source], { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' } })
        : null;
    return { table: moved ?? table, record: { step: 'beneath', card: cardName(table, source), ...(moved ? { mission: missionName(table, slot) } : {}) } };
  }
  if (pair === 'overcomeDilemma>dilemmaPileBottom') {
    // Shran In Archer's Debt: the dilemma the trigger's event named, while it is beneath a mission. Elsewhere it stays.
    const id = used?.kind === 'triggerUsed' ? used.eventDilemma : undefined;
    const slot = id === undefined ? -1 : table.missions.findIndex((m) => m.underMission.some((c) => c.id === id));
    const moved = slot >= 0 ? moveCards(table, [id!], { to: 'dilemmaPile', position: 'bottom' }) : null;
    return { table: moved ?? table, record: { step: 'overcomeToPile', ...(moved ? { card: cardName(table, id!), mission: missionName(table, slot) } : {}) } };
  }
  if (pair === 'fromSource>aboardShipHere' && step.of.kind === 'fromSource' && step.to.kind === 'aboardShipHere') {
    // Akritirian Detention Facility: the first cards of the bot's brig, one for each user of the cover, aboard the ship a
    // preferred card is aboard at the trigger's mission, its own mission card, else the first ship there.
    if (source === undefined) return null;
    const prefer = selectedCardsOf(step.to.prefer, used);
    const ships = table.missions.find((m) => m.mission?.id === source)?.ships ?? [];
    const ship = ships.find((sh) => prefer.some((id) => sh.crew?.some((c) => c.id === id))) ?? ships[0];
    const ids = ship ? sourceCardsOf(table, step.of.source).slice(0, selectedCardsOf(step.of.onePer, used).length).map((c) => c.id) : [];
    const moved = ids.length ? moveCards(table, ids, { to: { zone: 'crew', shipId: ship!.id } }) : null;
    return {
      table: moved ?? table,
      record: { step: 'fromBotBrig', cards: moved ? ids.map((id) => cardName(table, id)) : [], ...(moved ? { ship: cardName(table, ship!.id) } : {}) },
    };
  }
  return null;
}
