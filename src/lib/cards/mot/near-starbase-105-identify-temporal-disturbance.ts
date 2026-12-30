import { missionAbility } from '../missionAbilities';
import { defineCard } from '../model';
import { ALWAYS } from '../modifierAbilities';

// #2861: as Ligon II Obtain Vaccine, when every attempting personnel has the [AU] icon.
export default defineCard('Near Starbase 105 Identify Temporal Disturbance', [
  missionAbility(
    'Near Starbase 105',
    'Your [AU] personnel of any affiliation may attempt this mission, replacing its requirements during that attempt with Leadership, 2 Security, and Strength>32.',
    ALWAYS,
    {
      trigger: 'requirements',
      requirements: { kind: 'replace', anyAffiliation: true, cardIcon: '[au]', skills: 'Leadership, 2 Security, and Strength>32' },
    },
  ),
]);
