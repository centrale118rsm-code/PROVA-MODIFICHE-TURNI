    // ═══ STORICO FERIE (06/12/2026, Mat) ══════════════════════════════════
    // Dal calendario Ferie desiderate (tasto "Storico"): le ferie fatte da ogni autista negli anni,
    // un anno alla volta, e il calcolo di "chi ha più diritto" quando nello stesso giorno più di
    // SF_MAX colleghi chiedono le ferie (massimo 2 in ferie insieme).
    // Fonte: anni passati dai file Excel "Autisti 2022…2026" (js/storico-ferie-dati.js, fogli
    // FERIE / CARTELLINO: codice "f" = C.O., "v" = ferie residue); l'anno aperto nei turni
    // (SHIFT_YEAR) si legge invece dal calendario dell'app, che dal 03/12/2026 è la fonte vera.
    //
    // Formula del diritto (per ogni periodo con più di 2 in ferie):
    //  1. finestra = gli stessi giorni del periodo, allargati di SF_PAD giorni prima e dopo;
    //  2. per ogni anno passato in cui la persona era in servizio in tutta la finestra si contano
    //     i suoi giorni di ferie (C.O. + residue) dentro la finestra;
    //  3. punteggio = media dei giorni per anno (chi era assente/non assunto in un anno non è penalizzato);
    //  4. più diritto = punteggio più basso; a parità, chi ne ha fatte meno nell'anno più vicino,
    //     poi chi ne ha fatte meno in totale nell'anno più vicino. I primi SF_MAX tengono le ferie.
    const SF_MAX = 2, SF_PAD = 0;   // 06/12/2026 (Mat): solo i giorni esatti (le date restano uguali negli anni, cambia solo il giorno della settimana)
    let sfYear = null, sfTab = 'tutti', sfYearsOff = new Set(), sfFocus = null, sfManual = { from: '', to: '', who: null };
    function sfYears() { const ys = Object.keys(typeof STORICO_FERIE !== 'undefined' ? STORICO_FERIE : {}).map(Number); archivedYears.concat([SHIFT_YEAR]).forEach(y => { if(!ys.includes(y)) ys.push(y); }); return ys.sort((a, b) => a - b); }
    function sfLive(y) { return y === SHIFT_YEAR && typeof finalData !== 'undefined' && finalData.length > 1; }
    function sfMK(m, d) { return String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }
    function sfNorm(n) { return String(n || '').toUpperCase().replace(/[^A-Z]+/g, ' ').trim(); }
    function sfDriver(n) { const u = sfNorm(n); return drivers.find(d => sfNorm(d.originalName) === u || sfNorm(d.name) === u) || drivers.find(d => sfNorm(d.originalName).split(' ')[0] === u.split(' ')[0]) || null; }
    function sfLabel(n) { const d = sfDriver(n); return d ? d.name : String(n).charAt(0) + String(n).slice(1).toLowerCase(); }
    // { NOME: { "MM-GG": 'F' | 'V' } } di un anno; NOME = cognome maiuscolo come nel file o originalName dell'app
    const sfCache = {};
    function sfYearData(y) {
        if(sfLive(y)) {
            const out = {}, span = {};
            const idx = buildDaysIndex();
            drivers.forEach(d => {
                const m = {}; let first = null, last = null;
                idx.forEach(x => {
                    const c = (finalData[x.rowIdx] || [])[d.idx] || {}, sub = String(c.subV || '').trim().toLowerCase(), v = String(c.v || '').trim();
                    const k = sfMK(x.monthIdx, x.day);
                    if(sub === 'f') m[k] = 'F'; else if(sub === 'v') m[k] = 'V';
                    if(sub || (v && v !== '-')) { if(!first) first = k; last = k; }
                });
                if(first) { out[d.originalName] = m; span[d.originalName] = [first, last]; }
            });
            return { days: out, span };
        }
        const RI = yearInfo[y] && yearInfo[y].closed && yearInfo[y].rias;   // anno chiuso nell'app: valgono i turni archiviati, non il vecchio Excel
        if(sfCache[y] && sfCache[y].ri === RI) return sfCache[y];
        const src = RI ? RI.ferie || {} : STORICO_FERIE[y] || {}, sp = RI ? RI.serv || {} : (typeof STORICO_SERVIZIO !== 'undefined' && STORICO_SERVIZIO[y]) || {}, out = {}, span = {};
        Object.keys(src).forEach(n => {
            const m = {};
            src[n].forEach(r => {
                const t = /v$/.test(r) ? 'V' : 'F', [a, b] = r.replace(/v$/, '').split('-'), b2 = b || a;
                const d = new Date(y, +a.slice(0, 2) - 1, +a.slice(2)), e = new Date(y, +b2.slice(0, 2) - 1, +b2.slice(2));
                for(; d <= e; d.setDate(d.getDate() + 1)) m[sfMK(d.getMonth(), d.getDate())] = t;
            });
            out[n] = m;
        });
        Object.keys(sp).forEach(n => span[n] = [sp[n][0].slice(0, 2) + '-' + sp[n][0].slice(2), sp[n][1].slice(0, 2) + '-' + sp[n][1].slice(2)]);
        return (sfCache[y] = { days: out, span, ri: RI });
    }
    // trova nei dati di un anno il nome che corrisponde a un autista dell'app
    function sfKeyFor(data, d) { const want = sfNorm(d.originalName), w1 = want.split(' ')[0]; return Object.keys(data.days).concat(Object.keys(data.span)).find(n => sfNorm(n) === want) || Object.keys(data.span).find(n => sfNorm(n).split(' ')[0] === w1) || Object.keys(data.days).find(n => sfNorm(n).split(' ')[0] === w1) || null; }
    // giorni "MM-GG" da a a b (stesso anno di riferimento, anche a cavallo di capodanno se b < a)
    function sfRangeKeys(a, b, pad) {
        const out = [], y = 2001, [am, ad] = a.split('-').map(Number), [bm, bd] = b.split('-').map(Number);
        let s = new Date(y, am - 1, ad - (pad || 0)), e = new Date(b < a ? y + 1 : y, bm - 1, bd + (pad || 0));
        if(b >= a) { if(s.getFullYear() < y) s = new Date(y, 0, 1); if(e.getFullYear() > y) e = new Date(y, 11, 31); }   // il margine non scavalca capodanno
        for(const d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) { const k = sfMK(d.getMonth(), d.getDate()); if(k !== '02-29' && !out.includes(k)) out.push(k); }
        return out;
    }
    // Calcolo del diritto: people = autisti dell'app, keys = giorni del periodo ("MM-GG"), refYear = anno delle ferie richieste
    function sfRank(people, keys, refYear) {
        const win = sfRangeKeys(keys[0], keys[keys.length - 1], SF_PAD), years = sfYears().filter(y => y < refYear);
        const rows = people.map(d => {
            const per = years.map(y => {
                const D = sfYearData(y), k = sfKeyFor(D, d), sp = k && D.span[k];
                const inServ = !!sp && win.every(x => x >= sp[0] && x <= sp[1]) && !(win[0] > win[win.length - 1]);
                const m = (k && D.days[k]) || {}, n = win.filter(x => m[x]).length;
                const tot = Object.keys(m).length;
                return { y, n: inServ || n ? n : null, tot };
            });
            const valid = per.filter(p => p.n !== null), sum = valid.reduce((a, p) => a + p.n, 0);
            const last = valid.length ? valid[valid.length - 1] : null;
            return { d, per, sum, nY: valid.length, avg: valid.length ? sum / valid.length : null, last: last ? last.n : 0, lastTot: last ? last.tot : 0 };
        });
        rows.sort((a, b) => (a.avg === null) - (b.avg === null) || (a.avg || 0) - (b.avg || 0) || a.last - b.last || a.lastTot - b.lastTot || a.d.name.localeCompare(b.d.name));
        rows.forEach((r, i) => { r.pos = i + 1; r.keeps = i < SF_MAX; r.tie = i > 0 && r.avg === rows[i - 1].avg && r.last === rows[i - 1].last && r.lastTot === rows[i - 1].lastTot; });
        // pari merito al confine: lo si dice
        if(rows.length > SF_MAX && rows[SF_MAX].tie) rows.forEach(r => r.boundaryTie = r.avg === rows[SF_MAX].avg && r.last === rows[SF_MAX].last && r.lastTot === rows[SF_MAX].lastTot);
        return { rows, win, years };
    }
    // Periodi delle ferie desiderate (anno desYear) con più di SF_MAX persone in ferie lo stesso giorno
    function sfInFerie(t) { return t === 'F' || t === 'S' || t === 'R' || t === 'V' || t === 'VR'; }
    function sfConflicts() {
        if(typeof desYear === 'undefined' || !desYear) return [];
        const y = desYear, cols = drivers.filter(d => !d.hidden), R = new Map(cols.map(d => [d, desResolveShow(d, y)]));
        const out = []; let cur = null;
        desYearDays(y).forEach(({ key }) => {
            const who = cols.filter(d => { const r = R.get(d)[key]; return r && sfInFerie(r.t); });
            if(who.length > SF_MAX) {
                if(cur) { cur.to = key; cur.keys.push(key); who.forEach(d => cur.who.add(d)); cur.max = Math.max(cur.max, who.length); }
                else cur = { from: key, to: key, keys: [key], who: new Set(who), max: who.length };
            } else if(cur) { out.push(cur); cur = null; }
        });
        if(cur) out.push(cur);
        return out;
    }
    function sfFmt(key, y, long) { const [m, d] = key.split('-').map(Number); return new Date(y || 2001, m - 1, d).toLocaleDateString('it-IT', long ? { weekday: 'short', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' }); }
    function sfBadge() {
        const b = document.getElementById('des-sf-badge'); if(!b) return;
        const n = 0;   // 07/12/2026: niente numero, "Chi ha diritto" tolto
        b.textContent = n || ''; b.style.display = n ? '' : 'none';
    }

    // 06/12/2026 (Mat): per ora si apre solo con la password; a chi tocca il tasto si spiega a cosa
    // serve e che sarà presto disponibile. Nel codice c'è solo l'impronta della password.
    const SF_PW_HASH = '6a7fc8198a7de9a70d9037652fac1880a2b97986b5ebecff217eb81bd663a03e', SF_PW_KEY = 'autisti_sf_ok';
    function sfUnlocked() { return true; } // storico libero a tutti (06/12, Mat)
    function sfGate(tab, focus, after) {
        vibrate();
        let m = document.getElementById('sf-gate');
        if(!m) { m = document.createElement('div'); m.id = 'sf-gate'; m.onclick = e => { if(e.target === m) sfGateClose(); }; document.body.appendChild(m); }
        m.innerHTML = `<div class="sf-gate-box"><div class="sf-gate-ic"><span class="material-icons-round">manage_history</span></div><h3>Storico ferie</h3>
            <p>Qui si vedrà il calendario delle ferie fatte da ogni autista negli anni, dal 2022 a oggi, un anno alla volta.</p>
            <p>Servirà quando nello stesso periodo chiedono le ferie più di 2 colleghi (massimo 2 in ferie insieme): l'app calcolerà chi ha più diritto, cioè chi negli anni è andato meno in ferie in quel periodo.</p>
            <p class="sf-gate-soon"><span class="material-icons-round">schedule</span>Sarà presto disponibile.</p>
            <input type="password" inputmode="numeric" id="sf-gate-pw" placeholder="Password" autocomplete="off" onkeydown="if(event.key==='Enter')sfGateTry()">
            <div class="sf-gate-err" id="sf-gate-err"></div>
            <div class="sf-gate-btns"><button onclick="sfGateClose()">Chiudi</button><button class="pri" onclick="sfGateTry()">Apri</button></div></div>`;
        m._args = [tab, focus]; m._after = after || null; m.classList.add('open');
    }
    function sfGateClose() { const m = document.getElementById('sf-gate'); if(m) m.classList.remove('open'); }
    async function sfGateTry() {
        const m = document.getElementById('sf-gate'), pw = (document.getElementById('sf-gate-pw') || {}).value || '';
        let h = ''; try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('sf118|' + pw.trim())); h = [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch(e) {}
        if(h !== SF_PW_HASH) { document.getElementById('sf-gate-err').textContent = pw ? 'Password sbagliata' : 'Scrivi la password'; return; }
        try { localStorage.setItem(SF_PW_KEY, h); } catch(e) {}
        sfGateClose(); if(m._after) m._after(); else openStoricoFerie(...(m._args || []));
    }
    function openStoricoFerie(tab, focus) {
        if(tab === 'diritto') { tab = 'tutti'; focus = null; }   // 07/12/2026: "Chi ha diritto" tolto
        if(!sfUnlocked()) { sfGate(tab, focus); return; }
        vibrate();
        archivedYears.filter(y => !yearInfo[y]).forEach(y => loadYearInfo(y).then(I => { if(I && document.getElementById('sf-view').classList.contains('open')) sfRender(); }));
        const ys = sfYears();
        if(!sfYear || !ys.includes(sfYear)) sfYear = ys.filter(y => y < (desYear || SHIFT_YEAR + 1)).pop() || ys[ys.length - 1];
        sfTab = tab || sfTab || 'tutti'; sfFocus = focus || null;
        document.getElementById('sf-view').classList.add('open'); document.body.classList.add('sf-open');
        sfRender();
        if(typeof setCurrentView === 'function') setCurrentView('Storico ferie');
    }
    function closeStoricoFerie() { document.getElementById('sf-view').classList.remove('open'); document.body.classList.remove('sf-open'); sfFocus = null; }
    function sfSetYear(y) { vibrate(); sfYear = y; sfTab = 'anno'; sfRender(); }
    function sfSetTab(t) { vibrate(); sfTab = t; sfFocus = null; sfRender(); }
    function sfRender() {
        const ys = sfYears(), conf = sfConflicts();
        document.getElementById('sf-chips').innerHTML = `<button class="sf-all${sfTab === 'tutti' ? ' on' : ''}" onclick="sfSetTab('tutti')"><span class="material-icons-round">layers</span>Tutti gli anni</button>` + ys.map(y => `<button class="${sfTab === 'anno' && y === sfYear ? 'on' : ''}" onclick="sfSetYear(${y})">${y}${sfLive(y) ? '<small>app</small>' : ''}</button>`).join('');   // 07/12/2026 (Mat): tolto "Chi ha diritto", basta la classifica trascinando sulle date
        const body = document.getElementById('sf-body');
        // 06/12/2026 (Mat): cambiando anno resta in vista lo stesso giorno, non si torna a gennaio
        let keep = null, keepOff = 0;
        if(sfTab !== 'diritto' && body.classList.contains('sf-cal')) {
            const th = body.querySelector('.sf-tab thead, .sf-alltab2 thead'), top = body.scrollTop + (th ? th.offsetHeight : 0) + 30;
            const r = [...body.querySelectorAll('tr[data-k]')].find(x => x.offsetTop >= top);
            if(r) { keep = r.dataset.k; keepOff = r.offsetTop - body.scrollTop; }
        }
        body.classList.toggle('sf-cal', sfTab !== 'diritto');
        body.innerHTML = sfTab === 'diritto' ? sfDirittoHtml(conf) : sfTab === 'tutti' ? sfAllHtml() : sfYearHtml(sfYear);
        body.scrollTop = 0;
        if(keep) { const r = body.querySelector(`tr[data-k="${keep}"]`) || body.querySelector(`tr[data-k="${keep === '02-29' ? '02-28' : keep}"]`); if(r) { body.scrollTop = Math.max(0, r.offsetTop - keepOff); return; } }
        if(sfTab === 'anno' || sfTab === 'tutti') requestAnimationFrame(() => { const t = document.getElementById('sf-today'); if(t) body.scrollTop = Math.max(0, t.offsetTop - 130); });
        if(sfTab === 'diritto' && sfFocus) requestAnimationFrame(() => { const t = document.getElementById('sf-c-' + sfFocus); if(t) { body.scrollTop = Math.max(0, t.offsetTop - 10); t.classList.add('sf-flash'); } });
    }
    // ── tutti gli anni insieme (06/12/2026, Mat): ogni casella è divisa in strisce, una per anno, colorata
    // se quel giorno l'autista era in ferie in quell'anno. Toccando una casella si leggono gli anni.
    // La legenda degli anni accende/spegne un anno. A destra: media di colleghi in ferie quel giorno.
    const SF_YCOL = ['#0ea5e9', '#22c55e', '#a855f7', '#f59e0b', '#e11d48', '#14b8a6', '#6366f1'];
    function sfYColor(y) { const ys = sfYears(); return SF_YCOL[Math.max(0, ys.indexOf(y)) % SF_YCOL.length]; }
    function sfToggleYear(y) { vibrate(); if(sfYearsOff.has(y)) sfYearsOff.delete(y); else if(sfYears().length - sfYearsOff.size > 1) sfYearsOff.add(y); const b = document.getElementById('sf-body'), top = b.scrollTop; sfRender(); b.scrollTop = top; }
    function sfAllCols() {
        const ys = sfYears().filter(y => !sfYearsOff.has(y)), Ds = ys.map(y => ({ y, D: sfYearData(y) }));
        return { ys, cols: drivers.filter(d => !d.hidden).map(d => ({ d, per: Ds.map(({ y, D }) => { const k = sfKeyFor(D, d); return { y, m: (k && D.days[k]) || {}, sp: k && D.span[k] }; }) })).filter(c => c.per.some(p => p.sp || Object.keys(p.m).length)) };
    }
    function sfAllHtml() {
        const all = sfYears(), { ys, cols } = sfAllCols(), RY = 2001, today = new Date(), MN = Object.keys(MONTH_MAP);
        let h = `<div class="sf-ylg">${all.map(y => `<button class="${sfYearsOff.has(y) ? 'off' : ''}" onclick="sfToggleYear(${y})"><i style="background:${sfYColor(y)}"></i>${y}</button>`).join('')}<span>tocca un anno per toglierlo o rimetterlo</span></div>`;
        h += `<div class="sf-info"><span>Ogni autista ha una colonna per anno: barra colorata = in ferie, tratteggio = non ancora in servizio. Le settimane (riga a ogni lunedì) e i giorni sono quelli del ${(typeof desYear !== 'undefined' && desYear) || SHIFT_YEAR}. Tocca una barra per i dettagli.</span></div>`;
        h += `<div class="sf-tots">${cols.map(c => { const v = c.per.filter(p => p.sp || Object.keys(p.m).length); const tot = v.reduce((a, p) => a + Object.keys(p.m).length, 0); return `<span><b>${esc(c.d.name)}</b>${v.length ? Math.round(tot / v.length) : 0} gg/anno</span>`; }).join('')}</div>`;
        // 06/12/2026 (Mat, disegno): ogni autista è una colonna larga divisa in sotto-colonne fisse, una per
        // anno (con l'anno scritto in testa); fra un autista e l'altro una riga scura. I giorni di ferie di
        // fila formano una barra continua; dove la persona non era in servizio la sotto-colonna è tratteggiata.
        const prevK = k => { const x = new Date(RY, +k.slice(0, 2) - 1, +k.slice(3) - 1); return x.getFullYear() === RY ? sfMK(x.getMonth(), x.getDate()) : null; };
        const nextK = k => { const x = new Date(RY, +k.slice(0, 2) - 1, +k.slice(3) + 1); return x.getFullYear() === RY ? sfMK(x.getMonth(), x.getDate()) : null; };
        const inServ = (p, k) => !!p.sp && k >= p.sp[0] && k <= p.sp[1];
        h += `<div class="sf-allwrap"><table class="sf-alltab2" style="--ny:${ys.length}"><thead><tr class="r1"><th class="h-date" rowspan="2">Data</th>${cols.map(c => `<th class="op">${esc(c.d.name)}</th>`).join('')}<th class="h-ass" rowspan="2" title="Media di colleghi in ferie quel giorno negli anni scelti">Media</th></tr>`
            + `<tr class="r2">${cols.map(c => `<th class="op"><div class="sf-yh">${c.per.map(p => `<span style="color:${sfYColor(p.y)}">${String(p.y).slice(2)}</span>`).join('')}</div></th>`).join('')}</tr></thead><tbody>`;
        let lastM = -1;
        for(const d = new Date(RY, 0, 1); d.getFullYear() === RY; d.setDate(d.getDate() + 1)) {
            const m = d.getMonth(), dn = d.getDate(), k = sfMK(m, dn), pk = prevK(k), nk = nextK(k);
            if(m !== lastM) { lastM = m; h += `<tr class="sf-m"><td colspan="${cols.length + 2}"><span>${MN[m]}</span></td></tr>`; }
            let n = 0;
            const tds = cols.map((c, ci) => {
                const st = c.per.map(p => {
                    const t = p.m[k]; if(t) n++;
                    if(!t) return `<i${inServ(p, k) ? '' : ' class="ns"'}></i>`;
                    const cls = [t === 'V' ? 'v' : '', !(pk && p.m[pk]) ? 's' : '', !(nk && p.m[nk]) ? 'e' : ''].filter(Boolean).join(' ');
                    return `<i class="on ${cls}" style="background:${sfYColor(p.y)}"></i>`;
                }).join('');
                const any = c.per.some(p => p.m[k]);
                return `<td class="op${any ? ' on' : ''}"${any ? ` onclick="sfAllTap(${ci},'${k}',this)"` : ''}><div class="sf-yb">${st}</div></td>`;
            }).join('');
            const avg = ys.length ? n / ys.length : 0, isT = m === today.getMonth() && dn === today.getDate();
            const wy = (typeof desYear !== 'undefined' && desYear) || SHIFT_YEAR, wd = new Date(wy, m, dn).getDay();   // settimane dell'anno delle desiderate
            h += `<tr data-k="${k}" class="${[isT ? 'today' : '', wd === 1 && dn !== 1 ? 'wk' : '', sfWeekIdx(wy, m, dn) % 2 ? 'w2' : '', wd === 0 || wd === 6 ? 'we' : ''].filter(Boolean).join(' ')}"${isT ? ' id="sf-today"' : ''}><td class="d">${dn}<small>${['do', 'lu', 'ma', 'me', 'gi', 've', 'sa'][wd]}</small></td>${tds}<td class="a${avg > SF_MAX ? ' a3' : avg >= 1.5 ? ' a2' : avg ? ' a1' : ''}">${avg ? (Math.round(avg * 10) / 10).toString().replace('.', ',') : ''}</td></tr>`;
        }
        h += '</tbody></table></div>';
        // 29 febbraio: solo negli anni bisestili, non c'è una riga a sé
        return h;
    }
    // numero della settimana (da lunedì) nell'anno wy: le settimane si alternano con una fascia chiara
    function sfWeekIdx(wy, m, dn) { const d = new Date(wy, m, dn), j = new Date(wy, 0, 1), off = (j.getDay() + 6) % 7; return Math.floor((Math.round((d - j) / 86400000) + off) / 7); }
    function sfAllTap(ci, k, td) {
        vibrate();
        const { cols } = sfAllCols(), c = cols[ci]; if(!c) return;
        const on = c.per.filter(p => p.m[k]).map(p => `<li><i style="background:${sfYColor(p.y)}"></i><b>${p.y}</b>${p.m[k] === 'V' ? ' ferie residue' : ' C.O.'}${sfPeriodOf(p.m, k, p.y)}</li>`).join('');
        const off = c.per.filter(p => !p.m[k]).map(p => p.sp && k >= p.sp[0] && k <= p.sp[1] ? `${p.y}` : `${p.y} (non in servizio)`).join(', ');
        let pop = document.getElementById('sf-pop');
        if(!pop) { pop = document.createElement('div'); pop.id = 'sf-pop'; pop.onclick = () => pop.classList.remove('open'); document.body.appendChild(pop); }
        pop.innerHTML = `<div class="sf-pop-box"><b>${esc(c.d.name)} · ${sfFmt(k, 2001, false)}</b><ul>${on}</ul>${off ? `<small>Al lavoro: ${off}</small>` : ''}</div>`;
        pop.classList.add('open');
    }
    // periodo di ferie di fila che contiene il giorno k in quell'anno ("dal 9 al 20 ago")
    function sfPeriodOf(m, k, y) {
        const d = new Date(y, +k.slice(0, 2) - 1, +k.slice(3)), a = new Date(d), b = new Date(d), key = x => sfMK(x.getMonth(), x.getDate());
        while(true) { const t = new Date(a); t.setDate(t.getDate() - 1); if(t.getFullYear() !== y || !m[key(t)]) break; a.setTime(t); }
        while(true) { const t = new Date(b); t.setDate(t.getDate() + 1); if(t.getFullYear() !== y || !m[key(t)]) break; b.setTime(t); }
        if(+a === +b) return '';
        const f = x => x.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
        return ` <span>dal ${f(a)} al ${f(b)}</span>`;
    }
    // ── un anno: tutte le colonne in una schermata, come la vista "Tutti" delle desiderate ──
    function sfYearHtml(y) {
        const D = sfYearData(y), all = Object.keys(D.span).length ? Object.keys(D.span) : Object.keys(D.days);
        const names = all.filter(n => { const d = sfDriver(n); return d && !d.hidden; });   // 06/12 (Mat): solo i colleghi di oggi, niente ex
        const cols = names.map(n => ({ n, lbl: sfLabel(n), m: D.days[n] || {}, cur: !!sfDriver(n) && !sfDriver(n).hidden }));
        const tot = c => Object.keys(c.m).length, H = holidaysFor(y), today = new Date(), MN = Object.keys(MONTH_MAP);
        let h = `<div class="sf-info"><span><i style="background:var(--bg-cong)"></i>C.O. (ferie dell'anno)</span><span><i style="background:var(--bg-ferie)"></i>Ferie residue dell'anno prima</span><span class="sf-src">${sfLive(y) ? 'Dal calendario dell’app' : 'Dal file Excel Autisti ' + y}</span></div>`;
        h += `<div class="sf-tots">${cols.map(c => `<span><b>${esc(c.lbl)}</b>${tot(c)} gg</span>`).join('')}</div>`;
        h += `<table class="sf-tab"><colgroup><col class="c-date">${cols.map(() => '<col>').join('')}<col class="c-ass"></colgroup><thead><tr><th class="h-date">Data</th>${cols.map(c => `<th title="${esc(c.lbl)}"><span class="vn">${esc(c.lbl)}</span></th>`).join('')}<th class="h-ass" title="Quanti in ferie quel giorno">Fer.</th></tr></thead><tbody>`;
        let lastM = -1;
        for(const d = new Date(y, 0, 1); d.getFullYear() === y; d.setDate(d.getDate() + 1)) {
            const m = d.getMonth(), dn = d.getDate(), wd = d.getDay(), k = sfMK(m, dn);
            if(m !== lastM) { lastM = m; h += `<tr class="sf-m"><td colspan="${cols.length + 2}">${MN[m]} ${y}</td></tr>`; }
            const we = wd === 0 || wd === 6 || H[m + '-' + dn], isT = y === today.getFullYear() && m === today.getMonth() && dn === today.getDate();
            let n = 0; const tds = cols.map(c => { const t = c.m[k]; if(t) n++; return `<td class="c${t ? ' ' + t : ''}"></td>`; }).join('');
            h += `<tr data-k="${k}" class="${[we ? 'we' : '', isT ? 'today' : ''].filter(Boolean).join(' ')}"${isT ? ' id="sf-today"' : ''}><td class="d">${dn}<small>${RT_WEEKDAY_FMT.format(d).slice(0, 2).toUpperCase()}</small></td>${tds}<td class="a${n > SF_MAX ? ' a3' : n === SF_MAX ? ' a2' : n ? ' a1' : ''}">${n || ''}</td></tr>`;
        }
        return h + '</tbody></table>';
    }
    // ── chi ha diritto ──
    // opt.list: classifica di tutti (senza "tiene/sposta"); opt.asked: Set degli autisti che hanno chiesto ferie in quei giorni
    function sfRankHtml(people, keys, refYear, opt) {
        opt = opt || {};
        const R = sfRank(people, keys, refYear);
        const yrs = R.years;
        let h = `<div class="sf-rk-win">Confronto sui giorni <b>${sfFmt(R.win[0])} – ${sfFmt(R.win[R.win.length - 1])}</b>${SF_PAD ? ` (il periodo ± ${SF_PAD} giorni)` : ''} negli anni ${yrs[0]}–${yrs[yrs.length - 1]}</div>`;
        h += `<div class="sf-rk-wrap"><table class="sf-rk"><thead><tr><th>#</th><th>Autista</th>${yrs.map(y => `<th>${String(y).slice(2)}</th>`).join('')}<th title="Media dei giorni di ferie in questo periodo, negli anni in servizio">Media</th></tr></thead><tbody>`;
        R.rows.forEach(r => {
            const lbl = opt.list ? (opt.asked && opt.asked.has(r.d) ? '<i class="sf-ask">ha chiesto ferie</i>' : '') : (r.keeps ? (r.boundaryTie ? 'pari merito: decidete voi' : 'ha più diritto') : r.boundaryTie ? 'pari merito: decidete voi' : 'dovrebbe spostare');
            h += `<tr class="${opt.list ? 'ls' + (r.pos <= 3 ? ' top' : '') : r.keeps ? 'ok' : 'no'}"><td>${r.pos}</td><td><b>${esc(r.d.name)}</b><small>${lbl}</small></td>`
                + r.per.map(p => `<td class="${p.n === null ? 'na' : p.n ? 'some' : ''}" title="${p.n === null ? 'non in servizio in quel periodo' : p.n + ' giorni di ferie in questo periodo nel ' + p.y}">${p.n === null ? '–' : p.n}</td>`).join('')
                + `<td class="avg">${r.avg === null ? '–' : (Math.round(r.avg * 10) / 10).toString().replace('.', ',')}</td></tr>`;
        });
        return h + '</tbody></table></div>';
    }
    function sfDirittoHtml(conf) {
        const y = desYear || SHIFT_YEAR + 1;
        let h = `<div class="sf-expl"><b>Regola:</b> al massimo ${SF_MAX} in ferie insieme. Se in un periodo sono di più, ha più diritto chi negli anni passati è andato <b>meno</b> in ferie negli stessi giorni: per ogni anno si contano i giorni di ferie (C.O. e residue) negli stessi giorni del periodo, poi si fa la media sugli anni in cui la persona era in servizio. Media più bassa = più diritto. A parità conta chi ne ha fatte meno l'anno più recente.</div>`;
        h += `<h3 class="sf-h">Ferie desiderate ${y}: periodi con più di ${SF_MAX} in ferie</h3>`;
        if(!conf.length) h += `<p class="sf-none"><span class="material-icons-round">check_circle</span>Nessun periodo con più di ${SF_MAX} in ferie nelle desiderate del ${y}.</p>`;
        conf.forEach(c => {
            const people = [...c.who];
            h += `<div class="sf-conf" id="sf-c-${c.from}"><div class="sf-conf-h"><span class="material-icons-round">groups</span><b>${c.from === c.to ? sfFmt(c.from, y, true) : sfFmt(c.from, y, true) + ' → ' + sfFmt(c.to, y, true)}</b><span class="sf-n">${c.max} in ferie</span></div>${sfRankHtml(people, c.keys, y)}</div>`;
        });
        // calcolo a mano su un periodo qualsiasi
        const act = drivers.filter(d => !d.hidden);
        if(!sfManual.who) sfManual.who = new Set();
        h += `<h3 class="sf-h">Prova su un periodo a scelta</h3><div class="sf-man">
            <label>Dal <input type="date" id="sf-from" value="${sfManual.from}" onchange="sfManual.from=this.value"></label>
            <label>Al <input type="date" id="sf-to" value="${sfManual.to}" onchange="sfManual.to=this.value"></label>
            <div class="sf-who">${act.map(d => `<label><input type="checkbox" ${sfManual.who.has(d.originalName) ? 'checked' : ''} onchange="sfManWho('${esc(d.originalName).replace(/'/g, '&#39;')}',this.checked)">${esc(d.name)}</label>`).join('')}</div>
            <button class="des-b2" onclick="sfManCalc()"><span class="material-icons-round">balance</span>Calcola</button>
            <div id="sf-man-out"></div></div>`;
        return h;
    }
    function sfManWho(n, on) { if(on) sfManual.who.add(n); else sfManual.who.delete(n); }
    function sfManCalc() {
        const f = sfManual.from, t = sfManual.to || sfManual.from, out = document.getElementById('sf-man-out');
        const people = drivers.filter(d => sfManual.who.has(d.originalName));
        if(!f || people.length < 2) { out.innerHTML = '<p class="sf-none">Scegli le date e almeno 2 autisti.</p>'; return; }
        if(t < f) { out.innerHTML = '<p class="sf-none">La data di fine è prima di quella di inizio.</p>'; return; }
        const y = +f.slice(0, 4), keys = sfRangeKeys(f.slice(5), t.slice(5), 0);
        out.innerHTML = sfRankHtml(people, keys, y);
    }
    // nella vista "Tutti" delle desiderate: toccando il numero degli assenti di un giorno con più di 2 in ferie
    function sfAssTap(key) {
        const c = sfConflicts().find(x => x.keys.includes(key));
        if(c) sfRankPop(c.keys[0], c.keys[c.keys.length - 1]);   // 07/12/2026 (Mat): la classifica di quei giorni
    }

    // ── Classifica trascinando sulle date (06/12/2026, Mat) ───────────────────────
    // Nel calendario Ferie desiderate (viste Tutti e Colonne) si preme sulla colonna DATA e si
    // trascina: i giorni scelti si colorano e, lasciando, si apre la classifica di tutti gli autisti
    // per quei giorni (stessa formula di "Chi ha diritto"). Come lo storico, serve la password.
    let sfSel = null;
    function sfDateKeyAt(x, y) {
        const el = document.elementFromPoint(x, y), td = el && el.closest('#des-all td.d, #des-table td.td-date'), tr = td && td.closest('tr[data-key]');
        return tr ? tr.dataset.key : null;
    }
    function sfSelPaint() {
        const a = sfSel && (sfSel.a < sfSel.b ? sfSel.a : sfSel.b), b = sfSel && (sfSel.a < sfSel.b ? sfSel.b : sfSel.a);
        document.querySelectorAll('#des-all tr[data-key], #des-body tr[data-key]').forEach(tr => tr.classList.toggle('sf-sel', !!sfSel && tr.dataset.key >= a && tr.dataset.key <= b));
    }
    function sfSelEnd() {
        if(!sfSel) return;
        const a = sfSel.a < sfSel.b ? sfSel.a : sfSel.b, b = sfSel.a < sfSel.b ? sfSel.b : sfSel.a;
        sfSel = null;
        const go = () => { sfRankPop(a, b); };
        if(sfUnlocked()) go(); else { sfSelPaint(); sfGate(null, null, go); }
    }
    function sfRankPop(a, b) {
        vibrate();
        const y = desYear || SHIFT_YEAR + 1, keys = sfRangeKeys(a, b, 0), act = drivers.filter(d => !d.hidden);
        const asked = new Set(act.filter(d => { const r = desResolveShow(d, y); return keys.some(k => r[k] && sfInFerie(r[k].t)); }));
        let pop = document.getElementById('sf-rkpop');
        if(!pop) { pop = document.createElement('div'); pop.id = 'sf-rkpop'; pop.onclick = e => { if(e.target === pop) sfRankPopClose(); }; document.body.appendChild(pop); }
        pop.innerHTML = `<div class="sf-rkpop-box"><div class="sf-rkpop-h"><span class="material-icons-round">leaderboard</span><b>Chi ha più diritto</b><button onclick="sfRankPopClose()" title="Chiudi"><span class="material-icons-round">close</span></button></div>
            <div class="sf-rkpop-sub">${a === b ? sfFmt(a, y, true) : 'dal ' + sfFmt(a, y, true) + ' al ' + sfFmt(b, y, true)} ${y} · ${asked.size ? `<b>${asked.size}</b> ${asked.size === 1 ? 'ha' : 'hanno'} chiesto ferie in questi giorni` : 'nessuno ha chiesto ferie in questi giorni'}</div>
            ${sfRankHtml(act, keys, y, { list: true, asked })}
            <p class="sf-rkpop-note">1° = chi negli anni è andato meno in ferie in questi giorni, quindi ha più diritto. Media dei giorni di ferie per anno in servizio; "–" = non in servizio.</p></div>`;
        pop.classList.add('open');
    }
    function sfRankPopClose() { const p = document.getElementById('sf-rkpop'); if(p) p.classList.remove('open'); sfSel = null; sfSelPaint(); }
    (function sfSelSetup() {
        document.addEventListener('pointerdown', e => {
            if(e.button > 0 || !e.target.closest || !e.target.closest('#des-all td.d, #des-table td.td-date')) return;
            const k = sfDateKeyAt(e.clientX, e.clientY); if(!k) return;
            e.preventDefault(); sfSel = { a: k, b: k, id: e.pointerId }; sfSelPaint();
        });
        document.addEventListener('pointermove', e => {
            if(!sfSel || e.pointerId !== sfSel.id) return;
            const k = sfDateKeyAt(e.clientX, e.clientY); if(k && k !== sfSel.b) { sfSel.b = k; sfSelPaint(); }
            // vicino ai bordi la tabella scorre da sola
            const sc = document.getElementById('des-scroll'); if(sc) { const r = sc.getBoundingClientRect(); if(e.clientY > r.bottom - 40) sc.scrollTop += 14; else if(e.clientY < r.top + 130) sc.scrollTop -= 14; }
        });
        document.addEventListener('pointerup', e => { if(sfSel && e.pointerId === sfSel.id) sfSelEnd(); });
        document.addEventListener('pointercancel', e => { if(sfSel && e.pointerId === sfSel.id) { sfSel = null; sfSelPaint(); } });
    })();
