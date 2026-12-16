import React from 'react';

const { useEffect } = React;
const h = React.createElement;

const PANEL_ID = 'sci-plot';
const NS = 'sciPlot';

const zh = {
  panel: '科研绘图',
  title: '科研绘图',
  subtitle: '插件骨架已就绪，绘图功能待实现。',
};

const en = {
  panel: 'Scientific plotting',
  title: 'Scientific plotting',
  subtitle: 'Plugin skeleton is ready; plotting features are pending.',
};

// 面板样式抽成常量，视觉核对脚本可以直接复用同一份 CSS
export const PANEL_CSS = [
  '.sp-root{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}',
  '.sp-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px 16px;border-bottom:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1)}',
  '.sp-title{font-size:14px;font-weight:600}',
  '.sp-body{flex:1;min-height:0;overflow:auto;padding:16px;display:flex;align-items:center;justify-content:center}',
  '.sp-empty{max-width:420px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.7}',
].join('');

function useStyles() {
  useEffect(() => {
    const id = 'dsh-sci-plot-style';
    if (document.getElementById(id)) return undefined;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = PANEL_CSS;
    document.head.appendChild(style);
    return () => { style.remove(); };
  }, []);
}

function PanelIcon({ size }) {
  const s = size || 20;
  return h('svg', { width: s, height: s, viewBox: '0 0 36 36', 'aria-hidden': true, style: { display: 'block' } },
    h('rect', { x: 3, y: 3, width: 30, height: 30, rx: 7, fill: '#1D4E89' }),
    h('path', { d: 'M9 9v18h18', fill: 'none', stroke: '#EAF2FB', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
    h('path', { d: 'M11.5 22.5c2.2-6.4 4.4-9.6 6.8-9.6 2.2 0 3.2 3.2 5.2 3.2 1.4 0 2.4-1.2 3.5-3.6', fill: 'none', stroke: '#7FD1FF', strokeWidth: 1.8, strokeLinecap: 'round' }),
    h('circle', { cx: 14, cy: 19, r: 1.5, fill: '#FFD166' }),
    h('circle', { cx: 19.5, cy: 11, r: 1.5, fill: '#FFD166' }),
    h('circle', { cx: 25, cy: 14.5, r: 1.5, fill: '#FFD166' }),
  );
}

function SciPlotPage({ t }) {
  useStyles();
  return h('div', { className: 'sp-root' },
    h('div', { className: 'sp-toolbar' }, h('span', { className: 'sp-title' }, t('title'))),
    h('div', { className: 'sp-body' }, h('div', { className: 'sp-empty' }, t('subtitle'))),
  );
}

function tr(dict, key, vars) {
  let s = dict[key] !== undefined ? dict[key] : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split('{' + k + '}').join(String(v));
  return s;
}

export const inject = ['slots', 'locale', 'layout'];

export function apply(ctx) {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'sci-plot: dictionaries');
  const bind = ctx.locale.bind(NS);
  ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    locale: NS,
  }, function MainPanel() {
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
    return h(SciPlotPage, { t: tFn });
  })), 'sci-plot: main panel');
  ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 27,
    label: () => (typeof bind === 'function' ? bind('panel') : zh.panel),
    locale: NS,
  }, PanelIcon)), 'sci-plot: sidebar entry');
}