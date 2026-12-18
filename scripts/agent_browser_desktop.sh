#!/usr/bin/env bash
# Opens one page in agent-browser as a desktop with a mouse (#1022).
#
#   bash scripts/agent_browser_desktop.sh <url>
#   bash scripts/agent_browser_desktop.sh 'http://localhost:3000/decks/practice?fixture=1&reset=1'
#   bash scripts/agent_browser_desktop.sh 'http://localhost:3000/decks/practice?fixture=piles&reset=1&menu=0'
#   bash scripts/agent_browser_desktop.sh 'http://localhost:3000/decks/practice?fixture=attempt&reset=1&menu=0'
#
# A check of the hand, or of a drag from it, opens `?fixture=piles`, the fixture
# that deals a hand (#1116). A check of an attempt opens `?fixture=attempt`, the
# same table with an attempt in progress at Bilana System (#1169).
#   bash scripts/agent_browser_desktop.sh --screen 1920x1080 '<url>'
#
# `--screen WxH` also gives the browser a screen of that size (#1035), with the
# launch flag `--screen-info={WxH}`. Headless Chromium reports a screen of
# 800x600 otherwise, so a fullscreen table cannot grow past that. The script
# then prints `screen = <width>x<height>` too. A screen size set with the CDP
# command `Emulation.setDeviceMetricsOverride` ends when its CDP session ends,
# so the launch flag is the only way that lasts.
#
# Headless Chromium has no pointer device, so `(pointer: fine)` does not match.
# The practice table then draws its touch layout: `useFinePointer` returns
# false, and the CSS `[@media(pointer:fine)]` rules of `CardPreview` do not
# apply. A check of a desktop feature sees the wrong layout.
#
# This script starts Chromium with the Blink settings
# `primaryPointerType=4,availablePointerTypes=4` (4 is a fine pointer) and
# `primaryHoverType=2,availableHoverTypes=2` (2 is a pointer that hovers). The
# settings change the device the browser reports, so JavaScript and CSS media
# queries agree.
#
# `--blink-settings` takes its settings separated by commas. Chrome applies only
# the first setting of a list separated by semicolons, and only the last of two
# `--blink-settings` flags. agent-browser splits `--args` on every comma, so the
# flag cannot go through `--args`. The script writes a small wrapper around the
# browser that adds the flag, and starts agent-browser with
# `--executable-path` set to the wrapper (#375). The browser is
# `$AGENT_BROWSER_EXECUTABLE_PATH`, or else the first of `google-chrome`,
# `chromium` and `chromium-browser` on the PATH. Do not patch `window.matchMedia` with `--init-script` instead:
# that changes what JavaScript sees and nothing else, so CSS still sees
# `pointer: none`, and the page draws a layout no real device draws.
#
# Tailwind 4 applies a `hover:` class only under `@media (hover: hover)`
# (#375), so without the hover settings no hover state of the page shows.
#
# agent-browser runs a daemon and a browser for each session, and launch
# options such as `--args` apply only when the session's browser starts. With a
# browser already running, they are ignored. So this script first closes the
# caller's session: `$AGENT_BROWSER_SESSION`, or `default` when it is unset.
# Any earlier page state of that session is gone. Other sessions stay open, so
# agents that run at the same time, each in its own session, do not close each
# other's page (#2396). The wrapper below is one file per session too.
#
# Every later `npx agent-browser ...` command in the same session,
# `practice_drag.sh` too, talks to the same daemon and stays in desktop mode.
# To go back to the touch layout, run `npx agent-browser close` in that session
# and open the page again without this script.
#
# After the load the script prints `pointer: fine = <true|false>` and
# `hover: hover = <true|false>`, and exits 1 when either is false.
set -u

SCREEN=""
if [ "${1:-}" = "--screen" ]; then
  SCREEN="${2:-}"
  shift 2
  if ! [[ "$SCREEN" =~ ^[0-9]+x[0-9]+$ ]]; then
    echo "--screen takes a size such as 1920x1080" >&2
    exit 2
  fi
fi
URL="${1:-}"
if [ -z "$URL" ]; then
  echo "usage: bash scripts/agent_browser_desktop.sh [--screen WxH] <url>" >&2
  exit 2
fi

BROWSER="${AGENT_BROWSER_EXECUTABLE_PATH:-}"
if [ -z "$BROWSER" ]; then
  BROWSER=$(command -v google-chrome || command -v chromium || command -v chromium-browser || true)
fi
if [ -z "$BROWSER" ]; then
  echo "No Chrome found. Set AGENT_BROWSER_EXECUTABLE_PATH to the browser agent-browser uses." >&2
  exit 1
fi
SESSION="${AGENT_BROWSER_SESSION:-default}"
WRAPPER="${TMPDIR:-/tmp}/agent-browser-desktop-chrome-$(printf '%s' "$SESSION" | tr -c 'A-Za-z0-9_.-' '_')"
cat > "$WRAPPER" <<WRAPPER_EOF
#!/usr/bin/env bash
exec "$BROWSER" '--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2' "\$@"
WRAPPER_EOF
chmod +x "$WRAPPER"

# The `--args` value is split on commas, so a comma separates two flags, and no
# flag may hold a comma of its own.
ARGS=()
if [ -n "$SCREEN" ]; then
  ARGS=(--args "--screen-info={$SCREEN}")
fi

npx agent-browser close >/dev/null 2>&1

if ! npx agent-browser --executable-path "$WRAPPER" "${ARGS[@]}" open "$URL"; then
  echo "agent-browser could not open $URL" >&2
  exit 1
fi
npx agent-browser wait --load load >/dev/null 2>&1

FINE=$(npx agent-browser eval "matchMedia('(pointer: fine)').matches" 2>&1 | tail -1 | tr -d '"')
echo "pointer: fine = $FINE"
HOVER=$(npx agent-browser eval "matchMedia('(hover: hover)').matches" 2>&1 | tail -1 | tr -d '"')
echo "hover: hover = $HOVER"
if [ -n "$SCREEN" ]; then
  SIZE=$(npx agent-browser eval "screen.width+'x'+screen.height" 2>&1 | tail -1 | tr -d '"')
  echo "screen = $SIZE"
  if [ "$SIZE" != "$SCREEN" ]; then
    echo "The browser did not take the screen size $SCREEN." >&2
    exit 1
  fi
fi
if [ "$FINE" != "true" ]; then
  echo "The page does not see a fine pointer, so it draws the touch layout." >&2
  exit 1
fi
if [ "$HOVER" != "true" ]; then
  echo "The page does not see a pointer that hovers, so no hover: class applies." >&2
  exit 1
fi
