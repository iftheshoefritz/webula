// The card definitions of TM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import {
  chooseOne,
  download,
  downloadTakes,
  exchangeHandWithDiscard,
  exchangePresentForSameCost,
  exchangePresentWithAnotherMission,
  nameCard,
  removeRevealedDilemmasFromGame,
  revealCards,
  shuffle,
  shuffleDilemmaPile,
  unrevealedToStackBottom,
  unstop,
  type DownloadTest,
} from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { onThisCompleted } from '../triggers/titles/completion';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import { hasTrait, rowAt, slotOf, subtractWhen, toPlay } from '../modifiers/builders';
import { commands, commandsCardTitled, missionAt, type Condition } from '../tableView';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { ONCE_EACH_TURN } from '../useLimit';
import {
  presentWithEquipment,
  presentWithSource,
  preventAboutTo,
  stoppableFacingDilemma,
  unstoppedPersonnel,
} from '../triggers/titles/aboutTo';
import { hasWord } from '../modifiers/words';
import { COMPLETED, COST_RELATED, missionAbility, standingCost, WHILE_COST } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, ALWAYS, modifier, PLAYED, selfGain, immuneToDilemmas } from './modifierAbilities';
import { discardACard, downloadSteps, playDownload, tableCondition } from '../playModels/rows';
import { boughtByCost, ordered, whenPlayed } from './effectAbilities';
import { costAction, costRule } from './costAbilities';
import { costFactsSource } from '../costModels/factsSource';
import { firstAndroid, hasKeyword, isAndroid, isCompleted, isPersonnelPlay, missionRuleModel } from '../costModels/titles/missionRule';
import { commandingTitledAt } from '../costModels/titles/namedGroup';
import { mayCostModel } from '../costModels/titles/mayCost';
import { withRows } from '../costModels/rows';
import { headquartersRule, noOtherHeadquartersRule } from './placeAbilities';

const ORDER = 'Lose 5 points to unstop up to four of your Genetically Enhanced personnel. You may do this only once each turn.';

const POPULATION_9_BILLION = 'Population 9 Billion - All Borg';

// Cryptic Revelation's play requirement (#2619): three unstopped [Baj] personnel.
const CRYPTIC_REVELATION_REQUIREMENT: Condition = commands(commandedPersonnel({ affiliation: 'bajoran' }), '[Baj] personnel', {
  min: 3,
  text: 'you must command three [Baj] personnel',
});

// Ling Herculean Adjutant's "your [NA] Genetically Enhanced personnel".
const NA_GENETICALLY_ENHANCED: DownloadTest[] = [
  { types: ['personnel'], affiliations: ['non-aligned'], keywords: ['genetically enhanced'] },
];

// "While you command {To Rule in Hell}" (Ling Herculean Adjutant, #2824), an event.
const TO_RULE_IN_HELL = commandsCardTitled('to rule in hell');

export const TM: CardDefinition[] = [
  defineCard('Orb of the Emissary', [
    // (#2976) A "While … facing a dilemma" row of the equipment (`table`, in an away team or a crew), offered at the
    // moments of the facing while one of the unstopped personnel facing the dilemma is present with it: "If a card is on
    // a planet, it is present with any other personnel and equipment on the same planet. If a card is aboard a ship, it
    // is present with any other personnel and equipment aboard the same ship." (Other Important Rules › Present, p. 13)
    // The download takes a card with the keyword Prophet into the hand and shuffles the deck, once each turn. The SS
    // printing shares the title, and the row.
    triggered(
      { while: 'personnelFacing', during: 'facingDilemma' },
      triggerRow(
        'While your personnel present is facing a dilemma, you may download a Prophet card. You may do this only once each turn.',
        'table',
        {
          kind: 'facingDilemma',
          where: (event, { view, source }) => event.personnel.some((c) => presentWithEquipment(view, source, c.id)),
        },
        [download(1, 'a Prophet card', [{ keywords: ['prophet'] }]), shuffle()],
        { may: true, limit: ONCE_EACH_TURN },
      ),
    ),
  ]),
  defineCard('Kasidy Yates Resolute Bride', [
    // A copy of one skill of a [Baj] personnel of the discard pile, read on its printed card.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may discard a Prophet card from hand to make her gain a skill on a [Baj] personnel in your discard pile until the end of that mission attempt.',
      label: 'Gain a skill of a [Baj] personnel',
      window: 'facingDilemma',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ keywords: ['prophet'] }], text: 'a Prophet card' } }],
      steps: [
        {
          kind: 'gain',
          target: 'self',
          of: {
            kind: 'copy',
            from: [
              {
                of: {
                  kind: 'discardPile',
                  test: [{ types: ['personnel'], affiliations: ['bajoran'] }],
                  text: 'a [Baj] personnel in your discard pile',
                },
                take: { one: 'skill' },
              },
            ],
          },
          until: 'attempt',
        },
      ],
    }),
  ]),
  defineCard("Deanna Troi Par'Mach'kai", [
    // A personnel's ability to another personnel present (#2788): one offer per unstopped [AU][TNG] personnel of her
    // group who costs 3 or more, herself too (she costs 4). The cost destroys the player's Quantum Incursions, by title.
    usedInAttempt({
      text: 'While your [AU][TNG] personnel present who costs 3 or more is facing a dilemma, you may destroy your {Quantum Incursions} to have him or her gain a skill of your choice until the end of that dilemma.',
      label: 'Gain a skill',
      window: 'facingDilemma',
      who: [{ types: ['personnel'], allIcons: ['[au]', '[tng]'], costAtLeast: 3 }],
      cost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ titles: ['quantum incursions'] }], text: 'your {Quantum Incursions}' } }],
      steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [] }, until: 'dilemma' }],
    }),
  ]),
  defineCard('Harcourt Fenton Mudd Swindler, Conman, Liar, Rogue', [
    // "When you play this personnel, if you command three Androids, you may download a ship." (#2785)
    whenPlayed('When you play this personnel, if you command three Androids, you may download a ship.', {
      ...playDownload('a ship', { types: ['ship'] }),
      condition: tableCondition(
        commands({ of: 'personnel', unstopped: true, species: 'android' }, 'Androids', { min: 3, text: 'you command three Androids' }),
      ),
    }),
    // (#2824)
    immuneToDilemmas('While this personnel is present with an Android, he cannot be stopped by dilemmas that cost 2 or less.', {
      stop: true,
      when: { maxCost: 2, present: [{ anyOf: [{ traits: ['android'] }], count: 1 }] },
    }),
  ]),
  defineCard('Benjamin Sisko Corporeal Intercessor', [
    // Step 3.b of a bot attempt (#2186). A Prophet card is a card with the keyword Prophet. The dilemma moved to the
    // bottom of the stack is about to be revealed again once it is on top, and the per-dilemma limit stops a second
    // move of it, also with one card in the stack (the owner's answer on #2186).
    triggered(
      { when: 'dilemma.aboutToReveal' },
      triggerRow(
        'When a dilemma is about to be revealed, if this personnel is attempting a mission, you may stop him and discard a Prophet card from hand to place that dilemma on the bottom of the dilemma stack.',
        'self',
        { kind: 'aboutToRevealDilemma', self: true },
        [unrevealedToStackBottom()],
        {
          may: true,
          useCost: [
            { kind: 'stop', of: { kind: 'thisCard' } },
            { kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ keywords: ['prophet'] }], text: 'a Prophet card' } },
          ],
        },
      ),
    ),
  ]),
  defineCard("They're Still Coming Through!", [
    modifier(
      'To play this event, you must command {To Rule in Hell}.',
      PLAYED,
      toPlay(commandsCardTitled('To Rule in Hell', { text: 'you must command {To Rule in Hell}' })),
    ),
    // A core event sets the fewest personnel an attempt may begin with (#1917).
    modifier(
      'You cannot begin a mission attempt with fewer than six personnel.',
      ALWAYS,
      rowAt(
        'core',
        'attempting',
        { attempt: 'forbid' },
        { minAttempting: 6, words: 'you cannot begin a mission attempt with fewer than six personnel' },
      ),
    ),
    // Its order (#2020): "Order - Lose 5 points to unstop up to four of your Genetically Enhanced personnel. You may
    // do this only once each turn." Any away team or crew of the player.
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
          steps: [unstop(4, 'of your Genetically Enhanced personnel', [{ types: ['personnel'], keywords: ['genetically enhanced'] }])],
        },
      },
    },
    // Its guard of its own command (#2448), read by every take of command (`mayLoseCommandTo`): a cause owned by the
    // event's commander is refused. Only a bot dilemma takes command today, and it takes personnel, so the guard has
    // no source in a real game yet.
    modifier(
      'Cards you own cannot make you lose command of this event.',
      ALWAYS,
      rowAt(
        'core',
        'self',
        { loseCommand: 'forbid' },
        { refuses: 'owned', words: 'cards you own cannot make you lose command of this event' },
      ),
    ),
  ]),
  // "Order  Name a unique personnel you command (except a Hologram). While that personnel is present, their species
  // becomes Android. This effect lasts until this order is executed again." (#2024) The card data has no dash after
  // "Order". The order keeps the card title of the named personnel on Korby, shown on the card and in the log, and he
  // may name himself; the "While …" clause, the species change, is not enforced: it follows the kept affiliation of
  // #2025.
  defineCard('Roger Korby A Shadow of His Former Self', [
    {
      clause: 'Order  Name a unique personnel you command (except a Hologram).',
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: 'Name a unique personnel you command (except a Hologram).',
          cost: [],
          steps: [
            nameCard({
              kind: 'commandedPersonnel',
              test: [{ types: ['personnel'], unique: true }],
              notSpecies: ['hologram'],
              text: 'a unique personnel you command (except a Hologram)',
            }),
          ],
        },
      },
    },
  ]),
  defineCard('Saturn Continue Invasion', [
    missionAbility('Saturn', 'When you complete this mission, you may download {Population 9 Billion - All Borg}.', COMPLETED, {
      trigger: 'onComplete',
      completion: { kind: 'download', steps: [download(1, POPULATION_9_BILLION, [{ titles: [POPULATION_9_BILLION] }]), shuffle()] },
    }),
    standingCost('Saturn', 'When you play Population 9 Billion - All Borg, if this mission is complete, it is cost 1.', COST_RELATED),
    costAction(
      'When you play Population 9 Billion - All Borg, if this mission is complete, it is cost 1.',
      missionRuleModel('Saturn Continue Invasion', 'Saturn', (play, facts, slot) =>
        isCompleted(facts, slot) && play.title === 'Population 9 Billion - All Borg' ? { cost: 1, reason: 'mission completed' } : null,
      ),
    ),
  ]),
  defineCard('Exo III Seek Lost Scientist', [
    standingCost('Exo III', 'While this mission is complete, the first Android played each turn is cost 1.', WHILE_COST),
    costRule(
      'While this mission is complete, the first Android played each turn is cost 1.',
      missionRuleModel('Exo III Seek Lost Scientist', 'Exo III', (play, facts, slot) =>
        isCompleted(facts, slot) && isAndroid(play) && firstAndroid.holds(costFactsSource(facts))
          ? { cost: 1, reason: firstAndroid.text(costFactsSource(facts)) }
          : null,
      ),
      WHILE_COST,
    ),
  ]),
  defineCard('Cardassia Prime Bastion of Resistance', [
    // The headquarters' rule, read on either face as `hqPlayability.ts` read it before #2106. The card data names no
    // ships, so a [Car] ship is no longer played here.
    headquartersRule('You may play [Car] Dissidents, [NA] Dissidents at cost +1, and equipment at this mission.'),
    noOtherHeadquartersRule('You cannot command another headquarters mission.'),
    standingCost('Cardassia Prime', 'You may play [Car] Dissidents, [NA] Dissidents at cost +1, and equipment at this mission.', ALWAYS),
    // Its back face: "You may play [Car] Dissidents, [NA] Dissidents at cost +1, and equipment at this
    // mission." A [Car] or [NA] Dissident personnel played at this mission while it is flipped is cost +1.
    costRule(
      'You may play [Car] Dissidents, [NA] Dissidents at cost +1, and equipment at this mission.',
      missionRuleModel('Cardassia Prime Bastion of Resistance', 'Cardassia Prime', (play, facts, slot) =>
        missionAt(costFactsSource(facts), slot)?.flipped &&
        play.missionIndex === slot &&
        isPersonnelPlay(play) &&
        hasKeyword(play, 'dissident') &&
        ['cardassian', 'non-aligned'].includes(play.affiliation ?? '')
          ? { cost: play.printed + 1, reason: 'Dissident played at Cardassia Prime' }
          : null,
      ),
    ),
  ]),
  defineCard('Borven', [whenPlayed('When you play this personnel, discard a card from hand.', discardACard())]),
  defineCard('Rekelen', [whenPlayed('When you play this personnel, discard a card from hand.', discardACard())]),
  // Joachim (#2026): in a bot game only, on the bot's dilemma pile. The card data's text has no dash after "Order",
  // as Korby's. Composed of the verbs (#2308): reveal the top of the dilemma pile, remove those revealed this way that
  // have a copy beneath a planet mission, and shuffle the pile; one stage, one record and one undo. A copy beneath any of
  // the player's planet missions counts, completed or not; a removed card goes to the discard pile flagged
  // `removedFromGame` (Glossary › remove from the game, p. 19).
  defineCard('Joachim Sensible Challenger', [
    ordered(
      {
        text: "Lose 5 points to reveal cards from the top of an opponent's dilemma pile equal to the number of your completed planet missions. Remove each revealed dilemma that has a copy beneath your planet mission from the game. That opponent shuffles their dilemma pile.",
        cost: [{ kind: 'score', points: -5 }],
        steps: [
          revealCards({ kind: 'dilemmaPileTop', count: { kind: 'completedMissions', missionType: 'planet' } }),
          removeRevealedDilemmasFromGame('planet'),
          shuffleDilemmaPile(),
        ],
        needsOpponentDilemmaPile: true,
      },
      "Order  Lose 5 points to reveal cards from the top of an opponent's dilemma pile equal to the number of your completed planet missions. Remove each revealed dilemma that has a copy beneath your planet mission from the game. That opponent shuffles their dilemma pile.",
    ),
  ]),
  defineCard('James T. Kirk Dubious Duplicate', [
    costAction('You may play this personnel at cost +3 to download two cards.', mayCostModel(3, 'Download two cards')),
    boughtByCost('Those cards must be Android, non-Artifact equipment, Infiltration, or Punishment cards.', {
      steps: downloadSteps(2, 'up to two Android, non-Artifact equipment, Infiltration, or Punishment cards', [
        { species: ['android'] },
        { types: ['equipment'], notKeywords: ['artifact'] },
        { keywords: ['infiltration'] },
        { keywords: ['punishment'] },
      ]),
      text: 'You may download two Android, non-Artifact equipment, Infiltration, or Punishment cards.',
    }),
  ]),
  defineCard('Pavel A. Chekov Hapless Puppet', [
    costRule(
      'While you command {Khan Noonien Singh}, you may play this personnel at cost 1 at {Ceti Alpha V}.',
      withRows(
        { title: 'Pavel A. Chekov Hapless Puppet', label: 'Pavel A. Chekov', family: 'ownCost' },
        commandingTitledAt('Khan Noonien Singh', 'Ceti Alpha V', () => 1),
      ),
      WHILE_COST,
    ),
  ]),
  defineCard('Bronok', [
    selfGain('While this personnel is attempting a mission worth 30 or fewer points, he is attributes +1.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      mission: { maxPoints: 30 },
    }),
  ]),
  defineCard('Rousing Reminiscence', [
    // An event of the core (#2524, part 3 of #2435), a "When … is facing a dilemma" response at `dilemma.action`, the
    // other mode of Overrun's change. "Requires an opponent to choose any number of your personnel": a choice of the bot
    // the faced dilemma has still to make, `botChoice` or `botChooses` (He Wasn't Nice's naming pick too), offered while
    // its pool holds three Dissidents, which the cost reveals. The use makes that choice a random selection (Glossary ›
    // selections, p. 19: "When a card is to be chosen by random selection, shuffle together all eligible cards …"), keyed
    // to the dilemma until it ends; the bot's play takes it as a select with its own roll (`botChoiceIsRandom`). "You
    // may do this only once each turn", and once each dilemma as a "When" response is (Glossary › actions, p. 15).
    usedInAttempt({
      text: 'When a dilemma your Dissident with 2 Leadership is facing requires an opponent to choose any number of your personnel, you may reveal three Dissidents among the eligible personnel to make the selection random instead. You may do this only once each turn.',
      label: "Opponent's choice is random",
      window: 'facingDilemma',
      source: 'core',
      limit: ONCE_EACH_TURN,
      steps: [
        {
          kind: 'changeSelection',
          to: 'botChoiceIsRandom',
          facedBy: { keyword: 'Dissident', skill: 'Leadership', level: 2 },
          reveal: { count: 3, keyword: 'Dissident' },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('Cryptic Revelation', [
    // "To play this interrupt, you must command three [Baj] personnel. Order - Examine the top three cards of your deck.
    // Take one card into hand, place one card on the bottom of your deck, and remove one card from the game." (#2619)
    modifier('To play this interrupt, you must command three [Baj] personnel.', PLAYED, toPlay(CRYPTIC_REVELATION_REQUIREMENT)),
    // The player takes one, then assigns the other two in one pick, one to the bottom and one out of the game, in the
    // card's order (`restEach`): with two cards the second goes to the bottom, with one it is taken. "you must perform as
    // much as you can and ignore the rest" (Glossary › actions › Effects, p. 15).
    ordered({
      text: 'Examine the top three cards of your deck. Take one card into hand, place one card on the bottom of your deck, and remove one card from the game.',
      cost: [],
      condition: { kind: 'table', ...CRYPTIC_REVELATION_REQUIREMENT },
      steps: [
        {
          kind: 'examine',
          count: 3,
          take: { kind: 'fixed', count: 1 },
          mustTake: true,
          rest: 'bottomOrdered',
          restEach: ['bottom', 'removed'],
        },
      ],
    }),
  ]),
  defineCard('Odo Stalwart Ally', [
    // A prevent of the table (#2846, part 5a-1 of #2764), offered on a pending stop by a dilemma of a printed cost of 6
    // or more (`dilemmaCost` of the event) of at least one unstopped Dissident (the keyword, `hasTrait`) present with
    // him (`presentWithSource`). "Any number … prevent that" is the stop of those Dissidents alone (`preventsEach`):
    // the others of the action are still stopped. The cost discards a card with the keyword Decay ("Decay: 3." counts,
    // `downloadTakes`). "In the case of dilemmas, "prevent" response actions can be taken before or after any action of
    // the dilemma." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When any number of your Dissidents present are about to be stopped by a dilemma that costs 6 or more, you may discard a Decay card from hand to prevent that.',
      'table',
      ['stop'],
      (event, { view, source }) =>
        (event.dilemmaCost ?? 0) >= 6 &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && presentWithSource(view, source, p.id) && hasTrait(p, 'dissident');
        }),
      [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ keywords: ['decay'] }], text: 'a Decay card' } }],
      { preventsEach: true },
    ),
  ]),
  defineCard('Jean-Luc Picard Defense Counsel', [
    // A prevent of the table (#2851), offered on a dilemma's pending kill or capture, the `brig` op ("take personnel
    // belonging to an opponent and place them in your brig", Other Important Rules › Brig and Captives, p. 13), of an
    // unstopped Android (the species) present with him (`presentWithSource`), for that one personnel (`preventsOne`).
    // The cost stops him; while he cannot be stopped, it cannot be paid (Glossary › actions › Effects, p. 15).
    preventAboutTo(
      'When a dilemma is about to capture or kill your Android present, you may stop this personnel to prevent that.',
      'table',
      ['kill', 'brig'],
      (event, { view, source }) =>
        stoppableFacingDilemma(view, source?.id) &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && p.id !== source?.id && hasWord(p.row?.species, 'android') && presentWithSource(view, source, p.id);
        }),
      [{ kind: 'stop', of: { kind: 'thisCard' } }],
      { preventsOne: true },
    ),
  ]),
  defineCard('Ling Herculean Adjutant', [
    modifier(
      'While you command {To Rule in Hell}, this personnel cannot be killed by dilemmas.',
      { while: TO_RULE_IN_HELL },
      rowAt('self', 'self', { byDilemmas: { kill: true } }, { condition: TO_RULE_IN_HELL }),
    ),
    // A prevent of the table (#2851), offered on a dilemma's pending kill or capture (the `brig` op, Other Important
    // Rules › Brig and Captives, p. 13) of an unstopped [NA] Genetically Enhanced personnel present with her
    // (`presentWithSource`), not her own, for that one personnel (`preventsOne`). The cost stops her; while she cannot be
    // stopped, it cannot be paid (Glossary › actions › Effects, p. 15).
    preventAboutTo(
      'When your [NA] Genetically Enhanced personnel present is about to be captured or killed, you may stop this personnel to prevent that.',
      'table',
      ['kill', 'brig'],
      (event, { view, source }) =>
        stoppableFacingDilemma(view, source?.id) &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return (
            !!p && p.id !== source?.id && downloadTakes({ test: NA_GENETICALLY_ENHANCED }, p.row) && presentWithSource(view, source, p.id)
          );
        }),
      [{ kind: 'stop', of: { kind: 'thisCard' } }],
      { preventsOne: true },
    ),
  ]),
  defineCard('Ilia Probing Simulacrum', [
    // (#2872) "Shuffle two personnel from your discard pile into your deck": the take of exactly two the player picks,
    // or each one when the discard pile holds fewer ("perform as much of the effect as you can", Glossary › actions ›
    // Effects, p. 15), then the shuffle. Skip takes none and shuffles nothing.
    whenPlayed(
      'When you play this personnel, if you command three [Pa] Androids, you may shuffle two personnel from your discard pile into your deck.',
      {
        steps: [
          {
            kind: 'take',
            of: {
              kind: 'pickedFromSource',
              source: { kind: 'discardPile' },
              upTo: 2,
              exactly: true,
              test: [{ types: ['personnel'] }],
              testText: 'personnel',
            },
            to: { kind: 'drawDeck' },
            may: true,
          },
          shuffle(),
        ],
        condition: tableCondition(
          commands({ of: 'personnel', unstopped: true, icon: '[pa]', species: 'android' }, '[Pa] Androids', {
            min: 3,
            text: 'you command three [Pa] Androids',
          }),
        ),
        text: 'You may shuffle two personnel from your discard pile into your deck.',
      },
    ),
  ]),
  defineCard('Alice 471', [
    // A mandatory response of the table to a dilemma's pending stop of herself (#2865, batch 4c-2 of #2763), while she is
    // unstopped, not a prevent: revealed Androids save her from the kill, and the stop then happens. "Some response
    // actions are mandatory. These are written without the word "may"" (Glossary › actions › Response actions, p. 15):
    // the "may" is the choice between the two clauses, one option each (`OptionCost`), so with fewer than three Androids
    // in the hand only the kill is offered.
    triggered(
      { when: 'dilemma.action' },
      triggerRow(
        'When this personnel is about to be stopped by a dilemma, you may reveal three Androids from hand. If you do not, kill this personnel.',
        'table',
        {
          kind: 'aboutTo',
          byDilemma: true,
          self: true,
          where: (event, { view, source }) => event.op === 'stop' && !!unstoppedPersonnel(view, source?.id),
        },
        [
          chooseOne(
            {
              text: 'reveal three Androids from hand',
              cost: [
                {
                  kind: 'reveal',
                  of: { kind: 'fromHand', count: 3, test: [{ types: ['personnel'], species: ['android'] }], text: 'three Androids' },
                },
              ],
              steps: [],
            },
            { text: 'kill this personnel', cost: [{ kind: 'kill', of: { kind: 'thisCard' } }], steps: [] },
          ),
        ],
      ),
    ),
  ]),
  defineCard('Akorem Laan Misguided Mystic', [
    // A "When … facing a dilemma" self row (#2921, 6d-2 of #2809), offered at the moments of the facing as Mardel
    // Overseer's is (Execute Orders › Facing Dilemmas, p. 11). The discard of a Prophet card is the cost, what comes
    // before "to" (Glossary › actions, p. 15). The verb exchange (Glossary › exchange, p. 17): one offer per [Baj]
    // personnel present, himself too, the player's pick of a [Baj] personnel at another mission; [Baj] is the
    // affiliation (#2739). The incoming one joins the attempt, and what the faced dilemma was about to do to the
    // original is transferred to it.
    usedInAttempt({
      text: 'When this personnel is facing a dilemma, you may discard a Prophet card from hand to exchange one of your [Baj] personnel present with your [Baj] personnel at another mission. You may do this only once each turn.',
      label: 'Exchange a [Baj] personnel',
      window: 'facingDilemma',
      limit: ONCE_EACH_TURN,
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ keywords: ['prophet'] }], text: 'a Prophet card' } }],
      steps: [exchangePresentWithAnotherMission('bajoran')],
    }),
  ]),
  defineCard('Alyssa Ogawa Chief Medical Officer', [
    // (#2980) Worf First Officer's exchange, from the discard pile, of [AU] and [TNG] personnel, both icons: the original
    // goes to the discard pile (Glossary › exchange, p. 17). The pick of the incoming one is made before the cost is
    // paid, so it is a personnel of the discard pile before the discard, never one of the two cards of the cost.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may discard two cards from hand to exchange your [AU][TNG] personnel present with an [AU][TNG] personnel who has the same cost from your discard pile.',
      label: 'Exchange an [AU][TNG] personnel',
      window: 'facingDilemma',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 2, text: 'two cards' } }],
      steps: [exchangePresentForSameCost('discardPile', ['[au]', '[tng]'], 'an [AU][TNG] personnel')],
    }),
  ]),
  defineCard('U.S.S. Enterprise Superior Starship', [
    // (#2957) The mission it leaves is a planet mission the player completed: every slot of the table is the player's.
    // The move reads the table before the ship moves, so `from` is where it stands.
    modifier(
      'When this ship is about to move from your completed planet mission, subtract 2 from the Range required.',
      ABOUT_TO_MOVE,
      rowAt(
        'moveShip',
        'move',
        subtractWhen((m) => {
          const slot = slotOf(m, m.from);
          return !!slot?.completed && slot.type === 'p';
        }, 2),
      ),
    ),
  ]),
  defineCard('Kravin', [
    // (#2969, 10a-2 of #2842) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
    // attempting missions, 3.h, p. 17). The cost is the discard of any card from hand, what comes before "to" (Glossary ›
    // actions, p. 15). The change lasts "until the end of that dilemma", the end of the row's window.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may discard a card from hand to make him attributes +1 until the end of that dilemma. You may do this only once each turn.',
      label: 'Attributes +1',
      window: 'facingDilemma',
      limit: ONCE_EACH_TURN,
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(1) }],
    }),
  ]),
  defineCard('Ke Hovath The Sirah', [
    // (#3043) An exchange of two picks: the Orb goes from the hand to the discard pile, the personnel from the discard
    // pile into the hand (Glossary › exchange, p. 17). "Whenever you take a card from your discard pile, you must reveal
    // that card to all players" (Glossary › discarding, p. 17): the exchange's record names it.
    ordered({
      text: 'Exchange an Orb from hand with a [Baj] personnel in your discard pile. You may do this only once each turn.',
      cost: [],
      limit: ONCE_EACH_TURN,
      steps: [
        exchangeHandWithDiscard('an Orb', [{ keywords: ['orb'] }], 'a [Baj] personnel', [
          { types: ['personnel'], affiliations: ['bajoran'] },
        ]),
      ],
    }),
  ]),
  defineCard('The Celestial Temple Seek Prophetic Guidance', [
    // (#2822) Two cards of different card titles: "Two cards represent the same thing if they have the same card title"
    // (Other Important Rules › Uniqueness, p. 13).
    onThisCompleted(
      'When you complete this mission, you may download two different cards. Those cards must be Orb or Prophet cards.',
      [
        {
          ...download(2, 'two different Orb or Prophet cards', [{ keywords: ['orb'] }, { keywords: ['prophet'] }]),
          pick: { differentTitles: true },
        },
        shuffle(),
      ],
      { may: true },
    ),
  ]),
  defineCard('Andro', [
    // (#3052) Both steps before "to" are the cost, paid in their order: the whole two cards or not at all, "You cannot play
    // these cards unless you pay all of their costs" (Play and Draw Cards › Paying Costs, p. 8). "Present" reads the away
    // team or crew he was in when his cost took him out of play, which the payment records (`leftPresent`). [AU] and [TNG]
    // are icons, both needed.
    ordered(
      {
        text: "Discard the top two cards of your deck and place this personnel on top of his owner's deck to unstop up to two of your stopped [AU][TNG] personnel present who each has a cost of 3 or more.",
        cost: [
          { kind: 'discard', of: { kind: 'drawDeckTop', count: 2 } },
          { kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckTop' } },
        ],
        steps: [
          unstop(
            2,
            'of your stopped [AU][TNG] personnel present who each has a cost of 3 or more',
            [{ types: ['personnel'], allIcons: ['[au]', '[tng]'], costAtLeast: 3 }],
            { present: true },
          ),
        ],
      },
      "Order  Discard the top two cards of your deck and place this personnel on top of his owner's deck to unstop up to two of your stopped [AU][TNG] personnel present who each has a cost of 3 or more.",
    ),
  ]),
];
