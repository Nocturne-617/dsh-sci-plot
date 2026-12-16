# 科研绘图 —— 实现细节

## 当前状态

插件骨架，尚无绘图功能。

## 目录结构

| 文件 | 职责 |
|---|---|
| `package.json` | 包声明：`dsh.bundle.patch` 指向 `cordis.patch.yml`，`dsh.client` 声明 Web 客户端入口 |
| `cordis.patch.yml` | 将 `id: sci-plot`、`name: '@local/dsh-sci-plot'` 的插件行插入 profile 层叠 |
| `index.js` | 宿主入口：`name` / `inject` / `apply(ctx)`，当前注册 `GET /api/sci-plot/ping` |
| `src/client.js` | 客户端源码（React.createElement，无 JSX）：侧边栏入口与主面板 |
| `build.mjs` | 用 esbuild 把 `src/client.js` 打成 `window.__ModuleLoader__.load({ id, factory })` 形状的 `client.js` |
| `client.js` | 构建产物，随仓库提交 |
| `locale/zh.json`、`locale/en.json` | 插件管理页显示的标题与描述，以及面板名 |
| `icon.svg` | 插件图标 |

## 宿主接口

- `GET /api/sci-plot/ping` → `200 {"ok":true,"plugin":"sci-plot"}`，`cache-control: no-store`。

## 客户端注册

- `ctx.locale.register('sciPlot', { zh, en })`：界面文案字典。
- `ctx.slots.inject('main', …)`：`key: 'sci-plot'` 的主面板。
- `ctx.slots.inject('sidebar.panellist', …)`：`id: 'sci-plot'`、`order: 27` 的侧边栏入口，图标为 `PanelIcon`。

## 待办

- 明确科研绘图的输入来源（数据文件 / 会话中的数据 / 手填数据）、图型范围、样式与导出格式。
- 按需求补充宿主计算与客户端渲染模块，并同步更新 README 与本文件。