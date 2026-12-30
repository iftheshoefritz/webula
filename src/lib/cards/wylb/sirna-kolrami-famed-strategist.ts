import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Sirna Kolrami Famed Strategist', [
  // (#2826) The verb lose of Lingering Grief, with no cost. "A personnel present" may be he himself (Other Important Rules ›
  // Present, p. 13).
  usedInAttempt({
    text: 'While facing a dilemma, a personnel present may lose all of his or her skills until the end of that dilemma. You may do this only once each turn.',
    label: 'Lose all skills',
    window: 'facingDilemma',
    limit: ONCE_EACH_TURN,
    steps: [{ kind: 'lose', target: 'chosenPersonnel', of: 'allSkills', until: 'dilemma' }],
  }),
]);
