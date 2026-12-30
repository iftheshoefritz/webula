import { defineCard } from '../model';
import { missionAbility } from '../missionAbilities';
import { ALWAYS } from '../modifierAbilities';

export default defineCard('Iota Geminorum IV Relocate Polygeminus Grex', [
  // (#2862) While the player commands this mission, no prevent response of the player's is offered to an Infestation,
  // revealed at any mission, nor to an action of it: ""Prevent" response actions can be taken before or after any action
  // of the dilemma." (Glossary › actions › Response actions, p. 15). Its "Any affiliation may attempt this mission." is
  // no ability.
  missionAbility('Iota Geminorum IV', '{Infestation} cannot be prevented.', ALWAYS, {
    trigger: 'onDilemmaReveal',
    reveal: { kind: 'noPrevent', dilemma: { title: 'Infestation' } },
  }),
]);
