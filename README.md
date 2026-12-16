# 科研绘图（DSH 插件）

在 DeepSeek Harness Web 侧边栏增加「科研绘图」主面板：把研究数据绘制成可复现、可导出的论文插图。

> 当前状态：**插件骨架**。侧边栏入口、主面板与宿主连通性检查路由已就位，绘图功能待实现。

包版本：`0.1.0`  
包名：`@local/dsh-sci-plot`

## 路径

- 源码目录：本仓库根目录（clone 到哪就以哪里为准）

## 安装到 web profile

本地目录（link 安装，改源码即生效）：

```bash
dsh plugin --profile web add /path/to/dsh-sci-plot
```

或使用 GitHub（如已建立远端仓库）：

```bash
dsh plugin --profile web add github:<owner>/dsh-sci-plot
```

若正在运行的 `dsh web` 未通过 HMR 加载新包，请重启一次（不要重复启动多个实例）：

```bash
dsh web
```

也可在 Web UI：**插件 → 添加插件 → 选择本地目录**，指向本目录。

## 安装到桌面端（desktop profile）

官方桌面端使用独立的 `desktop` profile，和命令行的 `web` profile 分开。装进 `web` 的插件不会出现在桌面端。安装命令比 web 多一个 `desktop`。

```bash
dsh plugin --profile desktop add /path/to/dsh-sci-plot
```

装好后重新打开桌面端。也可以在桌面端的「插件」页面安装。

卸载：

```bash
dsh plugin --profile desktop remove @local/dsh-sci-plot
```

## 构建

`client.js` 是 `src/client.js` 经 esbuild 打包的产物，随仓库提交（安装流程 `npm ci --omit=dev` 不会安装 devDependencies，也不会执行构建）。

```bash
cd dsh-sci-plot
npm install          # 仅首次，安装 devDependencies（esbuild / react）
npm run build        # 生成 client.js
```

改完 `src/` 必须重新 `npm run build`，并让宿主重新加载（本地 link 安装时重启或重新启用插件）。

## 使用

1. 打开 `http://127.0.0.1:3080`
2. 点击左侧边栏「科研绘图」
3. 当前显示骨架占位页；绘图工作流在功能实现后补充。

## 实现说明

- **Host**：`index.js`
  - `GET /api/sci-plot/ping`：返回 `{ ok: true, plugin: 'sci-plot' }`，用于确认宿主侧插件已被加载
- **Client**：`src/client.js` → 构建为 `client.js`
  - 注册 `sidebar.panellist` 侧边栏入口与 `main` 主面板
  - 界面文案经 `ctx.locale` 注册（`sciPlot` 命名空间），可见文字走 `t()` 取词
  - 样式由组件挂载时注入、卸载时移除

## 变更记录

- 0.1.0：初始骨架——`package.json`、`cordis.patch.yml`、宿主入口 `index.js`、客户端源码 `src/client.js`、构建脚本 `build.mjs`、图标与中英文本地化文案。

更细的行为说明见 [`docs/DETAIL.md`](docs/DETAIL.md)。

## 兼容性

- `engines.dsh`：`>=0.3.0-alpha.1 <0.4.0`（本地桌面端为 dsh `0.3.0-rc.2`）。