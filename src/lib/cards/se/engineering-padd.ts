import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Engineering PADD', [
  modifier(
    'Each of your Engineer personnel present gains Astrometrics.',
    ALWAYS,
    rowAt('group', 'group', { skills: { gain: ['Astrometrics'], who: { skill: 'engineer' } } }),
  ),
]);
