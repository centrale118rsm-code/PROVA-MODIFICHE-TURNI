// ═══ MI OFFRO: FASCE DI REPERIBILITÀ QUANDO SONO LIBERO (29/11/2026, richiesta di Mat) ═══
// Nella Mia pagina, scheda Reperibilità:
//  • "Mi offro": segno i giorni e le fasce (00-07, 07-13, 13-20, 20-00) in cui sono libero e
//    posso coprire una reperibilità. L'app non fa scegliere una fascia che si accavalla con un
//    mio turno (lo smonto dopo la notte arriva fino alle 07:20, quindi blocca 00-07 e 07-13),
//    una fascia in cui sono già reperibile o il turno del giorno in cui ho il permesso notte.
//  • "Cercasi": il titolare di una reperibilità (o il coordinatore) segna le fasce per cui cerca
//    un sostituto; gli altri le vedono in evidenza con il tasto "Me la prendo io".
//  • Contatore del mese: quante fasce ho offerto e quante ne ho coperte al posto del titolare.
// Area Coordinatore, voce "Chi si offre": per ogni fascia cercata e per ogni giorno l'elenco di
// chi si è offerto; "Assegna" scrive la cessione della fascia (come la ruota, con lo storico dei
// cambi) e chi la riceve ha l'avviso appena apre l'app.
// Le offerte scadono da sole quando la fascia è passata (si cancellano al salvataggio successivo).
// Dove: UN SOLO documento Firebase admin_config/prova_offerte (cfgRef('offerte')):
//   { off:   { NOME: { "YYYY-MM-DD_fascia": ISO } },          offerte di ognuno
//     cerca: { "YYYY-MM-DD_fascia": { by: NOME|'COORD', at } }, fasce per cui si cerca qualcuno
//     asg:   { "YYYY-MM-DD_fascia": { to: NOME, by, at } },     assegnate dal coordinatore
//     cnt:   { NOME: { "YYYY-MM": n } } }                       fasce offerte nel mese
// Il giorno e la fascia sono quelli fisici, come le cessioni: 00-07 e 07-13 del giorno X sono la
// coda della reperibilità iniziata il giorno prima. Un solo documento = una sola lettura
// all'apertura e una per ogni cambio.
const MO_DAYS = 31, MO_SLOT_NAMES = ['notte', 'mattina', 'pomeriggio', 'sera'];
let moData = { off: {}, cerca: {}, asg: {}, cnt: {} }, moReady = false, moPick = null, moPickFor = null;

function moMe() { const d = myCalDriver(); return d ? d.originalName : null; }
function moKey(date, s) { return date + '_' + s; }
function moSplit(k) { const i = k.lastIndexOf('_'); return [k.slice(0, i), +k.slice(i + 1)]; }
function moSlotTime(date, s, end) {
    const dt = repDateObj(date);
    if(end && s === 3) { dt.setDate(dt.getDate() + 1); return dt; }
    dt.setHours((end ? [7, 13, 20] : [0, 7, 13, 20])[s], 0, 0, 0); return dt;
}
function moAlive(k) { const [d, s] = moSplit(k); return !!d && s >= 0 && s < 4 && moSlotTime(d, s, true) > new Date(); }
function moMonthKey(date) { return date.slice(0, 7); }
function moOffersOf(orig) { const o = moData.off[orig] || {}; return Object.keys(o).filter(moAlive).sort(); }
function moOfferersFor(k) { return Object.keys(moData.off).filter(n => moData.off[n] && moData.off[n][k]).filter(() => moAlive(k)); }
function moCercaKeys() { return Object.keys(moData.cerca).filter(moAlive).sort(); }
function moWhoHas(k) { const [d, s] = moSplit(k); return ((repData().days[d] || [])[s]) || ''; }
function moTitOf(k) { const [d, s] = moSplit(k); return repTitolareOfSlot(repData(), d, s); }
function moSlotLabel(k, long) {
    const [d, s] = moSplit(k), dt = repDateObj(d);
    const day = dt.toLocaleDateString('it-IT', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' });
    return `${day}, ${REP_SLOTS[s].label}`;
}
function moName(orig) { return orig === 'COORD' ? 'il coordinatore' : repDisplayName(orig); }

// ── Quando non ci si può offrire ─────────────────────────────────────────
function moRange(t) {
    const m = String(t || '').match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/); if(!m) return null;
    const a = +m[1] * 60 + +m[2]; let b = +m[3] * 60 + +m[4]; if(b <= a) b = 1440; return [a, b];
}
function moShiftRanges(code, iso) {
    const out = [];
    String(code || '').split('+').forEach(c => { c = c.trim(); if(!c) return;
        const r = moRange(/^[mpr]$/.test(c) ? diurniSched(c, iso) : SCHEDULE[c.toUpperCase()]); if(r) out.push(r); });
    return out;
}
function moDayInfo(d, iso) { const r = repRowOfDate(iso); return r ? computeDayInfo(r, d.idx) : null; }
// motivo per cui non mi posso offrire per quella fascia ('' = posso)
function moBlock(d, date, s, R) {
    R = R || repData();
    if(((R.days[date] || [])[s]) === d.originalName) return 'sei già reperibile';
    const turn = s >= 2 ? date : repDateAdd(date, -1), tr = repRowOfDate(turn);
    if(tr && pnRepOn(tr, d)) return 'permesso notte';
    const info = moDayInfo(d, date); if(!info) return '';
    const a = [0, 420, 780, 1200][s], b = [420, 780, 1200, 1440][s];
    // dopo la notte (smonto fino alle 07:20) si riposa: niente 00-07 e 07-13
    if(info.code === 'SM' || info.code === 'S') return s <= 1 ? 'smonto' : '';
    // il cambio di pochi minuti a fine turno va bene (es. M fino alle 13:15 e reperibile dalle 13:00)
    if(moShiftRanges(info.code, date).some(([x, y]) => x < b && y > a && !(x < a && y - a <= 30))) return 'sei di turno';
    return '';
}

// ── Firebase ─────────────────────────────────────────────────────────────
function moRef() { return cfgRef('offerte'); }
function listenOfferte() {
    if(!fbReady || SERVER_MODE || listenOfferte.on) return; listenOfferte.on = true;
    moRef().onSnapshot(doc => {
        const x = doc.exists ? (doc.data() || {}) : {}, obj = v => (v && typeof v === 'object') ? v : {};
        moData = { off: obj(x.off), cerca: obj(x.cerca), asg: obj(x.asg), cnt: obj(x.cnt) };
        moReady = true; moAnnounce(); moAfterChange();
    }, err => console.error('Errore ascolto offerte:', err));
}
function moWrite(patch) {
    if(!fbReady) { ccToast('Senza connessione: non salvato.', true); return false; }
    if(typeof netBlockWrite === 'function' && netBlockWrite('Senza rete non si può salvare: riprova appena torna la connessione.')) return false;
    try { moRef().set(patch, { merge: true }).catch(e => { console.error(e); ccToast('Non salvato: ' + (e.code || e.message), true); }); return true; }
    catch(e) { console.error(e); ccToast('Non salvato: ' + e.message, true); return false; }
}
function moAfterChange() {
    moNavCount();
    if(document.getElementById('me-tabs-wrap') && meTab === 'rep' && document.getElementById('me-modal')?.classList.contains('open')) meRefreshTabs();
    if(moPick && document.getElementById('mo-pick')) moPickRender();
    if(typeof ccSection !== 'undefined' && ccSection === 'offerte') ccRefreshIfOpen();
}
// avvisi sul telefono (una volta sola per ogni novità, ricordata su questo telefono)
function moSeen() { try { return JSON.parse(localStorage.getItem('mo_seen_v1') || '{}') || {}; } catch(e) { return {}; } }
function moAnnounce() {
    const me = moMe(); if(!me) return;
    const seen = moSeen(), first = !seen._v, msgs = []; seen._v = 1;
    Object.keys(moData.asg).forEach(k => { const a = moData.asg[k]; if(!a || a.to !== me || !moAlive(k)) return;
        const id = 'a|' + k + '|' + a.at; if(seen[id]) return; seen[id] = 1; msgs.push(`📞 Ti è stata assegnata la reperibilità di ${moSlotLabel(k, true)}`); });
    moCercaKeys().forEach(k => { const c = moData.cerca[k]; if(!c || c.by !== me) return;
        moOfferersFor(k).forEach(n => { const id = 'o|' + k + '|' + n; if(seen[id]) return; seen[id] = 1; if(!first) msgs.push(`🙋 ${repDisplayName(n)} si offre per la tua fascia di ${moSlotLabel(k)}`); }); });
    const d = myCalDriver();
    moCercaKeys().forEach(k => { const c = moData.cerca[k]; if(!c || c.by === me || moTitOf(k) === me) return;
        const id = 'c|' + k; if(seen[id]) return; seen[id] = 1; const [date, s] = moSplit(k);
        if(!first && d && !moBlock(d, date, s)) msgs.push(`📣 Cercasi qualcuno per la reperibilità di ${moSlotLabel(k)}: guarda in Mia pagina`); });
    // pulizia: si tengono solo le voci delle fasce ancora da venire
    Object.keys(seen).forEach(id => { const k = id.split('|')[1]; if(k && !moAlive(k)) delete seen[id]; });   // _v resta: segna che il telefono ha già visto la lista
    try { localStorage.setItem('mo_seen_v1', JSON.stringify(seen)); } catch(e) {}
    if(!msgs.length) return;
    try { if(navigator.vibrate && !(prefs && prefs.haptics === false)) navigator.vibrate([20, 60, 20]); } catch(e) {}
    ccToast(msgs[msgs.length - 1] + (msgs.length > 1 ? ` (e altre ${msgs.length - 1} novità)` : ''));
}
// le offerte scadute di una persona, da cancellare insieme al salvataggio
function moExpiredDel(orig) {
    const del = firebase.firestore.FieldValue.delete(), o = moData.off[orig] || {}, out = {};
    Object.keys(o).forEach(k => { if(!moAlive(k)) out[k] = del; }); return out;
}

// ── Offrirsi e ritirarsi ─────────────────────────────────────────────────
function moSetOffers(add, remove) {
    const me = moMe(); if(!me) { ccToast('Scegli prima chi sei.', true); return false; }
    const now = new Date().toISOString(), del = firebase.firestore.FieldValue.delete();
    const mine = Object.assign(moExpiredDel(me), {}), cnt = {};
    add.forEach(k => { if(!(moData.off[me] || {})[k]) { mine[k] = now; const m = moMonthKey(k); cnt[m] = (cnt[m] || 0) + 1; } });
    remove.forEach(k => { mine[k] = del; });
    if(!Object.keys(mine).length) return true;
    const patch = { off: { [me]: mine }, updatedAt: now };
    if(Object.keys(cnt).length) { patch.cnt = { [me]: {} }; Object.keys(cnt).forEach(m => patch.cnt[me][m] = firebase.firestore.FieldValue.increment(cnt[m])); }
    // copia locale subito, così la pagina si aggiorna anche prima della conferma
    const o = moData.off[me] = Object.assign({}, moData.off[me]);
    Object.keys(mine).forEach(k => { if(mine[k] === del) delete o[k]; else o[k] = now; });
    return moWrite(patch);
}
function moTake(k) {
    vibrate();
    const d = myCalDriver(); if(!d) { ccToast('Scegli prima chi sei.', true); return; }
    const [date, s] = moSplit(k), why = moBlock(d, date, s);
    if(why) { ccToast(`Non puoi: ${why}.`, true); return; }
    if(moSetOffers([k], [])) { ccToast('Ti sei offerto: il coordinatore vede il tuo nome.'); moAfterChange(); }
}
function moDrop(k) { vibrate(); if(moSetOffers([], [k])) { ccToast('Offerta ritirata.'); moAfterChange(); } }

// il titolare segna (o toglie) le sue fasce per cui cerca un sostituto
function moCercaToggle(k) {
    vibrate();
    const me = moMe(); if(!me) return;
    const del = firebase.firestore.FieldValue.delete(), on = !!moData.cerca[k];
    if(on) { delete moData.cerca[k]; moWrite({ cerca: { [k]: del } }); ccToast('Non cerchi più un sostituto per questa fascia.'); }
    else { moData.cerca[k] = { by: me, at: new Date().toISOString() }; moWrite({ cerca: { [k]: moData.cerca[k] } }); ccToast('Fatto: i colleghi vedono la fascia in “Cercasi”.'); }
    moAfterChange();
}

// ── Mia pagina, scheda Reperibilità ──────────────────────────────────────
const moMeRepOrig = meRepHtml;
meRepHtml = function(d) { return moMeRepOrig(d) + moPanelHtml(d); };
function moDoneIn(orig, month) {   // fasce coperte al posto del titolare nel mese ("YYYY-MM")
    const R = repData(); let n = 0;
    Object.keys(R.days).forEach(date => { if(date.slice(0, 7) !== month) return;
        R.days[date].forEach((w, s) => { if(w === orig && repTitolareOfSlot(R, date, s) !== orig) n++; }); });
    return n;
}
function moPanelHtml(d) {
    const me = d.originalName, R = repData(), month = ymd(new Date()).slice(0, 7);
    const offered = ((moData.cnt[me] || {})[month]) || 0, done = moDoneIn(me, month);
    const mine = moOffersOf(me), cerca = moCercaKeys();
    // Cercasi: fasce di altri ancora da coprire
    const others = cerca.filter(k => moTitOf(k) !== me && moWhoHas(k) !== me);
    const cercaHtml = others.length ? `<div class="mo-cerca">${others.map(k => {
            const [date, s] = moSplit(k), why = moBlock(d, date, s), off = !!(moData.off[me] || {})[k], tit = moTitOf(k);
            return `<div class="mo-c-row"><span class="mo-c-ic material-icons-round">campaign</span><div class="mo-c-t"><b>${esc(moSlotLabel(k))}</b><small>${tit ? 'al posto di ' + esc(repDisplayName(tit)) : 'fascia senza reperibile'}</small></div>
                ${off ? `<button class="mo-btn done" onclick="moDrop('${k}')"><span class="material-icons-round">check</span>Ti sei offerto</button>` : why ? `<span class="mo-no">${esc(why)}</span>` : `<button class="mo-btn" onclick="moTake('${k}')">Me la prendo io</button>`}</div>`; }).join('')}</div>` : '';
    // le mie reperibilità: posso chiedere un sostituto per una o più fasce
    const today = ymd(new Date());
    const myTurns = Object.keys(R.tit).filter(x => R.tit[x] === me && repDateAdd(x, 1) >= today).sort().slice(0, 3);
    const turnHtml = myTurns.map(x => { const n = repDateAdd(x, 1);
        const keys = [moKey(x, 2), moKey(x, 3), moKey(n, 0), moKey(n, 1)].filter(moAlive); if(!keys.length) return '';
        return `<div class="mo-t-row"><span class="mo-t-d">${esc(repDateObj(x).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }))}</span><div class="mo-t-s">${keys.map(k => { const [, s] = moSplit(k), on = !!moData.cerca[k], who = moWhoHas(k), ced = who && who !== me;
            const nOff = on ? moOfferersFor(k).length : 0;
            return `<button class="mo-chip ${on ? 'on' : ''} ${ced ? 'ced' : ''}" ${ced ? 'disabled' : ''} onclick="moCercaToggle('${k}')" title="${ced ? 'ceduta a ' + esc(repDisplayName(who)) : ''}">${REP_SLOTS[s].label}${nOff ? `<i>${nOff}</i>` : ''}</button>`; }).join('')}</div></div>`; }).join('');
    const myCerca = cerca.filter(k => moData.cerca[k].by === me && moOfferersFor(k).length);
    const listMine = mine.length ? moGroupByDay(mine).map(([date, ks]) => `<div class="mo-m-row"><span class="mo-t-d">${esc(repDateObj(date).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }))}</span><div class="mo-t-s">${ks.map(k => { const [, s] = moSplit(k), a = moData.asg[k], got = moWhoHas(k) === me;
            return `<span class="mo-chip mine ${got ? 'got' : ''}">${REP_SLOTS[s].label}${got || (a && a.to === me) ? ' <small>assegnata</small>' : `<button onclick="moDrop('${k}')" aria-label="Ritira"><span class="material-icons-round">close</span></button>`}</span>`; }).join('')}</div></div>`).join('') : '';
    return `<div class="mo-box">
        <div class="mo-head"><span class="material-icons-round">volunteer_activism</span><div><b>Mi offro</b><small>Segna quando sei libero per una reperibilità</small></div></div>
        <div class="mo-kpi"><div><b>${offered}</b><small>fasce offerte a ${esc(MONTH_NAMES_IT[+month.slice(5) - 1] || '')}</small></div><div><b>${done}</b><small>fasce coperte per un collega</small></div></div>
        <button class="mo-main" onclick="moPickOpen()"><span class="material-icons-round">event_available</span>Segna quando sono libero</button>
        ${others.length ? `<h5 class="mo-h5"><span class="material-icons-round">campaign</span>Cercasi</h5>${cercaHtml}` : ''}
        ${mine.length ? `<h5 class="mo-h5">Le mie offerte</h5>${listMine}` : ''}
        ${turnHtml ? `<h5 class="mo-h5">Cerchi un sostituto?</h5><p class="mo-hint">Tocca le fasce della tua reperibilità che vuoi lasciare: i colleghi le vedono in “Cercasi” e il coordinatore sceglie chi le copre.</p>${turnHtml}` : ''}
        ${myCerca.length ? `<div class="mo-hint ok">${myCerca.map(k => `<b>${esc(moSlotLabel(k))}</b>: si offre ${moOfferersFor(k).map(n => esc(repDisplayName(n))).join(', ')}`).join('<br>')}</div>` : ''}
    </div>`;
}
function moGroupByDay(keys) { const g = {}; keys.forEach(k => { const [d] = moSplit(k); (g[d] = g[d] || []).push(k); }); return Object.keys(g).sort().map(d => [d, g[d].sort()]); }

// ── Finestra "Segna quando sono libero" ─────────────────────────────────
function moPickOpen() {
    vibrate();
    const d = myCalDriver(); if(!d) { ccToast('Scegli prima chi sei.', true); return; }
    moPickFor = d.originalName;
    moPick = new Set(moOffersOf(d.originalName));
    let el = document.getElementById('mo-pick');
    if(!el) { el = document.createElement('div'); el.id = 'mo-pick'; el.onclick = e => { if(e.target === el) moPickClose(); }; document.body.appendChild(el); }
    moPickRender(); el.style.display = 'flex'; requestAnimationFrame(() => el.classList.add('open'));
}
function moPickClose() { const el = document.getElementById('mo-pick'); if(!el) return; el.classList.remove('open'); setTimeout(() => { if(!el.classList.contains('open')) el.style.display = 'none'; }, 250); moPick = null; }
function moPickDays() {
    const out = [], t = new Date(); t.setHours(0, 0, 0, 0);
    for(let i = 0; i < MO_DAYS; i++) { const dt = new Date(t); dt.setDate(t.getDate() + i); const iso = ymd(dt); if(repRowOfDate(iso)) out.push(iso); }
    return out;
}
function moPickRender() {
    const el = document.getElementById('mo-pick'); if(!el || !moPick) return;
    const d = drivers.find(x => x.originalName === moPickFor); if(!d) return;
    const R = repData(), sc = el.querySelector('.mo-p-list'), top = sc ? sc.scrollTop : 0;
    const rows = moPickDays().map(date => {
        const info = moDayInfo(d, date), meta = info ? ccCodeMeta(info) : { short: '' }, dt = repDateObj(date);
        const fest = repIsFestive(date), slots = [0, 1, 2, 3].map(s => { const k = moKey(date, s); return { k, s, why: moAlive(k) ? moBlock(d, date, s, R) : 'passata', on: moPick.has(k), cerca: !!moData.cerca[k] }; });
        const free = slots.filter(x => !x.why), all = free.length && free.every(x => x.on);
        return `<div class="mo-p-row ${fest ? 'fest' : ''}"><div class="mo-p-day"><b>${dt.getDate()}</b><small>${esc(dt.toLocaleDateString('it-IT', { weekday: 'short' }))}</small>${meta.short ? `<span class="chip" style="${swatchStyle(meta.colors)}">${esc(meta.short)}</span>` : ''}</div>
            <div class="mo-p-slots">${slots.map(x => `<button class="mo-p-s ${x.on ? 'on' : ''} ${x.why ? 'no' : ''} ${x.cerca ? 'cerca' : ''}" ${x.why ? 'disabled' : ''} onclick="moPickToggle('${x.k}')"><b>${REP_SLOTS[x.s].label}</b><small>${esc(x.why || (x.cerca ? 'cercasi' : MO_SLOT_NAMES[x.s]))}</small></button>`).join('')}
            <button class="mo-p-all ${all ? 'on' : ''}" ${free.length ? '' : 'disabled'} onclick="moPickDay('${date}')" aria-label="Tutto il giorno"><span class="material-icons-round">${all ? 'check_circle' : 'select_all'}</span><small>tutto</small></button></div></div>`;
    }).join('');
    const before = new Set(moOffersOf(moPickFor)), changed = [...moPick].filter(k => !before.has(k)).length + [...before].filter(k => !moPick.has(k)).length;
    el.innerHTML = `<div class="mo-p-box"><div class="mo-p-top"><div><b>Quando sono libero</b><small>Tocca le fasce in cui puoi fare la reperibilità</small></div><button class="btn-close-modal" onclick="moPickClose()"><span class="material-icons-round">close</span></button></div>
        <div class="mo-p-leg"><span><i class="on"></i>mi offro</span><span><i class="cerca"></i>qualcuno cerca un sostituto</span><span><i class="no"></i>non puoi</span></div>
        <div class="mo-p-list">${rows || '<div class="me3-empty">Nessun giorno nel calendario.</div>'}</div>
        <div class="mo-p-foot"><span>${moPick.size} ${moPick.size === 1 ? 'fascia scelta' : 'fasce scelte'}</span><button class="mo-main" ${changed ? '' : 'disabled'} onclick="moPickSave()"><span class="material-icons-round">check</span>Salva</button></div></div>`;
    const ns = el.querySelector('.mo-p-list'); if(ns) ns.scrollTop = top;
}
function moPickToggle(k) { vibrate(); if(moPick.has(k)) moPick.delete(k); else moPick.add(k); moPickRender(); }
function moPickDay(date) {
    vibrate();
    const d = drivers.find(x => x.originalName === moPickFor), R = repData();
    const free = [0, 1, 2, 3].map(s => moKey(date, s)).filter(k => { const [, s] = moSplit(k); return moAlive(k) && !moBlock(d, date, s, R); });
    const all = free.every(k => moPick.has(k));
    free.forEach(k => all ? moPick.delete(k) : moPick.add(k)); moPickRender();
}
function moPickSave() {
    const before = new Set(moOffersOf(moPickFor));
    const add = [...moPick].filter(k => !before.has(k)), rem = [...before].filter(k => !moPick.has(k));
    if(moSetOffers(add, rem)) {
        ccToast(add.length && !rem.length ? `Grazie! Ti sei offerto per ${add.length} ${add.length === 1 ? 'fascia' : 'fasce'}.` : 'Disponibilità aggiornata.');
        moPickClose(); moAfterChange();
    }
}

// ── Area Coordinatore: "Chi si offre" ────────────────────────────────────
CC_SECTIONS.offerte = { title: 'Chi si offre', sub: 'Fasce di reperibilità per cui si cerca qualcuno e colleghi che si sono offerti: con Assegna la fascia passa a loro.' };
const moCcRenderOrig = ccRenderSection;
ccRenderSection = function() {
    if(ccSection !== 'offerte' || !finalData.length) return moCcRenderOrig();
    renderCcOfferte(); ccUpdateNavCounts();
};
function moNavCount() { const el = document.getElementById('cc-count-offerte'); if(el) { const n = moCercaKeys().filter(k => moOfferersFor(k).length).length; el.textContent = n ? n : ''; } }
(function moInstall() {
    const rb = document.querySelector('#cc-nav button[data-sec="reperibilita"]');
    if(rb && !document.querySelector('#cc-nav button[data-sec="offerte"]')) {
        const b = document.createElement('button'); b.dataset.sec = 'offerte'; b.setAttribute('onclick', "ccGo('offerte')");
        b.innerHTML = '<span class="material-icons-round" style="font-size:20px">volunteer_activism</span><span>Chi si offre</span><span class="cc-count" id="cc-count-offerte"></span>';
        rb.insertAdjacentElement('afterend', b);
    }
    const t = setInterval(() => { if(typeof fbReady !== 'undefined' && fbReady && !SERVER_MODE) { clearInterval(t); listenOfferte(); } }, 1500);
    setTimeout(() => clearInterval(t), 120000);
})();
function moCcPeople(k, R) {
    const [date, s] = moSplit(k), who = moWhoHas(k);
    return moOfferersFor(k).map(n => { const d = drivers.find(x => x.originalName === n); const why = d ? moBlock(d, date, s, R).replace(/^sei /, 'è ') : '';
        return `<span class="mo-cc-p ${n === who ? 'got' : ''}"><b>${esc(repDisplayName(n))}</b>${n === who ? '<small>assegnata</small>' : why ? `<small class="no">${esc(why)}</small><button class="cc-btn sm" onclick="moAssign('${k}','${esc(n)}')">Assegna</button>` : `<button class="cc-btn sm primary" onclick="moAssign('${k}','${esc(n)}')">Assegna</button>`}</span>`; }).join('') || '<span class="cc-note">Ancora nessuno si è offerto.</span>';
}
function renderCcOfferte() {
    const main = document.getElementById('cc-main'), R = repData();
    const cerca = moCercaKeys(), all = {};
    Object.keys(moData.off).forEach(n => Object.keys(moData.off[n] || {}).filter(moAlive).forEach(k => { (all[k] = all[k] || []).push(n); }));
    const freeKeys = Object.keys(all).filter(k => !moData.cerca[k]).sort();
    const cRows = cerca.map(k => { const c = moData.cerca[k], tit = moTitOf(k);
        return `<div class="mo-cc-row"><div class="mo-cc-k"><b>${esc(moSlotLabel(k, true))}</b><small>${tit ? 'titolare ' + esc(repDisplayName(tit)) : 'nessun titolare'} · ${c.by === 'COORD' ? 'chiesta dal coordinatore' : 'chiesta da ' + esc(moName(c.by))}</small></div>
            <div class="mo-cc-ps">${moCcPeople(k, R)}</div><button class="cc-btn sm ghost" onclick="moCcCercaDel('${k}')" title="Togli dalla lista">Togli</button></div>`; }).join('');
    const fRows = moGroupByDay(freeKeys).map(([date, ks]) => `<div class="mo-cc-day"><h4>${esc(repDateLabel(date, true))}</h4>${ks.map(k => { const [, s] = moSplit(k);
        return `<div class="mo-cc-row"><div class="mo-cc-k"><b>${REP_SLOTS[s].long}</b><small>ora: ${esc(repDisplayName(moWhoHas(k)) || 'nessuno')}</small></div><div class="mo-cc-ps">${moCcPeople(k, R)}</div></div>`; }).join('')}</div>`).join('');
    const days = moPickDays();
    main.innerHTML = `
        <div class="cc-panel"><div class="cc-panel-head"><h3>Cercasi</h3><span class="cc-hint">${cerca.length} ${cerca.length === 1 ? 'fascia' : 'fasce'}</span></div><div class="cc-panel-body">
            ${cRows || '<p class="cc-note">Nessuna fascia da coprire. I titolari le segnano dalla loro Mia pagina, oppure aggiungila tu qui sotto.</p>'}
            <div class="mo-cc-add"><select class="cc-input" id="mo-cc-d">${days.map(x => `<option value="${x}">${esc(repDateLabel(x, true))}</option>`).join('')}</select>
                <select class="cc-input" id="mo-cc-s">${REP_SLOTS.map((x, i) => `<option value="${i}">${x.long}</option>`).join('')}</select>
                <button class="cc-btn" onclick="moCcCercaAdd()"><span class="material-icons-round" style="font-size:18px">campaign</span>Cerca qualcuno</button></div>
        </div></div>
        <div class="cc-panel"><div class="cc-panel-head"><h3>Disponibili nei prossimi giorni</h3><span class="cc-hint">offerte libere</span></div><div class="cc-panel-body">
            ${fRows || '<p class="cc-note">Nessuno si è offerto per altre fasce.</p>'}
            <p class="cc-note" style="margin-top:12px">Assegna = la fascia passa al collega come una cessione: la trovi nel calendario e nello Storico dei cambi, dove puoi anche annullarla. Le offerte scadono da sole a fascia passata.</p>
        </div></div>`;
}
function moCcCercaAdd() {
    const date = document.getElementById('mo-cc-d').value, s = +document.getElementById('mo-cc-s').value, k = moKey(date, s);
    if(!moAlive(k)) { ccToast('Quella fascia è già passata.', true); return; }
    if(moData.cerca[k]) { ccToast('La fascia è già nella lista.'); return; }
    moData.cerca[k] = { by: 'COORD', at: new Date().toISOString() };
    if(moWrite({ cerca: { [k]: moData.cerca[k] } })) { ccToast('Aggiunta: gli autisti la vedono in “Cercasi”.'); renderCcOfferte(); }
}
async function moCcCercaDel(k) {
    if(!(await ccConfirm('Togliere la fascia dalla lista?', moSlotLabel(k, true) + ': nessuno la vedrà più in “Cercasi”. Le offerte restano.', 'Togli'))) return;
    delete moData.cerca[k]; moWrite({ cerca: { [k]: firebase.firestore.FieldValue.delete() } }); renderCcOfferte(); moNavCount();
}
async function moAssign(k, orig) {
    const [date, s] = moSplit(k), R = repData(), tit = repTitolareOfSlot(R, date, s), who = moWhoHas(k);
    if(typeof isViewingArchive === 'function' && isViewingArchive()) { ccToast('Anno archiviato: sola lettura.', true); return; }
    if(!fbReady) { ccToast('Firebase non disponibile.', true); return; }
    if(typeof repCessioniEdits !== 'undefined' && repHas(repCessioniEdits, k)) { ccToast('Su questa fascia hai una modifica non salvata in Modifica turni: salvala o annullala prima.', true); return; }
    const txt = `${repDisplayName(orig)} coprirà ${REP_SLOTS[s].long} di ${repDateLabel(date, true)}` + (who && who !== orig ? ` al posto di ${repDisplayName(who)}.` : '.');
    if(!(await ccConfirm('Assegnare la fascia?', txt, 'Assegna'))) return;
    const now = new Date().toISOString(), del = firebase.firestore.FieldValue.delete(), batch = db.batch();
    const prev = R.ces[k] ? repToOrig(R.ces[k].newDriver) : '';
    const ces = orig === tit ? del : { date, slotIndex: s, timeSlot: REP_SLOTS[s].long.replace('–', '-'), originalDriver: repDisplayName(tit) || null, newDriver: repDisplayName(orig), requestId: 'mi-offro', updatedAt: now };
    batch.set(repDocRef(), { cessioni: { [k]: ces }, updatedAt: now }, { merge: true });
    const offDel = {}; Object.keys(moData.off).forEach(n => { if((moData.off[n] || {})[k]) offDel[n] = { [k]: del }; });
    if(offDel[orig]) offDel[orig][k] = now;   // l'offerta di chi la riceve resta, segnata come assegnata
    batch.set(moRef(), { asg: { [k]: { to: orig, by: 'COORD', at: now } }, cerca: { [k]: del }, off: offDel }, { merge: true });
    addLogWrite(batch, [{ k: 'repc', key: k, prev: prev || null, next: orig === tit ? null : orig }], 'Mi offro');
    vibrate(); ccToast('Assegnazione in corso…');
    const res = await commitWithConfirm(batch);
    if(res && res.error) { ccToast('Non riuscito (' + (res.error.code || 'errore') + '): riprova.', true); return; }
    // copia locale subito (poi arriva la conferma dall'ascolto)
    if(orig === tit) delete repCessioniSaved[k]; else repCessioniSaved[k] = { newDriver: ces.newDriver, originalDriver: ces.originalDriver, requestId: 'mi-offro', id: k };
    repInvalidate(); moData.asg[k] = { to: orig, by: 'COORD', at: now }; delete moData.cerca[k];
    Object.keys(offDel).forEach(n => { if(n !== orig && moData.off[n]) delete moData.off[n][k]; });
    repAfterRemoteChange(); renderCcOfferte(); moNavCount();
    ccToast(`Fatto: ${repDisplayName(orig)} copre ${REP_SLOTS[s].label} di ${repDateLabel(date)}.`);
}
