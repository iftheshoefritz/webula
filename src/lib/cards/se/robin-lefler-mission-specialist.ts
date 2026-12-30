import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Robin Lefler Mission Specialist', [
  // (#3056) The verb beam (`orDown`): any number of the player's stopped personnel at her mission, she among them once
  // her cost stopped her, aboard a ship there, from the away team or another ship, or down to the mission from the
  // ships when it is a planet or headquarters mission (2. Execute Orders › Order – Beam Personnel, p. 10). The
  // personnel stay stopped. Then one card of the top of the deck to the discard pile for each one beamed, as many as
  // the deck holds (`perPick`).
  ordered({
    text: 'Stop this personnel to beam any number of your stopped personnel at this mission. Discard a card from the top of your deck for each personnel beamed this way.',
    cost: [{ kind: 'stop', of: { kind: 'thisCard' } }],
    steps: [
      {
        kind: 'place',
        of: { kind: 'atOneMission', test: [{ types: ['personnel'] }], text: 'your stopped personnel', here: true, stopped: true },
        to: { kind: 'aboardShipThere', orDown: true },
      },
      { kind: 'discard', of: { kind: 'drawDeckTop', count: { kind: 'perPick' } } },
    ],
  }),
]);
