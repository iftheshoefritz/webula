import { defineCard } from '../model';
import { scoreOnCompletion, usesSkill } from '../../triggers/events/missionCompleted';

// (#2942) The source's entry of the cover holds Biology (`usesSkill`), so a cover where she provides only another skill
// scores nothing: "A personnel "uses" one of his or her skills: When meeting a mission or dilemma requirement"
// (Glossary › skills, p. 19).
export default defineCard('Daneeka Reassuring Physician', [
  scoreOnCompletion(
    'When this personnel uses Biology to complete a mission, score 5 points.',
    'table',
    { cover: 'user', where: usesSkill('Biology') },
    5,
  ),
]);
