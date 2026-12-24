    // ═══ RICHIESTE AUTOMATICHE ═══════════════════════════════════════════
    // Area coordinatore › Automatiche: il coordinatore spunta quali richieste del portale entrano da
    // sole nei turni. Ogni volta che una passa in automatico al coordinatore arriva la conferma
    // (avviso nell'app e notifica sul telefono dal motore) e la può annullare con un tocco.
    //  - cessioni di reperibilità, cambi turno e cambi riposo: il portale scrive già i suoi documenti
    //    (reperibilita_overrides, turno_overrides); qui si decide se l'app li applica da sola;
    //  - ferie e permessi a giornata: l'app scrive l'assenza nelle caselle (motore su GitHub o
    //    telefono del coordinatore, una volta sola grazie alla transazione), con i controlli:
    //    niente oltre le spettanze, niente sopra un'altra assenza, niente turno lasciato scoperto.
    // Impostazioni in admin_config/<ns>automazioni, registro in admin_config/<ns>automazioni_fatte.
    // autisti: cessioni e cambi arrivano dai documenti del portale; infermieri: cessioni nel documento
    // "reperibilita" e cambio turno scritto qui nelle caselle (l'app infermieri non legge turno_overrides)
    const AU_NURSES = typeof asProdCessioni === 'undefined';
    const AU_COLL = AU_NURSES ? 'richieste_infermieri' : 'richieste_turni';
    const AU_TYPES = [
        { t: 'copertura_reperibilita', l: 'Cessione di reperibilità', g: 'rep', k: 'rep', i: 'phone_forwarded', d: 'Entra nel calendario delle reperibilità appena il collega accetta.' },
        { t: 'cambio_turno', l: 'Cambio turno', g: 'rep', k: 'swap', i: 'swap_horiz', d: 'I due colleghi si scambiano la casella del giorno.' },
        { t: 'cambio_riposo', l: 'Cambio riposo', g: 'rep', k: 'swap', i: 'event_repeat', d: 'I due colleghi si scambiano i giorni di riposo.' },
        { t: 'ferie', l: 'Congedo ordinario (ferie)', g: 'abs', k: 'cell', s: 'f', i: 'beach_access' },
        { t: 'ferie_anno_prec', l: 'Ferie dell’anno prima', g: 'abs', k: 'cell', s: 'v', i: 'history' },
        { t: 'permesso', l: 'Permesso straordinario', g: 'abs', k: 'cell', s: 'p', i: 'event_busy' },
        { t: 'permesso_notte', l: 'Permesso notte', g: 'abs', k: 'cell', s: 'pn', i: 'bedtime', d: 'Solo sui giorni in cui la persona fa la notte.' },
        { t: 'recupero_ore', l: 'Recupero ore', g: 'abs', k: 'cell', s: 'r', i: 'update' },
        { t: 'permesso_studio', l: 'Permesso studio', g: 'abs', k: 'cell', s: 'c', i: 'school' },
        { t: 'permesso_sportivo', l: 'Permesso sportivo', g: 'abs', k: 'cell', s: 's', i: 'sports_soccer' },
        { t: 'permesso_lutto', l: 'Permesso lutto', g: 'abs', k: 'cell', s: 'l', i: 'local_florist' },
        { t: 'permesso_matrimonio', l: 'Permesso matrimonio', g: 'abs', k: 'cell', s: 'a', i: 'favorite' },
        { t: 'aspettativa', l: 'Aspettativa', g: 'abs', k: 'cell', s: 'e', i: 'pause_circle' },
        { t: 'permesso_sindacale', l: 'Permesso sindacale', g: 'abs', k: 'cell', s: 'ps', i: 'groups' },
        { t: 'permesso_ore', l: 'Permesso a ore', g: 'man', k: 'man', i: 'more_time', d: 'Resta a mano: le ore vanno messe dentro il turno.' }
    ];
    if(AU_NURSES) {
        AU_TYPES.splice(AU_TYPES.findIndex(x => x.t === 'cambio_riposo'), 1);
        Object.assign(AU_TYPES.find(x => x.t === 'cambio_turno'), { k: 'xcell', d: 'I due colleghi si scambiano la casella del giorno (solo se nessuno dei due è assente).' });
        Object.assign(AU_TYPES.find(x => x.t === 'aspettativa'), { g: 'man', k: 'man', d: 'Resta a mano.' });
        AU_TYPES.push({ t: 'permesso_legge', l: 'Permesso legge', g: 'man', k: 'man', i: 'gavel', d: 'Resta a mano: si conta a ore.' });
    }
    const auCellKind = k => k === 'cell' || k === 'xcell';
    const auPortalId = rid => !!rid && rid.length >= 15 && !/^(excel|mi-offro|coord)/.test(rid);   // id dei documenti del portale (20 caratteri)
    const AU_BY = {}; AU_TYPES.forEach(x => AU_BY[x.t] = x);
    let auCfg = null, auDone = null, auReqs = [], auRunTimer = null, auRunning = false, auReqUnsub = null, auBlockedTry = {};
    const auRef = () => cfgRef('automazioni'), auDoneRef = () => cfgRef('automazioni_fatte');
    const auSeenKey = () => 'au_seen_' + DATA_NS + (typeof prefOwner === 'function' ? prefOwner() : '');
    // impostazione di un tipo: se non è mai stata toccata, per cessioni e cambi vale la Bibbia del portale
    function auOn(type) {
        const x = auCfg && auCfg.tipi && auCfg.tipi[type];
        if(x && typeof x.on === 'boolean') return x.on;
        // scelta di Mat (03/12/2026): di base passano da soli solo cessioni di reperibilità e cambi turno/riposo
        return type === 'copertura_reperibilita' || type === 'cambio_turno' || type === 'cambio_riposo';
    }
    // cambi turno: di base valgono quelli arrivati da questa scelta in poi (quelli di prima li ha già messi il coordinatore)
    const AU_DEFAULT_SINCE = { cambio_turno: '2026-12-03T20:40:00.000Z', cambio_riposo: '2026-12-03T20:40:00.000Z' };
    function auSince(type) { const x = auCfg && auCfg.tipi && auCfg.tipi[type]; return (x && x.since) || (!(x && typeof x.on === 'boolean') && AU_DEFAULT_SINCE[type]) || ''; }
    const auTs = v => typeof v === 'string' ? v : v && typeof v.toDate === 'function' ? v.toDate().toISOString() : '';
    // la richiesta entra nei turni? (annullata dal coordinatore = no, inserita a mano = sì; con la spunta
    // accesa passano da sole quelle arrivate da quando è stata accesa)
    function auPasses(id, type, ts) {
        const d = id && auDone && auDone[id];
        if(d && (d.how === 'no' || d.how === 'annullata')) return false;
        if(d && (d.how === 'mano' || d.how === 'auto')) return true;
        if(!auOn(type)) return false;
        const s = auSince(type); ts = auTs(ts);
        return !s || !ts || ts >= s;
    }
    function auIsDone(id) { const d = id && auDone && auDone[id]; return !!(d && (d.how === 'auto' || d.how === 'mano')); }
    function auEligible(r) {
        if(!r || r.obscured || r.refused || r.insertedInShifts) return false;
        if(r.needsAccept === true && !r.accepted && r.type !== 'copertura_reperibilita') return false;   // 09/12/2026: la cessione non aspetta l'ok
        if(r.headNurseApproval === 'no' || r.headNurseApproval === 'rifiutata' || r.headNurseApproval === 'attesa') return false;   // infermieri: serve il consenso della caposala
        return true;
    }
    // ferie/permesso che l'app proverà a inserire da sola: l'avviso di arrivo non serve, arriva la conferma
    function auSkipArrival(r) {
        const T = r && AU_BY[r.type]; if(!T || !auCellKind(T.k) || !auEligible(r) || !auOn(r.type)) return false;
        const s = auSince(r.type); return !s || String(r.timestamp || '') >= s;
    }
    function auWhat(r) { const T = AU_BY[r.type]; if(r.shiftMove && r.type === 'cambio_turno') return r.myShift === 'P' ? 'Passaggio dal pomeriggio alla mattina' : 'Passaggio dalla mattina al pomeriggio'; return (T && T.l) || (RICHIESTE_TYPE_LABELS && RICHIESTE_TYPE_LABELS[r.type]) || String(r.type || 'Richiesta').replace(/_/g, ' '); }
    function auFmt(iso) { if(!iso) return ''; const p = String(iso).split('-').map(Number); return p.length === 3 ? new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) : iso; }
    // "il 12 dic", "l'11 dic", "dall'8", "all'11"
    const auEl = iso => { const d = +String(iso || '').split('-')[2]; return d === 8 || d === 11; };
    function auIl(iso, cap) { return (auEl(iso) ? (cap ? 'L’' : 'l’') : (cap ? 'Il ' : 'il ')) + auFmt(iso); }
    function auPeriod(r) {
        if(!r.dateFrom) return '';
        let s = r.dateTo && r.dateTo !== r.dateFrom ? `${auEl(r.dateFrom) ? 'dall’' : 'dal '}${auFmt(r.dateFrom)} ${auEl(r.dateTo) ? 'all’' : 'al '}${auFmt(r.dateTo)}` : auIl(r.dateFrom);
        if(r.timeSlot) s += ' (' + r.timeSlot + ')';
        return s;
    }
    function auAfterChange() {
        try { repInvalidate(); refreshAfterRemoteOverrides(); if(typeof repAfterRemoteChange === 'function') repAfterRemoteChange(); } catch(e) {}
        try { ccRefreshIfOpen(); } catch(e) {}
        auScheduleRun();
    }

    // ── ascolto delle impostazioni e del registro ──
    let auListening = false;
    function auListen() {
        if(auListening || !fbReady) return; auListening = true;
        auRef().onSnapshot(d => { auCfg = d.exists ? d.data() : {}; auAfterChange(); }, e => { console.warn('Automatiche non leggibili:', e); auCfg = auCfg || {}; });
        auDoneRef().onSnapshot(d => {
            const first = auDone === null; auDone = d.exists ? (d.data().r || {}) : {};
            auNotify(first); auAfterChange();
        }, e => { console.warn('Registro automatiche non leggibile:', e); auDone = auDone || {}; });
        auListenRequests();
    }
    // le richieste servono solo dove si lavora per il coordinatore
    function auCanRun() { return SERVER_MODE || isCoordinator || (typeof isCoordLoggedIn === 'function' && isCoordLoggedIn()); }
    function auListenRequests() {
        if(auReqUnsub || !fbReady || SERVER_MODE || !auCanRun()) return;
        auReqUnsub = db.collection(AU_COLL).orderBy('timestamp', 'desc').limit(60).onSnapshot(snap => {
            auReqs = snap.docs.map(d => Object.assign({ id: d.id }, d.data() || {}));
            auScheduleRun(); try { if(ccSection === 'automatiche') ccRefreshIfOpen(); } catch(e) {}
        }, e => console.warn('Richieste non leggibili (automatiche):', e));
    }
    setInterval(() => { if(fbReady) { auListen(); auListenRequests(); auScheduleRun(); } }, 60000);
    setTimeout(() => { if(fbReady) auListen(); }, 2500);

    // ── conferma al coordinatore ──
    function auNotify(first) {
        if(SERVER_MODE || !isCoordinator) return;
        let seen = ''; try { seen = localStorage.getItem(auSeenKey()) || ''; } catch(e) {}
        const list = Object.keys(auDone).map(id => Object.assign({ id }, auDone[id])).filter(x => x.at && !x.frozen && (x.how === 'auto' || x.how === 'bloccata'));
        const max = list.reduce((m, x) => x.at > m ? x.at : m, seen);
        if(!seen) { try { localStorage.setItem(auSeenKey(), max || new Date().toISOString()); } catch(e) {} return; }   // primo avvio su questo telefono: niente arretrati
        const fresh = list.filter(x => x.at > seen).sort((a, b) => a.at.localeCompare(b.at));
        if(!fresh.length) return;
        try { localStorage.setItem(auSeenKey(), max); } catch(e) {}
        fresh.forEach(x => {
            if(notifHistory.some(n => n.auKey === x.id + '|' + x.at)) return;
            const ok = x.how === 'auto';
            notifHistory.unshift({ id: Date.now() + Math.random(), ts: Date.now(), kind: 'richiesta', auKey: x.id + '|' + x.at, owner: prefOwner(),
                title: ok ? 'Passata in automatico' : 'Non passata in automatico', detail: `${x.name || '—'} · ${x.what || ''}${x.period ? ' ' + x.period : ''}${ok ? ' · già nei turni' : ' · ' + (x.reason || '')}`,
                text: `<b>${ok ? '✅ Passata in automatico' : '⚠️ Da inserire a mano'}</b><br>${esc(x.name || '—')} · ${esc(x.what || '')}${x.period ? ' ' + esc(x.period) : ''}`, read: false, archived: false, date: new Date().toLocaleString(), type: 'richiesta', reqId: x.id });
        });
        saveNotifications(); updateBadge();
        auShowModal(fresh);
    }
    function auModalEl() {
        auInjectStyle(); let m = document.getElementById('au-modal'); if(m) return m;
        m = document.createElement('div'); m.id = 'au-modal'; m.className = 'au-modal';
        m.innerHTML = `<div class="au-card" onclick="event.stopPropagation()"><div class="au-head"><span class="material-icons-round">bolt</span><b id="au-m-title"></b></div><div class="au-body" id="au-m-body"></div><div class="au-foot" id="au-m-foot"></div></div>`;
        m.onclick = auCloseModal; document.body.appendChild(m); return m;
    }
    function auCloseModal() { const m = document.getElementById('au-modal'); if(!m) return; m.classList.remove('open'); setTimeout(() => { if(!m.classList.contains('open')) m.style.display = 'none'; }, 200); }
    try { BACK_BUTTON_CLOSERS['au-modal'] = auCloseModal; } catch(e) {}
    function auShowModal(list) {
        const m = auModalEl(), ok = list.filter(x => x.how === 'auto'), ko = list.filter(x => x.how === 'bloccata');
        document.getElementById('au-m-title').textContent = ok.length && !ko.length ? (ok.length === 1 ? 'Passata in automatico' : ok.length + ' richieste passate in automatico') : !ok.length ? (ko.length === 1 ? 'Richiesta da inserire a mano' : ko.length + ' richieste da inserire a mano') : 'Richieste automatiche';
        const row = x => `<div class="au-it ${x.how === 'auto' ? 'ok' : 'ko'}"><span class="material-icons-round">${x.how === 'auto' ? 'check_circle' : 'error_outline'}</span><div><b>${esc(x.name || '—')}</b><small>${esc(x.what || '')}${x.period ? ' ' + esc(x.period) : ''}</small>${x.how === 'auto' ? '<em>Già inserita nei turni</em>' : `<em>${esc(x.reason || 'Non è passata in automatico')}</em>`}</div>${x.how === 'auto' && list.length === 1 ? '' : ''}</div>`;
        document.getElementById('au-m-body').innerHTML = list.slice(-6).reverse().map(row).join('') + (list.length > 6 ? `<p class="au-more">e altre ${list.length - 6}: le trovi in Area coordinatore › Richieste</p>` : '');
        const one = list.length === 1 ? list[0] : null;
        document.getElementById('au-m-foot').innerHTML = (one && one.how === 'auto' ? `<button class="au-b ghost" onclick="auUndo('${one.id}')"><span class="material-icons-round">undo</span>Annulla</button>` : '')
            + `<button class="au-b ghost" onclick="auCloseModal();auOpenSection()"><span class="material-icons-round">bolt</span>Apri le richieste</button><button class="au-b" onclick="auCloseModal()">Ok</button>`;
        m.style.display = 'flex'; requestAnimationFrame(() => m.classList.add('open'));
        if(navigator.vibrate) navigator.vibrate([40, 60, 40]);
    }
    function auOpenSection() { if(typeof openCoordConsole === 'function') openCoordConsole('automatiche'); }

    // ── inserimento di ferie e permessi ──
    function auScheduleRun() { clearTimeout(auRunTimer); auRunTimer = setTimeout(() => auRun().catch(e => console.warn('Automatiche:', e)), 2500); }
    function auReady() {
        return fbReady && auCfg && auDone && finalData.length > 1 && dataSourceMode === 'firebase' && !isViewingArchive() && fbMonthsReady()
            && !(typeof saveInFlight !== 'undefined' && saveInFlight);
    }
    function auTodo(reqs) {
        return reqs.filter(r => { const T = AU_BY[r.type]; if(!T || !auCellKind(T.k) || !auOn(r.type) || !auEligible(r) || (auDone && auDone[r.id])) return false;
            const s = auSince(r.type); return !s || String(r.timestamp || '') >= s; }).reverse();
    }
    // 23/12/2026 (Mat, cambio Berardi-Bianchi del 27/12): il portale scriveva prima la richiesta e poi lo
    // scambio (turno_overrides); se il telefono si chiudeva in mezzo, la richiesta restava "in attesa" per
    // sempre. Qui lo scambio che manca si scrive di nuovo. Solo app autisti ufficiale: la prova legge gli
    // stessi turno_overrides e non deve scriverci.
    const auHasSwap = id => Object.values(asSwaps || {}).some(l => l.some(s => s.rid === id));
    // documenti dello scambio, uguali a quelli del portale (syncTurnoOverride). null = lo fa il coordinatore
    function auSwapDocs(r) {
        if(!r.dateFrom || (r.nightSwap && r.nightSwapKind !== 'swap')) return null;
        const base = { driverA: r.name, requestId: r.id, kind: r.type, updatedAt: new Date().toISOString() };
        if(r.shiftMove) return r.type === 'cambio_turno' && /^[MP]$/.test(r.otherShift || '') ? [[r.id, Object.assign(base, { driverB: '', fromShift: r.myShift || '', toShift: r.otherShift, date: r.dateFrom })]] : null;
        const second = r.nightSwap ? r.otherDate : r.restDateOther;
        if(!r.swapWith || ((r.nightSwap || r.type === 'cambio_riposo') && !second)) return null;
        const out = [[r.id, Object.assign({}, base, { driverB: r.swapWith, date: r.dateFrom })]];
        if(second) out.push([r.id + '_riposo', Object.assign({}, base, { driverB: r.swapWith, date: second })]);
        return out;
    }
    const auSwapMissing = r => !AU_NURSES && !!AU_BY[r.type] && AU_BY[r.type].k === 'swap' && !auHasSwap(r.id) && !!auSwapDocs(r);
    // nelle caselle ci sono ancora i turni scritti nella richiesta? (no = già scambiati a mano, o cambiati dopo)
    function auSwapFits(r) {
        const row = repRowOfDate(r.dateFrom), is = (name, sh) => {
            const d = auDriverOf(name), c = d && row && finalData[row][d.idx];
            return !!c && !c.swapped && !auHasAbs(c) && !!sh && auBase(c).toUpperCase() === sh;
        };
        return is(r.name, r.myShift) && (!!r.shiftMove || is(r.swapWith, r.otherShift));
    }
    // scrive lo scambio solo se manca davvero e la richiesta è ancora valida
    async function auWriteSwap(r) {
        const docs = auSwapDocs(r), ref = id => db.collection('turno_overrides').doc(id); if(!docs) return false;
        return db.runTransaction(async tx => {
            const q = await tx.get(db.collection(AU_COLL).doc(r.id)), old = await tx.get(ref(r.id));
            if(old.exists || !q.exists || !auEligible(q.data())) return false;
            docs.forEach(([id, x]) => tx.set(ref(id), x));
            return true;
        });
    }
    async function auRepairSwaps(reqs) {
        if(AU_NURSES || DATA_NS) return 0;
        const today = ymd(new Date()), late = new Date(Date.now() - 60000).toISOString(); let n = 0;   // un minuto di tempo al portale
        for(const r of reqs) {
            // i cambi in due giorni diversi restano al coordinatore: li trova in "Da inserire"
            if(!auSwapMissing(r) || r.nightSwap || r.type !== 'cambio_turno' || r.restDateOther || r.dateFrom < today) continue;
            if(!auEligible(r) || !(String(r.timestamp || '') < late) || !auPasses(r.id, r.type, r.timestamp) || !auSwapFits(r)) continue;
            if(auBlockedTry[r.id] && Date.now() - auBlockedTry[r.id] < 10 * 60000) continue;
            auBlockedTry[r.id] = Date.now();
            try { if(await auWriteSwap(r)) n++; } catch(e) { console.warn('Scambio mancante non scritto:', e); }
        }
        return n;
    }
    async function auRun(reqs) {
        if(auRunning || !auCanRun() || !auReady()) return 0;
        const all = reqs || auReqs, todo = auTodo(all); if(!all.length) return 0;
        auRunning = true; let n = 0;
        try {
            n += await auRepairSwaps(all);
            for(const r of todo) {
                if(auBlockedTry[r.id] && Date.now() - auBlockedTry[r.id] < 10 * 60000) continue;   // errore di rete: si riprova fra 10 minuti
                const res = await auApply(r, 'auto');
                if(res && res.ok) n++;
                else if(res && res.retry) auBlockedTry[r.id] = Date.now();
            }
        } finally { auRunning = false; }
        return n;
    }
    function auDriverOf(name) {
        const N = x => { const u = repNormName(x); return u.startsWith('MICHELOT') ? 'MICHELOTTI' : u; }, u = N(name); if(!u) return null;
        return drivers.find(d => !d.virtual && N(d.originalName) === u) || drivers.find(d => !d.virtual && N(d.name) === u)
            // 20/12/2026 (Mat): anche gli operatori aggiunti a mano (es. PIERGALLINI, CESARINI): prima le loro richieste si bloccavano con "Non trovo …"
            || drivers.find(d => d.virtual && !d.test && N(d.originalName) === u) || drivers.find(d => d.virtual && !d.test && N(d.name) === u) || null;
    }
    function auBase(cell) { let v = String((cell && cell.v) || '').trim(); if(isRepStr(v)) v = v.slice(0, v.indexOf('/')).trim(); return v; }
    function auHasAbs(cell) { const s = String((cell && cell.subV) || '').trim().toLowerCase(); return !!s && !/^\d+([.,]\d+)?$/.test(s); }
    function auCov(row) {
        const c = { M: 0, P: 0, N: 0 };
        drivers.filter(d => !d.hidden).forEach(d => { const w = workCode(row, d.idx); if(w === 'M' || w === 'm' || w === 'M+N') c.M++; if(w === 'P' || w === 'p') c.P++; if(w === 'N' || w === 'M+N') c.N++; });
        return c;
    }
    // piano delle caselle da scrivere, con i controlli. { plan } oppure { reason }
    function auPlan(r, force) {
        const T = AU_BY[r.type]; if(!T || !auCellKind(T.k)) return { reason: 'Questo tipo di richiesta si inserisce a mano.' };
        const d = auDriverOf(r.name); if(!d) return { reason: `Non trovo ${r.name || 'la persona'} fra gli operatori.` };
        const at = (row, x) => { const mName = finalData[row][0].v, dNum = finalData[row][1].v; return { doc: monthDocName(shiftRowYear(row), MONTH_MAP[mName]), cell: `${x.originalName || x.name}__${mName}-${dNum}` }; };
        if(T.k === 'xcell') {   // cambio turno: le due caselle del giorno si scambiano
            const o = auDriverOf(r.swapWith); if(!o) return { reason: `Non trovo ${r.swapWith || 'il collega'} fra gli operatori.` };
            if(o === d) return { reason: 'Il cambio è con sé stessi.' };
            const iso = r.dateFrom, row = iso && repRowOfDate(iso); if(!row) return { reason: iso ? `${auIl(iso, true)} non è ancora nel calendario.` : 'La richiesta non ha la data.' };
            const ca = finalData[row][d.idx] || {}, cb = finalData[row][o.idx] || {};
            if(auHasAbs(ca) || auHasAbs(cb)) return { reason: `${auIl(iso, true)} ${auHasAbs(ca) ? d.name : o.name} è assente.` };
            if(auBase(ca) === auBase(cb)) return { reason: `${auIl(iso, true)} hanno già lo stesso turno.`, empty: true };
            const pa = Object.assign({ iso, row, col: d.idx, cur: ca, pair: 1, next: { v: cb.v || '', subV: '' } }, at(row, d)), pb = Object.assign({ iso, row, col: o.idx, cur: cb, pair: 0, next: { v: ca.v || '', subV: '' } }, at(row, o));
            return { plan: [pa, pb], d };
        }
        const from = r.dateFrom, to = r.dateTo && r.dateTo >= r.dateFrom ? r.dateTo : r.dateFrom;
        if(!from) return { reason: 'La richiesta non ha la data.' };
        const plan = [], names = { M: 'mattina', P: 'pomeriggio', N: 'notte' };
        for(let iso = from, i = 0; iso <= to; iso = repDateAdd(iso, 1), i++) {
            if(i > 62) return { reason: 'Periodo troppo lungo per l’inserimento automatico.' };
            const row = repRowOfDate(iso); if(!row) return { reason: `${auIl(iso, true)} non è ancora nel calendario.` };
            const cur = finalData[row][d.idx] || {}, base = auBase(cur);
            if(auHasAbs(cur)) { const sub = String(cur.subV).trim().toLowerCase(); if(sub === T.s) continue; return { reason: `${auIl(iso, true)} c’è già ${(SPECIAL_SUBCODES[sub] || 'un’assenza').toLowerCase()}.` }; }
            if(T.s === 'pn' && base !== 'N') return { reason: `${auIl(iso, true)} ${d.name} non fa la notte.` };
            if(!base || /^(r(iposo)?|sm|-)$/i.test(base)) continue;   // riposo o smonto: la casella resta com'è
            if(T.s === 'f' && shiftRowYear(row) !== SHIFT_YEAR) return { reason: 'Ferie nell’anno dopo: va scelto a che anno contano, inseriscile tu.' };
            plan.push(Object.assign({ iso, row, col: d.idx, cur, sub: T.s, next: Object.assign({}, cur, { subV: T.s }) }, at(row, d)));
        }
        if(!plan.length) return { reason: 'Nei giorni chiesti è già di riposo: non c’è niente da inserire.', empty: true };
        if(!force) {
            // prova sul calendario di questo dispositivo, poi tutto torna com'era
            const saved = plan.map(p => finalData[p.row][p.col]), rows = [...new Set(plan.map(p => p.row))];
            const b = absUse(d.idx), cb = rows.map(auCov);
            plan.forEach(p => { finalData[p.row][p.col] = Object.assign({}, p.cur, p.next); });
            let a = null, ca = [], rest = '';
            try {
                a = absUse(d.idx); ca = rows.map(auCov);
                // cambio turno: niente mattina o pomeriggio subito dopo una notte
                plan.filter(p => !p.sub).forEach(p => { if(rest) return;
                    const who = (getDriverByIdx(p.col) || {}).name || '', c = workCode(p.row, p.col), prev = p.row > 1 ? workCode(p.row - 1, p.col) : '', nx = finalData[p.row + 1] ? workCode(p.row + 1, p.col) : '';
                    if(prev === 'N' && /^(M|P|m|p|M\+N)$/.test(c)) rest = `${who} viene dalla notte del giorno prima.`;
                    else if((c === 'N' || c === 'M+N') && /^(M|m|P|p|M\+N)$/.test(nx)) rest = `${who} il giorno dopo la notte lavorerebbe ancora.`; });
            } finally { plan.forEach((p, i) => { finalData[p.row][p.col] = saved[i]; }); }
            if(rest) return { reason: rest };
            const over = b && a ? absOverMsg(b, a) : '';
            if(over) return { reason: over.replace(/ Non inserito\..*$/, '') };
            for(let i = 0; i < rows.length; i++) for(const k of ['M', 'P', 'N']) {
                if(ca[i][k] < coverageMin[k] && ca[i][k] < cb[i][k]) return { reason: `${auIl(repRowDate(rows[i]), true)} la ${names[k]} resterebbe ${ca[i][k] ? 'con ' + ca[i][k] + (ca[i][k] === 1 ? ' sola ambulanza' : ' ambulanze') : 'scoperta'}.` };
            }
        }
        return { plan, d };
    }
    const auClean = v => v === undefined ? null : JSON.parse(JSON.stringify(v));
    async function auApply(r, how, force) {
        const P = auPlan(r, force), now = new Date().toISOString(), by = SERVER_MODE ? 'motore' : whoAmI();
        const info = { type: r.type, name: r.name || '', what: auWhat(r), period: auPeriod(r), reqAt: String(r.timestamp || '') };
        if(!P.plan) {
            if(how !== 'auto') return { ok: false, reason: P.reason };
            try {   // si scrive una volta sola: al coordinatore arriva l'avviso "da inserire a mano"
                await db.runTransaction(async tx => {
                    const s = await tx.get(auDoneRef()); const cur = s.exists ? (s.data().r || {}) : {};
                    if(cur[r.id]) return;
                    tx.set(auDoneRef(), { r: { [r.id]: Object.assign({ how: 'bloccata', at: now, by, reason: P.reason }, info) } }, { merge: true });
                });
                return { ok: false, reason: P.reason };
            } catch(e) { return { ok: false, retry: true, reason: e.message }; }
        }
        try {
            const out = await db.runTransaction(async tx => {
                const s = await tx.get(auDoneRef()); const cur = s.exists ? (s.data().r || {}) : {};
                const prevEntry = cur[r.id];
                if(prevEntry && (prevEntry.how === 'auto' || prevEntry.how === 'mano')) return { ok: false, reason: 'Già inserita.' };
                if(how === 'auto' && prevEntry) return { ok: false, reason: 'Già gestita.' };
                const docs = {};
                for(const name of [...new Set(P.plan.map(p => p.doc))]) { const x = await tx.get(cfgRef(name)); docs[name] = x.exists ? (x.data().cells || {}) : {}; }
                const byDoc = {}, cells = [];
                for(const p of P.plan) {
                    const old = docs[p.doc][p.cell] || null;
                    if(old && auHasAbs(old)) { if(p.sub && String(old.subV).trim().toLowerCase() === p.sub) continue; return { ok: false, reason: `${auIl(p.iso, true)} c’è già un’assenza.` }; }
                    let next;
                    if(p.sub) next = absNoRUnderFerie({ v: (old && old.v !== undefined ? old.v : p.cur.v) || '', subV: p.sub }, +String(p.iso || '').slice(0, 4));   // 12/12/2026: niente R sotto le ferie
                    else { const q = P.plan[p.pair], oq = docs[q.doc][q.cell]; next = { v: (oq && oq.v !== undefined ? oq.v : q.cur.v) || '', subV: '' }; }
                    (byDoc[p.doc] = byDoc[p.doc] || {})[p.cell] = cellWriteValue(next);
                    cells.push({ doc: p.doc, cell: p.cell, prev: auClean(old), next });
                }
                if(!cells.length) return { ok: false, reason: 'Già nei turni.' };
                Object.keys(byDoc).forEach(name => tx.set(cfgRef(name), { cells: byDoc[name], updatedAt: now }, { merge: true }));
                tx.set(auDoneRef(), { r: { [r.id]: Object.assign({ how, at: now, by, cells }, info) } }, { merge: true });
                const keyOf = c => { const [mn] = c.doc.replace('turni_', '').split('-'); const y = +mn; return y !== SHIFT_YEAR ? c.cell + '@' + y : c.cell; };
                addLogWrite(tx, cells.map(c => ({ k: 'cell', key: keyOf(c), prev: c.prev, next: c.next })), `${how === 'auto' ? 'Richiesta passata in automatico' : 'Richiesta inserita dalle Automatiche'}: ${info.what} di ${info.name} ${info.period}`);
                if(!DATA_NS) tx.update(db.collection(AU_COLL).doc(r.id), { insertedInShifts: true, insertedAt: now, autoInserted: how === 'auto' });   // solo l'app vera segna la richiesta nel portale
                return { ok: true, n: cells.length };
            });
            return out;
        } catch(e) { console.warn('Inserimento automatico non riuscito:', e); return { ok: false, retry: true, reason: 'Connessione: ' + (e.code || e.message) }; }
    }
    // Annulla: le caselle tornano com'erano (solo quelle ancora uguali a come le aveva messe l'automatico)
    async function auUndo(id) {
        const x = auDone && auDone[id]; if(!x || (x.how !== 'auto' && x.how !== 'mano')) return;
        const T = AU_BY[x.type] || {};
        if(!confirm(`Annullare ${x.what || 'la richiesta'} di ${x.name || '—'}${x.period ? ' ' + x.period : ''}?\n\n${auCellKind(T.k) ? 'Le caselle tornano come prima.' : 'Non sarà più applicata nei turni.'}`)) return;
        vibrate(); auCloseModal();
        const now = new Date().toISOString(), by = whoAmI();
        try {
            let kept = 0;
            await db.runTransaction(async tx => {
                const s = await tx.get(auDoneRef()); const e = s.exists ? ((s.data().r || {})[id]) : null; if(!e) return;
                const cells = e.cells || [], docs = {};
                for(const name of [...new Set(cells.map(c => c.doc))]) { const d = await tx.get(cfgRef(name)); docs[name] = d.exists ? (d.data().cells || {}) : {}; }
                const byDoc = {}, items = [];
                cells.forEach(c => {
                    const cur = docs[c.doc][c.cell] || null;
                    if(!cur || String(cur.v || '') !== String(c.next.v || '') || String(cur.subV || '').trim().toLowerCase() !== String(c.next.subV || '').toLowerCase()) { kept++; return; }   // cambiata dopo: non si tocca
                    (byDoc[c.doc] = byDoc[c.doc] || {})[c.cell] = cellWriteValue(c.prev);
                    items.push({ k: 'cell', key: c.cell, prev: c.next, next: c.prev });
                });
                Object.keys(byDoc).forEach(name => tx.set(cfgRef(name), { cells: byDoc[name], updatedAt: now }, { merge: true }));
                tx.set(auDoneRef(), { r: { [id]: Object.assign({}, e, { how: auCellKind(T.k) ? 'annullata' : 'no', undoneAt: now, undoneBy: by }) } }, { merge: true });
                if(items.length) addLogWrite(tx, items, `Annullata richiesta automatica: ${e.what || ''} di ${e.name || ''} ${e.period || ''}`);
                if(!DATA_NS && auCellKind(T.k)) tx.update(db.collection(AU_COLL).doc(id), { insertedInShifts: false, autoInserted: false });
            });
            ccToast(kept ? `Annullata. ${kept} ${kept === 1 ? 'casella era già stata cambiata e resta' : 'caselle erano già state cambiate e restano'} com’è.` : 'Annullata: i turni sono tornati come prima.');
        } catch(e) { ccToast('Non riesco ad annullare: ' + (e.code || e.message), true); }
    }
    // Inserisci ora (a mano, dalla lista): anche con l'automatico spento
    async function auInsertNow(id) {
        const r = auReqs.find(x => x.id === id); if(!r) return;
        const T = AU_BY[r.type]; if(!T) return;
        vibrate();
        const now = new Date().toISOString(), info = { type: r.type, name: r.name || '', what: auWhat(r), period: auPeriod(r), reqAt: String(r.timestamp || '') };
        if(T.k === 'rep' || T.k === 'swap') {
            try {
                if(auSwapMissing(r)) {   // lo scambio del portale non c'è: senza, "Inserita" non cambierebbe niente
                    if(DATA_NS) { ccToast('Questo cambio si inserisce dall’app ufficiale.', true); return; }
                    if(!auSwapFits(r) && !confirm('Nel calendario quel giorno i turni non sono quelli scritti nella richiesta: forse il cambio è già stato fatto a mano.\n\nScambiare lo stesso le caselle?')) return;
                    await auWriteSwap(r);
                }
                await auDoneRef().set({ r: { [id]: Object.assign({ how: 'mano', at: now, by: whoAmI() }, info) } }, { merge: true }); ccToast('Inserita nei turni.'); }
            catch(e) { ccToast('Non riuscito: ' + (e.code || e.message), true); }
            return;
        }
        let res = await auApply(r, 'mano');
        if(res && !res.ok && !res.retry && res.reason && !/^Già/.test(res.reason)) {
            const P = auPlan(r, true);
            if(P.plan && confirm(`${res.reason}\n\nInserire lo stesso?`)) res = await auApply(r, 'mano', true);
            else if(!P.plan) { ccToast(P.reason, true); return; }
            else return;
        }
        ccToast(res && res.ok ? `Inserita nei turni (${res.n} ${res.n === 1 ? 'giorno' : 'giorni'}).` : 'Non inserita: ' + ((res && res.reason) || 'errore'), !(res && res.ok));
    }
    async function auSkip(id) {   // la richiesta resta fuori dai turni (per cessioni e cambi già applicati)
        const r = auReqs.find(x => x.id === id); if(!r) return;
        if(!confirm(`Togliere dai turni ${auWhat(r)} di ${r.name || '—'} ${auPeriod(r)}?`)) return;
        vibrate();
        try { await auDoneRef().set({ r: { [id]: { how: 'no', at: new Date().toISOString(), by: whoAmI(), type: r.type, name: r.name || '', what: auWhat(r), period: auPeriod(r) } } }, { merge: true }); ccToast('Tolta dai turni.'); }
        catch(e) { ccToast('Non riuscito: ' + (e.code || e.message), true); }
    }
    async function auToggle(type, on) {
        vibrate();
        if(!fbReady) { ccToast('Nessuna connessione.', true); return; }
        // cessioni e cambi già nei turni restano come sono, qualunque cosa si scelga adesso
        const T = AU_BY[type], freeze = {}, now = new Date().toISOString();
        if(T && (T.k === 'rep' || T.k === 'swap')) {
            const seen = [];
            if(T.k === 'rep') Object.values(AU_NURSES ? (repCessioniSaved || {}) : (asProdCessioni || {})).forEach(c => seen.push([c.requestId, c.updatedAt]));
            else if(!AU_NURSES) Object.values(asSwaps || {}).forEach(list => list.forEach(s => { if(s.kind === type) seen.push([s.rid, s.ts]); }));
            seen.forEach(([rid, ts]) => { if(auPortalId(rid) && !(auDone && auDone[rid]) && !freeze[rid] && auPasses(rid, type, ts)) freeze[rid] = { how: 'auto', frozen: true, at: now, by: 'prima delle Automatiche', type, what: T.l, name: '', period: '' }; });
        }
        try {
            if(Object.keys(freeze).length) await auDoneRef().set({ r: freeze }, { merge: true });
            await auRef().set({ tipi: { [type]: { on: !!on, since: new Date().toISOString(), by: whoAmI() } }, updatedAt: new Date().toISOString() }, { merge: true });
            ccToast(on ? `${AU_BY[type].l}: ora passa in automatico (solo le richieste nuove).` : `${AU_BY[type].l}: da ora la inserisci tu.`);
        } catch(e) { ccToast('Non salvato: ' + (e.code || e.message), true); renderCcAuto(); }
    }

    // ── motore su GitHub (?server=1) ──
    async function auServerRun() {
        if(!SERVER_MODE || !fbReady) return 0;
        auListen();
        for(let i = 0; i < 20 && !(auCfg && auDone); i++) await new Promise(r => setTimeout(r, 500));
        const cells = AU_TYPES.some(T => auCellKind(T.k) && auOn(T.t));
        if(!auCfg || (!cells && (AU_NURSES || DATA_NS))) return 0;   // app vera degli autisti: si guardano sempre anche gli scambi mancanti
        const q = await db.collection(AU_COLL).orderBy('timestamp', 'desc').limit(cells ? 30 : 15).get();
        const n = await auRun(q.docs.map(d => Object.assign({ id: d.id }, d.data() || {})));
        if(n) await new Promise(r => setTimeout(r, 4000));   // il calendario si aggiorna prima dei calendari del telefono
        return n;
    }
    // conferme per il telefono del coordinatore (una volta sola per chiave, ultimi 3 giorni)
    function auServerMsgs() {
        return Object.keys(auDone || {}).map(id => Object.assign({ id }, auDone[id])).filter(x => x.at && !x.frozen && (x.how === 'auto' || x.how === 'bloccata')).map(x => ({
            key: 'au-' + x.id + '-' + x.how, at: x.at, to: ['*coord*'], group: 'au-' + x.how, tag: 'automatiche',
            title: x.how === 'auto' ? 'Passate in automatico' : 'Da inserire a mano',
            line: x.how === 'auto' ? `${x.name}: ${x.what}${x.period ? ' ' + x.period : ''}, già nei turni` : `${x.name}: ${x.what}${x.period ? ' ' + x.period : ''} (${x.reason || 'non passata in automatico'})`
        }));
    }

    // ── sezione dell'Area coordinatore ──
    // richieste arrivate dal portale e non ancora nei turni
    function auTodo() {
        if(!auCfg || !auDone) return [];
        return auReqs.filter(r => AU_BY[r.type] && AU_BY[r.type].k !== 'man' && auEligible(r) && !auIsDone(r.id) && !(auDone[r.id] && auDone[r.id].how === 'no')
            && !((AU_BY[r.type].k === 'rep' || AU_BY[r.type].k === 'swap') && auPasses(r.id, r.type, r.timestamp) && !(auSwapMissing(r) && r.dateFrom >= ymd(new Date()))));
    }
    let auTab = 'attesa';
    function renderCcAuto() {
        const main = document.getElementById('cc-main'); if(!main) return;
        auListen(); auListenRequests(); auInjectStyle();
        if(!auCfg || !auDone) { main.innerHTML = `<div class="cc-empty"><span class="msym">hourglass_top</span>Carico le automatiche…</div>`; return; }
        const log = Object.keys(auDone).map(id => Object.assign({ id }, auDone[id])).filter(x => !x.frozen).sort((a, b) => String(b.at).localeCompare(String(a.at)));
        const todo = auTodo();
        if(auTab === 'regole' && !adm2Ok()) auTab = 'attesa';   // cosa passa da solo si decide nell'Area admin
        const seg = `<div class="cc-toolbar"><div class="cc-seg">${[['attesa', 'Da inserire (' + todo.length + ')'], ['fatte', 'Già passate (' + log.length + ')']].concat(adm2Ok() ? [['regole', 'Cosa passa da solo']] : []).map(([k, l]) => `<button class="${auTab === k ? 'active' : ''}" onclick="auTab='${k}';renderCcAuto()">${l}</button>`).join('')}</div></div>`;
        let body = '';
        if(auTab === 'regole') {
            const grp = (g, title, sub) => `<div class="cc-panel"><div class="cc-panel-head"><h3>${title}</h3></div><div class="au-sub">${sub}</div>${AU_TYPES.filter(T => T.g === g).map(T => {
                const on = T.k !== 'man' && auOn(T.t), n = log.filter(x => x.type === T.t && x.how === 'auto').length;
                return `<div class="cc-setting au-row ${on ? 'on' : ''}"><span class="material-icons-round au-ic">${T.i}</span><div><b>${esc(T.l)}</b><small>${esc(T.d || (on ? 'Passa da sola.' : 'La inserisci tu.'))}${n ? ` · ${n} ${n === 1 ? 'passata' : 'passate'} da sola` : ''}</small></div>
                    ${T.k === 'man' ? '<span class="au-pill">a mano</span>' : `<label class="cc-switch"><input type="checkbox" ${on ? 'checked' : ''} onchange="auToggle('${T.t}', this.checked)"><span></span></label>`}</div>`; }).join('')}</div>`;
            body = `<div class="au-intro"><span class="material-icons-round">bolt</span><div><b>Spunta le richieste che vuoi far passare da sole.</b> Quando un collega ne manda una dal portale entra subito nei turni, senza aspettare te. <b>Ogni volta ti arriva la conferma</b> (avviso nell’app e notifica sul telefono) e puoi annullarla con un tocco.</div></div>
                ${grp('rep', 'Reperibilità e cambi', 'Sono scambi fra due colleghi: le ore non cambiano.')}
                ${grp('abs', 'Ferie e permessi', 'Passano da sole solo se va tutto bene: <b>non</b> passano se superano le spettanze, se quel giorno c’è già un’altra assenza o se lasciano un turno con meno ' + (AU_NURSES ? 'infermieri' : 'ambulanze') + ' del minimo. In quel caso ti arriva l’avviso e la inserisci tu. Nei giorni di riposo la casella resta com’è.' + (AU_NURSES ? ' <b>Serve il consenso della caposala</b>: se nella richiesta c’è “no”, resta a te.' : ' <b>Serve prima il consenso</b> della figura di coordinamento nel portale: finché è “in attesa” la richiesta aspetta, appena diventa “sì” passa da sola; se è “no” resta a te.'))}
                ${grp('man', 'Sempre a mano', '')}
                <div class="cc-legend"><span>Accendendo una spunta passano da sole solo le richieste che arrivano da quel momento: quelle già arrivate le trovi in “Da inserire”. Le inserisce il telefono del coordinatore appena le vede, oppure il motore su GitHub entro mezz’ora anche ad app chiusa.</span></div>`;
        } else if(auTab === 'fatte') {
            const lbl = { auto: ['Passata da sola', 'ok', 'check_circle'], mano: ['Inserita da te', 'ok', 'touch_app'], bloccata: ['Non passata', 'warn', 'error_outline'], annullata: ['Annullata', 'muted', 'undo'], no: ['Tolta dai turni', 'muted', 'block'] };
            body = log.length ? `<div class="au-list">${log.slice(0, 80).map(x => { const L = lbl[x.how] || [x.how, 'muted', 'info'], T = AU_BY[x.type] || {};
                const canUndo = x.how === 'auto' || x.how === 'mano', canIns = x.how === 'bloccata' && auReqs.some(r => r.id === x.id);
                return `<div class="au-it ${L[1]}"><span class="material-icons-round">${L[2]}</span><div><b>${esc(x.name || '—')}</b> · ${esc(x.what || '')}<small>${esc(x.period || '')}${x.how === 'bloccata' && x.reason ? ' · ' + esc(x.reason) : ''}</small><em>${L[0]} · ${esc(new Date(x.at).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}${x.by ? ' · ' + esc(String(x.by).split(' · ')[0]) : ''}</em></div>
                    ${canUndo ? `<button class="cc-btn sm" onclick="auUndo('${x.id}')"><span class="msym">undo</span>Annulla</button>` : canIns ? `<button class="cc-btn sm primary" onclick="auInsertNow('${x.id}')"><span class="msym">add_task</span>Inserisci</button>` : ''}</div>`; }).join('')}</div>`
                : `<div class="cc-empty"><span class="msym">bolt</span>Ancora nessuna richiesta passata in automatico.</div>`;
        } else {
            body = todo.length ? `<div class="au-list">${todo.map(r => { const T = AU_BY[r.type], bl = auDone[r.id] && auDone[r.id].how === 'bloccata' ? auDone[r.id].reason : r.headNurseApproval === 'attesa' ? 'Aspetta il consenso' + (AU_NURSES ? ' della caposala' : ' nel portale') : r.headNurseApproval === 'no' || r.headNurseApproval === 'rifiutata' ? 'Consenso: no' : '';
                return `<div class="au-it ${bl ? 'warn' : ''}"><span class="material-icons-round">${T.i}</span><div><b>${esc(r.name || '—')}</b> · ${esc(auWhat(r))}<small>${esc(auPeriod(r))}${r.swapWith ? ' · con ' + esc(r.swapWith) : ''}</small>${bl ? `<em>${esc(bl)}</em>` : ''}</div>
                    <button class="cc-btn sm primary" onclick="auInsertNow('${r.id}')"><span class="msym">add_task</span>Inserisci</button></div>`; }).join('')}</div>`
                : `<div class="cc-empty"><span class="msym">task_alt</span>Nessuna richiesta da inserire.</div>`;
            body += `<div class="cc-legend"><span>Richieste arrivate dal portale che non sono passate da sole. “Inserisci” le mette nei turni con un tocco (con gli stessi controlli: se qualcosa non va te lo chiede).</span></div>`;
        }
        main.innerHTML = seg + body;
    }
    function auInjectStyle() {
        if(document.getElementById('au-style')) return;
        const s = document.createElement('style'); s.id = 'au-style';
        s.textContent = `
        .au-intro { display:flex; gap:12px; padding:14px 16px; margin-bottom:14px; border-radius:16px; background:linear-gradient(135deg,rgba(124,58,237,.12),rgba(37,99,235,.10)); border:1px solid rgba(124,58,237,.25); font-size:13.5px; line-height:1.5; color:var(--cc-text); }
        .au-intro > .material-icons-round { color:#7c3aed; font-size:26px; flex:none; }
        .au-sub { padding:0 16px 6px; font-size:12.5px; line-height:1.45; color:var(--cc-muted); }
        .au-sub:empty { display:none; }
        .au-row { gap:12px; }
        .au-row > div { flex:1; min-width:0; }
        .au-ic { flex:none; width:36px; height:36px; border-radius:10px; display:grid; place-items:center; font-size:20px; background:var(--cc-surface-2); color:var(--cc-muted); }
        .au-row.on .au-ic { background:rgba(124,58,237,.14); color:#7c3aed; }
        .au-pill { font-size:11.5px; font-weight:700; padding:3px 10px; border-radius:999px; background:var(--cc-surface-2); color:var(--cc-muted); }
        .au-list { display:flex; flex-direction:column; gap:8px; }
        .au-it { display:flex; align-items:center; gap:12px; padding:11px 14px; border-radius:14px; border:1px solid var(--cc-line, var(--border)); background:var(--cc-surface, var(--card)); color:var(--cc-text, var(--text)); text-align:left; }
        .au-it > .material-icons-round { flex:none; font-size:22px; color:#7c3aed; }
        .au-it.ok > .material-icons-round { color:#16a34a; } .au-it.warn > .material-icons-round, .au-it.ko > .material-icons-round { color:#d97706; } .au-it.muted > .material-icons-round { color:#94a3b8; }
        .au-it > div { flex:1; min-width:0; font-size:13.5px; }
        .au-it small { display:block; color:var(--cc-muted, var(--text-sec)); font-size:12.5px; margin-top:2px; }
        .au-it em { display:block; font-style:normal; font-size:12px; margin-top:3px; color:var(--cc-muted, var(--text-sec)); }
        .au-it.ko em, .au-it.warn em { color:#b45309; }
        .au-modal { position:fixed; inset:0; z-index:10050; display:none; align-items:center; justify-content:center; padding:16px; background:rgba(15,23,42,.45); opacity:0; transition:opacity .18s; }
        .au-modal.open { opacity:1; }
        .au-card { width:100%; max-width:420px; border-radius:20px; overflow:hidden; background:var(--card, #fff); color:var(--text, #0f172a); box-shadow:0 20px 50px rgba(0,0,0,.3); transform:translateY(12px); transition:transform .2s; }
        .au-modal.open .au-card { transform:none; }
        .au-head { display:flex; align-items:center; gap:10px; padding:16px 18px; color:#fff; background:linear-gradient(135deg,#7c3aed,#2563eb); font-size:1.02rem; }
        .au-body { padding:14px; display:flex; flex-direction:column; gap:8px; max-height:55vh; overflow:auto; }
        .au-body .au-it { background:var(--bg, #f8fafc); border-color:var(--border, #e2e8f0); }
        .au-more { font-size:12.5px; color:var(--text-sec); text-align:center; margin:2px 0 0; }
        .au-foot { display:flex; gap:8px; padding:0 14px 14px; flex-wrap:wrap; }
        .au-b { flex:1; min-width:110px; display:inline-flex; align-items:center; justify-content:center; gap:6px; height:42px; border:0; border-radius:12px; font:700 14px inherit; font-family:inherit; cursor:pointer; color:#fff; background:linear-gradient(135deg,#7c3aed,#2563eb); }
        .au-b.ghost { background:var(--bg, #f1f5f9); color:var(--text, #334155); border:1px solid var(--border, #e2e8f0); }
        .au-b .material-icons-round { font-size:18px; }`;
        document.head.appendChild(s);
    }
