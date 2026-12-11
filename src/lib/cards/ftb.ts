// The card definitions of FTB, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { exchangeWithDualUnder } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { coreIds } from '../costModels/titles/tableUse';
import { costAction } from './costAbilities';
import { mayCostModel } from '../costModels/titles/mayCost';

export const FTB: CardDefinition[] = [
  defineCard("Telle Macet's Aide", [
    // Step 3.g of a bot attempt (#2187): he is one of the unstopped attempting personnel, about to face a dual dilemma,
    // and a dual dilemma no attempt faced this turn lies beneath the attempted mission ("this mission": the one he
    // attempts). The table does not record who faced a dilemma, so it reads "this personnel has not faced this turn"
    // as no attempt faced it this turn (`underUnfacedOf`).
    triggered(
      { when: 'dilemma.aboutToFace' },
      triggerRow(
        'When this personnel is about to face a dual dilemma, you may discard three cards from hand to exchange that dilemma with a dual dilemma beneath this mission that this personnel has not faced this turn.',
        'self',
        {
          kind: 'aboutToFaceDilemma',
          self: true,
          where: (event) => event.dilemmaType === 'd' && (event.underUnfaced ?? []).some((c) => c.dilemmaType === 'd'),
        },
        [exchangeWithDualUnder()],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 3, text: 'three cards' } }] }
      )
    ),
  ]),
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
