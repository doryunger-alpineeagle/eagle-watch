# GCS Frontend Context Documentation

This folder contains all architectural, design, and contextual documentation for the GCS Frontend module.

## Purpose

The GCS Frontend is a React application that displays processed data, manages real-time WebSocket communication, and provides the user interface for the Ground Control Station. This context folder centralizes all documentation related to this module to optimize LLM module functionality.

## Folder Structure

- `ARCHITECTURE.md` - Component architecture, Redux store structure, WebSocket integration, map configuration
- `CHANGELOG.md` - History of changes, modifications, and updates
- `DESIGN_DECISIONS.md` - Rationale behind UI/UX choices, state management patterns, component design
- `API_CONTRACTS.md` - WebSocket message formats, component interfaces, Redux action contracts
- `SYSTEM_DESCRIPTION_UI.md` - System description document for UI features (production app only; editable Markdown, convertible to DOCX via Pandoc)
- `SILVUS_NODE_ASSIGNMENT.md` - How Silvus radio nodes are assigned to agents (manual mapping, SE{n} convention, distance fallback)
- `DIAGRAMS/` - Visual representations (component hierarchy, data flow, state management)
- `NOTES.md` - Additional notes, known issues, workarounds, UI/UX considerations

## Usage

When working on the GCS Frontend:
1. Check this folder first for relevant documentation
2. Update or create documentation here instead of adding inline comments to code
3. Keep code files clean and focused on implementation
4. Reference this documentation when making architectural changes

## Converting SYSTEM_DESCRIPTION_UI.md to DOCX

The SDD is Markdown. To generate a DOCX (e.g. for Word): install [Pandoc](https://pandoc.org/) then run from repo root:

```bash
./gcs_fe/context/build-docx.sh
```

Or manually: `pandoc gcs_fe/context/SYSTEM_DESCRIPTION_UI.md -o gcs_fe/context/SYSTEM_DESCRIPTION_UI.docx --toc --toc-depth=3`

## Related Documentation

- `../../docs/SYSTEM_DESCRIPTION_UI.md` — System Description Document (SDD); convertible to DOCX via `../../docs/build-docx.sh`

- Main README: `../README.md`
