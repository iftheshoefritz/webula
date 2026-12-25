// The card definitions of In, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt } from '../modifiers/builders';
import { counted } from '../modifiers/model';
import { commands, missions as viewMissions, scoreAtLeast } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { triggered, usedInAttempt } from './actionAbilities';
import { hasAffiliation } from '../modifiers/words';
import { triggerRow } from '../triggers/model';
import { replacePickRow } from '../triggers/titles/reveal';
import { limitPerDilemma } from '../useLimit';
import { modifier, WHILE } from './modifierAbilities';
import { downloadSteps, playDownload, titled } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
import { removeDilemmaFromGame, removeSourceFromGame } from '../effectSteps';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { costAction } from './costAbilities';
import { ownWhen, withRows } from '../costModels/rows';
import { preventAboutTo, presentWithEquipment, stoppableFacingDilemma } from '../triggers/titles/aboutTo';

// Jack Crusher Beloved Father's swap (#2917): a picked [Fed] personnel present, for himself.
const JACK_CRUSHER_REPLACES = replacePickRow({ replaced: (p) => hasAffiliation(p, 'federation'), replacement: 'thisCard' });

const TIMICIN = 'When a mission attempt involving this personnel ends, if you have more than 60 points, remove him from the game.';
const MORE_THAN_60 = scoreAtLeast(61, { text: 'you have more than 60 points' });

export const In: CardDefinition[] = [
  defineCard('Fontaine Enigmatic Rebel', [
    whenPlayed('When you play this personnel, you may download up to two non-Artifact Hand Weapons.', {
      steps: downloadSteps(2, 'non-Artifact Hand Weapons', [{ keywords: ['hand weapon'], notKeywords: ['artifact'] }]),
      text: 'You may download up to two non-Artifact Hand Weapons.',
    }),
  ]),
  defineCard('Naomi Wildman Obliging Assistant', [
    // A personnel's ability to another personnel present (#2788): one offer per unstopped [Voy] personnel of her group,
    // herself too. One use for each dilemma, counted on the faced dilemma.
    usedInAttempt({
      text: 'While your [Voy] personnel present is facing a dilemma, you may discard a [Voy] card from hand to have that personnel gain one level of every skill he or she already has until the end of that dilemma. You may do this only once each dilemma.',
      label: 'Every skill +1',
      window: 'facingDilemma',
      who: [{ types: ['personnel'], icons: ['[voy]'] }],
      limit: limitPerDilemma(1),
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ icons: ['[voy]'] }], text: 'a [Voy] card' } }],
      steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'everySkillItHas' }, until: 'dilemma' }],
    }),
  ]),
  defineCard('Pi Off Course', [
    // A solo table has no opponent ship.
    modifier(
      'While an opponent does not command a ship at a Region: Neutral Zone mission, for each Region: Neutral Zone mission you command, this ship is Range +1 (limit +3).',
      WHILE,
      rowAt('self', 'self', {
        range: counted(
          ({ view }) =>
            viewMissions(view).filter((m) =>
              String(m.card?.row?.keywords ?? '')
                .toLowerCase()
                .includes('region: neutral zone'),
            ).length,
          1,
          3,
        ),
      }),
    ),
  ]),
  defineCard('Dulmer Temporal Investigator', [
    whenPlayed('When you play this personnel, you may download {Lucsly}.', playDownload('Lucsly', titled('Lucsly'))),
  ]),
  defineCard('Lucsly Temporal Investigator', [
    whenPlayed('When you play this personnel, you may download {Dulmer}.', playDownload('Dulmer', titled('Dulmer'))),
  ]),
  defineCard('Borg Nanoprobes', [
    // "Order - Destroy this equipment to choose a dilemma with no cards on it in your core or on your mission and remove
    // it from the game." (#2013) "Your mission" is any mission of the player's, not only the one where the equipment
    // stands: the Glossary defines "this mission" by location (p. 19), and the text says "your".
    ordered({
      text: 'Destroy this equipment to choose a dilemma with no cards on it in your core or on your mission and remove it from the game.',
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [removeDilemmaFromGame()],
    }),
    // "When you play this equipment, if you command a Borg personnel, it is cost -2." The table checks it.
    costAction(
      'When you play this equipment, if you command a Borg personnel, it is cost -2.',
      withRows({ title: 'Borg Nanoprobes', family: 'ownCost' }, ownWhen(commands(commandedPersonnel({ species: 'borg' }), 'a Borg'), 2)),
    ),
    // A prevent of the table (#2458), offered on a dilemma's pending take of command (Space Seed's) of a personnel
    // present with this equipment (`presentWithEquipment`), for one of them (`preventsOne`): "a personnel … that
    // personnel". Its use destroys it and stops that personnel, who stays where he is, commanded by the player: "When
    // your card is stopped, you do not "lose command" of that card." (Glossary › stopped, p. 19) The stop is part of the
    // cost, so it rides on `instead: 'stop'`, the path that stops exactly the prevented personnel, and `insteadIsCost`
    // logs it among the costs. A personnel who cannot be stopped cannot pay it: "If you meet all the requirements and pay
    // all the costs for taking an action, you may take that action" (Glossary › actions › Effects, p. 15). The bot
    // takes command of the others of the action; a second Nanoprobes present may prevent one more.
    preventAboutTo(
      'When you are about to lose command of a personnel present, you may destroy this equipment and stop that personnel to prevent that.',
      'table',
      ['takeCommand'],
      (event, { view, source }) => event.cards.some((c) => presentWithEquipment(view, source, c.id) && stoppableFacingDilemma(view, c.id)),
      [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      { preventsOne: true, instead: 'stop', insteadIsCost: true },
    ),
  ]),
  defineCard("I'm a Doctor, Not a Bricklayer", [
    // Only the first clause (#2598), an interrupt of the hand, a "While" one with no limit: two levels of Geology
    // (Play and Draw Cards › Skills, p. 9: "If a personnel gains a skill he or she already has, it increases his or her
    // level of that skill"), until the end of that dilemma. Its Order's "Unless you choose to stop your Medical personnel
    // and Officer personnel, remove this interrupt from the game" is a choice between a stop and a removal of the played
    // interrupt from the discard pile, which the engine does not have: it stays unmodelled.
    usedInAttempt({
      text: 'While your [TOS] Medical personnel is facing a dilemma, he or she gains 2 Geology until the end of that dilemma.',
      label: 'Gain 2 Geology',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ icons: ['[tos]'], skills: ['medical'] }],
      steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'namedSkill', skill: 'Geology', level: 2 }, until: 'dilemma' }],
    }),
  ]),
  defineCard('Jack Crusher Beloved Father', [
    // Taken on the revealed dilemma's own button, before its first action (`replacePickOptionsOf`, #2917): he takes the
    // place of a picked [Fed] personnel of his away team or crew, while he is unpicked and unstopped, and "any effects
    // that were about to happen to the original card are transferred to the replacement" (Glossary › replace, p. 19).
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        'When your [Fed] personnel present is randomly selected by a dilemma, you may replace him or her with this personnel.',
        'table',
        { kind: 'dilemmaRevealed', where: JACK_CRUSHER_REPLACES.where },
        JACK_CRUSHER_REPLACES.steps,
        { may: true },
      ),
    ),
  ]),
  // (#2943) "When a mission attempt … ends": its fail (5.c) or its completion (5.a, Glossary › attempting missions, p. 16),
  // one row each, as Indomitable's. "Involving this personnel": he is among the event's involved personnel. "More than
  // 60 points": 61 or more, read when the end is offered. "Remove him": the trigger's own card (`removeSourceFromGame`).
  defineCard('Timicin Irresolute Scientist', [
    triggered(
      { when: 'attempt.failed' },
      triggerRow(
        TIMICIN,
        'table',
        { kind: 'attemptFailed', where: (event, { source }) => event.involved.some((c) => c.id === source?.id) },
        [removeSourceFromGame()],
        { condition: MORE_THAN_60 },
      ),
    ),
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        TIMICIN,
        'table',
        { kind: 'missionCompleted', where: (event, { source }) => !!source && event.involved.includes(source.id) },
        [removeSourceFromGame()],
        { condition: MORE_THAN_60 },
      ),
    ),
  ]),
  defineCard('Rinnak Pire', [
    // (#3091) Read by `rowAboard`, which names the ship he is aboard in his keywords, so each card that asks for the ship's
    // Commander finds him: the keyword establishes "a corresponding relationship between the personnel and ship" (Glossary ›
    // Commander, p. 16). A stopped one's text cannot be used (Glossary › stopped, p. 20), so he is none then.
    modifier(
      'This personnel is the corresponding Commander of your non-unique [Baj] ship that he is aboard.',
      WHILE,
      rowAt('self', 'self', { commandsShipAboard: { nonUnique: true, affiliation: 'bajoran' } }),
    ),
  ]),
];
