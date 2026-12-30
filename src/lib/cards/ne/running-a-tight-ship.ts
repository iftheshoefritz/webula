import { changeDraw, changeSpend } from '../../effectSteps';
import { defineCard } from '../model';
import { hasCommanderAboard } from '../../tableView';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Running a Tight Ship', [
  // (#2561) "When you attempt a space mission using a ship with its Commander aboard, subtract one from the number of
  // dilemmas your opponent may draw and one from the total cost he or she may spend on dilemmas." Step 2.a, "When . . .
  // about to draw dilemmas" (Glossary › attempting missions, p. 16), whose changes the draw of 2.b reads "plus or minus
  // any modifiers, minimum 0". The attempting ship (`event.shipId`) holds its Commander in its crew. In a solo game the
  // player draws the opponent's dilemmas, and in a bot game the bot draws, so the row listens in both (as Damar's).
  // The R2 reprint shares this definition through its card title.
  triggered(
    { when: 'attempt.aboutToDrawDilemmas' },
    triggerRow(
      'When you attempt a space mission using a ship with its Commander aboard, subtract one from the number of dilemmas your opponent may draw and one from the total cost he or she may spend on dilemmas.',
      'core',
      {
        kind: 'aboutToDrawDilemmas',
        mission: { type: 's' },
        where: (event, { view }) => {
          const ship = view.missions.flatMap((m) => m.ships).find((s) => s.id === event.shipId);
          return ship !== undefined && hasCommanderAboard(ship);
        },
      },
      [changeDraw(-1), changeSpend(-1)],
    ),
  ),
]);
