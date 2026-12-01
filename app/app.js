// Buddie IQ platform demo.
// Everything here is simulated in the browser: sites, plants, readings and care events.
// No customer data. The Live system views (hubs, alerts, updates, plants) read the
// running backend's public demo feed instead; the hubs behind it are simulated too.

// ------------------------------------------------------------------ random
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ model
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const START = new Date(2026, 11, 1, 7, 0, 0).getTime(); // Mon 1 Dec 2026, 7:00 AM local
const HISTORY_DAYS = 30;
const SAMPLE_EVERY = 6; // hours between stored history points

const SPECIES = [
  { name: 'Snake plant', rate: 0.026, thr: 0.18 },
  { name: 'ZZ plant', rate: 0.03, thr: 0.2 },
  { name: 'Pothos', rate: 0.056, thr: 0.32 },
  { name: 'Peace lily', rate: 0.07, thr: 0.38 },
  { name: 'Fiddle leaf fig', rate: 0.05, thr: 0.33 },
  { name: 'Monstera', rate: 0.05, thr: 0.32 },
  { name: 'Kentia palm', rate: 0.045, thr: 0.3 },
  { name: 'Dracaena', rate: 0.04, thr: 0.27 },
];

const SITES = [
  { id: 'dt', name: 'Downtown office tower', area: 'Financial District', floors: 4, lon: -122.3999, lat: 37.7946, visitDay: 1, temp: 70 },
  { id: 'tc', name: 'Tech campus, Building 2', area: 'Mission Bay', floors: 3, lon: -122.3915, lat: 37.7706, visitDay: 2, temp: 71 },
  { id: 'lo', name: 'Law office', area: 'Union Square', floors: 2, lon: -122.4075, lat: 37.7880, visitDay: 3, temp: 69 },
  { id: 'ho', name: 'Hotel lobby and atrium', area: 'Embarcadero', floors: 1, lon: -122.3937, lat: 37.7955, visitDay: 4, temp: 72 },
  { id: 'md', name: 'Medical office building', area: 'Hayes Valley', floors: 2, lon: -122.4245, lat: 37.7759, visitDay: 2, temp: 70 },
  { id: 'cw', name: 'Coworking space', area: 'SoMa', floors: 2, lon: -122.4056, lat: 37.7785, visitDay: 5, temp: 71 },
];
const DEPOT = { name: 'Your depot', area: 'Bayview', lon: -122.3880, lat: 37.7420 };

// floor templates: rooms in a 100 x 60 plan
const TEMPLATES = [
  {
    rooms: [
      { n: 'Lobby', x: 2, y: 2, w: 26, h: 26 }, { n: 'Open office', x: 30, y: 2, w: 44, h: 38, desks: true },
      { n: 'Meeting A', x: 76, y: 2, w: 22, h: 18 }, { n: 'Meeting B', x: 76, y: 22, w: 22, h: 18 },
      { n: 'Kitchen', x: 2, y: 30, w: 26, h: 28 }, { n: 'Corridor', x: 30, y: 42, w: 68, h: 16 },
    ],
  },
  {
    rooms: [
      { n: 'Reception', x: 2, y: 2, w: 30, h: 20 }, { n: 'Workspace', x: 34, y: 2, w: 64, h: 30, desks: true },
      { n: 'Lounge', x: 2, y: 24, w: 30, h: 34 }, { n: 'Board room', x: 34, y: 34, w: 30, h: 24 },
      { n: 'Focus rooms', x: 66, y: 34, w: 32, h: 24 },
    ],
  },
  {
    rooms: [
      { n: 'Atrium', x: 2, y: 2, w: 52, h: 34 }, { n: 'Cafe', x: 56, y: 2, w: 42, h: 20 },
      { n: 'Offices', x: 56, y: 24, w: 42, h: 34, desks: true }, { n: 'Waiting area', x: 2, y: 38, w: 52, h: 20 },
    ],
  },
];

const CONN = ['Cellular', 'Ethernet', 'Wi-Fi'];

function build() {
  const r = rng(20261201);
  const plants = [];
  const floors = [];
  const devices = [];
  let pid = 0;
  for (const s of SITES) {
    for (let f = 1; f <= s.floors; f++) {
      const tpl = TEMPLATES[(s.id.charCodeAt(0) + f) % TEMPLATES.length];
      const fl = { siteId: s.id, n: f, tpl, hubs: [] };
      floors.push(fl);
      const count = 9 + Math.floor(r() * 12);
      const hub = { id: `H-${s.id.toUpperCase()}${f}`, kind: 'Hub', siteId: s.id, floor: f, x: 50, y: 30, conn: CONN[Math.floor(r() * 3)], lastMin: 1 + Math.floor(r() * 9) };
      fl.hubs.push(hub); devices.push(hub);
      if (count > 14) {
        const ext = { id: `E-${s.id.toUpperCase()}${f}`, kind: 'Extender', siteId: s.id, floor: f, x: 86, y: 40, conn: 'Via hub', lastMin: 1 + Math.floor(r() * 9) };
        hub.x = 34; fl.hubs.push(ext); devices.push(ext);
      }
      for (let i = 0; i < count; i++) {
        const room = tpl.rooms[Math.floor(r() * tpl.rooms.length)];
        // place along the room edge, inset
        const side = Math.floor(r() * 4);
        const t = 0.15 + r() * 0.7;
        let x, y;
        if (side === 0) { x = room.x + room.w * (0.45 + t * 0.5); y = room.y + 2.2; }
        else if (side === 1) { x = room.x + room.w - 2.2; y = room.y + 5.5 + (room.h - 8) * ((t - 0.15) / 0.7); }
        else if (side === 2) { x = room.x + room.w * t; y = room.y + room.h - 2.2; }
        else { x = room.x + 2.2; y = room.y + 5.5 + (room.h - 8) * ((t - 0.15) / 0.7); }
        const sp = SPECIES[Math.floor(r() * SPECIES.length)];
        const light = 0.8 + r() * 0.5;
        const pot = 0.75 + r() * 0.45;
        const near = fl.hubs.reduce((b, h) => (Math.hypot(h.x - x, h.y - y) < Math.hypot(b.x - x, b.y - y) ? h : b), fl.hubs[0]);
        plants.push({
          id: `P-${String(++pid).padStart(4, '0')}`, siteId: s.id, floor: f, room: room.n, x, y, sp,
          dry: sp.rate * light / pot, light, pot, m: 0.55 + r() * 0.3, hist: [], hubId: near.id,
          weak: r() < 0.012, tempOff: (r() - 0.5) * 3, lastWater: null, noise: rng(pid * 977),
        });
      }
    }
  }
  return { plants, floors, devices };
}

const state = {
  t: START - HISTORY_DAYS * DAY,
  data: null,
  care: [],
  view: 'portfolio',
  site: 'tc', floor: 1, plant: null,
  reportSite: 'tc',
  playing: false,
};

function siteOf(id) { return SITES.find((s) => s.id === id); }
function plantsAt(siteId, floor) { return state.data.plants.filter((p) => p.siteId === siteId && (floor == null || p.floor === floor)); }
function status(p) {
  if (p.m < p.sp.thr) return 'care';
  if (daysLeft(p) < 1) return 'soon';
  return 'ok';
}
function daysLeft(p) { return Math.max(0, (p.m - p.sp.thr) / p.dry); }

function water(p, t, who) {
  p.m = 0.82 + p.noise() * 0.08;
  p.lastWater = t;
  state.care.push({ t, siteId: p.siteId, plantId: p.id, who });
}

// advance one hour
function stepHour(past) {
  const t = state.t;
  const d = new Date(t);
  const hour = d.getHours();
  const dayFactor = hour >= 8 && hour <= 18 ? 1.25 : 0.8; // drier in the working day
  for (const p of state.data.plants) {
    p.m -= (p.dry / 24) * dayFactor * (0.9 + p.noise() * 0.2);
    if (p.m < 0.04) p.m = 0.04;
  }
  if (past === 'route') {
    // with Buddie IQ: each morning the route waters only what the probes flagged
    if (hour === 10) for (const p of state.data.plants) if (!p.skip && daysLeft(p) < 2) water(p, t, 'Buddie IQ route');
  } else if (past) {
    // before Buddie IQ: a technician visits each site once a week and waters what looks dry
    if (hour === 10) {
      for (const s of SITES) {
        if (d.getDay() === s.visitDay) {
          for (const p of plantsAt(s.id)) if (p.m < p.sp.thr + 0.14) water(p, t, 'Scheduled visit');
        }
      }
    }
  }
  state.t += HOUR;
  if (Math.round((state.t - START) / HOUR) % SAMPLE_EVERY === 0) {
    for (const p of state.data.plants) {
      p.hist.push([state.t, p.m]);
      if (p.hist.length > (HISTORY_DAYS * 24) / SAMPLE_EVERY + 1) p.hist.shift();
    }
  }
}

function init() {
  state.data = build();
  state.care = [];
  state.t = START - HISTORY_DAYS * DAY;
  while (state.t < START - 5 * DAY) stepHour(true);
  while (state.t < START - 3 * DAY) stepHour('route');
  // a few plants at two sites were left off the last routes, so today has work to show
  for (const id of ['tc', 'lo', 'md']) {
    plantsAt(id).filter((p) => p.sp.rate >= 0.045).sort((a, b) => daysLeft(a) - daysLeft(b)).slice(0, id === 'md' ? 2 : 4).forEach((p) => { p.skip = true; });
  }
  while (state.t < START) stepHour('route');
  for (const p of state.data.plants) p.skip = false;
  state.plant = null;
}

// ------------------------------------------------------------------ format
const fmtDate = (t, o) => new Date(t).toLocaleString('en-US', o);
const nowLabel = () => fmtDate(state.t, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const pct = (v) => `${Math.round(v * 100)}%`;
const tempF = (p) => {
  const h = new Date(state.t).getHours();
  return (siteOf(p.siteId).temp + p.tempOff + 2 * Math.sin(((h - 9) / 24) * Math.PI * 2)).toFixed(1);
};
const ago = (t) => {
  if (!t) return 'Not yet';
  const h = Math.round((state.t - t) / HOUR);
  if (h < 1) return 'Just now';
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
};
const pill = (s) => ({ ok: '<span class="pill ok">Healthy</span>', soon: '<span class="pill soon">Water within 24 h</span>', care: '<span class="pill care">Needs water</span>' })[s];
const colorOf = (s) => ({ ok: '#4fe08a', soon: '#7cc4ff', care: '#f2b33d' })[s];

const $view = document.getElementById('view');
const titles = { portfolio: 'Portfolio', building: 'Buildings', route: "Today's route", reports: 'Reports', devices: 'Devices', hubs: 'Live hubs', alerts: 'Alerts', updates: 'Firmware updates', plants: 'Live plants' };

// ------------------------------------------------------------------ route
function route() {
  const stops = [];
  for (const s of SITES) {
    const ps = plantsAt(s.id);
    const care = ps.filter((p) => status(p) === 'care');
    if (!care.length) continue;
    const soon = ps.filter((p) => status(p) === 'soon');
    stops.push({ s, care, soon, all: ps.length });
  }
  // nearest neighbour from the depot
  const ordered = [];
  let at = DEPOT;
  const left = [...stops];
  const d = (a, b) => Math.hypot((a.lon - b.lon) * 0.79, a.lat - b.lat);
  while (left.length) {
    left.sort((a, b) => d(a.s, at) - d(b.s, at));
    const n = left.shift(); ordered.push(n); at = n.s;
  }
  return ordered;
}

// ------------------------------------------------------------------ charts
// Charts survive re-renders: each one is keyed, its element is moved into the new markup
// and its option is updated, so time can play without the charts flickering.
const C = { ink: '#eef2ef', muted: '#98a49e', faint: '#5f6c66', leaf: '#4fe08a', amber: '#f2b33d', blue: '#7cc4ff', grid: '#17211e', surface: '#0a0f0e', land: '#121b18', sea: '#05090a' };
const LPOS = { dt: 'left', ho: 'right', lo: 'left', cw: 'right', md: 'left', tc: 'right' };
const FONT = "Archivo, system-ui, sans-serif";
const charts = new Map();
let pending = {};
function ec(id, option, cls = '') {
  pending[id] = option;
  return `<div class="ec ${cls}" data-ec="${id}"></div>`;
}
const base = (o) => ({
  backgroundColor: 'transparent',
  textStyle: { fontFamily: FONT, color: C.muted },
  animationDuration: 700, animationDurationUpdate: state.playing ? 220 : 500, animationEasing: 'cubicOut',
  tooltip: { trigger: 'axis', backgroundColor: '#101715', borderColor: '#24302c', textStyle: { color: C.ink, fontFamily: FONT, fontSize: 13 }, axisPointer: { lineStyle: { color: '#2a3833' } } },
  ...o,
});
function mountCharts() {
  const seen = new Set();
  for (let [id, option] of Object.entries(pending)) {
    const slot = $view.querySelector(`[data-ec="${id}"]`);
    if (!slot) continue;
    if (option.geo && !echarts.getMap(option.geo.map)) {
      slot.classList.add('ec-off');
      slot.textContent = mapState === 'failed' ? 'Map unavailable right now.' : 'Loading map';
      continue;
    }
    seen.add(id);
    const have = charts.get(id);
    if (have) {
      have.el.className = slot.className;
      slot.replaceWith(have.el);
      // Keep the user's own pan and zoom: send the framing only on first draw.
      if (option.geo) { const { center, zoom, ...geo } = option.geo; option = { ...option, geo }; }
      // Start a force graph from where its nodes already are, so it does not jump on each tick.
      if (option.series?.[0]?.type === 'graph') option = { ...option, series: [keepLayout(have.inst, option.series[0])] };
      have.inst.setOption(option, { replaceMerge: ['series'] });
      have.inst.resize();
    } else {
      const inst = echarts.init(slot, null, { renderer: 'canvas' });
      inst.setOption(option);
      charts.set(id, { el: slot, inst });
      if (onChart[id]) onChart[id](inst);
    }
  }
  for (const [id, c] of charts) if (!seen.has(id)) { c.inst.dispose(); charts.delete(id); }
  pending = {};
}
function keepLayout(inst, series) {
  // Uses getModel(), which is ECharts internal API (checked on the pinned 6.1.0). Re-check after an upgrade.
  let data, model; try { model = inst.getModel().getSeriesByIndex(0); data = model?.getData(); } catch { return series; }
  if (!data) return series;
  // Keep the user's pan and zoom too.
  if (model.option.zoom != null) series = { ...series, zoom: model.option.zoom, center: model.option.center };
  const at = new Map();
  for (let i = 0; i < data.count(); i++) { const xy = data.getItemLayout(i); if (xy) at.set(data.getId(i), xy); }
  return { ...series, data: series.data.map((n) => { const xy = at.get(n.id); return xy ? { ...n, x: xy[0], y: xy[1] } : n; }) };
}
let mapState = 'loading';
const onChart = {};
window.addEventListener('resize', () => { for (const c of charts.values()) c.inst.resize(); });

const axisX = (extra = {}) => { const o = { axisLine: { lineStyle: { color: '#1d2925' } }, axisTick: { show: false }, axisLabel: { color: C.faint, fontSize: 11 }, splitLine: { show: false }, ...extra }; o.axisLabel = { hideOverlap: true, ...o.axisLabel }; return o; };
const axisY = (extra = {}) => ({ axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: C.faint, fontSize: 11 }, splitLine: { lineStyle: { color: C.grid } }, ...extra });
const dayFmt = (t) => fmtDate(t, { month: 'short', day: 'numeric' });

// ------------------------------------------------------------------ derived series
function healthSeries(ps) {
  // share of plants in a healthy range at each stored sample
  if (!ps.length) return [];
  const n = Math.min(...ps.map((p) => p.hist.length));
  const out = [];
  for (let i = 0; i < n; i++) {
    let ok = 0;
    for (const p of ps) { const h = p.hist[p.hist.length - n + i]; if (h[1] >= p.sp.thr) ok++; }
    out.push([ps[0].hist[ps[0].hist.length - n + i][0], Math.round((ok / ps.length) * 1000) / 10]);
  }
  return out;
}
function bandSeries(ps) {
  if (!ps.length) return { lo: [], mid: [], hi: [] };
  const n = Math.min(...ps.map((p) => p.hist.length));
  const lo = [], mid = [], hi = [];
  for (let i = 0; i < n; i++) {
    const vals = ps.map((p) => p.hist[p.hist.length - n + i][1]).sort((a, b) => a - b);
    const t = ps[0].hist[ps[0].hist.length - n + i][0];
    const q = (f) => vals[Math.min(vals.length - 1, Math.floor(f * vals.length))] * 100;
    lo.push([t, +q(0.1).toFixed(1)]); mid.push([t, +q(0.5).toFixed(1)]); hi.push([t, +(q(0.9) - q(0.1)).toFixed(1)]);
  }
  return { lo, mid, hi };
}
function dueByDay(ps, days = 7) {
  const out = Array.from({ length: days }, () => 0);
  for (const p of ps) {
    const d = status(p) === 'care' ? 0 : Math.floor(daysLeft(p) + (new Date(state.t).getHours() / 24));
    if (d < days) out[d]++;
  }
  return out;
}
const nextDays = (n) => Array.from({ length: n }, (_, i) => (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : fmtDate(state.t + i * DAY, { weekday: 'short' })));

// ------------------------------------------------------------------ shared pieces
function kpi(label, value, cls = '', small = '', spark = '') {
  return `<div class="kpi ${cls}"><dt>${label}</dt><dd>${value}${small ? `<small>${small}</small>` : ''}</dd>${spark}</div>`;
}
function mapOption(opts = {}) {
  const sites = SITES.map((s) => {
    const sp = plantsAt(s.id);
    const c = sp.filter((p) => status(p) === 'care').length;
    return { name: s.name, id: s.id, value: [s.lon, s.lat, sp.length, c], area: s.area, label: { position: LPOS[s.id] } };
  });
  const careS = sites.filter((s) => s.value[3] > 0);
  const okS = sites.filter((s) => s.value[3] === 0);
  const narrow = window.innerWidth < 600;
  const label = { show: true, position: 'right', distance: 10, formatter: (p) => `{n|${narrow ? p.data.area : p.name}}\n{s|${p.data.value[2]} plants${p.data.value[3] ? ` · ${p.data.value[3]} need care` : ''}}`, rich: { n: { color: C.ink, fontSize: 13, fontWeight: 600, fontFamily: FONT, lineHeight: 18 }, s: { color: C.muted, fontSize: 11.5, fontFamily: FONT } } };
  const size = (v) => 10 + Math.sqrt(v[2]) * 1.6;
  const series = [
    { type: 'effectScatter', coordinateSystem: 'geo', data: careS, symbolSize: (v) => size(v), rippleEffect: { scale: 3.2, brushType: 'stroke', period: 3 }, itemStyle: { color: C.amber, shadowBlur: 18, shadowColor: 'rgba(242,179,61,.6)' }, label, zlevel: 2 },
    { type: 'scatter', coordinateSystem: 'geo', data: okS, symbolSize: (v) => size(v), itemStyle: { color: C.leaf, shadowBlur: 16, shadowColor: 'rgba(79,224,138,.55)' }, label, zlevel: 2 },
    { type: 'scatter', coordinateSystem: 'geo', data: [{ name: DEPOT.name, value: [DEPOT.lon, DEPOT.lat] }], symbol: 'roundRect', symbolSize: 12, itemStyle: { color: C.ink }, label: { show: true, position: 'right', color: C.muted, fontSize: 12, formatter: '{b}' }, zlevel: 2 },
  ];
  if (opts.route) {
    const stops = route();
    const pts = [[DEPOT.lon, DEPOT.lat], ...stops.map((x) => [x.s.lon, x.s.lat]), [DEPOT.lon, DEPOT.lat]];
    series.push(
      { type: 'lines', coordinateSystem: 'geo', polyline: true, data: stops.length ? [{ coords: pts }] : [], lineStyle: { color: C.amber, width: 3, opacity: 0.85, curveness: 0 }, effect: { show: true, period: 5, trailLength: 0.35, symbol: 'circle', symbolSize: 7, color: '#fff3d6' }, zlevel: 1 },
      { type: 'scatter', coordinateSystem: 'geo', data: stops.map((x, i) => ({ name: String(i + 1), value: [x.s.lon, x.s.lat] })), symbolSize: 24, itemStyle: { color: '#1d1200', borderColor: C.amber, borderWidth: 2 }, label: { show: true, formatter: '{b}', color: C.amber, fontWeight: 700, fontSize: 12 }, zlevel: 3 },
    );
  }
  return base({
    tooltip: { show: false },
    geo: {
      map: 'sf', roam: true, silent: true, scaleLimit: { min: 1.2, max: 8 },
      center: [-122.405, 37.7695], zoom: window.innerWidth < 600 ? 1.9 : 2.3, aspectScale: 0.79,
      itemStyle: { areaColor: C.land, borderColor: '#1b2724', borderWidth: 0.8 },
      emphasis: { disabled: true },
      regions: [{ name: 'Golden Gate Park', itemStyle: { areaColor: '#0d1d14' } }, { name: 'Presidio', itemStyle: { areaColor: '#0d1d14' } }],
    },
    series,
  });
}
onChart.graph = (inst) => {
  inst.on('click', (e) => { if (e.dataType === 'node' && e.data?.id) selectNet(e.data.id); });
  // A click on empty space closes the panel.
  inst.getZr().on('click', (e) => { if (!e.target && state.devSel) { state.devSel = null; render(); } });
};
function selectNet(id) {
  state.devSel = id; render();
  if (window.innerWidth < 1180) document.querySelector('.net-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
onChart.map = onChart.rmap = (inst) => inst.on('click', (e) => { if (e.data && e.data.id) { state.site = e.data.id; state.floor = 1; state.plant = null; location.hash = 'building'; } });

function ring(pctVal, color, label) {
  return base({
    tooltip: { show: false },
    series: [{ type: 'gauge', startAngle: 90, endAngle: -270, radius: '92%', pointer: { show: false }, progress: { show: true, roundCap: true, width: 7, itemStyle: { color } },
      axisLine: { lineStyle: { width: 7, color: [[1, '#17211e']] } }, splitLine: { show: false }, axisTick: { show: false }, axisLabel: { show: false },
      detail: { offsetCenter: [0, 0], formatter: label || '{value}%', color: C.ink, fontSize: 15, fontWeight: 650, fontFamily: FONT }, data: [{ value: pctVal }] }],
  });
}
function spark(data, color = C.leaf, min) {
  return base({
    tooltip: { show: false }, grid: { left: 0, right: 0, top: 4, bottom: 0 },
    xAxis: { type: 'time', show: false }, yAxis: { type: 'value', show: false, min: min ?? 'dataMin', max: 'dataMax' },
    series: [{ type: 'line', data, showSymbol: false, smooth: 0.3, lineStyle: { color, width: 1.6 }, areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: color + '55' }, { offset: 1, color: color + '00' }]) } }],
  });
}

// ------------------------------------------------------------------ portfolio
function viewPortfolio() {
  const ps = state.data.plants;
  const care = ps.filter((p) => status(p) === 'care').length;
  const healthy = ps.length - care;
  const stops = route();
  const hs = healthSeries(ps);
  const due = SITES.map((s) => dueByDay(plantsAt(s.id)));
  const siteCards = SITES.map((s) => {
    const sp = plantsAt(s.id);
    const c = sp.filter((p) => status(p) === 'care').length;
    const h = sp.length ? Math.round(((sp.length - c) / sp.length) * 100) : 100;
    const avg = [];
    const n = sp.length ? Math.min(...sp.map((p) => p.hist.length)) : 0;
    for (let i = Math.max(0, n - 56); i < n; i++) avg.push([sp[0].hist[sp[0].hist.length - n + i][0], +(sp.reduce((a, p) => a + p.hist[p.hist.length - n + i][1], 0) / sp.length * 100).toFixed(1)]);
    const next = Math.min(...sp.map(daysLeft));
    const nextL = c ? `<span class="pill care">${c} need care today</span>` : next < 1 ? '<span class="pill soon">Due tomorrow</span>' : `<span class="pill ok">Next in ${Math.floor(next) + 1} days</span>`;
    return `<button class="site-card" data-site="${s.id}">
      ${ec(`ring-${s.id}`, ring(h, c ? C.amber : C.leaf), 'ec-ring')}
      <span class="sc-t"><b>${s.name}</b><span>${s.area} · ${s.floors} floor${s.floors > 1 ? 's' : ''} · ${sp.length} plants</span>${nextL}</span>
      ${ec(`sp-${s.id}`, spark(avg, c ? C.amber : C.leaf), 'ec-spark')}
    </button>`;
  }).join('');
  const heat = [];
  const t0 = new Date(state.t - (HISTORY_DAYS - 1) * DAY); t0.setHours(0, 0, 0, 0);
  const days = Array.from({ length: HISTORY_DAYS }, (_, i) => t0.getTime() + i * DAY);
  SITES.forEach((s, y) => days.forEach((d, x) => {
    const n = state.care.filter((c) => c.siteId === s.id && c.t >= d && c.t < d + DAY).length;
    heat.push([x, y, n || '-']);
  }));
  return `
  <dl class="kpis">
    ${kpi('Plants monitored', ps.length, '', `across ${SITES.length} sites`)}
    ${kpi('Healthy right now', pct(healthy / ps.length), 'good', '', ec('k-health', spark(hs, C.leaf), 'ec-kspark'))}
    ${kpi('Need care today', care, care ? 'warn' : 'good', `of ${ps.length} plants`)}
    ${kpi('Sites to visit today', stops.length, '', `of ${SITES.length}`)}
  </dl>
  <div class="grid-2">
    <section class="card map-card">
      <div class="card-h"><h2>Your buildings</h2><span class="sub">Tap a building to open it</span>
        <div class="right legend-row"><span><i style="background:${C.leaf}"></i>All healthy</span><span><i style="background:${C.amber}"></i>Plants need care</span></div></div>
      ${ec('map', mapOption(), 'ec-map')}
    </section>
    <section class="card">
      <div class="card-h"><h2>Sites</h2><span class="sub">Health now and soil over the last two weeks</span></div>
      <div class="site-list">${siteCards}</div>
    </section>
  </div>
  <div class="grid-even">
    <section class="card">
      <div class="card-h"><h2>Plants in a healthy range</h2><span class="sub">Whole portfolio, last 30 days</span></div>
      ${ec('trend', base({
        grid: { left: 44, right: 18, top: 30, bottom: 30 },
        xAxis: axisX({ type: 'time', axisLabel: { color: C.faint, fontSize: 11, formatter: (v) => dayFmt(v) }, splitNumber: 5 }),
        yAxis: axisY({ type: 'value', min: (v) => Math.max(0, Math.floor(v.min / 10) * 10 - 10), max: 100, axisLabel: { color: C.faint, formatter: '{value}%' } }),
        tooltip: { ...base({}).tooltip, valueFormatter: (v) => `${v}%` },
        series: [{ name: 'Healthy', type: 'line', data: hs, showSymbol: false, smooth: 0.25, lineStyle: { color: C.leaf, width: 2.4 },
          areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: 'rgba(79,224,138,.35)' }, { offset: 1, color: 'rgba(79,224,138,0)' }]) },
          markLine: { silent: true, symbol: 'none', lineStyle: { color: C.blue, type: 'dashed', opacity: 0.7 }, label: { color: C.blue, formatter: 'Buddie IQ routes start', position: 'end', fontSize: 11 }, data: [{ xAxis: START - 5 * DAY }] } }],
      }), 'ec-mid')}
    </section>
    <section class="card">
      <div class="card-h"><h2>Coming due</h2><span class="sub">Plants that will need water, next 7 days</span></div>
      ${ec('due', base({
        grid: { left: 36, right: 14, top: 34, bottom: 30 },
        legend: { top: 4, left: 10, itemWidth: 10, itemHeight: 10, icon: 'circle', textStyle: { color: C.muted, fontSize: 11 } },
        xAxis: axisX({ type: 'category', data: nextDays(7) }),
        yAxis: axisY({ type: 'value', minInterval: 1 }),
        series: SITES.map((s, i) => ({ name: s.area, type: 'bar', stack: 'd', data: due[i], barWidth: '52%', itemStyle: { color: ['#4fe08a', '#7cc4ff', '#c9f7dc', '#2f8a58', '#4f7fb0', '#9fb8ad'][i], borderRadius: 2 } })),
      }), 'ec-mid')}
    </section>
  </div>
  <section class="card">
    <div class="card-h"><h2>Care activity</h2><span class="sub">Plants watered per site per day. Weekly visits before, targeted routes after.</span></div>
    ${ec('heat', base({
      tooltip: { trigger: 'item', backgroundColor: '#101715', borderColor: '#24302c', textStyle: { color: C.ink, fontFamily: FONT }, formatter: (p) => `${SITES[p.value[1]].name}<br>${dayFmt(days[p.value[0]])}: <b>${p.value[2] === '-' ? 0 : p.value[2]}</b> watered` },
      grid: { left: 120, right: 16, top: 10, bottom: 62 },
      xAxis: axisX({ type: 'category', data: days.map(dayFmt), splitArea: { show: false }, axisLabel: { color: C.faint, fontSize: 10.5, interval: 4 } }),
      yAxis: axisY({ type: 'category', data: SITES.map((s) => s.area), splitLine: { show: false }, axisLabel: { color: C.muted, fontSize: 12 } }),
      visualMap: { min: 0, max: 20, show: true, orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 10, itemHeight: 120, text: ['More', 'Fewer'], textStyle: { color: C.faint, fontSize: 11 }, inRange: { color: ['#0f1a16', '#1e5a3a', '#4fe08a', '#d6ffe6'] }, calculable: false },
      series: [{ type: 'heatmap', data: heat, itemStyle: { borderColor: C.surface, borderWidth: 3, borderRadius: 4 }, emphasis: { itemStyle: { borderColor: C.ink, borderWidth: 1 } } }],
    }), 'ec-heat')}
  </section>`;
}

// ------------------------------------------------------------------ building
function isoStack(s) {
  const fl = state.data.floors.filter((f) => f.siteId === s.id);
  const gap = Math.min(86, 250 / Math.max(1, fl.length - 1));
  const layers = fl.map((f) => {
    const rooms = f.tpl.rooms.map((rm) => `<rect x="${rm.x}" y="${rm.y}" width="${rm.w}" height="${rm.h}" rx="0.6" class="iso-room"/>`).join('');
    const hubs = f.hubs.map((h) => `<circle cx="${h.x}" cy="${h.y}" r="${h.kind === 'Hub' ? 30 : 24}" class="iso-hub-r"/><rect x="${h.x - 1.3}" y="${h.y - 1.3}" width="2.6" height="2.6" rx="0.5" fill="#eef2ef"/>`).join('');
    const dots = plantsAt(s.id, f.n).map((p) => `<circle cx="${p.x}" cy="${p.y}" r="${status(p) === 'care' ? 2.1 : 1.5}" fill="${colorOf(status(p))}" class="iso-p ${status(p)}"/>`).join('');
    return `<button class="iso-floor${f.n === state.floor ? ' sel' : ''}" data-floor="${f.n}" style="--z:${(f.n - 1) * gap}px" aria-label="Floor ${f.n}">
      <svg viewBox="0 0 100 60" aria-hidden="true"><rect x="0.5" y="0.5" width="99" height="59" rx="1.5" class="iso-slab"/>${rooms}${hubs}${dots}</svg></button>`;
  }).join('');
  return `<div class="iso" style="--h:${(fl.length - 1) * gap}px"><div class="iso-stack">${layers}</div></div>`;
}
function plantChart(p) {
  const t0 = state.t - HISTORY_DAYS * DAY;
  const hist = p.hist.filter(([t]) => t >= t0).map(([t, v]) => [t, +(v * 100).toFixed(1)]);
  hist.push([state.t, +(p.m * 100).toFixed(1)]);
  const dl = daysLeft(p);
  const fc = status(p) === 'care' ? [] : [[state.t, +(p.m * 100).toFixed(1)], [state.t + Math.min(dl, 10) * DAY, +((p.m - p.dry * Math.min(dl, 10)) * 100).toFixed(1)]];
  const ev = state.care.filter((c) => c.plantId === p.id && c.t >= t0).map((c) => [c.t, 3]);
  return base({
    grid: { left: 36, right: 12, top: 16, bottom: 28 },
    xAxis: axisX({ type: 'time', min: t0, max: state.t + 7 * DAY, axisLabel: { color: C.faint, fontSize: 10.5, formatter: (v) => dayFmt(v) }, splitNumber: 4 }),
    yAxis: axisY({ type: 'value', min: 0, max: 100, interval: 25 }),
    tooltip: { ...base({}).tooltip, valueFormatter: (v) => `${v}%` },
    series: [
      { name: 'Moisture', type: 'line', data: hist, showSymbol: false, smooth: 0.15, lineStyle: { color: C.leaf, width: 2.2 },
        areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: 'rgba(79,224,138,.32)' }, { offset: 1, color: 'rgba(79,224,138,0)' }]) },
        markArea: { silent: true, itemStyle: { color: 'rgba(79,224,138,.05)' }, data: [[{ yAxis: (p.sp.thr + 0.1) * 100 }, { yAxis: 90 }]] },
        markLine: { silent: true, symbol: 'none', lineStyle: { color: C.amber, type: 'dashed' }, label: { color: C.amber, fontSize: 10.5, formatter: 'Water below', position: 'insideStartTop' }, data: [{ yAxis: p.sp.thr * 100 }] } },
      { name: 'Forecast', type: 'line', data: fc, showSymbol: false, lineStyle: { color: C.amber, width: 2, type: [4, 4] } },
      { name: 'Watered', type: 'scatter', data: ev, symbol: 'triangle', symbolSize: 9, itemStyle: { color: C.blue } },
    ],
  });
}
function depthGauges(p) {
  const vals = [p.m - 0.07, p.m, p.m + 0.06].map((v) => Math.round(Math.min(0.98, Math.max(0.02, v)) * 100));
  const names = ['Top', 'Middle', 'Roots'];
  return base({
    tooltip: { show: false },
    series: vals.map((v, i) => ({
      type: 'gauge', center: [`${17 + i * 33}%`, '52%'], radius: '78%', startAngle: 220, endAngle: -40, min: 0, max: 100, pointer: { show: false },
      progress: { show: true, roundCap: true, width: 8, itemStyle: { color: v / 100 < p.sp.thr ? C.amber : C.leaf } },
      axisLine: { roundCap: true, lineStyle: { width: 8, color: [[1, '#17211e']] } }, splitLine: { show: false }, axisTick: { show: false }, axisLabel: { show: false },
      title: { offsetCenter: [0, '62%'], color: C.muted, fontSize: 11.5, fontFamily: FONT },
      detail: { offsetCenter: [0, '2%'], formatter: '{value}%', color: C.ink, fontSize: 17, fontWeight: 650, fontFamily: FONT },
      data: [{ value: v, name: names[i] }],
    })),
  });
}
function plantPanel(p) {
  if (!p) return `<section class="card"><div class="empty"><b>Pick a plant</b>Tap any dot on the floor plan to see its soil.</div></section>`;
  const s = status(p);
  const dl = daysLeft(p);
  const dryOn = s === 'care' ? 'Now' : fmtDate(state.t + dl * DAY, { weekday: 'short', month: 'short', day: 'numeric' });
  const hub = state.data.devices.find((d) => d.id === p.hubId);
  return `<section class="card plant-card">
    <div class="panel-h"><p class="kind">${p.sp.name} · ${p.room}, floor ${p.floor}</p><h2>${p.id}</h2></div>
    <div class="big-read"><b>${pct(p.m)}</b><span>soil moisture</span>${pill(s)}</div>
    ${ec('plant', plantChart(p), 'ec-plant')}
    <div class="legend-row lg-pad"><span><i style="background:${C.leaf}"></i>Moisture</span><span><i style="background:${C.amber}"></i>Forecast and water line</span><span><i style="background:${C.blue}"></i>Watered</span></div>
    ${ec('depth', depthGauges(p), 'ec-depth')}
    <dl class="facts-l">
      <div><dt>Dry by</dt><dd>${dryOn}</dd></div>
      <div><dt>Soil temperature</dt><dd>${tempF(p)} °F</dd></div>
      <div><dt>Last watered</dt><dd>${ago(p.lastWater)}</dd></div>
      <div><dt>Probe</dt><dd>${p.weak ? '<span class="pill soon">Weak signal</span>' : '<span class="pill ok">Online</span>'}</dd></div>
      <div><dt>Read by</dt><dd>${hub.kind} ${hub.id}</dd></div>
      <div><dt>Battery</dt><dd>None needed</dd></div>
    </dl>
  </section>`;
}
function floorSvg(siteId, floor) {
  const fl = state.data.floors.find((f) => f.siteId === siteId && f.n === floor);
  const rooms = fl.tpl.rooms.map((rm) => {
    let desks = '';
    if (rm.desks) for (let dx = rm.x + 5; dx < rm.x + rm.w - 8; dx += 9) for (let dy = rm.y + 7; dy < rm.y + rm.h - 6; dy += 8) desks += `<rect class="desk" x="${dx}" y="${dy}" width="6.5" height="3" rx="0.4"/>`;
    return `<rect class="room" x="${rm.x}" y="${rm.y}" width="${rm.w}" height="${rm.h}" rx="0.6"/>${desks}<text class="room-l" x="${rm.x + 1.6}" y="${rm.y + 3.4}">${rm.n}</text>`;
  }).join('');
  const hubs = fl.hubs.map((h) => `<circle class="hub-r" cx="${h.x}" cy="${h.y}" r="${h.kind === 'Hub' ? 30 : 24}"/><circle class="hub-w" cx="${h.x}" cy="${h.y}" r="4"/><rect class="hubm" x="${h.x - 1.1}" y="${h.y - 1.5}" width="2.2" height="3" rx="0.6"><title>${h.kind} ${h.id}</title></rect>`).join('');
  const ps = plantsAt(siteId, floor).map((p) => {
    const s = status(p);
    const sel = state.plant === p.id ? ' sel' : '';
    return `<g class="p ${s}${sel}" data-plant="${p.id}" tabindex="0" role="button" aria-label="${p.sp.name} in ${p.room}, ${pct(p.m)} moisture">
      ${s === 'care' ? `<circle class="pulse" cx="${p.x}" cy="${p.y}" r="1.5"/>` : ''}
      <circle class="halo" cx="${p.x}" cy="${p.y}" r="2.6" fill="${colorOf(s)}"/>
      <circle class="dot" cx="${p.x}" cy="${p.y}" r="1.4" fill="${colorOf(s)}"/>
      <circle class="ring" cx="${p.x}" cy="${p.y}" r="2.5" fill="none"/></g>`;
  }).join('');
  return `<svg class="plan" viewBox="0 0 100 60" role="img" aria-label="Floor plan of floor ${floor}"><rect class="wall" x="1" y="1" width="98" height="58" rx="0.8"/>${rooms}${hubs}${ps}</svg>`;
}
function viewBuilding() {
  const s = siteOf(state.site);
  if (state.floor > s.floors) state.floor = 1;
  const ps = plantsAt(s.id);
  const care = ps.filter((p) => status(p) === 'care').length;
  const opts = SITES.map((x) => `<option value="${x.id}"${x.id === s.id ? ' selected' : ''}>${x.name}</option>`).join('');
  const floorsN = Array.from({ length: s.floors }, (_, i) => i + 1);
  const by = (st) => floorsN.map((n) => plantsAt(s.id, n).filter((p) => status(p) === st).length);
  const p = state.data.plants.find((x) => x.id === state.plant && x.siteId === s.id);
  const floorBtns = floorsN.slice().reverse().map((n) => {
    const fp = plantsAt(s.id, n); const c = fp.filter((x) => status(x) === 'care').length;
    return `<button class="fl-btn" data-floor="${n}" aria-pressed="${n === state.floor}"><b>Floor ${n}</b><span>${fp.length} plants${c ? ` · <em>${c} need care</em>` : ' · all healthy'}</span></button>`;
  }).join('');
  const hs = healthSeries(ps);
  return `
  <div class="route-sum"><select class="sel" id="site-sel" aria-label="Site">${opts}</select><span class="muted">${s.area} · ${s.floors} floor${s.floors > 1 ? 's' : ''} · ${ps.length} plants</span></div>
  <section class="card bld-hero">
    <div class="bld-3d">${isoStack(s)}</div>
    <div class="bld-side">
      <div class="bld-kpis"><div><dt>Plants</dt><dd>${ps.length}</dd></div><div class="${care ? 'warn' : 'good'}"><dt>Need care</dt><dd>${care}</dd></div><div><dt>Average moisture</dt><dd>${pct(ps.reduce((a, x) => a + x.m, 0) / ps.length)}</dd></div></div>
      <div class="fl-list">${floorBtns}</div>
      ${ec('bfloors', base({
        grid: { left: 58, right: 12, top: 8, bottom: 6, containLabel: false },
        tooltip: { ...base({}).tooltip, axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(255,255,255,.03)' } } },
        xAxis: { type: 'value', show: false },
        yAxis: axisY({ type: 'category', data: floorsN.map((n) => `Floor ${n}`), splitLine: { show: false }, axisLabel: { color: C.muted, fontSize: 11.5 } }),
        series: [['Healthy', 'ok', C.leaf], ['Within 24 h', 'soon', C.blue], ['Needs water', 'care', C.amber]].map(([n, st, col]) => ({ name: n, type: 'bar', stack: 'f', data: by(st), barWidth: 12, itemStyle: { color: col, borderRadius: 2 } })),
      }), 'ec-bfloors')}
    </div>
  </section>
  <div class="grid-plan">
    <section class="card">
      <div class="card-h"><h2>Floor ${state.floor}</h2><span class="sub">${s.name}</span>
        <div class="right legend-row"><span><i style="background:${C.leaf}"></i>Healthy</span><span><i style="background:${C.blue}"></i>Within 24 h</span><span><i style="background:${C.amber}"></i>Needs water</span><span><i style="background:#eef2ef;border-radius:2px"></i>Hub</span></div></div>
      ${floorSvg(s.id, state.floor)}
      <div class="card-h sub-h"><h2>This building, last 30 days</h2><span class="sub">Share of plants in a healthy range</span></div>
      ${ec('bhealth', base({
        grid: { left: 44, right: 16, top: 12, bottom: 28 },
        xAxis: axisX({ type: 'time', axisLabel: { color: C.faint, fontSize: 11, formatter: (v) => dayFmt(v) }, splitNumber: 5 }),
        yAxis: axisY({ type: 'value', max: 100, min: (v) => Math.max(0, Math.floor(v.min / 10) * 10 - 10), axisLabel: { color: C.faint, formatter: '{value}%' } }),
        tooltip: { ...base({}).tooltip, valueFormatter: (v) => `${v}%` },
        series: [{ name: 'Healthy', type: 'line', data: hs, showSymbol: false, step: false, smooth: 0.2, lineStyle: { color: C.leaf, width: 2 }, areaStyle: { color: 'rgba(79,224,138,.12)' } }],
      }), 'ec-small')}
    </section>
    ${plantPanel(p)}
  </div>`;
}

// ------------------------------------------------------------------ route
function viewRoute() {
  const stops = route();
  const plantsTotal = state.data.plants.length;
  const toTouch = stops.reduce((a, x) => a + x.care.length + x.soon.length, 0);
  const visited = new Set(stops.map((x) => x.s.id));
  const skipped = SITES.filter((s) => !visited.has(s.id));
  // the same week on a fixed schedule: every plant at the sites due that weekday gets checked
  const sched = Array.from({ length: 7 }, (_, i) => { const wd = new Date(state.t + i * DAY).getDay(); return SITES.filter((s) => s.visitDay === wd).reduce((a, s) => a + plantsAt(s.id).length, 0); });
  const flagged = dueByDay(state.data.plants);
  const mins = stops.reduce((a, st) => a + Math.max(10, (st.care.length + st.soon.length) * 4), 0);
  const list = stops.map((st, i) => `<li class="stop">
      <div class="stop-h"><span class="stop-n">${i + 1}</span><div><h3>${st.s.name}</h3><span class="sub">${st.s.area}</span></div>
        <div class="right"><b>${st.care.length}</b> need water${st.soon.length ? `, ${st.soon.length} due tomorrow` : ''}<br>about ${Math.max(10, (st.care.length + st.soon.length) * 4)} min on site</div></div>
      <ul>${[...st.care, ...st.soon].sort((a, b) => a.floor - b.floor).map((p) => `<li><span class="mini-bar"><i style="width:${Math.round(p.m * 100)}%;background:${colorOf(status(p))}"></i></span><b>${p.sp.name}</b><span class="where">Floor ${p.floor}, ${p.room}</span><span class="act ${status(p)}">${status(p) === 'care' ? `Water now · ${pct(p.m)}` : `While here · ${pct(p.m)}`}</span></li>`).join('')}</ul></li>`).join('');
  return `
  <dl class="kpis">
    ${kpi('Stops today', stops.length, '', `of ${SITES.length} sites`)}
    ${kpi('Plants to touch', toTouch, toTouch ? 'warn' : 'good', `of ${plantsTotal}`)}
    ${kpi('Plants you can skip', plantsTotal - toTouch, 'good')}
    ${kpi('Time on site', `${mins}`, '', 'min, estimated')}
  </dl>
  <div class="grid-2">
    <section class="card map-card">
      <div class="card-h"><h2>Today's route</h2><span class="sub">From the depot, nearest stop first</span>
        <div class="right"><button class="btn leaf" id="complete" ${stops.length ? '' : 'disabled'}>Mark route complete</button></div></div>
      ${ec('rmap', mapOption({ route: true }), 'ec-map')}
    </section>
    <section class="card">
      <div class="card-h"><h2>This week</h2><span class="sub">Plants checked on a weekly schedule, against plants that actually need care</span></div>
      ${ec('week', base({
        grid: { left: 40, right: 14, top: 40, bottom: 30 },
        legend: { top: 6, left: 12, itemWidth: 10, itemHeight: 10, icon: 'circle', textStyle: { color: C.muted, fontSize: 11.5 } },
        tooltip: { ...base({}).tooltip, axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(255,255,255,.03)' } } },
        xAxis: axisX({ type: 'category', data: nextDays(7) }),
        yAxis: axisY({ type: 'value', minInterval: 1 }),
        series: [
          { name: 'Weekly schedule', type: 'bar', data: sched, barGap: '20%', barWidth: '30%', itemStyle: { color: '#2a3632', borderRadius: [3, 3, 0, 0] } },
          { name: 'Buddie IQ', type: 'bar', data: flagged, barWidth: '30%', itemStyle: { color: C.leaf, borderRadius: [3, 3, 0, 0] }, label: { show: true, position: 'top', color: C.leaf, fontSize: 11, fontWeight: 600 } },
        ],
      }), 'ec-week')}
      <p class="card-note">Simulated: on a fixed schedule a technician checks every plant at the sites due that day. Buddie IQ sends them only to the plants the probes flag.</p>
    </section>
  </div>
  ${stops.length ? `<ol class="stops">${list}</ol>` : `<section class="card"><div class="empty"><b>No visits needed today</b>Every plant in every building has enough water. Press play to let time pass.</div></section>`}
  ${skipped.length ? `<section class="card skipped"><div class="card-h"><h2>No visit needed</h2><span class="sub">On a fixed weekly schedule, someone would still check these</span></div><div class="card-b">${skipped.map((s) => `<span class="pill ok" style="margin:0 6px 6px 0">${s.name}</span>`).join('')}</div></section>` : ''}`;
}

// ------------------------------------------------------------------ reports
const R = { ink: '#0e1513', muted: '#5b6862', grid: '#e3e8e4', leaf: '#1f9d57', leaf2: '#7fd8a4', amber: '#d4921a', blue: '#3b8fd6' };
const rbase = (o) => base({ textStyle: { fontFamily: FONT, color: R.muted }, tooltip: { trigger: 'axis', backgroundColor: '#fff', borderColor: '#dfe4e0', textStyle: { color: R.ink, fontFamily: FONT } }, ...o });
const raxX = (e = {}) => ({ axisLine: { lineStyle: { color: '#cfd6d1' } }, axisTick: { show: false }, axisLabel: { color: R.muted, fontSize: 11 }, ...e });
const raxY = (e = {}) => ({ axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: R.muted, fontSize: 11 }, splitLine: { lineStyle: { color: R.grid } }, ...e });
function viewReports() {
  const s = siteOf(state.reportSite);
  const ps = plantsAt(s.id);
  const t0 = state.t - HISTORY_DAYS * DAY;
  let inRange = 0, samples = 0;
  for (const p of ps) for (const [t, v] of p.hist) if (t >= t0) { samples++; if (v >= p.sp.thr) inRange++; }
  const ev = state.care.filter((c) => c.siteId === s.id && c.t >= t0).sort((a, b) => b.t - a.t);
  const visitDays = new Set(ev.map((c) => new Date(c.t).toDateString())).size;
  const readings = ps.length * 3 * 96 * HISTORY_DAYS;
  const opts = SITES.map((x) => `<option value="${x.id}"${x.id === s.id ? ' selected' : ''}>${x.name}</option>`).join('');
  const rows = ev.slice(0, 8).map((c) => {
    const p = state.data.plants.find((x) => x.id === c.plantId);
    return `<tr><td>${dayFmt(c.t)}</td><td>${p.sp.name}</td><td>Floor ${p.floor}, ${p.room}</td><td>${c.who}</td></tr>`;
  }).join('');
  const band = bandSeries(ps);
  const thrAvg = ps.reduce((a, p) => a + p.sp.thr, 0) / ps.length * 100;
  const d0 = new Date(state.t - (HISTORY_DAYS - 1) * DAY); d0.setHours(0, 0, 0, 0);
  const days = Array.from({ length: HISTORY_DAYS }, (_, i) => d0.getTime() + i * DAY);
  const per = (who) => days.map((d) => ev.filter((c) => c.who === who && c.t >= d && c.t < d + DAY).length);
  const cnt = { ok: 0, soon: 0, care: 0 }; ps.forEach((p) => cnt[status(p)]++);
  const floorsN = Array.from({ length: s.floors }, (_, i) => i + 1);
  const floorHealth = floorsN.map((n) => { let a = 0, b = 0; for (const p of plantsAt(s.id, n)) for (const [t, v] of p.hist) if (t >= t0) { b++; if (v >= p.sp.thr) a++; } return b ? Math.round((a / b) * 100) : 0; });
  const worst = [...ps].sort((a, b) => a.m - b.m).slice(0, 4);
  return `<div class="report">
  <div class="rep-head"><select class="sel" id="rep-sel" aria-label="Client site">${opts}</select><button class="btn" id="print">Print or save as PDF</button><span class="muted">Proof of care for the last 30 days</span></div>
  <article class="rep-doc">
    <header class="rep-top">
      <div><div class="brand-r"><svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true"><path d="M16 29V15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M16 18c-6 0-9-4-9-10 6 0 9 4 9 10z" fill="currentColor"/></svg>Monitored plant care report</div>
      <h2>${s.name}</h2>
      <p class="meta">${s.area} · ${dayFmt(t0)} to ${fmtDate(state.t, { month: 'short', day: 'numeric', year: 'numeric' })} · ${ps.length} plants on ${s.floors} floor${s.floors > 1 ? 's' : ''}</p></div>
      <div class="rep-score">${ec('r-score', rbase({ tooltip: { show: false }, series: [{ type: 'gauge', startAngle: 220, endAngle: -40, radius: '96%', pointer: { show: false }, progress: { show: true, roundCap: true, width: 12, itemStyle: { color: R.leaf } }, axisLine: { roundCap: true, lineStyle: { width: 12, color: [[1, '#e3e8e4']] } }, splitLine: { show: false }, axisTick: { show: false }, axisLabel: { show: false }, title: { offsetCenter: [0, '58%'], color: R.muted, fontSize: 11.5, fontFamily: FONT }, detail: { offsetCenter: [0, '0%'], formatter: '{value}%', color: R.ink, fontSize: 26, fontWeight: 700, fontFamily: FONT }, data: [{ value: samples ? Math.round((inRange / samples) * 100) : 0, name: 'Time healthy' }] }] }), 'ec-score')}</div>
    </header>
    <dl class="rep-kpis">
      <div><dt>Plants watered</dt><dd>${ev.length}</dd></div>
      <div><dt>Days with care on site</dt><dd>${visitDays}</dd></div>
      <div><dt>Plants needing care now</dt><dd>${cnt.care}</dd></div>
      <div><dt>Soil readings taken</dt><dd>${readings.toLocaleString('en-US')}</dd></div>
    </dl>
    <h3>Soil moisture across the building</h3>
    <p class="rep-sub">The middle line is the typical plant. The shaded band holds 8 in 10 plants. Below the dashed line a plant needs water.</p>
    ${ec('r-band', rbase({
      grid: { left: 40, right: 14, top: 14, bottom: 28 },
      xAxis: raxX({ type: 'time', axisLabel: { color: R.muted, fontSize: 11, formatter: (v) => dayFmt(v) }, splitNumber: 6 }),
      yAxis: raxY({ type: 'value', min: 0, max: 100, interval: 25, axisLabel: { color: R.muted, formatter: '{value}%' } }),
      tooltip: { show: false },
      series: [
        { type: 'line', data: band.lo, stack: 'b', symbol: 'none', lineStyle: { opacity: 0 }, areaStyle: { opacity: 0 } },
        { type: 'line', data: band.hi, stack: 'b', symbol: 'none', lineStyle: { opacity: 0 }, areaStyle: { color: 'rgba(31,157,87,.16)' } },
        { type: 'line', data: band.mid, symbol: 'none', smooth: 0.2, lineStyle: { color: R.leaf, width: 2.4 }, markLine: { silent: true, symbol: 'none', lineStyle: { color: R.amber, type: 'dashed' }, label: { show: false }, data: [{ yAxis: +thrAvg.toFixed(0) }] } },
      ],
    }), 'ec-rband')}
    <div class="rep-two">
      <div><h3>Care by day</h3>
      ${ec('r-care', rbase({
        grid: { left: 30, right: 8, top: 34, bottom: 26 },
        legend: { top: 0, left: 0, itemWidth: 10, itemHeight: 10, icon: 'circle', textStyle: { color: R.muted, fontSize: 11 } },
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#fff', borderColor: '#dfe4e0', textStyle: { color: R.ink, fontFamily: FONT } },
        xAxis: raxX({ type: 'category', data: days.map(dayFmt), axisLabel: { color: R.muted, fontSize: 10.5, interval: 6 } }),
        yAxis: raxY({ type: 'value', minInterval: 1 }),
        series: [{ name: 'Scheduled visit', type: 'bar', stack: 'c', data: per('Scheduled visit'), itemStyle: { color: '#b9c3bd' } }, { name: 'Buddie IQ route', type: 'bar', stack: 'c', data: per('Buddie IQ route'), itemStyle: { color: R.leaf, borderRadius: [2, 2, 0, 0] } }],
      }), 'ec-rsmall')}</div>
      <div><h3>Plants right now</h3>
      ${ec('r-donut', rbase({
        tooltip: { trigger: 'item', backgroundColor: '#fff', borderColor: '#dfe4e0', textStyle: { color: R.ink, fontFamily: FONT } },
        legend: { orient: 'vertical', right: 0, top: 'middle', itemWidth: 10, itemHeight: 10, icon: 'circle', textStyle: { color: R.ink, fontSize: 12 }, formatter: (n) => `${n}  ${({ Healthy: cnt.ok, 'Water within 24 h': cnt.soon, 'Needs water': cnt.care })[n]}` },
        series: [{ type: 'pie', radius: ['55%', '82%'], center: ['32%', '50%'], padAngle: 2, itemStyle: { borderRadius: 4 }, label: { show: true, position: 'center', formatter: () => `${ps.length}\nplants`, color: R.ink, fontSize: 18, fontWeight: 700, lineHeight: 22 }, labelLine: { show: false },
          data: [{ name: 'Healthy', value: cnt.ok, itemStyle: { color: R.leaf } }, { name: 'Water within 24 h', value: cnt.soon, itemStyle: { color: R.blue } }, { name: 'Needs water', value: cnt.care, itemStyle: { color: R.amber } }] }],
      }), 'ec-rsmall')}</div>
    </div>
    ${s.floors > 1 ? `<h3>Time healthy, by floor</h3>${ec('r-floors', rbase({
      grid: { left: 60, right: 40, top: 6, bottom: 6 },
      tooltip: { show: false },
      xAxis: { type: 'value', max: 100, show: false },
      yAxis: raxY({ type: 'category', data: floorsN.map((n) => `Floor ${n}`), splitLine: { show: false }, axisLabel: { color: R.ink, fontSize: 12 } }),
      series: [{ type: 'bar', data: floorHealth, barWidth: 14, showBackground: true, backgroundStyle: { color: '#e9ede9', borderRadius: 7 }, itemStyle: { color: R.leaf, borderRadius: 7 }, label: { show: true, position: 'right', color: R.ink, fontWeight: 600, formatter: '{c}%' } }],
    }), 'ec-rfloors')}` : ''}
    <div class="rep-two">
      <div><h3>Latest care</h3>${rows ? `<table class="tbl"><thead><tr><th>Date</th><th>Plant</th><th>Where</th><th>Source</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>No care was needed in this period.</p>'}</div>
      <div><h3>To watch next</h3><ul class="watch">${worst.map((p) => `<li><span><b>${p.sp.name}</b><br>Floor ${p.floor}, ${p.room}</span><span class="wbar"><i style="width:${Math.round(p.m * 100)}%;background:${p.m < p.sp.thr ? R.amber : R.leaf}"></i></span><span class="wv">${pct(p.m)}<br><small>${status(p) === 'care' ? 'Water now' : `Dry by ${dayFmt(state.t + daysLeft(p) * DAY)}`}</small></span></li>`).join('')}</ul></div>
    </div>
    <p class="foot-n">Every plant in this building carries a battery-free Buddie IQ probe read by plug-in hubs on each floor. Demo report: all figures are simulated.</p>
  </article></div>`;
}

// ------------------------------------------------------------------ devices
function netPanel(id) {
  const D = state.data;
  const site = SITES.find((x) => x.id === id);
  const dev = D.devices.find((x) => x.id === id);
  const plant = D.plants.find((x) => x.id === id);
  if (!site && !dev && !plant) return '';
  const head = (kind, title, sub) => `<div class="card-h net-h"><div><p class="kind">${kind}</p><h2>${title}</h2><span class="sub">${sub}</span></div><button type="button" class="btn sm" data-net-close>Close</button></div>`;
  const facts = (rows) => `<dl class="facts-l">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const counts = (ps) => { const c = { ok: 0, soon: 0, care: 0 }; ps.forEach((x) => c[status(x)]++); return c; };
  const list = (ps, title) => !ps.length ? '' : `<p class="net-sub">${title}</p><ul class="net-plants">${ps.slice().sort((a, b) => a.m - b.m).slice(0, 8).map((x) => `<li data-net="${x.id}" tabindex="0" role="button"><span class="net-dot ${status(x)}"></span><span><b>${esc(x.sp.name)}</b><br><span class="muted">${esc(x.room)}, floor ${x.floor}</span></span><span class="r">${pct(x.m)}</span></li>`).join('')}</ul>`;
  if (site) {
    const ps = plantsAt(site.id), c = counts(ps), devs = D.devices.filter((x) => x.siteId === site.id);
    return head('Building', site.name, `${esc(site.area)} · ${site.floors} floor${site.floors > 1 ? 's' : ''}`) + `<div class="card-b">
      ${facts([['Plants', ps.length], ['Need water now', c.care ? `<span class="pill care">${c.care}</span>` : '0'], ['Water within 24 h', c.soon], ['Healthy', c.ok], ['Hubs and extenders', devs.length], ['Devices online', `${devs.filter((x) => x.lastMin <= 30).length} of ${devs.length}`]])}
      ${list(ps, 'Driest plants first. Tap one to see it.')}
      <div class="net-acts"><button type="button" class="btn leaf" data-site="${site.id}">Open this building</button></div></div>`;
  }
  if (dev) {
    const ps = D.plants.filter((x) => x.hubId === dev.id), c = counts(ps), st = siteOf(dev.siteId);
    return head(dev.kind === 'Hub' ? 'Hub' : 'Extender', dev.id, `${esc(st.name)}, floor ${dev.floor}`) + `<div class="card-b">
      <p class="muted">${dev.kind === 'Hub' ? 'Plugs into a wall outlet and sends this floor\'s readings to Buddie IQ.' : 'Plugs into a wall outlet and reaches plants too far from the hub.'}</p>
      ${facts([['Status', dev.lastMin > 30 ? '<span class="pill care">Offline</span>' : '<span class="pill ok">Online</span>'], ['Last heard', `${dev.lastMin} min ago`], ['Connects by', dev.conn], ['Plants it reads', ps.length], ['Need water now', c.care], ['Battery', 'None, plugged in']])}
      ${list(ps, 'Plants this device reads, driest first.')}
      <div class="net-acts"><button type="button" class="btn" data-net="${dev.siteId}">See the building</button></div></div>`;
  }
  const s = status(plant), hub = D.devices.find((x) => x.id === plant.hubId), st = siteOf(plant.siteId);
  const dryOn = s === 'care' ? 'Now' : fmtDate(state.t + daysLeft(plant) * DAY, { weekday: 'short', month: 'short', day: 'numeric' });
  return head('Plant', plant.sp.name, `${esc(st.name)} · ${esc(plant.room)}, floor ${plant.floor}`) + `<div class="card-b">
    <div class="big-read"><b>${pct(plant.m)}</b><span>soil moisture</span>${pill(s)}</div>
    ${facts([['Needs water', dryOn], ['Last watered', ago(plant.lastWater)], ['Soil temperature', `${tempF(plant)} °F`], ['Read by', hub ? `<a href="#devices" data-net="${hub.id}">${hub.kind} ${hub.id}</a>` : 'Unknown'], ['Probe', plant.weak ? '<span class="pill soon">Weak signal</span>' : '<span class="pill ok">Online</span>'], ['Battery', 'None needed']])}
    <div class="net-acts"><button type="button" class="btn leaf" data-net-open="${plant.id}">Show on the floor plan</button></div></div>`;
}

function viewDevices() {
  const probes = state.data.plants.length;
  const weak = state.data.plants.filter((p) => p.weak).length;
  const nodes = [], links = [];
  for (const s of SITES) nodes.push({ id: s.id, name: s.name, symbolSize: 26, category: 0, itemStyle: { color: C.ink }, label: { show: true } });
  for (const d of state.data.devices) { nodes.push({ id: d.id, name: `${d.kind} ${d.id}`, symbolSize: d.kind === 'Hub' ? 14 : 11, category: d.kind === 'Hub' ? 1 : 2 }); links.push({ source: d.siteId, target: d.id }); }
  for (const p of state.data.plants) { const st = status(p); nodes.push({ id: p.id, name: `${p.sp.name} ${p.id}`, symbolSize: 4.5, category: st === 'care' ? 5 : st === 'soon' ? 4 : 3 }); links.push({ source: p.hubId, target: p.id }); }
  const selN = nodes.find((n) => n.id === state.devSel);
  if (selN) { selN.itemStyle = { ...(selN.itemStyle || {}), borderColor: '#fff', borderWidth: 3, shadowBlur: 12, shadowColor: C.leaf }; selN.symbolSize = Math.max(selN.symbolSize * 1.6, 12); }
  const cats = [{ name: 'Site', itemStyle: { color: C.ink } }, { name: 'Hub', itemStyle: { color: C.leaf } }, { name: 'Extender', itemStyle: { color: '#2f8a58' } }, { name: 'Probe, healthy', itemStyle: { color: '#3f8f63' } }, { name: 'Probe, within 24 h', itemStyle: { color: C.blue } }, { name: 'Probe, needs water', itemStyle: { color: C.amber } }];
  const conn = { Cellular: 0, Ethernet: 0, 'Wi-Fi': 0, 'Via hub': 0 }; state.data.devices.forEach((d) => conn[d.conn]++);
  const devCards = state.data.devices.map((d) => {
    const s = siteOf(d.siteId);
    const heard = state.data.plants.filter((p) => p.hubId === d.id).length;
    return `<li data-net="${d.id}" tabindex="0" role="button"><span class="dv-ic ${d.kind === 'Hub' ? 'hub' : 'ext'}"></span><span class="dv-t"><b>${d.id}</b><span>${s.area}, floor ${d.floor}</span></span><span class="dv-m">${heard} probes<br><span>${d.conn} · ${d.lastMin} min ago</span></span>${d.lastMin > 30 ? '<span class="pill care">Offline</span>' : '<span class="pill ok">Online</span>'}</li>`;
  }).join('');
  return `<dl class="kpis">
    ${kpi('Probes', probes, '', 'no batteries to change')}
    ${kpi('Hubs and extenders', state.data.devices.length, '', 'all plugged in')}
    ${kpi('Probes reporting', pct((probes - weak) / probes), 'good')}
    ${kpi('Battery swaps due', 0, 'good', 'ever')}
  </dl>
  <div class="grid-2">
    <section class="card">
      <div class="card-h"><h2>Your network</h2><span class="sub">Every building, hub, extender and plant. Drag or zoom, and tap any dot to see what it is.</span></div>
      ${ec('graph', base({
        tooltip: { trigger: 'item', backgroundColor: '#101715', borderColor: '#24302c', textStyle: { color: C.ink, fontFamily: FONT }, formatter: (p) => p.dataType === 'node' ? p.data.name : '' },
        legend: { bottom: 6, left: 'center', itemWidth: 9, itemHeight: 9, icon: 'circle', textStyle: { color: C.muted, fontSize: 11 }, data: cats.map((c) => c.name) },
        series: [{ type: 'graph', layout: 'force', roam: true, draggable: true, data: nodes, links, categories: cats,
          force: { repulsion: [10, 70], edgeLength: [5, 26], gravity: 0.35, friction: 0.2, layoutAnimation: true }, zoom: 0.9, top: 10, bottom: 40,
          label: { position: 'right', color: C.ink, fontSize: 11.5, fontFamily: FONT, formatter: (p) => p.data.category === 0 ? siteOf(p.data.id).area : '' },
          lineStyle: { color: '#24443a', width: 0.8, opacity: 0.8 }, emphasis: { focus: 'adjacency', lineStyle: { width: 1.6, color: C.leaf } } }],
      }), 'ec-graph')}
    </section>
    ${state.devSel && netPanel(state.devSel) ? `<section class="card net-panel">${netPanel(state.devSel)}</section>` : `<section class="card">
      <div class="card-h"><h2>How hubs connect</h2><span class="sub">Tap a hub to see its plants.</span></div>
      ${ec('conn', base({
        tooltip: { trigger: 'item', backgroundColor: '#101715', borderColor: '#24302c', textStyle: { color: C.ink, fontFamily: FONT } },
        legend: { bottom: 4, left: 'center', itemWidth: 9, itemHeight: 9, icon: 'circle', textStyle: { color: C.muted, fontSize: 11.5 } },
        series: [{ type: 'pie', radius: ['50%', '74%'], center: ['50%', '44%'], padAngle: 2, itemStyle: { borderRadius: 4 }, label: { show: true, position: 'center', formatter: () => `${state.data.devices.length}\nplugged in`, color: C.ink, fontSize: 17, fontWeight: 650, lineHeight: 22 },
          data: Object.entries(conn).map(([k, v], i) => ({ name: k, value: v, itemStyle: { color: [C.amber, C.leaf, C.blue, '#2f8a58'][i] } })) }],
      }), 'ec-conn')}
      <ul class="dev-list">${devCards}</ul>
    </section>`}
  </div>`;
}

// ------------------------------------------------------------------ live system
// These views read the running Buddie IQ backend through its public, read-only demo feed.
// The fleet behind it is simulated hubs on our server, sending readings every few seconds.
const LIVE_VIEWS = new Set(['hubs', 'alerts', 'updates', 'plants']);
const live = { data: null, err: null, loading: false, timer: null, site: null, plant: null, hist: {}, histErr: null };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const since = (t) => {
  if (!t) return 'Never';
  const s = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 1000));
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
};
const upFor = (sec) => (sec == null ? '' : sec < 3600 ? `${Math.round(sec / 60)} min` : sec < 86400 ? `${Math.round(sec / 3600)} h` : `${Math.round(sec / 86400)} d`);
const STALE_MIN = 30;
function liveStatus(p) {
  if (p.last_moisture == null) return 'none';
  if (p.last_moisture < p.dry_below) return 'care';
  if (p.last_moisture < p.dry_below + 8) return 'soon';
  return 'ok';
}
const livePill = (s) => s === 'none' ? '<span class="pill">No reading yet</span>' : pill(s);
const siteName = (id) => live.data?.sites.find((s) => s.id === id)?.name || id;
function signal(rssi) {
  if (rssi == null) return '<span class="sig" aria-label="Signal unknown"></span>';
  const bars = rssi > -55 ? 4 : rssi > -65 ? 3 : rssi > -75 ? 2 : 1;
  return `<span class="sig" title="${rssi} dBm" aria-label="Wi-Fi signal ${bars} of 4">${[1, 2, 3, 4].map((i) => `<i class="${i <= bars ? 'on' : ''}"></i>`).join('')}</span>`;
}
function liveAlerts(d = live.data) {
  if (!d) return { dry: [], quiet: [], hubs: [] };
  const cut = Date.now() - STALE_MIN * 60 * 1000;
  return {
    dry: d.plants.filter((p) => liveStatus(p) === 'care').sort((a, b) => (a.last_moisture - a.dry_below) - (b.last_moisture - b.dry_below)),
    quiet: d.plants.filter((p) => !p.last_seen || new Date(p.last_seen).getTime() < cut),
    hubs: d.hubs.filter((h) => !h.online),
  };
}

async function fetchLive() {
  if (live.loading) return;
  live.loading = true;
  try {
    const r = await fetch('/api/demo/summary', { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    live.data = await r.json();
    live.err = null;
  } catch (e) {
    live.err = e.message || 'unreachable';
  } finally {
    live.loading = false;
  }
  updateCounts();
  if (LIVE_VIEWS.has(state.view)) render();
}
async function fetchHistory(id) {
  try {
    const r = await fetch(`/api/demo/plants/${encodeURIComponent(id)}/history?days=7`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    live.hist[id] = (await r.json()).points;
    live.histErr = null;
  } catch (e) { live.histErr = e.message; }
  if (state.view === 'plants' && live.plant === id) render();
}
function livePolling(on) {
  clearInterval(live.timer);
  live.timer = null;
  if (on) { fetchLive(); live.timer = setInterval(fetchLive, 10000); }
}

function liveFrame(body) {
  if (live.err && !live.data) return `<section class="card"><div class="card-b"><h2>The live system is not answering</h2><p class="muted">We could not reach it (${esc(live.err)}). It retries every 10 seconds.</p></div></section>`;
  if (!live.data) return '<section class="card"><div class="card-b"><p class="muted">Connecting to the live system...</p></div></section>';
  const sub = `<nav class="live-tabs" aria-label="Live system">${[['hubs', 'Hubs'], ['alerts', 'Alerts'], ['updates', 'Updates'], ['plants', 'Plants']].map(([v, n]) => `<a href="#${v}"${state.view === v ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>`;
  const note = `<p class="live-note"><span class="dot"></span>Live from our servers: ${live.data.hubs.length} simulated hubs in ${live.data.sites.length} buildings, updated ${since(live.data.generated_at)}${live.err ? ' (last refresh failed, retrying)' : ''}.</p>`;
  return sub + note + body();
}

const CMD_NAME = { read_now: 'Check now', identify: 'Blink light', rescan: 'Look for plants', set_interval: 'Change check-in time', get_logs: 'Get hub notes', reboot: 'Restart', probe_read: 'Check plant now', probe_config: 'Change plant settings', probe_forget: 'Remove plant', probe_adopt: 'Move plant' };
function cmdDone(name, r = {}) {
  if (name === 'read_now') return r.readings == null ? 'Fresh readings received' : `Fresh readings from ${r.readings} plants`;
  if (name === 'identify') return `The hub light is blinking for ${r.blinking_for_s || 30} seconds`;
  if (name === 'rescan') return r.probes_in_range == null ? 'The hub looked for plants' : `The hub can reach ${r.probes_in_range} plants`;
  if (name === 'probe_read') return r.moisture == null ? 'Fresh reading received' : `Soil moisture right now: ${Math.round(r.moisture)}%`;
  return 'Done';
}
function cmdBtn(kind, id, name, label = CMD_NAME[name], extra = '') {
  return `<button type="button" class="btn sm${extra}" data-cmd="${name}" data-kind="${kind}" data-id="${esc(id)}">${label}</button>`;
}
async function sendCmd(btn) {
  const { cmd, kind, id } = btn.dataset;
  const old = btn.textContent;
  btn.disabled = true; btn.textContent = 'Sending...';
  try {
    const r = await fetch(`/api/demo/${kind}/${encodeURIComponent(id)}/commands`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: cmd }) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) toast('Too many tries. Wait a minute and try again.');
    else if (r.status === 409) toast('That hub is offline right now, so it cannot answer.');
    else if (!r.ok) toast('That did not work. Please try again.');
    else if (j.state === 'ok') toast(cmdDone(cmd, j.result || {}));
    else if (j.state === 'error') toast(`The hub could not do that${j.error ? `: ${j.error}` : '.'}`);
    else toast('Sent. The hub has not answered yet.');
  } catch { toast('Could not reach our servers. Please try again.'); }
  btn.disabled = false; btn.textContent = old;
  if (kind === 'plants') delete live.hist[id];
  fetchLive();
}
function cmdHistory(d) {
  const st = { ok: '<span class="pill ok">Done</span>', error: '<span class="pill care">Could not do it</span>', timeout: '<span class="pill care">No answer</span>', sent: '<span class="pill soon">Waiting</span>' };
  const hubName = (id) => { const h = d.hubs.find((x) => x.id === id); return h?.name ? `${h.name}, ${siteName(h.site_id)}` : id; };
  const plantName = (id) => { const p = d.plants.find((x) => x.id === id); return p ? `${p.plant || 'Plant'}, ${p.zone}` : id; };
  const items = (d.commands || []).map((c) => `<li><span class="ev-k cmd"></span><span><b>${esc(CMD_NAME[c.name] || c.name)}</b> ${c.probe_id ? esc(plantName(c.probe_id)) : esc(hubName(c.hub_id))}<br><span class="muted">${c.state === 'ok' ? esc(cmdDone(c.name, c.result || {})) : esc(c.error || '')}</span></span><span class="muted r">${st[c.state] || esc(c.state)}<br>${since(c.created_at)}</span></li>`).join('');
  return `<section class="card" style="margin-top:14px"><div class="card-h"><h2>Remote actions</h2><span class="sub">Every action sent to a hub, and what it said back.</span></div>
    ${items ? `<ul class="ev-list">${items}</ul>` : '<div class="card-b"><p class="muted">Nothing sent yet. Use the buttons above to try it.</p></div>'}</section>`;
}

function viewHubs() {
  return liveFrame(() => {
    const d = live.data;
    const on = d.hubs.filter((h) => h.online).length;
    const vers = {}; d.hubs.forEach((h) => { vers[h.fw_version || 'unknown'] = (vers[h.fw_version || 'unknown'] || 0) + 1; });
    const reporting = d.plants.filter((p) => p.last_seen && Date.now() - new Date(p.last_seen).getTime() < STALE_MIN * 60000).length;
    const rows = d.hubs.slice().sort((a, b) => siteName(a.site_id).localeCompare(siteName(b.site_id)) || a.id.localeCompare(b.id)).map((h) => `<tr>
      <td><b>${esc(h.name || h.id)}</b><br><span class="muted">${esc(h.id)}</span></td>
      <td>${esc(siteName(h.site_id))}</td>
      <td>${h.kind === 'extender' ? 'Extender' : 'Hub'}</td>
      <td class="r">${h.probes}</td>
      <td>${signal(h.wifi_rssi)}</td>
      <td>${esc(h.fw_version || '-')}</td>
      <td>${h.online ? `Up ${upFor(h.uptime_s)}` : `Last seen ${since(h.last_seen)}`}</td>
      <td>${h.online ? '<span class="pill ok">Online</span>' : '<span class="pill care">Offline</span>'}</td>
      <td class="acts">${h.online ? ['read_now', 'identify', 'rescan'].map((n) => cmdBtn('hubs', h.id, n)).join('') : '<span class="muted">Offline</span>'}</td></tr>`).join('');
    const per = d.sites.map((s) => [s.name, s.hubs_online, s.hubs - s.hubs_online]);
    return `<dl class="kpis">
      ${kpi('Hubs online', `${on}<small>of ${d.hubs.length}</small>`, on === d.hubs.length ? 'good' : 'warn')}
      ${kpi('Plants reporting', `${reporting}<small>of ${d.plants.length}</small>`, reporting === d.plants.length ? 'good' : '')}
      ${kpi('Readings, last 24 h', Number(d.readings_24h).toLocaleString('en-US'))}
      ${kpi('Firmware versions', Object.keys(vers).length, '', Object.keys(vers).sort().join(', '))}
    </dl>
    <div class="grid-2">
      <section class="card">
        <div class="card-h"><h2>Hubs by building</h2></div>
        ${ec('lh-sites', base({
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#101715', borderColor: '#24302c', textStyle: { color: C.ink, fontFamily: FONT } },
          legend: { top: 6, right: 12, itemWidth: 9, itemHeight: 9, icon: 'circle', textStyle: { color: C.muted, fontSize: 11.5 } },
          grid: { left: 12, right: 18, top: 40, bottom: 10, containLabel: true },
          xAxis: axisY({ type: 'value', minInterval: 1 }),
          yAxis: axisX({ type: 'category', data: per.map((x) => x[0]), axisLabel: { color: C.muted, fontSize: 11.5 } }),
          series: [['Online', 1, C.leaf], ['Offline', 2, C.amber]].map(([n, i, col]) => ({ name: n, type: 'bar', stack: 'h', data: per.map((x) => x[i]), barWidth: 14, itemStyle: { color: col, borderRadius: 2 } })),
        }), 'ec-mid')}
      </section>
      <section class="card">
        <div class="card-h"><h2>Firmware across the fleet</h2></div>
        ${ec('lh-fw', base({
          tooltip: { trigger: 'item', backgroundColor: '#101715', borderColor: '#24302c', textStyle: { color: C.ink, fontFamily: FONT } },
          legend: { bottom: 4, left: 'center', itemWidth: 9, itemHeight: 9, icon: 'circle', textStyle: { color: C.muted, fontSize: 11.5 } },
          series: [{ type: 'pie', radius: ['50%', '74%'], center: ['50%', '44%'], padAngle: 2, itemStyle: { borderRadius: 4 },
            label: { show: true, position: 'center', formatter: () => `${d.hubs.length}\ndevices`, color: C.ink, fontSize: 17, fontWeight: 650, lineHeight: 22 },
            data: Object.entries(vers).sort().map(([k, v], i) => ({ name: `v${k}`, value: v, itemStyle: { color: [C.leaf, C.blue, C.amber, '#2f8a58'][i % 4] } })) }],
        }), 'ec-mid')}
      </section>
    </div>
    <section class="card" style="margin-top:14px">
      <div class="card-h"><h2>Every hub and extender</h2><span class="sub">Plug-in devices. Use the buttons to reach any hub from here: get fresh readings, blink its light so staff can find it, or have it look for plants.</span></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Device</th><th>Building</th><th>Type</th><th class="r">Plants</th><th>Signal</th><th>Firmware</th><th>Uptime</th><th>Status</th><th>Remote control</th></tr></thead><tbody>${rows}</tbody></table></div>
    </section>
    ${cmdHistory(d)}`;
  });
}

function viewAlerts() {
  return liveFrame(() => {
    const a = liveAlerts();
    const plantRow = (p, why) => `<tr class="link" data-live-plant="${esc(p.id)}" tabindex="0">
      <td><b>${esc(p.plant || 'Plant')}</b><br><span class="muted">${esc(p.label)}</span></td>
      <td>${esc(siteName(p.site_id))}<br><span class="muted">${esc(p.zone)}</span></td>
      <td class="r">${p.last_moisture == null ? '-' : `${Math.round(p.last_moisture)}%`}<br><span class="muted">water below ${Math.round(p.dry_below)}%</span></td>
      <td>${why}</td><td>${since(p.last_seen)}</td></tr>`;
    const hubRow = (h) => `<tr><td><b>${esc(h.name || h.id)}</b><br><span class="muted">${esc(h.id)}</span></td><td>${esc(siteName(h.site_id))}</td><td>${h.probes} plants</td><td><span class="pill care">Offline</span></td><td>${since(h.last_seen)}</td></tr>`;
    const block = (title, sub, head, rows, empty) => `<section class="card" style="margin-top:14px"><div class="card-h"><h2>${title}</h2><span class="sub">${sub}</span></div>${rows ? `<div class="tbl-wrap"><table class="tbl"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="card-b"><p class="muted">${empty}</p></div>`}</section>`;
    return `<dl class="kpis">
      ${kpi('Need water now', a.dry.length, a.dry.length ? 'warn' : 'good')}
      ${kpi('Plants gone quiet', a.quiet.length, a.quiet.length ? 'warn' : 'good', `no reading for ${STALE_MIN} min`)}
      ${kpi('Hubs offline', a.hubs.length, a.hubs.length ? 'warn' : 'good')}
      ${kpi('Buildings affected', new Set([...a.dry, ...a.quiet, ...a.hubs].map((x) => x.site_id)).size)}
    </dl>
    ${block('Needs water', 'Below the level set for that plant. Tap one to see its last 7 days.', '<th>Plant</th><th>Where</th><th class="r">Soil moisture</th><th>Why</th><th>Last reading</th>',
      a.dry.map((p) => plantRow(p, '<span class="pill care">Needs water</span>')).join(''), 'Every plant is above its watering level right now.')}
    ${block('Gone quiet', 'Plants the hubs have not heard from recently.', '<th>Plant</th><th>Where</th><th class="r">Last moisture</th><th>Why</th><th>Last reading</th>',
      a.quiet.map((p) => plantRow(p, '<span class="pill soon">No recent reading</span>')).join(''), 'Every plant has reported in the last 30 minutes.')}
    ${block('Hubs offline', 'A hub that stops talking is flagged within minutes.', '<th>Device</th><th>Building</th><th>Covers</th><th>Status</th><th>Last seen</th>',
      a.hubs.map(hubRow).join(''), 'All hubs and extenders are online.')}`;
  });
}

function viewUpdates() {
  return liveFrame(() => {
    const d = live.data;
    const latest = d.hubs.map((h) => h.fw_version).filter(Boolean).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0];
    const onLatest = d.hubs.filter((h) => h.fw_version === latest).length;
    const rollouts = d.updates.map((u) => {
      const pctDone = u.hubs ? Math.round((u.done / u.hubs) * 100) : 0;
      return `<li class="ro"><div class="ro-h"><b>Version ${esc(u.version)}</b><span class="muted">started ${since(u.created_at)}</span>
        <span class="pill ${u.state === 'done' ? 'ok' : u.state === 'active' ? 'soon' : ''}">${{ done: 'Finished', active: 'Rolling out', paused: 'Paused', cancelled: 'Cancelled' }[u.state] || esc(u.state)}</span></div>
        <div class="ro-bar"><i style="width:${pctDone}%"></i></div>
        <p class="muted">${u.done} of ${u.hubs} devices updated${u.in_progress ? `, ${u.in_progress} in progress` : ''}${u.failed ? `, ${u.failed} kept their current version after a failed install` : ''}</p></li>`;
    }).join('');
    const ev = d.events.map((e) => {
      const t = e.kind === 'ota' ? `Update ${esc(e.detail?.state || '')}` : e.kind === 'fw_changed' ? `Now on ${esc(e.detail?.to || '')}` : e.kind === 'online' ? 'Came online' : e.kind === 'offline' ? 'Went offline' : e.kind === 'command' ? `Remote action: ${esc(CMD_NAME[e.detail?.name] || e.detail?.name || '')}` : esc(e.kind);
      return `<li><span class="ev-k ${esc(e.kind)}"></span><span><b>${esc(e.hub_id)}</b> ${t}</span><span class="muted">${since(e.time)}</span></li>`;
    }).join('');
    return `<dl class="kpis">
      ${kpi('Latest firmware', latest ? `v${esc(latest)}` : '-')}
      ${kpi('Devices on latest', `${onLatest}<small>of ${d.hubs.length}</small>`, onLatest === d.hubs.length ? 'good' : '')}
      ${kpi('Rollouts', d.updates.length)}
      ${kpi('Visits needed to update', 0, 'good', 'updates go over the air')}
    </dl>
    <div class="grid-2">
      <section class="card"><div class="card-h"><h2>Rollouts</h2><span class="sub">Every release is signed. Each device checks it before installing and falls back if the new version fails to start.</span></div>
        ${rollouts ? `<ul class="ro-list">${rollouts}</ul>` : '<div class="card-b"><p class="muted">No rollouts yet. Every device runs the version it shipped with.</p></div>'}</section>
      <section class="card"><div class="card-h"><h2>Device activity</h2></div>
        ${ev ? `<ul class="ev-list">${ev}</ul>` : '<div class="card-b"><p class="muted">Nothing yet.</p></div>'}</section>
    </div>`;
  });
}

function viewPlants() {
  return liveFrame(() => {
    const d = live.data;
    if (!live.site || !d.sites.some((s) => s.id === live.site)) live.site = d.sites[0]?.id;
    const ps = d.plants.filter((p) => p.site_id === live.site);
    if (!live.plant || !ps.some((p) => p.id === live.plant)) live.plant = (ps.find((p) => liveStatus(p) === 'care') || ps[0])?.id;
    const sel = ps.find((p) => p.id === live.plant);
    if (sel && !live.hist[sel.id]) fetchHistory(sel.id);
    const cnt = { ok: 0, soon: 0, care: 0, none: 0 }; ps.forEach((p) => cnt[liveStatus(p)]++);
    const rows = ps.slice().sort((a, b) => (a.last_moisture ?? 999) - a.dry_below - ((b.last_moisture ?? 999) - b.dry_below)).map((p) => {
      const st = liveStatus(p);
      const m = p.last_moisture == null ? 0 : Math.round(p.last_moisture);
      return `<tr class="link${p.id === live.plant ? ' sel' : ''}" data-live-plant="${esc(p.id)}" tabindex="0">
        <td><b>${esc(p.plant || 'Plant')}</b><br><span class="muted">${esc(p.zone)}</span></td>
        <td><span class="lbar"><i style="width:${m}%;background:${colorOf(st === 'none' ? 'ok' : st)}"></i></span></td>
        <td class="r">${p.last_moisture == null ? '-' : `${m}%`}</td>
        <td>${livePill(st)}</td><td>${since(p.last_seen)}</td></tr>`;
    }).join('');
    const h = sel ? live.hist[sel.id] : null;
    const chart = !sel ? '' : !h ? `<div class="card-b"><p class="muted">${live.histErr ? 'History unavailable right now.' : 'Loading history...'}</p></div>` : ec(`lp-${sel.id}`, base({
      grid: { left: 12, right: 18, top: 30, bottom: 10, containLabel: true },
      legend: { top: 4, right: 12, itemWidth: 12, itemHeight: 3, textStyle: { color: C.muted, fontSize: 11.5 }, data: ['Soil moisture', 'Low to high'] },
      xAxis: axisX({ type: 'time' }),
      yAxis: axisY({ type: 'value', min: 0, max: 100, axisLabel: { color: C.faint, fontSize: 11, formatter: '{value}%' } }),
      series: [
        { name: 'Range', type: 'line', data: h.map((x) => [x.time, x.moisture_min]), stack: 'r', lineStyle: { opacity: 0 }, showSymbol: false, silent: true, tooltip: { show: false } },
        { name: 'Low to high', type: 'line', data: h.map((x) => [x.time, +(x.moisture_max - x.moisture_min).toFixed(1)]), stack: 'r', lineStyle: { opacity: 0 }, showSymbol: false, areaStyle: { color: 'rgba(79,224,138,.12)' }, tooltip: { show: false } },
        { name: 'Soil moisture', type: 'line', data: h.map((x) => [x.time, +x.moisture.toFixed(1)]), showSymbol: h.length < 30, symbolSize: 5, itemStyle: { color: C.leaf }, smooth: 0.15, lineStyle: { color: C.leaf, width: 2.2 },
          markLine: { silent: true, symbol: 'none', label: { formatter: 'Water below', position: 'insideStartTop', color: C.amber, fontSize: 11 }, lineStyle: { color: C.amber, type: [4, 4] }, data: [{ yAxis: sel.dry_below }] } },
      ],
    }), 'ec-mid');
    return `<div class="toolbar"><label for="live-site">Building</label><select id="live-site">${d.sites.map((s) => `<option value="${esc(s.id)}"${s.id === live.site ? ' selected' : ''}>${esc(s.name)} (${s.plants})</option>`).join('')}</select></div>
    <dl class="kpis">
      ${kpi('Plants', ps.length)}
      ${kpi('Healthy', cnt.ok, 'good')}
      ${kpi('Water within a day', cnt.soon)}
      ${kpi('Need water now', cnt.care, cnt.care ? 'warn' : 'good')}
    </dl>
    <div class="grid-2">
      <section class="card"><div class="card-h"><h2>Plants in ${esc(siteName(live.site))}</h2><span class="sub">Closest to needing water first. Tap a plant.</span></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Plant</th><th>Soil moisture</th><th class="r"></th><th>Status</th><th>Last reading</th></tr></thead><tbody>${rows}</tbody></table></div></section>
      <section class="card plant-live">${sel ? `<div class="card-h"><h2>${esc(sel.plant || 'Plant')}</h2><span class="sub">${esc(sel.zone)}</span><span class="right">${livePill(liveStatus(sel))}</span></div>
        <div class="card-b"><p class="muted">Last 7 days. The dashed line is this plant's watering level (${Math.round(sel.dry_below)}%).</p>${cmdBtn('plants', sel.id, 'probe_read', 'Check this plant now', ' leaf')}</div>${chart}` : ''}</section>
    </div>`;
  });
}

function updateCounts() {
  const n = state.data ? route().reduce((a, x) => a + x.care.length, 0) : 0;
  for (const c of document.querySelectorAll('[data-count]')) { c.textContent = n; c.classList.toggle('zero', n === 0); }
  const a = liveAlerts();
  const k = a.dry.length + a.quiet.length + a.hubs.length;
  for (const c of document.querySelectorAll('[data-alerts]')) { c.textContent = live.data ? k : ''; c.classList.toggle('zero', !k); c.hidden = !live.data; }
}

// ------------------------------------------------------------------ shell
const VIEWS = { portfolio: viewPortfolio, building: viewBuilding, route: viewRoute, reports: viewReports, devices: viewDevices, hubs: viewHubs, alerts: viewAlerts, updates: viewUpdates, plants: viewPlants };

function render() {
  document.getElementById('now').textContent = nowLabel();
  document.getElementById('view-title').textContent = titles[state.view];
  const isLive = LIVE_VIEWS.has(state.view);
  document.body.classList.toggle('is-live', isLive);
  const badge = document.querySelector('.top .badge');
  badge.textContent = isLive ? 'Live system' : 'Simulated data';
  badge.title = isLive ? 'Read live from the Buddie IQ backend. The hubs sending it are simulated.' : 'All readings in this view are simulated in your browser';
  badge.classList.toggle('live', isLive);
  updateCounts();
  for (const a of document.querySelectorAll('[data-view]')) {
    if (a.dataset.view === state.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  pending = {};
  $view.innerHTML = VIEWS[state.view]();
  mountCharts();
}

// ------------------------------------------------------------------ events
let enterT = null;
function go(view) {
  const changed = state.view !== view;
  state.view = Object.prototype.hasOwnProperty.call(VIEWS, view) ? view : 'portfolio';
  if (LIVE_VIEWS.has(state.view)) { if (!live.timer) livePolling(true); if (state.playing) setPlaying(false); } else if (live.timer) livePolling(false);
  render();
  if (changed) { $view.classList.remove('enter'); void $view.offsetWidth; $view.classList.add('enter'); clearTimeout(enterT); enterT = setTimeout(() => $view.classList.remove('enter'), 900); }
}
window.addEventListener('hashchange', () => { go(location.hash.slice(1)); $view.focus({ preventScroll: true }); window.scrollTo(0, 0); });

$view.addEventListener('click', (e) => {
  const site = e.target.closest('[data-site]');
  if (site) { state.site = site.dataset.site; state.floor = 1; state.plant = null; location.hash = 'building'; return; }
  const fb = e.target.closest('[data-floor]');
  if (fb) { state.floor = +fb.dataset.floor; state.plant = null; render(); return; }
  const pl = e.target.closest('[data-plant]');
  if (pl) { state.plant = pl.dataset.plant; render(); if (window.innerWidth < 1180) document.querySelector('.plant-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (e.target.closest('#complete')) {
    const stops = route();
    let k = 0;
    for (const st of stops) for (const p of [...st.care, ...st.soon]) { water(p, state.t, 'Buddie IQ route'); k++; }
    toast(`Route complete: ${k} plants watered at ${stops.length} site${stops.length === 1 ? '' : 's'}`);
    render();
    return;
  }
  if (e.target.closest('#print')) window.print();
  const nc = e.target.closest('[data-net-close]');
  if (nc) { state.devSel = null; render(); return; }
  const no = e.target.closest('[data-net-open]');
  if (no) { const p = state.data.plants.find((x) => x.id === no.dataset.netOpen); if (p) { state.site = p.siteId; state.floor = p.floor; state.plant = p.id; location.hash = 'building'; } return; }
  const nn = e.target.closest('[data-net]');
  if (nn) { e.preventDefault(); selectNet(nn.dataset.net); return; }
  const cb = e.target.closest('[data-cmd]');
  if (cb) { if (!cb.disabled) sendCmd(cb); return; }
  const lp = e.target.closest('[data-live-plant]');
  if (lp) {
    const p = live.data?.plants.find((x) => x.id === lp.dataset.livePlant);
    if (p) { live.site = p.site_id; live.plant = p.id; if (state.view !== 'plants') location.hash = 'plants'; else render(); }
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.devSel && state.view === 'devices') { state.devSel = null; render(); } });
$view.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-plant], [data-live-plant], [data-net]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
});
$view.addEventListener('change', (e) => {
  if (e.target.id === 'site-sel') { state.site = e.target.value; state.floor = 1; state.plant = null; render(); }
  if (e.target.id === 'rep-sel') { state.reportSite = e.target.value; render(); }
  if (e.target.id === 'live-site') { live.site = e.target.value; live.plant = null; render(); }
});

let timer = null;
const playBtn = document.getElementById('play');
const playIcon = document.getElementById('play-icon');
function setPlaying(on) {
  state.playing = on;
  playBtn.setAttribute('aria-pressed', String(on));
  playBtn.setAttribute('aria-label', on ? 'Pause time' : 'Play time');
  playIcon.setAttribute('d', on ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5v14l11-7z');
  clearInterval(timer);
  if (on) {
    timer = setInterval(() => {
      const hours = +document.getElementById('speed').value;
      for (let i = 0; i < hours; i++) stepHour(false);
      render();
    }, 400);
  }
}
playBtn.addEventListener('click', () => setPlaying(!state.playing));
document.getElementById('reset').addEventListener('click', () => { setPlaying(false); init(); render(); toast('Demo reset to the start'); });

let toastT = null;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600);
}

// ------------------------------------------------------------------ start
if (typeof echarts === 'undefined') {
  for (const id of ['play', 'reset', 'speed']) document.getElementById(id).disabled = true;
  $view.innerHTML = '<section class="card"><h2>Charts could not load</h2><p>Please refresh the page.</p></section>';
} else {
  init();
  const first = state.data.plants.find((p) => p.siteId === state.site && p.floor === 1 && status(p) === 'care') || plantsAt(state.site, 1)[0];
  state.plant = first.id;
  go(location.hash.slice(1) || 'portfolio');
  if (!live.timer) fetchLive(); // fills the Alerts count in the menu
  // The map file loads after the first screen, then the map cards redraw.
  fetch('/app/vendor/sf.json')
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((geo) => { echarts.registerMap('sf', geo); mapState = 'ready'; render(); })
    .catch((err) => { mapState = 'failed'; console.warn('SF map unavailable', err); render(); });
}
