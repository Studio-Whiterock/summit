#!/usr/bin/env bash
# Re-vendor the tailored-resume skill at a given git ref and record the commit it came from.
# Usage: scripts/update-skill.sh <ref>   (branch, tag or commit; default: main)
set -euo pipefail

ref=${1:-main}
repo=https://github.com/emrekgn/tailored-resume-skill.git
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

git clone --quiet "$repo" "$tmp/skill"
git -C "$tmp/skill" checkout --quiet "$ref"
src="$tmp/skill/skills/tailored-resume"

cp "$src/SKILL.md" "$root/skill/SKILL.md"
cp "$src/references/format.md" "$root/skill/format.md"
cp "$src/assets/facts-template.md" "$root/skill/facts-template.md"
cp "$src/assets/example-resume.md" "$root/skill/example-resume.md"
cp "$tmp/skill/LICENSE" "$root/skill/LICENSE"
git -C "$tmp/skill" rev-parse HEAD > "$root/skill/SKILL_COMMIT"

echo "skill/ now at $(cat "$root/skill/SKILL_COMMIT")"
