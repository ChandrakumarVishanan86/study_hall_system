/* Socket.IO live rooms: presence, chat, hand-raise, whiteboard, quick polls and WebRTC signalling (teacher camera/screen -> students). */
const { Server } = require('socket.io'), cfg = require('./config'), db = require('./db'), A = require('./auth');
const parseCookies = h => Object.fromEntries(String(h || '').split(';').map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf('='); try { return [x.slice(0, i), decodeURIComponent(x.slice(i + 1))]; } catch (e) { return [x.slice(0, i), x.slice(i + 1)]; } }));
const rooms = new Map(); const E = 'ended';
module.exports = function attach(httpServer) {
  const io = new Server(httpServer, { maxHttpBufferSize: 2e5 });
  io.use(async (sock, next) => { try { const c = parseCookies(sock.handshake.headers.cookie); const u = await A.userFromToken(c[cfg.COOKIE]); if (!u) return next(new Error('auth')); sock.user = u; next(); } catch (e) { next(e); } });
  const room = id => { if (!rooms.has(id)) rooms.set(id, { id, hostId: null, people: new Map(), board: [], poll: null, chatLocked: false, boardOpen: false, hostLive: false }); return rooms.get(id); };
  const view = R => ({ people: [...R.people.values()].map(p => ({ id: p.user.id, name: p.user.name, role: p.user.role, color: p.user.color, hand: p.hand, host: p.host })), hostLive: R.hostLive, chatLocked: R.chatLocked, boardOpen: R.boardOpen, poll: R.poll && pollView(R.poll) });
  const pollView = p => ({ id: p.id, question: p.question, options: p.options, counts: p.options.map((_, i) => [...p.votes.values()].filter(v => v === i).length), total: p.votes.size, open: p.open });
  const emitPresence = R => io.to('s' + R.id).emit('presence', view(R));
  async function leave(sock) { const R = sock.room; if (!R) return; const p = R.people.get(sock.user.id); sock.room = null; if (!p) return; p.sockets.delete(sock.id); if (p.sockets.size) return; R.people.delete(sock.user.id); if (!p.host) { const mins = Math.max(0, Math.ceil((Date.now() - p.joinedAt) / 60000)); await db.run('UPDATE live_attendance SET last_seen = NOW(), minutes = LEAST(minutes + ?, 600) WHERE session_id = ? AND user_id = ?', [mins, R.id, sock.user.id]).catch(() => {}); } else { R.hostLive = false; io.to('s' + R.id).emit('rtc:host', { on: false }); } emitPresence(R); }
  io.on('connection', sock => {
    sock.on('join', async (sessionId, ack) => { try {
      const s = await db.one('SELECT s.*, c.teacher_id FROM live_sessions s JOIN courses c ON c.id = s.course_id WHERE s.id = ?', [+sessionId]); if (!s || s.status !== 'live') return ack && ack({ ok: false, message: 'This class is not live.' });
      const u = sock.user, host = u.role === 'admin' || (u.role === 'teacher' && u.id === s.teacher_id); const enrolled = host || await db.val("SELECT 1 FROM enrollments WHERE course_id = ? AND user_id = ? AND status <> 'dropped'", [s.course_id, u.id]); if (!enrolled) return ack && ack({ ok: false, message: 'You are not enrolled in this course.' });
      await leave(sock); const R = room(s.id); let p = R.people.get(u.id); if (!p) { p = { user: { id: u.id, name: u.name, role: u.role, color: u.color }, sockets: new Set(), hand: false, host, joinedAt: Date.now() }; R.people.set(u.id, p); if (!host) await db.run('INSERT INTO live_attendance (session_id, user_id, first_joined, last_seen, minutes) VALUES (?,?,NOW(),NOW(),0) ON DUPLICATE KEY UPDATE last_seen = NOW()', [s.id, u.id]); }
      p.sockets.add(sock.id); if (host) { R.hostId = u.id; } sock.room = R; sock.join('s' + R.id); sock.host = host;
      ack && ack({ ok: true, host, me: p.user, state: view(R), board: R.board, you: sock.id }); emitPresence(R); if (!host && R.hostLive) { const h = [...R.people.values()].find(x => x.host); if (h) for (const sid of h.sockets) io.to(sid).emit('rtc:viewer', { viewer: sock.id }); }
    } catch (e) { ack && ack({ ok: false, message: 'Could not join the class.' }); } });
    const guard = (fn, host = false) => (...a) => { const R = sock.room; if (!R || (host && !sock.host)) return; try { fn(R, ...a); } catch (e) { /* ignore malformed payloads */ } };
    let last = 0;
    sock.on('chat', guard(async (R, body) => { body = String(body || '').trim().slice(0, 500); if (!body || Date.now() - last < 700) return; if (R.chatLocked && !sock.host) return sock.emit('notice', 'The teacher has paused the chat.'); last = Date.now(); const id = (await db.run('INSERT INTO live_messages (session_id, user_id, body) VALUES (?,?,?)', [R.id, sock.user.id, body])).insertId; io.to('s' + R.id).emit('chat', { id, body, user_id: sock.user.id, name: sock.user.name, role: sock.user.role, color: sock.user.color, created_at: new Date().toISOString() }); }));
    sock.on('hand', guard(R => { const p = R.people.get(sock.user.id); if (p && !p.host) { p.hand = !p.hand; emitPresence(R); } }));
    sock.on('hand:lower', guard((R, uid) => { const p = R.people.get(+uid); if (p) { p.hand = false; emitPresence(R); } }, true));
    sock.on('chat:lock', guard((R, on) => { R.chatLocked = !!on; emitPresence(R); }, true));
    sock.on('board:open', guard((R, on) => { R.boardOpen = !!on; emitPresence(R); }, true));
    sock.on('board:stroke', guard((R, s) => { if (!sock.host && !R.boardOpen) return; if (!s || !Array.isArray(s.pts) || s.pts.length > 2000) return; const st = { c: String(s.c || '#1d1b16').slice(0, 9), w: Math.min(24, Math.max(1, +s.w || 3)), e: !!s.e, pts: s.pts.map(n => Math.round(+n * 1000) / 1000) }; if (R.board.length > 1500) R.board.shift(); R.board.push(st); sock.to('s' + R.id).emit('board:stroke', st); }));
    sock.on('board:clear', guard(R => { R.board = []; io.to('s' + R.id).emit('board:clear'); }, true));
    sock.on('board:undo', guard(R => { R.board.pop(); io.to('s' + R.id).emit('board:sync', R.board); }, true));
    sock.on('poll:start', guard((R, q) => { const question = String(q && q.question || '').trim().slice(0, 150), options = (q && q.options || []).map(o => String(o).trim().slice(0, 60)).filter(Boolean).slice(0, 5); if (!question || options.length < 2) return; R.poll = { id: Date.now(), question, options, votes: new Map(), open: true }; emitPresence(R); io.to('s' + R.id).emit('poll:new'); }, true));
    sock.on('poll:vote', guard((R, i) => { const p = R.poll; if (!p || !p.open || sock.host) return; i = +i; if (!Number.isInteger(i) || i < 0 || i >= p.options.length) return; p.votes.set(sock.user.id, i); emitPresence(R); }));
    sock.on('poll:end', guard(R => { if (R.poll) { R.poll.open = false; emitPresence(R); } }, true));
    sock.on('poll:clear', guard(R => { R.poll = null; emitPresence(R); }, true));
    sock.on('rtc:host', guard((R, on) => { R.hostLive = !!on; io.to('s' + R.id).emit('rtc:host', { on: !!on }); if (on) for (const [sid, s] of io.sockets.sockets) if (s.room === R && !s.host) io.to(sock.id).emit('rtc:viewer', { viewer: sid }); }, true));
    sock.on('rtc:want', guard(R => { const h = [...R.people.values()].find(x => x.host); if (h && R.hostLive) for (const sid of h.sockets) io.to(sid).emit('rtc:viewer', { viewer: sock.id }); }));
    for (const ev of ['rtc:offer', 'rtc:answer', 'rtc:ice']) sock.on(ev, guard((R, m) => { const t = io.sockets.sockets.get(m && m.to); if (t && t.room === R) t.emit(ev, { ...m, from: sock.id }); }));
    sock.on('disconnect', () => leave(sock));
  });
  const live = { io, async end(sessionId) { const R = rooms.get(sessionId); if (R) { const now = Date.now(); for (const p of R.people.values()) if (!p.host) await db.run('UPDATE live_attendance SET last_seen = NOW(), minutes = LEAST(minutes + ?, 600) WHERE session_id = ? AND user_id = ?', [Math.max(0, Math.ceil((now - p.joinedAt) / 60000)), sessionId, p.user.id]).catch(() => {}); io.to('s' + sessionId).emit(E); for (const [, s] of io.sockets.sockets) if (s.room === R) { s.room = null; s.leave('s' + sessionId); } rooms.delete(sessionId); }
    await db.run("UPDATE live_sessions SET status = 'ended', ended_at = NOW() WHERE id = ?", [sessionId]); } };
  /** Sessions nobody ended are closed 90 minutes after their scheduled end. */
  setInterval(() => db.all("SELECT id FROM live_sessions WHERE status = 'live' AND NOW() > DATE_ADD(starts_at, INTERVAL duration_min + 90 MINUTE)").then(rs => rs.forEach(x => live.end(x.id))).catch(() => {}), 60000).unref();
  return live;
};
