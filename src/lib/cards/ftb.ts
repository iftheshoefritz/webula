// The card definitions of FTB, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { destroyEvent, exchangeWithDualUnder } from '../effectSteps';
import { whenPlayed } from './effectAbilities';
import { missions } from '../tableView';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { coreIds } from '../costModels/titles/tableUse';
import { costAction } from './costAbilities';
import { mayCostModel } from '../costModels/titles/mayCost';

export const FTB: CardDefinition[] = [
  defineCard('Kira Nerys Defiant Leader', [
    // (#2873) "If you command [HQ] {Bajor}": a headquarters mission of the card title Bajor, as Opaka Collaborator reads
    // it. The destroy takes one event in play the player picks, on the solo table one of the player's own; with none in
    // play it has no effect (Glossary › actions › Effects, p. 15). Her second clause, "When an opponent plays an
    // interrupt, …", is not modelled: the solo table has no opponent's interrupt (#1758).
    whenPlayed('When you play this personnel, if you command [HQ] {Bajor}, you may destroy an event.', {
      steps: [destroyEvent()],
      condition: {
        kind: 'table',
        holds: (r) => missions(r, { headquarters: true, titled: 'Bajor' }).length > 0,
        text: () => 'you command [HQ] Bajor',
      },
      text: 'You may destroy an event.',
    }),
  ]),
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
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 3, text: 'three cards' } }] },
      ),
    ),
  ]),
  defineCard('Helen Noel Enterprise Psychiatrist', [
    costAction(
      "You may play this personnel at cost +3 to reveal the top four dilemmas of an opponent's dilemma pile and remove each dilemma that has a cost of 1 or more and does not require a skill from the game.",
      mayCostModel(3, 'Remove dilemmas'),
    ),
  ]),
  defineCard('Delivery Boy', [
    // "Plays in your core. When you are about to play a Q event or a Temporal event, you may destroy this
    // event to play that event at cost -3."
    {
      ...costAction('When you are about to play a Q event or a Temporal event, you may destroy this event to play that event at cost -3.', {
        family: 'standingRule',
        usesForPlay: (play, facts) =>
          play.type === 'event' && (play.keywords ?? []).some((k) => k === 'q' || k === 'temporal')
            ? coreIds('Delivery Boy', facts).map((id) => ({ id, amount: 3, effect: 'destroy' as const }))
            : [],
      }),
      rank: 20,
    },
  ]),
];
