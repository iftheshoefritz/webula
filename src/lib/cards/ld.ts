// The card definitions of LD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt } from '../modifiers/builders';
import { hereAt, isPersonnel } from '../modifiers/words';
import { missionAttributes, standingCost, WHILE_COST } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier } from './modifierAbilities';
import { playDownload } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';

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
  defineCard('Harry Kim Remorseful Survivor', [
    // "… You may reveal an interrupt or a Temporal card and take it into hand. …"
    whenPlayed(
      'When you play this personnel, you may examine the top four cards of your deck. You may reveal an interrupt or a Temporal card and take it into hand. Place the remaining cards on the bottom of your deck in any order.',
      {
        steps: [{ kind: 'examine', count: 4, take: { kind: 'fixed', count: 1 }, mustTake: false, test: { kind: 'typeOrKeyword', types: ['interrupt'], keywords: ['temporal'] }, testText: 'an interrupt or a Temporal card', rest: 'bottomOrdered', may: true }],
        text: 'You may examine the top four cards of your deck. You may reveal an interrupt or a Temporal card and take it into hand. Place the remaining cards on the bottom of your deck in any order.',
      }
    ),
  ]),
  defineCard('Penk Unscrupulous Promoter', [
    whenPlayed(
      'When you play this personnel, you may download a Tsunkatse card.',
      playDownload('a Tsunkatse card', { keywords: ['tsunkatse'] })
    ),
  ]),
];
