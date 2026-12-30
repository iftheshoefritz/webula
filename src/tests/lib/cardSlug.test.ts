import { cardSlugOf } from '../../lib/cards/slug';

// Issue #2265: the file name of a card definition.
describe('cardSlugOf', () => {
  it.each([
    ['Maxwell Forrest Starfleet Executive', 'maxwell-forrest-starfleet-executive'],
    ["Founders' Homeworld Home of the Great Link", 'founders-homeworld-home-of-the-great-link'],
    ["I.K.S. Qel'Poh Clandestine Vessel", 'i-k-s-qelpoh-clandestine-vessel'],
    ['Rule of Acquisition #239', 'rule-of-acquisition-239'],
    ['Are You Brain Dead?!', 'are-you-brain-dead'],
    ['"Oh, Shut Up"', 'oh-shut-up'],
    ['Moté Pléase Naïve', 'mote-please-naive'],
  ])('%s → %s', (title, slug) => expect(cardSlugOf(title)).toBe(slug));
});
