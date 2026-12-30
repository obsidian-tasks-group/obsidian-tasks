#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "$SCRIPT_DIR/.." && pwd)"

CONFIG_FILE="$REPO_ROOT/eslint.config.mjs"
LINT_FILE="$REPO_ROOT/lint.txt"
TARGET_ON="const on_or_off = 1;"
TARGET_OFF="const on_or_off = 0;"

if [[ ! -f "$CONFIG_FILE" ]]; then
    echo "Error: $CONFIG_FILE not found" >&2
    exit 1
fi

current_line="$(grep -E '^const on_or_off = [01];$' "$CONFIG_FILE" || true)"

if [[ -z "$current_line" ]]; then
    echo "Error: could not find expected 'const on_or_off = 0;' or 'const on_or_off = 1;' line in $CONFIG_FILE" >&2
    exit 1
fi

replace_in_file() {
    local from="$1"
    local to="$2"

    FROM="$from" TO="$to" FILE="$CONFIG_FILE" node -e "
const fs = require('node:fs');

const file = process.env.FILE;
const from = process.env.FROM;
const to = process.env.TO;

if (!file || !from || !to) {
    console.error('Missing required environment variables for replacement');
    process.exit(1);
}

const text = fs.readFileSync(file, 'utf8');
const updated = text.replace(from, to);

if (updated === text) {
    process.exit(2);
}

fs.writeFileSync(file, updated, 'utf8');
"
}

restore_config() {
    if grep -qF "$TARGET_ON" "$CONFIG_FILE"; then
        replace_in_file "$TARGET_ON" "$TARGET_OFF" || true
    fi
}

trap restore_config EXIT

if grep -qF "$TARGET_OFF" "$CONFIG_FILE"; then
    replace_in_file "$TARGET_OFF" "$TARGET_ON"
elif ! grep -qF "$TARGET_ON" "$CONFIG_FILE"; then
    echo "Error: unable to switch $CONFIG_FILE to lint-tracking mode" >&2
    exit 1
fi

cd "$REPO_ROOT"
yarn lint:no-fix 2>&1 | grep -vE '^Done in [0-9]+(\.[0-9]+)?s\.$' > "$LINT_FILE"
grep problems "$LINT_FILE"
