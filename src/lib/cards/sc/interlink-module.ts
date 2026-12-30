import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Interlink Module', [
  // (#2564) An event of the core, a "While … attempting a mission" one (Glossary › attempting missions, p. 16). "Your
  // three Interlink personnel are attempting" is three unstopped Interlink personnel of the attempting group
  // (`presentWith`). The cost discards the top card of the draw deck; the one skill the player picks among those the
  // requirements of the completed missions name goes to each [Bor] personnel of the attempt (`involved`), until the
  // end of the attempt. Once each turn.
  usedInAttempt({
    text: 'While your three Interlink personnel are attempting a mission, you may discard the top card of your deck to make each of your Borg gain a skill required by your completed mission until the end of that mission attempt. You may do this only once each turn.',
    label: 'Each Borg gains a skill',
    window: 'attempting',
    source: 'core',
    who: [{ types: ['personnel'], affiliations: ['borg'] }],
    presentWith: { count: 3, test: [{ types: ['personnel'], keywords: ['interlink'] }] },
    limit: ONCE_EACH_TURN,
    cost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 1 } }],
    steps: [{ kind: 'gain', target: 'involved', of: { kind: 'skillRequiredByCompletedMission' }, until: 'attempt' }],
  }),
]);
