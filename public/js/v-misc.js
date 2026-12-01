/* Views: schedule, announcements, notifications, profile, admin */
(function () {
  const { h, icon, api, fmt: F, ui, toast } = SH;

  /* ---------- schedule ---------- */
  SH.route('/schedule', async () => {
    const days = +(SH.query().days || 14), r = (await api.get('/schedule?days=' + days)).data, groups = [];
    r.forEach(x => { const k = F.pd(x.at).toDateString(); let g = groups.find(y => y.k === k); if (!g) groups.push(g = { k, at: x.at, items: [] }); g.items.push(x); });
    const row = x => {
      const href = x.kind === 'live' ? (x.status === 'live' ? '#/live/' + x.id : `#/course/${x.course_id}/live`) : x.kind === 'assignment' ? '#/assignment/' + x.id : '#/quiz/' + x.id;
      const [ic, cl, lab] = x.kind === 'live' ? ['video', x.status === 'live' ? 'live' : 'sky', x.status === 'live' ? 'LIVE' : 'Live class'] : x.kind === 'assignment' ? ['file', x.done ? 'green' : F.pd(x.at) < new Date() ? 'rose' : 'tang', x.done ? 'Submitted' : F.pd(x.at) < new Date() ? 'Overdue' : 'Due'] : ['help', 'plum', 'Quiz closes'];
      return h('a.card.tight.hover.row', { href, style: 'flex-wrap:nowrap;margin-bottom:10px' }, h('b.nowrap', { style: 'width:72px' }, F.time(x.at)), h('span.chip.' + cl, icon(ic, 13), lab), h('div.grow', h('b', x.title), h('div.small.muted', x.course)));
    };
    return h('div', h('div.page-head', h('h1', 'Schedule'), h('div.row.right', [7, 14, 30].map(d => h('a.btn.small' + (d === days ? '.sun' : ''), { href: '#/schedule?days=' + d }, `${d} days`)))),
      groups.length ? groups.map(g => h('div', h('div.day-h', F.day(g.at)), g.items.map(row))) : h('div.card', ui.empty('calendar', 'Nothing coming up', 'Live classes, assignment deadlines and quiz closing dates will show here.')));
  });

  /* ---------- announcements ---------- */
  SH.route('/announcements', async () => {
    const list = (await api.get('/announcements')).data, u = SH.user;
    const compose = async () => {
      let courses = []; if (u.role === 'teacher') courses = (await api.get('/courses?scope=mine')).data.filter(c => c.status !== 'archived');
      const sel = u.role === 'admin' ? null : h('select', { name: 'course_id' }, courses.map(c => h('option', { value: c.id }, c.title)));
      const f = h('form', sel ? ui.field('Course', sel) : h('div.note.info', 'This announcement goes to every active user.'), ui.field('Title', h('input', { name: 'title', required: true })), ui.field('Message', h('textarea', { name: 'body', rows: 5 })));
      SH.formModal({ title: 'New announcement', form: f, submit: 'Post', onSubmit: async () => { const d = SH.form(f); const r = u.role === 'admin' ? await api.post('/announcements', d) : await api.post(`/courses/${d.course_id}/announcements`, d); toast(r.message); SH.render(); } });
    };
    return h('div', h('div.page-head', h('h1', 'Announcements'), u.role !== 'student' ? h('button.btn.primary.right', { onclick: compose }, icon('plus', 16), 'New announcement') : null),
      list.length ? h('div.col', list.map(a => h('div.card', h('div.row.between', h('div.row', h('h3', { style: 'margin:0' }, a.title), ui.chip(a.course_title || 'Everyone', a.course_title ? 'sky' : 'tang')), h('span.small.muted', `${a.author} · ${F.rel(a.created_at)}`)), h('p', { style: 'white-space:pre-line;margin:8px 0 0' }, a.body),
        (u.role === 'admin' || (u.role === 'teacher' && a.course_id)) ? h('div.row', { style: 'margin-top:8px' }, h('button.btn.small.ghost', { onclick: async () => { if (await SH.confirm({ message: 'Delete this announcement?', ok: 'Delete' })) try { await api.del('/announcements/' + a.id); SH.render(); } catch (e) { SH.fail(e); } } }, icon('trash', 14), 'Delete')) : null))) : h('div.card', ui.empty('mega', 'No announcements')));
  });

  /* ---------- notifications ---------- */
  SH.route('/notifications', async () => {
    const r = await api.get('/notifications');
    return h('div', h('div.page-head', h('h1', 'Notifications'), r.unread ? h('button.btn.right', { onclick: async () => { await api.post('/notifications/read-all'); SH.refreshUnread(); SH.render(); } }, 'Mark all read') : null),
      r.data.length ? h('div.card.pad0', h('div.list', r.data.map(n => h('a.item', { href: n.link || '#/notifications', style: 'padding:12px 18px;' + (n.is_read ? '' : 'background:var(--tang-bg)'), onclick: () => { api.post('/notifications/' + n.id + '/read').then(SH.refreshUnread); } }, h('span.dot', { style: n.is_read ? 'background:var(--soft-line)' : '' }), h('div.grow', n.message), h('span.small.muted.nowrap', F.rel(n.created_at)))))) : h('div.card', ui.empty('bell', 'All caught up', 'New activity will appear here.')));
  });

  /* ---------- profile ---------- */
  SH.route('/profile', async () => {
    const u = SH.user; let color = u.color; const sw = [0, 1, 2, 3, 4, 5, 6, 7].map(i => h('button.swatch' + (i === color ? '.on' : ''), { type: 'button', style: { background: SH.ccolor(i), width: '30px', height: '30px' }, 'aria-label': 'Avatar colour ' + (i + 1), onclick: () => { color = i; sw.forEach((s, j) => s.classList.toggle('on', j === i)); } }));
    const e1 = h('div.err'), f1 = h('form', { onsubmit: async e => { e.preventDefault(); e1.textContent = ''; try { const r = await api.patch('/auth/profile', { ...SH.form(f1), color }); SH.user = r.user; toast(r.message); SH.render(); } catch (x) { e1.textContent = x.message; } } },
      e1, ui.field('Full name', h('input', { name: 'name', value: u.name, required: true })), ui.field('Headline', h('input', { name: 'headline', value: u.headline || '', placeholder: 'e.g. HNDIT Year 1' })), ui.field('About you', h('textarea', { name: 'bio', rows: 3 }, u.bio || '')), ui.field('Avatar colour', h('div.row', sw)), h('button.btn.primary', { type: 'submit' }, 'Save profile'));
    const e2 = h('div.err'), f2 = h('form', { onsubmit: async e => { e.preventDefault(); e2.textContent = ''; try { const r = await api.post('/auth/password', SH.form(f2)); toast(r.message); f2.reset(); } catch (x) { e2.textContent = x.message; } } },
      e2, ui.field('Current password', h('input', { name: 'old_password', type: 'password', autocomplete: 'current-password', required: true })), ui.field('New password', h('input', { name: 'new_password', type: 'password', autocomplete: 'new-password', required: true }), 'At least 8 characters with a letter and a number.'), h('button.btn', { type: 'submit' }, 'Change password'));
    return h('div', h('div.page-head', h('h1', 'Profile')), h('div.grid.split-even', h('div.card', h('div.row', { style: 'margin-bottom:12px' }, SH.avatar(u, 'lg'), h('div', h('h3', { style: 'margin:0' }, u.name), h('div.small.muted', u.email), ui.chip(u.role, u.role === 'admin' ? 'rose' : u.role === 'teacher' ? 'tang' : 'green'))), f1), h('div.card', h('h3', 'Password'), f2)));
  });

  /* ---------- admin ---------- */
  const A = { roles: ['admin'] };
  SH.route('/admin/users', async () => {
    const q = SH.query(), qi = h('input', { type: 'search', placeholder: 'Search name or email…', value: q.q || '' }), rs = ui.select('role', [['', 'All roles'], ['student', 'Students'], ['teacher', 'Teachers'], ['admin', 'Admins']], q.role || ''), box = h('div');
    const form = u => {
      const f = h('form', ui.field('Full name', h('input', { name: 'name', required: true, value: u ? u.name : '' })), u ? null : ui.field('Email', h('input', { name: 'email', type: 'email', required: true })), h('div.form-grid', ui.field('Role', ui.select('role', ['student', 'teacher', 'admin'], u ? u.role : 'student')), ui.field(u ? 'Reset password (optional)' : 'Password', h('input', { name: 'password', type: 'text', autocomplete: 'off', required: !u, placeholder: u ? 'Leave blank to keep' : '8+ characters' }))),
        u ? h('label.row', { style: 'font-weight:600' }, h('input', { type: 'checkbox', name: 'is_active', checked: !!u.is_active }), 'Account active') : null);
      SH.formModal({ title: u ? 'Edit ' + u.name : 'Add a user', form: f, onSubmit: async () => { const d = SH.form(f); if (u) { if (!d.password) delete d.password; const r = await api.patch('/admin/users/' + u.id, d); toast(r.message); } else toast((await api.post('/admin/users', d)).message); load(); } });
    };
    const load = async () => { box.replaceChildren(ui.loading()); const p = new URLSearchParams(); if (qi.value) p.set('q', qi.value); if (rs.value) p.set('role', rs.value); const r = (await api.get('/admin/users?' + p)).data;
      box.replaceChildren(h('div.table-wrap', h('table', h('thead', h('tr', ['Name', 'Role', 'Courses', 'Last login', 'Status', ''].map(t => h('th', t)))), h('tbody', r.map(u => h('tr', h('td', ui.avatarLine(u, u.email)), h('td', ui.chip(u.role, u.role === 'admin' ? 'rose' : u.role === 'teacher' ? 'tang' : 'green')), h('td', u.role === 'teacher' ? `${u.teaching} teaching` : u.enrolled + ' enrolled'), h('td.small.muted', u.last_login ? F.rel(u.last_login) : 'never'), h('td', u.is_active ? ui.chip('active', 'green') : ui.chip('disabled', 'rose')), h('td', h('button.btn.small', { onclick: () => form(u) }, 'Edit'))))))), h('div.small.muted', { style: 'margin-top:8px' }, r.length + ' people shown')); };
    const d = SH.debounce(load, 250); qi.addEventListener('input', d); rs.addEventListener('change', load); setTimeout(load, 0);
    return h('div', h('div.page-head', h('h1', 'People'), h('button.btn.primary.right', { onclick: () => form() }, icon('plus', 16), 'Add user')), h('div.card.tight', { style: 'margin-bottom:16px' }, h('div.row', h('div.grow', qi), rs)), box);
  }, A);
  SH.route('/admin/categories', async () => {
    const r = (await api.get('/admin/categories')).data, name = h('input', { placeholder: 'New category name', maxlength: 60 }), icons = ['code', 'db', 'globe', 'briefcase', 'palette', 'sigma', 'mobile', 'chart', 'book'], ic = ui.select('icon', icons, 'book');
    return h('div', h('div.page-head', h('h1', 'Categories')), h('div.card', { style: 'margin-bottom:16px' }, h('div.row', h('div.grow', name), ic, h('button.btn.primary', { onclick: async () => { try { toast((await api.post('/admin/categories', { name: name.value, icon: ic.value })).message); SH.render(); } catch (e) { SH.fail(e); } } }, icon('plus', 16), 'Add'))),
      h('div.grid.gauto', r.map(c => h('div.card.row.between', h('div.row', h('span.avatar', icon(c.icon, 18)), h('div', h('b', c.name), h('div.small.muted', c.courses + ' courses'))), h('button.btn.small.danger', { disabled: !!+c.courses, title: +c.courses ? 'In use' : '', onclick: async () => { try { toast((await api.del('/admin/categories/' + c.id)).message); SH.render(); } catch (e) { SH.fail(e); } } }, icon('trash', 14))))));
  }, A);
  SH.route('/admin/audit', async () => {
    const r = (await api.get('/admin/audit')).data;
    return h('div', h('div.page-head', h('h1', 'Audit log')), h('div.table-wrap', h('table', h('thead', h('tr', ['When', 'Who', 'Action', 'Detail'].map(t => h('th', t)))), h('tbody', r.map(a => h('tr', h('td.small.nowrap', F.dt(a.created_at)), h('td', a.name || 'System'), h('td', ui.chip(a.action)), h('td', a.detail)))))));
  }, A);
})();
