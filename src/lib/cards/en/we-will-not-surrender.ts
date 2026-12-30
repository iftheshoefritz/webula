import { defineCard } from '../model';
import { beginEngagement } from '../../effectSteps';
import { ordered } from '../effectAbilities';

// We Will Not Surrender (#2650): an engagement, as BaH!'s, of a staffed ship with an unstopped [Kli] Officer personnel
// aboard: "You must have at least one [Kli] personnel who has Treachery aboard a ship involved in the engagement."
// (Other Important Rules › Engagements, p. 14). "randomly kill and opponent's personnel involved": the opponent's
// personnel are not on the table (#2242), so on a win the log and the panel tell the player to kill one by hand.
export default defineCard('We Will Not Surrender', [
  // "Plays in your core."
  ordered({
    text: "Destroy this event to begin an engagement involving your [Kli] Officer personnel. If you win, score 10 points and randomly kill and opponent's personnel involved.",
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [
      beginEngagement(
        '[Kli] Officer personnel',
        [{ types: ['personnel'], affiliations: ['klingon'], skills: ['officer'] }],
        [{ kind: 'score', points: 10 }],
        {
          byHand: "randomly kill an opponent's personnel involved",
        },
      ),
    ],
  }),
]);
