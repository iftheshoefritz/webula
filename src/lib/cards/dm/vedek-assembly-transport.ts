import { rowAt, shipAttributes } from '../../modifiers/builders';
import { crewPersonnel, hasKeyword } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Vedek Assembly Transport', [
  // Each keyword once: two Vedeks give +1.
  modifier(
    'This ship is attributes +1 for each of these keywords you have aboard: Kai, Prylar and Vedek.',
    ALWAYS,
    rowAt(
      'self',
      'self',
      shipAttributes(
        ({ source }) => ['kai', 'prylar', 'vedek'].filter((word) => crewPersonnel(source).some((p) => hasKeyword(p, word))).length,
      ),
    ),
  ),
]);
