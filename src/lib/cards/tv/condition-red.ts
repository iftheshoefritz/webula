import { defineCard } from '../model';
import { iconChange } from '../modifierAbilities';

// (#2264) A user of the completion's cover (`cover: 'user'`); the score is mandatory. The play at {Mouth of the
// Wormhole} is not modelled here.
// "Each of your [Stf] personnel loses [Stf] and gains [Cmd]." (#2570), while it is in the core. Its start-of-turn
// download reads whether an opponent commands more ships, which the table does not model (#1758).
export default defineCard('Condition Red', [
  iconChange('Each of your [Stf] personnel loses [Stf] and gains [Cmd].', {
    who: { icon: '[stf]' },
    lose: ['[stf]'],
    gain: ['[cmd]'],
  }),
]);
