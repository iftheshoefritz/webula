// The helpers that more than one card of Unity uses. A helper of one card is in that card's file.

import { type TableView, personnel } from '../../tableView';
import { hasAffiliation, hasKeyword } from '../../modifiers/words';

// "While you command a [Bor] non-Dissident personnel, this personnel loses all of her skills and her next ability.": the
// next ability holds only while the player commands no [Bor] personnel without Dissident, stopped or not: "When your card
// is stopped, you do not "lose command" of that card." (Glossary › stopped, p. 19)
export const nextAbilityHolds = (view: TableView): boolean =>
  !personnel(view, { unstopped: false }).some((p) => hasAffiliation(p, 'borg') && !hasKeyword(p, 'dissident'));
