import { hasIcon, isPersonnel } from '../../playPlaces/words';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Spock Experienced Officer', [
  {
    clause: 'You may play this personnel aboard your [TOS] ship that has a [TOS] personnel who has a cost of 4 or more aboard.',
    is: 'continuous',
    opens: { play: true },
    model: {
      concern: 'place',
      row: {
        places: (_card, table, add) => {
          for (const ship of table.slots.flatMap((s) => s.ships))
            if (hasIcon(ship.card, '[tos]') && ship.crew.some((c) => isPersonnel(c) && hasIcon(c, '[tos]') && Number(c.cost) >= 4))
              add.crew(ship.id);
        },
      },
    },
  },
  costAction('You may play this personnel at cost -1 to ignore his next ability.', mayCostModel(-1, 'Ignore his next ability')),
]);
