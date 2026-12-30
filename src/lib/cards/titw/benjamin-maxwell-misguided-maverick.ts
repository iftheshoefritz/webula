import { staffedShipAtThisMission } from '../../tableView';
import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Benjamin Maxwell Misguided Maverick', [
  // (#3021) Khod Conniving Captain's exclusion, of himself alone, offered before the first action of each dilemma he faces
  // while an unstopped [Fed] ship of the player's with a personnel aboard is at the attempted mission. "You may": the
  // player chooses it at each dilemma. "Shuffle together all eligible cards" (Glossary › selections, p. 19): he is not
  // eligible. Not modelled: a random selection outside a dilemma's own text.
  usedInAttempt({
    text: 'While your staffed [Fed] ship is at this mission, you may exclude this personnel from random selections.',
    label: 'Exclude from random selections',
    window: 'facingDilemma',
    condition: staffedShipAtThisMission({ affiliation: 'federation' }, '[Fed]'),
    steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', self: true }],
  }),
]);
