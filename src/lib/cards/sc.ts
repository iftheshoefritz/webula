// The card definitions of SC, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { inRegion, isHeadquartersCard, movesBetween, rowAt, subtractWhen } from '../modifiers/builders';
import { hasWholeIcon, rowIsNamed } from '../modifiers/words';
import { commands, missions, type ViewCard } from '../tableView';
import { NON_HEADQUARTERS, playDownload, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { ONCE_EACH_TURN } from '../useLimit';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, modifier } from './modifierAbilities';
import { download, shuffle } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { firstTurn } from '../triggers/titles/turnStart';
import { triggered, usedInAttempt } from './actionAbilities';

const isHeadquartersEarth = (c: ViewCard) => isHeadquartersCard(c) && rowIsNamed(c.row, 'earth');

export const SC: CardDefinition[] = [
  defineCard('Spock Statesman', [
    // "When you play this personnel, if each of your non-headquarters missions is a [Kli] mission, you may download
    // {U.S.S. Enterprise-A}." (#2785) A mission's icons hold its affiliation icons, as U.S.S. Enterprise-A Olive
    // Branch reads them; with no such mission it holds, as `nonHeadquartersInAlpha`.
    whenPlayed(
      'When you play this personnel, if each of your non-headquarters missions is a [Kli] mission, you may download {U.S.S. Enterprise-A}.',
      {
        ...playDownload('U.S.S. Enterprise-A', titled('U.S.S. Enterprise-A')),
        condition: {
          kind: 'table',
          holds: (r) => missions(r, NON_HEADQUARTERS).every((m) => m.icons.includes('[kli]')),
          text: () => 'each of your non-headquarters missions is a [Kli] mission',
        },
      },
    ),
  ]),
  defineCard('Memad', [
    // A card in the hand (#2148): its use discards it. "{[HQ] Cardassia Prime}" is the headquarters mission.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your first turn, if you command {[HQ] Cardassia Prime}, you may discard this card from hand to download an Assault or Maneuver event.',
        'hand',
        { kind: 'turnStarted', where: firstTurn },
        [download(1, 'an Assault or Maneuver event', [{ types: ['event'], keywords: ['assault', 'maneuver'] }]), shuffle()],
        {
          may: true,
          useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }],
          condition: commands({ of: 'missions', titled: 'Cardassia Prime', headquarters: true }, '{[HQ] Cardassia Prime}'),
        },
      ),
    ),
  ]),
  defineCard('Hawk Conn Officer', [
    // "The same region": one Region every non-headquarters mission of the player's slots has.
    modifier(
      'When the [TNG] ship this personnel is aboard is about to move between your {[HQ] Earth} and a non-Region: Sector 001 mission, if all of your non-headquarters missions are in the same region, subtract 2 from the Range required.',
      ABOUT_TO_MOVE,
      rowAt(
        'aboard',
        'move',
        subtractWhen((m) => {
          const regions = m.view.missions.filter((s) => s.card && !isHeadquartersCard(s.card)).map((s) => s.regions);
          return (
            hasWholeIcon(m.ship, '[tng]') &&
            movesBetween(m, isHeadquartersEarth, (c) => !inRegion(c, 'sector 001')) &&
            regions.length > 0 &&
            regions[0].some((r) => regions.every((rs) => rs.includes(r)))
          );
        }, 2),
      ),
    ),
  ]),
  defineCard('Interlink Module', [
    // (#2564) An event of the core, a "While … attempting a mission" one (Glossary › attempting missions, p. 16). "Your
    // three Interlink personnel are attempting" is three unstopped Interlink personnel of the attempting group
    // (`presentWith`). The cost discards the top card of the draw deck; the one skill the player picks among those the
    // requirements of the completed missions name goes to each [Bor] personnel of the attempt (`involved`), until the
    // end of the attempt. Once each turn.
    usedInAttempt({
      text: 'While your three Interlink personnel are attempting a mission, you may discard the top card of your deck to make each of your Borg gain a skill required by your completed mission until the end of that mission attempt. You may do this only once each turn.',
      label: 'Each Borg gains a skill',
      window: 'attempting',
      source: 'core',
      who: [{ types: ['personnel'], affiliations: ['borg'] }],
      presentWith: { count: 3, test: [{ types: ['personnel'], keywords: ['interlink'] }] },
      limit: ONCE_EACH_TURN,
      cost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 1 } }],
      steps: [{ kind: 'gain', target: 'involved', of: { kind: 'skillRequiredByCompletedMission' }, until: 'attempt' }],
    }),
  ]),
];
