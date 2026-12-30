import { hasSkill } from '../../modifiers/words';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { withRows, own } from '../../costModels/rows';
import { shipOf } from '../../costModels/titles/ownCostPlace';

export default defineCard("Worf Governor of H'atoria", [
  // "You may play this personnel at cost +2 aboard your [TNG] ship." Applied outright.
  costAction(
    'You may play this personnel at cost +2 aboard your [TNG] ship.',
    withRows(
      { title: "Worf Governor of H'atoria", label: 'Worf', family: 'ownCost' },
      own(({ play, facts }) =>
        shipOf(play, facts)?.icons.includes('[tng]') ? { cost: play.printed + 2, reason: 'aboard a [TNG] ship' } : null,
      ),
    ),
  ),
  // A prevent of the table (#2847, part 5a-2 of #2764), offered on a pending kill or stop by a dilemma of a printed
  // cost of 3 or more (`dilemmaCost` of the event) of an unstopped Honor personnel present with him, himself among
  // them (`presentWithSource`), for the one the use names (`preventsOne`). The cost discards an event of the hand. "In
  // the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
  // (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When your Honor personnel present is about to be killed or stopped by a dilemma that costs 3 or more, you may discard an event from hand to prevent that.',
    'table',
    ['stop', 'kill'],
    (event, { view, source }) =>
      (event.dilemmaCost ?? 0) >= 3 &&
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && presentWithSource(view, source, p.id) && hasSkill(p, 'honor');
      }),
    [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['event'] }], text: 'an event' } }],
    { preventsOne: true },
  ),
]);
