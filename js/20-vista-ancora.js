// ═══ CAMBIO DI VISTA SENZA SALTI (02/12/2026, richiesta di Mat) ══════════════
// Prima, cambiando vista (Tabella, Compatta, Giorni, Excel, Anno intero, vista compatta della
// modifica, testo più grande…) il calendario restava allo stesso numero di pixel: con caselle
// di altezza diversa ci si ritrovava mesi più avanti, oppure si tornava a oggi. Ora prima del
// cambio si guarda quale giorno è in cima e dopo il ridisegno si torna proprio a quel giorno.
(function() {
    const $ = id => document.getElementById(id);
    function calViewKind() {
        if(calOverview) return 'ov';
        if(document.body.classList.contains('cal-xl')) return 'xl';
        if(document.body.classList.contains('cal-days')) return 'dd';
        return 'tab';
    }
    // primo elemento di una lista che si vede sotto la riga "top"
    function firstBelow(list, top) { for(const el of list) { const b = el.getBoundingClientRect(); if(b.height && b.bottom > top + 4) return el; } return null; }
    const isoRow = iso => { const d = buildDaysIndex().find(x => ymd(x.date) === iso); return d ? d.rowIdx : null; };
    // riga (di finalData) del giorno che si vede in cima
    function calTopRow() {
        try {
            const k = calViewKind();
            if(k === 'ov') { const sc = $('ov-scroll'), th = document.querySelector('#ov-table thead'); if(!sc) return null;
                const el = firstBelow(sc.querySelectorAll('tr.ov-row'), sc.getBoundingClientRect().top + (th ? th.offsetHeight : 0)); return el ? +el.id.slice(5) : null; }
            if(k === 'xl') { const sc = $('xl-scroll'), th = document.querySelector('#xl-body thead'); if(!sc) return null;
                const el = firstBelow(sc.querySelectorAll('tr[data-iso]'), sc.getBoundingClientRect().top + (th ? th.offsetHeight : 0)); return el ? isoRow(el.dataset.iso) : null; }
            if(k === 'dd') { const sc = $('dd-scroll'), mh = document.querySelector('#dd-body .dd-mh'); if(!sc) return null;
                const el = firstBelow(sc.querySelectorAll('.dd-day'), sc.getBoundingClientRect().top + (mh ? mh.offsetHeight : 0)); return el ? +el.id.slice(5) : null; }
            const th = document.querySelector('#main-table thead th'), mh = document.querySelector('#main-table .month-header');
            const top = (th ? th.getBoundingClientRect().bottom : 0) + (mh ? mh.offsetHeight : 0);
            const rows = [...document.querySelectorAll('#main-table tbody tr')].filter(tr => tr.querySelector('td[data-row]'));
            const el = firstBelow(rows, top); return el ? +el.querySelector('td[data-row]').dataset.row : null;
        } catch(e) { return null; }
    }
    // porta in cima il giorno della riga r nella vista attuale
    function calGoRow(r) {
        if(r == null || !finalData[r]) return;
        try {
            const k = calViewKind(), iso = repRowDate(r);
            const inBox = (sc, el, off) => { if(sc && el) sc.scrollTop += el.getBoundingClientRect().top - sc.getBoundingClientRect().top - off; };
            if(k === 'ov') { const th = document.querySelector('#ov-table thead'); inBox($('ov-scroll'), $('ov-r-' + r), th ? th.offsetHeight : 0); return; }
            if(k === 'xl') { const th = document.querySelector('#xl-body thead'); inBox($('xl-scroll'), document.querySelector(`#xl-body tr[data-iso="${iso}"]`), th ? th.offsetHeight : 0); return; }
            if(k === 'dd') {
                const dt = repDateObj(iso);
                if(ddFrom && dt < ddFrom) { ddFrom = new Date(dt.getFullYear(), dt.getMonth(), 1); ddRender(); }
                const mh = document.querySelector('#dd-body .dd-mh'); inBox($('dd-scroll'), $('dd-r-' + r), (mh ? mh.offsetHeight : 34) + 4); return;
            }
            if(liteOn()) liteShowRow(r);
            const td = document.querySelector(`#main-table td[data-row="${r}"]`), tr = td && td.closest('tr'); if(!tr) return;
            liteScrollTo(tr, todayTopOffset(tr), true);
        } catch(e) { console.warn('calGoRow', e); }
    }
    // esegue fn e poi rimette in cima lo stesso giorno (anche dopo i ridisegni che arrivano subito dopo)
    let depth = 0;
    function keepDay(fn) {
        if(depth) return fn();
        const r = calTopRow(); depth++;
        let out; try { out = fn(); } finally { depth--; }
        if(r != null) { requestAnimationFrame(() => requestAnimationFrame(() => calGoRow(r))); setTimeout(() => { if(calTopRow() !== r) calGoRow(r); }, 320); }
        return out;
    }
    window.calTopRow = calTopRow; window.calGoRow = calGoRow; window.calKeepDay = keepDay;
    const wrap = (name, make) => { const orig = window[name]; if(typeof orig === 'function') window[name] = make(orig); };
    wrap('calToggleCompact', o => function() { return keepDay(() => o.apply(this, arguments)); });
    // calViewApply(true) tornava sempre a oggi: ora resta sul giorno che si stava guardando
    wrap('calViewApply', o => function(changed) { return keepDay(() => o.call(this, false)); });
    wrap('setCalView', o => function() { return keepDay(() => o.apply(this, arguments)); });
    const KEEP_PREFS = ['calView', 'myColFirst', 'showTimes', 'showTimesD', 'showRepBars', 'textSize', 'highlightMe'];
    wrap('setPref', o => function(k, v, noApply) { return !noApply && KEEP_PREFS.includes(k) ? keepDay(() => o.apply(this, arguments)) : o.apply(this, arguments); });
    // aprendo o chiudendo il resoconto l'intestazione cambia altezza
    wrap('edSumToggle', o => function() { return keepDay(() => o.apply(this, arguments)); });
    // uscendo dalla modifica (si torna alla vista scelta nelle opzioni) si resta sullo stesso giorno
    wrap('toggleCoordEditMode', o => function(active) { return active ? o.apply(this, arguments) : keepDay(() => o.apply(this, arguments)); });
})();

// ═══ Striscia di Modifica turni: il tasto "…" con filtro, note, avvisi e barra in alto ═══
function cesMoreToggle(e, force) {
    if(e) e.stopPropagation();
    const p = document.getElementById('ces-more-pop'); if(!p) return;
    const open = typeof force === 'boolean' ? force : !p.classList.contains('open');
    p.classList.toggle('open', open); document.body.classList.toggle('ces-more-open', open);
    if(open) setTimeout(() => document.addEventListener('click', function off(ev) { if(!p.contains(ev.target) || ev.target.closest('#ces-sumf')) { p.classList.remove('open'); document.body.classList.remove('ces-more-open'); document.removeEventListener('click', off); } }), 0);
}
// il pallino delle note nuove si vede anche sul tasto "…"
(function() {
    const o = window.edNotesUi; if(typeof o !== 'function') return;
    window.edNotesUi = function() { const r = o.apply(this, arguments); try { const n = edNotesCount(), b = document.querySelector('.ces-more-badge'); if(b) { b.textContent = n || ''; b.style.display = n ? '' : 'none'; } } catch(e) {} return r; };
})();

// ═══ Area coordinatore: le voci usate di rado stanno sotto "Altro" (02/12/2026) ═══
function ccNavMore(force) {
    const x = document.getElementById('cc-nav-extra'), b = document.getElementById('cc-nav-more'); if(!x || !b) return;
    const open = typeof force === 'boolean' ? force : !x.classList.contains('open');
    x.classList.toggle('open', open); b.setAttribute('aria-expanded', open);
    b.querySelector('.msym').textContent = open ? 'expand_less' : 'expand_more';
    try { localStorage.setItem('cc_nav_more', open ? '1' : '0'); } catch(e) {}
}
(function() {
    try { if(localStorage.getItem('cc_nav_more') === '1') ccNavMore(true); } catch(e) {}
    const o = window.ccGo; if(typeof o !== 'function') return;
    window.ccGo = function(sec) { const r = o.apply(this, arguments); if(document.querySelector(`#cc-nav-extra [data-sec="${sec}"]`)) ccNavMore(true); return r; };
})();
