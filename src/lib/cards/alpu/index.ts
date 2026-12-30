// The card definitions of ALPU, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import leonardoDaVinciRenaissanceMan from './leonardo-da-vinci-renaissance-man';
import emanuelStevens from './emanuel-stevens';
import humanitysWorstEnemy from './humanitys-worst-enemy';
import paulMayweatherBurdenedWithCommand from './paul-mayweather-burdened-with-command';
import lunaOrpheusMiningFacility from './luna-orpheus-mining-facility';
import vorikUnflappable from './vorik-unflappable';
import johnFrederickPaxtonManOfHisWord from './john-frederick-paxton-man-of-his-word';
import vlasTreacherousAdministrator from './vlas-treacherous-administrator';
import susanKhouriHumaneCaregiver from './susan-khouri-humane-caregiver';
import edwardJellicoBrusqueMartinet from './edward-jellico-brusque-martinet';

export const ALPU: CardDefinition[] = [
  leonardoDaVinciRenaissanceMan,
  emanuelStevens,
  humanitysWorstEnemy,
  paulMayweatherBurdenedWithCommand,
  lunaOrpheusMiningFacility,
  vorikUnflappable,
  johnFrederickPaxtonManOfHisWord,
  vlasTreacherousAdministrator,
  susanKhouriHumaneCaregiver,
  edwardJellicoBrusqueMartinet,
];
