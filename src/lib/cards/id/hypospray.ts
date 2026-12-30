import { preventAboutTo, presentWithEquipment, stoppableFacingDilemma } from '../../triggers/titles/aboutTo';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';

export default defineCard('Hypospray', [
  // A prevent of the table (#2850), an equipment's, offered on a dilemma's pending kill of an unstopped personnel
  // present with it (`presentWithEquipment`), for that one personnel (`preventsOne`). "Stop that personnel and your
  // Medical personnel present" is the cost: a Medical personnel in the same away team or crew as that personnel, never
  // him (`presentWithSubject`), then that personnel (`instead: 'stop'` with `insteadIsCost`, as Empathic Touch's). One
  // who cannot be stopped cannot pay it (Glossary › actions › Effects, p. 15). The IDR printing shares the title, and
  // the row.
  preventAboutTo(
    'When your personnel present is about to be killed by a dilemma, you may stop that personnel and your Medical personnel present to prevent that. You may do this only once each turn.',
    'table',
    ['kill'],
    (event, { view, source }) => event.cards.some((c) => presentWithEquipment(view, source, c.id) && stoppableFacingDilemma(view, c.id)),
    [
      {
        kind: 'stop',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], skills: ['medical'] }],
          text: 'your Medical personnel present',
          presentWithSubject: true,
        },
      },
    ],
    { preventsOne: true, instead: 'stop', insteadIsCost: true, limit: ONCE_EACH_TURN },
  ),
]);
