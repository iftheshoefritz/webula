import { facedDilemmaOvercome } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { unstoppedPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Analyze', [
  // An interrupt (#2621, batch 13a of #2361), offered from the hand while the faced dilemma's Resolve is about to
  // return it to the dilemma pile (`aboutToReturn`) and an unstopped [Bor] personnel (of the Borg affiliation, as Adapt
  // reads the icon) faces it. The event holds only in a bot game, where the dilemma is the bot's, so it is "an
  // opponent's dilemma" (#2242). No cost. "overcome that dilemma instead": the place beneath the attempted mission, with
  // no pick, replaces the return (`game/instructions/place/`). "A dilemma being placed beneath a mission for any reason is being
  // overcome" (Glossary › dilemmas, p. 17).
  triggered(
    { when: 'dilemma.aboutToReturn' },
    triggerRow(
      "When an opponent's dilemma that your [Bor] personnel is facing is about to be returned to its owner's dilemma pile, overcome that dilemma instead.",
      'hand',
      {
        kind: 'aboutToReturn',
        where: (event, { view }) =>
          event.personnel.some((c) => {
            const p = unstoppedPersonnel(view, c.id);
            return !!p && hasAffiliation(p, 'borg');
          }),
      },
      [facedDilemmaOvercome()],
      { may: true },
    ),
  ),
]);
