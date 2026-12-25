// The card definitions of HaD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { beginEngagement, draw, examineCards, fromDiscardToHand, kill, removeSourceFromGame, scorePerPick } from '../effectSteps';
import { attributes, rowAt, when } from '../modifiers/builders';
import { str, titleMatches } from '../playPlaces/words';
import type { ViewCard } from '../tableView';
import { hasSkill, hasWholeIcon, isPersonnel, speciesOf } from '../modifiers/words';
import { preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { COMPLETED, missionAbility } from './missionAbilities';
import { defineCard, type AbilityInput, type CardDefinition } from './model';
import { ALWAYS, modifier, mustPlayToBakuPlanet } from './modifierAbilities';
import { playDownload } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
import { triggered } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { sourcePicked } from '../triggers/titles/reveal';

/**
 * "At the start of your turn, if this personnel is not on Ba'ku Planet, remove him from the game." (#2975): a mandatory
 * response to the start of the turn of each of the three natives in an away team or crew. On the planet is in the away
 * team of the mission titled Ba'ku Planet: one aboard a ship at a planet mission is "present only with the cards on that
 * ship, not with the cards on that planet" (Other Important Rules › Present, p. 13).
 */
const removedUnlessOnBakuPlanet = (pronoun: 'him' | 'her'): AbilityInput =>
  triggered(
    { turn: 'start' },
    triggerRow(
      `At the start of your turn, if this personnel is not on Ba'ku Planet, remove ${pronoun} from the game.`,
      'table',
      {
        kind: 'turnStarted',
        where: (_event, { source, sourceSlot }) =>
          sourceSlot?.cardTitle !== "ba'ku planet" || !sourceSlot.awayTeam.some((p) => p.id === source?.id),
      },
      [removeSourceFromGame()],
    ),
  );

const isUnique = (p: ViewCard) => String(p.row?.unique ?? '').toLowerCase() === 'y';

export const HaD: CardDefinition[] = [
  defineCard('Beverly Crusher Principled Physician', [
    // (#2916) An offer of the personnel on the table when the revealed dilemma's kept random selections take her
    // (`sourcePicked`). "Randomly selected" has no "by a dilemma", but on the solo table only a dilemma's play rolls a
    // random selection of the player's personnel (Glossary › selections, p. 19). Honor is a skill, as Ba'ku Planet's
    // "[NA] Honor personnel" reads it.
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        'When this personnel is randomly selected, you may take a [NA] Honor personnel from your discard pile into hand.',
        'table',
        { kind: 'dilemmaRevealed', where: sourcePicked },
        [fromDiscardToHand(1, 'a [NA] Honor personnel', [{ types: ['personnel'], affiliations: ['non-aligned'], skills: ['honor'] }])],
        { may: true },
      ),
    ),
  ]),
  defineCard('Artim Inspirational Child', [
    // Artim, unique, is +1 himself.
    modifier(
      'Each unique personnel present is attributes +1.',
      ALWAYS,
      rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && isUnique(target), 1))),
    ),
    mustPlayToBakuPlanet(),
    removedUnlessOnBakuPlanet('him'),
  ]),
  defineCard('Anij Guiding Light', [
    mustPlayToBakuPlanet(),
    removedUnlessOnBakuPlanet('her'),
    // "Order - Stop one of your personnel present to draw a card." (#1960) Present: in her away team or crew, she too.
    ordered({
      text: 'Stop one of your personnel present to draw a card.',
      cost: [
        {
          kind: 'stop',
          of: { kind: 'yourPersonnel', test: [{ types: ['personnel'] }], text: 'one of your personnel present', present: true },
        },
      ],
      steps: [draw(1)],
    }),
  ]),
  defineCard('Sojef Pacifistic Luddite', [
    mustPlayToBakuPlanet(),
    removedUnlessOnBakuPlanet('him'),
    whenPlayed(
      "When you play this personnel, you may download a Dissident or a Son'a.",
      playDownload("a Dissident or a Son'a", { keywords: ['dissident'] }, { species: ["son'a"] }),
    ),
  ]),
  // Metreon Cloud Engage Enemy Ship (#3068): the order of the mission card, the verb begin an engagement, only of a
  // staffed ship at this mission (`source: 'atMission'`), so it is offered only while one is there. "The winner scores
  // 5 points": the player's win scores. The opponent's win, and the opponent's use of the order on their own turn ("Any
  // player may execute this order"), are not on the solo table (#2242, #1758). Other Important Rules › Engagements, p. 14.
  defineCard('Metreon Cloud Engage Enemy Ship', [
    ordered({
      text: 'Begin an engagement at this mission. The winner scores 5 points. Any player may execute this order during their turn.',
      cost: [],
      steps: [beginEngagement('ship', [{ types: ['ship'] }], [{ kind: 'score', points: 5 }], { source: 'atMission' })],
    }),
  ]),
  defineCard("Ba'ku Planet Collect Metaphasic Particles", [
    // A personnel at this mission: an away team here or a crew of a ship here, stopped or not.
    missionAbility(
      "Ba'ku Planet",
      'When you complete this mission, you may kill up to three of your [NA] Honor personnel at this mission. Score 5 points for each.',
      COMPLETED,
      {
        trigger: 'onComplete',
        completion: {
          kind: 'kill',
          steps: [
            kill(3, '[NA] Honor personnel', [{ types: ['personnel'], affiliations: ['non-aligned'], skills: ['honor'] }]),
            scorePerPick(5),
          ],
        },
      },
    ),
  ]),
  defineCard("Cousteau Captain's Yacht", [
    {
      clause: 'You may play this ship at your Region: Briar Patch mission where you command {U.S.S. Enterprise-E}.',
      is: 'continuous',
      opens: { play: true },
      model: {
        concern: 'place',
        row: {
          places: (_card, table, add) =>
            table.slots.forEach((s, i) => {
              if (!str(s.mission?.keywords).includes('region: briar patch')) return;
              const here = [...s.awayTeam, ...s.ships.flatMap((ship) => [ship.card, ...ship.crew])];
              if (here.some((c) => titleMatches(c, 'u.s.s. enterprise-e'))) add.slot(i);
            }),
        },
      },
    },
    whenPlayed(
      'When you play this ship, you may download a [TNG] Dissident.',
      playDownload('a [TNG] Dissident', { icons: ['[tng]'], keywords: ['dissident'] }),
    ),
  ]),
  defineCard('Immoral Choice', [
    // An interrupt (#2617, part 12b of #2361), offered from the hand on a dilemma's pending kill of an unstopped [E]
    // Treachery personnel or Son'a (the species read whole, `speciesOf`). The cost kills one of the player's [NA] Honor
    // personnel in an away team at a planet mission, not aboard a ship (`onPlanet`), stopped or not. The use prevents that
    // one personnel's kill (`preventsOne`) and stops him in its place (`instead: 'stop'`). "Only the word "prevent" will prevent a
    // dilemma effect from occurring in the first place" (Glossary › instead, p. 17).
    // "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
    // interrupt response actions are optional." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      "When one of your [E] Treachery personnel or Son'a is about to be killed by a dilemma, kill one of your [NA] Honor personnel on a planet to stop them instead.",
      'hand',
      ['kill'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && ((hasWholeIcon(p, '[e]') && hasSkill(p, 'treachery')) || speciesOf(p) === "son'a");
        }),
      [
        {
          kind: 'kill',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], affiliations: ['non-aligned'], skills: ['honor'] }],
            text: 'one of your [NA] Honor personnel on a planet',
            onPlanet: true,
          },
        },
      ],
      { preventsOne: true, instead: 'stop' },
    ),
  ]),
  defineCard('Worf Principled Warrior', [
    // (#2841) In a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's, "an
    // opponent's dilemma pile" (#2242). The examine shows the player as many of the top dilemmas as the unstopped [NA]
    // Honor personnel the player commands, three at most; Worf himself is not [NA]. "Then replace them in the same order"
    // needs no step: "If you are not told where to place the card afterward, return it to where it came from"
    // (Glossary › examine, p. 17). With fewer there, those there are (Glossary › actions › Effects, p. 15).
    whenPlayed(
      "When you play this personnel, examine a number of cards from the top of an opponent's dilemma pile equal to the number of [NA] Honor personnel you command (limit three). Then replace them in the same order.",
      {
        steps: [
          examineCards({
            kind: 'dilemmaPileTop',
            count: {
              kind: 'personnelYouCommand',
              test: [{ types: ['personnel'], affiliations: ['non-aligned'], skills: ['honor'] }],
              max: 3,
            },
          }),
        ],
        text: "Examine a number of cards from the top of an opponent's dilemma pile equal to the number of [NA] Honor personnel you command (limit three). Then replace them in the same order.",
        needsOpponentDilemmaPile: true,
      },
    ),
  ]),
];
