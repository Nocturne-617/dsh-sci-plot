# 科研绘图 —— 实现细节

## 当前状态

核心管线已实现：**导入 / 录入数据 → 选择图形与数据映射 → Python（matplotlib / seaborn）出图 → 预览与下载**。

当前不包含出图设置（字体、字号、画幅、配色、坐标轴、标题等）或其他额外功能；后续若增加需同步更新本文件与 README。

## 目录结构

| 文件 | 职责 |
|---|---|
| `package.json` | 包声明：`dsh.bundle.patch` 指向 `cordis.patch.yml`，`dsh.client` 声明 Web 客户端入口；`files` 列出全部运行文件（含 `parse.js`、`python.js`、`plot_worker.py`、`vendor`） |
| `cordis.patch.yml` | 将 `id: sci-plot`、`name: '@local/dsh-sci-plot'` 的插件行插入 profile 层叠 |
| `index.js` | 宿主入口：`name` / `inject` / `apply(ctx)`，注册 env / parse / render 三个路由并校验请求 |
| `parse.js` | 数据文件解析：CSV/TSV/TXT（多编码、多分隔符、RFC4180）与 Excel 首个工作表，列类型推断与列名去重，导出大小/行列上限常量 |
| `python.js` | Python 绘图环境探测（缓存）、venv 安装提示、spawn `plot_worker.py`、产物读取与输出目录清理 |
| `plot_worker.py` | Python 绘图 Worker：读取 stdin JSON，按图型用 matplotlib/seaborn 绘制并输出 PNG/SVG/PDF |
| `vendor/xlsx-0.20.3/` | SheetJS Community Edition 0.20.3（`xlsx.mjs`、`LICENSE`、`README.md`），供 `parse.js` 解析 Excel |
| `src/client.js` | 客户端源码（`React.createElement`，无 JSX）：侧边栏入口与主面板（数据源、图型选择、数据映射、结果与下载） |
| `build.mjs` | 用 esbuild 把 `src/client.js` 打成 `window.__ModuleLoader__.load({ id, factory })` 形状的 `client.js` |
| `client.js` | 构建产物，随仓库提交 |
| `locale/zh.json`、`locale/en.json` | 插件管理页显示的标题与描述，以及面板名 |
| `icon.svg` | 插件图标 |
| `README.md` | 功能说明、图型与映射、环境安装、安装与使用、变更记录 |
| `docs/DETAIL.md` | 本文件：实现细节 |

## 宿主路由

所有响应 `content-type: application/json; charset=utf-8`，并带 `cache-control: no-store`。

### `GET /api/sci-plot/env`

探测 Python 绘图环境；带 `?refresh=1` 时强制重新探测（忽略进程内缓存）。

- 就绪：`{ ok: true, ready: true, source, python, version, packages: ['numpy','pandas','matplotlib','seaborn'] }`
- 未就绪：`{ ok: true, ready: false, packages, attempts: [{ source, detail, version? }], hint }`，`hint` 为多行中文安装提示（含 uv venv / uv pip install 命令）。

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
  "yColumns": ["温度_C"]
}
```

校验（`index.js`）：

- `chartType` 必须在白名单 `line, scatter, bar, area, box, violin, hist, heatmap` 中，否则 400 `invalid_chart`。
- `columns` / `rows` 规整为非空字符串矩阵：列数 ≤ 200、行数 ≤ 200000、总单元格 ≤ 2,000,000，空列名补 `列N`。
- `xColumn` 不在列名中则置 `null`；`yColumns` 去重并过滤掉不存在的列；数量 > 20 返回 400。
- `hist` / `heatmap` 忽略 `xColumn` 与 `yColumns`（`heatmap` 强制 `yColumns = []`）；其他图型要求至少 1 个 `yColumns`。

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
  "notes": [],
  "stats": { "rows": 24, "series": 2, "points": 48, "figInches": [6.4, 4.2] },
  "elapsedMs": 1730,
  "files": { "png": "data:image/png;base64,...", "svg": "data:image/svg+xml;base64,...", "pdf": "data:application/pdf;base64,..." }
}
```

错误状态码：`invalid_chart` / `invalid_data` / `invalid_request` → 400；`no_python_env` → 503；其余绘图失败 → 422（`error` 为 `render_failed` 或 Worker 返回的 `code`，`message` 为中文说明）；未预期异常 → 500。

## Python 环境探测

- 候选顺序：`SCI_PLOT_PYTHON` → `%DSH_HOME%/sci-plot/venv`（Windows `Scripts/python.exe`，其他平台 `bin/python`）→ Windows 的 `py -3` 与已知用户级 Python 路径（`AppData/Local/Python/bin/python.exe`、`AppData/Local/Programs/Python/Python3{12,11,10}/python.exe`、`C:\Python3{12,11}\python.exe`，存在才加入）→ `python` → `python3`。
- 每个候选运行一段内联探测脚本，实际检查 `numpy/pandas/matplotlib/seaborn` 是否可 import（`importlib.util.find_spec`），返回 Python 版本、`sys.executable` 与缺失包列表（15 秒超时）。
- 可用结果缓存在模块变量 `resolved` 中；若 Worker 启动失败（如解释器被移除）且错误匹配 `无法启动|ENOENT`，会强制重新探测并重试一次。

## 绘图 Worker（`plot_worker.py`）

- 输入：stdin JSON（`chartType`、`columns`、`rows`、`xColumn`、`yColumns`、`outputDir`）；输出：最后一行 `@@RESULT@@ {"ok": true, warnings, notes, stats}` 或 `{"ok": false, code, error}`（进程以 0 退出，由宿主读取该行）；未捕获异常也会转成 `@@RESULT@@` 失败行。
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
  - `ctx.slots.inject('main', …)`：`key: 'sci-plot'` 的主面板。
  - `ctx.slots.inject('sidebar.panellist', …)`：`id: 'sci-plot'`、`order: 27` 的侧边栏入口，图标为 `PanelIcon`。
- 主面板状态：当前数据（`columns/rows/source/types/meta`）、图型（默认 `line`）、数据映射（`xColumn/yColumns/groupColumn`）、是否手动改过映射（`mappingTouched`）、渲染结果、`busy`、`error`、Python 环境状态。
- 交互流程：
  - 「导入 CSV / Excel」：隐藏的 `<input type=file accept=".csv,.tsv,.txt,.xlsx,.xls,.xlsm">`，读取为 base64 后 `POST /api/sci-plot/parse`；成功后替换数据集，`mappingTouched=false` 时按 `defaultMapping` 自动生成映射（横轴优先取首列，数值列为除横轴外的数值列；箱线/小提琴优先取首个文本列作分组列）。
  - 「新建空表格」：默认 3 列（`列1..列3`）× 8 行空值；列名输入框、单元格输入框可直接编辑；「＋ 添加行」「＋ 添加列」扩展；列类型随输入实时推断（纯数字 → 数值徽标）。
  - 数据源卡片展示文件名/来源、「N 行 × M 列」、CSV 的分隔符与编码或 Excel 的工作表名，以及只读预览（前 100 行，sticky 表头，数值/文本类型徽标）。
  - 图形卡片展示 8 个 `.sp-chart-tile`（名称 + 一句话描述）；选中后更新 `.sp-desc` 描述与数据映射区：折线/散点/柱状/面积提供横轴列下拉 + 数值列多选 chips；箱线/小提琴提供分组列下拉（仅文本列 + 「不分组」选项）+ 数值列 chips；直方图只显示数值列 chips；热力图只显示提示文案（使用全部数值列）。
  - 「生成图形」调用 `POST /api/sci-plot/render`；结果卡片显示 PNG（data URL）、`图表名 · N 行 · K 个系列 · 用时 X 秒` 元信息、`warnings` 列表、`notes` 文本，以及三个 `download` 链接（`科研图-<图型名>.png|svg|pdf`）。
  - 首次挂载请求 `GET /api/sci-plot/env`；未就绪时在顶部显示警告条（含 Python 安装提示与「重新检测」按钮）；错误以红色可关闭提示框显示。
  - 样式：组件挂载时注入 `.sp-` 前缀的 `<style>`，卸载时移除；颜色使用 dsh 主题变量（`--dsw-alias-*`），在宿主外预览时由验证脚本提供兜底色。

## 第三方许可

- `vendor/xlsx-0.20.3/`：SheetJS Community Edition 0.20.3，Apache License 2.0，见该目录内 `LICENSE`。

## 验证脚本（位于工作区 `E:\github\_dsh-sci-plot-workspace\tmp\`，不进插件仓库）

| 脚本 | 覆盖 |
|---|---|
| `verify-skeleton.mjs` | 清单/导出/files 字段、3 条宿主路由注册、`client.js` 的 ModuleLoader 形状与插槽注册、locale 元数据（27 项） |
| `verify-pipeline.mjs` | 用真实宿主模块 + 真实 Python venv 覆盖文件解析（UTF-8/GBK/Excel/错误文件）、环境探测与 11 个渲染场景（61 项），生成样例数据到 `tmp/data/`、出图产物到 `tmp/out/` |
| `verify-ui.mjs` | 真实客户端组件 + 真实 CSS，在 headless Edge（CDP）中跑 4 个场景（空状态 / 环境缺失 / 导入文件→折线图→热力图→箱线图 / 新建表格→柱状图），DOM 断言 34 项，截图到 `tmp/preview/ui-*.png` |

## 待办与已知限制

- 尚未实际安装到本机 dsh 的 `web` / `desktop` profile 做宿主内联调（`dsh plugin --profile web add E:\github\dsh-sci-plot`，并按需重启宿主）。
- 本阶段按要求不提供出图设置、标题/坐标轴自定义、图片导出路径选择、绘图历史/方案保存等额外功能。
- Excel 仅读取第一个工作表；CSV 仅支持单表；不支持 `.xls` 加密文件或多 sheet 选择。
- 非数值单元格在绘图时被忽略（预览阶段列类型按整列推断）。
- 版本号仅在正式上传 GitHub/发版时统一变更；本地功能改动记录在本文件与 `README.md` 的「变更记录」中。