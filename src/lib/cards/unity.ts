// The card definitions of Unity, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { headquartersSlots } from '../playPlaces/headquarters';
import { str } from '../playPlaces/words';
import { keywordEvent } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { downloadSteps, playDownload, titled } from '../playModels/rows';
import { ordered, resolvedAs, whenPlayed } from './effectAbilities';
import { MINUS } from '../costModels/titles/common';
import { byPersonnel, withRows } from '../costModels/rows';
import { commandedPersonnel, minusPerCommanded } from '../costModels/titles/commanded';
import { costAction, costRule } from './costAbilities';
import { events, inPlay, missionAt, missions, personnel, type TableView, type ViewCard } from '../tableView';
import { forEachChosen } from '../costModels/titles/opponentCost';
import { idsAtDestination } from '../costModels/titles/tableUse';
import { keywordEventRule } from '../costModels/titles/missionRule';
import { mayCostModel } from '../costModels/titles/mayCost';
import { ALWAYS, modifier, selfGain, borgSkillLoss, keywordChange, immuneToDilemmas } from './modifierAbilities';
import { attributes, rowAt } from '../modifiers/builders';
import { commanded, hasAffiliation, hasKeyword, isPersonnel } from '../modifiers/words';
import { presentWithSource, preventAboutTo, stoppableFacingDilemma, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import {
  beneathMission,
  chooseOne,
  destroyEvent,
  download,
  fromDiscardIntoDeck,
  missionsCounted,
  shuffle,
  type PerMissionTest,
} from '../effectSteps';
import { atThatMission, coverUserPasses } from '../triggers/titles/completion';

const HEADQUARTERS_MISSION: PerMissionTest = { headquarters: true };

// "While you command a [Bor] non-Dissident personnel, this personnel loses all of her skills and her next ability.": the
// next ability holds only while the player commands no [Bor] personnel without Dissident, stopped or not: "When your card
// is stopped, you do not "lose command" of that card." (Glossary › stopped, p. 19)
const nextAbilityHolds = (view: TableView): boolean =>
  !personnel(view, { unstopped: false }).some((p) => hasAffiliation(p, 'borg') && !hasKeyword(p, 'dissident'));

// A downloaded card where the download put it: the hand, a pile, in play or beneath a mission.
const downloadedCard = (view: TableView, id: string | undefined): ViewCard | undefined =>
  [...view.hand, ...view.drawDeck, ...view.discard, ...inPlay(view), ...view.missions.flatMap((m) => m.underMission)].find(
    (c) => c.id === id,
  );

export const Unity: CardDefinition[] = [
  // (#2190) The end of the turn's clause is mandatory: the event goes beneath the player's mission titled Ferenginar, and
  // with none it stays. The play requirement is not modelled.
  defineCard('Oo-mox', [
    modifier(
      'Each of your [Fer] personnel is attributes +1.',
      ALWAYS,
      rowAt(
        'core',
        'any',
        attributes(({ view, target }) => (isPersonnel(target) && hasAffiliation(target, 'ferengi') && commanded(view, target) ? 1 : 0)),
      ),
    ),
    triggered(
      { turn: 'end' },
      triggerRow('At the end of your turn, place this event beneath your Ferenginar.', 'core', { kind: 'turnEnding' }, [
        beneathMission('Ferenginar'),
      ]),
    ),
  ]),
  defineCard('Riese System Resolve Trade Dispute', [
    keywordEvent('Riese System', 'When you play a Commodity event, if this mission is complete, that event is cost -1.'),
    costAction(
      'When you play a Commodity event, if this mission is complete, that event is cost -1.',
      keywordEventRule('Riese System Resolve Trade Dispute', 'Riese System', 'commodity'),
    ),
  ]),
  defineCard('Olarra Chariot of Light', [
    {
      clause: 'When you are about to play a Hologram at your headquarters mission, you may play him or her aboard this ship instead.',
      is: 'continuous',
      opens: { when: 'play.declared' },
      model: {
        concern: 'place',
        row: { aboard: (card, table) => /hologram/.test(str(card.species)) && headquartersSlots(table, card).length > 0 },
      },
    },
  ]),
  defineCard('Five of Twelve Axum', [
    whenPlayed('When you play this personnel, you may download a Dissident.', playDownload('a Dissident', { keywords: ['dissident'] })),
    borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills and his next ability.', true),
  ]),
  defineCard('Jadzia Dax Tongo Player', [
    whenPlayed(
      'When you play this personnel, you may download {Tongo: Confront}.',
      playDownload('Tongo: Confront', titled('Tongo: Confront')),
    ),
  ]),
  defineCard("Subek'somac Alpha Attack Ship", [
    costAction(
      "When you play this ship, for each Alpha Jem'Hadar you command, this ship is cost -1.",
      withRows(
        { title: "Subek'somac Alpha Attack Ship", label: "Subek'somac", family: 'ownCost' },
        minusPerCommanded(commandedPersonnel({ keyword: 'alpha', species: "jem'hadar" }), "Alpha Jem'Hadar"),
      ),
    ),
  ]),
  defineCard('Uhura Experienced Technician', [
    costAction('You may play this personnel at cost -2 to ignore her next ability.', mayCostModel(-2, 'Ignore her next ability')),
    // (#2848) "and/or": two downloads, each its own "may". A Skip ends the effect, so the first is `andOr`: the player who
    // wants only the [TOS] Commander takes no interrupt. A Commander keyword reads "Commander: <ship>", read by its head.
    whenPlayed('When you play this personnel, you may download an interrupt and/or a [TOS] Commander.', {
      steps: [
        { ...download(1, 'an interrupt', [{ types: ['interrupt'] }]), andOr: true },
        shuffle(),
        ...downloadSteps(1, 'a [TOS] Commander', [{ types: ['personnel'], icons: ['[tos]'], keywords: ['commander'] }]),
      ],
      text: 'You may download an interrupt and/or a [TOS] Commander.',
      ignoredByCostChoice: true,
    }),
  ]),
  defineCard('Tacking Into the Wind', [
    costRule('This event is cost -2 for each completed mission the opponent on your left commands.', {
      family: 'ownCost',
      playCost: forEachChosen(2, 5, 'Completed missions of the opponent', `${MINUS}2 for each completed mission the opponent commands`),
    }),
    // "Choose one: download a ship; destroy an event; or shuffle up to ten cards that are personnel or ships from your
    // discard pile into your deck. Remove this event from the game." (#2530) The player picks the option as the event
    // resolves (#2018). A download goes to the hand and shuffles the rest of the deck (Play and Draw Cards › Download,
    // p. 9: "place it in your hand, and shuffle the remaining cards in your deck"). The take into the deck lets the
    // player pick 0 to ten personnel or ships. "Remove this event from the game" needs no step: `removesItselfFromGame`
    // reads it from the game text (#1730).
    resolvedAs(
      'Choose one: download a ship; destroy an event; or shuffle up to ten cards that are personnel or ships from your discard pile into your deck. Remove this event from the game.',
      [
        chooseOne(
          { text: 'download a ship', steps: [download(1, 'a ship', [{ types: ['ship'] }]), shuffle()] },
          { text: 'destroy an event', steps: [destroyEvent()] },
          {
            text: 'shuffle up to ten cards that are personnel or ships from your discard pile into your deck',
            steps: [fromDiscardIntoDeck(10, 'personnel or ships', [{ types: ['personnel'] }, { types: ['ship'] }]), shuffle()],
          },
        ),
      ],
    ),
  ]),
  defineCard('Anthwara Leader of the Tribal Council', [
    // "When you are about to play an event on a mission, if you command {For the Cause}, you may play that
    // event at cost -1 (or cost -2 if it is being played on a Region: Demilitarized Zone mission)." An event
    // placed on a mission card, while For the Cause is among the events the player commands.
    costAction(
      'When you are about to play an event on a mission, if you command {For the Cause}, you may play that event at cost -1 (or cost -2 if it is being played on a Region: Demilitarized Zone mission).',
      withRows(
        { title: 'Anthwara Leader of the Tribal Council', label: 'Anthwara', family: 'personnelRule' },
        byPersonnel(({ play, source }) => {
          if (play.type !== 'event' || play.onMissionIndex === undefined) return null;
          if (events(source, { where: (e) => e.title === 'For the Cause' }).length === 0) return null;
          const dmz = (missionAt(source, play.onMissionIndex)?.regions ?? []).includes('demilitarized zone');
          return dmz
            ? { cost: play.printed - 2, reason: 'event on a Demilitarized Zone mission, you command For the Cause' }
            : { cost: play.printed - 1, reason: 'event on a mission, you command For the Cause' };
        }),
      ),
    ),
  ]),
  defineCard('Guinan Battleship Bartender', [
    costAction('When you play an [AU][TNG] card at this mission, you may stop this personnel to make that card cost -2.', {
      label: 'Guinan',
      family: 'standingRule',
      usesForPlay: (play, facts) =>
        (play.icons ?? []).includes('[au]') && (play.icons ?? []).includes('[tng]')
          ? idsAtDestination('Guinan Battleship Bartender', play, facts).map((id) => ({ id, amount: 2, effect: 'stop' as const }))
          : [],
    }),
  ]),
  defineCard("B'Elanna Torres Mostly Assimilated", [
    borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of her skills and her next ability.', true),
  ]),
  defineCard('Eight of Eleven Laura', [
    borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of her skills and her next ability.', true),
    // Her next ability (#2850), a prevent of the table, offered on a dilemma's pending kill of an unstopped Dissident
    // (the keyword) present with her (`presentWithSource`), she too, at a [DQ] mission, the event's, for that one
    // personnel (`preventsOne`). "Discard a card from hand and stop that personnel" is the cost: the discard, then the
    // stop of that personnel (`instead: 'stop'` with `insteadIsCost`, as Borg Nanoprobes'); one who cannot be stopped
    // cannot pay it (Glossary › actions › Effects, p. 15). It is lost with her skills while the player commands a [Bor]
    // personnel without Dissident, stopped or not: "When your card is stopped, you do not "lose command" of that card."
    // (Glossary › stopped, p. 19)
    preventAboutTo(
      'When your Dissident present is about to be killed by a dilemma at a [DQ] mission, you may discard a card from hand and stop that personnel to prevent that.',
      'table',
      ['kill'],
      (event, { view, source }) =>
        view.missions[event.missionIndex]?.quadrant === 'd' &&
        nextAbilityHolds(view) &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasKeyword(p, 'dissident') && presentWithSource(view, source, p.id) && stoppableFacingDilemma(view, p.id);
        }),
      [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      { preventsOne: true, instead: 'stop', insteadIsCost: true },
    ),
  ]),
  defineCard('Kathryn Janeway Mostly Assimilated', [
    borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of her skills and her next ability.', true),
    // Her next ability (#2949), lost as Eight of Eleven's is (`nextAbilityHolds`). Step 1.b of the attempt, "your
    // personnel begin a mission attempt" (Glossary › attempting missions, p. 16): offered while she is among the
    // attempting personnel at a [DQ] mission. The discard is the cost, what comes before "to" (Glossary › actions,
    // p. 15); the skill is the player's pick of any, until the end of the attempt (`Attempt.timed`).
    triggered(
      { when: 'attempt.begins' },
      triggerRow(
        'When this personnel begins a mission attempt at a [DQ] mission, you may discard a card from hand to make her gain a skill of your choice until the end of the mission attempt.',
        'table',
        {
          kind: 'attemptStarted',
          where: (event, { view, source }) =>
            !!source &&
            event.personnel.includes(source.id) &&
            view.missions[event.missionIndex]?.quadrant === 'd' &&
            nextAbilityHolds(view),
        },
        [
          {
            kind: 'modify',
            of: { kind: 'thisCard' },
            changes: {},
            gainsSkillOf: { kind: 'anySkill' },
            until: 'attempt',
            text: 'gain a skill of your choice until the end of the mission attempt',
          },
        ],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
      ),
    ),
  ]),
  defineCard('Seven of Nine Annika', [
    borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of her skills and her next ability.', true),
    selfGain('While this personnel is attempting a [DQ] mission, she and each Dissident personnel present are attributes +1.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      mission: { quadrant: 'd' },
      nextAbility: true,
    }),
  ]),
  defineCard('Six of Ten Korok', [
    // (#2824) His "next ability" is the protection below, which the loss takes with the skills.
    borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills and his next ability.', true),
    immuneToDilemmas('While this personnel is facing a dilemma that does not require a skill at a [DQ] mission, he cannot be killed.', {
      kill: true,
      nextAbility: true,
      when: { requiresNoSkill: true, mission: { quadrant: 'd' } },
    }),
  ]),
  // "Each {Drone} you own": the bot reads the personnel the player commands (#1363), and the condition holds with one
  // mission at least, each a [DQ] mission, the headquarters too.
  defineCard('Sphere 117 Renegade Borg Sphere', [
    keywordChange('While each of your missions is a [DQ] mission, each {Drone} you own gains Dissident and loses Drone.', {
      who: { keyword: 'drone' },
      gain: ['dissident'],
      lose: ['drone'],
      eachMission: { quadrant: 'd' },
    }),
  ]),
  defineCard('Tuvok Mostly Assimilated', [
    borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills and his next ability.', true),
    selfGain('While this personnel is facing a dilemma at a [DQ] mission, he gains Law, Leadership, Officer and Security.', {
      span: 'facingDilemma',
      skills: ['Law', 'Leadership', 'Officer', 'Security'],
      mission: { quadrant: 'd' },
      nextAbility: true,
    }),
  ]),
  // (#2283) A Hologram among the cover's users (`cover: 'any'`), at this mission.
  defineCard("Nuu'Bari Space Liberate Photonic Servants", [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When your Hologram uses a skill to complete this mission, you may download a Hologram or a Holoprogram.',
        'mission',
        {
          kind: 'missionCompleted',
          cover: 'any',
          where: (event, context) => atThatMission(event, context) && coverUserPasses([{ species: ['hologram'] }])(event, context),
        },
        [download(1, 'a Hologram or a Holoprogram', [{ species: ['hologram'] }, { keywords: ['holoprogram'] }]), shuffle()],
        { may: true },
      ),
    ),
  ]),
  // (#2863) The player's half; an opponent's download is not reachable on a solo table (#2242). Mandatory, so it runs with
  // no "may"; a hand with fewer cards is discarded whole: "you must perform as much as you can" (Glossary › actions ›
  // Effects, p. 15). The downloaded card is in the hand by then, so it may be the one discarded. One effect's download of
  // several cards to one place is one download here. A search of the draw deck by hand is no download the log records.
  defineCard('Rhomboid Dronegar Sector Evade Samaritan Snare', [
    triggered(
      { when: 'cards.downloaded' },
      triggerRow(
        'When a player download an event or interrupt, they must discard a card from hand for each [H] mission they command.',
        'mission',
        {
          kind: 'downloaded',
          where: (event, { view }) =>
            missionsCounted(view, HEADQUARTERS_MISSION) > 0 &&
            event.cards.some((c) => ['event', 'interrupt'].includes(downloadedCard(view, c.id)?.type ?? '')),
        },
        [{ kind: 'discard', of: { kind: 'fromHand', count: 0, perMission: { each: 1, test: HEADQUARTERS_MISSION } } }],
      ),
    ),
  ]),
  defineCard('Markus Forbes Extraction Specialist', [
    // (#3055, 18c-2 of #2836) Offered only while he is at a non-headquarters mission, in an away team or aboard a ship
    // there (`offeredWhile`). The cost discards three [SF] cards or two MACO personnel from hand (`fromHandChoice`). "A
    // captive you command" is a personnel in the player's brig, as Ambitious Intellect's (#2637) and Nog Drill
    // Instructor's (#3042): the table reads every card there as the player's captive, though "You do not command a
    // personnel in your brig" (Other Important Rules › Brig and Captives, p. 14). The player picks it, and it joins his
    // away team or crew (`presentWithThis`). With no captive, the place has no effect (Glossary › actions › Effects, p. 15).
    ordered({
      text: 'If this personnel is at a non-headquarters mission, discard three [SF] cards (or two MACO personnel) from hand to place a captive you command present with this personnel.',
      cost: [
        {
          kind: 'discard',
          of: {
            kind: 'fromHandChoice',
            options: [
              { count: 3, test: [{ affiliations: ['starfleet'] }], text: 'three [SF] cards' },
              { count: 2, test: [{ types: ['personnel'], keywords: ['maco'] }], text: 'two MACO personnel' },
            ],
          },
        },
      ],
      offeredWhile: {
        holds: (r, at) => at?.missionIndex !== undefined && missions(r, { index: at.missionIndex, headquarters: false }).length > 0,
        text: () => 'this personnel is at a non-headquarters mission',
      },
      steps: [
        {
          kind: 'place',
          of: { kind: 'pickedFromSource', source: { kind: 'brig' }, upTo: 1, test: [{ types: ['personnel'] }], testText: 'a captive' },
          to: { kind: 'presentWithThis' },
        },
      ],
    }),
  ]),
];
