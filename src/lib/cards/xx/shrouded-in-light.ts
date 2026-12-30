import { defineCard } from '../model';
import { toPlay } from '../../modifiers/builders';
import { commands } from '../../tableView';
import { modifier, PLAYED } from '../modifierAbilities';
import { usedInAttempt } from '../actionAbilities';

// "To play this interrupt, you must command {Founders' Homeworld}." (#2611) A mission of that card title, any printing.
const COMMANDS_FOUNDERS_HOMEWORLD = commands({ of: 'missions', titled: "Founders' Homeworld" }, "{Founders' Homeworld}", {
  text: "you must command {Founders' Homeworld}",
});

export default defineCard('Shrouded in Light', [
  modifier("To play this interrupt, you must command {Founders' Homeworld}.", PLAYED, toPlay(COMMANDS_FOUNDERS_HOMEWORLD)),
  // (#2611) An interrupt of the hand, offered while the play requirement holds (`condition`), one offer per unstopped
  // Jem'Hadar of the attempting group. The use leaves him out of the pool of each random selection of the faced
  // dilemma's own text until that dilemma ends (`excludeChosen`); a pick of the kept roll that did not name him stays.
  // Offered before the dilemma's first action, as Overrun is: "You may use applicable game text ('When/While . . .
  // facing a dilemma') only before or after any of these actions" (7. Execute Orders › Facing Dilemmas, p. 11). Not
  // modelled: a use between the dilemma's later actions.
  usedInAttempt({
    text: "While your Jem'Hadar is facing a dilemma, you may exclude him from random selections until the end of that dilemma.",
    label: 'Exclude from random selections',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ species: ["jem'hadar"] }],
    condition: COMMANDS_FOUNDERS_HOMEWORLD,
    steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma' }],
  }),
]);
