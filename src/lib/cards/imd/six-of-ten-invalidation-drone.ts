import { defineCard } from '../model';
import { discardFromHand, download, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { COST_4_OR_MORE } from '../../triggers/titles/turnStart';
import { triggered } from '../actionAbilities';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';

export default defineCard('Six of Ten Invalidation Drone', [
  // The discard is the cost of the download: with no such card in hand, the player skips. Its cost -1 is a cost model.
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of each of your turns, you may discard a card from hand that has a cost of 4 or more to download a card that has a cost of 4 or more.',
      'table',
      { kind: 'turnStarted' },
      [discardFromHand(1, true, COST_4_OR_MORE), download(1, 'a card that has a cost of 4 or more', COST_4_OR_MORE), shuffle()],
      // The discard on the prompt (#2463), where a card of cost less than 4 is dimmed; the opt-in puts the download in the
      // carousel with the carousel on, and the panel with it off (#2464).
      { may: true, prompt: 'inPlace' },
    ),
  ),
  // "When you play this personnel, if you command a unique personnel, she is cost -1."
  costAction(
    'When you play this personnel, if you command a unique personnel, he is cost -1.',
    withRows(
      { title: 'Six of Ten Invalidation Drone', label: 'Six of Ten', family: 'ownCost' },
      ownWhen(commands(commandedPersonnel({ where: (p) => p.unique === true }), 'a unique personnel'), 1),
    ),
  ),
]);
