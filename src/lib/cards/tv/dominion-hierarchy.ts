import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Dominion Hierarchy', [
  // An interrupt of the hand (#2598). "If he or she is present with a Changeling and a Jem'Hadar" is read when the
  // interrupt is offered: an unstopped personnel of each species among the others of the group than the Vorta
  // (`targetPresentWith`, both to hold; Other Important Rules › Present, p. 13). Attributes +2 and a skill of the
  // player's choice, both until the end of the mission attempt.
  usedInAttempt({
    text: "When your Vorta is facing a dilemma, if he or she is present with a Changeling and a Jem'Hadar, he or she is attributes +2 and gains a skill of your choice until the end of that mission attempt.",
    label: 'Attributes +2 and a skill',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ species: ['vorta'] }],
    targetPresentWith: [
      { count: 1, test: [{ species: ['changeling'] }] },
      { count: 1, test: [{ species: ["jem'hadar"] }] },
    ],
    steps: [
      { kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(2), until: 'attempt' },
      { kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [] }, until: 'attempt' },
    ],
  }),
]);
