// The card definitions of AR, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { facedDilemmaBeneathMission } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { ritualDraw } from './effectAbilities';
import { defineCard, type CardDefinition } from './model';
import { noOtherHeadquartersRule, printedHeadquartersRule } from './placeAbilities';

export const AR: CardDefinition[] = [
  defineCard('Cardassia Prime Subjugated Planet', [
    printedHeadquartersRule('You may play [Dom] cards and equipment at this mission.'),
    noOtherHeadquartersRule('You cannot command another headquarters mission.'),
  ]),
  defineCard('Playing by the Rules', [
    ritualDraw(),
    // "Plays in your core." (#2491, part A of #2484) The return the row answers: Facing Dilemmas (p. 11), "Sometimes a
    // dilemma will tell you to place it in a specific location, like back in your opponent's dilemma pile (place such
    // cards face up on the bottom of that pile)". The event `aboutToReturn` holds only in a bot game, while the faced
    // dilemma's Resolve is about to return it: in a solo game the player moves the dilemma by hand, so there is no
    // return to wait for and no offer. The bot's dilemma is faced at the player's attempted mission, so "that mission's
    // owner" is the player. The discard is the use's cost. "Instead": the place replaces the return, so the dilemma's
    // Resolve ends there (`game/place.ts`). "A dilemma being placed beneath a mission for any reason is being overcome"
    // (Glossary › dilemmas, p. 17): the place gives a `placed` event, as every place does, and no `dilemmaOvercome`.
    // The row quotes the whole clause, but its "(or from beneath an incomplete mission)" half is not modelled: no
    // modelled card of the player's returns a dilemma from beneath a mission (Shran In Archer's Debt places one, and a
    // place is no return), so no event of that return exists to answer.
    triggered(
      { when: 'dilemma.aboutToReturn' },
      triggerRow(
        "When a dilemma is about to be returned to a dilemma pile during a mission attempt in which it was faced (or from beneath an incomplete mission), that mission's owner may discard a non-[Bor] personnel from hand to place that dilemma beneath their non-headquarters mission instead.",
        'core',
        { kind: 'aboutToReturn' },
        [facedDilemmaBeneathMission()],
        {
          may: true,
          useCost: [
            {
              kind: 'discard',
              of: {
                kind: 'fromHand',
                count: 1,
                test: [{ types: ['personnel'], notAffiliations: ['borg'] }],
                text: 'a non-[Bor] personnel',
              },
            },
          ],
        },
      ),
    ),
  ]),
];
