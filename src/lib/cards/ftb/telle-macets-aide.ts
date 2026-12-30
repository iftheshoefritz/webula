import { defineCard } from '../model';
import { exchangeWithDualUnder } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard("Telle Macet's Aide", [
  // Step 3.g of a bot attempt (#2187): he is one of the unstopped attempting personnel, about to face a dual dilemma,
  // and a dual dilemma no attempt faced this turn lies beneath the attempted mission ("this mission": the one he
  // attempts). The table does not record who faced a dilemma, so it reads "this personnel has not faced this turn"
  // as no attempt faced it this turn (`underUnfacedOf`).
  triggered(
    { when: 'dilemma.aboutToFace' },
    triggerRow(
      'When this personnel is about to face a dual dilemma, you may discard three cards from hand to exchange that dilemma with a dual dilemma beneath this mission that this personnel has not faced this turn.',
      'self',
      {
        kind: 'aboutToFaceDilemma',
        self: true,
        where: (event) => event.dilemmaType === 'd' && (event.underUnfaced ?? []).some((c) => c.dilemmaType === 'd'),
      },
      [exchangeWithDualUnder()],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 3, text: 'three cards' } }] },
    ),
  ),
]);
