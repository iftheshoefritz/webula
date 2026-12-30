import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { limitPerTurn } from '../../useLimit';

export default defineCard("I.S.S. Avenger Admiral's Ship", [
  mustCommand('ship', 3, '[AU]'),
  // (#3051) "(limit +2)": each use makes the ship +1, so at most two uses each turn. The change is on the ship's own
  // card (`thisCard`) until the end of the turn.
  ordered({
    text: 'Discard a card from hand to make this ship attributes +1 (limit +2) until the end of the turn.',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    limit: limitPerTurn(2),
    steps: [
      {
        kind: 'modify',
        of: { kind: 'thisCard' },
        changes: { range: 1, weapons: 1, shields: 1 },
        text: 'make this ship attributes +1 until the end of the turn',
      },
    ],
  }),
]);
