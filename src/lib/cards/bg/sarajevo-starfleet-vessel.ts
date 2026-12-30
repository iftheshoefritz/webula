import { rowAt, shipAttributes } from '../../modifiers/builders';
import { crewPersonnel, hasSkill } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Sarajevo Starfleet Vessel', [
  modifier(
    'While you have a Transporters personnel aboard this ship, it is attributes +1.',
    WHILE,
    rowAt(
      'self',
      'self',
      shipAttributes(({ source }) => (crewPersonnel(source).some((p) => hasSkill(p, 'transporters')) ? 1 : 0)),
    ),
  ),
]);
