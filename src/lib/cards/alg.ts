// The card definitions of Alg, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { hasIcon, isPersonnel } from '../playPlaces/words';
import { defineCard, type CardDefinition } from './model';

export const Alg: CardDefinition[] = [
  defineCard('Spock Experienced Officer', [
    {
      clause: 'You may play this personnel aboard your [TOS] ship that has a [TOS] personnel who has a cost of 4 or more aboard.',
      is: 'continuous',
      opens: { play: true },
      model: {
        concern: 'place',
        row: {
          places: (_card, table, add) => {
            for (const ship of table.slots.flatMap((s) => s.ships))
              if (hasIcon(ship.card, '[tos]') && ship.crew.some((c) => isPersonnel(c) && hasIcon(c, '[tos]') && Number(c.cost) >= 4)) add.crew(ship.id);
          },
        },
      },
    },
  ]),
];
