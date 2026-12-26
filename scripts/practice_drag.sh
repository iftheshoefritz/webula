#!/usr/bin/env bash
# Drags one card of the practice table to one place, with agent-browser.
#
#   bash scripts/practice_drag.sh <card-id> <data-zone or data-testid>
#   bash scripts/practice_drag.sh card-7 core
#   bash scripts/practice_drag.sh card-1 mission-pile-awayTeam-0
#   bash scripts/practice_drag.sh --touch card-7 core
#   bash scripts/practice_drag.sh <an event that resolves at once> resolving
#
# The examples drag hand cards of `/decks/practice?fixture=piles&reset=1&menu=0`,
# the fixture that deals a hand (#1116). `?fixture=1` deals a new game with no
# hand (#1115). `?fixture=attempt` deals the same table as `?fixture=piles`, with
# an attempt in progress at Bilana System (#1169).
#
# With `--touch` the drag is a finger, not a mouse (#1035). The press, the
# moves and the release go through `scripts/cdp_input.sh touch-drag`, which
# sends CDP touch events on one connection. Without it they go through
# `scripts/cdp_input.sh mouse-drag`, which sends CDP mouse events the same way. Everything else, the point to
# grab, the point to drop, and the zone printed, is the same for both.
#
# The target is a name, not a CSS selector. The script looks for the element
# with `data-zone="<name>"` first, and if none has it, the element with
# `data-testid="<name>"` (#1026). A data-testid marks a place that is not a
# drop target of its own, such as the away team badge (#924), so aiming at one
# means "drop at that spot": the droppable under that spot routes the drop.
# For the away team badge that is the mission's bottom half, `mission-on-<index>`.
#
# It prints the zone the card is in after the drag: a data-zone, or, for a card
# that left the DOM, the data-zone or data-testid of the badge that gained a
# card. Each of those names is also a valid target. The only exceptions are the
# fallbacks below: a mission card's counter of the cards on it is keyed by the
# mission's name, and a crew badge with no data-zone ancestor by the ship's name.
#
# A mission pile, a closed hand, a closed dilemma hand, and a ship's crew all
# keep their cards out of the DOM as data-card-ids (the small fan of a closed hand
# shows its faces, but they carry no data-card-id, #1489) (a badge with a count stands in for the cards), so for those the
# script cannot find the card by id afterward. Instead it reads the
# `aria-label` of every badge on the table, before and after the drag, and
# reports whichever one gained a card. If none did (or more than one did), it
# says so rather than guessing.
#
# A drop under a mission prints `mission-under-<index>` (#920), the name of the
# drop target, whether the card shows as one of the two slivers of the stack
# or has left the DOM. The stack is not a drop target (#861), so it has no
# data-zone; the script finds it by its data-testid, `mission-under-<index>-stack`.
#
# A drop on the draw deck or the dilemma pile prints `draw-pile-top`,
# `draw-pile-bottom`, `dilemma-pile-top` or `dilemma-pile-bottom` (#1025), the
# half the card reached. A card that went to the top is the pile's new top
# card, which stays in the DOM inside the pile's wrapper (`data-testid` of
# `draw-pile` or `dilemma-pile`), so the script prints `<pile>-top`. A card
# that went to the bottom leaves the DOM; the wrapper's `data-pile-count` then
# grows, so the script prints `<pile>-bottom`.
#
# Three things make a hand drag fail, and each one cost an agent many turns to
# find again. This script handles all three.
#
# 1. The coordinates of the target move while the drag runs. A mouse down on a
#    card of the open hand closes the fan, and the rest of the table then
#    reflows. A target position read before the drag points at the old layout,
#    so the drop lands in the wrong zone or in no zone. This script reads the
#    target rect after the drag starts.
#
# 2. The cards of the fan overlap, and the later card is on top. So the centre
#    of a card is often under its neighbour, and the drag then moves the wrong
#    card. This script scans the box of the card for a point where
#    `elementFromPoint` returns that card, and grabs it there. When more than
#    one element carries the id, such as a pile's top card while its search is
#    open (#1919), the script grabs the copy that is on top.
#
# 3. A release near the press point cancels the drag (#774, `releaseCancel.ts`).
#    A release less than 24 px, in a straight line, from the press point puts
#    the card back where it was (#825 replaced the older rectangle around the
#    pressed card), so a hand card goes back to the hand and the script prints
#    `hand`. This script releases at the point of the target rect nearest its
#    centre that is at least 24 px from the press point.
#
# `collisionDetection.ts` ranks a drop by `pointerWithin` first, so the pointer
# must stop inside the rect of the target zone. The script moves to the centre
# of that rect when the centre is at least 24 px from the press point, as above.
#
# The first move is 4 px right and 8 px up. The `PointerSensor` in `page.tsx`
# needs 8 px of movement before a drag starts, so one large move alone does
# nothing.
#
# A card in a closed hand or a closed dilemma hand has no data-card-id. The script
# opens the hand that holds it first (#1027), and closes it again after the
# drop, so the table is left as the script found it. It does not open a card
# list panel, a mission pile, or a ship's crew; open those yourself.
#
# When no point of the card is on top, the script reads why and says what to do:
# a hidden card (a drag may still be running), a card outside the viewport,
# another card on top, or another element on top, such as the backdrop of an
# open hand or card list panel, named by its data-testid, data-zone or
# aria-label.
#
# The game menu splash (#781) opens on every load of the table and covers it,
# so a drag under it lands nowhere. The script checks for the splash first and
# stops with a message if it is open (#1028). It does not close the splash,
# because a check of the splash itself must still see it. Open the table with
# `menu=0` in the URL to start with the splash closed.
set -u

TOUCH=""
if [ "${1:-}" = "--touch" ]; then
  TOUCH=1
  shift
fi
CARD="${1:-}"
ZONE="${2:-}"
if [ -z "$CARD" ] || [ -z "$ZONE" ]; then
  echo "usage: bash scripts/practice_drag.sh [--touch] <card-id> <data-zone or data-testid>" >&2
  exit 2
fi

ev() { npx agent-browser eval "$1" 2>&1 | tail -1 | tr -d '"'; }

# A badge (hand, dilemma hand, or a mission pile) reads "<Label>, N cards, tap
# to open". Everything else, including the aria-labels the draw and download
# piles use, misses the regex and is ignored. The key is the badge's own
# data-zone if it has one (the closed hand and dilemma hand are their own drop
# target). The away team badge is not a drop target (#924), so its key is its
# data-testid, `mission-pile-awayTeam-<index>`. It shows only while the away
# team holds a card (#1565): a badge missing before the drag counts as 0, and to
# drop into an empty away team aim at `mission-on-<index>`. It sits below the mission card,
# not nested inside the bottom half's element, so scoping the search to the
# target zone's own subtree would miss it. The one badge with neither, the hidden button of the dilemmas stacked under a mission, sits in
# the stack, whose data-testid is `mission-under-<index>-stack` (#920). Its key
# is that testid without the `-stack`, which is the name of the drop target,
# `mission-under-<index>`, so two missions' stacks never share one key.
#
# A ship's crew badge reads "<Ship name> crew, N cards" instead - no ", tap to
# open" suffix, since it's a non-interactive span (#678), not a button. It
# has no data-zone of its own (#923) and shows with an empty crew too (#812).
# It sits inside the ship's own wrapper, so the key comes from the closest
# data-zone, the ship's drop zone `crew-<the ship's card id>`, falling back to
# the ship name if somehow none is set (#715). The ship's counter of the cards
# on it shares that key, so the counts of one key are summed.
#
# The badge of the placed cards (#810), on a card in the core or the brig, reads
# "<Card name>, N cards on it". It sits inside that card's own wrapper, so its
# key is that card's drop zone, `on-<its card id>`. A ship's counter of the
# cards on it (#812) reads the same way, and sits inside the ship's own
# wrapper, so its key is the ship's drop zone, `crew-<the ship's card id>`.
# A mission card's counter (#813) reads the same way too. It sits in the badge
# strip beside the away team badge (#1069), not inside a data-zone, so its key
# is the fallback, the mission's name.
#
# The draw deck and the dilemma pile hold their size in `data-pile-count` on
# the pile's wrapper (#1025), present even when the pile is empty. The piles
# show no count badge (#1937), so this attribute is the only count to read. One wrapper
# per pile, so each pile counts once. Its key is `<testid>-bottom`, because a
# card that leaves the DOM and lands in the pile went to the bottom: a card on
# top would still be in the DOM as the pile's top card.
snapshot() {
  ev "(()=>{const parts=[];const add=(el)=>{const l=el.getAttribute&&el.getAttribute('aria-label');if(!l)return;const pile=/^(.*?), (\d+) cards?, tap to open$/.exec(l);if(pile){const st=el.closest('[data-testid^=\"mission-under-\"][data-testid$=\"-stack\"]');const k=el.getAttribute('data-zone')||el.getAttribute('data-testid')||(st?st.getAttribute('data-testid').replace(/-stack$/,''):pile[1]);parts.push(k+'='+pile[2]);return}const crew=/^(.*?) crew, (\d+) cards?$/.exec(l)||/^(.*?), (\d+) (?:card|event|dilemma)s? on it$/.exec(l);if(!crew)return;const z=el.closest('[data-zone]');const k=z?z.getAttribute('data-zone'):crew[1];parts.push(k+'='+crew[2])};document.querySelectorAll('[aria-label]').forEach(add);document.querySelectorAll('[data-pile-count]').forEach((el)=>parts.push(el.getAttribute('data-testid')+'-bottom='+el.getAttribute('data-pile-count')));return parts.join(';')})()"
}

splash=$(ev "(()=>document.querySelector('[data-testid=\"game-menu-splash\"]')?'OPEN':'CLOSED')()")
if [ "$splash" = "OPEN" ]; then
  echo "the game menu splash is open and covers the table. Add menu=0 to the URL, or press Continue." >&2
  exit 1
fi

# Every eval shares one scope, so each one is an arrow function called at once.
# A bare `const` fails the second time with "Identifier has already been declared".
present() { ev "(()=>document.querySelector('[data-card-id=\"$CARD\"]')?'YES':'NO')()"; }

# A closed hand keeps its cards' ids out of the DOM (#1027). The closed fan of a
# hand carries the hand's data-zone, `hand` or `dilemmaHand`, only while the
# hand is closed, and it is disabled when the hand is empty. Open each closed
# hand that holds cards, with a DOM click ("A click that does not click" in
# docs/browser-checks.md), until one shows the card. A hand that does not hold it is closed
# again by a DOM click on its backdrop, `Close <label>`, which lands at (0, 0),
# outside every control the backdrop lets through. Only one hand is open at a
# time, so opening a hand closes the other one.
OPENED=""
close_hand() {
  ev "(()=>{const b=document.querySelector('button[aria-label=\"Close $1\"]');if(!b)return 'NONE';b.click();return 'CLOSED'})()" >/dev/null
}
wait_present() {
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    [ "$(present)" = "YES" ] && return 0
    sleep 0.2
  done
  return 1
}

if [ "$(present)" = "NO" ]; then
  for hz in hand dilemmaHand; do
    label=$(ev "(()=>{const b=document.querySelector('button[data-zone=\"$hz\"]');if(!b||b.disabled)return '';const m=/^(.*?), \\d+ cards?, tap to open\$/.exec(b.getAttribute('aria-label')||'');if(!m)return '';b.click();return m[1]})()")
    [ -z "$label" ] && continue
    if wait_present; then
      OPENED="$label"
      break
    fi
    close_hand "$label"
  done
fi

# The page opens the hand a card came from again after the drop if it still
# holds a card. If the script opened that hand, close it on the way out, so the
# next command does not meet a backdrop that covers the table. A hand that was
# open before the run stays open.
cleanup() {
  if [ -n "$OPENED" ]; then
    sleep 0.3
    close_hand "$OPENED"
  fi
}
trap cleanup EXIT

# Scan the card for a point where `elementFromPoint` returns it (trap 2). The
# x axis goes in 1 px steps: `offsetFor` (`overlapOffset.ts`) can show only a
# 2 px strip of a card under its neighbour, and a coarser step can miss it.
# When more than one element carries the id, such as a pile's top card while
# its search is open (#1919), the scan walks each copy in DOM order and grabs
# the first one that has a point on top, and prints that copy's index, which
# the evals below read as IDX. When no copy has one, IDX is 0, the first copy.
grab=$(ev "(()=>{const es=document.querySelectorAll('[data-card-id=\"$CARD\"]');if(!es.length)return 'MISSING';for(let i=0;i<es.length;i++){const e=es[i];const r=e.getBoundingClientRect();for(let x=Math.ceil(r.x+1);x<r.right-1;x++){for(let fy=0.2;fy<=0.8;fy+=0.1){const y=Math.round(r.y+r.height*fy);const t=document.elementFromPoint(x,y);if(t&&t.closest('[data-card-id]')===e)return x+' '+y+' '+i}}}return 'COVERED'})()")
IDX=0

if [ "$grab" = "MISSING" ]; then
  echo "card $CARD is not in the DOM, and neither hand holds it. The script opens a closed hand itself, but not a card list panel, a mission pile, or a ship's crew. Open the panel that holds the card (a tap on the pile, the mission, or the ship), then run the script again." >&2
  exit 1
fi

# No point of the card is on top. Read why, in the same page state, and say
# what the agent can do about it.
if [ "$grab" = "COVERED" ]; then
  why=$(ev "(()=>{const e=document.querySelectorAll('[data-card-id=\"$CARD\"]')[$IDX];for(let a=e;a&&a.nodeType===1;a=a.parentElement){if(getComputedStyle(a).visibility==='hidden'||a.getAttribute('aria-hidden')==='true')return 'HIDDEN'}const r=e.getBoundingClientRect();if(r.width===0||r.height===0)return 'HIDDEN';const x=Math.min(Math.max(r.x+r.width/2,0),innerWidth-1),y=Math.min(Math.max(r.y+r.height/2,0),innerHeight-1);if(r.right<=0||r.bottom<=0||r.x>=innerWidth||r.y>=innerHeight)return 'OFFSCREEN';const t=document.elementFromPoint(x,y);if(!t)return 'OFFSCREEN';const c=t.closest('[data-card-id]');if(c)return 'CARD '+c.getAttribute('data-card-id');for(let a=t;a&&a.nodeType===1;a=a.parentElement){for(const k of ['data-testid','data-zone','aria-label']){const v=a.getAttribute(k);if(v&&v!=='practice-game-layer')return 'OTHER '+k+'='+v}}return 'OTHER '+t.tagName.toLowerCase()})()")
  case "$why" in
    HIDDEN)
      echo "card $CARD is in the DOM but hidden. A hidden fan means a drag may still be running. Release the mouse (npx agent-browser mouse up) and run the script again." >&2 ;;
    OFFSCREEN)
      echo "card $CARD is outside the viewport, so no point of it can be hit. Use a larger viewport (npx agent-browser set viewport 1280 800), or scroll the card into view, and run the script again." >&2 ;;
    "CARD "*)
      echo "card $CARD is under card ${why#CARD }, and no point of it is on top. Drag the card out of its card list panel instead, or move ${why#CARD } first." >&2 ;;
    "OTHER aria-label=Close "*)
      echo "card $CARD is under the backdrop of the open ${why#OTHER aria-label=Close }, a hand or a card list panel. Close it with a DOM click on its backdrop, button[aria-label=\"${why#OTHER aria-label=}\"], and run the script again." >&2 ;;
    "OTHER data-testid=card-list-panel-"*)
      echo "card $CARD is under an open card list panel (${why#OTHER }). Close the panel, or drag a card that is in the panel, and run the script again." >&2 ;;
    *)
      echo "card $CARD is under another element (${why#OTHER }). Close what covers it and run the script again." >&2 ;;
  esac
  exit 1
fi

set -- $grab
ax=$1; ay=$2; IDX=$3

# Read the badges before the mouse down. During a drag the open hand shows no
# count badge, so a count read then would make the hand look like it gained
# every card it still holds (#920).
before=$(snapshot)

# The layout reflows when the drag starts, so the target is read after the
# first move, not before.
# Of a grid of points inside the target rect, up to 5 px from its edges (#1832), take
# the one nearest its centre that is at least the cancel radius from the press point
# (trap 3). The same rule as `isReleaseInCancelRadius` in `releaseCancel.ts`. The
# target is the element with that data-zone, or else the element with that data-testid.
# The step of the grid grows with the rect, so a hand of 26 cards still reads quickly.
# A point where the target's own data-zone is the nearest one wins over a point
# on a drop target nested inside it (#1044), such as a card of the core, `on-<id>`.
# No point within 6 px of a closed hand's small fan counts (#1489, #1832): the fan sits
# on top of the core and the brig, and `collisionDetection.ts` puts the hand first, so
# a drop there goes to the hand. The drag overlay sits under the pointer, so the test
# skips every element outside a data-zone. The test checks 4 px around the point too:
# dnd-kit counts the edge of a rect as inside it, and the nested target can shift a
# pixel or two when the zone grows at the drag's start.
#
# With no such point, a point on a nested drop target serves, such as a card of the
# core: a drop on a card that the drag did not hold for `PLACE_ON_HOLD_MS` lands in the
# zone. But the pointer can rest on that card from the start of the drag through the
# slow read of the target (#1832), so the answer adds a park point, the nearest point
# of the screen on a drop target that is no card: the helper rests there, which clears
# the hold, and jumps onto the card only for the release. With no point of either kind,
# the script cancels the drag and names a card to aim at instead; a target with no
# nested card takes any point of the rect, as before.
TARGET_JS="(()=>{const e=document.querySelector('[data-zone=\"$ZONE\"]')||document.querySelector('[data-testid=\"$ZONE\"]');if(!e)return 'MISSING';const r=e.getBoundingClientRect();const cx=r.x+r.width/2,cy=r.y+r.height/2;const px=$ax,py=$ay;const dead=(x,y)=>Math.hypot(x-px,y-py)<24;const zoneAt=(x,y)=>document.elementsFromPoint(x,y).map((el)=>el.closest('[data-zone]')).find(Boolean);const around=[[0,0],[-4,-4],[4,-4],[-4,4],[4,4]];const own=(x,y)=>!e.hasAttribute('data-zone')||around.every(([dx,dy])=>zoneAt(x+dx,y+dy)===e);const inside=(x,y)=>{const z=zoneAt(x,y);return !!z&&(z===e||e.contains(z))};const fans=[...document.querySelectorAll('[data-testid\$=\"-closed-fan\"][data-zone]')].filter((f)=>f!==e).map((f)=>f.getBoundingClientRect());const onFan=(x,y)=>fans.some((f)=>x>f.left-6&&x<f.right+6&&y>f.top-6&&y<f.bottom+6);const s=Math.max(4,Math.ceil(Math.sqrt(r.width*r.height/2000)));const pts=[[Math.round(cx),Math.round(cy)]];for(let x=r.x+5;x<=r.right-5;x+=s){for(let y=r.y+5;y<=r.bottom-5;y+=s)pts.push([Math.round(x),Math.round(y)])}const live=pts.filter(([x,y])=>!dead(x,y)).sort((a,b)=>Math.hypot(a[0]-cx,a[1]-cy)-Math.hypot(b[0]-cx,b[1]-cy));if(!live.length)return 'DEAD';let bestIn=null;for(const [x,y] of live){if(onFan(x,y))continue;if(own(x,y))return x+' '+y;if(!bestIn&&inside(x,y))bestIn=[x,y]}if(bestIn){const ok=(x,y)=>{const z=zoneAt(x,y);const n=z&&z.getAttribute('data-zone');return !!n&&!n.startsWith('on-')&&n!=='resolving'&&around.every(([dx,dy])=>zoneAt(x+dx,y+dy)===z)};const park=[];for(let x=8;x<innerWidth-8;x+=16){for(let y=8;y<innerHeight-8;y+=16)park.push([x,y])}park.sort((a,b)=>Math.hypot(a[0]-bestIn[0],a[1]-bestIn[1])-Math.hypot(b[0]-bestIn[0],b[1]-bestIn[1]));const p=park.find(([x,y])=>ok(x,y));return bestIn.join(' ')+(p?' '+p.join(' '):'')}const on=e.hasAttribute('data-zone')&&e.querySelector('[data-zone^=\"on-\"]');if(on)return 'NOFREE '+on.getAttribute('data-zone');return live[0].join(' ')})()"

# Both modes go through `cdp_input.sh`, which sends the press, the moves and the
# release on one connection. The helper presses, makes the first small move,
# evaluates TARGET_JS, and then moves to the point it returns and releases.
# When TARGET_JS returns a word instead of a point, it releases at the press
# point and prints the word.
#
# The mouse mode once made its last moves and the release with three
# `agent-browser` calls, about 0.5 s each. The pointer then rested on the
# target for about 1 s, longer than `PLACE_ON_HOLD_MS` (800 ms, #1029), so a
# drop on a card in the core or the brig placed the dragged card on that card
# instead of adding it to the zone (#1043). The helper releases about 50 ms
# after the last move, so the script never arms a hold, in either mode.
if [ -n "$TOUCH" ]; then
  DRAG=touch-drag
else
  DRAG=mouse-drag
fi
# The Play target (#1729), `resolving`, exists only while the pointer is above
# the line: the top of the bottom row and of the closed hand's small fan, less
# 16 px. So for it the drag first glides to a point halfway between the top of
# the screen and that line, straight above the press point, and only then reads
# TARGET_JS. A drop on it puts the card in the resolving panel, whose card has
# `data-zone="resolving"`.
VIA=()
# A card of the open arc becomes a drag only after 20 px
# (`HAND_ARC_DRAG_ACTIVATION_DISTANCE`, #1131), not after the 8 px first move,
# so the arc is still open, over the core and the brig, when TARGET_JS reads the
# table. So a drag of an arc card first glides 30 px up, which starts the drag
# and closes the arc, and only then reads TARGET_JS (#1872).
inArc=$(ev "(()=>document.querySelectorAll('[data-card-id=\"$CARD\"]')[$IDX]?.closest('[data-testid\$=\"-arc\"]')?'YES':'NO')()")
if [ "$inArc" = "YES" ]; then
  VIA=(--via-eval "(()=>'$ax $((ay - 30))')()")
fi
if [ "$ZONE" = "resolving" ]; then
  VIA=(--via-eval "(()=>{const tops=['[data-zone=\"core\"]','[data-zone=\"discard\"]','[data-testid=\"hand-closed-fan\"]'].map((s)=>document.querySelector(s)?.getBoundingClientRect()).filter((r)=>r&&r.height>0).map((r)=>r.top);if(!tops.length)return 'NONE';return $ax+' '+Math.round(Math.min(...tops)/2)})()")
fi
target=$(bash "$(dirname "$0")/cdp_input.sh" "$DRAG" "$ax" "$ay" "${VIA[@]}" --to-eval "$TARGET_JS" 2>&1 | head -1)
case "$target" in
  MISSING|DEAD|"NOFREE "*) ;;
  "$DRAG "*) target="" ;;
  *)
    echo "the $DRAG failed: $target" >&2
    exit 1 ;;
esac

if [ "$target" = "MISSING" ]; then
  echo "no element has data-zone=\"$ZONE\" or data-testid=\"$ZONE\"." >&2
  exit 1
fi

if [ "${target%% *}" = "NOFREE" ]; then
  echo "no point of $ZONE takes a drop: its cards and a closed hand's fan cover it all, so the drag was cancelled. Aim at one of its cards instead, such as ${target#NOFREE }: a drop there lands in $ZONE." >&2
  exit 1
fi

if [ "$target" = "DEAD" ]; then
  echo "every point of $ZONE is less than 24 px from the press point on $CARD, so any release there cancels the drag (#774). Drag the card out of a card list panel instead, or pick another card." >&2
  exit 1
fi

# A card in the core or the brig sits inside its own placed-card droppable (#810),
# `on-<its id>`, so the zone it is in is the next data-zone up.
# A card that shows as a sliver of the stack under a mission has no data-zone
# ancestor, so the stack's data-testid names the pile instead (#920).
# A card on top of the draw deck or the dilemma pile wraps the pile's two drop
# halves, so it has no data-zone ancestor either; the pile's data-testid names
# it, and the card is on top (#1025).
# This step takes the first copy on purpose, not the one at IDX: after a drop the
# card is unique, and after a cancelled drag of a pile's top card out of its open
# search the first copy is the one on the table, so the script prints the zone the
# card is in, `draw-pile-top` and so on, not the panel (#1919).
found=$(ev "(()=>{const e=document.querySelector('[data-card-id=\"$CARD\"]');if(!e)return 'MISSING';const pl=e.closest('[data-pile-count]');if(pl)return pl.getAttribute('data-testid')+'-top';const st=e.closest('[data-testid^=\"mission-under-\"][data-testid$=\"-stack\"]');if(st)return st.getAttribute('data-testid').replace(/-stack$/,'');let z=e.closest('[data-zone]');if(z&&z.getAttribute('data-zone')==='on-$CARD')z=z.parentElement.closest('[data-zone]');return z?z.getAttribute('data-zone'):'no zone'})()")

if [ "$found" != "MISSING" ]; then
  echo "$found"
  exit 0
fi

# The card left the DOM. Find which badge on the table gained a card, rather
# than guessing it was a mission pile - a closed hand or dilemma hand also
# takes its cards out of the DOM.
after=$(snapshot)

declare -A beforeCounts afterCounts
if [ -n "$before" ]; then
  IFS=';' read -ra parts <<< "$before"
  for p in "${parts[@]}"; do
    beforeCounts["${p%=*}"]=$(( ${beforeCounts["${p%=*}"]:-0} + ${p##*=} ))
  done
fi
if [ -n "$after" ]; then
  IFS=';' read -ra parts <<< "$after"
  for p in "${parts[@]}"; do
    afterCounts["${p%=*}"]=$(( ${afterCounts["${p%=*}"]:-0} + ${p##*=} ))
  done
fi

increased=()
for k in "${!afterCounts[@]}"; do
  b="${beforeCounts[$k]:-0}"
  a="${afterCounts[$k]}"
  if [ "$a" -gt "$b" ]; then
    increased+=("$k")
  fi
done

case "${#increased[@]}" in
  1) echo "${increased[0]}" ;;
  0) echo "card $CARD left the DOM, but no badge on the table gained a card. Could not tell where it went." ;;
  *) echo "card $CARD left the DOM, and more than one badge gained a card (${increased[*]}). Could not tell which one it went to." ;;
esac
