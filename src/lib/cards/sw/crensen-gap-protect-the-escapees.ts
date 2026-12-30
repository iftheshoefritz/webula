import { missionAbility } from '../missionAbilities';
import { defineCard } from '../model';
import { ALWAYS } from '../modifierAbilities';

// As Rura Penthe Escape Gulag. The clause quotes the card data's "withs" as printed.
export default defineCard('Crensen Gap Protect the Escapees', [
  missionAbility(
    'Crensen Gap',
    'Your [Kli] personnel may attempt this mission, replacing its requirements during that attempt withs Leadership, Officer, Treachery, and Strength>30.',
    ALWAYS,
    {
      trigger: 'requirements',
      requirements: { kind: 'replace', icon: '[kli]', affiliation: 'klingon', skills: 'Leadership, Officer, Treachery, and Strength>30' },
    },
  ),
]);
