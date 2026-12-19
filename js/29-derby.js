// ═══ DERBY DEL 118 (14/12/2026, richiesta di Mat) ═════════════════════════════════════
// Il Derby è una pagina a parte (cartella derby/ di questa app, uguale in autisti e infermieri).
// Prima di aprirla l'app le lascia il mese attuale dei turni, già disegnato come nel
// calendario (localStorage 'derby118_snap', stesso sito github.io): il gioco non legge
// niente da Firebase per i turni. Stesso codice nell'app infermieri (DERBY_TEAM 'I').
const DERBY_URL = 'https://centrale118rsm-code.github.io/Giochi-ps/derby/';   // il Derby è nel repository Giochi-ps (19/12/2026), le app restano solo per i turni
const DERBY_TEAM = 'A';
function derbySnapshot() {
    const now = new Date(), snap = { v: 1, team: DERBY_TEAM, at: Date.now(), y: now.getFullYear(), m: now.getMonth(), me: '', cols: [], days: [], back: location.href.split('#')[0] };
    try { const me = typeof myOwnDriver === 'function' ? myOwnDriver() : null; if(me) snap.me = me.originalName || me.name; } catch(e) {}
    try {
        const cols = (typeof rtVisibleCols === 'function' ? rtVisibleCols() : drivers).filter(d => d && !d.test && !d.hidden);
        snap.cols = cols.map(d => String(d.name || d.originalName || ''));
        const b = monthBlocks().find(b => MONTH_MAP[b.name] === now.getMonth() && shiftRowYear(b.start) === now.getFullYear());
        if(!b) return snap;
        const keep = rtCols; rtCols = cols;
        try {
            for(let i = b.start; i <= b.end; i++) {
                const tr = buildDayRow(i, now), td = tr.querySelector('td.td-date');
                const dNum = parseInt(finalData[i][1].v), dt = new Date(snap.y, snap.m, dNum);
                const num = sel => { const e = td && td.querySelector(sel + ' b'); return e ? +e.textContent || 0 : 0; };
                const hol = td && td.querySelector('.holiday-name');
                snap.days.push({
                    d: dNum, wd: ((td && td.querySelector('small')) || {}).textContent || '',
                    red: !!(td && td.classList.contains('date-red')), sun: dt.getDay() === 0, hol: hol ? hol.textContent.trim() : '',
                    m: num('.dsc-m'), p: num('.dsc-p'),
                    cells: [...tr.querySelectorAll('td[data-col]')].map(c => {
                        const cell = c.querySelector('.cell'); if(!cell) return { c: 'empty', t: '-', h: '' };
                        const k = [...cell.classList].find(x => /^(t-|d-|spec-|empty$)/.test(x)) || (cell.style.background ? '' : 't-R');
                        const tt = cell.querySelector('.time-tag'), x = cell.cloneNode(true);
                        x.querySelectorAll('.time-tag,.rep-r,.perm-tag,img,.material-icons-round,.note-flag,.chk-flag').forEach(e => e.remove());
                        return { c: k || 't-R', t: x.textContent.replace(/\s+/g, ' ').trim().slice(0, 24), h: tt ? tt.textContent.trim() : '' };
                    })
                });
            }
        } finally { rtCols = keep; }
    } catch(e) { console.warn('Derby: mese non preparato', e); }
    return snap;
}
function openDerby() {
    try { localStorage.setItem('derby118_snap', JSON.stringify(derbySnapshot())); } catch(e) {}
    try { if(typeof setCurrentView === 'function') setCurrentView('Derby del 118'); } catch(e) {}
    // 19/12/2026 (Mat): il Derby vive nel repository Giochi-ps. Stesso sito github.io = stessa memoria del telefono;
    // dalla copia su Firebase (altro sito) il mese viaggia nell'indirizzo, dopo il # (non arriva a nessun server).
    let u = DERBY_URL;
    try { if (location.origin !== new URL(DERBY_URL).origin) u += '#s=' + btoa(unescape(encodeURIComponent(localStorage.getItem('derby118_snap') || ''))); } catch (e) {}
    location.href = u;
}
