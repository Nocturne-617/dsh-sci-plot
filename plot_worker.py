#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
sci-plot 绘图工作进程。

从 stdin 读取一份 JSON 请求：
  { chartType, columns: [...], rows: [[...]], xColumn, yColumns: [...], outputDir, ... }
用 matplotlib + seaborn 绘制科研风格图形，把 PNG / SVG / PDF 写入 outputDir，
并在 stdout 输出一行：@@RESULT@@ {"ok": true, "warnings": [...], "stats": {...}}
失败时输出：@@RESULT@@ {"ok": false, "code": "...", "error": "..."}（进程仍以 0 退出）。
"""
import sys
import os
import json
import math
import struct
import warnings as _warnings
import re

RESULT_MARK = "@@RESULT@@ "


def emit(obj):
    sys.stdout.write(RESULT_MARK + json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def fail(code, message):
    emit({"ok": False, "code": code, "error": message})
    sys.exit(0)


REQUIRED = ("numpy", "pandas", "matplotlib", "seaborn")
_missing = []
for _mod in REQUIRED:
    try:
        __import__(_mod)
    except Exception:
        _missing.append(_mod)
if _missing:
    fail("missing_packages", "Python 环境缺少绘图依赖：" + ", ".join(_missing))

import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.patches import Patch
import seaborn as sns

# Okabe-Ito 色盲友好调色板 + 备用色
PALETTE = [
    "#0072B2", "#E69F00", "#009E73", "#CC79A7", "#D55E00",
    "#56B4E9", "#8C564B", "#7F7F7F", "#BCBD22", "#17BECF",
]
MARKERS = ["o", "s", "^", "D", "v", "P", "X", "*", "h", "p"]
NUM_NA = {"", "nan", "NaN", "NAN", "NA", "na", "N/A", "null", "NULL", "None", "none", "-", "—"}

CHART_TYPES = {"line", "scatter", "bar", "area", "box", "violin", "hist", "heatmap"}


# --------------------------------------------------------------------------
# 样式
# --------------------------------------------------------------------------

def pick_fonts():
    """按可用性挑选无衬线字体：优先 Arial（西文观感好），中文回退到雅黑/黑体。"""
    try:
        available = {f.name for f in font_manager.fontManager.ttflist}
    except Exception:
        available = set()
    prefer = [
        "Arial", "Helvetica", "Times New Roman",
        "Microsoft YaHei", "SimHei", "PingFang SC", "Hiragino Sans GB",
        "Noto Sans CJK SC", "Source Han Sans SC", "WenQuanYi Micro Hei",
        "DejaVu Sans",
    ]
    chosen = [f for f in prefer if f in available]
    if "DejaVu Sans" not in chosen:
        chosen.append("DejaVu Sans")
    # 西文优先、中文靠后作为逐字形回退
    western = [f for f in chosen if f in ("Arial", "Helvetica", "Times New Roman", "DejaVu Sans")]
    cjk = [f for f in chosen if f not in western]
    ordered = (western[:1] or []) + cjk + [f for f in western if f not in (western[:1] or [])]
    return ordered or ["DejaVu Sans"]


def apply_style(font_size=None):
    _warnings.filterwarnings("ignore")
    sns.set_theme(style="ticks", context="notebook")
    fonts = pick_fonts()
    base = 11.0
    fs = base if font_size is None else float(font_size)
    fs = max(6.0, min(24.0, fs))
    scale = fs / base
    plt.rcParams.update({
        # 直接给出字体名列表，matplotlib 才会逐字形回退（西文用 Arial，中文回退到雅黑/黑体）
        "font.family": fonts,
        "font.sans-serif": fonts,
        "axes.unicode_minus": False,
        "font.size": fs,
        "axes.labelsize": 12.5 * scale,
        "axes.titlesize": 13 * scale,
        "xtick.labelsize": 10.5 * scale,
        "ytick.labelsize": 10.5 * scale,
        "legend.fontsize": 10.5 * scale,
        "axes.edgecolor": "#2B2B2B",
        "axes.linewidth": 1.0,
        "axes.labelcolor": "#1F1F1F",
        "text.color": "#1F1F1F",
        "xtick.color": "#2B2B2B",
        "ytick.color": "#2B2B2B",
        "xtick.direction": "out",
        "ytick.direction": "out",
        "xtick.major.width": 1.0,
        "ytick.major.width": 1.0,
        "xtick.major.size": 4.0,
        "ytick.major.size": 4.0,
        "legend.frameon": False,
        "figure.facecolor": "white",
        "axes.facecolor": "white",
        "figure.dpi": 150,
        "savefig.dpi": 300,
        "savefig.bbox": "tight",
        "savefig.pad_inches": 0.08,
        "pdf.fonttype": 42,
        "svg.fonttype": "path",
    })


# --------------------------------------------------------------------------
# 数据工具
# --------------------------------------------------------------------------

def to_num(series):
    """把一列尽力转成浮点数，无法解析的记为 NaN。"""
    try:
        if pd.api.types.is_numeric_dtype(series):
            return pd.to_numeric(series, errors="coerce").astype("float64")
    except Exception:
        pass
    def _clean(v):
        if v is None:
            return np.nan
        if isinstance(v, (int, float, np.number)):
            return v
        s = str(v).strip()
        if s in NUM_NA:
            return np.nan
        return s
    cleaned = series.map(_clean)
    return pd.to_numeric(cleaned, errors="coerce").astype("float64")


def is_numeric_column(series):
    """非空单元全部是数字才算数值列。"""
    vals = []
    for v in series.tolist():
        if v is None:
            continue
        if isinstance(v, (int, float, np.number)):
            if isinstance(v, float) and math.isnan(v):
                continue
            vals.append(1)
            continue
        s = str(v).strip()
        if s == "":
            continue
        try:
            float(s)
            vals.append(1)
        except Exception:
            return False
    return len(vals) > 0


def fmt_cell(v):
    if v is None:
        return ""
    if isinstance(v, (float, np.floating)):
        if math.isnan(float(v)):
            return ""
        if abs(float(v) - round(float(v))) < 1e-9:
            return str(int(round(float(v))))
        return ("%.6g" % float(v))
    if isinstance(v, (int, np.integer)):
        return str(int(v))
    return str(v).strip()



def compress_warnings(items):
    """合并重复的「非数值单元格已忽略」警告为一条汇总。"""
    if not items:
        return []
    out = []
    # optional panel prefix + per-column non-numeric ignore
    pat = re.compile(r'^(子图 \d+：)?列「(.+?)」有 (\d+) 个非数值单元格已忽略$')
    groups = {}
    order = []
    for w in items:
        m = pat.match(str(w))
        if not m:
            out.append(w)
            continue
        pref = m.group(1) or ''
        if pref not in groups:
            groups[pref] = []
            order.append(pref)
        groups[pref].append((m.group(2), int(m.group(3))))
    for pref in order:
        pairs = groups[pref]
        if len(pairs) == 1:
            col, n = pairs[0]
            out.append('%s列「%s」有 %d 个非数值单元格已忽略' % (pref, col, n))
        else:
            total = sum(n for _, n in pairs)
            names = [c for c, _ in pairs]
            shown = '、'.join(names[:8])
            if len(names) > 8:
                shown += '…'
            out.append('%s共 %d 项忽略了 %d 个非数值单元格（%s）' % (pref, len(pairs), total, shown))
    return out


def collect_y(df, ycols, warnings):
    out = []
    for name in ycols:
        if name not in df.columns:
            warnings.append("忽略不存在的列：" + str(name))
            continue
        raw = df[name]
        num = to_num(raw)
        valid = int(num.notna().sum())
        if valid == 0:
            warnings.append("列「%s」没有可用的数值，已跳过" % name)
            continue
        nonempty = 0
        for v in raw.tolist():
            if v is not None and str(v).strip() != "":
                nonempty += 1
        if valid < nonempty:
            warnings.append("列「%s」有 %d 个非数值单元格已忽略" % (name, nonempty - valid))
        out.append((name, num))
    return out


def ylabel_for(ys):
    if len(ys) == 1:
        return ys[0][0]
    return "数值"


def figsize_for(ncat, base_w=6.4, base_h=4.2):
    w = base_w
    if ncat > 10:
        w = min(12.0, base_w + (ncat - 10) * 0.22)
    return (w, base_h)


def style_category_axis(ax, labels):
    n = len(labels)
    if n == 0:
        return
    maxlen = max(len(str(l)) for l in labels)
    if n > 28:
        step = int(math.ceil(n / 16.0))
        ticks = list(range(0, n, step))
        ax.set_xticks(ticks)
        ax.set_xticklabels([labels[i] for i in ticks])
    else:
        ax.set_xticks(range(n))
        ax.set_xticklabels(labels)
    if maxlen > 6 or n > 8:
        rot = 35 if maxlen <= 14 else 45
        plt.setp(ax.get_xticklabels(), rotation=rot, ha="right", rotation_mode="anchor")


def add_legend_if_multi(ax, count, **kwargs):
    if count > 1:
        ax.legend(loc="best", handlelength=1.8, borderaxespad=0.4, labelspacing=0.45, **kwargs)


# 自定义选项：图名位置、图例位置、marker 白名单
TITLE_POSITIONS = {"center", "left", "right"}
LEGEND_POSITIONS = {
    "auto", "none",
    "upper right", "upper left", "lower right", "lower left",
    "center right", "center left", "upper center", "lower center", "center",
}
MARKER_CHOICES = {"auto", "none", "o", "s", "^", "D", "v", "*", "P", "X", "h", "p"}
LINE_STYLES = {"solid": "-", "dashed": "--", "dotted": ":", "dashdot": "-."}


def _clean_hex_color(value):
    if not isinstance(value, str):
        return ""
    s = value.strip()
    if len(s) == 7 and s[0] == "#" and all(c in "0123456789abcdefABCDEF" for c in s[1:]):
        return s.lower()
    return ""


def _num_or_none(value, lo, hi):
    if value is None or value == "" or isinstance(value, bool):
        return None
    try:
        n = float(value)
    except Exception:
        return None
    if not math.isfinite(n):
        return None
    return max(lo, min(hi, n))


def sanitize_custom(raw):
    raw = raw if isinstance(raw, dict) else {}

    def text(value, limit=80):
        if not isinstance(value, str):
            return ""
        return value.strip()[:limit]

    title_pos = text(raw.get("titlePosition"), 16).lower()
    if title_pos not in TITLE_POSITIONS:
        title_pos = "center"
    legend_pos = text(raw.get("legendPosition"), 24).lower()
    if legend_pos not in LEGEND_POSITIONS:
        legend_pos = "auto"
    marker = text(raw.get("marker"), 8)
    if marker not in MARKER_CHOICES:
        marker = "auto"
    names = {}
    raw_names = raw.get("seriesNames")
    if isinstance(raw_names, dict):
        for key, value in list(raw_names.items())[:100]:
            k = text(key, 200)
            v = text(value, 80)
            if k and v:
                names[k] = v
    series = {}
    raw_series = raw.get("series")
    if isinstance(raw_series, dict):
        for key, cfg_raw in list(raw_series.items())[:100]:
            k = text(key, 200)
            if not k or not isinstance(cfg_raw, dict):
                continue
            cfg = {}
            label = text(cfg_raw.get("label"))
            if label:
                cfg["label"] = label
            color = _clean_hex_color(cfg_raw.get("color"))
            if color:
                cfg["color"] = color
            if cfg_raw.get("lineStyle") in LINE_STYLES:
                cfg["lineStyle"] = cfg_raw.get("lineStyle")
            if cfg_raw.get("marker") in MARKER_CHOICES:
                cfg["marker"] = cfg_raw.get("marker")
            for key_name, out_name, lo, hi in (
                ("lineWidth", "lineWidth", 0.5, 6.0),
                ("markerSize", "markerSize", 1.5, 18.0),
                ("alpha", "alpha", 0.05, 1.0),
                ("fillAlpha", "fillAlpha", 0.05, 0.8),
                ("edgeWidth", "edgeWidth", 0.0, 4.0),
            ):
                num = _num_or_none(cfg_raw.get(key_name), lo, hi)
                if num is not None:
                    cfg[out_name] = num
            edge_color = _clean_hex_color(cfg_raw.get("edgeColor"))
            if edge_color:
                cfg["edgeColor"] = edge_color
            if cfg:
                series[k] = cfg
                if cfg.get("label"):
                    names[k] = cfg["label"]
    font_size = _num_or_none(raw.get("fontSize"), 6.0, 24.0)
    show_grid = bool(raw.get("showGrid"))
    x_min = _num_or_none(raw.get("xMin"), -1e12, 1e12)
    x_max = _num_or_none(raw.get("xMax"), -1e12, 1e12)
    y_min = _num_or_none(raw.get("yMin"), -1e12, 1e12)
    y_max = _num_or_none(raw.get("yMax"), -1e12, 1e12)
    err_style = text(raw.get("errorBarStyle"), 16).lower()
    if err_style not in ("sd", "none"):
        err_style = "sd"
    err_cap = _num_or_none(raw.get("errorBarCapsize"), 0.0, 12.0)
    err_lw = _num_or_none(raw.get("errorBarLineWidth"), 0.4, 4.0)
    err_color = _clean_hex_color(raw.get("errorBarColor"))
    out = {
        "xLabel": text(raw.get("xLabel")),
        "yLabel": text(raw.get("yLabel")),
        "title": text(raw.get("title")),
        "titlePosition": title_pos,
        "legendPosition": legend_pos,
        "marker": marker,
        "seriesNames": names,
        "series": series,
        "showGrid": show_grid,
        "errorBarStyle": err_style,
    }
    if font_size is not None:
        out["fontSize"] = font_size
    if x_min is not None:
        out["xMin"] = x_min
    if x_max is not None:
        out["xMax"] = x_max
    if y_min is not None:
        out["yMin"] = y_min
    if y_max is not None:
        out["yMax"] = y_max
    if err_cap is not None:
        out["errorBarCapsize"] = err_cap
    if err_lw is not None:
        out["errorBarLineWidth"] = err_lw
    if err_color:
        out["errorBarColor"] = err_color
    return out


def series_cfg(ctx, name):
    if name is None:
        return {}
    series = (ctx.get("custom") or {}).get("series") or {}
    cfg = series.get(name)
    return cfg if isinstance(cfg, dict) else {}


def series_label(ctx, name):
    cfg = series_cfg(ctx, name)
    alias = cfg.get("label") or ((ctx.get("custom") or {}).get("seriesNames") or {}).get(name)
    if alias:
        return alias
    prefix = ctx.get("labelPrefix") or ""
    return (prefix + str(name)) if prefix else name


def marker_for(ctx, index, name=None):
    """按系列/全局 marker 返回绘制符号；auto 时按系列轮换，none 返回 None。"""
    custom = ctx.get("custom") or {}
    marker = series_cfg(ctx, name).get("marker")
    if not marker or marker == "auto":
        marker = custom.get("marker") or "auto"
    if marker == "auto":
        return MARKERS[index % len(MARKERS)]
    if marker == "none":
        return None
    return marker


def series_style(ctx, index, name):
    """合并默认配色/逐系列覆盖后的样式，供各图型与图例统一使用。"""
    cfg = series_cfg(ctx, name)
    offset = int(ctx.get("paletteOffset") or 0)
    slot = index + offset
    color = cfg.get("color") or PALETTE[slot % len(PALETTE)]
    line_width = cfg.get("lineWidth")
    if line_width is None:
        line_width = 1.8
    line_style = LINE_STYLES.get(cfg.get("lineStyle") or "solid", "-")
    marker_size = cfg.get("markerSize")
    alpha = cfg.get("alpha")
    fill_alpha = cfg.get("fillAlpha")
    edge_color = cfg.get("edgeColor") or None
    edge_width = cfg.get("edgeWidth")
    return {
        "color": color,
        "lineWidth": line_width,
        "lineStyle": line_style,
        "marker": marker_for(ctx, slot, name),
        "markerSize": marker_size,
        "alpha": alpha,
        "fillAlpha": fill_alpha,
        "edgeColor": edge_color,
        "edgeWidth": edge_width,
    }


def apply_axis_labels(ax, ctx, default_x=None, default_y=None):
    custom = ctx.get("custom") or {}
    xlabel = custom.get("xLabel") or default_x or ""
    ylabel = custom.get("yLabel") or default_y or ""
    ax.set_xlabel(xlabel)
    ax.set_ylabel(ylabel)


def apply_title(ax, ctx):
    if ctx.get("defer_annotations"):
        return
    custom = ctx.get("custom") or {}
    title = custom.get("title") or ""
    if not title:
        return
    loc = custom.get("titlePosition") or "center"
    ax.set_title(title, loc=loc, fontsize=13, pad=10)


def apply_legend(ctx, ax, count, handles=None, labels=None):
    """按 legendPosition 统一放置/隐藏图例；auto 保持“多系列才显示”的默认行为。"""
    custom = ctx.get("custom") or {}
    position = custom.get("legendPosition") or "auto"
    if ctx.get("defer_annotations"):
        if handles is None:
            handles, labels = ax.get_legend_handles_labels()
        items = list(getattr(ax, "_sp_legend_items", []))
        items.extend(zip(list(handles or []), list(labels or [])))
        ax._sp_legend_items = items
        return
    existing = ax.get_legend()
    if position == "none":
        if existing is not None:
            existing.remove()
        return
    if handles is None:
        handles, labels = ax.get_legend_handles_labels()
    handles = list(handles or [])
    labels = list(labels or [])
    if position == "auto":
        if count <= 1 or not handles:
            if existing is not None:
                existing.remove()
            return
        loc = "best"
    else:
        if not handles:
            return
        loc = position
    if existing is not None:
        existing.remove()
    ax.legend(handles, labels, loc=loc, frameon=False, handlelength=1.8,
              borderaxespad=0.4, labelspacing=0.45)


def apply_advanced_axes(ax, custom, y_prefix=""):
    """应用网格线与坐标范围。y_prefix 为空时读 yMin/yMax；为 Left/Right 时读面板字段。"""
    if ax is None or not isinstance(custom, dict):
        return
    if custom.get("showGrid"):
        ax.grid(True, linestyle="--", linewidth=0.6, alpha=0.55, zorder=0)
    x_min = custom.get("xMin")
    x_max = custom.get("xMax")
    if x_min is not None or x_max is not None:
        cur = ax.get_xlim()
        lo = float(x_min) if x_min is not None else cur[0]
        hi = float(x_max) if x_max is not None else cur[1]
        if lo > hi:
            lo, hi = hi, lo
        ax.set_xlim(lo, hi)
    y_min_key = ("yMin" + y_prefix) if y_prefix else "yMin"
    y_max_key = ("yMax" + y_prefix) if y_prefix else "yMax"
    y_min = custom.get(y_min_key)
    y_max = custom.get(y_max_key)
    if y_min is not None or y_max is not None:
        cur = ax.get_ylim()
        lo = float(y_min) if y_min is not None else cur[0]
        hi = float(y_max) if y_max is not None else cur[1]
        if lo > hi:
            lo, hi = hi, lo
        ax.set_ylim(lo, hi)


def sanitize_ratio_list(raw, expected):
    if not isinstance(raw, (list, tuple)) or expected <= 0:
        return None
    vals = []
    for item in list(raw)[:expected]:
        try:
            n = float(item)
        except (TypeError, ValueError):
            return None
        if not math.isfinite(n) or n <= 0:
            return None
        vals.append(n)
    if len(vals) != expected:
        return None
    return vals


# --------------------------------------------------------------------------
# 横轴准备
# --------------------------------------------------------------------------

def prepare_x(ctx, xcol, y_names):
    df = ctx["df"]
    n = len(df)
    raw = df[xcol] if (xcol and xcol in df.columns) else None
    use_index = raw is None or xcol in y_names
    if use_index:
        return {
            "kind": "index",
            "values": np.arange(1, n + 1, dtype=float),
            "label": "序号",
        }
    if is_numeric_column(raw):
        return {
            "kind": "numeric",
            "values": to_num(raw).values.astype(float),
            "label": xcol,
        }
    labels = [fmt_cell(v) for v in raw.tolist()]
    return {
        "kind": "category",
        "values": np.arange(0, n, dtype=float),
        "label": xcol,
        "labels": labels,
    }


# --------------------------------------------------------------------------
# 各图型
# --------------------------------------------------------------------------

def ensure_ax(ax, figsize):
    """返回 (fig, ax, own)：外部传入 ax 时复用其 figure，不负责布局与 tight_layout。"""
    if ax is not None:
        return ax.figure, ax, False
    fig, ax = plt.subplots(figsize=figsize)
    return fig, ax, True


def aggregate_repeated_categories(ctx, x, ys):
    """横轴是文本分类且存在重复取值时，按分类求均值后再绘制。"""
    if x["kind"] != "category":
        return x, ys
    labels = x["labels"]
    uniq = list(dict.fromkeys(l for l in labels if l != ""))
    if len(uniq) >= len(labels) or not uniq:
        return x, ys
    agg = []
    for name, s in ys:
        vals = s.values.astype(float)
        means = []
        for g in uniq:
            sel = [v for l, v in zip(labels, vals) if l == g and not math.isnan(v)]
            means.append(float(np.mean(sel)) if sel else np.nan)
        agg.append((name, pd.Series(means, dtype="float64")))
    ctx.setdefault("notes", []).append("横轴分类存在重复，已按各分类的均值绘制")
    new_x = {"kind": "category", "values": np.arange(0, len(uniq), dtype=float), "label": x["label"], "labels": uniq}
    return new_x, agg


def draw_line(ctx, filled=False, ax=None):
    ys = ctx["ys"]
    warnings = ctx["warnings"]
    x = prepare_x(ctx, ctx["xcol"], [n for n, _ in ys])
    x, ys = aggregate_repeated_categories(ctx, x, ys)
    ncat = len(x["values"])
    fig, ax, own = ensure_ax(ax, figsize_for(ncat, 6.4, 4.2))
    drawn = 0
    for i, (name, s) in enumerate(ys):
        st = series_style(ctx, i, name)
        color = st["color"]
        marker = st["marker"]
        sval = s.values.astype(float)
        if x["kind"] == "numeric":
            xv = x["values"]
            m = (~np.isnan(sval)) & (~np.isnan(xv))
            xv = xv[m]
            yv = sval[m]
            if xv.size == 0:
                continue
            order = np.argsort(xv, kind="stable")
            xv = xv[order]
            yv = yv[order]
        else:
            xv = x["values"]
            m = ~np.isnan(sval)
            xv = xv[m]
            yv = sval[m]
            if yv.size == 0:
                continue
        if filled:
            ax.fill_between(
                xv, yv, alpha=st["fillAlpha"] if st["fillAlpha"] is not None else 0.16,
                color=color, linewidth=0, zorder=2,
            )
        line_kwargs = dict(
            color=color, linewidth=st["lineWidth"], linestyle=st["lineStyle"],
            label=series_label(ctx, name), zorder=3,
        )
        if st["alpha"] is not None:
            line_kwargs["alpha"] = st["alpha"]
        if marker is not None:
            line_kwargs.update(
                marker=marker,
                markersize=st["markerSize"] if st["markerSize"] is not None else (4.6 if len(ys) <= 8 else 3.6),
                markerfacecolor=color, markeredgecolor=color, markeredgewidth=0.0,
            )
        ax.plot(xv, yv, **line_kwargs)
        drawn += 1
    if drawn == 0:
        raise ValueError("没有可绘制的数据点")
    if x["kind"] == "category":
        style_category_axis(ax, x["labels"])
    apply_axis_labels(ax, ctx, x["label"], ylabel_for(ys))
    apply_title(ax, ctx)
    apply_legend(ctx, ax, len(ys))
    apply_advanced_axes(ax, ctx.get('custom') or {})
    if own:
        sns.despine(ax=ax)
        fig.tight_layout()
    return fig, ax


def draw_scatter(ctx, ax=None):
    ys = ctx["ys"]
    x = prepare_x(ctx, ctx["xcol"], [n for n, _ in ys])
    x, ys = aggregate_repeated_categories(ctx, x, ys)
    fig, ax, own = ensure_ax(ax, (6.4, 4.3))
    drawn = 0
    for i, (name, s) in enumerate(ys):
        st = series_style(ctx, i, name)
        color = st["color"]
        marker = st["marker"] or "o"
        sval = s.values.astype(float)
        if x["kind"] == "numeric":
            xv = x["values"]
            m = (~np.isnan(sval)) & (~np.isnan(xv))
            xv = xv[m]
            yv = sval[m]
        else:
            xv = x["values"]
            m = ~np.isnan(sval)
            xv = xv[m]
            yv = sval[m]
        if xv.size == 0:
            continue
        point_size = st["markerSize"] if st["markerSize"] is not None else 6.5
        ax.scatter(
            xv, yv, s=point_size * point_size, color=color,
            alpha=st["alpha"] if st["alpha"] is not None else 0.86,
            edgecolors=st["edgeColor"] or color,
            linewidths=st["edgeWidth"] if st["edgeWidth"] is not None else 0.0,
            marker=marker, label=series_label(ctx, name), zorder=3,
        )
        drawn += 1
    if drawn == 0:
        raise ValueError("没有可绘制的数据点")
    if x["kind"] == "category":
        style_category_axis(ax, x["labels"])
    apply_axis_labels(ax, ctx, x["label"], ylabel_for(ys))
    apply_title(ax, ctx)
    apply_legend(ctx, ax, len(ys))
    apply_advanced_axes(ax, ctx.get('custom') or {})
    if own:
        sns.despine(ax=ax)
        fig.tight_layout()
    return fig, ax


def draw_bar(ctx, ax=None):
    df = ctx["df"]
    ys = ctx["ys"]
    xcol = ctx["xcol"]
    warnings = ctx["warnings"]
    notes = ctx.get("notes", [])
    n = len(df)
    y_names = [nm for nm, _ in ys]
    use_index = (not xcol) or (xcol not in df.columns) or (xcol in y_names)
    if use_index:
        raw_labels = [str(i + 1) for i in range(n)]
        xlabel = "序号"
    else:
        raw_labels = [fmt_cell(v) for v in df[xcol].tolist()]
        xlabel = xcol

    # 同一分类出现多行时按组聚合（均值 ± 标准差 SD），否则按原始值绘制
    freq = {}
    for l in raw_labels:
        if l != "":
            freq[l] = freq.get(l, 0) + 1
    aggregated = any(v > 1 for v in freq.values())
    k = len(ys)

    if aggregated:
        order = list(dict.fromkeys(l for l in raw_labels if l != ""))
        if not order:
            raise ValueError("没有可绘制的数据")
        ncat = len(order)
        width = 0.8 / k
        fig, ax, own = ensure_ax(ax, figsize_for(ncat, 6.4, 4.2))
        pos = np.arange(ncat, dtype=float)
        min_val = 0.0
        has_err = False
        for i, (name, s) in enumerate(ys):
            st = series_style(ctx, i, name)
            vals = s.values.astype(float)
            means = []
            sds = []
            for g in order:
                sel = [v for l, v in zip(raw_labels, vals) if l == g and not math.isnan(v)]
                if not sel:
                    means.append(np.nan)
                    sds.append(np.nan)
                else:
                    means.append(float(np.mean(sel)))
                    sds.append(float(np.std(sel, ddof=1)) if len(sel) >= 2 else np.nan)
            means_arr = np.array(means, dtype=float)
            sds_arr = np.array(sds, dtype=float)
            height = np.nan_to_num(means_arr, nan=0.0)
            err = np.nan_to_num(sds_arr, nan=0.0)
            offset = (i - (k - 1) / 2.0) * width
            bar_kwargs = dict(
                color=st["color"], edgecolor=st["edgeColor"] or "white",
                linewidth=st["edgeWidth"] if st["edgeWidth"] is not None else 0.5,
            )
            if st["alpha"] is not None:
                bar_kwargs["alpha"] = st["alpha"]
            ax.bar(
                pos + offset, height, width=width * 0.9,
                label=series_label(ctx, name), zorder=3, **bar_kwargs,
            )
            if np.any(~np.isnan(sds_arr)):
                custom_eb = ctx.get("custom") or {}
                if (custom_eb.get("errorBarStyle") or "sd") != "none":
                    has_err = True
                    eb_color = custom_eb.get("errorBarColor") or "#333333"
                    eb_lw = float(custom_eb.get("errorBarLineWidth") or 1.15)
                    eb_cap = float(custom_eb.get("errorBarCapsize") if custom_eb.get("errorBarCapsize") is not None else 3.2)
                    ax.errorbar(
                        pos + offset, height, yerr=err, fmt="none", ecolor=eb_color,
                        elinewidth=eb_lw, capsize=eb_cap, capthick=eb_lw, zorder=4,
                    )
            finite = height[~np.isnan(means_arr)]
            if finite.size:
                low = float(np.min(finite - err))
                if low < min_val:
                    min_val = low
        if min_val < 0:
            ax.axhline(0, color="#4D4D4D", linewidth=0.8, zorder=1)
        labels = order
        if has_err:
            notes.append("柱状图检测到重复分类，已按各组均值绘制，误差棒为标准差（SD）")
        else:
            custom_eb = ctx.get("custom") or {}
            if (custom_eb.get("errorBarStyle") or "sd") == "none":
                notes.append("柱状图检测到重复分类，已按各组均值绘制（已关闭误差棒）")
            else:
                notes.append("柱状图检测到重复分类，已按各组均值绘制")
    else:
        allna = np.ones(n, dtype=bool)
        for _, s in ys:
            allna &= s.isna().values
        keep = ~allna
        labels = [l for l, k2 in zip(raw_labels, keep) if k2]
        if not labels:
            raise ValueError("没有可绘制的数据")
        ncat = len(labels)
        width = 0.8 / k
        fig, ax, own = ensure_ax(ax, figsize_for(ncat, 6.4, 4.2))
        pos = np.arange(ncat, dtype=float)
        min_val = 0.0
        for i, (name, s) in enumerate(ys):
            st = series_style(ctx, i, name)
            vals = s.values.astype(float)[keep]
            offset = (i - (k - 1) / 2.0) * width
            bar_kwargs = dict(
                color=st["color"], edgecolor=st["edgeColor"] or "white",
                linewidth=st["edgeWidth"] if st["edgeWidth"] is not None else 0.5,
            )
            if st["alpha"] is not None:
                bar_kwargs["alpha"] = st["alpha"]
            ax.bar(
                pos + offset, vals, width=width * 0.9,
                label=series_label(ctx, name), zorder=3, **bar_kwargs,
            )
            finite = vals[~np.isnan(vals)]
            if finite.size and float(finite.min()) < min_val:
                min_val = float(finite.min())
        if min_val < 0:
            ax.axhline(0, color="#4D4D4D", linewidth=0.8, zorder=1)

    if ncat > 40:
        warnings.append("分类较多（%d 个），横轴标签已间隔显示" % ncat)
    style_category_axis(ax, labels)
    apply_axis_labels(ax, ctx, xlabel, "数值" if aggregated else ylabel_for(ys))
    apply_title(ax, ctx)
    apply_legend(ctx, ax, k)
    apply_advanced_axes(ax, ctx.get('custom') or {})
    if own:
        sns.despine(ax=ax)
        fig.tight_layout()
    return fig, ax


def build_long(ctx):
    """把数据整理成长表（group, value, variable），供箱线图与小提琴图使用。"""
    df = ctx["df"]
    ys = ctx["ys"]
    xcol = ctx["xcol"]
    warnings = ctx["warnings"]
    y_names = [nm for nm, _ in ys]
    use_group = bool(xcol) and xcol in df.columns and xcol not in y_names
    if use_group:
        groups_raw = [fmt_cell(v) for v in df[xcol].tolist()]
        uniq = []
        seen = set()
        for g in groups_raw:
            if g != "" and g not in seen:
                seen.add(g)
                uniq.append(g)
        if len(uniq) > 30:
            warnings.append("分组列「%s」取值过多（%d 个），已改为按每个数值列分别绘制" % (xcol, len(uniq)))
            use_group = False
    records = []
    if use_group:
        for name, s in ys:
            vals = s.values.astype(float)
            for g, v in zip(groups_raw, vals):
                if g == "" or math.isnan(v):
                    continue
                records.append((g, float(v), name))
    else:
        for name, s in ys:
            for v in s.dropna().values:
                records.append((name, float(v), name))
    if not records:
        raise ValueError("没有可绘制的数据")
    long = pd.DataFrame(records, columns=["group", "value", "variable"])
    order = list(dict.fromkeys(long["group"].tolist()))
    ctx["grouped"] = use_group
    return long, order


def _long_plot(ctx, kind, ax=None):
    warnings = ctx["warnings"]
    long, order = build_long(ctx)
    ys = ctx["ys"]
    hue = "variable" if long["variable"].nunique() > 1 else None
    fig, ax, own = ensure_ax(ax, figsize_for(len(order), 6.4, 4.3))
    common = dict(data=long, x="group", y="value", order=order, ax=ax)
    if kind == "box":
        kwargs = dict(width=0.58, linewidth=1.05, fliersize=3.2, saturation=0.95)
    else:
        kwargs = dict(cut=0, inner="box", linewidth=1.0)
    styles = [series_style(ctx, i, name) for i, (name, _) in enumerate(ys)]
    if hue:
        kwargs.update(
            hue=hue, hue_order=[nm for nm, _ in ys],
            palette=[st["color"] for st in styles], dodge=True,
        )
        try:
            if kind == "box":
                sns.boxplot(**common, **kwargs)
            else:
                try:
                    sns.violinplot(**common, density_norm="width", **kwargs)
                except TypeError:
                    sns.violinplot(**common, scale="width", **kwargs)
        except Exception as error:
            raise ValueError("绘图失败：" + str(error))
    else:
        kwargs.update(color=styles[0]["color"] if styles else PALETTE[0])
        if kind == "box":
            sns.boxplot(**common, **kwargs)
        else:
            try:
                sns.violinplot(**common, density_norm="width", **kwargs)
            except TypeError:
                sns.violinplot(**common, scale="width", **kwargs)
    if ctx.get("grouped"):
        default_xlabel = ctx["xcol"]
    else:
        default_xlabel = "变量"
    default_ylabel = "数值" if hue else (ys[0][0] if len(ys) == 1 else "数值")
    style_category_axis(ax, order)
    handles, labels = ax.get_legend_handles_labels()
    labels = [series_label(ctx, label) for label in labels]
    if not handles:
        handles = [
            Patch(facecolor=styles[i]["color"] if i < len(styles) else PALETTE[i % len(PALETTE)],
                  alpha=0.85,
                  edgecolor=styles[i]["color"] if i < len(styles) else PALETTE[i % len(PALETTE)],
                  label=series_label(ctx, name))
            for i, (name, _) in enumerate(ys)
        ]
        labels = [series_label(ctx, name) for name, _ in ys]
    apply_axis_labels(ax, ctx, default_xlabel, default_ylabel)
    apply_title(ax, ctx)
    apply_legend(ctx, ax, len(ys), handles, labels)
    apply_advanced_axes(ax, ctx.get('custom') or {})
    if own:
        sns.despine(ax=ax)
        fig.tight_layout()
    return fig, ax


def draw_box(ctx, ax=None):
    return _long_plot(ctx, "box", ax=ax)


def draw_violin(ctx, ax=None):
    return _long_plot(ctx, "violin", ax=ax)


def draw_hist(ctx, ax=None):
    ys = ctx["ys"]
    warnings = ctx["warnings"]
    vals_list = []
    names = []
    for name, s in ys:
        v = s.dropna().values.astype(float)
        if v.size == 0:
            continue
        if v.size < 3:
            warnings.append("列「%s」有效数据点不足 3 个" % name)
        vals_list.append(v)
        names.append(name)
    if not vals_list:
        raise ValueError("没有可绘制的数据")
    allv = np.concatenate(vals_list)
    vmin = float(np.min(allv))
    vmax = float(np.max(allv))
    if vmin == vmax:
        vmin -= 0.5
        vmax += 0.5
    nbins = int(np.clip(round(math.sqrt(allv.size)), 8, 40))
    k = len(vals_list)
    styles = [series_style(ctx, i, name) for i, name in enumerate(names)]
    fig, ax, own = ensure_ax(ax, (6.4, 4.3))
    for i, (name, v) in enumerate(zip(names, vals_list)):
        st = styles[i]
        color = st["color"]
        uniq = int(np.unique(v).size)
        kde = bool(uniq >= 8 and v.size >= 20)
        sns.histplot(
            x=v, bins=nbins, binrange=(vmin, vmax), stat="density", common_norm=False,
            element="step", fill=True,
            alpha=st["alpha"] if st["alpha"] is not None else 0.26,
            color=color, edgecolor=st["edgeColor"] or color,
            linewidth=st["edgeWidth"] if st["edgeWidth"] is not None else 1.5,
            kde=kde, ax=ax, legend=False,
        )
    ax.set_xlim(vmin, vmax)
    apply_axis_labels(ax, ctx, "数值" if k > 1 else names[0], "概率密度")
    apply_title(ax, ctx)
    handles = [
        Patch(facecolor=styles[i]["color"],
              alpha=styles[i]["alpha"] if styles[i]["alpha"] is not None else 0.5,
              edgecolor=styles[i]["edgeColor"] or styles[i]["color"], linewidth=1.2,
              label=series_label(ctx, name))
        for i, name in enumerate(names)
    ]
    apply_legend(ctx, ax, k, handles, [series_label(ctx, name) for name in names])
    apply_advanced_axes(ax, ctx.get('custom') or {})
    if own:
        sns.despine(ax=ax)
        fig.tight_layout()
    return fig, ax


def draw_heatmap(ctx, ax=None):
    df = ctx["df"]
    warnings = ctx["warnings"]
    numeric = {}
    for col in df.columns:
        s = to_num(df[col])
        if int(s.notna().sum()) >= 2:
            numeric[col] = s
    names = list(numeric.keys())
    if len(names) < 2:
        raise ValueError("相关性热力图至少需要 2 个包含数值的列")
    if len(names) > 30:
        warnings.append("数值列过多（%d 列），仅使用前 30 列" % len(names))
        names = names[:30]
    data = pd.DataFrame({n: numeric[n] for n in names})
    corr = data.corr(method="pearson")
    if corr.isna().any().any():
        warnings.append("部分列取值恒定或数据不足，相关系数无法计算（热力图中显示为空白）")
    n = len(names)
    size = float(np.clip(1.35 + 0.52 * n, 4.2, 12.0))
    fig, ax, own = ensure_ax(ax, (size, size))
    annot = n <= 12
    if not annot:
        warnings.append("列数较多，已隐藏热力图数值标注")
    sns.heatmap(
        corr, annot=annot, fmt=".2f", cmap="RdBu_r", vmin=-1, vmax=1, center=0, square=True,
        linewidths=0.6, linecolor="white",
        cbar_kws={"shrink": 0.82, "label": "Pearson r", "ticks": [-1, -0.5, 0, 0.5, 1]},
        annot_kws={"fontsize": 9.5}, ax=ax,
    )
    if n > 3:
        plt.setp(ax.get_xticklabels(), rotation=40, ha="right", rotation_mode="anchor")
    plt.setp(ax.get_yticklabels(), rotation=0)
    apply_axis_labels(ax, ctx, "", "")
    apply_title(ax, ctx)
    apply_advanced_axes(ax, ctx.get("custom") or {})
    if own:
        fig.tight_layout()
    return fig, ax


# --------------------------------------------------------------------------
# 选区（按行/按列）与生成数列
# --------------------------------------------------------------------------

def unique_col_name(base, existing):
    name = base
    k = 2
    existing_set = {str(c) for c in existing}
    while name in existing_set:
        name = "%s_%d" % (base, k)
        k += 1
    return name


def gen_sequence(cfg, n):
    if n <= 0:
        raise ValueError("没有可用于生成数列的数据点")
    kind = str(cfg.get("kind") or "arithmetic").lower()
    try:
        start = float(cfg.get("start"))
        param = float(cfg.get("param"))
    except Exception:
        raise ValueError("生成数列参数必须是数字")
    if not (math.isfinite(start) and math.isfinite(param)):
        raise ValueError("生成数列参数必须是有限数字")
    idx = np.arange(n, dtype=float)
    if kind == "geometric":
        if start == 0 or param <= 0:
            raise ValueError("等比数列要求起始项不为 0 且公比大于 0")
        with np.errstate(over="ignore", invalid="ignore"):
            vals = start * np.power(param, idx)
    else:
        kind = "arithmetic"
        vals = start + param * idx
    if not np.all(np.isfinite(vals)):
        raise ValueError("生成数列数值溢出，请减小公比或调整起始项/公差")
    return vals.astype(float), kind


def describe_sequence(cfg, kind, n, axis):
    param_name = "公差" if kind == "arithmetic" else "公比"
    kind_name = "等差" if kind == "arithmetic" else "等比"
    return "%s使用生成数列（%s，起始项 %s，%s %s，共 %d 项）" % (
        axis, kind_name, fmt_cell(float(cfg.get("start"))), param_name,
        fmt_cell(float(cfg.get("param"))), n,
    )


def row_label_column(df):
    """按行模式：若第一列包含非数值文本，则视为行标签列，不参与绘图取值。"""
    if df.shape[1] == 0:
        return None
    first = df.iloc[:, 0]
    for v in first.tolist():
        if v is None:
            continue
        s = str(v).strip()
        if s == "":
            continue
        try:
            float(s)
        except Exception:
            return df.columns[0]
    return None


def transform_rows(df, chart_type, warnings, notes, row_offset):
    """按行选取：把选中的每一行变成一条系列，列名成为横轴类别。"""
    label_col = row_label_column(df)
    value_cols = [c for c in df.columns if c != label_col]
    if not value_cols:
        raise ValueError("按行绘图至少需要一列数值数据（行标签列不参与取值）")
    labels = []
    used = set()
    for i in range(len(df)):
        if label_col is not None:
            base = fmt_cell(df.iloc[i][label_col]) or ("第%d行" % (row_offset + i + 1))
        else:
            base = "第%d行" % (row_offset + i + 1)
        name = base
        k = 2
        while name in used:
            name = "%s(%d)" % (base, k)
            k += 1
        used.add(name)
        labels.append(name)

    if chart_type in ("line", "scatter", "bar", "area"):
        x_name = "列名"
        while x_name in used:
            x_name += "_"
        records = []
        for c in value_cols:
            records.append([str(c)] + [df.iloc[i][c] for i in range(len(df))])
        out = pd.DataFrame(records, columns=[x_name] + labels, dtype=object)
        return out, x_name, labels

    if chart_type in ("box", "violin"):
        records = []
        bad = 0
        for i, label in enumerate(labels):
            for c in value_cols:
                raw = df.iloc[i][c]
                s = fmt_cell(raw)
                if s == "" or s in NUM_NA:
                    continue
                try:
                    val = float(s)
                except Exception:
                    bad += 1
                    continue
                if math.isfinite(val):
                    records.append([label, val])
        if bad:
            warnings.append("按行整理数据时忽略了 %d 个非数值单元格" % bad)
        if not records:
            raise ValueError("没有可绘制的数值数据")
        return pd.DataFrame(records, columns=["分组", "数值"], dtype=object), "分组", ["数值"]

    if chart_type == "hist":
        data = {}
        for i, label in enumerate(labels):
            data[label] = [df.iloc[i][c] for c in value_cols]
        return pd.DataFrame(data, dtype=object), None, labels

    # heatmap：直接使用选中行列的数值列计算相关
    return df, None, []


# --------------------------------------------------------------------------
# 主流程
# --------------------------------------------------------------------------

def png_size(path):
    try:
        with open(path, "rb") as f:
            head = f.read(24)
        if len(head) < 24 or head[:8] != b"\x89PNG\r\n\x1a\n":
            return None
        return struct.unpack(">II", head[16:24])
    except Exception:
        return None


CARTESIAN_TYPES = {"line", "scatter", "bar", "area"}
STANDALONE_TYPES = {"box", "violin", "hist", "heatmap"}


def _clamp_float(value, default, lo, hi):
    try:
        n = float(value)
    except Exception:
        return default
    if not math.isfinite(n):
        return default
    return max(lo, min(hi, n))


def build_layer_ctx(layer):
    """把整图编排中的单个图层还原为绘图 ctx（复用单图预处理规则）。"""
    chart_type = str(layer.get("chartType") or "").strip().lower()
    if chart_type not in CHART_TYPES:
        raise ValueError("不支持的图型：%s" % chart_type)
    columns = [str(c) for c in (layer.get("columns") or [])]
    raw_rows = layer.get("rows") or []
    if not columns or not raw_rows:
        raise ValueError("图层数据为空")
    ncol = len(columns)
    norm_rows = []
    for r in raw_rows:
        if not isinstance(r, list):
            continue
        rr = ["" if v is None else v for v in r[:ncol]]
        if len(rr) < ncol:
            rr = rr + [""] * (ncol - len(rr))
        norm_rows.append(rr)
    if not norm_rows:
        raise ValueError("图层数据为空")
    df = pd.DataFrame(norm_rows, columns=columns, dtype=object)
    warnings = []
    notes = []
    orientation = "rows" if str(layer.get("orientation") or "").strip().lower() == "rows" else "columns"
    selection_info = layer.get("selection") if isinstance(layer.get("selection"), dict) else {}
    try:
        row_offset = max(0, int(selection_info.get("rowStart") or 1) - 1)
    except Exception:
        row_offset = 0
    xcol = layer.get("xColumn")
    xcol = str(xcol) if isinstance(xcol, str) and xcol.strip() else None
    ycols = [str(y) for y in (layer.get("yColumns") or []) if isinstance(y, (str, int, float)) and str(y).strip()]
    sequence = layer.get("sequence") if isinstance(layer.get("sequence"), dict) else {}
    seq_x = sequence.get("x") if isinstance(sequence.get("x"), dict) else None
    seq_y = sequence.get("y") if isinstance(sequence.get("y"), dict) else None
    if seq_x and seq_y:
        raise ValueError("横轴与纵轴不能同时使用生成数列")

    if orientation == "rows" and chart_type != "heatmap":
        df, row_xcol, row_ycols = transform_rows(df, chart_type, warnings, notes, row_offset)
        xcol = row_xcol
        ycols = row_ycols
        notes.append("按行选取：选中的每一行作为一条系列，列名作为横轴类别")

    if seq_x or seq_y:
        n_seq = len(df)
        if seq_x:
            vals, kind = gen_sequence(seq_x, n_seq)
            synth_x = unique_col_name("生成数列", df.columns)
            df = df.copy()
            df[synth_x] = vals
            xcol = synth_x
            notes.append(describe_sequence(seq_x, kind, n_seq, "横轴"))
        if seq_y:
            vals, kind = gen_sequence(seq_y, n_seq)
            synth_y = unique_col_name("生成数列", df.columns)
            df = df.copy()
            df[synth_y] = vals
            ycols = [synth_y]
            notes.append(describe_sequence(seq_y, kind, n_seq, "纵轴"))

    ys = []
    if chart_type != "heatmap":
        ys = collect_y(df, ycols, warnings)
        if not ys:
            raise ValueError("没有可用的数值列，请检查所选数值列是否包含数字")
    return {
        "chartType": chart_type,
        "df": df, "xcol": xcol, "ys": ys,
        "warnings": warnings, "notes": notes,
        "custom": sanitize_custom(layer.get("custom")),
        "orientation": orientation,
    }


def draw_layer_on_ax(ctx, chart_type, ax):
    if chart_type == "line":
        return draw_line(ctx, filled=False, ax=ax)
    if chart_type == "area":
        return draw_line(ctx, filled=True, ax=ax)
    if chart_type == "scatter":
        return draw_scatter(ctx, ax=ax)
    if chart_type == "bar":
        return draw_bar(ctx, ax=ax)
    if chart_type == "box":
        return draw_box(ctx, ax=ax)
    if chart_type == "violin":
        return draw_violin(ctx, ax=ax)
    if chart_type == "hist":
        return draw_hist(ctx, ax=ax)
    return draw_heatmap(ctx, ax=ax)


def compose_main(req, output_dir):
    layout = req.get("layout") if isinstance(req.get("layout"), dict) else {}
    font_size = _num_or_none(layout.get("fontSize"), 6.0, 24.0)
    show_grid = bool(layout.get("showGrid"))
    apply_style(font_size)
    rows = int(round(_clamp_float(layout.get("rows"), 1, 1, 4)))
    cols = int(round(_clamp_float(layout.get("cols"), 1, 1, 4)))
    wspace = _clamp_float(layout.get("wspace"), 0.28, 0.0, 1.5)
    hspace = _clamp_float(layout.get("hspace"), 0.32, 0.0, 1.5)
    left = _clamp_float(layout.get("left"), 0.10, 0.01, 0.85)
    right = _clamp_float(layout.get("right"), 0.97, 0.15, 0.99)
    bottom = _clamp_float(layout.get("bottom"), 0.12, 0.01, 0.85)
    top = _clamp_float(layout.get("top"), 0.92, 0.15, 0.99)
    if right - left < 0.08:
        right = min(0.99, left + 0.08)
    if top - bottom < 0.08:
        top = min(0.99, bottom + 0.08)
    unit = "cm" if str(layout.get("unit") or "").lower() == "cm" else "in"
    width_in = _clamp_float(layout.get("width"), 0.0, 0.0, 40.0)
    height_in = _clamp_float(layout.get("height"), 0.0, 0.0, 40.0)
    if width_in <= 0:
        width_in = max(6.4, cols * 6.4)
    if height_in <= 0:
        height_in = max(4.2, rows * 4.2)
    if unit == "cm":
        width_in = width_in / 2.54
        height_in = height_in / 2.54
    width_in = _clamp_float(width_in, 6.4, 1.5, 40.0)
    height_in = _clamp_float(height_in, 4.2, 1.5, 40.0)
    dpi = int(round(_clamp_float(req.get("dpi"), 300, 72, 1200)))
    shared_legend = bool(req.get("sharedLegend"))
    shared_pos = str(req.get("sharedLegendPosition") or "bottom").lower()
    if shared_pos not in ("bottom", "top", "right"):
        shared_pos = "bottom"
    panel_labels = bool(req.get("panelLabels"))
    panels = req.get("panels")
    if not isinstance(panels, list) or not panels:
        raise ValueError("至少需要配置一个子图")
    if shared_legend:
        if shared_pos == "bottom":
            bottom = max(bottom, 0.15)
        elif shared_pos == "top":
            top = min(top, 0.88)
        else:
            right = min(right, 0.86)

    fig = plt.figure(figsize=(width_in, height_in))
    width_ratios = sanitize_ratio_list(layout.get("widthRatios"), cols)
    height_ratios = sanitize_ratio_list(layout.get("heightRatios"), rows)
    gs_kwargs = dict(wspace=wspace, hspace=hspace, left=left, right=right, bottom=bottom, top=top)
    if width_ratios is not None:
        gs_kwargs["width_ratios"] = width_ratios
    if height_ratios is not None:
        gs_kwargs["height_ratios"] = height_ratios
    gs = fig.add_gridspec(rows, cols, **gs_kwargs)
    all_warnings = []
    all_notes = []
    all_legend_items = []
    # 整图是否跨多个数据源：用于统一图例前缀（与同子图多图层规则一致）
    _ds_names = set()
    for _p in panels:
        if not isinstance(_p, dict):
            continue
        for _layer in (_p.get("layers") or []):
            if isinstance(_layer, dict):
                _n = str(_layer.get("datasetName") or "").strip()
                if _n:
                    _ds_names.add(_n)
    multi_dataset = len(_ds_names) > 1

    total_layers = 0
    used_ax = False

    for pidx, panel in enumerate(panels):
        if not isinstance(panel, dict):
            continue
        pno = pidx + 1
        p_row = int(round(_clamp_float(panel.get("row"), 0, 0, rows - 1)))
        p_col = int(round(_clamp_float(panel.get("col"), 0, 0, cols - 1)))
        p_rspan = int(round(_clamp_float(panel.get("rowSpan"), 1, 1, rows - p_row)))
        p_cspan = int(round(_clamp_float(panel.get("colSpan"), 1, 1, cols - p_col)))
        layers = panel.get("layers")
        if not isinstance(layers, list) or not layers:
            raise ValueError("子图 %d 至少需要一个图层" % pno)
        if len(layers) > 1 and any(str(l.get("chartType") or "").lower() in STANDALONE_TYPES for l in layers if isinstance(l, dict)):
            raise ValueError("子图 %d：箱线图/小提琴图/直方图/热力图不能与其他图层叠加，请单独作为子图" % pno)
        if len(layers) > 8:
            raise ValueError("子图 %d 图层过多（最多 8 个）" % pno)
        ax = fig.add_subplot(gs[p_row:p_row + p_rspan, p_col:p_col + p_cspan])
        used_ax = True
        ax2 = None
        panel_items = []
        palette_offset = 0
        default_yl = ""
        default_yr = ""
        default_xl = ""
        left_layers = 0
        right_layers = 0
        multi_layer = len(layers) > 1
        primary_categories = None

        for layer in layers:
            if not isinstance(layer, dict):
                continue
            try:
                ctx = build_layer_ctx(layer)
            except ValueError as error:
                raise ValueError("子图 %d：%s" % (pno, error))
            chart_type = ctx["chartType"]
            if multi_layer and chart_type in CARTESIAN_TYPES and ctx.get("xcol") in ctx["df"].columns:
                raw_x = [fmt_cell(v) for v in ctx["df"][ctx["xcol"]].tolist()]
                nonempty_x = [v for v in raw_x if v != ""]
                if nonempty_x and not bool(to_num(pd.Series(nonempty_x)).notna().all()):
                    cats = []
                    seen_c = set()
                    for v in nonempty_x:
                        if v not in seen_c:
                            seen_c.add(v)
                            cats.append(v)
                    cats_key = tuple(cats)
                    if primary_categories is None:
                        primary_categories = cats_key
                    elif primary_categories != "warned" and primary_categories != cats_key:
                        all_warnings.append("子图 %d：多个图层的文本横轴类别或顺序不一致，已按各自顺序对齐；建议统一类别顺序或改用数值横轴" % pno)
                        primary_categories = "warned"
            ctx["defer_annotations"] = True
            ctx["paletteOffset"] = palette_offset
            dataset_name = str(layer.get("datasetName") or "").strip()
            ctx["labelPrefix"] = (dataset_name + " · ") if (dataset_name and (multi_dataset or multi_layer)) else ""
            axis_side = "right" if str(layer.get("axis") or "").lower() == "right" and chart_type not in STANDALONE_TYPES else "left"
            target = ax
            if axis_side == "right":
                if ax2 is None:
                    ax2 = ax.twinx()
                target = ax2
                right_layers += 1
            else:
                left_layers += 1
            draw_layer_on_ax(ctx, chart_type, target)
            if not default_xl and getattr(target, "get_xlabel", None):
                default_xl = target.get_xlabel() or ""
            if axis_side == "right":
                if not default_yr:
                    default_yr = ax2.get_ylabel() or ""
            else:
                if not default_yl:
                    default_yl = ax.get_ylabel() or ""
            items = getattr(target, "_sp_legend_items", [])
            panel_items.extend(items)
            try:
                target._sp_legend_items = []
            except Exception:
                pass
            total_layers += 1
            palette_offset += max(1, len(ctx["ys"]))
            for w in ctx["warnings"]:
                all_warnings.append("子图 %d：%s" % (pno, w))
            for note in ctx["notes"]:
                all_notes.append("子图 %d：%s" % (pno, note))

        # 子图级标注（覆盖图层默认值）
        xlabel = str(panel.get("xLabel") or "").strip() or default_xl
        ylabel_left = str(panel.get("yLabelLeft") or "").strip() or (default_yl if left_layers <= 1 else "数值")
        ax.set_xlabel(xlabel)
        ax.set_ylabel(ylabel_left)
        if ax2 is not None:
            ax2.set_xlabel("")
            ylabel_right = str(panel.get("yLabelRight") or "").strip() or (default_yr if right_layers <= 1 else "数值")
            ax2.set_ylabel(ylabel_right, labelpad=14)
            ax2.yaxis.set_label_position("right")
        title = str(panel.get("title") or "").strip()
        if title:
            title_pos = str(panel.get("titlePosition") or "center").lower()
            if title_pos not in TITLE_POSITIONS:
                title_pos = "center"
            ax.set_title(title, loc=title_pos, fontsize=12, pad=8)

        if not shared_legend:
            pos = str(panel.get("legendPosition") or "auto").lower()
            if pos not in LEGEND_POSITIONS:
                pos = "auto"
            handles = [h for h, _ in panel_items]
            labels = [l for _, l in panel_items]
            apply_legend({"custom": {"legendPosition": pos}}, ax, max(1, len(handles)), handles, labels)
        all_legend_items.extend(panel_items)

        if panel_labels:
            ax.text(-0.12, 1.04, "(" + chr(97 + (pidx % 26)) + ")", transform=ax.transAxes,
                    fontsize=12, fontweight="bold", va="bottom", ha="left", clip_on=False)

        if ax2 is not None:
            sns.despine(ax=ax)
            sns.despine(ax=ax2, top=True, right=False, left=False, bottom=False)
            ax2.spines["right"].set_visible(True)
        else:
            sns.despine(ax=ax)

        panel_limits = {
            "showGrid": show_grid,
            "xMin": _num_or_none(panel.get("xMin"), -1e12, 1e12),
            "xMax": _num_or_none(panel.get("xMax"), -1e12, 1e12),
            "yMin": _num_or_none(panel.get("yMinLeft"), -1e12, 1e12),
            "yMax": _num_or_none(panel.get("yMaxLeft"), -1e12, 1e12),
        }
        apply_advanced_axes(ax, panel_limits)
        if ax2 is not None:
            right_limits = {
                "showGrid": show_grid,
                "yMin": _num_or_none(panel.get("yMinRight"), -1e12, 1e12),
                "yMax": _num_or_none(panel.get("yMaxRight"), -1e12, 1e12),
            }
            apply_advanced_axes(ax2, right_limits)

    if not used_ax:
        raise ValueError("没有可绘制的子图")
    if shared_legend and all_legend_items:
        seen = {}
        for handle, label in all_legend_items:
            if label not in seen:
                seen[label] = handle
        labels = list(seen.keys())
        handles = [seen[l] for l in labels]
        if shared_pos == "bottom":
            fig.legend(handles, labels, loc="lower center", bbox_to_anchor=(0.5, 0.005),
                       ncol=min(6, max(1, len(labels))), frameon=False, handlelength=1.8,
                       borderaxespad=0.0, labelspacing=0.45)
        elif shared_pos == "top":
            fig.legend(handles, labels, loc="upper center", bbox_to_anchor=(0.5, 0.995),
                       ncol=min(6, max(1, len(labels))), frameon=False, handlelength=1.8,
                       borderaxespad=0.0, labelspacing=0.45)
        else:
            fig.legend(handles, labels, loc="center right", bbox_to_anchor=(0.995, 0.5),
                       ncol=1, frameon=False, handlelength=1.8,
                       borderaxespad=0.0, labelspacing=0.45)

    created = []
    old_bbox = matplotlib.rcParams.get("savefig.bbox", None)
    matplotlib.rcParams["savefig.bbox"] = "standard"
    try:
        for ext in ("png", "svg", "pdf"):
            path = os.path.join(output_dir, "figure." + ext)
            fig.savefig(path, dpi=dpi, facecolor="white")
            created.append(path)
    finally:
        matplotlib.rcParams["savefig.bbox"] = old_bbox
    plt.close(fig)
    px = png_size(os.path.join(output_dir, "figure.png"))
    stats = {
        "mode": "compose",
        "panels": int(len([p for p in panels if isinstance(p, dict)])),
        "layers": int(total_layers),
        "dpi": dpi,
        "grid": [rows, cols],
        "figInches": [round(float(width_in), 2), round(float(height_in), 2)],
    }
    if px:
        pw, ph = int(px[0]), int(px[1])
        stats["imageSize"] = {
            "width": pw, "height": ph, "dpi": dpi,
            "inches": [round(pw / dpi, 2), round(ph / dpi, 2)],
            "mm": [round(pw / dpi * 25.4, 1), round(ph / dpi * 25.4, 1)],
        }
    emit({"ok": True, "warnings": compress_warnings(all_warnings), "notes": all_notes, "stats": stats, "files": created})


def main():
    try:
        raw = sys.stdin.buffer.read().decode("utf-8")
        req = json.loads(raw)
    except Exception as error:
        fail("invalid_request", "无法解析绘图请求：" + str(error))
        return

    if str(req.get("mode") or "").lower() == "compose":
        output_dir = req.get("outputDir")
        if not isinstance(output_dir, str) or not output_dir:
            fail("invalid_request", "缺少输出目录")
            return
        try:
            os.makedirs(output_dir, exist_ok=True)
            compose_main(req, output_dir)
        except ValueError as error:
            fail("render_failed", str(error))
        except Exception as error:
            fail("render_failed", "%s: %s" % (type(error).__name__, error))
        return

    chart_type = str(req.get("chartType") or "").strip().lower()
    if chart_type not in CHART_TYPES:
        fail("invalid_request", "不支持的图型：" + str(chart_type))
        return
    output_dir = req.get("outputDir")
    if not isinstance(output_dir, str) or not output_dir:
        fail("invalid_request", "缺少输出目录")
        return

    columns = [str(c) for c in (req.get("columns") or [])]
    rows = req.get("rows") or []
    if not columns:
        fail("invalid_request", "缺少列定义")
        return
    ncol = len(columns)
    norm_rows = []
    for r in rows:
        if not isinstance(r, list):
            continue
        rr = ["" if v is None else v for v in r[:ncol]]
        if len(rr) < ncol:
            rr = rr + [""] * (ncol - len(rr))
        norm_rows.append(rr)
    if not norm_rows:
        fail("invalid_request", "数据表为空")
        return
    df = pd.DataFrame(norm_rows, columns=columns, dtype=object)
    source_rows = int(len(df))
    source_cols = int(df.shape[1])

    orientation = "rows" if str(req.get("orientation") or "").strip().lower() == "rows" else "columns"
    selection_info = req.get("selection") if isinstance(req.get("selection"), dict) else {}
    try:
        row_offset = max(0, int(selection_info.get("rowStart") or 1) - 1)
    except Exception:
        row_offset = 0

    xcol = req.get("xColumn")
    xcol = str(xcol) if isinstance(xcol, str) and xcol.strip() else None
    ycols_raw = req.get("yColumns") or []
    ycols = [str(y) for y in ycols_raw if isinstance(y, (str, int, float)) and str(y).strip()]
    warnings = []
    notes = []
    sequence = req.get("sequence") if isinstance(req.get("sequence"), dict) else {}
    seq_x = sequence.get("x") if isinstance(sequence.get("x"), dict) else None
    seq_y = sequence.get("y") if isinstance(sequence.get("y"), dict) else None
    if seq_x and seq_y:
        fail("invalid_request", "横轴与纵轴不能同时使用生成数列")
        return

    # 按行选取：把行转成系列，列名成为横轴
    if orientation == "rows" and chart_type != "heatmap":
        try:
            df, row_xcol, row_ycols = transform_rows(df, chart_type, warnings, notes, row_offset)
        except ValueError as error:
            fail("render_failed", str(error))
            return
        xcol = row_xcol
        ycols = row_ycols
        notes.append("按行选取：选中的每一行作为一条系列，列名作为横轴类别")

    # 生成数列：长度由另一个维度的数据长度决定（即当前表格的行数）
    if seq_x or seq_y:
        n_seq = len(df)
        try:
            if seq_x:
                vals, kind = gen_sequence(seq_x, n_seq)
                synth_x = unique_col_name("生成数列", df.columns)
                df = df.copy()
                df[synth_x] = vals
                xcol = synth_x
                notes.append(describe_sequence(seq_x, kind, n_seq, "横轴"))
            if seq_y:
                vals, kind = gen_sequence(seq_y, n_seq)
                synth_y = unique_col_name("生成数列", df.columns)
                df = df.copy()
                df[synth_y] = vals
                ycols = [synth_y]
                notes.append(describe_sequence(seq_y, kind, n_seq, "纵轴"))
        except ValueError as error:
            fail("render_failed", str(error))
            return

    ys = []
    if chart_type != "heatmap":
        ys = collect_y(df, ycols, warnings)
        if not ys:
            fail("invalid_request", "没有可用的数值列，请检查所选数值列是否包含数字")
            return

    custom = sanitize_custom(req.get("custom"))
    ctx = {
        "df": df, "chartType": chart_type, "xcol": xcol,
        "ys": ys, "warnings": warnings, "notes": notes, "custom": custom,
    }

    apply_style(custom.get("fontSize"))
    try:
        if chart_type == "line":
            fig, ax = draw_line(ctx, filled=False)
        elif chart_type == "area":
            fig, ax = draw_line(ctx, filled=True)
        elif chart_type == "scatter":
            fig, ax = draw_scatter(ctx)
        elif chart_type == "bar":
            fig, ax = draw_bar(ctx)
        elif chart_type == "box":
            fig, ax = draw_box(ctx)
        elif chart_type == "violin":
            fig, ax = draw_violin(ctx)
        elif chart_type == "hist":
            fig, ax = draw_hist(ctx)
        else:
            fig, ax = draw_heatmap(ctx)
    except ValueError as error:
        fail("render_failed", str(error))
        return
    except Exception as error:
        fail("render_failed", "%s: %s" % (type(error).__name__, error))
        return

    try:
        os.makedirs(output_dir, exist_ok=True)
        created = []
        for ext in ("png", "svg", "pdf"):
            path = os.path.join(output_dir, "figure." + ext)
            fig.savefig(path, facecolor="white")
            created.append(path)
        w, h = fig.get_size_inches().tolist()
        plt.close(fig)
        px = png_size(os.path.join(output_dir, "figure.png"))
    except Exception as error:
        fail("render_failed", "保存图片失败：" + str(error))
        return

    valid_points = 0
    for _, s in ys:
        valid_points += int(s.notna().sum())
    stats = {
        "rows": source_rows,
        "cols": source_cols,
        "orientation": orientation,
        "series": int(len(ys)) if chart_type != "heatmap" else int(len(df.columns)),
        "points": int(valid_points),
        "figInches": [round(float(w), 2), round(float(h), 2)],
    }
    if px:
        dpi = 300
        pw, ph = int(px[0]), int(px[1])
        stats["imageSize"] = {
            "width": pw,
            "height": ph,
            "dpi": dpi,
            "inches": [round(pw / dpi, 2), round(ph / dpi, 2)],
            "mm": [round(pw / dpi * 25.4, 1), round(ph / dpi * 25.4, 1)],
        }
    emit({"ok": True, "warnings": compress_warnings(warnings), "notes": ctx.get("notes", []), "stats": stats, "files": created})


if __name__ == "__main__":
    main()