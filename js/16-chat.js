// ═══ CHAT E NOTE (29/11/2026, richiesta di Mat) ═════════════════════════════
// Accanto a "Mia pagina" c'è il tasto Chat: conversazioni come su WhatsApp con un collega,
// con il coordinatore o con più persone insieme (gruppo). In cima alla lista:
//  • "Le mie note": una chat con me stesso, per appunti personali;
//  • "Note dal calendario": le note scritte toccando un giorno (si aprono nella Mia pagina).
// Dove: UN SOLO documento Firebase admin_config/prova_chat (cfgRef('chat')), così chi ha l'app
// aperta fa una sola lettura per ogni messaggio nuovo, non una per conversazione:
//   { conv: { id: { name, members: [nome originale | 'COORD'], by, at, last } },
//     msg:  { id: { c: id conversazione, a: autore, t: testo, at: ISO } } }
// I messaggi più vecchi di CHAT_MAX_DAYS giorni (o oltre CHAT_MAX_MSG) si cancellano da soli
// a ogni invio, così il documento resta piccolo. "Letto fino a" resta sul telefono (localStorage):
// niente scritture in più per le spunte.
// Attenzione: come le note, la riservatezza è dell'app (ognuno vede solo le sue chat), non di Firebase.
const CHAT_MAX_DAYS = 120, CHAT_MAX_MSG = 2500, CHAT_MAX_LEN = 1000;
let chatData = { conv: {}, msg: {} }, chatReady = false, chatOpenId = null, chatView = 'list', chatPick = {}, chatMenu = false, chatSelMsg = null;

function chatSlug(k) { return String(k || '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'X'; }
// le mie "identità": il mio nome originale e, se ho fatto l'accesso da coordinatore, COORD
function chatMyDriverKey() { const d = myOwnDriver();   /* 05/12 (Mat): chat private, con un accesso condiviso non si vedono nemmeno dopo aver scelto l'operatore */ return d ? String(d.originalName).toUpperCase() : null; }
function chatMyKeys() { const k = []; const d = chatMyDriverKey(); if(d) k.push(d); if(noteIsCoord()) k.push('COORD'); return k; }
function chatIsMe(key) { return chatMyKeys().includes(String(key || '').toUpperCase()); }
function chatAs(c) { const mine = chatMyKeys(); return (c && c.members || []).find(m => mine.includes(m)) || mine[0] || null; }
function chatName(key) { if(key === 'COORD') return 'Coordinatore'; const d = noteDriverOf(key); return d ? d.name : String(key || '—'); }
function chatSelfId() { const d = chatMyDriverKey() || (noteIsCoord() ? 'COORD' : null); return d ? 'n_' + chatSlug(d) : null; }
function chatIsSelf(c) { return !!c && c.members.length === 1; }
function chatIsGroup(c) { return !!c && (c.group || c.members.length > 2); }
function chatTitle(c) {
    if(!c) return '';
    if(chatIsSelf(c)) return 'I miei appunti';
    if(c.name) return c.name;
    const others = c.members.filter(m => !chatIsMe(m));
    return others.map(chatName).join(', ') || 'Chat';
}
function chatMyConvs() {
    const mine = chatMyKeys(); if(!mine.length) return [];
    return Object.keys(chatData.conv).map(id => Object.assign({ id }, chatData.conv[id]))
        .filter(c => Array.isArray(c.members) && c.members.some(m => mine.includes(m)));
}
function chatMsgs(cid) { return Object.keys(chatData.msg).map(id => Object.assign({ id }, chatData.msg[id])).filter(m => m.c === cid).sort((a, b) => String(a.at).localeCompare(String(b.at))); }
// letto fino a: solo su questo telefono
function chatReadMap() { try { return JSON.parse(localStorage.getItem('chat_read_v1') || '{}') || {}; } catch(e) { return {}; } }
function chatMarkRead(cid) {
    const last = chatMsgs(cid).pop(); if(!last) return;
    const r = chatReadMap(); if(String(r[cid] || '') >= String(last.at)) return;
    r[cid] = last.at; try { localStorage.setItem('chat_read_v1', JSON.stringify(r)); } catch(e) {}
    chatBadges();
}
function chatUnread(cid) { const at = chatReadMap()[cid] || ''; return chatMsgs(cid).filter(m => !chatIsMe(m.a) && String(m.at) > at).length; }
function chatUnreadTotal() { return chatMyConvs().reduce((a, c) => a + chatUnread(c.id), 0); }

// ── Firebase ─────────────────────────────────────────────────────────────
let chatSeen = null;
// 08/12/2026: chat e offerte si ascoltano solo DOPO l'accesso anonimo a Firebase. Prima partivano appena
// Firebase era caricato: con rete lenta arrivavano prima dell'accesso, le regole rispondevano
// "permission-denied" (errore "Errore ascolto offerte") e l'ascolto restava spento fino alla riapertura.
function fbWhenSignedIn(fn) {
    let done = false;
    const go = () => { if(done) return; done = true; fn(); };
    const t = setInterval(() => {
        if(typeof fbReady === 'undefined' || !fbReady || SERVER_MODE || typeof fbAuth === 'undefined' || !fbAuth) return;
        clearInterval(t);
        if(fbAuth.currentUser) return go();
        let off = null;
        off = fbAuth.onAuthStateChanged(u => { if(u) { if(off) off(); go(); } });
    }, 1500);
    setTimeout(() => clearInterval(t), 120000);
}
// un ascolto che si interrompe per errore viene riattaccato (max 3 volte); l'errore si registra solo se non riparte
function fbListenFailed(f, label, err) {
    if(f.unsub) { try { f.unsub(); } catch(e) {} f.unsub = null; }
    f.on = false; f.tries = (f.tries || 0) + 1;
    if(f.tries <= 3) { console.warn('Ascolto ' + label + ' interrotto, riprovo:', err && err.code); setTimeout(() => fbWhenSignedIn(f), 5000 * f.tries); }
    else console.error('Errore ascolto ' + label + ':', err);
}
function listenChat() {
    if(!fbReady || SERVER_MODE || listenChat.on) return; listenChat.on = true;
    listenChat.unsub = cfgRef('chat').onSnapshot(doc => {
        listenChat.tries = 0;
        const d = doc.exists ? (doc.data() || {}) : {};
        const conv = {}, msg = {};
        Object.keys(d.conv || {}).forEach(k => { const c = d.conv[k]; if(c && Array.isArray(c.members) && c.members.length) conv[k] = c; });
        Object.keys(d.msg || {}).forEach(k => { const m = d.msg[k]; if(m && m.c && m.a && typeof m.t === 'string') msg[k] = m; });
        const before = chatSeen; chatData = { conv, msg }; chatReady = true;
        chatSeen = new Set(Object.keys(msg));
        if(before) chatAnnounce(Object.keys(msg).filter(k => !before.has(k)));
        chatAfterChange();
    }, err => fbListenFailed(listenChat, 'chat', err));
}
// un messaggio nuovo per me, mentre l'app è aperta: avviso in basso e vibrazione
function chatAnnounce(ids) {
    const mine = chatMyConvs().map(c => c.id);
    const fresh = ids.map(k => Object.assign({ id: k }, chatData.msg[k])).filter(m => mine.includes(m.c) && !chatIsMe(m.a) && !(chatView === 'conv' && chatOpenId === m.c && chatIsOpen()));
    if(!fresh.length) return;
    const m = fresh[fresh.length - 1], c = chatData.conv[m.c];
    try { if(navigator.vibrate && !(prefs && prefs.haptics === false)) navigator.vibrate([20, 60, 20]); } catch(e) {}
    ccToast('💬 ' + chatName(m.a) + (chatIsGroup(c) ? ' (' + chatTitle(Object.assign({ id: m.c }, c)) + ')' : '') + ': ' + m.t.slice(0, 80));
}
function chatWrite(patch) {
    if(!fbReady) { ccToast('Senza connessione: messaggio non inviato.', true); return false; }
    try { cfgRef('chat').set(patch, { merge: true }).catch(e => { console.error(e); ccToast('Chat non salvata: ' + (e.code || e.message), true); }); return true; }
    catch(e) { console.error(e); ccToast('Chat non salvata: ' + e.message, true); return false; }
}
// pulizia: via i messaggi troppo vecchi o in eccesso, e le chat rimaste senza nessuno
function chatPrunePatch() {
    const del = firebase.firestore.FieldValue.delete(), out = {};
    const lim = new Date(Date.now() - CHAT_MAX_DAYS * 864e5).toISOString();
    const all = Object.keys(chatData.msg).map(id => ({ id, at: String(chatData.msg[id].at || '') })).sort((a, b) => a.at.localeCompare(b.at));
    const extra = Math.max(0, all.length - CHAT_MAX_MSG);
    all.forEach((m, i) => { if(i < extra || m.at < lim) out[m.id] = del; });
    return Object.keys(out).length ? { msg: out } : null;
}
function chatNewId(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

// ── Finestra ─────────────────────────────────────────────────────────────
function chatEnsureModal() {
    let m = document.getElementById('chat-modal'); if(m) return m;
    m = document.createElement('div'); m.id = 'chat-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Chat e note');
    m.onclick = e => { if(e.target === m) closeChat(); };
    m.innerHTML = `<div class="ch-box" onclick="event.stopPropagation()"><div id="ch-body"></div></div>`;
    document.body.appendChild(m);
    try {
        BACK_BUTTON_CLOSERS['chat-modal'] = () => { if(chatView !== 'list') { chatBack(); setTimeout(syncModalHistoryState, 0); } else closeChat(); };
        new MutationObserver(syncModalHistoryState).observe(m, { attributes: true, attributeFilter: ['class'] });
    } catch(e) {}
    return m;
}
function chatIsOpen() { const m = document.getElementById('chat-modal'); return !!m && m.classList.contains('open'); }
function openChat(cid) {
    try { closeMenu(); } catch(e) {}
    vibrate(); listenChat();
    const m = chatEnsureModal();
    chatView = cid ? 'conv' : 'list'; chatOpenId = cid || null; chatMenu = false; chatSelMsg = null;
    chatRender();
    m.style.display = 'flex'; setTimeout(() => m.classList.add('open'), 10);
    try { setCurrentView('Chat'); } catch(e) {}
    if(cid) chatScrollEnd(true);
}
function closeChat() {
    const m = document.getElementById('chat-modal'); if(!m) return;
    m.classList.remove('open'); setTimeout(() => { if(!m.classList.contains('open')) m.style.display = 'none'; }, 250);
    chatView = 'list'; chatOpenId = null;
}
function chatBack() { if(chatView === 'notes') { closeChat(); return; } if(chatView === 'conv' && chatMenu) { chatMenu = false; } else if(chatView === 'add') { chatView = 'conv'; } else { chatView = 'list'; chatOpenId = null; } chatSelMsg = null; chatRender(); }
function chatAfterChange() {
    chatBadges();
    if(!chatIsOpen()) return;
    if(chatView === 'conv') {
        const ta = document.getElementById('ch-text'), keep = ta ? ta.value : '', focus = document.activeElement === ta;
        if(chatOpenId && !chatData.conv[chatOpenId] && chatOpenId !== chatSelfId()) { chatView = 'list'; chatOpenId = null; }
        chatRender();
        const tb = document.getElementById('ch-text'); if(tb) { tb.value = keep; chatGrow(tb); if(focus) tb.focus(); }
        chatScrollEnd();
    } else if(chatView === 'list') chatRender();
}
function chatScrollEnd(force) { setTimeout(() => { const l = document.getElementById('ch-thread'); if(l && (force || l.scrollHeight - l.scrollTop - l.clientHeight < 260)) l.scrollTop = l.scrollHeight; }, 30); }
function chatGrow(t) { t.style.height = 'auto'; t.style.height = Math.min(120, t.scrollHeight) + 'px'; }
// 07/12/2026 (Mat): Centrale 118 e Guardiola possono usare le note (leggere, scrivere, commentare) con il
// nome dell'accesso; le chat restano private e da lì non si vedono.
function chatNotesShared() { try { const a = typeof acctMine === 'function' && ACCT_ENABLED && !SERVER_MODE ? acctMine() : null; return !!(a && a.team === 'all' && /^(CENTRALE 118( [12])?|GUARDIOLA)$/.test(a.name)); } catch(e) { return false; } }
function chatRender() {
    const b = document.getElementById('ch-body'); if(!b) return;
    if(!chatMyKeys().length && !(chatView === 'notes' && chatNotesShared())) {
        if(typeof meIsCentraleAcct === 'function' && meIsCentraleAcct()) { b.innerHTML = chatHead('Chat e note', '', false) + `<div class="ch-empty"><span class="material-icons-round">lock</span><b>Chat private</b>Da un accesso condiviso (Centrale, Guardiola, Pronto Soccorso) le chat non si vedono, neanche scegliendo l’operatore in La mia pagina. Usa l’app con il tuo nome.${chatNotesShared() ? '<button class="ch-btn" onclick="chatOpenNotes()">Apri le note</button>' : ''}</div>`; return; }   // 05/12 (Mat)
        b.innerHTML = chatHead('Chat e note', '', false) + `<div class="ch-empty"><span class="material-icons-round">person_search</span><b>Chi sei?</b>Scegli il tuo nome per scrivere ai colleghi.<button class="ch-btn" onclick="closeChat();setTimeout(requestChangeIdentityDirect,300)">Scegli</button></div>`;
        return;
    }
    b.innerHTML = chatView === 'notes' ? chatNotesHtml() : chatView === 'conv' ? chatConvHtml() : chatView === 'new' || chatView === 'add' ? chatPickHtml() : chatListHtml();
    if(chatView === 'conv') { chatMarkRead(chatOpenId); }
    if(chatView === 'new' || chatView === 'add') { const s = document.getElementById('ch-search'); if(s && !('ontouchstart' in window)) s.focus(); }
}
function chatHead(title, sub, back, extra, icon) {
    return `<div class="ch-head">${back ? `<button class="ch-ib" onclick="chatBack()" aria-label="Indietro"><span class="material-icons-round">arrow_back</span></button>` : `<span class="ch-hic ${icon === 'sticky_note_2' ? 'dn' : ''}"><span class="material-icons-round">${icon || 'forum'}</span></span>`}
        <div class="ch-ht"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>${extra || ''}
        <button class="ch-ib" onclick="closeChat()" aria-label="Chiudi"><span class="material-icons-round">close</span></button></div>`;
}
function chatWhen(iso) { try { return meWhen(iso); } catch(e) { return ''; } }
// 29/11/2026 (critica): le persone con le iniziali colorate, come nella schermata di accesso
function chatMono(key, sm) {
    const n = String(chatName(key) || key || '?').toUpperCase(); let h = 0; for(const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const hues = [214, 199, 168, 262, 330, 24, 4, 142, 228, 286];
    return `<span class="ch-av ch-ini${sm ? ' sm' : ''}" style="background:hsl(${hues[h % hues.length]} 62% 42%)">${esc(n.substring(0, 2))}</span>`;
}
function chatAvatar(c) {
    if(c && !chatIsSelf(c) && !chatIsGroup(c)) { const o = c.members.find(m => !chatIsMe(m)); if(o && o !== 'COORD') return chatMono(o); }
    const ic = chatIsSelf(c) ? 'edit_note' : chatIsGroup(c) ? 'groups' : c.members.includes('COORD') && !chatIsMe('COORD') ? 'support_agent' : 'person';
    return `<span class="ch-av ${chatIsSelf(c) ? 'self' : chatIsGroup(c) ? 'grp' : ''}"><span class="material-icons-round">${ic}</span></span>`;
}
function chatListHtml() {
    const selfId = chatSelfId();
    const convs = chatMyConvs().filter(c => c.id !== selfId).map(c => { const ms = chatMsgs(c.id); return { c, last: ms[ms.length - 1], n: chatUnread(c.id) }; })
        .sort((a, b) => String((b.last && b.last.at) || b.c.at).localeCompare(String((a.last && a.last.at) || a.c.at)));
    const self = selfId && chatData.conv[selfId] ? Object.assign({ id: selfId }, chatData.conv[selfId]) : { id: selfId, members: [chatMyDriverKey() || 'COORD'] };
    const selfLast = chatMsgs(selfId).pop(), nn = chatNotesUnread();
    const row = (c, last, n) => `<div class="ch-row" onclick="chatOpen('${esc(c.id)}')">${chatAvatar(c)}
        <div class="ch-rc"><div class="ch-r1"><b>${esc(chatTitle(c))}</b><small class="${n ? 'new' : ''}">${esc(chatWhen(last ? last.at : c.at))}</small></div>
        <div class="ch-r2"><span>${last ? (chatIsMe(last.a) ? '<span class="material-icons-round ch-tick">done_all</span>' : chatIsGroup(c) ? esc(chatName(last.a).split(' ')[0]) + ': ' : '') + esc(last.t) : '<i>nessun messaggio</i>'}</span>${n ? `<em>${n}</em>` : ''}</div></div></div>`;
    return chatHead('Chat', 'Con un collega o con un gruppo, come su WhatsApp', false) + `<div class="ch-scroll">
        ${convs.length ? `<div class="ch-sec">Conversazioni</div>` + convs.map(x => row(x.c, x.last, x.n)).join('') : `<div class="ch-empty small"><span class="material-icons-round">chat_bubble_outline</span>Ancora nessuna conversazione.<small>Tocca “Nuova chat”: scegli una persona, oppure più persone e dai un nome al gruppo.</small></div>`}
        ${chatReady ? '' : '<div class="ch-load">Collegamento…</div>'}
    </div>
    <button class="ch-fab" onclick="chatNew()"><span class="material-icons-round">add_comment</span>Nuova chat</button>`;
}
function chatOpen(cid) { if(!cid) return; chatOpenId = cid; chatView = 'conv'; chatMenu = false; chatSelMsg = null; chatRender(); chatScrollEnd(true); }
function chatOpenNotes() { meConv = null; chatView = 'notes'; chatMenu = false; chatSelMsg = null; chatRender(); }
// ═══ NOTE (04/12/2026, richiesta di Mat) ═══════════════════════════════════
// Separate dalle chat: una nota è un promemoria per un giorno ("il 12 ricordarsi di…"), per sé al
// coordinatore, per un collega o per tutti, e sotto ognuna si scrivono i commenti.
// Si aprono dal tasto Chat/Note (metà in basso a destra) o toccando un giorno del calendario.
function openNotes() {
    try { closeMenu(); } catch(e) {}
    vibrate(); listenChat();
    const m = chatEnsureModal();
    meConv = null; chatView = 'notes'; chatOpenId = null; chatMenu = false; chatSelMsg = null;
    chatRender();
    m.style.display = 'flex'; setTimeout(() => m.classList.add('open'), 10);
    try { setCurrentView('Note'); } catch(e) {}
}
function noteUnreadOf(n) { try { return noteUnreadReplies(n) + (!noteMine(n) && n.status === 'nuova' && noteTo(n) !== 'ALL' ? 1 : 0); } catch(e) { return 0; } }
function chatNotesUnread() { try { return noteList().reduce((a, n) => a + noteUnreadOf(n), 0); } catch(e) { return 0; } }
function noteNewFromNotes() {
    const asC = !chatMyDriverKey() && noteIsCoord();
    noteOpenEditor(ymd(new Date()), null, asC);
}
function chatNoteCard(n, t) {
    const dt = n.date ? repDateObj(n.date) : null, mine = noteMine(n), u = noteUnreadOf(n), k = noteReplies(n).length;
    const who = mine ? (noteTo(n) === 'COORD' ? 'Tu → coordinatore' : noteTo(n) === 'ALL' ? 'Tu → tutti' : 'Tu → ' + noteToName(n)) : noteName(n) + (noteTo(n) === 'ALL' ? ' → tutti' : noteTo(n) === 'COORD' ? ' → coordinatore' : ' → te');
    const txt = n.text || (NOTE_PREFS[n.pref] ? 'Preferirei ' + NOTE_PREFS[n.pref].label.toLowerCase() : '');
    return `<div class="dn-card ${u ? 'new' : ''} ${n.date && n.date < t ? 'past' : ''} ${n.date === t ? 'today' : ''}" onclick="noteOpenChat('${esc(n.id)}')">
        <span class="dn-dd">${dt ? `<i>${esc(dt.toLocaleDateString('it-IT', { weekday: 'short' }))}</i><b>${dt.getDate()}</b><small>${esc(dt.toLocaleDateString('it-IT', { month: 'short' }))}</small>` : '<span class="material-icons-round">event_busy</span><small>senza giorno</small>'}</span>
        <div class="dn-c"><div class="dn-r1"><b>${esc(who)}</b>${notePrefChip(n)}</div>
            <div class="dn-tx">${esc(txt)}</div>
            <div class="dn-r3"><span class="material-icons-round">mode_comment</span>${k ? k + (k === 1 ? ' commento' : ' commenti') : 'Commenta'}${u ? `<em>${u}</em>` : ''}${mine ? `<button class="dn-ed" onclick="event.stopPropagation();noteOpenEditor('${esc(n.date || '')}','${esc(n.id)}')" aria-label="Modifica"><span class="material-icons-round">edit</span></button>` : ''}</div></div></div>`;
}
function chatNotesHtml() {
    const t = ymd(new Date()), all = noteList().filter(n => noteVisible(n));
    const up = all.filter(n => n.date && n.date >= t).sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt).localeCompare(String(b.createdAt)));
    const none = all.filter(n => !n.date).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const past = all.filter(n => n.date && n.date < t && n.date >= repDateAdd(t, -60)).sort((a, b) => b.date.localeCompare(a.date));
    const sec = (ic, l, list) => list.length ? `<div class="ch-sec dn-sec"><span class="material-icons-round">${ic}</span>${l}</div>` + list.map(n => chatNoteCard(n, t)).join('') : '';
    const body = up.length || none.length || past.length
        ? sec('event_upcoming', 'Prossimi giorni', up) + sec('push_pin', 'Senza giorno', none) + sec('history', 'Giorni passati', past)
        : `<div class="ch-empty"><span class="material-icons-round">sticky_note_2</span><b>Nessuna nota</b>Una nota è un promemoria per un giorno: “il 12 ricordarsi di…”. Sotto ognuna tutti quelli che la vedono possono commentare.<small>Tocca “Nuova nota”, oppure tocca un giorno nel calendario.</small></div>`;
    return chatHead('Note', 'Promemoria sui giorni, con i commenti', false, '', 'sticky_note_2') + `<div class="ch-scroll dn-list">${body}${opNotesVer ? '' : '<div class="ch-load">Carico le note…</div>'}</div>
    <button class="ch-fab dn-fab" onclick="noteNewFromNotes()"><span class="material-icons-round">note_add</span>Nuova nota</button>`;
}
const chatMeRefreshOrig = meRefreshTabs;
meRefreshTabs = function() { if(chatView === 'notes' && chatIsOpen()) { chatRender(); return; } chatMeRefreshOrig(); };

function chatConvHtml() {
    const cid = chatOpenId, selfId = chatSelfId();
    let c = chatData.conv[cid] ? Object.assign({ id: cid }, chatData.conv[cid]) : (cid === selfId ? { id: cid, members: [chatMyDriverKey() || 'COORD'] } : null);
    if(!c) { chatView = 'list'; return chatListHtml(); }
    const grp = chatIsGroup(c), self = chatIsSelf(c);
    const sub = self ? 'Le vedi solo tu' : grp ? c.members.map(m => chatIsMe(m) ? 'tu' : chatName(m)).join(', ') : 'Conversazione privata';
    const extra = !self ? `<button class="ch-ib" onclick="chatToggleMenu()" aria-label="Altro"><span class="material-icons-round">more_vert</span></button>` : '';
    let prevDay = '';
    const rows = chatMsgs(cid).map(m => {
        const dk = m.at ? new Date(m.at).toDateString() : ''; let sep = '';
        if(dk && dk !== prevDay) { prevDay = dk; sep = `<div class="ch-day">${esc(new Date(m.at).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }))}</div>`; }
        const me = chatIsMe(m.a), sel = chatSelMsg === m.id;
        return sep + `<div class="ch-msg ${me ? 'out' : 'in'} ${sel ? 'sel' : ''}" ${me ? `onclick="chatSel('${m.id}')"` : ''}>${!me && grp ? `<b>${esc(chatName(m.a))}</b>` : ''}<div class="ch-t">${esc(m.t)}</div>
            <small>${esc(m.at ? new Date(m.at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '')}${me && !self ? ' <span class="material-icons-round">done_all</span>' : ''}</small>
            ${sel ? `<button class="ch-del" onclick="event.stopPropagation();chatDelMsg('${m.id}')"><span class="material-icons-round">delete</span>Elimina</button>` : ''}</div>`;
    }).join('');
    const menu = chatMenu ? `<div class="ch-menu">
        <div class="ch-sec">Chi c'è</div>${c.members.map(m => `<div class="ch-mem"><span class="material-icons-round">${m === 'COORD' ? 'support_agent' : 'person'}</span>${esc(chatIsMe(m) ? chatName(m) + ' (tu)' : chatName(m))}</div>`).join('')}
        <div class="ch-acts">
            <button class="ch-btn soft" onclick="chatAddPeople()"><span class="material-icons-round">person_add</span>Aggiungi persone</button>
            ${grp ? `<button class="ch-btn soft" onclick="chatRename()"><span class="material-icons-round">edit</span>Nome del gruppo</button>
            <button class="ch-btn danger" onclick="chatLeave()"><span class="material-icons-round">logout</span>Esci dal gruppo</button>` : ''}
        </div></div>` : '';
    return chatHead(chatTitle(c), sub, true, extra) + menu + `<div class="ch-thread" id="ch-thread">${rows || `<div class="ch-empty small"><span class="material-icons-round">waving_hand</span>${self ? 'Scrivi qui i tuoi appunti.' : 'Scrivi il primo messaggio.'}</div>`}</div>
        <div class="ch-foot"><textarea id="ch-text" rows="1" maxlength="${CHAT_MAX_LEN}" placeholder="Scrivi un messaggio" oninput="chatGrow(this)" onkeydown="if(event.key==='Enter'&&!event.shiftKey&&!('ontouchstart' in window)){event.preventDefault();chatSend()}"></textarea>
        <button class="ch-send" onclick="chatSend()" aria-label="Invia"><span class="material-icons-round">send</span></button></div>`;
}
function chatToggleMenu() { chatMenu = !chatMenu; chatRender(); }
function chatSel(id) { chatSelMsg = chatSelMsg === id ? null : id; chatRender(); }
function chatSend() {
    const t = document.getElementById('ch-text'); if(!t) return;
    const text = (t.value || '').trim().slice(0, CHAT_MAX_LEN); if(!text) { t.focus(); return; }
    const cid = chatOpenId, now = new Date().toISOString();
    let c = chatData.conv[cid];
    const patch = chatPrunePatch() || {};
    if(!c && cid === chatSelfId()) { c = { name: '', members: [chatMyDriverKey() || 'COORD'], by: chatMyDriverKey() || 'COORD', at: now }; patch.conv = { [cid]: c }; }
    if(!c) return;
    const a = chatAs(c); if(!a) return;
    const mid = chatNewId('m');
    patch.msg = Object.assign(patch.msg || {}, { [mid]: { c: cid, a, t: text, at: now } });
    patch.conv = Object.assign(patch.conv || {}, { [cid]: Object.assign({}, patch.conv && patch.conv[cid], { last: now }) });
    // subito sul telefono, poi Firebase rimanda lo stesso stato a tutti
    chatData.msg[mid] = patch.msg[mid]; if(!chatData.conv[cid]) chatData.conv[cid] = c;
    if(chatSeen) chatSeen.add(mid);
    if(!chatWrite(patch)) { delete chatData.msg[mid]; return; }
    t.value = ''; chatGrow(t); chatSelMsg = null; chatRender(); chatScrollEnd(true);
    const tb = document.getElementById('ch-text'); if(tb) tb.focus();
}
function chatDelMsg(id) {
    const m = chatData.msg[id]; if(!m || !chatIsMe(m.a)) return;
    delete chatData.msg[id]; chatSelMsg = null; chatRender();
    chatWrite({ msg: { [id]: firebase.firestore.FieldValue.delete() } });
}
// ── Nuova chat / aggiungi persone ───────────────────────────────────────
function chatNew() { chatPick = {}; chatView = 'new'; chatRender(); }
function chatAddPeople() { chatPick = {}; chatMenu = false; chatView = 'add'; chatRender(); }
function chatPeople() {
    const seen = new Set(), out = [];
    (drivers || []).forEach(d => { const k = String(d.originalName || d.name || '').toUpperCase(); if(!k || d.hidden || seen.has(k) || k === 'OSPITE' || k === 'TEST' || k === 'TESTER' || (typeof TEST_OP !== 'undefined' && k === String(TEST_OP).toUpperCase())) return; seen.add(k); out.push({ k, n: d.name || k }); });
    out.sort((a, b) => a.n.localeCompare(b.n, 'it'));
    out.unshift({ k: 'COORD', n: 'Coordinatore' });
    return out;
}
function chatPickHtml() {
    const add = chatView === 'add', c = add ? chatData.conv[chatOpenId] : null;
    const skip = new Set(add && c ? c.members : chatMyKeys().slice(0, 1));
    const list = chatPeople().filter(p => !skip.has(p.k));
    const sel = Object.keys(chatPick).filter(k => k !== '_name' && chatPick[k]);
    const grp = add || sel.length > 1;
    return chatHead(add ? 'Aggiungi persone' : 'Nuova chat', add ? 'Scegli chi aggiungere' : 'Una persona, o più di una per un gruppo', true) + `
        <div class="ch-pickbar"><span class="material-icons-round">search</span><input id="ch-search" type="search" placeholder="Cerca un nome" oninput="chatFilter(this.value)" autocomplete="off"></div>
        <div class="ch-scroll" id="ch-pick">${list.map(p => `<label class="ch-pick" data-n="${esc(p.n.toLowerCase())}"><input type="checkbox" ${chatPick[p.k] ? 'checked' : ''} onchange="chatPickSet('${esc(p.k)}',this.checked)">${p.k === 'COORD' ? '<span class="ch-av sm coord"><span class="material-icons-round">support_agent</span></span>' : chatMono(p.k, true)}<span>${esc(p.n)}</span></label>`).join('')}</div>
        <div class="ch-pickfoot">${!add && grp ? `<input id="ch-gname" maxlength="40" placeholder="Nome del gruppo (facoltativo)" value="${esc(chatPick._name || '')}" oninput="chatPick._name=this.value">` : ''}
        <button class="ch-btn" ${sel.length ? '' : 'disabled'} onclick="chatPickGo()"><span class="material-icons-round">${add ? 'person_add' : grp ? 'group_add' : 'chat'}</span>${add ? 'Aggiungi' + (sel.length ? ' (' + sel.length + ')' : '') : grp ? 'Crea il gruppo (' + (sel.length + 1) + ')' : 'Inizia la chat'}</button></div>`;
}
function chatFilter(q) { q = String(q || '').toLowerCase().trim(); document.querySelectorAll('#ch-pick .ch-pick').forEach(l => { l.style.display = !q || l.dataset.n.includes(q) ? '' : 'none'; }); }
function chatPickSet(k, on) {
    if(on) chatPick[k] = true; else delete chatPick[k];
    const sc = document.getElementById('ch-pick'), top = sc ? sc.scrollTop : 0, q = (document.getElementById('ch-search') || {}).value || '';
    chatRender();
    const s2 = document.getElementById('ch-search'); if(s2) { s2.value = q; chatFilter(q); }
    const sc2 = document.getElementById('ch-pick'); if(sc2) sc2.scrollTop = top;
}
function chatPickGo() {
    const sel = Object.keys(chatPick).filter(k => k !== '_name' && chatPick[k]); if(!sel.length) return;
    const now = new Date().toISOString();
    if(chatView === 'add') {
        const c = chatData.conv[chatOpenId]; if(!c) return;
        const members = Array.from(new Set(c.members.concat(sel)));
        // una chat a due a cui si aggiunge qualcuno diventa un gruppo nuovo (la chat privata resta com'è)
        if(!chatIsGroup(c)) {
            const id = chatNewId('g_'), g = { name: '', members, by: chatAs(c), at: now, group: true };
            chatData.conv[id] = g; chatWrite({ conv: { [id]: g } }); chatOpen(id); return;
        }
        chatData.conv[chatOpenId] = Object.assign({}, c, { members });
        chatWrite({ conv: { [chatOpenId]: { members } } }); chatView = 'conv'; chatRender(); return;
    }
    const me = chatMyKeys()[0];
    if(sel.length === 1) {
        const pair = [me, sel[0]].sort(), id = 'd_' + chatSlug(pair[0]) + '__' + chatSlug(pair[1]);
        if(!chatData.conv[id]) { const c = { name: '', members: pair, by: me, at: now }; chatData.conv[id] = c; chatWrite({ conv: { [id]: c } }); }
        chatOpen(id); return;
    }
    const id = chatNewId('g_'), g = { name: String(chatPick._name || '').trim().slice(0, 40), members: [me].concat(sel), by: me, at: now, group: true };
    chatData.conv[id] = g; chatWrite({ conv: { [id]: g } }); chatOpen(id);
}
function chatRename() {
    const c = chatData.conv[chatOpenId]; if(!c) return;
    const box = document.querySelector('.ch-menu .ch-acts'); if(!box) return;
    box.innerHTML = `<input id="ch-rn" maxlength="40" placeholder="Nome del gruppo" value="${esc(c.name || '')}"><button class="ch-btn" onclick="chatRenameGo()"><span class="material-icons-round">check</span>Salva</button>`;
    const i = document.getElementById('ch-rn'); if(i) i.focus();
}
function chatRenameGo() {
    const i = document.getElementById('ch-rn'), c = chatData.conv[chatOpenId]; if(!i || !c) return;
    const name = i.value.trim().slice(0, 40);
    chatData.conv[chatOpenId] = Object.assign({}, c, { name }); chatWrite({ conv: { [chatOpenId]: { name } } });
    chatMenu = false; chatRender();
}
function chatLeave() {
    const c = chatData.conv[chatOpenId]; if(!c) return;
    const box = document.querySelector('.ch-menu .ch-acts'); if(!box) return;
    if(!box.dataset.sure) { box.dataset.sure = '1'; box.innerHTML = `<span class="ch-sure">Vuoi davvero uscire dal gruppo?</span><button class="ch-btn danger" onclick="chatLeave()">Sì, esci</button><button class="ch-btn soft" onclick="chatToggleMenu()">No</button>`; return; }
    const mine = chatMyKeys(), members = c.members.filter(m => !mine.includes(m)), id = chatOpenId;
    if(members.length) { chatData.conv[id] = Object.assign({}, c, { members }); chatWrite({ conv: { [id]: { members } } }); }
    else {   // ultimo a uscire: via il gruppo e i suoi messaggi
        const del = firebase.firestore.FieldValue.delete(), msg = {};
        chatMsgs(id).forEach(m => { msg[m.id] = del; delete chatData.msg[m.id]; });
        delete chatData.conv[id]; chatWrite({ conv: { [id]: del }, msg });
    }
    chatView = 'list'; chatOpenId = null; chatMenu = false; chatRender();
}

// ── Tasti: barra in basso (telefono), barra in alto (computer), menu ────
function chatBadges() {
    const n = chatUnreadTotal();
    document.querySelectorAll('.ch-badge').forEach(b => { b.textContent = n > 99 ? '99+' : n; b.classList.toggle('visible', n > 0); });
    const k = chatNotesUnread();
    document.querySelectorAll('.nt-badge').forEach(b => { b.textContent = k > 99 ? '99+' : k; b.classList.toggle('visible', k > 0); });
}
(function chatInstall() {
    // 04/12/2026 (Mat): Chat · Note per primo; Mostra oggi (pallino) e Menu a destra
    const bme = document.getElementById('bnav');
    if(bme && !document.querySelector('#bnav button[data-k="chat"]')) {
        const b = document.createElement('button'); b.dataset.k = 'chat'; b.className = 'bn-chat'; b.setAttribute('aria-label', 'Chat e note');
        b.setAttribute('onclick', 'event.stopPropagation();openChatNotePick()');
        b.innerHTML = '<span class="bn-cn"><span class="material-icons-round">forum</span><span class="material-icons-round">sticky_note_2</span></span>Chat · Note<i class="ch-badge"></i><i class="nt-badge"></i>';
        bme.insertAdjacentElement('afterbegin', b);
    }
    const hme = Array.from(document.querySelectorAll('.app-actions .hdr-btn')).find(x => /scrollToToday/.test(x.getAttribute('onclick') || ''));
    if(hme && !document.getElementById('hdr-chat')) {
        const b = document.createElement('button'); b.id = 'hdr-chat'; b.className = 'hdr-btn hdr-chat'; b.title = 'Chat e note';
        b.setAttribute('onclick', 'event.stopPropagation();openChat()');
        b.innerHTML = '<span class="material-icons-round">forum</span><span class="hdr-lbl">Chat</span><i class="ch-badge"></i>';
        hme.insertAdjacentElement('afterend', b);
        const n = document.createElement('button'); n.id = 'hdr-notes'; n.className = 'hdr-btn hdr-chat hdr-notes'; n.title = 'Note sui giorni';
        n.setAttribute('onclick', 'event.stopPropagation();openNotes()');
        n.innerHTML = '<span class="material-icons-round">sticky_note_2</span><span class="hdr-lbl">Note</span><i class="nt-badge"></i>';
        b.insertAdjacentElement('afterend', n);
    }
    // in ascolto appena Firebase è pronto (una sola lettura del documento, poi solo le novità)
    fbWhenSignedIn(listenChat);
})();
// 04/12/2026 (Mat): il tasto Chat · Note apre due riquadri grandi, Chat a sinistra e Note a destra
function openChatNotePick() {
    vibrate();
    let m = document.getElementById('cn-pick');
    if(!m) {
        m = document.createElement('div'); m.id = 'cn-pick'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Chat o note');
        m.onclick = e => { if(e.target === m) closeChatNotePick(); };
        document.body.appendChild(m);
        try { BACK_BUTTON_CLOSERS['cn-pick'] = () => closeChatNotePick(); new MutationObserver(syncModalHistoryState).observe(m, { attributes: true, attributeFilter: ['class'] }); } catch(e) {}
    }
    const c = chatUnreadTotal(), k = chatNotesUnread();
    m.innerHTML = `<div class="cn-box" onclick="event.stopPropagation()">
        <button class="cn-tile chat" onclick="closeChatNotePick();openChat()"><span class="material-icons-round">forum</span><b>Chat</b><small>Con un collega o un gruppo</small>${c ? `<em>${c > 99 ? '99+' : c}</em>` : ''}</button>
        <button class="cn-tile note" onclick="closeChatNotePick();openNotes()"><span class="material-icons-round">sticky_note_2</span><b>Note</b><small>Promemoria sui giorni</small>${k ? `<em>${k > 99 ? '99+' : k}</em>` : ''}</button>
    </div>`;
    m.style.display = 'flex'; setTimeout(() => m.classList.add('open'), 10);
}
function closeChatNotePick() { const m = document.getElementById('cn-pick'); if(!m) return; m.classList.remove('open'); setTimeout(() => { if(!m.classList.contains('open')) m.style.display = 'none'; }, 200); }
