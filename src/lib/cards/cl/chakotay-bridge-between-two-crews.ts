import { hasAffiliation } from '../../modifiers/words';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Chakotay Bridge Between Two Crews', [
  // A prevent of the table (#2846, part 5a-1 of #2764), offered on a dilemma's pending stop of an unstopped [Fed]
  // personnel present with him (`presentWithSource`), for the one the use names (`preventsOne`). The cost destroys
  // one event the player commands (the cost selector `commanded`), the events of the core; with none it is not
  // offered: "If you meet all the requirements and pay all the costs for taking an action, you may take that action"
  // (Glossary › actions › Effects, p. 15). "In the case of dilemmas, "prevent" response actions can be taken before
  // or after any action of the dilemma." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When your [Fed] personnel present is about to be stopped by a dilemma, you may destroy an event in your core to prevent that.',
    'table',
    ['stop'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && presentWithSource(view, source, p.id) && hasAffiliation(p, 'federation');
      }),
    [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'] }], text: 'an event in your core' } }],
    { preventsOne: true },
  ),
]);
