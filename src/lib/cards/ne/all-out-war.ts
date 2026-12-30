import { toPlay } from '../../modifiers/builders';
import { losePoints, chooseOne, beginCombat, beginEngagement, type DownloadTest } from '../../effectSteps';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { scoreAtLeast } from '../../tableView';
import { whenPlayed, ordered } from '../effectAbilities';

// All-Out War's group (#2652): "your [Kli] personnel", and its part of "If you win" done by hand.
const ALL_OUT_WAR_TEST: DownloadTest[] = [{ types: ['personnel'], affiliations: ['klingon'] }];

const ALL_OUT_WAR_BY_HAND = "randomly kill three opponent's personnel involved";

// All-Out War (#2652): the verb begin combat, or an engagement, the player's choice: a `chooseOne` whose options each
// begin one. An option is offered only while a group may begin it (`chooseOnePayable`): an engagement needs a staffed
// ship with an unstopped [Kli] personnel aboard (Other Important Rules › Engagements, p. 14), and the order is offered
// while either may. "randomly kill three opponent's personnel involved": the opponent's personnel are not on the table
// (#2242), so on a win the log and the panel tell the player to kill them by hand.
export default defineCard('All-Out War', [
  // "Lose 5 points to play": "If the cost to play a card or perform an action requires the player to lose points and
  // that player does not have any points, that card cannot be played" (Glossary › lose points, p. 17). The requirement
  // is a PLAYED row, the loss a mandatory row on the card's own play, which stops at 0 with 1 to 4 points.
  modifier('Lose 5 points to play in your core.', PLAYED, toPlay(scoreAtLeast(1, { text: 'you must have points to lose' }))),
  whenPlayed('Lose 5 points to play in your core.', { text: 'Lose 5 points.', steps: [losePoints(5)] }),
  ordered({
    text: "Destroy this event to begin combat or an engagement involving your [Kli] personnel. If you win, randomly kill three opponent's personnel involved.",
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [
      chooseOne(
        {
          text: 'begin combat',
          steps: [beginCombat('[Kli] personnel', ALL_OUT_WAR_TEST, [], { byHand: ALL_OUT_WAR_BY_HAND })],
        },
        {
          text: 'begin an engagement',
          steps: [beginEngagement('[Kli] personnel', ALL_OUT_WAR_TEST, [], { byHand: ALL_OUT_WAR_BY_HAND })],
        },
      ),
    ],
  }),
]);
