// The card definitions of ND, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, when } from '../modifiers/builders';
import { hasKeyword, isEquipment } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, WHILE } from './modifierAbilities';

export const ND: CardDefinition[] = [
  defineCard("Miles O'Brien Ill-Equipped Storyteller", [
    // An equipment with the Orb keyword in his group. The skill is not modelled here.
    modifier(
      'While this personnel is equipped with an Orb, he is Integrity +2 and gains Anthropology.',
      WHILE,
      rowAt('self', 'self', { integrity: when(({ group }) => (group ?? []).some((c) => isEquipment(c) && hasKeyword(c, 'orb')), 2) })
    ),
  ]),
  defineCard('Universal Translator', [
    modifier('Each of your Officer personnel present gains Diplomacy.', ALWAYS, rowAt('group', 'group', { skills: { gain: ['Diplomacy'], who: { skill: 'officer' } } })),
  ]),
];
