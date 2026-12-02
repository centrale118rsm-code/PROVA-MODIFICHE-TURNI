// ═══ REVISIONE CONTEGGI (02/12/2026, Mat) ═══════════════════════════════
// La malattia è un dato sanitario: nei conteggi la vedono solo l'interessato e il coordinatore
// (con l'accesso coordinatore aperto). Agli altri colleghi la colonna mostra un lucchetto e il
// totale delle assenze non la comprende.
function absSeeAllHealth() { try { return isCoordLoggedIn() || userIdentity === COORD_ID; } catch(e) { return false; } }
function absIsMe(d) {
    const me = String(userIdentity || '').toUpperCase();
    return !!me && !!d && (String(d.name || '').toUpperCase() === me || String(d.originalName || '').toUpperCase() === me);
}
(function() {
    const base = absCountFor;
    window.absCountFor = function(d, days) {
        const r = base(d, days);
        if(absSeeAllHealth() || absIsMe(d)) return r;
        const m = r.counts.m || 0;
        if(m) { r.total -= m; delete r.counts.m; delete r.dates.m; }
        r.healthHidden = true;
        return r;
    };
})();
