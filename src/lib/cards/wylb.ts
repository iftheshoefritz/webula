// The card definitions of WYLB, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import {
  attributes,
  others,
  qelPohCaptive,
  qelPohRange,
  rowAt,
  weaponsAndShields,
  when,
  inRegion,
  subtractWhen,
  toPlay,
} from '../modifiers/builders';
import { crewPersonnel, hasAffiliation, hasIcon, hasSkill, hasWholeIcon, hereAt, isPersonnel } from '../modifiers/words';
import { attemptingPersonnel, presentWithSource, preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { sourcePicked } from '../triggers/titles/reveal';
import type { ViewMission } from '../tableView';
import { missionAbility, REVEALED, scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustCommand, WHILE, selfGain, ABOUT_TO_MOVE, PLAYED, immuneToDilemmas } from './modifierAbilities';
import { downloadSteps } from '../playModels/rows';
import { boughtByCost, ordered, resolvedAs, whenPlayed } from './effectAbilities';
import {
  beginEngagement,
  changeDraw,
  changeSpend,
  chooseOne,
  discardFromHand,
  discardRandomFromHand,
  download,
  downloadCostOfCardsOnThis,
  downloadSameAffiliationAsDiscarded,
  draw,
  scorePerUserSpecies,
  shuffle,
} from '../effectSteps';
import { atThatMission, completedHaving, coverUsersOf, onThisCompleted } from '../triggers/titles/completion';
import { ONCE_EACH_TURN } from '../useLimit';
import {
  commands,
  commandsEvents,
  missions as viewMissions,
  noCardsInHand,
  requiresSkill,
  staffedShipOnCoreCard,
  type Condition,
} from '../tableView';
import { completedMissionModel } from '../costModels/titles/completedMission';
import { costAction } from './costAbilities';
import { mayCostModel } from '../costModels/titles/mayCost';
import { own, ownWhen, withRows } from '../costModels/rows';
import { shipOf } from '../costModels/titles/ownCostPlace';

// Its current points (#2926), the view's, which the missions' `points` rows change.
const points = (mission: ViewMission | undefined) => mission?.points ?? 0;

const RULE_OF_ACQUISITION_33 =
  'When your [Fer] personnel is facing a dilemma, say "It never hurts to suck up to the boss" to choose one - make that personnel attributes +2 until the end of the turn; or replace all levels of any one skill in that dilemma\'s requirements with 3 Acquisition.';

// Silent Strike's play requirement (#2738): a staffed ship on {Engage Cloak} since an earlier turn.
const SILENT_STRIKE_REQUIREMENT: Condition = staffedShipOnCoreCard('Engage Cloak', {
  text: 'you must command a staffed ship that has been on Engage Cloak since the start of your turn',
});

export const WYLB: CardDefinition[] = [
  defineCard('Mot The Barber', [
    // (#2839, 20a of #2779) Step 2.a of the attempt, as Running a Tight Ship's row: "2. Draw Dilemmas a. "When . . . about
    // to draw dilemmas" triggers process." (Glossary › attempting missions, p. 16). "Your six personnel present attempt a
    // mission" reads six or more of the player's unstopped personnel in the attempting group, him among them (`self`):
    // the reading of the plan on #2779. Not a "may", so the trigger is mandatory.
    triggered(
      { when: 'attempt.aboutToDrawDilemmas' },
      triggerRow(
        'When your six personnel present attempt a mission, subtract one from the number of dilemmas your opponent may draw and one from the total cost he or she may spend on dilemmas.',
        'table',
        { kind: 'aboutToDrawDilemmas', self: true, where: (event, { view }) => attemptingPersonnel(view, event).length >= 6 },
        [changeDraw(-1), changeSpend(-1)],
      ),
    ),
  ]),
  defineCard('Bringloid V Aid Lost Colony', [
    // (#2926) Read where the table view builds its missions (`pointsChangeOf`): 10 fewer for each other mission in the
    // player's slots whose requirements name none of the three skills, so the point box and every "worth 40 or more"
    // reader read the current points. A headquarters mission requires nothing, so it counts. Scoring stays manual.
    modifier(
      'This mission is worth 10 fewer points for each other mission you command that does not require Biology, Diplomacy, or Leadership.',
      ALWAYS,
      rowAt('mission', 'self', {
        points: ({ view, slot }) =>
          -10 *
          viewMissions(view).filter(
            (m) => m.index !== slot.index && !['Biology', 'Diplomacy', 'Leadership'].some((s) => requiresSkill(m, s)),
          ).length,
      }),
    ),
  ]),
  defineCard('The Doctor Emergency Command Hologram', [
    // (#2849) Not a "may": the player picks one option. The Damage card is on a ship the player picks among their ships,
    // and goes to its owner's discard pile, a dilemma to the bottom of the dilemma pile (Other Important Rules › Damage,
    // p. 14). With no Damage card the option has no effect (Glossary › actions › Effects, p. 15).
    whenPlayed('When you play this personnel, choose one - remove a Damage card from one of your ships, or download a Maneuver.', {
      steps: [
        chooseOne(
          {
            text: 'remove a Damage card from one of your ships',
            steps: [{ kind: 'removeDamage', ship: { kind: 'yourShip', text: 'one of your ships' } }],
          },
          { text: 'download a Maneuver', steps: [download(1, 'a Maneuver card', [{ keywords: ['maneuver'] }]), shuffle()] },
        ),
      ],
      text: 'Choose one: remove a Damage card from one of your ships, or download a Maneuver.',
    }),
  ]),
  defineCard("D'Vela", [
    // A personnel's ability to another personnel present (#2788): one offer per unstopped personnel of the attempting
    // group, D'Vela too, "a personnel present" (Other Important Rules › Present, p. 13). Offered only with the hand empty,
    // read when it is offered; the cost destroys one of the player's events, from the core.
    usedInAttempt({
      text: 'While a personnel present is facing a dilemma, if you have no cards in your hand, you may destroy your event to have that personnel gain a skill of your choice until the end of that dilemma.',
      label: 'Gain a skill',
      window: 'facingDilemma',
      condition: noCardsInHand(),
      cost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'] }], text: 'your event' } }],
      steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [] }, until: 'dilemma' }],
    }),
  ]),
  defineCard('Hugh Rogue Borg', [
    // The cost destroys an equipment of his away team or crew (`present`, #2788), and his attributes rise by its printed
    // cost (`discardedCost`, #2599, a card the cost moved from play to the discard pile), until the end of the turn.
    usedInAttempt({
      text: "While this personnel is facing a dilemma, you may destroy your equipment present to add its cost to this personnel's attributes until the end of the turn.",
      label: "Attributes + an equipment's cost",
      window: 'facingDilemma',
      cost: [
        { kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['equipment'] }], text: 'your equipment present', present: true } },
      ],
      steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(1), by: 'discardedCost', until: 'turn' }],
    }),
  ]),
  defineCard('Ceti Alpha V Find Lifeless World', [
    // The six discards are the use's cost (#2150): with fewer than six cards in hand there is no offer.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your turn, you may discard six cards from hand to draw five cards.',
        'mission',
        { kind: 'turnStarted' },
        [draw(5)],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 6, text: 'six cards' } }] },
      ),
    ),
  ]),
  defineCard('Kovalaan Nebula Navigate Xindi Corridor', [
    // A row of the mission card of a slot: every slot of the table is the player's.
    modifier(
      'When your ship is about to move to your Region: Delphic Expanse mission, if this mission is complete, subtract 1 from the Range required.',
      ABOUT_TO_MOVE,
      rowAt(
        'mission',
        'move',
        subtractWhen(
          ({ to, source, view }) => inRegion(to, 'delphic expanse') && view.missions.some((s) => s.card?.id === source.id && s.completed),
          1,
        ),
      ),
    ),
  ]),
  defineCard('Kasidy Yates Conflicted Captain', [
    // Four personnel other than Kasidy; she, [Maq], is +2 herself.
    modifier(
      'While present with four [Maq] personnel, each [Maq] personnel present is Strength +2.',
      WHILE,
      rowAt('group', 'group', {
        strength: when((c) => isPersonnel(c.target) && hasIcon(c.target, 'maq') && others(c, (p) => hasIcon(p, 'maq')) >= 4, 2),
      }),
    ),
  ]),
  defineCard('U.S.S. Enterprise-J', [
    modifier(
      'Plays on your mission. While this mission is worth 40 or more points, each of your personnel at this mission is attributes +1.',
      WHILE,
      rowAt(
        'missionCard',
        'any',
        attributes(({ view, slot, target }) => (isPersonnel(target) && points(slot) >= 40 && hereAt(view, slot!.index, target) ? 1 : 0)),
      ),
    ),
  ]),
  defineCard('U.S.S. Pasteur Medical Ship', [
    modifier(
      'While your [Fed] Medical personnel is aboard this ship, it is Range +5.',
      WHILE,
      rowAt('self', 'self', {
        range: ({ source }) => (crewPersonnel(source).some((p) => hasAffiliation(p, 'federation') && hasSkill(p, 'medical')) ? 5 : 0),
      }),
    ),
    // (#3019, 13b-2 of #2758) An ability of the attempting ship for the whole attempt, one offer per unstopped [Fut]
    // personnel of its crew: a ship attempts only a space mission (Execute Orders › Attempt a Mission, p. 11), so the
    // text's "space mission" needs no test. The destroyed event is the cost, what comes before "to" (Glossary › actions, p.
    // 15), and the skill is the player's pick of those the attempted mission's requirements name.
    usedInAttempt({
      text: 'While your [Fut] personnel aboard is attempting a space mission, you may destroy your Decay event to make that personnel gain a skill required by that mission until the end of this turn.',
      label: 'Gain a skill of the mission',
      source: 'group',
      who: [{ types: ['personnel'], icons: ['[fut]'] }],
      cost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'], keywords: ['decay'] }], text: 'your Decay event' } }],
      steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skillRequiredByAttemptedMission' }, until: 'turn' }],
    }),
  ]),
  defineCard("I.K.S. Qel'Poh H.M.S. Bounty", [
    modifier(
      'While you command two missions that are worth 40 points or more, this ship is Range +2.',
      WHILE,
      rowAt('self', 'self', { range: qelPohRange }),
    ),
  ]),
  defineCard("I.K.S. Qel'Poh Clandestine Vessel", [
    modifier(
      'While you command two missions that are worth 40 points or more, this ship is Range +2. While you have a captive, this ship is attributes +2.',
      WHILE,
      rowAt('self', 'self', { range: (c) => qelPohRange(c) + qelPohCaptive(c), ...weaponsAndShields(qelPohCaptive) }),
    ),
  ]),
  // (#2283) A user of the cover (`cover: 'any'`) aboard a [SF] ship, at a mission worth 40 or more. The placement is the
  // use's cost (a `place` of `fromHand` to `onThis`), which the player may skip. The order is not modelled.
  defineCard('Straight and Steady', [
    mustCommand('event', 3, '[SF]'),
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When your personnel aboard a [SF] ship uses a skill to complete a mission worth 40 or more points, you may place a card from hand on this event.',
        'core',
        {
          kind: 'missionCompleted',
          cover: 'any',
          where: (event, { view }) =>
            (view.missions[event.missionIndex]?.points ?? 0) >= 40 &&
            coverUsersOf(event, view).some(({ ship }) => !!ship?.affiliation.includes('starfleet')),
        },
        [],
        { may: true, useCost: [{ kind: 'place', of: { kind: 'fromHand', count: 1, text: 'a card' }, to: { kind: 'onThis' } }] },
      ),
    ),
    // (#2554) "Order - Destroy this event to download a card that has a cost equal to the number of cards on this event."
    // The destroy sends the event and its cards to the discard pile, so the cost records the count first; with none on
    // it, a card of cost 0 is the match. The download goes to the hand and shuffles the deck (Play and Draw Cards ›
    // Download, p. 9).
    ordered({
      text: 'Destroy this event to download a card that has a cost equal to the number of cards on this event.',
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [downloadCostOfCardsOnThis('a card that has a cost equal to the number of cards on this event'), shuffle()],
    }),
  ]),
  defineCard('Near Marva IV Elude Federation Forces', [
    scoreOnComplete(
      'Near Marva IV',
      'When you complete this mission, if you command four [Maq] personnel here, score 10 points.',
      { kind: 'hereAtLeast', icon: '[maq]', count: 4 },
      10,
    ),
  ]),
  defineCard('Terlina III Follow Homing Beacon', [
    missionAbility(
      'Terlina III',
      'When {Unscientific Method} is revealed here, it is cost -2.',
      REVEALED,
      { trigger: 'onDilemmaReveal', reveal: { kind: 'cost', change: -2, dilemma: { title: 'Unscientific Method' } } },
      'costModifier',
    ),
  ]),
  defineCard('Harrad-Sar Slave of the Situation', [
    whenPlayed('When you play this personnel, you may download up to three Thief personnel.', {
      steps: downloadSteps(3, 'up to three Thief personnel', [{ types: ['personnel'], keywords: ['thief'] }]),
      text: 'You may download up to three Thief personnel.',
    }),
  ]),
  defineCard('Stewart Rivers Patriotic Engineer', [
    // "Order - Discard a Decay event from hand to download an non-Decay event or interrupt. You may do this only once
    // each turn." (#1960) The card data writes the keyword "Decay: 3.", which `downloadTakes` reads as "decay".
    ordered({
      text: 'Discard a Decay event from hand to download an non-Decay event or interrupt. You may do this only once each turn.',
      cost: [
        { kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['event'], keywords: ['decay'] }], text: 'a Decay event' } },
      ],
      limit: ONCE_EACH_TURN,
      steps: [download(1, 'a non-Decay event or interrupt', [{ types: ['event', 'interrupt'], notKeywords: ['decay'] }]), shuffle()],
    }),
  ]),
  defineCard('Gowron Celebrated Leader', [
    costAction(
      'When you play this personnel, if you command three events, he is cost -1.',
      withRows({ title: 'Gowron Celebrated Leader', label: 'Gowron', family: 'ownCost' }, ownWhen(commandsEvents({ min: 3 }), 1)),
    ),
  ]),
  defineCard('Data Lucasian Chair', [
    costAction(
      'When you play this personnel, if you have completed a mission requiring Diplomacy or Leadership, he is cost -4.',
      completedMissionModel('Data Lucasian Chair', 'Data', 'Diplomacy', 'Leadership'),
    ),
  ]),
  defineCard('Gorkon Visionary Chancellor', [
    costAction(
      'When you play this personnel, if you have completed a mission requiring Diplomacy or Leadership, he is cost -4.',
      completedMissionModel('Gorkon Visionary Chancellor', 'Gorkon', 'Diplomacy', 'Leadership'),
    ),
  ]),
  defineCard('Sarek Logical Being', [
    // (#2912) The player's half: one dilemma beneath the player's missions with the keyword Consume ("Consume: 2.") or
    // Persistent, returned "face up to the bottom of its owner's dilemma pile" (Other Important Rules › Damage, p. 14; "place
    // such cards face up on the bottom of that pile", Facing Dilemmas, p. 11), the table's one pile. No "may": with one
    // there the player must pick it, and with none the effect has none (Glossary › actions › Effects, p. 15). The
    // opponent's half is not reachable on the solo table (#2242, #1758).
    whenPlayed(
      'When you play this personnel, each player takes a Consume or Persistent dilemma he or she owns from beneath a mission and returns it to his or her dilemma pile.',
      {
        steps: [
          {
            kind: 'place',
            of: {
              kind: 'pickedFromSource',
              source: { kind: 'beneathYourMissions' },
              upTo: 1,
              exactly: true,
              test: [{ types: ['dilemma'], keywords: ['consume', 'persistent'] }],
              testText: 'a Consume or Persistent dilemma',
            },
            to: { kind: 'dilemmaPileBottom' },
          },
        ],
        text: 'Take a Consume or Persistent dilemma from beneath your missions and return it to the bottom of your dilemma pile.',
      },
    ),
  ]),
  defineCard('Sarek Vulcan Delegate', [
    costAction(
      'You may play this personnel at cost +1 to draw a card for each mission you command that is worth 40 or more points.',
      mayCostModel(1, 'Draw cards'),
    ),
  ]),
  defineCard('Benjamin Finney Bitter Records Officer', [
    costAction('You may play this personnel at cost +2 to name a skill.', mayCostModel(2, 'Name a skill')),
    // (#3090) "Each player" is the player alone on the solo table (#2242): the bot has no hand. The named skill is kept on
    // his card for the place after the reveal, and each revealed personnel with it goes on top of the player's own deck.
    boughtByCost(
      "Each player reveals his or her hand and places each revealed personnel with that skill on top of his or her owner's deck.",
      {
        steps: [
          { kind: 'chooseValue', of: { kind: 'skill', exclude: [], anySkill: true } },
          { kind: 'reveal', of: { kind: 'hand' } },
          {
            kind: 'place',
            of: { kind: 'revealedThisWay', test: [{ types: ['personnel'] }], namedSkill: true },
            to: { kind: 'drawDeckTop' },
          },
        ],
        text: "Name a skill. Each player reveals his or her hand and places each revealed personnel with that skill on top of his or her owner's deck.",
      },
    ),
  ]),
  defineCard("Worf Governor of H'atoria", [
    // "You may play this personnel at cost +2 aboard your [TNG] ship." Applied outright.
    costAction(
      'You may play this personnel at cost +2 aboard your [TNG] ship.',
      withRows(
        { title: "Worf Governor of H'atoria", label: 'Worf', family: 'ownCost' },
        own(({ play, facts }) =>
          shipOf(play, facts)?.icons.includes('[tng]') ? { cost: play.printed + 2, reason: 'aboard a [TNG] ship' } : null,
        ),
      ),
    ),
    // A prevent of the table (#2847, part 5a-2 of #2764), offered on a pending kill or stop by a dilemma of a printed
    // cost of 3 or more (`dilemmaCost` of the event) of an unstopped Honor personnel present with him, himself among
    // them (`presentWithSource`), for the one the use names (`preventsOne`). The cost discards an event of the hand. "In
    // the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
    // (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When your Honor personnel present is about to be killed or stopped by a dilemma that costs 3 or more, you may discard an event from hand to prevent that.',
      'table',
      ['stop', 'kill'],
      (event, { view, source }) =>
        (event.dilemmaCost ?? 0) >= 3 &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && presentWithSource(view, source, p.id) && hasSkill(p, 'honor');
        }),
      [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['event'] }], text: 'an event' } }],
      { preventsOne: true },
    ),
  ]),
  defineCard('Beverly Crusher Captain Picard', [
    selfGain('While this personnel is attempting a mission worth 40 or more points, she is attributes +1 and gains Medical.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Medical'],
      mission: { minPoints: 40 },
    }),
  ]),
  // (#2262) The species of the cover the completion recorded (`cover: 'any'`), each personnel's whole species value, as
  // Cheron counts. The cover is the default one until the completion asks for it (#2269).
  defineCard('Risa Shore Leave', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When you complete this mission, score 5 points for each different species of personnel who uses his or her skills to complete this mission.',
        'mission',
        { kind: 'missionCompleted', cover: 'any', where: atThatMission },
        [scorePerUserSpecies(5)],
      ),
    ),
  ]),
  defineCard('Covenant', [
    // An interrupt of the hand (#2398). The cost is the verb remove from the game of a card of the discard pile, the
    // player's pick (`remove` of `fromDiscardPile`), and the copy reads the card it removed (`costCard`), on its printed
    // card: "do not place it in any discard pile" (Glossary › remove from the game, p. 19). The gain outlasts the dilemma,
    // "until the end of this mission attempt" (Glossary › attempting missions, 5.a, p. 16).
    usedInAttempt({
      text: 'When your [Baj] Treachery personnel is facing a dilemma, remove a [Baj] personnel in your discard pile from the game to make that Treachery personnel gain all skills and attributes on that [Baj] personnel removed from the game until the end of this mission attempt.',
      label: 'Gain skills and attributes',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ affiliations: ['bajoran'], skills: ['treachery'] }],
      cost: [
        {
          kind: 'remove',
          of: { kind: 'fromDiscardPile', test: [{ types: ['personnel'], affiliations: ['bajoran'] }], text: 'a [Baj] personnel' },
        },
      ],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [
              { of: { kind: 'costCard', text: 'the [Baj] personnel removed from the game' }, take: { all: ['skills', 'attributes'] } },
            ],
          },
          until: 'attempt',
        },
      ],
    }),
  ]),
  defineCard('Rule of Acquisition #33', [
    // An interrupt of the hand (#2400) with no cost: "say …" costs nothing. "Choose one" is a choice between two verbs,
    // modify and replace, so it is two rows of the same clause: the use of either plays the interrupt to the discard
    // pile, and the other goes with it. The first makes the chosen [Fer] personnel attributes +2 until the end of the
    // turn (the table's `turnTimed`); the second is the verb replace on the faced dilemma's requirements, as Ascertain's.
    usedInAttempt({
      text: RULE_OF_ACQUISITION_33,
      label: 'Attributes +2',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ types: ['personnel'], affiliations: ['ferengi'] }],
      steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(2), until: 'turn' }],
    }),
    usedInAttempt({
      text: RULE_OF_ACQUISITION_33,
      label: 'Replace a skill with 3 Acquisition',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ types: ['personnel'], affiliations: ['ferengi'] }],
      steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementSkill' }, with: { skill: 'Acquisition', level: 3 } }],
    }),
  ]),
  defineCard('Disruptive Presence', [
    // "Discard a personnel from hand to download a personnel with the same affiliation as that discarded personnel, then
    // discard a random card from hand. Destroy this event." (#2531) The discard before "to" is the cost, the first step
    // (Glossary › actions, p. 15). The download reads the affiliation of the personnel discarded, either one of a dual
    // affiliation, goes to the hand and shuffles the rest of the deck (Play and Draw Cards › Download, p. 9). The random
    // discard is of the hand after the download, rolled by the page (Glossary › selections, p. 19: "shuffle together
    // all eligible cards … and let your opponent indicate a single card, at random"). The resolve sends the event to the
    // discard pile.
    resolvedAs(
      'Discard a personnel from hand to download a personnel with the same affiliation as that discarded personnel, then discard a random card from hand. Destroy this event.',
      [
        discardFromHand(1, false, [{ types: ['personnel'] }]),
        downloadSameAffiliationAsDiscarded('a personnel with the same affiliation as that discarded personnel', [{ types: ['personnel'] }]),
        shuffle(),
        discardRandomFromHand(),
      ],
    ),
  ]),
  defineCard("Quark's Advice", [
    // The play requirement warns, as Levin's "if you command {Ferenginar}" reads it: a mission of that card title.
    modifier(
      'To play this event, you must command {Ferenginar}.',
      PLAYED,
      toPlay(commands({ of: 'missions', titled: 'Ferenginar' }, '{Ferenginar}', { text: 'you must command {Ferenginar}' })),
    ),
    // "Download a card and place it beneath your Ferenginar." (#2538) Any card of the draw deck, beneath the first slot
    // of the player's mission titled Ferenginar, as Oo-mox's place (`placeDownloaded`). With no Ferenginar the download
    // has no destination and the player ends the stage (Glossary › actions › Effects, p. 15: "ignore the rest"). The
    // stage shuffles the deck (Play and Draw Cards › Important Game Terms, p. 9). The resolve sends the event to the
    // discard pile.
    resolvedAs('Download a card and place it beneath your Ferenginar. Destroy this event.', [
      { ...download(1, 'a card', [{}]), to: { kind: 'beneathMission', title: 'Ferenginar' } },
      shuffle(),
    ]),
  ]),
  defineCard('Advanced Tactical Training', [
    // An interrupt of the hand (#2599). "[Fed][Maq] personnel" is a Federation personnel with the [Maq] icon, as the card
    // data writes them. The cost destroys one of the player's events in play (`commanded`, the core's and those placed
    // on a mission or a ship), and the change counts its printed cost (`discardedCost`, which reads every card the cost
    // put in the discard pile), until the end of the attempt (Glossary › attempting missions, 5.a, p. 16).
    usedInAttempt({
      text: "When your [Fed][Maq] personnel is facing a dilemma, destroy one of your events to add that event's cost to that personnel's attributes until the end of this mission attempt.",
      label: "Attributes + an event's cost",
      window: 'facingDilemma',
      source: 'hand',
      who: [{ types: ['personnel'], affiliations: ['federation'], icons: ['[maq]'] }],
      cost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'] }], text: 'one of your events' } }],
      steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(1), by: 'discardedCost', until: 'attempt' }],
    }),
  ]),
  defineCard('Dear Friends', [
    // An interrupt (#2617, part 12b of #2361), offered from the hand on a pending kill of an unstopped [DS9] personnel
    // by a dilemma whose printed cost is 3 or more (`dilemmaCost` of the event). The cost discards an [E] personnel from
    // the hand, and the use prevents that one personnel's kill (`preventsOne`).
    // "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
    // interrupt response actions are optional." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When a [DS9] personnel you command is about to be killed by a dilemma that costs 3 or more, discard an [E] personnel from hand to prevent that.',
      'hand',
      ['kill'],
      (event, { view }) =>
        (event.dilemmaCost ?? 0) >= 3 &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasWholeIcon(p, '[ds9]');
        }),
      [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], icons: ['[e]'] }], text: 'an [E] personnel' } }],
      { preventsOne: true },
    ),
  ]),
  // Silent Strike (#2738): Engage Cloak has no model, so the player puts a ship on it by hand, a drop on the core event,
  // and it keeps its crew there (Glossary › play and place, p. 18). An interrupt's order, used from the hand: its use
  // plays it (Execute Orders, p. 10). "Take your staffed ship off Engage Cloak" and "place it" are one move on the table,
  // the verb place of that ship to the ship row of a mission the player picks, never a headquarters mission: a place
  // uses no Range (Execute Orders › Move a Ship, p. 10). "where an opponent's ship is at": the opponent's ships are not on
  // the table (#2242), so the player's pick says so, as the begin of every engagement does. The engagement involves that
  // ship alone (`placedShip`) and "your personnel aboard" it (Other Important Rules › Engagements, p. 14). "randomly kill
  // two opponent's personnel involved": the log and the panel tell the player to do it by hand. The ship and its crew
  // are then stopped.
  defineCard('Silent Strike', [
    modifier(
      'To play this interrupt, you must command a staffed ship that has been on {Engage Cloak} since the start of your turn.',
      PLAYED,
      toPlay(SILENT_STRIKE_REQUIREMENT),
    ),
    ordered({
      text: "Take your staffed ship off Engage Cloak to place it at a non-headquarters mission where an opponent's ship is at and begin an engagement involving your personnel aboard that ship. If you win, randomly kill two opponent's personnel involved.",
      cost: [],
      condition: { kind: 'table', ...SILENT_STRIKE_REQUIREMENT },
      steps: [
        {
          kind: 'place',
          of: { kind: 'yourShip', onCoreCardTitled: 'engage cloak', text: 'your staffed ship on Engage Cloak' },
          to: { kind: 'shipRow', atText: 'a non-headquarters mission', notHeadquarters: true },
        },
        beginEngagement('personnel aboard that ship', [{ types: ['personnel'] }], [], {
          placedShip: true,
          byHand: "randomly kill two opponent's personnel involved",
        }),
      ],
    }),
  ]),
  defineCard('Kelby Industrious Engineer', [
    // "This personnel" (#2851): a prevent of his own pending kill by a dilemma whose printed cost is 3 or more
    // (`dilemmaCost` of the event), offered only with the hand empty (`noCardsInHand`), read when it is offered. The use
    // stops him in its place (`instead: 'stop'`): "Only the word "prevent" will prevent a dilemma effect from occurring
    // in the first place" (Glossary › instead, p. 17).
    preventAboutTo(
      'When this personnel is about to be killed by a dilemma that costs 3 or more, if you have no cards in your hand, you may stop this personnel instead.',
      'self',
      ['kill'],
      (event) => (event.dilemmaCost ?? 0) >= 3,
      [],
      { self: true, condition: noCardsInHand(), instead: 'stop' },
    ),
  ]),
  defineCard('Katherine Pulaski Chief Medical Officer', [
    // A prevent of the table (#2880, part 4b-1 of #2763), offered on a dilemma's pending kill of unstopped personnel
    // present with her (`presentWithSource`), for each of them (`preventsEach`, "any number of … each of those"). The use
    // places them into the draw deck (`eventSubject`) and shuffles it: out of play, the kill has nothing to act on. "Only
    // the word "prevent" will prevent a dilemma effect from occurring in the first place" (Glossary › instead, p. 17), so
    // the row prevents the kill and its steps are the "instead".
    preventAboutTo(
      'When any number of your personnel present are about to be killed by a dilemma, you may shuffle each of those personnel into your deck instead.',
      'table',
      ['kill'],
      (event, { view, source }) => event.cards.some((c) => !!unstoppedPersonnel(view, c.id) && presentWithSource(view, source, c.id)),
      [],
      {
        preventsEach: true,
        steps: [
          { kind: 'place', of: { kind: 'selected', of: { kind: 'eventSubject' }, text: 'those personnel' }, to: { kind: 'drawDeck' } },
          shuffle(),
        ],
      },
    ),
  ]),
  defineCard("Chang Gorkon's Chief of Staff", [
    // (#2984, 11b-2 of #2789) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
    // attempting missions, 3.h, p. 17). "Have him lose 2 Treachery to …" is the cost (Glossary › actions, p. 15): a loss
    // of a specific amount, a reduction (Glossary › modifications, 3, p. 18), offered only while he has 2 Treachery on
    // the table, so a second use needs 2 more. The loss and the gains both last "until the end of this turn". Diplomacy
    // and Law are two named skills, with no pick.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may have him lose 2 Treachery to make him gain Diplomacy and Law until the end of this turn.',
      label: 'Gain Diplomacy and Law',
      window: 'facingDilemma',
      cost: [{ kind: 'lose', skill: 'Treachery', level: 2 }],
      steps: [
        { kind: 'gain', target: 'self', of: { kind: 'namedSkill', skill: 'Diplomacy' }, until: 'turn' },
        { kind: 'gain', target: 'self', of: { kind: 'namedSkill', skill: 'Law' }, until: 'turn' },
      ],
    }),
  ]),
  defineCard('Soval Vulcan Ambassador', [
    immuneToDilemmas(
      'While present with two [SF] personnel or two Vulcans, this personnel cannot be stopped or killed by dilemmas that cost 3 or more.',
      {
        stop: true,
        kill: true,
        when: {
          minCost: 3,
          present: [
            { anyOf: [{ affiliation: 'starfleet' }], count: 2 },
            { anyOf: [{ traits: ['vulcan'] }], count: 2 },
          ],
        },
      },
    ),
  ]),
  defineCard('Sirna Kolrami Famed Strategist', [
    // (#2826) The verb lose of Lingering Grief, with no cost. "A personnel present" may be he himself (Other Important Rules ›
    // Present, p. 13).
    usedInAttempt({
      text: 'While facing a dilemma, a personnel present may lose all of his or her skills until the end of that dilemma. You may do this only once each turn.',
      label: 'Lose all skills',
      window: 'facingDilemma',
      limit: ONCE_EACH_TURN,
      steps: [{ kind: 'lose', target: 'chosenPersonnel', of: 'allSkills', until: 'dilemma' }],
    }),
  ]),
  defineCard('Miesiac Purchase Moon', [
    // (#2822) The Acquisition of the personnel involved in the completion, level by level. The card goes beneath the first
    // of the player's missions of the card title, as Obol's does; with no Ferenginar the clause has no effect.
    onThisCompleted(
      'When you complete this mission, if your personnel completing it have 4 Acquisition, you may place a card from hand beneath your {Ferenginar}.',
      [
        {
          kind: 'place',
          of: { kind: 'fromHand', count: 1, upTo: true, text: 'a card' },
          to: { kind: 'beneathMission', title: 'Ferenginar' },
        },
      ],
      {
        may: true,
        where: (event, context) =>
          completedHaving(4, 'acquisition')(event, context) && viewMissions(context.view, { titled: 'Ferenginar' }).length > 0,
      },
    ),
  ]),
  defineCard('Sector 21396 Commandeer Prototype', [
    // (#2823) A download into play, not into the hand: the ship goes to this mission's ship row (`here`), stopped, and the
    // deck is shuffled ("Then shuffle your deck", Play and Draw Cards › Important Game Terms, p. 9). The affiliation named
    // is any affiliation, kept on that ship (`keptAffiliation`), which replaces its own: "When a card becomes a different
    // affiliation, it loses its previous affiliation." (How the Card Types Fit Together › Affiliations, p. 6).
    onThisCompleted(
      'When you complete this mission, you may download a ship, place it here, and name an affiliation. That ship becomes that affiliation. (It is stopped.)',
      [
        {
          kind: 'download',
          of: { kind: 'test', test: [{ types: ['ship'] }], testText: 'a ship' },
          upTo: 1,
          to: { kind: 'shipRow', atText: 'this mission', here: true },
          stopped: true,
          // With no ship in the deck the panel offers Skip, as after any other download that finds nothing.
          may: true,
        },
        shuffle(),
        { kind: 'chooseValue', of: { kind: 'affiliation', anyOn: 'downloadedShip' } },
      ],
      { may: true },
    ),
  ]),
  defineCard('Leeta Union Member', [
    // (#2841) An offer of the personnel on the table when the revealed dilemma's kept random selections take her
    // (`sourcePicked`), so in a bot attempt only, where "the opponent on your left's dilemma pile" is the table's, the
    // bot's (#2361). "A dilemma being placed beneath a mission for any reason is being overcome" (Glossary › dilemmas,
    // p. 17). The mission is one the player picks among those worth 40 or more points on the table (`minPoints`); with
    // none, or an empty pile, the place has no effect (Glossary › actions › Effects, p. 15).
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        "When this personnel is randomly selected by a dilemma, you may take the top card of the opponent on your left's dilemma pile and place it face up beneath your mission that is worth 40 or more points.",
        'table',
        { kind: 'dilemmaRevealed', where: (event, ctx) => ctx.view.dilemmaPileIsBot && sourcePicked(event, ctx) },
        [
          {
            kind: 'place',
            of: { kind: 'dilemmaPileTop', count: 1 },
            to: { kind: 'beneathMission', atText: 'your mission that is worth 40 or more points', minPoints: 40 },
          },
        ],
        { may: true },
      ),
    ),
  ]),
];
