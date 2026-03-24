#!/usr/bin/env bash
set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUTPUT_NAME="SYSTEM_DESCRIPTION_UI.docx"
if ! command -v pandoc &>/dev/null; then
  echo "Pandoc is required. Install it e.g. with: sudo apt install pandoc"
  exit 1
fi
pandoc "${SCRIPT_DIR}/SYSTEM_DESCRIPTION_UI.md" -o "${SCRIPT_DIR}/${OUTPUT_NAME}" --toc --toc-depth=3
echo "Generated: ${SCRIPT_DIR}/${OUTPUT_NAME}"
