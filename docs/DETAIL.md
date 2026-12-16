# 科研绘图 —— 实现细节

## 当前状态

核心管线已实现：**导入 / 拖入 / 录入数据 → 数据选区（按列/按行、指定行列、生成数列）→ 选择图形与数据映射 → Python（matplotlib / seaborn）出图 → 预览（含真实尺寸）与下载**；并新增与自动成图分开的**模型脚本绘图（沙箱）**页签（模型/思考档位选择、临时对话、沙箱执行回传图片）。

当前仍不包含出图设置（字体、字号、画幅、配色、坐标轴、标题等）或其他额外功能；后续若增加需同步更新本文件与 README。

## 目录结构

| 文件 | 职责 |
|---|---|
| `package.json` | 包声明：`dsh.bundle.patch` 指向 `cordis.patch.yml`，`dsh.client` 声明 Web 客户端入口；`files` 列出全部运行文件（含 `parse.js`、`selection.js`、`model_plot.js`、`python.js`、`plot_worker.py`、`requirements.txt`、`vendor`） |
| `cordis.patch.yml` | 将 `id: sci-plot`、`name: '@local/dsh-sci-plot'` 的插件行插入 profile 层叠 |
| `index.js` | 宿主入口：`name` / `inject = ['connection','llm']` / `apply(ctx)`，注册 env / setup / parse / render / sandbox/chat 五个路由并校验请求 |
| `parse.js` | 数据文件解析：CSV/TSV/TXT（多编码、多分隔符、RFC4180）与 Excel 首个工作表，列类型推断与列名去重，导出大小/行列上限常量 |
| `selection.js` | 数据选区与生成数列校验/裁剪：`sanitizeSelection`、`sliceTable`、`describeSelection`、`sanitizeSequence`（宿主与测试共用） |
| `model_plot.js` | 模型脚本绘图（沙箱）：构造中文系统提示与数据上下文、`ctx.llm.prepareCall` + 流式收集、提取最后一个 Python 代码块、在 `<DSH_HOME>/sci-plot/sandbox/<runId>/` 沙箱执行（`-I`、干净环境、90 秒超时）、读取 PNG/SVG/PDF 与真实像素宽高 |
| `python.js` | Python 绘图环境探测（缓存）、DSH 内置运行时/系统 Python/uv 查找、插件 venv 自动创建与依赖安装（镜像重试、进度状态机）、spawn `plot_worker.py`、产物读取、输出目录清理、导出 `pythonEnv` / `pngPixelSize` / `normalizeStats` 兜底 |
| `requirements.txt` | 插件独立 venv 的 Python 依赖范围（numpy / pandas / matplotlib / seaborn），由 `python.js` 自动安装 |
| `plot_worker.py` | Python 绘图 Worker：读取 stdin JSON，按图型用 matplotlib/seaborn 绘制并输出 PNG/SVG/PDF；支持按列/按行选区、生成数列与 PNG 实际尺寸统计 |
| `vendor/xlsx-0.20.3/` | SheetJS Community Edition 0.20.3（`xlsx.mjs`、`LICENSE`、`README.md`），供 `parse.js` 解析 Excel |
| `src/client.js` | 客户端源码（`React.createElement`，无 JSX）：侧边栏入口与主面板（数据源与拖拽、数据选区、自动成图、模型脚本绘图沙箱、结果尺寸与下载） |
| `build.mjs` | 用 esbuild 把 `src/client.js` 打成 `window.__ModuleLoader__.load({ id, factory })` 形状的 `client.js` |
| `client.js` | 构建产物，随仓库提交 |
| `locale/zh.json`、`locale/en.json` | 插件管理页显示的标题与描述，以及面板名 |
| `icon.svg` | 插件图标 |
| `README.md` | 功能说明、图型与映射、环境安装、安装与使用、变更记录 |
| `docs/DETAIL.md` | 本文件：实现细节 |

## 宿主路由

所有响应 `content-type: application/json; charset=utf-8`，并带 `cache-control: no-store`。

### `GET /api/sci-plot/env`

探测 Python 绘图环境；带 `?refresh=1` 时强制重新探测（忽略进程内缓存）。安装进行中且未带 `refresh=1` 时快速返回当前进度，不再每次 spawn 探测进程。

- 就绪：`{ ok: true, ready: true, source, python, version, packages: ['numpy','pandas','matplotlib','seaborn'], setup }`
- 未就绪：`{ ok: true, ready: false, packages, attempts: [{ source, detail, version? }], hint, setup }`，`hint` 为多行中文提示（含自动安装说明与手动 uv 命令）。
- `setup` 为自动补齐状态：`{ state: 'idle'|'installing'|'done'|'failed', stage: 'detect'|'python'|'venv'|'install'|'verify'|'done'|'', message, error, attempts: [{ source, index, ok, code, detail }], logTail, python, startedAt, finishedAt }`。

### `POST /api/sci-plot/setup`

先强制探测一次；已就绪返回 `{ ok: true, alreadyReady: true, started: false, setup }`。否则调用 `startSetup()` 在后台启动补齐任务，立即返回 `{ ok: true, alreadyReady: false, started, setup }`（已在安装中时 `started: false`）。进度通过轮询 `GET /env` 获取；同一时间只允许一个安装任务，失败后不会自动重试（由界面按钮再次调用本接口）。

补齐流程（`python.js`）：

1. **基础解释器** `findBaseInterpreter()`：按 `SCI_PLOT_PYTHON` → DSH 内置运行时 Python（`DSH_RUNTIMES_DIR`、`$DSH_HOME/dsh-runtimes/*`、`~/.dsh/dsh-runtimes/*`，优先 `dsh-primary-runtime`）→ `py -3` / 已知用户路径 / `python` / `python3` 顺序探测，要求 Python ≥ 3.10 且有 `venv` 模块（以及 pip 或 ensurepip）。全部不可用时查找 `uv`（`SCI_PLOT_UV`、`UV`、常见安装路径、`PATH`）。
2. **venv** `ensureVenv()`：在 `<DSH_HOME>/sci-plot/venv` 创建独立环境；已存在且可启动则复用。基础解释器为 DSH 内置运行时（`runtime: true`）时使用 `--system-site-packages`，复用运行时自带的 numpy/pandas/pillow 等，只需下载 matplotlib/seaborn 及少量依赖；用 uv 兜底时先 `uv python install 3.12`（安装到 `<DSH_HOME>/sci-plot/python`）再 `uv venv --python 3.12`。
3. **安装依赖** `installRequirements()`：`<venv python> -m pip install --disable-pip-version-check --no-input --prefer-binary --retries 1 --timeout 25 -r requirements.txt`（uv 兜底时 `uv pip install --python <venv python> -r requirements.txt`）。依次尝试：默认源（遵循 `PIP_INDEX_URL` 等 pip 配置）→ 清华 TUNA → 阿里云 → 中科大 USTC；每次尝试记录到 `setup.attempts`，日志尾部写入 `setup.logTail`。子进程环境清理 `PYTHONPATH`/`PYTHONHOME`/`PYTHONSTARTUP`，并把 `PIP_CACHE_DIR`、`UV_CACHE_DIR`、`TMP/TEMP/TMPDIR` 指向 `<DSH_HOME>/sci-plot/` 下。
4. **校验**：`resolvePython({ force: true })` 重新探测插件 venv 并实际 import 四个包，通过后 `setup.state = 'done'`；否则 `failed` 并附带错误与日志尾部。

辅助导出：`startSetup()`、`waitForSetup()`、`getSetupState()`、`venvPython()`、`dshHome()`、`dataRoot()`。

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
  "sequence": { "x": { "kind": "arithmetic", "start": 0, "param": 0.5 }, "y": null }
}
```

`selection` 可省略/null（等价于全部行列）；`sequence` 可省略，`x`/`y` 为 null 表示不启用。

校验（`index.js` + `selection.js`）：

- `chartType` 必须在白名单 `line, scatter, bar, area, box, violin, hist, heatmap` 中，否则 400 `invalid_chart`。
- `columns` / `rows` 规整为非空字符串矩阵：列数 ≤ 200、行数 ≤ 200000、总单元格 ≤ 2,000,000，空列名补 `列N`。
- `sanitizeSelection(raw, rowCount, colCount)`：`orientation` 非 `rows` 即 `columns`；行列起止为 1-based 含端点，越界夹到 `[1, 总数]`，起止写反自动交换；空/null 取全范围；同时记录 `explicitRows/explicitCols`（用于沙箱提示描述，裁剪本身总是使用有效范围）。`sliceTable` 只保留选区内列与行（新数组），客户端始终发送完整表格，由宿主按选区裁剪。
- `sanitizeSequence(raw, chartType, orientation)`：`kind` 只允许 `arithmetic` / `geometric`；起始项与参数必须有限；等比要求起始项 ≠ 0 且公比 > 0；横纵同时启用报 400 `invalid_sequence`；横轴数列仅 `line/scatter/bar/area`；`heatmap` 不允许纵轴数列；按行模式 `box/violin` 不允许纵轴数列。
- 映射：`xColumn` 不在选区内列中则置 `null`；`yColumns` 去重并过滤掉不在选区内/不存在的列；数量 > 20 返回 400。`heatmap` 忽略 `xColumn/yColumns`；按行模式忽略映射（`xColumn=null, yColumns=[]`，由 Worker 推导）；纵轴生成数列时强制 `yColumns=[]`（不再要求选数值列）；横轴生成数列时 `xColumn=null`；其他图型/按列模式无纵轴数列时要求至少 1 个 `yColumns`，否则 400 `invalid_data`。

处理流程（`python.js`）：

1. `resolvePython()` 返回已缓存的可用解释器；未就绪返回 503 `{ ok: false, error: 'no_python_env', message: hint }`。
2. 输出目录 `%DSH_HOME%/sci-plot/output/<runId>/`（`runId` 形如 `YYYYMMDD-HHmmss-xxxxxx`）。
3. spawn `<python> plot_worker.py`，`cwd` 为插件根目录；清理 `PYTHONPATH` / `PYTHONHOME` / `PYTHONSTARTUP`，设置 `PYTHONUTF8=1`、`PYTHONIOENCODING=utf-8`、`MPLBACKEND=Agg`、`windowsHide: true`。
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

- 输入：stdin JSON（`chartType`、`columns`、`rows`、`xColumn`、`yColumns`、`orientation`、`selection`、`sequence`、`outputDir`；`columns/rows` 已由宿主按选区裁剪）；输出：最后一行 `@@RESULT@@ {"ok": true, warnings, notes, stats}` 或 `{"ok": false, code, error}`（进程以 0 退出，由宿主读取该行）；未捕获异常也会转成 `@@RESULT@@` 失败行。
- 选区与生成数列：
  - `orientation === 'rows'` 且非热力图时先 `transform_rows(df, chart_type, warnings, notes, row_offset)`：`row_offset = selection.rowStart - 1`。`row_label_column` 检查首列是否含非数值文本，若有则作为行标签列不参与取值；`line/scatter/bar/area` 转成 `[x_name='列名', 行标签1..行k]`（列名成为横轴类别，每行一条系列）；`box/violin` 转成 `分组/数值` 长表（忽略非数值并计 warning）；`hist` 转成每行一列；热力图直接使用裁剪后的表。`notes` 追加「按行选取：…」。
  - 生成数列：`gen_sequence(cfg, n)` 按 `n = len(df)` 生成 `start + param*i`（等差）或 `start * param^i`（等比，要求起始项 ≠ 0、公比 > 0，溢出或非有限值报错）。横轴数列新增合成列 `生成数列`（重名用 `unique_col_name`）并替换 `xcol`；纵轴数列新增合成列并令 `ycols = [synth_y]`；`notes` 记录「横轴/纵轴使用生成数列（等差/等比，起始项…，公差/公比…，共 N 项）」。横纵同时存在直接报 `invalid_request`。
- 统计与图片尺寸：`stats` 含 `rows`（裁剪后原始源行数 `source_rows`）、`cols`、`orientation`、`series`（热力图为列数）、`points`（有效 y 值数量）、`figInches`（保存前 `fig.get_size_inches()`）以及 `imageSize`（保存后 `png_size` 读取 PNG IHDR：`width/height/dpi:300/inches/mm`）。
- 通用样式：Okabe-Ito 色盲友好调色板（`#0072B2 #E69F00 #009E73 #CC79A7 #D55E00 #56B4E9 #8C564B #7F7F7F #BCBD22 #17BECF`）；`font.family = ['Arial', 'Microsoft YaHei', 'SimHei', 'DejaVu Sans']` 逐字形回退中文；`savefig.dpi = 300`；默认画幅约 6.4 × 4.2 英寸，`tight bbox`；统一去上/右边框（`sns.despine`）。
- 数据清洗：按列解析数值（失败/空值视为缺失，整列无数值时按图型报错或跳过，并在 `warnings` 记录被忽略的非数值单元格数量）；分类轴标签过长时自动换行。
- 图型实现：
  - `line`：按系列循环颜色与标记；多系列时显示图例；横轴为文本分类时按首次出现顺序排列，重复分类取均值并追加 `notes`。
  - `scatter`：多系列散点，不同标记；分类横轴规则同 `line`。
  - `bar`：分类横轴；同一分类同一系列有多行时按组均值绘制并带标准差（SD）误差棒，追加 `notes`；分类过多时画幅自动加宽。
  - `area`：折线下方半透明填充；分类横轴重复时按均值聚合。
  - `box` / `violin`：数据转为长表（`group/value/variable`）；不分组时每个数值列一组；分组列取值 > 30 时退回不分组并 `warnings`；小提琴图 `density_norm="width"`，旧版 seaborn 回退 `scale="width"`。
  - `hist`：多列分布叠加（`histplot`，density + step）；某列唯一值 ≥ 8 且样本数 ≥ 20 时叠加 KDE 曲线；样本 < 3 时给出警告。
  - `heatmap`：全部数值列（最多前 30 列，超出时 `warnings`）的 Pearson 相关矩阵，`RdBu_r` 色带固定 −1..1；列数 ≤ 12 时在格内标注两位小数；数值列不足 2 个时报错。
- 错误码：`missing_packages`（import 失败，宿主会附带安装提示）、`invalid_request`、`render_failed`。

## 客户端（`src/client.js`）

- 注册：
  - `ctx.locale.register('sciPlot', { zh, en })`：界面文案字典，中英文对照，组件内通过 `t()` 取词。
  - `ctx.slots.inject('main', …)`：`key: 'sci-plot'` 的主面板，`inject: () => ({ remote: ctx.remote })`；`inject = ['slots', 'locale', 'layout', 'remote', 'remote.models']`。
  - `ctx.slots.inject('sidebar.panellist', …)`：`id: 'sci-plot'`、`order: 27` 的侧边栏入口，图标为 `PanelIcon`。
- 主面板状态：当前数据（`columns/rows/source/types/meta`）、图型（默认 `line`）、数据映射（`xColumn/yColumns/groupColumn`）、是否手动改过映射（`mappingTouched`）、渲染结果、`busy`、`error`、Python 环境状态；新增 `selection`（`orientation/rowStart/rowEnd/colStart/colEnd`，起止为空串表示全部）、`seqX/seqY`（`enabled/kind/start/param`）、`tab`（`auto | sandbox`）、`dragActive`、模型目录状态（`models/modelsStatus/modelsError/modelSel/effort`）与临时对话（`chat/chatInput`）。
- 交互流程：
  - **文件与拖拽**：`loadFile(file)` 统一校验扩展名与 32 MB 上限，`ArrayBuffer` 转 base64 后 `POST /api/sci-plot/parse`；成功后替换数据集、重置选区/生成数列/沙箱对话并清空结果。根节点挂 `dragenter/dragover/dragleave/drop`（`hasFileDrag` 检查 `dataTransfer.types` 含 `files` 或 `items` 含 file），仅文件拖拽时显示 `.sp-drop` 投放层（`position:absolute; inset:0; pointer-events:none`），`dragover/drop` 均 `preventDefault`；`dragleave` 用 `relatedTarget` 判断是否仍在根内；多文件取第一个；`busy` 时 drop 拒绝并提示。顶部文件按钮仍走同一个 `loadFile`。
  - **「新建空表格」**：默认 3 列（`列1..列3`）× 8 行空值；列名/单元格可直接编辑；「＋ 添加行」「＋ 添加列」扩展；列类型随输入实时推断（纯数字 → 数值徽标）。
  - **数据源卡片**：展示文件名/来源、「N 行 × M 列」、CSV 分隔符与编码或 Excel 工作表名，以及只读预览（前 100 行，sticky 表头，数值/文本类型徽标）；空表格为可编辑表格。
  - **数据选区卡片**：`effectiveSelection` 在客户端同样做越界夹取与起止交换（与宿主一致）用于摘要显示「当前选区：第 r1–r2 行（已选 rs 行，共 rc 行）、第 c1–c2 列（已选 cs 列，共 cc 列）」；四个数字输入框（`data-range=row-start/row-end/col-start/col-end`）留空表示全部；下拉切换按列/按行（`data-selection-orientation`）。`selectionPayload` 发送原始起止（空为 null），保留 `explicitRows/explicitCols` 语义。
  - **自动成图页签**：图形卡片 8 个 `.sp-chart-tile`；映射区只列出选区内列（`scoped`）：按列模式的折线/散点/柱状/面积提供横轴列下拉（`xColumn` 不在选区内则回退选区首列）+ 数值 chips（默认映射仍基于全部列，提交时按选区内列过滤）；箱线/小提琴提供分组列下拉（仅选区内文本列 + 「不分组」）+ chips；直方图只有 chips；热力图只有提示文案。按行模式隐藏 chips 并显示对应图型说明（`data-rows-hint`），提交 `xColumn=null, yColumns=[]`，由 Worker 推导。
  - **生成数列控件**：映射区中 `SequenceControls`（`data-seq-axis=x|y`）包含启用复选框（`data-seq-toggle`）、类型下拉（`data-seq-kind`，等差/等比）、起始项（`data-seq-start`）、公差/公比（`data-seq-param`）与长度提示（`data-seq-length`，长度 = 按列时选中的行数，按行时选区内数值列数）。启用一侧自动关闭另一侧；`useEffect` 在切换图型/方向时关闭不支持的数列（热力图两侧、横轴仅 line/scatter/bar/area、按行 box/violin 禁纵轴）；纵轴启用时隐藏 chips 并显示替代说明；`makeSequencePayload` 在客户端先校验数字/等比规则；`onRender` 提交 `{ chartType, columns, rows, xColumn, yColumns, selection, sequence }`（完整行列表 + 选区，由宿主裁剪；不使用前端过滤行，保证行号与预览一致）。
  - **结果卡片**：显示 PNG（data URL）、`图表名 · N 行 · K 个系列 · 用时 X 秒`、实际尺寸框（`ImageSizeBox`，`data-image-size`，将 `stats.imageSize` 换算为「W × H 像素 · X × Y 英寸（A × B mm）· 300 dpi」）、`warnings`、`notes` 与三个 `download` 链接（`科研图-<图型名>.png|svg|pdf`）。
  - **沙箱页签**：`loadModels()` 调用 `remote.models.catalog()`（结果 `{ ok:true, value: catalog }`；缺失接口时报 `sandboxModelUnavailable`），从 `catalog.groups[].models[]` 读取 `group.id` 作 provider、`model.id` 作 model、`model.name/displayName` 作显示名、`model.reasoning.efforts`（兼容字符串或 `{id,name}` 对象）与 `defaultEffort`；默认优先当前有效选择 / `catalog.default` / 第一项。`ThinkingControls`（仅当模型声明 efforts 时渲染，`data-thinking-controls`）提供思考开关（`data-thinking-toggle`）与档位下拉（`data-effort-select`，关闭思考时隐藏；用 `lastLevelRef` 记住上次档位）；无 `off` 的模型只显示档位。切换模型重置 `effort=''`；发送时 `reasoningEffort: effort || undefined`（未选过不传，沿用模型默认）。临时对话消息列表（`data-chat`）展示用户/模型消息与 `renderExecution`（成功：状态+耗时、图片、`ImageSizeBox`、PNG/SVG/PDF 下载、stdout details、查看脚本 details；失败：错误文案/`message`、stderr stdout details、脚本 details）；发送前把上一轮执行摘要经 `executionFeedback()` 追加到对应 assistant 历史 content（不重发 data URL），请求失败时撤回本次用户消息并还原输入；清空对话/换数据会清空历史。输入框支持 Ctrl/⌘+Enter 发送。
  - **环境提示条**：首次挂载请求 `GET /api/sci-plot/env`；未就绪时在顶部显示提示条：`setup.state` 为 `idle` 时自动调用一次 `POST /api/sci-plot/setup`（每个页面会话只自动触发一次）；`installing` 时显示当前 `setup.message`、spinner 并每 1.5 秒轮询 `GET /env`，完成后提示条随 `ready: true` 消失；`failed` 时显示错误信息、镜像尝试列表（`.sp-setup-list`）、手动兜底命令与「重试安装」「重新检测」按钮；错误以红色可关闭提示框显示。
  - 样式：组件挂载时注入 `.sp-` 前缀的 `<style>`，卸载时移除；颜色使用 dsh 主题变量（`--dsw-alias-*`），在宿主外预览时由验证脚本提供兜底色。

## 第三方许可

- `vendor/xlsx-0.20.3/`：SheetJS Community Edition 0.20.3，Apache License 2.0，见该目录内 `LICENSE`。

## 验证脚本（位于工作区 `E:\github\_dsh-sci-plot-workspace\tmp\`，不进插件仓库）

| 脚本 | 覆盖 |
|---|---|
| `verify-skeleton.mjs` | 清单/导出/files 字段（含 `selection.js`、`model_plot.js`、`requirements.txt`）、5 条宿主路由注册（含 `sandbox/chat`）及 `inject`（connection+llm）、`client.js` 的 ModuleLoader 形状与插槽注册（含 `remote`/`remote.models`）、locale 元数据（38 项） |
| `verify-pipeline.mjs` | 用真实宿主模块 + 真实 Python venv + mock `ctx.llm` 覆盖文件解析（UTF-8/GBK/Excel/错误文件）、环境探测、11 个基础渲染场景、PNG 真实尺寸核对、列选区/反序范围/按行各图型/仅文本列 422、横轴/纵轴等差等比数列与互斥/非法参数 400，以及沙箱端到端（提示词含数据与选区、`content` 为 parts 数组、`prepareCall` 参数、代码块提取、真实沙箱执行回传 PNG/SVG、脚本报错、无代码、模型失败 502、缺模型/空消息 400）（120 项），产物写入 `tmp/out/` |
| `verify-ui.mjs` | 真实客户端组件 + 真实 CSS，在 headless Edge（CDP）中跑 7 个场景（空状态 / 自动安装失败提示 / 自动安装中→完成后提示消失 / 导入文件→折线图→热力图→箱线图→选区与列数/按行/生成数列 / 新建表格→柱状图 / 文件拖入 / 模型脚本绘图沙箱），DOM 断言 91 项，截图到 `tmp/preview/ui-*.png` |
| `verify-setup.mjs` | 新电脑模拟：把 `DSH_HOME` 指向空的 `tmp/fresh-home`，验证 `env` 未就绪 → `POST setup` 自动用 DSH 内置运行时 Python 创建 venv、经镜像安装依赖 → `ready: true` → 用新环境真实渲染折线图并校验二次 setup 短路（8 项；首次约 25 秒，依赖网络下载速度；加 `--keep` 保留临时 home）。第三轮未改动依赖安装流程，该脚本本身未修改 |

## 待办与已知限制

- 尚未实际安装到本机 dsh 的 `web` / `desktop` profile 做宿主内联调（`dsh plugin --profile web add E:\github\dsh-sci-plot`，并按需重启宿主）。
- 本阶段按要求不提供出图设置、标题/坐标轴自定义、图片导出路径选择、绘图历史/方案保存等额外功能。
- 自动补齐依赖网络下载 matplotlib/seaborn 等 wheel（以及没有 DSH 运行时/系统 Python 时 uv 下载 Python 3.12）；离线或内网环境需先手动准备 `SCI_PLOT_PYTHON` 或预置插件 venv。暂不支持离线 wheelhouse 配置。
- 自动补齐若在 `~/.dsh/dsh-runtimes` 不存在且系统无 Python（npm 版 `dsh web` 精简环境）时依赖本机已有 `uv`；没有 `uv` 时会在面板给出安装提示。
- Excel 仅读取第一个工作表；CSV 仅支持单表；不支持 `.xls` 加密文件或多 sheet 选择。
- 非数值单元格在绘图时被忽略（预览阶段列类型按整列推断）。
- **模型脚本绘图（沙箱）不是安全沙箱**：仅有独立临时目录、`python -I`、环境变量清理、90 秒超时和目录即用即删，没有容器/网络隔离/内存与磁盘配额；脚本以宿主用户权限运行，仅适合执行可信模型为绘图生成的脚本。
- 沙箱脚本需自行保存 `figure.png`（可带 `figure.svg`/`figure.pdf`）；未保存图片会按执行失败展示，并把错误反馈给模型在下一轮修正。`dpi` 在 `stats.imageSize`/`executed.figure` 中固定按 300 记录，若模型脚本保存为其他 dpi，物理尺寸（英寸/mm）按 300 dpi 换算会与文件真实分辨率不同，但像素宽高为真实值。
- 选区行列范围为 1-based 含端点连续区间，暂不支持多段不连续选区；生成数列横纵不可同时启用，纵向数列在直方图/热力图及按行箱线/小提琴图中不可用。
- 沙箱对话历史最多保留 20 条发送给模型（超过时由宿主拒绝并提示清空对话），单条内容上限 24000 字符；模型没有代码块回复时不执行脚本，仅展示文字。
- 版本号仅在正式上传 GitHub/发版时统一变更；本地功能改动记录在本文件与 `README.md` 的「变更记录」中。

## 变更记录（未发布，version 仍为 0.1.0）

- **第一轮**：骨架（`package.json`、`cordis.patch.yml`、`index.js`、`icon.svg`、locale、构建脚本）。
- **第二轮**：核心管线（`parse.js`、`python.js`、`plot_worker.py`、8 种图型、客户端界面）；新电脑环境自动补齐（env/setup 路由、内置运行时 Python 优先、插件 venv 建环境、镜像回退、uv 兜底、安装进度与界面自动触发）。
- **第三轮**：拖入文件；模型脚本绘图（沙箱）页签、模型/思考档位选择、临时对话与 `POST api/sci-plot/sandbox/chat`（`model_plot.js`）；数据选区（`selection.js`、按列/按行、指定行列为 1-based 含端点范围）；生成数列（等差/等比，长度随另一维度，横纵互斥）；PNG 真实尺寸显示（`stats.imageSize`、`normalizeStats` 兜底、`ImageSizeBox`）。