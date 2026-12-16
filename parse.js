/**
 * 数据文件解析：CSV / TSV / TXT 文本与 Excel（.xlsx .xls .xlsm）。
 *
 * - 文本编码：BOM（UTF-8 / UTF-16LE / UTF-16BE）优先，其次严格 UTF-8，失败回退 GB18030。
 * - CSV：自带 RFC 4180 解析器（引号、转义引号、字段内换行），自动识别逗号/制表符/分号/竖线分隔。
 * - Excel：随包分发的 SheetJS 0.20.3（vendor/xlsx-0.20.3，取自 SheetJS 官方 CDN，含许可证）。
 * - 输出统一为字符串网格 + 列类型（number / text），供客户端表格与 Python 绘图使用。
 */
import * as XLSX from './vendor/xlsx-0.20.3/xlsx.mjs'

export const MAX_FILE_BYTES = 32 * 1024 * 1024
export const MAX_ROWS = 200000
export const MAX_COLS = 200

const TEXT_EXTS = new Set(['csv', 'tsv', 'txt'])
const EXCEL_EXTS = new Set(['xlsx', 'xls', 'xlsm'])

export class PlotError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'PlotError'
    this.code = code
  }
}

const NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/

function extOf(fileName) {
  const s = String(fileName || '').toLowerCase()
  const i = s.lastIndexOf('.')
  return i >= 0 ? s.slice(i + 1) : ''
}

/* ------------------------------------------------------------------ */
/* 文本解码                                                             */
/* ------------------------------------------------------------------ */

function decodeText(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'UTF-8 (BOM)' }
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'UTF-16LE' }
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'UTF-16BE' }
  }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'UTF-8' }
  } catch { /* fall through */ }
  try {
    return { text: new TextDecoder('gb18030', { fatal: true }).decode(bytes), encoding: 'GB18030' }
  } catch { /* fall through */ }
  return { text: new TextDecoder('gb18030').decode(bytes), encoding: 'GB18030' }
}

/* ------------------------------------------------------------------ */
/* CSV 解析                                                             */
/* ------------------------------------------------------------------ */

export function parseDelimitedText(text, delimiter, { maxRows = 0 } = {}) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  let started = false
  const n = text.length
  let i = 0
  while (i < n) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue }
        inQuotes = false; i++; continue
      }
      field += ch; i++; continue
    }
    if (ch === '"' && field === '' && !started) { inQuotes = true; started = true; i++; continue }
    if (ch === delimiter) { row.push(field); field = ''; started = false; i++; continue }
    if (ch === '\r') {
      row.push(field); field = ''; started = false; rows.push(row); row = []
      i += (text[i + 1] === '\n' ? 2 : 1)
      if (maxRows && rows.length >= maxRows) return rows
      continue
    }
    if (ch === '\n') {
      row.push(field); field = ''; started = false; rows.push(row); row = []
      i++
      if (maxRows && rows.length >= maxRows) return rows
      continue
    }
    field += ch
    started = true
    i++
  }
  if (field !== '' || row.length > 0) { row.push(field); rows.push(row) }
  return rows
}

export function detectDelimiter(text) {
  const candidates = [',', '\t', ';', '|']
  let best = ','
  let bestScore = 0
  for (const d of candidates) {
    let rows
    try { rows = parseDelimitedText(text, d, { maxRows: 15 }) } catch { continue }
    const counts = rows
      .filter((r) => r.some((c) => c.trim() !== ''))
      .map((r) => r.length)
    if (!counts.length) continue
    const freq = new Map()
    for (const c of counts) freq.set(c, (freq.get(c) || 0) + 1)
    let mode = 0
    let modeCount = 0
    for (const [c, k] of freq) {
      if (c > mode || (c === mode && k > modeCount)) { mode = c; modeCount = k }
    }
    if (mode <= 1) continue
    const score = mode * (modeCount / counts.length)
    if (score > bestScore) { bestScore = score; best = d }
  }
  return { delimiter: best, label: delimiterLabel(best) }
}

function delimiterLabel(d) {
  if (d === ',') return '逗号'
  if (d === '\t') return '制表符'
  if (d === ';') return '分号'
  if (d === '|') return '竖线'
  return d
}

/* ------------------------------------------------------------------ */
/* 网格规整与列类型                                                      */
/* ------------------------------------------------------------------ */

function cellToString(v) {
  if (v === null || v === undefined) return ''
  if (typeof v === 'string') return v.trim()
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : ''
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'
  if (v instanceof Date) {
    const t = v.getTime()
    if (Number.isNaN(t)) return ''
    return v.toISOString().slice(0, 10)
  }
  return String(v).trim()
}

function isNumericCell(s) {
  if (s === '') return false
  return NUMBER_RE.test(s)
}

export function inferColumnType(rows, colIndex) {
  let seen = 0
  let numeric = 0
  const limit = Math.min(rows.length, 2000)
  for (let i = 0; i < limit; i++) {
    const v = rows[i]?.[colIndex]
    if (v === undefined || v === null) continue
    const s = typeof v === 'string' ? v.trim() : cellToString(v)
    if (s === '') continue
    seen++
    if (isNumericCell(s)) numeric++
    if (seen >= 300) break
  }
  if (seen === 0) return 'text'
  return numeric === seen ? 'number' : 'text'
}

function uniqueColumnNames(firstRow, colCount) {
  const names = []
  const used = new Map()
  for (let i = 0; i < colCount; i++) {
    let base = cellToString(firstRow?.[i])
    if (!base) base = '列' + (i + 1)
    let name = base
    const seen = used.get(base) || 0
    if (seen > 0) name = base + '_' + (seen + 1)
    used.set(base, seen + 1)
    // 避免生成的名字与已有列名（比如原始就叫 A_2）冲突
    let bump = 2
    while (names.includes(name)) {
      name = base + '_' + (seen + bump)
      bump++
    }
    names.push(name)
  }
  return names
}

function gridToTable(rawRows, { maxRows = MAX_ROWS, maxCols = MAX_COLS } = {}) {
  // 1. 规整成字符串网格
  let grid = []
  for (const r of rawRows) {
    if (!Array.isArray(r)) continue
    grid.push(r.map(cellToString))
  }
  // 2. 去掉开头的全空行
  while (grid.length && grid[0].every((c) => c === '')) grid.shift()
  // 3. 去掉结尾的全空行
  while (grid.length && grid[grid.length - 1].every((c) => c === '')) grid.pop()
  if (!grid.length) throw new PlotError('empty_file', '文件内容为空')
  // 4. 计算有效列数（去掉右侧全空列）
  let colCount = 0
  for (const r of grid) {
    for (let i = r.length - 1; i >= 0; i--) {
      if (r[i] !== '') { if (i + 1 > colCount) colCount = i + 1; break }
    }
  }
  if (colCount === 0) throw new PlotError('empty_file', '文件内容为空')
  let truncatedCols = false
  if (colCount > maxCols) { colCount = maxCols; truncatedCols = true }
  const headerRow = grid[0]
  const columns = uniqueColumnNames(headerRow, colCount)
  let body = grid.slice(1)
  let truncatedRows = false
  if (body.length > maxRows) { body = body.slice(0, maxRows); truncatedRows = true }
  const rows = body.map((r) => {
    const out = new Array(colCount)
    for (let i = 0; i < colCount; i++) out[i] = r[i] !== undefined ? r[i] : ''
    return out
  })
  if (!rows.length) throw new PlotError('empty_file', '文件只有表头，没有数据行')
  const types = columns.map((_, i) => inferColumnType(rows, i))
  return {
    columns: columns.map((name, i) => ({ name, type: types[i] })),
    rows,
    rowCount: rows.length,
    colCount,
    truncated: truncatedRows || truncatedCols,
  }
}

/* ------------------------------------------------------------------ */
/* Excel                                                                */
/* ------------------------------------------------------------------ */

function parseExcel(bytes, fileName) {
  let wb
  try {
    wb = XLSX.read(bytes, { type: 'buffer' })
  } catch (error) {
    throw new PlotError('excel_parse_failed', 'Excel 文件解析失败：' + (error instanceof Error ? error.message : String(error)))
  }
  const sheetNames = Array.isArray(wb.SheetNames) ? wb.SheetNames.slice() : []
  if (!sheetNames.length) throw new PlotError('empty_file', 'Excel 文件里没有工作表')
  const sheetName = sheetNames[0]
  const ws = wb.Sheets[sheetName]
  if (!ws) throw new PlotError('empty_file', 'Excel 文件里没有可读取的工作表')
  let aoa
  try {
    aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: false })
  } catch (error) {
    throw new PlotError('excel_parse_failed', 'Excel 工作表读取失败：' + (error instanceof Error ? error.message : String(error)))
  }
  const table = gridToTable(aoa)
  return {
    ok: true,
    ...table,
    meta: { kind: 'excel', fileName, sheetName, sheetNames },
  }
}

/* ------------------------------------------------------------------ */
/* 入口                                                                 */
/* ------------------------------------------------------------------ */

export function parseDataFile({ fileName, bytes }) {
  if (!(bytes instanceof Uint8Array)) throw new PlotError('missing_file', '请先选择数据文件')
  if (bytes.length === 0) throw new PlotError('empty_file', '文件为空')
  if (bytes.length > MAX_FILE_BYTES) {
    throw new PlotError('file_too_large', `文件超过 ${Math.round(MAX_FILE_BYTES / 1048576)} MB 上限`)
  }
  const ext = extOf(fileName)
  if (TEXT_EXTS.has(ext)) {
    const { text, encoding } = decodeText(bytes)
    if (!text.trim()) throw new PlotError('empty_file', '文件内容为空')
    const { delimiter, label } = detectDelimiter(text)
    const raw = parseDelimitedText(text, delimiter, { maxRows: MAX_ROWS + 2 })
    const table = gridToTable(raw)
    return {
      ok: true,
      ...table,
      meta: { kind: 'csv', fileName, delimiter: label, encoding },
    }
  }
  if (EXCEL_EXTS.has(ext)) return parseExcel(bytes, fileName)
  throw new PlotError('unsupported_file', '仅支持 CSV / TSV / TXT 与 Excel（.xlsx .xls .xlsm）文件')
}