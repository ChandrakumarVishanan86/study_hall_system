/* Views: live class list and the live room (chat, hand-raise, whiteboard, polls, WebRTC camera/screen) */
(function () {
  const { h, icon, api, fmt: F, ui, toast } = SH, V = SH.views;
  const STATUS = { scheduled: ['Scheduled', 'sky'], live: ['LIVE', 'live'], ended: ['Ended', ''] };

  function sessionForm(s) {
    const d = new Date(Date.now() + 864e5); d.setHours(10, 0, 0, 0);
    return h('form', ui.field('Title', h('input', { name: 'title', required: true, value: s ? s.title : '' })), ui.field('Description', h('input', { name: 'description', value: s ? s.description || '' : '', placeholder: 'What will you cover?' })),
      h('div.form-grid', ui.field('Starts', h('input', { name: 'starts_at', type: 'datetime-local', required: true, value: F.input(s ? s.starts_at : d) })), ui.field('Duration (minutes)', h('input', { name: 'duration_min', type: 'number', min: 10, max: 240, value: s ? s.duration_min : 60 }))));
  }
  V.courseLive = async function (c) {
    const list = (await api.get(`/courses/${c.id}/live`)).data;
    const sched = c.staff ? h('div.row', { style: 'margin-bottom:14px' }, h('button.btn.primary', { onclick: () => { const f = sessionForm(); SH.formModal({ title: 'Schedule a live class', form: f, submit: 'Schedule', onSubmit: async () => { const r = await api.post(`/courses/${c.id}/live`, SH.form(f)); toast(r.message); SH.render(); } }); } }, icon('plus', 16), 'Schedule a class')) : null;
    if (!list.length) return h('div', sched, h('div.card', ui.empty('video', 'No live classes', c.staff ? 'Schedule one — students are notified automatically.' : 'Your teacher has not scheduled any yet.')));
    const act = async (fn, msg) => { try { const r = await fn(); toast(r.message || msg); SH.render(); } catch (e) { SH.fail(e); } };
    return h('div', sched, h('div.col', list.map(s => {
      const [st, cl] = STATUS[s.status];
      return h('div.card', h('div.row', { style: 'flex-wrap:nowrap;align-items:flex-start' }, h('span.q-num', { style: 'background:' + (s.status === 'live' ? 'var(--rose)' : 'var(--sky)') + ';color:#fff' }, icon('video', 18)),
        h('div.grow', h('div.row', { style: 'gap:8px' }, h('h3', { style: 'margin:0' }, s.title), ui.chip(st, cl)), h('div.small.muted', `${F.dt(s.starts_at)} · ${F.mins(s.duration_min)}`), s.description ? h('div.small', s.description) : null,
          s.status === 'ended' ? h('div.small.muted', `${s.attendees} attended` + (!c.staff && s.my_minutes !== null ? ` · you stayed ${s.my_minutes} min` : !c.staff ? ' · you did not attend' : '')) : s.status === 'scheduled' ? h('div.small.muted', s.mins_to_start > 0 ? 'Starts ' + F.rel(s.starts_at) : 'Waiting for the teacher to start') : null,
          s.recording_url ? h('div', h('a.btn.small', { href: s.recording_url, target: '_blank', rel: 'noopener noreferrer' }, icon('play', 14), 'Watch recording')) : null),
        h('div.row', { style: 'justify-content:flex-end' }, s.status === 'live' ? h('a.btn.primary', { href: '#/live/' + s.id }, 'Join room') : null,
          c.staff && s.status === 'scheduled' ? [h('button.btn.small.green', { disabled: !s.can_start, title: s.can_start ? '' : 'You can start 30 minutes before the scheduled time', onclick: () => act(async () => { const r = await api.post(`/live/${s.id}/start`); SH.go('#/live/' + s.id); return r; }) }, 'Start now'), h('button.btn.small', { onclick: () => { const f = sessionForm(s); SH.formModal({ title: 'Edit live class', form: f, onSubmit: async () => { toast((await api.patch('/live/' + s.id, SH.form(f))).message || 'Saved.'); SH.render(); } }); } }, 'Edit'), h('button.btn.small.danger', { onclick: async () => { if (await SH.confirm({ message: 'Remove this live class?', ok: 'Remove' })) act(() => api.del('/live/' + s.id)); } }, 'Remove')] : null,
          c.staff && s.status === 'ended' ? [h('a.btn.small', { href: '#/live/' + s.id }, 'Summary'), h('button.btn.small', { onclick: () => { const f = h('form', ui.field('Recording link', h('input', { name: 'url', type: 'url', value: s.recording_url || '', placeholder: 'https://…' }))); SH.formModal({ title: 'Recording link', form: f, onSubmit: async () => { await api.post(`/live/${s.id}/recording`, { url: f.url.value }); toast('Saved.'); SH.render(); } }); } }, 'Recording')] : null,
          c.staff && s.status === 'live' ? h('a.btn.small.primary', { href: '#/live/' + s.id }, 'Open room') : null)));
    })));
  };

  /* ---------- the room ---------- */
  const STUN = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
  SH.route('/live/:id', async p => {
    let info; try { info = (await api.get('/live/' + p.id)).data; } catch (e) { if (e.status === 409) return h('div.lobby.card', ui.empty('clock', 'Not started yet', e.message, h('button.btn', { onclick: () => history.back() }, 'Go back'))); throw e; }
    if (info.status === 'ended') return summary(info);
    return room(info);
  });
  function summary(s) {
    return h('div', h('div.crumbs', h('a', { href: `#/course/${s.course.id}/live` }, s.course.title), ' / Live class'), h('div.page-head', h('h1', s.title), ui.chip('Ended', ''), s.host ? h('a.btn.right', { href: `/api/live/${s.id}/attendance.csv`, download: '' }, icon('download', 16), 'Attendance CSV') : null),
      h('div.grid.split-even', h('div.card', h('h3', icon('users', 20), `Attendance (${s.attendance.length}/${s.class_size})`), s.attendance.length ? h('div.list', s.attendance.map(a => h('div.row.between', ui.avatarLine(a), h('span.small.muted', F.mins(a.minutes))))) : h('p.muted', 'Nobody attended.')),
        h('div.card', h('h3', icon('chat', 20), 'Chat log'), s.chat.length ? h('div.chat-log', { style: 'max-height:420px' }, s.chat.map(m => h('div.msg' + (m.role !== 'student' ? '.host' : ''), h('b', m.name + ' · ' + F.time(m.created_at)), m.body))) : h('p.muted', 'No messages.'))));
  }

  function room(info) {
    const sock = io({ transports: ['websocket', 'polling'] }); const host = info.host, me = SH.user;
    let state = null, myVote = {}, localStream = null, pcs = new Map(), viewerPc = null, strokes = [], cur = null, tool = { c: '#1d1b16', w: 3, e: false }, boardOn = false;
    const video = h('video', { autoplay: true, playsinline: true, controls: !host, muted: host }), ph = h('div.center', { style: 'padding:20px' }, icon(host ? 'camera' : 'video', 46), h('h3', { style: 'color:#cfe5d6;margin-top:8px' }, host ? 'You are live' : 'Waiting for the teacher to share video'), h('p.small', host ? 'Share your camera or screen, or just use chat and the whiteboard.' : 'You can still use chat, the whiteboard and polls.'));
    const cv = h('canvas'), ctx = cv.getContext('2d'), boardWrap = h('div.board-wrap', cv);
    const stage = h('div.stage-box', ph, video, boardWrap); video.classList.add('hidden');
    const chatLog = h('div.chat-log'), peopleBox = h('div.people'), pollBox = h('div', { style: 'padding:12px;overflow:auto;flex:1' }), handCount = h('span.badge.hidden', '0');
    const sys = t => { chatLog.appendChild(h('div.sys', t)); chatLog.scrollTop = 1e9; };
    const addMsg = m => { chatLog.appendChild(h('div.msg' + (m.user_id === me.id ? '.me' : m.role !== 'student' ? '.host' : ''), h('b', (m.user_id === me.id ? 'You' : m.name) + (m.role !== 'student' ? ' · teacher' : '') + ' · ' + F.time(m.created_at)), m.body)); chatLog.scrollTop = 1e9; };
    info.chat.forEach(addMsg);

    /* ---- whiteboard ---- */
    const size = () => { const r = boardWrap.getBoundingClientRect(); const d = window.devicePixelRatio || 1; cv.width = Math.max(10, r.width * d); cv.height = Math.max(10, r.height * d); redraw(); };
    const drawStroke = s => { if (!s.pts || s.pts.length < 2) return; ctx.strokeStyle = s.e ? '#fffdf5' : s.c; ctx.lineWidth = s.w * (s.e ? 5 : 1) * (cv.width / 900 + .4); ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(s.pts[0] * cv.width, s.pts[1] * cv.height); if (s.pts.length === 2) ctx.lineTo(s.pts[0] * cv.width + .1, s.pts[1] * cv.height); for (let i = 2; i < s.pts.length; i += 2) ctx.lineTo(s.pts[i] * cv.width, s.pts[i + 1] * cv.height); ctx.stroke(); };
    const redraw = () => { ctx.fillStyle = '#fffdf5'; ctx.fillRect(0, 0, cv.width, cv.height); strokes.forEach(drawStroke); if (cur) drawStroke(cur); };
    const canDraw = () => host || (state && state.boardOpen);
    const pt = e => { const r = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
    cv.addEventListener('pointerdown', e => { if (!canDraw()) return; cv.setPointerCapture(e.pointerId); cur = { ...tool, pts: pt(e) }; redraw(); });
    cv.addEventListener('pointermove', e => { if (!cur) return; cur.pts.push(...pt(e)); redraw(); });
    const finish = () => { if (!cur) return; let pts = cur.pts; if (pts.length > 1900) { const k = Math.ceil(pts.length / 2 / 950), o = []; for (let i = 0; i < pts.length; i += 2 * k) o.push(pts[i], pts[i + 1]); pts = o; } const s = { ...cur, pts }; strokes.push(s); cur = null; sock.emit('board:stroke', s); redraw(); };
    cv.addEventListener('pointerup', finish); cv.addEventListener('pointercancel', finish);
    const showBoard = on => { boardOn = on; boardWrap.classList.toggle('on', on); bBtn.classList.toggle('sun', on); if (on) setTimeout(size, 20); };
    const colors = ['#1d1b16', '#d6455d', '#1f5c45', '#3b82c4', '#f26b1d'];
    const sw = colors.map(c => h('button.swatch' + (c === tool.c ? '.on' : ''), { type: 'button', style: { background: c }, 'aria-label': 'Colour ' + c, onclick: () => { tool.c = c; tool.e = false; sw.forEach(x => x.classList.remove('on')); eb.classList.remove('sun'); sw[colors.indexOf(c)].classList.add('on'); } }));
    const eb = h('button.btn.small', { type: 'button', title: 'Eraser', onclick: () => { tool.e = !tool.e; eb.classList.toggle('sun', tool.e); } }, icon('eraser', 14));
    const tools = h('div.board-tools', sw, eb, h('select', { 'aria-label': 'Pen size', style: 'width:auto;padding:3px 6px', onchange: e => { tool.w = +e.target.value; } }, [[2, 'Thin'], [3, 'Medium'], [7, 'Thick']].map(([v, t]) => h('option', { value: v, selected: v === 3 }, t))),
      host ? [h('button.btn.small', { type: 'button', title: 'Undo', onclick: () => sock.emit('board:undo') }, icon('undo', 14)), h('button.btn.small', { type: 'button', onclick: () => sock.emit('board:clear') }, 'Clear'), h('label.row.small', { style: 'margin:0;font-weight:600;gap:4px' }, h('input', { type: 'checkbox', onchange: e => sock.emit('board:open', e.target.checked) }), 'Students can draw')] : null);
    boardWrap.appendChild(tools); new ResizeObserver(() => boardOn && size()).observe(boardWrap);

    /* ---- WebRTC ---- */
    const showVideo = on => { video.classList.toggle('hidden', !on); ph.classList.toggle('hidden', on); };
    const hostPeer = viewerId => {
      const pc = new RTCPeerConnection(STUN); pcs.set(viewerId, pc); localStream.getTracks().forEach(t => pc.addTrack(t, localStream));
      pc.onicecandidate = e => e.candidate && sock.emit('rtc:ice', { to: viewerId, candidate: e.candidate }); pc.onconnectionstatechange = () => { if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) { pc.close(); pcs.delete(viewerId); } };
      pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => sock.emit('rtc:offer', { to: viewerId, sdp: pc.localDescription })).catch(() => { });
    };
    const stopShare = () => { if (localStream) localStream.getTracks().forEach(t => t.stop()); localStream = null; pcs.forEach(p => p.close()); pcs.clear(); video.srcObject = null; showVideo(false); };
    async function share(kind) {
      if (!navigator.mediaDevices) return toast('Your browser cannot share media here (needs HTTPS or localhost).', 'bad');
      try { stopShare(); localStream = kind === 'screen' ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }) : await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); } catch (e) { return toast(kind === 'screen' ? 'Screen sharing was cancelled.' : 'Could not open the camera or microphone: ' + (e.name === 'NotAllowedError' ? 'permission denied.' : e.message), 'bad'); }
      localStream.getVideoTracks()[0].addEventListener('ended', () => { stopShare(); sock.emit('rtc:host', false); camBtn.classList.remove('green'); scrBtn.classList.remove('green'); });
      video.srcObject = localStream; video.muted = true; video.play().catch(() => { }); showVideo(true); showBoard(false); sock.emit('rtc:host', true); camBtn.classList.toggle('green', kind === 'camera'); scrBtn.classList.toggle('green', kind === 'screen');
    }
    sock.on('rtc:viewer', m => { if (host && localStream && m.viewer) hostPeer(m.viewer); });
    sock.on('rtc:host', m => { if (host) return; if (viewerPc) { viewerPc.close(); viewerPc = null; } if (m.on) sock.emit('rtc:want'); else { video.srcObject = null; showVideo(false); } });
    sock.on('rtc:offer', async m => { if (host) return; if (viewerPc) viewerPc.close(); const pc = viewerPc = new RTCPeerConnection(STUN); pc.onicecandidate = e => e.candidate && sock.emit('rtc:ice', { to: m.from, candidate: e.candidate });
      pc.ontrack = e => { video.srcObject = e.streams[0]; showVideo(true); showBoard(false); video.play().catch(() => { video.muted = true; video.play().catch(() => { }); }); };
      try { await pc.setRemoteDescription(m.sdp); const a = await pc.createAnswer(); await pc.setLocalDescription(a); sock.emit('rtc:answer', { to: m.from, sdp: pc.localDescription }); } catch (e) { } });
    sock.on('rtc:answer', async m => { const pc = pcs.get(m.from); if (pc) try { await pc.setRemoteDescription(m.sdp); } catch (e) { } });
    sock.on('rtc:ice', async m => { const pc = host ? pcs.get(m.from) : viewerPc; if (pc && m.candidate) try { await pc.addIceCandidate(m.candidate); } catch (e) { } });

    /* ---- presence, polls ---- */
    const renderPeople = () => {
      const ppl = state.people.slice().sort((a, b) => (b.host - a.host) || (b.hand - a.hand) || a.name.localeCompare(b.name)); const hands = ppl.filter(x => x.hand).length; handCount.textContent = hands; handCount.classList.toggle('hidden', !hands);
      peopleBox.replaceChildren(h('div.small.muted', { style: 'padding:6px 0' }, `${ppl.length} in the room`), ...ppl.map(x => h('div.person', SH.avatar(x, 'sm'), h('span.grow', h('b', x.name + (x.id === me.id ? ' (you)' : '')), x.host ? h('span.chip.tang', { style: 'margin-left:6px' }, 'teacher') : null), x.hand ? h('span.chip.sun', { title: 'Hand raised' }, icon('hand', 13), host ? h('button.btn.small.ghost', { style: 'padding:0 4px', onclick: () => sock.emit('hand:lower', x.id), 'aria-label': 'Lower hand' }, icon('x', 12)) : null) : null)));
    };
    const renderPoll = () => {
      const p = state.poll, kids = [];
      if (host) { const q = h('input', { placeholder: 'Ask a quick question…', maxlength: 150 }), opts = [0, 1, 2, 3].map(i => h('input', { placeholder: `Option ${i + 1}${i > 1 ? ' (optional)' : ''}`, maxlength: 60, style: 'margin-top:6px' }));
        if (!p || !p.open) kids.push(h('div.card.flat.tight', h('b', 'New poll'), q, opts, h('button.btn.small.primary', { style: 'margin-top:8px', onclick: () => { const o = opts.map(x => x.value.trim()).filter(Boolean); if (!q.value.trim() || o.length < 2) return toast('Enter a question and at least two options.', 'bad'); sock.emit('poll:start', { question: q.value, options: o }); } }, 'Launch poll'))); }
      if (p) { const mine = myVote[p.id]; kids.push(h('div', { style: 'margin-top:12px' }, h('b', p.question), p.options.map((o, i) => h('div.poll-opt' + (mine === i ? '.sel' : ''), { role: 'button', tabindex: 0, style: mine === i ? 'outline:3px solid var(--forest)' : '', onclick: () => { if (host || !p.open) return; myVote[p.id] = i; sock.emit('poll:vote', i); renderPoll(); } }, h('i', { style: { width: (p.total ? p.counts[i] / p.total * 100 : 0) + '%' } }), h('span', h('span', o), h('span', host || !p.open || mine !== undefined ? `${p.counts[i]} · ${p.total ? Math.round(p.counts[i] / p.total * 100) : 0}%` : ''))) ), h('div.small.muted', { style: 'margin-top:6px' }, `${p.total} vote${p.total === 1 ? '' : 's'}` + (p.open ? ' · open' : ' · closed')), host ? h('div.row', { style: 'margin-top:8px' }, p.open ? h('button.btn.small', { onclick: () => sock.emit('poll:end') }, 'Close poll') : null, h('button.btn.small', { onclick: () => sock.emit('poll:clear') }, 'Remove')) : null)); }
      if (!kids.length) kids.push(h('p.muted.small', 'No poll right now.')); pollBox.replaceChildren(...kids);
    };
    const apply = s => { state = s; renderPeople(); renderPoll(); handBtn && handBtn.classList.toggle('sun', !!(s.people.find(x => x.id === me.id) || {}).hand); lockBtn && (lockBtn.textContent = s.chatLocked ? 'Unpause chat' : 'Pause chat'); tools.querySelector('input[type=checkbox]') && (tools.querySelector('input[type=checkbox]').checked = s.boardOpen); chatIn.disabled = !host && s.chatLocked; chatIn.placeholder = !host && s.chatLocked ? 'Chat is paused by the teacher' : 'Type a message…'; };
    sock.on('presence', apply); sock.on('chat', addMsg); sock.on('notice', t => toast(t, 'bad'));
    sock.on('poll:new', () => { if (!host) { tabTo('poll'); toast('New poll from your teacher'); } });
    sock.on('board:stroke', s => { strokes.push(s); redraw(); }); sock.on('board:clear', () => { strokes = []; redraw(); }); sock.on('board:sync', b => { strokes = b; redraw(); });
    sock.on('ended', () => { SH.cleanups.length = 0; cleanup(); toast('The class has ended.'); SH.go('#/live/' + info.id); });
    sock.on('connect_error', e => toast('Live connection problem: ' + (e.message === 'auth' ? 'please sign in again.' : e.message), 'bad'));
    sock.on('disconnect', () => sys('Connection lost — trying to reconnect…')); sock.io.on('reconnect', () => join(true));

    /* ---- controls ---- */
    const chatIn = h('input', { placeholder: 'Type a message…', maxlength: 500, 'aria-label': 'Chat message', onkeydown: e => { if (e.key === 'Enter') send(); } });
    const send = () => { const v = chatIn.value.trim(); if (!v) return; sock.emit('chat', v); chatIn.value = ''; };
    const handBtn = host ? null : h('button.btn', { onclick: () => sock.emit('hand') }, icon('hand', 16), 'Raise hand');
    const lockBtn = host ? h('button.btn.small', { onclick: () => sock.emit('chat:lock', !state.chatLocked) }, 'Pause chat') : null;
    const camBtn = host ? h('button.btn', { onclick: () => share('camera') }, icon('camera', 16), 'Camera') : null, scrBtn = host ? h('button.btn', { onclick: () => share('screen') }, icon('screen', 16), 'Share screen') : null;
    const bBtn = h('button.btn', { onclick: () => showBoard(!boardOn) }, icon('pen', 16), 'Whiteboard');
    const clock = h('span.chip', '00:00'), t0 = info.started_at ? F.pd(info.started_at).getTime() : Date.now(); const tick = setInterval(() => { clock.textContent = F.clock(Math.max(0, Math.floor((Date.now() - t0) / 1000))).replace(/^(\d+):(\d\d)$/, (m, a, b) => +a >= 60 ? `${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}:${b}` : m); }, 1000);
    const tabs = {}, panes = { chat: h('div', { style: 'display:flex;flex-direction:column;flex:1;min-height:0' }, chatLog, h('div.chat-in', chatIn, h('button.btn.primary.iconbtn', { onclick: send, 'aria-label': 'Send' }, icon('send', 16)))), people: peopleBox, poll: pollBox };
    const tabTo = k => { for (const n in tabs) { tabs[n].classList.toggle('on', n === k); panes[n].classList.toggle('hidden', n !== k); } };
    const tabBar = h('div.panel-tabs', [['chat', 'Chat'], ['people', 'People'], ['poll', 'Poll']].map(([k, t]) => tabs[k] = h('button', { onclick: () => tabTo(k) }, t, k === 'people' ? handCount : null)));
    const endBtn = host ? h('button.btn.danger', { onclick: async () => { if (await SH.confirm({ title: 'End class for everyone?', message: 'Attendance will be saved and the room closed.', ok: 'End class' })) try { await api.post(`/live/${info.id}/end`); } catch (e) { SH.fail(e); } } }, 'End class') : h('a.btn', { href: `#/course/${info.course.id}/live` }, 'Leave');
    function cleanup() { clearInterval(tick); stopShare(); if (viewerPc) viewerPc.close(); sock.removeAllListeners(); sock.disconnect(); }
    SH.onLeave(cleanup);
    function join(re) { sock.emit('join', info.id, ack => { if (!ack || !ack.ok) { toast(ack && ack.message || 'Could not join.', 'bad'); return; } strokes = ack.board || []; apply(ack.state); if (re && localStream) sock.emit('rtc:host', true); if (!host && ack.state.hostLive) sock.emit('rtc:want'); if (re) sys('Reconnected.'); else sys(host ? 'You started the class.' : 'You joined the class.'); }); }
    sock.on('connect', () => { if (!state) join(false); });
    tabTo('chat');
    return h('div', h('div.row', { style: 'margin-bottom:10px' }, h('a.btn.small.ghost', { href: `#/course/${info.course.id}/live` }, icon('back', 14), info.course.title), h('h2', { style: 'margin:0' }, info.title), ui.chip('LIVE', 'live'), clock),
      h('div.room', h('div.stage', stage, h('div.row', camBtn, scrBtn, bBtn, handBtn, lockBtn, h('span.right'), endBtn)), h('div.side', h('div.panel', { style: 'flex:1' }, tabBar, panes.chat, panes.people, panes.poll))));
  }
})();
