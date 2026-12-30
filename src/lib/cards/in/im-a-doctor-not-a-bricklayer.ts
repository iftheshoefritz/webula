import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard("I'm a Doctor, Not a Bricklayer", [
  // Only the first clause (#2598), an interrupt of the hand, a "While" one with no limit: two levels of Geology
  // (Play and Draw Cards › Skills, p. 9: "If a personnel gains a skill he or she already has, it increases his or her
  // level of that skill"), until the end of that dilemma. Its Order's "Unless you choose to stop your Medical personnel
  // and Officer personnel, remove this interrupt from the game" is a choice between a stop and a removal of the played
  // interrupt from the discard pile, which the engine does not have: it stays unmodelled.
  usedInAttempt({
    text: 'While your [TOS] Medical personnel is facing a dilemma, he or she gains 2 Geology until the end of that dilemma.',
    label: 'Gain 2 Geology',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ icons: ['[tos]'], skills: ['medical'] }],
    steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'namedSkill', skill: 'Geology', level: 2 }, until: 'dilemma' }],
  }),
]);
