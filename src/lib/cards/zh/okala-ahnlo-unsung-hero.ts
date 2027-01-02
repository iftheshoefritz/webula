import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { fromDiscardToHand } from '../../effectSteps';
import { defineCard } from '../model';
import { wonInvolvingThis } from '../../triggers/events/combat';

export default defineCard('Okala Ahnlo Unsung Hero', [
  // (#3061) As Day Kannu Field Colonel: a personnel in play at the result of a combat that involves him, the player's
  // win (Other Important Rules › Combat and Engagements, p. 14; only the player begins combat on the solo table, #2242).
  // The take is the verb take of The Prophets' Guidance, one personnel of the discard pile into the hand.
  triggered(
    { when: 'combat.result' },
    triggerRow(
      'When you win combat involving this personnel, you may take a personnel from your discard pile into hand.',
      'table',
      { kind: 'combatResult', where: wonInvolvingThis },
      [fromDiscardToHand(1, 'personnel', [{ types: ['personnel'] }])],
      { may: true },
    ),
  ),
]);
