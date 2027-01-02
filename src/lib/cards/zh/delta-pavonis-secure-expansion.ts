import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { defineCard } from '../model';
import { wonInvolving } from '../../triggers/events/combat';

// The win of an engagement (#3062): "The player with the higher total is the winner. If the totals are tied, there is no
// winner." (Other Important Rules › Combat and Engagements, p. 14.) "The player to your left's dilemma pile" is the
// table's, the bot's (#2361), as Ja'chuq's is; in a solo game it is the one dilemma pile there is. "A dilemma being placed
// beneath a mission for any reason is being overcome" (Glossary › dilemmas, p. 17).
const DELTA_PAVONIS =
  'When you win an engagement, the player to your left places the top card of his or her dilemma pile face up beneath this mission.';

export default defineCard('Delta Pavonis Secure Expansion', [
  // (#3062) A row of the mission card: the win of an engagement at any mission, since the text names none. Not a "may":
  // the top dilemma goes beneath this mission itself (`here`), with no pick.
  triggered(
    { when: 'engagement.result' },
    triggerRow(DELTA_PAVONIS, 'mission', { kind: 'engagementResult', where: wonInvolving() }, [
      { kind: 'place', of: { kind: 'dilemmaPileTop', count: 1 }, to: { kind: 'beneathMission', atText: 'this mission', here: true } },
    ]),
  ),
]);
