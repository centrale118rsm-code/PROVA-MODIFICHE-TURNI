// ═══ «PROSEGUI PIÙ TARDI» (27/12/2026) ═══
// Il coordinatore mette in sospeso le modifiche non salvate e le riprende quando vuole, anche da un altro dispositivo.
// Stanno in admin_config/<ns>coord_sospeso_<anno> (per gli infermieri le regole di infermieri26_config accettano solo i
// documenti dei turni) e, per sicurezza, anche su questo dispositivo. I turni pubblicati non si toccano fino a Salva.
//   data: { cells: { chiave: [valore nuovo, valore salvato in quel momento] }, turni e cessioni (reperibilità) allo stesso modo,
//           conf: [caselle che un altro coordinatore aveva già cambiato] }
    let sospInfo = null;    // lavoro in sospeso trovato: { ts, who, n, data, local }
    let sospTs = 0;         // quello ripreso in questo momento: si toglie quando si salva o si scarta
    let sospBusy = false;
    const sospKey = () => 'coord_sospeso_v1_' + DATA_NS + activeYear;
    const sospRef = () => db.collection('admin_config').doc(DATA_NS + 'coord_sospeso_' + activeYear);
    const sospWait = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no({ code:'tempo scaduto' }), ms))]);
    const sospWhen = ts => new Date(ts).toLocaleString('it-IT', { weekday:'long', day:'numeric', month:'long', hour:'2-digit', minute:'2-digit' });
    const sospN = n => `${n} ${n === 1 ? 'modifica' : 'modifiche'}`;
    const sospSame = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);
    function sospLocal() { try { return JSON.parse(localStorage.getItem(sospKey()) || 'null'); } catch(e) { return null; } }
    function sospSetLocal(o) { try { if(o) localStorage.setItem(sospKey(), JSON.stringify(o)); else localStorage.removeItem(sospKey()); return true; } catch(e) { return false; } }

    // Legge il lavoro in sospeso. Vale la copia su Firebase; quella del dispositivo solo se di là non era mai arrivata.
    async function sospLoad() {
        const loc = sospLocal(); let cur = loc;
        try {
            if(fbReady) {
                const s = await sospWait(sospRef().get(), 6000), x = s.exists ? s.data() : null, rem = x && x.data ? { ts: x.ts, who: x.who, n: x.n, data: x.data } : null;
                if(!(loc && loc.local && (!rem || loc.ts > rem.ts))) { cur = rem; if(!rem) sospSetLocal(null); }
            }
        } catch(e) { console.warn('Lavoro in sospeso non letto:', e.code || e); }
        sospInfo = cur; return cur;
    }
    async function sospRefresh() { if(!isCoordLoggedIn() || isViewingArchive()) return; const was = sospInfo && sospInfo.ts; await sospLoad(); if((sospInfo && sospInfo.ts) !== was) ccRefreshIfOpen(); }

    function sospCollect() {
        const d = { cells:{}, turni:{}, cessioni:{}, conf: coordConflictKeys() };
        pendingKeySet().forEach(k => d.cells[k] = [manualOverrides[k] || null, (coordEditBaseline || {})[k] || null]);
        Object.keys(repTurniEdits).forEach(k => d.turni[k] = [repTurniEdits[k], repTitBase(k)]);
        Object.keys(repCessioniEdits).forEach(k => d.cessioni[k] = [repCessioniEdits[k], repCesBase(k)]);
        return d;
    }
    const sospCount = d => Object.keys(d.cells).length + Object.keys(d.turni).length + Object.keys(d.cessioni).length;

    // Il pulsante: mette da parte le modifiche, rimette il calendario com'è per tutti e chiude la modifica.
    async function sospPut() {
        if(sospBusy || saveInFlight) return false;
        if(!pendingChangesCount()) { ccToast('Non ci sono modifiche da mettere in sospeso.'); return false; }
        sospBusy = true; vibrate();
        try {
            let d = sospCollect();
            const old = await sospLoad();
            if(old && old.ts !== sospTs) {   // c'è altro lavoro in sospeso, non ancora ripreso qui: si tengono tutti e due
                try { const o = JSON.parse(old.data); d = { cells: Object.assign({}, o.cells, d.cells), turni: Object.assign({}, o.turni, d.turni), cessioni: Object.assign({}, o.cessioni, d.cessioni), conf: [...new Set((o.conf || []).concat(d.conf))] }; } catch(e) {}
            }
            const doc = { ts: Date.now(), who: whoAmI(), n: sospCount(d), data: JSON.stringify(d) };
            let shared = false;
            const kept = sospSetLocal(Object.assign({ local: true }, doc));
            try {
                if(!fbReady || navigator.onLine === false) throw { code:'senza rete' };
                if(new Blob([doc.data]).size > 950000) throw { code:'troppe modifiche' };
                await sospWait(sospRef().set(doc), 10000); shared = true; sospSetLocal(doc);
            } catch(e) { console.warn('Lavoro in sospeso non condiviso:', e.code || e); }
            if(!shared && !kept) { ccToast('Non riesco a mettere da parte le modifiche: sono ancora qui, non chiudere l’app.', true); return false; }
            sospInfo = shared ? doc : Object.assign({ local: true }, doc); sospTs = 0;
            manualOverrides = JSON.parse(JSON.stringify(coordEditBaseline)); repDiscardEdits(); coordConflicts = {};
            coordUndoStack = []; coordRedoStack = []; clearTimeout(draftTimer); try { localStorage.removeItem(draftKey()); } catch(e) {}
            gtLast = null; adm2LinePending = ''; adm2LineApply();
            applyManualOverrides(); if(coordEditModeActive) toggleCoordEditMode(false); else renderTable();
            updateRepNowPill(); updateCoordToolbarState(); ccRefreshIfOpen();
            ccToast(shared ? `${sospN(doc.n)} in sospeso: le vede solo il coordinatore. Le ritrovi in Modifica turni.` : `${sospN(doc.n)} in sospeso, ma solo su questo dispositivo: non sono riuscito a metterle in comune.`, !shared);
            return true;
        } finally { sospBusy = false; }
    }

    // Rimette le modifiche nel calendario, ancora da salvare. Le caselle già toccate qui restano come sono.
    async function sospResume() {
        const s = sospInfo; if(!s || s.ts === sospTs) return false;
        for(let i = 0; i < 40 && !(fbMonthsReady() && snapRepOk); i++) await new Promise(r => setTimeout(r, 250));
        if(!fbMonthsReady() || !snapRepOk) { ccToast('I turni non sono ancora caricati: il lavoro in sospeso resta da parte, riprova tra poco.', true); return false; }
        if(!coordEditModeActive || sospInfo !== s) return false;
        let d; try { d = JSON.parse(s.data); } catch(e) { ccToast('Lavoro in sospeso non leggibile.', true); return false; }
        const pend = pendingKeySet(); let conf = 0, lost = 0, n = 0;
        Object.keys(d.cells || {}).forEach(k => {
            const [next, was] = d.cells[k], now = (coordEditBaseline || {})[k];
            if(pend.has(k) || sospSame(next, now)) return;
            setOrDel(manualOverrides, k, next); n++;
            if(!sospSame(was, now) || (d.conf || []).includes(k)) { coordConflicts[k] = now || null; conf++; }   // al Salva si chiede quale tenere
        });
        // reperibilità: se nel frattempo qualcuno l'ha cambiata vale quella salvata
        [['turni', repTurniEdits, repTitBase], ['cessioni', repCessioniEdits, repCesBase]].forEach(([f, map, base]) => Object.keys(d[f] || {}).forEach(k => {
            if(repHas(map, k)) return;
            if((base(k) || '') !== (d[f][k][1] || '')) { lost++; return; }
            map[k] = d[f][k][0]; n++;
        }));
        repInvalidate(); sospTs = s.ts;
        if(!n && !lost) { sospClear(); ccToast('Il lavoro in sospeso era già tutto nei turni salvati.'); return true; }
        afterCoordChange();
        const extra = [conf ? `${conf === 1 ? 'Una casella è stata cambiata' : conf + ' caselle sono state cambiate'} da altri nel frattempo: quando salvi ti chiedo quale versione tenere.` : '', lost ? `${lost === 1 ? 'Una reperibilità è stata cambiata' : lost + ' reperibilità sono state cambiate'} da altri nel frattempo: ho lasciato quella salvata.` : ''].filter(Boolean).join(' ');
        if(extra) ccDialog(`Lavoro ripreso: ${sospN(n)}`, extra, [{ label:'Ho capito', kind:'primary', value:true }]);
        else ccToast(`Lavoro ripreso: ${sospN(n)} da salvare. Per ora le vede solo il coordinatore.`);
        return true;
    }
    // Entrando in Modifica turni il lavoro in sospeso torna da solo. Prima viene la bozza del dispositivo (app chiusa senza
    // salvare né mettere in sospeso): si legge subito, perché la prima modifica nuova la sostituisce.
    async function sospEnter() {
        if(gtBusy || gtLast) return;
        const loc = draftRead(), back = loc ? await draftOfferRestore() : false;
        await sospLoad(); if(!coordEditModeActive || !sospInfo) return;
        if(back && loc.sosp === sospInfo.ts) { sospTs = loc.sosp; return; }   // la bozza comprendeva già il lavoro in sospeso
        await sospResume();
    }

    // Toglie il lavoro in sospeso, se è ancora quello ripreso qui (chiamata da draftClear: salvato o scartato).
    async function sospClear() {
        const ts = sospTs; if(!ts) return; sospTs = 0;
        await sospRemove(ts);
    }
    async function sospRemove(ts) {
        if(sospInfo && sospInfo.ts === ts) sospInfo = null;
        const loc = sospLocal(); if(loc && loc.ts === ts) sospSetLocal(null);
        ccRefreshIfOpen();
        try {
            if(!fbReady) return true;
            const s = await sospWait(sospRef().get(), 8000), x = s.exists ? s.data() : null;
            if(x && x.data && x.ts === ts) await sospWait(sospRef().set({ ts: Date.now(), n: 0, data: '' }), 8000);
            return true;
        } catch(e) { console.warn('Lavoro in sospeso non tolto:', e.code || e); return false; }
    }
    async function sospDrop() {
        const s = sospInfo; if(!s) return;
        if(!(await ccConfirm('Buttare via il lavoro in sospeso?', `${sospN(s.n)}, messe da parte ${sospWhen(s.ts)}. I turni salvati non cambiano.`, 'Butta via', 'solid-danger'))) return;
        ccToast(await sospRemove(s.ts) ? 'Lavoro in sospeso buttato via.' : 'Non sono riuscito a toglierlo: controlla la rete e riprova.');
        sospRefresh();
    }
    // Riquadro in Panoramica, Modifica turni e Genera turni
    const sospWaiting = () => !!sospInfo && sospInfo.ts !== sospTs && !isViewingArchive();
    function sospBox() {
        if(!sospWaiting()) return '';
        const s = sospInfo;
        return `<div class="cc-panel sosp-box"><div class="cc-panel-head"><h3>Lavoro in sospeso</h3><span class="cc-hint cc-num">${s.n}</span></div><div class="cc-panel-body">
            <p class="cc-note">${sospN(s.n)}, messe da parte ${esc(sospWhen(s.ts))} (${esc(s.who || 'Coordinatore')}). ${s.local ? 'Sono solo su questo dispositivo.' : 'Le vede solo il coordinatore.'} Gli altri le vedranno quando salvi.</p>
            <div class="cc-inline-form" style="margin-top:12px"><button class="cc-btn primary" onclick="enterCoordEdit()"><span class="msym">edit_calendar</span>Riprendi il lavoro</button><button class="cc-btn danger" onclick="sospDrop()"><span class="msym">delete</span>Butta via</button></div></div></div>`;
    }
    const sospBtn = cls => `<button class="cc-btn${cls || ''}" onclick="sospPut()"><span class="msym">schedule</span>Prosegui più tardi</button>`;
    (function() { const s = document.createElement('style'); s.textContent = `.sosp-box { border-left:4px solid var(--cc-warn); } #ces-later { display:none; } #ces-later.has { display:inline-flex; } #ces-later .sosp-s { display:none; }
@media (max-width:640px) { #ces-later .sosp-l, #ces-later .msym { display:none; } #ces-later .sosp-s { display:inline; } #coord-edit-strip .cc-btn { padding-left:9px; padding-right:9px; }
  #coord-edit-strip .ces-in { gap:6px; } #coord-edit-strip .ces-mode, #ces-save .msym { display:none; } #ces-pending { flex:1 1 0; min-width:0; overflow:hidden; text-overflow:ellipsis; } #coord-edit-strip .ces-in > .cc-btn { flex:none; } }`; document.head.appendChild(s); })();
