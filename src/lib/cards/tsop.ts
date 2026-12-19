// The card definitions of TSOP, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { toPlay } from '../modifiers/builders';
import { commands } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { chooseOne, fromDiscardToDeckBottom } from '../effectSteps';
import type { CostStep } from '../costSteps';
import { ordered } from './effectAbilities';
import { modifier, PLAYED } from './modifierAbilities';
import { costAction } from './costAbilities';
import { mayCostModel } from '../costModels/titles/mayCost';

// "Stop two of your personnel" (#2402): one stop step for each, each one of the player's unstopped personnel.
const STOP_ONE: CostStep = { kind: 'stop', of: { kind: 'yourPersonnel', test: [{ types: ['personnel'] }], text: 'one of your personnel' } };

export const TSOP: CardDefinition[] = [
  defineCard('Deal With the Count Man', [
    modifier(
      'To play this event, you must command a Thief.',
      PLAYED,
      toPlay(commands({ of: 'personnel', unstopped: true, keyword: 'thief' }, 'a Thief', { text: 'you must command a Thief' })),
    ),
  ]),
  defineCard('Number One Reputable Officer', [
    costAction(
      "You may play this personnel at cost +2 to choose up to three of your personnel in your opponents' brigs and place them at your headquarters mission.",
      mayCostModel(2, 'Free three from brigs'),
    ),
  ]),
  defineCard('Old Feelings', [
    // An interrupt's order (#2402), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This
    // includes playing interrupts"). The cost is two stops, each one of the player's unstopped personnel; then the
    // player chooses one option. "Take a personnel from your discard pile" is the verb place from the discard pile to
    // the bottom of the draw deck: the table has one owner, the player.
    ordered({
      text: "Stop two of your personnel to choose one: remove a dilemma that has no cards on it in your core from the game; or take a personnel from your discard pile and place him or her on the bottom of his or her owner's deck.",
      cost: [STOP_ONE, STOP_ONE],
      steps: [
        chooseOne(
          {
            text: 'remove a dilemma that has no cards on it in your core from the game',
            steps: [{ kind: 'removeFromGame', of: { kind: 'pickedDilemma', inCore: true } }],
          },
          {
            text: "take a personnel from your discard pile and place him or her on the bottom of his or her owner's deck",
            steps: [fromDiscardToDeckBottom('a personnel', [{ types: ['personnel'] }])],
          },
        ),
      ],
    }),
  ]),
];
