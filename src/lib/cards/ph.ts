// The card definitions of Ph, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import {
  beginCombat,
  beginEngagement,
  cannotBeginCombatThisTurn,
  changeDraw,
  changeSpend,
  discardFromHand,
  download,
  draw,
  drawPerMission,
  endAttemptReturningStack,
  exchangePersonnelFromHand,
  fromDiscardIntoDeck,
  shuffle,
  unstop,
} from '../effectSteps';
import {
  attributes,
  completedCount,
  incompleteNonHeadquarters,
  rowAt,
  shipAttributes,
  strengthInCombat,
  vidiian,
  when,
  otherEnd,
  quadrantOf,
} from '../modifiers/builders';
import { each } from '../modifiers/model';
import { hasAffiliation, isPersonnel } from '../modifiers/words';
import { titleMatches } from '../playPlaces/words';
import { ATTEMPT_BEGINS, missionAbility, scoreOnComplete, standingCost, WHILE_COST } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, ALWAYS, modifier, mustCommand, WHILE, selfGain } from './modifierAbilities';
import { ordered, resolvedAs, whenPlayed } from './effectAbilities';
import { playDownload, tableCondition, titled } from '../playModels/rows';
import { ONCE_EACH_TURN, limitPerDilemma } from '../useLimit';
import { cardTitleOf } from '../cardTitle';
import { costFactsSource } from '../costModels/factsSource';
import { costRule } from './costAbilities';
import { completedMissions, count, personnel } from '../tableView';
import { firstVidiianPersonnel, isVidiianPersonnel, minusFor, missionRuleModel } from '../costModels/titles/missionRule';
import { missionsShareSkill } from '../costModels/titles/counterLimit';
import { noOtherHeadquartersRule, printedHeadquartersRule } from './placeAbilities';
import { triggered, usedInAttempt } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { wonAtThisMission, wonInvolvingThis } from '../triggers/titles/combat';
import { presentWithSource, preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';

// Organ Harvesting's and Culling Raid's part of "If you win" done by hand (#2654).
const TO_YOUR_BRIG_BY_HAND =
  "randomly select an opponent's personnel involved, then one additional personnel for each of the loser's completed missions, to be placed in your brig";

const COMMANDS_COMPLETED = tableCondition(completedMissions({ text: 'you command a completed mission' }));

const VIDIIAN_SHIP = 'This ship is Range -1 and Weapons +1 for each completed mission you command.';

export const Ph: CardDefinition[] = [
  // #2785: "A completed mission" counts the player's completed mission slots.
  defineCard('Hophalin', [
    // "When you play this personnel, if you command a completed mission, you may download a Maneuver or Pursuit card."
    whenPlayed('When you play this personnel, if you command a completed mission, you may download a Maneuver or Pursuit card.', {
      ...playDownload('a Maneuver or Pursuit card', { keywords: ['maneuver', 'pursuit'] }),
      condition: COMMANDS_COMPLETED,
    }),
  ]),
  defineCard('Nadirum Grim Reaper', [
    // "When you play this personnel, if you command a completed mission, you may download an Assault or Maneuver event."
    whenPlayed('When you play this personnel, if you command a completed mission, you may download an Assault or Maneuver event.', {
      ...playDownload('an Assault or Maneuver event', { types: ['event'], keywords: ['assault', 'maneuver'] }),
      condition: COMMANDS_COMPLETED,
    }),
  ]),
  defineCard('Dereth Justifying the Means', [
    // "When you play this personnel, if you do not command a completed mission, you may download {Motura}."
    whenPlayed('When you play this personnel, if you do not command a completed mission, you may download {Motura}.', {
      ...playDownload('Motura', titled('Motura')),
      condition: tableCondition(completedMissions({ min: 0, max: 0, text: 'you do not command a completed mission' })),
    }),
  ]),
  defineCard('Barzan Wormhole Preliminary Incursion', [
    modifier(
      'When a ship is about to move between this mission and a non-[AQ] mission, do not add 2 to the span total of those missions.',
      ABOUT_TO_MOVE,
      rowAt('moveMission', 'move', { quadrantWaiver: (m) => quadrantOf(otherEnd(m)) !== 'a' }),
    ),
  ]),
  defineCard('Bridon', [
    // Bridon, [Vid], is +1 himself.
    modifier(
      'While you do not command a completed mission, each of your [Vid] personnel present is attributes +1.',
      WHILE,
      rowAt(
        'group',
        'group',
        attributes(when(({ view, target }) => isPersonnel(target) && hasAffiliation(target, 'vidiian') && completedCount(view) === 0, 1)),
      ),
    ),
  ]),
  defineCard('Drenol', [
    modifier(
      'This personnel is Cunning +1 and Strength +1 for each incomplete non-headquarters mission you command.',
      ALWAYS,
      rowAt(
        'self',
        'self',
        each(['cunning', 'strength'], ({ view }) => incompleteNonHeadquarters(view)),
      ),
    ),
  ]),
  defineCard('Motura Eminent Sculptor', [
    // (#2837) "Every skill he already has" is read as his printed six, one more level of each: a skill another card gives
    // him is not doubled.
    selfGain('While you do not command a completed mission, this personnel gains one level of every skill he already has.', {
      span: 'attemptingMission',
      skills: ['Anthropology', 'Archaeology', 'Diplomacy', 'Honor', 'Law', 'Science'],
      table: { count: 'completedMissions', max: 0 },
    }),
    selfGain('While you command fewer than two completed missions, this personnel is attributes +1.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      table: { count: 'completedMissions', max: 1 },
    }),
  ]),
  defineCard('Nirata', [
    // Read as Drenol.
    modifier(
      'This personnel is Integrity +1 and Cunning +1 for each incomplete non-headquarters mission you command.',
      ALWAYS,
      rowAt(
        'self',
        'self',
        each(['integrity', 'cunning'], ({ view }) => incompleteNonHeadquarters(view)),
      ),
    ),
  ]),
  defineCard('Vidiian Cruiser', [modifier(VIDIIAN_SHIP, ALWAYS, rowAt('self', 'self', vidiian))]),
  defineCard('Vidiian Interceptor', [modifier(VIDIIAN_SHIP, ALWAYS, rowAt('self', 'self', vidiian))]),
  defineCard('Redemption Medical Vessel', [
    // The clause on an opponent's cards is not modelled.
    modifier(
      'When this ship is about to move between two missions, those missions are considered to be in the same quadrant and cards an opponent owns cannot increase their span total.',
      ABOUT_TO_MOVE,
      rowAt('moveShip', 'move', { quadrantWaiver: () => true }),
    ),
  ]),
  defineCard('Face Off', [
    mustCommand('event', 3, '[Vid]'),
    // (#2557) "your captive" is a personnel in the player's brig (Other Important Rules › Brig and Captives, p. 13). The
    // +1 goes to each [Vid] personnel the player commands at the use, each change keyed to its card, so one played later
    // gets none. It lasts until `nextTurn`, the start of the player's next turn on this table. The opponent's "-1" is
    // not modelled: the table holds no opponent's personnel in play.
    ordered({
      text: "Kill your captive to make each of your [Vid] personnel attributes +1 and each opponent's personnel attributes -1 until the start of your next turn. You may do this only once each turn.",
      cost: [{ kind: 'kill', of: { kind: 'captive' } }],
      limit: ONCE_EACH_TURN,
      steps: [
        {
          kind: 'modify',
          of: { kind: 'commandedPersonnel', test: [{ types: ['personnel'], affiliations: ['vidiian'] }] },
          changes: { integrity: 1, cunning: 1, strength: 1 },
          text: 'make each of your [Vid] personnel attributes +1 until the start of your next turn',
        },
      ],
    }),
  ]),
  // #2022: the cost places two cards of the hand on the bottom of the draw deck in the order picked; the download
  // takes one card for each of the player's mission slots marked completed, none with no mission completed. The card
  // data writes the keywords "Capture." and "Punishment.".
  defineCard('Sulan Chief Surgeon', [
    {
      clause:
        'Order - Place two cards from hand on the bottom of your deck to download a Capture or Punishment card for each completed mission you command.',
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: 'Place two cards from hand on the bottom of your deck to download a Capture or Punishment card for each completed mission you command.',
          cost: [{ kind: 'place', of: { kind: 'fromHand', count: 2, text: 'two cards' }, to: { kind: 'drawDeckBottom' } }],
          steps: [
            download({ kind: 'perMission', each: 1, test: { completed: true } }, 'a Capture or Punishment card', [
              { keywords: ['capture', 'punishment'] },
            ]),
            shuffle(),
          ],
        },
      },
    },
  ]),
  defineCard('Ilari Oust Warlord', [
    scoreOnComplete(
      'Ilari',
      'When you complete this mission, if each of your personnel here is of the same affiliation, score 5 points.',
      { kind: 'hereOneAffiliation' },
      5,
    ),
  ]),
  defineCard('Class 9 Nebula Bypass Disputed Region', [
    missionAbility(
      'Class 9 Nebula',
      'When you begin a mission attempt here, if all of your personnel involved are of the same affiliation, subtract one from the number of dilemmas your opponent may draw and one from the total cost they may spend on dilemmas.',
      ATTEMPT_BEGINS,
      {
        trigger: 'onAttemptStart',
        condition: { kind: 'attempting', query: { oneAffiliation: true } },
        change: { steps: [changeDraw(-1), changeSpend(-1)] },
      },
    ),
  ]),
  defineCard('Vidiia Locus of Infection', [
    printedHeadquartersRule('You may play [Vid] cards, [NA] cards, and equipment at this mission.'),
    noOtherHeadquartersRule('You cannot command another headquarters mission or {Terrasphere 8}.'),
    standingCost(
      'Vidiia',
      'While you command fewer than seven personnel, the first [Vid] personnel you play each turn is cost -2.',
      WHILE_COST,
    ),
    // "While you command fewer than seven personnel, the first [Vid] personnel you play each turn is cost -2."
    // (#1750) The count is the unstopped personnel of every away team and crew before the play, never the
    // brig (`CostFacts.commanded`).
    costRule(
      'While you command fewer than seven personnel, the first [Vid] personnel you play each turn is cost -2.',
      missionRuleModel('Vidiia Locus of Infection', 'Vidiia', (play, facts) => {
        const source = costFactsSource(facts);
        const n = count(source, { of: 'personnel', unstopped: true });
        return isVidiianPersonnel(play) && n < 7 && firstVidiianPersonnel.holds(source)
          ? minusFor(play, 2, `${firstVidiianPersonnel.text(source)}, ${n} personnel commanded`)
          : null;
      }),
      WHILE_COST,
    ),
  ]),
  defineCard('Danara Pel Loving Life', [
    // (#3091) The [NA] is kept on her (`keptAffiliation`) only when this text plays her, never at a headquarters mission,
    // which plays her by its own rule (`playedBecomesOf`).
    {
      clause: 'You may play this personnel aboard the same ship or on the same planet where you command The Doctor. (She becomes [NA].)',
      is: 'continuous',
      opens: { play: true },
      model: {
        concern: 'place',
        row: {
          places: (_card, table, add) =>
            table.slots.forEach((s, i) => {
              if (s.awayTeam.some((c) => titleMatches(c, 'the doctor'))) add.slot(i);
              for (const ship of s.ships) if (ship.crew.some((c) => titleMatches(c, 'the doctor'))) add.crew(ship.id);
            }),
          becomes: 'non-aligned',
        },
      },
    },
  ]),
  defineCard('Downfallen Civilization', [
    // "To play this event, you must command a Medical Vidiian. Discard a card from hand to draw two cards (or
    // draw three cards if you do not command a completed mission). Destroy this event."
    resolvedAs(
      'To play this event, you must command a Medical Vidiian. Discard a card from hand to draw two cards (or draw three cards if you do not command a completed mission). Destroy this event.',
      [discardFromHand(1), draw(2, { withoutCompleted: 3 })],
      // The discard picked in the hand arc, on the prompt (#2463).
      { prompt: 'inPlace' },
    ),
  ]),
  defineCard('Vidiian Grappling Claw', [
    // Only the Damage clause: the core row on an opponent's ships and the move at the end of their turn are not modelled.
    modifier('Damage - This ship is attributes -2.', ALWAYS, rowAt('placedOnShip', 'itsShip', shipAttributes(-2))),
  ]),
  defineCard('Vidiian Harvester', [
    // (#2978) An equipment's ability (#2788, source `group`), as Vulcan Tricorder's: offered from the Harvester in the
    // attempting away team or crew, one offer per [Vid] personnel there, "personnel present" (Other Important Rules ›
    // Present, p. 13). The discard is the cost, a non-personnel card as Reconfigure spells it. "A skill on your captive"
    // is one skill of a personnel of the brig, read on its printed card (`captive`, Other Important Rules › Brig and
    // Captives, p. 13); with no captive, only Exobiology and Transporters are offered.
    // (#3066) The [Vid] personnel of its group that a combat in progress involves.
    modifier(
      'While in combat, each of your [Vid] personnel present is Strength +1.',
      WHILE,
      strengthInCombat((p) => hasAffiliation(p, 'vidiian')),
    ),
    usedInAttempt({
      text: 'While facing a dilemma, you may discard a non-personnel card from hand to give one of your [Vid] personnel present Exobiology, Transporters, or a skill on your captive until the end of that dilemma.',
      label: 'Gain Exobiology, Transporters or a skill of your captive',
      window: 'facingDilemma',
      source: 'group',
      who: [{ types: ['personnel'], affiliations: ['vidiian'] }],
      cost: [
        {
          kind: 'discard',
          of: { kind: 'fromHand', count: 1, test: [{ types: ['ship', 'equipment', 'event', 'interrupt'] }], text: 'a non-personnel card' },
        },
      ],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'oneOf',
            of: [
              { kind: 'namedSkill', skill: 'Exobiology' },
              { kind: 'namedSkill', skill: 'Transporters' },
              { kind: 'copy', from: [{ of: { kind: 'captive', text: 'your captive' }, take: { one: 'skill' } }] },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('Vidiian Organ Bank', [
    resolvedAs(
      'To play this event, you must command three [Vid] personnel. Exchange a [Vid] personnel in hand with a [Vid] personnel you command and own. Destroy this event. While you command two completed missions, this card gains Recall: 1. <i>(While this event is in your discard pile, you may play it from your discard pile at cost +1, then remove it from the game.)</i>',
      [exchangePersonnelFromHand({ affiliation: 'vidiian' })],
      // The hand side on the prompt (#2463); the table side then in the carousel, or the panel with the carousel off (#2464).
      { prompt: 'inPlace' },
    ),
    costRule(
      'While you command two completed missions, this card gains Recall: 1. <i>(While this event is in your discard pile, you may play it from your discard pile at cost +1, then remove it from the game.)</i>',
      {
        // "While you command two completed missions, this event gains Recall: 1."
        family: 'ownCost',
        recall: (facts) => ((facts.missions ?? []).filter((m) => m.completed).length >= 2 ? 1 : null),
      },
      WHILE_COST,
    ),
  ]),
  defineCard('Ledos Preserve Isolated Culture', [
    // Ledos (#1755): "At the start of your first turn, if you command fewer than two headquarters missions and
    // none of your missions require the same skill, spend an additional 5 counters that turn." Decided once,
    // at the Draw 7 tap, and kept on the opening hand's log entry.
    costRule(
      'At the start of your first turn, if you command fewer than two headquarters missions and none of your missions require the same skill, spend an additional 5 counters that turn.',
      {
        label: 'Ledos',
        family: 'limit',
        firstTurnGrant: (facts) => {
          const missions = (facts.missions ?? []).filter((m) => m.name);
          if (!missions.some((m) => cardTitleOf(m.name) === 'Ledos Preserve Isolated Culture')) return null;
          if (missions.filter((m) => m.type === 'h').length >= 2) return null;
          if (missionsShareSkill(missions)) return null;
          return { amount: 5, reason: 'fewer than two headquarters, and no two missions require the same skill' };
        },
      },
    ),
  ]),
  defineCard('Honatta', [
    // An interrupt of the hand (#2398), a "While" one, so its offers stand at the same moments of the facing. Two gains,
    // picked in turn: all skills of a [Vid] Medical personnel present, as the table reads them; then, only while the
    // player commands no completed mission, a skill of the player's choice. Both last until the end of the attempt.
    usedInAttempt({
      text: 'While your non-Medical [Vid] personnel is facing a dilemma, he or she gains all skills on one of your [Vid] Medical personnel present and, if you do not command a completed mission, gains a skill of your choice. These effects last until the end of the mission attempt.',
      label: 'Gain skills',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ affiliations: ['vidiian'], notSkills: ['medical'] }],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [
              {
                of: {
                  kind: 'present',
                  test: [{ affiliations: ['vidiian'], skills: ['medical'] }],
                  text: 'a [Vid] Medical personnel present',
                },
                take: { all: ['skills'] },
              },
            ],
          },
          until: 'attempt',
        },
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: { kind: 'skill', exclude: [] },
          until: 'attempt',
          condition: completedMissions({ min: 0, max: 0, text: 'you do not command a completed mission' }),
        },
      ],
    }),
  ]),
  // Organ Harvesting and Culling Raid (#2654): the verb begin combat (Other Important Rules › Combat, pp. 13–14) and an
  // engagement (› Engagements, p. 14), as Brutal Struggle's and BaH!'s. Organ Harvesting needs a group with at least three
  // unstopped [Vid] personnel ("involving three of your [Vid] personnel") at a mission that is no headquarters; Culling
  // Raid a staffed [Vid] ship there. "If you win, randomly select an opponent's personnel involved … to be placed in your
  // brig": the opponent's personnel and completed missions are not on the table (#2242), and nothing places an
  // opponent's card in the player's brig (#1758), so on a win the log and the panel tell the player to do it by hand.
  // Every involved personnel, and the ship, are then stopped.
  defineCard('Organ Harvesting', [
    // "Plays in your core."
    ordered({
      text: `Destroy this event to begin combat involving three of your [Vid] personnel. If you win, ${TO_YOUR_BRIG_BY_HAND}.`,
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [
        beginCombat('three of your [Vid] personnel', [{ types: ['personnel'], affiliations: ['vidiian'] }], [], {
          count: 3,
          byHand: TO_YOUR_BRIG_BY_HAND,
        }),
      ],
    }),
  ]),
  // The text has no "Plays in your core", so the table resolves it on play; "All others stay in play until something
  // else destroys them" (Types of Cards › Event, p. 5), so the player moves it to the core (Resolved → Core), where its
  // order is offered, as The Killers Are Here's.
  defineCard('Culling Raid', [
    ordered({
      text: `Destroy this event to begin an engagement involving your [Vid] ship. If you win, ${TO_YOUR_BRIG_BY_HAND}.`,
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [beginEngagement('[Vid] ship', [{ types: ['ship'], affiliations: ['vidiian'] }], [], { byHand: TO_YOUR_BRIG_BY_HAND })],
    }),
  ]),
  defineCard('Drapanas Outbreak Historian', [
    // (#2875) The discard belongs to the "may": a Skip of the draw skips the discard too (`stagesOf`), as Nel Apgar's place.
    // Both counts read the missions when their stage runs; with none completed the discard takes no card. A hand with
    // fewer cards is discarded whole: "you must perform as much as you can" (Glossary › actions › Effects, p. 15).
    whenPlayed(
      'When you play this personnel, you may draw a card for each incomplete non-headquarters mission you command, then discard two cards from hand for each completed mission you command.',
      {
        steps: [
          { ...drawPerMission({ nonHeadquarters: true, completed: false }), may: true },
          { kind: 'discard', of: { kind: 'fromHand', count: 0, perCompletedMission: 2 } },
        ],
        text: 'You may draw a card for each incomplete non-headquarters mission you command, then discard two cards from hand for each completed mission you command.',
      },
    ),
  ]),
  defineCard('Telari', [
    // A prevent of the table (#2869, part 5b-2 of #2764), offered on a dilemma's pending stop of an unstopped [Vid]
    // personnel present with him, himself among them (`presentWithSource`), for the one the use names (`preventsOne`); once
    // each turn (`ONCE_EACH_TURN`). It has no cost: "If you do" is the effect after the prevent, a step that loses 5
    // points for each completed mission of the player's (`perCompletedMission`), none with no mission completed. "You
    // cannot use the game text … of any of your personnel … that are stopped." (Glossary › stopped, p. 20) "In the case
    // of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma." (Glossary ›
    // actions › Response actions, p. 15)
    preventAboutTo(
      'When your [Vid] personnel present is about to be stopped by a dilemma, you may prevent that. If you do, lose 5 points for each completed mission you command. You may do this only once each turn.',
      'table',
      ['stop'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && presentWithSource(view, source, p.id) && hasAffiliation(p, 'vidiian');
        }),
      [],
      { preventsOne: true, limit: ONCE_EACH_TURN, steps: [{ kind: 'score', points: -5, perCompletedMission: true }] },
    ),
  ]),
  defineCard('Dereth Determined Honatta', [
    // (#2919, part 2 of #2808) "When a card is to be chosen by random selection, shuffle together all eligible cards …"
    // (Glossary › selections, p. 19): offered while this personnel faces the dilemma, so is among its eligible personnel,
    // before the dilemma's first action as Shrouded in Light's (7. Execute Orders › Facing Dilemmas, p. 11). The use leaves
    // the chosen [Vid] personnel present, himself too, out of random selections until the end of this turn (`excludeChosen`
    // with `until: 'turn'`): of each dilemma faced this turn, not only this one. Then it loses 5 points for each completed
    // mission (`perCompletedMission`), none with no mission completed. Each use excludes a personnel not excluded yet.
    // Not modelled: a selection that this personnel is not eligible for, and a random selection outside a dilemma's own
    // text.
    usedInAttempt({
      text: 'When this personnel is facing a dilemma, if he is an eligible target for a random selection, you may exclude a [Vid] personnel present from random selections until the end of this turn, then lose 5 points for each mission you have completed.',
      label: 'Exclude from random selections',
      window: 'facingDilemma',
      who: [{ types: ['personnel'], affiliations: ['vidiian'] }],
      steps: [
        { kind: 'changeSelection', to: 'excludeChosen', until: 'turn' },
        { kind: 'score', points: -5, perCompletedMission: true },
      ],
    }),
  ]),
  defineCard('Sinaren', [
    // (#2919, part 2 of #2808) "When this personnel is facing a dilemma" opens at the moments of the facing (7. Execute
    // Orders › Facing Dilemmas, p. 11). A dilemma's requirements are its bold runs (Glossary › dilemmas, p. 17), and "You
    // meet an attribute requirement by totaling all your personnel remaining in the attempt" (Execute Orders › Checking
    // Mission Requirements, p. 12): each Integrity, Cunning and Strength requirement of the faced dilemma is 2 less until
    // that dilemma ends, offered while its requirements total one. "If you do": then it loses 5 points for each completed
    // mission (`perCompletedMission`), none with no mission completed. Once each dilemma.
    usedInAttempt({
      text: 'When this personnel is facing a dilemma, you may reduce each attribute requirement of that dilemma by 2. If you do, lose 5 points for each completed mission you command. You may do this only once each dilemma.',
      label: 'Attribute requirements -2',
      window: 'facingDilemma',
      limit: limitPerDilemma(1),
      steps: [
        { kind: 'modify', of: { kind: 'dilemmaRequirementAttributes', attributes: ['Integrity', 'Cunning', 'Strength'] }, amount: -2 },
        { kind: 'score', points: -5, perCompletedMission: true },
      ],
    }),
  ]),
  // (#2943) Any completion. The [Vid] personnel goes from the discard pile into the draw deck, which the step after
  // shuffles, as Elder T'Pol Displaced Survivor's. A game by hand holds only the player's own cards, so "their owner's
  // deck" is the player's.
  defineCard('Danara Pel Ethical Hematologist', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        "When a mission is completed, you may choose a [Vid] personnel in your discard pile to be shuffled into their owner's deck.",
        'table',
        { kind: 'missionCompleted' },
        [fromDiscardIntoDeck(1, '[Vid] personnel', [{ types: ['personnel'], affiliations: ['vidiian'] }]), shuffle()],
        { may: true },
      ),
    ),
  ]),
  defineCard('Kes Getting Back', [
    // (#2982) A "While … facing a dilemma" row of her own in play, offered at the moments of the facing (7. Execute
    // Orders › Facing Dilemmas, p. 11) while she faces the dilemma unstopped. The cost is what comes before "to"
    // (Glossary › actions, p. 15): the discard, and the stop of her and each unstopped personnel present. The attempt
    // ends before the check of the mission's requirements, so it does not fail (`EndAttemptStep`).
    triggered(
      { while: 'personnelFacing', during: 'facingDilemma' },
      triggerRow(
        "While this personnel is facing a dilemma, you may discard a card from hand and stop her and each personnel present to end your mission attempt. That dilemma and all remaining dilemmas in the dilemma stack are returned to their owner's dilemma pile.",
        'table',
        {
          kind: 'facingDilemma',
          where: (event, { view, source }) =>
            event.personnel.some((c) => c.id === source?.id) &&
            personnel(view, { unstopped: true, where: (p) => p.id === source?.id && p.missionIndex === event.missionIndex }).length > 0,
        },
        [endAttemptReturningStack()],
        {
          may: true,
          useCost: [
            { kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } },
            { kind: 'stop', of: { kind: 'thisAndPresent' } },
          ],
        },
      ),
    ),
  ]),
  defineCard('Solace Bio-Matter Collector', [
    // (#3061) A ship in play, at the result of a combat or an engagement at the mission of its ship row, involved or not:
    // "The player with the higher total is the winner. If the totals are tied, there is no winner." (Other Important Rules
    // › Combat and Engagements, p. 14.) One opener holds one timing event, so the clause is two abilities, as Ja'chuq's
    // is. Only the player begins combat on the solo table (#2242), so the player's win is the one modelled. The dilemma
    // the player picks beneath this mission goes face up to the bottom of the dilemma pile, the table's one pile: "Any
    // dilemma is returned face up to the bottom of its owner's dilemma pile" (Other Important Rules › Damage, p. 14).
    ...(['combat', 'engagement'] as const).map((what) =>
      triggered(
        { when: `${what}.result` },
        triggerRow(
          "When you win combat or an engagement at this mission, you may return a dilemma beneath this mission to its owner's dilemma pile.",
          'table',
          { kind: `${what}Result`, where: wonAtThisMission },
          [
            {
              kind: 'place',
              of: {
                kind: 'pickedFromSource',
                source: { kind: 'beneathYourMissions', here: true },
                upTo: 1,
                exactly: true,
                test: [{ types: ['dilemma'] }],
                testText: 'a dilemma',
              },
              to: { kind: 'dilemmaPileBottom' },
            },
          ],
          { may: true },
        ),
      ),
    ),
  ]),
  defineCard('Maleth', [
    // (#3070) A row at the result of a combat or an engagement he is involved in, one ability for each, as Solace
    // Bio-Matter Collector's. The offer opens after the end, "When combat ends, all your personnel who were involved are
    // stopped." (Other Important Rules › Combat, p. 14), so the unstop answers that stop: each involved personnel still in
    // play, and each involved ship of an engagement. "those ships" are the involved ones: "A portion of a ship's Range is
    // used each time you move it, and this Range is not restored until the end of your turn." (Execute Orders › Order –
    // Move a Ship, p. 10). A combat involves personnel alone, so it restores no Range. The ban on another begin is part of
    // the effect: a player who does not use it may begin another.
    ...(['combat', 'engagement'] as const).map((what) =>
      triggered(
        { when: `${what}.result` },
        triggerRow(
          'When you win combat or an engagement involving this personnel, you may unstop each of your personnel and ships involved and restore all Range those ships have used this turn. You cannot begin another combat or engagement this turn.',
          'table',
          { kind: `${what}Result`, where: wonInvolvingThis },
          [
            unstop(0, 'each of your personnel and ships involved', [{ types: ['personnel'] }, { types: ['ship'] }], {
              at: 'eventInvolved',
              each: true,
            }),
            { kind: 'restoreRange', of: { kind: 'eventInvolved' } },
            cannotBeginCombatThisTurn(),
          ],
          { may: true },
        ),
      ),
    ),
  ]),
];
