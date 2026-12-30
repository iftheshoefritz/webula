// The card definitions of CL, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { triggerRow } from '../triggers/model';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import {
  changeDraw,
  changeSpend,
  download,
  drawIfPicked,
  drawPerCommanded,
  fromDiscardToHand,
  losePoints,
  removeDamage,
  returnRandomPresent,
  revealCards,
  shuffle,
  shuffleDilemmaPile,
  stopThis,
} from '../effectSteps';
import {
  attributes,
  rowAt,
  shipAttributes,
  toPlay,
  when,
  isHeadquartersCard,
  movesBetween,
  otherEnd,
  quadrantOf,
  subtractWhen,
} from '../modifiers/builders';
import { hasAffiliation, hasWholeIcon, rowIsNamed } from '../modifiers/words';
import { inOneGroup, presentWithSource, preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import {
  commands,
  commandsNone,
  completedMissions,
  drawDeckHolds,
  firstCompletedMissionType,
  firstCompletedMissionWas,
  missions as viewMissions,
  personnel,
  scoreAtLeast,
  type Condition,
} from '../tableView';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { ONCE_EACH_TURN } from '../useLimit';
import { killedAtEndOfTurn } from '../triggers/titles/delayed';
import { defineCard, type CardDefinition } from './model';
import { NO_HEADQUARTERS, reportsToRule } from './placeAbilities';
import { groupFacingGain, modifier, ON_PLACE, PLAYED, WHILE, selfGain, skillLoss, ABOUT_TO_MOVE } from './modifierAbilities';
import { playDownload, titled } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
import { SKILL_INDEX } from '../dilemmaBot/requirements';
import { costAction } from './costAbilities';
import { forEachHere } from '../costModels/titles/ownCostPlace';
import { own, withRows } from '../costModels/rows';

// A Long Road's play requirement (#2603): an unstopped personnel with the skill Navigation.
// Kes Curious Ocampa's condition (#3099): a completed planet mission, which on the solo table the player commands.
const COMMANDS_COMPLETED_PLANET: Condition = completedMissions({
  query: { type: 'p' },
  text: 'you command a completed planet mission',
});

const A_LONG_ROAD_REQUIREMENT: Condition = commands(commandedPersonnel({ skill: 'navigation' }), 'a Navigation personnel', {
  text: 'you must command a Navigation personnel',
});

// And Raise You's play requirement (#2645): three unstopped [Voy] personnel.
const AND_RAISE_YOU_REQUIREMENT: Condition = commands(commandedPersonnel({ icon: '[voy]' }), '[Voy] personnel', {
  min: 3,
  text: 'you must command three [Voy] personnel',
});

export const CL: CardDefinition[] = [
  defineCard('Joe Carey Next In Line', [
    // The dilemmas beneath the attempted mission as the bot builds its attempt (#2964): one overcome and placed there
    // during the attempt does not lower the count the attempt began with.
    selfGain(
      'While this personnel is attempting a mission, if there are three or less dilemmas beneath that mission, he is attributes +1.',
      {
        span: 'attemptingMission',
        attrs: { integrity: 1, cunning: 1, strength: 1 },
        mission: { maxBeneath: 3 },
      },
    ),
  ]),
  defineCard('Columbia The Second Warp Five Ship', [
    modifier(
      'While the first mission you completed this game was a space mission, this ship is attributes +1.',
      WHILE,
      rowAt(
        'self',
        'self',
        shipAttributes(({ view }) => (firstCompletedMissionType(view) === 's' ? 1 : 0)),
      ),
    ),
    // A ship's ability (#2788, source `group`): offered while Columbia is the attempting ship, one offer per unstopped
    // personnel of its crew. A personnel of the ship in an away team on a planet is not "aboard this ship".
    usedInAttempt({
      text: 'While a personnel aboard this ship is facing a dilemma, you may discard a card from hand to have that personnel gain Astrometrics or Science until the end of the mission attempt.',
      label: 'Gain Astrometrics or Science',
      window: 'facingDilemma',
      source: 'group',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'oneOf',
            of: [
              { kind: 'namedSkill', skill: 'Astrometrics' },
              { kind: 'namedSkill', skill: 'Science' },
            ],
          },
          until: 'attempt',
        },
      ],
    }),
  ]),
  // Both clauses are mandatory (#2190). The end's "lose 5 points" is `score` with -5, offered only with a score of 5 or
  // more. The play requirement is not modelled.
  defineCard('A Sight for Sore Eyes', [
    triggered(
      { turn: 'start' },
      triggerRow('At the start of each of your turns, score 5 points.', 'core', { kind: 'turnStarted' }, [{ kind: 'score', points: 5 }]),
    ),
    triggered(
      { turn: 'end' },
      triggerRow(
        'At the end of each of your turns, if you have at least 5 points, lose 5 points.',
        'core',
        { kind: 'turnEnding' },
        [losePoints(5)],
        {
          condition: scoreAtLeast(5),
        },
      ),
    ),
  ]),
  defineCard('Cavit Apprehensive First Officer', [
    // (#2197) The change lasts the attempt, not "until the end of the turn": when the attempt ends he is killed or
    // stopped, and a stopped personnel's attributes are not used (Glossary › stopped, p. 20).
    usedInAttempt({
      text: 'While this personnel is attempting a [DQ] mission, you may make him attributes +3 until the end of the turn. If you do this and fail this mission attempt, kill this personnel. Otherwise he is stopped. You may do this only once each turn.',
      label: 'Attributes +3',
      mission: { quadrant: 'd' },
      limit: ONCE_EACH_TURN,
      steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(3) }],
    }),
    // Beside the ability, as the delayed kills of #1835 are: offered only when he used it in the attempt that ends
    // (`afterAbility`). The fail's event comes after the stop of 5.c (Glossary › attempting missions, p. 16).
    triggered(
      { when: 'attempt.failed' },
      {
        ...triggerRow('If you do this and fail this mission attempt, kill this personnel.', 'table', { kind: 'attemptFailed' }, [], {
          useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }],
        }),
        afterAbility: 0,
      },
    ),
    triggered(
      { when: 'mission.completed' },
      {
        ...triggerRow('Otherwise he is stopped.', 'table', { kind: 'missionCompleted' }, [], {
          useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }],
        }),
        afterAbility: 0,
      },
    ),
  ]),
  defineCard('Rachel Garrett Displaced Captain', [
    // (#2784, part 5c of #2764) A response to her stop by a dilemma, not a prevent: the stop stands, as Shran In Archer's
    // Debt's. Mandatory, with no "may". "Your personnel present" is the others of her away team or crew who are not
    // stopped, never herself: "You cannot use another card's text to affect one of your stopped personnel or ships."
    // (Glossary › stopped, p. 20) With none left, no one returns.
    triggered(
      { when: 'stopped' },
      triggerRow(
        "When this personnel is stopped by a dilemma, randomly return one of your personnel present to his or her owner's hand.",
        'self',
        { kind: 'stopped', self: true, byDilemma: true },
        [returnRandomPresent()],
      ),
    ),
  ]),
  defineCard('Larson Security Team Member', [
    // (#2784, part 5c of #2764) After any stop, by a dilemma or not, of one of the player's [Voy] personnel other than
    // Larson, who was in his away team or crew when the stop came (`inOneGroup`, Other Important Rules › Present, p. 13).
    // Mandatory, with no "may". Larson must be unstopped: "You cannot use the game text … of any of your personnel …
    // that are stopped" (Glossary › stopped, p. 20). So the stop of 5.c, which stops the whole group in one event with
    // him in it, gives no offer.
    triggered(
      { when: 'stopped' },
      triggerRow(
        'When your [Voy] personnel present is stopped, stop this personnel.',
        'table',
        {
          kind: 'stopped',
          where: (event, { view, source }) =>
            !!unstoppedPersonnel(view, source?.id) &&
            event.cards.some((c) => {
              const p = personnel(view, { unstopped: false }).find((q) => q.id === c.id);
              return !!p && p.id !== source?.id && hasWholeIcon(p, '[voy]') && inOneGroup(view, source?.id, p.id);
            }),
        },
        [stopThis()],
      ),
    ),
  ]),
  defineCard("Caretaker's Array Protect Ocampa", [
    // The card data spells the clause two ways: "At the start ofyour turn, …" (the CL and Promo rows) and "At the start
    // of your turn, …" (the MAH row). The ability quotes the words both share, so it models the clause of every copy;
    // the row, which the chip and the log show, reads as the MAH row. The discard is the use's cost (#2150); the
    // download goes to the hand.
    {
      ...triggered(
        { turn: 'start' },
        triggerRow(
          'At the start of your turn, you may discard a card from hand to download {Finding Our Way}.',
          'mission',
          { kind: 'turnStarted' },
          [download(1, '{Finding Our Way}', [titled('Finding Our Way')]), shuffle()],
          { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
        ),
      ),
      clause: 'you may discard a card from hand to download {Finding Our Way}.',
    },
    // (#2863) Read where a place puts a ship "at your [HQ] mission" (`placeShipMissionsOf`), Enduring Love's today: the
    // player may pick this mission beside each headquarters mission. A place is no play (Glossary › play and place,
    // p. 18), so this offers no place to play a ship; that is the `reportsTo` of the [Voy] ships.
    modifier(
      'When a card instructs you to place a ship at your [H] mission, that ship may be placed here instead.',
      ON_PLACE,
      rowAt('mission', 'self', { hqPlacement: { types: ['ship'], here: true, text: 'here' } }),
    ),
  ]),
  defineCard('U.S.S. Yangtzee Kiang Modified Transport', [
    // The Range -3 and the order are not modelled.
    modifier(
      'When this ship is about to move between your headquarters mission and a non-headquarters mission, subtract 1 from the Range required.',
      ABOUT_TO_MOVE,
      rowAt(
        'moveShip',
        'move',
        subtractWhen((m) => movesBetween(m, isHeadquartersCard, (c) => !isHeadquartersCard(c)), 1),
      ),
    ),
  ]),
  defineCard('Roganil Nebula Collect Omicron Particles', [
    modifier(
      'When a ship is about to move between this mission and another [DQ] mission, subtract 1 from the Range required.',
      ABOUT_TO_MOVE,
      rowAt(
        'moveMission',
        'move',
        subtractWhen((m) => quadrantOf(otherEnd(m)) === 'd', 1),
      ),
    ),
  ]),
  defineCard('Quark Little Green Man', [
    selfGain(
      'While this personnel is present with a [Pa] personnel, he is attributes +1 and gains Acquisition, Diplomacy, and Treachery.',
      {
        span: 'attemptingMission',
        attrs: { integrity: 1, cunning: 1, strength: 1 },
        skills: ['Acquisition', 'Diplomacy', 'Treachery'],
        partner: { anyOf: [{ icons: ['[pa]'] }], count: 1 },
      },
    ),
  ]),
  defineCard('Tog Lecherous DaiMon', [
    // The cards under the mission of a slot whose mission is Ferenginar. The skill is not modelled here.
    modifier(
      'While you have four or more cards beneath your {Ferenginar}, this personnel is attributes +1 and gains Treachery.',
      WHILE,
      rowAt(
        'self',
        'self',
        attributes(when(({ view }) => viewMissions(view, { titled: 'Ferenginar' }).some((m) => m.underMission.length >= 4), 1)),
      ),
    ),
  ]),
  defineCard('Rata Profiteer', [
    // (#2874) A reveal leaves the card where it came from (Glossary › reveal, p. 19): on top of the deck, so a draw
    // after it takes it. The revealed card is the stage's pick, and the draw runs with the reveal while it is an event.
    // The draw's own "may" is taken, as Noble Intentions' (#2512): the panel's Skip declines the reveal and the draw.
    whenPlayed('When you play this personnel, you may reveal the top card of your deck. If it is an event, you may draw two cards.', {
      steps: [{ kind: 'reveal', of: { kind: 'drawDeckTop', count: 1 }, may: true }, drawIfPicked([{ types: ['event'] }], 2)],
      text: 'You may reveal the top card of your deck. If it is an event, you may draw two cards.',
    }),
  ]),
  defineCard('Erika Hernandez Comparable Captain', [
    modifier(
      'While this personnel is aboard your {Columbia}, that ship is attributes +2.',
      WHILE,
      rowAt(
        'aboard',
        'itsShip',
        shipAttributes(({ target }) => (rowIsNamed(target.row, 'Columbia') ? 2 : 0)),
      ),
    ),
  ]),
  defineCard('Finding Our Way', [
    modifier(
      'To play this event, you must not command a headquarters mission.',
      PLAYED,
      toPlay(commandsNone({ of: 'missions', headquarters: true } as const, { text: 'you must not command a headquarters mission' })),
    ),
    // Read where a place goes to "your headquarters mission" (`headquartersDestinationsOf`), Starbase 718's today: the
    // player may pick a [Voy] ship of theirs beside any headquarters. "Cards an opponent owns cannot prevent or destroy
    // this event." is an opponent clause, not modelled (#1758).
    modifier(
      'When a card instructs you to place a personnel on your headquarters mission, that personnel may be placed aboard your [Voy] ship instead.',
      ON_PLACE,
      rowAt('missionCard', 'any', {
        hqPlacement: { types: ['personnel'], aboard: [{ types: ['ship'], icons: ['[voy]'] }], text: 'your [Voy] ship' },
      }),
    ),
    // "Order - Discard a card from hand to download a [Voy] ship. You may do this only once each turn."
    ordered({
      text: 'Discard a card from hand to download a [Voy] ship. You may do this only once each turn.',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      limit: ONCE_EACH_TURN,
      steps: [download(1, 'a [Voy] ship', [{ types: ['ship'], icons: ['[voy]'] }]), shuffle()],
    }),
  ]),
  // The condition "If this personnel is aboard your ship" is shown and not enforced, like every order condition;
  // not aboard a ship, the order removes nothing (#2019).
  defineCard("B'Elanna Torres Straightforward Engineer", [
    {
      clause:
        'Order - If this personnel is aboard your ship, discard a card from hand to remove a Damage card from that ship. You may do this only once each turn.',
      is: 'action',
      opens: { order: true },
      limit: ONCE_EACH_TURN,
      model: {
        concern: 'order',
        row: {
          text: 'If this personnel is aboard your ship, discard a card from hand to remove a Damage card from that ship. You may do this only once each turn.',
          cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
          limit: ONCE_EACH_TURN,
          steps: [removeDamage()],
        },
      },
    },
  ]),
  defineCard('Daniel Leonard Cautious Admiral', [
    whenPlayed(
      'When you play this personnel, you may download a [SF] ship.',
      playDownload('a [SF] ship', { types: ['ship'], affiliations: ['starfleet'] }),
    ),
  ]),
  defineCard('U.S.S. Enterprise-E Flagship of the Federation', [
    costAction(
      'When you play this ship, for each [TNG] Leadership personnel at this mission, this ship is cost -1.',
      withRows(
        { title: 'U.S.S. Enterprise-E Flagship of the Federation', label: 'U.S.S. Enterprise-E', family: 'ownCost' },
        own(
          forEachHere(
            (p) => p.icons.includes('[tng]') && (p.skills[SKILL_INDEX.leadership] ?? 0) > 0,
            (n) => `${n} [TNG] Leadership personnel`,
          ),
        ),
      ),
    ),
  ]),
  // Kes Curious Ocampa (#3099): a state effect, not a trigger. The rulebook has no timing entry for a "While" that moves
  // a card, so it is a continuous effect with a condition: "They may also create a continuous effect with or without a
  // condition." (Glossary › abilities, p. 15), and "Continuous effects are simply in effect and are not actions."
  // (Glossary › attempting missions, 3.i, p. 16). No response window, no offer, no decline: once the condition holds
  // while she is in play, the reducer places her (`withStateEffects`). A place, not a discard or a kill (Glossary › play
  // and place, p. 18).
  defineCard('Kes Curious Ocampa', [
    {
      clause: "While you command a completed planet mission, place this personnel in her owner's discard pile.",
      is: 'continuous',
      opens: { while: COMMANDS_COMPLETED_PLANET },
      model: {
        concern: 'stateEffect',
        row: {
          condition: COMMANDS_COMPLETED_PLANET,
          steps: [
            { kind: 'place', of: { kind: 'selected', of: { kind: 'thisCard' }, text: 'this personnel' }, to: { kind: 'discardPile' } },
          ],
        },
      },
    },
  ]),
  defineCard('Kathryn Janeway Forceful Captain', [
    selfGain('While this personnel is facing a dilemma at a [DQ] mission, she is attributes +4.', {
      span: 'facingDilemma',
      attrs: { integrity: 4, cunning: 4, strength: 4 },
      mission: { quadrant: 'd' },
    }),
  ]),
  defineCard('Neelix Morale Officer', [
    selfGain('While facing a dilemma at a [DQ] mission, this personnel gains Acquisition and Honor.', {
      span: 'facingDilemma',
      skills: ['Acquisition', 'Honor'],
      mission: { quadrant: 'd' },
    }),
  ]),
  defineCard('Tuvok Chief of Security', [
    // (#2973) "A dilemma's requirements are any skills, attributes, or characteristics that appear in **boldface** in its
    // game text" (Glossary › dilemmas, p. 17): the gain holds only against a dilemma whose own checks read Officer or
    // Security, and adds to that dilemma's checks, not to the mission's requirements after the last one.
    selfGain(
      'While this personnel is facing a dilemma that requires Officer or Security at a [DQ] mission, he is attributes +2 and gains Security.',
      {
        span: 'facingDilemma',
        attrs: { integrity: 2, cunning: 2, strength: 2 },
        skills: ['Security'],
        mission: { quadrant: 'd' },
        dilemmaRequires: ['Officer', 'Security'],
      },
    ),
  ]),
  defineCard('U.S.S. Voyager Home Away From Home', [
    // The deck builder's `reportsto:` value for a deck with no headquarters (#2107), with the cards the ship takes.
    reportsToRule(
      "While you do not command a headquarters mission, you may play this ship at {Caretaker's Array}. While this ship is at a [DQ] mission, you may play [Voy] personnel, [NA] personnel, and equipment aboard this ship.",
      { name: "Caretaker's Array Voyager", label: "Caretaker's Array (Voyager)" },
      NO_HEADQUARTERS,
    ),
    // (#2909) A place of the hand aboard the played ship, 0 to 2 [Voy] personnel. A place is no play (Glossary › play and
    // place, p. 18), so no cost is paid.
    whenPlayed('When you play this ship, you may place up to two [Voy] personnel from your hand aboard this ship.', {
      steps: [
        {
          kind: 'place',
          of: {
            kind: 'fromHand',
            count: 2,
            upTo: true,
            test: [{ types: ['personnel'], icons: ['[voy]'] }],
            text: 'up to two [Voy] personnel',
          },
          to: { kind: 'aboardThis' },
        },
      ],
      text: 'You may place up to two [Voy] personnel from your hand aboard this ship.',
    }),
  ]),
  defineCard('Surprise Snag', [
    // The play requirement (#2645), the cost of the trigger below: the rule check warns on a play while the draw deck holds
    // fewer than three cards, which the cost cannot pay (Play and Draw Cards › Paying Costs, p. 8: "You cannot play these
    // cards unless you pay all of their costs").
    modifier(
      'To play this interrupt, you must discard the top three cards of your deck.',
      PLAYED,
      toPlay(drawDeckHolds(3, { text: 'your deck must hold three cards to discard' })),
    ),
    // Rulebook v4, Glossary › attempting missions, p. 16: "2. Draw Dilemmas a. "When . . . about to draw dilemmas"
    // triggers process." (#2152)
    // The player's own dilemma pile: in a solo game the player draws for the opponent; in a bot game it would be the
    // bot's card, so the row does not listen there.
    // An interrupt: "All interrupt response actions are optional" (Glossary › actions › Response actions, p. 15), so
    // it is an optional offer from the hand; once played its effect is mandatory. Its play requirement, "To play this
    // interrupt, you must discard the top three cards of your deck.", is the use cost: the top three go
    // to the discard pile, and the use plays the interrupt (#2520).
    triggered(
      { when: 'attempt.aboutToDrawDilemmas' },
      triggerRow(
        'When you are about to draw dilemmas, draw one extra dilemma and spend one extra in total cost on dilemmas.',
        'hand',
        { kind: 'aboutToDrawDilemmas', where: (event) => event.bot !== true },
        [changeDraw(1), changeSpend(1)],
        {
          may: true,
          useCost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 3 } }],
        },
      ),
    ),
  ]),
  defineCard("Fajo's Menagerie", [
    // An interrupt's order (#2403), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). The
    // download goes into the hand, as every download of the table, then the shuffle; the draw counts the equipment the
    // player commands in play as it runs (the card selector `commanded`). The downloaded card, in the hand, is not one:
    // "You do not command cards which are in your deck, dilemma pile, hand, or discard pile" (Play and Draw Cards ›
    // Important Game Terms, p. 9). A Hand Weapon is a keyword.
    ordered({
      text: 'Download an equipment card, then draw a card for each non-Hand Weapon equipment you command.',
      cost: [],
      steps: [
        download(1, 'an equipment card', [{ types: ['equipment'] }]),
        shuffle(),
        drawPerCommanded([{ types: ['equipment'], notKeywords: ['hand weapon'] }]),
      ],
    }),
  ]),
  defineCard('And Raise You', [
    // The play requirement (#2645): the rule check warns on a play without it, and it gates the offer below.
    modifier('To play this interrupt, you must command three [Voy] personnel.', PLAYED, toPlay(AND_RAISE_YOU_REQUIREMENT)),
    // Step 1.b of the attempt, "When your personnel begin a mission attempt" (Glossary › attempting missions, p. 16),
    // `attemptStarted`. "An opponent's dilemma pile" is the bot's, so the row listens in a bot game only. An interrupt, so
    // an optional offer from the hand (Glossary › actions › Response actions, p. 15), played to the discard pile by its
    // use. A reveal moves no card: "If you are not told where to place the card afterward, return it to where it came
    // from." (Glossary › reveal, p. 19), so "Then replace those dilemmas in the same order" needs no step: the three stay
    // on top as they were. The shuffle after it is the player's choice, a stage of its own.
    triggered(
      { when: 'attempt.begins' },
      triggerRow(
        'When your personnel begin a mission attempt, make an opponent reveal the top three cards of his or her dilemma pile. Then replace those dilemmas in the same order. You may then make that opponent shuffle his or her dilemma pile.',
        'hand',
        { kind: 'attemptStarted', where: (_event, { view }) => view.dilemmaPileIsBot },
        [revealCards({ kind: 'dilemmaPileTop', count: 3 }), shuffleDilemmaPile({ may: true })],
        { may: true, condition: AND_RAISE_YOU_REQUIREMENT },
      ),
    ),
  ]),
  defineCard('A Long Road', [
    // The play requirement (#2603): the rule check warns on a play without it, and the order shows it as its condition.
    modifier('To play this interrupt, you must command a Navigation personnel.', PLAYED, toPlay(A_LONG_ROAD_REQUIREMENT)),
    // An interrupt's order (#2603), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This
    // includes playing interrupts"). The discard before "to" is the cost (Glossary › actions, p. 15), never the
    // interrupt itself; it is in the discard pile when the take runs, so a Pursuit card discarded this way may be taken
    // back. The take shows the cards it takes (Glossary › discarding, p. 17).
    ordered({
      text: 'Discard a card from hand to take up to two Pursuit cards from your discard pile into hand.',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      condition: { kind: 'table', ...A_LONG_ROAD_REQUIREMENT },
      steps: [fromDiscardToHand(2, 'Pursuit cards', [{ keywords: ['pursuit'] }])],
    }),
  ]),
  defineCard('Warp Speed Transfer', [
    // An interrupt of the hand (#2674) at the moments of the facing of a dilemma, a "While": "the word "while" (meaning
    // the interrupt can be played any time the indicated condition is true)" (Play and Draw Cards, p. 8), offered only
    // while the personnel facing it are aboard a ship, the crew of the attempting ship. The first place moves a staffed
    // ship of the player's (a personnel aboard) from another mission to the attempted one, with no pick of the mission:
    // "This movement requires that the ship be staffed, but neither requires adequate range remaining nor does it use up
    // a portion of the ship's remaining range" (2. Execute Orders › Order – Move a Ship, p. 10), so a place to the ship
    // row, which uses no Range. The second takes one unstopped personnel the player picks from that ship's crew into the
    // crew of the attempting ship, so "That personnel joins the mission attempt"; the rest of the crew stays aboard. With
    // no such ship, nothing happens.
    triggered(
      { while: 'personnelFacing', during: 'facingDilemma' },
      triggerRow(
        'While your personnel aboard a ship are facing a dilemma, move your staffed ship to that mission from a different mission and place one of your personnel aboard that ship aboard the ship attempting the mission. That personnel joins the mission attempt.',
        'hand',
        {
          kind: 'facingDilemma',
          where: (event, { view }) =>
            personnel(view, { unstopped: true, where: (p) => p.shipId !== undefined && event.personnel.some((c) => c.id === p.id) })
              .length > 0,
        },
        [
          {
            kind: 'place',
            of: { kind: 'yourShip', crewTest: [{ types: ['personnel'] }], notAtAttemptedMission: true, text: 'your staffed ship' },
            to: { kind: 'shipRow', atText: 'that mission', attempted: true },
          },
          { kind: 'place', of: { kind: 'placedShipCrew' }, to: { kind: 'joinsAttempt' } },
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('The Doctor Emergency Medical Hologram', [
    // A prevent of the table (#2850), offered on a pending kill of an unstopped [Voy] personnel present with him
    // (`presentWithSource`) by a dilemma whose printed cost is 3 or more (`dilemmaCost` of the event), for that one
    // personnel (`preventsOne`). The cost discards two cards of the hand, and the use stops him in its place
    // (`instead: 'stop'`): "Only the word "prevent" will prevent a dilemma effect from occurring in the first place"
    // (Glossary › instead, p. 17). The FOW printing shares the title, and the row.
    preventAboutTo(
      'When your [Voy] personnel present is about to be killed by a dilemma that costs 3 or more, you may discard two cards from hand to stop that personnel instead.',
      'table',
      ['kill'],
      (event, { view, source }) =>
        (event.dilemmaCost ?? 0) >= 3 &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasWholeIcon(p, '[voy]') && presentWithSource(view, source, p.id);
        }),
      [{ kind: 'discard', of: { kind: 'fromHand', count: 2, text: 'a card' } }],
      { preventsOne: true, instead: 'stop' },
    ),
  ]),
  defineCard('Chakotay Bridge Between Two Crews', [
    // A prevent of the table (#2846, part 5a-1 of #2764), offered on a dilemma's pending stop of an unstopped [Fed]
    // personnel present with him (`presentWithSource`), for the one the use names (`preventsOne`). The cost destroys
    // one event the player commands (the cost selector `commanded`), the events of the core; with none it is not
    // offered: "If you meet all the requirements and pay all the costs for taking an action, you may take that action"
    // (Glossary › actions › Effects, p. 15). "In the case of dilemmas, "prevent" response actions can be taken before
    // or after any action of the dilemma." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When your [Fed] personnel present is about to be stopped by a dilemma, you may destroy an event in your core to prevent that.',
      'table',
      ['stop'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && presentWithSource(view, source, p.id) && hasAffiliation(p, 'federation');
        }),
      [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'] }], text: 'an event in your core' } }],
      { preventsOne: true },
    ),
  ]),
  defineCard('Stadi Focused', [
    // (#2902) The player picks one of their [Voy] ships; Range +2 until `nextTurn` (Execute Orders › Move a Ship, p. 10, on
    // Range). A "may": its Skip changes no ship. With no [Voy] ship the step changes none.
    whenPlayed('When you play this personnel, you may make your [Voy] ship Range +2 until the end of the turn.', {
      steps: [
        {
          kind: 'modify',
          of: { kind: 'yourShip', test: [{ types: ['ship'], icons: ['[voy]'] }], text: 'your [Voy] ship' },
          changes: { range: 2 },
          text: 'make your [Voy] ship Range +2 until the end of the turn',
          may: true,
        },
      ],
      text: 'You may make your [Voy] ship Range +2 until the end of the turn.',
    }),
  ]),
  defineCard('Lal Beloved', [
    // (#2962) "While this personnel is attempting a mission" is the span of 3.h to 5.a (Glossary › attempting missions,
    // p. 16). The cost reveals three Androids from hand, which stay there (Glossary › reveal, p. 19). "Any two skills" is
    // two gains of a skill of the player's choice. Both changes last until the end of the turn; the delayed kill beside
    // the ability is offered at the end of a turn she used it in.
    usedInAttempt({
      text: 'While this personnel is attempting a mission, you may reveal three Androids from hand to make her attributes +4 and gain any two skills until the end of the turn. If you do this, she is killed at the end of this turn. You may only do this once each turn.',
      label: 'Attributes +4 and gain two skills',
      limit: ONCE_EACH_TURN,
      cost: [{ kind: 'reveal', of: { kind: 'fromHand', count: 3, test: [{ species: ['android'] }], text: 'three Androids' } }],
      steps: [
        { kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(4), until: 'turn' },
        { kind: 'gain', target: 'self', of: { kind: 'skill', exclude: [] }, until: 'turn' },
        { kind: 'gain', target: 'self', of: { kind: 'skill', exclude: [] }, until: 'turn' },
        { kind: 'killAtEndOfTurn' },
      ],
    }),
    killedAtEndOfTurn(0, 'If you do this, she is killed at the end of this turn.'),
  ]),
  defineCard('Harry Kim Eager to Please', [
    // (#2972) Each Programming personnel of his attempting group, he too, while the attempted mission is a [DQ] mission.
    groupFacingGain(
      'While this personnel is facing a dilemma at a [DQ] mission, each of your Programming personnel present is attributes +1.',
      {
        attrs: { integrity: 1, cunning: 1, strength: 1 },
        mission: { quadrant: 'd' },
        to: { skills: [SKILL_INDEX.programming] },
      },
    ),
  ]),
  defineCard("Umat'Adan Eager Fifth", [
    // (#2975) A "While" row of his own, with no limit: each use is its own, with its own cost. The cost returns one of
    // the player's unstopped Jem'Hadar of his away team or crew to the hand (`present`), never him: he is an Alpha, so
    // the test leaves him out. A change of a `facingDilemma` row ends with its dilemma. "A personnel has attributes
    // (Integrity, Cunning, and Strength)" (Types of Cards, p. 3).
    usedInAttempt({
      text: "While this personnel is facing a dilemma, return your non-Alpha Jem'Hadar present to its owner's hand to make this personnel attributes +2 until the end of that dilemma.",
      label: 'Attributes +2',
      window: 'facingDilemma',
      cost: [
        {
          kind: 'return',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], species: ["jem'hadar"], notKeywords: ['alpha'] }],
            text: "your non-Alpha Jem'Hadar present",
            present: true,
          },
        },
      ],
      steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(2) }],
    }),
  ]),
  defineCard('Seska Cardassian Agent', [
    // (#2975) "uses a skill" with no "to complete a mission", as Tolian Soran's (sw.ts): the table records the users of a
    // skill at a completion alone (`cover: 'user'`), so a use at a dilemma's requirement is not heard. Mandatory. A
    // personnel with both skills loses 1, not 2 (one `modify`, two tests).
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses a skill, your [Fed] Leadership personnel and your [Fed] Officer personnel are attributes -1 until the end of the turn.',
        'table',
        { kind: 'missionCompleted', cover: 'user' },
        [
          {
            kind: 'modify',
            of: {
              kind: 'commandedPersonnel',
              test: [
                { types: ['personnel'], affiliations: ['federation'], skills: ['leadership'] },
                { types: ['personnel'], affiliations: ['federation'], skills: ['officer'] },
              ],
            },
            changes: PERSONNEL_PLUS(-1),
            text: 'your [Fed] Leadership personnel and your [Fed] Officer personnel are attributes -1 until the end of the turn',
          },
        ],
      ),
    ),
  ]),
  defineCard('Charles Tucker III Chief Engineer', [
    // (#2977, 12a-2 of #2816) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
    // attempting missions, 3.h, p. 17), while the first mission of the effective log's completions was a space one
    // (`firstCompletedMissionWas`); with none completed it does not hold. The cost is what comes before "to" (Glossary ›
    // actions, p. 15): stopping him. The replace is Perilous Proposal's verb, the player's pick of a skill the faced
    // dilemma's requirements name, until the end of that dilemma.
    usedInAttempt({
      text: "While this personnel is facing a dilemma and the first mission you completed this game was a space mission, you may stop this personnel to replace all levels of any one skill in that dilemma's requirements with 2 Engineer. You may do this only once each turn.",
      label: 'Replace a skill with 2 Engineer',
      window: 'facingDilemma',
      condition: firstCompletedMissionWas('s'),
      cost: [{ kind: 'stop', of: { kind: 'thisCard' } }],
      limit: ONCE_EACH_TURN,
      steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementSkill' }, with: { skill: 'Engineer', level: 2 } }],
    }),
  ]),
  defineCard('Zayra Bigoted Witness', [
    // (#2838) "Cannot use his skills" is read as the loss of all of them, for every check of a skill.
    skillLoss('While this personnel is present with your non-[Baj] personnel, he cannot use his skills.', {
      partner: { anyOf: [{ notAffiliation: 'bajoran' }], count: 1 },
      nextAbility: false,
    }),
  ]),
  defineCard('Marie Kaplan Observant Officer', [
    // (#2837) "At a [DQ] mission", attempting it or not (`here`), so the table shows the skills too. Her Medical becomes 2.
    selfGain('While this personnel is at a [DQ] mission, she gains Biology and Medical.', {
      span: 'attemptingMission',
      skills: ['Biology', 'Medical'],
      mission: { quadrant: 'd' },
      here: true,
    }),
  ]),
  defineCard('Grebnedlog Pakled Captain', [
    // (#2837) One level of Honor lost: "only one level of that skill is lost" (Glossary › skills, p. 19).
    selfGain('While present with a non-[NA] personnel, this personnel loses Honor and gains Transporters and Treachery.', {
      span: 'attemptingMission',
      skills: ['Transporters', 'Treachery'],
      loses: ['Honor'],
      partner: { anyOf: [{ notAffiliation: 'non-aligned' }], count: 1 },
    }),
  ]),
  defineCard('Marquay', [
    // (#2826) His Security and Treachery become 2, also when the third dilemma is overcome in this attempt.
    selfGain(
      'While this personnel is attempting a mission, if there are three or more dilemmas overcome beneath that mission, he gains Security and Treachery.',
      { span: 'attemptingMission', skills: ['Security', 'Treachery'], mission: { minBeneath: 3 } },
    ),
  ]),
  defineCard('Lyndsay Ballard Back From the Dead', [
    // (#2841) Offered while she faces the last dilemma: the faced dilemma is the top card of the stack, so with none below
    // it (`facedDilemma.last`). The cost kills her, so the change goes to each other unstopped [Voy] personnel of the
    // attempting group ("present", Other Important Rules › Present, p. 13), until the end of the turn.
    usedInAttempt({
      text: "While this personnel is facing the last dilemma on your opponent's dilemma stack, you may kill her to make each [Voy] personnel present attributes +1 until the end of this turn.",
      label: 'Each [Voy] attributes +1',
      window: 'facingDilemma',
      facedDilemma: { last: true },
      who: [{ types: ['personnel'], icons: ['[voy]'] }],
      cost: [{ kind: 'kill', of: { kind: 'thisCard' } }],
      steps: [{ kind: 'modify', target: 'involved', another: true, changes: PERSONNEL_PLUS(1), until: 'turn' }],
    }),
  ]),
];
