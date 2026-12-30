import { rowAt, attributes, completedCount } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Neelix Valued Guide', [
  modifier(
    'This personnel is attributes +1 for each of your completed space missions.',
    ALWAYS,
    rowAt(
      'self',
      'self',
      attributes(({ view }) => completedCount(view, 's')),
    ),
  ),
]);
