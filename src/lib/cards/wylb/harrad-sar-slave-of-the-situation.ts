import { defineCard } from '../model';
import { downloadSteps } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Harrad-Sar Slave of the Situation', [
  whenPlayed('When you play this personnel, you may download up to three Thief personnel.', {
    steps: downloadSteps(3, 'up to three Thief personnel', [{ types: ['personnel'], keywords: ['thief'] }]),
    text: 'You may download up to three Thief personnel.',
  }),
]);
