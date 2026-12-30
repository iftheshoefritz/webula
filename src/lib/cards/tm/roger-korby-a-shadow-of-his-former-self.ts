import { nameCard } from '../../effectSteps';
import { defineCard } from '../model';

// "Order  Name a unique personnel you command (except a Hologram). While that personnel is present, their species
// becomes Android. This effect lasts until this order is executed again." (#2024) The card data has no dash after
// "Order". The order keeps the card title of the named personnel on Korby, shown on the card and in the log, and he
// may name himself; the "While …" clause, the species change, is not enforced: it follows the kept affiliation of
// #2025.
export default defineCard('Roger Korby A Shadow of His Former Self', [
  {
    clause: 'Order  Name a unique personnel you command (except a Hologram).',
    is: 'action',
    opens: { order: true },
    model: {
      concern: 'order',
      row: {
        text: 'Name a unique personnel you command (except a Hologram).',
        cost: [],
        steps: [
          nameCard({
            kind: 'commandedPersonnel',
            test: [{ types: ['personnel'], unique: true }],
            notSpecies: ['hologram'],
            text: 'a unique personnel you command (except a Hologram)',
          }),
        ],
      },
    },
  },
]);
