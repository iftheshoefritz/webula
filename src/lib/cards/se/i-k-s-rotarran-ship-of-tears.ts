import { rowAt } from '../../modifiers/builders';
import { counted } from '../../modifiers/model';
import { crewPersonnel, hasSkill, hasWord } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('I.K.S. Rotarran Ship of Tears', [
  // Klingon is the species, as `gains.ts` reads it.
  modifier(
    'For each Honor Klingon aboard this ship, it is Weapons +1 (limit +3).',
    ALWAYS,
    rowAt('self', 'self', {
      weapons: counted(
        ({ source }) => crewPersonnel(source).filter((p) => hasSkill(p, 'honor') && hasWord(p.row?.species, 'klingon')).length,
        1,
        3,
      ),
    }),
  ),
]);
