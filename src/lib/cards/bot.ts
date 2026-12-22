// The card definitions of BoT, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { placeShip, removeTopDilemmasFromGame } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { triggered, usedInAttempt } from './actionAbilities';
import { ONCE_EACH_ATTEMPT } from '../useLimit';
import { defineCard, type CardDefinition } from './model';
import { mustCommand } from './modifierAbilities';
import { playDownload, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';

const HARRY_ORDER =
  "If you command four [DQ] space missions and this personnel is aboard your [Voy] ship, return him to his owner's hand to place that ship at one of those missions.";

export const BoT: CardDefinition[] = [
  defineCard('Frantic Probe', [
    // Rulebook v4, Glossary › attempting missions, p. 16: "c. "When . . . drawn dilemmas" triggers process." (#2657), as
    // Second Breakfast: a solo game's whole draw, never a bot's. An interrupt, an optional response from the hand
    // (Glossary › actions › Response actions, p. 15). "one or more": at least one of the drawn dilemmas and no bound but
    // their number, so the row stands only while one was drawn; the extra dilemma is a counted draw of the choice.
    // Its Order, "If the opponent on your left commands a completed mission, …", reads an opponent's missions: #2442.
    triggered(
      { when: 'attempt.drawnDilemmas' },
      triggerRow(
        'When you have drawn dilemmas, you may remove one or more of those dilemmas from the game to draw an additional dilemma.',
        'hand',
        { kind: 'dilemmasDrawn', where: (event) => event.bot !== true && (event.dilemmas?.length ?? 0) > 0 },
        [
          { kind: 'removeFromGame', of: { kind: 'pickedFromSource', source: { kind: 'drawnDilemmas' }, upTo: Infinity, atLeast: 1 } },
          { kind: 'draw', count: { kind: 'fixed', count: 1 }, from: 'dilemmaPile' },
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Strength in Numbers', [mustCommand('event', 3, '[Bor]')]),
  // (#2284) A user of the completion's cover (`cover: 'user'`); mandatory. "Each player": the top two of the player's own
  // dilemma pile; the bot's pile is left, as no bot step removes from it. "Only once each mission attempt" needs no
  // limit: an attempt completes its mission at most once.
  defineCard('Rayva Bureaucratic Ally', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses a skill to complete a mission, each player removes the top two cards of his or her dilemma pile from the game. You may do this only once each mission attempt.',
        'table',
        { kind: 'missionCompleted', cover: 'user' },
        [removeTopDilemmasFromGame(2)],
        // Its clause's limit (#2563), read by `clauseUseLimit`: a mission completes once in an attempt, so it limits
        // nothing more.
        { limit: ONCE_EACH_ATTEMPT },
      ),
    ),
  ]),
  // "Order - If you command four [DQ] space missions and this personnel is aboard your [Voy] ship, return him to his
  // owner's hand to place that ship at one of those missions." (#2021) "Those missions" are the player's [DQ] space
  // missions, but the one the ship is at. The condition is shown, not checked.
  defineCard('Harry Kim Diligent Ensign', [
    {
      clause: `Order - ${HARRY_ORDER}`,
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: HARRY_ORDER,
          condition: {
            kind: 'unchecked',
            needs: 'a count of his missions and a check of his ship',
            text: 'you command four [DQ] space missions and this personnel is aboard your [Voy] ship',
          },
          cost: [{ kind: 'return', of: { kind: 'thisCard' } }],
          steps: [placeShip('one of your [DQ] space missions', { quadrant: 'd', missionType: 'space' })],
        },
      },
    },
  ]),
  defineCard('Anij Eupneic Explorer', [
    whenPlayed(
      'When you play this personnel, you may download {Heightened Perception}.',
      playDownload('Heightened Perception', titled('Heightened Perception')),
    ),
  ]),
  defineCard('Untapped Influence', [
    // An interrupt of the hand (#2600), a "While" of the facing of a dilemma, offered for each unstopped [TN] personnel
    // facing it. The pick names a dilemma the bot owns that has been removed from the game and one of its values, a skill
    // its requirements name or its cost added to each attribute (`removedDilemma`); none in a game by hand, where the
    // row is not offered. "Until the end of the mission attempt": the gain outlasts the dilemma.
    usedInAttempt({
      text: "While your [TN] personnel is facing a dilemma, choose a dilemma an opponent owns that has been removed from the game. That personnel may gain a skill required by that dilemma or add that dilemma's cost to his or her attributes until the end of the mission attempt.",
      label: 'Gain from a removed dilemma',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ icons: ['[tn]'] }],
      steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'removedDilemma' }, until: 'attempt' }],
    }),
  ]),
];
