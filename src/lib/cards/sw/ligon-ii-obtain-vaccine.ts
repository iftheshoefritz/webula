import { missionAbility } from '../missionAbilities';
import { defineCard } from '../model';
import { ALWAYS } from '../modifierAbilities';

// #2861: personnel no icon of the mission allows attempt it with the replacement (`replacedRequirementsOf`).
export default defineCard('Ligon II Obtain Vaccine', [
  missionAbility(
    'Ligon II',
    'Your personnel of any affiliation may attempt this mission, replacing its requirements during that attempt with Biology, Leadership, Security, Treachery, and Strength>32.',
    ALWAYS,
    {
      trigger: 'requirements',
      requirements: { kind: 'replace', anyAffiliation: true, skills: 'Biology, Leadership, Security, Treachery, and Strength>32' },
    },
  ),
]);
