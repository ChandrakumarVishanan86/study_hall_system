/* Views: auth, public certificate check, dashboards, catalog, course page */
(function () {
  const { h, icon, api, fmt: F, ui, toast } = SH, V = SH.views;
  const roleName = r => r === 'admin' ? 'Administrator' : r === 'teacher' ? 'Teacher' : 'Student';

  /* ---------- auth ---------- */
  function authPage(mode) {
    const reg = mode === 'register', err = h('div.err'), f = h('form', { novalidate: true, onsubmit: async e => {
      e.preventDefault(); err.textContent = ''; const d = SH.form(f), btn = f.querySelector('button[type=submit]'); btn.disabled = true;
      try { const r = await api.post(reg ? '/auth/register' : '/auth/login', d); SH.user = r.user; location.hash = '#/'; SH.render(); } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; }
    } },
      h('h2', reg ? 'Create your student account' : 'Welcome back'), h('p.muted', reg ? 'Join in a minute and start learning.' : 'Sign in to continue your courses.'), err,
      reg ? ui.field('Full name', h('input', { name: 'name', autocomplete: 'name', required: true })) : null,
      ui.field('Email', h('input', { name: 'email', type: 'email', autocomplete: 'email', required: true })),
      ui.field('Password', h('input', { name: 'password', type: 'password', autocomplete: reg ? 'new-password' : 'current-password', required: true }), reg ? 'At least 8 characters with a letter and a number.' : null),
      h('button.btn.primary.block', { type: 'submit' }, reg ? 'Create account' : 'Sign in'),
      h('p.small.center', { style: 'margin-top:14px' }, reg ? 'Already registered? ' : 'New here? ', h('a', { href: reg ? '#/login' : '#/register' }, reg ? 'Sign in' : 'Create an account')));
    const demo = !reg ? h('div.card.flat.small', { style: 'margin-top:14px;background:var(--sun-bg)' }, h('b', 'Demo logins'), ...[['Student', 'student1@studyhall.lk', 'student123'], ['Teacher', 'teacher1@studyhall.lk', 'teach123'], ['Admin', 'admin@studyhall.lk', 'admin123']].map(([r, e, p]) => h('div.row.between', { style: 'margin-top:6px' }, h('span', h('b', r), ' · ', e), h('button.btn.small', { type: 'button', onclick: () => { f.email.value = e; f.password.value = p; } }, 'Use')))) : null;
    return h('div.auth', h('section.art', h('span.blob', { style: 'width:260px;height:260px;right:-80px;top:-60px;background:var(--tang)' }), h('span.blob', { style: 'width:120px;height:120px;left:-30px;bottom:60px;background:var(--sun)' }),
      h('a.logo', { href: '#/', style: 'color:#fff;padding:0' }, h('span.mark', icon('cap', 22)), 'StudyHall'), h('h1', 'Learn together, even when apart.'), h('p', 'Courses with lessons and quizzes, assignments with feedback, and live classes with a whiteboard — all in one friendly place.'),
      h('div.pill-list', ['Video & notes', 'Auto-graded quizzes', 'Live classes', 'Certificates'].map(t => h('span.pill', t)))),
      h('section.form', h('div', h('div.card', f), demo)));
  }
  SH.route('/login', () => SH.user ? (location.hash = '#/', null) : authPage('login'), { auth: false, bare: true });
  SH.route('/register', () => authPage('register'), { auth: false, bare: true });

  /* ---------- certificates (public verify + printable) ---------- */
  async function certificate(code, pub) {
    const c = (await api.get('/certificates/verify/' + encodeURIComponent(code))).data;
    const body = h('div', { style: 'padding:24px 14px' }, pub ? h('div.center', { style: 'margin-bottom:18px' }, h('a.logo', { href: '#/', style: 'justify-content:center' }, h('span.mark', icon('cap', 22)), 'StudyHall'), h('span.chip.green', icon('check', 14), 'Verified — this certificate is genuine')) : h('div.row.no-print', { style: 'margin-bottom:16px' }, ui.back('#/certificates', 'Certificates'), h('button.btn.primary.right', { onclick: () => window.print() }, icon('print', 18), 'Print / save as PDF')),
      h('div.cert', h('div', { style: 'letter-spacing:.3em;font-size:.8rem;font-weight:700' }, 'STUDYHALL · CERTIFICATE OF COMPLETION'), h('h1', 'Well done!'), h('p', 'This certifies that'), h('div.who', c.student), h('p', 'successfully completed the course'), h('h2', { style: 'font-size:1.8rem' }, c.title), h('p', `${c.level} level · ${F.mins(c.minutes)} of content · final score `, h('b', F.pct(+c.final_percent)), ` (${c.letter})`),
        h('div.seal', icon('award', 44)), h('div.small', `Issued ${F.date(c.issued_at)} · Instructor ${c.teacher}`), h('div.mono.small', { style: 'margin-top:8px' }, 'Verification code: ' + c.code))); return body;
  }
  SH.route('/verify/:code', p => certificate(p.code, true), { auth: false, bare: true });
  SH.route('/certificate/:code', p => certificate(p.code, false));
  SH.route('/certificates', async () => {
    const r = (await api.get('/certificates')).data;
    return h('div', h('div.page-head', h('h1', 'My certificates')), r.length ? h('div.grid.gauto', r.map(c => h('div.card.pad0', h('div.cover', { style: { '--cc': SH.ccolor(c.color) } }, h('span.ico', icon('award', 26))), h('div', { style: 'padding:14px 16px' }, h('h3', c.title), h('div.small.muted', `Issued ${F.date(c.issued_at)} · ${F.pct(+c.final_percent)}`), h('div.mono.tiny', c.code), h('div.row', { style: 'margin-top:10px' }, h('a.btn.small.primary', { href: '#/certificate/' + c.code }, 'View'), h('button.btn.small', { onclick: () => { navigator.clipboard && navigator.clipboard.writeText(location.origin + '/#/verify/' + c.code); toast('Verification link copied.'); } }, icon('link', 14), 'Copy link')))))) : ui.empty('award', 'No certificates yet', 'Finish every lesson and pass the course to earn one.', h('a.btn.primary', { href: '#/my' }, 'Continue learning')));
  });

  /* ---------- dashboards ---------- */
  const courseTile = c => h('a.card.pad0.hover.course-card', { href: '#/course/' + c.id }, ui.cover(c), h('div.body', h('h3', c.title), c.total !== undefined ? [ui.bar(c.pct), h('div.small.muted', { style: 'margin:6px 0 0' }, `${c.done}/${c.total} lessons · ${c.pct}%`)] : null));
  function dueRow(d) { return h('a.item', { href: '#/assignment/' + d.id }, h('span.chip.' + (d.overdue ? 'rose' : 'sun'), d.overdue ? 'Late' : F.day(d.due_at)), h('div.grow', h('b', d.title), h('div.small.muted', d.course)), h('span.small.muted', F.time(d.due_at))); }
  function liveRow(s, teacher) { return h('a.item', { href: s.status === 'live' ? '#/live/' + s.id : '#/course/' + s.course_id + '/live' }, s.status === 'live' ? h('span.chip.live', 'LIVE') : h('span.chip.sky', F.day(s.starts_at)), h('div.grow', h('b', s.title), h('div.small.muted', s.course + ' · ' + F.dt(s.starts_at))), h('span.btn.small' + (s.status === 'live' ? '.primary' : ''), s.status === 'live' ? 'Join' : 'Details')); }
  async function dashboard() {
    const d = await api.get('/dashboard'), u = SH.user, hr = new Date().getHours(), greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening', first = u.name.split(' ')[0];
    if (d.role === 'student') {
      const cont = d.courses.find(c => c.status === 'active' && c.next_lesson);
      return h('div', h('div.hero', h('div.welcome', h('h1', `${greet}, ${first}!`), h('p', cont ? `Pick up where you left off in ${cont.title} — you are ${cont.pct}% through.` : 'You have no active lessons right now. Find a new course to start.'), h('div.row', cont ? h('a.btn.sun', { href: '#/lesson/' + cont.next_lesson }, icon('play', 16), 'Continue learning') : null, h('a.btn', { href: '#/browse' }, 'Browse courses'))),
        h('div.grid.g2', ui.stat('book', d.stats.active, 'In progress', 'forest'), ui.stat('check', d.stats.lessons, 'Lessons done', 'sky'), ui.stat('trophy', d.stats.completed, 'Completed', 'tang'), ui.stat('award', d.stats.certificates, 'Certificates', 'plum'))),
        h('div.grid.split', h('div.col',
          h('div.card-head', h('h2', { style: 'margin:0' }, 'My courses'), h('a.small.right', { href: '#/my' }, 'See all')),
          d.courses.length ? h('div.grid.gauto', d.courses.slice(0, 4).map(courseTile)) : h('div.card', ui.empty('book', 'No courses yet', 'Enrol in a course to see it here.', h('a.btn.primary', { href: '#/browse' }, 'Browse courses'))),
          d.announcements.length ? h('div.card', h('div.card-head', h('h3', icon('mega', 20), 'Announcements'), h('a.small.right', { href: '#/announcements' }, 'All')), h('div.list', d.announcements.map(a => h('div', h('b', a.title), h('div.small.muted', `${a.course_title || 'Everyone'} · ${F.rel(a.created_at)}`), h('div.small', a.body.slice(0, 140) + (a.body.length > 140 ? '…' : '')))))) : null),
          h('div.col', h('div.card', h('div.card-head', h('h3', icon('video', 20), 'Live classes')), d.live.length ? h('div.list', d.live.map(s => liveRow(s))) : h('p.muted.small', 'No live classes scheduled.')),
            h('div.card', h('div.card-head', h('h3', icon('file', 20), 'To do')), d.due.length || d.quizzes.length ? h('div.list', d.due.map(dueRow), d.quizzes.map(q => h('a.item', { href: '#/quiz/' + q.id }, h('span.chip.plum', 'Quiz'), h('div.grow', h('b', q.title), h('div.small.muted', `${q.course} · ${q.left_n} attempt${q.left_n > 1 ? 's' : ''} left`)))) ) : h('p.muted.small', 'Nothing due. Nice work!')))));
    }
    if (d.role === 'teacher') return h('div', h('div.page-head', h('div', h('div.crumbs', F.date(new Date())), h('h1', `${greet}, ${first}`)), h('a.btn.primary.right', { href: '#/course/new' }, icon('plus', 18), 'New course')),
      h('div.grid.g4', { style: 'margin-bottom:20px' }, ui.stat('book', d.stats.courses, 'Published courses', 'forest'), ui.stat('users', d.stats.students, 'Enrolments', 'sky'), ui.stat('edit', d.stats.to_grade, 'To grade', 'tang'), ui.stat('file', d.stats.drafts, 'Drafts', 'plum')),
      h('div.grid.split', h('div.col', h('h2', 'My courses'), d.courses.length ? h('div.table-wrap', h('table', h('thead', h('tr', ['Course', 'Status', 'Students', 'Avg. progress', 'To grade'].map(t => h('th', t)))), h('tbody', d.courses.map(c => h('tr', h('td', h('a', { href: '#/course/' + c.id }, h('b', c.title))), h('td', ui.chip(c.status, c.status === 'published' ? 'green' : 'sun')), h('td', c.students), h('td', { style: 'min-width:130px' }, ui.bar(c.avg_pct)), h('td', +c.to_grade ? h('span.chip.tang', c.to_grade) : h('span.muted', '0'))))))) : ui.empty('book', 'No courses yet', 'Create your first course.', h('a.btn.primary', { href: '#/course/new' }, 'New course')),
        h('div.card', h('h3', icon('edit', 20), 'Waiting for grading'), d.pending.length ? h('div.list', d.pending.map(s => h('a.item', { href: '#/assignment/' + s.assignment_id }, h('div.grow', h('b', s.name), h('div.small.muted', `${s.title} · ${s.course}`)), s.is_late ? ui.chip('late', 'rose') : null, h('span.small.muted', F.rel(s.submitted_at))))) : h('p.muted.small', 'Everything is graded.'))),
        h('div.col', h('div.card', h('h3', icon('video', 20), 'Upcoming live classes'), d.live.length ? h('div.list', d.live.map(s => liveRow(s, true))) : h('p.muted.small', 'None scheduled.')), h('div.card', h('h3', icon('chat', 20), 'Questions awaiting you'), d.unanswered.length ? h('div.list', d.unanswered.map(t => h('a.item', { href: `#/course/${t.course_id}/discuss/${t.id}` }, h('div.grow', h('b', t.title), h('div.small.muted', `${t.name} · ${t.course}`))))) : h('p.muted.small', 'No open questions.')))));
    return h('div', h('div.page-head', h('div', h('div.crumbs', F.date(new Date())), h('h1', 'Platform overview'))),
      h('div.grid.g4', { style: 'margin-bottom:20px' }, ui.stat('users', d.stats.students, 'Students', 'forest'), ui.stat('cap', d.stats.teachers, 'Teachers', 'tang'), ui.stat('book', d.stats.courses, 'Live courses', 'sky'), ui.stat('award', d.stats.certificates, 'Certificates', 'plum')),
      h('div.grid.g2', h('div.card', h('h3', 'New sign-ups per week'), d.signups.length ? h('div.chart', d.signups.map(w => h('div', h('b', w.n), h('i', { style: { height: Math.max(4, w.n / Math.max(...d.signups.map(x => x.n)) * 100) + '%' } }), h('span.muted', w.label)))) : h('p.muted', 'No data.')),
        h('div.card', h('h3', 'Most popular courses'), h('div.list', d.top.map(c => h('a.item', { href: '#/course/' + c.id }, h('span.avatar.sm', { style: { '--bg': SH.ccolor(c.color) } }), h('div.grow', h('b', c.title), ui.bar(c.rate)), h('span.small.muted.nowrap', `${c.students} students · ${c.rate}% done`)))))),
      h('div.grid.g4', { style: 'margin-top:16px' }, ui.stat('users', d.stats.enrolments, 'Enrolments', 'sky'), ui.stat('trophy', d.stats.completed, 'Completions', 'forest'), ui.stat('video', d.stats.live_week, 'Live classes (±7 d)', 'tang'), ui.stat('file', d.stats.drafts, 'Draft courses', 'plum')),
      h('div.card', { style: 'margin-top:16px' }, h('div.card-head', h('h3', 'Recent activity'), h('a.small.right', { href: '#/admin/audit' }, 'Full log')), h('div.list', d.audit.map(a => h('div.row.between', h('span', h('b', a.name || 'System'), ' · ', a.action, ' — ', a.detail), h('span.small.muted', F.rel(a.created_at)))))));
  }
  SH.route('/', dashboard);

  /* ---------- catalog ---------- */
  function courseCard(c) {
    return h('a.card.pad0.hover.course-card', { href: '#/course/' + c.id, style: 'position:relative' }, ui.cover(c), c.my_status === 'completed' ? h('span.sticker', 'Completed') : c.my_status ? h('span.sticker', 'Enrolled') : c.is_private ? h('span.sticker', 'Private') : null,
      h('div.body', h('div.row', { style: 'gap:6px;margin-bottom:6px' }, ui.levelChip(c.level), c.status !== 'published' ? ui.chip(c.status, 'sun') : null), h('h3', c.title), h('p.small.muted', { style: 'min-height:2.9em' }, c.summary),
        c.my_status ? [ui.bar(c.my_pct), h('div.tiny.muted', { style: 'margin-top:4px' }, c.my_pct + '% complete')] : null,
        h('div.row.small.muted', { style: 'margin-top:8px;gap:12px' }, h('span', icon('user', 14), ' ', c.teacher_name), h('span', icon('book', 14), ' ', c.lessons), h('span', icon('clock', 14), ' ', F.mins(c.minutes)))));
  }
  async function catalog(mine) {
    const q = SH.query(); const cats = (await api.get('/categories')).data;
    const box = h('div'), qi = h('input', { type: 'search', value: q.q || '', placeholder: 'Search…' }), cs = h('select', h('option', { value: '' }, 'All categories'), cats.map(c => h('option', { value: c.id, selected: String(c.id) === q.category }, `${c.name} (${c.courses})`))), ls = h('select', h('option', { value: '' }, 'Any level'), ['Beginner', 'Intermediate', 'Advanced'].map(l => h('option', { value: l, selected: l === q.level }, l)));
    const admin = SH.user.role === 'admin' && !mine, ss = admin ? h('select', [['', 'Published'], ['draft', 'Drafts'], ['archived', 'Archived']].map(([v, t]) => h('option', { value: v, selected: v === q.status }, t))) : null;
    const load = async () => {
      const p = new URLSearchParams(); if (mine) p.set('scope', 'mine'); if (qi.value) p.set('q', qi.value); if (cs.value) p.set('category', cs.value); if (ls.value) p.set('level', ls.value); if (ss && ss.value) p.set('status', ss.value);
      box.replaceChildren(ui.loading()); try { const r = (await api.get('/courses?' + p)).data; box.replaceChildren(r.length ? h('div.grid.gauto', r.map(courseCard)) : ui.empty('search', mine ? 'No courses here yet' : 'No courses match', mine ? 'Browse the catalog to enrol.' : 'Try a different search or filter.', mine && SH.user.role === 'student' ? h('a.btn.primary', { href: '#/browse' }, 'Browse courses') : null)); } catch (e) { box.replaceChildren(h('div.note.bad', e.message)); }
    };
    const d = SH.debounce(load, 250); qi.addEventListener('input', d); [cs, ls, ss].forEach(s => s && s.addEventListener('change', load)); setTimeout(load, 0);
    return h('div', h('div.page-head', h('h1', mine ? (SH.user.role === 'student' ? 'My courses' : 'Courses I teach') : 'Course catalog'), SH.user.role !== 'student' ? h('a.btn.primary.right', { href: '#/course/new' }, icon('plus', 18), 'New course') : null),
      h('div.card.tight', { style: 'margin-bottom:18px' }, h('div.row', h('div.grow', { style: 'min-width:200px' }, qi), cs, ls, ss)), box);
  }
  SH.route('/browse', () => catalog(false)); SH.route('/my', () => catalog(true));

  /* ---------- course page ---------- */
  const TABS = [['', 'Overview', 'home'], ['lessons', 'Lessons', 'book'], ['quizzes', 'Quizzes', 'help'], ['assignments', 'Assignments', 'file'], ['live', 'Live classes', 'video'], ['discuss', 'Discussion', 'chat'], ['grades', 'Grades', 'chart'], ['people', 'People', 'users']];
  async function course(p) {
    if (p.id === 'new') return V.courseEditor(null);
    const id = +p.id; if (p.tab === 'edit') return V.courseEditor(id, p.sub);
    const c = (await api.get('/courses/' + id)).data, tab = p.tab || '', can = c.staff || c.enrolled, st = c.stats;
    const tabs = TABS.filter(t => can || t[0] === '' || t[0] === 'lessons');
    const head = h('div', h('div.crumbs', h('a', { href: '#/browse' }, 'Courses'), ' / ', c.category),
      h('div.card.pad0', { style: 'margin-bottom:20px' }, h('div.cover.big', { style: { '--cc': SH.ccolor(c.color) } }, h('span.ico', icon('book', 30))),
        h('div', { style: 'padding:18px 22px' }, h('div.row', { style: 'gap:8px' }, ui.levelChip(c.level), c.status !== 'published' ? ui.chip(c.status, 'sun') : null, c.is_private ? ui.chip('Private · code needed', 'plum') : null, c.enrolled && c.enrollment.status === 'completed' ? ui.chip('Completed', 'green') : null),
          h('h1', { style: 'margin:8px 0 4px' }, c.title), h('p.muted', c.summary),
          h('div.row.between', h('div.row.small', { style: 'gap:16px' }, h('span', icon('user', 15), ' ', c.teacher_name), h('span', icon('book', 15), ` ${st.lessons} lessons`), h('span', icon('clock', 15), ' ', F.mins(st.minutes)), h('span', icon('users', 15), ` ${st.students} learners`)),
            h('div.row', c.staff ? [h('a.btn', { href: `#/course/${id}/edit` }, icon('edit', 16), 'Edit course'), h('a.btn.green', { href: `#/course/${id}/lessons` }, 'Open lessons')] : c.enrolled ? [c.certificate ? h('a.btn.sun', { href: '#/certificate/' + c.certificate.code }, icon('award', 16), 'Certificate') : null, h('a.btn.primary', { href: `#/course/${id}/lessons` }, icon('play', 16), 'Continue'), h('button.btn.small.ghost', { onclick: async () => { if (await SH.confirm({ title: 'Leave this course?', message: 'Your progress is kept if you rejoin later.', ok: 'Leave course' })) { try { toast((await api.post(`/courses/${id}/unenroll`)).message); SH.render(); } catch (e) { SH.fail(e); } } } }, 'Leave')] : SH.user.role === 'student' ? h('button.btn.primary', { onclick: () => enrol(c) }, 'Enrol now') : null)))),
      h('div.tabs', { role: 'tablist' }, tabs.map(([k, t, ic]) => h('a' + (k === tab ? '.on' : ''), { href: `#/course/${id}` + (k ? '/' + k : ''), role: 'tab' }, icon(ic, 17), t))));
    let body; const fn = { '': overview, lessons: V.courseLessons, quizzes: V.courseQuizzes, assignments: V.courseAssignments, live: V.courseLive, discuss: V.courseDiscuss, grades: V.courseGrades, people: V.coursePeople }[tab];
    if (!fn || (!can && tab !== '' && tab !== 'lessons')) body = ui.empty('lock', 'Enrol to see this', 'Join the course to unlock this section.'); else body = await fn(c, p.sub);
    document.title = c.title + ' · StudyHall'; return h('div', head, body);
  }
  async function enrol(c) {
    const go = async code => { const r = await api.post(`/courses/${c.id}/enroll`, { code }); toast(r.message); SH.render(); };
    if (!c.is_private) { try { await go(); } catch (e) { SH.fail(e); } return; }
    const f = h('form', h('p', 'This is a private course. Enter the enrolment code from your teacher.'), ui.field('Enrolment code', h('input', { name: 'code', autocomplete: 'off', required: true })));
    SH.formModal({ title: 'Enter enrolment code', form: f, submit: 'Enrol', onSubmit: () => go(f.code.value) });
  }
  function overview(c) {
    const pr = c.progress, side = [];
    if (pr) side.push(h('div.card', h('h3', 'Your progress'), h('div.row', { style: 'gap:18px' }, h('div.score-ring' + (pr.final < c.pass_mark && pr.lessons.pct === 100 ? '.bad' : ''), { style: { '--p': pr.lessons.pct } }, h('div', pr.lessons.pct + '%')), h('div', h('div', h('b', `${pr.lessons.done}/${pr.lessons.total}`), ' lessons'), h('div', 'Current grade ', ui.gradeChip(pr.final)), h('div.small.muted', `Pass mark ${c.pass_mark}%`))),
      pr.complete ? h('div.note.ok', { style: 'margin-top:12px' }, 'Course complete — well done!') : h('div.hint', { style: 'margin-top:10px' }, 'Finish all lessons, pass every quiz and get your assignments graded to complete the course.')));
    side.push(h('div.card', h('h3', 'At a glance'), h('dl.kv', h('dt', 'Teacher'), h('dd', c.teacher_name), h('dt', 'Level'), h('dd', c.level), h('dt', 'Lessons'), h('dd', c.stats.lessons), h('dt', 'Quizzes'), h('dd', c.stats.quizzes), h('dt', 'Assignments'), h('dd', c.stats.assignments), h('dt', 'Upcoming live'), h('dd', c.stats.live_upcoming), h('dt', 'Pass mark'), h('dd', c.pass_mark + '%'), c.capacity ? [h('dt', 'Capacity'), h('dd', `${c.stats.students}/${c.capacity}`)] : null, c.staff && c.enroll_code ? [h('dt', 'Enrol code'), h('dd.mono', c.enroll_code)] : null)));
    return h('div.grid.split', h('div.col', h('div.card', h('h3', 'About this course'), h('p', { style: 'white-space:pre-line' }, c.description || c.summary)),
      pr ? h('div.card', h('h3', 'What counts towards your grade'), h('div.list', [...pr.quizzes.map(q => h('div.row.between', h('span', icon('help', 16), ' ', q.title), h('span', q.best === null ? h('span.muted', 'not taken') : ui.gradeChip(+q.best)))), ...pr.assignments.map(a => h('div.row.between', h('span', icon('file', 16), ' ', a.title), a.status === 'graded' ? ui.gradeChip(a.grade / a.max_points * 100) : h('span.muted', a.status || 'not submitted')))])) : null), h('div.col', side));
  }
  SH.route('/course/:id/:tab?/:sub?', course);
})();
