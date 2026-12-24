    // ═══ 13/12/2026 (Mat): NATALE E CAPODANNO in Equità + pagina «COME SI FANNO I TURNI» ═══
    // Natale e Capodanno: chi li ha fatti negli anni passati (file Excel 2022…, STORICO_FESTE) e quest'anno
    // (calendario dell'app), e a chi tocca la notte di Capodanno secondo la Bibbia («Capodanno a turno»).
    function fsCode(rowIdx, colIdx) {
        const { sub, own } = festCell(rowIdx, colIdx);
        if(sub && SPECIAL_SUBCODES[sub] !== undefined && sub !== 'z') return '·' + sub;
        const u = own.toUpperCase().replace(/\s+/g, '');
        if(!own || own === '-') return '';
        if(u === 'M+N' || u === 'MN') return 'M+N';
        if(/^[a-z]/.test(own)) return /^r/i.test(own) ? 'r' : own.charAt(0).toLowerCase();
        if(u === 'SM') return 'S';
        if(u === 'RIPOSO') return 'R';
        return ['M', 'P', 'N', 'S', 'R'].includes(u) ? u : '';
    }
    // giorni dell'app: { 'AAAA-MM-GG': rowIdx }
    function fsRows() { const o = {}; try { draftDaysAll().forEach(dd => o[ymd(dd.date)] = dd.rowIdx); } catch(e) {} return o; }
    function fsKey(map, d) { if(!map) return null; const up = String(d.originalName || d.name || '').toUpperCase().trim(), ks = Object.keys(map);
        return ks.find(k => k === up) || ks.find(k => up.startsWith(k) || k.startsWith(up)) || ks.find(k => k.split(' ')[0] === up.split(' ')[0]) || null; }
    // [24, 25, 26, 31 dicembre, 1 gennaio] dell'anno y per la persona d
    function fsYear(y, d, rows) {
        const live = k => { const r = rows[k]; return r === undefined ? null : fsCode(r, d.idx); };
        const RI = yearInfo[y] && yearInfo[y].closed && yearInfo[y].rias, S = (RI && RI.feste) || (typeof STORICO_FESTE !== 'undefined' && STORICO_FESTE[y]) || null, k = fsKey(S, d), old = k ? S[k] : null;
        const out = ['12-24', '12-25', '12-26', '12-31', '01-01'].map((md, i) => { const v = live(y + '-' + md); return v !== null && (v || !old) ? v : (old ? old[i] || '' : null); });
        return out.every(v => v === null) ? null : out.map(v => v || '');
    }
    const FS_WORK = c => ['M', 'P', 'N', 'M+N', 'm', 'p'].includes(c);
    const FS_ABS = { f: 'ferie', v: 'ferie res.', ng: 'fest. non god.', nl: 'fest. non lav.', m: 'malattia', p: 'permesso', pn: 'perm. notte', r: 'recupero', pl: 'perm. legge', ps: 'p. sindacale', c: 'studio', gr: 'gravidanza', l: 'lutto', s: 'sport', e: 'aspettativa', k: 'distacco' };
    function fsWhat(c) { if(!c) return '—'; if(c.charAt(0) === '·') return FS_ABS[c.slice(1)] || 'assente';
        return { M: 'mattina', P: 'pomeriggio', N: 'notte', 'M+N': 'mattina + notte', m: 'mattina', p: 'pomeriggio', S: 'smonto', R: 'riposo', r: 'riposo' }[c] || c; }
    // Natale dell'anno: notte del 24 (la notte di Natale), oppure mattina/pomeriggio/notte del 25
    function fsNatale(a) { if(!a) return null;
        if(a[0] === 'N' || a[0] === 'M+N') return { on: true, star: true, t: 'Notte di Natale', s: 'N 24' };
        if(FS_WORK(a[1])) return { on: true, t: 'Natale, ' + fsWhat(a[1]) + (a[1] === 'N' ? ' (25 sera)' : ''), s: (a[1].toUpperCase().replace('M+N', 'M+N')) + ' 25' };
        return { on: false, t: 'Natale: ' + fsWhat(a[1]), s: fsWhat(a[1]) }; }
    // Capodanno dell'anno y: notte del 31 dicembre (la notte di Capodanno), oppure mattina/pomeriggio del 31 o dell'1/1 dopo
    function fsCapo(a, next) { if(!a) return null; const g1 = next ? next[4] : '';
        if(a[3] === 'N' || a[3] === 'M+N') return { on: true, star: true, t: 'Notte di Capodanno', s: 'N 31' };
        if(FS_WORK(g1)) return { on: true, t: '1° gennaio, ' + fsWhat(g1), s: g1.toUpperCase() + ' 1/1' };
        if(FS_WORK(a[3])) return { on: true, t: '31 dicembre, ' + fsWhat(a[3]), s: a[3].toUpperCase() + ' 31' };
        return { on: false, t: '31 dicembre: ' + fsWhat(a[3]), s: fsWhat(a[3]) }; }
    function fsData() {
        const rows = fsRows(), y0 = Math.min(2022, SHIFT_YEAR), y1 = SHIFT_YEAR, ppl = drivers.filter(d => !d.hidden && !d.isExtra);
        const years = []; for(let y = y0; y <= y1; y++) years.push(y);
        const P = ppl.map(d => {
            const A = {}; years.concat([y1 + 1]).forEach(y => A[y] = fsYear(y, d, rows));
            const cells = years.map(y => ({ y, nat: fsNatale(A[y]), cap: fsCapo(A[y], A[y + 1]) }));
            const capN = cells.filter(c => c.cap && c.cap.star), natN = cells.filter(c => c.nat && c.nat.star);
            const past = capN.filter(c => c.y < y1);
            return { d, cells, capN: capN.length, natN: natN.length, lastCap: past.length ? past[past.length - 1].y : 0, thisCap: cells.some(c => c.y === y1 && c.cap && c.cap.star), inData: cells.filter(c => c.nat || c.cap).length, first: (cells.find(c => c.nat || c.cap) || {}).y };
        }).filter(p => p.inData);
        return { years, P };
    }
    // chi non l'ha mai fatta viene prima, e tra loro chi è nei dati da più anni
    const fsWait = p => p.lastCap || ((p.first || SHIFT_YEAR) - 100);
    function fsHtml() {
        const { years, P } = fsData(), y1 = SHIFT_YEAR;
        if(!P.length) return '<div class="nq-empty">Nessun dato.</div>';
        const per = Math.max(1, ...years.map(y => P.filter(p => p.cells.find(c => c.y === y && c.cap && c.cap.star)).length));
        const now = P.filter(p => p.thisCap).map(p => p.d.name);
        const order = P.filter(p => !p.thisCap).sort((a, b) => fsWait(a) - fsWait(b) || a.capN - b.capN || a.d.name.localeCompare(b.d.name));
        const cell = (x, k) => !x ? '<span class="fs-c none">—</span>' : `<span class="fs-c ${x.star ? 'star' : x.on ? 'on' : 'off'} ${k}" title="${esc(x.t)}">${esc(x.s)}</span>`;
        const head = `<tr><th>Nome</th>${years.map(y => `<th class="${y === y1 ? 'now' : ''}">${y}</th>`).join('')}<th title="Notti di Natale (24 sera)">N. Natale</th><th title="Notti di Capodanno (31 sera)">N. Capod.</th></tr>`;
        const body = P.slice().sort((a, b) => a.d.name.localeCompare(b.d.name)).map(p => `<tr class="${p.d.idx === (prefMe() || {}).idx ? 'me' : ''}"><th>${esc(p.d.name)}</th>${p.cells.map(c => `<td class="${c.y === y1 ? 'now' : ''}">${cell(c.nat, 'nat')}${cell(c.cap, 'cap')}</td>`).join('')}<td class="fs-n">${p.natN}</td><td class="fs-n">${p.capN}</td></tr>`).join('');
        const next = order.slice(0, per), rest = order.slice(per);
        const lab = p => `${esc(p.d.name)} <small>${p.lastCap ? 'ultima ' + p.lastCap : 'mai fatta' + (p.first ? ' (dati dal ' + p.first + ')' : '')}</small>`;
        return `<div class="nq-note"><span class="material-icons-round">info</span><div><b>Notte di Capodanno una volta per uno, a turno anno per anno</b> (regola della Bibbia «Capodanno a turno»). Nella tabella, per ogni anno: sopra Natale (notte del 24 o turno del 25), sotto Capodanno (notte del 31, o turno del 31 o dell’1 gennaio). In evidenza le notti. Anni passati dai file Excel, il ${y1} dal calendario.</div></div>
            <div class="fs-who"><div><small>Notte di Capodanno ${y1}</small><b>${now.length ? now.map(esc).join(', ') : 'ancora da mettere'}</b>${now.length ? '<em>già nei turni</em>' : ''}</div>
            <div><small>A chi tocca ${now.length ? 'il ' + (y1 + 1) : 'quest’anno'}</small><b>${next.map(lab).join('<br>') || '—'}</b><em>chi non la fa da più tempo</em></div></div>
            ${rest.length ? `<div class="fs-order"><small>Poi, in ordine:</small> ${rest.map(lab).join(' · ')}</div>` : ''}
            <div class="fs-wrap"><table class="fs-t"><thead>${head}</thead><tbody>${body}</tbody></table></div>
            <div class="nq-leg"><span><span class="fs-c star">N 31</span> notte (Natale o Capodanno) <span class="fs-c on">M 25</span> lavorato di giorno <span class="fs-c off">ferie</span> non lavorato e perché</span></div>`;
    }
    EQ_CATS.push({ k: 'feste', label: 'Natale e Capodanno', icon: 'celebration', desc: '' });
    const fsOldRender = window.renderEquity;
    window.renderEquity = function() {
        if(eqCat !== 'feste') return fsOldRender();
        document.querySelectorAll('#eq-modal .ab-period button').forEach(b => b.classList.toggle('active', b.dataset.p === eqPeriod));
        document.getElementById('eq-cats').innerHTML = EQ_CATS.map(c => `<button class="${c.k === eqCat ? 'on' : ''}" onclick="eqSetCat('${c.k}')"><span class="material-icons-round">${c.icon}</span>${c.label}</button>`).join('');
        document.getElementById('eq-pairs').innerHTML = ''; document.getElementById('eq-note').innerHTML = '';
        document.getElementById('eq-grid').innerHTML = `<div class="nq fs">${fsHtml()}</div>`;
    };

    // ── COME SI FANNO I TURNI: la Bibbia in sola lettura, per tutti (menu ☰). Si aggiorna da sola quando
    //    l'amministratore cambia la classifica (stesso documento ascoltato da bbListen). ──
    const RG_LIV = { oro: { l: 'Oro', d: 'Vengono prima di tutto: non si saltano mai.', col: '#b45309' }, argento: { l: 'Argento', d: 'Si seguono sempre, quando le regole d’oro lo permettono.', col: '#64748b' }, bronzo: { l: 'Bronzo', d: 'Preferenze: si seguono quando si può.', col: '#9a3412' } };
    function rgHtml() {
        const L = bbList().filter(x => x.on), up = bbDoc && bbDoc.updatedAt ? new Date(bbDoc.updatedAt) : null;
        const sec = Object.keys(RG_LIV).map(lv => { const xs = L.filter(x => x.liv === lv); if(!xs.length) return '';
            return `<section class="rg-sec" style="--lc:${RG_LIV[lv].col}"><h4><span class="rg-medal">${RG_LIV[lv].l}</span>${esc(RG_LIV[lv].d)}</h4><ol>${xs.map(x => `<li><b>${esc(bbShort(x))}</b><span>${esc(x.t || '')}</span>${x.e || x.own ? '' : '<em>per ora la segue chi fa i turni, non ancora in automatico</em>'}</li>`).join('')}</ol></section>`; }).join('');
        return `<p class="rg-intro">Queste sono le regole che seguono i turni, dalla più importante. Nello stesso livello conta di più quella più in alto. Le decide il responsabile dei turni: quando cambiano, questa pagina si aggiorna da sola.${up && !isNaN(up) ? ` <small>Ultima modifica: ${up.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}.</small>` : ''}</p>${sec || '<div class="nq-empty">Nessuna regola attiva.</div>'}`;
    }
    function openRegole() {
        try { closeMenu(); } catch(e) {} vibrate();
        let m = document.getElementById('rg-modal');
        if(!m) { m = document.createElement('div'); m.id = 'rg-modal'; m.onclick = e => closeRegole(e);
            m.innerHTML = `<div class="modal-content" onclick="event.stopPropagation()"><div class="modal-header hc-header-badge"><div class="header-text"><h3><span class="material-icons-round">gavel</span>Come si fanno i turni</h3><span>Le regole dei turni, in ordine di importanza</span></div><button class="btn-close-modal" onclick="closeRegole()"><span class="material-icons-round">close</span></button></div><div class="modal-body" id="rg-body"></div></div>`;
            document.body.appendChild(m); }
        try { bbListen(); } catch(e) {}
        document.getElementById('rg-body').innerHTML = rgHtml();
        m.style.display = 'flex'; setTimeout(() => m.classList.add('open'), 10);
        try { setCurrentView('Come si fanno i turni'); } catch(e) {}
    }
    function closeRegole(e) { if(e && e.target !== e.currentTarget) return; const m = document.getElementById('rg-modal'); if(!m) return; m.classList.remove('open'); setTimeout(() => { if(!m.classList.contains('open')) m.style.display = 'none'; }, 300); }
    // aggiornamento dal vivo: quando arriva la Bibbia nuova si ridisegna anche questa pagina
    const rgOldRenderSoon = window.adm2RenderSoon;
    window.adm2RenderSoon = function() { try { const m = document.getElementById('rg-modal'); if(m && m.classList.contains('open')) document.getElementById('rg-body').innerHTML = rgHtml(); } catch(e) {} return rgOldRenderSoon && rgOldRenderSoon.apply(this, arguments); };
