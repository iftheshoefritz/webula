import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { ownModel, countOf, isSpace } from '../../costModels/titles/missionCount';

export default defineCard('Tom Paris Competitive Pilot', [
  // "When you play this personnel, if you command four space missions, he is cost -3." Four or more.
  costAction(
    'When you play this personnel, if you command four space missions, he is cost -3.',
    ownModel('Tom Paris Competitive Pilot', 'Tom Paris', ({ play, facts }) => {
      const n = countOf(facts, isSpace);
      return n >= 4 ? { cost: play.printed - 3, reason: `you command ${n} space missions` } : null;
    }),
  ),
]);
