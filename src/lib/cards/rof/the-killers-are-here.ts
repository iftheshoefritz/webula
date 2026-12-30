import { beginEngagement, destroyThis } from '../../effectSteps';
import { ONCE_EACH_TURN } from '../../useLimit';
import { ordered } from '../effectAbilities';
import { defineCard } from '../model';

// The Killers Are Here (#2737): the kill is the cost, what comes before "to" (Glossary › actions › Costs, p. 15), the
// player's pick of a [TOS] Assassin (a keyword of the card data) aboard a [TOS] ship; the payment records his ship, and
// the engagement involves that ship alone (`costShip`). "The engagement involves one of your ships (which must be
// staffed)" and "You cannot begin an engagement at a headquarters mission." (Other Important Rules › Engagements,
// p. 14): the cost takes only an Assassin whose ship, without him, is staffed at a mission that is not a headquarters
// mission (`engages`), so the order is offered only while it can begin. "If you win, choose an opponent's personnel
// involved to be killed": the opponent's personnel are not on the table (#2242), so the log and the panel tell the
// player to do it by hand. "Otherwise, destroy this event": a loss or a tie ("If the totals are tied, there is no
// winner.", p. 14) sends it to the discard pile. The ship and its crew are then stopped. The text has no "Plays in
// your core", so the table resolves it on play; "All others stay in play until something else destroys them" (Types
// of Cards › Event, p. 5), so the player moves it to the core (Resolved → Core), where its order is offered.
export default defineCard('The Killers Are Here', [
  ordered({
    text: "Kill your [TOS] Assassin aboard your [TOS] ship to begin an engagement involving that ship. If you win, choose an opponent's personnel involved to be killed. Otherwise, destroy this event. You may do this only once each turn.",
    cost: [
      {
        kind: 'kill',
        of: {
          kind: 'yourPersonnelAboard',
          ship: [{ types: ['ship'], icons: ['[tos]'] }],
          test: [{ types: ['personnel'], icons: ['[tos]'], keywords: ['assassin'] }],
          text: 'your [TOS] Assassin aboard your [TOS] ship',
          engages: true,
        },
      },
    ],
    limit: ONCE_EACH_TURN,
    steps: [
      beginEngagement('[TOS] ship', [{ types: ['ship'], icons: ['[tos]'] }], [], {
        byHand: "choose an opponent's personnel involved to be killed",
        otherwise: [destroyThis()],
        costShip: true,
      }),
    ],
  }),
]);
