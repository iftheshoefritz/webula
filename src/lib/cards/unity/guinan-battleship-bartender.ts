import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { idsAtDestination } from '../../costModels/titles/tableUse';

export default defineCard('Guinan Battleship Bartender', [
  costAction('When you play an [AU][TNG] card at this mission, you may stop this personnel to make that card cost -2.', {
    label: 'Guinan',
    family: 'standingRule',
    usesForPlay: (play, facts) =>
      (play.icons ?? []).includes('[au]') && (play.icons ?? []).includes('[tng]')
        ? idsAtDestination('Guinan Battleship Bartender', play, facts).map((id) => ({ id, amount: 2, effect: 'stop' as const }))
        : [],
  }),
]);
