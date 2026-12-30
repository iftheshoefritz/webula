import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Vorik Unflappable', [
  // (#2799, 9d of #2768) A "While … attempting a mission" action, the whole attempt (Glossary › attempting missions,
  // p. 16). The destroy of the player's event with the keyword Decay ("Decay: 3." counts) is the cost, what comes before
  // "to" (Glossary › actions, p. 15); the change counts the cards that were on that event, read at the payment
  // (`cardsOnPaid`), as Straight and Steady counts the cards on its own event. "Destroy … means that the card comes from
  // in play" (Play and Draw Cards › Important Game Terms, p. 9): the event and the cards on it go to the discard pile.
  usedInAttempt({
    text: 'While this personnel is attempting a mission, you may destroy your Decay event to make him attributes +1 for each card that was on that event until the end of the mission attempt (limit +4).',
    label: 'Attributes +1 per card on a Decay event',
    cost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'], keywords: ['decay'] }], text: 'your Decay event' } }],
    steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(1), by: { cardsOnPaid: true, max: 4 }, until: 'attempt' }],
  }),
]);
