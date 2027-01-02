import { preventRevealed } from '../../triggers/titles/aboutTo';
import { sourceFacesRevealed } from '../../triggers/events/dilemmaRevealed';
import { defineCard } from '../model';

export default defineCard('Donatra Honorable Commander', [
  // (#2978) Sigma Iotia II's prevent of the whole revealed dilemma, offered from her own card while she faces it
  // (`sourceFacesRevealed`), a "may" (Glossary › actions › Response actions, p. 15). Her "While" is opened at the
  // reveal, before the dilemma's first action: the one moment of the facing when a prevent of the dilemma has an
  // effect. Her removal from the game is the cost (`useCost`). Only in a bot attempt, which reads the dilemma's cost and
  // whether it requires a skill.
  preventRevealed(
    'While this personnel is facing a dilemma that has a cost of 1 or more and does not require a skill, you may remove this personnel from the game to prevent and overcome that dilemma.',
    'self',
    sourceFacesRevealed(1),
    { may: true, useCost: [{ kind: 'remove', of: { kind: 'thisCard' } }] },
  ),
]);
