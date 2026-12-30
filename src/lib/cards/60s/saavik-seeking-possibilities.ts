import { headquartersSlots } from '../../playPlaces/headquarters';
import { str } from '../../playPlaces/words';
import { defineCard } from '../model';

export default defineCard('Saavik Seeking Possibilities', [
  {
    clause: 'You may play this personnel as if she had one of the following icons: [TOS], [TNG], [DS9], or [Voy] .',
    is: 'continuous',
    opens: { play: true },
    model: {
      concern: 'place',
      row: {
        places: (card, table, add) => {
          for (const icon of ['[tos]', '[tng]', '[ds9]', '[voy]'])
            for (const i of headquartersSlots(table, { ...card, icons: `${str(card.icons)}${icon}` })) add.slot(i);
        },
      },
    },
  },
]);
