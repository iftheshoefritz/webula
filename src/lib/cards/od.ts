// The card definitions of OD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt } from '../modifiers/builders';
import { COMPLETED, missionAbility, standingCost, WHILE_COST } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier } from './modifierAbilities';

export const OD: CardDefinition[] = [
  defineCard('Think Tank Ship Ivory Tower', [
    modifier(
      'Each Think Tank personnel aboard this ship gains Telepathy.',
      ALWAYS,
      rowAt('shipRow', 'crew', { skills: { gain: ['Telepathy'], who: { keyword: 'think tank' } } })
    ),
  ]),
  defineCard('Bassen Rift Interdict Genocidal Praetor', [
    missionAbility(
      'Bassen Rift',
      "When you complete this mission, each ship here is destroyed unless you place a personnel involved who costs 4 or more in their owner's discard pile.",
      COMPLETED,
      { trigger: 'onComplete', completion: { kind: 'discardOrDestroy', min: 4 } }
    ),
  ]),
  defineCard('Parliament Attend Diplomatic Conference', [
    standingCost(
      'Parliament',
      'While there are three personnel of different affiliations on this planet, the first Diplomacy personnel played each turn is cost -2.',
      WHILE_COST
    ),
  ]),
];
