const r = require('express').Router(), db = require('../db'), A = require('../auth'), X = require('../access'), P = require('../progress'), up = require('../upload'), path = require('path'), fs = require('fs'), cfg = require('../config'),
  { wrap, str, int, oneOf, bad, deny, nf, conflict, notify, HttpError } = require('../util');
const url = (v, name, { optional = true } = {}) => { v = str(v, name, { optional, max: 300 }); if (v && !/^(https?:\/\/[^\s]+|\/media\/[\w./-]+)$/.test(v)) throw bad(`${name} must be an http(s) link.`); return v; };

r.get('/categories', wrap(async (req, res) => res.json({ success: true, data: await db.all('SELECT cat.*, (SELECT COUNT(*) FROM courses c WHERE c.category_id = cat.id AND c.status = "published") AS courses FROM categories cat ORDER BY name') })));

r.get('/courses', wrap(async (req, res) => {
  const u = req.user, w = [], p = []; const scope = req.query.scope || 'all';
  const uid = u ? u.id : 0;
  if (scope === 'mine' && u) { if (u.role === 'student') w.push('c.id IN (SELECT course_id FROM enrollments WHERE user_id = ? AND status <> "dropped")'), p.push(u.id); else if (u.role === 'teacher') w.push('c.teacher_id = ?'), p.push(u.id); }
  else if (u && u.role === 'admin' && req.query.status) { w.push('c.status = ?'); p.push(req.query.status); }
  else w.push("c.status = 'published'");
  if (req.query.q) { w.push('(c.title LIKE ? OR c.summary LIKE ? OR u.name LIKE ?)'); const l = `%${String(req.query.q).slice(0, 60)}%`; p.push(l, l, l); }
  if (req.query.category) { w.push('c.category_id = ?'); p.push(+req.query.category || 0); }
  if (req.query.level) { w.push('c.level = ?'); p.push(req.query.level); }
  const rows = await db.all(`SELECT c.id, c.title, c.summary, c.level, c.color, c.status, c.capacity, (c.enroll_code IS NOT NULL) AS is_private, c.teacher_id, u.name AS teacher_name, cat.name AS category, cat.icon AS category_icon,
    (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status <> 'dropped') AS students, (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS lessons, (SELECT COALESCE(SUM(duration_min),0) FROM lessons l WHERE l.course_id = c.id) AS minutes,
    (SELECT e.status FROM enrollments e WHERE e.course_id = c.id AND e.user_id = ? AND e.status <> 'dropped') AS my_status,
    (SELECT COUNT(*) FROM lesson_progress lp JOIN lessons l ON l.id = lp.lesson_id WHERE l.course_id = c.id AND lp.user_id = ?) AS my_done
    FROM courses c JOIN users u ON u.id = c.teacher_id JOIN categories cat ON cat.id = c.category_id WHERE ${w.join(' AND ')} ORDER BY c.status = 'published' DESC, c.created_at DESC`, [uid, uid, ...p]);
  res.json({ success: true, data: rows.map(c => ({ ...c, is_private: !!+c.is_private, my_pct: c.lessons ? Math.round(c.my_done / c.lessons * 100) : 0 })) });
}));

r.get('/courses/:id', wrap(async (req, res) => {
  const { c, staff, enr } = await X.course(req.user, +req.params.id);
  const stats = await db.one(`SELECT (SELECT COUNT(*) FROM enrollments WHERE course_id = ? AND status <> 'dropped') AS students, (SELECT COUNT(*) FROM lessons WHERE course_id = ?) AS lessons, (SELECT COALESCE(SUM(duration_min),0) FROM lessons WHERE course_id = ?) AS minutes, (SELECT COUNT(*) FROM quizzes WHERE course_id = ? AND published = 1) AS quizzes, (SELECT COUNT(*) FROM assignments WHERE course_id = ? AND published = 1) AS assignments, (SELECT COUNT(*) FROM live_sessions WHERE course_id = ? AND status <> 'ended') AS live_upcoming`, Array(6).fill(c.id));
  const out = { ...c, enroll_code: staff ? c.enroll_code : undefined, is_private: c.enroll_code !== null, stats, staff, enrolled: !!enr, enrollment: enr };
  if (enr && !staff) out.progress = await P.summary(c.id, req.user.id);
  if (enr) out.certificate = await db.one('SELECT code, final_percent, issued_at FROM certificates WHERE user_id = ? AND course_id = ?', [req.user.id, c.id]);
  res.json({ success: true, data: out });
}));

const courseFields = b => ({ title: str(b.title, 'Title', { min: 5, max: 120 }), summary: str(b.summary, 'Summary', { min: 10, max: 220 }), description: str(b.description, 'Description', { optional: true, max: 4000 }), category_id: int(b.category_id, 'Category', { min: 1 }), level: oneOf(b.level || 'Beginner', ['Beginner', 'Intermediate', 'Advanced'], 'Level'), color: int(b.color ?? 0, 'Colour', { min: 0, max: 7 }), enroll_code: str(b.enroll_code, 'Enrolment code', { optional: true, min: 4, max: 20 }), capacity: int(b.capacity, 'Capacity', { optional: true, min: 1, max: 5000 }), pass_mark: int(b.pass_mark ?? 50, 'Pass mark', { min: 10, max: 100 }) });
r.post('/courses', A.roles('teacher', 'admin'), wrap(async (req, res) => {
  const f = courseFields(req.body); if (!(await db.val('SELECT id FROM categories WHERE id = ?', [f.category_id]))) throw bad('Choose a valid category.');
  const teacher = req.user.role === 'admin' ? int(req.body.teacher_id || req.user.id, 'Teacher', { min: 1 }) : req.user.id;
  const id = (await db.run("INSERT INTO courses (teacher_id, category_id, title, summary, description, level, color, status, enroll_code, capacity, pass_mark) VALUES (?,?,?,?,?,?,?,'draft',?,?,?)", [teacher, f.category_id, f.title, f.summary, f.description, f.level, f.color, f.enroll_code, f.capacity, f.pass_mark])).insertId;
  await db.audit(req.user.id, 'course.create', f.title); res.status(201).json({ success: true, id, message: 'Course created as a draft. Add lessons, then publish it.' });
}));
r.patch('/courses/:id', A.need, wrap(async (req, res) => {
  const { c } = await X.course(req.user, +req.params.id, { needStaff: true }); const f = courseFields({ ...c, ...req.body, enroll_code: req.body.enroll_code === undefined ? c.enroll_code : req.body.enroll_code, capacity: req.body.capacity === undefined ? c.capacity : req.body.capacity });
  const status = req.body.status ? oneOf(req.body.status, ['draft', 'published', 'archived'], 'Status') : c.status;
  if (status === 'published' && c.status !== 'published' && !(await db.val('SELECT COUNT(*) FROM lessons WHERE course_id = ?', [c.id]))) throw conflict('Add at least one lesson before publishing.');
  await db.run('UPDATE courses SET title=?, summary=?, description=?, category_id=?, level=?, color=?, enroll_code=?, capacity=?, pass_mark=?, status=? WHERE id=?', [f.title, f.summary, f.description, f.category_id, f.level, f.color, f.enroll_code, f.capacity, f.pass_mark, status, c.id]);
  await db.audit(req.user.id, 'course.update', `${c.title} (${status})`); res.json({ success: true, message: 'Course saved.' });
}));
r.delete('/courses/:id', A.need, wrap(async (req, res) => {
  const { c } = await X.course(req.user, +req.params.id, { needStaff: true });
  if (await db.val('SELECT COUNT(*) FROM enrollments WHERE course_id = ?', [c.id])) throw conflict('This course has students. Archive it instead of deleting.');
  await db.run('DELETE FROM courses WHERE id = ?', [c.id]); await db.audit(req.user.id, 'course.delete', c.title); res.json({ success: true, message: 'Course deleted.' });
}));

r.post('/courses/:id/enroll', A.roles('student'), wrap(async (req, res) => {
  const { c, enr } = await X.course(req.user, +req.params.id); if (enr) throw conflict('You are already enrolled.');
  if (c.enroll_code && String(req.body.code || '').trim().toLowerCase() !== c.enroll_code.toLowerCase()) throw bad('That enrolment code is not correct.');
  if (c.capacity && (await db.val("SELECT COUNT(*) FROM enrollments WHERE course_id = ? AND status <> 'dropped'", [c.id])) >= c.capacity) throw conflict('This course is full.');
  await db.run("INSERT INTO enrollments (course_id, user_id) VALUES (?,?) ON DUPLICATE KEY UPDATE status = 'active', enrolled_at = NOW(), completed_at = NULL", [c.id, req.user.id]);
  await notify(c.teacher_id, 'enrol', `${req.user.name} enrolled in ${c.title}.`, `#/course/${c.id}`); res.status(201).json({ success: true, message: `You are enrolled in ${c.title}.` });
}));
r.post('/courses/:id/unenroll', A.roles('student'), wrap(async (req, res) => {
  const { c, enr } = await X.course(req.user, +req.params.id); if (!enr) throw conflict('You are not enrolled.');
  await db.run("UPDATE enrollments SET status = 'dropped' WHERE id = ?", [enr.id]); res.json({ success: true, message: `You left ${c.title}. Your progress is kept if you rejoin.` });
}));

r.get('/courses/:id/outline', wrap(async (req, res) => {
  const { c, staff, enr } = await X.course(req.user, +req.params.id); const open = staff || !!enr;
  const secs = await db.all('SELECT id, title, position FROM sections WHERE course_id = ? ORDER BY position, id', [c.id]);
  const les = await db.all('SELECT id, section_id, title, type, duration_min, is_preview, position FROM lessons WHERE course_id = ? ORDER BY position, id', [c.id]);
  const done = new Set(req.user ? (await db.all('SELECT lesson_id FROM lesson_progress WHERE user_id = ?', [req.user.id])).map(x => x.lesson_id) : []);
  res.json({ success: true, data: secs.map(s => ({ ...s, lessons: les.filter(l => l.section_id === s.id).map(l => ({ ...l, is_preview: !!l.is_preview, locked: !open && !l.is_preview, done: done.has(l.id) })) })) });
}));

r.get('/lessons/:id', wrap(async (req, res) => {
  const { l, c, staff, enr } = await X.lessonCourse(req.user, +req.params.id);
  if (!staff && !enr && !l.is_preview) throw deny('Enrol in this course to open this lesson.');
  const all = await db.all('SELECT l.id, l.title FROM lessons l JOIN sections s ON s.id = l.section_id WHERE l.course_id = ? ORDER BY s.position, s.id, l.position, l.id', [c.id]); const i = all.findIndex(x => x.id === l.id);
  if (enr) await db.run('UPDATE enrollments SET last_lesson_id = ? WHERE id = ?', [l.id, enr.id]);
  const done = req.user ? !!(await db.val('SELECT 1 FROM lesson_progress WHERE user_id = ? AND lesson_id = ?', [req.user.id, l.id])) : false;
  res.json({ success: true, data: { id: l.id, course_id: c.id, course_title: c.title, section_id: l.section_id, title: l.title, type: l.type, body: l.body, video_url: l.video_url, file_name: l.file_name, has_file: !!l.file_path, duration_min: l.duration_min, is_preview: !!l.is_preview, done, prev: all[i - 1] || null, next: all[i + 1] || null, index: i + 1, total: all.length, staff } });
}));
r.post('/lessons/:id/complete', A.roles('student'), wrap(async (req, res) => {
  const { l, c, enr } = await X.lessonCourse(req.user, +req.params.id); if (!enr) throw deny('Enrol first.');
  await db.run('INSERT IGNORE INTO lesson_progress (user_id, lesson_id) VALUES (?,?)', [req.user.id, l.id]); const s = await P.checkCompletion(c.id, req.user.id);
  res.json({ success: true, progress: s.lessons, complete: s.complete, certificate: s.certificate, message: s.certificate && s.certificate.issued ? 'Course complete — your certificate is ready!' : 'Lesson completed.' });
}));
r.delete('/lessons/:id/complete', A.roles('student'), wrap(async (req, res) => {
  const { l, c, enr } = await X.lessonCourse(req.user, +req.params.id); if (!enr) throw deny('Enrol first.'); await db.run('DELETE FROM lesson_progress WHERE user_id = ? AND lesson_id = ?', [req.user.id, l.id]); const s = await P.checkCompletion(c.id, req.user.id); res.json({ success: true, progress: s.lessons, message: 'Marked as not done.' });
}));
r.get('/files/lesson/:id', wrap(async (req, res) => {
  const { l } = await X.lessonCourse(req.user, +req.params.id, {}); const { staff, enr } = await X.course(req.user, l.course_id); if (!staff && !enr && !l.is_preview) throw deny('Enrol in this course to download this file.');
  if (!l.file_path) throw nf('This lesson has no file.'); const f = path.join(cfg.UPLOAD_DIR, l.file_path); if (!fs.existsSync(f)) throw nf('File is missing on the server.'); res.download(f, l.file_name || path.basename(f));
}));

// ---- content management (teacher/admin)
const lessonFields = b => { const type = oneOf(b.type || 'text', ['text', 'video', 'file', 'link'], 'Lesson type'); const f = { title: str(b.title, 'Lesson title', { min: 3, max: 140 }), type, body: str(b.body, 'Content', { optional: true, max: 20000 }), video_url: null, duration_min: int(b.duration_min ?? 5, 'Duration', { min: 1, max: 600 }), is_preview: b.is_preview ? 1 : 0 };
  if (type === 'video') { f.video_url = url(b.video_url, 'Video link', { optional: false }); } if (type === 'link') { f.video_url = url(b.video_url, 'Link', { optional: false }); } return f; };
r.post('/courses/:id/sections', A.need, wrap(async (req, res) => { const { c } = await X.course(req.user, +req.params.id, { needStaff: true }); const t = str(req.body.title, 'Section title', { min: 3, max: 120 }); const pos = (await db.val('SELECT COALESCE(MAX(position),0)+1 FROM sections WHERE course_id = ?', [c.id])); const id = (await db.run('INSERT INTO sections (course_id, title, position) VALUES (?,?,?)', [c.id, t, pos])).insertId; res.status(201).json({ success: true, id, message: 'Section added.' }); }));
const section = async (req, id) => { const s = await db.one('SELECT * FROM sections WHERE id = ?', [id]); if (!s) throw nf('Section not found.'); await X.course(req.user, s.course_id, { needStaff: true }); return s; };
r.patch('/sections/:id', A.need, wrap(async (req, res) => { const s = await section(req, +req.params.id); await db.run('UPDATE sections SET title = ? WHERE id = ?', [str(req.body.title, 'Section title', { min: 3, max: 120 }), s.id]); res.json({ success: true, message: 'Section renamed.' }); }));
r.delete('/sections/:id', A.need, wrap(async (req, res) => { const s = await section(req, +req.params.id); await db.run('DELETE FROM sections WHERE id = ?', [s.id]); res.json({ success: true, message: 'Section and its lessons were deleted.' }); }));
r.post('/sections/:id/move', A.need, wrap(async (req, res) => { const s = await section(req, +req.params.id); const up = req.body.dir === 'up'; const o = await db.one(`SELECT * FROM sections WHERE course_id = ? AND position ${up ? '<' : '>'} ? ORDER BY position ${up ? 'DESC' : 'ASC'} LIMIT 1`, [s.course_id, s.position]); if (o) { await db.run('UPDATE sections SET position = ? WHERE id = ?', [o.position, s.id]); await db.run('UPDATE sections SET position = ? WHERE id = ?', [s.position, o.id]); } res.json({ success: true }); }));
r.post('/sections/:id/lessons', A.need, wrap(async (req, res) => { const s = await section(req, +req.params.id); const f = lessonFields(req.body); const pos = await db.val('SELECT COALESCE(MAX(position),0)+1 FROM lessons WHERE section_id = ?', [s.id]); const id = (await db.run('INSERT INTO lessons (course_id, section_id, title, type, body, video_url, duration_min, is_preview, position) VALUES (?,?,?,?,?,?,?,?,?)', [s.course_id, s.id, f.title, f.type, f.body, f.video_url, f.duration_min, f.is_preview, pos])).insertId; res.status(201).json({ success: true, id, message: 'Lesson added.' }); }));
const lesson = async (req, id) => { const { l, c } = await X.lessonCourse(req.user, id, { needStaff: true }); return { l, c }; };
r.patch('/lessons/:id', A.need, wrap(async (req, res) => { const { l } = await lesson(req, +req.params.id); const f = lessonFields({ ...l, ...req.body }); await db.run('UPDATE lessons SET title=?, type=?, body=?, video_url=?, duration_min=?, is_preview=? WHERE id=?', [f.title, f.type, f.body, f.video_url, f.duration_min, f.is_preview, l.id]); res.json({ success: true, message: 'Lesson saved.' }); }));
r.delete('/lessons/:id', A.need, wrap(async (req, res) => { const { l } = await lesson(req, +req.params.id); await db.run('DELETE FROM lessons WHERE id = ?', [l.id]); res.json({ success: true, message: 'Lesson deleted.' }); }));
r.post('/lessons/:id/move', A.need, wrap(async (req, res) => { const { l } = await lesson(req, +req.params.id); const up = req.body.dir === 'up'; const o = await db.one(`SELECT * FROM lessons WHERE section_id = ? AND position ${up ? '<' : '>'} ? ORDER BY position ${up ? 'DESC' : 'ASC'} LIMIT 1`, [l.section_id, l.position]); if (o) { await db.run('UPDATE lessons SET position = ? WHERE id = ?', [o.position, l.id]); await db.run('UPDATE lessons SET position = ? WHERE id = ?', [l.position, o.id]); } res.json({ success: true }); }));
r.post('/lessons/:id/file', A.need, (req, res, next) => up.lesson(req, res, e => e ? next(e.code === 'LIMIT_FILE_SIZE' ? bad(`File is larger than ${cfg.MAX_UPLOAD_MB} MB.`) : e) : next()), wrap(async (req, res) => { const { l } = await lesson(req, +req.params.id); if (!req.file) throw bad('Choose a file to upload.'); if (l.file_path && l.file_path.startsWith('lessons/') && !/^lessons\/course-\d+-notes\.md$/.test(l.file_path)) fs.unlink(path.join(cfg.UPLOAD_DIR, l.file_path), () => {}); await db.run("UPDATE lessons SET type = 'file', file_name = ?, file_path = ? WHERE id = ?", [req.file.originalname.slice(0, 150), 'lessons/' + req.file.filename, l.id]); res.json({ success: true, message: 'File attached.' }); }));

r.get('/courses/:id/people', A.need, wrap(async (req, res) => {
  const { c, staff } = await X.course(req.user, +req.params.id, { needAccess: true }); const L = await db.val('SELECT COUNT(*) FROM lessons WHERE course_id = ?', [c.id]);
  const rows = await db.all(`SELECT u.id, u.name, u.color, u.headline, e.status, e.enrolled_at, (SELECT COUNT(*) FROM lesson_progress lp JOIN lessons l ON l.id = lp.lesson_id WHERE l.course_id = ? AND lp.user_id = u.id) AS done, (SELECT MAX(completed_at) FROM lesson_progress lp JOIN lessons l ON l.id = lp.lesson_id WHERE l.course_id = ? AND lp.user_id = u.id) AS last_active FROM enrollments e JOIN users u ON u.id = e.user_id WHERE e.course_id = ? AND e.status <> 'dropped' ORDER BY u.name`, [c.id, c.id, c.id]);
  res.json({ success: true, teacher: { id: c.teacher_id, name: c.teacher_name, headline: c.teacher_headline, color: c.teacher_color }, data: rows.map(x => staff ? { ...x, pct: L ? Math.round(x.done / L * 100) : 0 } : { id: x.id, name: x.name, color: x.color, headline: x.headline }) });
}));
module.exports = r;
