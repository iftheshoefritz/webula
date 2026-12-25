// The card definitions of RoF, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, hasTrait, rowAt, when } from '../modifiers/builders';
import { hasWholeIcon, isPersonnel } from '../modifiers/words';
import { presentWithSource, preventAboutTo, stoppableFacingDilemma, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { beginEngagement, destroyThis, flipThisMission } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { allConditions, commands, commandsNone, thisMissionShowsBack, thisMissionShowsFront } from '../tableView';
import { ONCE_EACH_TURN } from '../useLimit';
import { triggered } from './actionAbilities';
import { ordered } from './effectAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, selfGain } from './modifierAbilities';
import { printedHeadquartersRule } from './placeAbilities';
import { SKILL_INDEX } from '../dilemmaBot/requirements';

const COMMANDS_MANEUVER = commands({ of: 'events', keyword: 'maneuver' }, 'a Maneuver event');

export const RoF: CardDefinition[] = [
  defineCard("Chief O'Brien", [
    modifier(
      'Each of your Assassins present is attributes +1.',
      ALWAYS,
      rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && hasTrait(target, 'assassin'), 1))),
    ),
  ]),
  // The back's clause (#2189), mandatory, offered while the back shows. The front's "While you command a Maneuver
  // event, flip this mission." (#2856) is mandatory too, offered while the front shows, when the player's play of an
  // event lands in the core while a Maneuver event is there: "You command each card you have in play" (Play and Draw
  // Cards › Important Game Terms, p. 9), and an event "Plays in your core" stays there. A Maneuver event the player moves
  // into the core by hand starts no trigger, and the player flips the mission by hand.
  defineCard('Neutral Sector Support Gorkon Initiative', [
    triggered(
      { while: COMMANDS_MANEUVER },
      triggerRow(
        'While you command a Maneuver event, flip this mission.',
        'mission',
        { kind: 'played', where: (event) => event.type === 'event' && event.place === 'core' },
        [flipThisMission()],
        {
          condition: allConditions(thisMissionShowsFront(), COMMANDS_MANEUVER),
        },
      ),
    ),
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
  defineCard('Julian Bashir Man of Principle', [
    // A prevent of the table (#2851), offered on a dilemma's pending kill of an unstopped [E] personnel present with him
    // (`presentWithSource`), not his own, for that one personnel (`preventsOne`). The only "about to be killed" the table
    // emits is a dilemma's pending kill, so the row listens to that one. "Stop both this personnel and that personnel"
    // is the cost: his stop, then that personnel's (`instead: 'stop'` with `insteadIsCost`, as Borg Nanoprobes'). Either
    // who cannot be stopped cannot pay it (Glossary › actions › Effects, p. 15).
    preventAboutTo(
      'When your [E] personnel present is about to be killed, you may stop both this personnel and that personnel to prevent that.',
      'table',
      ['kill'],
      (event, { view, source }) =>
        stoppableFacingDilemma(view, source?.id) &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return (
            !!p &&
            p.id !== source?.id &&
            hasWholeIcon(p, '[e]') &&
            presentWithSource(view, source, p.id) &&
            stoppableFacingDilemma(view, p.id)
          );
        }),
      [{ kind: 'stop', of: { kind: 'thisCard' } }],
      { preventsOne: true, instead: 'stop', insteadIsCost: true },
    ),
  ]),
  defineCard('William Smillie Commander in Chief', [
    // (#3020) As Martok Founder's: a Strength requirement is met by the Integrity of the [TOS] personnel of the attempt, he
    // too, when that total is higher than everyone's Strength. The total counts no other personnel's Integrity.
    selfGain(
      'While this personnel is attempting a [Kli] mission, you may meet Strength requirements using the Integrity of your [TOS] personnel involved instead.',
      {
        span: 'attemptingMission',
        mission: { missionIcons: ['[kli]'] },
        meets: { required: 'strength', by: 'integrity', who: { icons: ['[tos]'] } },
      },
    ),
  ]),
];
