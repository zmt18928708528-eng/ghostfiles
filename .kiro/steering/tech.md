---
inclusion: always
---

# Technical context for future Kiro work

## Stack and entry points

- Plain HTML, CSS, JavaScript, and SVG. No package installation or build step.
- `index.html` loads the scripts in dependency order; keep relative asset paths
  compatible with a GitHub Pages project site.
- `js/scanner.js` reads browser-selected files; `js/sha256.js` provides incremental
  hashing; `js/analyzer.js` detects duplicates and groups possible versions.
- `js/diff.js` implements line comparison; `js/wall.js`, `js/timeline.js`, and
  `js/panel.js` render the investigation views.
- `js/report.js` exports reports; `js/demo.js` supplies the sample case;
  `js/app.js` coordinates the interface.

## Run and verify

Run `python3 -m http.server 8000` from the repository and open
`http://localhost:8000/?demo` for the built-in sample.

Run `./tests/run.sh` on macOS. It uses the system JavaScriptCore runtime. The
submission-preparation verification passed 1,781 logic checks and 30 DOM smoke
checks. These checks do not establish support for every browser or format.

For changes to scanning, grouping, diffing, or export behavior, run the relevant
existing checks and inspect the demo flow in a real browser. Preserve chunked
hashing and candidate grouping by file size to limit memory use.

## Repository hygiene

- Keep `.kiro/` tracked and never add it to `.gitignore`.
- Do not commit credentials, original personal folders, or local generated reports.
- Preserve the MIT license and distinguish current capabilities from future plans.
- If adding documentation after implementation, describe its actual provenance.

This context was added during submission preparation, not before the initial build.
