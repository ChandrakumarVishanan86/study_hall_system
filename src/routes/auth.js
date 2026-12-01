const r = require('express').Router(), bcrypt = require('bcryptjs'), db = require('../db'), cfg = require('../config'), A = require('../auth'), { wrap, str, bad, HttpError, pub } = require('../util');
const me = u => u && { id: u.id, name: u.name, email: u.email, role: u.role, headline: u.headline, bio: u.bio, color: u.color };
r.post('/login', wrap(async (req, res) => {
  const email = str(req.body.email, 'Email', { max: 120 }).toLowerCase(), key = email + '|' + req.ip, w = A.throttle.blocked(key);
  if (w) throw new HttpError(429, `Too many failed attempts. Try again in ${Math.ceil(w / 60)} minute(s).`);
  const u = await db.one('SELECT * FROM users WHERE email = ?', [email]);
  if (!u || !u.is_active || !(await bcrypt.compare(String(req.body.password || ''), u.password_hash))) { A.throttle.hit(key); throw new HttpError(401, 'Invalid email or password.'); }
  A.throttle.clear(key); await db.run('UPDATE users SET last_login = NOW() WHERE id = ?', [u.id]);
  res.cookie(cfg.COOKIE, A.sign(u), A.cookieOpts()); res.json({ success: true, user: me(u) });
}));
r.post('/register', wrap(async (req, res) => {
  const name = str(req.body.name, 'Name', { min: 3, max: 100 }), email = str(req.body.email, 'Email', { max: 120 }).toLowerCase(), pw = String(req.body.password || '');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw bad('Enter a valid email address.');
  if (!/^[\p{L} .'-]+$/u.test(name)) throw bad('Name may contain letters, spaces and . - \' only.');
  if (pw.length < 8) throw bad('Password must be at least 8 characters.'); if (!/\d/.test(pw) || !/[a-zA-Z]/.test(pw)) throw bad('Password needs at least one letter and one number.');
  if (await db.val('SELECT id FROM users WHERE email = ?', [email])) throw new HttpError(409, 'An account with that email already exists.');
  const hash = await bcrypt.hash(pw, 10), id = (await db.run("INSERT INTO users (name, email, password_hash, role, headline, color, last_login) VALUES (?,?,?,'student','New learner',?,NOW())", [name, email, hash, Math.floor(Math.random() * 8)])).insertId;
  const u = await db.one('SELECT * FROM users WHERE id = ?', [id]); res.cookie(cfg.COOKIE, A.sign(u), A.cookieOpts()); res.status(201).json({ success: true, user: me(u) });
}));
r.post('/logout', (req, res) => { res.clearCookie(cfg.COOKIE, { path: '/' }); res.json({ success: true }); });
r.get('/me', (req, res) => res.json({ success: true, user: me(req.user) }));
r.patch('/profile', A.need, wrap(async (req, res) => {
  const name = str(req.body.name, 'Name', { min: 3, max: 100 }), headline = str(req.body.headline, 'Headline', { optional: true, max: 120 }), bio = str(req.body.bio, 'Bio', { optional: true, max: 500 }), color = Number.isInteger(+req.body.color) ? Math.min(7, Math.max(0, +req.body.color)) : req.user.color;
  await db.run('UPDATE users SET name = ?, headline = ?, bio = ?, color = ? WHERE id = ?', [name, headline, bio, color, req.user.id]); res.json({ success: true, message: 'Profile saved.', user: me({ ...req.user, name, headline, bio, color }) });
}));
r.post('/password', A.need, wrap(async (req, res) => {
  const u = await db.one('SELECT password_hash FROM users WHERE id = ?', [req.user.id]); const n = String(req.body.new_password || '');
  if (!(await bcrypt.compare(String(req.body.old_password || ''), u.password_hash))) throw bad('Your current password is incorrect.');
  if (n.length < 8 || !/\d/.test(n) || !/[a-zA-Z]/.test(n)) throw bad('New password must be 8+ characters with a letter and a number.');
  await db.run('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(n, 10), req.user.id]); res.json({ success: true, message: 'Password changed.' });
}));
module.exports = r;
