// The helpers of the triggers that wait for a play of the player's (#1904): "When you play a … personnel, you may
// draw a card." The rows are in the card definitions (`src/lib/cards/`, #1999).

import { draw } from '../../effectSteps';
import { personnel, type TableView, type ViewTableCard } from '../../tableView';
import { triggered } from '../../cards/actionAbilities';
import type { AbilityInput } from '../../cards/model';
import { triggerRow, type GameEventOf, type TriggerEvent, type TriggerExtra, type TriggerSource } from '../model';

// The played personnel as the table holds it now, by its instance id, or null when it is not on the table.
export function playedPersonnel(event: GameEventOf<'played'>, view: TableView): ViewTableCard | null {
  if (event.type !== 'personnel' || !event.card.id) return null;
  return personnel(view, { unstopped: false }).find((p) => p.id === event.card.id) ?? null;
}

/** "When … plays a …, you may draw a card.": the row of `text`, from `source`, on a play `where` passes. */
export const drawOnPlay = (
  text: string,
  source: TriggerSource,
  where: TriggerEvent<'played'>['where'],
  extra: TriggerExtra = {},
): AbilityInput =>
  triggered(
    { when: 'play.played' },
    triggerRow(text, source, { kind: 'played', where }, [draw(1, { may: true })], { may: true, ...extra }),
  );
