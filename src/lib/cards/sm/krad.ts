import { defineCard } from '../model';
import { draw } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { attemptingPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard("K'rad", [
  // (#2950, 7b-2 of #2791) "When you play" is step 8 of Glossary › playing a card (p. 18), the `played` event of an
  // interrupt in the resolving zone, by an order, a response or an attempt ability alike. The event names the attempt
  // in progress at the play (`attempt`), and "if this personnel is attempting a mission" is K'rad unstopped in its
  // group. Mandatory: no "may".
  triggered(
    { when: 'play.played' },
    triggerRow(
      'When you play an interrupt, if this personnel is attempting a mission, draw a card.',
      'table',
      {
        kind: 'played',
        where: (event, { view, source }) =>
          event.type === 'interrupt' && attemptingPersonnel(view, event.attempt).some((p) => p.id === source?.id),
      },
      [draw(1)],
    ),
  ),
]);
