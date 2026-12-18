#!/usr/bin/env bash
#
# Make a second checkout of the repository, a git worktree on a new branch from
# origin/main, with a working copy of node_modules, in one command.
#
# Usage: scripts/worktree.sh <branch> <dir>
#
# Run it from the main checkout. It does not run `yarn install`: it copies the
# main checkout's node_modules with `cp -al`, hardlinks, so the copy is fast and
# takes no disk space.
#
# The trap it avoids (#2395): the container snapshot of a cloud session ships
# `node_modules/node_modules`, an absolute symlink to the main checkout's own
# node_modules. `cp -al` copies a symlink as a symlink, so in the worktree the
# link still points at the main checkout. Jest's `moduleDirectories` then finds
# a second React, and every practice-table test fails with
# "Cannot read properties of null (reading 'useCallback')". The script removes,
# in the copy, every symlink that resolves to the main checkout's node_modules,
# and lists any other absolute link into the main checkout without removing it.
# `jest.globalSetup.ts` stops a Jest run in a checkout that still has the link.
#
# The copy shares inodes with the main checkout: an in-place edit of a file
# inside node_modules (patch-package, a postinstall) shows in every checkout.
#
# The script fails, and changes nothing, when the branch or the directory
# already exists. It never deletes or resets a worktree.
#
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "Usage: $0 <branch> <dir>" >&2
  exit 2
fi

branch="$1"
dir="$2"

main="$(git rev-parse --show-toplevel)"

if [ ! -d "$main/node_modules" ]; then
  echo "error: $main/node_modules does not exist; nothing to copy." >&2
  exit 1
fi
if [ -e "$dir" ]; then
  echo "error: $dir already exists." >&2
  exit 1
fi
if git -C "$main" show-ref --verify --quiet "refs/heads/$branch"; then
  echo "error: the branch $branch already exists." >&2
  exit 1
fi

git -C "$main" fetch --quiet origin
git -C "$main" worktree add --quiet -b "$branch" "$dir" origin/main

wt="$(cd "$dir" && pwd -P)"
cp -al "$main/node_modules" "$wt/node_modules"

main_nm="$(realpath "$main/node_modules")"
main_real="$(realpath "$main")"

# Remove every link that resolves to the main checkout's node_modules itself.
removed=0
while IFS= read -r -d '' link; do
  if [ "$(realpath -m "$link")" = "$main_nm" ]; then
    rm "$link"
    echo "Removed $link, a link to $main_nm."
    removed=$((removed + 1))
  fi
done < <(find "$wt/node_modules" -type l -print0)

# List the other absolute links into the main checkout: not known to be harmless.
while IFS= read -r -d '' link; do
  target="$(readlink "$link")"
  case "$target" in
    "$main"/* | "$main_real"/*)
      echo "warning: $link points into the main checkout: $target" >&2
      ;;
  esac
done < <(find "$wt/node_modules" -type l -lname '/*' -print0)

echo "Worktree $wt on branch $branch, node_modules copied with hardlinks ($removed link(s) removed)."
