import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Archer IV Survey New World', [
  // (#2196) Rulebook v4, Glossary › attempting missions, 5.c, p. 16: the row answers the pending fail of an attempt
  // here (`aboutToFail`), before the stop. Mandatory, with no "may". The roll is the use's, kept in its action, so an
  // undo and a redo place the same personnel.
  triggered(
    { when: 'attempt.aboutToFail' },
    triggerRow(
      "When you are about to fail a mission attempt here, randomly select a personnel involved to be placed on the bottom of their owner's deck.",
      'mission',
      { kind: 'aboutToFail', where: (event, { sourceSlot }) => sourceSlot?.index === event.missionIndex },
      [],
      { useCost: [{ kind: 'place', of: { kind: 'randomInvolved' }, to: { kind: 'drawDeckBottom' } }] },
    ),
  ),
]);
