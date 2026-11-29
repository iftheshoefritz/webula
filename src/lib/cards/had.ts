// The card definitions of HaD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { kill, scorePerPick } from '../effectSteps';
import { attributes, rowAt, when } from '../modifiers/builders';
import { str, titleMatches } from '../playPlaces/words';
import type { ViewCard } from '../tableView';
import { isPersonnel } from '../modifiers/words';
import { COMPLETED, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustPlayToBakuPlanet } from './modifierAbilities';

const isUnique = (p: ViewCard) => String(p.row?.unique ?? '').toLowerCase() === 'y';

export const HaD: CardDefinition[] = [
  defineCard('Artim Inspirational Child', [
    // Artim, unique, is +1 himself.
    modifier('Each unique personnel present is attributes +1.', ALWAYS, rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && isUnique(target), 1)))),
    mustPlayToBakuPlanet(),
  ]),
  defineCard('Anij Guiding Light', [mustPlayToBakuPlanet()]),
  defineCard('Sojef Pacifistic Luddite', [mustPlayToBakuPlanet()]),
  defineCard("Ba'ku Planet Collect Metaphasic Particles", [
    // A personnel at this mission: an away team here or a crew of a ship here, stopped or not.
    missionAbility(
      "Ba'ku Planet",
      'When you complete this mission, you may kill up to three of your [NA] Honor personnel at this mission. Score 5 points for each.',
      COMPLETED,
      { trigger: 'onComplete', completion: { kind: 'kill', steps: [kill(3, '[NA] Honor personnel', [{ types: ['personnel'], affiliations: ['non-aligned'], skills: ['honor'] }]), scorePerPick(5)] } }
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
  ]),
];
