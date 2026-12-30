import { preventAboutTo } from '../../triggers/titles/aboutTo';
import { noCardsInHand } from '../../tableView';
import { defineCard } from '../model';

export default defineCard('Kelby Industrious Engineer', [
  // "This personnel" (#2851): a prevent of his own pending kill by a dilemma whose printed cost is 3 or more
  // (`dilemmaCost` of the event), offered only with the hand empty (`noCardsInHand`), read when it is offered. The use
  // stops him in its place (`instead: 'stop'`): "Only the word "prevent" will prevent a dilemma effect from occurring
  // in the first place" (Glossary › instead, p. 17).
  preventAboutTo(
    'When this personnel is about to be killed by a dilemma that costs 3 or more, if you have no cards in your hand, you may stop this personnel instead.',
    'self',
    ['kill'],
    (event) => (event.dilemmaCost ?? 0) >= 3,
    [],
    { self: true, condition: noCardsInHand(), instead: 'stop' },
  ),
]);
