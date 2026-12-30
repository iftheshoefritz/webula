import { triggerRow } from '../../triggers/model';
import { usedInAttempt, PERSONNEL_PLUS, triggered } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';

export default defineCard('Cavit Apprehensive First Officer', [
  // (#2197) The change lasts the attempt, not "until the end of the turn": when the attempt ends he is killed or
  // stopped, and a stopped personnel's attributes are not used (Glossary › stopped, p. 20).
  usedInAttempt({
    text: 'While this personnel is attempting a [DQ] mission, you may make him attributes +3 until the end of the turn. If you do this and fail this mission attempt, kill this personnel. Otherwise he is stopped. You may do this only once each turn.',
    label: 'Attributes +3',
    mission: { quadrant: 'd' },
    limit: ONCE_EACH_TURN,
    steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(3) }],
  }),
  // Beside the ability, as the delayed kills of #1835 are: offered only when he used it in the attempt that ends
  // (`afterAbility`). The fail's event comes after the stop of 5.c (Glossary › attempting missions, p. 16).
  triggered(
    { when: 'attempt.failed' },
    {
      ...triggerRow('If you do this and fail this mission attempt, kill this personnel.', 'table', { kind: 'attemptFailed' }, [], {
        useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }],
      }),
      afterAbility: 0,
    },
  ),
  triggered(
    { when: 'mission.completed' },
    {
      ...triggerRow('Otherwise he is stopped.', 'table', { kind: 'missionCompleted' }, [], {
        useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }],
      }),
      afterAbility: 0,
    },
  ),
]);
