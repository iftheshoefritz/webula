import { rowAt, shipAttributes } from '../../modifiers/builders';
import { counted } from '../../modifiers/model';
import { crewPersonnel, hasKeyword } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('U.S.S. Valiant Red Squad Training Ship', [
  // Cadet is a keyword.
  modifier(
    'This ship is attributes +1 for each of your Cadets aboard (limit +4).',
    ALWAYS,
    rowAt(
      'self',
      'self',
      shipAttributes(counted(({ source }) => crewPersonnel(source).filter((p) => hasKeyword(p, 'cadet')).length, 1, 4)),
    ),
  ),
]);
