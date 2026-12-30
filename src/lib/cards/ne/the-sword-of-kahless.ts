import { rowAt, hasTrait, when } from '../../modifiers/builders';
import type { AmountContext } from '../../modifiers/model';
import { isPersonnel, hasSkill } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('The Sword of Kahless', [
  // An equipment's group row: a Klingon with Honor gets it once.
  modifier(
    'Each of your Klingons and Honor personnel present is Integrity -2, Cunning +1, and Strength +2.',
    ALWAYS,
    rowAt(
      'group',
      'group',
      (() => {
        const klingonOrHonor = ({ target }: AmountContext) =>
          isPersonnel(target) && (hasTrait(target, 'klingon') || hasSkill(target, 'honor'));
        return { integrity: when(klingonOrHonor, -2), cunning: when(klingonOrHonor, 1), strength: when(klingonOrHonor, 2) };
      })(),
    ),
  ),
]);
