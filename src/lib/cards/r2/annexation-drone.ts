import { defineCard } from '../model';
import { score, removeSourceFromGame } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { nonHeadquartersInAlpha } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Annexation Drone', [
  // "When you play this personnel, if each of your non-headquarters missions is an [AQ] mission, score 5 points."
  whenPlayed('When you play this personnel, if each of your non-headquarters missions is an [AQ] mission, score 5 points.', {
    steps: [score(5)],
    condition: nonHeadquartersInAlpha,
    text: 'Score 5 points.',
  }),
  // "It is possible for an opponent to take command of one of your cards" (Important Game Terms, p. 9). Only a take of
  // command gives `commandLost`: "When your card is stopped, you do not "lose command" of that card." (Glossary ›
  // stopped, p. 19). "remove a card from the game, do not place it in any discard pile" (Glossary › remove from the
  // game, p. 19). Mandatory, from the bot's `botCommanded`.
  triggered(
    { when: 'command.lost' },
    triggerRow('When you lose command of this personnel, remove it from the game.', 'self', { kind: 'commandLost', self: true }, [
      removeSourceFromGame(),
    ]),
  ),
]);
