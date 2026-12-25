// The card definitions of SW, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import {
  destroyEvent,
  download,
  draw,
  drawIfPicked,
  drawPickedCost,
  exchangeDiscardWithDeck,
  exchangeTopForBeneath,
  returnEvent,
  shuffle,
  stopRandomPresent,
  type DownloadTest,
} from '../effectSteps';
import { attributes, hasTrait, rowAt, toPlay } from '../modifiers/builders';
import { each } from '../modifiers/model';
import { hasAffiliation, hasKeyword, hasSkill, hasWholeIcon, isPersonnel, rowQuadrant } from '../modifiers/words';
import { distinctTitleCount, hasCaptive } from '../tableView';
import { keywordEvent, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import {
  ABOUT_TO_MOVE,
  ALWAYS,
  crewAttemptGain,
  groupAttemptGain,
  modifier,
  mustCommand,
  ON_PLACE,
  PLAYED,
  selfGain,
  WHILE,
} from './modifierAbilities';
import { discardACard } from '../playModels/rows';
import { ordered, resolvedAs, whenPlayed } from './effectAbilities';
import { costAction, costRule } from './costAbilities';
import { keywordEventRule } from '../costModels/titles/missionRule';
import { withAbility } from '../costModels/titles/counterLimit';
import { printedHeadquartersRule } from './placeAbilities';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { pickedPresent, sourceFacesRequiring } from '../triggers/titles/reveal';
import { killedAtEndOfTurn } from '../triggers/titles/delayed';
import { scoreOnCompletion, usesSkill } from '../triggers/titles/completion';
import { ONCE_EACH_ATTEMPT, ONCE_EACH_TURN } from '../useLimit';
import {
  isEquipped,
  presentWithEquipment,
  presentWithSource,
  preventAboutTo,
  preventRevealed,
  unstoppedPersonnel,
} from '../triggers/titles/aboutTo';

const quadrant = (c: { row: any }) => rowQuadrant(c.row);

const BRUNT_ORDER =
  "If an opponent commands more events in his or her core than you, return this personnel to his owner's hand to destroy an event.";

// Zek The Grand Nagus (#3042): "a [Fer] personnel".
const FER_PERSONNEL: DownloadTest[] = [{ types: ['personnel'], affiliations: ['ferengi'] }];

export const SW: CardDefinition[] = [
  // (#2967) The ship's gain to each personnel of the Ferengi affiliation in its crew while the crew attempts a space
  // mission whose requirements, as the cards in play change them, name Acquisition or Treachery.
  defineCard('Kurdon', [
    crewAttemptGain(
      'While your personnel are attempting a space mission that requires Acquisition or Treachery, each [Fer] personnel aboard this ship is Cunning +1.',
      {
        span: 'attemptingMission',
        attrs: { cunning: 1 },
        mission: { missiontype: 's', requiresAnySkill: ['acquisition', 'treachery'] },
        who: { affiliation: 'ferengi' },
      },
    ),
  ]),
  // (#2568) "Plays in your core." The start-of-turn row's source is the card beneath one of the player's missions
  // (`beneathMission`), and its filter reads that mission's title: Oo-mox and Ferenginar Financial Hub put cards there.
  // The exchange puts this event in the core and the Rule the player picks beneath that mission; with no Rule in the
  // core it has no effect. "When you do not command three [Fer] personnel, destroy this event." is not modelled: it is a
  // state, not an event, and no trigger waits for a change of the count of commanded personnel (the owner's decision on
  // #2479).
  defineCard('Rule of Acquisition #141', [
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of each of your turns, if this event is beneath your {Ferenginar}, you may exchange it with a Rule in your core.',
        'beneathMission',
        { kind: 'turnStarted', where: (_event, context) => context.sourceSlot?.cardTitle === 'ferenginar' },
        [
          {
            kind: 'exchange',
            original: { place: { kind: 'sourceCard' } },
            replacement: { place: { kind: 'core' }, pick: 'player' },
            filter: [{ kind: 'keyword', keyword: 'rule', text: 'a Rule' }],
          },
        ],
        { may: true },
      ),
    ),
  ]),
  // (#2960, 8c-1 of #2830) "A personnel "uses" one of his or her skills: When meeting a mission or dilemma requirement"
  // (Rulebook v4, Glossary › skills, p. 19). The table records who met a requirement only for a completion, its cover
  // (`cover: 'user'`); a dilemma's Resolve names no users, so the use at a dilemma is not heard. Mandatory, with no "may".
  // "One of your personnel present" is an unstopped personnel of the player's in his away team or crew (Other
  // Important Rules › Present, p. 13), himself among them, as the text says no "another", rolled by the page at the take.
  defineCard('Tolian Soran Renegade Scientist', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses a skill, randomly stop one of your personnel present.',
        'table',
        { kind: 'missionCompleted', cover: 'user' },
        [stopRandomPresent()],
      ),
    ),
  ]),
  // (#2264) "Uses a skill to complete a mission": he is a user of the completion's cover (`cover: 'user'`), which the
  // completion then asks the player for. The score is mandatory.
  defineCard('Kassem Stern Operative', [
    scoreOnCompletion(
      'When this personnel uses a skill to complete a non-[Rom] mission, score 5 points. You may do this only once each turn.',
      'table',
      { cover: 'user', mission: { where: (m) => !m.icons.includes('[rom]') } },
      5,
      { limit: ONCE_EACH_TURN },
    ),
  ]),
  defineCard("Duran'Adar Attentive Sixth", [
    scoreOnCompletion(
      'When this personnel uses a skill to complete an [AQ] mission, score 5 points. You may do this only once each turn.',
      'table',
      { cover: 'user', mission: { quadrant: 'a' } },
      5,
      { limit: ONCE_EACH_TURN },
    ),
  ]),
  // (#2942) The source's entry of the cover holds Biology (`usesSkill`), so a cover where she provides only another skill
  // scores nothing: "A personnel "uses" one of his or her skills: When meeting a mission or dilemma requirement"
  // (Glossary › skills, p. 19).
  defineCard('Daneeka Reassuring Physician', [
    scoreOnCompletion(
      'When this personnel uses Biology to complete a mission, score 5 points.',
      'table',
      { cover: 'user', where: usesSkill('Biology') },
      5,
    ),
  ]),
  // (#2942) As Duran'Adar's, at a mission with the [Baj] icon.
  defineCard('Kira Nerys Pious Major', [
    scoreOnCompletion(
      'When this personnel uses a skill to complete a [Baj] mission, score 5 points. You may do this only once each turn.',
      'table',
      { cover: 'user', mission: { where: (m) => m.icons.includes('[baj]') } },
      5,
      { limit: ONCE_EACH_TURN },
    ),
  ]),
  defineCard('Bruce Maddox Chair of Robotics', [
    selfGain('While this personnel is present with an Android, he is attributes +1 and gains Exobiology and Science.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Exobiology', 'Science'],
      partner: { anyOf: [{ traits: ['android'] }], count: 1 },
    }),
  ]),
  defineCard('Calisthenics Opponent', [
    // He has Security, so he counts himself.
    modifier(
      'This personnel is attributes +1 for each of your Security personnel present.',
      ALWAYS,
      rowAt(
        'self',
        'self',
        attributes(({ group }) => (group ?? []).filter((p) => isPersonnel(p) && hasSkill(p, 'security')).length),
      ),
    ),
  ]),
  defineCard('Quark True Ferengi', [
    // The Rule events in the core, by distinct title.
    modifier(
      'This personnel is Cunning +1 for each Rule you command that has a different card title.',
      ALWAYS,
      rowAt('self', 'self', { cunning: ({ view }) => distinctTitleCount(view.core.filter((c) => hasKeyword(c, 'rule'))) }),
    ),
    // (#2849) Any card of the draw deck. The download names its place, so it goes beneath Ferenginar, not into the hand
    // (Play and Draw Cards › Important Game Terms › Download, p. 9). With no Ferenginar the card is not downloaded.
    whenPlayed('When you play this personnel, you may download a card and place that card beneath your {Ferenginar}.', {
      steps: [{ ...download(1, 'a card', [{}]), to: { kind: 'beneathMission', title: 'Ferenginar' } }, shuffle()],
      text: 'You may download a card and place that card beneath your Ferenginar.',
    }),
  ]),
  defineCard('Exceed Engine Output', [
    // (#2559) "Order - Move your ship with your Engineer aboard to a space mission, then place this event on that ship."
    // The player picks the ship and the space mission; the move is a place to the ship row, which uses no Range (Execute
    // Orders › Move a Ship, p. 10, on `ShipRowTo`). The event then goes on that ship, where the Damage row below applies.
    // With no such ship, or no other space mission to go to, the order has no effect and the event stays in the core.
    ordered({
      text: 'Move your ship with your Engineer aboard to a space mission, then place this event on that ship.',
      cost: [],
      steps: [
        {
          kind: 'place',
          of: { kind: 'yourShip', crewTest: [{ types: ['personnel'], skills: ['engineer'] }], text: 'your ship with your Engineer aboard' },
          to: { kind: 'shipRow', atText: 'a space mission', at: { missionType: 'space' } },
        },
        { kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'onPlacedShip' } },
      ],
    }),
    // While it is placed on the ship.
    modifier(
      'Damage - This ship is Weapons -2 and Shields -2.',
      ALWAYS,
      rowAt('placedOnShip', 'itsShip', each(['weapons', 'shields'], -2)),
    ),
  ]),
  defineCard('Aurulent', [
    modifier(
      'When this ship is about to move between a non-[GQ] mission and a [GQ] mission, do not add 2 to the span total of those missions.',
      ABOUT_TO_MOVE,
      rowAt('moveShip', 'move', { quadrantWaiver: ({ from, to }) => (quadrant(from) === 'g') !== (quadrant(to) === 'g') }),
    ),
  ]),
  defineCard('Rule of Acquisition #6', [
    mustCommand('event', 3, '[Fer]'),
    // A charged draw from the draw deck in play and draw warns while it is in the core; an uncharged draw, Draw 7 or
    // a card's own draw, does not.
    modifier('You cannot spend counters to draw cards.', ALWAYS, rowAt('core', 'turnLimit', { spendToDraw: 'forbid' })),
    // "Order - Stop one of your [Fer] personnel to draw a card."
    ordered({
      text: 'Stop one of your [Fer] personnel to draw a card.',
      cost: [
        {
          kind: 'stop',
          of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], affiliations: ['ferengi'] }], text: 'one of your [Fer] personnel' },
        },
      ],
      steps: [draw(1)],
    }),
  ]),
  defineCard('Rule of Acquisition #76', [
    mustCommand('event', 3, '[Fer]'),
    // "Order - Return a Rule to its owner's hand." (#2553) No cost. The verb return of one event in play with the keyword
    // Rule, this card among them, so one is always there to return; in a practice game the owner's hand is the player's.
    ordered({
      text: "Return a Rule to its owner's hand.",
      cost: [],
      steps: [returnEvent('Rule', [{ keywords: ['rule'] }])],
    }),
  ]),
  defineCard('Worth the Price', [
    mustCommand('event', 2, '[Fer]'),
    // (#2547) "Destroy an event. The player who commands that event may draw cards equal to its cost." On the solo table
    // the player commands every event, so the event destroyed is one of the player's own (`destroyEventCandidates`), never
    // this one, which is resolving; with none in play the destroy has no effect and nothing is drawn. The draw reads the
    // destroyed event's printed cost (`pickedCost`) and runs with the destroy. "Destroy this event." is the discard of
    // the resolve.
    resolvedAs('Destroy an event. The player who commands that event may draw cards equal to its cost. Destroy this event.', [
      destroyEvent(),
      drawPickedCost(),
    ]),
  ]),
  // "Order - If an opponent commands more events in his or her core than you, return this personnel to his owner's
  // hand to destroy an event." (#2021) A practice game has no opponent, so the condition is shown, not checked, and
  // the event destroyed is one of the player's own (`destroyEventCandidates`).
  defineCard('Brunt FCA Liquidator', [
    {
      clause: `Order - ${BRUNT_ORDER}`,
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: BRUNT_ORDER,
          condition: {
            kind: 'unchecked',
            needs: "needs the opponent's core",
            text: 'an opponent commands more events in his or her core than you',
          },
          cost: [{ kind: 'return', of: { kind: 'thisCard' } }],
          steps: [destroyEvent()],
        },
      },
    },
  ]),
  defineCard('Braslota System Advanced Battle Simulation', [
    keywordEvent('Braslota System', 'When you play a Maneuver event, if this mission is complete, that event is cost -1'),
    costAction(
      'When you play a Maneuver event, if this mission is complete, that event is cost -1',
      keywordEventRule('Braslota System Advanced Battle Simulation', 'Braslota System', 'maneuver'),
    ),
  ]),
  defineCard('Levinius V Advanced Combat Training', [
    keywordEvent('Levinius V', 'When you play an Assault event, if this mission is complete, that event is cost -1.'),
    costAction(
      'When you play an Assault event, if this mission is complete, that event is cost -1.',
      keywordEventRule('Levinius V Advanced Combat Training', 'Levinius V', 'assault'),
    ),
  ]),
  defineCard('Duronom Deliver Prisoners', [
    keywordEvent('Duronom', 'When you play a Capture or Punishment event, if this mission is complete, that event is cost -1.'),
    costAction(
      'When you play a Capture or Punishment event, if this mission is complete, that event is cost -1.',
      keywordEventRule('Duronom Deliver Prisoners', 'Duronom', 'capture', 'punishment'),
    ),
  ]),
  defineCard('Tekeny Ghemor Prominent Official', [
    whenPlayed('When you play this personnel, discard a card from hand.', discardACard()),
    // A prevent of his own stop (#2847, part 5a-2 of #2764), as Relam's (`self`). "Only the word "prevent" will prevent
    // a dilemma effect from occurring in the first place" (Glossary › instead, p. 17), and the row's `instead: 'stop'`
    // replaces the stop of the same personnel only, so the stop of the other personnel is the use's cost, as
    // Precautionary Measures' is: a Dissident of the player's in his away team or crew, never him and never one who
    // cannot be stopped (`presentWithSubject`), read from him as the one the use is for (`preventsOne`, whose sole
    // candidate a `self` row makes him). "In the case of dilemmas, "prevent" response actions can be taken before or
    // after any action of the dilemma." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When this personnel is about to be stopped by a dilemma, you may stop your Dissident present instead.',
      'self',
      ['stop'],
      (_event, { view, source }) => !!unstoppedPersonnel(view, source?.id),
      [
        {
          kind: 'stop',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], keywords: ['dissident'] }],
            text: 'your Dissident present',
            presentWithSubject: true,
          },
        },
      ],
      { self: true, preventsOne: true },
    ),
  ]),
  defineCard('Par Lenor Lascivious Emissary', [
    // "At the start of each of your turns, you may destroy one of your Rule events to spend additional counters
    // this turn equal to that event's cost." A choice of the turn per Rule event in the core, while Par Lenor
    // is commanded, at the event's printed cost; one of them a turn. The destroy stays by hand.
    costRule("you may destroy one of your Rule events to spend additional counters this turn equal to that event's cost.", {
      label: 'Par Lenor',
      family: 'limit',
      turnChoices: (facts) =>
        withAbility('par lenor lascivious emissary', facts)
          ? (facts.coreCards ?? []).flatMap((c) =>
              c.type === 'event' && c.keywords.includes('rule') && c.cost > 0
                ? [{ label: `Destroy ${c.title}: +${c.cost}`, limit: c.cost }]
                : [],
            )
          : [],
    }),
  ]),
  defineCard('Ferenginar Financial Hub', [
    printedHeadquartersRule('You may play [Fer] cards, [NA] cards, and equipment at this mission.'),
    // (#2863) Two rules of the cards beneath this mission, read by `beneathRulesOf`:
    // - a card that enters the pile goes face down (`entryFace` of `tableReducer.ts`), which the pile's card list marks; a
    //   flip there still turns it;
    // - every pick of a mission to place a dilemma beneath leaves this one out (`placeBeneathMissionsOf`). An attempt
    //   never puts its overcome dilemmas here: "Headquarters missions cannot be attempted." (Execute Orders › Order –
    //   Attempt a Mission, p. 11).
    // The table counts no card beneath any mission in play (`inPlay` of `tableView.ts`), so the last sentence holds with
    // no rule of its own.
    modifier(
      'When you place a card beneath this mission, place it face down. Dilemmas cannot be placed beneath this mission. Cards beneath this mission are not in play.',
      ON_PLACE,
      rowAt('mission', 'self', { beneath: { faceDown: true, noDilemmas: true } }),
    ),
  ]),
  defineCard('Dr. Leah Brahms Holographic Representation', [
    selfGain('While this personnel is attempting a space mission, she is attributes +1 and gains Engineer.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Engineer'],
      mission: { missiontype: 's' },
    }),
  ]),
  // (#2282) A user of the cover at an [AQ] mission: up to three cards of the discard pile into the draw deck, as many of
  // the draw deck to the discard pile, then the shuffle.
  defineCard('Observation Drone', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses a skill to complete an [AQ] mission, you may exchange up to three cards in your discard pile with the same number of cards from your deck. Then shuffle your deck.',
        'table',
        { kind: 'missionCompleted', cover: 'user', mission: { quadrant: 'a' } },
        [exchangeDiscardWithDeck(3), shuffle()],
        { may: true },
      ),
    ),
  ]),
  defineCard('Ascertain', [
    // An interrupt of the hand (#2400): "When your Drone is facing a dilemma" opens at the moments of the facing. Its cost
    // is two steps in the order of the text: a card of the hand, then a stop of "that Drone", one of the player's Drones
    // facing the dilemma (`present`, the attempting group), which the player picks. Its effect is the verb replace on the
    // faced dilemma's requirements: the player picks one skill they name, and every level of it becomes 2 Programming
    // until the end of that dilemma.
    usedInAttempt({
      text: "When your Drone is facing a dilemma, discard a card from hand and stop that Drone to replace all levels of any one skill in that dilemma's requirements with 2 Programming.",
      label: 'Replace a skill with 2 Programming',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ types: ['personnel'], keywords: ['drone'] }],
      cost: [
        { kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } },
        {
          kind: 'stop',
          of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], keywords: ['drone'] }], text: 'that Drone', present: true },
        },
      ],
      steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementSkill' }, with: { skill: 'Programming', level: 2 } }],
    }),
  ]),
  defineCard('Cluttering Irrelevancies', [
    // (#2562) An interrupt of the hand, a "When" one, so once each dilemma: "name a skill" is the shared choice of a
    // skill, and the gain and the +2 go to the same chosen Hologram (a species of the card data) until the end of that
    // dilemma, as Infinite Combinations'.
    usedInAttempt({
      text: 'When your Hologram is facing a dilemma, name a skill. That Hologram gains that skill and is attributes +2 until the end of that dilemma.',
      label: 'Gain a skill, attributes +2',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ species: ['hologram'] }],
      steps: [
        { kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [] }, until: 'dilemma' },
        { kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(2) },
      ],
    }),
    // (#2815) Its last sentence, at either end of the attempt, the fail or the completion, from the discard pile. "That
    // Hologram" is the target its use recorded, stopped by the fail or not. An attempt an effect ends in another way
    // (`endAttempt`) has no event, and returns no one.
    ...(['attemptFailed', 'missionCompleted'] as const).map((kind) =>
      triggered(
        { when: kind === 'attemptFailed' ? 'attempt.failed' : 'mission.completed' },
        {
          ...triggerRow("At the end of this mission attempt, return that Hologram to its owner's hand.", 'discardPile', { kind }, [
            { kind: 'return', of: { kind: 'eventSubject' } },
          ]),
          afterAbility: 0,
        },
      ),
    ),
  ]),
  defineCard('Delegated Assignment', [
    // An interrupt (#2636, batch 13b-1 of #2361), offered from the hand on a dilemma's pending stop of an unstopped unique
    // personnel with the whole icon [DS9], as Precautionary Measures is. The cost stops two of the player's other
    // unstopped personnel in the same away team or crew as that personnel (`presentWithSubject`, `count: 2`), stopped by
    // the card, not the dilemma; with two such [DS9] personnel in the action the player names the one first. "Instead"
    // replaces the stop but does not prevent it in the rulebook's sense: "Only the word "prevent" will prevent a dilemma
    // effect from occurring in the first place." (Glossary › instead, p. 17) As Medical Teams' row, it is kept on a prevent
    // (`preventsOne`), so the Resolve's re-play skips the stop for him, and its step makes him Integrity, Cunning and
    // Strength +2 on `turnTimed`, which the next turn clears (`eventSubject`). "If you meet all the requirements and pay
    // all the costs for taking an action, you may take that action" (Glossary › actions › Effects, p. 15): with fewer
    // than two other personnel present, it is not offered.
    preventAboutTo(
      'When one of your unique [DS9] personnel is about to be stopped by a dilemma, stop two of your personnel present to make that [DS9] personnel present attributes +2 until the end of the turn instead.',
      'hand',
      ['stop'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && p.unique && hasWholeIcon(p, '[ds9]');
        }),
      [
        {
          kind: 'stop',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'] }],
            text: 'two of your personnel present',
            count: 2,
            presentWithSubject: true,
          },
        },
      ],
      {
        preventsOne: true,
        steps: [
          {
            kind: 'modify',
            of: { kind: 'eventSubject' },
            changes: PERSONNEL_PLUS(2),
            text: 'make that [DS9] personnel attributes +2 until the end of the turn',
          },
        ],
      },
    ),
  ]),
  defineCard('Means of Control', [
    // The play requirement (#2642): the rule check warns on a play without a captive, as Coordinated Attack's does.
    modifier('To play this interrupt, you must have a captive.', PLAYED, toPlay(hasCaptive())),
    // An interrupt of the hand, offered for the whole attempt as Standard Punishment is (Glossary › attempting missions,
    // p. 16). "That captive" is a personnel of the brig, read on its printed card (`captive`, Other Important Rules ›
    // Brig and Captives, p. 13); with none there the copy has no option, so the row is not offered. Both changes last
    // until the end of the turn. The play requirement gates the offer too (#2611, `condition`).
    usedInAttempt({
      text: 'When your [Car] personnel is attempting a mission, he or she is attributes +2 and gains all skills from that captive until the end of this turn.',
      label: "Attributes +2 and a captive's skills",
      source: 'hand',
      who: [{ types: ['personnel'], affiliations: ['cardassian'] }],
      condition: hasCaptive(),
      steps: [
        { kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(2), until: 'turn' },
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: { kind: 'copy', from: [{ of: { kind: 'captive', text: 'that captive' }, take: { all: ['skills'] } }] },
          until: 'turn',
        },
      ],
    }),
  ]),
  defineCard('Ira Graves Noted Molecular Cyberneticist', [
    // A prevent of the table (#2847, part 5a-2 of #2764), offered on a dilemma's pending stop or kill of himself or of
    // an unstopped Android of the player's present with him (the species or the keyword, `hasTrait`;
    // `presentWithSource`), for the one the use names (`preventsOne`). The cost discards an Android of the hand; once
    // each turn (`ONCE_EACH_TURN`). "You cannot use the game text … of any of your personnel … that are stopped."
    // (Glossary › stopped, p. 20) "In the case of dilemmas, "prevent" response actions can be taken before or after any
    // action of the dilemma." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When this personnel or your Android present is about to be stopped or killed by a dilemma, you may discard an Android from hand to prevent that. You may do this only once each turn.',
      'table',
      ['stop', 'kill'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && presentWithSource(view, source, p.id) && (p.id === source?.id || hasTrait(p, 'android'));
        }),
      [
        {
          kind: 'discard',
          of: {
            kind: 'fromHand',
            count: 1,
            test: [
              { types: ['personnel'], species: ['android'] },
              { types: ['personnel'], keywords: ['android'] },
            ],
            text: 'an Android',
          },
        },
      ],
      { preventsOne: true, limit: ONCE_EACH_TURN },
    ),
  ]),
  // As Rura Penthe Escape Gulag. The clause quotes the card data's "withs" as printed.
  defineCard('Crensen Gap Protect the Escapees', [
    missionAbility(
      'Crensen Gap',
      'Your [Kli] personnel may attempt this mission, replacing its requirements during that attempt withs Leadership, Officer, Treachery, and Strength>30.',
      ALWAYS,
      {
        trigger: 'requirements',
        requirements: { kind: 'replace', icon: '[kli]', affiliation: 'klingon', skills: 'Leadership, Officer, Treachery, and Strength>30' },
      },
    ),
  ]),
  // #2861: personnel no icon of the mission allows attempt it with the replacement (`replacedRequirementsOf`).
  defineCard('Ligon II Obtain Vaccine', [
    missionAbility(
      'Ligon II',
      'Your personnel of any affiliation may attempt this mission, replacing its requirements during that attempt with Biology, Leadership, Security, Treachery, and Strength>32.',
      ALWAYS,
      {
        trigger: 'requirements',
        requirements: { kind: 'replace', anyAffiliation: true, skills: 'Biology, Leadership, Security, Treachery, and Strength>32' },
      },
    ),
  ]),
  defineCard('Ferengi Computer', [
    // A prevent of the table (#2868, part 5b-1 of #2764), the equipment's own, offered on a dilemma's pending stop of an
    // unstopped [Fer] personnel present with it (`presentWithEquipment`), for that one personnel (`preventsOne`). "If a
    // card is aboard a ship, it is present with any other personnel and equipment aboard the same ship." (Other Important
    // Rules › Present, p. 13) The cost places the equipment beneath the player's mission of the card title Ferenginar,
    // any subtitle, as Rule of Acquisition #239 reads it; with no such mission it is not offered: "If you meet all the
    // requirements and pay all the costs for taking an action, you may take that action" (Glossary › actions › Effects,
    // p. 15).
    preventAboutTo(
      'When a [Fer] personnel present is about to be stopped by a dilemma, you may place this equipment beneath your {Ferenginar} to prevent that.',
      'table',
      ['stop'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && presentWithEquipment(view, source, p.id) && hasAffiliation(p, 'ferengi');
        }),
      [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'beneathMission', title: 'Ferenginar' } }],
      { preventsOne: true },
    ),
  ]),
  defineCard('Ruk Old One Servitor', [
    // (#2902) Each unstopped Android the player commands when the step runs, Ruk among them when he is one: "A personnel
    // has attributes (Integrity, Cunning, and Strength)" (Types of Cards, p. 3). Each change lasts until `nextTurn`.
    whenPlayed('When you play this personnel, each Android you command is attributes +1 until the end of this turn.', {
      steps: [
        {
          kind: 'modify',
          of: { kind: 'commandedPersonnel', test: [{ types: ['personnel'], species: ['android'] }] },
          changes: { integrity: 1, cunning: 1, strength: 1 },
          text: 'each Android you command is attributes +1 until the end of this turn',
        },
      ],
      text: 'Each Android you command is attributes +1 until the end of this turn.',
    }),
  ]),
  defineCard('Kol', [
    // (#2909) The top card of the draw deck beneath the first of the player's missions of the card title Ferenginar, as
    // Oo-mox's place ("When you name a card, you do so by card title only", Glossary › naming cards, p. 18). With no
    // Ferenginar, or an empty deck, the place has no effect (Glossary › actions › Effects, p. 15).
    whenPlayed('When you play this personnel, you may place the top card of your deck beneath your {Ferenginar}.', {
      steps: [{ kind: 'place', of: { kind: 'drawDeckTop', count: 1 }, to: { kind: 'beneathMission', title: 'Ferenginar' }, may: true }],
      text: 'You may place the top card of your deck beneath your Ferenginar.',
    }),
  ]),
  defineCard('Arridor "Great Sage"', [
    // (#2949) Step 1.b of the attempt, "When you begin a mission attempt" (Glossary › attempting missions, p. 16): offered
    // while he is among the attempting personnel. The reveal leaves the card on top of the deck: "If you are not told
    // where to place the card afterward, return it to where it came from." (Glossary › reveal, p. 19). When it is a
    // personnel, he gains its printed skills, each at its level, until the end of the attempt (`Attempt.timed`); a gained
    // skill he has already is one more level ("Important Game Terms" › Skills, p. 9).
    triggered(
      { when: 'attempt.begins' },
      triggerRow(
        "When you begin a mission attempt involving this personnel, you may reveal the top card of your deck. If it is a personnel, make this personnel gain all of the revealed personnel's skills until the end of that mission attempt.",
        'table',
        { kind: 'attemptStarted', where: (event, { source }) => !!source && event.personnel.includes(source.id) },
        [
          { kind: 'reveal', of: { kind: 'drawDeckTop', count: 1 } },
          {
            kind: 'modify',
            of: { kind: 'thisCard' },
            changes: {},
            gainsSkillsOfPicked: [{ types: ['personnel'] }],
            until: 'attempt',
            text: "make this personnel gain all of the revealed personnel's skills until the end of that mission attempt",
          },
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Michael Eddington Loyal Leader', [
    // (#2963, 9a-2 of #2795) Ikat'ika's row with +3 and two skills gained, until the end of the attempt: "New skills that
    // are gained are not "listed skills"" (Play and Draw Cards › Skills, p. 9). "While this personnel is attempting a
    // mission" is the whole attempt (Glossary › attempting missions, p. 16), and the kill waits for the end of the turn.
    usedInAttempt({
      text: 'While this personnel is attempting a mission, you may make him attributes +3 and gain Honor and Leadership until the end of this mission attempt. If you do, he is killed at the end of this turn. You may do this only once each turn.',
      label: 'Attributes +3, Honor and Leadership',
      limit: ONCE_EACH_TURN,
      steps: [
        { kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(3) },
        { kind: 'gain', target: 'self', of: { kind: 'namedSkill', skill: 'Honor' }, until: 'attempt' },
        { kind: 'gain', target: 'self', of: { kind: 'namedSkill', skill: 'Leadership' }, until: 'attempt' },
        { kind: 'killAtEndOfTurn' },
      ],
    }),
    killedAtEndOfTurn(0, 'If you do, he is killed at the end of this turn.'),
  ]),
  defineCard('Noonien Soong Often-Wrong', [
    // (#3075) The first clause: the away team he is in, at a planet mission, or the crew he is aboard. An Android is the
    // species or the keyword, as in the second clause. The played card pays its cost as always.
    {
      clause: 'While this personnel is on a planet or aboard a ship, you may play Androids on that planet or ship.',
      is: 'continuous',
      opens: WHILE,
      model: {
        concern: 'place',
        row: { besideThis: (card) => ['species', 'keywords'].some((f) => /\bandroid\b/i.test(String(card[f] ?? ''))) },
      },
    },
    // (#2956, 8a-1 of #2767) The second clause. "When you play" is step 8 of Glossary › playing a card (p. 18), the
    // `played` event of an Android: the species or the keyword, as `hasTrait` reads it. The discard is the use's cost,
    // what comes before "to" (Glossary › actions, p. 15); the download shuffles the rest of the deck (Play and Draw
    // Cards › Download, p. 9).
    triggered(
      { when: 'play.played' },
      triggerRow(
        'When you play an Android, you may discard a card from hand to download an Android.',
        'table',
        {
          kind: 'played',
          where: (event) =>
            event.type === 'personnel' && (!!event.traits?.species?.includes('android') || !!event.traits?.keywords?.includes('android')),
        },
        [
          download(1, 'an Android', [
            { types: ['personnel'], species: ['android'] },
            { types: ['personnel'], keywords: ['android'] },
          ]),
          shuffle(),
        ],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
      ),
    ),
  ]),
  defineCard('B-4 Dangerous Simpleton', [
    // (#2962) "While this personnel is attempting a mission" is the span of 3.h to 5.a (Glossary › attempting missions,
    // p. 16). The cost reveals three Androids from hand, which stay there: "after you reveal a card, it returns to the
    // location it was revealed from" (Glossary › reveal, p. 19). Android is the species. The VP printing shares the row.
    usedInAttempt({
      text: 'While this personnel is attempting a mission, you may reveal three Androids from hand to make him Cunning +7 and gain Intelligence and Treachery. These effects last until the end of the mission attempt. You may only do this once each turn.',
      label: 'Cunning +7, gain Intelligence and Treachery',
      limit: ONCE_EACH_TURN,
      cost: [{ kind: 'reveal', of: { kind: 'fromHand', count: 3, test: [{ species: ['android'] }], text: 'three Androids' } }],
      steps: [
        { kind: 'modify', target: 'self', changes: { cunning: 7 }, until: 'attempt' },
        { kind: 'gain', target: 'self', of: { kind: 'namedSkill', skill: 'Intelligence' }, until: 'attempt' },
        { kind: 'gain', target: 'self', of: { kind: 'namedSkill', skill: 'Treachery' }, until: 'attempt' },
      ],
    }),
  ]),
  defineCard('Soong-type Android', [
    // (#2962) "While this personnel is facing a dilemma": the facing of 2. Execute Orders › Facing Dilemmas (p. 11). The
    // cost reveals three Androids from hand, which stay there (Glossary › reveal, p. 19). The skill is any of `SKILLS`.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may reveal three Androids from hand to make it attributes +4 and gain a skill of your choice. These effects last until the end of the dilemma. You may do this only once each mission attempt.',
      label: 'Attributes +4 and gain a skill',
      window: 'facingDilemma',
      limit: ONCE_EACH_ATTEMPT,
      cost: [{ kind: 'reveal', of: { kind: 'fromHand', count: 3, test: [{ species: ['android'] }], text: 'three Androids' } }],
      steps: [
        { kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(4), until: 'dilemma' },
        { kind: 'gain', target: 'self', of: { kind: 'skill', exclude: [] }, until: 'dilemma' },
      ],
    }),
  ]),
  defineCard('Leonard H. McCoy Remarkable Man', [
    // (#2966) "While this personnel is attempting a mission" is the span of the attempt (Glossary › attempting missions,
    // p. 16), and his personnel present are his attempting group, he too ("Other Important Rules" › Present, p. 13).
    groupAttemptGain(
      'While this personnel is attempting a mission, if you have completed no missions, each of your personnel present is attributes +2.',
      {
        span: 'attemptingMission',
        attrs: { integrity: 2, cunning: 2, strength: 2 },
        table: { count: 'completedMissions', max: 0 },
        to: {},
      },
    ),
  ]),
  defineCard('Rom Younger Brother', [
    // (#2975) An offer of the personnel on the table when the revealed dilemma's kept random selections take a [Fer]
    // personnel present with him, himself too (`pickedPresent`); with two such picks the player names one
    // (`eventSubject`). The change is keyed to the faced dilemma and ends with it (`until: 'dilemma'`). "A personnel has
    // attributes (Integrity, Cunning, and Strength)" (Types of Cards, p. 3).
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        'When a [Fer] personnel present is randomly selected by a dilemma, you may make that personnel attributes +1 until the end of the dilemma.',
        'table',
        { kind: 'dilemmaRevealed', where: pickedPresent((p) => hasAffiliation(p, 'ferengi')) },
        [
          {
            kind: 'modify',
            of: { kind: 'eventSubject' },
            changes: PERSONNEL_PLUS(1),
            until: 'dilemma',
            text: 'make that personnel attributes +1 until the end of the dilemma',
          },
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Montgomery Scott Relic', [
    // (#2827) Mandatory, with no "may" (Glossary › actions › Response actions, p. 15): the bot's Resolve takes it. "If your
    // unstopped personnel is present with your equipment, he or she is "equipped with" that equipment." (Glossary ›
    // equipped with, p. 17)
    preventRevealed(
      'While this personnel is equipped with an equipment, each dilemma he faces that requires Programming or Transporters is prevented and overcome.',
      'self',
      (event, context) =>
        isEquipped(context.view, context.source?.id) && sourceFacesRequiring(['programming', 'transporters'])(event, context),
    ),
  ]),
  defineCard('Ishka Moogie', [
    // (#3042, 18a-1 of #2834) "Examine" lets the player see the top card (Glossary › examine, p. 17), so the panel shows it
    // beside the cards beneath Ferenginar. The verb exchange (Glossary › exchange, p. 17): the top card goes beneath
    // Ferenginar, the picked card on top of the deck. With no Ferenginar, nothing beneath it or an empty deck, the order
    // has no effect (Glossary › actions › Effects, p. 15).
    ordered({
      text: 'Examine the top card of your deck and exchange it with a card beneath your {Ferenginar}.',
      cost: [],
      steps: [exchangeTopForBeneath('Ferenginar')],
    }),
  ]),
  defineCard('Zek The Grand Nagus', [
    // (#3042) The reveal leaves the card on top of the deck (Glossary › reveal, p. 19) and is the stage's pick: the draw
    // takes it while it is a [Fer] personnel ("Ferengi", an affiliation, #2739), and otherwise the place puts it beneath
    // the player's first Ferenginar (`unlessPicked`). With no Ferenginar it stays on top.
    ordered({
      text: 'Stop this card to reveal the top card of your deck. If it is a [Fer] personnel, draw it; otherwise, place it beneath your {Ferenginar}.',
      cost: [{ kind: 'stop', of: { kind: 'thisCard' } }],
      steps: [
        { kind: 'reveal', of: { kind: 'drawDeckTop', count: 1 } },
        drawIfPicked(FER_PERSONNEL, 1),
        {
          kind: 'place',
          of: { kind: 'drawDeckTop', count: 1 },
          to: { kind: 'beneathMission', title: 'Ferenginar' },
          unlessPicked: FER_PERSONNEL,
        },
      ],
    }),
  ]),
];
