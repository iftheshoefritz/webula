// The card definitions of BG, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { triggerRow } from '../triggers/model';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import {
  changeSpend,
  discardFromHand,
  discardRandomFromHand,
  download,
  draw,
  examineReplace,
  maySpendIfCommands,
  overcomeDilemmaToPile,
  removeDamage,
  revealCards,
  score,
  shuffleAndReplaceStack,
  shuffle,
  shuffleDilemmaPile,
  topOnThis,
} from '../effectSteps';
import { inOneGroup, presentWithSource, preventAboutTo, stoppableFacingDilemma, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { firstCompletedMissionType, personnel, thisMissionComplete } from '../tableView';
import { damagedShipHere } from '../triggers/titles/turnEnd';
import {
  mustCommandPersonnel,
  crowded,
  hasTrait,
  ganges,
  isHeadquartersCard,
  movesBetween,
  rowAt,
  shipAttributes,
  shipsAt,
  slotOf,
  subtractWhen,
  weaponsAndShields,
} from '../modifiers/builders';
import { crewPersonnel, hasAffiliation, hasKeyword, hasSkill, speciesOf } from '../modifiers/words';
import { COMPLETED, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import {
  ABOUT_TO_MOVE,
  ALWAYS,
  commandedFacingGain,
  equipmentFacingGain,
  modifier,
  mustCommand,
  WHILE,
  selfGain,
} from './modifierAbilities';
import { boughtByCost, ordered, resolvedAs, whenPlayed } from './effectAbilities';
import { costAction } from './costAbilities';
import { mayCostModel } from '../costModels/titles/mayCost';
import { ONCE_EACH_TURN } from '../useLimit';
import { printedHeadquartersRule } from './placeAbilities';

const SHUTTLEPOD = 'While you command more than five personnel aboard this ship, it is Range -2.';

export const BG: CardDefinition[] = [
  defineCard('Maxwell Forrest Starfleet Executive', [
    // A continuous gain for the attempt despite "When" (#2964): "(When/While) . . . is attempting a mission" triggers
    // "may be used until the end of the mission attempt" (Glossary › attempting missions, 5.a, p. 16). The first
    // completion is read from the log (`completions`) as the attempt begins.
    selfGain(
      'When this personnel is attempting a mission, if the first mission you completed this game was a space mission, this personnel is attributes +1.',
      {
        span: 'attemptingMission',
        attempting: true,
        attrs: { integrity: 1, cunning: 1, strength: 1 },
        table: { count: 'firstCompleted', missiontype: 's', min: 1 },
      },
    ),
  ]),
  defineCard('Third Neonatal Drone', [
    // (#2876) The hand is counted when the download's stage runs (`costAtMostCardsInHand`): the drone is in play by then,
    // so it is not counted. A download goes into the hand (Play and Draw Cards › Important Game Terms, p. 9).
    whenPlayed(
      'When you play this personnel, you may download a [Bor] personnel whose cost is less than or equal to the number of cards in your hand.',
      {
        steps: [
          {
            kind: 'download',
            of: {
              kind: 'test',
              test: [{ types: ['personnel'], affiliations: ['borg'] }],
              testText: 'a [Bor] personnel whose cost is less than or equal to the number of cards in your hand',
              costAtMostCardsInHand: true,
            },
            upTo: 1,
            to: { kind: 'hand' },
            may: true,
          },
          shuffle(),
        ],
        text: 'You may download a [Bor] personnel whose cost is less than or equal to the number of cards in your hand.',
      },
    ),
  ]),
  defineCard('Fourth Neonatal Drone', [
    // (#2876) The total of the picked events' printed costs is read against the hand when the stage runs (`pick`), as
    // Third Neonatal Drone's bound.
    whenPlayed(
      'When you play this personnel, you may download up to two events with a total cost less than or equal to the number of cards in your hand.',
      {
        steps: [
          {
            ...download(2, 'up to two events with a total cost less than or equal to the number of cards in your hand', [
              { types: ['event'] },
            ]),
            pick: { totalCostAtMostCardsInHand: true },
          },
          shuffle(),
        ],
        text: 'You may download up to two events with a total cost less than or equal to the number of cards in your hand.',
      },
    ),
  ]),
  defineCard('First Unstable', [
    // (#2849) The random discard is a "may" cost with the download after it, as Pemberton's: a Skip of the discard runs
    // no download.
    whenPlayed('When you play this personnel, you may discard a random card from hand to download an event.', {
      steps: [{ ...discardRandomFromHand(), may: true }, download(1, 'an event', [{ types: ['event'] }]), shuffle()],
      text: 'You may discard a random card from hand to download an event.',
    }),
  ]),
  defineCard('Vulcan Tricorder', [
    // An equipment's ability (#2788, source `group`): offered from the Tricorder in the attempting away team or crew, one
    // offer per [SF] Leadership personnel there, "personnel present" (Other Important Rules › Present, p. 13). The
    // Leadership is the printed skill, as a card test reads it.
    usedInAttempt({
      text: 'While facing a dilemma, you may discard a card from hand to have your [SF] Leadership personnel present gain Biology, Geology, or Science until the end of that dilemma.',
      label: 'Gain Biology, Geology or Science',
      window: 'facingDilemma',
      source: 'group',
      who: [{ types: ['personnel'], affiliations: ['starfleet'], skills: ['leadership'] }],
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'oneOf',
            of: [
              { kind: 'namedSkill', skill: 'Biology' },
              { kind: 'namedSkill', skill: 'Geology' },
              { kind: 'namedSkill', skill: 'Science' },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  // "At the end of each of your turns" (#2190), mandatory: the top card of the draw deck onto the event. Not modelled:
  // the play requirement and "Order - Discard a card placed on this event to draw a card."
  defineCard('Rule of Acquisition #102', [
    triggered(
      { turn: 'end' },
      triggerRow('At the end of each of your turns, place the top card of your deck on this event.', 'core', { kind: 'turnEnding' }, [
        topOnThis(1),
      ]),
    ),
  ]),
  defineCard('Jean-Luc Picard Bearer of Ill Tidings', [
    // Step 3.b of a bot attempt (#2186): "your Dissident present" is another of the attempting personnel, with the
    // keyword Dissident, present with him; he is a Dissident himself. The page rolls the shuffle. The new top card is a
    // new dilemma at 3.b, so its rows are offered again (the owner's answer on #2186).
    triggered(
      { when: 'dilemma.aboutToReveal' },
      triggerRow(
        "When a dilemma is about to be revealed, if this personnel and your Dissident present are attempting a mission, you may lose 5 points to make that dilemma's owner shuffle and replace the dilemma stack.",
        'self',
        {
          kind: 'aboutToRevealDilemma',
          self: true,
          where: (event, { view, source }) =>
            event.personnel.some(
              (p) =>
                p.id !== source?.id &&
                presentWithSource(view, source, p.id) &&
                personnel(view, { unstopped: true }).some((c) => c.id === p.id && hasKeyword(c, 'dissident')),
            ),
        },
        [shuffleAndReplaceStack()],
        { may: true, useCost: [{ kind: 'score', points: -5 }] },
      ),
    ),
  ]),
  defineCard('Tellarite Cargo Lane Automated Repair Station', [
    // A mission row at the end of the turn (#2188): its slot is "this mission" and "here"; the pick is any Damage card
    // on a ship on its ship row, which goes where the Damage rule sends it (Other Important Rules › Damage, p. 14).
    triggered(
      { turn: 'end' },
      triggerRow(
        'At the end of your turn, if this mission is complete, you may remove a Damage card from one of your ships here.',
        'mission',
        { kind: 'turnEnding', where: damagedShipHere },
        [removeDamage('yourShipsHere')],
        { may: true, condition: thisMissionComplete() },
      ),
    ),
  ]),
  defineCard('Archer IV Survey New World', [
    // (#2196) Rulebook v4, Glossary › attempting missions, 5.c, p. 16: the row answers the pending fail of an attempt
    // here (`aboutToFail`), before the stop. Mandatory, with no "may". The roll is the use's, kept in its action, so an
    // undo and a redo place the same personnel.
    triggered(
      { when: 'attempt.aboutToFail' },
      triggerRow(
        "When you are about to fail a mission attempt here, randomly select a personnel involved to be placed on the bottom of their owner's deck.",
        'mission',
        { kind: 'aboutToFail', where: (event, { sourceSlot }) => sourceSlot?.index === event.missionIndex },
        [],
        { useCost: [{ kind: 'place', of: { kind: 'randomInvolved' }, to: { kind: 'drawDeckBottom' } }] },
      ),
    ),
  ]),
  defineCard('Shuttlepod One Reliable Transport', [
    modifier(SHUTTLEPOD, WHILE, rowAt('self', 'self', { range: ({ source }) => crowded(source, 5, 2) })),
    // Another [SF] ship at either end: the moving ship stands at the mission it leaves, and is not counted there.
    modifier(
      'When this ship is about to move to or from a mission where you have a [SF] ship, subtract 2 from the Range required.',
      ABOUT_TO_MOVE,
      rowAt(
        'moveShip',
        'move',
        subtractWhen((m) => [m.from, m.to].some((c) => shipsAt(m, c).some((s) => hasAffiliation(s, 'starfleet'))), 2),
      ),
    ),
  ]),
  defineCard('Shuttlepod Two Landing Craft', [
    modifier(SHUTTLEPOD, WHILE, rowAt('self', 'self', { range: ({ source }) => crowded(source, 5, 2) })),
    // (#2957) Either end a space mission of the player's: every slot of the table is the player's. The limit is the
    // reduction's own (`onceEachTurn`): the first move of the turn it takes something off records it, and a later move
    // that turn pays its full span. The move is taken with the reduction applied, as Shuttlepod One's, not offered.
    {
      ...modifier(
        'When this ship is about to move to or from your space mission, subtract 3 from the Range required. You may do this only once each turn.',
        ABOUT_TO_MOVE,
        rowAt(
          'moveShip',
          'move',
          subtractWhen((m) => [m.from, m.to].some((c) => slotOf(m, c)?.type === 's'), 3, { onceEachTurn: true }),
        ),
      ),
      limit: ONCE_EACH_TURN,
    },
  ]),
  defineCard('U.S.S. Ganges One of the First', [
    modifier(
      'While you command more than seven personnel aboard this ship, it is Range -3. This ship is attributes +1 for each [DS9] personnel aboard (limit +5).',
      WHILE,
      rowAt('self', 'self', { range: [({ source }) => crowded(source, 7, 3), ganges], ...weaponsAndShields(ganges) }),
    ),
  ]),
  defineCard('U.S.S. Rio Grande Built to Last', [
    // The middle sentence, first, so the model backlog files it under this row (#2154).
    modifier(
      'When this ship is about to move between your headquarters and a non-headquarters mission, subtract 1 from the range required.',
      ABOUT_TO_MOVE,
      rowAt(
        'moveShip',
        'move',
        subtractWhen((m) => movesBetween(m, isHeadquartersCard, (c) => !isHeadquartersCard(c)), 1),
      ),
    ),
    // The first and the last sentences, one row: two rows of a title cannot change the Range from one place. The
    // clause quotes the whole text, the middle sentence that the row above models too.
    modifier(
      'While you command more than seven personnel aboard this ship, it is range -3. When this ship is about to move between your headquarters and a non-headquarters mission, subtract 1 from the range required. While your Engineer is aboard, this ship is Range +1.',
      WHILE,
      rowAt('self', 'self', {
        range: ({ source }) => crowded(source, 7, 3) + (crewPersonnel(source).some((p) => hasSkill(p, 'engineer')) ? 1 : 0),
      }),
    ),
  ]),
  defineCard('Sarajevo Starfleet Vessel', [
    modifier(
      'While you have a Transporters personnel aboard this ship, it is attributes +1.',
      WHILE,
      rowAt(
        'self',
        'self',
        shipAttributes(({ source }) => (crewPersonnel(source).some((p) => hasSkill(p, 'transporters')) ? 1 : 0)),
      ),
    ),
  ]),
  defineCard('Enterprise Finally Ready to Swim', [
    // A personnel with no species adds none.
    modifier(
      'While you have three different species aboard this ship, it is attributes +2.',
      WHILE,
      rowAt(
        'self',
        'self',
        shipAttributes(({ source }) => (new Set(crewPersonnel(source).map(speciesOf).filter(Boolean)).size >= 3 ? 2 : 0)),
      ),
    ),
  ]),
  defineCard('Preeminent Precision', [
    mustCommand('event', 3, '[SF]'),
    // (#2557) The cost stops an [SF] Engineer aboard a ship, and records that ship; the change is Range +2 on it, kept
    // until `nextTurn` (the table's `turnTimed`), so its remaining Range rises by 2 for this turn.
    ordered({
      text: 'Stop your [SF] Engineer aboard your ship to make that ship Range +2 until the end of this turn.',
      cost: [
        {
          kind: 'stop',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], affiliations: ['starfleet'], skills: ['engineer'] }],
            text: 'your [SF] Engineer aboard your ship',
            aboardShip: true,
          },
        },
      ],
      steps: [
        { kind: 'modify', of: { kind: 'costShip' }, changes: { range: 2 }, text: 'make that ship Range +2 until the end of this turn' },
      ],
    }),
  ]),
  defineCard("Earth Humanity's Home", [
    printedHeadquartersRule('You may play [SF] cards, [NA] cards, and equipment at this mission.'),
    // Only the player's missions count: "no other space mission" of an opponent is not on the table.
    missionAbility(
      'Earth',
      'When you complete a space mission, if no other space mission has been completed, score 10 points.',
      COMPLETED,
      {
        trigger: 'onComplete',
        completion: {
          kind: 'score',
          condition: { kind: 'noOtherCompleted', missionType: 's' },
          steps: [score(10)],
          notChecked: "an opponent's completed space missions",
        },
        watches: { missionType: 's' },
      },
    ),
  ]),
  defineCard('Rura Penthe Escape Gulag', [
    missionAbility(
      'Rura Penthe',
      'Your [Kli] personnel may attempt this mission, replacing its requirements during that attempt with Geology, Officer, Security, and Strength>28.',
      ALWAYS,
      {
        trigger: 'requirements',
        requirements: { kind: 'replace', icon: '[kli]', affiliation: 'klingon', skills: 'Geology, Officer, Security, and Strength>28' },
      },
    ),
  ]),
  // #2861: as Ligon II Obtain Vaccine, for personnel that are not [SF].
  defineCard('Draylax System Investigate Stalled Ship', [
    missionAbility(
      'Draylax System',
      'Your personnel of any affiliation may attempt this mission, replacing its requirements during that attempt with Biology, Officer, 2 Treachery, and Strength>36.',
      ALWAYS,
      {
        trigger: 'requirements',
        requirements: { kind: 'replace', anyAffiliation: true, skills: 'Biology, Officer, 2 Treachery, and Strength>36' },
      },
    ),
  ]),
  defineCard("That's the Last Time", [
    // "To play this event, you must command three [SF] personnel. Discard a card from hand to draw two cards.
    // Destroy this event."
    resolvedAs(
      'To play this event, you must command three [SF] personnel. Discard a card from hand to draw two cards. Destroy this event.',
      [discardFromHand(1), draw(2)],
      // The discard picked in the hand arc, on the prompt (#2463).
      { prompt: 'inPlace' },
    ),
  ]),
  defineCard('Jeffrey Pierce On The Edge', [
    costAction('You may play this personnel at cost +1 to choose a [SF] personnel present.', mayCostModel(1, 'Choose a [SF] personnel')),
    // (#3090) He is present with himself, and the text has no "another", so he may be the one. Not by dilemmas alone: no
    // effect, no end of a combat and no failed attempt stops that personnel, and no cost that stops it can be paid with it.
    boughtByCost('That personnel cannot be stopped until the end of this turn.', {
      steps: [
        {
          kind: 'forbid',
          verb: 'stop',
          of: { kind: 'pickedPersonnel', present: true, test: [{ affiliations: ['starfleet'] }], text: 'a [SF] personnel present' },
          by: 'anything',
          until: 'turn',
        },
      ],
      text: 'Choose a [SF] personnel present. That personnel cannot be stopped until the end of this turn.',
    }),
  ]),
  defineCard("T'Pol Subcommander", [
    selfGain('While this personnel is present with a Human, she gains Diplomacy and Exobiology.', {
      span: 'attemptingMission',
      skills: ['Diplomacy', 'Exobiology'],
      partner: { anyOf: [{ traits: ['human'] }], count: 1 },
    }),
  ]),
  defineCard('Charles Tucker III "Trip"', [
    selfGain('While this personnel is facing a dilemma, he gains Leadership and Security.', {
      span: 'facingDilemma',
      skills: ['Leadership', 'Security'],
    }),
  ]),
  defineCard('Jean Hajar Nova Squadron Navigator', [
    selfGain(
      'While this personnel is facing a dilemma, she is attributes +1 and gains Astrometrics, Navigation, Physics, Security and Transporters.',
      {
        span: 'facingDilemma',
        attrs: { integrity: 1, cunning: 1, strength: 1 },
        skills: ['Astrometrics', 'Navigation', 'Physics', 'Security', 'Transporters'],
      },
    ),
  ]),
  defineCard('Nicholas Locarno Nova Squadron Leader', [
    selfGain(
      'While this personnel is facing a dilemma, he gains Diplomacy, Leadership, Navigation, Officer and Treachery and each Cadet present is attributes +1.',
      { span: 'facingDilemma', skills: ['Diplomacy', 'Leadership', 'Navigation', 'Officer', 'Treachery'] },
    ),
  ]),
  defineCard("Data's Emotion Chip", [
    // (#2972) Each Android of its away team or crew, while he faces a dilemma: "Android" is the species. Not "your": the
    // solo table holds only the player's.
    equipmentFacingGain('While facing a dilemma, each Android present is Integrity +2 and Cunning -1.', {
      attrs: { integrity: 2, cunning: -1 },
      who: { traits: ['android'] },
    }),
    // (#2784, part 5c of #2764) A response to the stop by a dilemma, not a prevent: the stop stands, as Shran In
    // Archer's Debt's. "Present" after the stop: the Android was in the equipment's away team or crew when the stop
    // came (Other Important Rules › Present, p. 13), so it is read with the stopped personnel (`inOneGroup`). Optional.
    triggered(
      { when: 'stopped' },
      triggerRow(
        'When your Android present is stopped by a dilemma, you may examine the top three cards of your deck and replace them in any order.',
        'table',
        {
          kind: 'stopped',
          byDilemma: true,
          where: (event, { view, source }) =>
            event.cards.some((c) => {
              const p = personnel(view, { unstopped: false }).find((q) => q.id === c.id);
              return !!p && hasTrait(p, 'android') && inOneGroup(view, source?.id, p.id);
            }),
        },
        [examineReplace(3, 'topOrdered')],
        { may: true },
      ),
    ),
  ]),
  defineCard("Shran In Archer's Debt", [
    // (#2166) A response to his stop by a dilemma, not a prevent: the stop stands. "Each dilemma beneath a mission is an
    // overcome dilemma" (Glossary › dilemma; Overcoming Dilemmas 4.a), so the row holds only while the dilemma the event
    // names is beneath a mission: most often the stop that ends a dilemma, after which the Resolve puts it there. A stop
    // while the dilemma still has actions left leaves it in the stack, not yet overcome (3.i before 4.a), and a dilemma
    // its own text placed elsewhere is not overcome: neither gives an offer. The discard is the use's cost.
    triggered(
      { when: 'stopped' },
      triggerRow(
        'When this personnel is stopped by a dilemma, you may discard a card from hand to take your overcome dilemma and place it on the bottom of your dilemma pile.',
        'self',
        {
          kind: 'stopped',
          self: true,
          byDilemma: true,
          where: (event, { view }) =>
            !!event.dilemma?.id && view.missions.some((m) => m.underMission.some((c) => c.id === event.dilemma!.id)),
        },
        [overcomeDilemmaToPile()],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
      ),
    ),
  ]),
  defineCard('Raakin Dominant Augment', [
    // (#2195) Rulebook v4, Glossary › attempting missions, 5.c, p. 16: "all of the personnel involved are stopped and
    // all "When . . . fail a mission attempt" triggers … process." The fail's event names the personnel involved, so
    // a `self` row hears it wherever he now is. Mandatory, with no "may". The place in the discard pile is no kill.
    triggered(
      { when: 'attempt.failed' },
      triggerRow(
        "When you fail a mission attempt involving this personnel, place him in his or her owner's discard pile.",
        'self',
        { kind: 'attemptFailed', self: true },
        [],
        { useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }] },
      ),
    ),
  ]),
  defineCard('Travis Mayweather Space Boomer', [
    // [SF] is the ship's affiliation (#2739).
    modifier(
      'While this personnel is aboard your [SF] ship and the first mission you completed this game was a space mission, that ship is Range +2.',
      WHILE,
      rowAt('aboard', 'itsShip', {
        range: ({ view, target }) => (hasAffiliation(target, 'starfleet') && firstCompletedMissionType(view) === 's' ? 2 : 0),
      }),
    ),
  ]),
  defineCard('Sito Jaxa Nova Squadron Pilot', [
    selfGain(
      'While this personnel is facing a dilemma, she is attributes +1 and gains Engineer, Navigation, Programming, Science, and Transporters.',
      {
        span: 'facingDilemma',
        attrs: { integrity: 1, cunning: 1, strength: 1 },
        skills: ['Engineer', 'Navigation', 'Programming', 'Science', 'Transporters'],
      },
    ),
  ]),
  defineCard('Temporal Delineation', [
    // Rulebook v4, Glossary › attempting missions, p. 16: "2. Draw Dilemmas a. "When . . . about to draw dilemmas"
    // triggers process." (#2152)
    // The player's own dilemma pile: in a solo game the player draws for the opponent; in a bot game it would be the
    // bot's card, so the row does not listen there.
    // An interrupt, so an optional offer from the hand (Glossary › actions › Response actions, p. 15), with no cost: its
    // use plays it into the resolving zone, where its `played` event stands (#2520). The shuffle runs with the use; the
    // extra spend is a "may" stage of its own, refused with no [Fut] or [Pa] personnel commanded.
    triggered(
      { when: 'attempt.aboutToDrawDilemmas' },
      triggerRow(
        'When you are about to draw dilemmas, shuffle your dilemma pile. If you command a [Fut] or [Pa] personnel, you may also spend one extra in total cost on dilemmas.',
        'hand',
        { kind: 'aboutToDrawDilemmas', where: (event) => event.bot !== true },
        [shuffleDilemmaPile(), maySpendIfCommands(1, [{ icons: ['[fut]', '[pa]'] }])],
        { may: true },
      ),
    ),
  ]),
  defineCard('Disinterested Visitant', [
    mustCommand('interrupt', 3, '[SF]'),
    // (#2561) "When you attempt a planet mission, if the first mission you completed this game was a space mission,
    // subtract one from the total cost of your opponent may spend on dilemmas for that mission attempt." Step 2.a, as
    // Running a Tight Ship's, whose change of the spend the draw of 2.b reads. An interrupt, so an optional offer from
    // the hand, played by its use (#2520), while the play's requirement holds. "The first mission you completed this game"
    // is the first completion of the effective log (`completions`); with none it is false. Solo or bot, the opponent
    // spends.
    triggered(
      { when: 'attempt.aboutToDrawDilemmas' },
      triggerRow(
        'When you attempt a planet mission, if the first mission you completed this game was a space mission, subtract one from the total cost of your opponent may spend on dilemmas for that mission attempt.',
        'hand',
        { kind: 'aboutToDrawDilemmas', mission: { type: 'p' }, where: (_event, { view }) => firstCompletedMissionType(view) === 's' },
        [changeSpend(-1)],
        { may: true, condition: mustCommandPersonnel(3, '[SF]') },
      ),
    ),
  ]),
  defineCard('He Speaks in Shale', [
    // An interrupt of the hand (#2599), with no cost. The change counts the printed cost of the faced dilemma, read at the
    // use (`facedDilemma`), and ends with that dilemma, the default of a `facingDilemma` row.
    usedInAttempt({
      text: "When your [SF] personnel is facing a dilemma, add that dilemma's cost to each of that personnel's attributes. This effect lasts until the end of that dilemma.",
      label: "Attributes + the dilemma's cost",
      window: 'facingDilemma',
      source: 'hand',
      who: [{ types: ['personnel'], affiliations: ['starfleet'] }],
      steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(1), by: { facedDilemma: 'cost' } }],
    }),
  ]),
  defineCard('Williams Starfleet Commander', [
    // A prevent of the table (#2846, part 5a-1 of #2764), offered on a dilemma's pending stop of another unstopped [SF]
    // personnel present with him (`presentWithSource`), for the one the use names (`preventsOne`). The cost stops him
    // (`stop` of `thisCard`). "If this personnel is facing a dilemma" holds by itself: only a dilemma's pending action
    // raises a pending "about to be stopped" (`preventAboutTo`), and a personnel present with one it takes is in the
    // group that faces it; the stop of a failed attempt (5.c) comes after the facing and is not heard. "In the case of
    // dilemmas, "prevent" response actions can be taken before or after any action of the dilemma." (Glossary › actions
    // › Response actions, p. 15)
    preventAboutTo(
      'When your [SF] personnel present is about to be stopped, if this personnel is facing a dilemma, you may stop this personnel to prevent that.',
      'table',
      ['stop'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && p.id !== source?.id && presentWithSource(view, source, p.id) && hasAffiliation(p, 'starfleet');
        }),
      [{ kind: 'stop', of: { kind: 'thisCard' } }],
      { preventsOne: true },
    ),
  ]),
  defineCard('Phlox Alien Physiologist', [
    // A prevent of the table (#2881, batch 4b-2 of #2763), offered on a dilemma's pending kill of another personnel
    // present with him (`presentWithSource`), for that one (`preventsOne`), as Odo Wayward Link's. His stop is the cost.
    // Its step places that personnel on a headquarters mission where he could be played (`whereCouldBePlayed`, as Common
    // Ground's). With no such headquarters the prevent still happens: "you must perform as much as you can and ignore the
    // rest" (Glossary › actions › Effects, p. 15). "your personnel" is the player's half (#2242).
    preventAboutTo(
      'When your personnel present is about to be killed, you may stop this personnel to prevent that and place that personnel on your headquarters where he or she could be played.',
      'table',
      ['kill'],
      (event, { view, source }) =>
        stoppableFacingDilemma(view, source?.id) && event.cards.some((c) => c.id !== source?.id && presentWithSource(view, source, c.id)),
      [{ kind: 'stop', of: { kind: 'thisCard' } }],
      {
        preventsOne: true,
        steps: [
          {
            kind: 'place',
            of: { kind: 'selected', of: { kind: 'eventSubject' }, text: 'that personnel' },
            to: { kind: 'headquarters', whereCouldBePlayed: true },
          },
        ],
      },
    ),
  ]),
  defineCard('Burrows Diagnostic Tech', [
    // A prevent of the table (#2970, 10a-3 of #2842), offered on a dilemma's pending stop of another unstopped [SF]
    // personnel present with him (`presentWithSource`), for the one the use names (`preventsOne`), as Williams' is. Not his
    // own stop: the cost kills him, so it leaves nothing to prevent and nobody to change. The step makes that personnel
    // attributes +3 on `turnTimed`, as Delegated Assignment's does, which the next turn clears.
    preventAboutTo(
      'When your [SF] personnel present is about to be stopped by a dilemma, you may kill this personnel to prevent that and make that personnel attributes +3 until the end of this turn.',
      'table',
      ['stop'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && p.id !== source?.id && presentWithSource(view, source, p.id) && hasAffiliation(p, 'starfleet');
        }),
      [{ kind: 'kill', of: { kind: 'thisCard' } }],
      {
        preventsOne: true,
        steps: [
          {
            kind: 'modify',
            of: { kind: 'eventSubject' },
            changes: PERSONNEL_PLUS(3),
            text: 'make that personnel attributes +3 until the end of this turn',
          },
        ],
      },
    ),
  ]),
  defineCard('Silik Chameleon', [
    // (#2983, 11b-1 of #2789) A "While … facing a dilemma" action (Glossary › attempting missions, 3.h, p. 17) whose
    // cost, before "to" (Glossary › actions, p. 15), discards a card of the hand the page picks at random. The skill is
    // one the faced dilemma's requirements name, and it outlasts the dilemma: "until the end of this turn".
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may discard a random card from hand to make him gain a skill that is required by that dilemma until the end of this turn. You may do this only once each turn.',
      label: 'Gain a skill the dilemma requires',
      window: 'facingDilemma',
      limit: ONCE_EACH_TURN,
      cost: [{ kind: 'discard', of: { kind: 'randomFromHand' } }],
      steps: [{ kind: 'gain', target: 'self', of: { kind: 'skillRequiredByFacedDilemma' }, until: 'turn' }],
    }),
  ]),
  defineCard('Boothby Groundskeeper', [
    // (#2972) Each Cadet the player commands, Boothby need not attempt; while Boothby is unstopped (Glossary › stopped,
    // p. 20: "You cannot use the game text … of any of your personnel … that are stopped").
    commandedFacingGain('Each of your Cadets is attributes +1 while he or she is facing a dilemma.', {
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      to: { traits: ['cadet'] },
    }),
  ]),
  defineCard('Wesley Crusher Nova Squadron Pilot', [
    // (#2837) A partner is another personnel, so his own Cadet does not count. His Navigation becomes 2.
    selfGain('While this personnel is present with your Cadet, he loses Honor and gains Navigation and Treachery.', {
      span: 'attemptingMission',
      skills: ['Navigation', 'Treachery'],
      loses: ['Honor'],
      partner: { anyOf: [{ traits: ['cadet'] }], count: 1 },
    }),
  ]),
  defineCard('Hoshi Sato Uneasy Educator', [
    // (#2826) The skills count again for the mission's requirements: only a dilemma is faced.
    selfGain('While facing a dilemma, this personnel loses Anthropology and Science.', {
      span: 'facingDilemma',
      loses: ['Anthropology', 'Science'],
    }),
  ]),
  defineCard('Malcolm Reed Weapons Expert', [
    // (#2841) In a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's, "an
    // opponent's dilemma pile". The revealed dilemma is still the top card of the pile (Glossary › reveal, p. 19). One of a
    // printed cost of 3 or less goes face up beneath the non-headquarters mission the player picks; one that costs more
    // stays on top.
    ordered({
      text: "Place this personnel on the bottom of his owner's deck to reveal the top card of an opponent's dilemma pile. If that dilemma costs 3 or less, place it face up beneath your non-[HQ] mission.",
      cost: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } }],
      steps: [
        revealCards({ kind: 'dilemmaPileTop', count: 1 }),
        {
          kind: 'place',
          of: { kind: 'revealedThisWay', maxCost: 3 },
          to: { kind: 'beneathMission', atText: 'your non-headquarters mission', notHeadquarters: true },
        },
      ],
      needsOpponentDilemmaPile: true,
    }),
  ]),
];
