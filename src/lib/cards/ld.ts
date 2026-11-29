// The card definitions of LD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt } from '../modifiers/builders';
import { hereAt, isPersonnel } from '../modifiers/words';
import { missionAttributes, standingCost, WHILE_COST } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier } from './modifierAbilities';

export const LD: CardDefinition[] = [
  defineCard('Orlitus Cluster Astronomical Survey', [
    // "Here" reads as "at this mission": the away team and the crews of the ships here. A personnel with no cost gets
    // none.
    modifier(
      'Each of your personnel here with a cost of 1 or less is attributes +1.',
      ALWAYS,
      rowAt(
        'mission',
        'any',
        attributes(({ view, slot, target }) => {
          const cost = String(target.row?.cost ?? '').trim();
          return isPersonnel(target) && cost !== '' && Number(cost) <= 1 && hereAt(view, slot!.index, target) ? 1 : 0;
        })
      )
    ),
    missionAttributes('Orlitus Cluster', 'Each of your personnel here with a cost of 1 or less is attributes +1.'),
  ]),
  defineCard('Kelsid II Establish Settlement', [
    standingCost('Kelsid II', 'While this mission is complete, the first personnel you play at a [DQ] mission each turn is cost -1.', WHILE_COST),
  ]),
];
