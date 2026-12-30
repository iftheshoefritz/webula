import { score } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { missions } from '../../tableView';

export default defineCard('Opaka Collaborator', [
  // "When you play this personnel, if you command {Bajor} and no other headquarters mission, you may score 5 points."
  whenPlayed('When you play this personnel, if you command {Bajor} and no other headquarters mission, you may score 5 points.', {
    steps: [score(5)],
    condition: {
      kind: 'table',
      holds: (r) => missions(r, { headquarters: true }).length === 1 && missions(r, { headquarters: true, titled: 'Bajor' }).length === 1,
      text: () => 'you command Bajor and no other headquarters mission',
    },
    text: 'You may score 5 points.',
  }),
]);
