import { hasTrait } from '../../modifiers/builders';
import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';

export default defineCard('Ira Graves Noted Molecular Cyberneticist', [
  // A prevent of the table (#2847, part 5a-2 of #2764), offered on a dilemma's pending stop or kill of himself or of
  // an unstopped Android of the player's present with him (the species or the keyword, `hasTrait`;
  // `presentWithSource`), for the one the use names (`preventsOne`). The cost discards an Android of the hand; once
  // each turn (`ONCE_EACH_TURN`). "You cannot use the game text … of any of your personnel … that are stopped."
  // (Glossary › stopped, p. 20) "In the case of dilemmas, "prevent" response actions can be taken before or after any
  // action of the dilemma." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When this personnel or your Android present is about to be stopped or killed by a dilemma, you may discard an Android from hand to prevent that. You may do this only once each turn.',
    'table',
    ['stop', 'kill'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && presentWithSource(view, source, p.id) && (p.id === source?.id || hasTrait(p, 'android'));
      }),
    [
      {
        kind: 'discard',
        of: {
          kind: 'fromHand',
          count: 1,
          test: [
            { types: ['personnel'], species: ['android'] },
            { types: ['personnel'], keywords: ['android'] },
          ],
          text: 'an Android',
        },
      },
    ],
    { preventsOne: true, limit: ONCE_EACH_TURN },
  ),
]);
