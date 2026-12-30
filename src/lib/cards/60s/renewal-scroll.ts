import { chooseSkill } from '../../effectSteps';
import { defineCard } from '../model';

export default defineCard('Renewal Scroll', [
  // The choice is kept on the event (#1837); the requirement row below reads it.
  {
    clause:
      'Order - Place a personnel from your discard pile on this event to add one of their skills (except Acquisition, Intelligence, Law, or Telepathy) to the requirements of each mission in play. This effect lasts until you lose command of this event or this order is executed again.',
    is: 'action',
    opens: { order: true },
    model: {
      concern: 'order',
      row: {
        text: 'Place a personnel from your discard pile on this event to add one of their skills (except Acquisition, Intelligence, Law, or Telepathy) to the requirements of each mission in play. This effect lasts until you lose command of this event or this order is executed again.',
        cost: [
          {
            kind: 'place',
            of: { kind: 'fromDiscardPile', test: [{ types: ['personnel'] }], text: 'a personnel from your discard pile' },
            to: { kind: 'onThis' },
          },
        ],
        steps: [chooseSkill(['Acquisition', 'Intelligence', 'Law', 'Telepathy'])],
      },
    },
  },
  // The skill the order recorded on the card (`named`), which any move of the card clears, so the change ends when
  // it leaves the core.
  {
    clause:
      'Order - Place a personnel from your discard pile on this event to add one of their skills (except Acquisition, Intelligence, Law, or Telepathy) to the requirements of each mission in play.',
    is: 'continuous',
    opens: { order: true },
    model: {
      concern: 'requirement',
      row: {
        text: 'Order - Place a personnel from your discard pile on this event to add one of their skills (except Acquisition, Intelligence, Law, or Telepathy) to the requirements of each mission in play.',
        missions: 'each',
        add: 'named',
      },
    },
  },
]);
