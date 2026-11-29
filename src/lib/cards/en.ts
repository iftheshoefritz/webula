// The card definitions of En, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt, when } from '../modifiers/builders';
import { hasAffiliation } from '../modifiers/words';
import { scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';

export const En: CardDefinition[] = [
  defineCard('Akorem Laan Revered Poet', [
    modifier(
      'While two [Baj] personnel are in your discard pile, this personnel is attributes +2.',
      WHILE,
      rowAt('self', 'self', attributes(when(({ view }) => view.discard.filter((c) => c.type === 'personnel' && hasAffiliation(c, 'bajoran')).length >= 2, 2)))
    ),
  ]),
  defineCard('Thomas Riker Defiant Leader', [
    modifier(
      'While this personnel is aboard your [Fed] ship, it is Range +2.',
      WHILE,
      rowAt('aboard', 'itsShip', { range: ({ target }) => (hasAffiliation(target, 'federation') ? 2 : 0) })
    ),
  ]),
  // "You cannot complete this mission if your [Maq] personnel is on this planet." is not checked.
  defineCard('Volan III Investigate Maquis Activity', [
    scoreOnComplete('Volan III', 'When you complete this mission, if you have completed no other missions, score 5 points.', { kind: 'noOtherCompleted' }, 5),
  ]),
  defineCard('Moab IV Avert Danger', [
    scoreOnComplete(
      'Moab IV',
      'When you complete this mission, if your personnel completing it have 2 Physics or 2 Science, score 5 points.',
      { kind: 'involvedSkills', anyOf: [{ skill: 'physics', count: 2 }, { skill: 'science', count: 2 }] },
      5
    ),
  ]),
  defineCard('Valt Minor Brute Force', [
    scoreOnComplete('Valt Minor', 'When you complete this mission, if each of your personnel here is a [Kli] personnel, score 5 points.', { kind: 'hereAll', icon: '[kli]' }, 5),
  ]),
];
