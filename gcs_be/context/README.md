# GCS Backend Context Documentation

This folder contains all architectural, design, and contextual documentation for the GCS Backend module.

## Purpose

The GCS Backend serves as the communication and storage layer, managing Redis-based pub/sub messaging, WebSocket connections, and data flow between the ROS2 bridge and frontend. This context folder centralizes all documentation related to this module to optimize LLM module functionality.

## Folder Structure

- `ARCHITECTURE.md` - System architecture, Redis channel structure, WebSocket handling, data flow
- `CHANGELOG.md` - History of changes, modifications, and updates
- `DESIGN_DECISIONS.md` - Rationale behind architectural choices, Redis patterns, WebSocket design
- `API_CONTRACTS.md` - WebSocket message formats, REST API endpoints, Redis channel contracts
- `DIAGRAMS/` - Visual representations (architecture diagrams, sequence diagrams, data flow)
- `NOTES.md` - Additional notes, known issues, workarounds, performance considerations

## Usage

When working on the GCS Backend:
1. Check this folder first for relevant documentation
2. Update or create documentation here instead of adding inline comments to code
3. Keep code files clean and focused on implementation
4. Reference this documentation when making architectural changes

## Related Documentation

- Main README: `../../README.md`
