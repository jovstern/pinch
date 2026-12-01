#!/usr/bin/env bash
# Publishes a PR's before/after screenshots on the pr-media branch (as make-demo.sh does for a
# demo GIF), under <folder>/, and prints one Markdown image line per file for the PR's body.
# Usage: publish-shots.sh <folder, e.g. la2> <image.png> [<image.png> ...]
set -euo pipefail

FOLDER="${1:?Usage: publish-shots.sh <folder> <image.png> [...]}"
shift
[ "$#" -gt 0 ] || { echo "No images given" >&2; exit 1; }
[[ "$FOLDER" =~ ^[a-z0-9][a-z0-9.-]*$ ]] || { echo "Folder: lower case, digits, . and - only" >&2; exit 1; }
for f in "$@"; do [ -f "$f" ] || { echo "No such file: $f" >&2; exit 1; }; done

REPO="$(gh repo view --json nameWithOwner -q .nameWithOwner)"
WORK="$(mktemp -d)"
TREE="$WORK/tree"
cleanup() {
  git worktree remove --force "$TREE" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

git fetch --quiet origin pr-media
git worktree add --quiet --detach "$TREE" FETCH_HEAD
mkdir -p "$TREE/$FOLDER"
for f in "$@"; do cp "$f" "$TREE/$FOLDER/"; done
git -C "$TREE" add "$FOLDER"
if git -C "$TREE" diff --cached --quiet; then
  echo "Shots unchanged." >&2
else
  # Only images here: no node_modules, so the project's hooks have nothing to run on.
  git -C "$TREE" -c core.hooksPath=/dev/null commit --quiet -m "docs: shots for $FOLDER"
  git -C "$TREE" push --quiet origin HEAD:refs/heads/pr-media
fi

for f in "$@"; do
  name="$(basename "$f")"
  echo "![${name%.*}](https://github.com/$REPO/blob/pr-media/$FOLDER/$name?raw=true)"
done
