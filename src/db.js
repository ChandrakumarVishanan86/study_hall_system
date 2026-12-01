const mysql = require('mysql2/promise'); const cfg = require('./config');
const offset = () => { const m = -new Date().getTimezoneOffset(), s = m < 0 ? '-' : '+', a = Math.abs(m); return `${s}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`; };
const pool = mysql.createPool({ ...cfg.DB, waitForConnections: true, connectionLimit: 10, dateStrings: true, charset: 'utf8mb4', namedPlaceholders: false });
pool.pool.on('connection', c => c.query(`SET time_zone = '${offset()}'`));
const all = async (sql, p = []) => (await pool.query(sql, p))[0];
const one = async (sql, p = []) => (await all(sql, p))[0] || null;
const val = async (sql, p = []) => { const r = await one(sql, p); return r ? Object.values(r)[0] : null; };
const run = async (sql, p = []) => (await pool.query(sql, p))[0];
async function tx(fn) { const c = await pool.getConnection(); try { await c.beginTransaction(); const r = await fn({ all: async (s, p = []) => (await c.query(s, p))[0], one: async (s, p = []) => (await c.query(s, p))[0][0] || null, run: async (s, p = []) => (await c.query(s, p))[0] }); await c.commit(); return r; } catch (e) { await c.rollback(); throw e; } finally { c.release(); } }
const audit = (userId, action, detail) => run('INSERT INTO audit_log (user_id, action, detail) VALUES (?,?,?)', [userId || null, action, String(detail || '').slice(0, 300)]).catch(() => {});
module.exports = { pool, all, one, val, run, tx, audit };
