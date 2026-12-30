import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Aamin Marritza Honorable Patriot', [
  // (#3016) Elim Garak Crafty Underling's row, offered for the whole attempt (Glossary › attempting missions, p. 16).
  // The discard of an event is the cost (Glossary › actions, p. 15); the pick leaves out the skills he has on the table
  // now (`notTargetHas`), so a gained skill is not offered and a lost one is. Once each turn (`ONCE_EACH_TURN`).
  usedInAttempt({
    text: 'While this personnel is attempting a mission, you may discard an event from hand to make him gain a skill of your choice that he does not already have until the end of that mission attempt. You may do this only once each turn.',
    label: 'Gain a skill',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['event'] }], text: 'an event' } }],
    limit: ONCE_EACH_TURN,
    steps: [{ kind: 'gain', target: 'self', of: { kind: 'skill', exclude: [], notTargetHas: true }, until: 'attempt' }],
  }),
]);
