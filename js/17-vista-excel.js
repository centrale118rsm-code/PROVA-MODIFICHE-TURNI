// ═══ VISTA "COME L'EXCEL" (29/11/2026, richiesta di Mat) ══════════════════════
// Il calendario disegnato il più possibile come il foglio TURNI di Autisti 2026.xlsm:
// in alto ferie e permessi che restano, i nomi con un colore per persona, le sigle del file
// (MAT, POM, NOTT, SM, R, matt, pome, ripo, MAT/R…), il giorno anche a destra e la colonna
// della reperibilità con il titolare. Si sceglie da ☰ › Calendario › Vista.
(function() {
    CAL_VIEWS.push(['excel', 'Come l’Excel', 'grid_on', 'Come il file Excel Autisti 2026: sigle del file, un colore per persona, reperibile a destra.']);
    const XL_COLS = ['#e11d48', '#0891b2', '#c026d3', '#f59e0b', '#2563eb', '#64748b', '#7c3aed', '#0f172a', '#475569', '#16a34a', '#db2777', '#0d9488'];
    const XL_WD = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
    const XL_CODE = { M: ['MAT', 'xm'], P: ['POM', 'xp'], N: ['NOTT', 'xn'], S: ['SM', 'xs'], SM: ['SM', 'xs'], R: ['R', 'xr'],
        m: ['matt', 'xm'], p: ['pome', 'xp'], r: ['ripo', 'xr'], 'M+N': ['MAT+N', 'xn'] };
    // assenze (riga sotto il turno nel file): scritte intere e colore pieno come nell'Excel
    const XL_ABS = { f: ['congedo', '#fde047'], v: ['ferie residue', '#fdba74'], m: ['malattia', '#f9a8d4'], p: ['permesso', '#86efac'],
        pn: ['permesso notte', '#4ade80'], pl: ['permesso legge', '#5eead4'], r: ['recupero', '#f0abfc'], nl: ['festivo non lavorato', '#a5f3fc'],
        ng: ['festivo non goduto', '#a5f3fc'], k: ['distacco', '#cbd5e1'], c: ['permesso studio', '#bbf7d0'], x: ['', '#e2e8f0'] };
    function xlOn() { return !!(prefs && prefs.calView === 'excel') && !coordEditModeActive && !SERVER_MODE && !calOverview; }
    function xlCell(c) {
        let v = String((c && c.v) || '').trim(), sub = String((c && c.subV) || '').trim();
        let rep = /\/R$/i.test(v); if(rep) v = v.replace(/\/R$/i, '').trim();
        const ab = sub ? (XL_ABS[sub] || XL_ABS[sub.toLowerCase()] || [(typeof SPECIAL_SUBCODES !== 'undefined' && SPECIAL_SUBCODES[sub.toLowerCase()] || sub).toLowerCase(), '#e2e8f0']) : null;
        if(ab) return { t: (ab[0] || '') + (rep ? '/R' : ''), cls: 'xa', bg: ab[1] };
        if(!v || v === '-') return { t: '', cls: '' };
        const k = XL_CODE[v] || XL_CODE[v.toUpperCase()] || [v, ''];
        return { t: k[0] + (rep ? '/R' : ''), cls: k[1] + (rep ? ' xrep' : '') };
    }
    function xlRender() {
        const box = document.getElementById('xl-body'); if(!box) return;
        if(!finalData.length) { box.innerHTML = '<div style="padding:20px;text-align:center">Sto caricando i turni…</div>'; return; }
        const me = prefMe();
        let act = drivers.filter(d => !d.hidden);
        if(selectedDrivers && selectedDrivers.size) act = act.filter(d => selectedDrivers.has(d.idx) || (me && d.idx === me.idx));
        const all = buildDaysIndex(), R = repData(), today = ymd(new Date());
        const col = (d, i) => XL_COLS[i % XL_COLS.length];
        const n0 = v => Math.max(0, v | 0);
        const counts = act.map(d => { try { const a = absCountFor(d, all); return { co: a.max.co - a.allow.co, pn: a.max.pn - a.allow.pn, sp: a.max.sp - a.allow.sp, pl: 14 - ((a.hours && a.hours.pl) || 0) }; } catch(e) { return null; } });
        let h = `<table class="xl-t"><thead>
            <tr class="xl-r1"><th class="xl-d xl-lab">FERIE</th>${act.map((d, i) => { const c = counts[i]; return `<th style="--pc:${col(d, i)}"><span class="xl-n">${c ? n0(c.co) : ''}</span><span class="xl-pn">pn ${c ? n0(c.pn) : ''}</span></th>`; }).join('')}<th class="xl-d xl-d2"></th><th class="xl-rep"></th></tr>
            <tr class="xl-r2"><th class="xl-d xl-lab">PERMES</th>${act.map((d, i) => { const c = counts[i]; return `<th style="--pc:${col(d, i)}"><span class="xl-h">h${c ? n0(c.pl) : ''}</span><span class="xl-gg">gg ${c ? n0(c.sp) : ''}</span></th>`; }).join('')}<th class="xl-d xl-d2"></th><th class="xl-rep"></th></tr>
            <tr class="xl-r3"><th class="xl-d"></th>${act.map((d, i) => `<th class="xl-name${me && d.idx === me.idx ? ' xl-me' : ''}" style="--pc:${col(d, i)}">${esc(d.name)}</th>`).join('')}<th class="xl-d xl-d2"></th><th class="xl-rep xl-rep-h">REPERIBILITÀ</th></tr>
            </thead><tbody>`;
        monthBlocks().forEach(b => {
            h += `<tr class="xl-month" id="xl-m-${b.start}"><td colspan="${act.length + 3}"><span>${b.name}</span> ${shiftRowYear(b.start)}</td></tr>`;
            for(let i = b.start; i <= b.end; i++) {
                const row = finalData[i]; if(!row) continue;
                const y = shiftRowYear(i), mi = MONTH_MAP[row[0].v], dn = parseInt(row[1].v), dt = new Date(y, mi, dn), wd = dt.getDay(), iso = ymd(dt);
                const hol = HOLIDAYS[`${mi}-${dn}`], red = wd === 0 || wd === 6 || hol;
                const nev = typeof noteEvDateAttrs === 'function' ? noteEvDateAttrs(iso) : null;   // 04/12: evento per tutti, lampeggia
                const dcell = `<td class="xl-d${red ? ' xl-red' : ''}${hol ? ' xl-hol' : ''}${nev ? ' note-ev' : ''}"${nev ? nev.style + ` title="${esc(nev.title)}"` : hol ? ` title="${esc(hol)}"` : ''}><b>${dn}</b> <span>${XL_WD[wd]}</span>${nev ? nev.tag : ''}</td>`;
                const tit = R.tit[iso] || '';
                h += `<tr class="${iso === today ? 'xl-today' : ''}${wd === 0 ? ' xl-sun' : ''}" data-iso="${iso}">${dcell}${act.map((d, k) => { const c = xlCell(row[d.idx]);
                    return `<td class="xl-c ${c.cls}${me && d.idx === me.idx ? ' xl-me' : ''}" style="--pc:${col(d, k)}${c.bg ? ';--ab:' + c.bg : ''}">${esc(c.t)}</td>`; }).join('')}${dcell.replace('class="xl-d', 'class="xl-d xl-d2')}<td class="xl-rep">${tit ? esc(repDisplayName(tit)) : ''}</td></tr>`;
            }
        });
        box.innerHTML = h + '</tbody></table>';
    }
    function xlToday() { const sc = document.getElementById('xl-scroll'), r = document.querySelector('#xl-body tr.xl-today'); if(sc && r) { const th = document.querySelector('#xl-body thead'); sc.scrollTop = Math.max(0, r.offsetTop - (th ? th.offsetHeight : 74) - 2 * r.offsetHeight); } }
    function xlSync() {
        const v = document.getElementById('xl-view'); if(!v) return;
        const on = xlOn(), was = v.classList.contains('open');
        v.classList.toggle('open', on); document.body.classList.toggle('cal-xl', on);
        if(on) { xlRender(); if(!was) setTimeout(xlToday, 30); }
    }
    const v = document.createElement('div'); v.id = 'xl-view'; v.setAttribute('aria-label', 'Calendario come l’Excel');
    v.innerHTML = '<div class="xl-scroll" id="xl-scroll"><div id="xl-body"></div></div>';
    document.body.appendChild(v);
    const oldDd = window.ddSync;
    window.ddSync = function() { const r = oldDd.apply(this, arguments); try { xlSync(); } catch(e) { console.warn(e); } return r; };
    const oldToday = window.scrollToToday;
    window.scrollToToday = function() { if(xlOn()) { xlToday(); return; } return oldToday.apply(this, arguments); };
    window.xlRender = xlRender;
    setTimeout(xlSync, 0);
})();
