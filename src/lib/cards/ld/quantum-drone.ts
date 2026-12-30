import { defineCard } from '../model';
import { changeDraw, changeSpend } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { attemptingPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Quantum Drone', [
  // (#2839, 20a of #2779) The draw and the spend of step 2.a: "2. Draw Dilemmas a. "When . . . about to draw dilemmas"
  // triggers process. b. Opponent draws dilemmas from his or her dilemma pile equal to the number announced (plus or
  // minus any modifiers, minimum 0)." (Glossary › attempting missions, p. 16), as Running a Tight Ship's row. "Involving
  // this personnel" is `self`; "nine or more of your [Bor] personnel present" counts the unstopped [Bor] personnel of the
  // attempting group other than him, so ten with him (the reading of the plan on #2779; [Bor] is the affiliation, #2739).
  // Not a "may", so the trigger is mandatory. Solo or bot: the opponent draws, so the row listens in both.
  triggered(
    { when: 'attempt.aboutToDrawDilemmas' },
    triggerRow(
      'When you begin a mission attempt involving this personnel and nine or more of your [Bor] personnel present, subtract one from the number of dilemmas your opponent may draw and one from the total cost he or she may spend on dilemmas.',
      'table',
      {
        kind: 'aboutToDrawDilemmas',
        self: true,
        where: (event, { view, source }) =>
          attemptingPersonnel(view, event).filter((p) => p.id !== source?.id && p.affiliation.toLowerCase() === 'borg').length >= 9,
      },
      [changeDraw(-1), changeSpend(-1)],
    ),
  ),
]);
