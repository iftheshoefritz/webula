import { beginCombat } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

// The Will of the Collective (#2654): the verb begin combat, or an engagement, the player's choice, as All-Out War's: a
// `chooseOne` whose options each begin one, each offered only while a group may begin it (Other Important Rules ›
// Combat, pp. 13–14, › Engagements, p. 14). "If you win, randomly select an opponent's personnel involved, take
// command of that personnel, and place him or her aboard your [Bor] ship at that mission": the opponent's personnel
// are not on the table (#2242), and nothing gives the player command of an opponent's card (#1758), so on a win the
// log and the panel tell the player to do it by hand. Changed History, its partner, acts only on the loser's deck and
// stays unmodelled.
// Limara'Son Fierce Soldier (#3068): the verb begin combat, only of a group that involves him (`source: 'involved'`).
// "randomly kill an opponent's personnel involved": the opponent's personnel are not on the table (#2242), so on a win
// the log and the panel tell the player to kill one by hand, as Born for Conquest's. "Place this personnel in his
// owner's discard pile after combat": a step after the combat, so it runs once the end has stopped the personnel
// involved (Other Important Rules › Combat, p. 14), won, lost or tied. A place, not a kill (Glossary › play and place).
export default defineCard("Limara'Son Fierce Soldier", [
  ordered({
    text: "Begin combat involving this personnel. If you win, randomly kill an opponent's personnel involved. Place this personnel in his owner's discard pile after combat.",
    cost: [],
    steps: [
      beginCombat('personnel', [{ types: ['personnel'] }], [], {
        byHand: "randomly kill an opponent's personnel involved",
        source: 'involved',
      }),
      { kind: 'place', of: { kind: 'selected', of: { kind: 'thisCard' }, text: 'this personnel' }, to: { kind: 'discardPile' } },
    ],
  }),
]);
