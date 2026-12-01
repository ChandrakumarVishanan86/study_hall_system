const db = require('./db'), { finalPercent } = require('./grading'), { notify } = require('./util');
/** Everything the gradebook needs for one student in one course. */
async function summary(courseId, userId) {
  const [L, done] = [await db.val('SELECT COUNT(*) FROM lessons WHERE course_id = ?', [courseId]), await db.val('SELECT COUNT(*) FROM lesson_progress lp JOIN lessons l ON l.id = lp.lesson_id WHERE l.course_id = ? AND lp.user_id = ?', [courseId, userId])];
  const quizzes = await db.all(`SELECT q.id, q.title, q.pass_percent, (SELECT MAX(a.percent) FROM quiz_attempts a WHERE a.quiz_id = q.id AND a.user_id = ? AND a.submitted_at IS NOT NULL) AS best, (SELECT COUNT(*) FROM quiz_attempts a WHERE a.quiz_id = q.id AND a.user_id = ? AND a.submitted_at IS NOT NULL) AS attempts FROM quizzes q WHERE q.course_id = ? AND q.published = 1 ORDER BY q.position, q.id`, [userId, userId, courseId]);
  const asg = await db.all(`SELECT a.id, a.title, a.max_points, a.due_at, (a.due_at < NOW()) AS past, s.status, s.grade, s.is_late, s.id AS submission_id FROM assignments a LEFT JOIN submissions s ON s.assignment_id = a.id AND s.user_id = ? WHERE a.course_id = ? AND a.published = 1 ORDER BY a.due_at`, [userId, courseId]);
  let earned = 0, max = 0; for (const a of asg) { if (a.status === 'graded') { earned += +a.grade; max += a.max_points; } else if (a.past) { max += a.max_points; } }
  const lessonsPct = L ? done / L * 100 : 0, quizPcts = quizzes.map(q => +q.best || 0);
  const final = finalPercent({ lessonsPct, quizPcts, assign: max ? { earned, max } : null });
  const quizzesPassed = quizzes.every(q => q.best !== null && +q.best >= q.pass_percent);
  return { lessons: { done, total: L, pct: Math.round(lessonsPct) }, quizzes, assignments: asg, final, complete: L > 0 && done === L && quizzesPassed };
}
const code = () => 'SH-' + Math.random().toString(36).slice(2, 6).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
/** Marks the enrolment completed and issues the certificate once lessons are done, quizzes passed and the final mark reaches the pass mark. */
async function checkCompletion(courseId, userId) {
  const enr = await db.one("SELECT * FROM enrollments WHERE course_id = ? AND user_id = ? AND status <> 'dropped'", [courseId, userId]); if (!enr) return null;
  const c = await db.one('SELECT title, pass_mark FROM courses WHERE id = ?', [courseId]); const s = await summary(courseId, userId);
  if (!s.complete) { if (enr.status === 'completed') await db.run("UPDATE enrollments SET status = 'active', completed_at = NULL WHERE id = ?", [enr.id]); return { ...s, certificate: null }; }
  if (enr.status !== 'completed') await db.run("UPDATE enrollments SET status = 'completed', completed_at = NOW() WHERE id = ?", [enr.id]);
  let cert = await db.one('SELECT code FROM certificates WHERE user_id = ? AND course_id = ?', [userId, courseId]);
  if (!cert && s.final >= c.pass_mark) { const cd = code(); await db.run('INSERT INTO certificates (user_id, course_id, code, final_percent) VALUES (?,?,?,?)', [userId, courseId, cd, s.final]); cert = { code: cd, issued: true }; await notify(userId, 'cert', `Congratulations! You earned a certificate for ${c.title}.`, `#/certificate/${cd}`); }
  else if (cert) await db.run('UPDATE certificates SET final_percent = ? WHERE user_id = ? AND course_id = ?', [s.final, userId, courseId]);
  return { ...s, certificate: cert };
}
module.exports = { summary, checkCompletion };
