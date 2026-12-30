import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel, presentWithEquipment } from '../../triggers/titles/aboutTo';

export default defineCard('Emergency Transport Unit', [
  // A prevent of the table (#2881, batch 4b-2 of #2763), offered on a dilemma's pending kill of a personnel present
  // with this equipment (`presentWithEquipment`), for one of them (`preventsOne`), as Borg Nanoprobes'. The cost returns
  // the equipment to the hand. "Instead" replaces the kill, kept on a prevent as Delegated Assignment's is: "He or she is
  // stopped" is the prevent's stop of exactly that personnel (`instead: 'stop'`, as Kelby's), and its step places him
  // or her aboard a ship of the player's at that mission, the player's pick of several (`aboardShipThere`). The
  // replacement needs that ship, so with none there it is not offered. "your personnel" is the player's half; an
  // opponent's personnel is not on the solo table (#2242).
  preventAboutTo(
    "When your personnel present is about to be killed, you may return this equipment to its owner's hand to place that personnel on your ship at this mission instead. He or she is stopped.",
    'table',
    ['kill'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && presentWithEquipment(view, source, p.id) && (view.missions[p.missionIndex]?.ships.length ?? 0) > 0;
      }),
    [{ kind: 'return', of: { kind: 'thisCard' } }],
    {
      preventsOne: true,
      instead: 'stop',
      steps: [
        {
          kind: 'place',
          of: { kind: 'selected', of: { kind: 'eventSubject' }, text: 'that personnel' },
          to: { kind: 'aboardShipThere' },
        },
      ],
    },
  ),
]);
