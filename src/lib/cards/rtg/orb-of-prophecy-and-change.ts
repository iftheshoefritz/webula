import { presentWithEquipment } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { exchangePresentWithDiscard } from '../../effectSteps';
import { ONCE_EACH_TURN } from '../../useLimit';
import { triggerRow } from '../../triggers/model';

export default defineCard('Orb of Prophecy and Change', [
  // "When your personnel present begin a mission attempt" (#2955): the attempt's personnel are present with this
  // equipment (`presentWithEquipment`; Other Important Rules › Present, p. 13). The player may exchange one of them
  // with a personnel of the discard pile of the same affiliation, both playable at one headquarters mission the player
  // commands, by its play rule (`exchangePresentWithDiscard`). The incoming one joins the attempt in the original's
  // place: "any effects that were about to happen to the original card are transferred to the replacement" (Glossary ›
  // exchange, p. 17). An exchanged card is not played (Glossary › play and place, p. 18), so it costs nothing.
  triggered(
    { when: 'attempt.begins' },
    triggerRow(
      'When your personnel present begin a mission attempt, you may exchange a personnel present with a personnel of the same affiliation in your discard pile if both of them could be played at the same headquarters mission you command. You may do this only once each turn.',
      'table',
      {
        kind: 'attemptStarted',
        where: (event, { view, source }) => event.personnel.some((id) => presentWithEquipment(view, source, id)),
      },
      [exchangePresentWithDiscard()],
      { may: true, limit: ONCE_EACH_TURN },
    ),
  ),
]);
