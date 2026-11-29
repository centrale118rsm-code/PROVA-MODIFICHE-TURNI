// ═══ RITOCCHI GRAFICI (28/11/2026, dopo la critica): pulsante acceso nella barra in basso
// e sfumatura a destra quando il calendario ha altre colonne da scoprire.
(function() {
    const fade = document.createElement('div'); fade.id = 'more-right'; fade.setAttribute('aria-hidden', 'true'); document.body.appendChild(fade);
    function moreRight() {
        const se = document.scrollingElement || document.documentElement;
        document.body.classList.toggle('has-more-right', se.scrollWidth - (window.scrollX + window.innerWidth) > 8);
    }
    window.addEventListener('scroll', moreRight, { passive: true }); window.addEventListener('resize', moreRight);
    const vis = id => { const e = document.getElementById(id); if(!e) return false; const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && (e.classList.contains('open') || e.classList.contains('show') || cs.display === 'flex' || cs.display === 'block'); };
    function bnavOn() {
        const nav = document.getElementById('bnav'); if(!nav) return;
        const k = vis('menu-dropdown') ? 'menu' : vis('chat-modal') ? 'chat' : vis('notif-center-modal') ? 'notif' : vis('me-modal') ? 'me' : vis('driver-filter-dropdown') ? 'col' : '';
        nav.querySelectorAll('button[data-k]').forEach(b => b.classList.toggle('on', b.dataset.k === k));
        moreRight();
    }
    setInterval(bnavOn, 400); setTimeout(bnavOn, 1500);
})();
