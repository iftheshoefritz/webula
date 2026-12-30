import { downloadTakes, download, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';
import { unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Surmak Ren Resistance Doctor', [
  // (#2976) William Telfer Misguided Hypochondriac's row (LD), offered while two other unstopped personnel facing the
  // dilemma with him have the keyword Bajoran Resistance: those facing it are his away team or crew, so present with
  // him (Other Important Rules › Present, p. 13). He does not count himself.
  triggered(
    { while: 'personnelFacing', during: 'facingDilemma' },
    triggerRow(
      'While this personnel is facing a dilemma, if he is present with two Bajoran Resistance personnel, you may lose 5 points to download an interrupt. You may do this only once each turn.',
      'self',
      {
        kind: 'facingDilemma',
        where: (event, { view, source }) =>
          event.personnel.filter((c) => {
            const p = c.id === source?.id ? null : unstoppedPersonnel(view, c.id);
            return !!p && downloadTakes({ test: [{ types: ['personnel'], keywords: ['bajoran resistance'] }] }, p.row);
          }).length >= 2,
      },
      [download(1, 'an interrupt', [{ types: ['interrupt'] }]), shuffle()],
      { may: true, useCost: [{ kind: 'score', points: -5 }], limit: ONCE_EACH_TURN },
    ),
  ),
]);
