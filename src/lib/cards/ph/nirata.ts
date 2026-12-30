import { rowAt, incompleteNonHeadquarters } from '../../modifiers/builders';
import { each } from '../../modifiers/model';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Nirata', [
  // Read as Drenol.
  modifier(
    'This personnel is Integrity +1 and Cunning +1 for each incomplete non-headquarters mission you command.',
    ALWAYS,
    rowAt(
      'self',
      'self',
      each(['integrity', 'cunning'], ({ view }) => incompleteNonHeadquarters(view)),
    ),
  ),
]);
