    // js/24-giorni-evidenziati.js
    // ═══ GIORNI EVIDENZIATI IN GIALLO (05/12/2026, Mat) ═══════════════════
    // Il coordinatore segna i giorni da sistemare: ruota › Assenze › "Evidenzia giorno", poi tocca
    // una casella del giorno (ritoccando si toglie). Il turno resta leggibile: la casella non cambia,
    // si colora di giallo tutto attorno e la data. Salvati subito nelle impostazioni condivise
    // (settings.dayMarks { 'AAAA-MM-GG': { ts, by } }): li vedono tutti i coordinatori, non i dipendenti.
    let dayMarks = {};
    function dmVisible() { return !!coordEditModeActive || (typeof isCoordinator !== 'undefined' && !!isCoordinator) || (typeof isCoordLoggedIn === 'function' && isCoordLoggedIn()); }
    function dmIsMarked(iso) { return !!(iso && dayMarks[iso]) && dmVisible(); }
    function dmRefresh() {
        document.querySelectorAll('#table-body tr[data-row]').forEach(tr => tr.classList.toggle('day-mark', dmIsMarked(repRowDate(+tr.dataset.row))));
    }
    function dmSetRemote(m) {
        const next = (m && typeof m === 'object') ? m : {};
        if(JSON.stringify(next) === JSON.stringify(dayMarks)) return;
        dayMarks = Object.assign({}, next); dmRefresh();
    }
    function dmToggle(row) {
        const iso = repRowDate(row); if(!iso) return;
        const on = !dayMarks[iso], lbl = repDateLabel(iso, true);
        if(on) dayMarks[iso] = { ts: Date.now(), by: String(userIdentity || '') }; else delete dayMarks[iso];
        dmRefresh(); vibrate();
        ccToast(on ? `${lbl}: evidenziato in giallo` : `${lbl}: tolto il giallo`);
        if(!fbReady) return;
        cfgRef('settings').update(new firebase.firestore.FieldPath('dayMarks', iso), on ? dayMarks[iso] : firebase.firestore.FieldValue.delete())
            .catch(() => ccToast('Evidenziazione non salvata: controlla la rete.', true));
    }
