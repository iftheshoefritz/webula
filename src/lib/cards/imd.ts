// The card definitions of IMD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, others, rowAt, shipAttributes, when } from '../modifiers/builders';
import { each } from '../modifiers/model';
import { crewPersonnel, hasIcon, hasKeyword, hasSkill, hasWholeIcon, isPersonnel, printedOf } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, FACING_DILEMMA, iconChange, modifier, mustCommand, selfGain, WHILE, immuneToDilemmas } from './modifierAbilities';
import {
  bottomFromHand,
  discardFromHand,
  exchangeHandForBeneath,
  fromHandOnThis,
  download,
  downloadEach,
  drawPersonnelCost,
  nameCard,
  score,
  shuffle,
  topOnThis,
  unstop,
} from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { COST_4_OR_MORE, firstTurn } from '../triggers/titles/turnStart';
import { sourcePicked } from '../triggers/titles/reveal';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import { presentWithSource, preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { ordered, resolvedAs, whenPlayed } from './effectAbilities';
import { playDownload, tableCondition } from '../playModels/rows';
import { MINUS } from '../costModels/titles/common';
import { cardTitleOf } from '../cardTitle';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { anyOpponentHasHadTurn, commands, core, noCardsInHand, personnel } from '../tableView';
import { costAction, costRule } from './costAbilities';
import { firstNonTngPersonnel, isNonTngPersonnel } from '../costModels/titles/standingRule';
import { forEachChosen } from '../costModels/titles/opponentCost';
import { inCore, onLimit, own, ownWhen, withRows } from '../costModels/rows';
import { limitPerTurn, ONCE_EACH_TURN, ONCE_PER_DILEMMA } from '../useLimit';
import { wonInvolving } from '../triggers/titles/combat';
import { replacePickRow } from '../triggers/titles/reveal';

// Call to Arms (#2651): "When you win combat or an engagement involving two of your personnel who both have a cost of 4
// or more". "The player with the higher total is the winner. If the totals are tied, there is no winner." (Other
// Important Rules › Combat and Engagements, p. 14.) The personnel of an engagement are those aboard the involved ships,
// as the begin lists them (`engagementBegan`). One opener holds one timing event, so the clause is two abilities.
const CALL_TO_ARMS =
  'When you win combat or an engagement involving two of your personnel who both have a cost of 4 or more, score 10 points.';
const TWO_COST_4 = wonInvolving({ count: 2, test: COST_4_OR_MORE });

// Call of the Nagus (#2538): "placed beneath your Ferenginar".
const BENEATH_FERENGINAR = { kind: 'beneathMission', title: 'Ferenginar' } as const;

// Weyoun "Defective" Clone's swap (#2917): a picked personnel present with a printed cost of 4 or more, for himself.
const WEYOUN_REPLACES = replacePickRow({ replaced: (p) => printedOf(p, 'cost') >= 4, replacement: 'thisCard' });

export const IMD: CardDefinition[] = [
  defineCard('Jean-Luc Picard Battleship Captain', [
    // "When you play this personnel, if you command two [TNG] personnel who each have a cost of 4 or more, you may
    // download a card." (#2785) The printed cost; Picard himself, a [TNG] personnel of cost 4, is one of the two.
    whenPlayed(
      'When you play this personnel, if you command two [TNG] personnel who each have a cost of 4 or more, you may download a card.',
      {
        ...playDownload('a card', {}),
        condition: tableCondition(
          commands(
            { of: 'personnel', unstopped: true, icon: '[tng]', where: (p) => (p.cost ?? 0) >= 4 },
            '[TNG] personnel of cost 4 or more',
            {
              min: 2,
              text: 'you command two [TNG] personnel who each have a cost of 4 or more',
            },
          ),
        ),
      },
    ),
  ]),
  defineCard('Logan Black', [
    // (#2848) The discard is a "may" cost with the download after it, as Pemberton's: a Skip of the discard runs no
    // download. "Choose one: download X or download Y" is one download whose tests are OR-ed. [SF] is an affiliation, not an icon (#2739).
    whenPlayed(
      'When you play this personnel you may discard a card from hand to choose one: download a Maneuver card or download an [AU][SF] ship.',
      {
        steps: [
          discardFromHand(1, true),
          download(1, 'a Maneuver card or an [AU][SF] ship', [
            { keywords: ['maneuver'] },
            { types: ['ship'], icons: ['[au]'], affiliations: ['starfleet'] },
          ]),
          shuffle(),
        ],
        text: 'You may discard a card from hand to download a Maneuver card or an [AU][SF] ship.',
      },
    ),
  ]),
  defineCard('Standard Punishment', [
    // An interrupt of the hand (#2401), offered for the whole attempt: the trigger "your personnel is attempting a
    // mission" is a state. "Each of your [AU][Pa] personnel" are those of the attempting group with both icons
    // (`involved`): no other personnel of the player's takes part in the attempt, so a change to one would read nowhere.
    usedInAttempt({
      text: 'When your personnel is attempting a mission, make each of your [AU][Pa] personnel attributes +1 until the end of this mission attempt.',
      label: 'Attributes +1',
      source: 'hand',
      who: [{ types: ['personnel'], allIcons: ['[au]', '[pa]'] }],
      steps: [{ kind: 'modify', target: 'involved', changes: PERSONNEL_PLUS(1) }],
    }),
  ]),
  defineCard('Mardel Overseer', [
    // A "While … facing a dilemma" action (#2085), offered as Security Drills is, on the revealed dilemma and between
    // its actions. His attributes rise by the printed cost of the personnel the cost discards, until the end of that
    // dilemma (`TimedChange.untilDilemma`), so the dilemma's later checks count them. The text sets no limit: each use
    // discards another personnel and adds its cost.
    usedInAttempt({
      text: "While this personnel is facing a dilemma, you may discard a personnel from hand to add his or her cost to this personnel's attributes until the end of that dilemma.",
      label: "Attributes + a personnel's cost",
      window: 'facingDilemma',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'] }], text: 'a personnel' } }],
      steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(1), by: 'discardedCost' }],
    }),
  ]),
  defineCard('Gateway Historical Research', [
    // The player of the solo table always takes turn 1, so no opponent has had a turn before the first (#2149,
    // `anyOpponentHasHadTurn`): the row is never offered there. It downloads to the hand.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your turn, if this is your first turn and any opponent has had a turn, you may download a personnel.',
        'mission',
        { kind: 'turnStarted', where: firstTurn },
        [download(1, 'a personnel', [{ types: ['personnel'] }]), shuffle()],
        { may: true, condition: anyOpponentHasHadTurn },
      ),
    ),
  ]),
  defineCard('Revised Chakotay Imposturous First Officer', [
    // The prevent is of one personnel's stop or kill (`preventsOne`), the one the use names among those present with
    // him; he is one of "your personnel present" himself (#2082). A title test reads the card title alone: "When you
    // name a card, you do so by card title only, not subtitle" (Glossary › naming cards, p. 18).
    preventAboutTo(
      'When one of your personnel present is about to be stopped or killed by a dilemma, you may discard a card titled {Chakotay} or Revised Chakotay from hand to prevent that.',
      'table',
      ['stop', 'kill'],
      (event, { view, source }) => event.cards.some((c) => presentWithSource(view, source, c.id)),
      [
        {
          kind: 'discard',
          of: {
            kind: 'fromHand',
            count: 1,
            test: [{ titles: ['chakotay', 'revised chakotay'] }],
            text: 'a card titled {Chakotay} or Revised Chakotay',
          },
        },
      ],
      { preventsOne: true },
    ),
  ]),
  defineCard('Brennan Scott', [
    // The readers floor each value at 0.
    modifier(
      'This personnel is attributes -1 for each card in your hand.',
      ALWAYS,
      rowAt(
        'self',
        'self',
        attributes(({ view }) => -view.hand.length),
      ),
    ),
  ]),
  defineCard('William T. Riker Battleship First Officer', [
    // Another personnel: Riker is [TNG] with a cost of 4 himself, and is not present with himself.
    modifier(
      'While your [TNG] personnel who has a cost of 4 or more is present, this personnel is attributes +2.',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => others(c, (p) => hasIcon(p, 'tng') && printedOf(p, 'cost') >= 4) > 0, 2))),
    ),
  ]),
  defineCard('Nog Bar Owner', [
    modifier(
      'While you have six or more cards in hand, this personnel is attributes +3.',
      WHILE,
      rowAt('self', 'self', attributes(when(({ view }) => view.hand.length >= 6, 3))),
    ),
  ]),
  defineCard('Slar Gorn Slave Master', [
    // The others: Slar, [AU], is not present with himself.
    modifier(
      'This personnel is Cunning +1 and Strength +1 for each [AU] personnel present.',
      ALWAYS,
      rowAt(
        'self',
        'self',
        each(['cunning', 'strength'], (c) => others(c, (p) => hasIcon(p, 'au'))),
      ),
    ),
  ]),
  defineCard('Worf Defiant Commander', [
    // Worf, cost 4, is +1 himself.
    modifier(
      'Each of your personnel present who has a cost of 4 or more is attributes +1.',
      ALWAYS,
      rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && printedOf(target, 'cost') >= 4, 1))),
    ),
  ]),
  defineCard("Hoshi Sato Captain's Woman", [
    // Hoshi is +1 once, with Leadership or without.
    modifier(
      'While you have no cards in hand, this personnel and each of your Leadership personnel present are attributes +1.',
      WHILE,
      rowAt(
        'group',
        'group',
        attributes(
          when(
            ({ view, source, target }) =>
              view.hand.length === 0 && isPersonnel(target) && (target.id === source.id || hasSkill(target, 'leadership')),
            1,
          ),
        ),
      ),
    ),
  ]),
  defineCard('Malcolm Reed Enthusiastic Major', [
    // He is a MACO himself, and is not present with himself. The skills are not modelled here.
    modifier(
      'While your MACO is present, if you have no cards in hand, this personnel is attributes +1 and gains Leadership and Security.',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => c.view.hand.length === 0 && others(c, (p) => hasKeyword(p, 'maco')) > 0, 1))),
    ),
  ]),
  defineCard("T'Pol Not a Slave", [
    modifier(
      'While you have no cards in hand, this personnel is attributes +1.',
      WHILE,
      rowAt('self', 'self', attributes(when(({ view }) => view.hand.length === 0, 1))),
    ),
    costAction(
      'When you play this personnel, if you command an Officer personnel, this personnel is cost -1.',
      withRows(
        { title: "T'Pol Not a Slave", label: "T'Pol", family: 'ownCost' },
        ownWhen(commands(commandedPersonnel({ skill: 'officer' }), 'an Officer personnel'), 1),
      ),
    ),
  ]),
  defineCard('I.S.S. Enterprise Terran Flagship', [
    // Range only.
    modifier(
      'While you have no cards in your hand, this ship is Range +2.',
      WHILE,
      rowAt('self', 'self', { range: ({ view }) => (view.hand.length === 0 ? 2 : 0) }),
    ),
    mustCommand('ship', 3, '[AU]'),
  ]),
  defineCard('Wesley Crusher Battleship Helmsman', [
    // Another personnel of the crew: Wesley is [TNG] with a cost of 4 himself. The skills are not modelled here.
    modifier(
      'While your [TNG] personnel who has a cost of 4 or more is present, the ship this personnel is aboard is attributes +1 and this personnel gains Geology and Science.',
      WHILE,
      rowAt(
        'aboard',
        'itsShip',
        shipAttributes(({ source, target }) =>
          crewPersonnel(target).some((p) => p.id !== source.id && hasIcon(p, 'tng') && printedOf(p, 'cost') >= 4) ? 1 : 0,
        ),
      ),
    ),
  ]),
  defineCard('Unimatrix Zero', [
    mustCommand('event', 3, '[Bor]'),
    // "When you play this event, for each unique Borg personnel you command, this event is cost -1. Plays in
    // your core. You may spend an additional counter each turn." −1 per unique Borg commanded, each name once,
    // and +1 to the limit while a copy is in the core.
    costAction(
      'When you play this event, for each unique Borg personnel you command, this event is cost -1. Plays in your core. You may spend an additional counter each turn.',
      withRows(
        { title: 'Unimatrix Zero', family: 'limit' },
        own(({ play, source }) => {
          // Each unique Borg personnel you command, each name once.
          const borg = personnel(source, { unstopped: true, species: 'borg', where: (p) => !!p.unique });
          const n = new Set(borg.map((p) => cardTitleOf(p.name))).size;
          return n > 0 ? { cost: play.printed - n, reason: `you command ${n} unique Borg` } : null;
        }),
        onLimit('core', { grant: () => ({ amount: 1, reason: 'in your core' }) }),
      ),
    ),
    // While it is in the core (#2570); a second copy changes nothing more.
    iconChange('Each unique personnel you command gains [AU].', { who: { unique: true }, gain: ['[au]'] }),
  ]),
  defineCard('Defiant Mirror Warship', [
    mustCommand('ship', 3, '[AU]'),
    // "When you play this ship, you may discard any number of cards from hand. This ship is cost -1 for each
    // card discarded this way." The requirement of three [AU] personnel is no cost.
    costRule('This ship is cost -1 for each card discarded this way.', {
      label: 'Defiant',
      family: 'ownCost',
      playCost: (play, facts) => {
        const max = facts.hand.filter((c) => c.id !== play.id).length;
        return max > 0
          ? {
              cost: play.printed,
              reason: `you may discard cards from hand, ${MINUS}1 each`,
              choice: { label: 'Cards discarded from hand', step: 1, max },
            }
          : null;
      },
    }),
  ]),
  defineCard("I.S.S. Avenger Admiral's Ship", [
    mustCommand('ship', 3, '[AU]'),
    // (#3051) "(limit +2)": each use makes the ship +1, so at most two uses each turn. The change is on the ship's own
    // card (`thisCard`) until the end of the turn.
    ordered({
      text: 'Discard a card from hand to make this ship attributes +1 (limit +2) until the end of the turn.',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      limit: limitPerTurn(2),
      steps: [
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: { range: 1, weapons: 1, shields: 1 },
          text: 'make this ship attributes +1 until the end of the turn',
        },
      ],
    }),
  ]),
  defineCard('Watch Dog', [
    mustCommand('event', 3, '[AU][SF]'),
    // (#2516) "Order - Place an interrupt from hand on this event." A place, not a play: "When you "place" a card
    // somewhere in play … you have not "played" that card" (Glossary › play and place, p. 18), so the interrupt has no
    // effect and its own card is not destroyed. It goes on this event's `placedOn` while it is in the core, and the
    // order is not offered with no interrupt in hand.
    ordered({
      text: 'Place an interrupt from hand on this event.',
      cost: [],
      steps: [fromHandOnThis(1, 'an interrupt', [{ types: ['interrupt'] }])],
    }),
    // (#2517) A play source beside the hand: while the `facingDilemma` span holds, each interrupt placed on this event
    // in the core is offered as the same interrupt in the hand would be (`asIfInHandOf`), and its use plays it from
    // here to the discard pile. The card stays under the player's command where it was placed: "If a card you place on
    // an event comes from anywhere under a player's command, it remains under that player's command" (Glossary › play
    // and place, p. 18). The hand stays the hand: a cost or a count "from hand" never sees these cards.
    modifier(
      'While your personnel is facing a dilemma, you may play interrupts on this event as if they were in hand.',
      FACING_DILEMMA,
      rowAt('core', 'placedOn', { playFrom: 'allow' }, { words: 'you may play interrupts on this event as if they were in hand' }),
    ),
  ]),
  // The order (#2024) keeps the dilemma's title on Data, shown on the card and in the log, until it is executed again; his
  // protection (#2824) holds while the dilemma he faces has that title.
  defineCard('Data From the City of Rateg', [
    {
      clause: 'Order - Name a dilemma.',
      is: 'action',
      opens: { order: true },
      model: { concern: 'order', row: { text: 'Name a dilemma.', cost: [], steps: [nameCard({ kind: 'dilemma' })] } },
    },
    immuneToDilemmas(
      'While this personnel is facing that dilemma, he cannot be killed or stopped. This effect lasts until this order is executed again.',
      { stop: true, kill: true, when: { named: true } },
    ),
  ]),
  defineCard('Six of Ten Invalidation Drone', [
    // The discard is the cost of the download: with no such card in hand, the player skips. Its cost -1 is a cost model.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of each of your turns, you may discard a card from hand that has a cost of 4 or more to download a card that has a cost of 4 or more.',
        'table',
        { kind: 'turnStarted' },
        [discardFromHand(1, true, COST_4_OR_MORE), download(1, 'a card that has a cost of 4 or more', COST_4_OR_MORE), shuffle()],
        // The discard on the prompt (#2463), where a card of cost less than 4 is dimmed; the opt-in puts the download in the
        // carousel with the carousel on, and the panel with it off (#2464).
        { may: true, prompt: 'inPlace' },
      ),
    ),
    // "When you play this personnel, if you command a unique personnel, she is cost -1."
    costAction(
      'When you play this personnel, if you command a unique personnel, he is cost -1.',
      withRows(
        { title: 'Six of Ten Invalidation Drone', label: 'Six of Ten', family: 'ownCost' },
        ownWhen(commands(commandedPersonnel({ where: (p) => p.unique === true }), 'a unique personnel'), 1),
      ),
    ),
  ]),
  defineCard("Keiko O'Brien Botanist", [
    // "… You may reveal a card that has a cost of 4 or more and take it into your hand. …"
    whenPlayed(
      'When you play this personnel, you may examine the top four cards of your deck. You may reveal a card that has a cost of 4 or more and take it into your hand. Place the remaining cards on the bottom of your deck in any order.',
      {
        steps: [
          {
            kind: 'examine',
            count: 4,
            take: { kind: 'fixed', count: 1 },
            mustTake: false,
            test: [{ costAtLeast: 4 }],
            testText: 'a card with a cost of 4 or more',
            rest: 'bottomOrdered',
            may: true,
          },
        ],
        text: 'You may examine the top four cards of your deck. You may reveal a card that has a cost of 4 or more and take it into your hand. Place the remaining cards on the bottom of your deck in any order.',
      },
    ),
  ]),
  defineCard('Jadzia Dax Soldier of Fortune', [
    // (#2916) An offer of the personnel on the table when the revealed dilemma's kept random selections take her
    // (`sourcePicked`, Glossary › selections, p. 19). The draw picks an unstopped personnel present with her, she too,
    // and any number up to its printed cost (`personnelCost` with `present` and `upTo`); the place then takes as many
    // cards of the hand as the draw drew (`perDrawn`), in the order picked, the last to the very bottom. Not a "may".
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        'When this personnel is randomly selected by a dilemma, draw cards up to the cost of a personnel present, then place the same number of cards from hand on the bottom of your deck in any order.',
        'table',
        { kind: 'dilemmaRevealed', where: sourcePicked },
        [
          { kind: 'draw', count: { kind: 'personnelCost', present: true, upTo: true } },
          {
            kind: 'place',
            of: { kind: 'fromHand', count: 0, perDrawn: true, text: 'the same number of cards' },
            to: { kind: 'drawDeckBottom' },
          },
        ],
      ),
    ),
  ]),
  defineCard('These Are The Voyages', [
    // "Draw a number of cards equal to the cost of one of your personnel, then place three cards from hand
    // on the bottom of your deck in any order. Destroy this event." It resolves in the prompt bar, with no panel
    // (#1870), as Miracle Working does (#2463).
    resolvedAs(
      'Draw a number of cards equal to the cost of one of your personnel, then place three cards from hand on the bottom of your deck in any order. Destroy this event.',
      [drawPersonnelCost(), bottomFromHand(3)],
      { prompt: 'inPlace' },
    ),
  ]),
  defineCard('Revised Doctor Mass Murderer', [
    // "Order - Discard a card titled {The Doctor} or Revised Doctor from hand to download an interrupt." (#1960) The
    // title test matches a persona by prefix, so "The Doctor Emergency Medical Hologram" passes "the doctor".
    ordered({
      text: 'Discard a card titled {The Doctor} or Revised Doctor from hand to download an interrupt.',
      cost: [
        {
          kind: 'discard',
          of: {
            kind: 'fromHand',
            count: 1,
            test: [{ titles: ['the doctor', 'revised doctor'] }],
            text: 'a card titled {The Doctor} or Revised Doctor',
          },
        },
      ],
      steps: [download(1, 'an interrupt', [{ types: ['interrupt'] }]), shuffle()],
    }),
  ]),
  defineCard('Elim Garak Crafty Underling', [
    costAction(
      'When you play this personnel, if you command a Treachery personnel, he is cost -1.',
      withRows(
        { title: 'Elim Garak Crafty Underling', label: 'Elim Garak', family: 'ownCost' },
        ownWhen(commands(commandedPersonnel({ skill: 'treachery' }), 'a Treachery personnel'), 1),
      ),
    ),
    // (#2914) Mardel Overseer's self row with a "When": offered at the moments of the facing (`dilemma.action`). The
    // discard of an [AU] card of the hand is the cost, what comes before "to" (Glossary › actions, p. 15); the skill is
    // the player's pick of any, until the end of that mission attempt.
    usedInAttempt({
      text: 'When this personnel is facing a dilemma, you may discard an [AU] card from hand to make him gain a skill of your choice until the end of that mission attempt.',
      label: 'Gain a skill',
      window: 'facingDilemma',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ icons: ['[au]'] }], text: 'an [AU] card' } }],
      steps: [{ kind: 'gain', target: 'self', of: { kind: 'skill', exclude: [] }, until: 'attempt' }],
    }),
  ]),
  defineCard('Lwaxana Troi Extravagant Ambassador', [
    costAction(
      'When you play this personnel, if you command three [Fed] personnel, she is cost -5.',
      withRows(
        { title: 'Lwaxana Troi Extravagant Ambassador', family: 'ownCost' },
        ownWhen(commands(commandedPersonnel({ affiliation: 'federation' }), '[Fed] personnel', { min: 3 }), 5),
      ),
    ),
  ]),
  defineCard('Weyoun "Defective" Clone', [
    costAction(
      'When you play this personnel, if you command a Law personnel, he is cost -1.',
      withRows(
        { title: 'Weyoun "Defective" Clone', label: 'Weyoun', family: 'ownCost' },
        ownWhen(commands(commandedPersonnel({ skill: 'law' }), 'a Law personnel'), 1),
      ),
    ),
    // Taken on the revealed dilemma's own button, before its first action (`replacePickOptionsOf`, #2917): he takes the
    // place of a picked personnel of his away team or crew whose printed cost is 4 or more, while he is unpicked and
    // unstopped, and "any effects that were about to happen to the original card are transferred to the replacement"
    // (Glossary › replace, p. 19), so the kept roll names him.
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        'When a personnel present who has a cost of 4 or more is randomly selected by a dilemma, you may replace him or her with this personnel.',
        'table',
        { kind: 'dilemmaRevealed', where: WEYOUN_REPLACES.where },
        WEYOUN_REPLACES.steps,
        { may: true },
      ),
    ),
  ]),
  defineCard('Beverly Crusher Battleship Doctor', [
    costAction(
      'When you play this personnel, if you command an [AU][TNG] Officer personnel, she is cost -1.',
      withRows(
        { title: 'Beverly Crusher Battleship Doctor', label: 'Beverly Crusher', family: 'ownCost' },
        ownWhen(
          commands(
            commandedPersonnel({ skill: 'officer', where: (p) => p.icons.includes('[au]') && p.icons.includes('[tng]') }),
            'an [AU][TNG] Officer personnel',
          ),
          1,
        ),
      ),
    ),
    // A prevent of the table (#2850), offered on a dilemma's pending kill of an unstopped personnel with the whole icon
    // [TNG] and a printed cost of 4 or more, present with her (`presentWithSource`), for that one personnel
    // (`preventsOne`). The cost discards any card of the hand, and the use stops him in its place (`instead: 'stop'`):
    // "Only the word "prevent" will prevent a dilemma effect from occurring in the first place" (Glossary › instead,
    // p. 17). "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the
    // dilemma." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When your [TNG] personnel present who has a cost of 4 or more is about to be killed by a dilemma, you may discard a card from hand to stop that personnel instead.',
      'table',
      ['kill'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasWholeIcon(p, '[tng]') && p.cost >= 4 && presentWithSource(view, source, p.id);
        }),
      [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      { preventsOne: true, instead: 'stop' },
    ),
  ]),
  defineCard("Rekar Tool of the Tal'Shiar", [
    costAction(
      'When you play this personnel, if you command an Intelligence personnel, he is cost -1.',
      withRows(
        { title: "Rekar Tool of the Tal'Shiar", label: 'Rekar', family: 'ownCost' },
        ownWhen(commands(commandedPersonnel({ skill: 'intelligence' }), 'an Intelligence personnel'), 1),
      ),
    ),
  ]),
  defineCard('Bareil Antos Petty Thief', [
    // "When you play this personnel, if you command an Anthropology personnel, he is cost -2." (#1749)
    costAction(
      'When you play this personnel, if you command an Anthropology personnel, he is cost -2.',
      withRows(
        { title: 'Bareil Antos Petty Thief', label: 'Bareil Antos', family: 'ownCost' },
        ownWhen(commands(commandedPersonnel({ skill: 'anthropology' }), 'an Anthropology personnel'), 2),
      ),
    ),
  ]),
  defineCard('Deyos Ruthless Administrator', [
    costAction(
      'When you play this personnel, if you command a Vorta, this personnel is cost -1.',
      withRows(
        { title: 'Deyos Ruthless Administrator', label: 'Deyos', family: 'ownCost' },
        ownWhen(commands(commandedPersonnel({ species: 'vorta' }), 'a Vorta'), 1),
      ),
    ),
  ]),
  defineCard('Gint The First Grand Nagus', [
    // "When you play this personnel, if you command an Acquisition personnel, he is cost -3. While you command
    // four cards that have a cost of four or more, you may spend an additional counter each turn." The grant
    // (#1768) is read from the table as it stands, while Gint is unstopped and commanded, he counting himself.
    costAction(
      'When you play this personnel, if you command an Acquisition personnel, he is cost -3.',
      withRows(
        { title: 'Gint The First Grand Nagus', label: 'Gint', family: 'ownCost' },
        ownWhen(commands(commandedPersonnel({ skill: 'acquisition' }), 'an Acquisition personnel'), 3),
        onLimit('unstopped', {
          grant: ({ facts }) => {
            const n = (facts.commandedCosts ?? []).filter((cost) => cost >= 4).length;
            return n >= 4 ? { amount: 1, reason: `you command ${n} cards of cost 4 or more` } : null;
          },
        }),
      ),
    ),
  ]),
  defineCard('Grilka Glorious Lady', [
    costAction(
      'When you play this personnel, if you command an Honor personnel, she is cost -1.',
      withRows(
        { title: 'Grilka Glorious Lady', label: 'Grilka', family: 'ownCost' },
        ownWhen(commands(commandedPersonnel({ skill: 'honor' }), 'an Honor personnel'), 1),
      ),
    ),
  ]),
  defineCard('Julian Bashir Rebel Captain', [
    // "When you play this personnel, choose an opponent. For each headquarters mission he or she commands,
    // this personnel is cost -3."
    costRule('For each headquarters mission he or she commands, this personnel is cost -3.', {
      label: 'Julian Bashir',
      family: 'ownCost',
      playCost: forEachChosen(3, 5, 'Headquarters of the opponent', `${MINUS}3 for each headquarters mission the opponent commands`),
    }),
  ]),
  defineCard('Energize', [
    // "Plays in your core. At the start of each of your turns, place the top card of your deck on this event.
    // The first non-[TNG] personnel you play each turn is cost -2 for each card on this event." The first such
    // personnel takes the discount of the cards on Energize as they stand, none when it has none.
    // (#2566) The place is a mandatory start-of-turn trigger of the event in the core, Rule of Acquisition #102's row at
    // the start of the turn: "When your turn begins, you may complete any actions that happen "at the start of each of
    // your turns." Each of these actions may be performed only once per turn." (Turn Sequence, p. 8). Each copy in the
    // core triggers on its own; with an empty draw deck the place moves nothing.
    triggered(
      { turn: 'start' },
      triggerRow('At the start of each of your turns, place the top card of your deck on this event.', 'core', { kind: 'turnStarted' }, [
        topOnThis(1),
      ]),
    ),
    costRule(
      'The first non-[TNG] personnel you play each turn is cost -2 for each card on this event.',
      withRows(
        { title: 'Energize', family: 'standingRule' },
        inCore(({ play, source }) => {
          const placed = core(source, { title: 'Energize' }).reduce((sum, c) => sum + c.placed, 0);
          return placed > 0 && isNonTngPersonnel(play) && firstNonTngPersonnel.holds(source)
            ? {
                cost: play.printed - 2 * placed,
                reason: `${firstNonTngPersonnel.text(source)}, ${placed} ${placed === 1 ? 'card' : 'cards'} on it`,
              }
            : null;
        }),
      ),
    ),
  ]),
  // (#2282) "Uses a skill to complete a mission": she is a user of the completion's cover (`cover: 'user'`). The discard
  // is the use's cost; the unstop takes every stopped [Fed] personnel at the completed mission.
  defineCard("Erika Benteen Leyton's Adjunct", [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses a skill to complete a mission, you may discard a personnel who has a cost of 4 or more from hand to unstop all your stopped [Fed] personnel at this mission.',
        'table',
        { kind: 'missionCompleted', cover: 'user' },
        [
          unstop(0, 'stopped [Fed] personnel at this mission', [{ types: ['personnel'], affiliations: ['federation'] }], {
            at: 'eventMission',
            each: true,
          }),
        ],
        {
          may: true,
          useCost: [
            {
              kind: 'discard',
              of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], costAtLeast: 4 }], text: 'a personnel of cost 4 or more' },
            },
          ],
        },
      ),
    ),
  ]),
  // (#2282) A user of the cover, with an empty hand when the completion's offer is taken.
  defineCard('Jonathan Archer Covetous Commander', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses a skill to complete a mission, if you have no cards in hand, score 5 points. You may do this only once each turn.',
        'table',
        { kind: 'missionCompleted', cover: 'user', where: (_, { view }) => view.hand.length === 0 },
        [score(5)],
        { limit: ONCE_EACH_TURN },
      ),
    ),
  ]),
  defineCard('Call of the Nagus', [
    // "Download three [Fer] personnel. Choose an opponent to select two of those personnel to be placed beneath your
    // Ferenginar (discard them if you do not command Ferenginar). Then place the other personnel in your hand." (#2538)
    // The selection is the opponent's; on the solo table the player makes it, by the order of the pick, and the log says
    // so (`forOpponent`). The first two cards go beneath the first slot of the player's mission titled Ferenginar, or to
    // the discard pile with none (`otherwise`); the third into the hand. The stage shuffles the deck (Play and Draw Cards
    // › Important Game Terms, p. 9). The resolve sends the event to the discard pile.
    resolvedAs(
      'Download three [Fer] personnel. Choose an opponent to select two of those personnel to be placed beneath your Ferenginar (discard them if you do not command Ferenginar). Then place the other personnel in your hand. Destroy this event.',
      [
        downloadEach(
          3,
          'three [Fer] personnel',
          [{ types: ['personnel'], affiliations: ['ferengi'] }],
          [
            { to: BENEATH_FERENGINAR, otherwise: { kind: 'discardPile' } },
            { to: BENEATH_FERENGINAR, otherwise: { kind: 'discardPile' } },
            { to: { kind: 'hand' } },
          ],
          'the opponent selects (you, on the solo table): the first two beneath your Ferenginar, or discarded without it; the third into your hand',
          { forOpponent: true },
        ),
        shuffle(),
      ],
    ),
  ]),
  defineCard('Brutal Experiments', [
    // An interrupt (#2617, part 12b of #2361), offered from the hand on a dilemma's pending kill of unstopped [AU]
    // personnel facing it. The cost destroys a non-Hand Weapon equipment present with them, one of the away team or crew
    // facing the dilemma (`present`, `triggerCostGroupOf`). The use prevents the kill for every [AU] personnel of the
    // action (`preventsEach`) and stops them in its place (`instead: 'stop'`), the card's effect. "Only the word "prevent" will prevent a
    // dilemma effect from occurring in the first place" (Glossary › instead, p. 17).
    // "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
    // interrupt response actions are optional." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When any number of your [AU] personnel facing a dilemma are about to be killed, destroy a non-Hand Weapon equipment present to prevent that. Those personnel are stopped instead.',
      'hand',
      ['kill'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasWholeIcon(p, '[au]');
        }),
      [
        {
          kind: 'destroy',
          of: {
            kind: 'commanded',
            test: [{ types: ['equipment'], notKeywords: ['hand weapon'] }],
            text: 'a non-Hand Weapon equipment present',
            present: true,
          },
        },
      ],
      { preventsEach: true, instead: 'stop' },
    ),
  ]),
  // "Plays in your core." A core row, not a "may": the score is no choice.
  defineCard('Call to Arms', [
    triggered({ when: 'combat.result' }, triggerRow(CALL_TO_ARMS, 'core', { kind: 'combatResult', where: TWO_COST_4 }, [score(10)])),
    triggered(
      { when: 'engagement.result' },
      triggerRow(CALL_TO_ARMS, 'core', { kind: 'engagementResult', where: TWO_COST_4 }, [score(10)]),
    ),
  ]),
  defineCard('Travis Mayweather Opportunistic Sergeant', [
    // (#2918) "When a card is to be chosen by random selection, shuffle together all eligible cards …" (Glossary ›
    // selections, p. 19): offered while this personnel faces the dilemma, so is among its eligible personnel, before the
    // dilemma's first action as Shrouded in Light's (7. Execute Orders › Facing Dilemmas, p. 11). The use leaves the chosen
    // personnel out of the random selections of the faced dilemma's own text until that dilemma ends (`excludeChosen`),
    // one personnel for each card (`max`). Offered while the hand is empty (`noCardsInHand`). Not modelled: a selection
    // that this personnel is not eligible for, and a random selection outside a dilemma's own text.
    usedInAttempt({
      text: 'When this personnel is an eligible target for a random selection, if you have no cards in hand, you may exclude a [SF] personnel present from that selection.',
      label: 'Exclude from random selections',
      window: 'facingDilemma',
      who: [{ types: ['personnel'], affiliations: ['starfleet'] }],
      condition: noCardsInHand(),
      steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', max: 1 }],
    }),
  ]),
  defineCard('Rom Professional Soldier', [
    // A "When … facing a dilemma" self row (#2921, 6d-2 of #2809), offered at the moments of the facing (Execute Orders ›
    // Facing Dilemmas, p. 11). The verb exchange with a count on one side (Glossary › exchange, p. 17): the player picks
    // two cards of the hand and an interrupt beneath their Ferenginar; the two go beneath it, the interrupt into the hand.
    usedInAttempt({
      text: 'When this personnel is facing a dilemma, you may exchange two cards in hand with an interrupt beneath your {Ferenginar}. You may do this only once each dilemma.',
      label: 'Exchange two cards in hand',
      window: 'facingDilemma',
      limit: ONCE_PER_DILEMMA,
      steps: [exchangeHandForBeneath(2, 'Ferenginar', 'an interrupt', [{ types: ['interrupt'] }])],
    }),
  ]),
  defineCard('Tuvok Coldly Logical Soldier', [
    // (#2958, batch 8b-1 of #2767) A row of the draw deck (`drawDeck`): "(This ability may be used while this personnel
    // is in your deck.)". It hears every download, an effect's or a trigger's, and the turn's downloads come from the
    // log (`thisTurn.downloaded`), the one that fired it among them, so a download of a Tuvok, his own too, ends it for
    // the turn. The download takes a copy of this card into the hand and shuffles: "look through your deck for the
    // specified card, … place it in your hand, and shuffle the remaining cards in your deck" (Play and Draw Cards ›
    // Important Game Terms, p. 9).
    triggered(
      { when: 'cards.downloaded' },
      triggerRow(
        'When you download a card, if you command an [AU] personnel and you have not downloaded a card titled Tuvok this turn, you may also download this personnel. (This ability may be used while this personnel is in your deck.)',
        'drawDeck',
        { kind: 'downloaded', where: (_event, { view }) => !(view.thisTurn?.downloaded ?? []).includes('tuvok') },
        [download(1, 'this personnel', [{ names: ['tuvok coldly logical soldier'] }]), shuffle()],
        {
          may: true,
          condition: tableCondition(commands({ of: 'personnel', unstopped: true, icon: '[au]' }, 'an [AU] personnel')),
        },
      ),
    ),
  ]),
  defineCard('Revised Neelix Hedgehog Ops Officer', [
    // (#2969, 10a-2 of #2842) A "While … facing a dilemma" action of his own, with no limit: each use pays its own cost.
    // The cost discards a card of either card title, read alone: "When you name a card, you do so by card title only,
    // not subtitle" (Glossary › naming cards, p. 18). "Each of your Treachery personnel present" is each unstopped one of
    // the attempting group with the skill on its printed card, Neelix too (`involved`), until the end of the dilemma.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may discard a card titled {Neelix} or Revised Neelix from hand to make each of your Treachery personnel present attributes +1 until the end of this dilemma.',
      label: 'Each Treachery attributes +1',
      window: 'facingDilemma',
      who: [{ types: ['personnel'], skills: ['treachery'] }],
      cost: [
        {
          kind: 'discard',
          of: {
            kind: 'fromHand',
            count: 1,
            test: [{ titles: ['neelix', 'revised neelix'] }],
            text: 'a card titled {Neelix} or Revised Neelix',
          },
        },
      ],
      steps: [{ kind: 'modify', target: 'involved', changes: PERSONNEL_PLUS(1) }],
    }),
  ]),
  defineCard('Soval Idealist', [
    selfGain('While you have no cards in hand, this personnel gains Biology, Exobiology, and Geology.', {
      span: 'attemptingMission',
      skills: ['Biology', 'Exobiology', 'Geology'],
      table: { count: 'hand', max: 0 },
    }),
  ]),
  defineCard('Data Battleship Officer', [
    // (#2824) The one present is another personnel, though he is a [TNG] personnel of cost 6 himself: a card "is present with
    // any other personnel" (Other Important Rules › Present, p. 13).
    immuneToDilemmas('While your [TNG] personnel who has a cost of 4 or more is present, this personnel cannot be stopped by dilemmas.', {
      stop: true,
      when: { present: [{ anyOf: [{ icons: ['[tng]'], minCost: 4 }], count: 1 }] },
    }),
  ]),
];
