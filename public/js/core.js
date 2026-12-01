/* StudyHall core: DOM helper, icons, API, router, toasts, modals, formatting, tiny markdown. No dependencies. */
(function () {
  const SH = window.SH = { user: null, views: {}, cleanups: [] };

  /* ---------- DOM helper: h('div.card#x', {onclick}, child, ...) ---------- */
  function h(tag, attrs, ...kids) {
    if (attrs instanceof Node || typeof attrs === 'string' || Array.isArray(attrs) || typeof attrs === 'number') { kids.unshift(attrs); attrs = null; }
    const m = String(tag).match(/^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i); const el = document.createElement(m && m[1] || 'div');
    (m && m[2] || '').replace(/([.#])([\w-]+)/g, (_, k, v) => { if (k === '#') el.id = v; else el.classList.add(v); });
    for (const k in attrs || {}) {
      const v = attrs[k]; if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'class') v.split(' ').filter(Boolean).forEach(c => el.classList.add(c));
      else if (k === 'style') { if (typeof v === 'string') el.style.cssText = v; else for (const s in v) s.startsWith('--') ? el.style.setProperty(s, v[s]) : (el.style[s] = v[s]); }
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'selected' || k === 'disabled' || k === 'required' || k === 'multiple') el[k] = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    const add = k => { if (k === null || k === undefined || k === false) return; if (Array.isArray(k)) return k.forEach(add); el.appendChild(k instanceof Node ? k : document.createTextNode(String(k))); };
    kids.forEach(add); return el;
  }
  SH.h = h;
  const $ = (s, r) => (r || document).querySelector(s); SH.$ = $;

  /* ---------- icons ---------- */
  const P = {
    home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', book: 'M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 21V5M8 7h7', cap: 'M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5', video: 'M3 7h12a2 2 0 012 2v6a2 2 0 01-2 2H3zM17 11l4-2v6l-4-2',
    calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', bell: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6', users: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M17 4a3.5 3.5 0 010 7M18 14.5c2.5.5 4 2 4 5.5',
    chat: 'M4 5h16v11H9l-5 4z', gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-1-3-2 .5-1.5-1.5.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L6 8.5 4 8 3 11l2 1v2l-2 1 1 3 2-.5L7.5 19l-.5 2 3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3-2-1z', check: 'M4 12l5 5L20 6',
    plus: 'M12 5v14M5 12h14', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6', clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2', search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-5-5',
    sun: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5', moon: 'M20 14A8 8 0 0110 4a8 8 0 1010 10z', logout: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9', upload: 'M12 16V4M7 9l5-5 5 5M4 20h16', download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
    file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6', link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1', play: 'M7 4l13 8-13 8z', hand: 'M8 13V5a1.5 1.5 0 013 0v6M11 11V3.5a1.5 1.5 0 013 0V11M14 11V5a1.5 1.5 0 013 0v9c0 4-2 7-6 7-3 0-4.5-1.5-6-4l-2-3a1.5 1.5 0 012.5-1.5L8 15',
    pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', eraser: 'M4 16l9-10 7 7-6 6H8zM8 20h12', poll: 'M5 20V10M12 20V4M19 20v-7', award: 'M12 14a6 6 0 100-12 6 6 0 000 12zM8.5 13L7 22l5-3 5 3-1.5-9', chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z', mic: 'M12 15a3 3 0 003-3V6a3 3 0 00-6 0v6a3 3 0 003 3zM6 11a6 6 0 0012 0M12 17v4', screen: 'M3 4h18v12H3zM8 20h8M12 16v4',
    send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z', x: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', flag: 'M5 21V4M5 4h13l-2 4 2 4H5', help: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1-1.5 2M12 17h.01',
    bolt: 'M13 2L4 14h7l-1 8 9-12h-7z', mega: 'M3 10v4h4l8 5V5L7 10zM18 8a5 5 0 010 8', folder: 'M3 6h6l2 2h10v11H3z', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', star: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.3l1-6.2L3 9.7l6.2-.9z', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
    code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16', globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', db: 'M4 6c0 4 16 4 16 0S4 2 4 6zM4 6v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0', briefcase: 'M3 8h18v12H3zM9 8V5h6v3M3 13h18', palette: 'M12 21a9 9 0 110-18c5 0 9 3 9 7 0 3-3 3-5 3-2 0-2 3 0 3 1 0 1 5-4 5zM7.5 11h.01M10 7h.01M15 7.5h.01', sigma: 'M18 5H6l6 7-6 7h12', mobile: 'M8 3h8v18H8zM11 18h2', pie: 'M12 3v9h9A9 9 0 0012 3zM11 5a8 8 0 108 8h-8z', camera: 'M3 8h4l2-3h6l2 3h4v12H3zM12 17a4 4 0 100-8 4 4 0 000 8z', print: 'M7 9V3h10v6M6 17H3v-7h18v7h-3M7 14h10v7H7z', trophy: 'M7 4h10v6a5 5 0 01-10 0zM7 6H3c0 4 1 5 4 5M17 6h4c0 4-1 5-4 5M12 15v4M8 21h8',
    dots: 'M5 12h.01M12 12h.01M19 12h.01', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', copy: 'M8 8h12v12H8zM4 16V4h12', refresh: 'M20 11a8 8 0 10-2.3 5.7M20 4v7h-7'
  };
  function icon(n, size = 20) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); s.classList.add('i'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', P[n] || P.book); s.appendChild(p); return s; }
  SH.icon = icon;

  /* ---------- API ---------- */
  async function api(method, url, body) {
    const o = { method, credentials: 'same-origin', headers: { 'X-Requested-With': 'StudyHall' } };
    if (body instanceof FormData) o.body = body; else if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    let res; try { res = await fetch('/api' + url, o); } catch (e) { throw Object.assign(new Error('Cannot reach the server. Check your connection.'), { status: 0 }); }
    const ct = res.headers.get('content-type') || ''; const data = ct.includes('json') ? await res.json() : null;
    if (!res.ok || (data && data.success === false)) {
      const err = Object.assign(new Error((data && data.message) || `Request failed (${res.status})`), { status: res.status, data });
      if (res.status === 401 && !url.startsWith('/auth/login')) { SH.user = null; if (!location.hash.startsWith('#/login') && !location.hash.startsWith('#/register') && !location.hash.startsWith('#/verify')) { location.hash = '#/login'; } }
      throw err;
    }
    return data;
  }
  SH.api = { get: u => api('GET', u), post: (u, b) => api('POST', u, b === undefined ? {} : b), patch: (u, b) => api('PATCH', u, b), del: u => api('DELETE', u) };

  /* ---------- UI feedback ---------- */
  function toast(msg, type = 'ok') { const t = h('div.toast.' + type, msg); $('#toasts').appendChild(t); setTimeout(() => t.remove(), type === 'bad' ? 6000 : 3800); }
  SH.toast = toast; SH.fail = e => toast(e && e.message || 'Something went wrong', 'bad');
  function modal({ title, body, actions = [], wide = false, onClose }) {
    const prev = document.activeElement; let closed = false;
    const close = () => { if (closed) return; closed = true; ov.remove(); document.removeEventListener('keydown', key); prev && prev.focus && prev.focus(); onClose && onClose(); };
    const key = e => { if (e.key === 'Escape') close(); };
    const ov = h('div.overlay', { onmousedown: e => { if (e.target === ov) close(); } }, h('div.modal' + (wide ? '.wide' : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('h2', title), body, actions.length ? h('div.actions', actions.map(a => h('button.btn' + (a.cls ? '.' + a.cls.split(' ').join('.') : ''), { type: 'button', onclick: async e => { const b = e.currentTarget; if (a.close !== false && !a.onClick) return close(); b.disabled = true; try { const r = await a.onClick(close); if (r !== false && a.close !== false) close(); } catch (er) { SH.fail(er); } finally { b.disabled = false; } } }, a.label))) : null));
    document.body.appendChild(ov); document.addEventListener('keydown', key); const f = ov.querySelector('input,textarea,select,button.btn.primary,button.btn'); f && setTimeout(() => f.focus(), 30); return close;
  }
  SH.modal = modal;
  SH.confirm = ({ title = 'Are you sure?', message, ok = 'Confirm', variant = 'danger' }) => new Promise(res => { let done = false; const fin = v => { if (!done) { done = true; res(v); } }; modal({ title, body: h('p', message), onClose: () => fin(false), actions: [{ label: 'Cancel' }, { label: ok, cls: variant, onClick: () => { fin(true); } }] }); });
  /** Opens a form in a modal. fields: node built by caller; onSubmit(close) may throw. */
  SH.formModal = ({ title, form, submit = 'Save', wide, onSubmit }) => { const err = h('div.err'); form.prepend(err); const close = modal({ title, wide, body: form, actions: [{ label: 'Cancel' }, { label: submit, cls: 'primary', close: false, onClick: async c => { err.textContent = ''; try { await onSubmit(close); close(); } catch (e) { err.textContent = e.message; return false; } } }] }); form.addEventListener('submit', e => { e.preventDefault(); }); return close; };

  /* ---------- formatting ---------- */
  const pd = s => { if (!s) return null; if (s instanceof Date) return s; const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : new Date(s); };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const two = n => String(n).padStart(2, '0');
  const F = SH.fmt = {
    pd, date: s => { const d = pd(s); return d ? `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` : ''; }, short: s => { const d = pd(s); return d ? `${d.getDate()} ${MON[d.getMonth()]}` : ''; },
    time: s => { const d = pd(s); if (!d) return ''; const h12 = d.getHours() % 12 || 12; return `${h12}:${two(d.getMinutes())} ${d.getHours() < 12 ? 'AM' : 'PM'}`; },
    dt: s => { const d = pd(s); return d ? `${DAY[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}, ${F.time(d)}` : ''; },
    day: s => { const d = pd(s), t = new Date(); if (!d) return ''; const k = x => x.getFullYear() * 400 + x.getMonth() * 32 + x.getDate(); const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5); if (diff === 0) return 'Today'; if (diff === 1) return 'Tomorrow'; if (diff === -1) return 'Yesterday'; return `${DAY[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; },
    rel: s => { const d = pd(s); if (!d) return ''; const sec = Math.round((d - Date.now()) / 1000), a = Math.abs(sec); const u = a < 60 ? 'moments' : a < 3600 ? Math.round(a / 60) + ' min' : a < 86400 ? Math.round(a / 3600) + ' h' : a < 86400 * 30 ? Math.round(a / 86400) + ' d' : null; if (u === null) return F.date(d); return u === 'moments' ? 'just now' : sec > 0 ? 'in ' + u : u + ' ago'; },
    input: s => { const d = pd(s); return d ? `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}` : ''; },
    mins: m => { m = +m || 0; return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}` : `${m} min`; },
    pct: n => (n === null || n === undefined) ? '—' : `${Math.round(n * 10) / 10}%`, clock: s => `${two(Math.floor(s / 60))}:${two(s % 60)}`
  };
  SH.initials = n => String(n || '?').split(/\s+/).filter(w => /[A-Za-z]/.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
  SH.avatar = (u, cls = '') => h('span.avatar' + (cls ? '.' + cls : ''), { style: { '--bg': `var(--c${(u && u.color) || 0})` }, title: u && u.name, 'aria-hidden': 'true' }, SH.initials(u && u.name));
  SH.ccolor = n => `var(--c${n || 0})`;

  /* ---------- tiny markdown (DOM, no innerHTML) ---------- */
  function inline(t) {
    const out = []; const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(\[[^\]]+\]\((https?:\/\/[^)\s]+)\))/g; let i = 0, m;
    while ((m = re.exec(t))) { if (m.index > i) out.push(t.slice(i, m.index)); if (m[1]) out.push(h('code', m[1].slice(1, -1))); else if (m[2]) out.push(h('strong', m[2].slice(2, -2))); else if (m[3]) out.push(h('em', m[3].slice(1, -1))); else out.push(h('a', { href: m[5], target: '_blank', rel: 'noopener noreferrer' }, m[4].match(/\[([^\]]+)\]/)[1])); i = m.index + m[0].length; }
    if (i < t.length) out.push(t.slice(i)); return out;
  }
  SH.md = function (src) {
    const root = h('div.prose'); const lines = String(src || '').replace(/\r/g, '').split('\n'); let i = 0;
    while (i < lines.length) {
      const l = lines[i];
      if (/^```/.test(l)) { const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; root.appendChild(h('pre', h('code', buf.join('\n')))); continue; }
      let m; if ((m = l.match(/^(#{1,4})\s+(.*)/))) { root.appendChild(h('h' + Math.min(4, m[1].length + 1), inline(m[2]))); i++; continue; }
      if (/^>\s?/.test(l)) { const buf = []; while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, '')); root.appendChild(h('blockquote', inline(buf.join(' ')))); continue; }
      if (/^\s*[-*]\s+/.test(l)) { const ul = h('ul'); while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) ul.appendChild(h('li', inline(lines[i++].replace(/^\s*[-*]\s+/, '')))); root.appendChild(ul); continue; }
      if (/^\s*\d+[.)]\s+/.test(l)) { const ol = h('ol'); while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) ol.appendChild(h('li', inline(lines[i++].replace(/^\s*\d+[.)]\s+/, '')))); root.appendChild(ol); continue; }
      if (!l.trim()) { i++; continue; }
      const buf = []; while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|>\s?|\s*[-*]\s+|\s*\d+[.)]\s+)/.test(lines[i])) buf.push(lines[i++]); root.appendChild(h('p', inline(buf.join(' '))));
    }
    return root;
  };

  /* ---------- shared UI bits ---------- */
  const CAT_ICON = { code: 'code', database: 'db', db: 'db', globe: 'globe', briefcase: 'briefcase', palette: 'palette', sigma: 'sigma', mobile: 'mobile', chart: 'chart', book: 'book' };
  SH.ui = {
    loading: () => h('div', h('div.skeleton', { style: 'width:40%;height:30px' }), h('div.skeleton'), h('div.skeleton', { style: 'width:80%' }), h('div.skeleton', { style: 'width:60%' })),
    empty: (ic, title, text, action) => h('div.empty', h('div.big', { style: 'color:var(--ink-3)' }, icon(ic, 44)), h('h3', title), text ? h('p', text) : null, action || null),
    chip: (t, c = '') => h('span.chip' + (c ? '.' + c : ''), t),
    bar: (p, cls = '') => h('div.bar' + (cls ? '.' + cls : ''), { role: 'progressbar', 'aria-valuenow': Math.round(p), 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: { width: Math.max(0, Math.min(100, p)) + '%' } })),
    field: (label, input, hint) => h('div.field', h('label', label), input, hint ? h('div.hint', hint) : null),
    cover: (c, big) => h('div.cover' + (big ? '.big' : ''), { style: { '--cc': SH.ccolor(c.color) } }, h('span.ico', icon(CAT_ICON[c.category_icon] || 'book', 26)), c.category ? h('span.chip.cat', c.category) : null),
    levelChip: l => h('span.chip' + (l === 'Beginner' ? '.green' : l === 'Intermediate' ? '.sun' : '.rose'), l),
    stat: (ic, n, label, col) => h('div.card.stat-card', h('div.ico', { style: { background: `var(--${col}-bg, var(--card))`, color: `var(--${col})` } }, icon(ic, 24)), h('div.stat', h('b', n), h('span', label))),
    back: (href, text) => h('a.btn.small.ghost', href.startsWith('javascript') ? { href: '#', onclick: e => { e.preventDefault(); history.back(); } } : { href }, icon('back', 16), text || 'Back'),
    avatarLine: (u, sub) => h('div.row', { style: 'gap:10px;flex-wrap:nowrap' }, SH.avatar(u), h('div', h('b', u.name), sub ? h('div.small.muted', sub) : null)),
    select: (name, opts, val) => h('select', { name }, opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: String(v) === String(val) }, t); })),
    gradeChip: p => p === null || p === undefined ? h('span.muted', '—') : h('span.chip' + (p >= 75 ? '.green' : p >= 50 ? '.sun' : '.rose'), Math.round(p * 10) / 10 + '%')
  };
  SH.form = f => { const o = {}; new FormData(f).forEach((v, k) => { o[k] = v; }); f.querySelectorAll('input[type=checkbox]').forEach(c => { o[c.name] = c.checked; }); return o; };
  SH.debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  SH.onLeave = fn => SH.cleanups.push(fn);

  /* ---------- router ---------- */
  const routes = [];
  SH.route = (pattern, handler, opts = {}) => { const keys = []; const re = new RegExp('^' + pattern.replace(/(\/)?:(\w+)(\?)?/g, (_, sl, k, o) => { keys.push(k); return o ? '(?:/([^/]+))?' : (sl || '') + '([^/]+)'; }) + '/?$'); routes.push({ re, keys, handler, opts }); };
  SH.go = h2 => { if (location.hash === h2) SH.render(); else location.hash = h2; };
  SH.query = () => { const q = {}; const s = location.hash.split('?')[1] || ''; new URLSearchParams(s).forEach((v, k) => { q[k] = v; }); return q; };
  let token = 0;
  SH.render = async function () {
    const my = ++token; SH.cleanups.splice(0).forEach(f => { try { f(); } catch (e) { } });
    const path = (location.hash.slice(1).split('?')[0]) || '/'; let hit = null, params = {};
    for (const r of routes) { const m = path.match(r.re); if (m) { hit = r; r.keys.forEach((k, i) => { params[k] = m[i + 1] ? decodeURIComponent(m[i + 1]) : undefined; }); break; } }
    if (!hit) hit = { handler: () => SH.ui.empty('help', 'Page not found', 'That page does not exist.', h('a.btn.primary', { href: '#/' }, 'Go home')), opts: {} };
    if (hit.opts.auth !== false && !SH.user) { location.hash = '#/login'; return; }
    if (hit.opts.roles && !hit.opts.roles.includes(SH.user.role)) { SH.shell(SH.ui.empty('lock', 'Not allowed', 'Your account cannot open this page.', h('a.btn.primary', { href: '#/' }, 'Go home')), path); return; }
    if (hit.opts.bare) { let n; try { n = await hit.handler(params); } catch (e) { n = h('div.lobby.card', { style: 'margin-top:60px' }, SH.ui.empty('help', e.status === 404 ? 'Not found' : 'Something went wrong', e.message, h('a.btn.primary', { href: '#/' }, 'Go to StudyHall'))); } if (my === token) { document.getElementById('root').replaceChildren(n); document.title = 'StudyHall'; window.scrollTo(0, 0); } return; }
    SH.shell(SH.ui.loading(), path);
    try { const node = await hit.handler(params); if (my !== token) return; SH.shell(node, path); window.scrollTo(0, 0); }
    catch (e) { if (my !== token) return; if (e.status === 401) return; SH.shell(h('div.card', SH.ui.empty(e.status === 403 ? 'lock' : 'help', e.status === 404 ? 'Not found' : e.status === 403 ? 'No access' : 'Something went wrong', e.message, h('a.btn.primary', { href: '#/' }, 'Go home'))), path); }
  };
  window.addEventListener('hashchange', () => SH.render());
})();
