import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { preventRevealed } from '../../triggers/titles/aboutTo';
import { facingPasses, copyOvercomeAtYourMission } from '../../triggers/events/dilemmaRevealed';

export default defineCard('Adapt', [
  // An interrupt (#2397, batch 1 of #2361): a prevent of the whole revealed dilemma (`preventRevealed`), offered from
  // the hand while an unstopped [Bor] personnel (of the Borg affiliation, as `mustCommand` reads the icon) faces it and a card with its card title is beneath one of the player's
  // missions. "Response actions triggered "when" personnel are "facing a dilemma" can only be used once per dilemma."
  // (Glossary › actions, p. 15) Optional, as every interrupt: "All interrupt response actions are optional." (p. 15)
  // The use plays Adapt to the discard pile and records the prevention on the reveal, so the bot's Resolve overcomes
  // the dilemma with no effect and puts it beneath the mission.
  preventRevealed(
    'When your [Bor] personnel is facing a dilemma, if a copy of that dilemma is overcome at a mission you command, prevent and overcome that dilemma.',
    'hand',
    (event, context) => facingPasses((p) => hasAffiliation(p, 'borg'))(event, context) && copyOvercomeAtYourMission(event, context),
    { may: true },
  ),
]);
