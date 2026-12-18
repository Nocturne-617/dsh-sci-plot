# 科研绘图（DSH 插件）

> 这是一个自学习用，纯AI生成的DSH插件仓库。

在 DeepSeek Harness 侧边栏增加「科研绘图」主面板：导入研究数据、选择常见图型，由本机 **matplotlib / seaborn** 生成高质量科研插图，并可导出 PNG / SVG / PDF。除单图快速成图外，新增「整图编排」画布，支持多数据源、多子图、左右双 Y 轴、子图间距与导出 DPI 自定义；另有独立的「模型脚本绘图（沙箱）」页签。

> 当前状态：**核心流程已实现**（导入/拖入/录入数据 → 选择图形、数据选区与标注样式 → 生成与导出），支持在新电脑上**自动补齐 Python 绘图环境**；提供「自动成图」「整图编排」「模型脚本绘图（沙箱）」三个页签。支持图名/轴名/图例/系列名/marker 等基础标注自定义、逐系列独立样式，以及多数据源多图层整图编排（多子图网格、跨行跨列、双 Y 轴、画布尺寸/间距/边距、共享图例与导出 DPI）；并提供可折叠的高级出图设置（全局字号、网格线、坐标范围、柱状图误差棒样式）、浏览器导出文件名自定义，以及基于 localStorage 的绘图方案保存/加载。详细操作见下方「[使用说明](#使用说明)」。

包版本：`1.0.0`  
包名：`@local/dsh-sci-plot`

## 功能

- **数据来源**
  - 文件拖入：把 `.csv` / `.tsv` / `.txt` / `.xlsx` / `.xls` / `.xlsm` 文件拖到面板任意位置即可载入（根节点拦截 drag/drop 防止浏览器直接打开文件，投放层 `pointer-events:none` 不遮挡事件）；支持一次拖入或选择多个文件，按顺序加入数据源库并激活最后一个；若库中有完全未填写的「新建空表格」，第一个文件会替换它（保留原 id），其余文件继续追加。解析进行中拒绝换文件并提示。
  - 多数据源库：多次导入或新建空表格会作为独立数据源追加（不再互相覆盖），面板上方显示数据源列表，可切换当前数据源、修改数据源名称（整图图例前缀）和移除数据源；单图页签使用当前激活数据源。若先「新建空表格」且表格完全未填写，再导入文件时用该文件**替换**空白表（保留原数据源 id），不会留下空数据源；已填写内容的空表格则保留并追加。多文件导入时，第一个文件可替换空白表，后续文件继续追加。
  - 导入 `.csv` / `.tsv` / `.txt`：UTF-8（含 BOM）优先，严格 UTF-8 解码失败时回退 GB18030；自动识别逗号、制表符、分号、竖线分隔符。
  - 导入 `.xlsx` / `.xls` / `.xlsm`：读取第一个工作表（使用内置的 SheetJS 0.20.3，已随插件打包在 `vendor/` 下）。
  - 新建空表格：默认 8 行 × 3 列，可「＋ 添加行」「＋ 添加列」、修改列名、直接在单元格填写数据，随输入自动推断列类型（数值 / 文本）。
  - 数据预览：显示文件名、行列数、编码/分隔符或工作表信息，以及前 100 行只读预览。
  - 限制：单个文件不超过 32 MB；最多 200000 行、200 列，单数据源不超过 200 万单元格（超出部分自动截断）；按整列取值自动判断数值列 / 文本列。
- **图型（8 种）**：折线图、散点图、柱状图、面积图、箱线图、小提琴图、直方图、相关性热力图。
- **数据选区**：可按列（每列一个数据维度）或按行（每行一条系列/分组）绘图，并可指定第 x–y 行、第 x–y 列范围（1-based，含端点；留空表示全部，起止写反自动交换）。按行时第一列为文本则作为行标签列、不参与取值，否则用「第 N 行」；不同图型自动把行转成系列（折线/散点/柱状/面积）、长表（箱线/小提琴）或分布（直方图），热力图直接对选区内的数值列算相关。
- **生成数列**：横轴或纵轴可用等差/等比数列替换真实数据，用户只需指定起始项与公差/公比，数列长度自动取另一维度数据长度（按列=选中的行数；按行=选中的数值列数）。横纵不能同时启用（勾选一侧自动关闭另一侧）；横轴数列仅支持折线/散点/柱状/面积图；按行模式箱线/小提琴不支持纵轴数列；启用纵轴数列时忽略所选数值列。
- **数据映射**：随数据自动给出默认映射（可手动改）。默认横轴优先：列名像时间/序号的数值列（如 time、t、时间、序号、index 等）→ 单调递增/递减的数值列（优先首列）→ 第一个数值列；**不再默认把低基数文本分类列当折线/散点/面积的横轴**（文本列仍可作为箱线/小提琴的分组列，用户也可手动改回）。只取数值列作绘图数据；映射范围随选区变化，映射区只列出选区内的列。
- **标注与样式自定义**：图名（留空不显示）及位置（顶部居中 / 左对齐 / 右对齐）；横轴名称、纵轴名称（留空沿用默认列名）；图例位置（自动：多系列才显示 / 不显示 / 右上、左上、右下、左下、两侧居中、上/下/居中，共 11 种；指定明确方位时单系列也显示图例）；各曲线/系列名称（对所选数值列逐个改名，用于图例与系列标签，留空用原列名）；折线图、散点图的数据点 marker（自动按系列轮换，或统一指定圆点、方块、三角、菱形、星形等；折线图可设「无」）。热力图支持图名与横纵轴名称，不适用图例/系列名/marker。
- **逐系列样式（每组数据单独设置）**：在「标注与样式」中，全局默认设置保留在上方，下方按当前图型与选区列出每一个系列（每条曲线/每批散点/每根柱子/每个分布），默认折叠为一行摘要（颜色预览、原系列名、显示名输入、颜色/线宽/线型/marker/大小摘要、是否已自定义），点击「编辑」单独展开设置面板（手风琴，可全部展开/收起）。优先级为 **逐系列设置 > 全局设置 > 自动轮换/默认样式**；未设置或留空的字段自动回退。
  - 折线图 / 面积图：颜色（Okabe-Ito 10 色色板、取色器、HEX 输入或恢复自动）、线宽（0.5–6 pt）、线型（实线/虚线/点线/点划线）、marker 样式（自动/无/10 种符号）、marker 大小（1.5–18 pt）、透明度（0.05–1）；面积图另有填充透明度（0.05–0.8）。
  - 散点图：颜色、marker 样式、点大小（点直径 1.5–18 pt）、透明度、边框颜色与边框宽度（0–4 pt）。
  - 柱状图 / 直方图：颜色、透明度、边框颜色与边框宽度（柱状默认白边 0.5 pt，直方图默认 1.5 pt）。
  - 箱线图 / 小提琴图：支持逐系列配色（其余样式沿用图型默认）。
  - 辅助操作：单个系列「恢复自动」、全部「恢复自动」、把某系列样式复制到指定系列或全部其他系列（复制时不覆盖目标系列自己的显示名）。系列 key 与绘图数据同源：按列时为选中的数值列名；按行时按与 Worker 相同的规则推导行标签；纵轴使用生成数列时为合成列名；列改名会同步迁移，切换/导入数据或新建表格时重置。
- **整图编排（多数据源 · 多子图 · 双 Y 轴）**：独立的「整图编排」页签，按「数据源库 → 图层 → 子图 → 整图」组织，界面分为四块卡片。
  - 数据源库：管理全部数据源（名称、行列数、移除），图层面板中选择数据源、图型、选区、生成数列与映射。
  - 子图与图层：网格 1–4 行 × 1–4 列（最多 12 个子图），每个子图可设起始行/列、跨行数/跨列数（支持非均匀布局）、子图标题及位置、横轴名、左/右 Y 轴名、子图图例位置；每个子图可添加 1–8 个图层，每个图层独立选择数据源、图型、数据选区/生成数列/映射、系列样式（显示名、颜色、marker/大小、线宽、线型、透明度、边框色/宽、面积填充透明度）；折线/散点/柱状/面积可叠加在同一子图，并通过「左轴/右轴」分配到双 Y 轴（左右轴共享 X 轴）；箱线图/小提琴图/直方图/热力图须单独占用子图。
  - 画布与间距：网格行数/列数、画布宽度/高度（英寸或厘米，留空按网格自动）、横向/纵向子图间距（wspace/hspace）、左/右/下/上四周边距；子图编号 `(a)(b)…` 可开关。
  - 图例与导出：整图共享图例（底部/顶部/右侧，开启后替代各子图图例）；导出 DPI 72–1200（默认 300），PNG 像素尺寸严格等于画布尺寸 × DPI（保存时不用 tight bbox，保证画布与间距可预期），SVG/PDF 保持矢量；结果区显示实际像素、物理尺寸与所用 DPI。整图最多 20 个数据源、总单元格不超过 400 万。当整图使用多个数据源时，图例项统一为「数据源名 · 系列名」并按标签去重，避免同系列重复。
  - 多图层文本横轴若类别或顺序不一致，会按各自顺序对齐并在提示中警告（数值横轴按真实数值自然对齐）；同一数据源的同一数据也可在多个子图/图层中重复引用。
- **高级出图设置（自动成图 · 整图编排）**：可折叠的「高级设置」面板提供字号（6–24，支持小数）、网格线开关、横轴/纵轴最小/最大范围；柱状图可配置误差棒（SD / 关闭，以及端帽、线宽、颜色）。整图编排另支持整图字号/网格线、列宽比与行高比，以及每个子图独立的横轴/左 Y 轴/右 Y 轴范围。
- **导出文件名**：自动成图与整图编排在生成前均可填写导出文件名（不含扩展名，默认「科研图」/「整图」）；非法字符 `\ / : * ? " < > |` 会在浏览器下载时替换为 `_`，文件仍由浏览器保存到默认下载目录。
- **绘图方案**：可保存/加载/删除自动成图或整图编排的设置方案（不含数据表内容），保存在浏览器 localStorage（键 `dsh-sci-plot.schemes.v1`），两类方案共享最多 20 条；同名方案再次保存会覆盖。
- **出图与导出**：每次出图返回 PNG / SVG / PDF 三种格式，面板内预览 PNG，并提供三个下载按钮；结果区显示**图片实际尺寸范围**（像素宽×高、英寸、毫米与 dpi，由 PNG IHDR 实际像素换算；整图页签使用所选 DPI）。
- **模型脚本绘图（沙箱）**：与自动成图/整图编排以三个页签「自动成图 / 整图编排 / 模型脚本绘图（沙箱）」分隔。可选择宿主已配置的模型（通过 `remote.models.catalog()` 读取，含思考开关与思考档位，关闭思考传 `off`，未选档位不传 `reasoningEffort` 沿用模型默认），在临时对话区用自然语言描述需求；模型返回的 Python 代码块由插件在独立沙箱目录执行（写入选区裁剪后的 `data.csv`、`python -I` 隔离模式、干净环境变量、90 秒超时），回传回复、生成的脚本、stdout/stderr、图片（PNG 必选，可含 SVG/PDF）及真实尺寸；失败时把 stderr 摘要附到下一轮对话供模型修正。对话仅保存在本页面，切换/导入/新建数据或清空即丢弃。
- **环境自动补齐**：插件安装到新电脑后首次打开面板时，自动使用 DSH 内置 Python 运行时在 `~/.dsh/sci-plot/venv` 创建插件独立虚拟环境并安装 `requirements.txt`（matplotlib / seaborn 等），界面显示进度，完成后即可直接出图；不会修改系统 Python，也无需用户手动执行命令。环境就绪后在底部「环境与数据」区域显示「绘图环境已就绪」。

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
- 画幅由 Python 按图型自适应（约 6 × 4 英寸起），单图 PNG 固定 300 dpi（整图编排可在 72–1200 间自选），SVG/PDF 为矢量输出；实际像素大小在结果区显示（由 PNG IHDR 读取，不是估算值）。

## 模型脚本绘图（沙箱）

- 入口：「整图编排」页签下方的「模型脚本绘图（沙箱）」页签；与「自动成图」共用顶部数据预览、当前激活数据源与数据选区卡片（发送前按选区裁剪数据并写入沙箱 `data.csv`）。整图编排页签会隐藏这张全局选区卡片，因为整图每个图层有自己的选区。
- 模型选择：读取 dsh 宿主模型目录 `remote.models.catalog()`，默认优先目录的 `default` 模型，否则第一个；提供「刷新模型」。
- 思考控制：模型在目录中声明了 `reasoning.efforts` 才显示控件；`off` 表示关闭思考（关闭时隐藏档位选择并记住上次档位），档位来自目录（如 low/medium/high），模型未声明档位时不硬塞控件。请求中 `reasoningEffort` 仅在用户明确选过时携带。
- 临时对话：页面内消息列表（最多保留 20 条消息、单条最多 24000 字符，由宿主校验）；每次发送携带全部历史；上一轮成功/失败执行结果摘要会附加到历史里的 assistant 消息末尾供模型修正脚本；清空对话、切换当前数据源、导入新文件、新建空表格或移除当前数据源会清空历史。
- 沙箱执行（`model_plot.js`）：
  1. 取模型回复中**最后一个** Python 代码块（无语言标注的代码块也接受）；没有代码块时只显示回复，不执行。
  2. 在 `<DSH_HOME>/sci-plot/sandbox/<runId>/` 写入 `data.csv`（当前选区）与 `model_plot.py`。
  3. 使用插件 Python 环境以 `python -I model_plot.py` 运行（隔离模式，忽略 `PYTHONPATH` / 用户 site），环境变量清理 `PYTHONPATH/PYTHONHOME/PYTHONSTARTUP` 及名称含 `KEY/TOKEN/SECRET/PASSWORD/CREDENTIAL/AUTH` 的变量，`MPLBACKEND=Agg`，TMP 指向本次运行目录；90 秒超时（Windows 用 `taskkill /T /F` 结束进程树）。
  4. 执行成功且存在 PNG 时读取主图（优先 `figure.png`，否则按名称排序的首个 PNG），同时读取可选的 `figure.svg` / `figure.pdf`，返回图片、真实像素宽高（默认按 300 dpi 换算）、stdout/stderr 与脚本源码。
  5. 运行目录执行完即删除，仅保留空的 `sandbox/` 根目录。
- 说明与限制：沙箱隔离的是运行目录、环境变量、Python 导入路径与执行时间，**不是容器或内核级网络隔离**；脚本仍以当前用户权限运行，请只让可信模型生成并执行脚本。未生成 PNG（或未保存为当前目录下的 `figure.png`）会按失败返回并展示原因。

## 图片尺寸显示

自动成图、整图编排与沙箱结果均在图片下方显示「实际尺寸 — W × H 像素 · X × Y 英寸（A × B mm）· dpi」。单图由 `plot_worker.py` 直接读取 PNG IHDR 的像素宽高（300 dpi）；整图按所选 DPI 换算（PNG 像素严格按画布英寸 × DPI 输出）；沙箱由 `pngPixelSize` 读取回传的 PNG 得到（默认按 300 dpi 换算）。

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
3. **测速并安装依赖**：先并行测试 **默认源（含 `PIP_INDEX_URL`）、清华 TUNA、阿里云、中科大 USTC** 四个源 —— 各请求一次 `<源>/matplotlib/` 索引页，最多读取 64 KB 或 3 秒超时，按耗时从短到长排序（不可用/超时的排最后）；面板在安装过程中显示各源测速结果（`下载源测速：清华 TUNA 201 ms（最快） · …`）。然后从**最快的源**开始执行 `<venv python> -m pip install -r requirements.txt`（或 `uv pip install --python <venv python> -r requirements.txt`），只有当前源安装失败时才按测速排名依次回退，每次尝试记录到失败面板的尝试列表。若四个源测速全部失败（例如 Node 网络请求不走系统代理），则退回原有固定顺序逐个尝试。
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

没有 uv 时可用 `python -m venv <目录>` 后在该环境中 `pip install -r requirements.txt`，或设置 `SCI_PLOT_PYTHON` 指向已装好这些包的 python。自动补齐失败时绘图接口（`/render` 与 `/compose`）返回 503（`no_python_env`）。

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

（web profile 同理：`dsh plugin --profile web remove @local/dsh-sci-plot`）

## 卸载与清理运行环境

`dsh plugin remove` 只删除插件代码与 profile 中的配置层，**不会**删除插件运行时创建的 Python 环境与缓存。插件创建的内容全部集中在下面这个目录里：

```
<DSH_HOME>/sci-plot/        # 未设置 DSH_HOME 时为 ~/.dsh/sci-plot
```

目录内可能包含：`venv/`（独立虚拟环境及 matplotlib / seaborn 等依赖）、`cache/`（pip / uv 缓存、matplotlib 字体缓存）、`tmp/`、`output/`（最近 30 次渲染产物）、`sandbox/`（沙箱临时目录，通常已清空）、`python/`（仅在用 uv 兜底安装 Python 时存在）。不会改动 DSH 内置运行时（`<DSH_HOME>/dsh-runtimes`）、系统 Python、全局 uv 或 pip 全局缓存。

**卸载前清理（推荐）**：在「科研绘图」面板最下方的「环境与数据」区域点击「清理运行环境…」→「确认清理」，面板会删除整个 `<DSH_HOME>/sci-plot` 目录并提示释放的空间，之后即可卸载插件；清理后如果仍停留在面板并再次绘图，会按需重新安装依赖。

**已经卸载或无法打开面板时**，可直接手动删除该目录：

```powershell
# Windows PowerShell
Remove-Item -Recurse -Force "$HOME\.dsh\sci-plot"
```

```bash
# macOS / Linux
rm -rf "$HOME/.dsh/sci-plot"
```

若自定义了 `DSH_HOME`，把上面的 `$HOME/.dsh` 换成实际路径即可。删除后本插件在磁盘上的痕迹即清理干净（插件代码本身由 `dsh plugin remove` 移除）。

## 构建

`client.js` 是 `src/client.js` 经 esbuild 打包的产物，随仓库提交（安装流程 `npm ci --omit=dev` 不会安装 devDependencies，也不会执行构建）。`react` 与 `@deepseek-ai/*` 为 external，第三方库若引入会被打进产物。

```bash
cd dsh-sci-plot
npm install          # 仅首次，安装 devDependencies（esbuild / react）
npm run build        # 生成 client.js
```

改完 `src/` 必须重新 `npm run build`，并让宿主重新加载（本地 link 安装时重启或重新启用插件）。

## 使用说明

### 快速开始

1. 打开 `http://127.0.0.1:3080`（或桌面端），点击左侧边栏「科研绘图」。首次使用若本机尚无绘图环境，面板顶部会自动开始准备（显示进度，失败时可点「重试安装」或「一键安装绘图环境」），等待几秒到几十秒即可。
2. 通过顶部「导入 CSV / Excel」选择一个或多个文件、把文件直接拖入面板，或点击「新建空表格」录入数据。导入/新建一般会**追加**到数据源库。例外：若库中已有完全未填写的「新建空表格」，随后导入的文件会**替换**该空白表（保留原数据源 id），不会留下空数据源；已填写内容的空表格会保留，导入的文件追加在其后。在顶部「数据来源」卡片可以预览当前数据、切换当前激活数据源（点数据源名称 chip）、重命名或点 `×` 移除（至少保留一个）。
3. 如果使用「自动成图」或「模型脚本绘图（沙箱）」，先在「数据选区」卡片设置选区（默认全表）与可选的生成数列；如果使用「整图编排」，跳过这张全局选区卡，每个图层有自己的选区和数列设置。
4. 在「自动成图」页签中完成单图：选择图形 → 调整数据映射 → 按需设置标注与样式（包括逐系列样式）→ 点击「生成图形」→ 查看结果与实际尺寸 → 下载 PNG / SVG / PDF。
5. 需要多数据源叠加、多子图、双 Y 轴或自定义 DPI 时，切换到「整图编排」页签，按下方「整图编排操作步骤」配置画布、子图与图层后点击「生成整图」。
6. 需要让模型自行编写 Python 绘图脚本时，切换到「模型脚本绘图（沙箱）」页签，选择模型与思考档位，在临时对话区描述需求并发送，等待执行并回传图片、脚本与日志。

### 界面与页签总览

| 区域 | 位置 | 作用 |
|---|---|---|
| 顶部工具栏 | 面板最上方 | 「导入 CSV / Excel」「新建空表格」「N 数据源」计数；支持多文件 |
| 环境提示条 | 顶部工具栏下方，仅环境未就绪时出现 | 显示安装步骤、测速结果、失败原因与重试 |
| 数据来源卡片 | 顶部工具栏下方（有数据时） | 当前数据的只读预览（空表格可编辑）；数据源 chips 切换/移除；当前数据源重命名（用于整图多数据源/多图层图例前缀） |
| 数据选区卡片 | 数据来源卡片下方；**整图编排页签隐藏** | 全局选区（按列/按行、起止行列）与生成数列；自动成图与沙箱共用 |
| 「自动成图」页签 | 三个页签的第一个 | 单图快速成图：选图型、映射、全局标注、逐系列样式、高级设置（字号/网格/轴范围/柱状误差棒）、导出文件名、绘图方案 |
| 「整图编排」页签 | 第二个 | 独立整图画布：多数据源库、多子图、多图层、双轴、画布布局（含整图字号/网格/宽高比）、共享图例、DPI、子图坐标范围、导出文件名、绘图方案 |
| 「模型脚本绘图（沙箱）」页签 | 第三个 | 临时对话让模型写 matplotlib/seaborn 脚本并在沙箱执行 |
| 环境与数据 | 面板最下方 | 显示插件数据目录，提供「清理运行环境…」卸载前清理入口 |

### 数据导入与数据源管理

- **文件格式**：`.csv` / `.tsv` / `.txt`（自动识别逗号、制表符、分号、竖线；UTF-8（含 BOM）优先，失败回退 GB18030）；`.xlsx` / `.xls` / `.xlsm`（只读第一个工作表）。单文件上限 32 MB；最多 200000 行、200 列，超出截断；按整列推断数值/文本。
- **连续导入**：多次点击导入或一次选择多个文件，都会按顺序解析并加入数据源库。若其中存在完全未填写的「新建空表格」，第一个导入文件会替换它（保留原 id），其余文件追加。除此之外，重复导入同名文件也会新增一项（各自有独立 id）。多文件解析时若某个失败，会显示错误但继续尝试其余文件。
- **拖入**：把文件拖到面板任意位置，出现虚线投放层后松手即可；支持一次拖入多个文件；解析中（`busy`）会拒绝并提示。
- **新建空表格**：默认 8 行 × 3 列空白单元格，可直接编辑单元格与列名，用「＋ 添加行」「＋ 添加列」扩展；随输入实时推断数值/文本列；新建后自动命名为「空表格 N」并追加。
- **数据源 chips**：顶部数据来源卡片中的 chips 对应全部数据源，高亮的为当前激活数据源。单图与沙箱只使用当前激活数据源；整图编排里每个图层各自选择数据源，顶部 chip 切换**不会**改动整图图层的数据源。切换激活数据源会重置单图的选区/数列/标注样式，并清空沙箱对话。
- **移除数据源**：至少保留一个；移除整图正在引用的数据源后，相关图层会自动回退到剩余的第一个数据源并重置该层映射。
- **重命名**：数据源名称会在**多图层或多数据源子图**中作为图例条目的前缀（例如 `实验A · 温度`），整图使用多个数据源时统一按「数据源名 · 系列名」并去重；单图层且整图只有一个数据源时、以及单图自动成图的图例仍使用列名/系列名。

### 数据选区与生成数列

**数据选区**（自动成图与沙箱共用；整图编排中每个图层单独设置）：

- **方向「按列」**：每一行是一条观测，选中的每个数值列是一条系列/一批数据。
- **方向「按行」**：每一行是一条系列或分组，列名作为横轴类别；若选区内第一列为文本，则作为行标签列、不参与取值，否则用「第 N 行」。
- **行/列范围**：`起始行`、`结束行`、`起始列`、`结束列` 均为 1-based 且含端点；留空表示全部；起止写反会自动交换；越界夹紧到数据范围。
- **按行在各图型下的转换**：折线/散点/柱状/面积 → 每行一条系列；箱线/小提琴 → `分组/数值` 长表；直方图 → 每行一列分布；热力图始终直接用选区内的数值列算相关，不按行转换。
- 映射下拉与数值列 chips 只列出当前选区内的列；改变选区后原映射若越界会自动失效/重置。

**生成数列**（映射区下方「横轴/纵轴生成数列」）：

- 启用后替换对应的真实数据：横轴数列替换 X 坐标，纵轴数列替换数值列（此时数值列 chips 隐藏并被忽略）。
- 类型：等差 `第 i 项 = 起始项 + 公差 × i`；等比 `第 i 项 = 起始项 × 公比^i`，`i` 从 0 开始。等比要求起始项非 0、公比 > 0，参数必须为有限数字。
- 长度自动由另一维度决定：按列时 = 选区选中的行数；按行时 = 选区内参与绘图的数值列数。界面会显示当前长度。
- 横轴与纵轴**不能同时启用**，勾选一侧会自动关闭另一侧；横轴数列仅支持折线/散点/柱状/面积；按行时箱线/小提琴不支持纵轴数列；热力图两侧都不支持。

### 自动成图操作步骤

1. 在顶部数据来源卡片确认当前数据源，按需在「数据选区」设置行列范围与生成数列。
2. 在「选择图形」中点击 8 种图型卡片之一（折线、散点、柱状、面积、箱线、小提琴、直方图、相关性热力图）。
3. 在「数据映射」确认或修改映射：折线/散点/柱状/面积选择横轴列（选区内文本列可用于分类横轴）并点选一个或多个数值列 chips（蓝框高亮表示已选）；箱线/小提琴选择分组列（可「不分组」）与数值列；直方图只选数值列；热力图无需选择列。默认横轴优先选择列名像时间/序号的数值列，其次是单调递增或递减的数值列（优先首列），再次是第一个数值列；不会默认把文本分类列当作横轴。手动改过映射后不会被自动覆盖。
4. 在「标注与样式」中设置全局图名及位置、横/纵轴名称、图例位置、全局 marker；再按需展开下方逐系列卡片，为每个系列单独设置显示名、颜色、线宽/线型/marker/marker 大小/点大小/透明度/填充透明度/边框色与宽度等（不同图型显示的字段不同）；支持单系列/全部「恢复自动」以及把某系列样式复制到其他系列（不覆盖目标显示名）。颜色与边框色支持点击色盘选择，也可直接在旁边 **HEX 输入框**填写十六进制颜色（`#RRGGBB`、`#RGB` 或省略 `#` 的 6 位写法，失焦规整为小写 `#rrggbb`，非法值红框提示并保留上一个合法颜色）。
   - 展开「高级设置」可继续设置：字号（6–24，支持 11.5 这类小数）、显示网格线、横轴/纵轴范围（最小/最大，留空自动；最小值大于最大值时自动交换）；选择柱状图时还会出现误差棒选项（按组均值 ± 标准差 SD / 关闭，以及端帽、线宽、颜色 HEX，默认 SD）。这些设置只作用于自动成图的当前图。
   - 在「导出文件名」填写下载时使用的文件名（不含扩展名，留空默认「科研图」）。
   - 在下方「绘图方案」填写方案名称后点「保存方案」，可保存当前图型、映射、选区、生成数列、标注/系列样式、高级设置与导出文件名（**不保存数据表**）；已有方案可「加载」或「删除」，最多 20 条（与整图编排共享上限），保存在当前浏览器 localStorage。
5. 点击「生成图形」。结果卡片显示 PNG 预览、`图表名 · N 行 · K 系列 · 用时`、实际尺寸（像素/英寸/mm/dpi）、提示 `warnings`、说明 `notes`，以及「保存 PNG / SVG / PDF」下载按钮（下载文件名取自上方「导出文件名」）。

### 整图编排操作步骤

整图编排按「**整图画布 → 子图列表 → 数据图层**」三块卡片自上而下组织（顶部还有数据源库卡片），所有设置改完统一点击底部「生成整图」。

1. **准备数据源**：可先在顶部导入多个文件/新建空表格，也可直接在「整图画布」卡片的「数据源库」中修改每个数据源名称（用于图例前缀）、移除不需要的数据源；无数据时卡片内也提供导入/新建按钮。
2. **设置画布布局与导出**（「整图画布」卡片）：
   - `网格行数` / `网格列数`：1–4 × 1–4，最多 12 个子图。
   - `画布宽度` / `画布高度` + `单位`（inch / cm）：留空自动，按网格自动取 `max(6.4, cols × 6.4)` × `max(4.2, rows × 4.2)` 英寸；填入数值则按指定物理尺寸导出。
   - `横向间距 (wspace)` / `纵向间距 (hspace)`：0–1.5 的相对间距，默认 0.28 / 0.32。
   - `四周边距`：左/右/下/上相对比例（0–1），控制绘图区在画布中的位置。
   - `导出 DPI`：72–1200，默认 300。PNG 实际像素 = 画布英寸 × DPI（四舍五入）；SVG/PDF 保持矢量。
   - `整图字号`（6–24，支持小数，默认自动）、`显示网格线`（勾选后为所有子图打开虚线网格）。
   - `列宽比例` / `行高比例`：用逗号分隔的正数，例如网格 2 列时填 `2,1`、2 行时填 `1,2`；数量必须分别等于网格列数/行数且全部为正数，否则该项被忽略（保持等宽/等高）。
   - `整图共享图例`（可勾选）：位置可选底部/顶部/右侧；开启后会把所有子图图层的图例项合并到画布级统一显示，**不再显示各子图自己的图例**（子图图例设置被忽略），并自动为共享图例预留少量边距；整图使用多个数据源时图例项统一为「数据源名 · 系列名」并去重。
   - `显示子图编号 (a)(b)…`：按网格顺序在各子图左上角添加 `(a) (b) …`。
   - `导出文件名`：整图下载文件名（不含扩展名，默认「整图」；非法字符在下载时替换为 `_`）。
3. **添加/切换子图**（「子图列表」卡片）：
   - 页签按钮显示 `子图 N (行,列)`，点击切换当前编辑子图；「＋ 添加子图」会自动寻找空网格位置（不够时自动扩列/扩行，到达 4×4 上限后提示）；「删除当前子图」至少保留 1 个子图。添加子图后网格行列数若被自动扩展，顶部布局输入会同步更新。
   - `网格位置（从 0 开始）`：`起始行`、`起始列` 从 0 开始；`跨行数`、`跨列数` 用于跨行/跨列（例如起始行 0、跨行 2 可占满左列）；超出网格会自动夹紧。
   - 子图级文本：`子图标题` 及 `标题位置`（居中/左/右）、`横轴名称`、`左侧 Y 轴名称`、`右侧 Y 轴名称`、`子图图例位置`（自动/不显示/9 个方位）。这些是子图级设置：填写后会覆盖该子图内各图层的默认标题/轴名/图例，留空时轴名沿用图层默认（如列名）；多图层子图或整图使用多个数据源时，图例条目自动加上 `数据源名 · ` 前缀（整图多数据源时统一加前缀并去重）。
   - `子图坐标范围`：`横轴最小/最大`、`左 Y 轴最小/最大`、`右 Y 轴最小/最大`（支持小数，留空自动；最小>最大时自动交换）。子图范围填写后会覆盖各图层高级设置里的轴范围；留空时采用图层自身的坐标范围（如有）或自动。
4. **配置当前子图的数据图层**（「数据图层」卡片）：
   - 用图层页签切换（按钮显示 `图层 N · 数据源名 · 图型`），「＋ 添加图层」最多 8 个，「移除图层」至少保留 1 个。**每个子图内可以叠加多个图层**，每个图层可以引用不同数据源或同一数据源的不同列，也可以使用不同图型。
   - 图层基础设置：`数据源`、`图型`、`所属 Y 轴`（左轴/右轴；仅折线/散点/柱状/面积可选，分配给右轴后该子图会自动出现第二条 Y 轴，左右轴共享 X）、`图层备注`（仅界面显示，不进入图）。
   - `数据选区`：方向与四个行列范围，规则同「数据选区与生成数列」；每个图层独立，切换数据源或修改选区会重置该图层的映射，修改选区保留该图层的系列样式。
   - `数据映射`：折线/散点/柱状/面积选横轴列 + 数值列 chips（蓝框高亮为已选）；箱线/小提琴选分组列 + 数值列；直方图只选数值列；热力图无需映射；按行选取时显示说明并忽略映射（由数据行推导系列）；横/纵生成数列控件与自动成图规则一致，长度按该图层自己的选区计算。
   - `系列样式`：按当前图层数据映射列出每个系列（显示名、颜色与恢复自动、marker、marker 大小、线宽、线型、透明度、边框色/宽、面积填充透明度；按图型裁剪显示）。颜色与边框色除色盘外均提供 **HEX 十六进制输入框**（支持 `#RRGGBB`、`#RGB` 简写或省略 `#` 的 6 位写法，输入合法即生效，失焦时自动规整为小写 `#rrggbb`，非法输入边框变红并保留上一个合法颜色）。图层内不单独设置标题/子图图例，这些统一在「子图列表」的子图设置里填写。
   - `高级设置`（可折叠）：图层级字号、网格线、横/纵轴范围；柱状图还有误差棒（默认 SD 均值±标准差，可关闭并设置端帽 0–12、线宽 0.4–4、颜色 HEX）。同一子图叠加多个图层时，各图层的字号/网格设置都会生效，后绘制的图层可能覆盖前面的坐标范围；需要统一范围请在「子图列表 → 子图坐标范围」填写。
   - **独立图型限制**：箱线图、小提琴图、直方图、热力图必须独占一个子图（该子图只能有 1 个图层）；若当前子图已有多个图层，切到这些图型会被阻止并提示，需要先移除其他图层。它们也不能分配到右轴。
   - **多图层文本横轴**：同一子图内多个图层都使用文本分类横轴且类别/顺序不一致时，结果会按各层自身顺序叠加并在 `warnings` 中提示，不会自动合并类别；建议统一类别顺序或改用数值横轴（数值横轴按真实数值对齐）。
5. **生成与导出**：点击底部「生成整图」，结果区显示 PNG 预览、`N 个子图 · M 个图层 · DPI · 用时`、实际尺寸（像素/英寸/mm/dpi）、警告与说明，以及「保存 PNG / SVG / PDF」下载。默认文件名是 `整图.png|svg|pdf`；若在「整图画布」卡片填写了导出文件名（不含扩展名），下载时使用该文件名（非法字符替换为 `_`）。文件保存到浏览器下载目录。生成中或忙碌时按钮禁用。
6. **保存/加载整图方案**：在「整图编排」的「绘图方案」卡片填写方案名称并点「保存方案」，保存当前画布布局（含网格、整图字号/网格、列宽比/行高比、画布尺寸/边距）、DPI、共享图例、子图与图层设置、子图坐标范围、导出文件名等**全部整图设置**（不保存数据表，也不保存 `result` 结果）。同一浏览器下自动成图与整图方案共享最多 20 条上限，同名方案再次保存会覆盖；「加载」时若方案引用的数据源 id 不存在，会自动改用当前第一个数据源；「删除」移除该方案。方案存在浏览器 localStorage（`dsh-sci-plot.schemes.v1`），换浏览器或清理站点数据后会丢失。
7. **整图常用配置示例**：
   - **左右双 Y 轴**：同一子图添加两个图层（如折线 + 散点），第一层保持「左轴」，第二层「所属 Y 轴」选「右轴」；在「子图列表」填好左/右 Y 轴名称，必要时把子图图例设为「自动」或开启整图共享图例。
   - **2×2 多子图**：网格行/列设为 2×2，添加 4 个子图自动占位；如需某个子图占满两列，把该子图 `跨列数` 设为 2。
   - **共享图例排版**：勾选「整图共享图例」并选底部/顶部/右侧；若图例离坐标轴太近，可增大对应边距（底部图例增大 `下边距`、顶部图例减小 `上边距`、右侧图例减小 `右边距`），或改用其他位置。
   - **非等宽/非等高子图**：例如 2 列网格中希望左图占 2/3 宽、右图占 1/3，在 `列宽比例` 填 `2,1`；2 行网格希望上矮下高可在 `行高比例` 填 `1,2`。
   - **固定画布规格导出**：画布宽高留空自动时，PNG 像素随网格自适应；需要期刊指定规格时填写宽高（如宽 8、高 6、单位 inch）与 DPI（如 600），则 PNG 输出 4800 × 3600 像素。
8. **限制汇总**：最多 20 个数据源、12 个子图、4×4 网格、每子图 8 个图层、单图层 20 个数值列；单数据源 ≤ 200 列 × 200000 行且 ≤ 200 万单元格，所有数据源合计 ≤ 400 万单元格；仅支持最多两根 Y 轴（左轴 + 右轴）。

### 模型脚本绘图（沙箱）操作步骤

1. 先在顶部数据来源卡片选中要用的数据源，并在「数据选区」卡片设置选区（沙箱与自动成图共用这张卡；切到整图编排时这张卡隐藏）。
2. 切换到「模型脚本绘图（沙箱）」页签，在模型下拉中选择宿主已配置的模型；可点「刷新模型」重新读取模型目录。若模型声明了思考档位，会出现思考开关与档位下拉（关闭思考后档位隐藏并记住上次选择）。
3. 在临时对话输入框用自然语言描述需求（例如「用红色虚线画出温度随时间变化，标题为……，保存为 figure.png」），点击发送或按 Ctrl/⌘+Enter。
4. 等待模型回复与沙箱执行：结果区显示模型回复、执行成功/失败状态与耗时、生成的图片及实际尺寸、PNG/SVG/PDF 下载按钮、脚本源码与 stdout/stderr；失败时可继续追问让模型修正。
5. 「清空对话」或切换/导入/新建/移除当前数据源会清空本次临时对话历史；对话不会持久化保存。

### 常见问题（FAQ）

| 问题 | 原因与处理 |
|---|---|
| 拖入/导入了多个文件，为什么只看到当前一个数据？ | 文件会加入数据源库（若存在完全空白的空表格，第一个文件会替换它）；顶部数据来源卡片的 chips 可切换当前激活数据源。整图编排的数据源库/图层数据源下拉可分别选用任意数据源 |
| 整图编排里数值列 chip 点了没反应？ | 已选列会以蓝色高亮（`is-on`）；若仍异常请刷新页面确保加载的是最新 `client.js`。默认映射已自动选中全部数值列，点击可取消/重新勾选 |
| 为什么整图编排下看不到「数据选区」卡片？ | 整图每个图层拥有独立的选区/数列/映射，请到「数据图层」卡片内设置 |
| 为什么某个图型不能叠在已有图层上，或右轴选项没了？ | 箱线图、小提琴图、直方图、热力图必须独占子图且只能用左轴；先移除该子图其他图层再切换图型 |
| 勾选「整图共享图例」后子图图例不见了？ | 这是设计行为：共享图例开启后由整图统一绘制图例，子图级图例设置被忽略 |
| 导出 PNG 的像素和我填的画布尺寸/间距对不上？ | 整图按标准 bbox 导出以保证可控：PNG 像素 = 画布英寸 × DPI（cm 会先换算）；单图仍用自适应画幅 + tight bbox，所以不同数据/标签可能得到不同画幅 |
| 多图层使用文本横轴时数据点对不齐？ | 文本类别不一致时目前按各层自身顺序叠加并给出警告；请统一各层的类别顺序，或改用数值横轴 |
| 按行模式下数值列/系列怎么对应？ | 每一行是一条系列或分组；若选区内首列为文本，则首列作为行标签不参与取值；生成的系列名用行标签/「第 N 行」，重复时自动加 `(2)` 等后缀 |
| 为什么生成数列后我选的数值列被忽略了？ | 启用纵轴生成数列时由数列替换 Y 值，数值列 chips 会隐藏；横轴数列启用时忽略 X 列 |
| 自动补齐 Python 失败怎么办？ | 查看顶部提示条的失败原因、镜像尝试列表与 pip 日志尾部；可点「重试安装」，或按「手动兜底」命令创建 venv 后设置 `SCI_PLOT_PYTHON`，再点「重新检测」 |
| 为什么柱状图上多了误差线？ | 柱状图默认对重复分类按「组均值 ± 标准差（SD）」绘制并显示误差棒；可在「高级设置 → 误差棒」选择「关闭」，或调整端帽/线宽/颜色 |
| 高级设置里的小数（字号 11.5、坐标 0.5、误差棒 3.2 等）会保留吗？ | 会保留；字号 6–24、面板/区域坐标范围支持任意有限小数（最小>最大自动交换），误差棒端帽 0–12、线宽 0.4–4 均按输入保留小数 |
| 填了列宽比例/行高比例但图没变化？ | 比例必须是逗号分隔的正数且数量等于当前网格列数（列宽比）/行数（行高比），例如 2 列填 `2,1`；数量不对或含非正数时会自动忽略该比例并保持等宽/等高 |
| 子图坐标范围和图层高级设置里的坐标范围哪个优先？ | 子图列表里填写的子图坐标范围优先生效（留空则采用图层高级设置或自动）；同一子图叠加多个图层时，各图层的轴范围可能互相覆盖，建议统一填在子图坐标范围中 |
| 绘图方案会保存数据吗？换电脑能恢复吗？ | 不会保存数据表，只保存图型、选区、映射、标注/样式、高级设置、布局/导出名等参数；方案存在当前浏览器 localStorage，换电脑/换浏览器或清理站点数据后不会同步 |
| 卸载插件后 Python 环境还在？ | `dsh plugin remove` 不会执行清理；需先在面板最下方「环境与数据」点击「清理运行环境…」并确认，或手动删除 `~/.dsh/sci-plot` |

## 实现说明

- **Host**：`index.js`、`parse.js`、`selection.js`、`model_plot.js`、`python.js`、`plot_worker.py`、`requirements.txt`
  - `GET /api/sci-plot/env`：探测 Python 绘图环境（`?refresh=1` 强制重测），返回 `{ ok, ready, python, version, source, packages, setup }`；未就绪时附带探测记录、安装提示与 `setup` 进度（`idle / installing / done / failed`，含 `stage`、`message`、`error`、`attempts`、`logTail`）。
  - `POST /api/sci-plot/setup`：若已就绪直接返回 `{ alreadyReady: true }`；否则在后台启动自动补齐（同一时间仅一个任务）并返回 `{ ok, started, setup }`，进度通过 `GET /env` 轮询。
  - `POST /api/sci-plot/parse`：请求体 `{ fileName, fileBase64 }`，返回 `{ ok, columns: [{ name, type }], rows, rowCount, colCount, truncated, meta }`；`meta` 含 CSV 的分隔符/编码或 Excel 的工作表信息。解析失败返回 400 与中文错误信息。
  - `POST /api/sci-plot/render`：请求体 `{ chartType, columns, rows, xColumn, yColumns, selection?, sequence?, custom? }`；`selection` 为 `{ orientation: 'columns'|'rows', rowStart, rowEnd, colStart, colEnd }`（可空/省略表示全范围），`sequence` 为 `{ x?: { kind: 'arithmetic'|'geometric', start, param }, y?: ... }`（横纵不能同时存在）；`custom` 为 `{ xLabel?, yLabel?, title?, titlePosition?: 'center'|'left'|'right', legendPosition?: 'auto'|'none'|'upper right'|'upper left'|'lower right'|'lower left'|'center right'|'center left'|'upper center'|'lower center'|'center', marker?: 'auto'|'none'|'o'|'s'|'^'|'D'|'v'|'*'|'P'|'X'|'h'|'p', seriesNames?: { 原列名: 新名称 }, series?: { 系列key: { label?, color?, edgeColor?, lineStyle?: 'solid'|'dashed'|'dotted'|'dashdot', marker?, lineWidth?, markerSize?, alpha?, fillAlpha?, edgeWidth? } }, fontSize?, showGrid?, xMin?, xMax?, yMin?, yMax?, errorBarStyle?: 'sd'|'none', errorBarCapsize?, errorBarLineWidth?, errorBarColor? }`（颜色仅接受 `#RRGGBB`，数值由宿主夹紧到合法范围，最多 100 个系列配置），宿主清洗长度/白名单后原样传给 Worker。校验图型白名单、网格规整、选区与数列规则、最多 20 个数值列、总单元格不超过 200 万；按选区裁剪后交给 `python.js` spawn `plot_worker.py`（JSON 经 stdin 传入，一行 `@@RESULT@@ {...}` 从 stdout 读回，超时 120 秒），返回 `{ ok, id, chartType, warnings, notes, stats, elapsedMs, files: { png, svg, pdf } }`，三个文件均为 data URL；`stats` 含 `rows/cols/orientation/series/points/figInches/imageSize{width,height,dpi,inches,mm}`。
  - `POST /api/sci-plot/compose`：整图编排接口。请求体 `{ datasets: [{ id, name, columns, rows }], layout: { rows, cols, wspace, hspace, left, right, bottom, top, width, height, unit: 'in'|'cm', fontSize?, showGrid?, widthRatios?, heightRatios? }, dpi, sharedLegend?, sharedLegendPosition?: 'bottom'|'top'|'right', panelLabels?, panels: [{ id?, row, col, rowSpan, colSpan, title?, titlePosition?, xLabel?, yLabelLeft?, yLabelRight?, legendPosition?, xMin?, xMax?, yMinLeft?, yMaxLeft?, yMinRight?, yMaxRight?, layers: [{ chartType, datasetId, axis?: 'left'|'right', selection?, sequence?, xColumn?, yColumns?, custom? }] }] }`。宿主逐数据集校验网格与总单元格（≤400 万）、最多 20 个数据源、12 个子图、每子图 8 个图层、单图层 20 个数值列；按图层选区裁剪后生成与 render 同构的图层 payload，再交给 `runCompose` → Worker（`mode:'compose'`），返回 `{ ok, id, warnings, notes, stats, elapsedMs, files: { png, svg, pdf } }`，`stats` 含 `mode/panels/layers/dpi/grid/figInches/imageSize{width,height,dpi,inches,mm}`。独立成图的箱线/小提琴/直方图/热力图与其他图层混用、无效数据源、缺失数值列等返回 400。
  - `POST /api/sci-plot/sandbox/chat`：请求体 `{ provider, model, reasoningEffort?, messages, columns, rows, selection? }`；校验选区并裁剪数据，调用 `model_plot.js`：构造含数据上下文的中文系统提示 → `ctx.llm.prepareCall` + 流式收集文本 → 取最后一个 Python 代码块 → 在 `<DSH_HOME>/sci-plot/sandbox/<runId>/` 沙箱执行（90 秒超时）→ 返回 `{ ok: true, reply, hasCode, executed: { ok, code, stdout, stderr, error, timedOut, figure: { name, png, svg, pdf, width, height, dpi, bytes } | null, elapsedMs } | null, elapsedMs }`。模型/参数错误 400，LLM 调用失败 502，无 Python 环境时 `executed.ok=false` 且 `error='no_python_env'`。
  - `POST /api/sci-plot/cleanup`：卸载前清理。请求体必须为 `{ "confirm": true }`，否则 400 `confirm_required`；删除整个 `<DSH_HOME>/sci-plot` 目录（venv、缓存、uv 安装的 Python、临时文件、输出与沙箱目录），返回 `{ ok: true, removed, freedBytes, path }`；安装进行中返回 409 `setup_running`；删除后重置环境探测缓存与 `setup` 状态。只允许删除插件专用目录（路径校验失败 400 `unsafe_path`），不影响 DSH 运行时、系统 Python 或用户其他文件。`GET /api/sci-plot/env` 额外返回 `dataDir` 供界面显示。
  - 所有响应带 `cache-control: no-store`。
- **Client**：`src/client.js` → 构建为 `client.js`
  - 注册 `sidebar.panellist` 侧边栏入口（`order: 27`）与 `main` 主面板（带 `inject: () => ({ remote: ctx.remote })`），`inject = ['slots','locale','layout','remote','remote.models']`。
  - 界面文案经 `ctx.locale` 注册（`sciPlot` 命名空间，中英对照），可见文字走 `t()`。
  - 文件导入（按钮或拖入）统一走 `loadFile`：用 `ArrayBuffer` 读成 base64 提交 `/parse`；空表格在客户端维护列数组与行数组，列类型随输入实时推断（纯数字判定为数值列）。
  - 拖拽：根节点监听 `dragenter/dragover/dragleave/drop`，仅 `dataTransfer.types` 含 `Files`（或 `items` 含 file）时亮起覆盖全面板的虚线投放层（`pointer-events:none`）；`dragover`/`drop` 一律 `preventDefault`；多文件按顺序加入数据源库；若存在完全未填写的空表格，第一个文件替换它，其余追加。`busy` 时拒绝并提示。
  - 整图编排：客户端状态含 `datasets`/`activeId` 与 `ComposerTab` 内部 `composer`（layout、dpi、sharedLegend、panelLabels、panels[].layers[]）；`buildComposeLayerPayload` 汇总图层选区/数列/映射/可见系列样式，`onRender` 提交 `/compose`。固定 4×4 上限网格，新增子图自动寻找空网格（满时自动扩行/扩列）；`composeSeriesKeys` 与 Worker 同源保持逐系列样式 key 一致；图层切换数据源或选区会重置该图层映射，图表切换为独立图型且存在其他图层时拒绝并提示。
  - 选区与生成数列：客户端维护 `selection`（起始/结束行列为空表示全部）、`seqX`/`seqY`（启用、等差/等比、起始项、公差/公比）；选框改变时 chips 与下拉只列选区内的列；启用一侧生成数列自动关闭另一侧；切到不支持该数列的图型/方向时自动关闭；行数列长度提示按选区面积实时计算。
  - 沙箱页签：`loadModels` 调 `remote.models.catalog()` 读取 `groups[].models[]`，提取 `provider/model/label/reasoning.efforts/defaultEffort`；`ThinkingControls` 提供思考开关（`off`）与档位下拉；临时对话区渲染消息、代码/脚本 details、执行结果图（含实际尺寸、PNG/SVG/PDF 下载）、stdout/stderr 与失败原因；请求失败撤回本次用户消息并还原文案。
  - 首次挂载请求 `GET /api/sci-plot/env`；未就绪时显示提示条并在 `setup` 为 `idle` 时自动调用一次 `POST /api/sci-plot/setup`，安装中显示步骤、spinner 并每 1.5 秒轮询，完成后提示条消失；失败时显示错误、镜像尝试列表、pip 日志尾部与「重试安装」按钮；错误以红色可关闭提示框显示。
  - 面板底部固定显示「环境与数据」区域：展示 `env.dataDir`，提供「清理运行环境…」→ 内联二次确认（显示不影响 DSH/其他插件、清理后再绘图会重新安装）→ 调用 `POST api/sci-plot/cleanup`，成功后提示释放空间并刷新环境状态；安装中或忙碌时禁用，清理后本次页面会话不会自动重装依赖，需要时点击提示条中的「一键安装绘图环境」。
  - 样式由组件挂载时注入（`.sp-` 前缀）、卸载时移除。
- **Python Worker**：`plot_worker.py`
  - 读取 JSON 负载，解析数值列（空值/非数值会被忽略并计入统计），按图型用 matplotlib / seaborn 绘制并写出 `figure.png`、`figure.svg`、`figure.pdf`，把警告 `warnings`、说明 `notes`（如聚合提示、按行选取、生成数列描述）、统计 `stats` 以 `@@RESULT@@` 行返回。
  - 选区/按行：接收已裁剪表格与 `orientation`；按行时 `transform_rows` 自动识别首列文本作为行标签列，折线/散点/柱状/面积转成以列名为横轴的系列表，箱线/小提琴转成 `分组/数值` 长表，直方图每行一列，热力图直接用裁剪后的数值列。
  - 生成数列：`gen_sequence` 按 `start + param*i` 或 `start * param^i` 生成长度为 `len(df)` 的数列（溢出/非法参数报错），横轴替换 x、纵轴新增合成列并替换 yColumns，notes 记录「横轴/纵轴使用生成数列（等差/等比，起始项…，公差/公比…，共 N 项）」。
  - 标注与样式：`sanitize_custom` 清洗 `custom`；`apply_axis_labels` / `apply_title` / `apply_legend` 统一作用于 8 种图型（图例支持自动/隐藏/明确方位，明确方位时单系列也显示）；`series_label` 优先使用 `series[key].label`，其次 `seriesNames`；`marker_for` 按「逐系列 marker > 全局 marker > 自动轮换」选择；`series_style` 合并默认配色与逐系列颜色/线宽/线型/marker 大小/透明度/填充透明度/边框，接入 `draw_line`（含面积填充）、`draw_scatter`、`draw_bar`、`draw_hist` 与 `_long_plot`（箱线/小提琴逐系列配色，并在 seaborn 未生成手柄时补图例 `Patch`）；分类横轴位置改为 0-based 与刻度对齐，散点去掉白色描边避免密集点被覆盖。
  - 实际尺寸：保存后读取 `figure.png` IHDR 宽高，写入 `stats.imageSize`（`width/height/dpi/inches/mm`）；宿主 `normalizeStats` 缺失时用 `pngPixelSize` 兜底。
  - 整图编排（`compose_main`）：现有 8 个绘制函数均支持外部传入 `ax`（`ensure_ax` 返回 `own`，外部 `ax` 由编排层统一管理布局/间距/轴脊）；`build_layer_ctx` 复用单图层选区/生成数列/映射预处理；按 `GridSpec(rows, cols, wspace, hspace, left, right, bottom, top)` 创建子图并支持跨行跨列；`axis='right'` 通过 `ax.twinx()` 建立右轴并隐藏右轴 x 标签、增加右轴 labelpad；图层的标题/图例延迟到子图级统一处理（`defer_annotations` 暂存图例句柄，支持整图共享图例），多图层时自动给图例标签加 `数据源名 · ` 前缀并按图层顺序轮换配色；文本横轴类别不一致时追加警告；保存时临时关闭 `savefig.bbox='tight'` 以保证导出像素等于画布 × DPI。
  - 中文兼容：`plt.rcParams["font.family"]` 设为字体名列表（Arial、Microsoft YaHei、SimHei、DejaVu Sans），避免 matplotlib 默认字体缺中文字形。
  - seaborn 兼容：`histplot` 不向 `kde_kws` 传递 matplotlib 不支持的参数；小提琴图兼容 `density_norm` 与旧版 `scale`。
- **第三方依赖**：`vendor/xlsx-0.20.3/` 为 SheetJS Community Edition 0.20.3（Apache-2.0），宿主解析 Excel 时使用；客户端无第三方运行时依赖（React 由宿主 external 提供）。

更细的行为说明（请求/响应字段、解析规则、图型实现与校验脚本）见 [`docs/DETAIL.md`](docs/DETAIL.md)。

## 变更记录

- **颜色 HEX 输入（1.0.0）**：
  - `src/helpers.js` 新增 `normalizeHexInput` 与 `HexColorInput`：支持 `#RRGGBB`、`#RGB` 简写、省略 `#` 的 6 位/3 位写法，输入合法即提交为小写 `#rrggbb`；清空输入恢复自动；非法输入显示红框（`.sp-color-hex.is-invalid`）并在失焦时还原为上一个合法值。
  - 自动成图逐系列样式（`StyleColorField`）与整图编排图层系列样式（颜色、边框色）统一使用该 HEX 输入框，色盘/取色器继续保留；整图编排此前只有原生取色器，现补齐 HEX 输入。
  - 验证：`npm run build`、`node --check`（helpers/composer-tab/styles/client/index）、`py_compile plot_worker.py`；同步 `README.md` 使用说明。
- **修复与文档同步（1.0.0）**：
  - **修复高级设置小数被截断**：`src/helpers.js` 新增 `trimmedFloat` 并用于 `buildAdvancedCustomPayload`（字号、轴范围、误差棒端帽/线宽），`src/composer-tab.js` 的整图字号与子图坐标范围同样改为保留小数；修复前 `11.5` 会变成 `11`、`3.2` 变成 `3`、`1.15` 变成 `1`、`0.5` 轴下限变成 `0`（行列/选区离散字段仍用 `trimmedNum` 取整）。重新构建 `client.js`（151 KB，构建前仓库内产物与 src 不一致）。
  - **`README.md` 使用说明同步新功能**：补充自动成图/整图编排的高级设置（字号、网格线、坐标范围、柱状图误差棒、整图字号/网格/列宽比/行高比）、子图坐标范围及优先级、导出文件名、绘图方案保存/加载/删除与限制；更新界面总览、整图前缀说明与配置示例，新增 5 条 FAQ（共 15 条）；修正整图导出文件名位置表述。
  - `docs/DETAIL.md` 同步变更记录与验证说明。验证：`npm run build`、`node --check`（helpers/composer-tab/client/index）、`py_compile plot_worker.py` 通过；Worker 冒烟测试通过（折线小数字号/网格/小数轴范围、柱状误差棒小数端帽与线宽、整图 1×2 网格 `widthRatios:[2,1]`/`heightRatios:[1]`、整图字号 10.5、子图小数轴范围，150 dpi 输出 1200×600）。
- **1.0.0**：可用性优化（2026-12-18，随 1.0.0 发布）。
  - **默认数据映射**：`defaultMapping` 优先时间/序号类数值列或单调数值列作横轴，避免把 `category` 等低基数文本列默认成折线横轴；用户仍可手动改。
  - **空白空表格替换**：导入/拖入文件时，若存在 `source==='table'` 且单元格全空的数据源，用文件替换它（保留 id）；已填写的空表格则追加。多文件时首个可替换、其余追加。
  - **整图 layout 校验**：`sanitizeFigureLayout` 对未知字段（如 `nrows`/`ncols`）或缺 `rows`/`cols` 返回 400 并说明期望字段；客户端合法请求不受影响。
  - **按行警告合并**：`plot_worker.compress_warnings` 将多条「非数值单元格已忽略」合并为一条汇总。
  - **共享图例前缀**：整图存在多个数据源时，所有子图统一使用 `数据源名 · 系列名` 前缀（与同子图多图层规则一致），共享图例按标签去重，避免同系列一有前缀一无前缀而重复。
  - **环境就绪提示**：底部「环境与数据」在 `env.ready===true` 时显示「绘图环境已就绪」。
  - 当时未做：字体优先适配、错误/界面英文化、拆分 `src/client.js`、高级出图设置/导出路径/方案保存。其中拆分源码、高级出图设置、导出文件名和方案保存已在随后的第十二轮补上。

- **第十二轮（暂缓项落地）**：拆分客户端源码；补齐文档所列高级出图设置、导出文件名与绘图方案保存（版本归入 1.0.0）。
  - 源码拆分：`src/client.js` 拆为 `constants.js` / `locale.js` / `styles.js` / `helpers.js` / `composer-tab.js` / `client.js`，`npm run build` 仍由 `build.mjs` 从 `src/client.js` 打包；行为与拆分前一致。
  - 高级出图：自动成图 custom 与整图 layout/子图支持全局字号、网格线、坐标范围；柱状图误差棒可关/调端帽线宽颜色；整图支持 widthRatios/heightRatios。
  - 导出：仅自定义浏览器下载文件名（不含扩展名），保存位置仍是浏览器下载目录；不提供任意文件系统路径写入。
  - 方案：自动成图/整图编排的设置（不含数据表）可保存到 localStorage 键 dsh-sci-plot.schemes.v1（最多 20 条），可加载/删除。
  - 文档：更新 README / DETAIL 当前能力描述；历史「未做」条目保留为当时状态。
  - 仍未做：中英文字体族自选与优先适配、英文等多语言界面适配。

- **1.0.0**：完善使用说明文档：新增「使用说明」完整章节（快速开始、界面与页签总览、数据导入与数据源管理、数据选区与生成数列、自动成图步骤、整图编排步骤与常用配置示例、沙箱步骤、11 条 FAQ），并同步修正三页签描述、整图 DPI/尺寸、自动补齐失败接口、多图层图例前缀与单数据源单元格上限等说明；`docs/DETAIL.md` 增加「界面与使用流程」。仅文档更新，无代码改动。
- **1.0.0**：新增「整图编排」画布：多数据源、多子图、左右双 Y 轴、间距/边距/画布尺寸、共享图例、子图编号与导出 DPI 自定义。
  - **数据源库**：`src/client.js` 将单一 `data` 重构为 `datasets[] + activeId`（`data` 派生自当前激活项），多文件导入/拖入与新建空表格均追加数据源，顶部新增数据源切换列表、当前数据源重命名与移除；单图/沙箱仍使用当前激活数据源，原单图流程保持兼容；多文件拖入/选择顺序解析，最后一份激活。
  - **客户端**：新增「整图编排」页签与 `ComposerTab`（`data-composer`、`data-compose-render`、CSS `.sp-composer/.sp-source-bar/.sp-panel-tabs/.sp-subtab/.sp-compose-*` 等）；状态含 `layout`（rows/cols/wspace/hspace/left/right/bottom/top/width/height/unit）、`dpi`、`sharedLegend`/`sharedLegendPosition`、`panelLabels`、`panels[]`（row/col/rowSpan/colSpan、title/titlePosition、xLabel/yLabelLeft/yLabelRight、legendPosition、layers[] 与 activeLayer）；每个图层支持数据源、图型、左右轴、选区（方向+行列范围）、生成数列、映射、逐系列样式（显示名/颜色/边框色/线宽/线型/marker/marker 大小/透明度/边框宽度/填充透明度）与备注；支持添加/删除子图（自动找空网格并在满时扩行/扩列）、添加/删除图层、子图跨行跨列、画布/间距/边距/DPI、共享图例与子图编号；新功能文案中英同步（`Object.assign(en, {...})`）。修复整图编排 Y 列选择 chips 因类名与样式不匹配（`.is-active` vs `.is-on`）导致已选列没有高亮、看起来无法选择的问题；`client.js` 重新构建为 134 KB。
  - **宿主**：`index.js` 新增 `COMPOSE_PATH = '/api/sci-plot/compose'`、`sanitizeFigureLayout`/`sanitizeFigureDatasets`/`sanitizeComposeLayer`/`handleCompose`：限制 20 个数据源、4×4 网格、12 个子图、每子图 8 个图层、单图层 20 个数值列、数据集合计 ≤400 万单元格；按图层选区裁剪并复用选列/数列规则；独立图型（box/violin/hist/heatmap）与其他图层混用返回 400；`dpi` 72–1200，`width/height` 0–40（0 为自动），`wspace/hspace` 0–1.5，边距夹紧；`python.js` 将 `runRender` 抽为共享 `runWorkerFigure` 并新增 `runCompose`。
  - **Worker**：`plot_worker.py` 新增 `ensure_ax`（8 个绘制函数均可接收外部 `ax`，外部 ax 不调用 `despine/tight_layout`）、`compose_main`、`build_layer_ctx`、`draw_layer_on_ax`；支持固定画布 `GridSpec` + 跨行跨列、`ax.twinx()` 双 Y 轴（右轴独立轴名与 labelpad）、多图层叠加（配色/marker 顺序偏移、多图层图例前缀 `数据源名 · `、延迟标题/图例并在子图级应用）、整图共享图例（bottom/top/right 预留空间）、子图编号 `(a)(b)…`、多图层文本横轴不一致警告；`apply_title`/`apply_legend` 支持 `defer_annotations`，`apply_legend` 暂存图例句柄；compose 保存时强制标准 bbox，PNG 实际像素严格等于画布英寸 × DPI，`stats.imageSize` 返回所选 dpi。
  - **验证**：Python 端到端覆盖多子图/跨行跨列/双 Y 轴/多数据源叠加/共享图例/按行选取+生成数列/箱线/小提琴/直方图/热力图/面积/柱状/几何数列与 cm 单位、DPI（150/200/120）与精确像素（8×6 in @200 = 1600×1200）全部通过；真实宿主 `/api/sci-plot/compose` 路由端到端成功（3 子图 4 图层，`custom.series` 颜色生效）并验证独立图型混用返回 400；原 `/api/sci-plot/render` 单图路由回归通过；客户端 `npm run build`（134 KB）与 `node --check`、`py_compile`、`node --check index.js` 通过。验证图见工作区 `tmp/out/route-compose.png`、`tmp/out/compose-test/figure.png`、`tmp/out/compose-edge/figure.png`。客户端界面交互未在真实宿主浏览器中完成点击验证（本机 Edge headless 不输出 DOM）。
- **1.0.0**：支持逐系列独立样式（全局默认 + 逐系列覆盖 + 折叠式卡片）。
  - **数据模型**：`custom.series = { 系列key: { label, color, lineWidth, lineStyle, marker, markerSize, alpha, fillAlpha, edgeColor, edgeWidth } }`，字段均可选；优先级为逐系列 > 全局 `custom` > 自动轮换/默认。宿主 `index.js` 新增 `sanitizeSeriesConfig` 并扩展 `sanitizeCustom`（最多 100 项；颜色仅 `#RRGGBB`；`lineWidth` 0.5–6、`markerSize` 1.5–18、`alpha` 0.05–1、`fillAlpha` 0.05–0.8、`edgeWidth` 0–4；保留 `seriesNames` 兼容并从 `series[key].label` 回填）。
  - **Worker**：`plot_worker.py` 新增 `series_cfg` / `series_style` / `series_label` 统一解析；`marker_for` 按逐系列 > 全局 > 自动轮换；`draw_line` / `draw_scatter` / `draw_bar` / `draw_hist` / `_long_plot` 全量接入（折线/面积颜色、线宽、线型、marker、marker 大小、透明度、面积填充透明度；散点颜色、marker、点大小、透明度、边框色/宽；柱状/直方图颜色、透明度、边框色/宽，柱状默认白边 0.5 pt、直方图默认 1.5 pt、柱状默认 alpha 1、直方图默认 0.26；箱线/小提琴逐系列配色；热力图不适用；箱线/小提琴在 seaborn 未生成图例手柄时用样式颜色补 `Patch`）。散点 `markerSize` 按点直径处理（默认 6.5 → `s=6.5²`）。
  - **客户端**：`src/client.js` 新增 Okabe-Ito 10 色色板 `SERIES_PALETTE`、`SERIES_DEFAULT_MARKERS`、`MARKER_GLYPH`、`LINE_STYLE_OPTIONS`、`DASH_ARRAY` 及 `deriveRowLabels` / `uniqueSyntheticName` / `seriesKeysFor` / `resolveSeriesStyle`；新增 `StyleNumberInput`（滑杆 + 数字框，留空为自动）、`StyleColorField`（色板 + 取色器 + HEX 输入 + 自动）、`StyleSelect`、`SeriesPreview`（SVG 迷你预览）；`customUi` 重写为上方全局标注 + 下方逐系列卡片列表（`data-series-list`、`data-series-card`、`data-series-toggle`、`data-series-panel` 等），支持全部展开/收起、全部恢复自动、单系列恢复自动、复制样式到指定系列或全部其他系列（保留目标显示名）；按图型裁剪控件（散点不提供 marker「无」，箱线/小提琴仅显示配色与说明）；提交时只发送当前可见系列的配置；列改名迁移 `custom.series` key，切换数据/新建表格重置。`client.js` 重新构建为 95 KB。
  - **验证**：Python 端到端覆盖折线/散点/面积/柱状/直方图/箱线/小提琴逐系列样式、非法值夹紧、Worker 协议全部通过；真实宿主 `/api/sci-plot/render` 路由端到端传递 `custom.series` 成功出图（无效颜色/超界线宽按规则清洗/夹紧）；生成图见工作区 `tmp/out/series-line.png`、`tmp/out/route-series.png`。
- **1.0.0**：新增标注与样式自定义，并修复分类横轴刻度错位与散点密集遮盖。
  - **图名/轴名**：新增 `custom.title`、`titlePosition`（顶部居中/左对齐/右对齐）、`xLabel`、`yLabel`；留空沿用默认列名/不显示图名，8 种图型生效。
  - **图例与曲线名称**：新增 `legendPosition`（自动/不显示/9 种内置方位，明确方位时单系列也显示图例）与 `seriesNames`（按原列名映射新名称，作用于图例及系列标签）；客户端在选中数值列下方显示逐条改名输入框。
  - **Marker**：折线图/散点图新增 `marker` 设置（自动轮换、无[折线]、圆点、方块、三角、菱形、下三角、星形、十字、叉形、六边形、五边形）。
  - 宿主 `index.js` 新增 `sanitizeCustom` 白名单与长度/数量限制并随 `/render` 传给 Worker；客户端新增「标注与样式」区块（`data-custom-grid`、`data-custom`、`data-series-name`），切换数据/新建表格时重置，列改名同步迁移。
  - 顺带修复：分类横轴（折线/散点/按行系列）坐标由 1-based 改为 0-based，避免数据点整体右移一格；散点 `edgecolors` 改为同色零宽，避免 matplotlib 3.11 在密集点下白边遮盖导致近似只剩单点。验证：Python 端到端覆盖 8 种图型、多系列改名/图例、单系列显式图例、按行模式与 worker 协议全部通过；`npm run build` 生成 `client.js` 80 KB。
- **1.0.0**：修复折线图只显示单个点、横纵坐标轴之间留缝的问题。
  - 折线图数据点去掉白色描边（`markeredgecolor` 与填充色不同时，matplotlib 3.11 对多数据点的 Line2D 只渲染最后一个标记并丢失连线），改为与数据同色、零宽描边，1599 行常数/波动数据均可完整绘出。
  - 移除各图型 `sns.despine(offset=4)` 的 4pt 轴脊偏移，统一改为 `sns.despine(ax=ax)`，左轴与下轴在原点直接相交。
- **1.0.0**：自动补齐 Python 依赖前先测速各镜像源，并直接从最快的源下载。
  - `python.js` 新增 `probeMirror()` / `rankMirrors()`：并行请求四个源（默认源遵循 `PIP_INDEX_URL`，其余为清华 TUNA、阿里云、中科大 USTC）的 `<源>/matplotlib/` 索引页，每个最多读取 64 KB、3 秒超时，按总耗时升序排序；失败/超时的源排在最后并保留原顺序兜底。
  - `installRequirements()` 先显示“正在测试各下载源速度…”，随后按测速排名从快到慢尝试安装（首选最快的源）；`setup` 状态新增 `probes: [{ label, ok, ms, kbps, error }]` 并显示在安装进度提示下方。
  - 验证：新增 `verify-mirrors.mjs`（15 项：本地 HTTP 服务模拟快/慢/503/慢速滴流源、默认源遵循 `PIP_INDEX_URL`、排序与超时、全部失败保序、mock 确定性）；本机实测测速总耗时约 0.8 秒（清华 TUNA 最快，各源均可达）。
- **1.0.0**：支持卸载前清理插件创建的 Python 环境与运行数据。
  - `python.js` 新增 `cleanupEnvironment()`：校验目标必须为 `<DSH_HOME>/sci-plot`，递归统计大小后整目录删除（venv、pip/uv 缓存、uv 下载的 Python、matplotlib 配置缓存、临时文件、渲染输出、沙箱目录），重置探测缓存与 `setup` 状态；安装进行中拒绝清理（409）。
  - 新增 `POST /api/sci-plot/cleanup` 路由；`GET /api/sci-plot/env` 返回 `dataDir`。主绘图进程环境也设置 `MPLCONFIGDIR` 到插件数据目录，避免在用户主目录留下 `.matplotlib`。
  - 客户端面板底部新增「环境与数据」区域：显示数据目录、二次确认清理、提示释放空间与卸载说明。
  - 文档新增「卸载与清理运行环境」章节，说明 `dsh plugin remove` 只移除代码与配置层，运行时数据需通过面板清理或手动删除 `~/.dsh/sci-plot`。
  - 验证：新增 `verify-cleanup.mjs`（14 项：路径、清理彻底性、幂等、不触碰 DSH 运行时与同目录其他文件、路由 confirm 校验、`MPLCONFIGDIR` 归属）全部通过。
- **1.0.0**：新增五类基础功能（拖入文件、模型脚本绘图沙箱、多样化数据选区、生成数列、图片真实尺寸）。
  - **拖入文件**：面板根节点支持拖入 CSV/TSV/TXT/Excel，铺满面板的 `pointer-events:none` 虚线投放层 + `dragover/drop` 拦截；多文件取第一个，复用原有扩展名/大小校验与解析流程；`busy` 时拒绝并提示。
  - **模型脚本绘图（沙箱）**：新增 `model_plot.js` 与 `POST /api/sci-plot/sandbox/chat`；宿主 `inject` 增加 `llm`，客户端 `inject` 增加 `remote`/`remote.models` 并通过 `remote.models.catalog()` 读取模型目录与思考档位；新增「自动成图 / 模型脚本绘图（沙箱）」页签、模型选择/刷新、思考开关+档位、临时对话区、代码/执行结果/下载展示；脚本在 `<DSH_HOME>/sci-plot/sandbox/<runId>/` 以 `python -I`、干净环境、90 秒超时执行，旧目录用后即删。
  - **数据选区**：新增 `selection.js`（`sanitizeSelection` / `sliceTable` / `sanitizeSequence`）；客户端新增「数据选区」卡片，支持按列/按行、指定第 x–y 行与第 x–y 列；`plot_worker.py` 增加 `transform_rows`（按行转系列/长表/分布，自动识别首列文本行标签），`/render` 接收 `selection` 并在映射区只展示选区内列。
  - **生成数列**：映射区新增横轴/纵轴生成数列控件（等差/等比、起始项、公差/公比），长度提示随选区实时计算；横纵互斥（自动关闭另一侧），横轴仅折线/散点/柱状/面积支持，按行箱线/小提琴禁用纵轴数列；`plot_worker.py` 增加 `gen_sequence` 并在 notes 记录数列信息；启用纵轴数列时不再要求选择数值列。
  - **图片真实尺寸**：`plot_worker.py` 读取 PNG IHDR 像素宽高写入 `stats.imageSize`（另含 `cols`、`orientation`），`python.js` 增加 `normalizeStats` 兜底与 `pngPixelSize`，结果区显示「W × H 像素 · X × Y 英寸（A × B mm）· 300 dpi」。
  - 同步更新 `package.json` 的 `files`（新增 `selection.js`、`model_plot.js`）与本 README、`docs/DETAIL.md`。
  - 验证：`verify-skeleton.mjs`（38 项）、`verify-pipeline.mjs`（120 项，含选区/生成数列/真实尺寸/沙箱假 LLM 端到端执行）、`verify-ui.mjs`（91 项，新增拖拽与沙箱场景及选区/数列断言）全部通过；`verify-setup.mjs` 依赖安装代码未改动（沿用上一轮 8 项通过结果）。
- **1.0.0**：支持新电脑自动补齐 Python 绘图环境。
  - `python.js` 新增环境自动补齐：探测顺序加入 DSH 内置运行时 Python；没有可用环境时自动用 DSH 内置 Python（或系统 Python 3.10+ / uv）创建插件独立 venv 并安装 `requirements.txt`，按默认源 → 清华 TUNA → 阿里云 → 中科大 USTC 重试；使用 DSH 运行时创建 venv 时带 `--system-site-packages` 复用其 numpy/pandas/pillow，仅下载缺失的 matplotlib/seaborn 等。
  - 新增 `POST /api/sci-plot/setup` 路由，`GET /api/sci-plot/env` 返回 `setup` 状态与进度；新增仓库根目录 `requirements.txt` 并加入 `package.json` 的 `files`。
  - 客户端环境缺失提示条升级为自动安装流程：自动触发一次、显示安装步骤、安装中轮询、失败后展示错误/镜像尝试记录/日志尾部与「重试安装」按钮。
  - 验证：新增 `verify-setup.mjs`（全新 `DSH_HOME` 下端到端自动补齐并真实出图），`verify-skeleton.mjs`（33 项）、`verify-pipeline.mjs`（61 项）、`verify-ui.mjs`（44 项，含安装中/失败两种界面状态）全部通过。
- **1.0.0**：实现科研绘图核心流程。
  - 新增宿主解析模块 `parse.js`（CSV/TSV/TXT 多编码与多分隔符解析、Excel 首个工作表解析、列类型推断与唯一列名）与内置 `vendor/xlsx-0.20.3/`。
  - 新增 Python 环境探测与调用模块 `python.js`、绘图 Worker `plot_worker.py`：8 种图型（折线、散点、柱状、面积、箱线、小提琴、直方图、相关性热力图），Okabe-Ito 配色，PNG（300 dpi）/ SVG / PDF 输出。
  - 宿主路由由 `ping` 改为 `GET /api/sci-plot/env`、`POST /api/sci-plot/parse`、`POST /api/sci-plot/render`。
  - 客户端实现数据导入、空表格新建与编辑（可扩展行列）、只读预览、图型卡片选择、数据映射、生成与三格式下载、Python 环境缺失提示与重新检测。
  - 更新 `locale/*.json` 的插件描述；`package.json` 的 `files` 补充 `parse.js`、`python.js`、`plot_worker.py`、`vendor`。
- 初始骨架（后归入 1.0.0）——`package.json`、`cordis.patch.yml`、宿主入口 `index.js`、客户端源码 `src/client.js`、构建脚本 `build.mjs`、图标与中英文本地化文案。

## 兼容性

- `engines.dsh`：`>=0.3.0-alpha.1 <0.4.0`（本地桌面端为 dsh `0.3.0-rc.2`）。
- Node 侧无需额外运行时依赖（Excel 解析已随 `vendor/` 打包）；Python 侧需要 Python 3（开发与验证环境为 3.12）及 numpy / pandas / matplotlib / seaborn。