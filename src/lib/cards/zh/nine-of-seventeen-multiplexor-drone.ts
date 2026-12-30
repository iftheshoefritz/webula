import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { defineCard } from '../model';
import { wonInvolvingThis } from '../../triggers/titles/combat';

const NINE_OF_SEVENTEEN =
  'When you win an engagement involving this personnel, the opponent on your left must place the top card of his or her dilemma pile beneath your mission worth 50 or more points.';

export default defineCard('Nine of Seventeen Multiplexor Drone', [
  // (#3062) Not a "may": the player picks among their missions worth 50 or more points (`minPoints`); with none, nothing
  // is placed: "perform as much as you can" (Glossary › actions › Effects, p. 15).
  triggered(
    { when: 'engagement.result' },
    triggerRow(NINE_OF_SEVENTEEN, 'table', { kind: 'engagementResult', where: wonInvolvingThis }, [
      {
        kind: 'place',
        of: { kind: 'dilemmaPileTop', count: 1 },
        to: { kind: 'beneathMission', atText: 'your mission worth 50 or more points', minPoints: 50 },
      },
    ]),
  ),
]);
