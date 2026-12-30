import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';
import { mayExcludeFromRandomSelections } from '../../tableView';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('James T. Kirk Experienced Commander', [
  costAction('You may play this personnel at cost -2 to ignore his next ability.', mayCostModel(-2, 'Ignore his next ability')),
  // (#2913) The gained text is a turn-timed change on Kirk (`grantsExclusionFromRandomSelections`), which `nextTurn`
  // clears; the play at cost -2 ignores this ability, so he gains nothing.
  whenPlayed(
    'When you play this personnel, he gains "This personnel and each [TOS] personnel present who has a cost of 4 or more may be excluded from random selections" until the end of this turn.',
    {
      steps: [
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: {},
          grantsExclusionFromRandomSelections: true,
          text: 'he gains "This personnel and each [TOS] personnel present who has a cost of 4 or more may be excluded from random selections" until the end of this turn',
        },
      ],
      text: 'He gains "This personnel and each [TOS] personnel present who has a cost of 4 or more may be excluded from random selections" until the end of this turn.',
      ignoredByCostChoice: true,
    },
  ),
  // (#2913) The gained text, offered while Kirk holds it (`mayExcludeFromRandomSelections`) and is attempting: one offer
  // per unstopped personnel of his group that is [TOS] with a cost of 4 or more, Kirk himself among them (a [TOS]
  // personnel of cost 4). "When a card is to be chosen by random selection, shuffle together all eligible cards …"
  // (Glossary › selections, p. 19): the use leaves the chosen personnel out of the random selections of the faced
  // dilemma's own text until that dilemma ends (`excludeChosen`, Shrouded in Light's seam), offered before its first
  // action as Overrun's is (7. Execute Orders › Facing Dilemmas, p. 11). Not modelled: a random selection outside a
  // dilemma's own text, such as a card's random kill of a personnel about to face a dilemma.
  usedInAttempt({
    text: 'This personnel and each [TOS] personnel present who has a cost of 4 or more may be excluded from random selections',
    label: 'Exclude from random selections',
    window: 'facingDilemma',
    who: [{ types: ['personnel'], icons: ['[tos]'], costAtLeast: 4 }],
    condition: mayExcludeFromRandomSelections(),
    steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma' }],
  }),
]);
