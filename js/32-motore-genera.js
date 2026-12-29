// ═══ MOTORE DI «GENERA TURNI»: copia identica di js/auto/motore.js del Portale Admin (24/12/2026) ═══
// Una correzione va fatta in tutti e tre i posti: portale, app autisti, app infermieri.
// Lavora solo in memoria: riceve i turni letti da Firebase e restituisce una PROPOSTA. Non scrive niente.
// È la stessa creazione dell'Area admin delle app turni (js/26-area-admin.js: bbModel, bbNightFix, bbImprove,
// bbReport) senza il calendario dell'app: GTEngine (gt-engine.js) fa l'anno, poi si ritoccano le caselle appena
// create seguendo la classifica delle regole. Regola n. 1: le caselle già scritte non cambiano mai, e qui non
// c'è nessun modo di spegnerla.
// Gira in un Worker (worker.js), così il portale resta fluido, e in node per le prove.
(function() {
'use strict';
const GT = typeof GTEngine !== 'undefined' ? GTEngine : typeof self !== 'undefined' && self.GTEngine ? self.GTEngine : typeof require === 'function' ? require('./gt-engine.js') : null;   // nella pagina il motore non serve: gira nel Worker

// ── date ──
const pad = n => String(n).padStart(2, '0');
const isoOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const dateOf = iso => { const p = iso.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); };
const addDays = (iso, n) => { const d = dateOf(iso); d.setDate(d.getDate() + n); return isoOf(d); };
const FIXED_HOL = ['0-1', '0-6', '1-5', '2-25', '3-1', '4-1', '6-28', '7-15', '8-3', '9-1', '10-1', '10-2', '11-8', '11-25', '11-26'];
const HOL = {};
function holidaysFor(y) {   // festivi di San Marino, come holidaysFor delle app
    if(HOL[y]) return HOL[y];
    const H = {}; FIXED_HOL.forEach(k => H[k] = 1);
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), E = new Date(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1, 12);
    [0, 1, 60].forEach(n => { const x = new Date(E); x.setDate(x.getDate() + n); H[x.getMonth() + '-' + x.getDate()] = 1; });
    return HOL[y] = H;
}
const isHol = iso => { const d = dateOf(iso); return !!holidaysFor(d.getFullYear())[d.getMonth() + '-' + d.getDate()]; };

// ── caselle ──
const ABS = { v: 1, r: 1, f: 1, m: 1, p: 1, c: 1, pn: 1, ng: 1, nl: 1, z: 1, gr: 1, e: 1, l: 1, s: 1, a: 1, k: 1, pl: 1, ps: 1 };
const UP_MIN = { M: 405, P: 445, N: 255, SM: 440, R: 0, 'M+N': 660 };
const rangeMin = t => { const p = String(t).split('-').map(x => x.trim().split(':').map(Number)); let a = p[0][0] * 60 + p[0][1], b = p[1][0] * 60 + p[1][1]; if(b <= a) b += 1440; return b - a; };
const subOf = c => String((c && c.subV) || '').trim().toLowerCase();
const rawOf = c => { let v = String((c && c.v) || '').trim(); const i = v.indexOf('/'); return i < 0 ? v : v.slice(0, i).trim(); };
const customOf = (S, u) => (S.custom || {})[u];
// una casella si può riempire solo se è vuota davvero: niente turno, niente assenza, niente segni, niente ore a mano
const isFree = c => !c || ((!rawOf(c) || rawOf(c) === '-') && !subOf(c) && !(c.customMinutes !== undefined && c.customMinutes !== null && c.customMinutes !== '') && !(c.perm && +c.perm.h > 0));
// '' = vuota, 'ABS' = assenza (o scritta che non è un turno, es. "gravidanza"), altrimenti M P N SM R M+N m p r
function codeOf(S, c, prev) {
    if(isFree(c)) return '';
    if(ABS[subOf(c)]) return 'ABS';
    const v = rawOf(c); if(!v || v === '-') return 'ABS';
    if(/^[mpr]$/.test(v)) return v;
    let u = v.toUpperCase().replace(/\s+/g, ''); if(u === 'S') u = 'SM'; if(u === 'MN') u = 'M+N'; if(u === 'RIPOSO') u = 'R';
    if(u === 'N' && prev && /^(M\+N|MN)$/.test(rawOf(prev).toUpperCase().replace(/\s+/g, ''))) return 'SM';   // N scritta il giorno dopo un M+N = smonto
    const cu = customOf(S, u); if(cu) return cu.kind === 'abs' ? 'ABS' : u;
    return UP_MIN[u] !== undefined ? u : 'ABS';
}
const isWorkIn = S => c => ['M', 'P', 'N', 'SM', 'M+N', 'm', 'p'].includes(c) || (!!c && !!customOf(S, c) && customOf(S, c).kind === 'work');
// diurnista a casa nel festivo infrasettimanale (Mat, 29/12/2026): nei turni è la casella FESTIVO (sigla ng), vale 6 ore
const HOME = 'F';
const isMorn = c => c === 'M' || c === 'm' || c === 'M+N', isAft = c => c === 'P' || c === 'p', isRest = c => c === 'R' || c === 'r' || c === HOME, isNight = c => c === 'N' || c === 'M+N';

// orario dei diurnisti di quel giorno (cambia con le date: S.diurni, vedi AUTO_TEAM in regole.js)
function diurni(S, iso) { let r = S.diurni[0]; S.diurni.forEach(p => { if(iso >= p.from) r = p; }); return { m: rangeMin(r.m), p: rangeMin(r.p) }; }

/* Dati in ingresso (S):
 *   ops   [{ id, name, contract, in, since }]  in = partecipa (gli altri contano solo per la copertura); since = primo giorno in servizio, '' se da sempre
 *   cells { iso: { id: { v, subV, customMinutes, perm } } }   tutti i mesi letti
 *   first, last (iso)  primo e ultimo giorno letti;  from, to (iso)  periodo da creare
 *   rep { iso: id }  reperibilità già scritte: la proposta riempie solo i giorni senza titolare, da repFrom (o from) a to. Senza rep non le fa
 *   start { id: { d, min } }  saldo ore vero a fine giorno d, prima di from
 *   cov { M, P, N }, diurni [{from,m,p}], maxFerie, custom, order [{id,on}] (la classifica, dalla più importante) */
function prepare(S) {
    const days = []; for(let d = S.first; d <= S.last; d = addDays(d, 1)) days.push(d);
    const at = {}; days.forEach((d, i) => at[d] = i);
    const cell = (id, i) => (S.cells[days[i]] || {})[id];
    const code = {}; S.ops.forEach(o => code[o.id] = days.map((d, i) => codeOf(S, cell(o.id, i), i ? cell(o.id, i - 1) : null)));
    return { S, days, at, cell, code, dMin: days.map(d => diurni(S, d)), sun: days.map(d => dateOf(d).getDay() === 0), hol: days.map(isHol), act: S.ops.filter(o => o.in), oth: S.ops.filter(o => !o.in) };
}
const isWorkCache = new WeakMap(); const workOf = D => { let f = isWorkCache.get(D.S); if(!f) isWorkCache.set(D.S, f = isWorkIn(D.S)); return f; };

// ── ore di un giorno già scritto, come le conta l'app (senza riporti dell'anno prima) ──
const CYC_NEXT = { P: 'M', M: 'N', N: 'SM', SM: 'R', R: 'P' }, CYC_ABS = { f: 1, v: 1, r: 1, m: 1, p: 1, c: 1, nl: 1, gr: 1, s: 1, l: 1, a: 1, k: 1, pl: 1 };
function turnCode(c) { const v = rawOf(c); if(/^[a-z]/.test(v)) return 'd'; let u = v.toUpperCase().replace(/\s+/g, ''); if(u === 'M+N' || u === 'MN') return 'N'; if(u === 'S') u = 'SM'; return CYC_NEXT[u] ? u : ''; }
function absMin(D, o, i) {
    const c = D.cell(o.id, i), sb = subOf(c), wd = o.contract * 60 / 6;
    if(sb === 'pn') return UP_MIN.N;
    if(CYC_ABS[sb]) {
        const inB = j => j >= 0 && j < D.days.length && (CYC_ABS[subOf(D.cell(o.id, j))] || ['ng', 'pn'].includes(subOf(D.cell(o.id, j))));
        let st = i; while(inB(st - 1)) st--;
        const before = st > 0 ? turnCode(D.cell(o.id, st - 1)) : '';
        if(before === 'd' && st === i && !inB(i + 1) && i + 1 < D.days.length && turnCode(D.cell(o.id, i + 1)) === 'd') return sb === 'nl' ? wd : D.dMin[i].m;
        let k = before && before !== 'd' ? before : 'R', flat = false;
        for(let j = st; j <= i; j++) { const own = turnCode(D.cell(o.id, j)), s = subOf(D.cell(o.id, j)); flat = false;
            if(s === 'pn') k = 'N'; else if(own && own !== 'd') k = own; else if(j === st && before === 'd' && s === 'nl') flat = true; else k = CYC_NEXT[k]; }
        return flat ? wd : UP_MIN[k];
    }
    if(turnCode(c) === 'R') return 0;
    return D.sun[i] ? 0 : wd;
}
function codeMin(D, i, c) { if(c === HOME) return 360; if(c === 'm' || c === 'p') return D.dMin[i][c]; if(UP_MIN[c] !== undefined) return UP_MIN[c]; const k = customOf(D.S, c); return k && k.kind === 'work' && k.from && k.to ? rangeMin(k.from + '-' + k.to) : 0; }
function writtenMin(D, o, i) {
    const c = D.cell(o.id, i); if(!c) return 0;
    if(c.customMinutes !== undefined && c.customMinutes !== null && c.customMinutes !== '') return Math.round(+c.customMinutes * 60) || 0;
    const k = D.code[o.id][i]; if(k === 'ABS') return absMin(D, o, i);
    return codeMin(D, i, k) + (i && k !== 'SM' && isNight(D.code[o.id][i - 1]) ? UP_MIN.SM : 0);   // notte senza smonto scritto: l'app conta lo stesso le ore del mattino
}

// ── classifica: le regole che il ritocco sa migliorare, e quelle che si possono solo controllare ──
const CHECKS = ['copertura', 'riposo-smonto', 'max7', 'mrp', 'dopo-smonto', 'festivo', 'max2', 'accorpati', 'domeniche', 'riposo-extra', 'mn-ultima', 'fila', 'gemelli', 'festivi-media', 'weekend-liberi', 'festivo-coppia', 'due-riposi'];
const TWIN = 5;   // turni identici per 5 giorni di fila = «lo stesso turno»
const IX = {}; CHECKS.forEach((c, i) => IX[c] = i);
const ruleOn = (S, id) => { const r = S.order.find(x => x.id === id); return !r || r.on !== false; };

// festivo già scritto a chi quel giorno è stato lasciato a casa dal servizio: ng o nl che non sta attaccato ad altre assenze
const leftHome = (D, id, i) => ['ng', 'nl'].includes(subOf(D.cell(id, i))) && D.code[id][i - 1] !== 'ABS' && D.code[id][i + 1] !== 'ABS';
// ── modello: act, days (periodo), hist (14 giorni prima), fin (com'è la proposta), wr (si può scrivere) ──
function model(D, plan, own) {   // own: le domeniche si contano solo nel periodo (controllo dei turni scritti)
    const S = D.S, i0 = D.at[S.from], i1 = D.at[S.to], n = i1 - i0 + 1, work = workOf(D);
    const M = { D, i0, n, act: D.act, cur: {}, fin: {}, wr: {}, hc: {}, base: {}, s0: {}, am: {}, due: {}, work, need: nights(D) };
    const y0 = D.at[S.from.slice(0, 4) + '-01-01'] || 0;
    D.act.forEach(o => {
        const C = D.code[o.id];
        M.cur[o.id] = C.slice(i0, i1 + 1); M.fin[o.id] = M.cur[o.id].slice(); M.wr[o.id] = M.cur[o.id].map((c, k) => !!plan && !c && isFree(D.cell(o.id, i0 + k)) && !(o.since && D.days[i0 + k] < o.since));
        M.hc[o.id] = C.slice(Math.max(0, i0 - 14), i0);
        M.due[o.id] = o.contract * 60 / 7;
        M.am[o.id] = M.cur[o.id].map((c, k) => c ? writtenMin(D, o, i0 + k) : 0);
        let b = 0; if(!own) for(let i = y0; i < i0; i++) if(D.sun[i] && !work(C[i])) b++; M.base[o.id] = b;
        // saldo di partenza: quello vero del calendario (S.start: a fine giorno d erano min minuti), riporto degli anni prima compreso.
        // Se manca si conta da inizio anno, o dal primo giorno in servizio. Al massimo ±28 h
        const st = (S.start || {})[o.id], on1 = !!st && D.at[st.d] !== undefined && D.at[st.d] < i0; let run = on1 ? st.min : 0, on = on1; for(let i = on1 ? D.at[st.d] + 1 : y0; i < i0; i++) { if(C[i]) on = true; if(on) run += writtenMin(D, o, i) - M.due[o.id]; } M.s0[o.id] = Math.max(-1680, Math.min(1680, run));
    });
    if(plan) plan.changes.forEach(c => { const k = D.at[c.iso] - i0; if(k >= 0 && k < n && M.wr[c.id][k]) M.fin[c.id][k] = c.v === 'S' ? 'SM' : c.v; });
    M.sun = D.sun.slice(i0, i1 + 1); M.hol = D.hol.slice(i0, i1 + 1);
    // festivi e fine settimana liberi si pareggiano sull'anno: qui la parte già passata. sat = sabati con la domenica nel periodo
    M.fb = {}; M.wb = {}; M.fk = []; M.sat = []; for(let k = 0; k < n; k++) { if(M.hol[k] && !M.sun[k]) M.fk.push(k); if(k && M.sun[k]) M.sat.push(k - 1); }
    D.act.forEach(o => { const C = D.code[o.id], f = M.fb[o.id] = { w: 0, a: 0, h: 0, d: 0 }; let wk = 0; if(!own) for(let i = y0; i < i0; i++) {
        if(D.hol[i] && !D.sun[i] && C[i] && (C[i] !== 'ABS' || leftHome(D, o.id, i))) { f.a++; if(work(C[i])) f.w++; else if(C[i] === 'ABS') f.h++; if(C[i] === 'ABS' || /^[mpr]$/.test(C[i])) f.d++; }
        if(D.sun[i] && i > y0 && C[i] && C[i - 1] && !work(C[i]) && !work(C[i - 1])) wk++; } M.wb[o.id] = wk; });
    M.oth = M.sun.map((x, k) => { const t = { m: 0, p: 0, n: 0 }; D.oth.forEach(o => { if(o.learn) return; const c = D.code[o.id][i0 + k]; if(isMorn(c)) t.m++; if(isAft(c)) t.p++; if(isNight(c)) t.n++; }); return t; });
    M.week = M.sun.map((x, k) => { const d = dateOf(D.days[i0 + k]); return addDays(D.days[i0 + k], -((d.getDay() + 6) % 7)); });
    M.wk = []; M.week.forEach((w, k) => { if(!k || w !== M.week[k - 1]) M.wk.push([]); M.wk[M.wk.length - 1].push(k); });
    M.lim = D.dMin.slice(i0, i1 + 1).map(x => x.m > 370 ? 5 : 6);   // giorni di fila: 5 con due riposi a settimana, 6 con uno solo
    return M;
}
// notti al giorno: il minimo, o quante se ne fanno più spesso nei 36 giorni prima del periodo (infermieri: 3)
function nights(D) {
    const f = {}, i0 = D.at[D.S.from]; for(let i = Math.max(0, i0 - 36); i < i0; i++) { let n = 0; D.S.ops.forEach(o => { if(isNight(D.code[o.id][i])) n++; }); f[n] = (f[n] || 0) + 1; }
    let mo = 0, best = -1; Object.keys(f).forEach(n => { if(f[n] > best || (f[n] === best && +n > mo)) { best = f[n]; mo = +n; } });
    return Math.min(5, Math.max(D.S.cov.N || 1, mo));
}
const cellMin = (M, id, k) => { const c = M.fin[id][k]; return M.cur[id][k] ? M.am[id][k] : codeMin(M.D, M.i0 + k, c); };
// saldo ore giorno per giorno; a fine settimana conta quanto esce da ±7 h (a quarti d'ora)
function saldo(M, id, out) { let run = M.s0[id], pen = 0; for(let k = 0; k < M.n; k++) { run += cellMin(M, id, k) - M.due[id]; if(M.sun[k] || k === M.n - 1) { const o = Math.abs(run) - 420; if(o > 0) pen += Math.ceil(o / 15); if(out) out.push(run); } } return pen; }

// quante volte una persona non rispetta ogni regola; ex = elenco dei casi (id, giorno)
function person(M, id, ex) {
    const v = new Array(CHECKS.length).fill(0), H = M.hc[id], F = M.fin[id], S = H.concat(F), o = H.length;
    const add = (i, k) => { v[i]++; if(ex) (ex[i] = ex[i] || []).push([id, k]); };
    let streak = 0, mr = 0, af = 0;
    for(let j = 0; j < S.length; j++) {
        const c = S[j], k = j - o; streak = M.work(c) ? streak + 1 : 0; mr = isMorn(c) ? mr + 1 : 0; af = isAft(c) ? af + 1 : 0;
        if(k < 0) continue;
        const p = S[j - 1] || '', p2 = S[j - 2] || '', n = S[j + 1];
        if(p === 'SM' && c && !isRest(c) && c !== 'ABS') add(1, k);
        if(streak > 7) add(2, k);
        if(streak > M.lim[k]) add(11, k);
        if(c === 'r') { if(isAft(p)) add(3, k); if(n !== undefined && isMorn(n)) add(3, k); if(M.hol[k]) add(5, k); }
        if(p2 === 'SM' && p === 'R' && (c === 'm' || c === 'p')) add(4, k);
        if(mr > 2 || af > 2) add(6, k);
        if(c === 'M+N') add(10, k);
    }
    let w = '', b = 0, pr = false;
    for(let k = 0; k <= M.n; k++) { if(k === M.n || M.week[k] !== w) { if(b > 1) v[7] += b - 1; if(k === M.n) break; w = M.week[k]; b = 0; pr = false; } const r = F[k] === 'r'; if(r && !pr) b++; pr = r; }
    // settimana tutta da diurnista: due riposi (uno solo con l'orario da 6 ore), non di più
    // Chi comincia la settimana con un turno o più di credito (il «+1 riposo» del calendario) lo recupera: un riposo in più è giusto
    const ends = []; v[9] = saldo(M, id, ends);
    M.wk.forEach((ks, w) => { if(ks.length < 7) return; let n = 0; for(const k of ks) { const c = F[k]; if(c === 'r') n++; else if(c !== 'm' && c !== 'p' && c !== HOME) return; } const mx = (M.lim[ks[0]] === 5 ? 2 : 1) + ((w ? ends[w - 1] : M.s0[id]) >= 420 ? 1 : 0); if(n > mx) for(let j = mx; j < n; j++) add(16, ks[0]); });
    return v;
}
const sundays = (M, id) => { let n = M.base[id]; for(let k = 0; k < M.n; k++) if(M.sun[k] && !M.work(M.fin[id][k])) n++; return n; };
// festivi infrasettimanali nell'anno: lavorati (w) su quelli in cui era disponibile (a). Lo smonto conta come lavorato, come nelle domeniche
const fests = (M, id) => { let w = M.fb[id].w, a = M.fb[id].a, h = M.fb[id].h, d = M.fb[id].d; M.fk.forEach(k => { const c = M.fin[id][k]; if(!c) return; if(c === 'ABS') { if(!M.wr[id][k] && leftHome(M.D, id, M.i0 + k)) { a++; h++; d++; } return; } a++; if(M.work(c)) w++; else if(c === HOME) h++; if(/^[mprF]$/.test(c)) d++; }); return { w, a, h, d }; };   // d: festivi da diurnista, h: di questi quanti a casa
// fine settimana interi liberi: sabato e domenica senza lavorare, qualunque sia il motivo
const wends = (M, id) => { let n = M.wb[id]; const F = M.fin[id]; M.sat.forEach(k => { if(F[k] && F[k + 1] && !M.work(F[k]) && !M.work(F[k + 1])) n++; }); return n; };
function count(M, k) { let m = M.oth[k].m, p = M.oth[k].p, n = M.oth[k].n; M.act.forEach(o => { if(o.learn) return; const c = M.fin[o.id][k]; if(isMorn(c)) m++; if(isAft(c)) p++; if(isNight(c)) n++; }); return { m, p, n }; }
// coppie di persone con gli stessi turni nei 5 giorni che finiscono in k (le assenze non contano)
function twins(M, k, ex) {
    if(k < TWIN - 1) return 0; const seen = {}; let n = 0;
    M.act.forEach(o => { const w = M.fin[o.id].slice(k - TWIN + 1, k + 1); if(w.some(c => !c || c === 'ABS')) return; const s = w.join(), l = seen[s] = seen[s] || []; if(ex) l.forEach(b => ex.push([b, o.id, k])); n += l.length; l.push(o.id); });
    return n;
}
const cover = (M, k) => { const c = count(M, k), C = M.D.S.cov; return Math.max(0, C.M - c.m) + Math.max(0, C.P - c.p) + Math.max(0, M.need - c.n); };
// festivo infrasettimanale: per turno bastano le persone del minimo (autisti 2: un turnista e un diurnista). I diurnisti in più, compreso
// chi è in affiancamento, stanno a casa. [mattina, pomeriggio] = quanti diurnisti di troppo
function extraHol(M, k) { if(!M.hol[k] || M.sun[k]) return [0, 0]; const t = [M.oth[k].m, M.oth[k].p], d = [0, 0]; M.act.forEach(o => { const c = M.fin[o.id][k]; if(isMorn(c)) t[0]++; if(isAft(c)) t[1]++; if(c === 'm') d[0]++; if(c === 'p') d[1]++; }); return [Math.max(0, Math.min(d[0], t[0] - M.D.S.cov.M)), Math.max(0, Math.min(d[1], t[1] - M.D.S.cov.P))]; }
const extraN = (M, k) => { const e = extraHol(M, k); return e[0] + e[1]; };
const balance = (M, k) => { const c = count(M, k); return (c.m - c.p) * (c.m - c.p); };
function total(M, C) {
    const t = new Array(CHECKS.length).fill(0); let s = 0, q = 0;
    M.act.forEach(o => { const v = C.p[o.id]; for(let i = 0; i < v.length; i++) t[i] += v[i]; const x = C.su[o.id]; s += x; q += x * x; });
    let cov = 0, bal = 0, tw = 0, eh = 0; for(let k = 0; k < M.n; k++) { cov += C.cov[k]; eh += C.eh[k]; bal += C.bal[k]; tw += C.tw[k]; }
    t[0] = cov; t[12] = tw; t[15] = eh; t[8] = Math.round((q - s * s / (M.act.length || 1)) * 10);
    // festivi: quanto ognuno si allontana dalla media di chi era disponibile. Fine settimana: chi ne ha pochi pesa di più
    const E = M.act.filter(o => !o.learn), fw = E.reduce((a, o) => a + C.fe[o.id].w, 0), fa = E.reduce((a, o) => a + C.fe[o.id].a, 0) || 1, fh = E.reduce((a, o) => a + C.fe[o.id].h, 0), fd = E.reduce((a, o) => a + C.fe[o.id].d, 0) || 1;
    t[13] = Math.round(E.reduce((a, o) => { const x = C.fe[o.id], d = x.w - x.a * fw / fa, h = x.h - x.d * fh / fd; return a + d * d + h * h; }, 0) * 4); t[14] = E.reduce((a, o) => { const d = Math.max(0, 20 - C.we[o.id]); return a + d * d; }, 0); t.push(bal);   // ultimo: mattine e pomeriggi pari, a parità di tutto
    return t;
}
const makeCache = M => { const C = { p: {}, su: {}, fe: {}, we: {}, cov: [], bal: [], tw: [], eh: [] }; for(let k = 0; k < M.n; k++) { C.cov.push(cover(M, k)); C.eh.push(extraN(M, k)); C.bal.push(balance(M, k)); C.tw.push(twins(M, k)); } M.act.forEach(o => { C.p[o.id] = person(M, o.id); C.su[o.id] = sundays(M, o.id); C.fe[o.id] = fests(M, o.id); C.we[o.id] = wends(M, o.id); }); return C; };
const orderOf = S => S.order.filter(x => x.on !== false && IX[x.id] !== undefined && x.id !== 'accorpati').map(x => IX[x.id]);
function better(a, b, ord) { for(const i of ord) { if(a[i] < b[i]) return true; if(a[i] > b[i]) return false; } const L = CHECKS.length; return a[L] < b[L]; }

// ritocchi: solo mattine, pomeriggi e riposi dei diurnisti appena creati, e solo se la classifica migliora
function improve(M, ms, tick) {
    const ord = orderOf(M.D.S); if(!ord.length) return 0;
    const C = makeCache(M); let best = total(M, C), fixes = 0; const t0 = Date.now(), over = () => Date.now() - t0 > ms;
    const ok = (id, k) => M.wr[id][k] && /^[mpr]$/.test(M.fin[id][k]), dz = M.act.filter(o => M.wr[o.id].some((w, k) => w && /^[mpr]$/.test(M.fin[o.id][k])));
    const tryMove = (cells, need) => {
        const old = cells.map(([i, k]) => M.fin[i][k]); cells.forEach(([i, k, c]) => M.fin[i][k] = c);
        const ps = [...new Set(cells.map(x => x[0]))], ks = [...new Set(cells.map(x => x[1]))], oP = ps.map(i => C.p[i]), oS = ps.map(i => C.su[i]), oF = ps.map(i => C.fe[i]), oW = ps.map(i => C.we[i]), oC = ks.map(k => C.cov[k]), oE = ks.map(k => C.eh[k]), oB = ks.map(k => C.bal[k]), kt = [...new Set(ks.flatMap(k => Array.from({ length: TWIN }, (_, j) => k + j)))].filter(k => k < M.n), oT = kt.map(k => C.tw[k]);
        ps.forEach(i => { C.p[i] = person(M, i); C.su[i] = sundays(M, i); C.fe[i] = fests(M, i); C.we[i] = wends(M, i); }); ks.forEach(k => { C.cov[k] = cover(M, k); C.bal[k] = balance(M, k); C.eh[k] = extraN(M, k); }); kt.forEach(k => C.tw[k] = twins(M, k));
        const v = total(M, C);
        if(need === undefined ? better(v, best, ord) : (v[need] < best[need] && !better(best, v, ord))) { best = v; fixes++; return true; }
        cells.forEach(([i, k], j) => M.fin[i][k] = old[j]); ps.forEach((i, j) => { C.p[i] = oP[j]; C.su[i] = oS[j]; C.fe[i] = oF[j]; C.we[i] = oW[j]; }); ks.forEach((k, j) => { C.cov[k] = oC[j]; C.bal[k] = oB[j]; C.eh[k] = oE[j]; }); kt.forEach((k, j) => C.tw[k] = oT[j]);
        return false;
    };
    const weeks = {}; for(let k = 0; k < M.n; k++) (weeks[M.week[k]] = weeks[M.week[k]] || []).push(k);
    const W = Object.values(weeks);
    for(let pass = 0; pass < 40 && !over(); pass++) {
        let moved = false;
        for(const ks of W) {
            if(over()) break;
            dz.forEach(a => ks.forEach(k => { const c = M.fin[a.id][k]; if(ok(a.id, k) && c !== 'r' && tryMove([[a.id, k, c === 'm' ? 'p' : 'm']])) moved = true; }));
            dz.forEach(a => { for(let x = 0; x < ks.length; x++) for(let y = x + 1; y < ks.length; y++) { const k1 = ks[x], k2 = ks[y], F = M.fin[a.id]; if(ok(a.id, k1) && ok(a.id, k2) && F[k1] !== F[k2] && tryMove([[a.id, k1, F[k2]], [a.id, k2, F[k1]]])) moved = true; } });
            for(let ai = 0; ai < dz.length; ai++) for(let bi = ai + 1; bi < dz.length; bi++) { const a = dz[ai].id, b = dz[bi].id, A = M.fin[a], B = M.fin[b];
                ks.forEach(k => { if(ok(a, k) && ok(b, k) && A[k] !== B[k] && A[k] !== 'r' && B[k] !== 'r' && tryMove([[a, k, B[k]], [b, k, A[k]]])) moved = true; });
                for(const k1 of ks) for(const k2 of ks) { if(k1 === k2) continue;
                    if(ok(a, k1) && ok(b, k1) && ok(a, k2) && ok(b, k2) && A[k1] === 'r' && B[k1] !== 'r' && A[k2] !== 'r' && B[k2] === 'r' && tryMove([[a, k1, B[k1]], [b, k1, 'r'], [a, k2, 'r'], [b, k2, A[k2]]])) moved = true; } }
        }
        // buchi: un diurnista a riposo quel giorno viene richiamato, se nessuna regola più importante peggiora
        if(ord.includes(0)) for(let k = 0; k < M.n && !over(); k++) { if(!C.cov[k]) continue; const c = count(M, k), to = c.m < M.D.S.cov.M ? 'm' : c.p < M.D.S.cov.P ? 'p' : ''; if(!to) continue;
            for(const a of dz) if(ok(a.id, k) && M.fin[a.id][k] === 'r' && tryMove([[a.id, k, to]], 0)) { moved = true; break; } }
        // festivo: i diurnisti di troppo a casa; chi è di riposo quel giorno sta a casa e il riposo va su un altro giorno; poi ci si scambia chi resta a casa
        if(ord.includes(15)) M.fk.forEach(k => { if(over()) return; const F = o => M.fin[o.id][k], free = o => M.wr[o.id][k] && /^[mprF]$/.test(F(o));
            dz.forEach(a => { if(!free(a)) return;
                if(/^[mp]$/.test(F(a)) && C.eh[k] && tryMove([[a.id, k, HOME]])) { moved = true; return; }
                if(F(a) === 'r') { const ks = weeks[M.week[k]]; if(ks.some(j => ok(a.id, j) && M.fin[a.id][j] !== 'r' && j !== k && tryMove([[a.id, k, HOME], [a.id, j, 'r']])) || tryMove([[a.id, k, HOME]])) { moved = true; return; } }
                dz.forEach(b => { if(b.id !== a.id && free(b) && F(a) === HOME && /^[mp]$/.test(F(b)) && tryMove([[a.id, k, F(b)], [b.id, k, HOME]])) moved = true; });
                if(F(a) === HOME && C.cov[k] && (tryMove([[a.id, k, 'm']]) || tryMove([[a.id, k, 'p']]))) moved = true; }); });
        // festivi: chi ne lavora più degli altri riposa quel giorno, al posto di un altro riposo della stessa settimana o di quella accanto
        if(ord.includes(13)) M.fk.forEach(k => dz.forEach(a => { if(over() || !ok(a.id, k) || M.fin[a.id][k] === 'r') return;
            for(let j = Math.max(0, k - 9); j <= Math.min(M.n - 1, k + 9); j++) if(ok(a.id, j) && M.fin[a.id][j] === 'r' && !M.sun[j] && (tryMove([[a.id, k, 'r'], [a.id, j, 'm']]) || tryMove([[a.id, k, 'r'], [a.id, j, 'p']]))) { moved = true; return; } }));
        // fine settimana: a chi è libero solo un giorno dei due si sposta lì un altro riposo della stessa settimana
        if(ord.includes(14)) M.sat.forEach(s => dz.forEach(a => { if(over()) return; const F = M.fin[a.id], free = k => F[k] && !M.work(F[k]), k = free(s) && !free(s + 1) ? s + 1 : free(s + 1) && !free(s) ? s : -1; if(k < 0 || !ok(a.id, k)) return;
            for(let j = Math.max(0, s - 5); j < s; j++) if(ok(a.id, j) && F[j] === 'r' && (tryMove([[a.id, k, 'r'], [a.id, j, F[k]]]) || dz.some(b => b.id !== a.id && ok(b.id, k) && ok(b.id, j) && M.fin[b.id][k] === 'r' && M.fin[b.id][j] !== 'r' && tryMove([[a.id, k, 'r'], [a.id, j, F[k]], [b.id, k, F[k]], [b.id, j, 'r']])))) { moved = true; return; } }));
        // ore: a chi esce da ±7 si aggiunge o si toglie un riposo
        if(ord.includes(9)) dz.forEach(a => { if(over() || !C.p[a.id][9]) return; const runs = []; saldo(M, a.id, runs); const hi = runs.some(x => x > 420), lo = runs.some(x => x < -420), w0 = runs.findIndex(x => Math.abs(x) > 420), end = w0 < 0 ? M.n - 1 : M.wk[w0][M.wk[w0].length - 1];
            for(let j = 0; j < M.n; j++) { const k = j <= end ? end - j : j; if(!ok(a.id, k)) continue; const c = M.fin[a.id][k];
                if(lo && c === 'r') { if(tryMove([[a.id, k, 'p']], 9) || tryMove([[a.id, k, 'm']], 9)) moved = true; } else if(hi && c !== 'r' && !M.sun[k]) { if(tryMove([[a.id, k, 'r']], 9)) moved = true; } } });
        // settimana con un riposo di troppo: si torna al lavoro, da solo o scambiando il riposo con chi ne ha uno in meno
        if(ord.includes(16)) dz.forEach(a => { if(over() || !C.p[a.id][16]) return; M.wk.forEach(ks => { if(ks.filter(k => M.fin[a.id][k] === 'r').length < 2) return; for(const k of ks) if(ok(a.id, k) && M.fin[a.id][k] === 'r' && (tryMove([[a.id, k, 'm']]) || tryMove([[a.id, k, 'p']]))) { moved = true; return; }
            for(const k of ks) { if(!ok(a.id, k) || M.fin[a.id][k] !== 'r') continue; for(let j = Math.max(0, ks[0] - 14); j < Math.min(M.n, ks[0] + 21); j++) if(!ks.includes(j) && ok(a.id, j) && M.fin[a.id][j] !== 'r' && (tryMove([[a.id, k, 'm'], [a.id, j, 'r']]) || tryMove([[a.id, k, 'p'], [a.id, j, 'r']]))) { moved = true; return; } } }); });
        if(tick) tick(Math.min(1, (Date.now() - t0) / ms));
        if(!moved) break;
    }
    return fixes;
}
// notti ancora scoperte: prima chi è di riposo, poi chi è di pomeriggio; mattina + notte solo se non c'è nessun altro, e a turno
function nightFix(M) {
    let fixed = 0; const L = M.n, mn = {}, cov = M.D.S.cov;
    M.act.forEach(o => mn[o.id] = M.fin[o.id].filter(c => c === 'M+N').length);
    for(let k = 0; k < L; k++) {
        let guard = 0;
        while(count(M, k).n < M.need && guard++ < 5) {
            let best = null; const c0 = count(M, k), c1 = k + 1 < L ? count(M, k + 1) : null;
            M.act.forEach(o => { if(o.learn) return; const F = M.fin[o.id], W = M.wr[o.id], c = F[k]; if(!W[k] || !/^[mprMPR]$/.test(c)) return;
                const pv = k > 0 ? F[k - 1] : (M.hc[o.id][M.hc[o.id].length - 1] || ''); if(isNight(pv) || pv === 'SM') return;
                let extra = 0;
                if(k + 1 < L) { const nx = F[k + 1]; if(!W[k + 1]) return;
                    if(/^[mpr]$/.test(nx)) extra = 0; else if(nx === 'R') extra = 3000; else if(nx === 'M' && c1.m > cov.M) extra = 5000; else if(nx === 'P' && c1.p > cov.P) extra = 5000; else return; }
                if(k + 2 < L && !W[k + 2] && M.work(F[k + 2])) return;   // il giorno dopo lo smonto c'è già un turno scritto: il riposo salterebbe
                if(/^[pP]$/.test(c) && c0.p <= cov.P) return;
                if(c === 'R' && !/^[mpr]$/.test(F[k + 1] || 'r')) return;
                // sette giorni di fila e riposo dopo lo smonto contano più di tutto: chi li romperebbe viene per ultimo
                let run = 2; for(let j = k - 1; run < 12; j--) { const x = j >= 0 ? F[j] : M.hc[o.id][M.hc[o.id].length + j]; if(!x || !M.work(x)) break; run++; }
                if(run > 7) extra += 20000; else if(run > M.lim[k]) extra += 500;
                // dopo lo smonto serve un riposo: se quel giorno è già in turno ed è coperto lo stesso, riposa; altrimenti la notte la fa un altro
                if(k + 2 < L && /^[MPN]/.test(F[k + 2])) { const c2 = count(M, k + 2), x = F[k + 2]; if(!W[k + 2] || !(x === 'M' && c2.m > cov.M || x === 'P' && c2.p > cov.P)) return; extra += 4000; }
                const cost = extra + (/^[rR]$/.test(c) ? 0 : /^[pP]$/.test(c) ? 100 : 1000 + 2000 * mn[o.id]) + F.filter(isNight).length;
                if(!best || cost < best.cost) best = { id: o.id, cost, c }; });
            if(!best) break;
            const F = M.fin[best.id], isM = /^[mM]$/.test(best.c); F[k] = isM ? 'M+N' : 'N'; if(isM) mn[best.id]++;
            if(k + 1 < L) F[k + 1] = 'SM';
            if(k + 2 < L && M.wr[best.id][k + 2] && /^[mpMP]$/.test(F[k + 2])) F[k + 2] = 'r';
            fixed++;
        }
    }
    return fixed;
}

// ── notte di Capodanno (31 dicembre): chi l'ha già fatta. Dal file dello storico (2022-2025) e dai turni del 2026; dove i
// turni del 31 dicembre sono ancora fra quelli letti valgono quelli. OGNI ANNO va aggiunto l'anno appena finito.
const CAPO = { TADDEI: [2022], GHIOTTI: [2023], FABBRI: [2024], VOLPINI: [2025], SARTI: [2026], BEDETTI: [2022, 2024], MOSCONI: [2023], CHIARUZZI: [2023], CASADEI: [2024], MORGANTI: [2024], GIANCECCHI: [2025], GATTI: [2025], PACELLI: [2025], PODESCHI: [2026], PALUMBO: [2026], CANTI: [2026] };
function capoYears(D, id, y) { const out = new Set(Object.keys(CAPO).filter(n => n.split(' ')[0] === id.split(' ')[0]).flatMap(n => CAPO[n])); [y - 1, y - 2].forEach(v => { const i = D.at[v + '-12-31']; if(i === undefined || !D.act.some(o => D.code[o.id][i])) return; if(isNight(D.code[id][i])) out.add(v); else out.delete(v); }); return [...out].filter(v => v < y).sort(); }
// il turno: prima chi non la fa da più tempo; a pari, chi l'ha fatta meno volte
function capoOrder(D, y) { const l = D.act.filter(o => !o.learn).map(o => { const v = capoYears(D, o.id, y); return { id: o.id, last: v[v.length - 1] || 0, n: v.length }; }), pos = {}; l.forEach(a => pos[a.id] = l.filter(b => b.last < a.last || (b.last === a.last && b.n < a.n)).length); return pos; }

// ── GTEngine sull'anno: si prendono solo le caselle che erano vuote nel periodo scelto ──
function enginePlan(D, tune) {
    const S = D.S, hist = {}, on = id => ruleOn(S, id);
    D.days.forEach((iso, i) => { const h = {}; D.act.forEach(o => { const c = D.code[o.id][i]; if(!c) return; h[o.id] = c === 'ABS' ? { v: '', sub: subOf(D.cell(o.id, i)) || 'x' } : { v: c === 'SM' ? 'S' : c, sub: '' }; }); hist[iso] = h; });
    const rules = { blocks: on('blocchi5'), maxFerie: on('max-ferie'), mBeforeRest: on('mrp'), altMP: on('max2'), eqFest: on('domeniche') || on('festivi-media'), eqOp: on('equita365'), weekendRest: on('weekend'), friRest: on('venerdi'), moveRest: S.order.some(x => x.id === 'riposo-spostato' && x.on), balance: on('riposo-extra'), noFestRest: on('festivo'), sunEq: on('domeniche'), attach: false };
    const opts = { turni: 'pmnsr', nights: Math.max(1, Math.min(2, S.cov.N || 1)), covM: S.cov.M, covP: S.cov.P, maxFerie: S.maxFerie, lookAhead: true, cycles: nights(D), rules, capo: on('capodanno') ? capoOrder(D, +S.from.slice(0, 4)) : null }; Object.assign(opts, tune);
    const ops = D.act.map(o => ({ id: o.id, name: o.name, from: o.since || '', trainee: !!o.learn })), planOf = {}, plans = [], swaps = [], issues = [], changes = [];
    const modelAt = iso => diurni(S, iso).m <= 370 ? '6h' : '7h12';
    for(let y = +S.from.slice(0, 4); y <= +S.to.slice(0, 4); y++) {
        const segs = []; for(let d = y + '-01-01'; d <= y + '-12-31'; d = addDays(d, 1)) { const mo = modelAt(d), l = segs[segs.length - 1]; if(!l || l.mo !== mo) segs.push({ mo, a: d, b: d }); else l.b = d; }
        segs.forEach(sg => { if(sg.b < S.from || sg.a > S.to) return;
            const P = GT.generate({ year: y, ops, hist, histRep: {}, from: S.from > sg.a ? S.from : sg.a, holidays: holidaysFor(y), opts: Object.assign({}, opts, { model: sg.mo, maxRun: !on('fila') ? 7 : sg.mo === '6h' ? 6 : 5 }), extraAbs: [] }); plans.push(P);
            Object.keys(P.cells).forEach(iso => { if(iso < sg.a || iso > sg.b) return; planOf[iso] = P; const H = hist[iso] = hist[iso] || {};
                Object.keys(P.cells[iso]).forEach(id => { const c = P.cells[iso][id]; if(c && !c.off && (c.v || c.sub) && !H[id]) H[id] = { v: c.v, sub: c.sub, gen: true }; }); }); });
    }
    for(let iso = S.from; iso <= S.to; iso = addDays(iso, 1)) { const P = planOf[iso]; if(!P) continue; const i = D.at[iso];
        D.act.forEach(o => { const c = P.cells[iso][o.id]; if(!c || c.off || c.sub || !c.v || c.fixed || D.code[o.id][i]) return; changes.push({ iso, id: o.id, v: c.v }); }); }
    plans.forEach(P => { const inP = x => planOf[x.iso] === P && x.iso >= S.from && x.iso <= S.to;
        (P.swaps || []).forEach(x => { if(inP(x)) swaps.push({ iso: x.iso, out: x.out, in: x.in }); });
        (P.issues || []).forEach(x => { if(x.kind !== 'rep' && inP(x)) issues.push({ iso: x.iso, text: x.text }); }); });
    return { changes, swaps, issues };
}

// ── reperibilità: un titolare al giorno, dalle 13 alle 13 del giorno dopo ──
// Tocca a chi fa mattina quel giorno e il giorno dopo lavora dal pomeriggio in poi: il turnista che fa la notte (M › N) o il
// diurnista di pomeriggio. Si pareggiano sull'anno il totale, le domeniche e i festivi, contando anche quelle già scritte.
const REP_GAP = 4;
function reps(D, plan, M) {
    const S = D.S, old = S.rep, P = D.act.filter(o => !o.learn), y = S.from.slice(0, 4), out = {}, todo = [], bad = [];
    const at = (id, iso) => { const i = D.at[iso]; if(i === undefined) return ''; const k = i - M.i0; return k >= 0 && k < M.n ? M.fin[id][k] : D.code[id][i]; };
    const big = iso => { const i = D.at[iso]; return D.sun[i] || D.hol[i]; };
    const mine = {}, n = {}, f = {}, av = {}; P.forEach(o => { mine[o.id] = new Set(); n[o.id] = f[o.id] = av[o.id] = 0; });
    Object.keys(old).forEach(iso => { const id = old[iso]; if(!mine[id]) return; mine[id].add(iso); if(iso.slice(0, 4) === y && D.at[iso] !== undefined) { n[id]++; if(big(iso)) f[id]++; } });
    // chi è arrivato dopo, o è assente a lungo, si confronta solo sui giorni in cui c'era
    D.days.forEach(iso => { if(iso.slice(0, 4) === y && iso <= S.to) P.forEach(o => { const c = at(o.id, iso); if(c && c !== 'ABS') av[o.id]++; }); });
    const tot = Math.max(1, ...P.map(o => av[o.id])), w = {}; P.forEach(o => w[o.id] = Math.max(0.25, av[o.id] / tot));
    const tier = (id, iso) => { const c = at(id, iso), x = at(id, addDays(iso, 1)); if(!c || c === 'ABS' || x === 'ABS' || !isMorn(c) || c === 'M+N') return -1; if(isNight(x) || isAft(x)) return 0; return !x ? 1 : isRest(x) ? 2 : 3; };
    const near = (id, iso) => { let c = 0; for(let j = 1; j < REP_GAP; j++) { if(mine[id].has(addDays(iso, j))) c += REP_GAP - j; if(mine[id].has(addDays(iso, -j))) c += REP_GAP - j; } return c; };
    const add = (id, iso, s) => { if(s > 0) mine[id].add(iso); else mine[id].delete(iso); n[id] += s; if(big(iso)) f[id] += s; };
    const cost = (id, iso) => { const t = tier(id, iso); return t * 60 + near(id, iso) * 40 + (2 * n[id] + 1) / w[id] + (big(iso) ? 3 * (2 * f[id] + 1) / w[id] : 0); };   // costo di dargliene una in più
    for(let iso = S.repFrom || S.from; iso <= S.to; iso = addDays(iso, 1)) if(!old[iso]) todo.push([iso, P.map(o => o.id).filter(id => tier(id, iso) >= 0)]);
    todo.forEach(([iso, c]) => { const b = c.slice().sort((p, q) => cost(p, iso) - cost(q, iso))[0]; if(b) { out[iso] = b; add(b, iso, 1); } });
    for(let pass = 0, mv = true; mv && pass < 60; pass++) { mv = false; todo.forEach(([iso, c]) => { const a = out[iso]; if(!a) return; add(a, iso, -1); let b = a, v = cost(a, iso); c.forEach(id => { const z = cost(id, iso); if(z < v - 1e-9) { v = z; b = id; } }); add(b, iso, 1); if(b !== a) { out[iso] = b; mv = true; } }); }
    todo.forEach(([iso]) => { const id = out[iso]; if(!id) { bad.push([iso, '', 'nessuno può essere reperibile']); return; } const t = tier(id, iso);
        if(t === 2) bad.push([iso, id, 'è reperibile e il giorno dopo è di riposo']); else if(t === 3) bad.push([iso, id, 'è reperibile e il giorno dopo fa mattina']); });
    const gap = todo.filter(([iso]) => out[iso] && near(out[iso], iso)).map(([iso]) => [iso, out[iso], 'ha un’altra reperibilità a meno di ' + REP_GAP + ' giorni']);
    return { rep: out, bad, gap, n, f };
}

// ── rapporto: ogni regola con quanti casi e quali, poi i numeri di ognuno ──
function report(M, own) {
    const D = M.D, S = D.S, ex = {}, C = { p: {} }, out = {}, day = k => D.days[M.i0 + k];
    M.act.forEach(o => C.p[o.id] = person(M, o.id, ex));
    const put = (id, n, list, txt) => out[id] = { n, ex: list || [], txt: txt || '' };
    ['riposo-smonto', 'max7', 'mrp', 'dopo-smonto', 'festivo', 'max2', 'mn-ultima', 'fila'].forEach(id => { const l = (ex[IX[id]] || []).map(([p, k]) => [day(k), p]).sort((a, b) => a[0] < b[0] ? -1 : 1); put(id, l.length, l); });
    // stesso turno: le coppie di giorni consecutivi si uniscono in un caso solo. Con più notti al giorno più persone fanno per forza lo stesso giro.
    const tl = [], tw = {}; for(let k = 0; k < M.n; k++) twins(M, k, tl); tl.forEach(([a, b, k]) => { const l = tw[a + '|' + b] = tw[a + '|' + b] || [], e = l[l.length - 1]; if(e && e.k === k - 1) { e.k = k; e.d++; } else l.push({ a, b, k0: k - TWIN + 1, k, d: TWIN }); });
    const turn = (id, a, b) => M.fin[id].slice(a, b + 1).filter(isNight).length >= Math.floor((b - a + 1) / 5), T = Object.values(tw).flat().filter(e => M.need < 2 || !turn(e.a, e.k0, e.k)).map(e => [day(e.k0), e.a, 'uguale a ' + ((S.ops.find(o => o.id === e.b) || {}).name || e.b) + ' per ' + e.d + ' giorni']).sort((a, b) => a[0] < b[0] ? -1 : 1); put('gemelli', T.length, T);
    const holes = []; for(let k = 0; k < M.n; k++) { const c = count(M, k); [['mattina', S.cov.M - c.m], ['pomeriggio', S.cov.P - c.p], ['notte', M.need - c.n]].forEach(([t, d]) => { if(d > 0) holes.push([day(k), '', (d > 1 ? 'mancano ' + d : 'manca 1') + ' di ' + t]); }); }
    put('copertura', holes.length, holes);
    const eh = []; M.fk.forEach(k => { const e = extraHol(M, k); [['mattina', e[0]], ['pomeriggio', e[1]]].forEach(([t, d]) => { if(d) eh.push([day(k), '', (d > 1 ? d + ' diurnisti' : '1 diurnista') + ' di troppo di ' + t]); }); });
    const dr = (ex[16] || []).map(([p, k]) => [day(k), p, 'un riposo in più nella settimana']).sort((a, b) => a[0] < b[0] ? -1 : 1); put('due-riposi', dr.length, dr);
    const people = M.act.map(o => { const r = []; saldo(M, o.id, r); const F = M.fin[o.id], x = { id: o.id, nights: 0, sun: sundays(M, o.id), hol: 0, holAv: 0, mn: 0, abs: 0, m: 0, p: 0, rest: 0, end: r.length ? r[r.length - 1] / 60 : 0, out: r.filter(v => Math.abs(v) > 420).length };
        x.learn = !!o.learn; F.forEach((c, k) => { if(isNight(c)) x.nights++; if(c === 'M+N') x.mn++; if(c === 'ABS') x.abs++; if(isMorn(c)) x.m++; if(isAft(c)) x.p++; if(isRest(c)) x.rest++; if(M.hol[k] && !M.sun[k] && c !== 'ABS') { x.holAv++; if(M.work(c)) x.hol++; } if(c === HOME) x.home = (x.home || 0) + 1; }); return x; });
    const nm = id => (S.ops.find(o => o.id === id) || {}).name || id, span = (f, u) => { const q = people.filter(x => !x.learn); if(!q.length) return ''; const l = q.sort((a, b) => f(a) - f(b)), a = l[0], b = l[l.length - 1]; return `da ${u(f(a))} (${nm(a.id)}) a ${u(f(b))} (${nm(b.id)})`; }, diff = f => people.length ? Math.max(...people.map(f)) - Math.min(...people.map(f)) : 0;
    const hh = x => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1).replace('.', ',') + ' h';
    put('domeniche', diff(x => x.sun) > 2 ? diff(x => x.sun) : 0, [], (diff(x => x.sun) ? span(x => x.sun, x => x) : people.length ? people[0].sun + ' per tutti' : '') + (own ? ' nel periodo' : ' nell’anno'));
    put('riposo-extra', people.reduce((a, x) => a + x.out, 0), [], 'saldo a fine periodo ' + span(x => x.end, hh));
    put('equita365', 0, [], 'notti nel periodo ' + span(x => x.nights, x => x));
    // la notte di Capodanno
    const e = D.at[S.to.slice(0, 4) + '-12-31'], ke = e === undefined ? -1 : e - M.i0; if(ke >= 0 && ke < M.n) { const y = +S.to.slice(0, 4), pos = capoOrder(D, y), who = M.act.filter(o => isNight(M.fin[o.id][ke])), l = who.map(o => { const v = capoYears(D, o.id, y); return nm(o.id) + (v.length ? ' (ultima volta ' + v[v.length - 1] + ')' : ' (mai dal 2022)'); });
        const first = Object.keys(pos).filter(id => M.fin[id][ke] !== 'ABS').sort((a, b) => pos[a] - pos[b]), lim = first.length ? pos[first[Math.min(first.length, Math.max(1, who.length)) - 1]] : 0, late = who.filter(o => pos[o.id] > lim).map(o => [day(ke), o.id, 'fa la notte di Capodanno, ma toccherebbe prima ad altri']);
        put('capodanno', late.length, late, who.length ? 'notte a ' + l.join(', ') : ''); }
    const wl = M.act.filter(o => !o.learn).map(o => ({ id: o.id, n: wends(M, o.id) })).sort((a, b) => a.n - b.n);
    put('weekend-liberi', wl.length && wl[wl.length - 1].n - wl[0].n > 2 ? wl[wl.length - 1].n - wl[0].n : 0, [], wl.length ? `da ${wl[0].n} (${nm(wl[0].id)}) a ${wl[wl.length - 1].n} (${nm(wl[wl.length - 1].id)})` + (own ? ' nel periodo' : ' nell’anno') : '');
    const fy = {}; M.act.forEach(o => fy[o.id] = fests(M, o.id)); put('festivo-coppia', eh.length, eh, 'a casa nel festivo ' + span(x => fy[x.id].h, x => x === 1 ? '1 volta' : x + ' volte') + (own ? ' nel periodo' : ' nell’anno')); const rate = x => fy[x.id].a ? Math.round(100 * fy[x.id].w / fy[x.id].a) : 0; put('festivi-media', 0, [], 'festivi lavorati su quelli in cui era disponibile' + (own ? ' nel periodo ' : ' nell’anno ') + span(rate, x => x + '%'));
    // ferie: troppi insieme (la creazione non mette ferie: sono già scritte)
    const fer = []; for(let k = 0; k < M.n; k++) { const n = S.ops.filter(o => ['f', 'v'].includes(subOf(D.cell(o.id, M.i0 + k)))).length; if(n > S.maxFerie) fer.push([day(k), '', n + ' in ferie']); } put('max-ferie', fer.length, fer);
    // blocchi da turnista: dal primo all'ultimo giorno di fila in turno (notte o smonto ogni 5 giorni); oltre 40 giorni = 5 settimane e più di 5 giorni
    const lng = []; M.act.forEach(o => { const seq = D.code[o.id].slice(0, M.i0).concat(M.fin[o.id]); let st = -1, last = -1;
        const end = () => { if(st >= 0 && last - st + 1 > 40 && last >= M.i0) lng.push([D.days[Math.max(st, 0)], o.id, (last - st + 1) + ' giorni in turno']); };
        seq.forEach((c, i) => { if(c === 'N' || c === 'SM') { if(st < 0 || i - last > 6) { end(); st = i; } last = i; } }); end(); });
    put('blocchi5', lng.length, lng);
    const days = []; for(let k = 0; k < M.n; k++) days.push(count(M, k));
    return { rules: out, people, days, need: { M: S.cov.M, P: S.cov.P, N: M.need } };
}

// crea la proposta. S.only: 'turn' = solo turnisti, 'diur' = solo diurnisti, '' = tutto
function create(S, tick) {
    const t0 = Date.now(), D = prepare(S), before = report(model(D, null));
    // più modi di dividere i blocchi: si tiene quello con meno problemi veri (riposo dopo lo smonto, buchi, mattina + notte), poi si ritocca
    let best = null; [[3000, .25, 150], [3000, .25, 60], [600, 1, 60], [100, .25, 150], [100, 1, 60], [3000, .25, 0]].forEach(([pause, absW, festW]) => {   // festW: quanto pesano i festivi nel dividere i blocchi
        const plan = enginePlan(D, { pause, absW, festW }), M = model(D, plan), nf = nightFix(M), t = total(M, makeCache(M)), long = report(M).rules.blocchi5.n, sc = 3 * t[1] + 3 * t[0] + t[10] + .3 * t[2] + long + t[13] / 1000;
        if(!best || sc < best.sc) best = { sc, plan, M, nf }; });
    const plan = best.plan, M = best.M, nf = best.nf, fixes = improve(M, S.ms || 12000, tick) + nf, cells = {}; let n = 0;
    D.act.forEach(o => { const row = {}; M.fin[o.id].forEach((c, k) => { if(!M.wr[o.id][k] || !c || M.cur[o.id][k]) return; row[D.days[M.i0 + k]] = c; n++; }); cells[o.id] = row; });
    // i casi che c'erano già nei turni scritti si tengono separati da quelli nati con la creazione
    const after = report(M); Object.keys(after.rules).forEach(id => { const was = new Set(before.rules[id].ex.map(x => x[0] + x[1] + (x[2] || ''))), R = after.rules[id]; R.old = (R.oldEx = R.ex.filter(x => was.has(x[0] + x[1] + (x[2] || '')))).length; R.ex = R.ex.filter(x => !was.has(x[0] + x[1] + (x[2] || ''))); });
    let R = null; if(S.rep) { R = reps(D, plan, M); after.people.forEach(p => { p.rep = R.n[p.id] || 0; p.repF = R.f[p.id] || 0; }); const L = after.people.filter(p => !p.learn).sort((a, b) => a.rep - b.rep), nm = id => S.ops.find(o => o.id === id).name;
        after.rules['rep-equa'] = { n: R.bad.length, ex: R.bad, old: 0, txt: L.length ? `nell’anno da ${L[0].rep} (${nm(L[0].id)}) a ${L[L.length - 1].rep} (${nm(L[L.length - 1].id)})` : '' }; after.rules['rep-distanza'] = { n: R.gap.length, ex: R.gap, old: 0, txt: '' }; }
    return { rep: R ? R.rep : {}, from: S.from, to: S.to, n, cells, swaps: plan.swaps, issues: plan.issues, fixes, before, after, ms: Date.now() - t0 };
}
function check(S) { return { from: S.from, to: S.to, after: report(model(prepare(S), null, true), true) }; }
// chi partecipa: chi ha turni scritti nelle settimane intorno a oggi, a tempo pieno (il motore conta 36 ore a settimana).
// Così entrano anche gli operatori aggiunti a mano (l'app li salta) e chi inizia fra poco, dal suo primo giorno.
// in affiancamento, non ancora effettivi (Mat, 27/12/2026): fanno mattine e pomeriggi in più, ma non contano nella copertura,
// non fanno notti né reperibilità. Quando Mat dice che uno è effettivo si toglie da qui, in tutte e tre le copie.
const LEARN = ['BEINAT'];
function roster(S, today, choice) {
    const a = addDays(today, -28), b = addDays(today, 28);
    S.ops.forEach(o => {
        let n = 0, first = ''; for(let d = S.first; d <= S.last; d = addDays(d, 1)) { if(isFree((S.cells[d] || {})[o.id])) continue; if(!first) first = d; if(d >= a && d <= b) n++; }
        o.since = first && first > addDays(today, -60) ? first : ''; o.n = n;
        o.why = o.contract !== 36 ? 'contratto da ' + o.contract + ' ore: si fa a mano' : n < 10 ? 'non ha turni in queste settimane' : '';
        o.learn = LEARN.includes(o.id);
        o.lock = o.contract !== 36 || !first; o.in = o.lock ? false : choice && choice[o.id] !== undefined ? !!choice[o.id] : !o.why;
    });
    return S;
}
// da dove partire: il primo giorno da domani da cui, per una settimana di fila, manca sempre il turno a qualcuno (da lì i
// turni sono ancora da fare). Le caselle vuote sparse prima di quel giorno si elencano e basta: di solito sono volute.
function firstEmpty(S, min) {
    const act = S.ops.filter(o => o.in), loose = [], miss = d => act.filter(o => !(o.since && d < o.since) && isFree((S.cells[d] || {})[o.id]));
    for(let d = min; d <= S.last; d = addDays(d, 1)) { const e = miss(d); if(!e.length) continue;
        let k = 1; while(k < 7 && addDays(d, k) <= S.last && miss(addDays(d, k)).length) k++;
        if(k === 7 || addDays(d, k) > S.last) return { from: d, loose };
        e.forEach(o => loose.push([d, o.id])); }
    return { from: '', loose };
}

// da dove le reperibilità sono ancora da fare: una settimana di fila senza nessuno. I giorni sparsi rimasti vuoti prima non si toccano
function firstRep(S, min) { for(let d = min, n = 0; d <= S.last; d = addDays(d, 1)) { n = S.rep[d] ? 0 : n + 1; if(n === 7 || (n && d === S.last)) return addDays(d, 1 - n); } return ''; }

// come si scrive un codice nei turni: S per lo smonto, FESTIVO (ng) per il diurnista a casa nel festivo
const cellOf = c => c === HOME ? { v: '', subV: 'ng' } : { v: c === 'SM' ? 'S' : c, subV: '' };
const API = { cellOf, firstRep, create, check, roster, firstEmpty, isFree, rawOf, subOf, codeOf, isHol, addDays, isoOf, dateOf, CHECKS };
if(typeof self !== 'undefined') self.AutoMotore = API;
if(typeof module !== 'undefined' && module.exports) module.exports = API;
})();
