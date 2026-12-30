import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard("T'Les Syrrannite", [
  // (#2949) Step 1.b of the attempt, "your personnel begin a mission attempt" (Glossary › attempting missions, p. 16):
  // offered while she is among the attempting personnel at a mission worth 40 or more points. The use names one
  // unstopped personnel present with her (`presentSubject`, Other Important Rules › Present, p. 13), herself too, who
  // gains the keyword Dissident on the table's `turnTimed`, which the next turn clears: "until the end of this turn".
  triggered(
    { when: 'attempt.begins' },
    triggerRow(
      'When this personnel begins a mission attempt at a mission worth 40 or more points, you may choose a personnel present. That personnel gains Dissident until the end of this turn.',
      'table',
      {
        kind: 'attemptStarted',
        where: (event, { view, source }) =>
          !!source && event.personnel.includes(source.id) && (view.missions[event.missionIndex]?.points ?? 0) >= 40,
      },
      [
        {
          kind: 'modify',
          of: { kind: 'presentSubject' },
          changes: {},
          gainsKeywords: ['dissident'],
          text: 'that personnel gains Dissident until the end of this turn',
        },
      ],
      { may: true },
    ),
  ),
]);
