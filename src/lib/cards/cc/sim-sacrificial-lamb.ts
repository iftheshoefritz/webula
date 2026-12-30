import { defineCard } from '../model';
import { hasAffiliation } from '../../modifiers/words';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';

export default defineCard('Sim Sacrificial Lamb', [
  // A prevent of the table (#2850), offered on a dilemma's pending kill of an unstopped personnel of the [SF]
  // affiliation present with him (`presentWithSource`), for that one personnel (`preventsOne`); the cost kills Sim. Not
  // for his own kill, which the cost would perform anyway. The only "about to be killed" the table emits is a dilemma's
  // pending kill, so the row listens to that one. The text has no "may": "Some response actions are mandatory. These
  // are written without the word "may"" (Glossary › actions › Response actions, p. 15). It is offered as a choice, as
  // every prevent is, since its cost is the player's to pay. "You may play this personnel aboard your [SF] ship" is
  // not modelled here.
  preventAboutTo(
    'When your [SF] personnel present is about to be killed, kill this personnel to prevent that.',
    'table',
    ['kill'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && p.id !== source?.id && hasAffiliation(p, 'starfleet') && presentWithSource(view, source, p.id);
      }),
    [{ kind: 'kill', of: { kind: 'thisCard' } }],
    { preventsOne: true },
  ),
]);
