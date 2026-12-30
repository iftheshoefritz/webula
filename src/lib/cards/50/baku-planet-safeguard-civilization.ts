import { scoreOnComplete } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard("Ba'ku Planet Safeguard Civilization", [
  scoreOnComplete(
    "Ba'ku Planet",
    'When you complete this mission, if none of your personnel completing it have Treachery, each player scores 5 points.',
    { kind: 'involvedLack', skill: 'treachery' },
    5,
    "each opponent's 5 points",
  ),
]);
