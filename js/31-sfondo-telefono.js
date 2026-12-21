// ═══ SFONDO E WIDGET DEL TELEFONO (21/12/2026, richiesta di Mat) ═════════════════
// Un'app web non può mettere un widget vero sul telefono, quindi:
//  1. "Sfondo con i turni": un'immagine della misura dello schermo (Android e iPhone) con i
//     prossimi turni della persona e i reperibili di ogni giorno, con lo spazio libero per
//     l'orologio della schermata di blocco. Si salva o si condivide e si mette come sfondo.
//  2. "Widget sempre aggiornato": il widget del calendario del telefono (Calendario su iPhone,
//     Google Calendar su Android) con il calendario personale cal/<nome>.ics e quello dei
//     reperibili cal/reperibili.ics, scritti dal motore.
// Stesso codice nell'app infermieri (index.html) e autisti (js/31-sfondo-telefono.js).
(function () {
    const SFW_THEMES = {
        notte:    { n: 'Notte',    dark: true,  bg: ['#070b1d', '#121a3d', '#26153d'], glow: [['#ef4444', .30, .85, .12], ['#3b82f6', .28, .1, .78], ['#a855f7', .20, .9, .95]], ink: '#f8fafc', sub: 'rgba(226,232,240,.72)', card: 'rgba(255,255,255,.085)', line: 'rgba(255,255,255,.16)', acc: '#f87171' },
        aurora:   { n: 'Aurora',   dark: true,  bg: ['#03201f', '#0b3b4a', '#1c1f5a'], glow: [['#2dd4bf', .34, .15, .2], ['#818cf8', .30, .9, .6], ['#22c55e', .16, .2, .95]], ink: '#f0fdfa', sub: 'rgba(204,251,241,.72)', card: 'rgba(255,255,255,.08)', line: 'rgba(255,255,255,.16)', acc: '#5eead4' },
        tramonto: { n: 'Tramonto', dark: true,  bg: ['#1b1140', '#6b1846', '#c2410c'], glow: [['#fb923c', .40, .8, .1], ['#ec4899', .30, .1, .55], ['#facc15', .18, .7, 1]], ink: '#fff7ed', sub: 'rgba(255,237,213,.78)', card: 'rgba(20,10,30,.26)', line: 'rgba(255,255,255,.2)', acc: '#fdba74' },
        rosso:    { n: 'Rosso 118',dark: true,  bg: ['#170506', '#5c0d12', '#111827'], glow: [['#ef4444', .42, .85, .2], ['#f97316', .2, .1, .9], ['#ffffff', .06, .5, .5]], ink: '#fff1f2', sub: 'rgba(254,226,226,.74)', card: 'rgba(255,255,255,.075)', line: 'rgba(255,255,255,.15)', acc: '#fca5a5' },
        chiaro:   { n: 'Chiaro',   dark: false, bg: ['#f8fafc', '#e0e7ff', '#fce7f3'], glow: [['#60a5fa', .30, .9, .15], ['#f472b6', .22, .05, .7], ['#34d399', .16, .8, .95]], ink: '#0f172a', sub: 'rgba(30,41,59,.66)', card: 'rgba(255,255,255,.66)', line: 'rgba(15,23,42,.08)', acc: '#dc2626' }
    };
    // colori e icone dei turni (vivi, si leggono su ogni sfondo)
    const SFW_KIND = {
        M: { c: '#fbbf24', ic: 'sun' }, m: { c: '#fbbf24', ic: 'sun' },
        P: { c: '#fb923c', ic: 'sunset' }, p: { c: '#fb923c', ic: 'sunset' },
        N: { c: '#a5b4fc', ic: 'moon' }, SM: { c: '#7dd3fc', ic: 'smonto' }, S: { c: '#7dd3fc', ic: 'smonto' },
        R: { c: '#4ade80', ic: 'rest' }, r: { c: '#4ade80', ic: 'rest' },
        abs: { c: '#f472b6', ic: 'abs' }, note: { c: '#cbd5e1', ic: 'dot' }, work: { c: '#38bdf8', ic: 'dot' }, none: { c: '#94a3b8', ic: 'dot' }
    };
    const SFW_FONT = '"Plus Jakarta Sans", -apple-system, "SF Pro Display", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
    const sfwPrefs = (() => { try { return Object.assign({ theme: 'notte', days: 7, rep: true }, JSON.parse(localStorage.getItem('sfondo_tel') || '{}')); } catch (e) { return { theme: 'notte', days: 7, rep: true }; } })();
    function sfwSave() { try { localStorage.setItem('sfondo_tel', JSON.stringify(sfwPrefs)); } catch (e) {} }
    const sfwCap = s => String(s || '').toLowerCase().replace(/(^|[\s'’.-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

    // Misura dello schermo in pixel veri (telefono in verticale). Sul computer: misura di un iPhone.
    function sfwSize() {
        let w = screen.width || 390, h = screen.height || 844; if (w > h) [w, h] = [h, w];
        const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
        if (w > 600 || h / w < 1.6) return { W: 1179, H: 2556 };
        return { W: Math.round(w * dpr), H: Math.round(h * dpr) };
    }

    // ── dati: i prossimi giorni della persona e i reperibili ──
    function sfwRepLine(R, iso) {
        // turno di reperibilità che parte alle 13 di quel giorno (fasce 13-20, 20-24, poi 00-07, 07-13 del giorno dopo)
        const a = R.days[iso] || [], b = R.days[repDateAdd(iso, 1)] || [];
        const sl = [[a[2], '13'], [a[3], '20'], [b[0], '00'], [b[1], '07']], seg = [];
        sl.forEach(([w, h]) => { const last = seg[seg.length - 1]; if (last && last.w === w) return; seg.push({ w: w || '', h }); });
        if (!seg.some(s => s.w)) return null;
        if (seg.length === 1) return [{ w: seg[0].w, t: 'dalle 13' }];
        return seg.filter(s => s.w).map(s => ({ w: s.w, t: 'dalle ' + s.h }));
    }
    function sfwData(d, nDays) {
        const R = repData(), out = [];
        const t0 = new Date(); t0.setHours(0, 0, 0, 0);
        for (let i = 0; i < nDays; i++) {
            const dt = new Date(t0); dt.setDate(t0.getDate() + i);
            const iso = ymd(dt), row = repRowOfDate(iso);
            let ev = []; try { ev = row ? dayEvents(row, d) : []; } catch (e) { ev = []; }
            // le mie fasce di reperibilità di quel giorno (13 → 13 del giorno dopo)
            const rl = sfwRepLine(R, iso), mine = rl ? rl.filter(x => x.w === d.originalName) : [];
            out.push({ dt, iso, ev: ev.map(e => Object.assign({}, e)), rep: rl, mine: mine.length ? (rl.length === 1 ? 'dalle 13 per 24 ore' : mine.map(x => x.t).join(', ')) : '' });
        }
        // la notte finisce con lo smonto del giorno dopo (19:45–07:20); lo smonto dice solo "fino alle"
        out.forEach((dy, i) => dy.ev.forEach(e => {
            if (e.code === 'N' && e.t) { const nx = out[i + 1] && out[i + 1].ev.find(z => z.code === 'SM' || z.code === 'S'); if (nx && nx.t) e.t = [e.t[0], nx.t[1]]; }
            if ((e.code === 'SM' || e.code === 'S') && e.t) e.until = e.t[1];
        }));
        return out;
    }

    // ── disegno ──
    function rr(x, X, y, w, h, r) { x.beginPath(); x.moveTo(X + r, y); x.arcTo(X + w, y, X + w, y + h, r); x.arcTo(X + w, y + h, X, y + h, r); x.arcTo(X, y + h, X, y, r); x.arcTo(X, y, X + w, y, r); x.closePath(); }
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
            // valigia
            rr(x, cx - s * .38, cy - s * .2, s * .76, s * .52, s * .1); x.fill();
            x.lineWidth = s * .09; rr(x, cx - s * .15, cy - s * .38, s * .3, s * .22, s * .06); x.stroke();
            x.fillStyle = bgInk; x.fillRect(cx - s * .38, cy + s * .02, s * .76, s * .05);
        } else { x.beginPath(); x.arc(cx, cy, s * .2, 0, 7); x.fill(); }
        x.restore();
    }
    function sfwFit(x, txt, maxW) { if (x.measureText(txt).width <= maxW) return txt; let t = txt; while (t.length > 1 && x.measureText(t + '…').width > maxW) t = t.slice(0, -1); return t + '…'; }

    function sfwDraw(cv, d, opt) {
        const { W, H } = sfwSize(); cv.width = W; cv.height = H;
        const x = cv.getContext('2d'), T = SFW_THEMES[opt.theme] || SFW_THEMES.notte, u = W / 390;
        // sfondo: sfumatura + bagliori morbidi
        const g = x.createLinearGradient(0, 0, W * .35, H); g.addColorStop(0, T.bg[0]); g.addColorStop(.55, T.bg[1]); g.addColorStop(1, T.bg[2]);
        x.fillStyle = g; x.fillRect(0, 0, W, H);
        T.glow.forEach(([c, a, gx, gy]) => { const r = W * .95, rg = x.createRadialGradient(gx * W, gy * H, 0, gx * W, gy * H, r);
            rg.addColorStop(0, c + Math.round(a * 255).toString(16).padStart(2, '0')); rg.addColorStop(1, c + '00'); x.fillStyle = rg; x.fillRect(0, 0, W, H); });
        // tracciato ECG leggero sotto l'orologio
        x.save(); x.globalAlpha = T.dark ? .22 : .18; x.strokeStyle = T.acc; x.lineWidth = 2 * u; x.lineJoin = 'round';
        const ey = H * .315; x.beginPath(); x.moveTo(0, ey);
        [[.30, 0], [.36, 0], [.39, -6], [.42, 0], [.45, 0], [.47, 10], [.50, -38], [.53, 22], [.555, 0], [.62, 0], [.66, -8], [.70, 0], [1, 0]].forEach(([px, py]) => x.lineTo(px * W, ey + py * u));
        x.stroke(); x.restore();

        const days = sfwData(d, opt.days), now = new Date();
        const top = H * .345, bottom = H * .875, padX = 16 * u, cw = W - padX * 2;
        const headH = 52 * u, footH = 30 * u;
        const rowH = Math.min((opt.rep ? 62 : 50) * u, (bottom - top - headH - footH - 14 * u) / days.length);
        const cardH = headH + rowH * days.length + 10 * u;
        const y0 = top + Math.max(0, (bottom - top - cardH - footH) * .35);
        // scheda "vetro"
        x.save(); x.shadowColor = 'rgba(0,0,0,' + (T.dark ? .35 : .12) + ')'; x.shadowBlur = 30 * u; x.shadowOffsetY = 10 * u;
        rr(x, padX, y0, cw, cardH, 26 * u); x.fillStyle = T.card; x.fill(); x.restore();
        rr(x, padX, y0, cw, cardH, 26 * u); x.lineWidth = 1.2 * u; x.strokeStyle = T.line; x.stroke();
        // intestazione
        const ix = padX + 18 * u;
        x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.fillStyle = T.sub; x.font = `700 ${11 * u}px ${SFW_FONT}`;
        if (x.letterSpacing !== undefined) x.letterSpacing = (1.6 * u) + 'px';
        x.fillText('I PROSSIMI TURNI', ix, y0 + 24 * u);
        if (x.letterSpacing !== undefined) x.letterSpacing = '0px';
        x.fillStyle = T.ink; x.font = `800 ${19 * u}px ${SFW_FONT}`; x.fillText(sfwFit(x, sfwCap(d.name), cw * .62), ix, y0 + 44 * u);
        // badge 118
        x.textAlign = 'right'; x.font = `800 ${12 * u}px ${SFW_FONT}`;
        const bt = typeof TEAM_AS !== 'undefined' && TEAM_AS ? '118 · AUTISTI' : '118 · INFERMIERI', bw = x.measureText(bt).width + 18 * u, bx = padX + cw - 16 * u - bw;
        rr(x, bx, y0 + 18 * u, bw, 24 * u, 12 * u); x.fillStyle = T.acc + (T.dark ? '30' : '22'); x.fill();
        x.fillStyle = T.dark ? T.acc : '#b91c1c'; x.fillText(bt, bx + bw - 9 * u, y0 + 34.5 * u);
        x.textAlign = 'left';
        // righe dei giorni
        const DOW = ['DOM', 'LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB'], MON = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
        days.forEach((dy, i) => {
            const ry = y0 + headH + i * rowH, today = i === 0, fest = dy.dt.getDay() === 0 || (typeof HOLIDAYS !== 'undefined' && HOLIDAYS[`${dy.dt.getMonth()}-${dy.dt.getDate()}`]);
            if (today) { rr(x, padX + 8 * u, ry + 3 * u, cw - 16 * u, rowH - 6 * u, 18 * u); x.fillStyle = T.dark ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.85)'; x.fill(); }
            else if (i > 0) { x.fillStyle = T.line; x.fillRect(ix, ry, cw - 36 * u, 1 * u); }
            // data
            const cx0 = ix + 20 * u;
            x.textAlign = 'center'; x.fillStyle = fest ? (T.dark ? '#fca5a5' : '#dc2626') : T.sub; x.font = `700 ${10 * u}px ${SFW_FONT}`;
            x.fillText(today ? 'OGGI' : DOW[dy.dt.getDay()], cx0, ry + rowH * .40);
            x.fillStyle = fest ? (T.dark ? '#fecaca' : '#dc2626') : T.ink; x.font = `800 ${20 * u}px ${SFW_FONT}`; x.fillText(String(dy.dt.getDate()), cx0, ry + rowH * .40 + 21 * u);
            // turno
            const ev = dy.ev.length ? dy.ev : [{ kind: 'none', code: '', label: 'Nessun turno' }];
            const k0 = SFW_KIND[ev[0].kind === 'abs' ? 'abs' : ev[0].code] || SFW_KIND[ev[0].kind] || SFW_KIND.none;
            const icx = ix + 64 * u, icy = ry + (opt.rep ? rowH * .40 : rowH / 2), isz = 30 * u;
            x.beginPath(); x.arc(icx, icy, isz * .62, 0, 7); x.fillStyle = k0.c + (T.dark ? '2e' : '3a'); x.fill();
            sfwIcon(x, k0.ic, icx, icy, isz, T.dark ? k0.c : sfwDarken(k0.c), T.dark ? T.bg[1] : '#ffffff');
            if (ev[1]) { const k1 = SFW_KIND[ev[1].code] || SFW_KIND.work; x.beginPath(); x.arc(icx + isz * .52, icy + isz * .42, isz * .32, 0, 7); x.fillStyle = T.dark ? T.bg[1] : '#fff'; x.fill(); sfwIcon(x, k1.ic, icx + isz * .52, icy + isz * .42, isz * .5, T.dark ? k1.c : sfwDarken(k1.c), T.bg[1]); }
            const tx = icx + 30 * u, tMax = padX + cw - 18 * u - tx;
            const label = ev.map(e => e.t ? String(e.label).replace(/ diurno$/i, '') : e.label).join(' + '), hours = ev.filter(e => e.t).map(e => e.until ? 'fino alle ' + e.until : e.t[0] + '–' + e.t[1]).join(' · ');
            x.textAlign = 'left'; x.fillStyle = ev[0].kind === 'none' ? T.sub : T.ink; x.font = `${today ? 800 : 700} ${16 * u}px ${SFW_FONT}`;
            const ty = opt.rep ? ry + rowH * .40 + 5.5 * u : ry + rowH / 2 + 5.5 * u;
            // orario a destra
            let hw = 0; if (hours) { x.font = `600 ${13 * u}px ${SFW_FONT}`; hw = x.measureText(hours).width; x.textAlign = 'right'; x.fillStyle = T.sub; x.fillText(hours, padX + cw - 18 * u, ty); x.textAlign = 'left'; }
            x.font = `${today ? 800 : 700} ${16 * u}px ${SFW_FONT}`; x.fillStyle = ev[0].kind === 'none' ? T.sub : T.ink;
            x.fillText(sfwFit(x, label, tMax - hw - 10 * u), tx, ty);
            // riga dei reperibili
            if (opt.rep) {
                const ly = ry + rowH * .40 + 24 * u;
                if (dy.mine) {
                    const t = 'SEI REPERIBILE · ' + dy.mine; x.font = `800 ${10.5 * u}px ${SFW_FONT}`;
                    const w = Math.min(tMax, x.measureText(t).width + 20 * u); rr(x, tx - 2 * u, ly - 12 * u, w, 17 * u, 8.5 * u); x.fillStyle = '#ef4444'; x.fill();
                    x.fillStyle = '#ffffff'; x.fillText(sfwFit(x, t, w - 16 * u), tx + 8 * u, ly + 0.5 * u);
                } else if (dy.rep) {
                    x.font = `600 ${11.5 * u}px ${SFW_FONT}`;
                    // pallino rosso + "Rep. Nome dalle 13"
                    x.beginPath(); x.arc(tx + 3.5 * u, ly - 4 * u, 3.5 * u, 0, 7); x.fillStyle = T.dark ? '#f87171' : '#dc2626'; x.fill();
                    const t = 'Rep. ' + dy.rep.map(s => sfwCap(repDisplayName(s.w)) + (dy.rep.length > 1 ? ' ' + s.t : '')).join(' · ') + (dy.rep.length === 1 ? ' · dalle 13' : '');
                    x.fillStyle = T.sub; x.fillText(sfwFit(x, t, tMax - 12 * u), tx + 12 * u, ly);
                }
            }
        });
        // piede: quando è stato fatto (lo sfondo non si aggiorna da solo)
        x.textAlign = 'center'; x.fillStyle = T.sub; x.font = `600 ${10.5 * u}px ${SFW_FONT}`;
        x.fillText('Aggiornato ' + now.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }) + ' alle ' + now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) + ' · Turni 118 RSM', W / 2, y0 + cardH + 22 * u);
        return cv;
    }
    function sfwDarken(hex) { const n = parseInt(hex.slice(1), 16), f = v => Math.round(v * .62).toString(16).padStart(2, '0'); return '#' + f(n >> 16 & 255) + f(n >> 8 & 255) + f(n & 255); }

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
        .sfw-tabs{display:flex;gap:6px;background:var(--bg-hover,#f1f5f9);padding:4px;border-radius:14px;margin-bottom:12px}
        .sfw-tabs button{flex:1;border:none;background:transparent;color:inherit;font:inherit;font-weight:700;font-size:13.5px;padding:9px 6px;border-radius:10px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px}
        .sfw-tabs button.on{background:var(--bg-card,#fff);box-shadow:0 1px 4px rgba(0,0,0,.12);color:#dc2626}
        .sfw-tabs .material-icons-round{font-size:18px}
        .sfw-prev{display:flex;justify-content:center;margin:2px 0 12px}
        .sfw-phone{position:relative;width:min(58vw,230px);aspect-ratio:var(--ar,0.46);border-radius:30px;padding:7px;background:#0b0b0f;box-shadow:0 14px 34px rgba(0,0,0,.35),inset 0 0 0 2px #2a2a33}
        .sfw-phone img{width:100%;height:100%;object-fit:cover;border-radius:24px;display:block}
        .sfw-clock{position:absolute;left:0;right:0;top:12%;text-align:center;color:#fff;pointer-events:none;text-shadow:0 1px 8px rgba(0,0,0,.25)}
        .sfw-clock small{display:block;font-size:10.5px;font-weight:600;opacity:.9}.sfw-clock b{display:block;font-size:46px;font-weight:700;line-height:1;letter-spacing:-1px}
        .sfw-phone.light .sfw-clock{color:#0f172a;text-shadow:none}
        .sfw-isl{position:absolute;top:13px;left:50%;transform:translateX(-50%);width:28%;height:12px;border-radius:8px;background:#000}
        .sfw-lbl{font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;opacity:.6;margin:12px 2px 6px}
        .sfw-th{display:flex;gap:10px;flex-wrap:wrap}
        .sfw-th button{border:none;padding:0;background:none;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;font:inherit;font-size:11.5px;font-weight:700;color:inherit}
        .sfw-th i{width:44px;height:44px;border-radius:14px;display:block;box-shadow:inset 0 0 0 1px rgba(0,0,0,.1)}
        .sfw-th button.on i{box-shadow:0 0 0 3px var(--bg-card,#fff),0 0 0 5px #dc2626}
        .sfw-seg{display:flex;gap:6px}.sfw-seg button{flex:1;border:1px solid var(--border,#e2e8f0);background:var(--bg-card,#fff);color:inherit;font:inherit;font-weight:700;font-size:13px;padding:9px;border-radius:12px;cursor:pointer}
        .sfw-seg button.on{background:#dc2626;border-color:#dc2626;color:#fff}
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
        `;
        document.head.appendChild(s);
    }
    let sfwTab = 'sfondo', sfwOsSel = null, sfwUrl = null;
    function sfwRender() {
        const box = document.getElementById('sfw-box'); if (!box) return;
        const d = sfwMe(), os = sfwOsSel || sfwOs();
        const head = `<div class="sfw-h"><span class="material-icons-round" style="color:#dc2626">wallpaper</span><b>Sfondo e widget del telefono</b><button onclick="closeSfondoTel()" aria-label="Chiudi"><span class="material-icons-round">close</span></button></div>
            <div class="sfw-tabs"><button class="${sfwTab === 'sfondo' ? 'on' : ''}" onclick="sfwSetTab('sfondo')"><span class="material-icons-round">wallpaper</span>Sfondo con i turni</button><button class="${sfwTab === 'widget' ? 'on' : ''}" onclick="sfwSetTab('widget')"><span class="material-icons-round">widgets</span>Widget aggiornato</button></div>`;
        if (!d) { box.innerHTML = head + `<div class="sfw-steps"><b class="t"><span class="material-icons-round">person</span>Chi sei?</b>Lo sfondo e il calendario sono personali: scegli prima il tuo nome.<button class="sfw-go" onclick="closeSfondoTel();setTimeout(requestChangeIdentityDirect,250)">Scegli il tuo nome</button></div>`; return; }
        const osBtns = `<div class="sfw-os">${[['ios', 'iPhone'], ['android', 'Android']].map(([k, l]) => `<button class="${os === k || (os === 'pc' && k === 'ios') ? 'on' : ''}" onclick="sfwSetOs('${k}')">${l}</button>`).join('')}</div>`;
        const isIos = os !== 'android';
        if (sfwTab === 'sfondo') {
            const { W, H } = sfwSize(), T = SFW_THEMES[sfwPrefs.theme] || SFW_THEMES.notte;
            const now = new Date();
            box.innerHTML = head + `
                <div class="sfw-prev"><div class="sfw-phone${T.dark ? '' : ' light'}" style="--ar:${(W / H).toFixed(4)}"><img id="sfw-img" alt="Anteprima dello sfondo"><div class="sfw-isl"></div>
                    <div class="sfw-clock"><small>${esc(now.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }))}</small><b>${now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</b></div></div></div>
                <div class="sfw-lbl">Colori</div>
                <div class="sfw-th">${Object.keys(SFW_THEMES).map(k => { const t = SFW_THEMES[k]; return `<button class="${sfwPrefs.theme === k ? 'on' : ''}" onclick="sfwSet('theme','${k}')"><i style="background:linear-gradient(150deg,${t.bg[0]},${t.bg[1]} 55%,${t.bg[2]})"></i>${t.n}</button>`; }).join('')}</div>
                <div class="sfw-lbl">Giorni</div>
                <div class="sfw-seg">${[5, 7].map(n => `<button class="${+sfwPrefs.days === n ? 'on' : ''}" onclick="sfwSet('days',${n})">${n} giorni</button>`).join('')}<button class="${sfwPrefs.rep ? 'on' : ''}" onclick="sfwSet('rep',${!sfwPrefs.rep})">${sfwPrefs.rep ? '✓ ' : ''}Reperibili</button></div>
                <button class="sfw-go" onclick="sfwExport()"><span class="material-icons-round">${isIos ? 'ios_share' : 'download'}</span>${isIos ? 'Salva l’immagine' : 'Salva o imposta come sfondo'}</button>
                <div class="sfw-steps"><b class="t"><span class="material-icons-round">help_outline</span>Come metterlo come sfondo</b>${osBtns}
                ${isIos ? `<ol><li>Tocca <b>Salva l’immagine</b> e poi <b>Salva immagine</b>: finisce in Foto.</li><li>Tieni premuto sulla schermata di blocco › <b>+</b> › <b>Foto</b> e scegli l’immagine (oppure Impostazioni › Sfondo).</li><li>Se l’orologio copre i turni, togli lo <b>Zoom prospettiva</b> e premi <b>Aggiungi</b>.</li></ol>`
                    : `<ol><li>Tocca <b>Salva o imposta come sfondo</b>: scegli <b>Imposta come sfondo</b> (o <b>Foto</b>/<b>Galleria</b>) se compare, altrimenti l’immagine va nei Download.</li><li>Apri l’immagine nella Galleria › <b>⋮</b> › <b>Imposta come sfondo</b> › <b>Schermata di blocco</b>.</li></ol>`}
                <small style="opacity:.75;display:block;margin-top:6px">Lo sfondo è una foto: non cambia da solo. Rifallo quando cambiano i turni, oppure usa il <b>Widget aggiornato</b>.</small></div>`;
            const cv = document.createElement('canvas');
            const draw = () => { sfwDraw(cv, d, sfwPrefs); cv.toBlob(b => { if (!b) return; if (sfwUrl) URL.revokeObjectURL(sfwUrl); sfwUrl = URL.createObjectURL(b); const im = document.getElementById('sfw-img'); if (im) im.src = sfwUrl; window.__sfwBlob = b; }, 'image/png'); };
            const fl = document.fonts && document.fonts.load ? Promise.all(['800 20px "Plus Jakarta Sans"', '700 20px "Plus Jakarta Sans"', '600 20px "Plus Jakarta Sans"'].map(f => document.fonts.load(f).catch(() => {}))) : Promise.resolve();
            fl.then(draw, draw);
        } else {
            const base = appBaseUrl(), me = base + 'cal/' + calSlug(d.originalName) + '.ics', rep = base + 'cal/reperibili.ics';
            const wc = u2 => u2.replace(/^https?:/, 'webcal:');
            const days = sfwData(d, 4).filter(x => x.ev.length).slice(0, 3);
            const evHtml = days.map((dy, i) => { const e = dy.ev[0], k = SFW_KIND[e.kind === 'abs' ? 'abs' : e.code] || SFW_KIND.work;
                return `<div class="e"><i style="background:${sfwDarken(k.c)}"></i><div><b>${esc(e.label)}${dy.mine ? ' · Rep.' : ''}</b><small>${i === 0 && dy.iso === ymd(new Date()) ? 'Oggi' : esc(dy.dt.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' }))}${e.until ? ' · fino alle ' + e.until : e.t ? ' · ' + e.t[0] + '–' + e.t[1] : ''}</small></div></div>`; }).join('');
            box.innerHTML = head + `
                <div class="sfw-wid"><div class="w"><h5>${esc(new Date().toLocaleDateString('it-IT', { weekday: 'long' }))}</h5><div class="d">${new Date().getDate()}</div>${evHtml || '<small style="opacity:.6">Nessun turno nei prossimi giorni</small>'}</div></div>
                <div class="sfw-steps"><b class="t"><span class="material-icons-round">looks_one</span>Collega i calendari al telefono</b>
                    Una volta sola: il telefono li controlla da solo e il widget resta sempre aggiornato (di solito entro un’ora).
                    <div class="sfw-lbl" style="margin-top:10px">I miei turni e le mie reperibilità</div>
                    <div class="sfw-cal">${isIos ? `<a href="${esc(wc(me))}"><span class="material-icons-round">event</span>Aggiungi all’iPhone</a>` : ''}<button onclick="sfwCopy('${esc(me)}')"><span class="material-icons-round">content_copy</span>Copia il link</button></div>
                    <div class="sfw-lbl">Reperibili di tutti</div>
                    <div class="sfw-cal">${isIos ? `<a href="${esc(wc(rep))}"><span class="material-icons-round">phone_in_talk</span>Aggiungi all’iPhone</a>` : ''}<button onclick="sfwCopy('${esc(rep)}')"><span class="material-icons-round">content_copy</span>Copia il link</button></div>
                    ${isIos ? '' : `<small style="opacity:.75;display:block;margin-top:8px">Android: dal computer apri <b>calendar.google.com</b> › Altri calendari › <b>+</b> › <b>Da URL</b>, incolla il link e premi Aggiungi. Poi sul telefono, in Google Calendar › ☰ › il calendario deve avere la spunta (e “Sincronizza” acceso nelle impostazioni).</small>`}
                </div>
                <div class="sfw-steps"><b class="t"><span class="material-icons-round">looks_two</span>Metti il widget</b>${osBtns}
                ${isIos ? `<ol><li><b>Schermata Home</b>: tieni premuto su uno spazio vuoto › <b>Modifica</b> › <b>Aggiungi widget</b> › <b>Calendario</b> › scegli <b>Prossimo</b> o <b>Elenco</b> › Aggiungi.</li><li><b>Schermata di blocco</b>: tieni premuto › <b>Personalizza</b> › Blocco › tocca i widget › <b>Calendario</b>.</li></ol>`
                    : `<ol><li>Tieni premuto su uno spazio vuoto della schermata Home › <b>Widget</b>.</li><li>Cerca <b>Google Calendar</b> e trascina il widget <b>Programma</b> (l’elenco dei prossimi eventi).</li><li>Samsung: va bene anche il widget <b>Calendario</b> di Samsung, se il calendario Google è collegato.</li></ol>`}
                </div>
                <button class="sfw-go sfw-go2" onclick="closeSfondoTel();setTimeout(openOptionsCal,260)"><span class="material-icons-round">settings</span>Altre opzioni del calendario</button>`;
        }
    }
    window.sfwSetTab = t => { vibrate(); sfwTab = t; sfwRender(); };
    window.sfwSetOs = o => { sfwOsSel = o; sfwRender(); };
    window.sfwSet = (k, v) => { vibrate(); sfwPrefs[k] = v; sfwSave(); sfwRender(); };
    window.sfwCopy = url => { (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => ccToast('Link copiato')).catch(() => ccDialog('Link del calendario', url, [{ label: 'Ok', kind: 'primary', value: true }])); };
    window.sfwExport = async function () {
        vibrate();
        const d = sfwMe(), b = window.__sfwBlob; if (!b || !d) { ccToast('Un attimo, sto preparando l’immagine…'); return; }
        const name = 'sfondo-turni-' + calSlug(d.originalName) + '-' + ymd(new Date()) + '.png';
        const file = new File([b], name, { type: 'image/png' });
        if (sfwOs() !== 'pc' && navigator.canShare && navigator.canShare({ files: [file] })) {
            try { await navigator.share({ files: [file], title: 'Sfondo con i turni' }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
        }
        const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); ccToast('Immagine salvata');
    };
    window.openSfondoTel = function (tab) {
        try { closeMenu(); } catch (e) {}
        vibrate(); sfwCss(); if (tab) sfwTab = tab;
        let m = document.getElementById('sfw-modal');
        if (!m) { m = document.createElement('div'); m.id = 'sfw-modal'; m.innerHTML = '<div class="sfw-box" id="sfw-box"></div>'; m.addEventListener('click', e => { if (e.target === m) closeSfondoTel(); }); document.body.appendChild(m); }
        m.style.display = 'flex'; sfwRender(); requestAnimationFrame(() => m.classList.add('open'));
        try { setCurrentView('Sfondo del telefono'); } catch (e) {}
    };
    window.closeSfondoTel = function () { const m = document.getElementById('sfw-modal'); if (!m) return; m.classList.remove('open'); setTimeout(() => { m.style.display = 'none'; }, 250); };
    window.sfwDraw = sfwDraw;   // per le prove
})();
