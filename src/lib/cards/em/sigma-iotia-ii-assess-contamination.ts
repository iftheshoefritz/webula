import { ONCE_EACH_TURN } from '../../useLimit';
import { preventRevealed } from '../../triggers/titles/aboutTo';
import { firstRevealedHere } from '../../triggers/events/dilemmaRevealed';
import { defineCard } from '../model';

// A mandatory prevent of the whole dilemma (#2140): in a bot game, the Resolve of the first revealed dilemma of the
// attempt here that costs 1 or more (printed) and requires no skill has no effect and puts it beneath the mission,
// once each turn. The offer chip's Skip lets it resolve as usual.
export default defineCard('Sigma Iotia II Assess Contamination', [
  preventRevealed(
    'The first dilemma your personnel face here each turn that has a cost of 1 or more and does not require a skill is prevented and overcome.',
    'mission',
    firstRevealedHere(1),
    { limit: ONCE_EACH_TURN },
  ),
]);
