import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { playDownload } from '../../playModels/rows';
import { COMMANDS_COMPLETED } from './shared';

// #2785: "A completed mission" counts the player's completed mission slots.
export default defineCard('Hophalin', [
  // "When you play this personnel, if you command a completed mission, you may download a Maneuver or Pursuit card."
  whenPlayed('When you play this personnel, if you command a completed mission, you may download a Maneuver or Pursuit card.', {
    ...playDownload('a Maneuver or Pursuit card', { keywords: ['maneuver', 'pursuit'] }),
    condition: COMMANDS_COMPLETED,
  }),
]);
