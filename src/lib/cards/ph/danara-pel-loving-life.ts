import { titleMatches } from '../../playPlaces/words';
import { defineCard } from '../model';

export default defineCard('Danara Pel Loving Life', [
  // (#3091) The [NA] is kept on her (`keptAffiliation`) only when this text plays her, never at a headquarters mission,
  // which plays her by its own rule (`playedBecomesOf`).
  {
    clause: 'You may play this personnel aboard the same ship or on the same planet where you command The Doctor. (She becomes [NA].)',
    is: 'continuous',
    opens: { play: true },
    model: {
      concern: 'place',
      row: {
        places: (_card, table, add) =>
          table.slots.forEach((s, i) => {
            if (s.awayTeam.some((c) => titleMatches(c, 'the doctor'))) add.slot(i);
            for (const ship of s.ships) if (ship.crew.some((c) => titleMatches(c, 'the doctor'))) add.crew(ship.id);
          }),
        becomes: 'non-aligned',
      },
    },
  },
]);
