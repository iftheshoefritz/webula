// The card definitions of RoF, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, hasTrait, rowAt, when } from '../modifiers/builders';
import { isPersonnel } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, selfGain } from './modifierAbilities';
import { printedHeadquartersRule } from './placeAbilities';
import { SKILL_INDEX } from '../dilemmaBot/requirements';

export const RoF: CardDefinition[] = [
  defineCard("Chief O'Brien", [
    modifier('Each of your Assassins present is attributes +1.', ALWAYS, rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && hasTrait(target, 'assassin'), 1)))),
  ]),
  defineCard('Orias III Hidden Base', [
    printedHeadquartersRule("You may play [Car] Intelligence personnel, [Rom] Intelligence personnel, D'deridex-class ships, Keldon-class ships, and equipment at this mission."),
  ]),
  defineCard('Riley Shepard Smug Saboteur', [
    selfGain(
      'While this personnel is present with a Treachery Admiral, he and each Cadet present gains Intelligence and Treachery.',
      { span: 'attemptingMission', skills: ['Intelligence', 'Treachery'], partner: { anyOf: [{ traits: ['admiral'], skills: [SKILL_INDEX.treachery] }], count: 1 } }
    ),
  ]),
];
