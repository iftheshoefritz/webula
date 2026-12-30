import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Quinn', [
  // (#2638) "Order - Lose 5 points to make each player choose two events in play. All other events are destroyed." An
  // interrupt's order, used from the hand (Rulebook v4, 2. Execute Orders, p. 10). "Lose 5 points to …" is the cost:
  // "If the cost to play a card or perform an action requires the player to lose points and that player does not have
  // any points, that card cannot be played or that action cannot be taken." (Glossary › lose points, p. 17), so the
  // order is offered only while the score is above 0. The player keeps the two events picked, in the core or placed on
  // a mission card (`eventsInPlay`), and the rest are destroyed; with two or fewer every one is kept, as Desperate
  // Sacrifice's. At the solo table every event in play is the player's; the opponent's choice is not modelled (#2443).
  ordered({
    text: 'Lose 5 points to make each player choose two events in play. All other events are destroyed.',
    cost: [{ kind: 'score', points: -5 }],
    steps: [{ kind: 'destroy', of: { kind: 'eventsInPlay', keep: 2 } }],
  }),
]);
