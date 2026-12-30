import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard("Purple Data's Head", [
  modifier(
    'Each of your non-unique Science personnel present gains Exobiology, Programming, and Transporters.',
    ALWAYS,
    rowAt('group', 'group', {
      skills: { gain: ['Exobiology', 'Programming', 'Transporters'], who: { skill: 'science', unique: false } },
    }),
  ),
]);
