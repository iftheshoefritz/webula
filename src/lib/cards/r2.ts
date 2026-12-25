// The card definitions of R2, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { mustCommandPersonnel, rowAt, shipAttributes } from '../modifiers/builders';
import { counted } from '../modifiers/model';
import { crewPersonnel, hasSkill, speciesOf } from '../modifiers/words';
import type { TableView } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustCommand, selfGain } from './modifierAbilities';
import {
  chooseOne,
  discardFromHand,
  discardTopByDownloadedCost,
  download,
  drawUpTo,
  examineReplace,
  fromDiscardToHand,
  removeSourceFromGame,
  score,
  shuffle,
  takeNamedDilemmas,
} from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { killedPersonnelPasses } from '../triggers/titles/killed';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import { scoreOnCompletion } from '../triggers/titles/completion';
import { rolled } from '../triggers/titles/reveal';
import { downloadSteps, nonHeadquartersInAlpha, nonHeadquartersRequire } from '../playModels/rows';
import { ordered, resolvedAs, whenPlayed } from './effectAbilities';
import { core, eachOtherNonHeadquartersMissionCompleted } from '../tableView';
import { coreIds } from '../costModels/titles/tableUse';
import { costAction, costRule } from './costAbilities';
import { discardEquipmentOrEventCost } from '../costModels/titles/ownCost';
import { firstUniquePersonnel, isUniquePersonnel, times } from '../costModels/titles/standingRule';
import { inCore, withRows } from '../costModels/rows';
import { missionRequires } from '../costModels/titles/completedMission';

// The personnel of the discard pile with the skill `skill`, a card removed from the game there too.
const discardedWith = ({ discard }: TableView, skill: string) => discard.filter((c) => c.type === 'personnel' && hasSkill(c, skill)).length;

export const R2: CardDefinition[] = [
  defineCard('I Need A Little Counseling', [
    // An interrupt of the hand (#2401), offered for the whole attempt, one offer per personnel of the attempting group
    // that has a [TNG] personnel present other than itself to take a skill from.
    usedInAttempt({
      text: 'When your personnel is attempting a mission, he or she gains a skill from your [TNG] personnel present until the end of that mission attempt.',
      label: 'Gain a skill',
      source: 'hand',
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: { kind: 'skillOfPersonnel', test: [{ types: ['personnel'], icons: ['[tng]'] }], where: 'present' },
        },
      ],
    }),
  ]),
  defineCard('Transwarp Conduit', [
    // (#2612) "Move your ship at {Grid 986} or {Unicomplex} to any mission. (No Range is required or used.)" Its text has
    // no "When", "While" or "Order -", the words that give an interrupt its timing (Play and Draw Cards, p. 8), so it is
    // an order of the hand, played in the Execute Orders segment as Coordinated Attack is. "Sometimes game text will
    // instruct you to move a ship. This movement requires that the ship be staffed, but neither requires adequate range
    // remaining nor does it use up a portion of the ship's remaining range." (2. Execute Orders › Order – Move a Ship,
    // p. 10) The move is a place to the ship row (`ShipRowTo`), so the ship's Range used stays as it was; a ship with a
    // personnel aboard is the staffed one. The player picks the ship and the mission, never the one it is at. With no
    // such ship, the interrupt has no effect. The clause is the whole text, with no "Order - " before it.
    ordered(
      {
        text: 'Move your ship at {Grid 986} or {Unicomplex} to any mission. (No Range is required or used.)',
        cost: [],
        steps: [
          {
            kind: 'place',
            of: {
              kind: 'yourShip',
              crewTest: [{ types: ['personnel'] }],
              atMissionTitled: ['grid 986', 'unicomplex'],
              text: 'your ship at {Grid 986} or {Unicomplex}',
            },
            to: { kind: 'shipRow', atText: 'any mission' },
          },
        ],
      },
      'Move your ship at {Grid 986} or {Unicomplex} to any mission. (No Range is required or used.)',
    ),
  ]),
  defineCard('Odo Curzon Odo', [
    modifier(
      'This personnel is Cunning +1 for each Diplomacy personnel in your discard pile (limit +4). This personnel is Strength +1 for each Security personnel in your discard pile (limit +4).',
      ALWAYS,
      rowAt('self', 'self', {
        cunning: counted(({ view }) => discardedWith(view, 'diplomacy'), 1, 4),
        strength: counted(({ view }) => discardedWith(view, 'security'), 1, 4),
      }),
    ),
  ]),
  defineCard('Dominion Battleship', [
    // Each species once.
    modifier(
      "This ship is attributes +1 for each of these species you have aboard it: Changeling, Jem'Hadar, Vorta.",
      ALWAYS,
      rowAt(
        'self',
        'self',
        shipAttributes(
          ({ source }) =>
            ['changeling', "jem'hadar", 'vorta'].filter((species) => crewPersonnel(source).some((p) => speciesOf(p) === species)).length,
        ),
      ),
    ),
  ]),
  defineCard('Quintessence', [
    mustCommand('event', 3, '[Bor]'),
    // "Plays in your core." The row quotes both sentences (#2568): "When you do this" is the discard after the download,
    // counted by the printed cost of the card it took.
    {
      ...triggered(
        { turn: 'start' },
        triggerRow(
          'At the start of your turn, you may download a [Bor] personnel or [Bor] ship. When you do this, discard cards from the top of your deck equal to the cost of that card.',
          'core',
          { kind: 'turnStarted' },
          [
            download(1, 'a [Bor] personnel or [Bor] ship', [
              { types: ['personnel'], affiliations: ['borg'] },
              { types: ['ship'], affiliations: ['borg'] },
            ]),
            shuffle(),
            discardTopByDownloadedCost(),
          ],
          { may: true },
        ),
      ),
      rank: 10,
    },
  ]),
  defineCard('Disadvantage Into Advantage', [
    mustCommand('event', 3, '[TNG]'),
    // "Plays in your core. The first unique personnel played each turn costs -2."
    {
      ...costRule(
        'The first unique personnel played each turn costs -2.',
        withRows(
          { title: 'Disadvantage Into Advantage', family: 'standingRule' },
          inCore(({ play, source }) => {
            const n = core(source, { title: 'Disadvantage Into Advantage' }).length;
            return n > 0 && isUniquePersonnel(play) && firstUniquePersonnel.holds(source)
              ? { cost: play.printed - 2 * n, reason: `${firstUniquePersonnel.text(source)}${times(n)}` }
              : null;
          }),
        ),
      ),
      rank: 10,
    },
  ]),
  defineCard('Biogenic Weapon', [
    mustCommand('event', 2, '[Fed][Maq]'),
    // "Plays on a mission." (#2481) On one of the player's missions its attempt breaks the rule, and warns, unless
    // each other non-headquarters mission of the player's slots is completed (`attemptRules.ts`). On an opponent's
    // mission it waits for #1758.
    modifier(
      'This mission cannot be attempted unless its owner has completed each other non-headquarters mission he or she commands.',
      ALWAYS,
      rowAt(
        'missionCard',
        'attempting',
        { attempt: 'forbid' },
        {
          condition: eachOtherNonHeadquartersMissionCompleted(),
          words: 'this mission cannot be attempted unless you have completed each other non-headquarters mission you command',
        },
      ),
    ),
  ]),
  defineCard('Distant Exploration', [
    // "Plays on your headquarters mission."
    {
      ...scoreOnCompletion(
        'When you complete a mission that has a different quadrant icon than this mission, score 5 points.',
        'missionCard',
        { where: (event, { sourceSlot }) => !!sourceSlot && event.quadrant !== sourceSlot.quadrant },
        5,
      ),
      rank: 10,
    },
  ]),
  defineCard('Annexation Drone', [
    // "When you play this personnel, if each of your non-headquarters missions is an [AQ] mission, score 5 points."
    whenPlayed('When you play this personnel, if each of your non-headquarters missions is an [AQ] mission, score 5 points.', {
      steps: [score(5)],
      condition: nonHeadquartersInAlpha,
      text: 'Score 5 points.',
    }),
    // "It is possible for an opponent to take command of one of your cards" (Important Game Terms, p. 9). Only a take of
    // command gives `commandLost`: "When your card is stopped, you do not "lose command" of that card." (Glossary ›
    // stopped, p. 19). "remove a card from the game, do not place it in any discard pile" (Glossary › remove from the
    // game, p. 19). Mandatory, from the bot's `botCommanded`.
    triggered(
      { when: 'command.lost' },
      triggerRow('When you lose command of this personnel, remove it from the game.', 'self', { kind: 'commandLost', self: true }, [
        removeSourceFromGame(),
      ]),
    ),
  ]),
  defineCard('Enabran Tain "Retired" Spymaster', [
    // "When you play this personnel, if each of your non-headquarters missions requires Intelligence, you may
    // draw up to seven cards, then discard two cards from hand."
    whenPlayed(
      'When you play this personnel, if each of your non-headquarters missions requires Intelligence, you may draw up to seven cards, then discard two cards from hand.',
      {
        steps: [drawUpTo(7), discardFromHand(2)],
        condition: nonHeadquartersRequire('Intelligence'),
        text: 'You may draw up to seven cards, then discard two cards from hand.',
        // The draw keeps the panel's stepper; the discard is picked in the hand arc, on the prompt (#2463).
        prompt: 'inPlace',
      },
    ),
  ]),
  defineCard('Requisitions Drone', [
    // "When you play this personnel, you may examine the top four cards of your deck and take one into hand. Place
    // the remaining cards on the bottom of your deck in any order."
    whenPlayed(
      'When you play this personnel, you may examine the top four cards of your deck and take one into hand. Place the remaining cards on the bottom of your deck in any order.',
      {
        steps: [{ kind: 'examine', count: 4, take: { kind: 'fixed', count: 1 }, mustTake: true, rest: 'bottomOrdered', may: true }],
        text: 'You may examine the top four cards of your deck and take one into hand. Place the remaining cards on the bottom of your deck in any order.',
      },
    ),
  ]),
  defineCard('Jean-Luc Picard Vintner', [
    // "When you play this personnel, if each of your non-headquarters missions requires Biology, you may download up
    // to three [TNG] personnel."
    whenPlayed(
      'When you play this personnel, if each of your non-headquarters missions requires Biology, you may download up to three [TNG] personnel.',
      {
        steps: downloadSteps(3, 'up to three [TNG] personnel', [{ types: ['personnel'], icons: ['[tng]'] }]),
        condition: nonHeadquartersRequire('Biology'),
        text: 'You may download up to three [TNG] personnel.',
      },
    ),
  ]),
  defineCard('Gelnon Aloof Tactician', [
    // "When you play this personnel, if each of your non-headquarters missions is an [AQ] mission, you may download a
    // Jem'Hadar and place it aboard your [Dom] ship."
    whenPlayed(
      "When you play this personnel, if each of your non-headquarters missions is an [AQ] mission, you may download a Jem'Hadar and place it aboard your [Dom] ship.",
      {
        steps: [
          {
            kind: 'download',
            of: { kind: 'test', test: [{ species: ["jem'hadar"] }], testText: "a Jem'Hadar" },
            upTo: 1,
            to: { kind: 'aboardShip', affiliation: 'dominion', text: 'your [Dom] ship' },
            may: true,
          },
          shuffle(),
        ],
        condition: nonHeadquartersInAlpha,
        text: "You may download a Jem'Hadar and place it aboard your [Dom] ship.",
      },
    ),
  ]),
  defineCard('Foresight', [
    // "Order - Stop your [Bor] personnel to examine the top card of your deck, then place it on the top or bottom of
    // your deck." (#2017) The text names no place, so any unstopped [Bor] personnel of the player pays it.
    ordered({
      text: 'Stop your [Bor] personnel to examine the top card of your deck, then place it on the top or bottom of your deck.',
      cost: [
        {
          kind: 'stop',
          of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], affiliations: ['borg'] }], text: 'one of your [Bor] personnel' },
        },
      ],
      steps: [examineReplace(1, 'topOrBottom')],
    }),
  ]),
  defineCard('U.S.S. Defiant Repurposed Warship', [
    // "When you play this ship, if each of your non-headquarters missions is a [GQ] mission, you may spend 5
    // additional counters this turn." The card data marks a [GQ] mission by its quadrant, "G". An empty slot
    // does not count, and a table with no non-headquarters mission meets the text.
    costAction(
      'When you play this ship, if each of your non-headquarters missions is a [GQ] mission, you may spend 5 additional counters this turn.',
      {
        label: 'U.S.S. Defiant',
        family: 'limit',
        playCost: (play, facts) =>
          (facts.missions ?? []).every((m) => m.type === '' || m.type === 'h' || m.quadrant === 'g')
            ? {
                cost: play.printed,
                reason: 'each of your non-headquarters missions is a [GQ] mission',
                choice: { label: 'Raise the limit: +5', limit: 5 },
              }
            : null,
      },
    ),
  ]),
  defineCard('Goran', [
    // "When you play this personnel, you may discard an equipment or event card from hand to make this
    // personnel cost -2." A "may": the printed cost, and the choice while the hand holds such a card.
    costAction('When you play this personnel, you may discard an equipment or event card from hand to make this personnel cost -2.', {
      family: 'ownCost',
      playCost: discardEquipmentOrEventCost,
    }),
  ]),
  defineCard("Alexander Rozhenko K'mtar", [
    // "When you play this personnel, if each of your non-headquarters missions requires Diplomacy, you may
    // download up to two events, then play each of them at cost -3." (#1762) The printed cost, and while each
    // mission of the player's that is not a headquarters requires Diplomacy (an empty slot is no mission; with
    // no such mission the condition holds), a choice to download up to 2 events: each leaves a pending discount
    // of −3 for the play of that card alone (`pendingDiscountsOf`).
    costAction(
      'When you play this personnel, if each of your non-headquarters missions requires Diplomacy, you may download up to two events, then play each of them at cost -3.',
      {
        label: "K'mtar",
        family: 'pendingDiscount',
        playCost: (play, facts) =>
          (facts.missions ?? []).every((m) => m.type === '' || m.type === 'h' || missionRequires(m, 'Diplomacy'))
            ? {
                cost: play.printed,
                reason: 'each non-headquarters mission requires Diplomacy',
                choice: { label: 'Download up to 2 events…', download: 'event', max: 2, discount: 3 },
              }
            : null,
      },
    ),
  ]),
  defineCard('The New Resistance', [
    // "Plays in your core. When you play a Dissident personnel, you may reveal the top card of your deck. If it
    // is a Dissident, you may play him or her at cost -3." (#1763) A play of a Dissident personnel offers a
    // reveal of the top card while the draw deck has one; a revealed Dissident personnel then plays from the
    // draw deck at −3 (`pendingDiscountsOf`), the one play from the draw deck the table charges.
    {
      ...costRule('If it is a Dissident, you may play him or her at cost -3.', {
        family: 'standingRule',
        usesForPlay: (play, facts) =>
          play.type === 'personnel' && (play.keywords ?? []).includes('dissident') && (facts.drawDeckTop ?? []).length > 0
            ? // One offer per play, however many copies are there: the first copy's.
              coreIds('The New Resistance', facts)
                .slice(0, 1)
                .map((id) => ({ id, amount: 0, effect: 'revealTop' as const }))
            : [],
      }),
      rank: 10,
    },
  ]),
  defineCard('William T. Riker Wistful Admiral', [
    selfGain('While this personnel is attempting a space mission, he is attributes +1 and gains Diplomacy and Law.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Diplomacy', 'Law'],
      mission: { missiontype: 's' },
    }),
  ]),
  defineCard('Deanna Troi Major Rakal', [
    selfGain(
      'While this personnel is present with a [Rom] Dissident, she is attributes +1 and gains Intelligence, Leadership and Security.',
      {
        span: 'attemptingMission',
        attrs: { integrity: 1, cunning: 1, strength: 1 },
        skills: ['Intelligence', 'Leadership', 'Security'],
        partner: { anyOf: [{ affiliation: 'romulan', traits: ['dissident'] }], count: 1 },
      },
    ),
  ]),
  // (#2262) Mandatory: the kill is the use's cost, offered when he is a user of the completion's cover (`cover: 'user'`).
  defineCard("Ixtana'Rax Honored Elder", [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses one of his skills to complete a mission, he is killed.',
        'table',
        { kind: 'missionCompleted', cover: 'user' },
        [],
        {
          useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }],
        },
      ),
    ),
  ]),
  defineCard('Strength for Our Struggle', [
    // An interrupt of the hand (#2399): one level of each skill the target has on the table, with no pick.
    usedInAttempt({
      text: 'When your [Maq] personnel is facing a dilemma, he or she gains one of every skill he or she already has until the end of that dilemma.',
      label: 'Gain every skill',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ icons: ['[maq]'] }],
      steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'everySkillItHas' }, until: 'dilemma' }],
    }),
  ]),
  // "Plays in your core." (#2513, part 2 of #2508; the VP row shares the definition) A play of another card with the
  // keyword Temporal, "When you play" (Glossary › playing a card, steps 8–9, p. 18), the played event's keywords; the
  // event's own play does not trigger it. The destroy is the use's cost: "to" separates a cost from its effect (Glossary ›
  // actions, p. 15). The name is by card title only (Glossary › naming cards, p. 18), and the first copy found in the
  // bot's dilemma pile is removed from the game (Glossary › remove from the game, p. 19), then the pile is shuffled. In
  // a bot game only (`dilemmaPileIsBot`): in a game by hand the table's dilemma pile is the player's own.
  // An interrupt played by an order, a response (#2596) or an attempt ability (#2675) gives its `played` event too, in the
  // resolving zone. `temporalInterruptPlayed.test.ts` plays the real Temporal interrupts (#2520).
  defineCard('Ohhhh! Nothing Happened!', [
    triggered(
      { when: 'play.played' },
      triggerRow(
        'When you play another Temporal card, you may destroy this event to name a dilemma. Choose an opponent to take a copy of that dilemma from his or her dilemma pile and remove it from the game. That opponent shuffles and replaces his or her dilemma pile face down.',
        'core',
        {
          kind: 'played',
          where: (event, context) =>
            context.view.dilemmaPileIsBot && event.card.id !== context.source?.id && !!event.traits?.keywords?.includes('temporal'),
        },
        [takeNamedDilemmas({ removeOne: true })],
        { may: true, useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }] },
      ),
    ),
  ]),
  defineCard('Invocation of Kosst Amojan', [
    // "Discard a unique [Baj] personnel from hand to choose one: take two personnel from your discard pile into hand; or
    // download a personnel. Destroy this event." (#2531) The discard before "to" is the cost, the first step (Glossary ›
    // actions, p. 15: "The costs for an action are usually listed before the word 'to'"), refused with no such
    // personnel in hand. The take reveals the two personnel (Glossary › discarding, p. 17) and takes exactly two, or
    // each one there when fewer (Glossary › actions › Effects, p. 15: an effect does as much as it can). The download
    // goes to the hand and shuffles the rest of the deck (Play and Draw Cards › Download, p. 9). The resolve sends the
    // event to the discard pile.
    resolvedAs(
      'Discard a unique [Baj] personnel from hand to choose one: take two personnel from your discard pile into hand; or download a personnel. Destroy this event.',
      [
        discardFromHand(1, false, [{ types: ['personnel'], affiliations: ['bajoran'], unique: true }]),
        chooseOne(
          {
            text: 'take two personnel from your discard pile into hand',
            steps: [fromDiscardToHand(2, 'personnel', [{ types: ['personnel'] }], true)],
          },
          { text: 'download a personnel', steps: [download(1, 'a personnel', [{ types: ['personnel'] }]), shuffle()] },
        ),
      ],
    ),
  ]),
  defineCard('Dark Secrets', [
    // An interrupt of the hand (#2599). The cost removes two cards of the discard pile from the game, the player's pick,
    // set apart there (Glossary › remove from the game, p. 19). "Each of your [Baj] personnel" are those of the
    // attempting group (`involved`): a change until the end of the dilemma reads nowhere else. Only the +1 is modelled:
    // "or +3 if you choose an opponent to choose the two cards" needs the bot to choose them, which it does not (#2443).
    usedInAttempt({
      text: 'When your [Baj] personnel is facing a dilemma, remove two cards in your discard pile from the game to make each of your [Baj] personnel attributes +1 until the end of that dilemma (or +3 if you choose an opponent to choose the two cards you remove from the game instead).',
      label: 'Each [Baj] personnel attributes +1',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ types: ['personnel'], affiliations: ['bajoran'] }],
      cost: [{ kind: 'remove', of: { kind: 'fromDiscardPile', test: [{}], text: 'a card', count: 2 } }],
      steps: [{ kind: 'modify', target: 'involved', changes: PERSONNEL_PLUS(1) }],
    }),
  ]),
  defineCard('Change of Heart', [
    mustCommand('interrupt', 3, '[Rom]'),
    // (#2611) The `selectAgain` step of Let's Try That Again, from the hand and on any dilemma whose roll is kept, so it
    // is taken on the revealed card's own button (`titles/reveal.ts`) before the dilemma's first action, and its use
    // sends the interrupt to the discard pile. The row's condition is the play requirement, which the button reads. "A
    // random selection", singular: a dilemma that makes two random selections rolls both again, as Let's Try That Again
    // does.
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        'When a random selection is made by a dilemma, you may ignore its results and select again.',
        'hand',
        { kind: 'dilemmaRevealed', where: rolled },
        [{ kind: 'selectAgain' }],
        { may: true, condition: mustCommandPersonnel(3, '[Rom]') },
      ),
    ),
  ]),
  defineCard('Shri-tal', [
    // An interrupt (#2637, batch 13b-2 of #2361), offered from the hand when a dilemma kills a [Car] personnel (of the
    // Cardassian affiliation, read from the printed card in the discard pile). Each [Car] personnel killed is a kill of
    // "your [Car] personnel" of its own, so a use names one (`eventSubject`), the player's pick when a
    // dilemma's action killed more. The draw is that personnel's printed cost; a short draw deck draws what it holds.
    // "you may": the offer is optional, as every interrupt response. Only a dilemma Resolve's `kill` is a kill.
    triggered(
      { when: 'killed' },
      triggerRow(
        "When your [Car] personnel is killed by a dilemma, you may draw cards equal to that personnel's cost.",
        'hand',
        { kind: 'killed', byDilemma: true, where: killedPersonnelPasses([{ types: ['personnel'], affiliations: ['cardassian'] }]) },
        [{ kind: 'draw', count: { kind: 'selectedCost', of: { kind: 'eventSubject' } } }],
        { may: true },
      ),
    ),
  ]),
  defineCard('Santos Squad Leader', [
    // (#3017, 13a-2 of #2758) A "While … attempting a mission" action of his own, for the whole attempt. The cost destroys
    // one of the player's events in play (`commanded`), and his attributes rise by that event's printed cost
    // (`discardedCost`, the card the cost named, not the cards placed on it, which go to the discard pile with it), until
    // the end of the attempt. The text sets no limit: each use destroys another event.
    usedInAttempt({
      text: "While this personnel is attempting a mission, you may destroy your event to add that event's cost to this personnel's attributes until the end of that mission attempt.",
      label: "Attributes + an event's cost",
      cost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'] }], text: 'your event' } }],
      steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(1), by: 'discardedCost', until: 'attempt' }],
    }),
  ]),
];
