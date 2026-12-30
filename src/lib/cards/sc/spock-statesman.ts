import { missions } from '../../tableView';
import { playDownload, titled, NON_HEADQUARTERS } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';
import { defineCard } from '../model';

export default defineCard('Spock Statesman', [
  // "When you play this personnel, if each of your non-headquarters missions is a [Kli] mission, you may download
  // {U.S.S. Enterprise-A}." (#2785) A mission's icons hold its affiliation icons, as U.S.S. Enterprise-A Olive
  // Branch reads them; with no such mission it holds, as `nonHeadquartersInAlpha`.
  whenPlayed(
    'When you play this personnel, if each of your non-headquarters missions is a [Kli] mission, you may download {U.S.S. Enterprise-A}.',
    {
      ...playDownload('U.S.S. Enterprise-A', titled('U.S.S. Enterprise-A')),
      condition: {
        kind: 'table',
        holds: (r) => missions(r, NON_HEADQUARTERS).every((m) => m.icons.includes('[kli]')),
        text: () => 'each of your non-headquarters missions is a [Kli] mission',
      },
    },
  ),
]);
