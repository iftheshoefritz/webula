// The card definitions of TUC, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import kerlaMilitaryAdvisor from './kerla-military-advisor';
import kiraNerysRescuer from './kira-nerys-rescuer';
import hikaruSuluLoyalCaptain from './hikaru-sulu-loyal-captain';
import debateOverDinner from './debate-over-dinner';
import aldeaAidLegendaryCivilization from './aldea-aid-legendary-civilization';
import gailaArmsDealer from './gaila-arms-dealer';
import kesExperiencedOcampa from './kes-experienced-ocampa';
import laurenceTStonePortmaster from './laurence-t-stone-portmaster';
import azetburVisionaryChancellor from './azetbur-visionary-chancellor';
import warriorsResolve from './warriors-resolve';
import threeOfTwelveSpecialtyDrone from './three-of-twelve-specialty-drone';
import synergyDrone from './synergy-drone';

export const TUC: CardDefinition[] = [
  kerlaMilitaryAdvisor,
  kiraNerysRescuer,
  hikaruSuluLoyalCaptain,
  debateOverDinner,
  aldeaAidLegendaryCivilization,
  gailaArmsDealer,
  kesExperiencedOcampa,
  laurenceTStonePortmaster,
  azetburVisionaryChancellor,
  warriorsResolve,
  threeOfTwelveSpecialtyDrone,
  synergyDrone,
];
