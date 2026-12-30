import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Dukat Prefect of Bajor', [
  // A prevent of the table (#2847, part 5a-2 of #2764), offered on a dilemma's pending stop of himself or of an
  // unstopped [Car] personnel present with him (`presentWithSource`), for the one the use names (`preventsOne`). The
  // cost discards a non-[Car] personnel of the hand; once each turn (`ONCE_EACH_TURN`). "You cannot use the game
  // text … of any of your personnel … that are stopped." (Glossary › stopped, p. 20) "In the case of dilemmas,
  // "prevent" response actions can be taken before or after any action of the dilemma." (Glossary › actions ›
  // Response actions, p. 15)
  preventAboutTo(
    'When this personnel or a [Car] personnel present is about to be stopped by a dilemma, you may discard a non-[Car] personnel from hand to prevent that. You may do this only once each turn.',
    'table',
    ['stop'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && presentWithSource(view, source, p.id) && (p.id === source?.id || hasAffiliation(p, 'cardassian'));
      }),
    [
      {
        kind: 'discard',
        of: {
          kind: 'fromHand',
          count: 1,
          test: [{ types: ['personnel'], notAffiliations: ['cardassian'] }],
          text: 'a non-[Car] personnel',
        },
      },
    ],
    { preventsOne: true, limit: ONCE_EACH_TURN },
  ),
]);
