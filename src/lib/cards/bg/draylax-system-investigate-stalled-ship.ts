import { missionAbility } from '../missionAbilities';
import { defineCard } from '../model';
import { ALWAYS } from '../modifierAbilities';

// #2861: as Ligon II Obtain Vaccine, for personnel that are not [SF].
export default defineCard('Draylax System Investigate Stalled Ship', [
  missionAbility(
    'Draylax System',
    'Your personnel of any affiliation may attempt this mission, replacing its requirements during that attempt with Biology, Officer, 2 Treachery, and Strength>36.',
    ALWAYS,
    {
      trigger: 'requirements',
      requirements: { kind: 'replace', anyAffiliation: true, skills: 'Biology, Officer, 2 Treachery, and Strength>36' },
    },
  ),
]);
