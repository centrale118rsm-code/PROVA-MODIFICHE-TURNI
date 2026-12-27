    // ═══ 27/12/2026 (Mat): PROSPETTO ASSENZE ANNI PROSSIMI in Equità (Natale e Capodanno) — IN LAVORAZIONE ═══
    // Previsione, solo da guardare: non scrive turni e non entra nella generazione. Parte dagli stessi dati di
    // «Natale e Capodanno» (STORICO_FESTE + calendario) e, anno per anno, sceglie:
    //  1) la notte di Capodanno e la notte di Natale: chi non la fa da più tempo (come fsHtml), mai la stessa persona a entrambe;
    //  2) chi resta a casa: chi finora è stato a casa meno di quanto gli spettava. Ogni anno a tutti spetta la stessa
    //     quota (posti a casa / persone in servizio), quindi chi è arrivato da poco non parte né avanti né indietro.
    // Gli altri sono in turno. Dove il calendario ha già i turni veri si mostrano quelli.
    const FP_YEARS = 5, FP_OUT = ['·m', '·gr', '·l', '·e'];   // malattia, gravidanza, lutto e aspettativa: l'anno non conta né a favore né contro
    let fpSel = null;
    // 'N' = notte della vigilia, 'T' = in turno il giorno di festa, 'C' = a casa, null = non si sa / non conta
    function fpNat(a) { if(!a) return null;
        if(a[0] === 'N' || a[0] === 'M+N') return 'N';
        if(FS_WORK(a[1])) return 'T';
        return !a[1] || FP_OUT.includes(a[1]) ? null : 'C'; }
    function fpCap(a, next) { const g1 = next ? next[4] : '';
        if(a && (a[3] === 'N' || a[3] === 'M+N')) return 'N';
        if(FS_WORK(g1)) return 'T';
        return !g1 || FP_OUT.includes(g1) ? null : 'C'; }
    function fpData() {
        const rows = fsRows(), y0 = Math.min(2022, SHIFT_YEAR), cov = coverageMin, nN = cov.N, nT = cov.M + cov.P + cov.N;
        const ppl = drivers.filter(d => !d.hidden && !d.isExtra);
        const P = ppl.map(d => { const A = {}; for(let y = y0; y <= SHIFT_YEAR + 2; y++) A[y] = fsYear(y, d, rows);
            return { d, A, h: { nat: {}, cap: {} }, real: { nat: {}, cap: {} }, quota: { nat: 0, cap: 0 } }; })
            .filter(p => { const ys = Object.keys(p.A).filter(y => +y <= SHIFT_YEAR && p.A[y] && p.A[y].some(Boolean)); return !ys.length || +ys[ys.length - 1] >= SHIFT_YEAR - 1; });
        const F = { nat: (p, y) => fpNat(p.A[y]), cap: (p, y) => fpCap(p.A[y], p.A[y + 1]) };
        // un anno è già scritto se nel calendario c'è almeno metà della gente che serve
        const done = (k, y) => P.filter(p => ['N', 'T'].includes(F[k](p, y))).length >= (nN + nT) / 2;
        const count = (k, y) => { const S = P.filter(p => p.h[k][y]), q = S.length ? S.filter(p => p.h[k][y] === 'C').length / S.length : 0;
            S.forEach(p => p.quota[k] += q - (p.h[k][y] === 'C' ? 1 : 0)); };
        const wait = (p, k) => { const ys = Object.keys(p.h[k]).map(Number), n = ys.filter(y => p.h[k][y] === 'N');
            return { last: n.length ? Math.max(...n) : (ys.length ? Math.min(...ys) : SHIFT_YEAR) - 100, n: n.length }; };
        const byWait = k => (a, b) => { const x = wait(a, k), z = wait(b, k); return x.last - z.last || x.n - z.n || a.d.name.localeCompare(b.d.name); };
        const home = (k, y, bonus) => { const L = P.filter(p => !p.h[k][y]), n = Math.max(0, L.length - nT);
            const sc = p => p.quota[k] - (p.h[k][y - 1] === 'C' ? 1.5 : 0) + bonus(p);
            L.sort((a, b) => sc(b) - sc(a) || (a.quota.nat + a.quota.cap < b.quota.nat + b.quota.cap ? 1 : -1)).forEach((p, i) => p.h[k][y] = i < n ? 'C' : 'T'); };
        const take = (k, y) => { P.forEach(p => { const v = F[k](p, y); if(v) p.h[k][y] = p.real[k][y] = v; }); };
        const years = [], isReal = {};
        for(let y = y0; years.length < FP_YEARS && y < SHIFT_YEAR + 20; y++) {
            const rn = y < SHIFT_YEAR || done('nat', y), rc = y < SHIFT_YEAR || done('cap', y);
            if(rn) take('nat', y); if(rc) take('cap', y);
            if(!rc) P.slice().sort(byWait('cap')).filter(p => p.h.nat[y] !== 'N').slice(0, nN).forEach(p => p.h.cap[y] = 'N');
            if(!rn) { P.slice().sort(byWait('nat')).filter(p => p.h.cap[y] !== 'N').slice(0, nN).forEach(p => p.h.nat[y] = 'N');
                home('nat', y, p => p.h.cap[y] === 'N' ? .5 : 0); }
            if(!rc) home('cap', y, p => p.h.nat[y] === 'C' ? -1 : p.h.nat[y] === 'N' ? .5 : 0);
            count('nat', y); count('cap', y);
            if(!rn || !rc) { years.push(y); isReal[y] = { nat: rn, cap: rc }; }
        }
        return { P: P.sort((a, b) => a.d.name.localeCompare(b.d.name)), years, isReal };
    }
    function fpSetYear(y) { vibrate(); fpSel = y; renderEquity(); }
    const FP_TXT = { N: 'notte', T: 'in turno', C: 'a casa' };
    function fpHtml() {
        const { P, years, isReal } = fpData();
        const warn = `<div class="fp-wip"><span class="material-icons-round">construction</span><div><b>Ci stiamo lavorando</b>In base ai turni degli anni passati si calcolerà chi dovrà fare Natale e Capodanno, sempre seguendo un fattore di equità. Per ora è solo una previsione: non sono turni e può cambiare.</div></div>`;
        if(!P.length) return warn + '<div class="nq-empty">Nessun dato.</div>';
        const y = years.includes(fpSel) ? fpSel : years[0], me = (prefMe() || {}).idx;
        const names = (k, v) => { const L = P.filter(p => p.h[k][y] === v); return L.length ? L.map(p => `<span class="fp-p ${p.d.idx === me ? 'me' : ''}">${esc(p.d.name)}</span>`).join('') : '<em>nessuno</em>'; };
        const card = (k, title, ic, eve, day) => `<section class="fp-card ${k}"><h4><span class="material-icons-round">${ic}</span>${title}${isReal[y][k] ? '<em>già nei turni</em>' : ''}</h4>
            <div class="fp-r"><small>A casa</small><div>${names(k, 'C')}</div></div>
            <div class="fp-r"><small>${eve}</small><div>${names(k, 'N')}</div></div>
            <div class="fp-r"><small>${day}</small><div>${names(k, 'T')}</div></div></section>`;
        const chip = (p, k, z) => { const v = p.h[k][z]; return v ? `<span class="fs-c ${k} ${v === 'N' ? 'star' : v === 'T' ? 'on' : 'off'}">${FP_TXT[v]}</span>` : '<span class="fs-c none">—</span>'; };
        const tot = (p, k, all) => { const ys = Object.keys(p.h[k]).map(Number).filter(z => p.h[k][z] && (all || p.real[k][z])); return ys.length ? `${ys.filter(z => p.h[k][z] !== 'C').length} su ${ys.length}` : '—'; };
        const two = (p, all) => `<span class="fs-c nat fp-t">${tot(p, 'nat', all)}</span><span class="fs-c cap fp-t">${tot(p, 'cap', all)}</span>`;
        return `<h3 class="fp-h">Prospetto assenze anni prossimi</h3>${warn}
            <div class="fp-ys">${years.map(z => `<button class="${z === y ? 'on' : ''}" onclick="fpSetYear(${z})">${z}</button>`).join('')}</div>
            <div class="fp-cards">${card('nat', 'Natale ' + y, 'park', 'Notte del 24', 'In turno il 25')}${card('cap', 'Capodanno ' + y + '/' + String(y + 1).slice(2), 'celebration', 'Notte del 31', 'In turno l’1')}</div>
            <h4 class="fp-h">Tutti gli anni</h4>
            <div class="fs-wrap"><table class="fs-t"><thead><tr><th>Nome</th><th title="Feste lavorate finora">Fatti</th>${years.map(z => `<th class="${z === y ? 'now' : ''}">${z}</th>`).join('')}<th title="Feste lavorate contando anche la previsione">Fatti nel ${years[years.length - 1]}</th></tr></thead><tbody>${P.map(p => `<tr class="${p.d.idx === me ? 'me' : ''}"><th>${esc(p.d.name)}</th><td>${two(p, false)}</td>${years.map(z => `<td class="${z === y ? 'now' : ''}">${chip(p, 'nat', z)}${chip(p, 'cap', z)}</td>`).join('')}<td>${two(p, true)}</td></tr>`).join('')}</tbody></table></div>
            <div class="nq-leg">Sopra, in verde, Natale; sotto, in rosso, Capodanno. «4 su 5» vuol dire lavorato 4 volte su 5 anni (malattia, gravidanza, lutto e aspettativa non contano).</div>
            <div class="nq-note"><span class="material-icons-round">balance</span><div><b>Come si calcola.</b> Le notti del 24 e del 31 vanno a chi non le fa da più tempo, mai alla stessa persona tutte e due nello stesso anno. Resta a casa chi finora è stato a casa meno degli altri, evitando se possibile due anni di fila e Natale e Capodanno insieme. Chi è a casa a Capodanno può comunque avere il turno di giorno del 31. Conta la squadra di oggi: se qualcuno arriva o va via, il prospetto si ricalcola.</div></div>`;
    }
    EQ_CATS.push({ k: 'prossimi', label: 'Prossimi anni', icon: 'date_range', desc: '' });
    const fpOldRender = window.renderEquity;
    window.renderEquity = function() {
        if(eqCat !== 'prossimi') return fpOldRender();
        document.querySelectorAll('#eq-modal .ab-period button').forEach(b => b.classList.toggle('active', b.dataset.p === eqPeriod));
        document.getElementById('eq-cats').innerHTML = EQ_CATS.map(c => `<button class="${c.k === eqCat ? 'on' : ''}" onclick="eqSetCat('${c.k}')"><span class="material-icons-round">${c.icon}</span>${c.label}</button>`).join('');
        document.getElementById('eq-pairs').innerHTML = ''; document.getElementById('eq-note').innerHTML = '';
        document.getElementById('eq-grid').innerHTML = `<div class="nq fs fp">${fpHtml()}</div>`;
    };
