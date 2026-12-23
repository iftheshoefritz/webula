// The card definitions of RoF, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, hasTrait, rowAt, when } from '../modifiers/builders';
import { isPersonnel } from '../modifiers/words';
import { beginEngagement, destroyThis, flipThisMission } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { allConditions, commandsNone, thisMissionShowsBack } from '../tableView';
import { ONCE_EACH_TURN } from '../useLimit';
import { triggered } from './actionAbilities';
import { ordered } from './effectAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, selfGain } from './modifierAbilities';
import { printedHeadquartersRule } from './placeAbilities';
import { SKILL_INDEX } from '../dilemmaBot/requirements';

export const RoF: CardDefinition[] = [
  defineCard("Chief O'Brien", [
    modifier(
      'Each of your Assassins present is attributes +1.',
      ALWAYS,
      rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && hasTrait(target, 'assassin'), 1))),
    ),
  ]),
  // The back's clause (#2189), mandatory, offered while the back shows. The front's "While you command a Maneuver
  // event, flip this mission." is a standing rule, not modelled: the player flips the mission by hand.
  defineCard('Neutral Sector Support Gorkon Initiative', [
    triggered(
      { turn: 'end' },
      triggerRow(
        'At the end of your turn, if you do not command a Maneuver event, flip this mission.',
        'mission',
        { kind: 'turnEnding' },
        [flipThisMission()],
        {
          condition: allConditions(
            thisMissionShowsBack(),
            commandsNone({ of: 'events', keyword: 'maneuver' }, { text: 'you do not command a Maneuver event' }),
          ),
        },
      ),
    ),
  ]),
  defineCard('Orias III Hidden Base', [
    printedHeadquartersRule(
      "You may play [Car] Intelligence personnel, [Rom] Intelligence personnel, D'deridex-class ships, Keldon-class ships, and equipment at this mission.",
    ),
  ]),
  // The Killers Are Here (#2737): the kill is the cost, what comes before "to" (Glossary › actions › Costs, p. 15), the
  // player's pick of a [TOS] Assassin (a keyword of the card data) aboard a [TOS] ship; the payment records his ship, and
  // the engagement involves that ship alone (`costShip`). "The engagement involves one of your ships (which must be
  // staffed)" and "You cannot begin an engagement at a headquarters mission." (Other Important Rules › Engagements,
  // p. 14): the cost takes only an Assassin whose ship, without him, is staffed at a mission that is not a headquarters
  // mission (`engages`), so the order is offered only while it can begin. "If you win, choose an opponent's personnel
  // involved to be killed": the opponent's personnel are not on the table (#2242), so the log and the panel tell the
  // player to do it by hand. "Otherwise, destroy this event": a loss or a tie ("If the totals are tied, there is no
  // winner.", p. 14) sends it to the discard pile. The ship and its crew are then stopped. The text has no "Plays in
  // your core", so the table resolves it on play; "All others stay in play until something else destroys them" (Types
  // of Cards › Event, p. 5), so the player moves it to the core (Resolved → Core), where its order is offered.
  defineCard('The Killers Are Here', [
    ordered({
      text: "Kill your [TOS] Assassin aboard your [TOS] ship to begin an engagement involving that ship. If you win, choose an opponent's personnel involved to be killed. Otherwise, destroy this event. You may do this only once each turn.",
      cost: [
        {
          kind: 'kill',
          of: {
            kind: 'yourPersonnelAboard',
            ship: [{ types: ['ship'], icons: ['[tos]'] }],
            test: [{ types: ['personnel'], icons: ['[tos]'], keywords: ['assassin'] }],
            text: 'your [TOS] Assassin aboard your [TOS] ship',
            engages: true,
          },
        },
      ],
      limit: ONCE_EACH_TURN,
      steps: [
        beginEngagement('[TOS] ship', [{ types: ['ship'], icons: ['[tos]'] }], [], {
          byHand: "choose an opponent's personnel involved to be killed",
          otherwise: [destroyThis()],
          costShip: true,
        }),
      ],
    }),
  ]),
  defineCard('Riley Shepard Smug Saboteur', [
    selfGain('While this personnel is present with a Treachery Admiral, he and each Cadet present gains Intelligence and Treachery.', {
      span: 'attemptingMission',
      skills: ['Intelligence', 'Treachery'],
      partner: { anyOf: [{ traits: ['admiral'], skills: [SKILL_INDEX.treachery] }], count: 1 },
    }),
  ]),
];
