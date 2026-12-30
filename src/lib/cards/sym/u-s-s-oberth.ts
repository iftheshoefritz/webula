import { defineCard } from '../model';
import { eachPlayerDraws } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { firstTurn } from '../../triggers/titles/turnStart';
import { commands } from '../../tableView';

// The BP copy shares this definition, by its card title. The card stays in the hand; in a bot game the bot's draw has
// no effect, as the bot has no hand or draw deck. "You may play this ship at your {Earth}" is read from the text.
export default defineCard('U.S.S. Oberth', [
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of your first turn, if you command Earth, you may reveal this card from hand to make each player draw a card.',
      'hand',
      { kind: 'turnStarted', where: firstTurn },
      [eachPlayerDraws(1)],
      {
        may: true,
        useCost: [{ kind: 'reveal', of: { kind: 'thisCard' } }],
        condition: commands({ of: 'missions', titled: 'Earth' }, 'Earth'),
      },
    ),
  ),
]);
