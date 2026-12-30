import { toPlay, rowAt } from '../../modifiers/builders';
import { commandsNone } from '../../tableView';
import { defineCard } from '../model';
import { reportsToRule } from '../placeAbilities';
import { modifier, PLAYED, ON_PLACE } from '../modifierAbilities';
import { CETI_ALPHA_V } from './shared';

export default defineCard('To Rule in Hell', [
  modifier(
    'To play this event, you cannot command a headquarters mission.',
    PLAYED,
    toPlay(commandsNone({ of: 'missions', headquarters: true } as const, { text: 'you cannot command a headquarters mission' })),
  ),
  // (#2959) Read where a place goes to "your headquarters mission" (`headquartersDestinationsOf`): the player may pick
  // the mission this event is placed on, beside any headquarters. The event "Plays on your {Ceti Alpha V}" and its
  // player commands no headquarters, so this is the one destination of such a place.
  modifier(
    'When a card instructs you to place a personnel on your headquarters mission, that personnel may be placed at this mission.',
    ON_PLACE,
    rowAt('missionCard', 'any', { hqPlacement: { types: ['personnel'], here: true, text: 'this mission' } }),
  ),
  // The deck builder's `reportsto:` value for a deck with no headquarters (#2107). The event "Plays on your {Ceti
  // Alpha V}", so "this mission" is Ceti Alpha V.
  reportsToRule('You may play [NA] Genetically Enhanced personnel and equipment at this mission.', {
    name: 'Ceti Alpha V Khan',
    label: 'Ceti Alpha V (Khan)',
    at: CETI_ALPHA_V,
  }),
]);
