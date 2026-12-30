import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Fennim Incisive Physician', [
  // (#2950, 7b-2 of #2791) "When this personnel attempts a mission" is step 1.b of Glossary › attempting missions (p. 16),
  // the `attemptStarted` event with him among its personnel, at a mission worth 50 or more points. The use names a
  // personnel present, himself too (`presentSubject`), whom the attempt leaves out of every random selection to its
  // end: "When a card is to be chosen by random selection, shuffle together all eligible cards" (Glossary › selections,
  // p. 19), and an excluded personnel is no eligible card. The bot's play of each dilemma of the attempt reads it.
  triggered(
    { when: 'attempt.begins' },
    triggerRow(
      'When this personnel attempts a mission worth 50 or more points, you may exclude a personnel present from random selections until the end of the mission attempt.',
      'table',
      {
        kind: 'attemptStarted',
        mission: { where: (m) => m.points >= 50 },
        where: (event, { source }) => !!source && event.personnel.includes(source.id),
      },
      [{ kind: 'forbid', verb: 'randomSelection', of: { kind: 'presentSubject' }, until: 'attempt' }],
      { may: true },
    ),
  ),
]);
