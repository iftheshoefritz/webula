// The card definitions of RTS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { firstTurn } from '../triggers/titles/turnStart';
import {
  drawIfPicked,
  drawPerDiscardCard,
  examineCards,
  flipThisMission,
  fromDiscardToDeckBottom,
  fromDiscardToDeckTop,
  fromDiscardToHand,
  nameCard,
  placeShip,
  score,
  shuffle,
  unstop,
} from '../effectSteps';
import { ONCE_EACH_TURN } from '../useLimit';
import { triggerRow } from '../triggers/model';
import { onThisCompleted } from '../triggers/titles/completion';
import { movesToNonHeadquarters } from '../triggers/titles/move';
import { triggered, usedInAttempt } from './actionAbilities';
import { attributes, rowAt, toPlay, shipAttributes, weaponsAndShields, when, inRegion, otherEnd } from '../modifiers/builders';
import { counted } from '../modifiers/model';
import { crewPersonnel, hasAffiliation, hasIcon, isPersonnel, printedOf } from '../modifiers/words';
import {
  allConditions,
  commands,
  type Condition,
  attemptedThisMissionThisTurn,
  missions,
  missions as viewMissions,
  thisMissionNotFlippedThisTurn,
  thisMissionShowsBack,
  thisMissionShowsFront,
} from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustCommand, PLAYED, WHILE, selfGain, ABOUT_TO_MOVE, groupAttemptGain } from './modifierAbilities';
import { playDownload, threeFerengi } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
import { MINUS } from '../costModels/titles/common';
import { forEachChosen, PTOL_REVEALS } from '../costModels/titles/opponentCost';
import { completedMissionModel, tristanAdams } from '../costModels/titles/completedMission';
import { costAction, costRule } from './costAbilities';
import { hostRule, ownPlaceRule } from './placeAbilities';
import { idsAtDestination, isStarfleet } from '../costModels/titles/tableUse';
import { mayCostModel } from '../costModels/titles/mayCost';
import { preventAboutTo, preventRevealed, takesAllFacing, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { SKILL_INDEX } from '../dilemmaBot/requirements';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { namedFacedThisTurn } from '../triggers/titles/reveal';

const MERIDIAN_FRONT = 'At the end of your turn, if your personnel attempted this mission this turn, flip this mission.';
const MERIDIAN_BACK = 'At the end of your turn, if this mission has not flipped this turn, flip this mission.';

// Its current points (#2926), the view's, which the missions' `points` rows change.
const points = (mission: { points: number }) => mission.points;

const GEORDI_ORDER =
  "If this personnel is present with your personnel who has a cost of 4 or more and he is aboard your [TNG] ship, return him to his owner's hand to place that ship at your mission.";

// Rebuilding the Fleet's play requirement (#2639): an unstopped personnel with 2 Engineer, or one with 2 Medical. Two
// personnel with one each, or one personnel with one of each, do not meet it. `commands` counts the two selections
// together, so one of either meets it.
const REBUILDING_THE_FLEET_REQUIREMENT: Condition = commands(
  [
    commandedPersonnel({ where: (p) => (p.skills[SKILL_INDEX.engineer] ?? 0) >= 2 }),
    commandedPersonnel({ where: (p) => (p.skills[SKILL_INDEX.medical] ?? 0) >= 2 }),
  ],
  'a personnel with 2 Engineer or 2 Medical',
  { text: 'you must command a personnel with 2 Engineer or a personnel with 2 Medical' },
);

export const RTS: CardDefinition[] = [
  // "At the end of each of your turns" (#2190), a "may": one card of the discard pile on top of the draw deck, no
  // shuffle. The clause quotes the card data, typo and all. The play requirement is not modelled.
  defineCard('Duranja', [
    triggered(
      { turn: 'end' },
      triggerRow(
        'At the end of each of your turns, you make take a card from your discard pile and place it on top of your deck.',
        'core',
        { kind: 'turnEnding' },
        [fromDiscardToDeckTop()],
        { may: true },
      ),
    ),
  ]),
  defineCard('Sendrii System Seek Savior', [
    // Mandatory, with no "may": the chip stands in the mandatory stage, with Skip, and Pass leaves it (#2149). The name
    // is kept on the mission card. Its completion clause reads an opponent's personnel, which the solo table has none of.
    triggered(
      { turn: 'start' },
      triggerRow('At the start of your first turn, name a personnel.', 'mission', { kind: 'turnStarted', where: firstTurn }, [
        nameCard({ kind: 'cardTitle', types: ['personnel'] }),
      ]),
    ),
  ]),
  defineCard('Wormhole Terminus Protect Wormhole', [
    modifier(
      'When a ship is about to move between this mission and a Region: Bajor System mission, do not add 2 to the span total of those missions.',
      ABOUT_TO_MOVE,
      rowAt('moveMission', 'move', { quadrantWaiver: (m) => inRegion(otherEnd(m), 'bajor system') }),
    ),
  ]),
  defineCard('Nador Curious Commander', [
    // Nador, an [AU] personnel, is +1 himself.
    modifier(
      'While you have completed a mission worth 40 or more points, each [AU] personnel present is attributes +1.',
      WHILE,
      rowAt(
        'group',
        'group',
        attributes(
          when(
            ({ view, target }) =>
              isPersonnel(target) && hasIcon(target, 'au') && viewMissions(view, { completed: true }).some((m) => points(m) >= 40),
            1,
          ),
        ),
      ),
    ),
    costAction(
      'When you play this personnel, if you have completed a mission requiring Officer or Treachery, he is cost -4.',
      completedMissionModel('Nador Curious Commander', 'Nador', 'Officer', 'Treachery'),
    ),
  ]),
  defineCard('Bird-of-Prey', [
    modifier(
      'This ship is Range +1 for each [Rom] personnel aboard who has a cost of 4 or more (Limit +3). This ship is Weapons +1 and Shields +1 for each [Pa][Rom] personnel aboard (Limit +3).',
      ALWAYS,
      rowAt('self', 'self', {
        range: counted(
          ({ source }) => crewPersonnel(source).filter((p) => hasAffiliation(p, 'romulan') && printedOf(p, 'cost') >= 4).length,
          1,
          3,
        ),
        ...weaponsAndShields(
          counted(({ source }) => crewPersonnel(source).filter((p) => hasIcon(p, 'pa') && hasAffiliation(p, 'romulan')).length, 1, 3),
        ),
      }),
    ),
  ]),
  defineCard('A. G. Robinson Prototype Captain', [
    modifier(
      'Each of your [SF] ships is attributes +1.',
      ALWAYS,
      rowAt(
        'commanded',
        'shipsOnRows',
        shipAttributes(({ target }) => (hasAffiliation(target, 'starfleet') ? 1 : 0)),
      ),
    ),
    costAction(
      'When you play this personnel, if you have completed a mission requiring Astrometrics or Navigation, he is cost -4.',
      completedMissionModel('A. G. Robinson Prototype Captain', 'A. G. Robinson', 'Astrometrics', 'Navigation'),
    ),
  ]),
  defineCard('Coordinated Counterattack', [mustCommand('event', 6, '[TOS]')]),
  defineCard('Defensive Upgrades', [mustCommand('event', 6, '[DS9]')]),
  defineCard('Noble Intentions', [
    mustCommand('event', 6, '[SF]'),
    // "Plays in your core." (#2512) A play of the player's (#1904), "When you play" (Glossary › playing a card, steps
    // 8–9, p. 18). The discard of the top card is the use's cost: "to" separates a cost from its effect (Glossary ›
    // actions, p. 15). "Of a different species" is a download of no species of the played personnel
    // (`notSpeciesOfPlayed`), and a Human [SF] play still offers it, just not the draw. The draw (`ifPicked`,
    // `andPlayed`) needs both personnel non-Human, and none with no card downloaded. It runs with the download, an
    // automatic step: a "may" draw of one card the player would decline only with an empty deck, where it draws none.
    // [SF] is the Starfleet affiliation (`isStarfleet`), not an icon.
    triggered(
      { when: 'play.played' },
      triggerRow(
        'When you play a [SF] personnel, you may discard the top card of your deck to download a personnel of a different species. If neither of those personnel are Human, you may draw a card. You may do this only once each turn.',
        'core',
        { kind: 'played', where: (event) => event.type === 'personnel' && isStarfleet(event.traits?.affiliation ?? '') },
        [
          {
            kind: 'download',
            of: {
              kind: 'test',
              test: [{ types: ['personnel'] }],
              testText: 'a personnel of a different species',
              notSpeciesOfPlayed: true,
            },
            upTo: 1,
            to: { kind: 'hand' },
            may: true,
          },
          shuffle(),
          drawIfPicked([{ notSpecies: ['human'] }], 1, true),
        ],
        { may: true, limit: ONCE_EACH_TURN, useCost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 1 } }] },
      ),
    ),
  ]),
  // "Order - If this personnel is present with your personnel who has a cost of 4 or more and he is aboard your [TNG]
  // ship, return him to his owner's hand to place that ship at your mission." (#2021) "That ship" is the one he was
  // aboard when he returned to hand; "your mission" is any mission of the player's but the one the ship is at. The
  // condition is shown, not checked.
  defineCard('Geordi La Forge Battleship Engineer', [
    {
      clause: `Order - ${GEORDI_ORDER}`,
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: GEORDI_ORDER,
          condition: {
            kind: 'unchecked',
            needs: 'a check of his crew and his ship',
            text: 'this personnel is present with your personnel who has a cost of 4 or more and he is aboard your [TNG] ship',
          },
          cost: [{ kind: 'return', of: { kind: 'thisCard' } }],
          steps: [placeShip('your mission')],
        },
      },
    },
  ]),
  defineCard('Brunt Acting Grand Nagus', [
    // "When you play this personnel, if you command a mission worth 40 or more points and three [Fer] personnel,
    // score 5 points." His cost clause is a cost model (`completedMission.ts`).
    whenPlayed(
      'When you play this personnel, if you have completed a mission requiring Acquisition or Treachery, he is cost -4. When you play this personnel, if you command a mission worth 40 or more points and three [Fer] personnel, score 5 points.',
      {
        steps: [score(5)],
        condition: {
          kind: 'table',
          holds: (r) => missions(r, { where: (m) => m.type !== '' && m.points >= 40 }).length > 0 && threeFerengi.holds(r),
          text: () => 'you command a mission worth 40 or more points and three [Fer] personnel',
        },
        text: 'Score 5 points.',
      },
    ),
    costAction(
      'When you play this personnel, if you have completed a mission requiring Acquisition or Treachery, he is cost -4.',
      completedMissionModel('Brunt Acting Grand Nagus', 'Brunt', 'Acquisition', 'Treachery'),
    ),
  ]),
  defineCard("Bridge Officer's Test", [
    // An interrupt (#2397, batch 1 of #2361), offered from the hand on a dilemma's pending stop that takes every
    // unstopped personnel facing it (`takesAllFacing`), one of whom has 2 Leadership or more (printed). "The opponent on
    // your left" of the solo table is the bot, which chooses at random as its dilemmas select (Glossary › selections,
    // p. 19): the cost kills one of the unstopped attempting personnel at random, which the page rolls before the
    // dispatch (`withShuffleOrders`), as Empok Nor's kill (`randomAboutToFace`). The use then prevents the whole dilemma
    // (`instead: 'overcome'`): the Resolve overcomes it with no further effect and puts it beneath the mission. "Prevent"
    // response actions "can be taken before or after any action of the dilemma"; "All interrupt response actions are
    // optional." (Glossary › actions › Response actions, p. 15) A game by hand has no pending dilemma action, so no offer.
    preventAboutTo(
      'When your personnel with 2 Leadership is facing a dilemma and that dilemma is about to stop all of your personnel, the opponent on your left chooses a personnel present. Kill that personnel to prevent and overcome that dilemma.',
      'hand',
      ['stop'],
      (event, { view }) =>
        takesAllFacing(event, view) && event.cards.some((c) => (unstoppedPersonnel(view, c.id)?.skills[SKILL_INDEX.leadership] ?? 0) >= 2),
      [{ kind: 'kill', of: { kind: 'randomAboutToFace' } }],
      { instead: 'overcome' },
    ),
  ]),
  defineCard('Tristan Adams Deranged Psychiatrist', [
    // "…if you command a completed mission requiring Anthropology or Treachery, he is cost -4." (#1749)
    costAction(
      'You may play this personnel at cost +2 to name a dilemma.',
      tristanAdams('Tristan Adams Deranged Psychiatrist', 'Tristan Adams', 'Anthropology', 'Treachery'),
    ),
    // The prevention of the named dilemma (#1761, #2141): his `nameDilemma` choice keeps the name and its turn on his
    // card, so a copy that named nothing prevents nothing. Mandatory, with no limit: "each copy".
    preventRevealed('Each copy of that dilemma this personnel faces this turn is prevented and overcome.', 'self', namedFacedThisTurn),
  ]),
  defineCard('Kathryn Janeway Regretful Leader', [
    costAction(
      'When you play this personnel, if you have completed a mission requiring Engineer or Science, she is cost -4.',
      completedMissionModel('Kathryn Janeway Regretful Leader', 'Kathryn Janeway', 'Engineer', 'Science'),
    ),
    // (#2848) "Each player may": the player's half only. The opponent's is not reachable on the solo table (#2242).
    whenPlayed(
      'When you play this personnel, each player may download an equipment card or a Temporal card.',
      playDownload('an equipment card or a Temporal card', { types: ['equipment'] }, { keywords: ['temporal'] }),
    ),
  ]),
  defineCard('William Ross "Temporary" Ally', [
    costAction(
      'When you play this personnel, if you have completed a mission requiring Diplomacy or Officer, he is cost -4.',
      completedMissionModel('William Ross "Temporary" Ally', 'William Ross', 'Diplomacy', 'Officer'),
    ),
    selfGain('While facing a dilemma, this personnel gains Intelligence and Treachery.', {
      span: 'facingDilemma',
      skills: ['Intelligence', 'Treachery'],
    }),
  ]),
  defineCard('Shakaar Edon First Minister of Bajor', [
    costAction(
      'When you play this personnel, if you have completed a mission requiring Anthropology or Leadership, he is cost -4.',
      completedMissionModel('Shakaar Edon First Minister of Bajor', 'Shakaar Edon', 'Anthropology', 'Leadership'),
    ),
    // (#2943) A completion of a mission of 40 points or more, read from the slot's printed points. "Each of your stopped
    // [Baj] personnel": every one the player commands, anywhere, with no pick, as Savar Alien Pawn's `each`.
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When your personnel complete a mission worth 40 or more points, you may unstop each of your stopped [Baj] personnel.',
        'table',
        { kind: 'missionCompleted', mission: { where: (m) => m.points >= 40 } },
        [unstop(0, 'stopped [Baj] personnel', [{ types: ['personnel'], affiliations: ['bajoran'] }], { each: true })],
        { may: true },
      ),
    ),
  ]),
  defineCard('Karl Jaeger', [
    costAction(
      "You may play this personnel at cost +2 to examine and remove four cards in a player's discard pile from the game.",
      mayCostModel(2, 'Remove four cards'),
    ),
  ]),
  defineCard('Nagata', [
    costAction(
      'You may play this personnel at cost +1 to draw three cards for each headquarters mission the opponent on your left commands, then place three cards from hand on the bottom of your deck.',
      mayCostModel(1, 'Draw cards'),
    ),
  ]),
  defineCard('Ptol', [
    // In a bot game the table holds the opponent's dilemma pile (#1738): the play reveals its top four,
    // counts the dual dilemmas and puts the four on the bottom of the pile. Elsewhere the player counts.
    // The whole clause is quoted here (#2839): this one ability does the reveal and the place on the bottom, with no
    // second reveal. "In any order" is not modelled: the four go to the bottom in the order they were revealed.
    costAction(
      "When you play this personnel, reveal four cards from the top of an opponent's dilemma pile. This personnel is cost -1 for each dual dilemma revealed. Place the revealed cards on the bottom of the owner's dilemma pile in any order.",
      {
        family: 'ownCost',
        playCost: (play, facts) => {
          const pile = facts.opponentDilemmaPile;
          if (!pile) return forEachChosen(1, 4, 'Dual dilemmas revealed', `${MINUS}1 for each dual dilemma of four revealed`)(play);
          const revealed = pile.slice(0, PTOL_REVEALS);
          const duals = revealed.filter((c) => c.dilemmaType === 'd').length;
          const cards = revealed.length === 1 ? 'card' : 'cards';
          return {
            cost: Math.max(0, play.printed - duals),
            reason: `${duals} dual ${duals === 1 ? 'dilemma' : 'dilemmas'} of ${revealed.length} ${cards} revealed, put on the bottom of the dilemma pile`,
            ...(revealed.length ? { reveal: { ids: revealed.map((c) => c.id) } } : {}),
          };
        },
      },
    ),
  ]),
  defineCard('Nathan Samuels Earth Minister', [
    // "When you play a non-Human [SF] personnel at this mission, you may stop this personnel to make that
    // personnel cost -2."
    costAction('When you play a non-Human [SF] personnel at this mission, you may stop this personnel to make that personnel cost -2.', {
      label: 'Nathan Samuels',
      family: 'standingRule',
      usesForPlay: (play, facts) =>
        play.type === 'personnel' && isStarfleet(play.affiliation ?? '') && !(play.species ?? []).includes('human')
          ? idsAtDestination('Nathan Samuels Earth Minister', play, facts).map((id) => ({ id, amount: 2, effect: 'stop' as const }))
          : [],
    }),
  ]),
  defineCard('Morak Pilgrim Cynic', [
    selfGain('While this personnel is facing a dilemma at a [DQ] mission he gains Security, Transporters, and Treachery.', {
      span: 'facingDilemma',
      skills: ['Security', 'Transporters', 'Treachery'],
      mission: { quadrant: 'd' },
    }),
  ]),
  // (#2153) Not modelled: "This ship is Range -1 for each Human aboard." and "When a Damage card is placed on this ship,
  // you may download a [SF] card."
  defineCard('NX-Prototype', [
    triggered(
      { when: 'ship.moved' },
      triggerRow(
        'When this ship moves to a non-headquarters mission, you may download a Damage card and place it on this ship.',
        'self',
        { kind: 'shipMoved', self: true, where: movesToNonHeadquarters },
        [
          {
            kind: 'download',
            of: { kind: 'test', test: [{ damage: true }], testText: 'a Damage card' },
            upTo: 1,
            to: { kind: 'onThis' },
            may: true,
          },
          shuffle(),
        ],
        { may: true },
      ),
    ),
  ]),
  // A mission of two faces (#2189), one row each, offered while its face shows. Both clauses are mandatory. The front's
  // flip shows the back, whose "has not flipped this turn" then fails, so the mission turns over once a turn at most.
  // Trialus Stabilize Cascade Reaction's "your {Meridian} cannot flip from the front side" is not modelled.
  defineCard('Meridian Explore Extradimensional World', [
    triggered(
      { turn: 'end' },
      triggerRow(MERIDIAN_FRONT, 'mission', { kind: 'turnEnding' }, [flipThisMission()], {
        condition: allConditions(thisMissionShowsFront(), attemptedThisMissionThisTurn()),
      }),
    ),
    triggered(
      { turn: 'end' },
      triggerRow(MERIDIAN_BACK, 'mission', { kind: 'turnEnding' }, [flipThisMission()], {
        condition: allConditions(thisMissionShowsBack(), thisMissionNotFlippedThisTurn()),
      }),
    ),
  ]),
  defineCard('Rebuilding the Fleet', [
    // The play requirement (#2639), as Coordinated Attack's (#2403).
    modifier(
      'To play this interrupt, you must command a personnel with 2 Engineer or a personnel with 2 Medical.',
      PLAYED,
      toPlay(REBUILDING_THE_FLEET_REQUIREMENT),
    ),
    // The order (#2639), used from the hand (Rulebook v4, 2. Execute Orders, p. 10: "This includes playing interrupts").
    // One stage: each personnel and ship of the discard pile into the deck, with no pick, the shuffle, then the draw of
    // the ships of cost 6 or more the discard pile held as the stage started, the count made before the shuffle (limit
    // 6). Rebuilding the Fleet stays in the resolving zone while its steps run (#2595) and is no personnel or ship, so it
    // is not shuffled in. "Each player": only the player's own half, since the bot has no discard pile, deck or hand
    // (#2242, #2443).
    ordered({
      text: 'Each player counts the number of ships costs 6 or more in his or her discard pile. Then each player shuffles each personnel and ship from his or her discard pile into his or her deck and draws cards equal to the number of ships counted (limit 6).',
      cost: [],
      condition: { kind: 'table', ...REBUILDING_THE_FLEET_REQUIREMENT },
      steps: [
        {
          kind: 'take',
          of: {
            kind: 'eachFromSource',
            source: { kind: 'discardPile' },
            test: [{ types: ['personnel'] }, { types: ['ship'] }],
            testText: 'personnel and ship',
          },
          to: { kind: 'drawDeck' },
        },
        shuffle(),
        drawPerDiscardCard([{ types: ['ship'], costAtLeast: 6 }], 6),
      ],
    }),
  ]),
  defineCard('Improved Scenery', [
    // An interrupt's order (#2604), in a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is
    // the bot's, "an opponent's dilemma pile" (#2242). Its use plays it (Rulebook v4, 2. Execute Orders, p. 10) and
    // removes it from the game (Glossary › remove from the game, p. 19). The cost is what comes before "to" (Glossary ›
    // actions, p. 15): one card of the hand at random, never this one, rolled on the page. The examine shows the player as
    // many of the top dilemmas as the printed cost of that card (`discardedCost`), and returns them where they came from
    // (Glossary › examine, p. 17); with fewer there, those there are (Glossary › actions › Effects, p. 15).
    ordered({
      text: "Discard a random card from hand to examine a number of dilemmas on the top of an opponent's dilemma pile equal to the cost of the discarded card. Remove this interrupt from the game.",
      cost: [{ kind: 'discard', of: { kind: 'randomFromHand' } }],
      steps: [examineCards({ kind: 'dilemmaPileTop', count: { kind: 'discardedCost' } })],
      needsOpponentDilemmaPile: true,
      removeFromGame: true,
    }),
  ]),
  defineCard('Kira Nerys Lela', [
    // (#2903) The take shows the card: "Whenever you take a card from your discard pile, you must reveal that card to all
    // players" (Glossary › discarding, p. 17). "You may": the take has a Skip, which takes nothing.
    whenPlayed('When you play this personnel, you may take a card from your discard pile into hand.', {
      steps: [{ ...fromDiscardToHand(1, 'card', [{}]), may: true }],
      text: 'You may take a card from your discard pile into hand.',
    }),
  ]),
  defineCard('U.S.S. Bellerophon Conference Host', [
    // (#2909) A place of the hand aboard the played ship, 0 or 1 [DS9] personnel with Diplomacy, as U.S.S. Voyager Home
    // Away From Home's. A place is no play (Glossary › play and place, p. 18), so no cost is paid.
    whenPlayed('When you play this ship, you may place a [DS9] Diplomacy personnel from your hand aboard this ship.', {
      steps: [
        {
          kind: 'place',
          of: {
            kind: 'fromHand',
            count: 1,
            upTo: true,
            test: [{ types: ['personnel'], icons: ['[ds9]'], skills: ['diplomacy'] }],
            text: 'a [DS9] Diplomacy personnel',
          },
          to: { kind: 'aboardThis' },
        },
      ],
      text: 'You may place a [DS9] Diplomacy personnel from your hand aboard this ship.',
    }),
  ]),
  defineCard("T'Les Syrrannite", [
    // (#2949) Step 1.b of the attempt, "your personnel begin a mission attempt" (Glossary › attempting missions, p. 16):
    // offered while she is among the attempting personnel at a mission worth 40 or more points. The use names one
    // unstopped personnel present with her (`presentSubject`, Other Important Rules › Present, p. 13), herself too, who
    // gains the keyword Dissident on the table's `turnTimed`, which the next turn clears: "until the end of this turn".
    triggered(
      { when: 'attempt.begins' },
      triggerRow(
        'When this personnel begins a mission attempt at a mission worth 40 or more points, you may choose a personnel present. That personnel gains Dissident until the end of this turn.',
        'table',
        {
          kind: 'attemptStarted',
          where: (event, { view, source }) =>
            !!source && event.personnel.includes(source.id) && (view.missions[event.missionIndex]?.points ?? 0) >= 40,
        },
        [
          {
            kind: 'modify',
            of: { kind: 'presentSubject' },
            changes: {},
            gainsKeywords: ['dissident'],
            text: 'that personnel gains Dissident until the end of this turn',
          },
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Kohlar Pilgrim Commander', [
    // (#2966) Each Klingon of his attempting group, he too, while the attempted mission is a [DQ] mission (Glossary ›
    // attempting missions, p. 16).
    groupAttemptGain('While this personnel is attempting a [DQ] mission, each of your Klingon personnel present is attributes +1.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      mission: { quadrant: 'd' },
      to: { traits: ['klingon'] },
    }),
  ]),
  defineCard("T'Greth Pilgrim Contender", [
    // (#3019, 13b-2 of #2758) "When a card is to be chosen by random selection, shuffle together all eligible cards …"
    // (Glossary › selections, p. 19): offered while he faces the dilemma at a [DQ] mission, so is among its eligible
    // personnel, before the dilemma's first action, as Remata'Klan's. Each use destroys an Assault event, the cost, and
    // leaves one Klingon personnel present, himself too, out of the random selections of the faced dilemma's own text until
    // that dilemma ends (`excludeChosen`). Not modelled: a selection that he is not eligible for.
    usedInAttempt({
      text: 'While this personnel is eligible for a random selection at a [DQ] mission, you may destroy your Assault event to exclude one of your Klingon personnel present from that selection.',
      label: 'Exclude from random selections',
      window: 'facingDilemma',
      mission: { quadrant: 'd' },
      who: [{ types: ['personnel'], species: ['klingon'] }],
      cost: [
        { kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'], keywords: ['assault'] }], text: 'your Assault event' } },
      ],
      steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma' }],
    }),
  ]),
  defineCard('Rokassa Tampering Vessel', [
    modifier(
      'While your corresponding Commander is aboard this ship, each [Car] personnel aboard this ship gains [AU].',
      WHILE,
      rowAt('shipRow', 'crew', { icons: { who: { affiliation: 'cardassian' }, gain: ['[au]'], commanderAboard: true } }),
    ),
  ]),
  defineCard('Nudios Reestablish Neural Cooperative', [
    // (#2822) 0 to 3 personnel of the species Borg, "in any order": the order picked, the last one at the very bottom.
    onThisCompleted(
      'When you complete this mission, you may take up to three Borg from your discard pile and place them on the bottom of your deck in any order.',
      [fromDiscardToDeckBottom('up to three Borg', [{ types: ['personnel'], species: ['borg'] }], 3)],
      { may: true },
    ),
  ]),
  defineCard('Monac Shipyards Honor the Fallen', [
    // (#2823) The removal of a personnel of the discard pile is the use's cost, paid before the effect; the effect is the
    // verb restore Range of each ship the player commands (`restoreRange`), so a ship that used none is unchanged.
    onThisCompleted(
      'When you complete this mission, you may remove a personnel in your discard pile from the game to restore all Range your ships have used this turn.',
      [{ kind: 'restoreRange', of: { kind: 'commandedShips', test: [{ types: ['ship'] }] } }],
      {
        may: true,
        useCost: [{ kind: 'remove', of: { kind: 'fromDiscardPile', test: [{ types: ['personnel'] }], text: 'a personnel' } }],
      },
    ),
  ]),
  defineCard('Assimilated Transport', [
    // (#2841) In a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's. The personnel
    // the player commands and the bot owns (`notOwned`, `ownerOf`) aboard this ship pay the cost, stopped ones too: "When
    // your card is stopped, you do not "lose command" of that card" (Glossary › stopped, p. 19). The three dilemmas go
    // beneath the mission the ship is at (`here`), which is overcoming them (Glossary › dilemmas, p. 17); a shorter pile
    // places those it holds (Glossary › actions › Effects, p. 15).
    ordered({
      text: "Kill six personnel you command but do not own aboard this ship to place the top three dilemmas of the opponent on your left's dilemma pile beneath this mission. You may do this only if the ship is at one of your non-headquarters missions.",
      cost: [
        {
          kind: 'kill',
          of: {
            kind: 'yourPersonnelAboard',
            thisShip: true,
            count: 6,
            notOwned: true,
            test: [{ types: ['personnel'] }],
            text: 'six personnel you command but do not own aboard this ship',
          },
        },
      ],
      steps: [
        {
          kind: 'place',
          of: { kind: 'dilemmaPileTop', count: 3 },
          to: { kind: 'beneathMission', atText: 'this mission', here: true, notHeadquarters: true },
        },
      ],
      needsOpponentDilemmaPile: true,
      offeredWhile: {
        holds: (r, at) => at?.missionIndex !== undefined && missions(r, { index: at.missionIndex, headquarters: false }).length > 0,
        text: () => 'this ship is at one of your non-headquarters missions',
      },
    }),
  ]),
  // I.K.S. Voq'leng Ship of Prophecy (#3072, #3074): both clauses are read from the game text (`playPlaces/parse.ts`). "No
  // other [AQ] missions" counts every mission the player commands, completed or not.
  defineCard("I.K.S. Voq'leng Ship of Prophecy", [
    ownPlaceRule("While you command {Qo'noS} and no other [AQ] missions, you may play this ship at your [DQ] mission.", WHILE),
    hostRule('While this ship is at a [DQ] mission, you may play [Kli] personnel and equipment aboard this ship.', WHILE),
  ]),
];
