/* Guía TV · Movistar Plus+ y DAZN — PWA sin dependencias */
(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const main = $('#main');
  const STAR = '<svg viewBox="0 0 24 24"><path d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9L12 2.8Z"/></svg>';
  const CATS = ['Todos', 'Deportes', 'DAZN', 'Cine', 'Series', 'Docs', 'Infantil', 'Música', 'Noticias', 'TDT'];
  const TITLES = { guia: 'Guía', directo: 'Directos', favs: 'Favoritos', ajustes: 'Ajustes' };

  // ---------- Estado ----------
  const state = { index: null, chMap: new Map(), days: {}, tab: 'guia', day: null, cat: 'Todos', hour: 'now', q: '' };

  // ---------- Ajustes ----------
  const DEFAULTS = {
    mode: 'auto', theme: 'aurora', style: 'glass', radius: 'round', density: 'normal',
    font: 'system', size: 100, bold: false, logos: true, showNext: true, showBar: true, motion: true,
    startTab: 'guia', startCat: 'Todos', platform: 'all', hideEmpty: false, onlyLive: false,
    refHour: 21, alarm: 10, hidden: [], favLive: true, favSel: []
  };
  const THEMES = [
    ['aurora', 'Aurora', '#5ac8fa', '#a98bff'], ['oceano', 'Océano', '#34c7ff', '#0a84ff'],
    ['atardecer', 'Atardecer', '#ff9f0a', '#ff375f'], ['bosque', 'Bosque', '#30d158', '#00c7be'],
    ['neon', 'Neón', '#ff2bd6', '#00f0ff'], ['sakura', 'Sakura', '#ff7eb6', '#c084fc'],
    ['lava', 'Lava', '#ff453a', '#ff9f0a'], ['uva', 'Uva', '#bf5af2', '#5e5ce6'],
    ['menta', 'Menta', '#63e6be', '#4dabf7'], ['oro', 'Oro', '#ffd60a', '#ff9f0a'],
    ['electrico', 'Eléctrico', '#00a9ff', '#6fd400'], ['amarillo', 'Noche amarilla', '#f2ff00', '#222'],
    ['hielo', 'Hielo', '#a5d8ff', '#d0bfff'], ['cafe', 'Café', '#d4a373', '#5c3d2e'],
    ['grafito', 'Grafito', '#8e8e93', '#2c2c2e']
  ];
  const STYLES = [
    ['glass', 'Liquid Glass', 'Cristal translúcido'], ['crystal', 'Cristal+', 'Más transparente y brillante'],
    ['solid', 'Sólido', 'Opaco, sin desenfoque'], ['minimal', 'Minimal', 'Plano y limpio']
  ];
  const settings = loadSettings();
  function loadSettings() {
    try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('gtv.settings') || '{}') }; } catch { return { ...DEFAULTS }; }
  }
  function saveSettings() {
    try { localStorage.setItem('gtv.settings', JSON.stringify(settings)); } catch {}
  }
  const darkMQ = matchMedia('(prefers-color-scheme: light)');
  function applySettings() {
    const d = document.documentElement;
    const mode = settings.mode === 'auto' ? (darkMQ.matches ? 'light' : 'dark') : settings.mode;
    Object.assign(d.dataset, {
      mode, theme: settings.theme, style: settings.style, radius: settings.radius, density: settings.density,
      font: settings.font, bold: settings.bold ? '1' : '0', logos: settings.logos ? '1' : '0', motion: settings.motion ? '1' : '0'
    });
    d.style.setProperty('--fs', settings.size / 100);
    requestAnimationFrame(() => {
      const bg = getComputedStyle(d).getPropertyValue('--bg').trim();
      const m = document.getElementById('themeColor');
      if (m && bg) m.setAttribute('content', bg);
    });
  }
  darkMQ.addEventListener?.('change', () => settings.mode === 'auto' && applySettings());
  applySettings();

  // Favoritos: canales (ids) y seguimientos con tipo
  const FTYPES = {
    equipo: { n: 'Equipos', one: 'Equipo', ic: '⚽' },
    jugador: { n: 'Jugadores', one: 'Jugador', ic: '👤' },
    competicion: { n: 'Competiciones', one: 'Competición', ic: '🏆' },
    programa: { n: 'Programas y series', one: 'Programa', ic: '📺' }
  };
  function cleanItems(list) {
    return (list || []).map(x => typeof x === 'string' ? { t: 'programa', v: x } : x)
      .filter(x => x && x.v && FTYPES[x.t]);
  }
  function loadFavs() {
    try {
      const f = JSON.parse(localStorage.getItem('gtv.favs') || '{}');
      return { ch: new Set(f.ch || []), items: cleanItems(f.items || f.kw) };
    } catch { return { ch: new Set(), items: [] }; }
  }
  function saveFavs() {
    try { localStorage.setItem('gtv.favs', JSON.stringify({ ch: [...favs.ch], items: favs.items })); } catch {}
  }
  // Un favorito se identifica por tipo + nombre + deporte (Real Madrid fútbol ≠ Real Madrid baloncesto)
  const favId = x => `${x.t}|${norm(x.v)}|${norm(x.s || '')}`;
  const findFav = (v, t, sp) => favs.items.findIndex(x => norm(x.v) === norm(v) && (!t || x.t === t) && (sp === undefined || norm(x.s || '') === norm(sp || '')));
  function toggleFav(v, t, sp) {
    const i = findFav(v, t, sp);
    const label = v + (sp ? ` (${sp})` : '');
    if (i >= 0) { favs.items.splice(i, 1); toast(`Ya no sigues «${label}»`); }
    else { favs.items.push(sp ? { t, v, s: sp } : { t, v }); toast(`${FTYPES[t].ic} Siguiendo «${label}»`); }
    saveFavs();
    return i < 0;
  }
  // Deporte de una emisión (por género, canal o competición)
  const GENERIC = /^(deporte|deportes|programa deportes|otros deportes|sin clasificar|deporte extremo)?$/i;
  function sportOf(v, ch) {
    const g = (v.genre || '').trim();
    if (!GENERIC.test(g)) return g.charAt(0).toUpperCase() + g.slice(1);
    const h = `${ch ? ch.n : ''} ${v.comp} ${v.raw}`;
    if (/baloncesto|nba|acb|euroliga|eurocup|liga endesa/i.test(h)) return 'Baloncesto';
    if (/f[oó]rmula|\bf1\b/i.test(h)) return 'Fórmula 1';
    if (/motogp|moto2|moto3/i.test(h)) return 'Motociclismo';
    if (/golf|pga|liv/i.test(h)) return 'Golf';
    if (/tenis|atp|wta/i.test(h)) return 'Tenis';
    if (/nfl/i.test(h)) return 'Fútbol americano';
    if (/laliga|premier|liga|copa|champions|federaci|bundesliga|serie a|ligue/i.test(h)) return 'Fútbol';
    return 'Deporte';
  }
  const INDIVIDUAL = /tenis|golf|snooker|boxeo|mma|lucha|p[aá]del|atletismo|ciclismo|esqu[ií]|nataci[oó]n|dardos|ajedrez|motociclismo|f[oó]rmula/i;
  const favs = loadFavs();

  // ---------- Utilidades ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const pad = n => String(n).padStart(2, '0');
  const hm = ts => { const d = new Date(ts * 1000); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayIso = () => isoDay(new Date());
  const nowS = () => Math.floor(Date.now() / 1000);
  const dayLabel = iso => {
    const t = todayIso();
    const d = new Date(iso + 'T12:00:00');
    const diff = Math.round((d - new Date(t + 'T12:00:00')) / 864e5);
    if (diff === 0) return 'Hoy';
    if (diff === 1) return 'Mañana';
    if (diff === -1) return 'Ayer';
    const s = d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }).replace('.', '');
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
  const longDay = iso => {
    const s = new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    return dayLabel(iso) === 'Hoy' ? 'Hoy, ' + s : dayLabel(iso) === 'Mañana' ? 'Mañana, ' + s : s.charAt(0).toUpperCase() + s.slice(1);
  };

  // Convierte un programa crudo en algo presentable
  // [start, stop, title, genre, meta, synopsis]
  const ROUND = /(jornada|ronda|grupo|fase|final|semifinal|cuartos|octavos|dieciseisavos|playoff|play-off|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|gp|gran premio|carrera|etapa|partido|semana|week|d[ií]a)/i;
  const COMPRE = /^(LALIGA|Premier|Liga|NBA|NFL|NHL|MLB|Euroliga|Eurocup|Copa|Champions|Europa League|Conference|Bundesliga|Serie A|Ligue|Mundial|Fórmula|MotoGP|ACB|Supercopa|Primera|Segunda|Saudi|Eredivisie|ATP|WTA|PGA|LIV|DP World|Roland|Wimbledon|US Open|Open)/i;
  const SPORTY = /deport|f[uú]tbol|balon|baloncesto|tenis|golf|motor|rugby|hockey|ciclismo|f[oó]rmula|motociclismo|nfl|nba|esqu|atletismo|boxeo|snooker|dardos|p[aá]del|voleibol|balonmano|f[uú]tbol americano|mma|lucha/i;
  const SEASON = /\s+T\d+(\/\d+)?(\s*E\d+)?\s*$|\s+E\d+\s*$/;

  // Convierte un programa crudo en algo presentable
  // [start, stop, title, genre, meta, synopsis]
  function view(p) {
    let raw = p[2];
    const live = /^DIRECTO\b/i.test(raw);
    raw = raw.replace(/^DIRECTO\s+/i, '');
    const resumen = /^(res[uú]menes|resumen|lo mejor|highlights)\b/i.test(raw);
    const parts = raw.split(' · ').map(x => x.replace(SEASON, '').trim());
    const left = parts[0], right = parts.slice(1).join(' · ');
    let title = left, sub = right, comp = '';
    const mL = left.match(/^([^:]{2,40}):\s+(.+)$/), mR = right.match(/^([^:]{2,40}):\s+(.+)$/);
    if (mL && right && ROUND.test(mL[1])) { title = mL[2]; sub = `${right} · ${mL[1]}`; comp = right; }
    else if (mR && ROUND.test(mR[1])) { title = mR[2]; sub = `${left} · ${mR[1]}`; comp = left; }
    else if (right && COMPRE.test(right)) comp = right;
    comp = comp.replace(/^(res[uú]menes|resumen)\s+/i, '').trim();
    const sporty = !!comp || SPORTY.test(p[3] || '');
    let teams = sporty ? title.split(/\s+(?:-|@|vs\.?)\s+/i).map(x => x.trim()).filter(x => x.length > 1 && x.length < 40) : [];
    if (teams.length !== 2) teams = [];
    return { start: p[0], stop: p[1], raw: p[2], title, sub, comp, teams, genre: p[3], meta: p[4], syn: p[5], live, resumen, sporty };
  }

  // ---------- Datos ----------
  async function getJSON(url) {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status + ' ' + url);
    return r.json();
  }
  async function loadDay(day) {
    if (state.days[day]) return state.days[day];
    const v = encodeURIComponent(state.index.updated);
    const data = await getJSON(`data/${day}.json?v=${v}`);
    state.days[day] = data.p;
    return data.p;
  }
  const loadAll = () => Promise.all(state.index.days.filter(d => d >= todayIso()).map(loadDay));

  function visibleChannels() {
    const hid = new Set(settings.hidden);
    return state.index.channels.filter(c =>
      !hid.has(c.id) && (settings.platform === 'all' || c.pl === settings.platform));
  }
  function channelsFiltered() {
    let chs = visibleChannels();
    const c = state.cat;
    if (c === 'DAZN') chs = chs.filter(x => x.pl === 'DAZN');
    else if (c !== 'Todos') chs = chs.filter(x => x.c === c);
    return chs;
  }

  // ---------- Fragmentos de UI ----------
  function logo(ch, cls = '') {
    const ini = esc(ch.n.replace(/^M\+\s*/, 'M+ ').slice(0, 14));
    return ch.ic
      ? `<span class="logo ${cls}"><img loading="lazy" decoding="async" src="${esc(ch.ic)}" alt="" onerror="this.parentNode.textContent='${ini.replace(/'/g, '')}'"></span>`
      : `<span class="logo ${cls}">${ini}</span>`;
  }
  const daznTag = ch => ch.pl === 'DAZN' ? '<span class="tag dazn">DAZN</span>' : '';
  const starBtn = ch => `<span class="star ${favs.ch.has(ch.id) ? 'on' : ''}" role="button" aria-label="Favorito" data-star="${esc(ch.id)}">${STAR}</span>`;
  const loader = () => '<div class="loader"><i></i></div>';
  const empty = (t, s) => `<div class="empty"><b>${esc(t)}</b>${esc(s || '')}</div>`;

  function findAt(list, t) {
    if (!list) return -1;
    for (let i = 0; i < list.length; i++) if (list[i][0] <= t && t < list[i][1]) return i;
    for (let i = 0; i < list.length; i++) if (list[i][0] > t) return i;
    return -1;
  }

  function refTime() {
    const today = todayIso();
    if (state.day === today && state.hour === 'now') return { t: nowS(), live: true };
    const h = state.hour === 'now' ? +settings.refHour : +state.hour;
    const d = new Date(state.day + 'T00:00:00');
    d.setHours(h, 0, 0, 0);
    return { t: Math.floor(d / 1000), live: false };
  }

  // ---------- Vistas ----------
  async function renderGuia() {
    main.innerHTML = loader();
    const progs = await loadDay(state.day);
    const { t, live } = refTime();
    const chs = channelsFiltered();
    if (!chs.length) { main.innerHTML = empty('Sin canales', 'Revisa los canales ocultos o la plataforma en Ajustes.'); return; }
    let html = '';
    for (const ch of chs) {
      const list = progs[ch.i];
      const i = findAt(list, t);
      if (settings.hideEmpty && i < 0) continue;
      if (settings.onlyLive && !(i >= 0 && /^DIRECTO\b/i.test(list[i][0] <= t ? list[i][2] : ''))) continue;
      let curHtml = '<div class="p-sub">Sin programación</div>', nextHtml = '', bar = '';
      if (i >= 0) {
        const cur = view(list[i]);
        const on = cur.start <= t && t < cur.stop;
        curHtml = `<div class="p-title">${titleHtml(cur, ch)}</div><div class="p-sub">${hm(cur.start)}–${hm(cur.stop)}${cur.sub ? ' · ' + compHtml(cur, cur.sub) : cur.genre ? ' · ' + esc(cur.genre) : ''}</div>`;
        if (live && on && settings.showBar) bar = `<div class="bar"><i style="width:${Math.min(100, ((t - cur.start) / (cur.stop - cur.start)) * 100).toFixed(1)}%"></i></div>`;
        const nx = list[i + 1];
        if (nx && settings.showNext) { const n = view(nx); nextHtml = `<div class="p-next">${hm(n.start)} <b>${esc(n.title)}</b></div>`; }
        if (cur.live && on && live) curHtml = curHtml.replace('<div class="p-title">', '<div class="p-title"><span class="tag live">DIRECTO</span> ');
      }
      html += `<button class="card" data-ch="${ch.i}">${logo(ch)}<div class="body"><div class="ch-row"><span class="ch-name">${esc(ch.n)}</span>${daznTag(ch)}</div>${curHtml}${bar}${nextHtml}</div>${starBtn(ch)}</button>`;
    }
    main.innerHTML = html || empty(settings.onlyLive ? 'Ningún directo ahora' : 'Sin programación', settings.onlyLive ? 'Desactiva «Solo directos» en Ajustes para ver todo.' : '');
  }

  // Agrupa eventos con el mismo título y hora emitidos en varios canales
  function groupEvents(items) {
    const map = new Map();
    for (const { v, ch, m } of items) {
      const k = v.start + '|' + norm(v.title);
      if (!map.has(k)) map.set(k, { v, chs: [], m });
      const g = map.get(k);
      if (!g.chs.includes(ch)) g.chs.push(ch);
    }
    return [...map.values()].sort((a, b) => a.v.start - b.v.start || a.v.title.localeCompare(b.v.title));
  }

  function eventCard(g, showDay = false) {
    const { v, chs } = g;
    const n = nowS();
    const on = v.start <= n && n < v.stop;
    const chHtml = chs.map(c => `<span class="${c.pl === 'DAZN' ? 'dazn' : ''}">${c.ic ? imgTag(c.ic, 'chl') : ''}${esc(c.n)}</span>`).join('');
    const data = esc(JSON.stringify({ c: chs[0].i, s: v.start }));
    return `<button class="card ev ${on ? 'now' : ''}" data-ev='${data}'>
      <div class="time"><b>${hm(v.start)}</b><span>${showDay ? esc(dayLabel(isoDay(new Date(v.start * 1000)))) : hm(v.stop)}</span></div>
      <div class="body">
        ${on ? (v.live ? '<span class="tag live">EN DIRECTO</span>' : '<span class="tag now">AHORA</span>') : ''}
        ${!v.live && v.sporty && (v.resumen || v.teams.length) ? `<span class="tag rep">${v.resumen ? 'RESUMEN' : 'REPETICIÓN'}</span>` : ''}
        ${g.m && g.m.t ? `<span class="tag fav">${FTYPES[g.m.t].ic} ${esc(g.m.v)}</span>` : ''}
        <div class="p-title">${titleHtml(v, chs[0])}</div>
        <div class="p-sub">${v.sub ? compHtml(v, v.sub) : esc(v.genre || '')}</div>
        <div class="chs">${chHtml}</div>
      </div></button>`;
  }

  async function renderDirecto() {
    main.innerHTML = loader();
    const progs = await loadDay(state.day);
    const items = [];
    const n = nowS();
    for (const ch of channelsFiltered()) {
      for (const p of progs[ch.i] || []) {
        if (!/^DIRECTO\b/i.test(p[2])) continue;
        const v = view(p);
        if (isoDay(new Date(v.start * 1000)) !== state.day) continue;
        items.push({ v, ch });
      }
    }
    const groups = groupEvents(items);
    if (!groups.some(g => g.v.stop > n)) { main.innerHTML = empty('No quedan directos', 'Prueba con otro día o categoría.'); return; }
    const live = groups.filter(g => g.v.start <= n && n < g.v.stop);
    const later = groups.filter(g => g.v.stop > n && !(g.v.start <= n));
    const past = groups.filter(g => g.v.stop <= n);
    let html = '';
    if (live.length) html += `<div class="section-h">Ahora</div>` + live.map(g => eventCard(g)).join('');
    if (later.length) html += `<div class="section-h">${state.day === todayIso() ? 'Más tarde' : esc(longDay(state.day))}</div>` + later.map(g => eventCard(g)).join('');
    main.innerHTML = html;
  }

  // Devuelve el favorito que coincide con el programa (o null)
  const reEsc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Nombre de equipo sin siglas de club, para que «Real Madrid» no incluya «Real Madrid Castilla»
  const CLUB = new Set(['fc', 'cf', 'cd', 'rcd', 'ud', 'sd', 'ca', 'rc', 'club', 'sad', 'ac', 'afc', 'sc', 'bc', 'ssc', 'as']);
  const teamKey = t => norm(t).replace(/[^a-z0-9ñ ]/g, ' ').split(/\s+/).filter(w => w && !CLUB.has(w)).join(' ');
  function prepFav(x) {
    const k = norm(x.v);
    return { ...x, k, tk: teamKey(x.v), re: new RegExp('(^|[^a-z0-9ñ])' + reEsc(k) + '($|[^a-z0-9ñ])') };
  }
  function matchFav(v, list, ch) {
    const raw = norm(v.raw), teams = v.teams.map(norm), comp = norm(v.comp);
    let sp = null;
    return list.find(x => {
      if (x.s) { sp = sp || norm(sportOf(v, ch)); if (sp !== norm(x.s)) return false; }
      if (x.t === 'equipo') return teams.length ? teams.some(t => teamKey(t) === x.tk) : x.re.test(raw);
      if (x.t === 'jugador') return teams.length ? teams.some(t => x.re.test(t)) : x.re.test(raw);
      if (x.t === 'competicion') return x.re.test(comp) || x.re.test(raw);
      return raw.includes(x.k);
    }) || null;
  }

  // ---- Búsqueda: coincide con cualquier letra, en cualquier orden, y tolera erratas ----
  function lev1(a, b) { // ¿distancia de edición <= 1?
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, d = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++d > 1) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
    }
    return d + (a.length - i) + (b.length - j) <= 1;
  }
  function subseq(q, hay) { // letras de q en orden y cerca unas de otras dentro de hay
    const maxSpan = q.length * 2 + 2;
    for (let s0 = hay.indexOf(q[0]); s0 >= 0; s0 = hay.indexOf(q[0], s0 + 1)) {
      let i = 1, j = s0 + 1;
      for (; j < hay.length && i < q.length && j - s0 < maxSpan; j++) if (hay[j] === q[i]) i++;
      if (i === q.length) return true;
    }
    return false;
  }
  // Puntuación: 3 frase exacta, 2 todas las palabras, 1 aproximada, 0 nada
  function scoreSearch(q, toks, hay, words) {
    if (hay.includes(q)) return hay.startsWith(q) || hay.includes(' ' + q) ? 3.5 : 3;
    if (toks.length > 1 && toks.every(t => hay.includes(t))) return 2;
    const fuzzyTok = t => hay.includes(t) || (t.length >= 4 && words.some(w => lev1(t, w.slice(0, t.length)) || lev1(t, w)));
    if (toks.every(fuzzyTok)) return 1.5;
    const compact = q.replace(/\s+/g, '');
    if (compact.length >= 3 && subseq(compact, hay.replace(/\s+/g, ''))) return 1;
    return 0;
  }

  async function upcoming(filterFn, limit) {
    await loadAll();
    const n = nowS();
    const items = [];
    for (const day of state.index.days) {
      if (day < todayIso()) continue;
      const progs = state.days[day];
      for (const ch of visibleChannels()) {
        for (const p of progs[ch.i] || []) {
          if (p[1] <= n) continue;
          if (isoDay(new Date(p[0] * 1000)) !== day && p[0] > n) continue; // evita duplicados entre días
          const v = view(p);
          const m = filterFn(v, ch);
          if (m) items.push({ v, ch, m });
        }
      }
    }
    return groupEvents(items).slice(0, limit);
  }

  function byDay(groups) {
    let html = '', last = '';
    for (const g of groups) {
      const d = isoDay(new Date(g.v.start * 1000));
      if (d !== last) { html += `<div class="section-h">${esc(longDay(d))}</div>`; last = d; }
      html += eventCard(g);
    }
    return html;
  }

  let favJump = false;

  // Favoritos: una sola lista (canales, equipos, jugadores, competiciones y programas).
  // Sin marcar ninguno → emisiones de todos. Marcando uno o varios → solo de esos.
  async function renderFavs() {
    const favChs = state.index.channels.filter(c => favs.ch.has(c.id));
    const entries = [
      ...favChs.map(c => ({ key: 'ch:' + c.id, ch: c })),
      ...favs.items.map((x, i) => ({ key: 'it:' + favId(x), it: x, i }))
    ];
    const sel = new Set(settings.favSel.filter(k => entries.some(e => e.key === k)));
    if (sel.size !== settings.favSel.length) { settings.favSel = [...sel]; saveSettings(); }

    if (!entries.length) {
      main.innerHTML = `<div class="kw-box glass"><p>Busca arriba un equipo, jugador, competición, programa o canal y toca <b>＋</b> o ⭐ para añadirlo aquí.</p></div>`
        + empty('Aún no tienes favoritos', '');
      return;
    }

    const order = { equipo: 1, jugador: 2, competicion: 3, programa: 4 };
    entries.sort((a, b) => (a.ch ? 0 : order[a.it.t]) - (b.ch ? 0 : order[b.it.t]));
    const rows = entries.map(e => {
      const on = sel.has(e.key);
      const ic = e.ch ? logo(e.ch, 'sm') : entIcon(e.it.v, e.it.t, e.it.s || '');
      const name = e.ch ? e.ch.n : e.it.v;
      const sub = e.ch ? `Canal · ${e.ch.pl === 'DAZN' ? 'DAZN' : 'Movistar Plus+'}` : `${FTYPES[e.it.t].one}${e.it.s ? ' · ' + e.it.s : ''}`;
      const del = e.ch ? `data-delch="${esc(e.ch.id)}"` : `data-delfav="${e.i}"`;
      return `<div class="ent fav-ent ${on ? 'on' : ''}" data-fsel="${esc(e.key)}"><span class="check">${on ? '✓' : ''}</span>${ic}<span class="lbl">${esc(name)}<small>${esc(sub)}</small></span><button class="del" ${del} aria-label="Quitar">×</button></div>`;
    }).join('');
    const html = `<div class="section-h">Mis favoritos <span class="hint">· ${sel.size ? `${sel.size} marcado${sel.size > 1 ? 's' : ''}` : 'marca los que quieras ver'}</span></div>
      <div class="group">${rows}</div>
      <p class="note">Para añadir más, usa el buscador de arriba.</p>`;

    const selChs = favChs.filter(c => sel.has('ch:' + c.id));
    const selIts = favs.items.filter(x => sel.has('it:' + favId(x)));
    const onlyChs = sel.size && !selIts.length;
    const title = !sel.size ? 'Emisiones de todos tus favoritos' : sel.size === 1
      ? (selChs[0] ? `Programación de ${esc(selChs[0].n)}` : `${esc(selIts[0].v)}${selIts[0].s ? ' · ' + esc(selIts[0].s) : ''}`)
      : 'Emisiones de los marcados';
    const bar = `<div class="chips" style="margin:0 0 6px">
      ${onlyChs ? '' : `<button class="chip ${settings.favLive ? 'on live-chip' : ''}" data-favlive="1">🔴 Solo en directo</button>`}
      ${sel.size ? `<button class="chip" data-fselclear="1">✕ Desmarcar todo</button>` : ''}</div>`;
    const head = `<div class="section-h" id="favRes">${title}</div>` + bar;
    main.innerHTML = html + head + loader();

    const items = (sel.size ? selIts : favs.items).map(prepFav);
    const chIds = new Set((sel.size ? selChs : favChs).map(c => c.id));
    const groups = await upcoming((v, ch) => {
      // Canal marcado: toda su programación. Sin marcar nada: solo sus directos.
      if (chIds.has(ch.id) && (sel.size || v.live)) return true;
      return (!settings.favLive || v.live) && matchFav(v, items, ch);
    }, 300);
    if (state.tab !== 'favs' || state.q) return;
    main.innerHTML = html + head + (groups.length ? byDay(groups) : empty(settings.favLive && !onlyChs ? 'Ningún directo próximo' : 'Nada programado',
      settings.favLive && !onlyChs ? 'Quita «Solo en directo» para ver también repeticiones y resúmenes.' : 'No hay emisiones en los próximos días.'));
    if (favJump) { favJump = false; $('#favRes')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  }

  function bindKwForm() {
    const f = $('#kwForm');
    if (!f) return;
    f.onsubmit = e => {
      e.preventDefault();
      const v = $('#kwIn').value.trim();
      if (!v) return;
      if (findFav(v) < 0) toggleFav(v, favAddType); else toast(`Ya sigues «${v}»`);
      renderFavs();
    };
  }

  function openChannelPicker() {
    const row = ch => `<div class="ch-toggle" data-pick="${esc(ch.n.toLowerCase())}">${logo(ch)}<span class="lbl">${esc(ch.n)}${ch.pl === 'DAZN' ? ' <span class="tag dazn">DAZN</span>' : ''}</span>${starBtn(ch)}</div>`;
    openSheet(`<div class="sh-head"><div class="body"><h2>Canales favoritos</h2><div class="sub">Toca la ⭐ de los que quieras</div></div></div>
      <label class="search" style="margin-top:0"><input id="pickQ" type="search" placeholder="Buscar canal…" autocomplete="off"><button type="button" class="x-clear" data-xclear="1" aria-label="Borrar" hidden><svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm-3.3 5.3-1.4 1.4 3.3 3.3-3.3 3.3 1.4 1.4 3.3-3.3 3.3 3.3 1.4-1.4-3.3-3.3 3.3-3.3-1.4-1.4-3.3 3.3-3.3-3.3Z"/></svg></button></label>
      <div class="group" style="padding:0 10px">${visibleChannels().map(row).join('')}</div>`);
    $('#pickQ').addEventListener('input', e => {
      const q = norm(e.target.value);
      document.querySelectorAll('[data-pick]').forEach(r => (r.hidden = q && !norm(r.dataset.pick).includes(q)));
    });
  }

  // Índice de búsqueda (se construye una vez con todos los días cargados)
  let searchIdx = null, searchLive = false;
  const cleanHay = x => norm(x).replace(/[^a-z0-9ñ+ ]/g, ' ').replace(/\s+/g, ' ').trim();
  async function getSearchIdx() {
    await loadAll();
    const key = Object.keys(state.days).length + settings.platform + settings.hidden.length;
    if (searchIdx && searchIdx.key === key) return searchIdx;
    const rows = [], ents = new Map();
    const n = nowS();
    const addEnt = (name, t, live, sport, comp) => {
      name = name.replace(/\s+/g, ' ').trim();
      if (name.length < 2 || name.length > 45 || /^\d/.test(name) || name.includes(':')) return;
      const k = t + '|' + norm(name) + '|' + norm(sport);
      const e = ents.get(k) || { name, t, sport, n: 0, live: 0, comps: new Map(), hay: cleanHay(name) };
      e.n++; if (live) e.live++;
      if (comp) e.comps.set(comp, (e.comps.get(comp) || 0) + 1);
      ents.set(k, e);
    };
    for (const day of state.index.days) {
      if (day < todayIso() || !state.days[day]) continue;
      for (const ch of visibleChannels()) {
        for (const p of state.days[day][ch.i] || []) {
          if (p[1] <= n) continue;
          if (isoDay(new Date(p[0] * 1000)) !== day && p[0] > n) continue;
          const v = view(p);
          const hay = cleanHay(`${p[2]} ${p[3]} ${ch.n}`);
          rows.push({ p, v, ch, hay, words: hay.split(' ') });
          if (v.sporty) {
            const indiv = INDIVIDUAL.test(`${v.genre} ${v.sub}`);
            const sport = sportOf(v, ch);
            v.teams.forEach(t => addEnt(t, indiv ? 'jugador' : 'equipo', v.live, sport, v.comp));
            if (v.comp) addEnt(v.comp, 'competicion', v.live, sport, '');
          }
        }
      }
    }
    searchIdx = { key, rows, ents: [...ents.values()] };
    return searchIdx;
  }

  const favBtn = (name, t, sp) => {
    const on = findFav(name, t, sp || '') >= 0;
    return `<button class="fav-btn ${on ? 'on' : ''}" data-addfav="${esc(name)}" data-ftype="${t}" data-sport="${esc(sp || '')}" aria-label="Seguir">${on ? '✓' : '＋'}</button>`;
  };
  const SPORT_IC = { 'Fútbol': '⚽', 'Baloncesto': '🏀', 'Tenis': '🎾', 'Golf': '⛳', 'Fórmula 1': '🏎️', 'Motociclismo': '🏍️', 'Motor': '🏁', 'Rugby': '🏉', 'Fútbol americano': '🏈', 'Balonmano': '🤾', 'Ciclismo': '🚴', 'Hockey': '🏒', 'Hockey hielo': '🏒', 'Esquí alpino': '⛷️', 'Atletismo': '🏃', 'Boxeo': '🥊', 'Pádel': '🎾', 'Voleibol': '🏐', 'Natación': '🏊' };
  const sportIc = sp => SPORT_IC[sp] || '🏅';

  // ---------- Escudos y logos (data/logos.json, generado por la actualización automática) ----------
  let LOGOS = { teams: {}, comps: {} };
  const LOGO_SKIP = new Set(['fc', 'cf', 'cd', 'rcd', 'ud', 'sd', 'ca', 'rc', 'club', 'sad', 'ac', 'afc', 'sc', 'bc', 'ssc', 'as', 'de', 'del', 'la', 'el']);
  const logoKey = n => norm(n).replace(/[^a-z0-9ñ ]/g, ' ').split(/\s+/).filter(w => w && !LOGO_SKIP.has(w)).join(' ');
  const crestUrl = (name, sport) => LOGOS.teams[norm(sport || '') + '|' + logoKey(name)] || '';
  const compUrl = name => (name && LOGOS.comps[logoKey(name)]) || '';
  const imgTag = (u, cls) => u ? `<img class="${cls}" src="${esc(u)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : '';
  // Título con el escudo delante de cada equipo
  function titleHtml(v, ch) {
    if (!v.teams.length) return esc(v.title);
    const sp = sportOf(v, ch);
    const sep = (v.title.match(/\s+(-|@|vs\.?)\s+/i) || [, '-'])[1];
    return v.teams.map(t => `${imgTag(crestUrl(t, sp), 'tc')}${esc(t)}`).join(` ${esc(sep)} `);
  }
  // Texto con el logo de la competición delante
  const compHtml = (v, text) => (text ? imgTag(compUrl(v.comp), 'cl') : '') + esc(text);
  // Icono de un equipo / competición (escudo si lo hay, si no el emoji)
  function entIcon(name, t, sport) {
    const u = t === 'equipo' ? crestUrl(name, sport) : t === 'competicion' ? compUrl(name) : '';
    return u ? `<span class="ic crest"><img src="${esc(u)}" alt="" loading="lazy" onerror="this.parentNode.textContent='${(t === 'competicion' ? '🏆' : sportIc(sport))}'"></span>`
      : `<span class="ic">${(t === 'equipo' || t === 'jugador') && sport ? sportIc(sport) : FTYPES[t].ic}</span>`;
  }

  async function renderSearch() {
    const raw = state.q.trim();
    const q = cleanHay(raw);
    if (!q) return;
    if (!searchIdx) main.innerHTML = loader();
    const idx = await getSearchIdx();
    if (state.q.trim() !== raw) return; // cambió mientras cargaba
    const toks = q.split(' ');

    // Equipos, jugadores y competiciones que coinciden
    const entHits = [];
    for (const e of idx.ents) {
      const sc = scoreSearch(q, toks, e.hay, e.hay.split(' '));
      if (sc) entHits.push({ e, sc });
    }
    const bestE = entHits.length ? Math.max(...entHits.map(h => h.sc)) : 0;
    const strong = entHits.filter(h => h.sc >= 2);
    const ents = (strong.length >= 10 || (strong.length && q.length < 5) ? strong : entHits.filter(h => h.sc >= 1.5 || q.length >= 5)).sort((a, b) => b.sc - a.sc || b.e.n - a.e.n);
    // Canales
    const chs = visibleChannels().map(c => ({ c, sc: scoreSearch(q, toks, cleanHay(c.n), cleanHay(c.n).split(' ')) })).filter(x => x.sc).sort((a, b) => b.sc - a.sc).slice(0, 15);

    // Emisiones
    const hits = [];
    for (const r of idx.rows) {
      if (searchLive && !r.v.live) continue;
      const sc = scoreSearch(q, toks, r.hay, r.words);
      if (sc) hits.push({ sc, r });
    }
    const best = hits.length ? Math.max(...hits.map(h => h.sc)) : 0;
    const keep = hits.filter(h => best >= 2 ? h.sc >= 2 : true);
    keep.sort((a, b) => a.r.p[0] - b.r.p[0]);
    const groups = groupEvents(keep.slice(0, 600).map(h => ({ v: h.r.v, ch: h.r.ch }))).slice(0, 200);

    let html = '';
    const section = (k, list) => {
      if (!list.length) return '';
      const o = FTYPES[k], show = list.slice(0, 10), more = list.slice(10, 50);
      const row = h => {
        const seen = new Set(), comps = [...h.e.comps.entries()].sort((a, b) => b[1] - a[1]).map(c => c[0]).filter(c => !seen.has(norm(c)) && seen.add(norm(c))).slice(0, 2).join(', ');
        return `<div class="ent">${entIcon(h.e.name, k, h.e.sport)}<span class="lbl">${esc(h.e.name)}<small><b>${esc(h.e.sport)}</b>${comps ? ' · ' + esc(comps) : ''}</small><small>${h.e.n} ${h.e.n === 1 ? 'emisión' : 'emisiones'}${h.e.live ? ` · ${h.e.live} en directo` : ''}</small></span>${favBtn(h.e.name, k, h.e.sport)}</div>`;
      };
      return `<div class="section-h">${o.ic} ${o.n}</div><div class="group">${show.map(row).join('')}${more.length ? `<details class="more"><summary>Ver ${more.length} más</summary>${more.map(row).join('')}</details>` : ''}</div>`;
    };
    for (const k of ['equipo', 'jugador', 'competicion']) html += section(k, ents.filter(h => h.e.t === k));
    if (chs.length) html += `<div class="section-h">📡 Canales</div><div class="group">${chs.map(({ c }) =>
      `<div class="ent" data-ch="${c.i}">${logo(c, 'sm')}<span class="lbl">${esc(c.n)}<small>${c.pl === 'DAZN' ? 'DAZN' : 'Movistar Plus+'} · ${esc(c.c)}</small></span>${starBtn(c)}</div>`).join('')}</div>`;
    html += `<div class="section-h">📺 Seguir «${esc(raw)}» como programa <span style="float:right">${favBtn(raw, 'programa', '')}</span></div>`;
    html += `<div class="section-h">Emisiones</div><div class="chips" style="margin:0 0 6px"><button class="chip ${searchLive ? 'on live-chip' : ''}" data-searchlive="1">🔴 Solo en directo</button></div>`;
    html += groups.length ? byDay(groups) : empty('Sin emisiones', searchLive ? `No hay directos con «${raw}». Quita el filtro para ver todo.` : `No hay nada parecido a «${raw}» en los próximos días.`);
    main.innerHTML = html;
  }

  // ---------- Pantalla de ajustes ----------
  const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) =>
    `<button class="${String(settings[key]) === String(v) ? 'on' : ''}" data-set="${key}" data-val="${v}">${esc(l)}</button>`).join('')}</div>`;
  const sw = (key, label, hint) => `<label class="row"><span class="lbl">${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span><input type="checkbox" class="switch" data-set="${key}" ${settings[key] ? 'checked' : ''}></label>`;
  const sel = (key, label, opts) => `<label class="row"><span class="lbl">${esc(label)}</span><select class="sel" data-set="${key}">${opts.map(([v, l]) =>
    `<option value="${v}" ${String(settings[key]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;

  function renderSettings() {
    const hours = Array.from({ length: 24 }, (_, h) => [h, pad(h) + ':00']);
    const hiddenN = settings.hidden.length;
    const total = state.index.channels.length;
    const up = new Date(state.index.updated);
    main.innerHTML = `
      <div class="section-h">Apariencia</div>
      <div class="group">
        <div class="block"><span class="lbl">Modo</span>${seg('mode', [['auto', 'Auto'], ['light', 'Claro'], ['dark', 'Oscuro'], ['black', 'Negro']])}</div>
        <div class="block"><span class="lbl">Tema de color</span><div class="swatches">${THEMES.map(([id, n, a, b]) =>
          `<button class="sw ${settings.theme === id ? 'on' : ''}" data-set="theme" data-val="${id}"><i style="background:linear-gradient(135deg,${a},${b})"></i>${esc(n)}</button>`).join('')}</div></div>
        <div class="block"><span class="lbl">Estilo</span><div class="styles">${STYLES.map(([id, n, d]) =>
          `<button class="st ${settings.style === id ? 'on' : ''}" data-set="style" data-val="${id}"><div class="demo"><b></b></div>${esc(n)}<small>${esc(d)}</small></button>`).join('')}</div></div>
        <div class="block"><span class="lbl">Esquinas</span>${seg('radius', [['round', 'Redondas'], ['soft', 'Suaves'], ['square', 'Rectas']])}</div>
        <div class="block"><span class="lbl">Densidad</span>${seg('density', [['compact', 'Compacta'], ['normal', 'Normal'], ['comfy', 'Amplia']])}</div>
        ${sw('motion', 'Animaciones', 'Transiciones y efectos de movimiento')}
      </div>

      <div class="section-h">Texto</div>
      <div class="group">
        <div class="block"><span class="lbl">Tamaño de letra · <b id="sizeVal">${settings.size}%</b></span>
          <div class="range-row"><span class="a">A</span><input type="range" class="range" min="80" max="150" step="5" value="${settings.size}" data-set="size"><span class="b">A</span></div>
          <div class="preview"><div class="p-title">Real Madrid - FC Barcelona</div><div class="p-sub">21:00–23:00 · LALIGA EA SPORTS</div></div>
        </div>
        <div class="block"><span class="lbl">Tipo de letra</span>${seg('font', [['system', 'Sistema'], ['rounded', 'Redonda'], ['serif', 'Serif'], ['mono', 'Mono']])}</div>
        ${sw('bold', 'Texto en negrita')}
      </div>

      <div class="section-h">Guía</div>
      <div class="group">
        <div class="block"><span class="lbl">Plataformas</span>${seg('platform', [['all', 'Todas'], ['M+', 'Movistar+'], ['DAZN', 'DAZN']])}</div>
        <button class="row" data-open="channels"><span class="lbl">Canales visibles</span><span class="val">${total - hiddenN} de ${total}</span><span class="chev">›</span></button>
        ${sw('logos', 'Mostrar logos de canales')}
        ${sw('showNext', 'Mostrar lo siguiente', 'El programa que viene después')}
        ${sw('showBar', 'Barra de progreso')}
        ${sw('hideEmpty', 'Ocultar canales sin programación')}
        ${sw('onlyLive', 'Solo directos en la guía', 'Muestra solo canales que emiten en directo')}
        ${sel('refHour', 'Hora al ver otros días', hours)}
      </div>

      <div class="section-h">Al abrir la app</div>
      <div class="group">
        ${sel('startTab', 'Pestaña de inicio', [['guia', 'Guía'], ['directo', 'Directos'], ['favs', 'Favoritos']])}
        ${sel('startCat', 'Categoría de inicio', CATS.map(c => [c, c]))}
      </div>

      <div class="section-h">Calendario</div>
      <div class="group">
        ${sel('alarm', 'Aviso antes de empezar', [[0, 'Sin aviso'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [30, '30 min'], [60, '1 hora']])}
      </div>

      <div class="section-h">Favoritos</div>
      <div class="group">
        <div class="row"><span class="lbl">${favs.ch.size} canales · ${favs.items.length} seguimientos</span></div>
        <button class="row" data-act="export"><span class="lbl">Copiar copia de seguridad</span><span class="chev">›</span></button>
        <button class="row" data-act="import"><span class="lbl">Restaurar copia</span><span class="chev">›</span></button>
        <button class="row" data-act="clearFavs"><span class="lbl" style="color:var(--live)">Borrar todos los favoritos</span></button>
      </div>
      <p class="note">La copia de seguridad incluye favoritos y ajustes. Sirve para pasarlos a otro móvil.</p>

      <div class="section-h">Datos</div>
      <div class="group">
        <div class="row"><span class="lbl">Guía actualizada<small>${esc(up.toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }))}</small></span></div>
        <button class="row" data-act="refresh"><span class="lbl">Recargar guía ahora</span><span class="chev">›</span></button>
        <button class="row" data-act="reset"><span class="lbl" style="color:var(--live)">Restablecer ajustes</span></button>
      </div>
      <p class="note">Programación de Movistar Plus+ y DAZN España a partir de la guía pública EPG dobleM. Se actualiza cada 4 horas.</p>`;
  }

  function setSetting(key, val) {
    if (typeof DEFAULTS[key] === 'number') val = +val;
    if (typeof DEFAULTS[key] === 'boolean') val = !!val;
    settings[key] = val;
    saveSettings();
    applySettings();
  }

  function openChannelManager() {
    const hid = new Set(settings.hidden);
    const groups = {};
    for (const ch of state.index.channels) (groups[ch.pl === 'DAZN' ? 'DAZN' : ch.c] ||= []).push(ch);
    let html = `<div class="sh-head"><div class="body"><h2>Canales visibles</h2><div class="sub">Desmarca los que no quieras ver</div></div></div>
      <div class="actions" style="margin-bottom:10px"><button class="btn ghost" data-act="showAll">Mostrar todos</button><button class="btn ghost" data-act="hideAll">Ocultar todos</button></div>`;
    for (const [g, list] of Object.entries(groups)) {
      html += `<div class="section-h">${esc(g)}</div><div class="group" style="padding:0 10px">` + list.map(ch =>
        `<label class="ch-toggle">${logo(ch)}<span class="lbl">${esc(ch.n)}</span><input type="checkbox" class="switch" data-hide="${esc(ch.id)}" ${hid.has(ch.id) ? '' : 'checked'}></label>`).join('') + '</div>';
    }
    openSheet(html);
  }

  async function doAction(act) {
    if (act === 'export') {
      const data = JSON.stringify({ app: 'guiatv', favs: { ch: [...favs.ch], items: favs.items }, settings });
      try { await navigator.clipboard.writeText(data); toast('Copia guardada en el portapapeles'); }
      catch { prompt('Copia este texto y guárdalo:', data); }
    } else if (act === 'import') {
      const txt = prompt('Pega aquí tu copia de seguridad:');
      if (!txt) return;
      try {
        const o = JSON.parse(txt);
        if (o.favs) { favs.ch = new Set(o.favs.ch || []); favs.items = cleanItems(o.favs.items || o.favs.kw); saveFavs(); }
        if (o.settings) { Object.assign(settings, DEFAULTS, o.settings); saveSettings(); applySettings(); }
        toast('Copia restaurada'); render();
      } catch { toast('Ese texto no es una copia válida'); }
    } else if (act === 'clearFavs') {
      if (!confirm('¿Borrar todos los canales favoritos y seguimientos?')) return;
      favs.ch.clear(); favs.items = []; saveFavs(); toast('Favoritos borrados'); render();
    } else if (act === 'reset') {
      if (!confirm('¿Volver a los ajustes por defecto? Tus favoritos no se borran.')) return;
      Object.keys(settings).forEach(k => delete settings[k]);
      Object.assign(settings, DEFAULTS, { hidden: [] }); saveSettings(); applySettings(); toast('Ajustes restablecidos'); render();
    } else if (act === 'refresh') {
      try { const keys = await caches.keys(); await Promise.all(keys.filter(k => k.endsWith('-data')).map(k => caches.delete(k))); } catch {}
      location.reload();
    } else if (act === 'pickChannels') {
      openChannelPicker();
    } else if (act === 'showAll' || act === 'hideAll') {
      settings.hidden = act === 'showAll' ? [] : state.index.channels.map(c => c.id);
      saveSettings();
      document.querySelectorAll('[data-hide]').forEach(i => (i.checked = act === 'showAll'));
    }
  }

  // ---------- Hojas ----------
  function openSheet(html) {
    $('#sheetBody').innerHTML = html;
    $('#sheetWrap').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() {
    $('#sheetWrap').hidden = true;
    document.body.style.overflow = '';
    if (state.tab === 'ajustes') renderSettings();
    else if (state.tab === 'favs' && !state.q) renderFavs();
  }

  async function openChannel(idx) {
    const ch = state.chMap.get(idx);
    const day = state.tab === 'guia' ? state.day : todayIso();
    const progs = await loadDay(day);
    const list = progs[idx] || [];
    const n = nowS();
    let html = `<div class="sh-head">${logo(ch)}<div class="body"><h2>${esc(ch.n)}</h2><div class="sub">${esc(longDay(day))} · ${ch.pl === 'DAZN' ? 'DAZN' : 'Movistar Plus+'}</div></div>${starBtn(ch)}</div>`;
    html += list.map(p => {
      const v = view(p);
      const cls = v.stop <= n ? 'past' : v.start <= n ? 'cur' : '';
      return `<button class="slot ${cls}" data-ev='${esc(JSON.stringify({ c: idx, s: v.start }))}'><span class="t">${hm(v.start)}</span><span class="body"><span class="p-title" style="font-size:15px">${v.live ? '<span class="tag live">DIRECTO</span> ' : ''}${titleHtml(v, ch)}</span><span class="p-sub">${v.sub ? compHtml(v, v.sub) : esc(v.genre || '')}</span></span></button>`;
    }).join('') || empty('Sin programación');
    openSheet(html);
    const cur = $('.slot.cur', $('#sheet'));
    if (cur) cur.scrollIntoView({ block: 'center' });
  }

  async function openEvent(c, s) {
    const ch = state.chMap.get(c);
    const day = isoDay(new Date(s * 1000));
    const progs = await loadDay(day).catch(() => ({}));
    let p = (progs[c] || []).find(x => x[0] === s);
    if (!p) for (const d of Object.values(state.days)) { p = (d[c] || []).find(x => x[0] === s); if (p) break; }
    if (!p) return;
    const v = view(p);
    // Otros canales que emiten lo mismo
    const also = [];
    for (const other of state.index.channels) {
      if (other.i === c) continue;
      for (const d of Object.values(state.days)) {
        if ((d[other.i] || []).some(x => x[0] === s && norm(view(x).title) === norm(v.title))) { also.push(other); break; }
      }
    }
    const indiv = INDIVIDUAL.test(v.genre + ' ' + v.sub);
    const sport = v.sporty ? sportOf(v, ch) : '';
    const follow = [];
    v.teams.forEach(x => follow.push([x, indiv ? 'jugador' : 'equipo', sport]));
    if (v.comp) follow.push([v.comp, 'competicion', sport]);
    if (!v.teams.length && !v.comp) follow.push([v.title, 'programa', '']);
    const n = nowS();
    const on = v.start <= n && n < v.stop;
    const html = `<div class="sh-head">${logo(ch)}<div class="body"><div class="ch-row"><span class="ch-name">${esc([ch, ...also].map(x => x.n).join(' · '))}</span>${daznTag(ch)}</div><h2>${on && v.live ? '<span class="tag live">EN DIRECTO</span> ' : ''}${titleHtml(v, ch)}</h2></div></div>
      <div class="detail-meta">${esc(longDay(day))} · ${hm(v.start)}–${hm(v.stop)}${v.sub ? '<br>' + esc(v.sub) : ''}${v.genre || v.meta ? '<br>' + esc([v.genre, v.meta].filter(Boolean).join(' · ')) : ''}</div>
      ${v.syn ? `<p class="detail-syn">${esc(v.syn)}</p>` : ''}
      <div class="follow"><h3>Seguir</h3><div class="chips">${follow.map(([f, t, sp]) => { const on = findFav(f, t, sp) >= 0;
        return `<button class="chip ${on ? 'on accent' : ''}" data-follow="${esc(f)}" data-ftype="${t}" data-sport="${esc(sp)}">${on ? '✓ ' : ''}${imgTag(t === 'equipo' ? crestUrl(f, sp) : t === 'competicion' ? compUrl(f) : '', 'tc') || (on ? '' : ((t === 'equipo' || t === 'jugador') && sp ? sportIc(sp) : FTYPES[t].ic) + ' ')}${esc(f)}</button>`; }).join('')}
        ${[ch, ...also].map(c => `<button class="chip ${favs.ch.has(c.id) ? 'on accent' : ''}" data-chfav="${esc(c.id)}">${favs.ch.has(c.id) ? '✓' : '⭐'} ${esc(c.n)}</button>`).join('')}
        <button class="chip" data-followother="1">＋ Otro…</button></div></div>
      <div class="actions">
        ${v.stop > n ? `<button class="btn" data-ics='${esc(JSON.stringify({ c, s }))}'>Añadir al calendario</button>` : ''}
        <button class="btn ghost" data-ch="${c}">Ver canal</button>
      </div>`;
    openSheet(html);
  }

  function makeIcs(c, s) {
    const ch = state.chMap.get(c);
    let p;
    for (const d of Object.values(state.days)) { p = (d[c] || []).find(x => x[0] === s); if (p) break; }
    if (!p) return;
    const v = view(p);
    const f = ts => new Date(ts * 1000).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const e = t => String(t).replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GuiaTV//ES', 'BEGIN:VEVENT',
      `UID:${c}-${s}@guiatv`, `DTSTAMP:${f(nowS())}`, `DTSTART:${f(v.start)}`, `DTEND:${f(v.stop)}`,
      `SUMMARY:${e(v.title)} (${e(ch.n)})`, `LOCATION:${e(ch.n)}`, `DESCRIPTION:${e([v.sub, v.syn].filter(Boolean).join('\n'))}`,
      ...(+settings.alarm > 0 ? ['BEGIN:VALARM', `TRIGGER:-PT${+settings.alarm}M`, 'ACTION:DISPLAY', `DESCRIPTION:${e(v.title)}`, 'END:VALARM'] : []),
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${v.title.replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 40) || 'evento'}.ics`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  let toastT;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 1800);
  }

  // ---------- Controles ----------
  function renderDays() {
    const t = todayIso();
    const days = state.index.days.filter(d => d >= t);
    if (!days.includes(state.day)) state.day = days[0] || t;
    $('#days').innerHTML = days.map(d => `<button class="chip ${d === state.day ? 'on' : ''}" data-day="${d}">${esc(dayLabel(d))}</button>`).join('');
    $('#days').hidden = state.tab === 'favs' || state.tab === 'ajustes' || !!state.q;
  }
  function renderCats() {
    const vis = visibleChannels();
    const cats = CATS.filter(c => c === 'Todos' || (c === 'DAZN' ? settings.platform === 'all' && vis.some(x => x.pl === 'DAZN') : vis.some(x => x.c === c)));
    if (!cats.includes(state.cat)) state.cat = 'Todos';
    $('#cats').innerHTML = cats.map(c => `<button class="chip ${c === state.cat ? 'on accent' : ''}" data-cat="${c}">${c}</button>`).join('');
    $('#cats').hidden = state.tab === 'favs' || state.tab === 'ajustes' || !!state.q;
    $('#searchBox').hidden = state.tab === 'ajustes';
  }
  function renderHour() {
    const sel = $('#hourSel');
    const isToday = state.day === todayIso();
    let opts = `<option value="now">${isToday ? 'Ahora' : pad(settings.refHour) + ':00'}</option>`;
    for (let h = 0; h < 24; h++) opts += `<option value="${h}">${pad(h)}:00</option>`;
    sel.innerHTML = opts;
    sel.value = state.hour;
    sel.hidden = state.tab !== 'guia' || !!state.q;
  }

  function render() {
    $('#pageTitle').textContent = state.q && state.tab !== 'ajustes' ? 'Buscar' : TITLES[state.tab];
    document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === state.tab));
    renderDays(); renderCats(); renderHour();
    const run = state.q && state.tab !== 'ajustes' ? renderSearch : state.tab === 'guia' ? renderGuia : state.tab === 'directo' ? renderDirecto : state.tab === 'ajustes' ? renderSettings : renderFavs;
    return Promise.resolve().then(run).catch(err => {
      console.error(err);
      main.innerHTML = empty('No se pudo cargar la guía', navigator.onLine ? 'Inténtalo de nuevo en un momento.' : 'Sin conexión y sin datos guardados para este día.');
    });
  }

  document.addEventListener('click', e => {
    const sEl = e.target.closest('button[data-set]');
    if (sEl) {
      setSetting(sEl.dataset.set, sEl.dataset.val);
      const y = scrollY; renderSettings(); scrollTo(0, y);
      return;
    }
    const aEl = e.target.closest('[data-act],[data-open]');
    if (aEl) { aEl.dataset.open === 'channels' ? openChannelManager() : doAction(aEl.dataset.act); return; }
    const delCh = e.target.closest('[data-delch]');
    if (delCh) { favs.ch.delete(delCh.dataset.delch); saveFavs(); toast('Canal quitado de favoritos'); renderFavs(); return; }
    const nEl = e.target.closest('[data-addfav],[data-fsel],[data-favlive],[data-fselclear],[data-searchlive]');
    if (nEl && !e.target.closest('[data-delfav]')) {
      const d = nEl.dataset;
      if (d.addfav !== undefined) {
        const on = toggleFav(d.addfav, d.ftype, d.sport || '');
        nEl.classList.toggle('on', on); nEl.textContent = on ? '✓' : '＋';
        return;
      }
      if (d.fsel) {
        const set = new Set(settings.favSel);
        set.has(d.fsel) ? set.delete(d.fsel) : set.add(d.fsel);
        settings.favSel = [...set];
        saveSettings(); renderFavs(); return;
      }
      if (d.fselclear) { settings.favSel = []; saveSettings(); renderFavs(); return; }
      if (d.favlive) { settings.favLive = !settings.favLive; saveSettings(); renderFavs(); return; }
      if (d.searchlive) { searchLive = !searchLive; renderSearch(); return; }
    }
    const fEl = e.target.closest('[data-ftype]:not([data-follow]):not([data-addfav]),[data-followq],[data-chfav],[data-followother],[data-delfav],#qClear');
    if (fEl) {
      const d = fEl.dataset;
      if (fEl.id === 'qClear') { clearSearch(); return; }
      if (d.ftype) { favAddType = d.ftype; renderFavs().then(() => $('#kwIn')?.focus()); return; }
      if (d.delfav !== undefined) { const it = favs.items[+d.delfav]; favs.items.splice(+d.delfav, 1); saveFavs(); toast(`Ya no sigues «${it.v}»`); renderFavs(); return; }
      if (d.followq) {
        const raw = state.q.trim(), i = findFav(raw);
        if (i >= 0 && favs.items[i].t === d.followq) toggleFav(raw);
        else { if (i >= 0) favs.items.splice(i, 1); favs.items.push({ t: d.followq, v: raw }); saveFavs(); toast(`${FTYPES[d.followq].ic} Siguiendo «${raw}»`); }
        const j = findFav(raw);
        document.querySelectorAll('[data-followq]').forEach(b => { const on = j >= 0 && favs.items[j].t === b.dataset.followq; b.classList.toggle('on', on); b.classList.toggle('accent', on); });
        return;
      }
      if (d.chfav) {
        const id = d.chfav; favs.ch.has(id) ? favs.ch.delete(id) : favs.ch.add(id); saveFavs();
        const on = favs.ch.has(id), c = state.index.channels.find(x => x.id === id);
        fEl.classList.toggle('on', on); fEl.classList.toggle('accent', on); fEl.textContent = (on ? '✓ ' : '⭐ ') + c.n;
        toast(on ? 'Canal añadido a favoritos' : 'Canal quitado de favoritos');
        return;
      }
      if (d.followother) {
        const v = prompt('¿Qué quieres seguir? (equipo, jugador, competición o programa)');
        if (!v || !v.trim()) return;
        const tipo = prompt('Tipo: escribe 1 = Equipo, 2 = Jugador, 3 = Competición, 4 = Programa', '1');
        const t = ['equipo', 'jugador', 'competicion', 'programa'][(+tipo || 1) - 1] || 'equipo';
        if (findFav(v.trim()) < 0) toggleFav(v.trim(), t);
        return;
      }
    }
    const el = e.target.closest('[data-star],[data-follow],[data-ics],[data-ev],[data-ch],[data-day],[data-cat],[data-tab],[data-close]');
    if (!el) return;
    const d = el.dataset;
    if (d.star !== undefined) {
      e.stopPropagation();
      const id = d.star;
      favs.ch.has(id) ? favs.ch.delete(id) : favs.ch.add(id);
      saveFavs();
      document.querySelectorAll(`[data-star="${CSS.escape(id)}"]`).forEach(s => s.classList.toggle('on', favs.ch.has(id)));
      toast(favs.ch.has(id) ? 'Añadido a favoritos' : 'Quitado de favoritos');
      if (state.tab === 'favs' && $('#sheetWrap').hidden) renderFavs();
      return;
    }
    if (d.follow !== undefined) {
      const f = d.follow, t = d.ftype || 'programa';
      const on = toggleFav(f, t, d.sport || '');
      el.classList.toggle('on', on); el.classList.toggle('accent', on);
      el.textContent = (on ? '✓ ' : FTYPES[t].ic + ' ') + f;
      return;
    }
    if (d.ics) { const o = JSON.parse(d.ics); makeIcs(o.c, o.s); return; }
    if (d.ev) { const o = JSON.parse(d.ev); openEvent(o.c, o.s); return; }
    if (d.ch !== undefined) { openChannel(+d.ch); return; }
    if (d.day) { state.day = d.day; render(); scrollTo({ top: 0 }); return; }
    if (d.cat) { state.cat = d.cat; render(); scrollTo({ top: 0 }); return; }
    if (d.tab) {
      if (state.q || $('#q').value) { state.q = ''; $('#q').value = ''; syncClear(); }
      state.tab = d.tab; render(); scrollTo({ top: 0 }); return;
    }
    if (d.close !== undefined) closeSheet();
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.hide !== undefined) {
      const hid = new Set(settings.hidden);
      t.checked ? hid.delete(t.dataset.hide) : hid.add(t.dataset.hide);
      settings.hidden = [...hid]; saveSettings();
      return;
    }
    if (!t.dataset.set || t.tagName === 'BUTTON') return;
    setSetting(t.dataset.set, t.type === 'checkbox' ? t.checked : t.value);
    if (t.type === 'range') { const y = scrollY; renderSettings(); scrollTo(0, y); }
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.type === 'range' && t.dataset.set === 'size') {
      document.documentElement.style.setProperty('--fs', t.value / 100);
      const v = $('#sizeVal'); if (v) v.textContent = t.value + '%';
    }
  });

  $('#hourSel').addEventListener('change', e => { state.hour = e.target.value; render(); });
  let qT;
  const qIn = $('#q');
  function syncClear() { $('#qClear').hidden = !qIn.value; }
  function clearSearch() {
    qIn.value = ''; syncClear(); clearTimeout(qT);
    if (state.q) { state.q = ''; render(); }
    qIn.focus();
  }
  qIn.addEventListener('input', () => {
    syncClear();
    clearTimeout(qT);
    qT = setTimeout(() => {
      const v = qIn.value;
      const was = !!state.q;
      state.q = v.trim() ? v : '';
      if (!!state.q !== was) render(); // entra/sale del modo búsqueda
      else if (state.q) renderSearch().catch(() => {});
      else render();
    }, 120);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

  // Desliza la hoja hacia abajo para cerrarla
  (() => {
    const sheet = $('#sheet');
    let y0 = null, dy = 0;
    sheet.addEventListener('touchstart', e => { if (sheet.scrollTop <= 0) { y0 = e.touches[0].clientY; dy = 0; } }, { passive: true });
    sheet.addEventListener('touchmove', e => {
      if (y0 === null) return;
      dy = e.touches[0].clientY - y0;
      if (dy > 0) sheet.style.transform = `translateY(${dy}px)`; else { y0 = null; sheet.style.transform = ''; }
    }, { passive: true });
    sheet.addEventListener('touchend', () => {
      if (y0 !== null && dy > 110) closeSheet();
      sheet.style.transform = ''; y0 = null;
    });
  })();

  // ---------- Cruz para borrar en los campos de texto ----------
  document.addEventListener('input', e => {
    const x = e.target.parentNode && e.target.parentNode.querySelector(':scope > .x-clear');
    if (x) x.hidden = !e.target.value;
  });
  // Evita que el teclado se cierre al tocar la cruz
  document.addEventListener('pointerdown', e => { if (e.target.closest('.x-clear, .q-clear')) e.preventDefault(); });
  document.addEventListener('click', e => {
    const x = e.target.closest('.x-clear');
    if (!x) return;
    const inp = x.parentNode.querySelector('input');
    inp.value = ''; x.hidden = true;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.focus();
  });

  // ---------- Teclado (iPhone): que el campo donde escribes siempre se vea ----------
  (() => {
    const root = document.documentElement, body = document.body, vv = window.visualViewport;
    const isField = el => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|email|url|tel|number|password)$/.test(el.type)));
    let outT;
    function update() {
      const h = vv ? vv.height : innerHeight, top = vv ? vv.offsetTop : 0;
      const kb = Math.max(0, innerHeight - h - top);
      root.style.setProperty('--vvh', h + 'px');
      root.style.setProperty('--vvtop', top + 'px');
      root.style.setProperty('--kb', kb + 'px');
    }
    function ensureVisible(el) {
      if (!isField(el) || el.id === 'q' || document.activeElement !== el) return;
      update();
      const sheet = el.closest('.sheet');
      if (sheet) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
      const h = vv ? vv.height : innerHeight, top = vv ? vv.offsetTop : 0;
      const r = el.getBoundingClientRect();
      const visTop = top + 12, visBottom = top + h - 12;
      if (r.top < visTop || r.bottom > visBottom) {
        scrollBy({ top: r.top - (top + Math.max(16, (h - r.height) / 3)), behavior: 'smooth' });
      }
    }
    document.addEventListener('focusin', e => {
      if (!isField(e.target)) return;
      clearTimeout(outT);
      body.classList.add('typing');
      body.classList.toggle('typing-q', e.target.id === 'q');
      update();
      // el teclado tarda un poco en abrirse
      setTimeout(() => ensureVisible(e.target), 320);
      setTimeout(() => ensureVisible(e.target), 650);
    });
    document.addEventListener('focusout', () => {
      clearTimeout(outT);
      outT = setTimeout(() => {
        if (isField(document.activeElement)) return;
        body.classList.remove('typing', 'typing-q');
        update();
      }, 120);
    });
    if (vv) {
      vv.addEventListener('resize', () => { update(); ensureVisible(document.activeElement); });
      vv.addEventListener('scroll', update);
    }
    update();
  })();

  // ---------- Arranque ----------
  async function init() {
    main.innerHTML = loader();
    try {
      state.index = await getJSON('data/index.json?t=' + Math.floor(Date.now() / 6e5));
    } catch (e) {
      main.innerHTML = empty('No se pudo cargar la guía', 'Comprueba la conexión.');
      $('#updated').textContent = '';
      return;
    }
    state.index.channels.forEach(c => state.chMap.set(c.i, c));
    try { LOGOS = { teams: {}, comps: {}, ...(await getJSON('data/logos.json?v=' + encodeURIComponent(state.index.updated))) }; } catch {}
    state.day = todayIso();
    state.tab = settings.startTab;
    state.cat = settings.startCat;
    const up = new Date(state.index.updated);
    $('#updated').textContent = `Movistar Plus+ y DAZN · act. ${up.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} ${pad(up.getHours())}:${pad(up.getMinutes())}`;
    render();
    if (wantWarm || navigator.serviceWorker?.controller) setTimeout(warm, 3000);
    // Refresca barras de progreso cada minuto
    setInterval(() => {
      if (document.hidden || !$('#sheetWrap').hidden || state.q) return;
      if (state.tab === 'guia' && state.day === todayIso() && state.hour === 'now') renderGuia();
      if (state.tab === 'directo' && state.day === todayIso()) renderDirecto();
    }, 60000);
  }

  // Guarda la guía en la caché del service worker (para usarla sin conexión)
  let wantWarm = false;
  function warm() {
    if (!navigator.serviceWorker || !navigator.serviceWorker.controller) return;
    if (!state.index) { wantWarm = true; return; }
    const v = encodeURIComponent(state.index.updated);
    fetch('data/index.json?t=' + Date.now()).catch(() => {});
    state.index.days.filter(d => d >= todayIso()).slice(0, 3)
      .forEach(d => fetch(`data/${d}.json?v=${v}`).catch(() => {}));
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
      // En la primera visita, vuelve a pedir la guía cuando el service worker ya controla la página
      // para que quede guardada y funcione sin conexión.
      navigator.serviceWorker.addEventListener('controllerchange', warm);
    });
  }
  init();
})();
