# 👻 Ghost Files

English | [简体中文](README.zh-CN.md)

Ghost Files turns a messy folder into a haunted detective board. Drop a folder into
the browser and, a few seconds later, exact duplicates float as ghosts, likely file
versions are tied together with red threads, and a timeline shows how each file
evolved.

- [Open the app](https://zmt18928708528-eng.github.io/ghostfiles/)
- [Load the built-in demo](https://zmt18928708528-eng.github.io/ghostfiles/?demo)
- [Watch the public demo video](https://www.youtube.com/watch?v=pBtnesDXPLY)
  (about two minutes, with English narration and captions)

## What it does

- **Ghosts 👻** are exact duplicates: files whose size and SHA-256 hash are identical.
  Each ghost floats above the copy that is suggested to keep.
- **Red threads 🧵** connect possible versions of the same file (`v1`, `v2`, `final`,
  `最终版`, `真的最终版_改`, ...), ordered left to right by modification time. They are
  heuristic suggestions based on names, sizes, and times, not proof that the files
  share a history. Threads drawn as dashed lines are linked only by similar (not
  identical) names and are marked as uncertain.
- **Click a thread** to compare two versions line by line, or **click a ghost** to
  confirm it is byte-for-byte identical to the original.
- **Timeline** shows each case on its own time axis: how the versions evolved and
  when the ghost copies appeared.
- **Image preview** shows common image formats side by side.
- **Export a report** as HTML (with a snapshot of the board), Markdown, or JSON.

## Privacy and safety

- All analysis runs locally in your browser. File contents are never uploaded.
- Ghost Files never modifies, renames, moves, or deletes your files. Reports only
  contain suggestions.
- No account, backend, external API, or AI service is needed at runtime.

## Quick start

Use the hosted app on [GitHub Pages](https://zmt18928708528-eng.github.io/ghostfiles/),
or run it locally. There is no dependency installation or build step:

```sh
git clone https://github.com/zmt18928708528-eng/ghostfiles.git
cd ghostfiles
python3 -m http.server 8000
# then open http://localhost:8000/?demo
```

Opening `index.html` directly from disk also works in most browsers. If your browser
restricts `file://` pages, use the local server above.

The interface is currently in Chinese. The main buttons are:

| Button | Meaning |
| --- | --- |
| 🎃 看演示案例 | Load the demo case (a messy graduation-project folder) |
| 📂 选择文件夹 | Choose a folder (you can also drag a folder onto the page) |
| 🧷 线索墙 | Evidence board view |
| 🕰 时间线 | Timeline view |
| 📝 导出报告 | Export a report (HTML, Markdown, or JSON) |
| ↺ 换个文件夹 | Start over with another folder |

Adding `?demo` to the URL loads the demo automatically.

## Controls

- Drag a card to move it. Drag empty space to pan; a two-finger scroll also pans.
- Pinch on a trackpad, or hold ⌘/Ctrl and scroll, to zoom. The ＋ / － / ⤢ buttons
  zoom in, zoom out, and fit everything.
- Double-click empty space to fit the whole board.
- Click a case in the left-hand case list (案件卷宗) to focus on it.
- Tick 在墙上显示无关文件 to also pin unrelated files on the board.
- Press Esc to close the details panel.

## Detection rules

| Relationship | How it is decided |
| --- | --- |
| Exact duplicate (ghost) | Files are first grouped by size. Only non-empty files that share a size with another file are hashed with SHA-256. Same size and same hash means duplicate. The copy suggested to keep is the one without a copy mark in its name, then the one modified earliest, then the one in the shallowest folder. |
| Possible version (red thread) | Version marks are stripped from the file name to get its "stem", for example `v2`, `final`, `最终版`, `真的最终版`, `(1)`, `副本`, `copy`, `_2024-03-01`, `1.2.3`, `_2`. Within one extension family (docx/doc, jpg/jpeg, ...), files whose stems are equal or spelled similarly (similarity ≥ 80%) are scored as `0.55 × name + 0.25 × size closeness + 0.2 × time closeness`. A pair is linked only if the score is ≥ 0.62. A chain with any link between only similar names is marked 疑似 (possible), and each such link is drawn dashed. |
| Never linked | Numbered series such as `IMG_2041` and `IMG_2042`, chapters such as `第2章` or `chapter 2`, and generic names such as `截图`, `README`, or `index`. |

Ignored system files and folders include `.DS_Store`, `Thumbs.db`, `desktop.ini`,
`~$` temporary files, `._*` files, `.~lock.*` files, `.git`, `.svn`, `.hg`,
`node_modules`, and `__MACOSX`.

Content comparison supports text, code, CSV, and SVG (UTF-8 or GB18030 encoded) and
common images. Binary documents such as Word and PDF are compared only by size and
modification time; their contents are not compared.

For the full pipeline, every constant, and the exact scoring formulas, see
[How Ghost Files works](docs/how-it-works.md).

## Project structure

```
index.html          Page markup; loads the scripts in dependency order
css/style.css       Styles (night detective and cork board theme)
js/util.js          Formatting, file type tables, HTML escaping
js/sha256.js        Incremental SHA-256 (hashes large files in chunks)
js/analyzer.js      Duplicate detection, file name stems, version grouping (pure logic)
js/diff.js          Myers line diff (pure logic)
js/demo.js          Demo data: a messy graduation-project folder
js/scanner.js       Reads dropped or selected folders, hashes in parallel, decodes text
js/wall.js          Evidence board (SVG layout, dragging, zooming, snapshot)
js/timeline.js      Timeline view
js/panel.js         Right-hand details panel: file info, preview, diff
js/report.js        HTML / Markdown / JSON reports
js/app.js           Page flow and event wiring
docs/               How it works (English and Chinese)
tests/              Tests (run with JavaScriptCore; no Node required)
```

## Tests

```sh
./tests/run.sh
```

The script uses the JavaScriptCore runtime that ships with macOS.

- `tests/run.js` checks SHA-256 test vectors and chunked hashing, file name stem
  rules, the end-to-end analysis of the demo data, the Myers diff (including 200
  random cases that must reconstruct both inputs), and report contents and escaping.
- `tests/ui-smoke.js` renders the board, timeline, and details panel on a minimal
  DOM stand-in (`tests/dom-shim.js`) and simulates clicks and drags.

## License

[MIT](LICENSE)
