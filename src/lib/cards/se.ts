// The card definitions of SE, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { isCommanderOf } from '../commander';
import {
  beginCombat,
  beginEngagement,
  bottomFromHand,
  chooseOne,
  destroyEvent,
  destroyThis,
  discardFromHand,
  download,
  downloadCorresponding,
  draw,
  drawPerPick,
  examineReplace,
  exchangePersonnelFromHand,
  equallyFromDiscardToDeckTop,
  fromCompletedMissionToDiscard,
  fromDiscardToDeckTop,
  fromDiscardToHand,
  joinEngagement,
  losePoints,
  removeDamage,
  removeFromDiscardUpTo,
  removeThisFromGame,
  scorePerPick,
  shuffle,
  addToCombatTotal,
} from '../effectSteps';
import {
  attributes,
  hasTrait,
  mustCommandPersonnel,
  others,
  rowAt,
  shipAttributes,
  strengthInCombat,
  toPlay,
  when,
} from '../modifiers/builders';
import { counted, type MoveContext } from '../modifiers/model';
import { crewPersonnel, hasAffiliation, hasSkill, hasWord, isPersonnel, rowIsNamed, rowQuadrant } from '../modifiers/words';
import { commands, personnel, scoreAtLeast, shipWithAboard, viewCardTitleOf, type Condition } from '../tableView';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { ONCE_EACH_TURN, ONE_COPY_EACH_TURN } from '../useLimit';
import { noComplete, scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, ALWAYS, modifier, mustCommand, PLAYED, WHILE, selfGain } from './modifierAbilities';
import { triggerRow } from '../triggers/model';
import { atThatMission, completedWithAboard, onThisCompleted, scoreOnCompletion } from '../triggers/titles/completion';
import { engagementBeganAboard, inCombatInvolving } from '../triggers/titles/combat';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import {
  presentWithPersonnel,
  presentWithSource,
  preventAboutTo,
  stoppableFacingDilemma,
  unstoppedPersonnel,
} from '../triggers/titles/aboutTo';
import { playDownload, titled, titledAtThisMission } from '../playModels/rows';
import { ordered, resolvedAs, whenPlayed } from './effectAbilities';
import { atThisMission } from '../costModels/titles/ownCostPlace';
import { costAction } from './costAbilities';
import { own, withRows } from '../costModels/rows';
import { printedHeadquartersRule } from './placeAbilities';

const quadrant = (c: { row: any }) => rowQuadrant(c.row);

// Lasting Peace's play requirement (#2620): an unstopped [Baj] personnel with the skill Diplomacy.
const LASTING_PEACE_REQUIREMENT: Condition = commands(
  commandedPersonnel({ affiliation: 'bajoran', skill: 'diplomacy' }),
  'a [Baj] Diplomacy personnel',
  {
    text: 'you must command a [Baj] Diplomacy personnel',
  },
);

// Sensor Sweep's play requirement (#2603): an unstopped personnel with the skill Astrometrics.
const SENSOR_SWEEP_REQUIREMENT: Condition = commands(commandedPersonnel({ skill: 'astrometrics' }), 'an Astrometrics personnel', {
  text: 'you must command an Astrometrics personnel',
});

// Quantum Slipstream Drive's play requirement (#2624): a ship of the player's with an Engineer personnel in its crew.
const ENGINEER_SHIP: Condition = shipWithAboard({ skill: 'engineer' }, 'a ship with your Engineer personnel aboard');

// Kevin Uxbridge's play requirement (#2638): the player's score.
const KEVIN_UXBRIDGE_REQUIREMENT = scoreAtLeast(5, { text: 'you must have 5 or more points' });
// Symbol of Devotion's play requirement (#2619): an unstopped Kai, Prylar or Vedek, each a keyword of the card data.
const SYMBOL_OF_DEVOTION_REQUIREMENT: Condition = commands(
  [commandedPersonnel({ keyword: 'kai' }), commandedPersonnel({ keyword: 'prylar' }), commandedPersonnel({ keyword: 'vedek' })],
  'a Kai, Prylar, or Vedek',
  { text: 'you must command a Kai, Prylar, or Vedek' },
);

// The engagement of Point Blank Strike and Precise Attack (#2653), "Begin an engagement involving your ship with your
// Leadership personnel aboard. That ship is Weapons +n. If you win, place this event on an opponent's ship involved.
// Otherwise, destroy this event."
const leadershipEngagement = (weapons: number) =>
  beginEngagement('Leadership personnel', [{ types: ['personnel'], skills: ['leadership'] }], [removeThisFromGame()], {
    weapons,
    byHand: "place this event on an opponent's ship involved",
    otherwise: [destroyThis()],
  });

// Cardassian Outskirts (#2822): "your Hand Weapons", equipment with the keyword.
const HAND_WEAPON = [{ types: ['equipment'], keywords: ['hand weapon'] }];

export const SE: CardDefinition[] = [
  defineCard('Kathryn Janeway Wry Admiral', [
    whenPlayed('When you play this personnel, you may download {How Would You Like a Trip to Romulus?}', {
      ...playDownload('How Would You Like a Trip to Romulus?', titled('How Would You Like a Trip to Romulus?')),
      text: 'You may download How Would You Like a Trip to Romulus?',
    }),
  ]),
  defineCard('Bajoran Phaser Pistol', [
    // (#3066) As Vidiian Harvester's: the [Baj] personnel of its group that a combat in progress involves.
    modifier(
      'While in combat, each of your [Baj] personnel present is Strength +1.',
      WHILE,
      strengthInCombat((p) => hasAffiliation(p, 'bajoran')),
    ),
  ]),
  defineCard('Nel Apgar Temperamental Researcher', [
    // "When you play this personnel, you may draw three cards, then place three cards from hand on the bottom of your
    // deck in any order." (#2785) The place belongs to the "may": a Skip of the draw skips the place too (`stagesOf`).
    whenPlayed(
      'When you play this personnel, you may draw three cards, then place three cards from hand on the bottom of your deck in any order.',
      {
        steps: [draw(3, { may: true }), bottomFromHand(3)],
        text: 'You may draw three cards, then place three cards from hand on the bottom of your deck in any order.',
        // The place is picked in the hand arc, on the prompt (#2463), as Enabran Tain "Retired" Spymaster's discard.
        prompt: 'inPlace',
      },
    ),
  ]),
  defineCard('Vash Treasure Hunter', [
    // (#2874) The place leads a "may" stage and the draw runs with it, so a Skip skips the draw too, as Nel Apgar's. The
    // place takes one card, or none from an empty discard pile, and the draw still runs: "you must perform as much as you
    // can" (Glossary › actions › Effects, p. 15). The draw reads the slot Vash stands at when it runs: a Jean-Luc Picard,
    // any subtitle, there makes it two ("When you name a card, you do so by card title only", Glossary › naming cards,
    // p. 18).
    whenPlayed(
      'When you play this personnel, you may place a card from your discard pile on the bottom of your deck, then draw a card (or, if {Jean-Luc Picard} is at this mission, draw two cards instead).',
      {
        steps: [
          {
            kind: 'place',
            of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: 1, exactly: true },
            to: { kind: 'drawDeckBottom' },
            may: true,
          },
          draw(1, { instead: { count: 2, while: titledAtThisMission('Jean-Luc Picard') } }),
        ],
        text: 'You may place a card from your discard pile on the bottom of your deck, then draw a card (or, if Jean-Luc Picard is at this mission, draw two cards instead).',
      },
    ),
  ]),
  defineCard('Dimensional Shifting', [
    // (#2623) The place of Invasive Transporters (`atOneMission`), of any personnel and equipment, "aboard any ship" of
    // the player's at that mission. The random discard from the hand is the cost, what comes before "to" (Glossary ›
    // actions, p. 15), rolled on the page (`withShuffleOrders`); the interrupt goes to the discard pile.
    ordered({
      text: 'Discard a random card from hand to place any number of your personnel and equipment at one mission aboard any ship at the same mission.',
      cost: [{ kind: 'discard', of: { kind: 'randomFromHand' } }],
      steps: [
        {
          kind: 'place',
          of: { kind: 'atOneMission', test: [{ types: ['personnel'] }, { types: ['equipment'] }], text: 'your personnel and equipment' },
          to: { kind: 'aboardShipThere' },
        },
      ],
    }),
  ]),
  defineCard('Comfort Women', [
    // An interrupt of the hand (#2401), offered for the whole attempt, one offer per Gul or Legate of the attempting
    // group with a skill to gain. "At that mission" is every away team and crew there; the gained skill and the +1 of
    // each Gul and Legate involved last until the end of the attempt.
    usedInAttempt({
      text: 'When your Gul or Legate is attempting a mission, he or she gains one skill from your non-[Car] personnel at that mission. Also, each of your Guls and Legates involved is attributes +1. These effects last until the end of that mission attempt.',
      label: 'Gain a skill, attributes +1',
      source: 'hand',
      who: [{ types: ['personnel'], keywords: ['gul', 'legate'] }],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: { kind: 'skillOfPersonnel', test: [{ types: ['personnel'], notAffiliations: ['cardassian'] }], where: 'atMission' },
        },
        { kind: 'modify', target: 'involved', changes: PERSONNEL_PLUS(1) },
      ],
    }),
  ]),
  defineCard('Bareil Antos Esteemed Vedek', [
    // The "facing a dilemma" part is not modelled.
    modifier(
      'Each of your other [Baj] personnel present is Integrity +1 (or +2 while facing a dilemma).',
      ALWAYS,
      rowAt('group', 'group', {
        integrity: when(({ source, target }) => target.id !== source.id && isPersonnel(target) && hasAffiliation(target, 'bajoran'), 1),
      }),
    ),
  ]),
  defineCard('Shakaar Edon Resistance Leader', [
    // The "+2 while in combat" is not modelled yet: the row does not read the `inCombat` span (#2649).
    modifier(
      'Each of your other [Baj] personnel present is Strength +1 (or +2 while in combat).',
      ALWAYS,
      rowAt('group', 'group', {
        strength: when(({ source, target }) => target.id !== source.id && isPersonnel(target) && hasAffiliation(target, 'bajoran'), 1),
      }),
    ),
  ]),
  defineCard('Kira Nerys Colonel Kira', [
    modifier(
      'While this personnel is present with your [Fed] personnel, each of your other [Baj] personnel present is attributes +1.',
      WHILE,
      rowAt(
        'group',
        'group',
        attributes(
          when(
            (c) =>
              c.target.id !== c.source.id &&
              isPersonnel(c.target) &&
              hasAffiliation(c.target, 'bajoran') &&
              others(c, (p) => hasAffiliation(p, 'federation')) > 0,
            1,
          ),
        ),
      ),
    ),
  ]),
  defineCard('The Reman Mines', [
    modifier(
      'Plays on {Remus}. Each of your [Rom] ships is Range +1 for each Reman you command (limit +3).',
      ALWAYS,
      rowAt('missionCard', 'any', {
        range: counted(
          ({ view, slot, target }) =>
            rowIsNamed(slot?.card?.row, 'Remus') && hasAffiliation(target, 'romulan')
              ? personnel(view, { unstopped: false }).filter((p) => hasWord(p.row?.species, 'reman')).length
              : 0,
          1,
          3,
        ),
      }),
    ),
  ]),
  defineCard('Inspiring Leader', [
    modifier(
      "While you have this ship's Commander aboard, it is Range +2.",
      WHILE,
      rowAt('placedOnShip', 'itsShip', {
        range: ({ target }) =>
          crewPersonnel(target).some((p) => isCommanderOf(String(p.row?.keywords ?? ''), viewCardTitleOf(target))) ? 2 : 0,
      }),
    ),
  ]),
  defineCard('I.K.S. Rotarran Ship of Tears', [
    // Klingon is the species, as `gains.ts` reads it.
    modifier(
      'For each Honor Klingon aboard this ship, it is Weapons +1 (limit +3).',
      ALWAYS,
      rowAt('self', 'self', {
        weapons: counted(
          ({ source }) => crewPersonnel(source).filter((p) => hasSkill(p, 'honor') && hasWord(p.row?.species, 'klingon')).length,
          1,
          3,
        ),
      }),
    ),
  ]),
  defineCard('Keldon Advanced', [
    modifier(
      'While your [Car] Intelligence personnel is aboard this ship, this ship is attributes +2.',
      WHILE,
      rowAt(
        'self',
        'self',
        shipAttributes(({ source }) =>
          crewPersonnel(source).some((p) => hasAffiliation(p, 'cardassian') && hasSkill(p, 'intelligence')) ? 2 : 0,
        ),
      ),
    ),
  ]),
  defineCard("I.K.S. Hegh'ta", [
    modifier(
      'While this ship is at a space mission, it is Weapons +2.',
      WHILE,
      rowAt('self', 'self', { weapons: ({ slot }) => (slot?.type === 's' ? 2 : 0) }),
    ),
  ]),
  defineCard('Mouth of the Wormhole Deep Space 9', [
    printedHeadquartersRule('You may play [DS9] cards, [NA] cards, and equipment at this mission.'),
    modifier(
      'When any player is about to move a ship between this mission and a [GQ] mission, do not add 2 to the span total of those missions.',
      ABOUT_TO_MOVE,
      rowAt('moveMission', 'move', {
        quadrantWaiver: ({ source, from, to }: MoveContext) => quadrant(from.id === source.id ? to : from) === 'g',
      }),
    ),
  ]),
  defineCard('Engineering PADD', [
    modifier(
      'Each of your Engineer personnel present gains Astrometrics.',
      ALWAYS,
      rowAt('group', 'group', { skills: { gain: ['Astrometrics'], who: { skill: 'engineer' } } }),
    ),
  ]),
  defineCard('Science PADD', [
    modifier(
      'Each of your Science personnel present gains Archaeology.',
      ALWAYS,
      rowAt('group', 'group', { skills: { gain: ['Archaeology'], who: { skill: 'science' } } }),
    ),
  ]),
  // The condition "If this personnel is aboard your ship" is shown and not enforced, like every order condition;
  // not aboard a ship, the order removes nothing (#2019).
  defineCard('Geordi La Forge Chief Engineer', [
    {
      clause:
        'Order - If this personnel is aboard your ship, discard a card from hand to remove a Damage card from that ship. You may only do this once each turn.',
      is: 'action',
      opens: { order: true },
      limit: ONCE_EACH_TURN,
      model: {
        concern: 'order',
        row: {
          text: 'If this personnel is aboard your ship, discard a card from hand to remove a Damage card from that ship. You may only do this once each turn.',
          cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
          limit: ONCE_EACH_TURN,
          steps: [removeDamage()],
        },
      },
    },
  ]),
  defineCard('U.S.S. Enterprise-E Federation Envoy', [
    scoreOnCompletion(
      'When you complete a [Fed] planet mission, if this ship is at that mission, score 5 points.',
      'table',
      { mission: { type: 'p', where: (m) => m.icons.includes('[fed]') }, where: atThatMission },
      5,
    ),
  ]),
  defineCard('Li Nalas Legend of Bajor', [
    // "When you play this personnel, you may draw a card." (#2785)
    whenPlayed('When you play this personnel, you may draw a card.', { steps: [draw(1, { may: true })], text: 'You may draw a card.' }),
    // Only a dilemma Resolve's kill is a kill.
    triggered(
      { when: 'killed' },
      // The discard picked in the hand arc, on the prompt (#2463).
      triggerRow(
        'When this personnel is killed, you must discard a card from hand.',
        'self',
        { kind: 'killed', self: true },
        [discardFromHand(1)],
        { prompt: 'inPlace' },
      ),
    ),
  ]),
  // "You cannot complete this mission if …" (#2825): the attempt refuses the completion while the condition holds.
  defineCard('Dorvan V Evacuate Colony', [
    noComplete('Dorvan V', 'You cannot complete this mission if your [Maq] personnel is on this planet.', {
      kind: 'awayTeamAny',
      icon: '[maq]',
    }),
  ]),
  defineCard('Aramis VI Search and Rescue', [
    noComplete('Aramis VI', 'You cannot complete this mission if your [Maq] personnel is on this planet.', {
      kind: 'awayTeamAny',
      icon: '[maq]',
    }),
  ]),
  defineCard('Lapideas System Geological Survey', [
    scoreOnComplete(
      'Lapideas System',
      'When you complete this mission, if your personnel completing it have 2 Acquisition or 2 Geology, score 5 points.',
      {
        kind: 'involvedSkills',
        anyOf: [
          { skill: 'acquisition', count: 2 },
          { skill: 'geology', count: 2 },
        ],
      },
      5,
    ),
  ]),
  defineCard('Opaka Kai of Bajor', [
    // "When you play this personnel (or ship), you may download <a test>."
    whenPlayed(
      'When you play this personnel, you may download a [Baj] personnel.',
      playDownload('a [Baj] personnel', { types: ['personnel'], affiliations: ['bajoran'] }),
    ),
  ]),
  defineCard('Suran Ambitious Commander', [
    whenPlayed(
      'When you play this personnel, you may download a Maneuver card.',
      playDownload('a Maneuver card', { keywords: ['maneuver'] }),
    ),
  ]),
  defineCard('Madred Calculating Captor', [
    whenPlayed(
      'When you play this personnel, you may download a Punishment card.',
      playDownload('a Punishment card', { keywords: ['punishment'] }),
    ),
  ]),
  defineCard('Vetar', [
    whenPlayed('When you play this ship, you may download a Pursuit card.', playDownload('a Pursuit card', { keywords: ['pursuit'] })),
  ]),
  defineCard('Haakona', [
    whenPlayed(
      'When you play this ship, you may download {Engage Cloak} or a Pursuit card.',
      playDownload('Engage Cloak or a Pursuit card', titled('Engage Cloak'), { keywords: ['pursuit'] }),
    ),
  ]),
  defineCard('Gowron Leader of the High Council', [
    whenPlayed(
      'When you play this personnel, you may download an Honor Klingon.',
      playDownload('an Honor Klingon', { species: ['klingon'], skills: ['honor'] }),
    ),
  ]),
  defineCard('Benjamin Sisko Defiant Captain', [
    whenPlayed(
      'When you play this personnel, you may download a [DS9] ship.',
      playDownload('a [DS9] ship', { types: ['ship'], icons: ['[ds9]'] }),
    ),
  ]),
  defineCard('Leyton Chief of Starfleet Operations', [
    whenPlayed(
      'When you play this personnel, you may download an [E] ship.',
      playDownload('an [E] ship', { types: ['ship'], icons: ['[e]'] }),
    ),
  ]),
  defineCard('Furel Resistance Fighter', [
    whenPlayed(
      'When you play this personnel, you may download {Resistance Tactics}.',
      playDownload('Resistance Tactics', titled('Resistance Tactics')),
    ),
  ]),
  defineCard('Lupaza Resistance Fighter', [
    whenPlayed(
      'When you play this personnel, you may download {Just Like Old Times}.',
      playDownload('Just Like Old Times', titled('Just Like Old Times')),
    ),
  ]),
  defineCard('Koroth High Cleric of Boreth', [
    whenPlayed('When you play this personnel, you may download {Kahless}.', playDownload('Kahless', titled('Kahless'))),
  ]),
  defineCard('Kor Dahar Master', [
    whenPlayed(
      'When you play this personnel, you may download {Jadzia Dax}, {Kang}, or {Koloth}.',
      playDownload('Jadzia Dax, Kang, or Koloth', titled('Jadzia Dax', 'Kang', 'Koloth')),
    ),
  ]),
  defineCard('Hiren Romulan Praetor', [
    whenPlayed(
      'When you play this personnel, you may download {Prejudice and Politics}.',
      playDownload('Prejudice and Politics', titled('Prejudice and Politics')),
    ),
  ]),
  defineCard('Rescue Captives', [
    // (#2548) "your opponents' brigs" is the one bot's brig (`botBrig`), which holds only the player's cards, the longest
    // held first; a game by hand has none, so the discard is of no card. The player discards 0 up to as many cards as
    // the brig holds, and as many of its cards go on the player's headquarters mission, the first by default.
    resolvedAs(
      "Discard any number of cards from hand to take an equal number of your personnel from your opponents' brigs and place them on your headquarters mission. Destroy this event.",
      [
        { kind: 'discard', of: { kind: 'fromHand', count: 0, upToSource: { kind: 'botBrig' } } },
        { kind: 'place', of: { kind: 'fromSource', source: { kind: 'botBrig' }, perPick: true }, to: { kind: 'headquarters' } },
      ],
    ),
  ]),
  defineCard('Bajoran Gratitude Festival', [
    mustCommand('event', 3, '[Baj]'),
    // (#2543) Glossary › remove from the game, p. 19: a removed card "is no longer in play" and no card may return
    // it. "Up to four": the player picks 0 to 4 cards of the discard pile, and draws as many (`perPick`), so a
    // pick of none draws none.
    resolvedAs(
      'To play this event, you must command three [Baj] personnel. Remove up to four cards in your discard pile from the game, then draw an equal number of cards. Destroy this event.',
      [removeFromDiscardUpTo(4), drawPerPick()],
    ),
  ]),
  defineCard('Days of Atonement', [
    // The four events below each have a condition of play, which the table does not check (#1745).
    // "To play this event, you must command a [Baj] Anthropology personnel. Discard a card from hand to draw
    // two cards. Destroy this event."
    resolvedAs(
      'To play this event, you must command a [Baj] Anthropology personnel. Discard a card from hand to draw two cards. Destroy this event.',
      [discardFromHand(1), draw(2)],
    ),
  ]),
  defineCard("Order of the Bat'leth", [
    // "To play this event, you must command a [Kli] Honor personnel. Discard a card from hand to draw two
    // cards. Destroy this event."
    resolvedAs(
      'To play this event, you must command a [Kli] Honor personnel. Discard a card from hand to draw two cards. Destroy this event.',
      [discardFromHand(1), draw(2)],
    ),
  ]),
  defineCard('Ari', [
    costAction(
      "When you play this personnel, if you have a Gul or Legate at this mission, this personnel's cost -1.",
      withRows(
        { title: 'Ari', family: 'ownCost' },
        own(({ play, facts }) =>
          atThisMission(play, facts).some((p) => p.keywords.includes('gul') || p.keywords.includes('legate'))
            ? { cost: play.printed - 1, reason: 'a Gul or Legate at this mission' }
            : null,
        ),
      ),
    ),
  ]),
  defineCard('Bajor Gift of the Prophets', [
    printedHeadquartersRule('You may play [Baj] cards, [NA] cards, and equipment at this mission.'),
  ]),
  defineCard('Cardassia Prime Hardscrabble World', [
    printedHeadquartersRule('You may play [Car] cards, [NA] cards, and equipment at this mission.'),
  ]),
  defineCard('Earth Cradle of the Federation', [
    printedHeadquartersRule('You may play [TNG] cards, [E] cards, [NA] cards, and equipment at this mission.'),
  ]),
  defineCard('Earth Home of Starfleet Command', [
    printedHeadquartersRule('You may play [Fed][DS9] cards, [E] cards, [NA] cards, and equipment at this mission.'),
  ]),
  defineCard("Qo'noS Heart of the Empire", [
    printedHeadquartersRule('You may play [Kli] cards, [NA] cards, and equipment at this mission.'),
  ]),
  defineCard('Romulus Seat of Power', [printedHeadquartersRule('You may play [Rom] cards, [NA] cards, and equipment at this mission.')]),
  defineCard('Rom Diagnostic and Repair Technician', [
    selfGain('While this personnel is facing a dilemma, he is attributes +1 and gains Astrometrics, Honor, Physics.', {
      span: 'facingDilemma',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Astrometrics', 'Honor', 'Physics'],
    }),
  ]),
  defineCard('Gilora Rejal Subspace Researcher', [
    selfGain('While this personnel is facing a dilemma, she gains Physics and Science.', {
      span: 'facingDilemma',
      skills: ['Physics', 'Science'],
    }),
  ]),
  defineCard('Data Aspirer', [
    selfGain('While this personnel is facing a dilemma, he is Integrity +2 and gains Honor.', {
      span: 'facingDilemma',
      attrs: { integrity: 2 },
      skills: ['Honor'],
    }),
  ]),
  defineCard('Jadzia Dax Science Officer', [
    selfGain('While this personnel is facing a dilemma, she gains Geology and Physics.', {
      span: 'facingDilemma',
      skills: ['Geology', 'Physics'],
    }),
  ]),
  defineCard('Wesley Crusher Prodigy', [
    selfGain('While this personnel is facing a dilemma, he gains Engineer, Exobiology, Navigation and Science.', {
      span: 'facingDilemma',
      skills: ['Engineer', 'Exobiology', 'Navigation', 'Science'],
    }),
  ]),
  defineCard('William T. Riker Number One', [
    selfGain('While this personnel is facing a dilemma, he gains Anthropology and Security.', {
      span: 'facingDilemma',
      skills: ['Anthropology', 'Security'],
    }),
  ]),
  defineCard('Donatra Compassionate Patriot', [
    selfGain('While this personnel is facing a dilemma, she gains Honor and Security.', {
      span: 'facingDilemma',
      skills: ['Honor', 'Security'],
    }),
  ]),
  defineCard('Escape', [
    // An interrupt (#2083), offered from the hand on a dilemma's pending kill or brig of the attempting personnel. In a
    // bot game the `brig` op places them in the bot's brig, "an opponent's brig". It prevents the whole action, "any
    // number of your personnel", and stops them in its place (`instead`), as Escape's effect, not the dilemma's. "Only
    // the word "prevent" will prevent a dilemma effect from occurring in the first place" (Glossary › instead, p. 17), so
    // the kill counts as not performed. The random card
    // is rolled on the page (`withShuffleOrders`), and the use plays Escape to the discard pile. "All interrupt response
    // actions are optional." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      "When any number of your personnel facing a dilemma are about to be killed or placed in an opponent's brig, discard a random card from hand to prevent that. Those personnel are stopped instead.",
      'hand',
      ['kill', 'brig'],
      () => true,
      [{ kind: 'discard', of: { kind: 'randomFromHand' } }],
      { instead: 'stop' },
    ),
  ]),
  defineCard('Kevin Uxbridge', [
    // (#2638) "To play this interrupt, you must have 5 or more points. Order - Destroy an event. Lose 5 points." The play
    // requirement is a PLAYED row: the rule check warns on a play without it, and the order shows it as its condition.
    // The order is used from the hand, and its use plays the interrupt (Rulebook v4, 2. Execute Orders, p. 10). "Lose 5
    // points" follows the destroy with no "to", so it is an effect, not a cost; with no event in play the destroy has no
    // effect and the points are still lost (Glossary › actions › Effects, p. 15). The AC printing shares the title.
    modifier('To play this interrupt, you must have 5 or more points.', PLAYED, toPlay(KEVIN_UXBRIDGE_REQUIREMENT)),
    ordered({
      text: 'Destroy an event. Lose 5 points.',
      cost: [],
      condition: { kind: 'table', ...KEVIN_UXBRIDGE_REQUIREMENT },
      steps: [destroyEvent(), losePoints(5)],
    }),
  ]),
  defineCard('Alternate Identity', [
    // "Replace" (#2402) is the verb exchange (Glossary › replace, p. 19: "any effects that were about to happen to the
    // original card are transferred to the replacement"), a [Rom] personnel the player commands with a [Rom] personnel
    // of the hand, the replaced one to the discard pile, as The Crossing's. The order is used from the hand, and its
    // use plays the interrupt (Rulebook v4, 2. Execute Orders, p. 10: "This includes playing interrupts").
    ordered({
      text: 'Replace a [Rom] personnel you command with a [Rom] personnel from your hand. Place the personnel you replaced in your discard pile.',
      cost: [],
      steps: [exchangePersonnelFromHand({ affiliation: 'romulan', toDiscard: true })],
    }),
  ]),
  defineCard('The Promise', [
    // An interrupt of the hand (#2398), one offer per [Kli] personnel facing the dilemma, at each moment of the facing as
    // Security Drills is offered: "Interrupts will indicate when they can be used by using the word "when" …" (Play and
    // Draw Cards, p. 8). The copy reads the printed card of the personnel in the discard pile, its skills at their levels
    // and its three attributes added to the target's, until the end of that dilemma (`TimedChange.untilDilemma`).
    usedInAttempt({
      text: 'When your [Kli] personnel is facing a dilemma, he or she gains all skills and attributes on a [Kli] personnel in your discard pile. This effect lasts until the end of that dilemma.',
      label: 'Gain skills and attributes',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ affiliations: ['klingon'] }],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [
              {
                of: { kind: 'discardPile', test: [{ types: ['personnel'], affiliations: ['klingon'] }], text: 'a [Kli] personnel' },
                take: { all: ['skills', 'attributes'] },
              },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('How Would You Like a Trip to Romulus?', [
    // "Choose one: download a Commander that corresponds with your ship; or download a ship that corresponds with your
    // Commander. Destroy this event." (#2537) The Commander keyword "is always followed by a colon and the name of a
    // ship, establishing a corresponding relationship between the personnel and ship" (Glossary › Commander, p. 17),
    // read against the cards the player commands when the stage runs (`corresponds`). With none corresponding, the
    // option offers no card and the player ends the stage. The download goes to the hand and shuffles the rest of the
    // deck (Play and Draw Cards › Download, p. 9). The resolve sends the event to the discard pile.
    resolvedAs(
      'Choose one: download a Commander that corresponds with your ship; or download a ship that corresponds with your Commander. Destroy this event.',
      [
        chooseOne(
          {
            text: 'download a Commander that corresponds with your ship',
            steps: [downloadCorresponding('commanderOfShip', 'a Commander that corresponds with your ship'), shuffle()],
          },
          {
            text: 'download a ship that corresponds with your Commander',
            steps: [downloadCorresponding('shipOfCommander', 'a ship that corresponds with your Commander'), shuffle()],
          },
        ),
      ],
    ),
  ]),
  defineCard('Shady Resources', [
    // An interrupt of the hand (#2598); the FOW reprint shares it by its title. The cost discards any other card of the
    // hand. "One of your other Treachery personnel at this mission": an unstopped one of any away team or crew there
    // (`atMission`), never the target, its skills as the table reads them, until the end of that dilemma.
    usedInAttempt({
      text: 'When your personnel is facing a dilemma, discard a card from hand to make him or her gain all skills on one of your other Treachery personnel at this mission. This effect lasts until the end of that dilemma.',
      label: 'Gain skills',
      window: 'facingDilemma',
      source: 'hand',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [
              {
                of: { kind: 'atMission', test: [{ skills: ['treachery'] }], text: 'one of your other Treachery personnel at this mission' },
                take: { all: ['skills'] },
              },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('Mission Briefing', [
    // An interrupt of the hand (#2598); the FOW reprint shares it by its title. The source is a stopped [Fed] personnel
    // at the attempted mission (`atMission` with `stopped`), never an unstopped one. The card names it, though "You
    // cannot use the game text, attributes, icons, or any other characteristic of any of your personnel or ships that
    // are stopped" (Glossary › stopped, p. 19): the card's own words decide which personnel it reads.
    usedInAttempt({
      text: 'When your [Fed] personnel is facing a dilemma, discard a card from hand to make him or her gain all skills on one of your stopped [Fed] personnel at the same mission. This effect lasts until the end of that dilemma.',
      label: 'Gain skills',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ affiliations: ['federation'] }],
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [
              {
                of: {
                  kind: 'atMission',
                  test: [{ affiliations: ['federation'] }],
                  text: 'one of your stopped [Fed] personnel at the same mission',
                  stopped: true,
                },
                take: { all: ['skills'] },
              },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('Protection of the Tal Shiar', [
    // An interrupt of the hand (#2598), with no cost. Attributes +1 and the copy go to the same personnel, until the end
    // of that dilemma; offered only while a [Rom] Intelligence personnel at the mission gives a value (`gainPickable`).
    usedInAttempt({
      text: 'When your non-Intelligence [Rom] personnel is facing a dilemma, he or she is attributes +1 and gains all skills on one of your [Rom] Intelligence personnel at this mission. This effect lasts until the end of that dilemma.',
      label: 'Attributes +1 and skills',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ affiliations: ['romulan'], notSkills: ['intelligence'] }],
      steps: [
        { kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(1) },
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [
              {
                of: {
                  kind: 'atMission',
                  test: [{ affiliations: ['romulan'], skills: ['intelligence'] }],
                  text: 'one of your [Rom] Intelligence personnel at this mission',
                },
                take: { all: ['skills'] },
              },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('Ties of Blood and Water', [
    // An interrupt of the hand (#2598), The Promise's shape: the skills of a [Baj] personnel in the discard pile, read on
    // its printed card, until the end of that dilemma.
    usedInAttempt({
      text: 'When your [Baj] personnel is facing a dilemma, he or she gains all skills on a [Baj] personnel in your discard pile. This effect lasts until the end of that dilemma.',
      label: 'Gain skills',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ affiliations: ['bajoran'] }],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [
              {
                of: { kind: 'discardPile', test: [{ types: ['personnel'], affiliations: ['bajoran'] }], text: 'a [Baj] personnel' },
                take: { all: ['skills'] },
              },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('Just Like Old Times', [
    // "Plays in your core." The verb begin combat (#2649, Rulebook › Other Important Rules › Combat, pp. 13–14): the cost
    // destroys this event; the player picks a group with a Bajoran Resistance personnel at a non-headquarters mission,
    // enters the opponent's total, and on a win scores 15 points, no "may". Every involved personnel is then stopped.
    ordered({
      text: 'Destroy this event to begin combat involving your Bajoran Resistance personnel. If you win, score 15 points.',
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [
        beginCombat(
          'Bajoran Resistance personnel',
          [{ types: ['personnel'], keywords: ['bajoran resistance'] }],
          [{ kind: 'score', points: 15 }],
        ),
      ],
    }),
  ]),
  // Brutal Struggle and Let Honor Guide You (#2676): the verb begin combat, as Just Like Old Times. "If you win, randomly
  // kill an opponent's personnel involved": the opponent's personnel are not on the table (#2242), so on a win the log
  // and the panel tell the player to kill one by hand. Every involved personnel is then stopped (Combat, p. 14).
  defineCard('Brutal Struggle', [
    // "Plays in your core."
    ordered({
      text: "Destroy this event to begin combat involving your Leadership personnel. If you win, randomly kill an opponent's personnel involved.",
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [
        beginCombat('Leadership personnel', [{ types: ['personnel'], skills: ['leadership'] }], [], {
          byHand: "randomly kill an opponent's personnel involved",
        }),
      ],
    }),
  ]),
  defineCard('Let Honor Guide You', [
    // "Plays in your core."
    ordered({
      text: "Destroy this event to begin combat involving your [Kli] Honor personnel. If you win, randomly kill an opponent's personnel involved.",
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [
        beginCombat('[Kli] Honor personnel', [{ types: ['personnel'], affiliations: ['klingon'], keywords: ['honor'] }], [], {
          byHand: "randomly kill an opponent's personnel involved",
        }),
      ],
    }),
  ]),
  // BaH! (#2650): the verb begin combat as an engagement between ships (Other Important Rules › Engagements, p. 14). The
  // player picks a staffed [Kli] ship at a mission that is not a headquarters mission; "That ship is Weapons +1" holds
  // from the begin until the end, and the total is the Weapons of the ships involved against the opponent's Shields,
  // which the player enters. Every involved ship and personnel is then stopped.
  defineCard('BaH!', [
    // "Plays in your core."
    ordered({
      text: 'Destroy this event to begin an engagement involving your [Kli] ship. That ship is Weapons +1. If you win, score 10 points.',
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [
        beginEngagement('[Kli] ship', [{ types: ['ship'], affiliations: ['klingon'] }], [{ kind: 'score', points: 10 }], { weapons: 1 }),
      ],
    }),
  ]),
  // Render Assistance (#2726): an interrupt of the hand at the begin of an engagement (Other Important Rules ›
  // Engagements, p. 14), the verb join. Every ship involved is the player's. The player picks the ship among the staffed
  // ships at that mission not involved yet: "Only staffed ships may join an engagement." With none it is not offered.
  defineCard('Render Assistance', [
    triggered(
      { when: 'engagement.begins' },
      triggerRow(
        'When an engagement involving your ship begins, another one of your ships at that mission joins the engagement.',
        'hand',
        { kind: 'engagementBegan' },
        [joinEngagement('another')],
        { may: true },
      ),
    ),
  ]),
  // Kurn Squadron Commander (#2726): the same verb join, on the ship he is aboard, at the mission of the engagement.
  defineCard('Kurn Squadron Commander', [
    triggered(
      { when: 'engagement.begins' },
      triggerRow(
        'When an engagement involving your [Kli] ship begins at this mission, if this personnel is aboard a ship, that ship may join that engagement.',
        'table',
        { kind: 'engagementBegan', where: engagementBeganAboard([{ types: ['ship'], affiliations: ['klingon'] }]) },
        [joinEngagement('aboard')],
        { may: true },
      ),
    ),
  ]),
  // Point Blank Strike and Precise Attack (#2653): an engagement, as BaH!'s, of a staffed ship with an unstopped
  // Leadership personnel aboard, as We Will Not Surrender's; the event stays in the core, since the order has no cost.
  // "If you win, place this event on an opponent's ship involved": the opponent's ships are not on the table (#2242), so
  // on a win the event leaves the game for the player, and the log and the panel tell the player to place it by hand.
  // "Otherwise, destroy this event": a loss or a tie ("If the totals are tied, there is no winner.", Other Important
  // Rules › Engagements, p. 14) sends it to the discard pile. Every involved ship and personnel is then stopped. The
  // Damage row applies while the event is placed on a ship, as Exceed Engine Output's.
  defineCard('Point Blank Strike', [
    // "Plays in your core."
    ordered({
      text: "Begin an engagement involving your ship with your Leadership personnel aboard. That ship is Weapons +4. If you win, place this event on an opponent's ship involved. Otherwise, destroy this event.",
      cost: [],
      steps: [leadershipEngagement(4)],
    }),
    modifier('Damage - This ship is Weapons -2.', ALWAYS, rowAt('placedOnShip', 'itsShip', { weapons: -2 })),
  ]),
  defineCard('Precise Attack', [
    // "Plays in your core."
    ordered({
      text: "Begin an engagement involving your ship with your Leadership personnel aboard. That ship is Weapons +2. If you win, place this event on an opponent's ship involved. Otherwise, destroy this event.",
      cost: [],
      steps: [leadershipEngagement(2)],
    }),
    modifier('Damage - This ship is Range -2.', ALWAYS, rowAt('placedOnShip', 'itsShip', { range: -2 })),
  ]),
  defineCard('Sensor Sweep', [
    // The play requirement (#2603): the rule check warns on a play without it, and the order shows it as its condition.
    modifier('To play this interrupt, you must command an Astrometrics personnel.', PLAYED, toPlay(SENSOR_SWEEP_REQUIREMENT)),
    // An interrupt's order (#2603), as Coordinated Attack's: its use plays it, then the download into the hand and its
    // shuffle (Play and Draw Cards › Important Game Terms, p. 9).
    ordered({
      text: 'Download a Pursuit card.',
      cost: [],
      condition: { kind: 'table', ...SENSOR_SWEEP_REQUIREMENT },
      steps: [download(1, 'a Pursuit card', [{ keywords: ['pursuit'] }]), shuffle()],
    }),
  ]),
  defineCard('Quantum Slipstream Drive', [
    // The play requirement (#2624): the rule check warns on a play without it, and the order shows it as its condition.
    modifier('To play this interrupt, you must command a ship with your Engineer personnel aboard.', PLAYED, toPlay(ENGINEER_SHIP)),
    // An interrupt's order, used from the hand, which plays it (Execute Orders, p. 10). "That ship" is the ship of the
    // play requirement: the player picks one of their ships with an Engineer aboard. Range +4 until `nextTurn`, as Full
    // Throttle's (Execute Orders › Move a Ship, p. 10).
    ordered({
      text: 'That ship is Range +4 until the end of this turn.',
      cost: [],
      condition: { kind: 'table', ...ENGINEER_SHIP },
      steps: [
        {
          kind: 'modify',
          of: { kind: 'yourShip', crewTest: [{ types: ['personnel'], skills: ['engineer'] }], text: 'your ship with your Engineer aboard' },
          changes: { range: 4 },
          text: 'that ship is Range +4 until the end of this turn',
        },
      ],
    }),
  ]),
  defineCard('Symbol of Devotion', [
    // "To play this interrupt, you must command a Kai, Prylar, or Vedek. Order - Download a [Baj] personnel, then place
    // the Kai, Prylar, or Vedek you command on the bottom of your deck." (#2619)
    modifier('To play this interrupt, you must command a Kai, Prylar, or Vedek.', PLAYED, toPlay(SYMBOL_OF_DEVOTION_REQUIREMENT)),
    // The download into the hand and its shuffle, then the place of one Kai, Prylar or Vedek the player commands, their
    // pick, from play to the very bottom of the deck. A stopped one counts: "When your card is stopped, you do not "lose
    // command" of that card" (Glossary › stopped, p. 19). With none, the place has no effect.
    ordered({
      text: 'Download a [Baj] personnel, then place the Kai, Prylar, or Vedek you command on the bottom of your deck.',
      cost: [],
      condition: { kind: 'table', ...SYMBOL_OF_DEVOTION_REQUIREMENT },
      steps: [
        download(1, 'a [Baj] personnel', [{ types: ['personnel'], affiliations: ['bajoran'] }]),
        shuffle(),
        {
          kind: 'place',
          of: {
            kind: 'pickedFromSource',
            source: { kind: 'commandedPersonnel' },
            upTo: 1,
            exactly: true,
            test: [{ types: ['personnel'], keywords: ['kai', 'prylar', 'vedek'] }],
            testText: 'the Kai, Prylar, or Vedek',
          },
          to: { kind: 'drawDeckBottom' },
        },
      ],
    }),
  ]),
  defineCard('Souls of the Dead', [
    // The play requirement (#2604): the rule check warns on a play without it, and the order shows it as its condition.
    modifier('To play this interrupt, you must command three [Baj] personnel.', PLAYED, toPlay(mustCommandPersonnel(3, '[Baj]'))),
    // An interrupt's order (#2604), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This
    // includes playing interrupts"). The verb place, one card of the discard pile to the top of the draw deck, no shuffle.
    ordered({
      text: 'Place a card from your discard pile on top of your deck.',
      cost: [],
      condition: { kind: 'table', ...mustCommandPersonnel(3, '[Baj]') },
      steps: [fromDiscardToDeckTop()],
    }),
  ]),
  defineCard('Empathic Touch', [
    // An interrupt (#2617, part 12b of #2361), offered from the hand on a dilemma's pending kill of an unstopped personnel
    // with another unstopped Telepathy personnel in his away team or crew (`presentWithPersonnel`). The only "about to be killed" the table
    // emits is a dilemma's pending kill (`aboutToEventOf`): on the solo table nothing else kills the player's personnel
    // through a pending action, so the row listens to that one only.
    // "stop both personnel to prevent that" is the cost: the Telepathy personnel present with the one the player names
    // (`presentWithSubject`), then that personnel (`instead: 'stop'` with `insteadIsCost`, as Borg Nanoprobes').
    // "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
    // interrupt response actions are optional." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When your personnel is about to be killed, if your Telepathy personnel is present, stop both personnel to prevent that.',
      'hand',
      ['kill'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && presentWithPersonnel(view, p.id, (m) => hasSkill(m, 'telepathy'));
        }),
      [
        {
          kind: 'stop',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], skills: ['telepathy'] }],
            text: 'your Telepathy personnel present',
            presentWithSubject: true,
          },
        },
      ],
      { preventsOne: true, instead: 'stop', insteadIsCost: true },
    ),
  ]),
  defineCard('Twist of Fate', [
    // An interrupt (#2617, part 12b of #2361), offered from the hand on a dilemma's pending kill of an unstopped [Rom]
    // personnel with another unstopped personnel in his away team or crew. The only "about to be killed" the table
    // emits is a dilemma's pending kill (`aboutToEventOf`): on the solo table nothing else kills the player's personnel
    // through a pending action, so the row listens to that one only.
    // It has no cost. The use prevents that one personnel's kill (`preventsOne`) and kills another personnel present with
    // him at random in its place (`instead: 'killRandomPresent'`), the card's kill and not the dilemma's, rolled on the
    // page (`withShuffleOrders`). "Only the word "prevent" will prevent a
    // dilemma effect from occurring in the first place" (Glossary › instead, p. 17).
    // "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
    // interrupt response actions are optional." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When your [Rom] personnel is about to be killed, randomly select another of your personnel present to be killed instead.',
      'hand',
      ['kill'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasAffiliation(p, 'romulan') && presentWithPersonnel(view, p.id, () => true);
        }),
      [],
      { preventsOne: true, instead: 'killRandomPresent' },
    ),
  ]),
  defineCard('Lasting Peace', [
    // The play requirement (#2620): the rule check warns on a play without it, and the order shows it as its condition.
    modifier('To play this interrupt, you must command a [Baj] Diplomacy personnel.', PLAYED, toPlay(LASTING_PEACE_REQUIREMENT)),
    // An interrupt's order (#2620), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This
    // includes playing interrupts"). The verb place, any number of personnel of the discard pile, as many [Baj] as not, on
    // top of the draw deck in the order picked, no shuffle. "An equal number" may be none of each.
    ordered({
      text: 'Place an equal number of [Baj] personnel and non-[Baj] personnel from your discard pile on top of your deck in any order.',
      cost: [],
      condition: { kind: 'table', ...LASTING_PEACE_REQUIREMENT },
      steps: [
        equallyFromDiscardToDeckTop(
          'an equal number of [Baj] personnel and non-[Baj] personnel',
          [{ types: ['personnel'] }],
          [{ affiliations: ['bajoran'] }],
        ),
      ],
    }),
  ]),
  defineCard('Torture', [
    // An interrupt's order (#2605), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). "Your
    // captive" is a personnel in the player's brig (Other Important Rules › Brig and Captives, p. 14), any personnel
    // there, as Face Off's cost reads it. The player picks one; each unstopped personnel the player commands with the skill
    // Intelligence gains its printed skills, each at its level, until `nextTurn`, the end of the
    // player's turn on this table. With no captive it gains none. "Only one copy … each turn" is a limit of every copy.
    ordered(
      {
        text: "Choose one of your captives. Each of your Intelligence personnel gains that captive's skills until the end of your turn.",
        cost: [],
        limit: ONE_COPY_EACH_TURN,
        steps: [
          {
            kind: 'modify',
            of: { kind: 'commandedPersonnel', test: [{ types: ['personnel'], skills: ['intelligence'] }] },
            changes: {},
            gainsSkillsOf: { source: { kind: 'brig' }, text: 'one of your captives' },
            text: "each of your Intelligence personnel gains that captive's skills until the end of your turn",
          },
        ],
      },
      "You may play only one copy of this interrupt each turn. Order - Choose one of your captives. Each of your Intelligence personnel gains that captive's skills until the end of your turn.",
    ),
  ]),
  defineCard('Condition Captive', [
    // An interrupt's order (#2605), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). "Your
    // captive" is any personnel in the player's brig (Other Important Rules › Brig and Captives, p. 14), as for Ambitious
    // Intellect's place, which this shares. "You now command that personnel" (`takesCommand`): a captive the bot owns
    // is the player's to command once placed. With no captive or no headquarters the place has no effect (Glossary ›
    // actions › Effects, p. 15).
    ordered({
      text: 'Place your captive on your headquarters mission. You now command that personnel.',
      cost: [],
      steps: [
        {
          kind: 'place',
          of: { kind: 'pickedFromSource', source: { kind: 'brig' }, upTo: 1, test: [{ types: ['personnel'] }], testText: 'your captive' },
          to: { kind: 'headquarters' },
          takesCommand: true,
        },
      ],
    }),
  ]),
  defineCard('Julian Bashir "Frontier" Physician', [
    // A prevent of the table (#2851), offered on a dilemma's pending kill of an unstopped personnel present with him
    // (`presentWithSource`), not his own ("your other personnel"), for that one personnel (`preventsOne`). The only
    // "about to be killed" the table emits is a dilemma's pending kill, so the row listens to that one. The cost stops
    // him and discards a card from hand; while he cannot be stopped, it cannot be paid (Glossary › actions › Effects,
    // p. 15). The SS printing shares the title, and the row.
    preventAboutTo(
      'When your other personnel present is about to be killed, you may stop this personnel and discard a card from hand to prevent that.',
      'table',
      ['kill'],
      (event, { view, source }) =>
        stoppableFacingDilemma(view, source?.id) &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && p.id !== source?.id && presentWithSource(view, source, p.id);
        }),
      [
        { kind: 'stop', of: { kind: 'thisCard' } },
        { kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } },
      ],
      { preventsOne: true },
    ),
  ]),
  defineCard("Ranjen Koral Student of B'hala", [
    // (#2903) The take shows the card: "Whenever you take a card from your discard pile, you must reveal that card to all
    // players" (Glossary › discarding, p. 17). "You may": the take has a Skip, which takes nothing.
    whenPlayed('When you play this personnel, you may take a card from your discard pile into hand.', {
      steps: [{ ...fromDiscardToHand(1, 'card', [{}]), may: true }],
      text: 'You may take a card from your discard pile into hand.',
    }),
  ]),
  defineCard("Nu'Daq Tenacious Rival", [
    // (#2903) The discard before "to" is the cost (Glossary › actions, p. 15), a "may" step with the take after it, as
    // Pemberton's: a Skip of the discard takes nothing. The discarded card is in the discard pile when the take runs, so
    // it may be the card taken, as A Long Road's. The take shows the card (Glossary › discarding, p. 17).
    whenPlayed('When you play this personnel, you may discard a card from hand to take a card from your discard pile into hand.', {
      steps: [discardFromHand(1, true), fromDiscardToHand(1, 'card', [{}])],
      text: 'You may discard a card from hand to take a card from your discard pile into hand.',
    }),
  ]),
  defineCard('Ocett Dogged Rival', [
    // (#2910) The discard before "to" is the cost (Glossary › actions, p. 15), a "may" step with the place after it, as
    // Broca's: paid in full or refused, so with an empty deck the stage is refused, and a Skip places nothing. "Any other
    // card": the place never offers the card the cost discarded (`otherThanCostDiscarded`).
    whenPlayed(
      'When you play this personnel, you may discard the top card of your deck to place any other card from your discard pile on top of your deck.',
      {
        steps: [
          { kind: 'discard', of: { kind: 'drawDeckTop', count: 1, cost: true }, may: true },
          {
            kind: 'place',
            of: {
              kind: 'pickedFromSource',
              source: { kind: 'discardPile' },
              upTo: 1,
              exactly: true,
              otherThanCostDiscarded: true,
              testText: 'any other card',
            },
            to: { kind: 'drawDeckTop' },
          },
        ],
        text: 'You may discard the top card of your deck to place any other card from your discard pile on top of your deck.',
      },
    ),
  ]),
  defineCard("The Viceroy Shinzon's Protector", [
    // (#2956, 8a-1 of #2767) "When you play" is step 8 of Glossary › playing a card (p. 18), the `played` event. "At this
    // mission" is the play's mission slot, his own (`sourceSlot`), on the planet or aboard a ship there. "{Shinzon}" is
    // the card title (Glossary › naming cards, p. 18); "another Reman" is a Reman, the species or the keyword, that is
    // not the Viceroy himself. The examine puts the card back on the top or the bottom (Glossary › examine, p. 17).
    triggered(
      { when: 'play.played' },
      triggerRow(
        'When you play {Shinzon} or another Reman at this mission, you may examine the top card of your deck, then place it on the top or bottom of your deck.',
        'table',
        {
          kind: 'played',
          where: (event, { view, source, sourceSlot }) => {
            const played = personnel(view, { unstopped: false }).find((p) => p.id === event.card.id);
            return (
              !!played &&
              sourceSlot !== undefined &&
              event.missionIndex === sourceSlot.index &&
              played.id !== source?.id &&
              (viewCardTitleOf(played).toLowerCase() === 'shinzon' || hasTrait(played, 'reman'))
            );
          },
        },
        [examineReplace(1, 'topOrBottom')],
        { may: true },
      ),
    ),
  ]),
  defineCard('Elim Garak Agent of the Obsidian Order', [
    // (#3016) Gannet Brooks Undercover Operative's row, with a personnel of any affiliation: offered for the whole attempt
    // (Glossary › attempting missions, p. 16), the discard the cost (Glossary › actions, p. 15), and the gain one skill
    // of the discarded card's printed card, picked once the cost is paid (`deferredGain`).
    usedInAttempt({
      text: "While this personnel is attempting a mission, you may discard a personnel from hand to give him one of the discarded personnel's skills until the end of that mission attempt.",
      label: 'Gain a skill',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'] }], text: 'a personnel' } }],
      steps: [
        {
          kind: 'gain',
          target: 'self',
          of: { kind: 'copy', from: [{ of: { kind: 'costCard', text: 'the discarded personnel' }, take: { one: 'skill' } }] },
          until: 'attempt',
        },
      ],
    }),
  ]),
  defineCard('Marouk Sovereign of Acamar', [
    // (#2837) "He" is the Gatherer: each Gatherer of the card data has the keyword Thief, and Marouk, who prints none, is
    // no Gatherer. So she gives each Gatherer at her mission, in the away team or aboard a ship there, Geology, and takes
    // Thief from him, while she is unstopped.
    modifier(
      'While a Gatherer is at this mission, he gains Geology and loses Thief.',
      WHILE,
      rowAt('commanded', 'atMission', {
        skills: { gain: ['Geology'], who: { keyword: 'gatherer' } },
        keywords: { who: { keyword: 'gatherer' }, lose: ['thief'] },
      }),
    ),
  ]),
  defineCard('Robin Lefler Mission Specialist', [
    // (#3056) The verb beam (`orDown`): any number of the player's stopped personnel at her mission, she among them once
    // her cost stopped her, aboard a ship there, from the away team or another ship, or down to the mission from the
    // ships when it is a planet or headquarters mission (2. Execute Orders › Order – Beam Personnel, p. 10). The
    // personnel stay stopped. Then one card of the top of the deck to the discard pile for each one beamed, as many as
    // the deck holds (`perPick`).
    ordered({
      text: 'Stop this personnel to beam any number of your stopped personnel at this mission. Discard a card from the top of your deck for each personnel beamed this way.',
      cost: [{ kind: 'stop', of: { kind: 'thisCard' } }],
      steps: [
        {
          kind: 'place',
          of: { kind: 'atOneMission', test: [{ types: ['personnel'] }], text: 'your stopped personnel', here: true, stopped: true },
          to: { kind: 'aboardShipThere', orDown: true },
        },
        { kind: 'discard', of: { kind: 'drawDeckTop', count: { kind: 'perPick' } } },
      ],
    }),
  ]),
  defineCard('Cardassian Outskirts Kressari Rendezvous', [
    // (#2822) 0 to 3 of the equipment aboard the ship whose crew completed it, then 5 points for each. "Place" is no
    // discard and no destroy. Offered only with a Hand Weapon aboard that ship.
    onThisCompleted(
      "When you complete this mission, you may place up to three of your Hand Weapons aboard the completing ship in their owners' discard piles. Score 5 points for each.",
      [fromCompletedMissionToDiscard(3, 'up to three Hand Weapons', HAND_WEAPON, { aboardCompletingShip: true }), scorePerPick(5)],
      { may: true, where: completedWithAboard(HAND_WEAPON) },
    ),
  ]),
  // I.K.S. Lukara (#3067): a "may" row of the ship on the table, on the span `inCombat`, as Vision of Violence's, while a
  // combat a card's text began involves a [Kli] personnel of the player's at the mission whose ship row holds this ship
  // (Other Important Rules › Combat, pp. 13–14). The use adds this ship's Weapons as the table reads them to the total of
  // that combat, once each combat (`inCombatTriggersOf`). An engagement is not a combat: "Total the Weapons of all your
  // ships involved" (p. 14) counts the ship there already.
  defineCard('I.K.S. Lukara', [
    triggered(
      { while: 'personnelInCombat', during: 'inCombat' },
      triggerRow(
        "While your [Kli] personnel at this mission is in combat, you may add this ship's Weapons to your total Strength.",
        'table',
        {
          kind: 'inCombat',
          where: (event, context) =>
            (context.view.missions[event.missionIndex]?.ships ?? []).some((s) => s.id === context.source?.id) &&
            inCombatInvolving([{ types: ['personnel'], affiliations: ['klingon'] }])(event, context),
        },
        [addToCombatTotal('strength', { own: 'weapons' }, "add this ship's Weapons to your total Strength")],
        { may: true },
      ),
    ),
  ]),
];
