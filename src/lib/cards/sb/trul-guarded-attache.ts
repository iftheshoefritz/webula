import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard("T'Rul Guarded Attache", [
  // A prevent of her own stop or kill (#2846, part 5a-1 of #2764), as Relam's (`self`): the others of the action are
  // still stopped or killed. The cost discards a [DS9] personnel of the hand; once each turn (`ONCE_EACH_TURN`). "In
  // the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
  // (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When this personnel is about to be stopped or killed by a dilemma, you may discard a [DS9] personnel from hand to prevent that. You may do this only once each turn.',
    'self',
    ['stop', 'kill'],
    (_event, { view, source }) => !!unstoppedPersonnel(view, source?.id),
    [
      {
        kind: 'discard',
        of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], icons: ['[ds9]'] }], text: 'a [DS9] personnel' },
      },
    ],
    { self: true, limit: ONCE_EACH_TURN },
  ),
]);
