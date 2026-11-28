#! /bin/bash

# Builds public/cards_with_processed_columns.txt from the set files of the
# LackeyCCG Star Trek 2E plugin, fetched from GitHub. These are the same files
# LackeyCCG downloads into ~/LackeyCCG/plugins/startrek2e/sets/ (see the
# plugin's updatelist.txt), so no local LackeyCCG install is needed.
#
# The Title and Subtitle columns come from data/card_titles.tsv (#1971), and the
# Requirements column, the bold runs of each dilemma, from data/dilemma_requirements.tsv (#1978).
#
# Set STARTREK2E_REF to build from another branch, tag or commit.

set -euo pipefail

ref="${STARTREK2E_REF:-playable}"
base="https://raw.githubusercontent.com/eberlems/startrek2e/${ref}/sets"
output="public/cards_with_processed_columns.txt"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

curl -fsSL "$base/Physical.txt" -o "$tmp/Physical.txt"
curl -fsSL "$base/Virtual.txt" -o "$tmp/Virtual.txt"
cat "$tmp/Physical.txt" <(tail -n +2 "$tmp/Virtual.txt") > "$tmp/lackey_cards.txt"

# split_columns.js also rewrites data/card_titles.tsv to cover the card data and prints a review
# list of the rows it added and dropped: check it, and correct an added row before you commit.
# It also drops the rows of data/dilemma_requirements.tsv whose card is gone, and prints them, the
# runs no longer in their card's text and the dilemmas with no row: correct the file before you commit.
node scripts/split_columns.js "$tmp/lackey_cards.txt" "$output"
