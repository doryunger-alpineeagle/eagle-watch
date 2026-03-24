#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REF_FILE="${SCRIPT_DIR}/reference.docx"

if [ -z "$1" ]; then
  echo "Usage: $0 <markdown-file> [output-file]"
  echo "Example: $0 Manual/OPERATOR_MANUAL.md"
  exit 1
fi

MD_FILE="$1"
if [[ ! "$MD_FILE" = /* ]]; then
  MD_FILE="${SCRIPT_DIR}/${MD_FILE}"
fi

if [ ! -f "${MD_FILE}" ]; then
  echo "Error: File not found: ${MD_FILE}"
  exit 1
fi

if [ -n "$2" ]; then
  OUTPUT_FILE="$2"
else
  OUTPUT_FILE="${MD_FILE%.md}.docx"
fi

if ! command -v pandoc &>/dev/null; then
  echo "Pandoc is required. Install it with: sudo apt install pandoc"
  exit 1
fi

echo "Converting: ${MD_FILE}"
echo "Output:     ${OUTPUT_FILE}"

pandoc "${MD_FILE}" -o "${OUTPUT_FILE}" --reference-doc="${REF_FILE}"

echo "Generated: ${OUTPUT_FILE}"
