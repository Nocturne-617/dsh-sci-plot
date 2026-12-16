/**
 * Python 绘图环境的发现与调用。
 *
 * 发现顺序：环境变量 SCI_PLOT_PYTHON → $DSH_HOME/sci-plot/venv 虚拟环境 → py -3 → python → python3
 * （Windows 额外检查用户级 Python 安装目录）。每个候选都要实际 import numpy/pandas/matplotlib/seaborn 才算可用。
 * 每次绘图 spawn 一个短生命周期进程运行 plot_worker.py：JSON 从 stdin 进，一行 @@RESULT@@ JSON 从 stdout 出。
 */
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdir, readFile, readdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const execFileAsync = promisify(execFile)
const pluginRoot = dirname(fileURLToPath(import.meta.url))

export const REQUIRED_PACKAGES = ['numpy', 'pandas', 'matplotlib', 'seaborn']
const RESULT_MARK = '@@RESULT@@ '
const RENDER_TIMEOUT_MS = 120000
const KEEP_OUTPUT_DIRS = 30

export function dshHome() {
  return process.env.DSH_HOME || join(homedir(), '.dsh')
}

export function dataRoot() {
  return join(dshHome(), 'sci-plot')
}

function venvPython() {
  return process.platform === 'win32'
    ? join(dataRoot(), 'venv', 'Scripts', 'python.exe')
    : join(dataRoot(), 'venv', 'bin', 'python')
}

function pythonCandidates() {
  const list = []
  if (process.env.SCI_PLOT_PYTHON && process.env.SCI_PLOT_PYTHON.trim()) {
    list.push({ cmd: process.env.SCI_PLOT_PYTHON.trim(), args: [], source: 'SCI_PLOT_PYTHON' })
  }
  list.push({ cmd: venvPython(), args: [], source: '插件虚拟环境' })
  if (process.platform === 'win32') {
    list.push({ cmd: 'py', args: ['-3'], source: 'py -3' })
    const home = homedir()
    const known = [
      join(home, 'AppData', 'Local', 'Python', 'bin', 'python.exe'),
      join(home, 'AppData', 'Local', 'Programs', 'Python', 'Python312', 'python.exe'),
      join(home, 'AppData', 'Local', 'Programs', 'Python', 'Python311', 'python.exe'),
      join(home, 'AppData', 'Local', 'Programs', 'Python', 'Python310', 'python.exe'),
      'C:\\Python312\\python.exe',
      'C:\\Python311\\python.exe',
    ]
    for (const p of known) {
      if (existsSync(p)) list.push({ cmd: p, args: [], source: p })
    }
  }
  list.push({ cmd: 'python', args: [], source: 'python' })
  list.push({ cmd: 'python3', args: [], source: 'python3' })
  return list
}

function cleanEnv(extra = {}) {
  const env = { ...process.env }
  // 避免宿主进程里其他工具注入的 PYTHONPATH / PYTHONHOME 干扰插件独立环境
  delete env.PYTHONPATH
  delete env.PYTHONHOME
  delete env.PYTHONSTARTUP
  return {
    ...env,
    PYTHONIOENCODING: 'utf-8',
    PYTHONUTF8: '1',
    MPLBACKEND: 'Agg',
    ...extra,
  }
}

const PROBE_CODE = [
  'import json,sys,importlib.util as u',
  "mods=['numpy','pandas','matplotlib','seaborn']",
  'missing=[m for m in mods if u.find_spec(m) is None]',
  "print('@@'+json.dumps({'version':sys.version.split()[0],'executable':sys.executable,'missing':missing}))",
].join(';')

async function probeCandidate(candidate) {
  try {
    const { stdout } = await execFileAsync(candidate.cmd, [...candidate.args, '-c', PROBE_CODE], {
      timeout: 15000,
      windowsHide: true,
      env: cleanEnv(),
      maxBuffer: 1024 * 1024,
    })
    const line = String(stdout || '').split(/\r?\n/).find((l) => l.startsWith('@@'))
    if (!line) return { ok: false, reason: '无探测输出' }
    const info = JSON.parse(line.slice(2))
    return {
      ok: true,
      missing: Array.isArray(info.missing) ? info.missing : [],
      version: info.version || '',
      executable: info.executable || candidate.cmd,
    }
  } catch (error) {
    return { ok: false, reason: error && error.code ? String(error.code) : '无法启动' }
  }
}

let resolved = null

export function venvSetupHint() {
  const home = dshHome()
  if (process.platform === 'win32') {
    const venvDir = join(home, 'sci-plot', 'venv')
    const py = join(venvDir, 'Scripts', 'python.exe')
    return [
      '未找到可用的 Python 绘图环境（需要 numpy、pandas、matplotlib、seaborn）。',
      '在命令行执行以下两条命令可为插件创建独立环境：',
      `  uv venv "${venvDir}" --python 3.12`,
      `  uv pip install --python "${py}" numpy pandas matplotlib seaborn`,
      '（没有 uv 时可用：python -m venv "' + venvDir + '" 后再用该环境的 pip 安装上面四个包）',
      '也可以设置环境变量 SCI_PLOT_PYTHON 指向已装好这些包的 python.exe。',
    ].join('\n')
  }
  const venvDir = join(home, 'sci-plot', 'venv')
  const py = join(venvDir, 'bin', 'python')
  return [
    '未找到可用的 Python 绘图环境（需要 numpy、pandas、matplotlib、seaborn）。',
    '在命令行执行以下两条命令可为插件创建独立环境：',
    `  uv venv "${venvDir}" --python 3.12`,
    `  uv pip install --python "${py}" numpy pandas matplotlib seaborn`,
    '也可以设置环境变量 SCI_PLOT_PYTHON 指向已装好这些包的 python。',
  ].join('\n')
}

export async function resolvePython({ force = false } = {}) {
  if (resolved && !force) return { ok: true, ...resolved }
  if (force) resolved = null
  const attempts = []
  for (const candidate of pythonCandidates()) {
    const probed = await probeCandidate(candidate)
    if (!probed.ok) {
      attempts.push({ source: candidate.source, detail: probed.reason })
      continue
    }
    if (probed.missing.length === 0) {
      resolved = {
        cmd: candidate.cmd,
        args: candidate.args,
        source: candidate.source,
        version: probed.version,
        executable: probed.executable,
      }
      return { ok: true, ...resolved }
    }
    attempts.push({ source: candidate.source, detail: '缺少 ' + probed.missing.join(', '), version: probed.version })
  }
  return { ok: false, attempts, hint: venvSetupHint() }
}

export async function envStatus({ force = false } = {}) {
  const result = await resolvePython({ force })
  if (result.ok) {
    return {
      ok: true,
      ready: true,
      source: result.source,
      python: result.executable,
      version: result.version,
      packages: REQUIRED_PACKAGES,
    }
  }
  return {
    ok: true,
    ready: false,
    packages: REQUIRED_PACKAGES,
    attempts: result.attempts,
    hint: result.hint,
  }
}

function newRunId() {
  const d = new Date()
  const pad = (n, w = 2) => String(n).padStart(w, '0')
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
  return `${stamp}-${Math.random().toString(36).slice(2, 8)}`
}

async function pruneOutputs(outRoot) {
  try {
    const entries = (await readdir(outRoot, { withFileTypes: true }))
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort()
    const stale = entries.slice(0, Math.max(0, entries.length - KEEP_OUTPUT_DIRS))
    for (const name of stale) {
      await rm(join(outRoot, name), { recursive: true, force: true }).catch(() => {})
    }
  } catch { /* ignore */ }
}

function runWorker(py, payload, timeoutMs) {
  return new Promise((resolve) => {
    const workerPath = join(pluginRoot, 'plot_worker.py')
    let child
    try {
      child = spawn(py.cmd, [...py.args, workerPath], {
        cwd: pluginRoot,
        env: cleanEnv(),
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      })
    } catch (error) {
      resolve({ ok: false, error: '无法启动 Python：' + (error instanceof Error ? error.message : String(error)) })
      return
    }
    let stdout = ''
    let stderr = ''
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => {
      try { child.kill() } catch { /* ignore */ }
      finish({ ok: false, error: `绘图超时（超过 ${Math.round(timeoutMs / 1000)} 秒）` })
    }, timeoutMs)
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      if (stdout.length < 8 * 1024 * 1024) stdout += chunk
    })
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 256 * 1024) stderr += chunk
    })
    child.on('error', (error) => {
      finish({ ok: false, error: 'Python 进程启动失败：' + (error instanceof Error ? error.message : String(error)) })
    })
    child.on('close', (code) => {
      const lines = stdout.split(/\r?\n/)
      const resultLine = [...lines].reverse().find((l) => l.startsWith(RESULT_MARK))
      if (!resultLine) {
        const tail = stderr.trim().split(/\r?\n/).slice(-4).join('\n')
        finish({ ok: false, error: 'Python 绘图进程异常退出' + (code !== null && code !== undefined ? `（退出码 ${code}）` : '') + (tail ? '：' + tail : '') })
        return
      }
      try {
        const parsed = JSON.parse(resultLine.slice(RESULT_MARK.length))
        finish({ ok: true, result: parsed, stderr })
      } catch (error) {
        finish({ ok: false, error: '绘图结果解析失败：' + (error instanceof Error ? error.message : String(error)) })
      }
    })
    try {
      child.stdin.end(JSON.stringify(payload), 'utf8')
    } catch (error) {
      finish({ ok: false, error: '向 Python 传递请求失败：' + (error instanceof Error ? error.message : String(error)) })
    }
  })
}

function fileToDataUrl(path, mime) {
  return readFile(path).then((buf) => `data:${mime};base64,${buf.toString('base64')}`)
}

/**
 * 调用 Python 绘图。payload 由 index.js 校验并清洗后传入。
 * 成功返回 { ok:true, id, warnings, stats, files:{png,svg,pdf}, elapsedMs }；
 * 失败返回 { ok:false, errorCode, message }。
 */
export async function runRender(payload) {
  const py = await resolvePython()
  if (!py.ok) {
    return { ok: false, errorCode: 'no_python_env', message: py.hint }
  }
  const outRoot = join(dataRoot(), 'output')
  const id = newRunId()
  const outputDir = join(outRoot, id)
  await mkdir(outputDir, { recursive: true })

  const started = Date.now()
  let proc = await runWorker(py, { ...payload, outputDir }, RENDER_TIMEOUT_MS)
  if (!proc.ok && /无法启动|ENOENT/.test(proc.error || '')) {
    // 缓存的环境可能已被移动或删除，强制重新探测一次
    const retry = await resolvePython({ force: true })
    if (retry.ok) {
      const retryId = newRunId()
      const retryDir = join(outRoot, retryId)
      await mkdir(retryDir, { recursive: true })
      const retried = await runWorker(retry, { ...payload, outputDir: retryDir }, RENDER_TIMEOUT_MS)
      if (retried.ok) {
        await rm(outputDir, { recursive: true, force: true }).catch(() => {})
        proc = retried
        proc.outputDir = retryDir
        proc.runId = retryId
      }
    }
  }
  if (!proc.ok) {
    await rm(outputDir, { recursive: true, force: true }).catch(() => {})
    return { ok: false, errorCode: 'render_failed', message: proc.error || '绘图失败' }
  }
  const result = proc.result
  const usedDir = proc.outputDir || outputDir
  const usedId = proc.runId || id
  if (!result || result.ok !== true) {
    await rm(usedDir, { recursive: true, force: true }).catch(() => {})
    const code = (result && result.code) || 'render_failed'
    const message = (result && result.error) || '绘图失败'
    const extra = code === 'missing_packages'
      ? { errorCode: code, message: message + '\n' + venvSetupHint() }
      : { errorCode: code, message }
    return { ok: false, ...extra }
  }
  try {
    const [png, svg, pdf] = await Promise.all([
      fileToDataUrl(join(usedDir, 'figure.png'), 'image/png'),
      fileToDataUrl(join(usedDir, 'figure.svg'), 'image/svg+xml'),
      fileToDataUrl(join(usedDir, 'figure.pdf'), 'application/pdf'),
    ])
    await pruneOutputs(outRoot)
    return {
      ok: true,
      id: usedId,
      chartType: payload.chartType,
      warnings: Array.isArray(result.warnings) ? result.warnings : [],
      notes: Array.isArray(result.notes) ? result.notes : [],
      stats: result.stats && typeof result.stats === 'object' ? result.stats : {},
      elapsedMs: Date.now() - started,
      files: { png, svg, pdf },
    }
  } catch (error) {
    await rm(usedDir, { recursive: true, force: true }).catch(() => {})
    return { ok: false, errorCode: 'render_failed', message: '读取绘图产物失败：' + (error instanceof Error ? error.message : String(error)) }
  }
}