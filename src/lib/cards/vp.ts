// The card definitions of VP, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, others, rowAt, when } from '../modifiers/builders';
import { hasAffiliation, hasIcon, hasKeyword, hasSkill, isPersonnel } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, WHILE } from './modifierAbilities';

export const VP: CardDefinition[] = [
  defineCard('Elim Garak Federation Agent', [
    modifier(
      'Your Intelligence personnel present are each attributes +1.',
      ALWAYS,
      rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && hasSkill(target, 'intelligence'), 1)))
    ),
  ]),
  defineCard("S'rrel", [
    modifier(
      'While this personnel is present with your Honor personnel, he is Integrity +2. While this personnel is present with your Treachery personnel, he is Strength +2.',
      WHILE,
      rowAt('self', 'self', {
        integrity: when((c) => others(c, (p) => hasSkill(p, 'honor')) > 0, 2),
        strength: when((c) => others(c, (p) => hasSkill(p, 'treachery')) > 0, 2),
      })
    ),
  ]),
  defineCard('Stefan DeSeve Disillusioned Expatriate', [
    // He is a Dissident himself, and is not present with himself.
    modifier(
      'While this personnel is present with a {Dissident} or a [Fed][Cmd] personnel, he is attributes +1.',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => others(c, (p) => hasKeyword(p, 'dissident') || (hasAffiliation(p, 'federation') && hasIcon(p, 'cmd'))) > 0, 1)))
    ),
  ]),
];
