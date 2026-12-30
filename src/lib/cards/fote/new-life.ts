import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { draw } from '../../effectSteps';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

export default defineCard('New Life', [
  mustCommand('event', 3, '[TNG]'),
  // (#2560) "When a player attempts a mission with six or more personnel, he or she draws a card. Then, you draw a
  // card." Step 1.b of the attempt (Glossary › attempting missions, p. 16: "your personnel begin a mission attempt"),
  // `attemptStarted`, with six or more unstopped personnel attempting at that moment; one who joins later does not
  // count (#2475). The bot never attempts a mission, so the attempt is the player's, who draws both cards.
  triggered(
    { when: 'attempt.begins' },
    triggerRow(
      'When a player attempts a mission with six or more personnel, he or she draws a card. Then, you draw a card.',
      'core',
      { kind: 'attemptStarted', where: (event) => event.personnel.length >= 6 },
      [draw(1), draw(1)],
    ),
  ),
]);
