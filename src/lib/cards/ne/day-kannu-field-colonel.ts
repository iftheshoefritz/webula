import { score } from '../../effectSteps';
import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { wonInvolvingThis } from '../../triggers/events/combat';
import { triggered } from '../actionAbilities';

export default defineCard('Day Kannu Field Colonel', [
  // (#3061) A personnel in play, of an away team or a crew, at the result of a combat that involves him (`event.personnel`):
  // "The player with the higher total is the winner. If the totals are tied, there is no winner." (Other Important Rules
  // › Combat and Engagements, p. 14.) Not a "may". Only the player begins combat on the solo table (#2242), so the
  // player's win is the one modelled.
  triggered(
    { when: 'combat.result' },
    triggerRow(
      'When you win combat involving this personnel, score 5 points.',
      'table',
      { kind: 'combatResult', where: wonInvolvingThis },
      [score(5)],
    ),
  ),
]);
