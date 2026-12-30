import { defineCard } from '../model';
import { immuneToDilemmas } from '../modifierAbilities';

export default defineCard('The Artificial Intelligence Soul of an Artist', [
  // (#2824) "Cannot be stopped", by anything: while he faces a dilemma the bot stops him only by a dilemma, and a cost of the
  // player that stops a personnel facing one reads it too (`stoppableFacingDilemma`).
  immuneToDilemmas('While this personnel is facing a non-Consume dilemma at a mission worth 50 or more points, he cannot be stopped.', {
    stop: true,
    when: { notConsume: true, mission: { minPoints: 50 } },
  }),
]);
