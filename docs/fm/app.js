/* Cagnetto FM – centro statistiche (dati in ./data, aggiornati dall'attività settimanale) */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = n => n == null || isNaN(n) ? '–' : Number(n).toLocaleString('it-IT');
const eur = n => n == null ? '–' : fmt(Math.round(n)) + ' €';
const d1 = n => n == null || isNaN(n) ? '–' : Number(n).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dateIt = s => s ? new Date(s).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '–';
const COLORS = ['--series-1', '--series-2', '--series-3', '--series-4', '--series-5', '--series-6', '--series-7', '--series-8'].map(v => getComputedStyle(document.documentElement).getPropertyValue(v).trim());
const SALARY_CAP = { 'VIII': 12000, 'VII': 15000, 'VI': 25000, 'V': 40000, 'IV': 60000, 'III': 90000, 'II': 140000, 'I': 220000 };
const SKILLS = [['gk', 'Parate', 'PAR'], ['def', 'Difesa', 'DIF'], ['pm', 'Regia', 'REG'], ['wing', 'Cross', 'CRO'], ['pass', 'Passaggi', 'PAS'], ['scor', 'Attacco', 'ATT'], ['sp', 'Calci piazzati', 'CP']];
const LEVELS = ['inesistente', 'disastroso', 'tremendo', 'scarso', 'debole', 'insufficiente', 'accettabile', 'buono', 'eccellente', 'formidabile', 'straordinario', 'brillante', 'magnifico', 'di classe mondiale', 'soprannaturale', 'titanico', 'extraterrestre', 'mitico', 'magico', 'utopico', 'divino'];
const ROLE_IT = { PO: 'Portiere', T: 'Difensore', DC: 'Difensore', CC: 'Centrocampista', A: 'Ala', AT: 'Attaccante' };
const POS_IT = { GK: 'POR', RB: 'TER', LB: 'TER', RCD: 'DC', CD: 'DC', LCD: 'DC', RW: 'ALA', LW: 'ALA', RIM: 'CC', IM: 'CC', LIM: 'CC', RFW: 'ATT', FW: 'ATT', LFW: 'ATT', SUB: 'Panch.' };
// pesi indicativi per stimare l'adattabilità al ruolo (scala livelli Hattrick)
const ROLEW = {
  POR: { gk: 1, def: .25, sp: .05 }, DC: { def: 1, pm: .2 }, TER: { def: .8, wing: .45, pm: .1 },
  CC: { pm: 1, pass: .3, def: .3 }, ALA: { wing: .8, pm: .45, def: .3, pass: .2 }, ATT: { scor: 1, pass: .35, wing: .1 }
};
const roleScore = (p, r) => { const w = ROLEW[r]; let s = 0, t = 0; for (const k in w) { s += (p.skills[k] || 0) * w[k]; t += w[k]; } return s / t; };
const formFactor = f => 0.85 + 0.03 * (f || 5);
const attrCls = v => v == null ? 'a0' : v <= 3 ? 'a0' : v <= 5 ? 'a1' : v <= 7 ? 'a2' : v <= 9 ? 'a3' : v <= 12 ? 'a4' : 'a5';
const attr = v => `<span class="attr ${attrCls(v)}" title="${v != null ? LEVELS[v] || v : ''}">${v ?? '–'}</span>`;

let D = null;
const F = { comp: localStorage.getItem('fm.comp') || 'official', season: 'all', ex: false };
try { $('#fComp').value = F.comp; } catch (_) { }

// ---------------------------------------------------------------- dati
async function load() {
  const names = ['players', 'history', 'matches', 'fixtures', 'table', 'table_history', 'finances', 'youth', 'meta', 'staff'];
  const res = await Promise.all(names.map(n => fetch(`data/${n}.json?v=${Date.now()}`).then(r => r.ok ? r.json() : null).catch(() => null)));
  D = Object.fromEntries(names.map((n, i) => [n, res[i]]));
  D.players = D.players || []; D.matches = D.matches || []; D.history = D.history || {}; D.finances = D.finances || []; D.table_history = D.table_history || [];
  D.staff = D.staff || { coaches: [], history: [] };
  D.byId = Object.fromEntries(D.players.map(p => [p.id, p]));
  const seasons = [...new Set(D.matches.map(m => m.season))].sort((a, b) => b - a);
  $('#fSeason').innerHTML = '<option value="all">Tutte</option>' + seasons.map(s => `<option value="${s}">${s}</option>`).join('');
  if (D.meta) { $('#updated').textContent = 'Aggiornato ' + new Date(D.meta.lastUpdate).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }); $('#clubSub').textContent = `Serie ${D.meta.series || ''} · Centro statistiche`; }
}
const compOk = m => F.comp === 'all' ? true : F.comp === 'official' ? m.official : F.comp === 'league' ? (m.type === 1 || m.type === 2) : F.comp === 'cup' ? m.type === 3 : !m.official;
const MF = () => D.matches.filter(m => compOk(m) && (F.season === 'all' || String(m.season) === String(F.season)));
const compLabel = () => $('#fComp').selectedOptions[0].textContent.toLowerCase();
const result = m => m.gf > m.ga ? 'V' : m.gf === m.ga ? 'N' : 'P';

// statistiche giocatore dalle partite filtrate
function pstats(ms = MF()) {
  const S = {};
  const g = id => S[id] || (S[id] = { apps: 0, starts: 0, goals: 0, stars: [], mvp: 0, yc: 0, rc: 0, inj: 0, w: 0 });
  for (const m of ms) {
    const ours = (m.players || []).filter(p => p.posId >= 100 && p.posId <= 113 || p.sub);
    let best = null;
    for (const p of ours) {
      const s = g(p.id); s.apps++; if (!p.sub && p.posId <= 113) s.starts++;
      if (p.stars >= 0) { s.stars.push(p.stars); if (!best || p.stars > best.stars) best = p; }
      if (result(m) === 'V') s.w++;
    }
    if (best) g(best.id).mvp++;
    (m.goals || []).filter(x => x.ours).forEach(x => g(x.id).goals++);
    (m.cards || []).filter(x => x.ours).forEach(x => x.value >= 2 ? g(x.id).rc++ : g(x.id).yc++);
    (m.injuries || []).filter(x => x.ours).forEach(x => g(x.id).inj++);
  }
  for (const s of Object.values(S)) s.avg = s.stars.length ? s.stars.reduce((a, b) => a + b, 0) / s.stars.length : null;
  return S;
}
const teamAssists = p => (p.stats && p.stats.teamAssists) || 0;

// ---------------------------------------------------------------- componenti
function kit(num, size = 46, gk = false) {
  const shirt = gk ? '#2b2b2b' : '#ffffff', trim = '#6b4226', txt = gk ? '#f4ecdf' : '#5a3620';
  return `<svg width="${size}" height="${size * 1.25}" viewBox="0 0 80 100" aria-hidden="true">
  <path d="M22 8 L34 4 Q40 10 46 4 L58 8 L74 22 L66 34 L60 30 L60 62 L20 62 L20 30 L14 34 L6 22 Z" fill="${shirt}" stroke="${trim}" stroke-width="2.5"/>
  <path d="M34 4 Q40 12 46 4" fill="none" stroke="${trim}" stroke-width="3"/>
  <path d="M6 22 L14 34 M74 22 L66 34" stroke="${trim}" stroke-width="4"/>
  <text x="40" y="47" text-anchor="middle" font-family="Inter,Arial" font-weight="800" font-size="22" fill="${txt}">${num ?? ''}</text>
  <path d="M20 62 L60 62 L62 80 L43 80 L40 72 L37 80 L18 80 Z" fill="${trim}"/>
  <rect x="22" y="82" width="12" height="16" rx="2" fill="${trim}"/><rect x="46" y="82" width="12" height="16" rx="2" fill="${trim}"/>
  <rect x="22" y="84" width="12" height="3" fill="#f4ecdf"/><rect x="46" y="84" width="12" height="3" fill="#f4ecdf"/>
</svg>`;
}
function card(title, body, opts = {}) { return `<section class="card ${opts.cls || ''}"><header><h2>${title}</h2>${opts.right || ''}</header><div class="body ${opts.flush ? 'flush' : ''}">${body}</div></section>`; }
function statBox(label, value, sub = '') { return `<section class="card stat"><small>${label}</small><b>${value}</b><span>${sub}</span></section>`; }

// tabella ordinabile
function table(id, cols, rows, { sort = null, desc = true, click = null } = {}) {
  const st = table.state[id] || (table.state[id] = { k: sort, desc });
  const col = cols.find(c => c.k === st.k);
  if (col) rows = [...rows].sort((a, b) => { const va = col.v ? col.v(a) : a[col.k], vb = col.v ? col.v(b) : b[col.k]; const r = (va ?? -1e9) > (vb ?? -1e9) ? 1 : (va ?? -1e9) < (vb ?? -1e9) ? -1 : 0; return st.desc ? -r : r; });
  const h = cols.map(c => `<th class="${c.cls || ''}" data-t="${id}" data-k="${c.k}" ${st.k === c.k ? `aria-sort="${st.desc ? 'descending' : 'ascending'}"` : ''} title="${c.title || ''}">${c.h}</th>`).join('');
  const b = rows.map(r => `<tr class="${click ? 'click' : ''}" ${click ? `data-go="${click(r)}"` : ''}>${cols.map(c => `<td class="${c.cls || ''}">${c.f ? c.f(r) : esc(r[c.k])}</td>`).join('')}</tr>`).join('');
  return rows.length ? `<div class="tablewrap"><table><thead><tr>${h}</tr></thead><tbody>${b}</tbody></table></div>` : '<p class="empty">Nessun dato per il filtro selezionato.</p>';
}
table.state = {};
document.addEventListener('click', e => {
  const th = e.target.closest('th[data-t]');
  if (th) { const s = table.state[th.dataset.t]; if (s.k === th.dataset.k) s.desc = !s.desc; else { s.k = th.dataset.k; s.desc = true; } render(); return; }
  const tr = e.target.closest('[data-go]'); if (tr) location.hash = tr.dataset.go;
});

// grafico a linee SVG con crosshair + tooltip
const charts = {};
function lineChart(id, series, { h = 220, yMin = null, yMax = null, yFmt = v => fmt(v), step = false, markers = [] } = {}) {
  charts[id] = { series, yFmt };
  const xs = [...new Set(series.flatMap(s => s.points.map(p => p.x)))];
  if (!xs.length) return '<p class="empty">Lo storico si riempie settimana dopo settimana: torna dopo il prossimo aggiornamento.</p>';
  const vals = series.flatMap(s => s.points.map(p => p.y)).filter(v => v != null);
  let lo = yMin ?? Math.min(...vals), hi = yMax ?? Math.max(...vals); if (lo === hi) { lo -= 1; hi += 1; }
  const W = 700, P = { l: 52, r: 14, t: 10, b: 26 };
  const X = i => P.l + (xs.length === 1 ? (W - P.l - P.r) / 2 : i * (W - P.l - P.r) / (xs.length - 1));
  const Y = v => P.t + (1 - (v - lo) / (hi - lo)) * (h - P.t - P.b);
  const ticks = 4, grid = Array.from({ length: ticks + 1 }, (_, i) => lo + (hi - lo) * i / ticks);
  const xlab = xs.map((x, i) => (xs.length <= 8 || i % Math.ceil(xs.length / 8) === 0) ? `<text x="${X(i)}" y="${h - 6}" text-anchor="middle">${esc(x)}</text>` : '').join('');
  const lines = series.map(s => {
    const pts = s.points.map(p => [X(xs.indexOf(p.x)), p.y == null ? null : Y(p.y)]).filter(p => p[1] != null);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` + pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${s.color}" stroke="var(--panel)" stroke-width="2"/>`).join('');
  }).join('');
  const legend = series.length > 1 ? `<div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
  return `<svg class="chart" id="${id}" viewBox="0 0 ${W} ${h}" data-xs='${esc(JSON.stringify(xs))}' data-pl="${P.l}" data-pr="${P.r}" data-w="${W}">
    <g class="grid">${grid.map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${P.l - 8}" y="${Y(v) + 4}" text-anchor="end">${yFmt(v)}</text>`).join('')}</g>
    ${markers.map(mk => { const i = xs.indexOf(mk.x); if (i < 0) return ''; return `<line x1="${X(i)}" x2="${X(i)}" y1="${P.t}" y2="${h - P.b}" stroke="var(--warn)" stroke-width="1.5" stroke-dasharray="4 3"/><text x="${X(i) > W - 90 ? X(i) - 4 : X(i) + 4}" text-anchor="${X(i) > W - 90 ? 'end' : 'start'}" y="${P.t + 10}" style="fill:var(--warn);font-weight:700">${esc(mk.label)}</text>`; }).join('')}
    ${xlab}${lines}<line class="xh" x1="0" x2="0" y1="${P.t}" y2="${h - P.b}" stroke="var(--text-3)" stroke-dasharray="3 3" visibility="hidden"/>
    <rect x="${P.l}" y="0" width="${W - P.l - P.r}" height="${h}" fill="transparent" data-hover="${id}"/></svg>${legend}`;
}
function barChart(id, points, { h = 200, yFmt = v => fmt(v), pos = COLORS[0], neg = COLORS[1], label = '' } = {}) {
  if (!points.length) return '<p class="empty">Servono almeno due rilevazioni settimanali: il grafico parte dalla prossima.</p>';
  const W = 700, P = { l: 60, r: 14, t: 10, b: 26 };
  const vals = points.map(p => p.y); let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals); if (lo === hi) hi = 1;
  const Y = v => P.t + (1 - (v - lo) / (hi - lo)) * (h - P.t - P.b);
  const bw = Math.min(46, (W - P.l - P.r) / points.length - 6);
  const X = i => P.l + (i + .5) * (W - P.l - P.r) / points.length;
  const grid = Array.from({ length: 5 }, (_, i) => lo + (hi - lo) * i / 4);
  return `<svg class="chart" viewBox="0 0 ${W} ${h}"><g class="grid">${grid.map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${P.l - 8}" y="${Y(v) + 4}" text-anchor="end">${yFmt(v)}</text>`).join('')}</g>
    <line x1="${P.l}" x2="${W - P.r}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--text-3)"/>
    ${points.map((p, i) => { const y0 = Y(0), y1 = Y(p.y), top = Math.min(y0, y1), hh = Math.max(1, Math.abs(y1 - y0)); return `<g data-tip="<b>${esc(p.x)}</b>${esc(label)} ${yFmt(p.y)}"><rect x="${X(i) - bw / 2 - 4}" y="${P.t}" width="${bw + 8}" height="${h - P.t - P.b}" fill="transparent"/><rect x="${X(i) - bw / 2}" y="${top}" width="${bw}" height="${hh}" rx="3" fill="${p.y >= 0 ? pos : neg}"/></g>${points.length <= 12 || i % Math.ceil(points.length / 12) === 0 ? `<text x="${X(i)}" y="${h - 6}" text-anchor="middle">${esc(p.x)}</text>` : ''}`; }).join('')}</svg>
    <div class="legend"><span><i style="background:${pos}"></i>positivo</span><span><i style="background:${neg}"></i>negativo</span></div>`;
}

// punto di rottura valore/stipendio (stessa unità: euro a settimana)
function breakEven(p) {
  const H = (D.history[p.id] || []).filter(h => h.mv != null);
  const wk = (a, b) => Math.max(1, Math.round((new Date(b) - new Date(a)) / 6048e5));
  const weekly = [], cum = []; let paid = 0; const base = p.buyPrice ?? (H[0] || {}).mv;
  H.forEach((h, i) => {
    if (i) { const w = wk(H[i - 1].d, h.d); weekly.push({ x: dateIt(h.d), gain: (h.mv - H[i - 1].mv) / w, sal: h.sal }); paid += (H[i - 1].sal || 0) * w; }
    cum.push({ x: dateIt(h.d), plus: (h.mv ?? 0) - (base ?? 0), paid });
  });
  const sm = weekly.map((w, i) => { const a = weekly.slice(Math.max(0, i - 1), i + 1); return { ...w, g3: a.reduce((s, x) => s + x.gain, 0) / a.length }; });
  let cross = null; for (let i = 1; i < sm.length; i++) if (sm[i - 1].g3 >= sm[i - 1].sal && sm[i].g3 < sm[i].sal) cross = sm[i].x;
  let cross2 = null; for (let i = 1; i < cum.length; i++) if (cum[i - 1].plus >= cum[i - 1].paid && cum[i].plus < cum[i].paid) cross2 = cum[i].x;
  const last = sm[sm.length - 1];
  let v;
  if (sm.length < 2) v = { k: 'In osservazione', c: 'var(--text-2)', t: `servono almeno 3 rilevazioni settimanali del valore (ora ${H.length})` };
  else if (last.g3 >= last.sal) v = { k: 'Tieni', c: 'var(--good)', t: `si rivaluta di ${eur(last.g3)} a settimana, più dello stipendio (${eur(last.sal)})` };
  else if (last.g3 > 0) v = { k: 'Valuta la vendita', c: 'var(--warn)', t: `punto di rottura superato: si rivaluta di ${eur(last.g3)} a settimana ma costa ${eur(last.sal)}` };
  else v = { k: 'Vendi', c: 'var(--bad)', t: `il valore scende (${eur(last.g3)} a settimana) e costa ${eur(last.sal)} di stipendio` };
  if (p.age >= 28 && v.k === 'Tieni') v.t += '; attenzione: dai 28 anni il valore tende a calare';
  return { H, sm, cum, cross, cross2, v, base, last };
}

const tip = $('#tip');
document.addEventListener('mousemove', e => {
  const t = e.target.closest('[data-hover]');
  if (t) {
    const svg = t.ownerSVGElement, id = t.dataset.hover, c = charts[id]; const xs = JSON.parse(svg.dataset.xs);
    const r = svg.getBoundingClientRect(), W = +svg.dataset.w, pl = +svg.dataset.pl, pr = +svg.dataset.pr;
    const x = (e.clientX - r.left) * W / r.width; const i = xs.length === 1 ? 0 : Math.max(0, Math.min(xs.length - 1, Math.round((x - pl) / ((W - pl - pr) / (xs.length - 1)))));
    const cx = xs.length === 1 ? pl + (W - pl - pr) / 2 : pl + i * (W - pl - pr) / (xs.length - 1);
    const xh = svg.querySelector('.xh'); xh.setAttribute('x1', cx); xh.setAttribute('x2', cx); xh.setAttribute('visibility', 'visible');
    tip.innerHTML = `<b>${esc(xs[i])}</b>` + c.series.map(s => { const p = s.points.find(p => p.x === xs[i]); return p && p.y != null ? `<div><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${s.color};margin-right:6px"></i>${esc(s.name)}: <b style="display:inline">${c.yFmt(p.y)}</b></div>` : ''; }).join('');
    tip.hidden = false; tip.style.left = Math.min(e.clientX + 14, innerWidth - 270) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; return;
  }
  const h = e.target.closest('[data-tip]');
  if (h) { tip.innerHTML = h.dataset.tip; tip.hidden = false; tip.style.left = Math.min(e.clientX + 14, innerWidth - 270) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; return; }
  tip.hidden = true; document.querySelectorAll('.xh').forEach(x => x.setAttribute('visibility', 'hidden'));
});

// ---------------------------------------------------------------- pagine
const P = {};
const active = () => D.players.filter(p => p.status === 'In rosa');
const capFor = s => { const k = (s || '').split('.')[0]; return SALARY_CAP[k] || null; };

P.panoramica = () => {
  const ps = active(), ms = MF(), last = [...ms].reverse().slice(0, 5);
  const wages = ps.reduce((a, p) => a + (p.salary || 0), 0), cash = D.finances.length ? D.finances[D.finances.length - 1].cash : null;
  const cap = Math.min(capFor(D.meta?.series) || Infinity, cash ? cash / 12 : Infinity);
  const me = (D.table?.rows || []).find(r => /Cagnetto/.test(r.team));
  const next = (D.fixtures || [])[0];
  const S = pstats(ms);
  const scorers = D.players.map(p => ({ p, g: S[p.id]?.goals || 0 })).filter(x => x.g).sort((a, b) => b.g - a.g).slice(0, 5);
  const rated = D.players.map(p => ({ p, a: S[p.id]?.avg, n: S[p.id]?.apps || 0 })).filter(x => x.a != null).sort((a, b) => b.a - a.a).slice(0, 5);
  const rec = ms.reduce((a, m) => (a[result(m)]++, a.gf += m.gf, a.ga += m.ga, a), { V: 0, N: 0, P: 0, gf: 0, ga: 0 });
  return `<h1>Panoramica</h1><p class="sub">Partite considerate: <b>${compLabel()}</b>${F.season !== 'all' ? ', stagione ' + F.season : ''}.</p>
  <div class="grid g6">
    ${statBox('Classifica', me ? me.pos + 'º' : '–', me ? `${me.pts} punti in ${me.g} gare` : '')}
    ${statBox('Bilancio', `${rec.V}-${rec.N}-${rec.P}`, `V-N-P · gol ${rec.gf}-${rec.ga}`)}
    ${statBox('Cassa', eur(cash), '')}
    ${statBox('Monte stipendi', eur(wages), cap < Infinity ? `salary cap ${eur(cap)} · margine ${eur(cap - wages)}` : '')}
    ${statBox('Valore rosa (TSI)', fmt(ps.reduce((a, p) => a + (p.tsi || 0), 0)), `${ps.length} giocatori`)}
    ${statBox('Età media', d1(ps.reduce((a, p) => a + p.age + p.ageDays / 112, 0) / (ps.length || 1)), `forma media ${d1(ps.reduce((a, p) => a + (p.form || 0), 0) / (ps.length || 1))}`)}
  </div>
  <div class="grid g3" style="margin-top:14px">
    ${card('Prossima partita', next ? `<div style="display:flex;align-items:center;gap:14px"><img src="assets/badge.svg" width="56" alt=""><div><div style="font-size:18px;font-weight:800">${esc(next.home)} – ${esc(next.away)}</div><div class="sub" style="margin:0">${esc(next.typeName)} · ${new Date(next.date).toLocaleString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</div></div></div>` : '<p class="empty">Nessuna partita in calendario.</p>')}
    ${card('Ultimi risultati', last.length ? last.map(m => `<div style="display:flex;align-items:center;gap:10px;padding:4px 0" class="click" data-go="#/partita/${m.id}"><span class="res ${result(m)}">${result(m)}</span><span style="flex:1">${m.isHome ? 'vs' : '@'} ${esc(m.opponent)}${m.official ? '' : '<span class="badge-off">amich.</span>'}</span><b>${m.gf}-${m.ga}</b></div>`).join('') : '<p class="empty">Nessuna partita giocata per questo filtro.</p>')}
    ${card('Marcatori', scorers.length ? scorers.map(x => `<div style="display:flex;justify-content:space-between;padding:3px 0" class="click" data-go="#/giocatore/${x.p.id}"><span>${esc(x.p.name)}</span><b>${x.g}</b></div>`).join('') : '<p class="empty">Ancora nessun gol.</p>')}
  </div>
  <div class="grid g2" style="margin-top:14px">
    ${card('Migliori per media stelle', rated.length ? rated.map(x => `<div style="display:flex;justify-content:space-between;padding:3px 0" class="click" data-go="#/giocatore/${x.p.id}"><span>${esc(x.p.name)} <small style="color:var(--text-3)">${x.n} pres.</small></span><b>★ ${d1(x.a)}</b></div>`).join('') : '<p class="empty">Le valutazioni arrivano con le prime partite.</p>')}
    ${card('Forma della rosa', `<div class="attrs">${ps.slice().sort((a, b) => b.form - a.form).slice(0, 8).map(p => `<span class="lab"><span>${esc(p.name)}</span><span style="color:var(--text-3)">${POS_IT[bestRole(p)] || bestRole(p)}</span></span>${attr(p.form)}`).join('')}</div><p class="note">Forma su scala Hattrick (1 disastroso – 8 eccellente).</p>`)}
  </div>`;
};
const bestRole = p => Object.keys(ROLEW).sort((a, b) => roleScore(p, b) - roleScore(p, a))[0];

P.rosa = () => {
  const S = pstats(); const ps = D.players.filter(p => p.status === 'In rosa' || F.ex);
  const cols = [
    { h: '#', k: 'num', cls: 'num', f: p => p.num ?? '' },
    { h: 'Giocatore', k: 'name', f: p => `<b>${esc(p.name)}</b>${p.status !== 'In rosa' ? ' <span class="badge-off">ex</span>' : ''}${p.injured ? ' <span class="badge-off" style="color:var(--bad)">inf.</span>' : ''}` },
    { h: 'Ruolo', k: 'role', f: p => ROLE_IT[p.role] || p.role || '' },
    { h: 'Età', k: 'age', cls: 'num', v: p => p.age + p.ageDays / 112, f: p => `${p.age}<small style="color:var(--text-3)">.${p.ageDays}</small>` },
    { h: 'Forma', k: 'form', cls: 'c', f: p => attr(p.form) }, { h: 'Res', k: 'stamina', cls: 'c', title: 'Resistenza', f: p => attr(p.stamina) },
    { h: 'Esp', k: 'exp', cls: 'c', title: 'Esperienza', f: p => attr(p.exp) },
    ...SKILLS.map(([k, n, s]) => ({ h: s, k: 'sk_' + k, cls: 'c', title: n, v: p => p.skills[k], f: p => attr(p.skills[k]) })),
    { h: 'Spec.', k: 'spec', f: p => p.spec && p.spec !== '-' ? esc(p.spec) : '<span style="color:var(--text-3)">–</span>' },
    { h: 'TSI', k: 'tsi', cls: 'num', f: p => fmt(p.tsi) }, { h: 'Stip.', k: 'salary', cls: 'num', f: p => eur(p.salary) },
    { h: 'Pres', k: 'apps', cls: 'num', v: p => S[p.id]?.apps || 0, f: p => S[p.id]?.apps || 0 },
    { h: 'Gol', k: 'goals', cls: 'num', v: p => S[p.id]?.goals || 0, f: p => S[p.id]?.goals || 0 },
    { h: 'Ass*', k: 'ast', cls: 'num', title: 'Assist con la squadra (contatore Hattrick, solo partite ufficiali)', v: teamAssists, f: teamAssists },
    { h: '★ Media', k: 'avg', cls: 'num', v: p => S[p.id]?.avg, f: p => S[p.id]?.avg != null ? d1(S[p.id].avg) : '–' },
    { h: 'MVP', k: 'mvp', cls: 'num', v: p => S[p.id]?.mvp || 0, f: p => S[p.id]?.mvp || 0 }
  ];
  const nEx = D.players.filter(p => p.status !== 'In rosa').length;
  return `<h1>Rosa</h1><p class="sub">Clicca su un giocatore per la scheda completa. Colonne ordinabili. Presenze, gol e voti: ${compLabel()}.</p>
  ${card(F.ex ? `Tutti i giocatori della storia · ${ps.length}` : `Prima squadra · ${ps.length}`, table('rosa', cols, ps, { sort: 'num', desc: false, click: p => '#/giocatore/' + p.id }), { flush: true, right: `<label style="font-size:12px;color:var(--text-2);display:flex;gap:6px;align-items:center"><input type="checkbox" id="exToggle" ${F.ex ? 'checked' : ''}> Mostra anche gli ex (${nEx})</label>` })}
  <p class="note">* Gli assist arrivano dal contatore di Hattrick e comprendono solo le partite ufficiali. Valori delle abilità: 1 disastroso … 8 eccellente, 9 formidabile, 10 straordinario.</p>`;
};

P.giocatore = id => {
  const p = D.byId[id]; if (!p) return '<p class="empty">Giocatore non trovato.</p>';
  const H = D.history[id] || []; const S = pstats()[id] || {};
  const log = MF().filter(m => (m.players || []).some(x => x.id == id)).reverse();
  const roles = Object.keys(ROLEW).map(r => ({ r, s: roleScore(p, r) })).sort((a, b) => b.s - a.s);
  const first = H[0];
  const skillChart = lineChart('pSk', SKILLS.map(([k, n], i) => ({ name: n, color: COLORS[i], points: H.map(h => ({ x: dateIt(h.d), y: h.sk[k] })) })), { yMin: 0, yMax: Math.max(10, ...H.flatMap(h => Object.values(h.sk))) + 1, yFmt: v => Math.round(v) });
  const tsiChart = lineChart('pTsi', [{ name: 'TSI', color: COLORS[0], points: H.map(h => ({ x: dateIt(h.d), y: h.tsi })) }]);
  return `<div class="profile">${kit(p.num, 64, p.role === 'PO')}<div><h1>${esc(p.name)}</h1><div class="meta">${ROLE_IT[p.role] || ''} · ${p.age} anni e ${p.ageDays} giorni · ${p.spec && p.spec !== '-' ? 'Specialità ' + esc(p.spec) + ' · ' : ''}${(p.spells || [{ from: p.firstSeen, to: p.leftOn }]).map(x => x.to ? `con noi dal ${dateIt(x.from)} al ${dateIt(x.to)}` : `in rosa dal ${dateIt(x.from)}`).join(' · ')}${p.status !== 'In rosa' ? ' <span class="badge-off">ex</span>' : ''} · <a href="https://www.hattrick.org/goto.ashx?path=/Club/Players/Player.aspx?playerId=${p.id}" style="color:var(--accent)">Hattrick ↗</a></div></div></div>
  <div class="grid g4" style="margin-top:14px">
    ${statBox('Presenze', S.apps || 0, `${S.starts || 0} da titolare · ${compLabel()}`)}${statBox('Gol', S.goals || 0, `assist ufficiali: ${teamAssists(p)}`)}${statBox('Media stelle', S.avg != null ? '★ ' + d1(S.avg) : '–', `migliore in campo ${S.mvp || 0} volte`)}${statBox('Valore', 'TSI ' + fmt(p.tsi), `stipendio ${eur(p.salary)}/sett.`)}
  </div>
  <div class="grid g2" style="margin-top:14px">
    ${card('Abilità', `<div class="attrs">${SKILLS.map(([k, n]) => { const dlt = first ? p.skills[k] - first.sk[k] : 0; return `<span class="lab"><span>${n}</span><span style="color:var(--text-3)">${p.skills[k] != null ? LEVELS[p.skills[k]] : ''}${dlt ? ` <b style="color:${dlt > 0 ? 'var(--good)' : 'var(--bad)'}">${dlt > 0 ? '+' : ''}${dlt}</b>` : ''}</span></span>${attr(p.skills[k])}`; }).join('')}
      <span class="lab"><span>Forma</span></span>${attr(p.form)}<span class="lab"><span>Resistenza</span></span>${attr(p.stamina)}<span class="lab"><span>Esperienza</span></span>${attr(p.exp)}<span class="lab"><span>Carisma</span></span>${attr(p.lead)}<span class="lab"><span>Fedeltà</span></span>${attr(p.loyal)}</div>`)}
    ${card('Adattabilità ai ruoli', `<div class="attrs">${roles.map(x => `<span class="lab"><span>${x.r}</span></span><span style="display:flex;align-items:center;gap:8px;width:160px"><span class="bar" style="flex:1"><i style="width:${Math.min(100, x.s / 12 * 100)}%;background:${COLORS[0]}"></i></span><b style="font-family:var(--mono);width:30px;text-align:right">${d1(x.s)}</b></span>`).join('')}</div><p class="note">Stima del Centro statistiche dalle abilità pesate per ruolo (non è un dato ufficiale Hattrick).</p>`)}
  </div>
  ${(() => { const b = breakEven(p); return `<div style="margin-top:14px">${card('Punto di rottura: valore contro stipendio', `<p style="margin:0 0 10px"><span class="pill" style="border-color:${b.v.c};color:${b.v.c}">${b.v.k}</span> ${esc(b.v.t)}.</p>
    <div class="grid g2"><div><h2 style="margin-bottom:6px">Ogni settimana (€)</h2>${lineChart('beW', [{ name: 'Rivalutazione a settimana (media 2 sett.)', color: COLORS[0], points: b.sm.map(x => ({ x: x.x, y: Math.round(x.g3) })) }, { name: 'Stipendio a settimana', color: COLORS[1], points: b.sm.map(x => ({ x: x.x, y: x.sal })) }], { yFmt: v => fmt(Math.round(v)) + ' €', markers: b.cross ? [{ x: b.cross, label: 'rottura' }] : [] })}</div>
    <div><h2 style="margin-bottom:6px">Dall'arrivo (€ cumulati)</h2>${lineChart('beC', [{ name: 'Plusvalenza (valore − ' + (p.buyPrice != null ? 'prezzo pagato' : 'valore iniziale') + ')', color: COLORS[0], points: b.cum.map(x => ({ x: x.x, y: Math.round(x.plus) })) }, { name: 'Stipendi pagati', color: COLORS[1], points: b.cum.map(x => ({ x: x.x, y: Math.round(x.paid) })) }], { yFmt: v => fmt(Math.round(v / 100) / 10) + 'k', markers: b.cross2 ? [{ x: b.cross2, label: 'rottura' }] : [] })}</div></div>
    <p class="note">Valore = mediana dei trasferimenti di giocatori simili ("Confronta trasferimenti" di Hattrick), rilevata ogni settimana${p.buyPrice != null ? `; prezzo pagato ${eur(p.buyPrice)}` : ''}; valore attuale ${eur((b.H[b.H.length - 1] || {}).mv)}. Quando la linea blu scende sotto quella arancione tenerlo costa più di quanto si rivaluta: è il momento di vendere. È una guida: il prezzo vero lo fa l'asta.</p>`)}</div>`; })()}
  <div class="grid g2" style="margin-top:14px">${card('Progressione abilità', skillChart)}${card('Andamento TSI', tsiChart)}</div>
  <div style="margin-top:14px">${card(`Partite · ${compLabel()}`, table('plog', [
    { h: 'Data', k: 'date', f: m => dateIt(m.date) }, { h: 'Gara', k: 'typeName', f: m => esc(m.typeName) },
    { h: 'Avversario', k: 'opponent', f: m => (m.isHome ? 'vs ' : '@ ') + esc(m.opponent) }, { h: 'Ris.', k: 'gf', f: m => `<span class="res ${result(m)}">${result(m)}</span> ${m.gf}-${m.ga}` },
    { h: 'Ruolo', k: 'pos', f: m => POS_IT[(m.players.find(x => x.id == id) || {}).pos] || '' },
    { h: '★', k: 'stars', cls: 'num', v: m => (m.players.find(x => x.id == id) || {}).stars, f: m => { const s = (m.players.find(x => x.id == id) || {}).stars; return s >= 0 ? d1(s) : '–'; } },
    { h: 'Gol', k: 'g', cls: 'num', v: m => m.goals.filter(x => x.id == id).length, f: m => m.goals.filter(x => x.id == id).length || '' }
  ], log, { sort: 'date', click: m => '#/partita/' + m.id }), { flush: true })}</div>`;
};

P.tattica = () => {
  const ps = active().filter(p => !p.injured);
  const SL = [['POR', 50, 90], ['DC', 25, 72], ['DC', 50, 74], ['DC', 75, 72], ['ALA', 12, 46], ['CC', 37, 50], ['CC', 63, 50], ['ALA', 88, 46], ['ATT', 22, 20], ['ATT', 50, 16], ['ATT', 78, 20]];
  const used = new Set(), xi = [];
  const order = SL.map((s, i) => i).sort((a, b) => ({ POR: 0, ATT: 1, DC: 2, CC: 3, ALA: 4 }[SL[a][0]] - { POR: 0, ATT: 1, DC: 2, CC: 3, ALA: 4 }[SL[b][0]]));
  for (const i of order) { const r = SL[i][0]; const best = ps.filter(p => !used.has(p.id)).sort((a, b) => roleScore(b, r) * formFactor(b.form) - roleScore(a, r) * formFactor(a.form))[0]; if (best) { used.add(best.id); xi[i] = best; } }
  const bench = ps.filter(p => !used.has(p.id)).sort((a, b) => Math.max(...Object.keys(ROLEW).map(r => roleScore(b, r))) - Math.max(...Object.keys(ROLEW).map(r => roleScore(a, r))));
  const ratings = SL.reduce((a, [r], i) => (xi[i] && (a[r] = (a[r] || []).concat(roleScore(xi[i], r))), a), {});
  return `<h1>Tattica · 3-4-3</h1><p class="sub">Undici ideale stimato da abilità e forma attuali (gli infortunati sono esclusi). La formazione vera la decide il mister su Hattrick.</p>
  <div class="grid g2">
    ${card('Campo', `<div class="pitch"><div class="ln" style="left:0;right:0;top:50%;border-width:2px 0 0"></div><div class="ln" style="left:30%;right:30%;bottom:0;height:16%;border-bottom:0"></div><div class="ln" style="left:30%;right:30%;top:0;height:16%;border-top:0"></div>
      ${SL.map(([r, x, y], i) => xi[i] ? `<a class="slot" style="left:${x}%;top:${y}%" href="#/giocatore/${xi[i].id}" data-tip="<b>${esc(xi[i].name)}</b>${r} · stima ${d1(roleScore(xi[i], r))} · forma ${xi[i].form}">${kit(xi[i].num, 34, r === 'POR')}<span class="nm">${esc(xi[i].name.split(' ').slice(1).join(' '))}</span><span class="sc">${r} ${d1(roleScore(xi[i], r))}</span></a>` : '').join('')}</div>`)}
    <div class="grid">
      ${card('Forza dei reparti (stima)', `<div class="attrs">${['POR', 'DC', 'CC', 'ALA', 'ATT'].map(r => { const v = (ratings[r] || []).reduce((a, b) => a + b, 0) / ((ratings[r] || []).length || 1); return `<span class="lab"><span>${{ POR: 'Portiere', DC: 'Difesa centrale', CC: 'Centrocampo', ALA: 'Fasce', ATT: 'Attacco' }[r]}</span></span><span style="display:flex;align-items:center;gap:8px;width:200px"><span class="bar" style="flex:1"><i style="width:${v / 12 * 100}%;background:${COLORS[0]}"></i></span><b style="font-family:var(--mono)">${d1(v)}</b></span>`; }).join('')}</div><p class="note">Il reparto con la barra più corta è quello da rinforzare sul mercato.</p>`)}
      ${card('Panchina e riserve', bench.map(p => `<div style="display:flex;justify-content:space-between;padding:3px 0" class="click" data-go="#/giocatore/${p.id}"><span>${p.num ?? ''} · ${esc(p.name)}</span><span style="color:var(--text-2)">${bestRole(p)} ${d1(roleScore(p, bestRole(p)))}</span></div>`).join(''))}
    </div>
  </div>`;
};

P.partite = () => {
  const ms = MF().slice().reverse(); const fx = (D.fixtures || []).filter(f => compOk({ official: f.official, type: f.type }));
  const cols = [
    { h: 'Data', k: 'date', f: m => dateIt(m.date) }, { h: 'Gara', k: 'typeName', f: m => esc(m.typeName) + (m.round && m.type === 1 ? ` ${m.round}ª` : '') },
    { h: '', k: 'res', cls: 'c', v: result, f: m => `<span class="res ${result(m)}">${result(m)}</span>` },
    { h: 'Partita', k: 'opponent', f: m => `${esc(m.home)} <b>${m.hg}-${m.ag}</b> ${esc(m.away)}` },
    { h: 'Poss.', k: 'poss', cls: 'num', v: m => (m.possession[0] + m.possession[1]) / 2, f: m => Math.round((m.possession[0] + m.possession[1]) / 2) + '%' },
    { h: 'Occasioni', k: 'ch', cls: 'num', v: m => tot(m.chances.us), f: m => `${tot(m.chances.us)}-${tot(m.chances.them)}` },
    { h: 'Centrocampo', k: 'mid', cls: 'num', v: m => m.ratings.us.mid, f: m => `${d1(m.ratings.us.mid)} <small style="color:var(--text-3)">vs ${d1(m.ratings.them.mid)}</small>` },
    { h: 'Spettatori', k: 'crowd', cls: 'num', f: m => fmt(m.crowd) },
    { h: 'Allenatore', k: 'coach', f: m => esc(m.coach || '') }
  ];
  return `<h1>Partite</h1><p class="sub">Filtro attivo: <b>${compLabel()}</b>. Lo storico registra tutte le partite, amichevoli comprese: cambia il filtro in alto per vederle.</p>
  ${card(`Giocate · ${ms.length}`, table('matches', cols, ms, { sort: 'date', click: m => '#/partita/' + m.id }), { flush: true })}
  <div style="margin-top:14px">${card('Calendario', fx.length ? fx.map(f => `<div style="display:flex;gap:14px;padding:5px 0;border-bottom:1px solid var(--line)"><span style="width:110px;color:var(--text-2)">${new Date(f.date).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span><span class="pill ${f.official ? 'on' : ''}">${esc(f.typeName)}</span><span>${esc(f.home)} – ${esc(f.away)}</span></div>`).join('') : '<p class="empty">Nessuna partita in programma per questo filtro.</p>')}</div>`;
};
const tot = c => c ? (c.left || 0) + (c.middle || 0) + (c.right || 0) + (c.other || 0) + (c.specialEvents || 0) : 0;
const totG = c => c ? (c.leftGoals || 0) + (c.middleGoals || 0) + (c.rightGoals || 0) + (c.otherGoals || 0) + (c.specialEventsGoals || 0) : 0;

P.partita = id => {
  const m = D.matches.find(x => x.id == id); if (!m) return '<p class="empty">Partita non trovata.</p>';
  const R = [['mid', 'Centrocampo'], ['rdef', 'Difesa destra'], ['cdef', 'Difesa centrale'], ['ldef', 'Difesa sinistra'], ['ratt', 'Attacco destro'], ['catt', 'Attacco centrale'], ['latt', 'Attacco sinistro']];
  const mx = Math.max(...R.flatMap(([k]) => [m.ratings.us[k] || 0, m.ratings.them[k] || 0]), 1);
  const cmp = (a, b, lab, f = d1, M = mx) => { M = Math.max(M, 1); return `<span class="l"><b>${f(a)}</b><span class="hbar" style="width:${Math.min(100, a / M * 100)}%;background:${COLORS[0]}"></span></span><span class="mid">${lab}</span><span class="r"><span class="hbar" style="width:${Math.min(100, b / M * 100)}%;background:${COLORS[1]}"></span><b>${f(b)}</b></span>`; };
  const lineup = m.players.slice().sort((a, b) => a.posId - b.posId);
  const ourGoals = m.goals.filter(g => g.ours), theirGoals = m.goals.filter(g => !g.ours);
  return `<p><a href="#/partite" style="color:var(--accent)">← Partite</a></p>
  <div class="card" style="padding:16px"><div style="text-align:center;color:var(--text-2)">${esc(m.typeName)}${m.type === 1 ? ` · giornata ${m.round}` : ''} · ${new Date(m.date).toLocaleString('it-IT', { dateStyle: 'full', timeStyle: 'short' })} · ${esc(m.arena)} · ${fmt(m.crowd)} spettatori</div>
  <div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:20px;margin-top:10px"><div style="text-align:right;font-size:20px;font-weight:800">${esc(m.home)}</div><div class="score">${m.hg} – ${m.ag}</div><div style="font-size:20px;font-weight:800">${esc(m.away)}</div></div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;font-size:13px;color:var(--text-2);margin-top:6px"><div style="text-align:right">${(m.isHome ? ourGoals : theirGoals).map(g => `${esc(g.name)} ${g.min}'`).join('<br>')}</div><div>${(m.isHome ? theirGoals : ourGoals).map(g => `${esc(g.name)} ${g.min}'`).join('<br>')}</div></div></div>
  <div class="grid g2" style="margin-top:14px">
    ${card('Valutazioni per reparto', `<div class="legend" style="margin:0 0 10px"><span><i style="background:${COLORS[0]}"></i>Cagnetto United</span><span><i style="background:${COLORS[1]}"></i>${esc(m.opponent)}</span></div><div class="cmp">${R.map(([k, l]) => cmp(m.ratings.us[k] || 0, m.ratings.them[k] || 0, l)).join('')}
      </div><div class="cmp" style="margin-top:12px">${cmp(m.possession[0], 100 - m.possession[0], 'Possesso 1º t.', v => v + '%', 100)}${cmp(m.possession[1], 100 - m.possession[1], 'Possesso 2º t.', v => v + '%', 100)}
      ${cmp(tot(m.chances.us), tot(m.chances.them), 'Occasioni', v => v, Math.max(tot(m.chances.us), tot(m.chances.them)))}${cmp(totG(m.chances.us), totG(m.chances.them), 'Gol da occasione', v => v, Math.max(tot(m.chances.us), tot(m.chances.them)))}</div>
      <p class="note">Valutazioni Hattrick medie della partita (1 = disastroso, 20 = divino). Possesso in percentuale; occasioni e gol sulla stessa scala.</p>`)}
    ${card('Formazione e pagelle', table('lineup', [
      { h: 'Ruolo', k: 'posId', f: x => POS_IT[x.pos] || x.pos }, { h: 'Giocatore', k: 'name', f: x => `<a href="#/giocatore/${x.id}">${esc(x.name)}</a>${x.captain ? ' <span class="badge-off">C</span>' : ''}${x.kicker ? ' <span class="badge-off">CP</span>' : ''}` },
      { h: '★', k: 'stars', cls: 'num', f: x => x.stars >= 0 ? d1(x.stars) : '–' }, { h: 'Resist. fine', k: 'staminaEnd', cls: 'num', f: x => x.staminaEnd ? x.staminaEnd + '%' : '–' },
      { h: 'Gol', k: 'g', cls: 'num', v: x => m.goals.filter(g => g.id === x.id).length, f: x => m.goals.filter(g => g.id === x.id).length || '' },
      { h: 'Cart.', k: 'c', cls: 'c', f: x => m.cards.filter(c => c.id === x.id).map(c => c.value >= 2 ? '🟥' : '🟨').join('') }
    ], lineup, { sort: 'posId', desc: false }), { flush: true })}
  </div>`;
};

P.statistiche = () => {
  const ms = MF(), S = pstats(ms), ps = D.players;
  const rec = ms.reduce((a, m) => (a[result(m)]++, a.gf += m.gf, a.ga += m.ga, a), { V: 0, N: 0, P: 0, gf: 0, ga: 0 });
  const n = ms.length || 1, avg = k => ms.reduce((a, m) => a + (m.ratings.us[k] || 0), 0) / n;
  const ch = ms.reduce((a, m) => (a.u += tot(m.chances.us), a.ug += totG(m.chances.us), a.t += tot(m.chances.them), a.tg += totG(m.chances.them), a), { u: 0, ug: 0, t: 0, tg: 0 });
  const ser = [['mid', 'Centrocampo'], ['cdef', 'Difesa centrale'], ['catt', 'Attacco centrale']].map(([k, l], i) => ({ name: l, color: COLORS[i], points: ms.map(m => ({ x: dateIt(m.date), y: m.ratings.us[k] })) }));
  const lead = (title, key, f = v => v) => { const r = ps.map(p => ({ p, v: S[p.id]?.[key] })).filter(x => x.v).sort((a, b) => b.v - a.v).slice(0, 8); return card(title, r.length ? r.map((x, i) => `<div style="display:flex;justify-content:space-between;padding:3px 0" class="click" data-go="#/giocatore/${x.p.id}"><span><span style="color:var(--text-3);width:18px;display:inline-block">${i + 1}</span>${esc(x.p.name)}</span><b>${f(x.v)}</b></div>`).join('') : '<p class="empty">Nessun dato.</p>'); };
  return `<h1>Statistiche</h1><p class="sub">Analitiche di squadra e classifiche interne · ${compLabel()}${F.season !== 'all' ? ', stagione ' + F.season : ''}.</p>
  <div class="grid g6">${statBox('Partite', ms.length)}${statBox('V-N-P', `${rec.V}-${rec.N}-${rec.P}`, ms.length ? Math.round(rec.V / n * 100) + '% vittorie' : '')}${statBox('Gol fatti', rec.gf, d1(rec.gf / n) + ' a partita')}${statBox('Gol subiti', rec.ga, d1(rec.ga / n) + ' a partita')}${statBox('Conversione', ch.u ? Math.round(ch.ug / ch.u * 100) + '%' : '–', `${ch.ug} gol su ${ch.u} occasioni`)}${statBox('Possesso medio', ms.length ? Math.round(ms.reduce((a, m) => a + (m.possession[0] + m.possession[1]) / 2, 0) / n) + '%' : '–')}</div>
  <div class="grid g3" style="margin-top:14px">${card('Valutazioni medie', ms.length ? `<div class="attrs">${[['mid', 'Centrocampo'], ['rdef', 'Dif. destra'], ['cdef', 'Dif. centrale'], ['ldef', 'Dif. sinistra'], ['ratt', 'Att. destro'], ['catt', 'Att. centrale'], ['latt', 'Att. sinistro']].map(([k, l]) => `<span class="lab"><span>${l}</span></span><b style="font-family:var(--mono)">${d1(avg(k))}</b>`).join('')}</div>` : '<p class="empty">Nessuna partita.</p>')}
  <div class="span2">${card('Andamento valutazioni per partita', lineChart('tRat', ser, { yMin: 0 , yFmt: v => d1(v)}))}</div></div>
  <div class="grid g4" style="margin-top:14px">${lead('Gol', 'goals')}${lead('Presenze', 'apps')}${lead('Media stelle', 'avg', v => '★ ' + d1(v))}${lead('Migliore in campo', 'mvp')}</div>
  <div class="grid g2" style="margin-top:14px">${lead('Ammonizioni', 'yc')}${card('Occasioni per zona', ms.length ? `<div class="cmp">${['left', 'middle', 'right', 'other', 'specialEvents'].map(z => { const a = ms.reduce((s, m) => s + ((m.chances.us || {})[z] || 0), 0), b = ms.reduce((s, m) => s + ((m.chances.them || {})[z] || 0), 0), mx = Math.max(1, ...['left', 'middle', 'right', 'other', 'specialEvents'].flatMap(q => [ms.reduce((s, m) => s + ((m.chances.us || {})[q] || 0), 0), ms.reduce((s, m) => s + ((m.chances.them || {})[q] || 0), 0)])); return `<span class="l"><b>${a}</b><span class="hbar" style="width:${a / mx * 100}%;background:${COLORS[0]}"></span></span><span class="mid">${{ left: 'Sinistra', middle: 'Centro', right: 'Destra', other: 'Altro', specialEvents: 'Eventi speciali' }[z]}</span><span class="r"><span class="hbar" style="width:${b / mx * 100}%;background:${COLORS[1]}"></span><b>${b}</b></span>`; }).join('')}</div><div class="legend"><span><i style="background:${COLORS[0]}"></i>Cagnetto</span><span><i style="background:${COLORS[1]}"></i>Avversari</span></div>` : '<p class="empty">Nessuna partita.</p>')}</div>`;
};

P.sviluppo = () => {
  const ps = active();
  const rows = ps.map(p => { const H = D.history[p.id] || []; const f = H[0] || {}; const sum = o => Object.values(o || {}).reduce((a, b) => a + (b || 0), 0); return { p, b: breakEven(p), weeks: H.length, dSk: sum(p.skills) - sum(f.sk), dTsi: (p.tsi || 0) - (f.tsi || 0), since: f.d, ups: SKILLS.filter(([k]) => f.sk && p.skills[k] > f.sk[k]).map(([k, n]) => `${n} +${p.skills[k] - f.sk[k]}`).join(', ') }; });
  const dates = [...new Set(Object.values(D.history).flat().map(h => h.d))].sort();
  const tsiTot = dates.map(d => ({ x: dateIt(d), y: Object.values(D.history).reduce((a, H) => a + ((H.find(h => h.d === d) || {}).tsi || 0), 0) }));
  return `<h1>Sviluppo</h1><p class="sub">Crescita dei giocatori dalla prima rilevazione (lo storico ha ${dates.length} settimane).</p>
  ${card('Valore totale della rosa (TSI)', lineChart('svTsi', [{ name: 'TSI rosa', color: COLORS[0], points: tsiTot }]))}
  <div style="margin-top:14px">${card('Progressi individuali', table('dev', [
    { h: '#', k: 'num', cls: 'num', v: r => r.p.num, f: r => r.p.num }, { h: 'Giocatore', k: 'name', v: r => r.p.name, f: r => `<b>${esc(r.p.name)}</b>` }, { h: 'Età', k: 'age', cls: 'num', v: r => r.p.age, f: r => r.p.age },
    { h: 'Settimane', k: 'weeks', cls: 'num' }, { h: 'Scatti abilità', k: 'dSk', cls: 'num', f: r => r.dSk ? `<b style="color:${r.dSk > 0 ? 'var(--good)' : 'var(--bad)'}">${r.dSk > 0 ? '+' : ''}${r.dSk}</b>` : '0' },
    { h: 'Dettaglio', k: 'ups', f: r => esc(r.ups) || '<span style="color:var(--text-3)">–</span>' }, { h: 'Δ TSI', k: 'dTsi', cls: 'num', f: r => (r.dTsi > 0 ? '+' : '') + fmt(r.dTsi) },
    { h: 'Valore', k: 'mv', cls: 'num', v: r => r.b.H.length ? r.b.H[r.b.H.length - 1].mv : null, f: r => r.b.H.length ? eur(r.b.H[r.b.H.length - 1].mv) : '–' },
    { h: 'Rivalut./sett.', k: 'g3', cls: 'num', v: r => r.b.last ? r.b.last.g3 : null, f: r => r.b.last ? eur(r.b.last.g3) : '–' },
    { h: 'Stip./sett.', k: 'sal', cls: 'num', v: r => r.p.salary, f: r => eur(r.p.salary) },
    { h: 'Saldo/sett.', k: 'bal', cls: 'num', v: r => r.b.last ? r.b.last.g3 - r.b.last.sal : null, f: r => r.b.last ? `<b style="color:${r.b.last.g3 >= r.b.last.sal ? 'var(--good)' : 'var(--bad)'}">${eur(r.b.last.g3 - r.b.last.sal)}</b>` : '–' },
    { h: 'Indicazione', k: 'vk', v: r => r.b.v.k, f: r => `<span class="pill" style="border-color:${r.b.v.c};color:${r.b.v.c}" data-tip="${esc(r.b.v.t)}">${r.b.v.k}</span>` }
  ], rows, { sort: 'dSk', click: r => '#/giocatore/' + r.p.id }), { flush: true })}</div>
  <p class="note">Indicazione di mercato: confronta quanto il giocatore si rivaluta ogni settimana (mediana dei trasferimenti simili, media delle ultime 2 settimane) con quanto costa di stipendio. Servono almeno 3 rilevazioni; dettagli e grafico nella scheda del giocatore.</p>`;
};

P.classifica = () => {
  const t = D.table; const th = D.table_history;
  return `<h1>Classifica ${esc(t?.series || '')}</h1><p class="sub">Aggiornata al ${dateIt(t?.d)}.</p>
  <div class="grid g2">${card('Classifica', t ? table('tab', [
    { h: 'Pos', k: 'pos', cls: 'num' }, { h: 'Squadra', k: 'team', f: r => /Cagnetto/.test(r.team) ? `<b style="color:var(--accent)">${esc(r.team)}</b>` : esc(r.team) },
    { h: 'G', k: 'g', cls: 'num' }, { h: 'V', k: 'v', cls: 'num' }, { h: 'N', k: 'n', cls: 'num' }, { h: 'P', k: 'p', cls: 'num' }, { h: 'GF', k: 'gf', cls: 'num' }, { h: 'GS', k: 'gs', cls: 'num' }, { h: '±', k: 'diff', cls: 'num' }, { h: 'Pti', k: 'pts', cls: 'num', f: r => `<b>${r.pts}</b>` }
  ], t.rows, { sort: 'pos', desc: false }) : '<p class="empty">Nessun dato.</p>', { flush: true })}
  ${card('Posizione nel tempo', lineChart('pos', [{ name: 'Posizione', color: COLORS[0], points: th.map(x => ({ x: dateIt(x.d), y: x.pos })) }], { yMin: 1, yMax: 8, yFmt: v => Math.round(v) + 'º' }) + '<p class="note">1º in alto = meglio. Asse da 1 a 8.</p>')}</div>`;
};

P.finanze = () => {
  const f = D.finances, last = f[f.length - 1] || {};
  const wages = active().reduce((a, p) => a + (p.salary || 0), 0); const cap = Math.min(capFor(D.meta?.series) || Infinity, (last.cash || 0) / 12);
  const rows = Object.entries(last.rows || {}).filter(([k, v]) => v && !/^Totale|^Bilancio|^Contanti/.test(k));
  return `<h1>Finanze</h1><p class="sub">Regola del club: monte stipendi entro il salary cap, cassa mai sotto 100.000 €.</p>
  <div class="grid g4">${statBox('Cassa', eur(last.cash))}${statBox('Monte stipendi', eur(wages), 'a settimana')}${statBox('Salary cap', cap < Infinity ? eur(cap) : '–', 'minimo tra tetto di serie e cassa/12')}${statBox('Margine', cap < Infinity ? eur(cap - wages) : '–', cap < Infinity ? Math.round(wages / cap * 100) + '% del cap usato' : '')}</div>
  ${(() => {
    const wk = (a, b) => Math.max(1, Math.round((new Date(b) - new Date(a)) / 6048e5));
    const deltas = f.slice(1).map((x, i) => ({ x: dateIt(x.d), y: Math.round((x.cash - f[i].cash) / wk(f[i].d, x.d)), pct: (x.cash - f[i].cash) / wk(f[i].d, x.d) / (f[i].cash || 1) * 100 }));
    const l4 = deltas.slice(-4), avg = l4.length ? l4.reduce((a, b) => a + b.y, 0) / l4.length : null, avgPct = l4.length ? l4.reduce((a, b) => a + b.pct, 0) / l4.length : null;
    const trend = avg == null ? { k: 'In osservazione', c: 'var(--text-2)', t: 'servono almeno 2 rilevazioni' } : avgPct > 1 ? { k: 'In crescita', c: 'var(--good)', t: '' } : avgPct < -1 ? { k: 'In calo', c: 'var(--bad)', t: '' } : { k: 'Stabile', c: 'var(--warn)', t: '' };
    const extra = x => Object.keys(x.rows || {}).some(k => /Licenza Manager/i.test(k)) && !(x.lastWeek && x.lastWeek.income != null);
    const nExtra = f.filter(extra).length;
    const flows = f.filter(x => !extra(x)).map(x => ({ x: dateIt(x.d), inc: (x.lastWeek && x.lastWeek.income) ?? x.income, exp: (x.lastWeek && x.lastWeek.expenses) ?? x.expenses, op: (x.lastWeek && x.lastWeek.opBalance) ?? x.opBalance })).filter(x => x.inc != null);
    let cross = null; for (let i = 1; i < flows.length; i++) if (flows[i - 1].inc >= flows[i - 1].exp && flows[i].inc < flows[i].exp) cross = flows[i].x;
    return `<div class="grid g4" style="margin-top:14px">${statBox('Andamento', `<span style="color:${trend.c}">${trend.k}</span>`, trend.t || (avgPct != null ? `${avgPct > 0 ? '+' : ''}${d1(avgPct)}% a settimana (media ultime ${l4.length})` : ''))}${statBox('Crescita media', avg != null ? (avg > 0 ? '+' : '') + eur(avg) : '–', 'di cassa a settimana')}${statBox('Proiezione 4 settimane', avg != null ? eur(last.cash + avg * 4) : '–', 'se il ritmo resta questo')}${statBox('Proiezione fine stagione', avg != null ? eur(last.cash + avg * 16) : '–', '16 settimane (stagione Hattrick)')}</div>
    <div class="grid g2" style="margin-top:14px">${card('Entrate contro uscite (€ a settimana)', lineChart('fio', [{ name: 'Entrate', color: COLORS[0], points: flows.map(x => ({ x: x.x, y: x.inc })) }, { name: 'Uscite', color: COLORS[1], points: flows.map(x => ({ x: x.x, y: x.exp })) }], { yFmt: v => fmt(Math.round(v / 1000)) + 'k', markers: cross ? [{ x: cross, label: 'rottura' }] : [] }) + `<p class="note">Quando la linea arancione (uscite) supera quella blu (entrate) il club spende più di quanto incassa.${nExtra ? ` Escluse ${nExtra === 1 ? 'la settimana' : nExtra + ' settimane'} con i premi una tantum della Licenza Manager, che falserebbero il confronto.` : ''}</p>`)}
    ${card('Variazione della cassa a settimana', barChart('fdl', deltas, { yFmt: v => fmt(Math.round(v / 1000)) + 'k', label: 'variazione' }))}</div>
    <div class="grid g2" style="margin-top:14px">${card('Bilancio settimanale escluso il mercato', barChart('fop', flows.map(x => ({ x: x.x, y: x.op })), { yFmt: v => fmt(Math.round(v / 1000)) + 'k', label: 'bilancio senza trasferimenti' }) + '<p class="note">Misura se la gestione ordinaria (incassi, sponsor, stipendi, staff) sta in piedi da sola, senza contare acquisti e cessioni.</p>')}
    ${card('Voci della settimana (ultima rilevazione)', rows.length ? `<div class="attrs">${rows.map(([k, v]) => `<span>${esc(k)}</span><b style="font-family:var(--mono)">${eur(v)}</b>`).join('')}</div>` : '<p class="empty">Nessun dato.</p>')}</div>`;
  })()}
  <div class="grid g2" style="margin-top:14px">${card('Cassa nel tempo', lineChart('cash', [{ name: 'Cassa', color: COLORS[0], points: f.map(x => ({ x: dateIt(x.d), y: x.cash })) }], { yFmt: v => fmt(Math.round(v / 1000)) + 'k' }))}
  ${card('Monte stipendi nel tempo', lineChart('wag', [{ name: 'Stipendi', color: COLORS[0], points: f.map(x => ({ x: dateIt(x.d), y: x.wages })) }], { yFmt: v => fmt(Math.round(v)) + ' €' }))}</div>
`;
};

P.staff = () => {
  const st = D.staff, cur = st.current || {}, c = cur.coach || {};
  const rows = (st.coaches || []).map(x => { const ms = MF().filter(m => m.coach === x.name); const r = ms.reduce((a, m) => (a[result(m)]++, a.gf += m.gf, a.ga += m.ga, a), { V: 0, N: 0, P: 0, gf: 0, ga: 0 }); const stars = ms.flatMap(m => (m.players || []).filter(p => p.stars >= 0 && p.posId <= 113).map(p => p.stars)); return { ...x, n: ms.length, ...r, pts: ms.length ? (r.V * 3 + r.N) / ms.length : null, avgStars: stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : null }; });
  return `<h1>Staff</h1><p class="sub">Allenatori e staff tecnico, con lo storico completo. Il rendimento di ogni allenatore segue il filtro: ${compLabel()}.</p>
  <div class="grid g4">${statBox('Allenatore', esc(c.name || '–'), c.style ? 'stile ' + esc(c.style) : '')}${statBox('Livello allenatore', c.level ?? '–', `carisma ${c.lead ?? '–'}`)}${statBox('Stipendio allenatore', eur(c.salary), 'a settimana')}${statBox('Costo staff totale', eur(cur.totalCost), 'a settimana')}</div>
  <div style="margin-top:14px">${card('Allenatori nella storia del club', table('coaches', [
    { h: 'Allenatore', k: 'name', f: x => `<b>${esc(x.name)}</b>${!x.to ? ' <span class="pill on">in carica</span>' : ''}` }, { h: 'Dal', k: 'from', f: x => dateIt(x.from) }, { h: 'Al', k: 'to', f: x => x.to ? dateIt(x.to) : '–' },
    { h: 'Stile', k: 'style', f: x => esc(x.style || '') }, { h: 'Liv.', k: 'level', cls: 'num' }, { h: 'Partite', k: 'n', cls: 'num' },
    { h: 'V-N-P', k: 'V', cls: 'num', f: x => `${x.V}-${x.N}-${x.P}` }, { h: 'Gol', k: 'gf', cls: 'num', f: x => `${x.gf}-${x.ga}` },
    { h: 'Punti/gara', k: 'pts', cls: 'num', f: x => x.pts != null ? d1(x.pts) : '–' }, { h: '★ media', k: 'avgStars', cls: 'num', f: x => x.avgStars != null ? d1(x.avgStars) : '–' }
  ], rows, { sort: 'from' }), { flush: true })}</div>
  <div class="grid g2" style="margin-top:14px">${card('Staff attuale', (cur.members || []).length ? table('staffnow', [{ h: 'Nome', k: 'name' }, { h: 'Ruolo', k: 'role' }, { h: 'Liv.', k: 'level', cls: 'num' }, { h: 'Contratto fino al', k: 'until' }, { h: 'Stipendio', k: 'salary', cls: 'num', f: x => eur(x.salary) }], cur.members, { sort: 'role', desc: false }) : '<p class="empty">Nessun membro dello staff.</p>', { flush: true })}
  ${card('Storico dello staff', (st.history || []).length ? (st.history || []).slice().reverse().map(h => `<div style="padding:5px 0;border-bottom:1px solid var(--line)"><b>${dateIt(h.d)}</b> · allenatore ${esc(h.coach)} (liv. ${h.coachLevel ?? '–'}) · ${(h.members || []).map(m => esc(m.role) + ' ' + esc(m.name)).join(', ') || 'nessuno staff'} · ${eur(h.cost)}/sett.</div>`).join('') : '<p class="empty">Nessuna rilevazione.</p>')}</div>
  <p class="note">Il cambio di allenatore viene registrato alla prima rilevazione settimanale successiva: le partite giocate in quei giorni possono essere attribuite con una settimana di approssimazione.</p>`;
};

P.giovanili = () => `<h1>Cagnetto Academy</h1><p class="sub">Il vivaio del club (stadio Vivaio Arena). La giovanile non si chiude mai.</p>
  ${card(`Ragazzi · ${(D.youth || []).length}`, (D.youth || []).length ? (D.youth || []).map(y => `<div style="padding:4px 0;border-bottom:1px solid var(--line)"><a href="https://www.hattrick.org/goto.ashx?path=/Club/Players/YouthPlayer.aspx?YouthPlayerID=${y.id}" style="color:var(--text)">${esc(y.name)}</a></div>`).join('') : '<p class="empty">Nessun giocatore.</p>')}`;

// ---------------------------------------------------------------- router
function render() {
  if (!D) return;
  const [, r = 'panoramica', arg] = location.hash.split('/');
  document.querySelectorAll('.side a[data-r]').forEach(a => a.classList.toggle('on', a.dataset.r === r || (r === 'giocatore' && a.dataset.r === 'rosa') || (r === 'partita' && a.dataset.r === 'partite')));
  $('#view').innerHTML = (P[r] || P.panoramica)(arg);
  $('#side').classList.remove('open');
}
$('#fComp').addEventListener('change', e => { F.comp = e.target.value; try { localStorage.setItem('fm.comp', F.comp); } catch (_) { } render(); });
$('#fSeason').addEventListener('change', e => { F.season = e.target.value; render(); });
document.addEventListener('change', e => { if (e.target.id === 'exToggle') { F.ex = e.target.checked; render(); } });
$('#menuBtn').addEventListener('click', () => $('#side').classList.toggle('open'));
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
globalThis.__fmRender = render;
load().then(render).catch(e => { $('#view').innerHTML = `<p class="empty">Errore nel caricamento dei dati: ${esc(e.message)}</p>`; });
})();
