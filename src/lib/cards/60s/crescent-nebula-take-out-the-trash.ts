import { missionAbility } from '../missionAbilities';
import { defineCard } from '../model';
import { ALWAYS } from '../modifierAbilities';

export default defineCard('Crescent Nebula Take Out the Trash', [
  missionAbility('Crescent Nebula', 'Add Intelligence to the requirements of each of your other non-[Fed] missions.', ALWAYS, {
    trigger: 'requirements',
    requirements: { kind: 'add', add: ['Intelligence'], exceptIcon: '[fed]' },
  }),
]);
