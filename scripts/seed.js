/* Generates sql/database.sql (schema + realistic sample data) and the sample lesson files.   Run: node scripts/seed.js */
const fs = require('fs'), path = require('path'), bcrypt = require('bcryptjs');
const C = require('./content'), { finalPercent } = require('../src/grading');
let seedN = 20261126; const rnd = () => { seedN |= 0; seedN = seedN + 0x6D2B79F5 | 0; let t = Math.imul(seedN ^ seedN >>> 15, 1 | seedN); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[Math.floor(rnd() * a.length)], shuffle = a => a.map(x => [rnd(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
const raw = s => ({ raw: s }), now = (min = 0) => raw(`(NOW() ${min < 0 ? '-' : '+'} INTERVAL ${Math.abs(Math.round(min))} MINUTE)`);
const q = v => v === null || v === undefined ? 'NULL' : typeof v === 'object' && v.raw ? v.raw : typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? 1 : 0) : "'" + String(v).replace(/\\/g, '\\\\').replace(/'/g, "''").replace(/\r?\n/g, '\\n') + "'";
const out = []; const ins = (table, cols, rows) => { for (let i = 0; i < rows.length; i += 200) out.push(`INSERT INTO ${table} (${cols.join(',')}) VALUES\n` + rows.slice(i, i + 200).map(r => '(' + r.map(q).join(',') + ')').join(',\n') + ';'); };
const hash = { admin: bcrypt.hashSync('admin123', 10), teacher: bcrypt.hashSync('teach123', 10), student: bcrypt.hashSync('student123', 10) };

// ---- people
const users = [[1, 'Amara Wijesekara', 'admin@studyhall.lk', hash.admin, 'admin', 'Platform administrator', 'Keeps StudyHall running smoothly.', 7, now(-60 * 24 * 90)]];
C.teachers.forEach((t, i) => users.push([2 + i, t[0], `teacher${i + 1}@studyhall.lk`, hash.teacher, 'teacher', t[1], 'Passionate about helping students learn by doing.', i, now(-60 * 24 * 120)]));
const names = new Set(); const students = [];
for (let i = 0; i < 60; i++) { let n; do n = pick(C.firstNames) + ' ' + pick(C.lastNames); while (names.has(n)); names.add(n); const id = 8 + i; students.push(id); users.push([id, n, `student${i + 1}@studyhall.lk`, hash.student, 'student', pick(['HNDIT Year 1', 'HNDIT Year 2', 'HNDA Year 1', 'Short course learner']), null, ri(0, 7), now(-60 * 24 * ri(5, 80))]); }
ins('users', ['id', 'name', 'email', 'password_hash', 'role', 'headline', 'bio', 'color', 'created_at'], users);
ins('categories', ['id', 'name', 'icon'], C.categories.map((c, i) => [i + 1, c[0], c[1]]));

// ---- courses / lessons / quizzes
const links = ['https://developer.mozilla.org/en-US/docs/Learn/CSS/CSS_layout/Responsive_Design', 'https://docs.python.org/3/tutorial/datastructures.html#list-comprehensions', 'https://dev.mysql.com/doc/refman/8.0/en/group-by-functions.html', 'https://www.cloudflare.com/learning/dns/what-is-dns/', 'https://www.cisa.gov/secure-our-world/back-up-data', 'https://www.w3.org/WAI/fundamentals/accessibility-intro/', 'https://www.bbc.co.uk/learningenglish', 'https://www.investopedia.com/terms/f/financial-ratio.asp', 'https://www.khanacademy.org/math/algebra-home'];
const courses = [], sections = [], lessons = [], quizzes = [], questions = [], options = [], assignments = [], info = {};
let secId = 0, lesId = 0, quizId = 0, qId = 0, oId = 0, asId = 0;
fs.mkdirSync(path.join(__dirname, '..', 'uploads', 'lessons'), { recursive: true });
C.courses.forEach((c, ci) => {
  const id = ci + 1; courses.push([id, 1 + c.teacher, c.cat + 1, c.title, c.summary, c.desc, c.level, c.color, c.draft ? 'draft' : 'published', c.private || null, c.private ? 40 : null, c.draft ? 50 : 55 + (ci % 3) * 5, now(-60 * 24 * ri(60, 110))]);
  const lessonIds = []; let notes = `# ${c.title} — course notes\n\n${c.summary}\n\n`; let pos = 0;
  c.sections.forEach((s, si) => {
    const sid = ++secId; sections.push([sid, id, s[0], si + 1]); notes += `## ${s[0]}\n\n`;
    s[1].forEach((l, li) => {
      const lid = ++lesId; lessonIds.push(lid); pos++;
      const body = `## ${l.t}\n\n${l.s}\n\n**Key points**\n\n${l.p.map(x => '- ' + x).join('\n')}\n\n**Try it:** spend ${Math.max(5, l.m - 4)} minutes applying this idea, then explain it to a friend in your own words.`;
      notes += `### ${l.t}\n${l.s}\n${l.p.map(x => '- ' + x).join('\n')}\n\n`;
      let file = [null, null], url = null, b = body;
      if (l.ty === 'video') url = '/media/demo/sample-lesson.mp4';
      if (l.ty === 'link') { url = links[ci % links.length]; b = body + '\n\nOpen the linked reading below, then come back and tick this lesson off.'; }
      if (l.ty === 'file') file = [`${c.title.split(' ')[0].toLowerCase()}-course-notes.md`, `lessons/course-${id}-notes.md`];
      lessons.push([lid, id, sid, l.t, l.ty, b, url, file[0], file[1], l.m, pos === 1 ? 1 : 0, li + 1]);
    });
  });
  fs.writeFileSync(path.join(__dirname, '..', 'uploads', 'lessons', `course-${id}-notes.md`), notes + '\n— StudyHall, ' + c.title + '\n');
  info[id] = { lessonIds, quiz: null, assigns: [], pass: courses[ci][11] };
  if (c.quiz) { const qid = ++quizId; quizzes.push([qid, id, c.quiz.title, 'Auto-graded. Choose the best answer(s).', c.quiz.time, 2, c.quiz.pass, 1, null, null, 1, 1]);
    const qs = c.quiz.qs.map(x => { const t = ++qId, multi = Array.isArray(x[1]), tf = x[2].length === 2 && /^True or false/.test(x[0]); questions.push([t, qid, multi ? 'multiple' : tf ? 'truefalse' : 'single', x[0], 1, x[3], t]); const os = x[2].map((txt, k) => { const oid = ++oId; options.push([oid, t, txt, (multi ? x[1].includes(k) : x[1] === k), k + 1]); return { oid, ok: multi ? x[1].includes(k) : x[1] === k }; }); return { t, os, multi }; });
    info[id].quiz = { id: qid, qs, pass: c.quiz.pass }; }
  c.assignments.forEach((a, k) => { const aid = ++asId; const due = a[3]; assignments.push([aid, id, a[0], a[1], now(due * 24 * 60 + 9 * 60 - (new Date().getHours() * 60 + new Date().getMinutes()) + 17 * 60 - 9 * 60), a[2], 1, 1, now(-60 * 24 * (Math.abs(due) + 14))]); info[id].assigns.push({ id: aid, max: a[2], past: due < 0, due }); });
});
ins('courses', ['id', 'teacher_id', 'category_id', 'title', 'summary', 'description', 'level', 'color', 'status', 'enroll_code', 'capacity', 'pass_mark', 'created_at'], courses);
ins('sections', ['id', 'course_id', 'title', 'position'], sections);
ins('lessons', ['id', 'course_id', 'section_id', 'title', 'type', 'body', 'video_url', 'file_name', 'file_path', 'duration_min', 'is_preview', 'position'], lessons);
ins('quizzes', ['id', 'course_id', 'title', 'description', 'time_limit_min', 'attempts_allowed', 'pass_percent', 'shuffle', 'opens_at', 'closes_at', 'published', 'position'], quizzes);
ins('questions', ['id', 'quiz_id', 'type', 'text', 'points', 'explanation', 'position'], questions);
ins('options', ['id', 'question_id', 'text', 'is_correct', 'position'], options);
ins('assignments', ['id', 'course_id', 'title', 'instructions', 'due_at', 'max_points', 'allow_late', 'published', 'created_at'], assignments);

// ---- enrolments, progress, attempts, submissions, certificates
const pub = courses.filter(c => c[8] === 'published').map(c => c[0]); const enr = [], prog = [], atts = [], subs = [], certs = [], notes = []; let attId = 0, subId = 0;
const plan = new Map(); students.forEach((sid, i) => { let cs = shuffle(pub.filter(x => x !== 9)).slice(0, ri(2, 4)); if (i % 4 === 0) cs.push(9); plan.set(sid, [...new Set(cs)].map(c => [c, pick([0, 0.11, 0.33, 0.44, 0.56, 0.67, 0.78, 0.89, 1, 1])])); });
plan.set(8, [[1, 0.56], [2, 0.33], [3, 0], [9, 0.5]]); plan.set(9, [[7, 1], [5, 0.44], [6, 0.11]]); plan.set(10, [[1, 0.78], [4, 1], [9, 0.25]]);
const feedback = ['Good work — clear structure and correct reasoning.', 'Solid effort. Add more detail to your explanation next time.', 'Nice! Your examples were well chosen.', 'Some good ideas, but a few steps are missing. See my comments in class.', 'Excellent, thorough and well presented.'];
const enrolledCount = {}; const detail = {};
for (const [sid, list] of plan) for (const [cid, p] of list) {
  const I = info[cid], L = I.lessonIds.length, done = Math.floor(p * L + 1e-9); enrolledCount[cid] = (enrolledCount[cid] || []).concat(sid);
  const enrolledAgo = ri(20, 55) * 24 * 60; I.lessonIds.slice(0, done).forEach((lid, k) => prog.push([sid, lid, now(-enrolledAgo + (k + 1) * ri(600, 2400))]));
  const lessonsPct = done / L * 100; let quizPcts = [], passed = true;
  if (I.quiz && lessonsPct >= 50) {
    const n = rnd() < 0.35 ? 2 : 1, ans = []; let best = 0;
    for (let a = 0; a < n; a++) { const target = a === 0 ? ri(35, 95) : Math.min(100, best + ri(10, 30)); let sc = 0; const answers = {};
      I.quiz.qs.forEach(Q => { const right = rnd() < target / 100; const ok = Q.os.filter(o => o.ok).map(o => o.oid); const wrong = Q.os.filter(o => !o.ok).map(o => o.oid); answers[Q.t] = right ? ok : [pick(wrong)]; if (right) sc++; });
      const pc = Math.round(sc / I.quiz.qs.length * 1000) / 10; best = Math.max(best, pc); const start = -ri(2, 14) * 24 * 60 - a * 1440 * 0;
      atts.push([++attId, I.quiz.id, sid, now(start), now(start + ri(4, 9)), sc, I.quiz.qs.length, pc, pc >= I.quiz.pass, JSON.stringify(answers)]); }
    quizPcts = [best]; passed = best >= I.quiz.pass; } else if (I.quiz) { passed = false; }
  let earned = 0, max = 0, counted = false;
  I.assigns.forEach((A, k) => { if (done < 1 && sid !== 8) { if (A.past) { max += A.max; counted = true; } return; }
    const submit = A.past ? rnd() < 0.82 : (rnd() < 0.3 && done >= 3);
    if (!submit) { if (A.past) { max += A.max; counted = true; } return; }
    const late = A.past && rnd() < 0.18, when = A.due * 1440 - ri(30, 3000) + (late ? 2500 : 0), graded = A.past ? rnd() < 0.9 : false; const g = graded ? Math.round(A.max * ri(50, 98) / 100) : null;
    subs.push([++subId, A.id, sid, pick(['Please find my work below. I enjoyed this task and tried to explain every step.', 'Submitted as requested. I added notes on what I found difficult.', 'My answer is attached in the text below; I used the lesson examples as a guide.']), null, null, now(when), late, graded ? 'graded' : 'submitted', g, graded ? pick(feedback) : null, graded ? now(when + ri(1000, 4000)) : null, graded ? 1 + courses[cid - 1][1] - 1 : null]);
    if (graded) { earned += g; max += A.max; counted = true; } else if (A.past) { max += A.max; counted = true; } });
  const complete = done === L && (!I.quiz || passed); const fin = finalPercent({ lessonsPct, quizPcts, assign: counted ? { earned, max } : null });
  enr.push([cid, sid, complete ? 'completed' : 'active', now(-enrolledAgo), complete ? now(-ri(1, 10) * 1440) : null, done ? I.lessonIds[Math.min(done, L - 1)] : null]);
  if (complete && fin >= I.pass) certs.push([sid, cid, 'SH-' + Math.random().toString(36).slice(2, 10).toUpperCase(), fin, now(-ri(1, 10) * 1440)]);
}
ins('enrollments', ['course_id', 'user_id', 'status', 'enrolled_at', 'completed_at', 'last_lesson_id'], enr);
ins('lesson_progress', ['user_id', 'lesson_id', 'completed_at'], prog);
ins('quiz_attempts', ['id', 'quiz_id', 'user_id', 'started_at', 'submitted_at', 'score', 'max_score', 'percent', 'passed', 'answers'], atts);
ins('submissions', ['id', 'assignment_id', 'user_id', 'text', 'file_name', 'file_path', 'submitted_at', 'is_late', 'status', 'grade', 'feedback', 'graded_at', 'graded_by'], subs);
ins('certificates', ['user_id', 'course_id', 'code', 'final_percent', 'issued_at'], certs);

// ---- live sessions, attendance, chat
const sess = [], att = [], msgs = []; let sId = 0;
const chat = ['Good morning, Sir!', 'Can you hear me?', 'Yes, audio is clear.', 'Could you share the slide again please?', 'Thank you, that example helped a lot.', 'What is the difference between those two?', 'Got it, thanks!', 'Is this going to be in the quiz?'];
pub.forEach(cid => { const T = courses[cid - 1][1], en = enrolledCount[cid] || [];
  const past = cid === 1 ? [-14, -7] : [-7]; past.forEach((d, k) => { const id = ++sId; const startMin = d * 1440 + 10 * 60 - (new Date().getHours() * 60 + new Date().getMinutes());
    sess.push([id, cid, k === 0 && cid === 1 ? 'Kick-off: how this course works' : pick(['Q&A and quiz review', 'Worked examples session', 'Project clinic']), 'Recorded for students who could not attend.', now(startMin), 60, 'ended', now(startMin), now(startMin + 62), null]);
    shuffle(en).slice(0, Math.ceil(en.length * 0.7)).forEach(u => att.push([id, u, now(startMin + ri(0, 8)), now(startMin + ri(40, 62)), ri(35, 60)]));
    for (let m = 0; m < 5; m++) msgs.push([id, m === 0 ? T : pick(en), pick(chat), now(startMin + 5 + m * 7)]); });
  const id = ++sId; const upMin = cid === 1 ? 25 : (cid % 5 + 1) * 1440 + 10 * 60 - (new Date().getHours() * 60 + new Date().getMinutes());
  sess.push([id, cid, cid === 1 ? 'Live: JavaScript and the DOM' : pick(['Live class: next steps', 'Weekly live clinic', 'Revision workshop']), 'Bring your questions. Chat, hand-raise and whiteboard are available in the room.', now(upMin), 60, 'scheduled', null, null, null]); });
ins('live_sessions', ['id', 'course_id', 'title', 'description', 'starts_at', 'duration_min', 'status', 'started_at', 'ended_at', 'recording_url'], sess);
ins('live_attendance', ['session_id', 'user_id', 'first_joined', 'last_seen', 'minutes'], att);
ins('live_messages', ['session_id', 'user_id', 'body', 'created_at'], msgs);

// ---- forum, announcements, notifications
const th = [], rp = [], an = [], nt = []; let tId = 0;
pub.forEach(cid => { const en = enrolledCount[cid] || []; const T = courses[cid - 1][1]; if (!en.length) return;
  shuffle(C.threads).slice(0, 3).forEach((t, k) => { const id = ++tId, who = pick(en); th.push([id, cid, who, t[0], t[1], cid === 1 && k === 0 ? 1 : 0, now(-ri(2, 12) * 1440), now(-ri(0, 24) * 60)]); rp.push([id, T, t[2], k === 0 ? 1 : 0, now(-ri(1, 20) * 60)]); if (rnd() < 0.6) rp.push([id, pick(en), pick(['Thanks, this helped me too!', 'I had the same question, glad it was asked.', 'Following this thread — good tips.']), 0, now(-ri(0, 10) * 60)]); });
  C.announcements.slice(0, 2).forEach((a, k) => { an.push([cid, T, a[0], a[1], now(-(k ? 1 : 6) * 1440 - ri(0, 300))]); en.forEach(u => { if (k && rnd() < 0.8) nt.push([u, 'announce', `New announcement in ${courses[cid - 1][3]}: ${a[0]}`, `#/course/${cid}`, rnd() < 0.5 ? 1 : 0, now(-1440 - ri(0, 300))]); }); }); });
an.push([null, 1, 'Mid-semester exam timetable published', 'The exam timetable for this semester is now available on the notice board. Check your course pages for any changes to quiz windows.', now(-2 * 1440)]);
ins('threads', ['id', 'course_id', 'user_id', 'title', 'body', 'pinned', 'created_at', 'last_activity'], th);
ins('replies', ['thread_id', 'user_id', 'body', 'is_answer', 'created_at'], rp);
ins('announcements', ['course_id', 'author_id', 'title', 'body', 'created_at'], an);
[8, 9, 10].forEach(u => { nt.push([u, 'live', 'Live class starting soon: JavaScript and the DOM (Web Development Fundamentals)', '#/course/1', 0, now(-5)]); nt.push([u, 'grade', 'Your assignment has been graded — see the feedback.', '#/course/1', 0, now(-90)]); });
ins('notifications', ['user_id', 'type', 'message', 'link', 'is_read', 'created_at'], nt);
ins('audit_log', ['user_id', 'action', 'detail', 'created_at'], [[1, 'seed', 'Sample data imported', now(0)]]);

const schema = fs.readFileSync(path.join(__dirname, '..', 'sql', 'schema.sql'), 'utf8');
fs.writeFileSync(path.join(__dirname, '..', 'sql', 'database.sql'), schema + '\n-- ===== sample data (dates are relative to the import time) =====\nSET NAMES utf8mb4;\n' + out.join('\n') + '\n');
console.log(`users ${users.length} courses ${courses.length} lessons ${lessons.length} enrolments ${enr.length} attempts ${atts.length} submissions ${subs.length} certificates ${certs.length} sessions ${sess.length}`);
