import React from 'react';

const { useCallback, useEffect, useMemo, useRef, useState } = React;
const h = React.createElement;

const PANEL_ID = 'sci-plot';
const NS = 'sciPlot';
const ENV_ROUTE = 'api/sci-plot/env';
const SETUP_ROUTE = 'api/sci-plot/setup';
const CLEANUP_ROUTE = 'api/sci-plot/cleanup';
const PARSE_ROUTE = 'api/sci-plot/parse';
const RENDER_ROUTE = 'api/sci-plot/render';
const COMPOSE_ROUTE = 'api/sci-plot/compose';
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

const TITLE_POS_OPTIONS = [
  ['center', 'titlePosCenter'],
  ['left', 'titlePosLeft'],
  ['right', 'titlePosRight'],
];
const LEGEND_POS_OPTIONS = [
  ['auto', 'legendAuto'],
  ['none', 'legendNone'],
  ['upper right', 'legendUpperRight'],
  ['upper left', 'legendUpperLeft'],
  ['lower right', 'legendLowerRight'],
  ['lower left', 'legendLowerLeft'],
  ['center right', 'legendCenterRight'],
  ['center left', 'legendCenterLeft'],
  ['upper center', 'legendUpperCenter'],
  ['lower center', 'legendLowerCenter'],
  ['center', 'legendCenter'],
];
const MARKER_OPTIONS = [
  ['auto', 'markerAuto'],
  ['none', 'markerNone'],
  ['o', 'markerO'],
  ['s', 'markerS'],
  ['^', 'markerCaret'],
  ['D', 'markerDiamond'],
  ['v', 'markerV'],
  ['*', 'markerStar'],
  ['P', 'markerPlus'],
  ['X', 'markerX'],
  ['h', 'markerHex'],
  ['p', 'markerPent'],
];
const SERIES_PALETTE = [
  '#0072B2', '#E69F00', '#009E73', '#CC79A7', '#D55E00',
  '#56B4E9', '#8C564B', '#7F7F7F', '#BCBD22', '#17BECF',
];
const SERIES_DEFAULT_MARKERS = ['o', 's', '^', 'D', 'v', 'P', 'X', '*', 'h', 'p'];
const MARKER_GLYPH = {
  o: '●', s: '■', '^': '▲', D: '◆', v: '▼', '*': '★',
  P: '✚', X: '✖', h: '⬢', p: '⬟', none: '—',
};
const LINE_STYLE_OPTIONS = [
  ['', 'lineStyleAuto'],
  ['solid', 'lineStyleSolid'],
  ['dashed', 'lineStyleDashed'],
  ['dotted', 'lineStyleDotted'],
  ['dashdot', 'lineStyleDashdot'],
];
const DASH_ARRAY = { solid: '', dashed: '6 4', dotted: '1.5 4', dashdot: '7 3 1.5 3' };
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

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
  customizeTitle: '标注与样式',
  customTitle: '图名',
  customTitlePlaceholder: '留空则不显示图名',
  customTitlePos: '图名位置',
  titlePosCenter: '顶部居中',
  titlePosLeft: '顶部左对齐',
  titlePosRight: '顶部右对齐',
  customXLabel: '横轴名称',
  customYLabel: '纵轴名称',
  customXPlaceholder: '留空：使用横轴列名',
  customYPlaceholder: '留空：使用默认纵轴名称',
  customLegend: '图例位置',
  legendAuto: '自动（多系列时显示）',
  legendNone: '不显示',
  legendUpperRight: '右上',
  legendUpperLeft: '左上',
  legendLowerRight: '右下',
  legendLowerLeft: '左下',
  legendCenterRight: '右侧居中',
  legendCenterLeft: '左侧居中',
  legendUpperCenter: '上方居中',
  legendLowerCenter: '下方居中',
  legendCenter: '居中',
  customMarker: '数据点 Marker',
  markerAuto: '自动（按系列轮换）',
  markerNone: '无',
  markerO: '圆点 ●',
  markerS: '方块 ■',
  markerCaret: '三角形 ▲',
  markerDiamond: '菱形 ◆',
  markerV: '下三角 ▼',
  markerStar: '星形 ★',
  markerPlus: '十字 ✚',
  markerX: '叉形 ✖',
  markerHex: '六边形 ⬢',
  markerPent: '五边形 ⬟',
  seriesNamesTitle: '逐系列样式',
  seriesNamesHint: '留空则使用原列名；改名后用于图例与系列标注。',
  seriesNamePlaceholder: '显示名称（留空原名：{name}）',
  seriesStyleTitle: '逐系列样式',
  seriesStyleCount: '{total} 个系列 · {custom} 个已自定义',
  seriesStyleHint: '每个系列默认使用自动配色与样式，按需展开单独调整；留空即自动。',
  seriesEdit: '编辑',
  seriesCollapse: '收起',
  seriesExpandAll: '全部展开',
  seriesCollapseAll: '全部收起',
  seriesResetAll: '全部恢复自动',
  seriesReset: '恢复自动',
  seriesCustomTag: '已自定义',
  seriesAuto: '自动',
  seriesAutoColor: '自动配色',
  seriesColor: '颜色',
  seriesLineWidth: '线宽',
  seriesLineStyle: '线型',
  lineStyleAuto: '自动（实线）',
  lineStyleSolid: '实线 ━━━',
  lineStyleDashed: '虚线 ┅┅┅',
  lineStyleDotted: '点线 ·····',
  lineStyleDashdot: '点划线 ━·━·',
  seriesMarker: 'Marker',
  seriesMarkerAuto: '自动（跟随全局）',
  seriesMarkerSize: 'Marker 大小',
  seriesPointSize: '点大小',
  seriesAlpha: '透明度',
  seriesFillAlpha: '填充透明度',
  seriesEdgeColor: '边框颜色',
  seriesEdgeWidth: '边框粗细',
  seriesCopy: '复制样式到',
  seriesCopyAll: '全部其他系列',
  seriesCopyBtn: '复制',
  seriesMore: '更多样式',
  seriesSummaryAuto: '自动',
  seriesBoxNote: '箱线图 / 小提琴图当前支持逐系列配色。',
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
  cleanupTitle: '环境与数据',
  cleanupNote: '插件创建的 Python 虚拟环境、依赖缓存和临时文件保存在：',
  cleanupBtn: '清理运行环境…',
  cleanupConfirm: '确认清理',
  cleanupCancel: '取消',
  cleanupConfirmNote: '将删除该目录中的全部内容，不会影响 DSH 或其他插件。卸载插件前请先清理；清理后如继续绘图会重新安装依赖。',
  cleanupBusy: '正在清理…',
  cleanupDone: '已清理运行环境（释放 {size}）。现在可以卸载插件了。',
  cleanupNothing: '没有需要清理的运行数据。',
  cleanupRunning: '环境正在安装中，请等待安装结束后再清理。',
  cleanupFailed: '清理失败：',
  envProbeLabel: '下载源测速：',
  envProbeFastest: '（最快）',
  envProbeFail: '不可用',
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
  tabCompose: '整图编排',
  composeTitle: '整图画布（多数据源 · 多子图 · 双 Y 轴）',
  composeDataSources: '数据源库',
  composeNoData: '还没有数据源，请先点击顶部「导入 CSV / Excel」或「新建空表格」；可连续导入多个文件。',
  composeRenameHint: '数据源名称（用于图例前缀）',
  composeRemoveDataset: '移除数据源',
  composeLayout: '画布布局与导出',
  composeRows: '网格行数',
  composeCols: '网格列数',
  composeWidth: '画布宽度',
  composeHeight: '画布高度',
  composeUnit: '单位',
  unitIn: '英寸',
  unitCm: '厘米',
  composeAutoPlaceholder: '留空自动',
  composeWspace: '横向间距 (wspace)',
  composeHspace: '纵向间距 (hspace)',
  composeMargins: '四周边距（0–1 相对比例）',
  composeMarginLeft: '左边距',
  composeMarginRight: '右边距',
  composeMarginBottom: '下边距',
  composeMarginTop: '上边距',
  composeDpi: '导出 DPI',
  composeSharedLegend: '整图共享图例',
  composeSharedPos: '共享图例位置',
  composePosBottom: '底部',
  composePosTop: '顶部',
  composePosRight: '右侧',
  composePanelLabels: '显示子图编号 (a)(b)…',
  composePanels: '子图列表',
  composeAddPanel: '＋ 添加子图',
  composeRemovePanel: '删除当前子图',
  composePanelShort: '子图 {n}',
  composePosition: '网格位置（从 0 开始）',
  composeRow: '起始行',
  composeCol: '起始列',
  composeRowSpan: '跨行数',
  composeColSpan: '跨列数',
  composeTitleField: '子图标题',
  composeTitlePos: '标题位置',
  composeXLabel: '横轴名称',
  composeYLabelLeft: '左侧 Y 轴名称',
  composeYLabelRight: '右侧 Y 轴名称',
  composeLegendPos: '子图图例位置',
  composeLayers: '数据图层（同一子图可叠加多个数据源/图型）',
  composeAddLayer: '＋ 添加图层',
  composeRemoveLayer: '移除图层',
  composeLayerShort: '图层 {n}',
  composeDataset: '数据源',
  composeChart: '图型',
  composeAxis: '所属 Y 轴',
  composeAxisLeft: '左轴',
  composeAxisRight: '右轴',
  composeLayerName: '图层备注（仅界面显示）',
  composeSelection: '数据选区',
  composeMapping: '数据映射',
  composeStyle: '系列样式',
  composeSeriesLabel: '显示名',
  composeColor: '颜色',
  composeMarker: 'Marker',
  composeEdgeColor: '边框色',
  composeEdgeWidth: '边框宽度',
  composeNoSeries: '当前没有可设置的系列。',
  composeRender: '生成整图',
  composeRendering: '正在生成整图…',
  composeHint: '提示：多个图层叠在同一子图时，折线/散点/柱状/面积可共用左轴或右轴；箱线/小提琴/直方图/热力图需单独占用子图。',
  composeNoDataset: '请先在上方选择数据源',
  composeErrNeedData: '请先导入至少一个有效数据源。',
  composeErrLayerDataset: '有图层尚未选择数据源，或引用的数据源已被移除。',
  composeErrY: '图层「{name}」至少需要一个数值列（或启用纵轴生成数列）。',
  composeErrSeq: '图层「{name}」的生成数列参数无效：{msg}',
  composeStandaloneConflict: '箱线图/小提琴图/直方图/热力图不能与其他图层叠加，请先移除该子图的其他图层。',
  composeClose: '关闭',
  composeResultMeta: '{panels} 个子图 · {layers} 个图层 · {dpi} dpi · 用时 {sec} 秒',
  selectionMode: '选择方式',
  rowStart: '起始行',
  rowEnd: '结束行',
  colStart: '起始列',
  colEnd: '结束列',
  noNumericCols: '选区内没有数值列',
  styleAuto: '自动',
  lineStyleLabel: '线型',
  styleAlpha: '透明度',
  markerSize: 'Marker 大小',
  lineWidth: '线宽',
  fillAlpha: '填充透明度',
  titleCenter: '居中',
  titleLeft: '左对齐',
  titleRight: '右对齐',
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
  customizeTitle: 'Labels & style',
  customTitle: 'Title',
  customTitlePlaceholder: 'Leave blank for no title',
  customTitlePos: 'Title position',
  titlePosCenter: 'Top center',
  titlePosLeft: 'Top left',
  titlePosRight: 'Top right',
  customXLabel: 'X-axis label',
  customYLabel: 'Y-axis label',
  customXPlaceholder: 'Blank: use the X column name',
  customYPlaceholder: 'Blank: use default Y label',
  customLegend: 'Legend position',
  legendAuto: 'Auto (show for multiple series)',
  legendNone: 'Hide',
  legendUpperRight: 'Upper right',
  legendUpperLeft: 'Upper left',
  legendLowerRight: 'Lower right',
  legendLowerLeft: 'Lower left',
  legendCenterRight: 'Center right',
  legendCenterLeft: 'Center left',
  legendUpperCenter: 'Upper center',
  legendLowerCenter: 'Lower center',
  legendCenter: 'Center',
  customMarker: 'Point marker',
  markerAuto: 'Auto (cycle by series)',
  markerNone: 'None',
  markerO: 'Circle ●',
  markerS: 'Square ■',
  markerCaret: 'Triangle ▲',
  markerDiamond: 'Diamond ◆',
  markerV: 'Down triangle ▼',
  markerStar: 'Star ★',
  markerPlus: 'Plus ✚',
  markerX: 'X ✖',
  markerHex: 'Hexagon ⬢',
  markerPent: 'Pentagon ⬟',
  seriesNamesTitle: 'Per-series style',
  seriesNamesHint: 'Leave blank to keep the original column name; renames are used in legends and series labels.',
  seriesNamePlaceholder: 'Display name (blank: {name})',
  seriesStyleTitle: 'Per-series style',
  seriesStyleCount: '{total} series · {custom} customized',
  seriesStyleHint: 'Each series uses automatic colors/styles by default. Expand one to customize; blank means auto.',
  seriesEdit: 'Edit',
  seriesCollapse: 'Collapse',
  seriesExpandAll: 'Expand all',
  seriesCollapseAll: 'Collapse all',
  seriesResetAll: 'Reset all to auto',
  seriesReset: 'Reset to auto',
  seriesCustomTag: 'customized',
  seriesAuto: 'Auto',
  seriesAutoColor: 'Auto color',
  seriesColor: 'Color',
  seriesLineWidth: 'Line width',
  seriesLineStyle: 'Line style',
  lineStyleAuto: 'Auto (solid)',
  lineStyleSolid: 'Solid ━━━',
  lineStyleDashed: 'Dashed ┅┅┅',
  lineStyleDotted: 'Dotted ·····',
  lineStyleDashdot: 'Dash-dot ━·━·',
  seriesMarker: 'Marker',
  seriesMarkerAuto: 'Auto (follow global)',
  seriesMarkerSize: 'Marker size',
  seriesPointSize: 'Point size',
  seriesAlpha: 'Opacity',
  seriesFillAlpha: 'Fill opacity',
  seriesEdgeColor: 'Edge color',
  seriesEdgeWidth: 'Edge width',
  seriesCopy: 'Copy style to',
  seriesCopyAll: 'All other series',
  seriesCopyBtn: 'Copy',
  seriesMore: 'More style',
  seriesSummaryAuto: 'auto',
  seriesBoxNote: 'Per-series color is supported for box / violin charts.',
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
  cleanupTitle: 'Environment & data',
  cleanupNote: 'The plugin stores its Python virtual environment, dependency caches and temporary files in:',
  cleanupBtn: 'Clean runtime data…',
  cleanupConfirm: 'Confirm cleanup',
  cleanupCancel: 'Cancel',
  cleanupConfirmNote: 'This deletes everything in that folder, without touching DSH or other plugins. Clean before uninstalling; plotting again afterwards will reinstall the dependencies.',
  cleanupBusy: 'Cleaning…',
  cleanupDone: 'Runtime data cleaned ({size} freed). You can now uninstall the plugin.',
  cleanupNothing: 'There is no runtime data to clean.',
  cleanupRunning: 'Environment setup is still running; wait for it to finish before cleaning.',
  cleanupFailed: 'Cleanup failed: ',
  envProbeLabel: 'Source speed test: ',
  envProbeFastest: ' (fastest)',
  envProbeFail: 'unavailable',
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

Object.assign(en, {
  tabCompose: 'Figure composer',
  composeTitle: 'Figure canvas (multi-source · multi-panel · dual Y)',
  composeDataSources: 'Data sources',
  composeNoData: 'No dataset yet. Import CSV / Excel or create an empty table above; multiple files can be appended.',
  composeRenameHint: 'Dataset name (used as legend prefix)',
  composeRemoveDataset: 'Remove dataset',
  composeLayout: 'Canvas layout & export',
  composeRows: 'Grid rows', composeCols: 'Grid columns',
  composeWidth: 'Canvas width', composeHeight: 'Canvas height',
  composeUnit: 'Unit', unitIn: 'inch', unitCm: 'cm',
  composeAutoPlaceholder: 'auto',
  composeWspace: 'Horizontal gap (wspace)', composeHspace: 'Vertical gap (hspace)',
  composeMargins: 'Margins (0–1 fraction)',
  composeMarginLeft: 'Left', composeMarginRight: 'Right', composeMarginBottom: 'Bottom', composeMarginTop: 'Top',
  composeDpi: 'Export DPI',
  composeSharedLegend: 'Shared figure legend', composeSharedPos: 'Shared legend position',
  composePosBottom: 'Bottom', composePosTop: 'Top', composePosRight: 'Right',
  composePanelLabels: 'Show panel labels (a)(b)…',
  composePanels: 'Panels', composeAddPanel: '+ Add panel', composeRemovePanel: 'Remove current panel',
  composePanelShort: 'Panel {n}',
  composePosition: 'Grid position (0-based)',
  composeRow: 'Row', composeCol: 'Column', composeRowSpan: 'Row span', composeColSpan: 'Column span',
  composeTitleField: 'Panel title', composeTitlePos: 'Title position',
  composeXLabel: 'X axis label', composeYLabelLeft: 'Left Y label', composeYLabelRight: 'Right Y label',
  composeLegendPos: 'Panel legend position',
  composeLayers: 'Data layers (overlay multiple datasets / chart types in one panel)',
  composeAddLayer: '+ Add layer', composeRemoveLayer: 'Remove layer',
  composeLayerShort: 'Layer {n}',
  composeDataset: 'Dataset', composeChart: 'Chart type', composeAxis: 'Y axis side',
  composeAxisLeft: 'Left axis', composeAxisRight: 'Right axis',
  composeLayerName: 'Layer note (UI only)',
  composeSelection: 'Data selection', composeMapping: 'Data mapping', composeStyle: 'Series style',
  composeSeriesLabel: 'Display label', composeColor: 'Color', composeMarker: 'Marker', composeEdgeColor: 'Edge color', composeEdgeWidth: 'Edge width',
  composeNoSeries: 'No series available.',
  composeRender: 'Generate figure', composeRendering: 'Generating figure…',
  composeHint: 'Tip: line/scatter/bar/area layers can share a panel on the left or right Y axis; box/violin/hist/heatmap must be a standalone panel.',
  composeNoDataset: 'Select a data source first',
  composeErrNeedData: 'Import at least one valid dataset first.',
  composeErrLayerDataset: 'A layer has no dataset selected or references a removed dataset.',
  composeErrY: 'Layer "{name}" needs at least one numeric column (or a Y sequence).',
  composeErrSeq: 'Layer "{name}" has invalid sequence settings: {msg}',
  composeStandaloneConflict: 'Box/violin/histogram/heatmap cannot be overlaid with other layers; remove the other layers first.',
  composeResultMeta: '{panels} panels · {layers} layers · {dpi} dpi · {sec}s',
  selectionMode: 'Selection mode', rowStart: 'Start row', rowEnd: 'End row', colStart: 'Start col', colEnd: 'End col',
  noNumericCols: 'No numeric column in selection',
  styleAuto: 'Auto', lineStyleLabel: 'Line style', styleAlpha: 'Opacity',
  markerSize: 'Marker size', lineWidth: 'Line width', fillAlpha: 'Fill opacity',
  titleCenter: 'Center', titleLeft: 'Left', titleRight: 'Right',
});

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
  '.sp-domain{margin-left:6px;padding:1px 6px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);font-weight:500;font-size:11.5px}',
  '.sp-custom-grid{display:flex;flex-direction:column;gap:10px;padding:10px 12px;border-radius:10px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2)}',
  '.sp-custom-row{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}',
  '.sp-custom-field{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--dsw-alias-label-secondary)}',
  '.sp-text-input{font:inherit;font-size:12.5px;padding:6px 9px;border-radius:8px;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);min-width:150px;box-sizing:border-box}',
  '.sp-text-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.72}',
  '.sp-series-names{display:flex;flex-direction:column;gap:6px;flex:1;min-width:220px}',
  '.sp-series-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:12.5px}',
  '.sp-series-orig{min-width:110px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary)}',
  '.sp-series-block{display:flex;flex-direction:column;gap:8px;margin-top:4px}',
  '.sp-series-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}',
  '.sp-series-toolbar-title{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:12.5px;font-weight:600}',
  '.sp-series-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
  '.sp-list{display:flex;flex-direction:column;gap:7px}',
  '.sp-series-card{border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}',
  '.sp-series-card.is-open{border-color:rgba(29,78,137,.45)}',
  '.sp-series-head{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;padding:7px 9px}',
  '.sp-series-preview{flex:none;display:inline-flex;align-items:center;justify-content:center}',
  '.sp-series-key{font-size:12.5px;font-weight:600;min-width:72px;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.sp-series-name{min-width:110px;flex:1 1 120px;max-width:210px;padding:4px 7px}',
  '.sp-series-summary{font-size:11.5px;color:var(--dsw-alias-label-secondary);display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;flex:1 1 150px}',
  '.sp-series-dot{display:inline-block;width:9px;height:9px;border-radius:50%;flex:none}',
  '.sp-series-panel{border-top:1px dashed var(--dsw-alias-border-l2);padding:9px;display:flex;flex-direction:column;gap:9px}',
  '.sp-style-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px 12px;align-items:start}',
  '.sp-style-field{display:flex;flex-direction:column;gap:4px;font-size:12px;min-width:0}',
  '.sp-style-label{color:var(--dsw-alias-label-secondary);font-weight:500}',
  '.sp-style-control{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
  '.sp-color-swatches{display:flex;flex-wrap:wrap;gap:4px;align-items:center}',
  '.sp-swatch{width:18px;height:18px;border-radius:50%;border:2px solid transparent;padding:0;cursor:pointer;box-sizing:border-box}',
  '.sp-swatch.is-on{border-color:var(--dsw-alias-label-primary);box-shadow:0 0 0 1px var(--dsw-alias-bg-layer-1) inset}',
  '.sp-color-picker{width:26px;height:24px;padding:0;border:1px solid var(--dsw-alias-border-l3);border-radius:6px;background:transparent;cursor:pointer}',
  '.sp-color-hex{min-width:0;width:82px;font-size:11.5px;padding:4px 6px}',
  '.sp-number-row{display:flex;gap:6px;align-items:center}',
  '.sp-range{flex:1;min-width:60px;max-width:120px;accent-color:#1D4E89;margin:0}',
  '.sp-num-sm{width:66px;min-width:0;padding:4px 6px;font-size:11.5px;text-align:center}',
  '.sp-btn-xs{font-size:11.5px;padding:3px 8px;border-radius:6px}',
  '.sp-series-foot{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;justify-content:space-between;padding-top:7px;border-top:1px solid var(--dsw-alias-border-l2)}',
  '.sp-copy-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px;color:var(--dsw-alias-label-secondary)}',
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
  '.sp-cleanup{margin-top:14px;padding:10px 12px;border-radius:10px;border:1px dashed var(--dsw-alias-border-l1);font-size:12px;line-height:1.7;display:flex;flex-direction:column;gap:6px}',
  '.sp-cleanup-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
  '.sp-cleanup-path{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;word-break:break-all;color:var(--dsw-alias-label-primary)}',
  '.sp-cleanup-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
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
  '.sp-source-bar{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}',
  '.sp-source-chip{display:inline-flex;align-items:center;gap:2px;border:1px solid var(--dsw-alias-border-l3);border-radius:8px;padding:2px 3px;background:var(--dsw-alias-bg-layer-2);max-width:240px}',
  '.sp-source-chip.is-active{border-color:#1D4E89;background:rgba(29,78,137,.12)}',
  '.sp-source-pick{border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer;padding:3px 6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:180px}',
  '.sp-source-x{border:0;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font-size:14px;line-height:1;padding:2px 5px}',
  '.sp-source-x:disabled{opacity:.3;cursor:not-allowed}',
  '.sp-source-rename{display:flex;align-items:center;gap:8px;margin:4px 0 8px;flex-wrap:wrap}',
  '.sp-source-name-input{max-width:280px;font-size:12px;padding:4px 7px}',
  '.sp-composer{display:flex;flex-direction:column;gap:12px}',
  '.sp-composer-empty{display:flex;flex-direction:column;gap:10px;padding:10px 0}',
  '.sp-composer-sources{display:flex;flex-direction:column;gap:6px}',
  '.sp-compose-source{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
  '.sp-compose-grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px 12px;margin:6px 0}',
  '.sp-compose-grid-4{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px 10px;margin:6px 0}',
  '.sp-compose-grid-5{display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:8px 8px;margin:6px 0}',
  '.sp-compact-field{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--dsw-alias-label-secondary);min-width:0}',
  '.sp-compact-field .sp-text-input,.sp-compact-field .sp-select{width:100%;box-sizing:border-box}',
  '.sp-compact-sub{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary);margin:8px 0 2px}',
  '.sp-compose-checks{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;margin-top:8px}',
  '.sp-compose-toolbar{display:flex;gap:6px;flex-wrap:wrap}',
  '.sp-panel-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 10px}',
  '.sp-subtab{border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border-radius:8px;padding:5px 9px;font:inherit;font-size:12px;cursor:pointer}',
  '.sp-subtab.is-active{border-color:#1D4E89;background:rgba(29,78,137,.14);font-weight:600}',
  '.sp-chip-row{display:flex;flex-wrap:wrap;gap:6px;margin:3px 0}',
  '.sp-seq-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px;margin:8px 0}',
  '.sp-compose-series-row{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;padding:8px 10px;margin:6px 0;background:var(--dsw-alias-bg-layer-2);display:flex;flex-direction:column;gap:7px}',
  '.sp-compose-series-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
  '.sp-compose-series-head .sp-text-input{max-width:220px;font-size:12px;padding:4px 7px}',
  '.sp-compose-swatch{width:16px;height:16px;border-radius:4px;border:1px solid rgba(0,0,0,.15);flex:none}',
  '.sp-compose-style-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:7px 9px}',
  '.sp-inline-color{display:flex;align-items:center;gap:4px}',
  '.sp-inline-color input[type=color]{width:30px;height:26px;padding:0;border:1px solid var(--dsw-alias-border-l3);border-radius:5px;background:transparent;cursor:pointer}',
  '.sp-btn-sm{font-size:12px;padding:4px 8px}',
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

function blankCustom() {
  return {
    xLabel: '', yLabel: '', title: '', titlePosition: 'center',
    legendPosition: 'auto', marker: 'auto', series: {},
  };
}

function isNumericText(s) {
  const t = cellText(s).trim();
  if (t === '') return false;
  return NUMBER_RE.test(t);
}

// 与 Worker 的 transform_rows 保持一致的按行系列名推导
function deriveRowLabels(data, selEff, scopedCols) {
  const rows = data.rows.slice(selEff.rowStart - 1, selEff.rowEnd);
  let labelCol = -1;
  if (scopedCols.length) {
    for (const row of rows) {
      const s = cellText(row[selEff.colStart - 1]).trim();
      if (s === '') continue;
      if (!isNumericText(s)) { labelCol = selEff.colStart - 1; break; }
    }
  }
  const used = new Set();
  const labels = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    let base = '';
    if (labelCol >= 0) base = cellText(row[labelCol]).trim();
    if (!base) base = '第' + (selEff.rowStart + i) + '行';
    let name = base;
    let k = 2;
    while (used.has(name)) { name = base + '(' + k + ')'; k++; }
    used.add(name);
    labels.push(name);
  }
  return labels;
}

function uniqueSyntheticName(existing) {
  const set = new Set(existing.map((c) => String(c)));
  let name = '生成数列';
  let k = 2;
  while (set.has(name)) { name = '生成数列_' + k; k++; }
  return name;
}

function seriesKeysFor({ data, selEff, scopedCols, chartType, yColumns, useSeqY }) {
  if (!data || !selEff || chartType === 'heatmap') return [];
  const rowsMode = selEff.orientation === 'rows';
  if (rowsMode) {
    const labels = deriveRowLabels(data, selEff, scopedCols);
    if (useSeqY) {
      if (chartType === 'box' || chartType === 'violin') return [uniqueSyntheticName(['分组', '数值'])];
      if (chartType === 'hist') return [uniqueSyntheticName(labels)];
      const xName = labels.includes('列名') ? '列名_' : '列名';
      return [uniqueSyntheticName([xName].concat(labels))];
    }
    if (chartType === 'box' || chartType === 'violin') return ['数值'];
    return labels;
  }
  if (useSeqY) return [uniqueSyntheticName(scopedCols)];
  return yColumns.filter((c) => scopedCols.includes(c));
}

let composeUid = 0;
function composeId(prefix) {
  composeUid += 1;
  return prefix + Date.now().toString(36) + composeUid;
}

function blankComposeLayer(datasetId, chartType = 'line') {
  return {
    id: composeId('l'),
    datasetId: datasetId || '',
    chartType,
    selection: defaultSelection(),
    seqX: blankSequence(),
    seqY: blankSequence(),
    mapping: { xColumn: '', yColumns: [], groupColumn: '' },
    mappingTouched: false,
    axis: 'left',
    custom: blankCustom(),
    note: '',
  };
}

function blankComposePanel(datasetId, idx = 0, row = 0, col = 0) {
  return {
    id: composeId('p'),
    row, col, rowSpan: 1, colSpan: 1,
    title: '', titlePosition: 'center',
    xLabel: '', yLabelLeft: '', yLabelRight: '',
    legendPosition: 'auto',
    layers: [blankComposeLayer(datasetId)],
    activeLayer: 0,
  };
}

function blankComposeState(datasetId) {
  return {
    layout: {
      rows: 1, cols: 1,
      wspace: '0.28', hspace: '0.32',
      left: '0.10', right: '0.97', bottom: '0.12', top: '0.92',
      width: '', height: '', unit: 'in',
    },
    dpi: '300',
    sharedLegend: false,
    sharedLegendPosition: 'bottom',
    panelLabels: false,
    panels: [blankComposePanel(datasetId, 0, 0, 0)],
    activePanel: 0,
  };
}

function clampPanelToGrid(panel, rows, cols) {
  const row = Math.max(0, Math.min(rows - 1, Number(panel.row) || 0));
  const col = Math.max(0, Math.min(cols - 1, Number(panel.col) || 0));
  const rowSpan = Math.max(1, Math.min(rows - row, Number(panel.rowSpan) || 1));
  const colSpan = Math.max(1, Math.min(cols - col, Number(panel.colSpan) || 1));
  return { ...panel, row, col, rowSpan, colSpan };
}

function layerMappingFor(layer, dataset) {
  if (!dataset) return layer.mapping;
  if (layer.mappingTouched) return layer.mapping;
  const types = columnTypesOf(dataset.columns, dataset.rows);
  return defaultMapping(dataset.columns, types);
}

function composeSeriesKeys(layer, dataset, t) {
  if (!dataset || !layer) return [];
  const types = columnTypesOf(dataset.columns, dataset.rows);
  const selEff = effectiveSelection(layer.selection, dataset.rows.length, dataset.columns.length);
  const scoped = [];
  for (let i = selEff.colStart - 1; i < selEff.colEnd; i++) {
    scoped.push({ name: dataset.columns[i], type: types[i] });
  }
  const scopedCols = scoped.map((s) => s.name);
  const rowsMode = selEff.orientation === 'rows';
  const allowSeqY = layer.chartType !== 'heatmap' && !(rowsMode && (layer.chartType === 'box' || layer.chartType === 'violin'));
  const useSeqY = allowSeqY && layer.seqY && layer.seqY.enabled;
  const mapping = layerMappingFor(layer, dataset);
  const yColumns = useSeqY ? [] : mapping.yColumns.filter((c) => scopedCols.includes(c));
  return seriesKeysFor({ data: dataset, selEff, scopedCols, chartType: layer.chartType, yColumns, useSeqY });
}

function buildComposeLayerPayload(layer, datasets, pi, li, t) {
  const dataset = datasets.find((d) => d.id === layer.datasetId);
  const layerName = layer.note || t('composeLayerShort', { n: li + 1 });
  if (!dataset) throw new Error(t('composeErrLayerDataset'));
  const types = columnTypesOf(dataset.columns, dataset.rows);
  const selEff = effectiveSelection(layer.selection, dataset.rows.length, dataset.columns.length);
  const scopedCols = [];
  const scopedTypes = {};
  for (let i = selEff.colStart - 1; i < selEff.colEnd; i++) {
    scopedCols.push(dataset.columns[i]);
    scopedTypes[dataset.columns[i]] = types[i];
  }
  const rowsMode = selEff.orientation === 'rows';
  const chartType = layer.chartType;
  const allowSeqX = SEQ_X_CHARTS.includes(chartType);
  const allowSeqY = chartType !== 'heatmap' && !(rowsMode && (chartType === 'box' || chartType === 'violin'));
  const useSeqX = allowSeqX && !!(layer.seqX && layer.seqX.enabled);
  const useSeqY = allowSeqY && !!(layer.seqY && layer.seqY.enabled);
  if (useSeqX && useSeqY) throw new Error(t('errSeqBoth'));
  const sequence = { x: null, y: null };
  try {
    if (useSeqX) sequence.x = makeSequencePayload(layer.seqX, t);
    if (useSeqY) sequence.y = makeSequencePayload(layer.seqY, t);
  } catch (err) {
    throw new Error(t('composeErrSeq', { name: layerName, msg: err && err.message ? err.message : String(err) }));
  }
  const mapping = layerMappingFor(layer, dataset);
  let xColumn = null;
  let yColumns = [];
  if (chartType === 'heatmap' || rowsMode) {
    xColumn = null;
    yColumns = [];
  } else {
    if (useSeqY) {
      yColumns = [];
    } else {
      yColumns = [...new Set((mapping.yColumns || []).filter((c) => scopedCols.includes(c)))];
      if (!yColumns.length) throw new Error(t('composeErrY', { name: layerName }));
    }
    if (chartType === 'hist') {
      xColumn = null;
    } else if (chartType === 'box' || chartType === 'violin') {
      xColumn = scopedCols.includes(mapping.groupColumn) && scopedTypes[mapping.groupColumn] !== 'number'
        ? mapping.groupColumn : null;
    } else if (useSeqX) {
      xColumn = null;
    } else {
      xColumn = scopedCols.includes(mapping.xColumn) ? mapping.xColumn : (scopedCols[0] || null);
      if (!xColumn) throw new Error(t('errPickX'));
    }
  }
  const keys = composeSeriesKeys(layer, dataset, t);
  const seriesPayload = {};
  for (const key of keys) {
    const cfg = layer.custom && layer.custom.series && layer.custom.series[key];
    if (cfg && Object.keys(cfg).length) seriesPayload[key] = cfg;
  }
  const customPayload = {
    xLabel: '', yLabel: '',
    title: '', titlePosition: 'center', legendPosition: 'none',
    marker: (chartType === 'line' || chartType === 'scatter') ? (layer.custom.marker || 'auto') : 'auto',
    series: seriesPayload,
  };
  return {
    chartType,
    datasetId: dataset.id,
    datasetName: dataset.name,
    columns: dataset.columns,
    rows: dataset.rows,
    xColumn,
    yColumns,
    orientation: selEff.orientation,
    selection: selectionPayload(layer.selection, dataset.rows.length, dataset.columns.length),
    sequence,
    custom: customPayload,
    axis: (layer.axis === 'right' && ['line', 'scatter', 'bar', 'area'].includes(chartType)) ? 'right' : 'left',
  };
}

function resolveSeriesStyle(custom, index, key) {
  const cfg = (custom.series && custom.series[key]) || {};
  const fallbackColor = SERIES_PALETTE[index % SERIES_PALETTE.length];
  const globalMarker = custom.marker && custom.marker !== 'auto' ? custom.marker : 'auto';
  const rawMarker = cfg.marker || globalMarker;
  const marker = rawMarker === 'auto'
    ? SERIES_DEFAULT_MARKERS[index % SERIES_DEFAULT_MARKERS.length]
    : rawMarker;
  return {
    cfg,
    color: cfg.color || fallbackColor,
    fallbackColor,
    lineStyle: cfg.lineStyle || 'solid',
    lineWidth: cfg.lineWidth != null ? cfg.lineWidth : 1.8,
    marker,
    markerSize: cfg.markerSize != null ? cfg.markerSize : null,
    alpha: cfg.alpha != null ? cfg.alpha : null,
    fillAlpha: cfg.fillAlpha != null ? cfg.fillAlpha : null,
    edgeColor: cfg.edgeColor || '',
    edgeWidth: cfg.edgeWidth != null ? cfg.edgeWidth : null,
  };
}

function StyleNumberInput({ label, value, min, max, step, fallback, onChange, dataAttr }) {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : null;
  const rangeVal = num === null ? fallback : num;
  return h('label', { className: 'sp-style-field' },
    h('span', { className: 'sp-style-label' }, label),
    h('div', { className: 'sp-number-row' },
      h('input', {
        type: 'range', className: 'sp-range', min, max, step, value: rangeVal,
        'aria-label': label,
        onChange: (e) => onChange(Number(e.target.value)),
      }),
      h('input', {
        type: 'number', className: 'sp-text-input sp-num-sm', min, max, step,
        value: num === null ? '' : num, placeholder: String(fallback),
        'data-style': dataAttr, 'aria-label': label,
        onChange: (e) => {
          const s = e.target.value.trim();
          if (s === '') { onChange(null); return; }
          const n = Number(s);
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        },
      }),
    ),
  );
}

function StyleColorField({ t, label, value, fallback, onChange, dataAttr }) {
  const val = typeof value === 'string' ? value.trim() : '';
  const pickerVal = HEX_COLOR_RE.test(val) ? val : (HEX_COLOR_RE.test(fallback) ? fallback : '#0072B2');
  return h('div', { className: 'sp-style-field' },
    h('span', { className: 'sp-style-label' }, label),
    h('div', { className: 'sp-color-swatches' },
      SERIES_PALETTE.map((c) => h('button', {
        key: c, type: 'button',
        className: 'sp-swatch' + (val.toLowerCase() === c.toLowerCase() ? ' is-on' : ''),
        style: { background: c },
        title: c, 'aria-label': c,
        onClick: () => onChange(val.toLowerCase() === c.toLowerCase() ? null : c),
      })),
      h('input', {
        type: 'color', className: 'sp-color-picker', value: pickerVal,
        'aria-label': t('seriesColor'),
        onChange: (e) => onChange(e.target.value.toLowerCase()),
      }),
      h('input', {
        type: 'text', className: 'sp-text-input sp-color-hex', maxLength: 7,
        placeholder: t('seriesAutoColor'), value: val,
        'data-style': dataAttr, 'aria-label': label,
        onChange: (e) => {
          const s = e.target.value.trim();
          onChange(s === '' ? null : s);
        },
      }),
      h('button', {
        type: 'button', className: 'sp-btn sp-btn-xs', disabled: !val,
        onClick: () => onChange(null),
      }, t('seriesAuto')),
    ),
  );
}

function StyleSelect({ label, value, options, onChange, dataAttr }) {
  return h('label', { className: 'sp-style-field' },
    h('span', { className: 'sp-style-label' }, label),
    h('select', {
      className: 'sp-select sp-select-sm', value,
      'data-style': dataAttr, 'aria-label': label,
      onChange: (e) => onChange(e.target.value),
    }, options.map(([v, text]) => h('option', { key: v, value: v }, text))),
  );
}

function SeriesPreview({ chartType, style, glyph }) {
  const color = style.color || '#0072B2';
  const opacity = style.alpha != null ? style.alpha : 1;
  if (chartType === 'scatter') {
    const fs = Math.max(7, Math.min(13, style.markerSize || 6.5));
    return h('svg', { width: 34, height: 18, viewBox: '0 0 34 18', className: 'sp-series-preview', 'aria-hidden': true },
      h('text', { x: 17, y: 13, textAnchor: 'middle', fontSize: fs, fill: color, opacity }, glyph || '●'),
    );
  }
  if (chartType === 'line' || chartType === 'area') {
    const sw = Math.max(1, Math.min(3, style.lineWidth || 1.8));
    return h('svg', { width: 54, height: 18, viewBox: '0 0 54 18', className: 'sp-series-preview', 'aria-hidden': true },
      h('line', {
        x1: 2, y1: 9, x2: 52, y2: 9, stroke: color, strokeWidth: sw,
        strokeDasharray: DASH_ARRAY[style.lineStyle || 'solid'] || undefined, opacity,
      }),
      glyph && glyph !== '—' ? h('text', {
        x: 27, y: 12.5, textAnchor: 'middle', fontSize: 9, fill: color, opacity,
      }, glyph) : null,
    );
  }
  return h('svg', { width: 34, height: 18, viewBox: '0 0 34 18', className: 'sp-series-preview', 'aria-hidden': true },
    h('rect', { x: 6, y: 4, width: 22, height: 10, rx: 2, fill: color, opacity }),
  );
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

function fmtBytes(n) {
  const v = Number(n) || 0;
  if (v < 1024) return v + ' B';
  if (v < 1024 * 1024) return (v / 1024).toFixed(1) + ' KB';
  if (v < 1024 * 1024 * 1024) return (v / 1024 / 1024).toFixed(1) + ' MB';
  return (v / 1024 / 1024 / 1024).toFixed(2) + ' GB';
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

/* ---------------------------- 整图编排 ---------------------------- */

function firstFreeCell(rows, cols, panels) {
  const used = new Set();
  for (const p of panels) {
    const r0 = Math.max(0, Number(p.row) || 0);
    const c0 = Math.max(0, Number(p.col) || 0);
    const rs = Math.max(1, Number(p.rowSpan) || 1);
    const cs = Math.max(1, Number(p.colSpan) || 1);
    for (let r = r0; r < Math.min(rows, r0 + rs); r++) {
      for (let c = c0; c < Math.min(cols, c0 + cs); c++) used.add(r + ',' + c);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!used.has(r + ',' + c)) return { row: r, col: c };
    }
  }
  return null;
}

function ComposerTab({ t, datasets, busy, error, setError, onPickFile, onNewTable, onRenameDataset, onRemoveDataset }) {
  const [composer, setComposer] = useState(() => blankComposeState(datasets[0] ? datasets[0].id : ''));
  const [localError, setLocalError] = useState('');
  const [rendering, setRendering] = useState(false);

  // 数据源新增/移除后，把空引用或失效引用补成第一个可用数据源
  useEffect(() => {
    if (!datasets.length) return;
    setComposer((c) => {
      let changed = false;
      const panels = c.panels.map((p) => {
        const layers = p.layers.map((l) => {
          if (l.datasetId && datasets.some((d) => d.id === l.datasetId)) return l;
          changed = true;
          const ds = datasets[0];
          return {
            ...l,
            datasetId: ds.id,
            mappingTouched: false,
            mapping: defaultMapping(ds.columns, columnTypesOf(ds.columns, ds.rows)),
          };
        });
        return { ...p, layers };
      });
      return changed ? { ...c, panels } : c;
    });
  }, [datasets]);

  const panelIdx = Math.max(0, Math.min(composer.activePanel, composer.panels.length - 1));
  const panel = composer.panels[panelIdx];
  const layerIdx = Math.max(0, Math.min(panel.activeLayer || 0, panel.layers.length - 1));
  const layer = panel.layers[layerIdx];
  const dataset = datasets.find((d) => d.id === layer.datasetId) || null;
  const types = dataset ? columnTypesOf(dataset.columns, dataset.rows) : [];
  const selEff = dataset ? effectiveSelection(layer.selection, dataset.rows.length, dataset.columns.length) : null;
  const scoped = [];
  if (dataset && selEff) {
    for (let i = selEff.colStart - 1; i < selEff.colEnd; i++) scoped.push({ name: dataset.columns[i], type: types[i] });
  }
  const scopedCols = scoped.map((s) => s.name);
  const mapping = dataset ? layerMappingFor(layer, dataset) : layer.mapping;
  const rowsMode = !!(selEff && selEff.orientation === 'rows');
  const allowSeqX = SEQ_X_CHARTS.includes(layer.chartType);
  const allowSeqY = layer.chartType !== 'heatmap' && !(rowsMode && (layer.chartType === 'box' || layer.chartType === 'violin'));
  const useSeqX = allowSeqX && !!(layer.seqX && layer.seqX.enabled);
  const useSeqY = allowSeqY && !!(layer.seqY && layer.seqY.enabled);
  const numericCols = scoped.filter((s) => s.type === 'number').map((s) => s.name);
  const effectiveY = useSeqY ? [] : (mapping.yColumns || []).filter((c) => scopedCols.includes(c));
  let seqLength = 0;
  if (dataset && selEff) {
    if (rowsMode) {
      const firstCol = dataset.columns[selEff.colStart - 1];
      let numericFirst = false;
      for (let r = selEff.rowStart - 1; r < selEff.rowEnd; r++) {
        const v = cellText(dataset.rows[r][selEff.colStart - 1]).trim();
        if (v !== '' && isNumericText(v)) { numericFirst = true; break; }
      }
      seqLength = Math.max(1, scopedCols.length - (numericFirst ? 0 : 1));
    } else {
      seqLength = Math.max(0, selEff.rowEnd - selEff.rowStart + 1);
    }
  }
  let seriesKeys = [];
  try { seriesKeys = dataset ? composeSeriesKeys(layer, dataset, t) : []; } catch { seriesKeys = []; }

  const patchComposer = (updater) => setComposer((c) => updater(c));
  const patchPanel = (updater) => setComposer((c) => {
    const idx = Math.max(0, Math.min(c.activePanel, c.panels.length - 1));
    const panels = c.panels.map((p, i) => (i === idx ? updater(p) : p));
    return { ...c, panels };
  });
  const patchLayer = (updater) => patchPanel((p) => {
    const idx = Math.max(0, Math.min(p.activeLayer || 0, p.layers.length - 1));
    return { ...p, layers: p.layers.map((l, i) => (i === idx ? updater(l) : l)) };
  });

  const setLayout = (patch) => patchComposer((c) => {
    const layout = { ...c.layout, ...patch };
    let panels = c.panels;
    if (patch.rows !== undefined || patch.cols !== undefined) {
      const rows = Math.max(1, Math.min(4, Number(layout.rows) || 1));
      const cols = Math.max(1, Math.min(4, Number(layout.cols) || 1));
      layout.rows = rows;
      layout.cols = cols;
      panels = panels.map((p) => clampPanelToGrid(p, rows, cols));
    }
    return { ...c, layout, panels };
  });

  const addPanel = () => {
    setLocalError('');
    patchComposer((c) => {
      let rows = Math.max(1, Math.min(4, Number(c.layout.rows) || 1));
      let cols = Math.max(1, Math.min(4, Number(c.layout.cols) || 1));
      let free = firstFreeCell(rows, cols, c.panels);
      if (!free) {
        if (cols < 4) cols += 1;
        else if (rows < 4) rows += 1;
        free = firstFreeCell(rows, cols, c.panels);
      }
      if (!free) { setLocalError('网格已满（最多 4 × 4），请删除子图或调整跨行/跨列。'); return c; }
      const next = blankComposePanel(datasets[0] ? datasets[0].id : '', c.panels.length, free.row, free.col);
      return { ...c, layout: { ...c.layout, rows, cols }, panels: c.panels.concat([next]), activePanel: c.panels.length };
    });
  };

  const removePanel = () => {
    patchComposer((c) => {
      if (c.panels.length <= 1) return c;
      const idx = Math.max(0, Math.min(c.activePanel, c.panels.length - 1));
      const panels = c.panels.filter((_, i) => i !== idx);
      return { ...c, panels, activePanel: Math.max(0, Math.min(idx, panels.length - 1)) };
    });
  };

  const addLayer = () => {
    setLocalError('');
    patchPanel((p) => {
      const next = blankComposeLayer(datasets[0] ? datasets[0].id : '');
      return { ...p, layers: p.layers.concat([next]), activeLayer: p.layers.length };
    });
  };
  const removeLayer = () => {
    patchPanel((p) => {
      if (p.layers.length <= 1) return p;
      const idx = Math.max(0, Math.min(p.activeLayer || 0, p.layers.length - 1));
      const layers = p.layers.filter((_, i) => i !== idx);
      return { ...p, layers, activeLayer: Math.max(0, Math.min(idx, layers.length - 1)) };
    });
  };

  const changeDataset = (id) => {
    patchLayer((l) => ({
      ...l, datasetId: id, selection: defaultSelection(), seqX: blankSequence(), seqY: blankSequence(),
      mappingTouched: false, mapping: { xColumn: '', yColumns: [], groupColumn: '' }, custom: blankCustom(),
    }));
  };
  const changeChart = (chart) => {
    setLocalError('');
    const standalone = ['box', 'violin', 'hist', 'heatmap'].includes(chart);
    if (standalone && panel.layers.length > 1) { setLocalError(t('composeStandaloneConflict')); return; }
    patchLayer((l) => ({
      ...l, chartType: chart, mappingTouched: false,
      axis: standalone ? 'left' : l.axis,
      seqY: chart === 'heatmap' ? blankSequence() : l.seqY,
    }));
  };
  const updateSelectionField = (field, value) => {
    patchLayer((l) => ({
      ...l,
      selection: { ...l.selection, [field]: value },
      mappingTouched: false,
      mapping: { xColumn: '', yColumns: [], groupColumn: '' },
    }));
  };
  const updateMapping = (patch) => patchLayer((l) => ({
    ...l, mappingTouched: true, mapping: { ...layerMappingFor(l, dataset), ...patch },
  }));
  const toggleY = (col) => {
    const has = (mapping.yColumns || []).includes(col);
    updateMapping({ yColumns: has ? (mapping.yColumns || []).filter((c) => c !== col) : (mapping.yColumns || []).concat([col]) });
  };
  const setSeq = (axis, cfg) => {
    patchLayer((l) => axis === 'x'
      ? { ...l, seqX: cfg, seqY: cfg.enabled ? { ...l.seqY, enabled: false } : l.seqY }
      : { ...l, seqY: cfg, seqX: cfg.enabled ? { ...l.seqX, enabled: false } : l.seqX });
  };
  const updateSeriesCfg = (key, patch) => {
    patchLayer((l) => {
      const cur = l.custom || blankCustom();
      const series = { ...(cur.series || {}) };
      const prev = { ...(series[key] || {}) };
      const next = { ...prev, ...patch };
      if (patch.label === '' || patch.label === undefined) delete next.label;
      if (patch.color === null) delete next.color;
      if (patch.edgeColor === null) delete next.edgeColor;
      for (const k of ['lineWidth', 'markerSize', 'alpha', 'edgeWidth', 'lineStyle', 'marker']) {
        if (patch[k] === '' || patch[k] === undefined || patch[k] === null) {
          if (patch[k] === '' || patch[k] === undefined) delete next[k];
        }
      }
      if (Object.keys(next).length) series[key] = next; else delete series[key];
      return { ...l, custom: { ...cur, series } };
    });
  };

  const onRender = async () => {
    setLocalError('');
    if (busy) return;
    if (!datasets.length) { setLocalError(t('composeErrNeedData')); return; }
    try {
      const layout = {
        rows: Math.max(1, Math.min(4, Number(composer.layout.rows) || 1)),
        cols: Math.max(1, Math.min(4, Number(composer.layout.cols) || 1)),
        wspace: composer.layout.wspace === '' ? 0.28 : Number(composer.layout.wspace),
        hspace: composer.layout.hspace === '' ? 0.32 : Number(composer.layout.hspace),
        left: composer.layout.left === '' ? 0.10 : Number(composer.layout.left),
        right: composer.layout.right === '' ? 0.97 : Number(composer.layout.right),
        bottom: composer.layout.bottom === '' ? 0.12 : Number(composer.layout.bottom),
        top: composer.layout.top === '' ? 0.92 : Number(composer.layout.top),
        width: composer.layout.width === '' ? 0 : Number(composer.layout.width),
        height: composer.layout.height === '' ? 0 : Number(composer.layout.height),
        unit: composer.layout.unit === 'cm' ? 'cm' : 'in',
      };
      const panels = composer.panels.map((p, pi) => ({
        id: p.id,
        row: Number(p.row) || 0, col: Number(p.col) || 0,
        rowSpan: Number(p.rowSpan) || 1, colSpan: Number(p.colSpan) || 1,
        title: p.title || '', titlePosition: p.titlePosition || 'center',
        xLabel: p.xLabel || '', yLabelLeft: p.yLabelLeft || '', yLabelRight: p.yLabelRight || '',
        legendPosition: p.legendPosition || 'auto',
        layers: p.layers.map((l, li) => buildComposeLayerPayload(l, datasets, pi, li, t)),
      }));
      const payload = {
        datasets: datasets.map((d) => ({ id: d.id, name: d.name, columns: d.columns, rows: d.rows })),
        layout,
        dpi: composer.dpi === '' ? 300 : Number(composer.dpi),
        sharedLegend: !!composer.sharedLegend,
        sharedLegendPosition: composer.sharedLegendPosition || 'bottom',
        panelLabels: !!composer.panelLabels,
        panels,
      };
      setRendering(true);
      const { res, json } = await postJson(COMPOSE_ROUTE, payload);
      if (!res.ok || !json || !json.ok) throw new Error((json && json.message) || ('HTTP ' + res.status));
      setComposer((c) => ({ ...c, result: json }));
    } catch (err) {
      setLocalError(err && err.message ? err.message : String(err));
    } finally {
      setRendering(false);
    }
  };

  const numField = (label, value, onChange, opts = {}) => h('label', { className: 'sp-compact-field' },
    h('span', null, label),
    h('input', {
      className: 'sp-text-input', type: 'number', min: opts.min, max: opts.max, step: opts.step || 1,
      value: value === undefined || value === null ? '' : value, placeholder: opts.placeholder || '',
      onChange: (e) => onChange(e.target.value),
    }),
  );
  const layout = composer.layout;
  const curSeriesStyle = (key, idx) => resolveSeriesStyle(layer.custom || blankCustom(), idx, key);
  const markerOptions = MARKER_OPTIONS.filter((m) => !(layer.chartType === 'scatter' && m[0] === 'none'));

  return h('div', { className: 'sp-composer', 'data-composer': '1' },
    h('section', { className: 'sp-card' },
      h('div', { className: 'sp-card-head' },
        h('div', { className: 'sp-card-title' }, t('composeTitle')),
        h('div', { className: 'sp-card-meta' }, `${datasets.length} 数据源 · ${composer.panels.length} 子图`),
      ),
      h('div', { className: 'sp-muted' }, t('composeHint')),
      !datasets.length ? h('div', { className: 'sp-compose-empty' },
        h('div', { className: 'sp-muted' }, t('composeNoData')),
        h('div', { className: 'sp-downloads' },
          h('button', { className: 'sp-btn sp-btn-primary', onClick: onPickFile, disabled: busy !== '' }, busy === 'parse' ? t('parsing') : t('importFile')),
          h('button', { className: 'sp-btn', onClick: onNewTable, disabled: busy !== '' }, t('newTable')),
        ),
      ) : null,
      datasets.length ? h('div', { className: 'sp-composer-sources' },
        h('div', { className: 'sp-card-title', style: { fontSize: 13 } }, t('composeDataSources')),
        datasets.map((ds) => h('div', { key: ds.id, className: 'sp-compose-source' },
          h('span', { className: 'sp-tag' }, `${ds.rows.length}×${ds.columns.length}`),
          h('input', {
            className: 'sp-text-input sp-source-name-input', type: 'text', maxLength: 80,
            value: ds.name || '', 'aria-label': t('composeRenameHint'),
            onChange: (e) => onRenameDataset(ds.id, e.target.value),
          }),
          h('button', {
            type: 'button', className: 'sp-btn sp-btn-sm', disabled: datasets.length <= 1,
            onClick: () => onRemoveDataset(ds.id),
          }, t('composeRemoveDataset')),
        )),
      ) : null,
    ),

    datasets.length ? h(React.Fragment, null,
      h('section', { className: 'sp-card' },
        h('div', { className: 'sp-card-title' }, t('composeLayout')),
        h('div', { className: 'sp-compose-grid-4' },
          numField(t('composeRows'), layout.rows, (v) => setLayout({ rows: v }), { min: 1, max: 4, step: 1 }),
          numField(t('composeCols'), layout.cols, (v) => setLayout({ cols: v }), { min: 1, max: 4, step: 1 }),
          numField(t('composeWidth'), layout.width, (v) => setLayout({ width: v }), { min: 0, max: 40, step: 0.1, placeholder: t('composeAutoPlaceholder') }),
          numField(t('composeHeight'), layout.height, (v) => setLayout({ height: v }), { min: 0, max: 40, step: 0.1, placeholder: t('composeAutoPlaceholder') }),
          h('label', { className: 'sp-compact-field' },
            h('span', null, t('composeUnit')),
            h('select', { className: 'sp-select sp-select-sm', value: layout.unit, onChange: (e) => setLayout({ unit: e.target.value }) },
              h('option', { value: 'in' }, t('unitIn')),
              h('option', { value: 'cm' }, t('unitCm')),
            ),
          ),
          numField(t('composeDpi'), composer.dpi, (v) => patchComposer((c) => ({ ...c, dpi: v })), { min: 72, max: 1200, step: 1 }),
          numField(t('composeWspace'), layout.wspace, (v) => setLayout({ wspace: v }), { min: 0, max: 1.5, step: 0.01, placeholder: '0.28' }),
          numField(t('composeHspace'), layout.hspace, (v) => setLayout({ hspace: v }), { min: 0, max: 1.5, step: 0.01, placeholder: '0.32' }),
        ),
        h('div', { className: 'sp-compact-sub' }, t('composeMargins')),
        h('div', { className: 'sp-compose-grid-4' },
          numField(t('composeMarginLeft'), layout.left, (v) => setLayout({ left: v }), { min: 0.01, max: 0.85, step: 0.01, placeholder: '0.10' }),
          numField(t('composeMarginRight'), layout.right, (v) => setLayout({ right: v }), { min: 0.15, max: 0.99, step: 0.01, placeholder: '0.97' }),
          numField(t('composeMarginBottom'), layout.bottom, (v) => setLayout({ bottom: v }), { min: 0.01, max: 0.85, step: 0.01, placeholder: '0.12' }),
          numField(t('composeMarginTop'), layout.top, (v) => setLayout({ top: v }), { min: 0.15, max: 0.99, step: 0.01, placeholder: '0.92' }),
        ),
        h('div', { className: 'sp-compose-checks' },
          h('label', { className: 'sp-check' },
            h('input', { type: 'checkbox', checked: !!composer.sharedLegend, onChange: (e) => patchComposer((c) => ({ ...c, sharedLegend: e.target.checked })) }),
            h('span', null, t('composeSharedLegend')),
          ),
          composer.sharedLegend ? h('label', { className: 'sp-compact-field' },
            h('span', null, t('composeSharedPos')),
            h('select', {
              className: 'sp-select sp-select-sm', value: composer.sharedLegendPosition,
              onChange: (e) => patchComposer((c) => ({ ...c, sharedLegendPosition: e.target.value })),
            },
              h('option', { value: 'bottom' }, t('composePosBottom')),
              h('option', { value: 'top' }, t('composePosTop')),
              h('option', { value: 'right' }, t('composePosRight')),
            ),
          ) : null,
          h('label', { className: 'sp-check' },
            h('input', { type: 'checkbox', checked: !!composer.panelLabels, onChange: (e) => patchComposer((c) => ({ ...c, panelLabels: e.target.checked })) }),
            h('span', null, t('composePanelLabels')),
          ),
        ),
      ),

      h('section', { className: 'sp-card' },
        h('div', { className: 'sp-card-head' },
          h('div', { className: 'sp-card-title' }, t('composePanels')),
          h('div', { className: 'sp-compose-toolbar' },
            h('button', { type: 'button', className: 'sp-btn sp-btn-sm', onClick: addPanel, disabled: composer.panels.length >= 12 }, t('composeAddPanel')),
            h('button', { type: 'button', className: 'sp-btn sp-btn-sm', onClick: removePanel, disabled: composer.panels.length <= 1 }, t('composeRemovePanel')),
          ),
        ),
        h('div', { className: 'sp-panel-tabs' },
          composer.panels.map((p, i) => h('button', {
            key: p.id, type: 'button',
            className: 'sp-subtab' + (i === panelIdx ? ' is-active' : ''),
            onClick: () => patchComposer((c) => ({ ...c, activePanel: i })),
          }, t('composePanelShort', { n: i + 1 }) + ` (${p.row + 1},${p.col + 1})`)),
        ),
        h('div', { className: 'sp-card-title', style: { fontSize: 13 } }, t('composePosition')),
        h('div', { className: 'sp-compose-grid-4' },
          numField(t('composeRow'), panel.row, (v) => patchPanel((p) => clampPanelToGrid({ ...p, row: v }, Number(layout.rows) || 1, Number(layout.cols) || 1)), { min: 0, max: Math.max(0, Number(layout.rows) - 1), step: 1 }),
          numField(t('composeCol'), panel.col, (v) => patchPanel((p) => clampPanelToGrid({ ...p, col: v }, Number(layout.rows) || 1, Number(layout.cols) || 1)), { min: 0, max: Math.max(0, Number(layout.cols) - 1), step: 1 }),
          numField(t('composeRowSpan'), panel.rowSpan, (v) => patchPanel((p) => clampPanelToGrid({ ...p, rowSpan: v }, Number(layout.rows) || 1, Number(layout.cols) || 1)), { min: 1, max: Math.max(1, Number(layout.rows) - Number(panel.row)), step: 1 }),
          numField(t('composeColSpan'), panel.colSpan, (v) => patchPanel((p) => clampPanelToGrid({ ...p, colSpan: v }, Number(layout.rows) || 1, Number(layout.cols) || 1)), { min: 1, max: Math.max(1, Number(layout.cols) - Number(panel.col)), step: 1 }),
        ),
        h('div', { className: 'sp-compose-grid-2' },
          h('label', { className: 'sp-field' },
            h('span', null, t('composeTitleField')),
            h('input', { className: 'sp-text-input', type: 'text', maxLength: 120, value: panel.title, onChange: (e) => patchPanel((p) => ({ ...p, title: e.target.value })) }),
          ),
          h('label', { className: 'sp-field' },
            h('span', null, t('composeTitlePos')),
            h('select', { className: 'sp-select', value: panel.titlePosition, onChange: (e) => patchPanel((p) => ({ ...p, titlePosition: e.target.value })) },
              h('option', { value: 'center' }, t('titleCenter')), h('option', { value: 'left' }, t('titleLeft')), h('option', { value: 'right' }, t('titleRight')),
            ),
          ),
          h('label', { className: 'sp-field' },
            h('span', null, t('composeXLabel')),
            h('input', { className: 'sp-text-input', type: 'text', maxLength: 80, value: panel.xLabel, onChange: (e) => patchPanel((p) => ({ ...p, xLabel: e.target.value })) }),
          ),
          h('label', { className: 'sp-field' },
            h('span', null, t('composeLegendPos')),
            h('select', { className: 'sp-select', value: panel.legendPosition, onChange: (e) => patchPanel((p) => ({ ...p, legendPosition: e.target.value })) },
              LEGEND_POS_OPTIONS.map(([val, key]) => h('option', { key: val, value: val }, t(key))),
            ),
          ),
          h('label', { className: 'sp-field' },
            h('span', null, t('composeYLabelLeft')),
            h('input', { className: 'sp-text-input', type: 'text', maxLength: 80, value: panel.yLabelLeft, onChange: (e) => patchPanel((p) => ({ ...p, yLabelLeft: e.target.value })) }),
          ),
          h('label', { className: 'sp-field' },
            h('span', null, t('composeYLabelRight')),
            h('input', { className: 'sp-text-input', type: 'text', maxLength: 80, value: panel.yLabelRight, onChange: (e) => patchPanel((p) => ({ ...p, yLabelRight: e.target.value })) }),
          ),
        ),
      ),

      h('section', { className: 'sp-card' },
        h('div', { className: 'sp-card-head' },
          h('div', { className: 'sp-card-title' }, t('composeLayers')),
          h('div', { className: 'sp-compose-toolbar' },
            h('button', { type: 'button', className: 'sp-btn sp-btn-sm', onClick: addLayer, disabled: panel.layers.length >= 8 }, t('composeAddLayer')),
            h('button', { type: 'button', className: 'sp-btn sp-btn-sm', onClick: removeLayer, disabled: panel.layers.length <= 1 }, t('composeRemoveLayer')),
          ),
        ),
        h('div', { className: 'sp-panel-tabs' },
          panel.layers.map((l, i) => {
            const ds = datasets.find((d) => d.id === l.datasetId);
            return h('button', {
              key: l.id, type: 'button',
              className: 'sp-subtab' + (i === layerIdx ? ' is-active' : ''),
              onClick: () => patchPanel((p) => ({ ...p, activeLayer: i })),
            }, `${t('composeLayerShort', { n: i + 1 })} · ${ds ? ds.name : '?'} · ${l.chartType}`);
          }),
        ),
        h('div', { className: 'sp-compose-grid-2' },
          h('label', { className: 'sp-field' },
            h('span', null, t('composeDataset')),
            h('select', {
              className: 'sp-select', value: layer.datasetId || '',
              onChange: (e) => changeDataset(e.target.value),
            },
              h('option', { value: '' }, '—'),
              datasets.map((ds) => h('option', { key: ds.id, value: ds.id }, ds.name)),
            ),
          ),
          h('label', { className: 'sp-field' },
            h('span', null, t('composeChart')),
            h('select', { className: 'sp-select', value: layer.chartType, onChange: (e) => changeChart(e.target.value) },
              CHART_TYPES.map((c) => h('option', { key: c.id, value: c.id }, t('chart' + c.id[0].toUpperCase() + c.id.slice(1)))),
            ),
          ),
          ['line', 'scatter', 'bar', 'area'].includes(layer.chartType) ? h('label', { className: 'sp-field' },
            h('span', null, t('composeAxis')),
            h('select', { className: 'sp-select', value: layer.axis, onChange: (e) => patchLayer((l) => ({ ...l, axis: e.target.value })) },
              h('option', { value: 'left' }, t('composeAxisLeft')),
              h('option', { value: 'right' }, t('composeAxisRight')),
            ),
          ) : null,
          h('label', { className: 'sp-field' },
            h('span', null, t('composeLayerName')),
            h('input', { className: 'sp-text-input', type: 'text', maxLength: 60, value: layer.note || '', placeholder: t('composeLayerShort', { n: layerIdx + 1 }), onChange: (e) => patchLayer((l) => ({ ...l, note: e.target.value })) }),
          ),
        ),

        !dataset ? h('div', { className: 'sp-muted' }, t('composeNoDataset')) : h(React.Fragment, null,
          h('div', { className: 'sp-card-title', style: { fontSize: 13 } }, t('composeSelection')),
          h('div', { className: 'sp-compose-grid-5' },
            h('label', { className: 'sp-compact-field' },
              h('span', null, t('selectionMode')),
              h('select', { className: 'sp-select sp-select-sm', value: layer.selection.orientation, onChange: (e) => updateSelectionField('orientation', e.target.value) },
                h('option', { value: 'columns' }, t('orientColumns')),
                h('option', { value: 'rows' }, t('orientRows')),
              ),
            ),
            numField(t('rowStart'), layer.selection.rowStart, (v) => updateSelectionField('rowStart', v), { min: 1, max: dataset.rows.length, step: 1, placeholder: '1' }),
            numField(t('rowEnd'), layer.selection.rowEnd, (v) => updateSelectionField('rowEnd', v), { min: 1, max: dataset.rows.length, step: 1, placeholder: String(dataset.rows.length) }),
            numField(t('colStart'), layer.selection.colStart, (v) => updateSelectionField('colStart', v), { min: 1, max: dataset.columns.length, step: 1, placeholder: '1' }),
            numField(t('colEnd'), layer.selection.colEnd, (v) => updateSelectionField('colEnd', v), { min: 1, max: dataset.columns.length, step: 1, placeholder: String(dataset.columns.length) }),
          ),
          h('div', { className: 'sp-card-title', style: { fontSize: 13 } }, t('composeMapping')),
          layer.chartType === 'heatmap' ? h('div', { className: 'sp-muted' }, '热力图使用选区内全部数值列计算相关性，无需设置横纵轴映射。')
            : rowsMode ? h('div', { className: 'sp-muted' }, '按行选取：每一行作为一条系列，列名作为横轴类别。')
              : h(React.Fragment, null,
                (layer.chartType !== 'hist') && !useSeqX ? h('div', { className: 'sp-compose-grid-2' },
                  h('label', { className: 'sp-field' },
                    h('span', null, layer.chartType === 'box' || layer.chartType === 'violin' ? t('groupColumn') : t('xColumn')),
                    h('select', {
                      className: 'sp-select',
                      value: layer.chartType === 'box' || layer.chartType === 'violin' ? (mapping.groupColumn || '') : (mapping.xColumn || ''),
                      onChange: (e) => updateMapping(layer.chartType === 'box' || layer.chartType === 'violin' ? { groupColumn: e.target.value } : { xColumn: e.target.value }),
                    },
                      layer.chartType === 'box' || layer.chartType === 'violin' ? h('option', { value: '' }, t('groupNone')) : null,
                      scoped.map((s) => h('option', { key: s.name, value: s.name }, s.name)),
                    ),
                  ),
                ) : null,
                h('div', { className: 'sp-field' },
                  h('span', null, t('yColumns')),
                  useSeqY ? h('div', { className: 'sp-muted' }, t('seqYReplaces')) : h('div', { className: 'sp-chip-row' },
                    numericCols.length ? numericCols.map((name) => h('button', {
                      key: name, type: 'button',
                      className: 'sp-chip' + (effectiveY.includes(name) ? ' is-on' : ''),
                      'aria-pressed': effectiveY.includes(name) ? 'true' : 'false',
                      onClick: () => toggleY(name),
                    }, name)) : h('span', { className: 'sp-muted' }, t('noNumericCols')),
                  ),
                ),
              ),
          h('div', { className: 'sp-seq-grid' },
            h(SequenceControls, {
              t, axis: 'x', cfg: layer.seqX, onChange: (cfg) => setSeq('x', cfg),
              disabled: !allowSeqX, length: seqLength, otherEnabled: useSeqY,
            }),
            h(SequenceControls, {
              t, axis: 'y', cfg: layer.seqY, onChange: (cfg) => setSeq('y', cfg),
              disabled: !allowSeqY, length: seqLength, otherEnabled: useSeqX,
            }),
          ),

          h('div', { className: 'sp-card-title', style: { fontSize: 13 } }, t('composeStyle')),
          seriesKeys.length ? seriesKeys.map((key, idx) => {
            const st = curSeriesStyle(key, idx);
            const isLine = layer.chartType === 'line' || layer.chartType === 'area';
            const isScatter = layer.chartType === 'scatter';
            const isPoint = isLine || isScatter;
            const isBarLike = layer.chartType === 'bar' || layer.chartType === 'hist';
            const cfg = st.cfg || {};
            return h('div', { key, className: 'sp-compose-series-row' },
              h('div', { className: 'sp-compose-series-head' },
                h('span', { className: 'sp-compose-swatch', style: { background: st.color } }),
                h('input', {
                  className: 'sp-text-input', type: 'text', maxLength: 80, placeholder: key,
                  value: cfg.label || '', 'aria-label': t('composeSeriesLabel'),
                  onChange: (e) => updateSeriesCfg(key, { label: e.target.value }),
                }),
                h('span', { className: 'sp-muted' }, key),
              ),
              h('div', { className: 'sp-compose-style-fields' },
                h('label', { className: 'sp-compact-field' },
                  h('span', null, t('composeColor')),
                  h('div', { className: 'sp-inline-color' },
                    h('input', { type: 'color', value: st.color, onChange: (e) => updateSeriesCfg(key, { color: e.target.value }) }),
                    h('button', { type: 'button', className: 'sp-btn sp-btn-sm', onClick: () => updateSeriesCfg(key, { color: null }) }, t('styleAuto')),
                  ),
                ),
                isPoint ? h('label', { className: 'sp-compact-field' },
                  h('span', null, t('composeMarker')),
                  h('select', { className: 'sp-select sp-select-sm', value: cfg.marker || 'auto', onChange: (e) => updateSeriesCfg(key, { marker: e.target.value }) },
                    markerOptions.map((m) => h('option', { key: m[0], value: m[0] }, t(m[1]))),
                  ),
                ) : null,
                isPoint ? h('label', { className: 'sp-compact-field' },
                  h('span', null, t('markerSize')),
                  h('input', { className: 'sp-text-input sp-num-sm', type: 'number', min: 1.5, max: 18, step: 0.5, placeholder: '6.5', value: cfg.markerSize != null ? cfg.markerSize : '', onChange: (e) => updateSeriesCfg(key, { markerSize: e.target.value === '' ? undefined : Number(e.target.value) }) }),
                ) : null,
                isLine ? h('label', { className: 'sp-compact-field' },
                  h('span', null, t('lineWidth')),
                  h('input', { className: 'sp-text-input sp-num-sm', type: 'number', min: 0.5, max: 6, step: 0.1, placeholder: '1.8', value: cfg.lineWidth != null ? cfg.lineWidth : '', onChange: (e) => updateSeriesCfg(key, { lineWidth: e.target.value === '' ? undefined : Number(e.target.value) }) }),
                ) : null,
                isLine ? h('label', { className: 'sp-compact-field' },
                  h('span', null, t('lineStyleLabel')),
                  h('select', { className: 'sp-select sp-select-sm', value: cfg.lineStyle || 'solid', onChange: (e) => updateSeriesCfg(key, { lineStyle: e.target.value }) },
                    LINE_STYLE_OPTIONS.map((o) => h('option', { key: o[0], value: o[0] }, t(o[1]))),
                  ),
                ) : null,
                (isPoint || isBarLike) ? h('label', { className: 'sp-compact-field' },
                  h('span', null, t('styleAlpha')),
                  h('input', { className: 'sp-text-input sp-num-sm', type: 'number', min: 0.05, max: 1, step: 0.05, placeholder: isScatter ? '0.86' : '自动', value: cfg.alpha != null ? cfg.alpha : '', onChange: (e) => updateSeriesCfg(key, { alpha: e.target.value === '' ? undefined : Number(e.target.value) }) }),
                ) : null,
                (isScatter || isBarLike) ? h('label', { className: 'sp-compact-field' },
                  h('span', null, t('composeEdgeColor')),
                  h('div', { className: 'sp-inline-color' },
                    h('input', { type: 'color', value: cfg.edgeColor || '#ffffff', onChange: (e) => updateSeriesCfg(key, { edgeColor: e.target.value }) }),
                    h('button', { type: 'button', className: 'sp-btn sp-btn-sm', onClick: () => updateSeriesCfg(key, { edgeColor: null }) }, t('styleAuto')),
                  ),
                ) : null,
                (isScatter || isBarLike) ? h('label', { className: 'sp-compact-field' },
                  h('span', null, t('composeEdgeWidth')),
                  h('input', { className: 'sp-text-input sp-num-sm', type: 'number', min: 0, max: 4, step: 0.1, placeholder: isScatter ? '0' : '0.5', value: cfg.edgeWidth != null ? cfg.edgeWidth : '', onChange: (e) => updateSeriesCfg(key, { edgeWidth: e.target.value === '' ? undefined : Number(e.target.value) }) }),
                ) : null,
                layer.chartType === 'area' ? h('label', { className: 'sp-compact-field' },
                  h('span', null, t('fillAlpha')),
                  h('input', { className: 'sp-text-input sp-num-sm', type: 'number', min: 0.05, max: 0.8, step: 0.02, placeholder: '0.16', value: cfg.fillAlpha != null ? cfg.fillAlpha : '', onChange: (e) => updateSeriesCfg(key, { fillAlpha: e.target.value === '' ? undefined : Number(e.target.value) }) }),
                ) : null,
              ),
            );
          }) : h('div', { className: 'sp-muted' }, t('composeNoSeries')),
        ),
        h('div', { className: 'sp-run-row' },
          h('button', { className: 'sp-btn sp-btn-primary sp-btn-run', onClick: onRender, disabled: rendering || busy !== '', 'data-compose-render': '1' },
            rendering ? t('composeRendering') : t('composeRender')),
          rendering || busy === 'render' ? h('span', { className: 'sp-spinner', 'aria-hidden': true }) : null,
        ),
      ),

      (localError || error) ? h('div', { className: 'sp-error', role: 'alert' },
        h('span', { className: 'sp-error-text' }, localError || error),
        h('button', { className: 'sp-x', onClick: () => { setLocalError(''); if (error) setError(''); }, 'aria-label': t('dismiss') }, '×'),
      ) : null,

      composer.result ? h('section', { className: 'sp-card', key: composer.result.id },
        h('div', { className: 'sp-result-head' },
          h('div', { className: 'sp-card-title' }, t('resultTitle')),
          h('div', { className: 'sp-card-meta' },
            t('composeResultMeta', {
              panels: composer.result.stats ? composer.result.stats.panels : composer.panels.length,
              layers: composer.result.stats ? composer.result.stats.layers : 0,
              dpi: composer.result.stats ? composer.result.stats.dpi : composer.dpi,
              sec: ((composer.result.elapsedMs || 0) / 1000).toFixed(1),
            }),
          ),
        ),
        h('div', { className: 'sp-figure' }, h('img', { src: composer.result.files.png, alt: t('composeTitle') })),
        h(ImageSizeBox, { t, stats: composer.result.stats }),
        composer.result.warnings && composer.result.warnings.length ? h('div', null,
          h('div', { className: 'sp-notes', style: { fontWeight: 600 } }, t('warningsTitle')),
          h('ul', { className: 'sp-warns' }, composer.result.warnings.map((w, i) => h('li', { key: i }, w))),
        ) : null,
        composer.result.notes && composer.result.notes.length ? h('div', { className: 'sp-notes' }, composer.result.notes.join('；')) : null,
        h('div', { className: 'sp-downloads' },
          h('a', { className: 'sp-btn', href: composer.result.files.png, download: '整图-' + composer.result.id + '.png' }, t('savePng')),
          h('a', { className: 'sp-btn', href: composer.result.files.svg, download: '整图-' + composer.result.id + '.svg' }, t('saveSvg')),
          h('a', { className: 'sp-btn', href: composer.result.files.pdf, download: '整图-' + composer.result.id + '.pdf' }, t('savePdf')),
        ),
        h('div', { className: 'sp-imgnote' }, `PNG ${composer.result.stats && composer.result.stats.dpi ? composer.result.stats.dpi : composer.dpi} dpi · SVG 矢量 · PDF 矢量`),
      ) : null,
    ) : null,
  );
}

/* ---------------------------- 主页面 ---------------------------- */

function SciPlotPage({ t, remote }) {
  useStyles();
  const [datasets, setDatasets] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [mapping, setMapping] = useState({ xColumn: '', yColumns: [], groupColumn: '' });
  const [mappingTouched, setMappingTouched] = useState(false);
  const [chartType, setChartType] = useState('line');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [env, setEnv] = useState(null);
  const [envChecking, setEnvChecking] = useState(false);
  const [cleanOpen, setCleanOpen] = useState(false);
  const [cleanBusy, setCleanBusy] = useState(false);
  const [cleanMsg, setCleanMsg] = useState('');
  const [selection, setSelection] = useState(defaultSelection);
  const [seqX, setSeqX] = useState(blankSequence);
  const [seqY, setSeqY] = useState(blankSequence);
  const [custom, setCustom] = useState(blankCustom);
  const [openSeriesMap, setOpenSeriesMap] = useState({});
  const [copyTargets, setCopyTargets] = useState({});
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
  const datasetSeq = useRef(0);

  const data = useMemo(() => datasets.find((d) => d.id === activeId) || null, [datasets, activeId]);
  const updateActiveData = useCallback((updater) => {
    setDatasets((prev) => prev.map((d) => (d.id === activeId ? (typeof updater === 'function' ? updater(d) : updater) : d)));
  }, [activeId]);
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

  // 清理插件运行数据（卸载前使用）；不自动重新安装，避免刚清理又立刻下载
  const doCleanup = useCallback(async () => {
    setCleanBusy(true);
    setCleanMsg('');
    try {
      const res = await fetch(CLEANUP_ROUTE, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      });
      const json = await res.json().catch(() => null);
      if (!json || !json.ok) {
        const msg = (json && json.message) || t('cleanupFailed');
        setError(msg);
        setCleanMsg(msg);
        if (json && json.error === 'setup_running') await checkEnv(false);
        return;
      }
      autoSetupRef.current = true;
      setCleanOpen(false);
      setCleanMsg(json.removed
        ? t('cleanupDone', { size: fmtBytes(json.freedBytes) })
        : t('cleanupNothing'));
      await checkEnv(true);
    } catch (e) {
      const msg = t('cleanupFailed') + (e && e.message ? ' ' + e.message : '');
      setError(msg);
      setCleanMsg(msg);
    } finally { setCleanBusy(false); }
  }, [checkEnv, t]);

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
    setCustom(blankCustom());
    setOpenSeriesMap({});
    setCopyTargets({});
    setChat([]);
    setChatInput('');
  }, []);

  const nextDatasetId = useCallback(() => {
    datasetSeq.current += 1;
    return 'ds-' + Date.now().toString(36) + '-' + datasetSeq.current;
  }, []);

  const activateDataset = useCallback((id) => {
    setActiveId(id);
    setResult(null);
    resetScopedState();
    const ds = datasets.find((d) => d.id === id);
    if (ds) {
      setMapping(defaultMapping(ds.columns, columnTypesOf(ds.columns, ds.rows)));
      setMappingTouched(false);
    }
  }, [datasets, resetScopedState]);

  const appendDataset = useCallback((ds) => {
    setDatasets((prev) => prev.concat([ds]));
    setActiveId(ds.id);
    setResult(null);
    resetScopedState();
    setMapping(defaultMapping(ds.columns, columnTypesOf(ds.columns, ds.rows)));
    setMappingTouched(false);
  }, [resetScopedState]);

  const loadFile = useCallback(async (file, activate = true) => {
    if (!file) return false;
    const lower = String(file.name || '').toLowerCase();
    if (!FILE_EXTS.some((ext) => lower.endsWith(ext))) { setError(t('errUnsupported')); return false; }
    if (file.size > MAX_FILE_BYTES) { setError(t('errFileTooLarge')); return false; }
    setBusy('parse');
    setError('');
    try {
      const buf = await file.arrayBuffer();
      const { res, json } = await postJson(PARSE_ROUTE, { fileName: file.name, fileBase64: arrayBufferToBase64(buf) });
      if (!res.ok || !json || !json.ok) throw new Error((json && json.message) || ('HTTP ' + res.status));
      const columns = json.columns.map((c) => c.name);
      const rows = json.rows.map((r) => r.map((v) => cellText(v)));
      const nextData = { id: nextDatasetId(), source: 'file', name: file.name, columns, rows, meta: json.meta || {} };
      if (activate) appendDataset(nextData);
      else setDatasets((prev) => prev.concat([nextData]));
      setError('');
      return true;
    } catch (err) {
      setError(err && err.message ? err.message : String(err));
      return false;
    } finally {
      setBusy('');
    }
  }, [t, appendDataset, nextDatasetId]);

  const onFilePicked = useCallback(async (e) => {
    const files = Array.from((e.target.files) || []);
    e.target.value = '';
    if (!files.length) return;
    let lastId = null;
    for (let i = 0; i < files.length; i++) {
      const ok = await loadFile(files[i], i === files.length - 1);
      if (ok) lastId = files[i];
    }
    void lastId;
  }, [loadFile]);

  const onNewTable = useCallback(() => {
    const table = makeEmptyTable();
    const n = datasets.length + 1;
    let name = '空表格 ' + n;
    while (datasets.some((d) => d.name === name)) name = '空表格 ' + (++datasetSeq.current + n);
    const ds = { ...table, id: nextDatasetId(), name };
    appendDataset(ds);
    setError('');
  }, [datasets, appendDataset, nextDatasetId]);

  const onRemoveDataset = useCallback((id) => {
    setDatasets((prev) => {
      const remaining = prev.filter((d) => d.id !== id);
      if (activeId === id) {
        const next = remaining[0] || null;
        setActiveId(next ? next.id : null);
        setResult(null);
        resetScopedState();
        if (next) {
          setMapping(defaultMapping(next.columns, columnTypesOf(next.columns, next.rows)));
          setMappingTouched(false);
        }
      }
      return remaining;
    });
  }, [activeId, resetScopedState]);

  const onRenameDataset = useCallback((id, name) => {
    setDatasets((prev) => prev.map((d) => (d.id === id ? { ...d, name: name || d.name } : d)));
  }, []);

  const onCell = useCallback((r, c, value) => {
    updateActiveData((prev) => {
      if (!prev || prev.source !== 'table') return prev;
      const rows = prev.rows.slice();
      const row = rows[r].slice();
      row[c] = value;
      rows[r] = row;
      return { ...prev, rows };
    });
  }, [updateActiveData]);

  const onRename = useCallback((index, nextName) => {
    updateActiveData((prev) => {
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
    setCustom((c) => {
      const current = data && data.columns ? data.columns : [];
      const oldName = current[index];
      if (!oldName || current.filter((n) => n === oldName).length !== 1) return c;
      if (!c.series || c.series[oldName] === undefined) return c;
      const nextSeries = { ...c.series };
      nextSeries[nextName] = nextSeries[oldName];
      delete nextSeries[oldName];
      return { ...c, series: nextSeries };
    });
  }, [data, updateActiveData]);

  const onAddRow = useCallback(() => {
    updateActiveData((prev) => {
      if (!prev) return prev;
      return { ...prev, rows: prev.rows.concat([prev.columns.map(() => '')]) };
    });
  }, [updateActiveData]);

  const onAddCol = useCallback(() => {
    updateActiveData((prev) => {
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
  }, [updateActiveData]);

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

  // 散点图没有“无 marker”选项，切到散点图时把 none 复位为自动
  useEffect(() => {
    if (chartType === 'scatter') {
      setCustom((c) => (c.marker === 'none' ? { ...c, marker: 'auto' } : c));
    }
  }, [chartType]);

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
    const hiddenSeriesKeys = seriesKeysFor({ data, selEff, scopedCols, chartType, yColumns, useSeqY });
    const seriesPayload = {};
    for (const key of hiddenSeriesKeys) {
      const cfg = custom.series && custom.series[key];
      if (cfg && Object.keys(cfg).length) seriesPayload[key] = cfg;
    }
    const customPayload = {
      xLabel: custom.xLabel,
      yLabel: custom.yLabel,
      title: custom.title,
      titlePosition: custom.titlePosition,
      legendPosition: custom.legendPosition,
      marker: (chartType === 'line' || chartType === 'scatter') ? custom.marker : 'auto',
      series: seriesPayload,
    };
    try {
      const { res, json } = await postJson(RENDER_ROUTE, {
        chartType,
        columns: data.columns,
        rows: data.rows,
        xColumn,
        yColumns,
        selection: selectionPayload(selection, data.rows.length, data.columns.length),
        sequence,
        custom: customPayload,
      });
      if (!res.ok || !json || !json.ok) throw new Error((json && json.message) || ('HTTP ' + res.status));
      setResult({ ...json, label: chart ? chart.label : chartType, key: Date.now() });
    } catch (err) {
      setError(err && err.message ? err.message : String(err));
    } finally {
      setBusy('');
    }
  }, [data, busy, chartType, mapping, types, selection, seqX, seqY, custom, t]);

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
    const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
    if (!files.length) return;
    void (async () => {
      for (let i = 0; i < files.length; i++) {
        await loadFile(files[i], i === files.length - 1);
      }
    })();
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

  let customUi = null;
  if (data && selEff) {
    const markerChart = chartType === 'line' || chartType === 'scatter';
    const showLegend = chartType !== 'heatmap';
    const seqYOn = allowSeqY && seqY.enabled;
    const seriesKeys = seriesKeysFor({
      data, selEff, scopedCols, chartType, yColumns: mapping.yColumns, useSeqY: seqYOn,
    });
    const markerOpts = MARKER_OPTIONS.filter(([id]) => id !== 'none' || chartType !== 'scatter');
    const setCustomField = (key, value) => setCustom((c) => ({ ...c, [key]: value }));
    const updateSeriesField = (key, field, value) => setCustom((c) => {
      const prev = ((c.series || {})[key]) || {};
      const next = { ...prev };
      if (value === '' || value === null || value === undefined) delete next[field];
      else next[field] = value;
      const series = { ...(c.series || {}) };
      if (Object.keys(next).length) series[key] = next;
      else delete series[key];
      return { ...c, series };
    });
    const clearSeries = (key) => setCustom((c) => {
      const series = { ...(c.series || {}) };
      delete series[key];
      return { ...c, series };
    });
    const copySeriesStyle = (sourceKey, targetKey) => setCustom((c) => {
      const src = { ...(((c.series || {})[sourceKey]) || {}) };
      delete src.label;
      const series = { ...(c.series || {}) };
      const targets = targetKey === '__all__' ? seriesKeys.filter((k) => k !== sourceKey) : [targetKey];
      for (const k of targets) {
        const existing = series[k] || {};
        const next = {};
        if (existing.label) next.label = existing.label;
        Object.assign(next, src);
        if (Object.keys(next).length) series[k] = next;
        else delete series[k];
      }
      return { ...c, series };
    });
    const customSeriesCount = seriesKeys.filter((k) => {
      const cfg = custom.series && custom.series[k];
      return cfg && Object.keys(cfg).length > 0;
    }).length;
    const allExpanded = seriesKeys.length > 0 && seriesKeys.every((k) => Boolean(openSeriesMap[k]));
    const isLine = chartType === 'line' || chartType === 'area';
    const isScatter = chartType === 'scatter';
    const isBar = chartType === 'bar';
    const isHist = chartType === 'hist';
    const isBox = chartType === 'box' || chartType === 'violin';

    const seriesSection = seriesKeys.length ? h('div', { className: 'sp-series-block', 'data-series-list': '1' },
      h('div', { className: 'sp-series-toolbar' },
        h('div', { className: 'sp-series-toolbar-title' },
          h('span', null, t('seriesStyleTitle')),
          h('span', { className: 'sp-tag', 'data-series-count': customSeriesCount },
            t('seriesStyleCount', { total: seriesKeys.length, custom: customSeriesCount })),
        ),
        h('div', { className: 'sp-series-actions' },
          h('button', {
            type: 'button', className: 'sp-btn sp-btn-xs', 'data-series-expand-all': '1',
            onClick: () => setOpenSeriesMap(allExpanded ? {} : Object.fromEntries(seriesKeys.map((k) => [k, true]))),
          }, allExpanded ? t('seriesCollapseAll') : t('seriesExpandAll')),
          h('button', {
            type: 'button', className: 'sp-btn sp-btn-xs', 'data-series-reset-all': '1',
            disabled: customSeriesCount === 0,
            onClick: () => { setCustom((c) => ({ ...c, series: {} })); setCopyTargets({}); },
          }, t('seriesResetAll')),
        ),
      ),
      h('div', { className: 'sp-muted' }, t('seriesStyleHint')),
      h('div', { className: 'sp-list' }, seriesKeys.map((key, idx) => {
        const style = resolveSeriesStyle(custom, idx, key);
        const cfg = style.cfg;
        const isCustom = Object.keys(cfg).length > 0;
        const open = Boolean(openSeriesMap[key]);
        const effectiveMarker = (isScatter && style.marker === 'none') ? 'o' : style.marker;
        const glyph = effectiveMarker === 'none' ? '—' : (MARKER_GLYPH[effectiveMarker] || '●');
        const lineStyleLabel = t((LINE_STYLE_OPTIONS.find(([v]) => v === style.lineStyle) || ['', 'lineStyleSolid'])[1]);
        const markerSelectVal = (isScatter && cfg.marker === 'none') ? '' : (cfg.marker || '');
        const otherKeys = seriesKeys.filter((k) => k !== key);
        const savedCopyTarget = copyTargets[key];
        const copyTarget = savedCopyTarget && (savedCopyTarget === '__all__' || otherKeys.includes(savedCopyTarget))
          ? savedCopyTarget : '__all__';
        const controls = [];
        controls.push(h(StyleColorField, {
          key: 'color', t, label: t('seriesColor'),
          value: cfg.color || '', fallback: style.fallbackColor,
          onChange: (v) => updateSeriesField(key, 'color', v), dataAttr: 'color',
        }));
        if (isLine) {
          controls.push(h(StyleNumberInput, {
            key: 'lineWidth', label: t('seriesLineWidth'),
            value: cfg.lineWidth != null ? cfg.lineWidth : null,
            min: 0.5, max: 6, step: 0.1, fallback: 1.8,
            onChange: (v) => updateSeriesField(key, 'lineWidth', v), dataAttr: 'line-width',
          }));
          controls.push(h(StyleSelect, {
            key: 'lineStyle', label: t('seriesLineStyle'),
            value: cfg.lineStyle || '',
            options: LINE_STYLE_OPTIONS.map(([v, k]) => [v, t(k)]),
            onChange: (v) => updateSeriesField(key, 'lineStyle', v), dataAttr: 'line-style',
          }));
        }
        if (isLine || isScatter) {
          controls.push(h(StyleSelect, {
            key: 'marker', label: t('seriesMarker'),
            value: markerSelectVal,
            options: [['', t('seriesMarkerAuto')]].concat(
              markerOpts.filter(([id]) => id !== 'auto').map(([id, k]) => [id, t(k)]),
            ),
            onChange: (v) => updateSeriesField(key, 'marker', v), dataAttr: 'marker',
          }));
          controls.push(h(StyleNumberInput, {
            key: 'markerSize', label: isScatter ? t('seriesPointSize') : t('seriesMarkerSize'),
            value: cfg.markerSize != null ? cfg.markerSize : null,
            min: 1.5, max: 18, step: 0.2, fallback: isScatter ? 6.5 : 4.6,
            onChange: (v) => updateSeriesField(key, 'markerSize', v), dataAttr: 'marker-size',
          }));
        }
        if (isLine || isScatter || isBar || isHist) {
          controls.push(h(StyleNumberInput, {
            key: 'alpha', label: t('seriesAlpha'),
            value: cfg.alpha != null ? cfg.alpha : null,
            min: 0.05, max: 1, step: 0.05,
            fallback: isScatter ? 0.86 : (isHist ? 0.26 : 1),
            onChange: (v) => updateSeriesField(key, 'alpha', v), dataAttr: 'alpha',
          }));
        }
        if (chartType === 'area') {
          controls.push(h(StyleNumberInput, {
            key: 'fillAlpha', label: t('seriesFillAlpha'),
            value: cfg.fillAlpha != null ? cfg.fillAlpha : null,
            min: 0.05, max: 0.8, step: 0.05, fallback: 0.16,
            onChange: (v) => updateSeriesField(key, 'fillAlpha', v), dataAttr: 'fill-alpha',
          }));
        }
        if (isScatter || isBar || isHist) {
          controls.push(h(StyleColorField, {
            key: 'edgeColor', t, label: t('seriesEdgeColor'),
            value: cfg.edgeColor || '',
            fallback: isBar ? '#ffffff' : style.color,
            onChange: (v) => updateSeriesField(key, 'edgeColor', v), dataAttr: 'edge-color',
          }));
          controls.push(h(StyleNumberInput, {
            key: 'edgeWidth', label: t('seriesEdgeWidth'),
            value: cfg.edgeWidth != null ? cfg.edgeWidth : null,
            min: 0, max: 4, step: 0.1, fallback: isHist ? 1.5 : (isBar ? 0.5 : 0),
            onChange: (v) => updateSeriesField(key, 'edgeWidth', v), dataAttr: 'edge-width',
          }));
        }
        if (isBox) controls.push(h('div', { key: 'boxNote', className: 'sp-muted' }, t('seriesBoxNote')));

        return h('div', {
          key, className: 'sp-series-card' + (open ? ' is-open' : ''),
          'data-series-card': key,
        },
          h('div', { className: 'sp-series-head' },
            h(SeriesPreview, { chartType, style, glyph }),
            h('span', { className: 'sp-series-key', title: key }, key),
            h('input', {
              className: 'sp-text-input sp-series-name', type: 'text', maxLength: 80,
              'data-series-name': key,
              placeholder: t('seriesNamePlaceholder', { name: key }),
              value: cfg.label || '',
              onChange: (e) => updateSeriesField(key, 'label', e.target.value),
            }),
            h('div', { className: 'sp-series-summary' },
              h('span', { className: 'sp-series-dot', style: { background: style.color } }),
              h('span', null, cfg.color || t('seriesAutoColor')),
              isLine ? h('span', null, style.lineWidth + ' pt') : null,
              isLine ? h('span', null, lineStyleLabel) : null,
              (isLine || isScatter) ? h('span', null, glyph + ' ' +
                (cfg.markerSize != null ? cfg.markerSize : (isScatter ? 6.5 : 4.6)) + ' pt') : null,
              isCustom ? h('span', { className: 'sp-tag' }, t('seriesCustomTag')) : null,
            ),
            h('button', {
              type: 'button', className: 'sp-btn sp-btn-xs', 'data-series-toggle': key,
              'aria-expanded': open,
              onClick: () => setOpenSeriesMap((m) => ({ ...m, [key]: !m[key] })),
            }, open ? t('seriesCollapse') : t('seriesEdit')),
          ),
          open ? h('div', { className: 'sp-series-panel', 'data-series-panel': key },
            h('div', { className: 'sp-style-grid' }, controls),
            h('div', { className: 'sp-series-foot' },
              h('button', {
                type: 'button', className: 'sp-btn sp-btn-xs', 'data-series-reset': key,
                disabled: !isCustom,
                onClick: () => clearSeries(key),
              }, t('seriesReset')),
              otherKeys.length ? h('div', { className: 'sp-copy-row' },
                h('span', null, t('seriesCopy')),
                h('select', {
                  className: 'sp-select sp-select-sm', 'data-copy-target': key,
                  value: copyTarget,
                  onChange: (e) => setCopyTargets((m) => ({ ...m, [key]: e.target.value })),
                },
                  h('option', { value: '__all__' }, t('seriesCopyAll')),
                  otherKeys.map((k) => h('option', { key: k, value: k }, k)),
                ),
                h('button', {
                  type: 'button', className: 'sp-btn sp-btn-xs', 'data-copy-btn': key,
                  onClick: () => copySeriesStyle(key, copyTarget),
                }, t('seriesCopyBtn')),
              ) : null,
            ),
          ) : null,
        );
      })),
    ) : null;

    customUi = h('div', { className: 'sp-custom-grid', 'data-custom-grid': '1' },
      h('div', { className: 'sp-card-title', style: { fontSize: 13 } }, t('customizeTitle')),
      h('div', { className: 'sp-custom-row' },
        h('label', { className: 'sp-custom-field' },
          h('span', null, t('customTitle')),
          h('input', {
            className: 'sp-text-input', type: 'text', maxLength: 80,
            'data-custom': 'title',
            placeholder: t('customTitlePlaceholder'),
            value: custom.title,
            onChange: (e) => setCustomField('title', e.target.value),
          }),
        ),
        h('label', { className: 'sp-custom-field' },
          h('span', null, t('customTitlePos')),
          h('select', {
            className: 'sp-select sp-select-sm',
            'data-custom': 'title-position',
            value: custom.titlePosition,
            onChange: (e) => setCustomField('titlePosition', e.target.value),
          }, TITLE_POS_OPTIONS.map(([value, key]) => h('option', { key: value, value }, t(key)))),
        ),
      ),
      h('div', { className: 'sp-custom-row' },
        h('label', { className: 'sp-custom-field' },
          h('span', null, t('customXLabel')),
          h('input', {
            className: 'sp-text-input', type: 'text', maxLength: 80,
            'data-custom': 'x-label',
            placeholder: t('customXPlaceholder'),
            value: custom.xLabel,
            onChange: (e) => setCustomField('xLabel', e.target.value),
          }),
        ),
        h('label', { className: 'sp-custom-field' },
          h('span', null, t('customYLabel')),
          h('input', {
            className: 'sp-text-input', type: 'text', maxLength: 80,
            'data-custom': 'y-label',
            placeholder: t('customYPlaceholder'),
            value: custom.yLabel,
            onChange: (e) => setCustomField('yLabel', e.target.value),
          }),
        ),
      ),
      showLegend || markerChart ? h('div', { className: 'sp-custom-row' },
        showLegend ? h('label', { className: 'sp-custom-field' },
          h('span', null, t('customLegend')),
          h('select', {
            className: 'sp-select sp-select-sm',
            'data-custom': 'legend-position',
            value: custom.legendPosition,
            onChange: (e) => setCustomField('legendPosition', e.target.value),
          }, LEGEND_POS_OPTIONS.map(([value, key]) => h('option', { key: value, value }, t(key)))),
        ) : null,
        markerChart ? h('label', { className: 'sp-custom-field' },
          h('span', null, t('customMarker')),
          h('select', {
            className: 'sp-select sp-select-sm',
            'data-custom': 'marker',
            value: custom.marker,
            onChange: (e) => setCustomField('marker', e.target.value),
          }, markerOpts.map(([value, key]) => h('option', { key: value, value }, t(key)))),
        ) : null,
      ) : null,
      seriesSection,
    );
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
        datasets.length > 0 ? h('span', { className: 'sp-tag' }, datasets.length + ' 数据源') : null,
      ),
      h('input', { ref: fileRef, type: 'file', accept: FILE_ACCEPT, multiple: true, style: { display: 'none' }, onChange: onFilePicked }),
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
        envInstalling && envSetup.probes && envSetup.probes.length ? h('div', { className: 'sp-muted', 'data-env-probes': '1' },
          t('envProbeLabel') + envSetup.probes.map((p, i) => p.label + (p.ok
            ? ' ' + p.ms + ' ms' + (i === 0 ? t('envProbeFastest') : '')
            : ' ' + t('envProbeFail'))).join(' · '),
        ) : null,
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
          datasets.length > 1 || data ? h('div', { className: 'sp-source-bar', 'data-source-list': '1' },
            datasets.map((ds) => h('div', { key: ds.id, className: 'sp-source-chip' + (ds.id === activeId ? ' is-active' : '') },
              h('button', {
                type: 'button', className: 'sp-source-pick', title: ds.name,
                onClick: () => activateDataset(ds.id),
              }, ds.name),
              h('button', {
                type: 'button', className: 'sp-source-x', title: t('composeRemoveDataset'), 'aria-label': t('composeRemoveDataset'),
                onClick: () => { if (datasets.length > 1) onRemoveDataset(ds.id); },
                disabled: datasets.length <= 1,
              }, '×'),
            )),
          ) : null,
          h('div', { className: 'sp-source-rename' },
            h('span', { className: 'sp-muted' }, t('composeRenameHint')),
            h('input', {
              className: 'sp-text-input sp-source-name-input', type: 'text', maxLength: 80,
              value: data.name || '', 'data-dataset-name': data.id,
              onChange: (e) => onRenameDataset(data.id, e.target.value),
            }),
          ),
          data.source === 'table'
            ? h(EditableTable, { data, types, t, onCell, onRename })
            : h(ReadOnlyTable, { data, t }),
          data.source === 'table' ? h('div', { className: 'sp-table-actions' },
            h('button', { className: 'sp-btn', onClick: onAddRow }, t('addRow')),
            h('button', { className: 'sp-btn', onClick: onAddCol }, t('addCol')),
          ) : h('div', { className: 'sp-muted' }, t('fileHint')),
        ),
        tab !== 'compose' ? selectionUi : null,
        h('div', { className: 'sp-tabs', role: 'tablist' },
          h('button', {
            type: 'button', role: 'tab', className: 'sp-tab' + (tab === 'auto' ? ' is-active' : ''),
            'aria-selected': tab === 'auto', 'data-tab': 'auto', onClick: () => setTab('auto'),
          }, t('tabAuto')),
          h('button', {
            type: 'button', role: 'tab', className: 'sp-tab' + (tab === 'compose' ? ' is-active' : ''),
            'aria-selected': tab === 'compose', 'data-tab': 'compose', onClick: () => setTab('compose'),
          }, t('tabCompose')),
          h('button', {
            type: 'button', role: 'tab', className: 'sp-tab' + (tab === 'sandbox' ? ' is-active' : ''),
            'aria-selected': tab === 'sandbox', 'data-tab': 'sandbox', onClick: () => setTab('sandbox'),
          }, t('tabSandbox')),
        ),
        tab === 'compose' ? h(ComposerTab, {
          t, datasets, busy, error, setError,
          onPickFile, onNewTable, onRenameDataset, onRemoveDataset,
        }) : tab === 'auto' ? h(React.Fragment, null,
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
            customUi,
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
      h('div', { className: 'sp-cleanup', 'data-cleanup': '1' },
        h('div', { className: 'sp-cleanup-head' },
          h('div', null,
            h('strong', null, t('cleanupTitle')),
            ' · ',
            h('span', { className: 'sp-muted' }, t('cleanupNote')),
          ),
          !cleanOpen ? h('button', {
            type: 'button',
            className: 'sp-btn',
            'data-cleanup-start': '1',
            disabled: cleanBusy || envInstalling || busy !== '',
            onClick: () => { setCleanMsg(''); setCleanOpen(true); },
          }, cleanBusy ? t('cleanupBusy') : t('cleanupBtn')) : null,
        ),
        env && env.dataDir ? h('div', { className: 'sp-cleanup-path', 'data-cleanup-path': '1' }, env.dataDir) : null,
        cleanOpen ? h('div', { 'data-cleanup-confirm': '1' },
          h('div', { style: { marginBottom: 6 } }, envInstalling
            ? t('cleanupRunning')
            : t('cleanupConfirmNote')),
          h('div', { className: 'sp-cleanup-actions' },
            h('button', {
              type: 'button',
              className: 'sp-btn sp-btn-primary',
              'data-cleanup-confirm-btn': '1',
              disabled: cleanBusy || envInstalling || busy !== '',
              onClick: () => { void doCleanup(); },
            }, cleanBusy ? t('cleanupBusy') : t('cleanupConfirm')),
            h('button', {
              type: 'button',
              className: 'sp-btn',
              disabled: cleanBusy,
              onClick: () => setCleanOpen(false),
            }, t('cleanupCancel')),
            cleanBusy ? h('span', { className: 'sp-spinner', 'aria-hidden': true }) : null,
          ),
        ) : null,
        cleanMsg ? h('div', { className: 'sp-muted', 'data-cleanup-msg': '1' }, cleanMsg) : null,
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