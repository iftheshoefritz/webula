import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';

export default defineCard('Elim Garak Crafty Underling', [
  costAction(
    'When you play this personnel, if you command a Treachery personnel, he is cost -1.',
    withRows(
      { title: 'Elim Garak Crafty Underling', label: 'Elim Garak', family: 'ownCost' },
      ownWhen(commands(commandedPersonnel({ skill: 'treachery' }), 'a Treachery personnel'), 1),
    ),
  ),
  // (#2914) Mardel Overseer's self row with a "When": offered at the moments of the facing (`dilemma.action`). The
  // discard of an [AU] card of the hand is the cost, what comes before "to" (Glossary › actions, p. 15); the skill is
  // the player's pick of any, until the end of that mission attempt.
  usedInAttempt({
    text: 'When this personnel is facing a dilemma, you may discard an [AU] card from hand to make him gain a skill of your choice until the end of that mission attempt.',
    label: 'Gain a skill',
    window: 'facingDilemma',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ icons: ['[au]'] }], text: 'an [AU] card' } }],
    steps: [{ kind: 'gain', target: 'self', of: { kind: 'skill', exclude: [] }, until: 'attempt' }],
  }),
]);
