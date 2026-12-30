import { defineCard } from '../model';
import { costRule } from '../costAbilities';
import { withRows, onLimit } from '../../costModels/rows';

export default defineCard('The Perfect Tool', [
  // #2461: "Plays in your core. During each of your Play and Draw Cards segments, you may spend 1 additional counter for
  // each personnel you command but do not own." The turn's limit, +1 for each unstopped one (#1751), as One With the
  // Borg counts them. The R2 reprint shares the card title, and this definition.
  costRule(
    'During each of your Play and Draw Cards segments, you may spend 1 additional counter for each personnel you command but do not own.',
    withRows(
      { title: 'The Perfect Tool', family: 'limit' },
      onLimit('core', {
        grant: ({ facts }) => {
          const n = facts.commanded.filter((p) => p.notOwned).length;
          return n ? { amount: n, reason: `you command ${n} personnel you do not own` } : null;
        },
      }),
    ),
  ),
]);
