import { defineCard } from '../model';
import { preventAboutTo, stoppableFacingDilemma } from '../../triggers/titles/aboutTo';

export default defineCard('Jadzia Dax Conversant Veteran', [
  // "This personnel" (#2850): a prevent of her own pending kill or capture by a dilemma, the `brig` op: "take personnel
  // belonging to an opponent and place them in your brig … A personnel in a brig is called a captive." (Other
  // Important Rules › Brig and Captives, p. 13) The cost stops her; while she cannot be stopped, it cannot be paid
  // (Glossary › actions › Effects, p. 15). The others of the action are still killed or captured. The only "about to be
  // killed" the table emits is a dilemma's pending kill, so the row listens to that one.
  preventAboutTo(
    'When this personnel is about to be captured or killed, you may stop her to prevent that.',
    'self',
    ['kill', 'brig'],
    (_event, { view, source }) => stoppableFacingDilemma(view, source?.id),
    [{ kind: 'stop', of: { kind: 'thisCard' } }],
    { self: true },
  ),
]);
