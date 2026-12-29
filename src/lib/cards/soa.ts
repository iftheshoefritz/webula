// The card definitions of SOA, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, shipAttributes, weaponsAndShields, when } from '../modifiers/builders';
import type { AmountContext } from '../modifiers/model';
import { commanded, hasIcon, hasWord, inEngagement, isPersonnel, isShip } from '../modifiers/words';
import { atHeadquartersMission, commandsKeywordCard, ships, shipWithAboard } from '../tableView';
import { beginCombat, discardFromHand, download, draw, losePoints, shuffle, unstop } from '../effectSteps';
import type { CostStep } from '../costSteps';
import { ordered, ritualDraw, whenPlayed } from './effectAbilities';
import { triggerRow } from '../triggers/model';
import { wonInvolving } from '../triggers/titles/combat';
import { triggered } from './actionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, WHILE } from './modifierAbilities';
import { MINUS } from '../costModels/titles/common';
import { costAction, costRule } from './costAbilities';
import { ifChosen } from '../costModels/titles/opponentCost';
import { onLimit, withRows } from '../costModels/rows';

// A [TN] ship on a ship row, and a [TN] personnel the player commands (Dark Dissension).
const tnShip = ({ view, target }: AmountContext) => hasIcon(target, 'tn') && isShip(target) && ships(view).some((s) => s.id === target.id);
const tnPersonnel = ({ view, target }: AmountContext) => hasIcon(target, 'tn') && isPersonnel(target) && commanded(view, target);

// "While you command a Maneuver event" (I.K.S. Chontay).
const MANEUVER_EVENT = commandsKeywordCard({ keyword: 'maneuver', type: 'event' });

// "Stop your Leadership personnel" (#2402): one Leadership personnel the player commands, unstopped.
const LEADERSHIP_STOP: CostStep = {
  kind: 'stop',
  of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], skills: ['leadership'] }], text: 'one of your Leadership personnel' },
};

export const SOA: CardDefinition[] = [
  defineCard('Winn Adami Uneasy Shepherd', [
    // (#2849) The removal is a "may" cost with the download after it, as Pemberton's: a Skip of it runs no download.
    // Exactly two cards: with fewer in the discard pile the cost cannot be paid, so the download does not run. Removed
    // cards stay in the discard pile, flagged (Glossary › remove from the game, p. 19).
    whenPlayed(
      'When you play this personnel, you may remove two cards in your discard pile from the game to download two cards. Those cards must be [TN] cards or Maneuver cards.',
      {
        steps: [
          { kind: 'removeFromGame', of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: 2, atLeast: 2 }, may: true },
          download(2, '[TN] cards or Maneuver cards', [{ icons: ['[tn]'] }, { keywords: ['maneuver'] }]),
          shuffle(),
        ],
        text: 'You may remove two cards in your discard pile from the game to download two [TN] cards or Maneuver cards.',
      },
    ),
  ]),
  defineCard('Regency 1 Alliance Flagship', [
    // (#2877) A "may" discard of an [AU] card, then a download of one Maneuver event for each mission of the player's
    // with the keyword Mirror, counted when the download runs. With no [AU] card in the hand the discard cannot be paid,
    // and a Skip of it runs no download.
    whenPlayed(
      'When you play this ship, you may discard an [AU] card from hand to download a Maneuver event for each Mirror mission you command.',
      {
        steps: [
          discardFromHand(1, true, [{ icons: ['[au]'] }]),
          download({ kind: 'perMission', each: 1, test: { keyword: 'mirror' } }, 'a Maneuver event for each Mirror mission', [
            { types: ['event'], keywords: ['maneuver'] },
          ]),
          shuffle(),
        ],
        text: 'You may discard an [AU] card from hand to download a Maneuver event for each Mirror mission you command.',
      },
    ),
  ]),
  defineCard('Savar Alien Pawn', [
    // (#2197) After the stop of 5.c (Glossary › attempting missions, p. 16). "Each dilemma beneath a mission is an
    // overcome dilemma." (Glossary › dilemmas, p. 17), the dilemmas the fail put beneath too. "Present": the away team
    // or the crew he stood in (Other Important Rules › Present, p. 13), read before his kill.
    triggered(
      { when: 'attempt.failed' },
      triggerRow(
        'When you fail a mission attempt involving this personnel, if there are one or less dilemmas overcome at this mission, you may kill him to unstop each of your stopped Bluegill personnel present.',
        'self',
        {
          kind: 'attemptFailed',
          self: true,
          where: (event, { view }) =>
            (view.missions[event.missionIndex]?.underMission ?? []).filter((c) => c.type === 'dilemma').length <= 1,
        },
        [
          unstop(0, 'stopped Bluegill personnel present', [{ types: ['personnel'], keywords: ['bluegill'] }], {
            present: true,
            each: true,
          }),
        ],
        { may: true, useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }] },
      ),
    ),
  ]),
  defineCard('Dark Dissension', [
    modifier(
      'Plays in your core. Your [TN] ships are each Weapons +1 and Shields -1. Your [TN] personnel are each Integrity -1 and Cunning +1.',
      ALWAYS,
      rowAt('core', 'any', {
        weapons: (c) => (tnShip(c) ? 1 : 0),
        shields: (c) => (tnShip(c) ? -1 : 0),
        integrity: (c) => (tnPersonnel(c) ? -1 : 0),
        cunning: (c) => (tnPersonnel(c) ? 1 : 0),
      }),
    ),
  ]),
  defineCard('Geordi La Forge Resolute Presence', [
    // Read from the ship's class.
    modifier(
      'While this personnel is aboard your {Galaxy-class ship}, it is Weapons +2 and Shields +2.',
      WHILE,
      rowAt(
        'aboard',
        'itsShip',
        weaponsAndShields(({ target }) => (hasWord(target.row?.class, 'galaxy') ? 2 : 0)),
      ),
    ),
  ]),
  defineCard('I.K.S. Chontay On the Hunt', [
    // In the core or placed on a mission or a ship.
    modifier(
      'While you command a Maneuver event, this ship is attributes +1.',
      { while: MANEUVER_EVENT },
      rowAt('self', 'self', shipAttributes(1), { condition: MANEUVER_EVENT }),
    ),
    // (#3067) While the ship is one of those an engagement in progress involves (`inEngagement`), from its begin to its
    // end (Other Important Rules › Engagements, p. 14), so the player's total, "the WEAPONS of all your ships involved",
    // reads it (`engagementTotalOf`). A combat is not an engagement. The row of the clause before changes Weapons from
    // `self`, and a title has one such row, so this one is of its ship row, to itself alone.
    modifier(
      'While this ship is in an engagement, it is Weapons +1.',
      WHILE,
      rowAt('shipRow', 'any', {
        weapons: when(({ view, source, target }) => target.id === source.id && isShip(target) && inEngagement(view, target), 1),
      }),
    ),
  ]),
  defineCard('Code of the Ushaan', [
    ritualDraw(),
    // "Plays in your core. Each player cannot spend more than seven counters during their Play and Draw Cards
    // segments." While it is in the core, the turn's limit is never above 7, whatever the grants and raises.
    {
      ...costRule(
        'Each player cannot spend more than seven counters during their Play and Draw Cards segments.',
        withRows({ title: 'Code of the Ushaan', family: 'limit' }, onLimit('core', { cap: () => ({ amount: 7, reason: 'in your core' }) })),
      ),
      rank: 10,
    },
  ]),
  defineCard('Change of Venue', [
    costAction('When you play this event, if you have a lower score than each of your opponents, it is cost -4.', {
      family: 'ownCost',
      playCost: ifChosen(4, 'Your score is lower', `${MINUS}4 if your score is lower than the opponent’s`),
    }),
  ]),
  // "At the end of your turn" (#2189), mandatory: a `table` source is a personnel of the player's away team or crew,
  // one they command, so "if you command this personnel" holds wherever the row is offered. The bot commands no ship,
  // so "You may play this personnel at cost +1 aboard an opponent's ship" is not modelled. The score stops at 0.
  defineCard('Tosk Noble Prey', [
    triggered(
      { turn: 'end' },
      triggerRow(
        'At the end of your turn, if you command this personnel and he is at a headquarters mission, lose 5 points.',
        'table',
        { kind: 'turnEnding' },
        [losePoints(5)],
        { condition: atHeadquartersMission() },
      ),
    ),
  ]),
  // Defend It and Hope and Stunning Reversal (#2402): only their Order clause. An interrupt's order is used from the hand,
  // and its use plays it: "You may execute only one order at a time. This includes playing interrupts" (Rulebook v4, 2.
  // Execute Orders, p. 10). Their "When … combat" clauses wait for a model of combat, which the table has not.
  defineCard('Defend It and Hope', [
    ordered({ text: 'Stop your Leadership personnel to draw two cards.', cost: [LEADERSHIP_STOP], steps: [draw(2)] }),
  ]),
  defineCard('Stunning Reversal', [
    ordered({ text: 'Stop your Leadership personnel to draw two cards.', cost: [LEADERSHIP_STOP], steps: [draw(2)] }),
  ]),
  defineCard('Full Throttle', [
    // An interrupt's order (#2624), used from the hand: its use plays it ("This includes playing interrupts", Execute
    // Orders, p. 10). The player picks the ship among their ships whose crew holds its corresponding Commander (Glossary ›
    // Commander, p. 17); with none its condition shows as not met, and it changes no ship. Range +5 is kept until
    // `nextTurn` (`turnTimed`): "A portion of a ship's Range is used each time you move it, and this Range is not restored
    // until the end of your turn" (Execute Orders › Move a Ship, p. 10), so its remaining Range rises by 5 for this turn.
    ordered({
      text: 'Choose your ship with its corresponding Commander aboard. That ship is Range +5 until the end of this turn.',
      cost: [],
      condition: { kind: 'table', ...shipWithAboard({ commander: true }, 'a ship with its corresponding Commander aboard') },
      steps: [
        {
          kind: 'modify',
          of: { kind: 'yourShip', commanderAboard: true, text: 'your ship with its corresponding Commander aboard' },
          changes: { range: 5 },
          text: 'that ship is Range +5 until the end of this turn',
        },
      ],
    }),
  ]),
  defineCard('Elim Garak Cold-Blooded Mastermind', [
    // (#3069) Mandatory: "optional response actions use the word 'may'. Mandatory response actions do not." (Glossary ›
    // actions › Response actions, p. 15). The kill of two personnel present with him, in his away team or crew, is the
    // use's cost, so with fewer than two the row is not offered; he is [Car] himself, so never one of them. The shuffle
    // of him into the deck is written as the first effect: he is in play, so it is always done, and the pick of the mission
    // follows it. The loser's dilemma pile is the table's, the bot's (#2361). "A dilemma being placed beneath a mission
    // for any reason is being overcome" (Glossary › dilemmas, p. 17).
    triggered(
      { when: 'engagement.result' },
      triggerRow(
        "When you win an engagement involving your [Cmd] personnel, kill two of your non-[Car] personnel present and shuffle this personnel into his owner's deck to place the top two dilemmas of the loser's dilemma pile beneath your non-headquarters mission.",
        'table',
        { kind: 'engagementResult', where: wonInvolving({ count: 1, test: [{ types: ['personnel'], icons: ['[cmd]'] }] }) },
        [
          { kind: 'place', of: { kind: 'selected', of: { kind: 'thisCard' }, text: 'this personnel' }, to: { kind: 'drawDeck' } },
          shuffle(),
          {
            kind: 'place',
            of: { kind: 'dilemmaPileTop', count: 2 },
            to: { kind: 'beneathMission', atText: 'your non-headquarters mission', notHeadquarters: true },
          },
        ],
        {
          useCost: [
            {
              kind: 'kill',
              of: {
                kind: 'yourPersonnel',
                test: [{ types: ['personnel'], notAffiliations: ['cardassian'] }],
                text: 'two of your non-[Car] personnel present',
                present: true,
                count: 2,
              },
            },
          ],
        },
      ),
    ),
  ]),
  defineCard('Omnipotent Armament', [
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
  ]),
];
