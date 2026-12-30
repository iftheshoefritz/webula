import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';

export default defineCard('D-7 Battlecruiser', [mustCommand('ship', 2, '[Pa][Kli]')]);
