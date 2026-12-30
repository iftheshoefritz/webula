// The card definitions of MoT, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { PERSONNEL_PLUS, triggered } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { engagementBeganInvolvingThis } from '../triggers/titles/combat';
import { killedCommanderOfAttemptingShip } from '../triggers/titles/killed';
import { attemptingPersonnel } from '../triggers/titles/aboutTo';
import {
  chooseOne,
  discardFromHand,
  download,
  draw,
  drawPerDifferentCommanded,
  drawPerStaffedShipHere,
  fromDiscardToDeckBottom,
  removeThisFromGame,
  score,
  shuffle,
  preventEngagement,
} from '../effectSteps';
import { rowAt, shipAttributes } from '../modifiers/builders';
import { counted } from '../modifiers/model';
import { crewPersonnel, hasIcon, hasWholeIcon } from '../modifiers/words';
import { keywordEvent, missionAbility, WHILE_COST } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { hostRule, NO_HEADQUARTERS, reportsToRule } from './placeAbilities';
import { ALWAYS, modifier, ON_PLACE, WHILE } from './modifierAbilities';
import { discardACard, playDownload, tableCondition, titled } from '../playModels/rows';
import { ordered, ritualDraw, whenPlayed } from './effectAbilities';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { commands } from '../tableView';
import { ONCE_EACH_TURN } from '../useLimit';
import { costAction, costRule } from './costAbilities';
import { discardCostModel } from '../costModels/titles/mayCost';
import { keywordEventRule } from '../costModels/titles/missionRule';
import { nextPlay, ownWhen, withRows } from '../costModels/rows';

// U.S.S. Relativity and U.S.S. Wells (#2959), read where a place puts a ship "at your [HQ] mission"
// (`placeShipMissionsOf`), Enduring Love's today: the player may pick a [Fed] space mission of theirs beside each
// headquarters. A stopped ship cannot use its game text (Glossary › stopped, p. 20), so it takes a headquarters only. A mission's [Fed] is the affiliation mark of its card, read through its icons (#2739).
const TIMESHIP_PLACEMENT = modifier(
  'When a card instructs you to place this ship at your headquarters mission, you may place it at your [Fed] space mission.',
  ON_PLACE,
  rowAt('self', 'self', {
    hqPlacement: { types: ['ship'], at: { type: 's', where: (m) => m.icons.includes('[fed]') }, text: 'your [Fed] space mission' },
  }),
);

export const MoT: CardDefinition[] = [
  // (#2857) A row of the mission at the start of the player's turn, as A Sight for Sore Eyes' is of the core: "may", one
  // card for each ship the player commands on this mission's ship row that is staffed (`staffedShipsHere`): "All the
  // icons in the ship's staffing requirements can be found among your unstopped personnel aboard that ship" and "You
  // have your unstopped personnel of the ship's affiliation aboard that ship" (Execute Orders › Move Ships, p. 10). The
  // opponent's turn is not on the solo table (#2242): the player's half only.
  defineCard("Sherman's Planet Agricultural Assessment", [
    triggered(
      { turn: 'start' },
      triggerRow(
        "At the start of each player's turn, that player may draw a card for each staffed ship they command here.",
        'mission',
        { kind: 'turnStarted' },
        [drawPerStaffedShipHere()],
        { may: true },
      ),
    ),
  ]),
  defineCard('Simmons', [
    // "When you play this personnel, you may draw three cards and discard two cards from hand." (#2785) The discard
    // belongs to the "may": a Skip of the draw skips the discard too (`stagesOf`).
    whenPlayed('When you play this personnel, you may draw three cards and discard two cards from hand.', {
      steps: [draw(3, { may: true }), discardFromHand(2)],
      text: 'You may draw three cards and discard two cards from hand.',
      // The draw on the prompt (#2463); the discard is picked in the hand arc, as every hand-arc step (#3160).
      prompt: 'inPlace',
    }),
  ]),
  defineCard('Seven of Nine Undercover Operative', [
    // "When you play this personnel, if you command a Temporal ship, you may download {Temporal Transporters}." (#2785)
    whenPlayed('When you play this personnel, if you command a Temporal ship, you may download {Temporal Transporters}.', {
      ...playDownload('Temporal Transporters', titled('Temporal Transporters')),
      condition: tableCondition(commands({ of: 'ships', keyword: 'temporal' }, 'a Temporal ship')),
    }),
  ]),
  // (#2439) "Plays in your core." Glossary › discarding (p. 17): "Whenever you take a card from your discard pile, you must
  // reveal that card to all players." The verb take answers this row before it moves its picks (`aboutToTakePreventsOf`):
  // a picked event or interrupt goes to the bottom of the draw deck, unrevealed, and the other picks into the hand. On
  // the solo table it acts against its own player, as it does to its owner; the bot keeps no hand, so it takes nothing.
  defineCard('Emanations', [
    ritualDraw(),
    triggered(
      { when: 'cards.aboutToTake' },
      triggerRow(
        "When any player is about to take an event or interrupt from his or her discard pile into hand, prevent that and place it on the bottom of its owner's deck.",
        'core',
        { kind: 'aboutToTake', where: (event) => event.types.every((t) => t === 'event' || t === 'interrupt') },
        [fromDiscardToDeckBottom('event or interrupt', [{ types: ['event'] }, { types: ['interrupt'] }])],
      ),
      'prevent',
    ),
  ]),
  defineCard('Fredericks', [
    modifier(
      'While this personnel is aboard your [Pa][TNG] ship, that ship is Range +1.',
      WHILE,
      rowAt('aboard', 'itsShip', { range: ({ target }) => (hasIcon(target, 'pa') && hasIcon(target, 'tng') ? 1 : 0) }),
    ),
  ]),
  defineCard('Nog Defiant Captain', [
    // Nog, [Fut], counts himself. The icon of the ship is read whole.
    modifier(
      'While this personnel is aboard your [DS9] ship, it is attributes +1 for each [Fut] personnel aboard (limit +4).',
      WHILE,
      rowAt(
        'aboard',
        'itsShip',
        shipAttributes(
          counted(
            ({ target }) => (hasWholeIcon(target, '[ds9]') ? crewPersonnel(target).filter((p) => hasIcon(p, 'fut')).length : 0),
            1,
            4,
          ),
        ),
      ),
    ),
  ]),
  defineCard('Historical Monitor', [
    // (#2697) The draw counts each title once among the Temporal events the player commands, in the core and placed on
    // a mission, never the stopped ones, at most four: "Draw a card for each different Temporal event you command (limit
    // 4)." An interrupt is not an event, so this one never counts itself. The opponent's deck is not on the table (#1758,
    // #2242), so there is no reveal: the player answers for the opponent's top card, and the interrupt, played into the
    // resolving zone, goes where the answer sends it. "If it is not a personnel, shuffle this interrupt into your deck":
    // into the draw deck, then shuffled. "Otherwise, remove this interrupt from the game": out of the game at once. The
    // destination turns on the answer, so the row has no static `removeFromGame`.
    ordered({
      text: "Draw a card for each different Temporal event you command (limit 4). Then, reveal the top card of an opponent's deck. If it is not a personnel, shuffle this interrupt into your deck. Otherwise, remove this interrupt from the game.",
      cost: [],
      steps: [
        drawPerDifferentCommanded([{ types: ['event'], keywords: ['temporal'] }], 4),
        chooseOne(
          {
            text: 'answer for the opponent: the top card of their deck is not a personnel',
            steps: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeck' } }, shuffle()],
          },
          { text: 'answer for the opponent: the top card of their deck is a personnel', steps: [removeThisFromGame()] },
        ),
      ],
    }),
  ]),
  defineCard('Devidia II Access Temporal Conduit', [
    keywordEvent('Devidia II', 'When you play a Temporal event, if you have completed this mission, that event is cost -1.'),
    costAction(
      'When you play a Temporal event, if you have completed this mission, that event is cost -1.',
      keywordEventRule('Devidia II Access Temporal Conduit', 'Devidia II', 'temporal'),
    ),
  ]),
  defineCard('Marris', [whenPlayed('When you play this personnel, discard a card from hand.', discardACard())]),
  defineCard('Anthony Braxton Forward-thinking Recruiter', [
    whenPlayed(
      'When you play this personnel, you may download a [Fed] personnel.',
      playDownload('a [Fed] personnel', { types: ['personnel'], affiliations: ['federation'] }),
    ),
  ]),
  defineCard('Tasha Yar Requesting a Transfer', [
    // "When you play this personnel, if you command a [Pa] card, she is cost -1." An unstopped personnel or a ship
    // with the icon (#1749).
    costAction(
      'When you play this personnel, if you command a [Pa] card, she is cost -1.',
      withRows(
        { title: 'Tasha Yar Requesting a Transfer', label: 'Tasha Yar', family: 'ownCost' },
        ownWhen(commands([commandedPersonnel({ icon: '[pa]' }), { of: 'ships', icon: '[pa]' }], 'a [Pa] card'), 1),
      ),
    ),
  ]),
  defineCard('Daniels Timeline Protector', [
    costRule(
      'While this personnel is in your discard pile, you may play him from your discard pile at cost +2.',
      discardCostModel(2),
      WHILE_COST,
    ),
  ]),
  defineCard('Icheb Second Officer', [
    // "When you play this personnel, the next Temporal event you play this turn is cost -2." Temporal is a
    // keyword.
    costAction(
      'When you play this personnel, the next Temporal event you play this turn is cost -2.',
      withRows(
        { title: 'Icheb Second Officer', label: 'Icheb', family: 'pendingDiscount' },
        nextPlay({
          label: 'next Temporal event',
          amount: 2,
          applies: (play) => play.type === 'event' && !!play.keywords?.includes('temporal'),
        }),
      ),
    ),
  ]),
  defineCard('U.S.S. Relativity Federation Timeship', [
    // (#3071) A mandatory row of the ship on the table ("1. Start of Turn", Turn Sequence, p. 8), with no pick: each
    // personnel the player commands with no [Fut] icon, stopped ones too, since place uses none of their characteristics
    // ("When your card is stopped, you do not "lose command" of that card", Glossary › stopped, p. 19), in the away
    // teams and aboard the ships, never the brig: "You do not command a personnel in your brig" (Other Important Rules ›
    // Brig and Captives, p. 14). Place is no kill and no discard (Glossary › play and place, p. 18). The ship itself is no
    // personnel.
    triggered(
      { turn: 'start' },
      triggerRow(
        "At the start of each of your turns, place each non-[Fut] personnel you command in his or her owner's discard pile.",
        'table',
        { kind: 'turnStarted' },
        [
          {
            kind: 'place',
            of: {
              kind: 'selected',
              of: { kind: 'commanded', test: [{ types: ['personnel'], notIcons: ['[fut]'] }], stopped: true },
              text: 'each non-[Fut] personnel you command',
            },
            to: { kind: 'discardPile' },
          },
        ],
      ),
    ),
    TIMESHIP_PLACEMENT,
    // The deck builder's `reportsto:` value for a deck with no headquarters (#2107): the ship with {Curnab Sector},
    // whose "While you do not command a [H] mission, you may play Temporal ships here." adds its ships to the value.
    reportsToRule('You may play [Fut][Fed] personnel and equipment aboard this ship.', {
      name: 'Prevent Historical Disruption Relativity',
      label: 'Prevent Historical Disruption (Relativity)',
      at: 'Curnab Sector',
    }),
  ]),
  defineCard('U.S.S. Wells', [TIMESHIP_PLACEMENT]),
  defineCard('Curnab Sector Prevent Historical Disruption', [
    // The four discards are the use's cost (#2150); the download goes to the hand.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your turn, you may discard four cards from hand to download a Temporal ship.',
        'mission',
        { kind: 'turnStarted' },
        [download(1, 'a Temporal ship', [{ types: ['ship'], keywords: ['temporal'] }]), shuffle()],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 4, text: 'four cards' } }] },
      ),
    ),
    // Its ships, in U.S.S. Relativity's `reportsto:` value (#2107).
    reportsToRule(
      'While you do not command a [H] mission, you may play Temporal ships here.',
      { name: 'Prevent Historical Disruption Relativity' },
      NO_HEADQUARTERS,
    ),
  ]),
  // (#2282) A user of the cover at a [DQ] mission. "place him in his owner's discard pile" is the use's cost, a discard
  // of a personnel by its own text (a discard of itself, as Raakin's). The text keeps the card data's "owner s".
  defineCard("Telek R'Mor Anachronistic Visitor", [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses a skill to complete a [DQ] mission, you may place him in his owner s discard pile to score 5 points.',
        'table',
        { kind: 'missionCompleted', cover: 'user', mission: { quadrant: 'd' } },
        [score(5)],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }] },
      ),
    ),
  ]),
  defineCard('Curious Companion', [
    // Its "When a card an opponent owns returns any number of dilemmas …" response waits for a card an opponent owns
    // (#2443). The order (#2604), used from the hand, plays it (Rulebook v4, 2. Execute Orders, p. 10): the verb place,
    // one Temporal card of the discard pile to the bottom of the draw deck. The table has one owner, the player.
    ordered({
      text: "Place a Temporal card from your discard pile on the bottom of its owner's deck.",
      cost: [],
      steps: [fromDiscardToDeckBottom('a Temporal card', [{ keywords: ['temporal'] }])],
    }),
  ]),
  // #2861: as Ligon II Obtain Vaccine, when every attempting personnel has the [AU] icon.
  defineCard('Near Starbase 105 Identify Temporal Disturbance', [
    missionAbility(
      'Near Starbase 105',
      'Your [AU] personnel of any affiliation may attempt this mission, replacing its requirements during that attempt with Leadership, 2 Security, and Strength>32.',
      ALWAYS,
      {
        trigger: 'requirements',
        requirements: { kind: 'replace', anyAffiliation: true, cardIcon: '[au]', skills: 'Leadership, 2 Security, and Strength>32' },
      },
    ),
  ]),
  defineCard('Juel Ducane Above Reproach', [
    // (#2910) A place, not a play: "When you "place" a card somewhere in play … you have not "played" that card" (Glossary
    // › play and place, p. 18), so no cost is paid. Aboard the player's first ship of the keyword Temporal; with none, the
    // discard pile offers no personnel and the place has no effect (Glossary › actions › Effects, p. 15). "You may": the
    // place has a Skip, which places none.
    whenPlayed(
      'When you play this personnel, you may take a [Fed] personnel from your discard pile and place him or her aboard your Temporal ship.',
      {
        steps: [
          {
            kind: 'place',
            of: {
              kind: 'pickedFromSource',
              source: { kind: 'discardPile' },
              upTo: 1,
              test: [{ types: ['personnel'], affiliations: ['federation'] }],
              testText: 'a [Fed] personnel',
            },
            to: { kind: 'aboardShip', keyword: 'temporal', text: 'your Temporal ship' },
            may: true,
          },
        ],
        text: 'You may take a [Fed] personnel from your discard pile and place him or her aboard your Temporal ship.',
      },
    ),
  ]),
  defineCard('Richard Castillo Assuming Command', [
    // (#2799, 9d of #2768) A response to a kill by a dilemma (`killed`, `byDilemma`) of a personnel whose Commander keyword
    // names the ship the attempting crew is aboard: "Commander … establishing a corresponding relationship between the
    // personnel and ship" (Glossary › Commander, p. 16), so "your corresponding Commander … aboard his or her ship" is that
    // personnel aboard the ship it names (`killedCommanderOfAttemptingShip`). "Present" puts Castillo in the same crew, an
    // unstopped attempting personnel, as a stopped card cannot use its game text (Glossary › stopped, p. 20). The change
    // and the two skills of the player's choice last until the end of the attempt; "New skills that are gained are not
    // "listed skills"" (Play and Draw Cards › Skills, p. 9).
    triggered(
      { when: 'killed' },
      triggerRow(
        'When your corresponding Commander present aboard his or her ship is killed by a dilemma, you may make this personnel attributes +5 and gain two skills of your choice until the end of that mission attempt.',
        'table',
        {
          kind: 'killed',
          byDilemma: true,
          where: (event, context) =>
            attemptingPersonnel(context.view, context.view.attempt).some((p) => p.id === context.source?.id) &&
            killedCommanderOfAttemptingShip(event, context),
        },
        [
          {
            kind: 'modify',
            of: { kind: 'thisCard' },
            changes: PERSONNEL_PLUS(5),
            until: 'attempt',
            text: 'make this personnel attributes +5',
          },
          {
            kind: 'modify',
            of: { kind: 'thisCard' },
            changes: {},
            gainsSkillOf: { kind: 'anySkill' },
            until: 'attempt',
            text: 'gain a skill of your choice until the end of that mission attempt',
          },
          {
            kind: 'modify',
            of: { kind: 'thisCard' },
            changes: {},
            gainsSkillOf: { kind: 'anySkill' },
            until: 'attempt',
            text: 'gain a second skill of your choice until the end of that mission attempt',
          },
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Rachel Garrett Restoring the Past', [
    // (#3069) A "may" row of the personnel aboard at the begin of an engagement that involves her and her [Pa][TNG] ship;
    // both are icons. Her kill is the use's cost, paid before the prevent, so she is not among the stopped, and the
    // engagement ends as prevented though her ship may have lost its staffing by it.
    triggered(
      { when: 'engagement.begins' },
      triggerRow(
        'When an engagement involving this personnel aboard your [Pa][TNG] ship begins, you may kill this personnel to prevent that engagement and stop each personnel and ship involved.',
        'table',
        {
          kind: 'engagementBegan',
          where: (event, context) =>
            engagementBeganInvolvingThis(event, context) &&
            (context.view.missions[event.missionIndex]?.ships ?? []).some(
              (s) =>
                event.ships.some((c) => c.id === s.id) &&
                s.crew.some((c) => c.id === context.source?.id) &&
                hasIcon(s, 'pa') &&
                hasIcon(s, 'tng'),
            ),
        },
        [preventEngagement()],
        { may: true, useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }] },
      ),
    ),
  ]),
  defineCard('U.S.S. Enterprise-C Temporal Linchpin', [
    // (#3091) Read from the game text (`playPlaces/parse.ts`). The play marks the ship for the turn (`TimedChange.hostUsed`),
    // so her crew is no place of this clause until the next turn.
    {
      ...hostRule(
        'While this ship is at a space mission, you may play [Pa][TNG] or [AU][TNG] personnel aboard this ship. You may do this only once each turn.',
        WHILE,
      ),
      limit: ONCE_EACH_TURN,
    },
  ]),
];
