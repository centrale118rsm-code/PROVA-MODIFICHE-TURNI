    // ═══ REGOLE DEI TURNI E LINEA ROSSA ═════════════════════════════════════
    // 26/12/2026 (Mat): niente più Area admin nelle app dei turni, c'è solo l'Area coordinatore; l'amministrazione
    // si fa dal Portale Admin (gestionale). Qui resta quello che serve al calendario e a «Genera turni»:
    //   <config>/<ns>bibbia_turni → { regole:[{id, liv, on, t?}], gen:{ linea, lineaAt, lineaBy }, updatedAt, by }
    // La linea rossa separa i turni già scritti da quelli generati. File gemello nelle app autisti e infermieri.
    const BB_LIV = { oro: { l: 'Oro', c: '#d4a017', i: 'workspace_premium' }, argento: { l: 'Argento', c: '#8a94a6', i: 'military_tech' }, bronzo: { l: 'Bronzo', c: '#b4693a', i: 'military_tech' } };
    const BB_RANK = { oro: 0, argento: 1, bronzo: 2 };
    // e = la applica già la creazione automatica (o il controllo); senza e = da collegare
    const BB_CAT = [
        { id: 'non-toccare', s: 'Non toccare i turni esistenti', liv: 'oro', k: 'gen', e: 1, t: 'Non toccare mai i turni già esistenti', d: 'La creazione automatica riempie solo le caselle vuote. Una linea rossa nel calendario separa i turni esistenti da quelli generati.' },
        { id: 'copertura', s: 'Copertura minima', liv: 'oro', k: 'gen', e: 1, t: 'Copertura minima di ogni turno (mattina, pomeriggio, notte)', d: 'Se manca qualcuno si richiama un diurnista di riposo.' },
        { id: 'riposo-smonto', s: 'Riposo dopo lo smonto', liv: 'oro', k: 'gen', e: 1, t: 'Non fare mai saltare il riposo dopo lo smonto notte' },
        { id: 'max7', s: 'Max 7 giorni senza riposo', liv: 'oro', k: 'gen', e: 1, t: 'Mai più di 7 giorni tra un riposo e l’altro' },
        { id: 'blocchi5', s: 'Blocchi da 5 settimane', liv: 'oro', k: 'gen', e: 1, g: 'blocks', t: 'Blocchi da turnista di 5 settimane, poi entra chi non fa turni da più tempo', d: 'Il lunedì dopo la 5ª settimana il turnista torna diurnista.' },
        { id: 'max-ferie', s: 'Max 2 in ferie', liv: 'oro', k: 'gen', e: 1, g: 'maxFerie', t: 'Ferie: massimo 2 persone alla volta', d: 'Il motore non mette in ferie un terzo quando ce ne sono già due.' },
        { id: 'blocchi-ferie', s: '5 settimane e ferie', liv: 'oro', k: 'gen', t: 'Non protrarre mai le 5 settimane di turno oltre 5 giorni se chi deve subentrare è in ferie' },
        { id: 'proposta', s: 'Proposta con conferma', liv: 'oro', k: 'fun', t: 'Modifica turni: l’interessato riceve la proposta sull’app e conferma; se non accetta, il responsabile riceve l’avviso e cerca altre soluzioni' },
        { id: 'mrp', s: 'Mattina › riposo › pomeriggio', liv: 'argento', k: 'gen', e: 1, g: 'mBeforeRest', t: 'Mattina › riposo › pomeriggio è la regola', d: 'Il riposo del diurnista arriva dopo una mattina e prima di un pomeriggio.' },
        { id: 'dopo-smonto', s: 'Riposi dopo lo smonto', liv: 'argento', k: 'gen', e: 1, t: 'Riposi da diurnista dopo il riposo dello smonto notte' },
        { id: 'festivo', s: 'Niente riposo sul festivo', liv: 'argento', k: 'gen', e: 1, t: 'Mai riposo da diurnista sul festivo' },
        { id: 'max2', s: 'Max 2 mattine/pomeriggi di fila', liv: 'argento', k: 'gen', e: 1, g: 'altMP', t: 'Non più di due pomeriggi o due mattine di fila, sia di turno sia da diurno' },
        { id: 'accorpati', s: 'Riposi accorpati', liv: 'argento', k: 'gen', e: 1, t: 'Riposi accorpati' },
        { id: 'domeniche', s: 'Domeniche libere uguali', liv: 'argento', k: 'eq', e: 1, g: 'eqFest', t: 'Domeniche senza lavorare equiparate: conta 1 qualunque sia il motivo (ferie, malattia, riposo, recupero, permessi)', d: 'La domenica di smonto non è libera.' },
        { id: 'equita365', s: 'Equità su 365 giorni', liv: 'argento', k: 'eq', e: 1, g: 'eqOp', t: 'L’equità si misura sui 365 giorni dell’anno', d: 'La creazione automatica guarda tutto l’anno, non solo il periodo generato.' },
        { id: 'weekend', s: 'Riposi nel fine settimana', liv: 'argento', k: 'gen', e: 1, g: 'weekendRest', t: 'Riposi dei diurnisti nel fine settimana, a turno fra tutti', d: 'Quando la copertura lo permette.' },
        { id: 'rep-equa', s: 'Reperibilità eque', liv: 'argento', k: 'gen', e: 1, g: 'eqRep', t: 'Reperibilità divise in modo equo (domeniche e festivi contati a parte)' },
        { id: 'rep-distanza', s: 'Reperibilità distanziate', liv: 'argento', k: 'gen', e: 1, g: 'repGap', t: 'Reperibilità non ravvicinate (almeno 4 giorni tra una e l’altra)' },
        { id: 'isolato', s: 'Riposo isolato favorito', liv: 'argento', k: 'gen', t: 'Favorisci chi fa un solo riposo isolato (mattina/riposo/pomeriggio) rispetto a chi ne fa due o più attaccati o viene dal riposo dello smonto notte' },
        { id: 'riposo-extra', s: 'Riposo extra ±7 ore', liv: 'argento', k: 'gen', e: 1, d: 'Le ore di ognuno restano fra −7 e +7 rispetto alle 36 settimanali: riposo in più a chi è avanti, un riposo in meno a chi è indietro (solo diurnisti).', t: 'Riposo extra quando le ore si avvicinano a +7, togli il riposo quando si avvicinano a −7' },
        { id: 'festivi-media', s: 'Festivi equi tra i disponibili', liv: 'argento', k: 'eq', e: 1, t: 'I festivi NON devono essere uguali per tutti: l’equità vale solo tra chi è disponibile. Chi sceglie di stare a casa su un festivo (ferie o permessi sul festivo o attaccati) non viene compensato con altri festivi, e chi ha lavorato non viene penalizzato', d: 'La creazione automatica confronta i festivi lavorati con quelli in cui ognuno era disponibile (non in ferie, permesso o malattia). In Conteggio orario › Equità › Festivi, accanto al numero, il perché dei festivi non lavorati: a casa per scelta, riposo sul festivo, lasciato a casa, malattia.' },   // 13/12/2026 (Mat)
        { id: 'festivi-6h', s: 'Festivi non goduti 6 ore', liv: 'argento', k: 'eq', t: 'I festivi non goduti valgono sempre 6 ore' },
        { id: 'rep-assegnate', s: 'Conti su rep assegnate', liv: 'argento', k: 'eq', t: 'I conteggi delle reperibilità si fanno sulle reperibilità assegnate, non sui cambi fatti dopo' },
        { id: 'malattia-rep', s: 'Malattia e reperibilità', liv: 'argento', k: 'eq', t: 'Malattia: si recuperano le reperibilità perse (non più di una in più al mese); il turno non si recupera e non ci si riallinea con la copertura' },
        { id: 'capodanno', s: 'Capodanno a turno', liv: 'argento', k: 'gen', t: 'Capodanno una volta per uno, a turno anno per anno, anche spezzando il turno solo per quel periodo' },
        { id: 'venerdi', s: 'Riposi anche di venerdì', liv: 'bronzo', k: 'gen', e: 1, g: 'friRest', t: 'Riposi dei diurnisti divisi anche sul venerdì', d: 'Così la domenica non restano in pochi.' },
        { id: 'riposo-spostato', s: 'Riposo spostato', liv: 'bronzo', k: 'gen', e: 1, g: 'moveRest', off: 1, t: 'Riposo spostato per non lasciare un buco (lo si recupera la settimana dopo)', d: 'Spenta all’inizio, come nell’app Test.' },
        { id: 'riposo-extra-turnista', s: 'Riposo extra turnista', liv: 'bronzo', k: 'gen', t: 'Riposi extra anche al turnista quando non è reperibile, preferibilmente sul pomeriggio dopo il riposo dello smonto notte' },
        { id: 'creative', s: 'Soluzioni creative', liv: 'bronzo', k: 'gen', t: 'Nelle situazioni complicate proponi soluzioni creative, segnalate come opzioni da valutare e confermare' },
        { id: 'colonne-colore', s: 'Colonne colorate', liv: 'bronzo', k: 'fun', t: 'Evidenzia le colonne con il colore di appartenenza' },
        { id: 'ferie-in-3', s: 'Periodi ferie in 3', liv: 'bronzo', k: 'fun', t: 'Evidenzia i periodi in cui si può andare in ferie in 3' },
        { id: 'ps-giugno', s: 'Promemoria PS giugno', liv: 'bronzo', k: 'avv', t: 'A fine giugno ricorda di usare i permessi sindacali a chi non li ha ancora usati' },
        { id: 'permessi-novembre', s: 'Promemoria permessi novembre', liv: 'bronzo', k: 'avv', t: 'A inizio novembre ricorda a tutti che restano 60 giorni per usare tutti i permessi' },
        { id: 'pdf-mese', s: 'PDF mensile via mail', liv: 'bronzo', k: 'fun', t: 'PDF semplice dei turni del mese di tutti, mandato ogni mese per mail: copia d’emergenza se l’app non è raggiungibile', d: 'Serve un servizio di posta: da decidere.' }
    ];
    const BB_BY = {}; BB_CAT.forEach(x => BB_BY[x.id] = x);
    let bbDoc = null, bbUnsub = null;
    const bbRef = () => cfgRef('bibbia_turni');

    // ── classifica: catalogo + scelte salvate (ordine, livello, acceso) ──
    function bbList() {
        const saved = (bbDoc && Array.isArray(bbDoc.regole)) ? bbDoc.regole : [], seen = new Set(), out = [];
        saved.forEach(s => { if(!s || !s.id || seen.has(s.id)) return; const c = BB_BY[s.id]; if(!c && !s.t) return; seen.add(s.id);
            out.push(Object.assign({}, c || { k: 'gen' }, { id: s.id, liv: BB_LIV[s.liv] ? s.liv : (c ? c.liv : 'bronzo'), on: s.on !== false, t: (c && c.t) || s.t, own: !c })); });
        BB_CAT.forEach(c => { if(seen.has(c.id)) return;   // voce nuova del catalogo: in fondo al suo livello
            const item = Object.assign({}, c, { on: !c.off }); let at = out.length; for(let i = out.length - 1; i >= 0; i--) { if(BB_RANK[out[i].liv] <= BB_RANK[c.liv]) { at = i + 1; break; } if(i === 0) at = 0; }
            out.splice(at, 0, item); });
        return out.map((x, i) => ({ x, i })).sort((a, b) => BB_RANK[a.x.liv] - BB_RANK[b.x.liv] || a.i - b.i).map(o => o.x);
    }
    function bbShort(x) { if(x.s) return x.s; const t = String(x.t || '').trim(); return t.length > 38 ? t.slice(0, 36).replace(/\s+\S*$/, '') + '…' : t; }
    function bbOn(id) { const r = bbList().find(x => x.id === id); return r ? r.on : true; }

    // ── ascolto del documento (anche la linea rossa la vedono tutti) ──
    function bbListen() {
        if(bbUnsub || SERVER_MODE || !fbReady) return;
        try { bbUnsub = bbRef().onSnapshot(d => { bbDoc = d.exists ? d.data() : {}; adm2LineApply(); if(typeof rgRefresh === 'function') rgRefresh(); }, e => console.warn('Bibbia turni:', e)); } catch(e) {}
    }
    (function bbBoot() { let n = 0; const t = setInterval(() => { if(typeof appBooted !== 'undefined' && appBooted && fbReady) { clearInterval(t); bbListen(); } else if(++n > 120) clearInterval(t); }, 1000); })();

    // ── linea rossa: sopra il primo giorno generato in automatico ──
    let adm2LinePending = '';
    function adm2RowOf(iso) {
        if(!iso || !finalData || !finalData.length) return -1;
        const [y, m, d] = iso.split('-').map(Number);
        for(let r = 1; r < finalData.length; r++) { const row = finalData[r]; if(MONTH_MAP[row[0].v] === m - 1 && +row[1].v === d && shiftRowYear(r) === y) return r; }
        return -1;
    }
    function adm2LineApply() {
        let s = document.getElementById('adm2-line-style'); if(!s) { s = document.createElement('style'); s.id = 'adm2-line-style'; document.head.appendChild(s); }
        const iso = adm2LinePending || (bbDoc && bbDoc.gen && bbDoc.gen.linea) || '', r = bbOn('non-toccare') ? adm2RowOf(iso) : -1;
        s.textContent = r > 0 ? `#table-body tr[data-row="${r}"] > td, #table-body tr[data-row="${r}"] > th { border-top:3px solid #dc2626 !important; }
            #table-body tr[data-row="${r}"] > :first-child { position:relative; }
            #table-body tr[data-row="${r}"] > :first-child::before { content:'AUTO'; position:absolute; left:2px; top:-9px; font-size:8px; font-weight:800; letter-spacing:.04em; color:#fff; background:#dc2626; border-radius:3px; padding:0 3px; line-height:13px; z-index:3; }` : '';
    }
    const adm2Date = iso => { const p = String(iso || '').split('-').map(Number); return p.length === 3 && p[0] ? new Date(p[0], p[1] - 1, p[2]) : null; };
    // tutti i giorni del calendario, compresi i mesi dell'anno dopo già presenti
    function draftDaysAll() {
        const out = [];
        for(let r = 1; r < finalData.length; r++) {
            const row = finalData[r], mi = MONTH_MAP[row[0].v], dn = parseInt(row[1].v); if(mi === undefined || isNaN(dn)) continue;
            const y = shiftRowYear(r); out.push({ rowIdx: r, month: row[0].v, monthIdx: mi, day: dn, date: new Date(y, mi, dn) });
        }
        return out;
    }
    function adm2Active() { return drivers.filter(d => !d.hidden && !(typeof isVirtualOperator === 'function' && isVirtualOperator(d.originalName)) && !(typeof TEST_OP !== 'undefined' && (d.originalName === TEST_OP || d.name === TEST_OP))); }
    const isMorn = c => c === 'M' || c === 'm' || c === 'M+N', isAft = c => c === 'P' || c === 'p';
