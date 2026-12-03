---
inclusion: always
---

# Ghost Files product context

Ghost Files turns a messy folder into a haunted detective evidence board. Its
audience is people trying to understand duplicate files and confusing versions.

## Meaning of the interface

- Ghosts represent exact duplicate groups identified by SHA-256 content hashes.
- Red connections represent possible version relationships inferred from names,
  sizes, and modification times; they are suggestions, not proof of provenance.
- The timeline shows file modification times and version relationships.
- Text differences and image previews help users inspect the evidence.
- HTML, Markdown, and JSON exports provide an analysis report.

## Constraints for future changes

- Analyze files only in the user's browser; do not upload their contents.
- Do not modify, rename, move, or delete selected files.
- Keep the app usable without an account, backend, external API, or AI service.
- Keep the built-in demo available without requiring users to select files.
- Do not imply that binary Word/PDF document contents are compared; the current
  implementation only compares their metadata.
- Preserve the distinction between exact duplicates and heuristic version links.
- Escape user-controlled names and content in exports and rendered output.

This document records the current product during submission preparation. It does
not claim to be the spec used to generate the initial implementation.
