import { defineCard } from '../model';
import { download, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { firstTurn } from '../../triggers/titles/turnStart';
import { triggered } from '../actionAbilities';
import { anyOpponentHasHadTurn } from '../../tableView';

export default defineCard('Gateway Historical Research', [
  // The player of the solo table always takes turn 1, so no opponent has had a turn before the first (#2149,
  // `anyOpponentHasHadTurn`): the row is never offered there. It downloads to the hand.
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of your turn, if this is your first turn and any opponent has had a turn, you may download a personnel.',
      'mission',
      { kind: 'turnStarted', where: firstTurn },
      [download(1, 'a personnel', [{ types: ['personnel'] }]), shuffle()],
      { may: true, condition: anyOpponentHasHadTurn },
    ),
  ),
]);
