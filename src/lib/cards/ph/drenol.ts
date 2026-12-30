import { rowAt, incompleteNonHeadquarters } from '../../modifiers/builders';
import { each } from '../../modifiers/model';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Drenol', [
  modifier(
    'This personnel is Cunning +1 and Strength +1 for each incomplete non-headquarters mission you command.',
    ALWAYS,
    rowAt(
      'self',
      'self',
      each(['cunning', 'strength'], ({ view }) => incompleteNonHeadquarters(view)),
    ),
  ),
]);
