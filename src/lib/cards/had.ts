// The card definitions of HaD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { draw, kill, scorePerPick } from '../effectSteps';
import { attributes, rowAt, when } from '../modifiers/builders';
import { str, titleMatches } from '../playPlaces/words';
import type { ViewCard } from '../tableView';
import { hasSkill, hasWholeIcon, isPersonnel, speciesOf } from '../modifiers/words';
import { preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { COMPLETED, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustPlayToBakuPlanet } from './modifierAbilities';
import { playDownload } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';

const isUnique = (p: ViewCard) => String(p.row?.unique ?? '').toLowerCase() === 'y';

export const HaD: CardDefinition[] = [
  defineCard('Artim Inspirational Child', [
    // Artim, unique, is +1 himself.
    modifier(
      'Each unique personnel present is attributes +1.',
      ALWAYS,
      rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && isUnique(target), 1))),
    ),
    mustPlayToBakuPlanet(),
  ]),
  defineCard('Anij Guiding Light', [
    mustPlayToBakuPlanet(),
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
    whenPlayed(
      "When you play this personnel, you may download a Dissident or a Son'a.",
      playDownload("a Dissident or a Son'a", { keywords: ['dissident'] }, { species: ["son'a"] }),
    ),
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
];
