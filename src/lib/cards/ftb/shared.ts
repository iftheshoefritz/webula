// The helpers that more than one card of FTB uses. A helper of one card is in that card's file.

import type { SearchDilemmaPileInstruction } from '../../effectSteps';
import { whenPlayed } from '../effectAbilities';

// The Temporal Thieves (#2911): "you may search your dilemma pile for a dilemma that costs 3 or more [or less] and set
// it aside. Shuffle and replace your dilemma pile and place that dilemma on top of your dilemma pile." A "may" search
// with a fixed cost bound; its Skip searches and shuffles nothing. With no dilemma of that cost the pile is still
// shuffled: "you must perform as much as you can" (Glossary › actions › Effects, p. 15).
export const temporalThief = (bound: 'more' | 'less') => {
  const text = `You may search your dilemma pile for a dilemma that costs 3 or ${bound} and set it aside. Shuffle and replace your dilemma pile and place that dilemma on top of your dilemma pile.`;
  const search: SearchDilemmaPileInstruction = {
    kind: 'searchDilemmaPile',
    ...(bound === 'more' ? { costAtLeast: 3 } : { costAtMost: 3 }),
    may: true,
  };
  return whenPlayed(`When you play this personnel, ${text[0].toLowerCase()}${text.slice(1)}`, { steps: [search], text });
};
