import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { playDownload, tableCondition } from '../../playModels/rows';
import { commands } from '../../tableView';

export default defineCard('Jean-Luc Picard Battleship Captain', [
  // "When you play this personnel, if you command two [TNG] personnel who each have a cost of 4 or more, you may
  // download a card." (#2785) The printed cost; Picard himself, a [TNG] personnel of cost 4, is one of the two.
  whenPlayed(
    'When you play this personnel, if you command two [TNG] personnel who each have a cost of 4 or more, you may download a card.',
    {
      ...playDownload('a card', {}),
      condition: tableCondition(
        commands(
          { of: 'personnel', unstopped: true, icon: '[tng]', where: (p) => (p.cost ?? 0) >= 4 },
          '[TNG] personnel of cost 4 or more',
          {
            min: 2,
            text: 'you command two [TNG] personnel who each have a cost of 4 or more',
          },
        ),
      ),
    },
  ),
]);
