// The card definitions of FotE, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt, when } from '../modifiers/builders';
import { COST_RELATED, standingCost } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier, mustCommand, WHILE } from './modifierAbilities';
import { playDownload, titled } from '../playModels/rows';
import { resolvedAs, whenPlayed } from './effectAbilities';
import { bottomFromHand, draw } from '../effectSteps';

export const FotE: CardDefinition[] = [
  defineCard('Martinez', [
    // In a solo game the player is each player: the score counter. The skills are not modelled here.
    modifier(
      'While each player has 40 or more points, this personnel is attributes +1 and gains Diplomacy and Security.',
      WHILE,
      rowAt('self', 'self', attributes(when(({ view }) => view.score >= 40, 1)))
    ),
  ]),
  defineCard('Garvey', [
    // In a solo game the player is each player, as Martinez reads it. The skills are not modelled here.
    modifier(
      'While each player has four or more cards in hand, this personnel is attributes +1 and gains Intelligence and Officer.',
      WHILE,
      rowAt('self', 'self', attributes(when(({ view }) => view.hand.length >= 4, 1)))
    ),
  ]),
  defineCard('New Life', [mustCommand('event', 3, '[TNG]')]),
  defineCard('Romulus Patient Stronghold', [standingCost('Romulus', "When you play a {D'deridex-class ship}, it is cost -1.", COST_RELATED)]),
  defineCard('Varel', [
    whenPlayed(
      'When you play this personnel, you may download {Escaping Detection}.',
      playDownload('Escaping Detection', titled('Escaping Detection'))
    ),
  ]),
  defineCard('Miracle Working', [
    // "Draw four cards, then place three cards from hand on the bottom of your deck. Destroy this event."
    resolvedAs('To play this event, you must command a ship with four or more staffing icons. Draw four cards, then place three cards from hand on the bottom of your deck. Destroy this event.', [draw(4), bottomFromHand(3)]),
  ]),
];
