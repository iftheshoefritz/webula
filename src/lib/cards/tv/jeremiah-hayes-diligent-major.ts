import { triggerRow } from '../../triggers/model';
import { missions, personnel } from '../../tableView';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Jeremiah Hayes Diligent Major', [
  // (#2982) A "While … facing a dilemma" row of his own in play (`table`), offered at the moments of the facing (7.
  // Execute Orders › Facing Dilemmas, p. 11) while an unstopped MACO of the player's faces the dilemma at a planet
  // mission and the player commands a completed space mission. "You may use this ability only if this personnel is
  // at another mission": he is unstopped (a stopped card's game text cannot be used, Glossary › stopped, p. 19) in an
  // away team or a crew at a mission other than the attempted one, never in the hand or the core. The place puts him
  // into the attempting away team, so he joins the attempt and faces the dilemma, a place and no move, so it uses no
  // Range (Glossary › play and place, p. 18).
  triggered(
    { while: 'personnelFacing', during: 'facingDilemma' },
    triggerRow(
      'While your MACO is facing a dilemma at a planet mission and you command a completed space mission, you may place this personnel on that planet mission and have him join that attempt. You may use this ability only if this personnel is at another mission.',
      'table',
      {
        kind: 'facingDilemma',
        where: (event, { view, source }) =>
          view.missions[event.missionIndex]?.type === 'p' &&
          missions(view, { completed: true, type: 's' }).length > 0 &&
          personnel(view, { unstopped: true, keyword: 'maco', where: (p) => event.personnel.some((c) => c.id === p.id) }).length > 0 &&
          personnel(view, { unstopped: true, where: (p) => p.id === source?.id && p.missionIndex !== event.missionIndex }).length > 0,
      },
      [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'joinsAttempt' } }],
      { may: true },
    ),
  ),
]);
