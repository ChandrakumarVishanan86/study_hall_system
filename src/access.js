const db = require('./db'), { nf, deny } = require('./util');
/** Loads a course plus the caller's relationship to it. staff = owner teacher or admin. */
async function course(user, id, { needStaff = false, needAccess = false } = {}) {
  const c = await db.one('SELECT c.*, u.name AS teacher_name, u.headline AS teacher_headline, u.color AS teacher_color, cat.name AS category FROM courses c JOIN users u ON u.id = c.teacher_id JOIN categories cat ON cat.id = c.category_id WHERE c.id = ?', [id]);
  if (!c) throw nf('Course not found.');
  const staff = !!user && (user.role === 'admin' || (user.role === 'teacher' && c.teacher_id === user.id));
  const enr = user ? await db.one("SELECT * FROM enrollments WHERE course_id = ? AND user_id = ? AND status <> 'dropped'", [id, user.id]) : null;
  if (c.status !== 'published' && !staff) throw nf('Course not found.');
  if (needStaff && !staff) throw deny('Only the course teacher can do that.');
  if (needAccess && !staff && !enr) throw deny('Enrol in this course to access it.');
  return { c, staff, enr, enrolled: !!enr };
}
const lessonCourse = async (user, lessonId, opts) => { const l = await db.one('SELECT * FROM lessons WHERE id = ?', [lessonId]); if (!l) throw nf('Lesson not found.'); return { l, ...(await course(user, l.course_id, opts)) }; };
module.exports = { course, lessonCourse };
