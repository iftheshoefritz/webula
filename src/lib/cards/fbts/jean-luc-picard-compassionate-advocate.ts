import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';

export default defineCard('Jean-Luc Picard Compassionate Advocate', [mustCommand('personnel', 3, '[Baj]')]);
