import { score } from '../../effectSteps';
import { defineCard } from '../model';
import { commandsA } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Eris Harbinger of the Dominion', [
  // "When you play this personnel, if you command a Founder and a Vorta, you may score 5 points."
  whenPlayed('When you play this personnel, if you command a Founder and a Vorta, you may score 5 points.', {
    steps: [score(5)],
    condition: {
      kind: 'table',
      holds: (r) => commandsA('founder').holds(r) && commandsA('vorta').holds(r),
      text: () => 'you command a Founder and a Vorta',
    },
    text: 'You may score 5 points.',
  }),
]);
