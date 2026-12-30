import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Dereth Determined Honatta', [
  // (#2919, part 2 of #2808) "When a card is to be chosen by random selection, shuffle together all eligible cards …"
  // (Glossary › selections, p. 19): offered while this personnel faces the dilemma, so is among its eligible personnel,
  // before the dilemma's first action as Shrouded in Light's (7. Execute Orders › Facing Dilemmas, p. 11). The use leaves
  // the chosen [Vid] personnel present, himself too, out of random selections until the end of this turn (`excludeChosen`
  // with `until: 'turn'`): of each dilemma faced this turn, not only this one. Then it loses 5 points for each completed
  // mission (`perCompletedMission`), none with no mission completed. Each use excludes a personnel not excluded yet.
  // Not modelled: a selection that this personnel is not eligible for, and a random selection outside a dilemma's own
  // text.
  usedInAttempt({
    text: 'When this personnel is facing a dilemma, if he is an eligible target for a random selection, you may exclude a [Vid] personnel present from random selections until the end of this turn, then lose 5 points for each mission you have completed.',
    label: 'Exclude from random selections',
    window: 'facingDilemma',
    who: [{ types: ['personnel'], affiliations: ['vidiian'] }],
    steps: [
      { kind: 'changeSelection', to: 'excludeChosen', until: 'turn' },
      { kind: 'score', points: -5, perCompletedMission: true },
    ],
  }),
]);
