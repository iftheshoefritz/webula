import { toPlay } from '../../modifiers/builders';
import { allConditions, commands } from '../../tableView';
import { fromDiscardToDeckBottom } from '../../effectSteps';
import type { Cost } from '../../costSteps';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

// Signs of Sentience (#2402): "stop your Android and your non-Android present together".
const SENTIENCE_COST: Cost = [
  { kind: 'stop', of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], species: ['android'] }], text: 'your Android' } },
  { kind: 'stop', of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], notSpecies: ['android'] }], text: 'your non-Android' } },
];

export default defineCard('Signs of Sentience', [
  // "To play this interrupt, stop your Android and your non-Android present together." (#2402) is the cost of each of
  // its orders, before "to" (Glossary › actions, p. 15), which the orders below pay. As a play requirement the rule
  // check warns while the player commands no unstopped Android and unstopped non-Android to stop; that the two are
  // present together is not checked.
  modifier(
    'To play this interrupt, stop your Android and your non-Android present together.',
    PLAYED,
    toPlay(
      allConditions(
        commands({ of: 'personnel', unstopped: true, species: 'android' }, 'an Android', { text: 'you command an unstopped Android' }),
        commands({ of: 'personnel', unstopped: true, where: (p) => !p.species.includes('android') }, 'a non-Android', {
          text: 'you command an unstopped non-Android',
        }),
      ),
    ),
  ),
  // An interrupt's orders (#2402), used from the hand: either use plays it (Rulebook v4, 2. Execute Orders, p. 10:
  // "This includes playing interrupts"), and pays the two stops of the play.
  ordered({
    text: "Take an Android from your discard pile and place it on the bottom of its owner's deck.",
    cost: SENTIENCE_COST,
    steps: [fromDiscardToDeckBottom('an Android', [{ types: ['personnel'], species: ['android'] }])],
  }),
  // (#2555) The second order: the play's two stops, then "Reveal your hand", which moves no card and records the count
  // of Androids in it. The destroy takes only an event of a printed cost below that count, so with no Android in hand
  // none qualifies and it has no effect. Open question 1 of the plan on #2472: the interrupt itself is no Android, so
  // whether it is still in the hand at the reveal does not change the count.
  ordered({
    text: 'Reveal your hand to destroy an event that costs less than the number of Androids revealed.',
    cost: [
      ...SENTIENCE_COST,
      { kind: 'reveal', of: { kind: 'hand', counting: [{ types: ['personnel'], species: ['android'] }], countText: 'Android' } },
    ],
    steps: [{ kind: 'destroy', of: { kind: 'eventsInPlay', costLessThan: 'revealed' } }],
  }),
]);
