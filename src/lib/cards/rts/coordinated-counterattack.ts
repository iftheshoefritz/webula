import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';

export default defineCard('Coordinated Counterattack', [mustCommand('event', 6, '[TOS]')]);
