import React from 'react';
const { useCallback, useEffect, useMemo, useRef, useState } = React;
const h = React.createElement;
import {
  PANEL_ID, NS, CHART_TYPES, CHART_MAP, TITLE_POS_OPTIONS, LEGEND_POS_OPTIONS, MARKER_OPTIONS,
  MARKER_GLYPH, LINE_STYLE_OPTIONS,
  ENV_ROUTE, SETUP_ROUTE, CLEANUP_ROUTE, PARSE_ROUTE, RENDER_ROUTE, SANDBOX_ROUTE,
  FILE_ACCEPT, FILE_EXTS, MAX_FILE_BYTES, HEX_COLOR_RE,
} from './constants.js';
import { zh, en, tr } from './locale.js';
import { useStyles } from './styles.js';
import { ComposerTab } from './composer-tab.js';
import {
  blankCustom, blankSequence, defaultSelection, defaultMapping, columnTypesOf,
  makeEmptyTable, isBlankEmptyTable, arrayBufferToBase64, PanelIcon,
  ReadOnlyTable, EditableTable, seriesKeysFor, resolveSeriesStyle,
  StyleNumberInput, StyleColorField, StyleSelect, SeriesPreview,
  SequenceControls, ThinkingControls, ImageSizeBox, effectiveSelection, selectionPayload,
  makeSequencePayload, modelEfforts, offEffort, levelEfforts, resolvedEffort,
  executionFeedback, clipText,
  AdvancedSettingsFields, buildAdvancedCustomPayload,
  sanitizeExportBase, loadSchemes, persistSchemes, SCHEME_MAX,
  postJson, cellText, fmtBytes, sameList, SEQ_X_CHARTS,
} from './helpers.js';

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
  const [exportBaseName, setExportBaseName] = useState('科研图');
  const [schemeName, setSchemeName] = useState('');
  const [schemes, setSchemes] = useState(() => loadSchemes());
  const [schemeMsg, setSchemeMsg] = useState('');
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
    const next = defaultMapping(data.columns, types, data.rows);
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
      setMapping(defaultMapping(ds.columns, columnTypesOf(ds.columns, ds.rows), ds.rows));
      setMappingTouched(false);
    }
  }, [datasets, resetScopedState]);

  const focusDataset = useCallback((ds) => {
    setActiveId(ds.id);
    setResult(null);
    resetScopedState();
    setMapping(defaultMapping(ds.columns, columnTypesOf(ds.columns, ds.rows), ds.rows));
    setMappingTouched(false);
  }, [resetScopedState]);

  const appendDataset = useCallback((ds) => {
    setDatasets((prev) => prev.concat([ds]));
    focusDataset(ds);
  }, [focusDataset]);

  /** 导入文件：若存在完全空白的「新建空表格」，用本文件替换它（保留原 id）；已填写的空表格则追加。 */
  const ingestFileDataset = useCallback((nextData, activate) => {
    setDatasets((prev) => {
      const blankIdx = prev.findIndex(isBlankEmptyTable);
      const used = blankIdx >= 0 ? { ...nextData, id: prev[blankIdx].id } : nextData;
      if (activate) queueMicrotask(() => focusDataset(used));
      if (blankIdx >= 0) {
        const next = prev.slice();
        next[blankIdx] = used;
        return next;
      }
      return prev.concat([used]);
    });
  }, [focusDataset]);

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
      ingestFileDataset(nextData, activate);
      setError('');
      return true;
    } catch (err) {
      setError(err && err.message ? err.message : String(err));
      return false;
    } finally {
      setBusy('');
    }
  }, [t, ingestFileDataset, nextDatasetId]);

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
          setMapping(defaultMapping(next.columns, columnTypesOf(next.columns, next.rows), next.rows));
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
      ...buildAdvancedCustomPayload(custom),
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

  const deleteAutoScheme = (id) => {
    const next = loadSchemes().filter((s) => s.id !== id);
    persistSchemes(next);
    setSchemes(next);
    setSchemeMsg(t('schemeDeleted'));
  };
  const saveAutoScheme = () => {
    const name = schemeName.trim().slice(0, 40);
    if (!name) { setSchemeMsg(t('schemeErrName')); return; }
    const list = loadSchemes();
    const existing = list.find((s) => s.kind === 'auto' && s.name === name);
    if (!existing && list.length >= SCHEME_MAX) { setSchemeMsg(t('schemeErrFull')); return; }
    const payload = {
      chartType, mapping, mappingTouched, selection, seqX, seqY,
      custom: JSON.parse(JSON.stringify(custom)),
      exportBaseName,
    };
    const entry = {
      id: existing ? existing.id : ('sch_' + Date.now().toString(36)),
      name,
      kind: 'auto',
      savedAt: new Date().toISOString(),
      payload,
    };
    const next = existing ? list.map((s) => (s.id === existing.id ? entry : s)) : list.concat([entry]);
    persistSchemes(next);
    setSchemes(next);
    setSchemeMsg(t('schemeSaved'));
  };
  const loadAutoScheme = (entry) => {
    if (!entry || !entry.payload) return;
    const p = entry.payload;
    if (p.chartType) setChartType(p.chartType);
    if (p.mapping) setMapping(p.mapping);
    if (typeof p.mappingTouched === 'boolean') setMappingTouched(p.mappingTouched);
    if (p.selection) setSelection({ ...defaultSelection(), ...p.selection });
    if (p.seqX) setSeqX({ ...blankSequence(), ...p.seqX });
    if (p.seqY) setSeqY({ ...blankSequence(), ...p.seqY });
    if (p.custom) setCustom({ ...blankCustom(), ...p.custom, series: (p.custom.series || {}) });
    if (p.exportBaseName != null) setExportBaseName(p.exportBaseName);
    setSchemeName(entry.name || '');
    setSchemeMsg(t('schemeLoaded'));
  };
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
      h(AdvancedSettingsFields, {
        t,
        custom,
        showErrorBar: chartType === 'bar',
        onPatch: (patch) => setCustom((c) => ({ ...c, ...patch })),
      }),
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
            h('div', { className: 'sp-custom-row' },
              h('label', { className: 'sp-custom-field sp-export-field' },
                h('span', null, t('exportName')),
                h('input', {
                  className: 'sp-text-input', type: 'text', maxLength: 80,
                  placeholder: t('exportNamePlaceholder'),
                  value: exportBaseName,
                  onChange: (e) => setExportBaseName(e.target.value),
                }),
              ),
            ),
            h('div', { className: 'sp-muted' }, t('exportNameHint')),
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
                h('button', { type: 'button', className: 'sp-btn sp-btn-sm', onClick: saveAutoScheme }, t('schemeSave')),
              ),
              schemes.filter((s) => s.kind === 'auto').length
                ? h('div', { className: 'sp-scheme-list' },
                    schemes.filter((s) => s.kind === 'auto').map((s) => h('div', { key: s.id, className: 'sp-scheme-item' },
                      h('span', null, s.name, ' · ', t('schemeKindAuto')),
                      h('span', null,
                        h('button', { type: 'button', className: 'sp-btn sp-btn-xs', onClick: () => loadAutoScheme(s) }, t('schemeLoad')),
                        h('button', { type: 'button', className: 'sp-btn sp-btn-xs', onClick: () => deleteAutoScheme(s.id) }, t('schemeDelete')),
                      ),
                    )),
                  )
                : h('div', { className: 'sp-muted' }, t('schemeEmpty')),
              schemeMsg ? h('div', { className: 'sp-muted' }, schemeMsg) : null,
            ),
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
              h('a', { className: 'sp-btn', href: result.files.png, download: sanitizeExportBase(exportBaseName, '科研图') + '.png' }, t('savePng')),
              h('a', { className: 'sp-btn', href: result.files.svg, download: sanitizeExportBase(exportBaseName, '科研图') + '.svg' }, t('saveSvg')),
              h('a', { className: 'sp-btn', href: result.files.pdf, download: sanitizeExportBase(exportBaseName, '科研图') + '.pdf' }, t('savePdf')),
            ),
            h('div', { className: 'sp-imgnote' }, 'PNG 300 dpi · SVG 矢量 · PDF 矢量'),
          ) : null,
        ) : sandboxCard,
      ),
      h('div', { className: 'sp-cleanup', 'data-cleanup': '1' },
        env && env.ready ? h('div', { className: 'sp-muted', 'data-env-ready': '1', style: { marginBottom: 8 } }, t('envReady')) : null,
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