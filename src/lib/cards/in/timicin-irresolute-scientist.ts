import { scoreAtLeast } from '../../tableView';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { removeSourceFromGame } from '../../effectSteps';

const TIMICIN = 'When a mission attempt involving this personnel ends, if you have more than 60 points, remove him from the game.';

const MORE_THAN_60 = scoreAtLeast(61, { text: 'you have more than 60 points' });

// (#2943) "When a mission attempt … ends": its fail (5.c) or its completion (5.a, Glossary › attempting missions, p. 16),
// one row each, as Indomitable's. "Involving this personnel": he is among the event's involved personnel. "More than
// 60 points": 61 or more, read when the end is offered. "Remove him": the trigger's own card (`removeSourceFromGame`).
export default defineCard('Timicin Irresolute Scientist', [
  triggered(
    { when: 'attempt.failed' },
    triggerRow(
      TIMICIN,
      'table',
      { kind: 'attemptFailed', where: (event, { source }) => event.involved.some((c) => c.id === source?.id) },
      [removeSourceFromGame()],
      { condition: MORE_THAN_60 },
    ),
  ),
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      TIMICIN,
      'table',
      { kind: 'missionCompleted', where: (event, { source }) => !!source && event.involved.includes(source.id) },
      [removeSourceFromGame()],
      { condition: MORE_THAN_60 },
    ),
  ),
]);
