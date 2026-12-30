import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

// #2461: "personnel you command but do not own" (Play and Draw Cards › Important Game Terms, p. 9). A stopped
// personnel meets no "for each … you command" (#1751), so both count the unstopped ones only, as The Perfect Tool does.
export default defineCard('One With the Borg', [
  mustCommand('event', 3, '[Bor]'),
  // The cost destroys this event; the score is no "may", once the cost is paid.
  ordered({
    text: 'Destroy this event to score 5 points for each personnel you command but do not own.',
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [{ kind: 'score', points: 5, perPersonnelOf: { kind: 'commandedNotOwned' } }],
  }),
]);
