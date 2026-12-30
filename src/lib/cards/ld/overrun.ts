import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Overrun', [
  // An event of the core (#2528, part 1 of #2523), offered on the revealed dilemma before its first action, as Security
  // Drills' row is offered on it. "Ten or more of your [Bor] personnel are facing a dilemma": the unstopped
  // personnel of the attempting group with [Bor], read as `presentWith` reads them (a core card is not in the group, so
  // it counts them all); "Stopped personnel … cannot use their skills or attributes" (Glossary › stopped, p. 19), and
  // they face no dilemma. The use makes "each random selection made by that dilemma" (Glossary › selections, p. 19:
  // "When a card is to be chosen by random selection, shuffle together all eligible cards …") the player's choice,
  // keyed to that dilemma to the end of the attempt, so its selections after it is overcome stay the player's too.
  usedInAttempt({
    text: 'While ten or more of your [Bor] personnel are facing a dilemma, you may make each random selection made by that dilemma your choice. This effect lasts until the end of the mission attempt.',
    label: 'Random selections are your choice',
    window: 'facingDilemma',
    source: 'core',
    presentWith: { count: 10, test: [{ types: ['personnel'], affiliations: ['borg'] }] },
    steps: [{ kind: 'changeSelection', to: 'randomIsPlayerChoice' }],
  }),
]);
