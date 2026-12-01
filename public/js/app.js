/* StudyHall shell: rail navigation, top bar, notifications, theme, bootstrap. */
(function () {
  const { h, icon, api, fmt: F } = SH; let unreadTimer = null;
  const NAV = {
    student: [['/', 'home', 'Home'], ['/my', 'book', 'My courses'], ['/browse', 'search', 'Browse courses'], ['/schedule', 'calendar', 'Schedule'], ['/grades', 'chart', 'My grades'], ['/certificates', 'award', 'Certificates'], ['/announcements', 'mega', 'Announcements']],
    teacher: [['/', 'home', 'Home'], ['/my', 'book', 'My courses'], ['/schedule', 'calendar', 'Schedule'], ['/announcements', 'mega', 'Announcements'], ['/browse', 'search', 'All courses']],
    admin: [['/', 'home', 'Overview'], ['/browse', 'book', 'All courses'], ['/admin/users', 'users', 'People'], ['/admin/categories', 'folder', 'Categories'], ['/schedule', 'calendar', 'Schedule'], ['/announcements', 'mega', 'Announcements'], ['/admin/audit', 'shield', 'Audit log']]
  };
  const active = (to, path) => to === '/' ? path === '/' : path === to || path.startsWith(to + '/') || (to === '/my' && /^\/(course|lesson|quiz|attempt|assignment|live)/.test(path)) || (to === '/browse' && path === '/browse');
  const setTheme = t => { document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('sh_theme', t); } catch (e) { } };
  const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark';

  async function refreshUnread() { if (!SH.user) return; try { const r = await api.get('/notifications'); SH.unread = r.unread; SH.notes = r.data; const b = document.getElementById('bell-badge'); if (b) { b.textContent = r.unread > 9 ? '9+' : r.unread; b.classList.toggle('hidden', !r.unread); } } catch (e) { } }
  SH.refreshUnread = refreshUnread;

  function bellMenu(anchor) {
    const old = document.getElementById('bell-menu'); if (old) { old.remove(); return; }
    const m = h('div.menu#bell-menu', { role: 'menu' }, h('div.row.between', { style: 'padding:10px 14px;border-bottom:2px solid var(--line)' }, h('b', 'Notifications'), h('button.btn.small', { onclick: async () => { await api.post('/notifications/read-all'); await refreshUnread(); m.remove(); } }, 'Mark all read')));
    (SH.notes || []).slice(0, 8).forEach(n => m.appendChild(h('a' + (n.is_read ? '' : '.unread'), { href: n.link || '#/notifications', onclick: () => { api.post('/notifications/' + n.id + '/read').then(refreshUnread); m.remove(); } }, h('span.dot', { style: n.is_read ? 'background:var(--soft-line)' : '' }), h('div', h('div', n.message), h('div.tiny.muted', F.rel(n.created_at))))));
    if (!(SH.notes || []).length) m.appendChild(h('div.empty.small', 'You are all caught up.'));
    m.appendChild(h('a', { href: '#/notifications', onclick: () => m.remove(), style: 'justify-content:center;font-weight:700' }, 'See all'));
    anchor.appendChild(m); setTimeout(() => { const off = e => { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', off); } }; document.addEventListener('click', off); }, 0);
  }
  function userMenu(anchor) {
    const old = document.getElementById('user-menu'); if (old) { old.remove(); return; }
    const m = h('div.menu#user-menu', { style: 'width:240px' }, h('div', { style: 'padding:12px 14px;border-bottom:2px solid var(--line)' }, h('b', SH.user.name), h('div.small.muted', SH.user.email), h('span.chip.' + (SH.user.role === 'admin' ? 'rose' : SH.user.role === 'teacher' ? 'tang' : 'green'), { style: 'margin-top:6px' }, SH.user.role)),
      h('a', { href: '#/profile', onclick: () => m.remove() }, icon('user', 18), 'Profile & password'),
      h('button.mi', { onclick: async () => { try { await api.post('/auth/logout'); } catch (e) { } SH.user = null; clearInterval(unreadTimer); m.remove(); location.hash = '#/login'; } }, icon('logout', 18), 'Sign out'));
    anchor.appendChild(m); setTimeout(() => { const off = e => { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', off); } }; document.addEventListener('click', off); }, 0);
  }

  function build() {
    const u = SH.user, nav = NAV[u.role], q = h('input', { type: 'search', placeholder: 'Search courses, teachers…', 'aria-label': 'Search courses', onkeydown: e => { if (e.key === 'Enter' && e.target.value.trim()) { SH.go('#/browse?q=' + encodeURIComponent(e.target.value.trim())); e.target.value = ''; } } });
    const bell = h('div.rel', h('button.btn.iconbtn#bell-btn', { 'aria-label': 'Notifications', onclick: e => { e.stopPropagation(); bellMenu(bell); } }, icon('bell', 20), h('span.badge.hidden#bell-badge', '0')));
    const me = h('div.rel', h('button.btn.iconbtn', { 'aria-label': 'Account menu', onclick: e => { e.stopPropagation(); userMenu(me); } }, SH.avatar(u, 'sm')));
    const themeBtn = h('button.btn.iconbtn', { 'aria-label': 'Toggle dark mode', title: 'Light / chalkboard mode', onclick: () => { setTheme(isDark() ? 'light' : 'dark'); themeBtn.replaceChildren(icon(isDark() ? 'sun' : 'moon', 20)); } }, icon(isDark() ? 'sun' : 'moon', 20));
    const el = h('div#app',
      h('aside.rail', h('a.logo', { href: '#/' }, h('span.mark', icon('cap', 22)), 'StudyHall'),
        h('nav.nav#nav', { 'aria-label': 'Main' }, nav.map(([to, ic, t]) => h('a', { href: '#' + to, 'data-to': to }, icon(ic, 19), t)),
          u.role !== 'student' ? h('div.sec', 'Create') : null, u.role !== 'student' ? h('a', { href: '#/course/new', 'data-to': '/course/new' }, icon('plus', 19), 'New course') : null),
        h('div.right', { style: 'margin-top:auto;margin-left:0' }, h('div.card.flat.tight.small', { style: 'background:var(--sun-bg)' }, h('b', 'Tip'), h('div', u.role === 'student' ? 'Open a live class a few minutes early to test your sound.' : u.role === 'teacher' ? 'You can start a live class up to 30 minutes early.' : 'Use the audit log to see who changed what.')))),
      h('div.main', h('header.top', h('a.mobile-logo', { href: '#/' }, h('span.mark', { style: 'width:30px;height:30px;border:2px solid var(--line);border-radius:9px;background:var(--tang);display:grid;place-items:center;color:#fff' }, icon('cap', 17)), 'StudyHall'),
        h('div.search', icon('search', 18), q), h('span.right'), themeBtn, bell, me),
        h('main.page#view', { tabindex: '-1' })),
      h('nav.bottom', { 'aria-label': 'Quick' }, nav.filter((_, i) => i < 4 || (u.role === 'admin' && i < 5)).slice(0, 5).map(([to, ic, t]) => h('a', { href: '#' + to, 'data-to': to }, icon(ic, 21), t.replace('Browse courses', 'Browse').replace('My courses', 'Courses').replace('All courses', 'Courses'))))); return el;
  }
  SH.shell = function (node, path) {
    let app = document.getElementById('app');
    if (!app) { document.getElementById('root').replaceChildren(app = build()); refreshUnread(); clearInterval(unreadTimer); unreadTimer = setInterval(refreshUnread, 45000); }
    app.querySelectorAll('[data-to]').forEach(a => a.classList.toggle('on', active(a.dataset.to, path)));
    const v = document.getElementById('view'); v.replaceChildren(node);
  };
  const origRender = SH.render; // leaving shell for bare routes clears #app automatically (root replaced)

  async function boot() {
    try { const r = await api.get('/auth/me'); SH.user = r.user; } catch (e) { SH.user = null; }
    if (!location.hash) location.hash = SH.user ? '#/' : '#/login'; else SH.render();
  }
  boot();
})();
