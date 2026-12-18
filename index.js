/**
 * Host half of the scientific plotting plugin.
 *
 * 路由：
 *   GET  /api/sci-plot/env     探测本机可用的 Python 绘图环境（matplotlib/seaborn）及自动安装进度
 *   POST /api/sci-plot/setup   在后台自动补齐绘图环境（创建插件 venv 并安装依赖）
 *   POST /api/sci-plot/parse   解析上传的 CSV / Excel 文件（base64）为表格
 *   POST /api/sci-plot/render  把表格与图型交给 Python 绘图，返回 PNG / SVG / PDF 的 data URL
 *   POST /api/sci-plot/sandbox/chat  模型脚本绘图（沙箱）：模型写 matplotlib/seaborn 脚本并由沙箱执行
 */
import { parseDataFile, PlotError, MAX_FILE_BYTES, MAX_ROWS, MAX_COLS } from './parse.js'
import { cleanupEnvironment, envStatus, runCompose, runRender, startSetup } from './python.js'
import { sanitizeSelection, sliceTable, sanitizeSequence } from './selection.js'
import { handleModelPlot } from './model_plot.js'

export const name = 'sci-plot'
export const inject = ['connection', 'llm']

export const ENV_PATH = '/api/sci-plot/env'
export const SETUP_PATH = '/api/sci-plot/setup'
export const PARSE_PATH = '/api/sci-plot/parse'
export const RENDER_PATH = '/api/sci-plot/render'
export const COMPOSE_PATH = '/api/sci-plot/compose'
export const SANDBOX_PATH = '/api/sci-plot/sandbox/chat'
export const CLEANUP_PATH = '/api/sci-plot/cleanup'

export const CHART_TYPES = ['line', 'scatter', 'bar', 'area', 'box', 'violin', 'hist', 'heatmap']

const MAX_CELLS = 2000000
const MAX_Y_COLUMNS = 20
const TITLE_POSITIONS = ['center', 'left', 'right']
const LEGEND_POSITIONS = [
  'auto', 'none',
  'upper right', 'upper left', 'lower right', 'lower left',
  'center right', 'center left', 'upper center', 'lower center', 'center',
]
const MARKER_CHOICES = ['auto', 'none', 'o', 's', '^', 'D', 'v', '*', 'P', 'X', 'h', 'p']
const LINE_STYLE_CHOICES = ['solid', 'dashed', 'dotted', 'dashdot']
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/

function cleanCustomText(value, limit = 80) {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, limit)
}

function cleanHexColor(value) {
  if (typeof value !== 'string') return ''
  const s = value.trim()
  return HEX_COLOR_RE.test(s) ? s.toLowerCase() : ''
}

function cleanOptionalNumber(value, min, max) {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return null
  return Math.round(Math.min(max, Math.max(min, n)) * 1000) / 1000
}

function sanitizeSeriesConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const out = {}
  const label = cleanCustomText(raw.label)
  if (label) out.label = label
  const color = cleanHexColor(raw.color)
  if (color) out.color = color
  if (LINE_STYLE_CHOICES.includes(raw.lineStyle)) out.lineStyle = raw.lineStyle
  if (MARKER_CHOICES.includes(raw.marker)) out.marker = raw.marker
  const lineWidth = cleanOptionalNumber(raw.lineWidth, 0.5, 6)
  if (lineWidth !== null) out.lineWidth = lineWidth
  const markerSize = cleanOptionalNumber(raw.markerSize, 1.5, 18)
  if (markerSize !== null) out.markerSize = markerSize
  const alpha = cleanOptionalNumber(raw.alpha, 0.05, 1)
  if (alpha !== null) out.alpha = alpha
  const fillAlpha = cleanOptionalNumber(raw.fillAlpha, 0.05, 0.8)
  if (fillAlpha !== null) out.fillAlpha = fillAlpha
  const edgeColor = cleanHexColor(raw.edgeColor)
  if (edgeColor) out.edgeColor = edgeColor
  const edgeWidth = cleanOptionalNumber(raw.edgeWidth, 0, 4)
  if (edgeWidth !== null) out.edgeWidth = edgeWidth
  return Object.keys(out).length ? out : null
}

function sanitizeCustom(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  let titlePosition = cleanCustomText(src.titlePosition, 16).toLowerCase()
  if (!TITLE_POSITIONS.includes(titlePosition)) titlePosition = 'center'
  let legendPosition = cleanCustomText(src.legendPosition, 24).toLowerCase()
  if (!LEGEND_POSITIONS.includes(legendPosition)) legendPosition = 'auto'
  const marker = cleanCustomText(src.marker, 8)
  const seriesNames = {}
  if (src.seriesNames && typeof src.seriesNames === 'object' && !Array.isArray(src.seriesNames)) {
    for (const [key, value] of Object.entries(src.seriesNames).slice(0, 100)) {
      const k = cleanCustomText(key, 200)
      const v = cleanCustomText(value, 80)
      if (k && v) seriesNames[k] = v
    }
  }
  const series = {}
  if (src.series && typeof src.series === 'object' && !Array.isArray(src.series)) {
    for (const [key, value] of Object.entries(src.series).slice(0, 100)) {
      const k = cleanCustomText(key, 200)
      const cfg = sanitizeSeriesConfig(value)
      if (!k || !cfg) continue
      series[k] = cfg
      if (cfg.label) seriesNames[k] = cfg.label
    }
  }
  const fontSize = cleanOptionalNumber(src.fontSize, 6, 24)
  const showGrid = src.showGrid === true
  const xMin = cleanOptionalNumber(src.xMin, -1e12, 1e12)
  const xMax = cleanOptionalNumber(src.xMax, -1e12, 1e12)
  const yMin = cleanOptionalNumber(src.yMin, -1e12, 1e12)
  const yMax = cleanOptionalNumber(src.yMax, -1e12, 1e12)
  let errorBarStyle = cleanCustomText(src.errorBarStyle, 16).toLowerCase()
  if (errorBarStyle !== 'sd' && errorBarStyle !== 'none') errorBarStyle = 'sd'
  const errorBarCapsize = cleanOptionalNumber(src.errorBarCapsize, 0, 12)
  const errorBarLineWidth = cleanOptionalNumber(src.errorBarLineWidth, 0.4, 4)
  const errorBarColor = cleanHexColor(src.errorBarColor)
  const out = {
    xLabel: cleanCustomText(src.xLabel),
    yLabel: cleanCustomText(src.yLabel),
    title: cleanCustomText(src.title),
    titlePosition,
    legendPosition,
    marker: MARKER_CHOICES.includes(marker) ? marker : 'auto',
    seriesNames,
    series,
    showGrid,
    errorBarStyle,
  }
  if (fontSize !== null) out.fontSize = fontSize
  if (xMin !== null) out.xMin = xMin
  if (xMax !== null) out.xMax = xMax
  if (yMin !== null) out.yMin = yMin
  if (yMax !== null) out.yMax = yMax
  if (errorBarCapsize !== null) out.errorBarCapsize = errorBarCapsize
  if (errorBarLineWidth !== null) out.errorBarLineWidth = errorBarLineWidth
  if (errorBarColor) out.errorBarColor = errorBarColor
  return out
}

export function apply(ctx) {
  const routes = [
    [ENV_PATH, ['GET'], 'buffered', (req) => handleEnv(req)],
    [SETUP_PATH, ['POST'], 'buffered', (req) => handleSetup(req)],
    [PARSE_PATH, ['POST'], 'buffered', (req) => handleParse(req)],
    [RENDER_PATH, ['POST'], 'buffered', (req) => handleRender(req)],
    [COMPOSE_PATH, ['POST'], 'buffered', (req) => handleCompose(req)],
    [SANDBOX_PATH, ['POST'], 'buffered', (req) => handleSandboxChat(ctx, req)],
    [CLEANUP_PATH, ['POST'], 'buffered', (req) => handleCleanup(req)],
  ]
  for (const [path, methods, requestBody, fetch] of routes) {
    ctx.effect(
      () => ctx.connection.fetch.register({ path, methods, requestBody, fetch }),
      'sci-plot: ' + path,
    )
  }
}

async function handleEnv(request) {
  try {
    let force = false
    try {
      const url = new URL(request.url)
      force = url.searchParams.get('refresh') === '1'
    } catch { /* ignore */ }
    const status = await envStatus({ force })
    return jsonResponse(status)
  } catch (error) {
    return jsonResponse({ ok: false, error: 'env_check_failed', message: errorMessage(error) }, 500)
  }
}

async function handleSetup(request) {
  try {
    const status = await envStatus({ force: true })
    if (status.ready) {
      return jsonResponse({ ok: true, alreadyReady: true, started: false, setup: status.setup || null })
    }
    const started = startSetup()
    return jsonResponse({ ok: true, alreadyReady: false, started: started.started, setup: started.setup })
  } catch (error) {
    return jsonResponse({ ok: false, error: 'setup_failed', message: errorMessage(error) }, 500)
  }
}

async function handleCleanup(request) {
  try {
    const body = await request.json().catch(() => null)
    if (!body || body.confirm !== true) {
      return jsonResponse({ ok: false, error: 'confirm_required', message: '清理会删除插件创建的 Python 环境与运行数据，请确认后再操作' }, 400)
    }
    const result = await cleanupEnvironment()
    return jsonResponse({ ok: true, ...result })
  } catch (error) {
    const code = error && error.code ? String(error.code) : 'cleanup_failed'
    const status = code === 'setup_running' ? 409 : (code === 'unsafe_path' ? 400 : 500)
    return jsonResponse({ ok: false, error: code, message: errorMessage(error) }, status)
  }
}

async function handleParse(request) {
  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return jsonResponse({ ok: false, error: 'invalid_json', message: '请求体必须是 JSON' }, 400)
    const fileName = typeof body.fileName === 'string' && body.fileName ? body.fileName : 'data.csv'
    if (typeof body.fileBase64 !== 'string' || !body.fileBase64) {
      return jsonResponse({ ok: false, error: 'missing_file', message: '请先选择数据文件' }, 400)
    }
    const cleaned = body.fileBase64.includes(',') ? body.fileBase64.split(',').pop() : body.fileBase64
    const bytes = Buffer.from(cleaned, 'base64')
    if (bytes.length > MAX_FILE_BYTES) {
      return jsonResponse({ ok: false, error: 'file_too_large', message: `文件超过 ${Math.round(MAX_FILE_BYTES / 1048576)} MB 上限` }, 400)
    }
    const result = parseDataFile({ fileName, bytes })
    return jsonResponse(result)
  } catch (error) {
    if (error instanceof PlotError) {
      return jsonResponse({ ok: false, error: error.code, message: error.message }, 400)
    }
    return jsonResponse({ ok: false, error: 'parse_failed', message: errorMessage(error) }, 500)
  }
}

function sanitizeGrid(body) {
  if (!Array.isArray(body.columns) || !body.columns.length) throw new PlotError('invalid_data', '缺少数据表的列定义')
  if (body.columns.length > MAX_COLS) throw new PlotError('invalid_data', `列数超过上限（${MAX_COLS} 列）`)
  if (!Array.isArray(body.rows) || !body.rows.length) throw new PlotError('invalid_data', '数据表为空')
  if (body.rows.length > MAX_ROWS) throw new PlotError('invalid_data', `行数超过上限（${MAX_ROWS} 行）`)
  const columns = body.columns.map((c, i) => {
    const s = String(c === undefined || c === null ? '' : c).trim()
    return s || '列' + (i + 1)
  })
  const ncol = columns.length
  if (body.rows.length * ncol > MAX_CELLS) throw new PlotError('invalid_data', '数据总单元格数超过上限')
  const rows = []
  for (const r of body.rows) {
    if (!Array.isArray(r)) continue
    const out = new Array(ncol)
    for (let i = 0; i < ncol; i++) {
      const v = r[i]
      out[i] = v === undefined || v === null ? '' : String(v)
    }
    rows.push(out)
  }
  if (!rows.length) throw new PlotError('invalid_data', '数据表为空')
  return { columns, rows }
}

async function handleRender(request) {
  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return jsonResponse({ ok: false, error: 'invalid_json', message: '请求体必须是 JSON' }, 400)
    const chartType = String(body.chartType || '').trim().toLowerCase()
    if (!CHART_TYPES.includes(chartType)) {
      return jsonResponse({ ok: false, error: 'invalid_chart', message: '不支持的图型：' + chartType }, 400)
    }
    let grid
    try {
      grid = sanitizeGrid(body)
    } catch (error) {
      if (error instanceof PlotError) return jsonResponse({ ok: false, error: error.code, message: error.message }, 400)
      throw error
    }
    let selection
    let sequence
    try {
      selection = sanitizeSelection(body.selection, grid.rows.length, grid.columns.length)
      sequence = sanitizeSequence(body.sequence, chartType, selection.orientation)
    } catch (error) {
      if (error instanceof PlotError) return jsonResponse({ ok: false, error: error.code, message: error.message }, 400)
      throw error
    }
    const sliced = sliceTable(grid.columns, grid.rows, selection)
    const scopedSet = new Set(sliced.columns)
    let xColumn = typeof body.xColumn === 'string' && body.xColumn.trim() ? body.xColumn.trim() : null
    if (xColumn && !scopedSet.has(xColumn)) xColumn = null
    let yColumns = Array.isArray(body.yColumns)
      ? body.yColumns.map((y) => String(y)).filter((y) => scopedSet.has(y))
      : []
    yColumns = [...new Set(yColumns)]
    if (yColumns.length > MAX_Y_COLUMNS) {
      return jsonResponse({ ok: false, error: 'invalid_data', message: `一次最多绘制 ${MAX_Y_COLUMNS} 个数值列` }, 400)
    }
    const rowsMode = selection.orientation === 'rows'
    if (chartType === 'heatmap') {
      xColumn = null
      yColumns = []
    } else if (rowsMode) {
      // 按行模式：系列由选中的行自动决定，列映射由 Worker 推导
      xColumn = null
      yColumns = []
    } else {
      if (sequence.x) yColumns = yColumns // 横轴生成数列时纵轴仍用所选数值列
      if (sequence.y) {
        // 纵轴使用生成数列：不再使用所选数值列
        yColumns = []
      }
      if (chartType === 'hist') xColumn = null
      else if (chartType !== 'box' && chartType !== 'violin' && chartType !== 'hist') {
        if (sequence.x) xColumn = null // 由 Worker 用生成数列替换横轴
      }
      if (!sequence.y && yColumns.length === 0) {
        return jsonResponse({ ok: false, error: 'invalid_data', message: '请至少选择一个数值列' }, 400)
      }
    }
    const payload = {
      chartType,
      columns: sliced.columns,
      rows: sliced.rows,
      xColumn,
      yColumns,
      orientation: selection.orientation,
      selection: {
        orientation: selection.orientation,
        rowStart: selection.rowStart, rowEnd: selection.rowEnd,
        colStart: selection.colStart, colEnd: selection.colEnd,
      },
      sequence: { x: sequence.x, y: sequence.y },
      custom: sanitizeCustom(body.custom),
    }
    const result = await runRender(payload)
    if (!result.ok) {
      const status = result.errorCode === 'no_python_env' ? 503 : result.errorCode === 'invalid_request' ? 400 : 422
      return jsonResponse({ ok: false, error: result.errorCode || 'render_failed', message: result.message || '绘图失败' }, status)
    }
    return jsonResponse(result)
  } catch (error) {
    return jsonResponse({ ok: false, error: 'render_failed', message: errorMessage(error) }, 500)
  }
}

const MAX_FIGURE_DATASETS = 20
const MAX_FIGURE_PANELS = 12
const MAX_PANEL_LAYERS = 8
const MAX_FIGURE_CELLS = 4000000
const STANDALONE_CHARTS = ['box', 'violin', 'hist', 'heatmap']
const SHARED_LEGEND_POSITIONS = ['bottom', 'top', 'right']

function cleanFigureNumber(value, fallback, min, max) {
  if (value === null || value === undefined || value === '') return fallback
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

const FIGURE_LAYOUT_KEYS = new Set(['rows', 'cols', 'wspace', 'hspace', 'left', 'right', 'bottom', 'top', 'width', 'height', 'unit', 'fontSize', 'showGrid', 'widthRatios', 'heightRatios'])

function sanitizeFigureLayout(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PlotError(
      'invalid_data',
      '缺少 layout：请提供对象，并包含必填字段 rows、cols（1–4 的正整数）；可选 wspace、hspace、left、right、bottom、top、width、height、unit、fontSize、showGrid、widthRatios、heightRatios',
    )
  }
  const unknown = Object.keys(raw).filter((k) => !FIGURE_LAYOUT_KEYS.has(k))
  if (unknown.length) {
    throw new PlotError(
      'invalid_data',
      'layout 含有未知字段：' + unknown.join('、') + '。期望字段：rows、cols（必填），以及可选的 wspace、hspace、left、right、bottom、top、width、height、unit、fontSize、showGrid、widthRatios、heightRatios',
    )
  }
  if (raw.rows === undefined || raw.rows === null || raw.rows === ''
    || raw.cols === undefined || raw.cols === null || raw.cols === '') {
    throw new PlotError('invalid_data', 'layout 必须提供 rows 与 cols（1–4 的正整数）')
  }
  const rowsNum = typeof raw.rows === 'number' ? raw.rows : Number(raw.rows)
  const colsNum = typeof raw.cols === 'number' ? raw.cols : Number(raw.cols)
  if (!Number.isFinite(rowsNum) || !Number.isFinite(colsNum)) {
    throw new PlotError('invalid_data', 'layout.rows 与 layout.cols 必须是有效数字')
  }
  const rows = Math.round(cleanFigureNumber(rowsNum, 1, 1, 4))
  const cols = Math.round(cleanFigureNumber(colsNum, 1, 1, 4))
  let left = cleanFigureNumber(raw.left, 0.10, 0.01, 0.85)
  let right = cleanFigureNumber(raw.right, 0.97, 0.15, 0.99)
  let bottom = cleanFigureNumber(raw.bottom, 0.12, 0.01, 0.85)
  let top = cleanFigureNumber(raw.top, 0.92, 0.15, 0.99)
  if (right - left < 0.08) right = Math.min(0.99, left + 0.08)
  if (top - bottom < 0.08) top = Math.min(0.99, bottom + 0.08)
  function sanitizeRatios(value, expected) {
    if (!Array.isArray(value) || expected <= 0) return null
    if (value.length !== expected) return null
    const nums = []
    for (const item of value) {
      const n = typeof item === 'number' ? item : Number(item)
      if (!Number.isFinite(n) || n <= 0) return null
      nums.push(n)
    }
    return nums
  }
  const fontSize = cleanOptionalNumber(raw.fontSize, 6, 24)
  const widthRatios = sanitizeRatios(raw.widthRatios, cols)
  const heightRatios = sanitizeRatios(raw.heightRatios, rows)
  const out = {
    rows, cols,
    wspace: cleanFigureNumber(raw.wspace, 0.28, 0, 1.5),
    hspace: cleanFigureNumber(raw.hspace, 0.32, 0, 1.5),
    left, right, bottom, top,
    width: cleanFigureNumber(raw.width, 0, 0, 40),
    height: cleanFigureNumber(raw.height, 0, 0, 40),
    unit: String(raw.unit || '').toLowerCase() === 'cm' ? 'cm' : 'in',
    showGrid: raw.showGrid === true,
  }
  if (fontSize !== null) out.fontSize = fontSize
  if (widthRatios) out.widthRatios = widthRatios
  if (heightRatios) out.heightRatios = heightRatios
  return out
}

function sanitizeFigureDatasets(raw) {
  if (!Array.isArray(raw) || !raw.length) throw new PlotError('invalid_data', '请至少保留一个数据源')
  if (raw.length > MAX_FIGURE_DATASETS) throw new PlotError('invalid_data', `数据源过多（最多 ${MAX_FIGURE_DATASETS} 个）`)
  const datasets = []
  const byId = new Map()
  let totalCells = 0
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i]
    if (!item || typeof item !== 'object') continue
    const grid = sanitizeGrid(item)
    const id = cleanCustomText(item.id, 64) || ('ds' + (i + 1))
    if (byId.has(id)) continue
    const name = cleanCustomText(item.name, 80) || ('数据源 ' + (i + 1))
    totalCells += grid.rows.length * grid.columns.length
    if (totalCells > MAX_FIGURE_CELLS) throw new PlotError('invalid_data', '所有数据源合计单元格数超过上限')
    const dataset = { id, name, columns: grid.columns, rows: grid.rows }
    datasets.push(dataset)
    byId.set(id, dataset)
  }
  if (!datasets.length) throw new PlotError('invalid_data', '请至少提供一个有效数据源')
  return byId
}

function sanitizeComposeLayer(raw, datasetsById) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new PlotError('invalid_data', '图层配置无效')
  const datasetId = cleanCustomText(raw.datasetId, 64)
  const dataset = datasetsById.get(datasetId)
  if (!dataset) throw new PlotError('invalid_data', '图层引用了不存在的数据源')
  const chartType = String(raw.chartType || '').trim().toLowerCase()
  if (!CHART_TYPES.includes(chartType)) throw new PlotError('invalid_chart', '不支持的图型：' + chartType)
  const selection = sanitizeSelection(raw.selection, dataset.rows.length, dataset.columns.length)
  const sequence = sanitizeSequence(raw.sequence, chartType, selection.orientation)
  const sliced = sliceTable(dataset.columns, dataset.rows, selection)
  const scopedSet = new Set(sliced.columns)
  let xColumn = typeof raw.xColumn === 'string' && raw.xColumn.trim() ? raw.xColumn.trim() : null
  if (xColumn && !scopedSet.has(xColumn)) xColumn = null
  let yColumns = Array.isArray(raw.yColumns)
    ? raw.yColumns.map((y) => String(y)).filter((y) => scopedSet.has(y))
    : []
  yColumns = [...new Set(yColumns)]
  if (yColumns.length > MAX_Y_COLUMNS) throw new PlotError('invalid_data', `子图中单个图层最多绘制 ${MAX_Y_COLUMNS} 个数值列`)
  const rowsMode = selection.orientation === 'rows'
  if (chartType === 'heatmap') {
    xColumn = null
    yColumns = []
  } else if (rowsMode) {
    xColumn = null
    yColumns = []
  } else {
    if (sequence.y) yColumns = []
    if (chartType === 'hist') xColumn = null
    else if (chartType !== 'box' && chartType !== 'violin') {
      if (sequence.x) xColumn = null
    }
    if (!sequence.y && yColumns.length === 0) {
      throw new PlotError('invalid_data', '请为图层至少选择一个数值列')
    }
  }
  return {
    chartType,
    datasetId,
    datasetName: dataset.name,
    columns: sliced.columns,
    rows: sliced.rows,
    xColumn,
    yColumns,
    orientation: selection.orientation,
    selection: {
      orientation: selection.orientation,
      rowStart: selection.rowStart, rowEnd: selection.rowEnd,
      colStart: selection.colStart, colEnd: selection.colEnd,
    },
    sequence: { x: sequence.x, y: sequence.y },
    custom: sanitizeCustom(raw.custom),
    axis: raw.axis === 'right' && !STANDALONE_CHARTS.includes(chartType) ? 'right' : 'left',
  }
}

async function handleCompose(request) {
  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return jsonResponse({ ok: false, error: 'invalid_json', message: '请求体必须是 JSON' }, 400)
    let datasetsById
    let layout
    let panelsRaw
    try {
      datasetsById = sanitizeFigureDatasets(body.datasets)
      layout = sanitizeFigureLayout(body.layout)
      if (!Array.isArray(body.panels) || !body.panels.length) throw new PlotError('invalid_data', '请至少配置一个子图')
      if (body.panels.length > MAX_FIGURE_PANELS) throw new PlotError('invalid_data', `子图数量过多（最多 ${MAX_FIGURE_PANELS} 个）`)
      panelsRaw = body.panels
    } catch (error) {
      if (error instanceof PlotError) return jsonResponse({ ok: false, error: error.code, message: error.message }, 400)
      throw error
    }
    const panels = []
    for (let pi = 0; pi < panelsRaw.length; pi++) {
      const raw = panelsRaw[pi]
      if (!raw || typeof raw !== 'object') throw new PlotError('invalid_data', '子图配置无效')
      const row = Math.round(cleanFigureNumber(raw.row, 0, 0, layout.rows - 1))
      const col = Math.round(cleanFigureNumber(raw.col, 0, 0, layout.cols - 1))
      const rowSpan = Math.round(cleanFigureNumber(raw.rowSpan, 1, 1, layout.rows - row))
      const colSpan = Math.round(cleanFigureNumber(raw.colSpan, 1, 1, layout.cols - col))
      if (!Array.isArray(raw.layers) || !raw.layers.length) throw new PlotError('invalid_data', `子图 ${pi + 1} 至少需要一个图层`)
      if (raw.layers.length > MAX_PANEL_LAYERS) throw new PlotError('invalid_data', `子图 ${pi + 1} 图层过多（最多 ${MAX_PANEL_LAYERS} 个）`)
      const layers = raw.layers.map((l) => sanitizeComposeLayer(l, datasetsById))
      const hasStandalone = layers.some((l) => STANDALONE_CHARTS.includes(l.chartType))
      if (hasStandalone && layers.length > 1) {
        throw new PlotError('invalid_data', `子图 ${pi + 1}：箱线图/小提琴图/直方图/热力图不能与其他图层叠加，请单独作为子图`)
      }
      let titlePosition = cleanCustomText(raw.titlePosition, 16).toLowerCase()
      if (!TITLE_POSITIONS.includes(titlePosition)) titlePosition = 'center'
      let legendPosition = cleanCustomText(raw.legendPosition, 24).toLowerCase()
      if (!LEGEND_POSITIONS.includes(legendPosition)) legendPosition = 'auto'
      const panelOut = {
        id: cleanCustomText(raw.id, 64) || ('p' + (pi + 1)),
        row, col, rowSpan, colSpan,
        title: cleanCustomText(raw.title, 120),
        titlePosition,
        xLabel: cleanCustomText(raw.xLabel, 80),
        yLabelLeft: cleanCustomText(raw.yLabelLeft, 80),
        yLabelRight: cleanCustomText(raw.yLabelRight, 80),
        legendPosition,
        layers,
      }
      const xMin = cleanOptionalNumber(raw.xMin, -1e12, 1e12)
      const xMax = cleanOptionalNumber(raw.xMax, -1e12, 1e12)
      const yMinLeft = cleanOptionalNumber(raw.yMinLeft, -1e12, 1e12)
      const yMaxLeft = cleanOptionalNumber(raw.yMaxLeft, -1e12, 1e12)
      const yMinRight = cleanOptionalNumber(raw.yMinRight, -1e12, 1e12)
      const yMaxRight = cleanOptionalNumber(raw.yMaxRight, -1e12, 1e12)
      if (xMin !== null) panelOut.xMin = xMin
      if (xMax !== null) panelOut.xMax = xMax
      if (yMinLeft !== null) panelOut.yMinLeft = yMinLeft
      if (yMaxLeft !== null) panelOut.yMaxLeft = yMaxLeft
      if (yMinRight !== null) panelOut.yMinRight = yMinRight
      if (yMaxRight !== null) panelOut.yMaxRight = yMaxRight
      panels.push(panelOut)
    }
    let sharedLegendPosition = String(body.sharedLegendPosition || 'bottom').toLowerCase()
    if (!SHARED_LEGEND_POSITIONS.includes(sharedLegendPosition)) sharedLegendPosition = 'bottom'
    const dpi = Math.round(cleanFigureNumber(body.dpi, 300, 72, 1200))
    const payload = {
      mode: 'compose',
      layout,
      dpi,
      sharedLegend: body.sharedLegend === true,
      sharedLegendPosition,
      panelLabels: body.panelLabels === true,
      panels,
    }
    const result = await runCompose(payload)
    if (!result.ok) {
      const status = result.errorCode === 'no_python_env' ? 503 : result.errorCode === 'invalid_request' ? 400 : 422
      return jsonResponse({ ok: false, error: result.errorCode || 'render_failed', message: result.message || '绘图失败' }, status)
    }
    return jsonResponse(result)
  } catch (error) {
    if (error instanceof PlotError) return jsonResponse({ ok: false, error: error.code, message: error.message }, 400)
    return jsonResponse({ ok: false, error: 'compose_failed', message: errorMessage(error) }, 500)
  }
}

async function handleSandboxChat(ctx, request) {
  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return jsonResponse({ ok: false, error: 'invalid_json', message: '请求体必须是 JSON' }, 400)
    let grid
    try {
      grid = sanitizeGrid(body)
    } catch (error) {
      if (error instanceof PlotError) return jsonResponse({ ok: false, error: error.code, message: error.message }, 400)
      throw error
    }
    let selection
    try {
      selection = sanitizeSelection(body.selection, grid.rows.length, grid.columns.length)
    } catch (error) {
      if (error instanceof PlotError) return jsonResponse({ ok: false, error: error.code, message: error.message }, 400)
      throw error
    }
    const sliced = sliceTable(grid.columns, grid.rows, selection)
    const provider = typeof body.provider === 'string' ? body.provider.trim() : ''
    const model = typeof body.model === 'string' ? body.model.trim() : ''
    const reasoningEffort = typeof body.reasoningEffort === 'string' ? body.reasoningEffort.trim().slice(0, 64) : ''
    const result = await handleModelPlot(ctx, {
      provider,
      model,
      reasoningEffort: reasoningEffort || undefined,
      messages: body.messages,
      columns: sliced.columns,
      rows: sliced.rows,
      selection: {
        orientation: selection.orientation,
        rowStart: selection.rowStart, rowEnd: selection.rowEnd,
        colStart: selection.colStart, colEnd: selection.colEnd,
      },
      signal: request.signal,
    })
    return jsonResponse({ ok: true, ...result })
  } catch (error) {
    if (error instanceof PlotError) {
      return jsonResponse({ ok: false, error: error.code, message: error.message }, 400)
    }
    const status = error && Number.isInteger(error.status) ? error.status : 500
    const code = error && error.code ? String(error.code) : 'model_plot_failed'
    return jsonResponse({ ok: false, error: code, message: errorMessage(error) }, status)
  }
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}