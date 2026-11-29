// Buddie IQ platform demo.
// Everything here is simulated in the browser: sites, plants, readings and care events.
// No customer data, no network calls.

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
const titles = { portfolio: 'Portfolio', building: 'Buildings', route: "Today's route", reports: 'Reports', devices: 'Devices' };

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
  let data; try { data = inst.getModel().getSeriesByIndex(0)?.getData(); } catch { return series; }
  if (!data) return series;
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
function viewDevices() {
  const probes = state.data.plants.length;
  const weak = state.data.plants.filter((p) => p.weak).length;
  const nodes = [], links = [];
  for (const s of SITES) nodes.push({ id: s.id, name: s.name, symbolSize: 26, category: 0, itemStyle: { color: C.ink }, label: { show: true } });
  for (const d of state.data.devices) { nodes.push({ id: d.id, name: `${d.kind} ${d.id}`, symbolSize: d.kind === 'Hub' ? 14 : 11, category: d.kind === 'Hub' ? 1 : 2 }); links.push({ source: d.siteId, target: d.id }); }
  for (const p of state.data.plants) { const st = status(p); nodes.push({ id: p.id, name: `${p.sp.name} ${p.id}`, symbolSize: 4.5, category: st === 'care' ? 5 : st === 'soon' ? 4 : 3 }); links.push({ source: p.hubId, target: p.id }); }
  const cats = [{ name: 'Site', itemStyle: { color: C.ink } }, { name: 'Hub', itemStyle: { color: C.leaf } }, { name: 'Extender', itemStyle: { color: '#2f8a58' } }, { name: 'Probe, healthy', itemStyle: { color: '#3f8f63' } }, { name: 'Probe, within 24 h', itemStyle: { color: C.blue } }, { name: 'Probe, needs water', itemStyle: { color: C.amber } }];
  const conn = { Cellular: 0, Ethernet: 0, 'Wi-Fi': 0, 'Via hub': 0 }; state.data.devices.forEach((d) => conn[d.conn]++);
  const devCards = state.data.devices.map((d) => {
    const s = siteOf(d.siteId);
    const heard = state.data.plants.filter((p) => p.hubId === d.id).length;
    return `<li><span class="dv-ic ${d.kind === 'Hub' ? 'hub' : 'ext'}"></span><span class="dv-t"><b>${d.id}</b><span>${s.area}, floor ${d.floor}</span></span><span class="dv-m">${heard} probes<br><span>${d.conn} · ${d.lastMin} min ago</span></span><span class="pill ok">Online</span></li>`;
  }).join('');
  return `<dl class="kpis">
    ${kpi('Probes', probes, '', 'no batteries to change')}
    ${kpi('Hubs and extenders', state.data.devices.length, '', 'all plugged in')}
    ${kpi('Probes reporting', pct((probes - weak) / probes), 'good')}
    ${kpi('Battery swaps due', 0, 'good', 'ever')}
  </dl>
  <div class="grid-2">
    <section class="card">
      <div class="card-h"><h2>Your network</h2><span class="sub">Every site, hub, extender and probe. Drag to explore.</span></div>
      ${ec('graph', base({
        tooltip: { trigger: 'item', backgroundColor: '#101715', borderColor: '#24302c', textStyle: { color: C.ink, fontFamily: FONT }, formatter: (p) => p.dataType === 'node' ? p.data.name : '' },
        legend: { bottom: 6, left: 'center', itemWidth: 9, itemHeight: 9, icon: 'circle', textStyle: { color: C.muted, fontSize: 11 }, data: cats.map((c) => c.name) },
        series: [{ type: 'graph', layout: 'force', roam: true, draggable: true, data: nodes, links, categories: cats,
          force: { repulsion: [10, 70], edgeLength: [5, 26], gravity: 0.35, friction: 0.2, layoutAnimation: true }, zoom: 0.9, top: 10, bottom: 40,
          label: { position: 'right', color: C.ink, fontSize: 11.5, fontFamily: FONT, formatter: (p) => p.data.category === 0 ? siteOf(p.data.id).area : '' },
          lineStyle: { color: '#24443a', width: 0.8, opacity: 0.8 }, emphasis: { focus: 'adjacency', lineStyle: { width: 1.6, color: C.leaf } } }],
      }), 'ec-graph')}
    </section>
    <section class="card">
      <div class="card-h"><h2>How hubs connect</h2></div>
      ${ec('conn', base({
        tooltip: { trigger: 'item', backgroundColor: '#101715', borderColor: '#24302c', textStyle: { color: C.ink, fontFamily: FONT } },
        legend: { bottom: 4, left: 'center', itemWidth: 9, itemHeight: 9, icon: 'circle', textStyle: { color: C.muted, fontSize: 11.5 } },
        series: [{ type: 'pie', radius: ['50%', '74%'], center: ['50%', '44%'], padAngle: 2, itemStyle: { borderRadius: 4 }, label: { show: true, position: 'center', formatter: () => `${state.data.devices.length}\nplugged in`, color: C.ink, fontSize: 17, fontWeight: 650, lineHeight: 22 },
          data: Object.entries(conn).map(([k, v], i) => ({ name: k, value: v, itemStyle: { color: [C.amber, C.leaf, C.blue, '#2f8a58'][i] } })) }],
      }), 'ec-conn')}
      <ul class="dev-list">${devCards}</ul>
    </section>
  </div>`;
}

// ------------------------------------------------------------------ shell
const VIEWS = { portfolio: viewPortfolio, building: viewBuilding, route: viewRoute, reports: viewReports, devices: viewDevices };

function render() {
  document.getElementById('now').textContent = nowLabel();
  document.getElementById('view-title').textContent = titles[state.view];
  const n = route().reduce((a, x) => a + x.care.length, 0);
  for (const c of document.querySelectorAll('[data-count]')) { c.textContent = n; c.classList.toggle('zero', n === 0); }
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
});
$view.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-plant]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
});
$view.addEventListener('change', (e) => {
  if (e.target.id === 'site-sel') { state.site = e.target.value; state.floor = 1; state.plant = null; render(); }
  if (e.target.id === 'rep-sel') { state.reportSite = e.target.value; render(); }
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
  // The map file loads after the first screen, then the map cards redraw.
  fetch('/app/vendor/sf.json')
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((geo) => { echarts.registerMap('sf', geo); mapState = 'ready'; render(); })
    .catch((err) => { mapState = 'failed'; console.warn('SF map unavailable', err); render(); });
}
