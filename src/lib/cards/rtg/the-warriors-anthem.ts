import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { score } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { hasKeyword } from '../../modifiers/words';
import { wonInvolving } from '../../triggers/events/combat';

// (#2651) An interrupt of the hand. "The player with the higher total is the winner. If the totals are tied, there is
// no winner." (Other Important Rules › Combat, p. 14.) Combat only: an engagement is not combat. A card of the discard
// pile removed from the game is not in it.
export default defineCard("The Warrior's Anthem", [
  triggered(
    { when: 'combat.result' },
    triggerRow(
      'When you win combat, if you have two or more Assault cards in your discard pile, score 5 points.',
      'hand',
      {
        kind: 'combatResult',
        where: (event, context) =>
          wonInvolving()(event, context) && context.view.discard.filter((c) => !c.removedFromGame && hasKeyword(c, 'assault')).length >= 2,
      },
      [score(5)],
      { may: true },
    ),
  ),
]);
