import { rowAt } from '../../modifiers/builders';
import { ATTEMPT_BEGINS } from '../missionAbilities';
import { defineCard } from '../model';
import { modifier } from '../modifierAbilities';

// (#2927) "When you begin a mission attempt here involving ten or more personnel" (Glossary › attempting missions,
// p. 16, 1.b: "\"When . . . begins a mission attempt\" triggers process."), as it opens: the unstopped personnel counted
// as the attempt began (`Attempt.began`), so one stopped or joining later changes nothing. Read where the table view builds
// its missions (`pointsChangeOf`), so the point box and every "worth 40 or more" reader read the current points; it
// ends with the attempt, as the view's `attempt` does. Scoring stays manual.
export default defineCard('System J-25 Premature Encounter', [
  modifier(
    'When you begin a mission attempt here involving ten or more personnel, this mission is worth 5 more points (or worth 10 more points if you have twelve or more personnel involved) until the end of that mission attempt.',
    ATTEMPT_BEGINS,
    rowAt('mission', 'self', {
      points: ({ view, slot }) => {
        const began = view.attempt?.missionIndex === slot.index ? (view.attempt.began ?? 0) : 0;
        return began >= 12 ? 10 : began >= 10 ? 5 : 0;
      },
    }),
  ),
]);
