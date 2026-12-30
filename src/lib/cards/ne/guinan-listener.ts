import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Guinan Listener', [
  // (#2902) No "may": the player scores 5. "When a single action affects multiple players, each player performs that
  // action in turn order starting with the owner of the card." (Glossary › actions, p. 15) The opponents' 5 points are
  // not reachable on the solo table (#2242): the bot keeps no score.
  whenPlayed('When you play this personnel, each player scores 5 points.', {
    steps: [{ kind: 'score', points: 5 }],
    text: 'Each player scores 5 points.',
  }),
]);
