import { beginCombat } from '../../effectSteps';
import { ordered } from '../effectAbilities';
import { defineCard } from '../model';

export default defineCard('Omnipotent Armament', [
  // (#3070) The cost destroys an event with the keyword Q and a printed cost of 3 or more, in the core or placed on a
  // card, and removes this equipment from the game, which stays the order's card. A win is Ja'chuq's place, of three
  // dilemmas: "A dilemma being placed beneath a mission for any reason is being overcome" (Glossary › dilemmas, p. 17).
  // "The opponent on your left" is the one opponent, whose dilemma pile is the table's (#2361). "Otherwise, you lose the
  // game": the table has no end of the game, so this part is partial; on a loss or a tie the panel and the log tell the
  // player to do it by hand (`otherwiseByHand`).
  ordered({
    text: 'Destroy your {Q event that costs 3 or more} and remove this equipment from the game to begin combat involving your personnel. If you win, choose a non-headquarters mission you command. The opponent on your left places the top three dilemmas of their dilemma pile beneath that mission. Otherwise, you lose the game.',
    cost: [
      {
        kind: 'destroy',
        of: {
          kind: 'commanded',
          test: [{ types: ['event'], keywords: ['q'], costAtLeast: 3 }],
          text: 'your Q event that costs 3 or more',
        },
      },
      { kind: 'remove', of: { kind: 'thisCard' } },
    ],
    steps: [
      beginCombat(
        'personnel',
        [{ types: ['personnel'] }],
        [
          {
            kind: 'place',
            of: { kind: 'dilemmaPileTop', count: 3 },
            to: { kind: 'beneathMission', atText: 'a non-headquarters mission you command', notHeadquarters: true },
          },
        ],
        { otherwiseByHand: 'you lose the game' },
      ),
    ],
  }),
]);
