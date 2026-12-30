import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Science PADD', [
  modifier(
    'Each of your Science personnel present gains Archaeology.',
    ALWAYS,
    rowAt('group', 'group', { skills: { gain: ['Archaeology'], who: { skill: 'science' } } }),
  ),
]);
