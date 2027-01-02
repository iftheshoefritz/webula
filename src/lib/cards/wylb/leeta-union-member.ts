import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { sourcePicked } from '../../triggers/events/dilemmaRevealed';
import { defineCard } from '../model';

export default defineCard('Leeta Union Member', [
  // (#2841) An offer of the personnel on the table when the revealed dilemma's kept random selections take her
  // (`sourcePicked`), so in a bot attempt only, where "the opponent on your left's dilemma pile" is the table's, the
  // bot's (#2361). "A dilemma being placed beneath a mission for any reason is being overcome" (Glossary › dilemmas,
  // p. 17). The mission is one the player picks among those worth 40 or more points on the table (`minPoints`); with
  // none, or an empty pile, the place has no effect (Glossary › actions › Effects, p. 15).
  triggered(
    { when: 'dilemma.revealed' },
    triggerRow(
      "When this personnel is randomly selected by a dilemma, you may take the top card of the opponent on your left's dilemma pile and place it face up beneath your mission that is worth 40 or more points.",
      'table',
      { kind: 'dilemmaRevealed', where: (event, ctx) => ctx.view.dilemmaPileIsBot && sourcePicked(event, ctx) },
      [
        {
          kind: 'place',
          of: { kind: 'dilemmaPileTop', count: 1 },
          to: { kind: 'beneathMission', atText: 'your mission that is worth 40 or more points', minPoints: 40 },
        },
      ],
      { may: true },
    ),
  ),
]);
