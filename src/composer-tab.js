import React from 'react';
const { useCallback, useEffect, useMemo, useRef, useState } = React;
const h = React.createElement;
import {
  CHART_TYPES, CHART_MAP, TITLE_POS_OPTIONS, LEGEND_POS_OPTIONS, MARKER_OPTIONS,
  HEX_COLOR_RE, COMPOSE_ROUTE, SERIES_DEFAULT_MARKERS, LINE_STYLE_OPTIONS,
} from './constants.js';
import {
  blankComposeState, blankComposePanel, blankComposeLayer, blankCustom, blankSequence, defaultSelection,
  clampPanelToGrid, layerMappingFor, composeSeriesKeys, buildComposeLayerPayload,
  resolveSeriesStyle, StyleNumberInput, StyleColorField, StyleSelect, SeriesPreview, HexColorInput,
  SequenceControls, ImageSizeBox, firstFreeCell,
  AdvancedSettingsFields, buildAdvancedCustomPayload,
  sanitizeExportBase, parseRatioList, loadSchemes, persistSchemes, SCHEME_MAX,
  trimmedNum, trimmedFloat, columnTypesOf, defaultMapping, postJson,
  cellText, effectiveSelection, isNumericText, SEQ_X_CHARTS,
} from './helpers.js';

export function ComposerTab({ t, datasets, busy, error, setError, onPickFile, onNewTable, onRenameDataset, onRemoveDataset }) {
  const [composer, setComposer] = useState(() => blankComposeState(datasets[0] ? datasets[0].id : ''));
  const [localError, setLocalError] = useState('');
  const [rendering, setRendering] = useState(false);
  const [schemeName, setSchemeName] = useState('');
  const [schemes, setSchemes] = useState(() => loadSchemes());
  const [schemeMsg, setSchemeMsg] = useState('');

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
            mapping: defaultMapping(ds.columns, columnTypesOf(ds.columns, ds.rows), ds.rows),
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

  const refreshSchemes = () => setSchemes(loadSchemes());
  const deleteScheme = (id) => {
    const next = loadSchemes().filter((s) => s.id !== id);
    persistSchemes(next);
    setSchemes(next);
    setSchemeMsg(t('schemeDeleted'));
  };
  const saveComposeScheme = () => {
    const name = schemeName.trim().slice(0, 40);
    if (!name) { setSchemeMsg(t('schemeErrName')); return; }
    const list = loadSchemes();
    const existing = list.find((s) => s.kind === 'compose' && s.name === name);
    if (!existing && list.length >= SCHEME_MAX) { setSchemeMsg(t('schemeErrFull')); return; }
    const { result, ...rest } = composer;
    const payload = JSON.parse(JSON.stringify(rest));
    const entry = {
      id: existing ? existing.id : ('sch_' + Date.now().toString(36)),
      name,
      kind: 'compose',
      savedAt: new Date().toISOString(),
      payload,
    };
    const next = existing ? list.map((s) => (s.id === existing.id ? entry : s)) : list.concat([entry]);
    persistSchemes(next);
    setSchemes(next);
    setSchemeMsg(t('schemeSaved'));
  };
  const loadComposeScheme = (entry) => {
    if (!entry || !entry.payload) return;
    const p = entry.payload;
    const firstId = datasets[0] ? datasets[0].id : '';
    const fixLayer = (l) => ({
      ...blankComposeLayer(firstId),
      ...l,
      datasetId: (l.datasetId && datasets.some((d) => d.id === l.datasetId)) ? l.datasetId : firstId,
      custom: { ...blankCustom(), ...(l.custom || {}) },
      selection: { ...defaultSelection(), ...(l.selection || {}) },
      seqX: { ...blankSequence(), ...(l.seqX || {}) },
      seqY: { ...blankSequence(), ...(l.seqY || {}) },
      mapping: l.mapping || { xColumn: '', yColumns: [], groupColumn: '' },
    });
    const panels = (p.panels && p.panels.length ? p.panels : [blankComposePanel(firstId)]).map((panel, idx) => ({
      ...blankComposePanel(firstId, idx, panel.row || 0, panel.col || 0),
      ...panel,
      layers: (panel.layers && panel.layers.length ? panel.layers : [blankComposeLayer(firstId)]).map(fixLayer),
    }));
    setComposer({
      ...blankComposeState(firstId),
      ...p,
      layout: { ...blankComposeState(firstId).layout, ...(p.layout || {}) },
      panels,
      result: null,
      activePanel: Math.min(p.activePanel || 0, Math.max(0, panels.length - 1)),
    });
    setSchemeName(entry.name || '');
    setSchemeMsg(t('schemeLoaded'));
  };

  const onRender = async () => {
    setLocalError('');
    if (busy) return;
    if (!datasets.length) { setLocalError(t('composeErrNeedData')); return; }
    try {
      const rowsN = Math.max(1, Math.min(4, Number(composer.layout.rows) || 1));
      const colsN = Math.max(1, Math.min(4, Number(composer.layout.cols) || 1));
      const layout = {
        rows: rowsN,
        cols: colsN,
        wspace: composer.layout.wspace === '' ? 0.28 : Number(composer.layout.wspace),
        hspace: composer.layout.hspace === '' ? 0.32 : Number(composer.layout.hspace),
        left: composer.layout.left === '' ? 0.10 : Number(composer.layout.left),
        right: composer.layout.right === '' ? 0.97 : Number(composer.layout.right),
        bottom: composer.layout.bottom === '' ? 0.12 : Number(composer.layout.bottom),
        top: composer.layout.top === '' ? 0.92 : Number(composer.layout.top),
        width: composer.layout.width === '' ? 0 : Number(composer.layout.width),
        height: composer.layout.height === '' ? 0 : Number(composer.layout.height),
        unit: composer.layout.unit === 'cm' ? 'cm' : 'in',
        showGrid: !!composer.layout.showGrid,
      };
      const fs = trimmedFloat(composer.layout.fontSize);
      if (fs != null) layout.fontSize = Math.min(24, Math.max(6, fs));
      const wr = parseRatioList(composer.layout.widthRatios, colsN);
      const hr = parseRatioList(composer.layout.heightRatios, rowsN);
      if (wr) layout.widthRatios = wr;
      if (hr) layout.heightRatios = hr;
      const panels = composer.panels.map((p, pi) => {
        const panel = {
          id: p.id,
          row: Number(p.row) || 0, col: Number(p.col) || 0,
          rowSpan: Number(p.rowSpan) || 1, colSpan: Number(p.colSpan) || 1,
          title: p.title || '', titlePosition: p.titlePosition || 'center',
          xLabel: p.xLabel || '', yLabelLeft: p.yLabelLeft || '', yLabelRight: p.yLabelRight || '',
          legendPosition: p.legendPosition || 'auto',
          layers: p.layers.map((l, li) => buildComposeLayerPayload(l, datasets, pi, li, t)),
        };
        const xMin = trimmedFloat(p.xMin); const xMax = trimmedFloat(p.xMax);
        const yMinLeft = trimmedFloat(p.yMinLeft); const yMaxLeft = trimmedFloat(p.yMaxLeft);
        const yMinRight = trimmedFloat(p.yMinRight); const yMaxRight = trimmedFloat(p.yMaxRight);
        if (xMin != null) panel.xMin = xMin;
        if (xMax != null) panel.xMax = xMax;
        if (yMinLeft != null) panel.yMinLeft = yMinLeft;
        if (yMaxLeft != null) panel.yMaxLeft = yMaxLeft;
        if (yMinRight != null) panel.yMinRight = yMinRight;
        if (yMaxRight != null) panel.yMaxRight = yMaxRight;
        return panel;
      });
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
        h('div', { className: 'sp-compose-grid-4', style: { marginTop: 8 } },
          numField(t('composeFontSize'), layout.fontSize, (v) => setLayout({ fontSize: v }), { min: 6, max: 24, step: 0.5, placeholder: '11' }),
          h('label', { className: 'sp-check' },
            h('input', { type: 'checkbox', checked: !!layout.showGrid, onChange: (e) => setLayout({ showGrid: e.target.checked }) }),
            h('span', null, t('composeShowGrid')),
          ),
          h('label', { className: 'sp-compact-field' },
            h('span', null, t('composeWidthRatios')),
            h('input', { className: 'sp-text-input', type: 'text', placeholder: '1,1', value: layout.widthRatios || '', onChange: (e) => setLayout({ widthRatios: e.target.value }) }),
          ),
          h('label', { className: 'sp-compact-field' },
            h('span', null, t('composeHeightRatios')),
            h('input', { className: 'sp-text-input', type: 'text', placeholder: '1,1', value: layout.heightRatios || '', onChange: (e) => setLayout({ heightRatios: e.target.value }) }),
          ),
        ),
        h('div', { className: 'sp-muted' }, t('composeRatiosHint')),
        h('div', { className: 'sp-custom-row', style: { marginTop: 8 } },
          h('label', { className: 'sp-custom-field sp-export-field' },
            h('span', null, t('exportName')),
            h('input', {
              className: 'sp-text-input', type: 'text', maxLength: 80,
              placeholder: t('exportNamePlaceholder'),
              value: composer.exportBaseName || '',
              onChange: (e) => patchComposer((c) => ({ ...c, exportBaseName: e.target.value })),
            }),
          ),
        ),
        h('div', { className: 'sp-muted' }, t('exportNameHint')),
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
        h('div', { className: 'sp-compact-sub' }, t('composeAxisLimits')),
        h('div', { className: 'sp-compose-grid-4' },
          numField(t('advXMin'), panel.xMin, (v) => patchPanel((p) => ({ ...p, xMin: v })), { step: 'any' }),
          numField(t('advXMax'), panel.xMax, (v) => patchPanel((p) => ({ ...p, xMax: v })), { step: 'any' }),
          numField(t('composeYMinLeft'), panel.yMinLeft, (v) => patchPanel((p) => ({ ...p, yMinLeft: v })), { step: 'any' }),
          numField(t('composeYMaxLeft'), panel.yMaxLeft, (v) => patchPanel((p) => ({ ...p, yMaxLeft: v })), { step: 'any' }),
          numField(t('composeYMinRight'), panel.yMinRight, (v) => patchPanel((p) => ({ ...p, yMinRight: v })), { step: 'any' }),
          numField(t('composeYMaxRight'), panel.yMaxRight, (v) => patchPanel((p) => ({ ...p, yMaxRight: v })), { step: 'any' }),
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
                    h(HexColorInput, {
                      value: cfg.color || '', label: t('composeColor'), dataAttr: 'color',
                      onChange: (v) => updateSeriesCfg(key, { color: v }),
                    }),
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
                    h(HexColorInput, {
                      value: cfg.edgeColor || '', label: t('composeEdgeColor'), dataAttr: 'edge-color',
                      onChange: (v) => updateSeriesCfg(key, { edgeColor: v }),
                    }),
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
        h(AdvancedSettingsFields, {
          t,
          custom: layer.custom || blankCustom(),
          showErrorBar: layer.chartType === 'bar',
          onPatch: (patch) => patchLayer((l) => ({ ...l, custom: { ...(l.custom || blankCustom()), ...patch } })),
        }),
        h('section', { className: 'sp-card', style: { marginTop: 10 } },
          h('div', { className: 'sp-card-title', style: { fontSize: 13 } }, t('schemeTitle')),
          h('div', { className: 'sp-muted' }, t('schemeHint')),
          h('div', { className: 'sp-scheme-row' },
            h('label', { className: 'sp-custom-field sp-export-field' },
              h('span', null, t('schemeName')),
              h('input', {
                className: 'sp-text-input', type: 'text', maxLength: 40,
                placeholder: t('schemeNamePlaceholder'),
                value: schemeName,
                onChange: (e) => setSchemeName(e.target.value),
              }),
            ),
            h('button', { type: 'button', className: 'sp-btn sp-btn-sm', onClick: saveComposeScheme }, t('schemeSave')),
          ),
          schemes.filter((s) => s.kind === 'compose').length
            ? h('div', { className: 'sp-scheme-list' },
                schemes.filter((s) => s.kind === 'compose').map((s) => h('div', { key: s.id, className: 'sp-scheme-item' },
                  h('span', null, s.name, ' · ', t('schemeKindCompose')),
                  h('span', null,
                    h('button', { type: 'button', className: 'sp-btn sp-btn-xs', onClick: () => loadComposeScheme(s) }, t('schemeLoad')),
                    h('button', { type: 'button', className: 'sp-btn sp-btn-xs', onClick: () => deleteScheme(s.id) }, t('schemeDelete')),
                  ),
                )),
              )
            : h('div', { className: 'sp-muted' }, t('schemeEmpty')),
          schemeMsg ? h('div', { className: 'sp-muted' }, schemeMsg) : null,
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
          h('a', { className: 'sp-btn', href: composer.result.files.png, download: sanitizeExportBase(composer.exportBaseName, '整图') + '.png' }, t('savePng')),
          h('a', { className: 'sp-btn', href: composer.result.files.svg, download: sanitizeExportBase(composer.exportBaseName, '整图') + '.svg' }, t('saveSvg')),
          h('a', { className: 'sp-btn', href: composer.result.files.pdf, download: sanitizeExportBase(composer.exportBaseName, '整图') + '.pdf' }, t('savePdf')),
        ),
        h('div', { className: 'sp-imgnote' }, `PNG ${composer.result.stats && composer.result.stats.dpi ? composer.result.stats.dpi : composer.dpi} dpi · SVG 矢量 · PDF 矢量`),
      ) : null,
    ) : null,
  );
}

/* ---------------------------- 主页面 ---------------------------- */

