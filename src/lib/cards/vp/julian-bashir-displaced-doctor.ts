import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Julian Bashir Displaced Doctor', [
  // "While this personnel is attempting a mission, if he is present with three of your personnel who each have a cost
  // of 2, you may examine the top card of the dilemma stack. If you do, cards you own cannot use their abilities when
  // that dilemma is about to be revealed. You may do this only once each turn." (#2194) The top card is the face-down
  // one of step 3.b, and "When an effect says a player should examine a card, that card is shown only to that player. ... If you are not told
  // where to place the card afterward, return it to where it came from." (Rulebook v4, Glossary › examine, p. 17)
  usedInAttempt({
    text: 'While this personnel is attempting a mission, if he is present with three of your personnel who each have a cost of 2, you may examine the top card of the dilemma stack. If you do, cards you own cannot use their abilities when that dilemma is about to be revealed. You may do this only once each turn.',
    label: 'Examine top dilemma',
    presentWith: { count: 3, test: [{ types: ['personnel'], cost: 2 }] },
    limit: ONCE_EACH_TURN,
    steps: [
      { kind: 'examine', of: { kind: 'dilemmaStack', top: true } },
      { kind: 'cannotUseAbilities', scope: 'examinedAboutToBeRevealed' },
    ],
  }),
]);
