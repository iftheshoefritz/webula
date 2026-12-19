import { req, unlessGroup } from '../families';
import { S, dilemmaList } from '../define';

// The dilemmas placed on the attempting ship that act at step 3.g while they lie there (#2187): "When your personnel
// aboard this ship are about to face a dilemma, …". The table passes the dilemmas on the attempting ship as
// `PileTable.onShip`, and the play places one there from its own play on (`notPlacedUnder` to `placedOnShip`).

const { models, dilemma } = dilemmaList();

const FILAMENT = 'Quantum Filament';

// "Unless you have 2 Astrometrics and 2 Navigation or 2 Engineer, Science, and Shields>8, this dilemma is placed on
// your ship." A space dilemma, so the attempt is always aboard a ship. A Damage dilemma, so the removal of damage at a
// headquarters (#2188) may remove it.
dilemma(
  FILAMENT,
  S,
  3,
  'unless',
  (() => {
    const astrometrics = req('2 Astrometrics and 2 Navigation');
    const engineer = req('2 Engineer and Science');
    return unlessGroup(
      (s) => s.has(astrometrics) || ((s.attempt.ship?.shields ?? 0) > 8 && s.has(engineer)),
      (s) => s.notPlacedUnder('on your ship', 'placedOnShip'),
      '2 Astrometrics and 2 Navigation or 2 Engineer, Science, and Shields>8',
    );
  })(),
  {
    placed: {
      // "Damage - When your personnel aboard this ship are about to face a dilemma, randomly select one of them to be
      // stopped.": each copy on the ship stops one random unstopped personnel before each dilemma. The select is not the
      // dilemma's own, so a kept roll never decides it.
      'dilemma.aboutToFace': (s, _faced, copies) => {
        for (let c = 0; c < copies && s.live > 0; c++) {
          const [k] = s.select(1, undefined, { why: FILAMENT });
          s.stop([k], FILAMENT, true);
          s.trace?.(`  ${FILAMENT} on the ship stops ${s.name(k)}`);
        }
      },
    },
  },
);

export const PLACED_ON_SHIP_MODELS = models;
