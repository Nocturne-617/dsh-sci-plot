export const PANEL_ID = 'sci-plot';
export const NS = 'sciPlot';
export const ENV_ROUTE = 'api/sci-plot/env';
export const SETUP_ROUTE = 'api/sci-plot/setup';
export const CLEANUP_ROUTE = 'api/sci-plot/cleanup';
export const PARSE_ROUTE = 'api/sci-plot/parse';
export const RENDER_ROUTE = 'api/sci-plot/render';
export const COMPOSE_ROUTE = 'api/sci-plot/compose';
export const SANDBOX_ROUTE = 'api/sci-plot/sandbox/chat';
export const MAX_FILE_BYTES = 32 * 1024 * 1024;
export const FILE_ACCEPT = '.csv,.tsv,.txt,.xlsx,.xls,.xlsm';
export const FILE_EXTS = ['.csv', '.tsv', '.txt', '.xlsx', '.xls', '.xlsm'];
export const PREVIEW_ROW_LIMIT = 100;
export const EDIT_ROW_INIT = 8;
export const EDIT_COL_INIT = 3;

export const CHART_TYPES = [
  { id: 'line', label: '折线图' },
  { id: 'scatter', label: '散点图' },
  { id: 'bar', label: '柱状图' },
  { id: 'area', label: '面积图' },
  { id: 'box', label: '箱线图' },
  { id: 'violin', label: '小提琴图' },
  { id: 'hist', label: '直方图' },
  { id: 'heatmap', label: '相关性热力图' },
];
export const CHART_MAP = {};
for (const c of CHART_TYPES) CHART_MAP[c.id] = c;

export const TITLE_POS_OPTIONS = [
  ['center', 'titlePosCenter'],
  ['left', 'titlePosLeft'],
  ['right', 'titlePosRight'],
];
export const LEGEND_POS_OPTIONS = [
  ['auto', 'legendAuto'],
  ['none', 'legendNone'],
  ['upper right', 'legendUpperRight'],
  ['upper left', 'legendUpperLeft'],
  ['lower right', 'legendLowerRight'],
  ['lower left', 'legendLowerLeft'],
  ['center right', 'legendCenterRight'],
  ['center left', 'legendCenterLeft'],
  ['upper center', 'legendUpperCenter'],
  ['lower center', 'legendLowerCenter'],
  ['center', 'legendCenter'],
];
export const MARKER_OPTIONS = [
  ['auto', 'markerAuto'],
  ['none', 'markerNone'],
  ['o', 'markerO'],
  ['s', 'markerS'],
  ['^', 'markerCaret'],
  ['D', 'markerDiamond'],
  ['v', 'markerV'],
  ['*', 'markerStar'],
  ['P', 'markerPlus'],
  ['X', 'markerX'],
  ['h', 'markerHex'],
  ['p', 'markerPent'],
];
export const SERIES_PALETTE = [
  '#0072B2', '#E69F00', '#009E73', '#CC79A7', '#D55E00',
  '#56B4E9', '#8C564B', '#7F7F7F', '#BCBD22', '#17BECF',
];
export const SERIES_DEFAULT_MARKERS = ['o', 's', '^', 'D', 'v', 'P', 'X', '*', 'h', 'p'];
export const MARKER_GLYPH = {
  o: '●', s: '■', '^': '▲', D: '◆', v: '▼', '*': '★',
  P: '✚', X: '✖', h: '⬢', p: '⬟', none: '—',
};
export const LINE_STYLE_OPTIONS = [
  ['', 'lineStyleAuto'],
  ['solid', 'lineStyleSolid'],
  ['dashed', 'lineStyleDashed'],
  ['dotted', 'lineStyleDotted'],
  ['dashdot', 'lineStyleDashdot'],
];
export const DASH_ARRAY = { solid: '', dashed: '6 4', dotted: '1.5 4', dashdot: '7 3 1.5 3' };
export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

