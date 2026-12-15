// ═══ SALDO ORE NELLA BARRA FRA LE SETTIMANE (15/12/2026, richiesta di Mat) ═══════════════
// In Modifica turni, nella fascia blu sotto ogni domenica, per ogni operatore: il saldo ore a
// fine settimana (come il "saldo del lunedì" del file Excel: parte dal riporto dell'anno prima)
// e, se c'è posto, quanto ha fatto quella settimana rispetto al contratto. Stesso calcolo del
// Foglio del Conteggio orario (hsPersonCalc): prosegue nei mesi dell'anno dopo senza azzerarsi.
let wkSalCache = { key: null, data: null, by: {} };
function wkSalData(fresh) {
    const key = [serviceSpanVer, hoursCarry && hoursCarry.year, drivers.length, SHIFT_YEAR].join('|');
    if(!fresh && wkSalCache.key === key && wkSalCache.data === finalData) return wkSalCache.by;
    const all = hsDaysIndex(), by = {};
    drivers.forEach(d => {
        if(d.hidden) return;
        let p; try { p = hsPersonCalc(d, all); } catch(e) { console.warn('Saldo settimana:', e); return; }
        if(!p.inYear) return;
        const m = {}; p.weeks.forEach(w => { if(w.inS && w.to.getDay() === 0) m[ymd(w.to)] = { bal: w.bal, wk: w.bal - w.start }; });
        by[d.idx] = m;
    });
    wkSalCache = { key, data: finalData, by };
    return by;
}
function wkSalPaint(fresh) {
    const tb = document.getElementById('table-body'); if(!tb) return;
    if(!coordEditModeActive || !finalData.length) { tb.querySelectorAll('.wk-sal').forEach(e => e.remove()); return; }
    let by; try { by = wkSalData(fresh); } catch(e) { console.warn('Saldo settimana:', e); return; }
    const cw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cell-w')) || 120;
    const lvl = cw >= 150 ? 2 : cw >= 96 ? 1 : 0;   // colonne strette: solo il numero
    const sg = m => Math.abs(m) < 1 ? '0:00' : (m > 0 ? '+' : '') + hsHM(m);
    const cl = m => Math.abs(m) < 1 ? '' : (m < 0 ? 'neg' : 'pos');
    tb.querySelectorAll('tr.week-end[data-row]').forEach(tr => {
        const iso = repRowDate(+tr.dataset.row);
        tr.querySelectorAll('td[data-col]').forEach(td => {
            const x = iso && by[+td.dataset.col] && by[+td.dataset.col][iso];
            let s = td.querySelector(':scope > .wk-sal');
            if(!x) { if(s) s.remove(); return; }
            if(!s) { s = document.createElement('span'); s.className = 'wk-sal'; td.appendChild(s); }
            const html = `${lvl ? `<i>SALDO${lvl > 1 ? ' ORE' : ''}</i>` : ''}<b class="${cl(x.bal)}">${sg(x.bal)}</b>${lvl > 1 ? `<small>sett. ${sg(x.wk)}</small>` : ''}<u>⇧</u>`;
            if(s.dataset.h !== html) { s.innerHTML = html; s.dataset.h = html; }
            s.title = `Saldo ore a fine settimana: ${sg(x.bal)} (in questa settimana ${sg(x.wk)} rispetto al contratto)`;
        });
    });
}
