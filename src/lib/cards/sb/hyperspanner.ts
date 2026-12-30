import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Hyperspanner', [
  modifier(
    'While at a [GQ] planet mission, each of your Engineer personnel present gain Anthropology and Geology.',
    WHILE,
    rowAt('group', 'group', {
      skills: {
        gain: ['Anthropology', 'Geology'],
        who: { skill: 'engineer' },
        where: (c) => c.slot?.quadrant === 'g' && c.slot.type === 'p',
      },
    }),
  ),
]);
