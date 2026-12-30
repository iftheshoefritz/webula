import { attemptingPersonnelAt } from '../../tableView';
import { rowAt } from '../../modifiers/builders';
import { hasAffiliation } from '../../modifiers/words';
import { missionAbility } from '../missionAbilities';
import { defineCard } from '../model';
import { ALWAYS, modifier, WHILE } from '../modifierAbilities';

// (#2927) The replacement as Rura Penthe Escape Gulag's: the bot reads it during an attempt whose every unstopped
// attempting personnel is Borg (`replacedRequirementsOf`). "Making it worth 35 points" during that same attempt, by the
// same test (`requirementRules.ts` imports the card definitions, so this file cannot import it): read
// where the table view builds its missions (`pointsChangeOf`), the change from the printed points to 35, so the point
// box and every "worth 40 or more" reader read 35 until the attempt ends. Another card's change of its points adds to
// the 35. Scoring stays manual. The affiliation line, "Any affiliation (except [Bor]) may attempt this mission.", is not
// modelled.
export default defineCard('Grid 986 Destroy Transwarp Hub', [
  missionAbility(
    'Grid 986',
    'Your [Bor] personnel may attempt this mission, making it worth 35 points and replacing its requirements during that attempt with Engineer, Programming, 2 Security, and Cunning>34.',
    ALWAYS,
    {
      trigger: 'requirements',
      requirements: { kind: 'replace', icon: '[bor]', affiliation: 'borg', skills: 'Engineer, Programming, 2 Security, and Cunning>34' },
    },
  ),
  modifier(
    'Your [Bor] personnel may attempt this mission, making it worth 35 points and replacing its requirements during that attempt with Engineer, Programming, 2 Security, and Cunning>34.',
    WHILE,
    rowAt('mission', 'self', {
      points: ({ view, slot }) => {
        const attempting = attemptingPersonnelAt(view, slot.index);
        return attempting.length && attempting.every((p) => hasAffiliation(p, 'borg')) ? 35 - slot.points : 0;
      },
    }),
  ),
]);
