// ═══ AVVISI · storico tipo posta (03/12/2026, Mat) ═══════════════════════════════════
// Rifà la zona Avvisi come una casella di posta: ricerca, cartelle (Posta, Da leggere,
// Speciali, Richieste, Turni, Reperibilità, Archivio), righe compatte con anteprima,
// dettaglio a tutta pagina, stella, scorrimento per archiviare e selezione multipla.
// I dati restano quelli di sempre (notifHistory, salvato sul telefono): qui cambia solo come
// si vedono e si gestiscono. Stesso file per autisti e infermieri.
(function () {
    const AV = { folder: 'inbox', q: '', sel: new Set(), open: null, limit: 60, built: false };
    window.AV_STATE = AV;
    const FOLDERS = [
        { k: 'inbox', ico: 'inbox', lbl: 'Posta' },
        { k: 'unread', ico: 'mark_email_unread', lbl: 'Da leggere' },
        { k: 'star', ico: 'star', lbl: 'Speciali' },
        { k: 'rich', ico: 'assignment', lbl: 'Richieste e note' },
        { k: 'turni', ico: 'calendar_month', lbl: 'Turni' },
        { k: 'rep', ico: 'phone_in_talk', lbl: 'Reperibilità' },
        { k: 'archivio', ico: 'archive', lbl: 'Archivio' }
    ];
    const GROUP_OF = k => (k === 'richiesta' || k === 'ask' || k === 'nota' || k === 'esito_ok' || k === 'esito_no') ? 'rich' : k === 'rep' ? 'rep' : 'turni';
    const SENDER = { rich: 'Richieste', rep: 'Reperibilità', turni: 'Turni' };
    const avFrom = n => { const k = avKind(n); return k === 'nota' ? 'Note' : SENDER[GROUP_OF(k)]; };
    const avId = id => String(id);
    const avFind = id => notifHistory.find(n => avId(n.id) === avId(id));
    const avKind = n => { try { return notifKind(n); } catch (e) { return 'altro'; } };
    const avK = n => (typeof NT_KINDS !== 'undefined' && NT_KINDS[avKind(n)]) || { icon: 'notifications', color: '#64748b', title: 'Avviso' };
    const avTs = n => { try { return getNotifTs(n); } catch (e) { return n.ts || Date.now(); } };
    const avPlain = h => { const d = document.createElement('div'); d.innerHTML = String(h || '').replace(/<br\s*\/?>/gi, ' · '); return (d.textContent || '').replace(/\s+/g, ' ').trim(); };
    const avDetailHtml = n => n.detail !== undefined ? esc(n.detail) : (n.text || '');
    const avSnippet = n => { const t = avPlain(avDetailHtml(n)); const l = (n.items || []).map(i => i.label + ' ' + i.value).join(' · '); return [t, l].filter(Boolean).join(' · '); };
    const avTitle = n => n.title || avK(n).title;
    const avMine = () => (typeof myNotifs === 'function' ? myNotifs() : []);
    const avSave = () => { saveNotifications(); updateBadge(); };

    function avIn(folder, n) {
        if (folder === 'archivio') return !!n.archived;
        if (n.archived) return false;
        if (folder === 'unread') return !n.read;
        if (folder === 'star') return !!n.star;
        if (folder === 'inbox') return true;
        return GROUP_OF(avKind(n)) === folder;
    }
    function avWhen(ts) {
        const d = new Date(ts), now = new Date();
        if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
        if (d.getFullYear() === now.getFullYear()) return d.getDate() + ' ' + d.toLocaleDateString('it-IT', { month: 'short' }).replace('.', '');
        return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: '2-digit' });
    }
    function avGroup(ts) {
        const d = new Date(ts); d.setHours(0, 0, 0, 0);
        const t = new Date(); t.setHours(0, 0, 0, 0);
        const days = Math.round((t - d) / 864e5);
        if (days <= 0) return 'Oggi';
        if (days === 1) return 'Ieri';
        if (days < 7) return 'Questa settimana';
        if (d.getMonth() === t.getMonth() && d.getFullYear() === t.getFullYear()) return 'Questo mese';
        const m = d.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
        return m.charAt(0).toUpperCase() + m.slice(1);
    }

    function avStyle() {
        if (document.getElementById('av-style')) return;
        const s = document.createElement('style'); s.id = 'av-style';
        s.textContent = `
#notif-center-modal .modal-content { display:flex; flex-direction:column; overflow:hidden; padding:0; }
#notif-center-modal .modal-content > .modal-header, #notif-center-modal .modal-content > .nt-tabs { display:none !important; }
#notif-center-modal .modal-content > #notif-list-container.notif-list { display:none; }
.av { position:relative; display:flex; flex-direction:column; flex:1; min-height:0; background:var(--bg-card); font-family:'Plus Jakarta Sans',system-ui,sans-serif; }
.av-top { display:flex; align-items:center; gap:8px; padding:12px 12px 8px; }
.av-search { flex:1; min-width:0; display:flex; align-items:center; gap:6px; height:46px; padding:0 6px 0 14px; border-radius:999px; background:var(--bg); border:1px solid var(--border); }
.av-search .material-icons-round { color:var(--text-sec); font-size:21px; }
.av-search input { flex:1; min-width:0; border:none; outline:none; background:transparent; color:var(--text-main); font:600 15px 'Plus Jakarta Sans',sans-serif; }
.av-search input::placeholder { color:var(--text-sec); font-weight:500; }
.av-ib { width:40px; height:40px; flex:0 0 40px; border:none; border-radius:50%; background:transparent; color:var(--text-sec); display:inline-flex; align-items:center; justify-content:center; cursor:pointer; -webkit-tap-highlight-color:transparent; }
.av-ib:active { background:rgba(100,116,139,.16); }
.av-ib .material-icons-round { font-size:22px; }
.av-ib.on { color:#f59e0b; }
.av-x { width:30px; height:30px; flex-basis:30px; } .av-x .material-icons-round { font-size:18px; }
.av-chips { display:flex; gap:8px; overflow-x:auto; padding:2px 12px 10px; scrollbar-width:none; border-bottom:1px solid var(--border); }
.av-chips::-webkit-scrollbar { display:none; }
.av-chip { flex:0 0 auto; display:inline-flex; align-items:center; gap:6px; height:34px; padding:0 12px; border-radius:10px; border:1px solid var(--border); background:var(--bg-card); color:var(--text-main); font:700 13px 'Plus Jakarta Sans',sans-serif; cursor:pointer; white-space:nowrap; }
.av-chip .material-icons-round { font-size:17px; color:var(--text-sec); }
.av-chip.on { background:rgba(29,78,216,.12); border-color:transparent; color:var(--primary); }
.av-chip.on .material-icons-round { color:var(--primary); }
.av-chip i { font-style:normal; min-width:18px; height:18px; padding:0 5px; border-radius:9px; background:#dc2626; color:#fff; font-size:11px; line-height:18px; text-align:center; }
.av-selbar { display:none; align-items:center; gap:4px; padding:12px 8px 8px; }
.av.selecting .av-selbar { display:flex; } .av.selecting .av-top { display:none; }
.av-selbar b { flex:1; font-size:17px; color:var(--text-main); padding-left:4px; }
.av-list { flex:1; min-height:0; overflow-y:auto; overscroll-behavior:contain; padding-bottom:20px; }
.av-grp { position:sticky; top:0; z-index:2; padding:12px 18px 6px; font-size:12px; font-weight:800; color:var(--text-sec); background:var(--bg-card); letter-spacing:.2px; }
.av-folder-h { padding:12px 18px 2px; font-size:12px; font-weight:800; color:var(--text-sec); text-transform:uppercase; letter-spacing:.5px; }
.av-rw { position:relative; overflow:hidden; }
.av-rw::before, .av-rw::after { content:'archive'; font-family:'Material Icons Round'; position:absolute; top:0; bottom:0; display:flex; align-items:center; font-size:24px; color:#fff; background:#16a34a; width:100%; }
.av-rw::before { left:0; padding-left:22px; } .av-rw::after { right:0; justify-content:flex-end; padding-right:22px; }
.av-rw.restore::before, .av-rw.restore::after { content:'unarchive'; background:#2563eb; }
.av-rw:not(.sw-l)::before { opacity:0; } .av-rw:not(.sw-r)::after { opacity:0; }
.av-row { position:relative; z-index:1; display:flex; gap:12px; align-items:flex-start; padding:11px 14px 11px 12px; background:var(--bg-card); cursor:pointer; -webkit-tap-highlight-color:transparent; touch-action:pan-y; }
.av-row:active { background:var(--bg); }
.av-row.sel { background:rgba(29,78,216,.10); }
.av-ava { width:42px; height:42px; flex:0 0 42px; border-radius:50%; border:none; color:#fff; display:flex; align-items:center; justify-content:center; cursor:pointer; transition:transform .15s; }
.av-ava .material-icons-round { font-size:21px; }
.av-row.sel .av-ava { background:var(--primary) !important; transform:rotateY(180deg); }
.av-row.sel .av-ava .material-icons-round { transform:rotateY(180deg); }
.av-b { flex:1; min-width:0; }
.av-l1 { display:flex; align-items:baseline; gap:8px; }
.av-from { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:15px; font-weight:600; color:var(--text-main); }
.av-when { flex:0 0 auto; font-size:12px; font-weight:600; color:var(--text-sec); }
.av-l2 { display:flex; align-items:center; gap:6px; }
.av-subj { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:14px; color:var(--text-main); font-weight:500; }
.av-snip { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13.5px; color:var(--text-sec); margin-top:1px; padding-right:30px; }
.av-row.unread .av-from, .av-row.unread .av-subj { font-weight:800; }
.av-row.unread .av-when { color:var(--primary); font-weight:800; }
.av-row.av-no { background:linear-gradient(rgba(220,38,38,.10), rgba(220,38,38,.10)), var(--bg-card); box-shadow:inset 4px 0 0 #dc2626; } .av-row.av-no .av-subj { color:#dc2626; }
body.dark-mode .av-row.av-no .av-subj { color:#fca5a5; }
.av-star { position:absolute; right:6px; bottom:4px; }
.av-star.on .material-icons-round { color:#f59e0b; }
.av-dot { width:8px; height:8px; border-radius:50%; background:var(--primary); flex:0 0 8px; align-self:center; }
.av-empty { text-align:center; padding:56px 24px; color:var(--text-sec); }
.av-empty .material-icons-round { font-size:56px; opacity:.35; display:block; margin-bottom:8px; }
.av-empty b { display:block; color:var(--text-main); font-size:16px; margin-bottom:4px; }
.av-more { display:block; margin:14px auto; height:40px; padding:0 18px; border-radius:999px; border:1px solid var(--border); background:var(--bg-card); color:var(--primary); font:800 13px 'Plus Jakarta Sans',sans-serif; cursor:pointer; }
.av-det { position:absolute; inset:0; z-index:5; background:var(--bg-card); display:flex; flex-direction:column; transform:translateX(100%); transition:transform .22s ease; }
.av-det.open { transform:none; }
.av-dh { display:flex; align-items:center; gap:2px; padding:10px 8px; border-bottom:1px solid var(--border); }
.av-dh .sp { flex:1; }
.av-db { flex:1; overflow-y:auto; padding:16px 18px 28px; }
.av-db h2 { margin:0 0 10px; font-size:21px; line-height:1.25; font-weight:800; color:var(--text-main); letter-spacing:-.01em; }
.av-tag { display:inline-flex; align-items:center; gap:4px; height:24px; padding:0 9px; border-radius:6px; background:var(--bg); color:var(--text-sec); font-size:12px; font-weight:700; margin-bottom:14px; }
.av-meta { display:flex; align-items:center; gap:12px; margin-bottom:16px; }
.av-meta b { display:block; font-size:15px; color:var(--text-main); }
.av-meta small { display:block; font-size:12.5px; color:var(--text-sec); margin-top:1px; }
.av-txt { font-size:15px; line-height:1.55; color:var(--text-main); word-wrap:break-word; }
.av-dl { list-style:none; margin:14px 0 0; padding:4px 14px; border-radius:12px; border:1px solid var(--border); }
.av-dl li { display:flex; justify-content:space-between; gap:12px; padding:9px 0; border-bottom:1px solid var(--border); font-size:14px; }
.av-dl li:last-child { border-bottom:none; }
.av-dl li span { color:var(--text-sec); } .av-dl li b { color:var(--text-main); text-align:right; }
.av-acts { display:flex; flex-wrap:wrap; gap:10px; margin-top:22px; }
.av-btn { display:inline-flex; align-items:center; gap:8px; height:44px; padding:0 18px; border-radius:999px; border:1px solid var(--border); background:var(--bg-card); color:var(--text-main); font:800 14px 'Plus Jakarta Sans',sans-serif; cursor:pointer; }
.av-btn.pri { background:var(--primary); border-color:var(--primary); color:#fff; }
.av-btn .material-icons-round { font-size:19px; }
.av-toast { position:absolute; left:12px; right:12px; bottom:14px; z-index:9; display:flex; align-items:center; gap:10px; padding:12px 8px 12px 16px; border-radius:10px; background:#1f2937; color:#fff; font-size:14px; font-weight:600; box-shadow:0 8px 24px rgba(0,0,0,.3); transform:translateY(140%); transition:transform .2s; }
.av-toast.show { transform:none; }
.av-toast span { flex:1; } .av-toast button { border:none; background:none; color:#93c5fd; font:800 14px 'Plus Jakarta Sans',sans-serif; padding:6px 10px; cursor:pointer; }
.av-guest { text-align:center; padding:40px 22px; color:var(--text-sec); }
.av-guest .material-icons-round { font-size:54px; opacity:.4; }
.av-guest b { display:block; color:var(--text-main); font-size:17px; margin:8px 0; }
.av-guest p { font-size:14px; line-height:1.5; margin:0 auto 14px; max-width:360px; }
body.dark-mode .av-chip.on { background:rgba(96,165,250,.18); color:#93c5fd; } body.dark-mode .av-chip.on .material-icons-round { color:#93c5fd; }
body.dark-mode .av-row.sel { background:rgba(96,165,250,.16); }
`;
        document.head.appendChild(s);
    }

    function avBuild() {
        avStyle();
        const mc = document.querySelector('#notif-center-modal .modal-content'); if (!mc) return false;
        if (document.getElementById('av-root')) return true;
        const root = document.createElement('div'); root.className = 'av'; root.id = 'av-root';
        root.innerHTML = `
            <div class="av-top">
                <div class="av-search"><span class="material-icons-round">search</span><input id="av-q" type="search" placeholder="Cerca negli avvisi" autocomplete="off" oninput="avSearch(this.value)"><button class="av-ib av-x" id="av-qx" style="display:none" onclick="avSearch('');document.getElementById('av-q').value=''" title="Cancella"><span class="material-icons-round">close</span></button></div>
                <button class="av-ib" onclick="avAllRead()" title="Segna tutti come letti"><span class="material-icons-round">done_all</span></button>
                <button class="av-ib" onclick="closeNotifCenter()" title="Chiudi"><span class="material-icons-round">close</span></button>
            </div>
            <div class="av-selbar">
                <button class="av-ib" onclick="avSelClear()" title="Annulla"><span class="material-icons-round">arrow_back</span></button>
                <b id="av-seln">0</b>
                <button class="av-ib" id="av-s-arch" onclick="avSelDo('arch')" title="Archivia"><span class="material-icons-round">archive</span></button>
                <button class="av-ib" onclick="avSelDo('read')" title="Segna come letti"><span class="material-icons-round">drafts</span></button>
                <button class="av-ib" onclick="avSelDo('unread')" title="Segna come da leggere"><span class="material-icons-round">mark_email_unread</span></button>
                <button class="av-ib" onclick="avSelDo('star')" title="Speciali"><span class="material-icons-round">star_border</span></button>
                <button class="av-ib" id="av-s-del" onclick="avSelDo('del')" title="Elimina"><span class="material-icons-round">delete</span></button>
            </div>
            <div class="av-chips" id="av-chips"></div>
            <div class="av-list" id="av-list"></div>
            <div class="av-det" id="av-det"></div>
            <div class="av-toast" id="av-toast"><span id="av-toast-t"></span><button id="av-toast-b">ANNULLA</button></div>`;
        mc.appendChild(root);
        avSwipeInit(document.getElementById('av-list'));
        return true;
    }

    // ── elenco ──
    function avItems() {
        const q = AV.q.trim().toLowerCase();
        return avMine().filter(n => avIn(AV.folder, n))
            .filter(n => !q || (avTitle(n) + ' ' + avK(n).title + ' ' + avSnippet(n)).toLowerCase().includes(q))
            .sort((a, b) => avTs(b) - avTs(a));
    }
    function avChips() {
        const box = document.getElementById('av-chips'); if (!box) return;
        const mine = avMine();
        box.innerHTML = FOLDERS.map(f => {
            const n = f.k === 'archivio' || f.k === 'star' ? 0 : mine.filter(x => !x.read && avIn(f.k, x)).length;
            const lbl = f.k === 'rich' && !(typeof notifIsStaff === 'function' && notifIsStaff()) ? 'Le mie richieste' : f.lbl;   // 04/12: il dipendente vede solo le sue
            return `<button class="av-chip ${AV.folder === f.k ? 'on' : ''}" onclick="avFolder('${f.k}')"><span class="material-icons-round">${f.ico}</span>${lbl}${n ? `<i>${n > 99 ? '99+' : n}</i>` : ''}</button>`;
        }).join('');
        const on = box.querySelector('.av-chip.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    function avRowHtml(n) {
        const K = avK(n), id = esc(avId(n.id)), sel = AV.sel.has(avId(n.id));
        const from = avFrom(n);
        return `<div class="av-rw ${n.archived ? 'restore' : ''}" data-id="${id}"><div class="av-row ${n.read ? '' : 'unread'} ${n.alert ? 'av-no' : ''} ${sel ? 'sel' : ''}" data-id="${id}" onclick="avOpen(this.dataset.id)">
            <button class="av-ava" style="background:${K.color}" onclick="event.stopPropagation();avSel(this.closest('.av-row').dataset.id)"><span class="material-icons-round">${sel ? 'check' : K.icon}</span></button>
            <div class="av-b">
                <div class="av-l1"><span class="av-from">${esc(from)}</span><span class="av-when">${avWhen(avTs(n))}</span></div>
                <div class="av-l2"><span class="av-subj">${esc(avTitle(n))}</span>${n.read ? '' : '<span class="av-dot"></span>'}</div>
                <div class="av-snip">${esc(avSnippet(n)) || '&nbsp;'}</div>
            </div>
            <button class="av-ib av-star ${n.star ? 'on' : ''}" onclick="event.stopPropagation();avStar(this.closest('.av-row').dataset.id)" title="Speciale"><span class="material-icons-round">${n.star ? 'star' : 'star_border'}</span></button>
        </div></div>`;
    }
    function avRender() {
        if (!avBuild()) return;
        const root = document.getElementById('av-root'), list = document.getElementById('av-list');
        avChips();
        root.classList.toggle('selecting', AV.sel.size > 0);
        document.getElementById('av-seln').textContent = AV.sel.size;
        document.getElementById('av-s-arch').querySelector('.material-icons-round').textContent = AV.folder === 'archivio' ? 'unarchive' : 'archive';
        document.getElementById('av-s-del').style.display = AV.folder === 'archivio' ? '' : 'none';
        if (typeof prefOwner === 'function' && prefOwner() === 'OSPITE') {
            list.innerHTML = `<div class="av-guest"><span class="material-icons-round">notifications_off</span><b>Come Ospite non ricevi avvisi</b><p>Gli avvisi sono personali: ti dicono quando ti assegnano o cambiano un turno, il giorno prima di una reperibilità e il turno di domani.</p><button class="av-btn pri" onclick="closeNotifCenter();setTimeout(requestChangeIdentityDirect,300)"><span class="material-icons-round">person_search</span>Scegli chi sei</button></div>`;
            return;
        }
        const items = avItems(), F = FOLDERS.find(f => f.k === AV.folder);
        if (!items.length) {
            const e = AV.q ? ['search_off', 'Nessun risultato', 'Prova con un’altra parola.'] : AV.folder === 'unread' ? ['mark_email_read', 'Sei in pari', 'Non hai avvisi da leggere.'] : AV.folder === 'star' ? ['star_border', 'Nessun avviso speciale', 'Tocca la stella di un avviso per ritrovarlo qui.'] : AV.folder === 'archivio' ? ['archive', 'Archivio vuoto', 'Gli avvisi archiviati restano qui.'] : ['inbox', 'Nessun avviso', 'Qui trovi la storia di tutti i tuoi avvisi.'];
            list.innerHTML = `<div class="av-empty"><span class="material-icons-round">${e[0]}</span><b>${e[1]}</b>${e[2]}</div>`;
            return;
        }
        let html = AV.q ? `<div class="av-folder-h">${items.length} risultat${items.length === 1 ? 'o' : 'i'} in ${esc(F.lbl)}</div>` : '', last = '';
        items.slice(0, AV.limit).forEach(n => { const g = avGroup(avTs(n)); if (g !== last) { html += `<div class="av-grp">${g}</div>`; last = g; } html += avRowHtml(n); });
        if (items.length > AV.limit) html += `<button class="av-more" onclick="AV_STATE.limit+=60;avRender()">Mostra altri ${Math.min(60, items.length - AV.limit)} di ${items.length - AV.limit}</button>`;
        const st = list.scrollTop; list.innerHTML = html; list.scrollTop = st;
    }

    // ── dettaglio ──
    function avDetail() {
        const box = document.getElementById('av-det'); if (!box) return;
        const n = AV.open && avFind(AV.open);
        if (!n) { box.classList.remove('open'); return; }
        const K = avK(n), d = new Date(avTs(n)), k = avKind(n), id = esc(avId(n.id));
        const list = (n.items || []).map(it => `<li><span>${esc(it.label)}</span><b>${esc(it.value)}</b></li>`).join('');
        let acts = '';
        if (k === 'ask' && n.reqId && AV_ASKS[n.reqId]) { const q = esc(n.reqId); acts += `<button class="av-btn pri" style="background:#059669;border-color:#059669" onclick="avAskAnswer('${q}',true)"><span class="material-icons-round">check</span>Accetto</button><button class="av-btn" style="color:#dc2626" onclick="avAskAnswer('${q}',false)"><span class="material-icons-round">close</span>Rifiuto</button>`; }
        if (k === 'richiesta' && typeof openRequestFromNotif === 'function') acts += `<button class="av-btn pri" onclick="openRequestFromNotif(${n.reqId ? `'${esc(n.reqId)}'` : 'null'})"><span class="material-icons-round">open_in_new</span>Apri nel portale Richieste</button>`;
        if (k === 'nota' && typeof noteOpenFromNotif === 'function') acts += `<button class="av-btn pri" onclick="noteOpenFromNotif('${esc(n.noteId || '')}')"><span class="material-icons-round">forum</span>Apri le note</button>`;
        if (k === 'rep' && typeof openRepCal === 'function') acts += `<button class="av-btn pri" onclick="closeNotifCenter();setTimeout(openRepCal,320)"><span class="material-icons-round">calendar_month</span>Calendario reperibilità</button>`;
        acts += n.archived ? `<button class="av-btn" onclick="avArch('${id}',false)"><span class="material-icons-round">unarchive</span>Sposta in Posta</button>` : `<button class="av-btn" onclick="avArch('${id}',true)"><span class="material-icons-round">archive</span>Archivia</button>`;
        box.innerHTML = `
            <div class="av-dh">
                <button class="av-ib" onclick="avClose()" title="Indietro"><span class="material-icons-round">arrow_back</span></button><span class="sp"></span>
                <button class="av-ib" onclick="avArch('${id}',${!n.archived})" title="${n.archived ? 'Sposta in Posta' : 'Archivia'}"><span class="material-icons-round">${n.archived ? 'unarchive' : 'archive'}</span></button>
                ${n.archived ? `<button class="av-ib" onclick="avDel('${id}')" title="Elimina"><span class="material-icons-round">delete</span></button>` : ''}
                <button class="av-ib" onclick="avUnread('${id}')" title="Segna come da leggere"><span class="material-icons-round">mark_email_unread</span></button>
                <button class="av-ib ${n.star ? 'on' : ''}" onclick="avStar('${id}')" title="Speciale"><span class="material-icons-round">${n.star ? 'star' : 'star_border'}</span></button>
            </div>
            <div class="av-db">
                <h2>${esc(avTitle(n))}</h2>
                <span class="av-tag"><span class="material-icons-round" style="font-size:15px">${n.archived ? 'archive' : 'inbox'}</span>${n.archived ? 'Archivio' : avFrom(n)}</span>
                <div class="av-meta"><span class="av-ava" style="background:${K.color}"><span class="material-icons-round">${K.icon}</span></span>
                    <div><b>${esc(K.title)}</b><small>${d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</small></div></div>
                <div class="av-txt">${avDetailHtml(n) || '<i>Nessun testo</i>'}</div>
                ${list ? `<ul class="av-dl">${list}</ul>` : ''}
                <div class="av-acts">${acts}</div>
            </div>`;
        requestAnimationFrame(() => box.classList.add('open'));
    }
    window.avOpen = function (id) {
        if (AV.sel.size) { avSel(id); return; }
        const n = avFind(id); if (!n) return;
        vibrate && vibrate();
        if (!n.read) { n.read = true; avSave(); }
        AV.open = avId(id); avDetail(); avRender();
    };
    window.avClose = function () { AV.open = null; const b = document.getElementById('av-det'); if (b) b.classList.remove('open'); avRender(); };

    // ── azioni ──
    let avUndo = null, avToastT = null;
    function avToast(msg, undo) {
        const t = document.getElementById('av-toast'); if (!t) return;
        document.getElementById('av-toast-t').textContent = msg;
        const b = document.getElementById('av-toast-b'); b.style.display = undo ? '' : 'none';
        avUndo = undo || null; b.onclick = () => { if (avUndo) avUndo(); avUndo = null; t.classList.remove('show'); avRender(); };
        t.classList.add('show'); clearTimeout(avToastT); avToastT = setTimeout(() => { t.classList.remove('show'); avUndo = null; }, 4000);
    }
    window.avArch = function (id, on) {
        const n = avFind(id); if (!n) return;
        vibrate && vibrate(); n.archived = !!on; if (on) n.read = true; avSave();
        if (AV.open === avId(id)) { AV.open = null; avDetail(); }
        avRender(); avToast(on ? 'Avviso archiviato' : 'Spostato in Posta', () => { n.archived = !on; avSave(); });
    };
    window.avDel = function (id) {
        const n = avFind(id); if (!n || !confirm('Eliminare per sempre questo avviso?')) return;
        notifHistory = notifHistory.filter(x => x !== n); avSave(); AV.sel.delete(avId(id));
        if (AV.open === avId(id)) { AV.open = null; avDetail(); }
        avRender(); avToast('Avviso eliminato');
    };
    window.avUnread = function (id) { const n = avFind(id); if (!n) return; n.read = false; avSave(); AV.open = null; avDetail(); avRender(); avToast('Segnato come da leggere'); };
    window.avStar = function (id) { const n = avFind(id); if (!n) return; vibrate && vibrate(); n.star = !n.star; saveNotifications(); if (AV.open === avId(id)) avDetail(); avRender(); };
    window.avSel = function (id) { id = avId(id); vibrate && vibrate(); if (AV.sel.has(id)) AV.sel.delete(id); else AV.sel.add(id); avRender(); };
    window.avSelClear = function () { AV.sel.clear(); avRender(); };
    window.avSelDo = function (what) {
        const list = [...AV.sel].map(avFind).filter(Boolean); if (!list.length) return;
        if (what === 'del') { if (!confirm(`Eliminare per sempre ${list.length === 1 ? 'questo avviso' : list.length + ' avvisi'}?`)) return; notifHistory = notifHistory.filter(x => !list.includes(x)); }
        else if (what === 'arch') { const on = AV.folder !== 'archivio'; const prev = list.map(n => [n, n.archived]); list.forEach(n => { n.archived = on; if (on) n.read = true; }); avToast(`${list.length} ${list.length === 1 ? 'avviso' : 'avvisi'} ${on ? 'archiviat' + (list.length === 1 ? 'o' : 'i') : 'spostat' + (list.length === 1 ? 'o' : 'i') + ' in Posta'}`, () => { prev.forEach(([n, a]) => n.archived = a); avSave(); }); }
        else if (what === 'read') list.forEach(n => n.read = true);
        else if (what === 'unread') list.forEach(n => n.read = false);
        else if (what === 'star') { const on = !list.every(n => n.star); list.forEach(n => n.star = on); }
        AV.sel.clear(); avSave(); avRender();
    };
    window.avAllRead = function () {
        const list = avMine().filter(n => !n.read && !n.archived); if (!list.length) { avToast('Nessun avviso da leggere'); return; }
        vibrate && vibrate(); list.forEach(n => n.read = true); avSave(); avRender();
        avToast(`${list.length} ${list.length === 1 ? 'avviso segnato' : 'avvisi segnati'} come lett${list.length === 1 ? 'o' : 'i'}`, () => { list.forEach(n => n.read = false); avSave(); });
    };
    window.avFolder = function (k) { vibrate && vibrate(); AV.folder = k; AV.sel.clear(); AV.limit = 60; const l = document.getElementById('av-list'); if (l) l.scrollTop = 0; avRender(); };
    window.avSearch = function (v) { AV.q = v || ''; AV.limit = 60; const x = document.getElementById('av-qx'); if (x) x.style.display = AV.q ? '' : 'none'; avRender(); };

    // scorrimento a destra o a sinistra = archivia (in Archivio: rimette in Posta)
    function avSwipeInit(list) {
        let row = null, wrap = null, x0 = 0, y0 = 0, dx = 0, on = false, locked = false;
        list.addEventListener('touchstart', e => {
            if (AV.sel.size) return;
            row = e.target.closest('.av-row'); if (!row) return;
            wrap = row.parentElement; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; on = false; locked = false;
        }, { passive: true });
        list.addEventListener('touchmove', e => {
            if (!row || locked) return;
            const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
            if (!on) { if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) { locked = true; return; } if (Math.abs(mx) < 12) return; on = true; row.style.transition = 'none'; }
            dx = mx; row.style.transform = `translateX(${dx}px)`;
            wrap.classList.toggle('sw-l', dx > 0); wrap.classList.toggle('sw-r', dx < 0);
        }, { passive: true });
        const end = () => {
            if (!row) return;
            const r = row, w = wrap, id = r.dataset.id; row = null;
            if (!on) return;
            r.style.transition = 'transform .2s ease';
            if (Math.abs(dx) > Math.min(110, r.offsetWidth * 0.33)) {
                r.style.transform = `translateX(${dx > 0 ? '' : '-'}110%)`;
                const n = avFind(id); setTimeout(() => { if (n) avArch(id, !n.archived); }, 180);
            } else { r.style.transform = ''; setTimeout(() => w.classList.remove('sw-l', 'sw-r'), 200); }
            // il tocco che chiude lo scorrimento non apre l'avviso
            const stop = ev => { ev.stopPropagation(); ev.preventDefault(); }; r.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => r.removeEventListener('click', stop, { capture: true }), 350);
        };
        list.addEventListener('touchend', end); list.addEventListener('touchcancel', end);
    }

    // ── sostituisce le funzioni di prima (stessi nomi: le chiamano anche altre parti dell'app) ──
    window.openNotifCenter = function () {
        vibrate && vibrate();
        const modal = document.getElementById('notif-center-modal'); modal.style.display = 'flex'; setTimeout(() => modal.classList.add('open'), 10);
        avBuild(); AV.sel.clear(); AV.open = null; AV.limit = 60;
        AV.folder = avMine().some(n => !n.read && !n.archived) ? 'unread' : 'inbox';
        const det = document.getElementById('av-det'); if (det) det.classList.remove('open');
        avRender(); if (typeof setCurrentView === 'function') setCurrentView('Notifiche');
    };
    window.switchNotifTab = function (tab) { avFolder({ nuove: 'unread', tutte: 'inbox', attive: 'inbox', archivio: 'archivio' }[tab] || tab); };
    window.renderNotifList = function () { avRender(); if (AV.open) avDetail(); };
    window.updateArchiveAllBtnVisibility = function () {};
    window.clearAllNotif = window.avAllRead;
    window.avRender = avRender;
    // ── 04/12/2026 (Mat): esito delle MIE richieste dal portale (ferie, permessi, cambi...) ──
    // Approvata / rifiutata dal coordinatore e inserita nei turni: un avviso solo a chi l'ha chiesta.
    // Lo stato visto si ricorda sul telefono: al primo avvio non arrivano gli arretrati.
    const avReqNorm = n => String(n || '').toUpperCase().trim().replace(/\.$/, '');
    const avReqVerdict = r => { const a = String(r.headNurseApproval || '').toLowerCase(); return (a === 'si' || a === 'approvata' || a === 'ok') ? 'ok' : (a === 'no' || a === 'rifiutata') ? 'no' : ''; };
    function avReqSeen(me) { try { return JSON.parse(localStorage.getItem('av_req_seen_v1_' + me) || 'null'); } catch (e) { return null; } }
    // ── 05/12/2026 (Mat): cambio turno con un collega, prima serve il suo ok ──
    // A chi riceve il cambio (swapWith) compare un avviso con Accetto / Rifiuto: finché non accetta,
    // il cambio non entra nei turni. Chi l'ha chiesto riceve l'esito. Il passaggio mattina ⇄
    // pomeriggio senza collega resta automatico. Stesso codice in autisti e infermieri.
    try { if (typeof NT_KINDS !== 'undefined' && !NT_KINDS.ask) NT_KINDS.ask = { icon: 'swap_horiz', color: '#d97706', title: 'Cambio turno da approvare' }; } catch (e) {}
    const AV_ASKS = {}, AV_ASK_LATER = new Set();   // richieste che aspettano il MIO ok · "Più tardi" (fino alla chiusura dell'app)
    const avAskColl = () => typeof asProdCessioni === 'undefined' ? 'richieste_infermieri' : 'richieste_turni';
    // app autisti di prova (dati suoi, DATA_NS 'prova_'): non tocca le richieste vere
    const avAskReadOnly = () => typeof asProdCessioni !== 'undefined' && typeof DATA_NS !== 'undefined' && DATA_NS !== '';
    const avAskWaits = r => !!r && r.type === 'cambio_turno' && !!r.swapWith && !r.shiftMove && r.needsAccept === true && !r.accepted && !r.refused && !r.obscured
        && !(r.insertedInShifts === true && !r.autoInserted)   // già messo a mano dal coordinatore: non si chiede più (14/12/2026)
        && !(r.dateFrom && String(r.dateFrom) < avTodayIso());   // giorno già passato: non si chiede più
    function avTodayIso() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    const avShiftName = c => ({ M: 'mattina', P: 'pomeriggio', N: 'notte', R: 'riposo', S: 'smonto' })[String(c || '').toUpperCase().charAt(0)] || String(c || '');
    const avAskDay = iso => { const p = String(iso || '').split('-').map(Number); return p.length === 3 ? new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }) : ''; };
    const avAskDetail = r => (r.nightSwap && r.otherDate)   // cambio notte (07/12/2026): due notti in giorni diversi
        ? `${r.name} ti chiede il cambio notte: ${r.name} farebbe la tua notte di ${avAskDay(r.otherDate)}, tu faresti la sua notte di ${avAskDay(r.dateFrom)}.` + (r.nightSwapKind && r.nightSwapKind !== 'swap' ? ' Con mattina + notte: lo inserisce il coordinatore.' : '')
        : `${r.name} ti chiede il cambio turno di ${avAskDay(r.dateFrom)}` + (r.myShift && r.otherShift ? `: tu faresti ${avShiftName(r.myShift)}, ${r.name} farebbe ${avShiftName(r.otherShift)}.` : '.');
    // "Sarti ha cambiato il turno con te: domenica 13 dicembre fai pomeriggio invece di mattina."
    const avSwapDetail = r => (r.nightSwap && r.otherDate)
        ? `${r.name} ha cambiato la notte con te: fai la sua notte di ${avAskDay(r.dateFrom)}, ${r.name} fa la tua di ${avAskDay(r.otherDate)}.`
        : `${r.name} ha cambiato il turno con te: ${avAskDay(r.dateFrom)}` + (r.myShift && r.otherShift ? ` fai ${avShiftName(r.myShift)} invece di ${avShiftName(r.otherShift)}.` : '.');
    window.avSwapDetail = avSwapDetail;
    function avAskScan(docs, me, seen, first) {
        const out = [];
        Object.keys(AV_ASKS).forEach(k => delete AV_ASKS[k]);
        const push = (nid, kind, title, detail, id, ico) => {
            if (notifHistory.some(n => String(n.id) === nid)) return;
            notifHistory.unshift({ id: nid, ts: Date.now(), kind, title, detail, text: `<b>${esc(title)}</b> — ${esc(detail)}`, read: false, archived: false, date: new Date().toLocaleString(), type: 'turno', owner: me, reqId: id });
            if (ico) out.push(`<b>${ico} ${esc(title)}</b><br><span style="font-size:0.85rem;color:var(--text-sec)">${esc(detail)}</span>`);
        };
        docs.forEach(d => {
            const r = d.data() || {}, id = d.id;
            // 14/12/2026 (Mat): il cambio turno entra subito, senza ok: al collega arriva solo l'avviso di cosa è cambiato
            if (r.type === 'cambio_turno' && r.swapWith && !r.shiftMove && r.needsAccept !== true && !r.refused && !r.obscured
                && avReqNorm(r.swapWith) === avReqNorm(me) && String(r.dateFrom || '') >= avTodayIso()) push('swap_' + id, 'esito_ok', 'Cambio turno', avSwapDetail(r), id, '🔄');
            if (avAskWaits(r) && avReqNorm(r.swapWith) === avReqNorm(me)) { AV_ASKS[id] = r; push('ask_' + id, 'ask', 'Cambio turno da approvare', avAskDetail(r), id, ''); }
            // esito a chi ha chiesto il cambio: il collega ha accettato o rifiutato
            if (r.type === 'cambio_turno' && r.needsAccept === true && r.swapWith && avReqNorm(r.name) === avReqNorm(me)) {
                const st = r.accepted ? 'si' : r.refused ? 'no' : '', k = 'acc_' + id, was = seen[k]; seen[k] = st;
                if (first || !st || was === st) return;
                const det = `Cambio turno di ${avAskDay(r.dateFrom)} con ${r.swapWith}`;
                if (st === 'si') push('acc_' + id + '_si', 'esito_ok', r.swapWith + ' ha accettato il cambio turno', det, id, '✅');
                else push('acc_' + id + '_no', 'esito_no', r.swapWith + ' ha rifiutato il cambio turno', det, id, '❌');
            }
        });
        return out;
    }
    function avAskStyle() {
        if (document.getElementById('av-ask-css')) return;
        const st = document.createElement('style'); st.id = 'av-ask-css';
        st.textContent = `#av-ask{position:fixed;inset:0;z-index:100050;background:rgba(15,23,42,.55);display:none;align-items:center;justify-content:center;padding:18px}
    #av-ask.open{display:flex}
    #av-ask .aa-card{background:var(--bg-card,#fff);color:var(--text-main,#0f172a);border-radius:20px;max-width:380px;width:100%;padding:20px 18px 14px;box-shadow:0 20px 50px rgba(0,0,0,.3);text-align:center}
    #av-ask .aa-ico{width:52px;height:52px;border-radius:16px;margin:0 auto 10px;display:flex;align-items:center;justify-content:center;background:rgba(37,99,235,.12);color:var(--primary,#2563eb)}
    #av-ask .aa-ico .material-icons-round{font-size:30px}
    #av-ask h3{margin:0 0 6px;font-size:1.08rem;font-weight:800}
    #av-ask p{margin:0 0 6px;font-size:.92rem;line-height:1.45;color:var(--text-main,#0f172a)}
    #av-ask .aa-note{font-size:.8rem;color:var(--text-sec,#64748b);font-style:italic}
    #av-ask .aa-more{font-size:.75rem;color:var(--text-sec,#64748b);margin-top:4px}
    #av-ask .aa-btns{display:flex;gap:8px;margin-top:14px}
    #av-ask .aa-btns button{flex:1;border-radius:12px;padding:12px 8px;font-weight:800;font-size:.95rem;font-family:inherit;cursor:pointer;border:2px solid transparent}
    #av-ask .aa-btns .aa-ok{background:#059669;color:#fff;border-color:#059669}
    #av-ask .aa-btns .aa-no{background:transparent;color:#dc2626;border-color:#ef4444}
    #av-ask .aa-later{margin-top:8px;background:none;border:none;color:var(--text-sec,#64748b);font-weight:700;font-size:.82rem;font-family:inherit;cursor:pointer;padding:6px}
    #av-ask button:disabled{opacity:.55}`;
        document.head.appendChild(st);
    }
    // mostra la prima richiesta che aspetta il mio ok (una alla volta)
    function avAskShow() {
        const ids = Object.keys(AV_ASKS).filter(id => !AV_ASK_LATER.has(id));
        let el = document.getElementById('av-ask');
        if (!ids.length) { if (el) el.classList.remove('open'); return; }
        avAskStyle();
        if (!el) { el = document.createElement('div'); el.id = 'av-ask'; el.setAttribute('role', 'dialog'); document.body.appendChild(el); }
        const id = ids[0], r = AV_ASKS[id], sid = esc(id);
        el.innerHTML = `<div class="aa-card"><div class="aa-ico"><span class="material-icons-round">swap_horiz</span></div>
            <h3>Mi dai il cambio turno?</h3><p>${esc(avAskDetail(r))}</p>
            ${r.notes || r.note ? `<p class="aa-note">“${esc(r.notes || r.note)}”</p>` : ''}
            <p class="aa-note">Se accetti, il cambio entra subito nei turni.</p>
            ${ids.length > 1 ? `<div class="aa-more">Altre ${ids.length - 1} da guardare</div>` : ''}
            <div class="aa-btns"><button class="aa-no" onclick="avAskAnswer('${sid}',false)">Rifiuto</button><button class="aa-ok" onclick="avAskAnswer('${sid}',true)">Accetto</button></div>
            <button class="aa-later" onclick="avAskLater('${sid}')">Decido più tardi</button></div>`;
        el.classList.add('open');
        try { vibrate && vibrate(); } catch (e) {}
    }
    window.avAskShow = avAskShow;
    window.avAskLater = function (id) { AV_ASK_LATER.add(String(id)); avAskShow(); avToast('La trovi in Avvisi › Richieste e note'); };
    window.avAskOpen = function (id) { AV_ASK_LATER.delete(String(id)); avAskShow(); };
    window.avAskAnswer = async function (id, ok) {
        id = String(id); const r = AV_ASKS[id]; if (!r) { avAskShow(); return; }
        if (avAskReadOnly()) { AV_ASK_LATER.add(id); avAskShow(); avToast('App di prova: la risposta non si salva. Rispondi dall’app ufficiale o dal portale Richieste.'); return; }
        document.querySelectorAll('#av-ask button, #av-det .av-btn').forEach(b => b.disabled = true);
        const me = (typeof prefOwner === 'function') ? prefOwner() : '', now = new Date().toISOString(), coll = avAskColl();
        try {
            if (ok) {
                await db.collection(coll).doc(id).update({ accepted: true, acceptedBy: me, acceptedAt: now });
                // come il portale: lo scambio entra nei turni (turno_overrides, id = id della richiesta)
                // cambio notte (07/12/2026): notti lontane = due scambi (la mia notte e la sua); con mattina + notte lo fa il coordinatore
                const nightHand = r.nightSwap === true && (r.nightSwapKind !== 'swap' || !r.otherDate);
                const second = r.nightSwap ? r.otherDate : r.restDateOther;
                // già messo a mano nelle caselle dal coordinatore: niente scambio automatico, sennò si scambiano due volte (14/12/2026, Sarti ⇄ Pazzaglia)
                const byHand = r.insertedInShifts === true && !r.autoInserted;
                if (byHand) { /* solo l'ok del collega */ }
                else if (r.dateFrom && !nightHand) await db.collection('turno_overrides').doc(id).set({ date: r.dateFrom, driverA: r.name, driverB: r.swapWith, requestId: id, kind: 'cambio_turno', updatedAt: now });
                // riposo restituito in un altro giorno (stessa richiesta): quel giorno lo scambio si fa al contrario, come nel portale
                if (!byHand && second && !nightHand) await db.collection('turno_overrides').doc(id + '_riposo').set({ date: second, driverA: r.name, driverB: r.swapWith, requestId: id, kind: 'cambio_turno', updatedAt: now });
            } else {
                await db.collection(coll).doc(id).update({ refused: true, refusedBy: me, refusedAt: now, obscured: true });
                await db.collection('turno_overrides').doc(id).delete().catch(() => {});
                await db.collection('turno_overrides').doc(id + '_riposo').delete().catch(() => {});
            }
            delete AV_ASKS[id];
            const n = avFind('ask_' + id); if (n) { n.read = true; n.title = ok ? 'Cambio turno accettato' : 'Cambio turno rifiutato'; n.kind = ok ? 'esito_ok' : 'esito_no'; avSave(); }
            avToast(ok ? 'Cambio accettato: entra nei turni' : 'Cambio rifiutato: ' + r.name + ' riceve l’avviso');
        } catch (e) { console.error(e); avToast('Risposta non salvata: controlla la rete e riprova'); }
        document.querySelectorAll('#av-ask button, #av-det .av-btn').forEach(b => b.disabled = false);
        avAskShow(); if (AV.open) avDetail(); avRender();
    };
    // ── 25/12/2026 (Mat): richiesta NON autorizzata = avviso rosso all'interessato ──
    // Le richieste con il «no» si leggono con una domanda a parte (sono poche): così l'avviso arriva anche se la
    // richiesta è vecchia e non è più fra le ultime 60. Sul telefono resta l'elenco dei «no» già avvisati;
    // la prima volta si segnano quelli di prima senza avvisare (niente arretrati).
    const AV_NO_VALUES = ['no', 'rifiutata'];
    const AV_REQ_OLD = {};   // esiti che il telefono conosceva all'apertura dell'app
    const avNoKey = me => 'av_no_seen_v1_' + me;
    function avNoSeen(me) { try { return JSON.parse(localStorage.getItem(avNoKey(me)) || 'null'); } catch (e) { return null; } }
    function avNoAdd(id, r, me) {
        const nid = 'esito_' + id + '_no', fd = x => new Date(x + 'T12:00').toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
        const tipo = (typeof RICHIESTE_TYPE_LABELS !== 'undefined' && RICHIESTE_TYPE_LABELS[r.type]) || String(r.type || 'Richiesta').replace(/_/g, ' ');
        const per = !r.dateFrom ? '' : r.dateTo && r.dateTo !== r.dateFrom ? ` dal ${fd(r.dateFrom)} al ${fd(r.dateTo)}` : ` del ${fd(r.dateFrom)}`;
        const title = 'Richiesta non autorizzata', what = tipo + per;
        const detail = `La tua richiesta «${what}» non è stata autorizzata. Per chiarimenti fai riferimento al coordinatore.`;
        notifHistory = notifHistory.filter(n => String(n.id) !== nid);   // rifiutata di nuovo dopo un ripensamento: vale l'ultima
        notifHistory.unshift({ id: nid, ts: Date.now(), kind: 'esito_no', alert: 1, what, title, detail, text: `<b>${esc(title)}</b> — ${esc(detail)}`, read: false, archived: false, date: new Date().toLocaleString(), type: 'turno', owner: me, reqId: id });
    }
    function avNoOnSnap(docs) {
        const me = (typeof prefOwner === 'function') ? prefOwner() : 'OSPITE'; if (me === 'OSPITE') return;
        const mine = docs.map(d => ({ id: d.id, r: d.data() || {} })).filter(x => !x.r.obscured && avReqNorm(x.r.name) === avReqNorm(me));
        const list = avNoSeen(me), old = AV_REQ_OLD[me] || avReqSeen(me) || {};
        let n = 0;
        mine.forEach(({ id, r }) => {
            // primo giro con questa funzione: si avvisa solo se il telefono conosceva già la richiesta con un esito diverso
            const fresh = list ? !list.includes(id) : (typeof old[id] === 'string' && !old[id].startsWith('no'));
            if (fresh) { avNoAdd(id, r, me); n++; }
        });
        try { localStorage.setItem(avNoKey(me), JSON.stringify(mine.map(x => x.id))); } catch (e) {}
        if (n) { saveNotifications(); updateBadge(); try { const m = document.getElementById('notif-center-modal'); if (m && m.classList.contains('open')) avRender(); } catch (e) {} }
        avNoShow();
    }
    // finestra rossa: resta finché la persona non tocca «Ho capito», anche riaprendo l'app
    const avNoOpen = () => { const me = prefOwner(); return notifHistory.filter(n => n.alert && !n.ack && !n.archived && n.owner === me); };
    function avNoShow() {
        const list = avNoOpen(); let el = document.getElementById('av-no');
        if (!list.length) { if (el) el.classList.remove('open'); return; }
        if (!document.getElementById('av-no-css')) {
            const st = document.createElement('style'); st.id = 'av-no-css';
            st.textContent = `#av-no{position:fixed;inset:0;z-index:100060;background:rgba(69,10,10,.72);display:none;align-items:center;justify-content:center;padding:18px;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
    #av-no.open{display:flex}
    #av-no .an-card{background:var(--bg-card,#fff);color:var(--text-main,#0f172a);border-radius:20px;max-width:380px;width:100%;max-height:85vh;overflow:auto;box-shadow:0 0 0 3px #dc2626,0 20px 50px rgba(0,0,0,.45);text-align:center}
    #av-no .an-top{background:#dc2626;color:#fff;padding:20px 18px 16px}
    #av-no .an-top .material-icons-round{font-size:46px;display:block;margin-bottom:6px}
    #av-no h3{margin:0;font-size:1.2rem;font-weight:800;color:#fff}
    #av-no .an-b{padding:16px 18px 18px}
    #av-no .an-r{border:1px solid #ef4444;background:rgba(220,38,38,.08);border-radius:12px;padding:11px 12px;margin-bottom:8px;font-weight:800;font-size:.95rem;line-height:1.4}
    #av-no p{margin:12px 0 0;font-size:.95rem;line-height:1.5}
    #av-no button{width:100%;margin-top:16px;border:none;border-radius:12px;padding:14px;background:#dc2626;color:#fff;font:800 1rem 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}`;
            document.head.appendChild(st);
        }
        if (!el) { el = document.createElement('div'); el.id = 'av-no'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-labelledby', 'av-no-t'); document.body.appendChild(el); }
        const one = list.length === 1;
        el.innerHTML = `<div class="an-card"><div class="an-top"><span class="material-icons-round">report</span><h3 id="av-no-t">${one ? 'Richiesta non autorizzata' : list.length + ' richieste non autorizzate'}</h3></div>
            <div class="an-b">${list.map(n => `<div class="an-r">${esc(n.what)}</div>`).join('')}
            <p>${one ? 'La tua richiesta non è stata autorizzata.' : 'Le tue richieste non sono state autorizzate.'} Per chiarimenti fai riferimento al coordinatore.</p>
            <button onclick="avNoOk()">Ho capito</button></div></div>`;
        const was = el.classList.contains('open'); el.classList.add('open');
        if (!was) try { vibrate && vibrate(); } catch (e) {}
    }
    window.avNoOk = function () {
        avNoOpen().forEach(n => { n.ack = 1; n.read = true; }); saveNotifications(); updateBadge(); avNoShow();
        try { const m = document.getElementById('notif-center-modal'); if (m && m.classList.contains('open')) avRender(); } catch (e) {}
    };
    window.avNoOnSnap = avNoOnSnap;
    function avReqOnSnap(docs) {
        const me = (typeof prefOwner === 'function') ? prefOwner() : 'OSPITE'; if (me === 'OSPITE') return;
        const old = avReqSeen(me), first = !old, seen = old || {}; if (!AV_REQ_OLD[me]) AV_REQ_OLD[me] = { ...seen };
        const popups = avAskScan(docs, me, seen, first);
        docs.forEach(d => {
            const r = d.data() || {}, id = d.id; if (r.obscured || avReqNorm(r.name) !== avReqNorm(me)) return;
            const v = avReqVerdict(r), ins = r.insertedInShifts ? 1 : 0, st = v + '|' + ins, was = seen[id];
            seen[id] = st; if (first || was === st) return;   // richiesta nuova già decisa mentre l'app era chiusa: avvisa lo stesso
            const [wv, wins] = (was || '|0').split('|');
            const tipo = (typeof RICHIESTE_TYPE_LABELS !== 'undefined' && RICHIESTE_TYPE_LABELS[r.type]) || String(r.type || 'Richiesta').replace(/_/g, ' ');
            const fd = x => x ? new Date(x).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }) : '';
            const per = r.dateFrom ? (r.dateTo && r.dateTo !== r.dateFrom ? `dal ${fd(r.dateFrom)} al ${fd(r.dateTo)}` : `il ${fd(r.dateFrom)}`) : '';
            const add = (kind, nid, title, detail, ico) => {
                if (notifHistory.some(n => String(n.id) === nid)) return;
                notifHistory.unshift({ id: nid, ts: Date.now(), kind, title, detail, text: `<b>${esc(title)}</b> — ${esc(detail)}`, read: false, archived: false, date: new Date().toLocaleString(), type: 'turno', owner: me, reqId: id });
                popups.push(`<b>${ico} ${esc(title)}</b><br><span style="font-size:0.85rem;color:var(--text-sec)">${esc(detail)}</span>`);
            };
            const what = tipo + (per ? ' · ' + per : '');
            if (v === 'ok' && wv !== 'ok') add('esito_ok', 'esito_' + id + '_ok', 'La tua richiesta è stata approvata', what, '✅');
            if (ins && wins !== '1') {
                let done = false; try { done = !!localStorage.getItem('req_inserted_' + id); localStorage.setItem('req_inserted_' + id, '1'); } catch (e) {}
                if (!done) add('esito_ok', 'ins_' + id, 'Richiesta inserita nei turni', what, '📅');
            }
        });
        try { localStorage.setItem('av_req_seen_v1_' + me, JSON.stringify(seen)); } catch (e) {}
        avAskShow();
        if (Object.keys(AV_ASKS).length) { saveNotifications(); updateBadge(); }
        if (!popups.length) return;
        saveNotifications(); updateBadge();
        try { const m = document.getElementById('notif-center-modal'); if (m && m.classList.contains('open')) avRender(); } catch (e) {}
        try { showChangeAlert(popups); } catch (e) {}
    }
    window.avReqOnSnap = avReqOnSnap;
    let avReqOn = false, avNoOn = false;
    function avReqListen() {
        if (avReqOn || typeof db === 'undefined' || typeof fbReady === 'undefined' || !fbReady || (typeof SERVER_MODE !== 'undefined' && SERVER_MODE)) return;
        if (typeof prefOwner !== 'function' || prefOwner() === 'OSPITE') return;
        avReqOn = true;
        const coll = typeof asProdCessioni === 'undefined' ? 'richieste_infermieri' : 'richieste_turni';
        // il «no» si ascolta una volta sola; la copia offline può essere incompleta: conta solo la risposta di Firebase
        if (!avNoOn) { avNoOn = true; avNoShow();
            try { db.collection(coll).where('headNurseApproval', 'in', AV_NO_VALUES).onSnapshot({ includeMetadataChanges: true },
                s => { if (!s.metadata.fromCache) avNoOnSnap(s.docs); }, e => { console.warn('Richieste non autorizzate non leggibili:', e); avNoOn = false; }); }
            catch (e) { avNoOn = false; } }
        try { db.collection(coll).orderBy('timestamp', 'desc').limit(60).onSnapshot(   // stessa domanda di Automatiche e avvisi: Firebase la legge una volta sola
            snap => avReqOnSnap(snap.docs), e => { console.warn('Esiti richieste non leggibili:', e); avReqOn = false; }); }
        catch (e) { avReqOn = false; }
    }
    // lo storico degli avvisi si carica durante l'avvio: la finestra rossa si riprova finché non compare
    const avNoRetry = () => { const el = document.getElementById('av-no'); if (avNoOn && !(el && el.classList.contains('open')) && avNoOpen().length) avNoShow(); };
    setInterval(() => { avReqListen(); avNoRetry(); }, 5000); setTimeout(avReqListen, 3000);

    // indietro del telefono / Esc: prima chiude il dettaglio o la selezione
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return; const m = document.getElementById('notif-center-modal'); if (!m || !m.classList.contains('open')) return;
        if (AV.open) { e.stopPropagation(); avClose(); } else if (AV.sel.size) { e.stopPropagation(); avSelClear(); }
    }, true);
})();
