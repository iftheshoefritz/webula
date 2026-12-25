// The card definitions of EM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { download, downloadTakes, losePoints, score, shuffle, takeNamedDilemmas, unstop, type DownloadStep } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import { mustCommandPersonnel, rowAt, shipAttributes, strengthInCombat, toPlay } from '../modifiers/builders';
import { crewPersonnel } from '../modifiers/words';
import { ONCE_EACH_TURN } from '../useLimit';
import { presentWithEquipment, preventAboutTo, preventRevealed, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { firstRevealedHere, sourceFacesRevealed } from '../triggers/titles/reveal';
import { defineCard, type CardDefinition } from './model';
import { modifier, PLAYED, WHILE } from './modifierAbilities';
import { commandsA, playDownload, tableCondition, threeFerengi, titled } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
import { commands, hasCommanderAboard, missions, personnel, scoreAtLeast } from '../tableView';
import { onThisCompleted, scoreOnCompletion, thisShipAtThatMission } from '../triggers/titles/completion';

const ORDER = 'Lose 5 points to unstop up to two stopped Bajoran Resistance personnel present. You may do this only once each turn.';

// Surprise Audit (#2600): "a [Fer] personnel".
const FER_PERSONNEL = [{ types: ['personnel'], affiliations: ['ferengi'] }];

// Charles Whatley and Jaresh-Inyo (#2878): "you may lose 5 points to download …", Pemberton's shape. The loss is a "may"
// step with the download after it, so a Skip of the loss runs no download. "If the cost to play a card or perform an
// action requires the player to lose points and that player does not have any points, that card cannot be played or that
// action cannot be taken." (Glossary › lose points, p. 17): the condition reads the score. The download places each card
// on the headquarters mission of the card title, not in the hand (Play and Draw Cards › Important Game Terms, p. 9).
const LOSE_FIVE_TO_DOWNLOAD = (download: DownloadStep) => ({
  steps: [{ ...losePoints(5), may: true }, download, shuffle()],
  condition: { kind: 'table' as const, ...scoreAtLeast(1) },
});

export const EM: CardDefinition[] = [
  // (#2942) "This mission" is the mission this ship is at (`thisShipAtThatMission`). Staffed is the rule of Execute
  // Orders › Order – Move a Ship, p. 10 (`isStaffed`, the view's `staffed`). The second clause's "each player scores 5
  // points" scores the player's 5 only: the opponent's half is not reachable on the solo table (#2242, #1758).
  defineCard('U.S.S. Enterprise-D Diplomatic Envoy', [
    scoreOnCompletion(
      'When you complete this mission, if this ship is staffed, score 5 points.',
      'table',
      { where: thisShipAtThatMission((ship) => !!ship.staffed) },
      5,
    ),
    scoreOnCompletion(
      "When you complete this mission, if this ship's Commander is aboard, each player scores 5 points.",
      'table',
      { where: thisShipAtThatMission(hasCommanderAboard) },
      5,
    ),
  ]),
  defineCard('Charles Whatley Professional Admiral', [
    whenPlayed(
      'When you play this personnel, you may lose 5 points to download up to two [E] personnel, then place them on your [HQ] {Mouth of the Wormhole}.',
      {
        ...LOSE_FIVE_TO_DOWNLOAD({
          ...download(2, 'up to two [E] personnel', [{ types: ['personnel'], icons: ['[e]'] }]),
          to: { kind: 'headquarters', titled: 'Mouth of the Wormhole' },
        }),
        text: 'You may lose 5 points to download up to two [E] personnel, then place them on your [HQ] {Mouth of the Wormhole}.',
      },
    ),
  ]),
  defineCard('Jaresh-Inyo Federation President', [
    // "where each personnel could be played": only a personnel whose reporting rules admit Earth (`whereCouldBePlayed`).
    whenPlayed(
      'When you play this personnel, you may lose 5 points to download up to three [DS9] personnel, then place them on your [HQ] {Earth} where each personnel could be played.',
      {
        ...LOSE_FIVE_TO_DOWNLOAD({
          ...download(3, 'up to three [DS9] personnel', [{ types: ['personnel'], icons: ['[ds9]'] }]),
          to: { kind: 'headquarters', titled: 'Earth', whereCouldBePlayed: true },
        }),
        text: 'You may lose 5 points to download up to three [DS9] personnel, then place them on your [HQ] {Earth} where each personnel could be played.',
      },
    ),
  ]),
  defineCard('Quinn', [
    // (#2638) "Order - Lose 5 points to make each player choose two events in play. All other events are destroyed." An
    // interrupt's order, used from the hand (Rulebook v4, 2. Execute Orders, p. 10). "Lose 5 points to …" is the cost:
    // "If the cost to play a card or perform an action requires the player to lose points and that player does not have
    // any points, that card cannot be played or that action cannot be taken." (Glossary › lose points, p. 17), so the
    // order is offered only while the score is above 0. The player keeps the two events picked, in the core or placed on
    // a mission card (`eventsInPlay`), and the rest are destroyed; with two or fewer every one is kept, as Desperate
    // Sacrifice's. At the solo table every event in play is the player's; the opponent's choice is not modelled (#2443).
    ordered({
      text: 'Lose 5 points to make each player choose two events in play. All other events are destroyed.',
      cost: [{ kind: 'score', points: -5 }],
      steps: [{ kind: 'destroy', of: { kind: 'eventsInPlay', keep: 2 } }],
    }),
  ]),
  defineCard("Te'nari Resistance Flagship", [
    // The keyword "Bajoran Resistance".
    modifier(
      'While you command three Bajoran Resistance personnel aboard this ship, it is attributes +2.',
      WHILE,
      rowAt(
        'self',
        'self',
        shipAttributes(({ source }) =>
          crewPersonnel(source).filter((p) =>
            String(p.row?.keywords ?? '')
              .toLowerCase()
              .includes('bajoran resistance'),
          ).length >= 3
            ? 2
            : 0,
        ),
      ),
    ),
  ]),
  // "Order - Lose 5 points to unstop up to two stopped Bajoran Resistance personnel present. You may do this only once
  // each turn." (#2020) Present: in his away team or crew. He is never one: only an unstopped card uses an order.
  defineCard('Furel Resistance Scout', [
    {
      clause: `Order - ${ORDER}`,
      is: 'action',
      opens: { order: true },
      limit: ONCE_EACH_TURN,
      model: {
        concern: 'order',
        row: {
          text: ORDER,
          cost: [{ kind: 'score', points: -5 }],
          limit: ONCE_EACH_TURN,
          steps: [
            unstop(2, 'stopped Bajoran Resistance personnel present', [{ types: ['personnel'], keywords: ['bajoran resistance'] }], {
              present: true,
            }),
          ],
        },
      },
    },
  ]),
  // A mandatory prevent of the whole dilemma (#2140): in a bot game, the Resolve of the first revealed dilemma of the
  // attempt here that costs 1 or more (printed) and requires no skill has no effect and puts it beneath the mission,
  // once each turn. The offer chip's Skip lets it resolve as usual.
  defineCard('Sigma Iotia II Assess Contamination', [
    preventRevealed(
      'The first dilemma your personnel face here each turn that has a cost of 1 or more and does not require a skill is prevented and overcome.',
      'mission',
      firstRevealedHere(1),
      { limit: ONCE_EACH_TURN },
    ),
  ]),
  defineCard('Donatra Honorable Commander', [
    // (#2978) Sigma Iotia II's prevent of the whole revealed dilemma, offered from her own card while she faces it
    // (`sourceFacesRevealed`), a "may" (Glossary › actions › Response actions, p. 15). Her "While" is opened at the
    // reveal, before the dilemma's first action: the one moment of the facing when a prevent of the dilemma has an
    // effect. Her removal from the game is the cost (`useCost`). Only in a bot attempt, which reads the dilemma's cost and
    // whether it requires a skill.
    preventRevealed(
      'While this personnel is facing a dilemma that has a cost of 1 or more and does not require a skill, you may remove this personnel from the game to prevent and overcome that dilemma.',
      'self',
      sourceFacesRevealed(1),
      { may: true, useCost: [{ kind: 'remove', of: { kind: 'thisCard' } }] },
    ),
  ]),
  defineCard('DaiMon Solok Cargo Runner', [
    // "When you play this personnel, if you command three [Fer] personnel, score 5 points."
    whenPlayed('When you play this personnel, if you command three [Fer] personnel, score 5 points.', {
      steps: [score(5)],
      condition: tableCondition(threeFerengi),
      text: 'Score 5 points.',
    }),
  ]),
  defineCard('Opaka Collaborator', [
    // "When you play this personnel, if you command {Bajor} and no other headquarters mission, you may score 5 points."
    whenPlayed('When you play this personnel, if you command {Bajor} and no other headquarters mission, you may score 5 points.', {
      steps: [score(5)],
      condition: {
        kind: 'table',
        holds: (r) => missions(r, { headquarters: true }).length === 1 && missions(r, { headquarters: true, titled: 'Bajor' }).length === 1,
        text: () => 'you command Bajor and no other headquarters mission',
      },
      text: 'You may score 5 points.',
    }),
  ]),
  defineCard('Eris Harbinger of the Dominion', [
    // "When you play this personnel, if you command a Founder and a Vorta, you may score 5 points."
    whenPlayed('When you play this personnel, if you command a Founder and a Vorta, you may score 5 points.', {
      steps: [score(5)],
      condition: {
        kind: 'table',
        holds: (r) => commandsA('founder').holds(r) && commandsA('vorta').holds(r),
        text: () => 'you command a Founder and a Vorta',
      },
      text: 'You may score 5 points.',
    }),
  ]),
  defineCard('Richard Galen Legendary Archaeologist', [
    whenPlayed('When you play this personnel, you may download an Artifact.', playDownload('an Artifact', { keywords: ['artifact'] })),
    // (#2985, 11b-3 of #2789) A "While … facing a dilemma" action with no limit, so each use loses 5 more points. The
    // personnel present may be him. "All skills" are every skill the attempted mission's requirements name, at their
    // levels (Glossary › skills, p. 19), with no pick.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may lose 5 points to have a personnel present gain all skills that this mission has in its requirements until the end of this mission attempt.',
      label: "Gain the mission's skills",
      window: 'facingDilemma',
      cost: [{ kind: 'score', points: -5 }],
      steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skillRequiredByAttemptedMission', all: true }, until: 'attempt' }],
    }),
  ]),
  defineCard('Halb Daier Resistance Contact', [
    whenPlayed(
      'When you play this personnel, you may download {No Love For the Spoon Heads}.',
      playDownload('No Love For the Spoon Heads', titled('No Love For the Spoon Heads')),
    ),
  ]),
  defineCard('Surprise Audit', [
    // An interrupt of the hand (#2600), a "When … facing a dilemma" response, once per dilemma by the rule (Glossary ›
    // actions › Response actions, p. 15), at the moments of the facing of a space mission's dilemma: the personnel
    // facing it are the attempting ship's crew. The cost loses 5 points (Play and Draw Cards › Paying Costs, p. 8), as
    // every trigger's lost points are paid. The place takes the player's own [Fer] personnel from beneath their
    // Ferenginar into the attempting group, the crew of that ship, so he or she is aboard it and "joins the mission
    // attempt"; the dilemma's later selections read him or her. Offered only while such a personnel is there.
    triggered(
      { when: 'dilemma.action' },
      triggerRow(
        'When your personnel aboard a ship is facing a dilemma, lose 5 points to take a [Fer] personnel from beneath your {Ferenginar} and place him or her aboard that ship. That personnel joins the mission attempt.',
        'hand',
        {
          kind: 'facingDilemma',
          where: (event, { view }) =>
            personnel(view, { unstopped: true, where: (p) => p.shipId !== undefined && event.personnel.some((c) => c.id === p.id) })
              .length > 0 &&
            view.missions.some(
              (m) =>
                m.cardTitle === 'ferenginar' && m.underMission.some((c) => !c.notOwned && downloadTakes({ test: FER_PERSONNEL }, c.row)),
            ),
        },
        [
          {
            kind: 'place',
            of: {
              kind: 'pickedFromSource',
              source: { kind: 'beneathMission', title: 'Ferenginar' },
              upTo: 1,
              test: FER_PERSONNEL,
              testText: 'a [Fer] personnel',
            },
            to: { kind: 'joinsAttempt' },
          },
        ],
        { may: true, useCost: [{ kind: 'score', points: -5 }] },
      ),
    ),
  ]),
  defineCard('Flaw in the Plan', [
    // An interrupt's order (#2696), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). "Kill
    // four" is no "up to": the player picks four of the personnel they command and own, stopped ones too, or each when
    // fewer (Glossary › actions › Effects, p. 15), never one they command but do not own (Play and Draw Cards ›
    // Important Game Terms, p. 9). "When an opponent plays a personnel or places a personnel from hand on a headquarters
    // mission, discard three unique personnel from hand to kill that personnel." stays unmodelled (#2440): it needs an
    // opponent's play.
    ordered({
      text: 'Kill four personnel you own.',
      cost: [],
      steps: [
        {
          kind: 'kill',
          of: { kind: 'picked', upTo: 4, test: [{ types: ['personnel'] }], testText: 'personnel you own', exactly: true, owned: true },
        },
      ],
    }),
  ]),
  defineCard('My Patience Has Limits', [
    // The play requirement (#2620): the rule check warns on a play without it, and the order shows it as its condition.
    modifier('To play this interrupt, you must command three [Rom] personnel.', PLAYED, toPlay(mustCommandPersonnel(3, '[Rom]'))),
    // An interrupt's order (#2620), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). In a bot
    // game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's. "Lose 5 points" before "to" is
    // the cost (Glossary › actions, p. 15); the name, the reveal of every copy, the removal the player chooses and the
    // shuffle are one stage (`removeChosen`). "Lose 5 points to remove each copy" is 5 points once, for every copy.
    ordered({
      text: 'Lose 5 points to name a dilemma. Choose an opponent to reveal all copies of that dilemma from his or her dilemma pile. You may remove a copy of that dilemma from the game (or lose 5 points to remove each copy of that dilemma from the game). That opponent shuffles and replaces his or her dilemma pile.',
      cost: [{ kind: 'score', points: -5 }],
      condition: { kind: 'table', ...mustCommandPersonnel(3, '[Rom]') },
      steps: [takeNamedDilemmas({ removeChosen: { losePoints: 5 } })],
      needsOpponentDilemmaPile: true,
    }),
  ]),
  defineCard('Broca "Leader" of the Cardassian Union', [
    // (#2872) "Discard the top six cards of your deck" is the cost, before the word "to" (Glossary › actions, p. 15),
    // paid in full or not at all: with fewer than six cards in the deck the discard is refused, and Skip scores nothing.
    // A "may" cost with the score after it, as Pemberton's.
    whenPlayed(
      'When you play this personnel, if you command three [Car] personnel, you may discard the top six cards of your deck to score 5 points.',
      {
        steps: [
          { kind: 'discard', of: { kind: 'drawDeckTop', count: 6, cost: true }, may: true },
          { kind: 'score', points: 5 },
        ],
        condition: tableCondition(
          commands({ of: 'personnel', unstopped: true, affiliation: 'cardassian' }, '[Car] personnel', {
            min: 3,
            text: 'you command three [Car] personnel',
          }),
        ),
        text: 'You may discard the top six cards of your deck to score 5 points.',
      },
    ),
  ]),
  defineCard('Surmak Ren Resistance Doctor', [
    // (#2976) William Telfer Misguided Hypochondriac's row (LD), offered while two other unstopped personnel facing the
    // dilemma with him have the keyword Bajoran Resistance: those facing it are his away team or crew, so present with
    // him (Other Important Rules › Present, p. 13). He does not count himself.
    triggered(
      { while: 'personnelFacing', during: 'facingDilemma' },
      triggerRow(
        'While this personnel is facing a dilemma, if he is present with two Bajoran Resistance personnel, you may lose 5 points to download an interrupt. You may do this only once each turn.',
        'self',
        {
          kind: 'facingDilemma',
          where: (event, { view, source }) =>
            event.personnel.filter((c) => {
              const p = c.id === source?.id ? null : unstoppedPersonnel(view, c.id);
              return !!p && downloadTakes({ test: [{ types: ['personnel'], keywords: ['bajoran resistance'] }] }, p.row);
            }).length >= 2,
        },
        [download(1, 'an interrupt', [{ types: ['interrupt'] }]), shuffle()],
        { may: true, useCost: [{ kind: 'score', points: -5 }], limit: ONCE_EACH_TURN },
      ),
    ),
  ]),
  defineCard('Earring of Li Nalas', [
    // A prevent of the table (#2868, part 5b-1 of #2764), the equipment's own, offered on a dilemma's pending stop of an
    // unstopped Bajoran Resistance personnel present with it (`presentWithEquipment`), for that one personnel
    // (`preventsOne`), once each turn. The cost destroys one card the player commands of two scopes (`or`): an event
    // with the keyword Assault, or an equipment with the keyword Hand Weapon in that personnel's own away team or crew
    // (`presentWithSubject`), "he or she is equipped with": "If a card is aboard a ship, it is present with any other
    // personnel and equipment aboard the same ship." (Other Important Rules › Present, p. 13) With neither it is not
    // offered: "If you meet all the requirements and pay all the costs for taking an action, you may take that action"
    // (Glossary › actions › Effects, p. 15).
    preventAboutTo(
      'When your Bajoran Resistance personnel present is about to be stopped by a dilemma, you may destroy your Assault event or your Hand Weapon he or she is equipped with to prevent that. You may do this only once each turn.',
      'table',
      ['stop'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return (
            !!p &&
            presentWithEquipment(view, source, p.id) &&
            downloadTakes({ test: [{ types: ['personnel'], keywords: ['bajoran resistance'] }] }, p.row)
          );
        }),
      [
        {
          kind: 'destroy',
          of: {
            kind: 'commanded',
            test: [{ types: ['event'], keywords: ['assault'] }],
            or: [{ test: [{ types: ['equipment'], keywords: ['hand weapon'] }], presentWithSubject: true }],
            text: 'your Assault event or your Hand Weapon he or she is equipped with',
          },
        },
      ],
      { preventsOne: true, limit: ONCE_EACH_TURN },
    ),
  ]),
  defineCard('Orta Resistance Leader', [
    // (#2969, 10a-2 of #2842) A "While … facing a dilemma" action of his own, with Power Shift's change: "each Bajoran
    // Resistance personnel present" is each unstopped one of the attempting group, Orta too (`involved`), "If a card is
    // aboard a ship, it is present with any other personnel and equipment aboard the same ship" (Other Important Rules ›
    // Present, p. 13). The cost loses 5 points, refused with none to lose (Glossary › lose points, p. 17). The change
    // outlasts the attempt, to the end of the turn.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may lose 5 points to make each Bajoran Resistance personnel present attributes +1 until the end of this turn. You may do this only once each turn.',
      label: 'Each Bajoran Resistance attributes +1',
      window: 'facingDilemma',
      limit: ONCE_EACH_TURN,
      who: [{ types: ['personnel'], keywords: ['bajoran resistance'] }],
      cost: [{ kind: 'score', points: -5 }],
      steps: [{ kind: 'modify', target: 'involved', changes: PERSONNEL_PLUS(1), until: 'turn' }],
    }),
  ]),
  // (#2984, 11b-2 of #2789) A `group` row of an equipment of the attempting group (#2788), to a chosen personnel of it
  // that passes `who`: "your Bajoran Resistance personnel present". "Add that personnel's Strength to his or her Cunning
  // or Integrity" is a `oneOf` of two `addAttribute` values, the Strength read on the table when it is used. It ends
  // with the dilemma, the default of the window. Not modelled: "While in combat, each of your Bajoran Resistance
  // personnel present is Strength +1", a modifier of combat, which no row of the table reads yet.
  defineCard('Resistance Rifle', [
    // (#3066) As Vidiian Harvester's: the Bajoran Resistance personnel of its group that a combat in progress involves.
    modifier(
      'While in combat, each of your Bajoran Resistance personnel present is Strength +1.',
      WHILE,
      strengthInCombat((p) =>
        String(p.row?.keywords ?? '')
          .toLowerCase()
          .includes('bajoran resistance'),
      ),
    ),
    usedInAttempt({
      text: "While your Bajoran Resistance personnel present is facing a dilemma, you may add that personnel's Strength to his or her Cunning or Integrity until the end of that dilemma. You may do this only once each turn.",
      label: 'Add Strength to Cunning or Integrity',
      window: 'facingDilemma',
      source: 'group',
      who: [{ types: ['personnel'], keywords: ['bajoran resistance'] }],
      limit: ONCE_EACH_TURN,
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'oneOf',
            of: [
              { kind: 'addAttribute', attribute: 'strength', to: 'cunning' },
              { kind: 'addAttribute', attribute: 'strength', to: 'integrity' },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('Pullock V Off-World Raid', [
    // (#2822) "Each player": the opponent's half is not reachable on the solo table (#2242, #1758). The player's is each
    // such card of the discard pile, with no pick, then the shuffle.
    onThisCompleted(
      'When you complete this mission, each player may shuffle each Assault event and each Hand Weapon in their discard pile into their deck.',
      [
        {
          kind: 'take',
          of: {
            kind: 'eachFromSource',
            source: { kind: 'discardPile' },
            test: [
              { types: ['event'], keywords: ['assault'] },
              { types: ['equipment'], keywords: ['hand weapon'] },
            ],
            testText: 'Assault event and Hand Weapon',
          },
          to: { kind: 'drawDeck' },
        },
        shuffle(),
      ],
      { may: true },
    ),
  ]),
];
