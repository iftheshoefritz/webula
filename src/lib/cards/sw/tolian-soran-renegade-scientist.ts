import { stopRandomPresent } from '../../effectSteps';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

// (#2960, 8c-1 of #2830) "A personnel "uses" one of his or her skills: When meeting a mission or dilemma requirement"
// (Rulebook v4, Glossary › skills, p. 19). The table records who met a requirement only for a completion, its cover
// (`cover: 'user'`); a dilemma's Resolve names no users, so the use at a dilemma is not heard. Mandatory, with no "may".
// "One of your personnel present" is an unstopped personnel of the player's in his away team or crew (Other
// Important Rules › Present, p. 13), himself among them, as the text says no "another", rolled by the page at the take.
export default defineCard('Tolian Soran Renegade Scientist', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses a skill, randomly stop one of your personnel present.',
      'table',
      { kind: 'missionCompleted', cover: 'user' },
      [stopRandomPresent()],
    ),
  ),
]);
