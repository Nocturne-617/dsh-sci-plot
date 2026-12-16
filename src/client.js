import React from 'react';

const { useCallback, useEffect, useMemo, useRef, useState } = React;
const h = React.createElement;

const PANEL_ID = 'sci-plot';
const NS = 'sciPlot';
const ENV_ROUTE = 'api/sci-plot/env';
const SETUP_ROUTE = 'api/sci-plot/setup';
const PARSE_ROUTE = 'api/sci-plot/parse';
const RENDER_ROUTE = 'api/sci-plot/render';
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
};

// 面板样式抽成常量，视觉核对脚本可以直接复用同一份 CSS
export const PANEL_CSS = [
  '.sp-root{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}',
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

/* ---------------------------- 主页面 ---------------------------- */

function SciPlotPage({ t }) {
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
  const fileRef = useRef(null);

  const types = useMemo(() => (data ? columnTypesOf(data.columns, data.rows) : []), [data]);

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

  const onFilePicked = useCallback(async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const lower = file.name.toLowerCase();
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
      setError('');
    } catch (err) {
      setError(err && err.message ? err.message : String(err));
    } finally {
      setBusy('');
    }
  }, [t]);

  const onNewTable = useCallback(() => {
    const table = makeEmptyTable();
    setData(table);
    const nextTypes = columnTypesOf(table.columns, table.rows);
    setMapping(defaultMapping(table.columns, nextTypes));
    setMappingTouched(false);
    setResult(null);
    setError('');
  }, []);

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

  const onRender = useCallback(async () => {
    if (!data || busy) return;
    const rows = data.rows.filter((r) => r.some((c) => cellText(c).trim() !== ''));
    if (!rows.length) { setError(t('errEmptyTable')); return; }
    const chart = CHART_MAP[chartType];
    let xColumn = null;
    let yColumns = [];
    if (chartType === 'heatmap') {
      yColumns = [];
    } else {
      yColumns = mapping.yColumns.filter((c) => data.columns.includes(c));
      if (!yColumns.length) { setError(t('errPickY')); return; }
      if (chartType === 'hist') {
        xColumn = null;
      } else if (chartType === 'box' || chartType === 'violin') {
        const gi = data.columns.indexOf(mapping.groupColumn);
        xColumn = gi >= 0 && types[gi] !== 'number' ? mapping.groupColumn : null;
      } else {
        xColumn = data.columns.includes(mapping.xColumn) ? mapping.xColumn : null;
        if (!xColumn) { setError(t('errPickX')); return; }
      }
    }
    setBusy('render');
    setError('');
    try {
      const { res, json } = await postJson(RENDER_ROUTE, {
        chartType, columns: data.columns, rows, xColumn, yColumns,
      });
      if (!res.ok || !json || !json.ok) throw new Error((json && json.message) || ('HTTP ' + res.status));
      setResult({ ...json, label: chart ? chart.label : chartType, key: Date.now() });
    } catch (err) {
      setError(err && err.message ? err.message : String(err));
    } finally {
      setBusy('');
    }
  }, [data, busy, chartType, mapping, types, t]);

  /* ---------- 映射区域 ---------- */
  let mappingUi = null;
  if (data) {
    const numericCols = data.columns.filter((_, i) => types[i] === 'number');
    const yChecked = mapping.yColumns;
    if (chartType === 'heatmap') {
      mappingUi = h('div', { className: 'sp-mapping' },
        h('div', { className: 'sp-muted' }, t('heatmapHint')),
      );
    } else {
      let xField = null;
      if (chartType === 'box' || chartType === 'violin') {
        const groupOpts = data.columns.filter((_, i) => types[i] !== 'number');
        const groupVal = groupOpts.includes(mapping.groupColumn) ? mapping.groupColumn : '';
        xField = h('div', { className: 'sp-field' },
          h('span', { className: 'sp-field-label' }, t('groupColumn')),
          h('select', {
            className: 'sp-select',
            value: groupVal,
            onChange: (e) => { setMappingTouched(true); setMapping((m) => ({ ...m, groupColumn: e.target.value })); },
          },
            h('option', { value: '' }, t('groupNone')),
            groupOpts.map((c) => h('option', { key: c, value: c }, c)),
          ),
        );
      } else if (chartType !== 'hist') {
        const xVal = data.columns.includes(mapping.xColumn) ? mapping.xColumn : '';
        xField = h('div', { className: 'sp-field' },
          h('span', { className: 'sp-field-label' }, t('xColumn')),
          h('select', {
            className: 'sp-select',
            value: xVal,
            onChange: (e) => { setMappingTouched(true); setMapping((m) => ({ ...m, xColumn: e.target.value })); },
          },
            xVal === '' ? h('option', { value: '' }, '—') : null,
            data.columns.map((c) => h('option', { key: c, value: c }, c)),
          ),
        );
      }
      const chips = data.columns.map((c, i) => {
        const on = yChecked.includes(c);
        const isNum = types[i] === 'number';
        return h('label', {
          key: c + '#' + i,
          className: 'sp-chip' + (on ? ' is-on' : '') + (isNum ? '' : ' is-text'),
          title: isNum ? t('typeNumber') : t('typeText'),
        },
          h('input', { type: 'checkbox', checked: on, onChange: () => toggleY(c) }),
          h('span', null, c),
        );
      });
      mappingUi = h('div', { className: 'sp-mapping' },
        xField,
        h('div', { className: 'sp-field' },
          h('span', { className: 'sp-field-label' }, t('yColumns')),
          h('div', { className: 'sp-chips' }, chips.length ? chips : h('span', { className: 'sp-muted' }, '—')),
        ),
        chartType === 'hist' ? h('div', { className: 'sp-muted' }, t('histYHint')) : null,
        numericCols.length === 0 ? h('div', { className: 'sp-muted' }, t('noNumericHint')) : null,
      );
    }
  }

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

  return h('div', { className: 'sp-root' },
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
      ),
    ),
  );
}

export const inject = ['slots', 'locale', 'layout'];

export function apply(ctx) {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'sci-plot: dictionaries');
  const bind = ctx.locale.bind(NS);
  ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    locale: NS,
  }, function MainPanel() {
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
    return h(SciPlotPage, { t: tFn });
  })), 'sci-plot: main panel');
  ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 27,
    label: () => (typeof bind === 'function' ? bind('panel') : zh.panel),
    locale: NS,
  }, PanelIcon)), 'sci-plot: sidebar entry');
}