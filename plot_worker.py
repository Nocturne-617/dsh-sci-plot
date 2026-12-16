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


def apply_style():
    _warnings.filterwarnings("ignore")
    sns.set_theme(style="ticks", context="notebook")
    fonts = pick_fonts()
    plt.rcParams.update({
        # 直接给出字体名列表，matplotlib 才会逐字形回退（西文用 Arial，中文回退到雅黑/黑体）
        "font.family": fonts,
        "font.sans-serif": fonts,
        "axes.unicode_minus": False,
        "font.size": 11,
        "axes.labelsize": 12.5,
        "axes.titlesize": 13,
        "xtick.labelsize": 10.5,
        "ytick.labelsize": 10.5,
        "legend.fontsize": 10.5,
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
        "values": np.arange(1, n + 1, dtype=float),
        "label": xcol,
        "labels": labels,
    }


# --------------------------------------------------------------------------
# 各图型
# --------------------------------------------------------------------------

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
    new_x = {"kind": "category", "values": np.arange(1, len(uniq) + 1, dtype=float), "label": x["label"], "labels": uniq}
    return new_x, agg


def draw_line(ctx, filled=False):
    ys = ctx["ys"]
    warnings = ctx["warnings"]
    x = prepare_x(ctx, ctx["xcol"], [n for n, _ in ys])
    x, ys = aggregate_repeated_categories(ctx, x, ys)
    ncat = len(x["values"])
    fig, ax = plt.subplots(figsize=figsize_for(ncat, 6.4, 4.2))
    drawn = 0
    for i, (name, s) in enumerate(ys):
        color = PALETTE[i % len(PALETTE)]
        marker = MARKERS[i % len(MARKERS)]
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
            ax.fill_between(xv, yv, alpha=0.16, color=color, linewidth=0, zorder=2)
        ax.plot(
            xv, yv, color=color, linewidth=1.8, marker=marker,
            markersize=4.6 if len(ys) <= 8 else 3.6,
            markerfacecolor=color, markeredgecolor="white", markeredgewidth=0.6,
            label=name, zorder=3,
        )
        drawn += 1
    if drawn == 0:
        raise ValueError("没有可绘制的数据点")
    if x["kind"] == "category":
        style_category_axis(ax, x["labels"])
    ax.set_xlabel(x["label"])
    ax.set_ylabel(ylabel_for(ys))
    add_legend_if_multi(ax, len(ys))
    sns.despine(ax=ax, offset=4)
    fig.tight_layout()
    return fig, ax


def draw_scatter(ctx):
    ys = ctx["ys"]
    x = prepare_x(ctx, ctx["xcol"], [n for n, _ in ys])
    x, ys = aggregate_repeated_categories(ctx, x, ys)
    fig, ax = plt.subplots(figsize=(6.4, 4.3))
    drawn = 0
    for i, (name, s) in enumerate(ys):
        color = PALETTE[i % len(PALETTE)]
        marker = MARKERS[i % len(MARKERS)]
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
        ax.scatter(
            xv, yv, s=42, color=color, alpha=0.86, edgecolors="white",
            linewidths=0.6, marker=marker, label=name, zorder=3,
        )
        drawn += 1
    if drawn == 0:
        raise ValueError("没有可绘制的数据点")
    if x["kind"] == "category":
        style_category_axis(ax, x["labels"])
    ax.set_xlabel(x["label"])
    ax.set_ylabel(ylabel_for(ys))
    add_legend_if_multi(ax, len(ys))
    sns.despine(ax=ax, offset=4)
    fig.tight_layout()
    return fig, ax


def draw_bar(ctx):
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
        fig, ax = plt.subplots(figsize=figsize_for(ncat, 6.4, 4.2))
        pos = np.arange(ncat, dtype=float)
        min_val = 0.0
        has_err = False
        for i, (name, s) in enumerate(ys):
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
            ax.bar(
                pos + offset, height, width=width * 0.9, color=PALETTE[i % len(PALETTE)],
                edgecolor="white", linewidth=0.5, label=name, zorder=3,
            )
            if np.any(~np.isnan(sds_arr)):
                has_err = True
                ax.errorbar(
                    pos + offset, height, yerr=err, fmt="none", ecolor="#333333",
                    elinewidth=1.15, capsize=3.2, capthick=1.15, zorder=4,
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
        fig, ax = plt.subplots(figsize=figsize_for(ncat, 6.4, 4.2))
        pos = np.arange(ncat, dtype=float)
        min_val = 0.0
        for i, (name, s) in enumerate(ys):
            vals = s.values.astype(float)[keep]
            color = PALETTE[i % len(PALETTE)]
            offset = (i - (k - 1) / 2.0) * width
            ax.bar(
                pos + offset, vals, width=width * 0.9, color=color,
                edgecolor="white", linewidth=0.5, label=name, zorder=3,
            )
            finite = vals[~np.isnan(vals)]
            if finite.size and float(finite.min()) < min_val:
                min_val = float(finite.min())
        if min_val < 0:
            ax.axhline(0, color="#4D4D4D", linewidth=0.8, zorder=1)

    if ncat > 40:
        warnings.append("分类较多（%d 个），横轴标签已间隔显示" % ncat)
    style_category_axis(ax, labels)
    ax.set_xlabel(xlabel)
    ax.set_ylabel("数值" if aggregated else ylabel_for(ys))
    add_legend_if_multi(ax, k)
    sns.despine(ax=ax, offset=4)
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


def _long_plot(ctx, kind):
    warnings = ctx["warnings"]
    long, order = build_long(ctx)
    ys = ctx["ys"]
    hue = "variable" if long["variable"].nunique() > 1 else None
    fig, ax = plt.subplots(figsize=figsize_for(len(order), 6.4, 4.3))
    common = dict(data=long, x="group", y="value", order=order, ax=ax)
    if kind == "box":
        kwargs = dict(width=0.58, linewidth=1.05, fliersize=3.2, saturation=0.95)
    else:
        kwargs = dict(cut=0, inner="box", linewidth=1.0)
    if hue:
        kwargs.update(hue=hue, hue_order=[nm for nm, _ in ys], palette=PALETTE[: len(ys)], dodge=True)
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
        handles, labels = ax.get_legend_handles_labels()
        if handles:
            ax.legend(handles, labels, title=None, loc="best", frameon=False)
    else:
        kwargs.update(color=PALETTE[0])
        if kind == "box":
            sns.boxplot(**common, **kwargs)
        else:
            try:
                sns.violinplot(**common, density_norm="width", **kwargs)
            except TypeError:
                sns.violinplot(**common, scale="width", **kwargs)
    if ctx.get("grouped"):
        ax.set_xlabel(ctx["xcol"])
    else:
        ax.set_xlabel("变量")
    ax.set_ylabel("数值" if hue else (ys[0][0] if len(ys) == 1 else "数值"))
    style_category_axis(ax, order)
    sns.despine(ax=ax, offset=4)
    fig.tight_layout()
    return fig, ax


def draw_box(ctx):
    return _long_plot(ctx, "box")


def draw_violin(ctx):
    return _long_plot(ctx, "violin")


def draw_hist(ctx):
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
    fig, ax = plt.subplots(figsize=(6.4, 4.3))
    for i, (name, v) in enumerate(zip(names, vals_list)):
        color = PALETTE[i % len(PALETTE)]
        uniq = int(np.unique(v).size)
        kde = bool(uniq >= 8 and v.size >= 20)
        sns.histplot(
            x=v, bins=nbins, binrange=(vmin, vmax), stat="density", common_norm=False,
            element="step", fill=True, alpha=0.26, color=color, edgecolor=color, linewidth=1.5,
            kde=kde, ax=ax, legend=False,
        )
    ax.set_xlim(vmin, vmax)
    ax.set_xlabel("数值" if k > 1 else names[0])
    ax.set_ylabel("概率密度")
    if k > 1:
        handles = [
            Patch(facecolor=PALETTE[i % len(PALETTE)], alpha=0.5, edgecolor=PALETTE[i % len(PALETTE)], linewidth=1.2, label=name)
            for i, name in enumerate(names)
        ]
        ax.legend(handles=handles, loc="best", frameon=False)
    sns.despine(ax=ax, offset=4)
    fig.tight_layout()
    return fig, ax


def draw_heatmap(ctx):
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
    fig, ax = plt.subplots(figsize=(size, size))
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
    ax.set_xlabel("")
    ax.set_ylabel("")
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


def main():
    try:
        raw = sys.stdin.buffer.read().decode("utf-8")
        req = json.loads(raw)
    except Exception as error:
        fail("invalid_request", "无法解析绘图请求：" + str(error))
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

    ctx = {
        "df": df, "chartType": chart_type, "xcol": xcol,
        "ys": ys, "warnings": warnings, "notes": notes,
    }

    apply_style()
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
    emit({"ok": True, "warnings": warnings, "notes": ctx.get("notes", []), "stats": stats, "files": created})


if __name__ == "__main__":
    main()