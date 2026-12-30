import { drawPerDifferentCommanded, chooseOne, shuffle, removeThisFromGame } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Historical Monitor', [
  // (#2697) The draw counts each title once among the Temporal events the player commands, in the core and placed on
  // a mission, never the stopped ones, at most four: "Draw a card for each different Temporal event you command (limit
  // 4)." An interrupt is not an event, so this one never counts itself. The opponent's deck is not on the table (#1758,
  // #2242), so there is no reveal: the player answers for the opponent's top card, and the interrupt, played into the
  // resolving zone, goes where the answer sends it. "If it is not a personnel, shuffle this interrupt into your deck":
  // into the draw deck, then shuffled. "Otherwise, remove this interrupt from the game": out of the game at once. The
  // destination turns on the answer, so the row has no static `removeFromGame`.
  ordered({
    text: "Draw a card for each different Temporal event you command (limit 4). Then, reveal the top card of an opponent's deck. If it is not a personnel, shuffle this interrupt into your deck. Otherwise, remove this interrupt from the game.",
    cost: [],
    steps: [
      drawPerDifferentCommanded([{ types: ['event'], keywords: ['temporal'] }], 4),
      chooseOne(
        {
          text: 'answer for the opponent: the top card of their deck is not a personnel',
          steps: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeck' } }, shuffle()],
        },
        { text: 'answer for the opponent: the top card of their deck is a personnel', steps: [removeThisFromGame()] },
      ),
    ],
  }),
]);
