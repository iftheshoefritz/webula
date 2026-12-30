import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { attemptingPersonnel } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';
import { changeDraw, changeSpend } from '../../effectSteps';

export default defineCard('Mot The Barber', [
  // (#2839, 20a of #2779) Step 2.a of the attempt, as Running a Tight Ship's row: "2. Draw Dilemmas a. "When . . . about
  // to draw dilemmas" triggers process." (Glossary › attempting missions, p. 16). "Your six personnel present attempt a
  // mission" reads six or more of the player's unstopped personnel in the attempting group, him among them (`self`):
  // the reading of the plan on #2779. Not a "may", so the trigger is mandatory.
  triggered(
    { when: 'attempt.aboutToDrawDilemmas' },
    triggerRow(
      'When your six personnel present attempt a mission, subtract one from the number of dilemmas your opponent may draw and one from the total cost he or she may spend on dilemmas.',
      'table',
      { kind: 'aboutToDrawDilemmas', self: true, where: (event, { view }) => attemptingPersonnel(view, event).length >= 6 },
      [changeDraw(-1), changeSpend(-1)],
    ),
  ),
]);
