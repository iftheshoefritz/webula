import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Advanced Tactical Training', [
  // An interrupt of the hand (#2599). "[Fed][Maq] personnel" is a Federation personnel with the [Maq] icon, as the card
  // data writes them. The cost destroys one of the player's events in play (`commanded`, the core's and those placed
  // on a mission or a ship), and the change counts its printed cost (`discardedCost`, which reads every card the cost
  // put in the discard pile), until the end of the attempt (Glossary › attempting missions, 5.a, p. 16).
  usedInAttempt({
    text: "When your [Fed][Maq] personnel is facing a dilemma, destroy one of your events to add that event's cost to that personnel's attributes until the end of this mission attempt.",
    label: "Attributes + an event's cost",
    window: 'facingDilemma',
    source: 'hand',
    who: [{ types: ['personnel'], affiliations: ['federation'], icons: ['[maq]'] }],
    cost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'] }], text: 'one of your events' } }],
    steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(1), by: 'discardedCost', until: 'attempt' }],
  }),
]);
