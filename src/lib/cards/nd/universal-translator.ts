import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Universal Translator', [
  modifier(
    'Each of your Officer personnel present gains Diplomacy.',
    ALWAYS,
    rowAt('group', 'group', { skills: { gain: ['Diplomacy'], who: { skill: 'officer' } } }),
  ),
]);
