import { defineCard } from '../model';
import { costRule } from '../costAbilities';
import { withAbility } from '../../costModels/titles/counterLimit';

export default defineCard('Par Lenor Lascivious Emissary', [
  // "At the start of each of your turns, you may destroy one of your Rule events to spend additional counters
  // this turn equal to that event's cost." A choice of the turn per Rule event in the core, while Par Lenor
  // is commanded, at the event's printed cost; one of them a turn. The destroy stays by hand.
  costRule("you may destroy one of your Rule events to spend additional counters this turn equal to that event's cost.", {
    label: 'Par Lenor',
    family: 'limit',
    turnChoices: (facts) =>
      withAbility('par lenor lascivious emissary', facts)
        ? (facts.coreCards ?? []).flatMap((c) =>
            c.type === 'event' && c.keywords.includes('rule') && c.cost > 0
              ? [{ label: `Destroy ${c.title}: +${c.cost}`, limit: c.cost }]
              : [],
          )
        : [],
  }),
]);
