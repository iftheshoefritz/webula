import { rowAt, shipAttributes } from '../../modifiers/builders';
import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';
import { completedMissionModel } from '../../costModels/titles/completedMission';
import { costAction } from '../costAbilities';

export default defineCard('A. G. Robinson Prototype Captain', [
  modifier(
    'Each of your [SF] ships is attributes +1.',
    ALWAYS,
    rowAt(
      'commanded',
      'shipsOnRows',
      shipAttributes(({ target }) => (hasAffiliation(target, 'starfleet') ? 1 : 0)),
    ),
  ),
  costAction(
    'When you play this personnel, if you have completed a mission requiring Astrometrics or Navigation, he is cost -4.',
    completedMissionModel('A. G. Robinson Prototype Captain', 'A. G. Robinson', 'Astrometrics', 'Navigation'),
  ),
]);
