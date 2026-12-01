const r = require('express').Router(), db = require('../db'), A = require('../auth'), X = require('../access'), P = require('../progress'), up = require('../upload'), path = require('path'), fs = require('fs'), cfg = require('../config'), { wrap, str, int, dt, bad, deny, nf, conflict, notify } = require('../util');
const asg = async (user, id, o) => { const a = await db.one('SELECT *, (due_at < NOW()) AS past FROM assignments WHERE id = ?', [id]); if (!a) throw nf('Assignment not found.'); return { a, ...(await X.course(user, a.course_id, o)) }; };
const fields = b => ({ title: str(b.title, 'Title', { min: 3, max: 140 }), instructions: str(b.instructions, 'Instructions', { optional: true, max: 4000 }), due_at: dt(b.due_at, 'Due date'), max_points: int(b.max_points ?? 100, 'Maximum points', { min: 1, max: 1000 }), allow_late: b.allow_late === 0 || b.allow_late === false ? 0 : 1, published: b.published === 0 || b.published === false ? 0 : 1 });

r.get('/courses/:id/assignments', A.need, wrap(async (req, res) => {
  const { c, staff } = await X.course(req.user, +req.params.id, { needAccess: true });
  const rows = await db.all(`SELECT a.*, (a.due_at < NOW()) AS past, s.id AS sub_id, s.status AS sub_status, s.grade AS sub_grade, s.is_late AS sub_late, s.submitted_at AS sub_at,
    (SELECT COUNT(*) FROM submissions x WHERE x.assignment_id = a.id) AS submitted, (SELECT COUNT(*) FROM submissions x WHERE x.assignment_id = a.id AND x.status <> 'submitted') AS graded,
    (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = a.course_id AND e.status <> 'dropped') AS class_size FROM assignments a LEFT JOIN submissions s ON s.assignment_id = a.id AND s.user_id = ? WHERE a.course_id = ? ${staff ? '' : 'AND a.published = 1'} ORDER BY a.due_at`, [req.user.id, c.id]);
  res.json({ success: true, data: rows.map(a => ({ ...a, past: !!+a.past, allow_late: !!a.allow_late, published: !!a.published })) });
}));
r.post('/courses/:id/assignments', A.need, wrap(async (req, res) => { const { c } = await X.course(req.user, +req.params.id, { needStaff: true }); const f = fields(req.body); const id = (await db.run('INSERT INTO assignments (course_id, title, instructions, due_at, max_points, allow_late, published) VALUES (?,?,?,?,?,?,?)', [c.id, f.title, f.instructions, f.due_at, f.max_points, f.allow_late, f.published])).insertId;
  if (f.published) await notify((await db.all("SELECT user_id FROM enrollments WHERE course_id = ? AND status <> 'dropped'", [c.id])).map(x => x.user_id), 'assign', `New assignment in ${c.title}: ${f.title} (due ${f.due_at.slice(0, 16)})`, `#/course/${c.id}/assignments`); res.status(201).json({ success: true, id, message: 'Assignment created.' }); }));
r.patch('/assignments/:id', A.need, wrap(async (req, res) => { const { a } = await asg(req.user, +req.params.id, { needStaff: true }); const f = fields({ ...a, ...req.body }); await db.run('UPDATE assignments SET title=?, instructions=?, due_at=?, max_points=?, allow_late=?, published=? WHERE id=?', [f.title, f.instructions, f.due_at, f.max_points, f.allow_late, f.published, a.id]); res.json({ success: true, message: 'Assignment saved.' }); }));
r.delete('/assignments/:id', A.need, wrap(async (req, res) => { const { a } = await asg(req.user, +req.params.id, { needStaff: true }); await db.run('DELETE FROM assignments WHERE id = ?', [a.id]); res.json({ success: true, message: 'Assignment deleted.' }); }));
r.get('/assignments/:id', A.need, wrap(async (req, res) => {
  const { a, staff } = await asg(req.user, +req.params.id, { needAccess: true }); if (!a.published && !staff) throw nf('Assignment not found.');
  const mine = await db.one('SELECT id, text, file_name, submitted_at, is_late, status, grade, feedback, graded_at FROM submissions WHERE assignment_id = ? AND user_id = ?', [a.id, req.user.id]);
  res.json({ success: true, data: { ...a, past: !!+a.past, allow_late: !!a.allow_late, published: !!a.published, staff, mine } });
}));
r.post('/assignments/:id/submit', A.roles('student'), (req, res, next) => up.submission(req, res, e => e ? next(e.code === 'LIMIT_FILE_SIZE' ? bad(`File is larger than ${cfg.MAX_UPLOAD_MB} MB.`) : e) : next()), wrap(async (req, res) => {
  const { a, enr } = await asg(req.user, +req.params.id, { needAccess: true }); const drop = () => req.file && fs.unlink(req.file.path, () => {});
  try { if (!enr) throw deny('Enrol first.'); if (!a.published) throw nf('Assignment not found.'); if (+a.past && !a.allow_late) throw conflict('The deadline has passed and late work is not accepted.');
    const text = str(req.body.text, 'Your answer', { optional: true, max: 6000 }); const old = await db.one('SELECT * FROM submissions WHERE assignment_id = ? AND user_id = ?', [a.id, req.user.id]);
    if (!text && !req.file && !(old && old.file_path)) throw bad('Write an answer or attach a file.'); if (text && text.length < 10 && !req.file) throw bad('Your answer is too short (at least 10 characters).');
    if (old && old.status === 'graded') throw conflict('This work has been graded and can no longer be changed. Ask your teacher to return it if you need to resubmit.');
    const file = req.file ? [req.file.originalname.slice(0, 150), 'submissions/' + req.file.filename] : [old && old.file_name, old && old.file_path];
    if (old) { await db.run("UPDATE submissions SET text = ?, file_name = ?, file_path = ?, submitted_at = NOW(), is_late = ?, status = 'submitted' WHERE id = ?", [text, file[0], file[1], +a.past ? 1 : 0, old.id]); if (req.file && old.file_path) fs.unlink(path.join(cfg.UPLOAD_DIR, old.file_path), () => {}); }
    else await db.run('INSERT INTO submissions (assignment_id, user_id, text, file_name, file_path, submitted_at, is_late) VALUES (?,?,?,?,?,NOW(),?)', [a.id, req.user.id, text, file[0], file[1], +a.past ? 1 : 0]);
    const c = await db.one('SELECT id, title, teacher_id FROM courses WHERE id = ?', [a.course_id]); await notify(c.teacher_id, 'submit', `${req.user.name} submitted "${a.title}" in ${c.title}${+a.past ? ' (late)' : ''}.`, `#/course/${c.id}/assignments`);
    res.status(old ? 200 : 201).json({ success: true, late: !!+a.past, message: +a.past ? 'Submitted — marked as late.' : 'Submitted. Good luck!' });
  } catch (e) { drop(); throw e; } }));
r.get('/assignments/:id/submissions', A.need, wrap(async (req, res) => {
  const { a } = await asg(req.user, +req.params.id, { needStaff: true });
  const rows = await db.all(`SELECT u.id AS user_id, u.name, u.color, s.id, s.text, s.file_name, s.submitted_at, s.is_late, s.status, s.grade, s.feedback FROM enrollments e JOIN users u ON u.id = e.user_id LEFT JOIN submissions s ON s.assignment_id = ? AND s.user_id = u.id WHERE e.course_id = ? AND e.status <> 'dropped' ORDER BY s.id IS NULL, s.status = 'submitted' DESC, u.name`, [a.id, a.course_id]);
  res.json({ success: true, assignment: { id: a.id, title: a.title, max_points: a.max_points, due_at: a.due_at }, data: rows });
}));
r.post('/submissions/:id/grade', A.need, wrap(async (req, res) => {
  const s = await db.one('SELECT * FROM submissions WHERE id = ?', [+req.params.id]); if (!s) throw nf('Submission not found.'); const { a, c } = await asg(req.user, s.assignment_id, { needStaff: true });
  const grade = Number(req.body.grade); if (!Number.isFinite(grade) || grade < 0 || grade > a.max_points) throw bad(`Grade must be between 0 and ${a.max_points}.`); const fb = str(req.body.feedback, 'Feedback', { optional: true, max: 1000 }); const ret = !!req.body.return;
  await db.run('UPDATE submissions SET grade = ?, feedback = ?, status = ?, graded_at = NOW(), graded_by = ? WHERE id = ?', [grade, fb, ret ? 'returned' : 'graded', req.user.id, s.id]);
  await notify(s.user_id, 'grade', ret ? `"${a.title}" was returned for revision — see the feedback.` : `Your work for "${a.title}" was graded: ${grade}/${a.max_points}.`, `#/course/${c.id}/assignments`); await P.checkCompletion(c.id, s.user_id);
  res.json({ success: true, message: ret ? 'Returned to the student for revision.' : 'Grade saved and the student was notified.' });
}));
r.get('/files/submission/:id', A.need, wrap(async (req, res) => { const s = await db.one('SELECT s.*, a.course_id FROM submissions s JOIN assignments a ON a.id = s.assignment_id WHERE s.id = ?', [+req.params.id]); if (!s || !s.file_path) throw nf('File not found.'); const { staff } = await X.course(req.user, s.course_id); if (s.user_id !== req.user.id && !staff) throw deny(); const f = path.join(cfg.UPLOAD_DIR, s.file_path); if (!fs.existsSync(f)) throw nf('File is missing on the server.'); res.download(f, s.file_name || path.basename(f)); }));
module.exports = r;
