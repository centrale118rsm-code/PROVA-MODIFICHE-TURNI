// ── BUON ANNO 2027 (31/12/2026, Mat) ─────────────────────────────────────────
// Alla prima apertura del 2027 (solo a gennaio) ognuno trova il suo augurio, col proprio nome, una volta sola.
// Accessi condivisi (Centrale, Guardiola, PS): augurio a tutti i colleghi; il 1° gennaio si rivede a ogni turno.
// "Già visto" si segna solo quando lo si chiude e resta su questo dispositivo: nessuna lettura o scrittura su Firebase.
// Blocco uguale nelle app autisti e infermieri. Anteprima in ogni momento: aggiungere #buonanno all'indirizzo.
(function () {
    const YEAR = 2027;
    if (typeof SERVER_MODE !== 'undefined' && SERVER_MODE) return;
    const preview = () => /buonanno/.test(location.hash);
    const shared = () => (typeof meIsCentraleAcct === 'function' && meIsCentraleAcct()) || (typeof PS_NAME !== 'undefined' && userIdentity === PS_NAME);
    const who = () => (typeof userIdentity !== 'undefined' && userIdentity) || '';
    const nice = s => String(s).toLowerCase().replace(/(^|[\s'’-])\S/g, c => c.toUpperCase());
    const base = () => 'buonanno_' + YEAR + '_' + location.pathname.replace(/[^/]*$/, '') + '_' + who();
    function key() {
        const d = new Date();
        if (!shared() || d.getDate() !== 1) return base();
        const h = d.getHours();
        return base() + '_' + (h < 7 ? 'N' : h < 14 ? 'M' : h < 21 ? 'P' : 'N2');
    }
    const seen = () => { try { return !!localStorage.getItem(key()); } catch (e) { return true; } };
    const markSeen = () => { try { localStorage.setItem(key(), '1'); localStorage.setItem(base(), '1'); } catch (e) {} };

    const st = document.createElement('style');
    st.textContent = `
    #ny-modal{position:fixed;inset:0;z-index:10070;background:rgba(2,6,23,.72);display:flex;align-items:center;justify-content:center;padding:16px;opacity:0;transition:opacity .3s;overflow:hidden}
    #ny-modal.open{opacity:1}
    #ny-modal .ny-card{position:relative;z-index:1;box-sizing:border-box;width:min(400px,100%);max-height:94vh;max-height:94dvh;overflow:auto;background:var(--bg-card,#fff);color:var(--text-main,#0f172a);border-radius:28px;padding:30px 22px 20px;box-shadow:0 30px 80px rgba(0,0,0,.45);text-align:center;font-family:inherit;transform:scale(.94) translateY(10px);transition:transform .35s cubic-bezier(.2,1.3,.4,1)}
    #ny-modal.open .ny-card{transform:none}
    #ny-modal .ny-year{font-size:76px;line-height:1;font-weight:900;letter-spacing:-3px;color:#e11d2a}
    #ny-modal h2{margin:14px 0 8px;font-size:26px;line-height:1.2;font-weight:800;color:inherit;overflow-wrap:anywhere}
    #ny-modal p{margin:0 0 22px;font-size:17px;line-height:1.5;color:inherit}
    #ny-modal button{width:100%;min-height:52px;border:0;border-radius:16px;background:#c8102e;color:#fff;font:inherit;font-size:17px;font-weight:800;cursor:pointer}
    #ny-modal button:focus-visible{outline:3px solid #fbbf24;outline-offset:3px}
    #ny-modal i{position:absolute;top:-24px;width:9px;height:15px;border-radius:2px;animation:nyFall 4s linear both}
    @keyframes nyFall{to{transform:translate3d(var(--x),110vh,0) rotate(720deg)}}
    @media (prefers-reduced-motion:reduce){#ny-modal i{display:none}}`;
    document.head.appendChild(st);

    function open() {
        if (document.getElementById('ny-modal')) return;
        const n = who(), all = shared(), name = !all && n && n !== 'Ospite' ? nice(n) : '';
        const m = document.createElement('div');
        m.id = 'ny-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'ny-title');
        m.innerHTML = '<div class="ny-card"><div class="ny-year" aria-hidden="true">' + YEAR + '</div><h2 id="ny-title"></h2><p></p><button type="button">Grazie, si parte!</button></div>';
        m.querySelector('h2').textContent = all ? 'Buon anno a tutti!' : 'Buon anno' + (name ? ', ' + name : '') + '!';
        m.querySelector('p').textContent = all
            ? 'Che il ' + YEAR + ' porti serenità e soddisfazioni a ognuno di voi. Partiamo insieme nel migliore dei modi!'
            : 'Che il ' + YEAR + ' ti porti serenità e soddisfazioni. Ti auguriamo di partire nel migliore dei modi!';
        const col = ['#e11d2a', '#fbbf24', '#38bdf8', '#34d399', '#ffffff'];
        for (let i = 0; i < 28; i++) {   // pochi coriandoli, una sola passata: non rallentano il telefono
            const c = document.createElement('i');
            c.style.cssText = 'left:' + (i * 3.6) + '%;background:' + col[i % 5] + ';--x:' + ((i * 37) % 80 - 40) + 'px;animation-delay:' + ((i * 53) % 24) / 10 + 's';
            m.appendChild(c);
        }
        const back = document.activeElement, btn = m.querySelector('button');
        const close = () => {
            if (!preview()) markSeen();
            else history.replaceState(history.state, '', location.pathname + location.search);
            document.removeEventListener('keydown', onKey, true);
            m.classList.remove('open'); setTimeout(() => m.remove(), 300);
            try { back && back.focus && back.focus(); } catch (e) {}
        };
        const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === 'Tab') { e.preventDefault(); btn.focus(); } };
        btn.onclick = close;
        document.addEventListener('keydown', onKey, true);
        document.body.appendChild(m);
        requestAnimationFrame(() => requestAnimationFrame(() => m.classList.add('open')));
        try { btn.focus({ preventScroll: true }); } catch (e) {}
    }
    window.openBuonAnno = open;

    const busy = () => {
        const L = document.getElementById('loader');
        return (L && getComputedStyle(L).display !== 'none') || /acct-need\b/.test(document.documentElement.className)
            || [...document.querySelectorAll('.mw, #sfw-modal, #sfw-intro, #dst-modal')].some(e => getComputedStyle(e).display !== 'none');
    };
    // un telefono con la data sbagliata non deve fare gli auguri prima del tempo: si controlla la data del sito
    async function clockOk() {
        try {
            const r = await fetch('sw.js?ora=' + Date.now(), { method: 'HEAD', cache: 'no-store' }), t = Date.parse(r.headers.get('date') || '');
            return !t || new Date(t).getFullYear() === YEAR;
        } catch (e) { return true; }
    }
    let waited = 0, checking = false, okAt = 0;
    setInterval(async () => {
        try {
            if (checking || document.hidden || document.getElementById('ny-modal')) return;
            const d = new Date(), pv = preview();
            if (!pv && (d.getFullYear() !== YEAR || d.getMonth() !== 0)) return;
            if (typeof appBooted === 'undefined' || !appBooted || !who() || (!pv && seen()) || busy()) return;
            // la prima app aperta nel 2027 chiude il 2026 e si ricarica: si aspetta, così l'augurio non sparisce a metà
            if (!pv && typeof activeYear !== 'undefined' && activeYear < YEAR && ++waited < 15) return;
            if (!pv && !okAt) {
                checking = true; const ok = await clockOk(); checking = false;
                if (!ok) { waited = 0; checking = true; setTimeout(() => { checking = false; }, 60000); return; }
                okAt = 1;
                if (busy()) return;
            }
            open();
        } catch (e) { checking = false; }
    }, 2000);
})();
