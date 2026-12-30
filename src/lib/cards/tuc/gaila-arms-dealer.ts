import { defineCard } from '../model';
import { cardTitleOf } from '../../cardTitle';
import { costRule } from '../costAbilities';
import { withAbility } from '../../costModels/titles/counterLimit';

export default defineCard('Gaila Arms Dealer', [
  // "At the start of each of your turns, you may take an equipment from beneath your {Ferenginar} and place it
  // in your discard pile to spend 4 additional counters this turn." A choice of the turn while Gaila is
  // commanded and Ferenginar is one of the missions. The table puts no equipment beneath a mission, so the
  // equipment is the player's word.
  {
    ...costRule(
      'you may take an equipment from beneath your {Ferenginar} and place it in your discard pile to spend 4 additional counters this turn.',
      {
        label: 'Gaila',
        family: 'limit',
        turnChoices: (facts) =>
          withAbility('gaila arms dealer', facts) && (facts.missions ?? []).some((m) => cardTitleOf(m.name) === 'Ferenginar Financial Hub')
            ? [{ label: 'Equipment from Ferenginar: +4', limit: 4 }]
            : [],
      },
    ),
    rank: 10,
  },
]);
