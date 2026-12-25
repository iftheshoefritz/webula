// The card definitions of TV, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { triggerRow } from '../triggers/model';
import { discardPileHolds, missions, personnel, type TableReader } from '../tableView';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import {
  bottomFromHand,
  chooseOne,
  destroyEvent,
  download,
  downloadTakes,
  draw,
  examineReplace,
  exchangeWithTop,
  fromDiscardToDeck,
  searchDilemmaPile,
  shuffle,
  shuffleDilemmaPile,
} from '../effectSteps';
import { attributes, others, rowAt, when } from '../modifiers/builders';
import { each } from '../modifiers/model';
import { hasAffiliation, hasIcon, hereAt, isPersonnel, printedOf } from '../modifiers/words';
import { unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { ONCE_EACH_TURN } from '../useLimit';
import { missionAbility, missionAttributes } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, ALWAYS, groupFacingGain, iconChange, modifier, mustCommand, WHILE, selfGain } from './modifierAbilities';
import { isNebula, scoreOnCompletion } from '../triggers/titles/completion';
import { downloadSteps, playDownload } from '../playModels/rows';
import { boughtByCost, ordered, whenPlayed } from './effectAbilities';
import { costAction } from './costAbilities';
import { mayCostModel } from '../costModels/titles/mayCost';
import { twoPaKlingons } from '../costModels/titles/namedGroup';
import { withRows } from '../costModels/rows';
import { NO_HEADQUARTERS, ownPlaceRule, printedHeadquartersRule } from './placeAbilities';

// "While you have no cards in your discard pile" (Dukat Pah-Wraith Puppet, #2920).
const NO_CARDS_IN_DISCARD = {
  holds: (view: TableReader) => !discardPileHolds(1, { text: '' }).holds(view),
  text: () => 'you have no cards in your discard pile',
};
// "When you have ten or more cards in your discard pile" (Mullibok Gnarled and Battered Old Tree, #2920).
const TEN_IN_DISCARD = discardPileHolds(10, { text: 'you have ten or more cards in your discard pile' });

// Four of Twelve Standardization Drone (#2958): "a non-Artifact equipment card".
const NON_ARTIFACT_EQUIPMENT = [{ types: ['equipment'], notKeywords: ['artifact'] }];

export const TV: CardDefinition[] = [
  // (#2264) A user of the completion's cover (`cover: 'user'`); the score is mandatory. The play at {Mouth of the
  // Wormhole} is not modelled here.
  // "Each of your [Stf] personnel loses [Stf] and gains [Cmd]." (#2570), while it is in the core. Its start-of-turn
  // download reads whether an opponent commands more ships, which the table does not model (#1758).
  defineCard('Condition Red', [
    iconChange('Each of your [Stf] personnel loses [Stf] and gains [Cmd].', {
      who: { icon: '[stf]' },
      lose: ['[stf]'],
      gain: ['[cmd]'],
    }),
  ]),
  defineCard('Orfil Quinteros', [
    // (#2877) The player's half of "each player chooses one": the opponent's is not on the solo table (#2242, #1758).
    // Not a "may": the player picks one option.
    whenPlayed(
      'When you play this personnel, each player chooses one: download a non-unique ship; draw two cards; shuffle his or her deck; or shuffle his or her dilemma pile.',
      {
        steps: [
          chooseOne(
            {
              text: 'download a non-unique ship',
              steps: [download(1, 'a non-unique ship', [{ types: ['ship'], notUnique: true }]), shuffle()],
            },
            { text: 'draw two cards', steps: [draw(2)] },
            { text: 'shuffle your deck', steps: [shuffle()] },
            { text: 'shuffle your dilemma pile', steps: [shuffleDilemmaPile()] },
          ),
        ],
        text: 'Choose one: download a non-unique ship; draw two cards; shuffle your deck; or shuffle your dilemma pile.',
      },
    ),
  ]),
  defineCard('Bejal Otner Wormhole Theorist', [
    scoreOnCompletion(
      'When this personnel uses a skill to complete a [GQ] mission, score 5 points. You may do this only once each turn.',
      'table',
      { cover: 'user', mission: { quadrant: 'g' } },
      5,
      { limit: ONCE_EACH_TURN },
    ),
  ]),
  defineCard('Jadzia Dax Communications Staffer', [
    // A stopped [Pa] personnel counts, as a partner of every gain the table counts (`selfGainsOn`).
    selfGain('While this personnel is present with three [Pa] personnel, she is attributes +1 and gains Anthropology.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Anthropology'],
      partner: { anyOf: [{ icons: ['[pa]'] }], count: 3 },
    }),
  ]),
  defineCard('Dukat Pah-Wraith Puppet', [
    // The attributes; the protection from dilemmas is its own row, a standing `byDilemmas` (#2920) while the discard pile
    // is empty, read by the dilemma bot as Mullibok's is.
    modifier(
      'While you have no cards in your discard pile, this personnel is Cunning +4, Strength +4, and cannot be killed by dilemmas.',
      WHILE,
      rowAt(
        'self',
        'self',
        each(
          ['cunning', 'strength'],
          when(({ view }) => view.discard.length === 0, 4),
        ),
      ),
    ),
    modifier(
      'While you have no cards in your discard pile, this personnel is Cunning +4, Strength +4, and cannot be killed by dilemmas.',
      { while: NO_CARDS_IN_DISCARD },
      rowAt('self', 'self', { byDilemmas: { kill: true } }, { condition: NO_CARDS_IN_DISCARD }),
    ),
    // (#3044) No cost. "a player's discard pile" is the player's own: the opponent's discard pile is not on the solo table
    // (#2242, #1758). Two cards, or each card when the pile holds fewer (`orEach`): "perform as much as you can"
    // (Glossary › actions › Effects, p. 15). The removed cards stay in the discard pile, flagged (Glossary › remove from
    // the game, p. 19).
    ordered({
      text: "Examine and remove two cards in a player's discard pile from the game. You may do this only once each turn.",
      cost: [],
      limit: ONCE_EACH_TURN,
      steps: [
        { kind: 'removeFromGame', of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: 2, atLeast: 2, orEach: true } },
      ],
    }),
  ]),
  defineCard('Mullibok Gnarled and Battered Old Tree', [
    // (#2920) "When you have ten or more cards" is read as a standing "While": the protection holds while the discard
    // pile holds ten cards (`discardPileHolds`), and the dilemma bot then ignores a stop or a kill of him by a dilemma
    // and does not choose him to be stopped: "When a card is selected to perform an action and that card cannot perform
    // that action, that action is ignored." (7. Execute Orders › Facing Dilemmas, p. 11) A stop by the failed attempt
    // is not by a dilemma, and still applies.
    modifier(
      'When you have ten or more cards in your discard pile, this personnel cannot be killed or stopped by dilemmas.',
      { while: TEN_IN_DISCARD },
      rowAt('self', 'self', { byDilemmas: { stop: true, kill: true } }, { condition: TEN_IN_DISCARD }),
    ),
  ]),
  defineCard('Korax Instigator', [
    // The others: Korax is not present with himself.
    modifier(
      'This personnel is Strength +1 for each [Pa][Kli] personnel present.',
      ALWAYS,
      rowAt('self', 'self', { strength: (c) => others(c, (p) => hasIcon(p, 'pa') && hasAffiliation(p, 'klingon')) }),
    ),
    costAction(
      'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -1.',
      withRows({ title: 'Korax Instigator', label: 'Korax', family: 'ownCost' }, twoPaKlingons(1)),
    ),
  ]),
  defineCard('Organia Secure Strategic Base', [
    modifier(
      'Each of your [Pa] personnel at this mission is attributes +1.',
      ALWAYS,
      rowAt(
        'mission',
        'any',
        attributes(({ view, slot, target }) => (isPersonnel(target) && hasIcon(target, 'pa') && hereAt(view, slot!.index, target) ? 1 : 0)),
      ),
    ),
    missionAttributes('Organia', 'Each of your [Pa] personnel at this mission is attributes +1.'),
  ]),
  defineCard('Hurried Departure', [
    modifier(
      'Plays in your core. When your ship is about to move from a mission that has a span of 4 or more, subtract 3 from the span total required.',
      ABOUT_TO_MOVE,
      rowAt('core', 'move', { span: { reduce: ({ from }) => (printedOf(from, 'span') >= 4 ? 3 : 0) } }),
    ),
    {
      ...scoreOnCompletion(
        'When you complete a Nebula mission, you may destroy this event to score 10 points.',
        'core',
        { where: (event, { view }) => isNebula(view.missions[event.missionIndex]) },
        10,
        { may: true, useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }] },
      ),
      rank: 10,
    },
  ]),
  defineCard('Two of Nine Transtator Drone', [
    // The player picks the option once the cost is paid (#2018); only its steps run. The download has no type: any
    // card of the draw deck with a printed cost of 5 or more.
    {
      clause:
        "Order - Place this personnel on the bottom of his owner's deck to choose one: destroy an event; download a card that has a cost of 5 or more; or draw three cards.",
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: "Place this personnel on the bottom of his owner's deck to choose one: destroy an event; download a card that has a cost of 5 or more; or draw three cards.",
          cost: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } }],
          steps: [
            chooseOne(
              { text: 'destroy an event', steps: [destroyEvent()] },
              {
                text: 'download a card that has a cost of 5 or more',
                steps: [download(1, 'a card that has a cost of 5 or more', [{ costAtLeast: 5 }]), shuffle()],
              },
              { text: 'draw three cards', steps: [draw(3)] },
            ),
          ],
        },
      },
    },
  ]),
  defineCard('U.S.S. Constitution', [
    mustCommand('ship', 4, '[TOS]'),
    costAction('You may play this ship at cost +3 to draw four cards.', mayCostModel(3, 'Draw four cards')),
  ]),
  defineCard('U.S.S. Constellation Dead Hulk', [
    mustCommand('ship', 4, '[TOS]'),
    costAction(
      'You may play this ship at cost +2 to take a card from your discard pile and place it on top of your deck.',
      mayCostModel(2, 'Take a card from discard'),
    ),
  ]),
  defineCard('U.S.S. Enterprise Beautiful Lady', [
    mustCommand('ship', 4, '[TOS]'),
    costAction('You may play this ship at cost +4 to score 5 points.', mayCostModel(4, 'Score 5 points')),
  ]),
  defineCard('D-7 Battlecruiser', [mustCommand('ship', 2, '[Pa][Kli]')]),
  defineCard('Delta Flyer Innovative Vessel', [
    // Read from the game text (`playPlaces/parse.ts`, `sameMissionAsShip`): the ship row of each mission with a U.S.S. Voyager.
    ownPlaceRule(
      'While you do not command a headquarters mission, you may play this ship at the same mission as your {U.S.S. Voyager}.',
      NO_HEADQUARTERS,
    ),
    // The crew of the ship on a ship row cannot attempt (#1917).
    modifier(
      'Personnel aboard this ship cannot attempt missions.',
      ALWAYS,
      rowAt('shipRow', 'crew', { attempt: 'forbid' }, { words: 'personnel aboard this ship cannot attempt missions' }),
    ),
  ]),
  // The cost is paid first, so the four cards it discards may be taken (#2015).
  defineCard('Three of Nine Tactician Drone', [
    {
      clause:
        "Order - Place this personnel on the bottom of her owner's deck and discard four cards from the top of your deck to take up to four cards from your discard pile and shuffle them into your deck.",
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: "Place this personnel on the bottom of her owner's deck and discard four cards from the top of your deck to take up to four cards from your discard pile and shuffle them into your deck.",
          cost: [
            { kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } },
            { kind: 'discard', of: { kind: 'drawDeckTop', count: 4 } },
          ],
          steps: [fromDiscardToDeck(4), shuffle()],
        },
      },
    },
  ]),
  defineCard('Earth Lush and Beautiful Home', [
    printedHeadquartersRule('You may play [TOS] cards, [NA] cards, and equipment at this mission.'),
    // Offered after a play of a [TOS] card into Earth's away team or onto Earth's mission card, never into a crew at
    // Earth.
    missionAbility(
      'Earth',
      'When you play a [TOS] card here, you may spend a counter to draw two cards. You may do this only once each turn.',
      { when: 'play.played' },
      {
        trigger: 'spend',
        spend: { counters: 1, condition: { kind: 'playedHereThisTurn', play: { icon: '[tos]' } }, limit: ONCE_EACH_TURN, steps: [draw(2)] },
      },
    ),
  ]),
  defineCard('Kumari A Fine Ship', [
    whenPlayed('When you play this ship, you may download a Pursuit card.', playDownload('a Pursuit card', { keywords: ['pursuit'] })),
  ]),
  defineCard('Four of Nine Heuristics Drone', [
    // "Order - Place this personnel on the bottom of his owner's deck to download two unique [Bor] personnel."
    ordered({
      text: "Place this personnel on the bottom of his owner's deck to download two unique [Bor] personnel.",
      cost: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } }],
      steps: [download(2, 'two unique [Bor] personnel', [{ types: ['personnel'], affiliations: ['borg'], unique: true }]), shuffle()],
    }),
  ]),
  defineCard('Optimism', [
    // Optimism's first order of three: "Order - Place a card from hand on the bottom of your deck."
    ordered({
      text: 'Place a card from hand on the bottom of your deck.',
      cost: [],
      steps: [bottomFromHand(1)],
    }),
    // Its second: "Order - Shuffle your dilemma pile." (#2553) No cost. The pile is the player's own, so not in a bot game
    // (`needsOwnDilemmaPile`), where the table's dilemma pile is the bot's.
    ordered({
      text: 'Shuffle your dilemma pile.',
      cost: [],
      steps: [shuffleDilemmaPile()],
      needsOwnDilemmaPile: true,
    }),
    // Its third: "Order - Discard a card from hand that has the same title as a unique card you command to draw a card."
    // (#2553) The cost is the discard of one card of the hand of the card title of a unique card the player commands
    // (`sameTitleAsCommandedUnique`), so the order is not paid without one; the effect draws one card.
    ordered({
      text: 'Discard a card from hand that has the same title as a unique card you command to draw a card.',
      cost: [
        {
          kind: 'discard',
          of: {
            kind: 'fromHand',
            count: 1,
            text: 'a card with the same title as a unique card you command',
            sameTitleAsCommandedUnique: true,
          },
        },
      ],
      steps: [draw(1)],
    }),
  ]),
  defineCard('Seven of Nine Efficient Analyst', [
    // Seven's first order of two: "Order - Examine the top two cards of your deck. Replace those cards in any order."
    // (#2017) Nothing is taken; the cards go back on top in the player's order.
    ordered({
      text: 'Examine the top two cards of your deck. Replace those cards in any order.',
      cost: [],
      steps: [examineReplace(2, 'topOrdered')],
    }),
    // Her second order: "Order - Exchange a card in hand with the top card of your deck." (#2023) No cost; with an empty
    // hand or draw deck it runs with no effect.
    ordered({
      text: 'Exchange a card in hand with the top card of your deck.',
      cost: [],
      steps: [exchangeWithTop()],
    }),
  ]),
  defineCard('George Stocker Starbase Commodore', [
    costAction('You may play this personnel at cost +2 to download a [TOS] ship.', mayCostModel(2, 'Download a [TOS] ship')),
  ]),
  defineCard('Matt Decker Vengeful Commodore', [
    costAction('You may play this personnel at cost +3 to destroy an event.', mayCostModel(3, 'Destroy an event')),
  ]),
  defineCard('Pavel A. Chekov Young Navigator', [
    costAction(
      "You may play this personnel at cost +1 to return a [TOS] personnel you command to his or her owner's hand.",
      mayCostModel(1, 'Return a [TOS] personnel'),
    ),
  ]),
  defineCard('Leonard H. McCoy Chief Medical Officer', [
    costAction(
      "You may play this personnel at cost +3 to take two dilemmas you own from beneath an opponent's mission and return them to your dilemma pile.",
      mayCostModel(3, 'Take back two dilemmas'),
    ),
  ]),
  defineCard('Evans', [
    costAction(
      'You may play this personnel at cost +2 to download {Final Cry} or a [TOS] Security personnel.',
      mayCostModel(2, 'Download a card'),
    ),
  ]),
  defineCard('Areel Shaw', [
    costAction(
      'You may play this personnel at cost +2 to examine a number of cards from the top of your deck equal to the number of [TOS] personnel you command who have Honor or Officer.',
      mayCostModel(2, 'Examine your deck'),
    ),
    boughtByCost('Take one of those cards into hand and shuffle the rest into your deck.', {
      steps: [
        {
          kind: 'examine',
          count: 0,
          countOf: {
            kind: 'personnelYouCommand',
            test: [
              { types: ['personnel'], icons: ['[tos]'], skills: ['honor'] },
              { types: ['personnel'], icons: ['[tos]'], skills: ['officer'] },
            ],
          },
          take: { kind: 'fixed', count: 1 },
          mustTake: true,
          rest: 'shuffled',
        },
        shuffle(),
      ],
      text: 'Examine as many cards from the top of your deck as the [TOS] personnel you command who have Honor or Officer. Take one of those cards into hand and shuffle the rest into your deck.',
    }),
  ]),
  defineCard('Hikaru Sulu Senior Helmsman', [
    costAction(
      'You may play this personnel at cost +1 to examine the top two cards of your deck and the bottom two cards of your deck.',
      mayCostModel(1, 'Examine your deck'),
    ),
    boughtByCost('Then place those cards on the top of your deck in any order.', {
      steps: [{ ...examineReplace(2, 'topOrdered'), andBottom: 2 }],
      text: 'Examine the top two cards of your deck and the bottom two cards of your deck. Then place those cards on the top of your deck in any order.',
    }),
  ]),
  defineCard('James T. Kirk Highly-Decorated Captain', [
    costAction('You may play this personnel at cost +3 to download two cards.', mayCostModel(3, 'Download two cards')),
    boughtByCost('Those cards must be [TOS], Assault, Maneuver, Pursuit, or Temporal cards.', {
      steps: downloadSteps(2, 'up to two [TOS], Assault, Maneuver, Pursuit, or Temporal cards', [
        { icons: ['[tos]'] },
        { keywords: ['assault'] },
        { keywords: ['maneuver'] },
        { keywords: ['pursuit'] },
        { keywords: ['temporal'] },
      ]),
      text: 'You may download two [TOS], Assault, Maneuver, Pursuit, or Temporal cards.',
    }),
  ]),
  defineCard("Janice Rand Captain's Yeoman", [
    costAction('You may play this personnel at cost +2 to name a unique [TOS] personnel.', mayCostModel(2, 'Name a personnel')),
    // (#3090) The player's pick among the unstopped personnel they command, herself too: the text has no "another". The
    // mark of George Primmin's `forbid` (#2869), on that personnel alone, which the next turn clears.
    boughtByCost('That personnel cannot be stopped or killed by dilemmas until the end of this turn.', {
      steps: [
        {
          kind: 'forbid',
          verb: 'stop',
          kill: true,
          of: { kind: 'pickedPersonnel', test: [{ unique: true, icons: ['[tos]'] }], text: 'a unique [TOS] personnel' },
          by: 'dilemmas',
          until: 'turn',
        },
      ],
      text: 'Name a unique [TOS] personnel. That personnel cannot be stopped or killed by dilemmas until the end of this turn.',
    }),
  ]),
  defineCard('Josephs', [
    costAction(
      'You may play this personnel at cost +5 to make each player discard five cards from the top of his or her deck for each headquarters mission he or she commands.',
      mayCostModel(5, 'Discard from decks'),
    ),
  ]),
  defineCard('Montgomery Scott Chief Engineer', [
    costAction(
      'You may play this personnel at cost +1 to place any number of cards from your hand on the bottom of your deck in any order and draw an equal number of cards.',
      mayCostModel(1, 'Replace cards in hand'),
    ),
  ]),
  defineCard('Spock Science Officer', [
    costAction(
      "You may play this personnel at cost +2 to examine the top four dilemmas of an opponent's dilemma pile and remove one from the game.",
      mayCostModel(2, 'Remove a dilemma'),
    ),
    // (#3090) In a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's, "an
    // opponent's dilemma pile". The examine moves no card, and the removal takes the one the player picks of the four
    // (`pileTop`), so the others stay on top in the same order. An examine is private: the log counts the examined
    // dilemmas and names only the removed one (#1561).
    boughtByCost('Replace the remaining cards in the same order.', {
      steps: [
        { kind: 'examine', of: { kind: 'dilemmaPileTop', count: 4 } },
        { kind: 'removeFromGame', of: { kind: 'pickedDilemma', pileTop: 4 } },
      ],
      text: "Examine the top four dilemmas of an opponent's dilemma pile and remove one from the game. Replace the remaining cards in the same order.",
      needsOpponentDilemmaPile: true,
    }),
  ]),
  defineCard('Uhura Skilled Technician', [
    costAction(
      'You may play this personnel at cost +2 to choose one: download an interrupt; or take an interrupt from your discard pile and shuffle it into your deck.',
      mayCostModel(2, 'Get an interrupt'),
    ),
  ]),
  defineCard('Mark Piper', [
    costAction(
      "You may play this personnel at cost +2 to take a [TOS] personnel from your discard pile and place him or her on the bottom of his or her owner's deck.",
      mayCostModel(2, 'Return a [TOS] personnel'),
    ),
  ]),
  defineCard('Kang Vigilant Commander', [
    costAction(
      'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -2.',
      withRows({ title: 'Kang Vigilant Commander', label: 'Kang', family: 'ownCost' }, twoPaKlingons(2)),
    ),
    // (#2971) Each Klingon of his attempting group, he too, whatever the affiliation: "Klingons" is the species.
    groupFacingGain('While facing a dilemma, each of your Klingons present is Integrity +2.', {
      attrs: { integrity: 2 },
      to: { traits: ['klingon'] },
    }),
  ]),
  defineCard('Khod Conniving Captain', [
    costAction(
      'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -2.',
      withRows({ title: 'Khod Conniving Captain', label: 'Khod', family: 'ownCost' }, twoPaKlingons(2)),
    ),
    // (#2976) "When a card is to be chosen by random selection, shuffle together all eligible cards …" (Glossary ›
    // selections, p. 19): offered while he faces a space dilemma (`facedDilemma`, a dual one too), before the dilemma's
    // first action as Shrouded in Light's (7. Execute Orders › Facing Dilemmas, p. 11). The use leaves him alone (`self`)
    // out of the random selections of the faced dilemma's own text until that dilemma ends (`excludeChosen`). Not
    // modelled: a random selection outside a dilemma's own text.
    usedInAttempt({
      text: 'While this personnel is facing a space dilemma, you may exclude him from any random selections.',
      label: 'Exclude from random selections',
      window: 'facingDilemma',
      facedDilemma: { type: 'space' },
      steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', self: true }],
    }),
  ]),
  defineCard('Koloth Ingratiating Captain', [
    costAction(
      'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -2.',
      withRows({ title: 'Koloth Ingratiating Captain', label: 'Koloth', family: 'ownCost' }, twoPaKlingons(2)),
    ),
    // (#2971) As Kang's.
    groupFacingGain('While facing a dilemma, each of your Klingons present is Cunning +2.', {
      attrs: { cunning: 2 },
      to: { traits: ['klingon'] },
    }),
  ]),
  defineCard('Kor Courageous Governor', [
    costAction(
      'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -2.',
      withRows({ title: 'Kor Courageous Governor', label: 'Kor', family: 'ownCost' }, twoPaKlingons(2)),
    ),
    // (#2971) As Kang's.
    groupFacingGain('While facing a dilemma, each of your Klingons present is Strength +1.', {
      attrs: { strength: 1 },
      to: { traits: ['klingon'] },
    }),
  ]),
  defineCard('Kras Merciless Officer', [
    costAction(
      'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -2.',
      withRows({ title: 'Kras Merciless Officer', label: 'Kras', family: 'ownCost' }, twoPaKlingons(2)),
    ),
    // (#2976) Khod Conniving Captain's exclusion, while he faces a planet dilemma (a dual one too).
    usedInAttempt({
      text: 'While this personnel is facing a planet dilemma, you may exclude him from any random selections.',
      label: 'Exclude from random selections',
      window: 'facingDilemma',
      facedDilemma: { type: 'planet' },
      steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', self: true }],
    }),
  ]),
  defineCard("Ro'suv", [
    costAction(
      'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -1.',
      withRows({ title: "Ro'suv", family: 'ownCost' }, twoPaKlingons(1)),
    ),
  ]),
  defineCard('Mara Science Officer', [
    // "When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -2." (#1737)
    costAction(
      'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -2.',
      withRows({ title: 'Mara Science Officer', label: 'Mara', family: 'ownCost' }, twoPaKlingons(2)),
    ),
  ]),
  defineCard('Kira Nerys Bit of a Fighter', [
    selfGain(
      'While you have ten or more cards in your discard pile, this personnel is Cunning +1 and gains Diplomacy, Leadership, and Officer.',
      {
        span: 'attemptingMission',
        attrs: { cunning: 1 },
        skills: ['Diplomacy', 'Leadership', 'Officer'],
        table: { count: 'discardPile', anyOf: [{}], min: 10 },
      },
    ),
  ]),
  defineCard('Hideaki Chang Conscientious Corporal', [
    selfGain('While this personnel is present with three MACOs, he and each [SF] personnel present are attributes +1.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      partner: { anyOf: [{ traits: ['maco'] }], count: 3 },
    }),
  ]),
  defineCard('Jeremiah Hayes Diligent Major', [
    // (#2982) A "While … facing a dilemma" row of his own in play (`table`), offered at the moments of the facing (7.
    // Execute Orders › Facing Dilemmas, p. 11) while an unstopped MACO of the player's faces the dilemma at a planet
    // mission and the player commands a completed space mission. "You may use this ability only if this personnel is
    // at another mission": he is unstopped (a stopped card's game text cannot be used, Glossary › stopped, p. 19) in an
    // away team or a crew at a mission other than the attempted one, never in the hand or the core. The place puts him
    // into the attempting away team, so he joins the attempt and faces the dilemma, a place and no move, so it uses no
    // Range (Glossary › play and place, p. 18).
    triggered(
      { while: 'personnelFacing', during: 'facingDilemma' },
      triggerRow(
        'While your MACO is facing a dilemma at a planet mission and you command a completed space mission, you may place this personnel on that planet mission and have him join that attempt. You may use this ability only if this personnel is at another mission.',
        'table',
        {
          kind: 'facingDilemma',
          where: (event, { view, source }) =>
            view.missions[event.missionIndex]?.type === 'p' &&
            missions(view, { completed: true, type: 's' }).length > 0 &&
            personnel(view, { unstopped: true, keyword: 'maco', where: (p) => event.personnel.some((c) => c.id === p.id) }).length > 0 &&
            personnel(view, { unstopped: true, where: (p) => p.id === source?.id && p.missionIndex !== event.missionIndex }).length > 0,
        },
        [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'joinsAttempt' } }],
        { may: true },
      ),
    ),
  ]),
  defineCard('Not Easily Avoided', [
    // Rulebook v4, Glossary › attempting missions, p. 16: "2. Draw Dilemmas a. "When . . . about to draw dilemmas"
    // triggers process." (#2152)
    // The player's own dilemma pile: in a solo game the player draws for the opponent; in a bot game it would be the
    // bot's card, so the row does not listen there.
    triggered(
      { when: 'attempt.aboutToDrawDilemmas' },
      triggerRow(
        'When you are about to draw dilemmas, you may discard two cards (or an equipment) from hand to search your dilemma pile, choose a dilemma, and place it aside. Then shuffle and replace your dilemma pile and place that dilemma on top of your dilemma pile.',
        'core',
        { kind: 'aboutToDrawDilemmas', where: (event) => event.bot !== true },
        [searchDilemmaPile()],
        {
          may: true,
          useCost: [
            {
              kind: 'discard',
              of: {
                kind: 'fromHandChoice',
                options: [
                  { count: 2, text: 'two cards' },
                  { count: 1, test: [{ types: ['equipment'] }], text: 'an equipment' },
                ],
              },
            },
          ],
        },
      ),
    ),
  ]),
  defineCard('Neural Transceiver', [
    // An interrupt of the hand (#2398). The skill is one that an unstopped personnel the player commands has, as the
    // table reads it, anywhere in play. It outlasts the attempt: the table keeps it on `turnTimed` until the end of the
    // turn.
    usedInAttempt({
      text: 'When one of your unique [Bor] personnel is facing a dilemma, discard a card from the top of your deck to give him or her a skill that one of your personnel has until the end of the turn.',
      label: 'Gain a skill',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ affiliations: ['borg'], unique: true }],
      cost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 1 } }],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [{ of: { kind: 'commanded', test: [{ types: ['personnel'] }], text: 'one of your personnel' }, take: { one: 'skill' } }],
          },
          until: 'turn',
        },
      ],
    }),
  ]),
  defineCard('Driven', [
    // An interrupt of the hand (#2399). Its cost discards another [TOS] Officer from the hand; "choose one" is one pick
    // among the values of `oneOf`: attributes +5, or any skill. Both last until the end of that dilemma.
    usedInAttempt({
      text: 'When your [TOS] Officer is facing a dilemma, discard a [TOS] Officer from hand to choose one: he or she is attributes +5 until the end of that dilemma; or he or she gains a skill of your choice until the end of that dilemma.',
      label: 'Attributes +5 or a skill',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ icons: ['[tos]'], skills: ['officer'] }],
      cost: [
        {
          kind: 'discard',
          of: {
            kind: 'fromHand',
            count: 1,
            test: [{ types: ['personnel'], icons: ['[tos]'], skills: ['officer'] }],
            text: 'a [TOS] Officer',
          },
        },
      ],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'oneOf',
            of: [
              { kind: 'attributes', changes: { integrity: 5, cunning: 5, strength: 5 } },
              { kind: 'skill', exclude: [] },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('Grav-Plating Trap', [
    // Only the Order clause (#2403). Its "When an event or interrupt is played, … prevent that event or interrupt" waits
    // for an opponent who plays (#1758, #2440); the table prevents a play since #2592 and #2057. An interrupt's order is used from the hand: its
    // use plays it (Rulebook v4, 2. Execute Orders, p. 10). The cost destroys one of the player's equipment in play.
    ordered({
      text: 'Destroy one of your non-Hand Weapon equipment to destroy an event.',
      cost: [
        {
          kind: 'destroy',
          of: {
            kind: 'commanded',
            test: [{ types: ['equipment'], notKeywords: ['hand weapon'] }],
            text: 'one of your non-Hand Weapon equipment',
          },
        },
      ],
      steps: [destroyEvent()],
    }),
  ]),
  defineCard('Dominion Hierarchy', [
    // An interrupt of the hand (#2598). "If he or she is present with a Changeling and a Jem'Hadar" is read when the
    // interrupt is offered: an unstopped personnel of each species among the others of the group than the Vorta
    // (`targetPresentWith`, both to hold; Other Important Rules › Present, p. 13). Attributes +2 and a skill of the
    // player's choice, both until the end of the mission attempt.
    usedInAttempt({
      text: "When your Vorta is facing a dilemma, if he or she is present with a Changeling and a Jem'Hadar, he or she is attributes +2 and gains a skill of your choice until the end of that mission attempt.",
      label: 'Attributes +2 and a skill',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ species: ['vorta'] }],
      targetPresentWith: [
        { count: 1, test: [{ species: ['changeling'] }] },
        { count: 1, test: [{ species: ["jem'hadar"] }] },
      ],
      steps: [
        { kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(2), until: 'attempt' },
        { kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [] }, until: 'attempt' },
      ],
    }),
  ]),
  defineCard('Parek Privileged Legate', [
    // (#2956, 8a-1 of #2767) "When this personnel gains a skill" (Play and Draw Cards › Skills, p. 9): a `skillGained`
    // event of his, from an attempt ability's gain or a trigger's, an order's or a play's (`skillGainedEventsOf`). The
    // skill is the player's pick of any, until the end of the turn (`turnTimed`). His own gain gives a `skillGained`
    // too, which the once-each-turn limit refuses.
    triggered(
      { when: 'skill.gained' },
      triggerRow(
        'When this personnel gains a skill, he may gain any one skill of your choice until the end of this turn. You may do this only once each turn.',
        'table',
        { kind: 'skillGained', self: true },
        [
          {
            kind: 'modify',
            of: { kind: 'thisCard' },
            changes: {},
            gainsSkillOf: { kind: 'anySkill' },
            text: 'gain any one skill of your choice until the end of this turn',
          },
        ],
        { may: true, limit: ONCE_EACH_TURN },
      ),
    ),
  ]),
  defineCard('Four of Twelve Standardization Drone', [
    // (#2958, batch 8b-1 of #2767) A discard of the top of the draw deck, by a card's effect or a cost, names its cards
    // (the `discarded` event's `cards`): "Discard means that the card comes from a player's hand or deck" (Play and Draw
    // Cards › Important Game Terms, p. 9), and "cards are discarded one at a time so all players can see what is being
    // discarded" (Glossary › discarding, p. 17), so of a discard of several, the use names one non-Artifact equipment
    // (`eventSubject`). His stop is the cost, so a stopped one is not offered; the place takes that card from the discard
    // pile to the away team of a headquarters mission (`headquartersDestinationsOf`). With none, the stop is paid and
    // nothing moves.
    triggered(
      { when: 'cards.discarded' },
      triggerRow(
        'When you discard the top card of your deck, if it is a non-Artifact equipment card, you may stop this personnel to place that card on your headquarters mission.',
        'table',
        {
          kind: 'discarded',
          where: (event, { view, source }) =>
            event.from === 'drawDeckTop' &&
            !!unstoppedPersonnel(view, source?.id) &&
            (event.cards ?? []).some((c) => {
              const card = view.discard.find((d) => d.id === c.id);
              return !!card && downloadTakes({ test: NON_ARTIFACT_EQUIPMENT }, card.row);
            }),
        },
        [{ kind: 'place', of: { kind: 'selected', of: { kind: 'eventSubject' }, text: 'that card' }, to: { kind: 'headquarters' } }],
        { may: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] },
      ),
    ),
    // (#3051) The cost destroys an equipment of her away team or crew (`present`); the change is on her own card
    // (`thisCard`) until the end of the turn, where she is then, stopped or moved.
    ordered({
      text: 'Destroy one of your equipment present to make this personnel attributes +2 until the end of this turn.',
      cost: [
        {
          kind: 'destroy',
          of: { kind: 'commanded', test: [{ types: ['equipment'] }], text: 'one of your equipment present', present: true },
        },
      ],
      steps: [
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: PERSONNEL_PLUS(2),
          text: 'make this personnel attributes +2 until the end of this turn',
        },
      ],
    }),
  ]),
];
