// ═══ SFONDO E WIDGET DEL TELEFONO (21/12/2026, richiesta di Mat) ═════════════════
// Un'app web non può mettere un widget vero sul telefono, quindi l'app crea un'IMMAGINE con i
// turni, nel formato scelto da ogni operatore:
//  • Schermata di blocco: misura dello schermo, spazio libero in alto per l'orologio;
//  • Sfondo Home: misura dello schermo, riquadro in alto (fra le icone);
//  • Widget fra le icone: riquadro piccolo/medio/grande da mettere col widget Foto (iPhone) o
//    Galleria (Samsung) sulla schermata Home, come una finestra.
// Ognuno sceglie cosa vedere (prossimi giorni o prossimi turni, colleghi in turno, reperibili di
// ogni giorno, reperibili di oggi a fasce con quello di adesso) e i colori (temi o colori suoi):
// le scelte restano per operatore. L'immagine non si aggiorna da sola: per un widget sempre
// aggiornato c'è il calendario del telefono (cal/<nome>.ics e cal/reperibili.ics dal motore).
// Stesso codice nell'app infermieri (index.html) e autisti (js/31-sfondo-telefono.js).
(function () {
    const SFW_THEMES = {
        notte:    { n: 'Notte',     bg: ['#070b1d', '#121a3d', '#26153d'], glow: [['#ef4444', .30, .85, .12], ['#3b82f6', .28, .1, .78], ['#a855f7', .20, .9, .95]], acc: '#f87171' },
        aurora:   { n: 'Aurora',    bg: ['#03201f', '#0b3b4a', '#1c1f5a'], glow: [['#2dd4bf', .34, .15, .2], ['#818cf8', .30, .9, .6], ['#22c55e', .16, .2, .95]], acc: '#5eead4' },
        tramonto: { n: 'Tramonto',  bg: ['#1b1140', '#6b1846', '#c2410c'], glow: [['#fb923c', .40, .8, .1], ['#ec4899', .30, .1, .55], ['#facc15', .18, .7, 1]], acc: '#fdba74', card: 'rgba(20,10,30,.26)' },
        rosso:    { n: 'Rosso 118', bg: ['#170506', '#5c0d12', '#111827'], glow: [['#ef4444', .42, .85, .2], ['#f97316', .2, .1, .9], ['#ffffff', .06, .5, .5]], acc: '#fca5a5' },
        oceano:   { n: 'Oceano',    bg: ['#021526', '#03346e', '#0e7490'], glow: [['#38bdf8', .32, .85, .15], ['#22d3ee', .22, .1, .7], ['#6366f1', .2, .8, .95]], acc: '#7dd3fc' },
        nero:     { n: 'Nero',      bg: ['#000000', '#0a0a0a', '#111111'], glow: [['#ffffff', .07, .8, .1], ['#ef4444', .10, .1, .9], ['#ffffff', .03, .5, .5]], acc: '#ef4444' },
        chiaro:   { n: 'Chiaro',    bg: ['#f8fafc', '#e0e7ff', '#fce7f3'], glow: [['#60a5fa', .30, .9, .15], ['#f472b6', .22, .05, .7], ['#34d399', .16, .8, .95]], acc: '#dc2626' },
        pastello: { n: 'Pastello',  bg: ['#fef3c7', '#fde2e4', '#dbeafe'], glow: [['#fb7185', .22, .9, .1], ['#a78bfa', .2, .1, .8], ['#34d399', .16, .8, .95]], acc: '#e11d48' },
        tuo:      { n: 'I tuoi colori' }
    };
    const SFW_KIND = {
        M: { c: '#fbbf24', ic: 'sun' }, m: { c: '#fbbf24', ic: 'sun' },
        P: { c: '#fb923c', ic: 'sunset' }, p: { c: '#fb923c', ic: 'sunset' },
        N: { c: '#a5b4fc', ic: 'moon' }, SM: { c: '#7dd3fc', ic: 'smonto' }, S: { c: '#7dd3fc', ic: 'smonto' },
        R: { c: '#4ade80', ic: 'rest' }, r: { c: '#4ade80', ic: 'rest' },
        abs: { c: '#f472b6', ic: 'abs' }, note: { c: '#cbd5e1', ic: 'dot' }, work: { c: '#38bdf8', ic: 'dot' }, none: { c: '#94a3b8', ic: 'dot' }
    };
    const SFW_FONT = '"Plus Jakarta Sans", -apple-system, "SF Pro Display", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
    // misure dei widget (proporzioni dei widget Foto di iPhone; su Android si adattano)
    const SFW_WSIZE = { piccolo: { W: 900, H: 900, n: 'Piccolo' }, medio: { W: 1440, H: 674, n: 'Medio' }, grande: { W: 1290, H: 1352, n: 'Grande' },
        // 21/12 (Mat, Samsung): i formati del widget Galleria sono 2x1 (pillola), 2x2 (quasi quadrato, bordi ondulati) e 4x2:
        // stesse proporzioni, così la foto non viene tagliata
        s21: { W: 1200, H: 496, n: '2x1', and: 1 }, s22: { W: 1000, H: 1034, n: '2x2', and: 1 }, s42: { W: 1440, H: 696, n: '4x2', and: 1 } };
    // misure per sistema: iPhone (widget Foto) o Android (widget Galleria di Samsung)
    const SFW_WIOS = ['piccolo', 'medio', 'grande'], SFW_WAND = ['s21', 's22', 's42'];
    function sfwWsizeFor(w, os) {
        if (os === 'android') return SFW_WAND.includes(w) ? w : ({ piccolo: 's22', medio: 's42', grande: 's42' })[w] || 's42';
        return SFW_WIOS.includes(w) ? w : ({ s21: 'medio', s22: 'piccolo', s42: 'medio' })[w] || 'medio';
    }
    const SFW_DEF = { formato: 'blocco', wsize: 'medio', theme: 'notte', c1: '#0f172a', c2: '#7c3aed', acc: '#f43f5e', mode: 'giorni', nGiorni: 7, nTurni: 5, colleghi: false, repGiorno: true, repOggi: false };

    // scelte per operatore (ognuno le sue, anche sullo stesso telefono)
    function sfwKey() { const d = sfwMe(); return 'sfondo_tel__' + (d ? d.originalName : 'ospite'); }
    function sfwLoad() { try { return Object.assign({}, SFW_DEF, JSON.parse(localStorage.getItem(sfwKey()) || '{}')); } catch (e) { return Object.assign({}, SFW_DEF); } }
    let P = null;
    let sfwAutoWas = false, sfwRemoteT = 0;
    function sfwSave() {
        try { localStorage.setItem(sfwKey(), JSON.stringify(P)); } catch (e) {}
        const was = sfwAutoWas; sfwAutoWas = !!(P && P.auto); if (P && (P.auto || was)) sfwSyncRemote();
    }
    // 21/12 sera (Mat: "lo vorrei automatico, senza consumare letture Firebase"): con "Aggiornamento automatico"
    // le scelte vanno anche su Firebase (documento prefs, che il motore legge già: nessuna lettura in più).
    // Il motore disegna l'immagine con le stesse funzioni e la mette nel ramo "sfondi" del repository;
    // il telefono (Comandi rapidi su iPhone, MacroDroid su Android) la scarica da GitHub e la imposta da solo.
    const SFW_SRV = /[?&]server(=|&|$)/.test(location.search);
    function sfwRepo() { return 'centrale118rsm-code/' + (location.pathname.split('/').filter(Boolean)[0] || 'PROVA-MODIFICHE-TURNI'); }
    function sfwAutoUrl(d) { return 'https://raw.githubusercontent.com/' + sfwRepo() + '/sfondi/' + calSlug(d.originalName) + '.jpg'; }
    function sfwSyncRemote() {
        clearTimeout(sfwRemoteT);
        sfwRemoteT = setTimeout(() => {
            const d = sfwMe(); if (!d || !P || SFW_SRV || typeof cfgRef !== 'function' || typeof firebase === 'undefined') return;
            const val = P.auto ? Object.assign({}, P, { scr: sfwScreen(), who: d.originalName, at: Date.now() }) : firebase.firestore.FieldValue.delete();
            try { cfgRef('prefs').set({ [String(d.originalName).toUpperCase()]: { sfondo: val } }, { merge: true }).catch(e => console.warn('Sfondo automatico non salvato:', e)); } catch (e) {}
        }, 2500);
    }
    const sfwCap = s => String(s || '').toLowerCase().replace(/(^|[\s'’.-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
    const hexA = (hex, a) => hex + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');
    function lum(hex) { const n = parseInt(hex.slice(1), 16), f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(n >> 16 & 255) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255); }
    function mix(a, b, t) { const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16), c = s => Math.round((A >> s & 255) * (1 - t) + (B >> s & 255) * t).toString(16).padStart(2, '0'); return '#' + c(16) + c(8) + c(0); }
    function sfwDarken(hex) { return mix(hex, '#000000', .38); }
    // tema completo (anche quello coi colori scelti dall'operatore)
    function sfwTheme(p) {
        let t = SFW_THEMES[p.theme] || SFW_THEMES.notte;
        if (p.theme === 'tuo') t = { bg: [p.c1, mix(p.c1, p.c2, .55), p.c2], glow: [[p.acc, .30, .85, .12], [p.c2, .30, .1, .8], ['#ffffff', .05, .5, .5]], acc: p.acc };
        const dark = (lum(t.bg[0]) + lum(t.bg[1]) + lum(t.bg[2])) / 3 < .35;
        return Object.assign({ ink: dark ? '#f8fafc' : '#0f172a', sub: dark ? 'rgba(226,232,240,.74)' : 'rgba(30,41,59,.68)',
            card: dark ? 'rgba(255,255,255,.085)' : 'rgba(255,255,255,.66)', line: dark ? 'rgba(255,255,255,.16)' : 'rgba(15,23,42,.09)' }, t, { dark });
    }

    // Misura dello schermo in pixel veri (telefono in verticale). Sul computer: misura di un iPhone.
    function sfwScreen() {
        let w = screen.width || 390, h = screen.height || 844; if (w > h) [w, h] = [h, w];
        const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
        if (w > 600 || h / w < 1.6) return { W: 1179, H: 2556 };
        return { W: Math.round(w * dpr), H: Math.round(h * dpr) };
    }
    function sfwSize(p) { return p.formato === 'widget' ? SFW_WSIZE[p.wsize] || SFW_WSIZE.medio : (p.scr && p.scr.W && (SFW_SRV || p.useScr) ? p.scr : sfwScreen()); }

    // ── dati ──
    // turno di reperibilità che parte alle 13 di quel giorno (13-20, 20-24, poi 00-07, 07-13 del giorno dopo)
    function sfwRepLine(R, iso) {
        const a = R.days[iso] || [], b = R.days[repDateAdd(iso, 1)] || [];
        const sl = [[a[2], '13'], [a[3], '20'], [b[0], '00'], [b[1], '07']], seg = [];
        sl.forEach(([w, h]) => { const last = seg[seg.length - 1]; if (last && last.w === (w || '')) return; seg.push({ w: w || '', h }); });
        if (!seg.some(s => s.w)) return null;
        if (seg.length === 1) return [{ w: seg[0].w, t: 'dalle 13' }];
        return seg.filter(s => s.w).map(s => ({ w: s.w, t: 'dalle ' + s.h }));
    }
    // colleghi con lo stesso turno quel giorno
    function sfwColleghi(row, d, code) {
        if (!row || typeof workCode !== 'function') return [];
        const grp = c => (c === 'M' || c === 'm') ? 'M' : (c === 'P' || c === 'p') ? 'P' : c === 'N' ? 'N' : c === 'M+N' ? 'MN' : '';
        const want = grp(code); if (!want) return [];
        return drivers.filter(x => !x.hidden && !x.test && x.originalName !== d.originalName).filter(x => {
            const g = grp(workCode(row, x.idx)); return g === want || (g === 'MN' && (want === 'M' || want === 'N')) || (want === 'MN' && (g === 'M' || g === 'N'));
        }).map(x => sfwCap(x.name));
    }
    function sfwDay(d, R, dt) {
        const iso = ymd(dt), row = repRowOfDate(iso);
        let ev = []; try { ev = row ? dayEvents(row, d).map(e => Object.assign({}, e)) : []; } catch (e) { ev = []; }
        const rl = sfwRepLine(R, iso), mine = rl ? rl.filter(x => x.w === d.originalName) : [];
        const work = ev.find(e => e.kind === 'work');
        return { dt, iso, row, ev, rep: rl, mine: mine.length ? (rl.length === 1 ? 'dalle 13 per 24 ore' : mine.map(x => x.t).join(', ')) : '',
            coll: work ? sfwColleghi(row, d, ev.length > 1 && ev.every(e => e.kind === 'work') ? 'M+N' : work.code) : [] };
    }
    // la notte finisce con lo smonto del giorno dopo (19:45–07:20); lo smonto dice solo "fino alle"
    function sfwNotte(out) {
        out.forEach(dy => dy.ev.forEach(e => {
            if (e.code === 'N' && e.t) { const nx = out.find(z => z.iso === repDateAdd(dy.iso, 1)), sm = nx && nx.ev.find(z => z.code === 'SM' || z.code === 'S'); if (sm && sm.t) e.t = [e.t[0], sm.t[1]]; }
            if ((e.code === 'SM' || e.code === 'S') && e.t) e.until = e.t[1];
        }));
        return out;
    }
    // 21/12 sera (Mat: lento a cambiare tema): i dati si ricalcolano solo se cambiano persona, cosa vedere,
    // giorno o turni; cambiare colori o formato ridisegna e basta
    let sfwDataCache = { k: '', v: null };
    function sfwData(d, p) {
        const now = new Date(), k = [d.originalName, p.mode, p.nGiorni, p.nTurni, ymd(now), p.mode === 'turni' ? now.getHours() + ':' + now.getMinutes() : ''].join('|');
        const R0 = repData();
        if (sfwDataCache.k === k && sfwDataCache.R === R0 && sfwDataCache.raw === finalData) return sfwDataCache.v;
        const v = sfwDataCalc(d, p); sfwDataCache = { k, v, R: R0, raw: finalData }; return v;
    }
    function sfwDataCalc(d, p) {
        const R = repData(), t0 = new Date(); t0.setHours(0, 0, 0, 0);
        const at = i => { const x = new Date(t0); x.setDate(t0.getDate() + i); return x; };
        if (p.mode !== 'turni') { const out = []; for (let i = 0; i <= p.nGiorni; i++) out.push(sfwDay(d, R, at(i))); sfwNotte(out); return out.slice(0, p.nGiorni); }
        // prossimi turni di lavoro (dal prossimo: quello di oggi già finito non conta)
        const out = [], hm = new Date().toTimeString().slice(0, 5), all = [];
        for (let i = 0; i < 70 && out.length < p.nTurni; i++) {
            const dy = sfwDay(d, R, at(i)); all.push(dy);
            if (!dy.ev.some(e => e.kind === 'work' && e.code !== 'SM' && e.code !== 'S')) continue;
            if (i === 0) { const w = dy.ev.filter(e => e.kind === 'work' && e.t && e.code !== 'SM' && e.code !== 'S'), last = w[w.length - 1]; if (last && last.code !== 'N' && last.t[1] > last.t[0] && last.t[1] <= hm) continue; }
            out.push(dy);
        }
        all.push(sfwDay(d, R, at(all.length)));
        sfwNotte(all);
        out.forEach(dy => { dy.ev = dy.ev.filter(e => e.kind === 'work' && e.code !== 'SM' && e.code !== 'S'); });
        return out;
    }
    // reperibili di oggi a fasce (00-07, 07-13, 13-20, 20-24) e quella di adesso
    function sfwRepOggi() {
        const R = repData(), now = new Date(), a = R.days[ymd(now)] || ['', '', '', ''], h = now.getHours();
        const cur = h < 7 ? 0 : h < 13 ? 1 : h < 20 ? 2 : 3;
        return [['00', '07'], ['07', '13'], ['13', '20'], ['20', '24']].map(([s, e], i) => ({ t: s + '–' + e, who: a[i] || '', w: a[i] ? sfwCap(repDisplayName(a[i])) : '—', now: i === cur }));
    }

    // ── disegno ──
    function rr(x, X, y, w, h, r) { r = Math.min(r, h / 2, w / 2); x.beginPath(); x.moveTo(X + r, y); x.arcTo(X + w, y, X + w, y + h, r); x.arcTo(X + w, y + h, X, y + h, r); x.arcTo(X, y + h, X, y, r); x.arcTo(X, y, X + w, y, r); x.closePath(); }
    function sfwIcon(x, kind, cx, cy, s, col, bgInk) {
        x.save(); x.strokeStyle = col; x.fillStyle = col; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = s * .13;
        if (kind === 'sun') {
            x.beginPath(); x.arc(cx, cy, s * .24, 0, 7); x.fill();
            for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; x.beginPath(); x.moveTo(cx + Math.cos(a) * s * .36, cy + Math.sin(a) * s * .36); x.lineTo(cx + Math.cos(a) * s * .48, cy + Math.sin(a) * s * .48); x.stroke(); }
        } else if (kind === 'sunset') {
            const by = cy + s * .14;
            x.beginPath(); x.arc(cx, by, s * .26, Math.PI, 0); x.closePath(); x.fill();
            [-.5, -.25, 0, .25, .5].forEach(k => { const a = Math.PI * (1.5 + k * .8); x.beginPath(); x.moveTo(cx + Math.cos(a) * s * .36, by + Math.sin(a) * s * .36); x.lineTo(cx + Math.cos(a) * s * .48, by + Math.sin(a) * s * .48); x.stroke(); });
            x.beginPath(); x.moveTo(cx - s * .46, by + s * .02); x.lineTo(cx + s * .46, by + s * .02); x.stroke();
            x.globalAlpha = .6; x.beginPath(); x.moveTo(cx - s * .28, by + s * .2); x.lineTo(cx + s * .28, by + s * .2); x.stroke();
        } else if (kind === 'moon' || kind === 'smonto') {
            // falce di luna: cerchio pieno meno un cerchio spostato (su una tela a parte)
            const k = Math.ceil(s * 1.2), o = document.createElement('canvas'); o.width = o.height = k; const q = o.getContext('2d');
            q.fillStyle = col; q.beginPath(); q.arc(k / 2, k / 2, s * .36, 0, 7); q.fill();
            q.globalCompositeOperation = 'destination-out'; q.beginPath(); q.arc(k / 2 + s * .2, k / 2 - s * .16, s * .3, 0, 7); q.fill();
            if (kind === 'smonto') { q.beginPath(); q.arc(k / 2 + s * .32, k / 2 + s * .36, s * .2, 0, 7); q.fill(); }
            x.drawImage(o, cx - k / 2, cy - k / 2);
            if (kind === 'moon') { x.beginPath(); x.arc(cx + s * .3, cy + s * .2, s * .05, 0, 7); x.fill(); x.beginPath(); x.arc(cx + s * .38, cy - s * .36, s * .04, 0, 7); x.fill(); }
            else { x.lineWidth = s * .09; x.beginPath(); x.moveTo(cx + s * .18, cy + s * .36); x.lineTo(cx + s * .48, cy + s * .36); x.moveTo(cx + s * .37, cy + s * .25); x.lineTo(cx + s * .48, cy + s * .36); x.lineTo(cx + s * .37, cy + s * .47); x.stroke(); }
        } else if (kind === 'rest') {
            x.font = `800 ${s * .46}px ${SFW_FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
            x.fillText('z', cx - s * .14, cy + s * .12); x.font = `800 ${s * .32}px ${SFW_FONT}`; x.fillText('z', cx + s * .14, cy - s * .1); x.font = `800 ${s * .22}px ${SFW_FONT}`; x.fillText('z', cx + s * .32, cy - s * .3);
        } else if (kind === 'abs') {
            rr(x, cx - s * .38, cy - s * .2, s * .76, s * .52, s * .1); x.fill();
            x.lineWidth = s * .09; rr(x, cx - s * .15, cy - s * .38, s * .3, s * .22, s * .06); x.stroke();
            x.fillStyle = bgInk; x.fillRect(cx - s * .38, cy + s * .02, s * .76, s * .05);
        } else { x.beginPath(); x.arc(cx, cy, s * .2, 0, 7); x.fill(); }
        x.restore();
    }
    function sfwFit(x, txt, maxW) { if (maxW <= 0) return ''; if (x.measureText(txt).width <= maxW) return txt; let t = txt; while (t.length > 1 && x.measureText(t + '…').width > maxW) t = t.slice(0, -1); return t + '…'; }
    function sfwBg(x, T, W, H) {
        const g = x.createLinearGradient(0, 0, W * .35, H); g.addColorStop(0, T.bg[0]); g.addColorStop(.55, T.bg[1]); g.addColorStop(1, T.bg[2]);
        x.fillStyle = g; x.fillRect(0, 0, W, H);
        T.glow.forEach(([c, a, gx, gy]) => { const rg = x.createRadialGradient(gx * W, gy * H, 0, gx * W, gy * H, Math.max(W * .95, H * .5)); rg.addColorStop(0, hexA(c, a)); rg.addColorStop(1, hexA(c, 0)); x.fillStyle = rg; x.fillRect(0, 0, W, H); });
    }
    function sfwEcg(x, T, W, ey, u) {
        x.save(); x.globalAlpha = T.dark ? .22 : .18; x.strokeStyle = T.acc; x.lineWidth = 2 * u; x.lineJoin = 'round';
        x.beginPath(); x.moveTo(0, ey);
        [[.30, 0], [.36, 0], [.39, -6], [.42, 0], [.45, 0], [.47, 10], [.50, -38], [.53, 22], [.555, 0], [.62, 0], [.66, -8], [.70, 0], [1, 0]].forEach(([px, py]) => x.lineTo(px * W, ey + py * u));
        x.stroke(); x.restore();
    }
    const DOW = ['DOM', 'LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB'];
    const sfwFest = dt => dt.getDay() === 0 || (typeof HOLIDAYS !== 'undefined' && !!HOLIDAYS[`${dt.getMonth()}-${dt.getDate()}`]);
    const sfwIsToday = dt => ymd(dt) === ymd(new Date());
    function sfwHours(ev) { return ev.filter(e => e.t).map(e => e.until ? 'fino alle ' + e.until : e.t[0] + '–' + e.t[1]).join(' · '); }
    function sfwLabel(ev) { return ev.map(e => e.t ? String(e.label).replace(/ diurno$/i, '') : e.label).join(' + '); }
    function sfwKindOf(e) { return SFW_KIND[e.kind === 'abs' ? 'abs' : e.code] || SFW_KIND[e.kind] || SFW_KIND.none; }
    // righe sotto il turno: reperibilità e colleghi
    function sfwSubLines(dy, p) {
        const L = [];
        if (dy.mine) L.push({ k: 'me', t: 'SEI REPERIBILE · ' + dy.mine });
        else if (p.repGiorno && dy.rep) L.push({ k: 'rep', t: 'Rep. ' + dy.rep.map(s => sfwCap(repDisplayName(s.w)) + (dy.rep.length > 1 ? ' ' + s.t : '')).join(' · ') + (dy.rep.length === 1 ? ' · dalle 13' : '') });
        if (p.colleghi && dy.coll.length) L.push({ k: 'coll', t: 'Con ' + dy.coll.join(', ') });
        return L;
    }
    function sfwPeople(x, cx, cy, r, col) { x.save(); x.fillStyle = col; x.beginPath(); x.arc(cx, cy - r * .45, r * .48, 0, 7); x.fill(); x.beginPath(); x.ellipse(cx, cy + r * .75, r * .9, r * .55, 0, Math.PI, 0); x.fill(); x.restore(); }
    // Riquadro con i turni nel rettangolo (X, Y, w): restituisce l'altezza. Con dry=true misura soltanto.
    function sfwPanel(x, T, d, p, days, X, Y, w, k, opt) {
        const glass = opt.glass, pad = 18 * k, headH = 52 * k;
        const rows = days.map(dy => { const sub = sfwSubLines(dy, p); return { dy, sub, h: (52 + sub.length * 17) * k }; });
        const ro = p.repOggi ? 92 * k : 0;
        const H = headH + rows.reduce((s, r) => s + r.h, 0) + (rows.length ? 0 : 40 * k) + ro + 10 * k;
        if (opt.dry) return H;
        if (glass) {
            x.save(); x.shadowColor = 'rgba(0,0,0,' + (T.dark ? .35 : .12) + ')'; x.shadowBlur = 30 * k; x.shadowOffsetY = 10 * k;
            rr(x, X, Y, w, H, 26 * k); x.fillStyle = T.card; x.fill(); x.restore();
            rr(x, X, Y, w, H, 26 * k); x.lineWidth = 1.2 * k; x.strokeStyle = T.line; x.stroke();
        }
        const ix = X + pad, right = X + w - pad;
        x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.fillStyle = T.sub; x.font = `700 ${11 * k}px ${SFW_FONT}`;
        if (x.letterSpacing !== undefined) x.letterSpacing = (1.6 * k) + 'px';
        x.fillText(p.mode === 'turni' ? (days.length === 1 ? 'IL PROSSIMO TURNO' : 'I PROSSIMI ' + days.length + ' TURNI') : 'I PROSSIMI GIORNI', ix, Y + 24 * k);
        if (x.letterSpacing !== undefined) x.letterSpacing = '0px';
        x.fillStyle = T.ink; x.font = `800 ${19 * k}px ${SFW_FONT}`; x.fillText(sfwFit(x, sfwCap(d.name), w * .6), ix, Y + 44 * k);
        x.textAlign = 'right'; x.font = `800 ${12 * k}px ${SFW_FONT}`;
        const bt = typeof TEAM_AS !== 'undefined' && TEAM_AS ? '118 · AUTISTI' : '118 · INFERMIERI', bw = x.measureText(bt).width + 18 * k, bx = right - bw + 2 * k;
        rr(x, bx, Y + 18 * k, bw, 24 * k, 12 * k); x.fillStyle = hexA(T.acc, T.dark ? .19 : .14); x.fill();
        x.fillStyle = T.dark ? T.acc : sfwDarken(T.acc); x.fillText(bt, bx + bw - 9 * k, Y + 34.5 * k); x.textAlign = 'left';
        let ry = Y + headH;
        if (!rows.length) { x.fillStyle = T.sub; x.font = `600 ${14 * k}px ${SFW_FONT}`; x.fillText('Nessun turno in calendario', ix, ry + 26 * k); ry += 40 * k; }
        rows.forEach((r, i) => {
            const dy = r.dy, today = sfwIsToday(dy.dt), fest = sfwFest(dy.dt), rowH = r.h;
            if (today) { rr(x, X + 8 * k, ry + 3 * k, w - 16 * k, rowH - 6 * k, 18 * k); x.fillStyle = T.dark ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.85)'; x.fill(); }
            else if (i > 0) { x.fillStyle = T.line; x.fillRect(ix, ry, right - ix, 1 * k); }
            const top = ry + 8 * k, cx0 = ix + 20 * k;
            x.textAlign = 'center'; x.fillStyle = fest ? (T.dark ? '#fca5a5' : '#dc2626') : T.sub; x.font = `700 ${10 * k}px ${SFW_FONT}`;
            x.fillText(today ? 'OGGI' : DOW[dy.dt.getDay()], cx0, top + 14 * k);
            x.fillStyle = fest ? (T.dark ? '#fecaca' : '#dc2626') : T.ink; x.font = `800 ${20 * k}px ${SFW_FONT}`; x.fillText(String(dy.dt.getDate()), cx0, top + 35 * k);
            x.textAlign = 'left';   // 21/12: senza orari (riposo, assenze) restava centrato e il testo finiva sopra l'icona
            const ev = dy.ev.length ? dy.ev : [{ kind: 'none', code: '', label: 'Nessun turno' }];
            const k0 = sfwKindOf(ev[0]), icx = ix + 64 * k, icy = top + 19 * k, isz = 30 * k;
            x.beginPath(); x.arc(icx, icy, isz * .62, 0, 7); x.fillStyle = hexA(k0.c, T.dark ? .18 : .23); x.fill();
            sfwIcon(x, k0.ic, icx, icy, isz, T.dark ? k0.c : sfwDarken(k0.c), T.dark ? T.bg[1] : '#ffffff');
            if (ev[1]) { const k1 = sfwKindOf(ev[1]); x.beginPath(); x.arc(icx + isz * .52, icy + isz * .42, isz * .32, 0, 7); x.fillStyle = T.dark ? T.bg[1] : '#fff'; x.fill(); sfwIcon(x, k1.ic, icx + isz * .52, icy + isz * .42, isz * .5, T.dark ? k1.c : sfwDarken(k1.c), T.bg[1]); }
            const tx = icx + 30 * k, tMax = right - tx, ty = top + 24.5 * k, hours = sfwHours(ev);
            let hw = 0; if (hours) { x.font = `600 ${13 * k}px ${SFW_FONT}`; hw = x.measureText(hours).width; x.textAlign = 'right'; x.fillStyle = T.sub; x.fillText(hours, right, ty); x.textAlign = 'left'; }
            x.font = `${today ? 800 : 700} ${16 * k}px ${SFW_FONT}`; x.fillStyle = ev[0].kind === 'none' ? T.sub : T.ink;
            x.fillText(sfwFit(x, sfwLabel(ev), tMax - hw - 10 * k), tx, ty);
            r.sub.forEach((s, j) => {
                const ly = ty + 19 * k + j * 17 * k;
                if (s.k === 'me') {
                    x.font = `800 ${10.5 * k}px ${SFW_FONT}`; const bw2 = Math.min(tMax, x.measureText(s.t).width + 20 * k);
                    rr(x, tx - 2 * k, ly - 12 * k, bw2, 17 * k, 8.5 * k); x.fillStyle = '#ef4444'; x.fill(); x.fillStyle = '#ffffff'; x.fillText(sfwFit(x, s.t, bw2 - 16 * k), tx + 8 * k, ly + 0.5 * k);
                } else {
                    x.font = `600 ${11.5 * k}px ${SFW_FONT}`;
                    if (s.k === 'rep') { x.beginPath(); x.arc(tx + 3.5 * k, ly - 4 * k, 3.5 * k, 0, 7); x.fillStyle = T.dark ? '#f87171' : '#dc2626'; x.fill(); }
                    else sfwPeople(x, tx + 3.5 * k, ly - 4.5 * k, 4.2 * k, T.dark ? '#93c5fd' : '#2563eb');
                    x.fillStyle = T.sub; x.fillText(sfwFit(x, s.t, tMax - 12 * k), tx + 12 * k, ly);
                }
            });
            ry += rowH;
        });
        if (p.repOggi) sfwRepStrip(x, T, X + 8 * k, ry + 4 * k, w - 16 * k, k);
        return H;
    }
    // striscia "Reperibili di oggi": 4 fasce, quella di adesso evidenziata
    function sfwRepStrip(x, T, X, Y, w, k) {
        const f = sfwRepOggi();
        rr(x, X, Y, w, 82 * k, 18 * k); x.fillStyle = T.dark ? 'rgba(239,68,68,.10)' : 'rgba(220,38,38,.07)'; x.fill();
        x.textAlign = 'left'; x.fillStyle = T.dark ? '#fca5a5' : '#b91c1c'; x.font = `800 ${10.5 * k}px ${SFW_FONT}`;
        if (x.letterSpacing !== undefined) x.letterSpacing = (1.2 * k) + 'px';
        x.fillText('REPERIBILI DI OGGI', X + 12 * k, Y + 18 * k); if (x.letterSpacing !== undefined) x.letterSpacing = '0px';
        const cw = (w - 16 * k) / 4;
        f.forEach((s, i) => {
            const cx = X + 8 * k + i * cw;
            if (s.now) { rr(x, cx + 2 * k, Y + 26 * k, cw - 4 * k, 50 * k, 12 * k); x.fillStyle = '#ef4444'; x.fill(); }
            x.textAlign = 'center'; x.fillStyle = s.now ? 'rgba(255,255,255,.92)' : T.sub; x.font = `700 ${10 * k}px ${SFW_FONT}`;
            x.fillText(s.now ? 'ADESSO' : s.t, cx + cw / 2, Y + 42 * k);
            x.fillStyle = s.now ? '#ffffff' : T.ink; x.font = `${s.now ? 800 : 700} ${12.5 * k}px ${SFW_FONT}`;
            x.fillText(sfwFit(x, s.w, cw - 10 * k), cx + cw / 2, Y + 60 * k);
            if (s.now) { x.font = `600 ${9 * k}px ${SFW_FONT}`; x.fillStyle = 'rgba(255,255,255,.85)'; x.fillText(s.t, cx + cw / 2, Y + 71 * k); }
        });
        x.textAlign = 'left';
    }
    function sfwFoot(x, T, cx, y, k) {
        const now = new Date();
        x.textAlign = 'center'; x.fillStyle = T.sub; x.font = `600 ${10.5 * k}px ${SFW_FONT}`;
        x.fillText('Aggiornato ' + now.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }) + ' alle ' + now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) + ' · Turni 118 RSM', cx, y);
        x.textAlign = 'left';
    }
    // adatta allo spazio: rimpicciolisce fino al 62%, poi toglie le ultime righe
    function sfwFitDays(x, T, d, p, days, w, avail, u, opt) {
        let k = u, list = days.slice();
        for (let guard = 0; guard < 40; guard++) {
            const h = sfwPanel(x, T, d, p, list, 0, 0, w, k, Object.assign({}, opt, { dry: true }));
            if (h <= avail + .5) return { k, list, h };
            const nk = k * avail / h;
            if (nk >= u * .62) { k = nk; continue; }
            if (list.length <= 1) return { k: nk, list, h: avail };
            k = u * .62; list = list.slice(0, -1);
        }
        return { k, list, h: avail };
    }
    // sc < 1: anteprima piccola (molto più veloce); l'immagine da salvare si fa a misura piena
    function sfwDraw(cv, d, p, sc) {
        const { W, H } = sfwSize(p); sc = sc || 1; cv.width = Math.round(W * sc); cv.height = Math.round(H * sc);
        const x = cv.getContext('2d'), T = sfwTheme(p), days = sfwData(d, p);
        x.setTransform(sc, 0, 0, sc, 0, 0);
        sfwBg(x, T, W, H);
        if (p.formato === 'widget') return sfwDrawWidget(x, cv, T, d, p, days, W, H);
        const u = W / 390, padX = 16 * u, cw = W - padX * 2, footH = 30 * u, home = p.formato === 'home';
        const top = home ? H * .075 : H * .345, bottom = home ? H * .80 : H * .875;
        if (!home) sfwEcg(x, T, W, H * .315, u);
        const f = sfwFitDays(x, T, d, p, days, cw, bottom - top - footH, u, { glass: true });
        const y0 = home ? top : top + Math.max(0, (bottom - top - f.h - footH) * .35);
        sfwPanel(x, T, d, p, f.list, padX, y0, cw, f.k, { glass: true });
        sfwFoot(x, T, W / 2, y0 + f.h + 22 * u, u);
        if (home) sfwEcg(x, T, W, Math.min(H * .86, y0 + f.h + 64 * u), u);
        return cv;
    }
    // widget fra le icone: lo sfondo è già il riquadro (il telefono lo arrotonda da solo)
    function sfwDrawWidget(x, cv, T, d, p, days, W, H) {
        if (p.wsize === 'piccolo' || p.wsize === 's22') return sfwDrawSmall(x, cv, T, d, p, days, W, H);
        if (p.wsize === 'medio' || p.wsize === 's42') return sfwDrawMedium(x, cv, T, d, p, days, W, H);
        if (p.wsize === 's21') return sfwDrawPill(x, cv, T, d, p, days, W, H);
        const u = W / 360, pad = 4 * u;
        const f = sfwFitDays(x, T, d, p, days, W - pad * 2, H - pad * 2, u, { glass: false });
        sfwPanel(x, T, d, p, f.list, pad, pad + Math.max(0, (H - pad * 2 - f.h) / 2), W - pad * 2, f.k, { glass: false });
        return cv;
    }
    // widget medio: i giorni uno accanto all'altro (come le previsioni del tempo), al massimo 4
    function sfwDrawMedium(x, cv, T, d, p, days, W, H) {
        const u = W / 340, L = 14 * u, list = days.slice(0, 4), n = Math.max(1, list.length);
        x.textBaseline = 'alphabetic'; x.textAlign = 'left';
        x.fillStyle = T.sub; x.font = `800 ${8.5 * u}px ${SFW_FONT}`; if (x.letterSpacing !== undefined) x.letterSpacing = (1 * u) + 'px';
        x.fillText(p.mode === 'turni' ? (n === 1 ? 'IL PROSSIMO TURNO' : 'I PROSSIMI ' + n + ' TURNI') : 'I PROSSIMI GIORNI', L, 20 * u); if (x.letterSpacing !== undefined) x.letterSpacing = '0px';
        x.fillStyle = T.ink; x.font = `800 ${11 * u}px ${SFW_FONT}`; const nm = sfwCap(d.name); x.textAlign = 'right';
        const ro = (p.repOggi || p.repGiorno) ? sfwRepOggi().find(s => s.now) : null;
        if (ro) { const me = ro.who === d.originalName, t = me ? 'SEI REPERIBILE ADESSO' : 'Rep. adesso: ' + ro.w; x.font = `800 ${8.5 * u}px ${SFW_FONT}`; const bw = x.measureText(t).width + 14 * u;
            rr(x, W - L - bw, 9 * u, bw, 16 * u, 8 * u); x.fillStyle = me ? '#ef4444' : (T.dark ? 'rgba(239,68,68,.2)' : 'rgba(220,38,38,.10)'); x.fill();
            x.fillStyle = me ? '#fff' : (T.dark ? '#fecaca' : '#b91c1c'); x.fillText(t, W - L - 7 * u, 20 * u); }
        else { x.fillText(nm, W - L, 20 * u); }
        x.textAlign = 'left';
        if (!list.length) { x.fillStyle = T.sub; x.font = `700 ${13 * u}px ${SFW_FONT}`; x.fillText('Nessun turno in calendario', L, 80 * u); return cv; }
        const top = 32 * u, cw = (W - 2 * L + 8 * u) / n, ch = H - top - 10 * u;
        list.forEach((dy, i) => {
            const cx = L - 4 * u + i * cw, mid = cx + cw / 2, today = sfwIsToday(dy.dt), fest = sfwFest(dy.dt);
            rr(x, cx + 3 * u, top, cw - 6 * u, ch, 14 * u); x.fillStyle = today ? (T.dark ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.9)') : (T.dark ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.5)'); x.fill();
            x.textAlign = 'center';
            x.fillStyle = fest ? (T.dark ? '#fca5a5' : '#dc2626') : T.sub; x.font = `700 ${8.5 * u}px ${SFW_FONT}`;
            x.fillText(today ? 'OGGI' : DOW[dy.dt.getDay()] + ' ' + dy.dt.getDate(), mid, top + 15 * u);
            const ev = dy.ev.length ? dy.ev : [{ kind: 'none', label: 'Nessun turno' }], k0 = sfwKindOf(ev[0]);
            x.beginPath(); x.arc(mid, top + 36 * u, 13 * u, 0, 7); x.fillStyle = hexA(k0.c, T.dark ? .2 : .25); x.fill();
            sfwIcon(x, k0.ic, mid, top + 36 * u, 20 * u, T.dark ? k0.c : sfwDarken(k0.c), T.bg[1]);
            x.fillStyle = T.ink; x.font = `800 ${11.5 * u}px ${SFW_FONT}`; x.fillText(sfwFit(x, sfwLabel(ev), cw - 14 * u), mid, top + 64 * u);
            x.fillStyle = T.sub; x.font = `600 ${9 * u}px ${SFW_FONT}`; x.fillText(sfwFit(x, sfwHours(ev).replace('fino alle ', 'fino ') || ' ', cw - 12 * u), mid, top + 77 * u);
            let y = top + 92 * u; const sub = sfwSubLines(dy, p);
            sub.forEach(sl => { if (y > top + ch - 4 * u) return;
                if (sl.k === 'me') { x.font = `800 ${7.5 * u}px ${SFW_FONT}`; const bw = Math.min(cw - 12 * u, x.measureText('REPERIBILE').width + 10 * u); rr(x, mid - bw / 2, y - 9 * u, bw, 12 * u, 6 * u); x.fillStyle = '#ef4444'; x.fill(); x.fillStyle = '#fff'; x.fillText('REPERIBILE', mid, y); }
                else { x.font = `600 ${8 * u}px ${SFW_FONT}`; x.fillStyle = sl.k === 'rep' ? (T.dark ? '#fca5a5' : '#b91c1c') : T.sub;
                    const t = sl.k === 'rep' ? 'Rep. ' + sfwCap(repDisplayName(dy.rep[0].w)) + (dy.rep.length > 1 ? ' +' + (dy.rep.length - 1) : '') : sl.t; x.fillText(sfwFit(x, t, cw - 12 * u), mid, y); }
                y += 12 * u; });
        });
        x.textAlign = 'left';
        return cv;
    }
    // widget 2x1 di Samsung (pillola): le estremità sono mezzi cerchi, quindi l'icona sta nel cerchio di sinistra
    // e il testo nel mezzo; il prossimo turno e il reperibile di adesso
    function sfwDrawPill(x, cv, T, d, p, days, W, H) {
        const u = H / 100, cx = H / 2, tx = H / 2 + 44 * u, tw = W - tx - H * .22;
        const nx = (p.mode === 'turni' ? days : days.filter(dy => dy.ev.length))[0];
        x.textBaseline = 'alphabetic'; x.textAlign = 'left';
        if (!nx) { x.fillStyle = T.sub; x.font = `700 ${16 * u}px ${SFW_FONT}`; x.fillText('Nessun turno', tx, 56 * u); return cv; }
        const ev = nx.ev, k0 = sfwKindOf(ev[0]);
        x.beginPath(); x.arc(cx, H / 2, 30 * u, 0, 7); x.fillStyle = hexA(k0.c, T.dark ? .2 : .25); x.fill();
        sfwIcon(x, k0.ic, cx, H / 2, 42 * u, T.dark ? k0.c : sfwDarken(k0.c), T.bg[1]);
        const when = sfwIsToday(nx.dt) ? 'OGGI' : nx.iso === repDateAdd(ymd(new Date()), 1) ? 'DOMANI' : nx.dt.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' }).toUpperCase();
        const hrs = sfwHours(ev);
        x.fillStyle = T.sub; x.font = `800 ${11 * u}px ${SFW_FONT}`; x.fillText(sfwFit(x, when + (hrs ? ' · ' + hrs : ''), tw), tx, 30 * u);
        x.fillStyle = T.ink; x.font = `800 ${24 * u}px ${SFW_FONT}`; x.fillText(sfwFit(x, sfwLabel(ev), tw), tx, 58 * u);
        const ro = (p.repOggi || p.repGiorno) ? sfwRepOggi().find(s => s.now) : null;
        if (ro) {
            const me = ro.who === d.originalName, t = me ? 'SEI REPERIBILE ORA' : 'Rep. ora: ' + ro.w;
            x.font = `800 ${11 * u}px ${SFW_FONT}`; const bw = Math.min(tw, x.measureText(t).width + 16 * u);
            rr(x, tx - 2 * u, 66 * u, bw, 19 * u, 9.5 * u); x.fillStyle = me ? '#ef4444' : (T.dark ? 'rgba(239,68,68,.2)' : 'rgba(220,38,38,.10)'); x.fill();
            x.fillStyle = me ? '#fff' : (T.dark ? '#fecaca' : '#b91c1c'); x.fillText(sfwFit(x, t, bw - 14 * u), tx + 6 * u, 79.5 * u);
        } else { x.fillStyle = T.sub; x.font = `700 ${11 * u}px ${SFW_FONT}`; x.fillText(sfwFit(x, sfwCap(d.name) + ' · 118', tw), tx, 80 * u); }
        return cv;
    }
    // widget piccolo: il prossimo turno in grande e il reperibile di adesso
    function sfwDrawSmall(x, cv, T, d, p, days, W, H) {
        const u = W / 170, L = 14 * u;
        const nx = (p.mode === 'turni' ? days : days.filter(dy => dy.ev.length))[0];
        x.textBaseline = 'alphabetic'; x.textAlign = 'left';
        x.fillStyle = T.sub; x.font = `800 ${8.5 * u}px ${SFW_FONT}`; if (x.letterSpacing !== undefined) x.letterSpacing = (1 * u) + 'px';
        x.fillText(p.mode === 'turni' ? 'PROSSIMO TURNO' : 'OGGI', L, 22 * u); if (x.letterSpacing !== undefined) x.letterSpacing = '0px';
        x.textAlign = 'right'; x.fillStyle = T.dark ? T.acc : sfwDarken(T.acc); x.font = `800 ${9 * u}px ${SFW_FONT}`; x.fillText('118', W - L, 22 * u); x.textAlign = 'left';
        if (!nx) { x.fillStyle = T.sub; x.font = `700 ${13 * u}px ${SFW_FONT}`; x.fillText('Nessun turno', L, 80 * u); return cv; }
        const ev = nx.ev, k0 = sfwKindOf(ev[0]);
        x.beginPath(); x.arc(L + 17 * u, 50 * u, 17 * u, 0, 7); x.fillStyle = hexA(k0.c, T.dark ? .2 : .25); x.fill();
        sfwIcon(x, k0.ic, L + 17 * u, 50 * u, 26 * u, T.dark ? k0.c : sfwDarken(k0.c), T.bg[1]);
        const when = sfwIsToday(nx.dt) ? 'Oggi' : nx.iso === repDateAdd(ymd(new Date()), 1) ? 'Domani' : sfwCap(nx.dt.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' }));
        x.fillStyle = T.sub; x.font = `700 ${10 * u}px ${SFW_FONT}`; x.fillText(when, L + 40 * u, 47 * u);
        x.fillStyle = T.ink; x.font = `800 ${11 * u}px ${SFW_FONT}`; x.fillText(sfwFit(x, sfwHours(ev), W - L - 40 * u - L), L + 40 * u, 61 * u);
        x.font = `800 ${21 * u}px ${SFW_FONT}`; x.fillText(sfwFit(x, sfwLabel(ev), W - 2 * L), L, 96 * u);
        if (p.colleghi && nx.coll.length) { x.fillStyle = T.sub; x.font = `600 ${9.5 * u}px ${SFW_FONT}`; x.fillText(sfwFit(x, 'Con ' + nx.coll.join(', '), W - 2 * L), L, 114 * u); }
        // reperibile di adesso (o il mio badge)
        const ro = sfwRepOggi().find(s => s.now), me = ro && ro.who === d.originalName;
        const t = me ? 'SEI REPERIBILE ADESSO' : (p.repOggi || p.repGiorno) ? 'Rep. adesso: ' + (ro ? ro.w : '—') : '';
        if (t) {
            const by = H - 34 * u; rr(x, L - 4 * u, by, W - 2 * L + 8 * u, 22 * u, 11 * u); x.fillStyle = me ? '#ef4444' : (T.dark ? 'rgba(239,68,68,.18)' : 'rgba(220,38,38,.10)'); x.fill();
            x.fillStyle = me ? '#fff' : (T.dark ? '#fecaca' : '#b91c1c'); x.font = `800 ${9.5 * u}px ${SFW_FONT}`; x.fillText(sfwFit(x, t, W - 2 * L - 8 * u), L + 4 * u, by + 14.5 * u);
        }
        return cv;
    }

    // ── finestra ──
    function sfwMe() { try { return (typeof myCalDriver === 'function' && myCalDriver()) || prefMe(); } catch (e) { return prefMe(); } }
    function sfwOs() { const ua = navigator.userAgent; return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'pc'; }
    function sfwCss() {
        if (document.getElementById('sfw-css')) return;
        const s = document.createElement('style'); s.id = 'sfw-css'; s.textContent = `
        #sfw-modal{position:fixed;inset:0;z-index:10050;background:rgba(2,6,23,.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center;opacity:0;transition:opacity .25s}
        #sfw-modal.open{opacity:1}
        #sfw-modal .sfw-box{background:var(--bg-card,#fff);color:var(--text-main,#0f172a);width:100%;max-width:560px;max-height:94vh;max-height:94dvh;overflow:auto;border-radius:24px 24px 0 0;padding:14px 16px calc(18px + env(safe-area-inset-bottom));box-shadow:0 -10px 40px rgba(0,0,0,.3);transform:translateY(30px);transition:transform .25s;font-family:inherit}
        #sfw-modal.open .sfw-box{transform:none}
        @media (min-width:700px){#sfw-modal{align-items:center}#sfw-modal .sfw-box{border-radius:24px}}
        .sfw-h{display:flex;align-items:center;gap:10px;margin-bottom:10px}.sfw-h b{font-size:18px;flex:1}.sfw-h button{border:none;background:var(--bg-hover,#f1f5f9);color:inherit;width:36px;height:36px;border-radius:50%;cursor:pointer;display:grid;place-items:center}
        .sfw-tabs{display:flex;gap:6px;background:var(--bg-hover,#f1f5f9);padding:4px;border-radius:14px;margin-bottom:10px}
        .sfw-tabs button{flex:1;border:none;background:transparent;color:inherit;font:inherit;font-weight:700;font-size:13.5px;padding:9px 6px;border-radius:10px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px}
        .sfw-tabs button.on{background:var(--bg-card,#fff);box-shadow:0 1px 4px rgba(0,0,0,.12);color:#dc2626}
        .sfw-tabs .material-icons-round{font-size:18px}
        .sfw-prev{display:flex;justify-content:center;position:sticky;top:-14px;z-index:2;padding:8px 0 10px;margin:0 -16px;background:var(--bg-card,#fff);box-shadow:0 8px 12px -12px rgba(0,0,0,.25)}
        .sfw-phone{position:relative;width:min(30vw,128px);aspect-ratio:var(--ar,0.46);border-radius:26px;padding:5px;background:#0b0b0f;box-shadow:0 10px 26px rgba(0,0,0,.3),inset 0 0 0 2px #2a2a33}
        .sfw-scr{position:relative;width:100%;height:100%;border-radius:21px;overflow:hidden;background:#111}
        .sfw-scr>.full{width:100%;height:100%;object-fit:cover;display:block}
        .sfw-clock{position:absolute;left:0;right:0;top:12%;text-align:center;color:#fff;pointer-events:none;text-shadow:0 1px 8px rgba(0,0,0,.25)}
        .sfw-clock small{display:block;font-size:7px;font-weight:600;opacity:.9}.sfw-clock b{display:block;font-size:26px;font-weight:700;line-height:1;letter-spacing:-1px}
        .sfw-phone.light .sfw-clock{color:#0f172a;text-shadow:none}
        .sfw-isl{position:absolute;top:11px;left:50%;transform:translateX(-50%);width:28%;height:10px;border-radius:8px;background:#000;z-index:3}
        .sfw-grid{position:absolute;left:7%;right:7%;top:9%;display:grid;grid-template-columns:repeat(4,1fr);gap:10px 9%;grid-auto-rows:minmax(0,auto)}
        .sfw-grid i{aspect-ratio:1;border-radius:24%;background:rgba(255,255,255,.28);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}
        .sfw-grid img,.sfw-grid canvas{border-radius:12px;width:100%;height:auto;display:block;box-shadow:0 4px 12px rgba(0,0,0,.3)}
        .sfw-grid .wP{grid-column:span 2;grid-row:span 1;border-radius:999px;align-self:center}.sfw-grid .wW{border-radius:34%/30%}.sfw-grid .wR{border-radius:18px}.sfw-grid .wS{grid-column:span 2;grid-row:span 2}.sfw-grid .wM{grid-column:span 4;grid-row:span 2}.sfw-grid .wL{grid-column:span 4;grid-row:span 4}
        .sfw-dock{position:absolute;left:5%;right:5%;bottom:2.5%;height:8%;border-radius:14px;background:rgba(255,255,255,.22)}
        .sfw-home .sfw-grid{top:auto;bottom:13%}
        .sfw-lbl{font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;opacity:.6;margin:14px 2px 6px}
        .sfw-fmt{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
        .sfw-fmt button{border:1.5px solid var(--border,#e2e8f0);background:var(--bg-card,#fff);color:inherit;font:inherit;border-radius:14px;padding:10px 6px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;font-weight:700;font-size:12.5px;line-height:1.2;text-align:center}
        .sfw-fmt button .material-icons-round{font-size:24px;opacity:.75}
        .sfw-fmt button.on{border-color:#dc2626;background:color-mix(in srgb,#dc2626 8%,var(--bg-card,#fff));color:#dc2626}
        .sfw-th{display:flex;gap:8px 6px;flex-wrap:wrap}
        .sfw-th button{border:none;padding:0;background:none;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;font:inherit;font-size:10.5px;font-weight:700;color:inherit;width:58px;text-align:center;line-height:1.15}
        .sfw-th i{width:44px;height:44px;border-radius:14px;display:grid;place-items:center;box-shadow:inset 0 0 0 1px rgba(0,0,0,.1);font-style:normal;color:#fff}
        .sfw-th button.on i{box-shadow:0 0 0 3px var(--bg-card,#fff),0 0 0 5px #dc2626}
        .sfw-mine{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}.sfw-mine label{flex:1;min-width:90px;display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;padding:6px 8px;border-radius:12px;background:var(--bg-hover,#f1f5f9);cursor:pointer}
        .sfw-mine input{width:34px;height:34px;border:none;padding:0;background:none;border-radius:10px;cursor:pointer}
        .sfw-seg{display:flex;gap:6px;flex-wrap:wrap}.sfw-seg button{flex:1;border:1px solid var(--border,#e2e8f0);background:var(--bg-card,#fff);color:inherit;font:inherit;font-weight:700;font-size:13px;padding:9px 6px;border-radius:12px;cursor:pointer;min-width:42px}
        .sfw-seg button.on{background:#dc2626;border-color:#dc2626;color:#fff}
        .sfw-sw{display:flex;align-items:center;gap:12px;padding:10px 2px;border-bottom:1px solid var(--border,#eef2f7);cursor:pointer}
        .sfw-sw:last-child{border-bottom:none}
        .sfw-sw>span.material-icons-round{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;font-size:19px;flex:none}
        .sfw-sw div{flex:1;min-width:0}.sfw-sw b{display:block;font-size:14px}.sfw-sw small{display:block;font-size:12px;opacity:.65}
        .sfw-tg{width:44px;height:26px;border-radius:13px;background:#cbd5e1;position:relative;flex:none;transition:background .2s}.sfw-tg::after{content:'';position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:transform .2s;box-shadow:0 1px 3px rgba(0,0,0,.2)}
        .sfw-sw.on .sfw-tg{background:#16a34a}.sfw-sw.on .sfw-tg::after{transform:translateX(18px)}
        .sfw-go{width:100%;margin-top:16px;border:none;background:linear-gradient(135deg,#ef4444,#b91c1c);color:#fff;font:inherit;font-weight:800;font-size:16px;padding:14px;border-radius:16px;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;box-shadow:0 8px 20px rgba(220,38,38,.35)}
        .sfw-go2{background:var(--bg-hover,#f1f5f9);color:inherit;box-shadow:none;margin-top:8px;font-size:14px;padding:11px}
        .sfw-steps{margin:10px 0 0;padding:12px 14px;border-radius:16px;background:var(--bg-hover,#f1f5f9);font-size:13.5px;line-height:1.5}
        .sfw-steps b.t{display:flex;align-items:center;gap:6px;font-size:14px;margin-bottom:4px}.sfw-steps ol{margin:4px 0 0;padding-left:20px}.sfw-steps li{margin:3px 0}
        .sfw-steps .material-icons-round{font-size:18px}
        .sfw-os{display:flex;gap:6px;margin:4px 0 2px}.sfw-os button{border:1px solid var(--border,#e2e8f0);background:var(--bg-card,#fff);color:inherit;font:inherit;font-size:12.5px;font-weight:700;padding:6px 12px;border-radius:20px;cursor:pointer}.sfw-os button.on{background:#0f172a;color:#fff;border-color:#0f172a}
        .sfw-wid{display:flex;justify-content:center;margin:4px 0 12px}
        .sfw-wid .w{width:min(64vw,250px);aspect-ratio:1;border-radius:26px;background:#fff;color:#0f172a;box-shadow:0 10px 30px rgba(0,0,0,.18);padding:14px 16px;font-size:12px;display:flex;flex-direction:column;gap:6px;overflow:hidden}
        .sfw-wid .w h5{margin:0;font-size:11px;color:#dc2626;letter-spacing:.06em;text-transform:uppercase}.sfw-wid .w .d{font-size:26px;font-weight:300;line-height:1;margin-bottom:4px}
        .sfw-wid .w .e{display:flex;gap:7px;align-items:stretch}.sfw-wid .w .e i{width:3.5px;border-radius:3px;flex:none}.sfw-wid .w .e div{display:flex;flex-direction:column}.sfw-wid .w .e b{font-size:12.5px}.sfw-wid .w .e small{opacity:.6;font-size:11px}
        .sfw-cal{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.sfw-cal a,.sfw-cal button{flex:1;min-width:130px;text-decoration:none;border:1px solid var(--border,#e2e8f0);background:var(--bg-card,#fff);color:inherit;font:inherit;font-weight:700;font-size:13px;padding:10px;border-radius:12px;display:flex;align-items:center;justify-content:center;gap:6px;cursor:pointer}
        .sfw-cal .material-icons-round{font-size:18px}
        .sfw-dots{display:flex;align-items:center;gap:6px;margin:-2px 0 6px}.sfw-dots i{width:22px;height:6px;border-radius:3px;background:var(--border,#e2e8f0)}.sfw-dots i.done{background:#fca5a5}.sfw-dots i.on{background:#dc2626;width:34px}.sfw-dots span{margin-left:auto;font-size:12px;font-weight:700;opacity:.6}
        .sfw-fmt.big{grid-template-columns:1fr;gap:8px}.sfw-fmt.big button{flex-direction:row;justify-content:flex-start;text-align:left;padding:14px;font-size:15px;gap:12px;flex-wrap:wrap}.sfw-fmt.big button small{flex-basis:100%;margin-left:36px;margin-top:-6px;font-weight:500;font-size:12.5px;opacity:.7}
        .sfw-nav{display:flex;gap:8px;margin-top:16px}.sfw-nav button{flex:1;border:none;font:inherit;font-weight:800;font-size:16px;padding:14px;border-radius:16px;display:flex;align-items:center;justify-content:center;gap:6px;cursor:pointer}
        .sfw-next{background:linear-gradient(135deg,#ef4444,#b91c1c);color:#fff;box-shadow:0 8px 20px rgba(220,38,38,.3)}.sfw-back{background:var(--bg-hover,#f1f5f9);color:inherit}
        #sfw-intro{position:fixed;inset:0;z-index:10060;background:rgba(2,6,23,.6);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;opacity:0;transition:opacity .3s}
        #sfw-intro.open{opacity:1}
        #sfw-intro .sfi{width:min(420px,100%);max-height:94vh;max-height:94dvh;overflow:auto;background:var(--bg-card,#fff);color:var(--text-main,#0f172a);border-radius:28px;padding:20px 18px 18px;box-shadow:0 30px 80px rgba(0,0,0,.45);transform:scale(.94) translateY(10px);transition:transform .3s cubic-bezier(.2,1.3,.4,1);text-align:center;font-family:inherit}
        #sfw-intro.open .sfi{transform:none}
        .sfi-badge{display:inline-flex;align-items:center;gap:5px;background:#fee2e2;color:#b91c1c;font-weight:800;font-size:11.5px;letter-spacing:.05em;padding:4px 10px;border-radius:20px;text-transform:uppercase}
        .sfi h3{margin:10px 0 6px;font-size:21px;line-height:1.2}.sfi p{margin:0 0 12px;font-size:14px;line-height:1.45;opacity:.8}
        .sfi-show{display:flex;align-items:center;justify-content:center;gap:12px;margin:6px 0 14px}
        .sfi-show .sfw-phone{width:min(30vw,118px)}.sfi-show .sfi-w{display:flex;flex-direction:column;gap:8px;align-items:center;font-size:11px;font-weight:700;opacity:.85}
        .sfi-show .sfi-w canvas{width:min(36vw,150px);border-radius:16px;box-shadow:0 8px 20px rgba(0,0,0,.25);display:block}
        .sfi-list{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-bottom:14px}.sfi-list span{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:700;background:var(--bg-hover,#f1f5f9);padding:5px 9px;border-radius:20px}.sfi-list .material-icons-round{font-size:15px;color:#dc2626}
        .sfi-btns{display:flex;gap:10px}.sfi-btns button{flex:1;white-space:nowrap;border:none;font:inherit;font-weight:800;font-size:18px;padding:18px 10px;border-radius:18px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px}
        .sfi-yes{flex:1.6 !important;background:linear-gradient(135deg,#22c55e,#15803d);color:#fff;box-shadow:0 10px 24px rgba(22,163,74,.35)}.sfi-no{background:var(--bg-hover,#f1f5f9);color:inherit}
        .sfi-btns .material-icons-round{font-size:24px}
        #sfw-hint{position:fixed;left:50%;bottom:calc(90px + env(safe-area-inset-bottom));transform:translate(-50%,20px);z-index:10070;width:min(360px,calc(100% - 32px));background:#0f172a;color:#fff;border-radius:18px;padding:14px 14px 12px;box-shadow:0 18px 40px rgba(0,0,0,.4);opacity:0;transition:opacity .3s,transform .3s;display:flex;gap:12px;align-items:flex-start;font-family:inherit}
        #sfw-hint.open{opacity:1;transform:translate(-50%,0)}
        #sfw-hint .material-icons-round{color:#fca5a5;font-size:26px}#sfw-hint b{display:block;font-size:14.5px;margin-bottom:2px}#sfw-hint small{display:block;font-size:13px;opacity:.85;line-height:1.4}
        #sfw-hint button{margin-top:8px;border:none;background:#fff;color:#0f172a;font:inherit;font-weight:800;font-size:13px;padding:7px 14px;border-radius:10px;cursor:pointer}
        `;
        document.head.appendChild(s);
    }
    let sfwTab = 'sfondo', sfwOsSel = null, sfwUrl = null, sfwTimer = 0, sfwWiz = 0;
    // anteprima: ridisegna solo l'immagine (temi e colori cambiano subito)
    let sfwFullT = 0, sfwRaf = 0;
    function sfwPrevScale(p, cv) { const { W } = sfwSize(p), r = cv.getBoundingClientRect(), px = Math.max(r.width, 90) * Math.min(window.devicePixelRatio || 2, 3); return Math.min(1, px / W); }
    function sfwRedraw() {
        cancelAnimationFrame(sfwRaf);
        sfwRaf = requestAnimationFrame(() => {
            const d = sfwMe(), cv = document.getElementById('sfw-img'); if (!d || !P || !cv) return;
            try { sfwDraw(cv, d, P, sfwPrevScale(P, cv)); } catch (e) { console.warn('Sfondo:', e); return; }
            const ph = document.querySelector('.sfw-phone'); if (ph && P.formato !== 'widget') ph.classList.toggle('light', !sfwTheme(P).dark);
            // l'immagine vera (misura piena) si prepara quando si smette di toccare
            window.__sfwBlob = null; clearTimeout(sfwFullT);
            const snap = JSON.stringify(P);
            sfwFullT = setTimeout(() => sfwFull(d, JSON.parse(snap)).then(b => { if (JSON.stringify(P) === snap) window.__sfwBlob = b; }), 900);
        });
    }
    function sfwFull(d, p) { return new Promise(res => { const c = document.createElement('canvas'); try { sfwDraw(c, d, p); } catch (e) { res(null); return; } c.toBlob(b => res(b), 'image/png'); }); }
    function sfwPreviewHtml() {
        const { W, H } = sfwScreen(), now = new Date(), T = sfwTheme(P), ar = (W / H).toFixed(4);
        if (P.formato === 'widget') {
            const cls = { piccolo: 'wS', medio: 'wM', grande: 'wL', s21: 'wP', s22: 'wS wW', s42: 'wM wR' }[P.wsize] || 'wM', n = { wS: 14, wM: 12, wL: 4, wP: 14 }[cls.split(' ')[0]];
            return `<div class="sfw-phone" style="--ar:${ar}"><div class="sfw-isl"></div><div class="sfw-scr" style="background:linear-gradient(160deg,#475569,#1e293b 55%,#0f172a)">
                <div class="sfw-grid"><canvas id="sfw-img" class="${cls}" aria-label="Anteprima del widget"></canvas>${'<i></i>'.repeat(n)}</div><div class="sfw-dock"></div></div></div>`;
        }
        if (P.formato === 'home') return `<div class="sfw-phone sfw-home${T.dark ? '' : ' light'}" style="--ar:${ar}"><div class="sfw-isl"></div><div class="sfw-scr"><canvas id="sfw-img" class="full" aria-label="Anteprima dello sfondo"></canvas>
                <div class="sfw-grid">${'<i></i>'.repeat(4)}</div><div class="sfw-dock"></div></div></div>`;
        return `<div class="sfw-phone${T.dark ? '' : ' light'}" style="--ar:${ar}"><div class="sfw-isl"></div><div class="sfw-scr"><canvas id="sfw-img" class="full" aria-label="Anteprima dello sfondo"></canvas>
                <div class="sfw-clock"><small>${esc(now.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }))}</small><b>${now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</b></div></div></div>`;
    }
    function sfwHowHtml(isIos) {
        const f = P.formato;
        if (f === 'widget') return isIos
            ? `<ol><li>Tocca <b>Salva l’immagine</b> › <b>Salva immagine</b>.</li><li>In <b>Foto</b> metti l’immagine in un album nuovo, per esempio “Turni”.</li><li>Schermata Home: tieni premuto › <b>Modifica</b> › <b>Aggiungi widget</b> › <b>Foto</b> › misura <b>${SFW_WSIZE[P.wsize].n}</b> › Aggiungi.</li><li>Tieni premuto il widget › <b>Modifica widget</b> › Album: <b>Turni</b>. Quando rifai l’immagine, togli la vecchia dall’album.</li></ol>`
            : `<ol><li>Tocca <b>Salva l’immagine</b>: si salva da sola in Galleria (cartella <b>Download</b>).</li><li><b>Samsung</b>: tieni premuto sulla schermata Home › <b>Widget</b> › <b>Galleria</b> › scegli il formato <b>${(SFW_WSIZE[P.wsize] || {}).n || '4x2'}</b> (lo stesso scelto qui, così non si taglia) › <b>Aggiungi</b>.</li><li>Tocca il widget › scegli l’immagine dei turni. Non cambiare la misura del widget.</li><li><b>Altri Android</b>: serve un widget foto; se il telefono non lo ha, va bene un’app gratuita “widget foto” dal Play Store.</li></ol>`;
        if (f === 'home') return isIos
            ? `<ol><li>Tocca <b>Salva l’immagine</b> › <b>Salva immagine</b>.</li><li>Impostazioni › <b>Sfondo</b> › sotto la schermata Home tocca <b>Personalizza</b> › <b>Foto</b> e scegli l’immagine.</li><li>Lascia libere le prime righe di icone, così il riquadro resta visibile.</li></ol>`
            : `<ol><li>Tocca <b>Salva l’immagine</b>: si salva da sola in Galleria (cartella <b>Download</b>).</li><li>Aprila nella Galleria › <b>⋮</b> › <b>Imposta come sfondo</b>.</li><li>Scegli <b>Schermata Home</b>.</li><li>Lascia libere le prime righe di icone, così il riquadro resta visibile.</li></ol>`;
        return isIos
            ? `<ol><li>Tocca <b>Salva l’immagine</b> › <b>Salva immagine</b>: finisce in Foto.</li><li>Tieni premuto sulla schermata di blocco › <b>+</b> › <b>Foto</b> e scegli l’immagine (oppure Impostazioni › Sfondo).</li><li>Se l’orologio copre i turni, togli lo <b>Zoom prospettiva</b> e premi <b>Aggiungi</b>.</li></ol>`
            : `<ol><li>Tocca <b>Salva l’immagine</b>: si salva da sola in Galleria (cartella <b>Download</b>).</li><li>Apri l’immagine nella Galleria › <b>⋮</b> › <b>Imposta come sfondo</b> › <b>Schermata di blocco</b>.</li></ol>`;
    }
    function sfwRender() {
        const box = document.getElementById('sfw-box'); if (!box) return;
        const d = sfwMe(), os = sfwOsSel || sfwOs(), sc = box.scrollTop;
        if (P && P.formato === 'widget') { const w = sfwWsizeFor(P.wsize, os === 'android' ? 'android' : 'ios'); if (w !== P.wsize) { P.wsize = w; sfwSave(); } }
        const head = sfwWiz ? `<div class="sfw-h"><span class="material-icons-round" style="color:#dc2626">auto_awesome</span><b>${['', 'Dove lo vuoi vedere?', 'Cosa ci metti dentro?', 'Scegli i colori', 'Fatto! Ora mettilo sul telefono'][sfwWiz]}</b><button onclick="closeSfondoTel()" aria-label="Chiudi"><span class="material-icons-round">close</span></button></div>
            <div class="sfw-dots">${[1, 2, 3, 4].map(i => `<i class="${i < sfwWiz ? 'done' : i === sfwWiz ? 'on' : ''}"></i>`).join('')}<span>Passo ${sfwWiz} di 4</span></div>`
            : `<div class="sfw-h"><span class="material-icons-round" style="color:#dc2626">wallpaper</span><b>Sfondo e widget del telefono</b><button onclick="closeSfondoTel()" aria-label="Chiudi"><span class="material-icons-round">close</span></button></div>
            <div class="sfw-tabs"><button class="${sfwTab === 'sfondo' ? 'on' : ''}" onclick="sfwSetTab('sfondo')"><span class="material-icons-round">brush</span>Crea il tuo</button><button class="${sfwTab === 'widget' ? 'on' : ''}" onclick="sfwSetTab('widget')"><span class="material-icons-round">sync</span>Sempre aggiornato</button></div>`;
        if (!d) { box.innerHTML = head + `<div class="sfw-steps"><b class="t"><span class="material-icons-round">person</span>Chi sei?</b>Lo sfondo e il calendario sono personali: scegli prima il tuo nome.<button class="sfw-go" onclick="closeSfondoTel();setTimeout(requestChangeIdentityDirect,250)">Scegli il tuo nome</button></div>`; return; }
        if (!P) P = sfwLoad();
        const osBtns = `<div class="sfw-os">${[['ios', 'iPhone'], ['android', 'Android']].map(([k, l]) => `<button class="${os === k || (os === 'pc' && k === 'ios') ? 'on' : ''}" onclick="sfwSetOs('${k}')">${l}</button>`).join('')}</div>`;
        const isIos = os !== 'android';
        if (sfwTab === 'sfondo' || sfwWiz) {
            const sw = (key, ic, col, t, s2) => `<div class="sfw-sw${P[key] ? ' on' : ''}" onclick="sfwSet('${key}',${!P[key]})"><span class="material-icons-round" style="background:${hexA(col, .14)};color:${col}">${ic}</span><div><b>${t}</b><small>${s2}</small></div><span class="sfw-tg"></span></div>`;
            const nums = P.mode === 'turni' ? [1, 2, 3, 4, 5] : [3, 5, 7], nk = P.mode === 'turni' ? 'nTurni' : 'nGiorni';
            const W1 = sfwWiz === 1, FMT = [['blocco', 'lock', 'Schermata di blocco', 'Sotto l’orologio, quando accendi lo schermo'], ['home', 'wallpaper', 'Sfondo della Home', 'Dietro le icone, in alto'], ['widget', 'widgets', 'Widget fra le icone', 'Un riquadro come una finestra']];
            const secFmt = `${W1 ? '' : '<div class="sfw-lbl">Dove lo metti</div>'}
                <div class="sfw-fmt${W1 ? ' big' : ''}">${FMT.map(([k, ic, l, h]) => `<button class="${P.formato === k ? 'on' : ''}" onclick="sfwSet('formato','${k}')"><span class="material-icons-round">${ic}</span>${l}${W1 ? `<small>${h}</small>` : ''}</button>`).join('')}</div>
                ${P.formato === 'widget' ? `<div class="sfw-lbl">Misura del widget</div><div class="sfw-seg">${(os === 'android' ? SFW_WAND : SFW_WIOS).map(k => `<button class="${P.wsize === k ? 'on' : ''}" onclick="sfwSet('wsize','${k}')">${SFW_WSIZE[k].n}</button>`).join('')}</div>` : ''}`;
            const secCosa = `${sfwWiz ? '' : '<div class="sfw-lbl">Cosa vedere</div>'}
                <div class="sfw-seg"><button class="${P.mode !== 'turni' ? 'on' : ''}" onclick="sfwSet('mode','giorni')">Prossimi giorni</button><button class="${P.mode === 'turni' ? 'on' : ''}" onclick="sfwSet('mode','turni')">Prossimi turni</button></div>
                <div class="sfw-seg" style="margin-top:6px">${nums.map(n => `<button class="${+P[nk] === n ? 'on' : ''}" onclick="sfwSet('${nk}',${n})">${n}</button>`).join('')}</div>
                <small style="display:block;opacity:.65;margin:4px 2px 0">${P.mode === 'turni' ? 'Dal prossimo turno di lavoro in poi, saltando riposi e assenze.' : 'Da oggi, giorno per giorno, con riposi e assenze.'}${P.formato === 'widget' && /^(piccolo|s21|s22)$/.test(P.wsize) ? ' Questo widget mostra solo il primo.' : P.formato === 'widget' && /^(medio|s42)$/.test(P.wsize) ? ' Questo widget ne mostra al massimo 4.' : ''}${P.formato === 'widget' ? (os === 'android' ? ' Misure del widget Galleria di Samsung.' : ' Misure del widget Foto di iPhone.') : ''}</small>
                <div style="margin-top:6px">
                    ${sw('colleghi', 'groups', '#2563eb', 'Colleghi in turno con me', 'Chi fa il tuo stesso turno quel giorno')}
                    ${sw('repGiorno', 'phone_in_talk', '#dc2626', 'Reperibile di ogni giorno', 'Chi è reperibile dalle 13, con le fasce cedute')}
                    ${sw('repOggi', 'notifications_active', '#ea580c', 'Reperibili di oggi a fasce', 'Le 4 fasce di oggi, con quella di adesso in rosso')}
                </div>`;
            const secCol = `${sfwWiz ? '' : '<div class="sfw-lbl">Colori</div>'}
                <div class="sfw-th">${Object.keys(SFW_THEMES).map(k => { const t = k === 'tuo' ? { bg: [P.c1, P.c2, P.acc] } : SFW_THEMES[k]; return `<button class="${P.theme === k ? 'on' : ''}" onclick="sfwSet('theme','${k}')"><i style="background:linear-gradient(150deg,${t.bg[0]},${t.bg[1]} 55%,${t.bg[2]})">${k === 'tuo' ? '<span class="material-icons-round" style="font-size:20px">palette</span>' : ''}</i>${SFW_THEMES[k].n}</button>`; }).join('')}</div>
                ${P.theme === 'tuo' ? `<div class="sfw-mine">${[['c1', 'Sopra'], ['c2', 'Sotto'], ['acc', 'Dettagli']].map(([k, l]) => `<label><input type="color" value="${P[k]}" oninput="sfwColor('${k}',this.value)" onchange="sfwColor('${k}',this.value,1)">${l}</label>`).join('')}</div>` : ''}`;
            const secSave = `<button class="sfw-go" onclick="sfwExport()"><span class="material-icons-round">${sfwOs() === 'ios' ? 'ios_share' : 'download'}</span>Salva l’immagine</button>
                <div class="sfw-steps"><b class="t"><span class="material-icons-round">help_outline</span>${P.formato === 'widget' ? 'Come metterlo fra le icone' : P.formato === 'home' ? 'Come metterlo come sfondo' : 'Come metterlo sulla schermata di blocco'}</b>${osBtns}
                ${sfwHowHtml(isIos)}
                <small style="opacity:.75;display:block;margin-top:6px">È un’immagine: non cambia da sola. Rifalla quando cambiano i turni (la ritrovi in Opzioni › Sfondo e widget del telefono), oppure usa <b>Sempre aggiornato</b>.</small></div>
                <button class="sfw-go sfw-go2 sfw-guide" onclick="sfwGuideSave()"><span class="material-icons-round">photo_camera</span>Salva la guida come immagine</button>
                ${P.formato === 'widget' ? '' : sfwAutoHtml(sw, isIos, d)}`;
            const nav = sfwWiz ? `<div class="sfw-nav">${sfwWiz > 1 ? `<button class="sfw-back" onclick="sfwWizGo(${sfwWiz - 1})"><span class="material-icons-round">arrow_back</span>Indietro</button>` : ''}${sfwWiz < 4 ? `<button class="sfw-next" onclick="sfwWizGo(${sfwWiz + 1})">Avanti<span class="material-icons-round">arrow_forward</span></button>` : `<button class="sfw-back" onclick="sfwWizGo(0)"><span class="material-icons-round">tune</span>Tutte le scelte</button>`}</div>` : '';
            const body = sfwWiz ? [, secFmt, secCosa, secCol, secSave][sfwWiz] + nav : secFmt + secCosa + secCol + secSave;
            box.innerHTML = head + `<div class="sfw-prev">${sfwPreviewHtml()}</div>` + body;
            box.scrollTop = sfwWiz ? 0 : sc;
            const fl = document.fonts && document.fonts.load ? Promise.all(['800 20px "Plus Jakarta Sans"', '700 20px "Plus Jakarta Sans"', '600 20px "Plus Jakarta Sans"'].map(f => document.fonts.load(f).catch(() => {}))) : Promise.resolve();
            fl.then(sfwRedraw, sfwRedraw);
        } else {
            const base = appBaseUrl(), me = base + 'cal/' + calSlug(d.originalName) + '.ics', rep = base + 'cal/reperibili.ics';
            const wc = u2 => u2.replace(/^https?:/, 'webcal:');
            const days = sfwData(d, Object.assign({}, P, { mode: 'giorni', nGiorni: 4 })).filter(x => x.ev.length).slice(0, 3);
            const evHtml = days.map(dy => { const e = dy.ev[0], k = sfwKindOf(e);
                return `<div class="e"><i style="background:${sfwDarken(k.c)}"></i><div><b>${esc(e.label)}${dy.mine ? ' · Rep.' : ''}</b><small>${sfwIsToday(dy.dt) ? 'Oggi' : esc(dy.dt.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' }))}${e.until ? ' · fino alle ' + e.until : e.t ? ' · ' + e.t[0] + '–' + e.t[1] : ''}</small></div></div>`; }).join('');
            box.innerHTML = head + `
                <div class="sfw-wid"><div class="w"><h5>${esc(new Date().toLocaleDateString('it-IT', { weekday: 'long' }))}</h5><div class="d">${new Date().getDate()}</div>${evHtml || '<small style="opacity:.6">Nessun turno nei prossimi giorni</small>'}</div></div>
                <div class="sfw-steps"><b class="t"><span class="material-icons-round">looks_one</span>Collega i calendari al telefono</b>
                    Una volta sola: il telefono li controlla da solo e il widget del calendario resta sempre aggiornato (di solito entro un’ora).
                    <div class="sfw-lbl" style="margin-top:10px">I miei turni e le mie reperibilità</div>
                    <div class="sfw-cal">${isIos ? `<a href="${esc(wc(me))}"><span class="material-icons-round">event</span>Aggiungi all’iPhone</a>` : ''}<button onclick="sfwCopy('${esc(me)}')"><span class="material-icons-round">content_copy</span>Copia il link</button></div>
                    <div class="sfw-lbl">Reperibili di tutti</div>
                    <div class="sfw-cal">${isIos ? `<a href="${esc(wc(rep))}"><span class="material-icons-round">phone_in_talk</span>Aggiungi all’iPhone</a>` : ''}<button onclick="sfwCopy('${esc(rep)}')"><span class="material-icons-round">content_copy</span>Copia il link</button></div>
                    <ol class="sfw-gonly" style="display:none">${isIos
                        ? '<li>Apri l’app turni › Opzioni › <b>Sfondo e widget del telefono</b> › <b>Sempre aggiornato</b>.</li><li>Sotto <b>I miei turni e le mie reperibilità</b> tocca <b>Aggiungi all’iPhone</b> › <b>Iscriviti</b> › <b>Aggiungi</b>.</li><li>Fai lo stesso sotto <b>Reperibili di tutti</b>.</li>'
                        : '<li>Tocca <b>Copia il link</b> sotto <b>I miei turni e le mie reperibilità</b> e mandalo a te stesso (WhatsApp o mail).</li><li>Dal computer apri <b>calendar.google.com</b> › Altri calendari › <b>+</b> › <b>Da URL</b>, incolla il link e premi <b>Aggiungi</b>.</li><li>Fai lo stesso con il link di <b>Reperibili di tutti</b>.</li><li>Sul telefono, in Google Calendar › <b>☰</b>: metti la spunta ai due calendari (e “Sincronizza” acceso nelle impostazioni).</li>'}</ol>
                    <small style="opacity:.75;display:block;margin-top:8px">${isIos
                        ? 'Per vederlo aggiornato più spesso: <b>Impostazioni</b> › <b>Calendario</b> › <b>Account</b> › <b>Scarica nuovi dati</b> › <b>Ogni 15 minuti</b>.'
                        : 'Per vederlo aggiornato più spesso (ogni 15 minuti) usa l’app <b>ICSx⁵</b> (Play Store): <b>+</b> › incolla il link › intervallo <b>15 minuti</b>. I calendari finiscono nel calendario del telefono e vanno bene con qualsiasi widget.'}</small>
                    ${isIos ? '' : `<small class="sfw-gskip" style="opacity:.75;display:block;margin-top:8px">Oppure dal computer apri <b>calendar.google.com</b> › Altri calendari › <b>+</b> › <b>Da URL</b>, incolla il link e premi Aggiungi. Poi sul telefono, in Google Calendar › ☰ › il calendario deve avere la spunta (e “Sincronizza” acceso nelle impostazioni).</small>`}
                </div>
                <div class="sfw-steps"><b class="t"><span class="material-icons-round">looks_two</span>Metti il widget del calendario</b>${osBtns}
                ${isIos ? `<ol><li><b>Schermata Home</b>: tieni premuto su uno spazio vuoto › <b>Modifica</b> › <b>Aggiungi widget</b> › <b>Calendario</b> › scegli <b>Prossimo</b> o <b>Elenco</b> › Aggiungi.</li><li><b>Schermata di blocco</b>: tieni premuto › <b>Personalizza</b> › Blocco › tocca i widget › <b>Calendario</b>.</li></ol>`
                    : `<ol><li>Tieni premuto su uno spazio vuoto della schermata Home › <b>Widget</b>.</li><li>Cerca <b>Google Calendar</b> e trascina il widget <b>Programma</b> (l’elenco dei prossimi eventi).</li><li>Samsung: va bene anche il widget <b>Calendario</b> di Samsung, se il calendario Google è collegato.</li></ol>`}
                </div>
                <button class="sfw-go sfw-go2 sfw-guide" onclick="sfwGuideSave()"><span class="material-icons-round">photo_camera</span>Salva la guida come immagine</button>
                <button class="sfw-go sfw-go2" onclick="closeSfondoTel();setTimeout(openOptionsCal,260)"><span class="material-icons-round">settings</span>Altre opzioni del calendario</button>`;
        }
    }
    window.sfwSetTab = t => { vibrate(); sfwTab = t; sfwRender(); };
    window.sfwSetOs = o => { sfwOsSel = o; sfwRender(); };
    window.sfwSet = (k, v) => { vibrate(); P[k] = v; sfwSave(); sfwRender(); };
    window.sfwWizGo = n => { vibrate(); sfwWiz = n; sfwTab = 'sfondo'; sfwRender(); };
    // colore scelto: l'anteprima cambia mentre si sceglie
    window.sfwColor = (k, v, done) => { P[k] = v; clearTimeout(sfwTimer); sfwTimer = setTimeout(() => { sfwSave(); sfwRedraw(); if (done) sfwRender(); }, done ? 0 : 60); };
    window.sfwCopy = url => { (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => ccToast('Link copiato')).catch(() => ccDialog('Link del calendario', url, [{ label: 'Ok', kind: 'primary', value: true }])); };
    async function sfwShare(b, name, title) {
        const file = new File([b], name, { type: 'image/png' });
        // 21/12 (Mat): su Android la condivisione non offre "salva": lì si scarica e basta (va in Galleria › Download).
        // Su iPhone invece lo scaricamento finisce in File, quindi resta la condivisione con "Salva immagine".
        if (sfwOs() === 'ios' && navigator.canShare && navigator.canShare({ files: [file] })) {
            try { await navigator.share({ files: [file], title }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
        }
        const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); ccToast(sfwOs() === 'android' ? 'Immagine salvata: la trovi in Galleria (cartella Download)' : 'Immagine salvata');
    }
    // 21/12 sera (Mat): la guida (passi per iPhone o Android) si salva come immagine, da tenere in Galleria
    // mentre si fanno i passi nelle impostazioni del telefono. Legge i riquadri della guida che si vedono ora.
    function sfwRich(el) {   // testo con i grassetti: [{t, b}]
        const out = [];
        const walk = (n, bold) => n.childNodes.forEach(c => {
            if (c.nodeType === 3) out.push({ t: c.textContent.replace(/\s+/g, ' '), b: bold });
            else if (c.nodeType === 1 && !/^(BUTTON|A|DIV|SPAN)$/.test(c.tagName) || (c.nodeType === 1 && c.tagName === 'SPAN' && !c.classList.contains('material-icons-round'))) walk(c, bold || c.tagName === 'B');
        });
        walk(el, false); return out;
    }
    function sfwGuideBlocks() {
        const box = document.getElementById('sfw-box'); if (!box) return [];
        return [...box.querySelectorAll('.sfw-steps')].map(st => {
            const t = st.querySelector('b.t'), items = [...st.querySelectorAll('li')].map(sfwRich);
            const notes = [...st.querySelectorAll(':scope > small:not(.sfw-gskip)')].map(sfwRich);
            // testo libero del riquadro (fuori da elenchi e pulsanti)
            const free = []; st.childNodes.forEach(c => { if (c.nodeType === 3 && c.textContent.trim()) free.push({ t: c.textContent.trim().replace(/\s+/g, ' '), b: false }); });
            return { title: t ? sfwRich(t).map(r => r.t).join('').replace(/\s+/g, ' ').trim() : '', free, items, notes };
        }).filter(b => b.items.length || b.free.length);
    }
    function sfwWrap(x, runs, maxW, fs) {
        const lines = [[]]; let w = 0;
        runs.forEach(r => r.t.split(/(\s+)/).forEach(word => {
            if (!word) return;
            x.font = `${r.b ? 800 : 500} ${fs}px ${SFW_FONT}`; const ww = x.measureText(word).width;
            if (/^\s+$/.test(word)) { if (lines[lines.length - 1].length) { lines[lines.length - 1].push({ t: ' ', b: r.b, w: ww }); w += ww; } return; }
            if (w + ww > maxW && lines[lines.length - 1].length) { const l = lines[lines.length - 1]; while (l.length && l[l.length - 1].t === ' ') { w -= l.pop().w; } lines.push([]); w = 0; }
            lines[lines.length - 1].push({ t: word, b: r.b, w: ww }); w += ww;
        }));
        return lines;
    }
    window.sfwGuideSave = async function () {
        vibrate();
        const blocks = sfwGuideBlocks(); if (!blocks.length) return;
        const os = (sfwOsSel || sfwOs()) === 'android' ? 'Android' : 'iPhone';
        const W = 1080, pad = 64, fs = 38, lh = 54, cv = document.createElement('canvas'), x = cv.getContext('2d');
        const titleTop = sfwTab === 'widget' ? 'Widget del calendario sempre aggiornato' : ({ blocco: 'Sfondo con i turni sulla schermata di blocco', home: 'Sfondo con i turni sulla Home', widget: 'Widget con i turni fra le icone' })[P.formato];
        const prev = sfwTab !== 'widget' ? document.getElementById('sfw-img') : null;
        // misura
        const bh = [];   // altezza di ogni riquadro (dal primo giro), per disegnare il fondo grigio sotto il testo
        const measure = draw => {
            let y = 0;
            const headH = 300; y = headH + 40;
            blocks.forEach((bk, bi) => {
                const y0 = y; y += 40;
                if (draw && bh[bi]) { rr(x, pad, y0, W - pad * 2, bh[bi], 36); x.fillStyle = '#f1f5f9'; x.fill(); }
                if (draw) { x.fillStyle = '#0f172a'; x.font = `800 44px ${SFW_FONT}`; x.fillText(bk.title, pad + 40, y + 30); }
                y += 64;
                const tx = (runs, indent, size, col) => { sfwWrap(x, runs, W - pad * 2 - 80 - indent, size).forEach(l => { if (draw) { let cx = pad + 40 + indent; l.forEach(t => { x.font = `${t.b ? 800 : 500} ${size}px ${SFW_FONT}`; x.fillStyle = t.b ? '#0f172a' : col; x.fillText(t.t, cx, y + size * .8); cx += t.w; }); } y += size * 1.42; }); };
                bk.free.length && tx(bk.free, 0, fs * .9, '#475569');
                bk.items.forEach((it, i) => {
                    if (draw) { x.beginPath(); x.arc(pad + 62, y + 24, 24, 0, 7); x.fillStyle = '#dc2626'; x.fill(); x.fillStyle = '#fff'; x.font = `800 28px ${SFW_FONT}`; x.textAlign = 'center'; x.fillText(String(i + 1), pad + 62, y + 34); x.textAlign = 'left'; }
                    tx(it, 64, fs, '#334155'); y += 18;
                });
                bk.notes.forEach(n => { y += 6; tx(n, 0, fs * .78, '#64748b'); });
                y += 30;
                if (!draw) bh[bi] = y - y0;
                y += 30;
            });
            return y + 90;
        };
        cv.width = W; cv.height = 2000; const H = Math.ceil(measure(false));
        cv.width = W; cv.height = H;
        x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
        // intestazione rossa
        const g = x.createLinearGradient(0, 0, W, 300); g.addColorStop(0, '#ef4444'); g.addColorStop(1, '#991b1b'); x.fillStyle = g; x.fillRect(0, 0, W, 300);
        x.fillStyle = 'rgba(255,255,255,.85)'; x.font = `800 30px ${SFW_FONT}`; if (x.letterSpacing !== undefined) x.letterSpacing = '3px';
        x.fillText('GUIDA · ' + os.toUpperCase(), pad, 92); if (x.letterSpacing !== undefined) x.letterSpacing = '0px';
        x.fillStyle = '#fff'; x.font = `800 54px ${SFW_FONT}`;
        const tl = sfwWrap(x, [{ t: titleTop, b: true }], prev ? W - pad * 2 - 200 : W - pad * 2, 54); tl.slice(0, 2).forEach((l, i) => { x.font = `800 54px ${SFW_FONT}`; x.fillText(l.map(t => t.t).join(''), pad, 170 + i * 66); });
        x.fillStyle = 'rgba(255,255,255,.8)'; x.font = `600 28px ${SFW_FONT}`; x.fillText('Turni 118 RSM · Opzioni › Sfondo e widget del telefono', pad, 280);
        if (prev && prev.width) { const ph = 250, pw = ph * prev.width / prev.height; x.save(); rr(x, W - pad - pw, 26, pw, ph, 22); x.clip(); x.drawImage(prev, W - pad - pw, 26, pw, ph); x.restore(); }
        measure(true);
        x.fillStyle = '#94a3b8'; x.font = `600 26px ${SFW_FONT}`; x.textAlign = 'center'; x.fillText('Tieni questa immagine aperta mentre segui i passi', W / 2, H - 46); x.textAlign = 'left';
        cv.toBlob(b => { if (b) sfwShare(b, 'guida-' + (sfwTab === 'widget' ? 'widget-calendario' : 'sfondo') + '-' + os.toLowerCase() + '.png', 'Guida'); }, 'image/png');
    };
    window.sfwExport = async function () {
        vibrate();
        const d = sfwMe(); if (!d) return;
        let b = window.__sfwBlob; if (!b) { clearTimeout(sfwFullT); ccToast('Preparo l’immagine…'); b = await sfwFull(d, P); if (!b) return; window.__sfwBlob = b; }
        const name = (P.formato === 'widget' ? 'widget-turni-' : 'sfondo-turni-') + calSlug(d.originalName) + '-' + ymd(new Date()) + '.png';
        await sfwShare(b, name, 'Turni 118');
    };
    window.openSfondoTel = function (tab, wiz) {
        try { closeMenu(); } catch (e) {}
        vibrate(); sfwCss(); sfwHintOff(); if (tab) sfwTab = tab; sfwWiz = wiz ? 1 : 0; P = sfwMe() ? sfwLoad() : null; sfwAutoWas = !!(P && P.auto);
        let m = document.getElementById('sfw-modal');
        if (!m) { m = document.createElement('div'); m.id = 'sfw-modal'; m.innerHTML = '<div class="sfw-box" id="sfw-box"></div>'; m.addEventListener('click', e => { if (e.target === m) closeSfondoTel(); }); document.body.appendChild(m); }
        m.style.display = 'flex'; sfwRender(); requestAnimationFrame(() => m.classList.add('open'));
        try { setCurrentView('Sfondo del telefono'); } catch (e) {}
    };
    window.closeSfondoTel = function () { const m = document.getElementById('sfw-modal'); if (!m) return; m.classList.remove('open'); setTimeout(() => { m.style.display = 'none'; }, 250); };
    // ── 21/12/2026 (Mat): alla prima apertura una finestra spiega cos'è e lo fa vedere: Sì → configurazione
    // passo passo; No → si chiude e una finestrella dice che si ritrova in Opzioni › Sfondo e widget del telefono.
    // Una volta sola per operatore su ogni dispositivo.
    const introKey = () => 'sfondo_intro__' + ((sfwMe() || {}).originalName || '');
    function sfwIntroSeen() { try { return !!localStorage.getItem(introKey()); } catch (e) { return true; } }
    function sfwIntroMark(v) { try { localStorage.setItem(introKey(), v + ' ' + new Date().toISOString()); } catch (e) {} }
    window.openSfondoIntro = function () {
        const d = sfwMe(); if (!d) return;
        sfwCss(); sfwHintOff(); if (!P) P = sfwLoad();
        let m = document.getElementById('sfw-intro'); if (m) m.remove();
        m = document.createElement('div'); m.id = 'sfw-intro'; m.setAttribute('role', 'dialog');
        const { W, H } = sfwScreen(), now = new Date();
        m.innerHTML = `<div class="sfi"><span class="sfi-badge"><span class="material-icons-round" style="font-size:15px">auto_awesome</span>Novità</span>
            <h3>I tuoi turni sul telefono, senza aprire l’app</h3>
            <p>Crea uno sfondo o un widget con i tuoi prossimi turni, i colleghi e chi è reperibile. Lo vedi appena accendi lo schermo.</p>
            <div class="sfi-show"><div class="sfw-phone" style="--ar:${(W / H).toFixed(4)}"><div class="sfw-isl"></div><div class="sfw-scr"><canvas id="sfi-a" class="full"></canvas>
                <div class="sfw-clock"><small>${esc(now.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }))}</small><b style="font-size:24px">${now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</b></div></div></div>
                <div class="sfi-w"><canvas id="sfi-b"></canvas>Widget fra le icone<canvas id="sfi-c" style="width:min(22vw,86px)"></canvas></div></div>
            <div class="sfi-list"><span><span class="material-icons-round">lock</span>Schermata di blocco</span><span><span class="material-icons-round">widgets</span>Widget</span><span><span class="material-icons-round">palette</span>I tuoi colori</span><span><span class="material-icons-round">phone_in_talk</span>Reperibili</span></div>
            <div class="sfi-btns"><button class="sfi-no" onclick="sfwIntroAnswer(false)"><span class="material-icons-round">close</span>No</button><button class="sfi-yes" onclick="sfwIntroAnswer(true)"><span class="material-icons-round">check</span>Sì, lo voglio</button></div></div>`;
        document.body.appendChild(m);
        requestAnimationFrame(() => m.classList.add('open'));
        const put = (id, opt) => { const cv = document.getElementById(id); if (!cv) return; const o = Object.assign({}, SFW_DEF, opt); try { sfwDraw(cv, d, o, sfwPrevScale(o, cv)); } catch (e) {} };
        const go = () => { put('sfi-a', { formato: 'blocco', theme: 'notte', mode: 'turni', nTurni: 4, repOggi: true }); put('sfi-b', { formato: 'widget', wsize: 'medio', theme: 'aurora', mode: 'turni', nTurni: 3 }); put('sfi-c', { formato: 'widget', wsize: 'piccolo', theme: 'tramonto', mode: 'turni' }); };
        (document.fonts && document.fonts.load ? Promise.all(['800 20px "Plus Jakarta Sans"', '700 20px "Plus Jakarta Sans"'].map(f => document.fonts.load(f).catch(() => {}))) : Promise.resolve()).then(go, go);
    };
    function sfwHintOff() { const h = document.getElementById('sfw-hint'); if (h) h.remove(); }
    window.sfwIntroAnswer = function (yes) {
        vibrate(); sfwIntroMark(yes ? 'si' : 'no');
        const m = document.getElementById('sfw-intro'); if (m) { m.classList.remove('open'); setTimeout(() => m.remove(), 300); }
        if (yes) { setTimeout(() => openSfondoTel('sfondo', true), 250); return; }
        setTimeout(() => {
            let h = document.getElementById('sfw-hint'); if (h) h.remove();
            h = document.createElement('div'); h.id = 'sfw-hint';
            h.innerHTML = `<span class="material-icons-round">settings</span><div><b>Nessun problema</b><small>Se cambi idea lo ritrovi in <b>Opzioni › Sfondo e widget del telefono</b> (anche dal menu › Calendario).</small><button onclick="this.closest('#sfw-hint').classList.remove('open')">Ok</button></div>`;
            document.body.appendChild(h); requestAnimationFrame(() => h.classList.add('open'));
            setTimeout(() => { h.classList.remove('open'); setTimeout(() => h.remove(), 400); }, 9000);
        }, 320);
    };
    // riquadro "Si cambia da solo" (sotto la guida dello sfondo)
    function sfwAutoHtml(sw, isIos, d) {
        const url = sfwAutoUrl(d);
        const steps = isIos
            ? `<ol><li>Tocca <b>Copia il link</b> qui sotto.</li><li>Apri l’app <b>Comandi</b> › <b>Automazione</b> › <b>+</b> › <b>Ora del giorno</b>: <b>6:30</b>, <b>Ogni giorno</b>, <b>Esegui subito</b> › Avanti.</li><li><b>Nuovo comando vuoto</b> › aggiungi <b>Ottieni contenuti dell’URL</b> e incolla il link.</li><li>Aggiungi <b>Imposta foto sfondo</b>: scegli <b>${P.formato === 'home' ? 'Schermata Home' : 'Schermata di blocco'}</b>, tocca la freccia e togli <b>Mostra anteprima</b> e <b>Ritaglia sul soggetto</b>.</li><li>Rifai la stessa automazione alle <b>12:30</b> e alle <b>19:30</b> (prima dei cambi di reperibilità), o alle ore che vuoi.</li></ol>`
            : `<ol><li>Tocca <b>Copia il link</b> qui sotto e installa <b>MacroDroid</b> dal Play Store (gratis).</li><li><b>Aggiungi macro</b> › Trigger: <b>Data/Ora</b> › <b>Intervallo regolare</b> › ogni <b>30 minuti</b>.</li><li>Azione: <b>Richiesta HTTP</b> › GET › incolla il link e salva la risposta nel file <b>turni.jpg</b>.</li><li>Azione: <b>Imposta sfondo</b> › Immagine › il file <b>turni.jpg</b> › <b>${P.formato === 'home' ? 'Schermata Home' : 'Schermata di blocco'}</b>.</li><li>Salva la macro (nome: “Sfondo turni”). I nomi dei menu possono cambiare un po’ da telefono a telefono.</li></ol>`;
        return `<div class="sfw-steps sfw-auto"><b class="t"><span class="material-icons-round">autorenew</span>Sfondo che si cambia da solo</b>
                ${sw('auto', 'autorenew', '#16a34a', 'Aggiornamento automatico', 'Quando cambiano i turni l’immagine si rifà da sola')}
                ${P.auto ? `<div class="sfw-cal" style="margin-top:8px"><button onclick="sfwCopy('${esc(url)}')"><span class="material-icons-round">content_copy</span>Copia il link</button><a href="${esc(url)}" target="_blank" rel="noopener"><span class="material-icons-round">image</span>Vedi l’immagine</a></div>${steps}
                <small style="opacity:.75;display:block;margin-top:6px">L’immagine nuova è pronta pochi minuti dopo ogni cambio (la prima volta entro qualche ora). Non usa letture di Firebase: il telefono la prende da GitHub. Se cambi colori o contenuto qui, cambia anche quella.</small>` : ''}
            </div>`;
    }
    // MOTORE: immagini di chi ha acceso "Aggiornamento automatico" (prefsDoc = documento prefs già letto)
    // sig = impronta di ciò che si vede: se non cambia, il motore non rifà l'immagine
    window.sfwServerImages = async function (prefsDoc) {
        try { await Promise.all(['800', '700', '600', '500'].map(w => document.fonts.load(w + ' 20px "Plus Jakarta Sans"').catch(() => {}))); } catch (e) {}
        const out = [], R = repData();
        for (const v of Object.values(prefsDoc || {})) {
            const s = v && v.sfondo; if (!s || !s.auto || !s.who) continue;
            const d = drivers.find(x => x.originalName === s.who); if (!d) continue;
            const p = Object.assign({}, SFW_DEF, s, { formato: s.formato === 'widget' ? 'blocco' : s.formato });
            try {
                const now = new Date(), slot = (p.repOggi || p.repGiorno) ? sfwRepOggi().map(x => x.who + (x.now ? '*' : '')).join(',') : '';
                const sig = JSON.stringify([sfwDataCalc(d, p), slot, ['formato', 'theme', 'c1', 'c2', 'acc', 'mode', 'nGiorni', 'nTurni', 'colleghi', 'repGiorno', 'repOggi', 'scr'].map(k => p[k]), d.name, p.mode === 'turni' ? now.getHours() : '']);
                const cv = document.createElement('canvas'); sfwDraw(cv, d, p);
                out.push({ slug: calSlug(d.originalName), sig, jpg: cv.toDataURL('image/jpeg', .9).split(',')[1] });
            } catch (e) { console.warn('Sfondo automatico di', s.who, e); }
        }
        return out;
    };
    // riquadro dedicato nelle Opzioni
    window.sfwOptionsHtml = function () {
        const d = sfwMe();
        if (!d) return `<div class="option-item"><div class="opt-txt"><span>Prima scegli chi sei</span><small>Lo sfondo e il widget mostrano i tuoi turni.</small></div></div>`;
        const p = sfwLoad(), T = sfwTheme(p), fmt = { blocco: 'Schermata di blocco', home: 'Sfondo della Home', widget: 'Widget ' + (SFW_WSIZE[p.wsize] || SFW_WSIZE.medio).n.toLowerCase() }[p.formato];
        const what = (p.mode === 'turni' ? 'prossimi ' + p.nTurni + ' turni' : 'prossimi ' + p.nGiorni + ' giorni') + (p.colleghi ? ', colleghi' : '') + (p.repGiorno ? ', reperibili' : '') + (p.repOggi ? ', reperibili di oggi' : '');
        return `<div class="option-item"><div class="opt-txt"><span>Le tue scelte</span><small>${esc(fmt)} · ${esc(what)} · colori ${esc((SFW_THEMES[p.theme] || {}).n || '')}${p.auto && p.formato !== 'widget' ? ' · <b style="color:#16a34a">si aggiorna da solo</b>' : ''}</small></div>
                <i style="width:34px;height:34px;border-radius:10px;flex:none;background:linear-gradient(150deg,${T.bg[0]},${T.bg[1]} 55%,${T.bg[2]})"></i></div>
            <div class="cal-btns">
                <button class="cal-btn" onclick="closeOptionsModal();setTimeout(() => openSfondoTel('sfondo'), 260)"><span class="material-icons-round">brush</span>Crea o modifica</button>
                <button class="cal-btn" onclick="closeOptionsModal();setTimeout(() => openSfondoTel('sfondo', true), 260)"><span class="material-icons-round">auto_awesome</span>Passo passo</button>
                <button class="cal-btn" onclick="closeOptionsModal();setTimeout(() => openSfondoTel('widget'), 260)"><span class="material-icons-round">sync</span>Sempre aggiornato</button>
            </div>
            <div class="option-item"><div class="opt-txt"><span>Rivedi la presentazione</span><small>La finestra che compare alla prima apertura</small></div><button class="btn-install" onclick="closeOptionsModal();setTimeout(openSfondoIntro,260)"><span class="material-icons-round">play_circle</span> APRI</button></div>`;
    };
    // prima apertura: aspetta che l'app sia pronta e che non ci siano altre finestre aperte
    (function sfwIntroAuto() {
        if (/[?&]server(=|&|$)/.test(location.search)) return;
        let tries = 0;
        const busy = () => { const L = document.getElementById('loader');
            return (L && L.style.display !== 'none') || [...document.querySelectorAll('.mw, #sfw-modal, #sfw-intro, #dst-modal')].some(e => e.offsetParent !== null || getComputedStyle(e).display !== 'none') || /acct-(need|fam)\b/.test(document.documentElement.className); };
        const t = setInterval(() => {
            ++tries;   // continua finché non la vede (se l'app resta aperta a lungo o c'è un'altra finestra)
            try {
                if (typeof appBooted === 'undefined' || !appBooted || !finalData || finalData.length < 2 || !sfwMe() || document.hidden) return;
                if (sfwIntroSeen()) { clearInterval(t); return; }
                if (tries < 4 || busy()) return;
                clearInterval(t); openSfondoIntro();
            } catch (e) { clearInterval(t); }
        }, 3000);
    })();
    window.sfwDraw = sfwDraw;   // per le prove
    window.sfwTestSet = o => { P = Object.assign(sfwLoad(), o); sfwRender(); };   // per le prove
})();
