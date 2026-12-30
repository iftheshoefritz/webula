import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { losePoints, removeSourceFromGame } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { scoreAtLeast } from '../../tableView';

export default defineCard('Pemberton', [
  // "lose 5 points to" is a cost: "If the cost to play a card or perform an action requires the player to lose points
  // and that player does not have any points, that card cannot be played or that action cannot be taken." (Glossary ›
  // lose points, p. 17). With 1 to 4 points the loss stops at 0, and the 5 are scored all the same.
  // "You may": the loss has a Skip, which scores nothing.
  whenPlayed('When you play this personnel, you may lose 5 points to score 5 points.', {
    steps: [
      { ...losePoints(5), may: true },
      { kind: 'score', points: 5 },
    ],
    condition: { kind: 'table', ...scoreAtLeast(1) },
    text: 'You may lose 5 points to score 5 points.',
  }),
  // "It is possible for an opponent to take command of one of your cards" (Important Game Terms, p. 9). A stop is no
  // loss of command (Glossary › stopped, p. 19), so only `commandLost` opens it. Glossary › remove from the game, p. 19.
  triggered(
    { when: 'command.lost' },
    triggerRow('When you lose command of this personnel, remove him from the game.', 'self', { kind: 'commandLost', self: true }, [
      removeSourceFromGame(),
    ]),
  ),
]);
