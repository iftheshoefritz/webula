import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { playDownload, titled, tableCondition } from '../../playModels/rows';
import { completedMissions } from '../../tableView';

export default defineCard('Dereth Justifying the Means', [
  // "When you play this personnel, if you do not command a completed mission, you may download {Motura}."
  whenPlayed('When you play this personnel, if you do not command a completed mission, you may download {Motura}.', {
    ...playDownload('Motura', titled('Motura')),
    condition: tableCondition(completedMissions({ min: 0, max: 0, text: 'you do not command a completed mission' })),
  }),
]);
