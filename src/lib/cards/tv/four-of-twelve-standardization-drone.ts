import { triggerRow } from '../../triggers/model';
import { triggered, PERSONNEL_PLUS } from '../actionAbilities';
import { downloadTakes } from '../../effectSteps';
import { unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

// Four of Twelve Standardization Drone (#2958): "a non-Artifact equipment card".
const NON_ARTIFACT_EQUIPMENT = [{ types: ['equipment'], notKeywords: ['artifact'] }];

export default defineCard('Four of Twelve Standardization Drone', [
  // (#2958, batch 8b-1 of #2767) A discard of the top of the draw deck, by a card's effect or a cost, names its cards
  // (the `discarded` event's `cards`): "Discard means that the card comes from a player's hand or deck" (Play and Draw
  // Cards › Important Game Terms, p. 9), and "cards are discarded one at a time so all players can see what is being
  // discarded" (Glossary › discarding, p. 17), so of a discard of several, the use names one non-Artifact equipment
  // (`eventSubject`). His stop is the cost, so a stopped one is not offered; the place takes that card from the discard
  // pile to the away team of a headquarters mission (`headquartersDestinationsOf`). With none, the stop is paid and
  // nothing moves.
  triggered(
    { when: 'cards.discarded' },
    triggerRow(
      'When you discard the top card of your deck, if it is a non-Artifact equipment card, you may stop this personnel to place that card on your headquarters mission.',
      'table',
      {
        kind: 'discarded',
        where: (event, { view, source }) =>
          event.from === 'drawDeckTop' &&
          !!unstoppedPersonnel(view, source?.id) &&
          (event.cards ?? []).some((c) => {
            const card = view.discard.find((d) => d.id === c.id);
            return !!card && downloadTakes({ test: NON_ARTIFACT_EQUIPMENT }, card.row);
          }),
      },
      [{ kind: 'place', of: { kind: 'selected', of: { kind: 'eventSubject' }, text: 'that card' }, to: { kind: 'headquarters' } }],
      { may: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] },
    ),
  ),
  // (#3051) The cost destroys an equipment of her away team or crew (`present`); the change is on her own card
  // (`thisCard`) until the end of the turn, where she is then, stopped or moved.
  ordered({
    text: 'Destroy one of your equipment present to make this personnel attributes +2 until the end of this turn.',
    cost: [
      {
        kind: 'destroy',
        of: { kind: 'commanded', test: [{ types: ['equipment'] }], text: 'one of your equipment present', present: true },
      },
    ],
    steps: [
      {
        kind: 'modify',
        of: { kind: 'thisCard' },
        changes: PERSONNEL_PLUS(2),
        text: 'make this personnel attributes +2 until the end of this turn',
      },
    ],
  }),
]);
