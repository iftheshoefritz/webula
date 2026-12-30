import { defineCard } from '../model';
import { topOnThis } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { core } from '../../tableView';
import { costRule } from '../costAbilities';
import { isNonTngPersonnel, firstNonTngPersonnel } from '../../costModels/titles/standingRule';
import { withRows, inCore } from '../../costModels/rows';

export default defineCard('Energize', [
  // "Plays in your core. At the start of each of your turns, place the top card of your deck on this event.
  // The first non-[TNG] personnel you play each turn is cost -2 for each card on this event." The first such
  // personnel takes the discount of the cards on Energize as they stand, none when it has none.
  // (#2566) The place is a mandatory start-of-turn trigger of the event in the core, Rule of Acquisition #102's row at
  // the start of the turn: "When your turn begins, you may complete any actions that happen "at the start of each of
  // your turns." Each of these actions may be performed only once per turn." (Turn Sequence, p. 8). Each copy in the
  // core triggers on its own; with an empty draw deck the place moves nothing.
  triggered(
    { turn: 'start' },
    triggerRow('At the start of each of your turns, place the top card of your deck on this event.', 'core', { kind: 'turnStarted' }, [
      topOnThis(1),
    ]),
  ),
  costRule(
    'The first non-[TNG] personnel you play each turn is cost -2 for each card on this event.',
    withRows(
      { title: 'Energize', family: 'standingRule' },
      inCore(({ play, source }) => {
        const placed = core(source, { title: 'Energize' }).reduce((sum, c) => sum + c.placed, 0);
        return placed > 0 && isNonTngPersonnel(play) && firstNonTngPersonnel.holds(source)
          ? {
              cost: play.printed - 2 * placed,
              reason: `${firstNonTngPersonnel.text(source)}, ${placed} ${placed === 1 ? 'card' : 'cards'} on it`,
            }
          : null;
      }),
    ),
  ),
]);
