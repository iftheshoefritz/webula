import { defineCard } from '../model';
import { ritualDraw } from '../effectAbilities';

export default defineCard('Klingon Tea Ceremony', [
  // Its own text answers an opponent's download, and no opponent on the table downloads: not modelled.
  ritualDraw(),
]);
