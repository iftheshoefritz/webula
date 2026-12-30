import { chooseAffiliation } from '../../effectSteps';
import { ordered } from '../effectAbilities';
import { defineCard } from '../model';

// Mitena Haro (#2025): "If you command three personnel of the same affiliation" is shown, not enforced, as every
// order's condition; the pick offers only the affiliations that meet it (`chooseAffiliationOptions`). Her new
// affiliation replaces the printed one and lasts until the order is executed again or she leaves play.
export default defineCard('Mitena Haro Planted Observer', [
  ordered({
    text: 'If you command three personnel of the same affiliation, this personnel becomes that affiliation. This effect lasts until this order is executed again.',
    cost: [],
    steps: [chooseAffiliation(3)],
  }),
]);
