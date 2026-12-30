import { str, titleMatches } from '../../playPlaces/words';
import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard("Cousteau Captain's Yacht", [
  {
    clause: 'You may play this ship at your Region: Briar Patch mission where you command {U.S.S. Enterprise-E}.',
    is: 'continuous',
    opens: { play: true },
    model: {
      concern: 'place',
      row: {
        places: (_card, table, add) =>
          table.slots.forEach((s, i) => {
            if (!str(s.mission?.keywords).includes('region: briar patch')) return;
            const here = [...s.awayTeam, ...s.ships.flatMap((ship) => [ship.card, ...ship.crew])];
            if (here.some((c) => titleMatches(c, 'u.s.s. enterprise-e'))) add.slot(i);
          }),
      },
    },
  },
  whenPlayed(
    'When you play this ship, you may download a [TNG] Dissident.',
    playDownload('a [TNG] Dissident', { icons: ['[tng]'], keywords: ['dissident'] }),
  ),
]);
