import { defineCard } from '../model';
import { playDownload, titled, tableCondition } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';
import { commands } from '../../tableView';

export default defineCard('Seven of Nine Undercover Operative', [
  // "When you play this personnel, if you command a Temporal ship, you may download {Temporal Transporters}." (#2785)
  whenPlayed('When you play this personnel, if you command a Temporal ship, you may download {Temporal Transporters}.', {
    ...playDownload('Temporal Transporters', titled('Temporal Transporters')),
    condition: tableCondition(commands({ of: 'ships', keyword: 'temporal' }, 'a Temporal ship')),
  }),
]);
