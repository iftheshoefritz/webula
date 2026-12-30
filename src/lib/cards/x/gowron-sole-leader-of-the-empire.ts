import { hasTrait } from '../../modifiers/builders';
import { hasSkill } from '../../modifiers/words';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';

export default defineCard('Gowron Sole Leader of the Empire', [
  // A prevent of the table (#2846, part 5a-1 of #2764), offered while he is unstopped on a dilemma's pending stop or
  // kill of one of the player's unstopped Klingons (the species or the keyword, `hasTrait`) with Honor, anywhere: the
  // text has no "present". For the one the use names (`preventsOne`). The cost discards a Klingon with Treachery from
  // the hand; once each turn (`ONCE_EACH_TURN`). "You cannot use the game text … of any of your personnel … that are
  // stopped." (Glossary › stopped, p. 20) "In the case of dilemmas, "prevent" response actions can be taken before or
  // after any action of the dilemma." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When your Honor Klingon is about to be stopped or killed by a dilemma, you may discard a Treachery Klingon from hand to prevent that. You may do this only once each turn.',
    'table',
    ['stop', 'kill'],
    (event, { view, source }) =>
      !!unstoppedPersonnel(view, source?.id) &&
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasTrait(p, 'klingon') && hasSkill(p, 'honor');
      }),
    [
      {
        kind: 'discard',
        of: {
          kind: 'fromHand',
          count: 1,
          test: [
            { types: ['personnel'], species: ['klingon'], skills: ['treachery'] },
            { types: ['personnel'], keywords: ['klingon'], skills: ['treachery'] },
          ],
          text: 'a Treachery Klingon',
        },
      },
    ],
    { preventsOne: true, limit: ONCE_EACH_TURN },
  ),
]);
