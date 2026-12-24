    // ═══ AREA ADMIN (12/12/2026, Mat) ═══════════════════════════════════════
    // Finestra riducibile sopra il calendario, sotto "Area coordinatore", con password "1993"
    // (qui solo l'impronta). Dentro: creazione automatica dei turni (turnisti, diurnisti o tutto,
    // fino a fine anno o a una data), la "Bibbia delle necessità" in classifica oro > argento >
    // bronzo (nello stesso livello vince quella più in alto, ognuna si accende e si spegne) e le
    // richieste automatiche. Gli stessi dati li gestisce il Portale Admin (gestionale):
    //   <config>/<ns>bibbia_turni  → { regole:[{id, liv, on, t?}], gen:{ linea, lineaAt, lineaBy }, updatedAt, by }
    //   <config>/<ns>automazioni   → le richieste automatiche (vedi 22-automatiche)
    // Regola n.1 di Mat: la creazione automatica non tocca MAI i turni già esistenti, e una linea
    // rossa nel calendario separa i turni esistenti da quelli generati.
    // File identico nelle app autisti e infermieri.
    const ADM2_PW_H = ['b1154345d5504d24fac07a2a1fe67fa8040def9ea46d2a86dc34c8195d513681'];   // impronta di "1993"
    const ADM2_KEY = 'adm2_ok_' + DATA_NS;
    const BB_LIV = { oro: { l: 'Oro', c: '#d4a017', i: 'workspace_premium' }, argento: { l: 'Argento', c: '#8a94a6', i: 'military_tech' }, bronzo: { l: 'Bronzo', c: '#b4693a', i: 'military_tech' } };
    const BB_RANK = { oro: 0, argento: 1, bronzo: 2 };
    const BB_KIND = { gen: 'Creazione turni', eq: 'Equità e conteggi', avv: 'Promemoria', fun: 'Funzione dell’app' };
    // e = la applica già la creazione automatica (o il controllo); senza e = da collegare
    const BB_CAT = [
        { id: 'non-toccare', s: 'Non toccare i turni esistenti', liv: 'oro', k: 'gen', e: 1, t: 'Non toccare mai i turni già esistenti', d: 'La creazione automatica riempie solo le caselle vuote. Una linea rossa nel calendario separa i turni esistenti da quelli generati.' },
        { id: 'copertura', s: 'Copertura minima', liv: 'oro', k: 'gen', e: 1, t: 'Copertura minima di ogni turno (mattina, pomeriggio, notte)', d: 'Se manca qualcuno si richiama un diurnista di riposo.' },
        { id: 'riposo-smonto', s: 'Riposo dopo lo smonto', liv: 'oro', k: 'gen', e: 1, t: 'Non fare mai saltare il riposo dopo lo smonto notte' },
        { id: 'max7', s: 'Max 7 giorni senza riposo', liv: 'oro', k: 'gen', e: 1, t: 'Mai più di 7 giorni tra un riposo e l’altro' },
        { id: 'blocchi5', s: 'Blocchi da 5 settimane', liv: 'oro', k: 'gen', e: 1, g: 'blocks', t: 'Blocchi da turnista di 5 settimane, poi entra chi non fa turni da più tempo', d: 'Il lunedì dopo la 5ª settimana il turnista torna diurnista.' },
        { id: 'max-ferie', s: 'Max 2 in ferie', liv: 'oro', k: 'gen', e: 1, g: 'maxFerie', t: 'Ferie: massimo 2 persone alla volta', d: 'Il motore non mette in ferie un terzo quando ce ne sono già due.' },
        { id: 'blocchi-ferie', s: '5 settimane e ferie', liv: 'oro', k: 'gen', t: 'Non protrarre mai le 5 settimane di turno oltre 5 giorni se chi deve subentrare è in ferie' },
        { id: 'proposta', s: 'Proposta con conferma', liv: 'oro', k: 'fun', t: 'Modifica turni: l’interessato riceve la proposta sull’app e conferma; se non accetta, il responsabile riceve l’avviso e cerca altre soluzioni' },
        { id: 'mrp', s: 'Mattina › riposo › pomeriggio', liv: 'argento', k: 'gen', e: 1, g: 'mBeforeRest', t: 'Mattina › riposo › pomeriggio è la regola', d: 'Il riposo del diurnista arriva dopo una mattina e prima di un pomeriggio.' },
        { id: 'dopo-smonto', s: 'Riposi dopo lo smonto', liv: 'argento', k: 'gen', e: 1, t: 'Riposi da diurnista dopo il riposo dello smonto notte' },
        { id: 'festivo', s: 'Niente riposo sul festivo', liv: 'argento', k: 'gen', e: 1, t: 'Mai riposo da diurnista sul festivo' },
        { id: 'max2', s: 'Max 2 mattine/pomeriggi di fila', liv: 'argento', k: 'gen', e: 1, g: 'altMP', t: 'Non più di due pomeriggi o due mattine di fila, sia di turno sia da diurno' },
        { id: 'accorpati', s: 'Riposi accorpati', liv: 'argento', k: 'gen', e: 1, t: 'Riposi accorpati' },
        { id: 'domeniche', s: 'Domeniche libere uguali', liv: 'argento', k: 'eq', e: 1, g: 'eqFest', t: 'Domeniche senza lavorare equiparate: conta 1 qualunque sia il motivo (ferie, malattia, riposo, recupero, permessi)', d: 'La domenica di smonto non è libera.' },
        { id: 'equita365', s: 'Equità su 365 giorni', liv: 'argento', k: 'eq', e: 1, g: 'eqOp', t: 'L’equità si misura sui 365 giorni dell’anno', d: 'La creazione automatica guarda tutto l’anno, non solo il periodo generato.' },
        { id: 'weekend', s: 'Riposi nel fine settimana', liv: 'argento', k: 'gen', e: 1, g: 'weekendRest', t: 'Riposi dei diurnisti nel fine settimana, a turno fra tutti', d: 'Quando la copertura lo permette.' },
        { id: 'rep-equa', s: 'Reperibilità eque', liv: 'argento', k: 'gen', e: 1, g: 'eqRep', t: 'Reperibilità divise in modo equo (domeniche e festivi contati a parte)' },
        { id: 'rep-distanza', s: 'Reperibilità distanziate', liv: 'argento', k: 'gen', e: 1, g: 'repGap', t: 'Reperibilità non ravvicinate (almeno 4 giorni tra una e l’altra)' },
        { id: 'isolato', s: 'Riposo isolato favorito', liv: 'argento', k: 'gen', t: 'Favorisci chi fa un solo riposo isolato (mattina/riposo/pomeriggio) rispetto a chi ne fa due o più attaccati o viene dal riposo dello smonto notte' },
        { id: 'riposo-extra', s: 'Riposo extra ±7 ore', liv: 'argento', k: 'gen', e: 1, d: 'Le ore di ognuno restano fra −7 e +7 rispetto alle 36 settimanali: riposo in più a chi è avanti, un riposo in meno a chi è indietro (solo diurnisti).', t: 'Riposo extra quando le ore si avvicinano a +7, togli il riposo quando si avvicinano a −7' },
        { id: 'festivi-media', s: 'Festivi equi tra i disponibili', liv: 'argento', k: 'eq', e: 1, t: 'I festivi NON devono essere uguali per tutti: l’equità vale solo tra chi è disponibile. Chi sceglie di stare a casa su un festivo (ferie o permessi sul festivo o attaccati) non viene compensato con altri festivi, e chi ha lavorato non viene penalizzato', d: 'La creazione automatica confronta i festivi lavorati con quelli in cui ognuno era disponibile (non in ferie, permesso o malattia). In Conteggio orario › Equità › Festivi, accanto al numero, il perché dei festivi non lavorati: a casa per scelta, riposo sul festivo, lasciato a casa, malattia.' },   // 13/12/2026 (Mat)
        { id: 'festivi-6h', s: 'Festivi non goduti 6 ore', liv: 'argento', k: 'eq', t: 'I festivi non goduti valgono sempre 6 ore' },
        { id: 'rep-assegnate', s: 'Conti su rep assegnate', liv: 'argento', k: 'eq', t: 'I conteggi delle reperibilità si fanno sulle reperibilità assegnate, non sui cambi fatti dopo' },
        { id: 'malattia-rep', s: 'Malattia e reperibilità', liv: 'argento', k: 'eq', t: 'Malattia: si recuperano le reperibilità perse (non più di una in più al mese); il turno non si recupera e non ci si riallinea con la copertura' },
        { id: 'capodanno', s: 'Capodanno a turno', liv: 'argento', k: 'gen', t: 'Capodanno una volta per uno, a turno anno per anno, anche spezzando il turno solo per quel periodo' },
        { id: 'venerdi', s: 'Riposi anche di venerdì', liv: 'bronzo', k: 'gen', e: 1, g: 'friRest', t: 'Riposi dei diurnisti divisi anche sul venerdì', d: 'Così la domenica non restano in pochi.' },
        { id: 'riposo-spostato', s: 'Riposo spostato', liv: 'bronzo', k: 'gen', e: 1, g: 'moveRest', off: 1, t: 'Riposo spostato per non lasciare un buco (lo si recupera la settimana dopo)', d: 'Spenta all’inizio, come nell’app Test.' },
        { id: 'riposo-extra-turnista', s: 'Riposo extra turnista', liv: 'bronzo', k: 'gen', t: 'Riposi extra anche al turnista quando non è reperibile, preferibilmente sul pomeriggio dopo il riposo dello smonto notte' },
        { id: 'creative', s: 'Soluzioni creative', liv: 'bronzo', k: 'gen', t: 'Nelle situazioni complicate proponi soluzioni creative, segnalate come opzioni da valutare e confermare' },
        { id: 'colonne-colore', s: 'Colonne colorate', liv: 'bronzo', k: 'fun', t: 'Evidenzia le colonne con il colore di appartenenza' },
        { id: 'ferie-in-3', s: 'Periodi ferie in 3', liv: 'bronzo', k: 'fun', t: 'Evidenzia i periodi in cui si può andare in ferie in 3' },
        { id: 'ps-giugno', s: 'Promemoria PS giugno', liv: 'bronzo', k: 'avv', t: 'A fine giugno ricorda di usare i permessi sindacali a chi non li ha ancora usati' },
        { id: 'permessi-novembre', s: 'Promemoria permessi novembre', liv: 'bronzo', k: 'avv', t: 'A inizio novembre ricorda a tutti che restano 60 giorni per usare tutti i permessi' },
        { id: 'pdf-mese', s: 'PDF mensile via mail', liv: 'bronzo', k: 'fun', t: 'PDF semplice dei turni del mese di tutti, mandato ogni mese per mail: copia d’emergenza se l’app non è raggiungibile', d: 'Serve un servizio di posta: da decidere.' }
    ];
    const BB_BY = {}; BB_CAT.forEach(x => BB_BY[x.id] = x);
    let bbDoc = null, bbUnsub = null, adm2Tab = 'crea', adm2Last = null, adm2Busy = false;
    let adm2Opts = { from: '', toMode: 'fine', to: '' };
    const bbRef = () => cfgRef('bibbia_turni');

    // ── classifica: catalogo + scelte salvate (ordine, livello, acceso) ──
    function bbList() {
        const saved = (bbDoc && Array.isArray(bbDoc.regole)) ? bbDoc.regole : [], seen = new Set(), out = [];
        saved.forEach(s => { if(!s || !s.id || seen.has(s.id)) return; const c = BB_BY[s.id]; if(!c && !s.t) return; seen.add(s.id);
            out.push(Object.assign({}, c || { k: 'gen' }, { id: s.id, liv: BB_LIV[s.liv] ? s.liv : (c ? c.liv : 'bronzo'), on: s.on !== false, t: (c && c.t) || s.t, own: !c })); });
        BB_CAT.forEach(c => { if(seen.has(c.id)) return;   // voce nuova del catalogo: in fondo al suo livello
            const item = Object.assign({}, c, { on: !c.off }); let at = out.length; for(let i = out.length - 1; i >= 0; i--) { if(BB_RANK[out[i].liv] <= BB_RANK[c.liv]) { at = i + 1; break; } if(i === 0) at = 0; }
            out.splice(at, 0, item); });
        return out.map((x, i) => ({ x, i })).sort((a, b) => BB_RANK[a.x.liv] - BB_RANK[b.x.liv] || a.i - b.i).map(o => o.x);
    }
    const bbOpenSet = new Set();
    function bbShort(x) { if(x.s) return x.s; const t = String(x.t || '').trim(); return t.length > 38 ? t.slice(0, 36).replace(/\s+\S*$/, '') + '…' : t; }
    function bbOpenT(id) { vibrate(); bbOpenSet.has(id) ? bbOpenSet.delete(id) : bbOpenSet.add(id); adm2Render(); }
    function bbOn(id) { const r = bbList().find(x => x.id === id); return r ? r.on : true; }
    async function bbSave(list, msg) {
        const regole = list.map(x => Object.assign({ id: x.id, liv: x.liv, on: !!x.on }, x.own ? { t: x.t } : {}));
        bbDoc = Object.assign({}, bbDoc || {}, { regole });
        adm2Render();
        try { await bbRef().set({ regole, updatedAt: new Date().toISOString(), by: whoAmI() }, { merge: true }); if(msg) ccToast(msg); }
        catch(e) { ccToast('Non salvato: ' + (e.code || e.message), true); }
    }
    function bbMove(id, dir) {
        vibrate(); const L = bbList(), i = L.findIndex(x => x.id === id), j = i + dir;
        if(i < 0 || j < 0 || j >= L.length) return;
        if(L[j].liv !== L[i].liv) { L[i].liv = L[j].liv; }   // salendo o scendendo oltre il bordo cambia livello
        else { const t = L[i]; L[i] = L[j]; L[j] = t; }
        bbSave(L);
    }
    function bbSetLiv(id, liv) { vibrate(); const L = bbList(), r = L.find(x => x.id === id); if(!r || r.liv === liv) return;
        r.liv = liv; const rest = L.filter(x => x !== r); let at = rest.length; for(let i = 0; i < rest.length; i++) if(BB_RANK[rest[i].liv] > BB_RANK[liv]) { at = i; break; }
        rest.splice(at, 0, r); bbSave(rest, `Ora è ${BB_LIV[liv].l.toLowerCase()}, in fondo al livello.`); }
    function bbToggle(id, on) { vibrate(); const L = bbList(), r = L.find(x => x.id === id); if(!r) return; r.on = !!on; bbSave(L, on ? 'Necessità accesa.' : 'Necessità spenta.'); }
    async function bbAdd() {
        const t = await ccPrompt('Nuova necessità', 'Scrivila come la diresti a un collega. Entra in fondo al bronzo: poi la sposti dove vuoi.', '', 'Aggiungi');
        if(!t || !t.trim()) return;
        const L = bbList(); L.push({ id: 'x' + Date.now().toString(36), liv: 'bronzo', on: true, t: t.trim().slice(0, 300), k: 'gen', own: true }); bbSave(L, 'Aggiunta.');
    }
    async function bbDel(id) { const ok = await ccConfirm('Togliere questa necessità?', 'Si toglie dall’elenco per tutti.', 'Togli', 'solid-danger'); if(!ok) return; bbSave(bbList().filter(x => x.id !== id), 'Tolta.'); }

    // ── ascolto del documento (anche la linea rossa la vedono tutti) ──
    function bbListen() {
        if(bbUnsub || SERVER_MODE || !fbReady) return;
        try { bbUnsub = bbRef().onSnapshot(d => { bbDoc = d.exists ? d.data() : {}; adm2LineApply(); adm2RenderSoon(); }, e => console.warn('Bibbia turni:', e)); } catch(e) {}
    }
    (function bbBoot() { let n = 0; const t = setInterval(() => { if(typeof appBooted !== 'undefined' && appBooted && fbReady) { clearInterval(t); bbListen(); } else if(++n > 120) clearInterval(t); }, 1000); })();

    // ── linea rossa: sopra il primo giorno generato in automatico ──
    let adm2LinePending = '';
    function adm2RowOf(iso) {
        if(!iso || !finalData || !finalData.length) return -1;
        const [y, m, d] = iso.split('-').map(Number);
        for(let r = 1; r < finalData.length; r++) { const row = finalData[r]; if(MONTH_MAP[row[0].v] === m - 1 && +row[1].v === d && shiftRowYear(r) === y) return r; }
        return -1;
    }
    function adm2LineApply() {
        let s = document.getElementById('adm2-line-style'); if(!s) { s = document.createElement('style'); s.id = 'adm2-line-style'; document.head.appendChild(s); }
        const iso = adm2LinePending || (bbDoc && bbDoc.gen && bbDoc.gen.linea) || '', r = bbOn('non-toccare') ? adm2RowOf(iso) : -1;
        s.textContent = r > 0 ? `#table-body tr[data-row="${r}"] > td, #table-body tr[data-row="${r}"] > th { border-top:3px solid #dc2626 !important; }
            #table-body tr[data-row="${r}"] > :first-child { position:relative; }
            #table-body tr[data-row="${r}"] > :first-child::before { content:'AUTO'; position:absolute; left:2px; top:-9px; font-size:8px; font-weight:800; letter-spacing:.04em; color:#fff; background:#dc2626; border-radius:3px; padding:0 3px; line-height:13px; z-index:3; }` : '';
    }

    // ── accesso ──
    function adm2Ok() { if(typeof isTester === 'function' && isTester()) return true; try { return sessionStorage.getItem(ADM2_KEY) === coordToken('adm2-1993'); } catch(e) { return false; } }
    async function adm2Login() {
        const el = document.getElementById('adm2-pw'), v = el ? el.value.trim() : '';
        if(await pwMatch(v, ADM2_PW_H)) {
            adm2Unlock();   // l'admin può fare tutto quello che fa il coordinatore
            vibrate(); bbListen();
            if(adm2After) { const s = adm2After; adm2Close(); openCoordConsole(s); } else adm2Render();
        } else { const e = document.getElementById('adm2-err'); if(e) e.textContent = 'Password non corretta.'; if(el) el.select(); }
    }
    let adm2After = '';   // sezione da aprire dopo la password (chi arriva da un collegamento)
    function adm2Logout() { try { sessionStorage.removeItem(ADM2_KEY); } catch(e) {} if(CC_ADMIN_SECS.includes(ccSection)) ccSection = 'panoramica'; ccAdminUi(); adm2Render(); }

    // ── finestra ──
    function adm2Open(tab) {
        try { closeMenu(); } catch(e) {}
        try { const cc = document.getElementById('coord-console'); if(cc && cc.classList.contains('open')) closeCoordConsole(); } catch(e) {}
        adm2Style(); let w = document.getElementById('adm2-win');
        if(!w) {
            w = document.createElement('div'); w.id = 'adm2-win'; w.className = 'adm2-win cc-scope';
            w.innerHTML = `<div class="adm2-head" id="adm2-head"><span class="material-icons-round">admin_panel_settings</span><b>Area admin</b><span class="adm2-sp"></span>
                <button title="Più grande / più piccola" onclick="adm2Size()"><span class="material-icons-round" id="adm2-size-ic">open_in_full</span></button>
                <button title="Riduci" onclick="adm2Min()"><span class="material-icons-round" id="adm2-min-ic">remove</span></button>
                <button title="Chiudi" onclick="adm2Close()"><span class="material-icons-round">close</span></button></div><div class="adm2-body" id="adm2-body"></div>`;
            document.body.appendChild(w); adm2Drag(w);
            try { BACK_BUTTON_CLOSERS['adm2-win'] = adm2Close; } catch(e) {}
        }
        if(tab) adm2Tab = tab;
        w.classList.remove('min'); w.classList.add('open');
        bbListen(); adm2Render(); setTimeout(() => { const p = document.getElementById('adm2-pw'); if(p) p.focus(); }, 80);
    }
    function adm2Close() { adm2After = ''; const w = document.getElementById('adm2-win'); if(w) w.classList.remove('open'); }
    function adm2Min() { vibrate(); const w = document.getElementById('adm2-win'); if(!w) return; w.classList.toggle('min'); document.getElementById('adm2-min-ic').textContent = w.classList.contains('min') ? 'expand_less' : 'remove'; }
    function adm2Size() { vibrate(); const w = document.getElementById('adm2-win'); if(!w) return; w.classList.remove('min'); w.classList.toggle('big'); document.getElementById('adm2-size-ic').textContent = w.classList.contains('big') ? 'close_fullscreen' : 'open_in_full'; }
    function adm2Drag(w) {   // sul computer si sposta tenendo premuta la barra del titolo
        const h = w.querySelector('.adm2-head'); let sx = 0, sy = 0, ox = 0, oy = 0, on = false;
        h.addEventListener('pointerdown', e => { if(e.target.closest('button') || window.innerWidth < 700) return; on = true; const r = w.getBoundingClientRect(); sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top; h.setPointerCapture(e.pointerId); });
        h.addEventListener('pointermove', e => { if(!on) return; w.style.left = Math.max(0, Math.min(window.innerWidth - 120, ox + e.clientX - sx)) + 'px'; w.style.top = Math.max(0, Math.min(window.innerHeight - 44, oy + e.clientY - sy)) + 'px'; w.style.right = 'auto'; w.style.bottom = 'auto'; });
        h.addEventListener('pointerup', () => { on = false; });
        h.addEventListener('dblclick', () => adm2Min());
    }
    let adm2RT = null;
    function adm2RenderSoon() { clearTimeout(adm2RT); adm2RT = setTimeout(adm2Render, 150); }
    function adm2Render() {
        const b = document.getElementById('adm2-body'); const w = document.getElementById('adm2-win'); if(!b || !w || !w.classList.contains('open')) return;
        const a = document.activeElement; if(a && b.contains(a) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) && a.id !== 'adm2-pw') return;   // non disturbare chi scrive
        if(!adm2Ok()) {
            b.innerHTML = `<form class="adm2-gate" onsubmit="event.preventDefault();adm2Login()"><span class="material-icons-round">lock</span><b>Password dell’area admin</b>
                <input type="password" id="adm2-pw" class="cc-input" autocomplete="off" inputmode="numeric"><div class="adm2-err" id="adm2-err"></div>
                <button type="submit" class="cc-btn primary"><span class="msym">login</span>Entra</button></form>`;
            return;
        }
        const tabs = [['crea', 'auto_fix_high', 'Creazione'], ['bibbia', 'menu_book', 'Bibbia'], ['auto', 'bolt', 'Richieste'], ['accessi', 'manage_accounts', 'Accessi'], ['altro', 'more_horiz', 'Altro']];
        const nav = `<div class="adm2-tabs">${tabs.map(([k, i, l]) => `<button class="${adm2Tab === k ? 'on' : ''}" onclick="adm2Tab='${k}';adm2Render()"><span class="material-icons-round">${i}</span>${l}</button>`).join('')}</div>`;
        const sc = b.querySelector('.adm2-in'), top = sc ? sc.scrollTop : 0;
        b.innerHTML = nav + `<div class="adm2-in">${({ crea: adm2HtmlCrea, bibbia: adm2HtmlBibbia, auto: adm2HtmlAuto, accessi: adm2HtmlAccessi, altro: adm2HtmlAltro })[adm2Tab]()}</div>`;
        const ns = b.querySelector('.adm2-in'); if(ns) ns.scrollTop = top;
    }

    // ── Bibbia ──
    function adm2HtmlBibbia() {
        const L = bbList(); let lastLiv = '';
        const rows = L.map((x, i) => {
            const head = x.liv !== lastLiv ? `<div class="bb-grp" style="--lc:${BB_LIV[x.liv].c}"><span class="material-icons-round">${BB_LIV[x.liv].i}</span>${BB_LIV[x.liv].l}<small>${{ oro: 'vincono su tutte', argento: 'vincono sul bronzo', bronzo: 'quando non si scontrano con le altre' }[x.liv]}</small></div>` : '';
            lastLiv = x.liv;
            const st = x.e ? `<span class="bb-st ok">la usa la creazione automatica</span>` : `<span class="bb-st">da collegare</span>`;
            const op = bbOpenSet.has(x.id);
            return head + `<div class="bb-row ${x.on ? '' : 'off'} ${op ? 'open' : ''}" style="--lc:${BB_LIV[x.liv].c}"><div class="bb-n">${i + 1}</div>
                <div class="bb-t"><button class="bb-h" onclick="bbOpenT('${x.id}')"><span>${esc(bbShort(x))}</span><span class="material-icons-round">${op ? 'expand_less' : 'expand_more'}</span></button>${op ? `
                <div class="bb-full">${esc(x.t)}</div>${x.d ? `<small>${esc(x.d)}</small>` : ''}<div class="bb-tags"><span class="bb-k">${BB_KIND[x.k] || ''}</span>${st}</div>
                <div class="bb-liv">${Object.keys(BB_LIV).map(l => `<button class="${x.liv === l ? 'on' : ''}" style="--lc:${BB_LIV[l].c}" onclick="bbSetLiv('${x.id}','${l}')">${BB_LIV[l].l}</button>`).join('')}${x.own ? `<button class="bb-del" onclick="bbDel('${x.id}')"><span class="material-icons-round">delete</span></button>` : ''}</div>
                <div class="bb-mv"><button onclick="bbMove('${x.id}',-1)" ${i ? '' : 'disabled'}><span class="material-icons-round">arrow_upward</span>Su</button><button onclick="bbMove('${x.id}',1)" ${i < L.length - 1 ? '' : 'disabled'}><span class="material-icons-round">arrow_downward</span>Giù</button></div>` : ''}</div>
                <div class="bb-act"><span class="bb-dot ${x.e ? 'ok' : ''}" title="${x.e ? 'La usa la creazione automatica' : 'Da collegare'}"></span><label class="cc-switch"><input type="checkbox" ${x.on ? 'checked' : ''} onchange="bbToggle('${x.id}',this.checked)"><span></span></label></div></div>`;
        }).join('');
        const nOn = L.filter(x => x.on).length, nE = L.filter(x => x.on && x.e).length;
        return `<p class="adm2-note">Le necessità sono in classifica: <b>l’oro vince sull’argento, l’argento sul bronzo</b>, e nello stesso livello vince quella più in alto. Le frecce spostano (oltre il bordo cambiano livello), l’interruttore accende o spegne. ${nOn} accese, ${nE} già usate dalla creazione automatica. Le stesse si cambiano anche dal Portale Admin.</p>
            ${rows}<div class="adm2-row"><button class="cc-btn" onclick="bbAdd()"><span class="msym">add</span>Aggiungi necessità</button></div>
            ${bbDoc && bbDoc.updatedAt ? `<p class="adm2-note">Ultima modifica ${esc(new Date(bbDoc.updatedAt).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}${bbDoc.by ? ' · ' + esc(String(bbDoc.by).split(' · ')[0]) : ''}</p>` : ''}`;
    }

    // ── Richieste automatiche (le stesse di Area coordinatore › Richieste) ──
    function adm2HtmlAuto() {
        if(typeof auListen === 'function') { auListen(); }
        if(typeof AU_TYPES === 'undefined' || !auCfg) return `<div class="cc-empty"><span class="msym">hourglass_top</span>Carico le automatiche…</div>`;
        const grp = (g, title) => `<div class="bb-grp" style="--lc:var(--primary)"><span class="material-icons-round">bolt</span>${title}</div>` + AU_TYPES.filter(T => T.g === g).map(T => {
            const on = T.k !== 'man' && auOn(T.t);
            return `<div class="bb-row ${on || T.k === 'man' ? '' : 'off'}"><span class="material-icons-round bb-ic">${T.i}</span><div class="bb-t"><b>${esc(T.l)}</b><small>${esc(T.d || (on ? 'Passa da sola nei turni.' : 'La inserisci tu.'))}</small></div>
                <div class="bb-act">${T.k === 'man' ? '<span class="bb-st">sempre a mano</span>' : `<label class="cc-switch"><input type="checkbox" ${on ? 'checked' : ''} onchange="adm2AuToggle('${T.t}',this.checked)"><span></span></label>`}</div></div>`; }).join('');
        return `<p class="adm2-note">Cosa può passare da solo nei turni e cosa no. Ogni volta che una richiesta passa da sola arriva la conferma al coordinatore, che può annullarla.</p>
            ${grp('rep', 'Reperibilità e cambi')}${grp('abs', 'Ferie e permessi')}${grp('man', 'Sempre a mano')}
            <div class="adm2-row"><button class="cc-btn" onclick="adm2Close();openCoordConsole('automatiche')"><span class="msym">history</span>Richieste da inserire e già passate</button></div>`;
    }
    async function adm2AuToggle(t, on) { await auToggle(t, on); adm2RenderSoon(); }
    if(typeof auAfterChange === 'function') { const _auAC = auAfterChange; auAfterChange = function() { _auAC.apply(this, arguments); if(adm2Tab === 'auto') adm2RenderSoon(); }; }

    // ── Accessi (13/12/2026, Mat): chi non lavora più e limite dei dispositivi per account ──
    let adm2AccOpen = new Set();
    function adm2AccToggle(n) { vibrate(); adm2AccOpen.has(n) ? adm2AccOpen.delete(n) : adm2AccOpen.add(n); adm2Render(); }
    function adm2HtmlAccessi() {
        if(typeof acctDevCfg !== 'function' || !ACCT_ENABLED) return `<p class="adm2-note">Gli account personali non sono attivi in questa app.</p>`;
        if(!acctLoaded) { acctServerLoad().then(adm2RenderSoon); return `<div class="cc-empty"><span class="msym">hourglass_top</span>Carico gli account…</div>`; }
        if(!admAcctDevs || Date.now() - admAcctDevAt > 60000) admAcctLoadDevs();
        const t = ACCT_TEAM, c = acctDevCfg(), devs = admAcctDevs || {}, lim = Date.now() - ACCT_DEV_DAYS * 864e5;
        const appName = k => ACCT_TEAMS[k] ? 'app ' + ACCT_TEAMS[k].many : 'app';
        const devsOf = n => (devs[t + '|' + n] || []).filter(d => d.site === ACCT_SITE && !acctOutOf(t, n)[d.id]);
        const counts = n => { const m = {}; devsOf(n).forEach(d => { if(!d.at || d.at.getTime() >= lim) m[d.app] = (m[d.app] || 0) + 1; }); return m; };
        const names = acctTeamNames(t).filter(n => !ACCT_PW_NAMES.includes(n));
        const act = names.filter(n => !acctLeft(t, n)), left = acctSortNames(Object.keys(acctMap(t)).filter(n => acctLeft(t, n)));
        const exempt = n => acctDevExempt({ team: t, name: n });
        const row = n => {
            const L = devsOf(n), cn = counts(n), over = !exempt(n) && Object.values(cn).some(v => v > c.max), op = adm2AccOpen.has(n);
            const devHtml = op ? `<div class="bb-full">${L.length ? L.map(d => `<div style="display:flex;align-items:center;gap:8px;padding:5px 0"><span class="material-icons-round" style="font-size:18px">${acctDevIco(d.dev)}</span><span style="flex:1;min-width:0">${esc(d.dev)} · ${esc(appName(d.app))}<br><small>${d.at ? 'ultimo uso ' + esc(acctDevWhen(d.at)) + (d.at.getTime() < lim ? ' · non conta (fermo da più di ' + ACCT_DEV_DAYS + ' giorni)' : '') : 'uso non registrato'}</small></span><button class="cc-btn sm" data-n="${esc(n)}" data-id="${esc(d.id)}" onclick="adm2AccKick(this.dataset.n,this.dataset.id)"><span class="msym">link_off</span>Togli</button></div>`).join('') : '<small>Nessun dispositivo collegato.</small>'}
                <div class="adm2-row"><button class="cc-btn sm danger" data-n="${esc(n)}" onclick="adm2AccLeft(this.dataset.n,true)"><span class="msym">person_off</span>Non lavora più: togli dall’accesso</button></div></div>` : '';
            return `<div class="bb-row ${op ? 'open' : ''}"><span class="material-icons-round bb-ic">person</span><div class="bb-t"><button class="bb-h" data-n="${esc(n)}" onclick="adm2AccToggle(this.dataset.n)"><span>${esc(n)}${acctFirst(t, n) ? ' <small>' + esc(acctFirst(t, n)) + '</small>' : ''}</span><span class="material-icons-round">${op ? 'expand_less' : 'expand_more'}</span></button>${devHtml}</div>
                <div class="bb-act"><span class="bb-st ${over ? '' : 'ok'}" title="Dispositivi collegati" style="${over ? 'background:#fee2e2;color:#b91c1c' : ''}"><span class="material-icons-round" style="font-size:14px;vertical-align:-2px">devices</span> ${Object.values(cn).reduce((x, y) => x + y, 0)}${exempt(n) ? ' · senza limite' : over ? ' · oltre il limite' : ''}</span></div></div>`;
        };
        const leftRow = n => { const r = acctRec(t, n).left || {}; return `<div class="bb-row off"><span class="material-icons-round bb-ic">person_off</span><div class="bb-t"><b>${esc(n)}</b><small>Tolto dall’accesso${r.at ? ' il ' + esc(acctDevWhen(r.at)) : ''}${r.by ? ' da ' + esc(r.by) : ''} · i turni passati restano</small></div><div class="bb-act"><button class="cc-btn sm primary" data-n="${esc(n)}" onclick="adm2AccLeft(this.dataset.n,false)"><span class="msym">person_add</span>Riattiva</button></div></div>`; };
        return `<p class="adm2-note">Chi <b>non lavora più</b> va tolto dall’accesso: sparisce da «Chi sta entrando?», esce da tutti i suoi dispositivi (anche i familiari) e non può più entrare. I suoi turni passati restano. Lo stesso lo chiede l’app quando nascondi un operatore in Area coordinatore › Operatori.</p>
            <div class="bb-grp" style="--lc:var(--primary)"><span class="material-icons-round">devices</span>Limite dispositivi per account</div>
            <div class="bb-row ${c.on ? '' : 'off'}"><span class="material-icons-round bb-ic">phonelink_lock</span><div class="bb-t"><b>Al massimo ${c.max} dispositiv${c.max === 1 ? 'o' : 'i'} per persona</b><small>Per esempio cellulare e computer, in ognuna delle due app. Non vale per Centrale 118, Guardiola, Pronto Soccorso, coordinatore, TESTER e familiari. Un dispositivo fermo da più di ${ACCT_DEV_DAYS} giorni non conta.</small>
                <div class="bb-liv">${[1, 2, 3, 4].map(m => `<button class="${c.max === m ? 'on' : ''}" style="--lc:var(--primary)" onclick="adm2AccCfg({max:${m}})">${m}</button>`).join('')}</div></div>
                <div class="bb-act"><label class="cc-switch"><input type="checkbox" ${c.on ? 'checked' : ''} onchange="adm2AccCfg({on:this.checked})"><span></span></label></div></div>
            <div class="bb-row ${c.on ? '' : 'off'}"><span class="material-icons-round bb-ic">swap_horiz</span><div class="bb-t"><b>Chi supera il limite scollega da solo uno dei suoi</b><small>${c.self ? 'Acceso: quando entra da un dispositivo nuovo vede i suoi e ne scollega uno (quello esce). Così se cambia telefono non deve chiamarti.' : 'Spento: chi supera il limite non entra finché non togli tu un suo dispositivo qui sotto.'}</small></div>
                <div class="bb-act"><label class="cc-switch"><input type="checkbox" ${c.self ? 'checked' : ''} onchange="adm2AccCfg({self:this.checked})"><span></span></label></div></div>
            <div class="bb-grp" style="--lc:#16a34a"><span class="material-icons-round">badge</span>Possono entrare (${act.length})<small>tocca un nome per i dispositivi</small></div>
            ${act.map(row).join('') || '<p class="adm2-note">Nessun nome.</p>'}
            ${left.length ? `<div class="bb-grp" style="--lc:#dc2626"><span class="material-icons-round">person_off</span>Non lavorano più (${left.length})</div>${left.map(leftRow).join('')}` : ''}
            <div class="adm2-row"><button class="cc-btn" onclick="admAcctLoadDevs(true)"><span class="msym">refresh</span>Rileggi i dispositivi</button></div>
            <p class="adm2-note">Da sapere: è un controllo dell’app, come le password personali. Ferma chi presta la propria password, non chi sa smontare una pagina web.</p>`;
    }
    async function adm2AccCfg(p) { vibrate(); try { await acctDevSetCfg(p); } catch(e) { ccToast('Non riesco a salvare: controlla la connessione'); } adm2Render(); }
    async function adm2AccKick(n, id) {
        if(!await ccConfirm('Togli il dispositivo', `Il dispositivo esce dall’account di ${n} alla prossima apertura. Per rientrare da lì servirà la sua password.`, 'Togli', 'danger')) return;
        try { await acctDevKick(ACCT_TEAM, n, id); ccToast('Dispositivo tolto'); } catch(e) { ccToast('Non riesco a salvare: controlla la connessione'); }
        adm2Render();
    }
    async function adm2AccLeft(n, on) {
        const ok = on ? await ccConfirm(`${n} non lavora più?`, `Sparisce da «Chi sta entrando?», esce da tutti i suoi dispositivi (anche i familiari) e non può più entrare. I turni passati restano. Puoi riattivarlo da qui quando vuoi.`, 'Togli dall’accesso', 'danger')
                      : await ccConfirm(`Riattivare ${n}?`, `Ricompare in «Chi sta entrando?» e rientra con la sua password.`, 'Riattiva');
        if(!ok) return;
        try { await acctSetLeft(ACCT_TEAM, n, on); adm2AccOpen.delete(n); ccToast(on ? `${n} tolto dall’accesso` : `${n} può di nuovo entrare`); } catch(e) { ccToast('Non riesco a salvare: controlla la connessione'); }
        adm2Render();
    }

    function adm2HtmlAltro() {
        return `<div class="bb-row"><span class="material-icons-round bb-ic">admin_panel_settings</span><div class="bb-t"><b>Pannello admin</b><small>Il pannello di sempre: accessi, errori, consumi, persone, copie, aspetto e testi.</small></div><div class="bb-act"><button class="cc-btn sm primary" onclick="adm2Close();openAdminPanel()">Apri</button></div></div>
            <div class="bb-grp" style="--lc:var(--primary)"><span class="material-icons-round">build</span>Strumenti<small>quelli tolti dal menu del coordinatore</small></div>
            ${CC_ADMIN_SECS.map(k => `<div class="bb-row"><span class="material-icons-round bb-ic">${{ bozza: 'event_note', ferie: 'beach_access', coppie: 'diversity_3', importa: 'upload_file', dati: 'shield', impostazioni: 'settings' }[k]}</span><div class="bb-t"><b>${esc(CC_SECTIONS[k].title)}</b><small>${esc(CC_SECTIONS[k].sub)}</small></div><div class="bb-act"><button class="cc-btn sm" onclick="adm2Close();openCoordConsole('${k}')">Apri</button></div></div>`).join('')}
            <div class="bb-grp" style="--lc:var(--primary)"><span class="material-icons-round">open_in_new</span>Vai a</div>
            <div class="bb-row"><span class="material-icons-round bb-ic">space_dashboard</span><div class="bb-t"><b>Area coordinatore</b><small>Panoramica, richieste, note, reperibilità, ore, operatori e storico.</small></div><div class="bb-act"><button class="cc-btn sm" onclick="adm2Close();openCoordConsole()">Apri</button></div></div>
            <div class="bb-row"><span class="material-icons-round bb-ic">open_in_new</span><div class="bb-t"><b>Portale Admin 118</b><small>Lo stesso elenco della Bibbia e le stesse richieste automatiche, per tutte e due le squadre.</small></div><div class="bb-act"><a class="cc-btn sm" href="https://centrale118rsm-code.github.io/Gestionale-Turni-118-rsm/" target="_blank" rel="noopener">Apri</a></div></div>
            <div class="adm2-row"><button class="cc-btn ghost" onclick="adm2Logout()"><span class="msym">logout</span>Esci dall’area admin</button></div>`;
    }

    // ═══ CREAZIONE AUTOMATICA ═══════════════════════════════════════════════
    const adm2Iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const adm2Date = iso => { const p = String(iso || '').split('-').map(Number); return p.length === 3 && p[0] ? new Date(p[0], p[1] - 1, p[2]) : null; };
    // tutti i giorni del calendario, compresi i mesi dell'anno dopo già presenti
    function draftDaysAll() {
        const out = [];
        for(let r = 1; r < finalData.length; r++) {
            const row = finalData[r], mi = MONTH_MAP[row[0].v], dn = parseInt(row[1].v); if(mi === undefined || isNaN(dn)) continue;
            const y = shiftRowYear(r); out.push({ rowIdx: r, month: row[0].v, monthIdx: mi, day: dn, date: new Date(y, mi, dn) });
        }
        return out;
    }
    function adm2Active() { return drivers.filter(d => !d.hidden && !(typeof isVirtualOperator === 'function' && isVirtualOperator(d.originalName)) && !(typeof TEST_OP !== 'undefined' && (d.originalName === TEST_OP || d.name === TEST_OP))); }
    // primo giorno (da domani) in cui qualcuno ha la casella vuota: da lì parte la generazione
    function adm2FirstEmpty() {
        const t = new Date(); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() + 1);
        const act = adm2Active(), days = draftDaysAll().filter(dd => dd.date >= t);
        const f = days.find(dd => act.some(d => draftCode(dd.rowIdx, d.idx) === ''));
        return f ? f.date : null;
    }
    function adm2LastDay() { const days = draftDaysAll(); return days.length ? days[days.length - 1].date : null; }
    function adm2Range() {
        const from = adm2Date(adm2Opts.from) || adm2FirstEmpty(); if(!from) return null;
        let to = adm2Opts.toMode === 'data' ? adm2Date(adm2Opts.to) : new Date(from.getFullYear() + (from.getMonth() === 11 ? 1 : 0), 11, 31);   // fine dell'anno del primo giorno da generare (se è dicembre, fine dell'anno dopo)
        const last = adm2LastDay(); if(to && last && to > last) to = last;
        if(!to || to < from) return null;
        return { from, to };
    }
    function adm2HtmlCrea() {
        const fe = adm2FirstEmpty(), last = adm2LastDay(), rg = adm2Range();
        const fmt = d => d ? d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '—';
        const r = adm2Last, line = (bbDoc && bbDoc.gen && bbDoc.gen.linea) || '';
        const viol = r && r.viol ? r.viol.filter(v => v.n) : [];
        return `<p class="adm2-note">Genera i turni dal primo giorno libero in poi, seguendo la Bibbia (prima le oro, poi le argento, poi le bronzo) e l’equità su tutto l’anno. ${bbOn('non-toccare') ? '<b>I turni già fatti non si toccano</b>: si riempiono solo le caselle vuote, e la <b style="color:#dc2626">linea rossa</b> segna dove comincia la parte generata.' : '<b style="color:#dc2626">Attenzione: “Non toccare i turni esistenti” è spenta nella Bibbia</b>, quindi si riscrivono anche i turni già messi (le assenze restano sempre).'}</p>
            <div class="adm2-box"><div class="adm2-f"><label>Dal giorno</label><input type="date" class="cc-input" value="${adm2Opts.from || (fe ? adm2Iso(fe) : '')}" onchange="adm2Opts.from=this.value;adm2RenderSoon()"><small>primo giorno libero: ${fmt(fe)}</small></div>
                <div class="adm2-f"><label>Fino a</label><div class="cc-seg"><button class="${adm2Opts.toMode === 'fine' ? 'active' : ''}" onclick="adm2Opts.toMode='fine';adm2Render()">Fine anno</button><button class="${adm2Opts.toMode === 'data' ? 'active' : ''}" onclick="adm2Opts.toMode='data';adm2Render()">Una data</button></div>
                ${adm2Opts.toMode === 'data' ? `<input type="date" class="cc-input" value="${adm2Opts.to}" ${last ? `max="${adm2Iso(last)}"` : ''} onchange="adm2Opts.to=this.value;adm2RenderSoon()">` : ''}<small>il calendario arriva fino a ${fmt(last)}</small></div>
                <div class="adm2-f"><label>Diurnisti</label><div class="cc-seg">${[['7h12', '7 h 12 · 2 riposi'], ['6h', '6 h · 1 riposo']].map(([k, l]) => `<button class="${((bbDoc && bbDoc.gen && bbDoc.gen.model) || adm2DefModel()) === k ? 'active' : ''}" onclick="adm2SetGen('model','${k}')">${l}</button>`).join('')}</div></div>
                <div class="adm2-f"><label>Ciclo dei turnisti</label><div class="cc-seg">${[['pmnsr', 'P›M›N›S›R'], ['mpnsr', 'M›P›N›S›R'], ['12h', '12 h']].map(([k, l]) => `<button class="${((bbDoc && bbDoc.gen && bbDoc.gen.turni) || 'pmnsr') === k ? 'active' : ''}" onclick="adm2SetGen('turni','${k}')">${l}</button>`).join('')}</div><small>lo stesso motore dell’app Test: equità su tutto l’anno, rotazione ogni 5 settimane, riposi a turno</small></div>
                <p class="adm2-sum">${rg ? `Periodo: <b>${fmt(rg.from)}</b> › <b>${fmt(rg.to)}</b> (${Math.round((rg.to - rg.from) / 864e5) + 1} giorni)` : '<b>Niente da generare</b> nel periodo scelto.'}</p>
                <div class="adm2-btns"><button class="cc-btn primary" ${rg && !adm2Busy ? '' : 'disabled'} onclick="adm2Generate('turn')"><span class="msym">autorenew</span>1 · Genera turnisti</button>
                <button class="cc-btn primary" ${rg && !adm2Busy ? '' : 'disabled'} onclick="adm2Generate('diur')"><span class="msym">wb_sunny</span>2 · Genera diurnisti</button>
                <button class="cc-btn" ${rg && !adm2Busy ? '' : 'disabled'} onclick="adm2Generate('all')"><span class="msym">auto_fix_high</span>Tutto insieme</button>
                <button class="cc-btn ghost" ${rg && !adm2Busy ? '' : 'disabled'} onclick="adm2Check()"><span class="msym">fact_check</span>Controlla con la Bibbia</button></div></div>
            ${r ? `<div class="adm2-box"><b>${esc(r.title)}</b>${r.n !== undefined ? `<p class="adm2-sum">${r.n} caselle ${r.check ? 'controllate' : 'scritte'}${r.swaps && r.swaps.length ? ` · ${r.swaps.length} cambi di blocco` : ''}${r.fixes ? ` · ${r.fixes} ritocchi per la Bibbia` : ''}</p>` : ''}
                ${r.swaps && r.swaps.length ? `<p class="adm2-note">${r.swaps.map(s => `${esc((getDriverByIdx(s.outIdx) || {}).name || '')} esce, entra ${esc((getDriverByIdx(s.inIdx) || {}).name || '')} (${esc(s.date.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }))})`).join(' · ')}</p>` : ''}
                ${r.noPattern && r.noPattern.length ? `<p class="adm2-note"><b>Attenzione:</b> ${r.noPattern.map(esc).join(', ')}</p>` : ''}
                ${viol.length ? `<div class="adm2-viol">${viol.map(v => `<div style="--lc:${BB_LIV[v.liv].c}"><span>${esc(v.t)}</span><b>${v.n}</b>${v.ex ? `<small>${esc(v.ex)}</small>` : ''}</div>`).join('')}</div>` : `<p class="adm2-ok"><span class="material-icons-round">verified</span>Tutte le necessità controllate sono rispettate.</p>`}
                ${r.check ? '' : `<p class="adm2-note">Non è ancora salvato: guardalo nel calendario qui sotto, ritoccalo con la ruota, poi <b>Salva</b> nella barra in basso. Con <b>Annulla</b> torna com’era.</p>
                <div class="adm2-btns"><button class="cc-btn" onclick="coordUndo();adm2Last=null;adm2LinePending='';adm2LineApply();adm2Render()"><span class="msym">undo</span>Annulla la generazione</button><button class="cc-btn primary" onclick="saveAllPendingChanges()"><span class="msym">save</span>Salva</button></div>`}</div>` : ''}
            ${line ? `<p class="adm2-note"><span style="color:#dc2626">━━</span> Linea rossa: i turni dal ${esc(adm2Date(line).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }))} sono stati generati in automatico. <button class="cc-link" onclick="adm2LineClear()">Togli la linea</button></p>` : ''}
            ${line || adm2Opts.from ? `<div class="adm2-btns"><button class="cc-btn" ${adm2Busy ? 'disabled' : ''} onclick="adm2Redo()"><span class="msym">restart_alt</span>${line ? 'Rifai i turni sotto la linea rossa' : 'Rifai i turni dal giorno scelto'}</button></div>
            <p class="adm2-note">Cancella solo mattine, pomeriggi, notti, smonti e riposi ${line ? 'dalla linea rossa' : 'dal giorno scelto'} in poi (ferie e assenze restano) e li genera di nuovo con la Bibbia di adesso. Niente è salvato finché non premi Salva.</p>` : ''}`;
    }
    async function adm2LineClear() { adm2LinePending = ''; try { await bbRef().set({ gen: { linea: '', lineaAt: new Date().toISOString(), lineaBy: whoAmI() } }, { merge: true }); } catch(e) { ccToast('Non salvato: ' + (e.code || e.message), true); } }

    // ── Bibbia applicata: controllo e ritocchi (solo caselle dei diurnisti appena generate) ──
    const BB_CHECKS = ['copertura', 'riposo-smonto', 'max7', 'mrp', 'dopo-smonto', 'festivo', 'max2', 'accorpati', 'domeniche', 'riposo-extra'];
    const isWork = c => ['M', 'P', 'N', 'SM', 'M+N', 'm', 'p'].includes(c) || (!!c && !!customCodes[c] && customCodes[c].kind === 'work');
    const isMorn = c => c === 'M' || c === 'm' || c === 'M+N', isAft = c => c === 'P' || c === 'p';
    const isRestC = c => c === 'R' || c === 'r';
    function adm2Holiday(dt) { try { const H = dt.getFullYear() === SHIFT_YEAR ? HOLIDAYS : holidaysFor(dt.getFullYear()); return !!H[`${dt.getMonth()}-${dt.getDate()}`]; } catch(e) { return false; } }
    // M: { act, days(range), hist(14 giorni prima), fin[idx][k], wr[idx][k] (scrivibile), base[idx] (domeniche libere da inizio anno) }
    function bbModel(rng, plan) {
        const all = draftDaysAll(), act = adm2Active();
        const days = all.filter(dd => dd.date >= rng.from && dd.date <= rng.to), i0 = all.indexOf(days[0]);
        const hist = all.slice(Math.max(0, i0 - 14), i0), y0 = new Date(rng.from.getFullYear(), 0, 1);
        const onlyEmpty = bbOn('non-toccare');
        const M = { act, days, hist, fin: {}, cur: {}, wr: {}, hc: {}, base: {} };
        const pm = {}; (plan ? plan.changes : []).forEach(c => { pm[c.row + '|' + c.col] = c.v === 'S' ? 'SM' : c.v; });
        act.forEach(d => {
            M.cur[d.idx] = days.map(dd => draftCode(dd.rowIdx, d.idx));
            M.fin[d.idx] = days.map((dd, k) => pm[dd.rowIdx + '|' + d.idx] || M.cur[d.idx][k]);
            M.wr[d.idx] = days.map((dd, k) => { const c = M.cur[d.idx][k]; return plan ? (c !== 'ABS' && (!c || !onlyEmpty)) : false; });
            M.hc[d.idx] = hist.map(dd => draftCode(dd.rowIdx, d.idx));
            M.base[d.idx] = all.filter(dd => dd.date >= y0 && dd.date < rng.from && dd.date.getDay() === 0).reduce((a, dd) => a + (isWork(draftCode(dd.rowIdx, d.idx)) ? 0 : 1), 0);   // Mat 12/12: la domenica di smonto non è libera
        });
        M.nNeed = adm2Nights(); M.nf = new Set();
        M.hol = days.map(dd => adm2Holiday(dd.date)); M.sun = days.map(dd => dd.date.getDay() === 0);
        // ore (Mat 12/12: circa 36 a settimana, saldo fra −7 e +7): minuti di ogni codice, saldo di partenza da inizio anno
        M.dm = days.map(dd => ({ m: bbRangeMin(diurniSched('m', dd.date)), p: bbRangeMin(diurniSched('p', dd.date)) }));
        M.am = {}; M.s0 = {}; M.dayDue = {};
        act.forEach(d => {
            const wh = (typeof getContractHours === 'function' ? getContractHours(d.idx) : 36) * 60; M.dayDue[d.idx] = wh / 7;
            M.am[d.idx] = days.map((dd, k) => M.cur[d.idx][k] === 'ABS' ? bbDayMin(dd.rowIdx, d.idx) : 0);
            // saldo di partenza: dall'inizio dell'anno (o dal primo giorno in servizio), al massimo ±14 h
            const pre = all.filter(dd => dd.date >= y0 && dd.date < rng.from), f0 = pre.findIndex(dd => draftCode(dd.rowIdx, d.idx));
            M.s0[d.idx] = f0 < 0 ? 0 : Math.max(-840, Math.min(840, pre.slice(f0).reduce((a, dd) => a + bbDayMin(dd.rowIdx, d.idx) - wh / 7, 0)));
        });
        M.week = days.map(dd => { const m = new Date(dd.date); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return adm2Iso(m); });
        return M;
    }
    function bbRangeMin(t) { try { return t && t !== 'RIPOSO' ? minutesFromRange(t) : 0; } catch(e) { return 0; } }
    function bbDayMin(r, idx) { try { return computeDayInfo(r, idx).minutes || 0; } catch(e) { return 0; } }
    const BB_UMIN = {}; function bbUpMin(c) { if(!(c in BB_UMIN)) BB_UMIN[c] = c === 'M+N' ? bbRangeMin(SCHEDULE.M) + bbRangeMin(SCHEDULE.N) : bbRangeMin(SCHEDULE[c === 'S' ? 'SM' : c]); return BB_UMIN[c]; }
    function bbCodeMin(M, idx, k, c) { if(c === 'ABS') return M.am[idx][k]; if(c === 'm' || c === 'p') return M.dm[k][c]; if(!c || isRestC(c)) return 0; if(customCodes[c]) { try { return customMinutes(customCodes[c]); } catch(e) { return 0; } } return bbUpMin(c); }
    // saldo ore della persona giorno per giorno; alla fine di ogni settimana conta quanto esce da ±7 h (a quarti d'ora)
    function bbSaldo(M, idx, out) {
        let run = M.s0[idx], pen = 0; const F = M.fin[idx], due = M.dayDue[idx];
        for(let k = 0; k < F.length; k++) { run += bbCodeMin(M, idx, k, F[k]) - due;
            if(M.sun[k] || k === F.length - 1) { const o = Math.abs(run) - 420; if(o > 0) pen += Math.ceil(o / 15); if(out) out.push(run); } }
        return pen;
    }
    // violazioni di una persona per ogni controllo (indici di BB_CHECKS); ex = primo esempio
    function bbPerson(M, idx, ex) {
        const v = new Array(BB_CHECKS.length).fill(0), H = M.hc[idx], F = M.fin[idx], S = H.concat(F), o = H.length;
        const note = (i, k) => { if(ex && !ex[i]) ex[i] = (getDriverByIdx(idx) || {}).name + ' ' + M.days[k].date.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }); };
        let streak = 0, mr = 0, af = 0;
        for(let j = 0; j < S.length; j++) {
            const c = S[j], k = j - o;
            streak = isWork(c) ? streak + 1 : 0; mr = isMorn(c) ? mr + 1 : 0; af = isAft(c) ? af + 1 : 0;
            if(k < 0) continue;
            const p = S[j - 1] || '', p2 = S[j - 2] || '', n = S[j + 1];
            if(p === 'SM' && c && !isRestC(c) && c !== 'ABS') { v[1]++; note(1, k); }
            if(streak > 7) { v[2]++; note(2, k); }
            if(c === 'r') { if(isAft(p)) { v[3]++; note(3, k); } if(n !== undefined && isMorn(n)) { v[3]++; note(3, k); } }
            if(p2 === 'SM' && p === 'R' && (c === 'm' || c === 'p')) { v[4]++; note(4, k); }
            if(c === 'r' && M.hol[k]) { v[5]++; note(5, k); }
            if(mr > 2 || af > 2) { v[6]++; note(6, k); }
        }
        const wk = {}; F.forEach((c, k) => { const w = M.week[k]; wk[w] = wk[w] || { b: 0, prev: false }; const isr = c === 'r'; if(isr && !wk[w].prev) wk[w].b++; wk[w].prev = isr; });
        Object.values(wk).forEach(x => { if(x.b > 1) v[7] += x.b - 1; });
        v[9] = bbSaldo(M, idx);
        return v;
    }
    function bbSundays(M, idx) { let n = M.base[idx]; M.fin[idx].forEach((c, k) => { if(M.sun[k] && !isWork(c)) n++; }); return n; }
    function bbCov(M, k) { let m = 0, p = 0, n = 0; M.act.forEach(d => { const c = M.fin[d.idx][k]; if(isMorn(c)) m++; if(isAft(c)) p++; if(c === 'N' || c === 'M+N') n++; }); return Math.max(0, coverageMin.M - m) + Math.max(0, coverageMin.P - p) + Math.max(0, (M.nNeed || coverageMin.N) - n); }
    function bbEval(M, cache, ex) {
        const tot = new Array(BB_CHECKS.length).fill(0);
        M.act.forEach(d => { const v = cache ? cache.p[d.idx] : bbPerson(M, d.idx, ex); v.forEach((x, i) => tot[i] += x); });
        tot[0] = cache ? cache.cov.reduce((a, x) => a + x, 0) : M.days.reduce((a, dd, k) => a + bbCov(M, k), 0);
        const su = M.act.map(d => bbSundays(M, d.idx)), mean = su.reduce((a, x) => a + x, 0) / (su.length || 1);
        tot[8] = Math.round(su.reduce((a, x) => a + (x - mean) * (x - mean), 0) * 10);
        tot.push(cache && cache.bal ? cache.bal.reduce((a, x) => a + x, 0) : M.days.reduce((a, dd, k) => a + bbBal(M, k), 0));   // ultimo: mattine e pomeriggi pari (Mat 12/12)
        return tot;
    }
    // ordine dei controlli secondo la classifica (solo quelli accesi)
    function bbOrder() { return bbList().filter(x => x.on && BB_CHECKS.includes(x.id === 'equita365' ? '' : x.id)).map(x => BB_CHECKS.indexOf(x.id)); }
    function bbBetter(a, b, ord) { for(const i of ord) { if(a[i] < b[i]) return true; if(a[i] > b[i]) return false; } const L = BB_CHECKS.length; return a[L] !== undefined && b[L] !== undefined && a[L] < b[L]; }
    // squilibrio fra mattine e pomeriggi di un giorno (conta solo a parità di tutto il resto)
    function bbBal(M, k) { let m = 0, p = 0; M.act.forEach(d => { const c = M.fin[d.idx][k]; if(isMorn(c)) m++; if(isAft(c)) p++; }); return (m - p) * (m - p); }
    const BB_TIME = 6000;
    function bbImprove(M) {
        const ord = bbOrder(); if(!ord.length) return 0;
        const cache = { p: {}, cov: M.days.map((dd, k) => bbCov(M, k)), bal: M.days.map((dd, k) => bbBal(M, k)) }; M.act.forEach(d => cache.p[d.idx] = bbPerson(M, d.idx));
        let best = bbEval(M, cache), fixes = 0; const t0 = Date.now();
        const dz = M.act.filter(d => M.wr[d.idx].some((w, k) => w && /^[mpr]$/.test(M.fin[d.idx][k])));
        const ok = (idx, k) => M.wr[idx][k] && /^[mpr]$/.test(M.fin[idx][k]);
        const tryMove = (cells, need) => {   // cells: [[idx,k,newCode],...]; need = controllo che deve migliorare per forza
            const old = cells.map(([i, k]) => M.fin[i][k]); cells.forEach(([i, k, c]) => M.fin[i][k] = c);
            const ps = [...new Set(cells.map(x => x[0]))], ks = [...new Set(cells.map(x => x[1]))];
            const oldP = ps.map(i => cache.p[i]), oldC = ks.map(k => cache.cov[k]), oldB = ks.map(k => cache.bal[k]);
            ps.forEach(i => cache.p[i] = bbPerson(M, i)); ks.forEach(k => { cache.cov[k] = bbCov(M, k); cache.bal[k] = bbBal(M, k); });
            const v = bbEval(M, cache);
            if(need === undefined ? bbBetter(v, best, ord) : (v[need] < best[need] && !bbBetter(best, v, ord))) { best = v; fixes++; return true; }
            cells.forEach(([i, k], j) => M.fin[i][k] = old[j]); ps.forEach((i, j) => cache.p[i] = oldP[j]); ks.forEach((k, j) => { cache.cov[k] = oldC[j]; cache.bal[k] = oldB[j]; });
            return false;
        };
        const byWeek = {}; M.days.forEach((dd, k) => (byWeek[M.week[k]] = byWeek[M.week[k]] || []).push(k));
        for(let pass = 0; pass < 40 && Date.now() - t0 < BB_TIME; pass++) {
            let moved = false;
            Object.values(byWeek).forEach(ks => {
                if(Date.now() - t0 > BB_TIME) return;
                dz.forEach(a => ks.forEach(k => { const c = M.fin[a.idx][k];   // un diurnista passa da mattina a pomeriggio o al contrario
                    if(ok(a.idx, k) && c !== 'r' && tryMove([[a.idx, k, c === 'm' ? 'p' : 'm']])) moved = true; }));
                dz.forEach(a => {   // un diurnista sposta un suo riposo o turno nella stessa settimana
                    for(let x = 0; x < ks.length; x++) for(let y = x + 1; y < ks.length; y++) { const k1 = ks[x], k2 = ks[y];
                        if(ok(a.idx, k1) && ok(a.idx, k2) && M.fin[a.idx][k1] !== M.fin[a.idx][k2] && tryMove([[a.idx, k1, M.fin[a.idx][k2]], [a.idx, k2, M.fin[a.idx][k1]]])) moved = true; }
                });
                for(let ai = 0; ai < dz.length; ai++) for(let bi = ai + 1; bi < dz.length; bi++) { const a = dz[ai].idx, b = dz[bi].idx;
                    ks.forEach(k => { if(ok(a, k) && ok(b, k) && M.fin[a][k] !== M.fin[b][k] && M.fin[a][k] !== 'r' && M.fin[b][k] !== 'r' && tryMove([[a, k, M.fin[b][k]], [b, k, M.fin[a][k]]])) moved = true; });   // mattina ↔ pomeriggio fra due diurnisti
                    for(let x = 0; x < ks.length; x++) for(let y = 0; y < ks.length; y++) { if(x === y) continue; const k1 = ks[x], k2 = ks[y];   // si scambiano un riposo (stessi giorni di lavoro a settimana)
                        if(ok(a, k1) && ok(b, k1) && ok(a, k2) && ok(b, k2) && M.fin[a][k1] === 'r' && M.fin[b][k1] !== 'r' && M.fin[a][k2] !== 'r' && M.fin[b][k2] === 'r'
                            && tryMove([[a, k1, M.fin[b][k1]], [b, k1, 'r'], [a, k2, 'r'], [b, k2, M.fin[a][k2]]])) moved = true; }
                }
            });
            // ore: a chi esce da ±7 si toglie o si aggiunge un riposo (Mat: riposo extra a +7, via un riposo a −7)
            if(ord.includes(9)) dz.forEach(a => { if(Date.now() - t0 > BB_TIME || !cache.p[a.idx][9]) return;
                const runs = []; bbSaldo(M, a.idx, runs); const hi = runs.some(x => x > 420), lo = runs.some(x => x < -420);
                M.days.forEach((dd, k) => { if(!ok(a.idx, k)) return; const c = M.fin[a.idx][k];
                    if(lo && c === 'r') { if(tryMove([[a.idx, k, 'p']], 9) || tryMove([[a.idx, k, 'm']], 9)) moved = true; }
                    else if(hi && c !== 'r' && !M.sun[k]) { if(tryMove([[a.idx, k, 'r']], 9)) moved = true; } }); });
            if(!moved) break;
        }
        return fixes;
    }
    function bbReport(M) {
        const ex = {}, tot = bbEval(M, null, ex), L = bbList();
        if(!ex[0]) M.days.some((dd, k) => { if(bbCov(M, k)) { ex[0] = dd.date.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }); return true; } return false; });
        const su = M.act.map(d => ({ n: (getDriverByIdx(d.idx) || {}).name, s: bbSundays(M, d.idx) })).sort((a, b) => a.s - b.s);
        if(su.length) ex[8] = `da ${su[0].s} (${su[0].n}) a ${su[su.length - 1].s} (${su[su.length - 1].n}) domeniche libere nell’anno`;
        let outW = 0; const fin = M.act.map(d => { const r = []; bbSaldo(M, d.idx, r); outW += r.filter(x => Math.abs(x) > 420).length; return { n: (getDriverByIdx(d.idx) || {}).name, s: r.length ? r[r.length - 1] / 60 : 0 }; }).sort((a, b) => a.s - b.s);
        const hh = x => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1).replace('.', ',') + ' h';
        if(fin.length) ex[9] = `saldo a fine periodo da ${hh(fin[0].s)} (${fin[0].n}) a ${hh(fin[fin.length - 1].s)} (${fin[fin.length - 1].n})`;
        return L.filter(x => x.on && BB_CHECKS.includes(x.id)).map(x => { const i = BB_CHECKS.indexOf(x.id);
            return { id: x.id, t: x.t, liv: x.liv, n: x.id === 'domeniche' ? (su.length && su[su.length - 1].s - su[0].s > 1 ? su[su.length - 1].s - su[0].s : 0) : x.id === 'riposo-extra' ? outW : tot[i], ex: ex[i] || '' }; });
    }
    // ── motore di Test_Turni (GTEngine): legge tutto il calendario, rifà l'anno e da lì si prendono
    //    solo le caselle vuote del periodo scelto ──
    // diurnisti: 6 h al giorno se l'orario dell'app per la mattina è di 6 h (autisti dal 5/10/2026, infermieri dall'1/10/2026)
    function adm2ModelAt(dt) { try { const m = bbRangeMin(diurniSched('m', dt)); return m && m <= 370 ? '6h' : '7h12'; } catch(e) { return '6h'; } }
    function adm2DefModel() { const r = adm2Range(); return adm2ModelAt(r ? r.from : new Date()); }
    function adm2GenOpts() {
        const g = (bbDoc && bbDoc.gen) || {}, rules = {};
        BB_CAT.forEach(c => { if(c.g) rules[c.g] = bbOn(c.id); });
        rules.eqFest = bbOn('domeniche') || bbOn('festivi-media');
        rules.balance = bbOn('riposo-extra');
        rules.noFestRest = bbOn('festivo');
        rules.sunEq = bbOn('domeniche');
        return GTEngine.mergeOpts({ model: g.model || adm2DefModel(), turni: g.turni || 'pmnsr', nights: Math.max(1, Math.min(2, coverageMin.N || 1)), covM: coverageMin.M, covP: coverageMin.P, maxFerie: 2, maxRun: bbOn('max7') ? 7 : 6, lookAhead: true, rules });
    }
    // notti a persona al giorno: il minimo dell'app o il numero più frequente nei 36 giorni prima dei turni nuovi (infermieri: 3)
    function adm2Nights() {
        const fe = adm2FirstEmpty(), act = adm2Active(), f = {};
        draftDaysAll().filter(dd => !fe || (dd.date < fe && (fe - dd.date) < 36 * 864e5)).forEach(dd => { let n = 0; act.forEach(d => { const c = draftCode(dd.rowIdx, d.idx); if(c === 'N' || c === 'M+N') n++; }); f[n] = (f[n] || 0) + 1; });
        let mo = 0, best = -1; Object.keys(f).forEach(n => { if(f[n] > best || (f[n] === best && +n > mo)) { best = f[n]; mo = +n; } });
        return Math.min(5, Math.max(coverageMin.N || 1, mo));
    }
    // notti ancora scoperte dopo il motore: un diurnista dal riposo o dal pomeriggio fa la notte; solo se proprio
    // non c'è nessuno, chi è di mattina fa mattina + notte (Mat 12/12). Poi smonto e riposo.
    function bbNightFix(M, need) {
        let n = 0; const L = M.days.length, isN = c => c === 'N' || c === 'M+N', mn = {};
        const cnt = (k, re) => M.act.filter(x => re.test(M.fin[x.idx][k])).length;
        for(let k = 0; k < L; k++) {
            let have = M.act.filter(d => isN(M.fin[d.idx][k])).length, guard = 0;
            while(have < need && guard++ < 5) {
                let best = null;
                M.act.forEach(d => { const F = M.fin[d.idx], W = M.wr[d.idx], c = F[k];
                    if(!W[k] || !/^[mprMPR]$/.test(c)) return;
                    const pv = k > 0 ? F[k - 1] : (M.hc[d.idx][M.hc[d.idx].length - 1] || ''); if(isN(pv) || pv === 'SM' || pv === 'S') return;
                    // il giorno dopo diventa smonto: meglio se era un riposo o un turno da diurnista; un turno da turnista solo se resta coperto
                    let extra = 0; if(k + 1 < L) { const nx = F[k + 1];
                        if(!M.wr[d.idx][k + 1]) return;
                        if(/^[mpr]$/.test(nx)) extra = 0; else if(nx === 'R') extra = 3000;
                        else if(nx === 'M' && cnt(k + 1, /^(M|m|M\+N)$/) > coverageMin.M) extra = 5000;
                        else if(nx === 'P' && cnt(k + 1, /^(P|p)$/) > coverageMin.P) extra = 5000;
                        else return; }
                    if(/^[pP]$/.test(c) && cnt(k, /^(P|p)$/) <= coverageMin.P) return;
                    if(c === 'R' && !/^[mpr]$/.test(F[k + 1] || 'r')) return;
                    // mattina+notte solo se non c'è altro, e a turno fra le persone (Mat 12/12)
                    const mnN = mn[d.idx] || 0, cost = extra + (/^[rR]$/.test(c) ? 0 : /^[pP]$/.test(c) ? 100 : 1000 + 2000 * mnN) + F.filter(isN).length;
                    if(!best || cost < best.cost) best = { d, cost, c }; });
                if(!best) break;
                const F = M.fin[best.d.idx], ix = best.d.idx, isM = /^[mM]$/.test(best.c); F[k] = isM ? 'M+N' : 'N'; M.nf.add(ix + '|' + k);
                if(isM) mn[ix] = (mn[ix] || 0) + 1;
                if(k + 1 < L) { F[k + 1] = 'SM'; M.nf.add(ix + '|' + (k + 1)); }
                if(k + 2 < L && M.wr[ix][k + 2] && /^[mp]$/.test(F[k + 2])) F[k + 2] = 'r';
                have++; n++;
            }
        }
        return n;
    }
    async function adm2SetGen(k, v) { vibrate(); bbDoc = Object.assign({}, bbDoc || {}); bbDoc.gen = Object.assign({}, bbDoc.gen || {}, { [k]: v }); adm2Render();
        try { await bbRef().set({ gen: { [k]: v }, updatedAt: new Date().toISOString(), by: whoAmI() }, { merge: true }); } catch(e) { ccToast('Non salvato: ' + (e.code || e.message), true); } }
    function adm2EnginePlan(rg) {
        const act = adm2Active(), all = draftDaysAll(), keep = bbOn('non-toccare'), hist = {};
        const fromIso = adm2Iso(rg.from), toIso = adm2Iso(rg.to);
        all.forEach(dd => {
            const iso = adm2Iso(dd.date), h = {};
            act.forEach(d => {
                let c = draftCode(dd.rowIdx, d.idx); if(!c) return;
                if(c === 'ABS') { h[d.originalName] = { v: '', sub: String(((finalData[dd.rowIdx] || [])[d.idx] || {}).subV || '').trim().toLowerCase() || 'x' }; return; }
                if(!keep && iso >= fromIso && iso <= toIso) return;   // "non toccare" spenta: nel periodo si rifà anche quello che c'è
                h[d.originalName] = { v: c === 'SM' ? 'S' : c, sub: '' };
            });
            hist[iso] = h;
        });
        const ops = act.map(d => ({ id: d.originalName, name: d.name })), opts = adm2GenOpts(), plans = [], planOf = {};
        // l'orario dei diurnisti può cambiare durante l'anno (autisti: 6 h fino al 31/1/2027, poi 7 h 12): un pezzo per ogni orario
        const fixedModel = !!((bbDoc && bbDoc.gen) || {}).model;
        for(let y = rg.from.getFullYear(); y <= rg.to.getFullYear(); y++) {
            const segs = []; for(let d = new Date(y, 0, 1, 12); d.getFullYear() === y; d.setDate(d.getDate() + 1)) {
                const mo = fixedModel ? opts.model : adm2ModelAt(d), iso = adm2Iso(d);
                if(!segs.length || segs[segs.length - 1].mo !== mo) segs.push({ mo, a: iso, b: iso }); else segs[segs.length - 1].b = iso; }
            segs.forEach(sg => {
                const P = GTEngine.generate({ year: y, ops, hist, histRep: {}, holidays: holidaysFor(y), opts: Object.assign({}, opts, { model: sg.mo }), extraAbs: [] });
                plans.push(P);
                Object.keys(P.cells).forEach(iso => { if(iso < sg.a || iso > sg.b) return; planOf[iso] = P; if(hist[iso] && Object.keys(hist[iso]).length >= ops.length) return; hist[iso] = hist[iso] || {};
                    Object.keys(P.cells[iso]).forEach(id => { const c = P.cells[iso][id]; if(c && !c.off && (c.v || c.sub) && !hist[iso][id]) hist[iso][id] = { v: c.v, sub: c.sub, gen: true }; }); });
            });
        }
        // le caselle da scrivere: solo quelle che il motore ha messo lui, nel periodo scelto
        const changes = [], byId = {}; act.forEach(d => byId[d.originalName] = d);
        all.forEach(dd => { const iso = adm2Iso(dd.date); if(iso < fromIso || iso > toIso) return;
            const P = planOf[iso]; if(!P) return;
            act.forEach(d => { const c = P.cells[iso][d.originalName]; if(!c || c.off || c.sub || !c.v || c.fixed) return;
                const cur = draftCode(dd.rowIdx, d.idx); if(cur === 'ABS' || (keep && cur)) return;
                changes.push({ row: dd.rowIdx, col: d.idx, v: c.v }); }); });
        const swaps = [], issues = [];
        plans.forEach(P => { (P.swaps || []).forEach(x => { if(planOf[x.iso] === P && x.iso >= fromIso && x.iso <= toIso && byId[x.out] && byId[x.in]) swaps.push({ outIdx: byId[x.out].idx, inIdx: byId[x.in].idx, date: adm2Date(x.iso) }); });
            (P.issues || []).forEach(x => { if(planOf[x.iso] === P && x.iso >= fromIso && x.iso <= toIso && x.kind !== 'rep') issues.push(adm2Date(x.iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) + ': ' + x.text); }); });
        return { changes, swaps, noPattern: issues.slice(0, 12).concat(issues.length > 12 ? ['e altri ' + (issues.length - 12)] : []) };
    }
    // Mat 12/12: rifare da capo la parte generata (sotto la linea rossa) con le regole nuove
    async function adm2Redo() {
        if(adm2Busy) return;
        const line = adm2Date((bbDoc && bbDoc.gen && bbDoc.gen.linea) || '') || adm2Date(adm2Opts.from || ''); if(!line) { ccToast('Scegli prima «Dal giorno».', true); return; }
        if(typeof fbMonthsReady === 'function' && !fbMonthsReady()) { ccToast('Aspetta che arrivino tutti i mesi dei turni.', true); return; }
        const t = new Date(); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() + 1);
        const from = line > t ? line : t;
        adm2Opts.from = adm2Iso(from); const rg = adm2Range(); if(!rg) { ccToast('Niente da rifare.', true); return; }
        const ok = await ccConfirm('Rifare i turni sotto la linea rossa?', `Dal ${from.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })} al ${rg.to.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })} si cancellano mattine, pomeriggi, notti, smonti e riposi e si generano di nuovo. Ferie e assenze restano. Puoi ancora annullare prima di salvare.`, 'Rifai', 'solid-danger');
        if(!ok) return;
        const entries = [], keys = [], act = adm2Active();
        draftDaysAll().filter(dd => dd.date >= rg.from && dd.date <= rg.to).forEach(dd => act.forEach(d => {
            const c = draftCode(dd.rowIdx, d.idx); if(!/^(M|P|N|SM|R|m|p|r|M\+N)$/.test(c)) return;
            const key = cellKey(dd.rowIdx, d.idx), cell = finalData[dd.rowIdx][d.idx] || {}, next = { v: '', subV: cell.subV || '' };
            const prev = setOverride(key, next); entries.push({ key, prev, next }); keys.push(key);
        }));
        if(!entries.length) { ccToast('Niente da rifare.', true); return; }
        if(!coordEditModeActive) toggleCoordEditMode(true);
        afterCoordChange(keys);
        return adm2Generate('all', entries);
    }
    async function adm2Generate(which, pre) {
        if(adm2Busy) return;
        if(typeof isViewingArchive === 'function' && isViewingArchive()) { ccToast('Anno archiviato: non si può modificare.', true); return; }
        if(typeof fbMonthsReady === 'function' && !fbMonthsReady()) { ccToast('Aspetta che arrivino tutti i mesi dei turni.', true); return; }
        if(typeof GTEngine === 'undefined') { ccToast('Il motore dei turni non è caricato: ricarica l’app.', true); return; }
        const rg = adm2Range(); if(!rg) { ccToast('Niente da generare nel periodo scelto.', true); return; }
        adm2Busy = true; adm2Last = { title: 'Sto generando…' }; adm2Render();
        await new Promise(r => setTimeout(r, 30));
        try {
            const t0 = performance.now(), plan = adm2EnginePlan(rg);
            const M = bbModel(rg, plan), nfix = which === 'turn' ? 0 : bbNightFix(M, adm2Nights()), fixes = which === 'turn' ? 0 : bbImprove(M) + nfix;
            const changes = [];
            M.act.forEach(d => M.days.forEach((dd, k) => {
                if(!M.wr[d.idx][k]) return; let c = M.fin[d.idx][k]; if(!c || c === M.cur[d.idx][k]) return;
                const up = !/^[mpr]$/.test(c) && !M.nf.has(d.idx + '|' + k); if((which === 'turn' && !up) || (which === 'diur' && up)) return;
                if(c === 'SM') c = 'S';
                changes.push({ row: dd.rowIdx, col: d.idx, v: c });
            }));
            if(!changes.length && pre && pre.length) pushUndo({ entries: pre });
            if(!changes.length) { adm2Last = { title: which === 'turn' ? 'Nessun turnista da aggiungere' : which === 'diur' ? 'Nessun diurnista da aggiungere' : 'Niente da riempire', n: 0, viol: bbReport(M), check: true, noPattern: plan.noPattern }; return; }
            if(!coordEditModeActive) toggleCoordEditMode(true);
            const preBy = {}; (pre || []).forEach(en => preBy[en.key] = en);
            const entries = [], keys = [];
            changes.forEach(ch => { const key = cellKey(ch.row, ch.col), next = { v: ch.v, subV: '' }; let prev = setOverride(key, next);
                if(preBy[key]) { prev = preBy[key].prev; delete preBy[key]; }   // casella cancellata da «Rifai»: annullando torna com'era prima
                entries.push({ key, prev, next }); keys.push(key); });
            Object.values(preBy).forEach(en => entries.push(en));
            pushUndo({ entries }); afterCoordChange(keys);
            const M2 = bbModel(rg, null);   // il calendario come è adesso, con le caselle generate
            adm2Last = { title: { turn: 'Turnisti generati', diur: 'Diurnisti generati', all: 'Turni generati' }[which] + ` in ${Math.round(performance.now() - t0)} ms`, n: changes.length, swaps: which === 'diur' ? [] : plan.swaps, noPattern: plan.noPattern, fixes, viol: bbReport(M2) };
            if(bbOn('non-toccare')) {
                const first = adm2Iso(rg.from), cur = (bbDoc && bbDoc.gen && bbDoc.gen.linea) || '';
                if(!cur || first < cur || adm2RowOf(cur) < 0) { adm2LinePending = first; adm2LineApply(); bbRef().set({ gen: { linea: first, lineaAt: new Date().toISOString(), lineaBy: whoAmI() } }, { merge: true }).catch(e => console.warn(e)); }
            }
            ccToast(`${changes.length} caselle generate: controllale nel calendario, poi Salva.`);
            try { const tr = document.querySelector(`#table-body tr[data-row="${adm2RowOf(adm2Iso(rg.from))}"]`); if(tr) tr.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch(e) {}
        } catch(e) { console.error(e); ccToast('Generazione non riuscita: ' + (e.message || e), true); adm2Last = null; }
        finally { adm2Busy = false; adm2Render(); }
    }
    function adm2Check() {
        const rg = adm2Range(); if(!rg) return;
        const M = bbModel(rg, null);
        adm2Last = { title: 'Controllo con la Bibbia', n: M.days.length * M.act.length, viol: bbReport(M), check: true }; adm2Render();
    }

    // ── voci per entrare: menu ☰ (sotto Area coordinatore) e barra dell'Area coordinatore ──

    // la password dell'admin vale anche nelle finestre d'accesso del coordinatore: apre l'Area admin
    function adm2Unlock() { try { sessionStorage.setItem(ADM2_KEY, coordToken('adm2-1993')); } catch(e) {} if(typeof coordSessionSet === 'function') coordSessionSet(true); }
    if(typeof checkAdminPassword === 'function') { const _cap = checkAdminPassword;
        checkAdminPassword = async function() { const el = document.getElementById('admin-pw-input');
            if(el && await pwMatch(el.value.trim(), ADM2_PW_H)) { adm2Unlock(); try { closeAdminLoginModal(); } catch(e) {} setTimeout(() => adm2Open(), 250); return; }
            return _cap.apply(this, arguments); }; }
    if(typeof coordLogin === 'function') { const _cl = coordLogin;
        coordLogin = async function(e) { const el = document.getElementById('cc-pw');
            if(el && await pwMatch(el.value.trim(), ADM2_PW_H)) { if(e) e.preventDefault(); adm2Unlock(); vibrate(); try { showConsoleApp('panoramica'); } catch(x) {} setTimeout(() => adm2Open(), 150); return; }
            return _cl.apply(this, arguments); }; }
    function adm2NavInject() {
        const nav = document.getElementById('cc-nav'); if(!nav || nav.querySelector('[data-sec="adm2"]')) return;
        const b = document.createElement('button'); b.dataset.sec = 'adm2'; b.className = 'cc-adm-only'; b.innerHTML = '<span class="material-icons-round">admin_panel_settings</span><span>Area admin</span>'; b.onclick = () => adm2Open();
        const more = document.getElementById('cc-nav-more'); nav.insertBefore(b, more || null);
    }
    if(typeof menuTree === 'function') {
        const _bmt = menuTree;
        menuTree = function() { const t = _bmt.apply(this, arguments);
            try { (function walk(list) { list.forEach(n => { if(n && n.children) { const i = n.children.findIndex(c => c && c.id === 'riserv'); if(i >= 0 && !n.children.some(c => c && c.id === 'adm2')) n.children.splice(i + 1, 0, { id: 'adm2', icon: 'admin_panel_settings', label: 'Area admin', desc: 'Creazione automatica dei turni, Bibbia e richieste automatiche', color: n.children[i].color, run: () => adm2Open() }); walk(n.children); } }); })(t); } catch(e) {}
            return t; };
    }
    setTimeout(adm2NavInject, 0); document.addEventListener('DOMContentLoaded', adm2NavInject);

    function adm2Style() {
        if(document.getElementById('adm2-style')) return;
        const s = document.createElement('style'); s.id = 'adm2-style';
        s.textContent = `
        .adm2-win { position:fixed; right:16px; bottom:16px; width:440px; max-width:calc(100vw - 16px); height:min(72vh, 640px); z-index:6050; background:var(--bg-card, #fff); color:var(--text-main, #0f172a); border:1px solid var(--border, #e2e8f0); border-radius:16px; box-shadow:0 24px 60px -20px rgba(15,23,42,.55); display:none; flex-direction:column; overflow:hidden; font-size:14px; }
        .adm2-win.open { display:flex; }
        .adm2-win.big { width:min(760px, calc(100vw - 16px)); height:min(88vh, 900px); }
        .adm2-win.min { height:auto !important; }
        .adm2-win.min .adm2-body { display:none; }
        .adm2-head { display:flex; align-items:center; gap:8px; padding:8px 8px 8px 14px; background:#0f172a; color:#fff; cursor:move; user-select:none; touch-action:none; }
        .adm2-head b { font-size:14px; } .adm2-sp { flex:1; }
        .adm2-head button { background:rgba(255,255,255,.12); border:0; color:#fff; width:34px; height:34px; border-radius:9px; display:grid; place-items:center; cursor:pointer; }
        .adm2-head button .material-icons-round { font-size:19px; }
        .adm2-body { flex:1; min-height:0; display:flex; flex-direction:column; }
        .adm2-tabs { display:flex; gap:4px; padding:8px; border-bottom:1px solid var(--border, #e2e8f0); overflow-x:auto; }
        .adm2-tabs button { flex:1; min-width:78px; display:flex; flex-direction:column; align-items:center; gap:2px; border:0; background:transparent; color:var(--text-sec, #64748b); font-weight:700; font-size:11.5px; padding:6px 4px; border-radius:10px; cursor:pointer; }
        .adm2-tabs button.on { background:var(--bg, #f1f5f9); color:var(--primary, #1d4ed8); }
        .adm2-in { flex:1; overflow-y:auto; padding:10px 12px 16px; -webkit-overflow-scrolling:touch; }
        .adm2-note { font-size:12.5px; color:var(--text-sec, #64748b); line-height:1.45; margin:4px 0 10px; }
        .adm2-gate { margin:auto; display:flex; flex-direction:column; align-items:center; gap:10px; padding:28px; text-align:center; }
        .adm2-gate > .material-icons-round { font-size:38px; color:var(--primary, #1d4ed8); }
        .adm2-gate input { width:200px; text-align:center; font-size:18px; letter-spacing:.2em; }
        .adm2-err { color:#dc2626; font-size:12.5px; min-height:16px; }
        .adm2-box { border:1px solid var(--border, #e2e8f0); border-radius:12px; padding:10px 12px; margin:0 0 10px; }
        .adm2-f { display:flex; flex-direction:column; gap:4px; margin-bottom:10px; } .adm2-f label { font-weight:800; font-size:12px; text-transform:uppercase; letter-spacing:.04em; color:var(--text-sec, #64748b); }
        .adm2-f small { color:var(--text-sec, #64748b); font-size:11.5px; } .adm2-f .cc-seg { align-self:flex-start; }
        .adm2-sum { margin:6px 0; font-size:13px; }
        .adm2-btns, .adm2-row { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
        .adm2-btns .cc-btn { flex:1 1 180px; justify-content:center; }
        .adm2-viol { display:flex; flex-direction:column; gap:4px; margin-top:8px; }
        .adm2-viol > div { display:grid; grid-template-columns:1fr auto; gap:0 8px; border-left:4px solid var(--lc); background:var(--bg, #f8fafc); padding:6px 8px; border-radius:6px; font-size:12.5px; }
        .adm2-viol b { color:#dc2626; } .adm2-viol small { grid-column:1 / -1; color:var(--text-sec, #64748b); font-size:11.5px; }
        .adm2-ok { display:flex; gap:6px; align-items:center; color:#15803d; font-weight:700; font-size:13px; }
        .bb-grp { display:flex; align-items:center; gap:6px; margin:12px 0 6px; font-weight:800; font-size:13px; color:var(--lc); text-transform:uppercase; letter-spacing:.05em; }
        .bb-grp small { text-transform:none; letter-spacing:0; font-weight:600; color:var(--text-sec, #64748b); font-size:11.5px; }
        .bb-row { display:flex; gap:8px; align-items:flex-start; padding:8px; border:1px solid var(--border, #e2e8f0); border-left:4px solid var(--lc, var(--border, #e2e8f0)); border-radius:10px; margin-bottom:6px; background:var(--bg-card, #fff); }
        .bb-row.off { opacity:.5; }
        .bb-n { width:22px; height:22px; border-radius:50%; background:var(--lc); color:#fff; font-weight:800; font-size:11px; display:grid; place-items:center; flex:none; margin-top:1px; }
        .bb-ic { color:var(--primary, #1d4ed8); font-size:20px; margin-top:1px; }
        .bb-h { display:flex; width:100%; align-items:center; gap:4px; border:0; background:transparent; padding:2px 0; font:inherit; font-size:13.5px; font-weight:700; color:var(--text-main, #0f172a); text-align:left; cursor:pointer; }
        .bb-h > span:first-child { flex:1; min-width:0; } .bb-h .material-icons-round { font-size:18px; color:var(--text-sec, #64748b); }
        .bb-full { font-size:13px; line-height:1.4; margin-top:4px; }
        .bb-mv { display:flex; gap:6px; margin-top:8px; } .bb-mv button { display:flex; align-items:center; gap:2px; border:0; background:var(--bg, #f1f5f9); color:var(--text-main, #0f172a); font-size:12px; font-weight:700; padding:4px 10px; border-radius:7px; cursor:pointer; } .bb-mv button:disabled { opacity:.3; cursor:default; } .bb-mv .material-icons-round { font-size:16px; }
        .bb-dot { width:8px; height:8px; border-radius:50%; background:#cbd5e1; } .bb-dot.ok { background:#22c55e; }
        .bb-row:not(.open) { align-items:center; padding:6px 8px; } .bb-row:not(.open) .bb-n { margin-top:0; }
        .bb-act { flex-direction:row !important; }
        .bb-t { flex:1; min-width:0; } .bb-t b { display:block; font-size:13px; line-height:1.3; } .bb-t small { display:block; color:var(--text-sec, #64748b); font-size:11.5px; line-height:1.35; margin-top:2px; }
        .bb-tags { display:flex; flex-wrap:wrap; gap:4px; margin-top:4px; }
        .bb-k, .bb-st { font-size:10.5px; font-weight:700; padding:1px 6px; border-radius:20px; background:var(--bg, #f1f5f9); color:var(--text-sec, #64748b); }
        .bb-st.ok { background:#dcfce7; color:#15803d; }
        .bb-liv { display:flex; gap:4px; margin-top:6px; }
        .bb-liv button { border:1px solid var(--border, #e2e8f0); background:transparent; color:var(--text-sec, #64748b); font-size:11px; font-weight:700; padding:2px 8px; border-radius:20px; cursor:pointer; }
        .bb-liv button.on { background:var(--lc); border-color:var(--lc); color:#fff; }
        .bb-liv .bb-del { margin-left:auto; border:0; padding:0 4px; } .bb-liv .bb-del .material-icons-round { font-size:17px; }
        .bb-act { display:flex; flex-direction:column; align-items:center; gap:4px; flex:none; }
        .bb-act > button:not(.cc-btn) { border:0; background:var(--bg, #f1f5f9); width:30px; height:26px; border-radius:7px; display:grid; place-items:center; cursor:pointer; color:var(--text-main, #0f172a); }
        .bb-act > button:disabled { opacity:.3; cursor:default; } .bb-act > button .material-icons-round { font-size:17px; }
        @media (max-width:700px) { .adm2-win, .adm2-win.big { right:0 !important; left:0 !important; bottom:0 !important; top:auto !important; width:100%; max-width:100%; height:58vh; border-radius:16px 16px 0 0; } .adm2-win.big { height:90vh; } }
        body.dark-mode .adm2-head { background:#020617; }
        body.dark-mode .bb-st.ok { background:#14532d; color:#bbf7d0; }`;
        document.head.appendChild(s);
    }
