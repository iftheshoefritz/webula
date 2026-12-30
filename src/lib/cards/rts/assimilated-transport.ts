import { missions } from '../../tableView';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Assimilated Transport', [
  // (#2841) In a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's. The personnel
  // the player commands and the bot owns (`notOwned`, `ownerOf`) aboard this ship pay the cost, stopped ones too: "When
  // your card is stopped, you do not "lose command" of that card" (Glossary › stopped, p. 19). The three dilemmas go
  // beneath the mission the ship is at (`here`), which is overcoming them (Glossary › dilemmas, p. 17); a shorter pile
  // places those it holds (Glossary › actions › Effects, p. 15).
  ordered({
    text: "Kill six personnel you command but do not own aboard this ship to place the top three dilemmas of the opponent on your left's dilemma pile beneath this mission. You may do this only if the ship is at one of your non-headquarters missions.",
    cost: [
      {
        kind: 'kill',
        of: {
          kind: 'yourPersonnelAboard',
          thisShip: true,
          count: 6,
          notOwned: true,
          test: [{ types: ['personnel'] }],
          text: 'six personnel you command but do not own aboard this ship',
        },
      },
    ],
    steps: [
      {
        kind: 'place',
        of: { kind: 'dilemmaPileTop', count: 3 },
        to: { kind: 'beneathMission', atText: 'this mission', here: true, notHeadquarters: true },
      },
    ],
    needsOpponentDilemmaPile: true,
    offeredWhile: {
      holds: (r, at) => at?.missionIndex !== undefined && missions(r, { index: at.missionIndex, headquarters: false }).length > 0,
      text: () => 'this ship is at one of your non-headquarters missions',
    },
  }),
]);
