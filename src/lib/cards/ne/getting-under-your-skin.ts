import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';

export default defineCard('Getting Under Your Skin', [mustCommand('event', 3, '[Rom]')]);
