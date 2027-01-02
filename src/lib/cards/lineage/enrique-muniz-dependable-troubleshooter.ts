import { draw } from '../../effectSteps';
import { personnel } from '../../tableView';
import { playedPersonnel } from '../../triggers/events/play';
import { triggerRow } from '../../triggers/model';
import { ONCE_EACH_TURN } from '../../useLimit';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Enrique Muniz Dependable Troubleshooter', [
  // Not his own play: none of his species the player commands is the played personnel's, him aside.
  triggered(
    { when: 'play.played' },
    triggerRow(
      'When you play a [DS9] personnel of a species you do not command, you may draw a card. You may do this only once each turn.',
      'table',
      {
        kind: 'played',
        where: (event, { view, source }) => {
          const played = playedPersonnel(event, view);
          if (!played || played.id === source?.id || !played.icons.includes('[ds9]') || !played.species.length) return false;
          const others = personnel(view, { unstopped: true }).filter((p) => p.id !== played.id);
          return !others.some((p) => p.species.some((s) => played.species.includes(s)));
        },
      },
      [draw(1, { may: true })],
      { may: true, limit: ONCE_EACH_TURN },
    ),
  ),
]);
