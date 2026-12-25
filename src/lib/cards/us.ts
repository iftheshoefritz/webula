// The card definitions of US, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, toPlay } from '../modifiers/builders';
import {
  allConditions,
  commands,
  commandsNone,
  hasCaptive,
  holdsInHand,
  personnel,
  shipWithAboard,
  thisMissionShowsFront,
} from '../tableView';
import {
  changeDraw,
  changeSpend,
  chooseOne,
  download,
  downloadTakes,
  draw,
  fromDiscardToDeckBottom,
  fromDiscardToHand,
  losePoints,
  score,
  shuffle,
} from '../effectSteps';
import type { Cost } from '../costSteps';
import { triggerRow } from '../triggers/model';
import { onThisCompleted } from '../triggers/titles/completion';
import { triggered, usedInAttempt } from './actionAbilities';
import { titled } from '../playModels/rows';
import { ATTEMPT_BEGINS, missionAbility, WHILE_COST } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { reportsToRule } from './placeAbilities';
import { modifier, ON_PLACE, PLAYED } from './modifierAbilities';
import { ordered, resolvedAs, unmodelledOrder, whenPlayed } from './effectAbilities';
import { costAction, costRule } from './costAbilities';
import { ONCE_EACH_TURN } from '../useLimit';
import { commandingTitled, commandingTitledAt, commandsTitled } from '../costModels/titles/namedGroup';
import { withRows } from '../costModels/rows';

// The `{…}` references of the Khan clauses below.
const KHAN = 'Khan Noonien Singh';
const CETI_ALPHA_V = 'Ceti Alpha V';

// Signs of Sentience (#2402): "stop your Android and your non-Android present together".
const SENTIENCE_COST: Cost = [
  { kind: 'stop', of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], species: ['android'] }], text: 'your Android' } },
  { kind: 'stop', of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], notSpecies: ['android'] }], text: 'your non-Android' } },
];

// Waken Superior Sleeper (#2537): "a [Pa] Genetically Enhanced personnel".
const GENETICALLY_ENHANCED = [{ types: ['personnel'], allIcons: ['[pa]'], keywords: ['genetically enhanced'] }];

// Ambitious Intellect (#2637): "discard a Genetically Enhanced personnel from hand", the cost of each of its abilities.
const GENETICALLY_ENHANCED_PERSONNEL = [{ types: ['personnel'], keywords: ['genetically enhanced'] }];
const AMBITIOUS_INTELLECT_COST: Cost = [
  {
    kind: 'discard',
    of: { kind: 'fromHand', count: 1, test: GENETICALLY_ENHANCED_PERSONNEL, text: 'a Genetically Enhanced personnel' },
  },
];
const DELETED_SUBROUTINES =
  'When your Hologram is facing a dilemma, discard a card from hand to choose one: you may meet Integrity requirements of that dilemma with Cunning; or name a skill that Hologram has to make that Hologram and each Hologram present lose that skill until the end of the dilemma.';
const DELETED_SUBROUTINES_COST: Cost = [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }];

// Left with No Choice (#2618): "kill your non-[Voy] personnel aboard your {U.S.S. Equinox}", the cost of each of its
// abilities, the player's pick of one.
const NON_VOY_ABOARD_EQUINOX = 'your non-[Voy] personnel aboard your {U.S.S. Equinox}';
const EQUINOX_KILL: Cost = [
  {
    kind: 'kill',
    of: {
      kind: 'yourPersonnelAboard',
      shipTitled: 'U.S.S. Equinox',
      test: [{ types: ['personnel'], notIcons: ['[voy]'] }],
      text: NON_VOY_ABOARD_EQUINOX,
    },
  },
];

// Left with No Choice (#2618): "a [Voy] Treachery personnel"; Treachery is a skill of the card data.
const VOY_TREACHERY = [{ types: ['personnel'], icons: ['[voy]'], skills: ['treachery'] }];

export const US: CardDefinition[] = [
  defineCard('To Rule in Hell', [
    modifier(
      'To play this event, you cannot command a headquarters mission.',
      PLAYED,
      toPlay(commandsNone({ of: 'missions', headquarters: true } as const, { text: 'you cannot command a headquarters mission' })),
    ),
    // (#2959) Read where a place goes to "your headquarters mission" (`headquartersDestinationsOf`): the player may pick
    // the mission this event is placed on, beside any headquarters. The event "Plays on your {Ceti Alpha V}" and its
    // player commands no headquarters, so this is the one destination of such a place.
    modifier(
      'When a card instructs you to place a personnel on your headquarters mission, that personnel may be placed at this mission.',
      ON_PLACE,
      rowAt('missionCard', 'any', { hqPlacement: { types: ['personnel'], here: true, text: 'this mission' } }),
    ),
    // The deck builder's `reportsto:` value for a deck with no headquarters (#2107). The event "Plays on your {Ceti
    // Alpha V}", so "this mission" is Ceti Alpha V.
    reportsToRule('You may play [NA] Genetically Enhanced personnel and equipment at this mission.', {
      name: 'Ceti Alpha V Khan',
      label: 'Ceti Alpha V (Khan)',
      at: CETI_ALPHA_V,
    }),
  ]),
  // The MAH copy shares this definition, by its card title. "When you complete this mission, flip it over.": the
  // back's clauses, after the " - ", are not modelled.
  defineCard('Ceti Alpha V Forge Settlement', [
    // The discard is the use's cost: with an empty hand there is no offer. The download goes to the hand ("Download:
    // … place it in your hand, and shuffle the remaining cards in your deck.", Play and Draw Cards › Important Game
    // Terms, p. 9), and the player plays To Rule in Hell on Ceti Alpha V from there.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your turn, you may discard a card from hand to download To Rule in Hell.',
        'mission',
        { kind: 'turnStarted' },
        [download(1, '{To Rule in Hell}', [titled('To Rule in Hell')]), shuffle()],
        {
          may: true,
          useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
          condition: thisMissionShowsFront(),
        },
      ),
    ),
  ]),
  defineCard('Rigel X Locate Mysterious Contact', [
    missionAbility(
      'Rigel X',
      'When six or more personnel begin a mission attempt here, you may draw two cards. If you do, your opponent may draw one extra dilemma and spend one extra in total cost on dilemmas.',
      ATTEMPT_BEGINS,
      {
        trigger: 'onAttemptStart',
        condition: { kind: 'attempting', query: { min: 6 } },
        change: { steps: [draw(2), changeDraw(1), changeSpend(1)], offer: { key: 'rigel-x', label: 'Draw 2 cards' } },
      },
    ),
  ]),
  defineCard('Sobi Felicium Dealer', [
    // "… You may take one card into hand for each different Commodity in your core, then place the remaining cards …"
    whenPlayed(
      'When you play this personnel, you may examine the top four cards of your deck. You may take one card into hand for each different Commodity in your core, then place the remaining cards on the bottom of your deck in any order.',
      {
        steps: [
          {
            kind: 'examine',
            count: 4,
            take: { kind: 'differentCoreKeyword', keyword: 'commodity' },
            mustTake: false,
            rest: 'bottomOrdered',
            may: true,
          },
        ],
        text: 'You may examine the top four cards of your deck. You may take one card into hand for each different Commodity in your core, then place the remaining cards on the bottom of your deck in any order.',
      },
    ),
  ]),
  defineCard('Kati', [
    costAction(
      'When you play this personnel, if you command {Khan Noonien Singh}, she is cost -2.',
      withRows({ title: 'Kati', family: 'ownCost' }, commandingTitled(KHAN, 2)),
    ),
  ]),
  defineCard('McPherson', [
    costAction(
      'When you play this personnel, if you command {Khan Noonien Singh}, he is cost -2.',
      withRows({ title: 'McPherson', family: 'ownCost' }, commandingTitled(KHAN, 2)),
    ),
  ]),
  defineCard('Otto', [
    costAction(
      'When you play this personnel, if you command {Khan Noonien Singh}, he is cost -2.',
      withRows({ title: 'Otto', family: 'ownCost' }, commandingTitled(KHAN, 2)),
    ),
  ]),
  defineCard('Marla McGivers Superior Woman', [
    costRule(
      'While you command {Khan Noonien Singh}, you may play this personnel at cost -1 to {Ceti Alpha V}.',
      withRows(
        { title: 'Marla McGivers Superior Woman', label: 'Marla McGivers', family: 'ownCost' },
        commandingTitledAt(KHAN, CETI_ALPHA_V, (printed) => printed - 1),
      ),
      WHILE_COST,
    ),
  ]),
  defineCard('Signs of Sentience', [
    // "To play this interrupt, stop your Android and your non-Android present together." (#2402) is the cost of each of
    // its orders, before "to" (Glossary › actions, p. 15), which the orders below pay. As a play requirement the rule
    // check warns while the player commands no unstopped Android and unstopped non-Android to stop; that the two are
    // present together is not checked.
    modifier(
      'To play this interrupt, stop your Android and your non-Android present together.',
      PLAYED,
      toPlay(
        allConditions(
          commands({ of: 'personnel', unstopped: true, species: 'android' }, 'an Android', { text: 'you command an unstopped Android' }),
          commands({ of: 'personnel', unstopped: true, where: (p) => !p.species.includes('android') }, 'a non-Android', {
            text: 'you command an unstopped non-Android',
          }),
        ),
      ),
    ),
    // An interrupt's orders (#2402), used from the hand: either use plays it (Rulebook v4, 2. Execute Orders, p. 10:
    // "This includes playing interrupts"), and pays the two stops of the play.
    ordered({
      text: "Take an Android from your discard pile and place it on the bottom of its owner's deck.",
      cost: SENTIENCE_COST,
      steps: [fromDiscardToDeckBottom('an Android', [{ types: ['personnel'], species: ['android'] }])],
    }),
    // (#2555) The second order: the play's two stops, then "Reveal your hand", which moves no card and records the count
    // of Androids in it. The destroy takes only an event of a printed cost below that count, so with no Android in hand
    // none qualifies and it has no effect. Open question 1 of the plan on #2472: the interrupt itself is no Android, so
    // whether it is still in the hand at the reveal does not change the count.
    ordered({
      text: 'Reveal your hand to destroy an event that costs less than the number of Androids revealed.',
      cost: [
        ...SENTIENCE_COST,
        { kind: 'reveal', of: { kind: 'hand', counting: [{ types: ['personnel'], species: ['android'] }], countText: 'Android' } },
      ],
      steps: [{ kind: 'destroy', of: { kind: 'eventsInPlay', costLessThan: 'revealed' } }],
    }),
  ]),
  defineCard('Waken Superior Sleeper', [
    // "Choose one: download a [Pa] Genetically Enhanced personnel, or take a [Pa] Genetically Enhanced personnel from
    // your discard pile and place him or her on the bottom of his or her owner's deck." (#2537) The download goes to the
    // hand and shuffles the rest of the deck (Play and Draw Cards › Download, p. 9); the take is the verb place, as Signs
    // of Sentience's. Either may take no card, and the text goes on: "perform as much of the effect as you can" (Glossary ›
    // actions › Effects, p. 15). Then (#3072) the player who commands Khan, any version, chooses between the shuffle into
    // the deck and the destroy; with no Khan the destroy alone is left. The destroy needs no step: an event whose text ends
    // goes to the discard pile.
    resolvedAs(
      "Choose one: download a [Pa] Genetically Enhanced personnel, or take a [Pa] Genetically Enhanced personnel from your discard pile and place him or her on the bottom of his or her owner's deck. Then, if you command {Khan Noonien Singh}, you may shuffle this event into your deck. Otherwise, destroy this event.",
      [
        chooseOne(
          {
            text: 'download a [Pa] Genetically Enhanced personnel',
            steps: [{ ...download(1, 'a [Pa] Genetically Enhanced personnel', GENETICALLY_ENHANCED), may: true, andOr: true }, shuffle()],
          },
          {
            text: "take a [Pa] Genetically Enhanced personnel from your discard pile and place him or her on the bottom of his or her owner's deck",
            steps: [fromDiscardToDeckBottom('a [Pa] Genetically Enhanced personnel', GENETICALLY_ENHANCED)],
          },
        ),
        chooseOne(
          {
            text: 'shuffle this event into your deck',
            condition: commandsTitled(KHAN),
            steps: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeck' } }, shuffle()],
          },
          { text: 'destroy this event', steps: [] },
        ),
      ],
    ),
  ]),
  defineCard('Ambitious Intellect', [
    // "To play this interrupt, discard a Genetically Enhanced personnel from hand." (#2637, batch 13b-2 of #2361) is the
    // cost of each of its two abilities, which each pays. As a play requirement the rule check warns while the hand
    // holds no Genetically Enhanced personnel.
    modifier(
      'To play this interrupt, discard a Genetically Enhanced personnel from hand.',
      PLAYED,
      toPlay(
        holdsInHand((c) => downloadTakes({ test: GENETICALLY_ENHANCED_PERSONNEL }, c.row), {
          text: 'you have a Genetically Enhanced personnel in hand',
        }),
      ),
    ),
    // A response from the hand while the faced dilemma's Resolve is about to return it to the dilemma pile
    // (`aboutToReturn`). The event holds only in a bot game, during the player's attempt, where the dilemma is the bot's,
    // so it is "an opponent's dilemma" (#2242). The removal replaces the return, so the dilemma's Resolve ends there.
    // Glossary › remove from the game (p. 19): "do not place it in any discard pile. Instead, separate it from all other
    // cards in the game." The table keeps it in the discard pile, flagged. "All interrupt response actions are
    // optional." (Glossary › actions › Response actions, p. 15)
    triggered(
      { when: 'dilemma.aboutToReturn' },
      triggerRow(
        "When an opponent's dilemma is about to be returned to its owner's dilemma pile during your mission attempt, remove that dilemma from the game.",
        'hand',
        { kind: 'aboutToReturn' },
        [{ kind: 'removeFromGame', of: { kind: 'eventDilemma' } }],
        { may: true, useCost: AMBITIOUS_INTELLECT_COST },
      ),
    ),
    // An interrupt's order, used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This includes
    // playing interrupts"). "A captive you command" is a personnel in the player's brig: the table reads every card there
    // as the player's captive, as Face Off and Torture do, though "You do not command a personnel in your brig" (Other
    // Important Rules › Brig and Captives, p. 14). The player picks the captive; it joins the away team of a headquarters
    // mission the player commands. The order shows "you have a captive" as its condition; with none, the place has no
    // effect (Glossary › actions › Effects, p. 15).
    ordered({
      text: 'Place a captive you command on your headquarters mission.',
      cost: AMBITIOUS_INTELLECT_COST,
      condition: { kind: 'table', ...hasCaptive() },
      steps: [
        {
          kind: 'place',
          of: { kind: 'pickedFromSource', source: { kind: 'brig' }, upTo: 1, test: [{ types: ['personnel'] }], testText: 'a captive' },
          to: { kind: 'headquarters' },
        },
      ],
    }),
  ]),
  defineCard('Deleted Subroutines', [
    // An interrupt of the hand (#2609, #2610): the cost discards a card of the hand. "Choose one" is a choice between two
    // verbs, replace and lose, so it is two rows of the same clause, as Rule of Acquisition #33's: the use of either pays
    // the one discard and plays the interrupt to the discard pile, and the other goes with it. The first, "you may meet
    // Integrity requirements of that dilemma with Cunning", is each Integrity requirement met by the Cunning total until
    // the end of that dilemma (Execute Orders › Checking Mission Requirements, p. 12). "Your Hologram" is a species of
    // the card data.
    usedInAttempt({
      text: DELETED_SUBROUTINES,
      label: 'Meet Integrity with Cunning',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ species: ['hologram'] }],
      cost: DELETED_SUBROUTINES_COST,
      steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementAttributes', attributes: ['Integrity'] }, with: { attribute: 'Cunning' } }],
    }),
    // The second (#2610), the verb lose of a skill the chosen Hologram has on the table, from it and each Hologram
    // present (Other Important Rules › Present, p. 13), every level of it (Glossary › modifications, p. 18: "4) Lose:
    // Any effects that completely remove an aspect of a card without regard to amount occur."). A Hologram present that
    // lacks the skill loses nothing.
    usedInAttempt({
      text: DELETED_SUBROUTINES,
      label: 'Lose a skill',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ species: ['hologram'] }],
      cost: DELETED_SUBROUTINES_COST,
      steps: [{ kind: 'lose', target: 'involved', of: { kind: 'skillItHas' }, until: 'dilemma' }],
    }),
  ]),
  defineCard('Left with No Choice', [
    // "To play this interrupt, kill your non-[Voy] personnel aboard your {U.S.S. Equinox}." (#2618) is the cost of each
    // of its two abilities, before "to" (Glossary › actions, p. 15), which both pay. As a play requirement the rule check
    // warns while no such personnel is aboard a ship of that title the player commands, stopped or not.
    modifier(
      'To play this interrupt, kill your non-[Voy] personnel aboard your {U.S.S. Equinox}.',
      PLAYED,
      toPlay(
        shipWithAboard({ shipTitled: 'U.S.S. Equinox', where: (p) => !p.icons.includes('[voy]') }, NON_VOY_ABOARD_EQUINOX, {
          text: `you command ${NON_VOY_ABOARD_EQUINOX}`,
        }),
      ),
    ),
    // An interrupt of the hand (#2618) at the moments of the facing of a dilemma, a "While" one as Are You Brain Dead?!
    // (#2600): offered while an unstopped [Voy] Treachery personnel faces the dilemma, read on the table. Its use pays
    // the kill and takes one Nucleogenic card of the discard pile into the hand, the player's pick.
    triggered(
      { while: 'personnelFacing', during: 'facingDilemma' },
      triggerRow(
        'While your [Voy] Treachery personnel is facing a dilemma, take a Nucleogenic card from your discard pile into hand.',
        'hand',
        {
          kind: 'facingDilemma',
          where: (event, { view }) =>
            personnel(view, {
              unstopped: true,
              icon: '[voy]',
              skill: 'treachery',
              where: (p) => event.personnel.some((c) => c.id === p.id),
            }).length > 0,
        },
        [fromDiscardToHand(1, 'Nucleogenic card', [{ keywords: ['nucleogenic'] }])],
        { may: true, useCost: EQUINOX_KILL },
      ),
    ),
    // The order (#2618), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This includes
    // playing interrupts"), pays the kill, and places one [Voy] Treachery personnel of the discard pile on top of the
    // draw deck, the player's pick.
    ordered({
      text: "Take a [Voy] Treachery personnel from your discard pile and place him or her on top of his or her owner's deck.",
      cost: EQUINOX_KILL,
      steps: [
        {
          kind: 'place',
          of: {
            kind: 'pickedFromSource',
            source: { kind: 'discardPile' },
            upTo: 1,
            test: VOY_TREACHERY,
            testText: 'a [Voy] Treachery personnel',
          },
          to: { kind: 'drawDeckTop' },
        },
      ],
    }),
  ]),
  defineCard('Pooling Resources', [
    // The first order (#2604), used from the hand: its use plays the interrupt (Rulebook v4, 2. Execute Orders, p. 10).
    // A download of the card title, into the hand as every download of the table, then its shuffle. "When you name a
    // card, you do so by card title only" (Glossary › naming cards, p. 18).
    ordered({
      text: 'Download {Display of Wealth}.',
      cost: [],
      steps: [download(1, 'Display of Wealth', [{ titles: ['display of wealth'] }]), shuffle()],
    }),
    // The second order takes a card from an opponent's hand, which the solo table does not hold (#2443).
    unmodelledOrder(
      "Order - Discard a Crime card from hand to randomly select a non-ship card from an opponent's hand and place it on your Display of Wealth.",
    ),
  ]),
  defineCard('Joaquin Superhuman Lieutenant', [
    // (#3056) A place of a ship the player picks from the discard pile, none or one, on the ship row of the mission he is
    // at, not a play: "When you "place" a card somewhere in play … you have not "played" that card" (Glossary › play and
    // place, p. 18). The player commands a ship of their own discard pile already ("You command each card you have in
    // play", Play and Draw Cards › Important Game Terms, p. 9); the [NA] is kept on it (`becomes`): "When a card becomes a
    // different affiliation, it loses its previous affiliation." (How the Card Types Fit Together › Affiliations, p. 6).
    // The condition is shown, not checked.
    ordered({
      text: 'If you do not command a ship you own and have completed {Ceti Alpha V}, you may take a ship from your discard pile and place it at this mission. You now command that ship (it becomes [NA]). You may do this only once each turn.',
      condition: {
        kind: 'unchecked',
        needs: 'a check of his ships and of the completed Ceti Alpha V',
        text: `you do not command a ship you own and have completed {${CETI_ALPHA_V}}`,
      },
      cost: [],
      limit: ONCE_EACH_TURN,
      steps: [
        {
          kind: 'place',
          of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: 1, test: [{ types: ['ship'] }], testText: 'a ship' },
          to: { kind: 'shipRow', atText: 'this mission', here: true },
          becomes: 'non-aligned',
        },
      ],
    }),
  ]),
  defineCard('Torga IV Strained Negotiations', [
    // (#2822) "Each player": the opponent's half is not reachable on the solo table (#2242, #1758).
    onThisCompleted('When your personnel complete this mission, choose one: each player scores 5 points; or each player loses 5 points.', [
      chooseOne({ text: 'score 5 points', steps: [score(5)] }, { text: 'lose 5 points', steps: [losePoints(5)] }),
    ]),
  ]),
];
