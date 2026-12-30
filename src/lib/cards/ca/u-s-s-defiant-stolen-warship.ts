import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';
import { ordered } from '../effectAbilities';

export default defineCard('U.S.S. Defiant Stolen Warship', [
  // (#3044) On the solo table every mission is the player's (#2242, #1758), so "this mission's owner" is the player, who
  // places a card of the hand on top of the draw deck, as William Gardner's (`sl/william-gardner.ts`). No "may"; with an empty hand
  // it has no effect (Glossary › actions › Effects, p. 15). The condition is shown, not checked.
  ordered({
    text: "If this ship is staffed and at a non-headquarters mission, this mission's owner places a card from hand on top of his or her deck. You may do this only once each turn.",
    condition: {
      kind: 'unchecked',
      needs: 'a check of its staffing and its mission',
      text: 'this ship is staffed and at a non-headquarters mission',
    },
    cost: [],
    limit: ONCE_EACH_TURN,
    steps: [{ kind: 'place', of: { kind: 'fromHand', count: 1, text: 'a card' }, to: { kind: 'drawDeckTop' } }],
  }),
]);
