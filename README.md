# 科研绘图（DSH 插件）

在 DeepSeek Harness 侧边栏增加「科研绘图」主面板：导入研究数据、选择常见图型，由本机 **matplotlib / seaborn** 生成高质量科研插图，并可导出 PNG（300 dpi）/ SVG / PDF。

> 当前状态：**核心流程已实现**（导入/拖入/录入数据 → 选择图形与数据选区 → 生成与导出），支持在新电脑上**自动补齐 Python 绘图环境**，并提供与自动成图分开的**模型脚本绘图（沙箱）**。本阶段仍不提供出图设置等其他功能。

包版本：`0.1.0`（版本号仅在上传 GitHub 时统一变更）  
包名：`@local/dsh-sci-plot`

## 功能

- **数据来源**
  - 文件拖入：把 `.csv` / `.tsv` / `.txt` / `.xlsx` / `.xls` / `.xlsm` 文件拖到面板任意位置即可载入（根节点拦截 drag/drop 防止浏览器直接打开文件，投放层 `pointer-events:none` 不遮挡事件）；一次拖入多个文件时只取第一个；解析进行中拒绝换文件并提示。
  - 导入 `.csv` / `.tsv` / `.txt`：UTF-8（含 BOM）优先，严格 UTF-8 解码失败时回退 GB18030；自动识别逗号、制表符、分号、竖线分隔符。
  - 导入 `.xlsx` / `.xls` / `.xlsm`：读取第一个工作表（使用内置的 SheetJS 0.20.3，已随插件打包在 `vendor/` 下）。
  - 新建空表格：默认 8 行 × 3 列，可「＋ 添加行」「＋ 添加列」、修改列名、直接在单元格填写数据，随输入自动推断列类型（数值 / 文本）。
  - 数据预览：显示文件名、行列数、编码/分隔符或工作表信息，以及前 100 行只读预览。
  - 限制：单个文件不超过 32 MB；最多 200000 行、200 列（超出部分自动截断）；按整列取值自动判断数值列 / 文本列。
- **图型（8 种）**：折线图、散点图、柱状图、面积图、箱线图、小提琴图、直方图、相关性热力图。
- **数据选区**：可按列（每列一个数据维度）或按行（每行一条系列/分组）绘图，并可指定第 x–y 行、第 x–y 列范围（1-based，含端点；留空表示全部，起止写反自动交换）。按行时第一列为文本则作为行标签列、不参与取值，否则用「第 N 行」；不同图型自动把行转成系列（折线/散点/柱状/面积）、长表（箱线/小提琴）或分布（直方图），热力图直接对选区内的数值列算相关。
- **生成数列**：横轴或纵轴可用等差/等比数列替换真实数据，用户只需指定起始项与公差/公比，数列长度自动取另一维度数据长度（按列=选中的行数；按行=选中的数值列数）。横纵不能同时启用（勾选一侧自动关闭另一侧）；横轴数列仅支持折线/散点/柱状/面积图；按行模式箱线/小提琴不支持纵轴数列；启用纵轴数列时忽略所选数值列。
- **数据映射**：随数据自动给出默认映射（可手动改）；只取数值列作绘图数据，文本列可用于横轴/分组；映射范围随选区变化，映射区只列出选区内的列。
- **出图与导出**：每次出图返回 PNG / SVG / PDF 三种格式，面板内预览 PNG，并提供三个下载按钮；结果区显示**图片实际尺寸范围**（像素宽×高、英寸、毫米与 dpi，由 PNG IHDR 实际像素换算）。
- **模型脚本绘图（沙箱）**：与自动成图以「自动成图 / 模型脚本绘图（沙箱）」页签分隔。可选择宿主已配置的模型（通过 `remote.models.catalog()` 读取，含思考开关与思考档位，关闭思考传 `off`，未选档位不传 `reasoningEffort` 沿用模型默认），在临时对话区用自然语言描述需求；模型返回的 Python 代码块由插件在独立沙箱目录执行（写入选区裁剪后的 `data.csv`、`python -I` 隔离模式、干净环境变量、90 秒超时），回传回复、生成的脚本、stdout/stderr、图片（PNG 必选，可含 SVG/PDF）及真实尺寸；失败时把 stderr 摘要附到下一轮对话供模型修正。对话仅保存在本页面，换数据或清空即丢弃。
- **环境自动补齐**：插件安装到新电脑后首次打开面板时，自动使用 DSH 内置 Python 运行时在 `~/.dsh/sci-plot/venv` 创建插件独立虚拟环境并安装 `requirements.txt`（matplotlib / seaborn 等），界面显示进度，完成后即可直接出图；不会修改系统 Python，也无需用户手动执行命令。

## 图型与数据映射

| 图型 | `chartType` | 数据映射 | 说明 |
|---|---|---|---|
| 折线图 | `line` | 横轴列 + 一个或多个数值列 | 横轴为文本分类且重复时按分类均值聚合，并在结果说明中提示 |
| 散点图 | `scatter` | 横轴列 + 一个或多个数值列 | 横轴为文本分类且重复时按分类均值聚合 |
| 柱状图 | `bar` | 横轴列 + 一个或多个数值列 | 同一分类出现多行时按组均值 ± 标准差（SD）绘制，并给出提示 |
| 面积图 | `area` | 横轴列 + 一个或多个数值列 | 横轴为文本分类且重复时按分类均值聚合 |
| 箱线图 | `box` | 分组列（仅列出文本列，可不分组）+ 一个或多个数值列 | 不分组时每个数值列一组；分组列取值超过 30 个时自动改为不分组并提示 |
| 小提琴图 | `violin` | 分组列（仅列出文本列，可不分组）+ 一个或多个数值列 | 与箱线图相同的分组规则 |
| 直方图 | `hist` | 一个或多个数值列 | 按列绘制分布；数据量足够（每组 ≥ 20 且唯一值 ≥ 8）时叠加 KDE 曲线 |
| 相关性热力图 | `heatmap` | 无需选择列，使用全部数值列 | Pearson 相关系数，色带固定 −1..1；数值列 ≤ 12 时标注系数，> 30 列时截断并警告 |

- 每次最多选择 20 个数值列；列名相同会自动去重；建议行数较多（> 200000）时先在外部裁剪。
- 配色采用 Okabe-Ito 色盲友好调色板；字体按 `Arial → Microsoft YaHei → SimHei → DejaVu Sans` 逐字形回退，中文正常显示。
- 画幅由 Python 按图型自适应（约 6 × 4 英寸起），PNG 300 dpi，SVG/PDF 为矢量输出；实际像素大小在结果区显示（由 PNG IHDR 读取，不是估算值）。

## 模型脚本绘图（沙箱）

- 入口：数据卡片与选区卡片下方的「模型脚本绘图（沙箱）」页签；与「自动成图」共用当前数据与数据选区（发送前按选区裁剪数据并写入沙箱 `data.csv`）。
- 模型选择：读取 dsh 宿主模型目录 `remote.models.catalog()`，默认优先目录的 `default` 模型，否则第一个；提供「刷新模型」。
- 思考控制：模型在目录中声明了 `reasoning.efforts` 才显示控件；`off` 表示关闭思考（关闭时隐藏档位选择并记住上次档位），档位来自目录（如 low/medium/high），模型未声明档位时不硬塞控件。请求中 `reasoningEffort` 仅在用户明确选过时携带。
- 临时对话：页面内消息列表（最多保留 20 条消息、单条最多 24000 字符，由宿主校验）；每次发送携带全部历史；上一轮成功/失败执行结果摘要会附加到历史里的 assistant 消息末尾供模型修正脚本；清空对话、导入新文件或新建空表格会清空历史。
- 沙箱执行（`model_plot.js`）：
  1. 取模型回复中**最后一个** Python 代码块（无语言标注的代码块也接受）；没有代码块时只显示回复，不执行。
  2. 在 `<DSH_HOME>/sci-plot/sandbox/<runId>/` 写入 `data.csv`（当前选区）与 `model_plot.py`。
  3. 使用插件 Python 环境以 `python -I model_plot.py` 运行（隔离模式，忽略 `PYTHONPATH` / 用户 site），环境变量清理 `PYTHONPATH/PYTHONHOME/PYTHONSTARTUP` 及名称含 `KEY/TOKEN/SECRET/PASSWORD/CREDENTIAL/AUTH` 的变量，`MPLBACKEND=Agg`，TMP 指向本次运行目录；90 秒超时（Windows 用 `taskkill /T /F` 结束进程树）。
  4. 执行成功且存在 PNG 时读取主图（优先 `figure.png`，否则按名称排序的首个 PNG），同时读取可选的 `figure.svg` / `figure.pdf`，返回图片、真实像素宽高（默认按 300 dpi 换算）、stdout/stderr 与脚本源码。
  5. 运行目录执行完即删除，仅保留空的 `sandbox/` 根目录。
- 说明与限制：沙箱隔离的是运行目录、环境变量、Python 导入路径与执行时间，**不是容器或内核级网络隔离**；脚本仍以当前用户权限运行，请只让可信模型生成并执行脚本。未生成 PNG（或未保存为当前目录下的 `figure.png`）会按失败返回并展示原因。

## 图片尺寸显示

自动成图与沙箱结果均在图片下方显示「实际尺寸 — W × H 像素 · X × Y 英寸（A × B mm）· 300 dpi」。自动成图由 `plot_worker.py` 直接用 PNG IHDR 的像素宽高换算（宿主 `normalizeStats` 在缺少时从 `figure.png` 兜底）；沙箱由 `pngPixelSize` 读取回传的 PNG 得到。

## Python 绘图环境

绘图由宿主进程调用 Python（`plot_worker.py`）完成，需要 `numpy`、`pandas`、`matplotlib`、`seaborn`（版本范围见仓库根目录 `requirements.txt`）。

### 探测顺序

每次出图按以下顺序寻找**已可用**的解释器（每个候选都会实际检查四个包是否都能 import）：

1. 环境变量 `SCI_PLOT_PYTHON` 指向的 python；
2. 插件独立虚拟环境 `%DSH_HOME%/sci-plot/venv`（默认 `~/.dsh/sci-plot/venv`）；
3. **DSH 内置运行时 Python**：`%DSH_HOME%/dsh-runtimes/*/dependencies/python`（也可用 `DSH_RUNTIMES_DIR` 指定根目录）。DSH 桌面端自带 Python 3.12 + pip + numpy/pandas，但通常没有 matplotlib/seaborn；
4. `py -3`、已知用户级 Python 安装路径（Windows）；
5. 系统 `python`、`python3`。

探测结果在进程内缓存，界面「重新检测」会强制刷新。

### 新电脑自动补齐（默认行为）

当以上候选都不可用时，打开面板会自动调用 `POST /api/sci-plot/setup` 在后台补齐环境，界面提示条显示当前步骤并每 1.5 秒刷新进度：

1. **选择基础 Python**：优先 `SCI_PLOT_PYTHON`，其次 DSH 内置运行时 Python，再其次系统 Python 3.10+（要求带 `venv`）。若都没有，则在本机查找 `uv`（`PATH`、`~/.local/bin`、`~/.cargo/bin` 等，或环境变量 `SCI_PLOT_UV`），用 `uv python install 3.12` 下载独立 Python 后继续。
2. **创建插件独立 venv**：`<DSH_HOME>/sci-plot/venv`。基础解释器是 DSH 内置运行时时使用 `--system-site-packages`，直接复用其自带的 numpy/pandas/pillow 等，只需下载 matplotlib、seaborn 及少量依赖；基础解释器是系统 Python 时安装 `requirements.txt` 里的全部四个包。
3. **安装依赖**：`<venv python> -m pip install -r requirements.txt`（或 `uv pip install --python <venv python> -r requirements.txt`），按 **默认源（含 `PIP_INDEX_URL`）→ 清华 TUNA → 阿里云 → 中科大 USTC** 自动重试，单个源失败会记录到失败面板的尝试列表中。
4. **校验**：重新探测并实际 import 四个包，通过后状态变为就绪。同一时间只运行一个安装任务；失败后不会自动循环重试，面板显示错误、镜像尝试记录与「重试安装」按钮。

环境变量：

- `SCI_PLOT_PYTHON`：优先使用的解释器（可用环境直接使用；作为基础解释器时用于创建 venv）；
- `SCI_PLOT_UV`：指定 `uv` 可执行文件路径；
- `DSH_RUNTIMES_DIR`：指定 DSH 运行时根目录（默认扫描 `$DSH_HOME/dsh-runtimes` 与 `~/.dsh/dsh-runtimes`）；
- `DSH_HOME`：覆盖默认 `~/.dsh`。venv、pip/uv 缓存与临时目录、绘图产物都在 `%DSH_HOME%/sci-plot/` 下（输出目录 `output/<runId>/figure.{png,svg,pdf}` 仅保留最近 30 个）；
- `PIP_INDEX_URL` 等 pip 常规环境变量照常生效；pip 缓存固定在 `%DSH_HOME%/sci-plot/cache/pip`，不写宿主 pip 缓存。

### 手动兜底

自动安装失败时，面板会给出可复制的命令，也可以手动执行（Windows 示例，Linux/macOS 把路径换成 `bin/python`）：

```powershell
uv venv "%USERPROFILE%\.dsh\sci-plot\venv" --python 3.12
uv pip install --python "%USERPROFILE%\.dsh\sci-plot\venv\Scripts\python.exe" -r requirements.txt
```

没有 uv 时可用 `python -m venv <目录>` 后在该环境中 `pip install -r requirements.txt`，或设置 `SCI_PLOT_PYTHON` 指向已装好这些包的 python。自动补齐失败时 `/api/sci-plot/render` 返回 503（`no_python_env`）。

## 路径

- 源码目录：本仓库根目录（clone 到哪就以哪里为准）

## 安装到 web profile

本地目录（link 安装，改源码即生效）：

```bash
dsh plugin --profile web add /path/to/dsh-sci-plot
```

或使用 GitHub（如已建立远端仓库）：

```bash
dsh plugin --profile web add github:<owner>/dsh-sci-plot
```

若正在运行的 `dsh web` 未通过 HMR 加载新包，请重启一次（不要重复启动多个实例）：

```bash
dsh web
```

也可在 Web UI：**插件 → 添加插件 → 选择本地目录**，指向本目录。

## 安装到桌面端（desktop profile）

官方桌面端使用独立的 `desktop` profile，和命令行的 `web` profile 分开。装进 `web` 的插件不会出现在桌面端。安装命令比 web 多一个 `desktop`。

```bash
dsh plugin --profile desktop add /path/to/dsh-sci-plot
```

装好后重新打开桌面端。也可以在桌面端的「插件」页面安装。

卸载：

```bash
dsh plugin --profile desktop remove @local/dsh-sci-plot
```

## 构建

`client.js` 是 `src/client.js` 经 esbuild 打包的产物，随仓库提交（安装流程 `npm ci --omit=dev` 不会安装 devDependencies，也不会执行构建）。`react` 与 `@deepseek-ai/*` 为 external，第三方库若引入会被打进产物。

```bash
cd dsh-sci-plot
npm install          # 仅首次，安装 devDependencies（esbuild / react）
npm run build        # 生成 client.js
```

改完 `src/` 必须重新 `npm run build`，并让宿主重新加载（本地 link 安装时重启或重新启用插件）。

## 使用

1. 打开 `http://127.0.0.1:3080`（或桌面端），点击左侧边栏「科研绘图」。首次使用若本机尚无绘图环境，面板顶部会自动开始准备（显示进度），等待几秒到几十秒即可。
2. 点击顶部「导入 CSV / Excel」上传数据文件、把文件直接拖入面板，或点击「新建空表格」录入数据（可增删行列、改列名）。
3. 在「数据选区」卡片选择「按列 / 按行」以及可选的行范围、列范围；需要虚拟坐标时在映射区的「横轴/纵轴使用生成数列」中指定起始项与公差/公比（两侧互斥）。
4. 在「自动成图」页签的「选择图形」中点击一个图型卡片，然后在「数据映射」中确认/调整横轴列、分组列与数值列。
5. 点击「生成图形」，等待 Python 出图；结果卡片显示图片、实际尺寸、说明（行数/系列数/耗时）、提示与注意事项；点击「保存 PNG / SVG / PDF」下载。
6. 需要使用模型脚本绘图时，切换到「模型脚本绘图（沙箱）」页签，选择模型与思考档位，在临时对话区描述需求并发送；等待模型编写脚本、沙箱执行并回传图片（可展开查看脚本与 stdout/stderr，失败可继续对话让模型修正）。

## 实现说明

- **Host**：`index.js`、`parse.js`、`selection.js`、`model_plot.js`、`python.js`、`plot_worker.py`、`requirements.txt`
  - `GET /api/sci-plot/env`：探测 Python 绘图环境（`?refresh=1` 强制重测），返回 `{ ok, ready, python, version, source, packages, setup }`；未就绪时附带探测记录、安装提示与 `setup` 进度（`idle / installing / done / failed`，含 `stage`、`message`、`error`、`attempts`、`logTail`）。
  - `POST /api/sci-plot/setup`：若已就绪直接返回 `{ alreadyReady: true }`；否则在后台启动自动补齐（同一时间仅一个任务）并返回 `{ ok, started, setup }`，进度通过 `GET /env` 轮询。
  - `POST /api/sci-plot/parse`：请求体 `{ fileName, fileBase64 }`，返回 `{ ok, columns: [{ name, type }], rows, rowCount, colCount, truncated, meta }`；`meta` 含 CSV 的分隔符/编码或 Excel 的工作表信息。解析失败返回 400 与中文错误信息。
  - `POST /api/sci-plot/render`：请求体 `{ chartType, columns, rows, xColumn, yColumns, selection?, sequence? }`；`selection` 为 `{ orientation: 'columns'|'rows', rowStart, rowEnd, colStart, colEnd }`（可空/省略表示全范围），`sequence` 为 `{ x?: { kind: 'arithmetic'|'geometric', start, param }, y?: ... }`（横纵不能同时存在）。校验图型白名单、网格规整、选区与数列规则、最多 20 个数值列、总单元格不超过 200 万；按选区裁剪后交给 `python.js` spawn `plot_worker.py`（JSON 经 stdin 传入，一行 `@@RESULT@@ {...}` 从 stdout 读回，超时 120 秒），返回 `{ ok, id, chartType, warnings, notes, stats, elapsedMs, files: { png, svg, pdf } }`，三个文件均为 data URL；`stats` 含 `rows/cols/orientation/series/points/figInches/imageSize{width,height,dpi,inches,mm}`。
  - `POST /api/sci-plot/sandbox/chat`：请求体 `{ provider, model, reasoningEffort?, messages, columns, rows, selection? }`；校验选区并裁剪数据，调用 `model_plot.js`：构造含数据上下文的中文系统提示 → `ctx.llm.prepareCall` + 流式收集文本 → 取最后一个 Python 代码块 → 在 `<DSH_HOME>/sci-plot/sandbox/<runId>/` 沙箱执行（90 秒超时）→ 返回 `{ ok: true, reply, hasCode, executed: { ok, code, stdout, stderr, error, timedOut, figure: { name, png, svg, pdf, width, height, dpi, bytes } | null, elapsedMs } | null, elapsedMs }`。模型/参数错误 400，LLM 调用失败 502，无 Python 环境时 `executed.ok=false` 且 `error='no_python_env'`。
  - 所有响应带 `cache-control: no-store`。
- **Client**：`src/client.js` → 构建为 `client.js`
  - 注册 `sidebar.panellist` 侧边栏入口（`order: 27`）与 `main` 主面板（带 `inject: () => ({ remote: ctx.remote })`），`inject = ['slots','locale','layout','remote','remote.models']`。
  - 界面文案经 `ctx.locale` 注册（`sciPlot` 命名空间，中英对照），可见文字走 `t()`。
  - 文件导入（按钮或拖入）统一走 `loadFile`：用 `ArrayBuffer` 读成 base64 提交 `/parse`；空表格在客户端维护列数组与行数组，列类型随输入实时推断（纯数字判定为数值列）。
  - 拖拽：根节点监听 `dragenter/dragover/dragleave/drop`，仅 `dataTransfer.types` 含 `Files`（或 `items` 含 file）时亮起覆盖全面板的虚线投放层（`pointer-events:none`）；`dragover`/`drop` 一律 `preventDefault`；多文件取第一个；`busy` 时拒绝并在错误框提示。
  - 选区与生成数列：客户端维护 `selection`（起始/结束行列为空表示全部）、`seqX`/`seqY`（启用、等差/等比、起始项、公差/公比）；选框改变时 chips 与下拉只列选区内的列；启用一侧生成数列自动关闭另一侧；切到不支持该数列的图型/方向时自动关闭；行数列长度提示按选区面积实时计算。
  - 沙箱页签：`loadModels` 调 `remote.models.catalog()` 读取 `groups[].models[]`，提取 `provider/model/label/reasoning.efforts/defaultEffort`；`ThinkingControls` 提供思考开关（`off`）与档位下拉；临时对话区渲染消息、代码/脚本 details、执行结果图（含实际尺寸、PNG/SVG/PDF 下载）、stdout/stderr 与失败原因；请求失败撤回本次用户消息并还原文案。
  - 首次挂载请求 `GET /api/sci-plot/env`；未就绪时显示提示条并在 `setup` 为 `idle` 时自动调用一次 `POST /api/sci-plot/setup`，安装中显示步骤、spinner 并每 1.5 秒轮询，完成后提示条消失；失败时显示错误、镜像尝试列表、pip 日志尾部与「重试安装」按钮；错误以红色可关闭提示框显示。
  - 样式由组件挂载时注入（`.sp-` 前缀）、卸载时移除。
- **Python Worker**：`plot_worker.py`
  - 读取 JSON 负载，解析数值列（空值/非数值会被忽略并计入统计），按图型用 matplotlib / seaborn 绘制并写出 `figure.png`、`figure.svg`、`figure.pdf`，把警告 `warnings`、说明 `notes`（如聚合提示、按行选取、生成数列描述）、统计 `stats` 以 `@@RESULT@@` 行返回。
  - 选区/按行：接收已裁剪表格与 `orientation`；按行时 `transform_rows` 自动识别首列文本作为行标签列，折线/散点/柱状/面积转成以列名为横轴的系列表，箱线/小提琴转成 `分组/数值` 长表，直方图每行一列，热力图直接用裁剪后的数值列。
  - 生成数列：`gen_sequence` 按 `start + param*i` 或 `start * param^i` 生成长度为 `len(df)` 的数列（溢出/非法参数报错），横轴替换 x、纵轴新增合成列并替换 yColumns，notes 记录「横轴/纵轴使用生成数列（等差/等比，起始项…，公差/公比…，共 N 项）」。
  - 实际尺寸：保存后读取 `figure.png` IHDR 宽高，写入 `stats.imageSize`（`width/height/dpi/inches/mm`）；宿主 `normalizeStats` 缺失时用 `pngPixelSize` 兜底。
  - 中文兼容：`plt.rcParams["font.family"]` 设为字体名列表（Arial、Microsoft YaHei、SimHei、DejaVu Sans），避免 matplotlib 默认字体缺中文字形。
  - seaborn 兼容：`histplot` 不向 `kde_kws` 传递 matplotlib 不支持的参数；小提琴图兼容 `density_norm` 与旧版 `scale`。
- **第三方依赖**：`vendor/xlsx-0.20.3/` 为 SheetJS Community Edition 0.20.3（Apache-2.0），宿主解析 Excel 时使用；客户端无第三方运行时依赖（React 由宿主 external 提供）。

更细的行为说明（请求/响应字段、解析规则、图型实现与校验脚本）见 [`docs/DETAIL.md`](docs/DETAIL.md)。

## 变更记录

- **未发布（version 仍为 0.1.0）**：新增五类基础功能（拖入文件、模型脚本绘图沙箱、多样化数据选区、生成数列、图片真实尺寸）。
  - **拖入文件**：面板根节点支持拖入 CSV/TSV/TXT/Excel，铺满面板的 `pointer-events:none` 虚线投放层 + `dragover/drop` 拦截；多文件取第一个，复用原有扩展名/大小校验与解析流程；`busy` 时拒绝并提示。
  - **模型脚本绘图（沙箱）**：新增 `model_plot.js` 与 `POST /api/sci-plot/sandbox/chat`；宿主 `inject` 增加 `llm`，客户端 `inject` 增加 `remote`/`remote.models` 并通过 `remote.models.catalog()` 读取模型目录与思考档位；新增「自动成图 / 模型脚本绘图（沙箱）」页签、模型选择/刷新、思考开关+档位、临时对话区、代码/执行结果/下载展示；脚本在 `<DSH_HOME>/sci-plot/sandbox/<runId>/` 以 `python -I`、干净环境、90 秒超时执行，旧目录用后即删。
  - **数据选区**：新增 `selection.js`（`sanitizeSelection` / `sliceTable` / `sanitizeSequence`）；客户端新增「数据选区」卡片，支持按列/按行、指定第 x–y 行与第 x–y 列；`plot_worker.py` 增加 `transform_rows`（按行转系列/长表/分布，自动识别首列文本行标签），`/render` 接收 `selection` 并在映射区只展示选区内列。
  - **生成数列**：映射区新增横轴/纵轴生成数列控件（等差/等比、起始项、公差/公比），长度提示随选区实时计算；横纵互斥（自动关闭另一侧），横轴仅折线/散点/柱状/面积支持，按行箱线/小提琴禁用纵轴数列；`plot_worker.py` 增加 `gen_sequence` 并在 notes 记录数列信息；启用纵轴数列时不再要求选择数值列。
  - **图片真实尺寸**：`plot_worker.py` 读取 PNG IHDR 像素宽高写入 `stats.imageSize`（另含 `cols`、`orientation`），`python.js` 增加 `normalizeStats` 兜底与 `pngPixelSize`，结果区显示「W × H 像素 · X × Y 英寸（A × B mm）· 300 dpi」。
  - 同步更新 `package.json` 的 `files`（新增 `selection.js`、`model_plot.js`）与本 README、`docs/DETAIL.md`。
  - 验证：`verify-skeleton.mjs`（38 项）、`verify-pipeline.mjs`（120 项，含选区/生成数列/真实尺寸/沙箱假 LLM 端到端执行）、`verify-ui.mjs`（91 项，新增拖拽与沙箱场景及选区/数列断言）全部通过；`verify-setup.mjs` 依赖安装代码未改动（沿用上一轮 8 项通过结果）。
- **未发布（version 仍为 0.1.0）**：支持新电脑自动补齐 Python 绘图环境。
  - `python.js` 新增环境自动补齐：探测顺序加入 DSH 内置运行时 Python；没有可用环境时自动用 DSH 内置 Python（或系统 Python 3.10+ / uv）创建插件独立 venv 并安装 `requirements.txt`，按默认源 → 清华 TUNA → 阿里云 → 中科大 USTC 重试；使用 DSH 运行时创建 venv 时带 `--system-site-packages` 复用其 numpy/pandas/pillow，仅下载缺失的 matplotlib/seaborn 等。
  - 新增 `POST /api/sci-plot/setup` 路由，`GET /api/sci-plot/env` 返回 `setup` 状态与进度；新增仓库根目录 `requirements.txt` 并加入 `package.json` 的 `files`。
  - 客户端环境缺失提示条升级为自动安装流程：自动触发一次、显示安装步骤、安装中轮询、失败后展示错误/镜像尝试记录/日志尾部与「重试安装」按钮。
  - 验证：新增 `verify-setup.mjs`（全新 `DSH_HOME` 下端到端自动补齐并真实出图），`verify-skeleton.mjs`（33 项）、`verify-pipeline.mjs`（61 项）、`verify-ui.mjs`（44 项，含安装中/失败两种界面状态）全部通过。
- **未发布（version 仍为 0.1.0）**：实现科研绘图核心流程。
  - 新增宿主解析模块 `parse.js`（CSV/TSV/TXT 多编码与多分隔符解析、Excel 首个工作表解析、列类型推断与唯一列名）与内置 `vendor/xlsx-0.20.3/`。
  - 新增 Python 环境探测与调用模块 `python.js`、绘图 Worker `plot_worker.py`：8 种图型（折线、散点、柱状、面积、箱线、小提琴、直方图、相关性热力图），Okabe-Ito 配色，PNG（300 dpi）/ SVG / PDF 输出。
  - 宿主路由由 `ping` 改为 `GET /api/sci-plot/env`、`POST /api/sci-plot/parse`、`POST /api/sci-plot/render`。
  - 客户端实现数据导入、空表格新建与编辑（可扩展行列）、只读预览、图型卡片选择、数据映射、生成与三格式下载、Python 环境缺失提示与重新检测。
  - 更新 `locale/*.json` 的插件描述；`package.json` 的 `files` 补充 `parse.js`、`python.js`、`plot_worker.py`、`vendor`。
- 0.1.0：初始骨架——`package.json`、`cordis.patch.yml`、宿主入口 `index.js`、客户端源码 `src/client.js`、构建脚本 `build.mjs`、图标与中英文本地化文案。

## 兼容性

- `engines.dsh`：`>=0.3.0-alpha.1 <0.4.0`（本地桌面端为 dsh `0.3.0-rc.2`）。
- Node 侧无需额外运行时依赖（Excel 解析已随 `vendor/` 打包）；Python 侧需要 Python 3（开发与验证环境为 3.12）及 numpy / pandas / matplotlib / seaborn。