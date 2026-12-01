/* End-to-end API + Socket.IO tests for StudyHall.
 * Needs: MySQL with a freshly imported sql/database.sql, and the server running (npm start).
 *   BASE_URL=http://localhost:3000 npm test                                                   */
process.env.TZ = process.env.TZ || 'Asia/Colombo';
const { io } = require('socket.io-client'); const db = require('../src/db');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
let pass = 0, fail = 0; const failures = [];
const ok = (name, cond, extra) => { if (cond) pass++; else { fail++; failures.push(name); console.log('  ✗ FAIL:', name, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : ''); } };
const section = t => console.log('\n▶ ' + t);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const two = n => String(n).padStart(2, '0'); const ldt = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
const inMin = m => ldt(new Date(Date.now() + m * 60000)); const RUN = Date.now().toString(36);

class Client {
  constructor() { this.cookie = ''; }
  async req(method, url, body, o = {}) {
    const headers = { Cookie: this.cookie }; if (!o.noCsrf) headers['X-Requested-With'] = 'StudyHall'; let b;
    if (body instanceof FormData) b = body; else if (body !== undefined) { headers['Content-Type'] = o.rawBody ? 'application/json' : 'application/json'; b = o.rawBody ? body : JSON.stringify(body); }
    const r = await fetch(BASE + '/api' + url, { method, headers, body: b, redirect: 'manual' }); const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
    for (const c of sc) { const m = c.match(/^(sh_token)=([^;]*)/); if (m) this.cookie = m[2] ? `sh_token=${m[2]}` : ''; }
    const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch (e) { } return { status: r.status, body: json, text, headers: r.headers };
  }
  get(u) { return this.req('GET', u); } post(u, b) { return this.req('POST', u, b === undefined ? {} : b); } patch(u, b) { return this.req('PATCH', u, b); } del(u) { return this.req('DELETE', u); }
}
async function login(email, pw) { const c = new Client(); const r = await c.post('/auth/login', { email, password: pw }); if (r.status !== 200) throw new Error('login failed for ' + email + ': ' + r.text); c.user = r.body.user; return c; }
async function newStudent(tag) { const c = new Client(); const email = `${tag}.${RUN}@test.lk`; const r = await c.post('/auth/register', { name: 'Test ' + tag, email, password: 'passw0rd1' }); if (r.status !== 201 && r.status !== 200) throw new Error('register failed ' + r.text); c.user = r.body.user; c.email = email; return c; }
const file = (name, content = 'hello world') => { const fd = new FormData(); fd.append('file', new Blob([content]), name); return fd; };
const sub = (text, f) => { const fd = new FormData(); if (text !== undefined) fd.append('text', text); if (f) fd.append('file', new Blob(['data']), f); return fd; };
const cookieOf = c => c.cookie;
const wait = (s, ev, ms = 2500) => new Promise(res => { let done = false; const t = setTimeout(() => { if (!done) { done = true; s.off(ev, h); res(null); } }, ms); const h = d => { if (!done) { done = true; clearTimeout(t); res(d === undefined ? true : d); } }; s.once(ev, h); });
const waitP = (sock, pred, ms = 2500) => new Promise(res => { const t = setTimeout(() => { sock.off('presence', h); res(null); }, ms); const h = d => { if (pred(d)) { clearTimeout(t); sock.off('presence', h); res(d); } }; sock.on('presence', h); });
const connect = c => new Promise((res, rej) => { const s = io(BASE, { extraHeaders: { cookie: cookieOf(c) }, transports: ['websocket'], forceNew: true, reconnection: false }); s.on('connect', () => res(s)); s.on('connect_error', e => rej(e)); });
const joinRoom = (s, id) => new Promise(res => s.emit('join', id, res));

(async () => {
  const t0 = Date.now();
  /* ============ 1. security basics ============ */
  section('Security, auth and guards');
  const anon = new Client(); let r = await anon.get('/dashboard'); ok('anonymous dashboard → 401', r.status === 401);
  r = await anon.get('/courses'); ok('catalog is public', r.status === 200 && r.body.data.length >= 9, r.status);
  r = await anon.post('/auth/login', { email: 'student1@studyhall.lk', password: 'student123' }); ok('login works', r.status === 200 && r.body.user.role === 'student');
  const noCsrf = new Client(); noCsrf.cookie = anon.cookie; r = await noCsrf.req('POST', '/auth/logout', {}, { noCsrf: true }); ok('POST without X-Requested-With header → 403 (CSRF defence)', r.status === 403, r.status);
  r = await anon.req('GET', '/auth/me'); ok('/auth/me returns the session user', r.body.user && r.body.user.email === 'student1@studyhall.lk');
  r = await new Client().post('/auth/login', { email: 'student1@studyhall.lk', password: 'wrong-pass' }); ok('wrong password → 401', r.status === 401 && /Invalid/.test(r.body.message));
  r = await new Client().post('/auth/login', { email: 'nobody@studyhall.lk', password: 'x' }); ok('unknown email gives the same 401 message (no user enumeration)', r.status === 401 && /Invalid email or password/.test(r.body.message));
  const th = new Client(); let last; for (let i = 0; i < 6; i++) last = await th.post('/auth/login', { email: `throttle.${RUN}@test.lk`, password: 'nope' }); ok('login throttled after repeated failures → 429', last.status === 429, last.status);
  r = await new Client().req('POST', '/auth/login', '{bad json', { rawBody: true }); ok('malformed JSON → 400 JSON error', r.status === 400 && r.body && r.body.success === false, r.status);
  r = await new Client().get('/nope'); ok('unknown API endpoint → JSON 404', r.status === 404 && r.body.success === false);
  const home = await fetch(BASE + '/'); const csp = home.headers.get('content-security-policy') || ''; ok('CSP header set and blocks inline scripts', /script-src 'self'/.test(csp) && /script-src-attr 'none'/.test(csp)); ok('SPA index served', (await home.text()).includes('StudyHall'));
  ok('static CSS served', (await fetch(BASE + '/css/style.css')).status === 200); ok('sample video served from /media', (await fetch(BASE + '/media/sample-lesson.mp4')).status === 200);
  const spa = await fetch(BASE + '/some/deep/link'); ok('unknown page falls back to the SPA', spa.status === 200 && (await spa.text()).includes('<div id="root">'));

  r = await new Client().post('/auth/register', { name: 'Weak Pw', email: `weak.${RUN}@test.lk`, password: 'short' }); ok('weak password rejected on register', r.status === 422);
  r = await new Client().post('/auth/register', { name: 'No Digits', email: `nd.${RUN}@test.lk`, password: 'onlyletters' }); ok('password without a number rejected', r.status === 422);
  const sA = await newStudent('alice'); ok('student registered and signed in', sA.user.role === 'student');
  r = await new Client().post('/auth/register', { name: 'Dup', email: sA.email, password: 'passw0rd1' }); ok('duplicate email → 409', r.status === 409);
  r = await new Client().post('/auth/register', { name: 'Evil', email: `evil.${RUN}@test.lk`, password: 'passw0rd1', role: 'admin' }); ok('registration cannot self-assign admin', (r.body.user || {}).role === 'student');
  r = await sA.post('/auth/password', { old_password: 'bad', new_password: 'newpassw0rd' }); ok('password change needs the right current password', r.status === 422);
  r = await sA.post('/auth/password', { old_password: 'passw0rd1', new_password: 'newpassw0rd' }); ok('password changed', r.status === 200); r = await new Client().post('/auth/login', { email: sA.email, password: 'newpassw0rd' }); ok('new password works', r.status === 200);
  r = await sA.patch('/auth/profile', { name: 'Alice Tester', headline: 'Learner', bio: 'Hi', color: 3 }); ok('profile updated', r.status === 200 && r.body.user.name === 'Alice Tester');
  const T1 = await login('teacher1@studyhall.lk', 'teach123'), T2 = await login('teacher2@studyhall.lk', 'teach123'), AD = await login('admin@studyhall.lk', 'admin123'), S1 = await login('student1@studyhall.lk', 'student123'), S2 = await login('student2@studyhall.lk', 'student123');
  r = await sA.post('/courses', { title: 'Hacker course', summary: 'Should not work at all', category_id: 1 }); ok('student cannot create a course', r.status === 403);
  r = await sA.get('/admin/users'); ok('student cannot open admin API', r.status === 403); r = await T1.get('/admin/users'); ok('teacher cannot open admin API', r.status === 403);
  r = await sA.get('/courses/10'); ok('draft course hidden from students (404)', r.status === 404); r = await T1.get('/courses?scope=mine'); ok('teacher "mine" lists own courses only', r.body.data.length >= 1 && r.body.data.every(c => c.teacher_id === T1.user.id));
  r = await sA.post('/auth/logout'); r = await sA.get('/auth/me'); ok('logout clears the session (/auth/me has no user)', r.status === 200 && r.body.user === null); r = await sA.get('/dashboard'); ok('after logout protected endpoints → 401', r.status === 401); await sA.post('/auth/login', { email: sA.email, password: 'newpassw0rd' });

  /* ============ 2. catalog, enrolment ============ */
  section('Catalog and enrolment');
  r = await S1.get('/courses?q=python'); ok('search by title', r.body.data.length >= 1 && r.body.data.every(c => /python/i.test(c.title + c.summary + c.teacher_name)));
  r = await S1.get('/courses?level=Advanced'); ok('level filter', r.body.data.every(c => c.level === 'Advanced'));
  r = await S1.get('/categories'); ok('categories listed with counts', r.body.data.length >= 5);
  r = await S1.get('/courses'); const priv = r.body.data.find(c => c.is_private); ok('private course flagged but listed', !!priv); r = await S1.get('/courses/' + priv.id); ok('enrolment code is not leaked to students', r.body.data.enroll_code === undefined);
  const pc = priv.id; const B = await newStudent('bob'); r = await B.post(`/courses/${pc}/enroll`, { code: 'WRONG' }); ok('wrong enrolment code rejected', r.status === 422);
  r = await B.post(`/courses/${pc}/enroll`, { code: 'math2026' }); ok('correct code enrols (case-insensitive)', r.status === 201, r.body);
  r = await B.post(`/courses/${pc}/enroll`, { code: 'MATH2026' }); ok('double enrolment → 409', r.status === 409);
  r = await B.post(`/courses/${pc}/unenroll`); ok('unenroll', r.status === 200); r = await B.get(`/courses/${pc}/outline`); ok('after leaving, lessons are locked again', r.body.data.flatMap(s => s.lessons).every(l => l.locked || l.is_preview));
  r = await sA.get('/lessons/6'); ok('lesson of an unenrolled course → 403', r.status === 403);
  r = await T1.post(`/courses/1/enroll`); ok('teachers cannot enrol as students', r.status === 403);
  const out1 = (await sA.get('/courses/1/outline')).body.data; const prev = out1.flatMap(s => s.lessons).find(l => l.is_preview); if (prev) { r = await sA.get('/lessons/' + prev.id); ok('free-preview lessons open without enrolling', r.status === 200); } else ok('(no preview lesson in seed; skipped)', true);

  /* ============ 3. teacher builds a course ============ */
  section('Course authoring');
  r = await T1.post('/courses', { title: 'Test Driven Course ' + RUN, summary: 'A course built by the end-to-end test suite.', description: 'desc', category_id: 1, level: 'Beginner', color: 2, pass_mark: 50, capacity: null }); ok('teacher creates a draft course', r.status === 201, r.body); const CID = r.body.id;
  r = await T1.post('/courses', { title: 'x', summary: 'short', category_id: 1 }); ok('validation: title/summary too short → 422', r.status === 422);
  r = await T1.patch(`/courses/${CID}`, { status: 'published' }); ok('cannot publish a course with no lessons', r.status === 409);
  r = await sA.get('/courses/' + CID); ok('draft is invisible to students', r.status === 404);
  r = await T2.patch(`/courses/${CID}`, { title: 'Hijack attempt course' }); ok('another teacher cannot edit it (draft is hidden → 404, published → 403)', r.status === 403 || r.status === 404, r.status);
  r = await T1.post(`/courses/${CID}/sections`, { title: 'Week 1' }); ok('section created', r.status === 201); const SEC1 = r.body.id; r = await T1.post(`/courses/${CID}/sections`, { title: 'Week 2' }); const SEC2 = r.body.id;
  r = await T1.post(`/sections/${SEC1}/lessons`, { title: 'Intro notes', type: 'text', body: '# Hello\n- one\n- two', duration_min: 5 }); ok('text lesson created', r.status === 201); const L1 = r.body.id;
  r = await T1.post(`/sections/${SEC1}/lessons`, { title: 'Bad video', type: 'video', video_url: 'javascript:alert(1)' }); ok('video lesson rejects javascript: URLs', r.status === 422);
  r = await T1.post(`/sections/${SEC1}/lessons`, { title: 'Local video', type: 'video', video_url: '/media/sample-lesson.mp4', duration_min: 3 }); ok('video lesson with local /media URL', r.status === 201); const L2 = r.body.id;
  r = await T1.post(`/sections/${SEC2}/lessons`, { title: 'Reading list', type: 'link', video_url: 'https://developer.mozilla.org/', duration_min: 4 }); ok('link lesson', r.status === 201); const L3 = r.body.id;
  r = await T1.post(`/sections/${SEC2}/lessons`, { title: 'Cheat sheet', type: 'file', duration_min: 2 }); const L4 = r.body.id; r = await T1.post(`/lessons/${L4}/file`, file('cheat.exe')); ok('executable uploads rejected', r.status === 422, r.body);
  r = await T1.post(`/lessons/${L4}/file`, file('cheat.md', '# Cheat sheet')); ok('markdown upload accepted', r.status === 200, r.body);
  r = await T1.post(`/sections/${SEC1}/move`, { dir: 'down' }); r = await T1.get(`/courses/${CID}/outline`); ok('section can be moved down', r.body.data[0].id === SEC2);
  r = await T1.post(`/lessons/${L2}/move`, { dir: 'up' }); r = await T1.get(`/courses/${CID}/outline`); const s1 = r.body.data.find(s => s.id === SEC1); ok('lesson can be moved up', s1.lessons[0].id === L2);
  r = await T1.patch(`/courses/${CID}`, { status: 'published' }); ok('course publishes once it has lessons', r.status === 200, r.body);
  r = await T1.post(`/sections/${SEC2}/lessons`, { title: 'To delete', type: 'text', body: 'x' }); const LD = r.body.id; r = await T1.del('/lessons/' + LD); ok('lesson deleted', r.status === 200);
  r = await T2.del('/lessons/' + L1); ok("other teacher cannot delete someone else's lesson", r.status === 403);

  /* ============ 4. quizzes ============ */
  section('Quiz engine');
  r = await T1.post(`/courses/${CID}/quizzes`, { title: 'Checkpoint quiz', time_limit_min: 5, attempts_allowed: 2, pass_percent: 60, shuffle: true }); ok('quiz created', r.status === 201, r.body); const QZ = r.body.id;
  r = await T1.patch(`/quizzes/${QZ}`, { published: true }); ok('cannot publish an empty quiz', r.status === 409);
  const mk = (type, text, opts, points = 1) => T1.post(`/quizzes/${QZ}/questions`, { type, text, points, explanation: 'Because.', options: opts });
  r = await mk('single', 'Which tag makes a link?', [{ text: '<a>', is_correct: true }, { text: '<p>', is_correct: false }, { text: '<b>', is_correct: false }]); ok('single-choice question', r.status === 201, r.body); const Q1 = r.body.id;
  r = await mk('multiple', 'Pick the CSS layout systems', [{ text: 'Flexbox', is_correct: true }, { text: 'Grid', is_correct: true }, { text: 'Tables of doom', is_correct: false }]); ok('multiple-choice question', r.status === 201); const Q2 = r.body.id;
  r = await mk('truefalse', 'HTML is a programming language.', [{ text: 'True', is_correct: false }]); ok('true/false question', r.status === 201); const Q3 = r.body.id;
  r = await mk('single', 'No correct option', [{ text: 'a', is_correct: false }, { text: 'b', is_correct: false }]); ok('single question needs exactly one correct option', r.status === 422);
  r = await mk('single', 'Duplicate options', [{ text: 'same', is_correct: true }, { text: 'Same', is_correct: false }]); ok('duplicate option texts rejected', r.status === 422);
  r = await T1.patch(`/quizzes/${QZ}`, { published: true }); ok('quiz publishes', r.status === 200, r.body);
  r = await T1.get('/quizzes/' + QZ); const qs = r.body.data.questions; ok('teacher sees correct answers', qs.length === 3 && qs[0].options.some(o => o.is_correct));
  const opt = (q, txt) => q.options.find(o => o.text === txt).id; const Qs = Object.fromEntries(qs.map(q => [q.id, q]));
  const C1 = await newStudent('carol'); await C1.post(`/courses/${CID}/enroll`);
  r = await C1.get('/quizzes/' + QZ); ok('student quiz info hides questions/answers', r.status === 200 && r.body.data.questions === undefined);
  r = await sA.post(`/quizzes/${QZ}/start`); ok('cannot start a quiz without enrolling', r.status === 403 || r.status === 401);
  r = await C1.post(`/quizzes/${QZ}/start`); ok('student starts quiz', r.status === 200 && r.body.questions.length === 3, r.body); const A1 = r.body.attempt.id, order1 = r.body.questions.map(q => q.id).join(',');
  ok('start payload never includes is_correct', !/is_correct/.test(JSON.stringify(r.body))); ok('timer limited to 5 minutes', r.body.attempt.seconds_left > 280 && r.body.attempt.seconds_left <= 300);
  r = await C1.post(`/quizzes/${QZ}/start`); ok('starting again resumes the same attempt with the same order', r.body.attempt.id === A1 && r.body.questions.map(q => q.id).join(',') === order1 && r.body.attempt.resumed !== undefined);
  r = await T1.post(`/quizzes/${QZ}/questions`, { type: 'single', text: 'Late question', explanation: 'Added while an attempt was open.', options: [{ text: 'a', is_correct: true }, { text: 'b', is_correct: false }] }); ok('questions stay editable until someone submits', r.status === 201, r.body);
  const ans1 = { [Q1]: [opt(Qs[Q1], '<a>')], [Q2]: [opt(Qs[Q2], 'Flexbox')], [Q3]: [opt(Qs[Q3], 'False')] };
  r = await C1.post(`/attempts/${A1}/submit`, { answers: ans1 }); const extra = r.body.result; ok('all-or-nothing scoring: partial multiple answer scores 0 for that question', r.status === 200 && extra.score >= 1 && extra.score <= 2, extra);
  ok('percent computed from points', Math.abs(extra.percent - Math.round(extra.score / extra.max_score * 1000) / 10) < 0.11, extra);
  r = await C1.post(`/attempts/${A1}/submit`, { answers: ans1 }); ok('cannot submit an attempt twice', r.status === 409);
  r = await T1.post(`/quizzes/${QZ}/questions`, { type: 'single', text: 'Too late question', options: [{ text: 'a', is_correct: true }, { text: 'b', is_correct: false }] }); ok('questions are locked once anyone has submitted', r.status === 409, r.body);
  r = await C1.get('/attempts/' + A1); ok('student reviews own attempt with correct answers + explanations', r.status === 200 && r.body.data.questions.every(q => q.explanation) && r.body.data.questions[0].options.some(o => o.is_correct));
  r = await B.get('/attempts/' + A1); ok("another student cannot open someone else's attempt", r.status === 403 || r.status === 404);
  r = await C1.post(`/quizzes/${QZ}/start`); const A2 = r.body.attempt.id; const allQ = r.body.questions;
  const full = (await T1.get('/quizzes/' + QZ)).body.data.questions; const perfect = {}; full.forEach(q => { perfect[q.id] = q.options.filter(o => o.is_correct).map(o => o.id); });
  r = await C1.post(`/attempts/${A2}/submit`, { answers: perfect }); ok('perfect answers score 100% and pass', r.body.result.percent === 100 && r.body.result.passed === true && r.body.result.attempts_left === 0, r.body.result);
  r = await C1.post(`/quizzes/${QZ}/start`); ok('attempts are limited (2 allowed)', r.status === 409 && /attempt/.test(r.body.message));
  const D = await newStudent('dave'); await D.post(`/courses/${CID}/enroll`); r = await D.post(`/quizzes/${QZ}/start`); const AD1 = r.body.attempt.id;
  await db.run('UPDATE quiz_attempts SET started_at = NOW() - INTERVAL 10 MINUTE WHERE id = ?', [AD1]);
  r = await D.post(`/attempts/${AD1}/submit`, { answers: perfect }); ok('server enforces the time limit: late submission scores 0 and is flagged', r.body.result.timed_out === true && r.body.result.percent === 0, r.body.result);
  r = await D.post(`/quizzes/${QZ}/start`); ok('a timed-out attempt still consumes an attempt (one left)', r.status === 200); const AD2 = r.body.attempt.id;
  await db.run('UPDATE quiz_attempts SET started_at = NOW() - INTERVAL 10 MINUTE WHERE id = ?', [AD2]); r = await D.post(`/quizzes/${QZ}/start`); ok('abandoned expired attempt is auto-closed and attempts run out', r.status === 409, r.body);
  r = await T1.patch(`/quizzes/${QZ}`, { closes_at: inMin(-5).slice(0, 16) }); const E = await newStudent('erin');
  r = await T1.get(`/courses/${CID}/quizzes`); ok('closed quiz flagged in list', r.body.data[0].closed === true);
  r = await T1.patch(`/quizzes/${QZ}`, { closes_at: null }); r = await T1.get(`/quizzes/${QZ}/results`); ok('teacher sees results + item analysis', r.status === 200 && r.body.analysis.length >= 3 && r.body.data.some(x => x.best === 100), r.body.analysis);
  r = await C1.get(`/quizzes/${QZ}/results`); ok('students cannot see class results', r.status === 403);

  /* ============ 5. assignments ============ */
  section('Assignments');
  r = await T1.post(`/courses/${CID}/assignments`, { title: 'Build a page', instructions: 'Make it nice', due_at: inMin(60 * 24 * 3), max_points: 50, allow_late: true }); ok('assignment created', r.status === 201, r.body); const AS = r.body.id;
  r = await T1.post(`/courses/${CID}/assignments`, { title: 'Closed task', instructions: 'No late work', due_at: inMin(-60), max_points: 10, allow_late: false }); const ASX = r.body.id; r = await T1.post(`/courses/${CID}/assignments`, { title: 'Overdue but open', instructions: 'Late ok', due_at: inMin(-120), max_points: 10, allow_late: true }); const ASL = r.body.id;
  r = await C1.post(`/assignments/${AS}/submit`, sub('short')); ok('too-short answer rejected', r.status === 422);
  r = await C1.post(`/assignments/${AS}/submit`, sub('')); ok('empty submission rejected', r.status === 422);
  r = await C1.post(`/assignments/${AS}/submit`, sub('Here is my full answer for the task.', 'work.exe')); ok('forbidden file type rejected', r.status === 422);
  r = await C1.post(`/assignments/${AS}/submit`, sub('Here is my full answer for the task.', 'work.zip')); ok('submission with file accepted', r.status === 201 && r.body.late === false, r.body);
  r = await C1.post(`/assignments/${AS}/submit`, sub('Improved answer with more detail added.')); ok('resubmission allowed before grading (keeps file)', r.status === 200); r = await C1.get('/assignments/' + AS); ok('file kept on resubmit', r.body.data.mine.file_name === 'work.zip' && /Improved/.test(r.body.data.mine.text));
  r = await C1.post(`/assignments/${ASX}/submit`, sub('Trying after the deadline here.')); ok('deadline passed + late not allowed → 409', r.status === 409);
  r = await C1.post(`/assignments/${ASL}/submit`, sub('This one is handed in late on purpose.')); ok('late work accepted and flagged late', r.status === 201 && r.body.late === true, r.body);
  r = await sA.post(`/assignments/${AS}/submit`, sub('I am not enrolled in this course.')); ok('non-enrolled student cannot submit', r.status === 403);
  r = await C1.get(`/assignments/${AS}/submissions`); ok('students cannot list submissions', r.status === 403);
  r = await T2.get(`/assignments/${AS}/submissions`); ok('other teacher cannot list submissions', r.status === 403);
  r = await T1.get(`/assignments/${AS}/submissions`); const mine = r.body.data.find(x => x.name === 'Test carol'); ok('teacher sees submissions with file + late flag', !!mine && mine.file_name === 'work.zip'); const SUBID = mine.id;
  r = await T1.req('GET', `/files/submission/${SUBID}`); ok('teacher downloads the submitted file', r.status === 200);
  r = await B.req('GET', `/files/submission/${SUBID}`); ok("other students cannot download someone's submission", r.status === 403 || r.status === 404);
  r = await T1.post(`/submissions/${SUBID}/grade`, { grade: 999 }); ok('grade above maximum rejected', r.status === 422);
  r = await T2.post(`/submissions/${SUBID}/grade`, { grade: 10 }); ok('other teacher cannot grade', r.status === 403);
  r = await T1.post(`/submissions/${SUBID}/grade`, { grade: 40, feedback: 'Good work, improve the layout.' }); ok('teacher grades 40/50 with feedback', r.status === 200);
  r = await C1.get('/notifications'); ok('student notified about the grade', r.body.data.some(n => n.type === 'grade'));
  r = await C1.post(`/assignments/${AS}/submit`, sub('Changing after grading is not allowed.')); ok('graded work is locked', r.status === 409);
  r = await T1.post(`/submissions/${SUBID}/grade`, { grade: 40, feedback: 'Please redo the form.', return: true }); r = await C1.post(`/assignments/${AS}/submit`, sub('Revised version after feedback from you.')); ok('returned work can be resubmitted', r.status === 200); r = await T1.post(`/submissions/${SUBID}/grade`, { grade: 45, feedback: 'Much better.' }); ok('regraded after revision', r.status === 200);
  const lateId = (await T1.get(`/assignments/${ASL}/submissions`)).body.data.find(x => x.name === 'Test carol').id; await T1.post(`/submissions/${lateId}/grade`, { grade: 8, feedback: 'ok' });
  await T1.patch(`/assignments/${ASX}`, { published: false }); await T1.del('/assignments/' + ASX);

  /* ============ 6. progress → completion → certificate ============ */
  section('Progress, completion and certificate');
  r = await C1.get(`/courses/${CID}`); ok('progress starts at 0 lessons', r.body.data.progress.lessons.done === 0); ok('no certificate yet', !r.body.data.certificate);
  r = await C1.post(`/lessons/${L1}/complete`); ok('complete lesson 1', r.status === 200 && r.body.progress.done === 1);
  r = await C1.post(`/lessons/${L1}/complete`); ok('completing twice is idempotent', r.body.progress.done === 1);
  r = await C1.del(`/lessons/${L1}/complete`); ok('can un-complete', r.body.progress.done === 0); await C1.post(`/lessons/${L1}/complete`);
  r = await T1.post(`/lessons/${L2}/complete`); ok('teachers cannot track lesson progress', r.status === 403);
  for (const l of [L2, L3]) await C1.post(`/lessons/${l}/complete`); r = await C1.get(`/courses/${CID}`); ok('3 of 4 lessons → not complete', r.body.data.progress.lessons.done === 3 && !r.body.data.progress.complete);
  r = await C1.post(`/lessons/${L4}/complete`); ok('last lesson completes the course and issues a certificate', r.body.complete === true && r.body.certificate && r.body.certificate.issued === true && /^SH-[A-Z0-9]{8}$/.test(r.body.certificate.code), r.body);
  const CODE = r.body.certificate.code; r = await C1.get(`/courses/${CID}`); const pr = r.body.data.progress;
  const expectLessons = 100, expectQuiz = 100, expectAssign = (45 + 8) / (50 + 10) * 100, w = 0.30 + 0.35 + 0.35, expected = Math.round((0.30 * expectLessons + 0.35 * expectQuiz + 0.35 * expectAssign) / w * 10) / 10;
  ok('final grade = 30% lessons + 35% quizzes + 35% assignments (' + expected + ')', Math.abs(pr.final - expected) < 0.11, { got: pr.final, expected });
  ok('enrolment marked completed', r.body.data.enrollment.status === 'completed'); ok('certificate attached to course response', r.body.data.certificate && r.body.data.certificate.code === CODE);
  r = await new Client().get('/certificates/verify/' + CODE.toLowerCase()); ok('public certificate verification (no login, case-insensitive)', r.status === 200 && r.body.data.student === 'Test carol' && r.body.data.title.includes('Test Driven'), r.body);
  r = await new Client().get('/certificates/verify/SH-FAKE0000'); ok('unknown certificate code → 404', r.status === 404);
  r = await C1.get('/certificates'); ok('student lists own certificates', r.body.data.length === 1 && r.body.data[0].code === CODE); r = await C1.get('/notifications'); ok('certificate notification sent', r.body.data.some(n => n.type === 'cert'));
  r = await C1.get('/my/grades'); ok('"my grades" summary includes the course', r.body.data.some(c => c.id === CID && c.letter));
  /* a student who finishes lessons but fails the pass mark gets no certificate */
  const F1 = await newStudent('fred'); await F1.post(`/courses/${CID}/enroll`); for (const l of [L1, L2, L3, L4]) await F1.post(`/lessons/${l}/complete`); r = await F1.get(`/courses/${CID}`); ok('quizzes not passed → course not complete, no certificate', !r.body.data.progress.complete && !r.body.data.certificate);
  /* capacity */
  r = await T1.get(`/courses/${CID}`); const cap = r.body.data.stats.students; r = await T1.patch(`/courses/${CID}`, { capacity: cap }); ok('teacher sets capacity to the current headcount', r.status === 200, r.body); r = await E.post(`/courses/${CID}/enroll`); ok('capacity enforced → 409 when full', r.status === 409 && /full/i.test(r.body.message), r.body);

  /* ============ 7. gradebook ============ */
  section('Gradebook and reports');
  r = await T1.get(`/courses/${CID}/grades`); ok('teacher gradebook matrix', r.status === 200 && r.body.quizzes.length === 1 && r.body.assignments.length >= 1 && r.body.data.length >= 2, r.body.data && r.body.data.length);
  const row = r.body.data.find(x => x.name === 'Test carol'); ok('matrix row has final, letter and completion', row && row.final === expected && !!row.letter && row.complete === true, row);
  r = await T1.req('GET', `/courses/${CID}/grades.csv`); ok('gradebook CSV export', r.status === 200 && /text\/csv/.test(r.headers.get('content-type')) && /Test carol/.test(r.text) && /Final %/.test(r.text));
  r = await C1.get(`/courses/${CID}/grades.csv`); ok('students cannot export the gradebook', r.status === 403);
  r = await C1.get(`/courses/${CID}/grades`); ok('students only see their own breakdown', r.body.mine && r.body.data === undefined);
  r = await T2.get(`/courses/${CID}/grades`); ok('other teacher cannot open the gradebook', r.status === 403);
  r = await S1.get('/dashboard'); ok('student dashboard: courses, due items, live, stats', r.body.role === 'student' && r.body.courses.length >= 4 && r.body.stats.active >= 1 && Array.isArray(r.body.due));
  r = await T1.get('/dashboard'); ok('teacher dashboard: stats + pending grading', r.body.role === 'teacher' && r.body.stats.courses >= 1 && Array.isArray(r.body.pending));
  r = await AD.get('/dashboard'); ok('admin dashboard: platform stats', r.body.role === 'admin' && r.body.stats.students >= 60 && r.body.top.length > 0 && r.body.signups.length >= 0);
  r = await S1.get('/schedule?days=30'); ok('schedule merges live classes, deadlines and quiz closings', r.status === 200 && r.body.data.every((x, i, a) => i === 0 || a[i - 1].at <= x.at) && r.body.data.some(x => x.kind === 'live'));
  r = await S2.get('/certificates'); ok('seeded student2 holds a certificate', r.body.data.length >= 1); r = await new Client().get('/certificates/verify/' + r.body.data[0].code); ok('seeded certificate verifies', r.status === 200);

  /* ============ 8. forum + announcements ============ */
  section('Discussion, announcements, notifications');
  r = await C1.post(`/courses/${CID}/threads`, { title: 'How do I centre a div?', body: 'I have tried margin auto without luck, any hints please?' }); ok('student starts a discussion', r.status === 201, r.body); const TH = r.body.id;
  r = await C1.post(`/courses/${CID}/threads`, { title: 'Spammy second post', body: 'Posting again immediately should be slowed down.' }); ok('forum rate limit between posts', r.status === 409);
  r = await sA.post(`/courses/${CID}/threads`, { title: 'Outsider post here', body: 'I am not enrolled in this course at all.' }); ok('non-enrolled user cannot post', r.status === 403);
  r = await T1.get('/notifications'); ok('teacher notified about new thread', r.body.data.some(n => n.type === 'forum'));
  r = await T1.post(`/threads/${TH}/replies`, { body: 'Use display:grid with place-items:center.' }); ok('teacher replies', r.status === 201); r = await C1.get('/notifications'); ok('asker notified of the reply', r.body.data.some(n => n.type === 'reply'));
  r = await C1.get(`/threads/${TH}`); const REP = r.body.data.replies[0].id; ok('thread shows replies', r.body.data.replies.length === 1);
  r = await C1.post(`/threads/${TH}/pin`); ok('students cannot pin', r.status === 403); r = await T1.post(`/threads/${TH}/pin`); ok('teacher pins', r.status === 200);
  r = await C1.post(`/replies/${REP}/answer`); ok('asker marks the answer', r.status === 200); r = await C1.get(`/courses/${CID}/threads`); ok('thread listed as pinned + answered', r.body.data[0].pinned === true && r.body.data[0].answered === true);
  const C2 = await newStudent('gina'); await C2.post(`/courses/${CID}/enroll`).catch(() => { }); r = await T1.post(`/threads/${TH}/lock`); r = await C1.post(`/threads/${TH}/replies`, { body: 'Thanks a lot, that works!' }); ok('locked discussion refuses replies', r.status === 409);
  r = await C1.del(`/replies/${REP}`); ok("student cannot delete the teacher's reply", r.status === 403); r = await C1.del(`/threads/${TH}`); ok('author can delete own thread', r.status === 200);
  r = await T1.post(`/courses/${CID}/announcements`, { title: 'Welcome', body: 'Please read the first lesson before Friday.' }); ok('teacher posts a course announcement', r.status === 201); r = await C1.get('/notifications'); ok('enrolled students notified', r.body.data.some(n => n.type === 'announce'));
  r = await C1.get('/announcements'); ok('student feed includes course announcement', r.body.data.some(a => a.title === 'Welcome')); r = await sA.get('/announcements'); ok('non-enrolled student does not see it', !r.body.data.some(a => a.title === 'Welcome'));
  r = await T1.post('/announcements', { title: 'Everyone', body: 'Teachers cannot post global notices.' }); ok('only admins post global announcements', r.status === 403); r = await AD.post('/announcements', { title: 'Campus closed Poya', body: 'The platform stays online all day.' }); ok('admin posts global announcement', r.status === 201); r = await sA.get('/announcements'); ok('global announcement visible to everyone', r.body.data.some(a => a.title === 'Campus closed Poya'));
  r = await C1.get('/notifications'); const nid = r.body.data[0].id, un = r.body.unread; r = await C1.post(`/notifications/${nid}/read`); r = await C1.get('/notifications'); ok('mark one notification read', r.body.unread === un - 1 || un === 0); await C1.post('/notifications/read-all'); r = await C1.get('/notifications'); ok('mark all read', r.body.unread === 0);

  /* ============ 9. live classes (REST + Socket.IO) ============ */
  section('Live classes');
  r = await T1.post(`/courses/${CID}/live`, { title: 'Far away class', starts_at: inMin(180), duration_min: 60 }); ok('teacher schedules a class', r.status === 201, r.body); const LVF = r.body.id;
  r = await T1.post(`/live/${LVF}/start`); ok('cannot start more than 30 minutes early', r.status === 409 || r.status === 422, r.body);
  r = await C1.get('/live/' + LVF); ok('students cannot enter a class that has not started', r.status === 409);
  r = await T1.post(`/courses/${CID}/live`, { title: 'Past time', starts_at: '2020-01-01 10:00', duration_min: 5 }); ok('invalid duration rejected', r.status === 422);
  r = await T1.post(`/courses/${CID}/live`, { title: 'Doubt clinic', description: 'Bring questions', starts_at: inMin(10), duration_min: 45 }); const LV = r.body.id; r = await T2.post(`/live/${LV}/start`); ok('other teacher cannot start it', r.status === 403); r = await C1.post(`/live/${LV}/start`); ok('students cannot start it', r.status === 403);
  r = await T1.post(`/live/${LV}/start`); ok('teacher starts the class', r.status === 200, r.body); r = await C1.get('/notifications'); ok('students notified the class is live', r.body.data.some(n => n.type === 'live' && /live now/.test(n.message)));
  r = await T1.del('/live/' + LV); ok('cannot delete a live class', r.status === 409); r = await C1.get(`/courses/${CID}/live`); ok('list shows can_join for live class', r.body.data.find(s => s.id === LV).can_join === true);
  const ts = await connect(T1), cs = await connect(C1), os = await connect(sA);
  const tj = await joinRoom(ts, LV); ok('teacher joins as host', tj.ok && tj.host === true);
  const cj = await joinRoom(cs, LV); ok('enrolled student joins', cj.ok && cj.host === false && cj.state.people.length === 2, cj);
  const oj = await joinRoom(os, LV); ok('non-enrolled student cannot join the room', oj.ok === false);
  let p = wait(ts, 'chat'); cs.emit('chat', 'Hello sir!'); let m = await p; ok('chat message delivered to the teacher', m && m.body === 'Hello sir!' && m.name === 'Test carol');
  let cnt = 0; ts.on('chat', () => cnt++); cs.emit('chat', 'spam 1'); cs.emit('chat', 'spam 2'); cs.emit('chat', 'spam 3'); await sleep(900); ok('chat rate-limited (700 ms)', cnt <= 2, cnt); ts.off('chat'); await sleep(750);
  p = waitP(ts, d => d.people.find(x => x.name === 'Test carol').hand); cs.emit('hand'); let pres = await p; ok('hand raise visible to the teacher', pres && pres.people.find(x => x.name === 'Test carol').hand === true);
  p = waitP(cs, d => !d.people.find(x => x.name === 'Test carol').hand); ts.emit('hand:lower', C1.user.id); pres = await p; ok('teacher can lower a hand', pres && !pres.people.find(x => x.name === 'Test carol').hand);
  p = waitP(cs, d => d.chatLocked); ts.emit('chat:lock', true); pres = await p; ok('teacher pauses chat', pres && pres.chatLocked === true); p = wait(cs, 'notice'); await sleep(750); cs.emit('chat', 'can I talk?'); m = await p; ok('paused chat blocks students', !!m); ts.emit('chat:lock', false);
  ts.emit('poll:start', { question: 'Is this clear?', options: ['Yes', 'No'] }); await wait(cs, 'poll:new'); p = waitP(ts, d => d.poll && d.poll.total === 1); cs.emit('poll:vote', 0); pres = await p; ok('quick poll: vote counted', pres && pres.poll && pres.poll.counts[0] === 1 && pres.poll.total === 1, pres && pres.poll);
  cs.emit('poll:vote', 1); await sleep(200); p = waitP(ts, d => d.poll && d.poll.open === false, 1500); ts.emit('poll:end'); pres = await p; ok('poll can be closed', pres && pres.poll.open === false);
  p = wait(cs, 'board:stroke'); ts.emit('board:stroke', { c: '#d6455d', w: 4, pts: [0.1, 0.1, 0.5, 0.5, 0.9, 0.2] }); m = await p; ok('whiteboard stroke from host reaches the student', m && m.pts.length === 6 && m.c === '#d6455d');
  p = wait(ts, 'board:stroke', 600); cs.emit('board:stroke', { c: '#000', w: 3, pts: [0, 0, 1, 1] }); m = await p; ok('students cannot draw until the teacher opens the board', m === null);
  ts.emit('board:open', true); await sleep(200); p = wait(ts, 'board:stroke'); cs.emit('board:stroke', { c: '#000', w: 3, pts: [0, 0, 1, 1] }); m = await p; ok('students can draw when the board is open', !!m);
  const late = await connect(D); const lj = await joinRoom(late, LV); ok('late joiner receives the existing board', lj.ok && lj.board.length === 2, lj.board && lj.board.length); late.disconnect();
  p = wait(cs, 'board:clear'); ts.emit('board:clear'); ok('host clears the board', !!(await p));
  p = wait(cs, 'rtc:host'); ts.emit('rtc:host', true); m = await p; ok('WebRTC: viewers told the host is sharing', m && m.on === true);
  p = wait(ts, 'rtc:viewer'); cs.emit('rtc:want'); m = await p; ok('WebRTC: host asked to connect to the viewer', m && m.viewer === cj.you);
  p = wait(cs, 'rtc:offer'); ts.emit('rtc:offer', { to: cj.you, sdp: { type: 'offer', sdp: 'v=0' } }); m = await p; ok('WebRTC: offer relayed with sender id', m && m.from === tj.you);
  p = wait(ts, 'rtc:answer'); cs.emit('rtc:answer', { to: tj.you, sdp: { type: 'answer', sdp: 'v=0' } }); m = await p; ok('WebRTC: answer relayed back', m && m.from === cj.you);
  p = wait(os, 'rtc:offer', 500); ts.emit('rtc:offer', { to: oj.you || 'nobody', sdp: {} }); ok('signalling cannot reach sockets outside the room', (await p) === null);
  await sleep(1200); r = await C1.post(`/live/${LV}/end`); ok('students cannot end a class', r.status === 403);
  p = wait(cs, 'ended'); r = await T1.post(`/live/${LV}/end`); ok('teacher ends the class', r.status === 200); ok('students receive the "ended" event', !!(await p));
  r = await C1.get('/live/' + LV); ok('ended session exposes chat log + attendance', r.body.data.status === 'ended' && r.body.data.chat.length >= 1 && r.body.data.attendance.some(a => a.name === 'Test carol'), r.body.data && r.body.data.attendance);
  r = await T1.get(`/live/${LV}/attendance.csv`); ok('attendance CSV for the teacher', r.status === 200 && /Test carol/.test(r.text) && /minutes/i.test(r.text)); r = await C1.get(`/live/${LV}/attendance.csv`); ok('attendance CSV is staff-only', r.status === 403);
  const lateJoin = await connect(C1); const lj2 = await joinRoom(lateJoin, LV); ok('cannot join an ended class', lj2.ok === false); [ts, cs, os, lateJoin].forEach(s => s.disconnect());
  r = await T1.post(`/live/${LV}/recording`, { url: 'https://example.com/rec/123' }); ok('teacher adds a recording link', r.status === 200); r = await T1.post(`/live/${LV}/recording`, { url: 'javascript:alert(1)' }); ok('recording link must be http(s)', r.status === 422);
  r = await T1.del('/live/' + LVF); ok('teacher removes a scheduled class', r.status === 200);

  /* ============ 10. admin ============ */
  section('Administration');
  r = await AD.get('/admin/users?role=teacher'); ok('admin lists teachers', r.body.data.length >= 6 && r.body.data.every(u => u.role === 'teacher'));
  r = await AD.get('/admin/users?q=student1@'); ok('admin searches users', r.body.data.length >= 1);
  r = await AD.post('/admin/users', { name: 'New Teacher', email: `nt.${RUN}@studyhall.lk`, role: 'teacher', password: 'teach1234', headline: 'Visiting lecturer' }); ok('admin creates a teacher', r.status === 201); const NT = r.body.id;
  r = await AD.post('/admin/users', { name: 'Dup', email: `nt.${RUN}@studyhall.lk`, role: 'student', password: 'teach1234' }); ok('duplicate email on create → 409', r.status === 409); r = await AD.post('/admin/users', { name: 'Bad', email: 'not-an-email', role: 'student', password: 'teach1234' }); ok('invalid email → 422', r.status === 422);
  const nt = await login(`nt.${RUN}@studyhall.lk`, 'teach1234'); ok('new teacher can sign in', nt.user.role === 'teacher');
  r = await AD.patch(`/admin/users/${NT}`, { is_active: false }); ok('admin deactivates a user', r.status === 200); r = await new Client().post('/auth/login', { email: `nt.${RUN}@studyhall.lk`, password: 'teach1234' }); ok('deactivated user cannot sign in', r.status === 401); r = await nt.get('/dashboard'); ok('existing session of a deactivated user is rejected (401)', r.status === 401, r.status);
  r = await AD.patch(`/admin/users/${AD.user.id}`, { role: 'student' }); ok('admin cannot demote themselves', r.status === 409); r = await AD.patch(`/admin/users/${T1.user.id}`, { role: 'student' }); ok('cannot demote a teacher who still has courses', r.status === 409);
  r = await AD.patch(`/admin/users/${NT}`, { is_active: true, password: 'resetpass99' }); ok('admin resets a password', r.status === 200); r = await new Client().post('/auth/login', { email: `nt.${RUN}@studyhall.lk`, password: 'resetpass99' }); ok('reset password works', r.status === 200);
  r = await AD.post('/admin/categories', { name: 'Test Cat ' + RUN, icon: 'book' }); ok('admin adds a category', r.status === 201); const CAT = r.body.id; r = await AD.post('/admin/categories', { name: 'Test Cat ' + RUN }); ok('duplicate category → 409', r.status === 409);
  r = await AD.del('/admin/categories/1'); ok('category in use cannot be deleted', r.status === 409); r = await AD.del('/admin/categories/' + CAT); ok('unused category deleted', r.status === 200);
  r = await AD.get('/admin/audit'); ok('audit log records actions', r.body.data.some(a => a.action === 'user.create') && r.body.data.some(a => a.action === 'course.create'));
  r = await AD.get('/courses?status=draft'); ok('admin can list draft courses', r.body.data.every(c => c.status === 'draft') && r.body.data.length >= 1); r = await AD.get('/courses/10'); ok('admin can open a draft course', r.status === 200);
  r = await T1.del('/courses/' + CID); ok('course with students cannot be deleted (archive instead)', r.status === 409); r = await T1.patch(`/courses/${CID}`, { status: 'archived' }); ok('course archived', r.status === 200); r = await sA.get('/courses?q=Test Driven'); ok('archived course disappears from the catalog', !r.body.data.some(c => c.id === CID));
  const tmp = (await T1.post('/courses', { title: 'Throwaway course ' + RUN, summary: 'Will be deleted straight away.', category_id: 1 })).body.id; r = await T1.del('/courses/' + tmp); ok('empty course can be deleted', r.status === 200);

  await db.pool.end().catch(() => { });
  console.log(`\n${fail ? '✗' : '✓'} ${pass} passed, ${fail} failed  (${((Date.now() - t0) / 1000).toFixed(1)} s)`); if (fail) { console.log('Failures:\n - ' + failures.join('\n - ')); process.exit(1); } process.exit(0);
})().catch(e => { console.error('TEST RUN CRASHED:', e); process.exit(2); });
