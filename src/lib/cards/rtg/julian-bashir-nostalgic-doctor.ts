import { preventAboutTo, unstoppedPersonnel, presentWithSource, stoppableFacingDilemma } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';
import { hasWholeIcon } from '../../modifiers/words';

export default defineCard('Julian Bashir Nostalgic Doctor', [
  // A prevent of the table (#2850), offered on a dilemma's pending kill of an unstopped [Fut] personnel present with
  // him (`presentWithSource`), for that one personnel (`preventsOne`). "Stop that personnel and discard a non-[Fut]
  // personnel from hand" is the cost: the discard, then the stop of that personnel (`instead: 'stop'` with
  // `insteadIsCost`, as Borg Nanoprobes'). A personnel who cannot be stopped cannot pay it: "If you meet all the
  // requirements and pay all the costs for taking an action, you may take that action" (Glossary › actions › Effects,
  // p. 15).
  preventAboutTo(
    'When your [Fut] personnel present is about to be killed by a dilemma, you may stop that personnel and discard a non-[Fut] personnel from hand to prevent that.',
    'table',
    ['kill'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasWholeIcon(p, '[fut]') && presentWithSource(view, source, p.id) && stoppableFacingDilemma(view, p.id);
      }),
    [
      {
        kind: 'discard',
        of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], notIcons: ['[fut]'] }], text: 'a non-[Fut] personnel' },
      },
    ],
    { preventsOne: true, instead: 'stop', insteadIsCost: true },
  ),
]);
