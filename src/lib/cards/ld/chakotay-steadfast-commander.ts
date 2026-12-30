import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Chakotay Steadfast Commander', [
  // (#2954, 7c-1 of #2792) "When you begin a mission attempt involving this personnel" is step 1.b of Glossary ›
  // attempting missions (p. 16): "b. "When . . . begins a mission attempt" triggers process.", the `attemptStarted`
  // event with him among its personnel. "If you do not command a planet mission": every mission of the solo table is
  // the player's, and a headquarters mission is no planet mission. Not a "may", so the trigger is mandatory. The
  // reduction is a timed change keyed to the attempted mission card (`Attempt.timed`), which `endAttempt` clears, read
  // where the practice attempt builds the attempted mission's row (`requirementAttributesReductionOf`), so the bot's
  // search and the cover step read the reduced numbers after each `>`, floored at 0. With no completed space mission it
  // reduces nothing.
  triggered(
    { when: 'attempt.begins' },
    triggerRow(
      'When you begin a mission attempt involving this personnel, if you do not command a planet mission, reduce all attribute requirements of that mission by 2 for each of your completed space missions until the end of that mission attempt.',
      'table',
      {
        kind: 'attemptStarted',
        where: (event, { view, source }) =>
          !!source && event.personnel.includes(source.id) && !view.missions.some((m) => !m.empty && m.type === 'p'),
      },
      [
        {
          kind: 'modify',
          of: { kind: 'attemptedMission' },
          changes: {},
          requirementAttributes: { by: -2, perCompletedMission: 's' },
          until: 'attempt',
          text: 'reduce all attribute requirements of that mission by 2 for each of your completed space missions',
        },
      ],
    ),
  ),
]);
