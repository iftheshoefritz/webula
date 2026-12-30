import { hasTrait } from '../../modifiers/builders';
import { hasSkill } from '../../modifiers/words';
import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Relentless', [
  // An interrupt (#2397, batch 1 of #2361), offered from the hand on a dilemma's pending stop of an unstopped Klingon
  // (the species or the keyword, `hasTrait`) who has Honor. It prevents that one personnel's stop (`preventsOne`); the
  // others of the action are still stopped. The cost discards another interrupt of the hand, never Relentless itself
  // (`fromHand` skips the source), and the use plays Relentless to the discard pile. "In the case of dilemmas,
  // "prevent" response actions can be taken before or after any action of the dilemma. … All interrupt response
  // actions are optional." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When your Honor Klingon is about to be stopped by a dilemma, discard an interrupt from hand to prevent that.',
    'hand',
    ['stop'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasTrait(p, 'klingon') && hasSkill(p, 'honor');
      }),
    [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['interrupt'] }], text: 'an interrupt' } }],
    { preventsOne: true },
  ),
]);
