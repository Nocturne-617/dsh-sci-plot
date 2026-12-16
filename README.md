# 科研绘图（DSH 插件）

在 DeepSeek Harness 侧边栏增加「科研绘图」主面板：导入研究数据、选择常见图型，由本机 **matplotlib / seaborn** 生成高质量科研插图，并可导出 PNG（300 dpi）/ SVG / PDF。

> 当前状态：**核心流程已实现**（导入/录入数据 → 选择图形 → 生成与导出）。本阶段只做这一条管线，暂不提供出图设置等其他功能。

包版本：`0.1.0`（版本号仅在上传 GitHub 时统一变更）  
包名：`@local/dsh-sci-plot`

## 功能

- **数据来源**
  - 导入 `.csv` / `.tsv` / `.txt`：UTF-8（含 BOM）优先，严格 UTF-8 解码失败时回退 GB18030；自动识别逗号、制表符、分号、竖线分隔符。
  - 导入 `.xlsx` / `.xls` / `.xlsm`：读取第一个工作表（使用内置的 SheetJS 0.20.3，已随插件打包在 `vendor/` 下）。
  - 新建空表格：默认 8 行 × 3 列，可「＋ 添加行」「＋ 添加列」、修改列名、直接在单元格填写数据，随输入自动推断列类型（数值 / 文本）。
  - 数据预览：显示文件名、行列数、编码/分隔符或工作表信息，以及前 100 行只读预览。
  - 限制：单个文件不超过 32 MB；最多 200000 行、200 列（超出部分自动截断）；按整列取值自动判断数值列 / 文本列。
- **图型（8 种）**：折线图、散点图、柱状图、面积图、箱线图、小提琴图、直方图、相关性热力图。
- **数据映射**：随数据自动给出默认映射（可手动改）；只取数值列作绘图数据，文本列可用于横轴/分组。
- **出图与导出**：每次出图返回 PNG / SVG / PDF 三种格式，面板内预览 PNG，并提供三个下载按钮。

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
- 画幅约 6.4 × 4.2 英寸，PNG 300 dpi，SVG/PDF 为矢量输出。

## Python 绘图环境

绘图由宿主进程调用本机 Python（`plot_worker.py`）完成，需要以下包：`numpy`、`pandas`、`matplotlib`、`seaborn`。

Python 探测顺序：

1. 环境变量 `SCI_PLOT_PYTHON`（指向已装好上述包的 python 可执行文件）；
2. 插件独立虚拟环境 `%DSH_HOME%/sci-plot/venv`（默认 `~/.dsh/sci-plot/venv`）；
3. `py -3`（Windows）、已知用户级 Python 安装路径；
4. `python`、`python3`。

每个候选都会实际执行一次 `import` 探测，全部四个包都可用才会被采用；探测结果在进程内缓存，界面「重新检测」会强制刷新。

创建独立环境（推荐使用 uv；Windows 示例，Linux/macOS 把路径换成 `bin/python`）：

```powershell
uv venv "%USERPROFILE%\.dsh\sci-plot\venv" --python 3.12
uv pip install --python "%USERPROFILE%\.dsh\sci-plot\venv\Scripts\python.exe" numpy pandas matplotlib seaborn
```

没有 uv 时可用 `python -m venv <目录>` 后在该环境中 `pip install` 上面四个包。找不到环境时面板会显示警告条并给出相同的安装提示，`/api/sci-plot/render` 返回 503（`no_python_env`）。

相关环境变量：

- `SCI_PLOT_PYTHON`：指定 Python 解释器；
- `DSH_HOME`：覆盖默认的 `~/.dsh`；绘图产物保存在 `%DSH_HOME%/sci-plot/output/<runId>/figure.{png,svg,pdf}`，仅保留最近 30 个目录。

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

1. 打开 `http://127.0.0.1:3080`（或桌面端），点击左侧边栏「科研绘图」。
2. 点击顶部「导入 CSV / Excel」上传数据文件，或点击「新建空表格」录入数据（可增删行列、改列名）。
3. 在「选择图形」中点击一个图型卡片，然后在「数据映射」中确认/调整横轴列、分组列与数值列。
4. 点击「生成图形」，等待 Python 出图；结果卡片显示图片、说明（行数/系列数/耗时）、提示与注意事项。
5. 点击「保存 PNG / SVG / PDF」下载对应格式文件。

## 实现说明

- **Host**：`index.js`、`parse.js`、`python.js`、`plot_worker.py`
  - `GET /api/sci-plot/env`：探测 Python 绘图环境（`?refresh=1` 强制重测），返回 `{ ok, ready, python, version, source, packages }` 或未就绪时附带探测记录与安装提示。
  - `POST /api/sci-plot/parse`：请求体 `{ fileName, fileBase64 }`，返回 `{ ok, columns: [{ name, type }], rows, rowCount, colCount, truncated, meta }`；`meta` 含 CSV 的分隔符/编码或 Excel 的工作表信息。解析失败返回 400 与中文错误信息。
  - `POST /api/sci-plot/render`：请求体 `{ chartType, columns, rows, xColumn, yColumns }`，校验图型白名单、网格规整、最多 20 个数值列、总单元格不超过 200 万；由 `python.js` spawn `plot_worker.py`（JSON 经 stdin 传入，一行 `@@RESULT@@ {...}` 从 stdout 读回，超时 120 秒），返回 `{ ok, id, chartType, warnings, notes, stats, elapsedMs, files: { png, svg, pdf } }`，三个文件均为 data URL。
  - 所有响应带 `cache-control: no-store`。
- **Client**：`src/client.js` → 构建为 `client.js`
  - 注册 `sidebar.panellist` 侧边栏入口（`order: 27`）与 `main` 主面板。
  - 界面文案经 `ctx.locale` 注册（`sciPlot` 命名空间，中英对照），可见文字走 `t()`。
  - 文件导入后用 `FileReader` 读成 base64 提交 `/parse`；空表格在客户端维护列数组与行数组，列类型随输入实时推断（纯数字判定为数值列）。
  - 样式由组件挂载时注入（`.sp-` 前缀）、卸载时移除。
- **Python Worker**：`plot_worker.py`
  - 读取 JSON 负载，解析数值列（空值/非数值会被忽略并计入统计），按图型用 matplotlib / seaborn 绘制并写出 `figure.png`、`figure.svg`、`figure.pdf`，把警告 `warnings`、说明 `notes`（如聚合提示）、统计 `stats` 以 `@@RESULT@@` 行返回。
  - 中文兼容：`plt.rcParams["font.family"]` 设为字体名列表（Arial、Microsoft YaHei、SimHei、DejaVu Sans），避免 matplotlib 默认字体缺中文字形。
  - seaborn 兼容：`histplot` 不向 `kde_kws` 传递 matplotlib 不支持的参数；小提琴图兼容 `density_norm` 与旧版 `scale`。
- **第三方依赖**：`vendor/xlsx-0.20.3/` 为 SheetJS Community Edition 0.20.3（Apache-2.0），宿主解析 Excel 时使用；客户端无第三方运行时依赖（React 由宿主 external 提供）。

更细的行为说明（请求/响应字段、解析规则、图型实现与校验脚本）见 [`docs/DETAIL.md`](docs/DETAIL.md)。

## 变更记录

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