#!/usr/bin/env bash
#
# Stop the dev server that listens on a port, and put back next-env.d.ts.
#
# Usage: scripts/stop_dev_server.sh [port]     # port 3000 by default
#
# The trap it avoids (#3142): `pkill -f "next dev"` and `pgrep -f next-server |
# xargs kill` match the full command line of every process, and the shell that
# runs the command has that text in its own command line. The shell kills
# itself, the call ends with exit code 144, and the rest of the command never
# runs. This script never matches a process name: it finds the process that
# listens on the port, with `fuser`, `ss` or `lsof`, and stops it. The
# next-server process that listens is a child of `next dev` and of `yarn dev`,
# and both of them exit when it does.
#
# It stops only the port it is given, so a parallel agent's server on another
# port keeps running. It waits until the port is free, sends SIGKILL after 10
# seconds, and fails when the port is still in use after 15. With no server on
# the port, it says so and ends with success.
#
# `next dev` rewrites the imports of next-env.d.ts to `.next/dev/types/`. The
# script puts the committed file back when that path is its one difference,
# and leaves any other change to the file, such as one from a Next.js upgrade.
#
set -euo pipefail

port="${1:-3000}"
if ! [[ "$port" =~ ^[0-9]+$ ]]; then
  echo "stop_dev_server: the port must be a number, not '$port'." >&2
  exit 2
fi

# The PIDs of the processes that listen on the port, one per line.
listeners() {
  # The fuser of macOS takes no `-n tcp`. Its error would read as "no server", so a Mac uses lsof.
  if [ "$(uname)" != Darwin ] && command -v fuser > /dev/null 2>&1; then
    # fuser writes the PIDs to stdout and the rest to stderr; it exits 1 when
    # no process uses the port.
    fuser -n tcp "$port" 2> /dev/null | tr -s ' \t' '\n' | grep -E '^[0-9]+$' || true
  elif command -v ss > /dev/null 2>&1; then
    ss -Hltnp "sport = :$port" 2> /dev/null | grep -oE 'pid=[0-9]+' | cut -d= -f2 | sort -u || true
  elif command -v lsof > /dev/null 2>&1; then
    lsof -t -nP -iTCP:"$port" -sTCP:LISTEN 2> /dev/null || true
  else
    echo "stop_dev_server: none of fuser, ss and lsof is installed, so the script cannot find the server on port $port." >&2
    exit 1
  fi
}

restore_next_env() {
  local root
  root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  local file="$root/next-env.d.ts"
  [ -f "$file" ] || return 0
  if git -C "$root" diff --quiet HEAD -- next-env.d.ts 2> /dev/null; then
    return 0
  fi
  if sed 's#\./\.next/dev/types/#./.next/types/#g' "$file" \
    | cmp -s - <(git -C "$root" show HEAD:next-env.d.ts 2> /dev/null); then
    git -C "$root" checkout HEAD -- next-env.d.ts
    echo "Put back next-env.d.ts, which the dev server had rewritten to .next/dev/types/."
  else
    echo "Left next-env.d.ts as it is: it has a change other than the .next/dev/types/ path."
  fi
}

pids="$(listeners)"
if [ -z "$pids" ]; then
  # A tool that may not see the process prints nothing too, so ask the port itself.
  if (exec 3<> "/dev/tcp/localhost/$port") 2> /dev/null; then
    echo "stop_dev_server: port $port answers, but the script cannot find the process that listens on it." >&2
    exit 1
  fi
  echo "No server listens on port $port."
  restore_next_env
  exit 0
fi

pid_list="$(echo "$pids" | tr '\n' ' ' | sed 's/ $//')"
echo "Stopping the server on port $port (PID $pid_list)."
# shellcheck disable=SC2086
kill -TERM $pids 2> /dev/null || true

for second in $(seq 1 15); do
  sleep 1
  pids="$(listeners)"
  [ -z "$pids" ] && break
  if [ "$second" -eq 10 ]; then
    echo "Port $port is still in use after 10 seconds; sending SIGKILL."
    # shellcheck disable=SC2086
    kill -KILL $pids 2> /dev/null || true
  fi
done

if [ -n "$pids" ]; then
  echo "stop_dev_server: port $port is still in use (PID $(echo "$pids" | tr '\n' ' '))." >&2
  exit 1
fi

echo "Port $port is free."
restore_next_env
