import { missionAbility } from '../missionAbilities';
import { defineCard } from '../model';
import { ALWAYS } from '../modifierAbilities';

// As Gelyan Moon: the card data names the affiliation of a [Dom] personnel "Dominion".
export default defineCard('Internment Camp 371 Rescue Prisoners of War', [
  missionAbility(
    'Internment Camp 371',
    'Your [Dom] personnel may attempt this mission, replacing its requirements during that attempt with Exobiology, Leadership, Security, Treachery, and Strength>32.',
    ALWAYS,
    {
      trigger: 'requirements',
      requirements: {
        kind: 'replace',
        icon: '[dom]',
        affiliation: 'dominion',
        skills: 'Exobiology, Leadership, Security, Treachery, and Strength>32',
      },
    },
  ),
]);
