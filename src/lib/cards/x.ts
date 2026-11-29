// The card definitions of X, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt } from '../modifiers/builders';
import { hasAffiliation } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';
import { requiresSkill } from '../tableView';
import { atThatMission, scoreOnCompletion } from '../triggers/titles/completion';

export const X: CardDefinition[] = [
  defineCard('Benjamin Sisko Shipwright', [
    modifier(
      'While this personnel is aboard a [Baj] ship, it is Range +1.',
      WHILE,
      rowAt('aboard', 'itsShip', { range: ({ target }) => (hasAffiliation(target, 'bajoran') ? 1 : 0) })
    ),
  ]),
  defineCard('U.S.S. Enterprise-D Explorer', [
    scoreOnCompletion(
      'When you complete a space mission requiring Diplomacy, if this ship is at that mission, score 10 points.',
      'table',
      { mission: { type: 's', where: (m) => requiresSkill(m, 'diplomacy') }, where: atThatMission },
      10
    ),
  ]),
];
