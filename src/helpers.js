import React from 'react';
const { useCallback, useEffect, useMemo, useRef, useState } = React;
const h = React.createElement;
import {
  CHART_TYPES, CHART_MAP, TITLE_POS_OPTIONS, LEGEND_POS_OPTIONS, MARKER_OPTIONS,
  SERIES_PALETTE, SERIES_DEFAULT_MARKERS, MARKER_GLYPH, LINE_STYLE_OPTIONS, DASH_ARRAY, HEX_COLOR_RE,
  PREVIEW_ROW_LIMIT, EDIT_ROW_INIT, EDIT_COL_INIT, FILE_ACCEPT, FILE_EXTS, MAX_FILE_BYTES,
  PANEL_ID, NS, ENV_ROUTE, SETUP_ROUTE, CLEANUP_ROUTE, PARSE_ROUTE, RENDER_ROUTE, COMPOSE_ROUTE, SANDBOX_ROUTE,
} from './constants.js';

export const NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

export function cellText(v) {
  return v === undefined || v === null ? '' : String(v);
}

export function inferColumnType(rows, colIndex) {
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

export function columnTypesOf(columns, rows) {
  return columns.map((_, i) => inferColumnType(rows, i));
}

/** 列名像时间/序号时优先作横轴（大小写不敏感；中文子串另判）。 */
const TIME_INDEX_NAME_RE = /^(time|t|timestamp|date|datetime|index|idx|i|x|序号|时间|日期|索引|编号)$/i;

export function looksLikeTimeOrIndexName(name) {
  const s = String(name || '').trim();
  if (!s) return false;
  if (TIME_INDEX_NAME_RE.test(s)) return true;
  return /时间|序号|索引|日期/.test(s);
}

/** 数值列是否近似单调（允许相等；至少 2 个有效值才判定）。 */
export function isMonotonicNumeric(rows, colIndex) {
  const vals = [];
  const limit = Math.min(rows.length, 2000);
  for (let i = 0; i < limit; i++) {
    const s = cellText(rows[i] ? rows[i][colIndex] : '').trim();
    if (s === '') continue;
    if (!NUMBER_RE.test(s)) return false;
    vals.push(Number(s));
  }
  if (vals.length < 2) return false;
  let nonDec = true;
  let nonInc = true;
  for (let i = 1; i < vals.length; i++) {
    if (vals[i] < vals[i - 1]) nonDec = false;
    if (vals[i] > vals[i - 1]) nonInc = false;
  }
  return nonDec || nonInc;
}

/**
 * 默认数据映射：优先时间/序号类数值列或单调数值列作横轴；
 * 折线类场景不再默认把低基数文本列当横轴（文本列仍可作分组列，用户可手动改）。
 */
export function defaultMapping(columns, types, rows) {
  const rowData = Array.isArray(rows) ? rows : [];
  const numeric = columns.filter((_, i) => types[i] === 'number');
  const cats = columns.filter((_, i) => types[i] !== 'number');
  let xColumn = '';
  for (let i = 0; i < columns.length; i++) {
    if (types[i] === 'number' && looksLikeTimeOrIndexName(columns[i])) {
      xColumn = columns[i];
      break;
    }
  }
  if (!xColumn && rowData.length && columns.length) {
    if (types[0] === 'number' && isMonotonicNumeric(rowData, 0)) xColumn = columns[0];
    if (!xColumn) {
      for (let i = 0; i < columns.length; i++) {
        if (types[i] === 'number' && isMonotonicNumeric(rowData, i)) {
          xColumn = columns[i];
          break;
        }
      }
    }
  }
  if (!xColumn && numeric.length) xColumn = numeric[0];
  if (!xColumn) xColumn = columns[0] || '';
  let yColumns = numeric.filter((c) => c !== xColumn);
  if (!yColumns.length) yColumns = numeric.slice();
  const groupColumn = cats[0] || '';
  return { xColumn, yColumns, groupColumn };
}

/** 空表格且所有单元格未填写时，导入文件可替换它（避免留下幽灵数据源）。 */
export function isBlankEmptyTable(ds) {
  if (!ds || ds.source !== 'table') return false;
  const rows = ds.rows || [];
  if (!rows.length) return true;
  return rows.every((row) => (row || []).every((c) => cellText(c).trim() === ''));
}

export function sameList(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export function makeEmptyTable() {
  const columns = Array.from({ length: EDIT_COL_INIT }, (_, i) => '列' + (i + 1));
  const rows = Array.from({ length: EDIT_ROW_INIT }, () => columns.map(() => ''));
  return { source: 'table', name: '未命名表格', columns, rows, meta: { kind: 'table' } };
}

export function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function postJson(route, body) {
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

export function PanelIcon({ size }) {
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

export function ReadOnlyTable({ data, t }) {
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

export function EditableTable({ data, types, t, onCell, onRename }) {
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

export const SEQ_X_CHARTS = ['line', 'scatter', 'bar', 'area'];

export function defaultSelection() {
  return { orientation: 'columns', rowStart: '', rowEnd: '', colStart: '', colEnd: '' };
}

export function blankSequence() {
  return { enabled: false, kind: 'arithmetic', start: '0', param: '1' };
}

export function blankCustom() {
  return {
    xLabel: '', yLabel: '', title: '', titlePosition: 'center',
    legendPosition: 'auto', marker: 'auto', series: {},
    fontSize: '', showGrid: false,
    xMin: '', xMax: '', yMin: '', yMax: '',
    errorBarStyle: 'sd', errorBarCapsize: '', errorBarLineWidth: '', errorBarColor: '',
  };
}


export const SCHEME_STORAGE_KEY = 'dsh-sci-plot.schemes.v1';
export const SCHEME_MAX = 20;

export function sanitizeExportBase(name, fallback) {
  let s = String(name == null ? '' : name).trim();
  s = s.replace(/[\\/:*?"<>|]/g, '_').replace(/\.+$/g, '');
  if (!s) s = fallback || '科研图';
  return s.slice(0, 80);
}

export function parseRatioList(text, expected) {
  const raw = String(text == null ? '' : text).trim();
  if (!raw) return null;
  const parts = raw.split(/[,，\s]+/).filter(Boolean);
  if (parts.length !== expected) return null;
  const nums = [];
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isFinite(n) || n <= 0) return null;
    nums.push(n);
  }
  return nums;
}

export function loadSchemes() {
  try {
    const raw = localStorage.getItem(SCHEME_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s) => s && typeof s === 'object' && s.id && s.name && s.kind && s.payload).slice(0, SCHEME_MAX);
  } catch {
    return [];
  }
}

export function persistSchemes(list) {
  localStorage.setItem(SCHEME_STORAGE_KEY, JSON.stringify(list.slice(0, SCHEME_MAX)));
}

export function AdvancedSettingsFields({ t, custom, onPatch, showErrorBar }) {
  const field = (label, key, opts = {}) => h('label', { className: 'sp-custom-field' },
    h('span', null, label),
    h('input', {
      className: 'sp-text-input',
      type: opts.type || 'number',
      step: opts.step || 'any',
      min: opts.min, max: opts.max,
      'data-adv': key,
      placeholder: opts.placeholder || '',
      value: custom[key] == null ? '' : custom[key],
      onChange: (e) => onPatch({ [key]: e.target.value }),
    }),
  );
  return h('details', { className: 'sp-advanced', 'data-advanced': '1' },
    h('summary', null, t('advancedTitle')),
    h('div', { className: 'sp-muted', style: { marginTop: 6 } }, t('advancedHint')),
    h('div', { className: 'sp-custom-row' },
      field(t('advFontSize'), 'fontSize', { min: 6, max: 24, step: 0.5, placeholder: '11' }),
      h('label', { className: 'sp-custom-field' },
        h('span', null, t('advShowGrid')),
        h('input', {
          type: 'checkbox', 'data-adv': 'showGrid',
          checked: !!custom.showGrid,
          onChange: (e) => onPatch({ showGrid: e.target.checked }),
        }),
      ),
    ),
    h('div', { className: 'sp-custom-row' },
      field(t('advXMin'), 'xMin'), field(t('advXMax'), 'xMax'),
      field(t('advYMin'), 'yMin'), field(t('advYMax'), 'yMax'),
    ),
    showErrorBar ? h('div', { className: 'sp-custom-row' },
      h('label', { className: 'sp-custom-field' },
        h('span', null, t('advErrorBar')),
        h('select', {
          className: 'sp-select sp-select-sm', 'data-adv': 'errorBarStyle',
          value: custom.errorBarStyle === 'none' ? 'none' : 'sd',
          onChange: (e) => onPatch({ errorBarStyle: e.target.value }),
        },
          h('option', { value: 'sd' }, t('advErrorBarSd')),
          h('option', { value: 'none' }, t('advErrorBarNone')),
        ),
      ),
      field(t('advErrorBarCap'), 'errorBarCapsize', { min: 0, max: 12, step: 0.1, placeholder: '3.2' }),
      field(t('advErrorBarWidth'), 'errorBarLineWidth', { min: 0.4, max: 4, step: 0.05, placeholder: '1.15' }),
      h('label', { className: 'sp-custom-field' },
        h('span', null, t('advErrorBarColor')),
        h('input', {
          className: 'sp-text-input', type: 'text', maxLength: 7, placeholder: '#333333',
          'data-adv': 'errorBarColor',
          value: custom.errorBarColor || '',
          onChange: (e) => onPatch({ errorBarColor: e.target.value }),
        }),
      ),
    ) : null,
  );
}

export function isNumericText(s) {
  const t = cellText(s).trim();
  if (t === '') return false;
  return NUMBER_RE.test(t);
}

// 与 Worker 的 transform_rows 保持一致的按行系列名推导
export function deriveRowLabels(data, selEff, scopedCols) {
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

export function uniqueSyntheticName(existing) {
  const set = new Set(existing.map((c) => String(c)));
  let name = '生成数列';
  let k = 2;
  while (set.has(name)) { name = '生成数列_' + k; k++; }
  return name;
}

export function seriesKeysFor({ data, selEff, scopedCols, chartType, yColumns, useSeqY }) {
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
export function composeId(prefix) {
  composeUid += 1;
  return prefix + Date.now().toString(36) + composeUid;
}

export function blankComposeLayer(datasetId, chartType = 'line') {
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

export function blankComposePanel(datasetId, idx = 0, row = 0, col = 0) {
  return {
    id: composeId('p'),
    row, col, rowSpan: 1, colSpan: 1,
    title: '', titlePosition: 'center',
    xLabel: '', yLabelLeft: '', yLabelRight: '',
    legendPosition: 'auto',
    xMin: '', xMax: '', yMinLeft: '', yMaxLeft: '', yMinRight: '', yMaxRight: '',
    layers: [blankComposeLayer(datasetId)],
    activeLayer: 0,
  };
}

export function blankComposeState(datasetId) {
  return {
    layout: {
      rows: 1, cols: 1,
      wspace: '0.28', hspace: '0.32',
      left: '0.10', right: '0.97', bottom: '0.12', top: '0.92',
      width: '', height: '', unit: 'in',
      fontSize: '', showGrid: false,
      widthRatios: '', heightRatios: '',
    },
    dpi: '300',
    sharedLegend: false,
    sharedLegendPosition: 'bottom',
    panelLabels: false,
    exportBaseName: '整图',
    panels: [blankComposePanel(datasetId, 0, 0, 0)],
    activePanel: 0,
  };
}

export function clampPanelToGrid(panel, rows, cols) {
  const row = Math.max(0, Math.min(rows - 1, Number(panel.row) || 0));
  const col = Math.max(0, Math.min(cols - 1, Number(panel.col) || 0));
  const rowSpan = Math.max(1, Math.min(rows - row, Number(panel.rowSpan) || 1));
  const colSpan = Math.max(1, Math.min(cols - col, Number(panel.colSpan) || 1));
  return { ...panel, row, col, rowSpan, colSpan };
}

export function layerMappingFor(layer, dataset) {
  if (!dataset) return layer.mapping;
  if (layer.mappingTouched) return layer.mapping;
  const types = columnTypesOf(dataset.columns, dataset.rows);
  return defaultMapping(dataset.columns, types, dataset.rows);
}

export function composeSeriesKeys(layer, dataset, t) {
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

export function buildComposeLayerPayload(layer, datasets, pi, li, t) {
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
    ...buildAdvancedCustomPayload(layer.custom || blankCustom()),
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

export function resolveSeriesStyle(custom, index, key) {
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

export function StyleNumberInput({ label, value, min, max, step, fallback, onChange, dataAttr }) {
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

export function normalizeHexInput(raw) {
  let v = String(raw == null ? '' : raw).trim();
  if (!v) return '';
  if (v[0] !== '#') v = '#' + v;
  if (/^#[0-9a-fA-F]{3}$/.test(v)) {
    v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
  }
  return HEX_COLOR_RE.test(v) ? v.toLowerCase() : null;
}

export function HexColorInput({ value, onChange, label, dataAttr }) {
  const shown = typeof value === 'string' ? value.trim() : '';
  const [draft, setDraft] = useState(shown);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(shown);
  }, [shown, focused]);
  const text = focused ? draft : shown;
  const norm = normalizeHexInput(text);
  const invalid = text.trim() !== '' && !norm;
  return h('input', {
    type: 'text', inputMode: 'text', autoComplete: 'off', spellCheck: false,
    className: 'sp-text-input sp-color-hex' + (invalid ? ' is-invalid' : ''),
    maxLength: 7, placeholder: '#RRGGBB', title: '#RRGGBB / #RGB / RRGGBB',
    value: text, 'data-style': dataAttr, 'aria-label': label,
    'aria-invalid': invalid ? 'true' : 'false',
    onFocus: (e) => { setFocused(true); setDraft(shown); try { e.target.select(); } catch { /* ignore */ } },
    onChange: (e) => {
      const raw = e.target.value;
      setDraft(raw);
      const next = normalizeHexInput(raw);
      if (next === '') onChange(null);
      else if (next) onChange(next);
    },
    onBlur: () => {
      const next = normalizeHexInput(draft);
      setFocused(false);
      if (next && next !== shown) onChange(next);
      setDraft(next || shown || '');
    },
  });
}

export function StyleColorField({ t, label, value, fallback, onChange, dataAttr }) {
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
      h(HexColorInput, { value: val, onChange, label, dataAttr }),
      h('button', {
        type: 'button', className: 'sp-btn sp-btn-xs', disabled: !val,
        onClick: () => onChange(null),
      }, t('seriesAuto')),
    ),
  );
}

export function StyleSelect({ label, value, options, onChange, dataAttr }) {
  return h('label', { className: 'sp-style-field' },
    h('span', { className: 'sp-style-label' }, label),
    h('select', {
      className: 'sp-select sp-select-sm', value,
      'data-style': dataAttr, 'aria-label': label,
      onChange: (e) => onChange(e.target.value),
    }, options.map(([v, text]) => h('option', { key: v, value: v }, text))),
  );
}

export function SeriesPreview({ chartType, style, glyph }) {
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

export function trimmedNum(v) {
  const s = String(v === undefined || v === null ? '' : v).trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

// 保留小数（字号、坐标范围、误差棒端帽/线宽等高级设置使用）；行列等离散字段仍用 trimmedNum
export function trimmedFloat(v) {
  const s = String(v === undefined || v === null ? '' : v).trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function buildAdvancedCustomPayload(custom) {
  const out = {};
  const fs = trimmedFloat(custom.fontSize);
  if (fs != null) out.fontSize = Math.min(24, Math.max(6, fs));
  if (custom.showGrid) out.showGrid = true;
  const xMin = trimmedFloat(custom.xMin);
  const xMax = trimmedFloat(custom.xMax);
  const yMin = trimmedFloat(custom.yMin);
  const yMax = trimmedFloat(custom.yMax);
  if (xMin != null) out.xMin = xMin;
  if (xMax != null) out.xMax = xMax;
  if (yMin != null) out.yMin = yMin;
  if (yMax != null) out.yMax = yMax;
  out.errorBarStyle = custom.errorBarStyle === 'none' ? 'none' : 'sd';
  const cap = trimmedFloat(custom.errorBarCapsize);
  const lw = trimmedFloat(custom.errorBarLineWidth);
  if (cap != null) out.errorBarCapsize = Math.min(12, Math.max(0, cap));
  if (lw != null) out.errorBarLineWidth = Math.min(4, Math.max(0.4, lw));
  const col = String(custom.errorBarColor || '').trim();
  if (HEX_COLOR_RE.test(col)) out.errorBarColor = col;
  return out;
}


export function effectiveSelection(sel, rowCount, colCount) {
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

export function selectionPayload(sel, rowCount, colCount) {
  const eff = effectiveSelection(sel, rowCount, colCount);
  return {
    orientation: eff.orientation,
    rowStart: trimmedNum(sel && sel.rowStart),
    rowEnd: trimmedNum(sel && sel.rowEnd),
    colStart: trimmedNum(sel && sel.colStart),
    colEnd: trimmedNum(sel && sel.colEnd),
  };
}

export function makeSequencePayload(cfg, t) {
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

export function modelEfforts(model) {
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

export function offEffort(model) {
  const found = modelEfforts(model).filter((e) => e.toLowerCase() === 'off');
  return found.length ? found[0] : '';
}

export function levelEfforts(model) {
  const off = offEffort(model);
  return modelEfforts(model).filter((e) => e !== off);
}

export function resolvedEffort(model, effort) {
  const arr = modelEfforts(model);
  if (!arr.length) return '';
  if (effort && arr.includes(effort)) return effort;
  const def = model && model.reasoning && model.reasoning.defaultEffort;
  if (def && arr.includes(def)) return def;
  const levels = levelEfforts(model);
  return levels.length ? levels[levels.length - 1] : arr[0];
}

export function ThinkingControls({ t, model, effort, onChange, disabled }) {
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

export function SequenceControls({ t, axis, cfg, onChange, disabled, length, otherEnabled }) {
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

export function ImageSizeBox({ stats, t }) {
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

export function fmtBytes(n) {
  const v = Number(n) || 0;
  if (v < 1024) return v + ' B';
  if (v < 1024 * 1024) return (v / 1024).toFixed(1) + ' KB';
  if (v < 1024 * 1024 * 1024) return (v / 1024 / 1024).toFixed(1) + ' MB';
  return (v / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

export function clipText(s, max) {
  const text = String(s === undefined || s === null ? '' : s);
  return text.length > max ? text.slice(0, max) + '…' : text;
}

export function executionFeedback(exec) {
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

export function firstFreeCell(rows, cols, panels) {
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

