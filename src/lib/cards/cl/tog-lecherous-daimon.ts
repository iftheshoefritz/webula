import { rowAt, attributes, when } from '../../modifiers/builders';
import { missions as viewMissions } from '../../tableView';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Tog Lecherous DaiMon', [
  // The cards under the mission of a slot whose mission is Ferenginar. The skill is not modelled here.
  modifier(
    'While you have four or more cards beneath your {Ferenginar}, this personnel is attributes +1 and gains Treachery.',
    WHILE,
    rowAt(
      'self',
      'self',
      attributes(when(({ view }) => viewMissions(view, { titled: 'Ferenginar' }).some((m) => m.underMission.length >= 4), 1)),
    ),
  ),
]);
