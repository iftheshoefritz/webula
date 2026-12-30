import { download, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';
import { ordered } from '../effectAbilities';

export default defineCard("Locutus' Borg Cube", [
  // (#3052) "{Drone}" reads as the keyword Drone, as Unity's keyword change reads the same words (#2111): one of the
  // player's unstopped Drones of this ship's crew, "aboard it". "If this ship is staffed" is shown, not checked.
  ordered({
    text: "If this ship is staffed, return your {Drone} aboard it to his or her owner's hand to download a Maneuver card. You may do this only once each turn.",
    condition: { kind: 'unchecked', needs: 'a check of the staffing of this ship', text: 'this ship is staffed' },
    cost: [
      {
        kind: 'return',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], keywords: ['drone'] }],
          text: 'your Drone aboard it',
          thisShip: true,
        },
      },
    ],
    limit: ONCE_EACH_TURN,
    steps: [download(1, 'a Maneuver card', [{ keywords: ['maneuver'] }]), shuffle()],
  }),
]);
