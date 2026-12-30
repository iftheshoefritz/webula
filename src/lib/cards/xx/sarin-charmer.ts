import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { triggered } from '../actionAbilities';

export default defineCard('Sarin Charmer', [
  // (#2960, 8c-1 of #2830) "When you play" is step 8 of Glossary › playing a card (p. 18), the `played` event of the
  // event in the resolving zone. A Replicate event has the keyword "Replicate - <its cost>". The kill of this personnel
  // is the use's cost. "That event" is the event's card, which the use names (`eventSubject`): it resolves, then goes
  // to the hand once its text has resolved, in place of the discard pile ("Destroy this event.", Play and Draw Cards ›
  // Important Game Terms, p. 9: destroy is to place in the discard pile).
  triggered(
    { when: 'play.played' },
    triggerRow(
      'When you play a Replicate event, you may kill this personnel to put that event in your hand instead of destroying it.',
      'table',
      {
        kind: 'played',
        // A stopped one cannot use his game text (Glossary › stopped, p. 20).
        where: (event, { view, source }) =>
          !!unstoppedPersonnel(view, source?.id) &&
          event.type === 'event' &&
          event.place === 'resolving' &&
          !!event.traits?.keywords?.some((k) => /^replicate\b/.test(k)),
      },
      [{ kind: 'return', of: { kind: 'eventSubject' } }],
      { may: true, useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }] },
    ),
  ),
]);
