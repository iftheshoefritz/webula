import { toPlay } from '../../modifiers/builders';
import { holdsInHand } from '../../tableView';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { downloadTakes, fromDiscardToDeckTop, type DownloadTest } from '../../effectSteps';

// Diversionary Tactics' "[Fed] card" (#2604): a card of the Federation affiliation.
const FED_CARD: DownloadTest[] = [{ affiliations: ['federation'] }];

export default defineCard('Diversionary Tactics', [
  // "To play this interrupt, discard two [Fed] cards from hand." (#2604) is the cost of its order, which the order
  // pays. As a play requirement the rule check warns while the hand holds fewer than two [Fed] cards.
  modifier(
    'To play this interrupt, discard two [Fed] cards from hand.',
    PLAYED,
    toPlay(holdsInHand((c) => downloadTakes({ test: FED_CARD }, c.row), { text: 'you have two [Fed] cards in hand', min: 2 })),
  ),
  // Its "When an opponent plays an interrupt" response waits for an opponent's play (#2440). The order, used from the
  // hand, plays it (Rulebook v4, 2. Execute Orders, p. 10): the verb place, one [Fed] card of the discard pile to the
  // top of the draw deck. The table has one owner, the player.
  ordered({
    text: "Take a [Fed] card from your discard pile and place it on top of its owner's deck.",
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 2, test: FED_CARD, text: 'two [Fed] cards' } }],
    steps: [fromDiscardToDeckTop('a [Fed] card', FED_CARD)],
  }),
]);
