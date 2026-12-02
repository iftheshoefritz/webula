import type { BotDilemma } from '../../opponentPile';

// The fixed opponent dilemma pile of the dilemma bot (#1282): the 9 Chula dilemmas, beside their pile models
// (`chula.ts`), as a list of cards lives only with the cards' models (#2105). `opponentPile.ts` deals 3 of each.
export const OPPONENT_DILEMMAS: BotDilemma[] = [
  { title: 'Chula: The Game', collectorsInfo: '30V002', cost: 0 },
  { title: 'Chula: Echoes', collectorsInfo: '1C015', cost: 1 },
  { title: 'Chula: Unfortunate Roll', collectorsInfo: '16V005', cost: 1 },
  { title: 'Chula: Pick One to Save Two', collectorsInfo: '1C016', cost: 2 },
  { title: 'Chula: The Precipice', collectorsInfo: '19V001', cost: 2 },
  { title: 'Chula: Trickery', collectorsInfo: '30V003', cost: 2 },
  { title: 'Chula: Move Along Home', collectorsInfo: '8U006', cost: 3 },
  { title: 'Chula: The Dice', collectorsInfo: '13R004', cost: 3 },
  { title: 'Chula: The Chandra', collectorsInfo: '14U004', cost: 4 },
];
