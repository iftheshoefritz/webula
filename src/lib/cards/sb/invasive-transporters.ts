import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Invasive Transporters', [
  // (#2623) An interrupt's order, used from the hand, which plays it (Execute Orders, p. 10). The player picks one
  // mission, a ship of theirs there, and any number of the Jem'Hadar and equipment at that mission, in its away team or
  // aboard another ship there; they go aboard that ship. A place uses no Range and pays no cost (Glossary › play and
  // place, p. 18). The interrupt then leaves the resolving zone for the bottom of the draw deck.
  ordered({
    text: "Place any number of your Jem'Hadar and equipment at a mission aboard a ship at the same mission. Place this interrupt on the bottom of its owner's deck.",
    cost: [],
    toDeckBottom: true,
    steps: [
      {
        kind: 'place',
        of: {
          kind: 'atOneMission',
          test: [{ types: ['personnel'], species: ["jem'hadar"] }, { types: ['equipment'] }],
          text: "your Jem'Hadar and equipment",
        },
        to: { kind: 'aboardShipThere' },
      },
    ],
  }),
]);
