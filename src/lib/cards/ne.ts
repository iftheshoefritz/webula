// The card definitions of NE, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, hasTrait, mustCommandClause, mustCommandPersonnel, rowAt, shipAttributes, toPlay, when } from '../modifiers/builders';
import { counted, type AmountContext } from '../modifiers/model';
import { commanded, crewPersonnel, hasAffiliation, hasKeyword, hasSkill, isPersonnel, printedOf } from '../modifiers/words';
import {
  beginCombat,
  beginEngagement,
  chooseOne,
  destroyThis,
  discardFromHand,
  download,
  downloadCopyOfRevealed,
  fromDiscardToHand,
  losePoints,
  revealCards,
  revealedBeneathMission,
  shuffle,
  stopThis,
  subtractRequirementSkill,
  takeNamedDilemmas,
  unchosenOnThis,
} from '../effectSteps';
import { defineCard, type AbilityInput, type CardDefinition } from './model';
import { ALWAYS, cannotBeStoppedFacingDilemma, modifier, mustCommand, PLAYED, selfGain } from './modifierAbilities';
import { atThisMission, core, events, hasCommanderAboard, personnel, scoreAtLeast, shipWithCommanderAt } from '../tableView';
import { scoreOnCompletion } from '../triggers/titles/completion';
import { drawOnPlay, playedPersonnel } from '../triggers/titles/play';
import { presentWithEquipment, presentWithSource, preventAboutTo, preventRevealed, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { facingPasses } from '../triggers/titles/reveal';
import { discardACard, playDownload } from '../playModels/rows';
import { ordered, resolvedAs, whenPlayed } from './effectAbilities';
import { MINUS } from '../costModels/titles/common';
import { cardTitleOf, rowCardTitleOf } from '../cardTitle';
import { isPersonnel as isPersonnelPlay } from '../playPlaces/words';
import { costAction, costRule } from './costAbilities';
import { forEachChosen } from '../costModels/titles/opponentCost';
import { forEachEventInDiscard } from '../costModels/titles/handAndDiscard';
import { inCore, onLimit, own, withRows } from '../costModels/rows';
import { isCommanderOf } from '../commander';
import { shipOf } from '../costModels/titles/ownCostPlace';
import { times } from '../costModels/titles/standingRule';
import { SKILL_INDEX } from '../dilemmaBot/requirements';
import { triggerRow } from '../triggers/model';
import { wonInvolvingThis } from '../triggers/titles/combat';
import { ONCE_EACH_TURN } from '../useLimit';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import type { DownloadTest } from '../effectSteps';

// All-Out War's group (#2652): "your [Kli] personnel", and its part of "If you win" done by hand.
const ALL_OUT_WAR_TEST: DownloadTest[] = [{ types: ['personnel'], affiliations: ['klingon'] }];
const ALL_OUT_WAR_BY_HAND = "randomly kill three opponent's personnel involved";
import { coverUserPasses } from '../triggers/titles/completion';
import { cannotAttemptEventMissionThisTurn, changeDraw, changeSpend, score, unstop } from '../effectSteps';

// "When this personnel is about to be stopped by a dilemma, you may discard an event from hand to prevent that.": the
// text of Relam and of Mareth, one row for both (#2847).
const preventOwnStopForEvent = (): AbilityInput => ({
  ...preventAboutTo(
    'When this personnel is about to be stopped by a dilemma, you may discard an event from hand to prevent that.',
    'self',
    ['stop'],
    (_event, { view, source }) => !!unstoppedPersonnel(view, source?.id),
    [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['event'] }], text: 'an event' } }],
    { self: true },
  ),
  rank: 10,
});

export const NE: CardDefinition[] = [
  defineCard('William T. Riker Exchange Officer', [
    // A copy of one skill of a Klingon of his away team or crew. "Klingon" is a species: "Affiliations are always
    // referred to by an icon. Any use of the actual word (Klingon, Romulan, etc.) is a reference to species." (Glossary ›
    // species, p. 19)
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may discard a card from hand to make him gain a skill from your Klingon present until the end of that mission attempt.',
      label: 'Gain a skill of a Klingon',
      window: 'facingDilemma',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [
        {
          kind: 'gain',
          target: 'self',
          of: {
            kind: 'copy',
            from: [
              {
                of: { kind: 'present', test: [{ types: ['personnel'], species: ['klingon'] }], text: 'your Klingon present' },
                take: { one: 'skill' },
              },
            ],
          },
          until: 'attempt',
        },
      ],
    }),
  ]),
  defineCard('Broca Grovelling Lackey', [
    // (#2665) The cost discards a card from hand, then reveals an event from hand, which stays there: "after you reveal a
    // card, it returns to the location it was revealed from" (Glossary › reveal, p. 19). The download takes a copy of
    // that event, a card of its card title (Other Important Rules › Uniqueness, p. 13: "Two cards represent the same
    // thing if they have the same card title"), into the hand, and shuffles the deck (Play and Draw Cards › Important
    // Game Terms, p. 9).
    ordered({
      text: 'Discard a card from hand and reveal an event from hand to download a copy of that event. You may do this only once each turn.',
      cost: [
        { kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } },
        { kind: 'reveal', of: { kind: 'fromHand', count: 1, test: [{ types: ['event'] }], text: 'an event' } },
      ],
      limit: ONCE_EACH_TURN,
      steps: [downloadCopyOfRevealed('a copy of that event', [{ types: ['event'] }]), shuffle()],
    }),
  ]),
  defineCard('Relam', [
    // "This personnel" (#2082): the prevent is of Relam's own stop, out of an action that may stop others too, who are
    // still stopped. "If you choose Relam to be stopped by Command Decisions, then use his text to prevent that, you
    // have not completely performed the first effect, and must then randomly select a personnel to be killed."
    // (Execute Orders › Facing Dilemmas, p. 12)
    preventOwnStopForEvent(),
  ]),
  // Mareth (#2847, part 5a-2 of #2764): Relam's text, word for word, so Relam's row.
  defineCard('Mareth', [preventOwnStopForEvent()]),
  defineCard('Beverly Crusher Chief Physician', [
    // (#2784, part 5c of #2764) A response to her stop by a dilemma, not a prevent: the stop stands (Glossary ›
    // stopped, p. 19), as Shran In Archer's Debt's. Optional, "you may" (Glossary › actions › Response actions, p. 15).
    triggered(
      { when: 'stopped' },
      triggerRow(
        'When this personnel is stopped by a dilemma, you may take a [TNG] personnel from your discard pile into hand.',
        'self',
        { kind: 'stopped', self: true, byDilemma: true },
        [fromDiscardToHand(1, '[TNG] personnel', [{ types: ['personnel'], icons: ['[tng]'] }])],
        { may: true },
      ),
    ),
  ]),
  defineCard("B'Etor Romulan Conspirator", [
    // (#2870, part 5b-3 of #2764) An optional response of the table to a dilemma's pending stop of herself (`self`, while
    // she is unstopped: "You cannot use the game text … of any of your personnel … that are stopped", Glossary › stopped,
    // p. 20), not a prevent: her own stop then happens. "Prevent" response actions "can be taken before or after any
    // action of the dilemma" (Glossary › actions › Response actions, p. 15). "Present" is her away team or crew (Other
    // Important Rules › Present, p. 13), read when the use is taken. "That personnel joins this mission attempt" needs no
    // step: the attempting personnel are the unstopped ones of that group (`attemptingCards`).
    triggered(
      { when: 'dilemma.action' },
      triggerRow(
        'When this personnel is about to be stopped by a dilemma, you may unstop a stopped [Rom] personnel present. That personnel joins this mission attempt.',
        'table',
        {
          kind: 'aboutTo',
          byDilemma: true,
          self: true,
          where: (event, { view, source }) => event.op === 'stop' && !!unstoppedPersonnel(view, source?.id),
        },
        [unstop(1, 'a stopped [Rom] personnel present', [{ types: ['personnel'], affiliations: ['romulan'] }], { present: true })],
        { may: true },
      ),
    ),
  ]),
  // "When a card is selected to perform an action and that card cannot perform that action, that action is ignored. …
  // if a player's only Diplomacy or Leadership personnel is Lore, The One, his or her opponent cannot choose him to be
  // stopped by Tense Negotiations" (Execute Orders › Facing Dilemmas, p. 11). His text covers the facing only, "until the
  // end of step 4.a" (Glossary › attempting missions, 3.h): the stop of a failed attempt (5.c) still stops him (#2167).
  defineCard('Five of Twelve Secondary Adjunct of Trimatrix 942', [
    // (#2196) Rulebook v4, Glossary › attempting missions, 5.c, p. 16: "If he or she cannot, all of the personnel
    // involved are stopped …". His part of that stop is a pending action (`aboutToFail`), and the row prevents it for
    // his own card, so the fail stops the others and not him; it still involves him. Mandatory, with no "may". The FOW
    // printing shares the title, and the row.
    triggered(
      { when: 'attempt.aboutToFail' },
      triggerRow(
        'When you fail a mission attempt involving this personnel, he is not stopped.',
        'self',
        { kind: 'aboutToFail', self: true },
        [],
      ),
      'prevent',
    ),
  ]),
  defineCard('Lore The One', [cannotBeStoppedFacingDilemma('While this personnel is facing a dilemma, he cannot be stopped.')]),
  defineCard('Jadzia Dax Sworn Ally', [
    selfGain('While this personnel is present with an Honor Klingon, she is attributes +1 and gains Honor.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Honor'],
      partner: { anyOf: [{ traits: ['klingon'], skills: [SKILL_INDEX.honor] }], count: 1 },
    }),
  ]),
  defineCard('The Sword of Kahless', [
    // An equipment's group row: a Klingon with Honor gets it once.
    modifier(
      'Each of your Klingons and Honor personnel present is Integrity -2, Cunning +1, and Strength +2.',
      ALWAYS,
      rowAt(
        'group',
        'group',
        (() => {
          const klingonOrHonor = ({ target }: AmountContext) =>
            isPersonnel(target) && (hasTrait(target, 'klingon') || hasSkill(target, 'honor'));
          return { integrity: when(klingonOrHonor, -2), cunning: when(klingonOrHonor, 1), strength: when(klingonOrHonor, 2) };
        })(),
      ),
    ),
  ]),
  defineCard('Biological Distinctiveness', [
    modifier(mustCommandClause('event', 3, '[Bor]'), PLAYED, toPlay(mustCommandPersonnel(3, '[Bor]'))),
    // The personnel placed on it in the core (#1887).
    modifier(
      'Each of your [Bor] personnel is attributes +1 for each personnel on this event.',
      ALWAYS,
      rowAt(
        'core',
        'any',
        attributes(({ view, source, target }) =>
          isPersonnel(target) && hasAffiliation(target, 'borg') && commanded(view, target) ? source.placedOn.filter(isPersonnel).length : 0,
        ),
      ),
    ),
    // Its order (#2448): the placed personnel stays in play under the player's command, "If a card you place on an event
    // comes from anywhere under a player's command, it remains under that player's command" (Glossary › play and place,
    // p. 18). A stopped personnel is a candidate too (`commandedNotOwnedOf`).
    {
      clause: 'Order - Place a personnel you command but do not own on this event.',
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: 'Place a personnel you command but do not own on this event.',
          cost: [
            {
              kind: 'place',
              of: { kind: 'commandedNotOwned', test: [{ types: ['personnel'] }], text: 'a personnel you command but do not own' },
              to: { kind: 'onThis' },
            },
          ],
          steps: [],
        },
      },
    },
  ]),
  defineCard('U.S.S. Valiant Red Squad Training Ship', [
    // Cadet is a keyword.
    modifier(
      'This ship is attributes +1 for each of your Cadets aboard (limit +4).',
      ALWAYS,
      rowAt(
        'self',
        'self',
        shipAttributes(counted(({ source }) => crewPersonnel(source).filter((p) => hasKeyword(p, 'cadet')).length, 1, 4)),
      ),
    ),
  ]),
  defineCard('VIP Welcome', [
    mustCommand('event', 3, '[TNG]'),
    // "Plays in your core." The player's own plays only (#1904).
    drawOnPlay(
      'When a player plays a personnel who costs 3 or more, he or she may draw a card.',
      'core',
      (event, { view }) => (playedPersonnel(event, view)?.cost ?? 0) >= 3,
    ),
  ]),
  defineCard('Getting Under Your Skin', [mustCommand('event', 3, '[Rom]')]),
  defineCard('Power Shift', [
    mustCommand('event', 3, '[Rom]'),
    // (#2565) An event of the core, a "While … is attempting a mission" one: "(When/While) . . . is attempting a mission"
    // triggers process and may be used at any time until the end of step 4.a (3.h), and until the end of the mission
    // attempt (5.a) (Glossary › attempting missions, p. 16). The cost loses 5 points (`score -5`, refused with no
    // point to lose: Play and Draw Cards › Paying Costs, p. 8). "Each of your [Rom] personnel" are those of the attempting group with the [Rom] affiliation (`involved`),
    // as Standard Punishment's are: no other personnel of the player's takes part in the attempt.
    usedInAttempt({
      text: 'While your [Rom] personnel is attempting a mission, you may lose 5 points to make each of your [Rom] personnel attributes +1 until the end of this mission attempt.',
      label: 'Each [Rom] attributes +1',
      window: 'attempting',
      source: 'core',
      who: [{ types: ['personnel'], affiliations: ['romulan'] }],
      cost: [{ kind: 'score', points: -5 }],
      steps: [{ kind: 'modify', target: 'involved', changes: PERSONNEL_PLUS(1) }],
    }),
  ]),
  defineCard('Mission Accomplished', [
    // "Plays in your core."
    scoreOnCompletion(
      'When you complete a mission, if you command a staffed ship at that mission with its Commander aboard, score 5 points.',
      'core',
      {},
      5,
      { condition: shipWithCommanderAt() },
    ),
  ]),
  defineCard('Jake Sisko Reporter Behind the Lines', [
    whenPlayed('When you play this personnel, discard a card from hand.', discardACard()),
  ]),
  defineCard('Leeta Rebel Supporter', [
    // The discard picked in the hand arc, on the prompt (#2463).
    whenPlayed('When you play this personnel, discard a card from hand.', { ...discardACard(), prompt: 'inPlace' }),
  ]),
  defineCard('Lenara Kahn Wormhole Theorist', [
    // "… you may examine the top four cards of your deck. You may reveal one event and take it into hand. …"
    whenPlayed(
      'When you play this personnel, you may examine the top four cards of your deck. You may reveal one event and take it into hand. Place the remaining cards on the bottom of your deck in any order.',
      {
        steps: [
          {
            kind: 'examine',
            count: 4,
            take: { kind: 'fixed', count: 1 },
            mustTake: false,
            test: [{ types: ['event'] }],
            testText: 'an event',
            rest: 'bottomOrdered',
            may: true,
          },
        ],
        text: 'You may examine the top four cards of your deck. You may reveal one event and take it into hand. Place the remaining cards on the bottom of your deck in any order.',
      },
    ),
  ]),
  defineCard("O'Brien Founder Agent Provocateur", [
    whenPlayed(
      'When you play this personnel, you may download an Infiltration card.',
      playDownload('an Infiltration card', { keywords: ['infiltration'] }),
    ),
  ]),
  defineCard('Reconnaissance Drone', [
    // "When you play this personnel, you may download a non-Drone personnel, then place that personnel on top of your deck."
    whenPlayed('When you play this personnel, you may download a non-Drone personnel, then place that personnel on top of your deck.', {
      steps: [
        {
          kind: 'download',
          of: { kind: 'test', test: [{ types: ['personnel'], notKeywords: ['drone'] }], testText: 'a non-Drone personnel' },
          upTo: 1,
          to: { kind: 'drawDeckTop' },
          may: true,
        },
        shuffle(),
      ],
      text: 'You may download a non-Drone personnel, then place that personnel on top of your deck.',
    }),
  ]),
  // Krim (#2026): in a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's; "Lose 5
  // points" then "stop this personnel", one payment; the name, the take beneath a completed mission and the shuffle in
  // one stage.
  defineCard('Krim Thoughtful Tactician', [
    ordered({
      text: 'Lose 5 points and stop this personnel to name a dilemma. Choose an opponent to take each copy of that dilemma from his or her dilemma pile, place them beneath your completed mission, then shuffle and replace his or her dilemma pile face down.',
      cost: [
        { kind: 'score', points: -5 },
        { kind: 'stop', of: { kind: 'thisCard' } },
      ],
      steps: [takeNamedDilemmas()],
      needsOpponentDilemmaPile: true,
    }),
  ]),
  defineCard('Field Studies', [
    // (#2548) In a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's, "an
    // opponent's dilemma pile"; in a game by hand the event resolves by hand. The condition of play, "a completed mission
    // and three [Fed] personnel at your space mission", is not checked. "Lose 5 points to reveal" is the score's stage,
    // then the reveal's: the revealed space and dual dilemmas go beneath the space mission the player picks, "that
    // mission", the first by default. "Replace the remaining cards in any order": the rest stay on top of the bot's pile
    // in the order revealed, since the examine rest `topOrdered` reorders only the draw deck.
    resolvedAs(
      "To play this event, you must command acompleted mission and three [Fed] personnel at your space mission. Lose 5 points to reveal the top two cards of an opponent's dilemma pile. Place face up beneath that mission any dilemmas that could be faced there. Replace the remaining cards in any order. Destroy this event.",
      [losePoints(5), revealCards({ kind: 'dilemmaPileTop', count: 2 }), revealedBeneathMission('your space mission', 'space')],
      { needsOpponentDilemmaPile: true },
    ),
  ]),
  defineCard('At What Cost?', [
    // "Lose 5 points to spend 7 additional counters this turn. Destroy this event." The printed cost, and the
    // choice of +7. The points stay by hand (#2543). Types of Cards › Event, p. 4: "Some events instruct you to
    // destroy them (place them in your discard pile) after you play them."
    costRule('Lose 5 points to spend 7 additional counters this turn.', {
      family: 'limit',
      playCost: (play) => ({
        cost: play.printed,
        reason: 'you may lose 5 points to spend 7 more counters this turn',
        choice: { label: 'Raise the limit: +7', limit: 7 },
      }),
    }),
    resolvedAs('Destroy this event.', [destroyThis()]),
  ]),
  defineCard('Treyam Militia Soldier', [
    // "For each event in your discard pile, he is cost -1."
    costAction(
      'When you play this personnel, for each event in your discard pile, he is cost -1.',
      withRows({ title: 'Treyam Militia Soldier', label: 'Treyam', family: 'ownCost' }, own(forEachEventInDiscard)),
    ),
    selfGain('While you have a Medical personnel in your discard pile, this personnel gains Medical.', {
      span: 'attemptingMission',
      skills: ['Medical'],
      table: { count: 'discardPile', anyOf: [{ personnel: true, skills: [SKILL_INDEX.medical] }], min: 1 },
    }),
  ]),
  defineCard('Kulan Militia Soldier', [
    costAction(
      'When you play this personnel, for each event in your discard pile, he is cost -1.',
      withRows({ title: 'Kulan Militia Soldier', label: 'Kulan', family: 'ownCost' }, own(forEachEventInDiscard)),
    ),
    selfGain('While you have a Navigation personnel in your discard pile, this personnel gains Navigation.', {
      span: 'attemptingMission',
      skills: ['Navigation'],
      table: { count: 'discardPile', anyOf: [{ personnel: true, skills: [SKILL_INDEX.navigation] }], min: 1 },
    }),
  ]),
  defineCard('Aaron Conor Born Leader', [
    // "When you play this personnel, choose an opponent. For each headquarters mission he or she commands,
    // this personnel is cost -1."
    costRule('For each headquarters mission he or she commands, this personnel is cost -1.', {
      label: 'Aaron Conor',
      family: 'ownCost',
      playCost: forEachChosen(1, 5, 'Headquarters of the opponent', `${MINUS}1 for each headquarters mission the opponent commands`),
    }),
  ]),
  defineCard('Captain on the Bridge', [
    // "Plays in your core. You may play a Commander that corresponds with your ship aboard that ship. When
    // you do, he or she is cost -1." A "Commander: <ship>." keyword names the ship.
    // The place (#2481): while it is in the core, a personnel whose Commander keyword names a ship on one of the
    // player's ship rows may be played into that ship's crew, wherever the ship is. "The Commander keyword [establishes]
    // a corresponding relationship between the personnel and ship … the game text of other cards may allow you to take
    // advantage of it." (Glossary › Commander, p. 17)
    {
      clause: 'You may play a Commander that corresponds with your ship aboard that ship.',
      is: 'continuous',
      opens: { when: 'play.declared' },
      model: {
        concern: 'place',
        row: {
          grants: (card, table, add) => {
            if (!isPersonnelPlay(card)) return;
            for (const ship of table.slots.flatMap((s) => s.ships))
              if (isCommanderOf(String(card.keywords ?? ''), rowCardTitleOf(ship.card))) add.crew(ship.id);
          },
        },
      },
    },
    // Its family stays `ownCost`, as before its row: it is a card of the core that prices another card's play.
    costAction(
      'When you do, he or she is cost -1.',
      withRows(
        { title: 'Captain on the Bridge', family: 'ownCost' },
        inCore(({ play, facts }) => {
          const ship = play.type === 'personnel' ? shipOf(play, facts) : undefined;
          return ship && isCommanderOf((play.keywords ?? []).join('. '), ship.cardTitle ?? cardTitleOf(ship.title))
            ? { cost: play.printed - 1, reason: `commands ${ship.title}` }
            : null;
        }),
      ),
    ),
  ]),
  defineCard('Hollow Pleasantries', [
    // "Plays in your core. When you play a Vorta, each opponent may draw a card. That Vorta is cost -1." (#1888) One
    // row of data: each copy makes a Vorta personnel cost −1. The opponent's draw stays by hand.
    costRule(
      'That Vorta is cost -1.',
      withRows(
        { title: 'Hollow Pleasantries', family: 'standingRule' },
        inCore(({ play, source }) => {
          const n = core(source, { title: 'Hollow Pleasantries' }).length;
          return n > 0 && play.type === 'personnel' && (play.species ?? []).includes('vorta')
            ? { cost: play.printed - n, reason: `${MINUS}${n} on a Vorta${times(n)}` }
            : null;
        }),
      ),
    ),
  ]),
  defineCard('Anneli', [
    selfGain('While you command an event in your core, this personnel is attributes +1.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      table: { count: 'coreEvents', min: 1 },
    }),
  ]),
  defineCard('Dorian Collins Acting Chief Petty Officer', [
    selfGain(
      'While this personnel is facing a dilemma, she is attributes +1 and gains Anthropology, Engineer, Geology, Honor and Transporters.',
      {
        span: 'facingDilemma',
        attrs: { integrity: 1, cunning: 1, strength: 1 },
        skills: ['Anthropology', 'Engineer', 'Geology', 'Honor', 'Transporters'],
      },
    ),
  ]),
  defineCard('Karen Farris Rigorous Leader', [
    selfGain(
      'While this personnel is facing a dilemma, she is attributes +1 and gains Astrometrics, Engineer, Leadership, Officer, and Security.',
      {
        span: 'facingDilemma',
        attrs: { integrity: 1, cunning: 1, strength: 1 },
        skills: ['Astrometrics', 'Engineer', 'Leadership', 'Officer', 'Security'],
      },
    ),
  ]),
  defineCard('Riley Shepard Confident Cadet', [
    selfGain('While this personnel is facing a dilemma, he is attributes +1 and gains Biology, 2 Navigation, Programming and Security.', {
      span: 'facingDilemma',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Biology', 'Navigation', 'Navigation', 'Programming', 'Security'],
    }),
  ]),
  defineCard('Seth Matthews Red Squad Cadet', [
    selfGain('While this personnel is facing a dilemma, he gains Exobiology and Science.', {
      span: 'facingDilemma',
      skills: ['Exobiology', 'Science'],
    }),
  ]),
  defineCard('Tim Watters Valiant Captain', [
    selfGain('While this personnel is facing a dilemma, he is attributes +1 and gains Diplomacy, 2 Leadership, Officer and Physics.', {
      span: 'facingDilemma',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Diplomacy', 'Leadership', 'Leadership', 'Officer', 'Physics'],
    }),
  ]),
  defineCard('Storage Compartment', [
    // Rulebook v4, Glossary › attempting missions, p. 16: "d. Opponent selects any number (0 or more) of dilemmas from
    // those drawn, uses them to form the dilemma stack, and places the rest face up on the bottom of the dilemma pile.
    // e. "When . . . (choose/chosen) dilemmas" triggers process." (#2177)
    // The chooser's: the player in a solo game. No bot pile holds it, so the row does not listen in a bot game. Every
    // dilemma is planet, space or dual, so the test excludes none, and the row quotes it all the same. "When you have
    // drawn dilemmas, you may take any dilemmas from this event and add them to those drawn." is not modelled.
    triggered(
      { when: 'attempt.chosenDilemmas' },
      triggerRow(
        'When you have chosen dilemmas, you may place one unused planet dilemma or space dilemma on this event instead of beneath your dilemma pile.',
        'core',
        { kind: 'dilemmasChosen', where: (event) => event.bot !== true && event.unchosen.length > 0 },
        [unchosenOnThis(1, 'unused planet dilemma or space dilemma', ['planet', 'space'])],
        { may: true },
      ),
    ),
  ]),
  // (#2283) Involved in the completion, and one of the cover's users (`cover: 'any'`) is a Kai, a Vedek or a Prylar other
  // than Solbor himself.
  defineCard('Solbor Faithful Attendant', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When you complete a mission involving this personnel, if your Kai, other Prylar, or Vedek used a skill to complete it, score 5 points.',
        'table',
        {
          kind: 'missionCompleted',
          cover: 'any',
          where: (event, context) =>
            !!context.source &&
            event.involved.includes(context.source.id) &&
            coverUserPasses([{ keywords: ['kai', 'prylar', 'vedek'] }], { others: true })(event, context),
        },
        [score(5)],
      ),
    ),
  ]),
  defineCard('Natural Instincts', [
    // An interrupt of the hand (#2399). "Name a skill" is the shared "choose a value" of a skill, less those any unstopped
    // personnel facing the dilemma has on the table now (`noneFacingHas`).
    usedInAttempt({
      text: 'When your Bajoran Resistance personnel is facing a dilemma, name a skill that none of your personnel facing that dilemma has. That Bajoran Resistance personnel gains that skill until the end of that dilemma.',
      label: 'Gain a skill',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ keywords: ['bajoran resistance'] }],
      steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [], noneFacingHas: true }, until: 'dilemma' }],
    }),
  ]),
  defineCard('The Rite of Emergence', [
    // An interrupt of the hand (#2641), offered for the whole attempt. The cost is two random discards from the hand, each
    // rolled by the page before the dispatch on the hand the one before it left, never the interrupt itself
    // (`withShuffleOrders`), so an undo, a redo and a reload discard the same two. "Host." is a keyword of the card data.
    // Treachery is a named skill with no pick, and "a skill of your choice" is any skill; both last until the end of
    // the turn, past the attempt's end.
    usedInAttempt({
      text: 'When your Host is attempting a mission, discard two random cards from hand to make him or her gain Treachery and a skill of your choice until the end of this turn.',
      label: 'Gain Treachery and a skill',
      source: 'hand',
      who: [{ types: ['personnel'], keywords: ['host'] }],
      cost: [
        { kind: 'discard', of: { kind: 'randomFromHand' } },
        { kind: 'discard', of: { kind: 'randomFromHand' } },
      ],
      steps: [
        { kind: 'gain', target: 'chosenPersonnel', of: { kind: 'namedSkill', skill: 'Treachery' }, until: 'turn' },
        { kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [] }, until: 'turn' },
      ],
    }),
  ]),
  defineCard('Desperate Sacrifice', [
    // (#2558) "Order - If you command four events, destroy this event to make each player choose two events he or she
    // commands, then destroy each other event he or she commands." The condition counts the events in play, this one
    // among them, and is shown, not enforced, as every order's. The cost destroys this event; the player then keeps the
    // two events picked and the rest are destroyed, every one kept with two or fewer. Only the player's own events: the
    // other players' half is not modelled.
    ordered({
      text: 'If you command four events, destroy this event to make each player choose two events he or she commands, then destroy each other event he or she commands.',
      condition: { kind: 'table', holds: (r) => events(r).length >= 4, text: () => 'you command four events' },
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [{ kind: 'destroy', of: { kind: 'eventsInPlay', keep: 2 } }],
    }),
  ]),
  defineCard('Running a Tight Ship', [
    // (#2561) "When you attempt a space mission using a ship with its Commander aboard, subtract one from the number of
    // dilemmas your opponent may draw and one from the total cost he or she may spend on dilemmas." Step 2.a, "When . . .
    // about to draw dilemmas" (Glossary › attempting missions, p. 16), whose changes the draw of 2.b reads "plus or minus
    // any modifiers, minimum 0". The attempting ship (`event.shipId`) holds its Commander in its crew. In a solo game the
    // player draws the opponent's dilemmas, and in a bot game the bot draws, so the row listens in both (as Damar's).
    // The R2 reprint shares this definition through its card title.
    triggered(
      { when: 'attempt.aboutToDrawDilemmas' },
      triggerRow(
        'When you attempt a space mission using a ship with its Commander aboard, subtract one from the number of dilemmas your opponent may draw and one from the total cost he or she may spend on dilemmas.',
        'core',
        {
          kind: 'aboutToDrawDilemmas',
          mission: { type: 's' },
          where: (event, { view }) => {
            const ship = view.missions.flatMap((m) => m.ships).find((s) => s.id === event.shipId);
            return ship !== undefined && hasCommanderAboard(ship);
          },
        },
        [changeDraw(-1), changeSpend(-1)],
      ),
    ),
  ]),
  defineCard('The Perfect Tool', [
    // #2461: "Plays in your core. During each of your Play and Draw Cards segments, you may spend 1 additional counter for
    // each personnel you command but do not own." The turn's limit, +1 for each unstopped one (#1751), as One With the
    // Borg counts them. The R2 reprint shares the card title, and this definition.
    costRule(
      'During each of your Play and Draw Cards segments, you may spend 1 additional counter for each personnel you command but do not own.',
      withRows(
        { title: 'The Perfect Tool', family: 'limit' },
        onLimit('core', {
          grant: ({ facts }) => {
            const n = facts.commanded.filter((p) => p.notOwned).length;
            return n ? { amount: n, reason: `you command ${n} personnel you do not own` } : null;
          },
        }),
      ),
    ),
  ]),
  defineCard('Allies on the Inside', [
    // An interrupt's order (#2603), used from the hand: its use plays it and removes it from the game, as Homeward
    // Bound's. The download goes into the hand and shuffles the deck (Play and Draw Cards › Important Game Terms, p. 9);
    // the discard after it, a stage of its own, takes as many cards as the printed cost of the downloaded personnel, the
    // player's pick, that personnel among them, or the whole hand when it holds fewer. With no download it takes none.
    ordered({
      text: "Download a Dissident personnel, then discard cards from hand equal to that personnel's cost. Remove this interrupt from the game.",
      cost: [],
      removeFromGame: true,
      steps: [
        download(1, 'a Dissident personnel', [{ types: ['personnel'], keywords: ['dissident'] }]),
        shuffle(),
        { kind: 'discard', of: { kind: 'fromHand', count: 0, byDownloadedCost: true } },
      ],
    }),
  ]),
  defineCard('One-Upsmanship', [
    // An interrupt's order (#2603), used from the hand: its use plays it, and the download puts "that card" back into
    // the draw deck, which the shuffle after it shuffles; the log names the card. "Each copy of that card your opponents
    // command" is not modelled: an opponent's cards in play are #2443.
    ordered({
      text: "Download a personnel or event, then shuffle that card and each copy of that card your opponents command into their owners' decks.",
      cost: [],
      steps: [
        { ...download(1, 'a personnel or event', [{ types: ['personnel'] }, { types: ['event'] }]), to: { kind: 'drawDeck' } },
        shuffle(),
      ],
    }),
  ]),
  defineCard('Knowledge and Experience', [
    mustCommand('interrupt', 3, '[Bor]'),
    // (#2462) An interrupt, as Adapt's: a prevent of the whole revealed dilemma (`preventRevealed`), offered from the
    // hand while an unstopped personnel the player commands but does not own (`notOwned`, `ownerOf`) faces it and the
    // play's requirement holds. "Response actions triggered "when" personnel are "facing a dilemma" can only be used once
    // per dilemma." (Glossary › actions, p. 15) The cost loses 5 points, and the score never goes below 0; "If the cost to
    // play a card or perform an action requires the player to lose points and that player does not have any points,
    // that card cannot be played or that action cannot be taken." (Glossary › lose points, p. 17), so a score of 0
    // offers nothing (`costPayable`). The use removes the card from the game, not to the discard pile.
    preventRevealed(
      'When a personnel you command but do not own is facing a dilemma, lose 5 points to prevent and overcome that dilemma. Remove this interrupt from the game.',
      'hand',
      facingPasses((p) => p.notOwned === true),
      { may: true, useCost: [{ kind: 'score', points: -5 }], removeFromGame: true, condition: mustCommandPersonnel(3, '[Bor]') },
    ),
  ]),
  defineCard('Lying in Wait', [
    // An interrupt of the hand (#2690), a "When … is about to be randomly selected by a dilemma" response, offered on the
    // faced dilemma before its first action while its play has a random selection of personnel still to make (as
    // Shrouded in Light's is: Execute Orders › Facing Dilemmas, p. 11). "If you command a [Rom] personnel at the same
    // mission": one of the attempted mission, stopped or not, since to command a personnel needs no unstopped one. The
    // use makes the dilemma's next random selection two steps (`excludeThenBotChooses`): the player excludes one eligible
    // personnel, which the Resolve waits for, then the bot chooses the selection's count from the rest. A random order
    // stays random, and the dilemma's other random selections keep their kept roll. An exclusion of the only eligible
    // personnel leaves nobody to choose: "you must perform as much as you can" (Glossary › actions › Effects, p. 15).
    usedInAttempt({
      text: "When a personnel is about to be randomly selected by a dilemma, if you command a [Rom] personnel at the same mission, make the selection as follows instead: the player who commands the eligible personnel excludes one from that selection, then the dilemma's owner chooses from the remaining eligible personnel.",
      label: 'Exclude one, opponent chooses',
      window: 'facingDilemma',
      source: 'hand',
      condition: atThisMission({ unstopped: false, affiliation: 'romulan' }, 'a [Rom] personnel', {
        text: 'you command a [Rom] personnel at the same mission',
      }),
      steps: [{ kind: 'changeSelection', to: 'excludeThenBotChooses' }],
    }),
  ]),
  defineCard('Outlining the Stakes', [
    mustCommand('interrupt', 3, '[Rom]'),
    // (#2672) An interrupt of the hand at step 5.b of the player's attempt, once its stack is empty: "b. "(When/While)
    // . . . checking . . . mission requirements" triggers process and may be used until the end of the mission attempt.
    // c. Active Player shows all requirements needed to complete the mission." (Glossary › attempting missions, p. 16).
    // So before 5.c, not at "about to complete" (5.d); "If the mission requirements change at any point during part 5,
    // return to the beginning of part 5" (5.d), so another copy may be used after it. The 5 points are its use cost, and
    // a score of 0 offers nothing (Glossary › lose points, p. 17). "When a skill is lost (subtracted), only one level of
    // that skill is lost." (Glossary › skills, p. 19): one level of the picked skill goes from every branch of the
    // mission's requirements that names it, to the end of the attempt, and the cover step reads what is left
    // (`coverChoiceOf`). Only a skill is offered, and with none left to subtract there is no offer.
    triggered(
      { when: 'attempt.checkingRequirements' },
      triggerRow(
        "When you are checking if your personnel can meet a mission's requirements, lose 5 points to subtract a skill from those requirements.",
        'hand',
        { kind: 'checkingRequirements', where: (event) => event.skills.length > 0 },
        [subtractRequirementSkill()],
        { may: true, useCost: [{ kind: 'score', points: -5 }], condition: mustCommandPersonnel(3, '[Rom]') },
      ),
    ),
  ]),
  defineCard("B'Etor Ambitious Renegade", [
    // (#2875) One stage: the player picks an event of the core, as many cards as its printed cost are revealed, each
    // personnel with Treachery goes to the hand, and the rest stay on top as they were. Not a "may", but with no event in
    // the core nothing is revealed (Glossary › actions › Effects, p. 15).
    whenPlayed(
      'When you play this personnel, reveal cards from the top of your deck equal to the cost of an event in your core. Take each Treachery personnel revealed into your hand. Replace the remaining cards in the same order.',
      {
        steps: [
          {
            ...revealCards({ kind: 'drawDeckTop' }),
            byCoreEventCost: true,
            takeEach: { test: [{ types: ['personnel'], skills: ['treachery'] }], testText: 'Treachery personnel revealed' },
          },
        ],
        text: 'Reveal cards from the top of your deck equal to the cost of an event in your core. Take each Treachery personnel revealed into your hand.',
      },
    ),
  ]),
  defineCard('The Order of Things', [
    // An interrupt (#2617, part 12b of #2361), offered from the hand on a dilemma's pending kill of an unstopped Founder
    // (a keyword or a species, `hasTrait`) or Vorta. The only "about to be killed" the table
    // emits is a dilemma's pending kill (`aboutToEventOf`): on the solo table nothing else kills the player's personnel
    // through a pending action, so the row listens to that one only.
    // The cost kills one of the player's unique Jem'Hadar in the same away team or crew as the personnel the player names
    // (`presentWithSubject`), and the use prevents that one personnel's kill (`preventsOne`). With no such Jem'Hadar it
    // is not offered: "If you meet all the requirements and pay all the costs for taking an action, you may take that
    // action" (Glossary › actions › Effects, p. 15).
    // "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
    // interrupt response actions are optional." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      "When your Founder or Vorta is about to be killed, kill your unique Jem'Hadar present with him or her to prevent that.",
      'hand',
      ['kill'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && (hasTrait(p, 'founder') || hasTrait(p, 'vorta'));
        }),
      [
        {
          kind: 'kill',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], species: ["jem'hadar"], unique: true }],
            text: "your unique Jem'Hadar present",
            presentWithSubject: true,
          },
        },
      ],
      { preventsOne: true },
    ),
  ]),
  defineCard('The First of Many', [
    // (#2643) "Borg" is a personnel of the [Bor] affiliation (Glossary › stopped, p. 19: "if Annexation Drone was your
    // only Borg"). An interrupt of the hand, an optional response to the stop (Glossary › actions › Response actions,
    // p. 15), played into the resolving zone by its use; the discard of the top card of the deck is the use's cost. The
    // stop is heard while the attempt is in progress (`attempt` on the event), with the stopped Borg in the attempt's
    // group: a dilemma's stop, a 3.g hook's, or the player's own cost's. The stop of a fail (5.c, Glossary › attempting
    // missions, p. 16) comes after the attempt ended, so it gives no offer. "Present" is the away team or the crew of
    // the stopped Borg (Other Important Rules › Present, p. 13), less the cards the stop named. "The Borg you unstop
    // joins the mission attempt" needs no step: the attempting personnel are the unstopped ones of that group
    // (`attemptingCards`), so once unstopped it attempts again.
    triggered(
      { when: 'stopped' },
      triggerRow(
        'When your Borg is stopped while attempting a mission, discard the top card of your deck to unstop one of your other stopped Borg present. The Borg you unstop joins the mission attempt.',
        'hand',
        {
          kind: 'stopped',
          where: (event, { view }) => {
            const at = event.attempt;
            if (!at) return false;
            const named = new Set(event.cards.map((c) => c.id));
            const group = personnel(view, { unstopped: false }).filter(
              (p) => p.missionIndex === at.missionIndex && p.shipId === at.shipId && hasAffiliation(p, 'borg'),
            );
            return group.some((p) => named.has(p.id)) && group.some((p) => p.stopped && !named.has(p.id));
          },
        },
        [
          unstop(1, 'one of your other stopped Borg present', [{ types: ['personnel'], affiliations: ['borg'] }], {
            at: 'eventSubjectsPresent',
          }),
        ],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 1 } }] },
      ),
    ),
  ]),
  // (#2671) "When your mission attempt ends": its fail (5.c) or its completion (5.a, Glossary › attempting missions,
  // p. 16), one row each, as Data Laughing's. An interrupt of the hand, played into the resolving zone by its use, while
  // the play's requirement holds; the lost points are the use's cost. "Who became stopped during that mission attempt":
  // the personnel stopped at the end and not as the attempt began, which the end's event carries (`stoppedDuring`), the
  // ones the fail stopped too, since 5.c stops them before the fail's triggers process; each is unstopped wherever it is
  // now. An end with none recorded (an entry from before, or a completion outside an attempt) gives no offer. "You cannot
  // attempt that same mission again this turn": a ban on the event's mission until the end of the turn, which warns on
  // a second attempt there (`attemptWarningsOf`).
  defineCard('Indomitable', [
    mustCommand('interrupt', 3, '[Bor]'),
    ...(['attempt.failed', 'mission.completed'] as const).map((when) =>
      triggered(
        { when },
        triggerRow(
          'When your mission attempt ends, lose 5 points to unstop each of your personnel who became stopped during that mission attempt. You cannot attempt that same mission again this turn.',
          'hand',
          { kind: when === 'attempt.failed' ? 'attemptFailed' : 'missionCompleted', where: (event) => event.stoppedDuring !== undefined },
          [
            unstop(0, 'each of your personnel who became stopped during that mission attempt', [{ types: ['personnel'] }], {
              at: 'eventStoppedDuringAttempt',
              each: true,
            }),
            cannotAttemptEventMissionThisTurn(),
          ],
          { may: true, useCost: [{ kind: 'score', points: -5 }], condition: mustCommandPersonnel(3, '[Bor]') },
        ),
      ),
    ),
  ]),
  // All-Out War (#2652): the verb begin combat, or an engagement, the player's choice: a `chooseOne` whose options each
  // begin one. An option is offered only while a group may begin it (`chooseOnePayable`): an engagement needs a staffed
  // ship with an unstopped [Kli] personnel aboard (Other Important Rules › Engagements, p. 14), and the order is offered
  // while either may. "randomly kill three opponent's personnel involved": the opponent's personnel are not on the table
  // (#2242), so on a win the log and the panel tell the player to kill them by hand.
  defineCard('All-Out War', [
    // "Lose 5 points to play": "If the cost to play a card or perform an action requires the player to lose points and
    // that player does not have any points, that card cannot be played" (Glossary › lose points, p. 17). The requirement
    // is a PLAYED row, the loss a mandatory row on the card's own play, which stops at 0 with 1 to 4 points.
    modifier('Lose 5 points to play in your core.', PLAYED, toPlay(scoreAtLeast(1, { text: 'you must have points to lose' }))),
    whenPlayed('Lose 5 points to play in your core.', { text: 'Lose 5 points.', steps: [losePoints(5)] }),
    ordered({
      text: "Destroy this event to begin combat or an engagement involving your [Kli] personnel. If you win, randomly kill three opponent's personnel involved.",
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [
        chooseOne(
          {
            text: 'begin combat',
            steps: [beginCombat('[Kli] personnel', ALL_OUT_WAR_TEST, [], { byHand: ALL_OUT_WAR_BY_HAND })],
          },
          {
            text: 'begin an engagement',
            steps: [beginEngagement('[Kli] personnel', ALL_OUT_WAR_TEST, [], { byHand: ALL_OUT_WAR_BY_HAND })],
          },
        ),
      ],
    }),
  ]),
  defineCard('Emergency Transport Unit', [
    // A prevent of the table (#2881, batch 4b-2 of #2763), offered on a dilemma's pending kill of a personnel present
    // with this equipment (`presentWithEquipment`), for one of them (`preventsOne`), as Borg Nanoprobes'. The cost returns
    // the equipment to the hand. "Instead" replaces the kill, kept on a prevent as Delegated Assignment's is: "He or she is
    // stopped" is the prevent's stop of exactly that personnel (`instead: 'stop'`, as Kelby's), and its step places him
    // or her aboard a ship of the player's at that mission, the player's pick of several (`aboardShipThere`). The
    // replacement needs that ship, so with none there it is not offered. "your personnel" is the player's half; an
    // opponent's personnel is not on the solo table (#2242).
    preventAboutTo(
      "When your personnel present is about to be killed, you may return this equipment to its owner's hand to place that personnel on your ship at this mission instead. He or she is stopped.",
      'table',
      ['kill'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && presentWithEquipment(view, source, p.id) && (view.missions[p.missionIndex]?.ships.length ?? 0) > 0;
        }),
      [{ kind: 'return', of: { kind: 'thisCard' } }],
      {
        preventsOne: true,
        instead: 'stop',
        steps: [
          {
            kind: 'place',
            of: { kind: 'selected', of: { kind: 'eventSubject' }, text: 'that personnel' },
            to: { kind: 'aboardShipThere' },
          },
        ],
      },
    ),
  ]),
  defineCard('Lursa Romulan Conspirator', [
    // An optional response of the table to a dilemma's pending stop (#2865, batch 4c-2 of #2763), not a prevent: the stop
    // then happens. The use names one other [Rom] personnel of the action present with her (`presentWithSource`), whose
    // skill she gains, the player's pick, for the rest of the attempt (`gainsSkillOf` `eventSubject`). She may be about to be
    // stopped by the same action herself.
    triggered(
      { when: 'dilemma.action' },
      triggerRow(
        'When you other [Rom] personnel present is about to be stopped by a dilemma, this personnel may gain one of his or her skills until the end of that mission attempt. You may do this only once each turn.',
        'table',
        {
          kind: 'aboutTo',
          byDilemma: true,
          where: (event, { view, source }) =>
            event.op === 'stop' &&
            event.cards.some((c) => {
              const p = c.id === source?.id ? null : unstoppedPersonnel(view, c.id);
              return !!p && hasAffiliation(p, 'romulan') && presentWithSource(view, source, p.id);
            }),
        },
        [
          {
            kind: 'modify',
            of: { kind: 'thisCard' },
            changes: {},
            gainsSkillOf: { kind: 'eventSubject' },
            until: 'attempt',
            text: "gain one of that personnel's skills until the end of this mission attempt",
          },
        ],
        { may: true, limit: ONCE_EACH_TURN },
      ),
    ),
  ]),
  defineCard('Guinan Listener', [
    // (#2902) No "may": the player scores 5. "When a single action affects multiple players, each player performs that
    // action in turn order starting with the owner of the card." (Glossary › actions, p. 15) The opponents' 5 points are
    // not reachable on the solo table (#2242): the bot keeps no score.
    whenPlayed('When you play this personnel, each player scores 5 points.', {
      steps: [{ kind: 'score', points: 5 }],
      text: 'Each player scores 5 points.',
    }),
  ]),
  defineCard('Goval Follower of the One', [
    // (#2963, 9a-2 of #2795) A "While … attempting a mission" action, the whole attempt (Glossary › attempting missions,
    // p. 16), with its own cost each use, as Mardel Overseer's: the discard from hand of an equipment or an event. The
    // text sets no limit.
    usedInAttempt({
      text: 'While this personnel is attempting a mission, you may discard an equipment or event card from hand to make him attributes +2 until end of this mission attempt.',
      label: 'Attributes +2',
      cost: [
        {
          kind: 'discard',
          of: { kind: 'fromHand', count: 1, test: [{ types: ['equipment', 'event'] }], text: 'an equipment or event card' },
        },
      ],
      steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(2) }],
    }),
  ]),
  defineCard('Dukat Anjohl Tennan', [
    // (#2963, 9a-2 of #2795) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
    // attempting missions, 3.h, p. 17). The cost removes a personnel of the discard pile from the game, the player's
    // pick, as Covenant's: "do not place it in any discard pile" (Glossary › remove from the game, p. 19). The change
    // outlasts the dilemma, "until the end of this mission attempt". No limit: each use pays its own cost.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may remove an Anthropology or Leadership personnel in your discard pile from the game to make this personnel attributes +1 until the end of this mission attempt.',
      label: 'Attributes +1',
      window: 'facingDilemma',
      cost: [
        {
          kind: 'remove',
          of: {
            kind: 'fromDiscardPile',
            test: [{ types: ['personnel'], skills: ['anthropology', 'leadership'] }],
            text: 'an Anthropology or Leadership personnel',
          },
        },
      ],
      steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(1), until: 'attempt' }],
    }),
  ]),
  defineCard('Razka Karn Scavenger', [
    // (#2984, 11b-2 of #2789) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
    // attempting missions, 3.h, p. 17); "discard an event from hand" is the cost (Glossary › actions, p. 15). The value
    // is a copy of the discard pile's [Baj] personnel, the player's pick, that replaces his Integrity (`replace`): his
    // other changes stay on top of it (Glossary › modifications, 2, p. 18). With none there, no offer. It ends with the
    // dilemma, the default of the window.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may discard an event from hand to replace his Integrity with the Integrity of a [Baj] personnel in your discard pile until the end of that dilemma.',
      label: 'Replace his Integrity',
      window: 'facingDilemma',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['event'] }], text: 'an event' } }],
      steps: [
        {
          kind: 'gain',
          target: 'self',
          of: {
            kind: 'copy',
            from: [
              {
                of: { kind: 'discardPile', test: [{ types: ['personnel'], affiliations: ['bajoran'] }], text: 'a [Baj] personnel' },
                take: { replace: 'integrity' },
              },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('Aamin Marritza Honorable Patriot', [
    // (#3016) Elim Garak Crafty Underling's row, offered for the whole attempt (Glossary › attempting missions, p. 16).
    // The discard of an event is the cost (Glossary › actions, p. 15); the pick leaves out the skills he has on the table
    // now (`notTargetHas`), so a gained skill is not offered and a lost one is. Once each turn (`ONCE_EACH_TURN`).
    usedInAttempt({
      text: 'While this personnel is attempting a mission, you may discard an event from hand to make him gain a skill of your choice that he does not already have until the end of that mission attempt. You may do this only once each turn.',
      label: 'Gain a skill',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['event'] }], text: 'an event' } }],
      limit: ONCE_EACH_TURN,
      steps: [{ kind: 'gain', target: 'self', of: { kind: 'skill', exclude: [], notTargetHas: true }, until: 'attempt' }],
    }),
  ]),
  defineCard('Geordi La Forge Conn Officer', [
    // (#2837) "On a planet": in an away team at a planet mission (`here`), attempting it or not, never aboard a ship there.
    selfGain(
      'While this personnel is on a planet, he loses Astrometrics, Navigation and Officer and gains Engineer, Physics and Programming.',
      {
        span: 'attemptingMission',
        skills: ['Engineer', 'Physics', 'Programming'],
        loses: ['Astrometrics', 'Navigation', 'Officer'],
        mission: { missiontype: 'p' },
        here: true,
      },
    ),
  ]),
  defineCard('Day Kannu Field Colonel', [
    // (#3061) A personnel in play, of an away team or a crew, at the result of a combat that involves him (`event.personnel`):
    // "The player with the higher total is the winner. If the totals are tied, there is no winner." (Other Important Rules
    // › Combat and Engagements, p. 14.) Not a "may". Only the player begins combat on the solo table (#2242), so the
    // player's win is the one modelled.
    triggered(
      { when: 'combat.result' },
      triggerRow(
        'When you win combat involving this personnel, score 5 points.',
        'table',
        { kind: 'combatResult', where: wonInvolvingThis },
        [score(5)],
      ),
    ),
  ]),
  defineCard('Data Loyal Brother', [
    // (#3071) A mandatory row of the personnel on the table, "must" with no "may" (Glossary › actions › Response actions,
    // p. 15), at the start of each of the player's turns ("1. Start of Turn", Turn Sequence, p. 8). Two options, the
    // player's choice; the discard is an effect, not a cost, so with no event in the hand only the stop is offered
    // (`chooseOnePayable`).
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of each of your turns, you must discard an event from hand or stop this personnel.',
        'table',
        { kind: 'turnStarted' },
        [
          chooseOne(
            { text: 'discard an event from hand', steps: [discardFromHand(1, false, [{ types: ['event'] }])] },
            { text: 'stop this personnel', steps: [stopThis()] },
          ),
        ],
      ),
    ),
  ]),
  defineCard('Morik', [
    // (#3091) The printed cost of the costliest event of the core, added to each attribute; none with no event there. An
    // event placed on a mission or a ship is not in the core.
    modifier(
      "The cost of the event in your core that has the highest cost is added to this personnel's attributes.",
      ALWAYS,
      rowAt(
        'self',
        'self',
        attributes(({ view }) => Math.max(0, ...view.core.filter((c) => c.type === 'event').map((c) => printedOf(c, 'cost')))),
      ),
    ),
  ]),
];
