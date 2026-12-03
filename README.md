# 👻 Ghost Files｜幽灵文件侦探

## English quick start

Ghost Files turns a messy folder into a haunted detective board. Ghosts identify
exact duplicates using SHA-256, red threads connect likely file versions, and a
timeline reveals their history. Inspect text changes or image previews, then
export an HTML, Markdown, or JSON report. Version links are heuristic suggestions,
not proof that two files share a history.

- [Open the app](https://zmt18928708528-eng.github.io/ghostfiles/)
- [Load the built-in demo](https://zmt18928708528-eng.github.io/ghostfiles/?demo)
- [Watch the public demo video](https://www.youtube.com/watch?v=pBtnesDXPLY)
  (about two minutes, with English narration and captions).
- Click **🎃 看演示案例** to load sample files, **🕰️ 时间线** for the timeline,
  or **📝 导出报告** to export a report. The current interface is in Chinese.
- No account, server, runtime AI service, or external API is required. File analysis
  runs in your browser. Selected files are never uploaded, modified, or deleted.
- To run locally, clone the repository, run `python3 -m http.server 8000`, and open
  `http://localhost:8000/?demo`. There is no dependency installation or build step.
- Tests: `./tests/run.sh` on macOS (uses the system JavaScriptCore runtime).
- License: [MIT](LICENSE).

## 中文介绍

把一个乱糟糟的文件夹拖进浏览器，几秒钟后它会变成一面**线索墙**：

- **幽灵** 👻：内容完全相同的重复文件（SHA-256 一致），飘在原件上方。
- **红线** 🧵：同一份文件的不同版本（`v1 / v2 / 最终版 / 真的最终版_改`），按修改时间从左到右串起来。
- **点击红线**逐行查看差异；**点击幽灵**确认它和原件逐字节相同。
- **时间线**展示每份文件的版本演变，以及幽灵副本是何时出现的。
- **导出整理报告**：HTML（含线索墙快照）、Markdown、JSON。

第一版只做分析和导出报告，**不会修改、移动或删除任何文件**。所有计算都在本地浏览器完成，文件不会上传。

## 使用

不需要安装，也没有构建步骤：

```sh
open index.html            # 直接用浏览器打开
open "index.html?demo"     # 打开后自动载入演示案例
```

然后可以拖入文件夹、点「📂 选择文件夹」，或点「🎃 看演示案例」。

操作方式：拖动卡片可以重新摆放，拖动空白处平移，双指捏合或 ⌘ + 滚轮缩放，双击空白处显示全部。左侧「案件卷宗」点一下就会聚焦到对应案件。

> 如果浏览器限制 `file://` 页面，可以改用本地服务器：`python3 -m http.server 8000`，再访问 <http://localhost:8000>。

## 识别规则

| 关系 | 怎么判断 |
| --- | --- |
| 完全重复（幽灵） | 先按文件大小分组，只给大小相同的文件计算 SHA-256；哈希一致即为重复。保留顺序：名字里没有副本记号的优先，其次是修改时间更早、目录更浅的那份。 |
| 疑似版本 | 去掉文件名里的版本记号后比较“主干”，例如 `v2`、`final`、`最终版`、`真的最终版`、`(1)`、`副本`、`copy`、`_2024-03-01`、`1.2.3`、`_2`。同一扩展名家族里（docx/doc、jpg/jpeg 等）主干相同，或拼写相近（相似度 ≥ 80%）的文件，再按 `0.55×名称 + 0.25×大小接近度 + 0.2×时间接近度` 打分，≥ 0.62 才连线。名称只是相近的版本链会标为「疑似」并画成虚线。 |
| 不会误连 | `IMG_2041` 和 `IMG_2042` 这类只差编号的序列、`第2章 / chapter 2` 这类章节，以及 `截图`、`README`、`index` 这类通用名都不会被串成版本链。 |

忽略的系统文件和目录：`.DS_Store`、`Thumbs.db`、`desktop.ini`、`~$` 临时文件、`._*`、`.git`、`node_modules`、`__MACOSX` 等。

内容对比支持文本、代码、CSV、SVG（UTF-8 / GB18030 编码）和常见图片。Word、PDF 这类二进制文档目前只比较大小和时间。

## 项目结构

```
index.html          页面
css/style.css       样式（夜色侦探 + 软木板主题）
js/util.js          格式化、文件类型等工具
js/sha256.js        增量 SHA-256（大文件分块计算，不会整块读入内存）
js/analyzer.js      重复检测、文件名主干、版本聚类（纯逻辑）
js/diff.js          Myers 行级差异（纯逻辑）
js/scanner.js       读取拖入的文件夹、并发哈希、文本解码
js/wall.js          线索墙（SVG 布局、拖拽、缩放、快照）
js/timeline.js      时间线视图
js/panel.js         右侧档案面板：详情、预览、差异
js/report.js        HTML / Markdown / JSON 报告
js/demo.js          演示数据：一个乱糟糟的毕业设计文件夹
js/app.js           页面流程
tests/              测试（用 macOS 自带的 JavaScriptCore 运行，不需要 Node）
```

## 测试

```sh
./tests/run.sh
```

- `tests/run.js`：测试 SHA-256 标准向量和分块计算、文件名主干规则、演示数据的端到端分析结果、Myers 差异（含 200 组随机用例的还原校验），以及报告内容和转义。
- `tests/ui-smoke.js`：在一个极简 DOM 替身上渲染线索墙、时间线和档案面板，并模拟点击和拖拽。
