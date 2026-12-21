#!/usr/bin/env bash
# Reproducible release zip (spec 0035, A15): the zip built from the working
# tree and the one built from a copy of it whose files carry other dates and
# permissions, with SOURCE_DATE_EPOCH set to the date of the last commit, are
# byte for byte the same.
# The copy below repeats the inclusion list of scripts/build-release-zip.sh:
# keep both in step (a missing path makes the copy fail, not pass).
# Usage: bash tests/zip/reproducible.test.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/radplapag-zip-reproducible.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

sha() {
	if command -v sha256sum >/dev/null 2>&1; then
		sha256sum "$1" | cut -d' ' -f1
	else
		shasum -a 256 "$1" | cut -d' ' -f1
	fi
}

# Working tree: SOURCE_DATE_EPOCH comes from git.
env -u SOURCE_DATE_EPOCH bash "$ROOT/scripts/build-release-zip.sh" --output "$WORK/first.zip" >/dev/null

# Copy of the files the zip takes, with other dates and permissions. The copy
# is not a git repository, so the date of the last commit is passed in.
COPY="$WORK/copy"
mkdir -p "$COPY/scripts" "$COPY/player" "$COPY/blocks"
cp "$ROOT/scripts/build-release-zip.sh" "$COPY/scripts/"
cp "$ROOT/radio-player-page.php" "$ROOT/readme.txt" "$ROOT/uninstall.php" "$COPY/"
cp -R "$ROOT/includes" "$ROOT/admin" "$COPY/"
cp -R "$ROOT/player/dist" "$COPY/player/"
for block in schedule programs-list now-playing player; do
	mkdir -p "$COPY/blocks/$block"
	cp "$ROOT/blocks/$block/block.json" "$ROOT/blocks/$block/render.php" "$COPY/blocks/$block/"
	cp -R "$ROOT/blocks/$block/build" "$COPY/blocks/$block/"
done
find "$COPY" -exec touch -t 200001020304.05 {} +
chmod -R go-rwx "$COPY"
SOURCE_DATE_EPOCH="$(git -C "$ROOT" log -1 --format=%ct)" \
	bash "$COPY/scripts/build-release-zip.sh" --output "$WORK/second.zip" >/dev/null

if [ "$(sha "$WORK/first.zip")" != "$(sha "$WORK/second.zip")" ]; then
	echo "  ✗ the two builds differ"
	diff <(unzip -Z -v "$WORK/first.zip") <(unzip -Z -v "$WORK/second.zip") | head -40
	exit 1
fi
echo "  ✓ two builds with other file dates and permissions give the same zip"
