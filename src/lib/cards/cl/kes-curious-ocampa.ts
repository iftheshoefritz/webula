import { type Condition, completedMissions } from '../../tableView';
import { defineCard } from '../model';

// Kes Curious Ocampa's condition (#3099): a completed planet mission, which on the solo table the player commands.
const COMMANDS_COMPLETED_PLANET: Condition = completedMissions({
  query: { type: 'p' },
  text: 'you command a completed planet mission',
});

// Kes Curious Ocampa (#3099): a state effect, not a trigger. The rulebook has no timing entry for a "While" that moves
// a card, so it is a continuous effect with a condition: "They may also create a continuous effect with or without a
// condition." (Glossary › abilities, p. 15), and "Continuous effects are simply in effect and are not actions."
// (Glossary › attempting missions, 3.i, p. 16). No response window, no offer, no decline: once the condition holds
// while she is in play, the reducer places her (`withStateEffects`). A place, not a discard or a kill (Glossary › play
// and place, p. 18).
export default defineCard('Kes Curious Ocampa', [
  {
    clause: "While you command a completed planet mission, place this personnel in her owner's discard pile.",
    is: 'continuous',
    opens: { while: COMMANDS_COMPLETED_PLANET },
    model: {
      concern: 'stateEffect',
      row: {
        condition: COMMANDS_COMPLETED_PLANET,
        steps: [{ kind: 'place', of: { kind: 'selected', of: { kind: 'thisCard' }, text: 'this personnel' }, to: { kind: 'discardPile' } }],
      },
    },
  },
]);
