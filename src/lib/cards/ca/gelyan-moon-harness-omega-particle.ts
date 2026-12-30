import { missionAbility } from '../missionAbilities';
import { defineCard } from '../model';
import { ALWAYS } from '../modifierAbilities';

export default defineCard('Gelyan Moon Harness Omega Particle', [
  missionAbility(
    'Gelyan Moon',
    'Your [Fed] personnel may attempt this mission, replacing its requirements during that attempt with Engineer, Medical, Officer, Physics, Science, Security, Transporters, and Cunning>48.',
    ALWAYS,
    {
      trigger: 'requirements',
      requirements: {
        kind: 'replace',
        icon: '[fed]',
        affiliation: 'federation',
        skills: 'Engineer, Medical, Officer, Physics, Science, Security, Transporters, and Cunning>48',
      },
    },
  ),
]);
