import { exchangePersonnelFromHand } from '../../effectSteps';
import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';

export default defineCard('The Crossing', [
  // "To play this event, you must command three [SF] personnel or three [Xin] personnel. Replace one of your
  // personnel with a personnel of the same affiliation from your hand. Place the personnel you replaced in
  // your discard pile. Destroy this event." (#1826) The condition of play is not checked.
  resolvedAs(
    'To play this event, you must command three [SF] personnel or three [Xin] personnel. Replace one of your personnel with a personnel of the same affiliation from your hand. Place the personnel you replaced in your discard pile. Destroy this event.',
    [exchangePersonnelFromHand({ toDiscard: true })],
    // The hand side on the prompt (#2463); the table side then in the carousel, or the panel with the carousel off (#2464).
    { prompt: 'inPlace' },
  ),
]);
