import { unstop, cannotBeginCombatThisTurn } from '../../effectSteps';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { wonInvolvingThis } from '../../triggers/titles/combat';

export default defineCard('Maleth', [
  // (#3070) A row at the result of a combat or an engagement he is involved in, one ability for each, as Solace
  // Bio-Matter Collector's. The offer opens after the end, "When combat ends, all your personnel who were involved are
  // stopped." (Other Important Rules › Combat, p. 14), so the unstop answers that stop: each involved personnel still in
  // play, and each involved ship of an engagement. "those ships" are the involved ones: "A portion of a ship's Range is
  // used each time you move it, and this Range is not restored until the end of your turn." (Execute Orders › Order –
  // Move a Ship, p. 10). A combat involves personnel alone, so it restores no Range. The ban on another begin is part of
  // the effect: a player who does not use it may begin another.
  ...(['combat', 'engagement'] as const).map((what) =>
    triggered(
      { when: `${what}.result` },
      triggerRow(
        'When you win combat or an engagement involving this personnel, you may unstop each of your personnel and ships involved and restore all Range those ships have used this turn. You cannot begin another combat or engagement this turn.',
        'table',
        { kind: `${what}Result`, where: wonInvolvingThis },
        [
          unstop(0, 'each of your personnel and ships involved', [{ types: ['personnel'] }, { types: ['ship'] }], {
            at: 'eventInvolved',
            each: true,
          }),
          { kind: 'restoreRange', of: { kind: 'eventInvolved' } },
          cannotBeginCombatThisTurn(),
        ],
        { may: true },
      ),
    ),
  ),
]);
