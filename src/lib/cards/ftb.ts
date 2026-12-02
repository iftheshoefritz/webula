// The card definitions of FTB, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { coreIds } from '../costModels/titles/tableUse';
import { costAction } from './costAbilities';
import { mayCostModel } from '../costModels/titles/mayCost';

export const FTB: CardDefinition[] = [
  defineCard('Helen Noel Enterprise Psychiatrist', [
    costAction(
      "You may play this personnel at cost +3 to reveal the top four dilemmas of an opponent's dilemma pile and remove each dilemma that has a cost of 1 or more and does not require a skill from the game.",
      mayCostModel(3, 'Remove dilemmas')
    ),
  ]),
  defineCard('Delivery Boy', [
    // "Plays in your core. When you are about to play a Q event or a Temporal event, you may destroy this
    // event to play that event at cost -3."
    {
      ...costAction(
        'When you are about to play a Q event or a Temporal event, you may destroy this event to play that event at cost -3.',
        {
          family: 'standingRule',
          usesForPlay: (play, facts) =>
            play.type === 'event' && (play.keywords ?? []).some((k) => k === 'q' || k === 'temporal')
              ? coreIds('Delivery Boy', facts).map((id) => ({ id, amount: 3, effect: 'destroy' as const }))
              : [],
        }
      ),
      rank: 20,
    },
  ]),
];
