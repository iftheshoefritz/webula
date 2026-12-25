// The card definitions of AoY, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { COMPLETED, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { costAction } from './costAbilities';
import { mayChoice } from '../costModels/titles/handAndDiscard';
import { beginCombat } from '../effectSteps';
import { ordered } from './effectAbilities';

export const AoY: CardDefinition[] = [
  // Bar Brawl (#2736): an interrupt's order, used from the hand, which plays it (Execute Orders, p. 10), on the verb begin
  // combat (#2649, Rulebook › Other Important Rules › Combat, pp. 13–14). "Involving your three [Pa] Klingon personnel":
  // a group with at least three unstopped [Pa] Klingons, since "The combat involves all of your unstopped personnel
  // there" (p. 13), and the total counts every one of them, by printed cost. "When you are about to win, your opponent
  // may prevent this combat …": the result asks the player whether the opponent prevents it (`preventable`); a prevented
  // combat scores nothing, and the personnel go back to the hand, so the end stops no one.
  defineCard('Bar Brawl', [
    ordered({
      text: "Begin combat involving your three [Pa] Klingon personnel, comparing total cost instead of Strength. When you are about to win, your opponent may prevent this combat and return each personnel involved to their owners' hands. If you win, score 10 points.",
      cost: [],
      steps: [
        beginCombat(
          '[Pa] Klingon personnel',
          [{ types: ['personnel'], icons: ['[pa]'], species: ['klingon'] }],
          [{ kind: 'score', points: 10 }],
          {
            count: 3,
            compare: 'cost',
            preventable: { text: "Your opponent may prevent this combat and return each personnel involved to their owners' hands." },
          },
        ),
      ],
    }),
  ]),
  defineCard('Gateway Flee in Terror', [
    missionAbility('Gateway', 'When you complete this mission, flip it over.', COMPLETED, {
      trigger: 'onComplete',
      completion: { kind: 'flip' },
    }),
  ]),
  defineCard('Gonik', [
    costAction('When you play this personnel, you may choose an opponent to draw a card to make him cost -1.', {
      family: 'ownCost',
      playCost: mayChoice(1, 'Opponent draws a card', 'you may have an opponent draw a card'),
    }),
  ]),
  defineCard('Jane Taylor', [
    // (#3053) The cost kills her (`kill` `thisCard`). "A Harbinger dilemma on a mission" is one placed on a mission card
    // of any slot with the keyword Harbinger, with cards on it or not (`pickedDilemma` with `onMission`); one beneath a
    // mission is not on it. Removed, it is separated from the other cards (Glossary › remove from the game, p. 19). With
    // none on a mission, the effect does nothing (Glossary › actions › Effects, p. 15).
    ordered({
      text: 'Kill this personnel to remove a Harbinger dilemma on a mission from the game.',
      cost: [{ kind: 'kill', of: { kind: 'thisCard' } }],
      steps: [
        {
          kind: 'removeFromGame',
          of: {
            kind: 'pickedDilemma',
            onMission: { test: [{ types: ['dilemma'], keywords: ['harbinger'] }], testText: 'a Harbinger dilemma' },
          },
        },
      ],
    }),
  ]),
  defineCard('Woteln', [
    // "When you play this personnel, you may choose a personnel in an opponent's discard pile they do not
    // command to make this personnel cost -2." The table models no opponent's discard pile.
    costAction(
      "When you play this personnel, you may choose a personnel in an opponent's discard pile they do not command to make this personnel cost -2.",
      {
        family: 'ownCost',
        playCost: mayChoice(
          2,
          'Choose a personnel in the opponent’s discard pile',
          'you may choose a personnel in an opponent’s discard pile',
        ),
      },
    ),
  ]),
];
