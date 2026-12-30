import { unchosenOnThis } from '../../effectSteps';
import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Storage Compartment', [
  // Rulebook v4, Glossary › attempting missions, p. 16: "d. Opponent selects any number (0 or more) of dilemmas from
  // those drawn, uses them to form the dilemma stack, and places the rest face up on the bottom of the dilemma pile.
  // e. "When . . . (choose/chosen) dilemmas" triggers process." (#2177)
  // The chooser's: the player in a solo game. No bot pile holds it, so the row does not listen in a bot game. Every
  // dilemma is planet, space or dual, so the test excludes none, and the row quotes it all the same. "When you have
  // drawn dilemmas, you may take any dilemmas from this event and add them to those drawn." is not modelled.
  triggered(
    { when: 'attempt.chosenDilemmas' },
    triggerRow(
      'When you have chosen dilemmas, you may place one unused planet dilemma or space dilemma on this event instead of beneath your dilemma pile.',
      'core',
      { kind: 'dilemmasChosen', where: (event) => event.bot !== true && event.unchosen.length > 0 },
      [unchosenOnThis(1, 'unused planet dilemma or space dilemma', ['planet', 'space'])],
      { may: true },
    ),
  ),
]);
