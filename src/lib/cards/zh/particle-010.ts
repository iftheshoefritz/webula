import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';

export default defineCard('Particle 010', [mustCommand('event', 3, '[Bor]')]);
