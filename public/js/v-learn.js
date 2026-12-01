/* Views: lessons, quizzes, assignments (student + grading), gradebook, people, discussion */
(function () {
  const { h, icon, api, fmt: F, ui, toast } = SH, V = SH.views;
  const TYPE_ICON = { text: 'file', video: 'play', file: 'download', link: 'link' };

  /* ---------- lessons ---------- */
  async function outlineList(courseId, currentId) {
    const out = (await api.get(`/courses/${courseId}/outline`)).data;
    return h('div', out.map((s, i) => h('div', h('div.sec-title', `Section ${i + 1} · ${s.title}`), s.lessons.map(l => h(l.locked ? 'div.lesson-link.locked' : 'a.lesson-link' + (l.id === currentId ? '.on' : ''), l.locked ? { title: 'Enrol to open' } : { href: '#/lesson/' + l.id }, h('span.tick' + (l.done ? '.done' : ''), l.done ? icon('check', 12) : null), h('span.grow', l.title), h('span.tiny.muted', icon(l.locked ? 'lock' : TYPE_ICON[l.type], 13)), l.is_preview && !l.locked ? null : null)))));
  }
  V.courseLessons = async function (c) {
    const o = await outlineList(c.id, 0); const first = (await api.get(`/courses/${c.id}/outline`)).data.flatMap(s => s.lessons);
    return h('div.card', h('div.card-head', h('h3', 'Course content'), h('span.chip', first.length + ' lessons'), c.staff ? h('a.btn.small.right', { href: `#/course/${c.id}/edit` }, icon('edit', 14), 'Edit content') : null), first.length ? o : ui.empty('book', 'No lessons yet', c.staff ? 'Add sections and lessons in the course editor.' : 'The teacher has not added lessons yet.'));
  };
  SH.route('/lesson/:id', async p => {
    const L = (await api.get('/lessons/' + p.id)).data, can = SH.user.role === 'student';
    const cd = (await api.get('/courses/' + L.course_id)).data; const side = await outlineList(L.course_id, L.id);
    let media = null; const u = L.video_url || '';
    if (L.type === 'video') media = /^\/media\/|\.(mp4|webm|ogg)(\?|$)/i.test(u) ? h('video.video', { controls: true, preload: 'metadata', src: u }) : h('div.card', { style: 'text-align:center' }, ui.empty('play', 'This lesson is hosted on another site', 'Open the video in a new tab, then come back and mark the lesson done.', h('a.btn.primary', { href: u, target: '_blank', rel: 'noopener noreferrer' }, icon('play', 16), 'Watch video')));
    if (L.type === 'link') media = h('div.card', h('div.row', icon('link', 28), h('div.grow', h('b', 'External resource'), h('div.small.muted', u)), h('a.btn.primary', { href: u, target: '_blank', rel: 'noopener noreferrer' }, 'Open link')));
    if (L.type === 'file') media = h('div.card', h('div.row', icon('file', 28), h('div.grow', h('b', L.file_name || 'Attached file'), h('div.small.muted', 'Download and read offline')), L.has_file ? h('a.btn.primary', { href: '/api/files/lesson/' + L.id, download: L.file_name || '' }, icon('download', 16), 'Download') : h('span.chip.rose', 'File missing')));
    const doneBtn = h('button.btn' + (L.done ? '' : '.green'), { onclick: async () => {
      try { const r = L.done ? await api.del(`/lessons/${L.id}/complete`) : await api.post(`/lessons/${L.id}/complete`); toast(r.message); if (!L.done && r.certificate && r.certificate.issued) setTimeout(() => SH.go('#/certificate/' + r.certificate.code), 900); else if (!L.done && L.next) setTimeout(() => SH.go('#/lesson/' + L.next.id), 700); else SH.render(); } catch (e) { SH.fail(e); } } }, icon('check', 16), L.done ? 'Completed — undo' : 'Mark as complete');
    document.title = L.title + ' · StudyHall';
    return h('div', h('div.crumbs', h('a', { href: '#/course/' + L.course_id + '/lessons' }, L.course_title), ` / Lesson ${L.index} of ${L.total}`),
      h('div.classroom', h('div.col', h('div.row', h('h1', { style: 'margin:0' }, L.title), h('span.chip.right', icon(TYPE_ICON[L.type], 13), L.type), h('span.chip', F.mins(L.duration_min))), media,
        L.body ? h('div.card', SH.md(L.body)) : null,
        h('div.row.between', L.prev ? h('a.btn', { href: '#/lesson/' + L.prev.id }, icon('back', 16), 'Previous') : h('span'), can ? doneBtn : null, L.next ? h('a.btn.primary', { href: '#/lesson/' + L.next.id }, 'Next', icon('next', 16)) : h('a.btn', { href: '#/course/' + L.course_id }, 'Finish'))),
        h('aside.card.outline', h('h3', 'Course content'), side)));
  });

  /* ---------- quizzes (list in course) ---------- */
  V.courseQuizzes = async function (c) {
    const qs = (await api.get(`/courses/${c.id}/quizzes`)).data;
    const bar = c.staff ? h('div.row', { style: 'margin-bottom:14px' }, h('a.btn.primary', { href: `#/course/${c.id}/edit/quizzes` }, icon('plus', 16), 'Manage quizzes')) : null;
    if (!qs.length) return h('div', bar, h('div.card', ui.empty('help', 'No quizzes yet', c.staff ? 'Create the first quiz in the editor.' : 'Quizzes will appear here.')));
    return h('div', bar, h('div.grid.gauto', qs.map(q => {
      const st = c.staff ? null : q.open_attempt ? ['Resume', 'sun'] : q.closed ? ['Closed', 'rose'] : q.not_open ? ['Not open yet', 'sun'] : q.my_attempts >= q.attempts_allowed ? ['No attempts left', 'rose'] : [q.my_attempts ? 'Try again' : 'Start', 'primary'];
      return h('div.card', h('div.row', h('span.q-num', icon('help', 18)), h('div.grow', h('h3', { style: 'margin:0' }, q.title), h('div.small.muted', q.description)), !q.published ? ui.chip('draft', 'sun') : null),
        h('div.row.small', { style: 'margin:12px 0;gap:8px' }, ui.chip(q.question_count + ' questions'), ui.chip(q.time_limit_min ? q.time_limit_min + ' min' : 'No time limit'), ui.chip('Pass ' + q.pass_percent + '%', 'green'), ui.chip(`${c.staff ? '' : q.my_attempts + '/'}${q.attempts_allowed} attempts`)),
        q.closes_at ? h('div.small.muted', 'Closes ' + F.dt(q.closes_at)) : null,
        c.staff ? h('div.row', { style: 'margin-top:10px' }, h('a.btn.small', { href: '#/quiz-results/' + q.id }, icon('chart', 14), `Results (${q.takers})`)) : h('div.row.between', { style: 'margin-top:10px' }, q.my_best !== null ? h('span', 'Best ', ui.gradeChip(+q.my_best), q.my_passed ? ui.chip('passed', 'green') : null) : h('span.muted.small', 'Not taken'), st[1] === 'primary' || st[1] === 'sun' && q.open_attempt ? h('a.btn.' + (st[1] === 'primary' ? 'primary' : 'sun'), { href: '#/quiz/' + q.id }, st[0]) : h('span.chip.' + st[1], st[0])));
    })));
  };

  /* ---------- taking a quiz ---------- */
  SH.route('/quiz/:id', async p => {
    const quiz = (await api.get('/quizzes/' + p.id)).data;
    const wrap = h('div'); let started = null;
    const intro = () => h('div.card', { style: 'max-width:640px;margin:20px auto;text-align:center' }, h('div.q-num', { style: 'margin:0 auto 10px;width:56px;height:56px;border-radius:16px' }, icon('help', 28)), h('h1', quiz.title), h('p.muted', quiz.description),
      h('div.row', { style: 'justify-content:center;margin:12px 0' }, ui.chip(quiz.question_count + ' questions'), ui.chip(quiz.time_limit_min ? quiz.time_limit_min + ' minutes' : 'No time limit'), ui.chip('Pass mark ' + quiz.pass_percent + '%', 'green'), ui.chip(quiz.attempts_allowed + ' attempts')),
      quiz.time_limit_min ? h('div.note', 'The timer starts when you press Start and keeps running if you leave. When time is up the quiz is submitted automatically.') : null,
      h('div.row', { style: 'justify-content:center' }, h('a.btn', { href: '#/course/' + quiz.course_id + '/quizzes' }, 'Back'), quiz.staff ? null : h('button.btn.primary', { onclick: begin }, icon('play', 16), 'Start quiz')));
    wrap.appendChild(intro());
    async function begin(e) {
      e.currentTarget.disabled = true; try { started = await api.post(`/quizzes/${quiz.id}/start`); } catch (x) { SH.fail(x); e.currentTarget.disabled = false; return; }
      const { attempt, questions } = started, ans = {}; let left = attempt.seconds_left, tm = null, sent = false;
      const timer = h('span.timer', left === null ? '∞' : F.clock(left)), qn = h('div.qnav');
      const cards = questions.map((q, i) => {
        const multi = q.type === 'multiple', name = 'q' + q.id;
        const inputs = q.options.map(o => { const inp = h('input', { type: multi ? 'checkbox' : 'radio', name, value: o.id, onchange: () => { ans[q.id] = [...document.querySelectorAll(`input[name=${name}]:checked`)].map(x => +x.value); mark(); document.querySelectorAll(`input[name=${name}]`).forEach(x => x.closest('.opt').classList.toggle('sel', x.checked)); } }); return h('label.opt', { style: 'margin-bottom:0;font-weight:500;font-size:1rem' }, inp, h('span', o.text)); });
        return h('div.card.q-card#qc' + i, h('div.row', { style: 'align-items:flex-start;flex-wrap:nowrap' }, h('span.q-num', i + 1), h('div.grow', h('h3', { style: 'margin:0 0 4px' }, q.text), h('div.small.muted', (multi ? 'Select all that apply' : q.type === 'truefalse' ? 'True or false' : 'Choose one') + ' · ' + q.points + ' pt'))), inputs);
      });
      const buttons = questions.map((q, i) => h('button', { type: 'button', 'aria-label': 'Go to question ' + (i + 1), onclick: () => document.getElementById('qc' + i).scrollIntoView({ behavior: 'smooth', block: 'center' }) }, i + 1)); qn.append(...buttons);
      function mark() { buttons.forEach((b, i) => b.classList.toggle('ans', !!(ans[questions[i].id] || []).length)); }
      async function send(auto) {
        if (sent) return; const un = questions.filter(q => !(ans[q.id] || []).length).length;
        if (!auto && un && !(await SH.confirm({ title: 'Submit with unanswered questions?', message: `${un} question${un > 1 ? 's are' : ' is'} still blank. Blank answers score 0.`, ok: 'Submit anyway', variant: 'primary' }))) return;
        sent = true; clearInterval(tm); try { const r = await api.post(`/attempts/${attempt.id}/submit`, { answers: ans }); SH.go('#/attempt/' + attempt.id + '?r=1'); toast(r.message, r.result.passed ? 'ok' : 'bad'); if (r.certificate && r.certificate.issued) setTimeout(() => toast('Certificate earned! Find it under Certificates.'), 1200); } catch (x) { sent = false; SH.fail(x); } }
      if (left !== null) { tm = setInterval(() => { left--; timer.textContent = F.clock(Math.max(0, left)); timer.classList.toggle('low', left <= 60); if (left <= 0) { clearInterval(tm); toast("Time's up — submitting your answers.", 'bad'); send(true); } }, 1000); SH.onLeave(() => clearInterval(tm)); }
      window.onbeforeunload = () => sent ? null : 'Your quiz timer keeps running if you leave.'; SH.onLeave(() => { window.onbeforeunload = null; });
      wrap.replaceChildren(...[h('div.row.between', { style: 'position:sticky;top:64px;z-index:10;background:var(--paper);padding:8px 0;border-bottom:2px dashed var(--soft-line);margin-bottom:14px' }, h('div', h('h2', { style: 'margin:0' }, quiz.title), attempt.resumed ? h('span.chip.sun', 'Resumed attempt') : null), qn, timer), ...cards, h('div.row', { style: 'justify-content:flex-end' }, h('button.btn.primary', { onclick: () => send(false) }, icon('check', 16), 'Submit answers'))]);
      window.scrollTo(0, 0);
    }
    return h('div', h('div.crumbs', h('a', { href: '#/course/' + quiz.course_id + '/quizzes' }, 'Quizzes'), ' / ', quiz.title), wrap);
  });

  /* ---------- attempt review ---------- */
  SH.route('/attempt/:id', async p => {
    const a = (await api.get('/attempts/' + p.id)).data, fresh = SH.query().r;
    return h('div', h('div.crumbs', 'Quiz review'), h('div.card', { style: 'margin-bottom:18px' }, h('div.row', { style: 'gap:24px' }, h('div.score-ring' + (a.passed ? '' : '.bad'), { style: { '--p': a.percent } }, h('div', Math.round(a.percent) + '%')),
      h('div.grow', h('h1', { style: 'margin:0' }, a.quiz_title), h('p', a.timed_out ? h('span.chip.rose', 'Timed out — scored 0') : a.passed ? h('span.chip.green', 'Passed') : h('span.chip.rose', 'Below pass mark'), ` ${a.score} of ${a.max_score} points`), a.student ? h('div.small.muted', a.student + ' · ' + F.dt(a.submitted_at)) : null,
        h('div.row', h('button.btn.small', { onclick: () => history.back() }, 'Back'))))),
      a.questions.map((q, i) => h('div.card.q-card', h('div.row', { style: 'align-items:flex-start;flex-wrap:nowrap' }, h('span.q-num', { style: q.correct ? 'background:var(--forest);color:#fff' : 'background:var(--rose);color:#fff' }, i + 1), h('div.grow', h('h3', { style: 'margin:0' }, q.text), h('div.small.muted', q.correct ? 'Correct' : 'Not correct', ' · ', q.points, ' pt'))),
        q.options.map(o => h('div.opt' + (o.is_correct ? '.right' : o.chosen ? '.wrong' : ''), { style: 'cursor:default' }, icon(o.is_correct ? 'check' : o.chosen ? 'x' : 'dots', 16), h('span.grow', o.text), o.chosen ? h('span.tiny', 'your answer') : o.is_correct ? h('span.tiny', 'correct') : null)), q.explanation ? h('div.note.info', { style: 'margin:10px 0 0' }, h('b', 'Why: '), q.explanation) : null)));
  });

  /* ---------- assignments list ---------- */
  V.courseAssignments = async function (c) {
    const as = (await api.get(`/courses/${c.id}/assignments`)).data;
    const bar = c.staff ? h('div.row', { style: 'margin-bottom:14px' }, h('a.btn.primary', { href: `#/course/${c.id}/edit/assignments` }, icon('plus', 16), 'Manage assignments')) : null;
    if (!as.length) return h('div', bar, h('div.card', ui.empty('file', 'No assignments yet')));
    return h('div', bar, h('div.col', as.map(a => {
      const sb = a.sub_status === 'graded' ? ui.chip(`Graded ${+a.sub_grade}/${a.max_points}`, 'green') : a.sub_status === 'returned' ? ui.chip('Returned — revise', 'sun') : a.sub_status ? ui.chip(a.sub_late ? 'Submitted late' : 'Submitted', 'sky') : a.past ? ui.chip(a.allow_late ? 'Overdue' : 'Missed', 'rose') : ui.chip('Not submitted', 'sun');
      return h('a.card.hover.row', { href: '#/assignment/' + a.id, style: 'flex-wrap:nowrap' }, h('span.q-num', { style: 'background:var(--tang)' }, icon('file', 18)), h('div.grow', h('h3', { style: 'margin:0' }, a.title, !a.published ? ui.chip('draft', 'sun') : null), h('div.small.muted', `Due ${F.dt(a.due_at)} · ${a.max_points} points`)),
        c.staff ? h('div.right.small', h('b', a.submitted + '/' + a.class_size), ' submitted · ', h('b', a.graded), ' graded') : sb);
    })));
  };

  /* ---------- assignment page ---------- */
  SH.route('/assignment/:id', async p => {
    const a = (await api.get('/assignments/' + p.id)).data, back = h('div.crumbs', h('a', { href: `#/course/${a.course_id}/assignments` }, 'Assignments'), ' / ', a.title);
    const head = h('div.card', h('div.row.between', h('h1', { style: 'margin:0' }, a.title), a.past ? ui.chip(a.allow_late ? 'Past due — late work allowed' : 'Closed', 'rose') : ui.chip('Due ' + F.rel(a.due_at), 'sun')), h('div.small.muted', `Due ${F.dt(a.due_at)} · ${a.max_points} points`), h('hr.divider'), h('p', { style: 'white-space:pre-line' }, a.instructions || 'No extra instructions.'));
    if (a.staff) return h('div', back, head, await gradingPanel(a));
    const m = a.mine, locked = m && m.status === 'graded', closed = a.past && !a.allow_late;
    const text = h('textarea', { name: 'text', rows: 7, placeholder: 'Write your answer or explain your work…' }, m ? m.text || '' : ''), file = h('input', { type: 'file', name: 'file' }), err = h('div.err');
    const form = h('form', { onsubmit: async e => { e.preventDefault(); err.textContent = ''; const fd = new FormData(); fd.append('text', text.value); if (file.files[0]) fd.append('file', file.files[0]); const b = form.querySelector('button'); b.disabled = true; try { const r = await api.post(`/assignments/${a.id}/submit`, fd); toast(r.message, r.late ? 'bad' : 'ok'); SH.render(); } catch (x) { err.textContent = x.message; } finally { b.disabled = false; } } },
      ui.field('Your answer', text), ui.field('Attach a file (optional)', file, m && m.file_name ? `Current file: ${m.file_name}. Choosing a new one replaces it.` : 'Max 8 MB. Zip, PDF, images, documents and code files are accepted.'), err, h('button.btn.primary', { type: 'submit' }, icon('upload', 16), m ? 'Resubmit' : 'Submit'));
    return h('div', back, head, h('div.card', { style: 'margin-top:16px' }, h('h3', 'Your submission'),
      m ? h('div.note' + (m.status === 'graded' ? '.ok' : m.status === 'returned' ? '' : '.info'), h('b', m.status === 'graded' ? `Graded: ${+m.grade}/${a.max_points}` : m.status === 'returned' ? 'Returned for revision' : 'Submitted — waiting for your teacher'), ' · ' + F.dt(m.submitted_at), m.is_late ? ' · late' : '', m.feedback ? h('div', { style: 'margin-top:6px' }, h('b', 'Feedback: '), m.feedback) : null) : null,
      locked ? h('p.muted', 'This work has been graded and is now locked. Ask your teacher to return it if you need to revise.') : closed ? h('div.note.bad', 'The deadline has passed and late work is not accepted.') : form));
  });
  async function gradingPanel(a) {
    const r = await api.get(`/assignments/${a.id}/submissions`), box = h('div.table-wrap', { style: 'margin-top:16px' });
    const draw = rows => box.replaceChildren(h('table', h('thead', h('tr', ['Student', 'Submitted', 'Status', 'Grade', ''].map(t => h('th', t)))), h('tbody', rows.map(s => h('tr', h('td', ui.avatarLine({ name: s.name, color: s.color })), h('td', s.id ? [F.dt(s.submitted_at), s.is_late ? h('span.chip.rose', { style: 'margin-left:6px' }, 'late') : null] : h('span.muted', '—')), h('td', s.id ? ui.chip(s.status, s.status === 'graded' ? 'green' : s.status === 'returned' ? 'sun' : 'sky') : h('span.muted', 'not submitted')), h('td', s.grade !== null && s.grade !== undefined ? `${+s.grade}/${r.assignment.max_points}` : '—'), h('td', s.id ? h('button.btn.small', { onclick: () => gradeModal(s) }, s.status === 'graded' ? 'Edit' : 'Grade') : null))))));
    function gradeModal(s) {
      const g = h('input', { name: 'grade', type: 'number', min: 0, max: r.assignment.max_points, step: '0.5', value: s.grade ?? '', required: true }), fb = h('textarea', { name: 'feedback', rows: 4 }, s.feedback || ''), ret = h('input', { type: 'checkbox', name: 'return' });
      const f = h('form', h('div.note.info', h('b', s.name), h('div', { style: 'white-space:pre-line;margin-top:4px' }, s.text || '(no text)'), s.file_name ? h('div', { style: 'margin-top:6px' }, h('a.btn.small', { href: '/api/files/submission/' + s.id, download: s.file_name }, icon('download', 14), s.file_name)) : null), ui.field(`Grade (out of ${r.assignment.max_points})`, g), ui.field('Feedback', fb), h('label.row', { style: 'font-weight:500' }, ret, 'Return to the student for revision instead of finalising'));
      SH.formModal({ title: 'Grade submission', form: f, submit: 'Save grade', onSubmit: async () => { const x = await api.post(`/submissions/${s.id}/grade`, { grade: +g.value, feedback: fb.value, return: ret.checked }); toast(x.message); const n = await api.get(`/assignments/${a.id}/submissions`); draw(n.data); } });
    }
    draw(r.data); const done = r.data.filter(x => x.status === 'graded').length, sub = r.data.filter(x => x.id).length;
    return h('div', h('div.row', { style: 'margin-top:16px' }, ui.chip(`${sub}/${r.data.length} submitted`, 'sky'), ui.chip(`${done} graded`, 'green'), ui.chip(`${r.data.filter(x => x.status === 'submitted').length} waiting`, 'tang')), box);
  }
  SH.route('/quiz-results/:id', async p => {
    const r = await api.get(`/quizzes/${p.id}/results`);
    return h('div', h('div.page-head', h('div', h('div.crumbs', 'Quiz results'), h('h1', r.quiz.title)), r.average !== null ? h('span.chip.sky.right', 'Class average ' + r.average + '%') : null),
      h('div.grid.split-even', h('div.table-wrap', h('table', h('thead', h('tr', ['Student', 'Attempts', 'Best', ''].map(t => h('th', t)))), h('tbody', r.data.map(s => h('tr', h('td', ui.avatarLine({ name: s.name, color: s.color })), h('td', s.attempts), h('td', ui.gradeChip(s.best)), h('td', s.best_attempt ? h('a.btn.small', { href: '#/attempt/' + s.best_attempt }, 'Review') : null)))))),
        h('div.card', h('h3', 'Question analysis'), h('p.small.muted', 'Share of attempts that got each question fully right. Low bars may mean the question needs another look.'), r.analysis.map((q, i) => h('div', { style: 'margin-bottom:12px' }, h('div.small', h('b', `Q${i + 1}. `), q.text), h('div.row', { style: 'flex-wrap:nowrap' }, h('div.grow', ui.bar(q.correct_pct || 0, q.correct_pct !== null && q.correct_pct < 50 ? 'tang' : '')), h('b.small', q.correct_pct === null ? '—' : q.correct_pct + '%')))))));
  });

  /* ---------- gradebook ---------- */
  V.courseGrades = async function (c) {
    const r = await api.get(`/courses/${c.id}/grades`);
    if (!c.staff) { const m = r.mine; return h('div.grid.split-even', h('div.card', h('h3', 'Overall'), h('div.row', { style: 'gap:20px' }, h('div.score-ring' + (m.final < c.pass_mark ? '.bad' : ''), { style: { '--p': m.final } }, h('div', Math.round(m.final) + '%')), h('div', h('div', 'Grade ', h('b', m.letter)), h('div.small.muted', `Pass mark ${c.pass_mark}%`), h('div.small.muted', 'Lessons 30% · Quizzes 35% · Assignments 35%')))),
        h('div.card', h('h3', 'Breakdown'), h('div.list', h('div.row.between', 'Lessons', ui.gradeChip(m.lessons.pct)), m.quizzes.map(q => h('div.row.between', q.title, q.best === null ? h('span.muted', '—') : ui.gradeChip(+q.best))), m.assignments.map(a => h('div.row.between', a.title, a.status === 'graded' ? ui.gradeChip(a.grade / a.max_points * 100) : h('span.muted', a.status || (a.past ? 'missed' : 'open')))))));
    }
    return h('div', h('div.row', { style: 'margin-bottom:14px' }, ui.chip(r.data.length + ' students'), r.average !== null ? ui.chip('Average ' + r.average + '%', 'sky') : null, h('a.btn.small.right', { href: `/api/courses/${c.id}/grades.csv`, download: '' }, icon('download', 14), 'Export CSV')),
      h('div.table-wrap', h('table.matrix', h('thead', h('tr', h('th', 'Student'), h('th', 'Lessons'), r.quizzes.map(q => h('th', { title: q.title }, 'Q: ' + q.title.slice(0, 14))), r.assignments.map(a => h('th', { title: a.title }, 'A: ' + a.title.slice(0, 14))), h('th', 'Final'), h('th', 'Grade'))),
        h('tbody', r.data.map(s => h('tr', h('td', ui.avatarLine({ name: s.name, color: s.color })), h('td.cell', s.lessons + '%'), s.quizzes.map(x => h('td.cell' + (x === null ? '.none' : x < 50 ? '.low' : ''), x === null ? '—' : Math.round(x))), s.assignments.map((x, i) => h('td.cell' + (x === null ? '.none' : ''), x === null ? '—' : x, s.late[i] ? h('sup', { title: 'late' }, '⏱') : null)), h('td.cell', ui.gradeChip(s.final)), h('td.cell', h('b', s.letter), s.complete ? h('span', { title: 'Course complete' }, ' ✓') : null)))))));
  };
  SH.route('/grades', async () => { const r = (await api.get('/my/grades')).data; return h('div', h('div.page-head', h('h1', 'My grades')), r.length ? h('div.table-wrap', h('table', h('thead', h('tr', ['Course', 'Lessons', 'Current', 'Grade', 'Status'].map(t => h('th', t)))), h('tbody', r.map(c => h('tr', h('td', h('a', { href: `#/course/${c.id}/grades` }, h('b', c.title))), h('td', { style: 'min-width:120px' }, ui.bar(c.lessons)), h('td', ui.gradeChip(c.final)), h('td', h('b', c.letter)), h('td', ui.chip(c.status, c.status === 'completed' ? 'green' : 'sky'))))))) : ui.empty('chart', 'No grades yet', 'Enrol in a course to start.')); }, { roles: ['student'] });

  /* ---------- people ---------- */
  V.coursePeople = async function (c) {
    const r = await api.get(`/courses/${c.id}/people`);
    return h('div.grid.split-rev', h('div.card', h('h3', 'Teacher'), ui.avatarLine(r.teacher, r.teacher.headline)), h('div.card', h('h3', `Classmates (${r.data.length})`), c.staff ? h('div.table-wrap', { style: 'box-shadow:none' }, h('table', h('thead', h('tr', ['Student', 'Progress', 'Last active'].map(t => h('th', t)))), h('tbody', r.data.map(s => h('tr', h('td', ui.avatarLine(s)), h('td', { style: 'min-width:140px' }, ui.bar(s.pct), h('span.tiny.muted', s.pct + '%')), h('td.small.muted', s.last_active ? F.rel(s.last_active) : 'never')))))) : h('div.grid.gauto', { style: 'gap:8px' }, r.data.map(s => ui.avatarLine(s, s.headline)))));
  };

  /* ---------- discussion ---------- */
  V.courseDiscuss = async function (c, sub) {
    if (sub) return thread(c, +sub);
    const list = (await api.get(`/courses/${c.id}/threads`)).data;
    return h('div', h('div.row', { style: 'margin-bottom:14px' }, h('button.btn.primary', { onclick: () => { const f = h('form', ui.field('Title', h('input', { name: 'title', required: true, maxlength: 140 })), ui.field('Your question or topic', h('textarea', { name: 'body', rows: 6 }))); SH.formModal({ title: 'Start a discussion', form: f, submit: 'Post', onSubmit: async () => { const r = await api.post(`/courses/${c.id}/threads`, SH.form(f)); toast(r.message); SH.go(`#/course/${c.id}/discuss/${r.id}`); } }); } }, icon('plus', 16), 'New discussion')),
      list.length ? h('div.col', list.map(t => h('a.card.hover.row', { href: `#/course/${c.id}/discuss/${t.id}`, style: 'flex-wrap:nowrap' }, SH.avatar(t), h('div.grow', h('div.row', { style: 'gap:6px' }, t.pinned ? ui.chip('pinned', 'tang') : null, t.locked ? ui.chip('locked', 'rose') : null, t.answered ? ui.chip('answered', 'green') : null, h('b', t.title)), h('div.small.muted', `${t.name} · ${F.rel(t.last_activity)}`), h('div.small', t.preview + '…')), h('span.chip', icon('chat', 13), t.replies)))) : h('div.card', ui.empty('chat', 'No discussions yet', 'Ask the first question!')));
  };
  async function thread(c, id) {
    const t = (await api.get('/threads/' + id)).data, me = SH.user, canMod = t.staff;
    const reply = h('textarea', { rows: 4, placeholder: t.locked ? 'This discussion is locked.' : 'Write a reply…', disabled: t.locked }), err = h('div.err');
    return h('div', ui.back(`#/course/${c.id}/discuss`, 'All discussions'),
      h('div.card', { style: 'margin:12px 0' }, h('div.row', t.pinned ? ui.chip('pinned', 'tang') : null, t.locked ? ui.chip('locked', 'rose') : null, h('h2', { style: 'margin:0' }, t.title)), h('div.row', { style: 'margin:8px 0' }, SH.avatar(t), h('span', h('b', t.name), t.role !== 'student' ? ui.chip(t.role, 'tang') : null, h('span.small.muted', ' · ' + F.rel(t.created_at)))), h('p', { style: 'white-space:pre-line' }, t.body),
        h('div.row', canMod ? [h('button.btn.small', { onclick: async () => { toast((await api.post(`/threads/${id}/pin`)).message); SH.render(); } }, t.pinned ? 'Unpin' : 'Pin'), h('button.btn.small', { onclick: async () => { toast((await api.post(`/threads/${id}/lock`)).message); SH.render(); } }, t.locked ? 'Unlock' : 'Lock')] : null, (canMod || t.user_id === me.id) ? h('button.btn.small.danger', { onclick: async () => { if (await SH.confirm({ message: 'Delete this discussion and all its replies?', ok: 'Delete' })) { toast((await api.del('/threads/' + id)).message); SH.go(`#/course/${c.id}/discuss`); } } }, 'Delete') : null)),
      h('h3', `${t.replies.length} repl${t.replies.length === 1 ? 'y' : 'ies'}`),
      h('div.col', t.replies.map(r => h('div.card.tight' + (r.is_answer ? '' : '.flat'), { style: r.is_answer ? 'border-color:var(--forest);background:var(--forest-bg)' : '' }, h('div.row', SH.avatar(r, 'sm'), h('b', r.name), r.role !== 'student' ? ui.chip(r.role, 'tang') : null, h('span.small.muted', F.rel(r.created_at)), r.is_answer ? ui.chip('✓ answer', 'green') : null),
        h('p', { style: 'white-space:pre-line;margin:6px 0' }, r.body), h('div.row', (canMod || t.user_id === me.id) ? h('button.btn.small.ghost', { onclick: async () => { toast((await api.post(`/replies/${r.id}/answer`)).message); SH.render(); } }, r.is_answer ? 'Unmark answer' : 'Mark as answer') : null, (canMod || r.user_id === me.id) ? h('button.btn.small.ghost', { onclick: async () => { if (await SH.confirm({ message: 'Delete this reply?', ok: 'Delete' })) { await api.del('/replies/' + r.id); SH.render(); } } }, 'Delete') : null)))),
      h('div.card', { style: 'margin-top:14px' }, reply, err, h('button.btn.primary', { disabled: t.locked, onclick: async e => { err.textContent = ''; try { await api.post(`/threads/${id}/replies`, { body: reply.value }); SH.render(); } catch (x) { err.textContent = x.message; } } }, icon('send', 16), 'Reply')));
  }
})();
