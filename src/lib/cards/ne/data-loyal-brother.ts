import { chooseOne, discardFromHand, stopThis } from '../../effectSteps';
import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Data Loyal Brother', [
  // (#3071) A mandatory row of the personnel on the table, "must" with no "may" (Glossary › actions › Response actions,
  // p. 15), at the start of each of the player's turns ("1. Start of Turn", Turn Sequence, p. 8). Two options, the
  // player's choice; the discard is an effect, not a cost, so with no event in the hand only the stop is offered
  // (`chooseOnePayable`).
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of each of your turns, you must discard an event from hand or stop this personnel.',
      'table',
      { kind: 'turnStarted' },
      [
        chooseOne(
          { text: 'discard an event from hand', steps: [discardFromHand(1, false, [{ types: ['event'] }])] },
          { text: 'stop this personnel', steps: [stopThis()] },
        ),
      ],
    ),
  ),
]);
