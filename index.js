/**
 * Host half of the scientific plotting plugin.
 *
 * 路由：
 *   GET  /api/sci-plot/env     探测本机可用的 Python 绘图环境（matplotlib/seaborn）及自动安装进度
 *   POST /api/sci-plot/setup   在后台自动补齐绘图环境（创建插件 venv 并安装依赖）
 *   POST /api/sci-plot/parse   解析上传的 CSV / Excel 文件（base64）为表格
 *   POST /api/sci-plot/render  把表格与图型交给 Python 绘图，返回 PNG / SVG / PDF 的 data URL
 */
import { parseDataFile, PlotError, MAX_FILE_BYTES, MAX_ROWS, MAX_COLS } from './parse.js'
import { envStatus, runRender, startSetup } from './python.js'

export const name = 'sci-plot'
export const inject = ['connection']

export const ENV_PATH = '/api/sci-plot/env'
export const SETUP_PATH = '/api/sci-plot/setup'
export const PARSE_PATH = '/api/sci-plot/parse'
export const RENDER_PATH = '/api/sci-plot/render'

export const CHART_TYPES = ['line', 'scatter', 'bar', 'area', 'box', 'violin', 'hist', 'heatmap']

const MAX_CELLS = 2000000
const MAX_Y_COLUMNS = 20

export function apply(ctx) {
  const routes = [
    [ENV_PATH, ['GET'], 'buffered', (req) => handleEnv(req)],
    [SETUP_PATH, ['POST'], 'buffered', (req) => handleSetup(req)],
    [PARSE_PATH, ['POST'], 'buffered', (req) => handleParse(req)],
    [RENDER_PATH, ['POST'], 'buffered', (req) => handleRender(req)],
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
    const columnSet = new Set(grid.columns)
    let xColumn = typeof body.xColumn === 'string' && body.xColumn.trim() ? body.xColumn.trim() : null
    if (xColumn && !columnSet.has(xColumn)) xColumn = null
    let yColumns = Array.isArray(body.yColumns)
      ? body.yColumns.map((y) => String(y)).filter((y) => columnSet.has(y))
      : []
    yColumns = [...new Set(yColumns)]
    if (yColumns.length > MAX_Y_COLUMNS) {
      return jsonResponse({ ok: false, error: 'invalid_data', message: `一次最多绘制 ${MAX_Y_COLUMNS} 个数值列` }, 400)
    }
    if (chartType !== 'heatmap' && yColumns.length === 0) {
      return jsonResponse({ ok: false, error: 'invalid_data', message: '请至少选择一个数值列' }, 400)
    }
    const payload = {
      chartType,
      columns: grid.columns,
      rows: grid.rows,
      xColumn: chartType === 'hist' || chartType === 'heatmap' ? null : xColumn,
      yColumns: chartType === 'heatmap' ? [] : yColumns,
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

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}