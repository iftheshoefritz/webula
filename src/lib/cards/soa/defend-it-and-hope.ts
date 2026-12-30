import { draw } from '../../effectSteps';
import { ordered } from '../effectAbilities';
import { defineCard } from '../model';
import { LEADERSHIP_STOP } from './shared';

// Defend It and Hope and Stunning Reversal (#2402): only their Order clause. An interrupt's order is used from the hand,
// and its use plays it: "You may execute only one order at a time. This includes playing interrupts" (Rulebook v4, 2.
// Execute Orders, p. 10). Their "When … combat" clauses wait for a model of combat, which the table has not.
export default defineCard('Defend It and Hope', [
  ordered({ text: 'Stop your Leadership personnel to draw two cards.', cost: [LEADERSHIP_STOP], steps: [draw(2)] }),
]);
