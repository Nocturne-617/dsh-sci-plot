/**
 * 模型脚本绘图（沙箱）：由所选模型编写 matplotlib / seaborn 脚本，
 * 在插件独立沙箱目录中执行并取回生成的图片。
 *
 * 与「自动成图」（/api/sci-plot/render）完全分开：
 *  - 本模块调用宿主 LLM（ctx.llm.prepareCall / call.stream），不走固定图型模板；
 *  - 脚本在 <DSH_HOME>/sci-plot/sandbox/<runId>/ 中运行，数据写成同目录 data.csv；
 *  - 子进程使用干净环境（去掉 PYTHONPATH 与 KEY/TOKEN/SECRET 等敏感变量）、-I 隔离模式、90 秒超时；
 *  - 只读取该目录下生成的图片文件返回界面。
 */
import { spawn, execFileSync } from 'node:child_process'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pythonEnv, pngPixelSize, resolvePython, dataRoot } from './python.js'

const MAX_HISTORY = 20
const MAX_MESSAGE_CHARS = 24000
const MAX_SCRIPT_CHARS = 120000
const SANDBOX_TIMEOUT_MS = 90000
const KEEP_SANDBOX_DIRS = 20
const MAX_OUTPUT_CHARS = 8000

function makeError(status, code, message) {
  const err = new Error(message)
  err.status = status
  err.code = code
  return err
}

function newRunId() {
  const d = new Date()
  const pad = (n, w = 2) => String(n).padStart(w, '0')
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
  return `${stamp}-${Math.random().toString(36).slice(2, 8)}`
}

function clipText(s, max) {
  const t = String(s === undefined || s === null ? '' : s)
  return t.length > max ? t.slice(-max) : t
}

/* ------------------------------ 数据上下文 ------------------------------ */

function inferType(rows, colIndex, rowLimit = 2000) {
  let seen = 0
  let numeric = 0
  for (let i = 0; i < Math.min(rows.length, rowLimit); i++) {
    const s = String(rows[i] && rows[i][colIndex] !== undefined && rows[i][colIndex] !== null ? rows[i][colIndex] : '').trim()
    if (!s) continue
    seen++
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)) numeric++
  }
  if (!seen) return 'text'
  return numeric === seen ? 'number' : 'text'
}

function csvCell(v) {
  const s = v === undefined || v === null ? '' : String(v)
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

function tableToCsv(columns, rows) {
  const lines = [columns.map(csvCell).join(',')]
  for (const r of rows) lines.push(r.map(csvCell).join(','))
  return lines.join('\r\n') + '\r\n'
}

function dataContextText(columns, rows, selection) {
  const types = columns.map((_, i) => inferType(rows, i))
  const lines = []
  lines.push(`- 数据文件：data.csv（当前工作目录下，UTF-8 编码，含表头）`)
  lines.push(`- 数据规模：${rows.length} 行 × ${columns.length} 列`)
  if (selection) {
    const s = selection
    lines.push(`- 当前选区：${s.orientation === 'rows' ? '按行' : '按列'}，第 ${s.rowStart}–${s.rowEnd} 行、第 ${s.colStart}–${s.colEnd} 列（已按该范围裁剪写入 data.csv）`)
  }
  lines.push('- 列信息（列名 [类型]）：')
  for (let i = 0; i < columns.length; i++) lines.push(`  ${i + 1}. ${columns[i]} [${types[i] === 'number' ? '数值' : '文本'}]`)
  lines.push('- 前 5 行数据预览：')
  const shownCols = Math.min(columns.length, 16)
  lines.push(columns.slice(0, shownCols).join(' | '))
  for (const r of rows.slice(0, 5)) {
    lines.push(r.slice(0, shownCols).map((v) => { const s = String(v === undefined || v === null ? '' : v); return s.length > 24 ? s.slice(0, 24) + '…' : s }).join(' | '))
  }
  if (columns.length > shownCols) lines.push(`（其余 ${columns.length - shownCols} 列请在脚本中直接读取 data.csv 查看）`)
  return lines.join('\n')
}

function systemPrompt(columns, rows, selection) {
  return [
    '你是一位严谨的科研绘图助手，负责根据用户要求编写 Python 绘图脚本，并在插件的隔离沙箱中运行。',
    '',
    '## 当前数据',
    dataContextText(columns, rows, selection),
    '',
    '## 运行环境',
    '- Python 3，已安装 numpy、pandas、matplotlib、seaborn；非交互后端（Agg）。',
    '- 当前工作目录只包含 data.csv；脚本从此目录运行，可读写当前目录。',
    '- 不允许联网、不允许调用 plt.show()、不允许 input()、不要修改或删除 data.csv。',
    '- 运行时限 90 秒；不要在脚本里打印超大段文本。',
    '',
    '## 输出要求',
    '- 需要画图时，把完整可运行的脚本放在**一个** ```python 代码块中，脚本必须：',
    '  1. 用 `pd.read_csv("data.csv")` 读取当前数据（不要硬编码数据）；',
    '  2. 使用 matplotlib / seaborn 绘制论文级图：画幅清晰、中文正常显示、配色协调、坐标轴与图例完整；',
    '  3. 明确把主图保存到当前目录 `figure.png`（dpi=300，bbox_inches="tight"）；',
    '  4. 可选同时保存 `figure.svg` 与 `figure.pdf`（矢量）；最后调用 `plt.close()`。',
    '- 中文字体请设置：`plt.rcParams["font.family"] = ["Arial", "Microsoft YaHei", "SimHei", "Noto Sans CJK SC", "DejaVu Sans"]`，并设置 `axes.unicode_minus = False`。',
    '- 可用 Okabe-Ito 色盲友好配色：`["#0072B2","#E69F00","#009E73","#CC79A7","#D55E00","#56B4E9","#8C564B","#7F7F7F","#BCBD22","#17BECF"]`。',
    '- 图要准确反映数据，不得编造数据点；不确定用户意图时可以先用简短文字询问，不要输出代码块。',
    '- 模型回复正文用中文简要说明你的绘图思路 / 脚本做了什么（不需要长篇大论）。',
    '',
    '## 沙箱执行反馈',
    '- 每次回复中的 Python 脚本都会被执行；若成功，对话历史里会附带 `[沙箱执行结果] 成功…` 及图片已生成提示；',
    '- 若失败，会附带 `[沙箱执行结果] 失败…` 与 stderr 尾部。请根据错误返回修正后的完整脚本（仍放在一个 ```python 代码块中）。',
    '- 历史中的图片不会重新发给你，只能依据文字反馈修改。',
  ].join('\n')
}

/* ------------------------------ 调用模型 ------------------------------ */

async function streamLlmText(ctx, { provider, model, system, messages, signal, maxTokens, reasoningEffort }) {
  if (!ctx || !ctx.llm || typeof ctx.llm.prepareCall !== 'function') {
    throw makeError(500, 'llm_unavailable', '当前 dsh 宿主不支持模型调用（ctx.llm.prepareCall 不可用）')
  }
  let call
  try {
    call = await ctx.llm.prepareCall({
      provider,
      model,
      maxTokens: maxTokens || 8192,
      ...(reasoningEffort ? { reasoningEffort } : {}),
    }, signal)
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    throw makeError(502, 'model_failed', '无法准备模型调用：' + msg)
  }
  const llmMessages = messages.map((m) => ({
    role: m.role,
    content: [{ type: 'text', text: typeof m.content === 'string' ? m.content : '' }],
  }))
  const options = {
    ...call.config,
    system,
    messages: llmMessages,
    ...(signal ? { signal } : {}),
  }
  let text = ''
  let finish = null
  try {
    for await (const ev of call.stream(options)) {
      if (signal && typeof signal.throwIfAborted === 'function') signal.throwIfAborted()
      if (ev && ev.type === 'text-delta' && typeof ev.text === 'string') text += ev.text
      if (ev && ev.type === 'finish') finish = ev.reason || null
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    throw makeError(502, 'model_failed', '模型调用失败：' + msg)
  }
  if (finish && finish.kind === 'error') {
    const msg = finish.failure && (finish.failure.message || finish.failure.code)
    throw makeError(502, 'model_failed', '模型返回错误' + (msg ? '：' + msg : ''))
  }
  return text.trim()
}

/** 取回复里最后一个 Python 代码块（没有语言标注的代码块也接受） */
export function extractPythonCode(text) {
  const src = String(text || '')
  const re = /```(?:python|py)?[ \t]*\r?\n([\s\S]*?)```/gi
  const blocks = []
  let m
  while ((m = re.exec(src)) !== null) {
    const code = m[1].trim()
    if (code) blocks.push(code)
  }
  return blocks.length ? blocks[blocks.length - 1] : null
}

/* ------------------------------ 沙箱执行 ------------------------------ */

function sandboxEnv(runDir) {
  const env = pythonEnv({
    MPLBACKEND: 'Agg',
    MPLCONFIGDIR: join(dataRoot(), 'cache', 'mplconfig'),
    TMPDIR: runDir,
    TMP: runDir,
    TEMP: runDir,
    SCI_PLOT_SANDBOX: '1',
  })
  // 不把宿主进程里的凭据类变量暴露给模型生成的脚本
  for (const key of Object.keys(env)) {
    if (/(KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH)/i.test(key)) delete env[key]
  }
  return env
}

function killChild(child) {
  try {
    if (process.platform === 'win32' && child.pid) {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    } else {
      child.kill('SIGKILL')
    }
  } catch {
    try { child.kill() } catch { /* ignore */ }
  }
}

function runPythonScript(py, scriptPath, runDir) {
  return new Promise((resolve) => {
    let child
    try {
      // -I：隔离模式（忽略 PYTHONPATH / 用户 site，避免宿主环境污染脚本）
      child = spawn(py.cmd, [...py.args, '-I', scriptPath], {
        cwd: runDir,
        env: sandboxEnv(runDir),
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      resolve({ ok: false, exitCode: null, stdout: '', stderr: '', error: '无法启动 Python：' + (error instanceof Error ? error.message : String(error)), timedOut: false })
      return
    }
    let stdout = ''
    let stderr = ''
    let settled = false
    let timedOut = false
    const finish = (value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => {
      timedOut = true
      killChild(child)
      finish({ ok: false, exitCode: null, stdout, stderr, error: `脚本运行超时（超过 ${Math.round(SANDBOX_TIMEOUT_MS / 1000)} 秒），已终止`, timedOut: true })
    }, SANDBOX_TIMEOUT_MS)
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (c) => { if (stdout.length < 65536) stdout += c })
    child.stderr.on('data', (c) => { if (stderr.length < 65536) stderr += c })
    child.on('error', (error) => {
      finish({ ok: false, exitCode: null, stdout, stderr, error: 'Python 进程启动失败：' + (error instanceof Error ? error.message : String(error)), timedOut: false })
    })
    child.on('close', (code) => {
      finish({
        ok: code === 0 && !timedOut,
        exitCode: code,
        stdout,
        stderr,
        error: code === 0 ? '' : `脚本以退出码 ${code} 结束`,
        timedOut: false,
      })
    })
  })
}

async function pruneSandbox(root) {
  try {
    const names = (await readdir(root, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name).sort()
    for (const name of names.slice(0, Math.max(0, names.length - KEEP_SANDBOX_DIRS))) {
      await rm(join(root, name), { recursive: true, force: true }).catch(() => {})
    }
  } catch { /* ignore */ }
}

async function executeInSandbox(code, columns, rows) {
  const py = await resolvePython()
  if (!py.ok) {
    return { ok: false, code, error: 'no_python_env', message: py.hint, stdout: '', stderr: '', figure: null, elapsedMs: 0 }
  }
  if (code.length > MAX_SCRIPT_CHARS) {
    return { ok: false, code, error: 'script_too_large', message: '生成的脚本过长，无法在沙箱中执行', stdout: '', stderr: '', figure: null, elapsedMs: 0 }
  }
  const started = Date.now()
  const root = join(dataRoot(), 'sandbox')
  const id = newRunId()
  const runDir = join(root, id)
  await mkdir(runDir, { recursive: true })
  try {
    await writeFile(join(runDir, 'data.csv'), tableToCsv(columns, rows), 'utf8')
    await writeFile(join(runDir, 'model_plot.py'), code, 'utf8')
    const run = await runPythonScript(py, 'model_plot.py', runDir)
    let entries = []
    try { entries = await readdir(runDir, { withFileTypes: true }) } catch { /* ignore */ }
    const fileNames = entries.filter((e) => e.isFile()).map((e) => e.name)
    const pngNames = fileNames.filter((n) => /\.png$/i.test(n)).sort((a, b) => (a === 'figure.png' ? -1 : b === 'figure.png' ? 1 : a.localeCompare(b)))
    const mainPng = pngNames[0] || null
    let figure = null
    let failReason = ''
    if (run.ok) {
      if (!mainPng) {
        failReason = '脚本执行成功，但当前目录下没有生成 PNG 图片（请把主图保存为工作目录下的 figure.png）'
      } else {
        const pngBuf = await readFile(join(runDir, mainPng))
        const px = pngPixelSize(pngBuf)
        const dpi = 300
        const svgName = fileNames.find((n) => n === 'figure.svg') || null
        const pdfName = fileNames.find((n) => n === 'figure.pdf') || null
        figure = {
          name: mainPng,
          png: `data:image/png;base64,${pngBuf.toString('base64')}`,
          svg: svgName ? `data:image/svg+xml;base64,${(await readFile(join(runDir, svgName))).toString('base64')}` : null,
          pdf: pdfName ? `data:application/pdf;base64,${(await readFile(join(runDir, pdfName))).toString('base64')}` : null,
          width: px ? px.width : null,
          height: px ? px.height : null,
          dpi,
          bytes: pngBuf.length,
        }
      }
    }
    return {
      ok: Boolean(run.ok && figure),
      code,
      stdout: clipText(run.stdout, MAX_OUTPUT_CHARS),
      stderr: clipText(run.stderr, MAX_OUTPUT_CHARS),
      error: run.ok ? failReason : (run.error || '脚本执行失败'),
      timedOut: Boolean(run.timedOut),
      figure,
      elapsedMs: Date.now() - started,
    }
  } catch (error) {
    return {
      ok: false, code, stdout: '', stderr: '',
      error: '沙箱执行失败：' + (error instanceof Error ? error.message : String(error)),
      figure: null, elapsedMs: Date.now() - started,
    }
  } finally {
    // 保留目录会让缓存/磁盘增长；图片已读进内存，失败信息已记录，清理本次运行目录
    await rm(runDir, { recursive: true, force: true }).catch(() => {})
    await pruneSandbox(root)
  }
}

/* ------------------------------ 请求处理 ------------------------------ */

/**
 * opts: { provider, model, reasoningEffort, messages, columns, rows, selection, signal }
 * 返回 { ok: true, reply, executed, elapsedMs }
 */
export async function handleModelPlot(ctx, opts) {
  const { provider, model, reasoningEffort, messages, columns, rows, selection, signal } = opts
  if (!provider || !model) throw makeError(400, 'missing_model', '请先选择已配置的模型')
  if (!Array.isArray(messages) || !messages.length) throw makeError(400, 'invalid_messages', '临时对话不能为空')
  if (messages.length > MAX_HISTORY) throw makeError(400, 'invalid_messages', `临时对话最多保留 ${MAX_HISTORY} 条消息，请清空后重试`)
  const cleanMessages = []
  for (const m of messages) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) throw makeError(400, 'invalid_messages', '对话消息角色只能是 user 或 assistant')
    const content = typeof m.content === 'string' ? m.content : ''
    if (!content.trim()) throw makeError(400, 'invalid_messages', '对话消息不能为空')
    if (content.length > MAX_MESSAGE_CHARS) throw makeError(400, 'invalid_messages', '单条消息内容过长')
    cleanMessages.push({ role: m.role, content })
  }
  if (cleanMessages[cleanMessages.length - 1].role !== 'user') {
    throw makeError(400, 'invalid_messages', '最后一条消息必须来自用户')
  }
  const system = systemPrompt(columns, rows, selection)
  const started = Date.now()
  const reply = await streamLlmText(ctx, {
    provider, model, system, messages: cleanMessages, signal, maxTokens: 8192, reasoningEffort,
  })
  if (!reply) throw makeError(502, 'empty_reply', '模型没有返回内容，请重试')
  const code = extractPythonCode(reply)
  let executed = null
  if (code) {
    executed = await executeInSandbox(code, columns, rows)
  }
  return {
    ok: true,
    reply,
    hasCode: Boolean(code),
    executed,
    elapsedMs: Date.now() - started,
  }
}