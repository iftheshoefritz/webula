// The card definitions of 60S, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { chooseSkill, download, examineCards, exchangePersonnelFromHand, revealCards, score, shuffle } from '../effectSteps';
import { commands, personnel, type Condition } from '../tableView';
import { mustCommandPersonnel, rowAt, toPlay } from '../modifiers/builders';
import { hasKeyword, printedOf } from '../modifiers/words';
import { headquartersSlots } from '../playPlaces/headquarters';
import { str } from '../playPlaces/words';
import { ATTEMPT_BEGINS, COMPLETED, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, ALWAYS, modifier, mustCommand, PLAYED } from './modifierAbilities';
import { triggerRow } from '../triggers/model';
import { killedAtEndOfTurn } from '../triggers/titles/delayed';
import { allOf, movesFrom, movesTo } from '../triggers/titles/move';
import { preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { noStaffingIcon, replacePickRow, rolled, stfIcon } from '../triggers/titles/reveal';
import { ONCE_EACH_TURN } from '../useLimit';
import { triggered, usedInAttempt } from './actionAbilities';
import { playDownload, titled } from '../playModels/rows';
import { ordered, resolvedAs, ritualDraw, whenPlayed } from './effectAbilities';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { costRule } from './costAbilities';
import { onLimit, withRows } from '../costModels/rows';

// Enduring Love's play requirement (#2623): three unstopped [TOS] personnel of printed cost 4 or more.
const ENDURING_LOVE_REQUIREMENT: Condition = commands(
  commandedPersonnel({ icon: '[tos]', where: (p) => (p.cost ?? 0) >= 4 }),
  '[TOS] personnel who each have a cost of 4 or more',
  { min: 3, text: 'you must command three [TOS] personnel who each have a cost of 4 or more' },
);

// Dessert Disaster's swap: a picked personnel with no staffing icon, for an unpicked [Stf] personnel present.
const DESSERT_DISASTER = replacePickRow({ replaced: noStaffingIcon, replacement: stfIcon });

export const SET_60S: CardDefinition[] = [
  defineCard('Enduring Love', [
    // (#2623) The play requirement: the rule check warns on a play without it, and the order shows it as its condition.
    modifier(
      'To play this interrupt, you must command three [TOS] personnel who each have a cost of 4 or more.',
      PLAYED,
      toPlay(ENDURING_LOVE_REQUIREMENT),
    ),
    // An interrupt's order, used from the hand, which plays it (Execute Orders, p. 10). The player picks a ship of theirs
    // at a space mission that is stopped, or whose crew holds no personnel: "not staffed" reads as
    // `staffedShipAtThisMission` reads "staffed", with no check of the staffing icons. The ship, with its crew and the
    // cards on it, goes to the ship row of a headquarters mission of the player's, a place that uses no Range (Execute
    // Orders › Move a Ship, p. 10, on `ShipRowTo`).
    ordered({
      text: 'Choose one of your stopped ships (or your ship that is not staffed) at a space mission to be placed at your [HQ] mission.',
      cost: [],
      condition: { kind: 'table', ...ENDURING_LOVE_REQUIREMENT },
      steps: [
        {
          kind: 'place',
          of: {
            kind: 'yourShip',
            stoppedOrUnstaffed: true,
            atMissionType: 'space',
            text: 'one of your stopped ships (or your ship that is not staffed) at a space mission',
          },
          to: { kind: 'shipRow', atText: 'your [HQ] mission', at: { missionType: 'headquarters' } },
        },
      ],
    }),
  ]),
  defineCard('Where My Heart Will Take Me', [
    // (#2645) "When your [SF] ship moves …": the Move a Ship order, once the ship is at its destination (2. Execute
    // Orders › Order – Move a Ship, p. 10), `shipMoved`. [SF] is the Starfleet affiliation, which the card data writes as
    // the affiliation. "[HQ] Earth" is a headquarters mission of the card title Earth; "a non-Region: Sector 001
    // mission" one whose keywords name no such region. "An opponent's dilemma pile" is the bot's, so the row listens in
    // a bot game only. An interrupt, so an optional offer from the hand (Glossary › actions › Response actions, p. 15),
    // played to the discard pile by its use. A reveal moves no card: "If you are not told where to place the card
    // afterward, return it to where it came from." (Glossary › reveal, p. 19)
    triggered(
      { when: 'ship.moved' },
      triggerRow(
        "When your [SF] ship moves from [HQ] Earth to a non-Region: Sector 001 mission, reveal the top card of an opponent's dilemma pile.",
        'hand',
        {
          kind: 'shipMoved',
          where: allOf(
            (_event, { view }) => view.dilemmaPileIsBot,
            movesTo(
              (m, event) =>
                !m.regions.includes('sector 001') && m.ships.some((s) => s.id === event.ship.id && s.affiliation.includes('starfleet')),
            ),
            movesFrom((m) => m.type === 'h' && m.cardTitle === 'earth'),
          ),
        },
        [revealCards({ kind: 'dilemmaPileTop', count: 1 })],
        { may: true },
      ),
    ),
  ]),
  defineCard('Math is Just Another Language', [
    // Step 3.g of a bot attempt (#2187): "your [SF] personnel" is one of the unstopped attempting personnel the event
    // names. An interrupt, so an optional offer from the hand, played to the discard pile by its use; the 5 points are
    // its use cost. The examine shows the stack and moves nothing.
    triggered(
      { when: 'dilemma.aboutToFace' },
      triggerRow(
        'When your [SF] personnel who has Anthropology and Programming is about to face a dilemma, lose 5 points to examine the dilemma stack.',
        'hand',
        {
          kind: 'aboutToFaceDilemma',
          where: (event, { view }) => {
            const programmers = new Set(personnel(view, { unstopped: true, skill: 'programming' }).map((c) => c.id));
            const fit = personnel(view, { unstopped: true, affiliation: 'starfleet', skill: 'anthropology' }).filter((c) =>
              programmers.has(c.id),
            );
            return event.personnel.some((p) => fit.some((c) => c.id === p.id));
          },
        },
        [examineCards({ kind: 'dilemmaStack' })],
        { may: true, useCost: [{ kind: 'score', points: -5 }] },
      ),
    ),
  ]),
  defineCard('Soliton Wave', [
    // Each copy adds +1. The clause on an opponent's ship waits for an opponent on the table (#1758).
    modifier('Each ship in play is Range +1.', ALWAYS, rowAt('core', 'shipsOnRows', { range: 1 })),
  ]),
  defineCard('Shadows of the Night', [
    ritualDraw(),
    // Every slot of the table is the player's. A set value: `spanOf` applies it before the reductions (#1827).
    modifier(
      "Plays in your core. When the Range required to move a ship to or from its owner's space mission is 4 or less, if that ship is Temporal or costs 3 or more, the Range required becomes 5.",
      ABOUT_TO_MOVE,
      rowAt('core', 'move', {
        span: {
          set: ({ from, to, ship }, total) =>
            total <= 4 &&
            [from, to].some((m) => String(m.row?.missiontype ?? '').toLowerCase() === 's') &&
            (hasKeyword(ship, 'temporal') || printedOf(ship, 'cost') >= 3)
              ? 5
              : total,
        },
      }),
    ),
  ]),
  defineCard("Purple Data's Head", [
    modifier(
      'Each of your non-unique Science personnel present gains Exobiology, Programming, and Transporters.',
      ALWAYS,
      rowAt('group', 'group', {
        skills: { gain: ['Exobiology', 'Programming', 'Transporters'], who: { skill: 'science', unique: false } },
      }),
    ),
  ]),
  defineCard("Let's Try That Again, Shall We?", [
    // "Plays in your core." The dilemma's own kind is planet (`dilemmatype` `p`), never dual. Taken on the revealed
    // card's own button (`titles/reveal.ts`).
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        'When any number of personnel are randomly selected by a planet dilemma, you may destroy this event to ignore its results and select again.',
        'core',
        { kind: 'dilemmaRevealed', where: (event) => event.dilemmaType === 'p' && rolled(event) },
        [{ kind: 'selectAgain' }],
        { may: true, useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }] },
      ),
    ),
  ]),
  defineCard('Dessert Disaster', [
    // An interrupt, with no cost: the revealed card's button (`replacePick`) moves it to the discard pile.
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        'When your personnel who does not have a staffing icon is randomly selected by a dilemma, you may replace him or her with one of your [Stf] personnel present.',
        'hand',
        { kind: 'dilemmaRevealed', where: DESSERT_DISASTER.where },
        DESSERT_DISASTER.steps,
        { may: true },
      ),
    ),
  ]),
  defineCard('Storil Courageous Captain', [
    usedInAttempt({
      text: 'While this personnel is attempting a mission, you may make the ship he is aboard Weapons +5 until the end of this mission attempt. If you do this, he is killed at the end of this turn. You may do this only once each turn.',
      label: 'Weapons +5',
      limit: ONCE_EACH_TURN,
      steps: [{ kind: 'modify', target: 'itsShip', changes: { weapons: 5 } }, { kind: 'killAtEndOfTurn' }],
    }),
    {
      ...killedAtEndOfTurn(0),
      rank: 10,
    },
  ]),
  defineCard('Cheron Aid Planetary Recovery', [
    missionAbility(
      'Cheron',
      'When you complete this mission, if four or more different species were involved, score 5 points.',
      COMPLETED,
      {
        trigger: 'onComplete',
        completion: { kind: 'score', condition: { kind: 'species', min: 4 }, steps: [score(5)] },
      },
    ),
  ]),
  defineCard('Caldos IV Upgrade Colony', [
    // The top-most copy of the draw deck, into hand, then the shuffle. "Howard Heirloom Candle" has no card in the card
    // data yet.
    missionAbility(
      'Caldos IV',
      'When you begin a mission attempt here, if no dilemmas are beneath this mission, you may download {Howard Heirloom Candle}.',
      ATTEMPT_BEGINS,
      {
        trigger: 'onAttemptStart',
        condition: { kind: 'noDilemmasBeneath' },
        change: {
          steps: [download(1, 'Howard Heirloom Candle', [titled('Howard Heirloom Candle')]), shuffle()],
          offer: { key: 'caldos-iv', label: 'Download Howard Heirloom Candle' },
        },
      },
    ),
  ]),
  defineCard('Crescent Nebula Take Out the Trash', [
    missionAbility('Crescent Nebula', 'Add Intelligence to the requirements of each of your other non-[Fed] missions.', ALWAYS, {
      trigger: 'requirements',
      requirements: { kind: 'add', add: ['Intelligence'], exceptIcon: '[fed]' },
    }),
  ]),
  defineCard('Saavik Seeking Possibilities', [
    {
      clause: 'You may play this personnel as if she had one of the following icons: [TOS], [TNG], [DS9], or [Voy] .',
      is: 'continuous',
      opens: { play: true },
      model: {
        concern: 'place',
        row: {
          places: (card, table, add) => {
            for (const icon of ['[tos]', '[tng]', '[ds9]', '[voy]'])
              for (const i of headquartersSlots(table, { ...card, icons: `${str(card.icons)}${icon}` })) add.slot(i);
          },
        },
      },
    },
  ]),
  defineCard('Renewal Scroll', [
    // The choice is kept on the event (#1837); the requirement row below reads it.
    {
      clause:
        'Order - Place a personnel from your discard pile on this event to add one of their skills (except Acquisition, Intelligence, Law, or Telepathy) to the requirements of each mission in play. This effect lasts until you lose command of this event or this order is executed again.',
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: 'Place a personnel from your discard pile on this event to add one of their skills (except Acquisition, Intelligence, Law, or Telepathy) to the requirements of each mission in play. This effect lasts until you lose command of this event or this order is executed again.',
          cost: [
            {
              kind: 'place',
              of: { kind: 'fromDiscardPile', test: [{ types: ['personnel'] }], text: 'a personnel from your discard pile' },
              to: { kind: 'onThis' },
            },
          ],
          steps: [chooseSkill(['Acquisition', 'Intelligence', 'Law', 'Telepathy'])],
        },
      },
    },
    // The skill the order recorded on the card (`named`), which any move of the card clears, so the change ends when
    // it leaves the core.
    {
      clause:
        'Order - Place a personnel from your discard pile on this event to add one of their skills (except Acquisition, Intelligence, Law, or Telepathy) to the requirements of each mission in play.',
      is: 'continuous',
      opens: { order: true },
      model: {
        concern: 'requirement',
        row: {
          text: 'Order - Place a personnel from your discard pile on this event to add one of their skills (except Acquisition, Intelligence, Law, or Telepathy) to the requirements of each mission in play.',
          missions: 'each',
          add: 'named',
        },
      },
    },
  ]),
  defineCard('Tavana Reinvigorated Soldier', [
    whenPlayed(
      "When you play this personnel, you may download {The Warrior's Anthem}.",
      playDownload("The Warrior's Anthem", titled("The Warrior's Anthem")),
    ),
  ]),
  defineCard('Qartum Delegation Transport', [
    whenPlayed('When you play this ship, you may download {Latinum Storage}.', playDownload('Latinum Storage', titled('Latinum Storage'))),
  ]),
  defineCard('The Crossing', [
    // "To play this event, you must command three [SF] personnel or three [Xin] personnel. Replace one of your
    // personnel with a personnel of the same affiliation from your hand. Place the personnel you replaced in
    // your discard pile. Destroy this event." (#1826) The condition of play is not checked.
    resolvedAs(
      'To play this event, you must command three [SF] personnel or three [Xin] personnel. Replace one of your personnel with a personnel of the same affiliation from your hand. Place the personnel you replaced in your discard pile. Destroy this event.',
      [exchangePersonnelFromHand({ toDiscard: true })],
      // The hand side on the prompt (#2463); the table side then in the carousel, or the panel with the carousel off (#2464).
      { prompt: 'inPlace' },
    ),
  ]),
  defineCard('Blue Skies', [
    // Blue Skies (#1826): "To play this event, you must command three [Rom] Dissidents or three [TNG] Dissidents.
    // Plays in your core. You cannot spend more than seven counters during your turn. At the end of an opponent's
    // Play and Draw Cards segment, if they spent eight or more counters, score 5 points." The counters count in
    // play and draw only, so "during your turn" caps the same limit as Code of the Ushaan. The condition of play
    // is not checked, and the points wait for the opponent's counters (#1758).
    costRule(
      'You cannot spend more than seven counters during your turn.',
      withRows({ title: 'Blue Skies', family: 'limit' }, onLimit('core', { cap: () => ({ amount: 7, reason: 'in your core' }) })),
    ),
  ]),
  defineCard('Slithering Escape', [
    // The play requirement (#2616): the rule check warns on a play without it, and the prevent is offered only while it
    // holds.
    mustCommand('interrupt', 3, '[Dom]'),
    // An interrupt (#2616, part 12a of #2361), offered from the hand on a dilemma's pending kill of an unstopped
    // Infiltrator (the keyword). The cost discards a random card of the hand, rolled on the page (`withShuffleOrders`),
    // and the use prevents that one personnel's kill (`preventsOne`). "In the case of dilemmas, "prevent" response
    // actions can be taken before or after any action of the dilemma. … All interrupt response actions are optional."
    // (Glossary › actions › Response actions, p. 15) "Captured" is not modelled: no dilemma of the table captures. The
    // only "about to be killed" the table emits is a dilemma's pending kill, so the row listens to that one only.
    preventAboutTo(
      'When your Infiltrator is about to be captured or killed, you may discard a random card from hand to prevent that.',
      'hand',
      ['kill'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasKeyword(p, 'infiltrator');
        }),
      [{ kind: 'discard', of: { kind: 'randomFromHand' } }],
      { preventsOne: true, condition: mustCommandPersonnel(3, '[Dom]') },
    ),
  ]),
  defineCard('A British Tar', [
    // (#2644) "When you fail a mission attempt": the fail of 5.c (Glossary › attempting missions, p. 16), whose event
    // carries how many unstopped personnel the attempt began with (`began`, 1.b), so one who joined later does not count.
    // "No dilemmas beneath that mission" is read at the offer, after the overcome dilemmas went beneath it. "The opponent
    // on your left's dilemma pile" is the table's, the bot's (#2361); the cards go face up beneath the failed mission,
    // the event's (`beneathEventMission`). An interrupt of the hand, played to the discard pile by its use.
    triggered(
      { when: 'attempt.failed' },
      triggerRow(
        "When you fail a mission attempt that you began with nine or more personnel, if there are no dilemmas beneath that mission, place the top two cards of the opponent on your left's dilemma pile face up beneath that mission.",
        'hand',
        {
          kind: 'attemptFailed',
          where: (event, { view }) =>
            (event.began ?? 0) >= 9 && !(view.missions[event.missionIndex]?.underMission ?? []).some((c) => c.type === 'dilemma'),
        },
        [{ kind: 'place', of: { kind: 'dilemmaPileTop', count: 2 }, to: { kind: 'beneathEventMission' } }],
        { may: true },
      ),
    ),
  ]),
];
