// The helpers of the completion triggers (#1903): "When you complete a mission, … score N points." The rows are in
// the card definitions (`src/lib/cards/`, #1999).

import { score } from '../../effectSteps';
import type { ViewMission } from '../../tableView';
import { triggered } from '../../cards/actionAbilities';
import type { AbilityInput } from '../../cards/model';
import { triggerRow, type TriggerEvent, type TriggerExtra, type TriggerSource } from '../model';

// A mission whose keywords hold "Nebula." (#1904).
export const isNebula = (m: ViewMission | undefined): boolean =>
  !!m?.card &&
  String(m.card.row?.keywords ?? '')
    .toLowerCase()
    .split('.')
    .some((k) => k.trim() === 'nebula');

/** "When you complete …, score `points` points.": the row of `text`, from `source`, on a completion `event` passes. */
export const scoreOnCompletion = (
  text: string,
  source: TriggerSource,
  event: Omit<TriggerEvent<'missionCompleted'>, 'kind'>,
  points: number,
  extra: TriggerExtra = {}
): AbilityInput => triggered({ when: 'mission.completed' }, triggerRow(text, source, { kind: 'missionCompleted', ...event }, [score(points)], extra));

/** "…, if this ship is at that mission": the completed mission is the source's. */
export const atThatMission: TriggerEvent<'missionCompleted'>['where'] = (event, { sourceSlot }) => sourceSlot?.index === event.missionIndex;
