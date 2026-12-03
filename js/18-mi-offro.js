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
let moData = { off: {}, cerca: {}, asg: {}, cnt: {}, lib: {} }, moReady = false, moPick = null, moPickFor = null;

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
        moData = { off: obj(x.off), cerca: obj(x.cerca), asg: obj(x.asg), cnt: obj(x.cnt), lib: obj(x.lib), vol: obj(x.vol) };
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
    try { if(typeof mobIsOpen === 'function' && mobIsOpen()) mobRender(); } catch(e) {}
    moNavCount();
    if(document.getElementById('me-tabs-wrap') && meTab === 'rep' && document.getElementById('me-modal')?.classList.contains('open')) meRefreshTabs();
    if(typeof ccSection !== 'undefined' && ccSection === 'offerte') ccRefreshIfOpen();
}
// avvisi sul telefono (una volta sola per ogni novità, ricordata su questo telefono)
function moSeen() { try { return JSON.parse(localStorage.getItem('mo_seen_v1') || '{}') || {}; } catch(e) { return {}; } }
// Avvisi nel campanello "Avvisi" (in alto) e messaggio in basso, una volta sola per telefono:
//  • un collega ha messo in donazione delle fasce (a tutti);
//  • un collega si è preso una mia fascia;
//  • il coordinatore mi ha assegnato una fascia.
function moNotif(title, detail) {
    try {
        notifHistory.unshift({ id: Date.now() + Math.random(), ts: Date.now(), kind: 'rep', title, detail, text: `<b>${esc(title)}</b> — ${esc(detail)}`, read: false, archived: false, date: new Date().toLocaleString(), type: 'turno', owner: prefOwner() });
        saveNotifications(); updateBadge();
    } catch(e) { console.error(e); }
}
function moAnnounce() {
    const me = moMe(); if(!me) return;
    const seen = moSeen(), first = !seen._v, msgs = [], recent = Date.now() - 6 * 3600e3; seen._v = 1;
    const isNew = at => !first || Date.parse(at || 0) > recent;   // primo avvio sul telefono: solo le novità delle ultime ore
    Object.keys(moData.asg).forEach(k => { const a = moData.asg[k]; if(!a || !moAlive(k)) return;
        const id = 'a|' + k + '|' + a.at; if(seen[id]) return; seen[id] = 1; if(!isNew(a.at)) return;
        if(a.to === me && a.by !== me) { const t = 'Reperibilità assegnata a te', dt = `${moSlotLabel(k, true)}${a.by === 'COORD' ? ' (dal coordinatore)' : ''}`; moNotif(t, dt); msgs.push('📞 ' + t + ': ' + dt); }
        else if(a.from === me && a.to !== me) { const t = `${repDisplayName(a.to)} si è preso la tua reperibilità`, dt = `${moSlotLabel(k, true)}. È già nei turni.`; moNotif(t, dt); msgs.push('🤝 ' + t + ': ' + moSlotLabel(k)); } });
    // 03/12: qualcuno si offre per coprire una mia fascia (calendario reperibilità)
    Object.keys(moData.vol || {}).forEach(k => { if(!moAlive(k) || moWhoHas(k) !== me) return; const v = moData.vol[k] || {};
        Object.keys(v).forEach(n => { if(n === me || !v[n]) return; const id = 'v|' + k + '|' + n + '|' + v[n]; if(seen[id]) return; seen[id] = 1; if(!isNew(v[n])) return;
            const t = `${repDisplayName(n)} si offre per coprire la tua reperibilità`, dt = `${moSlotLabel(k, true)}. Dal Calendario reperibilità puoi dargliela.`; moNotif(t, dt); msgs.push('🙋 ' + t); }); });
    // fasce messe in donazione: un avviso per collega con tutte le sue fasce nuove
    const byGiver = {};
    moCercaKeys().forEach(k => { const c = moData.cerca[k]; if(!c || c.by === me) return;
        const id = 'c|' + k + '|' + c.at; if(seen[id]) return; seen[id] = 1; if(!isNew(c.at)) return;
        (byGiver[c.by] = byGiver[c.by] || []).push(k); });
    Object.keys(byGiver).forEach(g => { const ks = byGiver[g].sort(), who = g === 'COORD' ? 'Il coordinatore' : repDisplayName(g);
        const t = `${who} ha messo in donazione ${ks.length === 1 ? 'una reperibilità' : ks.length + ' fasce di reperibilità'}`;
        moNotif(t, ks.map(k => moSlotLabel(k)).join(' · ') + '. Le trovi in Mia pagina › Reperibilità › Disponibilità.');
        msgs.push('📣 ' + t); });
    Object.keys(seen).forEach(id => { const k = id.split('|')[1]; if(k && !moAlive(k)) delete seen[id]; });   // _v resta: il telefono ha già visto la lista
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
// "Accetto" (29/11/2026, Mat): la fascia è mia subito, senza conferma di chi la cede.
function moTake(k) {
    vibrate();
    const d = myCalDriver(); if(!d) { ccToast('Scegli prima chi sei.', true); return; }
    const [date, s] = moSplit(k), why = moBlock(d, date, s);
    if(why) { ccToast(`Non puoi: ${why}.`, true); return; }
    moAssign(k, d.originalName, d.originalName);
}
function moDrop(k) { vibrate(); if(moSetOffers([], [k])) { ccToast('Ritirata.'); moAfterChange(); } }

// il titolare segna (o toglie) le sue fasce per cui cerca un sostituto
async function moCercaToggle(k) {
    vibrate();
    const me = moMe(); if(!me) return;
    if(!moData.cerca[k] && !(await ccConfirm('Cedi questa fascia?', `${moSlotLabel(k, true)}. Tutti i colleghi ricevono un avviso. Il primo che se la prende la trova inserita in automatico nei suoi turni e a te arriva un avviso e un messaggio in Chat.`, 'Cedo'))) return;
    const del = firebase.firestore.FieldValue.delete(), on = !!moData.cerca[k], who = moWhoHas(k);
    if(on) { delete moData.cerca[k]; moWrite({ cerca: { [k]: del } }); ccToast('Cessione annullata.'); }
    else { moData.cerca[k] = { by: me, at: new Date().toISOString() }; moWrite({ cerca: { [k]: moData.cerca[k] } }); ccToast('Messa in donazione: a tutti i colleghi arriva un avviso.'); }
    moAfterChange();
}

// ── Fasce libere (29/11/2026, Mat): ogni autista segna le fasce in cui è disponibile a coprire
// la reperibilità di un collega. Una fascia segnata da uno risulta già occupata per gli altri.
// Chi deve cedere vede subito chi è libero. Doc offerte, campo lib: { "AAAA-MM-GG_s": { by, at } }.
const MO_LIB_DAYS = 21;
let moLibAll = false;
function moLibKeys() { return Object.keys(moData.lib).filter(k => moAlive(k) && moData.lib[k] && moData.lib[k].by); }
function moLibBy(k) { const x = moData.lib[k]; return x && x.by && moAlive(k) ? x.by : ''; }
function moLibToggle(k) {
    vibrate();
    const d = myCalDriver(); if(!d) { ccToast('Scegli prima chi sei.', true); return; }
    const me = d.originalName, by = moLibBy(k), del = firebase.firestore.FieldValue.delete();
    if(by && by !== me) { ccToast(`Questa fascia l’ha già presa ${repDisplayName(by)}.`, true); return; }
    const patch = {};
    Object.keys(moData.lib).forEach(x => { if(!moAlive(x)) { patch[x] = del; delete moData.lib[x]; } });   // le fasce passate si tolgono da sole
    if(by === me) { patch[k] = del; delete moData.lib[k]; ccToast('Tolta.'); }
    else { const why = moBlock(d, ...moSplit(k)); if(why) { ccToast(`Non puoi: ${why}.`, true); return; }
        moData.lib[k] = { by: me, at: new Date().toISOString() }; patch[k] = moData.lib[k]; ccToast('Segnata: i colleghi vedono che sei libero in questa fascia.'); }
    moWrite({ lib: patch }); moAfterChange();
}
// riga "Libero: X" sotto un giorno delle mie fasce (CEDI)
function moFreeLine(keys) {
    const f = keys.map(k => [k, moVols(k).map(repDisplayName).join(', ')]).filter(([, n]) => n);
    return f.length ? `<div class="mo-free"><span class="material-icons-round">event_available</span>${f.map(([k, n]) => `${REP_SLOTS[moSplit(k)[1]].label}: si offre <b>${esc(n)}</b>`).join(' · ')}</div>` : '';
}
// DISPONIBILITÀ: le fasce dei colleghi nei prossimi giorni, tocco quelle in cui sono libero
function moLibHtml(d) {
    const me = d.originalName, R = repData(), t = new Date(), g = []; t.setHours(0, 0, 0, 0);
    for(let i = 0; i < MO_LIB_DAYS; i++) { const x = new Date(t); x.setDate(t.getDate() + i); const dt = ymd(x);
        const ks = [0, 1, 2, 3].map(s => moKey(dt, s)).filter(k => moAlive(k) && moWhoHas(k) && moWhoHas(k) !== me);
        if(ks.length) g.push([dt, ks]); }
    const n = moLibKeys().filter(k => moLibBy(k) === me).length, more = g.length - 5;
    return `<div class="mo-lib"><div class="mo-lib-h"><span class="material-icons-round">event_available</span><b>Quando sono libero per coprire</b>${n ? `<i>${n}</i>` : ''}</div>
        <p class="mo-hint">Tocca le fasce in cui puoi coprire un collega. Grigie = già prese da un altro.</p>
        ${g.slice(0, moLibAll ? g.length : 5).map(([dt, ks]) => `<div class="mo-line"><span class="mo-dl ${repIsFestive(dt) ? 'fest' : ''}">${esc(moDayShort(dt))}</span><div class="mo-chips">${ks.map(k => {
            const by = moLibBy(k), mine = by === me, other = by && !mine, why = !by ? moBlock(d, ...moSplit(k), R) : '', lab = REP_SLOTS[moSplit(k)[1]].label;
            return `<button class="mo-c lib ${mine ? 'on' : ''} ${other || why ? 'off' : ''}" onclick="moLibToggle('${k}')" ${why ? `title="${esc(why)}"` : ''}>${lab}${mine ? '<small>libero</small>' : other ? `<small>${esc(repDisplayName(by))}</small>` : ''}</button>`; }).join('')}</div></div>`).join('')}
        ${more > 0 ? `<button class="mo-more" onclick="moLibAll=!moLibAll;meRefreshTabs()">${moLibAll ? 'Mostra meno' : 'Altri ' + more + ' giorni'}</button>` : ''}</div>`;
}

// ── Mia pagina, scheda Reperibilità: due tasti, CEDI e DISPONIBILITÀ ────────
// Schema di Mat (29/11/2026):
//  • CEDI: tutte le mie fasce di reperibilità; tocco "Cedi" su quelle che voglio lasciare.
//    Quando un collega le accetta mi arriva la notifica e con "Conferma" il cambio entra
//    da solo nei turni (cessione, come dal portale Richieste).
//  • DISPONIBILITÀ: le fasce cedute dai colleghi; "Accetto" → al collega arriva la notifica.
// 29/11/2026 (Mat): tutto nella scheda Reperibilità, il più compatto possibile: una riga di
// riepilogo, i due tasti CEDI / DISPONIBILITÀ e sotto l'elenco stretto di quello scelto.
let moMode = null, moAll = false;
meRepHtml = function(d) { return moCalBtnHtml(d); };   // 03/12 (Mat): niente più Cedi/Disponibilità, tutto nel calendario
function moDoneIn(orig, month) {   // fasce coperte al posto del titolare nel mese ("YYYY-MM")
    const R = repData(); let n = 0;
    Object.keys(R.days).forEach(date => { if(date.slice(0, 7) !== month) return;
        R.days[date].forEach((w, s) => { if(w === orig && repTitolareOfSlot(R, date, s) !== orig) n++; }); });
    return n;
}
function moGroupByDay(keys) { const g = {}; keys.forEach(k => { const [d] = moSplit(k); (g[d] = g[d] || []).push(k); }); return Object.keys(g).sort().map(d => [d, g[d].sort()]); }
// le mie fasce future (quelle che copro io adesso)
function moMySlots(me) {
    const R = repData(), today = ymd(new Date()), out = [];
    Object.keys(R.days).forEach(date => { if(date < today) return; (R.days[date] || []).forEach((w, s) => { const k = moKey(date, s); if(w === me && moAlive(k)) out.push(k); }); });
    return out.sort();
}
// fasce che cedo io e che qualcuno ha accettato: da confermare
function moToConfirm(me) { return []; }   // 29/11/2026: niente più conferma, chi accetta prende subito la fascia
// fasce cedute dai colleghi che posso prendere
function moAvailable(d) { return moCercaKeys().filter(k => { const w = moWhoHas(k); return w !== d.originalName && moData.cerca[k].by !== d.originalName; }); }
function moRepTabHtml(d) {
    const me = d.originalName, R = repData(), today = new Date(); today.setHours(0, 0, 0, 0);
    const mi = today.getFullYear() === SHIFT_YEAR ? today.getMonth() : 0; let repMin = 0;
    buildDaysIndex().filter(dd => dd.monthIdx === mi).forEach(dd => (repBaseDays(R)[ymd(dd.date)] || []).forEach((w, s) => { if(w === me) repMin += REP_SLOTS[s].minutes; }));
    const conf = moToConfirm(me), avail = moAvailable(d).filter(k => !moBlock(d, ...moSplit(k)) && !(moData.off[me] || {})[k]);
    const mode = moMode || (conf.length || !avail.length ? 'cedi' : 'disp');
    const next = moMySlots(me)[0];
    const btn = (m, ic, l, n) => `<button class="mo-seg ${m} ${mode === m ? 'on' : ''}" onclick="moSetMode('${m}')"><span class="material-icons-round">${ic}</span>${l}${n ? `<i>${n}</i>` : ''}</button>`;
    // conferme da dare: in cima, sempre visibili
    const confHtml = conf.map(k => moOfferersFor(k).map(n => `<div class="mo-cf"><span><b>${esc(repDisplayName(n))}</b> prende <b class="nw">${esc(moSlotLabel(k))}</b></span><button class="mo-btn ok" onclick="moAccept('${k}','${esc(n)}')">Conferma</button></div>`).join('')).join('');
    let list;
    if(mode === 'cedi') {
        const keys = moMySlots(me).filter(k => !moData.cerca[k] || !moOfferersFor(k).length);
        const g = moGroupByDay(keys), more = g.length - 6;
        list = keys.length ? `<p class="mo-hint">Tocca le fasce da mettere in donazione (di nuovo per annullare).</p>` + g.slice(0, moAll ? g.length : 6).map(([date, ks]) => `<div class="mo-line"><span class="mo-dl ${repIsFestive(date) ? 'fest' : ''}">${esc(moDayShort(date))}</span><div class="mo-chips">${ks.map(k => { const on = !!moData.cerca[k];
            return `<button class="mo-c ${on ? 'on' : ''}" onclick="moCercaToggle('${k}')">${REP_SLOTS[moSplit(k)[1]].label}${on ? '<small>in donazione</small>' : ''}</button>`; }).join('')}</div></div>${moFreeLine(ks)}`).join('') + (more > 0 ? `<button class="mo-more" onclick="moAll=!moAll;meRefreshTabs()">${moAll ? 'Mostra meno' : 'Altri ' + more + ' giorni'}</button>` : '') : '<p class="mo-empty">Non hai reperibilità in calendario.</p>';
    } else {
        const keys = moAvailable(d);
        list = keys.length ? keys.map(k => { const w = moWhoHas(k), why = moBlock(d, ...moSplit(k)), mine = false;
            return `<div class="mo-line ${why && !mine ? 'no' : ''}"><span class="mo-dl">${esc(moDayShort(moSplit(k)[0]))}</span><span class="mo-fx"><b>${REP_SLOTS[moSplit(k)[1]].label}</b> <small>${w ? esc(repDisplayName(w)) : 'scoperta'}${mine ? ' · aspetti la conferma' : ''}</small></span>${mine ? `<button class="mo-btn ghost" onclick="moDrop('${k}')">Ritira</button>` : why ? `<span class="mo-no">${esc(why)}</span>` : `<button class="mo-btn ok" onclick="moTake('${k}')">Accetto</button>`}</div>`; }).join('') : '<p class="mo-empty">Nessun collega sta cedendo una reperibilità.</p>';
    }
    return `<div class="mo-tab-wrap">
        <div class="mo-kline"><b>${repHours(repMin)} h</b> a ${esc(MONTH_NAMES_IT[mi])}${next ? ` · prossima <b>${esc(moDayShort(moSplit(next)[0]))}</b>` : ''}</div>
        <div class="mo-segs">${btn('cedi', 'output', 'Cedi', conf.length)}${btn('disp', 'volunteer_activism', 'Disponibilità', avail.length)}</div>
        ${confHtml}
        <div class="mo-list">${list}</div></div>`;
}
function moDayShort(date) { return repDateObj(date).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }); }
function moSetMode(m) { vibrate(); moMode = m; meRefreshTabs(); }
// ═══ CALENDARIO DELLE REPERIBILITÀ (03/12/2026, richiesta di Mat) ═══════════
// Un calendario unico per tutti gli operatori di questa app: per ogni giorno le 4 fasce, chi è
// reperibile, le fasce che il reperibile cede (rosso) e chi si offre per coprirle (verde).
// Tocco su una fascia: se è mia la cedo (o la do subito a chi si offre); se è di un collega mi
// offro per coprirla, o me la prendo subito se è ceduta. Chi è reperibile vede così in quali
// fasce ci sono dei volontari. Volontari nel doc offerte, campo vol (più persone per fascia):
//   vol: { "AAAA-MM-GG_s": { NOME: ISO } }   si puliscono da soli quando la fascia è passata.
const MOB_DAYS = 35;
let mobSel = null;
function moVols(k) {
    if(!moAlive(k)) return [];
    const v = (moData.vol || {})[k] || {}, out = Object.keys(v).filter(n => v[n]), lb = moLibBy(k);
    if(lb && !out.includes(lb)) out.push(lb);
    return out.sort((a, b) => String(v[a] || '').localeCompare(String(v[b] || ''))).slice(0, 1);   // 03/12 (Mat): un solo volontario per fascia, vale il primo
}
async function moVolToggle(k) {
    vibrate();
    const d = myCalDriver(); if(!d) { ccToast('Scegli prima chi sei.', true); return; }
    const me = d.originalName, del = firebase.firestore.FieldValue.delete(), on = moVols(k).includes(me);
    if(!on) { const why = moBlock(d, ...moSplit(k)); if(why) { ccToast(`Non puoi: ${why}.`, true); return; }
        const oth = moVols(k)[0]; if(oth) { ccToast(`Per questa fascia si è già offerto ${repDisplayName(oth)}.`, true); return; } }
    const holder = moWhoHas(k), hn = holder ? repDisplayName(holder) : 'il reperibile';
    if(!(await ccConfirm(on ? 'Ritiri la disponibilità?' : 'Ti offri per questa fascia?', on ? `${moSlotLabel(k, true)}. ${hn} riceve un messaggio in Chat.` : `${moSlotLabel(k, true)}, reperibile ${hn}. ${hn} riceve un messaggio in Chat. Se decide di dartela, viene inserita in automatico nei tuoi turni e ti arriva un avviso e un messaggio.`, on ? 'Ritiro' : 'Mi offro'))) return;
    moData.vol = moData.vol || {};
    const patch = {};
    Object.keys(moData.vol).forEach(x => { if(!moAlive(x)) { patch[x] = del; delete moData.vol[x]; } });   // le fasce passate si tolgono da sole
    if(on) {
        patch[k] = { [me]: del };
        if(moData.vol[k]) { moData.vol[k] = Object.assign({}, moData.vol[k]); delete moData.vol[k][me]; }
        if(moLibBy(k) === me) { delete moData.lib[k]; moWrite({ lib: { [k]: del } }); }
        ccToast('Disponibilità ritirata.');
    } else {
        const now = new Date().toISOString(); patch[k] = { [me]: now };
        moData.vol[k] = Object.assign({}, moData.vol[k], { [me]: now });
        ccToast('Segnato: i colleghi vedono che ti offri per questa fascia.');
    }
    if(moWrite({ vol: patch }) && holder && holder !== me) moChatThanks(holder, k, on ? 'unvol' : 'vol');
    moAfterChange();
}
function mobIsOpen() { const m = document.getElementById('mob-modal'); return !!m && m.classList.contains('open'); }
function openRepCal() {
    try { closeMenu(); } catch(e) {}
    vibrate(); mobStyle();
    let m = document.getElementById('mob-modal');
    if(!m) {
        m = document.createElement('div'); m.id = 'mob-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Calendario reperibilità');
        m.onclick = e => { if(e.target === m) closeRepCal(); };
        m.innerHTML = '<div class="mob-box" onclick="event.stopPropagation()"><div id="mob-body"></div></div>';
        document.body.appendChild(m);
        try {
            BACK_BUTTON_CLOSERS['mob-modal'] = () => { if(mobSel) { mobSel = null; mobRender(); setTimeout(syncModalHistoryState, 0); } else closeRepCal(); };
            new MutationObserver(syncModalHistoryState).observe(m, { attributes: true, attributeFilter: ['class'] });
        } catch(e) {}
    }
    mobSel = null; mobRender();
    m.style.display = 'flex'; setTimeout(() => m.classList.add('open'), 10);
    setTimeout(() => { const t = document.querySelector('#mob-body .mob-scroll'); if(t) t.scrollTop = 0; }, 20);
}
function closeRepCal() {
    const m = document.getElementById('mob-modal'); if(!m) return;
    m.classList.remove('open'); setTimeout(() => { if(!m.classList.contains('open')) m.style.display = 'none'; }, 250);
    mobSel = null;
}
function mobCap(n) { return String(n || '').toLowerCase().replace(/(^|[\s'])\S/g, c => c.toUpperCase()); }   // ROSSI MARIO → Rossi Mario (sta meglio nelle caselle)
function mobPick(k) { vibrate(); mobSel = k && mobSel !== k ? k : null; mobRender(); }
function mobGive(k, i) { const d = myCalDriver(); if(!d) return; const n = moVols(k).filter(x => x !== d.originalName)[i]; if(n) moAccept(k, n); }
function mobRender() {
    const b = document.getElementById('mob-body'); if(!b) return;
    const keepTop = (document.querySelector('#mob-body .mob-scroll') || {}).scrollTop || 0;
    const d = myCalDriver(), me = d ? d.originalName : '', R = repData(), t = new Date(); t.setHours(0, 0, 0, 0);
    let rows = '', prevM = '', nCed = 0, nVol = 0;
    for(let i = 0; i < MOB_DAYS; i++) {
        const x = new Date(t); x.setDate(t.getDate() + i); const date = ymd(x), mk = date.slice(0, 7);
        if(mk !== prevM) { prevM = mk; rows += `<tr class="mob-m"><td colspan="5">${esc(x.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }))}</td></tr>`; }
        const cells = [0, 1, 2, 3].map(s => {
            const k = moKey(date, s); if(!moAlive(k)) return '<td class="mob-c past"></td>';
            const who = ((R.days[date] || [])[s]) || '', ced = !!moData.cerca[k], vols = moVols(k), mine = !!who && who === me, iv = vols.includes(me);
            if(ced) nCed++; if(vols.length) nVol++;
            const cls = ['mob-c', mine ? 'mine' : '', ced ? 'ced' : '', vols.length ? 'vol' : '', iv ? 'iv' : '', mobSel === k ? 'sel' : ''].join(' ');
            return `<td class="${cls}" onclick="mobPick('${k}')"><span class="mob-w">${who ? esc(mobCap(repDisplayName(who))) : '<i>nessuno</i>'}</span>${ced ? '<em class="mob-ced">cede</em>' : ''}${vols.length ? `<em class="mob-vol">${iv ? 'ti offri tu' : 'si offre ' + esc(mobCap(repDisplayName(vols[0])))}</em>` : ''}</td>`;
        }).join('');
        rows += `<tr class="${repIsFestive(date) ? 'mob-fest' : ''} ${i === 0 ? 'mob-today' : ''}"><th class="mob-d"><b>${x.getDate()}</b><small>${esc(x.toLocaleDateString('it-IT', { weekday: 'short' }))}</small></th>${cells}</tr>`;
    }
    const head = `<div class="ch-head mob-head"><span class="ch-hic"><span class="material-icons-round">calendar_month</span></span><div class="ch-ht"><b>Calendario reperibilità</b><small>${nCed} ${nCed === 1 ? 'fascia ceduta' : 'fasce cedute'} · ${nVol} con volontari</small></div><button class="ch-ib" onclick="closeRepCal()" aria-label="Chiudi"><span class="material-icons-round">close</span></button></div>`;
    const legend = `<div class="mob-leg"><span><i class="lg mine"></i>tua</span><span><i class="lg ced"></i>ceduta</span><span><i class="lg vol"></i>c'è un volontario</span><span class="mob-tip">Tocca una fascia</span></div>`;
    const table = `<table class="mob-t"><thead><tr><th></th>${[0, 1, 2, 3].map(s => `<th>${esc(REP_SLOTS[s].label)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
    b.innerHTML = head + legend + `<div class="mob-scroll">${table}</div>` + (mobSel ? mobSheet(mobSel, d) : '');
    const sc = document.querySelector('#mob-body .mob-scroll'); if(sc) sc.scrollTop = keepTop;
}
function mobSheet(k, d) {
    const [date, s] = moSplit(k), R = repData(), who = ((R.days[date] || [])[s]) || '', me = d ? d.originalName : '', ced = !!moData.cerca[k], vols = moVols(k);
    let acts = '', hint = '';
    if(!d) acts = '<p class="mob-no">Scegli prima chi sei.</p>';
    else if(who === me) {
        hint = vols.length ? `${esc(repDisplayName(vols[0]))} è disponibile a coprirla: con un tocco gliela dai e passa subito nei suoi turni.` : ced ? 'È in cessione: il primo collega che la prende la trova subito nei suoi turni.' : 'Se la cedi, tutti i colleghi ricevono un avviso.';
        acts += vols.filter(n => n !== me).map((n, i) => `<button class="mob-btn ok" onclick="mobGive('${k}',${i})">La do a ${esc(repDisplayName(n))}</button>`).join('');
        acts += `<button class="mob-btn ${ced ? 'ghost' : 'red'}" onclick="moCercaToggle('${k}')">${ced ? 'Non la cedo più' : 'Cedo questa fascia'}</button>`;
    } else {
        const why = moBlock(d, date, s, R), iv = vols.includes(me);
        // 03/12 (Mat): ceduta → si prende subito; non ceduta → ci si offre e decide il reperibile
        if(why) acts += `<p class="mob-no">Non puoi: ${esc(why)}.</p>`;
        else if(ced) { hint = 'Il reperibile la cede: se la prendi entra subito nei tuoi turni.'; acts += `<button class="mob-btn ok" onclick="moTake('${k}')">Me la prendo io</button>`; }
        else if(iv) { hint = 'Ti sei offerto: il reperibile può dartela con un tocco. Finché non lo fa resta sua.'; acts += `<button class="mob-btn ghost" onclick="moVolToggle('${k}')">Ritiro la disponibilità</button>`; }
        else if(vols.length) hint = `Si è già offerto ${esc(repDisplayName(vols[0]))}.`;
        else { hint = 'Non è ceduta: offrendoti il reperibile vede che sei disponibile e, se vuole, te la dà con un tocco.'; acts += `<button class="mob-btn vol" onclick="moVolToggle('${k}')">Mi offro per coprirla</button>`; }
    }
    return `<div class="mob-sheet"><div class="mob-sh-h"><b>${esc(repDateLabel(date, true))}, ${esc(REP_SLOTS[s].long)}</b><button class="ch-ib" onclick="mobPick(null)" aria-label="Chiudi"><span class="material-icons-round">close</span></button></div>
        <p>Reperibile: <b>${who ? esc(repDisplayName(who)) : 'nessuno'}</b>${ced ? ' · <span class="mob-red">la cede</span>' : ''}</p>
        <p>${vols.length ? 'Volontario: <b>' + esc(repDisplayName(vols[0])) + '</b>' : 'Nessun volontario per ora.'}</p>${hint ? `<p class="mob-hint">${hint}</p>` : ''}
        <div class="mob-acts">${acts}</div></div>`;
}
// tasto in La mia pagina (scheda Reperibilità)
function moCalBtnHtml(d) {   // 03/12 (Mat): in La mia pagina solo questo tasto, con il riepilogo
    try { mobStyle(); } catch(e) {}   // la grafica serve subito, non solo quando si apre il calendario
    const me = d ? d.originalName : '', mine = me ? moMySlots(me) : [], ced = mine.filter(k => moData.cerca[k]).length;
    const off = me ? Object.keys(moData.vol || {}).filter(k => moAlive(k) && moVols(k).includes(me)).length : 0, next = mine[0];
    const chips = [`<span>${next ? 'Prossima: ' + esc(moDayShort(moSplit(next)[0])) + ', ' + esc(REP_SLOTS[moSplit(next)[1]].label) : 'Nessuna reperibilità in programma'}</span>`,
        ced ? `<span class="red">${ced} ${ced === 1 ? 'fascia ceduta' : 'fasce cedute'}</span>` : '', off ? `<span class="green">Ti offri per ${off} ${off === 1 ? 'fascia' : 'fasce'}</span>` : ''].join('');
    return `<button class="mob-open" onclick="closeMyPage();setTimeout(openRepCal,260)"><span class="mob-oi"><span class="material-icons-round">calendar_month</span></span><span class="mob-ot"><b>Le mie reperibilità</b><small>Cedi le tue fasce o offriti per quelle dei colleghi</small></span><span class="material-icons-round mob-oc">chevron_right</span><span class="mob-ostats">${chips}</span></button>`;
}
function mobStyle() {
    if(document.getElementById('mob-style')) return;
    const st = document.createElement('style'); st.id = 'mob-style';
    st.textContent = `
#mob-modal { display:none; position:fixed; inset:0; z-index:6400; background:rgba(8,13,24,.55); align-items:flex-end; justify-content:center; opacity:0; transition:opacity .25s; }
#mob-modal.open { opacity:1; }
#mob-modal .mob-box { position:relative; width:min(760px,100%); height:min(94vh,900px); display:flex; flex-direction:column; background:var(--bg-card); color:var(--text-main); border-radius:18px 18px 0 0; overflow:hidden; box-shadow:0 24px 60px -20px rgba(15,23,42,.6); padding-bottom:env(safe-area-inset-bottom,0px); font-family:'Plus Jakarta Sans',sans-serif; }
#mob-body { display:flex; flex-direction:column; height:100%; min-height:0; }
@media (min-width:640px) { #mob-modal { align-items:center; padding:14px; } #mob-modal .mob-box { border-radius:18px; } }
.mob-head { display:flex; align-items:center; gap:10px; padding:12px 14px; border-bottom:1px solid var(--border); }
.mob-head .ch-ht { flex:1; display:flex; flex-direction:column; } .mob-head small { color:var(--text-sec); font-weight:600; font-size:12px; }
.mob-head .ch-ib { border:none; background:none; color:var(--text-sec); cursor:pointer; padding:6px; border-radius:50%; display:flex; }
.mob-head .ch-hic { display:flex; color:#2563eb; }
.mob-leg { display:flex; flex-wrap:wrap; gap:6px 12px; padding:8px 14px; font-size:12px; font-weight:700; color:var(--text-sec); border-bottom:1px solid var(--border); }
.mob-leg span { display:flex; align-items:center; gap:5px; } .mob-leg .mob-tip { margin-left:auto; font-weight:600; }
.mob-leg .lg { width:14px; height:14px; border-radius:4px; display:inline-block; }
.lg.mine { box-shadow:inset 0 0 0 2px #2563eb; } .lg.ced { background:#fee2e2; box-shadow:inset 0 0 0 1px #dc2626; } .lg.vol { background:#dcfce7; box-shadow:inset 0 0 0 1px #16a34a; }
.mob-scroll { flex:1; min-height:0; overflow:auto; -webkit-overflow-scrolling:touch; }
#mob-modal :where(.mob-t th, .mob-t td) { border:0; height:auto; box-shadow:none; background:none; line-height:normal; text-align:left; position:static; min-width:0; }   /* niente stili del calendario turni */
#mob-modal .mob-t { width:100%; border-collapse:separate; border-spacing:3px; table-layout:fixed; font-size:12px; }
#mob-modal .mob-t thead th { text-align:center; border:0; box-shadow:none; position:sticky; top:0; z-index:2; background:var(--bg-card); padding:6px 2px; font-size:11px; font-weight:800; color:var(--text-sec); }
#mob-modal .mob-t thead th:first-child { width:42px; }
#mob-modal .mob-m td { padding:10px 4px 2px; font-weight:900; font-size:13px; text-transform:capitalize; color:var(--text-main); }
#mob-modal .mob-d { text-align:center; padding:4px 0; line-height:1.05; } .mob-d b { display:block; font-size:16px; } .mob-d small { font-size:10px; color:var(--text-sec); font-weight:700; text-transform:uppercase; }
#mob-modal tr.mob-fest .mob-d, #mob-modal tr.mob-fest .mob-d small { color:#dc2626; }
#mob-modal tr.mob-today .mob-d b { background:#2563eb; color:#fff; border-radius:8px; padding:2px 0; }
#mob-modal .mob-c { vertical-align:top; padding:5px 4px; height:44px; border-radius:8px; background:color-mix(in srgb, var(--text-sec) 8%, transparent); cursor:pointer; overflow:hidden; }
#mob-modal .mob-c.past { background:none; cursor:default; }
.mob-w { display:block; font-weight:700; font-size:11px; line-height:1.2; overflow-wrap:break-word; hyphens:auto; color:var(--text-main); }
.mob-w i { color:var(--text-sec); font-style:normal; font-weight:600; }
.mob-c em { display:block; margin-top:3px; font-style:normal; font-weight:800; font-size:10px; line-height:1.15; }
#mob-modal .mob-c.mine { box-shadow:inset 0 0 0 2px #2563eb; }
#mob-modal .mob-c.vol { background:color-mix(in srgb, #22c55e 22%, transparent); } .mob-c.vol .mob-vol { color:#16a34a; }
#mob-modal .mob-c.ced { background:color-mix(in srgb, #ef4444 20%, transparent); } .mob-c.ced .mob-ced { color:#dc2626; text-transform:uppercase; }
#mob-modal .mob-c.ced.vol { background:linear-gradient(180deg,color-mix(in srgb, #ef4444 20%, transparent) 55%,color-mix(in srgb, #22c55e 22%, transparent) 55%); }
.mob-c.iv .mob-vol { color:#15803d; }
.mob-c.sel { outline:3px solid #f59e0b; outline-offset:-1px; }
.mob-sheet { position:absolute; left:0; right:0; bottom:0; z-index:5; background:var(--bg-card); border-top:1px solid var(--border); border-radius:16px 16px 0 0; box-shadow:0 -12px 30px -12px rgba(15,23,42,.45); padding:12px 16px calc(14px + env(safe-area-inset-bottom,0px)); }
.mob-sh-h { display:flex; align-items:center; gap:8px; } .mob-sh-h b { flex:1; font-size:15px; text-transform:capitalize; }
.mob-sh-h .ch-ib { border:none; background:none; color:var(--text-sec); cursor:pointer; display:flex; padding:4px; }
.mob-sheet p { margin:6px 0; font-size:14px; } .mob-red { color:#dc2626; font-weight:800; }
.mob-acts { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; }
.mob-btn { flex:1 1 160px; border:none; border-radius:12px; padding:12px 14px; font:800 14px/1.1 'Plus Jakarta Sans',sans-serif; cursor:pointer; color:#fff; background:#2563eb; }
.mob-btn.ok { background:#16a34a; } .mob-btn.vol { background:#16a34a; } .mob-btn.red { background:#dc2626; }
.mob-btn.ghost { background:transparent; color:var(--text-main); box-shadow:inset 0 0 0 1px var(--border); }
.mob-no { color:var(--text-sec); font-weight:600; }
.mob-sheet .mob-hint { font-size:13px; color:var(--text-sec); font-weight:600; background:color-mix(in srgb, var(--text-sec) 10%, transparent); padding:8px 10px; border-radius:10px; }
.mob-open { width:100%; display:grid; grid-template-columns:auto 1fr auto; align-items:center; gap:4px 12px; margin:4px 0 14px; padding:14px 16px; border:none; border-radius:18px; background:linear-gradient(135deg,#1e40af 0%,#2563eb 60%,#3b82f6 100%); color:#fff; text-align:left; cursor:pointer; font-family:'Plus Jakarta Sans',sans-serif; box-shadow:0 12px 26px -14px rgba(37,99,235,.8); -webkit-tap-highlight-color:transparent; }
.mob-open:active { transform:scale(.99); }
.mob-oi { width:46px; height:46px; border-radius:14px; background:rgba(255,255,255,.18); display:flex; align-items:center; justify-content:center; }
.mob-oi .material-icons-round { font-size:26px; color:#fff; }
.mob-ot { display:flex; flex-direction:column; min-width:0; } .mob-ot b { font-size:17px; font-weight:800; color:#fff; } .mob-ot small { font-size:12.5px; line-height:1.3; font-weight:600; color:rgba(255,255,255,.85); }
.mob-oc { color:#fff; opacity:.9; font-size:26px; }
.mob-ostats { grid-column:1 / -1; display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
.mob-ostats span { background:rgba(255,255,255,.18); color:#fff; padding:5px 10px; border-radius:999px; font-size:12px; font-weight:700; }
.mob-ostats span.red { background:#fee2e2; color:#b91c1c; } .mob-ostats span.green { background:#dcfce7; color:#166534; }
html.acct-ro .mob-open, html.acct-fam .mob-open { display:none; }
`;
    document.head.appendChild(st);
}


// ── Area Coordinatore: "Chi si offre" ────────────────────────────────────
// 29/11/2026 (Mat): un solo elenco, giorno per giorno: la fascia, chi la copre ora e chi si offre.
CC_SECTIONS.offerte = { title: 'Reperibilità cedute', sub: 'Fasce cedute dagli autisti e chi le prende: chi accetta la prende subito. Con Assegna decidi tu e il cambio entra subito nei turni.' };
const moCcRenderOrig = ccRenderSection;
ccRenderSection = function() {
    if(ccSection !== 'offerte' || !finalData.length) return moCcRenderOrig();
    renderCcOfferte(); ccUpdateNavCounts();
};
function moAllOffers() {   // { chiave: [nomi] } delle offerte ancora valide, senza quelle già assegnate a chi si è offerto
    const all = {};
    Object.keys(moData.off).forEach(n => Object.keys(moData.off[n] || {}).forEach(k => { if(moAlive(k) && moWhoHas(k) !== n) (all[k] = all[k] || []).push(n); }));
    return all;
}
function moNavCount() { const el = document.getElementById('cc-count-offerte'); if(el) { const n = moCercaKeys().length; el.textContent = n ? n : ''; } }
(function moInstall() {
    const rb = document.querySelector('#cc-nav button[data-sec="reperibilita"]');
    if(rb && !document.querySelector('#cc-nav button[data-sec="offerte"]')) {
        const b = document.createElement('button'); b.dataset.sec = 'offerte'; b.setAttribute('onclick', "ccGo('offerte')");
        b.innerHTML = '<span class="material-icons-round" style="font-size:20px">volunteer_activism</span><span>Reperibilità cedute</span><span class="cc-count" id="cc-count-offerte"></span>';
        rb.insertAdjacentElement('afterend', b);
    }
    const t = setInterval(() => { if(typeof fbReady !== 'undefined' && fbReady && !SERVER_MODE) { clearInterval(t); listenOfferte(); } }, 1500);
    setTimeout(() => clearInterval(t), 120000);
})();
function renderCcOfferte() {
    const main = document.getElementById('cc-main'), R = repData(), all = moAllOffers();
    const keys = moCercaKeys();
    const rows = moGroupByDay(keys).map(([date, ks]) => `<div class="mo-cc-day"><h4>${esc(repDateLabel(date, true))}</h4>${ks.map(k => { const s = moSplit(k)[1], who = moWhoHas(k);
        const ppl = (all[k] || []).map(n => { const d = drivers.find(x => x.originalName === n), why = d ? moBlock(d, date, s, R).replace(/^sei /, 'è ') : '';
            return `<span class="mo-cc-p"><b>${esc(repDisplayName(n))}</b>${why ? `<small class="no" title="${esc(why)}">⚠ ${esc(why)}</small>` : ''}<button class="cc-btn sm ${why ? '' : 'primary'}" onclick="moAssign('${k}','${esc(n)}')">Assegna</button></span>`; }).join('') || '<span class="cc-note">nessuno l’ha ancora presa</span>';
        return `<div class="mo-cc-row"><div class="mo-cc-k"><b>${REP_SLOTS[s].long}</b><small>la cede ${esc(repDisplayName(who) || 'nessuno')}</small></div><div class="mo-cc-ps">${ppl}</div></div>`; }).join('')}</div>`).join('');
    main.innerHTML = `<div class="cc-panel"><div class="cc-panel-body">
        ${rows || '<div class="cc-empty"><span class="material-icons-round">volunteer_activism</span>Nessuna reperibilità ceduta in questo momento.</div>'}
        <p class="cc-note" style="margin-top:14px">Quando un collega prende una fascia, chi la cede conferma dalla sua Mia pagina e il cambio entra da solo nei turni (ti arriva la notifica). Ogni cambio è nello Storico dei cambi, dove si può annullare.</p>
    </div></div>`;
}
// Il reperibile accetta chi si offre per una sua fascia
function moAccept(k, orig) { vibrate(); const me = moMe(); if(!me || moWhoHas(k) !== me) { ccToast('Questa fascia non è più tua.', true); return; } moAssign(k, orig, me); }
// Assegna (coordinatore) o Accetta (reperibile): la fascia passa a "orig" come una cessione
async function moAssign(k, orig, by) {
    by = by || 'COORD';
    const [date, s] = moSplit(k), R = repData(), tit = repTitolareOfSlot(R, date, s), who = moWhoHas(k);
    if(typeof isViewingArchive === 'function' && isViewingArchive()) { ccToast('Anno archiviato: sola lettura.', true); return; }
    if(!fbReady) { ccToast('Firebase non disponibile.', true); return; }
    if(typeof repCessioniEdits !== 'undefined' && repHas(repCessioniEdits, k)) { ccToast('Su questa fascia c’è una modifica non salvata in Modifica turni: salvala o annullala prima.', true); return; }
    const txt = `${repDisplayName(orig)} coprirà ${REP_SLOTS[s].long} di ${repDateLabel(date, true)}` + (who && who !== orig ? ` al posto di ${by === who ? 'te' : repDisplayName(who)}.` : '.') + ' Il cambio compare subito nel calendario.';
    const taker = by === orig;
    const ask = taker ? `Ti prendi ${REP_SLOTS[s].long} di ${repDateLabel(date, true)}${who ? ' al posto di ' + repDisplayName(who) : ''}? Viene inserita in automatico nei tuoi turni e ${who ? repDisplayName(who) : 'il coordinatore'} riceve un avviso e un messaggio in Chat.` : (who && by === who) ? `Dai ${REP_SLOTS[s].long} di ${repDateLabel(date, true)} a ${repDisplayName(orig)}? Viene inserita in automatico nei turni: da quel momento la copre ${repDisplayName(orig)}, che riceve un avviso e un messaggio in Chat.` : txt;
    if(!(await ccConfirm(by === 'COORD' ? 'Assegnare la fascia?' : taker ? 'Prendi la reperibilità?' : (who && by === who) ? 'Dai la tua reperibilità?' : 'Confermi il cambio?', ask, by === 'COORD' ? 'Assegna' : taker ? 'Me la prendo' : (who && by === who) ? 'La do' : 'Conferma'))) return;
    const now = new Date().toISOString(), del = firebase.firestore.FieldValue.delete(), batch = db.batch();
    const prev = R.ces[k] ? repToOrig(R.ces[k].newDriver) : '';
    const ces = orig === tit ? del : { date, slotIndex: s, timeSlot: REP_SLOTS[s].long.replace('–', '-'), originalDriver: repDisplayName(tit) || null, newDriver: repDisplayName(orig), requestId: 'mi-offro', updatedAt: now };
    batch.set(repDocRef(), { cessioni: { [k]: ces }, updatedAt: now }, { merge: true });
    const offDel = {}; Object.keys(moData.off).forEach(n => { if((moData.off[n] || {})[k]) offDel[n] = { [k]: del }; });
    if(offDel[orig]) offDel[orig][k] = now;   // l'offerta di chi la riceve resta, segnata come assegnata
    const asg = { to: orig, from: who || '', by, at: now };
    batch.set(moRef(), { asg: { [k]: asg }, cerca: { [k]: del }, off: offDel, vol: { [k]: del } }, { merge: true });
    addLogWrite(batch, [{ k: 'repc', key: k, prev: prev || null, next: orig === tit ? null : orig }], 'Mi offro' + (by === 'COORD' ? '' : ' (accettata da ' + repDisplayName(by) + ')'));
    vibrate(); ccToast('Un attimo…');
    const res = await commitWithConfirm(batch);
    if(res && res.error) { ccToast('Non riuscito (' + (res.error.code || 'errore') + '): riprova.', true); return; }
    // copia locale subito (poi arriva la conferma dall'ascolto)
    if(orig === tit) delete repCessioniSaved[k]; else repCessioniSaved[k] = { newDriver: ces.newDriver, originalDriver: ces.originalDriver, requestId: 'mi-offro', id: k };
    repInvalidate(); moData.asg[k] = asg; delete moData.cerca[k]; if(moData.vol) delete moData.vol[k];
    Object.keys(offDel).forEach(n => { if(n !== orig && moData.off[n]) delete moData.off[n][k]; });
    repAfterRemoteChange(); moAfterChange(); if(ccSection === 'offerte') renderCcOfferte(); moNavCount();
    if(taker) { seenMark('a|' + k + '|' + now); if(who) moChatThanks(who, k); ccToast(`Fatto: ${REP_SLOTS[s].label} di ${repDateLabel(date)} è tua, è già nei turni.${who ? ' ' + repDisplayName(who) + ' riceve avviso e messaggio.' : ''}`); }
    else { if(who && by === who && orig !== who) moChatThanks(orig, k, 'give'); ccToast(`Fatto: ${repDisplayName(orig)} copre ${REP_SLOTS[s].label} di ${repDateLabel(date)}. È già nei turni e riceve avviso${by === who ? ' e messaggio in Chat' : ''}.`); }
}

// ── Notifiche sul telefono (anche ad app chiusa) ─────────────────────────
// Il motore su GitHub (ogni 15 minuti) chiama serverExport(): qui si aggiungono i messaggi di
// "Mi offro". Ogni messaggio ha una chiave, così parte una volta sola; quelli dello stesso tipo
// per la stessa persona arrivano insieme in una notifica.
//   • qualcuno si offre → a chi copre ora quella fascia (e al coordinatore se era cercata)
//   • qualcuno cerca un sostituto → a tutti quelli che sono liberi in quella fascia
//   • fascia assegnata/accettata → a chi la riceve e a chi la lascia
function moServerMsgs() {
    const out = [], url = appBaseUrl() + '?mi=offro', recent = Date.now() - 3 * 864e5;
    const fresh = at => at && Date.parse(at) > recent, name = repDisplayName;
    // una fascia ceduta → a tutti quelli liberi in quella fascia
    moCercaKeys().forEach(k => { const c = moData.cerca[k]; if(!c || !fresh(c.at)) return;
        const [date, s] = moSplit(k), who = moWhoHas(k);
        const to = drivers.filter(d => !d.hidden && !d.test && d.originalName !== who && d.originalName !== c.by).map(d => d.originalName);   // a tutti (Mat)
        if(to.length) out.push({ key: 'mo-c|' + k + '|' + c.at, at: c.at, to, group: 'mo-c', title: 'Reperibilità in donazione', line: `${who ? name(who) + ': ' : ''}${moSlotLabel(k)}`, url, tag: 'mi-offro-cerca' }); });
    // cambio confermato (inserito nei turni) → a chi la prende, al coordinatore e, se l'ha deciso il coordinatore, a chi la lascia
    Object.keys(moData.asg).forEach(k => { const a = moData.asg[k]; if(!a || !moAlive(k) || !fresh(a.at)) return;
        if(a.by !== a.to) out.push({ key: 'mo-a|' + k + '|' + a.at, at: a.at, to: [a.to], group: 'mo-a', title: 'Reperibilità assegnata a te', line: `${moSlotLabel(k)} (dal coordinatore). È già nei turni.`, url, tag: 'mi-offro-a' });
        if(a.by !== 'COORD') out.push({ key: 'mo-ac|' + k + '|' + a.at, at: a.at, to: ['*coord*'], exclude: [a.to, a.by], group: 'mo-ac', title: 'Cambio di reperibilità inserito', line: `${moSlotLabel(k)}: ${name(a.from || a.by)} → ${name(a.to)}`, url, tag: 'mi-offro-ac' });
        if(a.from && a.from !== a.to && a.from !== a.by) out.push({ key: 'mo-f|' + k + '|' + a.at, at: a.at, to: [a.from], group: 'mo-f', title: a.by === a.to ? name(a.to) + ' si è preso la tua reperibilità' : 'Fascia passata a un collega', line: `${moSlotLabel(k)}${a.by === a.to ? '. È già nei turni.' : ': la copre ' + name(a.to) + ' (dal coordinatore)'}`, url, tag: 'mi-offro-f' }); });
    return out;
}
const moSrvOrig = serverExport;
serverExport = async function() {
    const X = await moSrvOrig();
    try { const doc = await moRef().get(); const x = doc.exists ? (doc.data() || {}) : {}, obj = v => (v && typeof v === 'object') ? v : {};
        moData = { off: obj(x.off), cerca: obj(x.cerca), asg: obj(x.asg), cnt: obj(x.cnt), lib: obj(x.lib), vol: obj(x.vol) }; X.moMsgs = moServerMsgs(); }
    catch(e) { console.error('Mi offro (motore):', e); X.moMsgs = []; }
    return X;
};

// Tocco sulla notifica: si apre la Mia pagina sulla scheda Reperibilità (?mi=offro o messaggio dal service worker)
function moOpenFromPush() { const go = () => { if(!finalData.length || !myCalDriver()) return setTimeout(go, 800); moMode = null; meTab = 'rep'; openMyPage(); }; go(); }
(function moPushOpen() {
    try { if(new URLSearchParams(location.search).get('mi') && !SERVER_MODE) moOpenFromPush(); } catch(e) {}
    try { navigator.serviceWorker && navigator.serviceWorker.addEventListener('message', e => { if(e.data && e.data.type === 'open-mi') moOpenFromPush(); }); } catch(e) {}
})();

function seenMark(id) { const x = moSeen(); x[id] = 1; x._v = 1; try { localStorage.setItem('mo_seen_v1', JSON.stringify(x)); } catch(e) {} }
// Messaggio in Chat (conversazione a due) a chi ha messo in donazione la fascia
// testi dei messaggi automatici in Chat (03/12/2026, Mat: tutto va segnalato ai diretti interessati)
function moChatText(kind, other, k) {
    const [date, s] = moSplit(k), first = (repDisplayName(other) || '').trim().split(/\s+/).pop(), nome = first ? first.charAt(0) + first.slice(1).toLowerCase() : '';
    const hi = `Ciao${nome ? ' ' + nome : ''}! 👋\n`, when = `📅 ${repDateLabel(date, true)}\n🕐 ${REP_SLOTS[s].long}`;
    if(kind === 'vol') return hi + `Mi offro per coprire la tua reperibilità:\n${when}\nSe vuoi, dal Calendario reperibilità puoi darmela con un tocco: viene inserita in automatico nei miei turni.`;
    if(kind === 'unvol') return hi + `Ritiro la mia disponibilità per la tua reperibilità:\n${when}\nNon posso più coprirla.`;
    if(kind === 'give') return hi + `Ti ho dato la mia reperibilità, come da tua disponibilità:\n${when}\nÈ già inserita in automatico nei tuoi turni. Grazie! 🚑`;
    return hi + `Mi prendo io la tua reperibilità che avevi messo in donazione:\n${when}\nÈ già inserita in automatico nei turni, non devi fare nulla. Buon riposo! 🚑`;
}
function moChatThanks(holder, k, kind) {
    try {
        if(typeof chatWrite !== 'function') return;
        const me = chatMyDriverKey(); if(!me) return;
        const other = String(holder).toUpperCase(), pair = [me, other].sort(), cid = 'd_' + chatSlug(pair[0]) + '__' + chatSlug(pair[1]);
        const [date, s] = moSplit(k), now = new Date().toISOString(), mid = chatNewId('m');
        const first = (repDisplayName(holder) || '').split(' ')[0];
        const nome = first ? first.charAt(0) + first.slice(1).toLowerCase() : '';
        const text = moChatText(kind || 'take', holder, k);
        const patch = { msg: { [mid]: { c: cid, a: me, t: text, at: now } }, conv: { [cid]: chatData.conv[cid] ? { last: now } : { name: '', members: pair, by: me, at: now, last: now } } };
        if(!chatData.conv[cid]) chatData.conv[cid] = patch.conv[cid];
        chatData.msg[mid] = patch.msg[mid]; if(chatSeen) chatSeen.add(mid);
        chatWrite(patch);
    } catch(e) { console.error('Mi offro, chat:', e); }
}
