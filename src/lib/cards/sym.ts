// The card definitions of Sym, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, otherCommanded, rowAt, when } from '../modifiers/builders';
import { hasAffiliation } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';
import { costAction } from './costAbilities';
import { commandingTitled } from '../costModels/titles/namedGroup';
import { withRows } from '../costModels/rows';

export const Sym: CardDefinition[] = [
  defineCard('Olamu', [
    // The others: the skill and the "becomes [Baj]" part are not modelled here.
    modifier(
      'While you command three [Baj] personnel, this personnel is attributes +1, gains Diplomacy, and becomes [Baj].',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => otherCommanded(c, (p) => hasAffiliation(p, 'bajoran')) >= 3, 1)))
    ),
  ]),
  defineCard('Rodriguez', [
    costAction(
      'When you play this personnel, if you command {Khan Noonien Singh}, he is cost -2.',
      withRows({ title: 'Rodriguez', family: 'ownCost' }, commandingTitled('Khan Noonien Singh', 2))
    ),
  ]),
];
