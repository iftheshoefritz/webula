import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { randomlySelected } from '../../triggers/events/dilemmaRevealed';
import { hasKeyword, printedOf } from '../../modifiers/words';

export default defineCard('Leap of Faith', [
  // An interrupt of the hand (#2685, batch 13b-1b of #2361), offered as a chip when the revealed dilemma's kept random
  // selections take one of the player's Kai, Prylar or Vedek whose printed cost is greater than the dilemma's
  // (`randomlySelected`); with two such picks the player names one (`eventSubject`). The use plays it to the discard
  // pile. The step marks him on `turnTimed`, which the next turn clears, and the dilemma bot then ignores a stop of him
  // by this dilemma and by the later ones of the turn, and does not choose him to be stopped: "When a card is selected
  // to perform an action and that card cannot perform that action, that action is ignored. … Since he cannot be
  // stopped by dilemmas, the action of stopping him is ignored" (7. Execute Orders, p. 11). A stop by the failed
  // attempt is not by a dilemma, and still applies.
  triggered(
    { when: 'dilemma.revealed' },
    triggerRow(
      'When your Kai, Prylar, or Vedek is randomly selected by a dilemma, if the cost of that dilemma is less than the cost of that personnel, he or she cannot be stopped by dilemmas until the end of this turn.',
      'hand',
      {
        kind: 'dilemmaRevealed',
        where: randomlySelected(
          (p, dilemmaCost) => ['kai', 'prylar', 'vedek'].some((k) => hasKeyword(p, k)) && printedOf(p, 'cost') > dilemmaCost,
        ),
      },
      [{ kind: 'forbid', verb: 'stop', of: { kind: 'eventSubject' }, by: 'dilemmas', until: 'turn' }],
      { may: true },
    ),
  ),
]);
