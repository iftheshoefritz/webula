import { defineCard } from '../model';
import { mustPlayToBakuPlanet } from '../modifierAbilities';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';
import { removedUnlessOnBakuPlanet } from './shared';

export default defineCard('Sojef Pacifistic Luddite', [
  mustPlayToBakuPlanet(),
  removedUnlessOnBakuPlanet('him'),
  whenPlayed(
    "When you play this personnel, you may download a Dissident or a Son'a.",
    playDownload("a Dissident or a Son'a", { keywords: ['dissident'] }, { species: ["son'a"] }),
  ),
]);
