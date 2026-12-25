// The card definitions of LD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, mustCommandClause, mustCommandPersonnel, rowAt, toPlay } from '../modifiers/builders';
import { hereAt, isPersonnel } from '../modifiers/words';
import { ATTEMPT_BEGINS, missionAttributes, standingCost, WHILE_COST } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, coreAttemptGain, modifier, PLAYED, selfGain } from './modifierAbilities';
import { playDownload, type PlayRow } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
import { aboardKlingonOutsideAlpha } from '../costModels/titles/ownCostPlace';
import { costAction, costRule } from './costAbilities';
import { costFactsSource } from '../costModels/factsSource';
import {
  firstDeltaPersonnel,
  isCompleted,
  isPersonnelPlay,
  landingQuadrant,
  minusFor,
  missionRuleModel,
} from '../costModels/titles/missionRule';
import { isSpace, ownModel, perMission, plural, plusTwoPerPlanet } from '../costModels/titles/missionCount';
import { own, withRows } from '../costModels/rows';
import {
  changeDraw,
  changeSpend,
  download,
  draw,
  examineCards,
  mayShuffleHandIntoDeckUnless,
  revealCards,
  score,
  shuffle,
  unstop,
} from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { triggered, usedInAttempt } from './actionAbilities';
import { firstTurn } from '../triggers/titles/turnStart';
import { attemptingPersonnel } from '../triggers/titles/aboutTo';
import { allConditions, commands, completedMissions, personnel, type Condition } from '../tableView';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { ONCE_EACH_TURN, ONE_COPY_EACH_TURN } from '../useLimit';

// Cold Calculations' play requirement (#2645): three unstopped [Voy] personnel with the skill Treachery.
const COLD_CALCULATIONS_REQUIREMENT: Condition = commands(
  { of: 'personnel', unstopped: true, icon: '[voy]', skill: 'treachery' },
  '[Voy] Treachery personnel',
  { min: 3, text: 'you must command three [Voy] Treachery personnel' },
);

// Homeward Bound's play requirement (#2402); a stopped personnel's icons cannot be used (Glossary › stopped, p. 20).
const HOMEWARD_BOUND_HOLDS = allConditions(
  completedMissions({ query: { quadrant: 'd', type: 's' } }),
  commands(commandedPersonnel({ icon: '[voy]' }), '[Voy] personnel', { min: 3 }),
).holds;
const HOMEWARD_BOUND_REQUIREMENT: Condition = {
  holds: HOMEWARD_BOUND_HOLDS,
  text: () => 'you must command a completed [DQ] space mission and three [Voy] personnel',
};

// Homeward Bound's "when you play" loss (#2507), which its order's use runs first.
const HOMEWARD_BOUND_PLAYED: PlayRow = {
  text: 'If you command a planet mission, lose 5 points.',
  steps: [{ kind: 'score', points: -5, ifCommandsMission: 'planet' }],
};

export const LD: CardDefinition[] = [
  defineCard('Quantum Drone', [
    // (#2839, 20a of #2779) The draw and the spend of step 2.a: "2. Draw Dilemmas a. "When . . . about to draw dilemmas"
    // triggers process. b. Opponent draws dilemmas from his or her dilemma pile equal to the number announced (plus or
    // minus any modifiers, minimum 0)." (Glossary › attempting missions, p. 16), as Running a Tight Ship's row. "Involving
    // this personnel" is `self`; "nine or more of your [Bor] personnel present" counts the unstopped [Bor] personnel of the
    // attempting group other than him, so ten with him (the reading of the plan on #2779; [Bor] is the affiliation, #2739).
    // Not a "may", so the trigger is mandatory. Solo or bot: the opponent draws, so the row listens in both.
    triggered(
      { when: 'attempt.aboutToDrawDilemmas' },
      triggerRow(
        'When you begin a mission attempt involving this personnel and nine or more of your [Bor] personnel present, subtract one from the number of dilemmas your opponent may draw and one from the total cost he or she may spend on dilemmas.',
        'table',
        {
          kind: 'aboutToDrawDilemmas',
          self: true,
          where: (event, { view, source }) =>
            attemptingPersonnel(view, event).filter((p) => p.id !== source?.id && p.affiliation.toLowerCase() === 'borg').length >= 9,
        },
        [changeDraw(-1), changeSpend(-1)],
      ),
    ),
  ]),
  // (#2927) "When you begin a mission attempt here involving ten or more personnel" (Glossary › attempting missions,
  // p. 16, 1.b: "\"When . . . begins a mission attempt\" triggers process."), as it opens: the unstopped personnel counted
  // as the attempt began (`Attempt.began`), so one stopped or joining later changes nothing. Read where the table view builds
  // its missions (`pointsChangeOf`), so the point box and every "worth 40 or more" reader read the current points; it
  // ends with the attempt, as the view's `attempt` does. Scoring stays manual.
  defineCard('System J-25 Premature Encounter', [
    modifier(
      'When you begin a mission attempt here involving ten or more personnel, this mission is worth 5 more points (or worth 10 more points if you have twelve or more personnel involved) until the end of that mission attempt.',
      ATTEMPT_BEGINS,
      rowAt('mission', 'self', {
        points: ({ view, slot }) => {
          const began = view.attempt?.missionIndex === slot.index ? (view.attempt.began ?? 0) : 0;
          return began >= 12 ? 10 : began >= 10 ? 5 : 0;
        },
      }),
    ),
  ]),
  defineCard('Briori Sector Investigate Corrosion', [
    // The reveal runs at the take and the log names the revealed cards: the solo table has no opponent to see them.
    // The shuffle and the draw are a stage of their own, which the player may skip, refused after an interrupt.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your first turn, you may reveal your hand. If you do not reveal an interrupt, you may shuffle your hand into your deck, then draw seven cards.',
        'mission',
        { kind: 'turnStarted', where: firstTurn },
        [revealCards({ kind: 'hand' }), mayShuffleHandIntoDeckUnless('interrupt'), draw(7)],
        { may: true },
      ),
    ),
  ]),
  defineCard('Orlitus Cluster Astronomical Survey', [
    // "Here" reads as "at this mission": the away team and the crews of the ships here. A personnel with no cost gets
    // none.
    modifier(
      'Each of your personnel here with a cost of 1 or less is attributes +1.',
      ALWAYS,
      rowAt(
        'mission',
        'any',
        attributes(({ view, slot, target }) => {
          const cost = String(target.row?.cost ?? '').trim();
          return isPersonnel(target) && cost !== '' && Number(cost) <= 1 && hereAt(view, slot!.index, target) ? 1 : 0;
        }),
      ),
    ),
    missionAttributes('Orlitus Cluster', 'Each of your personnel here with a cost of 1 or less is attributes +1.'),
  ]),
  defineCard('Kelsid II Establish Settlement', [
    standingCost(
      'Kelsid II',
      'While this mission is complete, the first personnel you play at a [DQ] mission each turn is cost -1.',
      WHILE_COST,
    ),
    costRule(
      'While this mission is complete, the first personnel you play at a [DQ] mission each turn is cost -1.',
      missionRuleModel('Kelsid II Establish Settlement', 'Kelsid II', (play, facts, slot) =>
        isCompleted(facts, slot) &&
        isPersonnelPlay(play) &&
        landingQuadrant(play, facts) === 'd' &&
        firstDeltaPersonnel.holds(costFactsSource(facts))
          ? minusFor(play, 1, firstDeltaPersonnel.text(costFactsSource(facts)))
          : null,
      ),
      WHILE_COST,
    ),
  ]),
  defineCard('Harry Kim Remorseful Survivor', [
    // "… You may reveal an interrupt or a Temporal card and take it into hand. …"
    whenPlayed(
      'When you play this personnel, you may examine the top four cards of your deck. You may reveal an interrupt or a Temporal card and take it into hand. Place the remaining cards on the bottom of your deck in any order.',
      {
        steps: [
          {
            kind: 'examine',
            count: 4,
            take: { kind: 'fixed', count: 1 },
            mustTake: false,
            test: [{ types: ['interrupt'] }, { keywords: ['temporal'] }],
            testText: 'an interrupt or a Temporal card',
            rest: 'bottomOrdered',
            may: true,
          },
        ],
        text: 'You may examine the top four cards of your deck. You may reveal an interrupt or a Temporal card and take it into hand. Place the remaining cards on the bottom of your deck in any order.',
      },
    ),
  ]),
  defineCard('Penk Unscrupulous Promoter', [
    whenPlayed(
      'When you play this personnel, you may download a Tsunkatse card.',
      playDownload('a Tsunkatse card', { keywords: ['tsunkatse'] }),
    ),
  ]),
  defineCard('Mitchell', [
    costAction(
      'When you play this personnel, he is cost +2 for each planet mission you command.',
      plusTwoPerPlanet('Mitchell', 'Mitchell'),
    ),
  ]),
  defineCard('Mortimer Harren Reclusive Genius', [
    costAction(
      'When you play this personnel, he is cost +2 for each planet mission you command.',
      plusTwoPerPlanet('Mortimer Harren Reclusive Genius', 'Mortimer Harren'),
    ),
    // (#2981) "Commander: <ship>" sets up "a corresponding relationship between the personnel and ship" (Glossary ›
    // Commander, p. 16), and a personnel aboard a ship is present with the others aboard it (Other Important Rules ›
    // Present, p. 13). Offered while he faces a dilemma aboard the attempting ship with a Commander of it in his group
    // not left out yet, before the dilemma's first action as Shrouded in Light's (7. Execute Orders › Facing Dilemmas,
    // p. 11): one use leaves each unstopped one (`each.commanderOfShip`), himself only if he is one, out of the random
    // selections of the faced dilemma's own text until that dilemma ends (`excludeChosen`). An away team is aboard no
    // ship, so it has none. Not modelled: a random selection outside a dilemma's own text.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may exclude each corresponding Commander present aboard his or her ship from random selections.',
      label: 'Exclude Commanders from random selections',
      window: 'facingDilemma',
      steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', each: { commanderOfShip: true } }],
    }),
  ]),
  defineCard('Tal Celes Imprecise Analyst', [
    costAction(
      'When you play this personnel, she is cost +2 for each planet mission you command.',
      plusTwoPerPlanet('Tal Celes Imprecise Analyst', 'Tal Celes'),
    ),
    // (#2973) "Commander: <ship>" sets up "a corresponding relationship between the personnel and ship" (Glossary ›
    // Commander, p. 16). Present and aboard his or her ship: a partner of her attempting group aboard the ship it is the
    // Commander of, which makes her group that ship's crew ("If a card is aboard a ship, it is present with any other
    // personnel and equipment aboard the same ship", Other Important Rules › Present, p. 13). A stopped Commander is
    // not present: the bot settles the gain again before each dilemma.
    selfGain(
      'While this personnel is facing a dilemma, if your corresponding Commander is present and aboard his or her ship, this personnel is attributes +2.',
      {
        span: 'facingDilemma',
        attrs: { integrity: 2, cunning: 2, strength: 2 },
        partner: { anyOf: [{ commandsItsShip: true }], count: 1 },
      },
    ),
  ]),
  defineCard('William Telfer Misguided Hypochondriac', [
    costAction(
      'When you play this personnel, he is cost +2 for each planet mission you command.',
      plusTwoPerPlanet('William Telfer Misguided Hypochondriac', 'William Telfer'),
    ),
    // (#2976) A "While … facing a dilemma" row of his own (`self`): the source is one of the unstopped personnel the
    // event lists as facing it, so it is offered at the moments of the facing (7. Execute Orders › Facing Dilemmas,
    // p. 11), once each turn. The lost points are the cost, before "to" (Glossary › actions, p. 15); the download takes an
    // interrupt into the hand and shuffles the deck (Play and Draw Cards › Important Game Terms, p. 9).
    triggered(
      { while: 'personnelFacing', during: 'facingDilemma' },
      triggerRow(
        'While this personnel is facing a dilemma, you may lose 5 points to download an interrupt. You may do this only once each turn.',
        'self',
        { kind: 'facingDilemma' },
        [download(1, 'an interrupt', [{ types: ['interrupt'] }]), shuffle()],
        { may: true, useCost: [{ kind: 'score', points: -5 }], limit: ONCE_EACH_TURN },
      ),
    ),
  ]),
  defineCard('Thirst for Knowledge', [
    // (#2565) "Plays in your core." A continuous effect on each attempting personnel: "(When/While) . . . is attempting
    // a mission" … until the end of the mission attempt (5.a) (Glossary › attempting missions, p. 16). "If you command a
    // completed space mission" is a completed space mission of the player's (`completedMissions`, missiontype s).
    coreAttemptGain(
      'While your personnel are attempting a space mission worth 35 or fewer points, if you command a completed space mission, they are attributes +1.',
      {
        span: 'attemptingMission',
        attrs: { integrity: 1, cunning: 1, strength: 1 },
        mission: { missiontype: 's', maxPoints: 35 },
        table: { count: 'completedMissions', missiontype: 's', min: 1 },
      },
    ),
    costAction(
      'When you play this event, it is cost -1 for each space mission you command.',
      ownModel(
        'Thirst for Knowledge',
        undefined,
        perMission(-1, isSpace, (n) => `you command ${plural(n, 'space mission', 'space missions')}`),
      ),
    ),
  ]),
  defineCard('Kamok', [
    // "You may play this personnel aboard your [Kli] ship at a non-[AQ] mission at cost -1." The table
    // applies it wherever the play lands aboard such a ship.
    costAction(
      'You may play this personnel aboard your [Kli] ship at a non-[AQ] mission at cost -1.',
      withRows({ title: 'Kamok', family: 'ownCost' }, own(aboardKlingonOutsideAlpha)),
    ),
  ]),
  defineCard("Kar'meth", [
    costAction(
      'You may play this personnel aboard your [Kli] ship at a non-[AQ] mission at cost -1.',
      withRows({ title: "Kar'meth", family: 'ownCost' }, own(aboardKlingonOutsideAlpha)),
    ),
  ]),
  defineCard('Nirok', [
    costAction(
      'You may play this personnel aboard your [Kli] ship at a non-[AQ] mission at cost -1.',
      withRows({ title: 'Nirok', family: 'ownCost' }, own(aboardKlingonOutsideAlpha)),
    ),
  ]),
  defineCard('Isotope Drone', [
    selfGain('While this personnel is attempting a mission worth 50 or more points, he is attributes +2.', {
      span: 'attemptingMission',
      attrs: { integrity: 2, cunning: 2, strength: 2 },
      mission: { minPoints: 50 },
    }),
  ]),
  defineCard('Cold Calculations', [
    // The play requirement (#2645): the rule check warns on a play without it, and it gates the offer below.
    modifier('To play this interrupt, you must command three [Voy] Treachery personnel.', PLAYED, toPlay(COLD_CALCULATIONS_REQUIREMENT)),
    // Rulebook v4, Glossary › attempting missions, p. 16: "d. Opponent selects any number (0 or more) of dilemmas from
    // those drawn, uses them to form the dilemma stack, and places the rest face up on the bottom of the dilemma pile.
    // e. "When . . . (choose/chosen) dilemmas" triggers process." (#2177)
    // "an opponent": the bot, in a bot game. An interrupt, so an optional offer from the hand (Glossary › actions ›
    // Response actions, p. 15), played to the discard pile by its use. Its play requirement gates the offer.
    triggered(
      { when: 'attempt.chosenDilemmas' },
      triggerRow(
        'When an opponent has chosen dilemmas, you may examine each of the unchosen dilemmas.',
        'hand',
        { kind: 'dilemmasChosen', where: (event) => event.bot === true && event.unchosen.length > 0 },
        [examineCards({ kind: 'unchosenDilemmas' })],
        { may: true, condition: COLD_CALCULATIONS_REQUIREMENT },
      ),
    ),
  ]),
  defineCard('Homeward Bound', [
    // The play requirement (#2402): the rule check warns on a play without it, and the order shows it as its
    // condition. "Only one copy … each turn" is a limit of every copy, on the order.
    {
      ...modifier(
        'To play this interrupt, you must command a completed [DQ] space mission and three [Voy] personnel. You may only play one copy of this interrupt each turn.',
        PLAYED,
        toPlay(HOMEWARD_BOUND_REQUIREMENT),
      ),
      limit: ONE_COPY_EACH_TURN,
    },
    // "When you play this interrupt, if you command a planet mission, lose 5 points." (#2507): a response to the card's own
    // play (Glossary › playing a card, steps 8–9, p. 18), mandatory, a loss of points only with a planet mission. The
    // order's use is the play of the interrupt, so the order runs these steps first, the one copy of them: each play
    // loses 5 once.
    whenPlayed('When you play this interrupt, if you command a planet mission, lose 5 points.', HOMEWARD_BOUND_PLAYED),
    // An interrupt's order (#2402), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This
    // includes playing interrupts") and removes it from the game. Its steps are the "when you play" loss above, then the
    // unstop of each stopped personnel at a [DQ] space mission.
    {
      ...ordered({
        text: 'Unstop each of your stopped personnel at a [DQ] space mission. Remove this interrupt from the game.',
        cost: [],
        condition: { kind: 'table', ...HOMEWARD_BOUND_REQUIREMENT },
        limit: ONE_COPY_EACH_TURN,
        removeFromGame: true,
        steps: [
          ...HOMEWARD_BOUND_PLAYED.steps,
          unstop(0, 'stopped personnel at a [DQ] space mission', [{ types: ['personnel'] }], {
            each: true,
            atMissions: { quadrant: 'd', missionType: 'space' },
          }),
        ],
      }),
      // The clause of the order states no limit: the play requirement's does.
      limit: undefined,
    },
  ]),
  defineCard('For Cardassia!', [
    // The play requirement and its limit, as Homeward Bound's (#2402): the rule check warns on a play without them.
    {
      ...modifier(
        `${mustCommandClause('interrupt', 3, '[Car]')} You may play only one copy of this interrupt each turn.`,
        PLAYED,
        toPlay(mustCommandPersonnel(3, '[Car]')),
      ),
      limit: ONE_COPY_EACH_TURN,
    },
    // (#2644) "When you complete a mission …": a response to the completion (5.a, Glossary › attempting missions, p. 16),
    // an interrupt of the hand played by its use while the play requirement holds, removed from the game, not
    // destroyed. "Worth 30 or less points": the completed mission's points. "Personnel who cost 1 or less involved": the
    // personnel involved in the completion, by their printed cost. The row's one copy each turn counts the use of every
    // copy (`allCopies`).
    {
      ...triggered(
        { when: 'mission.completed' },
        triggerRow(
          'When you complete a mission worth 30 or less points, if you have three or more personnel who cost 1 or less involved, score 10 points. Remove this interrupt from the game.',
          'hand',
          {
            kind: 'missionCompleted',
            where: (event, { view }) => {
              if ((view.missions[event.missionIndex]?.points ?? Infinity) > 30) return false;
              const involved = new Set(event.involved);
              return personnel(view, { unstopped: false }).filter((p) => involved.has(p.id) && p.cost <= 1).length >= 3;
            },
          },
          [score(10)],
          { may: true, removeFromGame: true, limit: ONE_COPY_EACH_TURN, condition: mustCommandPersonnel(3, '[Car]') },
        ),
      ),
      // The clause of the response states no limit: the play requirement's does.
      limit: undefined,
    },
  ]),
  defineCard('Overrun', [
    // An event of the core (#2528, part 1 of #2523), offered on the revealed dilemma before its first action, as Security
    // Drills' row is offered on it. "Ten or more of your [Bor] personnel are facing a dilemma": the unstopped
    // personnel of the attempting group with [Bor], read as `presentWith` reads them (a core card is not in the group, so
    // it counts them all); "Stopped personnel … cannot use their skills or attributes" (Glossary › stopped, p. 19), and
    // they face no dilemma. The use makes "each random selection made by that dilemma" (Glossary › selections, p. 19:
    // "When a card is to be chosen by random selection, shuffle together all eligible cards …") the player's choice,
    // keyed to that dilemma to the end of the attempt, so its selections after it is overcome stay the player's too.
    usedInAttempt({
      text: 'While ten or more of your [Bor] personnel are facing a dilemma, you may make each random selection made by that dilemma your choice. This effect lasts until the end of the mission attempt.',
      label: 'Random selections are your choice',
      window: 'facingDilemma',
      source: 'core',
      presentWith: { count: 10, test: [{ types: ['personnel'], affiliations: ['borg'] }] },
      steps: [{ kind: 'changeSelection', to: 'randomIsPlayerChoice' }],
    }),
  ]),
  defineCard('Rise to the Occasion', [
    // An interrupt of the hand (#2598). The cost discards any other card of the hand. "That costs 1 or less" is the
    // printed cost of an unstopped personnel present (`costBelow: 2`).
    usedInAttempt({
      text: 'When your personnel is facing a dilemma, discard a card from hand to make him or her gain all skills on one of your personnel present that costs 1 or less. This effect lasts until the end of that dilemma.',
      label: 'Gain skills',
      window: 'facingDilemma',
      source: 'hand',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [
              {
                of: { kind: 'present', test: [{ costBelow: 2 }], text: 'one of your personnel present that costs 1 or less' },
                take: { all: ['skills'] },
              },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('Eleven of Eighteen Augmentation Drone', [
    // (#2950, 7b-2 of #2791) "When you play" is step 8 of Glossary › playing a card (p. 18), the `played` event of an
    // interrupt in the resolving zone. The event names the attempt in progress at the play (`attempt`): "if this
    // personnel is attempting a mission" is this personnel unstopped in its group, and "nine or more of your [Bor]
    // personnel present" counts the unstopped [Bor] personnel of that group, himself too ([Bor] is the affiliation,
    // #2739). "That interrupt" is the event's card, which the use names (`eventSubject`): while it resolves it goes to
    // the bottom of the deck once its text has resolved, in place of the discard pile ("which you destroy (place in your
    // discard pile) after you play it", Types of Cards › Interrupt, p. 5).
    triggered(
      { when: 'play.played' },
      triggerRow(
        'When you play an interrupt, if this personnel is attempting a mission and there are nine or more of your [Bor] personnel present, you may place that interrupt on the bottom of your deck.',
        'table',
        {
          kind: 'played',
          where: (event, { view, source }) => {
            const group = attemptingPersonnel(view, event.attempt);
            return (
              event.type === 'interrupt' &&
              group.some((p) => p.id === source?.id) &&
              group.filter((p) => p.affiliation.toLowerCase() === 'borg').length >= 9
            );
          },
        },
        [{ kind: 'place', of: { kind: 'selected', of: { kind: 'eventSubject' }, text: 'that interrupt' }, to: { kind: 'drawDeckBottom' } }],
        { may: true },
      ),
    ),
  ]),
  defineCard('Chakotay Steadfast Commander', [
    // (#2954, 7c-1 of #2792) "When you begin a mission attempt involving this personnel" is step 1.b of Glossary ›
    // attempting missions (p. 16): "b. "When . . . begins a mission attempt" triggers process.", the `attemptStarted`
    // event with him among its personnel. "If you do not command a planet mission": every mission of the solo table is
    // the player's, and a headquarters mission is no planet mission. Not a "may", so the trigger is mandatory. The
    // reduction is a timed change keyed to the attempted mission card (`Attempt.timed`), which `endAttempt` clears, read
    // where the practice attempt builds the attempted mission's row (`requirementAttributesReductionOf`), so the bot's
    // search and the cover step read the reduced numbers after each `>`, floored at 0. With no completed space mission it
    // reduces nothing.
    triggered(
      { when: 'attempt.begins' },
      triggerRow(
        'When you begin a mission attempt involving this personnel, if you do not command a planet mission, reduce all attribute requirements of that mission by 2 for each of your completed space missions until the end of that mission attempt.',
        'table',
        {
          kind: 'attemptStarted',
          where: (event, { view, source }) =>
            !!source && event.personnel.includes(source.id) && !view.missions.some((m) => !m.empty && m.type === 'p'),
        },
        [
          {
            kind: 'modify',
            of: { kind: 'attemptedMission' },
            changes: {},
            requirementAttributes: { by: -2, perCompletedMission: 's' },
            until: 'attempt',
            text: 'reduce all attribute requirements of that mission by 2 for each of your completed space missions',
          },
        ],
      ),
    ),
  ]),
];
