import { missionAbility } from '../missionAbilities';
import { defineCard } from '../model';
import { ALWAYS } from '../modifierAbilities';

export default defineCard('Rura Penthe Escape Gulag', [
  missionAbility(
    'Rura Penthe',
    'Your [Kli] personnel may attempt this mission, replacing its requirements during that attempt with Geology, Officer, Security, and Strength>28.',
    ALWAYS,
    {
      trigger: 'requirements',
      requirements: { kind: 'replace', icon: '[kli]', affiliation: 'klingon', skills: 'Geology, Officer, Security, and Strength>28' },
    },
  ),
]);
