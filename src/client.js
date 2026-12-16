import React from 'react';

const { useCallback, useEffect, useMemo, useRef, useState } = React;
const h = React.createElement;

const PANEL_ID = 'sci-plot';
const NS = 'sciPlot';
const ENV_ROUTE = 'api/sci-plot/env';
const SETUP_ROUTE = 'api/sci-plot/setup';
const PARSE_ROUTE = 'api/sci-plot/parse';
const RENDER_ROUTE = 'api/sci-plot/render';
const SANDBOX_ROUTE = 'api/sci-plot/sandbox/chat';
const MAX_FILE_BYTES = 32 * 1024 * 1024;
const FILE_ACCEPT = '.csv,.tsv,.txt,.xlsx,.xls,.xlsm';
const FILE_EXTS = ['.csv', '.tsv', '.txt', '.xlsx', '.xls', '.xlsm'];
const PREVIEW_ROW_LIMIT = 100;
const EDIT_ROW_INIT = 8;
const EDIT_COL_INIT = 3;

const CHART_TYPES = [
  { id: 'line', label: '折线图' },
  { id: 'scatter', label: '散点图' },
  { id: 'bar', label: '柱状图' },
  { id: 'area', label: '面积图' },
  { id: 'box', label: '箱线图' },
  { id: 'violin', label: '小提琴图' },
  { id: 'hist', label: '直方图' },
  { id: 'heatmap', label: '相关性热力图' },
];
const CHART_MAP = {};
for (const c of CHART_TYPES) CHART_MAP[c.id] = c;

const zh = {
  panel: '科研绘图',
  title: '科研绘图',
  subtitle: '导入数据，选择图形，一键生成高质量科研插图',
  importFile: '导入 CSV / Excel',
  newTable: '新建空表格',
  parsing: '正在解析文件…',
  manualTable: '手动录入表格',
  dataSource: '数据来源',
  rowsCols: '{rows} 行 × {cols} 列',
  previewNote: '仅预览前 {shown} 行，共 {total} 行',
  previewNoteAll: '预览 {total} 行',
  tableHint: '直接在单元格中填写数据；列名也可修改。',
  addRow: '＋ 添加行',
  addCol: '＋ 添加列',
  typeNumber: '数值',
  typeText: '文本',
  noData: '还没有数据',
  noDataHint: '点击上方「导入 CSV / Excel」上传数据文件，或点击「新建空表格」直接在表格中录入数据。',
  fileHint: '支持 .csv / .tsv / .txt / .xlsx / .xls / .xlsm，单个文件不超过 32 MB；Excel 读取第一个工作表。',
  chooseChart: '选择图形',
  mapping: '数据映射',
  xColumn: '横轴列',
  groupColumn: '分组列',
  groupNone: '不分组（每个数值列一组）',
  yColumns: '数值列（可多选）',
  histYHint: '选择要展示分布的数值列，可多选。',
  heatmapHint: '将使用表中全部数值列，计算两两之间的 Pearson 相关系数。',
  noNumericHint: '未识别到数值列：可先填写数字，或手动勾选包含数字的列。',
  plot: '生成图形',
  plotting: '正在绘图…',
  resultTitle: '绘图结果',
  resultMeta: '{type} · {rows} 行 · {series} 个{seriesLabel} · 用时 {sec} 秒',
  seriesName: '系列',
  seriesNameHeatmap: '数值列',
  savePng: '保存 PNG',
  saveSvg: '保存 SVG',
  savePdf: '保存 PDF',
  warningsTitle: '提示',
  errEmptyTable: '表格为空，请先填写数据或导入文件。',
  errPickY: '请至少勾选一个数值列。',
  errPickX: '请先选择横轴列。',
  errFileTooLarge: '文件超过 32 MB 上限。',
  errUnsupported: '仅支持 CSV / TSV / TXT 与 Excel（.xlsx .xls .xlsm）文件。',
  envChecking: '正在检查 Python 绘图环境…',
  envMissing: '未检测到可用的绘图环境，正在/需要自动准备',
  envInstalling: '正在自动准备 Python 绘图环境…',
  envInstallBtn: '一键安装绘图环境',
  envRetry: '重试安装',
  envFailed: '绘图环境自动安装失败',
  envRefresh: '重新检测',
  envHintLine1: '插件会优先使用 DSH 内置 Python，在插件目录创建独立虚拟环境并安装 matplotlib / seaborn（首次约需联网下载几十 MB，不改动系统 Python）。安装失败时也可在命令行手动执行：',
  envInstallNote: '安装期间请保持网络畅通；完成后即可直接生成图形。',
  dismiss: '关闭',
  chartLine: '折线图',
  chartScatter: '散点图',
  chartBar: '柱状图',
  chartArea: '面积图',
  chartBox: '箱线图',
  chartViolin: '小提琴图',
  chartHist: '直方图',
  chartHeatmap: '相关性热力图',
  descLine: '用折线连接数据点，展示随连续变量或顺序变化的趋势。',
  descScatter: '展示两个数值变量之间的关系，可叠加多个系列。',
  descBar: '比较不同类别的数值；同一类别有多行时按均值 ± 标准差（SD）绘制。',
  descArea: '折线下方填充面积，强调趋势与量级。',
  descBox: '展示中位数、四分位数、须线与离群点的分布。',
  descViolin: '在箱线图基础上展示数据的概率密度形态。',
  descHist: '展示数值变量的概率密度分布，可叠加核密度曲线。',
  descHeatmap: '用 Pearson 相关系数矩阵展示各数值变量之间的线性相关程度。',
  dropHint: '松开鼠标，载入这份数据',
  dropSub: '支持 .csv / .tsv / .txt / .xlsx / .xls / .xlsm',
  dropBusy: '正在处理中，请等待当前操作完成后再拖入新文件',
  tabAuto: '自动成图',
  tabSandbox: '模型脚本绘图（沙箱）',
  selectionTitle: '数据选区',
  orientation: '选择方式',
  orientColumns: '按列（每列作为数据维度）',
  orientRows: '按行（每行作为一条系列/分组）',
  rowRange: '行范围',
  colRange: '列范围',
  rangeAll: '全部',
  rangeTo: '–',
  selectionSummary: '当前选区：第 {r1}–{r2} 行（已选 {rs} 行，共 {rc} 行）、第 {c1}–{c2} 列（已选 {cs} 列，共 {cc} 列）',
  rowsModeHintSeries: '按行模式：以所选列的列名为横轴，所选行范围内每一行作为一条系列；第一列为文本时用作行标签，不参与取值。',
  rowsModeHintBox: '按行模式：所选行范围内每一行作为一组，数值取自所选列（第一列为文本时用作组名）。',
  rowsModeHintHist: '按行模式：所选行范围内每一行作为一个数值分布，取值来自所选列。',
  rowsModeHintHeatmap: '相关性热力图对所选行、所选列范围内的数值列计算 Pearson 相关系数。',
  seqXTitle: '横轴使用生成数列',
  seqYTitle: '纵轴使用生成数列',
  seqKind: '数列类型',
  seqArithmetic: '等差',
  seqGeometric: '等比',
  seqStart: '起始项',
  seqDiff: '公差',
  seqRatio: '公比',
  seqLengthHint: '长度自动为 {n}（由{other}数据长度决定）',
  seqLenXOther: '纵轴',
  seqLenYOther: '横轴',
  seqExclusive: '横轴与纵轴不能同时使用生成数列，启用一侧会自动关闭另一侧。',
  seqYReplaces: '纵轴已使用生成数列，将不再使用下方勾选的数值列。',
  errSeqNumber: '生成数列的起始项与公差/公比必须是有效数字。',
  errSeqBoth: '横轴与纵轴不能同时使用生成数列。',
  errSeqGeometric: '等比数列要求起始项不能为 0，且公比必须大于 0。',
  imageSize: '实际尺寸',
  imageSizeValue: '{w} × {h} 像素 · {inW} × {inH} 英寸（{mmW} × {mmH} mm）· {dpi} dpi',
  sandboxTitle: '模型脚本绘图（沙箱）',
  sandboxBadge: '与自动成图分开',
  sandboxIntro: '由模型根据当前数据编写 matplotlib / seaborn 脚本，在隔离沙箱目录中执行并返回图片；与上方自动成图互不影响。',
  sandboxNeedData: '请先导入或录入数据，再使用模型脚本绘图。',
  sandboxChooseModel: '选择模型',
  sandboxRefreshModels: '刷新模型',
  sandboxLoadingModels: '正在加载模型列表…',
  sandboxNoModels: '当前没有可用模型，请先在 dsh 设置中配置模型服务商。',
  sandboxModelLoadError: '加载模型列表失败',
  sandboxNoModel: '未选择模型',
  sandboxNeedModel: '请先选择一个模型。',
  sandboxModelUnavailable: '当前 dsh 版本没有可用的模型目录接口，请升级 dsh 后重试。',
  sandboxThinking: '思考',
  sandboxThinkingLevel: '思考档位',
  sandboxThinkingHint: '关闭后模型直接作答；档位来自宿主模型目录，档位越高思考越久。',
  sandboxChatTitle: '临时对话',
  sandboxChatEmpty: '用一句话描述想画的图，例如“画出温度随时间的折线图，并标注转化率”。对话仅保存在本页面，关闭后清空。',
  sandboxInputPlaceholder: '描述你想画的图，或让模型修改上一张图…',
  sandboxSend: '发送',
  sandboxSending: '模型正在编写/执行绘图脚本…',
  sandboxClear: '清空对话',
  sandboxYou: '你',
  sandboxAssistant: '模型',
  sandboxViewCode: '查看模型生成的脚本',
  sandboxExecOk: '沙箱执行成功',
  sandboxExecFail: '沙箱执行失败',
  sandboxStdout: '标准输出',
  sandboxNoCode: '模型本次没有返回 Python 脚本。',
  sandboxElapsed: '用时 {sec} 秒',
  sandboxFigureAlt: '模型生成的图',
  sandboxNeedEnv: '绘图环境尚未就绪，安装完成后可使用模型脚本绘图。',
  sandboxDataLine: '当前数据：{name} · {rows} 行 × {cols} 列',
  savePngShort: '保存 PNG',
};

const en = {
  panel: 'Scientific plotting',
  title: 'Scientific plotting',
  subtitle: 'Import data, pick a chart type and generate publication-quality figures in one click',
  importFile: 'Import CSV / Excel',
  newTable: 'New blank table',
  parsing: 'Parsing file…',
  manualTable: 'Manual table',
  dataSource: 'Data source',
  rowsCols: '{rows} rows × {cols} columns',
  previewNote: 'Showing first {shown} of {total} rows',
  previewNoteAll: 'Previewing {total} rows',
  tableHint: 'Type directly into the cells; column names are editable too.',
  addRow: '+ Add row',
  addCol: '+ Add column',
  typeNumber: 'number',
  typeText: 'text',
  noData: 'No data yet',
  noDataHint: 'Click "Import CSV / Excel" above to upload a data file, or "New blank table" to enter data directly.',
  fileHint: 'Supports .csv / .tsv / .txt / .xlsx / .xls / .xlsm up to 32 MB; Excel uses the first worksheet.',
  chooseChart: 'Choose a chart',
  mapping: 'Data mapping',
  xColumn: 'X column',
  groupColumn: 'Group column',
  groupNone: 'No grouping (each numeric column is a group)',
  yColumns: 'Numeric columns (multi-select)',
  histYHint: 'Select numeric columns whose distributions to show.',
  heatmapHint: 'Uses all numeric columns in the table and computes pairwise Pearson correlations.',
  noNumericHint: 'No numeric column detected: enter numbers first, or manually tick columns that contain numbers.',
  plot: 'Generate figure',
  plotting: 'Rendering…',
  resultTitle: 'Result',
  resultMeta: '{type} · {rows} rows · {series} {seriesLabel} · {sec}s',
  seriesName: 'series',
  seriesNameHeatmap: 'numeric columns',
  savePng: 'Save PNG',
  saveSvg: 'Save SVG',
  savePdf: 'Save PDF',
  warningsTitle: 'Notes',
  errEmptyTable: 'The table is empty. Fill in some data or import a file first.',
  errPickY: 'Select at least one numeric column.',
  errPickX: 'Select an X column first.',
  errFileTooLarge: 'The file exceeds the 32 MB limit.',
  errUnsupported: 'Only CSV / TSV / TXT and Excel (.xlsx .xls .xlsm) files are supported.',
  envChecking: 'Checking Python plotting environment…',
  envMissing: 'No usable plotting environment found',
  envInstalling: 'Preparing Python plotting environment automatically…',
  envInstallBtn: 'Install plotting environment',
  envRetry: 'Retry install',
  envFailed: 'Automatic environment setup failed',
  envRefresh: 'Check again',
  envHintLine1: 'The plugin creates a dedicated virtual environment inside its own folder, preferring the Python runtime bundled with DSH, and installs matplotlib / seaborn (a few tens of MB on first run; system Python is never touched). If automatic setup fails, you can also run manually:',
  envInstallNote: 'Keep the network connected during installation; rendering works right after it finishes.',
  dismiss: 'Dismiss',
  chartLine: 'Line',
  chartScatter: 'Scatter',
  chartBar: 'Bar',
  chartArea: 'Area',
  chartBox: 'Box plot',
  chartViolin: 'Violin',
  chartHist: 'Histogram',
  chartHeatmap: 'Correlation heatmap',
  descLine: 'Connects data points with lines to show trends over a continuous variable or sequence.',
  descScatter: 'Shows relationships between two numeric variables; several series can be overlaid.',
  descBar: 'Compares values across categories; repeated categories are drawn as mean ± SD.',
  descArea: 'Fills the area under the line to emphasise trend and magnitude.',
  descBox: 'Shows median, quartiles, whiskers and outliers.',
  descViolin: 'Shows the probability density shape of the data on top of the box summary.',
  descHist: 'Shows the probability density distribution of numeric variables with optional KDE curves.',
  descHeatmap: 'Shows pairwise Pearson correlations among all numeric variables.',
  dropHint: 'Drop to load this data file',
  dropSub: 'Supports .csv / .tsv / .txt / .xlsx / .xls / .xlsm',
  dropBusy: 'Busy — wait for the current operation before dropping a new file',
  tabAuto: 'Auto chart',
  tabSandbox: 'Model script plotting (sandbox)',
  selectionTitle: 'Data selection',
  orientation: 'Orientation',
  orientColumns: 'By columns (each column is a variable)',
  orientRows: 'By rows (each row is a series / group)',
  rowRange: 'Row range',
  colRange: 'Column range',
  rangeAll: 'All',
  rangeTo: '–',
  selectionSummary: 'Selection: rows {r1}–{r2} ({rs} of {rc}), columns {c1}–{c2} ({cs} of {cc})',
  rowsModeHintSeries: 'Row mode: selected column names form the X axis and each row in range is one series; a text first column is used as the row label and excluded from values.',
  rowsModeHintBox: 'Row mode: each row in range is a group; values come from the selected columns (a text first column is used as the group label).',
  rowsModeHintHist: 'Row mode: each row in range is one distribution over the selected columns.',
  rowsModeHintHeatmap: 'Heatmap computes Pearson correlations among numeric columns within the selected rows and columns.',
  seqXTitle: 'Use generated sequence for X',
  seqYTitle: 'Use generated sequence for Y',
  seqKind: 'Sequence type',
  seqArithmetic: 'Arithmetic',
  seqGeometric: 'Geometric',
  seqStart: 'Start',
  seqDiff: 'Step',
  seqRatio: 'Ratio',
  seqLengthHint: 'Length is {n} (determined by the {other} data length)',
  seqLenXOther: 'Y',
  seqLenYOther: 'X',
  seqExclusive: 'X and Y cannot both use generated sequences; enabling one turns the other off.',
  seqYReplaces: 'Y uses a generated sequence; the numeric columns ticked below are ignored.',
  errSeqNumber: 'Start and step/ratio of the generated sequence must be valid numbers.',
  errSeqBoth: 'X and Y cannot both use generated sequences.',
  errSeqGeometric: 'A geometric sequence needs a non-zero start and a ratio greater than 0.',
  imageSize: 'Actual size',
  imageSizeValue: '{w} × {h} px · {inW} × {inH} in ({mmW} × {mmH} mm) · {dpi} dpi',
  sandboxTitle: 'Model script plotting (sandbox)',
  sandboxBadge: 'Separate from auto chart',
  sandboxIntro: 'A model writes a matplotlib / seaborn script for the current data; it runs in an isolated sandbox folder and returns an image. Independent from auto chart above.',
  sandboxNeedData: 'Import or enter data before using model script plotting.',
  sandboxChooseModel: 'Choose model',
  sandboxRefreshModels: 'Refresh models',
  sandboxLoadingModels: 'Loading models…',
  sandboxNoModels: 'No models available. Configure a model provider in dsh settings first.',
  sandboxModelLoadError: 'Failed to load models',
  sandboxNoModel: 'No model selected',
  sandboxNeedModel: 'Select a model first.',
  sandboxModelUnavailable: 'This dsh version has no model catalog API; please upgrade dsh.',
  sandboxThinking: 'Thinking',
  sandboxThinkingLevel: 'Thinking level',
  sandboxThinkingHint: 'Turn off for a direct answer; levels come from the host model catalog.',
  sandboxChatTitle: 'Temporary chat',
  sandboxChatEmpty: 'Describe the figure you want, e.g. "Plot conversion rate against time with two series". The chat stays in this page only.',
  sandboxInputPlaceholder: 'Describe the figure, or ask the model to revise the last one…',
  sandboxSend: 'Send',
  sandboxSending: 'Model is writing / running the plotting script…',
  sandboxClear: 'Clear chat',
  sandboxYou: 'You',
  sandboxAssistant: 'Model',
  sandboxViewCode: 'View generated script',
  sandboxExecOk: 'Sandbox run succeeded',
  sandboxExecFail: 'Sandbox run failed',
  sandboxStdout: 'stdout',
  sandboxNoCode: 'The model did not return a Python script this time.',
  sandboxElapsed: '{sec}s',
  sandboxFigureAlt: 'Figure generated by the model',
  sandboxNeedEnv: 'The plotting environment is not ready yet; model script plotting is available once installation finishes.',
  sandboxDataLine: 'Current data: {name} · {rows} rows × {cols} columns',
  savePngShort: 'Save PNG',
};

// 面板样式抽成常量，视觉核对脚本可以直接复用同一份 CSS
export const PANEL_CSS = [
  '.sp-root{position:relative;display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}',
  '.sp-drop{position:absolute;inset:0;z-index:30;pointer-events:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:rgba(29,78,137,.14);border:2px dashed #1D4E89;border-radius:12px}',
  '.sp-drop.is-busy{border-color:#c47a2c;background:rgba(230,159,0,.14)}',
  '.sp-drop-title{font-size:16px;font-weight:700;color:#1D4E89;background:rgba(255,255,255,.9);padding:4px 12px;border-radius:8px}',
  '.sp-drop.is-busy .sp-drop-title{color:#a05e12}',
  '.sp-drop-sub{font-size:12.5px;color:#1D4E89;background:rgba(255,255,255,.9);padding:3px 10px;border-radius:999px}',
  '.sp-toolbar{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between;padding:12px 18px;border-bottom:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1)}',
  '.sp-brand{display:flex;flex-direction:column;gap:2px;min-width:0}',
  '.sp-brand-title{font-size:15px;font-weight:600}',
  '.sp-brand-sub{font-size:12px;color:var(--dsw-alias-label-secondary)}',
  '.sp-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
  '.sp-scroll{flex:1;min-height:0;overflow:auto;padding:16px 18px 28px;display:flex;flex-direction:column;gap:14px}',
  '.sp-card{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:14px 16px;display:flex;flex-direction:column;gap:10px}',
  '.sp-card-head{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:space-between}',
  '.sp-card-title{font-size:14px;font-weight:600;display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
  '.sp-card-meta{font-size:12px;color:var(--dsw-alias-label-secondary)}',
  '.sp-tag{font-size:11.5px;font-weight:500;padding:2px 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.sp-muted{font-size:12px;color:var(--dsw-alias-label-secondary)}',
  '.sp-btn{font:inherit;font-size:13px;border-radius:8px;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);padding:6px 13px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;line-height:1.4}',
  '.sp-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}',
  '.sp-btn:disabled{opacity:.55;cursor:not-allowed}',
  '.sp-btn-primary{background:#1D4E89;color:#fff;border-color:transparent}',
  '.sp-btn-primary:hover:not(:disabled){background:#255FA5}',
  '.sp-btn-primary:disabled{color:#fff}',
  '.sp-btn-run{min-width:128px;font-weight:600}',
  '.sp-select{font:inherit;font-size:13px;border-radius:8px;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);padding:6px 10px;max-width:280px}',
  '.sp-empty{border:1px dashed var(--dsw-alias-border-l3);border-radius:12px;padding:36px 20px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;background:var(--dsw-alias-bg-layer-1)}',
  '.sp-empty-title{font-size:14px;font-weight:600}',
  '.sp-empty-hint{font-size:12.5px;line-height:1.7;color:var(--dsw-alias-label-secondary);max-width:520px}',
  '.sp-error{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;padding:10px 12px;border-radius:10px;border:1px solid rgba(190,60,55,.45);background:rgba(190,60,55,.10);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.6;white-space:pre-wrap}',
  '.sp-error-text{flex:1;min-width:0;word-break:break-word}',
  '.sp-warnbox{padding:10px 12px;border-radius:10px;border:1px solid rgba(212,140,0,.5);background:rgba(230,159,0,.10);font-size:13px;line-height:1.6;display:flex;flex-direction:column;gap:6px}',
  '.sp-warnbox-head{display:flex;align-items:center;justify-content:space-between;gap:10px;font-weight:600}',
  '.sp-warnbox-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
  '.sp-setup-list{margin:0;padding-left:18px;font-size:12px;line-height:1.6}',
  '.sp-pre{margin:0;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;line-height:1.55;white-space:pre-wrap;word-break:break-all;color:var(--dsw-alias-label-secondary)}',
  '.sp-x{border:none;background:transparent;color:inherit;font-size:16px;line-height:1;cursor:pointer;padding:2px 6px;border-radius:6px;opacity:.75}',
  '.sp-x:hover{opacity:1;background:var(--dsw-alias-interactive-bg-hover)}',
  '.sp-table-wrap{overflow:auto;max-height:300px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2)}',
  '.sp-table{border-collapse:separate;border-spacing:0;font-size:12.5px;width:max-content;min-width:100%}',
  '.sp-table th,.sp-table td{border-bottom:1px solid var(--dsw-alias-border-l2);border-right:1px solid var(--dsw-alias-border-l2);padding:0;white-space:nowrap;text-align:left}',
  '.sp-table tr:last-child td{border-bottom:none}',
  '.sp-table th:last-child,.sp-table td:last-child{border-right:none}',
  '.sp-table thead th{position:sticky;top:0;z-index:2;background:var(--dsw-alias-bg-layer-1);font-weight:600}',
  '.sp-th-inner{display:flex;align-items:center;gap:6px;padding:6px 10px;min-width:110px}',
  '.sp-type{font-size:10px;font-weight:500;padding:1px 6px;border-radius:999px;border:1px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-secondary);flex:none}',
  '.sp-type.is-num{color:#1D4E89;border-color:rgba(29,78,137,.45)}',
  '.sp-idx{padding:6px 8px;color:var(--dsw-alias-label-secondary);font-size:11px;text-align:right;min-width:34px;background:var(--dsw-alias-bg-layer-1);user-select:none}',
  '.sp-read-cell{padding:5px 10px;max-width:260px;overflow:hidden;text-overflow:ellipsis}',
  '.sp-th-input,.sp-cell-input{font:inherit;font-size:12.5px;border:none;background:transparent;color:var(--dsw-alias-label-primary);padding:6px 10px;outline:none;width:100%;min-width:96px;box-sizing:border-box}',
  '.sp-th-input{font-weight:600}',
  '.sp-th-input:focus,.sp-cell-input:focus{background:rgba(29,78,137,.12)}',
  '.sp-table-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
  '.sp-chart-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(122px,1fr));gap:8px}',
  '.sp-chart-tile{font:inherit;font-size:13px;border-radius:9px;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);padding:9px 10px;cursor:pointer;text-align:center;transition:border-color .12s,background .12s}',
  '.sp-chart-tile:hover{background:var(--dsw-alias-interactive-bg-hover)}',
  '.sp-chart-tile.is-active{border-color:#1D4E89;background:rgba(29,78,137,.14);color:var(--dsw-alias-label-primary);font-weight:600;box-shadow:inset 0 0 0 1px #1D4E89}',
  '.sp-chart-desc{font-size:12.5px;color:var(--dsw-alias-label-secondary);line-height:1.6}',
  '.sp-mapping{display:flex;flex-direction:column;gap:10px;padding:10px 12px;border-radius:10px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2)}',
  '.sp-field{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
  '.sp-field-label{font-size:12.5px;font-weight:600;min-width:96px;color:var(--dsw-alias-label-primary)}',
  '.sp-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
  '.sp-chip{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;padding:4px 9px;border-radius:999px;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-1);cursor:pointer;user-select:none;max-width:220px}',
  '.sp-chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.sp-chip input{margin:0;accent-color:#1D4E89}',
  '.sp-chip.is-on{border-color:#1D4E89;background:rgba(29,78,137,.14);font-weight:600}',
  '.sp-chip.is-text{opacity:.72}',
  '.sp-run-row{display:flex;gap:10px;align-items:center}',
  '.sp-spinner{width:16px;height:16px;border-radius:50%;border:2px solid rgba(29,78,137,.25);border-top-color:#1D4E89;animation:sp-spin .8s linear infinite;display:inline-block}',
  '@keyframes sp-spin{to{transform:rotate(360deg)}}',
  '.sp-result-head{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:space-between}',
  '.sp-figure{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:#fff;padding:10px;display:flex;justify-content:center;overflow:auto}',
  '.sp-figure img{display:block;max-width:100%;height:auto;max-height:560px;border-radius:4px}',
  '.sp-imgnote{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.6}',
  '.sp-downloads{display:flex;flex-wrap:wrap;gap:8px}',
  '.sp-notes{font-size:12.5px;line-height:1.65;color:var(--dsw-alias-label-secondary)}',
  '.sp-warns{margin:0;padding-left:18px;font-size:12.5px;line-height:1.65;color:var(--dsw-alias-state-warn-primary,#c47a2c)}',
  '.sp-footer-hint{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.6}',
  '.sp-tabs{display:flex;flex-wrap:wrap;gap:8px;align-items:center;border-bottom:1px solid var(--dsw-alias-border-l2);padding-bottom:2px}',
  '.sp-tab{font:inherit;font-size:13px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);padding:7px 12px;border-radius:8px 8px 0 0;cursor:pointer;display:inline-flex;align-items:center;gap:6px}',
  '.sp-tab:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}',
  '.sp-tab.is-active{color:#1D4E89;font-weight:600;border-color:var(--dsw-alias-border-l2);border-bottom-color:var(--dsw-alias-bg-base);background:var(--dsw-alias-bg-layer-1);box-shadow:inset 0 -2px 0 #1D4E89}',
  '.sp-selection-card{padding:10px 14px;gap:8px}',
  '.sp-selection-row{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center}',
  '.sp-inline-field{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--dsw-alias-label-secondary)}',
  '.sp-select-sm{padding:5px 8px;font-size:12.5px;max-width:260px}',
  '.sp-num-input{width:74px;text-align:center;padding:5px 6px}',
  '.sp-range-sep{color:var(--dsw-alias-label-secondary)}',
  '.sp-seq-box{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:8px 10px;border-radius:9px;border:1px dashed var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-1)}',
  '.sp-seq-box.is-on{border-style:solid;border-color:rgba(29,78,137,.55);background:rgba(29,78,137,.06)}',
  '.sp-seq-box.is-disabled{opacity:.6}',
  '.sp-seq-check{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;cursor:pointer;user-select:none}',
  '.sp-seq-check input{accent-color:#1D4E89;margin:0}',
  '.sp-seq-field{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
  '.sp-seq-input{width:92px;padding:5px 8px;font-size:12.5px}',
  '.sp-size{font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary);padding:6px 9px;border-radius:7px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2)}',
  '.sp-size b{color:var(--dsw-alias-label-primary);font-weight:600}',
  '.sp-sandbox-toolbar{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center}',
  '.sp-sandbox-model{display:inline-flex;gap:6px;align-items:center;font-size:12.5px;color:var(--dsw-alias-label-secondary)}',
  '.sp-model-select{max-width:320px}',
  '.sp-toggle{position:relative;display:inline-flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer;user-select:none}',
  '.sp-toggle.is-disabled{opacity:.6;cursor:not-allowed}',
  '.sp-toggle input{position:absolute;opacity:0;width:0;height:0}',
  '.sp-toggle-track{width:34px;height:18px;border-radius:999px;background:var(--dsw-alias-border-l3);position:relative;transition:background .15s;flex:none}',
  '.sp-toggle-track::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;transition:transform .15s}',
  '.sp-toggle input:checked + .sp-toggle-track{background:#1D4E89}',
  '.sp-toggle input:checked + .sp-toggle-track::after{transform:translateX(16px)}',
  '.sp-chat{display:flex;flex-direction:column;gap:10px;max-height:520px;overflow:auto;padding:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-2)}',
  '.sp-chat-empty{font-size:12.5px;line-height:1.7;color:var(--dsw-alias-label-secondary);padding:18px 12px;text-align:center}',
  '.sp-msg{display:flex;flex-direction:column;gap:6px;padding:9px 11px;border-radius:10px;font-size:13px;line-height:1.6;word-break:break-word;flex:none}',
  '.sp-msg-user{align-self:flex-end;max-width:88%;background:rgba(29,78,137,.14);border:1px solid rgba(29,78,137,.3)}',
  '.sp-msg-assistant{align-self:stretch;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2)}',
  '.sp-msg-role{font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
  '.sp-msg-text{white-space:pre-wrap}',
  '.sp-chat-input{font:inherit;font-size:13px;line-height:1.5;width:100%;box-sizing:border-box;min-height:68px;resize:vertical;border-radius:9px;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);padding:8px 10px}',
  '.sp-chat-foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}',
  '.sp-chat-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
  '.sp-exec{border-radius:9px;border:1px solid var(--dsw-alias-border-l2);padding:9px 10px;display:flex;flex-direction:column;gap:8px;background:var(--dsw-alias-bg-layer-2)}',
  '.sp-exec.is-fail{border-color:rgba(190,60,55,.45);background:rgba(190,60,55,.08)}',
  '.sp-exec-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:12.5px;font-weight:600}',
  '.sp-exec.is-ok .sp-exec-head{color:#1a7f4b}',
  '.sp-exec.is-fail .sp-exec-head{color:#be3c37}',
  '.sp-code{margin:0;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11.5px;line-height:1.5;white-space:pre-wrap;word-break:break-all;max-height:260px;overflow:auto;padding:8px;border-radius:7px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}',
  '.sp-details{font-size:12px}',
  '.sp-details summary{cursor:pointer;color:var(--dsw-alias-label-secondary);margin-bottom:5px}',
].join('');

function useStyles() {
  useEffect(() => {
    const id = 'dsh-sci-plot-style';
    if (document.getElementById(id)) return undefined;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = PANEL_CSS;
    document.head.appendChild(style);
    return () => { style.remove(); };
  }, []);
}

function tr(dict, key, vars) {
  let s = dict[key] !== undefined ? dict[key] : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split('{' + k + '}').join(String(v));
  return s;
}

/* ---------------------------- 数据工具 ---------------------------- */

const NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

function cellText(v) {
  return v === undefined || v === null ? '' : String(v);
}

function inferColumnType(rows, colIndex) {
  let seen = 0;
  let numeric = 0;
  const limit = Math.min(rows.length, 2000);
  for (let i = 0; i < limit; i++) {
    const s = cellText(rows[i] ? rows[i][colIndex] : '').trim();
    if (s === '') continue;
    seen++;
    if (NUMBER_RE.test(s)) numeric++;
    if (seen >= 300) break;
  }
  if (seen === 0) return 'text';
  return numeric === seen ? 'number' : 'text';
}

function columnTypesOf(columns, rows) {
  return columns.map((_, i) => inferColumnType(rows, i));
}

function defaultMapping(columns, types) {
  const numeric = columns.filter((_, i) => types[i] === 'number');
  const cats = columns.filter((_, i) => types[i] !== 'number');
  const xColumn = cats[0] || columns[0] || '';
  let yColumns = numeric.filter((c) => c !== xColumn);
  if (!yColumns.length) yColumns = numeric.slice();
  const groupColumn = cats[0] || '';
  return { xColumn, yColumns, groupColumn };
}

function sameList(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function makeEmptyTable() {
  const columns = Array.from({ length: EDIT_COL_INIT }, (_, i) => '列' + (i + 1));
  const rows = Array.from({ length: EDIT_ROW_INIT }, () => columns.map(() => ''));
  return { source: 'table', name: '未命名表格', columns, rows, meta: { kind: 'table' } };
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function postJson(route, body) {
  const res = await fetch(route, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* ignore */ }
  return { res, json };
}

/* ---------------------------- 图标 ---------------------------- */

function PanelIcon({ size }) {
  const s = size || 20;
  return h('svg', { width: s, height: s, viewBox: '0 0 36 36', 'aria-hidden': true, style: { display: 'block' } },
    h('rect', { x: 3, y: 3, width: 30, height: 30, rx: 7, fill: '#1D4E89' }),
    h('path', { d: 'M9 9v18h18', fill: 'none', stroke: '#EAF2FB', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
    h('path', { d: 'M11.5 22.5c2.2-6.4 4.4-9.6 6.8-9.6 2.2 0 3.2 3.2 5.2 3.2 1.4 0 2.4-1.2 3.5-3.6', fill: 'none', stroke: '#7FD1FF', strokeWidth: 1.8, strokeLinecap: 'round' }),
    h('circle', { cx: 14, cy: 19, r: 1.5, fill: '#FFD166' }),
    h('circle', { cx: 19.5, cy: 11, r: 1.5, fill: '#FFD166' }),
    h('circle', { cx: 25, cy: 14.5, r: 1.5, fill: '#FFD166' }),
  );
}

/* ---------------------------- 数据表格 ---------------------------- */

function ReadOnlyTable({ data, t }) {
  const total = data.rows.length;
  const shownRows = data.rows.slice(0, PREVIEW_ROW_LIMIT);
  const types = useMemo(() => columnTypesOf(data.columns, data.rows), [data]);
  return h(React.Fragment, null,
    h('div', { className: 'sp-table-wrap' },
      h('table', { className: 'sp-table' },
        h('thead', null, h('tr', null,
          h('th', { className: 'sp-idx', scope: 'col' }, '#'),
          data.columns.map((c, i) => h('th', { key: i, scope: 'col' },
            h('div', { className: 'sp-th-inner' },
              h('span', null, c),
              h('span', { className: 'sp-type' + (types[i] === 'number' ? ' is-num' : '') }, types[i] === 'number' ? t('typeNumber') : t('typeText')),
            ),
          )),
        )),
        h('tbody', null, shownRows.map((row, r) => h('tr', { key: r },
          h('td', { className: 'sp-idx' }, String(r + 1)),
          data.columns.map((_, c) => h('td', { key: c }, h('div', { className: 'sp-read-cell', title: cellText(row[c]) }, cellText(row[c]) || '—'))),
        ))),
      ),
    ),
    h('div', { className: 'sp-muted' }, total > PREVIEW_ROW_LIMIT ? t('previewNote', { shown: shownRows.length, total }) : t('previewNoteAll', { total })),
  );
}

function EditableTable({ data, types, t, onCell, onRename }) {
  const maxRows = Math.min(data.rows.length, 400);
  return h(React.Fragment, null,
    h('div', { className: 'sp-table-wrap' },
      h('table', { className: 'sp-table' },
        h('thead', null, h('tr', null,
          h('th', { className: 'sp-idx', scope: 'col' }, '#'),
          data.columns.map((c, i) => h('th', { key: i, scope: 'col' },
            h('div', { className: 'sp-th-inner' },
              h('input', {
                className: 'sp-th-input',
                value: c,
                'aria-label': t('dataSource') + ' ' + (i + 1),
                onChange: (e) => onRename(i, e.target.value),
              }),
              h('span', { className: 'sp-type' + (types[i] === 'number' ? ' is-num' : '') }, types[i] === 'number' ? t('typeNumber') : t('typeText')),
            ),
          )),
        )),
        h('tbody', null, data.rows.slice(0, maxRows).map((row, r) => h('tr', { key: r },
          h('td', { className: 'sp-idx' }, String(r + 1)),
          data.columns.map((_, c) => h('td', { key: c },
            h('input', {
              className: 'sp-cell-input',
              value: cellText(row[c]),
              'aria-label': 'R' + (r + 1) + 'C' + (c + 1),
              onChange: (e) => onCell(r, c, e.target.value),
            }),
          )),
        ))),
      ),
    ),
    data.rows.length > maxRows ? h('div', { className: 'sp-muted' }, t('previewNote', { shown: maxRows, total: data.rows.length })) : null,
    h('div', { className: 'sp-muted' }, t('tableHint')),
  );
}

/* ---------------------------- 选区 / 生成数列 / 模型辅助 ---------------------------- */

const SEQ_X_CHARTS = ['line', 'scatter', 'bar', 'area'];

function defaultSelection() {
  return { orientation: 'columns', rowStart: '', rowEnd: '', colStart: '', colEnd: '' };
}

function blankSequence() {
  return { enabled: false, kind: 'arithmetic', start: '0', param: '1' };
}

function trimmedNum(v) {
  const s = String(v === undefined || v === null ? '' : v).trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function effectiveSelection(sel, rowCount, colCount) {
  const rc = Math.max(1, rowCount || 1);
  const cc = Math.max(1, colCount || 1);
  let rowStart = trimmedNum(sel && sel.rowStart);
  let rowEnd = trimmedNum(sel && sel.rowEnd);
  if (rowStart === null) rowStart = 1;
  if (rowEnd === null) rowEnd = rc;
  rowStart = Math.max(1, Math.min(rc, rowStart));
  rowEnd = Math.max(1, Math.min(rc, rowEnd));
  if (rowStart > rowEnd) { const tmp = rowStart; rowStart = rowEnd; rowEnd = tmp; }
  let colStart = trimmedNum(sel && sel.colStart);
  let colEnd = trimmedNum(sel && sel.colEnd);
  if (colStart === null) colStart = 1;
  if (colEnd === null) colEnd = cc;
  colStart = Math.max(1, Math.min(cc, colStart));
  colEnd = Math.max(1, Math.min(cc, colEnd));
  if (colStart > colEnd) { const tmp = colStart; colStart = colEnd; colEnd = tmp; }
  return {
    orientation: sel && sel.orientation === 'rows' ? 'rows' : 'columns',
    rowStart, rowEnd, colStart, colEnd,
  };
}

function selectionPayload(sel, rowCount, colCount) {
  const eff = effectiveSelection(sel, rowCount, colCount);
  return {
    orientation: eff.orientation,
    rowStart: trimmedNum(sel && sel.rowStart),
    rowEnd: trimmedNum(sel && sel.rowEnd),
    colStart: trimmedNum(sel && sel.colStart),
    colEnd: trimmedNum(sel && sel.colEnd),
  };
}

function makeSequencePayload(cfg, t) {
  const startText = String(cfg.start === undefined || cfg.start === null ? '' : cfg.start).trim();
  const paramText = String(cfg.param === undefined || cfg.param === null ? '' : cfg.param).trim();
  const start = Number(startText);
  const param = Number(paramText);
  if (startText === '' || paramText === '' || !Number.isFinite(start) || !Number.isFinite(param)) {
    throw new Error(t('errSeqNumber'));
  }
  const kind = cfg.kind === 'geometric' ? 'geometric' : 'arithmetic';
  if (kind === 'geometric' && (start === 0 || param <= 0)) throw new Error(t('errSeqGeometric'));
  return { kind, start, param };
}

function modelEfforts(model) {
  const raw = model && model.reasoning && Array.isArray(model.reasoning.efforts) ? model.reasoning.efforts : [];
  const out = [];
  for (const e of raw) {
    let v = '';
    if (typeof e === 'string') v = e;
    else if (e && typeof e === 'object') v = String(e.id || e.value || e.effort || e.level || '');
    v = v.trim();
    if (v && !out.includes(v)) out.push(v);
  }
  return out;
}

function offEffort(model) {
  const found = modelEfforts(model).filter((e) => e.toLowerCase() === 'off');
  return found.length ? found[0] : '';
}

function levelEfforts(model) {
  const off = offEffort(model);
  return modelEfforts(model).filter((e) => e !== off);
}

function resolvedEffort(model, effort) {
  const arr = modelEfforts(model);
  if (!arr.length) return '';
  if (effort && arr.includes(effort)) return effort;
  const def = model && model.reasoning && model.reasoning.defaultEffort;
  if (def && arr.includes(def)) return def;
  const levels = levelEfforts(model);
  return levels.length ? levels[levels.length - 1] : arr[0];
}

function ThinkingControls({ t, model, effort, onChange, disabled }) {
  const lastLevelRef = useRef('');
  const efforts = modelEfforts(model);
  if (!efforts.length) return null;
  const off = offEffort(model);
  const levels = levelEfforts(model);
  const res = resolvedEffort(model, effort);
  const thinking = !(off && res === off);
  const shownLevel = thinking
    ? res
    : (lastLevelRef.current && levels.includes(lastLevelRef.current)
      ? lastLevelRef.current
      : (levels.length ? levels[levels.length - 1] : ''));
  const toggle = (checked) => {
    if (disabled) return;
    if (checked) {
      const remembered = lastLevelRef.current;
      const fallback = remembered && levels.includes(remembered)
        ? remembered
        : (levels.length ? levels[levels.length - 1] : '');
      onChange(fallback || (res && res !== off ? res : ''));
    } else if (off) {
      if (res && res !== off) lastLevelRef.current = res;
      onChange(off);
    }
  };
  const currentLevel = shownLevel || (levels[0] || '');
  return h('div', { className: 'sp-sandbox-thinking', 'data-thinking-controls': '1', title: t('sandboxThinkingHint') },
    off ? h('label', { className: 'sp-toggle' + (disabled ? ' is-disabled' : '') },
      h('input', {
        type: 'checkbox',
        checked: thinking,
        disabled,
        'data-thinking-toggle': '1',
        onChange: (e) => toggle(e.target.checked),
      }),
      h('span', { className: 'sp-toggle-track', 'aria-hidden': true }),
      h('span', null, t('sandboxThinking')),
    ) : h('span', { className: 'sp-inline-field' }, t('sandboxThinking')),
    thinking && levels.length ? h('label', { className: 'sp-inline-field' },
      h('span', null, t('sandboxThinkingLevel')),
      h('select', {
        className: 'sp-select sp-select-sm',
        'data-effort-select': '1',
        value: currentLevel,
        disabled,
        onChange: (e) => onChange(e.target.value),
      }, levels.map((lv) => h('option', { key: lv, value: lv }, lv))),
    ) : null,
  );
}

function SequenceControls({ t, axis, cfg, onChange, disabled, length, otherEnabled }) {
  const on = Boolean(cfg.enabled) && !disabled;
  return h('div', {
    className: 'sp-seq-box' + (on ? ' is-on' : '') + (disabled ? ' is-disabled' : ''),
    'data-seq-axis': axis,
  },
    h('label', { className: 'sp-seq-check' },
      h('input', {
        type: 'checkbox',
        checked: on,
        disabled,
        'data-seq-toggle': axis,
        onChange: (e) => onChange({ ...cfg, enabled: e.target.checked }),
      }),
      h('span', null, axis === 'x' ? t('seqXTitle') : t('seqYTitle')),
    ),
    on ? h(React.Fragment, null,
      h('label', { className: 'sp-seq-field' },
        h('span', null, t('seqKind')),
        h('select', {
          className: 'sp-select sp-select-sm',
          'data-seq-kind': axis,
          value: cfg.kind === 'geometric' ? 'geometric' : 'arithmetic',
          disabled,
          onChange: (e) => onChange({ ...cfg, kind: e.target.value }),
        },
          h('option', { value: 'arithmetic' }, t('seqArithmetic')),
          h('option', { value: 'geometric' }, t('seqGeometric')),
        ),
      ),
      h('label', { className: 'sp-seq-field' },
        h('span', null, t('seqStart')),
        h('input', {
          className: 'sp-select sp-seq-input',
          'data-seq-start': axis,
          type: 'number',
          step: 'any',
          value: cfg.start,
          disabled,
          onChange: (e) => onChange({ ...cfg, start: e.target.value }),
        }),
      ),
      h('label', { className: 'sp-seq-field' },
        h('span', null, cfg.kind === 'geometric' ? t('seqRatio') : t('seqDiff')),
        h('input', {
          className: 'sp-select sp-seq-input',
          'data-seq-param': axis,
          type: 'number',
          step: 'any',
          value: cfg.param,
          disabled,
          onChange: (e) => onChange({ ...cfg, param: e.target.value }),
        }),
      ),
      h('span', { className: 'sp-muted', 'data-seq-length': axis },
        t('seqLengthHint', { n: length, other: axis === 'x' ? t('seqLenXOther') : t('seqLenYOther') }),
      ),
    ) : (otherEnabled ? h('span', { className: 'sp-muted' }, t('seqExclusive')) : null),
  );
}

function ImageSizeBox({ stats, t }) {
  const sz = stats && stats.imageSize;
  if (!sz || !sz.width || !sz.height) return null;
  const dpi = Number(sz.dpi) || 300;
  const iw = sz.inches && sz.inches.length ? Number(sz.inches[0]) : sz.width / dpi;
  const ih = sz.inches && sz.inches.length ? Number(sz.inches[1]) : sz.height / dpi;
  const mw = sz.mm && sz.mm.length ? Number(sz.mm[0]) : iw * 25.4;
  const mh = sz.mm && sz.mm.length ? Number(sz.mm[1]) : ih * 25.4;
  return h('div', { className: 'sp-size', 'data-image-size': '1' },
    h('b', null, t('imageSize')),
    ' — ',
    t('imageSizeValue', {
      w: sz.width, h: sz.height,
      inW: Number(iw).toFixed(2), inH: Number(ih).toFixed(2),
      mmW: Number(mw).toFixed(1), mmH: Number(mh).toFixed(1),
      dpi,
    }),
  );
}

function clipText(s, max) {
  const text = String(s === undefined || s === null ? '' : s);
  return text.length > max ? text.slice(0, max) + '…' : text;
}

function executionFeedback(exec) {
  if (!exec) return '';
  const sec = ((exec.elapsedMs || 0) / 1000).toFixed(1);
  if (exec.ok) {
    const fig = exec.figure || {};
    return '\n\n[沙箱执行结果] 成功：主图 ' + (fig.name || 'figure.png') + ' 已生成，'
      + (fig.width || '?') + '×' + (fig.height || '?') + ' 像素，用时 ' + sec + ' 秒。'
      + (exec.stdout ? '\nstdout：\n' + clipText(exec.stdout, 1200) : '');
  }
  return '\n\n[沙箱执行结果] 失败：' + (exec.error || '未知错误')
    + (exec.stderr ? '\nstderr 尾部：\n' + String(exec.stderr).slice(-2000) : '')
    + (exec.stdout ? '\nstdout 尾部：\n' + String(exec.stdout).slice(-800) : '')
    + '\n请修复后重新输出完整可执行脚本。';
}

/* ---------------------------- 主页面 ---------------------------- */

function SciPlotPage({ t, remote }) {
  useStyles();
  const [data, setData] = useState(null);
  const [mapping, setMapping] = useState({ xColumn: '', yColumns: [], groupColumn: '' });
  const [mappingTouched, setMappingTouched] = useState(false);
  const [chartType, setChartType] = useState('line');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [env, setEnv] = useState(null);
  const [envChecking, setEnvChecking] = useState(false);
  const [selection, setSelection] = useState(defaultSelection);
  const [seqX, setSeqX] = useState(blankSequence);
  const [seqY, setSeqY] = useState(blankSequence);
  const [tab, setTab] = useState('auto');
  const [dragActive, setDragActive] = useState(false);
  const [models, setModels] = useState([]);
  const [modelsStatus, setModelsStatus] = useState('idle');
  const [modelsError, setModelsError] = useState('');
  const [modelSel, setModelSel] = useState('');
  const [effort, setEffort] = useState('');
  const [chat, setChat] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const fileRef = useRef(null);
  const rootRef = useRef(null);
  const dragDepth = useRef(0);

  const types = useMemo(() => (data ? columnTypesOf(data.columns, data.rows) : []), [data]);
  const selectedModel = useMemo(() => models.find((m) => m.key === modelSel) || null, [models, modelSel]);

  // 默认映射跟随数据变化（用户手动改过映射后不再自动覆盖）
  useEffect(() => {
    if (!data || mappingTouched) return;
    const next = defaultMapping(data.columns, types);
    setMapping((prev) => {
      if (prev.xColumn === next.xColumn && prev.groupColumn === next.groupColumn && sameList(prev.yColumns, next.yColumns)) return prev;
      return next;
    });
  }, [data, types, mappingTouched]);

  const autoSetupRef = useRef(false);
  const checkEnv = useCallback(async (refresh) => {
    setEnvChecking(true);
    try {
      const res = await fetch(ENV_ROUTE + (refresh ? '?refresh=1' : ''), { credentials: 'include', cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (json && json.ok) setEnv(json);
    } catch { /* 忽略环境探测失败，真正绘图时还会给出错误提示 */ }
    finally { setEnvChecking(false); }
  }, []);

  useEffect(() => { checkEnv(false); }, [checkEnv]);

  const startSetup = useCallback(async () => {
    setEnvChecking(true);
    try {
      const res = await fetch(SETUP_ROUTE, { method: 'POST', credentials: 'include', cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (json && json.ok && json.setup) {
        setEnv((prev) => ({ ...(prev || {}), ready: false, setup: json.setup }));
      }
      await checkEnv(false);
    } catch {
      await checkEnv(false);
    } finally { setEnvChecking(false); }
  }, [checkEnv]);

  // 环境缺失时自动准备一次（失败后需用户点击重试）
  useEffect(() => {
    if (!env || env.ready !== false) return;
    const state = env.setup && env.setup.state;
    if (state === 'installing' || state === 'failed' || state === 'done') return;
    if (autoSetupRef.current) return;
    autoSetupRef.current = true;
    startSetup();
  }, [env, startSetup]);

  // 安装进行中轮询进度
  const envSetupState = env && env.setup ? env.setup.state : '';
  useEffect(() => {
    if (envSetupState !== 'installing') return undefined;
    const timer = setInterval(() => { checkEnv(false); }, 1500);
    return () => clearInterval(timer);
  }, [envSetupState, checkEnv]);

  const onPickFile = () => { if (fileRef.current) fileRef.current.click(); };

  const loadModels = useCallback(async () => {
    setModelsStatus('loading');
    setModelsError('');
    try {
      if (!remote || !remote.models || typeof remote.models.catalog !== 'function') {
        throw new Error(t('sandboxModelUnavailable'));
      }
      const result = await remote.models.catalog();
      if (result && result.ok === false) {
        throw new Error((result.error && result.error.message) || t('sandboxModelLoadError'));
      }
      const catalog = result && result.value !== undefined ? result.value : result;
      const groups = catalog && Array.isArray(catalog.groups) ? catalog.groups : [];
      const options = [];
      for (const g of groups) {
        if (!g) continue;
        const groupProvider = g.provider || g.providerId || g.id || '';
        const groupName = g.name || g.label || '';
        const list = Array.isArray(g.models) ? g.models : [];
        for (const m of list) {
          if (!m) continue;
          const provider = String(m.provider || m.providerId || groupProvider || '').trim();
          const modelId = String(m.id || m.model || m.name || '').trim();
          if (!provider || !modelId) continue;
          const disp = String(m.displayName || m.label || m.name || modelId);
          options.push({
            key: provider + '::' + modelId,
            provider,
            model: modelId,
            label: groups.length > 1 && groupName ? groupName + ' · ' + disp : disp,
            reasoning: m.reasoning || null,
          });
        }
      }
      setModels(options);
      setModelsStatus('ready');
      const def = catalog && catalog.default && catalog.default.provider && catalog.default.model
        ? catalog.default.provider + '::' + catalog.default.model
        : '';
      setModelSel((prev) => {
        if (prev && options.some((o) => o.key === prev)) return prev;
        if (def && options.some((o) => o.key === def)) return def;
        return options[0] ? options[0].key : '';
      });
    } catch (err) {
      setModels([]);
      setModelsStatus('error');
      setModelsError(err && err.message ? err.message : String(err));
    }
  }, [remote, t]);

  useEffect(() => { void loadModels(); }, [loadModels]);

  const resetScopedState = useCallback(() => {
    setSelection(defaultSelection());
    setSeqX(blankSequence());
    setSeqY(blankSequence());
    setChat([]);
    setChatInput('');
  }, []);

  const loadFile = useCallback(async (file) => {
    if (!file) return;
    const lower = String(file.name || '').toLowerCase();
    if (!FILE_EXTS.some((ext) => lower.endsWith(ext))) { setError(t('errUnsupported')); return; }
    if (file.size > MAX_FILE_BYTES) { setError(t('errFileTooLarge')); return; }
    setBusy('parse');
    setError('');
    try {
      const buf = await file.arrayBuffer();
      const { res, json } = await postJson(PARSE_ROUTE, { fileName: file.name, fileBase64: arrayBufferToBase64(buf) });
      if (!res.ok || !json || !json.ok) throw new Error((json && json.message) || ('HTTP ' + res.status));
      const columns = json.columns.map((c) => c.name);
      const rows = json.rows.map((r) => r.map((v) => cellText(v)));
      const nextData = { source: 'file', name: file.name, columns, rows, meta: json.meta || {} };
      setData(nextData);
      const nextTypes = columnTypesOf(columns, rows);
      setMapping(defaultMapping(columns, nextTypes));
      setMappingTouched(false);
      setResult(null);
      resetScopedState();
      setError('');
    } catch (err) {
      setError(err && err.message ? err.message : String(err));
    } finally {
      setBusy('');
    }
  }, [t, resetScopedState]);

  const onFilePicked = useCallback(async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    await loadFile(file);
  }, [loadFile]);

  const onNewTable = useCallback(() => {
    const table = makeEmptyTable();
    setData(table);
    const nextTypes = columnTypesOf(table.columns, table.rows);
    setMapping(defaultMapping(table.columns, nextTypes));
    setMappingTouched(false);
    setResult(null);
    resetScopedState();
    setError('');
  }, [resetScopedState]);

  const onCell = useCallback((r, c, value) => {
    setData((prev) => {
      if (!prev || prev.source !== 'table') return prev;
      const rows = prev.rows.slice();
      const row = rows[r].slice();
      row[c] = value;
      rows[r] = row;
      return { ...prev, rows };
    });
  }, []);

  const onRename = useCallback((index, nextName) => {
    setData((prev) => {
      if (!prev) return prev;
      const columns = prev.columns.slice();
      columns[index] = nextName;
      return { ...prev, columns };
    });
    setMapping((m) => {
      // 列名可能重复或为空：只在旧名字唯一时迁移映射
      const current = data && data.columns ? data.columns : [];
      const oldName = current[index];
      if (!oldName || current.filter((n) => n === oldName).length !== 1) return m;
      return {
        xColumn: m.xColumn === oldName ? nextName : m.xColumn,
        groupColumn: m.groupColumn === oldName ? nextName : m.groupColumn,
        yColumns: m.yColumns.map((c) => (c === oldName ? nextName : c)),
      };
    });
  }, [data]);

  const onAddRow = useCallback(() => {
    setData((prev) => {
      if (!prev) return prev;
      return { ...prev, rows: prev.rows.concat([prev.columns.map(() => '')]) };
    });
  }, []);

  const onAddCol = useCallback(() => {
    setData((prev) => {
      if (!prev) return prev;
      let n = prev.columns.length + 1;
      let name = '列' + n;
      while (prev.columns.includes(name)) { n++; name = '列' + n; }
      return {
        ...prev,
        columns: prev.columns.concat([name]),
        rows: prev.rows.map((r) => r.concat([''])),
      };
    });
  }, []);

  const setChart = useCallback((id) => { setChartType(id); }, []);

  const toggleY = useCallback((col) => {
    setMappingTouched(true);
    setMapping((m) => {
      const has = m.yColumns.includes(col);
      return { ...m, yColumns: has ? m.yColumns.filter((c) => c !== col) : m.yColumns.concat([col]) };
    });
  }, []);

  // 切到不支持该生成数列的图型/方向时自动关闭，保持界面与提交内容一致
  useEffect(() => {
    const rowsMode = selection.orientation === 'rows';
    const allowX = SEQ_X_CHARTS.includes(chartType);
    const allowY = chartType !== 'heatmap' && !(rowsMode && (chartType === 'box' || chartType === 'violin'));
    setSeqX((s) => (s.enabled && !allowX ? { ...s, enabled: false } : s));
    setSeqY((s) => (s.enabled && !allowY ? { ...s, enabled: false } : s));
  }, [chartType, selection.orientation]);

  const onRender = useCallback(async () => {
    if (!data || busy) return;
    const hasAny = data.rows.some((r) => r.some((c) => cellText(c).trim() !== ''));
    if (!hasAny) { setError(t('errEmptyTable')); return; }
    const selEff = effectiveSelection(selection, data.rows.length, data.columns.length);
    const rowsMode = selEff.orientation === 'rows';
    const scoped = [];
    for (let i = selEff.colStart - 1; i < selEff.colEnd; i++) scoped.push({ name: data.columns[i], type: types[i] });
    const scopedCols = scoped.map((s) => s.name);
    const allowSeqX = SEQ_X_CHARTS.includes(chartType);
    const allowSeqY = chartType !== 'heatmap' && !(rowsMode && (chartType === 'box' || chartType === 'violin'));
    const useSeqX = allowSeqX && seqX.enabled;
    const useSeqY = allowSeqY && seqY.enabled;
    const sequence = { x: null, y: null };
    try {
      if (useSeqX && useSeqY) throw new Error(t('errSeqBoth'));
      if (useSeqX) sequence.x = makeSequencePayload(seqX, t);
      if (useSeqY) sequence.y = makeSequencePayload(seqY, t);
    } catch (err) {
      setError(err && err.message ? err.message : String(err));
      return;
    }
    const chart = CHART_MAP[chartType];
    let xColumn = null;
    let yColumns = [];
    if (chartType === 'heatmap') {
      yColumns = [];
    } else if (rowsMode) {
      // 按行模式：xColumn / yColumns 由 Worker 根据选中的行与列推导
      xColumn = null;
      yColumns = [];
    } else {
      if (useSeqY) {
        yColumns = [];
      } else {
        yColumns = [...new Set(mapping.yColumns.filter((c) => scopedCols.includes(c)))];
        if (!yColumns.length) { setError(t('errPickY')); return; }
      }
      if (chartType === 'hist') {
        xColumn = null;
      } else if (chartType === 'box' || chartType === 'violin') {
        const gi = scoped.findIndex((s) => s.name === mapping.groupColumn);
        xColumn = gi >= 0 && scoped[gi].type !== 'number' ? mapping.groupColumn : null;
      } else if (useSeqX) {
        xColumn = null;
      } else {
        const xv = scopedCols.includes(mapping.xColumn) ? mapping.xColumn : (scopedCols[0] || null);
        if (!xv) { setError(t('errPickX')); return; }
        xColumn = xv;
      }
    }
    setBusy('render');
    setError('');
    try {
      const { res, json } = await postJson(RENDER_ROUTE, {
        chartType,
        columns: data.columns,
        rows: data.rows,
        xColumn,
        yColumns,
        selection: selectionPayload(selection, data.rows.length, data.columns.length),
        sequence,
      });
      if (!res.ok || !json || !json.ok) throw new Error((json && json.message) || ('HTTP ' + res.status));
      setResult({ ...json, label: chart ? chart.label : chartType, key: Date.now() });
    } catch (err) {
      setError(err && err.message ? err.message : String(err));
    } finally {
      setBusy('');
    }
  }, [data, busy, chartType, mapping, types, selection, seqX, seqY, t]);

  const sendSandbox = useCallback(async () => {
    const text = chatInput.trim();
    if (!data || busy || !text) return;
    if (!selectedModel) { setError(t('sandboxNeedModel')); return; }
    if (env && env.ready === false) { setError(t('sandboxNeedEnv')); return; }
    const userMsg = { role: 'user', content: text };
    const visible = chat.concat([userMsg]);
    const apiMessages = visible.map((m) => ({
      role: m.role,
      content: m.role === 'assistant' && m.executed ? m.content + executionFeedback(m.executed) : m.content,
    }));
    setChat(visible);
    setChatInput('');
    setBusy('sandbox');
    setError('');
    try {
      const { res, json } = await postJson(SANDBOX_ROUTE, {
        provider: selectedModel.provider,
        model: selectedModel.model,
        reasoningEffort: effort || undefined,
        messages: apiMessages,
        columns: data.columns,
        rows: data.rows,
        selection: selectionPayload(selection, data.rows.length, data.columns.length),
      });
      if (!res.ok || !json || !json.ok) throw new Error((json && json.message) || ('HTTP ' + res.status));
      setChat((prev) => prev.concat([{
        role: 'assistant',
        content: typeof json.reply === 'string' ? json.reply : '',
        executed: json.executed || null,
        hasCode: json.hasCode !== false,
        key: 'a' + Date.now(),
      }]));
    } catch (err) {
      // 请求失败：撤回本次用户消息并还原输入框，方便直接重试
      setChat(chat);
      setChatInput(text);
      setError(err && err.message ? err.message : String(err));
    } finally {
      setBusy('');
    }
  }, [data, busy, chatInput, chat, selectedModel, env, effort, selection, t]);

  /* ---------- 拖拽导入 ---------- */
  const hasFileDrag = (e) => {
    const dt = e && e.dataTransfer;
    if (!dt) return false;
    const list = dt.types;
    if (list) {
      for (let i = 0; i < list.length; i++) {
        if (String(list[i]).toLowerCase() === 'files') return true;
      }
    }
    if (dt.items) {
      for (let i = 0; i < dt.items.length; i++) {
        if (dt.items[i] && dt.items[i].kind === 'file') return true;
      }
    }
    return false;
  };
  const onDragEnter = (e) => {
    if (!hasFileDrag(e)) return;
    e.preventDefault();
    dragDepth.current += 1;
    setDragActive(true);
  };
  const onDragOver = (e) => {
    if (!hasFileDrag(e)) return;
    e.preventDefault();
    if (e.dataTransfer) {
      try { e.dataTransfer.dropEffect = busy ? 'none' : 'copy'; } catch { /* ignore */ }
    }
  };
  const onDragLeave = (e) => {
    if (!dragActive && dragDepth.current === 0) return;
    const root = rootRef.current;
    if (root && e.relatedTarget && typeof root.contains === 'function' && root.contains(e.relatedTarget)) return;
    dragDepth.current = 0;
    setDragActive(false);
  };
  const onDrop = (e) => {
    if (!hasFileDrag(e)) return;
    e.preventDefault();
    dragDepth.current = 0;
    setDragActive(false);
    if (busy) { setError(t('dropBusy')); return; }
    const files = e.dataTransfer && e.dataTransfer.files;
    const file = files && files[0];
    if (!file) return;
    void loadFile(file);
  };

  /* ---------- 选区派生 & 映射区域 ---------- */
  const selEff = data ? effectiveSelection(selection, data.rows.length, data.columns.length) : null;
  const scoped = [];
  if (data && selEff) {
    for (let i = selEff.colStart - 1; i < selEff.colEnd; i++) scoped.push({ name: data.columns[i], type: types[i] });
  }
  const scopedCols = scoped.map((s) => s.name);
  const numericCols = scoped.filter((s) => s.type === 'number').map((s) => s.name);
  const rowCountSel = selEff ? selEff.rowEnd - selEff.rowStart + 1 : 0;
  const colCountSel = selEff ? selEff.colEnd - selEff.colStart + 1 : 0;
  const rowsModePoints = Math.max(0, colCountSel - (scoped.length && scoped[0].type !== 'number' ? 1 : 0));
  const seqLength = selEff && selEff.orientation === 'rows' ? rowsModePoints : rowCountSel;
  const allowSeqX = SEQ_X_CHARTS.includes(chartType);
  const allowSeqY = chartType !== 'heatmap' && !(selEff && selEff.orientation === 'rows' && (chartType === 'box' || chartType === 'violin'));

  const selectionUi = data && selEff ? h('section', { className: 'sp-card sp-selection-card' },
    h('div', { className: 'sp-card-head' },
      h('div', { className: 'sp-card-title' }, t('selectionTitle')),
      h('div', { className: 'sp-card-meta', 'data-selection-summary': '1' },
        t('selectionSummary', {
          r1: selEff.rowStart, r2: selEff.rowEnd, rs: rowCountSel, rc: data.rows.length,
          c1: selEff.colStart, c2: selEff.colEnd, cs: colCountSel, cc: data.columns.length,
        })),
    ),
    h('div', { className: 'sp-selection-row' },
      h('label', { className: 'sp-inline-field' },
        h('span', null, t('orientation')),
        h('select', {
          className: 'sp-select sp-select-sm',
          'data-selection-orientation': '1',
          value: selEff.orientation,
          onChange: (e) => setSelection((s) => ({ ...s, orientation: e.target.value })),
        },
          h('option', { value: 'columns' }, t('orientColumns')),
          h('option', { value: 'rows' }, t('orientRows')),
        ),
      ),
      h('div', { className: 'sp-inline-field' },
        h('span', null, t('rowRange')),
        h('input', {
          className: 'sp-select sp-num-input', 'data-range': 'row-start', type: 'number', min: 1, max: data.rows.length,
          placeholder: String(selEff.rowStart), value: selection.rowStart,
          'aria-label': t('rowRange') + ' start',
          onChange: (e) => setSelection((s) => ({ ...s, rowStart: e.target.value })),
        }),
        h('span', { className: 'sp-range-sep' }, t('rangeTo')),
        h('input', {
          className: 'sp-select sp-num-input', 'data-range': 'row-end', type: 'number', min: 1, max: data.rows.length,
          placeholder: String(selEff.rowEnd), value: selection.rowEnd,
          'aria-label': t('rowRange') + ' end',
          onChange: (e) => setSelection((s) => ({ ...s, rowEnd: e.target.value })),
        }),
        h('span', { className: 'sp-muted' }, '/ ' + data.rows.length),
      ),
      h('div', { className: 'sp-inline-field' },
        h('span', null, t('colRange')),
        h('input', {
          className: 'sp-select sp-num-input', 'data-range': 'col-start', type: 'number', min: 1, max: data.columns.length,
          placeholder: String(selEff.colStart), value: selection.colStart,
          'aria-label': t('colRange') + ' start',
          onChange: (e) => setSelection((s) => ({ ...s, colStart: e.target.value })),
        }),
        h('span', { className: 'sp-range-sep' }, t('rangeTo')),
        h('input', {
          className: 'sp-select sp-num-input', 'data-range': 'col-end', type: 'number', min: 1, max: data.columns.length,
          placeholder: String(selEff.colEnd), value: selection.colEnd,
          'aria-label': t('colRange') + ' end',
          onChange: (e) => setSelection((s) => ({ ...s, colEnd: e.target.value })),
        }),
        h('span', { className: 'sp-muted' }, '/ ' + data.columns.length),
      ),
    ),
  ) : null;

  let mappingUi = null;
  if (data && selEff) {
    const yChecked = mapping.yColumns;
    const rowsHint = chartType === 'box' || chartType === 'violin'
      ? t('rowsModeHintBox')
      : chartType === 'hist'
        ? t('rowsModeHintHist')
        : chartType === 'heatmap'
          ? t('rowsModeHintHeatmap')
          : t('rowsModeHintSeries');
    const useSeqX = allowSeqX && seqX.enabled;
    const useSeqY = allowSeqY && seqY.enabled;
    const seqXControl = allowSeqX ? h(SequenceControls, {
      t, axis: 'x', cfg: seqX, disabled: busy !== '',
      length: seqLength, otherEnabled: useSeqY,
      onChange: (next) => {
        setSeqX(next);
        if (next.enabled) setSeqY((s) => (s.enabled ? { ...s, enabled: false } : s));
      },
    }) : null;
    const seqYControl = allowSeqY ? h(SequenceControls, {
      t, axis: 'y', cfg: seqY, disabled: busy !== '',
      length: seqLength, otherEnabled: useSeqX,
      onChange: (next) => {
        setSeqY(next);
        if (next.enabled) setSeqX((s) => (s.enabled ? { ...s, enabled: false } : s));
      },
    }) : null;
    if (chartType === 'heatmap') {
      mappingUi = h('div', { className: 'sp-mapping' },
        h('div', { className: 'sp-muted' }, t('heatmapHint')),
        selEff.orientation === 'rows' ? h('div', { className: 'sp-muted' }, rowsHint) : null,
      );
    } else if (selEff.orientation === 'rows') {
      mappingUi = h('div', { className: 'sp-mapping' },
        h('div', { className: 'sp-muted', 'data-rows-hint': '1' }, rowsHint),
        seqXControl,
        seqYControl,
        numericCols.length === 0 ? h('div', { className: 'sp-muted' }, t('noNumericHint')) : null,
      );
    } else {
      let xField = null;
      if (chartType === 'box' || chartType === 'violin') {
        const groupOpts = scoped.filter((s) => s.type !== 'number').map((s) => s.name);
        const groupVal = groupOpts.includes(mapping.groupColumn) ? mapping.groupColumn : '';
        xField = h('div', { className: 'sp-field' },
          h('span', { className: 'sp-field-label' }, t('groupColumn')),
          h('select', {
            className: 'sp-select',
            value: groupVal,
            onChange: (e) => { setMappingTouched(true); setMapping((m) => ({ ...m, groupColumn: e.target.value })); },
          },
            h('option', { value: '' }, t('groupNone')),
            groupOpts.map((c, i) => h('option', { key: c + '#' + i, value: c }, c)),
          ),
        );
      } else if (chartType !== 'hist') {
        const xVal = scopedCols.includes(mapping.xColumn) ? mapping.xColumn : (scopedCols[0] || '');
        xField = h('div', { className: 'sp-field' },
          h('span', { className: 'sp-field-label' }, t('xColumn')),
          useSeqX
            ? h('span', { className: 'sp-muted' }, t('seqXTitle'))
            : h('select', {
              className: 'sp-select',
              value: xVal,
              onChange: (e) => { setMappingTouched(true); setMapping((m) => ({ ...m, xColumn: e.target.value })); },
            },
              xVal === '' ? h('option', { value: '' }, '—') : null,
              scopedCols.map((c, i) => h('option', { key: c + '#' + i, value: c }, c)),
            ),
        );
      }
      const chips = scoped.map((s, i) => {
        const on = yChecked.includes(s.name);
        const isNum = s.type === 'number';
        return h('label', {
          key: s.name + '#' + i,
          className: 'sp-chip' + (on ? ' is-on' : '') + (isNum ? '' : ' is-text'),
          title: isNum ? t('typeNumber') : t('typeText'),
        },
          h('input', { type: 'checkbox', checked: on, onChange: () => toggleY(s.name) }),
          h('span', null, s.name),
        );
      });
      mappingUi = h('div', { className: 'sp-mapping' },
        xField,
        h('div', { className: 'sp-field' },
          h('span', { className: 'sp-field-label' }, t('yColumns')),
          useSeqY
            ? h('span', { className: 'sp-muted', 'data-seq-y-note': '1' }, t('seqYReplaces'))
            : h('div', { className: 'sp-chips' }, chips.length ? chips : h('span', { className: 'sp-muted' }, '—')),
        ),
        chartType === 'hist' && !useSeqY ? h('div', { className: 'sp-muted' }, t('histYHint')) : null,
        numericCols.length === 0 ? h('div', { className: 'sp-muted' }, t('noNumericHint')) : null,
        seqXControl,
        seqYControl,
        (useSeqX || useSeqY) && allowSeqX && allowSeqY ? h('div', { className: 'sp-muted' }, t('seqExclusive')) : null,
      );
    }
  }

  const renderExecution = (exec) => {
    if (!exec) return null;
    const sec = ((exec.elapsedMs || 0) / 1000).toFixed(1);
    if (!exec.ok) {
      return h('div', { className: 'sp-exec is-fail', 'data-exec-status': 'fail' },
        h('div', { className: 'sp-exec-head' }, t('sandboxExecFail'), h('span', { className: 'sp-muted' }, t('sandboxElapsed', { sec }))),
        exec.message || exec.error ? h('div', { className: 'sp-error-text' }, exec.message || exec.error) : null,
        exec.message && exec.error && exec.message !== exec.error ? h('div', { className: 'sp-muted' }, exec.error) : null,
        exec.stderr ? h('details', { className: 'sp-details', open: true },
          h('summary', null, 'stderr'),
          h('pre', { className: 'sp-code' }, clipText(exec.stderr, 4000)),
        ) : null,
        exec.stdout ? h('details', { className: 'sp-details' },
          h('summary', null, t('sandboxStdout')),
          h('pre', { className: 'sp-code' }, clipText(exec.stdout, 2000)),
        ) : null,
        exec.code ? h('details', { className: 'sp-details' },
          h('summary', null, t('sandboxViewCode')),
          h('pre', { className: 'sp-code' }, exec.code),
        ) : null,
      );
    }
    const fig = exec.figure || null;
    const base = fig && fig.name ? String(fig.name).replace(/\.[^.]+$/, '') : 'figure';
    return h('div', { className: 'sp-exec is-ok', 'data-exec-status': 'ok' },
      h('div', { className: 'sp-exec-head' }, t('sandboxExecOk'), h('span', { className: 'sp-muted' }, t('sandboxElapsed', { sec }))),
      fig && fig.png ? h('div', { className: 'sp-figure' }, h('img', { src: fig.png, alt: t('sandboxFigureAlt') })) : null,
      fig && fig.width ? h(ImageSizeBox, { t, stats: { imageSize: { width: fig.width, height: fig.height, dpi: fig.dpi || 300 } } }) : null,
      fig ? h('div', { className: 'sp-downloads' },
        fig.png ? h('a', { className: 'sp-btn', href: fig.png, download: '科研图-模型脚本-' + base + '.png' }, t('savePngShort')) : null,
        fig.svg ? h('a', { className: 'sp-btn', href: fig.svg, download: '科研图-模型脚本-' + base + '.svg' }, t('saveSvg')) : null,
        fig.pdf ? h('a', { className: 'sp-btn', href: fig.pdf, download: '科研图-模型脚本-' + base + '.pdf' }, t('savePdf')) : null,
      ) : null,
      exec.stdout ? h('details', { className: 'sp-details' },
        h('summary', null, t('sandboxStdout')),
        h('pre', { className: 'sp-code' }, clipText(exec.stdout, 2000)),
      ) : null,
      exec.code ? h('details', { className: 'sp-details' },
        h('summary', null, t('sandboxViewCode')),
        h('pre', { className: 'sp-code' }, exec.code),
      ) : null,
    );
  };

  /* ---------- 元信息 ---------- */
  let metaBits = '';
  if (data) {
    const m = data.meta || {};
    if (data.source === 'file') {
      const bits = [];
      if (m.kind === 'csv') { bits.push('CSV'); if (m.delimiter) bits.push(m.delimiter); if (m.encoding) bits.push(m.encoding); }
      else if (m.kind === 'excel') { bits.push('Excel'); if (m.sheetName) bits.push('工作表「' + m.sheetName + '」'); }
      metaBits = bits.join(' · ');
    }
  }

  const showEnvWarn = env && env.ready === false;
  const envSetup = env && env.setup ? env.setup : null;
  const envInstalling = Boolean(envSetup && envSetup.state === 'installing');
  const envFailed = Boolean(envSetup && envSetup.state === 'failed');

  const sandboxBusy = busy === 'sandbox';
  const sandboxCard = data ? h('section', { className: 'sp-card', 'data-sandbox': '1' },
    h('div', { className: 'sp-card-head' },
      h('div', { className: 'sp-card-title' },
        h('span', null, t('sandboxTitle')),
        h('span', { className: 'sp-tag' }, t('sandboxBadge')),
      ),
      h('div', { className: 'sp-card-meta' },
        t('sandboxDataLine', {
          name: data.source === 'file' ? data.name : t('manualTable'),
          rows: data.rows.length, cols: data.columns.length,
        }),
      ),
    ),
    h('div', { className: 'sp-muted' }, t('sandboxIntro')),
    showEnvWarn ? h('div', { className: 'sp-muted' }, t('sandboxNeedEnv')) : null,
    h('div', { className: 'sp-sandbox-toolbar' },
      h('label', { className: 'sp-sandbox-model' },
        h('span', null, t('sandboxChooseModel')),
        h('select', {
          className: 'sp-select sp-select-sm sp-model-select',
          'data-model-select': '1',
          value: selectedModel ? selectedModel.key : '',
          disabled: busy !== '' || modelsStatus === 'loading',
          onChange: (e) => { setModelSel(e.target.value); setEffort(''); },
        },
          models.length === 0
            ? h('option', { value: '' }, modelsStatus === 'loading' ? t('sandboxLoadingModels') : t('sandboxNoModel'))
            : null,
          models.map((m) => h('option', { key: m.key, value: m.key }, m.label)),
        ),
      ),
      h('button', {
        type: 'button',
        className: 'sp-btn',
        'data-models-refresh': '1',
        disabled: busy !== '' || modelsStatus === 'loading',
        onClick: () => { void loadModels(); },
      }, modelsStatus === 'loading' ? t('sandboxLoadingModels') : t('sandboxRefreshModels')),
      selectedModel ? h(ThinkingControls, { t, model: selectedModel, effort, onChange: setEffort, disabled: busy !== '' }) : null,
    ),
    modelsStatus === 'error' && modelsError ? h('div', { className: 'sp-error', role: 'alert' },
      h('span', { className: 'sp-error-text' }, t('sandboxModelLoadError') + '：' + modelsError),
    ) : null,
    modelsStatus === 'ready' && models.length === 0 ? h('div', { className: 'sp-muted' }, t('sandboxNoModels')) : null,
    h('div', { className: 'sp-card-title', style: { fontSize: 13 } }, t('sandboxChatTitle')),
    h('div', { className: 'sp-chat', 'data-chat': '1' },
      chat.length ? chat.map((m, idx) => m.role === 'user'
        ? h('div', { key: m.key || ('u' + idx), className: 'sp-msg sp-msg-user', 'data-msg-role': 'user' },
          h('div', { className: 'sp-msg-role' }, t('sandboxYou')),
          h('div', { className: 'sp-msg-text' }, m.content),
        )
        : h('div', { key: m.key || ('a' + idx), className: 'sp-msg sp-msg-assistant', 'data-msg-role': 'assistant' },
          h('div', { className: 'sp-msg-role' }, t('sandboxAssistant')),
          m.content ? h('div', { className: 'sp-msg-text' }, m.content) : null,
          m.hasCode === false && !m.executed ? h('div', { className: 'sp-muted' }, t('sandboxNoCode')) : null,
          renderExecution(m.executed),
        )
      ) : h('div', { className: 'sp-chat-empty' }, t('sandboxChatEmpty')),
    ),
    h('textarea', {
      className: 'sp-chat-input',
      'data-chat-input': '1',
      placeholder: t('sandboxInputPlaceholder'),
      value: chatInput,
      disabled: sandboxBusy,
      onChange: (e) => setChatInput(e.target.value),
      onKeyDown: (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); void sendSandbox(); }
      },
    }),
    h('div', { className: 'sp-chat-foot' },
      h('span', { className: 'sp-muted' }, sandboxBusy ? t('sandboxSending') : 'Ctrl/⌘ + Enter'),
      h('div', { className: 'sp-chat-actions' },
        h('button', {
          type: 'button', className: 'sp-btn',
          disabled: sandboxBusy || chat.length === 0,
          onClick: () => { setChat([]); setChatInput(''); },
        }, t('sandboxClear')),
        h('button', {
          type: 'button', className: 'sp-btn sp-btn-primary', 'data-sandbox-send': '1',
          disabled: busy !== '' || chatInput.trim() === '',
          onClick: () => { void sendSandbox(); },
        }, sandboxBusy ? t('sandboxSending') : t('sandboxSend')),
        sandboxBusy ? h('span', { className: 'sp-spinner', 'aria-hidden': true }) : null,
      ),
    ),
  ) : null;

  return h('div', {
    className: 'sp-root',
    ref: rootRef,
    onDragEnter,
    onDragOver,
    onDragLeave,
    onDrop,
  },
    h('div', { className: 'sp-toolbar' },
      h('div', { className: 'sp-brand' },
        h('span', { className: 'sp-brand-title' }, t('title')),
        h('span', { className: 'sp-brand-sub' }, t('subtitle')),
      ),
      h('div', { className: 'sp-actions' },
        h('button', { className: 'sp-btn sp-btn-primary', onClick: onPickFile, disabled: busy !== '' }, busy === 'parse' ? t('parsing') : t('importFile')),
        h('button', { className: 'sp-btn', onClick: onNewTable, disabled: busy !== '' }, t('newTable')),
      ),
      h('input', { ref: fileRef, type: 'file', accept: FILE_ACCEPT, style: { display: 'none' }, onChange: onFilePicked }),
    ),
    h('div', { className: 'sp-scroll' },
      showEnvWarn ? h('div', { className: 'sp-warnbox', role: 'status' },
        h('div', { className: 'sp-warnbox-head' },
          h('span', null, envInstalling ? t('envInstalling') : (envFailed ? t('envFailed') : t('envMissing'))),
          h('div', { className: 'sp-warnbox-actions' },
            envInstalling ? h('span', { className: 'sp-spinner', 'aria-hidden': true }) : null,
            !envInstalling ? h('button', { className: 'sp-btn sp-btn-primary', onClick: startSetup, disabled: envChecking }, envFailed ? t('envRetry') : t('envInstallBtn')) : null,
            h('button', { className: 'sp-btn', onClick: () => checkEnv(true), disabled: envChecking || envInstalling }, t('envRefresh')),
          ),
        ),
        envInstalling ? h('div', { className: 'sp-muted' }, envSetup.message || t('envInstallNote')) : null,
        envFailed && envSetup.error ? h('div', { className: 'sp-error-text' }, envSetup.error) : null,
        envFailed && envSetup.attempts && envSetup.attempts.length ? h('ul', { className: 'sp-setup-list' },
          envSetup.attempts.map((a, i) => h('li', { key: i }, a.source + (a.ok ? '：成功' : '：失败' + (a.detail ? '（' + a.detail + '）' : '')))),
        ) : null,
        envInstalling ? h('div', { className: 'sp-muted' }, t('envInstallNote')) : h(React.Fragment, null,
          h('div', { className: 'sp-muted' }, t('envHintLine1')),
          h('pre', { className: 'sp-pre' }, env.hint || ''),
        ),
      ) : null,
      error ? h('div', { className: 'sp-error', role: 'alert' },
        h('span', { className: 'sp-error-text' }, error),
        h('button', { className: 'sp-x', onClick: () => setError(''), 'aria-label': t('dismiss') }, '×'),
      ) : null,
      !data ? h('div', { className: 'sp-empty' },
        h('svg', { width: 44, height: 44, viewBox: '0 0 36 36', 'aria-hidden': true },
          h('rect', { x: 3, y: 3, width: 30, height: 30, rx: 7, fill: '#1D4E89', opacity: 0.9 }),
          h('path', { d: 'M9 9v18h18', fill: 'none', stroke: '#EAF2FB', strokeWidth: 2, strokeLinecap: 'round' }),
          h('path', { d: 'M11.5 22.5c2.2-6.4 4.4-9.6 6.8-9.6 2.2 0 3.2 3.2 5.2 3.2 1.4 0 2.4-1.2 3.5-3.6', fill: 'none', stroke: '#7FD1FF', strokeWidth: 1.8, strokeLinecap: 'round' }),
          h('circle', { cx: 14, cy: 19, r: 1.5, fill: '#FFD166' }),
          h('circle', { cx: 19.5, cy: 11, r: 1.5, fill: '#FFD166' }),
          h('circle', { cx: 25, cy: 14.5, r: 1.5, fill: '#FFD166' }),
        ),
        h('div', { className: 'sp-empty-title' }, t('noData')),
        h('div', { className: 'sp-empty-hint' }, t('noDataHint')),
        h('div', { className: 'sp-footer-hint' }, t('fileHint')),
      ) : h(React.Fragment, null,
        h('section', { className: 'sp-card' },
          h('div', { className: 'sp-card-head' },
            h('div', { className: 'sp-card-title' },
              h('span', null, t('dataSource')),
              h('span', { className: 'sp-tag', title: data.name }, data.source === 'file' ? data.name : t('manualTable')),
            ),
            h('div', { className: 'sp-card-meta' },
              t('rowsCols', { rows: data.rows.length, cols: data.columns.length }) + (metaBits ? ' · ' + metaBits : ''),
            ),
          ),
          data.source === 'table'
            ? h(EditableTable, { data, types, t, onCell, onRename })
            : h(ReadOnlyTable, { data, t }),
          data.source === 'table' ? h('div', { className: 'sp-table-actions' },
            h('button', { className: 'sp-btn', onClick: onAddRow }, t('addRow')),
            h('button', { className: 'sp-btn', onClick: onAddCol }, t('addCol')),
          ) : h('div', { className: 'sp-muted' }, t('fileHint')),
        ),
        selectionUi,
        h('div', { className: 'sp-tabs', role: 'tablist' },
          h('button', {
            type: 'button', role: 'tab', className: 'sp-tab' + (tab === 'auto' ? ' is-active' : ''),
            'aria-selected': tab === 'auto', 'data-tab': 'auto', onClick: () => setTab('auto'),
          }, t('tabAuto')),
          h('button', {
            type: 'button', role: 'tab', className: 'sp-tab' + (tab === 'sandbox' ? ' is-active' : ''),
            'aria-selected': tab === 'sandbox', 'data-tab': 'sandbox', onClick: () => setTab('sandbox'),
          }, t('tabSandbox')),
        ),
        tab === 'auto' ? h(React.Fragment, null,
          h('section', { className: 'sp-card' },
            h('div', { className: 'sp-card-title' }, t('chooseChart')),
            h('div', { className: 'sp-chart-grid' },
              CHART_TYPES.map((c) => h('button', {
                key: c.id,
                type: 'button',
                className: 'sp-chart-tile' + (chartType === c.id ? ' is-active' : ''),
                'aria-pressed': chartType === c.id,
                onClick: () => setChart(c.id),
              }, t('chart' + c.id[0].toUpperCase() + c.id.slice(1)))),
            ),
            h('div', { className: 'sp-chart-desc' }, t('desc' + chartType[0].toUpperCase() + chartType.slice(1))),
            h('div', { className: 'sp-card-title', style: { fontSize: 13 } }, t('mapping')),
            mappingUi,
            h('div', { className: 'sp-run-row' },
              h('button', { className: 'sp-btn sp-btn-primary sp-btn-run', onClick: onRender, disabled: busy !== '' },
                busy === 'render' ? t('plotting') : t('plot')),
              busy === 'render' ? h('span', { className: 'sp-spinner', 'aria-hidden': true }) : null,
            ),
          ),
          result ? h('section', { className: 'sp-card', key: result.key },
            h('div', { className: 'sp-result-head' },
              h('div', { className: 'sp-card-title' }, t('resultTitle')),
              h('div', { className: 'sp-card-meta' },
                t('resultMeta', {
                  type: result.label,
                  rows: result.stats && result.stats.rows !== undefined ? result.stats.rows : data.rows.length,
                  series: result.stats && result.stats.series !== undefined ? result.stats.series : 0,
                  seriesLabel: chartType === 'heatmap' ? t('seriesNameHeatmap') : t('seriesName'),
                  sec: ((result.elapsedMs || 0) / 1000).toFixed(1),
                }),
              ),
            ),
            h('div', { className: 'sp-figure' },
              h('img', { src: result.files.png, alt: result.label || t('resultTitle') }),
            ),
            h(ImageSizeBox, { t, stats: result.stats }),
            result.warnings && result.warnings.length ? h('div', null,
              h('div', { className: 'sp-notes', style: { fontWeight: 600 } }, t('warningsTitle')),
              h('ul', { className: 'sp-warns' }, result.warnings.map((w, i) => h('li', { key: i }, w))),
            ) : null,
            result.notes && result.notes.length ? h('div', { className: 'sp-notes' }, result.notes.join('；')) : null,
            h('div', { className: 'sp-downloads' },
              h('a', { className: 'sp-btn', href: result.files.png, download: '科研图-' + result.label + '.png' }, t('savePng')),
              h('a', { className: 'sp-btn', href: result.files.svg, download: '科研图-' + result.label + '.svg' }, t('saveSvg')),
              h('a', { className: 'sp-btn', href: result.files.pdf, download: '科研图-' + result.label + '.pdf' }, t('savePdf')),
            ),
            h('div', { className: 'sp-imgnote' }, 'PNG 300 dpi · SVG 矢量 · PDF 矢量'),
          ) : null,
        ) : sandboxCard,
      ),
    ),
    dragActive ? h('div', {
      className: 'sp-drop' + (busy ? ' is-busy' : ''),
      'data-drop-overlay': '1',
      'aria-hidden': true,
    },
      h('div', { className: 'sp-drop-title' }, busy ? t('dropBusy') : t('dropHint')),
      busy ? null : h('div', { className: 'sp-drop-sub' }, t('dropSub')),
    ) : null,
  );
}

export const inject = ['slots', 'locale', 'layout', 'remote', 'remote.models'];

export function apply(ctx) {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'sci-plot: dictionaries');
  const bind = ctx.locale.bind(NS);
  ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    locale: NS,
    inject: () => ({ remote: ctx.remote }),
  }, function MainPanel(props) {
    const tFn = (key, vars) => {
      let raw;
      try {
        raw = typeof bind === 'function' ? bind(key) : tr(zh, key);
      } catch {
        raw = tr(zh, key);
      }
      if (raw === undefined || raw === null) raw = tr(zh, key);
      let s = String(raw);
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.split('{' + k + '}').join(String(v));
      return s;
    };
    return h(SciPlotPage, { t: tFn, remote: (props && props.remote) || ctx.remote });
  })), 'sci-plot: main panel');
  ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 27,
    label: () => (typeof bind === 'function' ? bind('panel') : zh.panel),
    locale: NS,
  }, PanelIcon)), 'sci-plot: sidebar entry');
}