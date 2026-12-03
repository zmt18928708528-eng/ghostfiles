# How Ghost Files works

English | [简体中文](how-it-works.zh-CN.md) · Back to [README](../README.md)

This document walks through the processing pipeline, the module responsibilities,
and every detection rule as it is implemented in `js/`. All numbers below are taken
from the code. If the code changes, this document should change with it.

Everything happens in the browser. No step uploads, modifies, renames, moves, or
deletes a file.

## 1. Pipeline overview

```
 folder picker      drag and drop        demo (?demo or 🎃 button)
 fromFileList()     fromDataTransfer()   GF.demo.files -> File objects
        \                 |                   /
         +------> ignore system files and folders <------+
                          |
                  strip the shared root folder
                          |
            records sorted by path, ids f0, f1, ...
                          |
                  analyzer.prepare()      name parts, stem, family, copy mark
                          |
                  analyzer.needsHash()    only non-empty files that share a size
                          |
                  scanner.hashAll()       SHA-256, 4 files in parallel
                          |
                  analyzer.analyze()      duplicates -> versions -> cases -> stats
                          |
                  analyzer.index()        lookup maps
                          |
          render stats, case list, board (wall.js), timeline
                          |
          on demand: details panel, diff, report export
```

Step by step (`runAnalysis` in `js/app.js`):

1. **Input.** Files come from one of three sources:
   - The folder picker (`scanner.fromFileList`), which uses each file's
     `webkitRelativePath`.
   - Drag and drop (`scanner.fromDataTransfer`), which walks directory entries one
     directory at a time to avoid opening too many file handles at once. If the
     browser provides no directory entries, it falls back to the plain file list.
   - The demo (`loadDemo`), which turns the in-memory files from `js/demo.js` into
     `File` objects with fixed modification times.
2. **Ignore system files.** `scanner.filterEntries` (or the drag-and-drop walker)
   drops ignored files and folders and keeps their paths in a `skipped` list. The
   HTML and Markdown reports show only the count; the JSON report lists the paths. See [section 2](#2-ignored-files-and-folders).
3. **Strip the shared root folder.** `scanner.rootLabel` returns the first path
   segment if every path contains a `/` and starts with that same segment. That
   segment becomes the folder name shown in the header and is removed from every
   path, so cards show paths relative to the folder.
4. **Build records.** Each file becomes `{ id, path, name, size, mtime, file }`, where
   `mtime` is the file's `lastModified`. Records are sorted by path and renumbered
   `f0`, `f1`, ... so results are stable for the same folder.
5. **Prepare** (`analyzer.prepare`). See [section 3](#3-file-name-parsing).
6. **Choose files to hash** (`analyzer.needsHash`). Only files with size > 0 that share
   their exact size with at least one other file can be duplicates, so only those
   are hashed. Every other file is never read for hashing.
7. **Hash** (`scanner.hashAll`). See [section 4](#4-hashing).
8. **Analyze** (`analyzer.analyze`): exact duplicates, then version links among the
   remaining distinct contents, then cases, singles, empty files, and stats. See
   sections [5](#5-exact-duplicates-ghosts) to [7](#7-cases-singles-empty-files-and-stats).
9. **Index** (`analyzer.index`) adds lookup maps: `vgById`, `dgById`, `caseById`, and
   `caseOf` (file id to case id, for both representatives and their ghosts).
10. **Render.** The sidebar shows stats and the case list; `GF.Wall` and
    `GF.Timeline` draw the board and the timeline. If there are no cases but there are
    unrelated files, the "show unrelated files" toggle is switched on automatically
    so the board is not empty.
11. **On demand.** Clicking a card, ghost, or thread opens the details panel
    ([section 8](#8-viewing-and-comparing-files)). Exporting builds a report
    ([section 9](#9-reports)).

Only one analysis or export runs at a time (`state.busy`).

## 2. Ignored files and folders

From `js/scanner.js`:

| Kind | Rule |
| --- | --- |
| Folders (any path segment) | `.git`, `.svn`, `.hg`, `node_modules`, `__MACOSX`, `.Trashes`, `.Spotlight-V100`, `.fseventsd`, `.TemporaryItems` |
| File names | `.DS_Store`, `Thumbs.db`, `desktop.ini`, `Icon\r`, `.localized` |
| File name prefixes | `~$` (Office lock files), `._` (macOS resource forks), `.~lock.` (LibreOffice lock files) |

## 3. File name parsing

`analyzer.prepare` adds these fields to each record:

| Field | Meaning |
| --- | --- |
| `stem`, `ext` | `splitName`: split at the last `.`. A leading dot (`.bashrc`) or a trailing dot means no extension. The extension is lowercased. |
| `family` | `extFamily(ext)`: related extensions share one family (table below). Version links are only searched within one family. |
| `base`, `baseKey` | The normalized stem (below). `base` keeps the original case; `baseKey` is lowercase and is used for matching. |
| `tokens`, `tag` | The version marks that were stripped, in their original order; `tag` is the tokens joined with spaces and is shown as the "version mark". |
| `hasCopyMark` | True if any token is a copy mark: `(n)`, `[n]`, `副本`, `拷贝`, `复制`, `复制件` (optionally prefixed by `的`), or `copy`. |
| `depth`, `dir` | Number of path segments, and the folder part of the path. |

Extension families (`EXT_FAMILY`; any extension not listed is its own family):

| Extensions | Family |
| --- | --- |
| `jpeg`, `jfif` | `jpg` |
| `tif` | `tiff` |
| `htm` | `html` |
| `docx`, `wps` | `doc` |
| `xlsx`, `et` | `xls` |
| `pptx`, `dps` | `ppt` |
| `markdown` | `md` |
| `yml` | `yaml` |
| `mpeg` | `mpg` |

### Stem normalization

`normalizeStem` applies Unicode NFKC normalization and trims the stem, then repeatedly
strips one version mark at a time (at most 12 rounds). Separators are whitespace,
`_`, `-`, `.`, `·`, `,`, `，`, and `、`. A rule only applies if something non-empty
remains after the mark is removed, so a file named just `final` keeps its name.

Each round tries, in this order:

1. **Suffix rules**, first match wins:
   - Numbered copies: `(1)`, `[2]` (1 to 3 digits).
   - Chinese copy marks: `副本`, `拷贝`, `复制`, `复制件`, optionally prefixed by `的`
     and followed by a number.
   - `copy`, optionally followed by a number.
   - Version numbers: `v2`, `ver 3`, `version 1.2`, `v2b`.
   - English words: `final`, `new`, `old`, `draft`, `backup`, `bak`, `latest`,
     `edited`, `edit`, `revised`, `rev`/`rev2`, `r1`/`r12`, `updated`, `update`,
     `fixed`, `orig`, `original`, `tmp`, `temp`, `wip`.
   - Chinese version words, optionally prefixed by `真的`, `真·`, `真正`/`真正的`,
     `绝对`, or `最最`: `最终`/`最终版`, `最后版`/`最后一版`, `终版`, `终稿`, `定稿`,
     `修改`/`修改版`, `修订`/`修订版`, `修正`/`修正版`, `更新`/`更新版`, `确认`/`确认版`,
     `新版`, `旧版`, `最新`/`最新版`, `草稿`, `初稿`, `二稿`, `三稿`, `备份`, `改`/`改版`,
     and ordinal forms such as `第3版`, `二稿`, `第2次修改`.
   - Dates with an optional time: `_2024-03-01`, `20240301`, `2024年3月1日`,
     `2024-03-01 14-30`. The year must start with 19 or 20.
   - Dotted version numbers with 2 to 4 parts: `1.2`, `2.0.1`.

   The English suffix rules (copy, version numbers, words) need a non-alphanumeric
   character before the mark, so `renew` or `dev2` are left alone.
2. **Small trailing number**: a separator followed by 1 or 2 digits, as in
   `report_2`. It is **not** stripped when the text before it ends with a series
   word: `chapter`, `part`, `lesson`, `episode`, `ep`, `page`, `section`, `sec`,
   `unit`, `week`, `day`, `lecture`, `lec`, `ch`, `no`, `step`, `level`, `第`, `章`,
   `节`, `课`, `周`, `集`, `讲`, `篇`, `期`, `单元`. Chapter 2 is not a new version of
   chapter 1.
3. **Prefix rules**: `copy of`, `副本`, `新建`, `final`, `最终`/`最终版`, `new`, `old`,
   `draft`, or a leading date, followed by a separator.

Finally, runs of separators are collapsed to one space to form `base`, and
`baseKey = base.toLowerCase()`.

Examples: `毕业论文_真的最终版_改` gives base `毕业论文` with tokens `真的最终版 改`;
`report (1)` gives `report` with token `(1)` and a copy mark.

### Generic names

`isGenericKey` returns true, and the file is never considered for version links, if:

- the key is shorter than 2 characters, or
- the key is in the `GENERIC` word list (for example `screenshot`, `截图`, `img`,
  `photo`, `scan`, `untitled`, `未命名`, `新建文本文档`, `document`, `index`, `readme`,
  `main`, `package`, `license`, `app`, `test`, `utils`, `data`, `output`, `log`,
  `cover`, `logo`, `icon`, `微信图片`, `notes`; see `js/analyzer.js` for the full list),
  or
- after removing digits and separators and the words `at`, `of`, `am`, `pm`, what
  remains is empty, shorter than 2 characters, or generic. This catches names such
  as `Screenshot 2024-03-01 at 10.00.00` and `IMG_2041`.

## 4. Hashing

From `js/scanner.js`:

- `hashAll` runs **4** workers in parallel. Progress is reported in bytes, and the
  progress bar is updated at most once every 80 ms.
- `hashFile` uses `crypto.subtle.digest('SHA-256', ...)` when it is available and
  the file is at most **64 MB** (`SUBTLE_LIMIT = 64 * 1024 * 1024`). This reads the
  whole file into memory once.
- Larger files, or pages where `crypto.subtle` is unavailable (such as some
  `file://` pages), use the incremental `GF.Sha256` from `js/sha256.js`, reading
  **4 MB** slices (`CHUNK = 4 * 1024 * 1024`) one at a time, so a large file is never
  held in memory in full.
- If a file cannot be read, it is marked `hashError` and has no hash, so it cannot
  be part of a duplicate group.

## 5. Exact duplicates (ghosts)

`analyzer.findDuplicates`:

1. Group records by `size + ':' + hash`. Files without a hash or with size 0 are
   skipped.
2. Groups with at least 2 files are duplicate groups. Within a group, files are
   sorted by the keep order:
   1. no copy mark before a copy mark (`hasCopyMark`),
   2. earlier modification time,
   3. shallower path (`depth`),
   4. path in string order.
3. The first file is the **keep** file (`keepId`); the others are **ghosts**
   (`ghostIds`).
4. `wasted = size × (number of files − 1)`, the space freed by deleting the ghosts.
5. Groups are sorted by `wasted`, largest first, and numbered `d0`, `d1`, ...

Duplicates are exact: same size and same SHA-256. They are kept separate from the
version heuristics below.

## 6. Version links (red threads)

`analyzer.findVersions` only sees **representatives**: every non-empty file that is
not a ghost. Each distinct content is considered once, and its ghosts follow it.

### 6.1 Bucketing

Representatives with a generic `baseKey` are skipped. The rest are put into buckets
by `family`, then by `baseKey`.

### 6.2 Fuzzy stem merge

Within one family, different keys are merged with union-find when they look like
spelling variants of each other. A pair of keys `a`, `b` is merged only if all of
these hold:

- the family has at most **1500** distinct keys (`MAX_FUZZY_KEYS`); above that,
  fuzzy merging is skipped for the family and only exact key matches are used,
- both keys are at least **4** characters long,
- their lengths differ by at most 20%, that is `|len(a) − len(b)| / max ≤ 1 − 0.8`
  (a quick pre-check),
- they do not differ only in digits (digit runs are replaced by `#` and compared),
  so `IMG_2041` and `IMG_2042` never merge,
- `nameSimilarity(a, b) = 1 − levenshtein(a, b) / max(len(a), len(b))` is at least
  **0.8** (`FUZZY_NAME_THRESHOLD`).

Each merged set of keys becomes a cluster of files.

### 6.3 Pairwise scoring

For each cluster with at least 2 files (only the first **300** files are used,
`MAX_CLUSTER`), every pair of files `a`, `b` is scored with `scorePair`:

```
nameScore = 1                              if a.baseKey == b.baseKey
          = nameSimilarity(a.baseKey, b.baseKey)   otherwise
sizeScore = min(a.size, b.size) / max(a.size, b.size, 1)
            (1 if both sizes are 0)
days      = |a.mtime − b.mtime| / 86 400 000 ms
timeScore = 1 / (1 + days / 30)

score = 0.55 × nameScore + 0.25 × sizeScore + 0.2 × timeScore
```

A pair is linked if `score ≥ 0.62` (`PAIR_THRESHOLD`). Links are joined with
union-find, so a chain can contain two files that would not pass on their own if
each is linked to a file between them.

To give a sense of scale: with identical stems, the name part alone contributes
0.55, so size and time only need to add 0.07. With a fuzzy name at the minimum 0.8
similarity, the name part contributes 0.44 and size and time must add 0.18.

### 6.4 Building version groups

For each connected component with at least 2 files:

- members are sorted by modification time, then by path,
- an **edge** is created between each pair of consecutive members, with its own
  `scorePair` result (`score`, `nameScore`, `sizeScore`, `timeScore`),
- an edge is **fuzzy** when its `nameScore < 1`, and each fuzzy edge is drawn
  as a dashed thread on the board and the timeline, with its board label reading
  `疑似 N%` instead of `相似 N%`; the group is fuzzy (labelled 疑似 in the case
  list, board zone, and reports) if any edge is fuzzy, while its exact-name edges
  stay solid,
- the last member is the **latest** version (`latestId`), suggested to keep,
- the title is the most common `base + '.' + ext` among the members,
- `start` and `end` are the first and last modification times.

Groups are sorted by member count, largest first, then by start time, and numbered
`v0`, `v1`, ...

## 7. Cases, singles, empty files, and stats

`analyzer.analyze` combines the results:

- **Version cases** come first, one per version group. A version case absorbs the
  duplicate groups of its members: if a member is the keep file of a duplicate
  group, that group's ghosts belong to the case and are counted in `ghostCount`.
- **Duplicate cases** follow, one for each duplicate group whose keep file is not
  already in a version case. Its title is the keep file's name.
- Cases are numbered `c0`, `c1`, ... with a 1-based display number `no`.
- **Singles** are non-empty files that belong to no case. They appear on the board
  only when the toggle is on.
- **Empty files** (size 0) are never hashed or linked, and are listed separately.
- **Stats**: `totalFiles`, `totalBytes`, `dupGroups`, `ghostFiles`, `wastedBytes`,
  `versionGroups`, `versionFiles`, `singles`, `emptyFiles`, `hashedFiles`.

On the board, each file shows at most 3 ghosts; extra ghosts are collapsed into a
"+N" ghost that opens the file's details. At most 400 unrelated files are drawn.

## 8. Viewing and comparing files

The details panel (`js/panel.js`) shows a file's role (ghost, version *n* of *m*,
original with ghosts, empty file, or unrelated), size, time, type, version mark,
case, and SHA-256. If no hash was computed, the panel explains that no other file
had the same size, so the file cannot be a duplicate.

**Text decoding** (`scanner.readText`):

- Only attempted for known text extensions (`GF.util.TEXT_EXT`) or extensions that
  match no known category. Other known types are not decoded: binary documents
  (doc, docx, pages, wps, odt), PDF, binary spreadsheets (xls, xlsx, numbers, et,
  ods), slides, audio, video, archives, and images. SVG, CSV, TSV, and RTF are in
  `TEXT_EXT`, so they are decoded.
- Files over **5 MB** (`TEXT_LIMIT = 5 * 1024 * 1024`) are not decoded.
- A NUL byte in the first 8192 bytes marks the file as binary.
- Decoding tries strict UTF-8 (a leading BOM is removed), then strict GB18030. If
  both fail, the file is treated as not previewable.

**Preview**: previewable images (`png jpg jpeg gif webp bmp svg ico avif`) are
shown as images through a local object URL. Text shows its first 80 lines.

**Comparison** (`panel.showCompare`):

- The two files are ordered older to newer by modification time.
- They are **identical** if both have hashes and the same size and hash. In that
  case the panel states they are byte-for-byte identical and shows no diff.
- Chips show the size change, the time gap, the stem similarity, the combined
  score of the thread (if a thread was clicked), and whether contents differ.
- If both files are previewable images, they are shown side by side.
- Otherwise both are decoded as text. If either cannot be decoded, the panel says
  the format does not support content comparison yet, and only the size and time
  information is available. **Word, PDF, and other binary documents are therefore
  compared by metadata only.**

**Diff** (`js/diff.js`):

- Line endings `\r\n` and `\r` are normalized to `\n`; a trailing empty line is
  dropped.
- Lines are interned to numbers, the common prefix and suffix are trimmed, and the
  middle is compared with Myers' O(ND) algorithm.
- The diff gives up (`tooLarge`) if the two texts have more than 200 000 lines
  together, or if more than `maxD` edits are needed (default **4000**).
- `similarity = 2 × same lines / (lines in A + lines in B)`.
- Changes are shown in hunks with 3 lines of context. When a block of removed
  lines is followed by the same number of added lines, each pair gets inline
  highlighting based on the common prefix and suffix.
- At most **4000** rows are rendered (`MAX_DIFF_ROWS` in `js/panel.js`).

## 9. Reports

`exportReport` in `js/app.js` and `js/report.js`:

1. **Line statistics** (`computeEdgeStats`): for at most the first 300 version
   edges, if both files are at most 2 000 000 bytes and both decode as text, a diff
   with `maxD = 1500` adds `added`, `removed`, and `similarity` to that step.
2. **Model** (`report.buildModel`): folder name, time, scan duration, stats,
   duplicate groups (keep file and ghosts), version groups (files with latest flag
   and ghosts, and steps with size change, interval, confidence
   `= round(score × 100)`, fuzzy flag, and line statistics), empty files, and the
   skipped paths.
3. **Formats**:
   - **HTML**: a standalone page with inline CSS, the stats, a snapshot of the board
     (the board SVG serialized with `XMLSerializer`), duplicate and version tables.
     User-controlled text is escaped with `GF.util.escapeHtml` (`& < > " '`).
   - **Markdown**: the same sections. In names and table cells, a backslash is put
     before each of `\`, `|`, `` ` ``, `*`, `_`, `[`, `]`, `<`, `>`. Paths in lists are
     wrapped in backticks, with any backtick in a path replaced by `'`.
   - **JSON**: the model as indented JSON.
4. The file is named `GhostFiles报告_<folder>_<YYYYMMDD>.<html|md|json>`, where
   unsafe characters and whitespace in the folder name become `_` and the name is cut
   to 60 characters. It is downloaded through a local Blob URL. Nothing is sent over
   the network.

The board, timeline, and panel build DOM nodes with `textContent` (no `innerHTML`),
so file names cannot inject markup.

## 10. Modules

`index.html` loads the scripts in this order. Each module is an IIFE that attaches
to `globalThis.GF`.

| Order | File | Exposes | Role | DOM |
| --- | --- | --- | --- | --- |
| 1 | `js/util.js` | `GF.util` | File type tables, formatting, `escapeHtml`, text width | No |
| 2 | `js/sha256.js` | `GF.Sha256`, `GF.sha256Hex` | Incremental SHA-256 | No |
| 3 | `js/analyzer.js` | `GF.analyzer` | Name parsing, duplicates, versions, cases, stats | No |
| 4 | `js/diff.js` | `GF.diff` | Myers line diff, hunks, inline ranges | No |
| 5 | `js/demo.js` | `GF.demo` | Demo folder data | No |
| 6 | `js/scanner.js` | `GF.scanner` | Reading entries, ignore rules, hashing, text decoding | Browser file APIs |
| 7 | `js/wall.js` | `GF.Wall` | SVG board: layout, drag, pan, zoom, snapshot | Yes |
| 8 | `js/timeline.js` | `GF.Timeline` | Timeline view | Yes |
| 9 | `js/panel.js` | `GF.Panel`, `GF.h` | Details panel, preview, diff view | Yes |
| 10 | `js/report.js` | `GF.report` | Report model and HTML / Markdown / JSON output | Only `download` |
| 11 | `js/app.js` | (none) | Page flow, input handling, view switching, export | Yes |

The pure-logic modules (`util`, `sha256`, `analyzer`, `diff`, `demo`) are what
`tests/run.js` loads directly, together with `report.js`.

## 11. Known limits

- Version links are heuristic suggestions from names, sizes, and times. They can
  miss real versions with unrelated names, and can link files that only look
  related. Always check before acting.
- Word, PDF, and other binary documents are compared by size and modification
  time only. Their contents are not compared.
- Text larger than 5 MB is not decoded for preview or diff.
- Very large folders hit the caps above: fuzzy stem merging is skipped for families
  with more than 1500 distinct stems, only the first 300 files of a cluster are
  scored, and the board draws at most 400 unrelated files.
- Modification times come from the browser's `File.lastModified`; copying files
  between machines can change them and affect the time score and keep order.
