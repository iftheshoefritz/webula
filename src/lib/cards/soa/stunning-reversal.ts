import { draw } from '../../effectSteps';
import { ordered } from '../effectAbilities';
import { defineCard } from '../model';
import { LEADERSHIP_STOP } from './shared';

export default defineCard('Stunning Reversal', [
  ordered({ text: 'Stop your Leadership personnel to draw two cards.', cost: [LEADERSHIP_STOP], steps: [draw(2)] }),
]);
