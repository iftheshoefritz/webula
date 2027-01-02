import { defineCard } from '../model';
import { nameCard } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { preventRevealed } from '../../triggers/titles/aboutTo';
import { namedFacedThisTurn } from '../../triggers/events/dilemmaRevealed';

export default defineCard('Two of Two Adaptation Drone', [
  // (#2920) Step 1.b of the attempt, "your personnel begin a mission attempt" (Glossary › attempting missions, p. 16):
  // offered while he is among the attempting personnel. The name is a card title only ("When you name a card, you do
  // so by card title only, not subtitle.", Glossary › naming cards, p. 18), one of the dilemmas beneath the player's
  // missions, kept on his card with the turn (`until: 'turn'`): "This effect lasts until the end of this turn."
  triggered(
    { when: 'attempt.begins' },
    triggerRow(
      'When this personnel begins a mission attempt, you may name a dilemma that is beneath one of your missions.',
      'table',
      { kind: 'attemptStarted', where: (event, { source }) => !!source && event.personnel.includes(source.id) },
      [nameCard({ kind: 'beneathYourMissions' }, 'turn')],
      { may: true },
    ),
  ),
  // The prevent and overcome of the named dilemma, as Tristan Adams Deranged Psychiatrist's (#2141), a "may" (Glossary ›
  // actions › Response actions, p. 15), and only for a copy he faces this turn (`namedFacedThisTurn`). A copy that
  // named nothing, or named it on an earlier turn, prevents nothing.
  preventRevealed(
    'When he faces that dilemma, you may prevent that dilemma and overcome it. This effect lasts until the end of this turn.',
    'self',
    namedFacedThisTurn,
    { may: true },
  ),
]);
