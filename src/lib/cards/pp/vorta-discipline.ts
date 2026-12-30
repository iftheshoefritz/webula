import { hasTrait } from '../../modifiers/builders';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Vorta Discipline', [
  // An interrupt (#2621, batch 13a of #2361), offered from the hand on a dilemma's pending stop of an unstopped Founder
  // or Vorta (the species or the keyword, `hasTrait`). It prevents that one personnel's stop (`preventsOne`); the cost
  // stops one of the player's unstopped Jem'Hadar in the same away team or crew as him or her (`presentWithSubject`),
  // as Precautionary Measures' does. The text has no "by a dilemma", but the table raises a pending "about to be
  // stopped" only for a dilemma's action (`preventAboutTo`), so a stop from any other source is not answered.
  // Its Order (#2646) is an interrupt's order, used from the hand (#2402), as Moment of Triumph's is: the cost kills one
  // of the player's unstopped Jem'Hadar whose away team or crew holds another unstopped personnel of the player's with
  // Treachery who is a Vorta, the species or the keyword (`presentWith`), and records his printed cost (`recordCost`);
  // the destroy takes one event in play of a printed cost equal to or less than it (`costAtMost`). "Destroy and Kill
  // mean that the card comes from in play." (Play and Draw Cards › Important Game Terms, p. 9) Treachery is read from
  // the printed skills, as every cost test reads them, so a Vorta who gains Treachery from another card does not count.
  preventAboutTo(
    "When your Founder or Vorta is about to be stopped, stop your Jem'Hadar present with him or her to prevent that.",
    'hand',
    ['stop'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && (hasTrait(p, 'founder') || hasTrait(p, 'vorta'));
      }),
    [
      {
        kind: 'stop',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], species: ["jem'hadar"] }],
          text: "your Jem'Hadar present with him or her",
          presentWithSubject: true,
        },
      },
    ],
    { preventsOne: true },
  ),
  ordered({
    text: "Kill your Jem'Hadar present with a Treachery Vorta to destroy an event that has a cost equal to or less than that Jem'Hadar's cost.",
    cost: [
      {
        kind: 'kill',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], species: ["jem'hadar"] }],
          text: "your Jem'Hadar present with a Treachery Vorta",
          presentWith: [
            { types: ['personnel'], skills: ['treachery'], species: ['vorta'] },
            { types: ['personnel'], skills: ['treachery'], keywords: ['vorta'] },
          ],
          recordCost: true,
        },
      },
    ],
    steps: [{ kind: 'destroy', of: { kind: 'eventsInPlay', costAtMost: 'killedCost' } }],
  }),
]);
