import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';

export default defineCard('Strength in Numbers', [mustCommand('event', 3, '[Bor]')]);
