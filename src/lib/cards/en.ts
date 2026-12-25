// The card definitions of En, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt } from '../modifiers/builders';
import { hasAffiliation, hasSkill, hasWholeIcon } from '../modifiers/words';
import { noComplete, scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { groupFacingGain, modifier, mustCommand, PLAYED, WHILE, selfGain } from './modifierAbilities';
import { triggerRow } from '../triggers/model';
import { completedWithHere, onThisCompleted } from '../triggers/titles/completion';
import { inCombatInvolving, wonInvolving } from '../triggers/titles/combat';
import { ONCE_EACH_TURN, ONCE_PER_GAME } from '../useLimit';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import {
  addToCombatTotal,
  beginCombat,
  beginEngagement,
  destroyThis,
  discardRandomFromHand,
  download,
  draw,
  exchangeThisWithDiscard,
  fromCompletedMissionToDiscard,
  fromDiscardOrBotBrigToHand,
  fromDiscardToHand,
  removeThisFromGame,
  shuffle,
} from '../effectSteps';
import { allOf, destinationIncomplete, movesToHere } from '../triggers/titles/move';
import { discardACard, playDownload, titled } from '../playModels/rows';
import { ordered, resolvedAs, whenPlayed } from './effectAbilities';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { commands, type Condition } from '../tableView';
import { costAction } from './costAbilities';
import { ownWhen, withRows } from '../costModels/rows';
import { titledPersonnel } from '../costModels/titles/namedGroup';
import { printedHeadquartersRule } from './placeAbilities';
import { SKILL_INDEX } from '../dilemmaBot/requirements';
import { presentWithPersonnel, preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { hasTrait, toPlay } from '../modifiers/builders';

// Beta Cassius (#2822): "your Medical personnel".
const MEDICAL_PERSONNEL = [{ types: ['personnel'], skills: ['medical'] }];

// Coordinated Attack's play requirement (#2403): three unstopped [Kli] personnel with the skill Officer.
const COORDINATED_ATTACK_REQUIREMENT: Condition = commands(
  commandedPersonnel({ affiliation: 'klingon', skill: 'officer' }),
  '[Kli] Officer personnel',
  {
    min: 3,
    text: 'you must command three [Kli] Officer personnel',
  },
);

// Fresh Tactic's play requirement (#2603): three unstopped Guls, the keyword of the card data.
const FRESH_TACTIC_REQUIREMENT: Condition = commands(commandedPersonnel({ keyword: 'gul' }), 'Guls', {
  min: 3,
  text: 'you must command three Guls',
});

// The Prophets' Guidance's play requirement (#2604): two unstopped Vedeks, the keyword of the card data.
const PROPHETS_GUIDANCE_REQUIREMENT: Condition = commands(commandedPersonnel({ keyword: 'vedek' }), 'Vedeks', {
  min: 2,
  text: 'you must command two Vedeks',
});

// Ja'chuq (#2734): "When you win combat or an engagement involving your [Kli] Leadership personnel". "The player with
// the higher total is the winner. If the totals are tied, there is no winner." (Other Important Rules › Combat and
// Engagements, p. 14.) The personnel of an engagement are those aboard the involved ships (`engagementBegan`). One opener
// holds one timing event, so the clause is two abilities, as Call to Arms' is.
const JACHUQ =
  'When you win combat or an engagement involving your [Kli] Leadership personnel, choose one of your missions. The player to your left places the top card of his or her dilemma pile face up beneath that mission (that dilemma is overcome). Remove this interrupt from the game.';
const KLI_LEADERSHIP = wonInvolving({ count: 1, test: [{ types: ['personnel'], affiliations: ['klingon'], skills: ['leadership'] }] });
// "The player to your left's dilemma pile" is the table's, the bot's (#2361), as A British Tar's is. "Choose one of your
// missions": any, headquarters and completed included. "A dilemma being placed beneath a mission for any reason is being
// overcome" (Glossary › dilemmas, p. 17). An interrupt of the hand, removed from the game by its use, not destroyed.
const jachuq = (when: 'combat.result' | 'engagement.result') =>
  triggered(
    { when },
    triggerRow(
      JACHUQ,
      'hand',
      { kind: when === 'combat.result' ? 'combatResult' : 'engagementResult', where: KLI_LEADERSHIP },
      [{ kind: 'place', of: { kind: 'dilemmaPileTop', count: 1 }, to: { kind: 'beneathMission', atText: 'one of your missions' } }],
      { may: true, removeFromGame: true },
    ),
  );

// "If you command {Kahless}" (#1737, #2642): Khar's cost and We Are Klingon's Strength.
const COMMANDS_KAHLESS: Condition = commands(commandedPersonnel({ where: titledPersonnel('kahless') }), 'Kahless');

const FEROCITY =
  "When you win combat or an engagement involving your [Kli] personnel, you may destroy this event to randomly kill an opponent's personnel involved.";
const FEROCITY_WIN = wonInvolving({ count: 1, test: [{ types: ['personnel'], affiliations: ['klingon'] }] });

export const En: CardDefinition[] = [
  defineCard('Common Ground', [
    mustCommand('event', 3, '[TNG]'),
    // (#2547) Only the player's part is modelled: "Starting with the player to your left, each player may place …" gives
    // the bot no part, since an opponent's personnel are out of scope (#1758). "Yours must be a [TNG] personnel": the
    // player may place one [TNG] personnel from hand on a headquarters mission where it could be played, or none. A
    // place is no play (Glossary › play and place, p. 18), so no cost is paid.
    resolvedAs(
      'Starting with the player to your left, each player may place a personnel from hand on a headquarters mission where that personnel could be played. (Yours must be a [TNG] personnel.) Destroy this event.',
      [
        {
          kind: 'place',
          of: { kind: 'fromHand', count: 1, upTo: true, test: [{ types: ['personnel'], icons: ['[tng]'] }], text: 'a [TNG] personnel' },
          to: { kind: 'headquarters', whereCouldBePlayed: true },
        },
      ],
    ),
  ]),
  defineCard('Relentless', [
    // An interrupt (#2397, batch 1 of #2361), offered from the hand on a dilemma's pending stop of an unstopped Klingon
    // (the species or the keyword, `hasTrait`) who has Honor. It prevents that one personnel's stop (`preventsOne`); the
    // others of the action are still stopped. The cost discards another interrupt of the hand, never Relentless itself
    // (`fromHand` skips the source), and the use plays Relentless to the discard pile. "In the case of dilemmas,
    // "prevent" response actions can be taken before or after any action of the dilemma. … All interrupt response
    // actions are optional." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When your Honor Klingon is about to be stopped by a dilemma, discard an interrupt from hand to prevent that.',
      'hand',
      ['stop'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasTrait(p, 'klingon') && hasSkill(p, 'honor');
        }),
      [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['interrupt'] }], text: 'an interrupt' } }],
      { preventsOne: true },
    ),
  ]),
  defineCard('Precautionary Measures', [
    // An interrupt (#2621, batch 13a of #2361), offered from the hand on a dilemma's pending stop of an unstopped
    // personnel with the whole icon [DS9]. It prevents that one personnel's stop (`preventsOne`). The cost stops one of
    // the player's unstopped [E] personnel in the same away team or crew as that personnel, never him, and one who can
    // be stopped (`presentWithSubject`): with two [DS9] personnel in the action, the player names the one first, and the
    // cost's candidates follow from him. "In the case of dilemmas, "prevent" response actions can be taken before or
    // after any action of the dilemma. … All interrupt response actions are optional." (Glossary › actions › Response
    // actions, p. 15) "If you meet all the requirements and pay all the costs for taking an action, you may take that
    // action" (Glossary › actions › Effects, p. 15): with no [E] personnel present, it is not offered.
    preventAboutTo(
      'When your [DS9] personnel is about to be stopped by a dilemma, stop one of your [E] personnel present to prevent that.',
      'hand',
      ['stop'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasWholeIcon(p, '[ds9]');
        }),
      [
        {
          kind: 'stop',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], icons: ['[e]'] }],
            text: 'one of your [E] personnel present',
            presentWithSubject: true,
          },
        },
      ],
      { preventsOne: true },
    ),
  ]),
  defineCard('Emergency Treatment', [
    // An interrupt (#2616, part 12a of #2361), offered from the hand on a dilemma's pending kill of an unstopped unique
    // personnel with another unstopped Medical personnel in his away team or crew (`presentWithPersonnel`: "a stopped
    // personnel is not present", `docs/ubiquitous-language.md` › "present with"). It has no cost. The use prevents that
    // one personnel's kill (`preventsOne`) and stops him in its place (`instead: 'stop'`), the card's effect: "Only the
    // word "prevent" will prevent a dilemma effect from occurring in the first place" (Glossary › instead, p. 17), and the
    // row is carried on a prevent, as Escape's is, so that the Resolve's re-play skips the kill. "In the case of
    // dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All interrupt
    // response actions are optional." (Glossary › actions › Response actions, p. 15) The row quotes the whole text, one
    // clause of the card data, but "That dilemma's owner may draw three cards." is not modelled (#2443).
    preventAboutTo(
      "When your unique personnel is about to be killed by a dilemma, if your Medical personnel is present, that unique personnel is stopped instead. That dilemma's owner may draw three cards.",
      'hand',
      ['kill'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && p.unique && presentWithPersonnel(view, p.id, (m) => hasSkill(m, 'medical'));
        }),
      [],
      { preventsOne: true, instead: 'stop' },
    ),
  ]),
  // (#2264) A user of the completion's cover (`cover: 'user'`). "An opponent's brig" is the bot's, in a bot game; a
  // game by hand has none, so only the discard pile.
  defineCard('Kira Nerys Impassioned Major', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        "When this personnel uses a skill to complete a mission, you may take one of your personnel from an opponent's brig or from your discard pile into hand.",
        'table',
        { kind: 'missionCompleted', cover: 'user' },
        [fromDiscardOrBotBrigToHand(1, 'personnel', [{ types: ['personnel'] }])],
        { may: true },
      ),
    ),
  ]),
  // "At the end of your turn" (#2190), mandatory: the event destroys itself. Not modelled: its play requirement, and
  // the prevent "When your personnel is about to be killed by a dilemma, if you command a ship at the same mission,
  // place that personnel on top of his or her owner's deck instead."
  defineCard('Sickbay', [
    triggered({ turn: 'end' }, triggerRow('At the end of your turn, destroy this event.', 'core', { kind: 'turnEnding' }, [destroyThis()])),
  ]),
  defineCard('Akorem Laan Revered Poet', [
    selfGain('While two [Baj] personnel are in your discard pile, this personnel is attributes +2.', {
      span: 'attemptingMission',
      attrs: { integrity: 2, cunning: 2, strength: 2 },
      table: { count: 'discardPile', anyOf: [{ affiliation: 'bajoran', personnel: true }], min: 2 },
    }),
  ]),
  defineCard('Thomas Riker Defiant Leader', [
    modifier(
      'While this personnel is aboard your [Fed] ship, it is Range +2.',
      WHILE,
      rowAt('aboard', 'itsShip', { range: ({ target }) => (hasAffiliation(target, 'federation') ? 2 : 0) }),
    ),
  ]),
  defineCard('Unexpected Difficulties', [
    // "Plays in your core." The bot uses it from its deck with no card on the table, when it drew 4 or more and no
    // stack can fail the attempt (`botPolicy`, read by `botRedraws`), and returns them to the bottom, face up. It does
    // so once a game (`ONCE_PER_GAME`, #2113): the use destroys the event, and the table keeps no copy of the bot's
    // deck to count. The use is counted from the log, by the `trigger` of the `botAttempt` entry.
    triggered(
      { when: 'attempt.drawnDilemmas' },
      triggerRow(
        'When you have drawn dilemmas, you may destroy this event to return them to your dilemma pile and draw an equal number of dilemmas.',
        'botDeck',
        { kind: 'dilemmasDrawn', where: (event) => event.bot === true },
        [{ kind: 'botRedrawDilemmas' }],
        {
          may: true,
          useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
          limit: ONCE_PER_GAME,
          botPolicy: { minDrawn: 4, mode: 'cannot-fail' },
        },
      ),
    ),
  ]),
  defineCard('Machinations', [
    // "Plays in your core." Rulebook v4, Glossary › attempting missions, p. 16: "c. "When . . . drawn dilemmas" triggers
    // process." (#2657), in a solo game only, where the player draws the dilemmas; in a bot game they are the bot's. "You
    // may use game text that works when you have "drawn dilemmas" even if you drew 0 dilemmas or 1 dilemma."
    // (Glossary › dilemmas, p. 17), so the row stands with none drawn, and then only a dilemma of cost 0 qualifies.
    // "remove this event … to": its removal is the cost (Glossary › actions › Costs, p. 15); the drawn dilemmas leave
    // with no pick, and the search reads how many did (#2664). The dilemma placed on the stack does not count against the
    // spend, and nothing holds it at the front if the player reorders the stack. The window stays open after it.
    triggered(
      { when: 'attempt.drawnDilemmas' },
      triggerRow(
        'When you have drawn dilemmas, you may remove this event and those dilemmas from the game to search your dilemma pile and choose a dilemma that costs no more than the number of dilemmas you removed. Shuffle and replace your dilemma pile face down. Place the chosen dilemma on the top of your dilemma stack.',
        'core',
        { kind: 'dilemmasDrawn', where: (event) => event.bot !== true },
        [
          {
            kind: 'removeFromGame',
            of: { kind: 'eachFromSource', source: { kind: 'drawnDilemmas' }, test: [{ types: ['dilemma'] }], testText: 'dilemma' },
          },
          { kind: 'searchDilemmaPile', costAtMost: 'removedDilemmas', to: 'dilemmaStackTop' },
        ],
        { may: true, useCost: [{ kind: 'remove', of: { kind: 'thisCard' } }] },
      ),
    ),
  ]),
  defineCard('Volan III Investigate Maquis Activity', [
    noComplete('Volan III', 'You cannot complete this mission if your [Maq] personnel is on this planet.', {
      kind: 'awayTeamAny',
      icon: '[maq]',
    }),
    scoreOnComplete(
      'Volan III',
      'When you complete this mission, if you have completed no other missions, score 5 points.',
      { kind: 'noOtherCompleted' },
      5,
    ),
  ]),
  defineCard('Moab IV Avert Danger', [
    scoreOnComplete(
      'Moab IV',
      'When you complete this mission, if your personnel completing it have 2 Physics or 2 Science, score 5 points.',
      {
        kind: 'involvedSkills',
        anyOf: [
          { skill: 'physics', count: 2 },
          { skill: 'science', count: 2 },
        ],
      },
      5,
    ),
  ]),
  defineCard('Valt Minor Brute Force', [
    scoreOnComplete(
      'Valt Minor',
      'When you complete this mission, if each of your personnel here is a [Kli] personnel, score 5 points.',
      { kind: 'hereAll', icon: '[kli]' },
      5,
    ),
  ]),
  defineCard('Natima Lang Professor of Political Ethics', [
    whenPlayed('When you play this personnel, discard a card from hand.', discardACard()),
  ]),
  defineCard('Winn Adami Devious Manipulator', [
    whenPlayed(
      'When you play this personnel, you may download a Treachery Bajoran.',
      playDownload('a Treachery Bajoran', { species: ['bajoran'], skills: ['treachery'] }),
    ),
  ]),
  defineCard('Cal Hudson Attache to the Demilitarized Zone', [
    whenPlayed(
      'When you play this personnel, you may download a [Maq] ship.',
      playDownload('a [Maq] ship', { types: ['ship'], icons: ['[maq]'] }),
    ),
  ]),
  defineCard('Kargan Rash Captain', [
    whenPlayed(
      'When you play this personnel, you may download a Maneuver card.',
      playDownload('a Maneuver card', { keywords: ['maneuver'] }),
    ),
  ]),
  defineCard('Fortune', [
    whenPlayed(
      'When you play this ship, you may download a [NA] Archaeology personnel.',
      playDownload('a [NA] Archaeology personnel', { types: ['personnel'], affiliations: ['non-aligned'], skills: ['archaeology'] }),
    ),
  ]),
  defineCard('Niles', [
    whenPlayed('When you play this personnel, you may download {Retaliation}.', playDownload('Retaliation', titled('Retaliation'))),
  ]),
  defineCard('Koral Dour Smuggler', [
    // (#2910) The played card itself: "A personnel has attributes (Integrity, Cunning, and Strength)" (Types of Cards,
    // p. 3). The change lasts until `nextTurn`. No "may".
    whenPlayed('When you play this personnel, he is attributes +2 until the end of this turn.', {
      steps: [
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: { integrity: 2, cunning: 2, strength: 2 },
          text: 'this personnel is attributes +2 until the end of this turn',
        },
      ],
      text: 'He is attributes +2 until the end of this turn.',
    }),
  ]),
  defineCard('Khar', [
    // "When you play this personnel, if you command {Kahless}, this personnel's cost is -1." (#1737)
    costAction(
      "When you play this personnel, if you command {Kahless}, this personnel's cost is -1.",
      withRows({ title: 'Khar', family: 'ownCost' }, ownWhen(COMMANDS_KAHLESS, 1)),
    ),
  ]),
  defineCard('Athos IV Maquis Base', [
    // The discard is the use's cost (#2150); the download goes to the hand (Play and Draw Cards › Important Game Terms, p. 9).
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of each of your turns, you may discard a card from hand to download {For the Cause}.',
        'mission',
        { kind: 'turnStarted' },
        [download(1, '{For the Cause}', [titled('For the Cause')]), shuffle()],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
      ),
    ),
    printedHeadquartersRule('You may play [Maq] cards, [NA] cards, and equipment at this mission.'),
  ]),
  defineCard('Varis Sul Tetrarch of the Paqu', [
    selfGain('While a [Baj] Leadership personnel is in your discard pile, this personnel gains Diplomacy and Leadership.', {
      span: 'attemptingMission',
      skills: ['Diplomacy', 'Leadership'],
      table: { count: 'discardPile', anyOf: [{ affiliation: 'bajoran', personnel: true, skills: [SKILL_INDEX.leadership] }], min: 1 },
    }),
  ]),
  defineCard('Jural', [
    selfGain('While this personnel is present with a Gul, he gains Physics.', {
      span: 'attemptingMission',
      skills: ['Physics'],
      partner: { anyOf: [{ traits: ['gul'] }], count: 1 },
    }),
  ]),
  // (#2153) Not modelled: "Your ship here cannot move to a [HQ] mission."
  defineCard('Donatu Corridor Cargo Haul', [
    triggered(
      { when: 'ship.moved' },
      triggerRow(
        'When your ship moves to this mission, if it is incomplete, you may stop one of your Acquisition personnel aboard to draw a card.',
        'mission',
        { kind: 'shipMoved', where: allOf(movesToHere, destinationIncomplete) },
        [draw(1)],
        {
          may: true,
          useCost: [
            {
              kind: 'stop',
              of: {
                kind: 'yourPersonnel',
                test: [{ types: ['personnel'], skills: ['acquisition'] }],
                text: 'one of your Acquisition personnel aboard',
                present: true,
              },
            },
          ],
        },
      ),
    ),
  ]),
  defineCard('Stricken Dumb', [
    // An interrupt of the hand (#2399): the verb lose, all the target's skills, until the end of that dilemma.
    usedInAttempt({
      text: 'When your personnel is facing a dilemma, discard a card from hand to make that personnel lose all his or her skills until the end of that dilemma.',
      label: 'Lose all skills',
      window: 'facingDilemma',
      source: 'hand',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [{ kind: 'lose', target: 'chosenPersonnel', of: 'allSkills', until: 'dilemma' }],
    }),
  ]),
  defineCard('Coordinated Attack', [
    // The play requirement (#2403): the rule check warns on a play without it, and the order shows it as its condition.
    // "Officer" is a skill of the card data.
    modifier('To play this interrupt, you must command three [Kli] Officer personnel.', PLAYED, toPlay(COORDINATED_ATTACK_REQUIREMENT)),
    // An interrupt's order (#2403), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This
    // includes playing interrupts"), then the download, into the hand as every download of the table, and its shuffle.
    ordered({
      text: 'Download an Assault or Maneuver card.',
      cost: [],
      condition: { kind: 'table', ...COORDINATED_ATTACK_REQUIREMENT },
      steps: [download(1, 'an Assault or Maneuver card', [{ keywords: ['assault', 'maneuver'] }]), shuffle()],
    }),
  ]),
  defineCard('Confessions in the Pale Moonlight', [
    // (#2564) An event of the core, a "While … is attempting a mission" one: "(When/While) . . . is attempting a mission"
    // triggers process and may be used at any time until the end of step 4.a (3.h), and until the end of the mission
    // attempt (5.a) (Glossary › attempting missions, p. 16). The cost destroys this event, to the discard pile; the
    // chosen [Fed] [DS9] Treachery personnel gains a skill of the player's choice until the end of the turn. The R2 and
    // VP printings share the title, and the row.
    usedInAttempt({
      text: 'While your [Fed][DS9] Treachery personnel is attempting a mission, you may destroy this event to make him or her gain a skill of your choice until the end of this turn.',
      label: 'Gain a skill',
      window: 'attempting',
      source: 'core',
      who: [{ types: ['personnel'], affiliations: ['federation'], icons: ['[ds9]'], skills: ['treachery'] }],
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [] }, until: 'turn' }],
    }),
  ]),
  defineCard('Discreet Inquiry', [
    // An interrupt of the hand (#2665), offered for the whole attempt as Confessions in the Pale Moonlight is: "(When/While)
    // . . . is attempting a mission" triggers may be used until the end of the mission attempt (Glossary › attempting
    // missions, p. 16). The cost reveals a personnel from hand, which stays there: "after you reveal a card, it returns to
    // the location it was revealed from" (Glossary › reveal, p. 19). The gain is one skill of that card's, read on its
    // printed card (`costCard`), until the end of the attempt; then the place puts it on top of the draw deck.
    usedInAttempt({
      text: "When your [Fed][DS9] personnel is attempting a mission, reveal a personnel from hand to make him or her gain one of the revealed personnel's skills until the end of that mission attempt. Place the revealed personnel on top of your deck.",
      label: 'Gain a skill',
      window: 'attempting',
      source: 'hand',
      who: [{ types: ['personnel'], affiliations: ['federation'], icons: ['[ds9]'] }],
      cost: [{ kind: 'reveal', of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'] }], text: 'a personnel' } }],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: { kind: 'copy', from: [{ of: { kind: 'costCard', text: 'the revealed personnel' }, take: { one: 'skill' } }] },
          until: 'attempt',
        },
        { kind: 'place', of: { kind: 'revealedThisWay' }, to: { kind: 'drawDeckTop' } },
      ],
    }),
  ]),
  defineCard('Fresh Tactic', [
    // The play requirement (#2603): the rule check warns on a play without it, and the order shows it as its condition.
    modifier('To play this interrupt, you must command three Guls.', PLAYED, toPlay(FRESH_TACTIC_REQUIREMENT)),
    // An interrupt's order (#2603), as Coordinated Attack's: its use plays it, then the download into the hand and its
    // shuffle (Play and Draw Cards › Important Game Terms, p. 9).
    ordered({
      text: 'Download a Capture or Punishment card.',
      cost: [],
      condition: { kind: 'table', ...FRESH_TACTIC_REQUIREMENT },
      steps: [download(1, 'a Capture or Punishment card', [{ keywords: ['capture', 'punishment'] }]), shuffle()],
    }),
  ]),
  defineCard('If Wishes Were Horses', [
    // An interrupt's order (#2603), used from the hand. The discard before "to" is the cost (Glossary › actions, p. 15),
    // never the interrupt itself. The random discard is of the hand after the download, the downloaded event among its
    // cards, rolled by the page as Disruptive Presence's (Glossary › selections, p. 19).
    ordered({
      text: 'Discard a card from hand to download an event, then discard a random card from hand.',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [download(1, 'an event', [{ types: ['event'] }]), shuffle(), discardRandomFromHand()],
    }),
  ]),
  defineCard('We Are Klingon', [
    // An interrupt of the hand (#2642), offered for the whole attempt as Standard Punishment is (Glossary › attempting
    // missions, p. 16). "+3 if you command {Kahless}" is the +1 times 3 while Kahless, any subtitle, is in play (Glossary
    // › naming cards, p. 18), read when it is used.
    usedInAttempt({
      text: 'When your [Kli] personnel is attempting a mission, he or she is Strength +1 until the end of that mission attempt (or +3 if you command {Kahless}).',
      label: 'Strength +1 (+3 with Kahless)',
      source: 'hand',
      who: [{ types: ['personnel'], affiliations: ['klingon'] }],
      steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: { strength: 1 }, by: { when: COMMANDS_KAHLESS, times: 3 } }],
    }),
  ]),
  defineCard('Team of Ambassadors', [
    // An interrupt of the hand (#2609): "When your Diplomacy personnel is facing a dilemma" opens at the moments of the
    // facing, while one of the personnel facing it has Diplomacy. Its effect is the attribute form of the verb replace on
    // the faced dilemma's requirements: each Cunning or Strength requirement is met by the Integrity total instead, until
    // the end of that dilemma. Execute Orders › Checking Mission Requirements, p. 12: "You meet an attribute requirement
    // by totaling all your personnel remaining in the attempt." It is offered while the dilemma's requirements (its bold
    // runs, Glossary › dilemmas, p. 17) total Cunning or Strength.
    usedInAttempt({
      text: 'When your Diplomacy personnel is facing a dilemma, meet Cunning and Strength requirements of that dilemma using Integrity instead.',
      label: 'Meet Cunning and Strength with Integrity',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ types: ['personnel'], skills: ['diplomacy'] }],
      steps: [
        {
          kind: 'replace',
          of: { kind: 'dilemmaRequirementAttributes', attributes: ['Cunning', 'Strength'] },
          with: { attribute: 'Integrity' },
        },
      ],
    }),
  ]),
  // We Will Not Surrender (#2650): an engagement, as BaH!'s, of a staffed ship with an unstopped [Kli] Officer personnel
  // aboard: "You must have at least one [Kli] personnel who has Treachery aboard a ship involved in the engagement."
  // (Other Important Rules › Engagements, p. 14). "randomly kill and opponent's personnel involved": the opponent's
  // personnel are not on the table (#2242), so on a win the log and the panel tell the player to kill one by hand.
  defineCard('We Will Not Surrender', [
    // "Plays in your core."
    ordered({
      text: "Destroy this event to begin an engagement involving your [Kli] Officer personnel. If you win, score 10 points and randomly kill and opponent's personnel involved.",
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [
        beginEngagement(
          '[Kli] Officer personnel',
          [{ types: ['personnel'], affiliations: ['klingon'], skills: ['officer'] }],
          [{ kind: 'score', points: 10 }],
          {
            byHand: "randomly kill an opponent's personnel involved",
          },
        ),
      ],
    }),
  ]),
  // Born for Conquest (#2652): the verb begin combat, as Brutal Struggle's, with a score. "randomly kill an opponent's
  // personnel involved": the opponent's personnel are not on the table (#2242), so on a win the log and the panel tell
  // the player to kill one by hand. Every involved personnel is then stopped (Other Important Rules › Combat, p. 14).
  defineCard('Born for Conquest', [
    // "Plays in your core."
    ordered({
      text: "Destroy this event to begin combat involving your [Kli] Officer personnel. If you win, score 10 points and randomly kill an opponent's personnel involved.",
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [
        beginCombat(
          '[Kli] Officer personnel',
          [{ types: ['personnel'], affiliations: ['klingon'], skills: ['officer'] }],
          [{ kind: 'score', points: 10 }],
          { byHand: "randomly kill an opponent's personnel involved" },
        ),
      ],
    }),
  ]),
  // Ferocity (#2735): a "may" row of the core at the result of combat and of an engagement, after the shape of Call to
  // Arms. "The player with the higher total is the winner. If the totals are tied, there is no winner." (Other Important
  // Rules › Combat and Engagements, p. 14.) The involved personnel of an engagement are those aboard its ships. The
  // destroy is the use's cost; "randomly kill an opponent's personnel involved" acts on the opponent's personnel, who
  // are not on the table (#2242), so the use's log tells the player to do it by hand (`byHand`).
  defineCard('Ferocity', [
    // "Plays in your core."
    ...(['combat', 'engagement'] as const).map((what) =>
      triggered(
        { when: `${what}.result` },
        triggerRow(FEROCITY, 'core', { kind: `${what}Result`, where: FEROCITY_WIN }, [], {
          may: true,
          useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
          byHand: "randomly kill an opponent's personnel involved",
        }),
      ),
    ),
  ]),
  defineCard("Ja'chuq", [jachuq('combat.result'), jachuq('engagement.result')]),
  defineCard("The Prophets' Guidance", [
    // The play requirement (#2604): two unstopped Vedeks, the keyword of the card data. The rule check warns on a play
    // without it, and the order shows it as its condition.
    modifier('To play this interrupt, you must command two Vedeks.', PLAYED, toPlay(PROPHETS_GUIDANCE_REQUIREMENT)),
    // An interrupt's order (#2604), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). The
    // verb take, one [Baj] personnel of the discard pile into the hand.
    ordered({
      text: 'Take a [Baj] personnel from your discard pile into hand.',
      cost: [],
      condition: { kind: 'table', ...PROPHETS_GUIDANCE_REQUIREMENT },
      steps: [fromDiscardToHand(1, '[Baj] personnel', [{ types: ['personnel'], affiliations: ['bajoran'] }])],
    }),
  ]),
  // Vision of Violence (#2655): an interrupt of the hand, offered while a combat that involves a [Baj] personnel of the
  // player's waits for its result (Other Important Rules › Combat, pp. 13–14), never in an engagement, nor in a combat
  // that totals cost. The player picks one [Baj] personnel of the discard pile, whose printed Strength is added to the
  // total of that combat; the card stays there. With none it adds nothing: "you must perform as much as you can"
  // (Glossary › actions › Effects, p. 15).
  defineCard('Vision of Violence', [
    triggered(
      { while: 'personnelInCombat', during: 'inCombat' },
      triggerRow(
        'When your [Baj] personnel is in combat, add the Strength of a [Baj] personnel in your discard pile to your total Strength.',
        'hand',
        { kind: 'inCombat', where: inCombatInvolving([{ types: ['personnel'], affiliations: ['bajoran'] }]) },
        [
          addToCombatTotal(
            'strength',
            {
              source: { kind: 'discardPile' },
              test: [{ types: ['personnel'], affiliations: ['bajoran'] }],
              text: 'a [Baj] personnel in your discard pile',
            },
            'add his or her Strength to your total Strength',
          ),
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Roga Danar Decorated Subhadar', [
    // (#2961, part 8c-2 of #2767) A mandatory prevent of the table, his own (`self`), on a dilemma's pending place of
    // himself in a brig, while he is unstopped: "You cannot use the game text … of any of your personnel … that are
    // stopped" (Glossary › stopped, p. 20). "Some response actions are mandatory. These are written without the word
    // "may"" (Glossary › actions › Response actions, p. 15). The use places him on top of the draw deck in the brig's
    // place (`instead: 'topOfDeck'`), the card's place and not the dilemma's: "Only the word "prevent" will prevent a
    // dilemma effect from occurring in the first place" (Glossary › instead, p. 17); the row stays a prevent so that the
    // Resolve skips the brig for him. The table's personnel are the player's, so "his owner's deck" is the draw deck.
    // Only a dilemma's pending brig is an "about to" moment on the table: a brig by a card's own action gives no
    // `aboutTo` event.
    preventAboutTo(
      "When this personnel is about to be placed in a brig, place him on top of his owner's deck instead.",
      'table',
      ['brig'],
      (_event, { view, source }) => !!unstoppedPersonnel(view, source?.id),
      [],
      { self: true, may: false, instead: 'topOfDeck' },
    ),
  ]),
  defineCard('Chakotay Freedom Fighter', [
    // (#2971) [Maq] is an icon. "Other": never himself, though he has it.
    groupFacingGain('While this personnel is facing a dilemma, each of your other [Maq] personnel present is attributes +1.', {
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      to: { icons: ['[maq]'] },
      others: true,
    }),
  ]),
  defineCard('The Sirah The Storyteller', [
    // (#2970, 10a-3 of #2842) A "While … facing a dilemma" action of his own. The cost stops him, so he takes no part in
    // the rest of the attempt; the change goes to each other unstopped [Baj] personnel of the attempting group
    // (`involved`, `another`), until the end of the dilemma.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may stop him to make each of your other [Baj] personnel present attributes +3 until the end of that dilemma.',
      label: 'Each other [Baj] attributes +3',
      window: 'facingDilemma',
      who: [{ types: ['personnel'], affiliations: ['bajoran'] }],
      cost: [{ kind: 'stop', of: { kind: 'thisCard' } }],
      steps: [{ kind: 'modify', target: 'involved', another: true, changes: PERSONNEL_PLUS(3) }],
    }),
  ]),
  defineCard('Julian Bashir "Unnatural Freak"', [
    // (#3017, 13a-2 of #2758) A "While … attempting a mission" action of his own, for the whole attempt. The cost removes
    // two cards of the discard pile from the game, the player's pick, as Dark Secrets' does (Glossary › remove from the
    // game, p. 19), and he gains Treachery until the end of the turn.
    usedInAttempt({
      text: 'While this personnel is attempting a mission, you may remove two cards in your discard pile from the game to make him gain Treachery until the end of this turn. You may do this only once each turn.',
      label: 'Gain Treachery',
      limit: ONCE_EACH_TURN,
      cost: [{ kind: 'remove', of: { kind: 'fromDiscardPile', test: [{}], text: 'two cards', count: 2 } }],
      steps: [{ kind: 'gain', target: 'self', of: { kind: 'namedSkill', skill: 'Treachery' }, until: 'turn' }],
    }),
  ]),
  defineCard('Evek Harsh Interrogator', [
    // (#2838) A captive is a personnel in the player's brig: "You do not command a personnel in your brig" (Other Important
    // Rules › Brig and Captives, p. 14).
    selfGain('While you have a captive, this personnel gains Biology and Law.', {
      span: 'attemptingMission',
      skills: ['Biology', 'Law'],
      table: { count: 'captives', min: 1 },
    }),
  ]),
  defineCard('Macius', [
    // (#3043) The cost is his own card to the discard pile ("Place this personnel in your discard pile"), so the take
    // runs with him there: he is a [Maq] personnel, and the text does not forbid taking him back. "Whenever you take a
    // card from your discard pile, you must reveal that card to all players" (Glossary › discarding, p. 17): the take's
    // record names it.
    ordered({
      text: 'Place this personnel in your discard pile to take a [Maq] personnel or {For the Cause} from your discard pile into hand.',
      cost: [{ kind: 'discard', of: { kind: 'thisCard' } }],
      steps: [
        fromDiscardToHand(1, '[Maq] personnel or {For the Cause}', [
          { types: ['personnel'], icons: ['[maq]'] },
          { titles: ['for the cause'] },
        ]),
      ],
    }),
  ]),
  defineCard('Borum Selfless Hero', [
    // (#3043) The exchange puts him in the discard pile and the picked personnel in his place, "any effects that were
    // about to happen to the original card are transferred to the replacement" (Glossary › exchange, p. 17). Then he
    // leaves the game from the discard pile. With no such personnel there, the rest still happens: "you must perform as
    // much as you can and ignore the rest" (Glossary › actions › Effects, p. 15).
    ordered({
      text: 'Exchange this personnel with a [Baj] Leadership personnel in your discard pile, then remove this personnel from the game.',
      cost: [],
      steps: [
        exchangeThisWithDiscard('a [Baj] Leadership personnel', [
          { types: ['personnel'], affiliations: ['bajoran'], skills: ['leadership'] },
        ]),
        removeThisFromGame(),
      ],
    }),
  ]),
  defineCard('Beta Cassius Treat Plague Ship', [
    // (#2822) Mandatory: one personnel with Medical at the mission, stopped ones too, in an away team or a crew. "Place"
    // is no kill. With none there the clause has no effect (Glossary › actions › Effects, p. 15), so nothing opens.
    onThisCompleted(
      "When you complete this mission, place one of your Medical personnel here in their owner's discard pile.",
      [fromCompletedMissionToDiscard(1, 'one of your Medical personnel', MEDICAL_PERSONNEL, { exactly: true })],
      { where: completedWithHere(MEDICAL_PERSONNEL) },
    ),
  ]),
];
