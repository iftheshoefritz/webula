import { defineCard } from '../model';
import { download, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { firstTurn } from '../../triggers/titles/turnStart';
import { eachOtherMissionNonHeadquartersIn } from '../../tableView';

export default defineCard('Plasma Storm Depths Search for Missing Vessel', [
  // The discard is the use's cost, one of its two options: not offered while the hand can pay neither.
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of your first turn, if each of your other missions is a non-headquarters [DQ] mission, you may discard three cards (or two personnel) from hand to download a [Voy] ship.',
      'mission',
      { kind: 'turnStarted', where: firstTurn },
      [download(1, 'a [Voy] ship', [{ types: ['ship'], icons: ['[voy]'] }]), shuffle()],
      {
        may: true,
        useCost: [
          {
            kind: 'discard',
            of: {
              kind: 'fromHandChoice',
              options: [
                { count: 3, text: 'three cards' },
                { count: 2, test: [{ types: ['personnel'] }], text: 'two personnel' },
              ],
            },
          },
        ],
        condition: eachOtherMissionNonHeadquartersIn('d', '[DQ]'),
      },
    ),
  ),
]);
