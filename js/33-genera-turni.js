    // ═══ GENERA TURNI nell'Area coordinatore (24/12/2026, Mat) ══════════════════════════════
    // Il coordinatore può solo generare: niente opzioni e niente regole in vista (la Bibbia la gestisce Mat dal Portale
    // Admin › Turni automatici). Il motore è lo stesso del portale (32-motore-genera.js). Si parte da dove finiscono i
    // turni già scritti, per ogni persona, e si arriva al 31 dicembre. Si riempiono solo caselle vuote, da domani in poi.
    // I turni generati restano modifiche NON salvate, da guardare nel calendario, finché non si preme Salva.
    // File identico nelle app autisti e infermieri.
    // Ordine consigliato, come AR_CAT del portale (js/auto/regole.js): vale finché Mat non ne salva uno.
    const GT_ORDER = [['non-toccare', 'oro'], ['riposo-smonto', 'oro'], ['max7', 'oro'], ['copertura', 'oro'], ['festivo-coppia', 'oro'], ['mn-ultima', 'oro'], ['gemelli', 'oro'], ['blocchi5', 'oro'], ['max-ferie', 'oro'],
        ['fila', 'argento'], ['due-riposi', 'argento'], ['riposo-extra', 'argento'], ['domeniche', 'argento'], ['festivi-media', 'argento'], ['weekend-liberi', 'argento'], ['equita365', 'argento'], ['capodanno', 'argento'], ['festivo', 'argento'], ['max2', 'argento'], ['mrp', 'argento'],
        ['weekend', 'bronzo'], ['venerdi', 'bronzo'], ['dopo-smonto', 'bronzo'], ['riposo-spostato', 'bronzo', false]];
    let gtBusy = false, gtLast = null;
    const gtNice = iso => adm2Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
    const gtShort = iso => adm2Date(iso).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
    // infermieri: la prova e l'ufficiale leggono gli stessi turni
    const gtLive = () => !DRAFT_IS_AS || DATA_NS === '';

    async function gtRules() {
        const read = async ref => { try { const d = await ref.get(); return d.exists ? d.data() : null; } catch(e) { if(e.code === 'permission-denied') return null; throw e; } };
        const [a, b] = await Promise.all([read(bbRef()), read(db.collection('admin_config').doc('portale_bibbia_' + (DATA_NS || 'uff_')))]);   // la seconda: copia del portale, se le regole di Firebase rifiutano la prima
        const D = b && b.regole && (!a || !a.regole || String(b.updatedAt || '') > String(a.updatedAt || '')) ? b : a, out = [], seen = new Set();
        ((D && Array.isArray(D.regole)) ? D.regole : []).forEach(s => { if(!s || !s.id || seen.has(s.id)) return; seen.add(s.id); out.push({ id: s.id, liv: BB_RANK[s.liv] === undefined ? 'bronzo' : s.liv, on: s.on !== false }); });
        GT_ORDER.forEach(([id, liv, on]) => { if(seen.has(id)) return; let at = out.length; while(at > 0 && BB_RANK[out[at - 1].liv] > BB_RANK[liv]) at--; out.splice(at, 0, { id, liv, on: on !== false }); });
        return out.map((x, i) => ({ x, i })).sort((p, q) => BB_RANK[p.x.liv] - BB_RANK[q.x.liv] || p.i - q.i).map(o => o.x);
    }
    // tutte le persone in calendario, comprese quelle aggiunte a mano (adm2Active le salta)
    const gtPeople = () => drivers.filter(d => !d.hidden && !d.test && !(typeof TEST_OP !== 'undefined' && d.originalName === TEST_OP));
    // i turni del calendario nel formato del motore
    function gtData() {
        const days = draftDaysAll(); if(!days.length) return null;
        const ppl = gtPeople(), cells = {}, rows = {}, tidy = r => String(r).replace(/\s+/g, '');
        days.forEach(dd => { const iso = ymd(dd.date), c = cells[iso] = {}; rows[iso] = dd.rowIdx; ppl.forEach(d => { const x = (finalData[dd.rowIdx] || [])[d.idx]; if(x) c[d.originalName] = x; }); });
        const S = { ops: ppl.map(d => ({ id: d.originalName, name: d.name, contract: getContractHours(d.idx) })), cells, first: ymd(days[0].date), last: ymd(days[days.length - 1].date),
            cov: Object.assign({}, coverageMin), rep: Object.assign({}, repData().tit), maxFerie: DRAFT_IS_AS ? 2 : 3, custom: customCodes,
            diurni: [{ from: '', m: SCHEDULE_DIURNI.m, p: SCHEDULE_DIURNI.p }].concat(DIURNI_FROM.map(x => ({ from: x.from, m: x.m || SCHEDULE_DIURNI.m, p: x.p || SCHEDULE_DIURNI.p }))).map(x => ({ from: x.from, m: tidy(x.m), p: tidy(x.p) })) };
        const today = ymd(new Date()); AutoMotore.roster(S, today);
        const from = AutoMotore.firstEmpty(S, AutoMotore.addDays(today, 1)).from; if(!from) return { S, rows };
        // saldo ore vero all'ultima domenica prima di from, lo stesso che si vede nel calendario: chi è in credito di un riposo lo recupera
        const all = hsDaysIndex(), w = (adm2Date(from).getDay() + 6) % 7 + 1, sun = AutoMotore.addDays(from, -w); S.start = {};
        ppl.forEach(d => { const b = hsPersonCalc(d, all).balAfter[sun]; if(b !== undefined) S.start[d.originalName] = { d: sun, min: Math.round(b) }; });
        const end = from.slice(0, 4) + '-12-31'; S.from = from; S.to = end < S.last ? end : S.last; const rf = AutoMotore.firstRep(S, AutoMotore.addDays(today, 1)); S.repFrom = rf && rf < from ? rf : from;
        return { S, rows };
    }
    const gtReady = () => typeof AutoMotore !== 'undefined' && typeof GTEngine !== 'undefined' && !isViewingArchive() && fbMonthsReady() && snapRepOk;   // reperibilità comprese: senza, sembrerebbero tutte da fare
    function renderCcGenera() {
        const main = document.getElementById('cc-main'), warn = gtLive() ? `<div class="gt-warn"><span class="msym">warning</span><div><b>ATTENZIONE: TURNI UFFICIALI</b><p>Quando premi Salva i turni li vedono tutti subito.</p></div></div>` : '';
        if(isViewingArchive()) { main.innerHTML = '<p class="cc-note">Anno archiviato: si può solo consultare.</p>'; return; }
        if(!gtReady()) { main.innerHTML = '<div class="cc-empty"><span class="msym">hourglass_top</span>Sto caricando tutti i mesi…</div>'; if(!gtBusy) setTimeout(() => { if(ccSection === 'genera') ccRefreshIfOpen(); }, 1500); return; }
        if(gtBusy) { main.innerHTML = '<div class="cc-empty"><span class="msym">hourglass_top</span>Sto generando i turni: può volerci qualche secondo.</div>'; return; }
        const r = gtLast, pend = pendingChangesCount();
        if(r && pend) {
            main.innerHTML = `${warn}<div class="cc-panel"><div class="cc-panel-head"><h3>${r.n} caselle${r.nRep ? ` e ${r.nRep} reperibilità` : ''} generate, non ancora salvate</h3></div><div class="cc-panel-body">
                <p class="cc-note">Dal ${esc(gtNice(r.from))} al ${esc(gtNice(r.to))}. Per ora le vedi solo tu: guardale nel calendario, correggi quello che vuoi, poi salva.</p>${r.nRep ? `<p class="cc-note" style="margin-top:8px">Reperibilità ${esc(r.repTxt)}.</p>` : ''}${r.learn.length ? `<p class="cc-note" style="margin-top:8px">${esc(r.learn.join(', '))}: in affiancamento, non conta nella copertura e non fa notti né reperibilità.</p>` : ''}
                <div class="cc-inline-form gt-btns"><button class="cc-btn" onclick="gtShow()"><span class="msym">calendar_month</span>Guarda nel calendario</button>${sospBtn()}<button class="cc-btn primary" onclick="gtSave()"><span class="msym">save</span>Salva nei turni</button><button class="cc-btn danger" onclick="gtDrop()"><span class="msym">undo</span>Butta via</button></div></div></div>
                <div class="cc-panel"><div class="cc-panel-head"><h3>Da sistemare a mano</h3><span class="cc-hint cc-num">${r.todo.length}</span></div>${r.todo.length ? `<ul class="cc-list">${r.todo.slice(0, 60).map(([d, t]) => `<li><span class="hist-time">${esc(gtShort(d))}</span><span class="cc-grow">${esc(t)}</span></li>`).join('')}${r.todo.length > 60 ? `<li>e altri ${r.todo.length - 60}</li>` : ''}</ul>` : '<div class="cc-panel-body"><p class="cc-note">Niente: ogni giorno è coperto.</p></div>'}</div>`;
            return;
        }
        const D = gtData(), S = D && D.S, out = S ? S.ops.filter(o => !o.in) : [];
        const info = !S || !S.from ? `<p class="cc-note">I turni sono già completi fino al ${S ? esc(gtNice(S.last)) : 'termine del calendario'}: non c’è niente da generare.</p>`
            : `<p class="cc-note">Per ogni persona si riparte da dove finiscono i turni già scritti, fino al <b>${esc(gtNice(S.to))}</b>, reperibilità comprese. Il primo giorno da riempire è il <b>${esc(gtNice(S.from))}</b>.</p><p class="cc-note" style="margin-top:8px">I turni, le ferie e le assenze già scritti non cambiano. Prima di salvare li guardi nel calendario.</p>${out.length ? `<p class="cc-note" style="margin-top:8px">Da fare a mano: ${out.map(o => esc(o.name) + ' (' + esc(String(o.why).replace(': si fa a mano', '')) + ')').join(', ')}.</p>` : ''}`;
        main.innerHTML = `${warn}${sospBox()}<div class="cc-panel"><div class="cc-panel-head"><h3>${S && S.from ? 'Genera i turni fino a fine ' + S.to.slice(0, 4) : 'Genera i turni'}</h3></div><div class="cc-panel-body">${info}
            ${pend ? `<p class="cc-note gt-pend">Hai ${pend} ${pend === 1 ? 'modifica non salvata' : 'modifiche non salvate'}: salvale, mettile in sospeso o scartale prima di generare. <button class="cc-link" onclick="ccGo('modifica')">Vai alle modifiche</button></p>` : ''}
            <div class="cc-inline-form gt-btns"><button class="cc-btn primary" ${S && S.from && !pend && !sospWaiting() ? '' : 'disabled'} onclick="gtRun()"><span class="msym">auto_fix_high</span>Genera i turni</button></div></div></div>`;
    }
    async function gtRun() {
        if(gtBusy || !gtReady()) return; vibrate();
        if(pendingChangesCount()) { ccToast('Prima salva o scarta le modifiche in sospeso.', true); return; }
        await sospLoad(); if(sospWaiting()) { ccToast('C’è un lavoro in sospeso: riprendilo o buttalo via prima di generare.', true); ccRenderSection(); return; }
        gtBusy = true; gtLast = null; ccRenderSection(); await new Promise(r => setTimeout(r, 60));
        try {
            const order = await gtRules(), D = gtData(); if(!D || !D.S.from) { ccToast('Non c’è niente da generare.'); return; }
            const { S, rows } = D; S.order = order; const res = AutoMotore.create(S); if(!res.n) { ccToast('Non c’è niente da generare.'); return; }
            const by = {}; gtPeople().forEach(d => by[d.originalName] = d); const entries = [], keys = [];
            Object.keys(res.cells).forEach(id => Object.keys(res.cells[id]).forEach(iso => {
                const row = rows[iso], d = by[id]; if(row === undefined || !d || !AutoMotore.isFree(finalData[row][d.idx])) return;   // solo caselle ancora vuote
                const c = res.cells[id][iso], key = cellKey(row, d.idx), next = AutoMotore.cellOf(c), prev = setOverride(key, next); entries.push({ key, prev, next }); keys.push(key); }));
            const cells = entries.length, reps = Object.keys(res.rep).filter(d => !repData().tit[d]);
            reps.forEach(d => entries.push(repChange('rep', d, res.rep[d])));
            if(!coordEditModeActive) toggleCoordEditMode(true);
            pushUndo({ entries }); afterCoordChange(keys, reps.flatMap(d => repDatesOfKey('rep', d)));
            const R = res.after.rules, nm = id => (S.ops.find(o => o.id === id) || {}).name || id, todo = [], add = (id, f) => ((R[id] || {}).ex || []).forEach(x => todo.push([x[0], f(x)]));
            add('copertura', x => x[2]); add('festivo-coppia', x => x[2] + ', è festivo'); add('riposo-smonto', x => nm(x[1]) + ' lavora subito dopo lo smonto'); add('max7', x => nm(x[1]) + ' ha più di 7 giorni senza riposo'); add('blocchi5', x => nm(x[1]) + ' resta turnista per ' + parseInt(x[2]) + ' giorni, più di 5 settimane');
            add('gemelli', x => nm(x[1]) + ' ha lo stesso turno: ' + x[2]); add('rep-equa', x => x[1] ? nm(x[1]) + ' ' + x[2] : x[2]);
            // anche i buchi già nei turni scritti, da domani in poi: la generazione non li può chiudere
            const seen = new Set(), old = l => (l || []).forEach(x => { const k = x[0] + x[2]; if(!seen.has(k)) { seen.add(k); todo.push([x[0], x[2] + ', già così nei turni scritti']); } }); old((R.copertura || {}).oldEx);
            const t1 = AutoMotore.addDays(ymd(new Date()), 1); if(t1 < S.from) old(AutoMotore.check(Object.assign({}, S, { from: t1, to: AutoMotore.addDays(S.from, -1) })).after.rules.copertura.ex);
            todo.sort((p, q) => p[0] < q[0] ? -1 : 1);
            gtLast = { n: cells, nRep: reps.length, repTxt: (R['rep-equa'] || {}).txt || '', learn: S.ops.filter(o => o.in && o.learn).map(o => o.name), from: S.from, to: S.to, todo }; adm2LinePending = S.from; adm2LineApply();
        } catch(e) { console.error(e); ccToast('Generazione non riuscita: ' + (e.message || e), true); }
        finally { gtBusy = false; if(ccSection === 'genera') ccRenderSection(); }
    }
    function gtShow() { const r = gtLast; closeCoordConsole(); if(!coordEditModeActive) toggleCoordEditMode(true); if(r) setTimeout(() => calGoToCell(adm2RowOf(r.from)), 350); }
    async function gtSave() {
        const n = pendingChangesCount(); if(!gtLast || !n) return;
        if(!(await ccConfirm('Salvare i turni generati?', `${gtLive() ? 'ATTENZIONE: SONO I TURNI UFFICIALI. Li vedono tutti subito. ' : 'Finiscono nell’app di prova. '}${gtLast.n} caselle${gtLast.nRep ? ` e ${gtLast.nRep} reperibilità` : ''}${n > gtLast.n + gtLast.nRep ? ', con le tue modifiche' : ''}, fino al ${gtNice(gtLast.to)}.`, 'Salva nei turni', 'primary'))) return;
        if(await saveAllPendingChanges()) { if(coordEditModeActive) toggleCoordEditMode(false); if(ccSection === 'genera') ccRenderSection(); }
    }
    async function gtDrop() {
        if(!(await ccConfirm('Buttare via i turni generati?', 'Le caselle tornano vuote. Si perdono anche le modifiche fatte dopo e non salvate.', 'Butta via', 'solid-danger'))) return;
        while(coordUndoStack.length) applyUndoEntries(coordUndoStack.pop().entries, false);
        coordRedoStack = []; gtLast = null; adm2LinePending = ''; adm2LineApply(); updateCoordToolbarState(); if(coordEditModeActive && !pendingChangesCount()) toggleCoordEditMode(false); ccRenderSection();
    }
    // Salvataggio (chiamata da saveAllPendingChanges): migliaia di caselle generate non stanno nel registro del giorno.
    // Il loro elenco va in un documento a parte, lo stesso del Portale Admin, che così le mostra in «Creazioni fatte» e
    // le può annullare. Restituisce le altre modifiche, da scrivere nel registro come sempre.
    function gtRecord(batch, changes, rep) {
        const isNew = c => c.next && (c.next.subV === 'ng' ? !c.next.v : /^(M|P|N|S|R|M\+N|m|p|r)$/.test(c.next.v || '') && !c.next.subV) && !c.next.perm && (c.next.customMinutes === undefined || c.next.customMinutes === null || c.next.customMinutes === '') && AutoMotore.isFree(c.prev);
        const gen = changes.filter(isNew); if(gen.length < 200) return changes;
        // reperibilità nuove, in giorni che non avevano nessuno: anche queste nell’elenco e non nel registro
        const isRep = x => x.k === 'rep' && !x.prev && x.next, repGen = {}; if(rep && rep.log.filter(isRep).length >= 30) { rep.log.filter(isRep).forEach(x => repGen[x.key] = x.next); rep.log = rep.log.filter(x => !isRep(x)); }
        const nRep = Object.keys(repGen).length, by = {}, dash = [], days = [];
        gen.forEach(c => { const [k, y] = c.key.split('@'), mi = keyMonthIdx(c.key), ym = (y || activeYear) + '-' + String(mi + 1).padStart(2, '0'); (by[ym] = by[ym] || {})[k] = { v: c.next.v, subV: c.next.subV || '' };
            days.push(ym + '-' + k.slice(k.lastIndexOf('-') + 1).padStart(2, '0')); if(c.prev && String(c.prev.v || '').trim() === '-') dash.push(k + '@' + ym); });
        days.sort(); const id = Date.now().toString(36), adm = db.collection('admin_config'), from = days[0], to = days[days.length - 1];
        const info = { at: new Date().toISOString(), by: whoAmI(), ns: DATA_NS, team: DRAFT_IS_AS ? 'aut' : 'inf', from, to, n: gen.length, nRep, gold: 0, state: 'scritta' };
        batch.set(adm.doc('portale_creazione_' + id), Object.assign({ cells: JSON.stringify(by), dash, rep: JSON.stringify(repGen) }, info));
        batch.set(adm.doc('portale_creazioni'), { items: { [id]: info } }, { merge: true });
        addLogWrite(batch, [], `Turni generati in automatico: ${gen.length} caselle vuote riempite${nRep ? ` e ${nRep} reperibilità` : ''}, dal ${gtNice(from)} al ${gtNice(to)}`);
        const s = new Set(gen); return changes.filter(c => !s.has(c));
    }
    // dopo il salvataggio la linea rossa segna dove comincia la parte generata
    function gtSaved() {
        const r = gtLast; if(!r) return; gtLast = null;
        const cur = (bbDoc && bbDoc.gen && bbDoc.gen.linea) || '';
        if(!cur || r.from < cur) bbRef().set({ gen: { linea: r.from, lineaAt: new Date().toISOString(), lineaBy: whoAmI() } }, { merge: true }).catch(e => console.warn('Linea rossa:', e.code));
    }
    (function() { const s = document.createElement('style'); s.textContent = `.gt-warn { display:flex; gap:12px; padding:14px 16px; margin-bottom:16px; border:2px solid #dc2626; border-radius:12px; background:#fdecec; color:#7f1d1d; } .gt-warn b { font-size:15px; } .gt-warn p { margin:4px 0 0; font-size:14px; line-height:1.45; } .gt-btns { margin-top:16px; flex-wrap:wrap; } .gt-pend { margin-top:12px; color:var(--cc-warn); }`; document.head.appendChild(s); })();
