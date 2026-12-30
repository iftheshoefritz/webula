import { defineCard } from '../model';
import { drawPerAffiliationCommanded } from '../../effectSteps';
import { resolvedAs } from '../effectAbilities';

export default defineCard('Common Cause', [
  // "Count the number of different affiliations among your personnel, then draw that many cards. Destroy this event."
  // (#2544) The count reads the personnel the player commands as the draw runs, never the brig, and never a stopped
  // personnel: "You cannot use the game text, attributes, icons, or any other characteristic of any of your personnel
  // or ships that are stopped" (Glossary › stopped, p. 20), and the affiliation is its icon. Non-Aligned counts as an
  // affiliation (How the Card Types Fit Together › Affiliations, p. 6). The event then goes to the discard pile, as
  // every resolve model's does: "Some events instruct you to destroy them (place them in your discard pile) after you
  // play them" (Types of Cards › Event, p. 4).
  resolvedAs('Count the number of different affiliations among your personnel, then draw that many cards. Destroy this event.', [
    drawPerAffiliationCommanded(),
  ]),
]);
