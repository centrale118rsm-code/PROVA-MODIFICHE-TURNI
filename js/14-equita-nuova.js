    // ═══ EQUITÀ DELL'ANNO (versione 3, semplificata) ═════════════════════
    // "Classifiche": una voce alla volta (scelta con i bottoni in alto), la media in grande,
    // chi ne ha di più e di meno, e una barra per persona con la linea tratteggiata della media.
    // Le schede "Chi lavora con chi" e "Diurnisti e turnisti" restano come prima.
    const NQ = [
        { k: 'notti', l: 'Notti', s: 'Notti', ic: 'dark_mode', col: '#4f46e5', doers: true },
        // 15/12/2026 (Mat): sabati e domeniche divisi (prima una sola voce "Weekend")
        { k: 'sab', l: 'Sabati', s: 'Sab', sub: 'sabati lavorati', ic: 'weekend', col: '#0891b2' },
        { k: 'dom', l: 'Domeniche', s: 'Dom', sub: 'domeniche lavorate', ic: 'wb_sunny', col: '#0d9488' },
        { k: 'fest', l: 'Festivi', s: 'Fest', ic: 'celebration', col: '#db2777' },
        { k: 'repT', l: 'Reperibilità', s: 'Rep', sub: 'turni da titolare', ic: 'phone_in_talk', col: '#16a34a' },
        { k: 'repF', l: 'Rep. festive', s: 'Rep F', sub: 'domeniche e festivi', ic: 'event', col: '#ea580c' },
        { k: 'repC', l: 'Rep. coperte', s: 'Cop', sub: 'ore fatte per i colleghi', ic: 'handshake', col: '#9333ea', fmt: m => Math.round(m / 60), doers: true },
        // 13/12/2026 (Mat): tolta la voce del saldo ore (credito/debito da gennaio): confondeva
    ];
    let nqMetric = 'notti';
    const nqTxt = (c, v) => c.fmt ? c.fmt(v) : (Math.round(v * 10) / 10).toString().replace('.', ',');
    const nqAvg = (c, rows) => { const set = c.doers ? rows.filter(r => r[c.k] > 0) : rows; return set.length ? set.reduce((a, r) => a + r[c.k], 0) / set.length : 0; };
    // livello rispetto alla media: 'hi' oltre +20%, 'lo' oltre −20%
    const nqLvl = (c, v, a) => { if(c.signed) return Math.abs(v) < 30 ? '' : (v < 0 ? 'neg' : 'pos'); if(c.doers && !v) return ''; if(!(a > 0)) return ''; const q = v / a; return q >= 1.2 ? 'hi' : (q <= 0.8 ? 'lo' : ''); };
    // 09/12/2026 (Mat): toccando una persona nei Festivi si apre l'elenco dei giorni festivi fatti
    let nqFestOpen = null;
    function nqFestToggle(idx) { vibrate(); nqFestOpen = nqFestOpen === idx ? null : idx; renderEquity(); }
    // 13/12/2026 (Mat): nell'elenco anche i festivi NON lavorati, con il perché
    function nqFestListHtml(r) {
        const L = r.festList || [], n = L.filter(x => !x.why).length;
        if(!L.length) return `<div class="nq-fl"><div class="nq-fl-e">Nessun festivo nel periodo.</div></div>`;
        const row = x => { const W = x.why ? FEST_WHY[x.why] : null;
            return `<div class="nq-fl-r ${W ? 'no' : ''}"${W ? ` style="--wc:${W.col}"` : ''}><span class="nq-fl-d">${esc(x.date.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }))}<small>${esc(x.name || '')}</small></span><span class="nq-fl-w">${W ? `<span class="nq-why-t"><span class="material-icons-round">${W.ic}</span>${esc(W.l)}</span>${x.what ? ' · ' + esc(x.what.toLowerCase()) : ''}` : esc(x.what)}</span><b>${W ? '—' : fmtHM(x.min) + ' h'}</b></div>`; };
        return `<div class="nq-fl">${L.map(row).join('')}<div class="nq-fl-t">${n} ${n === 1 ? 'festivo lavorato' : 'festivi lavorati'} · ${fmtHM(r.festH || 0)} h</div></div>`;
    }
    // sotto il nome: perché non ha lavorato gli altri festivi (solo le voci che ci sono)
    // 13/12/2026 (Mat): anche notti e weekend (k = 'fest', 'we', 'notti')
    function nqWhyHtml(r, k) {
        k = k || 'fest';
        const WE = k === 'we' || k === 'sab' || k === 'dom';
        const F = (WE ? r[k + 'No'] : k === 'notti' ? r.nottiNo : r.festNo) || {}, ks = Object.keys(FEST_WHY).filter(x => F[x] > 0);
        const none = k === 'sab' ? 'nessun sabato saltato' : k === 'dom' ? 'nessuna domenica saltata' : k === 'we' ? 'nessun weekend saltato' : k === 'notti' ? 'nessuna notte saltata per assenze' : 'nessun festivo saltato';
        let em = '';
        if(k === 'notti') em = r.turnDays ? `<em title="Giorni con un turno da turnista (mattina, pomeriggio, notte, smonto, riposo)">${r.turnDays} giorni da turnista</em>` : '<em>mai turnista nel periodo</em>';
        else { const n = WE ? r[k] : r.fest, av = n + (F.riposo || 0) + (F.casa || 0);
            if(av) em = `<em title="Giorni in cui non era a casa per scelta né in malattia">lavorati ${n} su ${av} disponibili</em>`; }
        return `<div class="nq-why">${ks.length ? ks.map(x => `<span style="--wc:${FEST_WHY[x].col}" title="${esc(FEST_WHY[x].d)}"><span class="material-icons-round">${FEST_WHY[x].ic}</span>${F[x]} ${esc(FEST_WHY[x].s)}</span>`).join('') : `<span class="nq-why-0">${none}</span>`}${em}</div>`;
    }
    function nqSetMetric(k) { vibrate(); nqMetric = k; nqFestOpen = null; renderEquity(); }

    EQ_CATS.splice(0, 3, { k: 'tutto', label: 'Equità', icon: 'balance', desc: '' });
    const nqOldRender = window.renderEquity;
    window.renderEquity = function() {
        if(eqCat !== 'tutto') return nqOldRender();
        document.querySelectorAll('#eq-modal .ab-period button').forEach(b => b.classList.toggle('active', b.dataset.p === eqPeriod));
        document.getElementById('eq-cats').innerHTML = EQ_CATS.map(c => `<button class="${c.k === eqCat ? 'on' : ''}" onclick="eqSetCat('${c.k}')"><span class="material-icons-round">${c.icon}</span>${c.label}</button>`).join('');
        document.getElementById('eq-pairs').innerHTML = '';
        const { rows, days } = computeEquity();
        const avg = {}; NQ.forEach(c => avg[c.k] = nqAvg(c, rows));
        const html = !rows.length ? '<div class="nq-empty">Nessun dato nel periodo.</div>' : nqClassifica(rows, avg);
        document.getElementById('eq-grid').innerHTML = `<div class="nq">${html}</div>`;
        document.getElementById('eq-note').innerHTML = `${days.length} giorni considerati${eqPeriod === 'oggi' ? ', fino a oggi' : ', tutto il ' + SHIFT_YEAR}. <span class="nq-key hi"></span> oltre il 20% sopra la media, <span class="nq-key lo"></span> oltre il 20% sotto. Per notti e reperibilità coperte la media conta solo chi ne fa.`;
    };

    // ── Classifiche ──────────────────────────────────────────────────
    function nqClassifica(rows, avg) {
        const c = NQ.find(x => x.k === nqMetric) || NQ[0];
        const chips = `<div class="nq-chips">${NQ.map(x => `<button class="${x.k === c.k ? 'on' : ''}" style="--c:${x.col}" onclick="nqSetMetric('${x.k}')"><span class="material-icons-round">${x.ic}</span>${x.l}</button>`).join('')}</div>`;
        const list = rows.slice().sort((a, b) => b[c.k] - a[c.k]);
        const a = avg[c.k], top = list[0], low = c.doers ? list.filter(r => r[c.k] > 0).pop() : list[list.length - 1];
        const fNote = c.k === 'fest' ? `<div class="nq-note fest"><span class="material-icons-round">info</span><div><b>I festivi NON devono essere uguali per tutti.</b> Chi sceglie di stare a casa (ferie o permessi sul festivo o attaccati) ne fa meno per scelta e non li recupera a spese degli altri. L’equità vale solo tra chi era disponibile: per questo accanto a ognuno c’è il motivo dei festivi non lavorati.</div></div>`
            : c.k === 'sab' || c.k === 'dom' || c.k === 'notti' ? `<div class="nq-note"><span class="material-icons-round">info</span><div>${c.k !== 'notti' ? 'Sotto ogni nome, perché non ha lavorato gli altri ' + (c.k === 'sab' ? 'sabati' : 'domeniche') + ': assenze chieste, riposo (o smonto) del turno, malattia.' : 'Le notti le fa solo chi è turnista. Sotto ogni nome, le notti saltate perché in quel giorno del turno era assente (ferie, permessi, malattia…) e quanti giorni ha fatto da turnista.'} Chi è stato a casa per scelta ne ha meno per scelta: non va compensato.</div></div>`
            : c.k === 'saldo' ? `<div class="nq-note"><span class="material-icons-round">info</span><div><b>Credito o debito di ore accumulato dall’inizio dell’anno</b>: ore fatte (assenze giustificate comprese) meno ore dovute da contratto, ${eqPeriod === 'oggi' ? 'fino a oggi' : 'su tutto il ' + SHIFT_YEAR + ' (anche i turni già scritti nei mesi che vengono)'}. Non c’è il riporto dell’anno prima. Il saldo settimana per settimana è nella propria pagina, nel riquadro «Il mio saldo ore».</div></div>` : '';
        const hero = fNote + `<div class="nq-hero" style="--c:${c.col}"><span class="material-icons-round">${c.ic}</span><div><small>${c.l}${c.sub ? ' · ' + c.sub : ''}</small><b>${c.signed ? '' : nqTxt(c, a)}</b><em>${c.signed ? 'chi è in credito (+) e chi in debito (−) di ore da gennaio' : 'media della squadra'}</em></div>
            ${!c.signed && top && low ? `<div class="nq-hl"><span class="hi">▲ ${esc(top.d.name)} <b>${nqTxt(c, top[c.k])}</b></span><span class="lo">▼ ${esc(low.d.name)} <b>${nqTxt(c, low[c.k])}</b></span></div>` : ''}</div>`;
        let bars;
        if(c.signed) {
            const m = Math.max(60, ...list.map(r => Math.abs(r[c.k])));
            bars = list.map(r => { const v = r[c.k], w = Math.abs(v) / m * 50, lv = nqLvl(c, v);
                return `<div class="nq-row ${r.isMe ? 'me' : ''}"><span class="nq-n">${esc(r.d.name)}</span><div class="nq-track sym"><i class="${lv}" style="${v < 0 ? `right:50%` : `left:50%`};width:${w}%"></i><u style="left:50%"></u></div><b class="nq-v ${lv}">${nqTxt(c, v)}</b></div>`; }).join('');
        } else {
            const m = Math.max(1, ...list.map(r => r[c.k])), fh = c.k === 'fest', wy = c.k === 'sab' || c.k === 'dom' || c.k === 'notti';   // 09/12/2026 (Mat): accanto al numero dei festivi, le ore di festivo
            bars = list.map(r => { const v = r[c.k], lv = nqLvl(c, v, a);
                return `<div class="nq-row ${r.isMe ? 'me' : ''} ${fh ? 'fh' : ''} ${fh && nqFestOpen === r.d.idx ? 'open' : ''}"${fh ? ` onclick="nqFestToggle(${r.d.idx})" role="button" title="Tocca per vedere quando"` : ''}><span class="nq-n">${esc(r.d.name)}</span><div class="nq-track"><i class="${lv}" style="width:${v / m * 100}%;--c:${c.col}"></i><u style="left:${a / m * 100}%"></u></div><b class="nq-v ${lv}">${nqTxt(c, v)}</b>${fh ? `<span class="nq-fh" title="Ore lavorate dentro i giorni festivi">${fmtHM(r.festH || 0)} h</span>` + nqWhyHtml(r) : ''}${wy ? nqWhyHtml(r, c.k) : ''}</div>${fh && nqFestOpen === r.d.idx ? nqFestListHtml(r) : ''}`; }).join('');
        }
        const fhAvg = c.k === 'fest' && rows.length ? rows.reduce((t, r) => t + (r.festH || 0), 0) / rows.length : 0;
        const fhLeg = (c.k === 'sab' || c.k === 'dom' || c.k === 'notti') ? `<span class="nq-why-leg">${Object.keys(FEST_WHY).filter(k => c.k !== 'notti' ? k !== 'casa' : k !== 'riposo').map(k => `<span style="--wc:${FEST_WHY[k].col}"><span class="material-icons-round">${FEST_WHY[k].ic}</span><b>${esc(k === 'riposo' ? 'riposo o smonto' : FEST_WHY[k].l)}</b>: ${esc(k === 'riposo' ? 'il riposo o lo smonto del suo turno capitava di sabato o domenica' : k === 'casa' ? 'festivo non goduto o non lavorato, da solo' : FEST_WHY[k].d)}</span>`).join('')}</span>` : c.k === 'fest' ? `<span>Tocca una persona per vedere tutti i festivi: quelli fatti e, per gli altri, il perché.</span><span class="nq-why-leg">${Object.keys(FEST_WHY).map(k => `<span style="--wc:${FEST_WHY[k].col}"><span class="material-icons-round">${FEST_WHY[k].ic}</span><b>${esc(FEST_WHY[k].l)}</b>: ${esc(FEST_WHY[k].d)}</span>`).join('')}</span><span><span class="nq-fh">h</span> ore di festivo: solo quelle dentro il giorno festivo (notte del festivo 19:45-24, smonto 00-07:20 se cade sul festivo; diurnisti e ore a mano come nella casella) · media ${fmtHM(fhAvg)} h</span>` : '';
        return chips + hero + `<div class="nq-bars">${bars}<div class="nq-leg"><u></u> ${c.signed ? 'pari: né in credito né in debito' : 'linea della media'}${fhLeg}</div></div>`;
    }
