// The card definitions of SM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { playDownload, tableCondition } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { score } from '../effectSteps';
import { commandsEvents } from '../tableView';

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
];
