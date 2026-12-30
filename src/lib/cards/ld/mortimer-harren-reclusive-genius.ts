import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { plusTwoPerPlanet } from '../../costModels/titles/missionCount';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Mortimer Harren Reclusive Genius', [
  costAction(
    'When you play this personnel, he is cost +2 for each planet mission you command.',
    plusTwoPerPlanet('Mortimer Harren Reclusive Genius', 'Mortimer Harren'),
  ),
  // (#2981) "Commander: <ship>" sets up "a corresponding relationship between the personnel and ship" (Glossary ›
  // Commander, p. 16), and a personnel aboard a ship is present with the others aboard it (Other Important Rules ›
  // Present, p. 13). Offered while he faces a dilemma aboard the attempting ship with a Commander of it in his group
  // not left out yet, before the dilemma's first action as Shrouded in Light's (7. Execute Orders › Facing Dilemmas,
  // p. 11): one use leaves each unstopped one (`each.commanderOfShip`), himself only if he is one, out of the random
  // selections of the faced dilemma's own text until that dilemma ends (`excludeChosen`). An away team is aboard no
  // ship, so it has none. Not modelled: a random selection outside a dilemma's own text.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may exclude each corresponding Commander present aboard his or her ship from random selections.',
    label: 'Exclude Commanders from random selections',
    window: 'facingDilemma',
    steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', each: { commanderOfShip: true } }],
  }),
]);
