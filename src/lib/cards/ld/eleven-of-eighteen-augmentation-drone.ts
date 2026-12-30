import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { attemptingPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Eleven of Eighteen Augmentation Drone', [
  // (#2950, 7b-2 of #2791) "When you play" is step 8 of Glossary › playing a card (p. 18), the `played` event of an
  // interrupt in the resolving zone. The event names the attempt in progress at the play (`attempt`): "if this
  // personnel is attempting a mission" is this personnel unstopped in its group, and "nine or more of your [Bor]
  // personnel present" counts the unstopped [Bor] personnel of that group, himself too ([Bor] is the affiliation,
  // #2739). "That interrupt" is the event's card, which the use names (`eventSubject`): while it resolves it goes to
  // the bottom of the deck once its text has resolved, in place of the discard pile ("which you destroy (place in your
  // discard pile) after you play it", Types of Cards › Interrupt, p. 5).
  triggered(
    { when: 'play.played' },
    triggerRow(
      'When you play an interrupt, if this personnel is attempting a mission and there are nine or more of your [Bor] personnel present, you may place that interrupt on the bottom of your deck.',
      'table',
      {
        kind: 'played',
        where: (event, { view, source }) => {
          const group = attemptingPersonnel(view, event.attempt);
          return (
            event.type === 'interrupt' &&
            group.some((p) => p.id === source?.id) &&
            group.filter((p) => p.affiliation.toLowerCase() === 'borg').length >= 9
          );
        },
      },
      [{ kind: 'place', of: { kind: 'selected', of: { kind: 'eventSubject' }, text: 'that interrupt' }, to: { kind: 'drawDeckBottom' } }],
      { may: true },
    ),
  ),
]);
