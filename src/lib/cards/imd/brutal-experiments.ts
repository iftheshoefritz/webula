import { hasWholeIcon } from '../../modifiers/words';
import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Brutal Experiments', [
  // An interrupt (#2617, part 12b of #2361), offered from the hand on a dilemma's pending kill of unstopped [AU]
  // personnel facing it. The cost destroys a non-Hand Weapon equipment present with them, one of the away team or crew
  // facing the dilemma (`present`, `triggerCostGroupOf`). The use prevents the kill for every [AU] personnel of the
  // action (`preventsEach`) and stops them in its place (`instead: 'stop'`), the card's effect. "Only the word "prevent" will prevent a
  // dilemma effect from occurring in the first place" (Glossary › instead, p. 17).
  // "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
  // interrupt response actions are optional." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When any number of your [AU] personnel facing a dilemma are about to be killed, destroy a non-Hand Weapon equipment present to prevent that. Those personnel are stopped instead.',
    'hand',
    ['kill'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasWholeIcon(p, '[au]');
      }),
    [
      {
        kind: 'destroy',
        of: {
          kind: 'commanded',
          test: [{ types: ['equipment'], notKeywords: ['hand weapon'] }],
          text: 'a non-Hand Weapon equipment present',
          present: true,
        },
      },
    ],
    { preventsEach: true, instead: 'stop' },
  ),
]);
