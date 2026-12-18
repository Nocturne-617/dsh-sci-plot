/**
 * Python 绘图环境的发现、自动补齐与调用。
 *
 * 1) 可用环境探测顺序：
 *    SCI_PLOT_PYTHON → 插件虚拟环境 <DSH_HOME>/sci-plot/venv → DSH 内置运行时 Python
 *    （<DSH_HOME>/dsh-runtimes/* /dependencies/python）→ py -3 / 已知 Python 安装路径 → python / python3。
 *    每个候选都必须实际可 import numpy/pandas/matplotlib/seaborn 才算可用。
 * 2) 自动补齐（setupEnvironment）：
 *    优先使用 DSH 内置运行时 Python（自带 numpy/pandas/pip，无需下载 Python 本体）作为基础解释器，
 *    创建 --system-site-packages 的插件独立 venv，再用 pip 安装 requirements.txt（matplotlib / seaborn 等），
 *    按 默认源 → 清华 TUNA → 阿里云 → 中科大 USTC 依次重试；没有可用 Python 时若本机有 uv，则用 uv 准备
 *    Python 3.12 并创建 venv。
 * 3) 渲染时每次 spawn 一个短生命周期进程运行 plot_worker.py：JSON 从 stdin 进，一行 @@RESULT@@ JSON 从 stdout 出。
 */
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdir, readFile, readdir, rm, stat } from 'node:fs/promises'
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const execFileAsync = promisify(execFile)
const pluginRoot = dirname(fileURLToPath(import.meta.url))

export const REQUIRED_PACKAGES = ['numpy', 'pandas', 'matplotlib', 'seaborn']
const RESULT_MARK = '@@RESULT@@ '
const RENDER_TIMEOUT_MS = 120000
const KEEP_OUTPUT_DIRS = 30
const MIN_PYTHON = [3, 10]
const UV_PYTHON_VERSION = '3.12'
const REQUIREMENTS_FILE = join(pluginRoot, 'requirements.txt')

const MIRROR_ATTEMPTS = [
  { label: '默认源', index: null },
  { label: '清华 TUNA', index: 'https://pypi.tuna.tsinghua.edu.cn/simple' },
  { label: '阿里云', index: 'https://mirrors.aliyun.com/pypi/simple/' },
  { label: '中科大 USTC', index: 'https://pypi.mirrors.ustc.edu.cn/simple' },
]

const MIRROR_PROBE_TIMEOUT_MS = 3000
const MIRROR_PROBE_MAX_BYTES = 64 * 1024
const MIRROR_PROBE_PACKAGE = 'matplotlib'

/** 默认源的索引地址（遵循 PIP_INDEX_URL，未设置时用官方 PyPI） */
function defaultIndexUrl() {
  const raw = process.env.PIP_INDEX_URL
  if (raw && /^https?:\/\//i.test(raw.trim())) return raw.trim()
  return 'https://pypi.org/simple/'
}

export function dshHome() {
  return process.env.DSH_HOME || join(homedir(), '.dsh')
}

export function dataRoot() {
  return join(dshHome(), 'sci-plot')
}

function venvDir() {
  return join(dataRoot(), 'venv')
}

export function venvPython() {
  return process.platform === 'win32'
    ? join(venvDir(), 'Scripts', 'python.exe')
    : join(venvDir(), 'bin', 'python')
}

/* ------------------------------------------------------------------ */
/* Python 候选与探测                                                    */
/* ------------------------------------------------------------------ */

function dedupeCandidates(list) {
  const seen = new Set()
  const out = []
  for (const c of list) {
    if (!c || !c.cmd) continue
    const key = process.platform === 'win32' ? c.cmd.toLowerCase() : c.cmd
    if (seen.has(key)) continue
    seen.add(key)
    out.push(c)
  }
  return out
}

/** DSH 随应用分发并安装到 ~/.dsh/dsh-runtimes 的 Python 运行时（python 3.12 + pip + numpy/pandas 等） */
function runtimePythonCandidates() {
  const roots = []
  if (process.env.DSH_RUNTIMES_DIR) roots.push(process.env.DSH_RUNTIMES_DIR)
  roots.push(join(dshHome(), 'dsh-runtimes'), join(homedir(), '.dsh', 'dsh-runtimes'))
  const seenRoot = new Set()
  const out = []
  for (const root of roots) {
    if (!root || seenRoot.has(root) || !existsSync(root)) continue
    seenRoot.add(root)
    let names = []
    try { names = readdirSync(root) } catch { continue }
    names.sort((a, b) => {
      const pa = a === 'dsh-primary-runtime' ? 0 : 1
      const pb = b === 'dsh-primary-runtime' ? 0 : 1
      return pa - pb || a.localeCompare(b)
    })
    for (const name of names) {
      const dep = join(root, name, 'dependencies', 'python')
      const exes = process.platform === 'win32'
        ? [join(dep, 'python.exe')]
        : [join(dep, 'bin', 'python3'), join(dep, 'bin', 'python')]
      for (const exe of exes) {
        if (existsSync(exe)) out.push({ cmd: exe, args: [], source: 'DSH 内置运行时 Python（' + name + '）', runtime: true })
      }
    }
  }
  return out
}

function systemPythonCandidates() {
  const list = []
  if (process.platform === 'win32') {
    list.push({ cmd: 'py', args: ['-3'], source: 'py -3' })
    const home = homedir()
    const known = [
      join(home, 'AppData', 'Local', 'Python', 'bin', 'python.exe'),
      join(home, 'AppData', 'Local', 'Programs', 'Python', 'Python313', 'python.exe'),
      join(home, 'AppData', 'Local', 'Programs', 'Python', 'Python312', 'python.exe'),
      join(home, 'AppData', 'Local', 'Programs', 'Python', 'Python311', 'python.exe'),
      join(home, 'AppData', 'Local', 'Programs', 'Python', 'Python310', 'python.exe'),
      'C:\\Python313\\python.exe',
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

/** 可用于“直接绘图”的候选（要求已装齐四个包） */
function pythonCandidates() {
  const list = []
  if (process.env.SCI_PLOT_PYTHON && process.env.SCI_PLOT_PYTHON.trim()) {
    list.push({ cmd: process.env.SCI_PLOT_PYTHON.trim(), args: [], source: 'SCI_PLOT_PYTHON' })
  }
  list.push({ cmd: venvPython(), args: [], source: '插件虚拟环境（' + venvDir() + '）' })
  list.push(...runtimePythonCandidates())
  list.push(...systemPythonCandidates())
  return dedupeCandidates(list)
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

export function pythonEnv(extra = {}) {
  return cleanEnv({
    // 让 matplotlib 字体缓存等写到插件自己的数据目录，避免在用户主目录留下 .matplotlib
    MPLCONFIGDIR: join(dataRoot(), 'cache', 'mplconfig'),
    ...extra,
  })
}

/** 递归统计目录占用字节数；不存在或失败返回 0 */
async function dirBytes(dir) {
  let total = 0
  let entries
  try { entries = await readdir(dir, { withFileTypes: true }) } catch { return 0 }
  for (const ent of entries) {
    const p = join(dir, ent.name)
    try {
      if (ent.isDirectory()) total += await dirBytes(p)
      else {
        const st = await stat(p)
        total += st.size || 0
      }
    } catch { /* 忽略无法读取的条目 */ }
  }
  return total
}

/**
 * 卸载插件前清理：删除插件在 <DSH_HOME>/sci-plot 下创建的全部内容
 * （独立虚拟环境 venv、pip/uv 缓存、uv 下载的 Python、matplotlib 配置缓存、临时文件、渲染输出与沙箱目录）。
 * 不会改动 DSH 内置运行时、系统 Python 或其他插件/用户数据。
 */
export async function cleanupEnvironment() {
  if (setupPromise || setup.state === 'installing') {
    const error = new Error('绘图环境正在准备中，请等待安装结束后再清理，或关闭 DSH 后手动删除数据目录')
    error.code = 'setup_running'
    throw error
  }
  const root = resolve(dataRoot())
  const expected = resolve(dshHome(), 'sci-plot')
  if (root !== expected || basename(root) !== 'sci-plot' || root === resolve(dshHome())) {
    const error = new Error('拒绝清理：目标路径不是插件的专用数据目录')
    error.code = 'unsafe_path'
    throw error
  }
  const existed = existsSync(root)
  const freedBytes = existed ? await dirBytes(root) : 0
  if (existed) {
    await rm(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 })
  }
  if (existsSync(root)) {
    const error = new Error('数据目录未能完全删除，可能有绘图进程仍在使用其中的文件，请关闭相关进程后重试')
    error.code = 'cleanup_failed'
    throw error
  }
  resolved = null
  lastProbeAttempts = []
  Object.assign(setup, {
    state: 'idle', stage: '', message: '', error: '', attempts: [], probes: [], logTail: '',
    python: '', startedAt: 0, finishedAt: 0,
  })
  return { removed: existed, freedBytes, path: root }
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
let lastProbeAttempts = []

export function venvSetupHint() {
  const home = dshHome()
  const vDir = join(home, 'sci-plot', 'venv')
  const py = process.platform === 'win32' ? join(vDir, 'Scripts', 'python.exe') : join(vDir, 'bin', 'python')
  const lines = [
    '未找到可用的 Python 绘图环境（需要 numpy、pandas、matplotlib、seaborn）。',
    '打开「科研绘图」面板会自动准备环境：优先用 DSH 内置 Python 创建独立虚拟环境并安装依赖，不会改动系统 Python。',
    '如果自动安装失败，也可以手动执行：',
    `  uv venv "${vDir}" --python 3.12`,
    `  uv pip install --python "${py}" -r requirements.txt`,
    '（没有 uv 时可用：python -m venv "' + vDir + '" 后再用该环境的 pip 安装）',
    '也可以设置环境变量 SCI_PLOT_PYTHON 指向已装好这些包的 python。',
  ]
  return lines.join('\n')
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
        runtime: Boolean(candidate.runtime),
      }
      lastProbeAttempts = attempts
      return { ok: true, ...resolved }
    }
    attempts.push({ source: candidate.source, detail: '缺少 ' + probed.missing.join(', '), version: probed.version })
  }
  lastProbeAttempts = attempts
  return { ok: false, attempts, hint: venvSetupHint() }
}

/* ------------------------------------------------------------------ */
/* 环境自动补齐                                                         */
/* ------------------------------------------------------------------ */

const BASE_PROBE_CODE = [
  'import json,sys,importlib.util as u',
  'v=sys.version_info',
  "print('@@'+json.dumps({'version':sys.version.split()[0],'ok':[v[0],v[1]]>=" + JSON.stringify(MIN_PYTHON) + ",'venv':u.find_spec('venv') is not None,'ensurepip':u.find_spec('ensurepip') is not None,'pip':u.find_spec('pip') is not None,'executable':sys.executable}))",
].join(';')

function baseCandidates() {
  const list = []
  if (process.env.SCI_PLOT_PYTHON && process.env.SCI_PLOT_PYTHON.trim()) {
    list.push({ cmd: process.env.SCI_PLOT_PYTHON.trim(), args: [], source: 'SCI_PLOT_PYTHON' })
  }
  list.push(...runtimePythonCandidates())
  list.push(...systemPythonCandidates())
  return dedupeCandidates(list)
}

async function probeBase(candidate) {
  try {
    const { stdout } = await execFileAsync(candidate.cmd, [...candidate.args, '-c', BASE_PROBE_CODE], {
      timeout: 15000,
      windowsHide: true,
      env: cleanEnv(),
      maxBuffer: 1024 * 1024,
    })
    const line = String(stdout || '').split(/\r?\n/).find((l) => l.startsWith('@@'))
    if (!line) return { ok: false, reason: '无探测输出' }
    const info = JSON.parse(line.slice(2))
    if (!info.ok) return { ok: false, reason: 'Python 版本过低（' + info.version + '，需要 3.10+）' }
    if (!info.venv) return { ok: false, reason: '缺少 venv 模块' }
    return { ok: true, version: info.version, executable: info.executable || candidate.cmd, hasPip: Boolean(info.pip) || Boolean(info.ensurepip) }
  } catch (error) {
    return { ok: false, reason: error && error.code ? String(error.code) : '无法启动' }
  }
}

async function findBaseInterpreter() {
  const tried = []
  for (const candidate of baseCandidates()) {
    const probed = await probeBase(candidate)
    if (probed.ok) return { base: { ...candidate, ...probed }, tried }
    tried.push({ source: candidate.source, detail: probed.reason })
  }
  return { base: null, tried }
}

function uvCandidates() {
  const list = []
  const exe = process.platform === 'win32' ? 'uv.exe' : 'uv'
  if (process.env.SCI_PLOT_UV) list.push(process.env.SCI_PLOT_UV)
  if (process.env.UV) list.push(process.env.UV)
  const home = homedir()
  const known = [
    join(home, '.local', 'bin', exe),
    join(home, '.cargo', 'bin', exe),
    ...(process.platform === 'win32'
      ? [join(home, 'AppData', 'Local', 'Programs', 'uv', exe), join(home, 'scoop', 'shims', exe)]
      : ['/opt/homebrew/bin/uv', '/usr/local/bin/uv']),
  ]
  for (const p of known) {
    if (existsSync(p)) list.push(p)
  }
  list.push('uv')
  return dedupeCandidates(list.map((cmd) => ({ cmd, args: [] })))
}

async function findUv() {
  for (const candidate of uvCandidates()) {
    const r = await runCmd(candidate.cmd, ['--version'], { timeoutMs: 10000 })
    if (r.ok) return { cmd: candidate.cmd, version: r.stdout.trim() || r.stderr.trim() }
  }
  return null
}

function runCmd(cmd, args, { env = cleanEnv(), timeoutMs = 120000, maxBuffer = 4 * 1024 * 1024 } = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: timeoutMs, windowsHide: true, env, maxBuffer }, (error, stdout, stderr) => {
      let code = 0
      if (error) {
        if (typeof error.code === 'number') code = error.code
        else if (typeof error.code === 'string') code = error.code
        else code = 1
      }
      resolve({
        ok: !error,
        code,
        stdout: String(stdout || ''),
        stderr: String(stderr || ''),
        error: error ? (error.killed ? '执行超时' : String(error.message || error)) : '',
      })
    })
  })
}

function tailText(text, max = 600) {
  const s = String(text || '').trim()
  return s.length > max ? s.slice(-max) : s
}

const setup = {
  state: 'idle', // idle | installing | done | failed
  stage: '',
  message: '',
  error: '',
  attempts: [],
  probes: [],
  logTail: '',
  python: '',
  startedAt: 0,
  finishedAt: 0,
}
let setupPromise = null

export function getSetupState() {
  return {
    ...setup,
    attempts: setup.attempts.slice(),
    probes: setup.probes.map((p) => ({ ...p })),
  }
}

function setSetup(patch) {
  Object.assign(setup, patch)
}

function pipEnv() {
  return cleanEnv({
    PIP_CACHE_DIR: join(dataRoot(), 'cache', 'pip'),
    PIP_DISABLE_PIP_VERSION_CHECK: '1',
    PIP_NO_INPUT: '1',
    PIP_REQUIRE_VIRTUALENV: '0',
    UV_CACHE_DIR: join(dataRoot(), 'cache', 'uv'),
    UV_PYTHON_INSTALL_DIR: join(dataRoot(), 'python'),
    TMPDIR: join(dataRoot(), 'tmp'),
    TMP: join(dataRoot(), 'tmp'),
    TEMP: join(dataRoot(), 'tmp'),
  })
}

async function ensureVenv(base, uv) {
  const vDir = venvDir()
  const vPy = venvPython()
  const existingOk = existsSync(vPy) && (await runCmd(vPy, ['-c', 'import sys'], { timeoutMs: 15000 })).ok
  if (existingOk) return
  await rm(vDir, { recursive: true, force: true })
  const env = pipEnv()
  if (base) {
    setSetup({ stage: 'venv', message: '正在创建插件独立虚拟环境（基于 ' + base.source + '）…' })
    const args = ['-m', 'venv']
    // DSH 运行时自带 numpy/pandas/pillow 等，复用它们可显著减少下载量
    if (base.runtime) args.push('--system-site-packages')
    args.push(vDir)
    const r = await runCmd(base.cmd, [...base.args, ...args], { env, timeoutMs: 180000 })
    if (!r.ok) {
      throw new Error('创建虚拟环境失败：' + tailText((r.stderr || r.stdout || r.error), 400))
    }
  } else {
    setSetup({ stage: 'python', message: '未找到可用的 Python，正在用 uv 准备 Python ' + UV_PYTHON_VERSION + '…' })
    const r1 = await runCmd(uv.cmd, ['python', 'install', UV_PYTHON_VERSION], { env, timeoutMs: 300000 })
    if (!r1.ok) {
      throw new Error('uv 安装 Python 失败：' + tailText((r1.stderr || r1.stdout || r1.error), 400))
    }
    setSetup({ stage: 'venv', message: '正在创建插件独立虚拟环境（基于 uv）…' })
    const r2 = await runCmd(uv.cmd, ['venv', vDir, '--python', UV_PYTHON_VERSION], { env, timeoutMs: 180000 })
    if (!r2.ok) {
      throw new Error('uv 创建虚拟环境失败：' + tailText((r2.stderr || r2.stdout || r2.error), 400))
    }
  }
  if (!existsSync(vPy)) {
    throw new Error('虚拟环境创建后未找到 Python 解释器：' + vPy)
  }
}

/**
 * 测试单个镜像速度：请求 <index>/matplotlib/ 的 PEP 503 页面，最多读取 64 KB 后主动断开，
 * 记录从发起到读完（或超时）的耗时。3 秒超时，避免慢源拖住整体流程。
 */
export async function probeMirror(attempt, { timeoutMs = MIRROR_PROBE_TIMEOUT_MS, fetchImpl = globalThis.fetch } = {}) {
  const started = performance.now()
  if (typeof fetchImpl !== 'function') return { ok: false, ms: 0, error: 'fetch 不可用' }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let firstByteAt = 0
  let bytes = 0
  try {
    const base = (attempt.index || defaultIndexUrl()).trim().replace(/\/+$/, '')
    const url = base + '/' + MIRROR_PROBE_PACKAGE + '/'
    const res = await fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        accept: 'text/html,application/vnd.pypi.simple.v1+json;q=0.9',
        'cache-control': 'no-cache',
      },
    })
    if (!res.ok) {
      try { await res.body?.cancel?.() } catch { /* ignore */ }
      return { ok: false, ms: Math.round(performance.now() - started), error: 'HTTP ' + res.status }
    }
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader()
      try {
        while (bytes < MIRROR_PROBE_MAX_BYTES) {
          const { done, value } = await reader.read()
          if (done) break
          if (!firstByteAt) firstByteAt = performance.now()
          if (value) bytes += value.byteLength || 0
        }
      } finally {
        try { await reader.cancel() } catch { /* ignore */ }
      }
    }
    if (controller.signal.aborted) return { ok: false, ms: Math.round(performance.now() - started), error: '超时' }
    const elapsed = performance.now() - started
    return {
      ok: true,
      ms: Math.max(1, Math.round(elapsed)),
      ttfbMs: Math.round((firstByteAt || performance.now()) - started),
      bytes,
      kbps: Math.round(bytes / Math.max(elapsed, 1)),
    }
  } catch (error) {
    const aborted = controller.signal.aborted
    return {
      ok: false,
      ms: Math.round(performance.now() - started),
      error: aborted ? '超时' : (error && error.message ? String(error.message) : '连接失败'),
    }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 并行测速所有镜像并按速度排序（最快的在前）；不可用/超时的排在后面，保持原有顺序。
 * 若全部测速失败（例如 Node fetch 不走系统代理），仍按原有顺序返回，后续安装会逐个回退。
 * 返回 [{ attempt, probe: { ok, ms, ttfbMs?, bytes?, kbps?, error? } }]
 */
export async function rankMirrors(attempts = MIRROR_ATTEMPTS, opts = {}) {
  const probeOptions = { ...opts, fetchImpl: opts.fetchImpl || globalThis.fetch }
  const probes = await Promise.all(attempts.map(async (attempt) => ({
    attempt,
    probe: await probeMirror(attempt, probeOptions),
  })))
  return probes
    .map((item, original) => ({ item, original }))
    .sort((a, b) => {
      const sa = a.item.probe.ok ? a.item.probe.ms : Number.POSITIVE_INFINITY
      const sb = b.item.probe.ok ? b.item.probe.ms : Number.POSITIVE_INFINITY
      if (sa !== sb) return sa - sb
      return a.original - b.original
    })
    .map((entry) => entry.item)
}

/** 安装 requirements.txt：先并行测速各源，从最快的源开始安装，失败时按速度顺序回退 */
async function installRequirements({ base, uv, vPy }) {
  const env = pipEnv()
  const attempts = []
  setSetup({ attempts: [], probes: [], stage: 'probe', message: '正在测试各下载源速度…' })

  const ranked = await rankMirrors()
  const probes = ranked.map((item) => ({
    label: item.attempt.label,
    ok: item.probe.ok,
    ms: item.probe.ok ? item.probe.ms : (item.probe.ms || 0),
    kbps: item.probe.ok ? (item.probe.kbps || 0) : 0,
    error: item.probe.ok ? '' : (item.probe.error || '不可用'),
  }))
  setSetup({ probes })

  let lastErr = ''
  for (const { attempt, probe } of ranked) {
    setSetup({
      stage: 'install',
      message: '正在安装绘图依赖（' + attempt.label + (probe.ok ? '，测速 ' + probe.ms + ' ms' : '') + '）…',
    })
    let cmd
    let args
    if (!base && uv) {
      cmd = uv.cmd
      args = ['pip', 'install', '--python', vPy, '-r', REQUIREMENTS_FILE]
      if (attempt.index) args.push('--index-url', attempt.index)
    } else {
      cmd = vPy
      args = ['-m', 'pip', 'install', '--disable-pip-version-check', '--no-input', '--prefer-binary', '--retries', '1', '--timeout', '25', '-r', REQUIREMENTS_FILE]
      if (attempt.index) args.push('--index-url', attempt.index)
    }
    const r = await runCmd(cmd, args, { env, timeoutMs: 480000 })
    const log = tailText((r.stdout || '') + '\n' + (r.stderr || '') + '\n' + (r.error || ''))
    const item = {
      source: attempt.label,
      index: attempt.index || '',
      ok: r.ok,
      code: r.code,
      detail: r.ok ? '' : tailText((r.stderr || r.stdout || r.error), 300),
    }
    attempts.push(item)
    lastErr = log
    setSetup({ attempts: attempts.slice(), logTail: log })
    if (r.ok) return
  }
  const error = new Error('安装绘图依赖失败（已尝试默认源、清华 TUNA、阿里云、中科大 USTC 镜像）：' + tailText(lastErr, 400))
  error.logTail = tailText(lastErr, 1200)
  throw error
}

async function doSetup() {
  setSetup({
    state: 'installing', stage: 'detect', message: '正在查找可用的 Python 基础环境…',
    error: '', attempts: [], probes: [], logTail: '', python: '', startedAt: Date.now(), finishedAt: 0,
  })
  await mkdir(join(dataRoot(), 'cache', 'pip'), { recursive: true })
  await mkdir(join(dataRoot(), 'tmp'), { recursive: true })

  const { base, tried } = await findBaseInterpreter()
  let uv = null
  if (!base) {
    uv = await findUv()
    if (!uv) {
      const triedText = tried.length
        ? '\n已尝试的解释器：' + tried.map((t) => t.source + '（' + t.detail + '）').join('；')
        : ''
      throw new Error('未找到可用于创建虚拟环境的 Python 3.10+，也未找到 uv。请安装 DSH 桌面端、系统 Python 或 uv 后重试。' + triedText)
    }
  }

  await ensureVenv(base, uv)
  const vPy = venvPython()

  // 已经有可用环境（例如用户预装好）时直接校验通过
  const pre = await probeCandidate({ cmd: vPy, args: [] })
  if (!(pre.ok && pre.missing.length === 0)) {
    await installRequirements({ base, uv, vPy })
  }

  setSetup({ stage: 'verify', message: '正在校验绘图环境…' })
  const result = await resolvePython({ force: true })
  if (!result.ok) {
    const detail = (result.attempts || []).map((a) => a.source + '：' + a.detail).join('；')
    throw new Error('依赖安装完成但仍无法导入所需包：' + detail)
  }
  setSetup({
    state: 'done', stage: 'done', message: '绘图环境已就绪', error: '',
    python: result.executable, finishedAt: Date.now(),
  })
}

/** 启动后台补齐任务（同一时间只跑一个）。返回 { started, setup } */
export function startSetup() {
  if (setupPromise) return { started: false, setup: getSetupState() }
  setupPromise = doSetup()
    .catch((error) => {
      const message = error instanceof Error ? error.message : String(error)
      setSetup({
        state: 'failed',
        message: '',
        error: message,
        logTail: error && error.logTail ? error.logTail : setup.logTail,
        finishedAt: Date.now(),
      })
    })
    .finally(() => { setupPromise = null })
  return { started: true, setup: getSetupState() }
}

/** 等待当前补齐任务结束（测试/内部用） */
export async function waitForSetup() {
  if (setupPromise) { try { await setupPromise } catch { /* ignore */ } }
  return getSetupState()
}

export async function envStatus({ force = false } = {}) {
  const dataDir = dataRoot()
  // 安装进行中：快速返回进度，避免每次轮询都 spawn 探测进程
  if (!force && setup.state === 'installing') {
    return {
      ok: true,
      ready: false,
      packages: REQUIRED_PACKAGES,
      attempts: lastProbeAttempts,
      hint: venvSetupHint(),
      setup: getSetupState(),
      dataDir,
    }
  }
  const result = await resolvePython({ force })
  const setupInfo = getSetupState()
  if (result.ok) {
    return {
      ok: true,
      ready: true,
      source: result.source,
      python: result.executable,
      version: result.version,
      packages: REQUIRED_PACKAGES,
      setup: setupInfo,
      dataDir,
    }
  }
  return {
    ok: true,
    ready: false,
    packages: REQUIRED_PACKAGES,
    attempts: result.attempts,
    hint: result.hint,
    setup: setupInfo,
    dataDir,
  }
}

/* ------------------------------------------------------------------ */
/* 绘图调用                                                             */
/* ------------------------------------------------------------------ */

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
        env: pythonEnv(),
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

/** 读取 PNG 前 24 字节（IHDR）得到真实像素宽高；失败返回 null */
export function pngPixelSize(buf) {
  if (!buf || buf.length < 24) return null
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  for (let i = 0; i < 8; i++) if (buf[i] !== sig[i]) return null
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

async function normalizeStats(raw, outputDir) {
  const stats = raw && typeof raw === 'object' ? { ...raw } : {}
  if (!stats.imageSize) {
    try {
      const buf = await readFile(join(outputDir, 'figure.png'))
      const px = pngPixelSize(buf)
      if (px) stats.imageSize = { width: px.width, height: px.height, dpi: 300 }
    } catch { /* ignore */ }
  }
  return stats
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
  return runWorkerFigure(payload, { includeChartType: true })
}

export async function runCompose(payload) {
  return runWorkerFigure(payload, { includeChartType: false })
}

async function runWorkerFigure(payload, options = {}) {
  const py = await resolvePython()
  if (!py.ok) {
    return { ok: false, errorCode: 'no_python_env', message: py.hint + '\n\n提示：打开「科研绘图」面板会自动安装绘图环境，或在面板中点击「安装绘图环境」。' }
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
    const out = {
      ok: true,
      id: usedId,
      warnings: Array.isArray(result.warnings) ? result.warnings : [],
      notes: Array.isArray(result.notes) ? result.notes : [],
      stats: await normalizeStats(result.stats, usedDir),
      elapsedMs: Date.now() - started,
      files: { png, svg, pdf },
    }
    if (options.includeChartType) out.chartType = payload.chartType
    return out
  } catch (error) {
    await rm(usedDir, { recursive: true, force: true }).catch(() => {})
    return { ok: false, errorCode: 'render_failed', message: '读取绘图产物失败：' + (error instanceof Error ? error.message : String(error)) }
  }
}