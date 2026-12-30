import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Superior Position', [
  // An interrupt (#2616, part 12a of #2361), offered from the hand on a dilemma's pending kill of an unstopped [Car]
  // personnel ([Car] is the Cardassian affiliation icon, which the card data writes as the affiliation). It has no
  // cost. The use prevents that one personnel's kill (`preventsOne`) and stops him in its place (`instead: 'stop'`):
  // "Only the word "prevent" will prevent a dilemma effect from occurring in the first place" (Glossary › instead,
  // p. 17). "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the
  // dilemma. … All interrupt response actions are optional." (Glossary › actions › Response actions, p. 15) The play
  // requirement, "more points or command more ships than one of your opponents", reads the opponent's score and ships,
  // which the table does not have (#2242): the prevent does not check it.
  preventAboutTo(
    'When your [Car] personnel is about to be killed by a dilemma, stop that personnel instead.',
    'hand',
    ['kill'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasAffiliation(p, 'cardassian');
      }),
    [],
    { preventsOne: true, instead: 'stop' },
  ),
  // The order (#2616), used from the hand as Coordinated Attack's is: its use plays the interrupt (Rulebook v4, 2.
  // Execute Orders, p. 10: "This includes playing interrupts"). The cost discards the top card of the draw deck; the
  // place takes one [Car] card of the discard pile to the top of the draw deck. The play requirement is the player's
  // to judge (`unchecked`), as Kira Taban Husband and Father's score is.
  ordered({
    text: "Discard the top card of your deck to take a [Car] card from your discard pile and place it on top of its owner's deck.",
    cost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 1 } }],
    condition: {
      kind: 'unchecked',
      needs: "needs the opponent's score and ships",
      text: 'you have more points or command more ships than one of your opponents',
    },
    steps: [
      {
        kind: 'place',
        of: {
          kind: 'pickedFromSource',
          source: { kind: 'discardPile' },
          upTo: 1,
          test: [{ affiliations: ['cardassian'] }],
          testText: 'a [Car] card',
        },
        to: { kind: 'drawDeckTop' },
      },
    ],
  }),
]);
