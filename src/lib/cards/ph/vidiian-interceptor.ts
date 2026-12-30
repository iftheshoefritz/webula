import { rowAt, vidiian } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';
import { VIDIIAN_SHIP } from './shared';

export default defineCard('Vidiian Interceptor', [modifier(VIDIIAN_SHIP, ALWAYS, rowAt('self', 'self', vidiian))]);
