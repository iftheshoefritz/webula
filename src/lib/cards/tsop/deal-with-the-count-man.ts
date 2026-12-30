import { toPlay } from '../../modifiers/builders';
import { commands } from '../../tableView';
import { defineCard } from '../model';
import { nameCard, namedCannotUseUntilTurnEnd, topOnThis } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { executeOrdersStarts } from '../../triggers/titles/turnStart';
import { whenPlayed } from '../effectAbilities';
import { triggered } from '../actionAbilities';
import { modifier, PLAYED } from '../modifierAbilities';

export default defineCard('Deal With the Count Man', [
  modifier(
    'To play this event, you must command a Thief.',
    PLAYED,
    toPlay(commands({ of: 'personnel', unstopped: true, keyword: 'thief' }, 'a Thief', { text: 'you must command a Thief' })),
  ),
  // The named title is kept on the event (`CardInstance.named`) for its trigger below (#2483).
  whenPlayed('Name a personnel.', {
    text: 'Name a personnel.',
    steps: [nameCard({ kind: 'cardTitle', types: ['personnel'] })],
  }),
  // "At the start of your Execute Orders segment, you may begin taking actions." (Turn Sequence, p. 8): the mark is set
  // once, at the start of the segment, on your personnel with the named title, stopped or not, and lasts to the end
  // of the turn even if the event leaves play. An opponent's personnel of that title are out of scope (#1758).
  triggered(
    { when: 'segment.started' },
    triggerRow(
      'At the start of each Execute Orders segment, each personnel who has that card title cannot use abilities, attributes, and skills until the end of each turn.',
      'core',
      { kind: 'segmentStarted', where: executeOrdersStarts },
      [namedCannotUseUntilTurnEnd()],
    ),
  ),
  triggered(
    { turn: 'start' },
    triggerRow('At the start of each of your turns, place the top card of your deck on this event.', 'core', { kind: 'turnStarted' }, [
      topOnThis(1),
    ]),
  ),
]);
