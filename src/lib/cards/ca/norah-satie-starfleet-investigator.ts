import { rowAt, attributes, completedCount } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Norah Satie Starfleet Investigator', [
  modifier(
    'For each mission you have completed, this personnel is attributes +1.',
    ALWAYS,
    rowAt(
      'self',
      'self',
      attributes(({ view }) => completedCount(view)),
    ),
  ),
]);
