import { preventAboutTo, stoppableFacingDilemma, presentWithSource } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Phlox Alien Physiologist', [
  // A prevent of the table (#2881, batch 4b-2 of #2763), offered on a dilemma's pending kill of another personnel
  // present with him (`presentWithSource`), for that one (`preventsOne`), as Odo Wayward Link's. His stop is the cost.
  // Its step places that personnel on a headquarters mission where he could be played (`whereCouldBePlayed`, as Common
  // Ground's). With no such headquarters the prevent still happens: "you must perform as much as you can and ignore the
  // rest" (Glossary › actions › Effects, p. 15). "your personnel" is the player's half (#2242).
  preventAboutTo(
    'When your personnel present is about to be killed, you may stop this personnel to prevent that and place that personnel on your headquarters where he or she could be played.',
    'table',
    ['kill'],
    (event, { view, source }) =>
      stoppableFacingDilemma(view, source?.id) && event.cards.some((c) => c.id !== source?.id && presentWithSource(view, source, c.id)),
    [{ kind: 'stop', of: { kind: 'thisCard' } }],
    {
      preventsOne: true,
      steps: [
        {
          kind: 'place',
          of: { kind: 'selected', of: { kind: 'eventSubject' }, text: 'that personnel' },
          to: { kind: 'headquarters', whereCouldBePlayed: true },
        },
      ],
    },
  ),
]);
