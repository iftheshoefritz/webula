import { hasSkill } from '../../modifiers/words';
import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel, presentWithPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Empathic Touch', [
  // An interrupt (#2617, part 12b of #2361), offered from the hand on a dilemma's pending kill of an unstopped personnel
  // with another unstopped Telepathy personnel in his away team or crew (`presentWithPersonnel`). The only "about to be killed" the table
  // emits is a dilemma's pending kill (`aboutToEventOf`): on the solo table nothing else kills the player's personnel
  // through a pending action, so the row listens to that one only.
  // "stop both personnel to prevent that" is the cost: the Telepathy personnel present with the one the player names
  // (`presentWithSubject`), then that personnel (`instead: 'stop'` with `insteadIsCost`, as Borg Nanoprobes').
  // "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
  // interrupt response actions are optional." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When your personnel is about to be killed, if your Telepathy personnel is present, stop both personnel to prevent that.',
    'hand',
    ['kill'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && presentWithPersonnel(view, p.id, (m) => hasSkill(m, 'telepathy'));
      }),
    [
      {
        kind: 'stop',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], skills: ['telepathy'] }],
          text: 'your Telepathy personnel present',
          presentWithSubject: true,
        },
      },
    ],
    { preventsOne: true, instead: 'stop', insteadIsCost: true },
  ),
]);
