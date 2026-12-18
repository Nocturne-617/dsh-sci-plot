# 科研绘图 —— 实现细节

## 当前状态

核心管线已实现：**导入 / 拖入 / 录入数据（多数据源）→ 数据选区（按列/按行、指定行列、生成数列）→ 选择图形与数据映射 → Python（matplotlib / seaborn）出图 → 预览（含真实尺寸）与下载**；包含「自动成图」「整图编排」「模型脚本绘图（沙箱）」三个页签：整图编排支持多数据源多图层、多子图网格（跨行跨列）、左右双 Y 轴、间距/边距/画布尺寸、共享图例、子图编号与导出 DPI；沙箱页签支持模型/思考档位选择、临时对话与沙箱执行回传图片。

已支持图名/轴名/图例/系列名/marker 等基础标注、逐系列样式自定义，整图编排中的画布尺寸/网格间距/边距/DPI/共享图例/子图编号，以及高级出图设置（全局字号、网格线、坐标范围、柱状图误差棒样式、整图列宽比/行高比）、浏览器导出文件名与 localStorage 绘图方案保存/加载。客户端源码已拆分为 src/ 下多模块并由 build.mjs 打包。中英文字体族自选与多语言界面仍未做。后续若再增加能力需同步更新本文件与 README。

## 界面与使用流程

面向用户的操作说明集中在 `README.md` 的「使用说明」章节，包括快速开始、界面与页签总览、数据导入与数据源管理、数据选区与生成数列、自动成图步骤、整图编排步骤与示例、沙箱步骤以及常见问题（FAQ）。三页签的职责划分如下：

| 页签 | 使用的数据 | 全局选区卡 | 适用场景 |
|---|---|---|---|
| 自动成图（默认） | 当前激活数据源 | 显示并共用 | 单张图快速生成；8 种图型、全局标注 + 逐系列样式 + 高级设置（字号/网格/轴范围/柱状误差棒）、导出文件名、绘图方案 |
| 整图编排 | 数据源库中任意多个数据源（按图层选择） | 隐藏（每个图层独立选区） | 多数据源叠加、多子图网格与跨行跨列、左右双 Y 轴、共享图例、子图编号、画布尺寸/间距/边距/DPI、整图字号/网格/宽高比、子图坐标范围、导出文件名、绘图方案 |
| 模型脚本绘图（沙箱） | 当前激活数据源 + 全局选区 | 显示并共用 | 选择模型与思考档位，临时对话让模型编写并执行 matplotlib/seaborn 脚本 |

整图编排的操作顺序固定为：数据源库准备数据 → 「整图画布」设置网格/画布/间距/边距/DPI/共享图例/编号 → 「子图列表」增删与切换子图并设置位置、跨度、标题、轴名、子图图例 → 「数据图层」为当前子图增删图层并设置数据源、图型、左右轴、选区、数列、映射与系列样式 → 点击「生成整图」。图表细节与限制见本文件其余章节。

## 目录结构

| 文件 | 职责 |
|---|---|
| `package.json` | 包声明：`dsh.bundle.patch` 指向 `cordis.patch.yml`，`dsh.client` 声明 Web 客户端入口；`files` 列出全部运行文件（含 `parse.js`、`selection.js`、`model_plot.js`、`python.js`、`plot_worker.py`、`requirements.txt`、`vendor`） |
| `cordis.patch.yml` | 将 `id: sci-plot`、`name: '@local/dsh-sci-plot'` 的插件行插入 profile 层叠 |
| `index.js` | 宿主入口：`name` / `inject = ['connection','llm']` / `apply(ctx)`，注册 env / setup / parse / render / compose / sandbox/chat / cleanup 七个路由并校验请求 |
| `parse.js` | 数据文件解析：CSV/TSV/TXT（多编码、多分隔符、RFC4180）与 Excel 首个工作表，列类型推断与列名去重，导出大小/行列上限常量 |
| `selection.js` | 数据选区与生成数列校验/裁剪：`sanitizeSelection`、`sliceTable`、`describeSelection`、`sanitizeSequence`（宿主与测试共用） |
| `model_plot.js` | 模型脚本绘图（沙箱）：构造中文系统提示与数据上下文、`ctx.llm.prepareCall` + 流式收集、提取最后一个 Python 代码块、在 `<DSH_HOME>/sci-plot/sandbox/<runId>/` 沙箱执行（`-I`、干净环境、90 秒超时）、读取 PNG/SVG/PDF 与真实像素宽高 |
| `python.js` | Python 绘图环境探测（缓存）、DSH 内置运行时/系统 Python/uv 查找、插件 venv 自动创建与依赖安装（镜像测速排序后安装、失败回退、进度状态机）、`runWorkerFigure` 共享 spawn `plot_worker.py`（单图 `runRender` 与整图 `runCompose` 复用）、产物读取、输出目录清理、`cleanupEnvironment()` 清理插件数据目录、导出 `probeMirror` / `rankMirrors` / `pythonEnv`（含 `MPLCONFIGDIR`）/ `pngPixelSize` / `normalizeStats` 兜底 |
| `requirements.txt` | 插件独立 venv 的 Python 依赖范围（numpy / pandas / matplotlib / seaborn），由 `python.js` 自动安装 |
| `plot_worker.py` | Python 绘图 Worker：读取 stdin JSON，按图型用 matplotlib/seaborn 绘制并输出 PNG/SVG/PDF；支持按列/按行选区、生成数列与 PNG 实际尺寸统计；`mode:"compose"` 时执行整图编排（多子图、多图层、双 Y 轴、共享图例与 DPI） |
| `vendor/xlsx-0.20.3/` | SheetJS Community Edition 0.20.3（`xlsx.mjs`、`LICENSE`、`README.md`），供 `parse.js` 解析 Excel |
| `src/client.js` | 客户端入口：侧边栏注册、SciPlotPage（自动成图 + 沙箱）、组装各模块 |
| `src/constants.js` | 路由常量、图型与样式选项、调色板等 |
| `src/locale.js` | 中/英文案字典与 tr（界面仍以中文为主，保留英文键兼容） |
| `src/styles.js` | PANEL_CSS 与 useStyles |
| `src/helpers.js` | 数据映射/选区/系列样式/高级设置/方案 localStorage 等纯逻辑与小组件 |
| `src/composer-tab.js` | 整图编排页签 ComposerTab |
| `build.mjs` | 用 esbuild 打包 `src/client.js`（及其 src/* 依赖）为 ModuleLoader 形状的 `client.js` |
| `client.js` | 构建产物，随仓库提交 |
| `locale/zh.json`、`locale/en.json` | 插件管理页显示的标题与描述，以及面板名 |
| `icon.svg` | 插件图标 |
| `README.md` | 功能说明、图型与映射、环境安装、安装与使用、变更记录 |
| `docs/DETAIL.md` | 本文件：实现细节 |

## 宿主路由

所有响应 `content-type: application/json; charset=utf-8`，并带 `cache-control: no-store`。

### `GET /api/sci-plot/env`

探测 Python 绘图环境；带 `?refresh=1` 时强制重新探测（忽略进程内缓存）。安装进行中且未带 `refresh=1` 时快速返回当前进度，不再每次 spawn 探测进程。

- 就绪：`{ ok: true, ready: true, source, python, version, packages: ['numpy','pandas','matplotlib','seaborn'], setup, dataDir }`
- 未就绪：`{ ok: true, ready: false, packages, attempts: [{ source, detail, version? }], hint, setup, dataDir }`，`hint` 为多行中文提示（含自动安装说明与手动 uv 命令）。`dataDir` 为 `<DSH_HOME>/sci-plot`。
- `setup` 为自动补齐状态：`{ state: 'idle'|'installing'|'done'|'failed', stage: 'detect'|'python'|'venv'|'probe'|'install'|'verify'|'done'|'', message, error, attempts: [{ source, index, ok, code, detail }], probes: [{ label, ok, ms, kbps, error }], logTail, python, startedAt, finishedAt }`。`probes` 为安装前各源测速结果，已按耗时升序排列。

### `POST /api/sci-plot/setup`

先强制探测一次；已就绪返回 `{ ok: true, alreadyReady: true, started: false, setup }`。否则调用 `startSetup()` 在后台启动补齐任务，立即返回 `{ ok: true, alreadyReady: false, started, setup }`（已在安装中时 `started: false`）。进度通过轮询 `GET /env` 获取；同一时间只允许一个安装任务，失败后不会自动重试（由界面按钮再次调用本接口）。

补齐流程（`python.js`）：

1. **基础解释器** `findBaseInterpreter()`：按 `SCI_PLOT_PYTHON` → DSH 内置运行时 Python（`DSH_RUNTIMES_DIR`、`$DSH_HOME/dsh-runtimes/*`、`~/.dsh/dsh-runtimes/*`，优先 `dsh-primary-runtime`）→ `py -3` / 已知用户路径 / `python` / `python3` 顺序探测，要求 Python ≥ 3.10 且有 `venv` 模块（以及 pip 或 ensurepip）。全部不可用时查找 `uv`（`SCI_PLOT_UV`、`UV`、常见安装路径、`PATH`）。
2. **venv** `ensureVenv()`：在 `<DSH_HOME>/sci-plot/venv` 创建独立环境；已存在且可启动则复用。基础解释器为 DSH 内置运行时（`runtime: true`）时使用 `--system-site-packages`，复用运行时自带的 numpy/pandas/pillow 等，只需下载 matplotlib/seaborn 及少量依赖；用 uv 兜底时先 `uv python install 3.12`（安装到 `<DSH_HOME>/sci-plot/python`）再 `uv venv --python 3.12`。
3. **测速** `rankMirrors()`（`stage: 'probe'`）：并行对四个候选源请求 `<index>/matplotlib/`（默认源使用 `PIP_INDEX_URL`，未设置时 `https://pypi.org/simple/`；其余为清华 TUNA / 阿里云 / 中科大 USTC），带 `accept: text/html,application/vnd.pypi.simple.v1+json`，最多读取 `MIRROR_PROBE_MAX_BYTES = 64 KB` 后 `reader.cancel()` 主动断开，整体 3 秒超时；返回 `probe: { ok, ms, ttfbMs, bytes, kbps }` 或 `{ ok:false, error }`。排序规则：成功的按 `ms` 升序，失败/超时排在最后并保持原顺序；若全部失败（如 Node fetch 不走系统代理），仍按原有顺序返回作为回退。测速结果写入 `setup.probes`（不含 URL 凭据）。
4. **安装依赖** `installRequirements()`：依次对测速排名后的源执行 `<venv python> -m pip install --disable-pip-version-check --no-input --prefer-binary --retries 1 --timeout 25 -r requirements.txt`（uv 兜底时 `uv pip install --python <venv python> -r requirements.txt`）。**首选最快的源**，仅当该源安装失败时才按排名回退到下一个源；每次尝试记录到 `setup.attempts`（含 source/index/ok/code/detail），进度消息显示当前源名称与测速耗时，日志尾部写入 `setup.logTail`。子进程环境清理 `PYTHONPATH`/`PYTHONHOME`/`PYTHONSTARTUP`，并把 `PIP_CACHE_DIR`、`UV_CACHE_DIR`、`TMP/TEMP/TMPDIR` 指向 `<DSH_HOME>/sci-plot/` 下。
5. **校验**：`resolvePython({ force: true })` 重新探测插件 venv 并实际 import 四个包，通过后 `setup.state = 'done'`；否则 `failed` 并附带错误与日志尾部。

辅助导出：`startSetup()`、`waitForSetup()`、`getSetupState()`、`cleanupEnvironment()`、`venvPython()`、`dshHome()`、`dataRoot()`。

### `POST /api/sci-plot/cleanup`

卸载前清理插件创建的全部运行数据。

- 请求体必须为 `{ "confirm": true }`，否则 400 `confirm_required` 且不做任何删除。
- `cleanupEnvironment()`：安装进行中（`setup.state === 'installing'` 或后台任务未结束）→ 409 `setup_running`；用 `resolve()` 校验目标严格等于 `<DSH_HOME>/sci-plot` 且 basename 为 `sci-plot`（否则 400 `unsafe_path`）；递归统计目录字节数 `freedBytes` 后 `rm(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 })`；删除后目录仍存在则 500 `cleanup_failed`（通常是文件被占用）；成功后清空 `resolved` 探测缓存、`lastProbeAttempts` 并把 `setup` 重置为 `idle`。
- 响应：`{ ok: true, removed, freedBytes, path }`；目录不存在时幂等返回 `removed: false, freedBytes: 0`。
- 清理范围：`<DSH_HOME>/sci-plot` 下的 `venv/`、`cache/pip`、`cache/uv`、`cache/mplconfig`、`tmp/`、`output/`、`sandbox/`、`python/`（uv 兜底安装的 Python 解释器）。不触碰 `<DSH_HOME>/dsh-runtimes`（DSH 自带运行时）、系统 Python、全局 pip/uv 缓存（安装时已通过环境变量把缓存重定向到插件目录）以及用户自己的文件。
- `dsh plugin remove` 只移除插件包和 profile 配置层，不会触发本接口；因此卸载前需要在面板点击「清理运行环境」，或卸载后手动删除 `<DSH_HOME>/sci-plot`。

### `POST /api/sci-plot/parse`

请求体：`{ fileName: string, fileBase64: string }`（兼容带 `data:...;base64,` 前缀）。

成功响应：`{ ok: true, columns: [{ name, type }], rows: string[][], rowCount, colCount, truncated, meta }`，`type` 为 `number` 或 `text`，`truncated` 表示行或列是否因超过上限被截断（当前客户端未单独提示，仅按截断后的行列数展示）。

- `meta.kind = 'csv'`：`{ kind, fileName, delimiter, encoding }`，`delimiter` 为中文分隔符名（逗号/制表符/分号/竖线），`encoding` 如 `UTF-8`、`UTF-8 (BOM)`、`GB18030`。
- `meta.kind = 'excel'`：`{ kind, fileName, sheetName, sheetNames }`。
- 失败：HTTP 400，`{ ok: false, error: code, message }`（`missing_file`、`file_too_large`、`empty_file`、`unsupported_file`、`excel_parse_failed`）。

解析规则（`parse.js`）：

- **CSV/TSV/TXT**：先按 UTF-8（BOM 优先，`TextDecoder('utf-8', { fatal: true })`）解码，失败回退 `gb18030`；内置 RFC4180 解析器支持引号、转义引号、字段内换行；自动识别分隔符（逗号、制表符、分号、竖线，按首行出现频率选择）。
- **Excel**：`XLSX.read(bytes, { type: 'buffer' })` 读取第一个工作表，`sheet_to_json(header: 1, raw: true, defval: '', blankrows: false)` 转为二维字符串表。
- **表格规整**（CSV 与 Excel 共用）：去掉开头/结尾的全空行；按最右侧非空单元格计算有效列数（去掉右侧全空列）；列数超过 200 时截断到 200 列、数据行超过 200000 时截断到 200000 行，并置 `truncated = true`；没有任何数据行时报 `empty_file`（「文件只有表头，没有数据行」）。
- **列名**：取首行并去除空白；空列名补为 `列N`；重复列名追加 `_2`、`_3`… 保证唯一。
- **列类型推断** `inferColumnType`：列中所有非空值均可解析为有限数字 → `number`，否则 `text`；全空列按 `text` 处理。
- **上限**：文件 ≤ 32 MB（`MAX_FILE_BYTES`）、≤ 200000 行（`MAX_ROWS`）、≤ 200 列（`MAX_COLS`）。

### `POST /api/sci-plot/render`

请求体：

```json
{
  "chartType": "line",
  "columns": ["时间_h", "温度_C"],
  "rows": [["0", "25.00"], ["1", "25.12"]],
  "xColumn": "时间_h",
  "yColumns": ["温度_C"],
  "selection": { "orientation": "columns", "rowStart": 1, "rowEnd": 5, "colStart": 1, "colEnd": 2 },
  "sequence": { "x": { "kind": "arithmetic", "start": 0, "param": 0.5 }, "y": null },
  "custom": {
    "title": "温度随时间变化",
    "legendPosition": "upper right",
    "series": {
      "温度_C": { "label": "温度 (℃)", "color": "#cc0000", "lineWidth": 3, "lineStyle": "dashed", "marker": "s", "markerSize": 8, "alpha": 0.7 }
    }
  }
}
```

`selection` 可省略/null（等价于全部行列）；`sequence` 可省略，`x`/`y` 为 null 表示不启用。`custom.series` 的系列 key 与最终绘图系列名一致：按列为所选数值列名；按行为 Worker `transform_rows` 推导的行标签（首列文本或 `第 N 行`，重复加 `(2)`）；纵轴使用生成数列时为其合成列名（默认 `生成数列`，重名时追加 `_2`）。

校验（`index.js` + `selection.js`）：

- `chartType` 必须在白名单 `line, scatter, bar, area, box, violin, hist, heatmap` 中，否则 400 `invalid_chart`。
- `columns` / `rows` 规整为非空字符串矩阵：列数 ≤ 200、行数 ≤ 200000、总单元格 ≤ 2,000,000，空列名补 `列N`。
- `sanitizeSelection(raw, rowCount, colCount)`：`orientation` 非 `rows` 即 `columns`；行列起止为 1-based 含端点，越界夹到 `[1, 总数]`，起止写反自动交换；空/null 取全范围；同时记录 `explicitRows/explicitCols`（用于沙箱提示描述，裁剪本身总是使用有效范围）。`sliceTable` 只保留选区内列与行（新数组），客户端始终发送完整表格，由宿主按选区裁剪。
- `sanitizeSequence(raw, chartType, orientation)`：`kind` 只允许 `arithmetic` / `geometric`；起始项与参数必须有限；等比要求起始项 ≠ 0 且公比 > 0；横纵同时启用报 400 `invalid_sequence`；横轴数列仅 `line/scatter/bar/area`；`heatmap` 不允许纵轴数列；按行模式 `box/violin` 不允许纵轴数列。
- 映射：`xColumn` 不在选区内列中则置 `null`；`yColumns` 去重并过滤掉不在选区内/不存在的列；数量 > 20 返回 400。`heatmap` 忽略 `xColumn/yColumns`；按行模式忽略映射（`xColumn=null, yColumns=[]`，由 Worker 推导）；纵轴生成数列时强制 `yColumns=[]`（不再要求选数值列）；横轴生成数列时 `xColumn=null`；其他图型/按列模式无纵轴数列时要求至少 1 个 `yColumns`，否则 400 `invalid_data`。
- `sanitizeCustom(raw)`：文本字段去首尾空白并截断（常规字段 80 字、`titlePosition` 16、`legendPosition` 24、`marker` 8）；`titlePosition` 白名单 `center/left/right`（默认 `center`），`legendPosition` 白名单 `auto/none/upper right/upper left/lower right/lower left/center right/center left/upper center/lower center/center`（默认 `auto`），`marker` 白名单 `auto/none/o/s/^/D/v/*/P/X/h/p`（默认 `auto`）；`seriesNames` 与 `series` 各最多 100 项。`sanitizeSeriesConfig(raw)` 逐字段清洗：`label` ≤ 80 字；`color/edgeColor` 仅接受 `#RRGGBB`（转小写）；`lineStyle` ∈ `solid/dashed/dotted/dashdot`；`marker` ∈ `MARKER_CHOICES`（含 `auto/none`）；数值 `cleanOptionalNumber` 夹紧并保留 3 位小数：`lineWidth` 0.5–6、`markerSize` 1.5–18、`alpha` 0.05–1、`fillAlpha` 0.05–0.8、`edgeWidth` 0–4；空/非法字段直接丢弃（走自动），仅当至少一个有效字段时保留该系列；`series[key].label` 同时回填 `seriesNames[key]` 兼容旧字段。

处理流程（`python.js`）：

1. `resolvePython()` 返回已缓存的可用解释器；未就绪返回 503 `{ ok: false, error: 'no_python_env', message: hint }`。
2. 输出目录 `%DSH_HOME%/sci-plot/output/<runId>/`（`runId` 形如 `YYYYMMDD-HHmmss-xxxxxx`）。
3. spawn `<python> plot_worker.py`，`cwd` 为插件根目录；清理 `PYTHONPATH` / `PYTHONHOME` / `PYTHONSTARTUP`，设置 `PYTHONUTF8=1`、`PYTHONIOENCODING=utf-8`、`MPLBACKEND=Agg`、`MPLCONFIGDIR=<DSH_HOME>/sci-plot/cache/mplconfig`（`pythonEnv()`）、`windowsHide: true`。
4. 把 `{ ...payload, outputDir }` 的 JSON 写入 stdin；从 stdout 读取最后一行 `@@RESULT@@ <json>`；超时 120 秒（超时杀进程并返回 `render_failed`）；单次失败最多删除该 run 目录并给出中文错误。
5. 成功时把 `figure.png`（`image/png`）、`figure.svg`（`image/svg+xml`）、`figure.pdf`（`application/pdf`）读成 base64 data URL，并只保留最近 30 个输出目录（按目录名排序）。
6. 成功响应：

```json
{
  "ok": true,
  "id": "<runId>",
  "chartType": "line",
  "warnings": [],
  "notes": ["横轴使用生成数列（等差，起始项 0，公差 0.5，共 6 项）"],
  "stats": {
    "rows": 5,
    "cols": 3,
    "orientation": "columns",
    "series": 2,
    "points": 10,
    "figInches": [6.23, 4.02],
    "imageSize": { "width": 1868, "height": 1207, "dpi": 300, "inches": [6.23, 4.02], "mm": [158.2, 102.2] }
  },
  "elapsedMs": 1730,
  "files": { "png": "data:image/png;base64,...", "svg": "data:image/svg+xml;base64,...", "pdf": "data:application/pdf;base64,..." }
}
```

`stats.rows/cols` 是选区裁剪后的实际用于绘图的行列数；`stats.imageSize` 由 Worker 读取 PNG IHDR 得出，`normalizeStats` 在缺失时用 `pngPixelSize` 从输出目录 `figure.png` 兜底（仅 `width/height/dpi`，其余由客户端换算）。

错误状态码：`invalid_chart` / `invalid_data` / `invalid_request` / `invalid_sequence` → 400；`no_python_env` → 503；其余绘图失败 → 422（`error` 为 `render_failed` 或 Worker 返回的 `code`，`message` 为中文说明）；未预期异常 → 500。

### `POST /api/sci-plot/compose`

整图编排接口，与单图 `/render` 并列；不改变旧接口行为。

请求体：

```json
{
  "datasets": [
    { "id": "ds1", "name": "实验A", "columns": ["时间", "温度", "湿度"], "rows": [["0", "25.1", "60"], ["1", "25.4", "61"]] },
    { "id": "ds2", "name": "实验B", "columns": ["时间", "压力"], "rows": [["0", "101"], ["1", "102"]] }
  ],
  "layout": { "rows": 2, "cols": 2, "wspace": 0.28, "hspace": 0.32, "left": 0.1, "right": 0.97, "bottom": 0.12, "top": 0.92, "width": 8, "height": 6, "unit": "in" },
  "dpi": 300,
  "sharedLegend": true,
  "sharedLegendPosition": "bottom",
  "panelLabels": true,
  "panels": [
    {
      "row": 0, "col": 0, "rowSpan": 1, "colSpan": 1,
      "title": "Panel A", "titlePosition": "center",
      "xLabel": "时间 (h)", "yLabelLeft": "温度 (℃)", "yLabelRight": "湿度 (%)",
      "legendPosition": "none",
      "layers": [
        { "chartType": "line", "datasetId": "ds1", "axis": "left",
          "selection": { "orientation": "columns", "rowStart": 1, "rowEnd": 2, "colStart": 1, "colEnd": 3 },
          "sequence": { "x": { "kind": "arithmetic", "start": 0, "param": 0.5 }, "y": null },
          "xColumn": "时间", "yColumns": ["温度"], "custom": { "series": { "温度": { "color": "#cc0000", "lineStyle": "dashed" } } } },
        { "chartType": "scatter", "datasetId": "ds2", "axis": "right", "xColumn": "时间", "yColumns": ["压力"] }
      ]
    }
  ],
  "outputDir": "由宿主注入"
}
```

- 客户端只发送完整数据集与每层选区规则，宿主按图层调用 `sanitizeSelection` + `sliceTable` 裁剪后再给 Worker；Worker 端 `build_layer_ctx` 复用单图的数列/映射/样式预处理。
- 布局校验：`layout` 必须是对象，且必须提供 `rows` 与 `cols`；出现未知字段（例如 `nrows`/`ncols`）或缺少 `layout`/`rows`/`cols` 时返回 400，并说明期望字段。可选字段缺省时才使用默认值。`rows/cols` 取值 1–4；`wspace`/`hspace` 0–1.5（默认 0.28 / 0.32）；`left`/`bottom` 0.01–0.85（默认 0.10 / 0.12）、`right`/`top` 0.15–0.99（默认 0.97 / 0.92），若 `right-left` 或 `top-bottom` 小于 0.08 则自动补到 0.08；`width/height` 宿主夹紧到 0–40（0 表示自动），单位 `in|cm` 由 Worker 换算为英寸（自动宽度 `cols*6.4`、高度 `rows*4.2` 英寸）；共享图例开启且位于底部/顶部/右侧时，Worker 会同时抬高 `bottom`、降低 `top`、收窄 `right` 为共享图例预留空间（底部至少 0.15、顶部至多 0.88、右侧至多 0.86）；`dpi` 72–1200 默认 300；`sharedLegendPosition ∈ bottom|top|right`。
- 限制与校验：`datasets` 最多 20 个、总单元格 ≤ 4,000,000（每数据集自身仍遵守 200 列 × 200000 行及总单元格上限）；`panels` 最多 12 个；每个子图 `layers` 1–8 个；图层数值列 ≤ 20；`row/col` 夹紧到网格范围，`rowSpan/colSpan` 夹到不超过网格边界；数据源不存在/图层选区无数值列/为独立图型（`box/violin/hist/heatmap`）但同子图有其他图层时返回 400 `invalid_data`；不支持的图型返回 400 `invalid_chart`；非法请求返回 400 `invalid_request`。
- 每层发往 Worker 的 payload 包含 `chartType, datasetId, datasetName, columns, rows, orientation, selection, sequence, xColumn, yColumns, custom, axis`；`custom` 沿用单图清洗规则，并可为每层单独配置 `series`/标题等（整图下子图级标题/轴名/图例优先，图层标题不重复显示）。
- 响应 `{ ok, id, warnings, notes, stats, elapsedMs, files:{png,svg,pdf} }`；`stats = { mode:'compose', panels, layers, dpi, grid, figInches, imageSize:{width,height,dpi,inches,mm} }`。PNG 像素严格等于画布尺寸 × DPI（compose 保存时临时设 `savefig.bbox='standard'`，避免 tight bbox 裁切导致尺寸不可预期）。

### `POST /api/sci-plot/sandbox/chat`

模型脚本绘图（沙箱），与自动成图完全分开的链路。

请求体：

```json
{
  "provider": "provider-id",
  "model": "model-id",
  "reasoningEffort": "high",
  "messages": [{ "role": "user", "content": "画出温度随时间的折线图" }, { "role": "assistant", "content": "上一轮回复 + [沙箱执行结果] 摘要" }],
  "columns": ["时间_h", "温度_C"],
  "rows": [["0", "25.00"], ["1", "25.12"]],
  "selection": { "orientation": "columns", "rowStart": 1, "rowEnd": 5, "colStart": 1, "colEnd": 2 }
}
```

- `reasoningEffort` 可省略：不传时沿用模型默认档位；传 `off` 表示关闭思考（由客户端按目录中的 efforts 决定）。
- `messages` 规则（`model_plot.js`）：至少 1 条、最多 20 条，角色只能 `user/assistant`，内容非空且单条 ≤ 24000 字符，最后一条必须是 `user`，否则 400 `invalid_messages`。`provider`/`model` 缺失 400 `missing_model`。
- 宿主先 `sanitizeGrid` + `sanitizeSelection` + `sliceTable` 按选区裁剪，再传给 `handleModelPlot`。

执行步骤：

1. `systemPrompt(columns, rows, selection)` 生成中文系统提示：数据文件为当前目录 `data.csv`、规模与选区描述、列名与数值/文本类型、前 5 行预览（最多 16 列），并要求模型把完整脚本放在一个 ```python 代码块中，用 `pd.read_csv("data.csv")` 读取、保存 `figure.png`（dpi=300）及可选 `figure.svg`/`figure.pdf`。
2. `streamLlmText`：`ctx.llm.prepareCall({ provider, model, maxTokens: 8192, ...(reasoningEffort ? { reasoningEffort } : {}) }, signal)`；以 `{ ...call.config, system, messages: [{ role, content: [{ type:'text', text }] }], signal }` 调 `call.stream`，累加 `text-delta`；`finish.kind === 'error'` 抛 502 `model_failed`。宿主未注入 `llm` 时返回 500 `llm_unavailable`。
3. `extractPythonCode(reply)` 取最后一个代码块（支持 ` ```python ` / ` ```py ` / 无语言标注）；无代码则 `executed: null, hasCode: false`。回复为空返回 502 `empty_reply`。
4. `executeInSandbox(code, columns, rows)`：
   - `resolvePython()` 找可用解释器；未就绪返回 `{ ok:false, error:'no_python_env', message: py.hint, figure:null }`（HTTP 仍为 200，`ok:true, executed.ok:false`，由界面展示原因）。
   - 目录 `<DSH_HOME>/sci-plot/sandbox/<runId>/`，写入 `data.csv`（UTF-8、CSV 转义、含表头）与 `model_plot.py`；脚本 > 120000 字符拒绝。
   - spawn `[py.args..., '-I', scriptPath]`，`cwd=runDir`，超时 90 秒（超时用 `taskkill /PID /T /F` 或 SIGKILL）。环境：在 `pythonEnv()` 基础上设 `MPLBACKEND=Agg`、`MPLCONFIGDIR=<DSH_HOME>/sci-plot/cache/mplconfig`、`TMP/TEMP/TMPDIR=runDir`、`SCI_PLOT_SANDBOX=1`，并删除变量名匹配 `KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH` 的环境变量。
   - stdout/stderr 各保留最多 65536 字符，返回前裁剪为最多 8000 字符（`clipText` 保留尾部）。
   - 成功条件：退出码 0 且存在 PNG；主图优先 `figure.png`，否则按名排序首个 PNG；读取 PNG/SVG/PDF 为 data URL，并用 `pngPixelSize` 读取 PNG IHDR 得到 `width/height`（`dpi` 固定 300，`bytes` 为 PNG 字节数）。脚本成功但无 PNG 视为失败并给出原因。
   - `finally` 中删除本次 `runDir`，并保留最多 20 个历史目录（实际都即时删除，仅空根目录）。
5. 响应：`{ ok: true, reply, hasCode, executed, elapsedMs }`；`executed` 结构 `{ ok, code, stdout, stderr, error, timedOut, figure, elapsedMs }`。错误映射：`PlotError`/缺模型/消息非法 → 400，`model_failed` → 502，其余 500。

### 沙箱隔离说明

当前隔离措施为：独立临时工作目录（只含 `data.csv` 与脚本）、`python -I` 忽略 `PYTHONPATH`/用户 site、清理敏感环境变量名、`MPLBACKEND=Agg`、90 秒执行超时、仅回传该目录内生成的图片、运行后删除目录。**不包含容器、用户降权、内核级网络阻断或资源配额**；系统提示要求脚本不联网，但技术上脚本仍以宿主用户权限运行，网络能力取决于宿主环境。适合执行用户信任模型生成的科研绘图脚本，不应视为执行任意不可信代码的安全边界。

## Python 环境探测

- 可用环境候选顺序：`SCI_PLOT_PYTHON` → `%DSH_HOME%/sci-plot/venv`（Windows `Scripts/python.exe`，其他平台 `bin/python`）→ DSH 内置运行时 Python（`<root>/dsh-runtimes/<name>/dependencies/python/python.exe` 或 `bin/python3`，`<root>` 取 `DSH_RUNTIMES_DIR`、`dshHome()`、`~/.dsh`；优先 `dsh-primary-runtime`）→ Windows 的 `py -3` 与已知用户级 Python 路径（`AppData/Local/Python/bin/python.exe`、`AppData/Local/Programs/Python/Python3{13,12,11,10}/python.exe`、`C:\Python3{13,12,11}\python.exe`，存在才加入）→ `python` → `python3`；按命令路径去重。
- 每个候选运行一段内联探测脚本，实际检查 `numpy/pandas/matplotlib/seaborn` 是否可 import（`importlib.util.find_spec`），返回 Python 版本、`sys.executable` 与缺失包列表（15 秒超时）。DSH 内置运行时通常只缺 matplotlib/seaborn，因此仅在未就绪时作为“基础解释器”参与自动补齐。
- 可用结果缓存在模块变量 `resolved` 中；若 Worker 启动失败（如解释器被移除）且错误匹配 `无法启动|ENOENT`，会强制重新探测并重试一次。

## 绘图 Worker（`plot_worker.py`）

- 输入：stdin JSON（单图模式 `chartType`、`columns`、`rows`、`xColumn`、`yColumns`、`orientation`、`selection`、`sequence`、`custom`、`outputDir`；整图模式 `mode:'compose'`、`layout`、`dpi`、`sharedLegend`、`sharedLegendPosition`、`panelLabels`、`panels[]`、`outputDir`，其中每层 `columns/rows` 已由宿主按选区裁剪）；输出：最后一行 `@@RESULT@@ {"ok": true, warnings, notes, stats}` 或 `{"ok": false, code, error}`（进程以 0 退出，由宿主读取该行）；未捕获异常也会转成 `@@RESULT@@` 失败行。
- 整图编排（`compose_main`）：
  - 绘制函数全部可接收外部 `ax`：`ensure_ax(payload, default_w, default_h)` 返回 `(fig, ax, own)`，自建 `ax` 时才调用 `sns.despine`/`tight_layout`；`draw_layer_on_ax` 通过 `build_layer_ctx` 复用单图的表格整理、按行转换、生成数列、映射校验与逐系列样式清洗。
  - 布局：`GridSpec(rows, cols, figure=fig, wspace, hspace, left, right, bottom, top)`；每个子图按其 `row/col/rowSpan/colSpan` 占位；`panel.title` + `titlePosition` 经 `apply_title`，`xLabel` / `yLabelLeft` / `yLabelRight` 在子图级统一设置；双轴时右轴基于 `ax.twinx()`，隐藏右轴 x 标签、设置 `labelpad=14` 与 `yaxis.set_label_position('right')`。
  - 多图层：同一子图内可叠加多个数据源/图型（折线/散点/柱状/面积）；`series_style` / `marker_for` 接受 `paletteOffset` 使跨图层配色与 marker 连续轮换；图例标签在整图使用多个数据源（`multi_dataset`）或同一子图有多个图层（`multi_layer`）时自动加 `数据源名 · ` 前缀；共享图例按标签去重。`apply_legend` 支持 `defer_annotations` 将图例句柄暂存到 `ax._sp_legend_items` 供子图级或整图共享图例合并；多图层文本横轴类别/顺序不一致时按各自顺序对齐并追加 warning（不做类别合并）。
  - 整图级：`sharedLegend` 且存在手柄时在画布底部/顶部/右侧绘制统一图例并预留对应边距（开启后不再绘制各子图图例，子图级 `legendPosition` 忽略）；`panelLabels` 为 true 时在子图左上外侧标注 `(a)(b)…`，跨行/跨列按网格顺序编号。
  - 画布与保存：`width/height/unit` 换算为英寸（`in` 或 `cm`，0 表示自动）；紧凑布局边距由 layout 指定；保存前读取画布英寸，保存时临时将 `rcParams['savefig.bbox']` 设为 `'standard'` 让 PNG 像素严格等于英寸 × dpi，`stats.imageSize` 按所选 dpi 与 PNG IHDR 真实宽高返回；SVG/PDF 保持矢量与同一画布尺寸。
  - 独立图型：`box/violin/hist/heatmap` 的绘制函数虽同样接受外部 `ax`，但编排时要求该子图只有一个图层（宿主与 Worker 双重校验），不支持双轴。
- 选区与生成数列：
  - `orientation === 'rows'` 且非热力图时先 `transform_rows(df, chart_type, warnings, notes, row_offset)`：`row_offset = selection.rowStart - 1`。`row_label_column` 检查首列是否含非数值文本，若有则作为行标签列不参与取值；`line/scatter/bar/area` 转成 `[x_name='列名', 行标签1..行k]`（列名成为横轴类别，每行一条系列）；`box/violin` 转成 `分组/数值` 长表（忽略非数值并计 warning）；`hist` 转成每行一列；热力图直接使用裁剪后的表。`notes` 追加「按行选取：…」。
  - 生成数列：`gen_sequence(cfg, n)` 按 `n = len(df)` 生成 `start + param*i`（等差）或 `start * param^i`（等比，要求起始项 ≠ 0、公比 > 0，溢出或非有限值报错）。横轴数列新增合成列 `生成数列`（重名用 `unique_col_name`）并替换 `xcol`；纵轴数列新增合成列并令 `ycols = [synth_y]`；`notes` 记录「横轴/纵轴使用生成数列（等差/等比，起始项…，公差/公比…，共 N 项）」。横纵同时存在直接报 `invalid_request`。
- 标注与样式（`custom`，`sanitize_custom` 再次清洗）：
  - `title` + `titlePosition`（`center|left|right`）：`ax.set_title(..., loc=..., fontsize=13, pad=10)`，留空不设标题；`xLabel` / `yLabel` 非空时覆盖各图型默认轴名，8 种图型通用（热力图为空默认）。
  - `legendPosition`：`auto` 维持“多系列才显示（`loc='best'`）”，`none` 移除图例，其余 9 个方位值使用 matplotlib 内置 `loc` 字符串；指定明确方位时单系列也显示图例（箱线/小提琴/直方图单系列补一个对应颜色的 `Patch` 手柄）。统一 `frameon=False, handlelength=1.8, borderaxespad=0.4, labelspacing=0.45`。
  - `seriesNames`：`{原列名: 新名称}`，`series_label` 只替换图例/系列标签显示（不影响数据列与横轴列匹配；按行模式也可按行标签映射），空值忽略、最多 100 项、每项 ≤ 80 字；优先级低于 `series[key].label`。
  - `series`：逐系列样式覆盖，`sanitize_custom` 在 Worker 内再次按同一规则清洗/夹紧（与宿主一致：颜色仅 `#RRGGBB`；`lineWidth` 0.5–6、`markerSize` 1.5–18、`alpha` 0.05–1、`fillAlpha` 0.05–0.8、`edgeWidth` 0–4；`lineStyle` 映射 `LINE_STYLES`）。`series_cfg(ctx, name)` 读取单个系列配置，`series_style(ctx, index, name)` 合并默认与覆盖，返回 `{ color, lineWidth, lineStyle(线型字符串), marker, markerSize, alpha, fillAlpha, edgeColor, edgeWidth }`；优先级为逐系列 > 全局 `custom.marker` > 自动（Okabe-Ito 配色与 `MARKERS` 轮换）。
  - `marker`：`auto` 按系列轮换 `MARKERS`；`none` 仅折线/面积生效（不画 marker），散点图自动回退 `"o"`；逐系列 `marker` 优先于全局 `marker`；折线/面积数据点用同色零宽描边。
  - 逐系列接入范围：折线/面积 `color`、`lineWidth`（默认 1.8）、`lineStyle`、`marker`、`markerSize`（默认 4.6）、`alpha`（默认不透明），面积另用 `fillAlpha`（默认 0.16）作为填充透明度；散点 `color`、`marker`（逐系列「无」回退圆点）、`markerSize`（点直径，默认 6.5 → `s=6.5²`）、`alpha`（默认 0.86）、`edgeColor`、`edgeWidth`（默认 0，此时边框同色零宽）；柱状 `color`、`alpha`（默认 1）、`edgeColor`（默认白色）、`edgeWidth`（默认 0.5）；直方图 `color`、`alpha`（默认 0.26）、`edgeColor`（默认白色）、`edgeWidth`（默认 1.5）；箱线/小提琴通过长表 `palette` 应用逐系列 `color`；热力图不适用逐系列样式。
  - 分类横轴：`prepare_x` 与 `aggregate_repeated_categories` 的 category x 值改为 0-based（`0..n-1`），与 `style_category_axis` 设置的刻度位置一致。
- 统计与图片尺寸：`stats` 含 `rows`（裁剪后原始源行数 `source_rows`）、`cols`、`orientation`、`series`（热力图为列数）、`points`（有效 y 值数量）、`figInches`（保存前 `fig.get_size_inches()`）以及 `imageSize`（保存后 `png_size` 读取 PNG IHDR：`width/height/dpi:300/inches/mm`）。
- 通用样式：Okabe-Ito 色盲友好调色板（`#0072B2 #E69F00 #009E73 #CC79A7 #D55E00 #56B4E9 #8C564B #7F7F7F #BCBD22 #17BECF`）；`font.family = ['Arial', 'Microsoft YaHei', 'SimHei', 'DejaVu Sans']` 逐字形回退中文；`savefig.dpi = 300`；默认画幅约 6.4 × 4.2 英寸，`tight bbox`；统一去上/右边框（`sns.despine(ax=ax)`，不使用 `offset`，保证左/下轴脊在原点相交）；折线图数据点用同色零宽描边（避免 matplotlib 3.11 在异色 `markeredgecolor` + 大量数据点时只渲染最后一个点的缺陷）。
- 数据清洗：按列解析数值（失败/空值视为缺失，整列无数值时按图型报错或跳过，并在 `warnings` 记录被忽略的非数值单元格数量）；分类轴标签过长时自动换行。
- 图型实现：
  - `line`：按系列循环颜色与标记；多系列时显示图例；横轴为文本分类时按首次出现顺序排列，重复分类取均值并追加 `notes`。
  - `scatter`：多系列散点，不同标记（`edgecolors=color, linewidths=0` 避免密集点被白边遮盖）；分类横轴规则同 `line`。
  - `bar`：分类横轴；同一分类同一系列有多行时按组均值绘制并带标准差（SD）误差棒，追加 `notes`；分类过多时画幅自动加宽。
  - `area`：折线下方半透明填充；分类横轴重复时按均值聚合。
  - `box` / `violin`：数据转为长表（`group/value/variable`）；不分组时每个数值列一组；分组列取值 > 30 时退回不分组并 `warnings`；小提琴图 `density_norm="width"`，旧版 seaborn 回退 `scale="width"`。
  - `hist`：多列分布叠加（`histplot`，density + step）；某列唯一值 ≥ 8 且样本数 ≥ 20 时叠加 KDE 曲线；样本 < 3 时给出警告。
  - `heatmap`：全部数值列（最多前 30 列，超出时 `warnings`）的 Pearson 相关矩阵，`RdBu_r` 色带固定 −1..1；列数 ≤ 12 时在格内标注两位小数；数值列不足 2 个时报错。
- 错误码：`missing_packages`（import 失败，宿主会附带安装提示）、`invalid_request`、`render_failed`。

## 客户端（src/ 模块，入口 `src/client.js`）

- 注册：
  - `ctx.locale.register('sciPlot', { zh, en })`：界面文案字典，中英文对照，组件内通过 `t()` 取词。
  - `ctx.slots.inject('main', …)`：`key: 'sci-plot'` 的主面板，`inject: () => ({ remote: ctx.remote })`；`inject = ['slots', 'locale', 'layout', 'remote', 'remote.models']`。
  - `ctx.slots.inject('sidebar.panellist', …)`：`id: 'sci-plot'`、`order: 27` 的侧边栏入口，图标为 `PanelIcon`。
- 主面板状态：多数据源库 `datasets[] + activeId`（当前数据 `data` 由激活项派生；含 `columns/rows/source/types/meta/name/...`）、图型（默认 `line`）、数据映射（`xColumn/yColumns/groupColumn`）、是否手动改过映射（`mappingTouched`）、渲染结果、`busy`、`error`、Python 环境状态；新增 `selection`（`orientation/rowStart/rowEnd/colStart/colEnd`，起止为空串表示全部）、`seqX/seqY`（`enabled/kind/start/param`）、`custom`（`xLabel/yLabel/title/titlePosition/legendPosition/marker/seriesNames/series`）、`openSeriesMap`（逐系列面板展开状态，key 为系列 key）、`copyTargets`（各系列复制样式时的目标选择）、`tab`（`auto | compose | sandbox`，默认 `auto`）、`dragActive`、模型目录状态（`models/modelsStatus/modelsError/modelSel/effort`）与临时对话（`chat/chatInput`）；整图状态位于 `ComposerTab` 内部 `composer`。
- 交互流程：
  - **文件与拖拽**：`loadFile(file)` 统一校验扩展名与 32 MB 上限，`ArrayBuffer` 转 base64 后 `POST /api/sci-plot/parse`；成功后经 `ingestFileDataset` 写入数据源库：若存在 `source==='table'` 且所有单元格为空的数据源，用本文件替换它并保留原 id；否则追加一个新数据源。随后激活该数据源，并重置选区/生成数列/结果。拖入或文件选择支持 `multiple`，按顺序逐个解析；第一个文件可替换空白表，后续文件追加，全部完成后激活最后一个。根节点挂 `dragenter/dragover/dragleave/drop`（`hasFileDrag` 检查 `dataTransfer.types` 含 `files` 或 `items` 含 file），仅文件拖拽时显示 `.sp-drop` 投放层（`position:absolute; inset:0; pointer-events:none`），`dragover/drop` 均 `preventDefault`；`dragleave` 用 `relatedTarget` 判断是否仍在根内；`busy` 时拒绝并提示。顶部文件按钮走同一套多文件流程。
  - **数据源库**：顶部「数据来源」卡片展示数据源 chips（`.sp-source-chip`，`data-source-list`），可切换激活数据源、重命名当前数据源（`data-source-rename`，参与整图图例前缀）、移除数据源（`data-source-remove`，至少保留一个）；单图/沙箱页签使用当前激活数据源，整图编排页签隐藏单图的全局选区卡片、改用各图层内部选区。
  - **整图编排页签（`ComposerTab`）**：根节点 `data-composer="1"`，状态 `composer = { layout: { rows, cols, wspace, hspace, left, right, bottom, top, width, height, unit }, dpi, sharedLegend, sharedLegendPosition, panelLabels, panels: [{ id, row, col, rowSpan, colSpan, title, titlePosition, xLabel, yLabelLeft, yLabelRight, legendPosition, layers: [{ id, chartType, datasetId, axis, selection, sequence, xColumn, yColumns, custom, mappingTouched }], activeLayer }], activePanel }`。卡片顺序：① 画布布局与导出（网格、画布宽高与单位 in/cm、DPI、wspace/hspace、四边距、共享图例及位置、子图编号）；② 子图列表（tab 切换/添加/删除，自动寻找空网格并在满时按 4×4 上限扩行扩列）；③ 当前子图设置（位置 row/col/rowSpan/colSpan、标题/位置、横轴名、左右 Y 轴名、图例位置）；④ 当前子图图层（图层 tab/添加/删除最多 8 个；选择数据源/图型、左轴或右轴（独立图型禁用右轴与其他图层）、备注、选区方向+行列范围、映射、横/纵生成数列互斥、逐系列紧凑样式行）。`buildComposeLayerPayload` 汇总每层切片规则/映射/数列/非空系列样式；提交前检查独立图型不能与其他图层共存；`onRender` POST 到 `api/sci-plot/compose`；结果卡复用 `ImageSizeBox` 并显示 PNG/SVG/PDF 下载与 DPI 标注。
  - **「新建空表格」**：默认 3 列（`列1..列3`）× 8 行空值；列名/单元格可直接编辑；「＋ 添加行」「＋ 添加列」扩展；列类型随输入实时推断（纯数字 → 数值徽标）。
  - **数据源卡片**：展示文件名/来源、「N 行 × M 列」、CSV 分隔符与编码或 Excel 工作表名，以及只读预览（前 100 行，sticky 表头，数值/文本类型徽标）；空表格为可编辑表格。
  - **数据选区卡片**：`effectiveSelection` 在客户端同样做越界夹取与起止交换（与宿主一致）用于摘要显示「当前选区：第 r1–r2 行（已选 rs 行，共 rc 行）、第 c1–c2 列（已选 cs 列，共 cc 列）」；四个数字输入框（`data-range=row-start/row-end/col-start/col-end`）留空表示全部；下拉切换按列/按行（`data-selection-orientation`）。`selectionPayload` 发送原始起止（空为 null），保留 `explicitRows/explicitCols` 语义。
  - **自动成图页签**：图形卡片 8 个 `.sp-chart-tile`；映射区只列出选区内列（`scoped`）：按列模式的折线/散点/柱状/面积提供横轴列下拉（`xColumn` 不在选区内则回退选区首列）+ 数值 chips（默认映射仍基于全部列：横轴优先列名像时间/序号的数值列，其次单调递增或递减的数值列（优先首列），再次第一个数值列；不再默认把文本分类列当横轴。提交时按选区内列过滤）；箱线/小提琴提供分组列下拉（仅选区内文本列 + 「不分组」）+ chips；直方图只有 chips；热力图只有提示文案。按行模式隐藏 chips 并显示对应图型说明（`data-rows-hint`），提交 `xColumn=null, yColumns=[]`，由 Worker 推导。
  - **生成数列控件**：映射区中 `SequenceControls`（`data-seq-axis=x|y`）包含启用复选框（`data-seq-toggle`）、类型下拉（`data-seq-kind`，等差/等比）、起始项（`data-seq-start`）、公差/公比（`data-seq-param`）与长度提示（`data-seq-length`，长度 = 按列时选中的行数，按行时选区内数值列数）。启用一侧自动关闭另一侧；`useEffect` 在切换图型/方向时关闭不支持的数列（热力图两侧、横轴仅 line/scatter/bar/area、按行 box/violin 禁纵轴）；纵轴启用时隐藏 chips 并显示替代说明；`makeSequencePayload` 在客户端先校验数字/等比规则；`onRender` 提交 `{ chartType, columns, rows, xColumn, yColumns, selection, sequence }`（完整行列表 + 选区，由宿主裁剪；不使用前端过滤行，保证行号与预览一致）。
  - **标注与样式**：映射区下方 `.sp-custom-grid`（`data-custom-grid`）上方为全局标注：图名（`data-custom=title`）、图名位置（`title-position`）、横/纵轴名称（`x-label`/`y-label`）；非热力图显示图例位置（`legend-position`）；折线/散点显示 `marker` 下拉（散点不提供「无」，从折线带 `none` 切到散点时自动复位 `auto`）。下方为逐系列样式区 `.sp-series-block`（`data-series-list`、`data-series-count`）：`seriesKeysFor({ data, selEff, scopedCols, chartType, yColumns, useSeqY })` 生成与 Worker 绘图同源的系列 key（按列为 `yColumns`；按行为 `deriveRowLabels` 推导的行标签；按行箱线/小提琴为 `数值`；纵轴生成数列为 `uniqueSyntheticName` 合成列名；热力图为空）；每个系列一张 `.sp-series-card`（`data-series-card=<key>`），头部显示 `SeriesPreview` SVG 预览、原系列名、显示名输入（`data-series-name=<key>`，写入 `series[key].label`）、当前颜色/线宽/线型/marker 大小摘要与已自定义标签，点击「编辑/收起」（`data-series-toggle`）展开 `.sp-series-panel`（`data-series-panel`，手风琴，由 `openSeriesMap` 控制）；工具条提供全部展开/收起（`data-series-expand-all`）与全部恢复自动（`data-series-reset-all`）。
  - **逐系列控件**：`StyleColorField`（Okabe-Ito 10 色色板 `SERIES_PALETTE` + `<input type=color>` 取色器 + HEX 文本框 + 自动按钮；控件带 `data-style=color|edge-color`）、`StyleNumberInput`（`range` 滑杆 + 数字框，数字框留空表示自动/null，`data-style=line-width|marker-size|alpha|fill-alpha|edge-width`）、`StyleSelect`（`data-style=line-style|marker`）；按图型裁剪：折线/面积显示颜色、线宽、线型、marker、marker 大小、透明度（面积另加填充透明度）；散点显示颜色、marker、点大小、透明度、边框色/宽；柱状/直方图显示颜色、透明度、边框色/宽；箱线/小提琴仅显示颜色与提示；热力图无逐系列区。`resolveSeriesStyle(custom, index, key)` 合并逐系列 > 全局 > 自动（`SERIES_PALETTE` / `SERIES_DEFAULT_MARKERS`，与 Worker 的 `PALETTE`/`MARKERS` 顺序一致）用于摘要与预览；面板底部支持单系列恢复自动（`data-series-reset`）与复制样式到指定系列/全部其他系列（`data-copy-target`、`data-copy-btn`，复制时不覆盖目标显示名）。`onRender` 仅提交当前 `seriesKeysFor` 可见系列的非空配置到 `custom.series`；切换/导入数据或新建表格时 `resetScopedState` 将 `custom` 重置为 `blankCustom()`（含 `series:{}`）并清空 `openSeriesMap`/`copyTargets`；重命名表格列时同步迁移 `custom.series` 与 `seriesNames` 的 key。
  - **结果卡片**：显示 PNG（data URL）、`图表名 · N 行 · K 个系列 · 用时 X 秒`、实际尺寸框（`ImageSizeBox`，`data-image-size`，将 `stats.imageSize` 换算为「W × H 像素 · X × Y 英寸（A × B mm）· 300 dpi」）、`warnings`、`notes` 与三个 `download` 链接。默认文件名是 `科研图.png|svg|pdf`；若填写了导出文件名，则使用该文件名。文件保存到浏览器下载目录。
  - **沙箱页签**：`loadModels()` 调用 `remote.models.catalog()`（结果 `{ ok:true, value: catalog }`；缺失接口时报 `sandboxModelUnavailable`），从 `catalog.groups[].models[]` 读取 `group.id` 作 provider、`model.id` 作 model、`model.name/displayName` 作显示名、`model.reasoning.efforts`（兼容字符串或 `{id,name}` 对象）与 `defaultEffort`；默认优先当前有效选择 / `catalog.default` / 第一项。`ThinkingControls`（仅当模型声明 efforts 时渲染，`data-thinking-controls`）提供思考开关（`data-thinking-toggle`）与档位下拉（`data-effort-select`，关闭思考时隐藏；用 `lastLevelRef` 记住上次档位）；无 `off` 的模型只显示档位。切换模型重置 `effort=''`；发送时 `reasoningEffort: effort || undefined`（未选过不传，沿用模型默认）。临时对话消息列表（`data-chat`）展示用户/模型消息与 `renderExecution`（成功：状态+耗时、图片、`ImageSizeBox`、PNG/SVG/PDF 下载、stdout details、查看脚本 details；失败：错误文案/`message`、stderr stdout details、脚本 details）；发送前把上一轮执行摘要经 `executionFeedback()` 追加到对应 assistant 历史 content（不重发 data URL），请求失败时撤回本次用户消息并还原输入；清空对话/换数据会清空历史。输入框支持 Ctrl/⌘+Enter 发送。
  - **环境就绪提示**：底部「环境与数据」在 `env.ready===true` 时显示「绘图环境已就绪」（`data-env-ready`）。
  - **清理运行环境**：面板底部「环境与数据」区域显示 `env.dataDir`；点击「清理运行环境…」先展开内联二次确认，点击「确认清理」后 `POST api/sci-plot/cleanup`（`{ confirm: true }`），成功显示释放空间并 `checkEnv(true)` 刷新；期间将 `autoSetupRef` 置为 `true`，避免清理后当前页面会话立即自动重装；失败（如 409 安装中）显示服务端说明。
  - **环境提示条**：首次挂载请求 `GET /api/sci-plot/env`；未就绪时在顶部显示提示条：`setup.state` 为 `idle` 时自动调用一次 `POST /api/sci-plot/setup`（每个页面会话只自动触发一次）；`installing` 时显示当前 `setup.message`、spinner 并每 1.5 秒轮询 `GET /env`；若 `setup.probes` 非空，在消息下方显示 `下载源测速：<label> <ms> ms（最快） · …`（失败源显示“不可用”）；完成后提示条随 `ready: true` 消失；`failed` 时显示错误信息、镜像尝试列表（`.sp-setup-list`）、手动兜底命令与「重试安装」「重新检测」按钮；错误以红色可关闭提示框显示。
  - 样式：组件挂载时注入 `.sp-` 前缀的 `<style>`，卸载时移除；颜色使用 dsh 主题变量（`--dsw-alias-*`），在宿主外预览时由验证脚本提供兜底色。

## 第三方许可

- `vendor/xlsx-0.20.3/`：SheetJS Community Edition 0.20.3，Apache License 2.0，见该目录内 `LICENSE`。

## 验证脚本（位于工作区 `E:\github\_dsh-sci-plot-workspace\tmp\`，不进插件仓库）

| 脚本 | 覆盖 |
|---|---|
| `verify-skeleton.mjs` | 清单/导出/files 字段（含 `selection.js`、`model_plot.js`、`requirements.txt`）、5 条宿主路由注册（含 `sandbox/chat`）及 `inject`（connection+llm）、`client.js` 的 ModuleLoader 形状与插槽注册（含 `remote`/`remote.models`）、locale 元数据（38 项） |
| `verify-pipeline.mjs` | 用真实宿主模块 + 真实 Python venv + mock `ctx.llm` 覆盖文件解析（UTF-8/GBK/Excel/错误文件）、环境探测、11 个基础渲染场景、PNG 真实尺寸核对、列选区/反序范围/按行各图型/仅文本列 422、横轴/纵轴等差等比数列与互斥/非法参数 400，以及沙箱端到端（提示词含数据与选区、`content` 为 parts 数组、`prepareCall` 参数、代码块提取、真实沙箱执行回传 PNG/SVG、脚本报错、无代码、模型失败 502、缺模型/空消息 400）（120 项），产物写入 `tmp/out/` |
| `verify-ui.mjs` | 真实客户端组件 + 真实 CSS，在 headless Edge（CDP）中跑 7 个场景（空状态 / 自动安装失败提示 / 自动安装中→完成后提示消失 / 导入文件→折线图→热力图→箱线图→选区与列数/按行/生成数列 / 新建表格→柱状图 / 文件拖入 / 模型脚本绘图沙箱），DOM 断言 91 项，截图到 `tmp/preview/ui-*.png` |
| `verify-cleanup.mjs` | 卸载前清理：独立临时 `DSH_HOME` 中创建模拟的 venv/cache/tmp/output 与 DSH 运行时、用户文件，校验 `MPLCONFIGDIR` 归属、清理路由注册、缺 confirm 返回 400 且不删除、确认后目录彻底删除、`freedBytes`、不触碰 DSH 运行时与同目录其他文件、重复清理幂等、`env` 返回 `dataDir`（14 项） |
| `verify-mirrors.mjs` | 源测速：真实本地 HTTP 服务模拟快/慢/503/慢速滴流源，验证并行请求四个源、默认源遵循 `PIP_INDEX_URL`、最快源排第一、慢源/失败源排后、HTTP 503 记录、超时判定与耗时上限、全部失败保持原顺序、mock fetch 确定性排序、`setup.probes` 字段（15 项） |
| `verify-setup.mjs` | 新电脑模拟：把 `DSH_HOME` 指向空的 `tmp/fresh-home`，验证 `env` 未就绪 → `POST setup` 自动用 DSH 内置运行时 Python 创建 venv、经镜像安装依赖 → `ready: true` → 用新环境真实渲染折线图并校验二次 setup 短路（8 项；首次约 25 秒，依赖网络下载速度；加 `--keep` 保留临时 home）。第三轮未改动依赖安装流程，该脚本本身未修改 |

## 待办与已知限制

- 尚未实际安装到本机 dsh 的 `web` / `desktop` profile 做宿主内联调（`dsh plugin --profile web add E:\github\dsh-sci-plot`，并按需重启宿主）。
- 本阶段已提供基础标注与样式（图名/轴名/图例位置/系列名/marker）、逐系列样式（颜色/线宽/线型/marker 样式与大小/点大小/透明度/填充透明度/边框色与宽，按图型裁剪）及整图编排（多数据源/多图层/多子图跨行跨列/左右双 Y 轴/间距边距画布尺寸/共享图例/子图编号/导出 DPI）；高级出图设置已提供：全局字号、网格线、坐标范围、柱状图误差棒样式、整图列宽比/行高比与子图坐标范围；导出支持自定义浏览器下载文件名（不提供任意磁盘路径写入）；绘图方案可保存到 localStorage（不含数据表，最多 20 条）。中英文字体族自选与英文界面适配仍未提供。
- 整图编排暂只支持最多两根 Y 轴（左轴 + 右轴，右轴由 `twinx()` 创建）与最多 4×4 网格、12 个子图；同一子图多图层若使用文本横轴且类别/顺序不一致，仅按各层自身顺序叠加并给出警告，不会自动取类别并集或重排对齐（数值横轴按真实数值对齐）；箱线/小提琴/直方图/热力图必须独占子图。
- 自动补齐依赖网络下载 matplotlib/seaborn 等 wheel（以及没有 DSH 运行时/系统 Python 时 uv 下载 Python 3.12）；离线或内网环境需先手动准备 `SCI_PLOT_PYTHON` 或预置插件 venv。暂不支持离线 wheelhouse 配置。
- 自动补齐若在 `~/.dsh/dsh-runtimes` 不存在且系统无 Python（npm 版 `dsh web` 精简环境）时依赖本机已有 `uv`；没有 `uv` 时会在面板给出安装提示。
- Excel 仅读取第一个工作表；CSV 仅支持单表；不支持 `.xls` 加密文件或多 sheet 选择。
- 非数值单元格在绘图时被忽略（预览阶段列类型按整列推断）；多条「非数值单元格已忽略」警告会合并为一条汇总。
- **模型脚本绘图（沙箱）不是安全沙箱**：仅有独立临时目录、`python -I`、环境变量清理、90 秒超时和目录即用即删，没有容器/网络隔离/内存与磁盘配额；脚本以宿主用户权限运行，仅适合执行可信模型为绘图生成的脚本。
- 沙箱脚本需自行保存 `figure.png`（可带 `figure.svg`/`figure.pdf`）；未保存图片会按执行失败展示，并把错误反馈给模型在下一轮修正。`dpi` 在 `stats.imageSize`/`executed.figure` 中固定按 300 记录，若模型脚本保存为其他 dpi，物理尺寸（英寸/mm）按 300 dpi 换算会与文件真实分辨率不同，但像素宽高为真实值。
- 选区行列范围为 1-based 含端点连续区间，暂不支持多段不连续选区；生成数列横纵不可同时启用，纵向数列在直方图/热力图及按行箱线/小提琴图中不可用。
- 沙箱对话历史最多保留 20 条发送给模型（超过时由宿主拒绝并提示清空对话），单条内容上限 24000 字符；模型没有代码块回复时不执行脚本，仅展示文字。
- 版本号仅在正式上传 GitHub/发版时统一变更；本地功能改动记录在本文件与 `README.md` 的「变更记录」中。
- **卸载不会自动删除运行环境**：`dsh plugin remove` 只移除插件包与配置层，不执行插件代码；`~/.dsh/sci-plot` 需在卸载前通过面板「清理运行环境」或手动删除。若在面板之外曾手动用系统 Python/uv 执行过命令，产生的全局缓存不归插件管理。

## 变更记录（1.0.0）

- **颜色 HEX 输入（1.0.0）**：
  - `src/helpers.js` 新增 `normalizeHexInput(raw)`（补 `#`、3 位简写展开为 6 位、校验 `#RRGGBB` 并转小写，空串返回 `''`，非法返回 `null`）与 `HexColorInput` 组件（输入时草稿态、合法即回调 `onChange`，清空回调 `null` 恢复自动，失焦规整/回退，非法时 `aria-invalid=true` + `.is-invalid`）。
  - `StyleColorField` 的 HEX 文本框改用 `HexColorInput`（保留色板/取色器/恢复自动）；`src/composer-tab.js` 引入 `HexColorInput`，为整图图层的「颜色」与「边框色」在原生取色器旁增加 HEX 输入框；`src/styles.js` 增加 `.sp-color-hex.is-invalid` 红框样式。
  - `README.md` 补充使用说明与变更记录；验证：`npm run build`、`node --check`。
- **修复与文档同步（1.0.0）**：
  - `src/helpers.js` 新增 `trimmedFloat`（保留有限小数），`buildAdvancedCustomPayload` 的字号/轴范围/误差棒端帽与线宽改用 `trimmedFloat`；`trimmedNum` 保持取整供行列/选区等离散字段使用。`src/composer-tab.js` 引入 `trimmedFloat`，整图 `layout.fontSize` 与子图 `xMin/xMax/yMinLeft/yMaxLeft/yMinRight/yMaxRight` 改为保留小数（此前会被 `trimmedNum` 截断）。
  - `client.js` 重新构建（151 KB；构建前产物与 src 不一致，构建后与源码一致）。
  - `README.md` 使用说明补全第十二轮功能：自动成图/整图高级设置、子图坐标范围及覆盖优先级、导出文件名、绘图方案、整图列宽比/行高比与多数据源图例前缀规则，FAQ 增至 15 条；`docs/DETAIL.md` 同步。
  - 验证：`node --check`（src/helpers.js、src/composer-tab.js、src/client.js、index.js、client.js）、`npm run build`、`py_compile plot_worker.py` 通过；Worker 冒烟测试通过：折线（字号 11.5/网格/0.5–2.5 小数轴范围）、柱状（SD 误差棒端帽 3.2/线宽 1.15/#123456）、整图 1×2（`widthRatios:[2,1]`、`heightRatios:[1]`、整图字号 10.5、子图小数轴范围、150 dpi → 1200×600 像素）。测试产物位于工作区 `tmp/newver-test/`。
- **可用性优化（2026-12-18，1.0.0）**：
  - 客户端 `src/client.js`：重写 `defaultMapping`（`looksLikeTimeOrIndexName` / `isMonotonicNumeric`）；新增 `isBlankEmptyTable` + `ingestFileDataset`（空白表替换）；`envReady` 文案与 `data-env-ready` 提示；`npm run build` 更新 `client.js`。
  - 宿主 `index.js`：`sanitizeFigureLayout` 校验未知字段与必填 `rows`/`cols`，非法返回 400。
  - Worker `plot_worker.py`：`compress_warnings`；compose 计算 `multi_dataset`，`labelPrefix` 在 `multi_dataset or multi_layer` 时统一加 `数据源名 · `。
  - 文档：README / DETAIL 功能说明与本条变更记录同步；当时未做字体优先、多语言、拆分 client、大功能；其中拆分客户端、高级出图设置、导出文件名和方案保存已在随后的第十二轮补上。

- **文档（1.0.0）**：完善 README「使用说明」：新增界面与页签总览表、数据导入/数据源管理、数据选区与生成数列规则、自动成图步骤、整图编排操作步骤与常用配置示例、沙箱步骤和 FAQ（11 个常见问题）；同步修正三页签描述、整图 DPI 与图片尺寸、自动补齐失败接口、多图层数据源名称仅作图例前缀、单数据源 200 万单元格上限等说明；`docs/DETAIL.md` 增加「界面与使用流程」章节。仅文档改动，无代码变更。
- **第九轮**：整图编排（多数据源、多图层叠加、多子图网格跨行跨列、双 Y 轴、布局/间距/画布尺寸、共享图例与子图编号、自定义导出 DPI）。
  - 数据模型升级为「数据源 Dataset → 图层 Layer → 子图 Panel → 整图 Figure」；`src/client.js` 将单一数据状态改为 `datasets[] + activeId`，多文件导入/拖入与新建空表格均追加数据源，新增数据源切换列表、重命名与移除；单图/沙箱仍使用当前激活数据源。
  - 宿主 `index.js`：`python.js` 抽出 `runWorkerFigure` 并新增 `runCompose`；`index.js` 新增 `COMPOSE_PATH='/api/sci-plot/compose'`、常量 `MAX_FIGURE_DATASETS=20`、`MAX_FIGURE_PANELS=12`、`MAX_PANEL_LAYERS=8`、`MAX_FIGURE_CELLS=4000000`、`STANDALONE_CHARTS='box/violin/hist/heatmap'`、`SHARED_LEGEND_POSITIONS`，新增 `cleanFigureNumber`、`sanitizeFigureLayout`、`sanitizeFigureDatasets`、`sanitizeComposeLayer`、`handleCompose`；逐层按选区裁剪后交给 Worker；独立图型与其他图层混用返回 400。
  - Worker `plot_worker.py`：8 个 draw 函数支持外部 `ax`（`ensure_ax` 区分自建/外部）；`apply_title`/`apply_legend` 支持 `defer_annotations`（图例项暂存 `ax._sp_legend_items`）；`series_label` 支持 `labelPrefix`，`series_style`/`marker_for` 支持 `paletteOffset`；新增 `build_layer_ctx`、`draw_layer_on_ax`、`compose_main`；`main` 在 `mode=='compose'` 时走编排。`compose_main` 实现 `GridSpec` 布局与跨行跨列、双轴 `twinx`（右轴隐藏 x 标签、labelpad 14）、子图级标题/轴名/图例/编号、整图共享图例（bottom/top/right 预留边距）、画布英寸/cm 换算；保存时临时设 `savefig.bbox='standard'` 保证 PNG 像素严格等于画布 × DPI；多图层文本横轴类别不一致时追加警告。
  - 客户端 `src/client.js`：新增 `ComposerTab` 及 `firstFreeCell`、`blankCompose*`、`clampPanelToGrid`、`layerMappingFor`、`composeSeriesKeys`、`buildComposeLayerPayload`、`COMPOSE_ROUTE`；页签改为 `auto | compose | sandbox`；新增整图 CSS（`.sp-source-bar/.sp-composer/.sp-subtab/.sp-compose-*` 等）与中英文案（含 `composeMarker`）；修复 `LEGEND_POSITIONS` 未定义、`LINE_STYLE_OPTIONS` 与 `markerOptions` 选项未走 `t()` 的问题；修复整图编排 Y 列 chips 使用不存在的 `.sp-chip.is-active` 类名导致已选列无高亮、看起来无法选择的问题（改为 `.is-on` 并补充 `aria-pressed`）；`client.js` 重新构建为 134 KB。
  - 验证：`py_compile plot_worker.py`、`node --check index.js`、`node --check client.js`、`npm run build` 通过；Worker 端到端覆盖多子图/跨行跨列/双轴/多数据源叠加/共享图例/按行+数列/独立图型/几何数列/cm 单位/DPI（8×6 in @200 = 1600×1200 精确像素）；真实宿主 `/api/sci-plot/compose` 端到端成功并验证独立图型混用 400；`/api/sci-plot/render` 单图回归通过。输出见工作区 `tmp/out/route-compose.png`、`tmp/out/compose-test/figure.png`、`tmp/out/compose-edge/figure.png`。本机 Edge headless 无法输出 DOM，前端交互尚未在真实宿主浏览器中完成点击验证。
- **第八轮**：逐系列独立样式（全局默认 + 逐系列覆盖 + 折叠式卡片）。
  - 数据模型：`custom.series = { 系列key: { label, color, lineWidth, lineStyle, marker, markerSize, alpha, fillAlpha, edgeColor, edgeWidth } }`，字段均可选；优先级逐系列 > 全局 > 自动；系列 key 与最终绘图同源（按列为数值列名；按行为 Worker 行标签推导；纵轴生成数列为合成列名），列改名迁移、数据切换重置。
  - 宿主 `index.js`：新增 `sanitizeSeriesConfig` 并扩展 `sanitizeCustom`（最多 100 项，颜色仅 `#RRGGBB`，数值夹紧：`lineWidth` 0.5–6、`markerSize` 1.5–18、`alpha` 0.05–1、`fillAlpha` 0.05–0.8、`edgeWidth` 0–4；保留 `seriesNames` 兼容并用 `series[key].label` 回填）。
  - Worker `plot_worker.py`：新增 `_clean_hex_color` / `_num_or_none` / `series_cfg` / `series_style`；`series_label` 优先逐系列显示名；`marker_for` 逐系列 > 全局 > 自动轮换，`none` 在散点回退圆点；`draw_line`（含面积）、`draw_scatter`、`draw_bar`、`draw_hist`、`_long_plot` 全面接入（面积 `fillAlpha` 默认 0.16；柱状 `edgeWidth` 默认 0.5、alpha 1；直方图 alpha 0.26、`edgeWidth` 1.5；散点 `markerSize` 为点直径默认 6.5、alpha 0.86、边框默认同色零宽；箱线/小提琴逐系列配色，并在 seaborn 未生成手柄时补 `Patch` 图例）。
  - 客户端 `src/client.js`：新增 `SERIES_PALETTE`、`SERIES_DEFAULT_MARKERS`、`MARKER_GLYPH`、`LINE_STYLE_OPTIONS`、`DASH_ARRAY`、`deriveRowLabels`、`uniqueSyntheticName`、`seriesKeysFor`、`resolveSeriesStyle`、`StyleNumberInput`、`StyleColorField`、`StyleSelect`、`SeriesPreview`；`customUi` 重写为全局标注 + 逐系列卡片（默认折叠摘要，单条展开手风琴，全部展开/收起、全部恢复自动、单条恢复自动、复制样式到指定/全部其他系列、按图型裁剪控件、中英文文案与样式）；状态新增 `openSeriesMap` / `copyTargets`；`onRender` 仅提交可见系列的 `custom.series`。`client.js` 重新构建为 95 KB。
  - 验证：Python 端到端覆盖折线/散点/面积/柱状/直方图/箱线/小提琴逐系列样式、非法值夹紧与 Worker 协议通过；真实宿主 `/api/sci-plot/render` 路由端到端测试成功出图（`custom.series` 传递、非法颜色丢弃、超界线宽夹紧为 6），输出 `tmp/out/series-line.png`、`tmp/out/route-series.png`；`node --check index.js`、`py_compile plot_worker.py`、`npm run build` 均通过。
- **第七轮**：标注与样式自定义——图名及位置（center/left/right）、横/纵轴名称、图例位置（auto/none/9 方位，明确方位单系列也显示）、按原列名映射的系列改名、折线/散点 marker（含折线“无”）；宿主 `sanitizeCustom` + Worker `sanitize_custom`/`apply_*`/`series_label`/`marker_for`；客户端「标注与样式」区块与 `custom` 状态/载荷。顺带修复分类横轴 0-based 对齐与散点白边遮盖；Python 端到端覆盖 8 图型/多系列/单系列/按行/worker 协议通过，`client.js` 重新构建 80 KB。
- **第六轮**：修复折线图只显示单点与坐标轴不相交——折线图数据点改为同色零宽描边（规避 matplotlib 3.11 异色 `markeredgecolor` 下大量点 Line2D 仅渲染末点的缺陷）；5 处 `sns.despine(offset=4)` 改为 `sns.despine(ax=ax)`，左/下轴脊在原点相交。
- **第五轮**：下载源测速选优——`python.js` 新增 `probeMirror()` / `rankMirrors()`；`installRequirements()` 先并行测速（每源读取索引页最多 64 KB、3 秒超时），按耗时排序并从最快源安装，失败时才回退；`setup.probes` 暴露测速结果，客户端在安装进度下显示；新增 `verify-mirrors.mjs` 15 项通过。
- **第四轮**：卸载前清理运行环境——`python.js` 新增 `cleanupEnvironment()` 与 `MPLCONFIGDIR` 归属插件目录；新增 `POST /api/sci-plot/cleanup`；`/env` 返回 `dataDir`；客户端底部「环境与数据」清理入口（二次确认）；README 新增「卸载与清理运行环境」；新增 `verify-cleanup.mjs` 14 项通过。

- **第一轮**：骨架（`package.json`、`cordis.patch.yml`、`index.js`、`icon.svg`、locale、构建脚本）。
- **第二轮**：核心管线（`parse.js`、`python.js`、`plot_worker.py`、8 种图型、客户端界面）；新电脑环境自动补齐（env/setup 路由、内置运行时 Python 优先、插件 venv 建环境、镜像回退、uv 兜底、安装进度与界面自动触发）。
- **第三轮**：拖入文件；模型脚本绘图（沙箱）页签、模型/思考档位选择、临时对话与 `POST api/sci-plot/sandbox/chat`（`model_plot.js`）；数据选区（`selection.js`、按列/按行、指定行列为 1-based 含端点范围）；生成数列（等差/等比，长度随另一维度，横纵互斥）；PNG 真实尺寸显示（`stats.imageSize`、`normalizeStats` 兜底、`ImageSizeBox`）。

## 第十二轮（暂缓项落地）

- 拆分客户端模块；高级出图设置、浏览器导出文件名、localStorage 绘图方案；文档对齐；版本统一为 1.0.0。
- 验证：npm run build、node --check、venv py_compile、Worker 八图型与 compose 宽比、宿主 render/compose（非法 layout 仍 400）。
