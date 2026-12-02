// The card definitions of SM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { playDownload, tableCondition } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { score } from '../effectSteps';
import { commandsEvents } from '../tableView';
import { cardsText, DISCARDS } from '../costModels/titles/deckDiscard';
import { WHILE_COST } from './missionAbilities';
import { costRule } from './costAbilities';
import { discardCostModel } from '../costModels/titles/mayCost';
import { selfGain } from './modifierAbilities';

export const SM: CardDefinition[] = [
  defineCard('Klaa Dauntless Hunter', [
    // "When you play this personnel, if you command a Maneuver event, score 5 points."
    whenPlayed(
      'When you play this personnel, if you command a Maneuver event, score 5 points.',
      {
        steps: [score(5)],
        condition: tableCondition(commandsEvents({ keyword: 'maneuver', text: 'you command a Maneuver event' })),
        text: 'Score 5 points.',
      }
    ),
  ]),
  defineCard('Vekma Impartial Appraiser', [
    whenPlayed(
      'When you play this personnel, you may download a Human personnel.',
      playDownload('a Human personnel', { types: ['personnel'], species: ['human'] })
    ),
  ]),
  defineCard('Alliance Galor', [
    // "When you play this ship, discard the top three cards of your deck. This ship is cost -1 for each
    // Human personnel discarded in this way." A short deck discards what it holds and counts those.
    costRule(
      'This ship is cost -1 for each Human personnel discarded in this way.',
      {
        family: 'ownCost',
        playCost: (play, facts) => {
          const top = (facts.drawDeckTop ?? []).slice(0, DISCARDS);
          if (!top.length) return { cost: play.printed, reason: 'no card discarded, the draw deck is empty' };
          const humans = top.filter((c) => c.type === 'personnel' && c.species.includes('human')).length;
          return {
            cost: Math.max(0, play.printed - humans),
            reason: `${humans} Human personnel of ${cardsText(top.length)} discarded`,
            discard: { ids: top.map((c) => c.id) },
          };
        },
      }
    ),
  ]),
  defineCard('Errol', [
    costRule(
      'While this personnel is in your discard pile, you may play him from your discard pile at cost +1.',
      discardCostModel(1),
      WHILE_COST
    ),
  ]),
  defineCard('Julian Bashir Visiting Colleague', [
    selfGain(
      'While this personnel is present with an Android, he gains Engineer and Programming.',
      { span: 'attemptingMission', skills: ['Engineer', 'Programming'], partner: { anyOf: [{ traits: ['android'] }], count: 1 } }
    ),
  ]),
];
