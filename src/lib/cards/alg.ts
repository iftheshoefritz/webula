// The card definitions of Alg, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { hasIcon, isPersonnel } from '../playPlaces/words';
import { defineCard, type CardDefinition } from './model';
import { whenPlayed } from './effectAbilities';
import { shuffle } from '../effectSteps';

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
  defineCard('U.S.S. Enterprise Where She Belongs', [
    // "When you play this ship, you may download a [TOS] personnel who has a cost of 4 or more and play him or her at
    // cost -4 aboard this ship." Its "may play at cost -4 to ignore its next ability" is a cost model (`mayCost.ts`):
    // once the player takes that choice, the download is no longer pending.
    whenPlayed(
      'When you play this ship, you may download a [TOS] personnel who has a cost of 4 or more and play him or her at cost -4 aboard this ship.',
      {
        steps: [{ kind: 'download', of: { kind: 'test', test: [{ types: ['personnel'], icons: ['[tos]'], costAtLeast: 4 }], testText: 'a [TOS] personnel who has a cost of 4 or more' }, upTo: 1, to: { kind: 'playAboardThis', discount: 4 }, may: true }, shuffle()],
        ignoredByCostChoice: true,
        text: 'You may download a [TOS] personnel who has a cost of 4 or more and play him or her at cost -4 aboard this ship.',
      }
    ),
  ]),
];
