// ═══ RITOCCHI GRAFICI (28/11/2026, dopo la critica): pulsante acceso nella barra in basso
// e sfumatura a destra quando il calendario ha altre colonne da scoprire.
(function() {
    const fade = document.createElement('div'); fade.id = 'more-right'; fade.setAttribute('aria-hidden', 'true'); document.body.appendChild(fade);
    function moreRight() {
        const se = document.scrollingElement || document.documentElement;
        document.body.classList.toggle('has-more-right', se.scrollWidth - (window.scrollX + window.innerWidth) > 8);
    }
    let moreRightRaf = 0; const moreRightSoon = () => { if(!moreRightRaf) moreRightRaf = requestAnimationFrame(() => { moreRightRaf = 0; moreRight(); }); };   // 04/12: una volta per fotogramma, non a ogni evento
    window.addEventListener('scroll', moreRightSoon, { passive: true }); window.addEventListener('resize', moreRightSoon);
    const vis = id => { const e = document.getElementById(id); if(!e) return false; const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && (e.classList.contains('open') || e.classList.contains('show') || cs.display === 'flex' || cs.display === 'block'); };
    function bnavOn() {
        const nav = document.getElementById('bnav'); if(!nav) return;
        const k = vis('menu-dropdown') ? 'menu' : vis('chat-modal') ? 'chat' : vis('notif-center-modal') ? 'notif' : vis('me-modal') ? 'me' : vis('driver-filter-dropdown') ? 'col' : '';
        nav.querySelectorAll('button[data-k]').forEach(b => b.classList.toggle('on', b.dataset.k === k));
        moreRight();
    }
    setInterval(bnavOn, 400); setTimeout(bnavOn, 1500);
})();
// 29/11/2026 (critica): le tabelle che scorrono di lato (ore, assenze) mostrano un'ombra a destra
// finché c'è ancora qualcosa da vedere; sparisce quando si arriva in fondo.
(function() {
    function xgMore(el) { el.classList.toggle('xg-more', el.scrollLeft + el.clientWidth < el.scrollWidth - 4); }
    function xgAll() { document.querySelectorAll('.xg-scroll').forEach(el => { if(el.offsetParent) xgMore(el); }); }
    document.addEventListener('scroll', e => { const t = e.target; if(t && t.classList && t.classList.contains('xg-scroll')) xgMore(t); }, true);
    window.addEventListener('resize', xgAll);
    setInterval(xgAll, 700);
})();
