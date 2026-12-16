/**
 * 数据选区与生成数列的校验/裁剪工具（宿主与测试共用）。
 *
 * selection: {
 *   orientation: 'columns' | 'rows',   // 按列（列作系列）或按行（行作系列）
 *   rowStart, rowEnd: 1-based 数据行范围（含端点；null 表示到边界）
 *   colStart, colEnd: 1-based 列范围（含端点；null 表示到边界）
 * }
 * 行号只数数据行（不含表头），与界面预览的 # 列一致。
 */
import { PlotError } from './parse.js'

export function sanitizeSelection(raw, rowCount, colCount) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const orientation = src.orientation === 'rows' ? 'rows' : 'columns'
  const bound = (value, fallback, min, max) => {
    if (value === null || value === undefined || value === '') return fallback
    const n = Number(value)
    if (!Number.isFinite(n)) return fallback
    const i = Math.trunc(n)
    return Math.max(min, Math.min(max, i))
  }
  let rowStart = bound(src.rowStart, 1, 1, rowCount)
  let rowEnd = bound(src.rowEnd, rowCount, 1, rowCount)
  if (rowStart > rowEnd) { const t = rowStart; rowStart = rowEnd; rowEnd = t }
  let colStart = bound(src.colStart, 1, 1, colCount)
  let colEnd = bound(src.colEnd, colCount, 1, colCount)
  if (colStart > colEnd) { const t = colStart; colStart = colEnd; colEnd = t }
  const explicitRows = (src.rowStart !== null && src.rowStart !== undefined && src.rowStart !== '')
    || (src.rowEnd !== null && src.rowEnd !== undefined && src.rowEnd !== '')
  const explicitCols = (src.colStart !== null && src.colStart !== undefined && src.colStart !== '')
    || (src.colEnd !== null && src.colEnd !== undefined && src.colEnd !== '')
  return {
    orientation,
    rowStart, rowEnd, colStart, colEnd,
    explicitRows, explicitCols,
    rowCount, colCount,
  }
}

/** 按选区裁剪表格；返回新的列名与行（均为新数组）。 */
export function sliceTable(columns, rows, selection) {
  const cols = columns.slice(selection.colStart - 1, selection.colEnd)
  const slicedRows = rows.slice(selection.rowStart - 1, selection.rowEnd).map((r) => r.slice(selection.colStart - 1, selection.colEnd))
  return { columns: cols, rows: slicedRows }
}

export function describeSelection(selection) {
  const parts = [selection.orientation === 'rows' ? '按行' : '按列']
  if (selection.explicitRows) parts.push(`第 ${selection.rowStart}–${selection.rowEnd} 行`)
  if (selection.explicitCols) parts.push(`第 ${selection.colStart}–${selection.colEnd} 列`)
  return parts.join('，')
}

const SEQ_KINDS = new Set(['arithmetic', 'geometric'])
const X_SEQ_CHARTS = new Set(['line', 'scatter', 'bar', 'area'])

function sanitizeOneSequence(raw, axis) {
  if (!raw || typeof raw !== 'object' || raw.enabled === false) return null
  // 允许直接传 { kind, start, param }（未带 enabled 字段也视为启用）
  const kind = String(raw.kind || 'arithmetic').toLowerCase()
  if (!SEQ_KINDS.has(kind)) {
    throw new PlotError('invalid_sequence', `${axis === 'x' ? '横轴' : '纵轴'}生成数列类型只能是等差或等比`)
  }
  const start = Number(raw.start)
  const param = Number(raw.param)
  if (!Number.isFinite(start)) throw new PlotError('invalid_sequence', `${axis === 'x' ? '横轴' : '纵轴'}生成数列的起始项必须是有限数字`)
  if (!Number.isFinite(param)) {
    throw new PlotError('invalid_sequence', axis === 'x'
      ? '横轴生成数列的公差/公比必须是有限数字'
      : '纵轴生成数列的公差/公比必须是有限数字')
  }
  if (kind === 'geometric' && (start === 0 || param <= 0)) {
    throw new PlotError('invalid_sequence', '等比数列要求起始项不为 0 且公比大于 0')
  }
  return { kind, start, param }
}

/**
 * 校验生成数列配置。规则：
 *  - 不能同时启用横轴与纵轴生成数列；
 *  - 横轴生成数列只支持折线/散点/柱状/面积图；
 *  - 纵轴生成数列支持除相关性热力图外的图型；按行模式下箱线图/小提琴图不支持纵轴生成数列。
 */
export function sanitizeSequence(raw, chartType, orientation) {
  if (!raw || typeof raw !== 'object') return { x: null, y: null }
  const x = sanitizeOneSequence(raw.x, 'x')
  const y = sanitizeOneSequence(raw.y, 'y')
  if (x && y) throw new PlotError('invalid_sequence', '横轴与纵轴不能同时使用生成数列，请保留其中一边使用真实数据')
  if (x && !X_SEQ_CHARTS.has(chartType)) {
    throw new PlotError('invalid_sequence', '当前图型不支持横轴生成数列（仅折线图、散点图、柱状图、面积图支持）')
  }
  if (y && chartType === 'heatmap') {
    throw new PlotError('invalid_sequence', '相关性热力图不支持纵轴生成数列')
  }
  if (y && orientation === 'rows' && (chartType === 'box' || chartType === 'violin')) {
    throw new PlotError('invalid_sequence', '按行模式下箱线图/小提琴图不支持纵轴生成数列')
  }
  return { x, y }
}