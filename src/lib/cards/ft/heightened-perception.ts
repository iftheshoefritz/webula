import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { unchosenOnThis } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';

export default defineCard('Heightened Perception', [
  // Rulebook v4, Glossary › attempting missions, p. 16: "d. Opponent selects any number (0 or more) of dilemmas from
  // those drawn, uses them to form the dilemma stack, and places the rest face up on the bottom of the dilemma pile.
  // e. "When . . . (choose/chosen) dilemmas" triggers process." (#2177)
  // The chooser's: the player in a solo game; no bot pile holds it. A placed card is face up on this table (#809), so
  // "face down" is not modelled. "When the last dilemma in your dilemma stack has been faced, …" and "When a mission
  // attempt ends, return each dilemma on this event to your dilemma pile." are not modelled.
  triggered(
    { when: 'attempt.chosenDilemmas' },
    triggerRow(
      'When you have chosen dilemmas, you may place any unchosen dilemmas face down on this event.',
      'core',
      { kind: 'dilemmasChosen', where: (event) => event.bot !== true && event.unchosen.length > 0 },
      [unchosenOnThis('any', 'unchosen dilemmas')],
      { may: true },
    ),
  ),
]);
