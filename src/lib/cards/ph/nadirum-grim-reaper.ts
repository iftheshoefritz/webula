import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { playDownload } from '../../playModels/rows';
import { COMMANDS_COMPLETED } from './shared';

export default defineCard('Nadirum Grim Reaper', [
  // "When you play this personnel, if you command a completed mission, you may download an Assault or Maneuver event."
  whenPlayed('When you play this personnel, if you command a completed mission, you may download an Assault or Maneuver event.', {
    ...playDownload('an Assault or Maneuver event', { types: ['event'], keywords: ['assault', 'maneuver'] }),
    condition: COMMANDS_COMPLETED,
  }),
]);
