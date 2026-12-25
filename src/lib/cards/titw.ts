// The card definitions of TITW, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { mayCostModel } from '../costModels/titles/mayCost';
import { bottomFromHand, download, draw, fromDiscardToHand, revealCards, shuffle } from '../effectSteps';
import {
  attributes,
  completedCount,
  rowAt,
  shipAttributes,
  toPlay,
  when,
  inRegion,
  movesBetween,
  subtractWhen,
} from '../modifiers/builders';
import {
  crewPersonnel,
  hasAffiliation,
  hasIcon,
  hasSkill,
  hasWholeIcon,
  hereAt,
  isPersonnel,
  printedOf,
  vornCrewed,
} from '../modifiers/words';
import { scoreOnCompletion } from '../triggers/titles/completion';
import { commands, ownTimedChangeTotal, staffedShipAtThisMission, type TableView, type ViewCard } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustCommand, PLAYED, selfGain, WHILE } from './modifierAbilities';
import { NO_HEADQUARTERS, ownPlaceRule } from './placeAbilities';
import { playDownload } from '../playModels/rows';
import { ordered, resolvedAs, whenPlayed } from './effectAbilities';
import { ONCE_EACH_TURN } from '../useLimit';
import { costAction, costRule } from './costAbilities';
import { countOf, isSpace, ownModel } from '../costModels/titles/missionCount';
import { own, withRows } from '../costModels/rows';
import { triggerRow } from '../triggers/model';
import { attemptingPersonnel, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';

// An [AU][SF] card (Jonathan Archer Defiant Commander).
const auSf = (c: ViewCard): boolean => hasIcon(c, 'au') && hasAffiliation(c, 'starfleet');

// "aboard a ship with a printed attribute>8" (Bilana System Evaluate Soliton Wave, #2926): the ship of the attempt at the
// slot `index`, whose printed Range, Weapons or Shields is more than 8. A planet attempt has no ship.
const attemptAboardPrintedOver = (view: TableView, index: number, n: number): boolean => {
  const shipId = view.attempt?.missionIndex === index ? view.attempt.shipId : undefined;
  const ship = shipId === undefined ? undefined : view.missions[index]?.ships.find((s) => s.id === shipId);
  return !!ship && (['range', 'weapons', 'shields'] as const).some((q) => printedOf(ship, q) > n);
};

// "While your three [Kli] Treachery personnel are aboard" (I.K.S. Vorn Ship of Traitors).
const VORN = 'While your three [Kli] Treachery personnel are aboard,';

export const TITW: CardDefinition[] = [
  defineCard('Kasidy Yates Freighter Captain', [
    // "Your staffed ship" (#2964): a ship of the player's at the attempted mission with a personnel aboard, as the bot reads
    // "staffed" (`shipsAtMission`). At a space mission the attempting ship is one.
    selfGain(
      'While this personnel is attempting a mission, if your staffed ship is at this mission, she is attributes +2 and gains Honor and Navigation.',
      {
        span: 'attemptingMission',
        attrs: { integrity: 2, cunning: 2, strength: 2 },
        skills: ['Honor', 'Navigation'],
        mission: { staffedShip: true },
      },
    ),
  ]),
  // (#2943) Three [TOS] personnel of the crews of the ships at the completed mission, stopped or not: "aboard" reads no
  // stop. The stop of this ship is the use's cost, which a stopped ship cannot pay; the ship need not be at that mission,
  // which the text does not ask.
  defineCard('U.S.S. Enterprise-B Ill-Prepared Successor', [
    scoreOnCompletion(
      'When your complete a mission, if three of youe [TOS] personnel are aboard at that mission, you may stop this ship to score 10 points.',
      'table',
      {
        where: (event, { view }) =>
          view.missions
            .filter((m) => m.index === event.missionIndex)
            .flatMap((m) => m.ships.flatMap(crewPersonnel))
            .filter((c) => hasWholeIcon(c, '[tos]')).length >= 3,
      },
      10,
      { may: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] },
    ),
  ]),
  defineCard('Bilana System Evaluate Soliton Wave', [
    // (#2926) Read where the table view builds its missions (`pointsChangeOf`): while the attempt here is aboard a ship
    // whose printed Range, Weapons or Shields is more than 8, the view's points of this mission are 10 more, so the point
    // box and every "worth 40 or more" reader read 40. It ends with the attempt, as the view's `attempt` does. Scoring
    // stays manual. The affiliation line, "Any affiliation (except [Bor]) may attempt this mission.", is not modelled.
    modifier(
      'While your personnel are attempting this mission aboard a ship with a printed attribute>8, this mission is worth 10 more points.',
      WHILE,
      rowAt('mission', 'self', { points: ({ view, slot }) => (attemptAboardPrintedOver(view, slot.index, 8) ? 10 : 0) }),
    ),
  ]),
  defineCard('U.S.S. Phoenix Wayward Starship', [
    // (#2197) After the stop of 5.c (Glossary › attempting missions, p. 16). The cost goes first, so the three
    // discarded cards may be the [TNG] card taken.
    triggered(
      { when: 'attempt.failed' },
      triggerRow(
        'When your personnel fail a mission attempt at a space mission, if this ship is at that mission, you may discard the top three cards of your deck to take a [TNG] card in your discard pile into hand. You may do this only once each turn.',
        'table',
        { kind: 'attemptFailed', mission: { type: 's' }, where: (event, { sourceSlot }) => sourceSlot?.index === event.missionIndex },
        [fromDiscardToHand(1, '[TNG] card', [{ icons: ['[tng]'] }])],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 3 } }], limit: ONCE_EACH_TURN },
      ),
    ),
  ]),
  defineCard('Xhosa Sponsored Transport', [
    modifier(
      'While this ship is about to move between a Region: Bajor System mission and a non-Region: Bajor System mission, subtract 1 from the Range required.',
      WHILE,
      rowAt(
        'moveShip',
        'move',
        subtractWhen(
          (m) =>
            movesBetween(
              m,
              (c) => inRegion(c, 'bajor system'),
              (c) => !inRegion(c, 'bajor system'),
            ),
          1,
        ),
      ),
    ),
    // (#3073) A "may" row of the ship on the table at the start of the player's turn ("1. Start of Turn", Turn Sequence,
    // p. 8). Staffed is the rule's own test (`isStaffed`: "All the icons in the ship's staffing requirements" and a
    // personnel of its affiliation, Execute Orders › Order – Move a Ship, p. 10). Offered while the discard pile holds an
    // equipment or a personnel. A place, no download, so no shuffle follows.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of each of your turns, if this ship is staffed at a non-headquarters mission, you may place an equipment or a personnel from your discard pile on top of your deck.',
        'table',
        {
          kind: 'turnStarted',
          where: (_event, { view, source, sourceSlot }) =>
            !!sourceSlot &&
            sourceSlot.type !== 'h' &&
            sourceSlot.ships.some((s) => s.id === source?.id && s.staffed) &&
            view.discard.some((c) => !c.removedFromGame && (c.type === 'equipment' || c.type === 'personnel')),
        },
        [
          {
            kind: 'place',
            of: {
              kind: 'pickedFromSource',
              source: { kind: 'discardPile' },
              upTo: 1,
              exactly: true,
              test: [{ types: ['equipment'] }, { types: ['personnel'] }],
              testText: 'an equipment or a personnel',
            },
            to: { kind: 'drawDeckTop' },
          },
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Neelix Valued Guide', [
    modifier(
      'This personnel is attributes +1 for each of your completed space missions.',
      ALWAYS,
      rowAt(
        'self',
        'self',
        attributes(({ view }) => completedCount(view, 's')),
      ),
    ),
  ]),
  defineCard('Jonathan Archer Defiant Commander', [
    // Archer, [AU][SF], is +1 himself.
    modifier(
      'While you have no cards in hand, each [AU][SF] personnel present is Cunning +1 (and Integrity +1 if they are aboard an [AU][SF] ship).',
      WHILE,
      rowAt('group', 'group', {
        cunning: when(({ view, target }) => view.hand.length === 0 && isPersonnel(target) && auSf(target), 1),
        integrity: when(
          ({ view, target, ship }) => view.hand.length === 0 && isPersonnel(target) && auSf(target) && !!ship && auSf(ship),
          1,
        ),
      }),
    ),
  ]),
  defineCard('Groumall Inauspicious Command', [
    // Any number of ships there give +2 once.
    modifier(
      'While you have a ship in your discard pile, this ship is attributes +2.',
      WHILE,
      rowAt(
        'self',
        'self',
        shipAttributes(({ view }) => (view.discard.some((c) => c.type === 'ship') ? 2 : 0)),
      ),
    ),
  ]),
  defineCard('I.K.S. Vorn Ship of Traitors', [
    modifier(
      `${VORN} this ship is attributes +2.`,
      WHILE,
      rowAt(
        'self',
        'self',
        shipAttributes(({ source }) => (vornCrewed(source) ? 2 : 0)),
      ),
    ),
    // At this mission: the away team and the crews of the ships here, as #1664 reads it, the three aboard too.
    modifier(
      `${VORN} each of your Treachery personnel at this mission is attributes +1.`,
      WHILE,
      rowAt(
        'shipRow',
        'any',
        attributes(({ view, source, slot, target }) =>
          isPersonnel(target) && hasSkill(target, 'treachery') && vornCrewed(source) && hereAt(view, slot!.index, target) ? 1 : 0,
        ),
      ),
    ),
  ]),
  defineCard("U.S.S. Exeter Fleet's Finest", [
    mustCommand('ship', 4, '[TOS]'),
    costAction(
      'You may play this ship at cost +2 to take up to two equipment cards from your discard pile into hand.',
      mayCostModel(2, 'Take two equipment'),
    ),
  ]),
  defineCard('Delta Flyer Rebuilt "Hot Rod"', [
    modifier(
      'To play this ship, you must command four space missions.',
      PLAYED,
      toPlay(commands({ of: 'missions', type: 's' }, 'space missions', { min: 4, text: 'you must command four space missions' })),
    ), // Read from the game text (`playPlaces/parse.ts`, `sameMissionAsShip`): the ship row of each mission with a U.S.S. Voyager.
    ownPlaceRule(
      'While you do not command a headquarters mission, you may play this ship at the same mission as your {U.S.S. Voyager}.',
      NO_HEADQUARTERS,
    ),
  ]),
  defineCard('Starship Defiant Ripe for the Taking', [
    mustCommand('ship', 4, '[AU][SF]'),
    {
      clause: 'You may play this ship at cost +3 to destroy an event (or destroy two Maneuver events).',
      is: 'action',
      opens: { when: 'play.costRelated' },
      response: 'costModifier',
      model: { concern: 'cost', row: mayCostModel(3, 'Destroy an event') },
    },
    {
      clause: 'Order - Place a card from hand on the bottom of your deck.',
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: { text: 'Place a card from hand on the bottom of your deck.', cost: [], steps: [bottomFromHand(1)] },
      },
    },
  ]),
  defineCard('Kira Nerys Ambitious Ally', [
    whenPlayed('When you play this personnel, you may download a ship.', playDownload('a ship', { types: ['ship'] })),
  ]),
  defineCard('Damar Ambitious Glinn', [
    // "Order - Discard a [Car] ship from hand to draw three cards. You may do this only once each turn."
    ordered({
      text: 'Discard a [Car] ship from hand to draw three cards. You may do this only once each turn.',
      cost: [
        {
          kind: 'discard',
          of: { kind: 'fromHand', count: 1, test: [{ types: ['ship'], affiliations: ['cardassian'] }], text: 'a [Car] ship' },
        },
      ],
      limit: ONCE_EACH_TURN,
      steps: [draw(3)],
    }),
  ]),
  defineCard('Christening', [
    // "Reveal your hand. If you do not command a ship and you do not reveal a ship from hand, this event is
    // cost -3." A ship of any ship row is commanded; the played card is not in the hand it reveals.
    costRule(
      'If you do not command a ship and you do not reveal a ship from hand, this event is cost -3.',
      withRows(
        { title: 'Christening', family: 'ownCost' },
        own(({ play, facts }) =>
          (facts.ships ?? []).length === 0 && !facts.hand.some((c) => c.id !== play.id && c.type === 'ship')
            ? { cost: play.printed - 3, reason: 'no ship on the table or in hand' }
            : null,
        ),
      ),
    ),
    // "Reveal your hand. Download a ship. Destroy this event." (#2530) The clause is the whole text: its cost sentence
    // sits between the reveal and the download. The reveal shows the hand to all players; the event itself resolves,
    // so it is not in the hand. The download goes to the hand and shuffles the rest of the deck (Play and Draw Cards ›
    // Download, p. 9). The resolve sends the event to the discard pile.
    resolvedAs(
      'Reveal your hand. If you do not command a ship and you do not reveal a ship from hand, this event is cost -3. Download a ship. Destroy this event.',
      [revealCards({ kind: 'hand' }), download(1, 'a ship', [{ types: ['ship'] }]), shuffle()],
    ),
  ]),
  defineCard('Ronald Tracey Delusional Captain', [
    costAction('You may play this personnel at cost +1 to download a non-Artifact equipment.', mayCostModel(1, 'Download an equipment')),
  ]),
  defineCard('Tom Paris Competitive Pilot', [
    // "When you play this personnel, if you command four space missions, he is cost -3." Four or more.
    costAction(
      'When you play this personnel, if you command four space missions, he is cost -3.',
      ownModel('Tom Paris Competitive Pilot', 'Tom Paris', ({ play, facts }) => {
        const n = countOf(facts, isSpace);
        return n >= 4 ? { cost: play.printed - 3, reason: `you command ${n} space missions` } : null;
      }),
    ),
  ]),
  defineCard('John Harriman Captain of the Enterprise', [
    // (#2914) "Your staffed ship is at this mission" reads as Soltok IV's, of any ship (`staffedShipAtThisMission`): an
    // unstopped ship of the player's at the attempted mission whose crew holds a personnel. At a space mission the
    // attempting ship is one. The skill comes from a [TOS] personnel of the crew of such a ship, never of an away team
    // (`aboardShip`), and never from him. The random discard from the hand is the cost, what comes before "to"
    // (Glossary › actions, p. 15), rolled on the page as Dimensional Shifting's is.
    usedInAttempt({
      text: 'When this personnel is facing a dilemma, if your staffed ship is at this mission, you may discard a random card from hand to make him gain a skill from a [TOS] personnel aboard that ship until the end of that mission attempt.',
      label: 'Gain a skill',
      window: 'facingDilemma',
      condition: staffedShipAtThisMission(null, ''),
      cost: [{ kind: 'discard', of: { kind: 'randomFromHand' } }],
      steps: [
        {
          kind: 'gain',
          target: 'self',
          of: { kind: 'skillOfPersonnel', test: [{ types: ['personnel'], icons: ['[tos]'] }], where: 'atMission', aboardShip: true },
          until: 'attempt',
        },
      ],
    }),
  ]),
  defineCard('Sybok Fanatical Missionary', [
    // (#2961, part 8c-2 of #2767) A response of the table while the faced dilemma's Resolve is about to return it to the
    // dilemma pile (`aboutToReturn`) and he faces it, unstopped: "Each of your personnel involved in a mission attempt
    // is "facing" a dilemma" (Glossary › dilemmas, p. 17), and "You cannot use the game text … of any of your personnel
    // … that are stopped" (Glossary › stopped, p. 20). The event holds only in a bot game, where the dilemma is the
    // bot's (#2242). The removal replaces the return, as Ambitious Intellect's does, so the dilemma's Resolve ends there.
    // Glossary › remove from the game (p. 19): "do not place it in any discard pile. Instead, separate it from all other
    // cards in the game."
    triggered(
      { when: 'dilemma.aboutToReturn' },
      triggerRow(
        "When a dilemma that this personnel is facing is about to be returned to its owner's dilemma pile, you may remove that dilemma from the game. You may do this only once each turn.",
        'table',
        {
          kind: 'aboutToReturn',
          where: (event, { view, source }) => !!unstoppedPersonnel(view, source?.id) && event.personnel.some((c) => c.id === source?.id),
        },
        [{ kind: 'removeFromGame', of: { kind: 'eventDilemma' } }],
        { may: true, limit: ONCE_EACH_TURN },
      ),
    ),
  ]),
  defineCard('Tugat', [
    // (#2799, 9d of #2768) "While this personnel is attempting a mission" is the whole attempt (Glossary › attempting
    // missions, p. 16), the span of the row: it hears a discard from the hand (`cards.discarded`) of a ship, read in the
    // discard pile, while he is among the unstopped attempting personnel, as a stopped card cannot use its game text
    // (Glossary › stopped, p. 20). "Reveal him" shows a card already face up in play, so it costs nothing. "(limit +4)"
    // bounds the total, not the uses: each use is +1 until the end of the turn, so the row is offered while his own
    // changes of the turn and the attempt total less than +4 (`ownTimedChangeTotal`).
    triggered(
      { while: 'selfAttempting', during: 'attemptingMission' },
      triggerRow(
        'While this personnel is attempting a mission, if you discard a ship from hand, you may reveal him to make him attributes +1 until the end of the turn (limit +4).',
        'table',
        {
          kind: 'discarded',
          where: (event, { view, source }) =>
            event.from === 'hand' &&
            attemptingPersonnel(view, view.attempt).some((p) => p.id === source?.id) &&
            ownTimedChangeTotal(view, source?.id, 'strength') < 4 &&
            (event.cards ?? []).some((c) => view.discard.find((d) => d.id === c.id)?.type === 'ship'),
        },
        [
          {
            kind: 'modify',
            of: { kind: 'thisCard' },
            changes: PERSONNEL_PLUS(1),
            text: 'make him attributes +1 until the end of the turn',
          },
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Benjamin Maxwell Misguided Maverick', [
    // (#3021) Khod Conniving Captain's exclusion, of himself alone, offered before the first action of each dilemma he faces
    // while an unstopped [Fed] ship of the player's with a personnel aboard is at the attempted mission. "You may": the
    // player chooses it at each dilemma. "Shuffle together all eligible cards" (Glossary › selections, p. 19): he is not
    // eligible. Not modelled: a random selection outside a dilemma's own text.
    usedInAttempt({
      text: 'While your staffed [Fed] ship is at this mission, you may exclude this personnel from random selections.',
      label: 'Exclude from random selections',
      window: 'facingDilemma',
      condition: staffedShipAtThisMission({ affiliation: 'federation' }, '[Fed]'),
      steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', self: true }],
    }),
  ]),
];
