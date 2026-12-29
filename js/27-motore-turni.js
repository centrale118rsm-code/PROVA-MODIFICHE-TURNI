// Motore GTEngine: nato dall'app Test_Turni (12/12/2026). Copia identica di js/auto/gt-engine.js del Portale Admin: correggerla in tutti e tre i posti.
/*
 * ══════════════════════════════════════════════════════════════════════════
 *  AREA TEST — GENERAZIONE TURNI AUTOMATICA + RICHIESTE DAL PORTALE (finto)
 * ══════════════════════════════════════════════════════════════════════════
 *  Due sezioni nuove dell'Area coordinatore, solo nella versione di prova:
 *   • "Generazione turni": crea l'anno scelto seguendo regole fisse (scritte
 *     anche nella finestra) e parte dai turni già compilati nel calendario.
 *   • "Richieste dal portale": le richieste mandate da portale-richieste.html
 *     (copia finta del portale Richieste A.S. 118) arrivano qui e si gestiscono
 *     a mano o in automatico; in automatico il generatore trova chi copre
 *     l'assenza e nel calendario generato compare "copertura turno di …".
 *  Tutto resta nel Firebase finto (firebase-mock.js, solo nel browser):
 *  il calendario vero dell'app non viene toccato.
 *
 *  Il motore (GTEngine) è indipendente dall'app: riceve i turni già scritti e
 *  restituisce il piano dell'anno. La parte UI lo collega alla console.
 * ══════════════════════════════════════════════════════════════════════════
 */
(function () {
    'use strict';

    // ═══════════════════════ MOTORE ═══════════════════════
    var WORK = { M: 1, P: 1, N: 1, S: 1, 'M+N': 1, m: 1, p: 1, G: 1 };
    var REST = { R: 1, r: 1 };
    var MINUTES = { M: 405, P: 445, N: 255, S: 440, 'M+N': 660 };
    // ciclo dei turnisti: 5 giorni, 5 posizioni (ogni giorno una persona per posizione)
    //  · pmnsr: quello di oggi. Il passaggio pomeriggio › mattina lascia 10 h 20 di riposo.
    //  · mpnsr: rotazione "in avanti" mattina › pomeriggio › notte: sempre 23 h e più fra due turni,
    //    e chi è di mattina può fare la reperibilità (dalle 13) fino al pomeriggio del giorno dopo.
    //  · 12h: giorno 08–20 (G), notte 20–08 (N fino a mezzanotte, S fino alle 8), poi due riposi.
    var TURNI = {
        pmnsr: { label: 'P › M › N › S › R', name: 'pomeriggio › mattina › notte', cycle: ['P', 'M', 'N', 'S', 'R'], min: { M: 405, P: 445, N: 255, S: 440, 'M+N': 660 } },
        mpnsr: { label: 'M › P › N › S › R', name: 'mattina › pomeriggio › notte', cycle: ['M', 'P', 'N', 'S', 'R'], min: { M: 405, P: 445, N: 255, S: 440, 'M+N': 660 } },
        '12h': { label: '12 h: G › N › S › R › R', name: 'giorno 12 h › notte 12 h', cycle: ['G', 'N', 'S', 'R', 'R'], min: { G: 720, N: 240, S: 480, 'M+N': 660 }, sched: { N: '20:00 - 00:00', SM: '00:00 - 08:00', S: '00:00 - 08:00' }, g: { from: '08:00', to: '20:00' } }
    };
    var CYCLE_CODES = { P: 1, M: 1, N: 1, S: 1, R: 1, G: 1 };
    var MODELS = {
        '7h12': { label: '7 h 12 al giorno', rests: 2, dayMin: 432, workDays: 5, m: '06:30–13:42', p: '13:15–20:27', contractDow: [1, 2, 3, 4, 5], cal: { m: '06:30 - 13:42', p: '13:15 - 20:27' } },
        '6h': { label: '6 h al giorno', rests: 1, dayMin: 360, workDays: 6, m: '07:00–13:00', p: '13:00–19:00', contractDow: [1, 2, 3, 4, 5, 6], cal: { m: '07:00 - 13:00', p: '13:00 - 19:00', six: true } }
    };
    var WEEK_MIN = 2160;   // 36 h

    function pad(n) { return String(n).padStart(2, '0'); }
    function isoOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function dateOf(iso) { var p = iso.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); }
    function addDays(iso, n) { var d = dateOf(iso); d.setDate(d.getDate() + n); return isoOf(d); }
    function dow(iso) { return dateOf(iso).getDay(); }
    function diffDays(a, b) { return Math.round((dateOf(a) - dateOf(b)) / 86400000); }
    function mondayOf(iso) { return addDays(iso, -((dow(iso) + 6) % 7)); }
    function codeMinutes(v, model, turni) { if (v === 'm' || v === 'p') return MODELS[model].dayMin; var T = TURNI[turni] || TURNI.pmnsr; return T.min[v] || MINUTES[v] || 0; }
    function isM(v) { return v === 'M' || v === 'm' || v === 'M+N' || v === 'G'; }
    function isP(v) { return v === 'P' || v === 'p' || v === 'G'; }
    // la reperibilità arriva alle 13 del giorno dopo: quel giorno il reperibile fa il pomeriggio
    // (o la notte, se è turnista), mai la mattina, le 12 h di giorno o un riposo
    function repNextOk(v) { return v === 'P' || v === 'p' || v === 'N'; }
    // versione delle regole del motore: un piano salvato con una versione più vecchia si rifà da solo all'apertura
    // 2 = il giorno dopo la reperibilità si fa il pomeriggio (anche con scambi fra turnisti e diurnisti)
    var ENGINE = 2;
    // il reperibile ha la mattina (o il giorno da 12 h) il giorno dopo: come liberarla senza togliere copertura.
    // 1) scambio con chi quel giorno è di pomeriggio (prima fra diurnisti, poi anche fra turnisti e diurnisti:
    //    ognuno tiene il suo orario, M/P maiuscole per i turnisti); 2) se swapOnly è falso, nei giorni corti di
    //    personale passa al pomeriggio quando i turni scoperti non aumentano. Solo caselle messe dal generatore.
    // Ritorna le caselle da scrivere quel giorno [{ id, cell }] oppure null.
    function repNextFix(G, ids, nx, id, countFn, covM, covP, swapOnly) {
        function free(c) { return c && !c.sub && c.gen && !c.fixed && !c.req && !c.manual; }
        var cx = G[nx] && G[nx][id]; if (!free(cx) || !/^(m|M|G)$/.test(cx.v)) return null;
        if (cx.v !== 'G') {
            var pv = addDays(nx, -1), af = addDays(nx, 1), best = null, bestS = Infinity;
            ids.forEach(function (y) {
                var cy = G[nx][y]; if (y === id || !free(cy) || !/^(p|P)$/.test(cy.v)) return;
                var py = G[pv] && G[pv][y], ny = G[af] && G[af][y], sc = (cy.v === 'P') !== (cx.v === 'M') ? 3 : 0;
                if (py && !py.sub && /^(p|P)$/.test(py.v)) sc += 2;   // pomeriggio › mattina: riposo più corto
                if (ny && !ny.sub && REST[ny.v]) sc -= 1;              // mattina prima del riposo
                if (sc < bestS) { bestS = sc; best = y; }
            });
            if (best) {
                var cy = G[nx][best];
                return [{ id: id, cell: Object.assign({}, cy, { v: cx.v === 'M' ? 'P' : 'p' }) }, { id: best, cell: Object.assign({}, cx, { v: cy.v === 'P' ? 'M' : 'm' }) }];
            }
        }
        if (swapOnly) return null;
        var mN = countFn(nx, isM), pN = countFn(nx, isP);
        if (cx.v === 'G' ? mN - 1 >= covM : (mN - 1 >= covM || pN < covP)) return [{ id: id, cell: Object.assign({}, cx, { v: cx.v === 'm' ? 'p' : 'P', cov: '' }) }];
        return null;
    }
    function isN(v) { return v === 'N' || v === 'M+N'; }

    var FERIE_SUB = { f: 1, v: 1 };
    // giorni in cui c'è già il massimo di persone in ferie (escluso chi chiede)
    function ferieFull(plan, id, dates) {
        var o = mergeOpts(plan.opts); if (!o.rules.maxFerie) return [];
        return dates.filter(function (iso) {
            var n = 0, row = plan.cells[iso] || {};
            Object.keys(row).forEach(function (k) { if (k !== id && row[k] && FERIE_SUB[row[k].sub]) n++; });
            return n >= o.maxFerie;
        });
    }
    var DEFAULT_OPTS = {
        model: '7h12', turni: 'pmnsr', nights: 1, covM: 2, covP: 2, repGapDays: 4, maxFerie: 2,
        rules: { eqOp: true, eqRep: true, model: true, weekendRest: true, friRest: true, moveRest: false, mBeforeRest: true, blocks: true, repGap: true, eqFest: true, maxFerie: true, altMP: true }
    };

    /*
     * input = {
     *   year, ops:[{id, name}], opts,
     *   hist: { iso: { id: {v, sub} } }   turni già scritti (anche prima dell'anno)
     *   histRep: { iso: id }              reperibilità già scritte
     *   holidays: { 'mese0-giorno': nome } festivi dell'anno
     *   extraAbs: [{id, iso, sub, reqId}] assenze approvate dal portale
     * }
     */
    function generate(input) {
        var Y = input.year, ops = input.ops, opts = mergeOpts(input.opts), R = opts.rules, model = MODELS[opts.model] || MODELS['7h12'];
        var CYC = TURNI[opts.turni].cycle;
        var FRI_W = opts.friW || 6;
        var ids = ops.map(function (o) { return o.id; }), nameOf = {};
        ops.forEach(function (o) { nameOf[o.id] = o.name; });
        var days = [], first = Y + '-01-01', last = Y + '-12-31';
        for (var d = first; d <= last; d = addDays(d, 1)) days.push(d);
        var dayIdx = {}; days.forEach(function (x, i) { dayIdx[x] = i; });
        var hol = input.holidays || {};
        function fest(iso) { var dt = dateOf(iso); return dt.getDay() === 0 || !!hol[dt.getMonth() + '-' + dt.getDate()]; }
        var hist = input.hist || {};
        // periodo di servizio di ognuno (operatori aggiunti o tolti) e da quando fa turni e reperibilità
        var meta = {};
        ops.forEach(function (o) { meta[o.id] = { from: o.from || '', to: o.to || '', turnFrom: o.turnFrom || '', repFrom: o.repFrom || '' }; });
        function inSvc(id, iso) { var m = meta[id]; return !m || ((!m.from || iso >= m.from) && (!m.to || iso <= m.to)); }
        function canTurn(id, iso) { var m = meta[id]; return inSvc(id, iso) && (!m || !m.turnFrom || iso >= m.turnFrom); }
        function canRep(id, iso) { if (trainee[id]) return false; var m = meta[id]; return inSvc(id, iso) && (!m || !m.repFrom || iso >= m.repFrom); }

        // ── griglia dell'anno: le caselle già scritte restano com'erano ──
        var G = {}, issues = [], covers = [];
        function fromHist(h) { return { v: h.sub ? '' : h.v, sub: h.sub || '', fixed: !h.gen, gen: !!h.gen, cov: h.cov || '', note: h.note || '', req: h.req || '', manual: !!h.manual }; }
        days.forEach(function (iso) {
            G[iso] = {};
            ids.forEach(function (id) {
                if (!inSvc(id, iso)) { G[iso][id] = { v: '', sub: '', off: true }; return; }
                var h = hist[iso] && hist[iso][id];
                if (h && (h.v || h.sub)) G[iso][id] = fromHist(h);
            });
        });
        (input.extraAbs || []).forEach(function (a) {
            if (!G[a.iso] || ids.indexOf(a.id) < 0 || !inSvc(a.id, a.iso)) return;
            G[a.iso][a.id] = { v: '', sub: a.sub, fixed: true, req: a.reqId || '' };
        });
        function cell(iso, id) {
            if (G[iso]) return G[iso][id] || null;
            var h = hist[iso] && hist[iso][id];
            return h && (h.v || h.sub) ? fromHist(h) : null;
        }
        function vOf(iso, id) { var c = cell(iso, id); return c ? c.v : ''; }
        function isAbs(iso, id) { var c = cell(iso, id); return !!(c && c.sub); }
        function empty(iso, id) { return !!G[iso] && !G[iso][id]; }
        function put(iso, id, v, extra) { if (!G[iso]) return; G[iso][id] = Object.assign({ v: v, sub: '', gen: true }, extra || {}); }

        // ── 1. fin dove arrivano i turnisti già scritti ──
        function cycleCount(iso) { var n = 0; ids.forEach(function (id) { if (CYCLE_CODES[vOf(iso, id)]) n++; }); return n; }
        var X = first;
        while (X <= last && cycleCount(X) >= 3) X = addDays(X, 1);
        if (input.from) X = input.from > first ? input.from : first;   // «Genera turni»: i blocchi si leggono dai turni scritti, vedi planBlocks

        // ── 2. chi è turnista e in che posizione del ciclo il giorno X ──
        // il ciclo dei giorni già scritti può essere diverso da quello scelto (es. P M N S R nel 2026,
        // M P N S R nel 2027): si riconosce quello che li spiega meglio e ci si allinea sulla notte
        var phase = {}, cands = {};
        Object.keys(TURNI).forEach(function (tk) {
            var hc = TURNI[tk].cycle, ph = {}, tot = 0;
            ids.forEach(function (id) {
                var votes = [0, 0, 0, 0, 0], recentTurn = false;
                for (var k = 1; k <= 21; k++) {
                    var iso = addDays(X, -k), v = vOf(iso, id), p = hc.indexOf(v);
                    if (k <= 10 && (v === 'N' || v === 'S')) recentTurn = true;
                    if (p >= 0) votes[(p + k) % 5] += Math.pow(2, -k / 3);
                }
                if (!recentTurn || !inSvc(id, X)) return;
                var best = Math.max.apply(null, votes); if (best <= 0) return;
                var pos = (votes.indexOf(best) - hc.indexOf('N') + CYC.indexOf('N') + 10) % 5;
                ph[id] = { pos: pos, score: best }; tot += best;
            });
            cands[tk] = { ph: ph, tot: tot };
        });
        phase = Object.keys(cands).reduce(function (a, k) { return cands[k].tot > cands[a].tot + 1e-9 ? k : a; }, opts.turni);
        phase = cands[phase].ph;
        // più giri da 5 insieme (Area admin, 12/12: gli infermieri hanno 2–3 turnisti per posizione, 2 o più notti):
        // quanti giri lo dicono i turni già scritti, oppure opts.cycles; la posizione nel ciclo è sempre pos % 5
        var K = opts.cycles || 0;
        if (!K) for (var kq = 1; kq <= 35; kq++) { var nq = 0, dq = addDays(X, -kq); ids.forEach(function (id) { if (vOf(dq, id) === 'N') nq++; }); K = Math.max(K, nq); }
        K = K || 1;
        K = Math.max(1, Math.min(K, Math.floor(ids.length / 5) || 1));
        var owner = []; for (var oi = 0; oi < 5 * K; oi++) owner.push(null);
        Object.keys(phase).sort(function (a, b) { return phase[b].score - phase[a].score; }).forEach(function (id) {
            for (var g = 0; g < K; g++) { var slot = phase[id].pos + 5 * g; if (owner[slot] === null) { owner[slot] = id; break; } }
        });
        // inizio del blocco in turno (per i 5 settimane) e ultimo giorno in turno (per la coda dei diurnisti)
        var turnStart = {}, lastTurn = {}, turnDays = {}, diurnoDays = {};
        ids.forEach(function (id) { lastTurn[id] = '0000-01-01'; turnDays[id] = 0; diurnoDays[id] = 0; });
        ids.forEach(function (id) {
            for (var k = 1; k <= 140; k++) { var v = vOf(addDays(X, -k), id); if (v === 'N' || v === 'S') { lastTurn[id] = addDays(X, -k); break; } }
        });
        var freshStart = owner.every(function (o) { return o === null; });
        owner.forEach(function (id, pos) {
            if (id === null) return;
            var s = X;
            for (var k = 1; k <= 70; k++) { var iso = addDays(X, -k), v = vOf(iso, id); if (CYCLE_CODES[v] || v === 'M+N' || isAbs(iso, id)) s = iso; else if (v) break; }
            turnStart[id] = s;
        });
        function queue(at, exclude) {
            var endAt = addDays(at, 34) > last ? last : addDays(at, 34);
            return ids.filter(function (id) { return owner.indexOf(id) < 0 && exclude.indexOf(id) < 0 && canTurn(id, at) && inSvc(id, endAt); }).sort(function (a, b) {
                var absA = absIn(a, at, 35), absB = absIn(b, at, 35);
                if ((absA > 17) !== (absB > 17)) return absA > 17 ? 1 : -1;            // chi è assente per metà blocco aspetta
                if (lastTurn[a] !== lastTurn[b]) return lastTurn[a] < lastTurn[b] ? -1 : 1;   // da più tempo fuori turno
                if (R.eqOp && turnDays[a] !== turnDays[b]) return turnDays[a] - turnDays[b];
                return ids.indexOf(a) - ids.indexOf(b);
            });
        }
        function absIn(id, from, n) { var c = 0; for (var k = 0; k < n; k++) if (isAbs(addDays(from, k), id)) c++; return c; }
        owner.forEach(function (id, pos) {   // posizioni vuote (anno senza turni): entra chi è in testa alla coda
            if (id !== null) return;
            var q = queue(X, []); if (!q.length) return;
            owner[pos] = q[0]; turnStart[q[0]] = freshStart ? addDays(X, -35) : X;
        });

        // ── 3. turnisti dal giorno X: ciclo di 5 giorni, cambio blocco il lunedì del primo giorno del ciclo dopo 5 settimane ──
        var role = {}, swaps = [], entered = {};
        if (input.from) planBlocks();
        else days.forEach(function (iso) {
            role[iso] = {};
            if (iso < X) {   // giorni già compilati: turnista chi ha notti o smonti vicini
                ids.forEach(function (id) {
                    if (!inSvc(id, iso)) { role[iso][id] = 'x'; return; }
                    var own = vOf(iso, id), t = false;
                    if (CYCLE_CODES[own]) { for (var k = -3; k <= 3 && !t; k++) { var v = vOf(addDays(iso, k), id); if (v === 'N' || v === 'S') t = true; } }
                    else if (isAbs(iso, id)) { for (var k2 = -3; k2 <= 3 && !t; k2++) { var v2 = vOf(addDays(iso, k2), id); if (v2 === 'N' || v2 === 'S') t = true; } }
                    role[iso][id] = t ? 't' : 'd';
                });
                return;
            }
            var k = diffDays(iso, X);
            // il turnista non è più in servizio: entra subito il primo della coda
            owner.forEach(function (id, pos) {
                if (id === null || inSvc(id, iso)) return;
                var q = queue(iso, []); lastTurn[id] = addDays(iso, -1);
                owner[pos] = q.length ? q[0] : null;
                if (q.length) { turnStart[q[0]] = iso; entered[q[0]] = iso; swaps.push({ iso: iso, out: id, in: q[0], pos: pos, forced: true }); }
            });
            if (R.blocks && dow(iso) === 1) {
                owner.forEach(function (id, pos) {
                    if (id === null || CYC[(pos + k) % 5] !== CYC[0]) return;
                    if (diffDays(iso, turnStart[id]) < (opts.minBlock || 28)) return;   // minBlock: portale (24/12/2026), vedi motore.js
                    var q = queue(iso, []); if (!q.length) return;
                    var inId = q[0];
                    lastTurn[id] = addDays(iso, -1); owner[pos] = inId; turnStart[inId] = iso; entered[inId] = iso;
                    swaps.push({ iso: iso, out: id, in: inId, pos: pos });
                });
            }
            ids.forEach(function (id) { role[iso][id] = !inSvc(id, iso) ? 'x' : owner.indexOf(id) >= 0 ? 't' : 'd'; });
            owner.forEach(function (id, pos) {
                if (id === null) return;
                var code = CYC[(pos + k) % 5];
                if (isAbs(iso, id)) {
                    if (code === 'M' || code === 'P' || code === 'N') covers.push({ iso: iso, shift: code, absent: id });
                    if (code === 'G') { covers.push({ iso: iso, shift: 'M', absent: id }); covers.push({ iso: iso, shift: 'P', absent: id }); }
                    return;
                }
                if (!empty(iso, id)) return;
                // smonto di una notte non fatta (assente il giorno prima): giornata libera
                if (code === 'S' && isAbs(addDays(iso, -1), id)) { put(iso, id, 'R', { note: 'notte non fatta' }); return; }
                if (code === 'S' && entered[id] === iso) { put(iso, id, 'R', { note: 'entra in turno' }); return; }
                put(iso, id, code);
            });
        });
        // ── 3a. blocchi da turnista attorno a quelli già scritti (27/12/2026, Mat: «Volpini e Ghiotti hanno lo stesso identico turno») ──
        // Ogni notte ha i suoi 5 posti, uno per posizione del ciclo. Prima si mettono nei posti i periodi già scritti, anche
        // quelli dei mesi dopo; poi si riempiono solo i buchi, a blocchi di 5 settimane, scegliendo chi ha fatto meno giorni in turno
        // e ha avuto abbastanza settimane di pausa. Così un posto non viene mai dato due volte.
        function planBlocks() {
            var A0 = addDays(X, -140), N = diffDays(last, A0) + 1, iF = diffDays(X, A0), i, k, q;
            var isoAt = function (i) { return addDays(A0, i); }, codeAt = function (ph, i) { return CYC[(ph + i) % 5]; };
            var iso = [], mon = []; for (i = 0; i < N; i++) { iso.push(isoAt(i)); mon.push(dow(iso[i]) === 1); }
            var y0 = Math.max(0, diffDays(first, A0)), abs = {}, busy = {}, segs = [], small = [];
            ids.forEach(function (id) {
                var cur = null, low = 0; abs[id] = []; busy[id] = [];
                function close() { if (cur) (cur.b - cur.a >= 9 && cur.n ? segs : small).push(cur); cur = null; low = 0; }
                for (i = 0; i < N; i++) {
                    var c = cell(iso[i], id); abs[id].push(!!(c && c.sub)); busy[id].push(!!(c && c.v && !c.sub));
                    if (!c) { close(); continue; }
                    if (c.sub) { if (cur) cur.tail = (cur.tail || 0) + 1; continue; }
                    var p = CYC.indexOf(c.v === 'M+N' ? 'N' : c.v);
                    if (p < 0) { if (++low > 2) close(); continue; }
                    var ph = ((p - i) % 5 + 5) % 5; low = 0;
                    if (cur && cur.ph !== ph) close();
                    if (!cur) cur = { id: id, ph: ph, a: i, b: i, n: 0 };
                    cur.b = i; cur.tail = 0; if (c.v === 'N' || c.v === 'S') cur.n++;
                }
                close();
            });
            // assente alla fine del suo blocco: il posto resta suo fino alle 5 settimane, lo coprono i diurnisti
            segs.forEach(function (s) { if (s.tail) s.b = Math.max(s.b, Math.min(s.b + s.tail, s.a + 34)); });
            segs.sort(function (a, b) { return a.a - b.a || a.b - b.b; });
            var slots = []; for (k = 0; k < K; k++) for (q = 0; q < 5; q++) slots.push({ ph: q, segs: [] });
            segs.forEach(function (s) {
                var best = null; slots.forEach(function (sl) { if (sl.ph !== s.ph) return; var l = sl.segs.length ? sl.segs[sl.segs.length - 1].b : -1; if (l < s.a && (!best || l > best.l)) best = { sl: sl, l: l }; });
                if (best) best.sl.segs.push(s);
            });
            // buchi di ogni posto, tagliati il lunedì in cui il ciclo ricomincia
            var chunks = [];
            slots.forEach(function (sl) {
                var i = iF, list = sl.segs;
                while (i < N) {
                    var inS = null, nx = N; list.forEach(function (s) { if (s.a <= i && s.b >= i) inS = s; else if (s.a > i && s.a < nx) nx = s.a; });
                    if (inS) { i = inS.b + 1; continue; }
                    var prev = null; list.forEach(function (s) { if (s.b < i && s.b >= i - 3) prev = s; });
                    var isCut = function (x) { return mon[x] && codeAt(sl.ph, x) === CYC[0]; }, cuts = [i], x;
                    for (x = i + 1; x < nx; x++) if (isCut(x)) cuts.push(x);
                    if (cuts.length > 1 && !isCut(i) && cuts[1] - i <= 5 && !prev) cuts.splice(1, 1);
                    if (cuts.length > 1 && nx < N && nx - cuts[cuts.length - 1] <= 5) cuts.pop();
                    cuts.forEach(function (a, j) {
                        var b = (j + 1 < cuts.length ? cuts[j + 1] : nx) - 1, ch = { sl: sl, ph: sl.ph, a: a, b: b, before: j ? null : prev, id: null };
                        // blocco già cominciato dal coordinatore: lo finisce chi c'è dentro
                        if (!j && prev && !isCut(a) && b - prev.a + 1 <= 42) ch.keep = prev.id;
                        chunks.push(ch);
                    });
                    i = nx;
                }
            });
            chunks.sort(function (a, b) { return a.a - b.a || a.ph - b.ph; });
            var own = {}; ids.forEach(function (id) { own[id] = segs.concat(small.filter(function (s) { return s.n; })).filter(function (s) { return s.id === id; }); });
            var able = ids.filter(function (id) { return !(ops[ids.indexOf(id)] || {}).trainee; });
            function solo(id, ch) {   // quanto è adatto uno a un blocco, senza guardare gli altri blocchi
                if (ch.keep) return id === ch.keep ? 0 : 5000;
                if (!canTurn(id, iso[ch.a]) || !inSvc(id, iso[ch.b])) return 1e6;
                var ab = 0, bs = 0; for (var i = ch.a; i <= ch.b; i++) { if (abs[id][i]) ab++; else if (busy[id][i]) bs++; }
                // notte di Capodanno: tocca prima a chi non la fa da più tempo (opts.capo = posto in fila di ognuno)
                var cp = 0; if (opts.capo) for (i = ch.a; i <= ch.b; i++) if (iso[i].slice(5) === '12-31' && codeAt(ch.ph, i) === 'N') cp = (opts.capo[id] || 0) * (opts.capoW || 400);
                return cp + bs * 40 + ab * ab * (opts.absW || 0.25) + (ab * 2 > ch.b - ch.a + 1 ? 400 : 0);
            }
            chunks.forEach(function (ch) { ch.c = {}; able.forEach(function (id) { ch.c[id] = solo(id, ch); }); });
            // festivi infrasettimanali: lavorati (w) e possibili (a) di ognuno, con i turni scritti, i blocchi e, da diurnista, 5 su 6
            var fi = []; if (R.eqFest) for (i = y0; i < N; i++) if (fest(iso[i]) && dow(iso[i]) !== 0 && iso[i].slice(0, 4) === iso[iF].slice(0, 4)) fi.push(i);
            function festGap(id, L) {
                var w = 0, a = 0; fi.forEach(function (i) {
                    if (abs[id][i] || !inSvc(id, iso[i])) return; a++;
                    if (busy[id][i]) { if (WORK[vOf(iso[i], id)]) w++; return; }
                    var c = null; L.forEach(function (s) { if (s.a <= i && s.b >= i) c = s; }); w += c ? (codeAt(c.ph, i) === 'R' ? 0 : 1) : 5 / 6;
                });
                return w - a * 0.82;
            }
            function load(id) {   // giorni in turno nell'anno e pause fra un blocco e l'altro
                var L = own[id].concat(chunks.filter(function (c) { return c.id === id; })).sort(function (a, b) { return a.a - b.a; }), t = 0, s = 0, st = 0;
                for (var j = 0; j < L.length; j++) {
                    if (!j || L[j].a - L[j - 1].b > 7) st = L[j].a; else if (L[j].c && L[j].b - st > 39) s += (L[j].b - st - 39) * (opts.longW || 20);   // blocchi attaccati: più di 5 settimane di fila
                    t += Math.max(0, L[j].b - Math.max(L[j].a, y0) + 1); if (L[j].c) s += L[j].c[id];
                    if (j && (L[j].c || L[j - 1].c)) { var g = L[j].a - L[j - 1].b - 1; if (g < 0) s += 1e5; else if (g < 1 && (L[j].keep || L[j - 1].keep) && L[j].ph === L[j - 1].ph) s += 0; else if (g < 24) s += (24 - g) * (24 - g) + (g < 7 ? (opts.pause === undefined ? 3000 : opts.pause) : 0); }
                }
                var fg = fi.length ? festGap(id, L) : 0;
                return s + t * t * 0.02 + fg * fg * (opts.festW === undefined ? 100 : opts.festW);
            }
            chunks.forEach(function (ch) {
                var best = null; able.forEach(function (id) { var a = load(id); ch.id = id; var d = load(id) - a; ch.id = null; if (best === null || d < best.d - 1e-9) best = { id: id, d: d }; });
                ch.id = best && best.d < 9e4 ? best.id : null;
            });
            for (var pass = 0; pass < 12; pass++) {
                var moved = false;
                chunks.forEach(function (ch, ci) {
                    able.forEach(function (id) { if (id === ch.id) return; var old = ch.id, a = load(id) + (old ? load(old) : 1e5); ch.id = id; var b = load(id) + (old ? load(old) : 0); if (b < a - 1e-6) moved = true; else ch.id = old; });
                    for (var j = ci + 1; j < chunks.length; j++) { var o = chunks[j], u = ch.id, v = o.id; if (!u || !v || u === v) continue; var a2 = load(u) + load(v); ch.id = v; o.id = u; if (load(u) + load(v) < a2 - 1e-6) moved = true; else { ch.id = u; o.id = v; } }
                });
                if (!moved) break;
            }
            days.forEach(function (d) {   // gli altri giorni: turnista chi ha notti o smonti vicini
                role[d] = {}; ids.forEach(function (id) {
                    if (!inSvc(id, d)) { role[d][id] = 'x'; return; }
                    var t = false; if (CYCLE_CODES[vOf(d, id)] || isAbs(d, id)) for (var k = -3; k <= 3 && !t; k++) { var v = vOf(addDays(d, k), id); if (v === 'N' || v === 'S') t = true; }
                    role[d][id] = t ? 't' : 'd';
                });
            });
            segs.concat(chunks).forEach(function (s) {
                if (!s.id) return;
                for (var i = Math.max(s.a, y0); i <= s.b; i++) {
                    var d = iso[i], code = codeAt(s.ph, i); if (!role[d] || !inSvc(s.id, d)) continue; role[d][s.id] = 't';
                    if (i < iF) continue;
                    if (isAbs(d, s.id)) { if (code === 'M' || code === 'P' || code === 'N') covers.push({ iso: d, shift: code, absent: s.id }); continue; }
                    if (!s.c || !empty(d, s.id)) continue;
                    if (code === 'S' && (isAbs(addDays(d, -1), s.id) || (i === s.a && !s.keep))) { put(d, s.id, 'R', { note: 'entra in turno' }); continue; }
                    put(d, s.id, code);
                }
            });
            covers.sort(function (a, b) { return a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0; });
            slots.forEach(function (sl) { var L = sl.segs.concat(chunks.filter(function (c) { return c.sl === sl && c.id; })).sort(function (a, b) { return a.a - b.a; }); L.forEach(function (s, j) { if (j && s.c && s.id !== L[j - 1].id) swaps.push({ iso: iso[s.a], out: L[j - 1].id, in: s.id, pos: s.ph }); }); });
            swaps.sort(function (a, b) { return a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0; });
        }
        days.forEach(function (iso) { ids.forEach(function (id) { if (role[iso][id] === 't') turnDays[id]++; else if (role[iso][id] === 'd') diurnoDays[id]++; }); });
        // ── 3b. turnisti a 12 h: G › N › S › R › R fa 24 h ogni 5 giorni (33 h 36 a settimana). Per arrivare
        // a 36 h manca un turno di giorno (12 h) ogni 35 giorni in turno: va sul secondo riposo del ciclo
        // (mai il giorno dopo lo smonto), nel giorno in cui ci sono meno diurnisti disponibili.
        if (opts.turni === '12h') {
            var extraG = {};
            var availD = function (iso) { var n = 0; ids.forEach(function (x) { if (role[iso][x] === 'd' && inSvc(x, iso) && !isAbs(iso, x)) n++; }); return n; };
            ids.forEach(function (id) {
                var blocks = [], cur = null;
                days.forEach(function (iso) { if (iso >= X && role[iso][id] === 't') { if (!cur) { cur = []; blocks.push(cur); } cur.push(iso); } else cur = null; });
                blocks.forEach(function (b) {
                    var n = Math.round(b.length / 35); if (!n) return;
                    var cands = b.filter(function (iso) { var c = G[iso][id]; return c && c.gen && c.v === 'R' && vOf(addDays(iso, -1), id) === 'R' && vOf(addDays(iso, 1), id) === 'G' && !isAbs(iso, id); });
                    for (var part = 0; part < n; part++) {
                        var lo = b[Math.floor(part * b.length / n)], hi = b[Math.floor((part + 1) * b.length / n) - 1], best = null, bestS = Infinity;
                        cands.forEach(function (iso) {
                            if (iso < lo || iso > hi) return;
                            var g = dow(iso), sc = availD(iso) * 10 + (extraG[iso] || 0) * 100 + (g === 0 || g === 6 || fest(iso) ? -3 : 0);
                            if (sc < bestS) { bestS = sc; best = iso; }
                        });
                        if (best) { put(best, id, 'G', { note: 'turno in più per le 36 h' }); extraG[best] = (extraG[best] || 0) + 1; }
                    }
                });
            });
        }
        function coverName(iso, shift) { var c = covers.filter(function (x) { return x.iso === iso && x.shift === shift && !x.done; })[0]; if (c) { c.done = true; return nameOf[c.absent]; } return ''; }

        // ── 4. diurnisti, settimana per settimana ──
        var st = {};
        ids.forEach(function (id) { st[id] = { wkRest: 0, festWork: 0, festAv: 0, m: 0, p: 0, extraN: 0, lastExtraN: '0000-01-01', debt: 0, sunFree: 0 }; });
        // in affiancamento (o.trainee): non è ancora effettivo, non conta nella copertura, non fa notti, blocchi né reperibilità
        var trainee = {}; ops.forEach(function (o) { if (o.trainee) trainee[o.id] = true; });
        function countShift(iso, test) { var n = 0; ids.forEach(function (id) { if (!trainee[id] && !isAbs(iso, id) && test(vOf(iso, id))) n++; }); return n; }
        function credit(iso, id) {
            var c = cell(iso, id); if (!c) return 0;
            if (c.sub) return model.contractDow.indexOf(dow(iso)) >= 0 ? model.dayMin : 0;
            return codeMinutes(c.v, opts.model, opts.turni);
        }
        function mean(f) { var s = 0; ids.forEach(function (id) { s += f(id); }); return s / ids.length; }
        function runBefore(id, iso) { var n = 0; for (var k = 1; k <= 7; k++) { var d = addDays(iso, -k), v = vOf(d, id); if (WORK[v] && !isAbs(d, id)) n++; else break; } return n; }

        for (var ws = mondayOf(first); ws <= last; ws = addDays(ws, 7)) {
            var wk = []; for (var j = 0; j < 7; j++) wk.push(addDays(ws, j));
            // 4a. notti: la seconda notte (modello a 2) o la notte di un turnista assente
            wk.forEach(function (iso) {
                if (!G[iso]) return;
                var need = opts.nights - countShift(iso, isN), guard = 0;
                while (need > 0 && guard++ < 4) {
                    var next = addDays(iso, 1), after = addDays(iso, 2);
                    var cands = ids.filter(function (id) {
                        if (role[iso][id] !== 'd' || !empty(iso, id) || trainee[id]) return false;
                        if (G[next] && !empty(next, id)) return false;
                        // dopo la notte sempre smonto e riposo: il giorno dopo lo smonto non può essere già di lavoro
                        if (G[after] && !empty(after, id) && WORK[vOf(after, id)] && !isAbs(after, id)) return false;
                        var pv = vOf(addDays(iso, -1), id); if (pv === 'N' || pv === 'S' || pv === 'M+N') return false;
                        return true;
                    }).sort(function (a, b) {
                        // notte + smonto non devono portare a 7 giorni di lavoro di fila
                        var ra = (diffDays(iso, st[a].lastExtraN) < 5 ? 100 : 0) + (runBefore(a, iso) + 2 > 6 ? 1000 : 0), rb = (diffDays(iso, st[b].lastExtraN) < 5 ? 100 : 0) + (runBefore(b, iso) + 2 > 6 ? 1000 : 0);
                        return (ra + st[a].extraN) - (rb + st[b].extraN) || ids.indexOf(a) - ids.indexOf(b);
                    });
                    if (!cands.length) break;
                    var who = cands[0], cn = coverName(iso, 'N');
                    put(iso, who, 'N', { cov: cn || (opts.nights > 1 ? '2ª notte' : '') });
                    if (G[next]) put(next, who, 'S');
                    if (G[after] && empty(after, who)) put(after, who, 'r', { note: 'riposo dopo la notte' });
                    st[who].extraN++; st[who].lastExtraN = iso; need--;
                }
            });

            // 4b. riposi: quanti giorni deve lavorare ognuno per arrivare a 36 h
            var people = [];
            ids.forEach(function (id) {
                var free = [], credits = 0, nd = 0;
                wk.forEach(function (iso, j) {
                    var r = G[iso] ? role[iso][id] : (role[first] && role[first][id]) || 'd';
                    if (r !== 'd') return;
                    nd++;
                    if (G[iso] && empty(iso, id)) free.push(j); else credits += credit(iso, id);
                });
                if (!free.length) return;
                var target = WEEK_MIN * nd / 7 + st[id].debt;
                var needWork = Math.max(0, Math.min(free.length, Math.round((target - credits) / model.dayMin)));
                // giorni prima della settimana lavorati di fila (per non superare 6)
                var streak = 0; for (var k = 1; k <= 7; k++) { var v = vOf(addDays(ws, -k), id); if (WORK[v] && !isAbs(addDays(ws, -k), id)) streak++; else break; }
                // settimana intera da diurnista, senza assenze: riposi fissi del modello (6 h = 1, 7 h 12 = 2)
                var pure = nd === 7 && free.length === 7;
                // la settimana prima dell'ingresso in turno (P › M › N › S già scritti) può avere un riposo in più
                var nx = addDays(ws, 7), entering = !!(G[nx] && role[nx] && role[nx][id] === 't');
                // riposo spostato la settimana prima (ore in più): questa settimana si recupera con un riposo in più
                var recover = pure && R.moveRest && st[id].debt <= -model.dayMin / 2;
                // Area admin (Mat 12/12, «riposo extra ±7»): chi è rimasto indietro di un giorno (di solito la settimana
                // prima dell'ingresso in turno, che ha un riposo in più) lo recupera con un riposo in meno; chi è avanti ne ha uno in più
                var owe = pure && !recover && R.balance && st[id].debt >= model.dayMin * 0.75 && model.rests > 0;
                var ahead = pure && !recover && R.balance && st[id].debt <= -model.dayMin * 0.75;
                people.push({ id: id, free: free, restN: pure ? model.rests + (recover || ahead ? 1 : 0) - (owe ? 1 : 0) : free.length - needWork, pure: pure, recover: recover || owe || ahead, entering: entering, streak: streak, options: [], target: pure ? WEEK_MIN + (recover || owe || ahead ? st[id].debt : 0) : target, nd: nd });
            });
            var needDay = wk.map(function (iso) {
                if (!G[iso]) return { m: 0, p: 0 };
                return { m: Math.max(0, opts.covM - countShift(iso, isM)), p: Math.max(0, opts.covP - countShift(iso, isP)) };
            });
            var wkMean = mean(function (id) { return st[id].wkRest; }), satMean = mean(function (id) { return st[id].satRest || 0; }), sunRMean = mean(function (id) { return st[id].sunRest || 0; }), festRate = (function () { var w = 0, a = 0; ids.forEach(function (id) { w += st[id].festWork; a += st[id].festAv; }); return a ? w / a : 0; })(), sunMean = mean(function (id) { return st[id].sunFree; });
            people.forEach(function (pp) {
                // un riposo in più o in meno si può (le ore si recuperano la settimana dopo), ma costa
                // settimana intera: un riposo in più solo se serve a non fare più di 6 giorni di fila (es. l'ingresso in turno)
                // regola "riposo spostato": settimana intera con un riposo in meno, solo se serve a chiudere un buco (costa più di
                // ogni altra scelta, meno di un turno scoperto); il riposo torna la settimana dopo
                (pp.pure ? [pp.restN, pp.restN + 1].concat(R.moveRest && pp.restN > 1 ? [pp.restN - 1] : []) : [pp.restN, pp.restN + 1, pp.restN - 1, pp.restN + 2]).forEach(function (k) {
                    if (k < 0 || k > pp.free.length) return;
                    combos(pp.free, k).forEach(function (set) { var own = ownScore(pp, set); if (pp.pure && k > pp.restN && own > -300 && !pp.entering) return; pp.options.push({ set: set, own: own - (pp.pure ? (k < pp.restN ? 600 : 250) : 150) * Math.abs(k - pp.restN) }); });
                });
                if (!pp.options.length) pp.options.push({ set: [], own: 0 });
                pp.pick = pp.options.reduce(function (a, b) { return b.own > a.own ? b : a; });
            });
            function ownScore(pp, set) {
                var s = 0, id = pp.id;
                set.forEach(function (j) {
                    var iso = wk[j], g = dow(iso);
                    if (R.weekendRest && (g === 0 || g === 6 || (R.friRest && g === 5))) s += 6 * (R.eqOp ? Math.max(0.2, 1 + 0.5 * (g === 6 ? satMean - (st[id].satRest || 0) : g === 0 ? sunRMean - (st[id].sunRest || 0) : wkMean - st[id].wkRest)) : 1);   // 15/12/2026 (Mat): sabati e domeniche equi ognuno per conto suo
                    if (R.sunEq && g === 0) s += 12 * Math.max(-2, Math.min(2, sunMean - st[id].sunFree));   // domeniche libere uguali (Area admin)
                    if (R.noFestRest && g !== 0 && hol[dateOf(iso).getMonth() + '-' + dateOf(iso).getDate()]) s -= 60;   // Area admin (Mat): mai il riposo del diurnista sul festivo
                    else if (R.eqFest && fest(iso)) s += 3 * Math.max(0.2, 1 + 0.5 * (st[id].festWork - festRate * st[id].festAv));   // 13/12/2026 (Mat): festivi equi solo tra chi è disponibile
                    var pv = vOf(addDays(iso, -1), id); if (pv === 'S') s += 10;
                });
                if (set.length >= 2 && R.attach !== false) { for (var a = 1; a < set.length; a++) if (set[a] === set[a - 1] + 1) s += 4; }   // attach: false = i riposi possono stare divisi (27/12/2026)
                // massimo 6 giorni di lavoro di fila
                var run = pp.streak, worst = 0;
                for (var j = 0; j < 7; j++) {
                    var iso = wk[j], isRest = set.indexOf(j) >= 0 || (pp.free.indexOf(j) < 0 && (!WORK[vOf(iso, id)] || isAbs(iso, id)));
                    run = isRest ? 0 : run + 1; worst = Math.max(worst, run);
                }
                // e i giorni già scritti della settimana dopo (es. l'ingresso in turno: P › M › N › S)
                if (run > 0) for (var q = 7; q < 14; q++) { var fi = addDays(ws, q), fv = vOf(fi, id); if (WORK[fv] && !isAbs(fi, id)) { run++; worst = Math.max(worst, run); } else break; }
                var mx = opts.maxRun || 6; if (worst > mx) s -= 3000 * (worst - mx);
                // Area admin (12/12): guarda avanti fino all'ingresso nel prossimo blocco da turnista. Con un riposo a settimana
                // e al massimo mx giorni di fila, il riposo dell'ultima settimana deve cadere abbastanza tardi (P › M › N › S
                // dopo): se da qui non ci si arriva, quella settimana avrà un riposo in più e 6 ore in meno. Meglio spostarlo ora.
                if (opts.lookAhead && model.rests === 1 && !pp.entering) {
                    var lr = -1 - pp.streak;
                    for (var j2 = 0; j2 < 7; j2++) { var iso2 = wk[j2]; if (set.indexOf(j2) >= 0 || (pp.free.indexOf(j2) < 0 && (!WORK[vOf(iso2, id)] || isAbs(iso2, id)))) lr = j2; }
                    var B = -1; for (var q2 = 7; q2 <= 56; q2++) { var fi2 = addDays(ws, q2); if (!G[fi2]) break; if (role[fi2] && role[fi2][id] === 't') { B = q2; break; } if (isAbs(fi2, id)) break; }
                    if (B > 7) { var rr = lr, okA = true;
                        for (var w2 = 7; w2 < B; w2 += 7) { rr = Math.min(w2 + 6, rr + mx + 1); if (rr < w2) { okA = false; break; } }
                        if (okA && B - rr - 1 + 4 > mx) okA = false;
                        if (!okA) s -= 400; }
                }   // regola fissa: prima dei buchi di copertura (Area admin: 7 con la necessità «Max 7 giorni senza riposo»)
                return s;
            }
            function coverageScore() {
                var s = 0, cnt = [];
                for (var j = 0; j < 7; j++) {
                    var need = needDay[j].m + needDay[j].p, have = 0;
                    people.forEach(function (pp) { if (!trainee[pp.id] && pp.free.indexOf(j) >= 0 && pp.pick.set.indexOf(j) < 0) have++; });
                    s -= 1000 * Math.max(0, need - have);
                    if (G[wk[j]]) cnt.push(have - need);
                }
                if (cnt.length) { var mu = cnt.reduce(function (a, b) { return a + b; }, 0) / cnt.length; cnt.forEach(function (c) { s -= 2 * (c - mu) * (c - mu); }); }
                // riposi divisi fra venerdì, sabato e domenica: non tutti la domenica
                if (R.friRest) {
                    var fss = [4, 5, 6].filter(function (j) { return !!G[wk[j]]; }).map(function (j) { var n = 0; people.forEach(function (pp) { if (pp.pick.set.indexOf(j) >= 0) n++; }); return n; });
                    if (fss.length > 1) { var mf = fss.reduce(function (a, b) { return a + b; }, 0) / fss.length; fss.forEach(function (n) { s -= FRI_W * (n - mf) * (n - mf); }); }
                }
                return s;
            }
            for (var pass = 0; pass < 4; pass++) {
                people.forEach(function (pp) {
                    var best = pp.pick, bestS = -Infinity;
                    pp.options.forEach(function (o) { pp.pick = o; var sc = o.own + coverageScore(); if (sc > bestS + 1e-9) { bestS = sc; best = o; } });
                    pp.pick = best;
                });
            }
            // se resta un buco, prova a spostare i riposi di due persone insieme (es. uno lavora il giovedì
            // così l'altro può spostare lì il riposo della domenica): da soli nessuno dei due lo farebbe
            function missing() { var n = 0; for (var j = 0; j < 7; j++) { var have = 0; people.forEach(function (pp) { if (!trainee[pp.id] && pp.free.indexOf(j) >= 0 && pp.pick.set.indexOf(j) < 0) have++; }); n += Math.max(0, needDay[j].m + needDay[j].p - have); } return n; }
            for (var round = 0; round < 3 && missing() > 0; round++) {
                var improved = false;
                for (var ia = 0; ia < people.length; ia++) for (var ib = ia + 1; ib < people.length; ib++) {
                    var A = people[ia], B = people[ib], a0 = A.pick, b0 = B.pick, bestA = a0, bestB = b0;
                    var bestS = a0.own + b0.own + coverageScore();
                    A.options.forEach(function (oa) { A.pick = oa; B.options.forEach(function (ob) { B.pick = ob; var sc = oa.own + ob.own + coverageScore(); if (sc > bestS + 1e-9) { bestS = sc; bestA = oa; bestB = ob; } }); });
                    A.pick = bestA; B.pick = bestB;
                    if (bestA !== a0 || bestB !== b0) improved = true;
                }
                if (!improved) break;
            }
            people.forEach(function (pp) { pp.pick.set.forEach(function (j) { put(wk[j], pp.id, 'r'); }); });

            // 4c. mattina o pomeriggio per ogni giorno di lavoro
            wk.forEach(function (iso, j) {
                if (!G[iso]) return;
                var W = people.filter(function (pp) { return pp.free.indexOf(j) >= 0 && empty(iso, pp.id); }).map(function (pp) { return pp.id; });
                if (!W.length) return;
                var curM = countShift(iso, isM), curP = countShift(iso, isP);
                var needM = Math.max(0, opts.covM - curM), needP = Math.max(0, opts.covP - curP);
                var pref = {};
                W.forEach(function (id) {
                    var s = 0, nv = vOf(addDays(iso, 1), id), pv = vOf(addDays(iso, -1), id), pAbs = isAbs(addDays(iso, -1), id);
                    var nextRest = REST[nv] || (G[addDays(iso, 1)] && people.some(function (pp) { return pp.id === id && pp.pick.set.indexOf(j + 1) >= 0; }));
                    if (R.mBeforeRest && nextRest) s += R.altMP ? 12 : 6;
                    if (R.mBeforeRest && (REST[pv] || pAbs)) s -= R.altMP ? 12 : 6;
                    if (R.altMP) { if (pv === 'p' || pv === 'P') s += 4; else if (pv === 'm' || pv === 'M') s -= 4; }
                    else if (pv === 'p' || pv === 'P') s -= opts.model === '6h' ? 1 : 3;
                    if (nv === 'm' || nv === 'M') s += 2;
                    if (R.eqOp) s += 0.4 * (st[id].p - st[id].m);
                    pref[id] = s;
                });
                W.forEach(function (id) { if (!trainee[id]) return; var c = pref[id] >= 0 ? 'm' : 'p'; put(iso, id, c); st[id][c]++; });
                W = W.filter(function (id) { return !trainee[id]; }); if (!W.length) return;
                var sorted = W.slice().sort(function (a, b) { return pref[b] - pref[a]; }), best = 0, bestS = Infinity;
                for (var t = 0; t <= W.length; t++) {
                    var pen = 1000 * (Math.max(0, needM - t) + Math.max(0, needP - (W.length - t))) + 3 * Math.abs((curM + t) - (curP + W.length - t));
                    for (var q = 0; q < t; q++) pen -= pref[sorted[q]];
                    if (pen < bestS) { bestS = pen; best = t; }
                }
                sorted.forEach(function (id, q) {
                    var code = q < best ? 'm' : 'p'; put(iso, id, code); st[id][code]++;
                });
                ['M', 'P'].forEach(function (sh) {
                    var cn; while ((cn = coverName(iso, sh))) {
                        var who = sorted.filter(function (id) { return vOf(iso, id) === sh.toLowerCase() && !G[iso][id].cov; })[0];
                        if (!who) break; G[iso][who].cov = cn;
                    }
                });
            });
            // ore mancanti o in più: si recuperano la settimana dopo (al massimo un giorno)
            people.forEach(function (pp) {
                var done = 0;
                wk.forEach(function (iso) { var r = G[iso] ? role[iso][pp.id] : 'd'; if (r === 'd') done += credit(iso, pp.id); });
                st[pp.id].debt = Math.max(-model.dayMin, Math.min(model.dayMin, pp.target - done));
            });
            // statistiche per l'equità delle settimane dopo
            wk.forEach(function (iso) {
                if (!G[iso]) return;
                var g = dow(iso);
                ids.forEach(function (id) {
                    var v = vOf(iso, id), a = isAbs(iso, id);
                    if ((g === 0 || g === 6) && (REST[v] || a)) { st[id].wkRest++; if (g === 6) st[id].satRest = (st[id].satRest || 0) + 1; else st[id].sunRest = (st[id].sunRest || 0) + 1; }
                    if (g === 0 && (REST[v] || a)) st[id].sunFree++;   // lo smonto di domenica non è domenica libera (Mat)
                    // 13/12/2026 (Mat): i festivi si confrontano solo sui giorni in cui uno era disponibile (non in ferie, permesso,
                    // malattia…): chi sceglie di stare a casa non viene compensato con altri festivi, chi ha lavorato non è penalizzato
                    if (fest(iso) && !a) { st[id].festAv++; if (WORK[v]) st[id].festWork++; }
                });
            });
        }
        covers.forEach(function (c) { if (!c.done) issues.push({ kind: 'buco', iso: c.iso, text: 'Nessuno disponibile per coprire ' + shiftName(c.shift) + ' di ' + nameOf[c.absent] }); });

        // ── 5. reperibilità ──
        var rep = {}, repFixed = {}, repSt = {};
        ids.forEach(function (id) { repSt[id] = { n: 0, fest: 0, last: '0000-01-01', el: 0, elF: 0 }; });
        Object.keys(input.histRep || {}).sort().forEach(function (iso) {
            var id = input.histRep[iso]; if (!repSt[id]) return;
            if (iso < first) { if (iso > repSt[id].last) repSt[id].last = iso; return; }
            if (iso > last) return;
            rep[iso] = id; repFixed[iso] = true;
        });
        days.forEach(function (iso) {
            ids.forEach(function (id) { if (canRep(id, iso)) { repSt[id].el++; if (fest(iso)) repSt[id].elF++; } });
            if (rep[iso]) { var id0 = rep[iso]; repSt[id0].n++; if (fest(iso)) repSt[id0].fest++; repSt[id0].last = iso; return; }
            var pick = chooseRep(iso, []); if (!pick) { issues.push({ kind: 'rep', iso: iso, text: 'Nessun reperibile possibile' }); return; }
            rep[iso] = pick.id;
            if (!pick.gapOk) issues.push({ kind: 'rep', iso: iso, text: 'Reperibilità ravvicinata per ' + nameOf[pick.id] });
            if (pick.bad) issues.push({ kind: 'rep', iso: iso, text: nameOf[pick.id] + ' è reperibile ma il giorno dopo non fa il pomeriggio' });
            repSt[pick.id].n++; if (fest(iso)) repSt[pick.id].fest++; repSt[pick.id].last = iso;
        });
        function chooseRep(iso, exclude) {
            var nx = addDays(iso, 1), gap = R.repGap ? opts.repGapDays : 1, f = fest(iso);
            function ok(id) { return exclude.indexOf(id) < 0 && canRep(id, iso) && inSvc(id, nx) && !isAbs(iso, id) && !isAbs(nx, id); }
            function rate(id) { return repSt[id].n / Math.max(1, repSt[id].el); }
            function rateF(id) { return repSt[id].fest / Math.max(1, repSt[id].elF); }
            // prima chi finisce verso le 13 (mattina), poi chi è di pomeriggio o di giorno (12 h), poi gli altri;
            // ma una reperibilità non ravvicinata conta di più del turno
            var tierOf = function (v) { return v === 'M' || v === 'm' || v === 'M+N' ? 0 : isP(v) ? 1 : v && v !== 'N' && v !== 'S' && !REST[v] ? 2 : -1; };
            var c = ids.filter(function (id) { return ok(id) && tierOf(vOf(iso, id)) >= 0; });
            if (!c.length) return null;
            // il giorno dopo la reperibilità (fino alle 13) si lavora: il turnista fa la notte o il pomeriggio, il diurnista il pomeriggio; mai un riposo
            c = c.map(function (id) { var nv = vOf(nx, id); return { id: id, tier: tierOf(vOf(iso, id)), gapOk: diffDays(iso, repSt[id].last) >= gap, turn: role[iso] && role[iso][id] === 't' && vOf(iso, id) === 'M', next: !nv || REST[nv] ? 0 : (repNextOk(nv) ? 2 : 1) }; });
            c.sort(cmp);
            // regola fissa: il giorno dopo pomeriggio (o notte). Se nessuno lo fa già, un diurnista di mattina
            // il giorno dopo scambia con un collega di pomeriggio; solo se non si può resta com'era, segnalato
            if (!G[nx]) return c[0];   // il giorno dopo è fuori dall'anno generato
            var good = c.filter(function (x) { return x.next === 2; });
            if (good.length && good[0].gapOk) return good[0];
            // con lo scambio si trova anche una reperibilità non ravvicinata
            var sw = tryFix(function (x) { return x.gapOk; }, true); if (sw) return sw;
            if (good.length) return good[0];
            sw = tryFix(function () { return true; }, true) || tryFix(function () { return true; }, false); if (sw) return sw;
            // altrimenti meglio un riposo il giorno dopo (libero fino alle 13) che una mattina
            c.sort(function (a, b) { return a.next !== b.next ? a.next - b.next : cmp(a, b); });
            c[0].bad = true;
            return c[0];
            function tryFix(test, swapOnly) {
                for (var i = 0; i < c.length; i++) {
                    if (c[i].next !== 1 || !test(c[i])) continue;
                    var fx = repNextFix(G, ids, nx, c[i].id, countShift, opts.covM, opts.covP, swapOnly); if (!fx) continue;
                    fx.forEach(function (f) { G[nx][f.id] = f.cell; });
                    c[i].next = 2; return c[i];
                }
                return null;
            }
            function cmp(a, b) {
                if ((a.next > 0) !== (b.next > 0)) return a.next > 0 ? -1 : 1;
                if (a.gapOk !== b.gapOk) return a.gapOk ? -1 : 1;
                // domeniche e festivi: se uno ne ha già almeno uno in più, conta l'equità prima del turno
                if (R.eqRep && f && Math.abs(rateF(a.id) - rateF(b.id)) * Math.max(repSt[a.id].elF, repSt[b.id].elF) >= 1) return rateF(a.id) - rateF(b.id);
                if (a.tier !== b.tier) return a.tier - b.tier;
                // ciclo M › P › N: la reperibilità va al turnista di mattina, che il giorno dopo fa il pomeriggio
                // (a rotazione tocca a tutti i turnisti; se uno ne ha già troppe rispetto agli altri passa a chi ne ha meno)
                if (opts.turni === 'mpnsr' && a.turn !== b.turn && (!R.eqRep || Math.abs(repSt[a.id].n / Math.max(1, repSt[a.id].el) - repSt[b.id].n / Math.max(1, repSt[b.id].el)) * repSt[a.id].el < 2.5)) return a.turn ? -1 : 1;
                if (a.next !== b.next) return b.next - a.next;
                if (!R.eqRep && a.turn !== b.turn) return a.turn ? -1 : 1;
                if (R.eqRep) {
                    if (f && Math.abs(rateF(a.id) - rateF(b.id)) > 1e-9) return rateF(a.id) - rateF(b.id);
                    if (Math.abs(rate(a.id) - rate(b.id)) > 1e-9) return rate(a.id) - rate(b.id);
                }
                if (a.turn !== b.turn) return a.turn ? -1 : 1;
                return diffDays(iso, repSt[b.id].last) - diffDays(iso, repSt[a.id].last);
            }
        }

        var plan = {
            v: 1, engine: ENGINE, year: Y, opts: opts, generatedAt: new Date().toISOString(), firstGenerated: X,
            ops: ops.map(function (o) { return { id: o.id, name: o.name, from: o.from || '', to: o.to || '', turnFrom: o.turnFrom || '', repFrom: o.repFrom || '', added: !!o.added }; }), holidays: hol,
            cells: G, role: role, rep: rep, repFixed: repFixed, swaps: swaps, issues: issues, requests: {}
        };
        return plan;
    }
    function mergeOpts(o) {
        o = o || {};
        var r = Object.assign({}, DEFAULT_OPTS, o);
        r.rules = Object.assign({}, DEFAULT_OPTS.rules, o.rules || {});
        if (!MODELS[r.model]) r.model = '7h12';
        if (!TURNI[r.turni]) r.turni = 'pmnsr';
        r.nights = r.nights === 2 ? 2 : 1;
        return r;
    }
    function combos(arr, k) {
        var out = [];
        if (k <= 0) return [[]];
        if (k >= arr.length) return [arr.slice()];
        (function rec(start, acc) {
            if (acc.length === k) { out.push(acc.slice()); return; }
            for (var i = start; i < arr.length; i++) { acc.push(arr[i]); rec(i + 1, acc); acc.pop(); }
        })(0, []);
        return out;
    }
    function shiftName(s) { return { M: 'la mattina', P: 'il pomeriggio', N: 'la notte', m: 'la mattina', p: 'il pomeriggio' }[s] || s; }

    // ── controlli e statistiche su un piano ──
    function analyze(plan) {
        var opts = mergeOpts(plan.opts), ids = plan.ops.map(function (o) { return o.id; }), G = plan.cells, hol = plan.holidays || {};
        var days = Object.keys(G).sort(), nameOf = {}; plan.ops.forEach(function (o) { nameOf[o.id] = o.name; });
        var model = MODELS[opts.model];
        function fest(iso) { var dt = dateOf(iso); return dt.getDay() === 0 || !!hol[dt.getMonth() + '-' + dt.getDate()]; }
        function c(iso, id) { return (G[iso] && G[iso][id]) || null; }
        function v(iso, id) { var x = c(iso, id); return x && !x.sub ? x.v : ''; }
        var stats = {}, holes = [], warns = [];
        ids.forEach(function (id) { stats[id] = { min: 0, nights: 0, fest: 0, wkRest: 0, rep: 0, repFest: 0, turnDays: 0, dDays: 0, m: 0, p: 0, cov: 0, abs: 0, weeks: {} }; });
        days.forEach(function (iso, i) {
            var g = dow(iso), wkKey = mondayOf(iso);
            var cnt = { M: 0, P: 0, N: 0 };
            ids.forEach(function (id) {
                var x = c(iso, id), s = stats[id];
                if (!x || x.off) return;
                var min = 0;
                if (x.sub) { s.abs++; if (model.contractDow.indexOf(g) >= 0) min = model.dayMin; if ((g === 0 || g === 6)) s.wkRest++; }
                else {
                    min = codeMinutes(x.v, opts.model, opts.turni);
                    if (isM(x.v)) cnt.M++; if (isP(x.v)) cnt.P++; if (isN(x.v)) { cnt.N++; s.nights++; }
                    if (x.v === 'm') s.m++; if (x.v === 'p') s.p++;
                    if (WORK[x.v] && fest(iso)) s.fest++;
                    if (REST[x.v] && (g === 0 || g === 6)) s.wkRest++;
                    if (x.cov) s.cov++;
                }
                s.min += min; s.weeks[wkKey] = (s.weeks[wkKey] || 0) + min;
                if (plan.role[iso] && plan.role[iso][id] === 't') s.turnDays++; else s.dDays++;
                // regole sulla persona
                var nx = days[i + 1];
                if (nx && (x.v === 'N' || x.v === 'M+N') && !x.sub) { var y = c(nx, id); if (y && !y.sub && y.v !== 'S') warns.push({ iso: nx, id: id, text: nameOf[id] + ': dopo la notte manca lo smonto' }); }
                if (nx && x.v === 'S') { var z = c(nx, id); if (z && !z.sub && WORK[z.v] && z.v !== 'P' && z.v !== 'p') warns.push({ iso: nx, id: id, text: nameOf[id] + ': lavora di mattina il giorno dopo lo smonto' }); }
            });
            var pre = ids.every(function (id) { var x = c(iso, id); return x && (x.off || (x.fixed && !x.req && !x.manual)); });
            if (cnt.M < opts.covM) holes.push({ iso: iso, shift: 'M', have: cnt.M, need: opts.covM, pre: pre });
            if (cnt.P < opts.covP) holes.push({ iso: iso, shift: 'P', have: cnt.P, need: opts.covP, pre: pre });
            if (cnt.N < opts.nights) holes.push({ iso: iso, shift: 'N', have: cnt.N, need: opts.nights, pre: pre });
        });
        // quante persone in ferie nello stesso giorno
        if (opts.rules.maxFerie) days.forEach(function (iso) {
            var who = ids.filter(function (id) { var x = c(iso, id); return x && FERIE_SUB[x.sub]; });
            if (who.length > opts.maxFerie) warns.push({ iso: iso, id: who[0], text: who.length + ' in ferie insieme (massimo ' + opts.maxFerie + '): ' + who.map(function (id) { return nameOf[id]; }).join(', ') });
        });
        // giorni di fila
        ids.forEach(function (id) {
            var run = 0;
            days.forEach(function (iso) { var x = c(iso, id); if (x && !x.off && !x.sub && WORK[x.v]) { run++; if (run === 7) warns.push({ iso: iso, id: id, text: nameOf[id] + ': 7 giorni di lavoro di fila' }); } else run = 0; });
        });
        // reperibilità
        var lastRep = {};
        Object.keys(plan.rep || {}).sort().forEach(function (iso) {
            var id = plan.rep[iso]; if (!stats[id]) return;
            stats[id].rep++; if (fest(iso)) stats[id].repFest++;
            if (lastRep[id] && diffDays(iso, lastRep[id]) < (opts.rules.repGap ? opts.repGapDays : 1)) warns.push({ iso: iso, id: id, text: nameOf[id] + ': reperibilità ravvicinata (' + diffDays(iso, lastRep[id]) + ' giorni)' });
            lastRep[id] = iso;
            var x = c(iso, id); if (x && x.sub) warns.push({ iso: iso, id: id, text: nameOf[id] + ' è reperibile ma assente' });
            var nx = addDays(iso, 1), y = c(nx, id); if (G[nx] && y && !y.sub && !repNextOk(y.v)) warns.push({ iso: nx, id: id, text: nameOf[id] + ': il giorno dopo la reperibilità ' + (REST[y.v] ? 'riposa' : 'fa ' + (y.v === 'G' ? 'il giorno da 12 h' : shiftName(y.v))) + ' invece del pomeriggio' });
        });
        ids.forEach(function (id) {
            var s = stats[id], wk = Object.keys(s.weeks).filter(function (k) { return k >= days[0] && addDays(k, 6) <= days[days.length - 1]; });
            var tot = wk.reduce(function (a, k) { return a + s.weeks[k]; }, 0);
            s.avgWeek = wk.length ? tot / wk.length : 0;
        });
        return { stats: stats, holes: holes, warns: warns, days: days };
    }

    // fabbisogno di ore a settimana con le regole scelte
    function needPerWeek(opts) {
        opts = mergeOpts(opts);
        var dayMin = opts.turni === '12h' ? 720 + (opts.covM - 1) * 405 + (opts.covP - 1) * 445 + opts.nights * (240 + 480) : opts.covM * 405 + opts.covP * 445 + opts.nights * (255 + 440);
        var min = dayMin * 7;
        return { minutes: min, people: min / WEEK_MIN };
    }

    // ═══ richieste: assenza in automatico o a mano ═══
    var REQ_SUB = {
        ferie: 'f', ferie_anno_prec: 'v', permesso: 'p', recupero_ore: 'r', permesso_matrimonio: 'a', permesso_studio: 'c',
        permesso_sportivo: 's', permesso_notte: 'pn', permesso_lutto: 'l', aspettativa: 'e', permesso_sindacale: 'ps', malattia: 'm'
    };
    function reqDates(r, plan) {
        var out = [], a = r.dateFrom, b = r.dateTo || r.dateFrom;
        if (!a) return out;
        if (b < a) b = a;
        for (var d = a; d <= b && out.length < 120; d = addDays(d, 1)) if (plan.cells[d]) out.push(d);
        return out;
    }
    // applica la richiesta al piano. mode 'auto' | 'manuale'. Ritorna { changes, holes, notes }
    function applyRequest(plan, req, mode) {
        var opts = mergeOpts(plan.opts), ids = plan.ops.map(function (o) { return o.id; }), G = plan.cells;
        var nameOf = {}; plan.ops.forEach(function (o) { nameOf[o.id] = o.name; });
        var who = matchOp(plan, req.name), other = req.swapWith ? matchOp(plan, req.swapWith) : null;
        var changes = [], holes = [], notes = [];
        function snap(iso, id) { return G[iso] && G[iso][id] ? JSON.parse(JSON.stringify(G[iso][id])) : null; }
        function set(iso, id, val, why) { if (!G[iso]) return; changes.push({ iso: iso, id: id, prev: snap(iso, id), why: why || '' }); if (val) G[iso][id] = val; else delete G[iso][id]; changes[changes.length - 1].next = val ? JSON.parse(JSON.stringify(val)) : null; }
        function setRep(iso, id, why) { changes.push({ iso: iso, rep: true, prev: plan.rep[iso] || null, next: id, why: why || '' }); plan.rep[iso] = id; }
        function v(iso, id) { var c = G[iso] && G[iso][id]; return c && !c.sub ? c.v : ''; }
        function abs(iso, id) { var c = G[iso] && G[iso][id]; return !!(c && c.sub); }
        function cnt(iso, test) { var n = 0; ids.forEach(function (id) { if (!abs(iso, id) && test(v(iso, id))) n++; }); return n; }
        // mettere "nv" a "id" nel giorno "d" rompe la reperibilità? (il giorno dopo si fa il pomeriggio, e il reperibile lavora)
        // giorni la cui reperibilità va passata ad altri se "id" prende questi turni (ch = [[giorno, turno], …])
        function repClash(id, ch) {
            var out = [];
            ch.forEach(function (x) {
                var d = x[0], nv = x[1], pd = addDays(d, -1);
                if (plan.rep[pd] === id && !repNextOk(nv) && out.indexOf(pd) < 0) out.push(pd);
                if (plan.rep[d] === id && (!nv || nv === 'N' || nv === 'S' || REST[nv]) && out.indexOf(d) < 0) out.push(d);
            });
            return out;
        }
        function moveReps(days, id) {
            days.forEach(function (d) {
                var nr = pickRep(d, [id]);
                if (nr) { setRep(d, nr, 'reperibilità di ' + nameOf[id] + ', che copre un turno'); notes.push(d + ': reperibilità passata a ' + nameOf[nr]); }
                else notes.push(d + ': ' + nameOf[id] + ' resta reperibile, non c\u2019è nessuno a cui passarla');
            });
        }
        if (!who) return { error: 'Operatore non trovato: ' + (req.name || '?') };

        if (req.type === 'cambio_turno') {
            if (!other) return { error: 'Collega del cambio non trovato' };
            var d0 = req.dateFrom; if (!G[d0]) return { error: 'Giorno fuori dall\u2019anno generato' };
            var a = snap(d0, who), b = snap(d0, other);
            set(d0, who, b ? Object.assign(b, { gen: true, cov: '', note: 'cambio con ' + nameOf[other] }) : null, 'cambio turno');
            set(d0, other, a ? Object.assign(a, { gen: true, cov: '', note: 'cambio con ' + nameOf[who] }) : null, 'cambio turno');
            notes.push('Scambiati i turni di ' + nameOf[who] + ' e ' + nameOf[other] + ' il ' + d0);
            return { changes: changes, holes: holes, notes: notes };
        }
        if (req.type === 'copertura_reperibilita') {
            if (!other) return { error: 'Collega che riceve la reperibilità non trovato' };
            var dr = req.repDate || req.dateFrom; if (!G[dr]) return { error: 'Giorno fuori dall\u2019anno generato' };
            setRep(dr, other, 'reperibilità ceduta da ' + nameOf[who]);
            notes.push('Reperibilità del ' + dr + ' passata da ' + nameOf[who] + ' a ' + nameOf[other]);
            return { changes: changes, holes: holes, notes: notes };
        }
        var sub = req.sub || REQ_SUB[req.type];
        if (!sub) return { error: 'Questo tipo di richiesta (' + req.type + ') va inserito a mano' };
        var dates = reqDates(req, plan);
        if (!dates.length) return { error: 'Le date non sono nell\u2019anno generato (' + plan.year + ')' };
        dates.forEach(function (iso) {
            var prevV = v(iso, who);
            set(iso, who, { v: '', sub: sub, fixed: true, req: req.id || '' }, 'assenza');
            if (prevV === 'N' || prevV === 'M+N') {   // lo smonto del giorno dopo non c'è più
                var nx = addDays(iso, 1);
                if (G[nx] && v(nx, who) === 'S' && dates.indexOf(nx) < 0) set(nx, who, { v: plan.role[nx] && plan.role[nx][who] === 't' ? 'R' : 'r', sub: '', gen: true, note: 'notte non fatta' }, 'smonto tolto');
            }
            if (!WORK[prevV] || prevV === 'S') return;
            var shifts = prevV === 'M+N' ? ['M', 'N'] : prevV === 'G' ? ['M', 'P'] : [prevV.toUpperCase()];
            shifts.forEach(function (sh) {
                var test = sh === 'M' ? isM : sh === 'P' ? isP : isN, min = sh === 'M' ? opts.covM : sh === 'P' ? opts.covP : opts.nights;
                if (cnt(iso, test) >= min) { notes.push(iso + ': ' + shiftName(sh) + ' resta coperta (' + cnt(iso, test) + ' persone)'); return; }
                if (mode !== 'auto') { holes.push({ iso: iso, shift: sh, absent: who }); return; }
                var done = autoCover(iso, sh, who);
                if (!done) holes.push({ iso: iso, shift: sh, absent: who });
            });
        });
        // reperibilità di chi è assente (anche quella del giorno prima, che arriva alle 13 del giorno di assenza)
        var repDays = [addDays(dates[0], -1)].concat(dates);
        repDays.forEach(function (iso) {
            if (plan.rep[iso] !== who) return;
            if (iso === repDays[0] && plan.rep[iso] === who && dates.indexOf(addDays(iso, 1)) < 0) return;
            if (mode !== 'auto') { holes.push({ iso: iso, shift: 'REP', absent: who }); return; }
            var nr = pickRep(iso, [who]);
            if (nr) { setRep(iso, nr, 'reperibilità di ' + nameOf[who]); notes.push(iso + ': reperibilità a ' + nameOf[nr]); }
            else holes.push({ iso: iso, shift: 'REP', absent: who });
        });
        return { changes: changes, holes: holes, notes: notes };

        function autoCover(iso, sh, absent) {
            var cov = nameOf[absent], best = null;
            function consider(id, cost, apply) { if (!best || cost < best.cost) best = { id: id, cost: cost, apply: apply }; }
            var weekRests = function (id) { var m = mondayOf(iso), n = 0; for (var k = 0; k < 7; k++) { var x = G[addDays(m, k)] && G[addDays(m, k)][id]; if (x && !x.sub && REST[x.v]) n++; } return n; };
            var extra = function (id) { var m = mondayOf(iso), t = 0; for (var k = 0; k < 7; k++) { var dd = addDays(m, k), x = G[dd] && G[dd][id]; if (x) t += x.sub ? (MODELS[opts.model].contractDow.indexOf(dow(dd)) >= 0 ? MODELS[opts.model].dayMin : 0) : codeMinutes(x.v, opts.model, opts.turni); } return t - WEEK_MIN; };
            var pv = function (id) { return v(addDays(iso, -1), id); }, nv = function (id) { return v(addDays(iso, 1), id); };
            ids.forEach(function (id) {
                if (id === absent || abs(iso, id)) return;
                var cur = v(iso, id), isD = !plan.role[iso] || plan.role[iso][id] !== 't';
                if (sh === 'M' || sh === 'P') {
                    if (sh === 'M' && (pv(id) === 'N' || pv(id) === 'M+N')) return;
                    if (sh === 'P' && nv(id) === 'S') return;
                    // a) spostare un diurnista dall'altro turno, se lì sono in più del minimo
                    var other = sh === 'M' ? 'P' : 'M', otherTest = other === 'M' ? isM : isP, otherMin = other === 'M' ? opts.covM : opts.covP;
                    // chi era reperibile il giorno prima fa il pomeriggio: se va di mattina la reperibilità passa ad altri
                    var rc = repClash(id, [[iso, sh === 'M' ? 'm' : 'p']]), rcCost = 8 * rc.length;
                    if (isD && (cur === other.toLowerCase()) && cnt(iso, otherTest) > otherMin) consider(id, 1 + rcCost, function () { set(iso, id, { v: sh.toLowerCase(), sub: '', gen: true, cov: cov }, 'spostato per coprire ' + cov); moveReps(rc, id); });
                    // b) richiamare un diurnista dal riposo (perde un riposo: ore in più)
                    if (isD && cur === 'r' && weekRests(id) >= 1 && pv(id) !== 'S') consider(id, 20 + rcCost + Math.max(0, extra(id)) / 60, function () { set(iso, id, { v: sh.toLowerCase(), sub: '', gen: true, cov: cov }, 'richiamato dal riposo'); moveReps(rc, id); });
                    // c) turnista nel giorno di riposo del ciclo (ultima scelta)
                    if (!isD && cur === 'R' && pv(id) !== 'S' && sh === 'P') consider(id, 60 + Math.max(0, extra(id)) / 60, function () { set(iso, id, { v: 'P', sub: '', gen: true, cov: cov }, 'richiamato dal riposo'); });
                } else {   // notte: dopo servono sempre lo smonto e un riposo
                    var nx = addDays(iso, 1), nxV = v(nx, id), af = addDays(iso, 2), afV = v(af, id);
                    if (!isD || abs(nx, id)) return;
                    if (pv(id) === 'N' || pv(id) === 'S' || pv(id) === 'M+N') return;
                    var freeable = function (d, x) { return !G[d] || abs(d, id) || !x || REST[x] || ((x === 'm' && cnt(d, isM) > opts.covM) || (x === 'p' && cnt(d, isP) > opts.covP)); };
                    if (!freeable(nx, nxV) || !freeable(af, afV)) return;
                    var base = cur === 'r' ? 20 : cur === 'm' ? 35 : -1; if (base < 0) return;
                    if (afV === 'm' || afV === 'p') base += 15;   // si perde anche un turno il giorno dopo lo smonto
                    var rcN = repClash(id, [[iso, cur === 'm' ? 'M+N' : 'N'], [nx, 'S']].concat(G[af] && !abs(af, id) && !REST[afV] ? [[af, 'r']] : []));
                    consider(id, base + 8 * rcN.length + Math.max(0, extra(id)) / 60, function () {
                        set(iso, id, { v: cur === 'm' ? 'M+N' : 'N', sub: '', gen: true, cov: cov }, 'notte di ' + cov);
                        if (G[nx]) set(nx, id, { v: 'S', sub: '', gen: true }, 'smonto');
                        if (G[af] && !abs(af, id) && !REST[afV]) set(af, id, { v: 'r', sub: '', gen: true, note: 'riposo dopo la notte' }, 'riposo dopo la notte');
                        moveReps(rcN, id);
                    });
                }
            });
            if (!best) return false;
            best.apply(); notes.push(iso + ': ' + shiftName(sh) + ' di ' + cov + ' coperta da ' + nameOf[best.id]);
            return true;
        }
        function pickRep(iso, exclude) {
            var gap = opts.rules.repGap ? opts.repGapDays : 1, near = {};
            // distanza dalla reperibilità più vicina della stessa persona, prima o dopo
            Object.keys(plan.rep).forEach(function (d) { if (d === iso) return; var id = plan.rep[d], k = Math.abs(diffDays(iso, d)); if (near[id] === undefined || k < near[id]) near[id] = k; });
            var count = {}; Object.keys(plan.rep).forEach(function (d) { count[plan.rep[d]] = (count[plan.rep[d]] || 0) + 1; });
            var c = ids.filter(function (id) { return exclude.indexOf(id) < 0 && !abs(iso, id) && !abs(addDays(iso, 1), id) && v(iso, id) && v(iso, id) !== 'N' && v(iso, id) !== 'S' && !REST[v(iso, id)]; });
            var nx = addDays(iso, 1), nxt = function (id) { var nv = v(nx, id); return !nv || REST[nv] ? 0 : repNextOk(nv) ? 2 : 1; };
            c.sort(function (a, b) {
                if (nxt(a) !== nxt(b)) return nxt(b) - nxt(a);
                var ga = near[a] === undefined || near[a] >= gap, gb = near[b] === undefined || near[b] >= gap;
                if (ga !== gb) return ga ? -1 : 1;
                if (isM(v(iso, a)) !== isM(v(iso, b))) return isM(v(iso, a)) ? -1 : 1;
                return (count[a] || 0) - (count[b] || 0);
            });
            if (!c.length || !G[nx] || nxt(c[0]) === 2) return c[0] || null;
            // nessuno fa già il pomeriggio il giorno dopo: scambio con chi è di pomeriggio, o pomeriggio se non lascia buchi
            for (var pass = 0; pass < 2; pass++) for (var i = 0; i < c.length; i++) {
                if (nxt(c[i]) !== 1) continue;
                var fx = repNextFix(G, ids, nx, c[i], cnt, opts.covM, opts.covP, pass === 0); if (!fx) continue;
                fx.forEach(function (f) { set(nx, f.id, f.cell, f.id === c[i] ? 'pomeriggio dopo la reperibilità' : 'scambio con ' + nameOf[c[i]]); });
                notes.push(nx + ': ' + nameOf[c[i]] + ' fa il pomeriggio (è reperibile il giorno prima)' + (fx[1] ? ', ' + nameOf[fx[1].id] + ' la mattina' : ''));
                return c[i];
            }
            // altrimenti meglio un riposo il giorno dopo (libero fino alle 13) che una mattina
            var rest = c.filter(function (id) { return nxt(id) === 0; })[0], pick = rest || c[0];
            notes.push(iso + ': ' + nameOf[pick] + ' è reperibile ma il giorno dopo non fa il pomeriggio');
            return pick;
        }
    }
    function revertChanges(plan, changes) {
        changes.slice().reverse().forEach(function (ch) {
            if (ch.rep) { if (ch.prev) plan.rep[ch.iso] = ch.prev; else delete plan.rep[ch.iso]; return; }
            if (!plan.cells[ch.iso]) return;
            if (ch.prev) plan.cells[ch.iso][ch.id] = ch.prev; else delete plan.cells[ch.iso][ch.id];
        });
    }
    function normName(n) { return String(n || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z]/g, ''); }
    function matchOp(plan, name) {
        var n = normName(name); if (!n) return null;
        var o = plan.ops.filter(function (x) { return normName(x.id) === n || normName(x.name) === n; })[0];
        return o ? o.id : null;
    }

    // ═══ assenze finte per provare un anno intero (solo area test) ═══
    // Tipi e quantità come nel 2026 vero: C.O. in 4-5 periodi (il più lungo d'estate, uno a Natale),
    // ferie residue a inizio anno, 3-5 permessi, qualche permesso notte, malattie brevi, recuperi,
    // permessi legge. Mai più di 2 persone assenti nello stesso giorno; con "cambio" ci sono anche
    // due giorni in cui due periodi di ferie finiscono e il giorno stesso ne comincia un terzo (3 assenti).
    function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    function simAbsences(plan, o) {
        o = o || {};
        var rnd = rng(o.seed || 1), ri = function (a, b) { return a + Math.floor(rnd() * (b - a + 1)); };
        var Y = plan.year, G = plan.cells, ids = plan.ops.map(function (x) { return x.id; }), first = plan.firstGenerated;
        var days = Object.keys(G).sort(), cnt = {}, mine = {}, out = [], stats = {}, handover = [];
        days.forEach(function (d) { cnt[d] = ids.filter(function (id) { var c = G[d][id]; return c && c.sub; }).length; });
        ids.forEach(function (id) { mine[id] = {}; });
        function md(m, d) { return Y + '-' + pad(m) + '-' + pad(d); }
        function free(id, iso) { var c = G[iso] && G[iso][id]; return iso >= first && !!c && !c.off && !c.sub && !c.fixed && !mine[id][iso]; }
        function workDay(id, iso) { var c = G[iso][id]; return WORK[c.v] && c.v !== 'S'; }
        function fits(id, from, n, cap) { for (var k = 0; k < n; k++) { var iso = addDays(from, k); if (!free(id, iso) || cnt[iso] >= (typeof cap === 'function' ? cap(iso) : cap)) return false; } return true; }
        function put(id, from, n, sub) {
            for (var k = 0; k < n; k++) { var iso = addDays(from, k); mine[id][iso] = sub; cnt[iso]++; out.push({ id: id, iso: iso, sub: sub, reqId: 'sim' }); }
            stats[sub] = (stats[sub] || 0) + n;
        }
        // un periodo di n giorni che inizia fra "a" e "b" (si accorcia se non c'è posto)
        function block(id, sub, n, a, b, minN) {
            if (a < first) a = first;
            for (var len = n; len >= (minN || n); len--) {
                var span = diffDays(b, a) - len + 1; if (span < 0) continue;
                for (var t = 0; t < 40; t++) { var st = addDays(a, ri(0, span)); if (fits(id, st, len, 2)) { put(id, st, len, sub); return len; } }
            }
            return 0;
        }
        function singles(id, sub, n, test) {
            var pool = days.filter(function (d) { return free(id, d) && cnt[d] < 2 && (!test || test(d)); }), got = 0;
            for (var t = 0; t < 200 && got < n && pool.length; t++) {
                var d = pool[ri(0, pool.length - 1)];
                if (!free(id, d) || cnt[d] >= 2) continue;
                // non attaccati a un'altra assenza della stessa persona
                if (mine[id][addDays(d, -1)] || mine[id][addDays(d, 1)]) continue;
                put(id, d, 1, sub); got++;
            }
            return got;
        }
        var people = ids.filter(function (id) { return days.some(function (d) { return d >= first && G[d][id] && !G[d][id].off; }); });
        var co = {}; people.forEach(function (id) { co[id] = 0; });
        // 1. cambio ferie con un giorno a 3 assenti
        if (o.handover) {
            var pool = people.slice(), slots = [[7, 8, 7, 24], [8, 9, 8, 26]];
            slots.forEach(function (sl) {
                for (var t = 0; t < 60 && pool.length >= 3; t++) {
                    var X = md(sl[0], ri(sl[1], sl[3])), a = ri(7, 12), b = ri(5, 10), c = ri(7, 12);
                    var pick = pool.slice().sort(function () { return rnd() - 0.5; }).slice(0, 3);
                    var A = pick[0], B = pick[1], C = pick[2];
                    var fa = addDays(X, -a + 1), fb = addDays(X, -b + 1);
                    if (!fits(A, fa, a, 2)) continue;
                    put(A, fa, a, 'f');
                    if (!fits(B, fb, b, 2)) { undo(A, fa, a); continue; }
                    put(B, fb, b, 'f');
                    if (!fits(C, X, c, function (iso) { return iso === X ? 3 : 2; })) { undo(A, fa, a); undo(B, fb, b); continue; }
                    put(C, X, c, 'f');
                    co[A] += a; co[B] += b; co[C] += c; handover.push(X);
                    pool = pool.filter(function (x) { return pick.indexOf(x) < 0; });
                    break;
                }
            });
        }
        function undo(id, from, n) {
            for (var k = 0; k < n; k++) { var iso = addDays(from, k); delete mine[id][iso]; cnt[iso]--; }
            out = out.filter(function (x) { return !(x.id === id && x.iso >= from && x.iso <= addDays(from, n - 1)); });
            stats.f -= n;
        }
        var order = people.slice().sort(function () { return rnd() - 0.5; });
        // 2. una malattia lunga (a volte) e le ferie estive
        if (rnd() < 0.5) { var sick = order[ri(0, order.length - 1)]; block(sick, 'm', ri(10, 20), md(2, 1), md(11, 15), 6); }
        order.forEach(function (id) { if (!co[id]) co[id] += block(id, 'f', ri(9, 15), md(6, 8), md(9, 15), 6); });
        // 3. Natale, poi primavera e autunno fino a ~28 giorni di C.O. (spettanza 31)
        order.forEach(function (id) { if (rnd() < 0.7) co[id] += block(id, 'f', ri(3, 7), md(12, 18), md(12, 31), 2); });
        order.forEach(function (id) {
            var goal = ri(24, 31), guard = 0;
            while (co[id] < goal - 1 && guard++ < 4) {
                var spring = rnd() < 0.5, n = Math.min(goal - co[id], ri(2, 7));
                var got = spring ? block(id, 'f', n, md(3, 1), md(6, 5), 1) : block(id, 'f', n, md(9, 16), md(12, 10), 1);
                if (!got) break; co[id] += got;
            }
        });
        // 4. ferie residue dell'anno prima (gennaio-marzo)
        order.forEach(function (id) { if (rnd() < 0.55) block(id, 'v', ri(2, 6), md(1, 2), md(3, 31), 1); });
        // 5. malattie brevi, distacchi
        order.forEach(function (id) { if (rnd() < 0.5) block(id, 'm', ri(2, 5), md(1, 7), md(12, 20), 1); });
        order.forEach(function (id) { if (rnd() < 0.15) block(id, 'k', ri(2, 5), md(2, 1), md(11, 30), 1); });
        // 6. permessi a giornata, sui giorni di lavoro: notte (solo sulle notti), straordinari, recuperi, legge
        order.forEach(function (id) {
            var pn = singles(id, 'pn', ri(0, 2), function (d) { return G[d][id].v === 'N' && plan.role[d] && plan.role[d][id] === 't'; });
            // chi è di notte non prende un permesso straordinario: prende il permesso notte (vedi GT.simAbs)
            var day = function (d) { return workDay(id, d) && G[d][id].v !== 'N' && G[d][id].v !== 'M+N'; };
            singles(id, 'p', ri(3, 6 - pn), day);
            singles(id, 'r', ri(1, 3), day);
            singles(id, 'pl', ri(0, 2), day);
        });
        out.sort(function (a, b) { return a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : a.id < b.id ? -1 : 1; });
        return { list: out, stats: stats, handover: handover };
    }

    var GTEngine = { generate: generate, analyze: analyze, applyRequest: applyRequest, ferieFull: ferieFull, reqDates: reqDates, revertChanges: revertChanges, needPerWeek: needPerWeek, MODELS: MODELS, DEFAULT_OPTS: DEFAULT_OPTS, mergeOpts: mergeOpts, REQ_SUB: REQ_SUB, addDays: addDays, dow: dow, TURNI: TURNI, simAbsences: simAbsences };
    if (typeof self !== 'undefined') self.GTEngine = GTEngine;   // self, non window: gira anche nel Worker
    if (typeof module !== 'undefined' && module.exports) module.exports = GTEngine;
})();
