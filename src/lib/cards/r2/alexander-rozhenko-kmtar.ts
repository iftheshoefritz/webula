import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { missionRequires } from '../../costModels/titles/completedMission';

export default defineCard("Alexander Rozhenko K'mtar", [
  // "When you play this personnel, if each of your non-headquarters missions requires Diplomacy, you may
  // download up to two events, then play each of them at cost -3." (#1762) The printed cost, and while each
  // mission of the player's that is not a headquarters requires Diplomacy (an empty slot is no mission; with
  // no such mission the condition holds), a choice to download up to 2 events: each leaves a pending discount
  // of −3 for the play of that card alone (`pendingDiscountsOf`).
  costAction(
    'When you play this personnel, if each of your non-headquarters missions requires Diplomacy, you may download up to two events, then play each of them at cost -3.',
    {
      label: "K'mtar",
      family: 'pendingDiscount',
      playCost: (play, facts) =>
        (facts.missions ?? []).every((m) => m.type === '' || m.type === 'h' || missionRequires(m, 'Diplomacy'))
          ? {
              cost: play.printed,
              reason: 'each non-headquarters mission requires Diplomacy',
              choice: { label: 'Download up to 2 events…', download: 'event', max: 2, discount: 3 },
            }
          : null,
    },
  ),
]);
