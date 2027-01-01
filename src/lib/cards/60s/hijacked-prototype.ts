import { removeSourceFromGame } from '../../instructions/removeFromGame';
import { hasIcon, isPersonnel, titleMatches, typeOf } from '../../playPlaces/words';
import { type Condition, commands } from '../../tableView';
import { defineCard } from '../model';

// "While you command a non-[Rom] personnel" (#3277). A stopped personnel counts: "When your card is stopped, you do not
// "lose command" of that card" (Glossary › stopped, p. 20).
const COMMANDS_NON_ROMULAN: Condition = commands(
  { of: 'personnel', unstopped: false, where: (p) => !p.affiliation.toLowerCase().includes('romulan') },
  'a non-[Rom] personnel',
);

// Hijacked Prototype (#3277), an event placed on a mission. "Cards an opponent owns cannot prevent or destroy this event."
// waits for an opponent's cards (#1758).
export default defineCard('Hijacked Prototype', [
  // Both places in one row, as the place models hold one per title. While the event is on a mission, any U.S.S.
  // Prometheus ("{U.S.S. Prometheus}" names no version) may be played to that mission's ship row; and a [Rom] personnel
  // or equipment aboard each [Rom] U.S.S. Prometheus at an [AQ] mission, wherever the event is.
  {
    clause:
      'You may play {U.S.S. Prometheus} at this mission. While your [Rom] U.S.S. Prometheus is at an [AQ] mission, you may play [Rom] personnel and equipment aboard that ship.',
    is: 'continuous',
    opens: { when: 'play.declared' },
    model: {
      concern: 'place',
      row: {
        grants: (card, table, add) => {
          if (titleMatches(card, 'U.S.S. Prometheus'))
            table.slots.forEach((slot, i) => {
              if ((slot.placedOn ?? []).some((c) => titleMatches(c, 'Hijacked Prototype'))) add.slot(i);
            });
          if (!(isPersonnel(card) || typeOf(card) === 'equipment') || !hasIcon(card, '[Rom]')) return;
          for (const slot of table.slots) {
            if (!hasIcon(slot.mission, '[AQ]')) continue;
            for (const ship of slot.ships)
              if (titleMatches(ship.card, 'U.S.S. Prometheus') && hasIcon(ship.card, '[Rom]')) add.crew(ship.id);
          }
        },
      },
    },
  },
  // A state effect (#3099), as Kes Curious Ocampa's: "They may also create a continuous effect with or without a
  // condition." (Glossary › abilities, p. 15), and "Continuous effects are simply in effect and are not actions."
  // (Glossary › attempting missions, 3.i, p. 16). Once the player commands a non-[Rom] personnel, or plays the event
  // while they do, the reducer removes it from the game wherever it is (`withStateEffects`).
  {
    clause: 'While you command a non- [Rom] personnel, remove this event from the game.',
    is: 'continuous',
    opens: { while: COMMANDS_NON_ROMULAN },
    model: {
      concern: 'stateEffect',
      row: { condition: COMMANDS_NON_ROMULAN, steps: [removeSourceFromGame()] },
    },
  },
]);
