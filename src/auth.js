const jwt = require('jsonwebtoken'), cfg = require('./config'), db = require('./db'), { HttpError, deny } = require('./util');
const sign = u => jwt.sign({ id: u.id, role: u.role }, cfg.JWT_SECRET, { expiresIn: cfg.TOKEN_DAYS + 'd' });
const cookieOpts = () => ({ httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE === '1', maxAge: cfg.TOKEN_DAYS * 864e5, path: '/' });
async function userFromToken(token) { if (!token) return null; try { const p = jwt.verify(token, cfg.JWT_SECRET); const u = await db.one('SELECT id, name, email, role, headline, bio, color, is_active FROM users WHERE id = ?', [p.id]); return u && u.is_active ? u : null; } catch { return null; } }
const loadUser = async (req, res, next) => { try { req.user = await userFromToken(req.cookies[cfg.COOKIE]); next(); } catch (e) { next(e); } };
const need = (req, res, next) => req.user ? next() : next(new HttpError(401, 'Please sign in.'));
const roles = (...r) => (req, res, next) => !req.user ? next(new HttpError(401, 'Please sign in.')) : r.includes(req.user.role) ? next() : next(deny());
/** CSRF defence for cookie auth: every write must carry our custom header (a cross-site form cannot set it) and a matching Origin when one is sent. */
const csrf = (req, res, next) => { if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next(); if (req.get('X-Requested-With') !== 'StudyHall') return next(new HttpError(403, 'Missing security header.')); const o = req.get('Origin'); if (o) { try { if (new URL(o).host !== req.get('Host')) return next(new HttpError(403, 'Cross-site request blocked.')); } catch { return next(new HttpError(403, 'Bad origin.')); } } next(); };
const fails = new Map();
const throttle = { blocked(k) { const f = fails.get(k); return f && f.n >= 5 && Date.now() - f.t < 15 * 60e3 ? Math.ceil((15 * 60e3 - (Date.now() - f.t)) / 1000) : 0; }, hit(k) { const f = fails.get(k); fails.set(k, { n: f && Date.now() - f.t < 15 * 60e3 ? f.n + 1 : 1, t: Date.now() }); }, clear(k) { fails.delete(k); } };
module.exports = { sign, cookieOpts, userFromToken, loadUser, need, roles, csrf, throttle };
