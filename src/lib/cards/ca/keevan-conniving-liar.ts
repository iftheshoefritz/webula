import { eachPlayerDraws } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';

export default defineCard('Keevan Conniving Liar', [
  // (#2956, 8a-1 of #2767) "When you play" is step 8 of Glossary › playing a card (p. 18), the `played` event of a
  // Jem'Hadar, the species, at his mission slot (`sourceSlot`). "Each player" draws: the bot of a bot game draws too,
  // with no effect, as U.S.S. Oberth's (#2175). The VP printing shares the title, and the row.
  triggered(
    { when: 'play.played' },
    triggerRow(
      "When you play a Jem'Hadar at this mission, you may choose to have each player draw a card.",
      'table',
      {
        kind: 'played',
        where: (event, { sourceSlot }) =>
          event.type === 'personnel' &&
          sourceSlot !== undefined &&
          event.missionIndex === sourceSlot.index &&
          !!event.traits?.species?.includes("jem'hadar"),
      },
      [eachPlayerDraws(1)],
      { may: true },
    ),
  ),
]);
