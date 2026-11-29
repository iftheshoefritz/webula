// The card definitions of ATtS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, completedCount, rowAt, when } from '../modifiers/builders';
import { COST_RELATED, keywordEvent, standingCost } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';
import { playDownload, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';

export const ATtS: CardDefinition[] = [
  defineCard('Nadia Myers', [
    modifier(
      'While you command two completed space missions, this personnel is attributes +2.',
      WHILE,
      rowAt('self', 'self', attributes(when(({ view }) => completedCount(view, 's') >= 2, 2)))
    ),
  ]),
  defineCard("B'hava'el Prevent Systemic Annihilation", [
    keywordEvent("B'hava'el", 'When you play a Paranoia event, if this mission is complete, that event is cost -1.'),
  ]),
  defineCard('Deep Space Station K-7 Monitor Federation Commerce', [
    // The placement on an opponent's mission or ship is not checked: the table has none.
    standingCost(
      'Deep Space Station K-7',
      "When you play an Infiltrator, if this mission is complete, that personnel is cost -1 and you may place him or her on an opponent's planet mission or aboard an opponent's ship.",
      COST_RELATED
    ),
  ]),
  defineCard('Quatal Prime Quiet Mining Colony', [
    standingCost('Quatal Prime', 'When you play an event on a mission, if each of your missions is Region: Demilitarized Zone, it is cost -1.', COST_RELATED),
  ]),
  defineCard('Vance Sympathetic Pilot', [
    whenPlayed(
      'When you play this personnel, you may download {Not Easily Taken}.',
      playDownload('Not Easily Taken', titled('Not Easily Taken'))
    ),
  ]),
];
