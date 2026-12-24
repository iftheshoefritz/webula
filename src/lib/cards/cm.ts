// The card definitions of CM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { changeSpend, shuffle } from '../effectSteps';
import { commandsNone } from '../tableView';
import { ABOUT_TO_DRAW_DILEMMAS, ATTEMPT_BEGINS, CHECKING_REQUIREMENTS, missionAbility, REVEALED } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier } from './modifierAbilities';
import { rowAt } from '../modifiers/builders';
import { counted } from '../modifiers/model';
import { costAction } from './costAbilities';
import { countOf, inRegion, ownModel } from '../costModels/titles/missionCount';

export const CM: CardDefinition[] = [
  // (#2928) "When you check if this mission's requirements can be met": step 5.b of an attempt here (Glossary › attempting
  // missions, p. 16: "b. \"(When/While) . . . checking . . . mission requirements\" triggers process and may be used until
  // the end of the mission attempt."). Read where the practice attempt builds the attempted mission's row
  // (`requirementAttributesReductionOf`), so the bot's search and the cover step read the reduced numbers after each `>`
  // during an attempt here, and none once it ends. A dual dilemma is one whose `dilemmatype` is D, the dilemmas beneath
  // this mission counted as they stand, so one overcome during the attempt counts by the time the requirements are checked.
  defineCard('Norcadia Prime Shore Leave', [
    modifier(
      "When you check if this mission's requirements can be met, reduce its attribute requirements by 2 (limit 10) for each dual dilemma beneath this mission until the end of that mission attempt.",
      CHECKING_REQUIREMENTS,
      rowAt('mission', 'self', {
        requirementAttributes: counted(
          ({ view, slot }) =>
            view.attempt?.missionIndex === slot.index
              ? slot.underMission.filter((c) => c.type === 'dilemma' && String(c.row?.dilemmatype ?? '').toLowerCase() === 'd').length
              : 0,
          2,
          10,
        ),
      }),
    ),
  ]),
  defineCard('Mouth of the Wormhole Form Labor Union', [
    // The bare "Mouth of the Wormhole" of the two headquarters is another title, and gets nothing.
    missionAbility(
      'Mouth of the Wormhole',
      'When you begin a mission attempt here involving six or more Dabo Girl and/or Waiter personnel, you may subtract one from the total cost your opponent may spend on dilemmas.',
      ATTEMPT_BEGINS,
      {
        trigger: 'onAttemptStart',
        condition: { kind: 'attempting', query: { min: 6, keywords: ['dabo girl', 'waiter'] } },
        change: { steps: [changeSpend(-1)], offer: { key: 'mouth-of-the-wormhole', label: 'Spend −1' } },
      },
    ),
  ]),
  defineCard('Wadi Homeworld Dominate Gaming Championship', [
    missionAbility(
      'Wadi Homeworld',
      'Each dilemma whose title begins with "Chula" revealed here is cost -1.',
      REVEALED,
      { trigger: 'onDilemmaReveal', reveal: { kind: 'cost', change: -1, dilemma: { titleStartsWith: 'Chula' } } },
      'costModifier',
    ),
  ]),
  defineCard('Argratha Rehabilitate Convict', [
    // (#2907) Rulebook v4, Glossary › attempting missions, p. 16: "2. Draw Dilemmas a. "When . . . about to draw
    // dilemmas" triggers process. b. Your opponent draws a number of cards from the top of his or her dilemma pile equal to
    // the number of personnel you have remaining in the attempt". The search replaces the draw of 2.b, as many dilemmas
    // as it would have drawn. On the solo table the player draws for nobody: in a bot game the bot draws for the
    // player's attempt, and the player is on its right, so the bot searches its pile when the player began the attempt
    // with fewer than six personnel (`Attempt.personnel`). The player's half, a search for the bot's attempt, is not
    // reachable (#2242). In a solo game the player draws the dilemmas by hand and may search the pile anyway.
    missionAbility(
      'Argratha',
      'When a player is about to draw dilemmas, if the player on their right began that mission attempt with fewer than six personnel, they may search their dilemma pile to choose those dilemmas instead, then shuffle and replace their dilemma pile.',
      ABOUT_TO_DRAW_DILEMMAS,
      { trigger: 'drawDilemmas', draw: { kind: 'chooseFromPile', fewerThan: 6 } },
    ),
  ]),
  defineCard('Nimbus III Staff Backwater Embassy', [
    // The table looks for Unicomplex in the player's five mission slots only.
    missionAbility(
      'Nimbus III',
      'While you do not command {Unicomplex}, you may spend three counters to download {Caithlin Dar}, {Korrd}, or {St. John Talbot} and place him or her on this planet.',
      { while: commandsNone({ of: 'missions', titled: 'Unicomplex' }, { text: 'you do not command {Unicomplex}' }) },
      {
        trigger: 'spend',
        spend: {
          counters: 3,
          condition: { kind: 'notCommanding', title: 'Unicomplex' },
          steps: [
            {
              kind: 'download',
              of: {
                kind: 'test',
                test: [{ types: ['personnel'], titles: ['caithlin dar', 'korrd', 'st. john talbot'] }],
                testText: 'Caithlin Dar, Korrd, or St. John Talbot',
              },
              upTo: 1,
              to: { kind: 'thisAwayTeam' },
              may: true,
            },
            shuffle(),
          ],
        },
      },
    ),
  ]),
  defineCard('Hogan', [
    // "When you play this personnel, if you command three or more Region: Demilitarized Zone missions, he is
    // cost -1." (#1749)
    costAction(
      'When you play this personnel, if you command three or more Region: Demilitarized Zone missions, he is cost -1.',
      ownModel('Hogan', undefined, ({ play, facts }) => {
        const n = countOf(facts, inRegion('demilitarized zone'));
        return n >= 3 ? { cost: play.printed - 1, reason: `you command ${n} Demilitarized Zone missions` } : null;
      }),
    ),
  ]),
];
