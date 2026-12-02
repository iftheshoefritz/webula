// The card definitions of RtG, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { COMPLETED, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { DISCARDS } from '../costModels/titles/deckDiscard';
import { MINUS } from '../costModels/titles/common';
import { costAction } from './costAbilities';
import { ifChosen } from '../costModels/titles/opponentCost';
import { mayCostModel } from '../costModels/titles/mayCost';
import { printedHeadquartersRule } from './placeAbilities';

export const RtG: CardDefinition[] = [
  defineCard('Starbase 718 Investigate Cryosatellite', [
    missionAbility(
      'Starbase 718',
      'When your personnel complete this mission, you may place any number of unique personnel with a total cost of 6 or less from your discard pile at your headquarters mission where they could be played.',
      COMPLETED,
      { trigger: 'onComplete', completion: { kind: 'discardToHq', cap: 6 } }
    ),
  ]),
  defineCard('Type III Galor', [
    // "When you play this ship, you may discard the top three cards of your deck to make this ship cost -2."
    // Offered only while the draw deck holds three cards or more (the owner's ruling).
    costAction(
      'When you play this ship, you may discard the top three cards of your deck to make this ship cost -2.',
      {
        family: 'ownCost',
        playCost: (play, facts) =>
          (facts.drawDeckTop ?? []).length >= DISCARDS
            ? {
                cost: play.printed,
                reason: `${MINUS}2 if you discard the top ${DISCARDS} cards of your deck`,
                choice: { label: `Discard the top ${DISCARDS}: ${MINUS}2`, cost: play.printed - 2, discardTop: DISCARDS },
              }
            : null,
      }
    ),
  ]),
  defineCard('Nilz Baris Agricultural Undersecretary', [
    costAction(
      'You may play this personnel at cost +3 to remove an event (or dilemma) on your non-headquarters mission from the game.',
      mayCostModel(3, 'Remove an event')
    ),
  ]),
  defineCard('Gollek', [
    // "When you play this personnel, she is cost -1 for each opponent that has an event in his or her
    // discard pile." The table has one opponent.
    costAction(
      'When you play this personnel, she is cost -1 for each opponent that has an event in his or her discard pile.',
      {
        family: 'ownCost',
        playCost: ifChosen(1, 'Event in the opponent’s discard pile', `${MINUS}1 if the opponent has an event in their discard pile`),
      }
    ),
  ]),
  // Self-Replicating Roadblock (#1789): its module reads the card by its title, no registry holds it.
  defineCard('Self-Replicating Roadblock', [
    {
      clause: 'When you play this event, name a dilemma or an event. The named event cannot be played on this mission.',
      is: 'action',
      opens: { when: 'play.played' },
      response: 'other',
      mandatory: true,
      module: 'app/decks/practice/selfReplicatingRoadblock.ts',
    },
    {
      clause: "When the named dilemma is revealed here, return it to its owner's dilemma pile.",
      is: 'action',
      opens: { when: 'dilemma.revealed' },
      response: 'other',
      mandatory: true,
      module: 'app/decks/practice/selfReplicatingRoadblock.ts',
    },
  ]),
  defineCard('Bajor Blessed of the Prophets', [
    printedHeadquartersRule('You may play [Baj] cards and equipment at this mission.'),
  ]),
];
